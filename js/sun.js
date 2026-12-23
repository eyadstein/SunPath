import * as THREE from 'three';
export const CAIRO = { latitude: 30.0444, longitude: 31.2357 };
const RAD = Math.PI / 180;
const MONTH_STARTS = [0, 31, 59, 90, 120, 151, 181, 212, 243, 273, 304, 334];
const SYNODIC_MONTH = 29.530588853;
const NEW_MOON_EPOCH = Date.UTC(2000, 0, 6, 18, 14);
const SKY_DAY = new THREE.Color(0x87ceeb);
const SKY_DUSK = new THREE.Color(0xf4a261);
const SKY_NIGHT = new THREE.Color(0x16305a);
const LIGHT_LOW = new THREE.Color(0xffa860); // low sun shines through more air
const LIGHT_HIGH = new THREE.Color(0xfff6e5);

const dayIndex = (month, dayOfMonth = 15) => MONTH_STARTS[Math.max(1, Math.min(12, month)) - 1] + Math.max(1, Math.min(31, dayOfMonth));

function positionForDay(day, hour, latitude) {
  const declination = 23.44 * RAD * Math.sin((360 * RAD / 365) * (day - 81));
  const phi = latitude * RAD, hourAngle = (hour - 12) * 15 * RAD;
  const up = Math.sin(phi) * Math.sin(declination) + Math.cos(phi) * Math.cos(declination) * Math.cos(hourAngle);
  const east = -Math.cos(declination) * Math.sin(hourAngle);
  const north = Math.cos(phi) * Math.sin(declination) - Math.sin(phi) * Math.cos(declination) * Math.cos(hourAngle);
  return { altitude: Math.asin(THREE.MathUtils.clamp(up, -1, 1)), azimuth: (Math.atan2(east, north) + Math.PI * 2) % (Math.PI * 2) };
}

/** Deterministic local-solar-clock geometry; it is not a replacement for a site survey. */
export function sunPosition(month, hour, latitude = CAIRO.latitude, dayOfMonth = 15) {
  return positionForDay(dayIndex(month, dayOfMonth), hour, latitude);
}
export function daylightHours(month, dayOfMonth = 15, latitude = CAIRO.latitude) {
  const day = dayIndex(month, dayOfMonth);
  const declination = 23.44 * RAD * Math.sin((360 * RAD / 365) * (day - 81));
  const argument = -Math.tan(latitude * RAD) * Math.tan(declination);
  if (argument >= 1) return 0;
  if (argument <= -1) return 24;
  return 2 * Math.acos(argument) / RAD / 15;
}

/** Synodic lunar phase: 0 new, 0.25 first quarter, 0.5 full, 0.75 last quarter. */
export function moonPhase(dayOfYear, year = 2026) {
  const day = Math.max(1, Math.min(365, Math.round(dayOfYear)));
  const utcNoon = Date.UTC(year, 0, 1) + (day - 1) * 86400000 + 12 * 3600000;
  const ageDays = (((utcNoon - NEW_MOON_EPOCH) / 86400000) % SYNODIC_MONTH + SYNODIC_MONTH) % SYNODIC_MONTH;
  const phase = ageDays / SYNODIC_MONTH;
  return {
    phase, ageDays, waxing: phase < .5,
    illumination: (1 - Math.cos(2 * Math.PI * phase)) / 2,
  };
}

/** Approximate moon direction: the moon lags the sun by the current phase. */
export function moonDirection(dayOfYear, hour, latitude = CAIRO.latitude, year = 2026) {
  const { phase, illumination } = moonPhase(dayOfYear, year);
  const pos = positionForDay(dayOfYear, hour - phase * 24, latitude);
  const cosAlt = Math.cos(pos.altitude);
  return {
    x: Math.sin(pos.azimuth) * cosAlt, y: Math.sin(pos.altitude), z: -Math.cos(pos.azimuth) * cosAlt,
    altitude: pos.altitude, azimuth: pos.azimuth, phase, illumination,
  };
}

