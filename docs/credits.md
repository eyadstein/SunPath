# Credits and asset licences

SunPath uses only the following third-party code, data and fonts. The project has **no chosen licence of its own** (see `README.md`); nothing in this file grants or implies a project licence.

## Runtime code

| Asset | Version | Licence | Source / use |
| --- | --- | --- | --- |
| Three.js | r170 (0.170.0) | MIT | `https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.js`, loaded through the import map in `index.html`. |
| Three.js OrbitControls | r170 (0.170.0) | MIT | `https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/controls/OrbitControls.js`, loaded through the import map. |

The CDN copies are not vendored in this repository. A cold page load therefore needs network access to jsDelivr; see the limitations in `README.md` and the offline/PWA idea in `docs/future-features.md`.

## Fonts

`css/style.css` imports three fonts from Google Fonts (`fonts.googleapis.com`):

| Font | Licence | Use |
| --- | --- | --- |
| DM Mono | SIL Open Font License 1.1 | Monospace labels, values and captions. |
| Manrope | SIL Open Font License 1.1 | Interface controls and body text. |
| Playfair Display | SIL Open Font License 1.1 | Headings. |

Fallback families (`Arial`, `serif`, `monospace`) apply if the font CDN is blocked.

## Data and external services

| Source | Licence / terms | Use |
| --- | --- | --- |
| [OpenStreetMap contributors](https://www.openstreetmap.org/copyright) | Open Database License (ODbL) 1.0 | Central-Cairo geometry in `js/cairo-data.js`: Nile branches and shoreline, roads and bridges, 645 OSM building footprints (oriented-box approximations), parks, landmarks. Attribution appears in the footer, in the inspector and in exported reports. 7 illustrative additions, 892 procedural street-lamp fixtures, and all procedural trees, lamp glow, traffic, people, birds and sound are team-authored simulation, not OSM data. |
| [Open-Meteo](https://open-meteo.com/) | Data CC BY 4.0; free API for non-commercial use (see [terms](https://open-meteo.com/en/terms)) | Live, forecast and historical weather through the `/api/weather` proxy in `server.py`. Attribution link appears in the controls panel and in exported reports. Check the terms before any commercial deployment. |
| PVGIS v5.3 (European Commission Joint Research Centre) | European Commission JRC PVGIS service | Annual and monthly PV yield via the `/api/pvgis` proxy in `server.py`. The source is labelled in the UI and reports when available; the labeled 1,500 kWh/kWp/year fallback is not PVGIS data. |

## Published electricity benchmarks

`js/electricity.js` uses the following published figures as editable defaults with citations, dates and URLs shown in the inspector and report. They are reference values, not datasets copied into the repository:

| Source | Date | Value used | Boundary |
| --- | --- | --- | --- |
| Egyptian Electricity Holding Company (EEHC), Ministry of Electricity and Renewable Energy, Annual Report 2023/2024, p. 31 (printed pp. 60–61), `moee.gov.eg` PDF | 2023/2024 | 1,840.7 kWh/subscriber/yr | Derived aggregate: 66,571 GWh sold ÷ 36,166k residential subscribers; not a metered household. |
| Elharidi et al., *Energy and Buildings*, DOI 10.1016/j.enbuild.2017.10.035 | 2017 | 202 kWh/m²/yr (office) | Single measured all-electric Cairo head-office case study. |
| *IOP Conference Series: Earth and Environmental Science* 397 (2019) 012006, DOI 10.1088/1755-1315/397/1/012006 | 2019 | 596 kWh/m²/yr (hospital) | Single validated Egyptian hospital model. |
| *Alexandria Engineering Journal*, DOI 10.1016/j.asej.2022.101997 | 2022 | 69 kWh/m²/yr (mosque) | Single-building case study. |
| *Energies* 2019, 12(22), 4279, DOI 10.3390/en12224279, Table 9 | 2019 | 96 kWh/m²/yr (other uses placeholder) | Arab-region EUI derived from a 2012 IEA estimate; not an Egyptian type-specific benchmark. |

## Project-generated assets

- **Procedural visuals:** all PBR textures (ground, lawn, concrete bump, water normal map), street-lamp glow texture, facade window/balcony geometry and additive lit-window overlays, building accents (awnings, signs, canopy, cross, flag), mosque/minaret/roof details, palm/tree geometry, stars, moon-phase texture, clouds, rain, dust, vehicles, people and birds are generated in code at runtime. No external images, 3D models or audio files are loaded.
- **Sound:** the optional ambience soundscape is synthesised in the browser with the Web Audio API; it contains no samples or recordings.
- **Legacy texture:** `textures/sand.png` is a self-generated placeholder committed by the team in Phase 1 (`77310f8`); it is not loaded by the current scene.
- **Screenshots and documents:** `screenshots/`, `docs/audit/*.png`, `docs/project-description.tex`/`.pdf` and the Markdown documentation were produced by the team from this project.
- **Performance captures:** `docs/audit/phase8-perf-before.json`, `phase8-perf-after.json`, `buildings-perf-before.json`, `buildings-perf-after.json`, `buildings-perf-phase11-before.json` and `buildings-perf-phase11-after.json` are raw measurements taken by the team on the local build, with matching before/after screenshots under `docs/audit/`.
