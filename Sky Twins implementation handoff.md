# Sky Twins: implementation handoff

Version 1 plan for a coding model starting from an empty folder · 27 December 2026

## How to use this

Give this whole document to the coding model. Ask it to do **one task at a time**, show the test output, and stop for your check before the next one. At the end, have it fill in the report at the bottom and bring that back.

## Instructions for the coding model

- This is a new, standalone repository. It is unrelated to any other project of the owner’s.
- Build tasks in order. Write the test first for all maths.
- Do not guess library APIs. Read the installed package’s types and `node_modules/@zodiacs/engine/docs`.
- If an expected value below does not match, stop and report it. Do not edit the test to pass.
- Commit after each task. Ask before adding a server, database, paid service or any feature not listed.

## Context from planning

**Idea.** A website where a person enters birth date, time and city, sees the sky of that moment (sky dome and orrery), finds days whose sky resembled it (“sky echoes”), and compares their sky with a friend’s. Later it may connect strangers as “sky twins”. The project is still exploratory.

**Owner.** Knows React, TypeScript, Tailwind, Node.js, Python and Git. Does not know Android development. Wants strong visuals and a simple first version.

**Source of the idea.** https://github.com/zodiacs-org/engine, published as `@zodiacs/engine`, a TypeScript astrology calculation library built on `astronomy-engine`.

**Decided**

- Flow: enter details, orrery winds back to the birth moment, see echoes, later join and meet twins.
- Full round sky dome with a few major constellations, like a very small Stellarium.
- Both kinds of echo: closest dates and famous days.
- Browser only for version 1. No accounts.

**Open**

- Final scoring method. Use the placeholder in Task 2.
- Western signs, Vedic, or a toggle. Use Western for now.
- Project name. “Sky Twins” is a working name.

**Scoring ideas discussed**

| Method | Meaning |
| --- | --- |
| Friendly | Count planets in the same zodiac sign |
| Strict | Closeness of each planet, zero beyond 30° apart |
| Pattern | Likeness of the angles between planets |
| Rarity weighting | Fast planets count more than slow ones |

**Facts that shape the design**

- Stars are a backdrop only and never enter the score. City and time change what is above the horizon.
- Western signs are twelve 30° slices from the March equinox. They differ from the constellations. Vedic signs are measured against the stars, about 24° apart from Western.
- Planet positions depend mostly on the date, so close twins will usually be born within days of each other.
- An exact repeat of all ten bodies on another date is practically impossible.
- A plain average of angle gaps inflates scores (over 90% with a planet 52° off), so it was rejected.
- Under the strict score, the sample birth date’s best echoes are only about 54%. Expect modest numbers.
- Astrology has no good scientific support. The site presents positions as astronomy and signs as tradition.
- Similar matching apps exist (Yod, Signz). Echoes and visuals are what set this apart.

**Later, not now.** Accounts, adults-only joining, nickname, match list, mutual “waves”, a shared twin question, opt-in contact sharing, then chat with block, report and delete-account. Others see only the score and matching planets, never birth details. Other ideas parked: planet meet-up finder, retrograde visualiser, sun path and solar panel tilt, cloud forecast, birthday poster.

## Stack and constraints

- Vite, React, TypeScript (strict), Tailwind, Vitest. Node 20.19+ or 22.12+.
- `@zodiacs/engine@3.0.0` and `astronomy-engine@2.1.19`, pinned. Pin every other dependency too.
- Drawing with SVG. No 3D library.
- Birth details stay in the browser: no network calls with them, no analytics, no storage.
- Credit the engine (MIT and CC-BY-4.0, keep its NOTICE) and d3-celestial (BSD 3-Clause, keep its copyright text).
- Must work on a phone screen and respect reduced-motion settings.

## Files

| Path | Job |
| --- | --- |
| `src/core/positions.ts` | Longitudes and signs |
| `src/core/score.ts` | Comparison score |
| `src/core/echoes.ts` | Echo search |
| `src/core/birth.ts` | Local time to UTC |
| `src/core/horizon.ts` | Sky to dome coordinates |
| `src/workers/echo.worker.ts` | Runs the search off the main thread |
| `src/data/` | Cities, famous days, stars, constellation lines |
| `src/components/` | BirthForm, SkyDome, Orrery, Echoes, Compare |

## Tasks

### Task 1: setup and positions

```ts
export const BODIES = ['Sun','Moon','Mercury','Venus','Mars','Jupiter','Saturn','Uranus','Neptune','Pluto'] as const;
export type Body = typeof BODIES[number];
export type Longitudes = Record<Body, number>; // geocentric ecliptic, 0 to 360
export function longitudesAt(utc: Date): Longitudes;
export function signOf(longitude: number): string; // 0-30 is Aries
```

Use `natalChart({utc: utc.toISOString()}).bodies`; each has `body`, `lon`, `sign`.

**Test:** for `2004-05-15T12:00:00Z`, in BODIES order, expect 54.98, 13.60, 29.20, 86.02, 95.15, 159.08, 100.26, 336.52, 315.40, 261.59 (tolerance 0.01).

