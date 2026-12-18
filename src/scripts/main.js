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
import { $, cl, lerp, eio, reducedMotion, lite, stableVH } from './core/util.js';
import { state, set, on } from './core/state.js';
import { initAudioUI, setSound, blip, clack, updateAudio } from './features/audio.js';
import { initTheme } from './features/theme.js';
import { initRouter } from './features/router.js';
import { initSections, updateSections } from './features/sections.js';
import { initEvents } from './features/events.js';
import { initGallery, updateGallery } from './features/gallery.js';
import { initPixelField } from './features/pixel-field.js';
import { initGlobe } from './features/globe.js';
import { initChat } from './features/chat.js';
import { initQuickContact } from './features/quick-contact.js';
import { initPlay } from './features/play.js';
import { initMarkLoop } from './features/mark-loop.js';
import { initSeason } from './features/season.js';
import { initPets } from './features/pet.js';
import { initDream, initTransform } from './features/dream.js';
import { initBrief } from './features/brief.js';
import { initEnquiry } from './features/enquiry.js';
import { initNote } from './features/note.js';
import { initAwards } from './features/awards.js';
import { initReader } from './features/reader.js';
import { initTeamGlow } from './features/team-glow.js';
import { initKwDemo } from './features/kw-demo.js';
import { initStack } from './features/stack.js';
import { initMenu, initFindUs } from './features/menu.js';
import { initLblIcons } from './features/lbl-icons.js';
import { initWorldMap, updateWorldMap } from './features/worldmap.js';
import { createStage } from './scene/stage.js';
import { createLogo } from './scene/logo.js';
import { createWorld } from './scene/world.js';
import { updateCamera } from './scene/camera.js';
import { readTimeline, updateOverlays } from './scene/story.js';

// A reload (or a phone restoring a discarded tab) starts at the top, where the
// entry screen is: never reopen mid-page behind the "enter" prompt.
if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
scrollTo(0, 0);
addEventListener('pageshow', (e) => e.persisted || state.entered || scrollTo(0, 0));

const loader = $('#gbar');
const progress = (p) => (loader.style.width = p + '%');
progress(20);

/* ---------- page features (work without WebGL) ---------- */
initMarkLoop();
initSeason();
initPets();
initDream();
initTransform();
initBrief();
initEnquiry();
initNote();
initAwards();
initReader();
initTeamGlow();
initKwDemo();
initStack();
initMenu();
initFindUs();
initLblIcons();
initWorldMap();
initAudioUI();
initTheme();
initSections();
initEvents();
initQuickContact();
initPlay();
initChat();
initGallery();
initPixelField();
// the globe gets its own WebGL context: create it only when it nears the screen,
// so phones never hold two 3D contexts during the first, heaviest load
{
  const g = document.getElementById('globe');
  const start = () => initGlobe().catch((e) => console.warn('globe disabled:', e));
  if (g && 'IntersectionObserver' in window) {
    // built well ahead, in a quiet moment, so its one-off setup never lands
    // in the middle of a scroll
    const idle = (fn) => (window.requestIdleCallback ? requestIdleCallback(fn, { timeout: 2500 }) : setTimeout(fn, 400));
    const io = new IntersectionObserver(
      (es) => {
        if (es.some((x) => x.isIntersecting)) {
          io.disconnect();
          idle(start);
        }
      },
      { rootMargin: '2600px 0px' },
    );
    io.observe(g);
  } else start();
}
const route = initRouter();

document.documentElement.classList.toggle('lite', lite); // CSS drops costly effects

/* ---------- smooth scroll ---------- */
// phones scroll natively: smoothing a finger swipe feels wavy and costs memory
if (!reducedMotion && window.Lenis && matchMedia('(pointer:fine)').matches) {
  set(
    'lenis',
    new window.Lenis({
      lerp: 0.09,
      smoothWheel: true,
      wheelMultiplier: 0.7,
      touchMultiplier: 1.2,
      // overlay pages, the contact sheet and side-scrolling rows scroll on their
      // own: Lenis must let wheel and touch through to them (also while stopped)
      // the studies shelf only takes sideways swipes: a normal wheel over it
      // keeps scrolling the page through Lenis (letting it through natively
      // made the page and Lenis fight: the stuck, jittery blog section)
      prevent: (el) =>
        el.matches(
          '.page, .sheet, .chat-log, .d-thumbs, .brief, .play-stage, .pad, .pet-wrap, .mascot, .tet, [data-lenis-prevent]',
        ) ||
        ((el.id === 'insRow' || el.id === 'evRow') && el._sideways),
    }),
  );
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
  let imgs = [...document.querySelectorAll('#work img, #team img, #services img, #studio img, #insights img')];
  // phones: decoding every photo at once can use hundreds of MB and get the tab
  // killed (white screen, reload). Warm up the first work photos only; the
  // carousel loads the rest just before they slide in.
  if (lite) imgs = [...document.querySelectorAll('#work .slide img')].slice(0, 5);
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
  lastNow = 0,
  shadowY = -1,
  progY = -1;
const progEl = $('#prog');

function frame(now) {
  requestAnimationFrame(frame);

  state.lenis?.raf(now);
  const t = clock.getElapsedTime();
  const dt = Math.min((now - (lastNow || now)) / 1000 || 0.016, 0.05);
  lastNow = now;
  const y = scrollY,
    vh = stableVH();
  state.y = y; // shared, so no other module has to read scrollY (a forced layout) on its own
  velocity = lerp(velocity, y - lastY, 0.2);
  lastY = y;
  speed = lerp(speed, Math.abs(velocity), 0.1);

  if (y !== progY) {
    progY = y;
    progEl.style.transform = `scaleX(${cl(y / (document.documentElement.scrollHeight - vh)).toFixed(4)})`;
  }

  const T = readTimeline(y, vh);
  updateOverlays(T);
  updateSections(vh);
  updateGallery(vh);
  updateAudio({ heroP: T.A, buildP: T.bp, lit: T.Lt, speed });

  if (!stage) return;
  // the finished mark fades out as Our story scrolls in, instead of vanishing
  const glEl = (frame.gl ||= $('#gl'));
  const fadeO = T.past ? 0 : (1 - T.leave).toFixed(3);
  if (glEl._o !== fadeO) {
    glEl._o = fadeO;
    glEl.style.opacity = fadeO;
    glEl.style.visibility = T.past ? 'hidden' : 'visible';
  }
  // the world map rises behind the mark as the pavilion turns into it
  updateWorldMap(T.past ? 0 : Math.min(1, (T.morph || 0) * 1.4) * (1 - T.leave) * 0.9);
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
  world.update(T, { light: state.light, sun: stage.sun, camera: stage.camera });
  // the shadow map only changes when blocks move (scroll) or the logo intro runs
  if (y !== shadowY || intro < 1) {
    shadowY = y;
    stage.renderer.shadowMap.needsUpdate = true;
  }
  stage.renderer.render(stage.scene, stage.camera);
}
requestAnimationFrame(frame);
