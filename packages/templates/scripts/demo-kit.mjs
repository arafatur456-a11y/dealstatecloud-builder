// Shared helpers for the designs' demo generators (demo/make-demo.mjs): original, deterministic SVG artwork,
// tiny PDFs and the standard bilingual forms. Nothing here is copied from any existing product or photo.
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

export const L = (en, ar) => ({ en, ar });

/** save(name, content) into <demoDir>/media, and site(json) into <demoDir>/site.json. */
export function demoWriter(demoDir) {
  const media = join(demoDir, 'media');
  mkdirSync(media, { recursive: true });
  return {
    save(name, content) {
      const file = join(media, name);
      mkdirSync(dirname(file), { recursive: true });
      writeFileSync(file, typeof content === 'string' ? content.replace(/\n\s*/g, '\n').trim() + '\n' : content);
      return `media/${name}`;
    },
    site(bundle) {
      writeFileSync(
        join(demoDir, 'site.json'),
        JSON.stringify(
          { ...bundle, config: { $schema: '../../../schema/json-schema/site-config.schema.json', ...bundle.config } },
          null,
          2,
        ) + '\n',
      );
    },
  };
}

export function rng(seed) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const r1 = (n) => Math.round(n * 10) / 10;

export const svg = (w, h, body, defs = '') =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}">${defs ? `<defs>${defs}</defs>` : ''}${body}</svg>`;

const grad = (id, stops, vertical = true) =>
  `<linearGradient id="${id}" x1="0" y1="0" x2="${vertical ? 0 : 1}" y2="${vertical ? 1 : 0}">${stops
    .map((c, i) => `<stop offset="${r1((i / (stops.length - 1)) * 100)}%" stop-color="${c}"/>`)
    .join('')}</linearGradient>`;

/**
 * Palette for scenes: sky (top→horizon), ground, wall, accent, glass, shade.
 * Designs pass their own, so every design's art has its own mood.
 */
export function scene(w, h, p, seed, { sun = true, horizon = 0.72, hills = true } = {}) {
  const rand = rng(seed);
  const id = `s${seed}`;
  const defs = grad(`${id}sky`, p.sky) + grad(`${id}gr`, [p.ground, p.groundDark ?? p.ground]);
  const hy = h * horizon;
  let body = `<rect width="${w}" height="${h}" fill="url(#${id}sky)"/>`;
  if (sun) {
    const cx = w * (0.62 + rand() * 0.2);
    body += `<circle cx="${r1(cx)}" cy="${r1(hy * 0.42)}" r="${r1(h * 0.09)}" fill="${p.sun ?? '#fff3d6'}" opacity=".85"/><circle cx="${r1(cx)}" cy="${r1(hy * 0.42)}" r="${r1(h * 0.2)}" fill="${p.sun ?? '#fff3d6'}" opacity=".12"/>`;
  }
  if (hills) {
    let d = `M0 ${hy}`;
    for (let x = 0; x <= w; x += w / 8)
      d += ` Q${r1(x + w / 16)} ${r1(hy - 20 - rand() * h * 0.06)} ${r1(x + w / 8)} ${hy}`;
    body += `<path d="${d} V${h} H0Z" fill="${p.far ?? p.ground}" opacity=".55"/>`;
  }
  body += `<rect y="${r1(hy)}" width="${w}" height="${r1(h - hy)}" fill="url(#${id}gr)"/>`;
  return { defs, body, hy };
}

export function palm(x, y, s, color) {
  const fronds = [-70, -35, -5, 25, 60, 95, 130]
    .map(
      (a) =>
        `<path d="M0 0 q${r1(Math.cos((a * Math.PI) / 180) * 60 * s)} ${r1(Math.sin((a * Math.PI) / 180) * 30 * s - 30 * s)} ${r1(Math.cos((a * Math.PI) / 180) * 110 * s)} ${r1(Math.sin((a * Math.PI) / 180) * 60 * s)}" stroke="${color}" stroke-width="${r1(10 * s)}" fill="none" stroke-linecap="round"/>`,
    )
    .join('');
  return `<g transform="translate(${r1(x)} ${r1(y)})"><path d="M0 0 C${r1(8 * s)} ${r1(80 * s)} ${r1(-6 * s)} ${r1(160 * s)} ${r1(4 * s)} ${r1(240 * s)}" stroke="${color}" stroke-width="${r1(9 * s)}" fill="none"/>${fronds}</g>`;
}

