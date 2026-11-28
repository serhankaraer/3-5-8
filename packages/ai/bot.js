'use strict';
const { SUITS, suitOf, rankOf, makeDeck, shuffle } = require('../engine/cards');
const S = require('./sim');
const R = require('../engine/rules');
const { thinkDelayMs, randn, blunderP, effectiveTraits } = require('./personality');

const ALL = makeDeck();
const HONOR = { 14: 5, 13: 4, 12: 3, 11: 2, 10: 1 };

// Bot sadece `Game.view(seat)` çıktısını görür (insan oyuncuyla aynı bilgi).
// 7 özellik (1-100), arketip sisteminden gelir (bkz. personality.js / archetypes.js):
//  memory      : oynanmış kartların ve renk bitirmelerin kaçını hatırladığı (kart sayma)
//  trump       : koz seçimi, 4 kart gömme ve kart değişiminde iletilecek kartları seçme kalitesi
//  foresight   : örnekleme (olası dağılımları simüle etme) sayısı
//  score       : kendi hedefini hatırlama, puan tablosunda öndeki rakibi engelleme
//  aggression  : inisiyatif (koz çekme, yüksek kartla eli alma) eğilimi
//  risk        : (yüksek = temkinli) hedefin altında kalma cezasını ve belirsizliği kaçınma
//  consistency : alt-optimal (2./3. en iyi) hamle seçme olasılığı: P = ((100-C)/100)^2 * 0.45
// Düşünme gecikmesi özellik değildir: her hamlede 1-3 sn rastgele.
class Bot {
  constructor({ seat, traits, rng = Math.random }) {
    this.seat = seat;
    this.rawTraits = traits;
    this.traits = effectiveTraits(traits); // etki ölçeği uygulanmış değerler (bkz. personality.js)
    this.rng = rng;
    this.handNo = null;
    this.seen = 0;
    this.remembered = new Set();
    this.voids = { 0: {}, 1: {}, 2: {} };
  }

  thinkDelay() { return thinkDelayMs(this.rng); }

  // Karar tutarlılığına göre en iyi hamle yerine 2. (%70) veya 3. (%30) en iyiyi seçer; ranked en iyiden kötüye.
  _pickRanked(ranked) {
    if (ranked.length > 1 && this.rng() < blunderP(this.traits.consistency)) {
      const i = ranked.length > 2 && this.rng() < 0.3 ? 2 : 1;
      return ranked[i];
    }
    return ranked[0];
  }

  // Oynanmış elleri (herkese açık bilgi) hafıza özelliğine göre içselleştirir.
  _sync(view) {
    if (this.handNo !== view.handNo) {
      this.handNo = view.handNo;
      this.seen = 0;
      this.remembered = new Set();
      this.voids = { 0: {}, 1: {}, 2: {} };
    }
    const pm = 0.2 + (0.8 * this.traits.memory) / 100;
    for (; this.seen < view.history.length; this.seen++) {
      const rec = view.history[this.seen];
      const led = suitOf(rec.plays[0].card);
      for (const p of rec.plays) {
        if (p.seat === view.you || this.rng() < pm) this.remembered.add(p.card);
        if (suitOf(p.card) !== led && p.seat !== view.you && this.rng() < 0.3 + 0.7 * (this.traits.memory / 100)) {
          this.voids[p.seat][led] = true; // renk bitirme: iyi hafızalı bot yakalar
          if (view.trump && suitOf(p.card) !== view.trump) this.voids[p.seat][view.trump] = true; // rengi yok ve koz atmadı: kozu da yok
        }
      }
    }
  }

  _voidsNow(view) {
    const v = { 0: { ...this.voids[0] }, 1: { ...this.voids[1] }, 2: { ...this.voids[2] } };
    if (view.trick.length) {
      const led = suitOf(view.trick[0].card);
      for (const p of view.trick) {
        if (suitOf(p.card) !== led) {
          v[p.seat][led] = true;
          if (view.trump && suitOf(p.card) !== view.trump) v[p.seat][view.trump] = true;
        }
      }
    }
    return v;
  }

  _pool(view) {
    const known = new Set(view.hand);
    for (const c of this.remembered) known.add(c);
    for (const p of view.trick) known.add(p.card);
    if (view.discarded) for (const c of view.discarded) known.add(c);
    return ALL.filter((c) => !known.has(c));
  }

