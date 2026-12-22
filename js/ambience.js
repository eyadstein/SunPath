import * as THREE from 'three';

function seeded(seed) {
  let s = seed >>> 0;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}

let birdAssets = null;
function getBirdAssets() {
  if (birdAssets) return birdAssets;
  const wingGeo = new THREE.PlaneGeometry(.95, .4);
  wingGeo.rotateX(-Math.PI / 2);
  birdAssets = {
    bodyGeo: new THREE.BoxGeometry(.18, .14, .62),
    beakGeo: new THREE.ConeGeometry(.07, .22, 5),
    wingGeo,
    bodyMat: new THREE.MeshStandardMaterial({ color: 0x34383d, roughness: .88 }),
    beakMat: new THREE.MeshStandardMaterial({ color: 0xb29659, roughness: .8 }),
  };
  return birdAssets;
}

function makeBird() {
  const { bodyGeo, beakGeo, wingGeo, bodyMat, beakMat } = getBirdAssets();
  const group = new THREE.Group();
  const body = new THREE.Mesh(bodyGeo, bodyMat);
  body.castShadow = true; group.add(body);
  const beak = new THREE.Mesh(beakGeo, beakMat);
  beak.rotation.x = Math.PI / 2; beak.position.z = .4; group.add(beak);
  const wings = [];
  for (const side of [-1, 1]) {
    const wing = new THREE.Group();
    const mesh = new THREE.Mesh(wingGeo, bodyMat);
    mesh.position.x = side * .55;
    mesh.castShadow = true;
    wing.add(mesh);
    wing.position.y = .02;
    group.add(wing);
    wings.push(wing);
  }
  group.scale.setScalar(2.1);
  return { group, wings };
}

function defaultAudioFactory() {
  const Ctx = typeof window !== 'undefined' && (window.AudioContext || window.webkitAudioContext);
  if (!Ctx) return null;
  const ctx = new Ctx();
  const master = ctx.createGain();
  master.gain.value = 0;
  master.connect(ctx.destination);

  // Soft filtered noise simulates distant traffic; all sound is synthesised in-browser.
  const length = Math.max(1, Math.floor(ctx.sampleRate * 2));
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  let last = 0;
  for (let i = 0; i < length; i++) {
    const white = Math.random() * 2 - 1;
    last = (last + .02 * white) / 1.02;
    data[i] = last * 3.2;
  }
  const noise = ctx.createBufferSource();
  noise.buffer = buffer; noise.loop = true;
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass'; filter.frequency.value = 420; filter.Q.value = .5;
  const noiseGain = ctx.createGain();
  noiseGain.gain.value = .5;
  noise.connect(filter); filter.connect(noiseGain); noiseGain.connect(master);
  noise.start();

  const hum = ctx.createOscillator(), humGain = ctx.createGain();
  hum.type = 'sine'; hum.frequency.value = 72; humGain.gain.value = .03;
  hum.connect(humGain); humGain.connect(master); hum.start();

  return {
    setVolume(v) { master.gain.setTargetAtTime(v * .32, ctx.currentTime, .12); },
    setEnabled(on) {
      if (on && ctx.state === 'suspended') ctx.resume().catch(() => {});
      else if (!on && ctx.state === 'running') ctx.suspend().catch(() => {});
    },
  };
}

export function createSoundscape({ audioFactory = defaultAudioFactory } = {}) {
  let enabled = false, volume = .3, audio = null, supported = true;
  const status = () => ({ enabled, volume, supported });
  function apply() {
    if (!audio) return;
    audio.setVolume(enabled ? volume : 0);
    audio.setEnabled(enabled);
  }
  function toggle() {
    if (!enabled) {
      if (!audio) {
        try { audio = audioFactory(); } catch { audio = null; }
        if (!audio) { supported = false; return status(); }
      }
      enabled = true;
      apply();
    } else {
      enabled = false;
      apply();
    }
    return status();
  }
  function setVolume(v) {
    const n = Number(v);
    volume = Number.isFinite(n) ? Math.max(0, Math.min(1, n)) : 0;
    apply();
    return volume;
  }
  function setEnabled(value) {
    if (Boolean(value) === enabled) return status();
    return toggle();
  }
  return { status, toggle, setVolume, setEnabled };
}

