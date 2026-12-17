// Generates the dev-skyline demo media (original SVG artwork + small PDF brochures).
// Deterministic: same output on every run. Run: node packages/templates/dev-skyline/demo/make-media.mjs
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const out = join(dirname(fileURLToPath(import.meta.url)), 'media');
mkdirSync(out, { recursive: true });
const save = (name, content) => {
  mkdirSync(dirname(join(out, name)), { recursive: true });
  writeFileSync(join(out, name), content.replace(/\n\s*/g, '\n').trim() + '\n');
};

function rng(seed) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const r1 = (n) => Math.round(n * 10) / 10;

const svg = (w, h, body, defs = '') =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}">${defs ? `<defs>${defs}</defs>` : ''}${body}</svg>`;

const PALETTES = {
  night: ['#05070d', '#0b1222', '#18203a', '#3a2c3a', '#c8a24a'],
  dusk: ['#070b16', '#10203a', '#1d3d5c', '#4f6f86', '#e8c27a'],
  rose: ['#0b0a12', '#1e1530', '#4a2a44', '#a0605e', '#f0c48a'],
  teal: ['#04090d', '#0a1d26', '#123a46', '#2f6a6e', '#d9b46a'],
};

function sky(w, h, palette, seed, stars = true) {
  const [a, b, c, d, glow] = PALETTES[palette];
  const rand = rng(seed);
  let dots = '';
  if (stars) {
    for (let i = 0; i < 90; i++) {
      dots += `<circle cx="${r1(rand() * w)}" cy="${r1(rand() * h * 0.55)}" r="${r1(0.4 + rand() * 1.1)}" fill="#fff" opacity="${r1(0.15 + rand() * 0.55)}"/>`;
    }
  }
  return {
    defs: `<linearGradient id="sky-${seed}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${a}"/><stop offset=".45" stop-color="${b}"/><stop offset=".75" stop-color="${c}"/><stop offset="1" stop-color="${d}"/></linearGradient>
      <radialGradient id="glow-${seed}" cx=".62" cy="1" r=".75"><stop offset="0" stop-color="${glow}" stop-opacity=".55"/><stop offset=".45" stop-color="${glow}" stop-opacity=".12"/><stop offset="1" stop-color="${glow}" stop-opacity="0"/></radialGradient>`,
    body: `<rect width="${w}" height="${h}" fill="url(#sky-${seed})"/><rect width="${w}" height="${h}" fill="url(#glow-${seed})"/>${dots}`,
  };
}

/** Distant skyline: blocks with a few lit windows. */
function city(w, h, base, seed, color = '#0a1020', maxH = 0.32, lit = '#e6c070') {
  const rand = rng(seed);
  let x = -20;
  let shapes = '';
  let windows = '';
  while (x < w + 20) {
    const bw = 30 + rand() * 90;
    const bh = h * (0.06 + rand() * maxH);
    const top = base - bh;
    if (rand() > 0.82) {
      shapes += `<path d="M${r1(x)} ${r1(base)}V${r1(top + 30)}L${r1(x + bw / 2)} ${r1(top)}L${r1(x + bw)} ${r1(top + 30)}V${r1(base)}Z"/>`;
    } else {
      shapes += `<rect x="${r1(x)}" y="${r1(top)}" width="${r1(bw)}" height="${r1(bh + 2)}"/>`;
      if (rand() > 0.7) shapes += `<rect x="${r1(x + bw / 2 - 1)}" y="${r1(top - 40)}" width="2" height="40"/>`;
    }
    for (let i = 0; i < bh / 18; i++) {
      if (rand() > 0.86)
        windows += `<rect x="${r1(x + 6 + rand() * (bw - 14))}" y="${r1(top + 10 + i * 18)}" width="5" height="7" opacity="${r1(0.3 + rand() * 0.6)}"/>`;
    }
    x += bw + rand() * 6;
  }
  return `<g fill="${color}">${shapes}</g><g fill="${lit}">${windows}</g>`;
}

