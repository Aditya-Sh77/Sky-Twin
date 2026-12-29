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
- Search for a planet, named star, or supported constellation to center the view.
- Open the menu to toggle sky layers and use the time control to explore nearby hours.
- Sky positions are calculated locally for the entered birth time and location.

## Data attribution

The bundled star and constellation data is from
[d3-celestial](https://github.com/ofrohn/d3-celestial), Copyright (c) 2015 Olaf
Frohn, and is distributed under the BSD 3-Clause License. See [NOTICE](./NOTICE)
for the required license text.
