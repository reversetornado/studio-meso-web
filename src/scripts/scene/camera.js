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

/*
 * Where the model should sit on screen, measured from the real layout: the
 * middle of the free space right of the story card (and left of the journey
 * rail while it shows). Measured once and again on resize, so adding,
 * removing or resizing the cards re-centres the model by itself.
 */
let gap = null;
addEventListener('resize', () => (gap = null));
function measureGap() {
  const W = innerWidth;
  const r = (sel) => document.querySelector(sel)?.getBoundingClientRect();
  const pcol = r('#pcol'),
    rail = r('#steps'),
    closeL = r('.close-l');
  const build = { l: pcol?.width ? pcol.right : W * 0.3, r: rail?.width ? rail.left : W - 40 };
  const close = { l: closeL?.width ? closeL.right : W * 0.3, r: W - 40 };
  return { W, build, close };
}

export function updateCamera(camera, { t, A, a, Lt, close, bp, e }, mouse) {
  heroPos.set(Math.sin(t * 0.15) * 0.4, 3.35, (isMobile ? 40 : 23) - A * 1.5);
  heroTgt.set(0, 3.35, 0);

  // the orbit swings round while the pavilion builds and settles facing its
  // open front (bar, lounge and planters), and stays there for the close
  const az = -2.65 + a * 0.85 + Lt * 0.04 + (1 - close) * Math.sin(t * 0.25) * 0.03;
  const el = lerp(0.7, 0.46, a),
    r = R - Lt * 5 - (isMobile ? 0 : close * 3);
  orbitTgt.y = 2.4 - Lt * 1.2 - close * (isMobile ? 3.5 : 1.1);

  // slide the model into the free space beside the cards (desktop)
  let shift = 0;
  if (!isMobile) {
    gap ||= measureGap();
    const l = lerp(gap.build.l, gap.close.l, close),
      rr = lerp(gap.build.r, gap.close.r, close);
    const dx = (l + rr) / 2 - gap.W / 2; // px right of the screen centre
    const perPx = (2 * r * Math.tan((camera.fov * Math.PI) / 360)) / innerHeight;
    shift = -dx * perPx;
  }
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
