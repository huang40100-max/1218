/*
 * Tree engine
 * -----------------------------------------------------------------------------
 * getCloud(text, style) builds a 3D point cloud for a tree whose needles are only
 * ever sampled above the QR code's DARK modules. Seen from straight above, the
 * tree therefore traces the code itself.
 *
 * draw(ctx, W, H, cloud, opts) renders one frame as monospace glyphs through a
 * per-cell z-buffer, then layers the star, crisp QR squares, snow and glow.
 *
 * Camera: opts.cam 0 = straight down (QR), 1 = almost side-on (tree).
 */
import { encodeQR, type QR } from './qr';
import type { TreeStyle } from './styles';

type RGB = [number, number, number];

export const MONO = '"Geist Mono", ui-monospace, SFMono-Regular, Menlo, monospace';

// ---- small maths helpers ------------------------------------------------------
export const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
export const smooth = (a: number, b: number, v: number) => {
  const t = clamp01((v - a) / (b - a));
  return t * t * (3 - 2 * t);
};
export const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

function hash(a: number, b: number, s: number): number {
  let h = Math.imul(a | 0, 0x27d4eb2d) ^ Math.imul(b | 0, 0x165667b1) ^ Math.imul((s | 0) + 7, 0x9e3779b1);
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function strSeed(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

const rgb = (hex: string): RGB => {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};
const mix = (a: RGB, b: RGB, t: number): RGB => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const css = (c: RGB, k = 1) => {
  // quantise a little so glyphs batch into fewer fillStyle groups
  const q = (v: number) => Math.min(255, Math.round((v * k) / 3) * 3);
  return `rgb(${q(c[0])},${q(c[1])},${q(c[2])})`;
};
const luma = (c: RGB) => (c[0] * 0.3 + c[1] * 0.59 + c[2] * 0.11) / 255;
/** Brighten a colour until it reads clearly against the near-black ground. */
function lift(c: RGB, min = 0.58): RGB {
  const L = luma(c);
  const k = L < min ? min / Math.max(L, 0.04) : 1;
  return mix([c[0] * k, c[1] * k, c[2] * k], [255, 255, 255], 0.06);
}

// ---- geometry -----------------------------------------------------------------
const enum Kind {
  Needle, Tip, Ornament, Light, Garland, Snow, Lace, Trunk, Heart, Bauble, BaubleCap, GroundDark, GroundLight,
}

interface Geo {
  N: number; Q: number; S: number; C: number; R0: number; H: number; T: number;
}

function makeGeo(N: number): Geo {
  const Q = 4, S = N + 2 * Q;
  return { N, Q, S, C: S / 2, R0: N * 0.5, H: Math.round(N * 1.1), T: 5 };
}

/** Outer radius at height y: a cone cut into T flared tiers. */
function radiusAt(g: Geo, y: number) {
  const u = clamp01(y / g.H);
  let tier = ((1 - u) * g.T) % 1;
  if (u <= 0) tier = 0.999;
  const env = g.R0 * (1 - u) + 1.3;
  return { R: env * (0.7 + 0.3 * tier), tier };
}

export interface Cloud {
  style: TreeStyle;
  qr: QR;
  g: Geo;
  tree: boolean;
  n: number;
  nTree: number;
  X: Float32Array; Y: Float32Array; Z: Float32Array;
  NX: Float32Array; NY: Float32Array; NZ: Float32Array;
  K: Uint8Array; C: Uint8Array; RN: Float32Array; GR: Float32Array;
  pal: RGB[];
}

const cloudCache = new Map<string, Cloud>();

export function getCloud(text: string, style: TreeStyle): Cloud {
  const ck = style.key + '\u0000' + text;
  const hit = cloudCache.get(ck);
  if (hit) return hit;
  if (cloudCache.size > 24) cloudCache.clear();

  const qr = encodeQR(text);
  const g = makeGeo(qr.N);
  const isTree = style.key !== 'plain';
  const R = rng(strSeed(ck));
  const pal: RGB[] = [];
  const palIdx = new Map<string, number>();
  const P = (hex: string) => {
    let i = palIdx.get(hex);
    if (i === undefined) { i = pal.length; palIdx.set(hex, i); pal.push(rgb(hex)); }
    return i;
  };
  style.leaf.forEach(P); // shades 0..2 are always the needle palette

  const X: number[] = [], Y: number[] = [], Z: number[] = [];
  const NX: number[] = [], NY: number[] = [], NZ: number[] = [];
  const K: number[] = [], C: number[] = [], RN: number[] = [], GR: number[] = [];
  const push = (x: number, y: number, z: number, nx: number, ny: number, nz: number, k: Kind, c: number, gr: number) => {
    X.push(x); Y.push(y); Z.push(z); NX.push(nx); NY.push(ny); NZ.push(nz); K.push(k); C.push(c); RN.push(R()); GR.push(gr);
  };

  // dark modules under the tree's footprint, in world coords (x = column, z = row)
  const dl: [number, number][] = [];
  for (let r = 0; r < g.N; r++) for (let c = 0; c < g.N; c++) {
    if (!qr.dark[r * g.N + c]) continue;
    if (Math.hypot(c + g.Q + 0.5 - g.C, r + g.Q + 0.5 - g.C) < g.R0 + 1.6) dl.push([c + g.Q, r + g.Q]);
  }

  if (isTree && dl.length) {
    const want = Math.min(68000, 1800 * g.N);
    let tries = 0;
    while (X.length < want && tries < want * 40) {
      tries++;
      const m = dl[Math.floor(R() * dl.length)];
      const x = m[0] + 0.05 + R() * 0.9, z = m[1] + 0.05 + R() * 0.9, y = R() * g.H;
      const dx = x - g.C, dz = z - g.C, r = Math.hypot(dx, dz) || 0.001;
      const pr = radiusAt(g, y);
      if (r > pr.R || r < pr.R - 5) continue;
      const outer = r > pr.R - 1.3, h = R();
      let kind = Kind.Needle, col = 0;
      const spiral = (((Math.atan2(dz, dx) / (Math.PI * 2) + (y / g.H) * 3.2) % 1) + 1) % 1;
      if (style.lace && outer && pr.tier > 0.86) { kind = Kind.Lace; col = P(style.lace); }
      else if (style.snow && outer && pr.tier < 0.3 && h < style.snow.amount) { kind = Kind.Snow; col = P(style.snow.color); }
      else if (style.garland && outer && spiral < 0.05) { kind = Kind.Garland; col = P(style.garland); }
      else if (style.hearts && outer && h < 0.003) { kind = Kind.Heart; col = P('#FF7AB8'); }
      else if (outer && h > 0.82) { kind = Kind.Tip; col = P(style.tip); }
      else if (outer && h < style.ornamentRate * 0.5) { kind = Kind.Ornament; col = P(style.ornaments[Math.floor(R() * style.ornaments.length)]); }
      else if (outer && h < style.ornamentRate * 0.5 + style.lightRate) { kind = Kind.Light; col = P(style.lights[Math.floor(R() * style.lights.length)]); }
      push(x, y, z, dx / r, 0.35, dz / r, kind, col, (y / g.H) * 0.8 + R() * 0.15);
    }

    // spherical baubles hung on the outer shell, kept apart by a minimum gap
    const placed: [number, number, number, number, number][] = [];
    const cap = P('#D9B45A');
    for (let att = 0; placed.length < style.baubleCount && att < 9000; att++) {
      const by = g.H * (0.06 + R() * 0.8), bp = radiusAt(g, by);
      if (bp.tier < 0.4 && R() < 0.8) continue; // favour the flared hem of each tier
      const br = (1 + R() * 0.3) * (1 - (by / g.H) * 0.35);
      const ba = R() * Math.PI * 2, bR = bp.R - br * 0.15;
      const bx = g.C + Math.cos(ba) * bR, bz = g.C + Math.sin(ba) * bR;
      let ok = true;
      for (const q of placed) if (Math.hypot(q[0] - bx, q[1] - by, q[2] - bz) < q[3] + br + style.baubleGap) { ok = false; break; }
      if (!ok) continue;
      placed.push([bx, by, bz, br, P(style.baubles[placed.length % style.baubles.length])]);
    }
    for (const b of placed) {
      const cnt = Math.round(320 * b[3] * b[3]);
      for (let i = 0; i < cnt; i++) {
        const ny = R() * 2 - 1, th = R() * Math.PI * 2, s = Math.sqrt(1 - ny * ny);
        const nx = s * Math.cos(th), nz = s * Math.sin(th);
        const isCap = ny > 0.88;
        push(b[0] + nx * b[3], b[1] + ny * b[3] * 0.95, b[2] + nz * b[3], nx, ny, nz,
          isCap ? Kind.BaubleCap : Kind.Bauble, isCap ? cap : b[4], (b[1] / g.H) * 0.8 + 0.05);
      }
    }

    // a short trunk, also standing on dark modules
    const trunk = P(style.trunk);
    const core = dl.filter((m) => Math.hypot(m[0] + 0.5 - g.C, m[1] + 0.5 - g.C) < 2.4);
    for (let i = 0; core.length && i < 1500; i++) {
      const m = core[Math.floor(R() * core.length)];
      const x = m[0] + R(), z = m[1] + R(), r = Math.hypot(x - g.C, z - g.C) || 1;
      if (r > 1.8) continue;
      push(x, R() * g.H * 0.16, z, (x - g.C) / r, 0, (z - g.C) / r, Kind.Trunk, trunk, R() * 0.08);
    }
  }
  const nTree = X.length;

  // the code itself, printed on the ground as faint glyphs (2 x 2 per module)
  for (let gz = 0; gz < g.S; gz++) for (let gx = 0; gx < g.S; gx++) {
    const mx = gx - g.Q, mz = gz - g.Q;
    const d = mx >= 0 && mz >= 0 && mx < g.N && mz < g.N && qr.dark[mz * g.N + mx] === 1;
    for (let s = 0; s < 4; s++) {
      push(gx + 0.25 + (s & 1) * 0.5, 0, gz + 0.25 + (s >> 1) * 0.5, 0, 1, 0, d ? Kind.GroundDark : Kind.GroundLight, 0, 0);
    }
  }

  const cloud: Cloud = {
    style, qr, g, tree: isTree, n: X.length, nTree,
    X: new Float32Array(X), Y: new Float32Array(Y), Z: new Float32Array(Z),
    NX: new Float32Array(NX), NY: new Float32Array(NY), NZ: new Float32Array(NZ),
    K: new Uint8Array(K), C: new Uint8Array(C), RN: new Float32Array(RN), GR: new Float32Array(GR), pal,
  };
  cloudCache.set(ck, cloud);
  return cloud;
}

// ---- rendering ----------------------------------------------------------------
export interface DrawOpts {
  /** 0 = straight down, 1 = side-on */
  cam: number;
  /** spin angle, radians */
  yaw: number;
  time: number;
  /** QR square assembly progress 0..1 */
  build: number;
  /** tree growth 0..1 */
  grow: number;
  /** glyph size in CSS px */
  fs: number;
  dpr: number;
  /** fraction of the available area to fill */
  fill: number;
  /** horizontal centre and usable width of the scene, CSS px */
  cx: number;
  areaW: number;
  /** extra downward nudge for the tree view, CSS px */
  treeDrop?: number;
  snow: boolean;
  baubles: boolean;
  /** glow multiplier (0 disables) */
  bloom: number;
  /** background star field */
  sky: boolean;
  background?: string;
}

const RAMP_ASCII = '.:-=+*#%@';
const RAMP_DOTS = '\u00B7\u00B7\u2219\u2022\u2022\u25CF\u25CF';
const RAMP_BLOCKS = '.:\u2591\u2591\u2592\u2593\u2588';
const GLITCH_POOL = '!<>/\\[]{}=+*^?#%@&$';
const STAR_RAMP = '@@@%%##**+';

let zbuf = new Float32Array(0);
let pbuf = new Int32Array(0);
const flakes = Array.from({ length: 260 }, (_, i) => ({
  x: hash(i, 1, 41), y: hash(i, 2, 41), sp: 0.025 + 0.05 * hash(i, 3, 41), ph: hash(i, 4, 41) * 6.283,
}));

let glowA: HTMLCanvasElement | null = null;
let glowB: HTMLCanvasElement | null = null;

export function draw(ctx: CanvasRenderingContext2D, W: number, H: number, cloud: Cloud, o: DrawOpts) {
  const { style, g } = cloud;
  const dpr = o.dpr, fs = o.fs, cw = fs * 0.6, ch = fs * 1.12;
  const cols = Math.floor(W / cw), rows = Math.floor(H / ch), nc = cols * rows;
  if (zbuf.length < nc) { zbuf = new Float32Array(nc); pbuf = new Int32Array(nc); }
  zbuf.fill(-1e9, 0, nc);
  pbuf.fill(-1, 0, nc);

  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = 'source-over';
  ctx.fillStyle = o.background ?? '#0B0B0E';
  ctx.fillRect(0, 0, W, H);

  const cam = clamp01(o.cam);
  const al = ((90 - 78 * cam) * Math.PI) / 180, sa = Math.sin(al), ca = Math.cos(al);
  const cy = Math.cos(o.yaw), sy = Math.sin(o.yaw);

  // framing: fit the code top-down and the whole tree side-on, then blend between the two
  const S = g.S;
  const zoomQ = Math.min(o.areaW * o.fill, H * o.fill) / S;
  const al1 = (12 * Math.PI) / 180, sa1 = Math.sin(al1), ca1 = Math.cos(al1);
  const topY = (g.H + 5.5) * ca1, botY = (S / 2) * sa1;
  const zoomT = Math.min((o.areaW * o.fill * 0.95) / (2 * g.R0 + 4), (H * o.fill) / (topY + botY));
  const oyT = H / 2 + ((topY - botY) / 2) * zoomT + (o.treeDrop ?? 0);
  const m = easeInOut(cam);
  const zoom = zoomQ + (zoomT - zoomQ) * m;
  const ox = o.cx, oy = H / 2 + (oyT - H / 2) * m;
  const persp = 0.012 * cam;

  const project = (X: number, Y: number, Z: number) => {
    const xr = X * cy - Z * sy, zr = X * sy + Z * cy, pf = 1 / (1 - zr * persp);
    return [ox + xr * zoom * pf, oy + (zr * sa - Y * ca) * zoom * pf, zr * ca + Y * sa] as const;
  };

  const treeA = cloud.tree ? smooth(0.06, 0.42, cam) : 0;
  const groundA = smooth(0.3, 0.8, cam);
  const grow = clamp01(o.grow);
  const t = o.time;

  // ---- project points into the cell z-buffer
  if (treeA > 0.01 || groundA > 0.01) {
    const swayAmp = 0.35 * cam;
    for (let k = 0; k < cloud.n; k++) {
      const kind = cloud.K[k];
      const ground = kind >= Kind.GroundDark;
      if (ground ? groundA <= 0.01 : treeA <= 0.01) continue;
      if (!ground) {
        if (grow < cloud.GR[k]) continue;
        if (!o.baubles && (kind === Kind.Bauble || kind === Kind.BaubleCap)) continue;
      }
      const Y = cloud.Y[k];
      let X = cloud.X[k] - g.C;
      const Z = cloud.Z[k] - g.C;
      if (!ground && swayAmp > 0) {
        const hh = Y / g.H;
        X += Math.sin(t * 1.1 + Y * 0.08) * swayAmp * hh * hh;
      }
      const xr = X * cy - Z * sy, zr = X * sy + Z * cy, pf = 1 / (1 - zr * persp);
      const sx = ox + xr * zoom * pf, syy = oy + (zr * sa - Y * ca) * zoom * pf;
      const c = Math.floor(sx / cw), r = Math.floor(syy / ch);
      if (c < 0 || r < 0 || c >= cols || r >= rows) continue;
      const cell = r * cols + c, dep = zr * ca + Y * sa;
      if (dep > zbuf[cell]) { zbuf[cell] = dep; pbuf[cell] = k; }
    }
  }

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `${fs}px ${MONO}`;

  // ---- sky: faint dust and twinkling stars, stronger in the tree view
  if (o.sky) {
    ctx.fillStyle = '#FFFFFF';
    const skyA = 0.25 + 0.75 * cam;
    for (let r = 0; r < rows; r += 1) for (let c = 0; c < cols; c += 1) {
      const n = hash(c, r, 97);
      if (n > 0.05) continue;
      ctx.globalAlpha = (0.04 + 0.08 * hash(c, r, 98)) * skyA;
      ctx.fillText(n < 0.012 ? ':' : '.', c * cw + cw / 2, r * ch + ch / 2);
    }
    for (let i = 0; i < 120; i++) {
      const tw = 0.5 + 0.5 * Math.sin(t * (0.7 + hash(i, 3, 91)) + i);
      ctx.globalAlpha = (0.06 + 0.34 * tw) * cam;
      const h = hash(i, 4, 91);
      ctx.fillText(h < 0.15 ? '+' : h < 0.3 ? '*' : '.', hash(i, 1, 91) * W, hash(i, 2, 91) * H * 0.85);
    }
    ctx.globalAlpha = 1;
  }

  // ---- star on top (computed first so it masks the tip beneath it)
  const starA = cloud.tree ? smooth(0.35, 0.7, cam) * smooth(0.7, 1, grow) : 0;
  const starCells: [string, string, number, number][] = [];
  if (starA > 0.02) {
    const [scx, scy] = project(0, g.H + 2.4, 0);
    const Ro = Math.max(3.4 * zoom, cw * 3), Ri = Ro * 0.46;
    const core = rgb(style.starCore), edge = rgb(style.star), pulse = 0.88 + 0.12 * Math.sin(t * 2.2);
    const spin = Math.sin(t * 0.6) * 0.12;
    const c0 = Math.floor((scx - Ro) / cw), c1 = Math.ceil((scx + Ro) / cw);
    const r0 = Math.floor((scy - Ro) / ch), r1 = Math.ceil((scy + Ro) / ch);
    for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) {
      if (c < 0 || r < 0 || c >= cols || r >= rows) continue;
      const px = c * cw + cw / 2, py = r * ch + ch / 2, dx = px - scx, dy = py - scy, rr = Math.hypot(dx, dy);
      const th = Math.atan2(dx, -dy) + spin;
      const f = (((th / ((Math.PI * 2) / 5)) % 1) + 1) % 1, tip = 1 - Math.min(f, 1 - f) * 2;
      if (rr > Ri + (Ro - Ri) * Math.pow(tip, 1.8)) continue;
      const d = rr / Ro;
      starCells.push([STAR_RAMP.charAt(Math.min(STAR_RAMP.length - 1, Math.floor(d * STAR_RAMP.length))),
        css(mix(core, edge, clamp01(d * 1.4)), pulse * (1.1 - d * 0.2)), px, py]);
      if (starA > 0.5) pbuf[r * cols + c] = -1;
    }
  }

  // ---- shade every visible cell into colour groups
  const groups = new Map<string, number[]>();
  const glyphs: string[] = [];
  const emit = (col: string, chr: string, x: number, y: number) => {
    let arr = groups.get(col);
    if (!arr) { arr = []; groups.set(col, arr); }
    arr.push(glyphs.length, x, y);
    glyphs.push(chr);
  };
  const ramp = style.glyphs === 'dots' ? RAMP_DOTS : style.glyphs === 'blocks' ? RAMP_BLOCKS : RAMP_ASCII;
  const white: RGB = [255, 255, 255];
  const fr = Math.floor(t * 9);

  for (let cell = 0; cell < nc; cell++) {
    const p = pbuf[cell];
    if (p < 0) continue;
    const kind = cloud.K[p], rn = cloud.RN[p];
    const x = (cell % cols) * cw + cw / 2, y = Math.floor(cell / cols) * ch + ch / 2;

    if (kind === Kind.GroundDark) { emit(css(white, 0.5 * groundA), ':', x, y); continue; }
    if (kind === Kind.GroundLight) { if (rn < 0.55) emit(css(white, 0.2 * groundA), '.', x, y); continue; }

    const base = cloud.pal[cloud.C[p]];
    const nx = cloud.NX[p], ny = cloud.NY[p], nz = cloud.NZ[p];
    const nxr = nx * cy - nz * sy, nzr = nx * sy + nz * cy;
    const facing = nzr * ca + ny * sa, up = ny * ca - nzr * sa;
    const A = treeA;

    if (kind === Kind.Bauble || kind === Kind.BaubleCap) {
      if (kind === Kind.BaubleCap) { emit(css(mix(base, white, 0.2), A), '=', x, y); continue; }
      const diff = Math.max(0, -0.42 * nxr + 0.5 * up + 0.76 * facing);
      const spec = Math.pow(Math.max(0, -0.3 * nxr + 0.42 * up + 0.86 * facing), 30);
      const rim = Math.pow(1 - Math.max(0, facing), 2.2);
      let chr: string, col: string;
      if (spec > 0.45) { chr = '@'; col = css(white, A); }
      else if (spec > 0.1) { chr = '*'; col = css(mix(base, white, 0.6), 1.1 * A); }
      else if (rim > 0.65 && nxr < 0.1) { chr = '+'; col = css(mix(base, white, 0.45), 1.1 * A); }
      else {
        chr = diff > 0.62 ? '@' : diff > 0.44 ? '%' : diff > 0.28 ? 'O' : diff > 0.14 ? 'o' : '.';
        col = css(base, (0.3 + 1.15 * diff) * A);
      }
      emit(col, chr, x, y);
      continue;
    }

    const depthFog = 0.74 + 0.26 * clamp01(zbuf[cell] / (g.R0 + 2) * 0.5 + 0.5);
    const lum = clamp01((0.46 + 0.32 * Math.max(0, facing) - 0.16 * nxr + (rn - 0.5) * 0.5) * depthFog);
    let chr: string, col: string;
    switch (kind) {
      case Kind.Needle: {
        const shade = lum < 0.38 ? 0 : lum < 0.64 ? 1 : 2;
        chr = ramp.charAt(Math.min(ramp.length - 1, Math.floor(lum * ramp.length)));
        if (style.glitch && rn > 0.975 && (fr + Math.floor(rn * 1000)) % 6 === 0) {
          chr = GLITCH_POOL.charAt(Math.floor(hash(cell, fr, 5) * GLITCH_POOL.length));
        }
        col = css(cloud.pal[shade], (0.75 + 0.5 * lum) * A);
        break;
      }
      case Kind.Tip: chr = rn < 0.6 ? '@' : '%'; col = css(base, (0.72 + 0.3 * lum) * A); break;
      case Kind.Ornament: chr = style.glyphs === 'dots' ? '\u25CF' : 'oO@0'.charAt(Math.floor(rn * 4)); col = css(base, (0.8 + 0.4 * lum) * A); break;
      case Kind.Light: {
        const tw = Math.sin(t * 1.7 + rn * 60);
        chr = tw > 0.3 ? '*' : tw > -0.3 ? '+' : '\u00B7';
        col = css(mix(base, white, tw > 0.3 ? 0.35 : 0), (0.6 + 0.5 * (tw * 0.5 + 0.5)) * A);
        break;
      }
      case Kind.Garland: chr = rn < 0.5 ? '~' : '='; col = css(base, (0.65 + 0.55 * lum) * A); break;
      case Kind.Snow: chr = rn < 0.45 ? '@' : rn < 0.8 ? '%' : '*'; col = css(base, (0.75 + 0.4 * lum) * A); break;
      case Kind.Lace: chr = rn < 0.45 ? '%' : rn < 0.8 ? '~' : '*'; col = css(base, (0.8 + 0.4 * lum) * A); break;
      case Kind.Heart: chr = '\u2665'; col = css(base, A); break;
      default: chr = rn < 0.5 ? '#' : '|'; col = css(base, (0.6 + 0.5 * lum) * A);
    }
    emit(col, chr, x, y);
  }

  for (const [col, arr] of groups) {
    ctx.fillStyle = col;
    for (let j = 0; j < arr.length; j += 3) ctx.fillText(glyphs[arr[j]], arr[j + 1], arr[j + 2]);
  }

  if (starCells.length) {
    ctx.globalAlpha = starA;
    ctx.font = `600 ${fs}px ${MONO}`;
    for (const s of starCells) { ctx.fillStyle = s[1]; ctx.fillText(s[0], s[2], s[3]); }
    ctx.globalAlpha = 1;
    ctx.font = `${fs}px ${MONO}`;
  }

  // ---- crisp QR squares: assemble from the centre outward as the camera looks down
  const sqA = (1 - smooth(0.04, 0.5, cam)) * clamp01(o.build);
  if (sqA > 0.005) {
    const N = g.N;
    const palette = cloud.tree
      ? [style.leaf[0], style.leaf[1], style.leaf[2], style.leaf[1], ...style.baubles].map((h) => css(lift(rgb(h)), 1))
      : ['rgb(237,237,242)'];
    const finder = css(lift(rgb(style.finder), cloud.tree ? 0.5 : 0.6), 1);
    const quad = (x0: number, z0: number, x1: number, z1: number) => {
      const a = project(x0, 0, z0), b = project(x1, 0, z0), c = project(x1, 0, z1), d = project(x0, 0, z1);
      ctx.beginPath();
      ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.lineTo(c[0], c[1]); ctx.lineTo(d[0], d[1]);
      ctx.closePath();
      ctx.fill();
    };
    for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) {
      if (!cloud.qr.dark[r * N + c]) continue;
      const isFinder = (c < 7 && r < 7) || (c >= N - 7 && r < 7) || (c < 7 && r >= N - 7);
      const dist = Math.hypot(c + 0.5 - N / 2, r + 0.5 - N / 2) / (N * 0.71);
      const delay = isFinder ? 0.42 : Math.min(0.6, dist * 0.6 + hash(c, r, 87) * 0.04);
      const e = easeInOut(clamp01((sqA * 1.02 - delay) / 0.36));
      if (e <= 0.01) continue;
      const wx = c + g.Q + 0.5 - g.C, wz = r + g.Q + 0.5 - g.C, hz = 0.5 * (0.35 + 0.65 * e) + 0.015;
      const pick = hash(c, r, 83) < 0.78 ? Math.floor(hash(c, r, 84) * Math.min(4, palette.length)) : Math.floor(hash(c, r, 85) * palette.length);
      ctx.globalAlpha = e;
      ctx.fillStyle = isFinder ? finder : palette[pick];
      quad(wx - hz, wz - hz, wx + hz, wz + hz);
    }
    ctx.globalAlpha = 1;
  }

  // ---- falling snow
  if (o.snow && cloud.tree && cam > 0.05) {
    ctx.fillStyle = '#FFFFFF';
    const count = style.snow ? 240 : 110;
    for (let i = 0; i < count; i++) {
      const f = flakes[i];
      const fy = (((f.y + t * f.sp) % 1.1) - 0.05) * H, fx = f.x * W + Math.sin(t * 1.3 + f.ph) * 12;
      ctx.globalAlpha = smooth(0.2, 0.9, cam) * (0.25 + 0.55 * (f.sp / 0.075));
      ctx.fillText(i % 4 ? '.' : '*', fx, fy);
    }
    ctx.globalAlpha = 1;
  }

  // ---- glow: cheap downsampled blur added back on top
  const bl = style.bloom * o.bloom * smooth(0.2, 0.8, cam);
  if (bl > 0.01) {
    const cvs = ctx.canvas;
    const w1 = Math.max(1, Math.round(cvs.width / 4)), h1 = Math.max(1, Math.round(cvs.height / 4));
    const w2 = Math.max(1, Math.round(w1 / 2)), h2 = Math.max(1, Math.round(h1 / 2));
    glowA ??= document.createElement('canvas');
    glowB ??= document.createElement('canvas');
    if (glowA.width !== w1 || glowA.height !== h1) { glowA.width = w1; glowA.height = h1; }
    if (glowB.width !== w2 || glowB.height !== h2) { glowB.width = w2; glowB.height = h2; }
    const a = glowA.getContext('2d')!, b = glowB.getContext('2d')!;
    a.imageSmoothingEnabled = true; b.imageSmoothingEnabled = true;
    a.clearRect(0, 0, w1, h1); a.drawImage(cvs, 0, 0, w1, h1);
    b.clearRect(0, 0, w2, h2); b.drawImage(glowA, 0, 0, w2, h2);
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalCompositeOperation = 'lighter';
    ctx.imageSmoothingEnabled = true;
    ctx.globalAlpha = Math.min(0.75, bl * 0.55);
    ctx.drawImage(glowB, 0, 0, cvs.width, cvs.height);
    ctx.globalAlpha = Math.min(0.5, bl * 0.35);
    ctx.drawImage(glowA, 0, 0, cvs.width, cvs.height);
    ctx.restore();
  }
}
