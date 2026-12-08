/**
 * Generated ambient sound (Web Audio, no audio files).
 * - a soft pad that opens up as the story progresses
 * - wind that follows scroll speed
 * - small UI blips and "clacks" when model pieces land
 */
import { $, cl } from '../core/util.js';
import { state, set, on } from '../core/state.js';

let AC = null,
  master,
  lpf,
  windG,
  windF,
  noise;
let lastClack = 0;

function impulse(sec) {
  const r = AC.sampleRate,
    l = r * sec,
    b = AC.createBuffer(2, l, r);
  for (let c = 0; c < 2; c++) {
    const d = b.getChannelData(c);
    for (let i = 0; i < l; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / l, 3);
  }
  return b;
}

function init() {
  if (AC) return;
  AC = new (window.AudioContext || window.webkitAudioContext)();
  master = AC.createGain();
  master.gain.value = 0;
  const comp = AC.createDynamicsCompressor();
  master.connect(comp).connect(AC.destination);
  const conv = AC.createConvolver();
  conv.buffer = impulse(3.5);
  const wet = AC.createGain();
  wet.gain.value = 0.45;
  conv.connect(wet).connect(master);
  const bus = AC.createGain();
  bus.connect(master);
  bus.connect(conv);
  lpf = AC.createBiquadFilter();
  lpf.type = 'lowpass';
  lpf.frequency.value = 500;
  lpf.Q.value = 0.6;
  lpf.connect(bus);
  // a warm, slow D-major add9 pad: all sines, nothing buzzy
  [146.83, 220, 293.66, 369.99, 329.63, 73.42].forEach((f, i) => {
    const o = AC.createOscillator();
    o.type = 'sine';
    o.frequency.value = f;
    o.detune.value = (Math.random() - 0.5) * 14;
    const g = AC.createGain();
    g.gain.value = 0.032 / (1 + i * 0.35);
    o.connect(g).connect(lpf);
    o.start();
    const l = AC.createOscillator();
    l.frequency.value = 0.04 + i * 0.027;
    const lg = AC.createGain();
    lg.gain.value = 0.025 / (1 + i * 0.35);
    l.connect(lg).connect(g.gain);
    l.start();
  });
  noise = AC.createBuffer(1, AC.sampleRate * 2, AC.sampleRate);
  const nd = noise.getChannelData(0);
  for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
  const ns = AC.createBufferSource();
  ns.buffer = noise;
  ns.loop = true;
  windF = AC.createBiquadFilter();
  windF.type = 'bandpass';
  windF.Q.value = 0.8;
  windF.frequency.value = 500;
  windG = AC.createGain();
  windG.gain.value = 0;
  ns.connect(windF).connect(windG).connect(bus);
  ns.start();
}

export function setSound(onOff) {
  try {
    if (onOff) {
      init();
      AC.resume();
    }
  } catch {
    onOff = false;
  }
  set('sound', onOff);
}

on('sound', (v) => {
  const b = $('#snd');
  b.classList.toggle('on', v);
  b.setAttribute('aria-pressed', v);
  b.querySelector('.snd-l').textContent = v ? 'Sound on' : 'Sound off';
  if (AC) master.gain.setTargetAtTime(v ? 0.55 : 0, AC.currentTime, 0.4);
});

const PENTA = [0, 2, 4, 7, 9]; // D E F# A B
function snap(f) {
  const m = Math.round(12 * Math.log2(f / 293.66));
  const o = Math.floor(m / 12),
    r = ((m % 12) + 12) % 12;
  const k = PENTA.reduce((a, b) => (Math.abs(b - r) < Math.abs(a - r) ? b : a));
  return 293.66 * 2 ** (o + k / 12);
}

export function blip(f = 880, d = 0.5, v = 0.08, type = 'sine') {
  if (!state.sound || !AC) return;
  // every UI sound is a soft sine, snapped to D pentatonic so nothing clashes
  f = snap(f);
  v = Math.min(v, 0.05) * 0.6;
  type = 'sine';
  const t = AC.currentTime,
    o = AC.createOscillator(),
    g = AC.createGain();
  o.type = type;
  o.frequency.setValueAtTime(f, t);
  o.frequency.exponentialRampToValueAtTime(f * 0.995, t + d);
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(v, t + 0.02);
  g.gain.exponentialRampToValueAtTime(0.0001, t + d);
  o.connect(g).connect(master);
  o.start(t);
  o.stop(t + d + 0.05);
}

// D major pentatonic, two octaves: every landing note fits with the pad
const SCALE = [587.33, 659.25, 739.99, 880, 987.77, 1174.66, 1318.51, 1479.98];
let step = 0;
export function clack(pitch = 1) {
  if (!state.sound || !AC) return;
  const n = performance.now();
  if (n - lastClack < 160) return;
  lastClack = n;
  step = (step + 1 + Math.floor(Math.random() * 2)) % SCALE.length;
  const f = SCALE[step] * (pitch < 1 ? 0.5 : 1);
  // a soft marimba-ish pluck: fundamental plus a quiet octave, fast decay
  blip(f, 0.9, 0.035, 'sine');
  blip(f * 2, 0.35, 0.008, 'sine');
}

/** Called every frame with scroll progress, so the sound follows the story. */
export function updateAudio({ heroP, buildP, lit, speed }) {
  if (!state.sound || !AC) return;
  const ct = AC.currentTime;
  windG.gain.setTargetAtTime(cl(speed * 0.003, 0, 0.035), ct, 0.25);
  windF.frequency.setTargetAtTime(260 + heroP * 300 + buildP * 400, ct, 0.4);
  lpf.frequency.setTargetAtTime(420 + heroP * 400 + buildP * 600 + lit * 500, ct, 0.6);
}

export function initAudioUI() {
  $('#snd').addEventListener('click', () => setSound(!state.sound));
  document.addEventListener('pointerdown', (e) => {
    if (e.target.closest?.('.btn')) blip(880, 0.5, 0.025);
  });
}
