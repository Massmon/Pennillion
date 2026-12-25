// Two ways to play with the same interface: against the server, or from a bundled file
// (the offline build sets window.PENNILLION_OFFLINE to that file's path).
import { buildIndex } from './matcher.js';

async function call(path, body) {
  const res = await fetch(path, body ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : undefined);
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'The server did not answer.');
  return data;
}
function online(player) {
  return {
    live: true,
    day: d => call('api/day' + (d ? `?d=${encodeURIComponent(d)}` : '')),
    answer: (day, round, text, final) => call('api/answer', { day, round, text, final, player }),
    finish: day => call('api/finish', { day, player }),
    answers: async (day, round) => (await call(`api/answers?d=${day}&r=${round}&player=${player}`)).answers,
    idea: text => call('api/idea', { text }),
  };
}
const nyDate = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
function secondsToMidnight() {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', hour12: false, hour: '2-digit', minute: '2-digit', second: '2-digit' }).formatToParts(new Date()).map(x => [x.type, Number(x.value)]));
  return 86400 - ((p.hour % 24) * 3600 + p.minute * 60 + p.second);
}
async function offline(file) {
  const data = await (await fetch(file)).json();
  const indexes = new Map(), today = nyDate();
  const open = data.days.filter(d => d.date <= today).sort((a, b) => (a.date < b.date ? 1 : -1));
  const days = open.length ? open : data.days.slice(0, 1);
  const find = d => days.find(x => x.date === d) || days[0];
  const index = pool => { if (!indexes.has(pool)) indexes.set(pool, buildIndex(data.pools[pool])); return indexes.get(pool); };
  return {
    live: false,
    async day(d) {
      const day = find(d);
      return { date: day.date, number: day.number, today, nextIn: secondsToMidnight(), prompts: day.prompts.map(p => ({ text: p.text, note: p.note, total: data.pools[p.pool].answers.length })), archive: days.map(x => ({ date: x.date, number: x.number })) };
    },
    async answer(d, round, text, final) {
      const pool = find(d).prompts[round].pool, list = data.pools[pool].answers;
      const r = index(pool).match(text);
      if (r.status === 'suggest' && !final) return { status: 'suggest', answer: list[r.index].name };
      if (r.index == null) return r;
      const a = list[r.index];
      return { status: 'hit', answer: a.name, points: a.points, blurb: a.blurb, others: null };
    },
    finish: async () => ({ players: null }),
    answers: async (d, round) => data.pools[find(d).prompts[round].pool].answers.map(a => ({ ...a, picks: null })),
    idea: null,
  };
}
export const connect = player => (window.PENNILLION_OFFLINE ? offline(window.PENNILLION_OFFLINE) : online(player));
