'use strict';
/* THE LAST STOKER — meta layer, part 1:
   Commander profile hub, lifetime stats, inventory items, achievements with titles, and the codex.
   Talks to the game only through window.FL (see the bottom of game.js). */
(function () {
  const FL = window.FL, { D, HERO, $, $$, now, fmt, fmtTime, toast, floatText, shake, clamp } = FL;
  const S = () => FL.S, M = () => FL.S.meta;
  const DAY = 86400000;
  const dayKey = t => { const d = new Date(t || now()); return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate(); };
  const stageK = () => 1 + 0.2 * (S().stage - 1);

  /* ======================= STATE ======================= */
  const DEFAULTS = () => ({
    v: 1, name: 'Commander', title: '', skin: null, skins: {}, shieldUntil: 0, playSec: 0,
    stats: {}, seen: {}, inv: { speed5: 2, speed60: 0, resChest: 1, shield: 1, fuel: 2, shard: 0, rareCrate: 0 },
    ach: {}, codex: {}, pass: null, clan: null,
  });
  FL.hooks.boot.push(() => {
    const st = S(), old = st.meta || {}, d = DEFAULTS();
    st.meta = Object.assign(d, old);
    st.meta.inv = Object.assign(DEFAULTS().inv, old.inv);
    ['stats', 'seen', 'ach', 'codex', 'skins'].forEach(k => { st.meta[k] = Object.assign({}, old[k]); });
  });
  FL.hooks.emit.push((type, n) => {
    const m = M(); if (!m) return;
    if (type.indexOf('sfx:') === 0 || type.indexOf('side:') === 0) return;
    if (type.indexOf('seen:') === 0) { m.seen[type.slice(5)] = 1; return; }
    m.stats[type] = (m.stats[type] || 0) + n;
  });
  FL.hooks.tick.push(dt => {
    const m = M(), r = FL.rates();
    m.playSec += dt;
    m.stats.steel = (m.stats.steel || 0) + r.steel * dt;
    m.stats.food = (m.stats.food || 0) + r.food * dt;
  });
  const stat = k => M().stats[k] || 0;

  /* ======================= REWARDS (shared by every meta system) ======================= */
  function grantLegend() {
    const st = S(), ssr = D.HEROES.filter(h => h.rarity === 'SSR'), miss = ssr.find(h => !st.heroes[h.id]);
    if (miss) { st.heroes[miss.id] = { level: 1, stars: D.RARITY.SSR.stars, shards: 0 }; toast('🎉 Legendary hero unlocked: ' + miss.name + ' the ' + miss.title + '!', 'good'); FL.addChat('SYSTEM', 'Commander unlocked the legendary ' + miss.name + '!', 'sys'); }
    else { st.heroes[ssr[0].id].shards += 60; toast('All legendary heroes owned — +60 shards for ' + ssr[0].name, 'good'); }
    FL.renderHeroBar();
  }
  function grant(r, x, y) {
    const res = {}; ['gems', 'coal', 'food', 'steel', 'scrap'].forEach(k => { if (r[k]) res[k] = r[k]; });
    FL.gain(res, x, y);
    if (r.items) for (const id in r.items) invAdd(id, r.items[id]);
    if (r.coins && M().clan) M().clan.coins += r.coins;
    if (r.skin) { M().skins[r.skin] = 1; M().skin = r.skin; toast('🎨 New train skin unlocked: Golden Bastion', 'good'); }
    if (r.hero) grantLegend();
    if (r.title) toast('🏅 New title unlocked: ' + r.title, 'good');
  }
  function rewardChips(r) {
    let h = '';
    ['gems', 'coal', 'food', 'steel', 'scrap'].forEach(k => { if (r[k]) h += '<span class="chip">' + D.RES[k].icon + ' ' + fmt(r[k]) + '</span>'; });
    if (r.coins) h += '<span class="chip">🪙 ' + r.coins + '</span>';
    if (r.items) for (const id in r.items) h += '<span class="chip" title="' + ITEMS[id].name + '">' + ITEMS[id].icon + ' ×' + r.items[id] + '</span>';
    if (r.skin) h += '<span class="chip gold">🎨 Skin</span>';
    if (r.hero) h += '<span class="chip gold">🦸 Legendary</span>';
    if (r.title) h += '<span class="chip gold">🏅 ' + r.title + '</span>';
    return h;
  }

  /* ======================= INVENTORY ======================= */
  const speedUse = (ms, label) => n => {
    let used = 0, what = null;
    for (let i = 0; i < n; i++) { const w = FL.speedUp(ms); if (!w) break; what = w; used++; }
    if (!used) { toast('Nothing to speed up — start a research, a map expedition or wait for a chest', 'bad'); return 0; }
    toast('⏩ ' + label + ' ×' + used + ' used on the ' + what, 'good'); return used;
  };
  const ITEMS = {
    speed1: { icon: '⏩', name: 'Speed-Up · 1 min', cat: 'speed', desc: 'Cuts 1 minute off the running research, map expedition or supply chest.', use: speedUse(60000, 'Speed-Up 1 min'), multi: true },
    speed5: { icon: '⏩', name: 'Speed-Up · 5 min', cat: 'speed', desc: 'Cuts 5 minutes off the running research, map expedition or supply chest.', use: speedUse(300000, 'Speed-Up 5 min'), multi: true },
    speed15: { icon: '⏩', name: 'Speed-Up · 15 min', cat: 'speed', desc: 'Cuts 15 minutes off the running research, map expedition or supply chest.', use: speedUse(900000, 'Speed-Up 15 min'), multi: true },
    speed30: { icon: '⏩', name: 'Speed-Up · 30 min', cat: 'speed', desc: 'Cuts 30 minutes off the running research, map expedition or supply chest.', use: speedUse(1800000, 'Speed-Up 30 min'), multi: true },
    speed60: { icon: '⏭️', name: 'Speed-Up · 1 hour', cat: 'speed', desc: 'Cuts a full hour off the running research, map expedition or supply chest.', use: speedUse(3600000, 'Speed-Up 1 h'), multi: true },
    resChest: { icon: '🎁', name: 'Resource Choice Chest', cat: 'chest', desc: 'Open it and choose Coal, Food or Steel. Scales with your Expedition stage.', choose: 'res' },
    rareCrate: { icon: '🧰', name: 'Rare Supply Crate', cat: 'chest', desc: 'Guaranteed Epic or Legendary hero pull.', use: n => {
      let c = 0; for (let i = 0; i < n; i++) { const r = FL.rollOne(true); toast('🧰 ' + r.h.name + (r.isNew ? ' — NEW HERO!' : ' +' + r.n + ' shards'), 'good'); c++; }
      FL.renderHeroBar(); return c;
    }, multi: true },
    shard: { icon: '🔷', name: 'Universal Hero Shard', cat: 'hero', desc: 'Give it to any hero you own. Shards are used to Ascend heroes.', choose: 'hero', multi: true },
    ticket: { icon: '🎟️', name: 'Recruit Ticket', cat: 'hero', desc: 'One free Supply Crate in the Recruit tavern.', use: () => { FL.ACTIONS['recruit-open'](); return 0; }, label: 'OPEN TAVERN' },
    shield: { icon: '🛡️', name: 'Peace Shield · 30 min', cat: 'util', desc: 'No wagon breakdowns and no morale loss for 30 minutes. Stacks in duration.', use: n => {
      M().shieldUntil = Math.max(now(), M().shieldUntil) + n * 1800000; toast('🛡️ Peace Shield active for ' + fmtTime(M().shieldUntil - now()), 'good'); return n;
    }, multi: true },
    fuel: { icon: '🛢️', name: 'Fuel Canister', cat: 'util', desc: 'Instant coal for the boiler. Scales with your Expedition stage.', use: n => { FL.gain({ coal: Math.round(500 * stageK()) * n }, FL.ui.mx, FL.ui.my - 20); return n; }, multi: true },
  };
  const CATS = [['all', 'All'], ['speed', '⏩ Speed-Ups'], ['chest', '🎁 Chests'], ['hero', '🦸 Heroes'], ['util', '🛡️ Utility']];
  const invCount = id => (id === 'speed1' ? S().tech.tokens : id === 'ticket' ? S().tickets : M().inv[id] || 0);
  function invAdd(id, n) {
    if (id === 'speed1') S().tech.tokens += n; else if (id === 'ticket') S().tickets += n; else M().inv[id] = (M().inv[id] || 0) + n;
  }
  function inventoryHTML() {
    const ui = FL.ui, cat = ui.invCat || 'all';
    if (ui.invPick) return invPickHTML();
    let h = '<div class="sub-tabs">' + CATS.map(c => '<button class="sub-tab ' + (c[0] === cat ? 'on' : '') + '" data-action="inv-cat" data-v="' + c[0] + '">' + c[1] + '</button>').join('') + '</div><div class="inv-grid">';
    Object.keys(ITEMS).filter(id => cat === 'all' || ITEMS[id].cat === cat).forEach(id => {
      const it = ITEMS[id], n = invCount(id);
      h += '<div class="inv-card' + (n ? '' : ' empty') + '"><div class="inv-ico">' + it.icon + '<b>×' + n + '</b></div><div class="inv-txt"><b>' + it.name + '</b><p>' + it.desc + '</p>' +
        '<div class="flex gap-2">' + (n ? '<button class="btn sm green" data-action="inv-use" data-id="' + id + '" data-n="1">' + (it.label || 'USE') + '</button>' +
          (it.multi && n > 1 ? '<button class="btn sm ghost" data-action="inv-use" data-id="' + id + '" data-n="' + Math.min(10, n) + '">USE ×' + Math.min(10, n) + '</button>' : '') : '<span class="inv-none">None in the backpack</span>') + '</div></div></div>';
    });
    h += '</div>';
    const sh = Object.keys(S().heroes).map(id => '<span class="chip">' + HERO[id].clsIcon + ' ' + HERO[id].name + ' · ' + S().heroes[id].shards + ' / ' + D.ascendCost(S().heroes[id].stars) + '</span>').join(' ');
    return h + '<div class="h-sec">HERO SHARDS</div><div class="inv-shards">' + sh + '</div>' +
      (M().shieldUntil > now() ? '<div class="h-note" style="margin-top:8px">🛡️ Peace Shield active: <span class="cd" data-until="' + M().shieldUntil + '"></span></div>' : '');
  }
  function invPickHTML() {
    const p = FL.ui.invPick, back = '<button class="btn sm ghost" data-action="inv-back">‹ BACK TO BACKPACK</button>';
    if (p.kind === 'res') {
      const k = stageK(), opts = [['coal', 500], ['food', 1000], ['steel', 800]];
      return back + '<h3 class="hub-h3">🎁 Choose what the chest contains</h3><div class="pick-row">' + opts.map(o =>
        '<button class="pick-card" data-action="inv-pick" data-v="' + o[0] + '"><span>' + D.RES[o[0]].icon + '</span><b>+' + fmt(Math.round(o[1] * k)) + '</b><small>' + D.RES[o[0]].name + '</small></button>').join('') + '</div>';
    }
    return back + '<h3 class="hub-h3">🔷 Give ' + p.n + ' shard' + (p.n > 1 ? 's' : '') + ' to…</h3><div class="roster" style="grid-template-columns:repeat(8,1fr)">' + Object.keys(S().heroes).map(id =>
      '<button class="roster-item rar-' + HERO[id].rarity + '" data-action="inv-pick" data-v="' + id + '" title="' + HERO[id].name + '"><canvas width="128" height="128" data-portrait="' + id + '"></canvas><em>' + S().heroes[id].shards + ' / ' + D.ascendCost(S().heroes[id].stars) + '</em></button>').join('') + '</div>';
  }
  function invUse(id, n) {
    const it = ITEMS[id]; n = Math.min(n, invCount(id));
    if (!it || !n) return toast('You have none of those', 'bad');
    if (it.choose) { FL.ui.invPick = { id, n: it.choose === 'res' ? 1 : n, kind: it.choose }; return refreshHub(); }
    const used = it.use(n);
    if (used) { invAdd(id, -used); shake(); }
    FL.afterChange(); if (FL.ui.modal === 'hub') refreshHub();
  }
  function invPick(v) {
    const p = FL.ui.invPick; if (!p) return;
    if (p.kind === 'res') { const amt = { coal: 500, food: 1000, steel: 800 }[v], g = {}; g[v] = Math.round(amt * stageK()); FL.gain(g, FL.ui.mx, FL.ui.my - 20); invAdd(p.id, -1); }
    else { S().heroes[v].shards += p.n; invAdd(p.id, -p.n); toast('🔷 ' + HERO[v].name + ' received ' + p.n + ' shard' + (p.n > 1 ? 's' : ''), 'good'); FL.renderHeroBar(); }
    FL.ui.invPick = null; shake(); FL.afterChange(); refreshHub();
  }

  /* ======================= ACHIEVEMENTS & TITLES ======================= */
  const sumLv = () => Object.keys(S().heroes).reduce((a, id) => a + S().heroes[id].level, 0);
  const ACH = [
    { id: 'wagons', icon: '🚃', name: 'Rolling City', what: 'wagons coupled to the train', val: () => S().wagons.length, tiers: [5, 8, 15], title: 'Master Builder' },
    { id: 'loco', icon: '🚂', name: 'Heart of the Bastion', what: 'Locomotive level', val: () => FL.wLvl('engine'), tiers: [5, 10, 20], title: 'Chief Engineer' },
    { id: 'steel', icon: '🔩', name: 'Steel Baron', what: 'steel produced', val: () => stat('steel'), tiers: [10000, 100000, 1000000], title: 'Steel Baron' },
    { id: 'food', icon: '🍖', name: 'Breadbasket', what: 'food produced', val: () => stat('food'), tiers: [10000, 100000, 1000000], title: 'The Provider' },
    { id: 'raids', icon: '⚔️', name: 'Raid Veteran', what: 'expeditions won', val: () => stat('raidWin'), tiers: [5, 25, 100], title: 'Warlord' },
    { id: 'boss', icon: '👑', name: 'Boss Slayer', what: 'bosses defeated', val: () => stat('bossWin'), tiers: [1, 10, 50], title: 'Boss Slayer' },
    { id: 'stage', icon: '🚩', name: 'Deep Into the White', what: 'expedition stage reached', val: () => S().stage, tiers: [5, 15, 30], title: 'Pathfinder' },
    { id: 'heroes', icon: '🦸', name: 'Legend Collector', what: 'heroes unlocked', val: () => Object.keys(S().heroes).length, tiers: [5, 6, D.HEROES.length], title: 'Legend Collector' },
    { id: 'heroLv', icon: '⭐', name: 'Drill Sergeant', what: 'total hero levels', val: sumLv, tiers: [20, 60, 150], title: 'Drill Sergeant' },
    { id: 'upgrades', icon: '⬆️', name: 'Grease Monkey', what: 'wagon upgrades', val: () => stat('upgrade'), tiers: [10, 50, 150], title: 'Chief Mechanic' },
    { id: 'research', icon: '🔬', name: 'Bright Minds', what: 'researches completed', val: () => stat('research'), tiers: [3, 10, 25], title: 'The Professor' },
    { id: 'fuse', icon: '🔥', name: 'Master Smith', what: 'gear pieces fused', val: () => stat('fuse'), tiers: [3, 10, 30], title: 'Master Smith' },
    { id: 'regions', icon: '🌍', name: 'Rail Baron', what: 'regions reached', val: () => (S().meta.region ? S().meta.region.best + 1 : 1), tiers: [2, 4, 7], title: 'Rail Baron' },
    { id: 'conquer', icon: '⛏️', name: 'Driller', what: 'drill levels at once', val: () => (S().meta.drills ? Object.values(S().meta.drills.lv).reduce((a, b) => a + b, 0) : 0), tiers: [50, 250, 800], title: 'Deep Driller' },
    { id: 'fix', icon: '🔧', name: 'Handyman', what: 'wagon faults repaired', val: () => stat('fix'), tiers: [5, 20, 60], title: 'The Fixer' },
    { id: 'gems', icon: '💎', name: 'Big Spender', what: 'gems spent', val: () => S().gemsSpent, tiers: [500, 2000, 10000], title: 'High Roller' },
    { id: 'spin', icon: '🎰', name: 'Lucky Streak', what: 'slot machine spins', val: () => stat('spin'), tiers: [5, 25, 100], title: 'Lucky Devil' },
    { id: 'power', icon: '💪', name: 'Iron Bastion', what: 'combat power', val: () => FL.totalPower(), tiers: [5000, 50000, 150000], title: 'Iron Commander' },
    { id: 'clan', icon: '🚂', name: 'Gold Rush', what: 'Golden Trains caught', val: () => (S().meta.boom ? S().meta.boom.golds || 0 : 0), tiers: [3, 20, 100], title: 'Gold Digger' },
  ];
  const ACH_GEMS = [20, 60, 200];
  const achReached = a => a.tiers.filter(t => a.val() >= t).length;
  const achBadge = () => ACH.filter(a => achReached(a) > (M().ach[a.id] || 0)).length;
  const titles = () => ACH.filter(a => (M().ach[a.id] || 0) >= a.tiers.length).map(a => a.title);
  function achHTML() {
    const done = ACH.reduce((s, a) => s + (M().ach[a.id] || 0), 0), all = ACH.length * 3;
    let h = '<div class="hub-sum"><b>' + done + ' / ' + all + '</b> milestones claimed · <b>' + titles().length + '</b> titles earned' +
      (achBadge() ? ' <button class="btn sm green" data-action="ach-all">CLAIM ALL (' + achBadge() + ')</button>' : '') + '</div><div class="ach-list">';
    ACH.slice().sort((a, b) => (achReached(b) > (M().ach[b.id] || 0)) - (achReached(a) > (M().ach[a.id] || 0))).forEach(a => {
      const cl = M().ach[a.id] || 0, v = a.val(), full = cl >= a.tiers.length, tgt = a.tiers[Math.min(cl, a.tiers.length - 1)], ready = !full && v >= tgt;
      h += '<div class="ach-row' + (ready ? ' ready' : '') + (full ? ' full' : '') + '"><div class="d-ico">' + a.icon + '</div><div class="flex-1 min-w-0">' +
        '<div class="flex justify-between gap-2"><b>' + a.name + ' <span class="ach-stars">' + '★'.repeat(cl) + '<i>' + '★'.repeat(a.tiers.length - cl) + '</i></span></b>' +
        '<span class="ach-val">' + fmt(Math.min(v, tgt)) + ' / ' + fmt(tgt) + '</span></div>' +
        '<p>' + (full ? 'Completed' : fmt(tgt) + ' ' + a.what) + ' · title at ★★★: <b>' + a.title + '</b></p>' +
        '<div class="meter"><i style="width:' + clamp(v / tgt * 100, 0, 100) + '%"></i></div></div>' +
        (full ? '<div class="btn sm ghost off">DONE</div>' : ready ? '<button class="btn sm green" data-action="ach-claim" data-id="' + a.id + '">CLAIM 💎 ' + ACH_GEMS[cl] + '</button>' : '<div class="ach-rew">💎 ' + ACH_GEMS[cl] + '</div>') + '</div>';
    });
    return h + '</div>';
  }
  function achClaim(id, quiet) {
    const a = ACH.find(x => x.id === id), cl = M().ach[id] || 0;
    if (!a || cl >= a.tiers.length || a.val() < a.tiers[cl]) return false;
    M().ach[id] = cl + 1;
    grant({ gems: ACH_GEMS[cl], title: cl + 1 >= a.tiers.length ? a.title : null }, FL.ui.mx, FL.ui.my - 20);
    if (cl + 1 >= a.tiers.length && !M().title) M().title = a.title;
    if (!quiet) { shake(); FL.afterChange(); refreshHub(); }
    return true;
  }

  /* ======================= CODEX ======================= */
  const FOES = [['train', '🚂', 'Raider War Train', 'Scrap-armored raiders who hunt along the old freight lines.'], ['beast', '🐺', 'Giant Frost Beast', 'Mammoth-sized predators that charge anything warm.'],
    ['dread', '☠️', 'Frost Dreadnought', 'A boss-class war train. Every fifth stage ends with one.'], ['clan', '🧊', 'The Ice Leviathan', 'The clan\'s daily giant. Nobody brings it down alone.']];
  const CODEX = {
    heroes: { name: 'Heroes', icon: '🦸', total: () => D.HEROES.length, have: () => Object.keys(S().heroes).length, reward: { gems: 300, items: { shard: 30 } } },
    wagons: { name: 'Wagons', icon: '🚃', total: () => Object.keys(D.WAGONS).length, have: () => Object.keys(D.WAGONS).filter(t => FL.wLvl(t)).length, reward: { gems: 300, items: { speed60: 3 } } },
    foes: { name: 'Enemies', icon: '☠️', total: () => FOES.length, have: () => FOES.filter(f => M().seen[f[0]]).length, reward: { gems: 150, items: { rareCrate: 1 } } },
    regions: { name: 'Regions', icon: '🌍', total: () => (window.FLRegion ? window.FLRegion.REG.length : 7), have: () => Math.min(window.FLRegion ? window.FLRegion.REG.length : 7, S().meta.region ? S().meta.region.best + 1 : 1), reward: { gems: 400, items: { rareCrate: 2 } } },
  };
  const codexBadge = () => Object.keys(CODEX).filter(k => !M().codex[k] && CODEX[k].have() >= CODEX[k].total()).length;
  function codexHTML() {
    const sec = FL.ui.cxTab || 'ach';
    const achTab = '<button class="sub-tab ' + (sec === 'ach' ? 'on' : '') + '" data-action="cx-tab" data-v="ach">🏆 Achievements</button>';
    if (sec === 'ach' || !CODEX[sec]) return '<div class="sub-tabs">' + achTab + Object.keys(CODEX).map(k => '<button class="sub-tab" data-action="cx-tab" data-v="' + k + '">' + CODEX[k].icon + ' ' + CODEX[k].name + ' ' + CODEX[k].have() + '/' + CODEX[k].total() + '</button>').join('') + '</div>' + achHTML();
    const c = CODEX[sec], have = c.have(), tot = c.total(), full = have >= tot;
    let h = '<div class="sub-tabs">' + achTab + Object.keys(CODEX).map(k => '<button class="sub-tab ' + (k === sec ? 'on' : '') + '" data-action="cx-tab" data-v="' + k + '">' + CODEX[k].icon + ' ' + CODEX[k].name + ' ' + CODEX[k].have() + '/' + CODEX[k].total() + '</button>').join('') + '</div>' +
      '<div class="hub-sum">Collection <b>' + have + ' / ' + tot + '</b> · complete it for ' + rewardChips(c.reward) + ' ' +
      (M().codex[sec] ? '<span class="chip">✔ claimed</span>' : full ? '<button class="btn sm green" data-action="cx-claim" data-v="' + sec + '">CLAIM</button>' : '') + '</div><div class="cx-grid">';
    if (sec === 'heroes') D.HEROES.forEach(x => {
      const own = S().heroes[x.id];
      h += '<div class="cx-card rar-' + x.rarity + (own ? '' : ' locked') + '"><canvas width="128" height="128" data-portrait="' + x.id + '"></canvas><div><b>' + x.name + ' <small>' + x.title + '</small></b>' +
        '<span class="cx-role">' + x.clsIcon + ' ' + x.role + '</span><p>' + (own ? x.bio : '??? Recruit this hero to read the file.') + '</p></div></div>';
    });
    else if (sec === 'wagons') Object.keys(D.WAGONS).forEach(t => {
      const w = D.WAGONS[t], lv = FL.wLvl(t);
      h += '<div class="cx-card' + (lv ? '' : ' locked') + '"><span class="cx-ico">' + w.icon + '</span><div><b>' + w.name + (lv ? ' <small>Lv ' + lv + '</small>' : '') + '</b><p>' + w.desc + '</p></div></div>';
    });
    else if (sec === 'foes') FOES.forEach(f => {
      const seen = M().seen[f[0]];
      h += '<div class="cx-card' + (seen ? '' : ' locked') + '"><span class="cx-ico">' + f[1] + '</span><div><b>' + (seen ? f[2] : '???') + '</b><p>' + (seen ? f[3] : 'Not encountered yet.') + '</p></div></div>';
    });
    else FL.WM.REGIONS.forEach(r => {
      const u = S().map.unlocked[r.id];
      h += '<div class="cx-card' + (u ? '' : ' locked') + '"><span class="cx-ico">' + (u ? '🚩' : '🔒') + '</span><div><b>' + r.name + ' <small>' + r.temp + '°C</small></b><p>' + r.blurb + '</p></div></div>';
    });
    return h + '</div>';
  }

  /* ======================= PROFILE ======================= */
  /* values that change every second are filled in by the HUD hook below, so the profile never rebuilds (and never blinks) because of them */
  const PSTATS = [['🚩 Expedition stage', () => S().stage], ['⚔️ Combat power', () => fmt(FL.totalPower())], ['🏆 Raids won', () => fmt(stat('raidWin'))], ['👑 Bosses defeated', () => fmt(stat('bossWin'))],
    ['🚃 Wagons', () => S().wagons.length], ['🦸 Heroes', () => Object.keys(S().heroes).length + ' / ' + D.HEROES.length], ['🔬 Researches', () => fmt(stat('research'))], ['🌍 Farthest region', () => (S().meta.region ? S().meta.region.best + 1 : 1) + ' / ∞'],
    ['🔩 Steel produced', () => fmt(stat('steel'))], ['🍖 Food produced', () => fmt(stat('food'))], ['💎 Gems spent', () => fmt(S().gemsSpent)], ['⏱ Time aboard', () => Math.floor(M().playSec / 3600) + ' h ' + Math.floor(M().playSec % 3600 / 60) + ' min']];
  function fillStats() { $$('[data-pst]').forEach(e => { const v = String(PSTATS[+e.dataset.pst][1]()); if (e.textContent !== v) e.textContent = v; }); }
  FL.hooks.hud.push(() => { if (FL.ui.modal === 'hub' && FL.ui.hubTab === 'profile') fillStats(); });
  function profileHTML() {
    const m = M(), tl = titles();
    return '<div class="prof-head"><div class="ph-ava"><canvas width="192" height="192" id="prof-avatar"></canvas></div><div class="flex-1 min-w-0">' +
      '<input id="cmd-name" class="name-input ph-name" maxlength="16" value="' + m.name.replace(/"/g, '&quot;') + '">' +
      '<div class="ph-chips"><span class="tag" style="--rar:#ffc93c">VIP ' + FL.vipLevel() + '</span>' + (m.title ? '<span class="chip gold">🏅 ' + m.title + '</span>' : '') + '<span class="h-note">✏️ Tap the name to rename</span></div></div></div>' +
      (window.FLAccount ? (window.FLAccount.signedIn() ? '<button class="acct-row" data-action="acct-open"><span>☁️</span><b>Saved in the cloud</b><small class="no-tr">' + window.FLAccount.email() + '</small></button>' : '<button class="acct-row off" data-action="acct-open"><span>☁️</span><b>Save your progress</b><small>Free account · 💎 300 + ⭐ 5</small></button>') : '') +
      (window.FLRank && window.FLRank.profileHTML ? window.FLRank.profileHTML() : '') + (window.FLLegend ? window.FLLegend.profileHTML() : '') +
      '<div class="h-sec">TITLE</div><div class="flex gap-2 flex-wrap">' +
      (tl.length ? [''].concat(tl).map(t => '<button class="sub-tab ' + (m.title === t ? 'on' : '') + '" data-action="title-set" data-v="' + t + '">' + (t || 'No title') + '</button>').join('') : '<span class="h-note">Finish all three tiers of an achievement to earn its title.</span>') + '</div>' +
      '<div class="h-sec">TRAIN SKIN</div><div class="flex gap-2 flex-wrap"><button class="sub-tab ' + (!m.skin ? 'on' : '') + '" data-action="skin-set" data-v="">🚂 Classic</button>' +
      (m.skins.gold ? '<button class="sub-tab ' + (m.skin === 'gold' ? 'on' : '') + '" data-action="skin-set" data-v="gold">✨ Golden Bastion</button>' : '<span class="h-note">✨ Golden Bastion — Gold Survival Pass, level 25</span>') + '</div>' +
      '<div class="h-sec">STATISTICS</div><div class="prof-stats">' + PSTATS.map((s, i) => '<div class="stat-row"><span>' + s[0] + '</span><b class="no-tr" data-pst="' + i + '"></b></div>').join('') + '</div>' +
      '<div class="h-sec">GIFT CODE</div><div class="adm-line" style="margin-bottom:8px"><input id="gift-code" class="name-input" maxlength="24" placeholder="STOKER-XXXX-XXXX" autocomplete="off" autocapitalize="characters"><button class="btn sm green" data-action="code-redeem">REDEEM</button></div>' +
      '<div class="h-sec">LANGUAGE</div><div class="flex gap-2 flex-wrap no-tr" style="margin-bottom:8px">' + (window.L10n ? window.L10n.LANGS.map(l => '<button class="sub-tab ' + (window.L10n.lang === l[0] ? 'on' : '') + '" data-action="lang-set" data-v="' + l[0] + '">' + l[1] + '</button>').join('') : '') + '</div>' +
      '<button class="btn sm ghost" style="margin-top:12px" data-action="reset">⟲ RESET PROGRESS</button>';
  }

  /* ======================= HUB (tabbed profile window) ======================= */
  const TABS = [
    { id: 'profile', icon: '👤', name: 'Profile', html: profileHTML, badge: () => 0, after: () => { const c = $('#prof-avatar'); if (c) FL.Eng.drawPortrait(c, D.COMMANDER); fillStats(); } },
    { id: 'inventory', icon: '🎒', name: 'Backpack', html: inventoryHTML, badge: () => 0 },
    { id: 'codex', icon: '📖', name: 'Codex', html: codexHTML, badge: () => achBadge() + codexBadge() },
  ];
  const tab = () => TABS.find(t => t.id === FL.ui.hubTab) || TABS[0];
  /* tabs are grouped so the bar stays short: Commander / World / Endgame / Admin */
  const GROUPS = [['cmd', '👤', 'Commander', ['profile', 'inventory', 'pass', 'ach', 'codex']], ['world', '🌍', 'World', ['world', 'clan', 'auction', 'live']], ['end', '⛏️', 'Endgame', ['end', 'mastery', 'frontier', 'bastion']], ['adm', '🛠', 'Admin', ['admin']]];
  const groupOf = id => (GROUPS.find(g => g[3].indexOf(id) >= 0) || GROUPS[0]);
  const shown = t => !t.hide || !t.hide() || t.id === tab().id;
  const inGroup = g => TABS.filter(t => shown(t) && groupOf(t.id) === g).sort((a, b) => (g[3].indexOf(a.id) + 99) % 99 - (g[3].indexOf(b.id) + 99) % 99);
  function hubHTML() {
    FL.ui.hubSig = null;
    return '<button class="x-btn close" data-action="modal-close">✕</button><div class="hub-tabs"><div class="hub-groups">' + GROUPS.filter(g => inGroup(g).length).map(g => {
      const b = inGroup(g).reduce((a, t) => a + t.badge(), 0);
      return '<button class="hub-group ' + (g === groupOf(tab().id) ? 'on' : '') + '" data-action="hub-group" data-v="' + g[0] + '">' + g[1] + ' ' + g[2] + (b ? '<i class="note-dot on">' + b + '</i>' : '') + '</button>';
    }).join('') + '</div><div class="hub-row">' + inGroup(groupOf(tab().id)).map(t => {
      const b = t.badge();
      return '<button class="hub-tab ' + (t.id === tab().id ? 'on' : '') + '" data-action="hub-tab" data-v="' + t.id + '">' + t.icon + ' ' + t.name + (b ? '<i class="note-dot on">' + b + '</i>' : '') + '</button>';
    }).join('') + '</div></div><div class="hub-body" id="hub-body"></div>';
  }
  /* re-render the tab body only when its HTML actually changed; keeps scroll positions */
  function hubLive() {
    const body = $('#hub-body'); if (!body) return;
    const html = tab().html();
    if (html === FL.ui.hubSig) return;
    const ae = document.activeElement; if (ae && (ae.tagName === 'INPUT' || ae.tagName === 'SELECT' || ae.tagName === 'TEXTAREA') && body.contains(ae)) return;   // never rebuild under a field being typed in
    const keep = $$('[data-keep]', body).map(e => [e.dataset.keep, e.scrollLeft, e.scrollTop]), top = body.scrollTop;
    FL.ui.hubSig = html; body.innerHTML = html; FL.paint(body);
    keep.forEach(k => { const e = $('[data-keep="' + k[0] + '"]', body); if (e) { e.scrollLeft = k[1]; e.scrollTop = k[2]; } });
    body.scrollTop = top;
    $$('.cd', body).forEach(e => { e.textContent = fmtTime(+e.dataset.until - now()); });
    if (tab().after) tab().after(body);
  }
  function refreshHub() {
    if (FL.ui.modal !== 'hub') return;
    const tabs = $('.hub-tabs'); if (tabs) { const tmp = document.createElement('div'); tmp.innerHTML = hubHTML(); tabs.innerHTML = $('.hub-tabs', tmp).innerHTML; }
    FL.ui.hubSig = null; hubLive();
  }
  function openHub(id) {
    if (id) FL.ui.hubTab = id;
    FL.ui.invPick = null;
    FL.openModal('hub', hubHTML, true); $('#modal-card').classList.add('xwide', 'hub');
    hubLive();
    if (tab().open) tab().open();
  }
  const totalBadge = () => TABS.reduce((a, t) => a + (t.hide && t.hide() ? 0 : t.badge()), 0);
  FL.hooks.hud.push(() => {
    const n = totalBadge(), dot = $('#profile-dot');
    if (dot) { dot.classList.toggle('on', n > 0); dot.textContent = n > 9 ? '9+' : n || ''; }
    if (FL.ui.modal === 'hub') { hubLive(); $$('#hub-body .cd').forEach(e => { e.textContent = fmtTime(+e.dataset.until - now()); }); }
  });
  document.addEventListener('change', e => {
    if (e.target.id !== 'cmd-name') return;
    const el = e.target, old = M().name || 'Commander';
    if (!window.FLBoard || !window.FLBoard.claimName) { M().name = (el.value || '').replace(/[<>&"']/g, '').trim().slice(0, 16) || 'Commander'; FL.save(); return; }
    window.FLBoard.claimName(el.value).then(r => { if (r === 'ok') toast('Commander renamed to ' + M().name, 'good'); else { el.value = old; toast(window.FLBoard.nameMsg(r), 'bad'); } });
  });

  Object.assign(FL.ACTIONS, {
    'profile-open': () => openHub('profile'),
    'codex-open': () => { FL.ui.cxTab = 'ach'; openHub('codex'); },
    'hub-group': el => { const g = GROUPS.find(x => x[0] === el.dataset.v), t = g && inGroup(g)[0]; if (!t) return; FL.ui.hubTab = t.id; FL.ui.invPick = null; refreshHub(); if (tab().open) tab().open(); },
    'hub-tab': el => { FL.ui.hubTab = el.dataset.v; FL.ui.invPick = null; refreshHub(); if (tab().open) tab().open(); },
    'inv-cat': el => { FL.ui.invCat = el.dataset.v; refreshHub(); },
    'inv-use': el => invUse(el.dataset.id, +el.dataset.n),
    'inv-back': () => { FL.ui.invPick = null; refreshHub(); },
    'inv-pick': el => invPick(el.dataset.v),
    'ach-claim': el => achClaim(el.dataset.id),
    'ach-all': () => { let n = 0; ACH.forEach(a => { while (achClaim(a.id, true)) n++; }); if (n) { shake(true); toast('🏆 ' + n + ' achievement reward' + (n > 1 ? 's' : '') + ' claimed', 'good'); FL.afterChange(); refreshHub(); } },
    'cx-tab': el => { FL.ui.cxTab = el.dataset.v; refreshHub(); },
    'cx-claim': el => { const k = el.dataset.v, c = CODEX[k]; if (M().codex[k] || c.have() < c.total()) return; M().codex[k] = 1; grant(c.reward, FL.ui.mx, FL.ui.my - 20); shake(true); toast('📖 ' + c.name + ' collection complete!', 'good'); FL.afterChange(); refreshHub(); },
    'code-redeem': async () => {
      const f = $('#gift-code'), code = f ? f.value.trim().toUpperCase().replace(/\s+/g, '') : '';
      if (!code) return toast('Type your code first', 'bad');
      if (!(window.crypto && crypto.subtle)) return toast('Codes can only be redeemed on the official game page', 'bad');
      const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(code));
      const h = Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, '0')).join('').slice(0, 24);
      if ((window.FL_CODE_HASHES || []).indexOf(h) < 0) return toast('This code is not valid', 'bad');
      const m = M(); m.codes = m.codes || {};
      if (m.codes[h]) return toast('You have already used this code', 'bad');
      m.codes[h] = Date.now(); f.value = ''; f.blur();
      grant({ gems: 300, items: { ticket: 2, speed60: 3, rareCrate: 1 } }, FL.ui.mx, FL.ui.my - 20);
      toast('🎁 Code redeemed! You got 300 Gems, 2 Recruit Tickets, 3 Speed-Ups and a Rare Supply Crate.', 'good');
      FL.emit('sfx:unlock'); shake(true); FL.afterChange(); refreshHub();
    },
    'lang-set': el => { if (!window.L10n || window.L10n.lang === el.dataset.v) return; FL.save(); window.L10n.set(el.dataset.v); },
    'title-set': el => { M().title = el.dataset.v; FL.save(); refreshHub(); },
    'skin-set': el => { M().skin = el.dataset.v || null; FL.save(); refreshHub(); },
  });

  document.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target && e.target.id === 'gift-code') FL.ACTIONS['code-redeem'](); });
  /* shared with meta-live.js */
  window.FLMeta = {
    M, S, DAY, dayKey, stat, ITEMS, TABS, grant, rewardChips, invAdd, invCount, openHub, refreshHub, stageK,
    mults: [], mult(k) { return this.mults.reduce((a, f) => a * f(k), 1); },
    heroKs: [], heroK(id) { return this.heroKs.reduce((a, f) => a * f(id), 1); }, battleMods: [], battleGuests: () => [],
    clanBossHit: () => '',
  };
})();
