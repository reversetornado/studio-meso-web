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
  [110, 164.81, 246.94, 277.18, 329.63, 82.41].forEach((f, i) => {
    const o = AC.createOscillator();
    o.type = i % 2 ? 'sine' : 'triangle';
    o.frequency.value = f;
    o.detune.value = (Math.random() - 0.5) * 14;
    const g = AC.createGain();
    g.gain.value = 0.05 / (1 + i * 0.35);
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
  if (AC) master.gain.setTargetAtTime(v ? 0.9 : 0, AC.currentTime, 0.4);
});

export function blip(f = 880, d = 0.5, v = 0.08, type = 'sine') {
  if (!state.sound || !AC) return;
  const t = AC.currentTime,
    o = AC.createOscillator(),
    g = AC.createGain();
  o.type = type;
  o.frequency.setValueAtTime(f, t);
  o.frequency.exponentialRampToValueAtTime(f * 0.995, t + d);
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(v, t + 0.008);
  g.gain.exponentialRampToValueAtTime(0.0001, t + d);
  o.connect(g).connect(master);
  o.start(t);
  o.stop(t + d + 0.05);
}

export function clack(pitch = 1) {
  if (!state.sound || !AC) return;
  const n = performance.now();
  if (n - lastClack < 55) return;
  lastClack = n;
  const t = AC.currentTime,
    s = AC.createBufferSource();
  s.buffer = noise;
  const f = AC.createBiquadFilter();
  f.type = 'bandpass';
  f.frequency.value = 900 * pitch + Math.random() * 500;
  f.Q.value = 3;
  const g = AC.createGain();
  g.gain.setValueAtTime(0.22, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.12);
  s.connect(f).connect(g).connect(master);
  s.start(t, Math.random());
  s.stop(t + 0.14);
  blip(180 * pitch, 0.25, 0.05, 'sine');
}

/** Called every frame with scroll progress, so the sound follows the story. */
export function updateAudio({ heroP, buildP, lit, speed }) {
  if (!state.sound || !AC) return;
  const ct = AC.currentTime;
  windG.gain.setTargetAtTime(cl(speed * 0.012, 0, 0.22), ct, 0.08);
  windF.frequency.setTargetAtTime(300 + heroP * 900 + buildP * 1600 + speed * 20, ct, 0.1);
  lpf.frequency.setTargetAtTime(380 + heroP * 900 + buildP * 1400 + lit * 1200, ct, 0.3);
}

export function initAudioUI() {
  $('#snd').addEventListener('click', () => setSound(!state.sound));
  document.addEventListener('pointerdown', (e) => {
    if (e.target.closest?.('.btn')) blip(300, 0.25, 0.05);
  });
}
