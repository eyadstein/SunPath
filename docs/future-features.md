# Ranked future features

These ideas were suggested for SunPath but **not built** in Phases 1–9. Value and effort are relative to the current plain-JavaScript/Three.js prototype; re-score with the team before committing.

| Rank | Idea | Value | Effort | Why / notes |
| --- | --- | --- | --- | --- |
| 1 | **Hourly PVGIS yield series + cached server endpoint** | High | Medium | Replace the 1,500 kWh/kWp/yr fallback and fixed monthly shares with location/tilt/aspect-specific hourly radiation and losses; keep the fallback visible for comparison. Live PVGIS was unavailable on 2026-12-22, so verify against the PVGIS web tool before shipping. |
| 2 | **Real licensed roof footprints, heights and rooftop obstacles** | High | Medium–High | Replace the oriented-box approximation and synthetic roof units with survey/LiDAR/authoritative licensed data, showing source and licence per footprint. Directly fixes the credibility gap for investors and installers. |
| 3 | **Installed-based annual yield, cumulative energy and finance scenarios** | High | Medium | Make annual energy and payback follow panels actually added, add degradation/maintenance/export/self-consumption assumptions and simple tariff/cost sensitivity. Keep all assumptions user-entered and dated. |
| 4 | **Bankable PDF report + site checklist** | High | Low–Medium | Turn the existing Markdown report into a print/PDF deliverable with photos, map excerpt, assumptions page and installer checklist; add a clear "concept study vs bankable" status. |
| 5 | **Layout optimizer and shading timeline** | Medium–High | Medium | Auto-place panels around obstacles and show a shadow timeline across the year; helps users understand why a roof month or hour is shaded. |
| 6 | **Offline/PWA packaging with vendored Three.js** | Medium | Medium | The app currently loads Three.js from jsDelivr, so a cold load needs network. Vendor a pinned Three.js build, cache assets and show a clear offline mode. |
| 7 | **Installer/lead workflow** | Medium | Medium | Save/share a selected roof, comparison and report link; add lead capture and installer review status. Requires backend and privacy decisions. |
| 8 | **Arabic/RTL and accessibility pass** | Medium | Low–Medium | Cairo users may prefer Arabic; add RTL layout, Arabic labels and keyboard/screen-reader checks. Needs translation review. |
| 9 | **Tariff/regulatory registry** | Medium | Low–Medium | Maintain dated EGYPTERA customer-class and tier values instead of asking users to type EGP/kWh; needs ongoing source maintenance. |
| 10 | **Multi-district scaling** | Medium | High | Generalise the map window, OSM extraction and district picker beyond central Cairo; requires a tile/streaming strategy and more performance work. |
| 11 | **Weather-forecast-driven cleaning alerts** | Low–Medium | Low | Use rain/forecast data to suggest cleaning windows; soiling rates need local calibration before this is useful. |
