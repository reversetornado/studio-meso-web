/**
 * Tiny shared state with change events. Modules read `state.x` and
 * subscribe with `on('x', fn)`; nothing else is global.
 */
const listeners = {};
export const state = {
  entered: false, // user has passed the entry gate
  light: false, // day theme
  sound: false, // generated audio on
  pageOpen: false, // an overlay page (#projects, #kajal, #enquire) is showing
  lenis: null, // smooth-scroll instance (may stay null for reduced motion)
  brief: null, // answers given in the guided chat, if any
  y: 0, // scroll position, read once per frame by main.js
};
export function set(key, value) {
  if (state[key] === value) return;
  state[key] = value;
  (listeners[key] || []).forEach((fn) => fn(value));
}
export function on(key, fn) {
  (listeners[key] ||= []).push(fn);
}
