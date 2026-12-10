/**
 * Workplace, 10 x 10 m. Bench desks with screens, a glass meeting room, a
 * lounge, and a feature wall that tiles the MESO maze mark in blocks.
 * Discipline: Offices.
 */
import { platform, chair, plant, GLYPH } from './parts.js';

export const office = {
  id: 'offices',
  size: 10,
  build(k) {
    const { add, box, M, THREE } = k;
    platform(k, 10, 0, 'carpet');

    // feature wall: the maze mark in blocks
    add(box(5.2, 3.2, 0.16), M.cream, 3.0, 1.72, 0.4, 1, { edges: true });
    GLYPH.forEach((row, r) =>
      [...row].forEach((ch, c) => {
        if (ch !== '#') return;
        add(box(0.26, 0.29, 0.08), M.orange, 1.65 + c * 0.3, 3.05 - r * 0.32, 0.52, 2 + (r + c) * 0.04);
      }),
    );

    // bench desks: two rows of three
    for (let row = 0; row < 2; row++) {
      for (let i = 0; i < 3; i++) {
        const x = 1.6 + i * 1.75,
          z = 3.6 + row * 1.9;
        add(box(1.6, 0.04, 0.8), M.white, x, 0.74, z, 3 + row * 0.3, { edges: true });
        add(box(0.05, 0.72, 0.7), M.met, x - 0.75, 0.38, z, 2.9 + row * 0.3);
        add(box(0.05, 0.72, 0.7), M.met, x + 0.75, 0.38, z, 2.9 + row * 0.3);
        add(box(0.55, 0.33, 0.03), M.screen, x, 1.02, z - 0.25, 3.5 + row * 0.3);
        add(box(0.04, 0.16, 0.04), M.dark, x, 0.83, z - 0.27, 3.45 + row * 0.3);
        chair(k, x, z + 0.65, 3.8 + row * 0.3, Math.PI, M.dark);
      }
    }

    // glass meeting room
    const mx = 8.0,
      mz = 2.6;
    [
      [mx, mz - 1.6, 3.2, 'x'],
      [mx, mz + 1.6, 3.2, 'x'],
      [mx - 1.6, mz, 3.2, 'z'],
    ].forEach(([x, z, l, ax], i) => {
      add(ax === 'x' ? box(l, 2.8, 0.03) : box(0.03, 2.8, l), M.glass, x, 1.54, z, 4.5 + i * 0.1);
      add(ax === 'x' ? box(l, 0.06, 0.06) : box(0.06, 0.06, l), M.dark, x, 2.95, z, 4.6 + i * 0.1);
    });
    add(box(0.15, 3.2, 3.4), M.wood, mx + 1.6, 1.72, mz, 4.3);
    add(box(1.8, 0.05, 0.9), M.wood, mx, 0.76, mz, 5);
    add(new THREE.CylinderGeometry(0.05, 0.05, 0.7, 10), M.met, mx, 0.4, mz, 4.9);
    [-0.6, 0, 0.6].forEach((dx, i) => {
      chair(k, mx + dx, mz - 0.75, 5.2 + i * 0.05, 0, M.seat);
      chair(k, mx + dx, mz + 0.75, 5.3 + i * 0.05, Math.PI, M.seat);
    });

    // lounge
    add(box(2.2, 0.42, 0.85), M.blush, 7.8, 0.35, 8.4, 6);
    add(box(2.2, 0.45, 0.22), M.blush, 7.8, 0.75, 8.8, 6.1);
    add(new THREE.CylinderGeometry(0.4, 0.4, 0.04, 32), M.wood, 7.8, 0.45, 7.4, 6.2);
    add(new THREE.CylinderGeometry(0.06, 0.1, 0.4, 12), M.dark, 7.8, 0.23, 7.4, 6.2);
    plant(k, 0.8, 8.8, 1.2, 6.5);
    plant(k, 5.6, 8.8, 1.0, 6.6);
    plant(k, 9.2, 5.4, 0.9, 6.7);
  },
};
