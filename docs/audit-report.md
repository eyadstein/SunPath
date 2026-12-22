# SunPath — Full Project Audit

> **Status:** complete (all 11 sections; brief missing, see §0).
> **Date:** 2026-12-22
> **Auditor:** OpenCode (audit only; no source code was changed)
> **Environment:** Windows, Brave (Chromium) headless, NVIDIA GeForce RTX 3050 Laptop GPU, 1440×900 viewport, local `python server.py` on port 8000.

## 0. Scope note: missing brief

The task asks for the audit to be measured against `docs/brief.md`. **That file does not exist** in the working tree, on any local branch, in `origin/main`, in `origin/feature/city-scene`, or in git history (`git log --all -- docs/brief.md` is empty). It is also not ignored/untracked.

Because the brief is missing, this audit measures the project against:
1. The task instructions in the audit request (geography, sun dates, solar formulas, weather/money, investor readiness, etc.).
2. The repo's own stated requirements: `README.md`, `docs/data-sources.md`, and the requirements in `origin/main:docs/project-description.tex` and `origin/main:docs/task4-sun.md` (present in git history but not in the working tree).

Where a requirement is only in the historical origin docs, it is labelled as such.

## 1. Summary, five biggest problems and repository state

### 1.1 Summary

SunPath is a visually polished, self-contained Three.js demo of rooftop solar in an **illustrative** central-Cairo scene. In a desktop browser it loads cleanly from `python server.py`, renders at ~120 FPS on the test GPU, and lets a user scrub date/time, click a roof to place panels, choose weather presets, inspect simple energy/finance numbers, and see shade rays turn panels red. The solar-position math is standard and checks out: the hand calculation and the app agree to 6 decimal places, and the four seasonal noon altitudes/day lengths are in the right range.

It is **not yet an accurate solar planner or a market-ready product**. Several model bugs directly distort results (panels physically tilt north while power assumes south; panels sink into roofs; roof equipment is not treated as an obstacle; layouts can install more kWp than the stated roof potential; "Clear panels" wipes every building; live weather is applied to any simulated date). The scene is not geographically faithful (tower on the wrong side of the river, 49-unit tower labelled 187 m, roads crossing the Nile without bridges), the working tree has **no tests**, and the docs contradict the code in two material places (25 m/unit; Open-Meteo "has no effect"). Full detail and evidence follow; all screenshots are in `docs/audit/`.

### 1.2 Five biggest problems

1. **Solar power uses a different panel orientation than the visible panel.** Power assumes a normal tilted 18° toward the south `(0, 0.951, +0.309)` (`js/panels.js:37`), but the mesh is rotated `-18°` about X, giving a normal facing north `(0, 0.951, -0.309)` (`js/panels.js:21`). At June noon the incidence is 0.909 on the mesh vs 0.980 in the formula; at December noon it is 0.317 vs 0.814 (2.6× overstated). Screenshot: `docs/audit/problem-panels-embedded-tilt.png`.
2. **Panel layout geometry and potential are inconsistent.** Panels sit *inside* the roof slab (roof top 22.455 m; panel centre 22.43 m; lowest point 22.230 m) and the 18×18 m `Cairo Solar Pilot` roof gets 96 panels = **38.4 kWp** against a stated **36.2 kWp potential**; the mosque gets 96 panels (48 overlapping the dome, 6 overlapping the minaret) while claiming 32.2 kWp potential. Utility roof units are also not obstacles. Screenshots: `problem-panels-embedded-tilt.png`, `problem-mosque-dome-panels.png`, `problem-water-tanks-panels.png`, `problem-inspector-installed-vs-potential.png`.
3. **Actions leak across buildings.** "Clear panels" removes **all** panels in the scene, not just the selected building (96 + 108 panels → 0). Repeated clicks on the same roof spot stack duplicate panels (3 clicks → 3 panels on one point). A 3 px, 8 px or 20 px mouse move on a roof during a drag still counts as a click and places a panel. Cause: `js/panels.js:33`, no duplicate check in `js/panels.js:16-22`, click-only handler at `js/panels.js:24-31`.
4. **Weather is misleading.** The presets change power and fog, but the weather card keeps showing stale live data (e.g. `9°C · 9% cloud` / `Live · wind 1 km/h` while the label says "Clear sky", "Cloudy", "Dusty wind" or "Rain shower"). In "Live estimate" mode, current real weather (8.8 °C, 9 % cloud, wind 1.1 km/h on 22 Dec 2026) is applied to the simulated date (e.g. 21 June), yet `docs/data-sources.md:14` says it "has no effect on the solar calculation". Screenshot: `problem-weather-card-stale.png`.
5. **Geography and scale are wrong or contradictory.** `docs/data-sources.md:10` says 1 unit ≈ 25 m and `js/city.js:4` says metres; the tower model is 49 units tall (base y 0 → tip y 49, `js/city.js:120-123`) but the UI says 187 m. Cairo Tower is placed at x = 12 **east** of the river (centre x = -13) and at z = 2, while the real tower is on Gezira, ~480 m **west** of Qasr El Nil Bridge; the model's tower base overlaps the east–west road at z = -4 by ~1.4 m; two isolated bridge spans exist and three road bands cross the Nile with no bridge geometry. Screenshots: `problem-topdown-geography.png`, `problem-tower-scale-road.png`, `10-landmark-cairo-tower.png`.

### 1.3 Branch, status, commits

- Branch: `main`
- Working tree: **9 modified, uncommitted files** (`README.md`, `css/style.css`, `docs/data-sources.md`, `index.html`, `js/city.js`, `js/main.js`, `js/panels.js`, `js/sun.js`, `js/ui.js`). No untracked tracked files. `textures/sand.png` unchanged.
- Local `main` vs `origin/main` after `git fetch origin`: **2 ahead, 8 behind** (`git rev-list --left-right --count origin/main...HEAD` → `8 2`).
  - Local unique commits: `77310f8 feat(city): build Cairo neighborhood with roofs and obstacles (#2)`, `995b062 feat: build Cairo solar intelligence experience`.
  - Origin unique commits: `c2b3333` (sun task), `6469f06` (panels task), `478c7fd` (city), `a84f1b1` / `22c111b` (project description + PDF), `0cc6378` (phase 2 doc), merges. Origin contains `docs/project-description.tex/.pdf`, `docs/task4-sun.md`, `tests/sun.test.html`, and `screenshots/` that are **absent from the working tree**.
- The working tree is therefore a redesign that has diverged from the published origin. Merging will require a manual decision: the working tree removed the tests and docs present on origin.

### 1.4 Files in the working tree

| File | Lines | Role |
|---|---:|---|
| `index.html` | 59 | UI markup, import map for Three.js r170 (jsDelivr), loads `js/main.js` |
| `css/style.css` | 4 (long minified lines) | Glass-panel UI styling, responsive media query @700px |
| `js/main.js` | 12 (long minified lines) | Scene/camera/renderer, OrbitControls, `moveTo`, animation loop |
| `js/city.js` | 154 | Procedural city: river, bridges, roads, 19 buildings, park, tower, trees, lamps, cars |
| `js/sun.js` | 48 | Solar position math, daylight hours, sun/moon/stars/lights/shadow updates |
| `js/panels.js` | 42 | Panel creation, click picking, layout, obstacle tests, shade rays, power formula |
| `js/ui.js` | 21 | Date/hour/speed/weather sliders, day-length display, financial text, soiling, Open-Meteo fetch |
| `server.py` | 14 | Stdlib `ThreadingHTTPServer` with `Cache-Control: no-store` |
| `docs/data-sources.md` | 29 | Geographic/weather/solar source notes and assumptions |
| `README.md` | 41 | Usage, model description, assumptions, file map |
| `textures/sand.png` | 256×256 PNG, 70 KB | **Unused** in the current code (no material references it). Origin README says it is self-generated, no licence restrictions. |
| `screenshots/.gitkeep` | 0 | Empty |
| `docs/.gitkeep` | 0 | Empty |
| `.github/modernize/.runtime/agent-hooks/*` | — | Ignored local VS Code extension telemetry hooks (not part of the project); ignored by its own nested `.gitignore` (`git status --ignored` shows `!! .github/`). Not committed. |
| `C:\Users\Eyad\AppData\Local\Temp\...` etc. | — | Not repo files. |

No `package.json`, lockfile, build config, CI config, or test runner exists in the working tree. **No tests exist in the working tree.**

### 1.5 Dependencies, assets, APIs and licences

| Item | Where | Version / source | Licence / terms | Status |
|---|---|---|---|---|
| Three.js | `index.html:10-13` via jsDelivr CDN | `0.170.0` | MIT | External runtime dependency; internet required |
| OrbitControls | `index.html:12`, `js/main.js:2` | part of Three.js examples | MIT | Same CDN |
| Google Fonts: DM Mono, Manrope, Playfair Display | `css/style.css:1` | Google Fonts CSS API | SIL Open Font License 1.1 — verified in `google/fonts` `ofl/dmmono/OFL.txt`, `ofl/manrope/OFL.txt`, `ofl/playfairdisplay/OFL.txt` | External network dependency; no self-hosting; licence files not bundled in repo |
| Open-Meteo forecast API | `js/ui.js:19` | `api.open-meteo.com/v1/forecast` | CC BY 4.0; free API is **non-commercial only** (limits: <10k calls/day, 5k/hour, 600/min), commercial use needs a paid plan (verified on `open-meteo.com/en/terms`; also stated in `docs/data-sources.md:16`) | External runtime dependency; attribution link present (`index.html:40`) |
| `textures/sand.png` | `textures/sand.png` | 256×256 PNG | Per origin README: procedurally generated by the team, no restrictions. Not stated in the new README. | **Unused** by current code |
| Python stdlib `http.server` | `server.py` | Python 3.14 | PSF licence | Local dev server only |
| `docs/project-description.tex/.pdf`, `tests/sun.test.html` | only on `origin/main` | — | team work | Missing from working tree |

No other libraries, analytics, or services are referenced.

---

## 2. Architecture

### 2.1 What the app is

A static browser app with **no build step, no package manager and no backend logic**:

- `server.py` — 14-line stdlib `ThreadingHTTPServer` serving the folder with `Cache-Control: no-store`.
- `index.html` — static UI shell plus an import map that loads Three.js r170 and addons from jsDelivr; loads `js/main.js` as an ES module.
- `js/main.js` — creates scene, camera, renderer, OrbitControls; wires modules; runs one `requestAnimationFrame` loop; handles resize and camera fly-to.
- `js/city.js` — procedural city (river, bridges, roads, 19 boxes for buildings, mosque dome/minaret, water/power roof units, park, tower, instanced trees, lamps, 9 cars). Exposes `roofs`, `obstacles`, `pickables`, `focus`, `nightLights`, `animate`.
- `js/sun.js` — pure solar-position and day-length functions plus scene lighting (sun/moon spheres, directional + hemisphere + ambient + moon lights, stars, fog/background tint, street lamps).
- `js/panels.js` — panel meshes, pointer picking, layout generation, obstacle rejection, per-frame per-panel shade raycast and power calculation, panel colour (blue = lit, red = shaded).
- `js/ui.js` — all DOM state: date/hour/speed sliders, play/pause, weather mode, Open-Meteo fetch, soiling, inspector content, finance estimate.

### 2.2 Frame flow (verified in `js/main.js:12` and module code)

```
animate():
  dt = min(clock.getDelta(), 0.1)
  ui.tick(dt)                      // advance simulated hour/day if playing; soiling += 0.00018/day (cap 22%)
  date = dateParts(ui.state.dayOfYear)
  weather = ui.getWeather()        // live state or preset {cloud, wind, rain, temperature}
  sun.update(date.month, hour, date.day)
  fog near/far = f(weather.wind, weather.cloud)   // main.js:12
  panels.update(sun.getDirection(), weather, ui.state.soiling)
  ui.setSolar(sun.getPosition(), panels.getTotalPowerKW())
  city.animate(dt)                 // cars only; weather argument ignored
  controls.update()
  renderer.render(scene, camera)
```

`sun.update` recomputes the sun each frame even when paused; `panels.update` rebuilds one `Vector3`, one `Raycaster.intersectObjects(obstacles, true)` per panel and updates its material every frame.

### 2.3 Coordinates and data ownership

- Coordinate convention: +X east, +Y up, **-Z north** (`js/city.js:4`, `js/sun.js:40`). Solar noon sun direction is `(0, 0.993, +0.115)` in June, i.e. to the south (+Z) — consistent.
- Units: code comments, UI and origin project description say **1 unit = 1 m**; `docs/data-sources.md:10` says approximately 25 m.
- `city.obstacles` contains: building **bodies** (`BoxGeometry`, top at `h`), tower group, park tree spheres, park trees instanced meshes, street tree instanced meshes. It does **not** contain roofs, mosque dome, minaret or roof utility units. Roof-tops are therefore not part of shade geometry; roofs sit 0.455 m above the body top (`roof.position.y = h + 0.23`, height 0.45).
- `panels.js` stores no energy history; `panels.update` recomputes instantaneous power only. UI shows instantaneous kW and annual scenario estimate; there is no "kWh collected today" accumulator (the origin project description asked for it; the redesign removed it).
- Selected building stats (`panels.js:11-14`) are recalculated from live panel list; UI `select()` builds "potential" numbers from static building data (`usable × 0.18 kWp/m²`, `1500 kWh/kWp/yr`).

### 2.4 Strengths and structural risks

Strengths: tiny, readable modules with clear single responsibilities; no external JS frameworks; deterministic simulation; input validation on date range (`dateParts` clamps 1–365); WebGL-unavailable message; explicit "illustrative" disclaimers in footer/inspector; offline failure text for weather.

Risks:
- `js/main.js`, `js/ui.js`, `css/style.css` are heavily minified (very long lines), making review/diffing hard despite being hand-written source.
- Duplicate day-length formula in `js/sun.js:17-25` and `js/ui.js:3` (same result today; drift hazard).
- No tests, no CI, no lockfile pinned to CDN (Three.js is pinned to `0.170.0` in the import map, but availability depends on jsDelivr; fonts depend on Google).
- No schema/validation boundary for Open-Meteo response beyond `r.ok ? r.json() : reject`; if fields are missing/NaN, UI can show `NaN` (not tested; labelled unverified).
- Panels are individual meshes/materials, so draw calls and per-frame raycasts grow linearly with panels (see §5.1).
- Static camera fly-to `moveTo` starts a separate RAF loop that writes camera position while OrbitControls damping also updates; not observed glitching in tests, but two systems own camera position during the 900 ms animation.

## 3. Feature table

Status definitions: **working** = exercised in browser and matched expectation (except noted caveats); **partial** = core happens but with a material defect or missing part; **broken** = does not do what the label/claim says; **missing** = absent; **not verified** = present or absent but could not be confirmed by running.

| Feature / claim | Source of claim | Status | Evidence |
|---|---|---|---|
| Runs locally via `python server.py` on port 8000 | README:7 | **working** | `python server.py` serves HTTP 200; no-cache header set; app loads over localhost. |
| Three.js scene renders: river, ground, roads, 19 buildings, tower, mosque, park, trees, lamps, 9 moving cars | README, origin docs | **working** (visual) | Baseline headless load, console only favicon 404; screenshots `01-overview.png`, landmarks `10`–`14`. Cars move (seen in frame differences; traffic step code `city.js:147-154`). |
| Orbit / zoom / pan camera | README:7, origin course req | **working** | Playwright mouse drag/wheel interactions changed camera; OrbitControls damping active. |
| "Overview" reset view and "Cairo Tower" focus fly-to | UI buttons | **working** | Clicked: reset camera pos (140.8, 119, 165) target (22, 4, 0); tower focus pos (45.84, 27, 49) target (12, 0, 2). |
| Date slider 1–365 and hour slider 0–24 update sun, shadows, status, day length | README:7,10-11 | **working** | Set 21 Mar/Jun/Sep/Dec 12:00; altitudes 59.552°, 83.395°, 59.754°, 36.516°; status flips to AFTER SUNSET at 00:00; screenshots `sun-*.png`. |
| Day length display matches solar model | README | **working** (geometric, not clock sunrise) | 21 Mar 11h58m, 21 Jun 13h56m, 21 Sep 11h59m, 21 Dec 10h04m; matches app's own formula. ~9–12 min shorter than sunrise-sunset.org values because refraction/solar disc are omitted (§6). |
| Play/pause and time-speed slider | README | **working** | Pause sets button label "Play" and state.playing=false; speed 1–120 s/day updates label; time advances when playing. |
| Click building/landmark opens inspector; non-roof items disable Add/Clear | UI, README | **working** | All 23 pickable entities selected via clicks/API in functional run; tower/bridges/park show "No modeled solar roof" with both buttons disabled; screenshots `05-selected-building.png`, landmarks. |
| Click roof places a single panel, turns inspector on, updates counts/power | README:7, origin req | **partial** | Places panel and updates stats (click test 0→1). Defects: repeated same-point click stacks panels; 3/8/20 px drag also places; panel is embedded in roof and visually tilted north. |
| "Add roof layout" fills selected roof with panels | README:7 | **partial** | Fills layout (e.g. 96 panels on 18×18 pilot) and is idempotent when re-run. Defects: overlaps dome/minaret/roof units; 38.4 kWp exceeds 36.2 kWp potential; same fixed grid on every roof; panels embedded. |
| "Clear panels" removes panels on selected building | UI button, implied by per-building inspector | **broken** | With 96 panels on pilot + 108 on Tahrir Commercial, clicking Clear removed all 204 → 0. `panels.js:33` empties the global array. |
| Rooftop layout bounded by roof edge and rejected where it intersects modeled rooftop obstacles | README:13 | **broken** | Edge bound works (slot grid margin). Obstacle test against `city.obstacles` never sees dome/minaret/units: 48 panels overlap dome, 6 overlap minaret, 6 per roof unit (3 units each on water/power stations). |
| Shade rays from each panel toward sun; shaded panels turn red and produce 0 kW | README:12, origin docs | **working** (with model caveats) | Code `panels.js:37`: occlusion if `sunDir.y<=0` or ray hits obstacle; material switches sunny/shaded; at night output 0.00 kW. Obstacles exclude roof details and panels, so not all real shade is modelled. |
| Instant panel power from 400 W, incidence, cloud, temperature, soiling | README:12 | **working** (formula agrees with hand calc) | 21 Jun 12:00 clear: per panel 0.341389 kW × 96 = 32.77337 kW = app 32.773372 kW. Caveats: normal mismatch (§4 B2), temperature assumes full-sun rise even under cloud, no inter-panel shade/wiring/inverter. |
| Weather presets (clear/cloudy/dusty/rain) change power | README:19 | **working** | 21 Jun 12:00, soiling 2.5%: clear 32.773, cloud 8.371, dust 21.284, rain 3.443 (soiling 1.5%) kW; each matched hand formula. |
| Weather presets update weather card and visuals | UI labels | **partial/broken** | Card stays at live values in every preset (`9°C · 9% cloud`, `Live · wind 1 km/h`); only fog distances and power change. No rain/dust/cloud particles exist. Screenshot `problem-weather-card-stale.png`. |
| Open-Meteo current weather fetch and attribution | README, `data-sources.md` | **working** (fetch) / **broken** (date semantics) | Live fetch returned 8.8 °C, 9% cloud, 1.1 km/h, precip 0 on 22 Dec 2026; card and power use it. It is applied to whatever simulated date is selected (21 Jun test → live temp used). Docs say "no effect" (false). Fail path (offline) not exercised. |
| Soiling accumulates and rain cleans it | README:12,19 | **partial** | Rain mode immediately lowers soiling 0.025→0.015 (verified). Daily accumulation `+0.00018/day` exists in `tick`; full-year progression not run. UI shows 2–3% rounded. |
| Financial estimate: user tariff × annual kWh; simple payback from user cost | README:15,19 | **working** (arithmetic) | Tariff 2 EGP, cost 1,000,000 EGP, pilot 54,270 kWh/yr → 108,540 EGP/yr, 9.2 years; empty cost → "enter installed cost"; tariff 0 → prompt. Annual kWh is based on *potential* kWp, not added panels. |
| Annual scenario estimate 1,500 kWh/kWp/yr × 18% kWp/m² × 62% usable area | README:14 | **working** (as described) | 201 m² × 0.18 = 36.18 kWp × 1500 = 54,270 kWh/yr; displayed as "Annual scenario estimate". Baseline is an admitted assumption, not PVGIS. |
| Mobile layout | CSS @700px, task "every control" | **partial** | 390×844 screenshot `15-mobile.png`: controls usable; inspector covers almost whole viewport and overlaps header; no touch-specific testing or keyboard mock beyond screenshot. |
| Accessibility basics | — | **partial** | Labels wrap inputs; `aria-live` on day length/inspector; `aria-label` on control panel; buttons have text. Canvas scene has no keyboard alternative; panel status is colour-only (blue/red) with no legend; no reduced-motion handling; contrast not measured. |
| Tests present and passing | origin repo had `tests/sun.test.html` | **missing** from working tree | Zero test files in working tree. Origin test fetched from git and run against current `js/sun.js`: 8/8 checks PASS. |
| Origin course requirements: ≥4 geometries, ≥2 light types, ≥3 material types, texture, continuous animation, raycasting | origin `docs/project-description.tex` | **partial** | Geometries: Box, Plane, Cylinder, Cone, Sphere = working. Lights: Directional, Hemisphere, Ambient, Point = working. Materials: MeshStandardMaterial + MeshBasicMaterial only (2 types; origin asked 3+ incl. Lambert/Phong). Texture `textures/sand.png` is **unused**. Animation, raycasting working. |
| Energy collected today (kWh) HUD | origin `project-description.tex` | **missing** | Working UI has instantaneous kW, panel counts, annual scenario; no daily kWh accumulation. Origin `task4-sun.md` also describes old light colour mixing/shadow box/10° daylight ramp not present in current `sun.js`. |
| PVGIS / measured-yield validation | README:17,41, `data-sources.md:24` | **missing** (documented as future) | No PVGIS call or cached data; no validation fixtures. Explicitly acknowledged in README. |
| Commercial licence readiness | `data-sources.md:16` | **missing** | Free Open-Meteo API is non-commercial; no paid plan/backend; no top-level LICENSE; project code licence unstated. |