/** Contemporary home (villa or townhouse) in one of several styles. */
export function house(w, h, p, seed, style = 'modern') {
  const s = scene(w, h, p, seed, { horizon: 0.78 });
  const rand = rng(seed + 9);
  const base = s.hy;
  const x0 = w * 0.16;
  const bw = w * 0.68;
  const wall = p.wall;
  const shade = p.shade ?? '#00000022';
  let b = '';
  if (style === 'najdi') {
    // Earth-toned massing, crenellated parapets and triangular vents.
    const h1 = h * 0.36;
    b += `<rect x="${x0}" y="${base - h1}" width="${bw * 0.62}" height="${h1}" fill="${wall}"/>`;
    b += `<rect x="${x0 + bw * 0.62}" y="${base - h1 * 0.7}" width="${bw * 0.38}" height="${h1 * 0.7}" fill="${p.wall2 ?? wall}"/>`;
    for (let i = 0; i < 16; i++) {
      const tx = x0 + (i * bw * 0.62) / 16;
      b += `<path d="M${r1(tx)} ${r1(base - h1)} l${r1(bw * 0.019)} ${r1(-h * 0.03)} l${r1(bw * 0.019)} ${r1(h * 0.03)}Z" fill="${wall}"/>`;
    }
    for (let i = 0; i < 5; i++) {
      const tx = x0 + bw * 0.06 + i * bw * 0.11;
      b += `<path d="M${r1(tx)} ${r1(base - h1 * 0.82)} l${r1(bw * 0.02)} ${r1(-h * 0.035)} l${r1(bw * 0.02)} ${r1(h * 0.035)}Z" fill="${p.accent}" opacity=".85"/>`;
      b += `<rect x="${r1(tx)}" y="${r1(base - h1 * 0.6)}" width="${r1(bw * 0.04)}" height="${r1(h1 * 0.3)}" rx="2" fill="${p.glass}"/>`;
    }
    b += `<path d="M${r1(x0 + bw * 0.7)} ${base} v${r1(-h1 * 0.42)} a${r1(bw * 0.06)} ${r1(bw * 0.06)} 0 0 1 ${r1(bw * 0.12)} 0 v${r1(h1 * 0.42)}Z" fill="${p.accent}"/>`;
    b += `<rect x="${x0}" y="${base - 6}" width="${bw}" height="6" fill="${shade}"/>`;
  } else if (style === 'coastal') {
    const h1 = h * 0.22;
    b += `<rect x="${x0}" y="${base - h1}" width="${bw}" height="${h1}" fill="${wall}"/>`;
    b += `<rect x="${x0 + bw * 0.12}" y="${base - h1 * 2}" width="${bw * 0.6}" height="${h1}" fill="${p.wall2 ?? wall}"/>`;
    b += `<rect x="${x0 - bw * 0.04}" y="${base - h1 * 2 - 10}" width="${bw * 0.82}" height="12" fill="${p.accent}"/>`;
    b += `<rect x="${x0 - bw * 0.03}" y="${base - h1 - 8}" width="${bw * 1.06}" height="10" fill="${p.accent}"/>`;
    for (let i = 0; i < 6; i++)
      b += `<rect x="${r1(x0 + bw * 0.05 + i * bw * 0.155)}" y="${r1(base - h1 * 0.82)}" width="${r1(bw * 0.12)}" height="${r1(h1 * 0.82)}" fill="${p.glass}"/>`;
    for (let i = 0; i < 4; i++)
      b += `<rect x="${r1(x0 + bw * 0.16 + i * bw * 0.14)}" y="${r1(base - h1 * 1.85)}" width="${r1(bw * 0.1)}" height="${r1(h1 * 0.7)}" fill="${p.glass}"/>`;
    b += `<rect x="${r1(x0 + bw * 0.1)}" y="${r1(base + 10)}" width="${r1(bw * 0.8)}" height="${r1(h * 0.06)}" rx="6" fill="${p.water ?? '#5fb7d4'}"/>`;
  } else {
    // modern: stacked, cantilevered boxes with full-height glazing
    const h1 = h * 0.2;
    b += `<rect x="${x0}" y="${base - h1}" width="${bw * 0.7}" height="${h1}" fill="${wall}"/>`;
    b += `<rect x="${x0 + bw * 0.25}" y="${base - h1 * 2.05}" width="${bw * 0.75}" height="${h1 * 1.05}" fill="${p.wall2 ?? wall}"/>`;
    b += `<rect x="${x0 + bw * 0.03}" y="${base - h1 * 0.86}" width="${bw * 0.44}" height="${h1 * 0.86}" fill="${p.glass}"/>`;
    b += `<rect x="${x0 + bw * 0.3}" y="${base - h1 * 1.9}" width="${bw * 0.6}" height="${h1 * 0.75}" fill="${p.glass}"/>`;
    for (let i = 1; i < 6; i++)
      b += `<rect x="${r1(x0 + bw * 0.3 + i * bw * 0.1)}" y="${r1(base - h1 * 1.9)}" width="3" height="${r1(h1 * 0.75)}" fill="${wall}"/>`;
    b += `<rect x="${x0 + bw * 0.52}" y="${base - h1 * 0.6}" width="${bw * 0.16}" height="${h1 * 0.6}" fill="${p.accent}"/>`;
    b += `<rect x="${x0 + bw * 0.22}" y="${base - h1 * 2.05 - 8}" width="${bw * 0.82}" height="9" fill="${p.accent}" opacity=".9"/>`;
  }
  // Reflections in the glazing and a soft ground shadow.
  b = `<ellipse cx="${w / 2}" cy="${base + 4}" rx="${bw * 0.6}" ry="12" fill="#000" opacity=".12"/>` + b;
  b += `<path d="M${x0} ${base} L${x0 + bw * 0.35} ${base - h * 0.5}" stroke="#fff" stroke-opacity=".08" stroke-width="${w * 0.05}"/>`;
  const trees = [0.07, 0.9, 0.95]
    .map((x, i) => palm(w * x, base - h * (0.26 + rand() * 0.06), h / 1000 + i * 0.05, p.tree ?? '#2d4a3a'))
    .join('');
  return svg(w, h, s.body + b + (style === 'coastal' || style === 'najdi' || p.palms ? trees : ''), s.defs);
}

/** Residential towers on a skyline. */
export function towers(w, h, p, seed, count = 3) {
  const s = scene(w, h, p, seed, { horizon: 0.86, hills: false });
  const rand = rng(seed + 3);
  let b = '';
  // distant city
  for (let x = 0; x < w; x += 34 + rand() * 40) {
    const bh = h * (0.08 + rand() * 0.18);
    b += `<rect x="${r1(x)}" y="${r1(s.hy - bh)}" width="${r1(26 + rand() * 30)}" height="${r1(bh)}" fill="${p.far ?? '#0005'}" opacity=".5"/>`;
  }
  for (let i = 0; i < count; i++) {
    const tw = w * (0.12 + rand() * 0.05);
    const th = h * (0.5 + rand() * 0.3) * (i === 1 ? 1.15 : 1);
    const x = w * (0.2 + i * 0.22) + rand() * 20;
    const y = s.hy - th;
    const id = `t${seed}${i}`;
    b += `<defs>${grad(id, [p.wall, p.wall2 ?? p.wall], false)}</defs><rect x="${r1(x)}" y="${r1(y)}" width="${r1(tw)}" height="${r1(th)}" fill="url(#${id})"/>`;
    const floors = Math.floor(th / 26);
    for (let f = 1; f < floors; f++) {
      b += `<rect x="${r1(x + 6)}" y="${r1(y + f * 26)}" width="${r1(tw - 12)}" height="12" fill="${p.glass}" opacity="${r1(0.55 + rand() * 0.4)}"/>`;
    }
    b += `<rect x="${r1(x - 6)}" y="${r1(y - 10)}" width="${r1(tw + 12)}" height="10" fill="${p.accent}"/>`;
  }
  return svg(w, h, s.body + b, s.defs);
}

