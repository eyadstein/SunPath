import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { createCity } from './city.js';
import { createSun } from './sun.js';
import { initPanels } from './panels.js';
import { initUI, dateParts } from './ui.js';
import { createWeatherEffects } from './weather-effects.js';
import { createTraffic } from './traffic.js';
import { createPeople } from './people.js';
import { createAmbience, createSoundscape } from './ambience.js';

const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(48, innerWidth / innerHeight, 8, 14000);
scene.background = new THREE.Color(0x87b8cb);
let renderer;
try { renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' }); }
catch (error) { document.body.insertAdjacentHTML('beforeend', '<p>WebGL is unavailable. Enable hardware acceleration and reload.</p>'); throw error; }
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
addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
});

const city = createCity(scene);
const center = city.geography.center, span = city.geography.span;
camera.position.copy(center).add(new THREE.Vector3(1500, 1500, 2300));
controls.target.copy(center);
controls.minDistance = 30; controls.maxDistance = 6000;
const sun = createSun(scene, city.nightLights, { center, shadowSpan: Math.hypot(span.width, span.depth) / 2 + 120 });
const weatherEffects = createWeatherEffects(scene, { center: [center.x, 0, center.z], span: Math.max(span.width, span.depth) });
const ui = initUI();
const panels = initPanels(scene, camera, renderer, city, ui.select);
ui.bindPanels(panels);
const traffic = createTraffic(scene, { routes: city.routes, center });
const people = createPeople(scene, { routes: city.routes, center });
const ambience = createAmbience(scene, city);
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

function moveTo(target, distance = 300, height = 160) {
  const start = camera.position.clone(), end = target.clone().add(new THREE.Vector3(distance * .72, height, distance));
  const from = performance.now();
  function step(now) {
    const p = Math.min(1, (now - from) / 900), ease = 1 - Math.pow(1 - p, 3);
    camera.position.lerpVectors(start, end, ease);
    controls.target.lerp(target, ease);
    if (p < 1) requestAnimationFrame(step);
  }
  requestAnimationFrame(step);
}
document.getElementById('reset-view').onclick = () => moveTo(center, 2100, 1400);
document.getElementById('focus-tower').onclick = () => moveTo(new THREE.Vector3(city.focus.tower.x, 70, city.focus.tower.z), 380, 170);

const clock = new THREE.Clock();
function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), .1);
  const advancedHours = ui.tick(dt);
  const date = dateParts(ui.state.dayOfYear), weather = ui.getWeather(), calendar = ui.getCalendar();
  sun.update(date.month, ui.state.hour, date.day, weather, calendar.year);
  weatherEffects.update(weather, dt);
  panels.update(sun.getDirection(), weather, ui.state.soiling, advancedHours, calendar);
  ui.setSolar(sun.getPosition(), panels.getTotalPowerKW());
  city.animate.forEach(step => step(dt, weather));
  traffic.update(dt);
  people.update(dt);
  ambience.update(dt, weather.wind);
  controls.update();
  renderer.render(scene, camera);
}
animate();
