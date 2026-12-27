// ui.js – Task 6 (Omar): the timeline (hour, month, speed, play/pause), the power/energy readout and the help.

import { daylight } from './energy.js';

export const DAY_START = 5;          // first hour shown on the hour slider
export const DAY_END = 22;           // last hour; time wraps back to DAY_START
export const HOURS_PER_SECOND = 1 / 6; // at 1x, one real second is 10 simulated minutes: 600 times faster than real time

export const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July',
  'August', 'September', 'October', 'November', 'December'];

/** 14.5 -> "14:30" */
export function formatClock(hour) {
  const totalMinutes = Math.round(hour * 60);
  const h = Math.floor(totalMinutes / 60);
  const m = totalMinutes % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

/**
 * Moves the clock forward by `hours`. Past DAY_END it starts a new day at DAY_START.
 * @returns {{ hour:number, newDay:boolean }}
 */
export function advanceHour(hour, hours) {
  const next = hour + hours;
  if (next > DAY_END) return { hour: DAY_START + (next - DAY_END), newDay: true };
  return { hour: next, newDay: false };
}

/** Opens the help on the first visit; later only the ? button does. */
function showHelpOnce() {
  try {
    if (localStorage.getItem('sunpath-help')) return;
    localStorage.setItem('sunpath-help', 'seen');
  } catch { return; }                // storage is blocked: never nag on every visit
  document.getElementById('help').showPopover();
}

/**
 * Connects the HUD controls in index.html to a shared state object.
 * @returns {{ state:{hour:number, month:number, playing:boolean, speed:number},
 *             tick(dt:number):void, showPower(kw:number, dt:number):void }}
 */
export function initUI() {
  const hourInput = document.getElementById('hour');
  const track = document.getElementById('track');
  const monthInput = document.getElementById('month');
  const speedInput = document.getElementById('speed');
  const playButton = document.getElementById('play');
  const hourLabel = document.getElementById('hour-label');
  const powerText = document.getElementById('power');
  const energyText = document.getElementById('energy');

  // Shared with main.js: sun.js reads hour/month every frame
  const state = { hour: Number(hourInput.value), month: Number(monthInput.value), playing: true, speed: Number(speedInput.value) };

  let energyKWh = 0;        // energy collected since the start of the simulated day
  let hoursThisFrame = 0;   // simulated hours that passed in the last tick (for energy)
  let dragging = false;     // true while the user holds the hour slider

  // Writes the current hour next to the slider, only when the minute changes
  function refreshLabels() {
    const clock = formatClock(state.hour);
    if (hourLabel.textContent === clock) return;
    hourLabel.textContent = clock;
    hourInput.setAttribute('aria-valuetext', clock);
  }

  // Marks sunrise and sunset of the month on the hour slider
  function markDaylight() {
    const { rise, set } = daylight(state.month);
    for (const [name, hour] of [['rise', rise], ['set', set]]) {
      track.style.setProperty(`--${name}`, (hour - DAY_START) / (DAY_END - DAY_START));
      document.getElementById(`${name}-label`).textContent = formatClock(hour);
    }
  }

  hourInput.addEventListener('input', () => {
    state.hour = Number(hourInput.value);
    refreshLabels();
  });
  // While dragging, the slider wins over the running clock
  hourInput.addEventListener('pointerdown', () => { dragging = true; });
  addEventListener('pointerup', () => { dragging = false; });

  // After a mouse click the timeline lets go of the keyboard, so the arrow keys turn the view again
  document.getElementById('timeline').addEventListener('pointerup', () => setTimeout(() => {
    if (document.activeElement.tagName === 'INPUT') document.activeElement.blur();
  }));

  // Changing the month moves the sun but keeps today's energy
  monthInput.addEventListener('change', () => {
    state.month = Number(monthInput.value);
    markDaylight();
  });
  speedInput.addEventListener('change', () => { state.speed = Number(speedInput.value); });
  // Picked from a list with the mouse: let go of the keyboard here too (see above)
  for (const list of [monthInput, speedInput]) {
    list.addEventListener('change', () => { if (!list.matches(':focus-visible')) list.blur(); });
  }

  playButton.addEventListener('click', () => {
    state.playing = !state.playing;
    playButton.setAttribute('aria-label', state.playing ? 'Pause' : 'Play');
    playButton.classList.toggle('paused', !state.playing);
  });

  refreshLabels();
  markDaylight();
  showHelpOnce();

  return {
    state,

    // Called every frame: advances the simulated clock when playing
    tick(dt) {
      hoursThisFrame = 0;
      if (!state.playing || dragging) return;

      hoursThisFrame = dt * HOURS_PER_SECOND * state.speed;
      const { hour, newDay } = advanceHour(state.hour, hoursThisFrame);
      state.hour = hour;
      if (newDay) energyKWh = 0;
      hourInput.value = hour;
      refreshLabels();
    },

    // Called every frame with the panels' total output in kW
    showPower(kw, dt) {
      energyKWh += kw * hoursThisFrame; // kW x simulated hours = kWh
      powerText.textContent = kw.toFixed(2);
      energyText.textContent = energyKWh.toFixed(2);
    },
  };
}
