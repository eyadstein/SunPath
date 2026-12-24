"""Generate illustrative Phase 12 data (infill, open spaces, Al Ahly Gezira site, districts).

Deterministic: rerunning produces the same js/extra-data.js. Raw OSM data in
js/cairo-data.js is never modified; the two OSM buildings overlapping the club
polygon are excluded from the effective building set instead.
"""
import json
import math
import random

ORIGIN = (30.0444, 31.2357)
MLAT = 110540
MLON = 111320 * math.cos(math.radians(ORIGIN[0]))


def pr(lat, lon):
    return ((lon - ORIGIN[1]) * MLON, -(lat - ORIGIN[0]) * MLAT)


def unpr(x, z):
    return (ORIGIN[0] - z / MLAT, ORIGIN[1] + x / MLON)


def rad(deg):
    return deg * math.pi / 180


def rect_corners(cx, cz, w, d, deg):
    t = rad(deg)
    ux, uz = math.cos(t), -math.sin(t)
    vx, vz = math.sin(t), math.cos(t)
    return [[cx + ux * sx * w / 2 + vx * sz * d / 2, cz + uz * sx * w / 2 + vz * sz * d / 2]
            for sx, sz in [(-1, -1), (1, -1), (1, 1), (-1, 1)]]


def orient(a, b, c):
    return (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])


def point_seg(p, a, b):
    dx, dz = b[0] - a[0], b[1] - a[1]
    l2 = dx * dx + dz * dz
    t = 0 if l2 == 0 else max(0, min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dz) / l2))
    return math.hypot(p[0] - (a[0] + t * dx), p[1] - (a[1] + t * dz))


def seg_intersect(a, b, c, d):
    o1, o2, o3, o4 = orient(a, b, c), orient(a, b, d), orient(c, d, a), orient(c, d, b)
    if o1 * o2 < 0 and o3 * o4 < 0:
        return True

    def on(p, q, r):
        return abs(orient(p, q, r)) < 1e-9 and min(p[0], q[0]) - 1e-9 <= r[0] <= max(p[0], q[0]) + 1e-9 \
            and min(p[1], q[1]) - 1e-9 <= r[1] <= max(p[1], q[1]) + 1e-9
    return on(a, b, c) or on(a, b, d) or on(c, d, a) or on(c, d, b)


def seg_dist(a, b, c, d):
    if seg_intersect(a, b, c, d):
        return 0
    return min(point_seg(a, c, d), point_seg(b, c, d), point_seg(c, a, b), point_seg(d, a, b))


def point_in_poly(p, poly):
    inside = False
    j = len(poly) - 1
    for i in range(len(poly)):
        xi, zi = poly[i]
        xj, zj = poly[j]
        if (zi > p[1]) != (zj > p[1]):
            x = (xj - xi) * (p[1] - zi) / (zj - zi) + xi
            if p[0] < x:
                inside = not inside
        j = i
    return inside


def point_in_convex(p, poly):
    sign = 0
    for i in range(len(poly)):
        c = orient(poly[i], poly[(i + 1) % len(poly)], p)
        if abs(c) < 1e-9:
            continue
        s = 1 if c > 0 else -1
        if not sign:
            sign = s
        elif s != sign:
            return False
    return True


def rect_poly_dist(r, poly, closed=True):
    edges = [(poly[i], poly[(i + 1) % len(poly)]) for i in range(len(poly))]
    if not closed:
        edges.pop()
    for p in poly:
        if point_in_convex(p, r):
            return 0
    for p in r:
        if closed and point_in_poly(p, poly):
            return 0
    best = float('inf')
    redges = [(r[i], r[(i + 1) % len(r)]) for i in range(len(r))]
    for a, b in edges:
        for c, d in redges:
            best = min(best, seg_dist(a, b, c, d))
    return best


def rect_rect_dist(r1, r2):
    return rect_poly_dist(r1, r2)


def polyline_rect_dist(run, r):
    best = float('inf')
    for i in range(len(run) - 1):
        best = min(best, rect_poly_dist(r, [run[i], run[i + 1]], False))
    return best


def bbox(r):
    return (min(p[0] for p in r), min(p[1] for p in r), max(p[0] for p in r), max(p[1] for p in r))


