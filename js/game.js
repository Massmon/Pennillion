import { createWorld, yearAt, depthOf, FEET_PER_POINT } from './world.js';
import { spriteUrl } from './sprites.js';
import { sound, wake, setSound, pauseSound, buzz } from './audio.js';
import { TIERS, GATES, rankFor } from './tiers.js';
import { connect } from './api.js';

const $ = id => document.getElementById(id);
const SECONDS = 25;
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const wait = ms => new Promise(r => setTimeout(r, ms));
const color = p => `var(--t${p})`;
const comma = n => Math.round(n).toLocaleString('en-US');
function el(tag, props = {}, ...kids) {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k === 'style') for (const [a, b] of Object.entries(v)) n.style.setProperty(a, b);
    else if (k.startsWith('on')) n.addEventListener(k.slice(2), v);
    else if (k in n && k !== 'list') n[k] = v; else n.setAttribute(k, v);
  }
  n.append(...kids.filter(x => x != null && x !== false));
  return n;
}

// ---------- what this browser remembers ----------
const KEY = 'pennillion:v1';
const memory = (() => {
  let m = {};
  try { m = JSON.parse(localStorage.getItem(KEY)) || {}; } catch { /* private mode: play without memory */ }
  m.player = /^[a-z0-9]{12,40}$/.test(m.player) ? m.player : Array.from(crypto.getRandomValues(new Uint8Array(10)), b => b.toString(16).padStart(2, '0')).join('');
  m.log = m.log || {};
  return m;
})();
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(memory)); } catch { /* fine */ } };
save();

// ---------- the set ----------
const world = createWorld($('world'), { calm });
const marks = $('marks'), ask = $('ask'), input = $('answer'), say = $('say');
let api, day, picks = [], round = 0, depth = 0, shown = 0, busy = false, live = false, left = SECONDS, clockTimer = 0, deadline = 0, lastSpoken = '';
let view = { h: innerHeight, top: 0 };

const LANDMARKS = [
  [2020, 'Brick House arrives at 34th and Walnut'], [2002, 'Huntsman Hall opens'], [1994, 'Judith Rodin becomes president'], [1981, 'the Button lands'], [1962, 'Van Pelt opens'],
  [1946, 'ENIAC fills a room in the Moore Building'], [1927, 'the Palestra opens: Penn 26, Yale 15'], [1896, 'Houston Hall, the first student union'], [1887, 'the Museum is founded'],
  [1881, 'Wharton is founded'], [1872, 'Penn moves to West Philadelphia'], [1802, 'Penn moves to Ninth Street'], [1779, 'the state takes over the College'], [1765, 'the first medical school in the colonies'], [1755, 'the College gets its charter'],
];
const ZONE_NAMES = [[96, 'the steam tunnels'], [720, 'the stacks'], [1915, 'the machine room'], [2600, 'the old cellars'], [3930, 'the vaults'], [5520, 'the founding']];

function layMarks() {
  const px = world.px;
  marks.querySelectorAll('.mark,.tick').forEach(n => n.remove());
  const bits = document.createDocumentFragment();
  LANDMARKS.forEach(([year, text], i) => bits.append(el('p', { className: 'mark', style: { top: depthOf(year) * px + 'px', [i % 2 ? 'right' : 'left']: i % 2 ? '84px' : '14px' } }, el('b', {}, String(year)), text)));
  ZONE_NAMES.forEach(([d, text]) => bits.append(el('p', { className: 'mark zone', style: { top: d * px + 'px', left: '14px' } }, text)));
  for (let y = 2025; y >= 1740; y--) bits.append(el('i', { className: y % 10 ? 'tick' : 'tick ten', style: { top: Math.round(depthOf(y) * px) + 'px' } }, y % 10 ? null : el('span', {}, String(y))));
  marks.append(bits);
}

