# SunPath

CSCI452 Computer Graphics, Nile University, Fall 2026.

A Three.js simulation of a Cairo district by the Nile where the sun follows its real path and buildings and clouds cast live shadows. Point at a building or a lamppost to see how much sun it gets, click it to see how much energy it needs, and place solar panels on it. A panel turns green in sunlight, yellow under a cloud (25% of the power) and red in the shade of a building (no power).

## Files

- `server.py` – local server (no caching, so edits show on reload)
- `index.html` – page, HUD, Three.js import map
- `css/style.css` – styling
- `js/main.js` – scene, camera, renderer, OrbitControls, render loop
- `js/layout.js` – the city plan: cuts the land into avenues, streets and blocks; how many hospitals, parks...
- `js/polygon.js` – cutting, shrinking and building with land of any shape
- `js/city.js` – ground, streets, lampposts, outskirts; builds every block of the plan
- `js/landscape.js` – the Nile, the fields and the pyramids
- `js/buildings.js` – shared building tools, the panel grid on every roof, apartment houses, trees and palms
- `js/places.js` – parks, hospitals, schools, mosques, malls, petrol stations, stadium
- `js/instances.js` – draws many copies of one object in a single draw call
- `js/textures.js` – wall, mosque, light-glow and label images drawn in code
- `js/traffic.js` – cars, taxis and microbuses driving around the blocks
- `js/look.js` – arrow keys turn the view; flies to the selected building; keeps the camera over the city
- `js/inspect.js` – hover colours, selecting a building
- `js/infopanel.js` – the animated side panel: sun arc, energy need, solar panels
- `js/energy.js` – the two panel types (670 W for roofs, 200 W for lampposts), sunlight on every roof, energy a building needs
- `js/clouds.js` – drifting clouds that shade the city; how many depends on the month
- `js/sun.js` – sun position, sun path arcs, lights, shadows
- `js/panels.js` – panel placement in the grid cells and shade raycasting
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
- Arrow keys: look around without moving
- Point at a building or a lamppost: its colour shows how much sun reaches it (red = little, green = full)
- Click it: zoom in and open its side panel · × , Escape or a click on the street: close it
- Click a roof square (or the lamppost) of the selected building: add or remove a panel (200 in total)
- Hour / Month sliders: move the sun · Pause/Play: stop or resume time
