# Performance and quality measurements

Measured on 2026-12-22 before and after the Phase 8 optimisations. Raw captures: `docs/audit/phase8-perf-before.json` and `docs/audit/phase8-perf-after.json`.

## Phase 12: instancing, dense illustrative infill, ground, club and life (before / after)

Goal: keep every building clickable while cutting draw calls, and stay at or above 90 FPS on High in overview, street and night views on the RTX 3050 laptop. Measured on 2026-12-23 with the same machine, viewport (1440×900, DPR1), Brave headless flags and paused clear-noon/night method as below. Raw captures: `docs/audit/buildings-perf-phase12-before.json` (Phase 11 state: 652 buildings, 2,335 calls in overview), `buildings-perf-phase12-instanced.json`, `buildings-perf-phase12-ground.json`, `buildings-perf-phase12-club.json` and `buildings-perf-phase12-final.json` (final 860-building state). Same-camera before/after captures: `docs/audit/buildings-phase12-before-*.png` and `buildings-phase12-{instanced,ground,club}-*.png` (overview, downtown, Zamalek, Dokki, Garden City); final UI captures: `docs/audit/phase12-final-*.png`.

| Stage (overview high, day) | Draw calls | Triangles | Geometries / meshes | Instanced | Materials | JS heap | FPS |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Phase 11 before (652 buildings) | 2,335 | 173,662 | 1,351 / 2,355 | 35 | 124 | 106.6 MB | 91.9 |
| Building visuals instanced (652) | 937 | 173,662 | 47 / 957 | 64 | 124 | 95.6 MB | 120.3 |
| + ground textures/extras (652) | 939 | 178,186 | 49 / 959 | 64 | 126 | 100.6 MB | 120.4 |
| + 860 buildings + club + details | 970 | 190,180 | 81 / 994 | 75 | 151 | 142.8 MB | 120.1 |
| Final: + 180 people + 5 boats (860) | 802 | 303,884 | 208 / 822 | 78 | 161 | 125.1 MB | 120.4 |

Final Phase 12 states (High, 1440×900, DPR1, paused, 2.6 s rAF windows; `buildings-perf-phase12-final.json`):

| State | Draw calls | Triangles | FPS | Frame median / p95 | Camera distance |
| --- | ---: | ---: | ---: | ---: | ---: |
| Overview, day (High) | 802 | 303,884 | 120.4 | 8.3 / 8.5 ms | 2,942 |
| Street view preset, day (High) | 457 | 2,283,825 | 120.4 | 8.3 / 8.5 ms | 55 |
| Downtown close-up, day (High) | 689 | 2,292,814 | 120.2 | 8.3 / 8.5 ms | 695 |
| Overview, night 20:00 (High) | 808 | 526,388 | 120.2 | 8.3 / 8.5 ms | 2,942 |
| Street view preset, night (High) | 454 | 2,505,821 | 120.2 | 8.3 / 8.5 ms | 55 |
| Downtown close-up, night (High) | 677 | 2,514,158 | 120.2 | 8.3 / 8.5 ms | 695 |
| Downtown close-up, day (Low) | 162 | 153,694 | 120.7 | 8.3 / 8.5 ms | 695 |
| Restored High | 689 | 2,292,554 | 120.3 | 8.3 / 8.5 ms | 695 |

