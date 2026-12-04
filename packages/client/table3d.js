// 3-5-8: Rıfkı'nın 3D masası (three.js) 3 oyunculu masaya uyarlandı.
// 3D masa (three.js). Yerleşimin kaynağı DOM'dur: masa/el/koltuk düzeni HTML ile hesaplanır, bu modül her çizimden sonra
// ilgili öğelerin ekran konumlarını okuyup kartları o konumlara, perspektifli bir kameradan, ışık ve gölgeyle çizer.
// Dokunma/tıklama yine HTML düğmelerindedir (3D katman pointer-events: none). Sahne kalıcıdır; ekran yeniden çizilince canvas yeniden eklenir.
import * as THREE from './vendor/three.module.min.js';
import { drawCardFace, drawCardBack, drawShadow, drawPlate, drawFelt, drawRoundedMask, CARD_W, CARD_H } from './cardart.js';
import { planEntities, dedupeTargets, tweenProgress, arcHeight, createGovernor, isLandscape, MOVE_MS, easeOutCubic } from './scene-plan.js';

const FOV = 18;               // derece (dikey): düşük = az perspektif eğrilmesi, DOM tıklama alanlarıyla uyum
const PITCH = 22 * Math.PI / 180; // kamera eğimi: düşeyden
const THICK = 2.2;            // kart kalınlığı (dünya birimi ≈ ekran pikseli)
const LAYER = 2.4;            // üst üste binen kartlar arasındaki dikey fark: kart kalınlığından büyük, böylece komşu kartlar iç içe girmez (derinlik hassasiyetinden bağımsız sıralama)
const RAISE_Z = Math.tan(PITCH); // yükseltilen kartın ekranda kaymaması için masa düzleminde kameraya doğru kaydırma (z += yükseklik × tan(eğim))
const FACE_SCALE = 1.5;       // kart yüzü doku çözünürlüğü (büyük, yelpazeli kartlarda keskin görünsün)
const FELT_TILE = 260;        // çuha dokusunun döşeme boyu
const FIELDS = ['x', 'y', 'z', 'sx', 'sy', 'th', 'yaw', 'pop', 'lay'];

const reduceMotion = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

/** 3-5-8 kart kimliği ("S14") → kart çizimi kodu ("AS"). */
const RANK_TXT = { 11: 'J', 12: 'Q', 13: 'K', 14: 'A' };
const toCode = (id) => (RANK_TXT[Number(id.slice(1))] || id.slice(1)) + id[0];

export function webglAvailable() {
  try {
    const c = document.createElement('canvas');
    return !!(c.getContext('webgl2') || c.getContext('webgl'));
  } catch { return false; }
}

/** Yuvarlatılmış birim kare (merkezde, 1×1). */
function roundedShape(r) {
  const s = new THREE.Shape();
  const a = -0.5, b = 0.5;
  s.moveTo(a + r, a);
  s.lineTo(b - r, a); s.quadraticCurveTo(b, a, b, a + r);
  s.lineTo(b, b - r); s.quadraticCurveTo(b, b, b - r, b);
  s.lineTo(a + r, b); s.quadraticCurveTo(a, b, a, b - r);
  s.lineTo(a, a + r); s.quadraticCurveTo(a, a, a + r, a);
  return s;
}

function canvasTexture(canvas, { repeat = false, srgb = true } = {}) {
  const t = new THREE.CanvasTexture(canvas);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) { t.wrapS = THREE.RepeatWrapping; t.wrapT = THREE.RepeatWrapping; }
  t.anisotropy = 4;
  return t;
}

