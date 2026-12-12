'use strict';
/* THE LAST STOKER — the frontier.
   - Metro: a roguelike crawl through eight stations per line. Pick a door, keep your wounds, bank or lose the loot
   - Mercenaries: hire guns for a few battles, or rent your idle heroes out on contracts
   - Extractors: oil fields and geothermal wells on every continent — capture, upgrade, garrison, defend */
(function () {
  const FL = window.FL, X = window.FLMeta; if (!FL || !X) return;
  const { D, HERO, $, now, fmt, toast, pick, rand, clamp } = FL;
  const S = () => FL.S, F = () => S().meta.fr;
  const me = () => S().meta.name || 'Commander';
  const say = (t, k) => { if (window.FLLive) window.FLLive.broadcast(t, k || 'you'); };
  const rnd = i => { const s = Math.sin(i * 53.3 + 7.7) * 43758.5453; return s - Math.floor(s); };
  const W = () => window.FLWorld, PARTS = () => W().PARTS;
  const partChips = o => Object.keys(o).filter(k => o[k]).map(k => '<span class="chip">' + PARTS()[k].ico + ' ' + o[k] + '</span>').join(' ');
  const afterBattle = fn => window.FLEnd.afterBattle(fn);
  const hpFrac = () => { const B = FL.ui.battle; if (!B || !B.heroes) return 0.5; const a = B.heroes.reduce((s, h) => s + Math.max(0, h.hp), 0), m = B.heroes.reduce((s, h) => s + h.max, 0); return m ? a / m : 0.5; };

  /* ======================= METRO ======================= */
  const STN = 8, METRO_CD = 20 * 60000;
  const LINES = ['Red Line', 'Ring Line', 'Deep Line', 'Ghost Line', 'Line Zero'];
  const DOOR = {
    fight: { ico: '🐺', n: 'Mutant nest', d: 'A fight. Loot on the bodies.' },
    elite: { ico: '☠️', n: 'Brood chamber', d: 'A hard fight. Double loot and a blessing.' },
    cache: { ico: '📦', n: 'Sealed storeroom', d: 'Free loot — if it is not trapped.' },
    shrine: { ico: '✨', n: 'Survivors\' shrine', d: 'Choose one blessing for the rest of the run.' },
    medic: { ico: '💊', n: 'Aid post', d: 'Patch the squad up: +35% condition.' },
  };
  const lineName = l => LINES[(l - 1) % LINES.length] + (l > LINES.length ? ' ' + (Math.floor((l - 1) / LINES.length) + 1) : '');
  const linePower = l => Math.round(6000 * Math.pow(1.2, l - 1));
  let run = null;
  const rollDoors = () => { const r = run; if (r.st === STN) return ['boss']; const pool = ['fight', 'fight', 'fight', 'elite', 'cache', 'cache', 'shrine', 'medic'], out = []; while (out.length < 3) { const d = pick(pool); if (out.filter(x => x === d).length < 2) out.push(d); } if (out.indexOf('fight') < 0 && out.indexOf('elite') < 0 && Math.random() < 0.6) out[0] = 'fight'; return out; };
  function enterMetro(l) {
    const m = F().metro; if (run && !run.over) return FL.openModal('metro', metroHTML, true);
    if (m.cdAt > now()) return toast('The squad is still resting — the metro opens again in ' + FL.fmtTime(m.cdAt - now()), 'bad');
    l = clamp(l || m.line, 1, m.line);
    run = { line: l, st: 1, cond: 1, atk: 1, hp: 1, res: {}, parts: {}, cry: 0, log: 'The escalators died a century ago. The squad climbs down into ' + lineName(l) + ' by rope.', over: false, pickBuff: false, won: false };
    run.doors = rollDoors(); m.cdAt = now() + METRO_CD;
    FL.emit('sfx:alarm'); FL.openModal('metro', metroHTML, true);
  }
  const addLoot = k => { const r = run, l = r.line, st = r.st; const s = Math.round(180 * l * (1 + st * 0.15) * k), f = Math.round(220 * l * (1 + st * 0.15) * k), c = Math.round((1 + l) * k);
    r.res.steel = (r.res.steel || 0) + s; r.res.food = (r.res.food || 0) + f; r.cry += c; const out = { steel: s, food: f };
    let ptxt = ''; if (Math.random() < 0.55) { const p = pick(Object.keys(PARTS())), n = Math.max(1, Math.round(k * (1 + l * 0.3))); r.parts[p] = (r.parts[p] || 0) + n; ptxt = ' ' + PARTS()[p].ico + ' ' + n; }
    return X.rewardChips(out) + ' <span class="chip">✨ ' + c + '</span>' + ptxt; };
  function metroFight(kind) {
    const r = run, boss = kind === 'boss', p = Math.round(linePower(r.line) * (boss ? 1.7 : kind === 'elite' ? 1.25 : 0.85 + r.st * 0.05));
    r.fight = kind;
    FL.openModal('raid', () => '', true);
    FL.startBattle({ n: 0, side: 'metro', region: 'Metro · ' + lineName(r.line) + ' · station ' + r.st + ' / ' + STN, kind: boss ? 'yeti' : 'wolf', boss, title: boss ? 'The Tunnel Mother' : kind === 'elite' ? 'Brood Guard' : pick(['Tunnel Mutants', 'Pale Crawlers', 'Rat Swarm', 'The Blind']), power: p, mod: { atk: r.atk, hp: r.hp, start: Math.max(0.15, r.cond) }, rewards: {} });
  }
  function nextStation() { const r = run; r.st++; r.doors = rollDoors(); }
  function door(i) {
    const r = run; if (!r || r.over || r.pickBuff) return; const d = r.doors[i]; if (!d) return;
    if (d === 'fight' || d === 'elite' || d === 'boss') return metroFight(d);
    if (d === 'cache') { if (Math.random() < 0.25) { r.cond = Math.max(0.15, r.cond - 0.2); r.log = '💥 Tripwire! The storeroom was rigged — squad condition −20%. You grab what survived: ' + addLoot(0.5); } else r.log = '📦 Shelves of untouched supplies: ' + addLoot(1.2); nextStation(); }
    else if (d === 'medic') { r.cond = Math.min(1, r.cond + 0.35); r.log = '💊 An aid post with its seals intact. The medic works fast. Condition +35%.'; nextStation(); }
    else if (d === 'shrine') { r.pickBuff = true; r.log = '✨ Candles still burn here. Somebody tends this place. Choose a blessing.'; }
    FL.emit('sfx:claim'); FL.refreshModal();
  }
  function finishRun(mode) {
    const r = run, m = F().metro; if (!r || r.over) return;
    const k = mode === 'win' ? 1.5 : mode === 'leave' ? 1 : 0.25, res = {}; Object.keys(r.res).forEach(x => { res[x] = Math.round(r.res[x] * k); });
    const parts = {}; Object.keys(r.parts).forEach(x => { const n = Math.floor(r.parts[x] * (mode === 'lose' ? 0 : 1)); if (n) parts[x] = n; });
    const c = Math.round(r.cry * k); X.grant(res); W().addParts(parts); window.FLEnd.addCry(c);
    r.over = true; r.mode = mode; r.bank = { res, parts, c }; m.runs++;
    if (mode === 'win') {
      const g = Math.min(200, 30 + r.line * 15); FL.gain({ gems: g }); r.bank.gems = g;
      if (window.FLHero) r.bank.relic = window.FLHero.dropRelic(Math.min(3, Math.floor(r.line / 2)));
      if (r.line === m.line) { m.line++; say('Miners report silence under the city: ' + me() + ' killed the Tunnel Mother of the ' + lineName(r.line) + '. A deeper line is now open.'); }
      FL.emit('metroWin');
    }
    FL.emit('metro'); FL.afterChange();
  }
  FL.hooks.emit.push(type => {
    const r = run; if (!r || r.over) return;
    if (type === 'side:metro:win') {
      r.cond = clamp(hpFrac(), 0.15, 1);
      if (r.fight === 'boss') { r.log = '☠️ The Tunnel Mother is dead. The line is yours.'; finishRun('win'); }
      else { r.log = (r.fight === 'elite' ? '☠️ Brood chamber cleared: ' + addLoot(2.2) : '🐺 Nest cleared: ' + addLoot(1)) + ' · squad condition ' + Math.round(r.cond * 100) + '%'; if (r.fight === 'elite') r.pickBuff = true; else nextStation(); }
      afterBattle(() => FL.openModal('metro', metroHTML, true));
    } else if (type === 'side:metro:lose') { r.log = '✖ The squad is dragged back to the surface. Most of the loot stays in the dark.'; finishRun('lose'); afterBattle(() => FL.openModal('metro', metroHTML, true)); }
  });
  function metroHTML() {
    const r = run; if (!r) return '<button class="x-btn close" data-action="modal-close">✕</button><h2>METRO</h2>';
    const cc = r.cond > 0.6 ? '#7dffa8' : r.cond > 0.35 ? '#ffe169' : '#ff8a7a';
    let h = '<h2>🚇 ' + lineName(r.line).toUpperCase() + '</h2><p class="sub">Eight stations. Wounds carry over from fight to fight. Retreat any time to bank the loot — or reach the last platform and kill what lives there.</p>' +
      '<div class="metro-track">' + Array.from({ length: STN }, (_, i) => '<i class="' + (i + 1 < r.st || r.won ? 'done' : i + 1 === r.st ? 'on' : '') + (i === STN - 1 ? ' boss' : '') + '">' + (i === STN - 1 ? '☠' : i + 1) + '</i>').join('') + '</div>' +
      '<div class="city-top"><div class="flex-1"><div class="h-note">SQUAD CONDITION · the squad starts the next fight at this much HP</div><div class="meter"><i style="width:' + Math.round(r.cond * 100) + '%;background:linear-gradient(90deg,' + cc + ',' + cc + ')"></i></div></div><div class="chip">⚔️ +' + Math.round((r.atk - 1) * 100) + '%</div><div class="chip">🛡️ +' + Math.round((r.hp - 1) * 100) + '%</div></div>' +
      '<div class="city-log">' + r.log + '</div>';
    if (r.over) {
      const b = r.bank;
      h += '<div class="fr-result"><h3>' + (r.mode === 'win' ? '🏆 LINE CLEARED — loot ×1.5' : r.mode === 'leave' ? '🚂 BACK ON THE SURFACE' : '✖ DRIVEN OUT — a quarter of the loot saved') + '</h3><div class="mb-3">' + X.rewardChips(b.res) + ' ' + partChips(b.parts) + ' <span class="chip">✨ ' + b.c + '</span>' + (b.gems ? ' <span class="chip">💎 ' + b.gems + '</span>' : '') + (b.relic ? ' <span class="chip gold">🧩 ' + b.relic + '</span>' : '') + '</div><button class="btn" data-action="fr-open">BACK TO THE FRONTIER</button></div>';
      return h;
    }
    if (r.pickBuff) h += '<div class="city-sites">' + [['atk', '⚔️', 'Fury', '+15% squad attack until the run ends'], ['hp', '🛡️', 'Iron Skin', '+15% squad HP until the run ends'], ['heal', '💊', 'Second Wind', 'Condition back to 100% right now']].map(b => '<button class="city-site" data-action="metro-buff" data-k="' + b[0] + '"><span class="cs-ico">' + b[1] + '</span><b>' + b[2] + '</b><small>' + b[3] + '</small></button>').join('') + '</div>';
    else h += '<div class="city-sites">' + r.doors.map((d, i) => { const x = d === 'boss' ? { ico: '☠️', n: 'THE LAST PLATFORM', d: 'The Tunnel Mother. Enemy power ' + fmt(Math.round(linePower(r.line) * 1.7)) + '.' } : DOOR[d]; return '<button class="city-site" data-action="metro-door" data-i="' + i + '"><span class="cs-ico">' + x.ico + '</span><b>' + x.n + '</b><small>' + x.d + '</small></button>'; }).join('') + '</div>';
    const empty = !Object.keys(r.res).length;
    h += '<div class="h-sec">IN THE PACKS</div><div class="city-sled">' + (empty ? '<span class="h-note">Nothing yet.</span>' : X.rewardChips(r.res) + ' ' + partChips(r.parts) + ' <span class="chip">✨ ' + r.cry + '</span>') + '</div>' +
      '<button class="btn wide ' + (empty ? 'ghost' : 'green') + '" data-action="metro-leave" style="margin-top:10px">' + (empty ? 'CLIMB BACK OUT' : 'RETREAT TO THE SURFACE WITH THE LOOT') + '</button>';
    return h;
  }
  function metroTab() {
    const m = F().metro, ready = m.cdAt <= now(), live = run && !run.over;
    return '<div class="end-hero"><div class="eh-num"><b>' + (m.line - 1) + '</b><small>lines cleared</small></div><div class="flex-1 min-w-0"><b>THE METRO · TUNNELS OF DEATH</b><div class="h-note">Under every ruined city lies a metro full of old-world supplies — and the things that moved in. Every run is different: three doors at each station, wounds that carry over, blessings that stack. Lose a fight and you keep only a quarter of the loot.</div>' +
      '<div class="h-note">Rewards: steel, food, old-world parts, Core Crystals — and a <b>relic</b> from the Tunnel Mother at station 8. Runs made: ' + m.runs + '.</div></div></div>' +
      Array.from({ length: Math.min(m.line, 12) }, (_, k) => m.line - k).map(l => '<div class="live-row' + (l === m.line ? ' on' : '') + '"><span class="lv-ico">🚇</span><div class="flex-1 min-w-0"><b>' + lineName(l) + (l === m.line ? ' · NEW' : ' · cleared') + '</b><div class="h-note">Mutant power ' + fmt(linePower(l)) + ' – ' + fmt(Math.round(linePower(l) * 1.7)) + ' · yours ' + fmt(FL.totalPower()) + '</div></div>' +
        '<button class="btn sm ' + (ready || live ? 'red' : 'ghost off') + '" data-action="metro-enter" data-l="' + l + '">' + (live ? 'CONTINUE RUN' : ready ? 'DESCEND' : 'RESTING ' + '<span class="cd" data-until="' + m.cdAt + '"></span>') + '</button></div>').join('');
  }

  /* ======================= MERCENARIES ======================= */
  const HOUR = 3600000;
  const MERCS = [
    { id: 'anja', n: '“Red” Anja', cls: 'Sniper', ico: '🎯', atk: 1.18, hp: 1, f: 5, c: { gems: 60 } },
    { id: 'bull', n: 'Bull Hanssen', cls: 'Shieldbearer', ico: '🛡️', atk: 1, hp: 1.22, f: 5, c: { gems: 60 } },
    { id: 'twins', n: 'The Kovač Twins', cls: 'Demolition', ico: '🧨', atk: 1.3, hp: 0.95, f: 3, c: { gems: 80 } },
    { id: 'doc', n: 'Doc Marrow', cls: 'Field Surgeon', ico: '💊', atk: 1, hp: 1.15, f: 8, c: { steel: 1800 } },
    { id: 'wolfe', n: 'Captain Wolfe', cls: 'Veteran Officer', ico: '🎖️', atk: 1.12, hp: 1.12, f: 6, c: { gems: 110 } },
    { id: 'rook', n: 'Rook', cls: 'Scavenger Scout', ico: '🔍', atk: 1.08, hp: 1.05, f: 10, c: { food: 2200 } },
    { id: 'ash', n: 'Ashfall Company', cls: 'Heavy Platoon', ico: '🚀', atk: 1.25, hp: 1.2, f: 4, c: { gems: 180 } },
    { id: 'nun', n: 'Sister Vale', cls: 'Zealot', ico: '🔥', atk: 1.4, hp: 0.85, f: 3, c: { gems: 90 } },
  ];
  const JOBS = [
    { n: 'Escort a coal convoy', ico: '🚚', h: 0.5, need: 400, r: { steel: 900, food: 700 } },
    { n: 'Guard a trading post', ico: '🛡️', h: 2, need: 700, r: { steel: 2600, gems: 15 } },
    { n: 'Train a rival clan\'s recruits', ico: '🥊', h: 2, need: 600, r: { food: 3000, shards: 8 } },
    { n: 'Hunt a wolf pack for bounty', ico: '🐺', h: 1, need: 500, r: { food: 1800, cry: 6 } },
    { n: 'Bodyguard for a merchant prince', ico: '👑', h: 6, need: 1200, r: { gems: 60, steel: 5000 } },
    { n: 'Clear a collapsed tunnel', ico: '⛏️', h: 4, need: 900, r: { steel: 6000, cry: 14 } },
    { n: 'Teach at the hero academy', ico: '📖', h: 6, need: 1000, r: { shards: 25, gems: 20 } },
  ];
  /* every mercenary is also a real fighter in battle: registered as a guest hero with a portrait */
  const MK = { anja: 1.1, bull: 1.25, twins: 1.0, doc: 0.8, wolfe: 1.2, rook: 0.9, ash: 1.4, nun: 1.1 };
  const MLOOK = { anja: ['#f0c7a0', '#c2371f', 'long'], bull: ['#d8a27a', '#3a2c22', 'short'], twins: ['#e6b48c', '#ffe14a', 'mohawk'], doc: ['#f2cdb0', '#d9dfe8', 'slick'], wolfe: ['#c98f6b', '#5a3a22', 'slick'], rook: ['#b9825c', '#1c1c28', 'hood'], ash: ['#e3d2c0', '#5a6a80', 'short'], nun: ['#f6d9c4', '#f4f7fb', 'hood'] };
  MERCS.forEach(m => { const l = MLOOK[m.id]; FL.HERO['m_' + m.id] = { id: 'm_' + m.id, name: m.n, title: m.cls, cls: m.cls, clsIcon: m.ico, rarity: 'SR', base: 400, tank: m.id === 'bull', merc: true,
    look: { skin: l[0], hair: l[1], hairStyle: l[2], beard: m.id === 'bull' || m.id === 'wolfe', goggles: m.id === 'twins', coat: '#4a4f5c', accent: '#ffc93c', bg: D.RARITY.SR.bg, key: 'm_' + m.id } }; });
  X.battleGuests = () => { const f = S().meta && F(); if (!f) return []; return Object.keys(f.merc.hired).filter(id => f.merc.hired[id].left > 0 && MK[id]).map(id => ({ id: 'm_' + id, k: MK[id] })); };
  const hourKey = () => Math.floor(now() / HOUR);
  const offers = () => { const k = hourKey(), out = []; for (let i = 0; out.length < 3 && i < 20; i++) { const m = MERCS[Math.floor(rnd(k * 7 + i) * MERCS.length)]; if (out.indexOf(m) < 0) out.push(m); } return out; };
  const jobOffers = () => { const k = hourKey(), out = []; for (let i = 0; out.length < 3 && i < 20; i++) { const j = JOBS[Math.floor(rnd(k * 11 + i + 3) * JOBS.length)]; if (out.indexOf(j) < 0) out.push(j); } return out; };
  const mercCost = m => { const c = {}, k = m.c.gems ? 1 : X.stageK(); Object.keys(m.c).forEach(x => { c[x] = Math.round(m.c[x] * k / 10) * 10; }); return c; };
  const onJob = id => F().merc.jobs.some(j => j.hero === id);
  const idleHeroes = () => Object.keys(S().heroes).filter(id => S().squad.indexOf(id) < 0 && !onJob(id) && !Object.keys(F().rigs).some(r => F().rigs[r].guard === id));
  X.battleMods.push(() => {
    const f = S().meta && F(); if (!f) return null; const o = { atk: 1, hp: 1 }; let any = false;
    Object.keys(f.merc.hired).forEach(id => { const m = MERCS.find(x => x.id === id), h = f.merc.hired[id]; if (!m || h.left <= 0) return; o.atk *= m.atk; o.hp *= m.hp; h.left--; any = true; if (h.left <= 0) { delete f.merc.hired[id]; setTimeout(() => toast(m.ico + ' ' + m.n + '\'s contract is over. They take their pay and go.'), 1500); } });
    return any ? o : null;
  });
  function mercTab() {
    const f = F().merc, hired = Object.keys(f.hired), idle = idleHeroes();
    let h = '<div class="hub-sum">🤝 <b>The Mercenary Market.</b> A hired gun joins every fight as an extra fighter and lifts the whole squad for a set number of battles — any battle: raids, the Descent, the Metro, ambushes. Up to 2 contracts at once. Offers change every hour: <span class="cd" data-until="' + (hourKey() + 1) * HOUR + '"></span>.</div>';
    h += '<div class="h-sec">UNDER CONTRACT · ' + hired.length + ' / 2</div>' + (hired.length ? hired.map(id => { const m = MERCS.find(x => x.id === id); return '<div class="live-row on"><span class="lv-ico">' + m.ico + '</span><div class="flex-1 min-w-0"><b>' + m.n + ' · ' + m.cls + '</b><div class="h-note">Squad attack ×' + m.atk.toFixed(2) + ' · squad HP ×' + m.hp.toFixed(2) + '</div></div><span class="chip">' + f.hired[id].left + ' battles left</span></div>'; }).join('') : '<div class="h-note" style="padding:4px 2px">Nobody on the payroll.</div>');
    h += '<div class="h-sec">FOR HIRE THIS HOUR</div>' + offers().map(m => { const c = mercCost(m), has = !!f.hired[m.id], ok = !has && hired.length < 2 && FL.canAfford(c);
      return '<div class="live-row"><span class="lv-ico">' + m.ico + '</span><div class="flex-1 min-w-0"><b>' + m.n + ' · ' + m.cls + '</b><div class="h-note">Extra fighter at <b>' + Math.round(MK[m.id] * 100) + '%</b> of your average hero · squad attack <b>×' + m.atk.toFixed(2) + '</b> · squad HP <b>×' + m.hp.toFixed(2) + '</b> · for ' + m.f + ' battles</div></div>' +
        (has ? '<span class="chip">✔ Hired</span>' : '<button class="btn sm ' + (ok ? 'green' : 'ghost off') + '" data-action="merc-hire" data-id="' + m.id + '">HIRE · ' + X.rewardChips(c).replace(/<\/?span[^>]*>/g, '') + '</button>') + '</div>'; }).join('');
    h += '<div class="h-sec">📋 RENT OUT YOUR HEROES · ' + f.jobs.length + ' / 2 away · idle heroes: ' + (idle.length ? idle.map(id => HERO[id].name).join(', ') : 'none — only heroes outside the squad can go') + '</div>' +
      f.jobs.map(j => { const d = JOBS.find(x => x.n === j.job), done = j.endsAt <= now(); return '<div class="live-row' + (done ? ' on' : '') + '"><span class="lv-ico">' + d.ico + '</span><div class="flex-1 min-w-0"><b>' + HERO[j.hero].name + ' — ' + d.n + '</b><div class="h-note">Pay: ' + jobChips(j.r) + '</div></div>' + (done ? '<button class="btn sm green" data-action="merc-claim" data-h="' + j.hero + '">COLLECT PAY</button>' : '<span class="chip">back in <span class="cd" data-until="' + j.endsAt + '"></span></span>') + '</div>'; }).join('') +
      jobOffers().map((d, i) => { const best = idle.slice().sort((a, b) => FL.heroPower(b) - FL.heroPower(a))[0], k = best ? clamp(FL.heroPower(best) / (d.need * X.stageK()), 0.5, 1.5) : 0, taken = f.taken[hourKey() + ':' + d.n];
        return '<div class="live-row"><span class="lv-ico">' + d.ico + '</span><div class="flex-1 min-w-0"><b>' + d.n + '</b><div class="h-note">' + (d.h < 1 ? d.h * 60 + ' min' : d.h + ' h') + ' · wants power ' + fmt(Math.round(d.need * X.stageK())) + ' · pay ' + jobChips(jobPay(d, k || 1)) + (best ? ' · would send <b>' + HERO[best].name + '</b> (' + Math.round(k * 100) + '% pay)' : '') + '</div></div>' +
          (taken ? '<span class="chip">✔ Taken</span>' : '<button class="btn sm ' + (best && f.jobs.length < 2 ? 'green' : 'ghost off') + '" data-action="merc-job" data-i="' + i + '">SEND</button>') + '</div>'; }).join('');
    return h;
  }
  const jobPay = (d, k) => { const o = {}, sk = X.stageK(); Object.keys(d.r).forEach(x => { o[x] = Math.round(d.r[x] * k * (x === 'steel' || x === 'food' ? sk : 1)); }); return o; };
  const jobChips = r => X.rewardChips(r) + (r.shards ? ' <span class="chip">🔷 ' + r.shards + '</span>' : '') + (r.cry ? ' <span class="chip">✨ ' + r.cry + '</span>' : '');

  /* ======================= EXTRACTORS ======================= */
  const RIGS = [
    { id: 'eu_oil', reg: 'eu', n: 'Ploiești Oil Field', kind: 'oil', pw: 1400, k: 1 },
    { id: 'na_geo', reg: 'na', n: 'Yellowstone Geothermal Well', kind: 'geo', pw: 5200, k: 2 },
    { id: 'as_oil', reg: 'as', n: 'Baku Offshore Rig', kind: 'oil', pw: 15000, k: 4 },
    { id: 'sa_oil', reg: 'sa', n: 'Maracaibo Derricks', kind: 'oil', pw: 36000, k: 7 },
    { id: 'af_geo', reg: 'af', n: 'Rift Valley Steam Vents', kind: 'geo', pw: 60000, k: 10 },
    { id: 'an_geo', reg: 'an', n: 'Erebus Magma Tap', kind: 'geo', pw: 105000, k: 15 },
  ];
  const RIG_MAX = 25, CAP_H = 8;
  const rigRate = (d, r) => 2500 * d.k * r.lv * (r.guard && S().heroes[r.guard] ? 1.25 : 1);
  const rigStored = (d, r) => (r.broken ? r.held || 0 : Math.floor((r.held || 0) + rigRate(d, r) * Math.min(CAP_H, (now() - r.at) / HOUR)));
  const geoCut = r => 0.03 + 0.004 * r.lv;
  const rigUp = r => ({ steel: Math.round(2500 * Math.pow(1.38, r.lv - 1) / 100) * 100, parts: { spares: 2 + r.lv, seal: 1 + Math.floor(r.lv / 2) } });
  const threat = (d, r) => Math.round(d.pw * (0.45 + 0.06 * r.lv));
  const repairCost = (d, r) => ({ steel: Math.round(1200 * d.k * (1 + r.lv * 0.3) / 100) * 100 });
  X.mults.push(k => {
    const f = S().meta && F(); if (!f || k !== 'coal') return 1;
    let m = 1; RIGS.forEach(d => { const r = f.rigs[d.id]; if (r && d.kind === 'geo' && !r.broken) m *= 1 - geoCut(r); });
    return Math.max(0.5, m);
  });
  let pendingRig = null;
  function rigTab() {
    const f = F(), owned = RIGS.filter(d => f.rigs[d.id]).length;
    let h = '<div class="hub-sum">🏗️ <b>Extractors.</b> Oil fields pump Coal-grade fuel around the clock; geothermal wells feed heat straight into the boiler and cut Coal burn for good. Each one is a site on the World Map: bring the train there to capture it, then upgrade it and leave a hero behind as garrison — raiders come for every working rig. You hold <b>' + owned + ' / ' + RIGS.length + '</b>.</div>';
    RIGS.forEach(d => {
      const r = f.rigs[d.id], open = !!S().map.unlocked[d.reg], reg = FL.WM.REG[d.reg] ? FL.WM.REG[d.reg].name : d.reg, ico = d.kind === 'oil' ? '🏗️' : '♨️';
      if (!r) {
        const mine = FL.totalPower(), col = mine >= d.pw * 1.1 ? '#7dffa8' : mine >= d.pw * 0.85 ? '#ffe169' : '#ff8a7a';
        h += '<div class="live-row"><span class="lv-ico">' + ico + '</span><div class="flex-1 min-w-0"><b>' + d.n + '</b><div class="h-note">' + reg + ' · ' + (d.kind === 'oil' ? 'oil field: ' + fmt(2500 * d.k) + ' Coal / hour per level' : 'geothermal well: Coal burn −3.4% and more per level') + ' · held by raiders, power <b style="color:' + col + '">' + fmt(d.pw) + '</b></div></div>' +
          (open ? (S().map.pos === d.reg + '_rig' && !S().map.travel ? '<button class="btn sm red" data-action="rig-take" data-id="' + d.id + '">⚔️ CAPTURE</button>' : '<button class="btn sm" data-action="rig-map" data-id="' + d.id + '">🌍 TRAVEL THERE</button>') : '<span class="chip">🔒 Unlock ' + reg + ' on the World Map</span>') + '</div>';
        return;
      }
      const st = rigStored(d, r), up = rigUp(r), max = r.lv >= RIG_MAX, okUp = !max && FL.canAfford({ steel: up.steel }) && W().hasParts(up.parts), g = r.guard && S().heroes[r.guard] ? r.guard : null, gp = g ? FL.heroPower(g) : 0, th = threat(d, r);
      h += '<div class="rig-card' + (r.broken ? ' broken' : '') + '"><div class="live-row" style="margin:0;border:0;background:none;padding:0"><span class="lv-ico">' + ico + '</span><div class="flex-1 min-w-0"><b>' + d.n + ' · Lv ' + r.lv + '</b><div class="h-note">' + reg + ' · ' +
        (r.broken ? '<span class="lackt">SABOTAGED — nothing flows until it is repaired</span>' : d.kind === 'oil' ? '<b>' + fmt(Math.round(rigRate(d, r))) + '</b> Coal / hour · tank ' + fmt(st) + ' / ' + fmt(Math.round(rigRate(d, r) * CAP_H)) : 'Coal burn <b>−' + (geoCut(r) * 100).toFixed(1) + '%</b>, always on') + '</div>' +
        '<div class="h-note">Garrison: ' + (g ? '<b>' + HERO[g].name + '</b> (power ' + fmt(gp) + (d.kind === 'oil' ? ', output +25%' : '') + ')' : '<span class="lackt">nobody</span>') + ' · raider threat <b style="color:' + (gp >= th ? '#7dffa8' : '#ff8a7a') + '">' + fmt(th) + '</b> · next raid in <span class="cd" data-until="' + r.raidAt + '"></span></div></div>' +
        (r.broken ? '<button class="btn sm green" data-action="rig-fix" data-id="' + d.id + '">🔧 REPAIR · 🔩 ' + fmt(repairCost(d, r).steel) + '</button>' : d.kind === 'oil' ? '<button class="btn sm ' + (st > 0 ? 'green' : 'ghost off') + '" data-action="rig-collect" data-id="' + d.id + '">COLLECT 🪨 ' + fmt(st) + '</button>' : '') + '</div>' +
        '<div class="flex gap-2 flex-wrap items-center" style="margin-top:6px"><button class="btn sm" data-action="rig-guard" data-id="' + d.id + '">' + (g ? '👥 CHANGE GARRISON' : '👥 POST A HERO') + '</button>' + (g ? '<button class="btn sm ghost" data-action="rig-unguard" data-id="' + d.id + '">RECALL</button>' : '') +
        (max ? '<span class="chip">MAX LEVEL</span>' : '<button class="btn sm ' + (okUp ? 'green' : 'ghost off') + '" data-action="rig-up" data-id="' + d.id + '">⬆️ UPGRADE · 🔩 ' + fmt(up.steel) + ' ' + Object.keys(up.parts).map(k => PARTS()[k].ico + ' ' + up.parts[k]).join(' ') + '</button>') + '</div></div>';
    });
    return h;
  }
  function rigTick() {
    const f = F(), t = now();
    RIGS.forEach(d => {
      const r = f.rigs[d.id]; if (!r || t < r.raidAt) return;
      r.raidAt = t + rand(35, 70) * 60000;
      if (r.broken) return;
      const g = r.guard && S().heroes[r.guard] ? r.guard : null, th = threat(d, r);
      if (g && FL.heroPower(g) >= th) { r.wins = (r.wins || 0) + 1; FL.gain({ scrap: 2 }); toast('🛡️ ' + HERO[g].name + ' beat off raiders at ' + d.n + ' (+2 ⚙️)', 'good'); }
      else { r.held = d.kind === 'oil' ? Math.floor(rigStored(d, r) * 0.5) : 0; r.broken = true; toast('⚠️ Raiders sabotaged ' + d.n + (g ? ' — ' + HERO[g].name + ' was not strong enough' : ' — it had no garrison') + '. Repair it in the Frontier.', 'bad'); FL.emit('sfx:alarm'); say('Smoke on the horizon: raiders hit ' + d.n + '. ' + me() + ' will want that back.', 'alert'); }
      FL.afterChange(); X.refreshHub();
    });
  }
  FL.hooks.emit.push(type => {
    if (!pendingRig) return;
    if (type === 'side:rig:win') { const d = pendingRig; pendingRig = null; F().rigs[d.id] = { lv: 1, at: now(), held: 0, guard: null, broken: false, raidAt: now() + rand(35, 70) * 60000 }; toast((d.kind === 'oil' ? '🏗️ ' : '♨️ ') + d.n + ' captured! Post a hero as garrison before the raiders come back.', 'good'); say('The flag over ' + d.n + ' changed tonight. It flies ' + me() + '\'s colours now.'); FL.emit('rig'); FL.afterChange(); afterBattle(() => X.openHub('frontier')); }
    else if (type === 'side:rig:lose') { pendingRig = null; afterBattle(() => X.openHub('frontier')); }
  });
  function guardPickHTML() {
    const d = RIGS.find(x => x.id === FL.ui.rigPick), list = Object.keys(S().heroes).filter(id => S().squad.indexOf(id) < 0 && !onJob(id));
    return '<button class="btn sm ghost" data-action="rig-guard-back">‹ BACK</button><h3 class="hub-h3">👥 Who stays behind at ' + d.n + '?</h3><div class="h-note">Only heroes outside the fielded squad can garrison. A hero guards one site at a time. Raider threat here: <b>' + fmt(threat(d, F().rigs[d.id])) + '</b>.</div>' +
      (list.length ? '<div class="roster" style="grid-template-columns:repeat(8,1fr);margin-top:8px">' + list.map(id => '<button class="roster-item rar-' + HERO[id].rarity + '" data-action="rig-guard-set" data-h="' + id + '" title="' + HERO[id].name + '"><canvas width="128" height="128" data-portrait="' + id + '"></canvas><em>⚔️ ' + fmt(FL.heroPower(id)) + '</em></button>').join('') + '</div>' : '<div class="hub-sum" style="margin-top:8px">Every hero you own is in the squad or away on a contract. Recruit more heroes in the tavern.</div>');
  }

  /* ======================= TAB ======================= */
  const SUBS = [['metro', '🚇 Metro'], ['rigs', '🏗️ Extractors']]; /* mercenaries retired from the UI */
  function html() {
    const sub = FL.ui.frTab === 'merc' ? 'metro' : (FL.ui.frTab || 'metro');
    if (sub === 'rigs' && FL.ui.rigPick) return guardPickHTML();
    return '<div class="sub-tabs">' + SUBS.map(s => '<button class="sub-tab ' + (s[0] === sub ? 'on' : '') + '" data-action="fr-tab" data-v="' + s[0] + '">' + s[1] + '</button>').join('') + '</div>' + (sub === 'merc' ? mercTab() : sub === 'rigs' ? rigTab() : metroTab());
  }
  const badge = () => { const f = S().meta && F(); if (!f) return 0; return (f.metro.cdAt <= now() ? 1 : 0) + f.merc.jobs.filter(j => j.endsAt <= now()).length + RIGS.filter(d => f.rigs[d.id] && f.rigs[d.id].broken).length; };
  FL.hooks.boot.push(() => {
    const m = S().meta; if (!m) return;
    m.fr = Object.assign({ metro: null, merc: null, rigs: {} }, m.fr || {});
    m.fr.metro = Object.assign({ line: 1, cdAt: 0, runs: 0 }, m.fr.metro || {});
    m.fr.merc = Object.assign({ hired: {}, jobs: [], taken: {} }, m.fr.merc || {});
  });
  let acc = 0;
  FL.hooks.tick.push(dt => { acc += dt; if (acc > 3) { acc = 0; if (S().meta && F()) rigTick(); } });
  X.TABS.push({ id: 'frontier', icon: '🚇', name: 'Frontier', html, badge, hide: () => true }); /* retired from the menu */
  Object.assign(FL.ACTIONS, {
    'fr-open': () => { FL.ui.rigPick = null; X.openHub('frontier'); },
    'fr-tab': el => { FL.ui.frTab = el.dataset.v; FL.ui.rigPick = null; X.refreshHub(); },
    'metro-enter': el => enterMetro(+el.dataset.l),
    'metro-door': el => door(+el.dataset.i),
    'metro-buff': el => { const r = run; if (!r || !r.pickBuff) return; const k = el.dataset.k; if (k === 'atk') r.atk += 0.15; else if (k === 'hp') r.hp += 0.15; else r.cond = 1; r.pickBuff = false; r.log = k === 'heal' ? '💊 Second Wind: the squad is whole again.' : k === 'atk' ? '⚔️ Fury: +15% attack for the rest of the run.' : '🛡️ Iron Skin: +15% HP for the rest of the run.'; nextStation(); FL.emit('sfx:unlock'); FL.refreshModal(); },
    'metro-leave': () => { const r = run; if (!r || r.over) return; if (!Object.keys(r.res).length) { r.over = true; run = null; FL.closeModal(); return X.openHub('frontier'); } r.log = 'The squad hauls the packs up the rope, one at a time.'; finishRun('leave'); FL.refreshModal(); },
    'merc-hire': el => { const f = F().merc, m = MERCS.find(x => x.id === el.dataset.id); if (!m || f.hired[m.id]) return; if (Object.keys(f.hired).length >= 2) return toast('Two contracts at most — wait until one runs out', 'bad'); const c = mercCost(m); if (!FL.canAfford(c)) return FL.deny(c); FL.pay(c); f.hired[m.id] = { left: m.f }; toast(m.ico + ' ' + m.n + ' signed on for ' + m.f + ' battles', 'good'); FL.emit('merc'); FL.emit('sfx:claim'); FL.afterChange(); X.refreshHub(); },
    'merc-job': el => { const f = F().merc, d = jobOffers()[+el.dataset.i], idle = idleHeroes().sort((a, b) => FL.heroPower(b) - FL.heroPower(a)); if (!d || f.taken[hourKey() + ':' + d.n]) return; if (f.jobs.length >= 2) return toast('Two heroes away at most', 'bad'); if (!idle.length) return toast('No idle hero — only heroes outside the squad can take contracts', 'bad');
      const id = idle[0], k = clamp(FL.heroPower(id) / (d.need * X.stageK()), 0.5, 1.5); f.jobs.push({ hero: id, job: d.n, endsAt: now() + d.h * HOUR, r: jobPay(d, k) }); f.taken = {}; f.taken[hourKey() + ':' + d.n] = 1; toast(d.ico + ' ' + HERO[id].name + ' left for the job: ' + d.n, 'good'); FL.afterChange(); X.refreshHub(); },
    'merc-claim': el => { const f = F().merc, i = f.jobs.findIndex(j => j.hero === el.dataset.h); if (i < 0 || f.jobs[i].endsAt > now()) return; const j = f.jobs.splice(i, 1)[0]; X.grant(j.r, FL.ui.mx, FL.ui.my - 20); if (j.r.shards && S().heroes[j.hero]) S().heroes[j.hero].shards += j.r.shards; if (j.r.cry) window.FLEnd.addCry(j.r.cry); toast('🤝 ' + HERO[j.hero].name + ' is back with the pay', 'good'); FL.emit('contract'); FL.emit('sfx:claim'); FL.renderHeroBar(); FL.afterChange(); X.refreshHub(); },
    'rig-map': el => { const d = RIGS.find(x => x.id === el.dataset.id), id = d.reg + '_rig', n = FL.WM.node(id); FL.closeModal(); FL.ACTIONS['map-open']({ dataset: {} }); if (n) { FL.ui.mapSel = id; FL.WM.centerOn(n.x, n.y); FL.WM.cam.follow = false; FL.renderMapCard(true); } },
    'rig-take': el => { const d = RIGS.find(x => x.id === el.dataset.id); if (!d || F().rigs[d.id] || !S().map.unlocked[d.reg]) return; if (S().map.pos !== d.reg + '_rig') return toast('Bring the train to ' + d.n + ' on the World Map first', 'bad'); pendingRig = d; FL.openModal('raid', () => '', true); FL.startBattle({ n: 0, side: 'rig', region: 'Extractor assault · ' + d.n, kind: 'raider', boss: false, title: 'Rig Garrison', power: d.pw, rewards: { steel: Math.round(1500 * d.k), scrap: 4 + d.k } }); },
    'rig-collect': el => { const d = RIGS.find(x => x.id === el.dataset.id), r = F().rigs[d.id]; if (!r || r.broken) return; const n = rigStored(d, r); if (n <= 0) return; r.held = 0; r.at = now(); FL.gain({ coal: n }, FL.ui.mx, FL.ui.my - 20); FL.emit('sfx:claim'); FL.afterChange(); X.refreshHub(); },
    'rig-fix': el => { const d = RIGS.find(x => x.id === el.dataset.id), r = F().rigs[d.id]; if (!r || !r.broken) return; const c = repairCost(d, r); if (!FL.canAfford(c)) return FL.deny(c); FL.pay(c); r.broken = false; r.at = now(); toast('🔧 ' + d.n + ' is running again', 'good'); FL.emit('fix'); FL.afterChange(); X.refreshHub(); },
    'rig-up': el => { const d = RIGS.find(x => x.id === el.dataset.id), r = F().rigs[d.id]; if (!r || r.lv >= RIG_MAX) return; const u = rigUp(r), c = { steel: u.steel }; if (!FL.canAfford(c)) return FL.deny(c); if (!W().hasParts(u.parts)) return toast('Not enough old-world parts — scavenge ruined cities or run the Metro', 'bad');
      r.held = rigStored(d, r); r.at = now(); FL.pay(c); const neg = {}; Object.keys(u.parts).forEach(k => { neg[k] = -u.parts[k]; }); W().addParts(neg); r.lv++; toast('⬆️ ' + d.n + ' upgraded to Lv ' + r.lv, 'good'); FL.emit('rigUp'); FL.emit('sfx:claim'); FL.afterChange(); X.refreshHub(); },
    'rig-guard': el => { FL.ui.rigPick = el.dataset.id; X.refreshHub(); },
    'rig-guard-back': () => { FL.ui.rigPick = null; X.refreshHub(); },
    'rig-guard-set': el => { const f = F(), id = el.dataset.h, d = RIGS.find(x => x.id === FL.ui.rigPick), r = f.rigs[d.id]; Object.keys(f.rigs).forEach(k => { if (f.rigs[k].guard === id) f.rigs[k].guard = null; }); r.held = rigStored(d, r); r.at = now(); r.guard = id; FL.ui.rigPick = null; toast('👥 ' + HERO[id].name + ' now garrisons ' + d.n, 'good'); FL.afterChange(); X.refreshHub(); },
    'rig-unguard': el => { const d = RIGS.find(x => x.id === el.dataset.id), r = F().rigs[d.id]; r.held = rigStored(d, r); r.at = now(); r.guard = null; FL.afterChange(); X.refreshHub(); },
  });
  window.FLFrontier = { enterMetro, openRig: () => { FL.ui.frTab = 'rigs'; FL.ui.rigPick = null; X.openHub('frontier'); } };
})();
