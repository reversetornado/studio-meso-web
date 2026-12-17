/**
 * The built world: models on a shared ground, each assembling from blocks.
 * The pavilion is built in the story (scene/story.js). Six discipline models
 * are registered; createWorld builds only the ones listed in `use`.
 */
import * as THREE from 'three';
import { sm, cl, eio, isMobile } from '../core/util.js';
import { state } from '../core/state.js';
import { GLYPH, GLYPH_ASPECT } from './models/parts.js';
import { createMaterials, createModel } from './kit.js';
import { pavilion } from './models/pavilion.js';
import { museum } from './models/museum.js';
import { retail } from './models/retail.js';
import { office } from './models/office.js';
import { home } from './models/home.js';
import { brand } from './models/brand.js';

/** Registry: id -> model definition. Ids match `model` in content/site.json services. */
export const MODELS = {
  exhibitions: pavilion,
  museums: museum,
  retail,
  offices: office,
  residential: home,
  branding: brand,
};

export function createWorld(scene, { clack, use = ['exhibitions'] }) {
  const group = new THREE.Group();
  group.visible = false;
  scene.add(group);
  const M = createMaterials();
  const onLand = (lv) => clack(1 + lv * 0.5);

  // Only the models the page shows are built (today: the pavilion in the
  // story). The other disciplines stay registered for later use.
  const models = {};
  for (const id of use) {
    const def = MODELS[id];
    const m = createModel(group, M, { size: def.size, scale: (def.scale ?? 1.65) * (9 / def.size), onLand });
    def.build(m.k);
    models[id] = m;
  }

  // shared ground: soft shadow catcher, contact pool, drafting grid, warm lights
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(260, 260), new THREE.ShadowMaterial({ opacity: 0.32 }));
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  group.add(ground);
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g2 = c.getContext('2d'),
    gr = g2.createRadialGradient(128, 128, 10, 128, 128, 128);
  gr.addColorStop(0, 'rgba(0,0,0,.35)');
  gr.addColorStop(1, 'rgba(0,0,0,0)');
  g2.fillStyle = gr;
  g2.fillRect(0, 0, 256, 256);
  const contact = new THREE.Mesh(
    new THREE.PlaneGeometry(34, 34),
    new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false }),
  );
  contact.rotation.x = -Math.PI / 2;
  contact.position.y = 0.01;
  group.add(contact);
  const grid = new THREE.GridHelper(60, 60, '#8a7d74', '#8a7d74');
  grid.material.transparent = true;
  grid.material.opacity = 0;
  grid.position.y = 0.005;
  group.add(grid);
  const warm1 = new THREE.PointLight('#ffcf94', 0, 14, 2);
  warm1.position.set(-1, 4, 1);
  const warm2 = new THREE.PointLight('#ffd7a8', 0, 14, 2);
  warm2.position.set(5, 4.5, -1);
  group.add(warm1, warm2);

  // The finale: the pavilion's pieces fly up and become the MESO mark. The
  // mark is a camera-facing grid of the logo's modules, each split 2 x 2 into
  // small blocks; every block grows in as the piece assigned to it arrives.
  const mark = new THREE.Group();
  mark.visible = false;
  group.add(mark);
  const CELL = isMobile ? 1.05 : 1.2,
    SUB = 2,
    cols = GLYPH[0].length,
    rows = GLYPH.length,
    ch = CELL * GLYPH_ASPECT;
  const spots = [];
  GLYPH.forEach((row, r) =>
    [...row].forEach((c, k) => {
      if (c !== '#') return;
      for (let sy = 0; sy < SUB; sy++)
        for (let sx = 0; sx < SUB; sx++)
          spots.push(
            new THREE.Vector3((k - cols / 2 + (sx + 0.5) / SUB) * CELL, (rows / 2 - r - (sy + 0.5) / SUB) * ch, 0),
          );
    }),
  );
  // matte brand orange, kept out of tone mapping so it reads as the logo's
  // own #f1582d instead of a washed-out, glossy version of it
  const blockMat = new THREE.MeshLambertMaterial({
    color: '#8a2e12',
    emissive: new THREE.Color('#f1582d'),
    emissiveIntensity: 0.72,
    toneMapped: false,
  });
  const blocks = new THREE.InstancedMesh(
    new THREE.BoxGeometry((CELL / SUB) * 0.9, (ch / SUB) * 0.9, (CELL / SUB) * 0.9),
    blockMat,
    spots.length,
  );
  blocks.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  blocks.frustumCulled = false;
  mark.add(blocks);
  const MARK_Y = isMobile ? 2.2 : 1.2;
  const ex = models.exhibitions;
  const nP = ex ? ex.count() : 0;
  // Every piece turns into cubes: block j is born inside piece src[j], at
  // born[j] (world), then flies up into its spot. Low pieces fill the low
  // rows, so the mark rebuilds bottom-up like the pavilion did.
  let src = null,
    born = null;
  const jit = spots.map(() => [Math.random(), Math.random(), Math.random()]);
  function bind() {
    const v = new THREE.Vector3();
    const order = [...Array(nP).keys()]
      .map((i) => [i, ex.wpos(i, v).y + v.x * 0.02])
      .sort((a, b) => a[1] - b[1])
      .map((x) => x[0]);
    const sOrder = spots.map((_, j) => j).sort((a, b) => spots[a].y - spots[b].y || spots[a].x - spots[b].x);
    src = new Array(spots.length);
    born = spots.map(() => new THREE.Vector3());
    sOrder.forEach((j, k) => {
      src[j] = order[Math.floor((k * nP) / spots.length) % nP];
      ex.wpos(src[j], born[j]);
      born[j].x += (jit[j][0] - 0.5) * 0.9;
      born[j].y += (jit[j][1] - 0.5) * 0.6;
      born[j].z += (jit[j][2] - 0.5) * 0.9;
    });
  }
  const dummy = new THREE.Object3D(),
    lv = new THREE.Vector3();
  let lastMorph = -1;
  // keep the mark in the free space between the closing copy (left) and the
  // outcome list (right), measured from the real layout so no screen size or
  // orientation can make them collide
  let box = null;
  addEventListener('resize', () => (box = null));
  const measure = () => {
    const a = document.querySelector('.close-l')?.getBoundingClientRect();
    if (!a?.width) return null;
    return { l: a.right, r: innerWidth - 40, W: innerWidth };
  };
  const MARK_W = cols * CELL,
    _p0 = new THREE.Vector3(),
    _p1 = new THREE.Vector3(),
    _rt = new THREE.Vector3();
  function placeMark(morph, camera) {
    mark.visible = morph > 0;
    if (!mark.visible) return;
    mark.position.set(0, MARK_Y, 0);
    if (camera) {
      mark.quaternion.copy(camera.quaternion);
      let s = isMobile ? 1 : Math.min(1, camera.aspect / 1.75);
      if (!isMobile && (box ||= measure())) {
        _rt.set(1, 0, 0).applyQuaternion(camera.quaternion);
        _p0.copy(mark.position).project(camera);
        _p1.copy(mark.position).add(_rt).project(camera);
        const ppu = (_p1.x - _p0.x) * 0.5 * box.W,
          sx = (_p0.x + 1) * 0.5 * box.W;
        if (ppu > 0) {
          const gap = Math.max(120, box.r - box.l - 56);
          s = Math.min(1.05, gap / (MARK_W * ppu));
          mark.position.addScaledVector(_rt, ((box.l + box.r) / 2 - sx) / ppu);
        }
      }
      mark.scale.setScalar(s);
    }
    mark.updateMatrixWorld();
  }
  /** cubes: burst out of their piece, then arc up into the mark */
  function updateMark(morph) {
    if (!mark.visible || !ex || (morph >= 1 && lastMorph >= 1)) return;
    if (!src) bind();
    lastMorph = morph;
    for (let j = 0; j < spots.length; j++) {
      const q = cl(ex.mq(src[j]) * 1.1 - jit[j][0] * 0.1);
      const grow = sm(cl(q / 0.28)),
        fly = eio(cl((q - 0.22) / 0.78));
      lv.copy(born[j]);
      mark.worldToLocal(lv);
      dummy.position.lerpVectors(lv, spots[j], fly);
      dummy.position.z += Math.sin(fly * Math.PI) * (2 + jit[j][1] * 2);
      dummy.position.y += Math.sin(fly * Math.PI) * jit[j][2] * 1.5;
      const r = 1 - fly;
      dummy.rotation.set(r * (2 + jit[j][0] * 3), r * (1.5 + jit[j][2] * 3), r * jit[j][1] * 2);
      dummy.scale.setScalar(Math.max(grow * (1 + r * 0.25), 0.0001));
      dummy.updateMatrix();
      blocks.setMatrixAt(j, dummy.matrix);
    }
    blocks.instanceMatrix.needsUpdate = true;
  }

  /**
   * The outcome words pop out of the finished pavilion: five points on its
   * built shape (measured once, when it is complete), projected to screen
   * pixels every frame and shared through state.kw for story.js.
   */
  let kwBox = null;
  const _kv = new THREE.Vector3();
  function kwAnchors(T, camera) {
    if (!ex || !camera) return;
    if (!kwBox && T.a >= 0.999 && !T.morph) {
      kwBox = new THREE.Box3().setFromObject(ex.root);
      if (kwBox.isEmpty()) kwBox = null;
    }
    if (!kwBox || T.close <= 0) {
      state.kw = null;
      return;
    }
    const { min: a, max: b } = kwBox,
      cx = (a.x + b.x) / 2,
      cz = (a.z + b.z) / 2,
      my = a.y + (b.y - a.y) * 0.55;
    const pts = [
      [a.x, a.y + (b.y - a.y) * 0.8, b.z], // front left, high
      [cx, a.y + (b.y - a.y) * 0.25, b.z], // front, low
      [a.x, b.y, a.z], // roof, back left
      [b.x, my, cz], // right side
      [b.x, b.y, a.z], // roof, back right
    ];
    const W = innerWidth,
      H = innerHeight;
    state.kw = pts.map(([x, y, z]) => {
      _kv.set(x, y, z).project(camera);
      return { x: (_kv.x + 1) * 0.5 * W, y: (1 - _kv.y) * 0.5 * H };
    });
  }

  /**
   * T: timeline from story.js. T.models[id] = { p, out } per model.
   */
  function update(T, { light, sun, camera }) {
    group.visible = T.tr > 0;
    if (!group.visible) return;
    const g = sm(cl(T.tr * 1.3));
    const morph = T.morph || 0;
    placeMark(morph, camera);
    for (const [id, m] of Object.entries(models)) {
      const s = T.models[id] || { p: 0, out: 0 };
      m.update(s.p, s.out, s.fade ?? g, id === 'exhibitions' ? morph : 0);
    }
    updateMark(morph);
    kwAnchors(T, camera);
    grid.material.opacity = 0.3 * g * (1 - T.Lt * 0.8) * (1 - morph);
    M.glow.emissiveIntensity = 0.5 + T.Lt * 2.6;
    M.fabric.emissiveIntensity = 0.18 + T.Lt * 1.1;
    M.screen.emissiveIntensity = 0.35 + T.Lt * 0.8;
    warm1.intensity = T.Lt * 50;
    warm2.intensity = T.Lt * 40;
    // the mark floats free of the floor: ground shadow and contact pool fade out
    contact.material.opacity = g * (1 - morph);
    ground.material.opacity = 0.32 * (1 - morph);
    ground.visible = contact.visible = morph < 0.99;
    sun.intensity = (light ? 2.6 : 2.3) - T.Lt * 0.6;
  }
  /** Compile all materials (incl. shadow depth) once, with every model shown. */
  function warm(renderer, camera) {
    const was = group.visible;
    group.visible = true;
    const roots = Object.values(models).map((m) => [m.root, m.root.visible]);
    roots.forEach(([r]) => (r.visible = true));
    mark.visible = true;
    try {
      renderer.compile(scene, camera);
      renderer.shadowMap.needsUpdate = true;
      renderer.render(scene, camera);
      renderer.clear();
    } catch (e) {
      console.warn('warm-up skipped', e);
    }
    roots.forEach(([r, v]) => (r.visible = v));
    mark.visible = false;
    group.visible = was;
  }
  return { group, update, warm };
}
