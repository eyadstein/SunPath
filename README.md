# SunPath

CSCI452 Computer Graphics, Nile University, Fall 2026.

A Three.js simulation of a Cairo neighborhood where the sun follows its real path and buildings cast live shadows. Click a rooftop to place a solar panel; it turns green in sunlight and red when shaded.

## Files

- `server.py` – local server (no caching, so edits show on reload)
- `index.html` – page, HUD, Three.js import map
- `css/style.css` – styling
- `js/main.js` – scene, camera, renderer, OrbitControls, render loop
- `js/city.js` – ground, buildings, trees
- `js/sun.js` – sun position, lights, shadows
- `js/panels.js` – panel placement and shade raycasting
- `js/ui.js` – sliders and energy readout
- `textures/`, `screenshots/`, `docs/` – images and reports

## Dependencies

Three.js r170, loaded from a CDN (internet needed). No installation required.

## Run

```bash
git clone https://github.com/eyadstein/SunPath.git
cd SunPath
python3 server.py
```

Open http://localhost:8000 (or use VS Code Live Server). Opening `index.html` directly will not work.

## Controls

- Left drag: rotate · Right drag: pan · Wheel: zoom
- Click a rooftop: place a panel
- Hour / Month sliders: move the sun · Pause/Play: stop or resume time

## Textures
`textures/sand.png` is generated procedurally with a short PowerShell script (random noise on a sand-coloured base). It is our own work, with no external source and no licence restrictions.