## 4. Bugs

Severity: **High** = wrong numbers or destructive behaviour in main flow; **Medium** = visible wrong behaviour or misleading information; **Low** = polish/maintainability. Every bug below was reproduced in the running app unless marked "by inspection".

### B1 — "Clear panels" clears every building (High)
- **Repro:** Select Cairo Solar Pilot → Add roof layout (96 panels). Select Tahrir Commercial → Add roof layout (108 panels; 204 total). Return to either building → Clear panels. Total panels becomes 0 on all buildings.
- **Expected:** remove only the selected building's panels, refresh its stats.
- **Cause:** `js/panels.js:33` — `clear()` calls `panels.forEach(({mesh})=>scene.remove(mesh)); panels.length=0;` with no building filter.
- **Fix:** filter `panels` by `selected` (or `roof`), remove only those meshes, keep the rest; recompute selected stats and the scene total. Add a two-building test.

### B2 — Visible panel tilts north while power assumes south (High)
- **Repro:** Add layout on Cairo Solar Pilot, inspect a panel orientation/read the code; compute dot product with sun direction at June and December noon.
- **Expected:** panel surface faces south (Cairo is at 30° N; sun is due south at noon), normal `(0, 0.951, +0.309)`, matching the power normal.
- **Cause:** `js/panels.js:21` sets `mesh.rotation.x = -18°`. Rotating `(0,1,0)` about X by −18° yields `(0, 0.951, −0.309)` (north, because −Z is north). `js/panels.js:37` uses `normal = (0, cos18°, +sin18°)`.
- **Impact:** June noon incidence 0.909 (mesh) vs 0.980 (power); December noon 0.317 vs 0.814. Visual tilt contradicts the physics model and would underperform badly if built that way.
- **Fix:** use `rotation.x = +18°` for the mesh (check the local south edge drops) or derive both mesh rotation and power normal from one shared constant. Add a unit check `meshNormal ≈ powerNormal`.

### B3 — Panels are embedded in the roof (Medium, visual/model)
- **Repro:** Add layout on Cairo Solar Pilot; compare roof top Y and panel bounding box.
- **Observed:** roof top y = 22.455 (h 22 + roof slab), panel centre y = 22.43, panel box min y = 22.230, max y = 22.630. Low edge is 0.225 m inside the slab.
- **Cause:** panel placed at `roof.position.y + 0.2` (`js/panels.js:21`), where roof top is `roof.position.y + 0.225`; tilt drops the low edge another `0.525 × sin18° ≈ 0.162 m` plus half thickness 0.04 m.
- **Fix:** place centre at roof top + `0.525×sin18° + 0.04` ≈ roof top + 0.202 m, i.e. `roof.position.y + 0.225 + 0.202` with the corrected +18° rotation. Screenshot: `problem-panels-embedded-tilt.png`.

### B4 — Roof equipment is not in the obstacle list, so panels overlap it (High)
- **Repro:** Add layout on Cairo Mosque, Zamalek Water Works, Gezira Electricity Station; count panel boxes intersecting detail bounding boxes.
- **Observed:** Cairo Mosque: 96 panels, **48 overlap the dome**, **6 overlap the minaret**; both details have `isObstacle: false`. Water Works and Electricity Station: each roof unit is not an obstacle and overlaps **6 panels** (3 units each). Visuals: `problem-mosque-dome-panels.png`, `problem-water-tanks-panels.png`.
- **Cause:** `js/city.js:102-106` adds dome/minaret/units to `pickables` only; `obstacles` receives only building bodies (`city.js:88`), park trees (`115`) and tree instances (`135`). `js/panels.js:19-20` tests `city.obstacles` only.
- **Impact:** overstates usable roof area, puts panels through solid objects, and those panels are not shaded by the objects they sit inside.
- **Fix:** push dome/minaret/roof units into `obstacles` (or a `roofObstacles` list used for placement and shade tests). Keep pickables as-is. Test layout has zero intersections with all roof objects.

### B5 — Installed capacity exceeds the stated roof potential (Medium/High)
- **Repro:** Add layout on Cairo Solar Pilot or Cairo Mosque; compare inspector "Installed panels" to "Potential size".
- **Observed:** Pilot: 96 panels × 0.4 kWp = **38.4 kWp** vs **36.2 kWp potential** (106%). Mosque: 96 panels = **38.4 kWp** vs **32.2 kWp** (119%). Every roof exceeds potential by 6–19% (e.g. 88×0.4=35.2 vs 32.2; 108×0.4=43.2 vs 40.1).
- **Cause:** potential uses `usable × 0.18 kWp/m²` (`js/ui.js:14`) while panels use 0.4 kWp / (1.72×1.05 = 1.806 m²) = **0.2215 kWp/m²** (`js/panels.js:2-4`) over an unconstrained slot grid (96 × 1.806 = 173.4 m² < 201 m² usable, so the grid itself fits in area; the power densities disagree). Annual estimate (54,270 kWh/yr) uses the 36.2 kWp potential regardless of panels added.
- **Fix:** pick one power-density/usable-area convention and use it for both potential and layouts; cap layout rows to usable area / derive slot count from potential; show installed vs potential consistently. Screenshot: `problem-inspector-installed-vs-potential.png`.

### B6 — Duplicate panels stack on repeated clicks (Medium)
- **Repro:** Click the same roof point three times.
- **Observed:** panel count 1 → 2 → 3; inspector `3 panels · 1.2 kWp`, output ~1.01 kW on one spot.
- **Cause:** `js/panels.js:16-22` `addPanel` checks bounds and obstacles but never checks distance to existing panels; only `addLayout` (`js/panels.js:32`) checks `distanceTo(p) < .6`.
- **Fix:** reject a click if a panel on the same building/roof is within ~0.6–0.9 m (or the panel footprint), same rule as `addLayout`.

### B7 — Dragging the camera on a roof places a panel (Medium)
- **Repro:** With camera at overview, mousedown on a roof and move 3 px, 8 px or 20 px before mouseup. A 45 px move did not place a panel in this camera position.
- **Observed:** panel count 0 → 1 for 3, 8 and 20 px drags; inspector opens/updates and roof is selected.
- **Cause:** panel placing is bound to the DOM `click` event (`js/panels.js:24-31`), which fires after a small drag when press/release hit the same element; orbit camera movement is not distinguished from a pick.
- **Fix:** record `pointerdown` position and ignore click if pointer moved beyond a few pixels (e.g. 5px); or place on `pointerup` only when movement < threshold and duration reasonable. Use pointer events so touch works too.

### B8 — Weather card stays stale when selecting presets (Medium)
- **Repro:** With live weather loaded, switch `Weather scenario` through clear, cloud, dust, rain.
- **Observed:** label changes ("Clear sky", "Cloudy", "Dusty wind", "Rain shower"), power changes, fog changes, but `#weather-temp` stays `9°C · 9% cloud`, `#weather-meta` stays `Live · wind 1 km/h`, icon stays ☀.
- **Cause:** `js/ui.js:10` only updates `weather-label` (`#weather-label`); the weather card at `js/ui.js:19` is written once by the fetch promise. `weatherFactor()` (`ui.js:16`) returns preset values that are never rendered.
- **Fix:** render the weather card from `weatherFactor()` whenever mode or data changes (e.g. show "Scenario · 0% cloud · wind 2 km/h" for clear); hide the "Live" prefix for scenarios. Screenshot: `problem-weather-card-stale.png`.

### B9 — Live current weather is applied to any simulated date, and docs deny it (Medium)
- **Repro:** On 22 Dec 2026 set date slider to 21 Jun 12:00 with weather "Live estimate".
- **Observed:** state weather = actual current 8.8 °C, 9 % cloud, wind 1.1 km/h; power 32.241 kW vs 32.773 kW for the clear preset at 27 °C; module temperature computed as 33.67 °C for a June noon (should be much hotter under full sun). The docs say weather "has no effect on the solar calculation" (`docs/data-sources.md:14`), which is false.
- **Cause:** single fetch of `current=...` at load (`js/ui.js:19`), independent of simulation date; `weatherMode === 'live'` returns this state (`ui.js:16`); `main.js:12` feeds it to `panels.update`.
- **Fix:** either (a) only use live weather when the simulated date is today and clearly label it, or (b) fetch historical/forecast hourly data for the simulated date (server-side cached for production), or (c) make "Live" affect only a clearly labelled "today" overlay and never the power formula for other dates. Update `data-sources.md`. Add a test that changing the date disables/refetches live data.

### B10 — Weather presets have labels but no weather visuals (Low/Medium)
- **Repro:** Switch to Rain shower / Dusty wind / Cloudy.
- **Observed:** only fog near/far change (rain 250/540, dust 110/310, cloud 250/540, clear/live 330/760) plus power; no rain particles, dust haze colour, or cloud layer. The code has no precipitation/dust particle system. Nothing in `city.animate` uses weather.
- **Cause:** `js/main.js:12` changes only `scene.fog.near/far` from wind/cloud; `ui.js` has no visual effects hook.
- **Fix:** minimal: rename labels to "Rain scenario (fog/soiling)" if visuals are out of scope, or add lightweight rain streaks/dust tint driven by weather; ensure test verifies card + visual state.

