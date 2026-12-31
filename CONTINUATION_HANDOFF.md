# Sky Twins implementation handoff

## Goal and current scope

The user wants the birth-sky view to feel like a full Stellarium-style
planetarium, using the supplied fisheye screenshot as the visual reference.
Task 5 is active. Do not move to later features until the user approves the
visual result. The user approved the object-details and layered horizon/nadir
changes. The magnitude-6.5 star and deep-sky catalog expansion is implemented
and still needs visual review.

The current implementation is a standalone, full-viewport canvas planetarium.
It is not Stellarium itself. Keep birth data local; do not embed a remote
planetarium or send birth data to third parties. Do not copy Stellarium GPL
code/assets or add a GPL dependency without explicit approval.

## Repository

Project root:
`/mnt/3682545C82542323/HTML/Sky Twin/Sky-Twin`

Nested Git repository, branch `main`, currently at `40af203 Sky view 2`.
Previous birth-flow and planetarium work is in the current `HEAD`. The
performance, object-picking, horizon, catalog, and worker changes are
uncommitted.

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
 M CONTINUATION_HANDOFF.md
 M README.md
 M src/components/SkyDome.tsx
 M src/core/horizon.test.ts
 M src/core/horizon.ts
 D src/data/stars.6.json
?? src/data/dsos.6.json
?? src/data/stars.6_5.json
?? src/core/skyPicking.test.ts
?? src/core/skyPicking.ts
?? src/core/skyRenderer.test.ts
?? src/core/skyRenderer.ts
?? src/core/skyRendererProtocol.ts
?? src/workers/skyRenderer.worker.ts
```

Preserve these existing edits. Inspect `git status` before making further
changes; do not reset or revert the worktree.

## Current implementation

- `src/components/SkyDome.tsx` renders a full-viewport canvas with 8,874 stars
  through magnitude 6.5 (509 proper names, 4,132 Bayer/Flamsteed/other
  designations), planets, ten constellation patterns, and 3,311 deep-sky
  objects.
- `src/core/horizon.ts` converts J2000 equatorial vectors to local horizon
  coordinates using `astronomy-engine` and projects them through a
  zenith-centered azimuthal-equidistant camera.
- The renderer now caches star/Milky Way/constellation/planet horizon vectors
  per time and location, builds the camera projector once per render, batches
  star circles, coalesces camera updates through `requestAnimationFrame`, and
  avoids resetting the canvas backing store when its dimensions are unchanged.
- Star style groups and fixed sky-grid vectors are precomputed; projected
  star coordinates use reusable typed buffers, and repeated projection paths
  reuse output points to reduce per-frame allocation and garbage collection.
- Same-style sky-grid, constellation, and horizon-tick segments are now
  accumulated into shared canvas paths to reduce stroke calls without removing
  visual layers.
- When supported, an OffscreenCanvas worker renders the sky and returns
  transferable ImageBitmap frames; camera updates are coalesced in the worker.
  If worker setup or rendering fails, the same renderer falls back to the
  main-thread canvas and surfaces a status message.
- The view draws a camera-projected altitude-zero horizon ring, azimuth ticks,
  cardinal labels, and a three-layer procedural silhouette with distant ridges,
  rolling hills, trees, and buildings. It is generic, not location-specific
  terrain. Below-horizon objects within the camera field remain visible through
  translucent layers as an educational ghost view, not as a claim that they
  are physically visible through the ground.
- Drag/swipe pitch spans zenith to nadir (-90° to +90°); wheel, pinch, and zoom
  buttons retain their existing behavior.
- Tapping a visible star, solar-system body, or deep-sky object opens details
  with its name/designation or catalog identifier, magnitude when known,
  apparent size for deep-sky objects, altitude, azimuth, and below-horizon
  status. A 6 px movement threshold distinguishes taps from drags.
- Search includes all planets, star proper names/designations, ten
  constellation names, and deep-sky catalog identifiers. Searching a deep-sky
  object re-enables that layer if it was hidden.
- The deep-sky layer is on by default and has a menu toggle. Unknown-magnitude
  objects are revealed at zoom 1.5 or greater; known-magnitude objects remain
  visible at the full-sky zoom.
- Search now reports that a target is below the horizon at the selected
  time/location instead of claiming it was centered.
- Menu toggles stars, constellation lines, labels, planets, grid, and Milky Way
  glow. A time slider/playback and fullscreen control are present.
- The Milky Way is a stylized glow along an approximate galactic plane, not a
  detailed texture.
- `ResolvedBirth` now carries latitude, longitude, and location name through
  the form to the sky; the view no longer relies on fixed Delhi coordinates.
- `README.md` contains current usage notes and `NOTICE` reproduces the
  d3-celestial BSD-3-Clause notice for bundled star, constellation, and
  deep-sky data.
- `src/core/horizon.ts` rejects out-of-FOV directions before expensive
  projection math. A 30-update browser drag sample at 1910x1126 improved from
  10.1 ms median / 17.3 ms p90 / 30.1 ms max to 7.45 ms / 12.7 ms / 16.9 ms.
  These are worker draw/bitmap-transfer timings, not end-to-end frame times.
- After adding the 6.5-magnitude and DSO catalogs, a 30-update drag sample at
  1910x1126 measured 6.2 ms median / 9.2 ms p90 / 10.6 ms max after filtering
  unknown-magnitude DSOs at full-sky zoom. This is a separate scripted sample,
  not an end-to-end frame-rate guarantee.

## Validation and browser checks

```text
npm test: 7 test files, 20 tests passed
npm run build: succeeded; non-fatal bundle-size warning (~1.51 MB minified,
353.53 KB gzip)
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
- After the initial horizon feature, the same browser flow rendered a 1536x768
  canvas, kept Rigel search working, and recorded no page errors. The user
  later approved the translucent skyline and nadir panning refinement.
