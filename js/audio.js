// All sound is made on the spot with the Web Audio API: no recordings.
let ctx, master, wind, windGain, hum, humGain, on = true;
const LEVEL = 0.8;
const N = n => 440 * 2 ** ((n - 69) / 12);                     // MIDI note to Hz

export function wake() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  ctx = new AC();
  const squeeze = ctx.createDynamicsCompressor();
  master = ctx.createGain(); master.gain.value = on ? LEVEL : 0;
  master.connect(squeeze).connect(ctx.destination);
  const len = ctx.sampleRate * 2, buf = ctx.createBuffer(1, len, ctx.sampleRate), d = buf.getChannelData(0);
  let last = 0;
  for (let i = 0; i < len; i++) { last = (last + 0.02 * (Math.random() * 2 - 1)) / 1.02; d[i] = last * 3.5; }
  wake.noise = buf;
  const src = ctx.createBufferSource(); src.buffer = buf; src.loop = true;
  wind = ctx.createBiquadFilter(); wind.type = 'bandpass'; wind.frequency.value = 500; wind.Q.value = 0.7;
  windGain = ctx.createGain(); windGain.gain.value = 0.05;
  src.connect(wind).connect(windGain).connect(master); src.start();
  hum = ctx.createOscillator(); hum.type = 'triangle'; hum.frequency.value = 55;
  humGain = ctx.createGain(); humGain.gain.value = 0;
  hum.connect(humGain).connect(master); hum.start();
}
export function setSound(v) { on = v; if (ctx) master.gain.setTargetAtTime(v ? LEVEL : 0, ctx.currentTime, 0.03); }
export function pauseSound(hidden) { if (ctx) hidden ? ctx.suspend() : ctx.resume(); }

function tone(note, { at = 0, long = 0.12, type = 'square', vol = 0.14, to = null, attack = 0.004 } = {}) {
  if (!ctx || !on) return;
  const t = ctx.currentTime + at, o = ctx.createOscillator(), g = ctx.createGain();
  if (type !== 'sine') { vol *= 2.6; long *= 1.35; }              // short square blips need the help on a phone speaker
  o.type = type; o.frequency.setValueAtTime(N(note), t);
  if (to != null) o.frequency.exponentialRampToValueAtTime(N(to), t + long);
  g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + attack); g.gain.exponentialRampToValueAtTime(0.0001, t + long);
  o.connect(g).connect(master); o.start(t); o.stop(t + long + 0.02);
}
function thump({ at = 0, long = 0.3, from = 900, to = 80, vol = 0.8 } = {}) {
  if (!ctx || !on) return;
  const t = ctx.currentTime + at, s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
  s.buffer = wake.noise; f.type = 'lowpass'; f.frequency.setValueAtTime(from, t); f.frequency.exponentialRampToValueAtTime(to, t + long);
  g.gain.setValueAtTime(vol * 1.5, t); g.gain.exponentialRampToValueAtTime(0.0001, t + long);
  s.connect(f).connect(g).connect(master); s.start(t, Math.random()); s.stop(t + long + 0.02);
}
// A tower bell: the partials of a real bell are not quite in tune, which is what makes it a bell.
function bell(note, at = 0, vol = 0.16, long = 2.4) {
  [[0.5, 0.5, 1], [1, 1, 0.8], [1.2, 0.5, 0.6], [1.5, 0.35, 0.5], [2, 0.5, 0.45], [2.74, 0.2, 0.25]].forEach(([mul, amp, dur]) =>
    tone(note + 12 * Math.log2(mul), { at, long: long * dur, type: 'sine', vol: vol * amp, attack: 0.002 }));
}
const DOWN = [79, 76, 72, 67, 64, 60];

