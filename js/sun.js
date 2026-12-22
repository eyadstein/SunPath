import * as THREE from 'three';
export const CAIRO = { latitude: 30.0444, longitude: 31.2357 };
const RAD = Math.PI / 180;
const SKY_DAY = new THREE.Color(0x87ceeb);
const SKY_DUSK = new THREE.Color(0xf4a261);
const SKY_NIGHT = new THREE.Color(0x0b1d3a);
const LIGHT_LOW = new THREE.Color(0xffa860); // low sun shines through more air
const LIGHT_HIGH = new THREE.Color(0xfff6e5);
/** Deterministic local-solar-clock geometry; it is not a replacement for a site survey. */
export function sunPosition(month, hour, latitude = CAIRO.latitude, dayOfMonth = 15) {
  const monthStarts = [0,31,59,90,120,151,181,212,243,273,304,334];
  const day = monthStarts[month - 1] + dayOfMonth;
  const declination = 23.44 * RAD * Math.sin((360 * RAD / 365) * (day - 81));
  const phi = latitude * RAD, hourAngle = (hour - 12) * 15 * RAD;
  const up = Math.sin(phi)*Math.sin(declination) + Math.cos(phi)*Math.cos(declination)*Math.cos(hourAngle);
  const east = -Math.cos(declination)*Math.sin(hourAngle);
  const north = Math.cos(phi)*Math.sin(declination) - Math.sin(phi)*Math.cos(declination)*Math.cos(hourAngle);
  const altitude = Math.asin(THREE.MathUtils.clamp(up,-1,1));
  const azimuth = (Math.atan2(east,north) + Math.PI*2) % (Math.PI*2);
  return { altitude, azimuth };
}
export function daylightHours(month, dayOfMonth = 15, latitude = CAIRO.latitude) {
  const monthStarts = [0,31,59,90,120,151,181,212,243,273,304,334];
  const day = monthStarts[month - 1] + dayOfMonth;
  const declination = 23.44 * RAD * Math.sin((360 * RAD / 365) * (day - 81));
  const argument = -Math.tan(latitude * RAD) * Math.tan(declination);
  if (argument >= 1) return 0;
  if (argument <= -1) return 24;
  return 2 * Math.acos(argument) / RAD / 15;
}
export function createSun(scene, nightLights = [], { center = new THREE.Vector3(), shadowSpan = 1600 } = {}) {
  const direction = new THREE.Vector3(), light = new THREE.DirectionalLight(LIGHT_HIGH, 3.2);
  const lightDistance = 2600;
  light.castShadow = true; light.shadow.mapSize.set(2048,2048);
  Object.assign(light.shadow.camera, { left:-shadowSpan, right:shadowSpan, top:shadowSpan, bottom:-shadowSpan, near:100, far:6000 });
  light.shadow.camera.updateProjectionMatrix();
  // Origin task4 tuning: bias removes shadow acne, normalBias keeps grazing faces lit.
  light.shadow.bias = -0.0005;
  light.shadow.normalBias = 0.05;
  light.target.position.copy(center); scene.add(light.target);
  const hemi = new THREE.HemisphereLight(0x8dc4d9,0x332317,1.35);
  const ambient = new THREE.AmbientLight(0xffffff,.28);
  scene.add(light, hemi, ambient);
  const sun = new THREE.Mesh(new THREE.SphereGeometry(18,20,20),new THREE.MeshBasicMaterial({color:0xfff1bf})); scene.add(sun);
  const moon = new THREE.Mesh(new THREE.SphereGeometry(15,18,14),new THREE.MeshStandardMaterial({color:0xdce6ed,emissive:0x26323d,roughness:.75})); scene.add(moon);
  const starPositions = new Float32Array(360 * 3);
  for (let i=0;i<360;i++) { const y=Math.random()*.92+.08, angle=Math.random()*Math.PI*2, radius=4500; starPositions[i*3]=Math.cos(angle)*radius*Math.sqrt(1-y*y); starPositions[i*3+1]=radius*y; starPositions[i*3+2]=Math.sin(angle)*radius*Math.sqrt(1-y*y); }
  const starGeometry=new THREE.BufferGeometry();starGeometry.setAttribute('position',new THREE.BufferAttribute(starPositions,3));
  const stars=new THREE.Points(starGeometry,new THREE.PointsMaterial({color:0xe8efff,size:16,transparent:true,opacity:0,depthWrite:false}));stars.position.copy(center);scene.add(stars);
  const moonLight=new THREE.DirectionalLight(0x8299c2,0);moonLight.target.position.copy(center);scene.add(moonLight,moonLight.target);
  let position = sunPosition(6,12);
  return { update(month,hour,dayOfMonth=15,weather={}) { position=sunPosition(month,hour,CAIRO.latitude,dayOfMonth); const alt=position.altitude;
      direction.set(Math.sin(position.azimuth)*Math.cos(alt),Math.sin(alt),-Math.cos(position.azimuth)*Math.cos(alt)).normalize();
      light.position.copy(center).addScaledVector(direction, lightDistance); sun.position.copy(center).addScaledVector(direction, 2450);
      const altDeg = alt / RAD;
      const daylight=THREE.MathUtils.smoothstep(position.altitude,-.12,.2);
      const cloudDim=1-.55*THREE.MathUtils.clamp((weather.cloud||0)/100,0,1);
      const dustDim=1-.65*THREE.MathUtils.clamp(weather.dust||0,0,.35);
      const rainDim=1-Math.min(.2,(weather.rain||0)*.04);
      light.intensity=3.2*daylight*cloudDim*dustDim*rainDim; sun.visible=position.altitude>-.08;
      light.color.lerpColors(LIGHT_LOW,LIGHT_HIGH,THREE.MathUtils.clamp(altDeg/30,0,1));
      hemi.intensity=1.35*(.22+.78*daylight)*(1-.18*THREE.MathUtils.clamp((weather.cloud||0)/100,0,1));
      ambient.intensity=.28*(.35+.65*daylight)*(1+.25*THREE.MathUtils.clamp((weather.cloud||0)/100,0,1));
      moon.position.copy(center).addScaledVector(direction, -2400);moon.visible=position.altitude<.12;
      const darkness=1-daylight;moonLight.position.copy(center).addScaledVector(direction, -2400);moonLight.intensity=.55*darkness;stars.material.opacity=darkness*.9;
      for(const item of nightLights){if(item.isLight)item.intensity=darkness*1.8;else if(item.material?.emissive)item.material.emissive.setHex(darkness>.2?0x9a5a10:0x100800);}
      // Origin sky blending: night -> dusk at the horizon -> blue daylight.
      if (altDeg < 0) scene.background?.lerpColors(SKY_DUSK,SKY_NIGHT,THREE.MathUtils.clamp(-altDeg/6,0,1));
      else scene.background?.lerpColors(SKY_DUSK,SKY_DAY,THREE.MathUtils.clamp(altDeg/15,0,1));
      if (scene.fog) scene.fog.color.copy(scene.background);
    }, getDirection:()=>direction, getPosition:()=>position };
}
