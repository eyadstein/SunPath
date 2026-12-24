# SunPath — Cairo rooftop solar planner

SunPath is a browser-based 3D planning tool for rooftop solar in central Cairo. It rebuilds a real slice of the city from OpenStreetMap data in Three.js, lets you move the sun and weather through a year, inspect any building's roof, place panels on a slot grid, estimate output and payback, compare roofs, and export a dated Markdown report.

## Problem and solution

**Problem.** Deciding whether a Cairo roof is worth putting solar on normally means scattered maps, generic yield calculators and hand-made spreadsheets. Roof size, rooftop tanks, neighbouring towers, dust, shading and tariff assumptions are hard to see together, and a single annual number hides where it came from.

**Solution.** SunPath puts those pieces in one scene:

- a real-geography 3D city (1 unit = 1 metre) with an interactive sun, sky, shadows and moon;
- roof slot grids that respect roof edges and modelled rooftop obstacles;
- instantaneous panel output from sun angle, incidence, shade, cloud, temperature and soiling;
- weather presets and live/historical Open-Meteo data, plus a server-side PVGIS yield check with an explicitly labelled fallback;
- suitability notes, shading checks, cleaning schedule, user-entered finance, rankings, comparison and a downloadable report;
- a guided tour, camera presets, living-city ambience and a low-quality mode for weaker GPUs.

