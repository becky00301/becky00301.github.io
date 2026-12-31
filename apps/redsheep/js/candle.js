// What a candle is made of, and how to draw it as SVG.

import { LAMB_PATH, FLAME_PATH, BOX } from './lamb-path.js';

export const PATTERNS = ['dots', 'mini', 'half', 'checker', 'tri', 'tri2', 'diamond', 'flower',
  'vline', 'hline', 'diag', 'grid', 'dgrid', 'rings', 'zigzag', 'cross', 'plain'];
/** Patterns drawn with lines, where line weight applies. */
export const LINE_PATTERNS = new Set(['vline', 'hline', 'diag', 'grid', 'dgrid', 'rings', 'zigzag', 'cross']);
export const COLORS = ['#d9051c', '#fe9f3e', '#ffd36d', '#9ca35a', '#3aaa7e', '#8bc3ed', '#a380a3', '#e7e3f8',
  '#ffebed', '#ffcece', '#fbf1e6', '#b4773c', '#5a4039', '#8d8d8d', '#000000'];
export const MOODS = ['arc', 'bouncy', 'float', 'sharp', 'flip', 'glide', 'squash', 'zigzag', 'twist', 'walk'];

/** Candles made before personalities existed jump the way their pattern used to. */
const MOOD_BY_PATTERN = {
  dots: 'bouncy', mini: 'bouncy', half: 'float', flower: 'float', checker: 'sharp',
  tri: 'flip', tri2: 'flip', diamond: 'flip', vline: 'glide', hline: 'glide', diag: 'glide',
  grid: 'glide', dgrid: 'glide', rings: 'squash', zigzag: 'zigzag', cross: 'twist', plain: 'arc',
};

export const DEFAULT_CANDLE = Object.freeze({
  p: 'checker', c: '#000000', len: .46, size: .36, lw: .56, px: .5, pos: .5, mood: 'bouncy',
});

export const LIMITS = { name: 16, wish: 200 };

// slider value (0..1) -> real value
export const patternScale = v => .15 * Math.pow(2 / .15, v);
export const lineWeight = v => v <= .56 ? .25 * Math.pow(12, v) : 1.006 * Math.pow(6 / 1.006, (v - .56) / .44);
export const candleScale = v => .7 + v * .652;

const unit = (v, fallback) => (v == null || !Number.isFinite(+v)) ? fallback : Math.min(1, Math.max(0, +v));

/** Make any stored or typed value a safe candle. */
export function cleanCandle(v = {}) {
  const p = PATTERNS.includes(v.p) ? v.p : 'plain';
  return {
    p,
    c: /^#[0-9a-f]{6}$/i.test(v.c) ? v.c.toLowerCase() : '#000000',
    len: unit(v.len, DEFAULT_CANDLE.len),
    size: unit(v.size, DEFAULT_CANDLE.size),
    lw: unit(v.lw, DEFAULT_CANDLE.lw),
    px: unit(v.px, .5),
    pos: unit(v.pos, .5),
    mood: MOODS.includes(v.mood) ? v.mood : (MOOD_BY_PATTERN[p] || 'arc'),
    name: String(v.name ?? '').trim().slice(0, LIMITS.name),
    wish: String(v.wish ?? '').slice(0, LIMITS.wish),
    at: Number(v.at) || 0,
  };
}

// ---------- pattern tiles (exported from Figma) ----------

let tiles = null;
export async function loadPatterns(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`patterns: ${res.status}`);
  tiles = await res.json();
}

function tileBody(p, color, weight) {
  return tiles[p].body
    .replace(/black/g, color)
    .replace(/stroke-width="([\d.]+)"/g, (_, n) => `stroke-width="${(n * weight).toFixed(3)}"`);
}

let uid = 0;

