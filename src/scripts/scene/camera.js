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
  // slide the model aside: right of the journey column while it builds,
  // left of the outcomes at the close
  const shift = isMobile ? 0 : -2.5 * (1 - close) + 8 * close;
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
