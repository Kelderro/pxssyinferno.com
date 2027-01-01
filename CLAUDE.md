# pxssyinferno.com

Storefront: a static Astro site with Cloudflare Pages Functions (`apps/web`) and a Sanity Studio (`apps/studio`), in a pnpm workspace. The [README](README.md) describes the layout, scripts and deployment.

## Commands

Run these from the repository root.

- `pnpm run check`: formatting, lint, both builds, unit tests and the Playwright tests, headless. Run it before you call a change finished.
- `pnpm run format`: format all files with Prettier.
- `pnpm --filter web test:unit`: unit tests, while working.
- `pnpm --filter web test:e2e --reporter=line`: Playwright tests. They test the last build, so run `pnpm --filter web build` first.

## Rules

- Never push to `main`, merge a pull request or start a deploy. A merge to `main` deploys the storefront and the Studio.
- Don't weaken a check, test or security header to make a change pass. Say what fails instead.
- Don't change `.devcontainer/` or `.github/` unless the task is about them.
- Record a significant technical decision as a new ADR in [`docs/adr/`](docs/adr/README.md). Don't rewrite an accepted one.
- The Sanity `production` dataset is the live content, and anyone can read it. Don't write to it, and never store customer data in it.

## Dev container

Outgoing traffic is limited to a list of hosts and there is no general `sudo` ([ADR 0001](docs/adr/0001-run-claude-code-in-a-closed-dev-container.md)). If a host is blocked, report it. Don't work around it.
