// infopanel.js – the side panel of the selected building or lamppost: sunlight, energy need, its solar panels.
// CSS does the simple animations (sliding, filling); this file moves the sun and counts the numbers up.
import * as THREE from 'three';
import { dailyNeed, daylight, panelType } from './energy.js';
import { MONTHS, formatClock } from './ui.js';

const POOR = 0.5, FULL = 1;       // sunlight that counts as completely red / completely green
const ARC = { x: 140, y: 128, radius: 112 }; // the sun arc, in units of its SVG
const LIT = new THREE.Color(0xffc233);
const DARK = new THREE.Color(0x33455e);

// One simple drawing per kind of building, in a 24 x 24 square
const ICONS = {
  apartments: 'M5 22V3h14v19h-5v-4h-4v4zM8 6v2h2V6zm6 0v2h2V6zm-6 4v2h2v-2zm6 0v2h2v-2zm-6 4v2h2v-2zm6 0v2h2v-2z',
  lamp: 'M11 22V8H8V6h3V4a2 2 0 0 1 2-2h5a3 3 0 0 1 3 3h-8v17zM15 7h6l1 3h-8z',
  hospital: 'M3 22V4h18v18zM10 7v3H7v4h3v3h4v-3h3v-4h-3V7z',
  school: 'M12 3 1 9l11 6 9-4.9V17h2V9zM5 13.2V17c0 1.7 3.1 4 7 4s7-2.3 7-4v-3.8L12 17z',
  mosque: 'M12 2c-1 2-6 4-6 8h12c0-4-5-6-6-8zM4 12h16v10h-5v-4a3 3 0 0 0-6 0v4H4zM2 6l1-3 1 3v16H2z',
  mall: 'M5 8h14l2 14H3zM8 8a4 4 0 0 1 8 0h-2a2 2 0 0 0-4 0z',
  petrol: 'M4 22V4a2 2 0 0 1 2-2h7a2 2 0 0 1 2 2v7h1a2 2 0 0 1 2 2v4a1 1 0 0 0 2 0V9l-3-3 1.4-1.4L22 8.2V17a3 3 0 0 1-6 0v-4h-1v9zM6 5v5h7V5z',
  stadium: 'M12 5C6 5 2 7.500 2 11v4c0 3 4 5 10 5s10-2 10-5v-4c0-3.500-4-6-10-6zm0 3c4 0 7 1.200 7 3s-3 3-7 3-7-1.200-7-3 3-3 7-3z',
};

/** Red -> yellow -> green for 0..1 of the best possible sunlight. */
export function sunlightColor(sunlight) {
  const t = THREE.MathUtils.clamp((sunlight - POOR) / (FULL - POOR), 0, 1);
  return new THREE.Color().setHSL(t / 3, 0.95, 0.5); // hue 0 = red, 1/6 = yellow, 1/3 = green
}
const sunlightWord = (s) => (s > 0.85 ? 'Excellent' : s > 0.7 ? 'Good' : s > 0.5 ? 'Fair' : 'Poor');

const kWh = (value) => `${value.toFixed(value < 9.95 ? 1 : 0)} kWh`;
const percent = (value) => `${Math.round(value * 100)}%`;

/** Small drawing of a panel, tilted, with the number of solar cells it really shows in the city. */
function panelDrawing({ width }) {
  const big = width > 2;
  const [w, h, columns, rows] = big ? [44, 26, 8, 4] : [26, 16, 4, 2];
  const lines = [];
  for (let i = 1; i < columns; i++) lines.push(`M${(i * w) / columns} 0V${h}`);
  for (let i = 1; i < rows; i++) lines.push(`M0 ${(i * h) / rows}H${w}`);
  return `<g transform="translate(${32 - w / 2 + 4} ${20 - h / 2}) skewX(-14)">
    <path d="M${w * 0.2} ${h}v7M${w * 0.8} ${h}v7" stroke="#8b9bb0" stroke-width="2"/>
    <rect width="${w}" height="${h}" rx="1.500" fill="#1d4f91" stroke="#cfdbea" stroke-width="1.500"/>
    <path d="${lines.join('')}" stroke="#7fa8dc" stroke-width="0.700"/></g>`;
}

/** Point on the sun arc: 0 = sunrise on the left, 1 = sunset on the right. */
function arcPoint(t) {
  const angle = Math.PI * (1 - t);
  return [ARC.x + ARC.radius * Math.cos(angle), ARC.y - ARC.radius * Math.sin(angle)];
}

/**
 * @param onClose  called when the user presses ×
 * @returns {{ show(owner:object|null):void, update(month:number, hour:number, dt:number):void }}
 */
