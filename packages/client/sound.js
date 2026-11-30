// Basit sesler (Web Audio ile üretilir; ses dosyası yok). Tarayıcı, ses için kullanıcı dokunuşu bekler: unlock() ilk dokunuşta çağrılır.
const KEY = '358.sound';
let ctx = null;
let enabled = true;
try { enabled = localStorage.getItem(KEY) !== '0'; } catch { /* özel pencere */ }

export function soundEnabled() { return enabled; }
export function setSoundEnabled(v) {
  enabled = !!v;
  try { localStorage.setItem(KEY, enabled ? '1' : '0'); } catch { /* */ }
}

export function unlock() {
  if (!ctx) {
    const AC = typeof window !== 'undefined' ? (window.AudioContext || window.webkitAudioContext) : null;
    if (!AC) return;
    try { ctx = new AC(); } catch { ctx = null; }
  }
  if (ctx && ctx.state === 'suspended') ctx.resume().catch(() => {});
}

let noiseBuf = null;
function noise() {
  if (noiseBuf || !ctx) return noiseBuf;
  const len = Math.floor(ctx.sampleRate * 0.8);
  noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
  const d = noiseBuf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  return noiseBuf;
}

function ready() { return enabled && ctx && ctx.state === 'running'; }

// Süzgeçli gürültü sessiz kalır: tüm sesler tek bir çıkış kazancından ve hafif bir sınırlayıcıdan geçer.
const MASTER = 3.4;
let out = null;
function output() {
  if (out) return out;
  const comp = ctx.createDynamicsCompressor();
  comp.threshold.value = -10; comp.knee.value = 8; comp.ratio.value = 6; comp.attack.value = 0.002; comp.release.value = 0.08;
  comp.connect(ctx.destination);
  out = comp;
  return out;
}

const jit = (v, p = 0.12) => v * (1 + (Math.random() * 2 - 1) * p); // her çalışta biraz farklı: aynı ses tekrar etmez

/** Süzgeçten geçen gürültü darbesi: kâğıt/çuha sesleri bununla yapılır (ton yok). */
function burst({ at = 0, dur = 0.06, freq = 1800, freqEnd = null, q = 0.9, gain = 0.25, type = 'bandpass', attack = 0.003 }) {
  const t0 = ctx.currentTime + at;
  const src = ctx.createBufferSource();
  src.buffer = noise();
  const f = ctx.createBiquadFilter();
  f.type = type; f.Q.value = q;
  f.frequency.setValueAtTime(freq, t0);
  if (freqEnd) f.frequency.exponentialRampToValueAtTime(freqEnd, t0 + dur);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(gain * MASTER, t0 + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  src.connect(f); f.connect(g); g.connect(output());
  src.start(t0, Math.random() * 0.3, dur + 0.02);
}

/** Bir kartın çuhaya çarpması: havada hışırtı, kâğıdın şaklaması ve çuhanın yuttuğu boğuk vuruş. */
function slap(at, strength = 1) {
  const s = strength;
  burst({ at, dur: jit(0.05), freq: jit(5200), freqEnd: 2600, q: 0.6, gain: 0.07 * s, type: 'highpass', attack: 0.012 }); // hışırtı
  burst({ at: at + 0.035, dur: jit(0.022), freq: jit(3400), q: 0.8, gain: 0.3 * s, type: 'bandpass', attack: 0.001 }); // şak
  burst({ at: at + 0.035, dur: jit(0.07), freq: jit(1100), freqEnd: 320, q: 0.5, gain: 0.34 * s, type: 'lowpass', attack: 0.002 }); // çuha yutması
}

export const sfx = {
  /** Kart masaya atıldı. */
  card() { if (!ready()) return; slap(0, jit(1, 0.15)); },
  /** El toplandı: kartlar çuha üstünde sürünerek birbirine toplanır. */
  sweep() {
    if (!ready()) return;
    burst({ dur: 0.2, freq: jit(1500), freqEnd: 3200, q: 0.5, gain: 0.1, type: 'bandpass', attack: 0.04 });
    for (let i = 0; i < 3; i++) burst({ at: 0.05 + i * 0.045, dur: 0.035, freq: jit(2800), q: 0.7, gain: 0.07, type: 'bandpass', attack: 0.004 });
    burst({ at: 0.2, dur: 0.06, freq: 700, freqEnd: 300, q: 0.5, gain: 0.16, type: 'lowpass', attack: 0.004 }); // destenin masaya vurulup düzeltilmesi
  },
  /** Sıra sende: çuhaya iki hafif tıkırtı (masaya parmakla vurmak gibi). */
  turn() {
    if (!ready()) return;
    burst({ dur: 0.045, freq: 900, freqEnd: 400, q: 0.6, gain: 0.16, type: 'lowpass', attack: 0.002 });
    burst({ at: 0.11, dur: 0.045, freq: 900, freqEnd: 400, q: 0.6, gain: 0.12, type: 'lowpass', attack: 0.002 });
  },
  /** Eller dağıtıldı: kartlar sırayla çuhaya fırlatılır. */
  deal() {
    if (!ready()) return;
    for (let i = 0; i < 8; i++) slap(i * 0.085 + Math.random() * 0.012, 0.55);
  },
};