### B11 — Night sky and lights are too bright (Low/Medium visual)
- **Repro:** Set hour 00:00 on 21 Jun (sun altitude −36.52°, status AFTER SUNSET).
- **Observed:** background `#4b626c` (medium slate, screenshot `06-night.png` looks like dusk, city still well lit); 8 street PointLights at intensity 1.8; HemisphereLight 1.35; AmbientLight 0.28; moonLight 0.55. Stars visible.
- **Cause:** `js/sun.js:46` sets background lightness `0.11` via `setHSL` (interpreted in linear working colour and then tone-mapped/output-converted, so it appears much lighter); `sun.js:44-45` leaves hemisphere/ambient constant and raises point lights to 1.8; ACES exposure 1.05 (`js/main.js:6`).
- **Fix:** darken night background (e.g. convert intended sRGB colour or use a very low linear lightness) and reduce hemisphere/ambient at night while letting lamp point lights carry local pools; verify measured background is dark and scene remains readable. (Exact colour-space cause is inferred from observed output, not profiled.)

### B12 — Tower height/scale contradiction (Medium credibility)
- **Repro:** Click Cairo Tower or call `focus-tower`; measure bounding box.
- **Observed:** tower group stem (h 37, centre 18.5) + crown (h 5, centre 38.5) + tip cone (h 8, centre 45) spans y = 0…49 units; UI says "illustrative model elevation 187 m" (`js/city.js:123`, inspector `ui.js:14`). README says illustrative; `docs/data-sources.md:10` says 1 unit ≈ 25 m, which would make the tower 1,225 m tall and buildings (up to 28 units) 700 m tall.
- **Cause:** `js/city.js:120-123`; inconsistent unit note `docs/data-sources.md:10` vs `js/city.js:4` ("Dimensions are illustrative, in metres") and origin `project-description.tex` ("One scene unit is one metre").
- **Fix:** decide the mapping: at 1 unit = 1 m, build the tower at 187 units tall or label the model honestly ("model elevation 49 units"); remove the 25 m/unit claim or rescale the whole scene consistently; make inspector show actual model geometry height.

### B13 — Tower overlaps road; river/roads/bridges/tower geography wrong (High for geography claims)
- **Repro:** Top-down screenshot `problem-topdown-geography.png`; inspect coordinates in `js/city.js`.
- **Observed:**
  - Tower at (12, 0, 2), bottom stem radius 2.4 → z span −0.4…4.4. East–west road at z = −4 with width 10 → z span −9…1. Overlap ~1.4 m in z (x span 9.6…14.4 vs road width full). Tower physically intersects the road (`problem-tower-scale-road.png`).
  - River plane width 27 centred x = −13 → x −26.5…0.5. Tower x = 12 is **east** of the river. Real Cairo Tower (30.04583, 31.22444) is on Gezira island and lies ~485 m west and ~232 m north of Qasr El Nil Bridge's cited point (30.043747, 31.229464; repo-cited, not re-verified because Wikipedia API returned no coordinates).
  - Bridges: two 36-unit spans centred x = −13 at z = −38 and z = 54 (`city.js:55-65`) cross the river but end in open ground (east end x = 5, west end x = −31) and connect to no road (vertical roads are x = 20, 64, 102; horizontal roads at z = −75, −4, 76). They also do not share a crossing; real Qasr El Nil is one bridge from Tahrir to Gezira.
  - Three horizontal road bands (z = −75, −4, 76; width 8, 10, 8; x from −95.5 to 139.5) run straight across the water plane with no bridge deck underneath or above; top-down shows dark asphalt crossing the blue river.
  - Zamalek buildings are west of the river (x = −48), everything else (Gezira/Downtown/Tahrir) is east of the river; real central Cairo has the Nile with Gezira island between Zamalek and the east bank. The model collapses Gezira and Downtown onto one bank.
- **Fix:** lay out a simple two-branch Nile with Gezira island; place tower on the island west of Qasr El Nil; make the Qasr El Nil bridge a single road-connected span aligned Tahrir ↔ Gezira; route horizontal roads only to bridge decks; move tower off the road; document that footprints are illustrative.

### B14 — "Usable area" / annual estimate do not reflect added panels (Low/Medium clarity)
- **Repro:** Add layout on Cairo Solar Pilot; inspector shows "Annual scenario estimate 54,270 kWh/yr" and "Installed panels 96 panels · 38.4 kWp". Finance uses 54,270.
- **Cause:** `js/ui.js:14` computes `selected.kw = usable * .18`, `yield = 1500`; annual/savings use those constants, never the installed panel count. This is labelled "scenario estimate" and "Roof potential at 1,500 kWh/kWp/year scenario baseline", so it may be intentional, but installed kWp exceeds potential kWp (B5) making the pair look inconsistent.
- **Fix:** either base annual/finance on installed kWp once panels exist (and show potential separately) or make clear "Potential scenario" vs "Installed output"; tie both to one power-density constant.

### B15 — Duplicate day-length implementation (Low maintainability)
- **Cause:** `js/sun.js:17-25` and `js/ui.js:3` independently implement the same declination/day-length formula.
- **Risk:** future fix to solar constants can update one and miss the other.
- **Fix:** import `daylightHours` from `sun.js` in `ui.js`.

### B16 — README claims about modeled shade/layout are inaccurate (Low/Medium docs)
- Covered in §7: README:12 says "modeled building/roof-equipment shade" and README:13 says layouts are "rejected where it intersects modeled rooftop obstacles". The code does neither for roof equipment (B4). Fixing code or wording resolves this.

*Not tested / not verified:* WebGL-unavailable fallback message; offline/API-failure path; very low-end GPU/mobile performance; long-run (1-year simulated) soiling accumulation and day-rollover; whether the ±115 shadow camera clips outer-building shadows (potential, not measured); full keyboard/screen-reader accessibility.

---

## 5. Visual quality, performance and geography

### 5.1 Performance (measured, Brave headless, RTX 3050 Laptop GPU, 1440×900, DPR 1 in headless)

| Metric | Baseline (empty scene day) | All roofs filled (1,614 panels) |
|---|---:|---:|
| DOMContentLoaded | 1,233 ms | — |
| FPS (measured over ~2 s) | 120.4 | 80.5 |
| Draw calls / frame | 375.7 | 3,408.7 |
| JS heap (performance.memory) | 10.23 MB | not re-measured |
| Console errors/warnings | 1 (favicon 404 only) | 0 page errors |
| Live weather request | succeeded (9 °C / 10 % cloud / wind 2 km/h at first run; 8.8 °C / 9 % / 1.1 km/h on re-test) | — |

- Load time includes two external networks (jsDelivr Three.js module + addon, Google Fonts CSS/fonts); on a slow/offline network the app will fail to render entirely (Three.js import) — the WebGL error message only covers renderer creation, not CDN failure.
- Draw calls scale ~linearly with panels because every panel is its own Mesh with its own cloned material (`js/panels.js:7,21`) and the 8 lamp bulbs are cloned materials too. On the single tested GPU this stays above 60 FPS even at 1,614 panels, but there is no measurement on integrated GPUs, mobile or high-DPI (pixelRatio capped at 2); CPU-side work also grows: one raycast per panel per frame against all obstacles recursively (`panels.js:37`).
- Shadow map is 2048×2048 with a ±115 orthographic box and far 310 (`sun.js:28-29`); PCFSoftShadowMap enabled; renderer uses ACES tone mapping and exposure 1.05 (`main.js:6`).
- No memory leak test was run for repeated add/clear cycles; `clear()` removes meshes from the scene but materials/geometries are shared/reused (panel geometry shared, material cloned); removed panel objects become garbage once array cleared.

### 5.2 Visual quality

- **Strong points:** cohesive dark glass HUD with serif display headline, warm gold/blue accents, readable metric cards, clear inspector grouping, non-intrusive footer disclaimers, location pill, weather attribution link. Overall composition in `docs/audit/01-overview.png` looks intentional and presentable for a demo; responsive CSS stacks panels into a full-width inspector on 390×844 (`15-mobile.png`).
- **3D scene:** low-poly, clean but repetitive box buildings with instanced windows; sand-coloured flat ground with **no texture** (`textures/sand.png` unused); simple sphere trees, cylinder lamps, box cars; tower is a plain stacked cylinder/cone; mosque dome/minaret simple primitives; shadows visible and plausible at noon; fog hides the edges softly. Water is a flat blue rectangle.
- **Visual defects:** panels sink into roof and tilt toward north (B2/B3, `problem-panels-embedded-tilt.png`); panels visibly pierce mosque dome and water tanks (`problem-mosque-dome-panels.png`, `problem-water-tanks-panels.png`); tower intersects a road and appears small/isolated relative to the 187 m label (`problem-tower-scale-road.png`); top-down shows roads over water (`problem-topdown-geography.png`); night is medium blue-grey rather than dark (`06-night.png`); rain/dust/cloud modes look identical to clear (`weather-rain.png`, `weather-dust.png`, `weather-cloud.png` vs `weather-clear.png`).
- **UI/UX issues:** weather card stale in presets; click-drag accidentally adds panels; no panel legend inside inspector or canvas; colour-only shaded state; inspector annual estimate can confuse vs installed count; "Clear panels" destructive across buildings; mobile inspector obscures the scene (though it can be closed); no loading/error state for failed CDN scripts.
- **Landmarks:** each landmark is pickable and opens an inspector with "No modeled solar roof"; screenshots `10-landmark-cairo-tower.png`, `11-landmark-qasr-north-span.png`, `12-landmark-qasr-south-span.png`, `13-landmark-cairo-mosque.png`, `14-landmark-gezira-park.png`. Cairo Mosque is solar-enabled despite the dome/minaret bug; park/tower/bridges disabled.

### 5.3 Geography check (code vs reliable coordinates)

Sources used: Wikipedia coordinates retrieved during the audit for Cairo Tower (30.045833, 31.224444), Tahrir Square (30.044444, 31.235833), Zamalek (30.066667, 31.216667), Gezira (30.05, 31.216667); Qasr El Nil Bridge coordinates (30.043747, 31.229464) are as cited in `docs/data-sources.md:8` — the Wikipedia API page for that title returned no coordinate property during this audit, so that point is **repo-cited, not independently re-verified**. OSM/Overpass queries were attempted but failed with an API error/timeout; no OSM geometry was imported. Distances below are approximate spherical estimates from coordinates, not survey data.

