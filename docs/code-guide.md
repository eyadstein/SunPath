# SunPath code guide

A walkthrough for someone changing SunPath: how the modules fit, where the numbers come from, what the frame loop does, and the traps that cost time when editing.

The app is plain JavaScript ES modules + Three.js r170, loaded straight from `index.html` (no bundler, no build step). `server.py` is a static file server plus two small API proxies.

## Big picture

```
index.html  ──importmap──▶ Three.js r170 (jsDelivr CDN)
    │
    └─ type=module ─▶ js/main.js   (the ONLY wiring module)
                         │ creates scene, camera, renderer, OrbitControls
                         │ calls every module's create/init function
                         │ owns camera presets, tour, sound UI, quality, LOD
                         │ runs the requestAnimationFrame loop
                         ▼
  ┌───────────────┬────────────────┬─────────────────┬─────────────────┐
  │ city.js       │ sun.js         │ panels.js       │ weather-effects │
  │ + cairo-data  │ + solar/calendar│ traffic/people │ + weather.js    │
  │ + geography   │                │ ambience        │                 │
  │ + facades     │                │                 │                 │
  │ + materials   │                │                 │                 │
  └───────────────┴────────────────┴─────────────────┴─────────────────┘
                         ▲ ui.js (state + DOM + fetch)
                         │  ├─ solar.js, investor.js, report.js, tour.js (pure helpers)
                         │  └─ /api/weather, /api/pvgis ─▶ server.py ─▶ Open-Meteo, PVGIS
```

Rules of the codebase:

1. **`js/main.js` is the only module that wires scene modules together.** Scene modules receive their dependencies as arguments; they do not import each other's scene instances or touch each other's DOM.
2. **Pure logic is separated from Three.js/DOM** (`geography.js`, `calendar.js`, `solar.js`, `investor.js`, `report.js`, `weather.js`, `quality.js`, `tour.js`). That is what the HTML tests import directly.
3. **No bundler, no npm dependencies at runtime.** Adding an import of a package that is not in the import map (`three`, `three/addons/`) will fail in the browser. Tests that import Three.js also use the same import map from `tests/*.test.html`.
4. **Comments explain why, not what**, and are in English.

## Coordinate system and geography

- Origin: 30.0444° N, 31.2357° E (central Cairo). **1 scene unit = 1 metre. +X = east, −Z = north, +Y = up.**
- `js/geography.js`: `project(lat, lon)` → `{ x, z }`; `unproject(x, z)` → `{ lat, lon }`.
  - `METRES_PER_DEG_LAT = 110540`; `METRES_PER_DEG_LON = 111320 * cos(30.0444°)` ≈ 96,362.79.
  - `WINDOW = { latMin: 30.0385, latMax: 30.0605, lonMin: 31.213, lonMax: 31.243 }`; `WINDOW_BOUNDS` precomputes the x/z extents.
  - This is a flat local tangent-plane approximation, fine for a ~3 km window, not a global map projection.
- `describeBuilding(building)` formats the human-readable building line (type, dimensions, OBB caveat, OSM source) used in the inspector and report.
- `js/cairo-data.js` is a single generated `CAIRO_DATA` object committed to the repo: roads (with bridge runs, decks, ramps, joints), Nile water polygons, 329 OSM buildings (79 original + 250 Phase 10 additions; `w`, `d`, `rot`, `h`, `heightSource`, `approximate`), 7 illustrative service/demo buildings, parks, trees, lamps, landmarks. Regenerating it is a separate OSM extraction step; do not hand-edit large parts without keeping the schema.

## Module-by-module

### `index.html`, `css/style.css`