export function createAmbience(scene, city, { birdCount = 10 } = {}) {
  const rand = seeded(90210);
  const center = city.geography?.center || new THREE.Vector3();
  const span = city.geography?.span || { width: 600, depth: 500 };
  const dummy = new THREE.Object3D();

  function baseTransforms(mesh) {
    if (!mesh?.isInstancedMesh) return [];
    const list = [];
    for (let i = 0; i < mesh.count; i++) {
      mesh.getMatrixAt(i, dummy.matrix);
      const position = new THREE.Vector3(), quaternion = new THREE.Quaternion(), scale = new THREE.Vector3();
      dummy.matrix.decompose(position, quaternion, scale);
      list.push({ position, quaternion, scale });
    }
    return list;
  }
  const treeLeaves = city.treeMeshes?.leaves;
  const palmFronds = city.palmMeshes?.fronds;
  const treeBase = baseTransforms(treeLeaves);
  const palmBase = baseTransforms(palmFronds);

  const birds = [];
  for (let i = 0; i < birdCount; i++) {
    const built = makeBird();
    const spread = Math.min(span.width, span.depth) * .22;
    const bird = {
      ...built,
      cx: center.x + (rand() - .5) * spread * 2,
      cz: center.z + (rand() - .5) * spread * 2,
      radius: 42 + rand() * 85,
      height: 58 + rand() * 55,
      speed: (.05 + rand() * .05) * (rand() < .5 ? -1 : 1),
      phase: rand() * Math.PI * 2,
      flap: 5.5 + rand() * 3,
    };
    built.group.userData.bird = true;
    scene.add(built.group);
    birds.push(bird);
  }

  function placeBird(bird, time) {
    const angle = bird.phase + time * bird.speed;
    const x = bird.cx + Math.cos(angle) * bird.radius;
    const z = bird.cz + Math.sin(angle) * bird.radius;
    bird.group.position.set(x, bird.height + Math.sin(time * .6 + bird.phase) * 3.5, z);
    const dx = -Math.sin(angle) * bird.speed, dz = Math.cos(angle) * bird.speed;
    bird.group.rotation.y = Math.atan2(dx, dz);
    const flap = Math.sin(time * bird.flap + bird.phase) * .55;
    bird.wings[0].rotation.z = flap;
    bird.wings[1].rotation.z = -flap;
  }

  let time = 0;
  for (const bird of birds) placeBird(bird, 0);

  function update(dt, wind = 2) {
    time += dt;
    for (const bird of birds) placeBird(bird, time);
    const strength = THREE.MathUtils.clamp((Number(wind) || 0) / 18, .08, 1);
    if (treeLeaves && treeBase.length) {
      const treeAmp = .022 + strength * .065;
      for (let i = 0; i < treeBase.length; i++) {
        const b = treeBase[i];
        dummy.position.copy(b.position);
        dummy.quaternion.copy(b.quaternion);
        dummy.rotateZ(Math.sin(time * 1.35 + i * .83) * treeAmp);
        dummy.rotateX(Math.cos(time * 1.1 + i * .41) * treeAmp * .55);
        dummy.scale.copy(b.scale);
        dummy.updateMatrix();
        treeLeaves.setMatrixAt(i, dummy.matrix);
      }
      treeLeaves.instanceMatrix.needsUpdate = true;
    }
    if (palmFronds && palmBase.length) {
      const palmAmp = .04 + strength * .14;
      for (let i = 0; i < palmBase.length; i++) {
        const b = palmBase[i];
        dummy.position.copy(b.position);
        dummy.quaternion.copy(b.quaternion);
        dummy.rotateZ(Math.sin(time * 2.1 + i * 1.31) * palmAmp);
        dummy.scale.copy(b.scale);
        dummy.updateMatrix();
        palmFronds.setMatrixAt(i, dummy.matrix);
      }
      palmFronds.instanceMatrix.needsUpdate = true;
    }
  }

  function setVisible(visible) { for (const bird of birds) bird.group.visible = !!visible; }

  update(0, 2);
  return { birds, update, setVisible, getTime: () => time };
}
