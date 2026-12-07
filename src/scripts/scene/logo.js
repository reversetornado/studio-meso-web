/**
 * The MESO mark built from thousands of blocks (sampled from the logo PNG's
 * alpha), plus a liquid-glass orb and a warm glow behind it.
 * Blocks fly in from a cloud, assemble, react to the cursor, then burst
 * away as the story moves on to the pavilion.
 */
import * as THREE from 'three';
import { cl, lerp, eio, sm, isMobile, lite } from '../core/util.js';
import { GLYPH } from './models/parts.js';

const LOGO_SRC = 'img/brand/logo-light-text.png';
const LOGO_W = 615,
  LOGO_H = 184;
// The mark occupies x 0..183, y 0..181 of the logo artwork as a 10 x 9 grid of modules.
const MARK_W = 183,
  MARK_H = 181;

const loadImage = (src) =>
  new Promise((r) => {
    const im = new Image();
    im.onload = () => r(im);
    im.onerror = () => r(null);
    im.src = src;
  });

function sampleLogo(img, step) {
  const c = document.createElement('canvas');
  c.width = LOGO_W;
  c.height = LOGO_H;
  const x = c.getContext('2d', { willReadFrequently: true });
  if (img) x.drawImage(img, 0, 0, LOGO_W, LOGO_H);
  else {
    x.fillStyle = '#fff';
    x.font = '800 120px Montserrat, Arial';
    x.fillText('MESO.', 200, 160);
  }
  const d = x.getImageData(0, 0, LOGO_W, LOGO_H).data,
    pts = [];
  for (let y = 0; y < LOGO_H; y += step)
    for (let i = 0; i < LOGO_W; i += step) {
      let best = 0,
        bi = 0;
      for (let yy = y; yy < Math.min(LOGO_H, y + step); yy++)
        for (let xx = i; xx < Math.min(LOGO_W, i + step); xx++) {
          const k = (yy * LOGO_W + xx) * 4;
          if (d[k + 3] > best) {
            best = d[k + 3];
            bi = k;
          }
        }
      if (best > 110 && i + step / 2 > MARK_W + 4)
        pts.push([i + step / 2 - LOGO_W / 2, LOGO_H / 2 - (y + step / 2), d[bi] > 200 && d[bi + 1] < 160]);
    }
  // The mark itself is built from its true modules, each split into an exact
  // sub-grid of blocks, so its edges line up with the artwork.
  const cols = GLYPH[0].length,
    rows = GLYPH.length,
    mw = MARK_W / cols,
    mh = MARK_H / rows,
    sub = Math.max(2, Math.round(mw / step));
  GLYPH.forEach((row, r) =>
    [...row].forEach((ch, c) => {
      if (ch !== '#') return;
      for (let sy = 0; sy < sub; sy++)
        for (let sx = 0; sx < sub; sx++)
          pts.push([
            c * mw + ((sx + 0.5) * mw) / sub - LOGO_W / 2,
            LOGO_H / 2 - (r * mh + ((sy + 0.5) * mh) / sub),
            true,
          ]);
    }),
  );
  return pts;
}

