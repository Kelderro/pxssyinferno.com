# pxssyinferno.com

Storefront for **Pussy Inferno**: unique, hand-painted apparel drops and custom statement pieces.

The site is a static [Astro](https://astro.build) build styled with Tailwind CSS, with product and page content managed in [Sanity](https://www.sanity.io). Checkout runs through Stripe, and the contact and custom-request forms send email via Resend. Both are handled by Cloudflare Pages Functions.

## Repository layout

This is a [pnpm](https://pnpm.io) workspace with two apps:

```text
.
├── apps/
│   ├── web/                    # Astro storefront (deployed to Cloudflare Pages)
│   │   ├── src/
│   │   │   ├── pages/          # Routes: home, shop, products, about, faq, terms, contact, checkout
│   │   │   ├── components/     # CartDrawer, SanityImage
│   │   │   ├── layouts/        # Shared page layout
│   │   │   ├── lib/            # Sanity client and catalog helpers
│   │   │   └── __tests__/      # Vitest unit tests
│   │   ├── functions/api/      # Cloudflare Pages Functions: checkout, contact, custom-request
│   │   ├── e2e/                # Playwright end-to-end tests
│   │   └── wrangler.toml
│   └── studio/                 # Sanity Studio (content editing)
│       ├── schemaTypes/        # product, about, faq, terms
│       └── scripts/            # One-off content maintenance scripts
├── .devcontainer/              # Closed dev container with Claude Code
├── .github/workflows/          # CI (build, unit, e2e) and CodeQL
├── docs/adr/                   # Decisions behind the setup
└── pnpm-workspace.yaml
```

## Requirements

- Node.js **24** (pinned in [.nvmrc](.nvmrc) to `24.22.1`)
- pnpm

## Getting started

```bash
nvm use
```

```bash
pnpm install
```

Create `apps/web/.env` with the public Sanity settings the Astro build needs:

```dotenv
PUBLIC_SANITY_PROJECT_ID=whp8gyuq
PUBLIC_SANITY_DATASET=production
PUBLIC_SANITY_API_VERSION=2026-03-01
```

Then start both apps:

```bash
pnpm dev
```

| App    | Command           | URL                                        |
| ------ | ----------------- | ------------------------------------------ |
| Web    | `pnpm dev:web`    | <http://localhost:4322>                    |
| Studio | `pnpm dev:studio` | <http://localhost:3333> (Sanity's default) |

### With the dev container

1. With WSL containers (`wslc`, WSL 3.0.5 or later) instead of Docker, set `dev.containers.dockerPath` to `wslc` in the VS Code user settings.
2. Open the repository in VS Code and choose _Reopen in Container_. This installs the dependencies and builds both apps. It needs no `.env`.
3. Run `pnpm dev`.

The container has [Claude Code](https://code.claude.com/docs) and a firewall. [ADR 0001](docs/adr/0001-run-claude-code-in-a-closed-dev-container.md) describes what it protects and what not.

- **With permission prompts:** run `claude` in a terminal in VS Code. Log in the first time.
- **Without permission prompts:** close VS Code and move `apps/web/.dev.vars` out of the repository if you have one, then run this in PowerShell 7 on Windows:

  ```powershell
  ./scripts/claude-unattended.ps1
  ```

- **Access to GitHub**, if Claude should push: create a fine-grained token for only this repository, with read and write access to contents and pull requests, and give it to `gh auth login` in the container.
- **Update Claude Code:** run _Dev Containers: Rebuild Container Without Cache_.
- **Blocked host:** add it to `.devcontainer/container-init.sh` and rebuild.

### Testing the API functions locally

`astro dev` does not run the Pages Functions in `apps/web/functions`. To try checkout and the forms locally, copy [apps/web/.dev.vars.example](apps/web/.dev.vars.example) to `apps/web/.dev.vars`, fill in your Stripe test key and Resend settings, then build and serve with Wrangler from `apps/web`:

```bash
pnpm --filter web build
```

```bash
npx wrangler pages dev dist
```

## Scripts

Run from the repository root:

| Command                        | Description                                      |
| ------------------------------ | ------------------------------------------------ |
| `pnpm dev`                     | Run web and studio together                      |
| `pnpm run check`               | Check formatting, lint, build and test, headless |
| `pnpm run format`              | Format all files with Prettier                   |
| `pnpm run format:check`        | Check the formatting, without changing files     |
| `pnpm --filter web build`      | Build the storefront to `apps/web/dist`          |
| `pnpm --filter web preview`    | Preview the production build                     |
| `pnpm --filter web test:unit`  | Run Vitest unit tests                            |
| `pnpm --filter web test:e2e`   | Run Playwright end-to-end tests                  |
| `pnpm --filter web test:smoke` | Run the smoke tests against a deployment         |
| `pnpm --filter studio build`   | Build the Sanity Studio                          |
| `pnpm --filter studio deploy`  | Deploy the Sanity Studio                         |

The end-to-end tests run against the last build: run `pnpm --filter web build` first. They start the preview server on port 4322, or use the server that already runs there. Outside the dev container, install a browser once with `pnpm --filter web exec playwright install chromium`.

The smoke tests check a real deployment, including the API functions, without placing orders or sending email. CI runs them on the Cloudflare Pages deployment of every commit. Locally they use `npx wrangler pages dev dist` (see [above](#testing-the-api-functions-locally)), or any other URL in `PLAYWRIGHT_BASE_URL`.

### Formatting

Prettier formats the code in three places:

1. **On save** in VS Code, with the recommended Prettier extension.
2. **On commit**, by a Git hook that formats the files in the commit. `pnpm install` sets it up, separately on Windows and in the dev container.
3. **In CI**, which only checks. Fix a failure with `pnpm run format`.

The hook is [.husky/pre-commit](.husky/pre-commit). It also runs on Windows when you commit there, so review changes to it, as with the files in [ADR 0001](docs/adr/0001-run-claude-code-in-a-closed-dev-container.md).

## API endpoints

| Route                      | Purpose                                                        |
| -------------------------- | -------------------------------------------------------------- |
| `POST /api/checkout`       | Creates a Stripe Checkout Session for ready-to-ship cart items |
| `POST /api/custom-request` | Emails a made-to-order quote request (no payment)              |
| `POST /api/contact`        | Emails a general enquiry                                       |

Customer data is delivered by email rather than stored in Sanity, because the `production` dataset is public-read.

## Deployment

The storefront deploys to Cloudflare Pages with `apps/web` as the root directory. Content changes are made in Sanity Studio.

- [apps/web/DEPLOY-CLOUDFLARE.md](apps/web/DEPLOY-CLOUDFLARE.md): Pages project setup, build settings, environment variables and secrets
- [apps/web/PAYMENTS-SETUP.md](apps/web/PAYMENTS-SETUP.md): Stripe, Resend and endpoint configuration

## Continuous integration

[.github/workflows/ci.yml](.github/workflows/ci.yml) runs on every push to `main` and on pull requests:

1. **Build**: builds the web app and the studio
2. **Lint**: ESLint for the studio, and Prettier formatting for everything not in [.prettierignore](.prettierignore). Fix formatting with `pnpm run format`.
3. **Unit tests**: Vitest with coverage
4. **E2E tests**: Playwright (Chromium) against the preview server
5. **Security headers** and **Smoke tests**: against the Cloudflare Pages deployment of the commit

CodeQL scanning and Dependabot updates are also configured under [.github](.github).