function measure() {
  const v = window.visualViewport;
  view = { h: v ? v.height : innerHeight, top: v ? v.offsetTop : 0 };
  document.documentElement.style.setProperty('--vh', view.h + 'px');
  document.querySelector('main').style.transform = view.top ? `translateY(${view.top}px)` : '';
  document.body.classList.toggle('tight', view.h < 560);
  seat();
}
// Where the camera looks and where the toast stands, for whatever is on screen.
let anchorTo = 0.62;
function seat(now) {
  const full = $('stage').clientHeight || innerHeight, wide = $('stage').clientWidth || innerWidth, mid = wide / 2;
  const screen = document.body.dataset.screen;
  if (screen === 'home') { anchorTo = Math.min(0.72, 1 - 200 / full); world.place(mid + 46, full * anchorTo - 20, now); }
  else if (screen === 'results') world.place(wide + 60, full * 0.3, now);
  else if (screen === 'fall') { anchorTo = (view.h * 0.42) / full; world.place(mid, view.h * 0.42 - 34 + view.top, now); }
  else if (screen === 'verdict') { const y = view.h * (view.h > 800 ? 0.29 : 0.245); anchorTo = y / full; world.place(mid, y + view.top, now); }
  else {
    anchorTo = (view.h * 0.3) / full;
    const card = $('card').getBoundingClientRect(), form = ask.getBoundingClientRect();
    const roomTop = card.height ? card.bottom : view.h * 0.4, roomBottom = form.top + 6;
    world.place(roomBottom - roomTop > 70 ? mid : wide - 44, roomBottom - roomTop > 70 ? (roomTop + roomBottom) / 2 : roomBottom - 20, now);
  }
  if (now) world.cam.anchor = anchorTo;
}
const go = screen => { document.body.dataset.screen = screen; seat(); };

world.onFrame(dt => {
  const c = world.cam;
  c.anchor += (anchorTo - c.anchor) * Math.min(1, dt * 7);
  const before = c.depth;
  if (!falling) c.depth += (depth - c.depth) * Math.min(1, dt * 7);
  c.speed = Math.max(0, Math.min(12, falling ? c.depth - before + falling.v : 0));
  marks.style.transform = `translate3d(0,${-Math.round(c.depth - c.anchor * world.height) * world.px}px,0)`;
  $('depth').textContent = `${comma(Math.max(0, c.depth))} ft`; $('year').textContent = yearAt(c.depth);
  sound.air(c.depth, c.speed);
});

// ---------- falling ----------
let falling = null;
function fall(from, points, label) {
  return new Promise(done => {
    const px = world.px, mine = GATES.filter(g => g <= points);
    const gates = GATES.map(g => el('div', { className: 'gate', style: { '--c': color(g), top: (from + g * FEET_PER_POINT) * px + 'px' } }, el('span', {}, el('img', { src: spriteUrl('t' + g), alt: '', className: 'px' }), `${TIERS[g].name}, ${g}`)));
    marks.append(...gates);
    const box = $('falling'), tag = $('fallText');
    tag.textContent = label; tag.style.removeProperty('--c'); box.hidden = false;
    world.hero.pose = 'toastFall';
    const legs = mine.map((g, i) => { const a = i ? mine[i - 1] : 0, len = (g - a) * FEET_PER_POINT; return { a: from + a * FEET_PER_POINT, len, g, i, ms: calm ? 160 : 380 + i * 90 + Math.sqrt(len) * 24 + (g === 100 ? 900 : 0) }; });
    let k = 0, t = 0, rush = 1;
    const hurry = () => { rush = 2.6; };
    addEventListener('pointerdown', hurry); addEventListener('keydown', hurry);
    falling = { v: 0 };
    const off = world.onFrame(dt => {
      const leg = legs[k]; t += (dt * 1000 * rush) / leg.ms;
      const p = Math.min(1, t), e = 1 - Math.pow(1 - p, leg.g === 100 ? 3.2 : 2.3), at = leg.a + leg.len * e;
      falling.v = Math.max(0, at - world.cam.depth); world.cam.depth = at;
      const w = calm ? 0 : Math.round(Math.sin(performance.now() / 170) * 3) * 1.4;
      box.style.transform = `translate3d(0,${view.h * 0.42 + view.top}px,0)`; tag.style.transform = `rotate(${w}deg)`; world.hero.tilt = w * 0.03;
      if (leg.g === 100) world.glow(p * 0.9);
      if (p < 1) return;
      const last = k === legs.length - 1, mid = innerWidth / 2, y = view.h * 0.42 + view.top;
      const c = getComputedStyle(document.documentElement).getPropertyValue(`--t${leg.g}`).trim();
      gates[leg.i].classList.add(last ? 'rest' : 'hit');
      tag.style.setProperty('--c', color(leg.g));
      if (!last) { sound.gate(leg.i); world.shake(3 + leg.i); world.burst(mid, y + 10, [c, '#eef2fb', c], 16 + leg.i * 5, 1.7, 0.5); buzz(8); k++; t = 0; return; }
      off(); removeEventListener('pointerdown', hurry); removeEventListener('keydown', hurry);
      falling = null; depth = at; box.hidden = true;
      sound.land(points); world.shake(points === 100 ? 16 : 6 + points / 14); buzz(points === 100 ? [30, 50, 30, 50, 120] : 25);
      world.burst(mid, y, [c, c, '#eef2fb', '#f6d9a0'], 20 + points, 1.2 + points / 45);
      if (points === 100) world.flash('255,226,150', 0.9); else if (points >= 60) world.flash('255,140,120', 0.16);
      setTimeout(() => gates.forEach(n => n.remove()), 700);
      done();
    });
  });
}

