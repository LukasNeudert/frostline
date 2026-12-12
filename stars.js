'use strict';
/* THE LAST STOKER — the long game on top of regions.
   - Star Workshop: endless permanent upgrades paid with ⭐ Stars. Every level costs ×1.5 more, for ever.
     Stars come from arriving in new regions, the weekly event and finishing all daily missions.
   - Weekly event: a themed week with its own bonus and 🎟️ tickets earned by simply playing; ten reward tiers.
   - Offers at the right moment: a discounted boost right after you arrive somewhere new. */
(function () {
  const FL = window.FL, X = window.FLMeta; if (!FL || !X) return;
  const { $, fmt, toast } = FL;
  const S = () => FL.S, W = () => S().meta.stars;

  /* ======================= STAR WORKSHOP ======================= */
  const NODES = [
    { id: 'prod', ico: '🏭', n: 'Master Furnaces', d: 'Food and Steel +15% per level', base: 3, max: 0 },
    { id: 'drill', ico: '⛏️', n: 'Diamond Bits', d: 'Drills +20% per level', base: 3, max: 0 },
    { id: 'power', ico: '⚔️', n: 'Veteran Corps', d: 'Soldiers +12% power per level', base: 3, max: 0 },
    { id: 'store', ico: '📦', n: 'Deep Vaults', d: 'Storage +50% per level', base: 4, max: 0 },
    { id: 'trip', ico: '🚄', n: 'Express Rails', d: 'Journeys 6% shorter per level (up to 60%)', base: 5, max: 10 },
    { id: 'off', ico: '🌙', n: 'Night Crew', d: 'Train works +1 hour longer while you are away', base: 5, max: 12 },
    { id: 'gold', ico: '✨', n: 'Gold Magnet', d: 'Golden Train comes 6% more often per level (up to 60%)', base: 6, max: 10 },
    { id: 'start', ico: '🎒', n: 'Head Start', d: 'Start every region with more Steel and Food (×4 per level)', base: 4, max: 15 },
    { id: 'cards', ico: '🃏', n: 'Card Sharp', d: 'One more card to pick from', base: 40, max: 2 },
  ];
  const lv = id => (W() && W().lv[id]) || 0;
  const nodeCost = (nd, l) => Math.ceil(nd.base * Math.pow(1.5, l));
  const starsFor = n => 5 * n;   // arriving in region n (0-based) pays 5 × n stars

  function workHTML() {
    const w = W();
    let h = '<button class="x-btn close" data-action="modal-close">✕</button><h2>⭐ STAR WORKSHOP</h2>' +
      '<p class="sub">Permanent upgrades that never end — every level costs more than the last. Stars come from new regions, the weekly event and daily missions.</p>' +
      '<div class="star-bal"><b>⭐ ' + fmt(w.stars) + '</b><small>stars · earned in total ' + fmt(w.total) + '</small></div><div class="dr-list">';
    NODES.forEach(nd => {
      const l = lv(nd.id), max = nd.max && l >= nd.max, c = nodeCost(nd, l), ok = !max && w.stars >= c;
      h += '<div class="dr-row"><span class="dr-ico">' + nd.ico + '</span><div class="flex-1 min-w-0"><b>' + nd.n + ' <span class="dr-lv">Lv ' + l + (nd.max ? ' / ' + nd.max : '') + '</span></b><div class="h-note">' + nd.d + '</div></div>' +
        (max ? '<span class="chip gold">MAX</span>' : '<button class="btn sm ' + (ok ? 'green' : 'ghost off') + '" data-action="star-up" data-id="' + nd.id + '">⭐ ' + fmt(c) + '</button>') + '</div>';
    });
    return h + '</div>';
  }
  function giveStars(n, why) {
    if (!n || !W()) return; W().stars += n; W().total += n;
    toast('⭐ +' + n + ' stars — ' + why, 'good'); FL.afterChange();
  }
  /* what the workshop adds to the rest of the game */
  X.mults.push(k => {
    if (!S().meta || !W()) return 1;
    if (k === 'food' || k === 'steel') return 1 + 0.15 * lv('prod');
    if (k === 'atk' || k === 'wpow') return 1 + 0.12 * lv('power');
    return 1;
  });
  X.heroKs.push(() => (S().meta && W() ? 1 + 0.12 * lv('power') : 1));

  /* ======================= WEEKLY EVENT ======================= */
  const THEMES = [
    { id: 'gold', ico: '✨', n: 'Gold Rush Week', d: 'Golden Train comes 2× more often · Golden Trains give 3× tickets' },
    { id: 'steel', ico: '🔩', n: 'Steel Week', d: 'Steel +50% for the whole week' },
    { id: 'raid', ico: '🏴', n: 'Bandit Hunt', d: 'Expeditions give 3× tickets · Soldiers +25% power' },
    { id: 'drill', ico: '⛏️', n: 'Drill Fever', d: 'Drills ×2 · drill upgrades give 2× tickets' },
  ];
  const TIERS = [
    { t: 40, r: { gems: 40 } }, { t: 120, r: { gems: 60 }, stars: 2 }, { t: 250, r: { gems: 80 }, boost: 'turbo' }, { t: 450, r: { gems: 100 }, stars: 4 },
    { t: 700, r: { gems: 150 }, boost: 'mega' }, { t: 1000, r: { gems: 200 }, stars: 6 }, { t: 1400, r: { gems: 250 }, boost: 'turbo' },
    { t: 1900, r: { gems: 300 }, stars: 10 }, { t: 2500, r: { gems: 400 }, boost: 'mega' }, { t: 3200, r: { gems: 1000 }, stars: 25, skin: true },
  ];
  const WEEK = 7 * 864e5, weekKey = () => Math.floor((Date.now() - 4 * 864e5) / WEEK);   // weeks start on Monday
  const weekEnd = () => (weekKey() + 1) * WEEK + 4 * 864e5;
  const theme = () => THEMES[weekKey() % THEMES.length];
  const dur = ms => { const h = Math.max(0, Math.floor(ms / 36e5)); return h >= 24 ? Math.floor(h / 24) + ' d ' + (h % 24) + ' h' : h + ' h ' + Math.floor((ms % 36e5) / 6e4) + ' min'; };
  const EV = () => S().meta.event;
  function evCheck() {
    const e = EV(); if (!e) return;
    if (e.week !== weekKey()) { e.week = weekKey(); e.tix = 0; e.frac = 0; e.claimed = {}; }
  }
  function tix(n) {
    const e = EV(); if (!e) return; evCheck();
    e.frac += n; const whole = Math.floor(e.frac); if (whole > 0) { e.frac -= whole; e.tix += whole; }
  }
  const boostMs = { turbo: 30 * 60000, mega: 10 * 60000 };
  function eventHTML() {
    evCheck();
    const e = EV(), th = theme();
    let h = '<button class="x-btn close" data-action="modal-close">✕</button><h2>' + th.ico + ' ' + th.n.toUpperCase() + '</h2>' +
      '<p class="sub"><b class="ev-theme">' + th.d + '</b><br><span>Ends in</span> <span class="ev-left">' + dur(weekEnd() - Date.now()) + '</span></p><p class="sub">Earn 🎟️ tickets by simply playing: upgrades, ×2 milestones, expeditions, Golden Trains, drills and daily missions.</p>' +
      '<div class="star-bal"><b>🎟️ ' + fmt(e.tix) + '</b><small>tickets this week</small></div><div class="ev-track">';
    TIERS.forEach((tr, i) => {
      const done = e.tix >= tr.t, got = e.claimed[i];
      const rw = [tr.r.gems ? '💎 ' + tr.r.gems : '', tr.stars ? '⭐ ' + tr.stars : '', tr.boost === 'turbo' ? '🔥 Turbo 30 min' : tr.boost === 'mega' ? '💥 Mega Boom 10 min' : '', tr.skin ? '✨ Golden Bastion look' : ''].filter(Boolean).map(x => '<span>' + x + '</span>').join(' · ');
      h += '<div class="ev-tier' + (got ? ' got' : done ? ' ready' : '') + '"><span class="ev-n">' + (i + 1) + '</span><div class="flex-1 min-w-0"><b>🎟️ ' + fmt(tr.t) + '</b><div class="h-note">' + rw + '</div>' +
        (done ? '' : '<div class="meter"><i style="width:' + Math.round(100 * Math.min(1, e.tix / tr.t)) + '%"></i></div>') + '</div>' +
        (got ? '<span class="chip">✔</span>' : '<button class="btn sm ' + (done ? 'green' : 'ghost off') + '" data-action="ev-claim" data-i="' + i + '">CLAIM</button>') + '</div>';
    });
    return h + '</div>';
  }
  X.mults.push(k => {
    if (!S().meta || !EV()) return 1; const th = theme().id;
    if (k === 'steel' && th === 'steel') return 1.5;
    if ((k === 'atk' || k === 'wpow') && th === 'raid') return 1.25;
    return 1;
  });
  X.heroKs.push(() => (S().meta && EV() && theme().id === 'raid' ? 1.25 : 1));

  /* ======================= OFFERS AT THE RIGHT MOMENT ======================= */
  const OFFERS = {
    arrive: { ico: '🔥', n: 'Fresh Start Pack', d: 'Turbo Boiler for 2 hours — the best way to rush a new region', gems: 250, was: 400, boost: ['turbo', 2 * 3600000] },
    trip: { ico: '🚄', n: 'Fast Lane', d: 'Mega Boom for 30 minutes while the train is on the way', gems: 300, was: 450, boost: ['mega', 30 * 60000] },
  };
  function offerHTML() {
    const o = OFFERS[S().meta.stars.offer]; if (!o) return '';
    return '<div class="text-center"><h2>🎁 SPECIAL OFFER</h2><div class="offer-big"><span>' + o.ico + '</span><b>' + o.n + '</b><small>' + o.d + '</small>' +
      '<div class="offer-price"><s>💎 ' + o.was + '</s> <b>💎 ' + o.gems + '</b></div></div>' +
      '<div class="flex gap-2 justify-center"><button class="btn ghost" data-action="offer-no">NO THANKS</button><button class="btn green" data-action="offer-buy">BUY · 💎 ' + o.gems + '</button></div></div>';
  }

  /* ======================= WIRING ======================= */
  window.FLWork = {
    trip: () => Math.max(0.4, 1 - 0.06 * lv('trip')),
    offH: () => lv('off'),
    gold: () => Math.max(0.4, 1 - 0.06 * lv('gold')) * (S().meta && EV() && theme().id === 'gold' ? 0.5 : 1),
    drill: () => (1 + 0.2 * lv('drill')) * (S().meta && EV() && theme().id === 'drill' ? 2 : 1),
    store: () => 1 + 0.5 * lv('store'),
    start: () => Math.pow(4, lv('start')),
    cards: () => lv('cards'),
    giveStars, NODES, THEMES,
  };
  window.FLBarChips = (window.FLBarChips || []).concat([() => {
    if (!S().meta || !EV() || !(S().meta.tut && S().meta.tut.done)) return '';
    evCheck();
    const e = EV(), ready = TIERS.some((tr, i) => e.tix >= tr.t && !e.claimed[i]), next = TIERS.findIndex((tr, i) => !e.claimed[i]);
    return '<button class="live-chip ev-chip' + (ready ? ' ready' : '') + '" data-action="ev-open">' + theme().ico + ' ' + (next < 0 ? '✔' : (next + 1) + '/10') + '</button>';
  }]);
  FL.hooks.boot.push(() => {
    const m = S().meta; if (!m) return;
    m.stars = Object.assign({ stars: 0, total: 0, lv: {}, offer: null }, m.stars || {});
    m.event = Object.assign({ week: -1, tix: 0, frac: 0, claimed: {} }, m.event || {});
    evCheck();
  });
  FL.hooks.emit.push((type, n) => {
    if (!S().meta || !W()) return;
    const th = theme().id;
    if (type === 'wagonUp') tix((n || 1) / 10);
    else if (type === 'drillUp') tix((n || 1) / 5 * (th === 'drill' ? 2 : 1));
    else if (type === 'milestone') tix(5);
    else if (type === 'raidWin') tix(th === 'raid' ? 9 : 3);
    else if (type === 'golden') tix(th === 'gold' ? 30 : 10);
    else if (type === 'chest') tix(2);
    else if (type === 'region') { const at = window.FLRegion ? window.FLRegion.at() : 1; giveStars(starsFor(at), 'new region'); tix(50); W().offer = 'arrive'; }
  });
  let acc = 0;
  FL.hooks.tick.push(dt => {
    acc += dt; if (acc < 1) return; acc = 0;
    if (!S().meta || !W()) return;
    const free = !FL.ui.modal && !(FL.ui.battle && !FL.ui.battle.over);
    if (free && W().offer) FL.openModal('offer', offerHTML);
    if (FL.ui.modal === 'event') { const el = document.querySelector('#modal-card .ev-left'); if (el) el.textContent = dur(weekEnd() - Date.now()); }
  });
  Object.assign(FL.ACTIONS, {
    'work-open': () => FL.openModal('work', workHTML),
    'star-up': el => { const nd = NODES.find(x => x.id === el.dataset.id); if (!nd) return; const l = lv(nd.id), c = nodeCost(nd, l); if ((nd.max && l >= nd.max) || W().stars < c) return toast('Not enough stars', 'bad'); W().stars -= c; W().lv[nd.id] = l + 1; FL.emit('sfx:unlock'); if (window.FLBoom) window.FLBoom.boom(nd.ico, nd.n.toUpperCase() + ' · LV ' + (l + 1), '#ffd24a'); FL.refreshModal(); FL.afterChange(); },
    'ev-open': () => FL.openModal('event', eventHTML),
    'ev-claim': el => {
      const i = +el.dataset.i, tr = TIERS[i], e = EV(); if (!tr || e.claimed[i] || e.tix < tr.t) return;
      e.claimed[i] = 1; if (tr.r.gems) FL.gain({ gems: tr.r.gems });
      if (tr.stars) giveStars(tr.stars, 'weekly event');
      if (tr.boost) { const b = S().meta.boom; if (b) b.t[tr.boost] = Math.max(Date.now(), b.t[tr.boost] || 0) + boostMs[tr.boost]; }
      if (tr.skin) { const m = S().meta; m.skins = m.skins || {}; m.skins.gold = 1; }
      FL.emit('sfx:claim'); FL.refreshModal(); FL.afterChange();
    },
    'offer-no': () => { W().offer = null; FL.closeModal(); },
    'offer-buy': () => { const o = OFFERS[W().offer]; if (!o) return FL.closeModal(); if (S().res.gems < o.gems) { W().offer = null; FL.closeModal(); return FL.ACTIONS['vip-open'](); } FL.pay({ gems: o.gems }); const b = S().meta.boom; if (b) b.t[o.boost[0]] = Math.max(Date.now(), b.t[o.boost[0]] || 0) + o.boost[1]; W().offer = null; FL.closeModal(); if (window.FLBoom) window.FLBoom.boom(o.ico, o.n.toUpperCase(), '#ff8a3c'); FL.afterChange(); },
  });
  /* the mission bonus also pays a few stars */
  const mb = FL.ACTIONS['mis-bonus'];
  if (mb) FL.ACTIONS['mis-bonus'] = el => { const d = S().meta.depth, before = d && d.bonusClaimed; mb(el); if (d && !before && d.bonusClaimed) giveStars(3, 'all daily missions'); };
  const mc = FL.ACTIONS['mis-claim'];
  if (mc) FL.ACTIONS['mis-claim'] = el => { const d = S().meta.depth, m = d && d.mis[+el.dataset.i], was = m && m.claimed; mc(el); if (m && !was && m.claimed) tix(10); };
})();
