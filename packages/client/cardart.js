// Kart yüzü / sırtı çizimleri (canvas). 3D sahne bunları doku olarak kullanır.
// Takım simgeleri yol (path) ile çizilir; saray kartı figürleri (vale/kız/papaz) özgün vektör çizimlerdir.

export const CARD_W = 240;
export const CARD_H = 340;

const INK = '#1a1a1a';
const RED = '#c62828';
const PAPER = '#fbfaf5';
const SKIN = '#f4d2ae';

const isRedSuit = (s) => s === 'H' || s === 'D';
const suitColor = (s) => (isRedSuit(s) ? RED : INK);

/** Takım simgesini (cx, cy) merkezli, s yüksekliğinde çizer (dolgu: mevcut fillStyle). */
export function drawSuit(ctx, suit, cx, cy, s, mode = 'fill') {
  ctx.beginPath();
  if (suit === 'H') {
    const w = s * 0.58;
    ctx.moveTo(cx, cy + s * 0.5);
    ctx.bezierCurveTo(cx - w * 1.15, cy + s * 0.02, cx - w * 0.95, cy - s * 0.52, cx, cy - s * 0.2);
    ctx.bezierCurveTo(cx + w * 0.95, cy - s * 0.52, cx + w * 1.15, cy + s * 0.02, cx, cy + s * 0.5);
  } else if (suit === 'D') {
    ctx.moveTo(cx, cy - s * 0.5);
    ctx.lineTo(cx + s * 0.34, cy);
    ctx.lineTo(cx, cy + s * 0.5);
    ctx.lineTo(cx - s * 0.34, cy);
  } else if (suit === 'S') {
    const w = s * 0.56;
    ctx.moveTo(cx, cy - s * 0.5);
    ctx.bezierCurveTo(cx - w * 1.2, cy - s * 0.08, cx - w * 1.0, cy + s * 0.5, cx - s * 0.02, cy + s * 0.2);
    ctx.lineTo(cx - s * 0.02, cy + s * 0.2);
    ctx.lineTo(cx - s * 0.16, cy + s * 0.5);
    ctx.lineTo(cx + s * 0.16, cy + s * 0.5);
    ctx.lineTo(cx + s * 0.02, cy + s * 0.2);
    ctx.bezierCurveTo(cx + w * 1.0, cy + s * 0.5, cx + w * 1.2, cy - s * 0.08, cx, cy - s * 0.5);
  } else { // C
    const r = s * 0.2;
    ctx.arc(cx, cy - s * 0.24, r, 0, Math.PI * 2);
    ctx.moveTo(cx - s * 0.2 + r, cy + s * 0.08);
    ctx.arc(cx - s * 0.2, cy + s * 0.08, r, 0, Math.PI * 2);
    ctx.moveTo(cx + s * 0.2 + r, cy + s * 0.08);
    ctx.arc(cx + s * 0.2, cy + s * 0.08, r, 0, Math.PI * 2);
    ctx.moveTo(cx - s * 0.04, cy);
    ctx.lineTo(cx - s * 0.15, cy + s * 0.5);
    ctx.lineTo(cx + s * 0.15, cy + s * 0.5);
    ctx.lineTo(cx + s * 0.04, cy);
    ctx.moveTo(cx + r * 0.7, cy);
    ctx.arc(cx, cy, r * 0.7, 0, Math.PI * 2);
  }
  ctx.closePath();
  if (mode === 'stroke') ctx.stroke(); else ctx.fill();
}