Everything is an indicative planning model, not a structural, financial or engineering survey. See [Limitations](#limitations).

**Who it is for.** Students and reviewers of the CSCI452 project, Cairo building owners or installers doing an early roof sanity check, and anyone comparing rooftop solar potential across downtown landmarks and ordinary blocks. The interface is English-only and desktop-first, with touch and small-screen layouts supported.

## Screenshots

| City overview, high quality | Close-up facades |
| --- | --- |
| ![City overview at high quality](docs/audit/phase8-overview-high.png) | ![Close-up of facade window and balcony batches](docs/audit/phase8-close-facades.png) |

| Low-quality mode | Winter night |
| --- | --- |
| ![Low quality mode with reduced detail](docs/audit/phase8-low-quality.png) | ![Winter night sky with moon and street lamps](docs/audit/phase8-night.png) |

| Mobile overview | Mobile controls |
| --- | --- |
| ![Mobile 390x844 overview](docs/audit/phase8-mobile.png) | ![Mobile controls sheet](docs/audit/phase8-mobile-controls.png) |

| Offline error and labelled fallback | Cold offline slow-load message |
| --- | --- |
| ![Post-load offline state with Retry buttons and PVGIS fallback](docs/audit/phase8-offline.png) | ![Cold offline slow-load message naming jsDelivr](docs/audit/phase8-cold-offline.png) |

| Dense downtown, day | Dense downtown, night |
| --- | --- |
| ![Dense downtown infill in daylight](docs/audit/buildings-phase11-day-downtown.png) | ![Dense downtown at night with warm street lamps and lit windows](docs/audit/buildings-phase11-night-downtown.png) |

| New OSM home, day | New OSM home, night |
| --- | --- |
| ![New OSM home close-up in daylight](docs/audit/buildings-phase11-day-new-home.png) | ![New OSM home close-up at night with lit windows and lamp pools](docs/audit/buildings-phase11-night-new-home.png) |

| Phase 12 street view, day | Phase 12 street view, night |
| --- | --- |
| ![Street-level view with pedestrians, shops and textured pavement](docs/audit/phase12-final-street.png) | ![Street-level view at night with lit windows and lamps](docs/audit/phase12-final-night-street.png) |

| Al Ahly Club Gezira | Nile boats with wakes, night |
| --- | --- |
| ![Al Ahly Club Gezira pitches, courts, pool and trees](docs/audit/phase12-final-club.png) | ![Five Nile boats at night with warm lights and wakes](docs/audit/phase12-final-boats-night.png) |

| Suitability heatmap | District production vs consumption |
| --- | --- |
| ![Roof suitability heatmap in city overview](docs/audit/phase12-final-heatmap-overview.png) | ![Portfolio panel with district totals and ranking](docs/audit/phase12-final-portfolio.png) |

More captures live in `docs/audit/` (landmarks, weather presets, facades, traffic, tour, report, ranking, slow loading, WebGL error, Phase 11 day/night pairs, Phase 12 overview/street/boats/heatmap/occupancy/search/club captures).

## Features

- **Real geography and dense city.** Central-Cairo window (30.0385–30.0605 N, 31.213–31.243 E, unchanged) built from OpenStreetMap: Nile branches and shoreline, roads, bridges, parks, lamps, trees, 645 raw OSM building footprints (oriented-box approximations), Cairo Tower and landmarks, plus 7 original illustrative service buildings. **Phase 12 effective scene: 860 buildings** = 643 OSM (two club-overlap OSM ways excluded) + 217 illustrative (the 7 original + 210 generated homes, shops, restaurants, cafes, hotels and markets). Generated buildings carry `source: "illustrative"`, an illustrative location/height label and deterministic districts, plus instanced residential details (balconies, shutters, AC units, dishes, water tanks, signs, entrances). Heights without OSM tags remain labelled `approximate estimate`.
- **Textured ground.** Asphalt streets, paving sidewalks, curbs, crossings, plazas, parking and grass use compressed local CC0 ambientCG colour/normal textures with world-space UVs and per-material tiles to avoid visible repetition; credits in [docs/credits.md](docs/credits.md).
- **Al Ahly Club Gezira.** The real OSM `leisure=sports_centre` site (way 28829888) near Cairo Tower, cleared of generated buildings, carries a textured grass training pitch with white lines and goals, a second pitch, courts, pool, sports hall, clubhouse, gates, trees and red accents (illustrative internal features, no official logo).
- **Solar tools.** Suitability heatmap over the 860 roofs (green high → amber low → grey unsuitable/zero usable, restores on off), building search by name/use, and a district production-vs-consumption table that totals real OSM and illustrative buildings separately and together.
- **Home occupancy and districts.** Homes show floors, estimated apartments, people per apartment and residents using an editable, labelled CAPMAS Egypt Census 2017 national household-size estimate (default 4.0); five planning districts show residents, estimated electricity use and rooftop solar potential, split into real OSM vs illustrative.
- **Sun, sky and time.** Non-leap 365-day calendar; hour, day, month and day-of-month controls; play/pause and time-lapse speed; sun position, day length, sky/light colour transition, shadows, night sky, moon phase, 938 street-lamp fixtures with instanced warm pools, and additive lit-window batches that follow type/hour schedules (homes bright in the evening, offices mostly dark at night, retail/restaurants lit late).
- **Electricity use and solar balance.** Estimated daily, monthly and annual electricity use by building use, size and season: homes use estimated flats × an Egyptian household average, other uses use editable EUIs with cited sources and a clearly marked regional placeholder where no Egyptian benchmark exists. The inspector shows an hourly consumption-vs-solar chart, self-consumption coverage, surplus/shortfall and savings (only when the user enters a tariff); the same estimates feed ranking, comparison and the exported report.
- **Weather.** Live / forecast / historical Open-Meteo data through the local server with date and range checks, plus Clear, Cloudy, Dusty wind and Rain presets for scene effects and power physics.
- **Roof planning.** Hover a roof to see its slot grid, click to select, place panels on usable slots or use **Add roof layout**; blocked slots come from modelled rooftop equipment; capacity is capped; selected roof can be cleared.
- **Solar intelligence.** Potential vs installed system, suitability reasons, geometric shading status, monthly/annual energy with PVGIS or the labelled 1,500 kWh/kWp/year fallback, soiling and cleaning schedule with rain effects.
- **Finance.** User-entered EGP/kWh tariff, installation cost, price date and source; gross annual value, simple payback and a dated basis note. No built-in tariffs.
- **Investor tools.** Rooftop suitability ranking (top 8), compare up to 3 buildings, click a ranking row to focus the building, and a Markdown report export for the selected building.
- **Guided tour and camera.** Five-step tour, six camera presets (including the street-level **Street view**), overview/tower buttons, orbit/pan/zoom with mouse, touch tap/orbit/pinch.
- **Living city.** Procedural traffic with timed signals, 180 varied instanced pedestrians walking/waiting/crossing/riding, five Nile boats (felucca, motorboat, cruiser, floating restaurant, ferry) with wakes and warm night lights, birds, wind-swayed trees, textured PBR materials and optional Web Audio ambience (synthesised, off by default).
- **Quality and performance.** City-wide instanced facades, shared materials/geometries, facade distance LOD, instanced clouds, and a High/Low graphics quality setting. See [docs/performance.md](docs/performance.md).
- **Resilience.** Loading overlay, 12 s slow-load message naming jsDelivr, WebGL failure message, labelled weather/PVGIS errors with Retry, and post-load offline fallbacks.

## Run locally

Requirements: Python 3 (no third-party packages needed; `certifi` is used if installed) and a modern browser with WebGL 2. An internet connection is needed on a cold load for Three.js (jsDelivr CDN) and Google Fonts; weather and PVGIS also need network access.

```bash
python server.py
```

Open <http://localhost:8000>.

`server.py` serves the static files with `Cache-Control: no-store` and proxies two same-origin endpoints so browser AJAX restrictions and upstream calls stay off the client:

- `/api/weather` → Open-Meteo (archive, forecast or current conditions, with validation and in-memory caching)
- `/api/pvgis` → PVGIS v5.3 `PVcalc` (validated annual/monthly yield, in-memory cache, JSON errors)

## Controls

- **Left drag / one finger:** orbit · **Right drag:** pan · **Wheel / pinch:** zoom
- **Click / tap a building or roof:** select it and open the inspector; hover a roof for its slot grid
- **Solar panel:** hour, day, month, day-of-month, play/pause, speed, weather mode, graphics quality, sound toggle and volume
- **Camera panel:** camera preset, Overview, Cairo Tower, Start tour
- **Inspector:** suitability, occupancy estimate (homes), layout, shading, energy basis, soiling/cleaning, finance, Add layout, Clear panels, Add to compare, Export report
- **Search & heatmap:** search buildings by name or use; toggle the roof suitability heatmap and its legend
- **Rankings & compare:** top 8 roofs, district production-vs-consumption table, compare table up to 3 buildings

## Architecture

Plain JavaScript ES modules and Three.js r170 (via CDN import map). `js/main.js` is the only wiring module: it creates the scene, renderer and controls, constructs every scene module, connects DOM events, runs the frame loop and applies quality/LOD. Other modules either own one part of the scene or are pure helpers.

| Module | Role |
| --- | --- |
| `index.html`, `css/style.css` | Interface markup, loading overlay, styles, responsive/touch layout |
| `js/main.js` | Scene bootstrap, wiring, frame loop, presets, tour, project-selection focus, sound UI, quality and LOD |
| `js/cairo-data.js` | Committed raw OSM extract for the central-Cairo window (roads, bridges, Nile, 652 buildings (645 OSM, 7 illustrative), parks, trees, lamps, landmarks) |
| `js/extra-data.js` | Generated by `scripts/generate_extra.py`: Al Ahly club boundary/features, 2 excluded club-overlap OSM ids, 210 illustrative buildings, ground extras, 5 districts, 5 boat routes |
| `js/geography.js` | Local projection (1 unit = 1 m, +X east, −Z north), window bounds, polygon area, building descriptions |
| `js/city.js` | Builds ground (textured streets/pavements/curbs/crossings/plazas/parking/grass), water, roads, bridges, 860 effective buildings rendered as instanced bodies/roofs/details with logical pick/obstacle meshes, Al Ahly club, tower, parks, trees, palms, 938 street-lamp fixtures; shared caches; night lighting state; animated water |
| `js/facades.js` | Facade window/balcony profile per building kind; batches windows, 6 additive lit-window batches and balconies city-wide into instanced meshes; hourly lit schedules |
| `js/materials.js` | Local CC0 colour/normal ground textures with world-space tiles, plus procedural water/bump textures |
| `js/sun.js` | Sun position, day length, lighting/sky colour, moon phase/direction, stars, shadow toggle |
| `js/calendar.js` | Non-leap month lengths, names, day-of-year conversions |
| `js/solar.js` | Shared constants, tilted-plane sun incidence, monthly shares, energy summary, cleaning date, roof suitability |
| `js/panels.js` | Panel geometry, roof slot grid, pointer hover/click placement, shading rays, per-panel power and energy |
| `js/investor.js` | Pure ranking and comparison calculations, including electricity use and solar balance |
| `js/electricity.js` | Pure electricity estimates, cited sources, editable assumptions, hourly load profiles, consumption-vs-solar balance |
| `js/weather.js` | Weather presets, Open-Meteo payload normalisers, summaries and physics inputs |
| `js/weather-effects.js` | Clouds (instanced), rain, dust, fog and tint effects |
| `js/traffic.js` | Procedural vehicles, routes and timed traffic signals |
| `js/people.js` | 180 instanced procedural pedestrians (walking, waiting, crossing, riding) spread across city cells |
| `js/boats.js` | Five Nile boats (felucca, motorboat, cruiser, floating restaurant, ferry) with wakes and night lights |
| `js/districts.js` | Pure CAPMAS household-size occupancy estimates, district real-vs-illustrative production/consumption summary, building search |
| `js/ambience.js` | Birds, wind-swayed trees/palms and Web Audio soundscape |
| `js/quality.js` | Pure LOD and quality policy (`FACADE_LOD_DISTANCE = 2400`, DPR, shadows) |
| `js/tour.js` | Camera presets and pure guided-tour state |
| `js/report.js` | Pure Markdown report builder and filename |
| `js/ui.js` | State, controls, weather/PVGIS loading, inspector, electricity estimates/assumptions/chart, finance, soiling/cleaning, rankings/compare, report download |
| `server.py` | Static server and `/api/weather`, `/api/pvgis` proxies with validation and caching |
| `tests/` | Browser HTML unit tests, Python server tests, Playwright HTML test runner |
| `docs/` | Progress log, data sources, performance, credits, code guide, future features, audit captures |

For a module-by-module walkthrough, data flow, common edits and pitfalls, see [docs/code-guide.md](docs/code-guide.md).

## Data sources and attribution

- **OpenStreetMap contributors** — map geometry in `js/cairo-data.js` and the Al Ahly club boundary (way 28829888), © OpenStreetMap contributors, ODbL 1.0. OSM footprints are stored as oriented-box approximations and heights are approximate; 217 illustrative buildings (including 210 generated in Phase 12), club internal features, ground extras, boat routes, procedural street-lamp fixtures and all procedural trees, traffic, people, birds, light pools and sound are team-authored simulation, not OSM data. Attribution appears in the UI footer, inspector and exported reports.
- **ambientCG** — eight local CC0 colour/normal ground textures (Asphalt033, PavingStones152, Grass004, Concrete034), credited in [docs/credits.md](docs/credits.md).
- **CAPMAS Egypt Census 2017** — default 4.0 persons/household national average used as an editable, labelled planning estimate (not a census count or Cairo-specific average; verify before planning use).
- **Open-Meteo** — weather forecasts, history and current conditions (data CC BY 4.0; free API terms for non-commercial use). Attribution link appears in the controls panel and reports.
- **PVGIS v5.3 (European Commission JRC)** — annual and monthly PV yield when available; the 1,500 kWh/kWp/year fallback is an admitted assumption, not PVGIS data.
- **Electricity benchmarks** — EEHC Annual Report 2023/2024 (residential subscriber average), Elharidi et al. 2017 (office), IOP Conference Series 2019 (hospital), Alexandria Engineering Journal 2022 (mosque) and Energies 2019 (regional placeholder for other uses). Citations, dates, URLs and model boundaries are shown in the inspector/report and detailed in [docs/data-sources.md](docs/data-sources.md).
- **Three.js r170 + OrbitControls** (MIT, jsDelivr CDN); **DM Mono, Manrope, Playfair Display** (SIL OFL 1.1, Google Fonts CDN). Other textures, geometry and audio are generated in code.

Full details, licences and the model boundary notes are in [docs/credits.md](docs/credits.md) and [docs/data-sources.md](docs/data-sources.md).

## Assumptions and limitations

- **Model, not survey.** Buildings are oriented-box approximations of OSM footprints; 554 of 645 OSM heights are deterministic estimates without an OSM height/levels tag and are labelled `approximate estimate`. The 210 generated illustrative buildings, ground extras, Al Ahly internal features, boat routes and 180 pedestrians are visual/planning estimates placed on free land/water, not proposals for those exact parcels. Roof obstacles are a small modelled set (tanks, stair bulkheads, domes etc.), not real rooftop surveys. Verify access, structure, shading, permits and installer quotes on site.
- **Occupancy and districts are estimates.** Default 4.0 people/apartment is the dated CAPMAS 2017 national average household size, editable and labelled; Cairo/urban averages differ and it is not a census count. Five district areas are planning groupings, not official boundaries; real OSM and illustrative totals are kept separate.
- **Al Ahly Club.** Boundary is real OSM; pitches, courts, pool, hall, clubhouse, gates and trees are illustrative placements; no official logo is used.
- **Yield.** Annual output uses a constant kWh/kWp/year factor (PVGIS when the upstream service responds, otherwise the 1,500 fallback) with a clear-sky monthly share curve, not an hourly bankable simulation. PVGIS live upstream was unavailable (maintenance 502) during the final test window; the success path was verified only against a mocked response.
- **Electricity estimates.** Electricity use is an editable planning estimate, not a metered bill. Homes use estimated flats (gross floor area ÷ average flat area) × the EEHC-derived residential average per subscriber, not a metered household; the other-use EUI (96 kWh/m²/yr) is a regional placeholder because no Egyptian type-specific benchmark was found for hotels, schools, restaurants, cafes, markets or shops. Hourly load shapes and seasonal multipliers are illustrative assumptions; monthly values sum to the annual estimate. Solar balance assumes no battery and no export payment, and savings are shown only when the user enters a tariff. Night lit-window schedules and lamp placement are illustrative, not a survey of Cairo lighting.
- **Night lighting.** 938 lamp fixtures (46 mapped + procedural spacing along road/bridge centrelines) render as 4 instanced meshes plus 8 point lights; windows use 6 additive lit-window batches. There is no per-lamp or per-window real light source; pools/halos are additive textures.
- **Instantaneous power** is a simplified model (0.4 kWp panels, 18° south tilt, 1.72 × 1.05 m, incidence, cloud, dust, simple temperature factor, soiling/rain). It is not validated against metered installations.
- **Weather** is snapshot-based for the selected date/hour. Rain cleaning and dust accumulation are illustrative; soiling starts at 2.5% and grows 0.018%/day with a 10% cleaning threshold unless the user resets it.
- **Finance** reports gross avoided-energy value and simple payback only. No tariffs are built in; taxes, degradation, maintenance, financing, export compensation, time-of-use and self-consumption are excluded.
- **Calendar and astronomy** use a non-leap 365-day calendar (no 29 Feb) and standard approximated solar/lunar equations; times are local solar time, not Egyptian civil time with DST.
- **Offline.** Post-load offline keeps the scene running and shows labelled errors/fallbacks with Retry. A **cold** offline load does not work because Three.js and fonts come from CDNs; the loading overlay explains this after 12 seconds. Three.js is not vendored.
- **Coverage and language.** One central-Cairo window, English only, no persistence/accounts; per-roof panel layouts live in memory and reset on reload. Report export is Markdown, not PDF.
- **Local storage.** None. All state is in memory for the session.

## Performance

Measured before/after Phase 8 optimisations on an RTX 3050 laptop (Brave headless, 1440×900): overview draw calls went from 1,254 to 1,066, triangles from 197,418 to 57,226 (−71%), materials from 170 to 100, instanced meshes from 195 to 22, heap from ~28.9 MB to ~20.6 MB; close-up low quality drops to 107 calls and 20,307 triangles with shadows and facades off. Load time was slightly slower in the single after-run (reported honestly). Methods, caveats and raw numbers: [docs/performance.md](docs/performance.md), `docs/audit/phase8-perf-before.json`, `docs/audit/phase8-perf-after.json`.

After adding 250 OSM buildings (Phase 10, 86 -> 336 roofs), same-camera before/after screenshots are `docs/audit/buildings-before-overview.png` and `docs/audit/buildings-after-overview.png` (plus downtown, Zamalek, Dokki and Garden City). Overview draw calls rose 1,066 -> 1,572, close-up high triangles 191,246 -> 634,278 and overview heap 20.6 -> 29.7 MB, while measured FPS stayed at the ~120 Hz cap and `body.ready` changed 3,204 -> 3,073 ms in a single run. No FPS drop was observed on the RTX 3050; weaker GPUs may notice the higher draw-call and facade-triangle counts. Raw captures: `docs/audit/buildings-perf-before.json`, `docs/audit/buildings-perf-after.json`; details in [docs/performance.md](docs/performance.md).

After Phase 11 (336 -> 652 roofs plus night lighting; same capture method), overview draw calls rose 1,572 -> 2,335, triangles 64,234 -> 173,662 and heap 40.2 -> 109.4 MB; `body.ready` changed 3,239 -> 3,382 ms. Measured FPS fell from the ~120 Hz cap to 84.8 overview, 104.1 downtown and 111.1 close high, with low quality still 120.7 FPS at 562 calls; median frame time stayed 8.4 ms or lower. Same-camera captures: `docs/audit/buildings-phase11-day-*.png` / `buildings-phase11-night-*.png` (overview, downtown, new-home, Nile) and `docs/audit/buildings-perf-phase11-{before,after}.json`. Measured FPS remained above 84 on the RTX 3050; weaker GPUs may notice the higher draw calls, triangles and memory, so low quality remains the mitigation. Details in [docs/performance.md](docs/performance.md).

Phase 12 instanced building visuals (bodies, roofs and details as `InstancedMesh`, logical pick/obstacle meshes kept for clicking/roof grids) cut overview draw calls **2,335 -> 937 (−60%)** at the 652-building step (meshes 2,355 -> 957, geometries 1,351 -> 47) before adding content. Final 860-building scene plus ground, club, 180 people and 5 boats: overview 802 calls / 303,884 triangles / **120.4 FPS**; street day 457 calls / 2,283,825 triangles / **120.4 FPS**; close day 689 / 2,292,814 / **120.2 FPS**; night overview 808 / 526,388 / **120.2 FPS**, night street 454 / 2,505,821 / **120.2 FPS**, night close 677 / 2,514,158 / **120.2 FPS**; Low close 162 calls / 153,694 triangles / 120.7 FPS. Headless rAF is capped near 120 Hz, so the ≥90 FPS target is met in overview, street, night and close-up on High on the RTX 3050; this does not prove headroom on weaker GPUs. Raw captures: `docs/audit/buildings-perf-phase12-{before,instanced,ground,club,final}.json`; screenshots `docs/audit/phase12-final-*.png`; details in [docs/performance.md](docs/performance.md).

## Tests and CI

```bash
# Python unit tests (weather/PVGIS parsing, validation, helpers)
python -m unittest discover -s tests -p "test_*.py"

# Start the server in another terminal first: python server.py
# Browser unit tests (all 12 HTML files; needs Playwright + Chromium/Brave)
node tests/run-html-tests.cjs
```

Test files cover investor ranking/comparison/report/electricity (11 checks), electricity model and sources (8), panels (11), solar (7), sun (8), weather (12), visuals/night lighting (8), calendar (3), living city (7), geography/overlap/dense infill (21), performance/quality (6) and Phase 12 extra (11): 860 effective buildings with no street/water/park/club/building overlaps, ground extras, club site, local textures, boats, people, occupancy, districts, search and heatmap. The HTML runner accepts `SUNPATH_URL` (default `http://localhost:8000`) and `PLAYWRIGHT_CHROMIUM_EXECUTABLE`.

GitHub Actions workflow `.github/workflows/ci.yml` runs on push, pull request and manual dispatch: Python 3.12 + Node 20 on `ubuntu-24.04`, installs Playwright 1.52.0 Chromium, runs the Python tests, starts `server.py` with a readiness check and runs `tests/run-html-tests.cjs`.

End-to-end browser checks (controls, mouse/touch, DPR, mobile/landscape layouts, post-load offline, cold offline) were run locally with a temporary Playwright script during Phase 8 (54/54 checks passed) and are not committed.

## Roadmap

Ranked future features (not built) are in [docs/future-features.md](docs/future-features.md): hourly PVGIS series with caching, real licensed roof footprints/heights, installed-based cumulative finance, PDF reports, layout optimiser and shading timeline, offline/PWA packaging with vendored Three.js, installer workflow, Arabic/RTL accessibility, tariff registry, multi-district scaling and forecast-driven cleaning alerts.

## Team

CSCI452 Computer Graphics — Nile University, Fall 2026.

| Member | ID | Main contributions |
| --- | --- | --- |
| Omar Walid Khalafallah | 231000554 | Scene setup, render loop, UI and energy HUD |
| Eyad Ahmed | 231000644 | City builder, module integration |
| Ahmed Khaled Shalaby | 231000514 | Sun path, lighting and shadows, README |
| Ahmed Wesam Ghaith | 23100100 | Solar panels, raycasting, project document |

## Licence

**No project licence has been chosen.** The repository currently has no LICENSE file and nothing in this README grants rights to reuse the code. Third-party dependencies, data and fonts remain under their own licences listed in [docs/credits.md](docs/credits.md) (Three.js MIT, fonts SIL OFL 1.1, OpenStreetMap ODbL 1.0, Open-Meteo terms, PVGIS JRC). The team should choose a licence before publishing or distributing the project.

## More documentation

- [docs/code-guide.md](docs/code-guide.md) — module-by-module guide, data flow, common changes, pitfalls
- [docs/data-sources.md](docs/data-sources.md) — OSM extraction, weather, PVGIS, electricity benchmarks and model boundaries
- [docs/performance.md](docs/performance.md) — Phase 8/10/11 measurements and optimisations
- [docs/credits.md](docs/credits.md) — third-party code, fonts, data and procedural assets
- [docs/future-features.md](docs/future-features.md) — ranked ideas not built
- [docs/PROGRESS.md](docs/PROGRESS.md) — phase-by-phase evidence log
- [docs/audit-report.md](docs/audit-report.md) — pre-redesign audit that drove the stages
- [docs/project-description.tex](docs/project-description.tex) — original Phase 1 project description
