# Sky Twins

Sky Twins compares birth-sky positions and includes an interactive planetarium
view for the selected birth time and location.

## Development

```bash
npm install
npm run dev
```

Run the automated checks with `npm test`, `npm run lint`, and `npm run build`.

## Planetarium controls

- Drag or swipe the sky to look around; use the wheel, pinch, or zoom buttons to zoom.
- Drag vertically to explore from the zenith through the horizon to the nadir.
- Search for a planet, named/designated star, supported constellation, or
  deep-sky catalog object to center the view.
- Click a visible star, solar-system body, or deep-sky object to show its name
  and sky-position details; stars include their HIP ID and magnitude, and
  deep-sky objects show their type, magnitude when known, and apparent
  dimensions.
- Toggle deep-sky objects from the sky-layers menu.
- The catalog includes 8,874 stars through magnitude 6.5 and 3,311 deep-sky
  objects; deep-sky entries with unknown magnitude appear when zoomed in.
- Open the menu to toggle sky layers and use the time control to explore nearby hours.
- Sky positions are calculated locally for the entered birth time and location.
- The planetarium uses a background canvas worker when supported and falls back
  to main-thread rendering if the worker cannot start.
- A layered procedural skyline provides translucent hills, trees, and buildings;
  it is decorative rather than location-specific terrain.

## Data attribution

The bundled star, constellation, and deep-sky data is from
[d3-celestial](https://github.com/ofrohn/d3-celestial), Copyright (c) 2015 Olaf
Frohn, and is distributed under the BSD 3-Clause License. See [NOTICE](./NOTICE)
for the required license text.
