// The scenery: a snowy Locust Walk on top, then a shaft that runs down through Penn's past.
// Everything is drawn at one "fat pixel" per foot of depth and scaled up without smoothing.
import { sprite } from './sprites.js';

export const FEET_PER_POINT = 10;
export const BOTTOM = 7000;
export const yearAt = depth => Math.round(2026 - (286 * Math.max(0, Math.min(BOTTOM, depth))) / BOTTOM);
export const depthOf = year => ((2026 - year) * BOTTOM) / 286;

const ZONES = [
  { from: 0, kind: 'earth' }, { from: 700, kind: 'stacks' }, { from: 1900, kind: 'machine' },
  { from: 2560, kind: 'cellar' }, { from: 3900, kind: 'vault' }, { from: 5500, kind: 'rock' }, { from: BOTTOM, kind: 'floor' },
];
const zoneAt = d => { let z = ZONES[0]; for (const x of ZONES) if (d >= x.from) z = x; return z.kind; };
const BACKS = [[0, [31, 66, 126]], [500, [23, 52, 104]], [1500, [16, 38, 80]], [2600, [12, 29, 64]], [3900, [9, 21, 48]], [5500, [6, 14, 34]], [6600, [4, 8, 20]], [7000, [16, 13, 18]], [9000, [16, 13, 18]]];
function backAt(d) {
  for (let i = 1; i < BACKS.length; i++) if (d <= BACKS[i][0]) {
    const [a, A] = BACKS[i - 1], [b, B] = BACKS[i], t = Math.max(0, (d - a) / (b - a));
    return A.map((v, j) => v + (B[j] - v) * t);
  }
  return BACKS[BACKS.length - 1][1];
}
const css = (c, k = 1, a = 1) => `rgba(${c.map(v => Math.max(0, Math.min(255, Math.round(v * k)))).join(',')},${a})`;
function rng(seed) { let s = (seed * 2654435761) >>> 0 || 1; return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; }

const CHUNK = 120;
const BOOKS = ['#7d1f2b', '#2b5a9a', '#8a6a35', '#33604f', '#5b3f77', '#94482a', '#3b6f86', '#6d6f86', '#a0843f'];

