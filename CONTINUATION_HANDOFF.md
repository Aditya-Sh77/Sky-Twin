# Sky Twins implementation handoff

## Goal and current scope

The user wants the birth-sky view to feel like a full Stellarium-style
planetarium, using the supplied fisheye screenshot as the visual reference.
Task 5 is active. Do not move to later features until the user approves the
visual result.

The current implementation is a standalone, full-viewport canvas planetarium.
It is not Stellarium itself. Keep birth data local; do not embed a remote
planetarium or send birth data to third parties. Do not copy Stellarium GPL
code/assets or add a GPL dependency without explicit approval.

## Repository

Project root:
`/mnt/3682545C82542323/HTML/Sky Twin/Sky-Twin`

Nested Git repository, branch `main`. The current implementation is uncommitted.
The workspace also contains unrelated untracked content outside this nested
repository; do not remove or alter it.

Previously committed tasks:

```text
969273c Sky view
3dbc9be Engine implementation
42ffbd2 Task 4: birth input and city form
cbd7c5d Task 3: echo search and worker
cdf2bbe Task 2: strict sky score and manual check page
85d2b68 Task 1: setup and positions
```

Current changed files:

```text
 M README.md
 M src/App.tsx
 M src/components/BirthForm.tsx
 M src/components/SkyDome.tsx
 M src/core/birth.ts
 M src/core/horizon.test.ts
 M src/core/horizon.ts
?? CONTINUATION_HANDOFF.md
?? NOTICE
```

Preserve these existing edits. Inspect `git status` before making further
changes; do not reset or revert the worktree.

## Current implementation

- `src/components/SkyDome.tsx` renders a full-viewport canvas with bright stars
  through magnitude 6 (5,044 catalog entries), nineteen named bright stars,
  planets, and ten constellation patterns.
- `src/core/horizon.ts` converts J2000 equatorial vectors to local horizon
  coordinates using `astronomy-engine` and projects them through a
  zenith-centered azimuthal-equidistant camera.
- The renderer now caches star/Milky Way/constellation/planet horizon vectors
  per time and location, builds the camera projector once per render, batches
  star circles, coalesces camera updates through `requestAnimationFrame`, and
  avoids resetting the canvas backing store when its dimensions are unchanged.
- Camera controls: drag/swipe, wheel, pinch, zoom buttons, heading/pitch.
- Search includes all planets, nineteen named bright stars, and ten
  constellation names.
- Search now reports that a target is below the horizon at the selected
  time/location instead of claiming it was centered.
- Menu toggles stars, constellation lines, labels, planets, grid, and Milky Way
  glow. A time slider/playback and fullscreen control are present.
- The Milky Way is a stylized glow along an approximate galactic plane, not a
  detailed texture.
- `ResolvedBirth` now carries latitude, longitude, and location name through
  the form to the sky; the view no longer relies on fixed Delhi coordinates.
- `README.md` contains current usage notes and `NOTICE` reproduces the
  d3-celestial BSD-3-Clause notice for bundled star/constellation data.

## Validation and browser checks

```text
npm test: 5 test files, 13 tests passed
npm run build: succeeded; non-fatal bundle-size warning (~917 kB)
npm run lint: passed
```

Browser page: `http://127.0.0.1:5173/`. The page was used to verify:

- Birth form to full-viewport sky flow for 2004-05-15 17:30 in New Delhi.
- The canvas rendered stars and constellation lines.
- Searching for Rigel displayed “Centered on Rigel”; resetting the view now
  clears the status.
- Searching for Pluto displayed “Pluto is below the horizon at this time and
  location”; resetting clears that status too.
- Saturn was above the horizon and centered at the chosen birth time.
- Sky grid and Milky Way menu toggles responded; the time slider advanced to
  the following morning.
- At 390x844, the canvas filled the viewport and top/bottom controls remained
  within bounds.
