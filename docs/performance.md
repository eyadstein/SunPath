# Performance and quality measurements

Measured on 2026-12-22 before and after the Phase 8 optimisations. Raw captures: `docs/audit/phase8-perf-before.json` and `docs/audit/phase8-perf-after.json`.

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