/** Interior in perspective: living, bedroom, kitchen, majlis or pool. */
export function interior(w, h, p, seed, variant = 'living') {
  const view = scene(1600, 1000, p, seed, { horizon: 0.7 });
  const wall = p.room ?? '#efe9df';
  const floor = p.floor ?? '#c4a57e';
  const a = p.accent;
  const sofa = p.fabric ?? '#5a6170';
  const furniture = {
    living: `<rect x="420" y="700" width="560" height="110" rx="24" fill="${sofa}"/><rect x="440" y="640" width="520" height="90" rx="30" fill="${sofa}" opacity=".85"/><rect x="1040" y="770" width="220" height="34" rx="8" fill="${a}"/><circle cx="1180" cy="560" r="70" fill="${a}" opacity=".25"/>`,
    bedroom: `<rect x="380" y="690" width="720" height="150" rx="14" fill="#f7f3ec"/><rect x="380" y="610" width="720" height="90" rx="20" fill="${sofa}"/><rect x="440" y="650" width="180" height="60" rx="18" fill="#fff"/><rect x="860" y="650" width="180" height="60" rx="18" fill="#fff"/><rect x="1140" y="740" width="120" height="100" rx="8" fill="${a}"/>`,
    kitchen: `<rect x="300" y="720" width="1000" height="150" fill="${sofa}"/><rect x="300" y="700" width="1000" height="24" fill="#f4f1ec"/><rect x="560" y="300" width="480" height="40" fill="${a}" opacity=".7"/><circle cx="650" cy="380" r="22" fill="${a}"/><circle cx="800" cy="380" r="22" fill="${a}"/><circle cx="950" cy="380" r="22" fill="${a}"/>`,
    majlis: `<rect x="200" y="760" width="1200" height="70" rx="12" fill="${sofa}"/><rect x="200" y="700" width="1200" height="70" rx="12" fill="${sofa}" opacity=".8"/><rect x="620" y="800" width="360" height="40" rx="8" fill="${a}"/><path d="M640 790 l160 -60 l160 60z" fill="${a}" opacity=".4"/>`,
    pool: `<rect x="0" y="760" width="1600" height="240" fill="${p.water ?? '#2f8fa8'}"/><path d="M0 780 Q400 750 800 780 T1600 780" stroke="#fff" stroke-opacity=".45" fill="none" stroke-width="3"/><rect x="220" y="700" width="260" height="40" rx="10" fill="#fbf8f2"/><rect x="540" y="700" width="260" height="40" rx="10" fill="#fbf8f2"/>`,
  }[variant];
  return svg(
    w,
    h,
    `<svg viewBox="0 0 1600 1000" width="${w}" height="${h}" preserveAspectRatio="xMidYMid slice">
     <rect width="1600" height="1000" fill="${wall}"/>
     <svg x="260" y="140" width="1080" height="520" viewBox="0 0 1600 1000" preserveAspectRatio="xMidYMid slice">${view.body}</svg>
     <rect x="260" y="140" width="1080" height="520" fill="none" stroke="${p.frame ?? '#2a2a2a'}" stroke-width="10"/>
     <line x1="800" y1="140" x2="800" y2="660" stroke="${p.frame ?? '#2a2a2a'}" stroke-width="6"/>
     <polygon points="0,1000 1600,1000 1340,660 260,660" fill="${floor}"/>
     <polygon points="0,0 260,140 260,660 0,1000" fill="#000" opacity=".1"/>
     <polygon points="1600,0 1340,140 1340,660 1600,1000" fill="#000" opacity=".16"/>
     ${furniture}</svg>`,
    view.defs,
  );
}

/** Stylised, faceless portrait for an agent profile (no real person). */
export function portrait(w, h, p, variant = 'a') {
  const id = 'pt';
  const defs =
    grad(`${id}bg`, p.sky) +
    grad(`${id}suit`, [p.suit ?? '#1b1d22', p.suitDark ?? '#0c0d10']) +
    `<radialGradient id="${id}light" cx="35%" cy="30%" r="70%"><stop offset="0" stop-color="#fff" stop-opacity=".22"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient>`;
  const cx = w / 2;
  const skin = p.skin ?? '#c99a78';
  const hy = h * 0.36;
  const sh = h * 0.56; // shoulder line
  const head =
    variant === 'b'
      ? `<path d="M${cx - 250} ${sh + 120} C${cx - 290} ${hy - 120} ${cx - 190} ${hy - 260} ${cx} ${hy - 262} C${cx + 190} ${hy - 260} ${cx + 290} ${hy - 120} ${cx + 250} ${sh + 120}Z" fill="${p.scarf ?? '#2b2f38'}"/><ellipse cx="${cx}" cy="${hy + 20}" rx="150" ry="190" fill="${skin}"/><path d="M${cx - 168} ${hy - 30} C${cx - 150} ${hy - 290} ${cx + 150} ${hy - 290} ${cx + 168} ${hy - 30} C${cx + 90} ${hy - 120} ${cx - 90} ${hy - 120} ${cx - 168} ${hy - 30}Z" fill="${p.scarf ?? '#2b2f38'}"/>`
      : `<ellipse cx="${cx}" cy="${hy}" rx="165" ry="205" fill="${skin}"/><path d="M${cx - 172} ${hy - 10} C${cx - 190} ${hy - 290} ${cx + 190} ${hy - 290} ${cx + 172} ${hy - 10} C${cx + 140} ${hy - 150} ${cx - 80} ${hy - 190} ${cx - 172} ${hy - 10}Z" fill="${p.hair ?? '#1d1a17'}"/>`;
  return svg(
    w,
    h,
    `<rect width="${w}" height="${h}" fill="url(#${id}bg)"/>
     <circle cx="${w * 0.8}" cy="${h * 0.18}" r="${w * 0.32}" fill="${p.accent}" opacity=".16"/>
     <path d="M${cx - 90} ${hy + 150} L${cx - 90} ${sh + 30} L${cx + 90} ${sh + 30} L${cx + 90} ${hy + 150}Z" fill="${skin}"/>
     <path d="M${cx - 90} ${hy + 175} Q${cx} ${hy + 215} ${cx + 90} ${hy + 175}" stroke="#000" stroke-opacity=".12" stroke-width="30" fill="none"/>
     <path d="M${cx - 470} ${h} C${cx - 460} ${sh + 120} ${cx - 300} ${sh} ${cx - 110} ${sh - 6} L${cx} ${sh + 190} L${cx + 110} ${sh - 6} C${cx + 300} ${sh} ${cx + 460} ${sh + 120} ${cx + 470} ${h}Z" fill="url(#${id}suit)"/>
     <path d="M${cx - 110} ${sh - 6} L${cx} ${sh + 190} L${cx + 110} ${sh - 6} L${cx + 70} ${sh - 10} L${cx} ${sh + 90} L${cx - 70} ${sh - 10}Z" fill="${p.shirt ?? '#f4efe6'}"/>
     <path d="M${cx - 200} ${sh + 40} L${cx - 110} ${sh} L${cx - 20} ${sh + 260}Z M${cx + 200} ${sh + 40} L${cx + 110} ${sh} L${cx + 20} ${sh + 260}Z" fill="#000" opacity=".28"/>
     ${head}
     <rect width="${w}" height="${h}" fill="url(#${id}light)"/>`,
    defs,
  );
}

