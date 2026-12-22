# Task 4 – Sun path and lighting (`js/sun.js`)

Study notes for the project discussion.

## 1. What the task does

Every frame, `main.js` calls `sun.update(month, hour)`. sun.js then does four things:

1. It works out where the real sun is in Cairo's sky for that month and hour (the math).
2. It moves a `DirectionalLight` (casts the building shadows) and a yellow sphere there.
3. It dims the light and makes it orange when the sun is low, and turns it off below the horizon.
4. It changes the sky colour: blue at day, orange at dusk, dark blue at night.

`getDirection()` gives Task 5 (panels) a unit vector pointing from the ground to the sun.
Panels cast a ray along that vector. If the ray hits a building, the panel is in shade.

## 2. Scene axes (memorize this)

| Axis | Direction |
|---|---|
| +Y | up |
| -Z | north |
| +Z | south |
| +X | east |
| -X | west |

## 3. The astronomy, step by step

Two angles describe a point in the sky:

- **Altitude**: how high the sun is above the horizon. 0° = on the horizon, 90° = straight up, negative = night.
- **Azimuth**: compass direction, measured from north, clockwise. 90° = east, 180° = south, 270° = west.

To find them we need three inputs.

### a) Latitude φ = 30.04° (Cairo)
Cairo is north of the tropics, so at noon the sun is always to the **south**.

### b) Declination δ: where the sun is this time of year
Earth is tilted 23.45°. Over a year, the sun moves between 23.45° north of the equator (June) and 23.45° south (December).

```
day = round(30.42 * (month - 1) + 15)               // middle of the month
δ   = 23.45° * sin( 360/365 * (284 + day) )          // Cooper's formula
```
- June: δ ≈ +23.4° (summer: sun high, long days)
- March / September: δ ≈ 0 (equinox)
- December: δ ≈ -23.4° (winter: sun low, short days)

### c) Hour angle H: time of day as an angle
Earth turns 360° in 24 h, which is **15° per hour**.
```
H = 15° * (hour - 12)
```
- 12:00 gives H = 0 (solar noon, highest sun)
- 09:00 gives H = -45° (morning)
- 15:00 gives H = +45° (afternoon)

### d) From φ, δ, H to a direction
These formulas rotate the sun's position from Earth's frame into our local frame (up / east / north):
```
up    = sinφ·sinδ + cosφ·cosδ·cosH
east  = -cosδ·sinH
north = cosφ·sinδ - sinφ·cosδ·cosH

altitude = asin(up)
azimuth  = atan2(east, north)     (then wrapped into 0°..360°)
```
- `up` is the standard altitude equation from solar-energy textbooks.
- Morning (H < 0) gives east > 0, so the sun is in the east. Afternoon gives east < 0, so the sun is in the west.
- `atan2` is used instead of `acos` because it finds the correct quadrant on its own (east or west side).

### e) Convert to a Three.js vector
```
x =  cos(alt) · sin(az)    // east
y =  sin(alt)              // up
z = -cos(alt) · cos(az)    // minus sign because north is -Z
```
Its length is always 1, so it is a unit vector.

### Quick sanity numbers (you can be asked these)
At noon, altitude = 90° - φ + δ.
- June: 90 - 30.04 + 23.45 ≈ **83.4°** (almost overhead, very short shadows)
- December: 90 - 30.04 - 23.45 ≈ **36.5°** (long shadows)
- Equinox: ≈ **60°**

`tests/sun.test.html` checks these and 5 more facts.
To run it, start `python server.py` and open http://localhost:8000/tests/sun.test.html. All lines should say PASS.

Limitation: `hour` is **solar time**, not clock time. Real Cairo clock time differs by a few minutes, plus one hour during summer daylight saving. We ignore that difference on purpose.

## 4. The graphics part

