import * as THREE from 'three';

const DUST_TINT = new THREE.Color(0xc49a6c);
const WARM_TINT = new THREE.Color(0xffb37a);
const COOL_TINT = new THREE.Color(0x9fc4d8);
const clamp = THREE.MathUtils.clamp;

// Lightweight scene feedback for cloud, rain, dust, wind and temperature.
// Sizes scale with span; span=220 reproduces the Phase 2 values exactly.
export function createWeatherEffects(scene, { center = [22, 0, 0], span = 220 } = {}) {
  const cx = center[0], cz = center[2];
  const k = span / 220, particleScale = Math.max(1, Math.min(k, 2.2));
  const random = (min, max) => min + Math.random() * (max - min);
  const cloudMaterial = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, transparent: true, opacity: 0, depthWrite: false });
  const cloudGeometry = new THREE.SphereGeometry(1, 10, 7);
  const clouds = new THREE.Group();
  const puffs = [];
  const cloudCount = Math.round(14 * particleScale);
  const cloudMesh = new THREE.InstancedMesh(cloudGeometry, cloudMaterial, cloudCount);
  cloudMesh.name = 'Cloud puffs';
  const cloudDummy = new THREE.Object3D();
  for (let i = 0; i < cloudCount; i++) {
    const sx = random(18, 38) * k, sy = random(5, 10) * k, sz = random(14, 28) * k;
    const puff = { x: cx + random(-span, span), y: random(105, 155) * k, z: cz + random(-span, span), sx, sy, sz };
    cloudDummy.position.set(puff.x, puff.y, puff.z);
    cloudDummy.scale.set(sx, sy, sz);
    cloudDummy.updateMatrix();
    cloudMesh.setMatrixAt(i, cloudDummy.matrix);
    puffs.push(puff);
  }
  cloudMesh.instanceMatrix.needsUpdate = true;
  cloudMesh.computeBoundingSphere();
  clouds.add(cloudMesh);
  clouds.visible = false;
  scene.add(clouds);

  const dropCount = Math.round(700 * particleScale), rainArray = new Float32Array(dropCount * 6);
  const drops = Array.from({ length: dropCount }, () => ({
    x: cx + random(-span / 2, span / 2), y: random(0, 95 * k), z: cz + random(-span / 2, span / 2),
    len: random(1.4, 3.2) * Math.min(k, 2.5), speed: random(28, 42),
  }));
  const rainGeometry = new THREE.BufferGeometry();
  rainGeometry.setAttribute('position', new THREE.BufferAttribute(rainArray, 3));
  const rain = new THREE.LineSegments(rainGeometry, new THREE.LineBasicMaterial({ color: 0xb7ddec, transparent: true, opacity: .6, depthWrite: false }));
  rain.frustumCulled = false; rain.visible = false; scene.add(rain);

  const dustCount = Math.round(550 * particleScale), dustArray = new Float32Array(dustCount * 3);
  for (let i = 0; i < dustCount; i++) {
    dustArray[i * 3] = cx + random(-span / 2, span / 2);
    dustArray[i * 3 + 1] = random(.5, 48) * k;
    dustArray[i * 3 + 2] = cz + random(-span / 2, span / 2);
  }
  const dust = new THREE.Points(new THREE.BufferGeometry(), new THREE.PointsMaterial({ color: 0xd8b98a, size: .9 * Math.max(1, Math.min(k, 4)), transparent: true, opacity: 0, depthWrite: false }));
  dust.geometry.setAttribute('position', new THREE.BufferAttribute(dustArray, 3));
  const dustPositions = dust.geometry.attributes.position;
  dust.frustumCulled = false; dust.visible = false; scene.add(dust);

  function update(weather = {}, dt = 0) {
    const cloud = clamp((weather.cloud || 0) / 100, 0, 1);
    const rainRate = Math.max(0, weather.rain || 0);
    const wind = weather.wind || 0;
    const dustUg = Math.max(0, weather.dustUgM3 || 0);
    const dustAmount = clamp(dustUg / 600, 0, 1);
    const temperature = weather.temperature ?? 25;

    clouds.visible = cloud > .04;
    cloudMaterial.opacity = cloud * .58;
    cloudMaterial.color.setRGB(1 - cloud * .28, 1 - cloud * .26, 1 - cloud * .22);
    if (clouds.visible) {
      for (let i = 0; i < puffs.length; i++) {
        const puff = puffs[i];
        puff.x += wind * .08 * k * dt;
        if (puff.x > cx + span) puff.x = cx - span;
        cloudDummy.position.set(puff.x, puff.y, puff.z);
        cloudDummy.scale.set(puff.sx, puff.sy, puff.sz);
        cloudDummy.updateMatrix();
        cloudMesh.setMatrixAt(i, cloudDummy.matrix);
      }
      cloudMesh.instanceMatrix.needsUpdate = true;
    }

    rain.visible = rainRate > .05;
    if (rain.visible) {
      for (let i = 0; i < dropCount; i++) {
        const d = drops[i];
        d.y -= d.speed * dt;
        d.x += wind * .45 * dt;
        if (d.y < 0) { d.y = random(75, 100) * k; d.x = cx + random(-span / 2, span / 2); d.z = cz + random(-span / 2, span / 2); }
        if (d.x > cx + span / 2) d.x = cx - span / 2;
        const j = i * 6, slant = wind * .015 * k;
        rainArray[j] = d.x; rainArray[j + 1] = d.y; rainArray[j + 2] = d.z;
        rainArray[j + 3] = d.x + slant; rainArray[j + 4] = d.y + d.len; rainArray[j + 5] = d.z;
      }
      rain.geometry.attributes.position.needsUpdate = true;
      rain.material.opacity = Math.min(.85, .35 + rainRate * .12);
    }

    dust.visible = dustAmount > .04;
    if (dust.visible) {
      for (let i = 0; i < dustCount; i++) {
        let x = dustArray[i * 3] + (wind * .35 + 2) * k * dt;
        if (x > cx + span / 2) x = cx - span / 2;
        dustArray[i * 3] = x;
      }
      dustPositions.needsUpdate = true;
      dust.material.opacity = Math.min(.75, .25 + dustAmount * .5);
    }

    const fog = scene.fog, fogScale = k;
    if (fog) {
      if (dustAmount > .08) { fog.near = 90 * fogScale; fog.far = 290 * fogScale; }
      else if (rainRate > .05 || cloud > .6) { fog.near = 250 * fogScale; fog.far = 540 * fogScale; }
      else if (wind > 30) { fog.near = 130 * fogScale; fog.far = 340 * fogScale; }
      else { fog.near = 330 * fogScale; fog.far = 760 * fogScale; }
      if (dustAmount > 0) fog.color.lerp(DUST_TINT, dustAmount * .45);
      if (temperature > 30) fog.color.lerp(WARM_TINT, clamp((temperature - 30) / 35, 0, .16));
      if (temperature < 16) fog.color.lerp(COOL_TINT, clamp((16 - temperature) / 30, 0, .14));
    }
    if (scene.background) {
      if (dustAmount > 0) scene.background.lerp(DUST_TINT, dustAmount * .22);
      if (temperature > 30) scene.background.lerp(WARM_TINT, clamp((temperature - 30) / 40, 0, .12));
      if (temperature < 16) scene.background.lerp(COOL_TINT, clamp((16 - temperature) / 35, 0, .12));
    }
  }

  return { update, clouds, cloudMesh, rain, dust, cloudMaterial, rainMaterial: rain.material, dustMaterial: dust.material };
}
