# Performance and quality measurements

Measured on 2026-12-22 before and after the Phase 8 optimisations. Raw captures: `docs/audit/phase8-perf-before.json` and `docs/audit/phase8-perf-after.json`.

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