| Code | What it is | Why |
|---|---|---|
| `DirectionalLight(color, 3)` | Parallel light rays | The sun is very far away, so its rays are parallel. That is why we use a directional light, not a point light |
| `sunLight.position = direction * 100` | Light placed 100 units toward the sun | For a directional light only the **direction** from position to target matters. The distance is used only by the shadow camera |
| `sunLight.target` at (0,0,0) | Where the light points | The city centre |
| `castShadow = true` | Turns on shadow mapping for this light | Buildings also need `castShadow` and the ground needs `receiveShadow` (done in city.js). The renderer needs `shadowMap.enabled` (done in main.js) |
| `shadow.mapSize 2048` | Resolution of the shadow texture | Higher gives sharper shadow edges but is slower |
| `shadow.camera` left/right/top/bottom = ±85 | Orthographic box the shadow map is drawn from | The ground is 120×120. Its half-diagonal is 60·√2 ≈ 85, so the box covers the city from every sun angle. Anything outside the box gets **no shadow** |
| `near 1`, `far 200` | Depth range of that box | The light is 100 away, and the city reaches up to 85 past the centre |
| `shadow.bias`, `normalBias` | Small offsets | Remove "shadow acne" (striped self-shadow on lit walls) |
| `HemisphereLight(sky, ground)` | Fill light: blue from above, sand colour from below | Shaded sides look dim but not pure black, like real sky light and ground bounce |
| `MeshBasicMaterial` sphere | The visible sun | Basic material **ignores lights**, so the sphere always looks bright |

### How shadow mapping works (a likely question)
1. **Pass 1:** Three.js renders the scene from the light's point of view and saves only the depth: how far the nearest object is in each pixel. This is the shadow map.
2. **Pass 2:** the normal render. For each pixel it checks: "is something closer to the light than me in the shadow map?" If yes, the pixel is in shadow.

That is why the shadow camera box must contain the whole city.

### Day / night behaviour in `update()`
- `daylight = clamp(altitude / 10°, 0, 1)` is 0 below the horizon and rises smoothly to 1 at 10° altitude. It scales the sun intensity, so there is no sudden on/off at sunrise.
- Light colour mixes from orange (low sun) to white (sun ≥ 30°) with `lerpColors`. Low sunlight crosses more atmosphere, which scatters blue light.
- Sky light intensity is `0.2 + 0.8 * daylight`. A little light stays at night, so the city is still visible.
- The sun sphere is hidden when altitude < 0.
- Sky colour: dusk to blue (0° to 15°) and dusk to night (0° to -6°).

## 5. "Change this and show me" experiments

| TA asks | Change | What you see |
|---|---|---|
| Move the city to the equator | `CAIRO_LATITUDE = 0` | Noon sun almost overhead all year, very short shadows |
| Move the city to London | `CAIRO_LATITUDE = 51.5` | Low sun, long shadows, December noon only ~15° |
| Move it to the southern hemisphere | `CAIRO_LATITUDE = -30` | Noon sun is in the **north**; shadows point south |
| No Earth tilt | `AXIAL_TILT = 0` | Every month looks the same (no seasons) |
| Make shadows pixelated | `mapSize.set(256, 256)` | Blocky, jagged shadow edges |
| Shrink the shadow box | `SHADOW_HALF_SIZE = 20` | Only the centre buildings cast shadows; the outer ones don't |
| Remove the bias | `shadow.bias = 0` and `normalBias = 0` | Striped "acne" on the lit walls |
| No fill light | Comment out `scene.add(skyLight)` | Shadowed sides go almost black |
| Sun ignoring light? | Change sphere to `MeshStandardMaterial` | The sphere gets lit from one side and stops glowing |
| Sun moves the wrong way | Remove the `-` in `z = -cos(alt)·cos(az)` | North and south swap: noon sun appears in the north |
| Faster time | `HOURS_PER_SECOND` in ui.js | The sun crosses the sky faster |

## 6. Note for Task 5 (Wessam)

`getDirection()` still returns a vector at night, but then `y < 0` (it points below the ground).
Panels should give **0 power when `sunDir.y <= 0`**.
Otherwise a ray toward the ground hits nothing (the ground is not in `obstacles`), and the panel would count as sunlit.