def boxes_apart(a, b, pad=0):
    return a[2] + pad <= b[0] or b[2] + pad <= a[0] or a[3] + pad <= b[1] or b[3] + pad <= a[1]


def sat_gap(c1, w1, d1, r1, c2, w2, d2, r2):
    """Minimum separation along the four rectangle axes (<= 0 means overlapping)."""
    corners1 = rect_corners(c1[0], c1[1], w1, d1, r1)
    corners2 = rect_corners(c2[0], c2[1], w2, d2, r2)
    axes = []
    for r, w, d, deg in [(corners1, w1, d1, r1), (corners2, w2, d2, r2)]:
        t = rad(deg)
        axes.append((math.cos(t), -math.sin(t)))
        axes.append((math.sin(t), math.cos(t)))
    gap = -float('inf')
    for ax, az in axes:
        p1 = [x * ax + z * az for x, z in corners1]
        p2 = [x * ax + z * az for x, z in corners2]
        gap = max(gap, max(min(p2) - max(p1), min(p1) - max(p2)))
    return gap


def load_raw():
    raw = open('js/cairo-data.js', encoding='utf-8').read()
    return json.loads(raw[raw.index('{'):raw.rindex('}') + 1])


CLUB_RING = [
    (31.2203134, 30.0458604), (31.2207768, 30.044419), (31.220897, 30.0442555),
    (31.2231092, 30.0438213), (31.2234826, 30.0437492), (31.2239129, 30.0436635),
    (31.2243669, 30.0442892), (31.2247432, 30.0454213), (31.2236802, 30.0458219),
    (31.2235333, 30.0457243), (31.2231769, 30.0460591), (31.2225394, 30.0458278),
    (31.2224716, 30.0457954), (31.2221931, 30.0456969), (31.2216835, 30.0456975),
    (31.2212832, 30.0456301), (31.2211545, 30.0456449), (31.2210617, 30.0459831),
    (31.2203134, 30.0458604),
]
EXCLUDED = ['767933362', '767933382']


