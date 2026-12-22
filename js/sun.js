import * as THREE from 'three';
export const CAIRO = { latitude: 30.0444, longitude: 31.2357 };
const RAD = Math.PI / 180;
/** Deterministic local-solar-clock geometry; it is not a replacement for a site survey. */
export function sunPosition(month, hour, latitude = CAIRO.latitude) {
  const day = [15,46,74,105,135,162,198,228,258,288,318,344][month - 1];
  const declination = 23.44 * RAD * Math.sin((360 * RAD / 365) * (day - 81));
  const phi = latitude * RAD, hourAngle = (hour - 12) * 15 * RAD;
  const altitude = Math.asin(Math.sin(phi)*Math.sin(declination) + Math.cos(phi)*Math.cos(declination)*Math.cos(hourAngle));
  const azimuth = Math.atan2(Math.sin(hourAngle), Math.cos(hourAngle)*Math.sin(phi) - Math.tan(declination)*Math.cos(phi));
  return { altitude, azimuth };
}
export function createSun(scene) {
  const direction = new THREE.Vector3(), light = new THREE.DirectionalLight(0xffe0a5, 3.2);
  light.castShadow = true; light.shadow.mapSize.set(2048,2048);
  Object.assign(light.shadow.camera, { left:-115, right:115, top:115, bottom:-115, near:1, far:310 });
  scene.add(light, new THREE.HemisphereLight(0x8dc4d9,0x332317,1.1));
  const sun = new THREE.Mesh(new THREE.SphereGeometry(2.5,20,20),new THREE.MeshBasicMaterial({color:0xfff1bf})); scene.add(sun);
  let position = sunPosition(6,12);
  return { update(month,hour) { position=sunPosition(month,hour); const alt=Math.max(position.altitude,-.12);
      direction.set(Math.sin(position.azimuth)*Math.cos(alt),Math.sin(alt),-Math.cos(position.azimuth)*Math.cos(alt)).normalize();
      light.position.copy(direction).multiplyScalar(180); sun.position.copy(direction).multiplyScalar(170);
      const daylight=THREE.MathUtils.smoothstep(position.altitude,-.12,.2); light.intensity=3.2*daylight;
      scene.background.setHSL(.56,.36,.11+daylight*.37); scene.fog.color.copy(scene.background);
    }, getDirection:()=>direction, getPosition:()=>position };
}
