/**
 * Museum gallery, 10 x 10 m. Narrative wall with timeline panels, a curved
 * story wall, vitrines on plinths, a kiosk, and a central "tree of
 * progression" built from pixel leaves (after the PNB Dharohar museum).
 * Discipline: Museums & experiential spaces.
 */
import { platform } from './parts.js';

export const museum = {
  id: 'museums',
  size: 10,
  build(k) {
    const { add, addWall, box, arc, M, THREE } = k;
    platform(k, 10, 0, 'dark');

    // L-shaped gallery walls
    add(box(9.4, 3.4, 0.18), M.cream, 5, 1.82, 0.4, 1, { edges: true });
    add(box(0.18, 3.4, 7), M.cream, 0.4, 1.82, 3.9, 1.2, { edges: true });
    // timeline band and graphic panels on the long wall
    add(box(8.6, 0.06, 0.04), M.orange, 5, 2.75, 0.52, 2);
    [1.6, 3.9, 6.2, 8.4].forEach((x, i) => {
      add(box(1.8, 1.5, 0.05), M.dark, x, 1.75, 0.53, 2.2 + i * 0.1);
      add(box(0.5, 0.5, 0.06), i % 2 ? M.orange : M.white, x - 0.5, 2.05, 0.56, 2.5 + i * 0.1);
      add(box(1.1, 0.06, 0.06), M.white, x + 0.2, 1.4, 0.56, 2.55 + i * 0.1);
      add(box(0.8, 0.06, 0.06), M.white, x + 0.05, 1.25, 0.56, 2.6 + i * 0.1);
      add(new THREE.ConeGeometry(0.1, 0.18, 12), M.glow, x, 3.35, 0.75, 6 + i * 0.05, { rx: Math.PI });
    });
    // side wall: three framed artefacts
    [2, 3.9, 5.8].forEach((z, i) => {
      add(box(0.06, 1.2, 1.2), M.wood, 0.53, 1.8, z, 2.3 + i * 0.1);
      add(box(0.07, 0.8, 0.8), i === 1 ? M.orange : M.sand, 0.55, 1.8, z, 2.6 + i * 0.1);
    });

    // curved story wall with a wood plinth band
    const curve = arc(6.2, 7.6, 2.3, Math.PI * 1.05, Math.PI * 1.75, 14);
    addWall(curve, { t: 0.16, h: () => 2.6 }, M.cream, 1.5);
    addWall(curve, { t: 0.04, off: 0.1, h: () => 0.35 }, M.wood, 2);
    addWall(curve, { t: 0.03, off: 0.11, h: (s) => (s > 0.15 && s < 0.85 ? 1.9 : 0.36), b: () => 1.1 }, M.dark, 2.4);

    // tree of progression: trunk, branches and pixel leaves
    const tx = 5.4,
      tz = 4.6;
    add(new THREE.CylinderGeometry(0.5, 0.6, 0.3, 32), M.wood, tx, 0.28, tz, 3);
    add(new THREE.CylinderGeometry(0.11, 0.2, 3.1, 12), M.brown, tx, 1.95, tz, 3.4);
    const br = [
      [0.9, 1.9, 0.7],
      [-0.8, 2.3, 0.4],
      [0.3, 2.7, -0.8],
      [-0.4, 3.0, 0.9],
      [0.8, 3.1, -0.3],
    ];
    br.forEach(([dx, y, dz], i) => {
      const len = Math.hypot(dx, dz);
      add(new THREE.CylinderGeometry(0.03, 0.06, len * 1.2, 8), M.brown, tx + dx / 2, y, tz + dz / 2, 3.8 + i * 0.1, {
        rz: Math.atan2(dx, 1) * -0.9,
        rx: Math.atan2(dz, 1) * 0.9,
      });
    });
    let seed = 7;
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < 70; i++) {
      const a = rnd() * Math.PI * 2,
        r = 0.3 + rnd() * 1.4,
        y = 2.2 + rnd() * 1.4;
      const s = 0.12 + rnd() * 0.1;
      add(
        box(s, s, s),
        rnd() < 0.55 ? M.orange : rnd() < 0.5 ? M.cream : M.white,
        tx + Math.cos(a) * r,
        y,
        tz + Math.sin(a) * r,
        4.5 + rnd() * 2,
        {
          ry: rnd() * 3,
        },
      );
    }

    // vitrines on plinths
    [
      [2.2, 3.4],
      [2.2, 6.2],
      [8.4, 3.2],
      [8.4, 5.2],
    ].forEach(([x, z], i) => {
      add(box(0.62, 1.0, 0.62), M.white, x, 0.62, z, 5 + i * 0.1, { edges: true });
      const art = [
        new THREE.TorusKnotGeometry(0.1, 0.035, 60, 8),
        new THREE.SphereGeometry(0.14, 20, 14),
        new THREE.LatheGeometry(
          [
            [0, 0],
            [0.12, 0.02],
            [0.08, 0.2],
            [0.1, 0.3],
            [0.05, 0.34],
          ].map(([a, b]) => new THREE.Vector2(a, b)),
          20,
        ),
        new THREE.OctahedronGeometry(0.15),
      ][i];
      add(art, i % 2 ? M.orange : M.sand, x, i === 2 ? 1.14 : 1.3, z, 5.4 + i * 0.1);
      add(box(0.58, 0.6, 0.58), M.glass, x, 1.43, z, 6.4 + i * 0.05);
    });
    // interactive kiosk and benches
    add(box(0.55, 1.3, 0.12), M.dark, 7.6, 0.8, 1.4, 5.5);
    add(box(0.46, 0.6, 0.02), M.screen, 7.6, 1.05, 1.47, 5.7);
    add(box(1.6, 0.42, 0.5), M.wood, 5.2, 0.35, 7.6, 6, { ry: 0.2 });
  },
};
