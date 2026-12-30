# Stintcraft — iRacing Setup Studio

A browser tool for iRacing setup files (`.sto` v3 and `.json`). It reads setup files, shows the balance, suggests fixes, keeps a session brief with Season/BOP limits, compares setups, and stores setups in the browser.

Live site on GitHub Pages: https://thibautieplayz.github.io/stintcraft-setup-studio/

## Requirements

- Node.js 20.19+ or 22.12+
- npm

## Install

```bash
npm ci
```

## Run

```bash
npm run dev
```

Open http://localhost:3000.

## Build

```bash
npm run typecheck
npm run build
```

The build output goes to `dist/`.

## Test

```bash
npm test
```

The checks in `tests/` cover setup advice, the solver, session brief limits, exports, packets, team files, telemetry, and preflight.

## Deploy

The site can run as a static site on GitHub Pages, or as a Cloudflare Worker with static assets. The Worker uses a D1 database with binding name `DB` for the encrypted Team garage relay. The worker creates the `team_rooms` table on first use.

### GitHub Pages

The workflow in `.github/workflows/deploy-pages.yml` runs on each push to `main`. It installs packages, runs `npm run build:pages`, and publishes `dist/` to GitHub Pages at https://thibautieplayz.github.io/stintcraft-setup-studio/. In the repository settings, GitHub Pages must use GitHub Actions as the source.

GitHub Pages serves static files only. It does not run the Worker, so the built-in Team relay (`/api/team`) is not available there. In Team & backup, enter a relay URL from another deployment, or use the encrypted team file.

### Freebuff Sites

1. Run `npm run build`.
2. Deploy with the `freebuff-site.json` manifest.
3. Attach a D1 database with binding name `DB`.
4. Publish the production environment.

### Cloudflare Workers (Wrangler)

1. Run `npm run build`.
2. Create the database: `npx wrangler d1 create stintcraft-team-local`
3. Put the returned `database_id` in `wrangler.jsonc`.
4. Run `npx wrangler deploy`.

## Third-party notices

See [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) and `public/licenses/`.
