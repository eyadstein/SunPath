// main.js – entry point (Task 1: Omar, wired together in Task 7: Eyad)
// Creates the scene, camera, renderer and OrbitControls, calls every module once,
// then runs the requestAnimationFrame loop that updates them each frame.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { createCity } from './city.js';
import { createSun } from './sun.js';
import { createEnergy } from './energy.js';
import { initPanels } from './panels.js';
import { createInspector } from './inspect.js';
import { createTraffic } from './traffic.js';
import { createPeople } from './people.js';
import { createClouds } from './clouds.js';
import { createLook } from './look.js';
import { createDashboard } from './dashboard.js';
import { initUI } from './ui.js';

// --- Scene, camera, renderer -------------------------------------------
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x87ceeb); // sky blue; sun.js changes it over the day
// Far things fade into the sky colour, so the ground meets the sky in a soft horizon
scene.fog = new THREE.Fog(0x87ceeb, 350, 1700);

// Perspective camera, like an eye: near things look bigger than far ones
const camera = new THREE.PerspectiveCamera(60, innerWidth / innerHeight, 2, 3000);
camera.position.set(150, 54, -120);       // just above the roofs, looking south-west over the city

let renderer;
try {
  renderer = new THREE.WebGLRenderer({ antialias: true });
} catch (err) {
  // Without WebGL nothing can draw: tell the user instead of showing a blank page
  document.body.insertAdjacentHTML('beforeend',
    '<p style="position:absolute;top:45%;width:100%;text-align:center;font:18px sans-serif">' +
    'WebGL is not available. Turn on hardware acceleration in the browser settings and reload.</p>');
  throw err;
}
renderer.setSize(innerWidth, innerHeight);
renderer.setPixelRatio(Math.min(devicePixelRatio, 2)); // sharp on high-DPI screens, capped for speed
renderer.shadowMap.enabled = true;                 // required for building shadows
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.shadowMap.autoUpdate = false;             // animate() asks for new shadows every second frame
document.body.appendChild(renderer.domElement);

const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;            // smooth camera motion
controls.target.set(0, 42, 0);            // orbit around the city centre
controls.zoomToCursor = true;             // the wheel zooms to what is under the mouse
controls.screenSpacePanning = false;      // right drag moves along the ground
controls.maxPolarAngle = Math.PI * 0.75;  // can look up at the sky; look.js keeps the camera above the ground
controls.minDistance = 15;
controls.maxDistance = 240;               // stay close to the city
const look = createLook(camera, controls); // arrow keys, and the limits of where the camera can go

addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
});

// --- Modules -------------------------------------------------------------
const city = createCity(scene);                                   // Task 3
const traffic = createTraffic(scene, city.blocks);
const people = createPeople(scene, city.blocks);
const clouds = createClouds(scene);
const sun = createSun(scene);                                     // Task 4
const energy = createEnergy(city.obstacles);
const panels = initPanels(scene, camera, renderer, city, clouds, energy); // Task 5
const inspector = createInspector({ scene, canvas: renderer.domElement, city, panels, energy, look });
const dashboard = createDashboard({ panels, energy });
const ui = initUI();                                              // Task 6

// --- Render loop ---------------------------------------------------------
const clock = new THREE.Clock();
function animate() {
  requestAnimationFrame(animate);
  const dt = clock.getDelta();

  ui.tick(dt);                                  // advances the simulated hour when playing
  sun.update(ui.state.month, ui.state.hour);    // moves the sun + light

  // 0 in daylight, 1 at night, changing smoothly while the sun crosses the horizon
  const night = 1 - THREE.MathUtils.smoothstep(sun.getDirection().y, -0.1, 0.1);
  city.update(night);                           // windows, street lamps, minaret
  const moveDt = ui.state.playing ? dt * ui.state.speed : 0; // clouds slow down and pause with the time
  // Even at 0.1x the sun runs 60 times faster than real time; cars that fast would only flicker. So 0.1x
  // shows real driving speed, and 1x only 2 times that instead of 10
  const driveDt = ui.state.playing ? dt * 2 ** (1 + Math.log10(ui.state.speed)) : 0;
  traffic.update(driveDt, night);
  people.update(driveDt);
  clouds.update(ui.state.month, dt, moveDt, night);

  panels.update(sun.getDirection());            // shade check (raycasting)
  ui.showPower(panels.getTotalPowerKW(), dt);
  dashboard.update(ui.state.month, ui.state.hour);
  inspector.update(ui.state.month, ui.state.hour, dt); // hover highlight and side panel

  look.turn(dt);
  controls.update();
  look.keepInCity();
  // Drawing the shadows takes almost half of the time of a frame, and they move slowly
  renderer.shadowMap.needsUpdate = renderer.info.render.frame % 2 === 0;
  renderer.render(scene, camera);
}
animate();
