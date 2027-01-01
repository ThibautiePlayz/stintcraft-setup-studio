# Stintcraft — Setup Studio (iRacing + Le Mans Ultimate)

A browser tool for setup files from two sims. Choose the page for your sim:

- **iRacing**: `index.html` (Setup Studio) and `drop.html` (Auto Drop), using `.sto` v3 and `.json`.
- **Le Mans Ultimate**: `lmu.html` (Setup Studio) and `drop-lmu.html` (Auto Drop), using `.svm`.

Both pages share the same code base. The page path selects the game (`src/lib/game.ts`). iRacing stays the default.

The tool reads setup files, shows the balance, suggests fixes, keeps a session brief with season/BoP limits, compares setups, saves setups straight into the sim folder (Chrome or Edge), creates a blank setup from car and track, and stores setups in the browser.

## Setup pages

- iRacing: https://thibautieplayz.github.io/stintcraft-setup-studio/
- LMU: https://thibautieplayz.github.io/stintcraft-setup-studio/lmu.html
- iRacing Auto Drop: https://thibautieplayz.github.io/stintcraft-setup-studio/drop.html
- LMU Auto Drop: https://thibautieplayz.github.io/stintcraft-setup-studio/drop-lmu.html

## Le Mans Ultimate

The LMU page reads and writes `.svm` text files and keeps the original file layout, headers, comments and non-numeric lines. Garage controls use LMU units: tyre pressure in kPa, camber and toe in degrees, ride height in mm, brake bias in front %, and springs, dampers, ARBs, wing, fuel and differential as `.svm` setting indexes. Only pressure, brake bias and ride height display comments are refreshed on edit; unchanged lines keep their original text.

The LMU BoP limits come from the official **Le Mans Ultimate Balance of Performance V1.5.0.2 (15 December 2026)** PDF. Data lives in `src/data/lmuBop.ts` with the source link, date and version. LMGT3 cars get rear wing limits (BoP wing degree range converted to `.svm` wing settings) and minimum ride height limits for front and rear. Hypercars show the BoP note (mass, power, energy, docking) but no slider limits. Cars without a BoP row (LMP2, LMP3, GTE) have no built-in slider limits.

LMU setup files stay in `UserData/player/Settings/<track folder>/<file>.svm`. Export → Save to LMU Settings folder writes there, and Auto Drop bulk-posts `.svm` files by track. The helper script writes both iRacing `.sto` files and LMU `.svm` files.

Sample setups are real `.svm` files. Track list and car classes follow LMU (LMGT3, Hypercar, LMP2, LMP3, GTE).

## iRacing

Built-in limits for the current iRacing season live in `src/lib/seasonLimits.ts`. For 2027 Season 1, every GT3 setup (including imported setups) keeps cold tyre pressures at 23.0 psi or higher, with or without a session brief. The file also lists the GT3 Balance of Performance changes from the iRacing 2027 Season 1 release notes, with the source link and the date checked. Update that file when iRacing starts a new season.

## Save to the setup folder

In Chrome or Edge on desktop, open Export → Save to iRacing folder and pick `Documents/iRacing/setups` once, or open Export → Save to LMU Settings folder and pick `UserData/player/Settings` once. Stintcraft writes the file into the matching car/track folder (iRacing) or track folder (LMU). The browser asks for folder access again if needed. Other browsers cannot write to a folder, so use the normal file download there, or use Auto Drop with the helper.

## Development

```bash
npm ci
npm run dev          # Vite dev server on http://localhost:3000
npm run typecheck
npm test             # iRacing + LMU checks
npm run build:pages  # production build with /stintcraft-setup-studio/ base
```

The LMU entry pages are `lmu.html` and `drop-lmu.html` (`vite.config.ts` lists them as inputs). `?game=lmu` also selects LMU mode.

BoP data source: https://lemansultimate.com/wp-content/uploads/2026/12/LMU_BOP_1.5.0.2_Marked-up.pdf

The checks in `tests/` cover setup advice, the solver, session brief limits, built-in iRacing and LMU BoP limits, folder matching, `.sto` and `.svm` round trips, imports/exports, Auto Drop previews, packets, team files, telemetry, and preflight.