- Import map pins `three@0.170.0` and `three/addons/` to jsDelivr.
- All UI is static markup; `ui.js` and `main.js` fill it by id. Elements referenced by JS must keep their ids.
- Loading overlay: `#loading-overlay` with `#loading-title`, `#loading-detail`, `#loading-retry`. Inline script switches to the slow-load message after 12 s. `body.ready` hides the overlay.
- Key controls: `#hour`, `#day`, `#month`, `#day-of-month`, `#speed`, `#play`, `#weather-mode`, `#quality-mode` (with `#quality-label`), sound (`#sound-toggle`, `#sound-volume`, `#sound-volume-label`), camera (`#camera-preset`, `#reset-view`, `#focus-tower`, `#tour-start`, tour card `#tour-card`), inspector (`#inspector`, `#building-name`, `#add-layout`, `#clear-panels`, `#tariff`, `#install-cost`, `#price-date`, `#price-source`, `#add-compare`, `#export-report`, `#retry-pvgis`), portfolio (`#portfolio`, `#ranking-list`, `#compare-table`, `#close-portfolio`), weather (`#weather-card`, `#weather-label`, `#weather-temp`, `#weather-meta`, `#retry-weather`), energy (`#energy-source`, `#annual-label`, …).
- CSS uses small media queries at the end of `style.css` for ≤1120 px and ≤700 px; mobile uses `body.controls-open`, `body.inspector-open`, `body.portfolio-open`, `body.touring`, `body.low-quality` state classes.

### `js/main.js` — the wiring hub

Responsibilities, in file order:

1. **Renderer setup**: WebGL2 anti-aliased renderer with ACES tone mapping and soft shadows; a `try/catch` around renderer creation calls `showFatal()` if WebGL is unavailable.
2. **OrbitControls**: damping, `maxPolarAngle = Math.PI / 2.08` (stops going under ground), `minDistance = 30`, `maxDistance = 6000`. Camera: `PerspectiveCamera(48, aspect, 8, 14000)`.
3. **Construction**: `createCity(scene)` → `createSun(...)` → `createWeatherEffects(...)` → `initUI()` → `initPanels(...)` → `ui.bindPanels(panels)` → `createTraffic`, `createPeople`, `createAmbience`, `createSoundscape`.
4. **Quality/LOD**: `applyQuality(low)` applies `qualitySettings()` from `quality.js` (pixel ratio, shadow map, sun shadow), toggles birds/vehicles/signals/people, updates `#quality-mode`/`#quality-label` and `body.low-quality`. `updateLOD()` runs every frame and shows `city.facadeMeshes` only when `facadeDetailVisible(cameraDistance, quality.low)`.
5. **Project-selection focus**: `ui.bindCity(city, { focusBuilding })` selects the building and flies the camera to it (used by the rankings list).
6. **Camera presets** from `cameraPresets(city)` (`overview`, `tower`, `tahrir`, `nile`, `rooftop`) populated into `#camera-preset`; `moveToOffset(target, offset, duration)` eases camera and target together (900 ms default). `#reset-view` → overview, `#focus-tower` → tower.
7. **Guided tour**: `createTour(TOUR_STEPS, { onStep, onDone })`; starting pauses the clock and remembers the previous play state; steps call `ui.applyPreset(...)` and fly to each step's camera preset; exiting/finishing restores the clock state.
8. **Sound UI**: renders supported/enabled/volume labels; `AudioContext` is created on first enable.
9. **Frame loop** (`animate()`):

   ```js
   dt = min(clock.getDelta(), .1)
   advancedHours = ui.tick(dt)           // advances clock, soiling, requests weather by hour bucket
   sun.update(month, hour, day, weather, year)
   weatherEffects.update(weather, dt)
   panels.update(sunDir, weather, soiling, advancedHours, calendar)
   ui.setSolar(sun.getPosition(), panels.getTotalPowerKW())
   city.animate.forEach(step => step(dt, weather))
   traffic.update(dt); people.update(dt); ambience.update(dt, weather.wind)
   controls.update(); updateLOD(); renderer.render(scene, camera)
   ```

   After the first rAF, `body.ready` is added, hiding the loading overlay.
10. **Resize**: updates camera aspect, pixel ratio (via `qualitySettings`), renderer size.

### `js/city.js`, `js/facades.js`, `js/materials.js`