export function createTable3D({ onFallback = () => {}, governor = true } = {}) {
  const canvas = document.createElement('canvas');
  canvas.className = 'scene3d';
  canvas.setAttribute('aria-hidden', 'true');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
  renderer.setClearColor(0x000000, 0);
  let dpr = Math.min(window.devicePixelRatio || 1, 2);
  renderer.setPixelRatio(dpr);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(FOV, 1, 50, 8000);
  scene.add(new THREE.AmbientLight(0xffffff, Math.PI * 0.38));
  const lamp = new THREE.PointLight(0xfff1d6, Math.PI * 0.62, 0, 0);
  lamp.position.set(0, 520, 40);
  scene.add(lamp);

  // ---- paylaşılan geometri / malzeme ----
  const shape = roundedShape(0.07);
  const bodyGeo = new THREE.ExtrudeGeometry(shape, { depth: 1, bevelEnabled: false, curveSegments: 5 });
  bodyGeo.translate(0, 0, -0.5);
  const faceGeo = new THREE.ShapeGeometry(shape, 5);
  {
    const pos = faceGeo.attributes.position, uv = faceGeo.attributes.uv;
    for (let i = 0; i < pos.count; i++) uv.setXY(i, pos.getX(i) + 0.5, pos.getY(i) + 0.5);
  }
  const shadowGeo = new THREE.PlaneGeometry(1, 1);
  shadowGeo.rotateX(-Math.PI / 2);
  const bodyMat = new THREE.MeshLambertMaterial({ color: 0xf1eee3 });
  const glowMat = new THREE.MeshBasicMaterial({ color: 0xf2c14e });
  glowMat.polygonOffset = true; glowMat.polygonOffsetFactor = -1; glowMat.polygonOffsetUnits = -1;

  const faceTex = new Map();
  const faceMats = new Map();
  let backTexture = null;
  let backMat = null;
  const shadowCanvas = document.createElement('canvas');
  shadowCanvas.width = 128; shadowCanvas.height = 128; drawShadow(shadowCanvas);
  const shadowTex = canvasTexture(shadowCanvas);

  function faceMaterial(card, dim) {
    const k = `${card}${dim ? ':d' : ''}`;
    let m = faceMats.get(k);
    if (m) return m;
    let tex = faceTex.get(card);
    if (!tex) {
      const c = document.createElement('canvas'); c.width = Math.round(CARD_W * FACE_SCALE); c.height = Math.round(CARD_H * FACE_SCALE); drawCardFace(c, toCode(card));
      tex = canvasTexture(c); faceTex.set(card, tex);
    }
    m = new THREE.MeshBasicMaterial({ map: tex, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    if (dim) m.color.setRGB(0.58, 0.58, 0.58);
    faceMats.set(k, m);
    return m;
  }
  function backMaterial() {
    if (backMat) return backMat;
    const c = document.createElement('canvas'); c.width = CARD_W; c.height = CARD_H; drawCardBack(c);
    backTexture = canvasTexture(c);
    backMat = new THREE.MeshBasicMaterial({ map: backTexture, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    return backMat;
  }

  // ---- kamera / ekran→masa dönüşümü ----
  const size = { w: 0, h: 0 };
  function setupCamera(w, h) {
    size.w = w; size.h = h;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    const d = (h / 2) / Math.tan((FOV / 2) * Math.PI / 180);
    camera.position.set(0, d * Math.cos(PITCH), d * Math.sin(PITCH));
    camera.lookAt(0, 0, 0);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld(true);
    lamp.position.set(0, d * 0.34, d * 0.02);
  }
  const _v = new THREE.Vector3(), _d = new THREE.Vector3();
  function toWorld(sx, sy, out = new THREE.Vector3()) {
    _v.set((sx / size.w) * 2 - 1, 1 - (sy / size.h) * 2, 0.5).unproject(camera);
    _d.copy(_v).sub(camera.position).normalize();
    const t = -camera.position.y / _d.y;
    return out.copy(camera.position).addScaledVector(_d, t);
  }

  /** Ekran dikdörtgenini masa düzlemine oturan ızgara ağına çevirir (perspektif doğru). */
  function gridGeometry(x, y, w, h, nx, ny, { worldUv = false } = {}) {
    const n = (nx + 1) * (ny + 1);
    const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), uv = new Float32Array(n * 2), uv1 = new Float32Array(n * 2);
    const tmp = new THREE.Vector3();
    let p = 0, q = 0;
    for (let j = 0; j <= ny; j++) {
      for (let i = 0; i <= nx; i++) {
        toWorld(x + (w * i) / nx, y + (h * j) / ny, tmp);
        pos[p] = tmp.x; pos[p + 1] = 0; pos[p + 2] = tmp.z;
        nor[p] = 0; nor[p + 1] = 1; nor[p + 2] = 0;
        const su = i / nx, sv = 1 - j / ny;
        uv1[q] = su; uv1[q + 1] = sv;
        uv[q] = worldUv ? tmp.x / FELT_TILE : su;
        uv[q + 1] = worldUv ? -tmp.z / FELT_TILE : sv;
        p += 3; q += 2;
      }
    }
    const idx = [];
    for (let j = 0; j < ny; j++) {
      for (let i = 0; i < nx; i++) {
        const a = j * (nx + 1) + i, b = a + 1, c = a + (nx + 1), d = c + 1;
        idx.push(a, c, b, b, c, d);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    g.setAttribute('uv1', new THREE.BufferAttribute(uv1, 2));
    g.setIndex(idx);
    return g;
  }

  // ---- çuha, plakalar, hale ----
  const feltCanvas = document.createElement('canvas');
  feltCanvas.width = 256; feltCanvas.height = 256; drawFelt(feltCanvas, 7);
  const feltTex = canvasTexture(feltCanvas, { repeat: true });
  const felt = { mesh: null, sig: '', mask: null };
  const FELT_COLOR = 0x20694b, FELT_EDGE = 0.68; // 2B zemini: #1a5b3d → #0f3a27 (kenarda ~%63)
  const plates = new Map(); // koltuk → { mesh, sig, tex }

  function disposeMesh(m) {
    if (!m) return;
    scene.remove(m);
    m.geometry?.dispose();
    const mat = m.material;
    if (mat) { if (mat.map !== feltTex) mat.map?.dispose?.(); mat.alphaMap?.dispose?.(); mat.dispose(); }
  }

  function updateFelt(board, cr) {
    const br = board.getBoundingClientRect();
    const cs = getComputedStyle(board);
    const bw = parseFloat(cs.borderTopWidth) || 0;
    const rad = Math.max(0, (parseFloat(cs.borderTopLeftRadius) || 0) - bw);
    const x = br.left - cr.left + bw, y = br.top - cr.top + bw, w = br.width - 2 * bw, h = br.height - 2 * bw;
    const sig = [x, y, w, h, rad, size.w, size.h, dpr].map((v) => Math.round(v * 10) / 10).join(',');
    if (sig === felt.sig) return;
    felt.sig = sig;
    disposeMesh(felt.mesh);
    const mask = document.createElement('canvas');
    mask.width = Math.max(2, Math.round(w * dpr)); mask.height = Math.max(2, Math.round(h * dpr));
    drawRoundedMask(mask, rad * dpr);
    const alpha = canvasTexture(mask, { srgb: false });
    alpha.channel = 1;
    // 2B'deki gibi koyu çuha (Rıfkı): merkezden kenara doğru kararan radyal geçiş (CSS radial-gradient ile aynı oran)
    const geo = gridGeometry(x, y, w, h, 32, 20, { worldUv: true });
    const uv1 = geo.getAttribute('uv1'), col = new Float32Array(uv1.count * 3);
    for (let i = 0; i < uv1.count; i++) {
      const du = (uv1.getX(i) - 0.5) * 2, dv = (uv1.getY(i) - 0.5) * 2;
      const d = Math.hypot(du, dv) / Math.SQRT2;
      const m = Math.pow(1 - (1 - FELT_EDGE) * Math.min(1, d / 0.7), 2.2); // sRGB oranı → doğrusal ışık
      col[i * 3] = col[i * 3 + 1] = col[i * 3 + 2] = m;
    }
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const mat = new THREE.MeshLambertMaterial({ color: FELT_COLOR, map: feltTex, alphaMap: alpha, transparent: true, depthWrite: false, vertexColors: true });
    felt.mesh = new THREE.Mesh(geo, mat);
    felt.mesh.renderOrder = -3;
    scene.add(felt.mesh);
  }

  const PLATE_PAD = 0;
  function plateStyle(panel) {
    if (panel.classList.contains('cert-win')) return 'rgba(95,208,138,0.30)';
    if (panel.classList.contains('cert-lose')) return 'rgba(232,93,93,0.36)';
    return null; // koyu zemin yok: yalnız kesin çıkma/batma renk tonu
  }
  function updatePlates(game, cr) {
    const seen = new Set();
    for (const panel of game.querySelectorAll('.seat-panel')) {
      const seat = Number(panel.dataset.seat);
      seen.add(seat);
      const r = panel.getBoundingClientRect();
      const x = r.left - cr.left, y = r.top - cr.top, w = r.width, h = r.height;
      const fill = plateStyle(panel);
      if (!fill) { const old = plates.get(seat); if (old) { disposeMesh(old.mesh); plates.delete(seat); } continue; }
      const sig = [x, y, w, h, fill, size.w, size.h, dpr].map((v) => (typeof v === 'number' ? Math.round(v * 10) / 10 : v)).join(',');
      let pl = plates.get(seat);
      if (pl && pl.sig === sig) continue;
      if (pl) disposeMesh(pl.mesh);
      const c = document.createElement('canvas');
      drawPlate(c, { w, h, pad: PLATE_PAD, radius: 12, fill, scale: dpr });
      const mat = new THREE.MeshBasicMaterial({ map: canvasTexture(c), transparent: true, depthWrite: false });
      const mesh = new THREE.Mesh(gridGeometry(x - PLATE_PAD, y - PLATE_PAD, w + PLATE_PAD * 2, h + PLATE_PAD * 2, 6, 6), mat);
      mesh.position.y = 0.05;
      mesh.renderOrder = -2;
      scene.add(mesh);
      plates.set(seat, { mesh, sig });
    }
    for (const [seat, pl] of plates) if (!seen.has(seat)) { disposeMesh(pl.mesh); plates.delete(seat); }
  }

  // ---- varlıklar (kartlar) ----
  const entities = new Map();
  let prevTargets = new Map();

  function newPose() { return { x: 0, y: 0, z: 0, sx: 1, sy: 1, th: THICK, yaw: 0, pop: 1, lay: 0 }; }

  /** Ekran hedefinden masa düzlemindeki duruşu hesaplar. */
  function poseFor(t) {
    if (t.rot) return rotatedPose(t);
    const c = toWorld(t.x, t.y);
    const a = toWorld(t.x - t.w / 2, t.y), b = toWorld(t.x + t.w / 2, t.y);
    const c1 = toWorld(t.x, t.y - t.h / 2), c2 = toWorld(t.x, t.y + t.h / 2);
    const ex = Math.abs(b.x - a.x), ez = Math.abs(c2.z - c1.z);
    const land = isLandscape(t.w, t.h);
    return {
      x: c.x, z: c.z + (t.idx ?? 0) * LAYER * RAISE_Z, y: (t.idx ?? 0) * LAYER,
      sx: land ? ez : ex, sy: land ? ex : ez,
      th: t.role === 'stack' ? Math.max(THICK, (t.count ?? 1) * 1.15) : THICK,
      yaw: land ? Math.PI / 2 : 0, pop: 1, lay: (t.idx ?? 0) * LAYER,
    };
  }

  /** Ekranda `rot` (CSS, saat yönü, radyan) kadar dönmüş kart: yerel eksenler masa düzlemine indirilir, duruş (yaw) yukarı ekseninden bulunur. */
  function rotatedPose(t) {
    const s = Math.sin(t.rot), co = Math.cos(t.rot), hw = t.w / 2, hh = t.h / 2;
    const c = toWorld(t.x, t.y);
    const left = toWorld(t.x - co * hw, t.y - s * hw), right = toWorld(t.x + co * hw, t.y + s * hw);
    const top = toWorld(t.x + s * hh, t.y - co * hh), bot = toWorld(t.x - s * hh, t.y + co * hh);
    return {
      x: c.x, z: c.z + (t.idx ?? 0) * LAYER * RAISE_Z, y: (t.idx ?? 0) * LAYER,
      sx: Math.hypot(right.x - left.x, right.z - left.z), sy: Math.hypot(top.x - bot.x, top.z - bot.z),
      th: THICK, yaw: Math.atan2(-(top.x - bot.x), -(top.z - bot.z)), pop: 1, lay: (t.idx ?? 0) * LAYER,
    };
  }

  function makeEntity(t) {
    const root = new THREE.Group();
    const flat = new THREE.Group();
    flat.rotation.x = -Math.PI / 2;
    root.add(flat);
    flat.add(new THREE.Mesh(bodyGeo, bodyMat));
    const isBack = t.role === 'back' || t.role === 'stack';
    const face = new THREE.Mesh(faceGeo, isBack ? backMaterial() : faceMaterial(t.card, !!t.dim));
    face.position.z = 0.5;
    flat.add(face);
    const glow = new THREE.Mesh(faceGeo, glowMat);
    glow.position.z = 0.46;
    glow.scale.set(1.1, 1.08, 1);
    glow.visible = false;
    flat.add(glow);
    const shadow = new THREE.Mesh(shadowGeo, new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false, opacity: 0.4 }));
    shadow.renderOrder = 1;
    scene.add(root);
    scene.add(shadow);
    return { key: t.key, role: t.role, root, flat, face, glow, shadow, pose: newPose(), anim: null, t, exiting: false, dim: !!t.dim };
  }

  function removeEntity(e) {
    scene.remove(e.root);
    scene.remove(e.shadow);
    e.shadow.material.dispose();
    entities.delete(e.key);
  }

  function applyPose(e) {
    const p = e.pose;
    const pop = Math.max(0.001, p.pop);
    e.root.position.set(p.x, p.y + (p.th * pop) / 2, p.z);
    e.root.rotation.y = p.yaw;
    e.flat.scale.set(p.sx * pop, p.sy * pop, p.th * pop);
    // gölge: katman yüksekliği (üst üste binme) gölgeyi uzatmaz; yalnız gerçek havalanma (uçuş, sıçrama) uzatır
    const lay = p.lay || 0;
    const lift = Math.max(0, p.y - lay) + lay * (0.5 / LAYER);
    e.shadow.position.set(p.x + 2 + lift * 0.35, 0.15, p.z - lay * RAISE_Z + 3 + lift * 0.45);
    e.shadow.rotation.y = p.yaw;
    e.shadow.scale.set(p.sx * pop * 1.32, 1, p.sy * pop * 1.32);
    e.shadow.material.opacity = Math.max(0.1, 0.42 - lift * 0.004) * Math.min(1, pop);
  }

  function dist(a, b) { return Math.hypot(a.x - b.x, a.z - b.z); }

  /** İki duruş arasında en kısa yoldan dönmek için hedef yaw'ı 2π katlarıyla kaydırır. */
  const wrapNear = (to, from) => { let d = to - from; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return from + d; };

  function startTween(e, to, { dur = MOVE_MS, delay = 0, now, arc = true, ease = easeOutCubic } = {}) {
    const from = { ...e.pose };
    to = { ...to, yaw: wrapNear(to.yaw, from.yaw) };
    e.anim = { t0: now, dur: reduceMotion() ? 0 : dur, delay: reduceMotion() ? 0 : delay, from, to: { ...to }, dist: arc ? dist(from, to) : 0, arc, ease };
  }

  function setPoseNow(e, pose) {
    e.pose = { ...pose };
    e.anim = null;
    applyPose(e);
  }

  function applyFlags(e, t) {
    e.glow.visible = !!(t.legal || t.winner);
    if (e.role === 'hand' || e.role === 'trick' || e.role === 'pen') {
      const want = !!t.dim;
      if (want !== e.dim) { e.face.material = faceMaterial(t.card, want); e.dim = want; }
    }
    e.t = t;
  }

  function closeEnough(a, b) {
    return Math.abs(a.x - b.x) < 0.3 && Math.abs(a.z - b.z) < 0.3 && Math.abs(a.sx - b.sx) < 0.3 && Math.abs(a.sy - b.sy) < 0.3
      && Math.abs(a.y - b.y) < 0.05 && Math.abs(a.th - b.th) < 0.05 && Math.abs(wrapNear(b.yaw, a.yaw) - a.yaw) < 0.002;
  }

  // ---- hedeflerin DOM'dan toplanması ----
/** Öğenin ve atalarının (stop'a kadar) toplam CSS dönüş açısı, radyan (saat yönü +). */
function rotationOf(el, stop) {
  let a = 0;
  for (let n = el; n && n !== stop; n = n.parentElement) {
    const tr = getComputedStyle(n).transform;
    const m = tr && tr !== 'none' ? tr.match(/^matrix\(([^)]+)\)$/) : null;
    if (m) { const v = m[1].split(',').map(Number); a += Math.atan2(v[1], v[0]); }
  }
  return Math.abs(a) < 1e-4 ? 0 : a;
}


  function collectTargets(game, cr) {
    const out = [];
    const rel = (el) => { const r = el.getBoundingClientRect(); return { x: r.left - cr.left, y: r.top - cr.top, w: r.width, h: r.height }; };

    // El: yelpaze; her kart kendi tam boyutunda, `--rot` kadar dönük. Sınırlayıcı kutunun merkezi = kartın merkezi.
    const hand = game.querySelector('.hand');
    const active = !!hand?.classList.contains('act-play');
    let idx = 0;
    for (const b of game.querySelectorAll('.hand .suit-group .card')) {
      const r = rel(b);
      out.push({ key: b.dataset.card, card: b.dataset.card, role: 'hand', seat: null, idx: idx++, x: r.x + r.w / 2, y: r.y + r.h / 2, w: b.offsetWidth, h: b.offsetHeight,
        rot: rotationOf(b, game), legal: (active && b.classList.contains('can')) || b.classList.contains('sel'), dim: b.classList.contains('dim') });
    }

    // Masadaki kartlar: oynanış sırası (dataset.ord) üst üste binme sırasını belirler.
    let ti = 0;
    for (const slot of game.querySelectorAll('.trick .slot')) {
      const el = slot.querySelector('.card');
      if (!el) continue;
      const r = rel(el);
      const ord = slot.dataset.ord !== undefined ? Number(slot.dataset.ord) : ti;
      ti++;
      out.push({ key: el.dataset.card, card: el.dataset.card, role: 'trick', seat: Number(slot.dataset.seat), idx: ord, x: r.x + r.w / 2, y: r.y + r.h / 2, w: el.offsetWidth, h: el.offsetHeight,
        rot: rotationOf(el, game), winner: slot.classList.contains('win') });
    }

    // Yer (kitty): masanın kuzeyindeki kapalı kartlar
    [...game.querySelectorAll('.kitty .fstack i')].forEach((b, i) => {
      const r = rel(b);
      out.push({ key: `back:floor:${i}`, role: 'back', seat: 'floor', idx: i, x: r.x + r.w / 2, y: r.y + r.h / 2, w: b.offsetWidth, h: b.offsetHeight, rot: rotationOf(b, game) });
    });

    // Alınan eller (benimki de dahil: el şeridinde durur): sahibi satırın data-seat'inden
    for (const taken of game.querySelectorAll('.taken[data-seat]')) {
      const seat = Number(taken.dataset.seat), land = taken.querySelector('.bk');
      const n = Number(taken.dataset.tricks) || 0;
      if (land && n > 0) {
        const r = rel(land);
        out.push({ key: `stack:${seat}`, role: 'stack', seat, idx: 0, x: r.x + r.w / 2, y: r.y + r.h / 2, w: r.w, h: r.h, count: n });
      }
    }
    // Bot elleri: yelpaze; her sırt kendi boyutunda ve toplam dönüşüyle (koltuk yönü + yelpaze açısı) okunur.
    for (const box of game.querySelectorAll('.seatbox[data-seat]')) {
      const seat = Number(box.dataset.seat);
      [...box.querySelectorAll('.backs .bk')].forEach((b, i) => {
        const r = rel(b);
        out.push({ key: `back:${seat}:${i}`, role: 'back', seat, idx: i, x: r.x + r.w / 2, y: r.y + r.h / 2, w: b.offsetWidth, h: b.offsetHeight, rot: rotationOf(b, game) });
      });
    }
    return out;
  }

  // ---- ana eşitleme ----
  let attachedTo = null;
  let lastArgs = null;

  function sync(game, state, _ui = {}) {
    lastArgs = { game, state, ui: _ui };
    if (canvas.parentNode !== game) game.prepend(canvas);
    attachedTo = game;
    if (!game.__hover3d) {
      game.__hover3d = true;
      const onHover = (ev) => {
        if (ev.pointerType !== 'mouse' || !(ev.target instanceof Element) || !ev.target.closest('.hand .card')) return;
        requestAnimationFrame(() => { if (attachedTo === game) refresh(); });
      };
      game.addEventListener('pointerover', onHover);
      game.addEventListener('pointerout', onHover);
    }
    const board = game.querySelector('.board');
    if (!board || !state) { idleDown(); return; }
    const now = performance.now();

    const cr = game.getBoundingClientRect();
    const w = Math.max(2, Math.round(cr.width)), h = Math.max(2, Math.round(cr.height));
    let layoutChanged = false;
    if (w !== size.w || h !== size.h) { layoutChanged = size.w !== 0; setupCamera(w, h); }

    updateFelt(board, cr);

    const targets = dedupeTargets(collectTargets(game, cr));
    const anchors = {};
    for (const panel of game.querySelectorAll('.seatbox[data-seat]')) {
      const r = panel.getBoundingClientRect();
      anchors[Number(panel.dataset.seat)] = { x: r.left - cr.left + r.width / 2, y: r.top - cr.top + r.height / 2 };
    }
    const winnerSeat = state.winnerSeat ?? null;

    const ops = planEntities(prevTargets, targets, { meSeat: state.me, winnerSeat, anchors, snap: layoutChanged });
    const enters = ops.filter((o) => o.op === 'enter').length;
    let enterNo = 0;

    for (const op of ops) {
      const t = targets.get(op.key) ?? prevTargets.get(op.key);
      let e = entities.get(op.key);
      if (op.op === 'enter') {
        if (e) { removeEntity(e); e = null; }
        e = makeEntity(t);
        entities.set(op.key, e);
        const to = poseFor(t);
        applyFlags(e, t);
        if (op.instant) { setPoseNow(e, to); continue; }
        const from = { ...to };
        if (op.origin) {
          const o = poseFor({ ...t, x: op.origin.x, y: op.origin.y });
          from.x = o.x; from.z = o.z; from.pop = 0.5; from.y = 4;
        } else {
          from.pop = 0.55; from.y = to.y + 14;
        }
        setPoseNow(e, from);
        startTween(e, to, { now, delay: enters > 6 ? Math.min(enterNo * 14, 260) : 0, arc: !!op.origin });
        enterNo++;
      } else if (op.op === 'move' && e) {
        const to = poseFor(t);
        applyFlags(e, t);
        e.exiting = false;
        const cur = e.anim ? e.anim.to : e.pose;
        if (closeEnough(cur, to)) continue;
        if (layoutChanged) setPoseNow(e, to); else startTween(e, to, { now, arc: dist(cur, to) > 30 });
      } else if (op.op === 'exit' && e) {
        if (op.instant) { removeEntity(e); continue; }
        const base = e.anim ? e.anim.to : e.pose;
        const to = { ...base, pop: 0.05 };
        if (op.to) { const p = poseFor({ ...e.t, x: op.to.x, y: op.to.y }); to.x = p.x; to.z = p.z; }
        e.exiting = true;
        e.glow.visible = false;
        startTween(e, to, { now, dur: MOVE_MS + 60, arc: !!op.to });
      }
    }
    prevTargets = targets;
    dirty = true;
    kick();
  }

  // ---- çizim döngüsü ----
  let raf = 0;
  let lastTs = 0;
  let dirty = true;       // bir sonraki karede çizim gerekir (durum değişti)
  const gov = governor ? createGovernor({
    onLowerQuality() { if (dpr > 1) { dpr = 1; renderer.setPixelRatio(1); felt.sig = ''; lastArgs && sync(lastArgs.game, lastArgs.state, lastArgs.ui); } },
    onGiveUp() { onFallback('slow'); },
  }) : null;

  function frame(ts) {
    raf = 0;
    const dt = lastTs ? ts - lastTs : 16;
    lastTs = ts;
    let animating = false;
    for (const e of entities.values()) {
      const a = e.anim;
      if (!a) continue;
      const { raw, k, done } = tweenProgress(ts, a.t0, a.dur, a.delay, a.ease);
      for (const f of FIELDS) e.pose[f] = a.from[f] + (a.to[f] - a.from[f]) * k;
      if (a.arc && raw > 0 && raw < 1) e.pose.y += arcHeight(raw, a.dist);
      applyPose(e);
      if (done) { e.anim = null; if (e.exiting) removeEntity(e); } else animating = true;
    }
    if (animating || dirty) {
      renderer.render(scene, camera);
      dirty = false;
    }
    if (animating && gov) gov.sample(dt);
    if (animating || dirty) raf = requestAnimationFrame(frame);
    else lastTs = 0;
  }
  function kick() { if (!raf && attachedTo) raf = requestAnimationFrame(frame); }

  function idleDown() {
    for (const e of [...entities.values()]) removeEntity(e);
    prevTargets = new Map();
    if (raf) { cancelAnimationFrame(raf); raf = 0; }
  }

  function refresh() { if (lastArgs && lastArgs.game.isConnected) sync(lastArgs.game, lastArgs.state, lastArgs.ui); }

  canvas.addEventListener('webglcontextlost', (ev) => { ev.preventDefault(); onFallback('context'); });

  return {
    canvas,
    sync,
    /** Boyut değişimi (pencere/yön): son bilinen durumla yeniden hizalar. */
    refresh,
    /** 3D kapatılır / masa ekranı terk edilir: kaynaklar bırakılır, canvas sökülür. */
    stop() { idleDown(); canvas.remove(); attachedTo = null; lastArgs = null; },
    dispose() {
      idleDown(); canvas.remove();
      for (const pl of plates.values()) disposeMesh(pl.mesh);
      plates.clear(); disposeMesh(felt.mesh);
      for (const t of faceTex.values()) t.dispose();
      for (const m of faceMats.values()) m.dispose();
      backTexture?.dispose(); shadowTex.dispose(); feltTex.dispose();
      bodyGeo.dispose(); faceGeo.dispose(); shadowGeo.dispose(); renderer.dispose();
    },
    /** Test/ekran görüntüsü: bekleyen animasyonları bitirir. */
    settle() {
      for (const e of [...entities.values()]) {
        if (!e.anim) continue;
        const to = e.anim.to; const exiting = e.exiting;
        if (exiting) removeEntity(e); else setPoseNow(e, to);
      }
      renderer.render(scene, camera);
    },
    get entityCount() { return entities.size; },
  };
}
