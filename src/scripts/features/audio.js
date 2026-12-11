/**
 * Generated ambient sound (Web Audio, no audio files).
 * - a soft pad that opens up as the story progresses
 * - the sea while scrolling: a soft wash for slow scrolls, rolling waves
 *   that break harder the faster you scroll
 * - small UI blips and "clacks" when model pieces land
 */
import { $, cl } from '../core/util.js';
import { state, set, on } from '../core/state.js';

let AC = null,
  master,
  lpf,
  bus,
  sea,
  seaG,
  seaF,
  brown;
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
  // gentle: only catches peaks, so big waves still sound bigger than small ones
  comp.threshold.value = -12;
  comp.ratio.value = 4;
  comp.knee.value = 12;
  master.connect(comp).connect(AC.destination);
  const conv = AC.createConvolver();
  conv.buffer = impulse(3.5);
  const wet = AC.createGain();
  wet.gain.value = 0.45;
  conv.connect(wet).connect(master);
  bus = AC.createGain();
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
  // pink noise: the even, rushing texture of surf (no hiss, no scratch)
  const len = AC.sampleRate * 4;
  brown = AC.createBuffer(2, len, AC.sampleRate);
  for (let c = 0; c < 2; c++) {
    const d = brown.getChannelData(c);
    let b0 = 0,
      b1 = 0,
      b2 = 0,
      b3 = 0,
      b4 = 0,
      b5 = 0,
      b6 = 0;
    for (let i = 0; i < len; i++) {
      const w = Math.random() * 2 - 1;
      b0 = 0.99886 * b0 + w * 0.0555179;
      b1 = 0.99332 * b1 + w * 0.0750759;
      b2 = 0.969 * b2 + w * 0.153852;
      b3 = 0.8665 * b3 + w * 0.3104856;
      b4 = 0.55 * b4 + w * 0.5329522;
      b5 = -0.7616 * b5 - w * 0.016898;
      d[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.11;
      b6 = w * 0.115926;
    }
    // normalise so the sea sits at a known level whatever the random draw
    let sum = 0;
    for (let i = 0; i < len; i++) sum += d[i] * d[i];
    const k = 0.22 / Math.sqrt(sum / len);
    for (let i = 0; i < len; i++) d[i] *= k;
  }
  // keep the low rumble out: water, not engine
  sea = AC.createBiquadFilter();
  sea.type = 'highpass';
  sea.frequency.value = 140;
  sea.connect(bus);
  // the wash: always running, swells in and out by itself, louder with scroll
  const src = AC.createBufferSource();
  src.buffer = brown;
  src.loop = true;
  seaF = AC.createBiquadFilter();
  seaF.type = 'lowpass';
  seaF.frequency.value = 450;
  seaF.Q.value = 0.3;
  seaG = AC.createGain();
  seaG.gain.value = 0;
  const swell = AC.createGain(); // slow surf motion, never fully silent
  swell.gain.value = 0.7;
  const lfo = AC.createOscillator();
  lfo.frequency.value = 0.11;
  const lfoG = AC.createGain();
  lfoG.gain.value = 0.3;
  lfo.connect(lfoG).connect(swell.gain);
  lfo.start();
  const lfoF = AC.createGain(); // the same motion opens the filter a little
  lfoF.gain.value = 140;
  lfo.connect(lfoF).connect(seaF.frequency);
  src.connect(seaF).connect(swell).connect(seaG).connect(sea);
  src.start();
}

/**
 * One wave breaking. size 0..1: 0 is a small lap at the shore, 1 is a big,
 * heavy wave (longer rise, deeper body, a bright crash and a long foamy hiss).
 */