- `createCity(scene)` returns `{ roofs, obstacles, pickables, focus, nightLights, animate, bridgeInfo, water, parks, materials, urbanGround, waterMaterial, pavements, palms, palmMeshes, treeMeshes, facadeMeshes, routes, namedBridges, geography }`.
- **Build order matters**: roads → parks → buildings (each building calls `facades.add(body, data, detailColor)`) → `facades.build(scene)` → tower → trees → palms → lamps. Facade batches must be built after all buildings are added.
- `pickables` are what the raycast in `panels.js` / `ui.js` can select (building bodies, roofs, parks). `obstacles` are what shadow rays and slot-blocking tests hit (bodies, roofs, roof equipment, dome/minaret parts, tower, trees, palms). A new solid object that should shade roofs must be pushed into `obstacles`.
- **Shared caches** in `city.js`: module-level `matCache`/`geoCache` via `mat(color, roughness, side)` and `geo(key, make)`. Reuse them for repeated materials/geometries; adding a new material per building defeats the Phase 8 gains and breaks the shared-material expectations in `tests/performance.test.html`.
- Building meshes carry `mesh.userData.building = info` where `info` has `{ id, name, type, kind, x, z, w, d, rot, h, height, area, usable, roof, source, approximate, illustrative, osmId, heightSource, installedCount, installedKwp, ... }`. `roof` is a tagged roof mesh whose `userData.building` points back to the same object.
- `facades.js`: `PROFILES` holds per-kind window proportions, floor height and bay spacing. `createFacadeBatch()` collects window matrices per `kind + detailColor` across every building and builds one `InstancedMesh` per batch (14 window batches in the current data) plus 2 shared balcony batches (slab and rail). Each body still gets `body.userData.facade = { profile, sides, windowCount, balconyCount, rows }`. All 16 meshes are exposed as `city.facadeMeshes` so the LOD/quality code can hide them.
- `materials.js`: procedural canvas textures (ground, lawn, concrete bump, water normal map) cached by key; `createMaterials()` returns the shared material set; `wallMaterial(color)` and `roofMaterial()` are cached helpers.

### `js/sun.js`, `js/calendar.js`

- `sunPosition(month, hour, latitude, dayOfMonth)` uses declination `23.44° · sin(360°/365 · (day − 81))` and hour angle `(hour − 12)·15°`; returns `{ altitude, azimuth }` in radians. It assumes local solar time (12:00 = noon) and a 365-day non-leap year (`MONTH_STARTS` has no leap offset).
- `daylightHours`, `moonPhase(dayOfYear, year)` (synodic month 29.530588853 days from a 2000 epoch), `moonDirection`.
- `createSun(scene, nightLights, { center, shadowSpan })` returns `{ update, setShadows, getDirection, getPosition, getMoonInfo, moonMesh }`. It owns the directional sun light, hemisphere/ambient lights, sky background colour blending (`SKY_NIGHT = 0x0b1d3a`), sun sphere, painted moon sprite, stars, moon light and night lamp intensities. Weather dims sun light by cloud/dust/rain. The sky/fog background is overwritten each frame, so do not set `scene.background` for visual styling elsewhere.
- `calendar.js`: `MONTH_LENGTHS` (non-leap), `MONTH_NAMES`, `daysInMonth`, `monthDayToDayOfYear` (clamps day), `dateParts(dayOfYear)`. The HTML range inputs use day-of-year 1..365.

### `js/solar.js`

Pure shared constants and formulas (also imported by tests):

