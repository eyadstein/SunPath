// ui.js – Task 6 (Omar): sliders, play/pause and the power/energy readout.

/**
 * @returns {{ state:{hour:number, month:number, playing:boolean},
 *             tick(dt:number):void, showPower(kw:number, dt:number):void }}
 */
export function initUI() {
  const state = { hour: 12, month: 6, playing: true };

  // TODO (Task 6): read #hour / #month sliders into state, #play toggles state.playing

  return {
    state,
    tick(dt) {
      // TODO (Task 6): when playing, advance state.hour (wrap 5 -> 19) and move the slider
    },
    showPower(kw, dt) {
      // TODO (Task 6): write kw to #power, accumulate kWh into #energy (reset on a new day)
    },
  };
}
