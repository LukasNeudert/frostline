'use strict';
/* THE LAST STOKER — regions: the main long-term goal.
   Regions are listed one under another. Unlock the next one with Steel and Food, then travel there:
   wagons and drills start again from level 1, but everything in the new region produces ×10 more.
   After the seventh region the list starts again as round II, III… with ever bigger numbers — it never ends. */
(function () {
  const FL = window.FL, X = window.FLMeta; if (!FL || !X) return;
  const { $, fmt, toast } = FL;
  const S = () => FL.S, R = () => S().meta.region;
  const REG = [
    { n: 'The Northern Line', ico: '❄️', d: 'Snow, pines and the old viaduct. Where every stoker starts.', tint: null },
    { n: 'The Frozen Plains', bank: ['#e8f7ff', '#6fb4e2'], ico: '🧊', d: 'Endless blue ice. The cold bites, the steel flows.', tint: 'rgba(60,170,255,.34)' },
    { n: 'The Ash Desert', bank: ['#d2bd9c', '#7a6650'], ico: '🏜️', d: 'Grey dunes under an orange sky. Coal burns hot here.', tint: 'rgba(255,120,30,.38)' },
    { n: 'The Dead Cities', bank: ['#e4e8f4', '#8790b2'], ico: '🏚️', d: 'Ruined towers full of old-world scrap.', tint: 'rgba(60,55,80,.48)' },
    { n: 'The White Silence', bank: ['#ffffff', '#c3d1e4'], ico: '🌫️', d: 'A storm that never ends. Only the brave go further.', tint: 'rgba(255,255,255,.34)' },
    { n: 'The Drowned Coast', bank: ['#e6f5ff', '#76a6cc'], ico: '🌊', d: 'Frozen sea and sunken ships along the rails.', tint: 'rgba(10,140,150,.40)' },
    { n: 'The Core of the World', bank: ['#4b3b38', '#1a1212'], ico: '🌋', d: 'Lava under the ice. The rails go on beyond it.', tint: 'rgba(220,40,10,.40)' },
    { n: 'The Crystal Caverns', bank: ['#c9c6ea', '#7d78b8'], ico: '💎', d: 'A frozen cave full of glowing crystals.', tint: 'rgba(140,110,255,.34)' },
    { n: 'The Iron Forest', bank: ['#7a4a35', '#3a2218'], ico: '🌲', d: 'Rusty metal trees and old machines in their roots.', tint: 'rgba(120,80,40,.40)' },
    { n: 'The Aurora Fields', bank: ['#2a8a96', '#0f4a55'], ico: '🌌', d: 'Polar night lit by the northern lights.', tint: 'rgba(40,200,160,.32)' },
    { n: 'The Sky Bridges', bank: ['#e8e8ec', '#9aa0aa'], ico: '🌉', d: 'Stone bridges high above the clouds.', tint: 'rgba(255,210,120,.30)' },
    { n: 'The Glass Lake', bank: ['#5fd6c8', '#1f8f84'], ico: '🧿', d: 'Clear ice with strange lights deep below.', tint: 'rgba(30,200,190,.34)' },
    { n: 'The Lost Spaceport', bank: ['#bdb6c9', '#6e6680'], ico: '🚀', d: 'Old-world rockets asleep under the snow.', tint: 'rgba(120,80,170,.38)' },
    { n: 'The Storm Peaks', bank: ['#4a4f58', '#1d2026'], ico: '⚡', d: 'Black mountains where lightning never stops.', tint: 'rgba(60,110,255,.38)' },
  ];
  const ROMAN = ['', ' II', ' III', ' IV', ' V', ' VI', ' VII', ' VIII', ' IX', ' X'];
  const at = () => (S().meta && R() ? R().at : 0);
  const def = i => REG[i % REG.length];
  const name = i => def(i).n + (Math.floor(i / REG.length) ? (ROMAN[Math.floor(i / REG.length)] || ' ' + (Math.floor(i / REG.length) + 1)) : '');
  /* production ×mb and prices ×cb per region. The next region costs base × cb^(n-1) × 10^dec[n]:
     dec grows faster and faster, so every region takes longer than the one before (measured with a simulated player: region 2 after ~1 h, region 3 after ~2.5 h, region 4 after ~5.5 h; region 5 tuned for ~12 h, later ones estimated) */
  const CFG = { mb: 10, cb: 10, base: 1.2e6, dec: [0, 0, 3.5, 7.5, 10.5, 18.5, 29.5], more: 16 };
  const mult = i => Math.pow(CFG.mb, i);
  const decAt = i => (i < CFG.dec.length ? CFG.dec[i] : CFG.dec[CFG.dec.length - 1] + CFG.more * (i - CFG.dec.length + 1));
  const cost = i => { const v = CFG.base * Math.pow(CFG.cb, i - 1) * Math.pow(10, decAt(i)); return { steel: v, food: Math.round(v * 0.3) }; };   // the crew eats food, so regions ask for less of it
  /* the journey itself takes real time (the train keeps working in the old region meanwhile); gems can shorten it */
  const TRIP_MIN = [0, 15, 45, 90, 180, 300, 480];   // by destination: region 2 = 15 min … region 7 = 8 h
  const tripMs = n => Math.round((window.FLWork ? window.FLWork.trip() : 1) * 60000 * (n < TRIP_MIN.length ? TRIP_MIN[n] : Math.round(480 * Math.pow(1.2, n - TRIP_MIN.length + 1))));
  const trip = () => (S().meta && R() ? R().trip : null);
  const skipGems = () => { const t = trip(); return t ? Math.max(5, Math.ceil((t.until - Date.now()) / 60000)) : 0; };
  const hm = ms => { const m = Math.max(0, Math.ceil(ms / 60000)); return m >= 60 ? Math.floor(m / 60) + ' h ' + (m % 60 ? (m % 60) + ' min' : '') : m + ' min'; };
  const can = c => S().res.steel >= c.steel && S().res.food >= c.food;

  function listHTML() {
    const cur = at(), show = Math.max(cur + 4, REG.length);
    let h = '<button class="x-btn close" data-action="modal-close">✕</button><h2>🗺️ REGIONS</h2>' +
      '<p class="sub">Collect Steel and Food to open the next region. When you travel, wagons and drills start again from level 1 — but everything there produces ×10 more.</p>' + (window.FLDepth ? window.FLDepth.regionExtraHTML() : '') + '<div class="h-sec">🗺️ ALL REGIONS</div><div class="reg-list">';
    for (let i = 0; i < show; i++) {
      const d = def(i), here = i === cur, done = i < cur, next = i === cur + 1;
      h += '<div class="reg-row' + (here ? ' here' : done ? ' done' : next ? ' next' : ' far') + '"><span class="reg-ico">' + d.ico + '</span><div class="flex-1 min-w-0"><b>' + (i + 1) + ' · ' + name(i) + '</b>';
      if (here) h += '<div class="h-note">You are here · production ×' + fmt(mult(i)) + '</div>';
      else if (done) h += '<div class="h-note">✔ Travelled</div>';
      else {
        const c = cost(i), p = next ? Math.min(1, S().res.steel / c.steel, S().res.food / c.food) : 0;
        h += '<div class="h-note">' + d.d + '</div>' + (window.FLMods ? '<div class="h-note rule-note">📜 ' + window.FLMods.rule(i).d + '</div>' : '') + '<div class="h-note">🔩 ' + fmt(c.steel) + ' · 🍖 ' + fmt(c.food) + ' · production ×' + fmt(mult(i)) + '</div>' +
          (next ? '<div class="meter reg-meter"><i style="width:' + Math.round(p * 100) + '%"></i></div>' : '');
      }
      const tr = trip();
      if (next && tr) h += '<div class="h-note trip-note">🚂 On the way · arrives in <span class="cd" data-until="' + tr.until + '"></span></div><div class="meter reg-meter"><i style="width:' + Math.round(100 * (1 - (tr.until - Date.now()) / (tr.until - tr.from))) + '%"></i></div>';
      else if (next) h += '<div class="h-note">⏱️ Journey: ' + hm(tripMs(i)) + '</div>';
      h += '</div>' + (next ? (tr ? '<button class="btn sm gold" data-action="reg-skip">⚡ ARRIVE NOW · 💎 ' + skipGems() + '</button>' : '<button class="btn sm ' + (can(cost(i)) ? 'green' : 'ghost off') + '" data-action="reg-go">TRAVEL</button>') : here ? '<span class="chip gold">🚂 HERE</span>' : '') + '</div>';
    }
    return h + '<div class="reg-row far reg-more"><span class="reg-ico">♾️</span><div class="flex-1 min-w-0"><b>And on and on…</b><div class="h-note">The rails never end. Every new region opens the next one — ×10 production each time, forever.</div></div></div></div>';
  }
  function confirmHTML() {
    const n = at() + 1, d = def(n);
    return '<div class="text-center"><h2>' + d.ico + ' ' + name(n).toUpperCase() + '</h2><p class="sub">' + d.d + '</p>' +
      '<div class="route-box"><div class="rb-col"><small>NOW</small><b>×' + fmt(mult(at())) + '</b><span>production</span></div><div class="rb-arrow">→</div><div class="rb-col on"><small>THERE</small><b>×' + fmt(mult(n)) + '</b><span>production</span></div></div>' +
      (window.FLMods ? '<div class="h-note rule-note">📜 ' + window.FLMods.rule(n).d + '</div>' : '') +
      '<div class="h-note" style="margin:8px 0">⏱️ The journey takes <b>' + hm(tripMs(n)) + '</b>. Until then you keep playing here; the train arrives by itself, even while the game is closed.</div>' +
      '<div class="h-note" style="margin:8px 0">On arrival wagons and drills start again from level 1 and your stores are emptied. You keep your wagons, soldiers, gems, VIP and every legend.</div>' +
      '<div class="flex gap-2 justify-center"><button class="btn ghost" data-action="reg-open">NOT YET</button><button class="btn red" data-action="reg-confirm">🚂 FULL STEAM AHEAD</button></div></div>';
  }
  function depart() {
    const n = at() + 1, c = cost(n), s = S();
    if (trip()) return FL.openModal('regions', listHTML);
    if (!can(c)) return toast('Not enough Steel and Food yet', 'bad');
    s.res.steel -= c.steel; s.res.food -= c.food;
    R().trip = { to: n, from: Date.now(), until: Date.now() + tripMs(n) };
    if (S().meta.stars && tripMs(n) >= 45 * 60000) S().meta.stars.offer = 'trip';
    FL.closeModal(); FL.emit('sfx:depart');
    toast('🚂 The train is on its way to ' + name(n) + '. Arrival in ' + hm(tripMs(n)) + '.', 'good');
    FL.afterChange();
  }
  function travel() {
    const n = at() + 1, s = S();
    R().trip = null;
    R().at = n; R().best = Math.max(R().best || 0, n);
    s.wagons.forEach(w => { w.level = 1; });
    { const k = Math.pow(CFG.cb, n) * (window.FLWork ? window.FLWork.start() : 1); s.res.coal = Math.round(600 * k); s.res.food = Math.round(800 * k); s.res.steel = Math.round(600 * k); }
    FL.emit('region', n);
    FL.closeModal();
    if (window.FLBoom) window.FLBoom.boom(def(n).ico, name(n).toUpperCase() + ' · ×' + fmt(mult(n)), '#7fe9ff');
    toast('🚂 Welcome to ' + name(n) + '! Everything here produces ×' + fmt(mult(n)) + '.', 'good');
    FL.emit('sfx:depart'); FL.renderHeroBar(); FL.afterChange();
  }

  FL.hooks.boot.push(() => {
    const m = S().meta; if (!m) return;
    m.region = Object.assign({ at: 0, best: 0, trip: null }, m.region || {});
  });
  /* the next goal, shown as a chip on the main screen */
  window.FLBarChips = (window.FLBarChips || []).concat([() => {
    if (!S().meta || !R()) return '';
    const tr = trip(); if (tr) return '<button class="live-chip reg-chip ready" data-action="reg-open">🚂 ' + def(tr.to).ico + ' <span class="cd" data-until="' + tr.until + '"></span></button>';
    const c = cost(at() + 1), p = Math.min(1, S().res.steel / c.steel, S().res.food / c.food);
    return '<button class="live-chip reg-chip' + (p >= 1 ? ' ready' : '') + '" data-action="reg-open">' + def(at() + 1).ico + ' ' + (p >= 1 ? 'Travel on!' : 'Next region ' + Math.floor(p * 100) + '%') + '</button>';
  }]);
  Object.assign(FL.ACTIONS, {
    'reg-open': () => FL.openModal('regions', listHTML),
    'reg-go': () => { if (trip()) return; if (!can(cost(at() + 1))) return toast('Not enough Steel and Food yet', 'bad'); FL.openModal('reg-confirm', confirmHTML); },
    'reg-confirm': depart,
    'reg-skip': () => { const t = trip(); if (!t) return; const g = skipGems(); if (S().res.gems < g) return toast('Not enough gems', 'bad'); FL.pay({ gems: g }); t.until = Date.now(); arriveCheck(); },
  });
  /* arrival: checked every second in real time, so it also happens after a long time away */
  function arriveCheck() { const t = trip(); if (t && Date.now() >= t.until && !(FL.ui.battle && !FL.ui.battle.over)) { if (FL.ui.modal && !FL.ui.locked) FL.closeModal(); travel(); } }
  setInterval(() => { if (S() && S().meta && R()) arriveCheck(); }, 1000);
  let acc = 0;
  FL.hooks.tick.push(dt => { acc += dt; if (acc < 1) return; acc = 0; arriveCheck(); if (FL.ui.modal === 'regions') { FL.refreshModal(); document.querySelectorAll('#modal-card .cd').forEach(e => { e.textContent = FL.fmtTime(+e.dataset.until - Date.now()); }); } });
  window.FLRegion = { REG, at, name, k: () => mult(at()), tint: () => def(at()).tint, bank: () => def(at()).bank || null, bg: () => { const i = at() % REG.length; return i ? 'bg_r' + (i + 1) : null; }, mult, cost, CFG, trip, arriveCheck, costK: () => Math.pow(CFG.cb, at()) * (window.FLMods ? window.FLMods.cost() : 1) };
})();