- `BASE_YIELD_KWH_PER_KWP = 1500` — admitted fallback when PVGIS is unavailable, never labelled PVGIS.
- `CLEANING_THRESHOLD = .10`, `SOILING_RATE_PER_DAY = .00018` (0.018%/day), `TILT_DEG = 18`.
- `solarDirection(month, hour, dayOfMonth, latitude)` — unit vector towards the sun in scene coordinates (+Z is south, so panels face +Z).
- `monthlySolarShares(latitude, tiltDeg)` — clear-sky tilted-plane incidence integrated over the 15th of each month every 0.25 h, normalised to sum 1; used for monthly/annual breakdown when PVGIS is unavailable.
- `energySummary(kwp, yieldKwhPerKwp, monthIndex, monthlyShares)`; `peakSolarHour`.
- `nextCleaningDate(startDateString, soiling, ratePerDay, threshold)` — returns `{ days: 0 }` if already at/over threshold, otherwise adds `ceil((threshold − soiling) / rate)` days.
- `roofSuitability(building, gridInfo)` — returns `{ suitable, reasons[] }`. Parks/bridges/tower/no-roof are unsuitable; all slots blocked makes it unsuitable; mosque/heritage/illustrative/approximate OBB notes are added as reasons.

### `js/panels.js`

- Constants: `PANEL_PEAK_KW = .4` (400 W), `POTENTIAL_KWP_PER_M2 = .18`, panel footprint 1.72 × 1.05 m, `PANEL_EFFICIENCY = PANEL_PEAK_KW / (1.72 * 1.05)` kWp/m². `TILT = 18°`, `PANEL_NORMAL = (0, cos 18°, sin 18°)` (+Z south). `SLOT_W = 2.05`, `SLOT_D = 1.35`, `EDGE_MARGIN = .8`, `CLICK_DRAG_LIMIT = 5 px`, `DUPLICATE_RADIUS = .9 m`.
- `initPanels(scene, camera, renderer, city, onSelect)` returns `{ update, getTotalPowerKW, getStats, getRoofInfo, addLayout, clear, selectBuilding }`.
- **Roof grid**: each roof gets a centred grid of panel slots; slots whose box intersects a taggable blocker above the roof top are marked `blocked` and left out of the hover outline (`THREE.LineSegments` with `userData.slotGrid = true`). `blockerLabel()` classifies dome/minaret/roof unit/tree/tower/neighbour by geometry signature — changing those geometries means updating `blockerLabel()`.
- **Capacity cap**: `maxPanels(building) = floor(usableArea * 0.18 / 0.4)`.
- **Pointer handling** (the only canvas raycasting for selection): `pointermove` shows the hovered roof's grid; `pointerdown`/`pointerup` within 5 px is a click; `pick()` selects the hit building (`onSelect` → `ui.select`) and, if the hit object is a roof, places a panel in the clicked slot when it is usable, unoccupied, under the capacity cap, not within 0.9 m of an existing panel, and clear of obstacles. Touch uses the same pointer events. Orbit drags are ignored. `ui.bindPanels(panels)` only wires `#add-layout` and `#clear-panels` to the panel API.
- **Power** per panel: `400 W × incidence × max(0, 1 − cloud/100) × (1 − soiling) × dustFactor × temperatureFactor`, zero when the sun is below the horizon or the panel is shaded (per-panel raycast against `city.obstacles` each frame). `temperatureFactor = max(.72, 1 − .004 × (moduleTemperature − 25))` with `moduleTemperature = airTemp + 25 − min(wind × 0.12, 8)`; `dustFactor = 1 − weather.dust`. When `hours > 0`, energy accumulates (`panel.energyKwh += power * hours`) so installed panels track simulated energy and efficiency. Panels are tinted blue (sunny) or red (shaded).
- **Shading**: `computeShade()` samples up to ~24 open slots on the selected roof with rays towards the sun against `city.obstacles` (`raycaster.far = 400`); updates are throttled (only when sun direction changes or every 200 ms). `shadeFraction` is scanned by `ui.js` into the shading line. This is geometric, not a horizon survey.
- `selectBuilding(building)` calls `onSelect` immediately; `ui.bindPanels(panels)` stores the API used by the inspector (add layout, clear, stats, roof info).

### `js/weather.js`, `js/weather-effects.js`

