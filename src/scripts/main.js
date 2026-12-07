/**
 * Entry point. Wires the feature modules together and runs one
 * requestAnimationFrame loop for everything scroll-linked.
 *
 *   core/       shared helpers and state
 *   features/   page behaviour (audio, theme, router, sections, gallery, globe,
 *               pixel field, chat, quick contact)
 *   scene/      three.js story (stage, logo, discipline models, camera, timeline)
 */
import * as THREE from 'three';
import { $, cl, lerp, eio, reducedMotion } from './core/util.js';
import { state, set, on } from './core/state.js';
import { initAudioUI, setSound, blip, clack, updateAudio } from './features/audio.js';
import { initTheme } from './features/theme.js';
import { initRouter } from './features/router.js';
import { initSections, updateSections } from './features/sections.js';
import { initGallery, updateGallery } from './features/gallery.js';
import { initPixelField } from './features/pixel-field.js';
import { initGlobe } from './features/globe.js';
import { initChat } from './features/chat.js';
import { initQuickContact } from './features/quick-contact.js';
import { initPlay } from './features/play.js';
import { createStage } from './scene/stage.js';
import { createLogo } from './scene/logo.js';
import { createWorld } from './scene/world.js';
import { updateCamera, updateWorkCamera } from './scene/camera.js';
import { readTimeline, updateOverlays } from './scene/story.js';

const loader = $('#gbar');
const progress = (p) => (loader.style.width = p + '%');
progress(20);

/* ---------- page features (work without WebGL) ---------- */
initAudioUI();
initTheme();
initSections();
initQuickContact();
initPlay();
initChat();
initGallery();
initPixelField();
initGlobe().catch((e) => console.warn('globe disabled:', e));
const route = initRouter();

/* ---------- smooth scroll ---------- */
if (!reducedMotion && window.Lenis) {
  set('lenis', new window.Lenis({ lerp: 0.055, smoothWheel: true, wheelMultiplier: 0.7, touchMultiplier: 1.2 }));
  state.lenis.stop();
}

/* ---------- 3D stage ---------- */
let stage = null,
  logo = null,
  world = null;
try {
  stage = createStage($('#gl'));
  progress(45);
  logo = await createLogo(stage.scene);
  progress(70);
  world = createWorld(stage.scene, { clack });
  progress(80);
  // compile every shader now, behind the entry screen, so nothing stalls mid-scroll
  world.warm(stage.renderer, stage.camera);
  progress(85);
  const applyGL = (light) => stage.setTheme(light);
  on('light', applyGL);
  applyGL(state.light);
} catch (err) {
  console.warn('3D disabled:', err);
  $('#gl').style.display = 'none';
}

/* ---------- pointer ---------- */
const mouse = new THREE.Vector2(0, 0);
const pointer = { speed: 0, isMouse: false };
addEventListener(
  'pointermove',
  (e) => {
    const nx = (e.clientX / innerWidth) * 2 - 1,
      ny = -(e.clientY / innerHeight) * 2 + 1;
    pointer.speed = Math.hypot(nx - mouse.x, ny - mouse.y);
    mouse.set(nx, ny);
    pointer.isMouse = e.pointerType === 'mouse';
  },
  { passive: true },
);

/* ---------- entry gate ---------- */
let introT0 = 0;
function enter(withSound) {
  if (state.entered) return;
  set('entered', true);
  introT0 = performance.now();
  $('#gate').classList.add('out');
  document.body.classList.remove('locked');
  $('#nav').classList.remove('hide');
  state.lenis?.start();
  setSound(withSound);
  if (withSound) setTimeout(() => blip(440, 1.6, 0.06), 200);
  route();
}
$('#enterS').addEventListener('click', () => enter(true));
$('#enterQ').addEventListener('click', () => enter(false));
preloadImages((f) => progress(85 + f * 15)).then(() => {
  progress(100);
  setTimeout(() => $('#gate').classList.add('ready'), 300);
});

/**
 * Fetch and decode the images people meet while scrolling (work photos,
 * team, services) while the entry screen is up, so they appear instantly.
 * Gives up after 8 s on slow connections; the rest keep loading lazily.
 */
