# SunPath progress

Branch: `stage-1-review` (based on Stage 1 `c42c841`). Never push `main`.
Resume rule: read this file, check `git status`, run the tests for the next pending phase.

## Working notes
- `docs/brief.md` is absent from the repo and history, so brief-specific checks cannot be run.
- Main rules: plain JavaScript + Three.js, small modules, English comments, only `js/main.js` wires modules together.
- After each phase: tests, browser check, screenshots in `docs/audit/`, diff review, commit and push to `origin/stage-1-review`.

## Phase 1: recover teammates' work
- [x] Recover hover roof slot grid from `origin/main:js/panels.js` without regressing B1-B7.
- [x] Recover altitude-based sky/light colour blending and shadow bias/normalBias tuning from `origin/main:js/sun.js`.
- [x] Record other origin work replaced by the Stage 1 redesign (see bottom of this file).
- [x] Tests: `tests/panels.test.html` 8/8 PASS, `tests/sun.test.html` 8/8 PASS; browser check grid visible (384 segments), night `#0b1d3a`, shadow bias -0.0005 / normalBias 0.05; screenshot `docs/audit/phase1-hover-slot-grid.png`; commit/push.

## Phase 2: honest weather and data
- [x] B8: weather card updates in every mode; presets and dated/live data update card immediately.
- [x] B9: `shouldUseLive` requires today in `Africa/Cairo` and within 45 min of now; other dates fetch archive/forecast via `/api/weather` or show unavailable; stale live responses cannot overwrite a later selection.
- [x] B10: cloud puffs, rain streaks, dust particles, fog/background tint and sun dimming added (`js/weather-effects.js`, `js/sun.js`).
- [x] B14: annual/finance labels use installed kWp when panels exist, otherwise potential kWp (`js/ui.js`).
- [x] Labels include source kind (live/forecast/historical/preset/estimated), timestamp/date, timezone, units; offline/API failure shows unavailable + estimated STC baseline ("not observed"), never made-up observations.
- [x] Cloud/temp/dust/rain/wind affect scene and power model; rain reduces soiling once per day.
- [x] Tests: `tests/weather.test.html` 12/12 PASS, `tests/panels.test.html` 8/8 PASS, `tests/sun.test.html` 8/8 PASS; browser integration 26/26 PASS (historical/live/forecast date guard, delayed-live race, offline fallback, presets, installed-vs-potential finance, rain cleaning); server endpoint checks: live/historical/forecast 200, far-future 422, bad date/coords 400. Screenshots `docs/audit/phase2-historical-weather.png`, `phase2-installed-finance.png`, `phase2-weather-rain.png`, `phase2-weather-dust.png`; `docs/data-sources.md` updated; commit/push.

## Phase 3: geography and layout
- [x] Real lat/lon coordinate system based on OpenStreetMap with attribution (OSM ODbL): `js/geography.js` projection/origin/window/attribution; generated `js/cairo-data.js`; 1 unit = 1 m; footer ODbL link.
- [x] Correct Nile branches and Gezira island, Cairo Tower, Tahrir, Egyptian Museum, Qasr El Nil and other bridges, roads, heights and angles: OSM polygons/ways; Gezira island between east/west branches; 187 m Cairo Tower at 30.04603, 31.224313; 265 road ways (49 bridge ways) with decks, piers, railings, ramps; 79 OSM buildings with OBB approximations and source-tagged heights (8 height tags, 12 levels, 59 estimates; 25 shrunk to clear roads). Al-Basha/Nile Maxime rejected (no collision-free OBB).
- [x] Add mosques, parks, restaurants, police, fire, water and electricity stations: 3 mosques, 4 OSM parks, 9 restaurants, 3 police, 2 each fire/water/electricity (stations explicitly illustrative, `osmMapped:false`, named as such in UI), plus 60 trees and 46 lamps on clear land.
- [x] No overlaps, floating objects or roads blocked; every bridge joins the road network; approximated buildings labelled: independent collision checks in tests (0 clashes); 0 non-bridge road centres in water; every bridge way has a mapped junction and every bridge component reaches a ground road; roofs/water/parks grounded; inspector uses `describeBuilding` to name OSM way, OBB approximation and height source or illustrative location.
- [x] Automatic geometry tests: `tests/geography.test.html` 20/20 PASS (projection, ODbL, Nile branches/island/non-overlap, roads, bridge joints/ground connectivity, deck heights, building sources/heights, required coverage, collisions, window bounds, parks, trees/lamps, inspector labels, roof orientation, tower height, bridge supports, flat water/parks, traffic on roads).
- [x] Tests + browser + screenshots + commit/push: existing `tests/panels.test.html` 8/8, `tests/sun.test.html` 8/8, `tests/weather.test.html` 12/12 PASS; browser integration 15/15 PASS (no page errors/failing requests; scene span 2891×2432 m, 86 roofs, 49 bridges, 32 traffic cars, 367 draw calls; pilot roof click/layout 147 panels; museum OSM label; tower focus; night sky); screenshots `docs/audit/phase3-overview.png`, `phase3-topdown.png`, `phase3-tahrir-museum.png`, `phase3-nile-bridge.png`, `phase3-cairo-tower.png`, `phase3-pilot-panel.png`, `phase3-night.png`; `docs/data-sources.md` updated. Committed/pushed in the Phase 3 commit.