def build_club(data):
    poly = [pr(lat, lon) for lon, lat in CLUB_RING]
    cx = sum(p[0] for p in poly) / len(poly)
    cz = sum(p[1] for p in poly) / len(poly)
    placed = []
    features = []

    def inside(cx_, cz_, w, d, rot, margin):
        c = rect_corners(cx_, cz_, w, d, rot)
        return all(point_in_poly(p, poly) and min(point_seg(p, poly[i], poly[(i + 1) % len(poly)]) for i in range(len(poly))) >= margin for p in c)

    def place(kind, name, w, d, margin, rots, anchor, search_step=3, extra=None):
        best = None
        for rot in rots:
            for x in range(-1482, -1055, search_step):
                for z in range(-184, 82, search_step):
                    if not inside(x, z, w, d, rot, margin):
                        continue
                    if any(sat_gap((x, z), w, d, rot, (p[0], p[1]), p[2], p[3], p[4]) < 4.0 for p in placed):
                        continue
                    corners = rect_corners(x, z, w, d, rot)
                    edge = min(point_seg(p, poly[i], poly[(i + 1) % len(poly)]) for p in corners for i in range(len(poly)))
                    score = edge * 0.45 - math.hypot(x - anchor[0], z - anchor[1]) * 0.22
                    if best is None or score > best[0]:
                        best = (score, x, z, rot, edge)
        if best is None:
            return None
        _, x, z, rot, edge = best
        placed.append((x, z, w, d, rot, kind, name))
        lat, lon = unpr(x, z)
        feat = {'kind': kind, 'name': name, 'lat': round(lat, 7), 'lon': round(lon, 7),
                'w': w, 'd': d, 'rot': rot}
        if extra:
            feat.update(extra)
        features.append(feat)
        print(f'  club {kind:12s} centre=({x},{z}) rot={rot} edge={edge:.1f}')
        return feat

    place('pitch', 'Main training pitch', 100, 62, 5, range(-16, 17, 4), (-1310, -70))
    place('training', 'Training pitch', 58, 38, 4, range(-40, 41, 5), (-1170, -60))
    place('hall', 'Sports hall', 38, 24, 3, range(-40, 41, 5), (-1290, 20), extra={'h': 14})
    place('clubhouse', 'Clubhouse', 44, 20, 3, range(-40, 41, 5), (-1190, 20), extra={'h': 11})
    place('pool', 'Swimming pool', 24, 14, 2.5, range(-40, 41, 5), (-1290, -140))
    for i in range(3):
        place('court', f'Court {i + 1}', 22, 13, 2.5, range(-40, 41, 5), (-1210 - i * 10, -115))
    # Gates sit just inside the boundary where paths meet the surrounding streets.
    gate_anchors = [(-1300, -145), (-1210, 62), (-1080, -95), (-1430, -10)]
    for i, anchor in enumerate(gate_anchors):
        best = None
        for x in range(-1480, -1060, 2):
            for z in range(-180, 78, 2):
                if not inside(x, z, 8, 4, 0, 1.5):
                    continue
                edge = min(point_seg((x, z), poly[j], poly[(j + 1) % len(poly)]) for j in range(len(poly)))
                if edge > 14:
                    continue
                if any(sat_gap((x, z), 8, 4, 0, (p[0], p[1]), p[2], p[3], p[4]) < 3 for p in placed):
                    continue
                score = -math.hypot(x - anchor[0], z - anchor[1]) - abs(edge - 5) * .4
                if best is None or score > best[0]:
                    best = (score, x, z)
        if best:
            _, x, z = best
            placed.append((x, z, 8, 4, 0, 'gate', f'Gate {i + 1}'))
            lat, lon = unpr(x, z)
            features.append({'kind': 'gate', 'name': f'Gate {i + 1}', 'lat': round(lat, 7), 'lon': round(lon, 7), 'w': 8, 'd': 4, 'rot': 0, 'h': 5})

    # Trees: scattered inside the site avoiding pitches, courts, buildings and pool.
    rng = random.Random(1212)
    trees = []
    tries = 0
    while len(trees) < 42 and tries < 6000:
        tries += 1
        x = rng.uniform(-1480, -1058)
        z = rng.uniform(-182, 80)
        if not point_in_poly((x, z), poly):
            continue
        if min(point_seg((x, z), poly[i], poly[(i + 1) % len(poly)]) for i in range(len(poly))) < 4:
            continue
        if any(sat_gap((x, z), 1, 1, 0, (p[0], p[1]), p[2], p[3], p[4]) < 4 for p in placed):
            continue
        if any(math.hypot(x - t[0], z - t[1]) < 11 for t in trees):
            continue
        trees.append((x, z, round(rng.uniform(.85, 1.25), 2)))
    tree_list = []
    for x, z, scale in trees:
        lat, lon = unpr(x, z)
        tree_list.append([round(lat, 7), round(lon, 7), scale])
    return {
        'id': 'al-ahly-gezira', 'name': 'Al Ahly Sporting Club (Gezira)', 'osmType': 'way', 'osmId': 28829888,
        'source': 'OpenStreetMap way 28829888 (leisure=sports_centre)',
        'centerLat': round(unpr(cx, cz)[0], 7), 'centerLon': round(unpr(cx, cz)[1], 7),
        'ring': [[lat, lon] for lon, lat in CLUB_RING],
        'features': features, 'trees': tree_list, 'treeCount': len(tree_list),
    }


def build_districts():
    return [
        {'id': 'downtown', 'name': 'Downtown & Tahrir', 'lat': 30.0436, 'lon': 31.2385},
        {'id': 'garden-city', 'name': 'Garden City', 'lat': 30.0392, 'lon': 31.2320},
        {'id': 'bulaq', 'name': 'Bulaq', 'lat': 30.0572, 'lon': 31.2335},
        {'id': 'gezira', 'name': 'Gezira & Zamalek', 'lat': 30.0510, 'lon': 31.2230},
        {'id': 'dokki', 'name': 'Dokki & Agouza', 'lat': 30.0425, 'lon': 31.2145},
    ]


def district_for(lat, lon, districts):
    x, z = pr(lat, lon)
    best = None
    for d in districts:
        dx, dz = pr(d['lat'], d['lon'])
        dist = (x - dx) ** 2 + (z - dz) ** 2
        if best is None or dist < best[0]:
            best = (dist, d['id'])
    return best[1]


