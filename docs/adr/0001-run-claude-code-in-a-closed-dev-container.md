# 1. Run Claude Code in a closed dev container

- Status: Accepted
- Date: 2027-01-01
- Issue: [#97](https://github.com/Kelderro/pxssyinferno.com/issues/97)

## Context

Claude Code can work on this repository without asking permission for every command, but then a mistake, or an instruction hidden in a web page or a package, runs with everything the user can reach. On Windows that is the whole user profile, including the logins of the GitHub CLI and Git. Claude Code's own sandbox doesn't run on native Windows.

kelderro.nl solved this with a closed dev container ([ADR 0013](https://github.com/Kelderro/kelderro.nl/blob/main/docs/adr/0013-run-claude-code-in-a-closed-dev-container.md) there). This repository had no dev container. It differs in three ways: it is a workspace with two apps, its build downloads content from Sanity and fonts from Fontsource, and local testing of the API functions uses real keys in `apps/web/.dev.vars`.

## Decision

Use the same setup as kelderro.nl, adapted to this repository. It runs on WSL containers (`wslc`).

- **Firewall:** [`container-init.sh`](../../.devcontainer/container-init.sh) allows HTTPS to a short list of hosts and to GitHub, and DNS to the configured resolver. Everything else is blocked, including SSH and IPv6. It blocks first and opens after that, so an error leaves the container without internet access. It tests itself on every start.
- **No general `sudo`:** the `node` user can only run that script, without arguments.
- **Browser in the image:** Chromium is installed while the image is built, in the version from `pnpm-lock.yaml`. It is downloaded from `storage.googleapis.com`, where anyone can host files, so that host is not on the list.
- **Own Git configuration:** the image has its own identity and no commit signing. GitHub is only used over HTTPS, with the token given to `gh auth login` in the container.
- **Own pnpm store:** it is not shared with the containers of other repositories, so nothing that runs here can change the packages they install.
- **A launcher that checks first:** [`claude-unattended.ps1`](../../scripts/claude-unattended.ps1) starts Claude Code without prompts. It refuses when the firewall can't be set, when `sudo` is open, when VS Code is attached, or when one of the apps has a `.dev.vars` file.

## Consequences

**Good**

- Claude Code can work on its own, without access to the host's files outside this repository or to its logins.
- `pnpm run check` runs the lint, builds, unit tests and E2E tests of CI in the container.

**Bad**

- **The repository itself is not protected.** It is shared with Windows, so Claude can change or delete anything in it, including files that run on Windows later: `.git/hooks`, `.devcontainer/`, `scripts/` and the `package.json` scripts. Review changes to those before using them.
- **Secrets in the repository folder can be read.** The launcher only looks for `.dev.vars`, and only when it starts. Keep other keys out of the folder too, and `.env` limited to the public settings. With `claude` in VS Code there is no such check.
- **The allowed hosts are still a way out.** Anything in the container, including Claude's own login, can be sent to GitHub, or to another site on the same CDN addresses. Small amounts of data can also leave in DNS lookups, because the resolver answers for every domain. The container should hold nothing but a limited GitHub token.
- **GitHub decides what the token may do.** The rulesets on `main` require checks but no approval, so a token that can write contents and pull requests can also merge, and a merge deploys the storefront and the Studio.
- While VS Code is attached, it answers requests for the Git credentials of the host.
- Checkout, the forms and the stock webhook can't be tested against Stripe, Resend and Turnstile in the container. The unit tests use mocks.
- A new host has to be added to the script, followed by a rebuild. So does a Playwright update.
- Commits made in the container are not signed.

## Alternatives considered

- **Sharing one container definition with kelderro.nl:** less duplication, but the allowed hosts, browsers and volumes differ, and a shared image has to be published and maintained. Fixes to one copy have to be carried over to the other by hand.
- **Hiding `.dev.vars` in the container instead of refusing:** possible with a mount over the file, but that fails or leaves an empty file behind when it doesn't exist.
- Anthropic's reference dev container, Docker Desktop, Claude Code's sandbox in WSL and a filtering proxy: see ADR 0013 of kelderro.nl.