/** Geometric pattern tile background (arabesque star, najdi triangles, waves, grid). */
export function pattern(w, h, p, kind = 'star') {
  const cell = kind === 'najdi' ? 80 : 120;
  let tile;
  if (kind === 'star')
    tile = `<path d="M60 8 L74 46 L112 60 L74 74 L60 112 L46 74 L8 60 L46 46Z" fill="none" stroke="${p.line}" stroke-width="2"/><rect x="38" y="38" width="44" height="44" transform="rotate(45 60 60)" fill="none" stroke="${p.line}" stroke-width="1.5"/>`;
  else if (kind === 'najdi')
    tile = `<path d="M0 80 L20 50 L40 80 M40 80 L60 50 L80 80" fill="${p.line}" opacity=".5"/><path d="M0 30 L80 30" stroke="${p.line}" stroke-width="2"/><path d="M10 0 L20 14 L30 0 M50 0 L60 14 L70 0" fill="${p.line}" opacity=".35"/>`;
  else if (kind === 'wave')
    tile = `<path d="M0 60 Q30 30 60 60 T120 60" fill="none" stroke="${p.line}" stroke-width="2"/><path d="M0 100 Q30 70 60 100 T120 100" fill="none" stroke="${p.line}" stroke-width="1" opacity=".6"/>`;
  else tile = `<path d="M0 0 H120 V120" fill="none" stroke="${p.line}" stroke-width="1"/>`;
  return svg(
    w,
    h,
    `<rect width="${w}" height="${h}" fill="${p.bg}"/><rect width="${w}" height="${h}" fill="url(#pt)"/>`,
    `<pattern id="pt" width="${cell}" height="${cell}" patternUnits="userSpaceOnUse">${tile}</pattern>`,
  );
}

export function floorplan(rooms, ink = '#1d1f24', tint = '#c8a24a', w = 1200, h = 900) {
  const walls = rooms.map(([x, y, rw, rh]) => `<rect x="${x}" y="${y}" width="${rw}" height="${rh}"/>`).join('');
  const doors = rooms
    .filter((r) => r[4])
    .map(
      ([x, y, rw]) =>
        `<path d="M${x + rw / 2 - 30} ${y} a40 40 0 0 1 40 40" fill="none" stroke="#9a8a6a" stroke-width="2"/>`,
    )
    .join('');
  const fills = rooms
    .filter((r) => r[5])
    .map(([x, y, rw, rh]) => `<rect x="${x + 8}" y="${y + 8}" width="${rw - 16}" height="${rh - 16}"/>`)
    .join('');
  return svg(
    w,
    h,
    `<rect width="${w}" height="${h}" fill="#faf8f4"/><g fill="#fff" stroke="${ink}" stroke-width="8">${walls}</g>${doors}<g fill="${tint}" opacity=".18">${fills}</g>`,
  );
}

export const PLANS = {
  '1br': [
    [120, 120, 560, 400, 0, 1],
    [680, 120, 400, 400, 1],
    [120, 520, 420, 260, 1],
    [540, 520, 540, 260],
  ],
  '2br': [
    [100, 100, 600, 420, 0, 1],
    [700, 100, 400, 300, 1],
    [700, 400, 400, 400, 1],
    [100, 520, 300, 280, 1],
    [400, 520, 300, 280, 1],
  ],
  '3br': [
    [80, 80, 620, 440, 0, 1],
    [700, 80, 420, 260, 1],
    [700, 340, 420, 240, 1],
    [700, 580, 420, 240, 1],
    [80, 520, 320, 300, 1],
    [400, 520, 300, 300],
  ],
  townhouse: [
    [80, 80, 520, 360, 0, 1],
    [600, 80, 520, 360, 1],
    [80, 440, 360, 380, 1],
    [440, 440, 340, 380, 1],
    [780, 440, 340, 380, 1],
  ],
  villa: [
    [60, 60, 700, 420, 0, 1],
    [760, 60, 380, 300, 1],
    [760, 360, 380, 260, 1],
    [60, 480, 340, 360, 1],
    [400, 480, 360, 360, 1],
    [760, 620, 380, 220],
  ],
};

/**
 * Masterplan: rows of plots (percent coordinates) drawn on a site plan. Returns the SVG and the zones for
 * content (unit → polygon) so the overlay lines up with the art.
 */
export function masterplan(p, rows) {
  const W = 1600;
  const H = 1000;
  const sx = W / 100;
  const sy = H / 100;
  const zones = [];
  let plots = '';
  for (const row of rows) {
    for (let i = 0; i < row.count; i++) {
      const x = row.x + i * (row.w + row.gap);
      const unit = `${row.prefix}-${String(i + 1 + (row.start ?? 0)).padStart(2, '0')}`;
      zones.push({
        unit,
        polygon: `${r1(x)},${row.y} ${r1(x + row.w)},${row.y} ${r1(x + row.w)},${row.y + row.h} ${r1(x)},${row.y + row.h}`,
      });
      plots += `<rect x="${r1(x * sx)}" y="${row.y * sy}" width="${r1(row.w * sx)}" height="${row.h * sy}" rx="6" fill="${p.plot}" stroke="${p.plotLine}" stroke-width="2"/>`;
    }
  }
  const rand = rng(77);
  let trees = '';
  for (let i = 0; i < 60; i++)
    trees += `<circle cx="${r1(72 * sx + rand() * 24 * sx)}" cy="${r1(12 * sy + rand() * 74 * sy)}" r="${r1(10 + rand() * 14)}" fill="${p.tree}" opacity="${r1(0.5 + rand() * 0.4)}"/>`;
  const art = svg(
    W,
    H,
    `<rect width="${W}" height="${H}" fill="${p.ground}"/>
     <g stroke="${p.road}" stroke-width="38" fill="none" stroke-linecap="round"><path d="M${8 * sx} ${8 * sy}V${92 * sy}"/><path d="M${8 * sx} ${60 * sy}H${68 * sx}"/><path d="M${8 * sx} ${92 * sy}H${96 * sx}"/></g>
     <rect x="${72 * sx}" y="${10 * sy}" width="${24 * sx}" height="${78 * sy}" rx="40" fill="${p.park}"/>${trees}
     <ellipse cx="${84 * sx}" cy="${50 * sy}" rx="${6 * sx}" ry="${10 * sy}" fill="${p.water}"/>
     ${plots}`,
  );
  return { art, zones };
}

export function progressShot(w, h, p, seed, percent) {
  const s = scene(w, h, p, seed, { horizon: 0.84, hills: false });
  const floors = 14;
  const built = Math.max(1, Math.round((floors * percent) / 100));
  const x = w * 0.32;
  const bw = w * 0.36;
  const fh = (h * 0.62) / floors;
  let b = '';
  for (let f = 0; f < built; f++) {
    const y = s.hy - (f + 1) * fh;
    const done = f < built - 2;
    b += `<rect x="${r1(x)}" y="${r1(y)}" width="${r1(bw)}" height="${r1(fh - 3)}" fill="${done ? p.wall : 'none'}" stroke="${p.frame ?? '#555'}" stroke-width="3"/>`;
    if (done)
      b += `<rect x="${r1(x + 10)}" y="${r1(y + 6)}" width="${r1(bw - 20)}" height="${r1(fh - 15)}" fill="${p.glass}" opacity=".8"/>`;
  }
  const top = s.hy - built * fh;
  b += `<path d="M${r1(x + bw + 60)} ${s.hy} V${r1(top - 140)} H${r1(x - 40)}" stroke="${p.accent}" stroke-width="10" fill="none"/><path d="M${r1(x + bw + 60)} ${r1(top - 140)} v60" stroke="${p.accent}" stroke-width="4"/>`;
  return svg(w, h, s.body + b, s.defs);
}