/** Glass tower with gold mullions and a reflection band. */
function tower(id, x, y, w, h, opts = {}) {
  const { crown = 'slant', tint = ['#22324f', '#0c1424'], line = '#c8a24a', floors = Math.round(h / 26) } = opts;
  const top =
    crown === 'slant'
      ? `M${x} ${y + 60}L${x + w} ${y}`
      : crown === 'flat'
        ? `M${x} ${y}L${x + w} ${y}`
        : `M${x} ${y + 40}Q${x + w / 2} ${y - 30} ${x + w} ${y + 40}`;
  const body = `${top}V${y + h}H${x}Z`;
  let mull = '';
  for (let i = 1; i < 6; i++)
    mull += `<line x1="${r1(x + (w * i) / 6)}" y1="${y + (crown === 'slant' ? 60 - (60 * i) / 6 : 40)}" x2="${r1(x + (w * i) / 6)}" y2="${y + h}"/>`;
  for (let i = 1; i < floors; i++)
    mull += `<line x1="${x}" y1="${r1(y + 70 + (i * (h - 70)) / floors)}" x2="${x + w}" y2="${r1(y + 70 + (i * (h - 70)) / floors)}" opacity=".45"/>`;
  return {
    defs: `<linearGradient id="t-${id}" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="${tint[1]}"/><stop offset=".55" stop-color="${tint[0]}"/><stop offset="1" stop-color="${tint[1]}"/></linearGradient>
      <linearGradient id="r-${id}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset=".5" stop-color="#fff" stop-opacity=".16"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>
      <clipPath id="c-${id}"><path d="${body}"/></clipPath>`,
    body: `<path d="${body}" fill="url(#t-${id})"/><g clip-path="url(#c-${id})"><rect x="${x - w}" y="${y}" width="${w * 0.7}" height="${h}" fill="url(#r-${id})" transform="skewX(-18)"/><g stroke="${line}" stroke-width="1" opacity=".35">${mull}</g></g><path d="${top}" stroke="${line}" stroke-width="2.5" fill="none"/><line x1="${x}" y1="${y + (crown === 'slant' ? 60 : crown === 'flat' ? 0 : 40)}" x2="${x}" y2="${y + h}" stroke="${line}" stroke-opacity=".6"/>`,
  };
}

function compose(w, h, parts) {
  return svg(
    w,
    h,
    parts.map((p) => (typeof p === 'string' ? p : p.body)).join(''),
    parts.map((p) => (typeof p === 'string' ? '' : p.defs || '')).join(''),
  );
}

const fade = (w, h, color, id, from = 0.55) => ({
  defs: `<linearGradient id="fade-${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="${from}" stop-color="${color}" stop-opacity="0"/><stop offset="1" stop-color="${color}"/></linearGradient>`,
  body: `<rect width="${w}" height="${h}" fill="url(#fade-${id})"/>`,
});

// ---------- Hero layers (parallax) ----------
{
  const W = 1920;
  const H = 1200;
  save('hero-sky.svg', compose(W, H, [sky(W, H, 'night', 11)]));
  save('hero-city.svg', svg(W, H, city(W, H, H * 0.9, 12, '#0b1324', 0.3) + city(W, H, H, 13, '#080d19', 0.22)));
  const t1 = tower('h1', 1180, 210, 230, 1000, { crown: 'slant' });
  const t2 = tower('h2', 1440, 430, 170, 800, { crown: 'flat', tint: ['#1a2740', '#0a111e'] });
  const t3 = tower('h3', 980, 520, 150, 700, { crown: 'arc', tint: ['#1c2a44', '#0a111e'] });
  save('hero-towers.svg', compose(W, H, [t3, t1, t2, fade(W, H, '#0e1116', 'ht', 0.7)]));
}

// ---------- Project covers and galleries ----------
const PROJECTS = [
  {
    slug: 'noor-heights',
    palette: 'night',
    seed: 21,
    towers: [
      [620, 180, 220, 900, 'slant'],
      [880, 320, 190, 760, 'slant'],
    ],
  },
  { slug: 'azure-residences', palette: 'dusk', seed: 31, towers: [[700, 260, 300, 820, 'arc']] },
  {
    slug: 'the-crest',
    palette: 'rose',
    seed: 41,
    towers: [
      [560, 420, 240, 600, 'flat'],
      [800, 300, 200, 720, 'flat'],
      [1000, 460, 220, 560, 'flat'],
    ],
  },
];
for (const p of PROJECTS) {
  const W = 1600;
  const H = 1000;
  const parts = [sky(W, H, p.palette, p.seed), city(W, H, H * 0.92, p.seed + 1, '#0a1120', 0.28)];
  p.towers.forEach(([x, y, w, h, crown], i) => parts.push(tower(`${p.slug}-${i}`, x, y, w, h, { crown })));
  parts.push(fade(W, H, '#0e1116', p.slug, 0.75));
  save(`${p.slug}/cover.svg`, compose(W, H, parts));
}