| Item | Model | Real-world reference | Finding |
|---|---|---|---|
| Origin / axes | +X east, −Z north, 1 unit = 1 m in code; docs say ~25 m | Central Cairo | Contradictory scale; see B12. At 1 m/unit ground plane is 280×250 m, far smaller than central Cairo; at 25 m/unit buildings/tower are skyscraper-scale. |
| Cairo Tower position | (x 12, z 2) = 25 units **east** of river centre (x −13), south of north bridge span (z −38), north of south span (z 54) | 30.045833 N, 31.224444 E; on Gezira island, west of the Nile's east bank; ~232 m north and ~485 m west of Qasr El Nil's cited point | **Wrong side of river** and wrong offset relative to bridge; tower base overlaps road z = −4 by ~1.4 m. |
| Cairo Tower height | Geometry 49 units (stem 37 + crown 5 + tip 8); UI "187 m" | ~187 m (real tower) | At 1 unit = 1 m the model is 49 m (26% of 187 m); UI reports a number the geometry does not have. |
| Nile | Single straight strip width 27 at x −13 (x −26.5…0.5), banks at x −27.4 and 1.4 | Nile through central Cairo with Gezira island between Zamalek and east bank | Single strip collapses two river branches and island; Zamalek west of strip, Gezira/Downtown east of strip. |
| Qasr El Nil Bridge | Two 36-unit spans at z = −38 and z = 54, x −31…5, each crossing river; no road connections | One bridge connecting Tahrir Square (east bank) ↔ Gezira; around 30.0437, 31.2295 | Two disconnected decorative spans, not aligned with the road grid; no traffic crosses them (cars only drive vertical roads x = 20, 64, 102, `city.js:149`). |
| Roads vs Nile | Three horizontal roads (z = −75, −4, 76; x −95.5…139.5) painted straight across water; three vertical roads x = 20, 64, 102 | Roads should cross via bridges | Visually broken (asphalt over water) and no bridge decks; `problem-topdown-geography.png`. |
| Named places | "Zamalek Apartments", "Garden City…", "Downtown…", "Tahrir Commercial", "Cairo Solar Pilot", "Nile View Museum", "Garden City Police/Fire", "Zamalek Water Works", "Gezira Electricity Station" | No real building footprints fed in; README:23 says illustrative | All building positions/heights/names are invented/illustrative; do not present as actual Cairo buildings. "Tahrir Commercial" at x 120, z 22 is ~133 m east of river centre in model, not checked against Tahrir Square footprint. |
| Park | 25×25 lawn at (40, 99), south-east of river | Gezira Riverside Park? | Illustrative location; no real boundary or coordinates sourced. |
| `docs/data-sources.md` statements | Line 5: Cairo Tower placed on Gezira side of Nile and Qasr El Nil spans Tahrir/Downtown toward Gezira; line 10: 1 unit ≈ 25 m | Coordinates cited | Intent statement conflicts with actual geometry (tower east of river, spans connect nothing); scale claim conflicts with code and origin doc. |

**Verdict:** the scene is an attractive *concept model*, not a map or digital twin, despite the "CENTRAL CAIRO · DIGITAL TWIN DEMO" intro copy (`index.html:24`). That phrase should be removed or qualified until geography and scale are fixed.

## 6. Solar and data credibility

### 6.1 Formula and constant provenance