export function wordmark(text, color, accent, w = 320, h = 64, font = 'Georgia, serif') {
  return svg(
    w,
    h,
    `<rect x="0" y="16" width="32" height="32" rx="6" fill="none" stroke="${accent}" stroke-width="3"/><path d="M8 40 L16 24 L24 40" stroke="${accent}" stroke-width="3" fill="none"/><text x="46" y="43" font-family="${font}" font-size="26" letter-spacing="1" fill="${color}">${text}</text>`,
  );
}

export function favicon(bg, accent) {
  return svg(
    64,
    64,
    `<rect width="64" height="64" rx="14" fill="${bg}"/><path d="M16 46 L32 16 L48 46" stroke="${accent}" stroke-width="6" fill="none" stroke-linejoin="round"/>`,
  );
}

export function pdf(title) {
  const text = `BT /F1 26 Tf 72 720 Td (${title}) Tj ET`;
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>',
    `<< /Length ${text.length} >>\nstream\n${text}\nendstream`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
  ];
  let body = '%PDF-1.4\n';
  const offsets = [];
  objects.forEach((o, i) => {
    offsets.push(body.length);
    body += `${i + 1} 0 obj\n${o}\nendobj\n`;
  });
  const xref = body.length;
  body += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${offsets.map((o) => `${String(o).padStart(10, '0')} 00000 n \n`).join('')}`;
  body += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(body, 'latin1');
}

// ---------- Content helpers ----------

const NAME = { name: 'name', kind: 'text', required: true, label: L('Full name', 'الاسم الكامل') };
const PHONE = {
  name: 'phone',
  kind: 'phone',
  required: true,
  label: L('Mobile', 'الجوال'),
  placeholder: L('+966 5x xxx xxxx', '‎+966 5x xxx xxxx'),
};
const EMAIL = { name: 'email', kind: 'email', label: L('Email', 'البريد الإلكتروني') };
const MESSAGE = { name: 'message', kind: 'textarea', label: L('Message', 'الرسالة') };

/** The standard forms of a developer site. */
export function developerForms(brandEn, brandAr) {
  return {
    'register-interest': {
      purpose: 'register-interest',
      title: L('Register your interest', 'سجّل اهتمامك'),
      fields: [
        NAME,
        PHONE,
        EMAIL,
        { name: 'unit_type', kind: 'select', optionsFrom: 'units.types', label: L('Home type', 'نوع الوحدة') },
      ],
      submitLabel: L('Register', 'سجّل'),
      success: L(
        'Thank you. A sales advisor will call you shortly.',
        'شكراً لك. سيتواصل معك أحد مستشاري المبيعات قريباً.',
      ),
      consent: L(
        `I agree to be contacted about ${brandEn} projects.`,
        `أوافق على التواصل معي بخصوص مشاريع ${brandAr}.`,
      ),
      erp: { category: 'buyer', opportunity_stage: 'interested', tag: 'website' },
    },
    brochure: {
      purpose: 'brochure',
      title: L('Get the brochure', 'احصل على الكتيّب'),
      intro: L('Leave your details and the download starts straight away.', 'اترك بياناتك ويبدأ التحميل مباشرة.'),
      fields: [NAME, PHONE],
      submitLabel: L('Get the brochure', 'احصل على الكتيّب'),
      success: L('Thank you, your brochure is ready.', 'شكراً لك، الكتيّب جاهز للتحميل.'),
      erp: { category: 'buyer', opportunity_stage: 'new', tag: 'brochure' },
    },
    contact: {
      purpose: 'contact',
      title: L('Send a message', 'أرسل رسالة'),
      fields: [
        NAME,
        PHONE,
        EMAIL,
        { name: 'project', kind: 'select', optionsFrom: 'projects', label: L('Project', 'المشروع') },
        MESSAGE,
      ],
      submitLabel: L('Send', 'إرسال'),
      success: L('Thanks, your message has been sent.', 'شكراً، تم إرسال رسالتك.'),
      erp: { category: 'buyer', opportunity_stage: 'new', tag: 'contact' },
    },
  };
}

/** The standard forms of an agent site. */
export function agentForms() {
  return {
    viewing: {
      purpose: 'viewing',
      title: L('Book a viewing', 'احجز معاينة'),
      intro: L('Pick a day and we will confirm a time with you.', 'اختر اليوم المناسب وسنؤكد معك الموعد.'),
      fields: [NAME, PHONE, { name: 'date', kind: 'date', label: L('Preferred day', 'اليوم المفضل') }],
      submitLabel: L('Request viewing', 'اطلب المعاينة'),
      success: L('Thank you. We will call you to confirm the viewing.', 'شكراً لك. سنتصل بك لتأكيد موعد المعاينة.'),
      erp: { category: 'buyer', opportunity_stage: 'hot', tag: 'viewing' },
    },
    valuation: {
      purpose: 'valuation',
      title: L('Free valuation', 'تقييم مجاني'),
      intro: L(
        'Thinking of selling or letting? Get a market valuation within 48 hours.',
        'تفكر في البيع أو التأجير؟ احصل على تقييم للسوق خلال 48 ساعة.',
      ),
      fields: [
        NAME,
        PHONE,
        { name: 'type', kind: 'select', optionsFrom: 'properties.types', label: L('Property type', 'نوع العقار') },
        { name: 'city', kind: 'select', optionsFrom: 'properties.cities', label: L('City', 'المدينة') },
        MESSAGE,
      ],
      submitLabel: L('Request valuation', 'اطلب التقييم'),
      success: L('Thank you. Your valuation request has been received.', 'شكراً لك. تم استلام طلب التقييم.'),
      erp: { category: 'owner', opportunity_stage: 'new', tag: 'valuation' },
    },
    contact: {
      purpose: 'contact',
      title: L('Send a message', 'أرسل رسالة'),
      fields: [NAME, PHONE, EMAIL, MESSAGE],
      submitLabel: L('Send', 'إرسال'),
      success: L('Thanks, your message has been sent.', 'شكراً، تم إرسال رسالتك.'),
      erp: { category: 'buyer', opportunity_stage: 'new', tag: 'contact' },
    },
  };
}

/** A list of number stats for the stats section. */
export const stat = (value, suffix, en, ar) => ({ value, suffix, label: L(en, ar) });

/** Units for a project from masterplan zones: each zone prefix maps to a unit type, price and area. */
export function unitsFromZones(zones, types, seed = 5) {
  const rand = rng(seed);
  const statuses = ['available', 'available', 'available', 'reserved', 'sold', 'available', 'sold'];
  return zones.map((zone, i) => {
    const prefix = zone.unit.split('-')[0];
    const spec = types[prefix];
    return {
      id: zone.unit,
      type: spec.type,
      area_sqm: spec.area + Math.round(rand() * 20),
      price_sar: Math.round((spec.price + rand() * spec.price * 0.06) / 5000) * 5000,
      status: statuses[(i * 3 + seed) % statuses.length],
      ...(spec.floorplan ? { floorplan: spec.floorplan } : {}),
    };
  });
}

/** Two common Saudi off-plan payment plans. */
export const PAYMENT_PLANS = [
  {
    name: L('10 / 50 / 40', '10 / 50 / 40'),
    milestones: [
      { label: L('On booking', 'عند الحجز'), percent: 10 },
      { label: L('Structure complete', 'اكتمال الهيكل'), percent: 25 },
      { label: L('Facade complete', 'اكتمال الواجهات'), percent: 25 },
      { label: L('On handover', 'عند التسليم'), percent: 40 },
    ],
  },
  {
    name: L('Post-handover 30 / 70', 'بعد التسليم 30 / 70'),
    milestones: [
      { label: L('On booking', 'عند الحجز'), percent: 10 },
      { label: L('During construction', 'أثناء البناء'), percent: 20 },
      { label: L('On handover', 'عند التسليم'), percent: 30 },
      { label: L('12 months after handover', 'بعد 12 شهراً من التسليم'), percent: 40 },
    ],
  },
];

export const link = (en, ar, href) => ({ label: L(en, ar), href });

/**
 * Nine fictional listings for an agent demo, with original art. `place` gives the city and four districts;
 * `p` the palette; `prefix` the media folder. Two are sold and one is let, for the sold portfolio.
 */
export function agentListings(out, p, place, seed = 100) {
  const d = place.districts;
  const specs = [
    [
      'villa',
      'sale',
      'available',
      'house:najdi',
      4850000,
      6,
      7,
      520,
      d[0],
      ['pool', 'majlis', 'maid_room', 'driver_room', 'garden', 'central_ac'],
      true,
      L('Courtyard villa with private pool', 'فيلا بفناء ومسبح خاص'),
      L(
        'A calm, light-filled villa arranged around a planted courtyard, with a separate guest majlis and a private pool.',
        'فيلا هادئة ومضيئة حول فناء مزروع، مع مجلس ضيوف مستقل ومسبح خاص.',
      ),
    ],
    [
      'apartment',
      'sale',
      'available',
      'towers',
      1650000,
      3,
      3,
      185,
      d[1],
      ['elevator', 'balcony', 'parking', 'security', 'city_view'],
      true,
      L('High-floor apartment with city views', 'شقة في دور مرتفع بإطلالة على المدينة'),
      L(
        'Three bedrooms on the 14th floor, open-plan living and a wide balcony facing the skyline.',
        'ثلاث غرف نوم في الدور الرابع عشر، ومعيشة مفتوحة وشرفة واسعة تطل على الأفق.',
      ),
    ],
    [
      'townhouse',
      'sale',
      'reserved',
      'house:modern',
      2350000,
      4,
      5,
      310,
      d[2],
      ['roof', 'maid_room', 'parking', 'smart_home'],
      false,
      L('Corner townhouse near the park', 'تاون هاوس زاوية بجوار الحديقة'),
      L(
        'A corner townhouse with a roof terrace, a two-car garage and a short walk to the neighbourhood park.',
        'تاون هاوس على زاوية بسطح خاص ومرآب لسيارتين وعلى بعد خطوات من حديقة الحي.',
      ),
    ],
    [
      'penthouse',
      'sale',
      'available',
      'interior:living',
      6900000,
      4,
      5,
      420,
      d[1],
      ['roof', 'pool', 'elevator', 'smart_home', 'city_view'],
      true,
      L('Duplex penthouse with roof pool', 'بنتهاوس دوبلكس بمسبح على السطح'),
      L(
        'Two floors, double-height living room and a private roof with a plunge pool.',
        'دوران وصالة بارتفاع مزدوج وسطح خاص بمسبح صغير.',
      ),
    ],
    [
      'apartment',
      'rent',
      'available',
      'interior:bedroom',
      95000,
      2,
      2,
      140,
      d[3],
      ['furnished', 'elevator', 'gym', 'security'],
      false,
      L('Furnished two-bedroom apartment', 'شقة مفروشة بغرفتي نوم'),
      L(
        'Move-in ready with new furniture, a gym in the building and 24-hour security.',
        'جاهزة للسكن بأثاث جديد ونادٍ رياضي في المبنى وحراسة على مدار الساعة.',
      ),
    ],
    [
      'villa',
      'rent',
      'available',
      'house:coastal',
      220000,
      5,
      6,
      450,
      d[2],
      ['garden', 'pool', 'annex', 'maid_room'],
      false,
      L('Family villa with garden and annex', 'فيلا عائلية بحديقة وملحق'),
      L(
        'Five bedrooms, a landscaped garden, a pool and a separate annex for guests or staff.',
        'خمس غرف نوم وحديقة منسقة ومسبح وملحق مستقل للضيوف أو العاملين.',
      ),
    ],
    [
      'land',
      'sale',
      'available',
      'house:najdi',
      3100000,
      0,
      0,
      900,
      d[3],
      [],
      false,
      L('Residential plot on a 30 m street', 'أرض سكنية على شارع 30 م'),
      L(
        'A north-facing residential plot of 900 m² on a 30-metre street, ready for permits.',
        'أرض سكنية شمالية بمساحة 900 م² على شارع بعرض 30 متراً وجاهزة للتراخيص.',
      ),
    ],
    [
      'villa',
      'sale',
      'sold',
      'house:modern',
      3950000,
      5,
      6,
      480,
      d[0],
      ['pool', 'majlis', 'garden'],
      false,
      L('Modern villa near the boulevard', 'فيلا عصرية قرب الممشى'),
      L('Sold in 21 days at asking price.', 'بيعت خلال 21 يوماً بالسعر المطلوب.'),
    ],
    [
      'duplex',
      'rent',
      'rented',
      'interior:majlis',
      130000,
      4,
      4,
      260,
      d[1],
      ['majlis', 'parking'],
      false,
      L('Duplex with formal majlis', 'دوبلكس بمجلس رسمي'),
      L('Let to a family in one week.', 'أُجّرت لعائلة خلال أسبوع.'),
    ],
  ];
  return specs.map(
    ([type, purpose, status, art, price, beds, baths, area, district, features, featured, title, description], i) => {
      const slug = `${type}-${district.en.toLowerCase().replace(/[^a-z]+/g, '-')}-${i + 1}`;
      const [kind, variant] = art.split(':');
      const draw = (s, v = variant) =>
        kind === 'towers'
          ? towers(1600, 1000, p, s, 3)
          : kind === 'interior'
            ? interior(1600, 1000, p, s, v)
            : house(1600, 1000, p, s, v);
      const gallery = [
        out.save(`listings/${slug}/1.svg`, draw(seed + i * 10)),
        out.save(
          `listings/${slug}/2.svg`,
          interior(1600, 1000, p, seed + i * 10 + 1, ['living', 'majlis', 'bedroom', 'kitchen'][i % 4]),
        ),
        out.save(
          `listings/${slug}/3.svg`,
          interior(1600, 1000, p, seed + i * 10 + 2, ['bedroom', 'kitchen', 'pool', 'living'][i % 4]),
        ),
        out.save(
          `listings/${slug}/4.svg`,
          interior(1600, 1000, p, seed + i * 10 + 3, ['kitchen', 'living', 'majlis', 'bedroom'][i % 4]),
        ),
        out.save(`listings/${slug}/5.svg`, draw(seed + i * 10 + 4)),
      ];
      const plan =
        type === 'land'
          ? null
          : type === 'apartment'
            ? beds > 2
              ? '3br'
              : '2br'
            : type === 'townhouse'
              ? 'townhouse'
              : 'villa';
      return {
        property_id: 1001 + i,
        slug,
        title,
        description,
        purpose,
        price_sar: price,
        rent_period: purpose === 'rent' ? 'yearly' : null,
        type,
        status,
        city: place.city,
        district,
        bedrooms: beds,
        bathrooms: baths,
        area_sqm: area,
        ...(type === 'land' ? { land_area_sqm: area } : {}),
        ...(type === 'villa' ? { land_area_sqm: Math.round(area * 1.4), garage: 2 } : {}),
        features,
        geo: { lat: place.geo[0] + ((i % 3) - 1) * 0.012, lng: place.geo[1] + ((i % 4) - 1.5) * 0.015 },
        gallery: type === 'land' ? gallery.slice(0, 1) : gallery,
        floorplans: plan ? [out.save(`plans/${plan}.svg`, floorplan(PLANS[plan], '#1d1f24', p.accent))] : [],
        featured,
      };
    },
  );
}

/**
 * Three projects for a developer demo: the first is complete (masterplan, units, plans, progress, brochure),
 * the other two lighter. `t` carries each project's names and texts; `art` picks how covers are drawn.
 */
export function developerProjects(out, p, t, art = { main: 'house:modern', second: 'towers', third: 'house:najdi' }) {
  const draw = (spec, seed, w = 1600, h = 1000) => {
    const [kind, variant] = spec.split(':');
    return kind === 'towers' ? towers(w, h, p, seed, 3) : house(w, h, p, seed, variant);
  };
  for (const [key, rooms] of Object.entries(PLANS)) out.save(`plans/${key}.svg`, floorplan(rooms, '#1d1f24', p.accent));
  const mp = masterplan(p.site, [
    { prefix: 'TH', x: 14, y: 12, w: 7, h: 18, gap: 1.5, count: 6 },
    { prefix: 'TH', x: 14, y: 34, w: 7, h: 18, gap: 1.5, count: 6, start: 6 },
    { prefix: 'V', x: 14, y: 66, w: 12, h: 22, gap: 2, count: 4 },
  ]);
  const [a, b, c] = t;
  const slug = a.slug;
  const gallery = ['living', 'majlis', 'kitchen', 'bedroom', 'pool'].map((v, i) =>
    out.save(`${slug}/${v}.svg`, interior(1600, 1000, p, 210 + i, v)),
  );
  const progress = [14, 41, 66].map((pc, i) =>
    out.save(`${slug}/progress-${i + 1}.svg`, progressShot(1600, 1000, p, 230 + i, pc)),
  );
  out.save(`${slug}/brochure-en.pdf`, pdf(`${a.name.en} - Brochure (demo)`));
  out.save(`${slug}/brochure-ar.pdf`, pdf(`${a.name.en} - Arabic brochure (demo)`));
  return [
    {
      slug,
      name: a.name,
      summary: a.summary,
      description: a.description,
      status: 'under-construction',
      city: a.city,
      district: a.district,
      geo: a.geo,
      handover: '2027-Q4',
      cover: out.save(`${slug}/cover.svg`, draw(art.main, 201)),
      gallery,
      starting_price_sar: 1950000,
      unitTypes: [
        { id: 'th', label: L('Townhouse', 'تاون هاوس'), bedrooms: 4, floorplan: 'media/plans/townhouse.svg' },
        { id: 'villa', label: L('Villa', 'فيلا'), bedrooms: 5, floorplan: 'media/plans/villa.svg' },
      ],
      units: unitsFromZones(mp.zones, {
        TH: { type: 'th', area: 290, price: 1950000, floorplan: 'media/plans/townhouse.svg' },
        V: { type: 'villa', area: 420, price: 3350000, floorplan: 'media/plans/villa.svg' },
      }),
      masterplan: { image: out.save(`${slug}/masterplan.svg`, mp.art), zones: mp.zones },
      paymentPlans: PAYMENT_PLANS,
      progress: [
        {
          date: '2026-02',
          percent: 14,
          caption: L('Excavation and foundations', 'الحفر والقواعد'),
          media: [progress[0]],
        },
        { date: '2026-07', percent: 41, caption: L('Structures rising', 'ارتفاع الهياكل'), media: [progress[1]] },
        {
          date: '2026-11',
          percent: 66,
          caption: L('Facades and landscaping', 'الواجهات وتنسيق المواقع'),
          media: [progress[2]],
        },
      ],
      brochures: [
        {
          label: L(`${a.name.en} brochure`, `كتيّب ${a.name.ar}`),
          file: { en: `media/${slug}/brochure-en.pdf`, ar: `media/${slug}/brochure-ar.pdf` },
          gated: true,
        },
      ],
      amenities: ['park', 'pool', 'gym', 'mosque', 'kids', 'security'],
    },
    {
      slug: b.slug,
      name: b.name,
      summary: b.summary,
      description: b.description,
      status: 'launching',
      city: b.city,
      district: b.district,
      handover: '2028-Q3',
      cover: out.save(`${b.slug}/cover.svg`, draw(art.second, 202)),
      starting_price_sar: 1250000,
      amenities: ['gym', 'pool', 'concierge'],
    },
    {
      slug: c.slug,
      name: c.name,
      summary: c.summary,
      description: c.description,
      status: 'delivered',
      city: c.city,
      district: c.district,
      handover: '2025-Q2',
      cover: out.save(`${c.slug}/cover.svg`, draw(art.third, 203)),
      amenities: ['park', 'parking', 'security'],
    },
  ];
}

/** The pages every developer demo shares; `x` adds design-specific sections and texts. */
export function developerProjectPage() {
  return {
    sections: [
      {
        uid: 'project-hero',
        type: 'project-hero',
        data: { cta: link('Register interest', 'سجّل اهتمامك', '#register'), showBrochure: true },
      },
      {
        uid: 'overview',
        type: 'project-overview',
        data: { eyebrow: L('Overview', 'نظرة عامة'), title: L('About the project', 'عن المشروع'), showAmenities: true },
      },
      {
        uid: 'gallery',
        type: 'project-gallery',
        data: { eyebrow: L('Gallery', 'المعرض'), title: L('Inside the homes', 'من داخل المنازل') },
      },
      {
        uid: 'masterplan',
        type: 'masterplan',
        data: {
          eyebrow: L('Masterplan', 'المخطط العام'),
          title: L('Choose your plot', 'اختر قطعتك'),
          intro: L('Select a plot to see its status and register interest.', 'اختر قطعة لترى حالتها وتسجّل اهتمامك.'),
          showLegend: true,
        },
      },
      {
        uid: 'residences',
        type: 'unit-types',
        data: {
          eyebrow: L('Homes', 'المنازل'),
          title: L('Townhouses and villas', 'تاون هاوس وفلل'),
          showUnitsTable: true,
        },
      },
      {
        uid: 'payment',
        type: 'payment-plan',
        data: {
          eyebrow: L('Payment plans', 'خطط الدفع'),
          title: L('Pay as it rises', 'ادفع مع تقدم البناء'),
          note: L('Escrow-protected under Wafi regulations.', 'محمية بحساب ضمان وفق أنظمة وافي.'),
        },
      },
      {
        uid: 'progress',
        type: 'construction-progress',
        data: { eyebrow: L('Construction', 'الإنشاء'), title: L('Progress on site', 'سير العمل في الموقع') },
      },
      {
        uid: 'brochure',
        type: 'brochures',
        data: {
          eyebrow: L('Brochure', 'الكتيّب'),
          title: L('Take the details home', 'خذ التفاصيل معك'),
          form: 'brochure',
        },
      },
      {
        uid: 'register',
        type: 'lead-form',
        data: { title: L('Reserve your home', 'احجز منزلك'), form: 'register-interest', showContact: true },
      },
    ],
  };
}

/** Site config shell shared by the demos. */
export function siteConfig({
  id,
  template,
  category,
  brand,
  tagline,
  logo,
  logoDark,
  faviconRef,
  email,
  address,
  seo,
  ogImage,
  forms,
  pages,
  profile,
  fal,
  cr,
}) {
  return {
    schemaVersion: 1,
    site: {
      id,
      category,
      template: { id: template, version: '1.0.0' },
      languages: { default: 'ar', enabled: ['ar', 'en'], digits: 'latn' },
      domain: null,
    },
    brand: {
      name: brand,
      tagline,
      logo: { light: logo, dark: logoDark },
      favicon: faviconRef,
      contact: {
        phone: '+966500000000',
        whatsapp: '+966500000000',
        email,
        address,
        hours: L('Sat–Thu, 10am–10pm', 'السبت–الخميس، 10 ص – 10 م'),
        social: {
          instagram: `https://instagram.com/${id}.example`,
          x: `https://x.com/${id.replace(/-/g, '_')}_example`,
        },
      },
      licenses: { ...(fal ? { fal } : {}), ...(cr ? { cr } : {}) },
      ...(profile ? { profile } : {}),
    },
    seo: { ...seo, ogImage },
    forms,
    pages,
  };
}

