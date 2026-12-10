/** three.js renderer, lights and camera shared by the logo and the pavilion. */
import * as THREE from 'three';
import { RoomEnvironment } from '../../vendor/RoomEnvironment.js';
import { isMobile, lite, screenH } from '../core/util.js';

export function createStage(canvas) {
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: !lite,
    alpha: true,
    powerPreference: 'high-performance',
  });
  renderer.setClearColor(0x000000, 0);
  renderer.setPixelRatio(Math.min(devicePixelRatio, lite ? 1 : 1.25));
  renderer.setSize(innerWidth, screenH(), false);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  // shadows: soft PCF on capable devices, none on lite ones. The map is only
  // redrawn when something moved (main.js sets shadowMap.needsUpdate).
  renderer.shadowMap.enabled = !lite;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.shadowMap.autoUpdate = false;

  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;

  const camera = new THREE.PerspectiveCamera(isMobile ? 36 : 30, innerWidth / screenH(), 0.1, 400);

  const hemi = new THREE.HemisphereLight('#fff4ea', '#2a2320', 0.7);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight('#fff1e0', 2.4);
  sun.position.set(16, 26, 12);
  sun.castShadow = !lite;
  const sm = 1024;
  sun.shadow.mapSize.set(sm, sm);
  Object.assign(sun.shadow.camera, { left: -20, right: 20, top: 20, bottom: -20, near: 1, far: 80 });
  sun.shadow.bias = -0.0006;
  sun.shadow.radius = 4;
  scene.add(sun);
  const rim = new THREE.DirectionalLight('#ff8a5f', 1.1);
  rim.position.set(-14, 8, -16);
  scene.add(rim);

  function setTheme(light) {
    hemi.intensity = light ? 1.15 : 0.75;
    hemi.groundColor.set(light ? '#cdbfb2' : '#2a2320');
    rim.intensity = light ? 0.5 : 1.1;
    renderer.toneMappingExposure = light ? 1.02 : 1;
    scene.environmentIntensity = light ? 0.8 : 0.55;
  }

  let sw = innerWidth,
    sh = screenH();
  addEventListener('resize', () => {
    const w = innerWidth,
      h = screenH();
    if (w === sw && h === sh) return; // the address bar moved: nothing to redo
    sw = w;
    sh = h;
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h, false);
  });

  return { renderer, scene, camera, sun, setTheme };
}