- **Target met on this machine:** measured FPS is above 120 (the headless ~120 Hz rAF cap) in overview, street, close-up and night views on High, and Low quality stays above 120; the ≥90 FPS target is met in every required view on the RTX 3050. Because the headless cadence caps near 120, this shows no measured lag on this machine, not headroom on weaker GPUs. `pageErrors` is empty; the only console error is the expected upstream PVGIS 502.
- **What instancing changed (652-building step):** building visual bodies, roofs and detail props were moved to `InstancedMesh` batches while lightweight logical body/roof/detail meshes stay in `city.obstacles`/`city.pickables` (not added to the scene) so click/pick, roof slot grids, shading and the bridge-night code keep working unchanged. Overview draw calls fell **2,335 → 937 (−60%)** and meshes **2,355 → 957**, geometries **1,351 → 47**, with identical triangles and FPS at the cap. Scene traversal counts 822 meshes in the final state because the logical pick/obstacle meshes remain in memory; only instanced visuals are drawn.
- **Cost of the Phase 12 content:** adding 208 net effective buildings (860 vs 652), the club, ground meshes, extra details, 180 instanced people (3 batches) and 5 boats (82 night-light meshes, 93 total `city.nightLights`) raises overview triangles to 303,884 and close/street triangles to ~2.3–2.5M because the facade/window batches cover more buildings and denser detail is visible up close. Road/facade costs dominate street close-ups. `city.facadeMeshes` (25 batches incl. 6 lit overlays), lamps (4 instanced meshes), traffic signals and clouds remain shared; there is no per-building material or geometry in the rendered scene.
- **Memory and load:** JS heap rose from ~106.6 MB (Phase 11) to ~125–140 MB depending on view/GC timing; single samples, not peak RSS. `body.ready` wall time was 4,940 ms in the final run vs 3,413 ms in the before run; this is a single-run measure including CDN latency, texture decode and the larger data/geometry set, not a repeatable benchmark. First heatmap toggle additionally computes roof grids for 860 roofs (~0.7 s measured in the page) and caches them.
- **Limits:** these are headless Chromium captures on one RTX 3050 laptop, with FPS capped by the ~120 Hz headless compositor; no GPU timestamp queries or real display refresh tests were done, and slower GPUs or high-DPI displays should expect lower FPS with Low quality as the mitigation. Street view's 2.3–2.5M triangles and night's +220k triangles (lit overlays, 93 night lights) are the main remaining costs; no road/bridge merging or facade-lighting redesign was attempted.

## Phase 11: dense infill, night lighting and panel-layout cost (before / after)

Measured on 2026-12-23 before and after adding 316 OSM buildings plus night lighting (336 -> 652 roofs, 938 lamp fixtures, 6 additive lit-window batches), with the same machine, viewport, Brave flags and paused clear-noon method as below. Raw captures: `docs/audit/buildings-perf-phase11-before.json` and `docs/audit/buildings-perf-phase11-after.json`. Same-camera captures: `docs/audit/buildings-phase11-before-{overview,downtown,zamalek,dokki,garden-city}.png` and `buildings-phase11-after-*.png`; fixed-camera day/night pairs: `docs/audit/buildings-phase11-day-*.png` / `buildings-phase11-night-{overview,downtown,new-home,nile}.png`.

| Metric | Overview before | Overview after | Downtown before | Downtown after | Close high before | Close high after | Close low before | Close low after |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Draw calls | 1,572 | 2,335 (+49%) | 1,169 | 1,612 (+38%) | 1,050 | 1,347 (+28%) | 271 | 562 (+107%) |
| Triangles | 64,234 | 173,662 (+170%) | 634,766 | 1,126,946 (+78%) | 634,182 | 1,124,198 (+77%) | 22,618 | 126,358 (+459%) |
| Materials / instanced meshes | 94 / 22 | 124 / 35 | 94 / 22 | 124 / 35 | 94 / 22 | 124 / 35 | 94 / 22 | 124 / 35 |
| Geometries / meshes | 716 / 1,583 | 1,351 / 2,355 | 716 / 1,583 | 1,351 / 2,355 | 716 / 1,583 | 1,351 / 2,355 | 716 / 1,583 | 1,351 / 2,355 |
| Shadow casters | 1,402 | 2,035 | 1,402 | 2,035 | 1,402 | 2,035 | 1,402 (map off) | 2,035 (map off) |
| Roofs / pickables | 336 / 708 | 652 / 1,467 | 336 / 708 | 652 / 1,467 | 336 / 708 | 652 / 1,467 | 336 / 708 | 652 / 1,467 |
| Facade batches visible (day) | 0 / 14 (LOD) | 0 / 25 (LOD) | 14 / 14 | 19 / 25 | 14 / 14 | 19 / 25 | 0 / 14 | 0 / 25 |
| FPS (rAF, ~120 Hz cap) | 116.7 | 84.8 | 119.6 | 104.1 | 119.1 | 111.1 | 120.4 | 120.7 |
| Frame median / p95 (ms) | 8.3 / 8.5 | 8.4 / 16.7 | 8.3 / 8.5 | 8.3 / 16.7 | 8.3 / 8.5 | 8.3 / 16.7 | 8.3 / 8.5 | 8.3 / 8.5 |
| JS heap used | 40.2 MB | 109.4 MB | 37.6 MB | 106.6 MB | 39.0 MB | 116.2 MB | 28.0 MB | 93.4 MB |
| `body.ready` wall time | 3,239 ms | 3,382 ms | - | - | - | - | - | - |

