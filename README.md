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
- Search for a planet, named star, or supported constellation to center the view.
- Click a visible star or solar-system body to show its name and sky-position
  details; unnamed catalog stars include their catalog ID and magnitude.
- Open the menu to toggle sky layers and use the time control to explore nearby hours.
- Sky positions are calculated locally for the entered birth time and location.
- The planetarium uses a background canvas worker when supported and falls back
  to main-thread rendering if the worker cannot start.
- A layered procedural skyline provides translucent hills, trees, and buildings;
  it is decorative rather than location-specific terrain.

## Data attribution

The bundled star and constellation data is from
[d3-celestial](https://github.com/ofrohn/d3-celestial), Copyright (c) 2015 Olaf
Frohn, and is distributed under the BSD 3-Clause License. See [NOTICE](./NOTICE)
for the required license text.
