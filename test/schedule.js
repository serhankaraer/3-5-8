'use strict';
// Hedef çizelgesi: 1-4-7. ellerde herkes birer kez 8, 2-5-8. ellerde birer kez 5, 3-6-9. ellerde birer kez 3 hedefli olur;
// ilk atışı 8 hedefli oyuncu yapar.
const assert = require('assert');
const { Game } = require('../packages/engine');
const R = require('../packages/engine/rules');

for (let first = 0; first < 3; first++) {
  const g = new Game({ firstDealer: first });
  const dealers = [g.dealer];
  for (let h = 2; h <= 9; h++) { g.startHand(); dealers.push(g.dealer); }
  assert.strictEqual(g.handNo, 9);
  const roleSeat = (hand, target) => [0, 1, 2].find((s) => R.targetFor(s, dealers[hand - 1]) === target);
  for (const [hands, target] of [[[1, 4, 7], 8], [[2, 5, 8], 5], [[3, 6, 9], 3]]) {
    const seats = hands.map((h) => roleSeat(h, target)).sort();
    assert.deepStrictEqual(seats, [0, 1, 2], `el ${hands.join('-')}: ${target} herkese birer kez gelmeli (${seats})`);
  }
  // genel adalet: herkes her hedefi üç kez alır
  for (const target of [8, 5, 3]) {
    const cnt = [0, 0, 0];
    for (let h = 1; h <= 9; h++) cnt[roleSeat(h, target)]++;
    assert.deepStrictEqual(cnt, [3, 3, 3], `hedef ${target} dağılımı ${cnt}`);
  }
}

// ilk atış 8'lide
{
  const g = new Game({ firstDealer: 1 });
  g.phase = 'trump';
  g._beginPlay();
  assert.strictEqual(g.phase, 'play');
  assert.strictEqual(g.turn, g.dealer, 'ilk atışı 8 hedefli oyuncu yapmalı');
  assert.strictEqual(R.targetFor(g.turn, g.dealer), 8);
}
// 1. elde karo 7 kimdeyse o 8 hedefli; sırayla saat yönünde 5 ve 3
for (let i = 0; i < 200; i++) {
  const g = new Game();
  const holder = g.hands.findIndex((h) => h.includes('D7'));
  assert.ok(holder >= 0, 'karo 7 yerde kalmamalı');
  assert.strictEqual(g.dealer, holder);
  assert.strictEqual(g.targets[holder], 8);
  assert.strictEqual(g.targets[R.nextSeat(holder)], 5);
  assert.strictEqual(g.targets[R.nextSeat(R.nextSeat(holder))], 3);
  assert.strictEqual(g.turn, holder);
}
console.log('Hedef çizelgesi ve ilk atış testleri OK');
