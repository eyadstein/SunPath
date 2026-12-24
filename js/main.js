import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { createCity } from './city.js';
import { createSun } from './sun.js';
import { initPanels } from './panels.js';
import { initUI, dateParts } from './ui.js';
import { createWeatherEffects } from './weather-effects.js';
import { createTraffic } from './traffic.js';
import { createPeople } from './people.js';
import { createBoats } from './boats.js';
import { createAmbience, createSoundscape } from './ambience.js';
import { cameraPresets, TOUR_STEPS, createTour } from './tour.js';
import { facadeDetailVisible, qualitySettings } from './quality.js';

function showFatal(title, detail) {
  const overlay = document.getElementById('loading-overlay');
  if (!overlay) return;
  overlay.classList.remove('slow');
  overlay.classList.add('error');
  document.getElementById('loading-title').textContent = title;
  document.getElementById('loading-detail').textContent = detail;
  const retry = document.getElementById('loading-retry');
  retry.hidden = false;
  retry.textContent = 'Reload';
  retry.onclick = () => location.reload();
}

const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(48, innerWidth / innerHeight, 8, 14000);
scene.background = new THREE.Color(0x87b8cb);
let renderer;
try { renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' }); }
catch (error) { showFatal('WebGL is unavailable', 'Enable hardware acceleration and reload.'); throw error; }
renderer.setSize(innerWidth, innerHeight);
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
document.body.appendChild(renderer.domElement);

const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true; controls.dampingFactor = .055;
controls.maxPolarAngle = Math.PI / 2.08;
const quality = { low: false };
addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
  renderer.setPixelRatio(qualitySettings(quality.low, devicePixelRatio).pixelRatio);
  renderer.setSize(innerWidth, innerHeight);
});

const city = createCity(scene);
const center = city.geography.center, span = city.geography.span;
camera.position.copy(center).add(new THREE.Vector3(1500, 1500, 2300));
controls.target.copy(center);
controls.minDistance = 8; controls.maxDistance = 6000;
const sun = createSun(scene, city.nightLights, { center, shadowSpan: Math.hypot(span.width, span.depth) / 2 + 120 });
const weatherEffects = createWeatherEffects(scene, { center: [center.x, 0, center.z], span: Math.max(span.width, span.depth) });
const ui = initUI();
const panels = initPanels(scene, camera, renderer, city, ui.select);
ui.bindPanels(panels);
const traffic = createTraffic(scene, { routes: city.routes, center });
const people = createPeople(scene, { routes: city.routes, center });
const boats = createBoats(scene, { nightLights: city.nightLights });
const ambience = createAmbience(scene, city);
const qualitySelect = document.getElementById('quality-mode');
function applyQuality(low) {
  quality.low = !!low;
  const settings = qualitySettings(quality.low, devicePixelRatio);
  renderer.setPixelRatio(settings.pixelRatio);
  renderer.setSize(innerWidth, innerHeight);
  renderer.shadowMap.enabled = settings.shadows;
  sun.setShadows(settings.shadows);
  const detail = !quality.low;
  ambience.setVisible(detail);
  for (const vehicle of traffic.vehicles) vehicle.car.visible = detail;
  for (const signal of traffic.signals) signal.group.visible = detail;
  for (const mesh of people.batches || []) mesh.visible = detail;
  for (const boat of boats.boats) if (boat.wake) boat.wake.visible = detail;
  if (qualitySelect) qualitySelect.value = quality.low ? 'low' : 'high';
  const qualityLabel = document.getElementById('quality-label');
  if (qualityLabel) qualityLabel.textContent = quality.low ? 'Low' : 'High';
  document.body.classList.toggle('low-quality', quality.low);
}
if (qualitySelect) qualitySelect.onchange = () => applyQuality(qualitySelect.value === 'low');
function updateLOD() {
  const show = facadeDetailVisible(camera.position.distanceTo(controls.target), quality.low);
  for (const mesh of city.facadeMeshes || []) {
    // Lit window overlays are a handful of additive instanced batches; keep them at night at every distance.
    mesh.visible = mesh.userData?.litWindows ? nightDarkness > .05 : show;
  }
}
applyQuality(false);
const sound = createSoundscape();
const soundToggle = document.getElementById('sound-toggle');
const soundVolume = document.getElementById('sound-volume');
const soundVolumeLabel = document.getElementById('sound-volume-label');
function renderSound() {
  const status = sound.status();
  soundToggle.textContent = status.supported ? (status.enabled ? 'Sound: on' : 'Sound: off') : 'Sound unavailable';
  soundToggle.setAttribute('aria-pressed', String(status.enabled));
  soundToggle.disabled = !status.supported;
  soundToggle.classList.toggle('active', status.enabled);
  soundVolumeLabel.textContent = `${Math.round(status.volume * 100)}%`;
}
soundToggle.onclick = () => { sound.toggle(); renderSound(); };
soundVolume.oninput = () => { sound.setVolume(+soundVolume.value / 100); renderSound(); };
renderSound();

