/** Camera path: front-on for the logo, then an orbit around the pavilion. */
import * as THREE from 'three';
import { lerp, cl, isMobile } from '../core/util.js';

const R = isMobile ? 84 : 58; // orbit radius
const heroPos = new THREE.Vector3(),
  heroTgt = new THREE.Vector3();
const orbit = new THREE.Vector3(),
  orbitTgt = new THREE.Vector3(0, 2.4, 0);
const pos = new THREE.Vector3(),
  tgt = new THREE.Vector3();

export function updateCamera(camera, { t, A, a, Lt, close, bp, e }, mouse) {
  heroPos.set(Math.sin(t * 0.15) * 0.4, 3.35, (isMobile ? 40 : 23) - A * 1.5);
  heroTgt.set(0, 3.35, 0);

  const az = -2.65 + a * 1.8 + Lt * 0.2 + close * 0.2 + bp * 0.15 + t * 0.004;
  const el = lerp(0.7, 0.46, a),
    r = R - Lt * 5;
  orbitTgt.y = 2.4 - Lt * 1.2 - close * (isMobile ? 3.5 : 2.6);
  const shift = close * (isMobile ? 0 : 8); // slide the model aside for the closing copy
  orbitTgt.x = Math.cos(az) * shift;
  orbitTgt.z = -Math.sin(az) * shift;
  orbit.set(
    orbitTgt.x + r * Math.cos(el) * Math.sin(az),
    orbitTgt.y + r * Math.sin(el),
    orbitTgt.z + r * Math.cos(el) * Math.cos(az),
  );

  pos.lerpVectors(heroPos, orbit, e);
  tgt.lerpVectors(heroTgt, orbitTgt, e);
  pos.x += mouse.x * 0.6 * (1 - e * 0.5);
  pos.y += mouse.y * 0.4;
  camera.position.lerp(pos, 0.12);
  camera.lookAt(tgt);
}

/**
 * Work section: orbit the discipline model that is being built next to the
 * project photos. `u` (0..1) runs across that discipline's projects, so every
 * model turns from the same three-quarter view to the same end view.
 */
const wPos = new THREE.Vector3(),
  wTgt = new THREE.Vector3(0, 1.6, 0);
export function updateWorkCamera(camera, { u, t }, mouse, snap) {
  const az = -0.95 + u * 1.25 + t * 0.002,
    el = 0.62 - u * 0.12,
    r = isMobile ? 115 : 100;
  wPos.set(r * Math.cos(el) * Math.sin(az), wTgt.y + r * Math.sin(el), r * Math.cos(el) * Math.cos(az));
  wPos.x += mouse.x * 0.8;
  wPos.y += mouse.y * 0.5;
  if (snap) camera.position.copy(wPos);
  else camera.position.lerp(wPos, 0.1);
  camera.lookAt(wTgt);
}