let lastWave = 0;
export function wave(size) {
  if (!AC || !state.sound) return;
  const t = AC.currentTime + 0.02;
  const rise = 0.7 + size * 0.9,
    fall = 1.8 + size * 2.6,
    peak = 0.12 + size * 0.8;
  const pan = AC.createStereoPanner ? AC.createStereoPanner() : null;
  if (pan) pan.pan.value = (Math.random() - 0.5) * 0.8;
  const out = pan || AC.createGain();
  out.connect(sea);

  // body: the water rolling in, filter opens as it rises and closes as it pulls back
  const s1 = AC.createBufferSource();
  s1.buffer = brown;
  s1.loop = true;
  s1.playbackRate.value = 0.85 + Math.random() * 0.3;
  const f1 = AC.createBiquadFilter();
  f1.type = 'lowpass';
  f1.Q.value = 0.5;
  f1.frequency.setValueAtTime(300, t);
  f1.frequency.exponentialRampToValueAtTime(900 + size * 2600, t + rise);
  f1.frequency.exponentialRampToValueAtTime(350, t + rise + fall);
  const g1 = AC.createGain();
  // swell in (eased), then a long natural fade as the water draws back
  g1.gain.setValueAtTime(0, t);
  g1.gain.linearRampToValueAtTime(peak * 0.35, t + rise * 0.6);
  g1.gain.linearRampToValueAtTime(peak, t + rise);
  g1.gain.setTargetAtTime(0, t + rise, fall / 3.5);
  s1.connect(f1).connect(g1).connect(out);
  s1.start(t, Math.random() * 3);
  s1.stop(t + rise + fall * 1.6);

  // foam: the airy hiss of the break, only for bigger waves
  if (size > 0.25) {
    const s2 = AC.createBufferSource();
    s2.buffer = brown;
    s2.loop = true;
    s2.playbackRate.value = 2.5;
    const f2 = AC.createBiquadFilter();
    f2.type = 'highpass';
    f2.frequency.value = 900;
    const f3 = AC.createBiquadFilter();
    f3.type = 'lowpass';
    f3.frequency.value = 5000;
    const g2 = AC.createGain();
    const ft = t + rise * 0.85;
    g2.gain.setValueAtTime(0, t);
    g2.gain.setValueAtTime(0, ft);
    g2.gain.linearRampToValueAtTime(peak * 0.4 * size, ft + 0.2);
    g2.gain.setTargetAtTime(0, ft + 0.2, fall / 4);
    s2.connect(f2).connect(f3).connect(g2).connect(out);
    s2.start(t, Math.random() * 3);
    s2.stop(ft + fall * 1.4);
  }

  // weight: a low thump as heavy water lands
  if (size > 0.5) {
    const o = AC.createOscillator();
    o.type = 'sine';
    const ot = t + rise * 0.9;
    o.frequency.setValueAtTime(70, ot);
    o.frequency.exponentialRampToValueAtTime(38, ot + 1.2);
    const og = AC.createGain();
    og.gain.setValueAtTime(0, t);
    og.gain.setValueAtTime(0.0001, ot);
    og.gain.exponentialRampToValueAtTime(0.12 * size, ot + 0.08);
    og.gain.exponentialRampToValueAtTime(0.0001, ot + 1.4);
    o.connect(og).connect(bus);
    o.start(t);
    o.stop(ot + 1.5);
  }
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
  if (AC) master.gain.setTargetAtTime(v && !ducked ? 0.55 : 0, AC.currentTime, 0.4);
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

/**
 * Called every frame with scroll progress, so the sound follows the story.
 * speed is the smoothed scroll speed in px per frame.
 */
let pending = 0,
  gPeak = 0;
export function updateAudio({ heroP, buildP, lit, speed }) {
  if (!state.sound || !AC) return;
  const ct = AC.currentTime;
  // the wash: a quiet sea at rest, fuller and brighter as you scroll
  const calm = Math.pow(cl(speed / 16), 0.7);
  seaG.gain.setTargetAtTime(0.03 + calm * 0.22, ct, calm > 0.05 ? 0.35 : 1.2);
  seaF.frequency.setTargetAtTime(450 + calm * 700 + buildP * 150, ct, 0.5);
  lpf.frequency.setTargetAtTime(420 + heroP * 400 + buildP * 600 + lit * 500, ct, 0.6);
  // waves: each scroll gesture rolls one in. Wait a moment after the gesture
  // starts so its size comes from how fast it really got, not its first frame.
  const now = performance.now();
  if (pending) {
    gPeak = Math.max(gPeak, speed);
    if (now - pending > 220) {
      pending = 0;
      lastWave = now;
      wave(cl(0.12 + (gPeak - 2) / 42));
    }
  } else if (speed > 2.5 && now - lastWave > 1500 - cl(speed / 40) * 700) {
    pending = now;
    gPeak = speed;
  }
}

/** Hush the site's sound while something else (the hidden game) plays. */
let ducked = false;
export function duck(on) {
  ducked = on;
  if (AC) master.gain.setTargetAtTime(on ? 0 : state.sound ? 0.55 : 0, AC.currentTime, 0.3);
}

export function initAudioUI() {
  $('#snd').addEventListener('click', () => setSound(!state.sound));
  document.addEventListener('pointerdown', (e) => {
    if (e.target.closest?.('.btn')) blip(880, 0.5, 0.025);
  });
}
