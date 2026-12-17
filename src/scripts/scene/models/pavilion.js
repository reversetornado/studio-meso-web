/**
 * Exhibition pavilion, 9 x 9 m, modelled from the studio's own plan drawings
 * (meeting rooms, store, sculpted walls, bar, lounge, canopies, planters).
 * Discipline: Exhibitions & events.
 */
export const pavilion = {
  scale: 1.9, // the original pavilion is shown a little larger than the other models
  id: 'exhibitions',
  size: 9,
  build({ THREE, M, add, addWall, box, arc, wave }) {
    const { sm, cl } = { sm: (t) => t * t * (3 - 2 * t), cl: (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)) };
    /* platform and carpet */
    add(box(9, 0.12, 9), M.cream2, 4.5, 0.06, 4.5, 0, { edges: true });
    add(box(8.9, 0.02, 8.9), M.carpet, 4.5, 0.13, 4.5, 0.4);
    /* meeting rooms: backlit translucent-fabric boxes with a cream frame */
    function room(x0, z0, w, d, lv, doorSide) {
      const H = 3.0,
        cx = x0 + w / 2,
        cz = z0 + d / 2;
      const walls = [
        [cx, z0, w, 'x'],
        [cx, z0 + d, w, 'x'],
        [x0 + w, cz, d, 'z'],
        [x0, cz, d, 'z'],
      ];
      walls.forEach(([x, z, l, ax], i) => {
        const isDoor = (doorSide === 'top' && i === 3) || (doorSide === 'bot' && i === 3);
        const pl = add(
          ax === 'x' ? box(l, H - 0.1, 0.04) : box(0.04, H - 0.1, l),
          M.fabric,
          x,
          0.14 + (H - 0.1) / 2,
          z,
          lv + 0.2 * i,
        );
        const nv = Math.round(l / 0.9);
        for (let k = 1; k < nv; k++) {
          const o = -l / 2 + (k * l) / nv;
          add(
            ax === 'x' ? box(0.05, H - 0.1, 0.07) : box(0.07, H - 0.1, 0.05),
            M.white,
            ax === 'x' ? x + o : x,
            0.14 + (H - 0.1) / 2,
            ax === 'x' ? z : z + o,
            lv + 0.3,
          );
        }
        [1, 2, 3].forEach((k) =>
          add(
            ax === 'x' ? box(l, 0.05, 0.07) : box(0.07, 0.05, l),
            M.white,
            x,
            0.14 + (k * (H - 0.1)) / 4,
            z,
            lv + 0.35,
          ),
        );
      });
      // thick cream crown frame
      const F = 0.42,
        FH = 0.45;
      add(box(w + 0.1, FH, F), M.cream, cx, H + FH / 2 - 0.05, z0 + F / 2 - 0.05, lv + 1.2, { edges: true });
      add(box(w + 0.1, FH, F), M.cream, cx, H + FH / 2 - 0.05, z0 + d - F / 2 + 0.05, lv + 1.2, { edges: true });
      add(box(F, FH, d - F * 2 + 0.1), M.cream, x0 + F / 2 - 0.05, H + FH / 2 - 0.05, cz, lv + 1.25, { edges: true });
      add(box(F, FH, d - F * 2 + 0.1), M.cream, x0 + w - F / 2 + 0.05, H + FH / 2 - 0.05, cz, lv + 1.25, {
        edges: true,
      });
      // wood cladding along the lounge side
      add(box(0.05, 1.3, d * 0.55), M.brown, x0 - 0.04, 0.8, cz + (doorSide === 'top' ? -0.5 : 0.5), lv + 0.6);
      // table and four chairs
      add(new THREE.CylinderGeometry(0.04, 0.04, 0.7, 8), M.met, cx, 0.5, cz, lv + 2, {});
      add(box(0.9, 0.05, 1.6), M.white, cx, 0.88, cz, lv + 2.1);
      [
        [-0.65, -0.4],
        [-0.65, 0.4],
        [0.65, -0.4],
        [0.65, 0.4],
      ].forEach(([dx, dz], k) => {
        add(box(0.46, 0.45, 0.46), M.seat, cx + dx, 0.37, cz + dz, lv + 2.2 + k * 0.05);
        add(box(0.08, 0.5, 0.46), M.seat, cx + dx + (dx < 0 ? -0.21 : 0.21), 0.82, cz + dz, lv + 2.3);
      });
    }
    room(5.3, 0, 3.7, 3.37, 2, 'top');
    room(5.3, 5.63, 3.7, 3.37, 2.5, 'bot');
    /* store between the rooms */
    add(box(2.9, 3.0, 2.26), M.cream, 7.55, 1.62, 4.5, 3, { edges: true });
    add(box(3.7, 0.45, 2.4), M.cream, 7.15, 3.2, 4.5, 4.2, { edges: true });
    add(box(0.04, 0.9, 1.6), M.glow, 6.08, 2.2, 4.5, 4.4); // backlit box (left blank for the client's branding)
    /* sculpted walls with swooping tops, an arch, wood bands and foot-light strips */
    const wA = [[0.12, 8.85], [0.12, 6.05], ...arc(0.62, 6.05, 0.5, Math.PI, Math.PI * 1.5, 8), [2.45, 5.55]];
    addWall(wA, { h: (s) => wave(s, 1.05, 3.0, 2.1) + (s > 0.8 ? -sm((s - 0.8) / 0.2) * 0.35 : 0) }, M.cream, 1);
    addWall(
      wA,
      { t: 0.04, off: 0.09, h: (s) => 0.45 + 0.75 * sm(cl(1 - Math.abs(s - 0.55) * 2.6)) + 0.25 * Math.sin(s * 9) },
      M.brown,
      1.6,
    );
    addWall(wA, { t: 0.03, off: 0.11, h: () => 0.05 }, M.glow, 1.7);
    const wB = [[3.65, 5.55], [4.9, 5.55], ...arc(4.9, 5.95, 0.4, -Math.PI / 2, 0, 8), [5.3, 6.6]];
    addWall(wB, { h: (s) => wave(1 - s, 2.0, 3.05, 2.4) }, M.cream, 1.2);
    addWall(wB, { t: 0.04, off: 0.09, h: (s) => 0.3 + 1.1 * sm(cl(s * 1.6)) }, M.brown, 1.7);
    const wC = [
      [2.95, 3.42],
      [3.35, 3.6],
      [5.3, 3.6],
    ];
    addWall(
      wC,
      {
        t: 0.18,
        h: (s) => 0.95 + 2.1 * sm(cl((s - 0.08) / 0.42)),
        b: (s) => {
          const u = (s - 0.66) / 0.16;
          return Math.abs(u) < 1 ? 2.15 * Math.sqrt(1 - u * u) : 0;
        },
      },
      M.cream,
      1.4,
    );
    addWall(
      wC,
      { t: 0.04, off: -0.11, h: (s) => 0.25 + 1.05 * sm(cl((s - 0.05) / 0.3)) * (s < 0.5 ? 1 : 0) },
      M.brown,
      1.8,
    );
    /* bar counter (top-left) and side counter */
    const wD = [[0.12, 2.6], [0.12, 3.1], ...arc(0.62, 3.1, 0.5, Math.PI, Math.PI / 2, 8), [1.72, 3.6], [2.15, 3.45]];
    addWall(wD, { t: 0.42, h: () => 1.0 }, M.cream, 2);
    addWall(wD, { t: 0.48, h: () => 1.06, b: () => 1.0 }, M.wood, 2.4);
    addWall(wD, { t: 0.44, off: 0, h: () => 0.06 }, M.glow, 2.5);
    add(box(0.5, 0.06, 1.5), M.wood, 0.62, 1.05, 6.75, 2.6);
    add(box(0.42, 1.0, 1.4), M.cream, 0.6, 0.6, 6.75, 2.5, { edges: true });
    /* sofa lounge */
    add(box(0.85, 0.42, 2.0), M.seat, 4.55, 0.35, 1.9, 5);
    add(box(0.22, 0.45, 2.0), M.seat, 4.9, 0.78, 1.9, 5.1);
    add(box(0.85, 0.25, 0.2), M.seat, 4.55, 0.66, 0.95, 5.15);
    add(box(0.85, 0.25, 0.2), M.seat, 4.55, 0.66, 2.85, 5.15);
    add(box(0.8, 0.42, 0.8), M.seat, 4.45, 0.35, 3.05, 5.2);
    add(box(0.45, 0.04, 1.0), M.wood, 3.75, 0.5, 1.9, 5.3);
    add(box(0.35, 0.34, 0.9), M.white, 3.75, 0.3, 1.9, 5.25);
    /* lollipop canopies on poles, with round tables and stools beneath */
    const canopy = (x, z, r, lv) => {
      add(new THREE.CylinderGeometry(0.03, 0.03, 2.55, 10), M.met, x, 1.4, z, lv);
      add(new THREE.CylinderGeometry(r, r, 0.07, 48), M.cream, x, 2.72, z, lv + 0.4, { edges: true });
      add(new THREE.CylinderGeometry(r * 0.92, r * 0.92, 0.01, 48), M.glow, x, 2.68, z, lv + 0.45);
    };
    canopy(2.0, 1.25, 0.68, 6);
    canopy(3.6, 6.05, 0.62, 6.2);
    canopy(2.6, 7.3, 0.66, 6.4);
    canopy(1.25, 4.55, 0.5, 6.6);
    const table = (x, z, r, lv) => {
      add(new THREE.CylinderGeometry(r, r, 0.04, 32), M.white, x, 0.76, z, lv);
      add(new THREE.CylinderGeometry(0.04, 0.12, 0.7, 12), M.white, x, 0.42, z, lv);
    };
    const stool = (x, z, lv, hi = 0.75) => {
      add(new THREE.CylinderGeometry(0.2, 0.17, 0.07, 24), M.seat, x, hi, z, lv);
      add(new THREE.CylinderGeometry(0.025, 0.025, hi, 8), M.met, x, hi / 2 + 0.1, z, lv);
      add(new THREE.CylinderGeometry(0.18, 0.18, 0.02, 24), M.met, x, 0.15, z, lv);
    };
    table(2.25, 1.75, 0.32, 5.5);
    stool(1.75, 2.05, 5.6, 0.5);
    stool(2.65, 2.25, 5.6, 0.5);
    stool(1.75, 1.0, 5.6, 0.5);
    table(2.8, 7.55, 0.3, 5.6);
    table(2.15, 7.0, 0.25, 5.6);
    stool(3.25, 7.95, 5.7, 0.5);
    stool(1.7, 7.4, 5.7, 0.5);
    stool(0.95, 3.05, 5.8);
    stool(1.5, 3.05, 5.8);
    stool(1.05, 6.3, 5.8);
    stool(1.05, 7.1, 5.8);
    /* planter beds: soft blobs with pebbles, plants, wood and white posts, foot lights */
    function bed(pts, r, lv) {
      pts.forEach(([x, z], i) => {
        add(new THREE.CylinderGeometry(r, r, 0.2, 28), M.soil, x, 0.24, z, lv + i * 0.02);
        add(new THREE.TorusGeometry(r, 0.018, 6, 40), M.glow, x, 0.34, z, lv + 0.1, { rx: Math.PI / 2 });
        for (let k = 0; k < 5; k++) {
          const a = Math.random() * 6.28,
            d = Math.random() * r * 0.8;
          add(
            new THREE.SphereGeometry(0.05 + Math.random() * 0.04, 8, 6),
            M.peb,
            x + Math.cos(a) * d,
            0.37,
            z + Math.sin(a) * d,
            lv + 0.3,
          );
        }
      });
    }
    function posts(x, z, n, lv) {
      for (let k = 0; k < n; k++) {
        const a = (k / n) * 6.28 + Math.random(),
          d = 0.12 + Math.random() * 0.22,
          h = 0.6 + Math.random() * 1.1,
          isW = k % 3 === 0;
        add(
          isW ? new THREE.CylinderGeometry(0.07, 0.07, h, 16) : box(0.11, h, 0.11),
          isW ? M.white : M.wood,
          x + Math.cos(a) * d,
          0.34 + h / 2,
          z + Math.sin(a) * d,
          lv + k * 0.03,
          { ry: Math.random() * 3 },
        );
      }
    }
    function plant(x, z, s, lv) {
      add(new THREE.IcosahedronGeometry(0.32 * s, 1), M.leaf, x, 0.55 + 0.25 * s, z, lv);
      add(new THREE.IcosahedronGeometry(0.24 * s, 1), M.leaf, x + 0.15 * s, 0.75 + 0.25 * s, z - 0.1 * s, lv + 0.05);
    }
    const bedTL = [
      [0.45, 0.45],
      [0.95, 0.4],
      [1.45, 0.5],
      [0.4, 1.0],
      [0.45, 1.6],
      [0.5, 2.15],
    ];
    bed(bedTL, 0.32, 7);
    posts(0.6, 0.7, 5, 7.6);
    posts(0.5, 1.9, 4, 7.7);
    plant(1.25, 0.5, 1.1, 7.8);
    plant(0.45, 1.3, 0.9, 7.8);
    const bedR = [
      [4.75, 6.35],
      [4.6, 6.85],
      [4.78, 7.35],
      [4.58, 7.85],
      [4.75, 8.4],
    ];
    bed(bedR, 0.26, 7.2);
    posts(4.7, 6.9, 4, 7.9);
    posts(4.68, 8.1, 4, 7.9);
    plant(4.62, 7.5, 0.9, 8);
    const bedM = [
      [1.55, 8.3],
      [2.1, 8.45],
      [2.6, 8.35],
    ];
    bed(bedM, 0.3, 7.4);
    posts(2.0, 8.4, 6, 8.1);
    plant(2.6, 8.3, 1, 8.2);
    add(new THREE.CylinderGeometry(0.28, 0.24, 0.75, 24), M.brown, 3.2, 0.5, 8.4, 7.5);
    plant(3.2, 8.4, 1.1, 8.2);
    /* floor lamps: glowing orbs */
    [
      [0.9, 8.4],
      [1.2, 8.55],
      [3.6, 8.1],
      [4.3, 6.3],
      [0.9, 0.95],
      [1.9, 0.35],
    ].forEach(([x, z], i) => add(new THREE.SphereGeometry(0.09, 16, 12), M.glow, x, 0.42, z, 8.5 + i * 0.03));

    /* brand totem on the open side: the Studio MESO mark, lit, the last piece to land */
    const logo = logoTexture(THREE);
    const face = new THREE.MeshStandardMaterial({
      map: logo,
      emissiveMap: logo,
      emissive: new THREE.Color('#ffffff'),
      emissiveIntensity: 0.55,
      roughness: 0.6,
    });
    add(box(0.32, 0.12, 1.7), M.dark, -0.32, 0.06, 2.6, 8.6);
    add(box(0.26, 3.1, 1.5), [M.cream, face, M.cream, M.cream, M.cream, M.cream], -0.32, 0.12 + 1.55, 2.6, 8.7, { edges: true });
  },
};

