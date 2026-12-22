# Local dev server: static files plus small same-origin API proxies for
# Open-Meteo (weather) and later PVGIS. Browser AJAX restrictions and API keys
# stay on this side of the boundary.
from datetime import date, datetime, timedelta, timezone
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from urllib.error import URLError
from urllib.parse import parse_qs, urlencode, urlparse
from urllib.request import Request, urlopen
import json
import math
import ssl
import threading

PVGIS_URL = "https://re.jrc.ec.europa.eu/api/v5_3/PVcalc"
PVGIS_SOURCE = "PVGIS v5.3 (European Commission JRC)"
WEATHER_CACHE = {}
CACHE_LOCK = threading.Lock()


def upstream_ssl_context():
    # Some Windows Python installs ship a stale default trust store; certifi is
    # bundled with pip and kept current. Fall back to Python's default if absent.
    try:
        import certifi
        return ssl.create_default_context(cafile=certifi.where())
    except ImportError:
        return ssl.create_default_context()


SSL_CONTEXT = upstream_ssl_context()


class NoCacheHandler(SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()

    def do_GET(self):
        parsed = urlparse(self.path)
        if parsed.path == "/api/weather":
            self.handle_weather(parse_qs(parsed.query))
            return
        if parsed.path == "/api/pvgis":
            self.handle_pvgis(parse_qs(parsed.query))
            return
        super().do_GET()

    def send_json(self, status, payload):
        body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def handle_weather(self, query):
        try:
            live = query.get("live", ["0"])[0] == "1"
            lat = float(query.get("lat", ["30.0444"])[0])
            lon = float(query.get("lon", ["31.2357"])[0])
            if not (-90 <= lat <= 90 and -180 <= lon <= 180):
                raise ValueError("invalid_coordinates")
            key = ("live" if live else query.get("date", [""])[0], round(lat, 3), round(lon, 3))
            cached = cache_get(key)
            if cached is not None:
                self.send_json(200, cached)
                return
            payload = fetch_live_weather(lat, lon) if live else fetch_day_weather(lat, lon, query.get("date", [""])[0])
            cache_set(key, payload, 60 if live else 600)
            self.send_json(200, payload)
        except ValueError as error:
            message = str(error)
            code = 422 if message.startswith("out_of_range") else 400
            self.send_json(code, {"ok": False, "error": message.split(":")[0], "message": message})
        except (URLError, TimeoutError, OSError, json.JSONDecodeError) as error:
            self.send_json(502, {"ok": False, "error": "upstream_unavailable", "message": f"Weather service unavailable: {error}"})

    def handle_pvgis(self, query):
        try:
            params = parse_pvgis_query(query)
        except ValueError as error:
            message = str(error)
            self.send_json(400, {"ok": False, "error": message.split(":")[0], "message": message})
            return
        key = ("pvgis",) + tuple(params[name] for name in ("lat", "lon", "angle", "aspect", "loss", "peakpower"))
        cached = cache_get(key)
        if cached is not None:
            self.send_json(200, cached)
            return
        try:
            payload = fetch_pvgis(params)
            payload["fetchedAt"] = datetime.now(timezone.utc).isoformat(timespec="seconds")
            cache_set(key, payload, 86400)
            self.send_json(200, payload)
        except (URLError, TimeoutError, OSError, json.JSONDecodeError, ValueError) as error:
            self.send_json(502, {
                "ok": False, "error": "pvgis_unavailable",
                "message": f"PVGIS unavailable or returned an unexpected response: {error}",
            })


def parse_pvgis_query(query):
    limits = {
        "lat": (-90, 90, 30.0444), "lon": (-180, 180, 31.2357),
        "angle": (0, 90, 18), "aspect": (-180, 180, 0),
        "loss": (0, 100, 14), "peakpower": (0.000001, 1000000, 1),
    }
    params = {}
    for name, (low, high, default) in limits.items():
        raw = query.get(name, [str(default)])[0]
        try:
            value = float(raw)
        except (TypeError, ValueError):
            raise ValueError(f"invalid_{name}: expected a number")
        if not math.isfinite(value) or not (low <= value <= high):
            raise ValueError(f"invalid_{name}: must be between {low} and {high}")
        params[name] = value
    return params


def normalize_pvgis(data, params):
    if not isinstance(data, dict):
        raise ValueError("invalid_response: PVGIS returned no JSON object")
    outputs = data.get("outputs") if isinstance(data.get("outputs"), dict) else {}
    totals = outputs.get("totals") if isinstance(outputs.get("totals"), dict) else {}
    fixed = totals.get("fixed") if isinstance(totals.get("fixed"), dict) else {}
    e_y = number(fixed.get("E_y"))
    peakpower = number(params.get("peakpower")) or 1.0
    if e_y is None or e_y <= 0 or peakpower <= 0:
        raise ValueError("invalid_response: missing PVGIS annual yield")
    monthly_block = outputs.get("monthly")
    monthly = monthly_block.get("fixed") if isinstance(monthly_block, dict) else None
    if not isinstance(monthly, list) or len(monthly) != 12:
        raise ValueError("invalid_response: missing PVGIS monthly yield")
    e_m = []
    for row in monthly:
        value = number(row.get("E_m")) if isinstance(row, dict) else None
        if value is None or value < 0:
            raise ValueError("invalid_response: invalid PVGIS monthly yield")
        e_m.append(value)
    total_month = sum(e_m)
    monthly_shares = [v / total_month for v in e_m] if total_month > 0 else [1 / 12] * 12
    return {
        "ok": True,
        "source": PVGIS_SOURCE,
        "location": {"lat": params.get("lat", 30.0444), "lon": params.get("lon", 31.2357)},
        "params": params,
        "yieldKwhPerKwp": round(e_y / peakpower, 2),
        "annualKwhForPeakPower": e_y,
        "monthlyKwhPerKwp": [round(v / peakpower, 3) for v in e_m],
        "monthlyShares": monthly_shares,
    }


def fetch_pvgis(params):
    query = urlencode({
        "lat": params["lat"], "lon": params["lon"], "peakpower": params["peakpower"],
        "loss": params["loss"], "angle": params["angle"], "aspect": params["aspect"],
        "outputformat": "json", "mountingplace": "free",
    })
    try:
        data = fetch_json(f"{PVGIS_URL}?{query}", timeout=25)
    except json.JSONDecodeError:
        raise URLError("PVGIS returned HTML instead of JSON (service temporarily unavailable)")
    return normalize_pvgis(data, params)


def cairo_today():
    try:
        from zoneinfo import ZoneInfo
        return datetime.now(ZoneInfo("Africa/Cairo")).date()
    except Exception:
        return (datetime.now(timezone.utc) + timedelta(hours=2)).date()


def cache_get(key):
    with CACHE_LOCK:
        item = WEATHER_CACHE.get(key)
        if item and item[0] > datetime.now(timezone.utc).timestamp():
            return item[1]
        return None


def cache_set(key, value, seconds):
    with CACHE_LOCK:
        WEATHER_CACHE[key] = (datetime.now(timezone.utc).timestamp() + seconds, value)


def fetch_json(url, timeout=15):
    request = Request(url, headers={"User-Agent": "SunPath-university-project/1.0"})
    with urlopen(request, timeout=timeout, context=SSL_CONTEXT) as response:
        if response.status != 200:
            raise URLError(f"HTTP {response.status}")
        return json.loads(response.read().decode("utf-8"))


def number(value):
    return float(value) if isinstance(value, (int, float)) and math.isfinite(value) else None


def hourly_weather(lat, lon, date_text, endpoint, timeout=15):
    params = urlencode({
        "latitude": lat, "longitude": lon, "start_date": date_text, "end_date": date_text,
        "hourly": "temperature_2m,cloud_cover,wind_speed_10m,precipitation", "timezone": "Africa/Cairo",
    }, safe=",")
    data = fetch_json(f"https://{endpoint}/v1/{'archive' if 'archive' in endpoint else 'forecast'}?{params}", timeout)
    hourly = data.get("hourly") or {}
    times = hourly.get("time") or []
    fields = [hourly.get(name) or [] for name in ("temperature_2m", "cloud_cover", "wind_speed_10m", "precipitation")]
    if not times or any(len(field) < len(times) for field in fields):
        raise ValueError("invalid_response")
    dust = []
    try:
        dust_params = urlencode({
            "latitude": lat, "longitude": lon, "start_date": date_text, "end_date": date_text,
            "hourly": "dust", "timezone": "Africa/Cairo",
        }, safe=",")
        dust_data = fetch_json(f"https://air-quality-api.open-meteo.com/v1/air-quality?{dust_params}", timeout)
        dust = (dust_data.get("hourly") or {}).get("dust") or []
    except (URLError, TimeoutError, OSError, json.JSONDecodeError, ValueError):
        dust = []
    rows = []
    for i, time_text in enumerate(times):
        values = [number(field[i]) for field in fields]
        if any(value is None for value in values):
            raise ValueError("invalid_response")
        rows.append({
            "time": time_text, "temperature": values[0], "cloud": values[1],
            "wind": values[2], "rain": values[3], "dust": number(dust[i]) if i < len(dust) else None,
        })
    return data.get("timezone", "Africa/Cairo"), rows


def fetch_day_weather(lat, lon, date_text):
    try:
        requested = date.fromisoformat(date_text)
    except ValueError:
        raise ValueError("invalid_date: expected YYYY-MM-DD")
    today = cairo_today()
    if requested > today + timedelta(days=15):
        raise ValueError("out_of_range: forecast only covers today through 15 days ahead")
    if requested < date(2000, 1, 1):
        raise ValueError("out_of_range: historical archive starts in 2000")
    source_kind = "historical" if requested < today else "forecast"
    try:
        if requested < today:
            try:
                timezone_name, rows = hourly_weather(lat, lon, date_text, "archive-api.open-meteo.com")
            except (URLError, TimeoutError, OSError, json.JSONDecodeError, ValueError):
                if (today - requested).days > 5:
                    raise
                timezone_name, rows = hourly_weather(lat, lon, date_text, "api.open-meteo.com")
        else:
            timezone_name, rows = hourly_weather(lat, lon, date_text, "api.open-meteo.com")
    except ValueError:
        raise
    except (URLError, TimeoutError, OSError, json.JSONDecodeError) as error:
        raise URLError(f"Open-Meteo request failed: {error}")
    return {"ok": True, "kind": source_kind, "date": date_text, "source": "Open-Meteo",
            "timezone": timezone_name, "hourly": rows}


def fetch_live_weather(lat, lon):
    params = urlencode({
        "latitude": lat, "longitude": lon, "current": "temperature_2m,cloud_cover,wind_speed_10m,precipitation",
        "timezone": "Africa/Cairo", "forecast_days": 1,
    }, safe=",")
    data = fetch_json(f"https://api.open-meteo.com/v1/forecast?{params}")
    current = data.get("current") or {}
    values = [number(current.get(name)) for name in ("temperature_2m", "cloud_cover", "wind_speed_10m", "precipitation")]
    if any(value is None for value in values):
        raise ValueError("invalid_response")
    dust = None
    try:
        dust_params = urlencode({"latitude": lat, "longitude": lon, "current": "dust", "timezone": "Africa/Cairo"}, safe=",")
        dust_data = fetch_json(f"https://air-quality-api.open-meteo.com/v1/air-quality?{dust_params}")
        dust = number((dust_data.get("current") or {}).get("dust"))
    except (URLError, TimeoutError, OSError, json.JSONDecodeError, ValueError):
        dust = None
    return {"ok": True, "kind": "live", "date": current.get("time", "")[:10], "source": "Open-Meteo",
            "timezone": data.get("timezone", "Africa/Cairo"),
            "current": {"time": current.get("time"), "temperature": values[0], "cloud": values[1],
                        "wind": values[2], "rain": values[3], "dust": dust}}


if __name__ == "__main__":
    print("SunPath running at http://localhost:8000")
    ThreadingHTTPServer(("", 8000), NoCacheHandler).serve_forever()
