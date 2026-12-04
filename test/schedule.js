'use strict';
// Hedef çizelgesi: 12 el, dağıtıcı (8'li) her elde saat yönünde bir ilerler (8 olan 3, 5 olan 8, 3 olan 5 olur).
// Af elleri (1-5-9) ve onların izleyen elleri üçer elde herkese birer kez 8, 5 ve 3 verir; ilk atışı 8'li yapar.
const assert = require('assert');
const { Game } = require('../packages/engine');
const R = require('../packages/engine/rules');

for (let first = 0; first < 3; first++) {
  const g = new Game({ firstDealer: first });
  assert.strictEqual(g.totalHands, 12);
  const dealers = [g.dealer];
  for (let h = 2; h <= 12; h++) { g.startHand(); dealers.push(g.dealer); }
  assert.strictEqual(g.handNo, 12);
  const roleSeat = (hand, target) => [0, 1, 2].find((s) => R.targetFor(s, dealers[hand - 1]) === target);
  for (let phase = 1; phase <= 4; phase++) { // 1-5-9, 2-6-10, 3-7-11, 4-8-12
    const hands = [phase, phase + 4, phase + 8];
    for (const target of [8, 5, 3]) {
      const seats = hands.map((h) => roleSeat(h, target)).sort();
      assert.deepStrictEqual(seats, [0, 1, 2], `el ${hands.join('-')}: ${target} herkese birer kez gelmeli (${seats})`);
    }
  }
  // sonraki elde: 8 olan 3, 5 olan 8, 3 olan 5
  for (let h = 1; h < 12; h++) {
    assert.strictEqual(R.targetFor(roleSeat(h, 8), dealers[h]), 3);
    assert.strictEqual(R.targetFor(roleSeat(h, 5), dealers[h]), 8);
    assert.strictEqual(R.targetFor(roleSeat(h, 3), dealers[h]), 5);
  }
  for (const target of [8, 5, 3]) {
    const cnt = [0, 0, 0];
    for (let h = 1; h <= 12; h++) cnt[roleSeat(h, target)]++;
    assert.deepStrictEqual(cnt, [4, 4, 4], `hedef ${target} dağılımı ${cnt}`);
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
console.log('Hedef çizelgesi, karo 7 ve ilk atış testleri OK');