export const sound = {
  tap: () => tone(67, { long: 0.06, vol: 0.09 }),
  open: () => { tone(60, { long: 0.08 }); tone(67, { at: 0.06, long: 0.1 }); },
  key: () => tone(84 + Math.random() * 4, { long: 0.025, vol: 0.035 }),
  count: n => tone(n ? 64 : 76, { long: n ? 0.09 : 0.22, vol: 0.12 }),
  tick: left => { tone(left % 2 ? 88 : 91, { long: 0.04, vol: 0.05 + (6 - left) * 0.012 }); if (left <= 3) thump({ long: 0.12, from: 200, vol: 0.5 }); },
  suggest: () => { tone(72, { type: 'triangle', long: 0.1, vol: 0.2 }); tone(77, { at: 0.09, type: 'triangle', long: 0.16, vol: 0.2 }); },
  no: () => { tone(48, { long: 0.12, vol: 0.13 }); tone(45, { at: 0.1, long: 0.2, vol: 0.13 }); },
  jump: () => { tone(55, { long: 0.22, to: 74, vol: 0.12 }); thump({ at: 0.05, long: 0.4, from: 1400, to: 300, vol: 0.4 }); },
  gate: i => { tone(DOWN[i], { long: 0.16, vol: 0.13 }); tone(DOWN[i] - 12, { type: 'triangle', long: 0.24, vol: 0.22 }); thump({ long: 0.18, from: 2400, to: 300, vol: 0.45 }); },
  land(points) {
    thump({ long: 0.45, from: 500, to: 50, vol: 1.3 });
    if (points === 10) { tone(55, { at: 0.05, long: 0.18, vol: 0.12 }); tone(50, { at: 0.2, long: 0.3, vol: 0.12 }); }
    else if (points === 15) [60, 64, 63].forEach((n, i) => tone(n, { at: 0.05 + i * 0.12, long: i === 2 ? 0.4 : 0.11, vol: 0.12 }));
    else if (points === 30) [60, 64, 67].forEach((n, i) => tone(n, { at: 0.05 + i * 0.09, long: 0.2, vol: 0.12 }));
    else if (points === 60) [60, 64, 67, 72].forEach((n, i) => tone(n, { at: 0.05 + i * 0.09, long: 0.26, vol: 0.12 }));
    else if (points === 85) { [57, 60, 64, 69, 72, 76].forEach((n, i) => tone(n, { at: 0.05 + i * 0.08, long: 0.34, vol: 0.12 })); bell(69, 0.55, 0.14); }
    else if (points === 100) {
      [60, 64, 67, 72, 76, 79, 84].forEach((n, i) => tone(n, { at: 0.05 + i * 0.07, long: 0.4, vol: 0.12 }));
      [[72, 0.6], [79, 0.85], [76, 1.1], [84, 1.35], [79, 1.6], [88, 1.85], [60, 1.85]].forEach(([n, t]) => bell(n, t, 0.17, 3));
      thump({ at: 0.55, long: 1.6, from: 3000, to: 60, vol: 0.9 });
    }
  },
  nothing: () => { tone(52, { long: 0.5, to: 40, type: 'triangle', vol: 0.25 }); },
  finish: () => { [55, 60, 64, 67].forEach((n, i) => bell(n + 12, i * 0.28, 0.12, 2.2)); },
  poke: () => { tone(76, { long: 0.07, to: 84, vol: 0.1 }); },
  // Wind on the surface, a low hum far below. speed is feet per frame while falling.
  air(depth, speed) {
    if (!ctx) return;
    const t = ctx.currentTime, deep = Math.min(1, depth / 7000), s = Math.min(1, speed / 9);
    wind.frequency.setTargetAtTime(500 - deep * 330 + s * 900, t, 0.08);
    windGain.gain.setTargetAtTime(0.05 + s * 0.4 - deep * 0.02, t, 0.08);
    hum.frequency.setTargetAtTime(55 - deep * 14, t, 0.4);
    humGain.gain.setTargetAtTime(deep * 0.09, t, 0.4);
  },
};
export const buzz = p => { try { navigator.vibrate?.(p); } catch { /* not on this phone */ } };
