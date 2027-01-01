#!/bin/bash
# Runs as root when the container is created and on every start: gives node its volumes and
# limits outgoing traffic to the hosts below (ADR 0001). Based on the
# init-firewall.sh of Anthropic's reference dev container.
#
# It fails closed. Traffic is blocked first and opened per host, so an error halfway leaves the
# container without internet access, not without a firewall. It can be run again at any time,
# for example when a CDN has moved to other addresses:
#   sudo /usr/local/sbin/container-init
set -euo pipefail

ALLOWED_HOSTS=(
    # Claude Code: API and login
    api.anthropic.com
    claude.ai
    platform.claude.com
    # Packages. The test browser is in the image
    registry.npmjs.org
    # Content and fonts for the Astro build, and the product photos on its pages
    whp8gyuq.api.sanity.io
    cdn.sanity.io
    api.fontsource.org
    cdn.jsdelivr.net
    # VS Code server and extensions
    update.code.visualstudio.com
    vscode.download.prss.microsoft.com
    marketplace.visualstudio.com
    anthropic.gallerycdn.vsassets.io
    astro-build.gallerycdn.vsassets.io
    dbaeumer.gallerycdn.vsassets.io
    esbenp.gallerycdn.vsassets.io
    # GitHub. The rest of its addresses come from api.github.com/meta
    api.github.com
)

fail() {
    echo "container-init: $*" >&2
    exit 1
}

# --- Volumes -------------------------------------------------------------------------------
# A new volume can belong to root. Only the mount point itself is changed.
for dir in /workspaces/*/node_modules /workspaces/*/apps/*/node_modules \
    /home/node/.local/share/pnpm/store /home/node/.claude; do
    if mountpoint -q "$dir"; then
        chown -h node:node "$dir"
    fi
done

# --- Firewall ------------------------------------------------------------------------------
# Block everything first. The nat table is left alone: Docker uses it for DNS.
iptables -P INPUT DROP
iptables -P FORWARD DROP
iptables -P OUTPUT DROP
iptables -F

# IPv6 is blocked completely. Without ip6tables that is only safe if there is no IPv6.
if ip6tables -P OUTPUT DROP 2>/dev/null; then
    ip6tables -P INPUT DROP
    ip6tables -P FORWARD DROP
    ip6tables -F
    ip6tables -A INPUT -i lo -j ACCEPT
    ip6tables -A OUTPUT -o lo -j ACCEPT
elif [ -s /proc/net/if_inet6 ] && grep -qv ' lo$' /proc/net/if_inet6; then
    fail 'IPv6 is active, but ip6tables does not work'
fi

iptables -A INPUT -i lo -j ACCEPT
iptables -A OUTPUT -o lo -j ACCEPT
iptables -A INPUT -m conntrack --ctstate ESTABLISHED,RELATED -j ACCEPT
iptables -A OUTPUT -m conntrack --ctstate ESTABLISHED,RELATED -j ACCEPT

# DNS, only to the configured resolvers
while read -r resolver; do
    iptables -A OUTPUT -d "$resolver" -p udp --dport 53 -j ACCEPT
    iptables -A OUTPUT -d "$resolver" -p tcp --dport 53 -j ACCEPT
done < <(awk '$1 == "nameserver" && $2 ~ /^[0-9.]+$/ { print $2 }' /etc/resolv.conf)

# HTTPS to the allowed hosts, and nothing else: no SSH and no plain HTTP
ipset create -exist allowed hash:net
ipset flush allowed
iptables -A OUTPUT -p tcp --dport 443 -m set --match-set allowed dst -j ACCEPT
iptables -A OUTPUT -j REJECT --reject-with icmp-admin-prohibited

# Some CDNs answer every lookup with another address. Recording the allowed addresses in
# /etc/hosts makes every program use those. Docker mounts that file, so it can only be rewritten
# in place. The entries of an earlier run go first, or they would be looked up again.
hosts_file=$(sed '/# container-init$/d' /etc/hosts)
printf '%s\n' "$hosts_file" > /etc/hosts
for host in "${ALLOWED_HOSTS[@]}"; do
    addresses=$(getent ahostsv4 "$host" | awk '{ print $1 }' | sort -u) || true
    [ -n "$addresses" ] || fail "could not resolve $host"
    for address in $addresses; do
        ipset add -exist allowed "$address"
        hosts_file+=$(printf '\n%s %s # container-init' "$address" "$host")
    done
done
printf '%s\n' "$hosts_file" > /etc/hosts

meta=$(curl -fsS --retry 3 --max-time 20 https://api.github.com/meta) ||
    fail 'could not read the GitHub address ranges'
ranges=$(jq -er '(.web + .api + .git)[] | select(contains(":") | not)' <<<"$meta") ||
    fail 'unexpected answer from api.github.com/meta'
for range in $ranges; do
    ipset add -exist allowed "$range"
done

# --- Check ---------------------------------------------------------------------------------
# 1.1.1.1 doesn't depend on DNS. github.com on port 22 is an allowed address on a closed port.
for blocked in https://example.com https://1.1.1.1; do
    if curl -s --max-time 5 -o /dev/null "$blocked"; then
        fail "$blocked should be blocked, but can be reached"
    fi
done
if timeout 5 bash -c '</dev/tcp/github.com/22' 2>/dev/null; then
    fail 'SSH to github.com should be blocked, but can be reached'
fi
for allowed in https://api.github.com/zen https://registry.npmjs.org https://api.anthropic.com; do
    curl -s --retry 2 --max-time 15 -o /dev/null "$allowed" || fail "$allowed can't be reached"
done

echo "container-init: firewall is active, ${#ALLOWED_HOSTS[@]} hosts and GitHub are allowed"
