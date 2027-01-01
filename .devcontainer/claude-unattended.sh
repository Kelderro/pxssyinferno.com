#!/bin/bash
# Starts Claude Code without permission prompts, but only when the container really is closed
# off (ADR 0001). Start it from Windows with scripts/claude-unattended.ps1.
set -euo pipefail

refuse() {
    echo "claude-unattended: not started: $*" >&2
    exit 1
}

[ "$(id -u)" -ne 0 ] || refuse 'running as root'

# Starting the container outside VS Code doesn't run postStartCommand, so set the firewall here.
# It tests itself and fails when something is open.
sudo -n /usr/local/sbin/container-init || refuse 'the firewall could not be set'
if sudo -n true 2>/dev/null; then
    refuse 'this user has full sudo and could switch the firewall off'
fi

# The repository folder is shared with Windows, so the Stripe, Resend and Sanity keys for local
# testing would be readable here. The Sanity token can change the production content.
for secrets in /workspaces/*/apps/*/.dev.vars; do
    if [ -e "$secrets" ]; then
        refuse "$secrets can hold API keys. Move it out of the repository first"
    fi
done

# While VS Code is attached, its sockets answer requests for the Git credentials of the host.
# Sockets that are left over from an earlier session refuse the connection.
for socket in /tmp/vscode-*.sock; do
    if [ -S "$socket" ] && node -e '
        const socket = require("node:net").connect(process.argv[1]);
        socket.on("connect", () => process.exit(0));
        socket.on("error", () => process.exit(1));
        setTimeout(() => process.exit(0), 3000);
    ' "$socket"; then
        refuse 'VS Code is attached and shares the logins of the host. Close it first'
    fi
done

exec env -u SSH_AUTH_SOCK -u GIT_ASKPASS claude --dangerously-skip-permissions "$@"
