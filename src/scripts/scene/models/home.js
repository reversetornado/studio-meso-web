/**
 * Residence, 9 x 9 m. Living room with an L-sofa and wood TV wall, dining
 * for six under pendants, kitchen island, bookshelf and plants.
 * Discipline: Residential.
 */
import { platform, chair, plant, pendant } from './parts.js';

export const home = {
  id: 'residential',
  size: 9,
  build(k) {
    const { add, box, M, THREE } = k;
    platform(k, 9, 0, 'sand');

    // walls
    add(box(8.6, 3.0, 0.16), M.cream, 4.5, 1.62, 0.35, 1, { edges: true });
    add(box(0.16, 3.0, 8.4), M.cream, 0.35, 1.62, 4.6, 1.2, { edges: true });
    // wood TV wall with media unit
    for (let i = 0; i < 9; i++) add(box(0.2, 2.6, 0.06), M.wood, 0.9 + i * 0.26, 1.45, 0.47, 2 + i * 0.03);
    add(box(2.4, 0.4, 0.45), M.dark, 2.0, 0.34, 0.7, 2.5);
    add(box(1.5, 0.85, 0.04), M.screen, 2.0, 1.5, 0.52, 2.7);

    // rug, L-sofa, armchair, coffee table
    add(box(3.2, 0.02, 2.4), M.blush, 2.2, 0.15, 3.0, 3);
    add(box(2.6, 0.42, 0.9), M.white, 2.0, 0.37, 4.3, 3.3);
    add(box(2.6, 0.45, 0.22), M.white, 2.0, 0.8, 4.7, 3.4);
    add(box(0.9, 0.42, 1.4), M.white, 0.85, 0.37, 3.3, 3.35);
    [
      [1.2, 4.2],
      [2.2, 4.2],
      [0.9, 3.1],
    ].forEach(([x, z], i) =>
      add(box(0.4, 0.3, 0.12), [M.orange, M.sage, M.sand][i], x, 0.72, z, 3.6 + i * 0.05, { rx: -0.2 }),
    );
    add(new THREE.CylinderGeometry(0.5, 0.5, 0.05, 32), M.wood, 2.3, 0.42, 2.9, 3.8);
    add(new THREE.CylinderGeometry(0.42, 0.42, 0.36, 32), M.cream, 2.3, 0.21, 2.9, 3.7);
    add(box(0.8, 0.4, 0.8), M.sand, 3.7, 0.36, 2.5, 3.5);
    add(box(0.8, 0.45, 0.16), M.sand, 3.95, 0.75, 2.5, 3.55, { ry: Math.PI / 2 });

    // bookshelf
    add(box(0.35, 2.4, 1.6), M.cream, 0.55, 1.33, 7.4, 2.2, { edges: true });
    for (let r = 0; r < 4; r++)
      for (let j = 0; j < 5; j++) {
        add(
          box(0.24, 0.3, 0.07 + (j % 2) * 0.03),
          [M.orange, M.dark, M.sand, M.sage, M.white][(r + j) % 5],
          0.6,
          0.55 + r * 0.55,
          6.85 + j * 0.24,
          4 + r * 0.05,
        );
      }

    // dining for six
    add(box(1.9, 0.05, 0.95), M.wood, 5.6, 0.76, 6.6, 4.5, { edges: true });
    add(box(0.1, 0.7, 0.7), M.dark, 4.85, 0.39, 6.6, 4.4);
    add(box(0.1, 0.7, 0.7), M.dark, 6.35, 0.39, 6.6, 4.4);
    [-0.6, 0, 0.6].forEach((dx, i) => {
      chair(k, 5.6 + dx, 6.0, 4.8 + i * 0.05, 0, M.sand);
      chair(k, 5.6 + dx, 7.2, 4.9 + i * 0.05, Math.PI, M.sand);
    });
    [5.1, 5.6, 6.1].forEach((x, i) => pendant(k, x, 6.6, 1.9, 6 + i * 0.05));

    // kitchen island with stools
    add(box(2.2, 0.92, 0.9), M.cream, 6.6, 0.58, 2.6, 5, { edges: true });
    add(box(2.3, 0.05, 1.0), M.white, 6.6, 1.06, 2.6, 5.3);
    [6.0, 6.6, 7.2].forEach((x, i) => {
      add(new THREE.CylinderGeometry(0.17, 0.15, 0.06, 20), M.orange, x, 0.75, 3.35, 5.5 + i * 0.05);
      add(new THREE.CylinderGeometry(0.02, 0.02, 0.62, 8), M.met, x, 0.42, 3.35, 5.45 + i * 0.05);
    });
    plant(k, 8.3, 8.3, 1.3, 6.5);
    plant(k, 4.0, 0.9, 0.9, 6.6);
  },
};