/** Pages every agent demo shares: listings, property and contact, plus a FAQ section. */
export function agentPages({
  image,
  listingsTitle,
  contactTitle,
  mortgage = { price: 3000000, down: 25, rate: 5.5, years: 25 },
}) {
  return {
    listings: {
      sections: [
        {
          uid: 'listings-hero',
          type: 'page-hero',
          data: { eyebrow: L('Properties', 'العقارات'), title: listingsTitle, image },
        },
        {
          uid: 'results',
          type: 'listings-grid',
          data: { title: L('Search the listings', 'ابحث في العقارات'), source: {}, filters: true, layout: 'grid' },
        },
        { uid: 'mortgage', type: 'mortgage', data: { title: L('Estimate your payment', 'احسب قسطك'), ...mortgage } },
      ],
    },
    property: {
      sections: [
        { uid: 'property-hero', type: 'property-hero', data: {} },
        { uid: 'details', type: 'property-details', data: { form: 'viewing', showMap: true } },
        {
          uid: 'mortgage',
          type: 'mortgage',
          data: { title: L('Finance this home', 'موّل هذا المنزل'), ...mortgage, down: 30, years: 20 },
        },
        {
          uid: 'similar',
          type: 'listings-grid',
          data: {
            eyebrow: L('More homes', 'منازل أخرى'),
            title: L('You may also like', 'قد يعجبك أيضاً'),
            source: { filter: { status: 'available' }, sort: 'featured', limit: 3 },
            layout: 'grid',
          },
        },
      ],
    },
    contact: {
      sections: [
        {
          uid: 'contact-hero',
          type: 'page-hero',
          data: { eyebrow: L('Contact', 'تواصل'), title: contactTitle, image },
        },
        { uid: 'contact-details', type: 'contact-details', data: {} },
        {
          uid: 'valuation',
          type: 'lead-form',
          data: {
            eyebrow: L('Selling or letting?', 'تبيع أو تؤجر؟'),
            title: L('Request a free valuation', 'اطلب تقييماً مجانياً'),
            form: 'valuation',
            showContact: true,
          },
        },
      ],
    },
  };
}

