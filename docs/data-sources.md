# Data sources and model boundaries

## Geographic references

SunPath's central-Cairo arrangement is a visual planning context. Cairo Tower is placed on the Gezira-side of the Nile and Qasr El Nil spans from the Tahrir/Downtown side toward Gezira. The source coordinates consulted were:

- [Cairo Tower](https://en.wikipedia.org/wiki/Cairo_Tower): 30.04583, 31.22444.
- [Qasr El Nil Bridge](https://en.wikipedia.org/wiki/Qasr_El_Nil_Bridge): 30.043747, 31.229464; the reference describes its Downtown/Tahrir–Gezira relationship.

The model is deliberately simplified: its local coordinate unit is approximately 25 m, building footprints/heights are illustrative, and it must not be treated as a map, a precise distance measure, or a representation of any real building.

## Weather

Weather is fetched through the local `server.py` proxy (`/api/weather`) so the browser keeps one same-origin request shape and upstream failures can be reported clearly. The proxy calls Open-Meteo at 30.0444, 31.2357:

- **Live** (`?live=1`): Open-Meteo current conditions (temperature, cloud cover, wind, precipitation) plus current dust from the Open-Meteo air-quality API. The UI applies live conditions only when the selected date is today in `Africa/Cairo` and the selected solar hour is within 45 minutes of now.
- **Historical** (`?date=YYYY-MM-DD` before today): Open-Meteo historical archive reanalysis for that date, with hourly dust when available.
- **Forecast** (`?date=YYYY-MM-DD` from today through 15 days ahead): Open-Meteo forecast for that date, with hourly dust when available.
- **Unavailable**: dates outside the archive/forecast range, invalid responses, or network failure show an explicit "Weather unavailable" message. The scene/power model then uses an estimated clear-sky STC baseline that is labelled "estimated" and "not observed"; missing data is never zero-filled into a fake observation.
- **Presets** (Clear sky, Cloudy, Dusty wind, Rain shower): explicitly synthetic scenarios labelled `(preset)` with their source and selected time.

The card shows the source kind, source name, timestamp/date, timezone and units (°C, % cloud, km/h wind, mm/h rain, µg/m³ dust). Cloud cover, temperature, wind, rain and dust affect the 3D scene (cloud puffs, rain streaks, dust particles, fog/background tint) and the power model (cloud derate, module temperature coefficient with wind cooling, rain/dust transmission and soiling cleaning). These are simplified demonstration relationships, not a calibrated weather-to-power model.

Open-Meteo states that its data is CC BY 4.0 and requires attribution; the UI includes a "Weather data by Open-Meteo (CC BY 4.0)" link and its free API is for non-commercial use. Consult [Open-Meteo terms](https://open-meteo.com/en/terms) and [pricing](https://open-meteo.com/en/pricing) before a commercial deployment.

## Solar calculation

The deterministic sunlight position is based on solar declination and hour-angle equations. It takes latitude, a representative calendar day, and local solar clock as inputs. It does not correct for equation of time, terrain/horizon, albedo, inverter clipping, wiring, degradation, or real obstruction geometry. Weather conditions now adjust the scene and a simplified power derate, but these factors are not calibrated against measurements. The model therefore supports interaction and concept comparison, not bankable energy yield.

## Reference material for the planning model

- The European Commission Joint Research Centre's [PVGIS API](https://joint-research-centre.ec.europa.eu/photovoltaic-geographical-information-system-pvgis/using-pvgis-5/api-non-interactive-service_en) provides hourly radiation and PV power estimates, and documents the Africa/Asia SARAH radiation database. A future site-calibrated estimate should use its hourly series for the selected coordinates, tilt, aspect, and system losses. PVGIS disallows browser AJAX, so production integration needs a server-side cached request.
- [Open-Meteo forecast documentation](https://open-meteo.com/en/docs), the [historical archive API](https://open-meteo.com/en/docs/historical-weather-api) and the [air-quality API](https://open-meteo.com/en/docs/air-quality-api) provide the live, dated and dust fields used by the proxy; scenario presets are explicitly synthetic.
- The [Egyptian Electric Utility and Consumer Protection Regulatory Agency tariff page](https://egyptera.org/en/TarrifApril2026.aspx) lists rates by customer class and usage tier. The UI therefore asks for the user's applicable marginal value instead of assuming a household or commercial rate.
- NREL's study of [photovoltaic soiling loss](https://www.nrel.gov/docs/fy24osti/87894.pdf) describes dust and dirt as site-dependent losses and discusses cleaning decisions. SunPath's dust accumulation and rain reset are demonstration parameters, not a Cairo-specific measured soiling rate.

The application currently uses an editable-in-code 1,500 kWh/kWp/year baseline and simplified module temperature, cloud, and soiling factors. Those inputs are scenarios, not measurements or outputs from PVGIS. The UI's money result is gross avoided-energy value and simple payback; it excludes financing, maintenance, degradation, export compensation, self-consumption timing, taxes, and tariff changes.