- **Cameras and method:** identical targets/distances to Phase 10 (overview 3,129; downtown 925; close high/low 695), clock paused at day 172, 12:00, clear preset, 1440x900 DPR1. The night lights were off for the day benchmark; night draws the 6 additive lit-window batches and lamp glow planes, and the fixed-camera night downtown capture reported 1,628 calls / 1,327,106 triangles (vs 1,612 / 1,126,946 by day) — a modest extra cost for the lit overlays.
- **What grew:** 316 new buildings add two meshes/geometries each plus shared accent boxes, so meshes +772 and geometries +635; 4 instanced lamp meshes (poles, bulbs, pools, halos) and 8 point lights add 4 instanced meshes/8 lights; 3 new facade profiles add 3 normal window batches, and 6 additive lit-window batches are new; 2 new shared accent materials per new colour. Materials 94 -> 124, instanced 22 -> 35, shadow casters 1,402 -> 2,035. The 17 normal window batches + 6 lit + 2 balcony = 25 `facadeMeshes` (19 visible in daytime close view; lit batches are hidden by day and retained at night even in low LOD).
- **FPS and frame time:** overview dropped from the ~117-120 Hz cap to 84.8 FPS (median 8.4 ms, p95 16.7 ms); downtown/close high remain above 104/111 FPS, and low quality still hits 120.7 FPS with 562 calls and 126k triangles. This is a real measured cost on the RTX 3050 laptop, not noise; weaker laptop GPUs should expect lower FPS, with Low quality as the mitigation.
- **Memory and load:** heap rose roughly 2.7x (40.2 -> 109.4 MB overview) due to ~2x buildings, detail meshes and facade instance buffers; single samples, not peak RSS. `body.ready` rose 143 ms in this single run (CDN variance plus extra scene setup); no claim beyond the measured run.
- **Panel layout performance fix (`js/panels.js`):** adding 316 buildings made `panels.test.html` B5 time out at ~85 s. `getRoofInfo`/shading recomputed `Box3().setFromObject(obstacle)` for every obstacle on every roof grid, and `statsFor`/duplicate checks filtered the whole `panels` array. Phase 11 adds a `WeakMap` box cache per obstacle, a `byBuilding` Map index for stats/duplicates/clear, and removes a redundant per-panel obstacle `Box3` check (slots are already blocked from the cached obstacle boxes in the roof grid). B5 fell from ~85 s to ~3 s; the overall HTML test suite completes in about 25 s locally.
- **Decision:** all 316 buildings and night lighting were kept because measured FPS remained above ~85 FPS on the RTX 3050 and low quality stayed at the cap; slower GPUs may need low quality or reduced lamp/facade cost. No road/bridge merging or per-building mesh merging was attempted.

## Phase 10: adding 250 buildings (before / after)

Measured on 2026-12-22 before and after appending 250 OSM buildings (86 -> 336 roofs), with the same machine, viewport, Brave flags and method as below. Raw captures: `docs/audit/buildings-perf-before.json` and `docs/audit/buildings-perf-after.json`. Same-camera screenshots: `docs/audit/buildings-before-{overview,downtown,zamalek,dokki,garden-city}.png` and `docs/audit/buildings-after-{overview,downtown,zamalek,dokki,garden-city}.png`.

