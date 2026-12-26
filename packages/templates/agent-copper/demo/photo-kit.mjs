// Photographic demo plates for Copper: architectural light studies drawn in floating point (soft shadows,
// light falloff, bloom, film grain, vignette) and saved as JPEG, so the demo reads as editorial photography
// rather than illustration until a site uploads its own photos. Deterministic for a given seed.
// Uses sharp (installed with Next.js in this workspace) only to encode the pixels.
import sharp from 'sharp';

const clamp = (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x);
const mix = (a, b, t) => a + (b - a) * t;
const mix3 = (a, b, t) => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];
const smooth = (a, b, x) => {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};

export function rng(seed) {
  let s = seed >>> 0 || 1;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Smooth value noise with a few octaves: plaster, haze and water texture. */
function noise2(seed) {
  const R = rng(seed);
  const N = 256;
  const perm = Uint8Array.from({ length: N }, (_, i) => i);
  for (let i = N - 1; i > 0; i--) {
    const j = Math.floor(R() * (i + 1));
    [perm[i], perm[j]] = [perm[j], perm[i]];
  }
  const val = Float32Array.from({ length: N }, () => R());
  const at = (x, y) => val[perm[(perm[x & 255] + y) & 255]];
  const n = (x, y) => {
    const xi = Math.floor(x);
    const yi = Math.floor(y);
    const fx = x - xi;
    const fy = y - yi;
    const u = fx * fx * (3 - 2 * fx);
    const v = fy * fy * (3 - 2 * fy);
    return mix(mix(at(xi, yi), at(xi + 1, yi), u), mix(at(xi, yi + 1), at(xi + 1, yi + 1), u), v);
  };
  return (x, y, oct = 4) => {
    let sum = 0;
    let amp = 0.5;
    let f = 1;
    for (let o = 0; o < oct; o++) {
      sum += amp * n(x * f, y * f);
      f *= 2.03;
      amp *= 0.5;
    }
    return sum;
  };
}

/** Gaussian blur of a float channel (three box passes each way). */
export function blur(src, w, h, sigma) {
  if (sigma < 0.3) return src;
  const n = 3;
  const wIdeal = Math.sqrt((12 * sigma * sigma) / n + 1);
  let wl = Math.floor(wIdeal);
  if (wl % 2 === 0) wl--;
  const m = Math.round((12 * sigma * sigma - n * wl * wl - 4 * n * wl - 3 * n) / (-4 * wl - 4));
  const sizes = Array.from({ length: n }, (_, i) => (i < m ? wl : wl + 2));
  let a = Float32Array.from(src);
  let b = new Float32Array(src.length);
  for (const size of sizes) {
    const r = (size - 1) / 2;
    boxH(a, b, w, h, r);
    boxV(b, a, w, h, r);
  }
  return a;
}

function boxH(src, dst, w, h, r) {
  const k = 1 / (r + r + 1);
  for (let y = 0; y < h; y++) {
    const row = y * w;
    let acc = src[row] * (r + 1);
    for (let x = 0; x < r; x++) acc += src[row + Math.min(x, w - 1)];
    for (let x = 0; x < w; x++) {
      acc += src[row + Math.min(x + r, w - 1)] - src[row + Math.max(x - r - 1, 0)];
      dst[row + x] = acc * k;
    }
  }
}

function boxV(src, dst, w, h, r) {
  const k = 1 / (r + r + 1);
  for (let x = 0; x < w; x++) {
    let acc = src[x] * (r + 1);
    for (let y = 0; y < r; y++) acc += src[Math.min(y, h - 1) * w + x];
    for (let y = 0; y < h; y++) {
      acc += src[Math.min(y + r, h - 1) * w + x] - src[Math.max(y - r - 1, 0) * w + x];
      dst[y * w + x] = acc * k;
    }
  }
}

/** Shapes in frame units (0..1 on each axis). */
export const rect = (u0, v0, u1, v1) => [
  [u0, v0],
  [u1, v0],
  [u1, v1],
  [u0, v1],
];
export function ellipse(cx, cy, rx, ry, rot = 0, steps = 56) {
  const c = Math.cos(rot);
  const s = Math.sin(rot);
  return Array.from({ length: steps }, (_, i) => {
    const a = (i / steps) * Math.PI * 2;
    const x = Math.cos(a) * rx;
    const y = Math.sin(a) * ry;
    return [cx + x * c - y * s, cy + x * s + y * c];
  });
}
/** A rounded square (superellipse), e.g. a cushion. */
export function squircle(cx, cy, rx, ry, steps = 48) {
  return Array.from({ length: steps }, (_, i) => {
    const a = (i / steps) * Math.PI * 2;
    const c = Math.cos(a);
    const s = Math.sin(a);
    return [cx + Math.sign(c) * Math.abs(c) ** 0.5 * rx, cy + Math.sign(s) * Math.abs(s) ** 0.5 * ry];
  });
}
/** An arched opening: straight jambs from `bottom` up to the spring line, then a half circle (aspect-corrected). */
export function arch(u0, u1, spring, bottom, aspect) {
  const cx = (u0 + u1) / 2;
  const r = (u1 - u0) / 2;
  const pts = [
    [u0, bottom],
    [u0, spring],
  ];
  for (let i = 1; i < 24; i++) {
    const a = Math.PI - (i / 24) * Math.PI;
    pts.push([cx + Math.cos(a) * r, spring - Math.sin(a) * r * aspect]);
  }
  pts.push([u1, spring], [u1, bottom]);
  return pts;
}
/** A point inside a quad (corners clockwise from top-left) at (s, t). */
export const bilerp = (q, s, t) => {
  const top = [mix(q[0][0], q[1][0], s), mix(q[0][1], q[1][1], s)];
  const bot = [mix(q[3][0], q[2][0], s), mix(q[3][1], q[2][1], s)];
  return [mix(top[0], bot[0], t), mix(top[1], bot[1], t)];
};
export const subQuad = (q, s0, t0, s1, t1) => [
  bilerp(q, s0, t0),
  bilerp(q, s1, t0),
  bilerp(q, s1, t1),
  bilerp(q, s0, t1),
];

export class Plate {
  constructor(w, h) {
    this.w = w;
    this.h = h;
    this.aspect = w / h;
    this.c = [new Float32Array(w * h), new Float32Array(w * h), new Float32Array(w * h)];
  }

  /** Paints every pixel: fn(u, v, out) writes [r, g, b] (display values, 0..1+). */
  shade(fn) {
    const { w, h } = this;
    const out = [0, 0, 0];
    for (let y = 0; y < h; y++) {
      const v = (y + 0.5) / h;
      for (let x = 0; x < w; x++) {
        fn((x + 0.5) / w, v, out);
        const i = y * w + x;
        this.c[0][i] = out[0];
        this.c[1][i] = out[1];
        this.c[2][i] = out[2];
      }
    }
    return this;
  }

  /** Coverage of polygons (even-odd) with 4 sub-rows per pixel and exact horizontal coverage. */
  mask(polys, sigma = 0, rule = 'evenodd') {
    const { w, h } = this;
    const m = new Float32Array(w * h);
    const list = Array.isArray(polys[0][0]) ? polys : [polys];
    const SUB = 4;
    for (let y = 0; y < h; y++) {
      for (let sub = 0; sub < SUB; sub++) {
        const py = (y + (sub + 0.5) / SUB) / h;
        const xs = [];
        for (const poly of list) {
          for (let i = 0; i < poly.length; i++) {
            const [ax, ay] = poly[i];
            const [bx, by] = poly[(i + 1) % poly.length];
            if (ay <= py !== by <= py) xs.push([(ax + ((py - ay) / (by - ay)) * (bx - ax)) * w, by > ay ? 1 : -1]);
          }
        }
        xs.sort((a, b) => a[0] - b[0]);
        const spans = [];
        if (rule === 'nonzero') {
          let wind = 0;
          let start = 0;
          for (const [x, d] of xs) {
            if (wind === 0) start = x;
            wind += d;
            if (wind === 0) spans.push(start, x);
          }
        } else for (const [x] of xs) spans.push(x);
        for (let k = 0; k + 1 < spans.length; k += 2) {
          const x0 = clamp(spans[k], 0, w);
          const x1 = clamp(spans[k + 1], 0, w);
          if (x1 <= x0) continue;
          const i0 = Math.floor(x0);
          const i1 = Math.min(Math.floor(x1), w - 1);
          for (let x = i0; x <= i1; x++) {
            const cov = Math.min(x + 1, x1) - Math.max(x, x0);
            if (cov > 0) m[y * w + x] = Math.min(1, m[y * w + x] + cov / SUB);
          }
        }
      }
    }
    return sigma > 0 ? blur(m, w, h, sigma) : m;
  }

  /** Paints a colour (or fn(u, v, out)) through a mask. mode: normal, add (light), multiply (shadow). */
  paint(mask, color, { mode = 'normal', opacity = 1 } = {}) {
    const { w, h } = this;
    const out = [0, 0, 0];
    const fn = typeof color === 'function' ? color : null;
    for (let i = 0; i < w * h; i++) {
      const a = mask[i] * opacity;
      if (a <= 0.0005) continue;
      let col = color;
      if (fn) {
        fn(((i % w) + 0.5) / w, (Math.floor(i / w) + 0.5) / h, out);
        col = out;
      }
      for (let k = 0; k < 3; k++) {
        const c = this.c[k];
        if (mode === 'add') c[i] += col[k] * a;
        else if (mode === 'multiply') c[i] *= 1 - a + col[k] * a;
        else c[i] += (col[k] - c[i]) * Math.min(a, 1);
      }
    }
    return this;
  }

  copy() {
    const p = new Plate(this.w, this.h);
    p.c = this.c.map((c) => Float32Array.from(c));
    return p;
  }

  /** Samples the plate (nearest), for reflections. */
  sample(u, v, out) {
    const x = clamp(Math.floor(u * this.w), 0, this.w - 1);
    const y = clamp(Math.floor(v * this.h), 0, this.h - 1);
    const i = y * this.w + x;
    out[0] = this.c[0][i];
    out[1] = this.c[1][i];
    out[2] = this.c[2][i];
    return out;
  }

  /** Blurs the rows between v0 and v1 only (reflections in water). */
  blurRows(v0, v1, sigma) {
    const y0 = Math.floor(v0 * this.h);
    const y1 = Math.ceil(v1 * this.h);
    this.c = this.c.map((c) => {
      const b = blur(c, this.w, this.h, sigma);
      for (let i = y0 * this.w; i < Math.min(y1, this.h) * this.w; i++) c[i] = b[i];
      return c;
    });
    return this;
  }

  /** Lens softness for the whole frame. */
  soften(sigma) {
    this.c = this.c.map((c) => blur(c, this.w, this.h, sigma));
    return this;
  }

  /** Bloom, film curve, split toning, vignette and grain, then JPEG. */
  async jpeg({
    seed = 1,
    bloom = 0.25,
    threshold = 0.82,
    vignette = 0.38,
    grain = 0.018,
    warmth = 0.5,
    quality = 76,
  } = {}) {
    const { w, h } = this;
    const n = w * h;
    if (bloom > 0) {
      const sigma = Math.max(w, h) * 0.018;
      const hi = this.c.map((c) => {
        const o = new Float32Array(n);
        for (let i = 0; i < n; i++) o[i] = Math.max(0, c[i] - threshold);
        return blur(blur(o, w, h, sigma), w, h, sigma * 0.6);
      });
      for (let k = 0; k < 3; k++) for (let i = 0; i < n; i++) this.c[k][i] += hi[k][i] * bloom * 2.4;
    }
    const R = rng(seed * 7919 + 13);
    const buf = Buffer.alloc(n * 3);
    const shoulder = (x) => (x < 0.78 ? x : 0.78 + 0.22 * Math.tanh((x - 0.78) / 0.22));
    for (let y = 0; y < h; y++) {
      const dv = (y + 0.5) / h - 0.5;
      for (let x = 0; x < w; x++) {
        const i = y * w + x;
        const du = ((x + 0.5) / w - 0.5) * (w > h ? 1 : w / h);
        const d = Math.sqrt(du * du + dv * dv * (w > h ? (h / w) ** 2 * 1.6 : 1)) / 0.72;
        const vig = 1 - vignette * smooth(0.35, 1.15, d) ** 1.3;
        let r = shoulder(Math.max(0, this.c[0][i] * vig));
        let g = shoulder(Math.max(0, this.c[1][i] * vig));
        let b = shoulder(Math.max(0, this.c[2][i] * vig));
        const l = 0.2126 * r + 0.7152 * g + 0.0722 * b;
        // Split tone: cool, deep shadows; warm highlights.
        const sh = (1 - smooth(0, 0.45, l)) * 0.022;
        const hl = smooth(0.45, 1, l) * 0.03 * warmth;
        r += hl - sh * 0.5;
        g += hl * 0.35;
        b += sh - hl * 0.8;
        // Gentle S-curve around the mid-tones.
        const s = (x) => {
          const t = clamp(x);
          return t + 0.24 * (t - 0.5) * (1 - Math.abs(2 * t - 1));
        };
        // Mono grain, strongest in the mid-tones.
        const gr = (R() + R() + R() - 1.5) * grain * (0.35 + 0.65 * (1 - Math.abs(2 * l - 1)));
        const dither = () => R() - 0.5;
        buf[i * 3] = clamp(Math.round((s(r) + gr) * 255 + dither()), 0, 255);
        buf[i * 3 + 1] = clamp(Math.round((s(g) + gr) * 255 + dither()), 0, 255);
        buf[i * 3 + 2] = clamp(Math.round((s(b) + gr) * 255 + dither()), 0, 255);
      }
    }
    return sharp(buf, { raw: { width: w, height: h, channels: 3 } })
      .jpeg({ quality, mozjpeg: true, chromaSubsampling: '4:2:0' })
      .toBuffer();
  }
}

// ---------------------------------------------------------------------------------------------------------
// Scenes. Each returns a Plate; options: seed, light ('dusk' | 'golden' | 'day') and a few scene-specific ones.
// ---------------------------------------------------------------------------------------------------------

const SKY = {
  dusk: { top: [0.06, 0.065, 0.08], mid: [0.2, 0.16, 0.15], low: [0.74, 0.47, 0.29], glow: [0.55, 0.3, 0.14] },
  golden: { top: [0.5, 0.55, 0.6], mid: [0.8, 0.72, 0.62], low: [0.98, 0.82, 0.6], glow: [0.45, 0.28, 0.1] },
  day: { top: [0.46, 0.58, 0.68], mid: [0.72, 0.78, 0.8], low: [0.93, 0.89, 0.82], glow: [0.25, 0.18, 0.08] },
};

function sky(p, horizon, light, sunU = 0.72) {
  const s = SKY[light];
  return (u, v, out) => {
    const t = clamp(v / horizon);
    const c = t < 0.62 ? mix3(s.top, s.mid, smooth(0, 0.62, t)) : mix3(s.mid, s.low, smooth(0.62, 1, t));
    const dx = (u - sunU) * p.aspect;
    const dy = (v - horizon) * 1.6;
    const g = Math.exp(-(dx * dx + dy * dy) * 5);
    out[0] = c[0] + s.glow[0] * g;
    out[1] = c[1] + s.glow[1] * g;
    out[2] = c[2] + s.glow[2] * g;
  };
}

/** A date palm in silhouette: a leaning trunk and a crown of fronds made of leaflets. */
function palm(p, baseU, baseV, height, lean, R) {
  const top = [baseU + lean, baseV - height];
  const trunkW = height * 0.035;
  const trunk = [
    [baseU - trunkW / p.aspect, baseV],
    [baseU + trunkW / p.aspect, baseV],
    [top[0] + (trunkW * 0.6) / p.aspect, top[1]],
    [top[0] - (trunkW * 0.6) / p.aspect, top[1]],
  ];
  const polys = [trunk];
  const fronds = 13;
  for (let f = 0; f < fronds; f++) {
    const spread = (f / (fronds - 1)) * 2 - 1;
    const a = -Math.PI / 2 + spread * 2.0 + (R() - 0.5) * 0.2;
    const len = height * (0.34 + R() * 0.1) * (1 - Math.abs(spread) * 0.15);
    const droop = (0.5 + R() * 0.35) * Math.sign(Math.cos(a) || 1);
    frond(p, top[0], top[1], a, len, droop, R, polys);
  }
  polys.push(ellipse(top[0], top[1] + height * 0.02, (height * 0.035) / p.aspect, height * 0.04));
  return polys;
}

/** Overlapping shapes as one silhouette (non-zero winding, so overlaps do not cut holes). */
function union(p, polys, sigma) {
  // Wind every shape the same way so overlaps add up instead of cancelling.
  const same = polys.map((poly) => {
    let a = 0;
    for (let i = 0; i < poly.length; i++) {
      const [x0, y0] = poly[i];
      const [x1, y1] = poly[(i + 1) % poly.length];
      a += x0 * y1 - x1 * y0;
    }
    return a < 0 ? [...poly].reverse() : poly;
  });
  return p.mask(same, sigma, 'nonzero');
}

/** A palm frond: a curved, tapering spine fringed with many overlapping leaflets. */
function frond(p, x0, y0, angle, len, droop, R, out) {
  const pt = (t) => {
    const a = angle + t * droop;
    return [x0 + (Math.cos(a) * len * t) / p.aspect, y0 + Math.sin(a) * len * t + t * t * len * 0.3 * Math.abs(droop)];
  };
  const spine = [];
  const back = [];
  for (let k = 0; k <= 12; k++) {
    const t = k / 12;
    const [x, y] = pt(t);
    const wdt = len * 0.012 * (1 - t);
    spine.push([x, y - wdt]);
    back.push([x, y + wdt]);
  }
  out.push([...spine, ...back.reverse()]);
  const n = 30;
  for (let k = 2; k < n; k++) {
    const t = k / n;
    const [x, y] = pt(t);
    const [x2, y2] = pt(Math.min(1, t + 0.02));
    const dir = Math.atan2((y2 - y) * 1, (x2 - x) * p.aspect);
    const leaf = len * 0.2 * Math.sin(Math.PI * (0.15 + t * 0.85)) * (0.85 + R() * 0.3);
    for (const side of [-1, 1]) {
      const a = dir + side * (0.75 + R() * 0.2) + 0.35;
      const cx = x + (Math.cos(a) * leaf * 0.5) / p.aspect;
      const cy = y + Math.sin(a) * leaf * 0.5;
      out.push(ellipse(cx, cy, (leaf * 0.5) / p.aspect, leaf * 0.055, a, 14).map(([ex, ey]) => [cx + (ex - cx), ey]));
    }
  }
}

/** A modern villa: stone volumes, cantilevered slab, glass lit from inside, pool reflection, palms. */
export function villa(w, h, { seed = 1, light = 'dusk' } = {}) {
  const R = rng(seed);
  const p = new Plate(w, h);
  const N = noise2(seed);
  const horizon = 0.64;
  const dusk = light === 'dusk';
  p.shade(sky(p, horizon, light, 0.2 + R() * 0.6));
  // Distant skyline, hazy.
  const far = [];
  for (let u = -0.02; u < 1.02;) {
    const bw = 0.02 + R() * 0.06;
    far.push(rect(u, horizon - 0.01 - R() * 0.06, u + bw, horizon + 0.02));
    u += bw + R() * 0.02;
  }
  p.paint(union(p, far, 2.5), dusk ? [0.16, 0.13, 0.12] : [0.7, 0.66, 0.62], { opacity: 0.85 });
  // Ground behind the house.
  p.paint(p.mask(rect(0, horizon, 1, 1)), dusk ? [0.07, 0.065, 0.06] : [0.55, 0.47, 0.38]);

  const j = () => (R() - 0.5) * 0.04;
  const L = { u0: 0.06 + j(), u1: 0.84 + j(), v0: 0.5, v1: 0.75 };
  const U = { u0: 0.32 + j(), u1: 1.04, v0: 0.31 + j() * 0.5, v1: 0.5 };
  const stone = dusk ? [0.15, 0.135, 0.125] : [0.8, 0.7, 0.58];
  const stoneShade = (lift) => (u, v, out) => {
    const tex = (N(u * 18, v * 18, 3) - 0.5) * 0.06;
    const side = dusk ? 0.85 + 0.25 * u : 0.75 + 0.45 * (1 - Math.abs(u - 0.7));
    out[0] = (stone[0] + tex) * side * lift;
    out[1] = (stone[1] + tex) * side * lift;
    out[2] = (stone[2] + tex) * side * lift;
  };
  // Garden wall at the side, washed by up-lights.
  p.paint(p.mask(rect(L.u1 - 0.01, 0.57, 1, 0.75)), stoneShade(0.8));
  p.paint(p.mask(rect(L.u0, L.v0, L.u1, L.v1)), stoneShade(1));
  p.paint(p.mask(rect(U.u0, U.v0, U.u1, U.v1)), stoneShade(1.08));
  // Slabs: thin, catching the sky on their edge.
  const slabs = [
    rect(U.u0 - 0.035, U.v0 - 0.018, 1.06, U.v0 + 0.002),
    rect(L.u0 - 0.03, L.v0 - 0.012, L.u1 + 0.05, L.v0 + 0.008),
  ];
  p.paint(p.mask(slabs), dusk ? [0.2, 0.18, 0.17] : [0.93, 0.88, 0.8]);
  p.paint(
    p.mask([
      rect(U.u0 - 0.035, U.v0 - 0.018, 1.06, U.v0 - 0.014),
      rect(L.u0 - 0.03, L.v0 - 0.012, L.u1 + 0.05, L.v0 - 0.009),
    ]),
    dusk ? [0.5, 0.36, 0.26] : [1, 0.96, 0.9],
    { opacity: 0.8 },
  );
  // Soft shadows under slabs.
  p.paint(
    p.mask([rect(U.u0, U.v0, 1, U.v0 + 0.05), rect(L.u0, L.v0 + 0.008, L.u1 + 0.02, L.v0 + 0.06)], h * 0.02),
    [0, 0, 0],
    { mode: 'multiply', opacity: 0.55 },
  );

  if (!dusk) {
    // The upper volume's shadow falling across the lower facade.
    p.paint(
      p.mask(
        [
          [U.u0 - 0.02, L.v0],
          [L.u1, L.v0],
          [L.u1 - 0.12, L.v0 + 0.13],
          [U.u0 - 0.14, L.v0 + 0.13],
        ],
        h * 0.006,
      ),
      [0.45, 0.42, 0.45],
      { mode: 'multiply', opacity: 0.7 },
    );
  }
  // Glass: warm rooms at dusk, sky reflections by day.
  const glass = (q, room) => {
    const [[a0, b0], , [a1, b1]] = q;
    p.paint(p.mask(q), (u, v, out) => {
      const t = (v - b0) / (b1 - b0);
      const s = (u - a0) / (a1 - a0);
      if (dusk) {
        const base = mix3([0.55, 0.3, 0.15], [1.25, 0.82, 0.5], smooth(0.1, 1, t));
        const ceiling = smooth(0.18, 0.05, t) * 0.6;
        const lamp = 0.35 * Math.exp(-((s - room) ** 2) * 60) * smooth(0.2, 0.7, t);
        out[0] = base[0] * (1 - ceiling) + lamp;
        out[1] = base[1] * (1 - ceiling) + lamp * 0.75;
        out[2] = base[2] * (1 - ceiling) + lamp * 0.45;
      } else {
        const refl = mix3(SKY[light].mid, SKY[light].top, t * 0.6);
        const streak = 0.12 * Math.max(0, Math.sin((s * 2.2 + t * 0.8) * Math.PI));
        out[0] = refl[0] * 0.62 + streak;
        out[1] = refl[1] * 0.65 + streak;
        out[2] = refl[2] * 0.7 + streak;
      }
    });
  };
  const lowGlass = [L.u0 + 0.06, 0.53, L.u0 + 0.06 + 0.42 + j(), L.v1 - 0.005];
  glass(rect(...lowGlass), 0.3 + R() * 0.4);
  const ribbon = [U.u0 + 0.08, U.v0 + 0.045, 0.98, U.v1 - 0.035];
  glass(rect(...ribbon), 0.6);
  // Furniture in the rooms, seen through glass.
  if (dusk) {
    const fx = mix(lowGlass[0], lowGlass[2], 0.2 + R() * 0.3);
    p.paint(
      p.mask([rect(fx, 0.69, fx + 0.13, 0.735), rect(fx + 0.17, 0.705, fx + 0.23, 0.735)], 2.2),
      [0.18, 0.09, 0.05],
      { opacity: 0.85 },
    );
    for (let k = 0; k < 3; k++) {
      const lu = mix(lowGlass[0], lowGlass[2], 0.2 + k * 0.3);
      p.paint(p.mask(ellipse(lu, 0.585, 0.007, 0.007 * p.aspect), 1.5), [2.2, 1.6, 0.9], { mode: 'add' });
    }
  }
  // Mullions and fins.
  const mull = [];
  for (let k = 0; k <= 5; k++) {
    const u = mix(lowGlass[0], lowGlass[2], k / 5);
    mull.push(rect(u - 0.0022, lowGlass[1], u + 0.0022, lowGlass[3]));
  }
  for (let u = ribbon[0]; u <= ribbon[2] + 1e-6; u += 0.035)
    mull.push(rect(u - 0.003, ribbon[1] - 0.01, u + 0.003, ribbon[3] + 0.01));
  p.paint(p.mask(mull), dusk ? [0.08, 0.07, 0.065] : [0.35, 0.3, 0.26]);

  // Up-lights washing the walls (dusk).
  if (dusk) {
    for (const u of [L.u1 + 0.04, L.u1 + 0.1, 0.03]) {
      p.paint(
        p.mask(rect(u - 0.03, 0.57, u + 0.03, 0.75)),
        (uu, v, out) => {
          const k = Math.exp(-(((uu - u) * p.aspect) ** 2) * 900) * smooth(0.57, 0.75, v) ** 1.6;
          out[0] = 0.9 * k;
          out[1] = 0.55 * k;
          out[2] = 0.28 * k;
        },
        { mode: 'add' },
      );
    }
  }
  // Palms.
  const palms = [];
  const nPalms = 1 + Math.floor(R() * 2);
  for (let k = 0; k < nPalms; k++)
    palms.push(
      ...palm(p, k === 0 ? 0.04 + R() * 0.05 : 0.9 + R() * 0.06, 0.79, 0.42 + R() * 0.12, (R() - 0.3) * 0.05, R),
    );
  p.paint(union(p, palms, 1.3), dusk ? [0.03, 0.03, 0.03] : [0.2, 0.19, 0.14], { opacity: 0.94 });

  // Terrace and pool with a rippled reflection.
  p.paint(p.mask(rect(0, 0.75, 1, 0.8)), stoneShade(dusk ? 0.9 : 0.95));
  p.paint(p.mask(rect(0, 0.795, 1, 0.803)), dusk ? [0.62, 0.45, 0.32] : [0.98, 0.94, 0.88]);
  const src = p.copy();
  const out = [0, 0, 0];
  p.paint(p.mask(rect(0, 0.803, 1, 1)), (u, v, o) => {
    const d = v - 0.803;
    const ripple = Math.sin(v * 150 + N(u * 5, v * 30) * 6) * 0.003 * (0.5 + d * 3);
    src.sample(u + ripple, 0.803 - d * 1.05, out);
    const fade = dusk ? 0.48 : 0.42;
    o[0] = out[0] * fade + (dusk ? 0.015 : 0.08);
    o[1] = out[1] * fade + (dusk ? 0.035 : 0.17);
    o[2] = out[2] * fade + (dusk ? 0.045 : 0.19);
  });
  p.blurRows(0.806, 1, h * 0.004);
  return p.soften(0.55);
}

/** Sun through a window onto plaster: mullion pattern, palm-leaf shadow and a ceramic vessel. */
export function sunWall(w, h, { seed = 1, tone = 'warm', vessel = true } = {}) {
  const R = rng(seed);
  const N = noise2(seed + 3);
  const p = new Plate(w, h);
  const floorV = 0.72 + (R() - 0.5) * 0.04;
  const wall = tone === 'warm' ? [0.78, 0.66, 0.54] : [0.86, 0.81, 0.74];
  const floor = tone === 'warm' ? [0.4, 0.29, 0.21] : [0.7, 0.63, 0.54];
  p.shade((u, v, out) => {
    if (v < floorV) {
      const tex = (N(u * 9, v * 9, 5) - 0.5) * 0.05;
      const fall = (0.52 + 0.2 * v) * (0.9 + 0.1 * u);
      out[0] = (wall[0] + tex) * fall;
      out[1] = (wall[1] + tex) * fall;
      out[2] = (wall[2] + tex) * fall;
    } else {
      const t = (v - floorV) / (1 - floorV);
      const grain = (N(u * 2, v * 60, 2) - 0.5) * 0.04;
      const f = 0.5 + 0.25 * t;
      out[0] = (floor[0] + grain) * f;
      out[1] = (floor[1] + grain) * f;
      out[2] = (floor[2] + grain) * f;
    }
  });
  p.paint(p.mask(rect(0, floorV - 0.012, 1, floorV + 0.004), h * 0.006), [0, 0, 0], {
    mode: 'multiply',
    opacity: 0.45,
  });

  // The window's light: a skewed quad on the wall continuing onto the floor.
  const sk = 0.08 + R() * 0.06;
  const u0 = 0.12 + R() * 0.12;
  const wallQ = [
    [u0, 0.1],
    [u0 + 0.36, 0.1 + sk * 0.5],
    [u0 + 0.36 + sk, floorV],
    [u0 + sk, floorV],
  ];
  const floorQ = [
    [u0 + sk, floorV],
    [u0 + 0.36 + sk, floorV],
    [u0 + 0.36 + sk + 0.22, 1.05],
    [u0 + sk + 0.22, 1.05],
  ];
  const panes = [];
  const gap = 0.012;
  for (const [q, rows] of [
    [wallQ, 3],
    [floorQ, 1],
  ]) {
    for (let i = 0; i < 2; i++)
      for (let k = 0; k < rows; k++)
        panes.push(subQuad(q, i / 2 + gap, k / rows + gap * 1.4, (i + 1) / 2 - gap, (k + 1) / rows - gap * 1.4));
  }
  let light = p.mask(panes);
  // Palm leaves between the sun and the window: soft shadows.
  const leaves = [];
  const ox = u0 - 0.1;
  const oy = -0.08;
  for (let f = 0; f < 4; f++)
    frond(p, ox, oy, 0.25 + f * 0.32 + (R() - 0.5) * 0.15, 0.62 + R() * 0.2, 0.35 + R() * 0.2, R, leaves);
  const leafM = union(p, leaves, w * 0.007);
  for (let i = 0; i < light.length; i++) light[i] *= 1 - leafM[i] * 0.88;

  // The vessel and its cast shadow.
  let vesselM = null;
  let vesselShade = null;
  if (vessel) {
    const cx = 0.66 + (R() - 0.5) * 0.12;
    const base = floorV + 0.12;
    const H = 0.34;
    const prof = [0.1, 0.14, 0.2, 0.235, 0.24, 0.225, 0.18, 0.12, 0.08, 0.075, 0.09];
    const shape = (dx, dy, skew) => {
      const left = [];
      const right = [];
      prof.forEach((r, k) => {
        const t = k / (prof.length - 1);
        const y = base - t * H + dy;
        const sx = skew * t * H;
        left.push([cx + dx + sx - (r * 0.3) / p.aspect, y]);
        right.push([cx + dx + sx + (r * 0.3) / p.aspect, y]);
      });
      return [...left, ...right.reverse()];
    };
    const shadow = p.mask(shape(-0.03, -0.11, -0.35), w * 0.008);
    for (let i = 0; i < light.length; i++) light[i] *= 1 - shadow[i] * 0.85;
    vesselM = p.mask(shape(0, 0, 0));
    // Contact shadow on the floor.
    p.paint(p.mask(ellipse(cx, base, 0.09 / p.aspect, 0.012), h * 0.01), [0, 0, 0], { mode: 'multiply', opacity: 0.6 });
    vesselShade = (u, v, out) => {
      const s = clamp((u - (cx - 0.075 / p.aspect)) / (0.15 / p.aspect));
      const lit = 0.18 + 0.75 * Math.max(0, Math.sin(s * Math.PI * 0.95 + 0.1)) ** 2;
      const spec = 0.35 * Math.exp(-((s - 0.32) ** 2) * 300);
      const tex = (N(u * 40, v * 40, 2) - 0.5) * 0.04;
      out[0] = 0.34 * lit + spec + tex;
      out[1] = 0.2 * lit + spec * 0.9 + tex;
      out[2] = 0.13 * lit + spec * 0.8 + tex;
    };
  }
  light = blur(light, w, h, w * 0.0035);
  const sun = tone === 'warm' ? [1.05, 0.78, 0.5] : [1.0, 0.86, 0.68];
  p.paint(
    light,
    (u, v, out) => {
      const base = v < floorV ? wall : floor;
      out[0] = base[0] * sun[0] * 0.95;
      out[1] = base[1] * sun[1] * 0.95;
      out[2] = base[2] * sun[2] * 0.95;
    },
    { mode: 'add' },
  );
  if (vesselM) p.paint(vesselM, vesselShade);
  return p.soften(0.5);
}

/** An arcade in shade, bright courtyard beyond, arch-shaped light on the floor. */
export function arcade(w, h, { seed = 1 } = {}) {
  const R = rng(seed);
  const N = noise2(seed + 5);
  const p = new Plate(w, h);
  const floorV = 0.74;
  p.shade((u, v, out) => {
    const tex = (N(u * 10, v * 10, 5) - 0.5) * 0.05;
    if (v < floorV) {
      const f = 0.32 + 0.12 * v;
      out[0] = (0.74 + tex) * f;
      out[1] = (0.56 + tex) * f;
      out[2] = (0.42 + tex) * f;
    } else {
      const t = (v - floorV) / (1 - floorV);
      const f = 0.36 + 0.14 * t;
      out[0] = (0.8 + tex) * f;
      out[1] = (0.66 + tex) * f;
      out[2] = (0.52 + tex) * f;
    }
  });
  const n = 3;
  const pier = 0.1;
  const span = (1 + pier * 0.6 - pier * (n - 1)) / n - 0.02;
  const arches = [];
  let u = (1 - (n * span + (n - 1) * pier)) / 2;
  for (let k = 0; k < n; k++) {
    arches.push([u, u + span]);
    u += span + pier;
  }
  const spring = 0.32;
  const open = arches.map(([a, b]) => arch(a, b, spring, floorV, p.aspect));
  // The courtyard: hazy, over-exposed, a palm trunk and garden beyond.
  const yard = p.mask(open);
  p.paint(yard, (uu, v, out) => {
    const c = mix3([1.18, 1.06, 0.9], [1.02, 0.8, 0.56], smooth(0.1, 0.74, v));
    out[0] = c[0];
    out[1] = c[1];
    out[2] = c[2];
  });
  const garden = [];
  for (let x = 0; x < 1; x += 0.03) garden.push(ellipse(x, floorV - 0.02, 0.03 + R() * 0.03, 0.04 + R() * 0.05));
  const gardenM = union(p, garden, w * 0.008);
  for (let i = 0; i < gardenM.length; i++) gardenM[i] *= yard[i];
  p.paint(gardenM, [0.62, 0.55, 0.4], { opacity: 0.5 });
  const palmM = union(p, palm(p, 0.62 + R() * 0.2, floorV, 0.7, -0.04, R), w * 0.004);
  for (let i = 0; i < palmM.length; i++) palmM[i] *= yard[i];
  p.paint(palmM, [0.62, 0.5, 0.38], { opacity: 0.5 });
  // Sunlit reveals on one side of each opening.
  const reveals = arches.map(([, b]) => rect(b - 0.012, spring - 0.02, b + 0.004, floorV));
  p.paint(p.mask(reveals, 1.2), [0.95, 0.72, 0.5], { opacity: 0.55 });
  // Arch-shaped light thrown forward onto the floor.
  const pools = open.map((poly) =>
    poly.map(([x, y]) => {
      const d = (floorV - y) / (floorV - (spring - 0.2));
      return [x + d * 0.16, floorV + d * 0.3];
    }),
  );
  const poolM = p.mask(pools, w * 0.004);
  p.paint(poolM, [0.95, 0.72, 0.48], { mode: 'add' });
  return p.soften(0.6);
}

/** A sea view from a shaded terrace: infinity pool, travertine deck, concrete frame. */
export function coast(w, h, { seed = 1, light = 'golden' } = {}) {
  const R = rng(seed);
  const N = noise2(seed + 11);
  const p = new Plate(w, h);
  const horizon = 0.44 + (R() - 0.5) * 0.04;
  const sunU = 0.62 + R() * 0.25;
  p.shade(sky(p, horizon, light, sunU));
  p.paint(p.mask(rect(0, horizon, 1, 0.6)), (u, v, out) => {
    const t = (v - horizon) / (0.6 - horizon);
    const c = mix3([0.42, 0.48, 0.5], [0.2, 0.29, 0.33], t);
    const glint = Math.exp(-(((u - sunU) * p.aspect) ** 2) * 18) * N(u * 40, v * 400, 2) ** 3 * 2.4 * (1 - t * 0.5);
    const swell = (N(u * 8, v * 120, 3) - 0.5) * 0.05;
    out[0] = c[0] + swell + glint;
    out[1] = c[1] + swell + glint * 0.85;
    out[2] = c[2] + swell + glint * 0.62;
  });
  const deckV = 0.8;
  p.paint(p.mask(rect(0, 0.6, 1, deckV)), (u, v, out) => {
    const t = (v - 0.6) / (deckV - 0.6);
    const rip = (N(u * 14, v * 90, 3) - 0.5) * 0.08;
    const c = mix3([0.4, 0.55, 0.56], [0.22, 0.42, 0.45], t);
    out[0] = c[0] + rip;
    out[1] = c[1] + rip;
    out[2] = c[2] + rip;
  });
  p.paint(p.mask(rect(0, 0.598, 1, 0.604)), [0.9, 0.84, 0.74]);
  p.paint(p.mask(rect(0, deckV, 1, 1)), (u, v, out) => {
    const t = (v - deckV) / (1 - deckV);
    const tex = (N(u * 12, v * 30, 4) - 0.5) * 0.06;
    const c = [0.86 + tex, 0.77 + tex, 0.65 + tex];
    const f = 0.85 + 0.15 * t;
    // Joints converging on the horizon.
    const x = (u - 0.5) / Math.max(0.02, v - horizon);
    const joint = Math.abs(((((x * 0.35) % 0.25) + 0.25) % 0.25) - 0.125) < 0.0025 ? 0.93 : 1;
    out[0] = c[0] * f * joint;
    out[1] = c[1] * f * joint;
    out[2] = c[2] * f * joint;
  });
  p.paint(p.mask(rect(0, deckV - 0.004, 1, deckV + 0.006)), [1, 0.96, 0.9]);
  // Overhang and column, in shade, framing the view.
  const frame = [rect(0, 0, 1, 0.09 + R() * 0.03)];
  const colU = R() < 0.5 ? 0 : 0.93;
  frame.push(rect(colU, 0, colU + 0.07, 1));
  p.paint(p.mask(frame), (u, v, out) => {
    const k = v < 0.13 ? 0.22 + v * 1.6 : 0.2;
    out[0] = 0.62 * k;
    out[1] = 0.55 * k;
    out[2] = 0.5 * k;
  });
  p.paint(p.mask(rect(0, 0.13, 1, 0.2), h * 0.03), [0, 0, 0], { mode: 'multiply', opacity: 0.15 });
  return p.soften(0.55);
}

/** Slender towers at dusk with lit floors, haze and traffic light below. */
export function towers(w, h, { seed = 1, light = 'dusk', sea = false } = {}) {
  const R = rng(seed);
  const p = new Plate(w, h);
  const ground = sea ? 0.82 : 0.86;
  const dusk = light === 'dusk';
  p.shade(sky(p, ground, light, 0.3 + R() * 0.4));
  const list = [];
  const count = 4 + Math.floor(R() * 3);
  for (let k = 0; k < count; k++) {
    const depth = R();
    const bw = (0.07 + R() * 0.08) * (1 - depth * 0.4);
    const cx = 0.08 + (k / (count - 1)) * 0.84 + (R() - 0.5) * 0.08;
    const top = 0.06 + depth * 0.3 + R() * 0.12;
    list.push({ depth, bw, cx, top });
  }
  list.sort((a, b) => b.depth - a.depth);
  const haze = SKY[light].low;
  for (const t of list) {
    const u0 = t.cx - t.bw / 2;
    const u1 = t.cx + t.bw / 2;
    const q = [
      [u0 + t.bw * 0.06, t.top],
      [u1 - t.bw * 0.06, t.top],
      [u1, ground],
      [u0, ground],
    ];
    const seedT = Math.floor(R() * 1e6);
    const RT = rng(seedT);
    const NT = noise2(seedT);
    const lit = new Map();
    p.paint(p.mask(q), (u, v, out) => {
      const s = (u - u0) / (u1 - u0);
      const face = s < 0.62 ? 1 : 0.7;
      const base = dusk ? [0.07, 0.08, 0.1] : mix3([0.5, 0.56, 0.6], [0.86, 0.76, 0.64], v);
      const floorH = 0.0068;
      const row = Math.floor((v - t.top) / floorH);
      const col = Math.floor(s * 14);
      const key = row * 32 + col;
      if (!lit.has(key)) {
        const floorBusy = 0.12 + 0.5 * NT(row * 0.35, t.cx * 50);
        lit.set(key, RT() < (dusk ? floorBusy : 0.08) ? 0.35 + RT() * 0.55 : 0);
      }
      const fy = ((v - t.top) / floorH) % 1;
      const fx = (s * 14) % 1;
      const pane = fy > 0.3 ? 1 : 0.15;
      const glow = lit.get(key) * pane * (fx > 0.08 ? 1 : 0.5);
      const hz = smooth(0.2, 1, v) * (0.25 + t.depth * 0.5);
      const win = dusk ? [1.0 * glow, 0.72 * glow, 0.42 * glow] : [0.12 * pane, 0.12 * pane, 0.12 * pane];
      out[0] = mix(base[0] * face + win[0], haze[0], hz);
      out[1] = mix(base[1] * face + win[1], haze[1], hz);
      out[2] = mix(base[2] * face + win[2], haze[2], hz);
    });
    // Crown light.
    p.paint(
      p.mask(rect(u0 + t.bw * 0.1, t.top, u1 - t.bw * 0.1, t.top + 0.006)),
      dusk ? [1.4, 0.95, 0.55] : [1, 1, 1],
      { opacity: 0.7 },
    );
  }
  p.paint(p.mask(rect(0, ground, 1, 1)), sea ? [0.06, 0.08, 0.1] : [0.05, 0.045, 0.045]);
  if (sea) {
    const src = p.copy();
    const out = [0, 0, 0];
    const N = noise2(seed + 2);
    p.paint(p.mask(rect(0, ground, 1, 1)), (u, v, o) => {
      const d = v - ground;
      src.sample(u + Math.sin(v * 500 + N(u * 4, v * 30) * 7) * 0.003, ground - d * 1.4, out);
      o[0] = out[0] * 0.45 + 0.02;
      o[1] = out[1] * 0.45 + 0.03;
      o[2] = out[2] * 0.45 + 0.045;
    });
  } else {
    // Traffic: long-exposure streaks and street lights.
    const streaks = [];
    for (let k = 0; k < 6; k++) {
      const v = ground + 0.03 + k * 0.012 + R() * 0.006;
      streaks.push(rect(-0.1, v, 1.1, v + 0.0015));
    }
    p.paint(p.mask(streaks, 2.2), [1.1, 0.5, 0.25], { mode: 'add', opacity: 0.45 });
    for (let k = 0; k < 14; k++)
      p.paint(p.mask(ellipse(R(), ground + 0.01 + R() * 0.02, 0.004, 0.004 * p.aspect), 3), [1.6, 1.1, 0.6], {
        mode: 'add',
      });
  }
  if (sea) p.blurRows(ground + 0.004, 1, h * 0.004);
  return p.soften(0.8);
}

/** A living room by a glass wall: bouclé sofa, travertine table, sunlight across the floor. */
export function living(w, h, { seed = 1, tone = 'warm' } = {}) {
  const R = rng(seed);
  const N = noise2(seed + 17);
  const p = new Plate(w, h);
  const floorV = 0.7;
  const winU = R() < 0.5 ? 0.5 : 0;
  const win = [winU, 0.06, winU + 0.5, floorV];
  p.shade((u, v, out) => {
    const tex = (N(u * 8, v * 8, 4) - 0.5) * 0.03;
    if (v < floorV) {
      const near = 1 - Math.min(1, Math.abs(u - (winU + 0.25)) * 1.4);
      const f = 0.45 + 0.25 * near;
      out[0] = (0.82 + tex) * f;
      out[1] = (0.75 + tex) * f;
      out[2] = (0.66 + tex) * f;
    } else {
      const t = (v - floorV) / (1 - floorV);
      const f = 0.55 + 0.2 * t;
      out[0] = (0.74 + tex) * f;
      out[1] = (0.67 + tex) * f;
      out[2] = (0.58 + tex) * f;
    }
  });
  // The window: bright garden, soft.
  const winM = p.mask(rect(...win));
  p.paint(winM, (u, v, out) => {
    const g = N(u * 6, v * 4, 4);
    const t = smooth(0.25, 0.7, v);
    const bright = [1.25, 1.18, 1.05];
    const leaves = [0.62, 0.62, 0.46];
    const c = mix3(bright, leaves, t * smooth(0.35, 0.6, g));
    out[0] = c[0];
    out[1] = c[1];
    out[2] = c[2];
  });
  const mull = [];
  for (let k = 0; k <= 4; k++)
    mull.push(rect(win[0] + (k / 4) * 0.5 - 0.003, win[1], win[0] + (k / 4) * 0.5 + 0.003, win[3]));
  p.paint(p.mask(mull, 0.8), [0.2, 0.18, 0.16]);
  // Sheer curtain at the edge of the glass.
  const cu = winU === 0 ? 0.47 : 0.5;
  p.paint(
    p.mask(rect(cu, 0.04, cu + 0.05, floorV + 0.01), 3),
    (u, v, out) => {
      const f = 0.75 + 0.2 * Math.sin(u * 420);
      out[0] = 0.92 * f;
      out[1] = 0.88 * f;
      out[2] = 0.82 * f;
    },
    { opacity: 0.75 },
  );
  // Reflection of the glass on the floor.
  p.paint(
    p.mask(rect(win[0], floorV, win[2], 1), 6),
    (u, v, out) => {
      const k = 0.22 * (1 - (v - floorV) / (1 - floorV));
      out[0] = k;
      out[1] = k * 0.95;
      out[2] = k * 0.85;
    },
    { mode: 'add' },
  );
  // Sunlight across the floor.
  if (tone === 'warm') {
    const beams = [];
    for (let k = 0; k < 4; k++) {
      const a = win[0] + k * 0.125 + 0.01;
      const dir = winU === 0 ? 1 : -1;
      beams.push([
        [a, floorV],
        [a + 0.11, floorV],
        [a + 0.11 + dir * 0.2, 1],
        [a + dir * 0.2, 1],
      ]);
    }
    p.paint(p.mask(beams, w * 0.003), [0.55, 0.38, 0.22], { mode: 'add' });
  }
  // Rug.
  p.paint(
    p.mask(
      [
        [0.12, 0.78],
        [0.86, 0.78],
        [0.96, 0.98],
        [0.02, 0.98],
      ],
      2,
    ),
    [0.84, 0.79, 0.71],
    { opacity: 0.55 },
  );
  // Sofa.
  const sx = winU === 0 ? 0.52 : 0.06;
  const sofa = (u, v, out) => {
    const lit = winU === 0 ? 1 - (u - sx) * 0.9 : 0.6 + (u - sx) * 0.9;
    const tex = (N(u * 90, v * 90, 2) - 0.5) * 0.05;
    const top = v < 0.6 ? 1.05 : 0.95;
    out[0] = (0.86 + tex) * lit * top * 0.82;
    out[1] = (0.8 + tex) * lit * top * 0.82;
    out[2] = (0.72 + tex) * lit * top * 0.82;
  };
  p.paint(p.mask(rect(sx, 0.69, sx + 0.44, 0.745), 6), [0, 0, 0], { mode: 'multiply', opacity: 0.55 });
  p.paint(p.mask(rect(sx, 0.55, sx + 0.42, 0.735), 1.2), sofa);
  p.paint(p.mask([rect(sx + 0.02, 0.6, sx + 0.4, 0.606)], 2), [0, 0, 0], { mode: 'multiply', opacity: 0.25 });
  for (let k = 0; k < 3; k++) {
    const cx = sx + 0.06 + k * 0.11 + R() * 0.03;
    p.paint(
      p.mask(squircle(cx, 0.585, (0.045 / p.aspect) * 1.6, 0.045), 1.5),
      k === 1 ? [0.55, 0.36, 0.24] : [0.8, 0.74, 0.65],
    );
  }
  // Travertine table.
  const tx = sx + 0.06;
  p.paint(p.mask(ellipse(tx + 0.15, 0.885, 0.17, 0.018), 6), [0, 0, 0], { mode: 'multiply', opacity: 0.5 });
  p.paint(p.mask(rect(tx, 0.79, tx + 0.3, 0.875), 1), [0.7, 0.62, 0.52]);
  p.paint(p.mask(rect(tx, 0.79, tx + 0.3, 0.805), 1), [0.92, 0.85, 0.75]);
  // A warm lamp in the corner.
  const lampU = winU === 0 ? 0.08 : 0.92;
  p.paint(p.mask(ellipse(lampU, 0.36, 0.035, 0.05), 3), [1.6, 1.15, 0.7], { mode: 'add' });
  p.paint(p.mask(rect(lampU - 0.002, 0.4, lampU + 0.002, floorV), 1), [0.12, 0.1, 0.09]);
  return p.soften(0.9);
}

/** A sculptural curved wall under a skylight, a lit opening beyond. */
export function curve(w, h, { seed = 1, tone = 'warm' } = {}) {
  const R = rng(seed);
  const N = noise2(seed + 23);
  const p = new Plate(w, h);
  const base = tone === 'warm' ? [0.8, 0.66, 0.52] : [0.86, 0.82, 0.76];
  const amp = 0.12 + R() * 0.08;
  const edge = (v) => 0.42 + amp * Math.cos((v - 0.1) * 2.2);
  p.shade((u, v, out) => {
    const tex = (N(u * 8, v * 8, 5) - 0.5) * 0.04;
    const sky = Math.exp(-((u - 0.25) ** 2) * 6) * smooth(0.6, 0, v) * 0.35;
    const f = 0.42 + sky;
    out[0] = (base[0] + tex) * f;
    out[1] = (base[1] + tex) * f;
    out[2] = (base[2] + tex) * f;
  });
  // A lit doorway in the back wall.
  p.paint(p.mask(arch(0.12, 0.26, 0.42, 0.82, p.aspect)), [1.15, 0.95, 0.72]);
  p.paint(p.mask(rect(0, 0.82, 1, 1)), (u, v, out) => {
    const t = (v - 0.82) / 0.18;
    out[0] = base[0] * (0.38 + 0.1 * t);
    out[1] = base[1] * (0.38 + 0.1 * t);
    out[2] = base[2] * (0.38 + 0.1 * t);
  });
  p.paint(
    p.mask(
      [
        [0.12, 0.82],
        [0.26, 0.82],
        [0.36, 1],
        [0.12, 1],
      ],
      w * 0.005,
    ),
    [0.6, 0.45, 0.3],
    { mode: 'add' },
  );
  // Shadow the curved wall throws, then the wall itself.
  const poly = [];
  const shadow = [];
  for (let k = 0; k <= 40; k++) {
    const v = -0.02 + (k / 40) * 1.04;
    poly.push([edge(v), v]);
    shadow.push([edge(v) - 0.06, v]);
  }
  poly.push([1.02, 1.02], [1.02, -0.02]);
  shadow.push([1.02, 1.02], [1.02, -0.02]);
  p.paint(p.mask(shadow, w * 0.025), [0, 0, 0], { mode: 'multiply', opacity: 0.45 });
  p.paint(p.mask(poly, 0.8), (u, v, out) => {
    const s = clamp((u - edge(v)) / (1 - edge(v)));
    const lit = 0.25 + 0.95 * Math.max(0, Math.sin(s * Math.PI * 0.85 + 0.25)) ** 1.6;
    const top = 0.8 + 0.35 * smooth(0.8, 0, v);
    const rim = Math.exp(-s * 70) * 0.25;
    const tex = (N(u * 10, v * 10, 5) - 0.5) * 0.04;
    out[0] = (base[0] + tex) * lit * top * 0.78 + rim;
    out[1] = (base[1] + tex) * lit * top * 0.78 + rim * 0.85;
    out[2] = (base[2] + tex) * lit * top * 0.78 + rim * 0.7;
  });
  return p.soften(0.6);
}

/**
 * A portrait-format plate for team members until their photos are uploaded: an arched plaster niche, lit from
 * one side, in one of a few warm tones (a real person's photo replaces it).
 */
export function niche(w, h, { seed = 1, tone = 0 } = {}) {
  const R = rng(seed);
  const N = noise2(seed + 31);
  const p = new Plate(w, h);
  const tones = [
    [0.8, 0.66, 0.52],
    [0.72, 0.6, 0.52],
    [0.84, 0.78, 0.7],
    [0.62, 0.5, 0.42],
  ];
  const base = tones[tone % tones.length];
  const side = R() < 0.5 ? -1 : 1;
  p.shade((u, v, out) => {
    const tex = (N(u * 7, v * 7, 5) - 0.5) * 0.05;
    const key = 0.42 + 0.3 * smooth(-0.2, 1.2, side > 0 ? u : 1 - u) + 0.1 * (1 - v);
    out[0] = (base[0] + tex) * key;
    out[1] = (base[1] + tex) * key;
    out[2] = (base[2] + tex) * key;
  });
  const u0 = 0.26 + (R() - 0.5) * 0.04;
  const u1 = 1 - u0;
  const spring = 0.36;
  const bottom = 0.86;
  const hole = arch(u0, u1, spring, bottom, p.aspect);
  // The niche's inside: darker, with the side light raking across its curved back.
  p.paint(p.mask(hole, 0.8), (u, v, out) => {
    const s = (u - u0) / (u1 - u0);
    const rake = 0.32 + 0.45 * Math.max(0, Math.sin((side > 0 ? 1 - s : s) * Math.PI * 0.9 + 0.15)) ** 1.5;
    const top = 0.85 + 0.15 * smooth(0.2, 0.7, v);
    const tex = (N(u * 9, v * 9, 4) - 0.5) * 0.04;
    out[0] = (base[0] + tex) * rake * top;
    out[1] = (base[1] + tex) * rake * top;
    out[2] = (base[2] + tex) * rake * top;
  });
  // Shadow cast by the niche's edge, and its lit reveal on the other side.
  const edge = side > 0 ? u1 : u0;
  p.paint(
    p.mask(rect(edge - (side > 0 ? 0.12 : 0), spring - 0.05, edge + (side > 0 ? 0 : 0.12), bottom), w * 0.02),
    [0, 0, 0],
    { mode: 'multiply', opacity: 0.35 },
  );
  const lit = side > 0 ? u0 : u1;
  p.paint(p.mask(rect(lit - 0.006, spring, lit + 0.006, bottom), 1.5), [0.5, 0.36, 0.24], {
    mode: 'add',
    opacity: 0.6,
  });
  // Shelf, and a small vessel on it.
  p.paint(
    p.mask(rect(u0 - 0.02, bottom, u1 + 0.02, bottom + 0.018)),
    base.map((c) => c * 0.95),
  );
  p.paint(p.mask(rect(u0 - 0.02, bottom + 0.018, u1 + 0.02, bottom + 0.06), h * 0.012), [0, 0, 0], {
    mode: 'multiply',
    opacity: 0.4,
  });
  const vx = 0.5 + (R() - 0.5) * 0.15;
  const vh = 0.16 + R() * 0.08;
  p.paint(p.mask(ellipse(vx, bottom - vh * 0.45, (0.075 / p.aspect) * 0.8, vh * 0.5), 1), (u, v, out) => {
    const s = (u - (vx - 0.06)) / 0.12;
    const l = 0.15 + 0.7 * Math.max(0, Math.sin((side > 0 ? 1 - s : s) * Math.PI)) ** 2;
    out[0] = 0.3 * l + 0.04;
    out[1] = 0.22 * l + 0.03;
    out[2] = 0.17 * l + 0.03;
  });
  return p.soften(0.6);
}