let moveToken = 0;
function moveToOffset(target, offset, duration = 900) {
  const token = ++moveToken;
  const startPos = camera.position.clone(), startTarget = controls.target.clone();
  const endTarget = new THREE.Vector3(target[0], target[1], target[2]);
  const endPos = endTarget.clone().add(new THREE.Vector3(offset[0], offset[1], offset[2]));
  const from = performance.now();
  function step(now) {
    if (token !== moveToken) return;
    const p = Math.min(1, (now - from) / duration), ease = 1 - Math.pow(1 - p, 3);
    camera.position.lerpVectors(startPos, endPos, ease);
    controls.target.lerpVectors(startTarget, endTarget, ease);
    if (p < 1) requestAnimationFrame(step);
  }
  requestAnimationFrame(step);
}
const presets = cameraPresets(city);
const presetById = new Map(presets.map(preset => [preset.id, preset]));
const presetSelect = document.getElementById('camera-preset');
for (const preset of presets) {
  const option = document.createElement('option');
  option.value = preset.id; option.textContent = preset.label;
  presetSelect.append(option);
}
presetSelect.value = 'overview';
function applyPreset(id, duration = 900) {
  const preset = presetById.get(id);
  if (!preset) return;
  presetSelect.value = id;
  moveToOffset(preset.target, preset.offset, duration);
}
document.getElementById('reset-view').onclick = () => applyPreset('overview');
document.getElementById('focus-tower').onclick = () => applyPreset('tower');
presetSelect.onchange = () => applyPreset(presetSelect.value);

ui.bindCity(city, {
  focusBuilding(building) {
    if (!building) return;
    panels.selectBuilding(building);
    const x = building.x ?? building.roof?.position.x;
    const z = building.z ?? building.roof?.position.z;
    if (!Number.isFinite(x) || !Number.isFinite(z)) return;
    const y = (building.h ?? building.height ?? 10) + 8;
    moveToOffset([x, y, z], [160, 130, 220], 800);
  },
});

const tourCard = document.getElementById('tour-card');
const tourStep = document.getElementById('tour-step');
const tourTitle = document.getElementById('tour-title');
const tourText = document.getElementById('tour-text');
const tourPrev = document.getElementById('tour-prev');
const tourNext = document.getElementById('tour-next');
let tourPlaying = null;
function finishTourUI() {
  tourCard.classList.add('hidden');
  document.body.classList.remove('touring');
  if (tourPlaying !== null) { ui.setPlaying(tourPlaying); tourPlaying = null; }
}
const tour = createTour(TOUR_STEPS, {
  onStep(step, index, total) {
    document.body.classList.add('touring');
    ui.closeOverlays();
    tourCard.classList.remove('hidden');
    tourStep.textContent = `STEP ${index + 1} OF ${total}`;
    tourTitle.textContent = step.title;
    tourText.textContent = step.text;
    tourPrev.disabled = index === 0;
    tourNext.textContent = index === total - 1 ? 'Finish' : 'Next';
    ui.applyPreset({ date: step.date, hour: step.hour, weatherMode: step.weather });
    applyPreset(step.preset, 1100);
  },
  onDone: finishTourUI,
});
document.getElementById('tour-start').onclick = () => {
  if (tour.active) return;
  tourPlaying = ui.state.playing;
  ui.setPlaying(false);
  tour.start();
};
tourPrev.onclick = () => tour.prev();
tourNext.onclick = () => tour.next();
document.getElementById('tour-exit').onclick = () => tour.stop();

const clock = new THREE.Clock();
let nightDarkness = 0;
function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), .1);
  const advancedHours = ui.tick(dt);
  const date = dateParts(ui.state.dayOfYear), weather = ui.getWeather(), calendar = ui.getCalendar();
  const sunState = sun.update(date.month, ui.state.hour, date.day, weather, calendar.year);
  nightDarkness = sunState?.darkness ?? 0;
  city.setNight(ui.state.hour, nightDarkness);
  weatherEffects.update(weather, dt);
  panels.update(sun.getDirection(), weather, ui.state.soiling, advancedHours, calendar);
  ui.setSolar(sun.getPosition(), panels.getTotalPowerKW());
  city.animate.forEach(step => step(dt, weather));
  traffic.update(dt);
  people.update(dt);
  boats.update(dt);
  ambience.update(dt, weather.wind);
  controls.update();
  updateLOD();
  renderer.render(scene, camera);
}
animate();
requestAnimationFrame(() => document.body.classList.add('ready'));