export function createInfoPanel({ panels, energy, onClose }) {
  const $ = (id) => document.getElementById(`info-${id}`);
  const root = document.getElementById('info');
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  let owner = null;
  let written = '';               // what the panel shows now: it is only rewritten when this changes
  let day = null;                 // { rise, set } of the shown month
  $('close').addEventListener('click', onClose);

  // Numbers that run to their new value instead of jumping
  const numbers = {};             // element name -> { shown, target, format }
  function count(name, target, format) {
    numbers[name] = { shown: 0, ...numbers[name], target, format };
  }
  function runNumbers(dt) {
    for (const [name, n] of Object.entries(numbers)) {
      n.shown = calm.matches ? n.target : THREE.MathUtils.damp(n.shown, n.target, 7, dt);
      if (Math.abs(n.shown - n.target) < 0.002 * Math.max(1, n.target)) n.shown = n.target;
      const text = n.format(n.shown);
      if ($(name).textContent !== text) $(name).textContent = text;
    }
  }

  function drawArc(month, hours) {
    day = daylight(month);
    const length = day.set - day.rise;
    const gap = 0.006;            // a small space between the hours
    $('arc').innerHTML = hours.map(({ hour, light }, i) => {
      const from = Math.max(0, (hour - 0.5 - day.rise) / length);
      const to = i === hours.length - 1 ? 1 : Math.min(1, (hour + 0.5 - day.rise) / length);
      const [x1, y1] = arcPoint(i === 0 ? 0 : from + gap), [x2, y2] = arcPoint(i === hours.length - 1 ? 1 : to - gap);
      const color = DARK.clone().lerp(LIT, light).getStyle();
      return `<path d="M${x1} ${y1}A${ARC.radius} ${ARC.radius} 0 0 1 ${x2} ${y2}" style="stroke:${color}"/>`;
    }).join('');
    $('rise').textContent = formatClock(day.rise);
    $('set').textContent = formatClock(day.set);
  }

  function advice(need, made, perPanel, free) {
    const missing = Math.ceil((need - made) / perPanel);
    if (made >= need) return 'Fully powered by the sun on an average day.';
    if (perPanel <= 0) return 'The sun hardly reaches it, so panels do not help here.';
    if (missing <= free) return `${missing}${made > 0 ? ' more' : ''} ${missing === 1 ? 'panel covers' : 'panels cover'} everything it needs.`;
    return free === 0 ? 'There is no space left for more panels.'
      : `Filling all ${free} free spots covers ${percent((made + free * perPanel) / need)} of its need.`;
  }

  function write(month) {
    const { type, name, floors, flats, spots } = owner;
    const { sunlight, perPanel, hours } = energy.rate(owner, month);
    const kind = panelType(owner);
    const mine = panels.list.filter((p) => p.spot.owner === owner);
    const need = dailyNeed(owner, month);
    const made = mine.reduce((sum, p) => sum + energy.panelDay(p.spot, month), 0);

    $('icon').setAttribute('d', ICONS[type]);
    $('title').textContent = name;
    $('about').textContent = type === 'apartments' ? `${floors} floors, about ${flats} flats`
      : type === 'lamp' ? '100 W lamp, on at night' : 'Its energy need is an estimate';

    drawArc(month, hours);
    count('sunlight', sunlight, percent);
    $('word').textContent = `${sunlightWord(sunlight)} sunlight`;
    $('word').style.color = sunlightColor(sunlight).getStyle();

    $('month').textContent = `Energy on an average day in ${MONTHS[month - 1]}`;
    count('need', need, kWh);
    count('made', made, kWh);
    count('covered', made / need, percent);
    $('battery').style.setProperty('--level', Math.min(1, made / need));
    $('battery').classList.toggle('full', made >= need);
    $('advice').textContent = advice(need, made, perPanel, spots.length - mine.length);

    $('kind').innerHTML = panelDrawing(kind);
    $('type').textContent = kind.name;
    $('size').textContent = `${kind.kw * 1000} W, ${kind.width.toFixed(2)} × ${kind.depth.toFixed(2)} m`;
    count('average', perPanel, kWh);
    $('count').textContent = `${mine.length} of ${spots.length} placed`;
    $('tip').textContent = type === 'lamp' ? 'Click the lamppost again to add or remove its panel.'
      : 'Click the squares on the roof to add or remove panels.';
  }

  // Things that change by themselves: the sun on its arc, the power, the colour of each panel
  function live(hour) {
    const t = (hour - day.rise) / (day.set - day.rise);
    const [x, y] = arcPoint(THREE.MathUtils.clamp(t, 0, 1));
    $('sun').setAttribute('transform', `translate(${x} ${y})`);
    $('sun').style.opacity = t >= 0 && t <= 1 ? 1 : 0;

    const mine = new Map(panels.list.filter((p) => p.spot.owner === owner).map((p) => [p.spot, p]));
    let power = 0;
    owner.spots.forEach((spot, i) => {
      const panel = mine.get(spot);
      power += panel?.power ?? 0;
      const tile = $('tiles').children[i];
      const state = panel?.state ?? null;
      if (tile.getAttribute('class') === state) return;
      if (state) tile.className = state;
      else tile.removeAttribute('class');
    });
    count('now', power, (value) => `${value.toFixed(2)} kW`);
    $('pulse').classList.toggle('on', power > 0);
    $('battery').classList.toggle('charging', power > 0);
  }

  return {
    show(newOwner) {
      owner = newOwner;
      written = '';
      root.classList.toggle('open', owner !== null);
      root.inert = owner === null;            // a closed panel cannot be reached with the Tab key
      if (!owner) return;
      for (const n of Object.values(numbers)) n.shown = 0;
      $('tiles').innerHTML = '<i></i>'.repeat(owner.spots.length);
      root.scrollTop = 0;
      root.classList.remove('fresh');
      void root.offsetWidth;                  // makes the browser start the CSS animation again
      root.classList.add('fresh');
    },
    update(month, hour, dt) {
      if (!owner) return;
      const now = `${month} ${panels.version()}`;
      if (now !== written) write(month);
      written = now;
      live(hour);
      runNumbers(dt);
    },
  };
}
