# SunPath — Cairo Solar Intelligence

An interactive Three.js planning demo for preliminary rooftop-solar opportunities in central Cairo. It combines a compact 3D context model with solar geometry, live geometric shade checks, rooftop layouts, and transparent indicative energy estimates.

> This is a decision-support demonstration, not a survey, yield guarantee, structural assessment, or engineering design.

## What it demonstrates

- A geographically arranged **central Cairo** scene: Nile corridor, Gezira/Zamalek, Qasr El Nil bridges, Downtown/Tahrir context and a stylised Cairo Tower.
- Building selection and a rooftop assessment for usable area, indicative system size and annual clear-sky energy.
- Click-to-place 400 W modules or automatic roof layouts; every frame checks the panel-to-sun ray against surrounding model geometry.
- Cairo solar geometry at **30.0444° N, 31.2357° E** driven by local solar time and month.
- Optional live weather context from Open-Meteo with a clear offline fallback.

## Run locally

```bash
python server.py
```

Open [http://localhost:8000](http://localhost:8000). A modern browser with WebGL and network access to the Three.js CDN is required. The model itself does not send project or building data anywhere; only the optional public weather request is made by the browser.

## Demo flow

1. Start at the overview and use **Cairo Tower** to orient around Gezira.
2. Drag to orbit, scroll to zoom, then click a roof.
3. Review the preliminary assessment and choose **Add roof layout** or place individual modules with further roof clicks.
4. Move the season and local-solar-time controls to observe the sun, shadows and live output change.

## Calculation approach

The sun uses a standard declination/hour-angle approximation for a representative day in each month. Current module output is `0.4 kW × cosine(incidence)`, unless a ray from that module to the sun intersects modeled geometry. The annual figure uses **1,690 kWh/kWp/year** as an explicitly labelled Cairo clear-sky planning assumption—not a measured or API-derived production result. The usable roof factor is 62%, reflecting access/setback allowance in this illustrative model.

Actual output requires a site survey, horizon/shading study, irradiance time series, roof constraints, equipment selection, soiling, temperature, degradation, tariff and permitting assumptions.

## Technology and performance

The experience uses Three.js r170 via CDN. The city is procedural, with reused geometry/materials and a fixed number of animated vehicles; it ships no downloaded building models or proprietary map tiles. Shadow maps are capped at 2048² and device pixel ratio at 2.

## Geography and attribution

The scene is a **contextual approximation**, not a cadastral model. Its orientation uses local coordinates where +x is east and +z is north. Landmark placement is informed by published coordinates for Cairo Tower and Qasr El Nil Bridge; relationships are deliberately simplified at demo scale. See [docs/data-sources.md](docs/data-sources.md) for sources and weather licensing.

The procedural scene, textures and source code are original project assets. Live weather is supplied by [Open-Meteo](https://open-meteo.com/) when available and is displayed with attribution. Before commercial deployment, use an appropriate Open-Meteo commercial plan or an alternative appropriately licensed provider.

## Project structure

- `js/city.js` — procedural Cairo context, landmarks and animated activity
- `js/sun.js` — deterministic Cairo solar geometry and lighting
- `js/panels.js` — roof selection, modules and shade-ray checks
- `js/ui.js` — controls, assessment panel and weather state
- `js/main.js` — Three.js setup and scene loop

## Limitations and roadmap

No parcel geometry, survey-grade terrain, obstruction data, PV performance model, financial model, historical irradiance, or authenticated production API is included. The next valuable step is to ingest licensed building footprints/height data for a defined pilot area, validate estimates against PVGIS or measured production, and expose scenario inputs (module, losses, tariff) rather than hard-code planning assumptions.