  _dealOpp(view, pool, voids) {
    const me = view.you;
    const o = [(me + 1) % 3, (me + 2) % 3];
    const need = { [o[0]]: view.counts[o[0]], [o[1]]: view.counts[o[1]] };
    const hands = { [o[0]]: [], [o[1]]: [] };
    const leftovers = [];
    for (const c of shuffle(pool, this.rng)) {
      const s = suitOf(c);
      const cand = o.filter((x) => hands[x].length < need[x] && !(voids[x] && voids[x][s]));
      if (cand.length) hands[cand[Math.floor(this.rng() * cand.length)]].push(c);
      else leftovers.push(c);
    }
    for (const x of o) while (hands[x].length < need[x] && leftovers.length) hands[x].push(leftovers.pop());
    return hands;
  }

  decide(view) {
    this._sync(view);
    switch (view.legal && view.legal.kind) {
      case 'discard': return { type: 'discard', cards: this._discard(view) };
      case 'trump': return { type: 'trump', suit: this._trump(view) };
      case 'pass': return { type: 'pass', cards: this._pass(view) };
      case 'play': return { type: 'play', card: this._play(view) };
      default: return null;
    }
  }

  // --- 4 kart gömme (koz belli, kitty henüz alınmadı) ---
  _discard(view) {
    const hand = view.hand;
    const trump = view.trump;
    const eng = this.traits.trump / 100;
    const noiseAmp = (1 - eng / 1.5) * 6;
    const bySuit = {};
    for (const s of SUITS) bySuit[s] = hand.filter((c) => suitOf(c) === s);
    const strengthOf = (s) => bySuit[s].reduce((a, c) => a + (HONOR[rankOf(c)] || 0), 0) + 1.5 * bySuit[s].length;
    const keep = (c) => {
      const s = suitOf(c);
      let v;
      if (s === trump) {
        v = 30 + rankOf(c); // kozlar en son gömülür
      } else {
        v = rankOf(c) + 0.8 * strengthOf(s);
        const cards = bySuit[s];
        // iyi ıskartacı kısa ve zayıf yan rengi tamamen boşaltıp koz kesmeyi planlar
        if (cards.length <= 4 && Math.max(...cards.map(rankOf)) <= 11) v -= eng * 6;
      }
      return v + (this.rng() - 0.5) * 2 * noiseAmp;
    };
    const order = hand.map((c) => ({ c, v: keep(c) })).sort((a, b) => a.v - b.v).map((x) => x.c);
    const pick = order.slice(0, 4);
    // tutarlılık: dalgınlıkla 4. gömülecek kart yerine bir sonrakini gömer
    if (this.rng() < blunderP(this.traits.consistency)) pick[3] = order[4];
    return pick;
  }

  // --- koz seçimi (kart değişimi bitti; elde 16 kart var, kitty henüz görülmedi) ---
  _trump(view) {
    const me = view.you;
    const hand = view.hand;
    const risk = 100 - this.traits.risk; // temkinli (yüksek risk yönetimi) uzun renk, atak kısa-güçlü renk sever
    const foresight = this.traits.trump; // koz seçimi: koz mühendisliği kadar derin simülasyon
    const heur = {};
    for (const s of SUITS) {
      const cards = hand.filter((c) => suitOf(c) === s);
      const honors = cards.reduce((a, c) => a + (HONOR[rankOf(c)] || 0), 0);
      const wLen = 2.5 + (50 - risk) / 50; // temkinli oyuncu uzun renk, riskli oyuncu kısa-güçlü renk sever
      heur[s] = honors + wLen * cards.length;
    }
    const noiseAmp = (1 - foresight / 100) * 1.4 + 0.1;
    if (foresight < 10) {
      return this._pickRanked(SUITS.map((s) => ({ s, v: heur[s] + (this.rng() - 0.5) * 12 * noiseAmp })).sort((a, b) => b.v - a.v)).s;
    }
    const n = 3 + Math.round((foresight / 100) * 12);
    const pool = ALL.filter((c) => !hand.includes(c) && !(view.discarded || []).includes(c));
    const opp = [(me + 1) % 3, (me + 2) % 3];
    const sum = {};
    for (const s of SUITS) sum[s] = 0;
    for (let k = 0; k < n; k++) {
      const deal = shuffle(pool, this.rng);
      const h = [[], [], []];
      h[opp[0]] = deal.slice(0, 16);
      h[opp[1]] = deal.slice(16, 32);
      for (const s of SUITS) {
        const st = {
          hands: [h[0].slice(), h[1].slice(), h[2].slice()],
          trump: s, trick: [], turn: (me + 1) % 3, tricks: [0, 0, 0], played: new Set(),
        };
        st.hands[me] = hand.slice();
        sum[s] += S.rollout(st)[me];
      }
    }
    return this._pickRanked(SUITS.map((s) => ({ s, v: sum[s] / n + (this.rng() - 0.5) * 5 * noiseAmp + heur[s] * 0.02 }))
      .sort((a, b) => b.v - a.v)).s;
  }

