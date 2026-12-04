(function () {
  'use strict';

  // ---------- sabitler ----------
  var SYM = { S: '♠', H: '♥', D: '♦', C: '♣' };
  var SUIT_NAME = { S: 'Maça', H: 'Kupa', D: 'Karo', C: 'Sinek' };
  var SUIT_ORDER = ['S', 'H', 'C', 'D'];
  var TRAITS = [
    ['memory', 'Hafıza ve kart sayma'], ['trump', 'Koz ve ıskarta'], ['foresight', 'İleri hesap'],
    ['score', 'Hedef ve skor bilinci'], ['aggression', 'Saldırganlık'], ['risk', 'Risk yönetimi'],
    ['consistency', 'Karar tutarlılığı'],
  ];
  var CAT = [['ÇZ', 'c1'], ['Z', 'c2'], ['O', 'c3'], ['G', 'c4'], ['ÇG', 'c5']];
  function catOf(v) { return CAT[v < 21 ? 0 : v < 41 ? 1 : v < 61 ? 2 : v < 81 ? 3 : 4]; }
  var LEVEL_NAMES = ['Çok Zayıf', 'Zayıf', 'Orta', 'Güçlü', 'Çok Güçlü'];
  var LEVEL_CLASS = { 'Çok Zayıf': 'lv0', 'Zayıf': 'lv1', 'Orta': 'lv2', 'Güçlü': 'lv3', 'Çok Güçlü': 'lv4' };
  var STORE_KEY = '358-oturum';

  function suitOf(c) { return c[0]; }
  function rankOf(c) { return Number(c.slice(1)); }
  function rankLabel(r) { return { 11: 'J', 12: 'Q', 13: 'K', 14: 'A' }[r] || String(r); }
  function cardText(c) { return SYM[suitOf(c)] + rankLabel(rankOf(c)); }
  function isRed(s) { return s === 'H' || s === 'D'; }
  function signed(n) { return (n > 0 ? '+' : '') + n; }

  // ---------- durum ----------
  var S = {
    connected: false, joined: false, you: null, room: null, game: null, log: [],
    selected: [], assign: {}, active: null, exSeen: 0, exHand: null, exInit: false, fxQueue: [], fxBusy: false, sig: '', showScore: false, showLog: false,
    loginError: '', pending: false, form: { name: '', room: '' },
    lobbyTraits: {}, mode3d: false, scene: 'off', lastWinner: null, lastTrick: null, sound: true,
  };
  var ws = null;
  var app = document.getElementById('app');

  function loadSaved() { try { return JSON.parse(localStorage.getItem(STORE_KEY) || 'null'); } catch (e) { return null; } }
  function saveSession(o) { try { localStorage.setItem(STORE_KEY, JSON.stringify(o)); } catch (e) { /* yoksay */ } }
  function clearSession() { try { localStorage.removeItem(STORE_KEY); } catch (e) { /* yoksay */ } }

  var sv0 = loadSaved();
  if (sv0) { S.form.name = sv0.name || ''; S.form.room = sv0.room || ''; }

  // ---------- küçük DOM yardımcıları ----------
  function h(tag, props) {
    var el = document.createElement(tag);
    if (props) {
      Object.keys(props).forEach(function (k) {
        var v = props[k];
        if (v == null || v === false) return;
        if (k === 'class') el.className = v;
        else if (k === 'onclick') el.onclick = v;
        else if (k === 'disabled') el.disabled = !!v;
        else el.setAttribute(k, v);
      });
    }
    for (var i = 2; i < arguments.length; i++) append(el, arguments[i]);
    return el;
  }
  function append(el, kid) {
    if (kid == null || kid === false) return;
    if (Array.isArray(kid)) { kid.forEach(function (k) { append(el, k); }); return; }
    el.appendChild(kid.nodeType ? kid : document.createTextNode(String(kid)));
  }

  var toastTimer = null;
  function toast(msg) {
    var t = document.getElementById('toast');
    t.textContent = msg;
    t.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.classList.remove('show'); }, 2600);
  }


  // Yelpaze açıları (derece, ortası 0): kartlar arası `step`, gruplar arasında ek `gap`; toplam açıklık `max`'ı aşarsa daralır
  function fanAngles(groupSizes, opt) {
    opt = opt || {};
    var step = opt.step || 3.9, gap = opt.gap == null ? 2.2 : opt.gap, max = opt.max || 56, raw = [], a = 0;
    groupSizes.forEach(function (n, gi) {
      for (var i = 0; i < n; i++) { if (raw.length) a += step + (i === 0 && gi > 0 ? gap : 0); raw.push(a); }
    });
    if (!raw.length) return raw;
    var span = raw[raw.length - 1], k = span > max ? max / span : 1;
    return raw.map(function (v) { return Math.round((v - span / 2) * k * 100) / 100; });
  }

  // ---------- 3D masa (Rıfkı sahnesi, three.js) ----------
  function webglOk() {
    try { var c = document.createElement('canvas'); return !!(c.getContext('webgl2') || c.getContext('webgl')); } catch (e) { return false; }
  }
  var CAN_SCENE = webglOk();
  try { S.mode3d = CAN_SCENE && localStorage.getItem('358.3d') !== '0'; } catch (e) { S.mode3d = CAN_SCENE; }
  var table3d = null;
  function syncScene() {
    var game = document.querySelector('.game');
    if (!game || !S.mode3d) { if (table3d) table3d.stop(); return; }
    if (!table3d) { loadScene(); return; }
    if (S.scene !== 'ready') return;
    try { table3d.sync(game, { me: S.you, winnerSeat: S.lastWinner }); } catch (err) { console.error(err); fallback3d('error'); }
  }
  function loadScene() {
    if (S.scene === 'loading' || S.scene === 'failed') return;
    S.scene = 'loading';
    import('./table3d.js').then(function (m) {
      table3d = m.createTable3D({ onFallback: fallback3d, governor: location.search.indexOf('gov=0') < 0 });
      S.scene = 'ready';
    }).catch(function (err) {
      console.error(err);
      S.scene = 'failed'; S.mode3d = false; CAN_SCENE = false;
      toast('3D masa yüklenemedi, 2D görünüm açıldı');
    }).then(function () { render(); });
  }
  function fallback3d(reason) {
    S.mode3d = false;
    if (reason === 'context' || reason === 'error') { try { if (table3d) table3d.dispose(); } catch (e) { /* yoksay */ } table3d = null; S.scene = 'off'; } else if (table3d) table3d.stop();
    toast(reason === 'slow' ? 'Cihaz yavaş: 2D görünüme geçildi' : '3D çizim hata verdi: 2D görünüme geçildi');
    render();
  }
  function toggle3d() {
    S.mode3d = !S.mode3d;
    try { localStorage.setItem('358.3d', S.mode3d ? '1' : '0'); } catch (e) { /* yoksay */ }
    if (!S.mode3d && table3d) table3d.stop();
    render();
  }
  var resizeQueued = false;
  function onResize() { if (resizeQueued || !table3d) return; resizeQueued = true; requestAnimationFrame(function () { resizeQueued = false; if (table3d) table3d.refresh(); }); }
  window.addEventListener('resize', onResize);
  window.addEventListener('orientationchange', onResize);


  // ---------- sesler (Web Audio, dosya yok) ----------
  var snd = null;
  import('./sound.js').then(function (m) { snd = m; S.sound = m.soundEnabled(); render(); }).catch(function () { /* sessiz kal */ });
  function unlockSound() { if (snd) snd.unlock(); }
  document.addEventListener('pointerdown', unlockSound, { passive: true });
  document.addEventListener('keydown', unlockSound, { passive: true });
  document.addEventListener('contextmenu', function (e) { if (e.target.closest && e.target.closest('.game')) e.preventDefault(); });
  function toggleFullscreen() {
    try { if (document.fullscreenElement) document.exitFullscreen(); else document.documentElement.requestFullscreen(); } catch (e) { /* yoksay */ }
  }
  function toggleSound() { if (!snd) return; S.sound = !S.sound; snd.setSoundEnabled(S.sound); if (S.sound) { snd.unlock(); snd.sfx.card(); } render(); }
  function playCues(prev, next) {
    if (!snd || !next) return;
    var sameHand = prev && prev.handNo === next.handNo;
    var pl = prev ? prev.trick.length : 0;
    if (prev && !sameHand) snd.sfx.deal();
    else if (sameHand && next.trick.length > pl) snd.sfx.card();
    else if (sameHand && pl > 0 && next.trick.length === 0) snd.sfx.sweep();
    var mine = function (g) { return !!g && g.phase === 'play' && g.actor === S.you && !g.botControlled; };
    if (mine(next) && !mine(prev)) snd.sfx.turn();
  }

  // ---------- bağlantı ----------
  function send(o) { if (ws && ws.readyState === 1) ws.send(JSON.stringify(o)); }

  function connect() {
    var proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
    ws = new WebSocket(proto + '//' + location.host + '/ws');
    ws.onopen = function () {
      S.connected = true;
      var sv = loadSaved();
      if (sv && sv.room && sv.name && sv.token) send({ t: 'join', room: sv.room, name: sv.name, token: sv.token });
      render();
    };
    ws.onmessage = function (e) {
      var m;
      try { m = JSON.parse(e.data); } catch (err) { return; }
      onMessage(m);
    };
    ws.onclose = function () {
      S.connected = false;
      render();
      setTimeout(connect, 1500);
    };
    ws.onerror = function () { /* onclose halleder */ };
  }

  function onMessage(m) {
    if (m.t === 'joined') {
      S.you = m.seat;
      saveSession({ room: m.room, name: S.form.name || (loadSaved() || {}).name || 'Oyuncu', token: m.token });
    } else if (m.t === 'update') {
      S.joined = true;
      S.you = m.you;
      S.room = m.room;
      var prevGame = S.game;
      S.game = m.game;
      S.log = m.log || [];
      S.pending = false;
      if (S.game && S.game.phase === 'trickEnd') {
        S.lastWinner = trickWinner(S.game.trick, S.game.trump);
        if (!prevGame || prevGame.phase !== 'trickEnd') S.lastTrick = { hand: S.game.handNo, plays: S.game.trick.map(function (p) { return { seat: p.seat, card: p.card }; }), winner: S.lastWinner };
      }
      playCues(prevGame, S.game);
      var sg = sigOf();
      if (sg !== S.sig) { S.selected = []; S.assign = {}; S.active = null; S.sig = sg; }
      render();
      fxCheck();
    } else if (m.t === 'error') {
      if (m.fatal) {
        clearSession();
        S.joined = false;
        S.loginError = m.msg;
        render();
      } else { S.pending = false; toast(m.msg); }
    } else if (m.t === 'left') {
      clearSession();
      S.joined = false; S.room = null; S.game = null; S.log = [];
      render();
    }
  }

  function sigOf() {
    var g = S.game;
    if (!g) return 'lobby';
    return [g.phase, g.handNo, g.trickNo, g.trick.length, g.hand.length, g.legal ? g.legal.kind : '-'].join('|');
  }

  function act(action) { S.selected = []; S.assign = {}; S.active = null; S.pending = true; send({ t: 'act', action: action }); }

  // ---------- kart iletme: her veren için ayrı seçim ----------
  function passGivers() { var l = S.game && S.game.legal; return l && l.kind === 'pass' ? l.givers : []; }
  function assignedTo(seat) { return S.assign[seat] || []; }
  function passOwner(c) {
    var gs = passGivers();
    for (var k = 0; k < gs.length; k++) if (assignedTo(gs[k].seat).indexOf(c) >= 0) return k;
    return -1;
  }
  // etkin veren: elle seçilmiş ya da kartı eksik olan ilk veren
  function activeGiverIdx() {
    var gs = passGivers();
    for (var k = 0; k < gs.length; k++) if (gs[k].seat === S.active) return k;
    for (var j = 0; j < gs.length; j++) if (assignedTo(gs[j].seat).length < gs[j].count) return j;
    return 0;
  }
  // iletilecek tüm kartlar, veren sırasıyla (sunucunun beklediği düzen)
  function passCards() {
    var out = [];
    passGivers().forEach(function (gv) { out = out.concat(assignedTo(gv.seat)); });
    return out;
  }


  // ---------- kart değişimi animasyonu ----------
  // Sunucudan gelen kayıtlar (g.exchange.records) yeni bir isteyen adımı eklediğinde, kartlar masada oyuncular arasında uçar:
  // önce isteyenin kartları verene, sonra verenlerin iade ettikleri isteyene. Taraflar kartları görür, üçüncü oyuncu yalnızca kapalı kart görür.
  function fxCheck() {
    var g = S.game;
    if (!g) { S.exInit = false; S.fxQueue = []; return; }
    var recs = (g.exchange && g.exchange.records) || [];
    if (S.exHand !== g.handNo) { S.exHand = g.handNo; S.exSeen = S.exInit ? 0 : recs.length; }
    S.exInit = true;
    if (recs.length <= S.exSeen) return;
    var fresh = recs.slice(S.exSeen);
    S.exSeen = recs.length;
    var groups = [];
    fresh.forEach(function (r) {
      var last = groups[groups.length - 1];
      if (last && last[0].asker === r.asker) last.push(r); else groups.push([r]);
    });
    groups.forEach(function (gr) { S.fxQueue.push(gr); });
    fxRun();
  }

  function fxRun() {
    if (S.fxBusy) return;
    var grp = S.fxQueue.shift();
    if (!grp) return;
    S.fxBusy = true;
    playFx(grp, function () { S.fxBusy = false; fxRun(); });
  }

  function seatEl(seat) {
    var rel = relPos(seat);
    return document.querySelector(rel === 0 ? '.pos-m' : (rel === 1 ? '.pos-l' : '.pos-r'));
  }

  function cardsTxt(list) { return list.map(cardText).join(' '); }

  function playFx(grp, done0) {
    var finished = false;
    var layer = null;
    var els = [];
    function done() {
      if (finished) return;
      finished = true;
      try { if (layer) layer.textContent = ''; } catch (e) { /* yoksay */ }
      done0();
    }
    // ne olursa olsun kuyruk kilitlenmesin
    setTimeout(done, 5000);
    try {
      var ctr = document.querySelector('.center');
      if (document.hidden || !ctr || !grp.every(function (r) { return seatEl(r.asker) && seatEl(r.giver); })) { done(); return; }
      var me = S.you;
      var who = function (seat) { return seat === me ? 'Sen' : nm(seat); };
      var mine = grp.some(function (r) { return r.asker === me || r.giver === me; });
      layer = document.getElementById('fx');
      if (!layer) { layer = h('div', { id: 'fx' }); document.body.appendChild(layer); }
      layer.textContent = '';
      var asker = grp[0].asker;
      var cr = ctr.getBoundingClientRect();
      var banner = h('div', { class: 'fxbanner' + (mine ? ' mine' : '') });
      banner.style.top = (cr.top + 4) + 'px';
      layer.appendChild(banner);

      var center = function (seat) {
        var r = seatEl(seat).getBoundingClientRect();
        return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
      };
      // kartları bir oyuncudan diğerine uçur (kartlar bilinmiyorsa kapalı gösterilir)
      var fly = function (fromSeat, toSeat, cards, known, delay) {
        var a1 = center(fromSeat), b1 = center(toSeat);
        var n = cards.length;
        cards.forEach(function (c, i) {
          var wrap = h('div', { class: 'pcard fxcard' }, known ? cardEl(c) : h('div', { class: 'fxback' }));
          wrap.style.left = (a1.x + (i - (n - 1) / 2) * 16) + 'px';
          wrap.style.top = a1.y + 'px';
          layer.appendChild(wrap);
          els.push(wrap);
          wrap.animate([
            { transform: 'translate(-50%,-50%) scale(0.6)', opacity: 0 },
            { transform: 'translate(-50%,-50%) scale(1)', opacity: 1, offset: 0.12 },
            { transform: 'translate(calc(-50% + ' + (b1.x - a1.x) + 'px), calc(-50% + ' + (b1.y - a1.y) + 'px)) scale(1)', opacity: 1 },
          ], { duration: 700, delay: delay || 0, easing: 'ease-in-out', fill: 'both' });
        });
      };
      var clear = function () { els.forEach(function (e) { e.remove(); }); els = []; };
      var txt = function (list, n) { return list ? cardsTxt(list) : n + ' kapalı kart'; };

      // 1) istek
      var asks = grp.map(function (r) { return (r.giver === me ? 'senden ' : ek(nm(r.giver), 'abl') + ' ') + r.n; }).join(' ve ');
      banner.textContent = asker === me
        ? 'Sen ' + grp.map(function (r) { return ek(nm(r.giver), 'abl') + ' ' + r.n; }).join(' ve ') + ' kart istedin'
        : nm(asker) + ', ' + asks + ' kart istiyor';
      // 2) isteyen kartlarını verir
      setTimeout(function () {
        try {
          grp.forEach(function (r, k) { fly(r.asker, r.giver, r.passed || new Array(r.n).fill(''), !!r.passed, k * 120); });
          banner.textContent = who(asker) + ' verdi: ' + grp.map(function (r) { return who(r.giver) + ' ← ' + txt(r.passed, r.n); }).join(' · ');
        } catch (e) { done(); }
      }, 600);
      // 3) verenler karşılığını iade eder
      setTimeout(function () {
        try {
          clear();
          grp.forEach(function (r, k) { fly(r.giver, r.asker, r.returned || new Array(r.n).fill(''), !!r.returned, k * 120); });
          banner.textContent = grp.map(function (r) { return who(r.giver) + ' → ' + who(r.asker) + ': ' + txt(r.returned, r.n); }).join(' · ');
        } catch (e) { done(); }
      }, 600 + 1000);
      setTimeout(function () { clear(); done(); }, 600 + 1000 + 1300);
    } catch (e) {
      done();
    }
  }

  // elde yeni gelen kartlar: değişimde alınanlar ve 8'linin yerden aldıkları (ilk karta kadar işaretli)
  // yeni gelen kartlar (1. tur tamamlanana kadar): 'g' yeşil = kart isterken gelenler (ve yerden alınanlar), 'r' kırmızı = kart verirken sana gelenler
  function newCards() {
    var g = S.game, me = S.you, set = {};
    if (g.trickNo > 1 || g.phase === 'handEnd' || g.phase === 'gameEnd') return set;
    ((g.exchange && g.exchange.records) || []).forEach(function (r) {
      if (r.asker === me && r.returned) r.returned.forEach(function (c) { if (r.passed.indexOf(c) < 0) set[c] = 'g'; });
      if (r.giver === me && r.passed) r.passed.forEach(function (c) { if (r.returned.indexOf(c) < 0) set[c] = 'r'; });
    });
    (g.gotKitty || []).forEach(function (c) { set[c] = 'g'; });
    return set;
  }

  // kart değişimi menüsü: kendi değişimlerim kart yüzleriyle (verdiğin / hangi oyuncudan gelen), başkalarınınki tek satır
  function xcards(list, dot) {
    var w = h('span', { class: 'xcards' });
    list.forEach(function (c) { w.appendChild(pcard(c, dot ? 'd' + dot : '')); });
    return w;
  }
  function exchangeSummary() {
    var g = S.game, me = S.you;
    var recs = (g.exchange && g.exchange.records) || [];
    if (!recs.length) return null;
    var box = h('div', { class: 'xsum xmenu' }, h('div', { class: 'xtitle' }, 'Kart değişimi'));
    var hasG = false, hasR = false;
    recs.forEach(function (r) {
      if (r.passed && r.asker === me) { // ben istedim: kartlarımı verdim, karşılığında yenisini aldım
        hasG = true;
        box.appendChild(h('div', { class: 'xrow' },
          h('div', { class: 'xcol' }, h('small', null, ek(nm(r.giver), 'dat') + ' verdiğin'), xcards(r.passed)),
          h('span', { class: 'xarrow' }, '⇅'),
          h('div', { class: 'xcol' }, h('small', null, ek(nm(r.giver), 'abl') + ' gelen'), xcards(r.returned, 'g'))));
      } else if (r.passed && r.giver === me) { // bana ihtiyaç duyuldu: kartlarımı verdim, istek sahibinin kartları geldi
        hasR = true;
        box.appendChild(h('div', { class: 'xrow' },
          h('div', { class: 'xcol' }, h('small', null, ek(nm(r.asker), 'dat') + ' verdiğin'), xcards(r.returned)),
          h('span', { class: 'xarrow' }, '⇅'),
          h('div', { class: 'xcol' }, h('small', null, ek(nm(r.asker), 'abl') + ' gelen'), xcards(r.passed, 'r'))));
      } else {
        box.appendChild(h('div', { class: 'xline' }, h('span', null, nm(r.asker) + ' ile ' + nm(r.giver) + ': ' + r.n + ' kart değişti')));
      }
    });
    if (hasG || hasR) {
      var lg = h('div', { class: 'xlegend' });
      if (hasG) lg.appendChild(h('span', null, h('i', { class: 'dot' }), ' istediğin karşılığı gelen'));
      if (hasR) lg.appendChild(h('span', null, h('i', { class: 'dot r' }), ' verirken sana gelen'));
      box.appendChild(lg);
      box.appendChild(h('div', { class: 'xlegend' }, 'Noktalar ilk tur bitene kadar elindeki kartlarda da görünür'));
    }
    return box;
  }

  // ---------- yardımcılar ----------
  function trSuffix(name, kind) {
    var lower = String(name).toLocaleLowerCase('tr');
    var vowels = 'aeıioöuü';
    var last = '';
    for (var i = lower.length - 1; i >= 0; i--) if (vowels.indexOf(lower.charAt(i)) >= 0) { last = lower.charAt(i); break; }
    var back = 'aıou'.indexOf(last) >= 0 && last !== '';
    var ch = lower.charAt(lower.length - 1);
    var endsVowel = vowels.indexOf(ch) >= 0;
    var voiceless = 'çfhkpsşt'.indexOf(ch) >= 0;
    if (kind === 'abl') return (voiceless ? 't' : 'd') + (back ? 'an' : 'en');
    if (kind === 'dat') return (endsVowel ? 'y' : '') + (back ? 'a' : 'e');
    var v = 'aı'.indexOf(last) >= 0 && last !== '' ? 'ı' : ('ou'.indexOf(last) >= 0 && last !== '' ? 'u' : ('öü'.indexOf(last) >= 0 && last !== '' ? 'ü' : 'i'));
    return endsVowel ? 'n' + v + 'n' : v + 'n';
  }
  // isme ünlü uyumuna göre ek: "Serhan'dan", "Kerem'den", "Ayşe'ye", "Ali'nin"
  function ek(name, kind) { return name + '\'' + trSuffix(name, kind); }
  function nm(i) { return S.room && S.room.seats[i] ? S.room.seats[i].name : '?'; }
  function relPos(i) { return (i - S.you + 3) % 3; }

  function trickWinner(plays, trump) {
    var best = plays[0];
    for (var i = 1; i < plays.length; i++) {
      var c = plays[i].card, b = best.card;
      var beats = suitOf(c) === suitOf(b) ? rankOf(c) > rankOf(b) : suitOf(c) === trump;
      if (beats) best = plays[i];
    }
    return best.seat;
  }

  function cardEl(c, opts) {
    opts = opts || {};
    var s = suitOf(c);
    var cls = 'card' + (isRed(s) ? ' red' : '') + (opts.cls ? ' ' + opts.cls : '');
    return h('div', { class: cls, onclick: opts.onclick, 'data-card': c, title: SUIT_NAME[s] + ' ' + rankLabel(rankOf(c)) },
      h('span', { class: 'r' }, rankLabel(rankOf(c))),
      h('span', { class: 's' }, SYM[s]),
      h('span', { class: 'big' }, SYM[s]));
  }

  // ---------- ekranlar ----------
  function render() {
    app.textContent = '';
    var root;
    if (!S.joined) root = loginScreen();
    else if (!S.game) root = lobbyScreen();
    else root = gameScreen();
    app.appendChild(root);
    if (S.joined && S.showLog) app.appendChild(logModal());
    if (S.joined && S.game && S.showScore) app.appendChild(scoreModal());
    if (S.joined && S.game) {
      var g = S.game;
      if (g.phase === 'handEnd') app.appendChild(handEndModal());
      if (g.phase === 'gameEnd' && !S.showScore) app.appendChild(gameEndModal());
    }
    syncScene();
    if (!S.connected) app.appendChild(h('div', { class: 'overlay', style: 'background:rgba(0,0,0,.45)' }, h('div', { class: 'modal' }, 'Bağlantı koptu, yeniden bağlanılıyor…')));
  }

  function loginScreen() {
    var nameIn = h('input', { id: 'name', placeholder: 'Örn. Serhan', maxlength: '16', value: S.form.name, autocomplete: 'nickname' });
    var roomIn = h('input', { id: 'room', placeholder: 'ABCD', maxlength: '4', value: S.form.room, autocapitalize: 'characters', style: 'text-transform:uppercase' });
    function vals() {
      S.form.name = nameIn.value.trim();
      S.form.room = roomIn.value.trim().toUpperCase();
      S.loginError = '';
      return S.form;
    }
    return h('div', { class: 'wrap' },
      h('main', { class: 'center-card' },
        h('h1', null, '3-5-8'),
        h('p', { class: 'muted tc' }, '3 kişilik, 12 elli klasik 3-5-8'),
        h('label', { for: 'name' }, 'Takma adınız'), nameIn,
        S.loginError ? h('div', { class: 'banner', style: 'margin-top:12px' }, S.loginError) : null,
        h('button', { class: 'primary full', onclick: function () { var f = vals(); if (!f.name) return toast('Takma adını yaz'); send({ t: 'create', name: f.name }); } }, 'Oda kur'),
        h('div', { class: 'divider' }, 'ya da'),
        h('label', { for: 'room' }, 'Oda kodu'), roomIn,
        h('button', { class: 'full', onclick: function () { var f = vals(); if (!f.name) return toast('Takma adını yaz'); if (f.room.length !== 4) return toast('Oda kodu 4 harfli'); send({ t: 'join', room: f.room, name: f.name }); } }, 'Odaya katıl'),
        h('p', { class: 'muted small tc' }, 'Oda kurunca arkadaşlarınıza oda kodunu verin. Boş koltuklar bilgisayar oyuncularıyla dolar.')));
  }

  function lobbyScreen() {
    var r = S.room;
    var isHost = r.host === S.you;
    var full = r.seats.every(function (s) { return s.kind !== 'empty'; });
    var seatNo = function (i) { return h('span', { class: 'seat-no' }, 'Koltuk ' + (i + 1)); };
    var rows = r.seats.map(function (s, i) {
      if (s.kind === 'empty') {
        return h('li', { class: 'seat empty' }, seatNo(i), h('span', { class: 'muted' }, 'Boş koltuk — oyuncu bekleniyor ya da bot ekleyin'));
      }
      if (s.kind === 'human') {
        return h('li', { class: 'seat human' }, seatNo(i),
          h('span', { class: 'seat-name' }, s.name),
          i === S.you ? h('span', { class: 'chip' }, 'siz') : null,
          i === r.host ? h('span', { class: 'chip gold' }, '★ Oda sahibi') : null,
          !s.connected ? h('span', { class: 'chip warn' }, 'bağlantı yok') : null);
      }
      var pr = s.profile;
      var open = !!S.lobbyTraits[i];
      var lvIdx = pr ? Math.max(0, LEVEL_NAMES.indexOf(pr.level)) : 0;
      var dots = h('span', { class: 'dots ' + (pr ? LEVEL_CLASS[pr.level] || '' : '') });
      for (var d = 0; d < 5; d++) dots.appendChild(h('i', { class: d <= lvIdx ? 'on' : '' }));
      var info = pr ? h('div', { class: 'arch-info' },
        h('div', { class: 'arch-name' }, pr.name),
        h('div', { class: 'arch-lv' }, dots, h('span', { class: 'chip lv ' + (LEVEL_CLASS[pr.level] || '') }, pr.level + ' · beceri ' + pr.avg))) : null;
      var detail = pr && open ? h('div', { class: 'bot-detail' },
        h('p', { class: 'muted small' }, pr.desc),
        h('div', { class: 'traits' }, TRAITS.map(function (t) {
          var v = pr.traits[t[0]], c = catOf(v);
          return h('div', { class: 'trait' }, h('span', { class: 'trait-name' }, t[1]), h('span', { class: 'bar' }, h('i', { style: 'width:' + v + '%' })), h('span', { class: 'trait-val' }, v), h('span', { class: 'trait-cat ' + c[1] }, c[0]));
        }))) : null;
      return h('li', { class: 'seat bot' },
        h('div', { class: 'seat-head' }, seatNo(i), h('span', { class: 'seat-name' }, s.name), h('span', { class: 'chip' }, '🤖 Bilgisayar')),
        h('div', { class: 'arch-row' }, info,
          h('button', { class: 'small', onclick: function () { S.lobbyTraits[i] = !open; render(); } }, open ? 'Gizle' : 'Özellikler'),
          isHost ? h('button', { class: 'small danger', onclick: function () { send({ t: 'removeBot', seat: i }); } }, 'Botu çıkar') : null),
        detail);
    });
    var bulk = isHost ? h('div', { class: 'bulk' }, h('h3', null, 'Toplu bot seçimi'),
      h('div', { class: 'band-row' }, [['Çok zayıf – Orta', 0, 2], ['Zayıf – Güçlü', 1, 3], ['Orta – Çok güçlü', 2, 4]].map(function (b) {
        return h('button', { class: 'band', disabled: full, onclick: function () { send({ t: 'addBots', min: b[1], max: b[2] }); } }, b[0]);
      })),
      h('p', { class: 'muted small' }, 'Boş koltukları seçilen seviye aralığındaki arketiplerle doldurur. Tek tek eklemek için “Bot ekle” (tüm arketiplerden rastgele).')) : null;
    return h('main', { class: 'lobby' },
      h('header', { class: 'lobby-head' },
        h('div', null, h('div', { class: 'muted small' }, 'Oda kodu'), h('div', { class: 'code' }, r.code)),
        h('button', { onclick: function () { copy(r.code); } }, 'Kopyala')),
      h('ul', { class: 'seats' }, rows),
      bulk,
      h('p', { class: 'muted small' }, 'Her bot 16 arketipten biri olarak üretilir; özellikler (1–100) arketipin aralıklarından rastgele çekilir. Oyun başlayınca gizlenir.'),
      h('div', { class: 'lactions' },
        isHost ? h('button', { disabled: full, onclick: function () { send({ t: 'addBot' }); } }, 'Bot ekle') : null,
        isHost ? h('button', { class: 'primary', disabled: !full, onclick: function () { send({ t: 'start' }); } }, 'Oyunu başlat') : null,
        h('button', { class: 'danger', onclick: function () { send({ t: 'leave' }); } }, 'Odadan ayrıl')),
      isHost ? h('p', { class: 'muted small' }, 'Oyunu başlatmak için 3 koltuğun dolu olması gerekir.') : h('p', { class: 'muted' }, 'Oda sahibinin oyunu başlatması bekleniyor…'));
  }

  function copy(text) {
    try { navigator.clipboard.writeText(text); toast('Kod kopyalandı'); } catch (e) { toast('Kod: ' + text); }
  }

  function logBlock() {
    if (!S.log.length) return null;
    return h('div', { class: 'logstrip' }, S.log.slice(-4).map(function (e) { return h('div', null, e.text); }));
  }

  // pos: 'left' | 'right' (botlar: eli birbirine bakan yelpaze, çubuk elin önünde, dikey) | 'bottom' (ben: çubuk elimin önünde, yatay)
  function seatBox(i, pos) {
    var g = S.game;
    var s = S.room.seats[i];
    var turnSeat = g.actor;
    var target = g.targets[i];
    var won = g.tricksWon[i];
    var box = h('div', { class: 'seatbox seat-' + pos, 'data-seat': i },
      h('div', { class: 'top' },
        h('div', { class: 'name' }, s.name,
          s.kind === 'bot' || s.botControlled ? h('span', { class: 'botico', title: 'Bilgisayar' }, '🤖') : null,
          turnSeat === i && (s.kind === 'bot' || s.botControlled) && g.phase === 'play' ? h('span', { class: 'think', 'aria-label': 'düşünüyor' }, h('i'), h('i'), h('i')) : null,
          s.kind === 'human' && s.connected === false ? h('span', { class: 'chip warn' }, 'koptu') : null,
          s.reclaiming ? h('span', { class: 'chip' }, 'geri alacak') : null),
        h('div', { class: 'target', title: 'Hedef' }, target)));
    if (pos !== 'bottom') box.appendChild(h('div', { class: 'sp-cards' }, h('div', { class: 'sp-main' }, backs(g.counts[i])), takenEl(won, i)));
    return box;
  }

  // alınan eller: yatay kart (3D'de kalınlığı el sayısı kadar yığın) + yanındaki HTML sayı
  function takenEl(n, seat) {
    return h('div', { class: 'taken', 'data-seat': seat, 'data-tricks': n, title: 'Alınan eller: ' + n }, n > 0 ? h('span', { class: 'bk land' }) : null, n > 0 ? h('b', null, n) : null);
  }

  // Son el kutusu: masadan bağımsız, son biten elin kartları; atan oyuncunun baş harfi kartın sağ üstünde
  function lastBox() {
    var lt = S.lastTrick;
    if (!lt || !S.game || lt.hand !== S.game.handNo) return null;
    return h('div', { class: 'lastbox' }, h('div', { class: 'lt-title' }, 'Son el'),
      h('div', { class: 'lt-cards' }, lt.plays.map(function (p) {
        var c = p.card, s = suitOf(c);
        return h('div', { class: 'lt-play' + (p.seat === lt.winner ? ' won' : '') },
          h('div', { class: 'mini' + (isRed(s) ? ' red' : '') }, h('span', null, rankLabel(rankOf(c))), h('span', null, SYM[s])),
          h('span', { class: 'lt-who' }, nm(p.seat).charAt(0).toLocaleUpperCase('tr')));
      })));
  }

  // bot eli: yelpaze; kartlar `--rot` kadar döner (3D'de bu kutular sahnedeki sırtların yerini belirler)
  function backs(n) {
    var angles = fanAngles([n], { step: 4.4 });
    var fan = h('div', { class: 'fan' });
    angles.forEach(function (a) { var b = h('span', { class: 'bk' }); b.style.setProperty('--rot', a + 'deg'); fan.appendChild(b); });
    return h('div', { class: 'backs', 'aria-label': String(n) }, fan);
  }

  // üst çubukta tek satır: ne yapılacak / ne yapılıyor
  function statusText() {
    var g = S.game;
    var me = S.you;
    if (g.botControlled) return 'Bot senin yerine oynuyor';
    switch (g.phase) {
      case 'discard':
        return g.actor === me ? 'Gömülecek 4 kartı seç' : nm(g.actor) + ' 4 kart gömüyor…';
      case 'trump':
        return g.actor === me ? 'Kozu belirle' : nm(g.actor) + ' kozu belirliyor…';
      case 'exchange': {
        var c = g.exchange.current;
        if (!c) return '';
        if (c.asker === me) {
          if (passCards().length >= c.count) return 'Kartlar hazır: ilet';
          var gi = activeGiverIdx();
          var gv = c.givers[gi];
          if (c.givers.length === 1) return ek(nm(gv.seat), 'abl') + ' ' + gv.count + ' kart iste: ' + gv.count + ' kart seç (' + assignedTo(gv.seat).length + '/' + gv.count + ')';
          return ek(nm(gv.seat), 'abl') + ' ' + gv.count + ' kart iste: seç (' + assignedTo(gv.seat).length + '/' + gv.count + ')';
        }
        var mine = c.givers.filter(function (x) { return x.seat === me; })[0];
        if (mine) return nm(c.asker) + ' senden ' + mine.count + ' kart istiyor…';
        return nm(c.asker) + ' kart değişimi yapıyor…';
      }
      case 'play':
        if (g.actor === me) return !g.trick.length && g.trump && !g.trumpBroken ? 'Sıra sende · koz kırılmadı: koz ile açamazsın' : 'Sıra sende';
        return nm(g.actor) + ' oynuyor…';
      case 'trickEnd':
        return nm(trickWinner(g.trick, g.trump)) + ' eli alıyor';
      default: return '';
    }
  }

  function gameScreen() {
    var g = S.game;
    var me = S.you;
    var opp1 = (me + 1) % 3;
    var opp2 = (me + 2) % 3;

    var trumpPill = g.trump ? 'Koz: ' + SYM[g.trump] + ' ' + SUIT_NAME[g.trump] + ((g.phase === 'play' || g.phase === 'trickEnd') && !g.trumpBroken ? ' · kırılmadı' : '') : 'Koz: seçilmedi';

    var winner = g.phase === 'trickEnd' ? trickWinner(g.trick, g.trump) : -1;
    var slots = g.trick.map(function (p) {
      return h('div', { class: 'slot p' + relPos(p.seat) + (p.seat === winner ? ' win' : ''), 'data-seat': p.seat, 'data-ord': g.trick.indexOf(p) }, cardEl(p.card));
    });

    var myTurn = g.actor === me && !g.botControlled;

    var note = statusText();
    var scene3d = S.mode3d && S.scene === 'ready';
    return h('div', { class: 'game' + (scene3d ? ' mode3d' : '') },
      h('div', { class: 'topbar' },
        h('div', { class: 'info' },
          h('span', { class: 'handno' }, 'El ' + g.handNo + '/' + g.totalHands),
          h('span', { class: 'pill trump' }, trumpPill)),
        h('div', { class: 'row' },
          h('button', { class: 'ghost small', onclick: function () { S.showScore = true; render(); } }, 'Puan cetveli'),
          CAN_SCENE ? h('button', { class: 'ghost small' + (S.mode3d ? ' on' : ''), 'aria-pressed': String(!!S.mode3d), title: S.mode3d ? '2D görünüme geç' : '3D görünüme geç', onclick: toggle3d }, S.mode3d ? '3D' : '2D') : null,
          document.fullscreenEnabled ? h('button', { class: 'ghost small', title: 'Tam ekran', 'aria-label': 'Tam ekran', onclick: toggleFullscreen }, '⛶') : null,
          snd ? h('button', { class: 'ghost small', 'aria-pressed': String(!!S.sound), title: S.sound ? 'Sesi kapat' : 'Sesi aç', onclick: toggleSound }, S.sound ? '🔊' : '🔇') : null,
          h('button', { class: 'ghost small', onclick: function () { S.showLog = true; render(); } }, 'Günlük'),
          h('button', { class: 'ghost small danger', onclick: function () { if (confirm('Odadan çıkılsın mı?')) send({ t: 'leave' }); } }, 'Çık')),
        h('div', { class: 'note' + (myTurn ? ' mine' : '') }, note || '\u00a0')),
      h('div', { class: 'board' },
        h('div', { class: 'pos-top' }, kittyEl()),
        h('div', { class: 'pos-left' }, seatBox(opp1, 'left')),
        h('div', { class: 'pos-right' }, seatBox(opp2, 'right')),
        h('div', { class: 'center' }, centerEl(slots)),
        h('div', { class: 'act-row' }, actionPanel()),
        h('div', { class: 'pos-bottom' }, seatBox(me, 'bottom')),
        lastBox(),
        h('div', { class: 'hand-wrap' }, takenEl(g.tricksWon[me], me), handEl())));
  }

  function pcard(c, cls, onclick) {
    return h('div', { class: 'pcard' + (cls ? ' ' + cls : '') }, cardEl(c, { onclick: onclick }));
  }

  // yerdeki kapalı kartlar: masanın kuzeyinde (üst orta), el öncesi aşamalarda
  function kittyEl() {
    var g = S.game;
    var fl = g.floor || { count: 0 };
    if (!fl.count || g.phase === 'play' || g.phase === 'trickEnd' || g.phase === 'handEnd') return h('div', { class: 'kitty empty' });
    var stack = h('div', { class: 'fstack', title: 'Yerdeki kapalı kartlar' });
    for (var k = 0; k < fl.count; k++) stack.appendChild(h('i'));
    return h('div', { class: 'kitty' }, stack);
  }

  // masanın ortası: oynarken el (ilk elde 8'linin yerden gösterdiği kartlar da), el öncesinde yer ve istenecek kartlar
  function centerEl(slots) {
    var g = S.game;
    var fl = g.floor || { count: 0, reveals: [] };
    if (g.phase === 'play' || g.phase === 'trickEnd' || g.phase === 'handEnd') {
      var trick = h('div', { class: 'trick' }, slots);
      if (g.trickNo === 1 && fl.reveals.length) {
        var shown = h('div', { class: 'floor shown' });
        fl.reveals.forEach(function (r) {
          shown.appendChild(h('div', { class: 'fgroup' }, pcard(r.card, 'fromfloor'),
            h('small', { class: 'gold' }, 'Yerden geldi · ' + nm(r.seat))));
        });
        return h('div', { class: 'prep' }, shown, trick);
      }
      return trick;
    }
    var wrap = h('div', { class: 'prep' });
    var l = g.legal;
    if (!(l && l.kind === 'pass')) { var sm = exchangeSummary(); if (sm) wrap.appendChild(sm); }
    if (l && l.kind === 'pass') {
      var gi = activeGiverIdx();
      var gv = l.givers[gi];
      var mine = assignedTo(gv.seat);
      var slotsEl = h('div', { class: 'gslots' });
      for (var q = 0; q < gv.count; q++) {
        var c = mine[q];
        slotsEl.appendChild(c ? pcard(c, 'g' + gi, (function (cc) { return function () { onHandClick(cc); }; })(c)) : h('div', { class: 'pcard empty' }, '?'));
      }
      wrap.appendChild(h('div', { class: 'giverpanel g' + gi },
        h('div', { class: 'gtitle' }, ek(nm(gv.seat), 'abl') + ' ' + gv.count + ' kart iste'),
        slotsEl,
        h('small', null, 'Kartları körlemesine ver; karşılığını hepsi iletildikten sonra alırsın')));
    }
    return wrap;
  }

  // Rıfkı gibi: renk grupları, grup içinde büyükten küçüğe; siyah ve kırmızı gruplar dönüşümlü
  function groupHand(cards) {
    var by = { S: [], H: [], C: [], D: [] };
    cards.forEach(function (c) { by[suitOf(c)].push(c); });
    Object.keys(by).forEach(function (s) { by[s].sort(function (x, y) { return rankOf(y) - rankOf(x); }); });
    function present(list) { return list.filter(function (s) { return by[s].length > 0; }); }
    var blacks = present(['S', 'C']);
    var reds = present(['H', 'D']);
    var blackFirst = blacks.length >= reds.length;
    var first = (blackFirst ? blacks : reds).slice();
    var second = (blackFirst ? reds : blacks).slice();
    var order = [];
    while (first.length || second.length) {
      if (first.length) order.push(first.shift());
      if (second.length) order.push(second.shift());
    }
    return order.map(function (s) { return by[s]; });
  }

  function handEl() {
    var g = S.game;
    var legal = g.legal;
    var kind = legal ? legal.kind : null;
    var wrap = h('div', { class: 'hand' + (kind === 'play' ? ' act-play' : '') });
    var fresh = newCards();
    var hg = groupHand(g.hand), angles = fanAngles(hg.map(function (x) { return x.length; })), ai = 0;
    hg.forEach(function (cards) {
      var grp = h('div', { class: 'suit-group', style: 'min-width: calc(var(--cw) + ' + (cards.length - 1) + ' * var(--cw) * 0.36)' });
      cards.forEach(function (c) {
        var can = false;
        if (kind === 'discard' || kind === 'pass') can = true;
        else if (kind === 'play') can = legal.cards.indexOf(c) >= 0;
        var owner = kind === 'pass' ? passOwner(c) : -1;
        var sel = kind === 'pass' ? owner >= 0 : S.selected.indexOf(c) >= 0;
        var cls = (can ? 'can ' : '') + (kind === 'play' && !can ? 'dim ' : '') + (sel ? 'sel' : '') + (owner >= 0 ? ' g' + owner : '') + (fresh[c] === 'r' ? ' newr' : (fresh[c] ? ' new' : ''));
        var el = cardEl(c, { cls: cls.trim(), onclick: can ? function () { onHandClick(c); } : null });
        el.style.setProperty('--rot', angles[ai++] + 'deg');
        if (owner >= 0 && legal.givers.length > 1) el.setAttribute('data-to', nm(legal.givers[owner].seat).charAt(0).toUpperCase());
        grp.appendChild(el);
      });
      wrap.appendChild(grp);
    });
    return wrap;
  }

  function onHandClick(c) {
    var g = S.game;
    var kind = g.legal && g.legal.kind;
    var i = S.selected.indexOf(c);
    if (kind === 'discard') {
      if (i >= 0) S.selected.splice(i, 1);
      else if (S.selected.length < g.legal.count) S.selected.push(c);
    } else if (kind === 'pass') {
      var own = passOwner(c);
      if (own >= 0) {
        // seçili karta tekrar dokunmak seçimi geri alır ve o verenin ekranına döner
        var gs = g.legal.givers;
        S.assign[gs[own].seat] = assignedTo(gs[own].seat).filter(function (x) { return x !== c; });
        S.active = gs[own].seat;
      } else {
        var gi = activeGiverIdx();
        var gv = g.legal.givers[gi];
        var list = assignedTo(gv.seat);
        if (list.length >= gv.count) { toast(nm(gv.seat) + ' için kartlar tamam; başka veren sekmesine geç'); return; }
        S.assign[gv.seat] = list.concat([c]);
        S.active = null; // dolunca sıradaki eksik vereni otomatik açar
        if (S.assign[gv.seat].length < gv.count) S.active = gv.seat;
      }
    } else if (kind === 'play') {
      if (S.pending) return; // sunucu cevabı gelene kadar ikinci dokunuşu yoksay
      act({ type: 'play', card: c }); // karta dokunmak yeterli
      return;
    }
    render();
  }

  function actionPanel() {
    var g = S.game;
    var l = g.legal;
    var box = h('div', { class: 'actions' });
    if (!l) return box;
    if (l.kind === 'discard') {
      box.appendChild(h('button', {
        class: 'primary',
        disabled: S.selected.length !== l.count,
        onclick: function () { act({ type: 'discard', cards: S.selected.slice() }); },
      }, 'Kartları göm (' + S.selected.length + '/' + l.count + ')'));
    } else if (l.kind === 'trump') {
      SUIT_ORDER.forEach(function (s) {
        var n = g.hand.filter(function (c) { return suitOf(c) === s; }).length;
        box.appendChild(h('button', { class: 'suitbtn' + (isRed(s) ? ' red' : ''), onclick: function () { act({ type: 'trump', suit: s }); } },
          SYM[s], h('small', null, SUIT_NAME[s] + ' · ' + n)));
      });
    } else if (l.kind === 'pass') {
      var cur = activeGiverIdx();
      if (l.givers.length > 1) {
        box.classList.add('multi');
        l.givers.forEach(function (gv, k) {
          var n = assignedTo(gv.seat).length;
          box.appendChild(h('button', {
            class: 'gtab g' + k + (k === cur ? ' active' : '') + (n === gv.count ? ' done' : ''),
            onclick: function () { S.active = gv.seat; render(); },
          }, nm(gv.seat), h('small', null, n + '/' + gv.count)));
        });
      }
      var total = passCards().length;
      box.appendChild(h('button', {
        class: 'primary',
        disabled: total !== l.count,
        onclick: function () { act({ type: 'pass', cards: passCards() }); },
      }, (l.givers.length > 1 ? 'İlet' : 'Kartları ilet') + ' (' + total + '/' + l.count + ')'));
    }
    return box;
  }

  // ---------- pencereler ----------
  function modal(children, extra) {
    return h('div', { class: 'overlay' }, h('div', { class: 'modal' + (extra ? ' ' + extra : '') }, children));
  }

  // Puan cetveli: Rıfkı'nın kâğıt cetveli gibi; 12 el, 4'erli bloklar (her blok bir af ile başlar), hücre = fark + alınan/hedef, 8'li oyuncunun hücresi altın zeminli
  function scoreTable(results, totals) {
    var cls = function (v) { return v > 0 ? 'pos' : (v < 0 ? 'neg' : 'zero'); };
    var rows = [];
    var total = S.game ? S.game.totalHands : 12;
    for (var i = 0; i < total; i++) {
      var r = results[i];
      if (i > 0 && i % 4 === 0) rows.push(h('tr', { class: 'gap' }, h('td', { colspan: 4 })));
      rows.push(h('tr', null, h('th', { class: 'label' }, 'El ' + (i + 1)),
        [0, 1, 2].map(function (s) {
          if (!r) return h('td', { class: 'cell empty' });
          return h('td', { class: 'cell ' + cls(r.diffs[s]) + (r.targets[s] === 8 ? ' dealer' : '') },
            h('b', null, signed(r.diffs[s])), h('small', null, r.tricks[s] + ' / ' + r.targets[s]));
        })));
    }
    return h('table', { class: 'sheet' },
      h('thead', null, h('tr', null, h('th', { class: 'label' }, '3-5-8'), [0, 1, 2].map(function (s) { return h('th', { class: 'player' + (s === S.you ? ' me' : '') }, nm(s)); }))),
      h('tbody', null, rows),
      h('tfoot', null, h('tr', { class: 'grand' }, h('th', { class: 'label' }, 'Toplam'),
        [0, 1, 2].map(function (s) { return h('td', { class: 'cell ' + cls(totals[s]) }, signed(totals[s])); }))));
  }

  function scoreModal() {
    var g = S.game;
    return modal([
      scoreTable(g.results, g.totals),
      h('div', { class: 'legend' }, 'Altın zemin: o elin 8\'lisi · Hücre: fark, altında alınan / hedef'),
      h('div', { class: 'row', style: 'justify-content:center;margin-top:8px' }, h('button', { onclick: function () { S.showScore = false; render(); } }, 'Kapat')),
    ], 'sheet-modal');
  }

  function handEndModal() {
    var g = S.game;
    var r = g.results[g.results.length - 1];
    var rows = [0, 1, 2].map(function (s) {
      return h('tr', null, h('td', null, nm(s)), h('td', null, r.targets[s]), h('td', null, r.tricks[s]),
        h('td', { class: r.diffs[s] > 0 ? 'pos' : (r.diffs[s] < 0 ? 'neg' : '') }, signed(r.diffs[s])),
        h('td', null, signed(g.totals[s])));
    });
    var asks = [];
    if (g.handNo < g.totalHands) {
      [0, 1, 2].forEach(function (s) {
        if (r.diffs[s] > 0) asks.push(nm(s) + ' hedefini ' + r.diffs[s] + ' aştı: ' + r.diffs[s] + ' kart isteyecek.');
      });
    }
    return modal([
      h('h3', null, 'El ' + g.handNo + ' bitti'),
      h('table', null, h('tr', null, h('th', null, ''), h('th', null, 'Hedef'), h('th', null, 'Alınan'), h('th', null, 'Fark'), h('th', null, 'Toplam')), rows),
      asks.length ? h('div', { class: 'muted', style: 'margin-top:8px' }, asks.map(function (t) { return h('div', null, t); })) : null,
      h('div', { class: 'muted', style: 'margin-top:8px' }, g.handNo < g.totalHands ? 'Sonraki el birazdan başlıyor…' : 'Sonuç birazdan açıklanacak…'),
      h('div', { class: 'row', style: 'justify-content:flex-end;margin-top:10px' }, h('button', { class: 'ghost small', onclick: function () { S.showScore = true; render(); } }, 'Tüm puanlar')),
    ]);
  }

  function gameEndModal() {
    var g = S.game;
    var isHost = S.room.host === S.you;
    var order = [0, 1, 2].sort(function (x, y) { return g.totals[y] - g.totals[x] || x - y; });
    var rows = order.map(function (s) {
      var t = g.totals[s];
      var won = t > 0;
      return h('li', { class: won ? 'win' : (t < 0 ? 'lose' : '') },
        h('span', { class: 'ico-result' }, won ? '🏆' : (t < 0 ? '😞' : '😐')),
        h('span', { class: 'who' }, nm(s)),
        h('span', { class: t > 0 ? 'pos' : (t < 0 ? 'neg' : '') }, signed(t)));
    });
    return modal([
      h('h3', null, 'Oyun bitti'),
      h('ol', { class: 'standings' }, rows),
      h('div', { class: 'row', style: 'justify-content:center;margin-top:10px' },
        h('button', { onclick: function () { S.showScore = true; render(); } }, 'Puan cetveli'),
        h('button', { class: 'ghost', onclick: function () { send({ t: 'leave' }); } }, 'Odadan çık'),
        isHost ? h('button', { class: 'primary', onclick: function () { send({ t: 'newGame' }); } }, 'Yeni oyun') : null),
      isHost ? null : h('div', { class: 'muted', style: 'text-align:center;margin-top:8px' }, 'Oda sahibi yeni oyun başlatabilir'),
    ]);
  }

  function logModal() {
    return modal([
      h('h3', null, 'Günlük'),
      h('div', { class: 'logfull' }, S.log.slice().reverse().map(function (e) { return h('div', null, e.text); })),
      h('div', { class: 'row', style: 'justify-content:flex-end;margin-top:10px' }, h('button', { onclick: function () { S.showLog = false; render(); } }, 'Kapat')),
    ]);
  }

  render();
  connect();
})();