/** Interior: floor, ceiling, a wide window onto the skyline, furniture blocks. */
function interior(name, palette, seed, variant) {
  const W = 1600;
  const H = 1000;
  const view = sky(W, H, palette, seed, false);
  const wall = variant === 'lobby' ? '#1b1d22' : '#e9e3d8';
  const floor = variant === 'lobby' ? '#2a2620' : '#b89a72';
  const furniture =
    variant === 'living'
      ? `<rect x="420" y="700" width="560" height="110" rx="24" fill="#3a3f4a"/><rect x="440" y="640" width="520" height="90" rx="30" fill="#4a505c"/><rect x="1040" y="760" width="220" height="40" rx="8" fill="#c8a24a"/><rect x="1100" y="800" width="10" height="80" fill="#8a7040"/>`
      : variant === 'pool'
        ? `<rect x="0" y="740" width="1600" height="260" fill="#1d5b6a"/><path d="M0 760 Q400 730 800 760 T1600 760" stroke="#9fe0e8" stroke-opacity=".4" fill="none" stroke-width="3"/><rect x="200" y="690" width="260" height="40" rx="10" fill="#efe7da"/><rect x="520" y="690" width="260" height="40" rx="10" fill="#efe7da"/>`
        : variant === 'lobby'
          ? `<rect x="700" y="640" width="200" height="220" fill="#c8a24a" opacity=".85"/><rect x="200" y="780" width="1200" height="8" fill="#c8a24a" opacity=".5"/><circle cx="800" cy="240" r="60" fill="#f4d58a" opacity=".55"/>`
          : `<rect x="300" y="720" width="640" height="120" rx="12" fill="#f3eee6"/><rect x="300" y="660" width="640" height="80" rx="20" fill="#dcd2c2"/><rect x="980" y="740" width="160" height="100" rx="8" fill="#8a7a66"/>`;
  return svg(
    W,
    H,
    `<rect width="${W}" height="${H}" fill="${wall}"/>
     <g><svg x="260" y="140" width="1080" height="520" viewBox="0 0 1600 1000" preserveAspectRatio="xMidYMid slice">${view.body}${city(1600, 1000, 1000, seed + 5, '#0a1020', 0.35)}</svg></g>
     <rect x="260" y="140" width="1080" height="520" fill="none" stroke="#2a2a2a" stroke-width="10"/>
     <line x1="800" y1="140" x2="800" y2="660" stroke="#2a2a2a" stroke-width="6"/>
     <polygon points="0,1000 1600,1000 1340,660 260,660" fill="${floor}"/>
     <polygon points="0,0 260,140 260,660 0,1000" fill="#000" opacity=".12"/>
     <polygon points="1600,0 1340,140 1340,660 1600,1000" fill="#000" opacity=".18"/>
     ${furniture}`,
    view.defs,
  );
}
const GALLERY = [
  ['noor-heights/living.svg', 'night', 51, 'living'],
  ['noor-heights/bedroom.svg', 'dusk', 52, 'bedroom'],
  ['noor-heights/pool.svg', 'teal', 53, 'pool'],
  ['noor-heights/lobby.svg', 'night', 54, 'lobby'],
];
for (const [name, palette, seed, variant] of GALLERY) save(name, interior(name, palette, seed, variant));