/** <pattern> that fills the lamb, positioned like in Figma (frame centre 960,540 -> lamb centre). */
function patternDef(id, c) {
  const d = tiles[c.p], sc = patternScale(c.size), w = d.Tx * sc, h = d.Ty * sc;
  const tx = 59.5 - (960 - d.X0) * sc + (c.px - .5) * w;
  const ty = 93 - (540 - d.Y0) * sc + (c.pos - .5) * h;
  return `<pattern id="${id}" patternUnits="userSpaceOnUse" width="${w}" height="${h}" viewBox="${d.X0} ${d.Y0} ${d.Tx} ${d.Ty}" patternTransform="translate(${tx} ${ty})">${tileBody(c.p, c.c, lineWeight(c.lw))}</pattern>`;
}

/** Flat lamb candle with outline and flame, for the letter and as a fallback. */
export function lambSVG(c) {
  const id = `lamb${++uid}`;
  const fill = c.p === 'plain' ? c.c : `url(#${id}p)`;
  return `<svg viewBox="0 0 ${BOX.w} ${BOX.h}" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
  <defs>
    ${c.p === 'plain' ? '' : patternDef(`${id}p`, c)}
    <radialGradient id="${id}g" cx="0" cy="0" r="1" gradientUnits="userSpaceOnUse" gradientTransform="translate(96.5 24) rotate(90) scale(13.5 9.64)"><stop stop-color="#69BAF0"/><stop offset="1" stop-color="#FFE681"/></radialGradient>
    <filter id="${id}b" x="80" y="-2" width="34" height="40" filterUnits="userSpaceOnUse"><feGaussianBlur stdDeviation="2"/></filter>
  </defs>
  <path d="${FLAME_PATH}" fill="url(#${id}g)" filter="url(#${id}b)"/>
  <path d="${LAMB_PATH}" stroke="${c.c}" stroke-width="6" stroke-linejoin="round" fill="#fff"/>
  <path d="${LAMB_PATH}" fill="${fill}"/>
</svg>`;
}

/** The face of the 3D candle: the pattern over white, 4x the lamb box for a sharp texture. */
export function faceSVG(c) {
  const id = `face${++uid}`;
  const inner = c.p === 'plain'
    ? `<rect width="${BOX.w}" height="${BOX.h}" fill="${c.c}"/>`
    : `<defs>${patternDef(id, c)}</defs><rect width="${BOX.w}" height="${BOX.h}" fill="#fff"/><rect width="${BOX.w}" height="${BOX.h}" fill="url(#${id})"/>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" fill="none" width="${BOX.w * 4}" height="${BOX.h * 4}" viewBox="0 0 ${BOX.w} ${BOX.h}">${inner}</svg>`;
}

/** CSS background for a pattern swatch. */
export function swatchStyle(p) {
  if (p === 'plain') return 'background:#fff';
  const d = tiles[p], sc = p === 'cross' ? .297 : .381;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" fill="none" width="${d.Tx}" height="${d.Ty}" viewBox="${d.X0} ${d.Y0} ${d.Tx} ${d.Ty}">${tileBody(p, '#000000', 1)}</svg>`;
  const x = (d.X0 + d.Tx / 2 - 960) * sc, y = (d.Y0 + d.Ty / 2 - 540) * sc;
  return `background:#fff url("data:image/svg+xml,${encodeURIComponent(svg)}") calc(50% + ${x}px) calc(50% + ${y}px) / ${d.Tx * sc}px ${d.Ty * sc}px repeat`;
}

// ---------- jumps ----------

/**
 * Keyframes per personality: [time, progress along the path, lift (px at full size), roll (deg), scaleX, scaleY].
 * `turn` adds a full spin in depth; others lean towards the viewer mid-air.
 */