## Phase 4: solar intelligence
- [x] Every building clickable: roof area, usable area, suitability/reasons, neighbor shading, panel count/layout. `panels.getRoofInfo` reports slot count, blocked slots by obstacle type (Cairo Tower, tree, mosque dome, minaret, roof unit, neighboring structure), usable capacity and 24-sample geometric raycast shade fraction; `ui.select` renders roof/usable area, suitability reasons, grid layout and shade; parks/tower/non-roofs show unsuitable reasons and no-roof messages. Browser check: all 91 unique pickables fill inspector fields; real roof click selects Egyptian Museum; pilot shows 528 m² roof / 327 m² usable / 11×15 grid / 147 panels; mosque shows 46 blocked slots (6 minaret + 40 mosque dome); park and Cairo Tower unsuitable.
- [x] Live power, peak time, daily/monthly/annual energy against PVGIS through `server.py`. `/api/pvgis` validates lat/lon/angle/aspect/loss/peakpower, normalizes `outputs.totals.fixed.E_y` and 12 `outputs.monthly.fixed.E_m` values to kWh/kWp/yr + monthly shares, caches 24 h, and returns explicit 502 `pvgis_unavailable` on upstream failure. UI requests `/api/pvgis` on load, labels source and parameters, shows daily/monthly/annual energy and peak solar time, live power, and an explicit 1,500 kWh/kWp/yr fallback when PVGIS is unavailable. PVGIS-success path verified with a mocked `/api/pvgis` response (1,720 kWh/kWp/yr → 101,136 kWh/yr, monthly 11,125 kWh, finance basis PVGIS). Live PVGIS success remains unverified because upstream returned an HTML "Temporary unavailability of services" page on 2026-12-22 (see data-sources).
- [x] Efficiency since installation, soiling, rain cleaning, next cleaning date. Per-panel simulation accumulates kWh, clear-sky geometric reference kWh, simulated hours and first-installation date only when the clock advances; UI reports `efficiency since installation` relative to the modeled clear-sky reference. Soiling decays by simulated day, rain ≥1 mm/h cleans 7% once per simulated day, and next cleaning date uses the threshold/rate; browser check observed soiling 0.025 → 0.015 after rain and a dated next-cleaning line.
- [x] Cost, savings, payback from dated sourced values or editable inputs; never invent tariffs/prices. Finance inputs are blank by default; UI asks for EGP/kWh, installed cost and optional value date/source, states the finance basis, and computes gross annual value/simple payback from user inputs plus the labelled yield basis. No tariff, price, subsidy or degradation is built in.
- [x] Tests + browser + screenshots + commit/push. `tests/test_server.py` 6/6, `tests/solar.test.html` 7/7, `tests/panels.test.html` 11/11 (B1-B7 + Phase 1 grid + Phase 4 roof info/shading/energy), `tests/geography.test.html` 20/20, `tests/sun.test.html` 8/8, `tests/weather.test.html` 12/12 PASS; browser integration 22/22 PASS with no page errors; screenshots `docs/audit/phase4-inspector.png`, `phase4-finance-cleaning.png`, `phase4-mosque-blockers.png`, `phase4-pvgis-success.png`; `docs/data-sources.md` updated. Committed/pushed on `stage-1-review`.

