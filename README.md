# Stintcraft — iRacing Setup Studio

A browser tool for iRacing setup files (`.sto` v3 and `.json`). It reads setup files, shows the balance, suggests fixes, keeps a session brief with Season/BOP limits, compares setups, saves setups straight into the iRacing setups folder, creates a blank setup from car and track, and stores setups in the browser.

Live site on GitHub Pages: https://thibautieplayz.github.io/stintcraft-setup-studio/

## Current season limits

Built-in limits for the current iRacing season live in `src/lib/seasonLimits.ts`. For 2027 Season 1, every GT3 setup (including imported setups) keeps cold tyre pressures at 23.0 psi or higher, with or without a session brief. The file also lists the GT3 Balance of Performance changes from the iRacing 2027 Season 1 release notes, with the source link and the date checked. Update that file when iRacing starts a new season.

## Save to the iRacing setups folder

In Chrome or Edge on desktop, open Export → Save to iRacing folder. Pick `Documents/iRacing/setups` once. Stintcraft writes the `.sto` into the matching car folder and track folder, such as `ferrari488gt3evo/spa/`. The browser asks for folder access again if needed. Other browsers cannot write to a folder, so use the normal `.sto` download there.

## Create a setup

Open the garage and choose Create setup. Pick the car and the track from the lists. The setup starts empty, so you can tune it from scratch.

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

The checks in `tests/` cover setup advice, the solver, session brief limits, built-in season limits, iRacing folder matching, exports, packets, team files, telemetry, and preflight.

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
