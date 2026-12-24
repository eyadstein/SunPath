// Camera presets and guided tour state. No DOM or Three.js imports so this can be unit tested.

export function cameraPresets(city) {
  const center = city?.geography?.center || { x: 0, z: 0 };
  const roofs = (city?.roofs || []).map(r => r.userData?.building).filter(Boolean);
  const find = name => roofs.find(b => b?.name === name);
  const tower = city?.focus?.tower || find('Cairo Tower') || center;
  const museum = find('Egyptian Museum');
  const pilot = find('Cairo Solar Pilot');
  const bridge = city?.namedBridges?.['Qasr Al Nil Bridge'];
  const tahrir = museum ? [museum.x, 6, museum.z] : [-260, 6, -360];
  const rooftop = pilot ? [pilot.x, (pilot.h ?? pilot.height ?? 20) + .45, pilot.z] : [0, 30, 0];
  const nile = bridge ? [bridge.x - 80, 5, bridge.z - 40] : [-930, 5, 60];
  return [
    { id: 'overview', label: 'City overview', target: [center.x, 0, center.z], offset: [1512, 1400, 2100] },
    { id: 'tower', label: 'Cairo Tower', target: [tower.x, 70, tower.z], offset: [273.6, 170, 380] },
    { id: 'tahrir', label: 'Tahrir & museum', target: tahrir, offset: [380, 260, 520] },
    { id: 'nile', label: 'Nile & Qasr El Nil', target: nile, offset: [720, 380, 760] },
    { id: 'rooftop', label: 'Solar pilot roof', target: rooftop, offset: [150, 110, 180] },
    { id: 'street', label: 'Street view', target: [60, 3.2, -272], offset: [52, 3.4, -19] },
  ];
}

export const TOUR_STEPS = [
  {
    id: 'welcome',
    title: 'Cairo from above',
    text: 'Central Cairo is rebuilt from OpenStreetMap geometry at 1 unit = 1 metre. Drag to orbit, scroll or pinch to zoom, and click any building or roof.',
    preset: 'overview', date: [6, 21], hour: 12, weather: 'clear',
  },
  {
    id: 'sun-path',
    title: 'Follow the sun',
    text: 'On 21 December the winter sun stays low, so buildings cast long shadows around Tahrir and the Egyptian Museum. Scrub the hour, date or month controls to move the sun yourself.',
    preset: 'tahrir', date: [12, 21], hour: 15.5, weather: 'clear',
  },
  {
    id: 'summer',
    title: 'Summer rooftop potential',
    text: 'On 21 June the sun is high at local noon. Click the Solar Pilot roof to see its slot grid, usable area and potential output in the inspector.',
    preset: 'rooftop', date: [6, 21], hour: 12, weather: 'clear',
  },
  {
    id: 'weather',
    title: 'Dust, rain and cleaning',
    text: 'Weather scenarios show how dust, cloud and rain change the scene and the power model. Rain can clean soiling; the inspector tracks soiling and the next cleaning date.',
    preset: 'overview', date: [3, 21], hour: 14, weather: 'dust',
  },
  {
    id: 'investor',
    title: 'Compare and report',
    text: 'Open “Rankings & compare” to rank suitable roofs and compare up to three buildings. Select any building and export a dated solar report that keeps every source label and assumption.',
    preset: 'nile', date: [6, 21], hour: 12, weather: 'clear',
  },
];

export function createTour(steps, { onStep, onDone } = {}) {
  let index = -1, active = false;
  const list = Array.isArray(steps) ? steps : [];
  function emit() { onStep?.(list[index], index, list.length); }
  function start() {
    if (!list.length) return false;
    active = true; index = 0; emit();
    return true;
  }
  function next() {
    if (!active) return false;
    if (index >= list.length - 1) { stop(); return false; }
    index++; emit();
    return true;
  }
  function prev() {
    if (!active || index <= 0) return false;
    index--; emit();
    return true;
  }
  function stop() {
    if (!active) return false;
    active = false; index = -1;
    onDone?.();
    return true;
  }
  return {
    start, next, prev, stop,
    get index() { return index; },
    get active() { return active; },
    get steps() { return list; },
  };
}