- After the renderer optimization, the hidden browser page rendered a
  1536x768 canvas with 1,157 sampled bright pixels, search/reset worked, the
  below-horizon message remained correct, and no new page errors were recorded.
- The browser page reports `document.visibilityState === "hidden"`. Scripted
  drag timing is dominated by automation overhead and is not a valid FPS
  measurement; do not cite it as app latency.

## Catalog/source research and selected direction

The user selected a lightweight procedural skyline, a source compatible with
the current BSD-3-Clause data attribution, and inclusion of deep-sky objects.
No new catalog files have been added yet.

- d3-celestial provides `stars.8.json` (41,411 entries, magnitude <= 8),
  `starnames.json` (4,869 HIP-keyed designations, including 602 proper names),
  and `dsos.6.json` (3,311 objects). These are in the same BSD-3-Clause
  repository as the existing data.
- Data-only gzip estimates from the upstream JSON: magnitude <= 6: 5,044 stars
  / 94 KB; <= 6.5: 8,874 / 164 KB; <= 7: 15,544 / 282 KB; <= 8: 41,411 /
  729 KB. DSO catalog: ~64 KB gzip. These are estimates, not measured production
  transfer sizes; names add some payload. Magnitude <= 7 is the suggested
  density/resource compromise, but confirm with the user before adding it.
- HYG v4.4 and OpenNGC carry CC BY-SA terms; Gaia DR3 is CC BY-NC 3.0 IGO; the
  NASA/HEASARC Bright Star Catalog page describes research-only use and says
  commercial licensing is not controlled by HEASARC. Avoid these sources for
  now.
- Official/source research: [d3-celestial](https://github.com/ofrohn/d3-celestial),
  [MDN canvas optimization](https://developer.mozilla.org/en-US/docs/Web/API/Canvas_API/Tutorial/Optimizing_canvas),
  [MDN OffscreenCanvas](https://developer.mozilla.org/en-US/docs/Web/API/OffscreenCanvas),
  [HYG license information](https://codeberg.org/astronexus/hyg),
  [Gaia data license](https://www.cosmos.esa.int/web/gaia-users/license),
  [HEASARC Bright Star Catalog](https://heasarc.gsfc.nasa.gov/W3Browse/star-catalog/bsc5p.html).

The current visual has not been approved by the user. Reopen/reuse the browser
page and compare the latest result to the supplied screenshot; do not claim
Task 5 is approved based only on build/tests.

## Immediate next steps

1. Ask the user before starting the next step. Their approved direction is a
   lightweight procedural skyline, but the horizon design should be shown for
   review before moving on to new catalogs/detail cards.
2. Next planned steps, one at a time with user approval: horizon ring/skyline;
   compatible star-name + magnitude<=7 and DSO catalogs; click-to-identify
   panel for solar-system bodies, stars, and DSOs.
3. Keep the work limited to Task 5 and do not claim visual approval.

## Relevant files

- `src/components/SkyDome.tsx` — canvas renderer, camera, controls, search
- `src/core/horizon.ts` — horizon conversion, camera projection, Sun position
- `src/core/horizon.test.ts` — projection and Sun tests
- `src/App.tsx` — birth form to planetarium navigation
- `src/components/BirthForm.tsx` — birth inputs and location selection
- `src/core/birth.ts` — local birth-time resolution and coordinates
- `src/data/stars.6.json`, `src/data/constellations.lines.json` — bundled sky data
- `README.md`, `NOTICE` — app usage and data attribution

## Established project facts

- Node 20.20.2, npm 10.8.2, React 19.3.1, Vite 8.4.5, TypeScript 7.1.2,
  Vitest 4.1.12, `astronomy-engine` 2.1.19.
- The New Delhi Sun sample at `2004-05-15T12:00Z` is approximately azimuth
  281.8°, altitude 19.1°.
- Projection tests cover zenith and cardinal orientation, below-horizon
  visibility, zoom, and aiming.
- The echo-search implementation remains slow (~33-34 seconds in Vitest).
  Performance work is out of current scope.