- `weather.js` is pure: `PRESETS` (`clear`, `cloud`, `dust`, `rain` — label, temperature, cloud, wind, rain, dust), snapshot builders `presetWeather`, `loadingWeather`, `unavailableWeather`, `weatherFromDay(payload, hour, timeLabel, todayDate)` (historical/forecast hourly payload), `weatherFromLive(payload, ...)`, `weatherSummary(snapshot)` (card text/icon/meta), `weatherForPhysics(snapshot)` (falls back to an explicit clear-sky 25 °C baseline with `unavailable: true`, never zero-filled fake observations). `dustAttenuation(dustUgM3)` maps dust concentration to a 0..~0.35 attenuation factor.
- `cairoNow()` uses `Africa/Cairo` parts; `dateStringForDay(dayOfYear, year)` maps the app's non-leap day-of-year to `YYYY-MM-DD` (for live mode the day-of-year comes from the today date).
- `weather-effects.js`: one `InstancedMesh` for all cloud puffs (`cloudMesh`, inside `clouds` group), `LineSegments` rain, `Points` dust; `update(weather, dt)` moves clouds/rain/dust with wind, adjusts fog near/far/colour and background tint by dust/rain/temperature, and sets visibility based on the current weather. `span` scales sizes and counts (`span = 220` reproduces Phase 2 values).
- Live weather in `ui.js` is used only when weather mode is `live`, the selected date equals today (Cairo), and the selected hour is within ±0.75 h of the current Cairo hour; otherwise the dated Open-Meteo archive/forecast endpoint is used. Weather requests are keyed by mode/date/hour bucket and cached per day (`dayCache`, `liveCache`) so scrubbing does not spam the API.

### `js/traffic.js`, `js/people.js`, `js/ambience.js`

- `traffic.js`: pure helpers `makeRoute`, `sampleRoute`, `signalTiming`, `signalState`; `createTraffic(scene, { routes, vehiclesPerRoute = 3, maxRoutes = 14, center })` returns `{ update, vehicles, signals, routes }`. Vehicles are typed (car/taxi/van/bus/bike/scooter) and follow `city.routes` (long non-bridge roads ≥80 m). Signals share pole/lens geometry and 6 lens on/off materials. `ROAD_Y = 0.25`.
- `people.js`: `createPeople(scene, { routes, count = 42, center })` returns `{ update, people }`; types walking/waiting/crossing/riding.
- `ambience.js`: `createAmbience(scene, city, { birdCount = 10 })` returns `{ birds, update, setVisible }`. Birds share body/wing resources; trees and palm fronds are gently rotated around their cached base matrices by wind. Sound features live in `createSoundscape({ audioFactory })`: Web Audio synthesis, off by default, returns `{ status, toggle, setVolume, setEnabled }`. `setVisible(false)` hides birds (used by low quality).

### `js/quality.js`, `js/ui.js`, `js/tour.js`, `js/investor.js`, `js/report.js`

