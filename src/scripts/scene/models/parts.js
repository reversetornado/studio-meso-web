/**
 * Reusable furniture and fittings for the discipline models.
 * Every helper takes the model kit `k` first, then plan position (metres)
 * and the assembly level `lv`.
 */

export function platform(k, size, lv = 0, floor = 'carpet') {
  const { add, box, M } = k;
  add(box(size, 0.12, size), M.cream2, size / 2, 0.06, size / 2, lv, { edges: true });
  add(box(size - 0.1, 0.02, size - 0.1), M[floor], size / 2, 0.13, size / 2, lv + 0.4);
}

export function chair(k, x, z, lv, ry = 0, mat) {
  const { add, box, M, THREE } = k;
  const m = mat || M.seat;
  const s = Math.sin(ry),
    c = Math.cos(ry);
  add(box(0.46, 0.08, 0.46), m, x, 0.47, z, lv, { ry });
  add(box(0.46, 0.46, 0.07), m, x - s * 0.2, 0.74, z - c * 0.2, lv + 0.05, { ry });
  add(new THREE.CylinderGeometry(0.025, 0.025, 0.4, 8), M.met, x, 0.28, z, lv);
}

export function plant(k, x, z, s, lv) {
  const { add, M, THREE } = k;
  add(new THREE.CylinderGeometry(0.22 * s, 0.17 * s, 0.45 * s, 20), M.white, x, 0.36 * s, z, lv);
  add(new THREE.IcosahedronGeometry(0.34 * s, 1), M.leaf, x, 0.85 * s, z, lv + 0.1);
  add(new THREE.IcosahedronGeometry(0.24 * s, 1), M.leaf, x + 0.15 * s, 1.1 * s, z - 0.1 * s, lv + 0.15);
}

export function pendant(k, x, z, h, lv) {
  const { add, M, THREE } = k;
  add(new THREE.CylinderGeometry(0.006, 0.006, 3.4 - h, 4), M.dark, x, (3.4 + h) / 2, z, lv, { cast: false });
  add(new THREE.SphereGeometry(0.16, 20, 14), M.glow, x, h, z, lv + 0.05);
}

/** shelf unit with boxes of "product" on each board */
export function shelving(k, x0, z, w, rows, lv, palette) {
  const { add, box, M } = k;
  const mats = palette || [M.orange, M.white, M.dark, M.sand, M.sage, M.blush];
  add(box(w, 2.6, 0.4), M.cream, x0 + w / 2, 1.43, z, lv, { edges: true });
  for (let r = 0; r < rows; r++) {
    const y = 0.5 + r * 0.55;
    add(box(w - 0.1, 0.04, 0.42), M.wood, x0 + w / 2, y, z + 0.06, lv + 0.3 + r * 0.05);
    for (let x = x0 + 0.25; x < x0 + w - 0.2; x += 0.32 + ((x * 7) % 0.12)) {
      const h = 0.18 + ((x * 13 + r) % 0.2);
      add(
        box(0.22, h, 0.22),
        mats[Math.floor((x * 5 + r * 3) % mats.length)],
        x,
        y + 0.02 + h / 2,
        z + 0.08,
        lv + 0.6 + r * 0.05,
      );
    }
  }
}

/** the MESO maze mark as a 9 x 9 grid: '#' = solid block */
export const GLYPH = [
  '##.######.',
  '#.#.#...#.',
  '#.#..##...',
  '#...#...#.',
  '#########.',
  '#.......#.',
  '#####.#.#.',
  '....#...#.',
  '########.#',
];
/** One module of the mark is slightly taller than wide (18.3 x 20.1 in the master artwork). */
export const GLYPH_ASPECT = 20.1 / 18.3;
