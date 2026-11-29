# Paper Path

A pop-up papercraft route through the city. This prototype renders a walk from
SoHo to the Flatiron Building (and back) as a paper diorama: the route is a red
ribbon on a printed paper street map, placeholder buildings give the city its
texture, and real landmarks rise as hand-built paper pieces in the order you
would pass them.

## Run

Static site, no build step. Serve the folder and open index.html
(e.g. `python3 -m http.server`). Desktop-first; phones work, with the panel stacked.

- `?dir=reverse` or the "Flip direction" button walks Flatiron → SoHo.
- Drag to look around. Click the world to fold it flat and back up.

## Data

- Route and map data: OpenStreetMap contributors (Nominatim, Overpass), routing by OSRM (demo server).
- Baked into `data/` at build time by `tools/bake.mjs` (not needed at runtime).
- Landmark library: `data/nyc-library.json` (lat/lon + kind + banner per landmark, reusable per neighborhood).

## Credits

- Paper engine: [papercraft](https://github.com/xikhar/papercraft) (MIT), vendored under `papercraft/`.
- three.js r187, vendored under `vendor/`.