// ---------- Floor plans ----------
function floorplan(rooms, w = 1200, h = 900) {
  const walls = rooms.map(([x, y, rw, rh]) => `<rect x="${x}" y="${y}" width="${rw}" height="${rh}"/>`).join('');
  const doors = rooms
    .filter((r) => r[4])
    .map(
      ([x, y, rw]) =>
        `<path d="M${x + rw / 2 - 30} ${y} a40 40 0 0 1 40 40" fill="none" stroke="#9a8a6a" stroke-width="2"/>`,
    )
    .join('');
  return svg(
    w,
    h,
    `<rect width="${w}" height="${h}" fill="#faf8f4"/><g fill="#fff" stroke="#1d1f24" stroke-width="8">${walls}</g>${doors}<g fill="#c8a24a" opacity=".18">${rooms
      .filter((r) => r[5])
      .map(([x, y, rw, rh]) => `<rect x="${x + 8}" y="${y + 8}" width="${rw - 16}" height="${rh - 16}"/>`)
      .join('')}</g>`,
  );
}
save(
  'floorplans/2br.svg',
  floorplan([
    [100, 100, 600, 420, 0, 1],
    [700, 100, 400, 300, 1],
    [700, 400, 400, 400, 1],
    [100, 520, 300, 280, 1],
    [400, 520, 300, 280, 1],
  ]),
);
save(
  'floorplans/3br.svg',
  floorplan([
    [80, 80, 620, 440, 0, 1],
    [700, 80, 420, 260, 1],
    [700, 340, 420, 240, 1],
    [700, 580, 420, 240, 1],
    [80, 520, 320, 300, 1],
    [400, 520, 300, 300],
  ]),
);
save(
  'floorplans/townhouse.svg',
  floorplan([
    [80, 80, 520, 360, 0, 1],
    [600, 80, 520, 360, 1],
    [80, 440, 360, 380, 1],
    [440, 440, 340, 380, 1],
    [780, 440, 340, 380, 1],
  ]),
);
save(
  'floorplans/villa.svg',
  floorplan([
    [60, 60, 700, 420, 0, 1],
    [760, 60, 380, 300, 1],
    [760, 360, 380, 260, 1],
    [60, 480, 340, 360, 1],
    [400, 480, 360, 360, 1],
    [760, 620, 380, 220],
  ]),
);

// ---------- Masterplan (plots line up with the unit polygons in demo/site.json) ----------
export const PLOTS = [];
for (let i = 0; i < 6; i++)
  PLOTS.push({ unit: `T-${String(i + 1).padStart(2, '0')}`, x: 14 + i * 9, y: 14, w: 8, h: 18 });
for (let i = 0; i < 6; i++)
  PLOTS.push({ unit: `T-${String(i + 7).padStart(2, '0')}`, x: 14 + i * 9, y: 36, w: 8, h: 18 });
for (let i = 0; i < 4; i++) PLOTS.push({ unit: `V-0${i + 1}`, x: 14 + i * 13.5, y: 64, w: 12, h: 22 });
{
  const W = 1600;
  const H = 1000;
  const sx = W / 100;
  const sy = H / 100;
  let plots = '';
  for (const p of PLOTS)
    plots += `<rect x="${p.x * sx}" y="${p.y * sy}" width="${p.w * sx}" height="${p.h * sy}" rx="6" fill="#1a2233" stroke="#3a4560" stroke-width="2"/>`;
  const trees = (() => {
    const rand = rng(77);
    let t = '';
    for (let i = 0; i < 70; i++)
      t += `<circle cx="${r1(70 * sx + rand() * 26 * sx)}" cy="${r1(10 * sy + rand() * 78 * sy)}" r="${r1(10 + rand() * 14)}" fill="#1f4a3a" opacity="${r1(0.5 + rand() * 0.4)}"/>`;
    return t;
  })();
  save(
    'noor-heights/masterplan.svg',
    svg(
      W,
      H,
      `<rect width="${W}" height="${H}" fill="#0f141d"/>
       <g stroke="#2a3346" stroke-width="40" fill="none" stroke-linecap="round"><path d="M${8 * sx} ${10 * sy}V${92 * sy}"/><path d="M${8 * sx} ${60 * sy}H${68 * sx}"/><path d="M${8 * sx} ${92 * sy}H${96 * sx}"/></g>
       <g stroke="#c8a24a" stroke-opacity=".25" stroke-width="2" stroke-dasharray="14 18" fill="none"><path d="M${8 * sx} ${10 * sy}V${92 * sy}"/><path d="M${8 * sx} ${60 * sy}H${68 * sx}"/></g>
       <rect x="${70 * sx}" y="${10 * sy}" width="${26 * sx}" height="${78 * sy}" rx="40" fill="#14241f"/>${trees}
       <ellipse cx="${83 * sx}" cy="${50 * sy}" rx="${7 * sx}" ry="${10 * sy}" fill="#1d4f63" stroke="#3f8fa8" stroke-width="3"/>
       ${plots}`,
    ),
  );
}

