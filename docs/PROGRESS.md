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
- [ ] Real lat/lon coordinate system based on OpenStreetMap with attribution (OSM ODbL).
- [ ] Correct Nile branches and Gezira island, Cairo Tower, Tahrir, Egyptian Museum, Qasr El Nil and other bridges, roads, heights and angles.
- [ ] Add mosques, parks, restaurants, police, fire, water and electricity stations.
- [ ] No overlaps, floating objects or roads blocked; every bridge joins the road network; approximated buildings labelled.
- [ ] Automatic geometry tests.
- [ ] Tests + browser + screenshots + commit/push.

## Phase 4: solar intelligence
- [ ] Every building clickable: roof area, usable area, unsuitable reasons, neighbor shading, panel count/layout.
- [ ] Live power, peak time, daily/monthly/annual energy against PVGIS through `server.py`.
- [ ] Efficiency since installation, soiling, rain cleaning, next cleaning date.
- [ ] Cost, savings, payback from dated sourced values or editable inputs; never invent tariffs/prices.
- [ ] Tests + browser + screenshots + commit/push.

## Phase 5: visuals
- [ ] PBR materials, varied facades/windows/balconies, realistic Nile water, soft shadows.
- [ ] Replace bare ground with streets, pavements, parks, trees and palms.
- [ ] Seasonal day length, speed control, day/month calendar, correct moon/stars/night lights.
- [ ] Tests + browser + screenshots + commit/push.

## Phase 6: living Cairo
- [ ] Cars, taxis, vans, buses, bikes and scooters in lanes obeying traffic lights.
- [ ] Varied people walking, waiting, crossing and riding, with drivers in vehicles.
- [ ] Birds, tree motion, optional sound with mute + volume.
- [ ] Tests + browser + screenshots + commit/push.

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
