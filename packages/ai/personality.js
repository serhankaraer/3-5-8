'use strict';
const { ARCHETYPES } = require('./archetypes');

// 7 özellik (hepsi 1-100). Kaynak: Bot Karakter Özellikleri ve Arketip Sistemi dokümanı.
const TRAITS = ['memory', 'trump', 'foresight', 'score', 'aggression', 'risk', 'consistency'];
const TRAIT_LABELS = {
  memory: 'Hafıza ve kart sayma',
  trump: 'Koz ve ıskarta mühendisliği',
  foresight: 'İleri hesap ve oyun okuma',
  score: 'Hedef ve skor farkındalığı',
  aggression: 'Saldırganlık ve baskı',
  risk: 'Risk yönetimi ve ceza kaçınma',
  consistency: 'Karar tutarlılığı',
};

// Özelliğin oyun gücüne etkisi sınırlıdır: botun karar verirken kullandığı etkin değer 50 + ölçek × (değer − 50).
// Ölçekler, her özelliğin 0 ile 100 arasındaki farkının oyun sonu toplam puanda en fazla EFFECT_CAP_PTS puan
// fark yaratması için test/impact.js ile ayarlanmıştır (lobide görünen değer değişmez).
const EFFECT_CAP_PTS = 4;
const TRAIT_SCALE = { memory: 0.8, trump: 1, foresight: 1, score: 1, aggression: 1, risk: 1, consistency: 0.6 };
function effectiveTraits(traits) {
  const e = {};
  for (const k of TRAITS) e[k] = 50 + TRAIT_SCALE[k] * (traits[k] - 50);
  return e;
}

// Oyun gücünü belirleyen 4 beceri özelliği; saldırganlık, risk, skor farkındalığı ve bozgunculuk üslup (davranış) özelliğidir
// ve puana yansımaz. Lobideki seviye etiketi yalnızca beceri ortalamasından hesaplanır.
const SKILL_TRAITS = ['memory', 'trump', 'foresight', 'consistency'];
function skillAvg(traits) {
  return Math.round((SKILL_TRAITS.reduce((a, k) => a + traits[k], 0) / SKILL_TRAITS.length) * 10) / 10;
}

// Genel seviye (8 özelliğin ortalaması): doküman bölüm 1.
const LEVELS = ['Çok Zayıf', 'Zayıf', 'Orta', 'Güçlü', 'Çok Güçlü'];
function levelOf(v) {
  if (v < 21) return LEVELS[0];
  if (v < 41) return LEVELS[1];
  if (v < 61) return LEVELS[2];
  if (v < 81) return LEVELS[3];
  return LEVELS[4];
}

function randn(rng) {
  let u = 0;
  let v = 0;
  while (u === 0) u = rng();
  while (v === 0) v = rng();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

// Arketip aralığında, ortaya doğru toplanan (iki düzgün dağılımın ortalaması) tam sayı çekimi.
function drawIn(lo, hi, rng) {
  const x = (rng() + rng()) / 2;
  return Math.round(lo + x * (hi - lo));
}

// Toplamı arketipin hedef bandına çeker: bant dışındaysa, özelliklerin kalan marjı oranında
// (aralıklarının dışına çıkmadan) artırır veya azaltır. Erişilemeyen band uçları aralık toplamlarına kırpılır.
function fitTotal(vals, ranges, total, rng) {
  const sumMin = ranges.reduce((a, r) => a + r[0], 0);
  const sumMax = ranges.reduce((a, r) => a + r[1], 0);
  const lo = Math.max(total[0], sumMin);
  const hi = Math.min(total[1], sumMax);
  let sum = vals.reduce((a, v) => a + v, 0);
  let guard = 0;
  while ((sum < lo || sum > hi) && guard++ < 200) {
    const up = sum < lo;
    const room = vals.map((v, i) => (up ? ranges[i][1] - v : v - ranges[i][0]));
    const roomSum = room.reduce((a, x) => a + x, 0);
    if (roomSum <= 0) break;
    const need = up ? lo - sum : sum - hi;
    let moved = 0;
    for (let i = 0; i < vals.length; i++) {
      const d = Math.min(room[i], Math.max(1, Math.round((need * room[i]) / roomSum)));
      const step = Math.min(d, need - moved);
      if (step <= 0) continue;
      vals[i] += up ? step : -step;
      moved += step;
    }
    sum = vals.reduce((a, v) => a + v, 0);
  }
  return vals;
}

// Rastgele (düzgün) arketip seç ve özelliklerini üret.
function genProfile(rng = Math.random, archId) {
  const a = archId ? ARCHETYPES.find((x) => x.id === archId) : ARCHETYPES[Math.floor(rng() * ARCHETYPES.length)];
  const ranges = TRAITS.map((k) => a.r[k]);
  const vals = ranges.map((r) => drawIn(r[0], r[1], rng));
  fitTotal(vals, ranges, a.total, rng);
  const traits = {};
  TRAITS.forEach((k, i) => { traits[k] = Math.max(1, Math.min(100, vals[i])); });
  const avg = Math.round((vals.reduce((x, y) => x + y, 0) / vals.length) * 10) / 10;
  const skill = skillAvg(traits);
  return { arch: a.id, name: a.name, desc: a.desc, level: levelOf(skill), avg, skill, traits };
}

function genTraits(rng = Math.random) { return genProfile(rng).traits; }

// Düşünme gecikmesi: özellik değil; her hamlede 1-3 sn arası rastgele.
const MIN_DELAY_MS = 1000;
const MAX_DELAY_MS = 3000;
function thinkDelayMs(rng = Math.random) {
  return Math.round(MIN_DELAY_MS + rng() * (MAX_DELAY_MS - MIN_DELAY_MS));
}

// Karar tutarlılığı (C) -> alt-optimal hamle olasılığı (doküman bölüm 5).
function blunderP(C) {
  const q = (100 - C) / 100;
  return q * q * 0.45;
}

module.exports = {
  ARCHETYPES, TRAITS, SKILL_TRAITS, skillAvg, TRAIT_LABELS, LEVELS, levelOf, randn, drawIn, fitTotal,
  genProfile, genTraits, thinkDelayMs, blunderP, EFFECT_CAP_PTS, TRAIT_SCALE, effectiveTraits, MIN_DELAY_MS, MAX_DELAY_MS,
};
