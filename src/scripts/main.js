/**
 * Entry point. Wires the feature modules together and runs one
 * requestAnimationFrame loop for everything scroll-linked.
 *
 *   core/       shared helpers and state
 *   features/   page behaviour (audio, theme, router, sections, gallery, globe,
 *               pixel field, chat, quick contact)
 *   scene/      three.js story (stage, logo, discipline models, camera, timeline)
 */
import { $, cl, lerp, eio, reducedMotion, lite, slow, isMobile, coarse, stableVH } from './core/util.js';
import { state, set, on } from './core/state.js';
import { initAudioUI, setSound, blip, clack, updateAudio } from './features/audio.js';
import { initTheme } from './features/theme.js';
import { initRouter } from './features/router.js';
import { initSections, updateSections } from './features/sections.js';
import { initEvents } from './features/events.js';
import { initGallery, updateGallery } from './features/gallery.js';
import { initPixelField } from './features/pixel-field.js';
import { initChat } from './features/chat.js';
import { initQuickContact } from './features/quick-contact.js';
import { initPlay } from './features/play.js';
import { initMarkLoop } from './features/mark-loop.js';
import { initSeason } from './features/season.js';
import { initPets } from './features/pet.js';
import { initDream, initTransform } from './features/dream.js';
import { initBrief } from './features/brief.js';
import { initEnquiry } from './features/enquiry.js';
import { initConsent } from './features/consent.js';
import { initNote } from './features/note.js';
import { initAwards } from './features/awards.js';
import { initReader } from './features/reader.js';
import { initTeamGlow } from './features/team-glow.js';
import { initKwDemo } from './features/kw-demo.js';
import { initStack } from './features/stack.js';
import { initMenu, initFindUs } from './features/menu.js';
import { initLblIcons } from './features/lbl-icons.js';
import { initWorldMap, updateWorldMap } from './features/worldmap.js';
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
initConsent();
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
if (!slow) initPixelField();
// the globe gets its own WebGL context: create it only when it nears the screen,
// so phones never hold two 3D contexts during the first, heaviest load
{
  const g = document.getElementById('globe');
  // its own file (it pulls in three.js): fetched only when it nears the screen
  const start = () =>
    import('./features/globe.js')
      .then((m) => m.initGlobe())
      .catch((e) => console.warn('globe disabled:', e));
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
document.documentElement.classList.toggle('slow', slow); // lighter version: no 3D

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
// three.js and the scene live in their own files (scene/boot.js), so the page,
// its text and photos never wait for them:
//  - laptops: loaded now, behind the entry screen, as before
//  - phones: loaded after the entry screen's photos are in, while the visitor
//    reads; the still mark (.hero-still) holds the hero until it arrives
//  - slow phones (data saver, 2G, tiny devices): never loaded; the still mark stays
let stage = null,
  logo = null,
  world = null,
  updateCamera = null;
const root = document.documentElement;
const deferGL = isMobile || coarse; // phones and tablets
// give the page a breath between the heavy 3D steps, so taps and scrolling stay live
const breathe = () => (deferGL ? new Promise((r) => setTimeout(r, 0)) : null);
async function boot3D(onStep = () => {}) {
  try {
    const G = await import('./scene/boot.js');
    onStep(45);
    await breathe();
    const st = G.createStage($('#gl'));
    await breathe();
    const lg = await G.createLogo(st.scene);
    onStep(70);
    await breathe();
    const wd = G.createWorld(st.scene, { clack });
    onStep(80);
    await breathe();
    // compile every shader now, so nothing stalls mid-scroll
    wd.warm(st.renderer, st.camera);
    onStep(85);
    const applyGL = (light) => st.setTheme(light);
    on('light', applyGL);
    applyGL(state.light);
    updateCamera = G.updateCamera;
    [stage, logo, world] = [st, lg, wd];
    if (root.classList.contains('gl-wait')) {
      root.classList.replace('gl-wait', 'gl-in');
      $('#gl').animate?.([{ filter: 'opacity(0)' }, { filter: 'opacity(1)' }], { duration: 900, easing: 'ease-out' });
    }
  } catch (err) {
    console.warn('3D disabled:', err);
    $('#gl').style.display = 'none';
    root.classList.remove('gl-wait');
    root.classList.add('no3d');
  }
}
if (slow) {
  $('#gl').style.display = 'none';
  root.classList.add('no3d');
} else if (!deferGL) {
  await boot3D(progress);
} else root.classList.add('gl-wait');

/* ---------- pointer ---------- */
// a plain {x, y}: the 3D code only reads .x and .y (no three.js needed up front)
const mouse = {
  x: 0,
  y: 0,
  set(x, y) {
    this.x = x;
    this.y = y;
    return this;
  },
};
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
preloadImages((f) => progress((deferGL ? 30 : 85) + f * (deferGL ? 70 : 15))).then(() => {
  progress(100);
  setTimeout(() => $('#gate').classList.add('ready'), 300);
  // phones: text and photos are in; now fetch the 3D in a quiet moment
  if (deferGL && !slow) {
    const go = () => boot3D();
    setTimeout(() => (window.requestIdleCallback ? requestIdleCallback(go, { timeout: 1500 }) : go()), 700);
  }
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
  if (lite) imgs = [...document.querySelectorAll('#work .slide img')].slice(0, slow ? 2 : 5);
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
let t0 = 0;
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
  const t = (now - (t0 ||= now)) / 1000;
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
