/**
 * Brand identity set, 9 x 9 m. The MESO mark as a block sculpture, a
 * wayfinding totem, a poster wall and applications (cards, tote, cup).
 * Discipline: Branding & communication.
 */
import { platform, GLYPH, GLYPH_ASPECT } from './parts.js';

export const brand = {
  id: 'branding',
  size: 9,
  build(k) {
    const { add, box, M, THREE } = k;
    platform(k, 9, 0, 'dark');

    // the mark, built block by block, standing upright on a plinth
    add(box(4.0, 0.3, 1.3), M.cream, 4.5, 0.28, 3.4, 0.5, { edges: true });
    const s = 0.4;
    GLYPH.forEach((row, r) =>
      [...row].forEach((ch, c) => {
        if (ch !== '#') return;
        const h = s * GLYPH_ASPECT;
        const y = 0.43 + (8 - r) * h + h / 2;
        add(box(s * 0.96, h * 0.96, s * 2), M.orange, 4.5 - 4.5 * s + c * s, y, 3.4, 1 + (8 - r) * 0.5 + c * 0.03, {
          edges: true,
        });
      }),
    );

    // wayfinding totem
    add(box(0.8, 3.0, 0.35), M.dark, 1.4, 1.63, 6.6, 3, { edges: true });
    add(box(0.8, 0.5, 0.36), M.orange, 1.4, 2.85, 6.6, 3.3);
    [1.9, 1.5, 1.1].forEach((y, i) => add(box(0.5, 0.06, 0.37), M.white, 1.45, y, 6.6, 3.4 + i * 0.05));

    // poster wall
    add(box(4.4, 2.6, 0.12), M.cream, 6.0, 1.42, 7.9, 3.5, { edges: true });
    [
      [4.6, M.orange],
      [6.0, M.dark],
      [7.4, M.white],
    ].forEach(([x, m], i) => {
      add(box(1.1, 1.6, 0.03), m, x, 1.6, 7.82, 4 + i * 0.1);
      add(box(0.5, 0.5, 0.035), i === 0 ? M.white : M.orange, x - 0.2, 1.9, 7.8, 4.3 + i * 0.1);
      add(box(0.8, 0.06, 0.035), i === 2 ? M.dark : M.white, x, 1.2, 7.8, 4.35 + i * 0.1);
    });

    // applications on a table: card stack, tote, cup
    add(box(1.8, 0.05, 0.9), M.wood, 7.2, 0.76, 4.4, 5, { edges: true });
    add(box(1.7, 0.7, 0.8), M.white, 7.2, 0.39, 4.4, 4.9);
    for (let i = 0; i < 5; i++)
      add(box(0.3, 0.012, 0.18), i % 2 ? M.orange : M.white, 6.7, 0.8 + i * 0.014, 4.3, 5.4 + i * 0.03, {
        ry: i * 0.12,
      });
    add(box(0.4, 0.45, 0.12), M.orange, 7.3, 1.02, 4.4, 5.6);
    add(new THREE.TorusGeometry(0.1, 0.012, 6, 20, Math.PI), M.dark, 7.3, 1.25, 4.4, 5.7);
    add(new THREE.CylinderGeometry(0.06, 0.05, 0.14, 20), M.white, 7.8, 0.86, 4.6, 5.8);
    add(new THREE.CylinderGeometry(0.061, 0.061, 0.04, 20), M.orange, 7.8, 0.88, 4.6, 5.85);
  },
};