def build_all():
    data = load_raw()
    club = build_club(data)
    club_poly = [pr(f['lat'], f['lon']) for f in []]  # placeholder
    club_poly = [pr(lat, lon) for lat, lon in club['ring']]
    districts = build_districts()

    roads = [{'id': r['id'], 'name': r.get('name', ''), 'width': r['width'], 'class': r['class'],
              'runs': [[pr(lat, lon) for lat, lon in run] for run in r['runs']]}
             for r in data['roads']]
    for r in roads:
        r['boxes'] = [(bbox(run), run) for run in r['runs']]
    water = {k: [pr(lat, lon) for lat, lon in data['water'][k]] for k in ['east', 'west']}
    water_boxes = {k: (bbox(poly), poly) for k, poly in water.items()}
    parks = [{'name': p['name'], 'poly': [pr(lat, lon) for lat, lon in p['polygon']]} for p in data['parks']]
    for p in parks:
        p['box'] = bbox(p['poly'])

    existing = []
    for b in data['buildings']:
        if b['id'] in EXCLUDED:
            continue
        x, z = pr(b['lat'], b['lon'])
        r = rect_corners(x, z, b['w'], b['d'], b['rot'])
        existing.append({'id': b['id'], 'name': b['name'], 'cx': x, 'cz': z, 'w': b['w'], 'd': b['d'],
                         'rot': b['rot'], 'rect': r, 'box': bbox(r)})
    trees_lamps = [pr(lat, lon) for lat, lon, *_ in data['trees']] + [pr(lat, lon) for lat, lon in data['lamps']]

    xz = (min(p[0] for p in club_poly), min(p[1] for p in club_poly), max(p[0] for p in club_poly), max(p[1] for p in club_poly))
    win = data['window']
    wx0, wz0 = pr(win['latMax'], win['lonMin'])
    wx1, wz1 = pr(win['latMin'], win['lonMax'])
    window_box = (wx0, wz0, wx1, wz1)

    def in_water(p):
        return point_in_poly(p, water['east']) or point_in_poly(p, water['west'])

    building_list = list(existing)
    ground_extras = []

    def too_close_to_roads(rect, box, clearance):
        for r in roads:
            half = r['width'] / 2
            for rb, run in r['boxes']:
                if boxes_apart(box, rb, half + clearance + 2):
                    continue
                if polyline_rect_dist(run, rect) < half + clearance:
                    return True
        return False

    def candidate_clear(cx_, cz_, w, d, rot, kind, pad_build=1.0, pad_road=1.0, extra_ground=True):
        rect = rect_corners(cx_, cz_, w, d, rot)
        box = bbox(rect)
        if box[0] < window_box[0] + 2 or box[2] > window_box[2] - 2 or box[1] < window_box[1] + 2 or box[3] > window_box[3] - 2:
            return False
        for p in rect:
            if in_water(p):
                return False
        for wb, poly in water_boxes.values():
            if not boxes_apart(box, wb, 2):
                if rect_poly_dist(rect, poly) < 1.2:
                    return False
        if not boxes_apart(box, xz, 2) and rect_poly_dist(rect, club_poly) < 1.5:
            return False
        if any(point_in_poly(p, club_poly) for p in rect):
            return False
        for p in parks:
            if boxes_apart(box, p['box'], 1):
                continue
            if rect_poly_dist(rect, p['poly']) < .8:
                return False
        if too_close_to_roads(rect, box, pad_road + 1.6):  # pavement + kerb clearance
            return False
        for o in building_list:
            if boxes_apart(box, o['box'], pad_build):
                continue
            if rect_rect_dist(rect, o['rect']) < pad_build:
                return False
        for g in ground_extras:
            if boxes_apart(box, g['box'], 1.2):
                continue
            if sat_gap((cx_, cz_), w, d, rot, (g['cx'], g['cz']), g['w'], g['d'], g['rot']) < 1.2:
                return False
        return True

    rng = random.Random(20261223)

    # Ground open spaces first (plazas, parking, grass patches), placed in gaps.
    ground_kinds = ['lawn', 'plaza', 'parking', 'lawn', 'parking', 'lawn', 'plaza', 'lawn', 'parking', 'lawn', 'plaza', 'parking', 'lawn', 'lawn', 'parking', 'lawn']
    gi = 0
    for kind in ground_kinds:
        w = {'plaza': rng.choice([30, 34, 38]), 'parking': rng.choice([28, 32, 36]), 'lawn': rng.choice([26, 30, 34, 40])}[kind]
        d = {'plaza': rng.choice([22, 26, 30]), 'parking': rng.choice([18, 22, 26]), 'lawn': rng.choice([20, 24, 28, 32])}[kind]
        rot = rng.choice([-20, -10, 0, 10, 20, 30])
        best = None
        for _ in range(1600):
            cx_ = rng.uniform(window_box[0] + w, window_box[2] - w)
            cz_ = rng.uniform(window_box[1] + d, window_box[3] - d)
            if in_water((cx_, cz_)) or point_in_poly((cx_, cz_), club_poly):
                continue
            rect = rect_corners(cx_, cz_, w, d, rot)
            box = bbox(rect)
            if any(point_in_poly(p, club_poly) for p in rect):
                continue
            if any(math.hypot(p[0] - cx_, p[1] - cz_) < 100 for p in []) :
                pass
            # keep away from mapped trees and lamps so they do not stand in asphalt
            if any(point_in_poly(p, rect) for p in trees_lamps):
                continue
            if not candidate_clear(cx_, cz_, w, d, rot, kind, pad_build=1.6, pad_road=2.2):
                continue
            best = (cx_, cz_)
            break
        if best:
            cx_, cz_ = best
            lat, lon = unpr(cx_, cz_)
            rect = rect_corners(cx_, cz_, w, d, rot)
            ground_extras.append({'id': f'ground-{gi:02d}', 'kind': kind, 'lat': round(lat, 7), 'lon': round(lon, 7),
                                  'w': w, 'd': d, 'rot': rot, 'cx': cx_, 'cz': cz_, 'rect': rect, 'box': bbox(rect)})
            gi += 1
            print(f'  ground {kind:7s} {w}x{d} at ({cx_:.0f},{cz_:.0f}) rot {rot}')
    print('ground extras', len(ground_extras))

    # Illustrative infill: homes, shops, markets, restaurants, cafes, hotels.
    pattern = ['home', 'hotel', 'home', 'shop', 'home', 'market', 'home', 'cafe', 'home', 'restaurant',
               'home', 'shop', 'home', 'home', 'cafe', 'home', 'restaurant', 'home', 'shop', 'home',
               'home', 'market', 'home', 'home']
    quotas = {'home': 140, 'shop': 22, 'market': 8, 'cafe': 14, 'restaurant': 14, 'hotel': 12}
    dims = {
        'home': {'w': (12, 20), 'd': (10, 15), 'h': (9, 23)},
        'shop': {'w': (15, 22), 'd': (11, 15), 'h': (9, 17)},
        'cafe': {'w': (14, 20), 'd': (11, 15), 'h': (8, 13)},
        'restaurant': {'w': (15, 22), 'd': (12, 16), 'h': (9, 15)},
        'market': {'w': (20, 28), 'd': (14, 19), 'h': (8, 12)},
        'hotel': {'w': (20, 28), 'd': (15, 21), 'h': (24, 44)},
    }
    min_dims = {'home': (12, 10), 'shop': (15, 11), 'cafe': (14, 11), 'restaurant': (15, 12), 'market': (20, 14), 'hotel': (20, 15)}
    counts = {k: 0 for k in quotas}
    infill = []

    # Candidate cells: jittered grid, shuffled deterministically.
    cells = []
    step = 8.0
    for gx in range(int(window_box[0] / step), int(window_box[2] / step) + 1):
        for gz in range(int(window_box[1] / step), int(window_box[3] / step) + 1):
            cells.append((gx * step + rng.uniform(-2.5, 2.5), gz * step + rng.uniform(-2.5, 2.5)))
    rng.shuffle(cells)
    target_total = sum(quotas.values())
    pat_index = 0
    for cx_, cz_ in cells:
        if len(infill) >= target_total:
            break
        if in_water((cx_, cz_)):
            continue
        if point_in_poly((cx_, cz_), club_poly):
            continue
        if any(math.hypot(cx_ - p[0], cz_ - p[1]) < 16 for p in []):
            pass
        # nearest road gives orientation and frontage distance
        nearest = None
        for r in roads:
            half = r['width'] / 2
            bpad = half + 30
            for rb, run in r['boxes']:
                if not (rb[0] - bpad <= cx_ <= rb[2] + bpad and rb[1] - bpad <= cz_ <= rb[3] + bpad):
                    continue
                for i in range(len(run) - 1):
                    a, b = run[i], run[i + 1]
                    dseg = point_seg((cx_, cz_), a, b)
                    if nearest is None or dseg < nearest[0]:
                        dx, dz = b[0] - a[0], b[1] - a[1]
                        tl = math.hypot(dx, dz) or 1
                        nearest = (dseg, dx / tl, dz / tl, r)
        if nearest is None:
            continue
        dist, tx, tz, road = nearest
        # choose a kind with remaining quota from the repeating pattern
        kind = None
        for k in range(len(pattern)):
            cand = pattern[(pat_index + k) % len(pattern)]
            if counts[cand] < quotas[cand] and nearest[0] <= (36 if cand == 'hotel' else 70):
                kind = cand
                pat_index = (pat_index + k + 1) % len(pattern)
                break
        if kind is None:
            continue
        base_rot = math.degrees(math.atan2(-tz, tx))
        while base_rot > 90:
            base_rot -= 180
        while base_rot < -90:
            base_rot += 180
        rot = round(base_rot + rng.choice([-3, -1.5, 0, 0, 1.5, 3]))
        placed_ok = False
        for attempt in range(6):
            dm = dims[kind]
            wmin, wmax = dm['w']
            dmin, dmax = dm['d']
            if attempt < 3:
                w = rng.uniform(wmin, wmax)
                d = rng.uniform(dmin, dmax)
            else:
                w, d = min_dims[kind] if attempt == 3 else (min_dims[kind][0], min_dims[kind][1])
            w = round(w, 1)
            d = round(d, 1)
            if candidate_clear(cx_, cz_, w, d, rot, kind):
                placed_ok = True
                break
            cx2 = cx_ + rng.uniform(-2.5, 2.5)
            cz2 = cz_ + rng.uniform(-2.5, 2.5)
            if candidate_clear(cx2, cz2, w, d, rot, kind):
                cx_, cz_ = cx2, cz2
                placed_ok = True
                break
        if not placed_ok:
            continue
        hmin, hmax = dims[kind]['h']
        h = round(rng.uniform(hmin, hmax), 1)
        lat, lon = unpr(cx_, cz_)
        n = counts[kind] + 1
        display = {'home': 'apartment block', 'shop': 'shop', 'cafe': 'cafe', 'restaurant': 'restaurant',
                   'market': 'market', 'hotel': 'hotel'}[kind]
        name = f'Illustrative {display} {n:03d}'
        b = {
            'id': f'illu-{len(infill) + 1:03d}', 'name': name, 'kind': kind,
            'lat': round(lat, 7), 'lon': round(lon, 7), 'w': w, 'd': d, 'rot': rot, 'h': h,
            'heightSource': 'illustrative estimate', 'source': 'illustrative', 'approximate': True,
            'shrunk': False, 'osmId': None, 'osmMapped': False,
        }
        rect = rect_corners(cx_, cz_, w, d, rot)
        entry = {'cx': cx_, 'cz': cz_, 'w': w, 'd': d, 'rot': rot, 'rect': rect, 'box': bbox(rect)}
        building_list.append(entry)
        infill.append(b)
        counts[kind] += 1

    print('infill generated', len(infill), counts)
    for k, v in counts.items():
        print(' ', k, v)

    # Boat routes on the Nile branches (centrelines from the OSM water polygons).
    boats = [
        {'id': 'felucca', 'name': 'Felucca', 'branch': 'west', 'from': [30.0430, 31.2225], 'to': [30.0505, 31.2185], 'speed': 2.2, 'scale': 1.0},
        {'id': 'motorboat', 'name': 'Motorboat', 'branch': 'east', 'from': [30.0445, 31.2295], 'to': [30.0490, 31.2262], 'speed': 4.4, 'scale': 1.0},
        {'id': 'cruiser', 'name': 'Cruiser', 'branch': 'east', 'from': [30.0425, 31.2302], 'to': [30.0475, 31.2270], 'speed': 3.1, 'scale': 1.0},
        {'id': 'restaurant', 'name': 'Floating restaurant', 'branch': 'east', 'from': [30.0458, 31.2292], 'to': [30.0458, 31.2292], 'speed': 0.0, 'scale': 1.0},
        {'id': 'ferry', 'name': 'Ferry', 'branch': 'east', 'from': [30.0412, 31.2315], 'to': [30.0485, 31.2268], 'speed': 2.0, 'scale': 1.0},
    ]
    # Convert boat endpoints to lat/lon corresponding to branch centrelines from analysis.
    boat_paths = [
        {'id': 'felucca', 'name': 'Felucca', 'type': 'felucca', 'points': [[-1562, -100], [-1550, -40], [-1533, 0], [-1507, 100]], 'speed': 2.4, 'scale': 1.0},
        {'id': 'motorboat', 'name': 'Motorboat', 'type': 'motorboat', 'points': [[-563, 0], [-573, -100], [-567, -200], [-564, -300]], 'speed': 5.2, 'scale': 1.0},
        {'id': 'cruiser', 'name': 'Cruiser', 'type': 'cruiser', 'points': [[-597, -500], [-611, -600], [-631, -700], [-653, -800]], 'speed': 3.4, 'scale': 1.0},
        {'id': 'restaurant', 'name': 'Floating restaurant', 'type': 'restaurant', 'points': [[-530, -150], [-545, -150]], 'speed': 0.0, 'scale': 1.0},
        {'id': 'ferry', 'name': 'Ferry', 'type': 'ferry', 'points': [[-709, 500], [-668, 400], [-642, 300], [-604, 200]], 'speed': 2.2, 'scale': 1.0},
    ]
    for bp in boat_paths:
        bp['latLon'] = [[round(v, 7) for v in unpr(x, z)] for x, z in bp['points']]
    # Convert to lat/lon first so js/boats.js can project; store both for clarity.
    boat_paths = [{'id': bp['id'], 'name': bp['name'], 'type': bp['type'], 'speed': bp['speed'], 'scale': bp['scale'],
                   'points': [[round(unpr(x, z)[0], 7), round(unpr(x, z)[1], 7)] for x, z in bp['points']]}
                  for bp in boat_paths]

    for g in ground_extras:
        lat, lon = unpr(g['cx'], g['cz'])
        g['district'] = district_for(lat, lon, districts)
    for b in infill:
        b['district'] = district_for(b['lat'], b['lon'], districts)

    return {
        'CLUB': club,
        'EXCLUDED_BUILDING_IDS': EXCLUDED,
        'ILLUSTRATIVE_BUILDINGS': infill,
        'GROUND_EXTRAS': [{'id': g['id'], 'kind': g['kind'], 'lat': g['lat'], 'lon': g['lon'], 'w': g['w'], 'd': g['d'], 'rot': g['rot'], 'district': g['district']} for g in ground_extras],
        'DISTRICTS': districts,
        'BOATS': boat_paths,
    }