/** The sign face: the MESO mark in blocks over STUDIO MESO., drawn once on a canvas. */
function logoTexture(THREE) {
  const W = 300,
    H = 620;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const g = c.getContext('2d');
  g.fillStyle = '#1b1720';
  g.fillRect(0, 0, W, H);
  const GL = [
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
  const u = 20,
    ox = (W - u * 10) / 2,
    oy = 90;
  g.fillStyle = '#f1582d';
  GL.forEach((row, y) => [...row].forEach((ch, x) => ch === '#' && g.fillRect(ox + x * u + 1, oy + y * u * 1.1 + 1, u - 2, u * 1.1 - 2)));
  // STUDIO in spaced capitals, MESO. in pixel letters
  g.fillStyle = '#f6f2ec';
  g.font = '600 30px Jost, system-ui, sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  const word = 'S T U D I O';
  g.fillText(word, W / 2, oy + u * 1.1 * 9 + 70);
  const PX = {
    M: ['#...#', '##.##', '#.#.#', '#...#', '#...#'],
    E: ['#####', '#....', '####.', '#....', '#####'],
    S: ['.####', '#....', '.###.', '....#', '####.'],
    O: ['.###.', '#...#', '#...#', '#...#', '.###.'],
    '.': ['.', '.', '.', '.', '#'],
  };
  const p = 10;
  let x0 = (W - (5 * 4 + 1 + 4) * p) / 2;
  const y0 = oy + u * 1.1 * 9 + 110;
  for (const ch of 'MESO.') {
    const gl = PX[ch];
    g.fillStyle = ch === '.' ? '#f1582d' : '#f6f2ec';
    gl.forEach((row, y) => [...row].forEach((v, x) => v === '#' && g.fillRect(x0 + x * p, y0 + y * p, p - 1, p - 1)));
    x0 += (gl[0].length + 1) * p;
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}