// ---------- one round ----------
function pips(now) {
  $('pips').replaceChildren(...day.prompts.map((_, i) => el('i', { className: i < picks.length ? 'done' : i === now ? 'now' : '', style: i < picks.length ? { '--c': color(picks[i]?.points || 0) } : {} })));
  $('pips').setAttribute('aria-label', now < 7 ? `Prompt ${now + 1} of 7` : 'All seven done');
}
function speak(kind, ...parts) { say.className = kind || ''; say.replaceChildren(...parts); }

async function play(i) {
  round = i; busy = false; lastSpoken = ''; depth = total() * FEET_PER_POINT;
  const p = day.prompts[i];
  $('verdict').hidden = $('next').hidden = true; world.glow(0); world.hero.pose = 'toast'; world.hero.tilt = 0;
  pips(i);
  $('cardStep').textContent = `Prompt ${i + 1} of 7`; $('cardText').textContent = p.text; $('cardNote').textContent = p.note || '';
  ask.classList.remove('live', 'hurry'); input.value = ''; speak('');
  $('card').hidden = false; go('ask');
  sound.open();
  const cd = $('countdown'); cd.hidden = false;
  for (let n = 3; n; n--) { cd.replaceChildren('The clock starts in ', el('b', {}, String(n))); sound.count(n); await wait(720); }
  cd.hidden = true; sound.count(0);
  input.value = ''; $('wall').replaceChildren(...Array.from({ length: SECONDS }, () => el('i')));
  $('clock').textContent = SECONDS; ask.classList.add('live'); input.focus({ preventScroll: true });
  live = true; left = SECONDS; deadline = performance.now() + SECONDS * 1000;
  measure();
  clearInterval(clockTimer); clockTimer = setInterval(tick, 100);
}
function tick() {
  if (!live || busy) return;
  const s = Math.max(0, Math.ceil((deadline - performance.now()) / 1000));
  if (s === left) return;
  left = s; $('clock').textContent = s;
  [...$('wall').children].forEach((b, i) => b.classList.toggle('gone', i >= s));
  ask.classList.toggle('hurry', s <= 5);
  if (s && s <= 5) { sound.tick(s); buzz(12); }
  if (!s) submit(true);
}
async function submit(final = false) {
  if (!live || busy) return;
  const text = input.value.trim();
  if (!text && !final) return;
  busy = true; const paused = performance.now();
  let r = { status: 'miss' };
  if (text) {
    try { r = await api.answer(day.date, round, text, final); }
    catch (e) {
      busy = false;
      if (final) { deadline = performance.now() + 10000; left = 0; speak('no', `${e.message} You have ten more seconds.`); }
      else { deadline += performance.now() - paused; speak('no', `${e.message} Try again.`); }
      return;
    }
  }
  if (r.status === 'hit') return land(r);
  if (final) return land(null);
  busy = false; deadline += performance.now() - paused;
  input.focus({ preventScroll: true });
  if (r.status === 'suggest') {
    input.value = r.answer; input.setSelectionRange(r.answer.length, r.answer.length);
    speak('ask', 'Did you mean ', el('b', {}, r.answer), '?', el('small', {}, 'Drop again to confirm, or keep typing'));
    sound.suggest();
  } else {
    speak('no', r.status === 'no' ? r.message : `“${text}” is not on the list. Try another.`);
    if (r.status !== 'no' || lastSpoken === text) input.select();
    lastSpoken = text; sound.no(); buzz([20, 30, 20]);
    ask.classList.remove('shake'); void ask.offsetWidth; ask.classList.add('shake');
  }
}
async function land(hit) {
  live = false; clearInterval(clockTimer); input.blur();
  const pts = hit ? hit.points : 0, from = depth;
  picks.push(hit ? { answer: hit.answer, points: hit.points, blurb: hit.blurb, others: hit.others } : { answer: null, points: 0 });
  remember();
  ask.classList.remove('live', 'hurry'); $('card').hidden = true; speak('');
  if (hit) { go('fall'); sound.jump(); await fall(from, pts, hit.answer); }
  else { sound.nothing(); world.hero.pose = 'toast'; }
  const T = TIERS[pts];
  const v = $('verdict'); v.style.setProperty('--c', color(pts)); v.classList.toggle('top', pts === 100);
  world.hero.pose = pts >= 85 ? 'toastWow' : 'toast'; world.hero.tilt = 0;
  $('vIcon').src = spriteUrl('t' + pts); $('vTier').textContent = T.name; $('vAnswer').textContent = hit ? hit.answer : '';
  $('vPoints').textContent = hit ? `${pts} points, ${comma(pts * FEET_PER_POINT)} feet down` : 'No points this time';
  $('vBlurb').textContent = (hit && hit.blurb) || T.line; $('vOthers').textContent = hit ? company(hit.others) : '';
  go('verdict'); $('verdict').hidden = false; pips(round + 1); tally();
  await wait(calm ? 100 : 420);
  const last = picks.length === 7;
  $('next').textContent = last ? 'See how deep you got' : 'Keep falling'; $('next').hidden = false; $('next').focus({ preventScroll: true });
}
const company = n => (n == null ? '' : n === 0 ? 'You are the first to say it' : n === 1 ? '1 other person said this' : `${comma(n)} other people said this`);
const total = () => picks.reduce((s, p) => s + (p?.points || 0), 0);
function tally() {
  const to = total(), from = shown, t0 = performance.now();
  const off = world.onFrame(() => { const p = Math.min(1, (performance.now() - t0) / 500); shown = Math.round(from + (to - from) * p); $('score').textContent = shown; if (p === 1) off(); });
}
function remember(done) { memory.log[day.date] = { number: day.number, picks, done: !!done || memory.log[day.date]?.done || false, score: total() }; save(); }

