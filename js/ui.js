// ui.js – Task 6 (Omar): sliders, play/pause and the power/energy readout.

export const DAY_START = 5;          // first hour shown on the hour slider
export const DAY_END = 22;           // last hour; time wraps back to DAY_START
export const HOURS_PER_SECOND = 0.5; // simulation speed: 1 simulated hour every 2 real seconds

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

/**
 * Connects the HUD controls in index.html to a shared state object.
 * @returns {{ state:{hour:number, month:number, playing:boolean},
 *             tick(dt:number):void, showPower(kw:number, dt:number):void }}
 */
export function initUI() {
  const hourInput = document.getElementById('hour');
  const monthInput = document.getElementById('month');
  const playButton = document.getElementById('play');
  const hourLabel = document.getElementById('hour-label');
  const monthLabel = document.getElementById('month-label');
  const powerText = document.getElementById('power');
  const energyText = document.getElementById('energy');

  // Shared with main.js: sun.js reads hour/month every frame
  const state = { hour: Number(hourInput.value), month: Number(monthInput.value), playing: true };

  let energyKWh = 0;        // energy collected since the start of the simulated day
  let hoursThisFrame = 0;   // simulated hours that passed in the last tick (for energy)
  let dragging = false;     // true while the user holds the hour slider

  // Writes the current hour/month into the labels next to the sliders
  function refreshLabels() {
    hourLabel.textContent = formatClock(state.hour);
    monthLabel.textContent = MONTHS[state.month - 1];
  }

  hourInput.addEventListener('input', () => {
    state.hour = Number(hourInput.value);
    refreshLabels();
  });
  // While dragging, the slider wins over the running clock
  hourInput.addEventListener('pointerdown', () => { dragging = true; });
  addEventListener('pointerup', () => { dragging = false; });

  // After a mouse drag the slider lets go of the keyboard, so the arrow keys turn the view again
  for (const input of [hourInput, monthInput]) input.addEventListener('pointerup', () => input.blur());

  // Changing the month moves the sun but keeps today's energy
  monthInput.addEventListener('input', () => {
    state.month = Number(monthInput.value);
    refreshLabels();
  });

  playButton.addEventListener('click', () => {
    state.playing = !state.playing;
    playButton.textContent = state.playing ? 'Pause' : 'Play';
  });

  refreshLabels();

  return {
    state,

    // Called every frame: advances the simulated clock when playing
    tick(dt) {
      hoursThisFrame = 0;
      if (!state.playing || dragging) return;

      hoursThisFrame = dt * HOURS_PER_SECOND;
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