def main():
    extra = build_all()
    out = "// Generated by scripts/generate_extra.py (Phase 12). Do not hand-edit.\n"
    out += "import { project } from './geography.js';\n\n"
    out += "// Illustrative data are planning estimates, not OpenStreetMap features.\n"
    for key in ['CLUB', 'EXCLUDED_BUILDING_IDS', 'ILLUSTRATIVE_BUILDINGS', 'GROUND_EXTRAS', 'DISTRICTS', 'BOATS']:
        out += f"export const {key} = " + json.dumps(extra[key], ensure_ascii=False, indent=1) + ";\n\n"
    out += """
export function effectiveBuildings(raw) {
  const excluded = new Set(EXCLUDED_BUILDING_IDS.map(String));
  const osm = raw.filter(b => !excluded.has(String(b.osmId ?? b.id)));
  return [...osm, ...ILLUSTRATIVE_BUILDINGS];
}

export function districtFor(lat, lon) {
  let best = null;
  for (const district of DISTRICTS) {
    const p = project(district.lat, district.lon), q = project(lat, lon);
    const d = (p.x - q.x) ** 2 + (p.z - q.z) ** 2;
    if (!best || d < best.d) best = { d, district };
  }
  return best ? best.district : DISTRICTS[0];
}
"""
    open('js/extra-data.js', 'w', encoding='utf-8', newline='\n').write(out)
    print('wrote js/extra-data.js')
    print('buildings total', extra['ILLUSTRATIVE_BUILDINGS'].__len__())


if __name__ == '__main__':
    main()