// ---------- results ----------
async function results(fresh) {
  let crowd = { players: null };
  try { crowd = await api.finish(day.date); } catch { /* still show the page */ }
  remember(true);
  const score = total(), [, rank, line] = rankFor(score), page = $('results');
  $('verdict').hidden = $('next').hidden = true; world.glow(0); world.hero.pose = 'toast';
  depth = score * FEET_PER_POINT; go('results');
  let run = 0;
  const stops = picks.map((p, i) => {
    run += p.points; const T = TIERS[p.points], body = el('div', { className: 'all', hidden: true });
    const b = el('button', { type: 'button', className: 'stop', 'aria-expanded': 'false', onclick: () => { const open = body.hidden; body.hidden = !open; b.setAttribute('aria-expanded', open); sound.tap(); if (open && !body.childNodes.length) explore(body, i); } },
      el('img', { src: spriteUrl('t' + p.points), alt: '', className: 'px' }),
      el('span', {}, el('span', { className: 'q' }, day.prompts[i].text), el('span', { className: 'a' }, p.answer || 'Nothing landed'), el('span', { className: 'n' }, [p.answer ? T.name : 'Tap for what would have', p.answer && company(p.others)].filter(Boolean).join('. '))),
      el('span', { className: 'p' }, String(p.points), el('i', {}, 'see all')));
    return el('li', { style: { '--c': color(p.points), '--pts': p.points } }, b, el('span', { className: 'yr' }, String(yearAt(run * FEET_PER_POINT))), body);
  });
  const history = Object.entries(memory.log).filter(([, d]) => d.done).sort(([a], [b]) => (a < b ? 1 : -1));
  const best = Math.max(...history.map(([, d]) => d.score)), avg = Math.round(history.reduce((s, [, d]) => s + d.score, 0) / history.length);
  let streak = 0; for (let t = Date.parse(day.today + 'T12:00Z'); ; t -= 864e5) { const d = new Date(t).toISOString().slice(0, 10); if (memory.log[d]?.done) streak++; else if (d !== day.today) break; }
  const copy = el('button', { type: 'button', className: 'go', onclick: () => share(copy, score) }, 'Copy result');
  const sheet = el('div', { className: 'sheet' },
    el('div', { className: 'mast' }, el('strong', {}, 'Pennillion'), el('span', {}, `No. ${day.number}, ${nice(day.date)}`)),
    el('div', { className: 'total' }, el('b', {}, String(score)), el('p', {}, 'out of 700', el('br'), 'You fell to ', el('em', {}, String(yearAt(score * FEET_PER_POINT))))),
    el('p', { className: 'rank' }, el('b', {}, `${rank}. `), line),
    el('div', { className: 'acts' }, copy),
    crowd.players ? theCrowd(crowd, score) : null,
    el('section', {}, el('h3', {}, 'Where you landed'), el('p', {}, 'Tap a stop to see every answer'), el('ol', { className: 'shaft' }, ...stops)),
    el('section', {}, el('h3', {}, 'Your record'), el('div', { className: 'log' }, ...[[streak, streak === 1 ? 'day in a row' : 'days in a row'], [history.length, 'played'], [avg, 'average'], [best, 'best']].map(([n, t]) => el('p', {}, el('b', {}, String(n)), t)))),
    day.archive.length > 1 ? el('section', {}, el('h3', {}, 'Earlier days'), el('div', { className: 'archive' }, ...day.archive.filter(a => a.date !== day.date).slice(0, 30).map(a => el('a', { href: `?d=${a.date}` }, `No. ${a.number}${memory.log[a.date]?.done ? `, ${memory.log[a.date].score}` : ''}`)))) : null,
    api.idea ? ideaBox() : null,
    el('section', {}, el('p', { id: 'until' }), el('p', { className: 'small', style: { 'margin-top': '12px' } }, 'A fan game, not affiliated with or endorsed by the University of Pennsylvania. Rules borrowed with admiration from ', el('a', { href: 'https://krillion.io', target: '_blank', rel: 'noopener' }, 'Krillion'), '.')));
  page.replaceChildren(sheet); page.hidden = false; page.scrollTop = 0; page.focus({ preventScroll: true });
  if (fresh) sound.finish();
  const end = Date.now() + day.nextIn * 1000;
  const count = () => { const s = Math.max(0, Math.round((end - Date.now()) / 1000)); const t = $('until'); if (t) t.textContent = s ? `Next set in ${[s / 3600, (s % 3600) / 60, s % 60].map(v => String(Math.floor(v)).padStart(2, '0')).join(':')}` : 'A new day. Reload to play.'; };
  count(); clearInterval(clockTimer); clockTimer = setInterval(count, 1000);
}
function theCrowd(c, score) {
  if (c.players < 5) return el('section', {}, el('h3', {}, c.players === 1 ? 'You are the first one down today' : `${c.players} people have played so far`), el('p', {}, 'The crowd chart appears once five people have finished.'));
  const bins = Array(20).fill(0), at = s => Math.min(19, Math.floor(s / 35)); c.scores.forEach(s => { bins[at(s.score)] += s.n; });
  const max = Math.max(...bins);
  return el('section', {}, el('h3', {}, `You beat ${c.beats}% of ${comma(c.players)} players`), el('p', {}, 'Everyone’s score today'),
    el('div', { className: 'crowd', role: 'img', 'aria-label': `You beat ${c.beats} percent of players` }, ...bins.map((n, i) => el('i', { className: i === at(score) ? 'me' : '', style: { height: `${(n / max) * 100}%` } }))),
    el('div', { className: 'scale' }, ...[0, 175, 350, 525, 700].map(n => el('span', {}, String(n)))));
}
async function explore(box, i) {
  box.append(el('p', { className: 'small' }, 'Fetching the list…'));
  let list;
  try { list = await api.answers(day.date, i); } catch (e) { box.replaceChildren(el('p', { className: 'small' }, e.message)); return; }
  list = [...list].sort((a, b) => b.points - a.points || a.name.localeCompare(b.name));
  let tier = 0, words = '';
  const ul = el('ul', { className: 'list' }), chips = el('div', { className: 'chips' });
  const search = el('input', { type: 'search', placeholder: `Search ${comma(list.length)} answers`, 'aria-label': 'Search answers', oninput: () => { words = search.value.toLowerCase(); show(); } });
  const show = () => {
    const hits = list.filter(a => (!tier || a.points === tier) && (!words || a.name.toLowerCase().includes(words)));
    ul.replaceChildren(...hits.slice(0, 150).map(a => el('li', { className: a.points === 100 ? 'top' : '', style: { '--c': color(a.points) } }, el('b', {}, a.name), el('span', {}, String(a.points)), a.blurb ? el('small', {}, a.blurb) : null, a.picks ? el('small', {}, a.picks === 1 ? '1 player said this' : `${comma(a.picks)} players said this`) : null)),
      ...(hits.length > 150 ? [el('li', { className: 'more' }, `And ${comma(hits.length - 150)} more. Search to find them.`)] : hits.length ? [] : [el('li', { className: 'more' }, 'Nothing matches that.')]));
    ul.scrollTop = 0;
  };
  const chip = (t, name, n) => { const b = el('button', { type: 'button', 'aria-pressed': String(t === tier), style: t ? { '--c': color(t) } : {}, onclick: () => { tier = t; [...chips.children].forEach(c => c.setAttribute('aria-pressed', String(c === b))); sound.tap(); show(); } }, `${name} ${comma(n)}`); return b; };
  chips.append(chip(0, 'All', list.length), ...[...GATES].reverse().filter(g => list.some(a => a.points === g)).map(g => chip(g, g === 100 ? 'Pennillion' : TIERS[g].name, list.filter(a => a.points === g).length)));
  box.replaceChildren(chips, search, ul); show();
}
function ideaBox() {
  const field = el('input', { type: 'text', maxLength: 200, 'aria-label': 'Your question idea', placeholder: 'Name a…' }), note = el('p', {}, 'Tell us what to ask');
  return el('section', {}, el('h3', {}, 'Got an idea for a question?'), note, el('form', { className: 'idea', onsubmit: async e => { e.preventDefault(); if (field.value.trim().length < 4) return; try { await api.idea(field.value); field.value = ''; note.textContent = 'Got it, thank you.'; sound.suggest(); } catch (x) { note.textContent = x.message; } } }, field, el('button', { className: 'go plain', type: 'submit' }, 'Send')));
}
async function share(button, score) {
  const text = [`Pennillion No. ${day.number}`, `${score} points, down to ${yearAt(score * FEET_PER_POINT)}`, picks.map(p => TIERS[p.points].mark).join(''), api.live ? location.origin : ''].filter(Boolean).join('\n');
  let ok = false;
  try { await navigator.clipboard.writeText(text); ok = true; } catch {
    const t = el('textarea', { value: text, style: { position: 'fixed', opacity: 0 } }); document.body.append(t); t.select(); try { ok = document.execCommand('copy'); } catch { /* no clipboard */ } t.remove();
  }
  button.textContent = ok ? 'Copied' : 'Could not copy'; sound.suggest(); setTimeout(() => { button.textContent = 'Copy result'; }, 1800);
}
const nice = d => new Date(d + 'T12:00').toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' });

