/**
 * The built world: models on a shared ground, each assembling from blocks.
 * The pavilion is built in the story (scene/story.js). Six discipline models
 * are registered; createWorld builds only the ones listed in `use`.
 */
import * as THREE from 'three';
import { sm, cl, eio, isMobile } from '../core/util.js';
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
  const blockMat = new THREE.MeshStandardMaterial({
    color: '#f1582d',
    roughness: 0.5,
    emissive: new THREE.Color('#f1582d'),
    emissiveIntensity: 0.12,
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
  // piece i lands on block (i mod n); a block grows from the first piece that lands on it
  const src = spots.map((_, j) => (nP ? j % nP : 0));
  const dummy = new THREE.Object3D();
  const markTarget = (i, v) => v.copy(spots[i % spots.length]).applyMatrix4(mark.matrixWorld);
  let lastMorph = -1;
  function placeMark(morph, camera) {
    mark.visible = morph > 0;
    if (!mark.visible) return;
    mark.position.set(0, MARK_Y, 0);
    if (camera) mark.quaternion.copy(camera.quaternion);
    mark.updateMatrixWorld();
  }
  /** grow each block from its piece's progress (runs after the pieces moved) */
  function updateMark(morph) {
    if (!mark.visible || morph === lastMorph) return;
    lastMorph = morph;
    for (let j = 0; j < spots.length; j++) {
      const q = ex ? ex.mq(src[j]) : morph;
      // late blocks (no piece of their own) trail the overall morph a little
      const s = eio(cl(((j < nP ? q : morph * 0.94) - 0.55) / 0.45));
      dummy.position.copy(spots[j]);
      dummy.position.z = (1 - s) * 1.2;
      dummy.rotation.set((1 - s) * 1.4, (1 - s) * -1.1, 0);
      dummy.scale.setScalar(Math.max(s, 0.0001));
      dummy.updateMatrix();
      blocks.setMatrixAt(j, dummy.matrix);
    }
    blocks.instanceMatrix.needsUpdate = true;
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
      m.update(s.p, s.out, s.fade ?? g, id === 'exhibitions' ? morph : 0, markTarget);
    }
    updateMark(morph);
    grid.material.opacity = 0.3 * g * (1 - T.Lt * 0.8) * (1 - morph);
    blockMat.emissiveIntensity = 0.12 + T.Lt * 0.35;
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