export const JUMPS = {
  arc:    { k: [[0, 0, 0, 0, 1, 1], [.2, .15, -8, -14, 1, 1], [.55, .55, -125, 4, 1, 1], [.85, .92, -6, 8, 1, 1], [1, 1, 0, 0, 1, 1]] },
  bouncy: { k: [[0, 0, 0, 0, 1, 1], [.1, .04, -28, -6, 1, 1], [.2, .08, 0, 0, 1.1, .9], [.3, .14, -12, -14, .94, 1.06], [.6, .6, -135, 6, 1, 1], [.84, .95, 0, 0, 1.12, .88], [.92, .98, -14, 0, 1, 1], [1, 1, 0, 0, 1, 1]] },
  float:  { k: [[0, 0, 0, 0, 1, 1], [.25, .2, -70, -10, 1, 1], [.5, .5, -155, -4, 1, 1], [.75, .8, -95, 6, 1, 1], [1, 1, 0, 0, 1, 1]], turn: true, ease: 'inOut' },
  sharp:  { k: [[0, 0, 0, 0, 1, 1], [.15, .04, 4, 0, 1.12, .88], [.45, .5, -95, 0, 1, 1], [.75, .95, 0, 0, 1.14, .86], [.88, 1, 0, 0, .97, 1.03], [1, 1, 0, 0, 1, 1]] },
  flip:   { k: [[0, 0, 0, 0, 1, 1], [.2, .15, -25, -20, 1, 1], [.5, .5, -145, -180, 1, 1], [.8, .88, -25, -340, 1, 1], [1, 1, 0, -360, 1, 1]] },
  glide:  { k: [[0, 0, 0, 0, 1, 1], [.25, .25, -75, -8, 1, 1], [.75, .75, -85, -2, 1, 1], [1, 1, 0, 0, 1, 1]], ease: 'linear' },
  squash: { k: [[0, 0, 0, 0, 1, 1], [.15, .03, 0, 0, 1.18, .78], [.25, .1, -40, -10, .88, 1.12], [.55, .55, -140, 0, 1, 1], [.8, .95, 0, 0, 1.22, .74], [.9, .98, -8, 0, .95, 1.06], [1, 1, 0, 0, 1, 1]] },
  zigzag: { k: [[0, 0, 0, 0, 1, 1], [.25, .25, -115, -15, 1, 1], [.42, .42, -45, 6, 1, 1], [.62, .62, -145, -15, 1, 1], [.82, .86, -35, 8, 1, 1], [1, 1, 0, 0, 1, 1]] },
  twist:  { k: [[0, 0, 0, 0, 1, 1], [.2, .2, -45, -25, 1, 1], [.5, .55, -125, 25, 1, 1], [.8, .9, -20, -15, 1, 1], [1, 1, 0, 0, 1, 1]], turn: true },
  walk:   { k: [[0, 0, 0, 0, 1, 1], [.25, .25, -10, 0, 1, 1], [.5, .5, 0, 0, 1, 1], [.75, .75, -10, 0, 1, 1], [1, 1, 0, 0, 1, 1]], ease: 'inOut', walk: true },
};
export const JUMP_MS = 1300;

const EASES = {
  linear: t => t,
  inOut: t => t < .5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2,
  // close to cubic-bezier(.35, 0, .4, 1)
  default: t => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2,
};

/** Sample a jump at time t (0..1): {progress, lift, roll, sx, sy, turn}. */
export function sampleJump(mood, t) {
  const j = JUMPS[mood] || JUMPS.arc, e = (EASES[j.ease] || EASES.default)(Math.min(1, Math.max(0, t)));
  const k = j.k;
  let i = 1;
  while (i < k.length - 1 && k[i][0] < e) i++;
  const a = k[i - 1], b = k[i], f = b[0] === a[0] ? 1 : (e - a[0]) / (b[0] - a[0]);
  const lerp = n => a[n] + (b[n] - a[n]) * f;
  return {
    progress: lerp(1), lift: lerp(2), roll: lerp(3), sx: lerp(4), sy: lerp(5),
    turn: j.turn ? e * Math.PI * 2 : (j.walk ? 0 : Math.sin(e * Math.PI) * 1.1),
  };
}
