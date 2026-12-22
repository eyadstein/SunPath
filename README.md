# SunPath — Cairo Solar Planning Demo

SunPath is a Three.js concept planner for exploring rooftop solar in a simplified central-Cairo scene. It gives a user a spatial overview, a date and sun timeline, a geometric shade demonstration, and adjustable financial scenarios.

## Use it

Run `python server.py` from the project folder and open `http://localhost:8000`. The simulation clock defaults to one simulated day per 120 seconds. Drag to orbit, scroll to zoom, click a rooftop, and use **Add roof layout** to preview panels. The date slider covers a non-leap year; the hour slider sets local solar time. Weather presets are scenarios. “Live estimate” uses current Open-Meteo conditions when the request is available.

## What the model calculates

- Solar position from declination and hour-angle equations at 30.0444° N, 31.2357° E.
- Per-panel instantaneous output from 400 W nameplate power, incidence angle, modeled building/roof-equipment shade, cloud cover, a simple temperature coefficient, and simulated soiling.
- Rooftop layout bounded by the roof edge and rejected where it intersects modeled rooftop obstacles.
- Annual scenario energy using a **1,500 kWh/kWp/year baseline** and a 62% illustrative usable-roof factor.
- Gross annual avoided-energy value when the user enters their applicable EGP/kWh value. Simple payback appears after an installation cost is entered.

The annual baseline, usable-area factor, module rating, cloud conversion, temperature coefficient, dust accumulation and rain cleaning are demo assumptions, not Cairo measurements. They are visible in code and documented with the authoritative data sources considered in [docs/data-sources.md](docs/data-sources.md). The app does not yet use PVGIS time series for annual estimates. The JRC PVGIS service is the recommended next step; its API disallows browser AJAX, so a reliable integration needs a server-side cached request.

Weather presets (clear, cloudy, dusty wind, rain) are synthetic scenarios. The app does not claim to replay observed Cairo weather or forecast a full year. Rain’s cleaning effect is illustrative. The financial panel reports gross value and simple payback only; it excludes financing, maintenance, degradation, export compensation, tariff changes, and self-consumption timing.

## Spatial model

The scene is an approximate, low-detail central-Cairo context: Nile corridor, bridge crossings, Cairo Tower, Zamalek/Gezira and Downtown/Tahrir blocks. Roads, buildings, trees and traffic use a local coordinate system with +X east and -Z north. Buildings and placements are illustrative rather than cadastral or survey data. Neighboring model buildings and rooftop tanks are used for ray-based shadow checks. A roof that appears open in this model still needs a real access, structural, obstruction and permitting assessment.

## Sources and stack

Three.js r170 loads from jsDelivr; Open-Meteo supplies optional current weather and requires attribution. PVGIS and NREL research references are listed in [docs/data-sources.md](docs/data-sources.md). No extra package installation is required. The city is procedural and uses instancing for repeated facade windows and trees.

## Controls

- Left drag: rotate · Right drag: pan · Wheel: zoom
- Click a rooftop: place a panel
- Hour / Month sliders: move the sun · Pause/Play: stop or resume time

## Project files

- `index.html`, `css/style.css` — product interface
- `js/main.js` — Three.js renderer and frame loop
- `js/city.js` — spatial model, traffic and roads
- `js/sun.js` — sun geometry and lighting
- `js/panels.js` — panel layouts and shade checks
- `js/ui.js` — date, weather and financial scenario controls
- `server.py` — local no-cache development server

## Next validation milestone

Replace the annual yield baseline with a cached PVGIS hourly series for each selected tilt/aspect; validate the obstacle model using licensed footprints and heights; add a real roof suitability checklist; and test energy and payback against measured installations and the user’s tariff structure.

## Textures

`textures/sand.png` is generated procedurally with a short PowerShell script (random noise on a sand-coloured base). It is our own work, with no external source and no licence restrictions. It is not currently referenced by the redesigned scene.
