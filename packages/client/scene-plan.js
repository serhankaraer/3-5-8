// 3D sahnenin saf (DOM'suz, three'siz) mantığı: hedef listelerinin farkından animasyon planı, yumuşatma, kare hızı denetimi.
// Node'da test edilir. Sahne (table3d.js) DOM'dan ölçtüğü "hedefleri" buraya verir.
//
// Hedef (target): {
//   key: string,            // face-up kartlarda kart kodu ("7D"); sırtlarda "back:<koltuk>:<sıra>"; yığında "stack:<koltuk>"
//   role: 'hand' | 'trick' | 'pen' | 'back' | 'stack',
//   seat: number | null,
//   idx: number,            // aynı bölgedeki sıra (üst üste binme sırası)
//   x, y: number,           // ekran merkezi (canvas px)
//   w, h: number,           // ekranda kaplanan tam kart boyutu
//   legal?: boolean, dim?: boolean, winner?: boolean, count?: number, card?: string
// }

export const MOVE_MS = 300;

export const easeOutCubic = (t) => 1 - (1 - t) ** 3;
export const easeInOutCubic = (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
export const clamp01 = (t) => (t < 0 ? 0 : t > 1 ? 1 : t);

/** Aynı kart kodu hem masada hem ceza satırında görünüyorsa (biten tur gösterilirken) masadakini tutar. */
export function dedupeTargets(list) {
  const rank = { trick: 0, hand: 1, pen: 2, back: 3, stack: 3 };
  const best = new Map();
  for (const t of list) {
    const cur = best.get(t.key);
    if (!cur || rank[t.role] < rank[cur.role]) best.set(t.key, t);
  }
  return best;
}

/**
 * Önceki ve yeni hedef haritalarının farkından işlem listesi üretir.
 *  enter: yeni; origin (ekran merkezi) verilmişse oradan uçar, yoksa yerinde belirir
 *  move : var olan; yeni hedefine kayar
 *  exit : kayboldu; to verilmişse oraya uçup küçülür, instant ise hemen silinir
 * ctx: { meSeat, winnerSeat, anchors: {koltuk: {x,y}}, snap }
 */
export function planEntities(prev, next, ctx = {}) {
  const { meSeat = null, winnerSeat = null, anchors = {}, snap = false } = ctx;
  const ops = [];

  const lastBack = new Map();
  for (const t of prev.values()) {
    if (t.role !== 'back') continue;
    const cur = lastBack.get(t.seat);
    if (!cur || t.idx > cur.idx) lastBack.set(t.seat, t);
  }

  for (const [key, t] of next) {
    if (prev.has(key)) { ops.push({ op: 'move', key }); continue; }
    if (snap) { ops.push({ op: 'enter', key, origin: null, instant: true }); continue; }
    let origin = null;
    if (t.role === 'trick' && t.seat !== meSeat && t.seat !== null) {
      const b = lastBack.get(t.seat);
      if (b) origin = { x: b.x, y: b.y };
      else if (anchors[t.seat]) origin = { x: anchors[t.seat].x, y: anchors[t.seat].y };
    }
    ops.push({ op: 'enter', key, origin, instant: false });
  }

  const stackOf = (seat) => {
    const s = next.get(`stack:${seat}`);
    if (s) return { x: s.x, y: s.y };
    return anchors[seat] ? { x: anchors[seat].x, y: anchors[seat].y } : null;
  };

  for (const [key, p] of prev) {
    if (next.has(key)) continue;
    if (snap || p.role === 'back') { ops.push({ op: 'exit', key, to: null, instant: true }); continue; }
    if (p.role === 'trick' && winnerSeat !== null) {
      ops.push({ op: 'exit', key, to: stackOf(winnerSeat), instant: false });
    } else {
      ops.push({ op: 'exit', key, to: null, instant: false });
    }
  }
  return ops;
}

/** Zaman çizgisi: from → to, süre ms, gecikme ms; now'a göre 0..1 ilerleme (yumuşatılmış) ve bitti bilgisi. */
export function tweenProgress(now, t0, dur, delay = 0, ease = easeOutCubic) {
  if (dur <= 0) return { raw: 1, k: 1, done: true };
  const raw = (now - t0 - delay) / dur;
  if (raw <= 0) return { raw: 0, k: 0, done: false };
  if (raw >= 1) return { raw: 1, k: 1, done: true };
  return { raw, k: ease(raw), done: false };
}

/** Uçuş yayı: 0..1 ilerlemede en yüksek orta noktada, yükseklik = mesafeye bağlı sınırlı değer. */
export function arcHeight(raw, distance, maxLift = 60) {
  const lift = Math.min(maxLift, 10 + distance * 0.08);
  return Math.sin(Math.PI * clamp01(raw)) * lift;
}

/**
 * Kare hızı denetimi: art arda yavaş kareler birikirse önce çözünürlüğü düşürür, yine yavaşsa 2B'ye döndürür.
 * Yalnız animasyon sırasında örnek alınır (boşta kare atlanması yavaşlık değildir).
 */
export function createGovernor({ slowMs = 55, window = 24, onLowerQuality, onGiveUp } = {}) {
  let slow = 0;
  let stage = 0;
  return {
    sample(dtMs) {
      if (dtMs > slowMs && dtMs < 1000) slow += 1; else slow = Math.max(0, slow - 2);
      if (slow >= window) {
        slow = 0;
        if (stage === 0) { stage = 1; onLowerQuality?.(); } else { stage = 2; onGiveUp?.(); }
      }
    },
    get stage() { return stage; },
  };
}

/** Kartın yatay mı olduğu (sol/sağ oyuncunun sırtları, yığın). */
export const isLandscape = (w, h) => w > h * 1.05;