| Metric | Overview before | Overview after | Downtown before | Downtown after | Close high before | Close high after | Close low before | Close low after |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Draw calls | 1,066 | 1,572 (+47%) | 879 | 1,169 (+33%) | 863 | 1,052 (+22%) | 85 | 271 (+219%) |
| Triangles | 57,226 | 64,234 (+12%) | 190,262 | 634,766 (+234%) | 191,246 | 634,278 (+232%) | 19,782 | 22,618 (+14%) |
| Materials / instanced meshes | 94 / 22 | 94 / 22 | 94 / 22 | 94 / 22 | 94 / 22 | 94 / 22 | 94 / 22 | 94 / 22 |
| Geometries / meshes | 216 / 1,077 | 716 / 1,583 | 216 / 1,077 | 716 / 1,583 | 216 / 1,077 | 716 / 1,583 | 216 / 1,077 | 716 / 1,583 |
| Shadow casters | 896 | 1,402 | 896 | 1,402 | 896 | 1,402 | 896 (map off) | 1,402 (map off) |
| Roofs / pickables | 86 / 202 | 336 / 708 | 86 / 202 | 336 / 708 | 86 / 202 | 336 / 708 | 86 / 202 | 336 / 708 |
| FPS (rAF, ~120 Hz cap) | 120.2 | 119.7 | 120.2 | 120.6 | 120.4 | 120.3 | 120.6 | 120.7 |
| Frame median / p95 (ms) | 8.3 / 8.5 | 8.3 / 8.5 | 8.3 / 8.5 | 8.3 / 8.5 | 8.3 / 8.5 | 8.3 / 8.5 | 8.3 / 8.5 | 8.3 / 8.5 |
| JS heap used | 20.6 MB | 29.7 MB | 18.3 MB | 35.5 MB | 20.6 MB | 37.9 MB | 15.3 MB | 41.4 MB |
| `body.ready` wall time | 3,204 ms | 3,073 ms | - | - | - | - | - | - |

- **Cameras:** overview at camera-target distance 3,129; downtown target `[400, 4, -450]` with offset `[520, 420, 640]` (distance 925); close view target `[-260, 6, -360]` with offset `[380, 260, 520]` (distance 695). Clock paused at day 172, 12:00, clear preset. Restored high after low quality: calls 855 -> 1,031, triangles 190,654 -> 632,890, FPS 120.3 -> 120.2, heap 24.5 -> 33.8 MB.
- **No FPS drop on this hardware:** FPS stayed at the ~120 Hz cap and frame median/p95 stayed 8.3/8.5 ms before and after. This shows no measured drop on the RTX 3050, not headroom on slower GPUs.
- **Costs:** each added building brings one body and one roof mesh, so the additions add 500 meshes and 500 geometries; overview draw calls rise by 506 (the extra 6 are the 3 new mosque domes/minarets). Close-up high triangles grow about 3.3x because the 14 city-wide facade batches now cover 336 buildings; materials and the instanced batch count are unchanged. Low quality disables shadows/facades and still ran at 120.7 FPS.
- **Load time and heap:** `readyWall` was 131 ms lower in this single after-run; single-run load-time differences are not significant. Heap grew by roughly 9-21 MB depending on GC timing; these are single samples, not peak RSS.
- **Decision:** all 250 buildings were kept because no lag was observed on the RTX 3050. On weaker GPUs the higher draw-call and facade-triangle counts may be noticeable; low quality remains the mitigation, or the generator quotas can be reduced. No app or facade-batching redesign was done.

## Environment and method

- **Machine:** Windows, NVIDIA GeForce RTX 3050 Laptop GPU, Brave (Chromium) headless, `--enable-gpu --ignore-gpu-blocklist`.
- **Viewport:** 1440x900, device pixel ratio 1, clock paused, local `python server.py` on port 8000.
- **Load time:** wall time from `page.goto` to `body.ready` (`readyWall`) and Navigation Timing `domContentLoaded`/`loadEventEnd`.
- **Scene counts:** after one synchronous frame, from `renderer.info.render` and a traversal of `scene` (unique materials/geometries, mesh count, instanced meshes, shadow casters).
- **Render time:** 40 consecutive `renderer.render` calls followed by `gl.finish()`, median and p95. This is an approximate GPU-synchronised CPU-side measure, not a GPU timestamp query.
- **FPS:** `requestAnimationFrame` count over 3 s. The display/headless cadence caps at ~120 FPS, so this number cannot show extra headroom.
- **Heap:** `performance.memory.usedJSHeapSize` after load; single sample, not peak RSS.
- **Camera positions:** overview at camera-target distance 3129; close-up at the rooftop preset, distance 259.
- **Single run:** one capture per state. Load time and heap vary with CDN latency and garbage collection, so small differences are not significant.

