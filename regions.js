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
    { n: 'The Core of the World', bank: ['#4b3b38', '#1a1212'], ico: '🌋', d: 'Lava under the ice. The last stop — for now.', tint: 'rgba(220,40,10,.40)' },
  ];
  const ROMAN = ['', ' II', ' III', ' IV', ' V', ' VI', ' VII', ' VIII', ' IX', ' X'];
  const at = () => (S().meta && R() ? R().at : 0);
  const def = i => REG[i % REG.length];
  const name = i => def(i).n + (Math.floor(i / REG.length) ? (ROMAN[Math.floor(i / REG.length)] || ' ' + (Math.floor(i / REG.length) + 1)) : '');
  const CFG = { mb: 10, cb: 5, base: 5e6, cg: 20 };   // production ×mb and prices ×cb per region; the next region costs base × cg^(n-1)
  const mult = i => Math.pow(CFG.mb, i);
  const cost = i => { const v = CFG.base * Math.pow(CFG.cg, i - 1); return { steel: v, food: v }; };
  const can = c => S().res.steel >= c.steel && S().res.food >= c.food;

  function listHTML() {
    const cur = at(), show = Math.max(cur + 3, REG.length);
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
      h += '</div>' + (next ? '<button class="btn sm ' + (can(cost(i)) ? 'green' : 'ghost off') + '" data-action="reg-go">TRAVEL</button>' : here ? '<span class="chip gold">🚂 HERE</span>' : '') + '</div>';
    }
    return h + '</div>';
  }
  function confirmHTML() {
    const n = at() + 1, d = def(n);
    return '<div class="text-center"><h2>' + d.ico + ' ' + name(n).toUpperCase() + '</h2><p class="sub">' + d.d + '</p>' +
      '<div class="route-box"><div class="rb-col"><small>NOW</small><b>×' + fmt(mult(at())) + '</b><span>production</span></div><div class="rb-arrow">→</div><div class="rb-col on"><small>THERE</small><b>×' + fmt(mult(n)) + '</b><span>production</span></div></div>' +
      (window.FLMods ? '<div class="h-note rule-note">📜 ' + window.FLMods.rule(n).d + '</div>' : '') +
      '<div class="h-note" style="margin:8px 0">Wagons and drills start again from level 1 and your stores are emptied. You keep your wagons, soldiers, gems, VIP and every legend.</div>' +
      '<div class="flex gap-2 justify-center"><button class="btn ghost" data-action="reg-open">NOT YET</button><button class="btn red" data-action="reg-confirm">🚂 FULL STEAM AHEAD</button></div></div>';
  }
  function travel() {
    const n = at() + 1, c = cost(n), s = S();
    if (!can(c)) return toast('Not enough Steel and Food yet', 'bad');
    R().at = n; R().best = Math.max(R().best || 0, n);
    s.wagons.forEach(w => { w.level = 1; });
    s.res.coal = 600; s.res.food = 800; s.res.steel = 600;
    FL.emit('region', n);
    FL.closeModal();
    if (window.FLBoom) window.FLBoom.boom(def(n).ico, name(n).toUpperCase() + ' · ×' + fmt(mult(n)), '#7fe9ff');
    toast('🚂 Welcome to ' + name(n) + '! Everything here produces ×' + fmt(mult(n)) + '.', 'good');
    FL.emit('sfx:depart'); FL.renderHeroBar(); FL.afterChange();
  }

  FL.hooks.boot.push(() => {
    const m = S().meta; if (!m) return;
    m.region = Object.assign({ at: 0, best: 0 }, m.region || {});
  });
  /* the next goal, shown as a chip on the main screen */
  window.FLBarChips = (window.FLBarChips || []).concat([() => {
    if (!S().meta || !R()) return '';
    const c = cost(at() + 1), p = Math.min(1, S().res.steel / c.steel, S().res.food / c.food);
    return '<button class="live-chip reg-chip' + (p >= 1 ? ' ready' : '') + '" data-action="reg-open">' + def(at() + 1).ico + ' ' + (p >= 1 ? 'Travel on!' : 'Next region ' + Math.floor(p * 100) + '%') + '</button>';
  }]);
  Object.assign(FL.ACTIONS, {
    'reg-open': () => FL.openModal('regions', listHTML),
    'reg-go': () => { if (!can(cost(at() + 1))) return toast('Not enough Steel and Food yet', 'bad'); FL.openModal('reg-confirm', confirmHTML); },
    'reg-confirm': travel,
  });
  let acc = 0;
  FL.hooks.tick.push(dt => { acc += dt; if (acc < 1) return; acc = 0; if (FL.ui.modal === 'regions') FL.refreshModal(); });
  window.FLRegion = { REG, at, name, k: () => mult(at()), tint: () => def(at()).tint, bank: () => def(at()).bank || null, bg: () => { const i = at() % REG.length; return i ? 'bg_r' + (i + 1) : null; }, mult, cost, CFG, costK: () => Math.pow(CFG.cb, at()) * (window.FLMods ? window.FLMods.cost() : 1) };
})();
