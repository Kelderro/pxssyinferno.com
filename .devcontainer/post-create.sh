#!/bin/bash
# Runs as node, once, after the container is created.
set -euo pipefail

pnpm install --frozen-lockfile
pnpm run build