## Before / after

| Metric | Before: overview | After: overview (high) | After: close-up (high) | After: close-up (low) | After: restored high |
| --- | ---: | ---: | ---: | ---: | ---: |
| Draw calls | 1,254 | 1,066 (-15%) | 700 | 107 (-85% vs close high) | 704 |
| Triangles | 197,418 | 57,226 (-71%) | 184,391 | 20,307 (-89%) | 184,547 |
| Materials | 170 | 100 (-41%) | 100 | 100 | 100 |
| Geometries | 319 | 222 (-30%) | 222 | 222 | 222 |
| Meshes | 1,281 | 1,077 (-16%) | 1,077 | 1,077 | 1,077 |
| Instanced meshes | 195 | 22 (-89%) | 22 | 22 | 22 |
| Shadow casters | 996 | 896 (-10%) | 896 | 896 (shadow map off) | 896 |
| Programs | 18 | 18 | 18 | 27 | 29 |
| Facade batches visible | - | 0 / 14 (LOD) | 14 / 14 | 0 / 14 | 14 / 14 |
| FPS (rAF, ~120 Hz cap) | 120.0 | 120.6 | 120.7 | 120.2 | 120.7 |
| Render median / p95 (ms) | not captured | 4.1 / 8.5 | 3.3 / 4.5 | 0.9 / 1.5 | 3.2 / 3.6 |
| JS heap used | 28.9 MB | 20.6 MB (-29%) | 20.8 MB | 18.5 MB | 16.6 MB (GC) |
| `body.ready` wall time | 2,835 ms | 3,135 ms | - | - | - |
| Navigation `loadEventEnd` | 2,796 ms | 3,038 ms | - | - | - |

Load time was **slower** in the single after-run (+300 ms `readyWall`, +242 ms `loadEventEnd`). No bundles were added and Three.js is still fetched from jsDelivr; this is most likely network/CDN variance, but it was not re-run enough times to separate variance from the extra facade collection pass. It is reported as measured, not explained away.

## What changed

- **City-wide facade batching** (`js/facades.js`): window matrices are collected across all buildings and emitted as 14 `InstancedMesh` batches (one per facade kind/style colour) plus 2 shared balcony batches (slab and rail), instead of one small instanced mesh per building. `body.userData.facade` is still populated with per-building window counts, and `city.facadeMeshes` exposes the 16 batches for LOD.
- **Shared assets** (`js/city.js`, `js/ambience.js`, `js/traffic.js`): module-level caches reuse wall materials and repeated detail geometries (domes, minarets, roof units, fire signs, tower parts, trees, palms, lamps); birds share wing/body geometries and two materials; traffic signals share pole/lens geometry and six on/off lens materials.
- **Instanced clouds** (`js/weather-effects.js`): all cloud puffs render as one `InstancedMesh` that drifts with wind.
- **Facade LOD** (`js/quality.js`, `js/main.js`): facade batches are hidden when the camera-target distance exceeds `FACADE_LOD_DISTANCE = 2400` world units (metres) or in low quality. The overview camera (distance 3129) therefore skips them and drops from 197k to 57k triangles; presets closer than 2.4 km show the full facades.
- **Low-quality mode** (`index.html`, `js/quality.js`, `js/main.js`): the Graphics quality select sets pixel ratio 1, disables the shadow map and the sun's shadow casting, and hides facade batches, birds, traffic vehicles, traffic signals and people. High quality restores them on the next frame.
- **Shadow toggle** (`js/sun.js`): `sun.setShadows(enabled)` switches the directional light's `castShadow`.

## Notes and limits

- Overview high still makes 1,066 draw calls; the remaining cost is individual building bodies, street furniture, bridges and living-scene objects. Further merging would need larger refactors (e.g. merging static road/bridge geometry) and was not done.
- Low quality reduces close-up draw calls by ~85% and triangles by ~89%, and turns shadows off; this is the mode intended for weaker GPUs and touch devices.
- The `programs` count rises after low/high switches because Three.js caches shader programs for the shadowed and unshadowed material variants; it does not indicate per-frame allocations.
- The 2,400 m LOD threshold is tuned by eye on this scene; it is a single constant in `js/quality.js` and covered by `tests/performance.test.html`.
