import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { createCity } from './city.js';
import { createSun } from './sun.js';
import { initPanels } from './panels.js';
import { initUI, dateParts } from './ui.js';
import { createWeatherEffects } from './weather-effects.js';

const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(48, innerWidth / innerHeight, .1, 900);
scene.background = new THREE.Color(0x87b8cb);
camera.position.set(125, 115, 165);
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
controls.target.set(22, 4, 0);
controls.maxPolarAngle = Math.PI / 2.08; controls.minDistance = 22; controls.maxDistance = 380;
addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
});

const city = createCity(scene);
const sun = createSun(scene, city.nightLights);
const weatherEffects = createWeatherEffects(scene);
const ui = initUI();
const panels = initPanels(scene, camera, renderer, city, ui.select);
ui.bindPanels(panels);

function moveTo(target, distance = 92, height = 55) {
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
document.getElementById('reset-view').onclick = () => moveTo(new THREE.Vector3(22, 4, 0), 165, 115);
document.getElementById('focus-tower').onclick = () => moveTo(city.focus.tower, 47, 27);

const clock = new THREE.Clock();
function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), .1);
  ui.tick(dt);
  const date = dateParts(ui.state.dayOfYear), weather = ui.getWeather();
  sun.update(date.month, ui.state.hour, date.day, weather);
  weatherEffects.update(weather, dt);
  panels.update(sun.getDirection(), weather, ui.state.soiling);
  ui.setSolar(sun.getPosition(), panels.getTotalPowerKW());
  city.animate.forEach(step => step(dt, weather));
  controls.update();
  renderer.render(scene, camera);
}
animate();
