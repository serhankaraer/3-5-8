'use strict';
// Arketip gücü doğrulaması (npm test'e dahil değil, yavaş): rastgele üçlü masalarda arketip başına ortalama puan.
// Kullanım: node test/tournament.js [oyunSayısı]
const { Game } = require('../packages/engine/game');
const { Bot, ARCHETYPES, genProfile } = require('../packages/ai');

function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const N = Number(process.argv[2] || 300);
const acc = {};
const t0 = Date.now();
for (let i = 1; i <= N; i++) {
  const rng = mulberry32(7000 + i);
  const g = new Game({ rng });
  g.drainEvents();
  const ids = [];
  while (ids.length < 3) { const a = ARCHETYPES[Math.floor(rng() * 16)].id; if (!ids.includes(a)) ids.push(a); }
  const profs = ids.map((id) => genProfile(rng, id));
  const bots = profs.map((p, s) => new Bot({ seat: s, traits: p.traits, rng }));
  let guard = 0;
  while (g.phase !== 'gameEnd') {
    if (++guard > 5000) throw new Error('döngü');
    if (g.phase === 'trickEnd' || g.phase === 'handEnd') { g.advance(); continue; }
    const seat = g.actor();
    const res = g.act(seat, bots[seat].decide(g.view(seat)));
    if (!res.ok) throw new Error(`geçersiz hamle ${res.error}`);
  }
  profs.forEach((p, s) => {
    const a = (acc[p.name] = acc[p.name] || { n: 0, pts: 0, wins: 0, level: p.level, avg: 0 });
    a.n++; a.pts += g.totals[s]; a.avg += p.avg;
    if (g.winners.includes(s)) a.wins++;
  });
}
const rows = Object.entries(acc).map(([name, a]) => ({ name, level: a.level, avg: a.avg / a.n, n: a.n, pts: a.pts / a.n, win: (100 * a.wins) / a.n }))
  .sort((x, y) => y.pts - x.pts);
console.log(`${N} oyun, ${((Date.now() - t0) / 1000).toFixed(0)} sn`);
for (const r of rows) console.log(`${r.name.padEnd(20)} ${r.level.padEnd(10)} ort.özellik ${r.avg.toFixed(1).padStart(5)}  oyun ${String(r.n).padStart(3)}  ort.puan ${r.pts.toFixed(2).padStart(6)}  galibiyet %${r.win.toFixed(0)}`);