// ---------- controls ----------
const SPEAKER = '<path fill="currentColor" d="M1 4h3v5H1zM4 3h1v7H4zM5 2h1v9H5zM6 1h1v11H6z"/>';
function paintSound() {
  $('soundBtn').innerHTML = `<svg viewBox="0 0 13 13" aria-hidden="true">${SPEAKER}${memory.mute ? '<path fill="#ff6b74" d="M8 4h1v1H8zM9 5h1v1H9zM10 6h1v1h-1zM11 7h1v1h-1zM11 4h1v1h-1zM10 5h1v1h-1zM9 7h1v1H9zM8 8h1v1H8zM12 8h1v1h-1zM12 3h1v1h-1z"/>' : '<path fill="currentColor" d="M8 5h1v3H8zM10 3h1v7h-1zM12 1h1v11h-1z"/>'}</svg>`;
  $('soundBtn').setAttribute('aria-label', memory.mute ? 'Turn sound on' : 'Turn sound off'); $('soundBtn').setAttribute('aria-pressed', String(!memory.mute)); setSound(!memory.mute);
}
$('soundBtn').onclick = () => { memory.mute = !memory.mute; save(); wake(); paintSound(); sound.tap(); };
$('helpBtn').onclick = () => { wake(); sound.tap(); $('help').showModal(); $('help').scrollTop = 0; };
$('help').addEventListener('click', e => { if (e.target === $('help')) $('help').close(); });
$('tierKey').append(...GATES.map(g => el('div', { style: { '--c': color(g) } }, el('img', { src: spriteUrl('t' + g), alt: '', className: 'px' }), el('b', {}, TIERS[g].name, el('small', {}, TIERS[g].line || 'One special answer per prompt. Rare, but worth knowing.')), el('i', {}, String(g)))));
ask.addEventListener('submit', e => { e.preventDefault(); submit(); });
input.addEventListener('input', () => { sound.key(); if (say.className) speak(''); });
$('start').onclick = () => {
  wake(); sound.tap();
  if (picks.length === 7) return results(false);
  input.focus({ preventScroll: true });                 // inside the tap, so phones raise the keyboard
  play(picks.length);
};
$('next').onclick = () => { sound.tap(); if (picks.length === 7) return results(true); input.focus({ preventScroll: true }); play(picks.length); };
$('stage').addEventListener('pointerdown', e => {
  const h = world.hero, near = Math.hypot(e.clientX / world.px - h.x, e.clientY / world.px - h.y) < 18;
  if (!near) return;
  wake(); sound.poke(); world.burst(e.clientX, e.clientY, ['#f6d9a0', '#b9712f', '#8a4b1f'], 12, 1.3); h.y -= 9;
});
addEventListener('resize', () => { world.resize(); layMarks(); measure(); seat(true); });
visualViewport?.addEventListener('resize', measure); visualViewport?.addEventListener('scroll', measure);
document.addEventListener('visibilitychange', () => { pauseSound(document.hidden); document.hidden ? world.stop() : world.start(); });

// ---------- begin ----------
async function begin() {
  paintSound(); layMarks(); measure(); seat(true);
  try {
    api = await connect(memory.player);
    day = await api.day(new URLSearchParams(location.search).get('d'));
  } catch (e) {
    $('start').textContent = 'Try again'; $('start').disabled = false; $('start').onclick = () => location.reload();
    $('edition').textContent = e.message; return;
  }
  const was = memory.log[day.date];
  if (was) { picks = was.picks.slice(0, 7); shown = total(); $('score').textContent = shown; }
  const b = $('start'); b.disabled = false;
  b.textContent = picks.length === 7 ? 'See your result' : picks.length ? `Pick up at prompt ${picks.length + 1}` : 'Drop in';
  $('edition').textContent = `No. ${day.number}, ${nice(day.date)}${day.date !== day.today && !location.search ? '. The latest set so far' : ''}`;
}
begin();

