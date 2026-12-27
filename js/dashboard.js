// dashboard.js – the city energy card: what all panels do now, and the power they make through the day.
import { DAY_END, DAY_START, MONTHS } from './ui.js';
import { MAX_PANELS } from './panels.js';

const WIDTH = 170, HEIGHT = 48;   // units of the chart's SVG
const WORK_MS = 3;                // time per frame for the chart: a new spot needs shade rays for the whole day

const xOf = (hour) => ((hour - DAY_START) / (DAY_END - DAY_START)) * WIDTH;

/** @returns {{ update(month:number, hour:number):void }}  call it every frame, after panels.update() */
export function createDashboard({ panels, energy }) {
  const $ = (id) => document.getElementById(`city-${id}`);
  let shown = '';                 // month and panels that the chart shows or is working on
  let job = null;                 // { spots, next, kw }: the chart is added up over several frames

  function write(id, text) {
    if ($(id).textContent !== text) $(id).textContent = text;
  }

  function startChart(month) {
    job = { month, spots: panels.list.map((p) => p.spot), next: 0, kw: new Map() }; // kw: hour -> power
  }

  function workOnChart() {
    const stop = performance.now() + WORK_MS;
    while (job.next < job.spots.length && performance.now() < stop) {
      for (const { hour, kw } of energy.panelHours(job.spots[job.next++], job.month)) {
        job.kw.set(hour, (job.kw.get(hour) ?? 0) + kw);
      }
    }
    if (job.next < job.spots.length) return;
    drawChart(job);
    job = null;
  }

  function drawChart({ month, kw, spots }) {
    $('chart').hidden = spots.length === 0;
    if (spots.length === 0) return;
    const peak = Math.max(...kw.values());
    const total = [...kw.values()].reduce((sum, value) => sum + value, 0);
    $('bars').innerHTML = [...kw].map(([hour, value]) => {
      const height = peak > 0 ? (value / peak) * HEIGHT : 0;
      return `<rect x="${xOf(hour - 0.42)}" y="${HEIGHT - height}" width="${xOf(DAY_START + 0.84)}" height="${height}"/>`;
    }).join('');
    write('title', `Average ${MONTHS[month - 1].slice(0, 3)} day`);
    write('peak', `${total.toFixed(total < 9.95 ? 1 : 0)} kWh, peak ${peak.toFixed(1)} kW`);
  }

  return {
    update(month, hour) {
      const count = { sunny: 0, cloudy: 0, shaded: 0, night: 0 };
      for (const { state } of panels.list) count[state]++;
      for (const state of ['sunny', 'cloudy', 'shaded']) write(state, String(count[state]));
      const placed = panels.list.length;
      write('note', placed === 0 ? 'No panels yet. Click a building to start.'
        : `${placed} of ${MAX_PANELS} panels placed${count.night === placed ? ', resting at night' : ''}`);

      const now = `${month} ${panels.version()}`;
      if (now !== shown) startChart(month);
      shown = now;
      if (job) workOnChart();
      $('now').setAttribute('transform', `translate(${xOf(hour)} 0)`);
    },
  };
}