export function agentFaq(uid = 'faq') {
  return {
    uid,
    type: 'faq',
    data: {
      eyebrow: L('Questions', 'أسئلة'),
      title: L('Before you call', 'قبل أن تتصل'),
      items: [
        {
          question: L('Are you licensed?', 'هل أنتم مرخصون؟'),
          answer: L(
            'Yes. Our FAL licence number is shown at the foot of every page.',
            'نعم، رقم رخصة فال ظاهر في أسفل كل صفحة.',
          ),
        },
        {
          question: L('What does a valuation cost?', 'كم تكلفة التقييم؟'),
          answer: L(
            'Nothing. We visit, compare recent sales nearby and send a written estimate.',
            'لا شيء. نزور العقار ونقارن الصفقات القريبة ونرسل تقديراً مكتوباً.',
          ),
        },
        {
          question: L('Can I view in the evening?', 'هل يمكن المعاينة مساءً؟'),
          answer: L(
            'Yes, viewings run until 10pm, weekends included.',
            'نعم، المعاينات حتى العاشرة مساءً، بما في ذلك عطلة نهاية الأسبوع.',
          ),
        },
      ],
    },
  };
}

/** The `use` list of shared sections for agent designs. */
export const AGENT_USE = [
  'property-search',
  'listings-grid',
  'agent-bio',
  'sold-portfolio',
  'testimonials',
  'mortgage',
  'viewing-cta',
  'stats',
  'faq',
  'page-hero',
  'property-hero',
  'property-details',
  'contact-details',
  'lead-form',
  'rich-text',
  'cta-banner',
  'about-split',
];
