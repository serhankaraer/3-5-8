'use strict';
// Arketip sistemi: örnekleme aralıkları, toplam bandı, seviye etiketi, hata olasılığı.
const assert = require('assert');
const { ARCHETYPES, TRAITS, genProfile, levelOf, blunderP, genTraits, TRAIT_SCALE, effectiveTraits, skillAvg } = require('../packages/ai');

assert.strictEqual(ARCHETYPES.length, 16);
assert.strictEqual(TRAITS.length, 7);
const dist = {};
for (const a of ARCHETYPES) {
  const sumMin = TRAITS.reduce((x, k) => x + a.r[k][0], 0);
  const sumMax = TRAITS.reduce((x, k) => x + a.r[k][1], 0);
  const lo = Math.max(a.total[0], sumMin);
  const hi = Math.min(a.total[1], sumMax);
  assert(lo <= hi, `${a.name}: toplam bandı ulaşılamaz`);
  for (let i = 0; i < 400; i++) {
    const p = genProfile(Math.random, a.id);
    let sum = 0;
    for (const k of TRAITS) {
      const v = p.traits[k];
      assert(Number.isInteger(v) && v >= a.r[k][0] && v <= a.r[k][1], `${a.name}.${k}=${v} aralık dışı ${a.r[k]}`);
      sum += v;
    }
    assert(sum >= lo && sum <= hi, `${a.name}: toplam ${sum} bant dışı ${lo}-${hi}`);
    assert.strictEqual(p.level, levelOf(skillAvg(p.traits)), 'seviye beceri özelliklerinden hesaplanır');
  }
}
const N = 16000;
const cnt = {};
for (let i = 0; i < N; i++) { const p = genProfile(); cnt[p.name] = (cnt[p.name] || 0) + 1; dist[p.level] = (dist[p.level] || 0) + 1; }
assert.strictEqual(Object.keys(cnt).length, 16, 'her arketip çıkabilmeli');
for (const [n, c] of Object.entries(cnt)) assert(Math.abs(c / N - 1 / 16) < 0.015, `${n} dağılımı düzgün olmalı: ${c / N}`);
assert.strictEqual(levelOf(20.9), 'Çok Zayıf');
assert.strictEqual(levelOf(21), 'Zayıf');
assert.strictEqual(levelOf(60.9), 'Orta');
assert.strictEqual(levelOf(80.9), 'Güçlü');
assert.strictEqual(levelOf(81), 'Çok Güçlü');
assert(Math.abs(blunderP(95) - 0.0011) < 0.0001, 'C=95 -> %0.11');
assert(Math.abs(blunderP(20) - 0.288) < 0.001, 'C=20 -> %28.8');
assert.strictEqual(Object.keys(genTraits()).length, 7);
const pct = (k) => ((dist[k] || 0) / N * 100).toFixed(1);
// etki ölçeği: 0 < ölçek <= 1, etkin değer 1-100 içinde ve 50 etrafında daralır
for (const k of TRAITS) assert(TRAIT_SCALE[k] > 0 && TRAIT_SCALE[k] <= 1, `ölçek geçersiz: ${k}`);
const lo = effectiveTraits(Object.fromEntries(TRAITS.map((k) => [k, 1])));
const hi = effectiveTraits(Object.fromEntries(TRAITS.map((k) => [k, 100])));
for (const k of TRAITS) assert(lo[k] >= 1 && hi[k] <= 100 && lo[k] <= 50 && hi[k] >= 50, `etkin değer aralığı: ${k}`);
console.log(`Arketip testi OK: 16 arketip x 400 örnek aralık+bant içinde; seviye dağılımı: Çok Zayıf ${pct('Çok Zayıf')}%, Zayıf ${pct('Zayıf')}%, Orta ${pct('Orta')}%, Güçlü ${pct('Güçlü')}%, Çok Güçlü ${pct('Çok Güçlü')}%`);
