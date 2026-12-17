/**
 * Project globe. The land is drawn as small cubes (the MESO pixel), and each
 * project city is an orange column of stacked blocks, taller where there is
 * more work. Drag to turn (with inertia), hover or tap a column for its
 * note, or pick a city in the list to fly to it.
 *
 * Data: public/data/land.json (flat [lat, lon, ...], see scripts/gen-globe.mjs)
 * and content/site.json -> locations.places.
 * Uses its own small three.js renderer and only renders while on screen.
 */
import * as THREE from 'three';
import { $, $$, cl, siteData, escapeHtml, isMobile, reducedMotion, lite } from '../core/util.js';
import { state, on } from '../core/state.js';
import { blip } from './audio.js';

const R = 1;
const rad = (d) => (d * Math.PI) / 180;

function toVec(lat, lon, r = R) {
  const phi = rad(90 - lat),
    th = rad(lon + 180);
  return new THREE.Vector3(-Math.sin(phi) * Math.cos(th) * r, Math.cos(phi) * r, Math.sin(phi) * Math.sin(th) * r);
}

/** Rotation (x tilt, y spin) that brings lat/lon to face the camera. */
function facing(lat, lon) {
  const th = rad(lon + 180);
  return { x: rad(lat), y: -Math.atan2(-Math.cos(th), Math.sin(th)) };
}

