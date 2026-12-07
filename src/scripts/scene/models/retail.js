/**
 * Retail store, 9 x 9 m. Branded fascia, wall shelving, arched display
 * niches, nesting tables, a clothing rail, cash counter and pendants.
 * Discipline: Stores & restaurants.
 */
import { platform, shelving, pendant, plant } from './parts.js';

export const retail = {
  id: 'retail',
  size: 9,
  build(k) {
    const { add, addWall, box, M, THREE } = k;
    platform(k, 9, 0, 'sand');

    // back wall with shelving and a blank fascia for the client's brand
    add(box(8.6, 3.2, 0.16), M.cream, 4.5, 1.72, 0.35, 1, { edges: true });
    shelving(k, 0.8, 0.7, 3.4, 4, 1.6);
    shelving(k, 4.8, 0.7, 3.4, 4, 1.8);
    add(box(4.2, 0.55, 0.12), M.orange, 4.5, 3.0, 0.5, 2.6);
    add(box(1.4, 0.16, 0.13), M.white, 4.5, 3.0, 0.57, 2.8);

    // side wall with arched niches
    const side = [
      [0.35, 1.2],
      [0.35, 8.2],
    ];
    addWall(
      side,
      {
        t: 0.2,
        h: () => 3.2,
        b: (s) => {
          const u = ((s * 3) % 1) - 0.5;
          return Math.abs(u) < 0.32 ? 1.9 * Math.sqrt(1 - (u / 0.32) ** 2) : 0;
        },
      },
      M.cream,
      1.2,
    );
    [2.4, 4.7, 7.0].forEach((z, i) => {
      add(box(0.5, 0.05, 1.2), M.wood, 0.62, 0.7, z, 2 + i * 0.1);
      add(
        new THREE.CylinderGeometry(0.12, 0.12, 0.3, 20),
        [M.orange, M.white, M.sage][i],
        0.62,
        0.88,
        z - 0.3,
        2.3 + i * 0.1,
      );
      add(box(0.2, 0.36, 0.2), [M.dark, M.blush, M.orange][i], 0.62, 0.91, z + 0.25, 2.35 + i * 0.1);
    });

    // nesting display tables with product
    [
      [4.3, 4.2, 1.8, 0.85],
      [5.0, 4.9, 1.3, 0.62],
    ].forEach(([x, z, w, h], i) => {
      add(box(w, 0.06, w * 0.6), M.wood, x, h, z, 3 + i * 0.2, { edges: true });
      add(box(w * 0.9, h - 0.05, w * 0.5), M.white, x, h / 2, z, 2.9 + i * 0.2);
      for (let j = 0; j < 3; j++)
        add(
          box(0.22, 0.12 + j * 0.05, 0.18),
          [M.orange, M.dark, M.sand][j],
          x - w / 3 + j * (w / 3),
          h + 0.1 + j * 0.025,
          z,
          3.4 + i * 0.2 + j * 0.05,
        );
    });

    // clothing rail with garments
    add(new THREE.CylinderGeometry(0.02, 0.02, 1.6, 8), M.met, 7.4, 1.6, 4.6, 3.5, { rx: Math.PI / 2 });
    [
      [7.4, 3.8],
      [7.4, 5.4],
    ].forEach(([x, z]) => add(new THREE.CylinderGeometry(0.02, 0.02, 1.6, 8), M.met, x, 0.8, z, 3.4));
    for (let i = 0; i < 7; i++)
      add(
        box(0.5, 0.75, 0.05),
        [M.blush, M.white, M.orange, M.sage, M.dark][i % 5],
        7.4,
        1.2,
        3.95 + i * 0.21,
        4 + i * 0.05,
        { ry: Math.PI / 2 },
      );

    // cash counter
    add(box(1.9, 1.0, 0.6), M.cream, 6.9, 0.6, 7.6, 4.2, { edges: true });
    add(box(2.0, 0.05, 0.7), M.wood, 6.9, 1.12, 7.6, 4.5);
    add(box(0.35, 0.25, 0.03), M.screen, 7.3, 1.28, 7.5, 4.7);

    [3.2, 4.6, 6.0].forEach((x, i) => pendant(k, x, 4.6, 2.5, 6 + i * 0.1));
    plant(k, 2.0, 7.8, 1.1, 5.5);
  },
};
