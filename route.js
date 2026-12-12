'use strict';
/* THE LAST STOKER — the main loop.
   - New Line: when progress slows down, send the train down a new line. Stage and wagon levels start again from 1,
     but every Ember earned gives +10% production and +5% power forever, so each run climbs faster and higher.
   - Auto-raid: once unlocked, the train clears stages by itself whenever the squad clearly outclasses them. */
(function () {
  const FL = window.FL, X = window.FLMeta; if (!FL || !X) return;
  const { $, now, fmt, toast } = FL;
  const S = () => FL.S, R = () => S().meta.route;
  const MIN = 10;
  const LINES = ['The Northern Line', 'The Iron Coast', 'The Frozen Steppe', 'The Dead Cities', 'The Ash Desert', 'The White Silence', 'The Drowned Coast', 'The Core Line'];
  const ROMAN = ['', ' II', ' III', ' IV', ' V', ' VI', ' VII', ' VIII', ' IX', ' X'];
  const lineName = n => { const i = Math.floor(n / LINES.length); return LINES[n % LINES.length] + (i === 0 ? '' : ROMAN[i] || ' ' + (i + 1)); };
  /* Embers for the current run: grows quickly with the stage you reached */
  const gainAt = st => (st < MIN ? 0 : Math.floor(Math.pow(st - MIN + 1, 1.6)));
  const gainNow = () => Math.floor(gainAt(S().stage) * X.mult('ember'));
  const prodK = e => 1 + 0.10 * e, powK = e => 1 + 0.05 * e;

  X.mults.push(k => {
    const r = S().meta && R(); if (!r || !r.embers) return 1;
    if (k === 'food' || k === 'steel') return prodK(r.embers);
    if (k === 'atk' || k === 'wpow') return powK(r.embers);
    return 1;
  });
  X.heroKs.push(() => { const r = S().meta && R(); return r && r.embers ? powK(r.embers) : 1; });

  function routeHTML() {
    const r = R(), g = gainNow(), e2 = r.embers + g, ok = g > 0;
    return '<button class="x-btn close" data-action="modal-close">✕</button><h2>🔥 NEW LINE</h2>' +
      '<p class="sub">Your train is on <b>' + lineName(r.runs) + '</b>, stage ' + S().stage + '. Send it down a new line: the stage and every wagon start again from level 1 — but the Embers you carry make the whole climb faster.</p>' +
      '<div class="route-box"><div class="rb-col"><small>EMBERS NOW</small><b>🔥 ' + fmt(r.embers) + '</b><span>+' + fmt(r.embers * 10) + '% production</span></div>' +
      '<div class="rb-arrow">→</div><div class="rb-col on"><small>AFTER THE RESTART</small><b>🔥 ' + fmt(e2) + '</b><span>+' + fmt(e2 * 10) + '% production · +' + fmt(e2 * 5) + '% power</span></div></div>' +
      '<div class="h-note" style="margin:8px 0">You keep: heroes, gear, research, relics, clan, Bastion, codes and every endgame record. You lose: stage, wagon levels and stored resources.</div>' +
      (ok ? '<button class="btn wide red" data-action="route-go">🔥 START ' + lineName(r.runs + 1).toUpperCase() + ' · +' + fmt(g) + ' EMBERS</button>'
        : '<div class="btn ghost wide off">REACH STAGE ' + MIN + ' TO EARN EMBERS</div>') +
      '<div class="h-note" style="margin-top:8px">Tip: restart when stages stop falling. The further you get, the more Embers: stage 15 gives ' + gainAt(15) + ', stage 20 gives ' + gainAt(20) + ', stage 30 gives ' + gainAt(30) + '.</div>' +
      (r.runs ? '<div class="h-note">Lines travelled: <b>' + r.runs + '</b> · best stage: <b>' + r.best + '</b></div>' : '') +
      (window.FLLegend && window.FLLegend.next() ? (g2 => { const p = g2.prog(); return '<div class="legend-next"><img src="' + g2.img + '" alt=""><div class="flex-1 min-w-0"><b>Next legendary locomotive: ' + g2.n + '</b><div class="h-note">' + g2.goal + ' · ' + Math.min(p[0], p[1]) + ' / ' + p[1] + ' · ' + g2.fx + '</div></div></div>'; })(window.FLLegend.next()) : '');
  }
  function restart() {
    const r = R(), s = S(), g = gainNow(); if (g <= 0) return;
    r.embers += g; r.best = Math.max(r.best, s.stage); r.runs++; r.lastAt = now();
    s.stage = 1; s.wagons.forEach(w => { w.level = 1; });
    s.res.coal = 600; s.res.food = 800; s.res.steel = 600; s.morale = 100; s.unrest = 0; s.mutiny = null;
    FL.closeModal();
    toast('🔥 ' + lineName(r.runs) + '! +' + g + ' Embers — production +' + fmt(r.embers * 10) + '% from now on', 'good');
    if (window.FLLive) window.FLLive.broadcast('A whistle in the dark: ' + (s.meta.name || 'the Commander') + ' turned the train onto ' + lineName(r.runs) + ' with ' + r.embers + ' Embers in the firebox.', 'event');
    FL.emit('newLine'); FL.emit('sfx:unlock'); FL.shake(true); FL.renderHeroBar(); FL.afterChange();
  }
  window.FLBarChips = (window.FLBarChips || []).concat([() => {
    return ''; /* New Line is replaced by Regions */
    const r = S().meta && R(); if (!r) return '';
    const g = gainNow();
    if (!g && !r.embers) return '';
    return '<button class="live-chip' + (g >= Math.max(5, r.embers * 0.25) ? ' route-hot' : '') + '" data-action="route-open">🔥 ' + (g ? 'New Line +' + fmt(g) : fmt(r.embers) + ' Embers') + '</button>';
  }]);

  /* ---------- auto-raid ---------- */
  const autoOpen = () => S().stage >= 4 || R().runs > 0;
  let acc = 0;
  FL.hooks.tick.push(dt => {
    const r = S().meta && R(); if (!r) return;
    acc += dt; if (acc < 6) return; acc = 0;
    if (!r.auto || !autoOpen() || FL.ui.modal || FL.ui.battle && !FL.ui.battle.over) return;
    if (FL.autoClear()) r.autoClears = (r.autoClears || 0) + 1;
  });
  let sig = '', told = false;
  FL.hooks.hud.push(() => {
    const r = S().meta && R(); if (!r || told || true) return;
    if (r.runs || r.toldLine) { told = true; return; }
    if (gainNow() >= 1) { told = true; r.toldLine = 1; toast('🔥 NEW LINE unlocked! Tap the fiery button at the top: restart for Embers and climb much faster', 'good'); FL.emit('sfx:unlock'); }
  });
  FL.hooks.hud.push(() => {
    const r = S().meta && R(); if (!r) return;
    let b = $('#auto-raid');
    const btn = $('#raid-btn'); if (!btn) return;
    if (!b) { b = document.createElement('button'); b.id = 'auto-raid'; b.className = 'auto-pill'; b.dataset.action = 'auto-raid'; document.body.appendChild(b); }
    { const rc = btn.getBoundingClientRect(); b.style.left = Math.round(rc.left - (b.offsetWidth || 110) - 8) + 'px'; b.style.top = Math.round(rc.top + rc.height / 2 - 15) + 'px'; }   /* to the left of the button, clear of the stage badge */
    const show = autoOpen(), strong = FL.battlePower() >= FL.D.stage(S().stage).power * 1.1;
    const s2 = show + '|' + r.auto + '|' + strong;
    if (s2 === sig) return; sig = s2;
    b.hidden = !show; b.classList.toggle('on', !!r.auto); b.classList.toggle('idle', !!r.auto && !strong);
    b.textContent = r.auto ? (strong ? 'AUTO ⚔️ ON' : 'AUTO · WAITING') : 'AUTO OFF';
    b.title = r.auto ? 'Auto-raid clears stages by itself while your squad is clearly stronger. Click to switch off.' : 'Switch on auto-raid: the train clears stages by itself whenever your squad clearly outclasses them.';
  });

  FL.hooks.boot.push(() => {
    const m = S().meta; if (!m) return;
    m.route = Object.assign({ embers: 0, runs: 0, best: 0, auto: false, lastAt: 0, autoClears: 0 }, m.route || {});
  });
  Object.assign(FL.ACTIONS, {
    'route-open': () => FL.openModal('route', routeHTML),
    'route-go': restart,
    'auto-raid': () => { const r = R(); r.auto = !r.auto; sig = ''; toast(r.auto ? '⚔️ Auto-raid ON — stages fall on their own while you are clearly stronger' : 'Auto-raid OFF', 'good'); FL.save(); },
  });
  window.FLRoute = { gainAt, gainNow, lineName };
})();