export async function createLogo(scene) {
  const img = await loadImage(LOGO_SRC);
  const STEP = lite ? 5 : 4; // block size in logo pixels: bigger = fewer blocks
  const pts = sampleLogo(img, STEP);
  const S = (isMobile ? 8 : 9.6) / LOGO_W,
    CS = STEP * S * 0.9,
    N = pts.length;

  const group = new THREE.Group();
  group.position.set(0, 4, 0);
  scene.add(group);
  // standard (not physical) material: thousands of instances, so keep it cheap
  const mat = new THREE.MeshStandardMaterial({
    color: '#ffffff',
    metalness: 0,
    roughness: 0.62,
    // the brand orange stays the brand orange (tone mapping dulls it)
    toneMapped: false,
  });
  const cubes = new THREE.InstancedMesh(new THREE.BoxGeometry(CS, CS, CS), mat, N);
  cubes.castShadow = !lite;
  cubes.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  group.add(cubes);

  // per-block state: target, cloud position, spring offset/velocity, burst direction, phase, delay, scale
  const tgt = new Float32Array(N * 3),
    cld = new Float32Array(N * 3),
    off = new Float32Array(N * 3),
    vel = new Float32Array(N * 3),
    dir = new Float32Array(N * 3);
  const ph = new Float32Array(N),
    dl = new Float32Array(N),
    sc = new Float32Array(N);
  const colS = new THREE.Color('#efece6'),
    colB = new THREE.Color('#f1582d'),
    colG = new THREE.Color('#2b2a29'),
    colB2 = new THREE.Color('#ff7f52');
  const colInk = new THREE.Color('#3a3431'); // wordmark blocks on the day theme
  const isText = new Uint8Array(N);
  let minX = 1e9,
    maxX = -1e9;
  for (let i = 0; i < N; i++) {
    const [px, py, isBrand] = pts[i];
    const x = px * S,
      y = py * S,
      z = (Math.random() - 0.5) * CS * 0.7;
    tgt.set([x, y, z], i * 3);
    minX = Math.min(minX, x);
    maxX = Math.max(maxX, x);
    const u = Math.random() * Math.PI * 2,
      v = Math.acos(2 * Math.random() - 1),
      r = 7 + Math.random() * 13;
    cld.set([Math.sin(v) * Math.cos(u) * r * 1.3, Math.cos(v) * r * 0.7, Math.sin(v) * Math.sin(u) * r - 4], i * 3);
    const L = Math.hypot(x, y) + 0.001;
    dir.set(
      [(x / L) * (0.6 + Math.random()), (y / L) * (0.6 + Math.random()) + 0.3, (Math.random() - 0.2) * 1.4],
      i * 3,
    );
    ph[i] = Math.random() * 100;
    sc[i] = 0.78 + Math.random() * 0.34;
    const r2 = Math.random();
    const c = isBrand ? (r2 < 0.8 ? colB : colB2) : r2 < 0.06 ? colB : r2 < 0.12 ? colG : colS;
    isText[i] = c === colS ? 1 : 0;
    cubes.setColorAt(i, c);
  }
  // "STUDIO MESO" is cream on the night theme and charcoal on the day theme
  let inkLight = null;
  const tintText = (light) => {
    if (inkLight === light) return;
    inkLight = light;
    for (let i = 0; i < N; i++) if (isText[i]) cubes.setColorAt(i, light ? colInk : colS);
    cubes.instanceColor.needsUpdate = true;
  };
  for (let i = 0; i < N; i++) dl[i] = ((tgt[i * 3] - minX) / (maxX - minX)) * 0.55 + Math.random() * 0.25;
  cubes.instanceColor.needsUpdate = true;

  // warm glow behind the mark
  const gc = document.createElement('canvas');
  gc.width = gc.height = 512;
  {
    const g = gc.getContext('2d'),
      gr = g.createRadialGradient(256, 256, 0, 256, 256, 256);
    gr.addColorStop(0, 'rgba(255,190,160,.85)');
    gr.addColorStop(0.25, 'rgba(241,88,45,.45)');
    gr.addColorStop(0.6, 'rgba(120,40,20,.16)');
    gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr;
    g.fillRect(0, 0, 512, 512);
  }
  const glowMat = new THREE.MeshBasicMaterial({
    map: new THREE.CanvasTexture(gc),
    transparent: true,
    depthWrite: false,
    toneMapped: false,
  });
  const glow = new THREE.Mesh(new THREE.PlaneGeometry(34, 34), glowMat);
  glow.position.set(0, 0, -14);
  group.add(glow);

  // liquid glass orb (vertices displaced every frame)
  const orbGeo = new THREE.SphereGeometry(1.5, lite ? 36 : 56, lite ? 24 : 40);
  const orbBase = orbGeo.attributes.position.array.slice();
  const orbMat = new THREE.MeshPhysicalMaterial({
    color: '#ffffff',
    metalness: 0,
    roughness: 0.04,
    // transmission re-renders the scene behind the orb: only on capable devices
    transmission: lite ? 0 : 1,
    transparent: lite,
    opacity: lite ? 0.55 : 1,
    thickness: 2.2,
    ior: 1.42,
    clearcoat: 1,
    clearcoatRoughness: 0.05,
    attenuationColor: new THREE.Color('#ffe0d4'),
    attenuationDistance: 5,
    envMapIntensity: 1.4,
    specularIntensity: 1,
  });
  const orb = new THREE.Mesh(orbGeo, orbMat);
  group.add(orb);
  const orbPos = new THREE.Vector3(3, 0, 3.5),
    orbTarget = new THREE.Vector3();

  const dummy = new THREE.Object3D(),
    hitPt = new THREE.Vector3(),
    ray = new THREE.Raycaster();
  const plane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0); // cursor plane through the mark

  /**
   * A: assemble 0..1, burst: fly-away 0..1, intro: entrance 0..1
   * mouse: NDC vector, hasMouse, mvx: pointer speed (decays here)
   */
  function update({ t, dt, A, burst, intro, camera, mouse, hasMouse, light, pointer }) {
    tintText(light);
    group.visible = burst < 0.999;
    if (!group.visible) return;
    ray.setFromCamera(mouse, camera);
    const hit = ray.ray.intersectPlane(plane, hitPt);
    const mx = hit ? hitPt.x : 99,
      my = hit ? hitPt.y - 4 : 99,
      rr = hasMouse ? 1.5 : 0;
    const spin = t * 0.06,
      cs = Math.cos(spin),
      sn = Math.sin(spin),
      b = burst * burst;
    for (let i = 0; i < N; i++) {
      const k = i * 3;
      const ai = eio(cl((A * 1.5 - dl[i]) / 0.7));
      let cx = cld[k] * cs - cld[k + 2] * sn,
        cz = cld[k] * sn + cld[k + 2] * cs,
        cy = cld[k + 1] + Math.sin(t * 0.6 + ph[i]) * 0.4;
      cx *= lerp(2.2, 1, intro);
      cy *= lerp(2.2, 1, intro);
      cz = lerp(cz - 25, cz, intro);
      let hx = lerp(cx, tgt[k], ai),
        hy = lerp(cy, tgt[k + 1], ai),
        hz = lerp(cz, tgt[k + 2], ai);
      hx += dir[k] * b * 30;
      hy += dir[k + 1] * b * 30;
      hz += dir[k + 2] * b * 30;
      // spring back to rest, pushed away by the cursor
      const dx = hx + off[k] - mx,
        dy = hy + off[k + 1] - my,
        d2 = dx * dx + dy * dy;
      let fx = -off[k] * 40 - vel[k] * 7,
        fy = -off[k + 1] * 40 - vel[k + 1] * 7,
        fz = -off[k + 2] * 40 - vel[k + 2] * 7;
      if (d2 < rr * rr) {
        const d = Math.sqrt(d2) + 0.0001,
          f = (1 - d / rr) * (60 + pointer.speed * 1400);
        fx += (dx / d) * f;
        fy += (dy / d) * f;
        fz += f * 0.9;
      }
      vel[k] += fx * dt;
      vel[k + 1] += fy * dt;
      vel[k + 2] += fz * dt;
      off[k] += vel[k] * dt;
      off[k + 1] += vel[k + 1] * dt;
      off[k + 2] += vel[k + 2] * dt;
      dummy.position.set(hx + off[k], hy + off[k + 1], hz + off[k + 2]);
      const w = 1 - ai + b * 3,
        q = Math.hypot(off[k], off[k + 1]) * 0.6;
      dummy.rotation.set((ph[i] + t * 0.5) * w + off[k + 1] * 0.8 + q, (ph[i] * 1.3 + t * 0.4) * w + off[k] * 0.8, 0);
      dummy.scale.setScalar(sc[i] * intro * (1 - b) * lerp(0.6, 1, ai));
      dummy.updateMatrix();
      cubes.setMatrixAt(i, dummy.matrix);
    }
    cubes.instanceMatrix.needsUpdate = true;
    pointer.speed *= 0.9;

    glowMat.opacity = intro * (1 - burst) * (light ? 0.22 : 0.32 + 0.12 * Math.sin(t * 0.4));
    glow.position.x = lerp(glow.position.x, mouse.x * -3, 0.03);
    glow.position.y = lerp(glow.position.y, mouse.y * -2, 0.03);

    const ox = hasMouse ? hitPt.x : Math.sin(t * 0.35) * 4.5,
      oy = hasMouse ? hitPt.y - 4 : -3.4 + Math.cos(t * 0.5) * 0.5; // idle: drifts under the mark, never over it
    orbPos.lerp(orbTarget.set(ox, oy, 3.2), 0.06);
    orb.position.copy(orbPos);
    const os = (isMobile ? 0.36 : 0.62) * intro * (1 - sm(cl(burst * 2.2)));
    orb.scale.setScalar(Math.max(os, 0.0001));
    orb.visible = os > 0.01;
    if (orb.visible) {
      const p = orbGeo.attributes.position.array,
        amp = 0.12 + Math.min(pointer.speed * 3, 0.25);
      for (let j = 0; j < p.length; j += 3) {
        const x = orbBase[j],
          yy = orbBase[j + 1],
          z = orbBase[j + 2];
        const n =
          Math.sin(x * 1.8 + t * 1.3) * Math.sin(yy * 2.1 + t * 1.1) * Math.sin(z * 1.6 + t * 0.9) +
          0.5 * Math.sin(x * 3.1 - t * 1.7 + yy * 2.3);
        const f = 1 + n * amp;
        p[j] = x * f;
        p[j + 1] = yy * f;
        p[j + 2] = z * f;
      }
      orbGeo.attributes.position.needsUpdate = true;
      orbGeo.computeVertexNormals();
      orb.rotation.y = t * 0.2;
    }
  }
  return { group, update };
}
