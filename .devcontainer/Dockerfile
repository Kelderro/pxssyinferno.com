# Pinned by digest; Dependabot (docker ecosystem) keeps it up to date.
FROM mcr.microsoft.com/devcontainers/javascript-node:24@sha256:56a7d5570b644ed88c4ab3529f46bd662d656ebe9e73de06076af91a75fa8f3e AS base

# Reads the Playwright version from the lockfile, in a stage of its own so that the browser
# is only downloaded again when that version changes.
FROM base AS playwright-version
COPY pnpm-lock.yaml /tmp/
RUN grep -oPm1 "^  '@playwright/test@\K[0-9.]+(?=')" /tmp/pnpm-lock.yaml > /tmp/playwright-version

FROM base

# 1. Enable Corepack. Fetch version defined in package.json
RUN corepack enable

# 2. Firewall tools, and the GitHub CLI for pull requests
RUN apt-get update \
    && apt-get install -y --no-install-recommends iptables ipset gh \
    && rm -rf /var/lib/apt/lists/*

# 3. Install the Playwright browser and its system packages. This can't be done later: the
# node user has no general sudo (step 5), and the firewall blocks the storage.googleapis.com
# download of Chromium, where anyone can host files.
ENV PLAYWRIGHT_BROWSERS_PATH=/ms-playwright
COPY --from=playwright-version /tmp/playwright-version /tmp/
RUN npx --yes "playwright@$(cat /tmp/playwright-version)" install --with-deps chromium

# 4. Pre-create the directories that volumes are mounted on, owned by node
RUN install -d -o node -g node /home/node/.local /home/node/.local/share \
    /home/node/.local/share/pnpm /home/node/.local/share/pnpm/store /home/node/.claude

# 5. The base image lets node run everything as root, so anything running as node could switch
# the firewall off. Allow only the init script, which takes no arguments (ADR 0001).
COPY .devcontainer/container-init.sh /usr/local/sbin/container-init
COPY .devcontainer/claude-unattended.sh /usr/local/bin/claude-unattended
RUN chmod 0755 /usr/local/sbin/container-init /usr/local/bin/claude-unattended \
    && rm -f /etc/sudoers.d/* \
    && echo 'node ALL=(root) NOPASSWD: /usr/local/sbin/container-init ""' > /etc/sudoers.d/container-init \
    && chmod 0440 /etc/sudoers.d/container-init \
    && visudo -c

# 6. VS Code doesn't overwrite an existing Git configuration, so the one from the host, with its
# own identity, signing program and credential helper, stays out of the container.
COPY --chown=node:node .devcontainer/gitconfig /home/node/.gitconfig

# 7. Set the pnpm store directory
USER node
RUN pnpm config set store-dir /home/node/.local/share/pnpm/store
