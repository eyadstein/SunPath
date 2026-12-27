// look.js – keyboard camera: the arrow keys turn the view while the camera stays where it is.
import * as THREE from 'three';
import { CITY_SIZE } from './layout.js';

const TURN_SPEED = 1.2;                // radians per second while a key is held
const MAX_FROM_CENTRE = CITY_SIZE * 0.85; // the camera stays over the city...
const MIN_HEIGHT = 5;                  // ...above the ground...
const MAX_HEIGHT = 270;                // ...and below the clouds
const FLIGHT_TIME = 1.2;                // seconds to fly to a building
const ARROWS = ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'];

/** @returns {{ turn, flyTo, isFlying, keepInCity }} call turn(dt) before controls.update(), keepInCity() after */
export function createLook(camera, controls) {
  const held = new Set();
  const released = new Set(); // let go since the last frame; kept so that a quick tap still turns once
  addEventListener('keydown', (e) => {
    // On a slider or a list the arrows change its value; Alt/Ctrl + arrow are browser shortcuts
    if (!ARROWS.includes(e.key) || ['INPUT', 'SELECT'].includes(e.target.tagName) || e.altKey || e.ctrlKey || e.metaKey) return;
    held.add(e.key);
    released.delete(e.key);
    e.preventDefault();
  });
  addEventListener('keyup', (e) => released.add(e.key));
  addEventListener('blur', () => held.clear()); // the keyup is lost when the window loses focus

  const offset = new THREE.Vector3();
  const angles = new THREE.Spherical();
  const inside = new THREE.Vector3();
  let flight = null; // { time, fromPosition, fromTarget, toPosition, toTarget }

  function fly(dt) {
    flight.time += Math.min(dt, 0.1) / FLIGHT_TIME;
    const t = THREE.MathUtils.smoothstep(flight.time, 0, 1); // starts and stops softly
    camera.position.lerpVectors(flight.fromPosition, flight.toPosition, t);
    controls.target.lerpVectors(flight.fromTarget, flight.toTarget, t);
    if (flight.time < 1) return;
    flight = null;
    controls.enabled = true;
  }

  return {
    // OrbitControls always looks at its target, so we swing the target around the camera.
    // (A mouse drag does the opposite: it swings the camera around the target.)
    turn(dt) {
      if (flight) return fly(dt);
      if (held.size === 0) return;
      const step = TURN_SPEED * Math.min(dt, 0.1); // no big jump after a slow frame
      angles.setFromVector3(offset.copy(camera.position).sub(controls.target));
      angles.theta += step * (held.has('ArrowLeft') - held.has('ArrowRight'));
      angles.phi += step * (held.has('ArrowUp') - held.has('ArrowDown'));
      angles.phi = THREE.MathUtils.clamp(angles.phi, 0.1, controls.maxPolarAngle);
      controls.target.copy(camera.position).sub(offset.setFromSpherical(angles));
      for (const key of released) held.delete(key);
      released.clear();
    },

    isFlying: () => flight !== null,

    /**
     * Flies to a building and looks down on it from the side the camera is on now, or from the
     * nearest other side when something stands in between.
     * @param {THREE.Box3} box          the building
     * @param {THREE.Object3D[]} others  what can hide it
     */
    flyTo(box, others) {
      const toTarget = box.getCenter(new THREE.Vector3()).setY(box.max.y * 0.8);
      const distance = Math.max(20, box.getSize(offset).length() * 1.5);
      const side = Math.atan2(camera.position.x - toTarget.x, camera.position.z - toTarget.z);
      const raycaster = new THREE.Raycaster();
      let toPosition = null;
      for (const height of [0.65, 0.95, 1.3]) {        // radians above the horizon: steeper when needed
        for (const turn of [0, 1, -1, 2, -2, 3, -3, 4]) {
          if (toPosition) break;
          const direction = new THREE.Vector3().setFromSphericalCoords(1, Math.PI / 2 - height, side + turn * Math.PI / 4);
          const spot = toTarget.clone().addScaledVector(direction, distance);
          if (Math.hypot(spot.x, spot.z) > MAX_FROM_CENTRE) continue;
          raycaster.set(toTarget, direction);
          raycaster.far = distance;
          const back = new THREE.Raycaster(spot, direction.clone().negate(), 0, distance); // walls are solid from outside only
          if (raycaster.intersectObjects(others, false).length + back.intersectObjects(others, false).length === 0) toPosition = spot;
        }
      }
      toPosition ??= toTarget.clone().add(new THREE.Vector3(0, distance, 1)); // straight from above always works
      flight = { time: 0, fromPosition: camera.position.clone(), fromTarget: controls.target.clone(), toPosition, toTarget };
      controls.enabled = false;                        // no dragging until it has arrived
    },

    // Moves camera and target together, so stopping at the edge does not turn the view
    keepInCity() {
      inside.copy(camera.position).setY(0).clampLength(0, MAX_FROM_CENTRE);
      inside.y = THREE.MathUtils.clamp(camera.position.y, MIN_HEIGHT, MAX_HEIGHT);
      controls.target.add(inside).sub(camera.position);
      camera.position.copy(inside);
    },
  };
}