// ---------- Construction progress ----------
function progressShot(percent, seed) {
  const W = 1600;
  const H = 1000;
  const s = sky(W, H, 'dusk', seed, false);
  const floors = 16;
  const built = Math.round((floors * percent) / 100);
  let frame = '';
  for (let i = 0; i < built; i++) {
    const y = 900 - (i + 1) * 40;
    frame += `<rect x="560" y="${y}" width="480" height="40" fill="${i < built - 2 ? '#3a4152' : 'none'}" stroke="#8a93a6" stroke-width="3"/>`;
    for (let c = 1; c < 6; c++)
      frame += `<line x1="${560 + c * 80}" y1="${y}" x2="${560 + c * 80}" y2="${y + 40}" stroke="#8a93a6" stroke-width="2"/>`;
  }
  const top = 900 - built * 40;
  const crane = `<g stroke="#e8b84a" stroke-width="6" fill="none"><path d="M1120 900V${top - 200}"/><path d="M820 ${top - 180}H1420"/><path d="M1120 ${top - 200}L1180 ${top - 180}M1120 ${top - 200}L1060 ${top - 180}"/><path d="M900 ${top - 180}V${top - 40}"/></g><rect x="880" y="${top - 40}" width="40" height="30" fill="#e8b84a"/>`;
  return svg(
    W,
    H,
    `${s.body}${city(W, H, 920, seed + 3, '#0c1526', 0.22)}<rect y="900" width="${W}" height="100" fill="#1a1712"/>${frame}${crane}`,
    s.defs,
  );
}
save('noor-heights/progress-1.svg', progressShot(12, 61));
save('noor-heights/progress-2.svg', progressShot(35, 62));
save('noor-heights/progress-3.svg', progressShot(58, 63));

// ---------- Brand ----------
const mark = (color) =>
  `<g fill="none" stroke="${color}" stroke-width="3"><path d="M18 52V14l14-8v46"/><path d="M32 52V20l14 6v26"/><path d="M8 52h48"/></g>`;
save(
  'logo-light.svg',
  svg(
    240,
    60,
    `${mark('#c8a24a')}<text x="70" y="40" font-family="Georgia, 'Times New Roman', serif" font-size="27" letter-spacing="7" fill="#f4f1ea">AURUM</text>`,
  ),
);
save(
  'logo-dark.svg',
  svg(
    240,
    60,
    `${mark('#a8832a')}<text x="70" y="40" font-family="Georgia, 'Times New Roman', serif" font-size="27" letter-spacing="7" fill="#14161c">AURUM</text>`,
  ),
);
save('favicon.svg', svg(64, 64, `<rect width="64" height="64" rx="14" fill="#0e1116"/>${mark('#c8a24a')}`));
{
  const W = 1200;
  const H = 630;
  const t = tower('og', 760, 110, 170, 560, { crown: 'slant' });
  save(
    'og.svg',
    compose(W, H, [
      sky(W, H, 'night', 81),
      city(W, H, H * 0.95, 82),
      t,
      `<g transform="translate(90 260) scale(2)">${mark('#c8a24a')}</g><text x="90" y="420" font-family="Georgia, serif" font-size="56" letter-spacing="14" fill="#f4f1ea">AURUM</text>`,
    ]),
  );
}
{
  const W = 1400;
  const H = 1600;
  const s = sky(W, H, 'teal', 91, false);
  const t = tower('about', 420, 160, 560, 1500, { crown: 'arc', tint: ['#27405a', '#0c1828'] });
  save('about.svg', compose(W, H, [s, t, fade(W, H, '#0e1116', 'about', 0.8)]));
}

// ---------- Brochures (tiny valid PDFs) ----------
function pdf(title) {
  const text = `BT /F1 28 Tf 72 720 Td (${title}) Tj ET`;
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
  return body;
}
writeFileSync(join(out, 'noor-heights/brochure-en.pdf'), pdf('Noor Heights - Brochure (demo)'));
writeFileSync(join(out, 'noor-heights/brochure-ar.pdf'), pdf('Noor Heights - Arabic brochure (demo)'));

console.log(
  JSON.stringify(
    PLOTS.map((p) => ({
      unit: p.unit,
      polygon: `${p.x},${p.y} ${p.x + p.w},${p.y} ${p.x + p.w},${p.y + p.h} ${p.x},${p.y + p.h}`,
    })),
  ),
);