## Phase 5: visuals
- [x] PBR materials, varied facades/windows/balconies, realistic Nile water, soft shadows. `js/materials.js` generates cached procedural CanvasTextures and PBR materials (grained ground, lawn, asphalt, concrete bump, bridge, pavement, walls, roofs); Nile uses a clearcoat `MeshPhysicalMaterial` with an animated normal map. `js/facades.js` adds four-sided instanced windows with kind-specific profiles, glossy window materials and instanced balconies/rails for homes, hotels and restaurants (51 balcony buildings, 4+ window materials/profiles checked). `js/main.js` sizes the sun shadow orthographic frustum to cover the full mapped window diagonal plus margin; 2048² PCF soft shadows with restored bias/normalBias.
- [x] Replace bare ground with streets, pavements, parks, trees and palms. Textured `Urban ground`, asphalt/bridge road ribbons with interchanges, pavement ribbons along every road way, textured park lawns, existing instanced trees plus 9 instanced palms (trunks + fronds, shadows) on verified free-land positions, and street lamps. Trees/palms remain collision-checked as obstacles.
- [x] Seasonal day length, speed control, day/month calendar, correct moon/stars/night lights. `js/calendar.js` provides non-leap month lengths and month/day ↔ day-of-year conversion; UI month select + day input stay synced with the day slider, dynamic day-length readout (21 Jun 13h 56m, 21 Dec 10h 04m geometric) and speed control (`1 day / 30 sec` checked with `tick(30) = 24 h`). `js/sun.js` adds synodic lunar phase/illumination (2026 full moons checked), approximate moon direction, phase-painted moon sprite texture, moonlight, cloud-dimmed stars and night lights that switch on after sunset and off by day. Browser night check (3 Mar 2026, 19:30, clear) shows full moon visible, stars 0.9 opacity, lamp emissive on, point light 1.8, sky `#0b1d3a`; daytime hides stars/night lights.
- [x] Tests + browser + screenshots + commit/push. `tests/visuals.test.html` 6/6, `tests/calendar.test.html` 3/3, existing `tests/geography.test.html` 20/20, `tests/panels.test.html` 11/11, `tests/sun.test.html` 8/8, `tests/weather.test.html` 12/12, `tests/solar.test.html` 7/7, `tests/test_server.py` 6/6 PASS; browser integration 7/7 PASS with no page errors; screenshots `docs/audit/phase5-overview.png`, `phase5-facades.png`, `phase5-nile.png`, `phase5-night.png`; `docs/data-sources.md` updated. Committed/pushed on `stage-1-review`.