### Task 2: score

```ts
export function gap(a: number, b: number): number; // shortest angle, 0 to 180
export function score(a: Longitudes, b: Longitudes, weights?: Partial<Record<Body, number>>): number;
```

Per body: `max(0, 1 - gap/30)`. Score is the weighted mean times 100, default weights all 1.

**Tests:** `gap(359, 1) === 2`; a sky against itself is 100; `2004-05-15T12:00Z` against `2002-06-05T12:00Z` is 51.9 (tolerance 0.1).

### Task 3: echo search

```ts
export interface Echo { date: string; score: number }
export function findEchoes(birthUtc: Date, onProgress?: (fraction: number) => void): Echo[];
```

- Check 12:00 UTC on every day from 1900-01-01 to 2100-12-31.
- Skip days less than 366 days from the birth.
- Take the highest scores first, keeping results more than 180 days apart. Return five.
- For speed, use `Ecliptic(GeoVector(body, date, true)).elon` from `astronomy-engine`. It matched the engine within 0.0001° at the sample date.

**Test:** for the sample date expect 2005-06-01 (54.4), 2002-05-09 (54.0), 2006-04-26 (53.0), 2003-05-15 (49.0), 1999-05-12 (47.8).

The scan took about 7 seconds in Node, so run it in a Web Worker with a progress bar.

### Task 4: birth input

Use `resolveBirth` from `@zodiacs/engine/geo` with `{date, time, timeZone, latitude, longitude, timeKnown}`. The field is `timeZone`, and the result’s `utc` is a Date.

- `src/data/cities.json`: about 50 cities, mostly Indian, each `{name, latitude, longitude, timeZone}`. Also allow manual entry. The library’s GeoNames client needs a hosted index, so leave it for later.
- Unknown time: pass `timeKnown: false` (noon is used) and label the Moon approximate.
- Allow dates from 1900 to today. Show clear errors.

**Test:** `2004-05-15`, `17:30`, `Asia/Kolkata` gives `2004-05-15T12:00:00.000Z`.

### Task 5: sky dome

- Copy `data/stars.6.json` and `data/constellations.lines.json` from https://github.com/ofrohn/d3-celestial. Coordinates are `[RA in degrees from -180 to 180, declination]`, J2000.
- Draw stars up to magnitude 4.5, and these constellations: Ori, UMa, Cas, Leo, Sco, Tau, Gem, Cyg, CMa, Cru.
- Convert with `Rotation_EQJ_HOR(time, observer)`. In the result x is north, y is west, z is up.
- `altitude = asin(z)`, `azimuth = atan2(-y, x)` (east positive), for a unit vector.
- `r = R * (90 - altitude) / 90`, `x = cx - r * sin(azimuth)`, `y = cy - r * cos(azimuth)`. North is at the top and **east on the left**.
- Planets: J2000 vectors from `Equator(body, time, observer, false, true).vec`, same rotation.
- Hide anything below the horizon and list hidden planets underneath. Add a time slider of 12 hours either side.

**Test:** at latitude 28.6, longitude 77.2, `2004-05-15T12:00Z`, the Sun is at azimuth 281.8, altitude 19.1 (tolerance 0.1, no refraction). Then compare one view by eye with Stellarium.

### Task 6: orrery

- Sun in the centre, planets on evenly spaced rings (not to scale).
- Angles from `EclipticLongitude(body, date)`, which is Sun-centred. Include Earth. Leave out the Sun and Moon.
- Animate the date from today back to the birth moment over about 6 seconds, then stop. Add replay and skip. With reduced motion, show the final frame only.
- Fast planets will blur during the rewind; that is acceptable.

**Test:** the final frame’s date equals the birth UTC.

### Task 7: echoes screen

- Five closest dates as cards. Tapping one shows both domes side by side (stacked on a phone), same place and clock time, with matching planets highlighted (gap under 10°).
- Famous days, scored against the birth sky: India’s independence (`1947-08-14T18:30Z`, New Delhi) and the first Moon landing (`1969-07-20T20:17Z`, shown from New Delhi since it was not on Earth). Add others only with a checked source.

### Task 8: compare a friend

Second birth form, both orreries or domes overlaid in two colours, the score, a per-planet table of gaps, and “Same Moon sign” style badges.

**Test:** identical details give 100, and swapping the two people gives the same score.

## Done for version 1

- All tests pass and the production build succeeds.
- It works on a phone-width screen.
- Two real people can compare skies and understand the result.
- README lists setup steps and credits.

## Report to bring back

Copy this, have the coding model fill it in, then add your own impressions.

```
Tasks finished:
Tasks unfinished or skipped, and why:
Repo link or file tree:
Library versions installed:
Test output (paste):
Expected values that did not match:
Changes from the plan, and reasons:
Errors still open (exact message and file):
Echo results for one real or made-up birth date:
Echo search time on a phone:

From me:
Screenshots:
Did the echoes and scores feel meaningful?
What friends said:
Scoring choice (strict / signs / pattern / mix):
Western or Vedic:
What I want next:
```

Remove real birth details before sharing the report.