  // --- kart değişimi: iletilecek kartları seç (hepsi tek seferde, körlemesine) ---
  // Veren, iletilen her kart için o renkteki en yüksek kartını geri verir; aynı renkten birden çok kart iletilirse
  // sıradaki en yüksek kartlar gelir. Her renkte en düşük kartlardan başlayarak beklenen kazancı en yüksek olanları seçer.
  _pass(view) {
    const hand = view.hand;
    const n = view.legal.count;
    const known = new Set(hand);
    if (view.discarded) for (const c of view.discarded) known.add(c);
    const cands = [];
    for (const s of SUITS) {
      const mine = hand.filter((c) => suitOf(c) === s).sort((a, b) => rankOf(a) - rankOf(b));
      const tops = [];
      for (let r = 14; r >= 2; r--) if (!known.has(s + r)) tops.push(r);
      mine.forEach((c, k) => {
        const t0 = tops[k] != null ? tops[k] : 0;
        const t1 = tops[k + 1] != null ? tops[k + 1] : t0;
        const expTop = 0.6 * t0 + 0.4 * t1;
        // k. en düşük kart, k+1. iletilen kart olarak gider; gelen kart de o renkteki k. en yüksek bilinmeyen karta yakın olur
        cands.push({ card: c, k, gain: Math.max(0, expTop - rankOf(c)) + this.rng() * (0.5 + 6 * (1 - this.traits.trump / 100)) });
      });
    }
    // aynı renkte düşük kartlar sırayla gitmeli: k. kart ancak (k-1). kart seçildiyse seçilebilir
    const chosen = [];
    const taken = {};
    while (chosen.length < n) {
      let best = null;
      for (const c of cands) {
        if ((taken[suitOf(c.card)] || 0) !== c.k) continue;
        if (!best || c.gain > best.gain) best = c;
      }
      if (!best) break;
      chosen.push(best.card);
      taken[suitOf(best.card)] = (taken[suitOf(best.card)] || 0) + 1;
    }
    for (const c of hand) if (chosen.length < n && !chosen.includes(c)) chosen.push(c);
    // tutarlılık: dalgınlıkla son seçilen yerine elden başka bir kart iletir
    if (chosen.length && this.rng() < blunderP(this.traits.consistency)) {
      const rest = hand.filter((c) => !chosen.includes(c));
      if (rest.length) chosen[chosen.length - 1] = rest[Math.floor(this.rng() * rest.length)];
    }
    return chosen;
  }