function paintMoon(canvas, phase) {
  const size = canvas.width, ctx = canvas.getContext('2d');
  const image = ctx.createImageData(size, size), data = image.data;
  const R = size * .46, cx = size / 2, cy = size / 2;
  const cosPhase = Math.cos(2 * Math.PI * phase), waxing = phase <= .5;
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const i = (y * size + x) * 4;
    const nx = (x - cx) / R, ny = (y - cy) / R, r2 = nx * nx + ny * ny;
    if (r2 > 1) { data[i + 3] = 0; continue; }
    const term = cosPhase * Math.sqrt(Math.max(0, 1 - ny * ny));
    const lit = waxing ? nx > term : nx < -term;
    const crater = Math.sin(x * 12.9898 + y * 78.233) * .5 + .5;
    if (lit) {
      const shade = 226 + crater * 20;
      data[i] = shade; data[i + 1] = shade + 4; data[i + 2] = shade + 10; data[i + 3] = 255;
    } else {
      data[i] = 23; data[i + 1] = 31; data[i + 2] = 44; data[i + 3] = 185;
    }
  }
  ctx.clearRect(0, 0, size, size);
  ctx.putImageData(image, 0, 0);
}

export function createSun(scene, nightLights = [], { center = new THREE.Vector3(), shadowSpan = 1600 } = {}) {
  const direction = new THREE.Vector3(), light = new THREE.DirectionalLight(LIGHT_HIGH, 3.2);
  const lightDistance = 2600;
  light.castShadow = true; light.shadow.mapSize.set(2048, 2048);
  Object.assign(light.shadow.camera, { left: -shadowSpan, right: shadowSpan, top: shadowSpan, bottom: -shadowSpan, near: 100, far: 6000 });
  light.shadow.camera.updateProjectionMatrix();
  // Origin task4 tuning: bias removes shadow acne, normalBias keeps grazing faces lit.
  light.shadow.bias = -0.0005;
  light.shadow.normalBias = 0.05;
  light.target.position.copy(center); scene.add(light.target);
  const hemi = new THREE.HemisphereLight(0x8dc4d9, 0x332317, 1.35);
  const ambient = new THREE.AmbientLight(0xffffff, .28);
  scene.add(light, hemi, ambient);
  const sun = new THREE.Mesh(new THREE.SphereGeometry(18, 20, 20), new THREE.MeshBasicMaterial({ color: 0xfff1bf })); scene.add(sun);

  const moonCanvas = document.createElement('canvas');
  moonCanvas.width = moonCanvas.height = 128;
  const moonTexture = new THREE.CanvasTexture(moonCanvas);
  moonTexture.colorSpace = THREE.SRGBColorSpace;
  const moon = new THREE.Sprite(new THREE.SpriteMaterial({ map: moonTexture, transparent: true, depthWrite: false, fog: false }));
  moon.scale.set(150, 150, 1); scene.add(moon);

  const starPositions = new Float32Array(360 * 3);
  for (let i = 0; i < 360; i++) { const y = Math.random() * .92 + .08, angle = Math.random() * Math.PI * 2, radius = 4500; starPositions[i * 3] = Math.cos(angle) * radius * Math.sqrt(1 - y * y); starPositions[i * 3 + 1] = radius * y; starPositions[i * 3 + 2] = Math.sin(angle) * radius * Math.sqrt(1 - y * y); }
  const starGeometry = new THREE.BufferGeometry(); starGeometry.setAttribute('position', new THREE.BufferAttribute(starPositions, 3));
  const stars = new THREE.Points(starGeometry, new THREE.PointsMaterial({ color: 0xe8efff, size: 16, transparent: true, opacity: 0, depthWrite: false })); stars.position.copy(center); scene.add(stars);
  const moonLight = new THREE.DirectionalLight(0x8299c2, 0); moonLight.target.position.copy(center); scene.add(moonLight, moonLight.target);
  // Fixed bluish fill so building faces and streets stay readable after sunset; no shadows.
  const nightFill = new THREE.DirectionalLight(0x9bb6e8, 0);
  nightFill.position.copy(center).add(new THREE.Vector3(-900, 1400, 1100));
  nightFill.target.position.copy(center); scene.add(nightFill, nightFill.target);

  let position = sunPosition(6, 12);
  let moonInfo = { phase: moonPhase(172, 2026).phase, illumination: moonPhase(172, 2026).illumination, visible: false, x: 0, y: 0, z: 0 };
  const moonVec = new THREE.Vector3();
  let paintedPhase = -1;
  paintMoon(moonCanvas, moonInfo.phase);
  moonTexture.needsUpdate = true;

  return {
    update(month, hour, dayOfMonth = 15, weather = {}, year = 2026) {
      position = sunPosition(month, hour, CAIRO.latitude, dayOfMonth); const alt = position.altitude;
      direction.set(Math.sin(position.azimuth) * Math.cos(alt), Math.sin(alt), -Math.cos(position.azimuth) * Math.cos(alt)).normalize();
      light.position.copy(center).addScaledVector(direction, lightDistance); sun.position.copy(center).addScaledVector(direction, 2450);
      const altDeg = alt / RAD;
      const daylight = THREE.MathUtils.smoothstep(position.altitude, -.12, .2);
      const cloud = THREE.MathUtils.clamp((weather.cloud || 0) / 100, 0, 1);
      const cloudDim = 1 - .55 * cloud;
      const dustDim = 1 - .65 * THREE.MathUtils.clamp(weather.dust || 0, 0, .35);
      const rainDim = 1 - Math.min(.2, (weather.rain || 0) * .04);
      light.intensity = 3.2 * daylight * cloudDim * dustDim * rainDim; sun.visible = position.altitude > -.08;
      light.color.lerpColors(LIGHT_LOW, LIGHT_HIGH, THREE.MathUtils.clamp(altDeg / 30, 0, 1));
      hemi.intensity = 1.35 * (.5 + .5 * daylight) * (1 - .18 * cloud);
      ambient.intensity = .28 * (.75 + .25 * daylight) * (1 + .25 * cloud);

      const day = dayIndex(month, dayOfMonth);
      const lunar = moonDirection(day, hour, CAIRO.latitude, year);
      moonVec.set(lunar.x, lunar.y, lunar.z);
      const darkness = 1 - daylight;
      moon.position.copy(center).addScaledVector(moonVec, 2400);
      moon.material.opacity = lunar.y > 0 ? (.25 + .75 * darkness) : 0;
      moon.visible = lunar.y > 0 && moon.material.opacity > .05;
      if (Math.abs(lunar.phase - paintedPhase) > .004) {
        paintMoon(moonCanvas, lunar.phase);
        moonTexture.needsUpdate = true;
        paintedPhase = lunar.phase;
      }
      moon.material.rotation = lunar.waxing ? -.35 : .35;
      moonLight.position.copy(center).addScaledVector(moonVec, 2400);
      moonLight.intensity = 1.4 * darkness * lunar.illumination * THREE.MathUtils.clamp(lunar.y * 2, 0, 1);
      nightFill.intensity = .85 * darkness * (1 - .25 * cloud);
      moonInfo = {
        phase: lunar.phase, illumination: lunar.illumination, visible: moon.visible,
        x: lunar.x, y: lunar.y, z: lunar.z, altitude: lunar.altitude,
      };
      stars.material.opacity = darkness * .9 * (1 - cloud * .8);
      for (const item of nightLights) {
        const glowOpacity = item.material?.userData?.nightOpacity ?? item.userData?.nightOpacity;
        if (item.isLight) item.intensity = darkness * 42;
        else if (glowOpacity != null) {
          if (item.material.transparent !== true) item.material.transparent = true;
          item.material.opacity = glowOpacity * darkness;
          item.material.needsUpdate = false;
        } else if (item.material?.emissive) item.material.emissive.setHex(darkness > .2 ? 0xffc66e : 0x100800);
      }
      // Origin sky blending: night -> dusk at the horizon -> blue daylight.
      if (altDeg < 0) scene.background?.lerpColors(SKY_DUSK, SKY_NIGHT, THREE.MathUtils.clamp(-altDeg / 6, 0, 1));
      else scene.background?.lerpColors(SKY_DUSK, SKY_DAY, THREE.MathUtils.clamp(altDeg / 15, 0, 1));
      if (scene.fog) scene.fog.color.copy(scene.background);
      return { darkness, altitude: position.altitude, daylight };
    },
    setShadows(enabled) { light.castShadow = !!enabled; },
    getDirection: () => direction, getPosition: () => position,
    getMoonInfo: () => moonInfo, moonMesh: moon,
  };
}
