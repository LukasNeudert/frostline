'use strict';
/* FROSTLINE: LAST BASTION — endgame.
   - Descent to the Core: 1 000 floors in ten zones, a guardian every 10th floor, twin guardians every 50th
   - Frost Run: endless distance mode, the temperature falls to absolute zero; weekly distance ladder
   - New World: prestige. The train is rebuilt as the next Mark, Icebreaker Medals buy permanent perks
   - Hall of Fame: the Commander card with frames, map auras and server rankings
   Other commanders on the ladders are simulated; there is no server behind this build. */
(function () {
  const FL = window.FL, X = window.FLMeta; if (!FL || !X) return;
  const { D, $, now, fmt, toast, pick, rand, clamp } = FL;
  const S = () => FL.S, E = () => S().meta.end;
  const DAY = 86400000, WEEK = 7 * DAY;
  const me = () => S().meta.name || 'Commander';
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const say = (t, k) => { if (window.FLLive) window.FLLive.broadcast(t, k || 'you'); };
  const rnd = i => { const s = Math.sin(i * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };
  const weekKey = t => Math.floor(((t || now()) - 4 * DAY) / WEEK);
  const NAMES = D.CHAT.names.concat(['Bjorn', 'Astrid_K', 'ZedLine', 'Mako', 'Runa', 'DaxVolt', 'OldOleg', 'Yara', 'Koss', 'IronMaud', 'Tycho', 'Wren', 'Halvard', 'Sif', 'Orlo', 'Pike', 'Nadia_R', 'Ghost77', 'Brakk', 'Lumi']);
  let waitT = null;
  function afterBattle(fn) { clearInterval(waitT); waitT = setInterval(() => { if (FL.ui.modal === 'raid') return; clearInterval(waitT); fn(); }, 300); }
  const perk = id => (E().perks[id] || 0);
  const mail = (from, text, gems) => { const l = S().meta.live; if (l) l.mail.push({ id: now() + Math.floor(Math.random() * 999), from, text, gems }); else FL.gain({ gems }); };

  /* ======================= CORE CRYSTALS (shared currency of the endgame) ======================= */
  const addCry = n => { E().cry += Math.round(n * X.mult('cry')); };
  const spendCry = n => { if (E().cry < n) { toast('Not enough Core Crystals — go deeper in the Descent or collect the Core Drill', 'bad'); return false; } E().cry -= n; return true; };

  /* ======================= DESCENT TO THE CORE ======================= */
  const MAXF = 1000, TORCH = 10;
  const ZONES = [
    { n: 'Frozen Shafts', d: 'Old mining lifts and ice. No special danger.', mod: {} },
    { n: 'Flooded Galleries', d: 'Waist-deep meltwater: squad HP −10%.', mod: { hp: 0.9 } },
    { n: 'Fungal Caverns', d: 'Spores in the air: squad attack −10%.', mod: { atk: 0.9 } },
    { n: 'The Bone Roads', d: 'Something big hunts here: enemies +10% power.', mod: {}, pw: 1.1 },
    { n: 'Magma Veins', d: 'Scorching heat: squad HP −20%.', mod: { hp: 0.8 } },
    { n: 'Obsidian Maze', d: 'Squad attack −15% and HP −10%.', mod: { atk: 0.85, hp: 0.9 } },
    { n: 'The Pressure Deep', d: 'The squad starts every fight at 80% HP.', mod: { start: 0.8 } },
    { n: 'Iron Sea', d: 'Enemies +20% power.', mod: {}, pw: 1.2 },
    { n: 'The Mantle Gate', d: 'Squad HP −25% and attack −15%.', mod: { hp: 0.75, atk: 0.85 } },
    { n: 'The Core', d: 'Everything at once. Nobody has come back.', mod: { hp: 0.7, atk: 0.8, start: 0.85 }, pw: 1.25 },
  ];
  const MOBS = ['Tunnel Crawlers', 'Blind Wolves', 'Shaft Raiders', 'Ice Borers', 'Lamp-Eaters', 'The Forgotten Shift'];
  const GUARD = ['Warden of the Shaft', 'The Drowned Foreman', 'Mother of Spores', 'Bone Tyrant', 'Magma Hound', 'The Glass Knight', 'Pressure Wraith', 'Iron Leviathan', 'Gatekeeper', 'Heart of the World'];
  const zone = f => ZONES[Math.min(9, Math.floor((f - 1) / 100))];
  const fPower = f => Math.round(700 * Math.pow(1.02, f - 1) * (1 + f / 20) * (f % 10 === 0 ? 1.5 : 1) * (zone(f).pw || 1) / 10) * 10;
  const fRes = f => { const k = (1 + f * 0.2) * (f % 10 === 0 ? 3 : 1); return { steel: Math.round(260 * k), food: Math.round(320 * k) }; };
  const fCry = f => Math.round((2 + Math.floor(f / 10)) * (f % 10 === 0 ? 4 : 1) * (1 + 0.05 * perk('lamps')));
  const torches = () => { const e = E(), k = X.dayKey(); if (e.fails.key !== k) e.fails = { key: k, n: 0 }; return TORCH - e.fails.n; };
  const drillRate = () => (E().floor > 0 ? (2 + Math.floor(E().floor / 4)) * (1 + 0.05 * perk('lamps')) : 0);
  const drillNow = () => Math.floor(drillRate() * Math.min(12, (now() - E().drillAt) / 3600000));
  const reserve = () => Object.keys(S().heroes).filter(id => S().squad.indexOf(id) < 0).sort((a, b) => FL.heroPower(b) - FL.heroPower(a)).slice(0, 4);
  let cur = null;
  function descend() {
    const e = E(), f = e.floor + 1;
    if (f > MAXF) return toast('You stand at the Core. There is nothing below.', 'good');
    if (torches() <= 0) return toast('No torches left today — the squad needs a night of rest', 'bad');
    cur = { f, wave: 1, twin: f % 50 === 0 && reserve().length >= 2 };
    fight();
  }
  function fight() {
    const f = cur.f, z = zone(f), boss = f % 10 === 0, last = !cur.twin || cur.wave === 2;
    FL.openModal('raid', () => '', true);
    FL.startBattle({ n: 0, side: 'core', region: 'Descent · Floor ' + f + ' — ' + z.n + (cur.twin ? ' · wave ' + cur.wave + ' / 2 (' + (cur.wave === 1 ? 'main squad' : 'reserve squad') + ')' : ''),
      kind: boss ? 'yeti' : pick(['wolf', 'raider', 'yeti']), boss, title: boss ? GUARD[Math.floor((f - 1) / 100)] + (cur.twin && cur.wave === 2 ? ' · Second Head' : '') : pick(MOBS),
      power: Math.round(fPower(f) * (cur.twin ? 0.8 : 1)), mod: z.mod, ids: cur.wave === 2 ? reserve() : null, rewards: last ? fRes(f) : {} });
  }
  FL.hooks.emit.push(type => {
    if (!cur || !S().meta || !E()) return;
    if (type === 'side:core:win') {
      if (cur.twin && cur.wave === 1) { cur.wave = 2; toast('First head down — the reserve squad goes in next!', 'good'); return afterBattle(fight); }
      const e = E(), f = cur.f, boss = f % 10 === 0, c = fCry(f); cur = null;
      e.floor = f; torches(); e.fails.n++; addCry(c); let msg = '⛏️ Floor ' + f + ' cleared: +' + c + ' ✨ Core Crystals';
      if (boss) { const g = Math.min(150, 15 + Math.floor(f / 10) * 5); FL.gain({ gems: g }); msg += ', +' + g + ' 💎'; }
      if (f % 50 === 0 && window.FLHero) { const r = window.FLHero.dropRelic(Math.min(4, 1 + Math.floor(f / 150))); msg += ', relic: ' + r; }
      if (f % 100 === 0) { S().tickets = (S().tickets || 0) + 2; msg += ', +2 🎟️'; say('Seismographs twitch: ' + me() + ' broke through floor ' + f + ' of the Descent and entered ' + zone(Math.min(MAXF, f + 1)).n + '.'); }
      else if (boss) say('A guardian fell on floor ' + f + ' of the Descent. ' + me() + ' keeps digging.');
      if (f === MAXF) { S().meta.title = 'Heart of the World'; say('It is done. ' + me() + ' reached the Core of the Earth. Write the name down, people.', 'event'); }
      toast(msg, 'good'); FL.emit('sfx:unlock'); FL.afterChange(); afterBattle(() => X.openHub('end'));
    } else if (type === 'side:core:lose') { torches(); E().fails.n++; cur = null; FL.afterChange(); afterBattle(() => X.openHub('end')); }
  });
  const depthBoard = () => {
    const days = Math.floor(now() / DAY) - 20790;
    return NAMES.slice(0, 24).map((n, i) => ({ n, v: Math.min(MAXF - 1, Math.round(12 + rnd(i + 3) * 240 + Math.max(0, days) * (0.2 + rnd(i + 40) * 0.7))) })).concat([{ n: me(), v: E().floor, me: true }]).sort((a, b) => b.v - a.v);
  };
  const board = (rows, unit, top) => '<div class="clan-table">' + rows.slice(0, top || 10).map((r, i) => '<div class="ct-row three' + (r.me ? ' me' : '') + '"><span>' + (i + 1) + '</span><span>' + (i === 0 ? '👑 ' : '') + esc(r.n) + (r.me ? ' (you)' : '') + '</span><span>' + fmt(r.v) + ' ' + unit + '</span></div>').join('') +
    (rows.findIndex(r => r.me) >= (top || 10) ? '<div class="ct-row three me"><span>' + (rows.findIndex(r => r.me) + 1) + '</span><span>' + esc(me()) + ' (you)</span><span>' + fmt(rows.find(r => r.me).v) + ' ' + unit + '</span></div>' : '') + '</div>';
  function coreHTML() {
    const e = E(), f = Math.min(MAXF, e.floor + 1), z = zone(f), done = e.floor >= MAXF, boss = f % 10 === 0, pw = fPower(f), mine = FL.totalPower(), col = mine >= pw * 1.1 ? '#7dffa8' : mine >= pw * 0.85 ? '#ffe169' : '#ff8a7a', dn = drillNow();
    let h = '<div class="end-hero"><div class="eh-num"><b>' + e.floor + '</b><small>/ ' + MAXF + ' floors</small></div><div class="flex-1 min-w-0"><b>ZONE ' + (Math.min(9, Math.floor((f - 1) / 100)) + 1) + ' · ' + z.n.toUpperCase() + '</b><div class="h-note">' + z.d + '</div><div class="meter"><i style="width:' + (e.floor / 10) + '%"></i></div></div>' +
      '<div class="chip gold">✨ ' + fmt(e.cry) + '</div></div>';
    h += '<div class="live-row' + (boss ? ' on' : '') + '"><span class="lv-ico">' + (boss ? '☠️' : '⛏️') + '</span><div class="flex-1 min-w-0"><b>' + (done ? 'The Core is yours' : 'Floor ' + f + (boss ? ' · GUARDIAN' : '') + (f % 50 === 0 ? ' · TWIN FIGHT (main + reserve squad)' : '')) + '</b>' +
      (done ? '' : '<div class="h-note">Enemy power <b style="color:' + col + '">' + fmt(pw) + '</b> · yours ' + fmt(mine) + ' · reward ' + X.rewardChips(fRes(f)) + ' <span class="chip">✨ ' + fCry(f) + '</span>' + (boss ? ' <span class="chip">💎 ' + Math.min(150, 15 + Math.floor(f / 10) * 5) + '</span>' : '') + (f % 50 === 0 ? ' <span class="chip gold">🧩 Relic</span>' : '') + '</div>') + '</div>' +
      '<span class="chip">🔥 ' + torches() + ' / ' + TORCH + ' torches</span>' + (done ? '' : '<button class="btn ' + (torches() > 0 ? 'red' : 'ghost off') + '" data-action="end-descend">⚔️ DESCEND</button>') + '</div>' +
      '<div class="h-note">Every floor you attempt burns one torch, win or lose; torches come back at midnight. Next guardian: floor ' + (Math.ceil(f / 10) * 10) + ' · next relic: floor ' + (Math.ceil(f / 50) * 50) + ' · next zone: floor ' + Math.min(MAXF, Math.floor((f - 1) / 100) * 100 + 101) + '.</div>';
    h += '<div class="h-sec">⛏️ CORE DRILL — passive Core Crystals from your deepest floor</div><div class="live-row"><span class="lv-ico">✨</span><div class="flex-1 min-w-0"><b>' + drillRate().toFixed(1) + ' crystals / hour</b><div class="h-note">Stores up to 12 hours. Deeper floors drill faster.</div></div>' +
      '<button class="btn sm ' + (dn > 0 ? 'green' : 'ghost off') + '" data-action="end-drill">COLLECT ✨ ' + dn + '</button></div>';
    h += '<div class="h-sec">THE TEN ZONES</div><div class="zone-grid">' + ZONES.map((zz, i) => '<div class="zone-cell' + (e.floor >= (i + 1) * 100 ? ' done' : Math.floor((f - 1) / 100) === i ? ' on' : '') + '" title="' + zz.d + '"><b>' + (i * 100 + 1) + '–' + (i + 1) * 100 + '</b><small>' + zz.n + '</small></div>').join('') + '</div>';
    h += '<div class="h-sec">DEEPEST DIVERS · server ladder (simulated commanders)</div>' + board(depthBoard(), 'floors', 8);
    return h;
  }

  /* ======================= FROST RUN ======================= */
  const RUNS = 3, SPEED = 20, ZERO_KM = 2118;
  const MILE = [250, 500, 750, 1000, 1500, 2000, 2118, 2500, 3000, 4000, 5000, 6500, 8000, 10000];
  const insul = () => { const s = S(), w = s.meta.world || {}; return (20 + 4 * FL.wLvl('engine') + 6 * ((s.tech.levels || {}).thermal || 0) + 25 * (w.loco || 0) + 3 * FL.wLvl('spa') + 30 * E().mark + 6 * perk('lining')) * X.mult('ins'); };
  const tempAt = km => Math.max(-273, -40 - km * 0.11);
  const coldAt = km => (km <= ZERO_KM ? km * 0.11 : 233 + (km - ZERO_KM) * 0.06);
  const runsLeft = () => { const e = E(), k = X.dayKey(); if (e.runs.key !== k) e.runs = { key: k, n: 0 }; return RUNS - e.runs.n; };
  const EVS = [
    { t: 'A frozen bridge groans under the first axle.',
      a: ['CRAWL ACROSS', 'Safe. −12 heat.', r => { r.heat -= 12; return 'You crawl over at walking pace. The boiler cools.'; }],
      b: ['FULL STEAM', '55%: +140 km. Otherwise hull −30.', r => { if (Math.random() < 0.55) { r.km += 140; return 'The bridge holds. Just.'; } r.hull -= 30; return 'A span drops away behind the last wagon — the hull is torn open.'; }] },
    { t: 'An abandoned coal tender sits on a siding, half buried.',
      a: ['LOAD IT', '+28 heat.', r => { r.heat = Math.min(100, r.heat + 28); return 'The crew shovels like madmen. The furnace roars.'; }],
      b: ['KEEP ROLLING', '+90 km, no stop.', r => { r.km += 90; return 'No time. The siding vanishes in the snow behind you.'; }] },
    { t: 'Whiteout. The driver cannot see the end of the boiler.',
      a: ['STOP AND PATCH', '−15 heat, hull +15.', r => { r.heat -= 15; r.hull = Math.min(100, r.hull + 15); return 'Welders work in the lee of the train while the storm screams.'; }],
      b: ['PUSH ON BLIND', '50%: +110 km. Otherwise hull −25.', r => { if (Math.random() < 0.5) { r.km += 110; return 'You come out the far side of the storm, still on the rails.'; } r.hull -= 25; return 'A drift you never saw. The plow buckles.'; }] },
    { t: 'A stranded crew waves a flare beside the track.',
      a: ['TAKE THEM ABOARD', '−10 heat, +15% run rewards.', r => { r.heat -= 10; r.bonus += 0.15; return 'Twelve frozen strangers by the stove. They will not forget this.'; }],
      b: ['RIDE PAST', '+40 km. Morale −4.', r => { r.km += 40; S().morale = Math.max(0, S().morale - 4); return 'Nobody on the footplate says a word for a long time.'; }] },
    { t: 'The pressure gauge is climbing into the red.',
      a: ['VENT STEAM', '−18 heat, safe.', r => { r.heat -= 18; return 'A white plume a hundred metres high. Safe, and colder.'; }],
      b: ['RIDE THE RED LINE', '60%: +25 heat and +80 km. Otherwise hull −35.', r => { if (Math.random() < 0.6) { r.heat = Math.min(100, r.heat + 25); r.km += 80; return 'The boiler sings. You have never gone this fast.'; } r.hull -= 35; return 'A seam bursts. Scalding steam fills the cab.'; }] },
  ];
  let run = null, runSig = '';
  const stokeCost = () => ({ coal: Math.round(120 * X.stageK() * Math.pow(1.22, run.stokes) / 10) * 10 });
  function startRun(paid) {
    if (run && !run.over) return;
    if (runsLeft() <= 0) { if (!paid) return; if (S().res.gems < 50) return FL.deny({ gems: 50 }); FL.pay({ gems: 50 }); } else E().runs.n++;
    run = { km: 0, heat: 100, hull: 100, stokes: 0, nextEv: 250, ev: null, log: 'The signal drops. Throttle open — next stop: nowhere.', bonus: 0, over: false, ins: insul(), last: 0 };
    FL.emit('sfx:depart'); FL.openModal('frun', runHTML, true);
  }
  function runBody() {
    const r = run;
    if (r.over) return '<div class="fr-result"><h3>🧊 THE TRAIN FREEZES AT ' + fmt(Math.round(r.km)) + ' KM</h3><p class="h-note">' + (r.km >= ZERO_KM ? 'You rode past absolute zero. Physics will want a word.' : 'Outside temperature: ' + Math.round(tempAt(r.km)) + ' °C.') + (r.record ? ' <b>New personal record!</b>' : '') + '</p><div class="mb-3">' + X.rewardChips(r.rew) + ' <span class="chip">✨ ' + r.cry + '</span>' + (r.mile ? ' <span class="chip gold">💎 ' + r.mile + ' milestone</span>' : '') + '</div>' +
      '<button class="btn" data-action="end-open">BACK TO THE LADDER</button></div>';
    if (r.ev) return '<div class="fr-event"><b>' + r.ev.t + '</b><div class="fr-choice">' + ['a', 'b'].map(k => '<button class="city-site" data-action="fr-pick" data-k="' + k + '"><b>' + r.ev[k][0] + '</b><small>' + r.ev[k][1] + '</small></button>').join('') + '</div></div>';
    const c = stokeCost();
    return '<div class="city-log">' + r.log + '</div><button class="btn wide ' + (FL.canAfford(c) ? 'red' : 'ghost off') + '" data-action="fr-stoke">🔥 STOKE THE BOILER · +22 heat · 🪨 ' + fmt(c.coal) + '</button><div class="h-note">Every shovel costs more coal than the last. When the heat hits zero, the hull starts to crack.</div>';
  }
  function runHTML() {
    const r = run; if (!r) return '<button class="x-btn close" data-action="modal-close">✕</button><h2>FROST RUN</h2>';
    runSig = r.over + '|' + (r.ev ? r.ev.t : '') + '|' + r.stokes + '|' + r.log;
    return (r.over ? '' : '<button class="x-btn close" data-action="modal-close" title="Abandon the run">✕</button>') + '<h2>❄️ FROST RUN</h2><p class="sub">No stops. The further you go, the colder it gets — all the way to absolute zero.</p>' +
      '<div class="fr-top"><div class="fr-big"><b id="fr-km">0</b><small>km travelled</small></div><div class="fr-big"><b id="fr-temp">−40</b><small>°C outside</small></div><div class="fr-big"><b>' + fmt(E().best) + '</b><small>your record</small></div><div class="fr-big"><b>' + Math.round(r.ins) + '</b><small>insulation</small></div></div>' +
      '<div class="h-note">BOILER HEAT</div><div class="meter heat"><i id="fr-heat" style="width:100%"></i></div><div class="h-note">HULL</div><div class="meter"><i id="fr-hull" style="width:100%;background:linear-gradient(90deg,#4aa8ff,#9fe3ff)"></i></div>' +
      '<div id="fr-body">' + runBody() + '</div>';
  }
  function paintRun() {
    const r = run, set = (id, v) => { const el = $('#' + id); if (el) el.textContent = v; }, w = (id, v) => { const el = $('#' + id); if (el) el.style.width = clamp(v, 0, 100) + '%'; };
    set('fr-km', fmt(Math.round(r.km))); set('fr-temp', Math.round(tempAt(r.km))); w('fr-heat', r.heat); w('fr-hull', r.hull);
    const sig = r.over + '|' + (r.ev ? r.ev.t : '') + '|' + r.stokes + '|' + r.log;
    if (sig !== runSig) { runSig = sig; const b = $('#fr-body'); if (b) { b.innerHTML = runBody(); FL.paint(b); } }
  }
  function endRun() {
    const r = run, e = E(); if (!r || r.over) return;
    r.over = true; r.hull = 0; const km = Math.round(r.km), k = X.stageK() * (1 + r.bonus);
    r.rew = { steel: Math.round(km * 1.2 * k), food: Math.round(km * 1.5 * k) }; r.cry = Math.round(km / 80 * (1 + r.bonus) * (1 + 0.05 * perk('lamps')));
    X.grant(r.rew); addCry(r.cry);
    r.mile = 0; MILE.forEach(m => { if (km >= m && !e.mile[m]) { e.mile[m] = 1; r.mile += m >= 2000 ? 120 : 40; } }); if (r.mile) FL.gain({ gems: r.mile });
    if (km > e.best) { e.best = km; r.record = true; say('Distance report: ' + me() + ' rode ' + fmt(km) + ' km without a stop' + (km >= ZERO_KM ? ' — straight through absolute zero!' : ' before the boiler froze.')); }
    if (e.week.key !== weekKey()) e.week = { key: weekKey(), best: 0 };
    e.week.best = Math.max(e.week.best, km); e.runCount++;
    FL.emit('frostRun'); FL.emit('sfx:lose'); FL.afterChange(); paintRun();
  }
  FL.hooks.tick.push(dt => {
    const r = run; if (!r || r.over) return;
    if (FL.ui.modal !== 'frun') return endRun();
    if (r.ev) return;
    dt = Math.min(dt, 0.25);
    r.km += SPEED * dt;
    const loss = Math.max(1, coldAt(r.km) - r.ins * 0.5) * 0.1;
    r.heat = Math.max(0, r.heat - loss * dt);
    if (r.heat <= 0) r.hull -= 9 * dt;
    if (r.hull <= 0) return endRun();
    if (r.km >= r.nextEv) { r.nextEv += 250; r.ev = pick(EVS); FL.emit('sfx:alarm'); }
    r.last += dt; if (r.last > 0.1 || r.ev) { r.last = 0; paintRun(); }
  });
  const weekBoard = () => {
    const wk = weekKey(), frac = clamp((now() - 4 * DAY) / WEEK - wk, 0.05, 1), e = E(), mine = e.week.key === wk ? e.week.best : 0;
    return NAMES.slice(0, 30).map((n, i) => ({ n, v: Math.round((180 + rnd(i + wk * 3.1) * 2700 * Math.pow(rnd(i + 9), 0.6)) * (0.35 + 0.65 * frac)) })).concat([{ n: me(), v: mine, me: true }]).sort((a, b) => b.v - a.v);
  };
  const RANK_GEMS = r => (r === 1 ? 500 : r <= 3 ? 300 : r <= 10 ? 150 : r <= 20 ? 60 : 20);
  function weekCheck() {
    const e = E(), wk = weekKey();
    if (e.week.key === wk) return;
    if (e.week.best > 0 && e.week.key) { const rows = NAMES.slice(0, 30).map((n, i) => Math.round(180 + rnd(i + e.week.key * 3.1) * 2700 * Math.pow(rnd(i + 9), 0.6))), rank = 1 + rows.filter(v => v > e.week.best).length; mail('Frost Run Ladder', 'Last week you finished #' + rank + ' with ' + fmt(e.week.best) + ' km.', RANK_GEMS(rank)); }
    e.week = { key: wk, best: 0 };
  }
  function runTabHTML() {
    const e = E(), rows = weekBoard(), rank = rows.findIndex(r => r.me) + 1, left = runsLeft(), nextM = MILE.find(m => !e.mile[m]);
    return '<div class="end-hero"><div class="eh-num"><b>' + fmt(e.best) + '</b><small>km · personal record</small></div><div class="flex-1 min-w-0"><b>FROST RUN · ENDLESS DISTANCE</b><div class="h-note">The train leaves and never stops. Outside it gets colder with every kilometre — −273 °C arrives at ' + fmt(ZERO_KM) + ' km. Stoke the boiler with your own coal and make the right calls on the road.</div>' +
      '<div class="h-note">Insulation <b>' + Math.round(insul()) + '</b> — from Locomotive level, Thermal Insulation tech, hull tier, the Spa, your Mark and perks.</div></div>' +
      '<div class="flex flex-col gap-1 items-stretch"><button class="btn ' + (left > 0 ? 'red' : 'ghost off') + '" data-action="fr-start">🚂 DEPART · ' + left + ' / ' + RUNS + ' today</button>' + (left <= 0 ? '<button class="btn sm" data-action="fr-start" data-paid="1">EXTRA RUN · 💎 50</button>' : '') + '</div></div>' +
      '<div class="h-note">Rewards: steel, food and Core Crystals by distance. ' + (nextM ? 'Next milestone: <b>' + fmt(nextM) + ' km</b> (+' + (nextM >= 2000 ? 120 : 40) + ' 💎).' : 'All milestones claimed.') + ' Runs made: ' + e.runCount + '.</div>' +
      '<div class="h-sec">THIS WEEK\'S LADDER · you are #' + rank + ' · resets in <span class="cd" data-until="' + ((weekKey() + 1) * WEEK + 4 * DAY) + '"></span> · rewards 💎 500 / 300 / 150 / 60 / 20 by mail</div>' + board(rows, 'km', 12);
  }

  /* ======================= NEW WORLD (prestige) ======================= */
  const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII', 'XIII', 'XIV', 'XV'];
  const markName = m => 'Mk ' + (ROMAN[m] || m + 1);
  const needStage = () => 25 + 5 * E().mark;
  const medalsNow = () => Math.floor(S().stage / 5) + Math.floor(E().floor / 25) + Math.floor(S().wagons.reduce((a, w) => a + w.level, 0) / 25) + Math.floor(E().best / 500);
  const PERKS = [
    { id: 'boiler', ico: '🔥', n: 'Reinforced Boilers', d: l => 'Coal burn −' + 2 * l + '%', max: 25 },
    { id: 'hydro', ico: '🌱', n: 'Hydroponic Archives', d: l => 'Food output +' + 5 * l + '%', max: 25 },
    { id: 'foundry', ico: '🔩', n: 'Foundry Records', d: l => 'Steel output +' + 5 * l + '%', max: 25 },
    { id: 'vets', ico: '⚔️', n: 'Veteran Crews', d: l => 'Attack in every battle +' + 3 * l + '%', max: 25 },
    { id: 'gems', ico: '💎', n: 'Gem Prospecting', d: l => 'All Gem income +' + 2 * l + '%', max: 25 },
    { id: 'lining', ico: '❄️', n: 'Polar Lining', d: l => 'Frost Run insulation +' + 6 * l, max: 25 },
    { id: 'lamps', ico: '✨', n: 'Deep Lamps', d: l => 'Core Crystals from every source +' + 5 * l + '%', max: 25 },
    { id: 'quarter', ico: '📦', n: 'Quartermaster', d: l => 'Start each New World with ×' + (1 + l) + ' supplies', max: 10 },
  ];
  const perkCost = l => 1 + Math.floor(l / 2);
  X.mults.push(k => {
    const e = S().meta && E(); if (!e) return 1; const m = e.mark;
    if (k === 'food') return (1 + 0.25 * m) * (1 + 0.05 * perk('hydro'));
    if (k === 'steel') return (1 + 0.25 * m) * (1 + 0.05 * perk('foundry'));
    if (k === 'atk') return (1 + 0.12 * m) * (1 + 0.03 * perk('vets'));
    if (k === 'coal') return Math.pow(0.97, m) * Math.max(0.5, 1 - 0.02 * perk('boiler'));
    if (k === 'gems') return 1 + 0.02 * perk('gems');
    return 1;
  });
  function enterWorld() {
    const e = E(), s = S();
    if (s.stage < needStage()) return toast('Clear Expedition stage ' + (needStage() - 1) + ' first — the icebreaker needs a proven crew', 'bad');
    if (!(FL.ui.endConfirm > now())) { FL.ui.endConfirm = now() + 8000; return X.refreshHub(); }
    const med = medalsNow(), k = 1 + perk('quarter');
    e.medals += med; e.mark++; e.worlds.push({ stage: s.stage, at: now(), med }); FL.ui.endConfirm = 0;
    s.stage = 1; s.wagons.forEach(w => { w.level = 1; });
    s.res.coal = 600 * k; s.res.food = 800 * k; s.res.steel = 600 * k; s.morale = 100; s.unrest = 0; s.mutiny = null;
    toast('🚂 Welcome to the New World, ' + me() + '. The Bastion ' + markName(e.mark) + ' rolls out. +' + med + ' 🎖️ Icebreaker Medals', 'good');
    say('History on the main line: ' + me() + ' crossed the ice shelf aboard the icebreaker and is rebuilding the train as the Bastion ' + markName(e.mark) + '.', 'event');
    FL.emit('prestige'); FL.emit('sfx:unlock'); FL.shake(true); FL.renderHeroBar(); FL.afterChange(); X.refreshHub();
  }
  function worldHTML() {
    const e = E(), s = S(), need = needStage(), ok = s.stage >= need, conf = FL.ui.endConfirm > now(), m = e.mark;
    let h = '<div class="end-hero"><div class="eh-num"><b>' + markName(m) + '</b><small>Bastion · world ' + (m + 1) + '</small></div><div class="flex-1 min-w-0"><b>THE NEW WORLD</b><div class="h-note">Load the train onto the icebreaker and sail to an untouched continent. Expedition stage and wagon levels start again from 1 — but the train is rebuilt as the next Mark and everything goes faster.</div>' +
      '<div class="h-note"><b>You keep:</b> heroes, gear, talents, relics, research, old-world parts, hull tier, clan, Bastion and every endgame record.</div></div><div class="chip gold">🎖️ ' + e.medals + '</div></div>' +
      '<div class="parts-grid" style="grid-template-columns:repeat(4,1fr)">' + [['Production', '+' + 25 * m + '%', '+' + 25 * (m + 1) + '%'], ['Attack', '+' + 12 * m + '%', '+' + 12 * (m + 1) + '%'], ['Coal burn', '−' + Math.round(100 - 100 * Math.pow(0.97, m)) + '%', '−' + Math.round(100 - 100 * Math.pow(0.97, m + 1)) + '%'], ['Insulation', '+' + 30 * m, '+' + 30 * (m + 1)]]
        .map(x => '<div class="part-card"><small>' + x[0] + '</small><b>' + x[1] + '</b><small>next Mark: ' + x[2] + '</small></div>').join('') + '</div>' +
      '<div class="live-row' + (ok ? ' on' : '') + '"><span class="lv-ico">🚂</span><div class="flex-1 min-w-0"><b>Sail for the New World</b><div class="h-note">Requires clearing Expedition stage ' + (need - 1) + ' (you are on stage ' + s.stage + '). You would earn <b>' + medalsNow() + ' 🎖️</b> now — from stage, Descent depth, wagon levels and Frost Run record.</div></div>' +
      '<button class="btn ' + (ok ? (conf ? 'red' : 'green') : 'ghost off') + '" data-action="end-world">' + (!ok ? '🔒 STAGE ' + (need - 1) : conf ? 'CONFIRM — RESET THE TRAIN' : 'BOARD THE ICEBREAKER') + '</button></div>';
    h += '<div class="h-sec">🎖️ ICEBREAKER PERKS — permanent, kept through every world</div>' + PERKS.map(p => {
      const l = perk(p.id), max = l >= p.max, c = perkCost(l);
      return '<div class="live-row"><span class="lv-ico">' + p.ico + '</span><div class="flex-1 min-w-0"><b>' + p.n + ' · ' + l + ' / ' + p.max + '</b><div class="h-note">' + (l ? p.d(l) : 'Not learned') + (max ? '' : ' → <b>' + p.d(l + 1) + '</b>') + '</div></div>' +
        (max ? '<span class="chip">MAXED</span>' : '<button class="btn sm ' + (e.medals >= c ? 'green' : 'ghost off') + '" data-action="end-perk" data-id="' + p.id + '">🎖️ ' + c + '</button>') + '</div>';
    }).join('');
    if (e.worlds.length) h += '<div class="h-sec">WORLDS LEFT BEHIND</div>' + e.worlds.map((w, i) => '<span class="chip">World ' + (i + 1) + ' · stage ' + w.stage + ' · 🎖️ ' + w.med + '</span>').join(' ');
    return h;
  }

  /* ======================= HALL OF FAME (Commander card) ======================= */
  const FRAMES = [
    { id: 'iron', n: 'Iron', col: '#8b97ab', need: 'Default', ok: () => true },
    { id: 'bronze', n: 'Bronze Rivets', col: '#c98a4b', need: 'Reach Expedition stage 10', ok: () => S().stage >= 10 || E().mark > 0 },
    { id: 'silver', n: 'Silver Frost', col: '#cfe6ff', need: 'Descent floor 50', ok: () => E().floor >= 50 },
    { id: 'gold', n: 'Gold Line', col: '#ffc93c', need: '1 000 km in a Frost Run', ok: () => E().best >= 1000 },
    { id: 'obsidian', n: 'Obsidian', col: '#7a5cff', need: 'Enter a New World', ok: () => E().mark >= 1 },
    { id: 'aurora', n: 'Aurora', col: '#4dffd2', need: 'Descent floor 200', ok: () => E().floor >= 200 },
    { id: 'zero', n: 'Absolute Zero', col: '#9fe3ff', need: 'Ride past ' + fmt(ZERO_KM) + ' km', ok: () => E().best >= ZERO_KM },
    { id: 'core', n: 'Heart of the World', col: '#ff5a3c', need: 'Descent floor 1 000', ok: () => E().floor >= MAXF },
  ];
  const AURAS = [
    { id: '', n: 'None', col: '', ok: () => true, need: '' },
    { id: 'frost', n: 'Frost Halo', col: '#7fe9ff', need: 'Descent floor 20', ok: () => E().floor >= 20 },
    { id: 'ember', n: 'Ember Trail', col: '#ff8a3c', need: '750 km in a Frost Run', ok: () => E().best >= 750 },
    { id: 'royal', n: 'Royal Gold', col: '#ffd24a', need: 'Top 3 on any ladder', ok: () => ranks().some(r => r.rank <= 3) },
    { id: 'void', n: 'Void Crown', col: '#b678ff', need: 'Bastion Mk III', ok: () => E().mark >= 2 },
  ];
  const powerBoard = () => { const base = Math.max(2500, FL.totalPower()); return NAMES.slice(0, 30).map((n, i) => ({ n, v: Math.round(base * (0.35 + rnd(i + 71) * 1.9)) })).concat([{ n: me(), v: FL.totalPower(), me: true }]).sort((a, b) => b.v - a.v); };
  const ranks = () => [['⚔️ Combat Power', powerBoard()], ['⛏️ Descent depth', depthBoard()], ['❄️ Frost Run (week)', weekBoard()]].map(x => ({ n: x[0], rank: x[1].findIndex(r => r.me) + 1, of: x[1].length }));
  function fameHTML() {
    const e = E(), s = S(), m = s.meta, fr = FRAMES.find(f => f.id === e.frame) || FRAMES[0], hx = m.hx || {}, clan = m.clan && m.clan.info && m.clan.info.name;
    const stats = [['⚔️', 'Combat Power', fmt(FL.totalPower())], ['🚩', 'Expedition stage', s.stage], ['🚂', 'Bastion', markName(e.mark)], ['⛏️', 'Deepest floor', e.floor], ['❄️', 'Frost Run record', fmt(e.best) + ' km'], ['📜', 'Campaign chapters', (m.world ? m.world.chapter - 1 : 0)],
      ['🚃', 'Wagons', s.wagons.length], ['🦸', 'Heroes', Object.keys(s.heroes).length + ' / ' + D.HEROES.length], ['⚡', 'Awakenings', Object.keys(hx.awk || {}).reduce((a, k) => a + hx.awk[k], 0)], ['⚒️', 'Masterworks forged', ((m.bas || {}).marks || []).length], ['🏆', 'Achievements', Object.keys(m.ach || {}).length], ['⏱️', 'Time on the rails', Math.floor((m.playSec || 0) / 3600) + ' h']];
    let h = '<div class="cmd-card" style="--fr:' + fr.col + '"><div class="cc-ava"><canvas id="fame-ava" width="192" height="192"></canvas></div><div class="flex-1 min-w-0"><div class="cc-name">' + esc(me()) + '</div><div class="cc-title">' + esc(m.title || 'No title') + (clan ? ' · clan ' + esc(clan) : '') + '</div>' +
      '<div class="cc-stats">' + stats.map(x => '<div><span>' + x[0] + ' ' + x[1] + '</span><b>' + x[2] + '</b></div>').join('') + '</div></div></div>';
    h += '<div class="h-sec">SERVER RANKINGS (simulated commanders)</div><div class="parts-grid" style="grid-template-columns:repeat(3,1fr)">' + ranks().map(r => '<div class="part-card"><small>' + r.n + '</small><b>#' + r.rank + '</b><small>of ' + r.of + '</small></div>').join('') + '</div>';
    h += '<div class="h-sec">CARD FRAME</div><div class="frame-row">' + FRAMES.map(f => { const ok = f.ok(); return '<button class="frame-pick' + (e.frame === f.id ? ' on' : '') + (ok ? '' : ' locked') + '" style="--fr:' + f.col + '" data-action="end-frame" data-id="' + f.id + '" title="' + f.need + '"><b>' + f.n + '</b><small>' + (ok ? (e.frame === f.id ? 'In use' : 'Unlocked') : '🔒 ' + f.need) + '</small></button>'; }).join('') + '</div>';
    h += '<div class="h-sec">MAP AURA — a glow around your train on the World Map</div><div class="frame-row">' + AURAS.map(a => { const ok = a.ok(); return '<button class="frame-pick' + ((e.aura || '') === a.id ? ' on' : '') + (ok ? '' : ' locked') + '" style="--fr:' + (a.col || '#3a4d73') + '" data-action="end-aura" data-id="' + a.id + '" title="' + a.need + '"><b>' + a.n + '</b><small>' + (ok ? ((e.aura || '') === a.id ? 'In use' : 'Unlocked') : '🔒 ' + a.need) + '</small></button>'; }).join('') + '</div>';
    return h;
  }

  /* ======================= TAB ======================= */
  const SUBS = [['core', '⛏️ Descent to the Core'], ['run', '❄️ Frost Run'], ['world', '🚂 New World'], ['fame', '🏆 Hall of Fame']];
  function endHTML() {
    const sub = FL.ui.endTab || 'core';
    return '<div class="sub-tabs">' + SUBS.map(s => '<button class="sub-tab ' + (s[0] === sub ? 'on' : '') + '" data-action="end-tab" data-v="' + s[0] + '">' + s[1] + '</button>').join('') + '</div>' +
      (sub === 'run' ? runTabHTML() : sub === 'world' ? worldHTML() : sub === 'fame' ? fameHTML() : coreHTML());
  }
  const endBadge = () => { const e = S().meta && E(); if (!e) return 0; return (drillNow() >= Math.max(5, drillRate() * 6) ? 1 : 0) + (S().stage >= needStage() ? 1 : 0); };
  FL.hooks.boot.push(() => {
    const m = S().meta; if (!m) return;
    m.end = Object.assign({ floor: 0, cry: 0, fails: { key: '', n: 0 }, drillAt: now(), best: 0, runs: { key: '', n: 0 }, week: { key: weekKey(), best: 0 }, mile: {}, runCount: 0, mark: 0, medals: 0, perks: {}, worlds: [], frame: 'iron', aura: '' }, m.end || {});
    weekCheck();
  });
  FL.hooks.hud.push(() => {
    const b = $('#end-btn'); if (!b || !S().meta || !E()) return;
    b.hidden = S().stage < 8 && !E().mark && !E().floor;
    const d = $('#end-dot'); if (d) d.classList.toggle('on', endBadge() > 0);
  });
  let acc = 0;
  FL.hooks.tick.push(dt => { acc += dt; if (acc > 30) { acc = 0; if (S().meta && E()) weekCheck(); } });
  X.TABS.push({ id: 'end', icon: '⛏️', name: 'Endgame', html: endHTML, badge: endBadge, hide: () => S().stage < 8 && !(E() && (E().mark || E().floor)),
    after: () => { const c = $('#fame-ava'); if (c) FL.Eng.drawPortrait(c, D.COMMANDER); } });
  Object.assign(FL.ACTIONS, {
    'end-open': () => X.openHub('end'),
    'end-tab': el => { FL.ui.endTab = el.dataset.v; X.refreshHub(); },
    'end-descend': descend,
    'end-drill': () => { const n = drillNow(); if (n <= 0) return; addCry(n); E().drillAt = now(); toast('⛏️ Core Drill: +' + n + ' ✨ Core Crystals', 'good'); FL.emit('sfx:claim'); FL.afterChange(); X.refreshHub(); },
    'fr-start': el => startRun(!!el.dataset.paid),
    'fr-stoke': () => { const r = run; if (!r || r.over || r.ev) return; const c = stokeCost(); if (!FL.canAfford(c)) return FL.deny(c); FL.pay(c); r.heat = Math.min(100, r.heat + 22); r.stokes++; r.log = 'Coal in, door shut. The needle climbs.'; FL.emit('sfx:claim'); paintRun(); },
    'fr-pick': el => { const r = run; if (!r || !r.ev) return; const o = r.ev[el.dataset.k]; r.log = o[2](r); r.heat = clamp(r.heat, 0, 100); r.ev = null; if (r.hull <= 0) return endRun(); paintRun(); },
    'end-world': enterWorld,
    'end-perk': el => { const e = E(), p = PERKS.find(x => x.id === el.dataset.id), l = perk(p.id), c = perkCost(l); if (l >= p.max) return; if (e.medals < c) return toast('Not enough Icebreaker Medals — they are earned by entering a New World', 'bad'); e.medals -= c; e.perks[p.id] = l + 1; toast(p.ico + ' ' + p.n + ' ' + (l + 1) + ': ' + p.d(l + 1), 'good'); FL.emit('sfx:claim'); FL.afterChange(); X.refreshHub(); },
    'end-frame': el => { const f = FRAMES.find(x => x.id === el.dataset.id); if (!f.ok()) return toast('Locked: ' + f.need, 'bad'); E().frame = f.id; FL.save(); X.refreshHub(); },
    'end-aura': el => { const a = AURAS.find(x => x.id === el.dataset.id); if (!a.ok()) return toast('Locked: ' + a.need, 'bad'); E().aura = a.id; FL.save(); X.refreshHub(); },
  });
  window.FLEnd = { cry: () => E().cry, addCry, spendCry, floor: () => E().floor, best: () => E().best, mark: () => E().mark, markName: () => markName(E().mark),
    aura: () => { const e = S().meta && E(), a = e && AURAS.find(x => x.id === e.aura); return a && a.col ? a.col : null; }, afterBattle, NAMES, rnd, esc };
})();