function preloadImages(onProgress) {
  const imgs = [...document.querySelectorAll('#work img, #team img, #services img, #studio img, #insights img')];
  if (!imgs.length) return Promise.resolve();
  let done = 0;
  const one = (img) => {
    img.loading = 'eager';
    return (img.decode ? img.decode() : Promise.resolve())
      .catch(() => {})
      .finally(() => onProgress(++done / imgs.length));
  };
  return Promise.race([Promise.all(imgs.map(one)), new Promise((r) => setTimeout(r, 8000))]);
}

/* ---------- frame loop ---------- */
const clock = new THREE.Clock();
let lastY = scrollY,
  velocity = 0,
  speed = 0,
  lastNow = 0;

function frame(now) {
  requestAnimationFrame(frame);

  state.lenis?.raf(now);
  const t = clock.getElapsedTime();
  const dt = Math.min((now - (lastNow || now)) / 1000 || 0.016, 0.05);
  lastNow = now;
  const y = scrollY,
    vh = innerHeight;
  velocity = lerp(velocity, y - lastY, 0.2);
  lastY = y;
  speed = lerp(speed, Math.abs(velocity), 0.1);

  $('#prog').style.transform = `scaleX(${cl(y / (document.documentElement.scrollHeight - vh))})`;

  const T = readTimeline(y, vh);
  updateOverlays(T);
  updateSections(vh, velocity);
  const W = updateGallery(vh);
  updateAudio({ heroP: T.A, buildP: T.bp, lit: T.Lt, speed });

  if (!stage) return;
  const workMode = T.past && W.active;
  $('#gl').style.visibility = T.past && !workMode ? 'hidden' : 'visible';
  document.body.classList.toggle('work-3d', workMode);
  if (workMode) return renderWork(W, t);
  if (wasWork) {
    wasWork = false;
    $('#gl').style.transform = '';
    stage.camera.clearViewOffset();
    logo.group.visible = true;
  }
  if (T.past) return;

  const intro = state.entered ? eio(cl((now - introT0) / 2600)) : 0.35 + Math.sin(t * 0.8) * 0.05;
  updateCamera(stage.camera, { ...T, t }, mouse);
  logo.update({
    t,
    dt,
    A: T.A,
    burst: T.burst,
    intro,
    camera: stage.camera,
    mouse,
    hasMouse: pointer.isMouse,
    light: state.light,
    pointer,
  });
  world.update(T, { light: state.light, sun: stage.sun });
  stage.renderer.shadowMap.needsUpdate = true;
  stage.renderer.render(stage.scene, stage.camera);
}
requestAnimationFrame(frame);

/* ---------- work section: the discipline models next to the project photos ---------- */
let wasWork = false;
function renderWork(W, t) {
  const cam = stage.camera;
  const enter = !wasWork;
  $('#gl').style.transform = W.shift ? `translate3d(0,${W.shift.toFixed(1)}px,0)` : '';
  if (enter) {
    wasWork = true;
    logo.group.visible = false;
  }
  // push the model to the left half on desktop and the top band on phones,
  // leaving the photo arc clear
  const w = innerWidth,
    h = innerHeight;
  // split view (model left, photos right) on wide screens and phones held sideways
  if (w > 900 || (w > h && h < 600)) cam.setViewOffset(w, h, w * 0.2, -h * (h < 600 ? 0.04 : 0.14), w, h);
  else cam.setViewOffset(w, h, 0, h * 0.15, w, h);
  // Nothing to draw when the page and pointer are still: after the camera has
  // settled, skip frames entirely (keeps old devices cool and scrolling smooth).
  const sig = `${scrollY}|${mouse.x.toFixed(3)}|${mouse.y.toFixed(3)}|${w}x${h}|${state.light}`;
  if (sig !== workSig || enter) {
    workSig = sig;
    workSettle = 45;
  } else if (workSettle-- <= 0) return;
  const moved = workSettle === 45;
  updateWorkCamera(cam, { u: W.u, t }, mouse, enter);
  world.update({ tr: 1, Lt: 1, models: W.models }, { light: state.light, sun: stage.sun });
  if (moved) stage.renderer.shadowMap.needsUpdate = true;
  stage.renderer.render(stage.scene, cam);
}
let workSig = '',
  workSettle = 0;