- `quality.js`: `FACADE_LOD_DISTANCE = 2400`; `facadeDetailVisible(cameraDistance, lowQuality)`; `qualitySettings(lowQuality, dpr)` → `{ low, pixelRatio: low ? 1 : min(dpr, 2), shadows: !low }`.
- `ui.js` is the largest module (state + DOM). `initUI()` exposes `state` (with `dayOfYear`, `hour`, `playing`, `daysPerSecond`, `weatherMode`, `weather`, `soiling`, `pvgis`), `select`, `setSolar`, `tick`, `bindPanels`, `bindCity`, `setPlaying`, `setControlsOpen`, `closeOverlays`, `applyPreset`, `exportReport`, `buildReport`, `openPortfolio`, `closePortfolio`, `addToCompare`, `refreshPortfolio`, `getCompare`, `getWeather` (physics-ready snapshot), `getWeatherSnapshot` (raw snapshot), `getCalendar`, `refreshWeather`.
  - **State flow**: every control updates `state` and calls `renderDate()`/`loadWeatherForSelection()` synchronously; the frame loop pulls `ui.state`, `ui.getWeather()` (already converted by `weatherForPhysics`) and `ui.getCalendar()`.
  - **PVGIS**: `loadPvgis()` calls `/api/pvgis` once with the fixed Cairo coordinates, 18° tilt, 0° aspect, 14% loss and 1 kWp; `status` is `loading`/`ok`/`unavailable`. Labels always distinguish PVGIS from the 1,500 fallback; `#retry-pvgis` is shown only on unavailable.
  - **Soiling/cleaning**: initial 2.5%, grows `0.00018 × days × dustMultiplier` per simulated day (cap 22%); rain ≥ 1 mm/h removes 7% once per simulated day (`cleanIfRaining`); threshold 10%. The inspector shows the next cleaning date.
  - **Finance**: reads `#tariff`, `#install-cost`, `#price-date`, `#price-source`; no tariff is built in; shows gross annual value and simple payback with a dated basis note.
  - **Inspector/report**: `select(building, installed, refreshOnly)` fills the inspector; `buildReportData()` gathers building, suitability, layout, shading, system, energy (PVGIS or fallback), weather, cleaning, finance; `exportReport()` downloads a Blob (`sunpath-report-<slug>-<date>.md`) and sets `#report-status`.
  - **Rankings/compare**: `renderRanking()` lists top 8 suitable roofs and excluded count; compare holds at most 3 buildings (4th attempt is rejected with a message). Clicking a ranking row calls `focusBuilding`.
- `tour.js`: `cameraPresets(city)` builds five presets from city data; `TOUR_STEPS` is a static array of five steps (welcome, sun path, summer rooftop, weather, investor) each with `preset`, `date: [month, day]`, `hour`, `weather`; `createTour` is a pure state machine (`start/next/prev/stop`, `index`, `active`).
- `investor.js`: `rooftopRanking(buildings, getRoofInfo, { yieldKwhPerKwp })` filters by `roofSuitability` and `kwp > 0`, sorts by annual kWh then kWp then name; `compareBuildings` returns rows for the compare table; `suitabilityLabel`.
- `report.js`: `buildSolarReport(data)` returns Markdown starting with `# SunPath solar assessment — <name>` (em dash U+2014, `DASH = '-'` for missing values). Keep the "Indicative planning model…" disclaimer and source attribution. `tests/investor.test.html` checks key report content; browser checks matched the em dash. Missing values must render as `-`, never `undefined`/`NaN`.

### `server.py`

- `ThreadingHTTPServer` on port 8000; `NoCacheHandler` sets `Cache-Control: no-store` for static files.
- `/api/weather`:
  - `live=1&lat&lon` → `fetch_live_weather` (Open-Meteo current temperature/cloud/wind/rain; dust from air-quality API is optional and may be null). Cached 60 s.
  - `date=YYYY-MM-DD&lat&lon` → `fetch_day_weather`: validates ISO date, rejects before 2000-01-01 and more than 15 days ahead with 422 `out_of_range`, uses the archive API for past dates (falls back to forecast API for the last 5 days if archive fails), forecast API for today/upcoming. Returns `{ ok, kind, date, source, timezone, hourly }`. Cached 600 s.
  - Errors: 400 for bad coordinates/dates, 422 for out-of-range, 502 for upstream failures (JSON `{ ok: false, error, message }`).
- `/api/pvgis`: `parse_pvgis_query` clamps/validates `lat` (default 30.0444), `lon` (31.2357), `angle` (0–90, default 18), `aspect` (−180–180, default 0), `loss` (0–100, default 14), `peakpower` (0.1–100000, default 1). Fetches `https://re.jrc.ec.europa.eu/api/v5_3/PVcalc` with `outputformat=json`, `optimalangles=0` etc., normalises annual + 12 monthly yields into `{ ok, source, location, params, yieldKwhPerKwp, annualKwhForPeakPower, monthlyKwhPerKwp, monthlyShares, fetchedAt }`, caches for 24 h. Upstream HTML (maintenance page), missing JSON/fields → 502 `pvgis_unavailable`.
- `upstream_ssl_context()` uses `certifi` when installed, else the default trust store (helps Windows Python with stale roots).
- `tests/test_server.py` tests query parsing, normalisation and validation with stubs; it does not call the live upstream.

