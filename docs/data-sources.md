# Data sources and model boundaries

## Geographic references

SunPath's central-Cairo arrangement is a visual planning context. Cairo Tower is placed on the Gezira-side of the Nile and Qasr El Nil spans from the Tahrir/Downtown side toward Gezira. The source coordinates consulted were:

- [Cairo Tower](https://en.wikipedia.org/wiki/Cairo_Tower): 30.04583, 31.22444.
- [Qasr El Nil Bridge](https://en.wikipedia.org/wiki/Qasr_El_Nil_Bridge): 30.043747, 31.229464; the reference describes its Downtown/Tahrir–Gezira relationship.

The model is deliberately simplified: its local coordinate unit is approximately 25 m, building footprints/heights are illustrative, and it must not be treated as a map, a precise distance measure, or a representation of any real building.

## Weather

The browser makes one unauthenticated request to Open-Meteo's forecast endpoint for current temperature, cloud cover and wind at 30.0444, 31.2357. It has no effect on the solar calculation. If that request fails, the UI explicitly reports the fallback rather than inventing weather.

Open-Meteo states that its data is CC BY 4.0 and requires attribution; its free API is for non-commercial use. Consult [Open-Meteo terms](https://open-meteo.com/en/terms) and [pricing](https://open-meteo.com/en/pricing) before a commercial deployment.

## Solar calculation

The deterministic sunlight position is based on solar declination and hour-angle equations. It takes latitude, a representative calendar day, and local solar clock as inputs. It does not correct for equation of time, terrain/horizon, aerosols, cloud conditions, albedo, module temperature, inverter clipping, wiring loss, soiling, degradation, or real obstruction geometry. It therefore supports interaction and concept comparison, not bankable energy yield.

## Reference material for the planning model

- The European Commission Joint Research Centre's [PVGIS API](https://joint-research-centre.ec.europa.eu/photovoltaic-geographical-information-system-pvgis/using-pvgis-5/api-non-interactive-service_en) provides hourly radiation and PV power estimates, and documents the Africa/Asia SARAH radiation database. A future site-calibrated estimate should use its hourly series for the selected coordinates, tilt, aspect, and system losses. PVGIS disallows browser AJAX, so production integration needs a server-side cached request.
- [Open-Meteo forecast documentation](https://open-meteo.com/en/docs) supports current and hourly cloud, precipitation, wind, temperature, and solar radiation fields. The current integration fetches only current conditions; scenario presets are explicitly synthetic.
- The [Egyptian Electric Utility and Consumer Protection Regulatory Agency tariff page](https://egyptera.org/en/TarrifApril2026.aspx) lists rates by customer class and usage tier. The UI therefore asks for the user's applicable marginal value instead of assuming a household or commercial rate.
- NREL's study of [photovoltaic soiling loss](https://www.nrel.gov/docs/fy24osti/87894.pdf) describes dust and dirt as site-dependent losses and discusses cleaning decisions. SunPath's dust accumulation and rain reset are demonstration parameters, not a Cairo-specific measured soiling rate.

The application currently uses an editable-in-code 1,500 kWh/kWp/year baseline and simplified module temperature, cloud, and soiling factors. Those inputs are scenarios, not measurements or outputs from PVGIS. The UI's money result is gross avoided-energy value and simple payback; it excludes financing, maintenance, degradation, export compensation, self-consumption timing, taxes, and tariff changes.