## Phase 6: living Cairo
- [x] Cars, taxis, vans, buses, bikes and scooters in lanes obeying traffic lights. `js/traffic.js` builds 42 vehicles on 14 central OSM road routes (7 each of car, taxi, van, bus, bike, scooter; buses/taxis/glass cabins with visible driver/rider meshes), offsets them to right-side lanes (1.6 m motor lanes, 2.65 m two-wheeler lanes, `laneOffset > 0`), and shows stop-line signals with green 9 s / yellow 2 s / red 11 s cycles split into opposite phase groups. Vehicles stop before the stop line on red/yellow, hold there, and proceed on green. Unit check: red stop at `offset == stopLine`, held across further ticks, green advanced beyond stop line; browser integration re-verified on a real OSM route and showed 14 signals with all 42 vehicles inside the mapped window.
- [x] Varied people walking, waiting, crossing and riding, with drivers in vehicles. `js/people.js` adds 42 low-poly people with varied shirt/pants/skin colours and heights: 17 walking along pavement edges, 9 waiting facing the road, 8 crossing perpendicular then pausing/reversing, and 8 riding bicycles on the road edge; walkers/crossers/riders animate legs/arms/wheels, waiting people stay fixed. Every motor vehicle, bicycle and scooter carries a driver/rider mesh (`userData.driver`); browser check confirmed all vehicle types and driver objects present.
- [x] Birds, tree motion, optional sound with mute + volume. `js/ambience.js` animates 10 flapping birds circling above central Cairo and sways all 60 tree crowns plus 9 palm fronds from the weather wind value (instance matrix versions increment; browser check saw bird/leaf motion at wind 2 km/h). Optional Web Audio soundscape is synthesised in-browser (filtered noise traffic bed + low hum, no external audio files): off by default, new `Sound` button and `Volume` slider in the control panel toggle enable/mute and adjust 0–100% volume; browser check confirmed Sound off → on → off, aria-pressed, volume 30% → 65%, and unsupported-audio fallback is unit-tested. Actual audible output was only checked structurally (AudioContext creation and gain/enable calls), not listened to in headless Chrome.
- [x] Tests + browser + screenshots + commit/push. `tests/living.test.html` 7/7, `tests/geography.test.html` 20/20 (updated to instantiate new traffic module with `city.routes`), `tests/calendar.test.html` 3/3, `tests/panels.test.html` 11/11, `tests/solar.test.html` 7/7, `tests/sun.test.html` 8/8, `tests/weather.test.html` 12/12, `tests/visuals.test.html` 6/6 and `tests/test_server.py` 6/6 PASS; browser integration 9/9 PASS with no page errors; screenshots `docs/audit/phase6-traffic.png`, `phase6-people.png`, `phase6-birds.png`; `docs/data-sources.md` updated. Committed/pushed on `stage-1-review`.

## Phase 7: investor experience
- [ ] Clean responsive UI with loading/error states.
- [ ] Camera presets, guided tour, building comparison, rooftop suitability ranking.
- [ ] Exportable solar report for selected building.
- [ ] Suggest ranked future features without building them.
- [ ] Tests + browser + screenshots + commit/push.

## Phase 8: performance and quality
- [ ] Measure FPS, draw calls, load time, memory before/after.
- [ ] Instancing, shared materials, LOD, low-quality mode.
- [ ] Test controls, mouse/touch, small screens, offline.
- [ ] GitHub Actions CI on push.
- [ ] Licensed assets only, credited in `docs/credits.md`.
- [ ] Tests + browser + screenshots + commit/push.

## Phase 9: documentation
- [ ] Rewrite README with problem/solution/users/features/real screenshots/setup/architecture/data sources/limitations/roadmap/team.
- [ ] Write `docs/code-guide.md`.
- [ ] Do not choose a project license.
- [ ] Commit/push.

## Final report
- [ ] Item-by-item done/partial/not done/not verified with evidence, commit URLs, CI results, perf numbers, risks and team merge decisions.

## Phase 1 comparison: origin/main work replaced by redesign
- `js/panels.js`: hover roof slot grid (THREE.Line outlines, blocked slots, click a slot) -> recovered in Phase 1; 30° tilt and green/red Phong materials remain intentionally replaced by 18° south tilt and blue/red Standard materials (Stage 1 fixes B2/B3). Duplicate-click guard, drag threshold, obstacle checks, capacity cap and selected-only clear are Stage 1 additions.
- `js/sun.js`: altitude-based light colour lerp (orange low sun -> white high sun), sky colour lerp (night -> dusk -> day), shadow bias/normalBias -> recovered in Phase 1; new sun/moon/stars/night lamps and smoothstep lighting remain.
- `js/city.js`: 4×4 120 m sand-textured block grid with cylindrical water tanks and cone trees was already replaced before Stage 1 by the 19-building illustrative Cairo layout (river, bridges, roads, landmarks, park, lamp posts, cars). `textures/sand.png` remains unused pending Phase 5.
- `README.md`, `docs/data-sources.md`, `tests/sun.test.html`: merged into Stage 1; README will be rewritten in Phase 9.
