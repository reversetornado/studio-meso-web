/**
 * The built world: models on a shared ground, each assembling from blocks.
 * The pavilion is built in the story (scene/story.js). Six discipline models
 * are registered; createWorld builds only the ones listed in `use`.
 */
import * as THREE from 'three';
import { sm, cl } from '../core/util.js';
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

  /**
   * T: timeline from story.js. T.models[id] = { p, out } per model.
   */
  function update(T, { light, sun }) {
    group.visible = T.tr > 0;
    if (!group.visible) return;
    const g = sm(cl(T.tr * 1.3));
    for (const [id, m] of Object.entries(models)) {
      const s = T.models[id] || { p: 0, out: 0 };
      m.update(s.p, s.out, s.fade ?? g);
    }
    grid.material.opacity = 0.3 * g * (1 - T.Lt * 0.8);
    M.glow.emissiveIntensity = 0.5 + T.Lt * 2.6;
    M.fabric.emissiveIntensity = 0.18 + T.Lt * 1.1;
    M.screen.emissiveIntensity = 0.35 + T.Lt * 0.8;
    warm1.intensity = T.Lt * 50;
    warm2.intensity = T.Lt * 40;
    contact.material.opacity = g;
    sun.intensity = (light ? 2.6 : 2.3) - T.Lt * 0.6;
  }
  /** Compile all materials (incl. shadow depth) once, with every model shown. */
  function warm(renderer, camera) {
    const was = group.visible;
    group.visible = true;
    const roots = Object.values(models).map((m) => [m.root, m.root.visible]);
    roots.forEach(([r]) => (r.visible = true));
    try {
      renderer.compile(scene, camera);
      renderer.shadowMap.needsUpdate = true;
      renderer.render(scene, camera);
      renderer.clear();
    } catch (e) {
      console.warn('warm-up skipped', e);
    }
    roots.forEach(([r, v]) => (r.visible = v));
    group.visible = was;
  }
  return { group, update, warm };
}