export async function initGlobe() {
  const cv = $('#globe');
  if (!cv) return;
  const places = siteData.places || [];
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas: cv, antialias: !lite, alpha: true });
  } catch {
    cv.closest('.globe-wrap').classList.add('no-gl');
    return;
  }
  renderer.setPixelRatio(Math.min(devicePixelRatio, lite ? 1 : 1.5));
  renderer.setClearColor(0, 0);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 20);
  camera.position.set(0, 0, 4.4);
  scene.add(new THREE.HemisphereLight('#fff6ee', '#3a2c26', 1.6));
  const key = new THREE.DirectionalLight('#ffffff', 1.6);
  key.position.set(2, 3, 4);
  scene.add(key);

  const tilt = new THREE.Group(),
    spin = new THREE.Group();
  tilt.add(spin);
  scene.add(tilt);

  // core sphere: a soft body so the back blocks read as "behind"
  const coreMat = new THREE.MeshStandardMaterial({ roughness: 0.9, transparent: true, opacity: 0.92 });
  spin.add(new THREE.Mesh(new THREE.SphereGeometry(R * 0.985, 48, 32), coreMat));

  // land blocks
  const landMat = new THREE.MeshStandardMaterial({ roughness: 0.75 });
  let land = [];
  try {
    land = await (await fetch('data/land.json')).json();
  } catch {
    /* globe still shows the pins */
  }
  const n = land.length / 2,
    s = isMobile ? 0.026 : 0.022;
  const blocks = new THREE.InstancedMesh(new THREE.BoxGeometry(s, s, s * 0.9), landMat, n);
  const dummy = new THREE.Object3D();
  for (let i = 0; i < n; i++) {
    dummy.position.copy(toVec(land[i * 2], land[i * 2 + 1], R + s * 0.2));
    dummy.lookAt(0, 0, 0);
    dummy.updateMatrix();
    blocks.setMatrixAt(i, dummy.matrix);
  }
  spin.add(blocks);

  // project columns: one block per project (min 2), stacked outward
  const pinMat = new THREE.MeshStandardMaterial({
    color: '#e8562a',
    roughness: 0.45,
    emissive: '#e8562a',
    emissiveIntensity: 0.45,
  });
  const pins = places.map((p, i) => {
    const g = new THREE.Group();
    const h = 2 + Math.min((p.projects || []).length, 4);
    for (let k = 0; k < h; k++) {
      const b = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.05, 0.045), pinMat);
      b.position.z = -0.048 * k - 0.03;
      b.userData.i = i;
      g.add(b);
    }
    g.position.copy(toVec(p.lat, p.lon, R));
    g.lookAt(0, 0, 0);
    spin.add(g);
    return g;
  });
  const pinMeshes = pins.flatMap((g) => g.children);

  // flight lines: from the Delhi studio out to every project city, drawn on a
  // loop with a block travelling along each, so the globe tells the story
  const home = places.findIndex((p) => p.id === 'delhi');
  const ARC_N = 64;
  const arcs =
    home < 0 || reducedMotion
      ? []
      : places
          .map((p, i) => {
            if (i === home) return null;
            const a = toVec(places[home].lat, places[home].lon, R),
              b = toVec(p.lat, p.lon, R);
            const lift = 1 + 0.12 + a.distanceTo(b) * 0.28;
            const mid = a.clone().add(b).normalize().multiplyScalar(lift);
            const curve = new THREE.QuadraticBezierCurve3(
              a.clone().multiplyScalar(1.01),
              mid,
              b.clone().multiplyScalar(1.01),
            );
            const pts = curve.getPoints(ARC_N);
            const geo = new THREE.BufferGeometry().setFromPoints(pts);
            const mat = new THREE.LineBasicMaterial({ color: '#f1582d', transparent: true, opacity: 0.85 });
            const line = new THREE.Line(geo, mat);
            geo.setDrawRange(0, 0);
            spin.add(line);
            const dot = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.035, 0.035), pinMat);
            spin.add(dot);
            return { line, mat, geo, pts, dot, off: i * 0.37 };
          })
          .filter(Boolean);
  let arcT = 0;
  // pins breathe: the top block of each column bobs gently
  const tops = pins.map((g) => g.children[g.children.length - 1]);

  const theme = (light) => {
    coreMat.color.set(light ? '#efe5db' : '#231d22');
    landMat.color.set(light ? '#b9a594' : '#8a7670');
  };
  on('light', theme);
  theme(state.light);

  // ---- interaction ----
  const start = places.find((p) => p.country === 'India') || places[0] || { lat: 22, lon: 79 };
  const f0 = facing(start.lat - 8, start.lon);
  let rx = f0.x,
    ry = f0.y,
    vx = 0,
    vy = 0,
    target = null,
    drag = null,
    active = -1,
    visible = false,
    idle = 0;

  const tip = $('#gtip');
  const ray = new THREE.Raycaster(),
    m = new THREE.Vector2();

  // a city's details pop out as a bubble right at its name; the bubble floats
  // over the list, so opening a city never changes the page height
  const card = $('#plCard');
  let shown = -1;
  function fill(i) {
    if (!card) return;
    if (i < 0) {
      card.classList.toggle('show', false);
      shown = -1;
      return;
    }
    if (i === shown) return;
    shown = i;
    const li = $$('#places li')[i];
    const src = li?.querySelector('.pl-more > div');
    if (!src) return;
    const d = document.createElement('div');
    d.className = 'pl-in';
    d.innerHTML = src.innerHTML;
    card.replaceChildren(d);
    card.classList.toggle('show', false);
    card.classList.toggle('up', false);
    const host = card.offsetParent;
    const top = li.offsetTop + li.offsetHeight + 4;
    const up = host && top + card.offsetHeight > host.clientHeight + 40;
    card.style.top = (up ? li.offsetTop - card.offsetHeight - 4 : top) + 'px';
    card.classList.toggle('up', !!up);
    void card.offsetWidth; // restart the pop
    card.classList.toggle('show', true);
  }
  function show(i) {
    active = i;
    $$('#places li').forEach((li, k) => li.classList.toggle('on', k === i));
    fill(i);
    if (i < 0) {
      tip.hidden = true;
      return;
    }
    const p = places[i];
    const count = (p.projects || []).length;
    tip.innerHTML = `<b>${escapeHtml(p.city)}</b><span>${escapeHtml(p.country)}${count ? ` · ${count} project${count > 1 ? 's' : ''}` : ''}</span>`;
    tip.hidden = false;
  }
  function flyTo(i) {
    const p = places[i];
    target = facing(p.lat, p.lon);
    // shortest way round
    while (target.y - ry > Math.PI) target.y -= Math.PI * 2;
    while (target.y - ry < -Math.PI) target.y += Math.PI * 2;
    show(i);
    blip(560 + i * 50, 0.5, 0.04);
  }

  function pick(e) {
    const r = cv.getBoundingClientRect();
    m.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(m, camera);
    const hit = ray.intersectObjects(pinMeshes)[0];
    return hit ? hit.object.userData.i : -1;
  }

  cv.addEventListener('pointerdown', (e) => {
    drag = { x: e.clientX, y: e.clientY, moved: 0 };
    target = null;
    cv.setPointerCapture(e.pointerId);
  });
  cv.addEventListener('pointermove', (e) => {
    if (drag) {
      const dx = e.clientX - drag.x,
        dy = e.clientY - drag.y;
      drag.moved += Math.abs(dx) + Math.abs(dy);
      drag.x = e.clientX;
      drag.y = e.clientY;
      vy = dx * 0.006;
      vx = dy * 0.004;
      ry += vy;
      rx = cl(rx + vx, -1.1, 1.1);
      idle = 0;
    } else if (e.pointerType === 'mouse') {
      const i = pick(e);
      cv.style.cursor = i >= 0 ? 'pointer' : '';
      if (i !== active && i >= 0) show(i);
    }
  });
  const up = (e) => {
    if (drag && drag.moved < 6) {
      const i = pick(e);
      if (i >= 0) flyTo(i);
    }
    drag = null;
  };
  cv.addEventListener('pointerup', up);
  cv.addEventListener('pointercancel', () => (drag = null));
  $('#places')?.addEventListener('click', (e) => {
    const b = e.target.closest('button[data-i]');
    if (b) flyTo(+b.dataset.i);
  });
  // hover a city (mouse only): the globe turns to it and its card pops in
  $('#places')?.addEventListener('pointerover', (e) => {
    if (e.pointerType !== 'mouse') return;
    const b = e.target.closest('button[data-i]');
    if (!b || +b.dataset.i === active) return;
    touched = performance.now();
    flyTo(+b.dataset.i);
  });

  const resize = () => {
    const w = cv.clientWidth || 400;
    renderer.setSize(w, w, false);
  };
  resize();
  addEventListener('resize', resize);
  new IntersectionObserver((es) => (visible = es[0].isIntersecting), { rootMargin: '100px' }).observe(cv);

  // scroll tour: as the section passes, the globe turns and zooms to each
  // place in the list in turn (paused for a few seconds after you drag or tap)
  const sec = $('#map');
  let touched = -1e9,
    tourI = -1;
  ['pointerdown', 'wheel'].forEach((ev) =>
    cv.addEventListener(ev, () => (touched = performance.now()), { passive: true }),
  );
  $('#places')?.addEventListener('click', () => (touched = performance.now()));
  const tour = () => {
    if (!sec || !places.length || performance.now() - touched < 5000) return;
    const r = sec.getBoundingClientRect(),
      vh = innerHeight;
    const p = cl((vh * 0.55 - r.top) / Math.max(1, r.height - vh * 0.3));
    const i = p <= 0 || p >= 1 ? -1 : Math.min(places.length - 1, Math.floor(p * places.length));
    if (i !== tourI) {
      tourI = i;
      if (i >= 0) flyTo(i);
      else show(-1);
    }
  };

  const pv = new THREE.Vector3();
  function frame() {
    requestAnimationFrame(frame);
    if (!visible) return;
    if (!reducedMotion) tour();

    if (target) {
      rx += (target.x - rx) * 0.08;
      ry += (target.y - ry) * 0.08;
      if (Math.abs(target.x - rx) + Math.abs(target.y - ry) < 0.002) target = null;
    } else if (!drag) {
      vx *= 0.92;
      vy *= 0.94;
      ry += vy;
      rx = cl(rx + vx, -1.1, 1.1);
      idle++;
      if (idle > 240 && active < 0 && !reducedMotion) ry += 0.0012;
    }
    tilt.rotation.x = rx;
    spin.rotation.y = ry;

    arcT += 1 / 60;
    for (const a of arcs) {
      const c = ((arcT * 0.35 + a.off) % 1.6) / 1.6; // draw, hold, fade
      const draw = Math.min(1, c / 0.5);
      const n = Math.max(2, Math.floor(draw * ARC_N) + 1);
      a.geo.setDrawRange(0, n);
      a.mat.opacity = c > 0.8 ? Math.max(0, 0.85 * (1 - (c - 0.8) / 0.2)) : 0.85;
      a.dot.position.copy(a.pts[Math.min(ARC_N, n - 1)]);
      a.dot.visible = c < 0.8;
    }
    tops.forEach((b, i) => {
      if (b) b.position.z = b.userData.z0 ?? (b.userData.z0 = b.position.z);
      if (b) b.position.z = b.userData.z0 - Math.max(0, Math.sin(arcT * 2.2 + i)) * 0.03;
    });

    if (active >= 0) {
      pins[active].getWorldPosition(pv);
      const facingCam = pv.z > 0.2;
      pv.project(camera);
      tip.style.left = ((pv.x + 1) / 2) * 100 + '%';
      tip.style.top = ((1 - pv.y) / 2) * 100 + '%';
      tip.style.opacity = facingCam ? 1 : 0;
    }
    renderer.render(scene, camera);
  }
  // compile the shaders now, not on the first visible frame
  try {
    renderer.compile(scene, camera);
  } catch {}
  requestAnimationFrame(frame);
}
