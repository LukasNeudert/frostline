'use strict';
/* THE LAST STOKER — the long game.
   - ruined cities: push-your-luck scavenging for old-world parts (medicine, tools, spares, wire, seals)
   - locomotive hull tiers bought with those parts (snow plow, rotary blower, juggernaut hull)
   - the Campaign: an endless chain of chapters, each with a travel order on the World Map plus rotating goals */
(function () {
  const FL = window.FL, X = window.FLMeta; if (!FL || !X) return;
  const { D, $, now, fmt, toast, pick, rand } = FL;
  const S = () => FL.S, W = () => S().meta.world, WM = FL.WM;
  const KT = [1, 3, 7, 15, 30, 60];

  const PARTS = {
    meds: { n: 'Medicine', ico: '💊', d: 'Antibiotics and painkillers. Treat the crew to lift morale and calm unrest.' },
    tools: { n: 'Tools', ico: '🧰', d: 'Wrenches, saws, welding rods. Needed for every hull upgrade.' },
    spares: { n: 'Spare Parts', ico: '⚙️', d: 'Bearings, valves and pistons from the old world.' },
    wire: { n: 'Copper Wire', ico: '🔌', d: 'Stripped from dead power lines. Electronics and floodlights.' },
    seal: { n: 'Rubber Seals', ico: '⭕', d: 'Nobody makes rubber any more. Keeps the cold out of the boiler.' },
  };
  const PK = Object.keys(PARTS);
  const partChips = o => Object.keys(o).filter(k => o[k]).map(k => '<span class="chip">' + PARTS[k].ico + ' ' + o[k] + '</span>').join(' ');
  const hasParts = c => Object.keys(c).every(k => (W().parts[k] || 0) >= c[k]);
  const addParts = o => { Object.keys(o).forEach(k => { W().parts[k] = (W().parts[k] || 0) + o[k]; }); };

  /* ======================= LOCOMOTIVE HULL TIERS ======================= */
  const HULL = [
    null,
    { n: 'Snow Plow', lv: 5, cost: { tools: 4, spares: 6 }, fx: 'A steel wedge on the nose. Coal burn −8%.', coal: 0.92 },
    { n: 'Rotary Blower', lv: 12, cost: { tools: 10, spares: 14, wire: 8, seal: 6 }, fx: 'A spinning blade that eats drifts. Coal burn −15%, Super-Storms hurt far less.', coal: 0.85 },
    { n: 'Arctic Juggernaut Hull', lv: 20, cost: { tools: 24, spares: 30, wire: 20, seal: 18, meds: 6 }, fx: 'Double plating and a heated prow. Coal burn −20%, all Food and Steel +10%.', coal: 0.8, prod: 1.1 },
  ];
  X.mults.push(k => {
    const w = S().meta && W(); if (!w || !w.loco) return 1;
    const h = HULL[w.loco];
    if (k === 'coal') return h.coal * (w.loco >= 2 && window.FLLive && window.FLLive.active('storm') ? 0.8 : 1);
    if ((k === 'food' || k === 'steel') && h.prod) return h.prod;
    return 1;
  });

  /* ======================= RUINED CITIES ======================= */
  const SITES = [
    { k: 'hospital', n: 'Hospital', ico: '🏥', loot: { meds: [1, 3] }, res: 'food', txt: 'Antibiotics, bandages, canned rations in the cafeteria.' },
    { k: 'hardware', n: 'Hardware Store', ico: '🧰', loot: { tools: [1, 3], wire: [0, 2] }, res: 'steel', txt: 'Tools on every shelf, cable drums in the back.' },
    { k: 'depot', n: 'Old Rail Depot', ico: '🚃', loot: { spares: [1, 3], seal: [0, 2] }, res: 'scrap', txt: 'Spare parts, gaskets and a mountain of scrap.' },
  ];
  const FOES = [['Local bandits', 'raider'], ['A starving wolf pack', 'wolf'], ['Ruin scavengers', 'raider']];
  let run = null;
  function scavenge(n) {
    if (S().map.cd[n.id] > now()) return toast('The ruins are picked clean — come back in ' + FL.fmtTime(S().map.cd[n.id] - now()));
    run = { id: n.id, name: n.name, tier: n.tier, round: 0, danger: 8, sled: {}, res: {}, log: 'Floodlights on. The squad steps off the train into knee-deep snow.', over: false };
    FL.openModal('city', cityHTML, true);
  }
  function cityHTML() {
    const r = run; if (!r) return '<button class="x-btn close" data-action="modal-close">✕</button><h2>RUINS</h2><p class="sub">Nothing here.</p>';
    const empty = !Object.keys(r.sled).length && !Object.keys(r.res).length, dc = r.danger < 35 ? '#7dffa8' : r.danger < 65 ? '#ffe169' : '#ff8a7a';
    let h = '<h2>🏚️ ' + r.name.toUpperCase() + '</h2><p class="sub">Search a building each round. Loot stays on the sleds until you <b>leave</b> — if an ambush beats you, the sleds are lost.</p>' +
      '<div class="city-top"><div class="flex-1"><div class="h-note">DANGER · ' + (r.danger < 35 ? 'quiet streets' : r.danger < 65 ? 'you are being watched' : 'they know you are here') + '</div><div class="meter"><i style="width:' + Math.min(100, r.danger) + '%;background:linear-gradient(90deg,' + dc + ',' + dc + ')"></i></div></div>' +
      '<div class="chip">Round ' + r.round + ' / 8</div><div class="chip" style="color:' + dc + '">' + Math.round(Math.min(95, r.danger)) + '% ambush</div></div>' +
      '<div class="city-log">' + r.log + '</div>';
    if (!r.over && r.round < 8) h += '<div class="city-sites">' + SITES.map(s => '<button class="city-site" data-action="city-search" data-k="' + s.k + '"><span class="cs-ico">' + s.ico + '</span><b>' + s.n + '</b><small>' + s.txt + '</small></button>').join('') + '</div>';
    h += '<div class="h-sec">ON THE SLEDS</div><div class="city-sled">' + (empty ? '<span class="h-note">Empty so far.</span>' : partChips(r.sled) + ' ' + X.rewardChips(r.res)) + '</div>' +
      '<button class="btn wide ' + (empty ? 'ghost' : 'green') + '" data-action="city-leave" style="margin-top:10px">🚂 ' + (empty ? 'LEAVE EMPTY-HANDED' : 'LEAVE WITH THE LOOT') + '</button>';
    return h;
  }
  function search(k) {
    const r = run, s = SITES.find(x => x.k === k); if (!r || r.over || !s || r.round >= 8) return;
    r.round++;
    // ambush roll first: the longer you stay, the worse it gets
    if (Math.random() * 100 < r.danger) {
      const f = pick(FOES), p = Math.max(500, Math.round(FL.totalPower() * rand(0.7, 1.0) * (1 + r.round * 0.04) / 10) * 10);
      r.log = '⚠️ ' + f[0] + ' burst out of the ' + s.n.toLowerCase() + '!'; r.fight = true;
      FL.emit('sfx:alarm');
      FL.openModal('raid', () => '', true);
      FL.startBattle({ n: 0, side: 'city', region: r.name + ' · ambush in the ruins', kind: f[1], boss: false, title: f[0], power: p, rewards: { scrap: 3 + r.tier * 2 } });
      return;
    }
    const got = {}, k2 = KT[r.tier] || 1, mult = 1 + r.round * 0.12;
    Object.keys(s.loot).forEach(p => { const a = s.loot[p], n = Math.round(rand(a[0], a[1] + 0.49) * (1 + r.tier * 0.35) * mult); if (n > 0) { got[p] = n; r.sled[p] = (r.sled[p] || 0) + n; } });
    const amt = Math.round((s.res === 'scrap' ? 4 + 2 * r.tier : 120 * k2) * rand(0.8, 1.3) * mult); r.res[s.res] = (r.res[s.res] || 0) + amt;
    W().stats.cityRounds = (W().stats.cityRounds || 0) + 1;
    r.danger = Math.min(95, r.danger + rand(10, 18));
    r.log = s.ico + ' ' + s.n + ': ' + (Object.keys(got).length ? partChips(got) + ' ' : '') + X.rewardChips((() => { const o = {}; o[s.res] = amt; return o; })()) + (r.round >= 8 ? ' — the sleds are full, time to go.' : '');
    FL.emit('sfx:claim'); FL.refreshModal();
  }
  function leave() {
    const r = run; if (!r) return FL.closeModal();
    const empty = !Object.keys(r.sled).length && !Object.keys(r.res).length;
    if (!empty) {
      addParts(r.sled); X.grant(r.res);
      W().stats.cities = (W().stats.cities || 0) + 1;
      toast('🏚️ ' + r.name + ' looted: ' + Object.keys(r.sled).map(k => '+' + r.sled[k] + ' ' + PARTS[k].ico).join('  '), 'good');
      if (window.FLLive) window.FLLive.broadcast('Lights seen in ' + r.name + ' tonight. Word is ' + (S().meta.name || 'a commander') + ' hauled out sleds full of old-world parts.', 'you');
      S().map.cd[r.id] = now() + 600000;
    }
    run = null; FL.closeModal(); FL.afterChange(); if (FL.ui.map) FL.renderMapCard(true);
  }
  FL.hooks.emit.push(type => {
    if (!S().meta || !W()) return;
    const w = W();
    if (type === 'side:city:win' && run) { run.fight = false; run.danger = Math.max(15, run.danger - 35); run.log = '✔ Ambush beaten off. The streets go quiet again… for now.'; reopenAfterBattle(); }
    else if (type === 'side:city:lose' && run) { const r = run; r.sled = {}; r.res = {}; r.over = true; r.log = '✖ The squad drops the sleds and runs for the train. Everything they carried is gone.'; S().map.cd[r.id] = now() + 300000; reopenAfterBattle(); }
    if (type.indexOf('sfx:') === 0 || type.indexOf('seen:') === 0) return;
    w.stats[type] = (w.stats[type] || 0) + 1;
  });
  /* when the battle window is closed, go back to the city screen */
  let wait = null;
  function reopenAfterBattle() {
    clearInterval(wait);
    wait = setInterval(() => { if (FL.ui.modal === 'raid') return; clearInterval(wait); if (run && !FL.ui.modal) FL.openModal('city', cityHTML, true); }, 300);
  }

  /* ======================= CAMPAIGN ======================= */
  const ARCS = ['First Frost', 'Iron Roots', 'The Long Dark', 'Smoke on the Horizon', 'Wolves at the Door', 'Steel Harvest', 'Ghost Lines', 'The Thaw That Never Came', 'Crown of Ice', 'Last Light', 'Deep Winter', 'The Core'];
  const sumW = () => S().wagons.reduce((a, w) => a + w.level, 0), sumH = () => Object.keys(S().heroes).reduce((a, id) => a + S().heroes[id].level, 0);
  const st = k => (W().stats[k] || 0);
  const GOALS = [
    { t: n => 'Reach ' + n + ' total wagon levels', v: sumW, g: c => 6 + 5 * c },
    { t: n => 'Win ' + n + ' battles of any kind', v: () => st('raidWin') + st('side:ambush:win') + st('side:defense:win') + st('side:city:win') + st('side:phantom:win'), g: c => 3 * c },
    { t: n => 'Reach ' + fmt(n) + ' Combat Power', v: () => FL.totalPower(), g: c => 1000 + 800 * c },
    { t: n => 'Reach ' + n + ' total hero levels', v: sumH, g: c => 4 + 3 * c },
    { t: n => 'Search ' + n + ' buildings in ruined cities', v: () => st('cityRounds'), g: c => 4 * c },
    { t: n => 'Win ' + n + ' rail ambushes or defences', v: () => st('side:ambush:win') + st('side:defense:win'), g: c => 2 * c },
    { t: n => 'Finish ' + n + ' researches', v: () => st('research'), g: c => 2 * c },
    { t: n => 'Forge or fuse ' + n + ' pieces of gear', v: () => st('forge') + st('fuse'), g: c => 3 * c },
    { t: n => 'Upgrade wagons ' + n + ' times', v: () => st('upgrade'), g: c => 5 * c },
    { t: n => 'Open ' + n + ' supply chests', v: () => st('chest'), g: c => 3 * c },
    { t: n => 'Finish ' + n + ' map expeditions (mines, wrecks, bunkers)', v: () => st('mapJob'), g: c => 3 * c },
  ];
  function travelTarget(c) {
    const list = WM.NODES.filter(n => S().map.unlocked[n.region] && !(n.hide && !S().map.done[n.hide]));
    return list.length ? list[(c * 7) % list.length] : null;
  }
  function chapter() {
    const w = W(), c = w.chapter;
    if (!w.goal || w.goal.c !== c) { const t = travelTarget(c); w.goal = { c, travel: t ? t.id : null, visited: false }; }
    const goals = [0, 1, 2].map(i => { const g = GOALS[(c * 3 + i * 4) % GOALS.length], tgt = g.g(c), val = Math.min(tgt, Math.floor(g.v())); return { text: g.t(tgt), val, tgt, done: val >= tgt }; });
    const tn = w.goal.travel && WM.node(w.goal.travel);
    if (tn) goals.unshift({ text: 'Travel order: take the train to ' + tn.name + ' (' + WM.REG[tn.region].name + ')', val: w.goal.visited ? 1 : 0, tgt: 1, done: !!w.goal.visited, travel: true });
    const parts = {}; parts[PK[c % 5]] = 2 + Math.floor(c / 6); parts[PK[(c + 2) % 5]] = 1 + Math.floor(c / 10);
    return { c, name: ARCS[Math.floor((c - 1) / 5) % ARCS.length], part: ((c - 1) % 5) + 1, goals, ready: goals.every(g => g.done), reward: { gems: Math.min(400, 40 + 8 * c), parts, big: c % 5 === 0 } };
  }
  function claim() {
    const ch = chapter(); if (!ch.ready) return;
    FL.gain({ gems: ch.reward.gems }); addParts(ch.reward.parts);
    if (ch.reward.big) { S().tickets = (S().tickets || 0) + 1; const id = pick(Object.keys(S().heroes)); S().heroes[id].shards += 20; toast('🎟️ Arc finished: +1 Recruit Ticket, +20 shards for ' + FL.HERO[id].name, 'good'); }
    toast('📜 Chapter ' + ch.c + ' complete: +' + ch.reward.gems + ' 💎 ' + Object.keys(ch.reward.parts).map(k => '+' + ch.reward.parts[k] + ' ' + PARTS[k].ico).join(' '), 'good');
    if (window.FLLive) window.FLLive.broadcast('Chapter ' + ch.c + ' of the long road is behind ' + (S().meta.name || 'the Commander') + '. ' + (ch.reward.big ? 'A whole arc finished — respect.' : 'On to the next.'), 'you');
    W().chapter++; W().goal = null; FL.emit('sfx:unlock'); FL.renderHeroBar(); FL.afterChange(); X.refreshHub();
  }

  function worldHTML() {
    const w = W(), ch = chapter(), eng = FL.wLvl('engine');
    let h = '<div class="h-sec">📜 CAMPAIGN · CHAPTER ' + ch.c + ' — ' + ch.name.toUpperCase() + ' (' + ch.part + ' / 5)</div><div class="camp-card">' +
      ch.goals.map(g => '<div class="camp-goal' + (g.done ? ' done' : '') + '"><span class="cg-tick">' + (g.done ? '✔' : '') + '</span><div class="flex-1 min-w-0"><div>' + g.text + '</div><div class="meter"><i style="width:' + Math.round(100 * g.val / g.tgt) + '%"></i></div></div><b>' + fmt(g.val) + ' / ' + fmt(g.tgt) + '</b>' +
        (g.travel && !g.done ? '<button class="btn sm" data-action="camp-map">🌍 MAP</button>' : '') + '</div>').join('') +
      '<div class="flex items-center gap-2 flex-wrap" style="margin-top:8px"><span class="h-note">Reward:</span><span class="chip">💎 ' + ch.reward.gems + '</span>' + partChips(ch.reward.parts) + (ch.reward.big ? '<span class="chip" style="border-color:#ffc93c;color:#ffe169">🎟️ Ticket + 20 shards</span>' : '') +
      '<button class="btn sm ' + (ch.ready ? 'green' : 'ghost off') + '" style="margin-left:auto" data-action="camp-claim">' + (ch.ready ? 'CLAIM · NEXT CHAPTER ▶' : 'IN PROGRESS') + '</button></div>' +
      '<div class="h-note" style="margin-top:6px">The campaign never ends: every chapter raises the bar, every 5th closes an arc with a bigger prize. Chapters finished: <b>' + (ch.c - 1) + '</b>.</div></div>';
    h += '<div class="h-sec">⚙️ OLD-WORLD PARTS — scavenged in ruined cities on the World Map</div><div class="parts-grid">' + PK.map(k => '<div class="part-card" title="' + PARTS[k].d + '"><span class="lv-ico">' + PARTS[k].ico + '</span><b>' + (w.parts[k] || 0) + '</b><small>' + PARTS[k].n + '</small></div>').join('') + '</div>' +
      '<div class="live-row"><span class="lv-ico">💊</span><div class="flex-1 min-w-0"><b>Treat the crew</b><div class="h-note">3 Medicine: morale +15 and unrest −30.</div></div><button class="btn sm ' + ((w.parts.meds || 0) >= 3 ? 'green' : 'ghost off') + '" data-action="world-treat">USE 3 💊</button></div>';
    h += '<div class="h-sec">🚂 LOCOMOTIVE HULL — a new look and new bonuses</div>' + [1, 2, 3].map(i => {
      const t = HULL[i], own = w.loco >= i, next = w.loco === i - 1, lvOk = eng >= t.lv, ok = next && lvOk && hasParts(t.cost);
      return '<div class="live-row hull-row' + (own ? ' on' : '') + '"><img class="hull-img' + (own || next ? '' : ' locked') + '" src="assets/loco_t' + i + '.webp" alt=""><div class="flex-1 min-w-0"><b>Tier ' + i + ' · ' + t.n + '</b><div class="h-note">' + t.fx + '</div><div class="h-note">Needs Locomotive Lv ' + t.lv + (own ? '' : ' · ' + Object.keys(t.cost).map(k => '<span class="' + ((w.parts[k] || 0) >= t.cost[k] ? '' : 'lackt') + '">' + PARTS[k].ico + ' ' + (w.parts[k] || 0) + '/' + t.cost[k] + '</span>').join(' ')) + '</div></div>' +
        (own ? '<span class="chip">✔ Fitted</span>' : '<button class="btn sm ' + (ok ? 'green' : 'ghost off') + '" data-action="world-hull" data-i="' + i + '">' + (!next ? '🔒 PREVIOUS TIER FIRST' : !lvOk ? '🔒 LOCO LV ' + t.lv : 'FIT HULL') + '</button>') + '</div>';
    }).join('');
    return h;
  }
  const worldBadge = () => (S().meta && W() && chapter().ready ? 1 : 0);

  FL.hooks.boot.push(() => {
    const m = S().meta; if (!m) return;
    m.world = Object.assign({ parts: {}, loco: 0, chapter: 1, goal: null, stats: {} }, m.world || {});
    PK.forEach(k => { if (m.world.parts[k] == null) m.world.parts[k] = 0; });
  });
  FL.hooks.hud.push(() => {
    const w = S().meta && W(); if (!w) return;
    if (w.goal && w.goal.travel && !w.goal.visited && S().map.pos === w.goal.travel && !S().map.travel) { w.goal.visited = true; toast('📜 Travel order complete: arrived at ' + WM.node(w.goal.travel).name, 'good'); FL.emit('sfx:claim'); }
    const dot = $('#camp-dot'); if (dot) dot.classList.toggle('on', !!worldBadge());
  });
  X.TABS.splice(1, 0, { id: 'world', icon: '📜', name: 'Campaign & Depot', html: worldHTML, badge: () => 0, hide: () => true }); /* retired with the old world map */
  Object.assign(FL.ACTIONS, {
    'camp-open': () => X.openHub('world'), 'camp-claim': claim,
    'camp-map': () => { const id = W().goal && W().goal.travel; FL.closeModal(); FL.ACTIONS['map-open']({ dataset: {} }); if (id) { FL.ui.mapSel = id; const n = WM.node(id); WM.centerOn(n.x, n.y); WM.cam.follow = false; FL.renderMapCard(true); } },
    'city-search': el => search(el.dataset.k), 'city-leave': leave,
    'world-treat': () => { const w = W(); if ((w.parts.meds || 0) < 3) return toast('You need 3 Medicine — search hospitals in ruined cities', 'bad'); w.parts.meds -= 3; S().morale = Math.min(100, S().morale + 15); S().unrest = Math.max(0, (S().unrest || 0) - 30); toast('💊 The medics make their rounds. Morale +15.', 'good'); FL.afterChange(); X.refreshHub(); },
    'world-hull': el => { const i = +el.dataset.i, t = HULL[i], w = W(); if (w.loco !== i - 1) return; if (FL.wLvl('engine') < t.lv) return toast('Locomotive Lv ' + t.lv + ' required', 'bad'); if (!hasParts(t.cost)) return toast('Not enough old-world parts — scavenge ruined cities', 'bad');
      Object.keys(t.cost).forEach(k => { w.parts[k] -= t.cost[k]; }); w.loco = i; toast('🚂 ' + t.n + ' fitted! ' + t.fx, 'good'); FL.emit('sfx:unlock'); FL.shake(true); if (window.FLLive) window.FLLive.broadcast('New silhouette on the main line: ' + (S().meta.name || 'the Commander') + ' just fitted a ' + t.n + '.', 'you'); FL.afterChange(); X.refreshHub(); },
  });
  window.FLWorld = { scavenge, PARTS, addParts, hasParts };
})();