export function createWorld(canvas, { calm = false } = {}) {
  const g = canvas.getContext('2d', { alpha: false });
  const month = new Date().getMonth();
  const season = month === 11 || month < 2 ? 'snow' : month < 5 ? 'petals' : month < 8 ? 'fireflies' : 'leaves';
  let PX = 2, W = 0, H = 0, wallL = 0, wallR = 0, sky = null, light = null;
  const chunks = new Map();
  const cam = { depth: 0, anchor: 0.62, speed: 0 };
  const hero = { x: 0, y: 0, tx: 0, ty: 0, pose: 'toast', tilt: 0, size: 1 };
  let bits = [], drift = [], wander = [], shake = 0, flash = 0, flashColor = '255,212,94', time = 0, glow = 0, running = true;

  function resize() {
    const w = canvas.clientWidth || innerWidth, h = canvas.clientHeight || innerHeight;
    PX = w >= 900 ? 3 : 2;
    W = Math.ceil(w / PX); H = Math.ceil(h / PX);
    canvas.width = W; canvas.height = H;
    g.imageSmoothingEnabled = false;
    const open = Math.min(W * 0.76, 250);
    wallL = Math.round((W - open) / 2); wallR = Math.round((W + open) / 2);
    chunks.clear(); sky = null; light = null;
    drift = Array.from({ length: Math.round(W * H / 1500) }, (_, i) => ({ x: Math.random() * W, y: Math.random() * H, v: 0.12 + Math.random() * 0.3, s: Math.random() * 9, big: i % 7 === 0 }));
  }

  // ---------- the surface ----------
  function drawSky() {
    const c = document.createElement('canvas'), SH = 460; c.width = W; c.height = SH;
    const s = c.getContext('2d'), r = rng(1740);
    const bands = [[11, 25, 66], [18, 38, 92], [32, 56, 122], [58, 80, 150], [104, 104, 168], [158, 122, 166], [214, 142, 148], [246, 176, 130], [252, 206, 146]];
    for (let y = 0; y < SH; y++) {
      const p = Math.max(0, (y - 60) / (SH - 90)) * (bands.length - 1), i = Math.min(bands.length - 2, Math.floor(p)), t = p - i;
      for (let x = 0; x < W; x++) {
        const dither = ((x % 2) * 2 + ((x + y) % 2) + (y % 2)) / 4;
        s.fillStyle = css(bands[t * 1.1 > dither * 0.98 + 0.05 ? i + 1 : i]);
        s.fillRect(x, y, 1, 1);
      }
    }
    for (let i = 0; i < W * 0.4; i++) { s.fillStyle = `rgba(233,238,248,${0.25 + r() * 0.6})`; s.fillRect(Math.floor(r() * W), Math.floor(r() * 190), 1, 1); }
    // a thin moon
    const mx = Math.round(W * 0.8), my = SH - 330;
    for (let y = -9; y <= 9; y++) for (let x = -9; x <= 9; x++) if (x * x + y * y <= 74 && (x + 4) ** 2 + (y + 2) ** 2 > 62) { s.fillStyle = '#fff1cf'; s.fillRect(mx + x, my + y, 1, 1); }
    // clouds: stacked slabs, flat underneath
    const cloud = (cx, cy, w, a) => { for (let i = 0; i < 5; i++) { const ww = w * (1 - i * 0.19) * (0.86 + r() * 0.2), xx = cx - ww / 2 + (r() - 0.5) * w * 0.16; s.fillStyle = `rgba(${i > 2 ? '255,224,196' : '226,196,206'},${a})`; s.fillRect(Math.round(xx), Math.round(cy - i * 3), Math.round(ww), 3); } };
    cloud(W * 0.2, SH - 250, 62, 0.38); cloud(W * 0.72, SH - 226, 80, 0.32); cloud(W * 0.38, SH - 176, 96, 0.28); cloud(W * 0.95, SH - 158, 70, 0.3);

    const ground = SH, mid = W / 2;
    // far towers
    const tower = (x, w, h, col, lit) => {
      s.fillStyle = col; s.fillRect(x, ground - h, w, h);
      for (let yy = ground - h + 4; yy < ground - 14; yy += 5) for (let xx = x + 2; xx < x + w - 2; xx += 4) if (r() < lit) { s.fillStyle = r() < 0.8 ? 'rgba(255,212,130,.75)' : 'rgba(190,214,255,.6)'; s.fillRect(xx, yy, 2, 2); }
    };
    for (let i = 0; i < W / 26; i++) tower(Math.round(i * 26 + r() * 12), 12 + Math.floor(r() * 9), 46 + Math.floor(r() * 44), '#3d4b86', 0.16);
    tower(Math.round(mid - 92), 22, 122, '#2a3a74', 0.4); tower(Math.round(mid + 74), 22, 130, '#2a3a74', 0.42);
    // a green-stone Victorian hall with a steep roof and two pointed towers
    const wall = '#22335e', trim = '#31477c', roof = '#141f42', lit = '#ffd27a';
    const win = (x, y, w, h, on) => { s.fillStyle = on ? lit : '#121b39'; s.fillRect(x, y + 2, w, h - 2); s.fillRect(x + 1, y, Math.max(1, w - 2), 2); if (on) { s.fillStyle = 'rgba(180,96,40,.55)'; s.fillRect(x + Math.floor(w / 2), y, 1, h); s.fillRect(x, y + Math.floor(h / 2), w, 1); } };
    const hx = Math.round(mid), body = 58, half = 62;
    s.fillStyle = wall; s.fillRect(hx - half, ground - body, half * 2, body);
    s.fillStyle = trim; s.fillRect(hx - half, ground - body, half * 2, 2); s.fillRect(hx - half, ground - 30, half * 2, 1);
    for (let i = 0; i < 20; i++) { s.fillStyle = roof; s.fillRect(hx - half + 2 + Math.floor(i * 0.55), ground - body - 1 - i, half * 2 - 4 - Math.floor(i * 1.1), 1); }
    s.fillStyle = '#e9eef8'; s.fillRect(hx - half + 13, ground - body - 21, half * 2 - 26, 1);
    for (let i = 0; i < 6; i++) { const x = hx - half + 6 + i * 21; if (Math.abs(x + 3 - hx) < 12) continue; win(x, ground - 52, 6, 16, r() < 0.75); win(x + 9, ground - 52, 4, 16, r() < 0.55); win(x, ground - 25, 6, 15, r() < 0.7); win(x + 9, ground - 25, 4, 15, r() < 0.5); }
    const spire = (x, w, h) => {
      s.fillStyle = wall; s.fillRect(x - w / 2, ground - h, w, h); s.fillStyle = trim; s.fillRect(x - w / 2 - 1, ground - h, w + 2, 2);
      for (let i = 0; i < 30; i++) { const ww = Math.max(1, Math.round((w + 2) * (1 - i / 30))); s.fillStyle = roof; s.fillRect(Math.round(x - ww / 2), ground - h - 1 - i, ww, 1); if (i % 3 === 0) { s.fillStyle = 'rgba(233,238,248,.75)'; s.fillRect(Math.round(x - ww / 2), ground - h - 1 - i, Math.max(1, Math.floor(ww / 4)), 1); } }
      s.fillStyle = '#c9d4ea'; s.fillRect(Math.round(x), ground - h - 35, 1, 5);
      win(Math.round(x - 3), ground - h + 8, 6, 12, true); win(Math.round(x - 3), ground - h + 27, 6, 12, r() < 0.7);
    };
    spire(hx - 44, 18, 82); spire(hx + 44, 18, 82);
    // the entrance porch
    s.fillStyle = trim; s.fillRect(hx - 12, ground - 34, 24, 34); for (let i = 0; i < 12; i++) { s.fillStyle = roof; s.fillRect(hx - 12 + i, ground - 35 - i, 24 - i * 2, 1); }
    win(hx - 6, ground - 24, 12, 24, true);
    // bare trees with snow on the branches
    const tree = (x, h) => {
      const limb = (x0, y0, a, len, th) => {
        for (let i = 0; i < len; i++) { const xx = Math.round(x0 + Math.cos(a) * i), yy = Math.round(y0 + Math.sin(a) * i); s.fillStyle = '#0e1732'; s.fillRect(xx, yy, th, th); if (season === 'snow' && th < 3 && Math.abs(Math.cos(a)) > 0.45) { s.fillStyle = 'rgba(233,238,248,.8)'; s.fillRect(xx, yy - 1, 1, 1); } else if (season !== 'snow' && th === 1 && r() < 0.5) { s.fillStyle = { petals: '#f3b6c8', leaves: '#d8742c', fireflies: '#2f6b4c' }[season]; s.fillRect(xx - 1, yy - 1, 3, 2); } }
        if (len > 6) for (const k of [-1, 1]) limb(x0 + Math.cos(a) * len, y0 + Math.sin(a) * len, a + k * (0.35 + r() * 0.35), len * (0.6 + r() * 0.15), Math.max(1, th - 1));
      };
      limb(x, ground, -Math.PI / 2, h, 3);
    };
    tree(Math.round(mid - 108), 34); tree(Math.round(mid + 112), 38); if (W > 260) { tree(Math.round(mid - 170), 40); tree(Math.round(mid + 178), 34); }
    sky = c;
  }
  const LAMPS = [-78, 78, -150, 150, -222, 222];
  function lamp(x, y) {
    g.fillStyle = '#0b1229'; g.fillRect(x, y - 30, 2, 30); g.fillRect(x - 2, y - 2, 6, 2); g.fillRect(x - 2, y - 31, 6, 1); g.fillRect(x - 1, y - 38, 4, 1); g.fillRect(x, y - 40, 2, 2);
    const f = 0.85 + 0.15 * Math.sin(time * 5 + x);
    for (const [R, a] of [[13, 0.07], [9, 0.1], [6, 0.16]]) disc(x + 1, y - 34, R, `rgba(255,212,120,${a * f})`);
    g.fillStyle = '#fff0b8'; g.fillRect(x - 1, y - 37, 4, 6);
    if (season === 'snow') { g.fillStyle = '#e9eef8'; g.fillRect(x - 1, y - 39, 4, 1); }
  }
  function disc(cx, cy, R, color) { g.fillStyle = color; for (let y = -R; y <= R; y++) { const w = Math.floor(Math.sqrt(R * R - y * y)); g.fillRect(cx - w, cy + y, w * 2 + 1, 1); } }

  // ---------- the shaft ----------
  function chunk(i) {
    const id = i;
    if (chunks.has(id)) return chunks.get(id);
    const c = document.createElement('canvas'); c.width = W; c.height = CHUNK;
    const s = c.getContext('2d'), top = i * CHUNK, r = rng(i + 77), lights = [];
    for (let y = 0; y < CHUNK; y++) { s.fillStyle = css(backAt(top + y)); s.fillRect(0, y, W, 1); }
    const midDepth = top + CHUNK / 2, kind = zoneAt(midDepth), b = backAt(midDepth);
    const px = (x, y, w, h, col) => { s.fillStyle = col; s.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h)); };
    BACKDROP[kind]?.(px, b, r, lights, top);
    for (const side of [0, 1]) {
      const x0 = side ? wallR : 0, x1 = side ? W : wallL;
      WALL[kind](px, x0, x1, side, css, b, r, lights, top, s);
    }
    const out = { canvas: c, lights };
    chunks.set(id, out);
    if (chunks.size > 14) chunks.delete(chunks.keys().next().value);
    return out;
  }
  const BACKDROP = {
    earth(px, b, r, lights, top) { for (let y = 0; y < CHUNK; y += 10) for (let x = -(Math.floor((top + y) / 10) % 2) * 11; x < W; x += 22) { if (r() < 0.72) px(x, y, 21, 9, css(b, 0.93 + r() * 0.12)); }
      for (let k = 0; k < W * 0.35; k++) px(r() * W, r() * CHUNK, 1 + r() * 3, 1, css(b, 0.86 + r() * 0.3)); },
    stacks(px, b, r) {
      for (let y = 6; y < CHUNK; y += 30) for (let x = wallL - 8; x < wallR + 8;) { const w = 2 + Math.floor(r() * 3), h = 12 + r() * 9; if (r() > 0.12) px(x, y + 24 - h, w, h, css(b, 0.72 + r() * 0.5)); x += w + (r() < 0.1 ? 3 : 0); }
      for (let y = 6; y < CHUNK; y += 30) px(0, y + 24, W, 2, css(b, 0.62));
      for (let x = wallL + 14; x < wallR; x += 58) px(x, 0, 3, CHUNK, css(b, 0.66));
    },
    machine(px, b, r, lights) {
      for (let x = wallL - 4; x < wallR; x += 34) { px(x, 4, 30, CHUNK - 8, css(b, 0.78)); for (let y = 12; y < CHUNK - 12; y += 7) for (let k = 0; k < 5; k++) { px(x + 4 + k * 5, y, 2, 2, css(b, 1.25)); if (r() < 0.07) lights.push({ x: x + 4 + k * 5, y, kind: 'led', s: r() * 9, c: r() < 0.7 ? '255,170,84' : '233,238,248' }); } }
      for (let k = 0; k < 4; k++) { const x0 = wallL + r() * (wallR - wallL), y0 = r() * 40, l = 20 + r() * 50, d = 12 + r() * 26; for (let t = 0; t <= l; t++) px(x0 + t, y0 + Math.sin((t / l) * Math.PI) * d, 1, 2, css(b, 0.5)); }
    },
    cellar(px, b, r, lights, top) {
      for (let y = 0; y < CHUNK; y += 15) for (let x = -(Math.floor((top + y) / 15) % 2) * 14; x < W; x += 28) px(x, y, 27, 14, css(b, 0.9 + r() * 0.16));
      const cx = W / 2, w = 34; px(cx - w, 44, w * 2, CHUNK - 44, css(b, 0.6)); for (let k = 0; k < 34; k++) { const ww = Math.sqrt(1 - (k / 34) ** 1.6) * w; px(cx - ww, 44 - k, ww * 2, 1, css(b, 0.6)); }
      lights.push({ x: wallL + 16, y: 64, kind: 'gas', s: r() * 9 }, { x: wallR - 18, y: 64, kind: 'gas', s: r() * 9 });
    },
    vault(px, b, r) {
      for (let x = wallL + 8; x < wallR - 10; x += 46) { px(x, 0, 14, CHUNK, css(b, 1.18)); px(x + 2, 0, 1, CHUNK, css(b, 1.45)); px(x + 7, 0, 1, CHUNK, css(b, 0.85)); px(x + 11, 0, 1, CHUNK, css(b, 0.8)); px(x - 3, 0, 20, 5, css(b, 1.35)); }
      for (let k = 0; k < 26; k++) { const x = wallL + 26 + Math.floor(r() * 4) * 46 + r() * 16, y = 10 + r() * 100; [() => px(x, y, 4, 1, css(b, 1.7)), () => { px(x, y, 1, 4, css(b, 1.7)); px(x, y, 3, 1, css(b, 1.7)); }, () => { px(x, y, 3, 3, css(b, 1.6)); px(x + 1, y + 1, 1, 1, css(b, 0.8)); }, () => { px(x, y, 5, 1, css(b, 1.6)); px(x + 1, y + 2, 3, 1, css(b, 1.6)); }][Math.floor(r() * 4)](); }
    },
    rock(px, b, r, lights, top) {
      for (let k = 0; k < 40; k++) px(r() * W, r() * CHUNK, 3 + r() * 14, 1 + r() * 3, css(b, 0.7 + r() * 0.7));
      const deep = (top - 5500) / 1500;
      for (let k = 0; k < deep * 5; k++) { let x = r() * W, y = 0; while (y < CHUNK) { if (r() < 0.8) px(x, y, 1, 2, `rgba(255,205,96,${0.1 + deep * 0.4 * r()})`); y += 2; x += (r() - 0.5) * 5; } }
    },
    floor(px, b, r) { for (let k = 0; k < 50; k++) px(r() * W, r() * CHUNK, 3 + r() * 16, 2 + r() * 4, css([40, 32, 30], 0.6 + r() * 0.8)); },
  };
  const WALL = {
    earth(px, x0, x1, side, C, b, r, lights, top) {
      for (let y = 0; y < CHUNK; y++) { const j = Math.round(Math.sin((top + y) / 9) * 2 + Math.sin((top + y) / 23) * 3); side ? px(x0 + j, y, x1 - x0 + 9, 1, C(b, 0.5)) : px(0, y, x1 + j, 1, C(b, 0.5)); }
      for (let k = 0; k < 16; k++) { const w = 2 + r() * 6; px(x0 + r() * Math.max(4, x1 - x0 - w), r() * CHUNK, w, 1 + r() * 4, C(b, 0.68 + r() * 0.24)); }
      if (top >= 120) for (let k = 0; k < 2; k++) {                                     // steam pipes
        const y = 18 + k * 58 + r() * 12, far = side ? x0 - 16 - r() * 14 : x1 + 16 + r() * 14, a = side ? far : 0, w = side ? W - far : far;
        px(a, y, w, 7, '#5a3b33'); px(a, y + 1, w, 2, '#8d6250'); px(a, y + 6, w, 1, '#35211f'); px(side ? far : far - 5, y - 2, 5, 11, '#7a5145');
        for (let x = a + 12; x < a + w - 6; x += 26) px(x, y - 1, 3, 9, '#7a5145');
        if (r() < 0.7) { const vx = side ? far + 14 : far - 16; px(vx, y - 6, 3, 6, '#5a3b33'); px(vx - 4, y - 9, 11, 3, '#b5121b'); px(vx - 2, y - 11, 7, 1, '#e5373f'); }
        lights.push({ x: side ? far : far, y: y + 3, kind: 'steam', s: r() * 9, dir: side ? -1 : 1 });
      }
    },
    stacks(px, x0, x1, side, C, b, r) {
      const a = side ? x0 : 0, w = side ? W - x0 : x1;
      px(a, 0, w, CHUNK, C(b, 0.42));
      for (let y = 0; y < CHUNK; y += 30) {
        for (let x = a + 3; x < a + w - 4;) {
          const bw = 3 + Math.floor(r() * 4), h = 15 + Math.floor(r() * 9), gone = r() < 0.1;
          if (!gone) { px(x, y + 27 - h, bw, h, BOOKS[Math.floor(r() * BOOKS.length)]); px(x, y + 27 - h, 1, h, 'rgba(255,255,255,.14)'); px(x + 1, y + 30 - h, Math.max(1, bw - 2), 1, 'rgba(255,226,160,.65)'); if (h > 19) px(x + 1, y + 23, Math.max(1, bw - 2), 1, 'rgba(255,226,160,.4)'); }
          x += bw + (gone ? 2 : 0);
        }
        px(a, y + 27, w, 3, '#4a3020'); px(a, y + 27, w, 1, '#73502f');
      }
      px(a, 0, w, CHUNK, C(b, 0.6, 0.36));
      px(side ? x0 : x1 - 3, 0, 3, CHUNK, '#4a3020'); px(side ? x0 : x1 - 1, 0, 1, CHUNK, '#73502f');
    },
    machine(px, x0, x1, side, C, b, r, lights) {
      const a = side ? x0 : 0, w = side ? W - x0 : x1;
      px(a, 0, w, CHUNK, '#111a33');
      for (let y = 2; y < CHUNK; y += 40) for (let x = a + 1; x < a + w - 6; x += 30) {
        px(x, y, 28, 37, '#1c2949'); px(x, y, 28, 1, '#33456f'); px(x, y, 1, 37, '#33456f');
        for (let yy = y + 5; yy < y + 22; yy += 4) for (let xx = x + 3; xx < x + 24; xx += 4) { px(xx, yy, 2, 2, '#0b1226'); if (r() < 0.16) lights.push({ x: xx, y: yy, kind: 'led', s: r() * 9, c: r() < 0.75 ? '255,170,84' : '255,90,100' }); }
        px(x + 4, y + 26, 8, 8, '#0b1226'); px(x + 5, y + 27, 6, 6, '#c9d4ea'); px(x + 8, y + 28, 1, 3, '#7d0f18'); px(x + 16, y + 27, 9, 2, '#566488'); px(x + 16, y + 31, 6, 2, '#566488');
      }
      px(side ? x0 : x1 - 2, 0, 2, CHUNK, '#33456f');
    },
    cellar(px, x0, x1, side, C, b, r, lights, top) {
      const a = side ? x0 : 0, w = side ? W - x0 : x1;
      for (let y = 0; y < CHUNK; y += 12) { const o = (Math.floor((top + y) / 12) % 2) * 10; for (let x = a - o; x < a + w; x += 20) { const xx = Math.max(a, x), ww = Math.min(a + w, x + 19) - xx; if (ww > 0) { px(xx, y, ww, 11, C([62, 84, 104], 0.52 + r() * 0.24)); px(xx, y, ww, 1, C([62, 84, 104], 1)); } } }
      const ex = side ? x0 : x1; for (let k = 0; k < 34; k++) { const y = r() * CHUNK, d = r() * 12; px(side ? ex + d - 3 : ex - d, y, 3, 2, ['#2c5a45', '#3f6b57', '#1f4335'][Math.floor(r() * 3)]); }
      px(side ? x0 - 3 : x1, 0, 3, CHUNK, C([62, 84, 104], 0.4));
      const y = 30 + r() * 40, cx = side ? Math.min(W - 16, x0 + 14) : Math.max(2, x1 - 26);
      px(cx, y, 14, 17, '#8b93a6'); px(cx + 1, y + 1, 12, 15, '#5f6a86'); px(cx + 4, y + 4, 6, 1, '#c9d4ea'); px(cx + 3, y + 7, 8, 1, '#c9d4ea'); px(cx + 4, y + 10, 6, 1, '#c9d4ea');  // an ivy stone
    },
    vault(px, x0, x1, side, C, b, r) {
      const a = side ? x0 : 0, w = side ? W - x0 : x1, S = [120, 96, 74];
      for (let y = 0; y < CHUNK; y += 24) for (let x = a - (y % 48 ? 16 : 0); x < a + w; x += 34) { const xx = Math.max(a, x), ww = Math.min(a + w, x + 33) - xx; if (ww > 0) { px(xx, y, ww, 23, C(S, 0.3 + r() * 0.12)); px(xx, y, ww, 1, C(S, 0.52)); } }
      const nx = side ? x0 + 5 : x1 - 27, ny = 34, what = Math.floor(r() * 3);
      px(nx, ny, 22, 44, C(S, 0.14)); for (let k = 0; k < 9; k++) px(nx + k, ny - k, 22 - k * 2, 1, C(S, 0.14));
      if (what === 0) { px(nx + 8, ny + 14, 6, 3, '#9a5a34'); px(nx + 9, ny + 17, 4, 4, '#b46c3e'); px(nx + 5, ny + 21, 12, 13, '#b46c3e'); px(nx + 7, ny + 34, 8, 6, '#9a5a34'); px(nx + 5, ny + 25, 12, 2, '#3a1f16'); px(nx + 3, ny + 18, 2, 8, '#9a5a34'); px(nx + 17, ny + 18, 2, 8, '#9a5a34'); }
      if (what === 1) { px(nx + 6, ny + 4, 10, 9, '#c79a3f'); px(nx + 5, ny + 6, 2, 10, '#2b5a9a'); px(nx + 15, ny + 6, 2, 10, '#2b5a9a'); px(nx + 8, ny + 8, 2, 1, '#1a0f12'); px(nx + 12, ny + 8, 2, 1, '#1a0f12'); px(nx + 5, ny + 14, 12, 26, '#a97f33'); for (let k = 0; k < 5; k++) px(nx + 5, ny + 17 + k * 5, 12, 2, k % 2 ? '#2b5a9a' : '#7d1f2b'); }
      if (what === 2) { px(nx + 3, ny + 26, 16, 10, '#8f7a5e'); px(nx + 2, ny + 36, 19, 4, '#75624a'); px(nx + 4, ny + 14, 8, 12, '#a38c6c'); px(nx + 3, ny + 16, 10, 7, '#8f7a5e'); px(nx + 6, ny + 18, 1, 1, '#1a0f12'); }
      px(nx - 2, ny + 44, 26, 3, C(S, 0.7));
    },
    rock(px, x0, x1, side, C, b, r, lights, top) {
      const deep = (top - 5500) / 1500;
      for (let y = 0; y < CHUNK; y += 3) { const j = Math.round(Math.sin((top + y) / 13) * 5 + Math.sin((top + y) / 5) * 2), col = C([34, 36, 52], 0.9 - deep * 0.4); side ? px(x0 + j - 3, y, W - x0 + 12, 3, col) : px(0, y, x1 + j + 3, 3, col); }
      for (let k = 0; k < 18; k++) px((side ? x0 : 0) + r() * Math.max(6, (side ? W - x0 : x1) - 10), r() * CHUNK, 4 + r() * 10, 2 + r() * 4, C([50, 52, 70], 0.7 + r() * 0.5 - deep * 0.3));
      if (top < 6300) { px(side ? x0 - 2 : x1 - 5, 0, 7, CHUNK, '#3d2a1c'); px(side ? x0 - 2 : x1 - 5, 0, 1, CHUNK, '#5d422b'); lights.push({ x: side ? x0 - 6 : x1 + 5, y: 50 + r() * 30, kind: 'candle', s: r() * 9 }); }
      for (let k = 0; k < 2 + deep * 9; k++) lights.push({ x: (side ? x0 : 0) + r() * (side ? W - x0 : x1), y: r() * CHUNK, kind: 'glint', s: r() * 9 });
    },
    floor(px, x0, x1, side, C, b, r) { px(side ? x0 : 0, 0, side ? W - x0 : x1, CHUNK, '#120e12'); },
  };

  function drawLight(l, x, y) {
    if (l.kind === 'led') { if (Math.sin(time * (1.5 + (l.s % 3)) + l.s * 7) > 0.1) { g.fillStyle = `rgba(${l.c},.9)`; g.fillRect(x, y, 2, 2); g.fillStyle = `rgba(${l.c},.16)`; g.fillRect(x - 1, y - 1, 4, 4); } return; }
    if (l.kind === 'glint') { const v = Math.sin(time * 1.3 + l.s * 5); if (v > 0.55) { g.fillStyle = `rgba(255,216,120,${(v - 0.55) * 2})`; g.fillRect(x, y, 1, 1); if (v > 0.9) { g.fillRect(x - 1, y, 3, 1); g.fillRect(x, y - 1, 1, 3); } } return; }
    if (l.kind === 'steam') { if (calm) return; for (let k = 0; k < 6; k++) { const t = (time * 0.35 + l.s + k / 6) % 1; g.fillStyle = `rgba(220,230,250,${0.22 * (1 - t)})`; const z = 2 + t * 6; g.fillRect(Math.round(x + l.dir * (3 + t * 26) + Math.sin(k + time) * 2), Math.round(y - t * 16), z, z); } return; }
    const f = 0.8 + 0.2 * Math.sin(time * 9 + l.s) * Math.sin(time * 3.3 + l.s * 2);
    for (const [R, a] of [[20, 0.05], [13, 0.07], [8, 0.1]]) disc(x, y, R, `rgba(255,196,100,${a * f})`);
    if (l.kind === 'gas') { g.fillStyle = '#0a1020'; g.fillRect(x - 3, y + 4, 7, 2); g.fillRect(x, y + 6, 1, 7); g.fillStyle = '#ffe2a0'; g.fillRect(x - 1, y - 3, 3, 7); g.fillStyle = '#ffffff'; g.fillRect(x, y - 1, 1, 4); }
    else { g.fillStyle = '#e9dcc0'; g.fillRect(x - 1, y + 3, 3, 6); g.fillStyle = '#ffd27a'; g.fillRect(x, y - 2 - (f > 0.85 ? 1 : 0), 1, 5); }
  }

  // ---------- each frame ----------
  function draw(dt) {
    time += dt;
    const top = cam.depth - cam.anchor * H;
    const sx = shake > 0.2 && !calm ? Math.round((Math.random() - 0.5) * shake) : 0, sy = shake > 0.2 && !calm ? Math.round((Math.random() - 0.5) * shake) : 0;
    shake *= 0.86;
    g.setTransform(1, 0, 0, 1, sx, sy);
    g.fillStyle = css(backAt(Math.max(0, top))); g.fillRect(-9, -9, W + 18, H + 18);
    const y0 = Math.round(-top);                                   // where the pavement is on screen
    for (let i = Math.max(0, Math.floor(top / CHUNK)); i * CHUNK < top + H; i++) {
      if (i * CHUNK >= BOTTOM + CHUNK * 4) break;
      const c = chunk(i), y = y0 + i * CHUNK;
      g.drawImage(c.canvas, 0, y);
      for (const l of c.lights) drawLight(l, Math.round(l.x), Math.round(y + l.y));
    }
    if (top < 0) {
      if (!sky) drawSky();
      const rise = Math.round(-top * 0.0);
      g.fillStyle = 'rgb(11,25,66)'; g.fillRect(-9, -9, W + 18, Math.max(0, y0 - sky.height + 20));
      g.drawImage(sky, 0, y0 - sky.height + rise);
      // the walk: snow, then brick
      g.fillStyle = season === 'snow' ? '#e9eef8' : '#6d8a5a'; g.fillRect(-9, y0 - 2, W + 18, 3);
      if (season === 'snow') for (let x = 0; x < W; x += 7) { g.fillStyle = '#c3d0ea'; g.fillRect(x + (x % 3), y0, 4, 1); }
      for (let row = 0; row < 3; row++) for (let x = -(row % 2) * 6; x < W; x += 12) { g.fillStyle = ['#8f2a2c', '#a63334', '#7c2226'][(x + row * 5 + 99) % 3]; g.fillRect(x, y0 + 1 + row * 5, 11, 4); }
      for (const o of LAMPS) lamp(Math.round(W / 2 + o), y0 - 2);
      // the way down
      const hx = Math.round(W / 2); g.fillStyle = '#0a1330'; g.fillRect(hx - 14, y0 + 1, 28, 15); g.fillStyle = '#566488'; g.fillRect(hx - 16, y0 - 2, 32, 3); g.fillStyle = '#8896b5'; g.fillRect(hx - 16, y0 - 2, 32, 1);
    }
    const yb = y0 + BOTTOM;
    if (yb < H + 60) drawBottom(yb);

    // darkness closes in as you go, with a pool of light around the toast
    const dark = Math.min(0.72, Math.max(0, cam.depth - 60) / 3400) + glow * 0.18;
    if (dark > 0.02) {
      if (!light) light = makeLight();
      g.globalAlpha = Math.min(0.92, dark);
      const lx = Math.round(hero.x - light.width / 2), ly = Math.round(hero.y - light.height / 2);
      g.drawImage(light, lx, ly);
      g.fillStyle = '#01040d';
      if (ly > -9) g.fillRect(-9, -9, W + 18, ly + 9); if (ly + light.height < H + 9) g.fillRect(-9, ly + light.height, W + 18, H + 18);
      if (lx > -9) g.fillRect(-9, ly, lx + 9, light.height); if (lx + light.width < W + 9) g.fillRect(lx + light.width, ly, W + 18, light.height);
      g.globalAlpha = 1;
    }
    drawAir(top, dt); drawHero(dt); drawBits(dt);
    if (flash > 0.02) { g.fillStyle = `rgba(${flashColor},${flash})`; g.fillRect(-9, -9, W + 18, H + 18); flash *= calm ? 0.7 : 0.88; }
  }
  function makeLight() {
    const R = 150, c = document.createElement('canvas'); c.width = c.height = R * 2;
    const s = c.getContext('2d');
    for (let y = 0; y < R * 2; y++) for (let x = 0; x < R * 2; x++) {
      const d = Math.hypot(x - R, (y - R) * 1.05) / R, step = Math.min(7, Math.floor(Math.max(0, d * 9 - 1.6 + ((x + y) % 2) * 0.5))) / 7;
      if (step > 0) { s.fillStyle = `rgba(1,4,13,${step})`; s.fillRect(x, y, 1, 1); }
    }
    return c;
  }
  function drawBottom(y) {
    for (let row = 0; row < 7; row++) for (let x = -(row % 2) * 17; x < W; x += 34) { g.fillStyle = ['#3a3034', '#443a3c', '#322a2f'][Math.abs((x * 3 + row * 7) % 3)]; g.fillRect(x, y + row * 13, 33, 12); }
    g.fillStyle = '#6b5a4a'; g.fillRect(-9, y, W + 18, 2);
    const cx = Math.round(W / 2), p = 0.75 + 0.25 * Math.sin(time * 2);
    for (const [R, a] of [[70, 0.05], [48, 0.07], [30, 0.1], [16, 0.16]]) disc(cx, y - 26, R, `rgba(255,212,94,${a * p})`);
    g.fillStyle = '#8c7a62'; g.fillRect(cx - 24, y - 15, 48, 15); g.fillStyle = '#b09a7c'; g.fillRect(cx - 24, y - 15, 48, 2);
    g.fillStyle = '#4a3d30'; const one = (x, rows) => rows.forEach((q, j) => [...q].forEach((v, i) => v === '#' && g.fillRect(x + i, y - 11 + j, 1, 1)));
    one(cx - 13, ['.#..', '##..', '.#..', '.#..', '.#..', '###.']); one(cx - 7, ['####', '...#', '..#.', '..#.', '.#..', '.#..']); one(cx - 1, ['#..#', '#..#', '####', '...#', '...#', '...#']); one(cx + 5, ['.##.', '#..#', '#..#', '#..#', '#..#', '.##.']);
    g.strokeStyle = 'rgba(233,238,248,.4)'; g.fillStyle = 'rgba(233,238,248,.42)'; for (let k = 0; k < 90; k++) g.fillRect(Math.round(cx + Math.sin(k / 16 + time * 0.6) * (2 + k * 0.05)), y - 40 - k, 1, 1);
    g.drawImage(sprite('key'), cx - 3 + Math.round(Math.sin(time * 1.2)), y - 40);
  }
  function drawAir(top, dt) {
    const move = cam.speed * 0.9;
    for (const p of drift) {
      const under = top + p.y > 0;
      p.y += (under ? -0.08 : p.v * 1.3) - move * (p.big ? 0.9 : 0.6); p.x += Math.sin(time * 0.7 + p.s) * 0.12;
      if (p.y < -4) { p.y = H + 3; p.x = Math.random() * W; } if (p.y > H + 4) { p.y = -3; p.x = Math.random() * W; }
      const x = Math.round(p.x), y = Math.round(p.y);
      if (under) { g.fillStyle = `rgba(201,212,234,${p.big ? 0.34 : 0.2})`; g.fillRect(x, y, 1, move > 2 ? Math.min(9, Math.round(move * 1.6)) : 1); }
      else if (season === 'snow') { g.fillStyle = `rgba(255,255,255,${p.big ? 0.95 : 0.7})`; g.fillRect(x, y, p.big ? 2 : 1, p.big ? 2 : 1); }
      else if (season === 'petals') { g.fillStyle = '#f7c4d2'; g.fillRect(x, y, 2, 1); }
      else if (season === 'leaves') { g.fillStyle = p.big ? '#e58b3a' : '#b5482a'; g.fillRect(x, y, 2, 2); }
      else if (Math.sin(time * 2 + p.s * 4) > 0.5) { g.fillStyle = '#d9f28a'; g.fillRect(x, y, 1, 1); }
    }
    if (calm) return;
    if (wander.length < 4 && Math.random() < 0.008) {
      const d = cam.depth + (Math.random() - 0.4) * H * 0.7, kind = zoneAt(Math.max(0, d)), right = Math.random() < 0.5;
      const what = d < 20 ? null : { earth: 'moth', stacks: 'plane', machine: 'card', cellar: 'bat', vault: 'moth', rock: 'bat' }[kind];
      if (what) wander.push({ what, d, x: right ? -10 : W + 10, v: (right ? 1 : -1) * (0.25 + Math.random() * 0.4) * (what === 'bat' ? 2 : 1), s: Math.random() * 9 });
    }
    wander = wander.filter(w => w.x > -14 && w.x < W + 14 && Math.abs(w.d - cam.depth) < H * 2);
    for (const w of wander) {
      w.x += w.v; w.d += Math.sin(time * 2 + w.s) * 0.3 + (w.what === 'plane' ? 0.08 : 0);
      const f = Math.floor(time * 9 + w.s) % 2, s = sprite(w.what === 'moth' ? (f ? 'moth1' : 'moth2') : w.what === 'bat' ? (f ? 'bat1' : 'bat2') : w.what, w.what === 'bat' ? '#01040d' : undefined);
      const y = Math.round(w.d - top); g.globalAlpha = 0.75;
      if (w.v < 0 && w.what === 'plane') { g.save(); g.translate(Math.round(w.x), y); g.scale(-1, 1); g.drawImage(s, 0, 0); g.restore(); } else g.drawImage(s, Math.round(w.x), y);
      g.globalAlpha = 1;
    }
  }
  function drawHero(dt) {
    const k = 1 - Math.pow(0.0009, dt); hero.x += (hero.tx - hero.x) * k; hero.y += (hero.ty - hero.y) * k;
    const bob = calm ? 0 : Math.sin(time * 2.4) * 1.6, s = sprite(hero.pose), x = Math.round(hero.x), y = Math.round(hero.y + bob);
    for (const [R, a] of [[15, 0.05], [11, 0.07]]) disc(x, y, R, `rgba(255,220,150,${a + glow * 0.1})`);
    const lean = Math.max(-0.5, Math.min(0.5, (hero.tx - hero.x) * 0.02 + hero.tilt));
    g.save(); g.translate(x, y); if (!calm) g.rotate(Math.round(lean * 8) / 8); g.drawImage(s, -8, -9); g.restore();
  }
  function drawBits(dt) {
    bits = bits.filter(b => (b.life -= dt) > 0);
    for (const b of bits) { b.x += b.vx; b.y += b.vy - cam.speed * b.stick; b.vy += b.g; g.fillStyle = b.c; g.globalAlpha = Math.min(1, b.life * 2.2); g.fillRect(Math.round(b.x), Math.round(b.y), b.z, b.z); }
    g.globalAlpha = 1;
  }

  let last = 0;
  const hooks = new Set();
  function frame(now) {
    if (!running) return;
    const dt = Math.min(0.05, (now - last) / 1000 || 0.016); last = now;
    for (const h of hooks) h(dt, now);
    draw(dt);
    requestAnimationFrame(frame);
  }
  resize(); hero.x = W / 2; hero.y = H * 0.5;
  requestAnimationFrame(frame);

  return {
    cam, hero, resize,
    get px() { return PX; }, get width() { return W; }, get height() { return H; },
    onFrame: f => { hooks.add(f); return () => hooks.delete(f); },
    // All positions coming from the page are in CSS pixels.
    place(x, y, now) { hero.tx = x / PX; hero.ty = y / PX; if (now) { hero.x = hero.tx; hero.y = hero.ty; } },
    burst(x, y, colors, count = 24, force = 1.6, stick = 0) {
      if (calm) count = Math.min(count, 8);
      for (let i = 0; i < count; i++) { const a = Math.random() * 6.283, v = (0.3 + Math.random()) * force; bits.push({ x: x / PX, y: y / PX, vx: Math.cos(a) * v, vy: Math.sin(a) * v - force * 0.4, g: 0.045, c: colors[i % colors.length], z: Math.random() < 0.35 ? 2 : 1, life: 0.5 + Math.random() * 0.8, stick }); }
    },
    shake: v => { shake = Math.max(shake, v); },
    flash: (rgb, a) => { flashColor = rgb; flash = calm ? a * 0.4 : a; },
    glow: v => { glow = v; },
    stop: () => { running = false; }, start: () => { if (!running) { running = true; last = 0; requestAnimationFrame(frame); } },
  };
}
