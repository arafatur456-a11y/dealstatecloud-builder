// The dotted world map of agent-compass-door (demo/media/world-dots.svg): one dot every 2.5° where there is
// land, between 80°N and 60°S, in the same equirectangular frame as the country pins (x = lng + 180,
// y = 80 − lat, in a 360 × 140 box). Land outlines: Natural Earth 1:110m land (public domain), downloaded
// separately, e.g. from raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_110m_land.geojson.
// Run: node packages/templates/agent-compass-door/demo/make-map.mjs <ne_110m_land.geojson>
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const source = process.argv[2];
if (!source) throw new Error('usage: make-map.mjs <ne_110m_land.geojson>');
const land = JSON.parse(readFileSync(source, 'utf8'));
const polygons = land.features.flatMap((f) =>
  f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates,
);
const inRing = (ring, x, y) => {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i];
    const [xj, yj] = ring[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
};
const onLand = (x, y) =>
  polygons.some(([outer, ...holes]) => inRing(outer, x, y) && !holes.some((h) => inRing(h, x, y)));

const STEP = 2.5;
const dots = [];
for (let lat = 80 - STEP / 2; lat > -60; lat -= STEP)
  for (let lng = -180 + STEP / 2; lng < 180; lng += STEP) if (onLand(lng, lat)) dots.push([lng + 180, 80 - lat]);
const r = (n) => Math.round(n * 100) / 100;
const body = dots.map(([x, y]) => `M${r(x)} ${r(y)}h0`).join('');
const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 360 140" width="1440" height="560"><path d="${body}" fill="none" stroke="#D4955E" stroke-opacity=".55" stroke-width="1.15" stroke-linecap="round"/></svg>\n`;
writeFileSync(join(dirname(fileURLToPath(import.meta.url)), 'media', 'world-dots.svg'), svg);
console.log(`world-dots.svg: ${dots.length} dots, ${Math.round(svg.length / 1024)} KB`);
