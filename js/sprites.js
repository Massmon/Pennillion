// Every sprite is drawn here as text: one character per pixel.
const INK = {
  k: '#1a0f12', c: '#8a4b1f', d: '#b9712f', b: '#f6d9a0', h: '#ffeec4', e: '#1a0f12', p: '#f0a27a', w: '#ffffff',
  r: '#d0202c', R: '#7d0f18', B: '#1f4c9c', n: '#0d2350', y: '#ffd45e', Y: '#c98a1c', o: '#f0894d', O: '#a94d1c',
  g: '#3f6b57', G: '#27463a', s: '#6fc3e0', S: '#2f7d9c', m: '#8896b5', M: '#566488', l: '#c9d4ea', t: '#c9a86a', T: '#86683a', x: '#ff5a64',
};
export const ART = {
  toast: [
    '................', '....cccccccc....', '..ccbbbbbbbbcc..', '.cbhhbbbbbbbbbc.', '.cbhbbbbbbbbbdc.', '.cbbbbbbbbbbbdc.', '..cbbebbbbebbc..',
    '..cbbebbbbebbc..', '..cbpbbkkbbpbc..', '..cbbbbbbbbbdc..', '..rrBBrrBBrrBB..', '..rrBBrrBBrrBB..', '..cbbbbbbbrrbc..', '..cbbbbbbdBBdc..', '..ccccccccrrcc..', '....kk...kk.....', '....k....k......'],
  toastFall: [
    '..k..........k..', '..k.cccccccc.k..', '..kcbbbbbbbbck..', '.ccbhhbbbbbbbcc.', '.cbhbbbbbbbbbdc.', '.cbbbbbbbbbbbdc.', '..cbeebbbbeebc..',
    '..cbeebbbbeebc..', '..cbpbkkkkbpbc..', '..cbbbkkkkbbdc..', '..rrBBrrBBrrBBrr', '..rrBBrrBBrrBB.B', '..cbbbbbbbbbbc..', '..cbbbbbbbbbdc..', '..cccccccccccc..', '...kk.....kk....', '..k.........k...'],
  toastWow: [
    '..k..........k..', '..k.cccccccc.k..', '..kcbbbbbbbbck..', '.ccbhhbbbbbbbcc.', '.cbhbbbbbbbbbdc.', '.cbbbbbbbbbbbdc.', '..cbyebbbbyebc..',
    '..cbeebbbbeebc..', '..cbpkkkkkkpbc..', '..cbbbxxxxbbdc..', '..rrBBrrBBrrBB..', '..rrBBrrBBrrBB..', '..cbbbbbbbrrbc..', '..cbbbbbbdBBdc..', '..ccccccccrrcc..', '....kk...kk.....', '....k....k......'],
  // tier marks
  t10: ['rrrrrkrrrrrr', 'RRRRRkRRRRRR', 'kkkkkkkkkkkk', 'rrkrrrrrkrrr', 'RRkRRRRRkRRR', 'kkkkkkkkkkkk', 'rrrrrkrrrrrr', 'RRRRRkRRRRRR', 'kkkkkkkkkkkk', 'rrkrrrrrkrrr', 'RRkRRRRRkRRR'],
  t15: ['....kkkk....', '...kt..tk...', '.kkkkkkkkkk.', 'kttttttttttk', 'kttttttttttk', 'kTTTTyyTTTTk', 'kkkkkyykkkkk', 'kttttttttttk', 'kttttttttttk', 'kTTTTTTTTTTk', '.kkkkkkkkkk.'],
  t30: ['TTTTTTTTTTTT', 'TGGGGGGGGGGT', 'TGwwGGGwGGGT', 'TGGGwGwGwGGT', 'TGGGGwGGGwGT', 'TGGGGGGGGGGT', 'TGwwwwGGwwGT', 'TGGGGGGGGGGT', 'TTTTTTTTTTTT', '..T......T..', '.T........T.'],
  t60: ['...l...l....', '....l...l...', '...l...l....', '............', '.ooooooooo..', '.oOoooooooo.', '.oOooooooo.o', '.oOooooooo.o', '.oOoooooooo.', '.oOooooooo..', '..oooooooo..'],
  t85: ['............', '..xxxxxxxxx.', '..xRRwwRRRx.', '..xxxxxxxxx.', '.BBBBBBBBBB.', '.BnnnnyynnB.', '.BBBBBBBBBB.', 'ttttttttttt.', 'tTTwTTTTTTt.', 'ttttttttttt.', '............'],
  t100: ['...yyyy.....', '..yYYYYy..w.', '.yY....Yy...', '.yY....Yy...', '..yYYYYy..w.', '...yyyy.....', '....yY..w...', '....yY......', '....yYyy....', '....yY......', '....yYyyy...', '....yY......'],
  t0: ['....m.m.....', '..m.....m...', '............', '.m.......m..', '............', 'm.........m.', '............', '.m.......m..', '............', '..m.....m...', '....m.m.....'],
  // wanderers
  plane: ['l........', 'lll......', '.lwlll...', '..lwwwlll', '...ll....', '...l.....'],
  moth1: ['l...l', 'll.ll', '.lml.', '..m..'],
  moth2: ['.....', '.l.l.', '.lml.', 'l.m.l'],
  bat1: ['k.......k', 'kk.k.k.kk', 'kkkkkkkkk', '..kkkkk..', '...k.k...'],
  bat2: ['...k.k...', '..kkkkk..', '.kkkkkkk.', 'kk..k..kk', 'k.......k'],
  squirrel: ['.......TT.', '......TtT.', '..T...TtT.', '.tkt.TtT..', '.ttttTtT..', '..ttttT...', '..ttttt...', '..t..tt...'],
  card: ['llllll', 'lm.m.l', 'l.m..l', 'llllll'],
  key: ['..yyy..', '.y...y.', '.y...y.', '..yyy..', '...y...', '...y...', '...yy..', '...y...', '...yyy.'],
};
const made = new Map();
export function sprite(name, tint) {
  const id = name + (tint || '');
  if (made.has(id)) return made.get(id);
  const rows = ART[name], w = Math.max(...rows.map(r => r.length)), c = document.createElement('canvas');
  c.width = w; c.height = rows.length;
  const g = c.getContext('2d');
  rows.forEach((r, y) => [...r].forEach((ch, x) => { if (ch !== '.') { g.fillStyle = tint || INK[ch]; g.fillRect(x, y, 1, 1); } }));
  made.set(id, c);
  return c;
}
const urls = new Map();
export function spriteUrl(name) {
  if (!urls.has(name)) urls.set(name, sprite(name).toDataURL());
  return urls.get(name);
}