  // --- el oynama ---
  _play(view) {
    const me = view.you;
    const legal = view.legal.cards;
    if (legal.length === 1) return legal[0];
    const T = this.traits;
    const trump = view.trump;
    const played = new Set(this.remembered);
    for (const p of view.trick) played.add(p.card);
    const foresight = T.foresight;
    if (foresight < 10) {
      const hands = [[], [], []];
      hands[me] = view.hand.slice();
      const best = S.policy(me, { hands, trump, broken: !!view.trumpBroken, trick: view.trick, played });
      if (this.rng() < blunderP(T.consistency)) {
        const rest = legal.filter((c) => c !== best);
        if (rest.length) return rest[Math.floor(this.rng() * rest.length)];
      }
      return best;
    }
    const n = 3 + Math.round((foresight / 100) * 20);
    const pool = this._pool(view);
    const voids = this._voidsNow(view);
    const opp = [(me + 1) % 3, (me + 2) % 3];
    const targets = view.targets;
    // puan tablosunda önde olan rakip "tehdit" sayılır
    const threat = opp.slice().sort((a, b) => (view.totals[b] - view.totals[a]) || (view.tricksWon[b] - view.tricksWon[a]))[0];
    // hedef/skor farkındalığı: zayıf bot kendi hedefini karıştırabilir (3, 5 ya da 8)
    let myTarget = targets[me];
    if (this.rng() < (1 - T.score / 100) * 0.5) myTarget = [3, 5, 8][Math.floor(this.rng() * 3)];
    const wScore = (0.8 * T.score) / 100; // öndeki rakibin el almasını engelleme
    // Kart değişimi değeri: bu elin farkı bir sonraki elin başında kart alıp vermeyi belirler (3., 6. el ve son elden sonra değişim yok:
    // sonraki 4. ve 7. el af). Skor farkındalığı yüksek bot bu değeri bilir ve hesaba katar; risk yönetimi altında kalmanın ek cezasını,
    // bozgunculuk rakibin hedefi aşıp kart kazanmasını engellemeyi ağırlıklandırır.
    const exchangeNext = view.handNo < view.totalHands && view.handNo % 3 !== 0;
    const kx = exchangeNext ? (0.4 * T.score) / 100 : 0;
    const shortPen = kx + (exchangeNext ? (1.2 * T.risk) / 100 : (0.5 * T.risk) / 100);
    const sdF = -((T.risk - 50) / 50) * 0.8; // temkinli: belirsizlikten kaçın, atılgan: sever
    // bozgunculuk: kendi hedefi tamamlandıysa ya da artık yetişemiyorsa rakiplerin hedeflerini bozmaya döner
    const aggr = (T.aggression - 50) / 50;
    const best = view.trick.length ? view.trick.reduce((a, p) => (R.cardBeats(p.card, a, trump) ? p.card : a), view.trick[0].card) : null;
    const vals = legal.map(() => []);
    for (let k = 0; k < n; k++) {
      const oh = this._dealOpp(view, pool, voids);
      legal.forEach((c, i) => {
        const hands = [[], [], []];
        hands[me] = view.hand.filter((x) => x !== c);
        hands[opp[0]] = oh[opp[0]].slice();
        hands[opp[1]] = oh[opp[1]].slice();
        const st = {
          hands, trump, broken: !!view.trumpBroken || suitOf(c) === trump,
          trick: view.trick.map((p) => ({ seat: p.seat, card: p.card })).concat([{ seat: me, card: c }]),
          turn: (me + 1) % 3, tricks: view.tricksWon.slice(), played: new Set(played),
        };
        S.rollout(st);
        const tm = st.tricks[me];
        let v = tm + kx * Math.max(0, tm - myTarget) - shortPen * Math.max(0, myTarget - tm) - wScore * st.tricks[threat];
        vals[i].push(v);
      });
    }
    const ranked = legal.map((c, i) => {
      const arr = vals[i];
      const mean = arr.reduce((a, x) => a + x, 0) / arr.length;
      const sd = Math.sqrt(arr.reduce((a, x) => a + (x - mean) * (x - mean), 0) / arr.length);
      // saldırganlık: inisiyatif (koz çekmek, eli yüksek kartla almak) küçük bir fayda/ceza olarak eklenir
      let init = 0;
      if (!view.trick.length) {
        if (suitOf(c) === trump) init += 0.6;
      } else if (R.cardBeats(c, best, trump) && rankOf(c) >= 12) init += 0.25;
      // risk yönetimi: temkinli bot garanti eli (kesin alıcı kart) hemen tahsil eder, atılgan bot beklemeyi sever
      let sure = 0;
      if (!view.trick.length && S.isMaster(c, view.hand, played)) sure = ((T.risk - 50) / 50) * 0.5;
      return { c, v: mean + sdF * sd + aggr * init + sure + (this.rng() - 0.5) * 0.02 };
    }).sort((a, b) => b.v - a.v);
    return this._pickRanked(ranked).c;
  }
}

// Hata halinde oyunun kilitlenmemesi için rastgele geçerli hamle.
function randomAction(view, rng = Math.random) {
  const l = view.legal;
  if (!l) return null;
  const pick = (a) => a[Math.floor(rng() * a.length)];
  switch (l.kind) {
    case 'discard': return { type: 'discard', cards: shuffle(view.hand, rng).slice(0, l.count) };
    case 'trump': return { type: 'trump', suit: pick(SUITS) };
    case 'pass': return { type: 'pass', cards: shuffle(view.hand, rng).slice(0, l.count) };
    case 'play': return { type: 'play', card: pick(l.cards) };
    default: return null;
  }
}

module.exports = { Bot, randomAction, randn };