### `tests/`

- `tests/*.test.html`: self-contained browser tests using a tiny pass/fail harness writing `PASS`/`FAIL` lines and `ALL PASS`/`FAILED` into `#out`. They import the app's ES modules directly with the same import map.
  - `calendar` (3), `sun` (8), `solar` (7), `panels` (11), `weather` (12), `geography` (20), `living` (7), `visuals` (6), `investor` (10), `performance` (5).
  - `tests/visuals.test.html` expects city-wide facade batching (`city.facadeMeshes` counts, `body.userData.facade`); `tests/performance.test.html` locks the shared-asset and quality/LOD policy.
- `tests/run-html-tests.cjs`: launches Playwright Chromium, opens each test file at `${SUNPATH_URL || 'http://localhost:8000'}/tests/<name>.test.html`, waits for the output, counts `PASS`/`FAIL`, fails on any page error. Uses `PLAYWRIGHT_CHROMIUM_EXECUTABLE` if set, Brave on Windows if present, otherwise bundled Chromium.
- CI: `.github/workflows/ci.yml` pins `ubuntu-24.04` because Playwright 1.52.0 does not support Ubuntu 26.04 runners; runs Python tests, starts `server.py`, then `node tests/run-html-tests.cjs`.
- No committed end-to-end browser script: the Phase 7/8 Playwright flow checks lived in a temporary local script and results/screenshots are in `docs/PROGRESS.md` and `docs/audit/`.

## Data flow at a glance

```
control input ─▶ ui.state (dayOfYear, hour, weatherMode, soiling, pvgis…)
     │                 │
     │                 ├─▶ loadWeatherForSelection() ─▶ /api/weather ─▶ state.weather
     │                 │        (weatherForPhysics adds dust attenuation)
     │                 └─▶ renderDate()/updateAnnual()/updateSavings()/updateCleaning()
     ▼
frame loop:
  ui.tick(dt) ─▶ advances hour/day + soiling; triggers weather reload on hour/day change
  sun.update(..., weather) ─▶ sun direction, light, sky, moon, lamps, stars
  weatherEffects.update(weather, dt)
  panels.update(sunDir, weather, soiling, advancedHours) ─▶ power/energy, shading, onSelect
  ui.setSolar(...) ─▶ sun status, soiling label, cleaning line
  city/traffic/people/ambience update
  controls.update / updateLOD / renderer.render
```

## Common modifications

| I want to… | Change here | Also check |
| --- | --- | --- |
| Change panel size, wattage or tilt | `js/panels.js` (`PANEL_PEAK_KW`, geometry, `TILT`, `SLOT_W/SLOT_D`) and `js/solar.js` (`TILT_DEG`) | `tests/solar.test.html`, `tests/panels.test.html`; PVGIS query defaults in `ui.js` if tilt changes |
| Change the fallback yield | `BASE_YIELD_KWH_PER_KWP` in `js/solar.js` | Labels in `ui.js` hard-code "1,500 kWh/kWp/yr" in text — update them too |
| Change soiling/cleaning numbers | `CLEANING_THRESHOLD`, `SOILING_RATE_PER_DAY` in `js/solar.js`; rain rule in `cleanIfRaining()` in `ui.js` | `tests/solar.test.html`; inspector text in `updateCleaning()` |
| Change LOD distance or quality policy | `js/quality.js` | `tests/performance.test.html`; `applyQuality`/`updateLOD` in `main.js` |
| Add a camera preset | `cameraPresets(city)` in `js/tour.js` | It auto-populates `#camera-preset`; browser presets count assumes five |
| Add or edit a tour step | `TOUR_STEPS` in `js/tour.js` | Step counter text is computed from array length |
| Add a weather preset | `PRESETS` in `js/weather.js` + `<option>` in `index.html` + emit fields in `weatherFrom…` | `tests/weather.test.html`, `weather-effects.js` visibility logic |
| Add a report field | `buildReportData()` in `js/ui.js` and `buildSolarReport()` in `js/report.js` | `tests/investor.test.html` report assertions |
| Change building data | Regenerate `js/cairo-data.js`; schema in `docs/data-sources.md` | Facade batch count (14) in `tests/performance.test.html` may change if kinds/colors change |
| Add a new building kind facade | `PROFILES` in `js/facades.js` and `styles` in `js/city.js` | Window batch count changes; update visuals/performance tests accordingly |
| Add a test | New `tests/<name>.test.html` and add the name to the `tests` array in `tests/run-html-tests.cjs` | CI picks it up automatically |
| Add an API proxy | `server.py` (`do_GET` + handler + validation + cache) | Add stub tests in `tests/test_server.py`; do not call external APIs from the browser |

