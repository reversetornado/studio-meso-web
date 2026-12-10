#!/usr/bin/env node
/**
 * Generates public/data/land.json: evenly spaced points on the globe that
 * fall on land, used by the pixel-block globe (src/scripts/features/globe.js).
 * Run once (output is committed):
 *   npm i --no-save world-atlas@2 topojson-client@3 && node scripts/gen-globe.mjs
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { feature } = require('topojson-client');
const topo = JSON.parse(readFileSync(require.resolve('world-atlas/land-110m.json'), 'utf8'));
const land = feature(topo, topo.objects.land);

const polys = [];
for (const f of land.features) {
  const g = f.geometry;
  const list = g.type === 'Polygon' ? [g.coordinates] : g.coordinates;
  for (const p of list) {
    const ring = p[0];
    let minX = 180,
      maxX = -180,
      minY = 90,
      maxY = -90;
    for (const [x, y] of ring) {
      minX = Math.min(minX, x);
      maxX = Math.max(maxX, x);
      minY = Math.min(minY, y);
      maxY = Math.max(maxY, y);
    }
    polys.push({ rings: p, box: [minX, minY, maxX, maxY] });
  }
}
const inRing = (x, y, r) => {
  let c = false;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    const [xi, yi] = r[i],
      [xj, yj] = r[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c;
  }
  return c;
};
const onLand = (lon, lat) =>
  polys.some(
    ({ rings, box }) =>
      lon >= box[0] &&
      lon <= box[2] &&
      lat >= box[1] &&
      lat <= box[3] &&
      inRing(lon, lat, rings[0]) &&
      !rings.slice(1).some((h) => inRing(lon, lat, h)),
  );

const N = Number(process.argv[2] || 16000),
  out = [];
const golden = Math.PI * (3 - Math.sqrt(5));
for (let i = 0; i < N; i++) {
  const y = 1 - (i / (N - 1)) * 2,
    r = Math.sqrt(1 - y * y),
    th = golden * i;
  const lat = (Math.asin(y) * 180) / Math.PI,
    lon = (Math.atan2(Math.sin(th) * r, Math.cos(th) * r) * 180) / Math.PI;
  if (lat < -60) continue; // skip Antarctica
  if (onLand(lon, lat)) out.push(Math.round(lat * 10) / 10, Math.round(lon * 10) / 10);
}
writeFileSync(new URL('../public/data/land.json', import.meta.url), JSON.stringify(out));
console.log(`${out.length / 2} land points`);