| Formula / constant | Location | Value / form | Provenance | Correctness assessment |
|---|---|---|---|---|
| Location | `sun.js:2`, `ui.js:19`, `data-sources.md:14` | 30.0444 N, 31.2357 E | Rounded Tahrir Square coordinates (Wikipedia 30.044444, 31.235833); `data-sources` cites Cairo Tower & bridge coords separately | Fine as "central Cairo" point. Note the model scene origin/tower is not at these coordinates. |
| Calendar day | `sun.js:6-7`, `ui.js:2-3` | Cumulative non-leap month starts + dayOfMonth | Simple calendar | Correct for 2026 (non-leap) and slider range 1–365; no leap-year support (documented non-leap slider). 21 Mar = 80, 21 Jun = 172, 21 Sep = 264, 21 Dec = 355 — correct. |
| Declination δ | `sun.js:8,20`, `ui.js:3` | `23.44° × sin(360°/365 × (day − 81))` | Simplified sine model (similar to Cooper's formula but with day 81 reference; origin task4 mentions Cooper `sin(360/365(284+day))` and 23.45°) | Standard-order approximation; differs from precise ephemeris by up to a few tenths of a degree; day 81 ≈ 22 Mar rather than 20/21 Mar equinox; no leap-year/nutation correction. Acceptable for a demo, **not bankable**. Not compared against NOAA/JPL ephemeris during this audit. |
| Hour angle H | `sun.js:9` | `(hour − 12) × 15°` | Standard solar geometry | Correct for **local apparent solar time**; UI labels "Local solar time". No equation of time, longitude/timezone or DST: real Cairo clock time differs (and EEST adds an hour in summer), acknowledged in origin task4 and partially in README/sun comment. |
| Altitude / azimuth | `sun.js:10-15` | `up = sinφ sinδ + cosφ cosδ cosH`; `east = −cosδ sinH`; `north = cosφ sinδ − sinφ cosδ cosH`; `alt = asin(up)`; `az = atan2(east, north) mod 2π` | Standard solar-energy textbook rotation; matches origin `task4-sun.md` | Correct; azimuth measured clockwise from north (east = 90°, south = 180°). At noon H = 0: east = 0, north = sin(δ−φ) negative for φ > δ → atan2(0, negative) = π = 180° south. Verified numerically for all four dates (az 180.000°). |
| Sun direction vector | `sun.js:40` | `x = sin(az) cos(alt)`, `y = sin(alt)`, `z = −cos(az) cos(alt)` | Origin task4 §3e; matches +X east, −Z north | Correct, unit length; verified June (0, 0.9934, +0.1150) pointing south-up. |
| Day length | `sun.js:17-25`, duplicated `ui.js:3` | `2 × acos(−tanφ tanδ) / 15°` with clamps 0–24 h | Standard geometric day length (sun centre at altitude 0°) | Mathematically consistent with altitude formula. Omits atmospheric refraction (~0.833°), solar disc radius and observer elevation, so shorter than published sunrise-to-sunset: app 11h58m / 13h56m / 11h59m / 10h04m vs sunrise-sunset.org 12h09m / 14h05m / 12h11m / 10h13m on 21 Mar/Jun/Sep/Dec (external check on 2026-12-22). Difference 9–12 min, expected in direction. UI does not label "geometric". |
| Sun lighting ramp | `sun.js:42` | `smoothstep(alt, −0.12 rad, 0.2 rad)` × 3.2 intensity; sun visible if alt > −0.08 rad | App design | Ramp starts around −6.9° (civil twilight) and reaches full at +11.5°; reasonable visual choice, not physical irradiance. Softstep transition means direct light > 0 slightly before sunrise; panel power uses `sunDir.y<=0` cutoff, so power cuts at horizon while lighting lingers a little — minor mismatch. |
| Night sky colour | `sun.js:46` | `setHSL(0.56, 0.36, 0.11 + daylight×0.37)`; fog copies background | App design | Observed night `#4b626c` (too bright); likely linear-vs-sRGB/ACES interaction plus ambient lights (B11). Presets never tint fog differently beyond distance. |
| Moon / stars / lamps | `sun.js:32-37,43-45` | Moon opposite sun; 360 random star points; 8 point lights intensity `darkness×1.8` | App design | Visual only; stars generated with `Math.random()` each load (non-deterministic visuals, harmless). Lamps emissive hex switches at darkness > 0.2. |
| Panel rating / area | `panels.js:2-4` | 0.4 kWp; 1.72×1.05 = 1.806 m²; efficiency 22.145% | Assumption (common modern module ballpark, not cited) | Internally consistent for panel efficiency; conflicts with 0.18 kWp/m² potential assumption (B5). |
| Panel tilt & normal | `panels.js:21,37` | Power normal `(0, cos18°, sin18°)` (south, 18° tilt); mesh rotation `−18°` (north) | App design | Power uses the intended south-facing tilt; mesh is wrong (B2). No user control of tilt/azimuth; row spacing ignores inter-row shading. |
| Cloud factor | `panels.js:37` | `(1 − cloud/100)` linear | App assumption | Simplistic: linear cloud reduction, ignores irradiance/cloud type; presets use 0/75/35/90%. No irradiance model at all (no DNI/GHI, no clear-sky model, no albedo). |
| Temperature model | `panels.js:37` | `Tmodule = Tair + 25 − min(0.12×wind, 8)`; factor `max(0.72, 1 − 0.004×(Tmodule − 25))` | App assumption | Uses air temperature field from live/preset weather; assumes a fixed +25 °C irradiance heating even at high cloud (e.g. cloud 75% still +25 °C); linear coefficient −0.4 %/°C is typical ballpark; cap at 72%. Not validated. |
| Soiling | `ui.js:6,17,18`; `panels.js:37` | Start 2.5%; +0.018%/day (× days) capped 22%; rain −7% floor 1.5% once per day | App assumption, cites NREL soiling study only as background | Rain cleaning immediate (verified 2.5% → 1.5%); accumulation not run across a year; no dust-mode extra soiling beyond cloud factor (dust preset gives no soiling penalty — only cloud 35% and temp 32). |
| Shade model | `panels.js:37` | Per panel, ray from panel centre +0.35 m toward sun; blocked if `sunDir.y <= 0` or any recursive hit in `city.obstacles` | App design | Works for modeled boxes/tower/trees; misses roofs (0.455 m slab), dome/minaret/units (B4), panels shading each other, and soft/partial shade (ray is binary). |
| Annual energy baseline | `ui.js:14` | `usable = round(footprint × 0.62)`; `kWp = usable × 0.18`; `yield = 1500 kWh/kWp/yr` | Explicit demo assumption (README:14,17; `data-sources.md:29`); PVGIS recommended future step | Not from PVGIS or measured data. 1,500 kWh/kWp/yr is plausible-order for Cairo but unvalidated; ignores tilt/orientation/shading/inverter/wiring/availability/degradation. Annual always from potential kWp, not installed panels. |
| Finance | `ui.js:11,14` | Annual kWh × user EGP/kWh; simple payback = cost / annual value | User inputs; `data-sources.md` cites EGYPTERA tariff page | Arithmetic verified (54,270 × 2 = 108,540 EGP/yr; 1,000,000 / 108,540 = 9.2 yr). Excludes maintenance, degradation, financing, tariff tiers, export/self-consumption, taxes — disclosed in UI/README. Empty/zero handling works. |
| Obstacle dimensions | `city.js` | Building bodies only; tower group; trees | Illustrative | Not real footprints; tower body/road overlap; no roof details in obstacles. |

### 6.2 External solar checks (Cairo, 2026 dates)

| Date | App noon altitude | App noon azimuth | App day length | sunrise-sunset.org day length | Notes |
|---|---:|---:|---|---|---|
| 21 Mar | 59.552° | 180.000° | 11h 58m | 43,760 s = 12h 09m | App sunrise ~06:01, sunset ~17:59 solar time; sunrise az 90.5°, sunset az 269.6° |
| 21 Jun | 83.395° | 180.000° | 13h 56m | 50,699 s = 14h 05m | Sunrise ~05:02 az 62.7°, sunset ~18:58 az 297.4° |
| 21 Sep | 59.754° | 180.000° | 11h 59m | 43,843 s = 12h 11m | Sunrise ~06:01 az 90.2°, sunset ~18:00 az 269.8° |
| 21 Dec | 36.516° | 180.000° | 10h 04m | 36,763 s = 10h 13m | Sunrise ~06:58 az 117.4°, sunset ~17:02 az 242.7° |

Noon altitude check: 90° − 30.0444° + δ → Mar/Sep ≈ 59.96°/59.75° (app 59.55°/59.75° depending on declination approximation), Jun ≈ 83.39°, Dec ≈ 36.52° — all consistent. Origin `tests/sun.test.html` (fetched from `origin/main`, run against current `js/sun.js`) — all 8 checks PASS (June alt ~83.4, Dec ~36.5, noon az 180, morning east, afternoon west, 10:00 = 14:00 altitude, June 06:00 up, Dec 06:00 below).

### 6.3 Hand-worked example: Cairo Solar Pilot, 21 Jun 12:00, clear sky, soiling 2.5%

Building: `w = 18 m`, `d = 18 m`, `h = 22 m` (`city.js:11`).
- Footprint = 324 m². Usable = round(324 × 0.62) = round(200.88) = **201 m²**.
- Potential = 201 × 0.18 = 36.18 → **36.2 kWp**; annual = 36.18 × 1,500 = **54,270 kWh/yr**.
- Installed layout: 96 panels → 96 × 0.4 = **38.4 kWp**; panel area 96 × 1.806 = 173.4 m².

Solar position:
- Day = 151 + 21 = 172. δ = 23.44° × sin((2π/365)(172 − 81)) = 23.44° × sin(89.753°) ≈ 23.44°.
- Noon altitude = 90° − 30.0444° + 23.44° = **83.396°** (app: 83.3954°).
- Sun unit vector = (0, sin83.395° = 0.993364, +cos83.395° = 0.115017).

Power (clear preset: cloud 0, wind 2, air temp 27 °C; soiling 0.025):
- Power normal n = (0, cos18° = 0.951057, sin18° = 0.309017).
- Incidence = 0.951057×0.993364 + 0.309017×0.115017 = 0.980287.
- Module temp = 27 + 25 − min(2×0.12, 8) = **51.76 °C**.
- Temperature factor = max(0.72, 1 − 0.004×(51.76 − 25)) = 1 − 0.10704 = **0.89296**.
- Per panel = 0.4 × 0.980287 × (1 − 0) × (1 − 0.025) × 0.89296 = **0.341389 kW**.
- Total = 0.341389 × 96 = **32.77337 kW**; app returned **32.773372 kW** (identical to rounding).
- Visual mesh normal dot sun = 0.951057×0.993364 − 0.309017×0.115017 = **0.909203** (would give 30.394 kW).

Weather presets at same time/soiling (all matched hand formula and app):
- Clear: 32.773 kW; Cloudy (cloud 75, wind 9, 23 °C): 8.371 kW; Dusty wind (cloud 35, wind 42, 32 °C): 21.284 kW; Rain shower (cloud 90, wind 18, 20 °C, soiling drops to 1.5%): 3.443 kW; Live (8.8 °C, cloud 9, wind 1.1): 32.241 kW.

Finance: tariff 2 EGP/kWh → 54,270 × 2 = **108,540 EGP/yr**; installed cost 1,000,000 EGP → **9.2 years** simple payback.

### 6.4 Data classification (what is real, sourced, assumed, invented)

| Category | Items |
|---|---|
| **Live data** (fetched at runtime, changes each load) | Open-Meteo current `temperature_2m`, `cloud_cover`, `wind_speed_10m`, `precipitation` at 30.0444, 31.2357 (observed 8.8 °C / 9 % / 1.1 km/h / 0 mm on 22 Dec 2026). Applied regardless of simulated date (B9). Failure fallback text exists but not tested. |
| **Sourced values** (real references, some used, some only cited) | Coordinates 30.0444/31.2357 (Tahrir Square); sun formulae (standard solar geometry, documented in origin task4); Cairo Tower & Qasr El Nil coords and Egypt tariff/PVGIS/NREL links in `docs/data-sources.md`. **Not used in computation:** PVGIS, NREL soiling rates, EGYPTERA tariffs (user enters tariff), Open-Meteo historical/radiation (only current fields fetched). |
| **Explicit assumptions** (documented as demo choices) | 62% usable roof factor; 0.18 kWp/m² potential density; 1,500 kWh/kWp/yr annual baseline; 400 W panel / 1.806 m²; 18° south tilt; temperature model (+25 °C, wind cooling 0.12/km/h capped 8, −0.4%/°C, floor 0.72); linear cloud factor; soiling 2.5% start, +0.018%/day cap 22%, rain −7% floor 1.5%; weather preset values (cloud 0/75/35/90, wind 2/9/42/18, temp 27/23/32/20, rain 3); simple payback with no losses/degradation; terrain flat, no horizon. |
| **Invented / illustrative / made-up** | All 19 building footprints, heights, positions and most names ("Cairo Solar Pilot", "Nile View Museum", "Tahrir Commercial", water/electricity stations, police/fire stations, etc.); road grid, river strip, park size/location, tree/lamps/car placement; model tower 49 units but labelled elevation "187 m"; bridge spans and river layout; scene scale conflict (1 m vs 25 m per unit); "Digital Twin" marketing claim; "187 m" elevation from real-world knowledge but not matched by geometry; dependency on hero/random stars for visuals. |

### 6.5 Credibility verdict

The solar-position geometry and the instantaneous output arithmetic are **reproducible and internally consistent** (hand calc matches; seasonal values plausible; origin checks pass). Credibility is undermined by: wrong visible tilt vs power normal; embedded panels; unmodelled roof obstacles; installed > potential; annual baseline unvalidated against PVGIS/measurements; live current weather applied to arbitrary simulation dates; temperature model assuming full-sun heating under cloud; no inter-panel or roof-slab shading; scale/geography contradictions; and docs making false claims (live weather "no effect", rooftop-obstacle rejection, 25 m/unit). Treat every kWh/EGP number as an **illustrative scenario**, not a prediction.

## 7. README, tests and docs gaps

### 7.1 README (`README.md`, 41 lines)

Good: clear purpose, run instructions, time convention (solar time), assumptions explicitly labelled as demo assumptions, finance caveats, PVGIS next-step recommendation, file map.

Inaccurate / missing:
- Line 12: "modeled building/roof-equipment shade" — roof equipment (dome, minaret, water/power units) is not in `obstacles` and is not shaded; verified panels overlap these objects (B4).
- Line 13: "Rooftop layout bounded by the roof edge and rejected where it intersects modeled rooftop obstacles" — only generic `city.obstacles` (bodies/tower/trees) are tested; rooftop obstacles are not; layout exceeds potential (B5).
- Line 7: says live estimate uses current Open-Meteo conditions, but does not state those current conditions are applied to any simulated date (B9) — misleading.
- Does not mention internet requirement for Three.js CDN and Google Fonts, or licensing of fonts/Open-Meteo free-tier commercial restriction (only `data-sources.md` mentions Open-Meteo terms; no LICENSE file for project code).
- Does not mention missing tests, or that the working tree diverges from origin and lost `tests/sun.test.html`, `docs/project-description.*`, `docs/task4-sun.md`, old screenshots.
- Does not document the "Clear panels" global behaviour, duplicate clicks, or drag-click issue.
- Says "No extra package installation is required" — true for runtime, but there are no dev/test instructions at all (no `package.json`, no Playwright script, no test command).
- `textures/sand.png` provenance/licence from origin README is absent here, and the file is unused.

### 7.2 Tests and tooling

- **Working tree has zero tests, no `package.json`/lockfile, no CI/lint config.** `tests/` directory does not exist in working tree despite `origin/main` containing `tests/sun.test.html` (which verifies 8 solar-position facts; fetched and run against current `js/sun.js` → 8/8 PASS).
- No tests for panels, shade, obstacles, layout bounds/potential, clear semantics, duplicate clicks, drag clicks, weather/card sync, finance arithmetic, date parsing, UI states, responsive layout. Bugs B1–B9 would all have been caught by small tests.
- No automated UI/e2e harness; audit used external Playwright scripts kept outside the repo (`C:\Users\Eyad\AppData\Local\Temp\opencode\sp-*.cjs`), which are not part of the project.
- No performance test or FPS budget; no accessibility audit tooling.

### 7.3 Other docs and repo hygiene

- **`docs/brief.md` is missing** everywhere (§0), so the project cannot be measured against the original brief.
- **Origin docs are stale relative to working tree:** `origin/main:docs/project-description.tex` describes the old design (4×4 grid of 16 sand buildings, 6–30 m, cylindrical water tanks, cone trees, sand texture ground, 5×8 roof slots, green/red panel colours, energy collected today in kWh, Lambert/Phong materials). `origin/main:docs/task4-sun.md` describes an older `sun.js` (light colour mixing orange→white, `sunLight.position = direction * 100`, shadow box ±85, `daylight = clamp(altitude/10°,0,1)`, sky colour by dusk transitions) — none of that matches current `js/sun.js` (intensity 3.2×smoothstep, distance 180, shadow box ±115, `setHSL` background, no colour lerp). The old `docs/task4-sun.md` says `tests/sun.test.html` should pass; it does pass against current formula, but the rest of the study notes would mislead a presenter.
- **`docs/data-sources.md` contradictions:** line 10 says local unit ≈ 25 m (vs code/README/origin 1 m); line 14 says Open-Meteo "has no effect on the solar calculation" (false — live cloud/wind/temp flow into power; verified live 32.241 vs clear 32.773); line 10 says not a map while intro copy says "Digital Twin"; line 5 claims tower on Gezira side & bridges spanning Tahrir–Gezira, not matched by geometry.
- **No root `LICENSE`** for the project code; no licence/provenance note for `textures/sand.png` in working tree; third-party licences are not bundled (Three.js MIT, fonts OFL 1.1, Open-Meteo terms) — attribution link exists for Open-Meteo only.
- **Git state:** 9 uncommitted modified files on `main`; local branch 2 ahead / 8 behind `origin/main`; origin has docs/tests/screenshots not in working tree; working tree is effectively a separate redesign with no merge performed. `.github/modernize/.runtime/agent-hooks/*` are ignored local VS Code telemetry hooks, not project files.
- **No screenshots in working tree** (empty `screenshots/.gitkeep`); audit screenshots are in `docs/audit/`, not wired into README.
- No changelog/versioning, no deployment config, no `.gitignore` at root (ignored `.github` via nested ignore), no license headers, no API caching/rate-limit note beyond `data-sources.md`.

---

## 8. Investor readiness

**Verdict: not investor-ready; good demo-level prototype.** The UI is polished enough to show, and the core concept (rooftop solar explorer with sun/shade and finance) is understandable in a minute. But the product cannot yet be sold or used for real decisions.

| Dimension | State | Evidence / why |
|---|---|---|
| Visual demo / first impression | **Good** | Cohesive glass UI, clean 3D scene, 120 FPS on test GPU, interactive date/sun/weather/finance (`01-overview.png`). |
| Model correctness | **Weak** | Panels tilt/model mismatch (B2), embedded panels (B3), unmodelled roof obstacles (B4), installed > potential (B5), global clear (B1), accidental click placement (B7), stale weather card (B8), live weather on wrong date (B9). |
| Data credibility | **Weak** | Only live weather is real; geometry, buildings, yields are illustrative assumptions; no PVGIS/measured validation; docs contain false claims. |
| Geography / digital twin claim | **Weak** | Tower on wrong side of river, 49-unit tower labelled 187 m, roads over water, disconnected bridges, scale contradiction. Must drop "Digital Twin" claim. |
| Engineering maturity | **Weak** | No tests, no CI, no lockfile/package config, minified hand-written sources, origin docs/tests missing from working tree, 9 uncommitted changes diverged from origin. |
| Legal / commercial readiness | **Weak** | Open-Meteo free API is non-commercial only (needs paid plan/backend for a commercial product); no project LICENSE; font/Three.js CDN reliance; third-party attribution minimal; no privacy/terms pages (no accounts/analytics found). |
| Scalability / robustness | **Unproven** | Only tested on RTX 3050 headless; panel meshes and per-frame raycasts scale linearly; CDN failure kills the app; offline/fallback path untested exit; no backend. |
| Business case / validation | **Missing** | No customer discovery, tariff model beyond user-entered flat rate, no maintenance/degradation/export/self-consumption, no pilot measurements, no cost estimate beyond user input. |

What is genuinely valuable today: the interaction concept, the clean UI shell, the correct core solar-position math, and the honest "illustrative" disclaimers. Before an investor/pilot conversation, fix the five problems in §1.2, add tests and a PVGIS-backed annual yield, replace or clearly label invented Cairo geometry, and resolve licensing/commercial API terms.

## 9. New feature ideas (ranked by value/effort)

Rank 1 is the highest leverage. "Fix" items are prerequisites rather than novel features.

| Rank | Idea | Value | Effort | Why / notes |
|---:|---|---|---|---|
| 0 | **Fix the bugs in §4** (clear-all, tilt normal, panel height, roof obstacles, potential/layout, duplicate/drag clicks, weather card/date, night darkness) | Critical | Low–Medium | Without this, every other feature displays wrong numbers or breaks user trust. |
| 1 | **PVGIS-backed hourly yield via cached server endpoint** | High | Medium | Replaces 1,500 kWh/kWp/yr assumption with location/tilt/aspect-specific radiation & losses (README already recommends this). Keep demo baseline visible for comparison; cache server-side to avoid rate limits; verify against PVGIS web output for one roof. |
| 2 | **Real, licensed footprints/heights & rooftop obstacles** | High | Medium–High | Import OSM/authoritative building polygons + roof equipment; show source/licence per footprint; keep an "illustrative" mode for the demo district. Directly fixes the geography/digital-twin credibility gap. |
| 3 | **Installed-based annual yield, cumulative energy & payback with degradation/maintenance/self-consumption** | High | Medium | Make annual/finance reflect panels actually added (B5/B14), add daily/monthly kWh chart, tariff tiers (EGYPTERA) / export rules, simple sensitivity (tariff, cost, degradation). |
| 4 | **Roof suitability report / export (PDF or printable summary)** | High | Low–Medium | Turns the demo into something a customer/installer can use: address, area, usable area, obstacles, estimated kWp, annual kWh range, assumptions, payback, next-step checklist. |
| 5 | **Shading timeline/heatmap & layout optimizer** | Medium–High | Medium | Show monthly/yearly shade hours per roof/panel, inter-row spacing check, auto-layout maximizing kWh, tilt/azimuth control; reuse existing raycast logic. |
| 6 | **Weather synced to simulated date + visual effects** | Medium | Low–Medium | Fetch forecast/archive matching selected date, or restrict live weather to "today"; add rain streaks/dust tint/cloud light dimming; update card per mode. |
| 7 | **Multi-building portfolio comparison dashboard** | Medium | Medium | Rank roofs by usable area, kWp, annual kWh, payback; useful for campuses/municipalities/investors. |
| 8 | **Touch/mobile + accessibility pass** | Medium | Low–Medium | Pointer events, larger hit targets, keyboard-accessible building list, non-colour shade indicator, reduced motion, aria labels; mobile inspector bottom sheet. |
| 9 | **Guided story/tour mode** | Low–Medium | Low | Step through: "Cairo sun path → shadow on roof → add panels → weather → finance", useful for demos/investors; concrete Cairo facts with sources. |
| 10 | **Offline/PWA bundle & local assets** | Low–Medium | Low | Vendor Three.js and fonts, optional service worker; removes CDN failure risk and font/network latency. |

## 10. Roadmap (small stages, files, verification)

Ordered so each stage is small, independently testable, and fixes risk before adding scope. Each stage is sized for roughly one working session.

### Stage 0 — Repo baseline and decide origin merge (no functional change)
- **Files:** git state; `tests/sun.test.html` (restore from `origin/main`); `README.md`, `docs/data-sources.md`; add root `LICENSE` or explicit proprietary notice; commit current working tree or branch it.
- **Do:** commit/preserve the 9 modified files so work is recoverable; decide whether to merge origin docs/tests; restore `tests/sun.test.html`; put `docs/audit/` screenshots in a sensible place (keep audit report).
- **Verify:** `git status` clean; `python server.py` → `http://localhost:8000/tests/sun.test.html` shows `ALL PASS` (8/8); README file map matches tree.

### Stage 1 — Fix panel correctness and destructive interactions
- **Files:** `js/panels.js`, `js/city.js` (roof top constant if needed), new `tests/panels.test.html` or Node test helper.
- **Do:** B1 clear only selected building; B2 align mesh rotation and power normal (shared tilt constant, +18° south); B3 raise panel centre above roof top so lowest corner clears slab; B6 reject duplicate click within footprint; B7 ignore clicks after pointer movement >5px (pointerdown/up); refresh stats/total correctly.
- **Verify:** Playwright/manual: two buildings with layouts → clear one leaves the other; same-point 3 clicks = 1 panel; 3/8/20px drag = no panel; panel bbox minY ≥ roof top; mesh normal dot sun = power incidence; numbers unchanged for clear 21 Jun pilot 32.773 kW.

### Stage 2 — Roof obstacles, layout vs potential, annual consistency
- **Files:** `js/city.js` (push dome, minaret, roof units into obstacles), `js/panels.js` (layout generation/caps, power density), `js/ui.js` (annual/finance basis), tests.
- **Do:** B4 obstacle rejection + shade for roof objects; B5 unify kWp/m² convention, cap layout to potential/usable area, decide whether annual uses installed kWp or label potential clearly (B14); add test for every building: layout kWp ≤ potential, zero panel intersections with roof details.
- **Verify:** automated loop over all roof buildings: overlap counts 0; Pilot ≤36.2 kWp, Mosque ≤32.2 kWp; inspector shows consistent installed/potential/annual; hand-calc test still matches after density choice.

### Stage 3 — Weather honesty and night lighting
- **Files:** `js/ui.js`, `js/main.js`, `js/sun.js`, `docs/data-sources.md`.
- **Do:** B8 update weather card in every mode; B9 do not apply current weather to other dates (restrict live to today or fetch matching date; update docs false claim); B10 either add simple rain/dust visuals or relabel modes; B11 darken night background/ambient while keeping lamps readable; B15 import shared `daylightHours`.
- **Verify:** switch all five weather modes → card text/temperature/wind matches label and documented scenario; date 21 Jun with live mode no longer shows 8.8 °C; night screenshot background is dark (measure returned background hex < e.g. #1a2530); rain/dust screenshots visibly differ (or labels honest).

### Stage 4 — Geography and scale truth
- **Files:** `js/city.js`, `js/ui.js`, `docs/data-sources.md`, `README.md`, `index.html` (drop "Digital Twin" or qualify).
- **Do:** B12/B13 pick one scale (recommend 1 unit = 1 m), make tower geometry match label (or label actual model height), reposition tower on Gezira west of river and off the road, align Qasr El Nil as a single road-connected crossing (Tahrir ↔ Gezira), route horizontal roads only across bridge decks (no asphalt on water), remove 25 m/unit claim; document illustrative footprints.
- **Verify:** top-down screenshot shows river with no road-over-water except on bridges, tower west of Qasr El Nil, tower bbox matches UI; script asserts tower bbox does not intersect road mesh and bridge endpoints touch road network.

### Stage 5 — Tests, CI and documentation cleanup
- **Files:** `tests/*.test.html` (or Playwright/Node script + `package.json` only if needed), `.github/workflows/ci.yml`, `README.md`, `docs/data-sources.md`, `LICENSE`.
- **Do:** tests for sun position/day length (restored origin test), panel power hand case, clear semantics, duplicate/drag click, obstacles/layout/potential, finance arithmetic, weather mode/card sync, date parsing; fix README false claims (shade/layout/live weather) and `data-sources` contradictions; document test command, external CDN/font licences, Google Fonts/OFL, Three.js MIT, Open-Meteo non-commercial limits; add `textures/sand.png` usage or remove file and provenance note; refresh/remove stale origin docs (`task4-sun.md`, `project-description.tex`) or mark historical.
- **Verify:** CI/test command passes locally and in Actions; README claims grepped and matched to code/tests; no false statements about obstacles/live weather/25 m.

### Stage 6 — Performance, input robustness, accessibility, mobile
- **Files:** `js/panels.js`, `js/main.js`, `css/style.css`, `index.html`.
- **Do:** batch/instance panel rendering or merge geometry to cut draw calls from ~3.4k at 1.6k panels; batch/throttle shade raycasts if needed; pointer events and touch handling; keyboard/list access to buildings; non-colour legend for shaded panels; mobile bottom-sheet inspector; optional local vendoring of Three.js/fonts.
- **Verify:** measure FPS/draw calls baseline vs filled (record before/after); click-drag/touch tests; keyboard-only selection works; mobile 390×844 screenshot usable; no console errors.

### Stage 7 — Investor/pilot data upgrade (only after Stages 0–5)
- **Files:** `server.py` or small backend; `js/ui.js` API client; `docs/`.
- **Do:** PVGIS hourly series via server-side cached fetch (or precomputed JSON), compare with demo baseline; real licensed footprint import path; printable roof report; historical weather for simulated dates; terms/attribution/licence review before commercial use.
- **Verify:** PVGIS values reproducible for a test roof (lat/lon/tilt/azimuth) and cited in UI; server cache/error handling tests; report export contains assumptions & sources; licence check documented.

## 11. How to explain the project

### 11.1 One-minute pitch (honest version)
"SunPath is an interactive Three.js planner that shows how Cairo's sun moves over a simplified central-Cairo neighbourhood and how that affects rooftop solar. You can scrub the date and solar time, watch shadows change, click any roof to inspect it, place panels or auto-fill a layout, switch weather scenarios, and enter your electricity price and installation cost to see gross savings and simple payback. The solar-position math and instantaneous power calculation are real formulas; the city geometry, usable-area factor, yield baseline and weather presets are illustrative demo assumptions, and the app is not yet a substitute for a site survey or PVGIS-based analysis."

### 11.2 Demo script (3–4 minutes)
1. Open `http://localhost:8000` (Overview). Point out location pill, solar conditions panel, live weather card and Open-Meteo attribution. Note "illustrative planning model" footer.
2. Set date 21 Jun, 12:00, clear sky, click **Cairo Solar Pilot** → inspector: 201 m² usable, 36.2 kWp potential, 54,270 kWh/yr scenario.
3. Click **Add roof layout** → 96 panels, 38.4 kWp installed, current output ~32.77 kW (85% of STC). Be ready to explain the potential-vs-installed mismatch if asked (known bug B5).
4. Scrub hour from 12:00 to 18:00 / set 21 Dec 12:00 → shadows lengthen, output changes; shaded panels turn red. Point at sun altitude/day-length readout (note: solar time, geometric day length).
5. Switch weather scenarios → power changes (clear 32.77 → cloud 8.37 → dust 21.28 → rain 3.44 kW at June noon; rain cleans soiling 2.5 → 1.5%). Mention card-staleness/date caveats only if asked; don't present presets as forecasts.
6. Set 00:00 → night; show stars/moon and street lamps; click **Play** and speed slider to animate days; click **Cairo Tower**, bridges, park to show non-roof inspector states.
7. Enter tariff 2 EGP/kWh and cost 1,000,000 EGP → 108,540 EGP/yr, 9.2 years simple payback; explain exclusions (maintenance, degradation, export rules).
8. Close with limitations + next step: fix panel/layout/weather bugs, validate yield with PVGIS, replace illustrative Cairo geometry with licensed data.

### 11.3 Key code walkthrough for the presenter
- **Solar math — `js/sun.js:5-25`:** `sunPosition(month, hour, latitude, dayOfMonth)` computes day-of-year, declination `23.44°·sin(360°/365·(day−81))`, hour angle `(hour−12)·15°`, then altitude/azimuth via rotation equations; `daylightHours` uses `acos(−tanφ·tanδ)`. `createSun(...).update` (`sun.js:39-46`) maps altitude/azimuth to a unit direction vector and drives lights, sun/moon spheres, stars, lamps, background/fog. **Mention:** solar time only, no equation of time/refraction, sun at 180° noon.
- **City — `js/city.js`:** `BUILDINGS` array (`city.js:5-25`) defines 19 illustrative boxes; `buildRiver` (`50-66`) river plane, banks, two bridge spans, lion markers; `buildRoadNetwork` (`68-80`) three N–S and three E–W roads; `buildBuildings` (`82-109`) bodies, instanced windows, roof slabs, mosque dome/minaret, water/power units; `buildTower` (`118-125`) 49-unit stacked cylinder/cone; `buildPark`/`buildTrees`/`buildLamps`/`buildTraffic` add park, instanced trees, 8 lamps, 9 cars. Only bodies/tower/trees are in `obstacles`.
- **Panels — `js/panels.js`:** constants 0.4 kWp, panel 1.72×1.05 m; `addPanel` (bounds, obstacle box, mesh creation, click handler); `addLayout` (grid slots, skips existing within 0.6 m); `clear`; `update` (per panel shade ray from origin, normal/incidence, module temperature, cloud/soiling, temperature factor, power, material switch, stats refresh). **Be ready to explain:** panel mesh tilt sign bug, roof height formula, obstacles list.
- **UI — `js/ui.js`:** `dateParts` (non-leap day ↔ month/day), duplicate `daylightHours`, `initUI` state (day, hour, playing, daysPerSecond, weatherMode, weather, soiling), slider/button handlers, `select` builds inspector values (`usable`, potential `usable×0.18`, annual `×1500`), `updateSavings`, `weatherFactor` (presets vs live), `tick` (clock/soiling), `setSolar` (status, rain cleaning), Open-Meteo fetch. **Mention:** live weather currently applies to any date and card doesn't update for presets.
- **Loop — `js/main.js:12`:** every frame: tick UI clock → get date/weather → `sun.update` → fog tweak → `panels.update` → UI solar readout → traffic → controls → render. Camera fly-to (`main.js:10-11`) animates position/target over 900 ms.
- **Server — `server.py`:** stdlib `ThreadingHTTPServer` on port 8000, custom handler disables caching; static files only, no APIs/secrets.

### 11.4 Likely questions and safe answers
- *"Is this a real digital twin of Cairo?"* — No. The scene is an illustrative low-detail concept model; tower/river/bridge placement and scale have known inaccuracies (and the "Digital Twin" label is being removed/qualified).
- *"Where does the weather come from?"* — Live current conditions from Open-Meteo (CC BY 4.0, free non-commercial API) plus synthetic presets. It is not a forecast for the selected simulation date; that is a known limitation being fixed.
- *"How accurate is the yield?"* — Instantaneous power formula matches hand calculations for given assumptions (400 W panel, 18° tilt, linear cloud, simple temperature/soiling). Annual 1,500 kWh/kWp/yr and 62% usable factor are placeholders, not PVGIS or measured; PVGIS integration is the next validation step.
- *"Why does adding panels show more kWp than 'potential'?"* — Known inconsistency between 0.18 kWp/m² potential and 0.400 kW / 1.806 m² panel density; being fixed in Stage 2.
- *"Why do panels look sunken/tilted the wrong way?"* — Known visual/model bug (panel Y offset and rotation sign); power formula uses the intended south-facing normal. Fixed in Stage 1.
- *"Does shading work?"* — Yes, per-panel raycast against modeled building bodies, tower and trees, with red/blue state and zero output when shaded/night. It does not yet account for dome/minaret/roof units, roof slabs, or panel-to-panel shading.
- *"Why is the tower 187 m in the UI but looks small?"* — The geometry is 49 units tall, not 187; scale representation is a known bug.
- *"Can we use this commercially?"* — Not as-is: Open-Meteo free tier is non-commercial, no project LICENSE, no backend/caching, CDN dependencies, illustrative data. Needs licensing/paid API/validation before commercial use.
- *"How do I run it / where are tests?"* — `python server.py`, open `http://localhost:8000`. Working tree currently has no tests; origin has `tests/sun.test.html` (8 checks passing against current `sun.js`) and Stage 0/5 restores/adds tests.

---

### Audit method / limitations
- Read all working-tree source, docs, `server.py`; fetched origin docs/tests via git; ran the app in Brave headless via Playwright at 1440×900 (and one 390×844 screenshot) using an in-page instrumentation shim that only exposed existing module objects (`window.__app`) without modifying repo code; console/page errors captured.
- Measured FPS, draw calls, JS heap, DOMContentLoaded, console; stress-tested 1,614 panels; clicked every control and every pickable entity; verified weather power modes and finance; ran origin sun tests against current `sun.js`; hand-calculated the solar pilot case.
- External checks: Open-Meteo API response, Open-Meteo terms page, sunrise-sunset.org day lengths, Wikipedia coordinates for Cairo Tower/Tahrir/Zamalek/Gezira, Google Fonts OFL licence files for DM Mono/Manrope/Playfair Display. OSM/Overpass and Wikipedia coordinates for Qasr El Nil did not return data; that coordinate is repo-cited only. No on-device mobile/low-end GPU, real screen reader, or offline CDN failure test was run.
- No repository code, assets or git commits were changed; only `docs/audit-report.md` and `docs/audit/*.png` were created. Temporary Playwright scripts live outside the repo in `C:\Users\Eyad\AppData\Local\Temp\opencode\`.

**Skipped / unverified:** real OSM footprint comparison, PVGIS yield comparison, ephemeris-grade sun accuracy, offline/CDN-failure path, long-run soiling/day rollover, low-end/mobile performance, screen-reader audit, and origin branch merge decision. **Risk to know:** fixing only the visuals without Stage 1–2's model fixes would leave the numbers wrong; do not show the yield or geography to investors as accurate before Stages 1–5.
