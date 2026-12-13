# Atlas pipeline

Offline generator that turns a country's real boundary and city list into the
per-country JSON the game loads from `src/game/countries/`, plus the painted map
each country is played on.

Nothing here runs in the browser. The output is committed data: one JSON per
country, one `*.webp` per country map, one `world.webp`.

## The rules, as he set them (13 Dec)

Province counts, by country area in km². One named value per band; change a value
here and every country in that band follows. `hex_layout.py`,
`BAND_KM2_PER_DISTRICT`:

| country area (km²) | km² per province |
| --- | --- |
| under 500,000 | 8,000 |
| under 1,000,000 | 12,000 |
| under 10,000,000 | 16,000 |
| under 30,000,000 | 30,000 |

- `MAX_DISTRICTS = 250` (hex_layout.py): no country may exceed 250 provinces.
- Floor of one province per city: no city is left without ground of its own.
- Small-country ladder (`hex_layout.py`, in `layout()`), applied on top of the
  bands:
  - under 20,000 km²: one city, no districts inside it, the city patch is the
    whole province
  - 20,000 to 50,000: one city, one province
  - 50,000 to 100,000: two cities, two provinces
  - above 100,000: the band arithmetic above
- Where the ladder cuts cities, the capital stays and the next kept city is the
  country's main city by measured urban area. `SMALL_CITY_COUNT` in
  `geography.py` holds the cut, `build_hex.py` applies it.
- Named provinces: Palestine is one city, القدس, holding two provinces, القدس and
  غزة (`PROVINCE_NAMES` in `hex_layout.py`). غزة province is the ground on غزة's
  side of the line between the two cities, which is the strip itself.
- When a country's province count equals its city count (Jordan, the Emirates),
  the country is split by the line between the seats, so each city holds its own
  ground. No leftover ground is folded into one city.
- `CITY_PATCH_WIDTH = 126.0` map units (`hex_layout.py`, `render.py`,
  `pack.py`): the city patch as Cairo is drawn in the live game, 126 by 109.1 map
  units, radius 63. One size for every city in every country. Nothing scales with
  the country, the real urban area, or hand tuning per city.
- The patch is the city's own ground: it is stored as `visualD` on the city cell
  and the painted urban texture stops at it, so a city never stains its whole
  province.

## Country areas

`COUNTRY_AREA_KM2` in `hex_layout.py`. Source: Wikipedia, "List of countries and
dependencies by area", read 13 Dec 2026. Three exceptions, from the countries'
own pages: Qatar 11,581 and Lebanon 10,452. Palestine 6,020 is the West Bank
(5,655) plus Gaza (365).

| ISO | km² | ISO | km² | ISO | km² |
| --- | --- | --- | --- | --- | --- |
| EGY | 1,001,450 | IRQ | 438,317 | JOR | 89,318 |
| SDN | 1,878,000 | SYR | 185,180 | ISR | 21,937 |
| KWT | 17,818 | YEM | 455,503 | PSE | 6,020 |
| QAT | 11,581 | LBY | 1,759,540 | ARE | 83,600 |
| ERI | 117,600 | OMN | 309,500 | LBN | 10,452 |
| DJI | 23,200 | ETH | 1,104,300 | SOM | 637,657 |
| SAU | 2,149,690 | TUR | 783,562 | | |
| IRN | 1,648,195 | | | | |

## Running it

    python3 build_hex.py [ISO ...]        # boundaries + city lists -> topo/<ISO>.json
    python3 render.py [ISO ...|all|world] [--cached-terrain]   # -> build/*.webp
    python3 pack.py                       # -> game country JSON + public/maps/*.webp

`build_hex.py` with no arguments rebuilds every country in `ROSTER`
(`geography.py`). Egypt keeps its live-build outline unless `EGY_LAYOUT=rule`.

Inputs the pipeline expects, not stored here:

- `/tmp/geo/adm0/<ISO>-ADM0.geojson`: country boundaries
- `/tmp/game/src/game/countries/<ISO>.json`: the game's city list for that country
  (a copy of the current ones is in `data/countries/`)

## Data in this directory

- `data/countries/`: the 21 packed country JSONs the game loads, as built.
- `data/urban-measurements.json`: measured built-up area in km² per city, used to
  pick which cities survive the ladder. Produced by `measure/measure.py` from
  ESA WorldCover built-up pixels (`measure/get.py` fetches the tiles).
- `data/urban-measurements-raw.json`: the same measurement with pixel counts,
  sample resolution and whether the sample touched its window edge.
- `data/city-footprints.json`: real city footprints, kept as the source record.
- `data/disputed.json`, `data/pse_admin0.geojson`: boundary exceptions
  (East Jerusalem, Golan, Palestine's own outline).

## Adding a country

Steps 1 to 3 are data work, 4 to 6 are automatic, 7 is game work.

1. Boundary: get the country's ADM0 polygon into `/tmp/geo/adm0/`, add its ISO to
   `ROSTER` and its area to `COUNTRY_AREA_KM2`.
2. City list: names in Arabic, longitude and latitude, capital flag, and a stable
   id per city, in the game's country JSON. Cities need a measured built-up area
   in `data/urban-measurements.json` (run `measure/measure.py`).
3. Roster entry in `src/game/world/countries.json`: Arabic and English name,
   centre point, the two descriptive lines.
4. `build_hex.py ISO` cuts the provinces by the rules above.
5. `render.py ISO` paints the country map, and `render.py world` repaints the
   world map. The terrain bake downloads elevation and land cover tiles the first
   time, which is the slow part.
6. `pack.py` writes the game JSON and copies the maps.
7. Game side: `world/neighbours.json` needs the border drawn against each
   neighbour, `world/atlas-connections.json` needs the cross-border province
   pairs (they can be derived from the packed polygons, but that step is not
   written yet), and `cities.ts` needs a city-to-province mapping only for
   countries that use their real admin subdivisions (Ethiopia, Saudi Arabia,
   Turkey today).
