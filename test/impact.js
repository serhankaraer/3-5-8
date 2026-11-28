'use strict';
// Özellik etkisi ölçümü (yavaş, npm test dışı): her özellik için odak bot 0 ve 100 değerinde, diğer özellikler ve diğer botlar 50.
// Eşleştirilmiş tasarım: aynı tohumla aynı dağıtım, koltuk dönüşümlü. Çıktı: oyun sonu toplam puan farkı (100 - 0).
// Çıktıda effect = toplam puan farkı, winPts = kazanma oranı farkı (yüzde puan).
// Kullanım: node test/impact.js <oyunSayısı> <özellik,özellik,...> [tohumBaşlangıcı]
const { Game } = require('../packages/engine/game');
const { Bot, TRAITS, EFFECT_CAP_PTS } = require('../packages/ai');
const S = require('../packages/ai/sim');

function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const flat = (v) => { const t = {}; for (const k of TRAITS) t[k] = v; return t; };

const stdev = (xs) => { if (xs.length < 2) return 0; const m = xs.reduce((a, x) => a + x, 0) / xs.length; return Math.sqrt(xs.reduce((a, x) => a + (x - m) * (x - m), 0) / (xs.length - 1)); };

function play(seed, focalSeat, focalTraits) {
  const g = new Game({ rng: mulberry32(seed) });
  g.drainEvents();
  const brng = mulberry32(seed + 900000);
  const bots = [0, 1, 2].map((s) => new Bot({ seat: s, traits: s === focalSeat ? focalTraits : flat(50), rng: brng }));
  const opp = [(focalSeat + 1) % 3, (focalSeat + 2) % 3];
  const m = { feedTotal: 0, feedTrail: 0, masterLeads: 0, leads: 0, trumpLeads: 0, trumpLeadChances: 0, diffs: [], leaderDiff: [], oppSurplus: [] };
  let totalsAtHandStart = [0, 0, 0];
  const onEvents = (evs) => {
    for (const ev of evs || []) {
      if (ev.type === 'dealt') totalsAtHandStart = g.totals.slice();
      if (ev.type === 'trickWon' && opp.includes(ev.seat)) {
        const won = g.tricksWon[focalSeat];
        const left = 16 - g.tricksWon.reduce((a, x) => a + x, 0);
        if (won >= g.targets[focalSeat] || won + left < g.targets[focalSeat]) {
          const trail = opp.slice().sort((a, b) => totalsAtHandStart[a] - totalsAtHandStart[b])[0];
          m.feedTotal++;
          if (ev.seat === trail) m.feedTrail++;
        }
      }
      if (ev.type === 'handEnd') {
        m.diffs.push(ev.diffs[focalSeat]);
        const leader = opp.slice().sort((a, b) => totalsAtHandStart[b] - totalsAtHandStart[a])[0];
        m.leaderDiff.push(ev.diffs[leader]);
        m.oppSurplus.push(Math.max(0, ev.diffs[opp[0]], ev.diffs[opp[1]]));
      }
    }
  };
  let guard = 0;
  while (g.phase !== 'gameEnd') {
    if (++guard > 5000) throw new Error('döngü');
    if (g.phase === 'trickEnd' || g.phase === 'handEnd') { onEvents(g.advance().events); continue; }
    const seat = g.actor();
    const view = g.view(seat);
    const action = bots[seat].decide(view);
    if (seat === focalSeat && g.phase === 'play' && !g.trick.length) {
      const cards = view.legal.cards;
      const playedAll = new Set(g.history.flatMap((r) => r.plays.map((p) => p.card)));
      m.leads++;
      if (S.isMaster(action.card, view.hand, playedAll)) m.masterLeads++;
      const tr = cards.filter((c) => c[0] === g.trump);
      if (tr.length && tr.length < cards.length) { m.trumpLeadChances++; if (action.card[0] === g.trump) m.trumpLeads++; }
    }
    const res = g.act(seat, action);
    if (!res.ok) throw new Error(res.error);
    onEvents(res.events);
  }
  const mean = (xs) => (xs.length ? xs.reduce((a, x) => a + x, 0) / xs.length : 0);
  return {
    pts: g.totals[focalSeat],
    win: g.winners.includes(focalSeat) ? 1 / g.winners.length : 0,
    beh: {
      trailShare: m.feedTotal ? m.feedTrail / m.feedTotal : null, // bozgunculuk: hedefi belli olunca geride kalan rakibe bırakılan el payı
      masterLead: m.leads ? m.masterLeads / m.leads : null, // risk: garanti eli hemen tahsil etme
      trumpLead: m.trumpLeadChances ? m.trumpLeads / m.trumpLeadChances : null, // saldırganlık
      diffSd: stdev(m.diffs), // risk: el sonucu dalgalanması
      leaderDiff: mean(m.leaderDiff), // skor farkındalığı: öndeki rakibin el farkı
      oppSurplus: mean(m.oppSurplus), // bozgunculuk: rakibin hedef aşımı
      shortAvg: mean(m.diffs.map((d) => Math.max(0, -d))), // risk: hedefin altında kalma miktarı (ceza)
    },
  };
}

const N = Number(process.argv[2] || 200);
const list = (process.argv[3] || TRAITS.join(',')).split(',');
const start = Number(process.argv[4] || 1);
for (const k of list) {
  const diffs = [];
  const wdiffs = [];
  const bdiffs = { trailShare: [], masterLead: [], trumpLead: [], diffSd: [], leaderDiff: [], oppSurplus: [], shortAvg: [] };
  for (let i = 0; i < N; i++) {
    const seed = 50000 + start + i;
    const seat = i % 3;
    const lo = play(seed, seat, { ...flat(50), [k]: 0 });
    const hi = play(seed, seat, { ...flat(50), [k]: 100 });
    diffs.push(hi.pts - lo.pts);
    wdiffs.push(hi.win - lo.win);
    for (const bk of Object.keys(bdiffs)) if (hi.beh[bk] != null && lo.beh[bk] != null) bdiffs[bk].push([lo.beh[bk], hi.beh[bk]]);
  }
  const m = diffs.reduce((a, x) => a + x, 0) / N;
  const sd = Math.sqrt(diffs.reduce((a, x) => a + (x - m) * (x - m), 0) / (N - 1));
  const wm = wdiffs.reduce((a, x) => a + x, 0) / N;
  const wsd = Math.sqrt(wdiffs.reduce((a, x) => a + (x - wm) * (x - wm), 0) / (N - 1));
  const beh = {};
  for (const [bk, pairs] of Object.entries(bdiffs)) {
    if (!pairs.length) continue;
    const d = pairs.map((x) => x[1] - x[0]);
    const lo0 = pairs.reduce((a, x) => a + x[0], 0) / pairs.length;
    const hi0 = pairs.reduce((a, x) => a + x[1], 0) / pairs.length;
    beh[bk] = { at0: +lo0.toFixed(3), at100: +hi0.toFixed(3), se: +(stdev(d) / Math.sqrt(d.length)).toFixed(3) };
  }
  console.log(JSON.stringify({ trait: k, n: N, effect: +m.toFixed(2), se: +(sd / Math.sqrt(N)).toFixed(2), winPts: +(wm * 100).toFixed(1), winSe: +((wsd / Math.sqrt(N)) * 100).toFixed(1), cap: EFFECT_CAP_PTS, beh }));
}
