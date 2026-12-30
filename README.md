# Stintcraft — iRacing Setup Studio

A browser tool for iRacing setup files (`.sto` v3 and `.json`). It reads setup files, shows the balance, suggests fixes, keeps a session brief with Season/BOP limits, compares setups, and stores setups in the browser.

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

The site runs as a Cloudflare Worker with static assets. It uses a D1 database with binding name `DB` for the encrypted Team garage relay. The worker creates the `team_rooms` table on first use.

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