// Sayı kartlarındaki simge dizilimi: [x, y] ∈ [-1, 1]; y > 0 olanlar ters çevrilir.
const T = 1 / 3;
const PIPS = {
  '2': [[0, -1], [0, 1]],
  '3': [[0, -1], [0, 0], [0, 1]],
  '4': [[-1, -1], [1, -1], [-1, 1], [1, 1]],
  '5': [[-1, -1], [1, -1], [0, 0], [-1, 1], [1, 1]],
  '6': [[-1, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [1, 1]],
  '7': [[-1, -1], [1, -1], [0, -0.5], [-1, 0], [1, 0], [-1, 1], [1, 1]],
  '8': [[-1, -1], [1, -1], [0, -0.5], [-1, 0], [1, 0], [0, 0.5], [-1, 1], [1, 1]],
  '9': [[-1, -1], [1, -1], [-1, -T], [1, -T], [0, 0], [-1, T], [1, T], [-1, 1], [1, 1]],
  '10': [[-1, -1], [1, -1], [0, -2 * T], [-1, -T], [1, -T], [-1, T], [1, T], [0, 2 * T], [-1, 1], [1, 1]],
};
export const PIP_COUNT = Object.fromEntries(Object.entries(PIPS).map(([k, v]) => [k, v.length]));

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

// ---- saray kartları (vale / kız / papaz) ----
// Özgün vektör çizimler: üst yarı 100×116 birimlik tasarım alanında çizilir, alt yarı 180° döndürülmüş kopyadır.
// Düzen klasik iskambil gibidir: açık mavi kıvrımlı zemin, taçlı/şapkalı büst, elde tutulan nesne (vale: teber, kız: gül, papaz: kılıç).
const OUT = '#3b2a1c';
const GOLD_LIGHT = '#f6d674';
const GOLD_MID = '#e2a823';
const WHITE_FUR = '#f7f4ec';

function fillStroke(ctx, fill, lw = 0.8, stroke = OUT) {
  if (fill) { ctx.fillStyle = fill; ctx.fill(); }
  if (lw) { ctx.strokeStyle = stroke; ctx.lineWidth = lw; ctx.lineJoin = 'round'; ctx.lineCap = 'round'; ctx.stroke(); }
}
function ellipse(ctx, cx, cy, rx, ry, fill, lw = 0.8, rot = 0) {
  ctx.beginPath(); ctx.ellipse(cx, cy, rx, ry, rot, 0, Math.PI * 2); fillStroke(ctx, fill, lw);
}
function polygon(ctx, pts, fill, lw = 0.8) {
  ctx.beginPath();
  pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.closePath(); fillStroke(ctx, fill, lw);
}
function goldGrad(ctx, y0, y1) {
  const g = ctx.createLinearGradient(0, y0, 0, y1);
  g.addColorStop(0, GOLD_LIGHT); g.addColorStop(1, GOLD_MID);
  return g;
}

function palette(suit) {
  return isRedSuit(suit)
    ? { main: '#c8352c', dark: '#8f2019', alt: '#2d57a3', altDark: '#1d3a73', accent: '#e8a21e' }
    : { main: '#2d57a3', dark: '#1d3a73', alt: '#c8352c', altDark: '#8f2019', accent: '#e8a21e' };
}

/** Kıvrım (volüt) süsleri; zemin diğer kartlarla aynı (kağıt) kalır, süsler ince nötr gri. */
function drawSwirls(ctx, w, h) {
  ctx.strokeStyle = '#dcd8cb';
  ctx.lineWidth = 0.9;
  ctx.lineCap = 'round';
  const spiral = (cx, cy, r, dir, turn = 5.6) => {
    ctx.beginPath();
    for (let a = 0; a <= turn; a += 0.18) {
      const rr = r * (1 - a / (turn + 0.8));
      const x = cx + Math.cos(dir * a + 0.6) * rr, y = cy + Math.sin(dir * a + 0.6) * rr;
      if (a === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.stroke();
  };
  for (const [x, y, r, d] of [[10, 10, 9, 1], [90, 8, 8, -1], [7, 52, 8, -1], [93, 56, 9, 1], [9, 96, 9, 1], [91, 100, 8, -1], [26, 112, 7, -1], [74, 110, 7, 1], [28, 6, 5, -1], [72, 4, 5, 1]]) spiral(x, y, r, d);
  ctx.beginPath(); ctx.moveTo(0, 30); ctx.bezierCurveTo(10, 24, 12, 40, 4, 44); ctx.moveTo(100, 36); ctx.bezierCurveTo(88, 30, 90, 46, 98, 48); ctx.stroke();
}

function drawCrownShape(ctx, cx, top, w, h, { points = 3, cross = false } = {}) {
  const x0 = cx - w / 2, base = top + h;
  ctx.beginPath();
  ctx.moveTo(x0, base);
  ctx.lineTo(x0, top + h * 0.3);
  for (let i = 0; i < points; i++) {
    ctx.lineTo(x0 + (w * (i + 0.5)) / points, top);
    ctx.lineTo(x0 + (w * (i + 1)) / points, i === points - 1 ? top + h * 0.3 : top + h * 0.4);
  }
  ctx.lineTo(x0 + w, base);
  ctx.closePath();
  fillStroke(ctx, goldGrad(ctx, top, base), 0.9, '#7a5206');
  // alt bant + taşlar
  ctx.fillStyle = '#c98d12';
  ctx.fillRect(x0, base - h * 0.3, w, h * 0.3);
  ctx.strokeStyle = '#7a5206'; ctx.lineWidth = 0.6; ctx.strokeRect(x0, base - h * 0.3, w, h * 0.3);
  const gem = ['#d7263d', '#2b6fd6', '#ffffff', '#2b6fd6', '#d7263d'];
  const n = points + 1;
  for (let i = 0; i < n; i++) ellipse(ctx, x0 + (w * (i + 0.5)) / n, base - h * 0.15, 1.5, 1.5, gem[i % gem.length], 0.4, 0);
  for (let i = 0; i < points; i++) ellipse(ctx, x0 + (w * (i + 0.5)) / points, top, 1.5, 1.5, GOLD_LIGHT, 0.5);
  if (cross) {
    const mx = cx, my = top - 5;
    ctx.fillStyle = GOLD_MID; ctx.strokeStyle = '#7a5206'; ctx.lineWidth = 0.6;
    ctx.fillRect(mx - 0.9, my - 1, 1.8, 7); ctx.strokeRect(mx - 0.9, my - 1, 1.8, 7);
    ctx.fillRect(mx - 3, my + 1, 6, 1.8); ctx.strokeRect(mx - 3, my + 1, 6, 1.8);
  }
}

/** Yüz: ten, yanaklar, gözler, kaş, burun, ağız. opt: { lips, lashes, brow } */
function drawFace(ctx, cx, cy, opt = {}) {
  ellipse(ctx, cx, cy, 11, 13.5, SKIN, 0.9);
  ctx.fillStyle = 'rgba(214,96,84,0.30)';
  for (const dx of [-6.6, 6.6]) { ctx.beginPath(); ctx.ellipse(cx + dx, cy + 4.6, 2.9, 2.1, 0, 0, Math.PI * 2); ctx.fill(); }
  for (const dx of [-4.7, 4.7]) {
    ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.ellipse(cx + dx, cy - 1.4, 2.9, 1.8, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#2a4373'; ctx.beginPath(); ctx.arc(cx + dx, cy - 1.4, 1.3, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#111'; ctx.beginPath(); ctx.arc(cx + dx, cy - 1.4, 0.55, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = OUT; ctx.lineWidth = opt.lashes ? 1.1 : 0.7;
    ctx.beginPath(); ctx.ellipse(cx + dx, cy - 1.4, 2.9, 1.8, 0, Math.PI, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = opt.brow ?? '#4a3020'; ctx.lineWidth = 1.1;
    const s = Math.sign(dx);
    ctx.beginPath(); ctx.moveTo(cx + dx - 3.2, cy - 4.2 + (s > 0 ? 0 : 0.4)); ctx.quadraticCurveTo(cx + dx, cy - 6.4, cx + dx + 3.2, cy - 4.2 + (s > 0 ? 0.4 : 0)); ctx.stroke();
  }
  ctx.strokeStyle = '#9a6a48'; ctx.lineWidth = 0.8;
  ctx.beginPath(); ctx.moveTo(cx - 0.4, cy - 0.6); ctx.quadraticCurveTo(cx + 2.4, cy + 3.2, cx - 0.8, cy + 4.2); ctx.stroke();
  ctx.strokeStyle = opt.lips ?? '#a2453a'; ctx.lineWidth = opt.lips ? 1.9 : 1.1;
  ctx.beginPath(); ctx.moveTo(cx - 3.3, cy + 7.4); ctx.quadraticCurveTo(cx, cy + 9.4, cx + 3.3, cy + 7.4); ctx.stroke();
}

function neck(ctx) {
  ctx.beginPath(); ctx.moveTo(43.5, 44); ctx.lineTo(43, 63); ctx.lineTo(57, 63); ctx.lineTo(56.5, 44); ctx.closePath();
  fillStroke(ctx, SKIN, 0.8);
  ctx.fillStyle = 'rgba(160,100,60,0.25)'; ctx.fillRect(44, 50, 12, 5);
}

function torsoPath(ctx) {
  ctx.beginPath();
  ctx.moveTo(6, 116);
  ctx.bezierCurveTo(6, 86, 12, 68, 34, 62);
  ctx.lineTo(66, 62);
  ctx.bezierCurveTo(88, 68, 94, 86, 94, 116);
  ctx.closePath();
}

function drawJackFigure(ctx, suit) {
  const P = palette(suit);
  // teber (direk + balta)
  ctx.strokeStyle = '#6b4222'; ctx.lineWidth = 3.4; ctx.lineCap = 'butt';
  ctx.beginPath(); ctx.moveTo(86, 10); ctx.lineTo(86, 116); ctx.stroke();
  ctx.strokeStyle = '#a06a38'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(85.2, 12); ctx.lineTo(85.2, 116); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(84, 14); ctx.bezierCurveTo(100, 8, 102, 30, 99, 38); ctx.bezierCurveTo(94, 33, 90, 31, 86, 31); ctx.closePath();
  fillStroke(ctx, '#d3d9e1', 0.9, '#4d5560');
  polygon(ctx, [[83.8, 14], [86, 1.5], [88.2, 14]], '#d3d9e1', 0.9);
  // gövde: iki renkli (yarı kırmızı/yarı mavi) cüppe
  torsoPath(ctx); ctx.fillStyle = P.main; ctx.fill();
  ctx.save(); torsoPath(ctx); ctx.clip();
  ctx.fillStyle = P.alt; ctx.fillRect(50, 60, 60, 60);
  // altın baklava şeridi
  for (let y = 78; y < 116; y += 10) for (const [x0, col] of [[26, P.accent], [74, P.accent]]) polygon(ctx, [[x0, y], [x0 + 5, y + 5], [x0, y + 10], [x0 - 5, y + 5]], col, 0.5);
  ctx.fillStyle = 'rgba(0,0,0,0.18)'; ctx.fillRect(49, 60, 2, 60);
  ctx.restore();
  torsoPath(ctx); ctx.strokeStyle = OUT; ctx.lineWidth = 1; ctx.stroke();
  // kemer
  ctx.fillStyle = '#7a4a22'; ctx.fillRect(8, 99, 84, 6); ctx.strokeStyle = OUT; ctx.lineWidth = 0.7; ctx.strokeRect(8, 99, 84, 6);
  ctx.fillStyle = goldGrad(ctx, 98, 106); ctx.fillRect(44, 97.5, 12, 9); ctx.strokeRect(44, 97.5, 12, 9);
  // omuzlar: kabarık kollar
  ellipse(ctx, 17, 77, 12, 15, P.alt, 1, -0.25);
  ctx.strokeStyle = P.altDark; ctx.lineWidth = 1.2;
  for (const dx of [-4, 0, 4]) { ctx.beginPath(); ctx.moveTo(17 + dx - 3, 66); ctx.quadraticCurveTo(17 + dx + 2, 77, 17 + dx - 3, 90); ctx.stroke(); }
  ellipse(ctx, 80, 74, 11, 13, P.main, 1, 0.25);
  ctx.strokeStyle = P.dark;
  for (const dx of [-4, 0, 4]) { ctx.beginPath(); ctx.moveTo(80 + dx - 2, 63); ctx.quadraticCurveTo(80 + dx + 3, 74, 80 + dx - 2, 86); ctx.stroke(); }
  // elin direği tutması
  ellipse(ctx, 86, 91, 5, 4.4, SKIN, 0.9);
  ctx.strokeStyle = OUT; ctx.lineWidth = 0.6;
  for (const dy of [-1.6, 0, 1.6]) { ctx.beginPath(); ctx.moveTo(82, 91 + dy); ctx.lineTo(88.6, 91 + dy); ctx.stroke(); }
  // yaka
  neck(ctx);
  ctx.beginPath(); ctx.moveTo(33, 63); for (let i = 0; i <= 8; i++) ctx.quadraticCurveTo(33 + i * 4.25 + 2.1, 69, 33 + (i + 1) * 4.25, 63);
  ctx.lineTo(67, 62); ctx.lineTo(33, 62); ctx.closePath(); fillStroke(ctx, WHITE_FUR, 0.8);
  // arka saç, yüz, ön saç
  ctx.beginPath(); ctx.moveTo(36, 22); ctx.bezierCurveTo(30, 40, 33, 52, 38, 54); ctx.lineTo(62, 54); ctx.bezierCurveTo(67, 52, 70, 40, 64, 22); ctx.closePath();
  fillStroke(ctx, '#7a4a22', 0.9);
  drawFace(ctx, 50, 35);
  ctx.beginPath(); ctx.moveTo(38, 30); ctx.bezierCurveTo(42, 20, 58, 20, 62, 30); ctx.bezierCurveTo(56, 25, 44, 25, 38, 30); ctx.closePath(); fillStroke(ctx, '#7a4a22', 0.6);
  // bere + tüy
  ctx.beginPath(); ctx.moveTo(30, 25); ctx.bezierCurveTo(30, 6, 70, 2, 72, 22); ctx.bezierCurveTo(66, 26, 36, 28, 30, 25); ctx.closePath();
  fillStroke(ctx, P.main, 1);
  ctx.fillStyle = goldGrad(ctx, 22, 28); ctx.beginPath(); ctx.moveTo(30.5, 24); ctx.bezierCurveTo(40, 29, 62, 28, 71.5, 22); ctx.lineTo(71, 26); ctx.bezierCurveTo(62, 31, 40, 32, 30.5, 28); ctx.closePath(); fillStroke(ctx, goldGrad(ctx, 22, 30), 0.7);
  ctx.beginPath(); ctx.moveTo(62, 10); ctx.bezierCurveTo(78, -4, 96, 8, 90, 28); ctx.bezierCurveTo(88, 16, 78, 8, 66, 14); ctx.closePath(); fillStroke(ctx, WHITE_FUR, 0.8);
  ctx.strokeStyle = '#b9b2a2'; ctx.lineWidth = 0.6; ctx.beginPath(); ctx.moveTo(64, 12); ctx.bezierCurveTo(78, 2, 88, 10, 90, 24); ctx.stroke();
  ellipse(ctx, 62, 14, 2.2, 2.2, P.alt, 0.6);
}

function drawKingFigure(ctx, suit) {
  const P = palette(suit);
  // kılıç
  polygon(ctx, [[84.8, 6], [89.2, 6], [89.2, 80], [84.8, 80]], '#d9dee6', 0.9);
  ctx.strokeStyle = '#8b94a1'; ctx.lineWidth = 0.7; ctx.beginPath(); ctx.moveTo(87, 7); ctx.lineTo(87, 79); ctx.stroke();
  polygon(ctx, [[84.8, 6], [87, 1], [89.2, 6]], '#d9dee6', 0.9);
  // cüppe
  torsoPath(ctx); ctx.fillStyle = P.main; ctx.fill();
  ctx.save(); torsoPath(ctx); ctx.clip();
  ctx.fillStyle = P.dark; ctx.fillRect(0, 60, 24, 60); ctx.fillRect(76, 60, 24, 60);
  ctx.fillStyle = goldGrad(ctx, 64, 116); ctx.fillRect(46, 62, 8, 60);
  for (let y = 74; y < 116; y += 11) polygon(ctx, [[50, y], [54, y + 5], [50, y + 10], [46, y + 5]], P.alt, 0.5);
  for (let y = 70; y < 116; y += 12) for (const x of [30, 70]) { ellipse(ctx, x, y + 4, 3, 3, GOLD_MID, 0.5); }
  ctx.restore();
  torsoPath(ctx); ctx.strokeStyle = OUT; ctx.lineWidth = 1; ctx.stroke();
  // kürk yaka
  ctx.beginPath(); ctx.moveTo(6, 90); ctx.bezierCurveTo(6, 72, 16, 64, 34, 60); ctx.lineTo(66, 60); ctx.bezierCurveTo(84, 64, 94, 72, 94, 90);
  ctx.lineTo(80, 84); ctx.bezierCurveTo(72, 74, 62, 72, 50, 80); ctx.bezierCurveTo(38, 72, 28, 74, 20, 84); ctx.closePath();
  fillStroke(ctx, WHITE_FUR, 1);
  ctx.fillStyle = '#2a2a2e';
  for (const [x, y] of [[14, 80], [24, 70], [34, 66], [66, 66], [76, 70], [86, 80], [42, 74], [58, 74]]) { ctx.beginPath(); ctx.ellipse(x, y, 1.1, 2.2, 0.3, 0, Math.PI * 2); ctx.fill(); }
  // omuz/kol
  ellipse(ctx, 80, 88, 7, 9, P.dark, 0.9);
  ctx.fillStyle = goldGrad(ctx, 78, 84); ctx.fillRect(78, 79, 18, 4.5); ctx.strokeStyle = '#7a5206'; ctx.lineWidth = 0.8; ctx.strokeRect(78, 79, 18, 4.5);
  ctx.fillStyle = '#6b4222'; ctx.fillRect(85.2, 83.5, 3.6, 13); ctx.strokeRect(85.2, 83.5, 3.6, 13);
  ellipse(ctx, 87, 99, 3.2, 3.2, GOLD_MID, 0.8);
  ellipse(ctx, 87, 91, 5, 4.4, SKIN, 0.9);
  ctx.strokeStyle = OUT; ctx.lineWidth = 0.6; for (const dy of [-1.6, 0, 1.6]) { ctx.beginPath(); ctx.moveTo(82.4, 91 + dy); ctx.lineTo(89.4, 91 + dy); ctx.stroke(); }
  neck(ctx);
  // saç + sakal
  ctx.beginPath(); ctx.moveTo(34, 26); ctx.bezierCurveTo(26, 44, 30, 60, 38, 62); ctx.lineTo(62, 62); ctx.bezierCurveTo(70, 60, 74, 44, 66, 26); ctx.closePath(); fillStroke(ctx, '#8d8f94', 0.9);
  drawFace(ctx, 50, 35, { brow: '#6b6b6b' });
  ctx.beginPath(); ctx.moveTo(39.5, 38); ctx.bezierCurveTo(38, 56, 46, 64, 50, 64); ctx.bezierCurveTo(54, 64, 62, 56, 60.5, 38);
  ctx.bezierCurveTo(58, 44, 54, 43, 50, 44); ctx.bezierCurveTo(46, 43, 42, 44, 39.5, 38); ctx.closePath(); fillStroke(ctx, '#a4a6ab', 0.9);
  ctx.beginPath(); ctx.moveTo(43, 40.6); ctx.bezierCurveTo(46, 38.6, 49, 40.6, 50, 41.4); ctx.bezierCurveTo(51, 40.6, 54, 38.6, 57, 40.6); ctx.bezierCurveTo(54, 44.4, 51, 43.4, 50, 43.4); ctx.bezierCurveTo(49, 43.4, 46, 44.4, 43, 40.6); ctx.closePath(); fillStroke(ctx, '#b9bbc0', 0.7);
  ctx.strokeStyle = '#8a7a6a'; ctx.lineWidth = 0.9; ctx.beginPath(); ctx.moveTo(46.5, 47); ctx.quadraticCurveTo(50, 49.4, 53.5, 47); ctx.stroke();
  // taç
  ctx.beginPath(); ctx.moveTo(36, 24); ctx.bezierCurveTo(38, 14, 62, 14, 64, 24); ctx.closePath(); fillStroke(ctx, P.main, 0.8);
  drawCrownShape(ctx, 50, 8, 28, 17, { points: 5, cross: true });
}

function drawQueenFigure(ctx, suit) {
  const P = palette(suit);
  // arka saç: omuzlardan aşağı dalgalı
  ctx.beginPath(); ctx.moveTo(33, 24); ctx.bezierCurveTo(18, 40, 26, 62, 14, 82); ctx.bezierCurveTo(24, 92, 36, 86, 38, 74);
  ctx.lineTo(62, 74); ctx.bezierCurveTo(64, 86, 76, 92, 86, 82); ctx.bezierCurveTo(74, 62, 82, 40, 67, 24); ctx.closePath(); fillStroke(ctx, '#b87420', 0.9);
  ctx.strokeStyle = '#8a5412'; ctx.lineWidth = 0.7;
  for (const [a, b, c, d] of [[26, 44, 22, 62], [30, 50, 26, 70], [74, 44, 78, 62], [70, 50, 74, 70]]) { ctx.beginPath(); ctx.moveTo(a, b); ctx.quadraticCurveTo((a + c) / 2 - 3, (b + d) / 2, c, d); ctx.stroke(); }
  // elbise
  torsoPath(ctx); ctx.fillStyle = P.main; ctx.fill();
  ctx.save(); torsoPath(ctx); ctx.clip();
  ctx.fillStyle = P.dark; ctx.fillRect(0, 60, 20, 60); ctx.fillRect(80, 60, 20, 60);
  ctx.fillStyle = goldGrad(ctx, 90, 116); ctx.fillRect(0, 100, 100, 5);
  for (let y = 76; y < 100; y += 12) for (let x = 24; x <= 76; x += 13) { if (Math.abs(x - 50) < 11) continue; polygon(ctx, [[x, y], [x + 3.5, y + 4], [x, y + 8], [x - 3.5, y + 4]], P.accent, 0.4); }
  ctx.restore();
  torsoPath(ctx); ctx.strokeStyle = OUT; ctx.lineWidth = 1; ctx.stroke();
  // dekolte (V) + yaka
  ctx.beginPath(); ctx.moveTo(34, 62); ctx.lineTo(66, 62); ctx.lineTo(50, 90); ctx.closePath(); fillStroke(ctx, SKIN, 0.9);
  ctx.beginPath(); ctx.moveTo(31, 63); ctx.lineTo(36, 61); ctx.lineTo(50, 94); ctx.lineTo(64, 61); ctx.lineTo(69, 63); ctx.lineTo(50, 98); ctx.closePath(); fillStroke(ctx, goldGrad(ctx, 62, 98), 0.8, '#7a5206');
  // kolyei
  ctx.strokeStyle = GOLD_MID; ctx.lineWidth = 1.4; ctx.beginPath(); ctx.moveTo(40, 64); ctx.quadraticCurveTo(50, 78, 60, 64); ctx.stroke();
  ctx.fillStyle = '#d7263d'; ctx.beginPath(); ctx.arc(50, 74.4, 2.1, 0, Math.PI * 2); ctx.fill(); ctx.strokeStyle = '#7a5206'; ctx.lineWidth = 0.6; ctx.stroke();
  // kabarık kollar
  ellipse(ctx, 15, 78, 11, 14, P.alt, 1, -0.2);
  ctx.strokeStyle = P.altDark; ctx.lineWidth = 1.2; for (const dx of [-3, 2]) { ctx.beginPath(); ctx.moveTo(15 + dx - 3, 67); ctx.quadraticCurveTo(15 + dx + 2, 78, 15 + dx - 3, 90); ctx.stroke(); }
  ellipse(ctx, 85, 78, 11, 14, P.alt, 1, 0.2);
  ctx.strokeStyle = P.altDark; for (const dx of [-2, 3]) { ctx.beginPath(); ctx.moveTo(85 + dx - 3, 67); ctx.quadraticCurveTo(85 + dx + 2, 78, 85 + dx - 3, 90); ctx.stroke(); }
  // gül: sap, yapraklar, çiçek, el
  ctx.strokeStyle = '#2f7a3a'; ctx.lineWidth = 2; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(88, 96); ctx.bezierCurveTo(86, 80, 88, 66, 86, 54); ctx.stroke();
  for (const [x, y, r] of [[82, 72, -0.6], [91, 64, 0.6]]) { ctx.save(); ctx.translate(x, y); ctx.rotate(r); ctx.beginPath(); ctx.ellipse(0, 0, 5.5, 2.4, 0, 0, Math.PI * 2); fillStroke(ctx, '#3c9a4a', 0.6); ctx.restore(); }
  ellipse(ctx, 86, 50, 7, 6.4, '#d7263d', 0.9);
  ctx.strokeStyle = '#8f1020'; ctx.lineWidth = 0.9; ctx.beginPath(); ctx.arc(86, 50, 3.6, 0.3, 5.2); ctx.stroke(); ctx.beginPath(); ctx.arc(86.6, 50.6, 1.5, 0.4, 5.6); ctx.stroke();
  ellipse(ctx, 88, 96, 5, 4.4, SKIN, 0.9);
  ctx.strokeStyle = OUT; ctx.lineWidth = 0.6; for (const dy of [-1.6, 0, 1.6]) { ctx.beginPath(); ctx.moveTo(83.4, 96 + dy); ctx.lineTo(90.4, 96 + dy); ctx.stroke(); }
  neck(ctx);
  // küpeler, yüz, ön saç
  for (const dx of [-11.6, 11.6]) ellipse(ctx, 50 + dx, 42, 1.5, 2.2, '#f6d674', 0.6);
  drawFace(ctx, 50, 35, { lips: '#c2283e', lashes: true, brow: '#6b3d12' });
  ctx.beginPath(); ctx.moveTo(38.5, 33); ctx.bezierCurveTo(40, 18, 60, 18, 61.5, 33); ctx.bezierCurveTo(58, 24, 52, 24, 49, 25); ctx.bezierCurveTo(46, 25, 41, 25, 38.5, 33); ctx.closePath(); fillStroke(ctx, '#b87420', 0.7);
  ctx.beginPath(); ctx.moveTo(34, 30); ctx.bezierCurveTo(34, 12, 66, 12, 66, 30); ctx.bezierCurveTo(62, 20, 38, 20, 34, 30); ctx.closePath(); fillStroke(ctx, '#b87420', 0.7);
  // taç
  drawCrownShape(ctx, 50, 5, 24, 15, { points: 3 });
  for (const dx of [-8, 0, 8]) ellipse(ctx, 50 + dx, 6, 1.4, 1.4, '#ffffff', 0.4);
}

function drawCourt(ctx, rank, suit, w, h) {
  const px = w * 0.215, py = h * 0.04, pw = w * 0.57, ph = h * 0.92;
  const k = Math.min(pw / 100, ph / 2 / 116);
  const ox = px + (pw - 100 * k) / 2;
  ctx.save();
  ctx.beginPath(); ctx.rect(px, py, pw, ph); ctx.clip();
  for (const flip of [false, true]) {
    ctx.save();
    if (flip) { ctx.translate(w / 2, h / 2); ctx.rotate(Math.PI); ctx.translate(-w / 2, -h / 2); }
    ctx.beginPath(); ctx.rect(px, py, pw, ph / 2); ctx.clip();
    ctx.translate(ox, py);
    ctx.scale(k, k);
    drawSwirls(ctx, 100, 116);
    if (rank === 'K') drawKingFigure(ctx, suit); else if (rank === 'Q') drawQueenFigure(ctx, suit); else drawJackFigure(ctx, suit);
    ctx.fillStyle = suitColor(suit);
    drawSuit(ctx, suit, 12, 16, 12);
    ctx.restore();
  }
  ctx.restore();
  // orta çizgi + çerçeve
  ctx.strokeStyle = 'rgba(40,30,20,0.55)'; ctx.lineWidth = 1;
  ctx.beginPath(); ctx.moveTo(px, h / 2); ctx.lineTo(px + pw, h / 2); ctx.stroke();
  ctx.strokeStyle = INK; ctx.lineWidth = 1.6; ctx.strokeRect(px, py, pw, ph);
}

function drawIndex(ctx, rank, suit, w, h) {
  const col = suitColor(suit);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const big = rank === '10' ? 48 : 58;
  ctx.font = `700 ${big}px Georgia, "Times New Roman", "DejaVu Serif", serif`;
  for (const flip of [false, true]) {
    ctx.save();
    if (flip) { ctx.translate(w / 2, h / 2); ctx.rotate(Math.PI); ctx.translate(-w / 2, -h / 2); }
    ctx.fillStyle = col;
    ctx.fillText(rank, 29, 36, 46);
    drawSuit(ctx, suit, 29, 84, 36);
    ctx.restore();
  }
}

/** Kart yüzünü verilen canvas'a çizer. card: "7D", "10H", "KS". */
export function drawCardFace(canvas, card) {
  const ctx = canvas.getContext('2d');
  const w = canvas.width, h = canvas.height;
  const sx = w / CARD_W, sy = h / CARD_H;
  ctx.setTransform(sx, 0, 0, sy, 0, 0);
  const rank = card.slice(0, -1), suit = card.slice(-1);
  const W = CARD_W, H = CARD_H;
  const g = ctx.createLinearGradient(0, 0, W * 0.4, H);
  g.addColorStop(0, '#ffffff'); g.addColorStop(1, '#f1f0ea');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
  ctx.strokeStyle = 'rgba(0,0,0,0.12)';
  ctx.lineWidth = 2;
  roundRect(ctx, 2, 2, W - 4, H - 4, 14);
  ctx.stroke();

  if (rank === 'K' || rank === 'Q' || rank === 'J') {
    drawCourt(ctx, rank, suit, W, H);
  } else if (rank === 'A') {
    ctx.fillStyle = suitColor(suit);
    drawSuit(ctx, suit, W / 2, H / 2, suit === 'S' ? 150 : 104);
    if (suit === 'S') {
      ctx.strokeStyle = PAPER; ctx.lineWidth = 2.4; ctx.lineJoin = 'round';
      drawSuit(ctx, suit, W / 2, H / 2 - 4, 104, 'stroke');
      drawSuit(ctx, suit, W / 2, H / 2 - 6, 60, 'stroke');
    }
  } else {
    const layout = PIPS[rank] ?? [];
    const x0 = W * 0.5, xr = W * 0.17;
    const y0 = H * 0.5, yr = H * 0.31;
    const ps = rank === '10' || rank === '9' ? 42 : 48;
    ctx.fillStyle = suitColor(suit);
    for (const [px, py] of layout) {
      const x = x0 + px * xr, y = y0 + py * yr;
      if (py > 0) {
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(Math.PI);
        drawSuit(ctx, suit, 0, 0, ps);
        ctx.restore();
      } else {
        drawSuit(ctx, suit, x, y, ps);
      }
    }
  }
  drawIndex(ctx, rank, suit, W, H);
}

/** Kart sırtı: mavi kafes, beyaz çerçeve, ortada madalyon. */
export function drawCardBack(canvas) {
  const ctx = canvas.getContext('2d');
  const w = canvas.width, h = canvas.height;
  ctx.setTransform(w / CARD_W, 0, 0, h / CARD_H, 0, 0);
  const W = CARD_W, H = CARD_H;
  ctx.fillStyle = '#eef1f5';
  ctx.fillRect(0, 0, W, H);
  const m = 14;
  ctx.fillStyle = '#1d4f7c';
  ctx.fillRect(m, m, W - 2 * m, H - 2 * m);
  ctx.save();
  ctx.beginPath();
  ctx.rect(m, m, W - 2 * m, H - 2 * m);
  ctx.clip();
  ctx.strokeStyle = '#3b79ad';
  ctx.lineWidth = 3;
  for (let d = -H; d < W + H; d += 22) {
    ctx.beginPath(); ctx.moveTo(d, 0); ctx.lineTo(d + H, H); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(d, H); ctx.lineTo(d + H, 0); ctx.stroke();
  }
  ctx.restore();
  ctx.strokeStyle = '#eef1f5';
  ctx.lineWidth = 3;
  ctx.strokeRect(m + 8, m + 8, W - 2 * (m + 8), H - 2 * (m + 8));
  // madalyon
  ctx.fillStyle = '#eef1f5';
  ctx.beginPath(); ctx.ellipse(W / 2, H / 2, 40, 54, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#1d4f7c';
  ctx.beginPath(); ctx.ellipse(W / 2, H / 2, 33, 47, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#eef1f5';
  drawSuit(ctx, 'H', W / 2, H / 2, 40);
}

/** Yumuşak köşeli gölge dokusu (siyah, kenarları saydam). */
export function drawShadow(canvas) {
  const ctx = canvas.getContext('2d');
  const w = canvas.width, h = canvas.height;
  ctx.clearRect(0, 0, w, h);
  ctx.filter = `blur(${Math.round(w * 0.06)}px)`;
  ctx.fillStyle = '#000';
  roundRect(ctx, w * 0.14, h * 0.14, w * 0.72, h * 0.72, w * 0.08);
  ctx.fill();
  ctx.filter = 'none';
}

/** Koltuk plakası: yuvarlatılmış koyu zemin, isteğe bağlı kenarlık ve parlama (w×h: plaka, pad: parlama payı). */
export function drawPlate(canvas, { w, h, pad, radius = 12, fill, border = null, borderWidth = 2, glow = null, scale = 1 }) {
  canvas.width = Math.ceil((w + pad * 2) * scale);
  canvas.height = Math.ceil((h + pad * 2) * scale);
  const ctx = canvas.getContext('2d');
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
  ctx.clearRect(0, 0, w + pad * 2, h + pad * 2);
  if (glow) {
    ctx.save();
    ctx.shadowColor = glow;
    ctx.shadowBlur = pad * 0.9;
    ctx.fillStyle = glow;
    roundRect(ctx, pad, pad, w, h, radius);
    ctx.fill();
    ctx.restore();
    ctx.globalCompositeOperation = 'destination-out'; // iç kısmı temizle: parlama yalnız dışarıda
    roundRect(ctx, pad, pad, w, h, radius);
    ctx.fill();
    ctx.globalCompositeOperation = 'source-over';
  }
  ctx.fillStyle = fill;
  roundRect(ctx, pad, pad, w, h, radius);
  ctx.fill();
  if (border) {
    ctx.strokeStyle = border;
    ctx.lineWidth = borderWidth;
    roundRect(ctx, pad + borderWidth / 2, pad + borderWidth / 2, w - borderWidth, h - borderWidth, Math.max(0, radius - borderWidth / 2));
    ctx.stroke();
  }
}

/** Çuha dokusu: ince gürültü + lif çizgileri (döşenebilir). */
export function drawFelt(canvas, seed = 1) {
  const ctx = canvas.getContext('2d');
  const w = canvas.width, h = canvas.height;
  let s = seed >>> 0;
  const rnd = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, w, h);
  const img = ctx.getImageData(0, 0, w, h);
  for (let i = 0; i < img.data.length; i += 4) {
    const v = 238 + Math.floor(rnd() * 17); // 238..255
    img.data[i] = v; img.data[i + 1] = v; img.data[i + 2] = v; img.data[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  ctx.globalAlpha = 0.06;
  ctx.strokeStyle = '#000';
  for (let i = 0; i < 220; i++) {
    const x = rnd() * w, y = rnd() * h, a = rnd() * Math.PI, l = 3 + rnd() * 7;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
}

/** Yuvarlatılmış dikdörtgen alfa haritası (beyaz = görünür). */
export function drawRoundedMask(canvas, radius) {
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = '#fff';
  roundRect(ctx, 0, 0, canvas.width, canvas.height, radius);
  ctx.fill();
}