## Pitfalls and invariants

- **`main.js` stays the single wiring module.** Do not import `scene`, `camera`, `ui` or `city` singletons from other scene modules; pass them in. Pure helpers must stay free of DOM/Three imports where tests expect that.
- **Only one `createFacadeBatch()` build per scene**, after all buildings. `body.userData.facade` must stay populated — the inspector/layout/shading code and visuals tests depend on it.
- **Shared caches**: adding per-building materials or geometries regresses performance and can fail `tests/performance.test.html` (material/geometry counts).
- **`city.facadeMeshes` visibility is owned by `updateLOD()`** every frame. Setting `.visible` manually elsewhere will be overwritten next frame.
- **Low quality must restore cleanly**: `applyQuality(false)` re-enables shadow map, sun shadow, birds, traffic, signals and people; DPR is capped at 2 on high and 1 on low.
- **`#quality-mode` lives inside the scrollable controls sheet on mobile**; browser checks scroll it into view before changing it.
- **Range inputs are 3 px tall by design** (`input[type=range]` styling); touch-target checks exclude them.
- **`scene.background` is overwritten by `sun.update` every frame** (night/dusk/day blend, then weather tint). Put custom colours in `sun.js`, not `main.js`.
- **`sun.update` expects `day` = day of month**, not day-of-year: `ui.tick` exposes `dateParts(dayOfYear)` and the loop passes `date.month, hour, date.day`. The moon uses `dayIndex(month, dayOfMonth)`.
- **PVGIS fallback is always labelled.** Never present the 1,500 value as PVGIS data; `sourceShort` is `'PVGIS'` or `'fallback, not PVGIS'`.
- **Report heading uses an em dash** (`# SunPath solar assessment — <name>`); the browser check matched it, and `DASH` for missing values is a plain hyphen. Keep numbers finite; output must never contain `undefined`/`NaN`.
- **Weather day cache** (`dayCache`) returns previously fetched dates synchronously; when testing offline errors use a date not yet loaded, and live mode only applies within ±0.75 h of the current Cairo hour on today's date.
- **Cold offline is not supported.** Three.js and Google Fonts load from CDNs; the inline 12 s slow-load message in `index.html` names jsDelivr. Vendoring Three.js is a roadmap item, not done.
- **CDN pinning**: keep the import map on `three@0.170.0`; CSS imports Google Fonts (`DM Mono`, `Manrope`, `Playfair Display`) at the top of `css/style.css`.
- **Do not commit `.github/modernize/`** (local tooling) or Python `__pycache__/`.
- **Tests/probe**: there is no global `window.__sp` in production. Browser checks injected a probe by intercepting `**/js/main.js` and appending a `window.__sp = { … }` export line; do not add debug globals to `main.js` unless intended.
- **No project licence** has been chosen; do not add a LICENSE file without a team decision (see `docs/credits.md`).
- **Git**: work stays on `stage-1-review`; never push `main` or force-push (team merge decision).