- The latest renderer optimization was smoke-tested in the browser at 1536x768;
  stars, constellation lines, and the horizon remain visible while panning.
  The worker bundle loaded and no renderer fallback status appeared. The
  integration tab reports `document.visibilityState === "hidden"`, so no
  reliable FPS or frame-time claim can be made from its timings.
- The browser page reports `document.visibilityState === "hidden"`. Scripted
  drag timing is dominated by automation overhead and is not a valid FPS
  measurement; do not cite it as app latency.
- Browser smoke check after object picking: searching for Sun, then tapping
  the centered canvas target, displayed the Sun details card with altitude and
  azimuth.
- Browser smoke check after the layered horizon: vertical dragging moved the
  horizon from an interior arc to the view rim at nadir; below-horizon content
  remained visible through the translucent silhouette. No worker fallback was
  shown. A single settled nadir draw sample was 8.8 ms; do not treat it as an
  FPS guarantee.
- Browser smoke check after catalog expansion: searching for M 45 at a visible
  time and tapping its centered marker showed its Star-forming region type,
  magnitude, apparent size, altitude, and azimuth. Searching/tapping Sirius
  showed the proper name, magnitude, and HIP 32349. The deep-sky layer toggle
  was verified in the settings menu.

## Catalog/source research and selected direction

The user selected a lightweight procedural skyline, then explicitly selected
magnitude 6.5 stars with names/designations and the d3-celestial DSO catalog.
The transformed data files contain 8,874 stars and 3,311 DSOs.

- d3-celestial provides `stars.8.json` (41,411 entries, magnitude <= 8),
  `starnames.json` (4,869 HIP-keyed designations, including 602 proper names),
  and `dsos.6.json` (3,311 objects). These are in the same BSD-3-Clause
  repository as the existing data.
- The transformed app data is about 178 KB gzip for stars/names and 46 KB gzip
  for DSOs. These are measured file sizes before bundling, not transfer sizes
  for the full production bundle.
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

The user approved the horizon and nadir view. The catalog additions still need
their visual review; do not claim Task 5 is fully approved based only on
build/tests.

## Immediate next steps

1. Ask the user to review the denser star field, names/designations, and
   deep-sky markers/details. They reported the FOV-culling performance change
   felt smoother.
2. Keep the work limited to Task 5 and do not claim overall visual approval
   until the latest catalog changes have been reviewed.

## Relevant files

- `src/components/SkyDome.tsx` — canvas renderer, camera, controls, search
- `src/core/horizon.ts` — horizon conversion, camera projection, Sun position
- `src/core/horizon.test.ts` — projection and Sun tests
- `src/App.tsx` — birth form to planetarium navigation
- `src/components/BirthForm.tsx` — birth inputs and location selection
- `src/core/birth.ts` — local birth-time resolution and coordinates
- `src/data/stars.6_5.json`, `src/data/dsos.6.json`,
  `src/data/constellations.lines.json` — bundled sky data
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
