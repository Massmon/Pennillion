// Answer matching, shared by the server and the offline build.
//
// match(text) returns one of
//   { status: 'hit', index }          accepted
//   { status: 'suggest', index }      probably a typo: ask the player to confirm
//   { status: 'no', message }         known wrong answer that deserves an explanation
//   { status: 'miss' }                not on the list
//
// The rule throughout: exact things are accepted, near things are offered,
// and when two answers are equally near the more common one is offered.

const SAME = {
  street: 'st', saint: 'st', avenue: 'ave', av: 'ave', building: 'bldg', center: 'ctr', centre: 'ctr',
  theatre: 'theater', doctor: 'dr', mount: 'mt', professor: 'prof', laboratory: 'lab', laboratories: 'lab',
  labs: 'lab', university: 'univ', and: 'n', n: 'n', first: '1', '1st': '1', second: '2', '2nd': '2',
  one: '1', two: '2', three: '3', four: '4', five: '5', six: '6', seven: '7', eight: '8', nine: '9', ten: '10',
};
const LETTERS = { 'ß': 'ss', 'ł': 'l', 'ø': 'o', 'æ': 'ae', 'œ': 'oe', 'đ': 'd', 'ð': 'd', 'þ': 'th', 'ı': 'i' };

export function normalize(text) {
  let s = String(text ?? '').toLowerCase().normalize('NFKD').replace(/\p{M}/gu, '');
  s = s.replace(/[ßłøæœđðþı]/g, c => LETTERS[c]);
  s = s.replace(/['’‘`´ʻ]/g, '').replace(/&/g, ' and ').replace(/\b([a-z])\.(?=[a-z]\b)/g, '$1');
  s = s.replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
  s = s.replace(/^(the|a|an) (?=.)/, '');
  return s.split(' ').map(t => SAME[t] ?? t).join(' ');
}
const squash = s => s.replace(/ /g, '');
const singular = s => s.split(' ').map(t => (t.length > 3 && t.endsWith('s') && !t.endsWith('ss') ? t.slice(0, -1) : t)).join(' ');
const sorted = s => s.split(' ').sort().join(' ');

// Optimal string alignment distance (typos, missing, extra and swapped letters), giving up past `max`.
export function distance(a, b, max = 99) {
  if (a === b) return 0;
  const n = a.length, m = b.length;
  if (Math.abs(n - m) > max) return max + 1;
  let p2 = [], p1 = Array.from({ length: m + 1 }, (_, j) => j), cur;
  for (let i = 1; i <= n; i++) {
    cur = [i];
    let best = i;
    for (let j = 1; j <= m; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      let v = Math.min(p1[j] + 1, cur[j - 1] + 1, p1[j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) v = Math.min(v, p2[j - 2] + 1);
      cur[j] = v;
      if (v < best) best = v;
    }
    if (best > max) return max + 1;
    p2 = p1; p1 = cur;
  }
  return p1[m];
}

// A small sound-alike key, so "shoolkill" can find "Schuylkill" and "kareeko" can find "Karikó".
export function sound(s) {
  let t = squash(s).replace(/[0-9]/g, '');
  if (!t) return '';
  t = t.replace(/^(kn|gn|pn|wr)/, m => m[1]).replace(/^x/, 's').replace(/^wh/, 'w')
    .replace(/sch(uy|oo)l?/g, 'skl').replace(/tch|sch|ch|sh/g, 'x').replace(/ph|gh(?=t)/g, 'f').replace(/ght/g, 't')
    .replace(/ck|q|c(?![eiy])/g, 'k').replace(/c(?=[eiy])/g, 's').replace(/g(?=[eiy])/g, 'j').replace(/dg/g, 'j')
    .replace(/z/g, 's').replace(/v/g, 'f').replace(/d/g, 't').replace(/b/g, 'p').replace(/th/g, 't');
  return t[0].replace(/[aeiouy]/, 'a') + t.slice(1).replace(/[aeiouyhw]/g, '').replace(/(.)\1+/g, '$1');
}

const allowance = len => (len <= 2 ? 0 : len <= 4 ? 1 : len <= 7 ? 2 : len <= 12 ? 3 : Math.floor(len * 0.27));

export function buildIndex(pool) {
  const answers = pool.answers;             // [{ name, aliases, points, blurb }]
  const drop = new Set((pool.drop || []).map(w => normalize(w)));
  // Filler words people misspell too ("Towne Biulding")
  const filler = [...new Set([...Object.keys(SAME), ...(pool.drop || []).flatMap(w => w.toLowerCase().split(' '))])].filter(w => w.length >= 5);
  const mend = s => s.split(' ').map(t => {
    if (t.length < 5) return t;
    const w = filler.find(f => distance(t, f, 1) <= 1);
    return w ? SAME[w] ?? w : t;
  }).join(' ');
  const strip = s => s.split(' ').filter(t => !drop.has(t)).join(' ');
  const exact = new Map(), loose = new Map(), keys = [];
  const add = (map, k, i) => { if (!k) return; const set = map.get(k); if (set) set.add(i); else map.set(k, new Set([i])); };
  const refuse = new Map(), refuseKeys = [];

  (pool.refuse || []).forEach(r => [r.name, ...(r.aliases || [])].forEach(n => {
    const k = normalize(n); refuse.set(k, r); refuse.set(squash(k), r); refuseKeys.push({ k: squash(k), r });
  }));

  answers.forEach((a, i) => {
    for (const raw of [a.name, ...(a.aliases || [])]) {
      const k = normalize(raw);
      if (!k) continue;
      add(exact, k, i); add(exact, squash(k), i);
      const s = strip(k);
      if (s && s !== k && squash(s).length > 1) { add(loose, s, i); add(loose, squash(s), i); }
      add(loose, singular(k), i); add(loose, sorted(k), i); if (s) add(loose, sorted(singular(s)), i);
      keys.push({ i, k: squash(k), t: k.split(' ') });
      if (s && s !== k && squash(s).length > 3) keys.push({ i, k: squash(s), t: s.split(' ') });
    }
    if (pool.kind === 'person') {
      const t = normalize(a.name.replace(/\s+(jr|sr|ii|iii|iv)\.?$/i, '')).split(' ');
      if (t.length > 1) {
        const last = t[t.length - 1];
        a._last = last;
        if (last.length > 2) add(loose, last, i);
        if (t.length > 2) add(loose, `${t[0]} ${last}`, i);
      }
    }
  });
  for (const e of keys) e.s = e.k.length >= 5 ? sound(e.k) : '';

  const commoner = (x, y) => answers[x].points - answers[y].points || answers[x].name.length - answers[y].name.length;
  const pick = set => [...set].sort(commoner)[0];

  function match(text) {
    let q = normalize(text);
    if (pool.strip === 'digits') q = normalize(String(text).replace(/[0-9]+/g, ' ')) || q;   // "CIS 1200" is still CIS
    const qs = squash(q);
    if (!qs) return { status: 'miss' };

    for (const k of [q, qs]) {
      if (exact.has(k)) return { status: 'hit', index: pick(exact.get(k)) };
      if (refuse.has(k)) return { status: 'no', message: refuse.get(k).message };
    }
    const qd = strip(q);
    for (const k of [q, qs, qd, squash(qd), singular(q), sorted(q), sorted(singular(qd))]) {
      if (!k) continue;
      const set = loose.get(k) || exact.get(k);
      if (!set) continue;
      if (set.size === 1) return { status: 'hit', index: [...set][0] };
      return { status: 'suggest', index: pick(set) };
    }

    // Near spellings
    let best = null;
    const consider = (i, score) => {
      if (!best || score < best.score - 1e-9 || (Math.abs(score - best.score) < 1e-9 && commoner(i, best.i) < 0)) best = { i, score };
    };
    const qsound = qs.length >= 5 ? sound(q) : '';
    const mended = strip(mend(q));
    if (mended && mended !== qd) for (const k of [mended, squash(mended)]) {
      const set = exact.get(k) || loose.get(k);
      if (set) return { status: 'suggest', index: pick(set) };
    }
    const forms = [...new Set([qs, squash(qd), squash(mended)])].filter(f => f.length > 2);
    for (const f of forms) {
      for (const e of keys) {
        const len = Math.max(f.length, e.k.length);
        const max = allowance(Math.min(f.length, e.k.length));
        const near = max ? distance(f, e.k, max) : 99;
        if (near <= max && (f[0] === e.k[0] || (near === 1 && len > 4) || near / len <= 0.2)) { consider(e.i, near / len); continue; }
        if (qsound.length >= 3 && e.s === qsound) {
          const d = distance(f, e.k, Math.ceil(len * 0.5));
          if (d <= len * 0.5) consider(e.i, 0.3 + d / len);
        }
      }
    }

    // Part of a name ("carpet" for "Magic Carpet"), or a name buried in extra words
    if (!best || best.score > 0.2) {
      const qt = qd.split(' ').filter(t => t.length > 1);
      const long = qt.filter(t => t.length >= 4);
      for (const e of keys) {
        if (long.length && qt.every(t => e.t.some(u => u === t || (t.length >= 5 && distance(t, u, 1) <= 1)))) {
          consider(e.i, 0.22 + 0.02 * (e.t.length - qt.length));
        } else if (e.k.length >= 5 && e.t.every(t => qt.includes(t)) && (e.t.length > 1 || e.t[0].length >= 6)) {
          consider(e.i, 0.24 - 0.01 * e.t.length);
        } else if (qs.length >= 5 && e.k.startsWith(qs)) {
          consider(e.i, 0.3 + 0.1 * (1 - qs.length / e.k.length));
        }
      }
      if (pool.kind === 'person' && qs.length >= 5 && !q.includes(' ')) {
        answers.forEach((a, i) => {
          if (a._last && a._last.length >= 5) {
            const d = distance(qs, a._last, allowance(qs.length));
            if (d <= allowance(Math.min(qs.length, a._last.length)) && d < 3) consider(i, 0.05 + d / a._last.length);
          }
        });
      }
    }
    // A misspelled "Amy Gutman" deserves the same explanation as Amy Gutmann
    let no = null;
    for (const e of refuseKeys) {
      const max = Math.min(2, allowance(Math.min(qs.length, e.k.length))), d = qs.length > 4 ? distance(qs, e.k, max) : 99;
      if (d <= max && (!no || d / e.k.length < no.score)) no = { score: d / e.k.length, r: e.r };
    }
    if (no && (!best || no.score < best.score)) return { status: 'no', message: no.r.message };
    if (best) return { status: 'suggest', index: best.i };
    return { status: 'miss' };
  }
  return { match };
}
