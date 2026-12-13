'use strict';
/* EMBERAIL — state, game loop, systems, UI */
(function () {
  const D = window.DATA, Eng = window.Engine, WM = window.WorldMap;
  const narrowHud = window.matchMedia ? matchMedia('(max-width: 760px) and (orientation: portrait)') : { matches: false };
  const fullTxt = cap => narrowHud.matches ? 'FULL' : 'FULL · ' + fmt(cap);
  const HERO = {}; D.HEROES.forEach(h => { HERO[h.id] = h; });
  const TECHS = {}; Object.keys(D.TECH).forEach(b => D.TECH[b].list.forEach(t => { TECHS[t.id] = Object.assign({ branch: b }, t); }));
  const SAVE_KEY = 'frostline.save.v1';
  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
  const now = () => Date.now();
  const rand = (a, b) => a + Math.random() * (b - a);
  const pick = a => a[Math.floor(Math.random() * a.length)];
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  /* idle-game notation: k, M, B, T, then aa, ab … az, ba, bb … for ever */
  const SUF = ['', 'k', 'M', 'B', 'T'];
  const suf = e => (e < SUF.length ? SUF[e] : String.fromCharCode(97 + Math.floor((e - 5) / 26) % 26) + String.fromCharCode(97 + (e - 5) % 26));
  const fmt = n => {
    n = Math.floor(n);
    if (!isFinite(n)) return '∞';
    if (Math.abs(n) < 1e4) return n.toLocaleString('en-US');
    if (Math.abs(n) < 1e6) return (n / 1e3).toFixed(1) + 'k';
    const e = Math.floor(Math.log10(Math.abs(n)) / 3);
    return (n / Math.pow(1000, e)).toFixed(2) + suf(e);
  };
  const fmtTime = ms => {
    const s = Math.max(0, Math.ceil(ms / 1000)), m = Math.floor(s / 60);
    return (m < 10 ? '0' : '') + m + ':' + (s % 60 < 10 ? '0' : '') + (s % 60);
  };
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  /* ======================= STATE ======================= */
  let S;
  const ui = {
    hover: null, sel: null, modal: null, render: null, locked: false, heroSel: 'kael',
    zoom: null, assignAt: null, techTab: 'eco', fuseKey: null, map: false, mapSel: null, travel: null, mapSig: '', mapAcc: 0, mapLast: 0, pulling: false, pullHTML: '', battle: null, frozen: false, noSave: false,
    prodAcc: 0, hudAcc: 0, drawerSig: '', mx: innerWidth / 2, my: innerHeight / 2, lastPower: 0, shopRes: null,
  };

  function defaultState() {
    const heroes = {};
    D.HEROES.filter(h => h.starter).forEach(h => { heroes[h.id] = { level: 1, stars: D.RARITY[h.rarity].stars, shards: 0 }; });
    return {
      v: 1,
      res: { coal: 320, food: 400, steel: 300, gems: 150, scrap: 10 },
      wagons: [{ type: 'engine', level: 1 }, { type: 'greenhouse', level: 1 }, { type: 'workshop', level: 1 }],
      heroes, squad: ['kael', 'mira', 'bram', 'juno'],
      quest: { idx: 0, progress: 0 },
      chestAt: now() + 45000, freeGemsAt: 0,
      stage: 1, pity: 0, gemsSpent: 0, seenIntro: false, last: now(),
      assign: {}, crop: 'potato', berryAcc: 0, herd: 'chicken', pigAcc: 0, unrest: 0, mutiny: null, prisoners: 0, trained: 0, ammo: 'standard', heat: 0, overdriveUntil: 0,
      event: null, nextEventAt: now() + 50000, autoUlt: false,
      map: { pos: 'eu', unlocked: { eu: 1 }, done: {}, cd: {}, job: null, travel: null, pass: {}, v: 2 },
      tech: { levels: {}, active: null, tokens: 3 }, gear: { inv: {}, eq: {} },
      morale: 100, buffs: { feast: 0, spar: 0, steam: 0 }, sparCd: 0, movie: null, casino: { freeDay: '', acc: 0 }, gymAcc: 0, tickets: 0,
    };
  }
  function load() {
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      if (!raw) return defaultState();
      const s = JSON.parse(raw), d = defaultState();
      if (!s || s.v !== 1 || !Array.isArray(s.wagons) || !s.res || !s.heroes) return d;
      const out = Object.assign(d, s);
      out.res = Object.assign({ coal: 0, food: 0, steel: 0, gems: 0, scrap: 10 }, s.res);
      out.wagons = s.wagons.filter(w => D.WAGONS[w.type]);
      for (const id in out.heroes) if (!HERO[id]) delete out.heroes[id];
      out.squad = (s.squad || []).filter(id => out.heroes[id]);
      Object.keys(out.heroes).forEach(id => { if (out.squad.length < 4 && !out.squad.includes(id)) out.squad.push(id); });
      const seen = {}, as = out.assign || {};
      out.assign = {};
      for (const t in as) {
        if (!D.WAGONS[t]) continue;
        out.assign[t] = [0, 1].map(i => { const id = (as[t] || [])[i]; if (id && out.heroes[id] && !seen[id]) { seen[id] = 1; return id; } return null; });
      }
      if (out.event && !out.wagons.some(w => w.type === out.event.type)) out.event = null;
      const st0 = s.tech || {}, sg = s.gear || {};
      out.tech = { levels: st0.levels || {}, active: st0.active && TECHS[st0.active.id] ? st0.active : null, tokens: st0.tokens == null ? 3 : st0.tokens };
      out.gear = { inv: sg.inv || {}, eq: sg.eq || {} };
      // legacy per-hero "gear level" (old Craft Gear) becomes real common gear pieces
      for (const id in out.heroes) {
        const g = out.heroes[id].gear || 0;
        for (let i = 0; i < g; i++) { const k = ['rifle', 'vest', 'visor', 'boots'][i % 4] + ':0'; out.gear.inv[k] = (out.gear.inv[k] || 0) + 1; }
        out.heroes[id].gear = 0;
      }
      const dm = defaultState().map, sm = s.map || {};
      out.map = { pos: sm.travel || sm.pos || dm.pos, unlocked: Object.assign({ eu: 1 }, sm.unlocked), done: sm.done || {}, cd: sm.cd || {}, job: sm.job || null, travel: null, pass: sm.pass || {}, v: 2 };
      // saves from before the boss-guarded bridges keep every bridge they could already cross
      if (sm.v !== 2) WM.LINKS.forEach(l => { if (out.map.unlocked[l.a] && out.map.unlocked[l.b]) out.map.pass[l.guard] = 1; });
      if (!WM.REG[out.map.pos] && !WM.node(out.map.pos)) out.map.pos = 'eu';
      if (out.map.job && !WM.node(out.map.job.id)) out.map.job = null;
      return out;
    } catch (e) { return defaultState(); }
  }
  function save() {
    if (ui.noSave) return;
    try { localStorage.setItem(SAVE_KEY, JSON.stringify(S)); } catch (e) { /* storage unavailable */ }
  }

  /* ======================= DERIVED ======================= */
  const wLvl = type => S.wagons.reduce((a, w) => a + (w.type === type ? w.level : 0), 0);
  const vipLevel = () => 1 + D.VIP_STEPS.filter(t => S.gemsSpent >= t).length;
  const nAssigned = t => (S.assign[t] || []).filter(Boolean).length;
  const overdrive = () => S.overdriveUntil > now();
  const regK = () => (window.FLRegion && S && S.meta ? window.FLRegion.k() : 1);
  const costK = () => (window.FLRegion && S && S.meta ? window.FLRegion.costK() : 1);   // prices grow slower than production from region to region
  const baseMult = () => regK() * D.F.engineBoost(wLvl('engine')) * (wLvl('lab') ? D.F.labBoost(wLvl('lab')) : 1) * (1 + 0.03 * (vipLevel() - 1)) * (1 + 0.1 * aw('lab')) * (wLvl('reactor') ? D.F.reactorBoost(wLvl('reactor')) * (1 + 0.06 * aw('reactor')) : 1);
  const LIFE = ['restaurant', 'gym', 'casino', 'spa', 'cinema'];
  const buff = k => (S.buffs[k] || 0) > now();
  const movieOn = type => !!S.movie && S.movie.type === type && S.movie.until > now();
  const moraleRate = () => (S.meta && S.meta.shieldUntil > now() ? 0.06 : 0) - 0.06 + (ui.starving ? -0.25 : 0) + (S.crop === 'wheat' && wLvl('greenhouse') ? 0.01 : 0) + (S.herd === 'cow' && wLvl('ranch') ? 0.0083 : 0) + 0.03 * wLvl('restaurant') * (1 + 0.25 * aw('restaurant')) + 0.012 * LIFE.filter(t => t !== 'restaurant' && wLvl(t)).length;
  const cinemaBonus = () => (wLvl('cinema') ? 0.15 + 0.03 * (wLvl('cinema') - 1) + 0.03 * aw('cinema') : 0) + (movieOn('scifi') ? 0.15 : 0);
  const restK = () => 1 + 0.02 * wLvl('restaurant') * (1 + 0.25 * aw('restaurant'));
  const warmMult = () => baseMult() * restK() * (overdrive() ? 1.5 : 1) * (S.morale >= 80 ? 1.25 : 1) * (buff('feast') ? 1.2 : 1);   // the dredger is not slowed by a cold furnace
  const coldK = () => (ui.frozen ? (buff('steam') ? 0.8 : 0.5) : 1);
  const prodMult = () => warmMult() * coldK() * (S.mutiny ? 0.6 : 1);
  /* ---- farming: crops in the Greenhouse, a herd in the Livestock Car, and a crew that eats ---- */
  const CROPS = {
    potato: { n: 'Potatoes', ico: '🥔', lv: 1, k: 1, d: 'Hardy and fast: full Food output.' },
    berry: { n: 'Frostberries', ico: '🫐', lv: 1, k: 0.6, d: '60% Food, but a harvest every 20s pays Gems.' },
    wheat: { n: 'Winter Wheat', ico: '🌾', lv: 3, k: 0.85, d: '85% Food. Fresh bread every morning: +0.6 morale / min.' },
    cabbage: { n: 'Frost Cabbage', ico: '🥬', lv: 5, k: 1.3, d: '130% Food, but the heat lamps burn +12% coal.' },
    mushroom: { n: 'Cave Mushrooms', ico: '🍄', lv: 8, k: 0.8, d: '80% Food. Grows in the dark: no penalty when the engine is cold.' },
  };
  const HERDS = {
    chicken: { n: 'Chickens', ico: '🐔', lv: 1, k: 1, d: 'Eggs every day: steady, full Food output.' },
    pig: { n: 'Pigs', ico: '🐖', lv: 3, k: 0.7, d: '70% Food, plus a butcher\'s batch every 60s: a big Food burst and +2 morale.' },
    cow: { n: 'Cows', ico: '🐄', lv: 6, k: 0.5, d: '50% Food, but milk and beef cut crew rations by 25% and add +0.5 morale / min.' },
  };
  const crop = () => CROPS[S.crop] || CROPS.potato, herd = () => HERDS[S.herd] || HERDS.chicken;
  const ranchBase = () => (wLvl('ranch') ? 1.6 * wLvl('ranch') * metaK('food') * (1 + 0.25 * aw('ranch')) * herd().k : 0);
  /* rations: every crew member eats, and a bigger train feeds them better */
  const foodEat = () => crew() * 0.045 * Math.pow(1.1, wLvl('engine') - 1) * (wLvl('ranch') && S.herd === 'cow' ? 0.75 : 1);
  const foodNet = () => foodBase() * prodMult() - foodEat();
  const brigCells = () => (wLvl('brig') ? 2 + wLvl('brig') : 0);
  const unrestK = () => Math.max(0.2, (1 - Math.min(0.6, 0.12 * wLvl('brig'))) * (1 - Math.min(0.5, 0.15 * aw('brig'))));
  const techLv = id => (S.tech.levels[id] || 0);
  const gearBonus = (id, type) => { const tr = (S.gear.eq[id] || {})[type]; return tr == null ? 0 : D.GEAR.types[type].vals[tr] / 100; };
  const gearMult = id => 1 + gearBonus(id, 'rifle') * 0.5 + gearBonus(id, 'vest') * 0.5 + gearBonus(id, 'visor') * 0.35 + gearBonus(id, 'boots') * 0.25;
  const upCost = (type, l) => {
    const c = D.upgradeCost(type, l), k = (1 - 0.05 * techLv('modular')) * costK(), o = {};
    for (const key in c) o[key] = Math.max(5, Math.round(c[key] * k / 5) * 5);
    return o;
  };
  const foodBase = () => (wLvl('greenhouse') ? D.F.foodRate(wLvl('greenhouse')) * metaK('food') * (1 + 0.1 * techLv('hydro')) * (1 + 0.25 * aw('greenhouse')) * crop().k * (S.crop === 'mushroom' ? 1 / coldK() : 1) : 0) + ranchBase();
  const steelBase = () => (wLvl('workshop') ? D.F.steelRate(wLvl('workshop')) * metaK('steel') * (1 + 0.1 * techLv('mining')) * (1 + 0.25 * aw('workshop')) * (1 + 0.02 * (S.prisoners || 0)) : 0);
  const coalBase = () => (wLvl('dredger') ? D.F.coalRate(wLvl('dredger')) * (1 + 0.25 * aw('dredger')) : 0);
  const coalBurn = () => D.F.coalBurn(wLvl('engine')) * metaK('coal') * Math.max(0.4, 1 - 0.12 * aw('engine')) * (1 - 0.06 * techLv('thermal')) * Math.max(0.5, 1 - Math.min(0.3, 0.05 * wLvl('spa')) - 0.03 * aw('spa')) * (buff('steam') ? 0.9 : 1) * (S.crop === 'cabbage' && wLvl('greenhouse') ? 1.12 : 1);
  const crew = () => S.wagons.reduce((a, w) => a + D.WAGONS[w.type].crew, 0);
  const crewCap = () => 15 + D.F.engineCrew(wLvl('engine')) + (wLvl('barracks') ? D.F.barracksCrew(wLvl('barracks')) : 0) + Math.round(3 * aw('barracks')) + (wLvl('medbay') ? D.F.medbayCrew(wLvl('medbay')) + Math.round(3 * aw('medbay')) : 0) + 2 * S.trained;
  const buildable = () => D.BUILDABLE.filter(t => !wLvl(t) || (D.WAGONS[t].repeat && S.wagons.filter(w => w.type === t).length < (D.WAGONS[t].max || 10)));
  const buildCost = t => {
    const def = D.WAGONS[t], n = def.repeat ? S.wagons.filter(w => w.type === t).length : 0, c = {};
    for (const k in def.build) c[k] = Math.round(def.build[k] * Math.pow(1.6, n) * costK() / 10) * 10;
    return c;
  };
  const storageCap = () => Math.round(50000 * Math.pow(1.4, wLvl('engine') - 1) * regK() * (window.FLMods && S && S.meta ? window.FLMods.store() : 1) * (window.FLWork && S && S.meta ? window.FLWork.store() : 1));
  const addCapped = (k, v) => { const c = storageCap(); if (S.res[k] < c) S.res[k] = Math.min(c, S.res[k] + v); };
  /* hero-in-wagon weight: grows 2% per hero level, x1.4 in the hero's specialty wagon */
  const heroW0 = (id, type, lvl) => (1 + 0.02 * (lvl - 1)) * (HERO[id].spec === type ? 1.4 : 1);
  const heroW = (id, type) => (S.heroes[id] ? heroW0(id, type, S.heroes[id].level) : 0);
  const aw = t => (S.assign[t] || []).reduce((a, id) => a + (id ? heroW(id, t) : 0), 0);
  const SLOT = {
    engine: { v: 12, pre: '-', unit: '% Coal burn', short: '% Coal' }, greenhouse: { v: 25, unit: '% Food output', short: '% Food' },
    workshop: { v: 25, unit: '% Steel output', short: '% Steel' }, turret: { v: 20, unit: '% Turret power', short: '% Turret' },
    barracks: { v: 3, unit: ' Crew capacity', short: ' Crew' }, lab: { v: 10, unit: '% All production', short: '% Prod' },
    medbay: { v: 3, unit: ' Crew capacity', short: ' Crew' }, reactor: { v: 6, unit: '% All production', short: '% Prod' },
    artillery: { v: 20, unit: '% Artillery power', short: '% Artillery' },
    restaurant: { v: 25, unit: '% restaurant bonus', short: '% Restaurant' }, gym: { v: 1, unit: ' Shard / min for this hero', short: ' Shard/min' },
    casino: { v: 20, unit: '% Casino income', short: '% Casino' }, spa: { v: 3, pre: '-', unit: '% Coal burn', short: '% Coal' },
    cinema: { v: 3, unit: '% Research speed', short: '% Research' }, dredger: { v: 25, unit: '% Coal output', short: '% Coal' },
    ranch: { v: 25, unit: '% Herd output', short: '% Herd' }, brig: { v: 15, pre: '-', unit: '% Unrest', short: '% Unrest' },
  };
  const slotText = (type, w, long) => {
    const s = SLOT[type], val = type === 'gym' ? Math.max(1, S ? wLvl('gym') : 1) : s.v * w;
    return (s.pre || '+') + (s.unit[0] === '%' ? (val % 1 ? val.toFixed(1) : val) : Math.round(val)) + (long ? s.unit : s.short);
  };
  function heroPower(id, lvl, noGear) {
    const h = HERO[id], st = S.heroes[id];
    if (!st) return 0;
    return Math.round(h.base * (1 + 0.18 * ((lvl || st.level) - 1)) * (1 + 0.3 * (st.stars - D.RARITY[h.rarity].stars)) * (1 + 0.08 * (st.gear || 0)) * (noGear ? 1 : gearMult(id)) * (buff('spar') ? 1.1 : 1) * (window.FLMeta && window.FLMeta.heroK ? window.FLMeta.heroK(id) : 1));
  }
  const squadPower = () => S.squad.reduce((a, id) => a + heroPower(id), 0);
  const wagonPower = () => Math.round(metaK('wpow') * S.wagons.reduce((a, w) => a + D.WAGONS[w.type].power * w.level * D.F.milestone(w.level) * (w.type === 'turret' || w.type === 'artillery' ? 1 + 0.2 * aw(w.type) : 1), 0));
  const heroCost = l => {
    const c = D.heroCost(l), k = 1 - Math.min(0.3, 0.02 * S.trained), r = v => Math.max(5, Math.round(v * k / 5) * 5);
    return { food: r(c.food), steel: r(c.steel) };
  };
  const gearCost = g => ({ steel: Math.round(150 * Math.pow(1.5, g) / 10) * 10 });
  const trainCost = n => ({ food: Math.round(200 * Math.pow(1.35, n) / 10) * 10 });
  const MAX_GEAR = 10, MAX_TRAINED = 15;
  const SLOT_BONUS = {}; Object.keys(SLOT).forEach(k => { SLOT_BONUS[k] = slotText(k, 1); });
  const STATION = {
    engine: ['🔥', 'Furnace', 'Pressure Valve Stuck'], greenhouse: ['💧', 'Irrigation', 'Pipe Leak'],
    workshop: ['⚒️', 'Anvil', 'Overheated Anvil'], turret: ['🎯', 'Ammo Feed', 'Jammed Turret'],
    barracks: ['🍲', 'Stove', 'Smoking Stove'], lab: ['🖥️', 'Console', 'Console Glitch'],
    medbay: ['💊', 'Med Station', 'Defibrillator Fault'], reactor: ['☢️', 'Reactor Core', 'Coolant Leak'], artillery: ['🚀', 'Missile Loader', 'Loader Jam'],
    restaurant: ['🍽️', 'Kitchen', 'Kitchen Fire'], gym: ['🥊', 'Sparring Ring', 'Snapped Cable'], casino: ['🎰', 'Slot Machine', 'Jammed Slot Machine'],
    spa: ['♨️', 'Heat Exchanger', 'Steam Valve Leak'], cinema: ['🎬', 'Projector', 'Projector Burnout'], dredger: ['⛏️', 'Coal Crusher', 'Crusher Jam'],
    ranch: ['🌾', 'Feed Trough', 'Broken Heat Lamp'], brig: ['🗝️', 'Cell Block', 'Jammed Cell Door'],
  };
  const AMMO = {
    standard: ['Standard', '+10% squad HP in raids'], incendiary: ['Incendiary', '+15% squad damage in raids'], cryo: ['Cryo Rounds', 'Enemies attack 20% less often'],
  };
  const totalPower = () => squadPower() + wagonPower();
  const battlePower = () => Math.round(totalPower() * Math.sqrt((1 + 0.1 * techLv('ap')) * metaK('atk') * (1 + 0.1 * techLv('plating')) * (1 + 0.03 * Math.min(10, wLvl('spa'))) * (1 + 0.05 * Math.min(10, wLvl('medbay')))));

  const canAfford = c => Object.keys(c).every(k => S.res[k] >= c[k]);
  /* notify the meta systems (achievements, pass tasks, codex) about something that happened */
  function emit(type, n) { if (window.FL) window.FL.hooks.emit.forEach(f => f(type, n || 1)); }
  const metaK = k => (window.FLMeta ? window.FLMeta.mult(k) : 1);
  function pay(c) { for (const k in c) { S.res[k] -= c[k]; if (k === 'gems') { S.gemsSpent += c[k]; emit('gemsSpent', c[k]); } } }
  function gain(obj, x, y) {
    let i = 0;
    for (const k in obj) {
      if (!obj[k]) continue;
      if (k === 'gems' && obj[k] > 0) obj[k] = Math.round(obj[k] * metaK('gems'));   // live events can multiply gem income
      S.res[k] += obj[k];
      if (x != null) { const n = i++; setTimeout(() => floatText('+' + fmt(obj[k]) + ' ' + D.RES[k].icon, x, y - n * 4, D.RES[k].color), n * 140); }
    }
  }
  function deny(c) {
    const k = Object.keys(c).find(r => S.res[r] < c[r]);
    toast('Not enough ' + D.RES[k].name + ' ' + D.RES[k].icon + ' — need ' + fmt(c[k] - S.res[k]) + ' more', 'bad');
  }
  const costHTML = c => '<div class="cost">' + Object.keys(c).map(k =>
    '<span class="chip ' + (S.res[k] >= c[k] ? '' : 'lack') + '">' + D.RES[k].icon + ' ' + fmt(c[k]) + '</span>').join('') + '</div>';
  const rewardHTML = r => Object.keys(r).filter(k => r[k]).map(k => '<span class="chip">' + D.RES[k].icon + ' ' + fmt(r[k]) + '</span>').join(' ');

  /* ======================= JUICE ======================= */
  function floatText(text, x, y, color, big) {
    const el = document.createElement('div');
    el.className = 'float' + (big ? ' big' : '');
    el.textContent = text; el.style.left = x + 'px'; el.style.top = y + 'px'; el.style.color = color || '#fff';
    $('#floaters').appendChild(el);
    setTimeout(() => el.remove(), 1500);
  }
  function toast(text, kind) {
    const box = $('#toasts');
    while (box.children.length > 2) box.firstChild.remove();
    const el = document.createElement('div');
    el.className = 'toast ' + (kind || ''); el.textContent = text;
    box.appendChild(el); setTimeout(() => el.remove(), 2700);
  }
  function retrigger(el, cls, ms) {
    if (!el) return;
    el.classList.remove(cls); void el.offsetWidth; el.classList.add(cls);
    setTimeout(() => el.classList.remove(cls), ms);
  }
  const shake = big => retrigger($('#game'), big ? 'shake-lg' : 'shake', big ? 440 : 340);
  function paint(root) {
    /* a canvas that already shows the right picture is left alone (repainting it on every refresh made windows flicker) */
    $$('canvas[data-portrait]', root).forEach(c => { if (c._pt === c.dataset.portrait) return; if (Eng.drawPortrait(c, HERO[c.dataset.portrait].look) === true) c._pt = c.dataset.portrait; });
    $$('canvas[data-enemy]', root).forEach(c => { if (c._pt === c.dataset.enemy) return; if (Eng.drawEnemy(c, c.dataset.enemy) === true) c._pt = c.dataset.enemy; });
  }

  /* ======================= ECONOMY TICK ======================= */
  function setFrozen(f) {
    if (f === ui.frozen) return;
    ui.frozen = f;
    $('#frost').classList.toggle('on', f);
    $('#cold-banner').classList.toggle('on', f);
    if (f) {
      toast('❄️ Out of coal! The engine is freezing — production halved', 'bad');
      addChat('ALERT', 'The Bastion is out of coal! Raid or buy fuel NOW!', 'alert');
      shake(true);
    } else toast('🔥 Furnace relit — full speed ahead!', 'good');
  }
  /* ---- unrest: a miserable crew eventually mutinies; the Brig slows it down and can end it ---- */
  function tickUnrest(dt) {
    S.unrest = 0; S.mutiny = null; return;   // unrest and mutinies are retired
    if (S.mutiny) {
      if (now() >= S.mutiny.until) {
        const lf = Math.round(S.res.food * 0.15), ls = Math.round(S.res.steel * 0.15);
        S.res.food -= lf; S.res.steel -= ls; S.mutiny = null; S.unrest = 0; S.morale = Math.max(S.morale, 65);
        toast('⛓️ The mutineers looted the stores and jumped off the train: −' + fmt(lf) + ' 🍖  −' + fmt(ls) + ' 🔩', 'bad');
        addChat('SYSTEM', 'Mutiny burned itself out. The stores are lighter.', 'sys'); if (ui.modal === 'mutiny') closeModal(); emit('sfx:lose');
      }
      return;
    }
    if (S.morale < 55) S.unrest = Math.min(100, (S.unrest || 0) + (55 - S.morale) / 15 * unrestK() * dt + 0.15 * dt);
    else S.unrest = Math.max(0, (S.unrest || 0) - 2 * dt);
    if (S.unrest >= 100 && S.seenIntro) {
      const pool = S.wagons.filter(w => w.type !== 'engine' && w.type !== 'brig');
      S.mutiny = { until: now() + 120000, wagon: pool.length ? pick(pool).type : 'engine', leader: pick(['Old Marek', 'Stoker Vasek', 'Cook Dana', 'Welder Ilja', 'Gunner Roza']) };
      S.unrest = 0; emit('mutiny'); emit('sfx:alarm');
      toast('⛓️ MUTINY! ' + S.mutiny.leader + ' has seized the ' + D.WAGONS[S.mutiny.wagon].name + ' — production −40%', 'bad');
      addChat('Clan', 'MUTINY aboard! ' + S.mutiny.leader + ' is holding the ' + D.WAGONS[S.mutiny.wagon].name + '.', 'alert');
      if (!ui.modal && !ui.map) openModal('mutiny', mutinyHTML);
    }
  }
  const mutinyFood = () => Math.round(crew() * 25 * Math.pow(1.1, wLvl('engine') - 1) / 10) * 10;
  function mutinyHTML() {
    const m = S.mutiny; if (!m) return '<button class="x-btn close" data-action="modal-close">✕</button><h2>ORDER RESTORED</h2><p class="sub">The train is calm again.</p>';
    const food = mutinyFood(), cell = wLvl('brig') && S.prisoners < brigCells();
    return '<button class="x-btn close" data-action="modal-close">✕</button><h2>⛓️ MUTINY ABOARD</h2>' +
      '<p class="sub"><b>' + m.leader + '</b> and a dozen cold, angry survivors have barricaded the <b>' + D.WAGONS[m.wagon].name + '</b>. All production is down 40%. ' +
      'If you do nothing they loot 15% of your Food and Steel and vanish in <b><span class="cd" data-until="' + m.until + '"></span></b>.</p>' +
      '<div class="build-item"><div class="d-ico">🍲</div><div style="flex:1"><h5>Negotiate</h5><p>Open the stores and promise double rations. Morale +20.</p>' +
      '<button class="btn sm green ' + (S.res.food >= food ? '' : 'off') + '" data-action="mutiny-end" data-v="food">SHARE 🍖 ' + fmt(food) + '</button></div></div>' +
      '<div class="build-item"><div class="d-ico">💎</div><div style="flex:1"><h5>Buy them off</h5><p>Gems talk. Morale +10.</p>' +
      '<button class="btn sm ' + (S.res.gems >= 40 ? '' : 'off') + '" data-action="mutiny-end" data-v="gems">PAY 💎 40</button></div></div>' +
      '<div class="build-item"><div class="d-ico">⛓️</div><div style="flex:1"><h5>Crack down</h5><p>' + (wLvl('brig') ? 'Security storms the wagon and locks the ringleader in the Brig. Free, but it needs an empty cell (' + S.prisoners + '/' + brigCells() + ').' : 'You need a <b>Brig & Security Car</b> to arrest anyone.') + '</p>' +
      '<button class="btn sm red ' + (cell ? '' : 'off') + '" data-action="mutiny-end" data-v="brig">ARREST THE RINGLEADER</button></div></div>';
  }
  function endMutiny(el) {
    const m = S.mutiny; if (!m) return closeModal();
    const v = el.dataset.v;
    if (v === 'food') { const c = { food: mutinyFood() }; if (!canAfford(c)) return deny(c); pay(c); S.morale = Math.min(100, S.morale + 20); toast('🍲 Double rations tonight. The barricade comes down.', 'good'); }
    else if (v === 'gems') { const c = { gems: 40 }; if (!canAfford(c)) return deny(c); pay(c); S.morale = Math.min(100, S.morale + 10); toast('💎 Paid off. Nobody is proud of it, but the train rolls on.', 'good'); }
    else { if (!wLvl('brig')) return toast('Build a Brig & Security Car first', 'bad'); if (S.prisoners >= brigCells()) return toast('The Brig is full — ransom some prisoners first', 'bad');
      S.prisoners++; S.morale = Math.max(S.morale, 60); toast('⛓️ ' + m.leader + ' is in the Brig. Order restored.', 'good'); }
    addChat('SYSTEM', 'The mutiny is over.', 'sys'); S.mutiny = null; S.unrest = 0; emit('mutinyEnd'); closeModal(); afterChange();
  }
  function ransomPrisoners() {
    const n = S.prisoners; if (!n) return toast('The cells are empty');
    S.prisoners = 0; gain({ gems: 15 * n, scrap: 5 * n }); toast('🗝️ ' + n + ' prisoner' + (n > 1 ? 's' : '') + ' ransomed: +' + 15 * n + ' 💎  +' + 5 * n + ' ⚙️', 'good'); afterChange();
  }
  function moveWagon(el) {
    const i = ui.sel, j = i + (+el.dataset.d); if (typeof i !== 'number' || i < 1 || j < 1 || j >= S.wagons.length) return;
    const w = S.wagons[i]; S.wagons[i] = S.wagons[j]; S.wagons[j] = w;
    ui.sel = j; if (ui.zoom !== null) ui.zoom = j; Eng.scrollToCar && Eng.scrollToCar(j); emit('sfx:claim'); renderDrawer(true); afterChange();
  }
  function tick(dt) {
    // coal: the dredger produces, the boiler burns; a stalled engine relights as soon as there is fuel again
    const coalNet = coalBase() * warmMult() - coalBurn();
    S.res.coal = coalNet >= 0 ? (S.res.coal < storageCap() ? Math.min(storageCap(), S.res.coal + coalNet * dt) : S.res.coal) : Math.max(0, S.res.coal + coalNet * dt);
    setFrozen(S.res.coal <= 0);
    if (!ui.lowWarned && coalNet < 0 && S.res.coal > 0 && S.res.coal / -coalNet < 90) {
      ui.lowWarned = true;
      toast('🪨 Coal is running low — ' + (wLvl('dredger') ? 'upgrade the Coal Dredger, raid,' : 'build a Coal Dredger (+ ADD WAGON), raid,') + ' or mine on the World Map', 'bad');
    } else if (ui.lowWarned && (coalNet >= 0 || S.res.coal / -coalNet > 240)) ui.lowWarned = false;
    const m = prodMult();
    const fNet = foodBase() * m - foodEat();
    if (fNet >= 0) addCapped('food', fNet * dt); else S.res.food = Math.max(0, S.res.food + fNet * dt);
    const hungry = fNet < 0 && S.res.food <= 0;
    if (hungry && !ui.starving) { toast('🍖 The pantry is empty — the crew is going hungry and morale is falling fast!', 'bad'); addChat('Clan', 'Crew on half rations. Build a Livestock Car or upgrade the Greenhouse.', 'alert'); }
    ui.starving = hungry;
    if (S.herd === 'pig' && wLvl('ranch')) {
      S.pigAcc = (S.pigAcc || 0) + dt;
      if (S.pigAcc >= 60) {
        S.pigAcc = 0; const n = Math.round(45 * wLvl('ranch') * (1 + 0.25 * aw('ranch')));
        addCapped('food', n); S.morale = Math.min(100, S.morale + 2);
        if (!ui.modal && !ui.map) { const a = Eng.anchor(S.wagons.findIndex(w => w.type === 'ranch')); floatText('Butcher\'s batch! +' + n + ' 🍖', a.x, a.y - 22, '#ffb4a8'); }
      }
    }
    tickUnrest(dt);
    addCapped('steel', steelBase() * m * dt);
    if (S.heat > 0) S.heat = Math.max(0, S.heat - 7 * dt);
    if (ui.wasOverdrive && !overdrive()) toast('Overdrive faded — furnace back to normal');
    ui.wasOverdrive = overdrive();
    if (S.crop === 'berry' && wLvl('greenhouse')) {
      S.berryAcc += dt;
      if (S.berryAcc >= 20) {
        S.berryAcc = 0;
        const n = 2 + Math.floor(wLvl('greenhouse') / 2);
        S.res.gems += n;
        if (!ui.modal && !ui.map) { const a = Eng.anchor(S.wagons.findIndex(w => w.type === 'greenhouse')); floatText('Frostberries! +' + n + ' 💎', a.x, a.y - 22, '#7fe9ff'); }
      }
    }
    if (S.map.job && now() >= S.map.job.endsAt) finishJob();
    if (S.tech.active && now() >= S.tech.active.endsAt) finishTech();
    S.morale = clamp(S.morale + moraleRate() * dt, 40, 100);
    if (wLvl('casino')) {
      S.casino.acc += dt * (1 + 0.2 * aw('casino'));
      if (S.casino.acc >= 120) {
        S.casino.acc -= 120; S.res.gems += wLvl('casino');
        if (!ui.modal && !ui.map) { const a = Eng.anchor(S.wagons.findIndex(w => w.type === 'casino')); floatText('+' + wLvl('casino') + ' 💎', a.x, a.y, '#7fe9ff'); }
      }
    }
    if (wLvl('gym')) {
      S.gymAcc += dt;
      if (S.gymAcc >= 60) { S.gymAcc = 0; (S.assign.gym || []).forEach(id => { if (id && S.heroes[id]) S.heroes[id].shards += wLvl('gym'); }); }
    }
    if (!S.event && now() > S.nextEventAt && !(S.meta && S.meta.shieldUntil > now())) {
      const w = pick(S.wagons.filter(x => STATION[x.type]));
      S.event = { type: w.type, name: STATION[w.type][2] };
      toast('⚠️ ' + S.event.name + ' in the ' + D.WAGONS[w.type].name + '! Click the wagon to fix it', 'bad');
      addChat('ALERT', S.event.name + ' reported in the ' + D.WAGONS[w.type].name + '.', 'alert');
    }
    ui.prodAcc += dt;
    if (ui.prodAcc >= 2.5) {
      if (!ui.modal && !ui.map) {
        const gi = S.wagons.findIndex(w => w.type === 'greenhouse'), wi = S.wagons.findIndex(w => w.type === 'workshop');
        if (gi >= 0) { const a = Eng.anchor(gi); floatText('+' + fmt(Math.round(foodBase() * m * ui.prodAcc)) + ' Food', a.x, a.y, '#b8ff8a'); }
        const di = S.wagons.findIndex(w => w.type === 'dredger');
        if (di >= 0) { const a = Eng.anchor(di); floatText('+' + fmt(Math.round(coalBase() * m * ui.prodAcc)) + ' Coal', a.x, a.y, '#d5dbe6'); }
        if (wi >= 0) { const a = Eng.anchor(wi); floatText('+' + fmt(Math.round(steelBase() * m * ui.prodAcc)) + ' Steel', a.x, a.y, '#ffd98a'); }
      }
      ui.prodAcc = 0;
    }
  }
  /* time that passed while the tab was hidden or the game was closed */
  function applyElapsed(sec) {
    const cap = window.FLBoom ? window.FLBoom.offCap() : 14400, capped = sec > cap;
    sec = Math.min(sec, cap) * (window.FLMods && S.meta ? window.FLMods.off() : 1);
    S.morale = 100;   // morale is always full now
    const burn = Math.max(0.0001, coalBurn() - coalBase() * baseMult()), warm = coalBurn() <= coalBase() * baseMult() ? sec : Math.min(sec, S.res.coal / burn), eff = warm + (sec - warm) * 0.5;
    const om = baseMult() * restK() * 1.25;   // away earnings count the steady bonuses too (full morale, restaurant)
    const food = foodBase() * om * eff, steel = steelBase() * om * eff;
    if (coalBurn() <= coalBase() * baseMult()) addCapped('coal', (coalBase() * baseMult() - coalBurn()) * sec); else S.res.coal = Math.max(0, S.res.coal - burn * warm);
    const eaten = foodEat() * sec, fAdd = Math.max(0, food - eaten);
    if (food >= eaten) addCapped('food', fAdd); else S.res.food = Math.max(0, S.res.food + food - eaten);
    addCapped('steel', steel);
    const r = { food: fAdd, steel, sec, capped };
    if (window.FLDrills) window.FLDrills.offline(sec, r);
    return r;
  }

  /* ======================= HUD ======================= */
  function setText(id, v) { const el = document.getElementById(id); if (el && el.textContent !== v) el.textContent = v; }
  function refreshHUD() {
    const p = totalPower();
    setText('power', p.toLocaleString('en-US'));
    if (p !== ui.lastPower) { if (ui.lastPower) retrigger($('.pill.power'), 'bump', 380); ui.lastPower = p; }
    setText('vip', 'VIP ' + vipLevel());
    ['coal', 'food', 'steel', 'gems'].forEach(k => setText('v-' + k, fmt(S.res[k])));
    const m = prodMult();
    const di = window.FLDrills ? window.FLDrills.income() : { coal: 0, food: 0, steel: 0 }, rf = v => (Math.abs(v) >= 1000 ? fmt(v) : v.toFixed(1));
    const cNet = coalBase() * warmMult() - coalBurn() + di.coal;
    setText('r-coal', ui.frozen && cNet <= 0 ? 'EMPTY' : (cNet >= 0 ? '+' : '') + rf(cNet) + '/s');
    $('#r-coal').className = cNet < 0 ? 'neg' : '';

    const cap = storageCap();
    const fN = foodBase() * m - foodEat() + di.food;
    setText('r-food', S.res.food >= cap && fN >= 0 ? fullTxt(cap) : (fN >= 0 ? '+' : '') + rf(fN) + '/s');
    setText('r-steel', S.res.steel >= cap ? fullTxt(cap) : '+' + rf(steelBase() * m + di.steel) + '/s');
    const si = Eng.scrollInfo(), canScroll = ui.zoom === null && !ui.map;
    $('#scroll-l').classList.toggle('on', canScroll && si.x > 4); $('#scroll-r').classList.toggle('on', canScroll && si.x < si.max - 4);
    $('#r-steel').className = ui.frozen || S.mutiny ? 'neg' : ''; $('#r-food').className = ui.frozen || S.mutiny || fN < 0 ? 'neg' : '';
    $('#res-food').classList.toggle('low', fN < 0 && S.res.food / -fN < 90);
    $('#res-food').title = 'Food — grown ' + (foodBase() * m).toFixed(1) + '/s, the crew of ' + crew() + ' eats ' + foodEat().toFixed(1) + '/s';
    $('#mutiny-btn').classList.toggle('on', !!S.mutiny);
    $('#res-coal').classList.toggle('low', cNet < 0 && S.res.coal / -cNet < 60);
    const temp = ui.frozen ? -61 : Math.round(-46 + Math.sin(now() / 9000) * 3);
    setText('v-temp', temp + '°C');
    $('#temp').classList.toggle('low', ui.frozen);
    setText('v-crew', crew() + '/' + crewCap());
    const mo = Math.round(S.morale), mr = moraleRate();
    setText('v-morale', mo + '%'); setText('m-ico', mo >= 80 ? '😊' : mo >= 55 ? '😐' : '😟');
    const mp = $('#morale'); mp.classList.toggle('good', mo >= 80); mp.classList.toggle('low', mo < 55);
    mp.title = 'Crew morale ' + mo + '% (' + (mr >= 0 ? '+' : '') + (mr * 60).toFixed(1) + ' / min). 80%+ gives +25% production. Lifestyle wagons keep it up.';
    const bl = [];
    if (S.morale >= 80) bl.push('😊 High morale +25%');
    if (S.mutiny) bl.push('⛓️ MUTINY −40% <span class="cd" data-until="' + S.mutiny.until + '"></span>');
    else if (S.unrest > 25) bl.push('😟 Unrest ' + Math.round(S.unrest) + '%');
    if (ui.starving) bl.push('🍖 Crew is starving');
    if (overdrive()) bl.push('⚡ Overdrive <span class="cd" data-until="' + S.overdriveUntil + '"></span>');
    if (buff('feast')) bl.push('🍽️ Feast +20% <span class="cd" data-until="' + S.buffs.feast + '"></span>');
    if (buff('spar')) bl.push('🥊 Sparring +10% power <span class="cd" data-until="' + S.buffs.spar + '"></span>');
    if (buff('steam')) bl.push('♨️ Frost resistance <span class="cd" data-until="' + S.buffs.steam + '"></span>');
    if (S.movie && S.movie.until > now()) bl.push('🎬 ' + (S.movie.type === 'action' ? 'Action movie +15% attack' : 'Sci-Fi +15% research') + ' <span class="cd" data-until="' + S.movie.until + '"></span>');
    const bh = bl.map(b => '<span class="buff">' + b + '</span>').join('');
    if (bh !== ui.buffSig) { ui.buffSig = bh; $('#buffs').innerHTML = bh; }
    setText('raid-stage', 'Stage ' + S.stage);
    // chest
    const left = S.chestAt - now(), ready = left <= 0;
    $('#chest').classList.toggle('ready', ready);
    setText('chest-timer', ready ? 'CLAIM!' : fmtTime(left));
    renderQuest();
    updateHeroBar();
    renderDrawer();
    updateLive();
    mapUnlocks();
    if (ui.modal === 'tech') techLive();
    if (ui.modal === 'overview') overviewLive();
    window.FL.hooks.hud.forEach(f => f());
    if (ui.modal === 'shop') { const el = $('#free-timer'); if (el) el.textContent = S.freeGemsAt > now() ? fmtTime(S.freeGemsAt - now()) : 'FREE'; if (el && (S.freeGemsAt <= now()) !== (el.dataset.ready === '1')) refreshModal(); }
  }

  /* ======================= QUESTS & CHEST ======================= */
  function currentQuest() {
    let guard = 0;
    while (guard++ < 20) {
      const q = D.QUESTS[S.quest.idx % D.QUESTS.length], cycle = Math.floor(S.quest.idx / D.QUESTS.length);
      if ((q.type === 'build' && !buildable().length) || q.type === 'chat') { S.quest.idx++; S.quest.progress = 0; continue; }
      const mul = 1 + cycle;
      const reward = {}; for (const k in q.reward) reward[k] = Math.round(q.reward[k] * (1 + 0.5 * cycle));
      return { type: q.type, text: q.text, target: q.type === 'build' || q.type === 'chest' || q.type === 'chat' || q.type === 'raidWin' ? q.target : q.target * mul, reward };
    }
    return { type: 'none', text: 'All done', target: 1, reward: {} };
  }
  function questEvent(type, n) {
    emit(type, n);
    const q = currentQuest();
    if (q.type !== type || S.quest.progress >= q.target) return;
    S.quest.progress = Math.min(q.target, S.quest.progress + (n || 1));
    if (S.quest.progress >= q.target) toast('✅ Quest complete — claim your reward!', 'good');
    renderQuest();
  }
  let questSig = '';
  function renderQuest() {
    const q = currentQuest(), done = S.quest.progress >= q.target;
    const html = '<h4>DAILY QUEST</h4><div class="q-text">' + q.text + ' ' + S.quest.progress + '/' + q.target + '</div>' +
      '<div class="q-bar"><i style="width:' + (100 * S.quest.progress / q.target) + '%"></i></div>' +
      '<div class="q-rew">' + Object.keys(q.reward).map(k => '<span>' + D.RES[k].icon + ' ' + q.reward[k] + '</span>').join('') + '</div>' +
      '<button class="claim ' + (done ? 'ready' : '') + '" data-action="quest-claim">' + (done ? 'CLAIM' : 'IN PROGRESS') + '</button>';
    if (html !== questSig) { questSig = html; $('#quest').innerHTML = html; }
  }
  function claimQuest() {
    const q = currentQuest();
    if (S.quest.progress < q.target) return toast('Quest not finished yet: ' + q.text);
    gain(q.reward, ui.mx + 30, ui.my - 10);
    S.quest.idx++; S.quest.progress = 0;
    shake(); afterChange();
  }
  function claimChest() {
    const left = S.chestAt - now();
    if (left > 0) return toast('Supply chest arrives in ' + fmtTime(left));
    const k = 1 + 0.2 * (S.stage - 1);
    gain({ coal: Math.round(120 * k), food: Math.round(150 * k), steel: Math.round(90 * k), gems: 10 }, ui.mx + 40, ui.my - 20);
    S.chestAt = now() + D.CHEST_CD; S.tech.tokens++; toast('⏩ +1 Speed-Up token from the supply chest');
    shake(); questEvent('chest'); afterChange();
  }

  /* ======================= WAGONS / DRAWER ======================= */
  function wagonHTML(w, idx) {
    const def = D.WAGONS[w.type], max = w.level >= D.MAX_WAGON;
    const cur = def.stats(w.level), nxt = max ? null : def.stats(w.level + 1);
    const cost = max ? null : upCost(w.type, w.level);
    let h = '<div class="d-head"><div class="d-ico">' + def.icon + '</div><div><h3>' + def.name + '</h3><div class="lv">LEVEL ' + w.level + (max ? ' · MAX' : '') + '</div></div>' +
      '<button class="x-btn" data-action="drawer-close">✕</button></div><p class="d-desc">' + def.desc + '</p>';
    const alert = S.event && S.event.type === w.type ? '<div class="act-alert">⚠️ ' + S.event.name + '! Tap the glowing station inside the wagon to fix it.</div>' : '';
    h += alert;
    cur.forEach((s, i) => {
      const ch = nxt && String(nxt[i][1]) !== String(s[1]);
      h += '<div class="stat-row"><span>' + s[0] + '</span><span><b>' + s[1] + '</b>' + (ch ? '<span class="arrow">→</span><span class="next">' + nxt[i][1] + '</span>' : '') + '</span></div>';
    });
    if (max) return h + '<div class="btn ghost wide off" style="margin-top:10px">MAX LEVEL</div>' + moreHTML(w, idx);
    const plan = buyPlan(w), nextMs = (Math.floor(w.level / 25) + 1) * 25, msPct = Math.round(100 * (w.level % 25) / 25);
    h += '<div class="ms-row"><span>⭐ Next ×2 at Lv ' + nextMs + '</span><div class="meter"><i style="width:' + msPct + '%"></i></div></div>';
    h += costHTML(plan.cost) + '<div class="buy-row"><button class="btn sm ghost buy-mode" data-action="buy-mode">' + BUY_LABEL[S.buyMode || 0] + '</button>' +
      '<button class="btn wide ' + (canAfford(plan.cost) ? '' : 'off') + '" data-action="upgrade">⬆ ' + (plan.n > 1 ? 'UPGRADE ×' + plan.n + ' · LV ' + (w.level + plan.n) : 'UPGRADE TO LV ' + (w.level + 1)) + '</button></div>' +
      '<button class="btn sm wide up-all" data-action="upgrade-all">⏫ UPGRADE ALL WAGONS</button>';
    return h + moreHTML(w, idx);
  }
  /* extras (special actions, hero slots, moving the wagon) wait behind one button so the upgrade stays the star */
  function moreHTML(w, idx) {
    const act = actionHTML(w);
    const mv = idx > 0 && S.wagons.length > 2 ? '<div class="move-row"><button class="btn sm ghost ' + (idx > 1 ? '' : 'off') + '" data-action="wagon-move" data-d="-1">◀ MOVE FORWARD</button><button class="btn sm ghost ' + (idx < S.wagons.length - 1 ? '' : 'off') + '" data-action="wagon-move" data-d="1">MOVE BACK ▶</button></div>' : '';
    if (!act && !mv) return '';
    return '<button class="d-more-btn" data-action="d-more">' + (ui.drawerMore ? '▴ FEWER OPTIONS' : '⚙️ MORE OPTIONS ▾') + '</button>' + (ui.drawerMore ? act.replace(/<div class="act-alert">[\s\S]*?<\/div>/, '') + mv : '');
  }
  function buildHTML() {
    let h = '<div class="d-head"><div class="d-ico">➕</div><div><h3>Add Wagon</h3><div class="lv">CREW ' + crew() + '/' + crewCap() + '</div></div>' +
      '<button class="x-btn" data-action="drawer-close">✕</button></div><p class="d-desc">Couple a new wagon to the back of the Bastion. Staffed wagons need crew quarters.</p>';
    buildable().forEach(t => {
      const def = D.WAGONS[t], bc = buildCost(t), reqOk = !def.req || wLvl('engine') >= def.req, ok = reqOk && canAfford(bc) && crew() + def.crew <= crewCap();
      h += '<div class="build-item"><div class="d-ico">' + def.icon + '</div><div style="flex:1;min-width:0"><h5>' + def.name + '</h5><p>' + def.desc + '</p>' +
        costHTML(bc).replace('class="cost"', 'class="cost" style="margin:0 0 6px"') +
        (reqOk ? '' : '<div class="text-xs font-bold mb-1 lackt">🔒 Requires Locomotive Lv ' + def.req + '</div>') +
        '<button class="btn sm green ' + (ok ? '' : 'off') + '" data-action="build" data-type="' + t + '">BUILD</button></div></div>';
    });
    return h;
  }
  function renderDrawer(force) {
    if (ui.sel === null) return;
    if (ui.sel === 'slot' && !buildable().length) return closeDrawer();
    const html = ui.sel === 'slot' ? buildHTML() : wagonHTML(S.wagons[ui.sel], ui.sel);
    if (force || html !== ui.drawerSig) { ui.drawerSig = html; $('#drawer').innerHTML = html; }
  }
  function openDrawer(key) {
    ui.sel = key; ui.zoom = key === 'slot' ? null : key;
    renderDrawer(true); updateLive();
    $('#drawer').classList.add('open'); $('#back-btn').classList.toggle('on', ui.zoom !== null);
  }
  function closeDrawer() { ui.sel = null; ui.zoom = null; $('#drawer').classList.remove('open'); $('#back-btn').classList.remove('on'); }

  /* ---------- zoomed-in wagon: action panel, stations, hero slots ---------- */
  function actionHTML(w) {
    if (!STATION[w.type]) return '';
    const t = w.type, on = (c) => 'btn sm ' + (c ? 'green' : 'ghost');
    let h = '<div class="act">';
    if (S.event && S.event.type === t) h += '<div class="act-alert">⚠️ ' + S.event.name + '! Click the glowing station inside the wagon to fix it.</div>';
    h += '<div class="act-crew">Hero slots <b>' + nAssigned(t) + '/2</b> · each hero: <b>' + SLOT_BONUS[t] + '</b></div>';
    if (t === 'engine') {
      const od = overdrive();
      h += '<h5>🔥 Overdrive Stoke</h5><p>Pump the furnace to 100% heat: +50% speed and production for 30s.</p>' +
        '<div class="meter heat"><i id="heat-bar"></i></div>' +
        '<button class="btn sm red wide ' + (od ? 'off' : '') + '" data-action="stoke">' + (od ? '⚡ OVERDRIVE <span id="od-time"></span>' : 'STOKE · 🪨 5') + '</button>';
    } else if (t === 'greenhouse') {
      h += '<h5>🌱 Crop Selection</h5><p><b>' + crop().n + ':</b> ' + crop().d + (S.crop === 'berry' ? ' (+' + (2 + Math.floor(w.level / 2)) + ' 💎 per harvest)' : '') + '</p><div class="pick-grid">' +
        Object.keys(CROPS).map(k => { const c = CROPS[k], ok = w.level >= c.lv; return '<button class="' + on(S.crop === k) + (ok ? '' : ' off') + '" data-action="crop" data-v="' + k + '" title="' + c.d + '">' + (ok ? c.ico + ' ' + c.n : '🔒 Lv ' + c.lv + ' · ' + c.n) + '</button>'; }).join('') + '</div>' +
        '<p style="margin-top:6px">The crew of <b>' + crew() + '</b> eats <b>' + foodEat().toFixed(1) + ' 🍖/s</b>. More wagons, more mouths.</p>';
    } else if (t === 'ranch') {
      h += '<h5>🐄 Herd</h5><p><b>' + herd().n + ':</b> ' + herd().d + '</p><div class="pick-grid">' +
        Object.keys(HERDS).map(k => { const c = HERDS[k], ok = w.level >= c.lv; return '<button class="' + on(S.herd === k) + (ok ? '' : ' off') + '" data-action="herd" data-v="' + k + '" title="' + c.d + '">' + (ok ? c.ico + ' ' + c.n : '🔒 Lv ' + c.lv + ' · ' + c.n) + '</button>'; }).join('') + '</div>' +
        '<p style="margin-top:6px">Herd output now: <b>+' + (ranchBase() * prodMult()).toFixed(1) + ' 🍖/s</b>.</p>';
    } else if (t === 'brig') {
      h += '<h5>⛓️ Cell Block</h5><p>Prisoners <b>' + S.prisoners + '/' + brigCells() + '</b>. Each one works the forge: +2% Steel. Raiders are captured after won raids.</p>' +
        '<button class="btn sm wide ' + (S.prisoners ? 'green' : 'ghost off') + '" data-action="ransom">🗝️ RANSOM ALL · +' + 15 * S.prisoners + ' 💎</button>';
    } else if (t === 'workshop') {
      h += '<h5>🔥 Gear Forge</h5><p>Forge hero gear from Steel and Scrap, then fuse three identical pieces into a higher tier.</p>' +
        '<button class="btn sm wide" data-action="forge-open">⚒️ OPEN FORGE</button>';
    } else if (t === 'barracks') {
      const c = trainCost(S.trained);
      h += '<h5>🪖 Train Crew</h5><p>Recruit survivors: +2 crew capacity and −2% hero level-up cost each (trained ' + S.trained + '/' + MAX_TRAINED + ').</p>' +
        (S.trained >= MAX_TRAINED ? '<div class="btn sm ghost wide off">FULLY TRAINED</div>' :
          '<button class="btn sm wide ' + (canAfford(c) ? '' : 'off') + '" data-action="train">TRAIN · 🍖 ' + fmt(c.food) + '</button>');
    } else if (t === 'turret') {
      h += '<h5>🎯 Ammo Type</h5><p>' + AMMO[S.ammo][1] + '.</p><div class="flex gap-1">' +
        Object.keys(AMMO).map(k => '<button class="' + on(S.ammo === k) + ' flex-1" style="padding:0 4px" data-action="ammo" data-v="' + k + '">' + AMMO[k][0] + '</button>').join('') + '</div>';
    } else if (LIFE_ACT[t]) {
      h += LIFE_ACT[t](w);
    } else {
      const info = {
        dredger: ['⛏️ Coal Crusher', 'Crushed coal goes straight to the boiler. Put heroes on the crusher to dig faster; upgrade the wagon until the coal rate in the top bar turns positive.'],
        lab: ['🖥️ Research Console', 'Scientists work best in pairs — assign heroes to boost all production.'],
        medbay: ['💊 Recovery Ward', 'Heroes stationed here expand the crew quarters; every Medbay level adds +5% squad HP in raids.'],
        reactor: ['☢️ Reactor Core', 'Assign heroes to keep the core stable and squeeze out even more production.'],
        artillery: ['🚀 Missile Loader', 'Heroes on the loader raise artillery power. The launcher fires heavy salvos in every raid.'],
      }[t] || ['Station', ''];
      h += '<h5>' + info[0] + '</h5><p>' + info[1] + '</p>';
      if (t === 'lab') h += '<button class="btn sm blue wide" data-action="tech-open">🔬 OPEN TECH TREE</button>';
    }
    return h + '</div>';
  }
  function updateLive() {
    $$('.cd').forEach(e => { e.textContent = fmtTime(+e.dataset.until - now()); });
    const hb = $('#heat-bar'); if (hb) hb.style.width = (overdrive() ? 100 : S.heat) + '%';
    const od = $('#od-time'); if (od) od.textContent = fmtTime(S.overdriveUntil - now());
  }
  function stoke() {
    if (overdrive()) return toast('Overdrive already running — ' + fmtTime(S.overdriveUntil - now()) + ' left');
    if (S.res.coal < 5) return deny({ coal: 5 });
    S.res.coal -= 5; S.heat = Math.min(100, S.heat + 18);
    floatText('+18% heat', ui.mx, ui.my - 16, '#ffb02e');
    if (S.heat >= 100) {
      S.heat = 0; S.overdriveUntil = now() + 30000;
      const a = Eng.anchor(S.wagons.findIndex(w => w.type === 'engine'));
      floatText('OVERDRIVE!', a.x, a.y, '#ffb02e', true); shake(true);
      toast('⚡ Overdrive! +50% speed and production for 30s', 'good');
    }
    afterChange(); updateLive();
  }
  function craftGear() {
    const hid = (S.assign.workshop || []).find(Boolean);
    if (!hid) return toast('Assign a hero to the Workshop first', 'bad');
    const st = S.heroes[hid], g = st.gear || 0;
    if (g >= MAX_GEAR) return toast('Gear is already maxed');
    const c = gearCost(g);
    if (!canAfford(c)) return deny(c);
    pay(c); st.gear = g + 1;
    floatText('GEAR FORGED!', ui.mx, ui.my - 20, '#ffd98a', true); shake(); afterChange();
  }
  function trainCrew() {
    if (S.trained >= MAX_TRAINED) return toast('Crew is fully trained');
    const c = trainCost(S.trained);
    if (!canAfford(c)) return deny(c);
    pay(c); S.trained++;
    floatText('+2 CREW', ui.mx, ui.my - 20, '#8dffa8', true); shake(); afterChange();
  }
  function stationClick(key) {
    const w = S.wagons[key]; if (!w) return;
    if (S.event && S.event.type === w.type) {
      const k = 1 + 0.2 * (S.stage - 1);
      const rw = { coal: Math.round(60 * k), food: Math.round(80 * k), steel: Math.round(60 * k), gems: 5 };
      Eng.burst(ui.mx, ui.my); shake();
      floatText('FIXED!', ui.mx, ui.my - 30, '#8dffa8', true);
      gain(rw, ui.mx, ui.my - 56);
      toast('🔧 ' + S.event.name + ' repaired — bonus supplies recovered', 'good');
      S.event = null; S.nextEventAt = now() + rand(45000, 60000); emit('fix');
      return afterChange();
    }
    if (w.type === 'engine') return stoke();
    if (w.type === 'casino') return openSlots();
    toast(STATION[w.type][0] + ' ' + STATION[w.type][1] + ' is running smoothly');
  }
  function assignHTML() {
    const at = ui.assignAt, cur = (S.assign[at.type] || [])[at.i];
    const where = id => Object.keys(S.assign).find(t => (S.assign[t] || []).includes(id));
    return '<button class="x-btn close" data-action="modal-close">✕</button><h2>ASSIGN A HERO</h2>' +
      '<p class="sub">' + D.WAGONS[at.type].name + ' · slot ' + (at.i + 1) + ' · bonus <b style="color:#7dffa8">' + SLOT_BONUS[at.type] + '</b>. A hero can work in only one wagon.</p>' +
      '<div class="roster">' + Object.keys(S.heroes).map(id => {
        const w = where(id);
        return '<button class="roster-item rar-' + HERO[id].rarity + (id === cur ? ' sel' : '') + '" data-action="assign-pick" data-id="' + id + '" title="' + HERO[id].name + '">' +
          '<canvas width="128" height="128" data-portrait="' + id + '"></canvas>' + (w ? '<em>' + D.WAGONS[w].name.toUpperCase() + '</em>' : '') + '</button>';
      }).join('') + '</div>' +
      (cur ? '<button class="btn ghost wide" style="margin-top:14px" data-action="assign-clear">REMOVE ' + HERO[cur].name.toUpperCase() + ' FROM SLOT</button>' : '');
  }
  function assignHero(id) {
    const at = ui.assignAt; if (!at) return;
    for (const t in S.assign) S.assign[t] = S.assign[t].map(x => (x === id ? null : x));
    if (!S.assign[at.type]) S.assign[at.type] = [null, null];
    S.assign[at.type][at.i] = id || null;
    closeModal();
    if (id) { const a = Eng.anchor(S.wagons.findIndex(w => w.type === at.type)); floatText(HERO[id].name + ': ' + SLOT_BONUS[at.type], a.x, a.y + 30, '#8dffa8', true); }
    renderHeroBar(); afterChange();
  }
  const BUY = [1, 10, 100, 0];   // 0 = as many as you can afford
  const BUY_LABEL = ['×1', '×10', '×100', 'MAX'];
  /* how many levels the current buy mode would purchase, and what they cost together */
  function buyPlan(w) {
    const want = BUY[S.buyMode || 0] || 1000, tot = {}, res = Object.assign({}, S.res);
    let n = 0, lv = w.level;
    while (n < want && lv < D.MAX_WAGON) {
      const c = upCost(w.type, lv), ok = Object.keys(c).every(k => res[k] >= c[k]);
      if (!ok && n > 0) break;
      for (const k in c) { tot[k] = (tot[k] || 0) + c[k]; res[k] -= c[k]; }
      n++; lv++;
      if (!ok) break;
    }
    return { n, cost: tot };
  }
  function upgradeWagon() {
    const w = S.wagons[ui.sel];
    if (!w) return;
    if (w.level >= D.MAX_WAGON) return toast('Already at max level');
    const want = BUY[S.buyMode || 0] || 1000;
    let n = 0;
    while (n < want && w.level < D.MAX_WAGON) {
      const cost = upCost(w.type, w.level);
      if (!canAfford(cost)) break;
      pay(cost); w.level++; n++;
      if (w.level % 25 === 0) {
        toast('⭐ MILESTONE! ' + D.WAGONS[w.type].name + ' reached Lv ' + w.level + ' — output ×2!', 'good');
        addChat('SYSTEM', 'Commander pushed ' + D.WAGONS[w.type].name + ' to Lv ' + w.level + '. Output doubled!', 'sys'); emit('sfx:unlock'); emit('milestone');
      }
    }
    if (!n) return deny(upCost(w.type, w.level));
    const a = Eng.anchor(ui.sel);
    floatText(n > 1 ? '+' + n + ' LEVELS!' : 'LEVEL UP!', a.x, a.y, '#ffe169', true);
    shake(); for (let i = 0; i < Math.min(n, 25); i++) questEvent('upgrade');
    emit('wagonUp', n);
    afterChange();
  }
  /* players asked for it: upgrade every wagon at once. Goes round the train one level at a time, the lowest wagons first,
     so the resources are spread evenly; stops when nothing more is affordable (at most 2000 levels per tap) */
  function upgradeAll() {
    let n = 0, ms = 0, guard = 0;
    const byLv = () => S.wagons.map((w, i) => i).filter(i => S.wagons[i].level < D.MAX_WAGON).sort((a, b) => S.wagons[a].level - S.wagons[b].level);
    while (n < 2000 && guard++ < 2000) {
      let did = 0;
      for (const i of byLv()) {
        const w = S.wagons[i], cost = upCost(w.type, w.level);
        if (!canAfford(cost)) continue;
        pay(cost); w.level++; n++; did++;
        if (w.level % 25 === 0) { ms++; emit('milestone'); }
        if (n >= 2000) break;
      }
      if (!did) break;
    }
    if (!n) { const lo = byLv()[0]; return lo == null ? toast('Every wagon is at max level') : deny(upCost(S.wagons[lo].type, S.wagons[lo].level)); }
    floatText('+' + n + ' LEVELS!', ui.mx || innerWidth / 2, (ui.my || innerHeight / 2) - 20, '#ffe169', true);
    toast('⏫ All wagons upgraded: +' + n + ' levels' + (ms ? ' · ⭐ ' + ms + '× output doubled' : ''), 'good');
    if (ms) emit('sfx:unlock');
    shake(true); for (let i = 0; i < Math.min(n, 25); i++) questEvent('upgrade');
    emit('wagonUp', n);
    afterChange(); ui.drawerSig = ''; renderDrawer(true);
    if (ui.modal === 'overview') overviewLive();
  }
  function buildWagon(type) {
    const def = D.WAGONS[type];
    if (!def || (wLvl(type) && !def.repeat)) return;
    if (def.repeat && S.wagons.filter(w => w.type === type).length >= (def.max || 10)) return toast('🏦 ' + (def.max || 10) + ' is the most a train can pull', 'bad');
    if (def.req && wLvl('engine') < def.req) return toast('🔒 Requires Locomotive Lv ' + def.req, 'bad');
    const bc = buildCost(type);
    if (crew() + def.crew > crewCap()) return toast('Not enough crew quarters 👥 — upgrade the Locomotive or build Barracks', 'bad');
    if (!canAfford(bc)) return deny(bc);
    pay(bc);
    S.wagons.push({ type, level: 1 });
    openDrawer(S.wagons.length - 1); Eng.scrollToEnd();
    toast('🚃 ' + def.name + ' coupled to the Bastion!', 'good');
    addChat('SYSTEM', 'Commander built a ' + def.name + '!', 'sys');
    setTimeout(() => { const a = Eng.anchor(S.wagons.length - 1); floatText('NEW WAGON!', a.x, a.y, '#8dffa8', true); }, 350);
    shake(true); questEvent('build'); afterChange();
  }
  function afterChange() { refreshHUD(); save(); }

  /* ======================= HEROES ======================= */
  function renderHeroBar() {
    $('#heroes').innerHTML = S.squad.map(id => {
      const h = HERO[id];
      return '<button class="hero-card rar-' + h.rarity + '" data-action="hero" data-id="' + id + '" title="' + h.name + ' · ' + h.cls + '">' +
        '<canvas width="128" height="128" data-portrait="' + id + '"></canvas><span class="cls">' + h.clsIcon + '</span>' +
        '<span class="lvl" data-hl="' + id + '"></span><span class="stars" data-hs="' + id + '"></span>' +
        '<span class="bar"><i data-hb="' + id + '"></i></span><span class="up-dot" data-hu="' + id + '">▲</span></button>';
    }).join('') +
      '<button class="recruit-card" data-action="recruit-open"><img class="big" src="assets/ico_crate.png" alt="📦">RECRUIT<small>💎 ' + D.GACHA.single + '</small></button>';
    paint($('#heroes'));
    updateHeroBar();
  }
  function updateHeroBar() {
    S.squad.forEach(id => {
      const st = S.heroes[id], c = heroCost(st.level);
      const frac = st.level >= D.MAX_HERO ? 1 : clamp(Math.min(S.res.food / c.food, S.res.steel / c.steel), 0, 1);
      const q = sel => $('[data-' + sel + '="' + id + '"]', $('#heroes'));
      const l = q('hl'); if (l) l.textContent = st.level;
      const s = q('hs'); if (s) s.textContent = '★'.repeat(st.stars);
      const b = q('hb'); if (b) { b.style.width = (frac * 100) + '%'; b.classList.toggle('full', frac >= 1); }
      const u = q('hu'); if (u) u.classList.toggle('on', frac >= 1 && st.level < D.MAX_HERO);
    });
  }
  const ULT_DESC = {
    cryo: 'deals 200% ATK and freezes the enemy for 2.5s.', laser: 'a single orbital strike for 350% ATK.',
    missiles: 'six missiles, 55% ATK each.', repair: 'heals every living hero for 30% of max HP.',
    flare: 'marks the enemy: it takes +25% damage from everything for 3s.', spores: 'heals every living hero for 30% of max HP over 5s.',
    overload: 'turret and artillery fire twice as fast for 4s. Without them: an electric hit for 300% ATK.', wall: 'the squad takes 60% less damage for 5s.',
    volley: 'six quick shots, 50% ATK each, and each can crit.', rations: 'heals every living hero for 15% of max HP and gives other heroes +30% Ultimate charge.',
    chain: 'deals 180% ATK and stuns the enemy for 3s.', stand: 'deals 150–450% ATK, more the more HP the squad is missing, and revives one fallen hero at 30% HP.',
  };
  function heroModalHTML() {
    const id = ui.heroSel, h = HERO[id], st = S.heroes[id], rar = D.RARITY[h.rarity], n0 = v => Math.round(v).toLocaleString('en-US');
    const roster = '<div class="roster">' + D.HEROES.map(x => {
      const own = !!S.heroes[x.id];
      return '<button class="roster-item rar-' + x.rarity + (own ? '' : ' locked') + (x.id === id ? ' sel' : '') + '" data-action="hero-select" data-id="' + x.id + '">' +
        '<canvas width="128" height="128" data-portrait="' + x.id + '"></canvas>' + (own ? '' : '<span class="lock">🔒</span>') + (S.squad.includes(x.id) ? '<em>SQUAD</em>' : '') + '</button>';
    }).join('') + '</div>';
    const lvl = st ? st.level : 1, max = !!st && st.level >= D.MAX_HERO, prev = !!st && !max;
    const p0 = st ? heroPower(id) : h.base, p1 = prev ? heroPower(id, lvl + 1) : 0;
    const hb0 = st ? heroPower(id, 0, true) : h.base, hb1 = prev ? heroPower(id, lvl + 1, true) : 0, gv = 1 + gearBonus(id, 'vest'), gr = 1 + gearBonus(id, 'rifle');
    const row = (label, cur, nxt) => '<div class="stat-row"><span>' + label + '</span><span><b>' + cur + '</b>' +
      (nxt && nxt !== cur ? '<span class="arrow">→</span><span class="next">' + nxt + '</span>' : '') + '</span></div>';
    const ultKey = HERO_ULT[id] || 'missiles', spec = D.WAGONS[h.spec], working = Object.keys(S.assign).find(t => (S.assign[t] || []).includes(id));
    let det = '<div class="hero-det rar-' + h.rarity + '"><div class="flex gap-4 items-center"><div class="h-big"><canvas width="192" height="192" data-portrait="' + id + '"></canvas></div><div class="min-w-0">' +
      '<div class="text-2xl font-bold leading-tight">' + h.name + ' <span class="text-sm font-medium" style="color:#b9cdf0">' + h.title + '</span></div>' +
      '<div class="h-role">' + h.role + '</div>' +
      '<div class="flex gap-2 items-center my-1 flex-wrap"><span class="tag">' + rar.name + '</span><span class="text-sm">' + h.clsIcon + ' ' + h.combat + '</span>' +
      (st ? '<span class="stars-lg" style="font-size:15px">' + '★'.repeat(st.stars) + '<i>' + '★'.repeat(D.MAX_STARS - st.stars) + '</i></span>' : '') + '</div></div></div>' +
      '<p class="h-bio">“' + h.bio + '”</p>' +
      '<div class="h-sec">⚔️ COMBAT ROLE · EXPEDITIONS &amp; RAIDS</div>' +
      row('Level', lvl + ' / ' + D.MAX_HERO, prev ? String(lvl + 1) : '') +
      row('Combat power', '⚔️ ' + n0(p0), prev ? n0(p1) : '') + row('HP', n0(hb0 * 2.4 * gv), prev ? n0(hb1 * 2.4 * gv) : '') + row('Attack', n0(hb0 * 0.2 * gr), prev ? n0(hb1 * 0.2 * gr) : '') +
      '<div class="h-ult">' + ULT[ultKey][1] + ' <b>Ultimate · ' + ULT[ultKey][0] + ':</b> ' + ULT_DESC[ultKey] + '</div>' +
      '<div class="h-sec">🚃 TRAIN STATION SPECIALTY</div>' +
      row('Best in ' + spec.name, slotText(h.spec, heroW0(id, h.spec, lvl), true), prev ? slotText(h.spec, heroW0(id, h.spec, lvl + 1), true) : '') +
      row('In any other wagon', '×' + heroW0(id, '', lvl).toFixed(2) + ' slot bonus', prev ? '×' + heroW0(id, '', lvl + 1).toFixed(2) : '') +
      '<div class="h-note">' + (working ? '✔ Working in the <b>' + D.WAGONS[working].name + '</b> (' + slotText(working, heroW0(id, working, lvl), true) + ')' :
        'Not stationed. Click a wagon on the train and pick a hero slot to put ' + h.name + ' to work.') + '</div>';
    if (!st) {
      det += '<p class="sub" style="margin:10px 0 0">🔒 Locked. Recruit this hero from Supply Crates or boss crates.</p>' +
        '<button class="btn wide" style="margin-top:10px" data-action="recruit-open">📦 OPEN SUPPLY CRATES</button>';
    } else {
      const cost = heroCost(st.level), need = D.ascendCost(st.stars), maxStar = st.stars >= D.MAX_STARS;
      det += gearHTML(id) + '<div class="stat-row" style="display:block;margin-top:8px"><div class="flex justify-between"><span>Shards' + (st.gear ? ' · Gear Lv ' + st.gear : '') + '</span><b>' + (maxStar ? 'MAX ★' : st.shards + ' / ' + need) + '</b></div>' +
        '<div class="meter" style="margin-top:5px"><i style="width:' + (maxStar ? 100 : clamp(st.shards / need * 100, 0, 100)) + '%"></i></div></div>' +
        (max ? '' : costHTML(cost)) +
        '<div class="flex gap-2">' +
        '<button class="btn flex-1 ' + (!max && canAfford(cost) ? '' : 'off') + '" data-action="hero-level">' + (max ? 'MAX LEVEL' : '⬆ LEVEL UP') + '</button>' +
        '<button class="btn blue flex-1 ' + (!maxStar && st.shards >= need ? '' : 'off') + '" data-action="hero-ascend">★ ASCEND</button></div>';
      if (!S.squad.includes(id)) {
        det += '<div class="text-xs font-semibold mt-3 mb-1" style="color:#8fa8d4">DEPLOY — REPLACE A SQUAD MEMBER:</div><div class="flex gap-2 flex-wrap">' +
          S.squad.map((sid, i) => '<button class="btn sm green" data-action="hero-deploy" data-slot="' + i + '">' + HERO[sid].name + '</button>').join('') + '</div>';
      } else det += '<div class="text-xs font-semibold mt-2" style="color:#7dffa8">✔ In your active raid squad</div>';
    }
    det += '</div>';
    return '<button class="x-btn close" data-action="modal-close">✕</button><h2>HERO SQUAD</h2><p class="sub">Squad power ⚔️ ' + squadPower().toLocaleString('en-US') + ' · Every hero fights in raids and can also work a wagon on the train.</p>' +
      '<div class="grid gap-5" style="grid-template-columns:minmax(0,.8fr) minmax(0,1.25fr)"><div>' + roster + '</div><div>' + det + '</div></div>';
  }
  function heroLevelUp() {
    const id = ui.heroSel, st = S.heroes[id];
    if (!st) return;
    if (st.level >= D.MAX_HERO) return toast('Hero is at max level');
    const cost = heroCost(st.level);
    if (!canAfford(cost)) return deny(cost);
    pay(cost); st.level++;
    floatText('LEVEL UP!', ui.mx, ui.my - 20, '#ffe169', true);
    shake(); questEvent('heroLevel'); refreshModal(); afterChange();
  }
  function heroAscend() {
    const id = ui.heroSel, st = S.heroes[id];
    if (!st) return;
    if (st.stars >= D.MAX_STARS) return toast('Hero already at max stars');
    const need = D.ascendCost(st.stars);
    if (st.shards < need) return toast('Need ' + (need - st.shards) + ' more shards — open Supply Crates', 'bad');
    st.shards -= need; st.stars++; emit('ascend');
    floatText('★ ASCENDED!', ui.mx, ui.my - 20, '#d9a8ff', true);
    shake(true); refreshModal(); renderHeroBar(); afterChange();
  }
  function heroDeploy(slot) {
    const id = ui.heroSel;
    if (!S.heroes[id] || S.squad.includes(id) || !S.squad[slot]) return;
    const out = S.squad[slot]; S.squad[slot] = id;
    toast(HERO[id].name + ' replaces ' + HERO[out].name + ' in the squad', 'good');
    renderHeroBar(); refreshModal(); afterChange();
  }

  /* ======================= GACHA ======================= */
  function recruitHTML() {
    const left = D.GACHA.pity - S.pity;
    return '<button class="x-btn close" data-action="modal-close">✕</button><div class="text-center">' +
      '<h2>SUPPLY DROP TAVERN</h2><p class="sub">Crack open salvaged crates for hero shards — or a brand new survivor.</p>' +
      '<div class="crate-stage"><div id="crate" class="crate"><div class="glow"></div><div class="body">❄️</div><div class="lid"></div></div></div>' +
      '<div id="pull-results" class="results">' + ui.pullHTML + '</div>' +
      '<div class="flex gap-3 justify-center flex-wrap">' + (S.tickets ? '<button class="btn green" data-action="pull" data-n="1" data-ticket="1">USE TICKET · 🎟️ ' + S.tickets + '</button>' : '') +
      '<button class="btn blue" data-action="pull" data-n="1">OPEN ×1 · 💎 ' + D.GACHA.single + '</button>' +
      '<button class="btn" data-action="pull" data-n="10">OPEN ×10 · 💎 ' + D.GACHA.ten + '</button></div>' +
      '<p class="sub" style="margin:12px 0 0;font-size:11px">You have 💎 ' + fmt(S.res.gems) + ' · Epic or better guaranteed in ' + left + ' crate' + (left === 1 ? '' : 's') +
      ' · Rates: Legendary 6% · Epic 22% · Rare shards 72%</p></div>';
  }
  function rollOne(forceRare) {
    S.pity++;
    const r = Math.random();
    let tier = r < D.GACHA.rateSSR ? 'SSR' : (r < D.GACHA.rateSSR + D.GACHA.rateSR || S.pity >= D.GACHA.pity || forceRare) ? 'SR' : 'R';
    if (tier !== 'R') S.pity = 0;
    const h = pick(D.HEROES.filter(x => x.rarity === tier));
    if (!S.heroes[h.id]) {
      S.heroes[h.id] = { level: 1, stars: D.RARITY[tier].stars, shards: 0 };
      return { h, isNew: true };
    }
    const n = tier === 'R' ? Math.floor(rand(4, 9)) : tier === 'SR' ? 6 : 5;
    S.heroes[h.id].shards += n;
    return { h, n };
  }
  function pull(n, ticket) {
    if (ui.pulling) return;
    const cost = { gems: n === 10 ? D.GACHA.ten : D.GACHA.single };
    if (ticket) { if (!S.tickets) return toast('No Recruit Tickets left', 'bad'); S.tickets--; }
    else { if (!canAfford(cost)) return deny(cost); pay(cost); }
    ui.pulling = true;
    const results = []; for (let i = 0; i < n; i++) results.push(rollOne());
    questEvent('recruit', n); save();
    const crate = $('#crate'), box = $('#pull-results');
    box.innerHTML = ''; crate.classList.remove('open'); retrigger(crate, 'shake', 660);
    setTimeout(() => {
      if (ui.modal !== 'recruit') { ui.pulling = false; afterChange(); return; }
      crate.classList.add('open'); shake(results.some(r => r.isNew));
      ui.pullHTML = results.map((r, i) =>
        '<div class="pull-card rar-' + r.h.rarity + (r.isNew ? ' new' : '') + '" style="animation-delay:' + (i * 90) + 'ms">' +
        '<canvas width="128" height="128" data-portrait="' + r.h.id + '"></canvas><b>' + r.h.name + '</b><span>' + (r.isNew ? 'NEW HERO!' : '+' + r.n + ' shards') + '</span></div>').join('');
      box.innerHTML = ui.pullHTML; paint(box);
      results.filter(r => r.isNew).forEach(r => {
        toast('🎉 New hero unlocked: ' + r.h.name + ' the ' + r.h.title + '!', 'good');
        addChat('SYSTEM', 'Commander recruited ' + r.h.name + ' (' + D.RARITY[r.h.rarity].name + ')!', 'sys');
      });
      setTimeout(() => { ui.pulling = false; if (ui.modal === 'recruit') { ui.pullHTML = ui.pullHTML.replace(/animation-delay:\d+ms/g, 'animation:none;opacity:1'); refreshModal(); $('#crate').classList.add('open'); } }, 500 + n * 90);
      afterChange();
    }, 680);
  }

  /* ======================= SHOP ======================= */
  function shopHTML() {
    const k = 1 + 0.2 * (S.stage - 1), freeReady = S.freeGemsAt <= now();
    let h = '<button class="x-btn close" data-action="modal-close">✕</button><h2>SUPPLY DEPOT</h2><p class="sub">Trade gems for emergency supplies. You have 💎 ' + fmt(S.res.gems) + '.</p>' + (window.FLRewardHTML ? window.FLRewardHTML() : '');
    h += '<div class="offer ' + (ui.shopRes === 'gems' ? 'hl' : '') + '"><span class="o-ico">💎</span><div class="o-txt"><b>Scavenged Gem Cache</b><small>+' + D.FREE_GEMS.amount + ' Gems · free every 4 hours</small></div>' +
      '<button class="btn sm green ' + (freeReady ? '' : 'off') + '" data-action="free-gems"><span id="free-timer" data-ready="' + (freeReady ? 1 : 0) + '">' + (freeReady ? 'FREE' : fmtTime(S.freeGemsAt - now())) + '</span></button></div>';
    D.SHOP.forEach(o => {
      h += '<div class="offer ' + (ui.shopRes === o.res ? 'hl' : '') + '"><span class="o-ico">' + D.RES[o.res].icon + '</span><div class="o-txt"><b>' + o.label + '</b><small>+' + fmt(Math.round(o.amount * k)) + ' ' + D.RES[o.res].name + '</small></div>' +
        '<button class="btn sm ' + (S.res.gems >= o.gems ? '' : 'off') + '" data-action="buy" data-offer="' + o.id + '">💎 ' + o.gems + '</button></div>';
    });
    return h;
  }
  function buy(id) {
    const o = D.SHOP.find(x => x.id === id);
    if (!o) return;
    const cost = { gems: o.gems };
    if (!canAfford(cost)) return deny(cost);
    pay(cost);
    const g = {}; g[o.res] = Math.round(o.amount * (1 + 0.2 * (S.stage - 1)));
    gain(g, ui.mx, ui.my - 20); refreshModal(); afterChange();
  }
  function freeGems() {
    if (S.freeGemsAt > now()) return toast('Next free cache in ' + fmtTime(S.freeGemsAt - now()));
    S.freeGemsAt = now() + D.FREE_GEMS.cooldown;
    gain({ gems: D.FREE_GEMS.amount }, ui.mx, ui.my - 20); refreshModal(); afterChange();
  }

  /* ======================= RAID / AUTO-BATTLER ======================= */
  function raidIntroHTML() {
    const st = D.stage(S.stage), my = battlePower(), ratio = my / (my + st.power);
    const odds = my >= st.power * 1.15 ? ['FAVORABLE', '#7dffa8'] : my >= st.power * 0.9 ? ['EVEN FIGHT', '#ffe169'] : ['DANGEROUS', '#ff8a7a'];
    return '<button class="x-btn close" data-action="modal-close">✕</button><h2>EXPEDITION · STAGE ' + st.n + '</h2><p class="sub">' + st.title + ' — a 15-second train battle. Fire Ultimates when they are charged.</p>' +
      '<div class="vs-row flex items-center justify-between gap-4 mb-2"><div class="flex gap-2">' +
      S.squad.map(id => '<div class="roster-item rar-' + HERO[id].rarity + '" style="width:62px"><canvas width="128" height="128" data-portrait="' + id + '"></canvas></div>').join('') +
      '</div><div class="text-2xl font-bold" style="color:#8fa8d4">VS</div><div class="flex gap-2">' +
      Array.from({ length: st.count }, () => '<div class="roster-item" style="width:' + (st.boss ? 84 : 62) + 'px;--rar:#ff6a5a"><canvas width="128" height="128" data-enemy="' + st.kind + '"></canvas></div>').join('') +
      '</div></div>' +
      '<div class="flex justify-between text-sm font-bold mb-1"><span style="color:#8ec5ff">⚔️ ' + my.toLocaleString('en-US') + '</span><span style="color:' + odds[1] + '">' + odds[0] + '</span><span style="color:#ff9a8a">' + st.power.toLocaleString('en-US') + ' ☠️</span></div>' +
      '<div class="pwr-bar"><i style="width:' + (ratio * 100) + '%"></i><u></u></div>' +
      (wLvl('turret') ? '<div class="text-xs mt-2" style="color:#b9cdf0">🎯 Turret ammo: <b>' + AMMO[S.ammo][0] + '</b> — ' + AMMO[S.ammo][1] + '</div>' : '') +
      '<div class="flex items-center justify-between gap-3 mt-4 flex-wrap"><div><div class="text-xs font-semibold mb-1" style="color:#8fa8d4">VICTORY REWARDS</div>' + rewardHTML(st.rewards) + ' <span class="chip">+2 shards / hero</span>' + (st.boss ? ' <span class="chip" style="border-color:#ffc93c;color:#ffe169">🎁 Rare Crate</span>' : '') + '</div>' +
      '<button class="btn ' + (S.res.food >= D.RAID_FOOD ? '' : 'off') + '" style="height:52px;font-size:18px" data-action="raid-start">⚔️ START BATTLE · 🍖 ' + D.RAID_FOOD + '</button></div>';
  }
  const BATTLE_T = 15;
  const ULT = { cryo: ['Cryo Freeze Bomb', '❄️'], laser: ['Orbital Laser', '🛰️'], missiles: ['Missile Barrage', '🚀'], repair: ['Field Repair', '🔧'],
    flare: ['Flare Shot', '🎯'], spores: ['Healing Spores', '🍄'], overload: ['Overload', '🔌'], wall: ['Wall of Iron', '🛡️'],
    volley: ['Stampede Volley', '💥'], rations: ['Hot Rations', '🍲'], chain: ['Chain Lightning', '⚡'], stand: ['Last Stand', '🗡️'] };
  const HERO_ULT = { kael: 'cryo', mira: 'laser', bram: 'missiles', juno: 'repair', sable: 'laser', torvald: 'missiles', nyx: 'cryo', ignis: 'missiles', pike: 'flare', dara: 'spores', vex: 'overload', olga: 'wall', finn: 'volley', rhea: 'rations', orin: 'chain', vala: 'stand' };
  /* numbers of the timed Ultimates (seconds / multipliers) */
  const UFX = { markK: 1.25, markT: 3, regenK: 0.3, regenT: 5, overK: 2, overT: 4, wallK: 0.4, wallT: 5, stunT: 3 };
  const ENEMY_NAME = { raider: 'Raider War Train', wolf: 'Giant Frost Beast', yeti: 'Tundra Behemoth', wraith: 'Frost Dreadnought' };

  function startBattle(custom) {
    if (!custom) {
      const cost = { food: D.RAID_FOOD };
      if (!canAfford(cost)) return deny(cost);
      pay(cost);
    }
    const st = custom || D.stage(S.stage), hasT = !!wLvl('turret');
    const turretP = hasT ? metaK('wpow') * D.WAGONS.turret.power * wLvl('turret') * D.F.milestone(wLvl('turret')) * (1 + 0.2 * aw('turret')) : 0;
    const artP = wLvl('artillery') ? metaK('wpow') * D.WAGONS.artillery.power * wLvl('artillery') * D.F.milestone(wLvl('artillery')) * (1 + 0.2 * aw('artillery')) : 0;
    const ids = custom && custom.ids ? custom.ids.filter(id => S.heroes[id]) : S.squad.slice();
    if (!(custom && custom.ids) && techLv('command')) { const extra = Object.keys(S.heroes).filter(id => ids.indexOf(id) < 0).sort((a, b) => heroPower(b) - heroPower(a))[0]; if (extra) ids.push(extra); }
    const baseSum = ids.reduce((a, id) => a + heroPower(id, 0, true), 0) || 1;
    const scale = (wagonPower() - turretP - artP + baseSum) / baseSum;
    /* guests (hired mercenaries) fight beside the squad; their power follows the squad average */
    const guestP = {}, avgP = baseSum * scale / Math.max(1, ids.length);
    (window.FLMeta && window.FLMeta.battleGuests ? window.FLMeta.battleGuests(st) : []).forEach(g => { if (HERO[g.id] && ids.indexOf(g.id) < 0) { ids.push(g.id); guestP[g.id] = avgP * g.k; } });
    const apK = (1 + 0.1 * techLv('ap')) * metaK('atk') * (movieOn('action') ? 1.15 : 1), plK = (1 + 0.1 * techLv('plating')) * (1 + 0.03 * wLvl('spa')), frz = st.freeze && !buff('steam') ? 0.75 : 1;
    const heroes = ids.map((id, i) => {
      const p = guestP[id] != null ? guestP[id] : heroPower(id, 0, true) * scale, mx = p * 2.4 * (1 + gearBonus(id, 'vest')) * plK * frz;
      return { i, id, name: HERO[id].name, tank: !!HERO[id].tank, ult: HERO_ULT[id] || 'missiles', max: mx, hp: mx, atk: p * 0.2 * (1 + gearBonus(id, 'rifle')) * apK,
        crit: 0.15 + gearBonus(id, 'visor'), chargeK: 1 + gearBonus(id, 'boots'), next: rand(0.3, 1.1), charge: rand(0, 0.15) };
    });
    const enemy = { name: st.title || ENEMY_NAME[st.kind], max: st.hp || st.power * 3, hp: st.hp || st.power * 3, atk: (st.atkPower || st.power) * 0.058, interval: 0.33, next: 0.9, frozenUntil: 0 };
    const turret = hasT ? { atk: turretP * apK * 0.2 * 0.55 / 1.15, next: 0.6, style: S.ammo === 'incendiary' ? 'missile' : S.ammo === 'cryo' ? 'cryo' : 'bullet' } : null;
    if (hasT) {
      if (S.ammo === 'incendiary') { heroes.forEach(h => { h.atk *= 1.15; }); turret.atk *= 1.15; }
      else if (S.ammo === 'cryo') enemy.interval *= 1.25;
      else heroes.forEach(h => { h.max *= 1.1; h.hp = h.max; });
    }
    if (wLvl('medbay')) heroes.forEach(h => { h.max *= 1 + 0.05 * wLvl('medbay'); h.hp = h.max; });
    /* battle modifiers from the meta layer (mercenaries, metro buffs, descent zones): { hp, atk, start } */
    { const md = { hp: 1, atk: 1, start: 1 }; if (st.mod) for (const k in st.mod) md[k] *= st.mod[k];
      if (window.FLMeta && window.FLMeta.battleMods) window.FLMeta.battleMods.forEach(f => { const o = f(st) || {}; for (const k in o) md[k] = (md[k] || 1) * o[k]; });
      heroes.forEach(h => { h.max *= md.hp; h.hp = h.max * Math.min(1, md.start); h.atk *= md.atk; }); if (turret) turret.atk *= md.atk; }
    const art = artP ? { atk: artP * apK * 0.2 * 1.4 / 1.15, next: 1.2 } : null;
    const others = S.wagons.map(w => w.type).filter(t => ['engine', 'turret', 'artillery', 'vault'].indexOf(t) < 0 && LIFE.indexOf(t) < 0);
    const cars = ['engine'].concat(hasT ? ['turret'] : [], art ? ['artillery'] : [], others).slice(0, 3);
    const B = {
      stage: st, mapNode: st.nodeId || null, heroes, enemy, turret, art, t: 0, last: performance.now(), over: false,
      fx: { markUntil: 0, wallUntil: 0, overUntil: 0, stunUntil: 0, regenUntil: 0, regenLast: 0, regenNum: 0 },   // timed Ultimate effects, in battle time
      scene: { kind: st.boss ? 'dread' : st.kind === 'raider' ? 'train' : 'beast', cars, heroes: heroes.map(h => ({ look: HERO[h.id].look, alive: true })), ev: [], nums: [], enemyFrac: 1, frozen: false },
    };
    const card = $('#modal-card');
    card.innerHTML = '<h2>' + (st.boss && !/^BOSS/i.test(enemy.name) ? '☠️ BOSS · ' : st.boss ? '☠️ ' : '') + enemy.name.toUpperCase() + '</h2>' +
      '<p class="sub">' + (st.region || 'Stage ' + st.n) + ' · click a glowing portrait to unleash its Ultimate.</p>' +
      '<div class="tb-wrap" id="tb-wrap"><canvas id="tb-cv"></canvas>' +
      '<div class="tb-top"><div class="tb-hp ally"><span>🚂 YOUR TRAIN</span><div><i id="tb-ahp"></i></div></div>' +
      '<div class="tb-timer" id="tb-timer">' + BATTLE_T.toFixed(1) + '</div>' +
      '<div class="tb-hp foe"><span>' + enemy.name + ' ☠️</span><div><i id="tb-ehp"></i></div></div></div><div id="tb-banner"></div></div>' +
      '<div class="tb-ults">' + heroes.map(h =>
        '<button class="tb-ult rar-' + HERO[h.id].rarity + '" data-action="ult" data-i="' + h.i + '"><canvas width="128" height="128" data-portrait="' + h.id + '"></canvas>' +
        '<span class="u-info"><b>' + h.name + '</b><span class="u-name">' + ULT[h.ult][1] + ' ' + ULT[h.ult][0] + '</span>' +
        '<span class="u-bar hp"><i></i></span><span class="u-bar ch"><i></i></span></span></button>').join('') +
      '<button class="tb-auto ' + (S.autoUlt ? 'on' : '') + '" data-action="auto-ult" id="tb-auto">AUTO<b>' + (S.autoUlt ? 'ON' : 'OFF') + '</b></button></div>';
    paint(card);
    B.el = {
      timer: $('#tb-timer'), ahp: $('#tb-ahp'), ehp: $('#tb-ehp'), cv: $('#tb-cv'),
      ults: $$('.tb-ult', card).map(b => ({ btn: b, hp: $('.hp i', b), ch: $('.ch i', b) })),
    };
    ui.locked = true; ui.render = null; ui.battle = B;
    B.raf = requestAnimationFrame(battleFrame);
    refreshHUD(); save();
  }
  function battleFrame(ts) {
    const B = ui.battle;
    if (!B || ui.modal !== 'raid' || !document.body.contains(B.el.cv)) return;
    const dt = clamp((ts - B.last) / 1000, 0, 0.05); B.last = ts;
    if (!B.over) { B.t += dt; B.heroes.forEach(h => { if (h.hp > 0) h.charge = Math.min(1, h.charge + dt / 9 * h.chargeK); }); battleSim(B); }
    B.scene.frozen = !B.over && B.t < B.enemy.frozenUntil;
    { const f = B.fx, sc = B.scene, live = !B.over;   // timed effects stop showing the moment the battle is decided
      sc.stunned = live && B.t < f.stunUntil; sc.marked = live && B.t < f.markUntil; sc.shield = live && B.t < f.wallUntil; sc.over = live && B.t < f.overUntil; sc.regen = live && B.t < f.regenUntil; }
    B.scene.enemyFrac = B.enemy.hp / B.enemy.max;
    Eng.drawBattle(B.el.cv, B.scene, dt);
    // DOM: bars, timer, ultimate buttons
    const alive = B.heroes.filter(h => h.hp > 0);
    B.el.timer.textContent = Math.max(0, BATTLE_T - B.t).toFixed(1);
    B.el.ahp.style.width = (100 * B.heroes.reduce((a, h) => a + h.hp, 0) / (B.heroes.reduce((a, h) => a + h.max, 0) || 1)) + '%';
    B.el.ehp.style.width = (100 * B.scene.enemyFrac) + '%';
    B.heroes.forEach((h, i) => {
      const e = B.el.ults[i];
      e.hp.style.width = (100 * h.hp / h.max) + '%'; e.ch.style.width = (100 * Math.min(1, h.charge)) + '%';
      e.btn.classList.toggle('ready', h.hp > 0 && h.charge >= 1 && !B.over); e.btn.classList.toggle('dead', h.hp <= 0);
    });
    if (!B.over && !alive.length) finishBattle(false);
    B.raf = requestAnimationFrame(battleFrame);
  }
  function hitEnemy(B, dmg, ev) {
    if (B.over) return;
    B.enemy.hp = Math.max(0, B.enemy.hp - dmg);
    if (ev) B.scene.ev.push(ev);
    emit('sfx:shot');
    if (B.enemy.hp <= 0) finishBattle(true);
  }
  const markK = B => (B.t < B.fx.markUntil ? UFX.markK : 1);                                    // Flare Shot: the enemy takes more damage from everything
  const squadMissing = B => clamp(1 - B.heroes.reduce((a, h) => a + Math.max(0, h.hp), 0) / (B.heroes.reduce((a, h) => a + h.max, 0) || 1), 0, 1);
  /* Auto-Ultimate: timed and healing Ultimates wait until they are not wasted; everything else fires as soon as it is charged */
  function autoUltOk(B, h) {
    const f = B.fx, cc = Math.max(B.enemy.frozenUntil, f.stunUntil) - B.t;
    switch (h.ult) {
      case 'flare': return B.t >= f.markUntil - 0.3;
      case 'overload': return B.t >= f.overUntil - 0.3;
      case 'spores': return B.t >= f.regenUntil - 0.3 && squadMissing(B) >= 0.12;
      case 'wall': return B.t >= f.wallUntil - 0.3 && cc < 1.5;
      case 'rations': return squadMissing(B) >= 0.1 || B.heroes.some(a => a !== h && a.hp > 0 && a.charge < 0.7);
      case 'cryo': case 'chain': return cc < 0.4;
      case 'stand': return B.heroes.some(a => a.hp <= 0) || squadMissing(B) >= 0.3 || B.t >= BATTLE_T - 5;
    }
    return true;
  }
  function battleSim(B) {
    const E = B.enemy, F = B.fx;
    if (F.regenLast < F.regenUntil) {   // Healing Spores: a steady heal, numbers shown once a second
      const t1 = Math.min(B.t, F.regenUntil), d = Math.max(0, t1 - F.regenLast), last = t1 >= F.regenUntil; F.regenLast = t1;
      const show = last || B.t >= F.regenNum; if (show) F.regenNum = B.t + 1;
      B.heroes.forEach(a => {
        if (a.hp > 0) { const amt = Math.min(a.max - a.hp, a.max * UFX.regenK / UFX.regenT * d); a.hp += amt; a.regenAcc = (a.regenAcc || 0) + amt; }
        if (show) { if (a.hp > 0 && a.regenAcc >= 1) B.scene.nums.push({ i: a.i, foe: true, heal: true, text: '+' + Math.round(a.regenAcc) }); a.regenAcc = 0; }
      });
    }
    for (const h of B.heroes) {
      if (h.hp <= 0 || B.over) continue;
      if (B.t >= h.next) {
        const crit = Math.random() < h.crit, dmg = h.atk * rand(0.85, 1.15) * (crit ? 1.7 : 1) * markK(B);
        h.next = B.t + 1.15 * rand(0.85, 1.15); h.charge = Math.min(1, h.charge + 0.05);
        hitEnemy(B, dmg, { k: 'shot', src: 'h', i: h.i, style: 'bullet', text: '-' + Math.round(dmg) + (crit ? '!' : ''), crit });
      }
      if (S.autoUlt && h.charge >= 1 && autoUltOk(B, h)) castUlt(B, h);
    }
    if (B.turret && !B.over && B.t >= B.turret.next) {
      const dmg = B.turret.atk * rand(0.85, 1.15) * markK(B);
      B.turret.next = B.t + 0.55 * rand(0.85, 1.15) / (B.t < F.overUntil ? UFX.overK : 1);
      hitEnemy(B, dmg, { k: 'shot', src: 't', style: B.turret.style, text: '-' + Math.round(dmg) });
    }
    if (B.art && !B.over && B.t >= B.art.next) {
      const dmg = B.art.atk * rand(0.85, 1.15) * markK(B);
      B.art.next = B.t + 1.4 * rand(0.85, 1.15) / (B.t < F.overUntil ? UFX.overK : 1);
      hitEnemy(B, dmg, { k: 'shot', src: 'a', style: 'missile', text: '-' + Math.round(dmg), crit: true });
    }
    if (!B.over && B.t >= E.next && B.t >= E.frozenUntil && B.t >= F.stunUntil) {
      const alive = B.heroes.filter(h => h.hp > 0);
      if (alive.length) {
        let tg = pick(alive); const tank = alive.find(h => h.tank); if (tank && Math.random() < 0.5) tg = tank;
        const dmg = E.atk * rand(0.85, 1.15) * (B.t < F.wallUntil ? UFX.wallK : 1);
        tg.hp = Math.max(0, tg.hp - dmg); tg.charge = Math.min(1, tg.charge + 0.02);
        B.scene.ev.push({ k: 'shot', src: 'e', tgt: tg.i, style: 'enemy', text: '-' + Math.round(dmg) }); emit('sfx:hit');
        if (tg.hp <= 0) B.scene.heroes[tg.i].alive = false;
      }
      E.next = B.t + E.interval * rand(0.8, 1.2);
    }
    if (!B.over && B.t >= BATTLE_T) {
      const af = B.heroes.reduce((a, h) => a + h.hp, 0) / (B.heroes.reduce((a, h) => a + h.max, 0) || 1);
      finishBattle(E.hp / E.max <= 0.25 && af >= E.hp / E.max);   // time-out only counts as a win when the enemy is nearly finished
    }
  }
  function castUlt(B, h) {
    if (!B || B.over || !h || h.hp <= 0 || h.charge < 1) return;
    h.charge = 0; emit('sfx:ult');
    const bn = $('#tb-banner');
    if (bn) { bn.innerHTML = '<div class="skill-banner">✦ ' + h.name + ': ' + ULT[h.ult][0] + '!</div>'; }
    retrigger($('#tb-wrap'), 'shake', 340);
    if (h.ult === 'repair') {
      B.heroes.forEach(a => { if (a.hp > 0) { const amt = Math.min(a.max - a.hp, a.max * 0.3); a.hp += amt; B.scene.nums.push({ i: a.i, foe: true, heal: true, text: '+' + Math.round(amt) }); } });
      return B.scene.ev.push({ k: 'ult', type: 'repair', i: h.i });
    }
    const F = B.fx, big = dmg => { B.scene.nums.push({ text: '-' + Math.round(dmg), big: true }); hitEnemy(B, dmg); };
    if (h.ult === 'flare') { F.markUntil = B.t + UFX.markT; return B.scene.ev.push({ k: 'ult', type: 'flare', i: h.i }); }
    if (h.ult === 'spores') { F.regenUntil = B.t + UFX.regenT; F.regenLast = B.t; F.regenNum = B.t + 1; return B.scene.ev.push({ k: 'ult', type: 'spores', i: h.i }); }
    if (h.ult === 'wall') { F.wallUntil = B.t + UFX.wallT; return B.scene.ev.push({ k: 'ult', type: 'wall', i: h.i }); }
    if (h.ult === 'overload') {
      if (B.turret || B.art) {
        F.overUntil = B.t + UFX.overT;
        if (B.turret) B.turret.next = Math.min(B.turret.next, B.t + 0.1);
        if (B.art) B.art.next = Math.min(B.art.next, B.t + 0.25);
        return B.scene.ev.push({ k: 'ult', type: 'overload', i: h.i });
      }
      B.scene.ev.push({ k: 'ult', type: 'overload', i: h.i, direct: true });   // no guns on this train: the charge goes straight into the enemy
      return big(h.atk * 3 * markK(B));
    }
    if (h.ult === 'volley') {
      B.scene.ev.push({ k: 'ult', type: 'volley', i: h.i });
      for (let k = 0; k < 6; k++) { const crit = Math.random() < h.crit, d = h.atk * 0.5 * (crit ? 1.7 : 1) * markK(B); hitEnemy(B, d, { k: 'shot', src: 'h', i: h.i, style: 'slug', text: '-' + Math.round(d) + (crit ? '!' : ''), crit, delay: k * 0.11 }); }
      return;
    }
    if (h.ult === 'rations') {
      B.heroes.forEach(a => {
        if (a.hp <= 0) return;
        const amt = Math.min(a.max - a.hp, a.max * 0.15); a.hp += amt; B.scene.nums.push({ i: a.i, foe: true, heal: true, text: '+' + Math.round(amt) });
        if (a !== h) a.charge = Math.min(1, a.charge + 0.3);
      });
      return B.scene.ev.push({ k: 'ult', type: 'rations', i: h.i });
    }
    if (h.ult === 'chain') { F.stunUntil = B.t + UFX.stunT; B.scene.ev.push({ k: 'ult', type: 'chain', i: h.i }); return big(h.atk * 1.8 * markK(B)); }
    if (h.ult === 'stand') {
      const miss = squadMissing(B), down = B.heroes.filter(a => a.hp <= 0).sort((a, b) => b.max - a.max)[0];   // the missing HP is measured before the revive
      if (down) { down.hp = down.max * 0.3; down.charge = 0; down.next = B.t + rand(0.3, 0.8); B.scene.heroes[down.i].alive = true; B.scene.nums.push({ i: down.i, foe: true, heal: true, text: '+' + Math.round(down.hp) }); }
      B.scene.ev.push({ k: 'ult', type: 'stand', i: h.i, rev: down ? down.i : -1 });
      return big(h.atk * (1.5 + 3 * miss) * markK(B));
    }
    if (h.ult === 'missiles') {
      for (let k = 0; k < 6; k++) { const d = h.atk * 0.55 * markK(B); hitEnemy(B, d, { k: 'shot', src: 'h', i: h.i, style: 'missile', text: '-' + Math.round(d), crit: true, delay: k * 0.08 }); }
      return;
    }
    const dmg = h.atk * (h.ult === 'laser' ? 3.5 : 2) * markK(B);
    if (h.ult === 'cryo') B.enemy.frozenUntil = B.t + 2.5;
    B.scene.ev.push({ k: 'ult', type: h.ult, i: h.i });
    B.scene.nums.push({ text: '-' + Math.round(dmg), big: true });
    hitEnemy(B, dmg);
  }
  /* auto-raid: no battle screen, used only when the squad clearly outclasses the stage */
  function autoClear() {
    const st = D.stage(S.stage), cost = { food: D.RAID_FOOD };
    if (!canAfford(cost) || battlePower() < st.power * 1.1) return false;
    pay(cost);
    const vk = 1 + 0.05 * wLvl('vault'), r = {};
    for (const k in st.rewards) r[k] = k === 'gems' || k === 'scrap' ? st.rewards[k] : Math.round(st.rewards[k] * vk);
    gain(r); S.stage++;
    questEvent('raidWin'); if (st.boss) emit('bossWin');
    S.squad.forEach(id => { if (S.heroes[id]) S.heroes[id].shards += 2; });
    floatText('⚔️ STAGE ' + st.n + ' CLEARED', innerWidth - 160, innerHeight - 140, '#8dffa8', true);
    afterChange(); return true;
  }
  function finishBattle(win) {
    const B = ui.battle;
    if (!B || B.over) return;
    B.over = true; emit('battleEnd');
    if (B.stage.clanBoss) {
      const dmg = Math.round(B.enemy.max - B.enemy.hp), html = window.FLMeta ? window.FLMeta.clanBossHit(dmg) : '';
      afterChange();
      setTimeout(() => {
        const wrap = $('#tb-wrap'); if (!wrap || ui.battle !== B) return;
        const el = document.createElement('div'); el.className = 'b-result win'; el.innerHTML = html; wrap.appendChild(el);
        ui.locked = false; shake(true);
      }, 1000);
      return;
    }
    emit('seen:' + B.scene.kind); if (!win) emit('sfx:lose');
    const st = B.stage, vk = 1 + 0.05 * wLvl('vault'), rewards = {};
    if (win) for (const k in st.rewards) rewards[k] = k === 'gems' || k === 'scrap' ? st.rewards[k] : Math.round(st.rewards[k] * vk); else if (!B.mapNode && !st.side) rewards.coal = 40;
    gain(rewards);
    if (st.side) emit('side:' + st.side + (win ? ':win' : ':lose'));
    let extra = '';
    if (win) {
      if (B.mapNode) S.map.done[B.mapNode] = 1; else if (!st.side) S.stage++;
      questEvent('raidWin'); if (st.boss) emit('bossWin'); if (B.mapNode) emit('conquer');
      if (wLvl('brig') && S.prisoners < brigCells() && B.scene.kind === 'train' && Math.random() < 0.4) { S.prisoners++; extra += '<div class="text-sm mb-1" style="color:#ffd24a">⛓️ A raider was captured and thrown in the Brig</div>'; }
      B.heroes.forEach(h => { if (S.heroes[h.id]) S.heroes[h.id].shards += 2; });
      extra += '<div class="text-sm mb-1" style="color:#d9a8ff">Hero XP: +2 shards for every squad hero</div>';
      if (st.boss) {
        S.tech.tokens += 2; extra += '<div class="text-sm mb-1" style="color:#9fe3ff">⏩ +2 Speed-Up tokens</div>';
        const r = rollOne(true);
        extra += '<div class="text-sm mb-1" style="color:#ffe169">🎁 Rare Supply Crate: ' + r.h.name + (r.isNew ? ' — NEW HERO!' : ' +' + r.n + ' shards') + '</div>';
        if (r.isNew) addChat('SYSTEM', 'Commander recruited ' + r.h.name + ' from a boss crate!', 'sys');
      }
      addChat('SYSTEM', 'Commander ' + (B.mapNode ? 'conquered ' + st.title : st.side ? 'defeated ' + st.title : 'cleared Stage ' + st.n) + (st.boss ? ' — BOSS DEFEATED!' : '') + ' 🏆', 'sys');
    }
    renderHeroBar(); afterChange();
    setTimeout(() => {
      const wrap = $('#tb-wrap'); if (!wrap || ui.battle !== B) return;
      const el = document.createElement('div');
      el.className = 'b-result ' + (win ? 'win' : 'lose');
      el.innerHTML = '<div><h3>' + (win ? 'VICTORY!' : 'DEFEAT') + '</h3><p class="sub" style="margin:4px 0 8px">' +
        (win ? (B.mapNode ? st.title + ' conquered — the rail line is yours.' : st.side ? st.title + ' defeated — the loot is yours.' : 'Stage ' + st.n + ' cleared — next stop: Stage ' + S.stage + '.') : 'Your squad retreats. Level up heroes, upgrade wagons or use your Ultimates.') + '</p>' +
        '<div class="mb-2">' + rewardHTML(rewards) + '</div>' + extra +
        '<div class="flex gap-3 justify-center mt-3"><button class="btn ' + (B.mapNode ? '' : 'ghost') + '" data-action="modal-close">' + (B.mapNode ? 'BACK TO MAP' : st.side ? 'CONTINUE' : 'COLLECT') + '</button>' +
        (B.mapNode || st.side ? '' : '<button class="btn" data-action="raid-open">' + (win ? 'NEXT STAGE ▶' : 'RETRY ↻') + '</button>') + '</div></div>';
      wrap.appendChild(el);
      ui.locked = false; shake(win);
    }, 1100);
  }
  function openRaid() {
    if (ui.battle && !ui.battle.over) return;
    if (ui.battle) cancelAnimationFrame(ui.battle.raf);
    ui.battle = null;
    openModal('raid', raidIntroHTML, true);
  }

  /* ======================= WORLD MAP ======================= */
  function mapUnlocks() {
    WM.REGIONS.forEach(r => {
      if (S.map.unlocked[r.id] || wLvl('engine') < r.lvl || totalPower() < r.power) return;
      S.map.unlocked[r.id] = 1;
      toast('🌍 New region unlocked: ' + r.name + '!', 'good');
      addChat('SYSTEM', 'Commander opened the rail line to ' + r.name + '!', 'sys');
      save();
    });
  }
  function nodeInfo(n) {
    const pts = WM.findPath(S.map.pos, n.id, S.map), len = pts ? WM.pathLen(pts) : 0, here = S.map.pos === n.id;
    const cold = !techLv('icebreaker') && (n.region === 'as' || n.region === 'an');
    return { pts, len, here, cold, km: Math.round(len * 2000) * 10, coal: (here ? (n.fight ? 0 : 10) : Math.max(10, Math.round(len * 200) * 5)) * (cold ? 2 : 1) };
  }
  function mapCardHTML() {
    const sel = ui.mapSel, x = '<button class="x-btn" data-action="map-deselect">✕</button>';
    if (!sel) {
      return '<div class="d-head"><div class="d-ico">🌍</div><div><h3>Rail Network</h3><div class="lv">6 REGIONS</div></div></div>' +
        '<p class="d-desc">Pick a node on the map and deploy your train. Regions open as your Locomotive level and Combat Power grow.</p>' +
        WM.REGIONS.map(r => {
          const u = S.map.unlocked[r.id], n = WM.NODES.filter(k => k.region === r.id), d = n.filter(k => k.fight && S.map.done[k.id]).length;
          return '<button class="stat-row map-reg" data-action="map-region" data-id="' + r.id + '"><span>' + (u ? '✅' : '🔒') + ' ' + r.name + '</span><b>' +
            (u ? d + '/' + n.filter(k => k.fight).length + ' conquered' : 'Lv ' + r.lvl + (r.power ? ' · ⚔️ ' + fmt(r.power) : '')) + '</b></button>';
        }).join('');
    }
    if (sel.slice(0, 2) === 'r:') {
      const r = WM.REG[sel.slice(2)], u = S.map.unlocked[r.id];
      return '<div class="d-head"><div class="d-ico">' + (u ? '🚩' : '🔒') + '</div><div><h3>' + r.name + '</h3><div class="lv">' + r.temp + '°C · ' + (u ? 'UNLOCKED' : 'LOCKED') + '</div></div>' + x + '</div>' +
        '<p class="d-desc">' + r.blurb + '</p>' +
        '<div class="stat-row"><span>Locomotive level</span><b class="' + (wLvl('engine') >= r.lvl ? 'next' : 'lackt') + '">' + wLvl('engine') + ' / ' + r.lvl + '</b></div>' +
        '<div class="stat-row"><span>Combat power</span><b class="' + (totalPower() >= r.power ? 'next' : 'lackt') + '">' + fmt(totalPower()) + ' / ' + fmt(r.power) + '</b></div>' +
        (u ? WM.NODES.filter(n => n.region === r.id && !WM.hidden(n, S.map)).map(n => '<button class="stat-row map-reg" data-action="map-node" data-id="' + n.id + '"><span>' + WM.TYPE[n.type].icon + ' ' + n.name + '</span><b>' + (n.once && S.map.done[n.id] ? '✔' : '›') + '</b></button>').join('')
          : '<p class="d-desc" style="margin-top:10px">A snowstorm hides this continent. Upgrade the Locomotive and grow your Combat Power to push the rail line through.</p>');
    }
    const n = WM.node(sel), ty = WM.TYPE[n.type], inf = nodeInfo(n), fight = !!n.fight, done = n.once && S.map.done[n.id];
    const cd = S.map.cd[n.id] > now() ? S.map.cd[n.id] - now() : 0, job = S.map.job, busy = job && job.id !== n.id, mining = job && job.id === n.id;
    let h = '<div class="d-head"><div class="d-ico">' + ty.icon + '</div><div><h3>' + n.name + '</h3><div class="lv">' + ty.label.toUpperCase() + ' · ' + WM.REG[n.region].name.toUpperCase() + '</div></div>' + x + '</div>' +
      '<div class="stat-row" style="margin-top:10px"><span>Distance</span><b>' + (inf.here ? 'Train is here' : inf.pts ? fmt(inf.km) + ' km' : '— no open track') + '</b></div>' +
      '<div class="stat-row"><span>Travel fuel</span><b class="' + (S.res.coal >= inf.coal ? '' : 'lackt') + '">🪨 ' + fmt(inf.coal) + '</b></div>' +
      (inf.cold ? '<div class="act-alert" style="margin-top:6px">❄️ Freezing penalty: 2× travel fuel' + (n.fight ? ' and −25% squad HP' : '') + '. Research <b>Icebreaker Hull</b> in the Tech tree.</div>' : '');
    if (fight) {
      const my = totalPower(), odds = my >= n.power * 1.15 ? ['FAVORABLE', '#7dffa8'] : my >= n.power * 0.9 ? ['EVEN FIGHT', '#ffe169'] : ['DANGEROUS', '#ff8a7a'];
      h += '<div class="stat-row"><span>Enemy power</span><b>☠️ ' + fmt(n.power) + ' <span style="color:' + odds[1] + '">· ' + odds[0] + '</span></b></div>';
    } else if (n.city) h += '<p class="d-desc" style="margin-top:8px">A dead metropolis under the ice. Park at the edge, light the floodlights and send your squad in with sleds: hospitals for medicine, hardware stores for tools, old depots for spare parts. The longer you stay, the more you carry out — and the likelier bandits or wolves find you.</p>';
    else if (n.rig) h += '<p class="d-desc" style="margin-top:8px">An old-world extractor held by raiders. Bring the train here to storm it, then leave a hero behind as garrison. Oil fields pump Coal around the clock; geothermal wells cut your Coal burn for good.</p>';
    else h += '<div class="stat-row"><span>' + (n.type === 'mine' ? 'Mining time' : 'Salvage time') + '</span><b>⏱ ' + n.dur + 's' + (n.cooldown ? ' · ' + n.cooldown + 's cooldown' : '') + '</b></div>';
    h += '<div class="text-xs font-semibold mt-3 mb-1" style="color:#8fa8d4">' + (n.city ? 'LOOT' : n.rig ? 'WHAT IT GIVES' : 'REWARDS') + '</div><div>' + (n.rig ? '<span class="chip">🪨 Coal every hour</span> <span class="chip">♨️ Lower Coal burn</span>' : n.city ? '<span class="chip">💊 Medicine</span> <span class="chip">🧰 Tools</span> <span class="chip">⚙️ Spare parts</span> <span class="chip">🔌 Copper wire</span> <span class="chip">⭕ Rubber seals</span>' : rewardHTML(n.rewards)) +
      (n.shards ? ' <span class="chip">+' + n.shards + ' hero shards</span>' : '') + (n.type === 'boss' ? ' <span class="chip" style="border-color:#ffc93c;color:#ffe169">🎁 Rare Crate</span>' : '') + '</div>';
    let btn;
    if (done) btn = '<div class="btn ghost wide off">✔ ' + (fight ? 'CONQUERED' : 'EXPLORED') + '</div>';
    else if (mining) btn = '<div class="btn ghost wide off">⛏️ WORKING · ' + fmtTime(job.endsAt - now()) + '</div>';
    else if (ui.travel) btn = '<div class="btn ghost wide off">🚂 TRAIN EN ROUTE…</div>';
    else if (busy) btn = '<div class="btn ghost wide off">TRAIN BUSY · ' + fmtTime(job.endsAt - now()) + '</div>';
    else if (cd) btn = '<div class="btn ghost wide off">RESPAWNS IN ' + fmtTime(cd) + '</div>';
    else if (!inf.pts) btn = '<div class="act-alert">🚧 ' + WM.blocker(n, S.map) + '</div><div class="btn ghost wide off">TRACK BLOCKED</div>';
    else btn = '<button class="btn wide ' + (S.res.coal >= inf.coal ? '' : 'off') + '" data-action="map-deploy">🚂 ' + (inf.here ? (fight ? 'ATTACK' : n.city ? 'ENTER THE RUINS' : n.rig ? 'OPEN THE SITE' : 'START WORK') : 'DEPLOY TRAIN') + '</button>';
    return h + '<div style="margin-top:12px">' + btn + '</div>';
  }
  function renderMapCard(force) {
    const html = mapCardHTML();
    if (force || html !== ui.mapSig) { ui.mapSig = html; $('#map-card').innerHTML = html; }
    const st = '🚂 Lv ' + wLvl('engine') + '   ⚔️ ' + fmt(totalPower()) + '   🪨 ' + fmt(S.res.coal) + '   💎 ' + fmt(S.res.gems);
    if ($('#map-stats').textContent !== st) $('#map-stats').textContent = st;
  }
  function deployTrain() {
    const n = WM.node(ui.mapSel); if (!n || ui.travel) return;
    if (n.once && S.map.done[n.id]) return toast('Already conquered');
    if (S.map.job) return toast('Your train is busy at ' + WM.node(S.map.job.id).name + ' for ' + fmtTime(S.map.job.endsAt - now()), 'bad');
    if (S.map.cd[n.id] > now()) return toast('Nothing left to salvage yet — back in ' + fmtTime(S.map.cd[n.id] - now()));
    const inf = nodeInfo(n);
    if (!inf.pts) return toast('🚧 ' + WM.blocker(n, S.map), 'bad');
    if (S.res.coal < inf.coal) return deny({ coal: inf.coal });
    S.res.coal -= inf.coal;
    if (inf.here) { S.map.pos = n.id; return arrive(n.id); }
    ui.travel = { pts: inf.pts, len: inf.len, d: 0, speed: inf.len / clamp(inf.len / 0.07, 1.5, 9), to: n.id };
    WM.cam.follow = true; emit('sfx:depart');
    S.map.travel = n.id; save(); renderMapCard(true);
  }
  function arrive(id, quiet) {
    const n = WM.node(id);
    S.map.pos = id; S.map.travel = null; ui.travel = null; emit('arrive');
    if (n && n.city) { save(); renderMapCard(true); if (!quiet && window.FLWorld) window.FLWorld.scavenge(n); return; }
    if (n && n.rig) { save(); renderMapCard(true); if (!quiet && window.FLFrontier) window.FLFrontier.openRig(n.rig); return; }
    if (n && !n.fight) {
      S.map.job = { id, endsAt: now() + n.dur * 1000, dur: n.dur * 1000 };
      toast((n.type === 'mine' ? '⛏️ Mining started at ' : '📦 Salvaging ') + n.name + ' — ' + n.dur + 's', 'good');
    } else if (n && !quiet) {
      openModal('raid', () => '', true);
      startBattle({ n: 0, freeze: !techLv('icebreaker') && (n.region === 'as' || n.region === 'an'), nodeId: n.id, region: WM.REG[n.region].name, boss: n.type === 'boss', kind: n.kind || 'raider', title: n.name, power: n.power, rewards: n.rewards });
    }
    save(); renderMapCard(true);
  }
  function finishJob() {
    const n = WM.node(S.map.job.id); S.map.job = null;
    if (!n) return;
    const txt = Object.keys(n.rewards).map(k => '+' + fmt(n.rewards[k]) + ' ' + D.RES[k].icon).join('  ');
    if (ui.map) { const c = $('#map-cv').getBoundingClientRect(); gain(n.rewards, c.left + c.width / 2, c.top + c.height / 2); shake(); } else gain(n.rewards);
    if (n.shards) { const id = pick(Object.keys(S.heroes)); S.heroes[id].shards += n.shards; toast('✨ ' + HERO[id].name + ' found ' + n.shards + ' shards in the bunker', 'good'); }
    if (n.cooldown) S.map.cd[n.id] = now() + n.cooldown * 1000;
    S.map.done[n.id] = (S.map.done[n.id] || 0) + 1; emit('mapJob');
    toast((n.type === 'mine' ? '⛏️ ' : '📦 ') + n.name + ' complete: ' + txt, 'good');
    renderHeroBar(); afterChange(); if (ui.map) renderMapCard(true);
  }
  function mapFrame(ts) {
    if (!ui.map) return;
    const dt = clamp((ts - ui.mapLast) / 1000, 0, 0.1); ui.mapLast = ts;
    let tp;
    if (ui.travel) {
      ui.travel.d += dt * ui.travel.speed;
      tp = WM.pointAt(ui.travel.pts, Math.min(ui.travel.d, ui.travel.len));
      if (ui.travel.d >= ui.travel.len) arrive(ui.travel.to);
    } else { const p = WM.pos(S.map.pos); tp = { x: p[0], y: p[1], dx: -1, dy: 0 }; }
    const job = S.map.job;
    WM.draw($('#map-cv'), {
      unlocked: S.map.unlocked, done: S.map.done, pass: S.map.pass, cd: S.map.cd, sel: ui.mapSel, now: now(),
      train: { x: tp.x, y: tp.y, dx: tp.dx, dy: tp.dy, moving: !!ui.travel },
      job: job ? { id: job.id, frac: 1 - (job.endsAt - now()) / job.dur } : null,
    }, dt);
    ui.mapAcc += dt;
    if (ui.mapAcc > 0.25) { ui.mapAcc = 0; renderMapCard(); }
    requestAnimationFrame(mapFrame);
  }
  function centerOnTrain(z) {
    const p = ui.travel ? WM.pointAt(ui.travel.pts, Math.min(ui.travel.d, ui.travel.len)) : { x: WM.pos(S.map.pos)[0], y: WM.pos(S.map.pos)[1] };
    WM.centerOn(p.x, p.y, z); WM.cam.follow = !!ui.travel;
  }
  function openMap() {
    closeDrawer(); mapUnlocks();
    ui.map = true; ui.mapSel = null; ui.mapLast = performance.now();
    centerOnTrain(0.72);
    $('#worldmap').classList.add('open'); renderMapCard(true);
    requestAnimationFrame(mapFrame);
  }
  function closeMap() {
    if (ui.travel) arrive(ui.travel.to, true);
    ui.map = false; $('#worldmap').classList.remove('open');
  }

  /* ======================= TECH RESEARCH ======================= */
  const techCost = (t, l) => { const o = {}; for (const k in t.cost) o[k] = Math.round(t.cost[k] * Math.pow(1.6, l) / 10) * 10; return o; };
  const techTime = (t, l) => Math.max(5, Math.round((t.time || 240 * Math.pow(1.5, l)) * Math.max(0.5, 1 - 0.05 * Math.max(0, wLvl('lab') - 1)) / (1 + cinemaBonus())));
  const techFx = (t, l) => (t.milestone ? (l ? '✔ Unlocked' : '🔒 Locked') : (l ? (t.neg ? '-' : '+') + t.per * l + t.unit : 'No bonus yet'));
  const gemSkip = () => Math.max(5, Math.ceil((S.tech.active.endsAt - now()) / 6000));
  function techHTML() {
    const tab = ui.techTab, br = D.TECH[tab], act = S.tech.active, hasLab = !!wLvl('lab');
    let h = '<button class="x-btn close" data-action="modal-close">✕</button><h2>🔬 TECH RESEARCH</h2>' +
      '<p class="sub">One research at a time. Every Research Lab level above 1 makes research 5% faster. ⏩ Speed-Up tokens: <b>' + S.tech.tokens + '</b></p>';
    if (act) {
      const t = TECHS[act.id];
      h += '<div class="tech-active"><div class="flex items-center gap-3"><div class="d-ico">' + t.icon + '</div><div class="flex-1 min-w-0"><div class="font-bold">' + t.name + ' → Lv ' + (techLv(t.id) + 1) + '</div>' +
        '<div class="meter tech-meter"><i id="tech-bar"></i></div></div><div class="tech-time" id="tech-time"></div></div>' +
        '<div class="flex gap-2 mt-2 flex-wrap"><button class="btn sm green flex-1 ' + (act.helped ? 'off' : '') + '" data-action="tech-help">🤝 ' + (act.helped ? 'CLAN HELPED' : 'ASK CLAN HELP (−15%)') + '</button>' +
        '<button class="btn sm blue flex-1 ' + (S.tech.tokens ? '' : 'off') + '" data-action="tech-token">⏩ USE TOKEN (−60s) · ' + S.tech.tokens + '</button>' +
        '<button class="btn sm flex-1" data-action="tech-gems">⏩ FINISH NOW · 💎 <span id="tech-gem"></span></button></div></div>';
    } else if (!hasLab) h += '<div class="act-alert">Build a <b>Research Lab</b> wagon to start researching.</div>';
    h += '<div class="tech-tabs">' + Object.keys(D.TECH).map(k => '<button class="tech-tab ' + (k === tab ? 'on' : '') + '" style="--tc:' + D.TECH[k].color + '" data-action="tech-tab" data-v="' + k + '">' + D.TECH[k].icon + ' ' + D.TECH[k].name + '</button>').join('') + '</div>' +
      '<div class="tech-list" style="--tc:' + br.color + '">';
    br.list.forEach(t => {
      const l = techLv(t.id), max = l >= t.max, c = techCost(t, l), running = act && act.id === t.id;
      h += '<div class="tech-card' + (max ? ' max' : '') + '"><div class="d-ico">' + t.icon + '</div><div class="flex-1 min-w-0">' +
        '<div class="flex justify-between gap-2"><b>' + t.name + '</b><span class="tech-lv">' + (t.milestone ? (l ? 'DONE' : 'MILESTONE') : 'Lv ' + l + ' / ' + t.max) + '</span></div>' +
        '<p>' + t.desc + '</p><div class="tech-fx"><span>' + (t.milestone ? t.text : techFx(t, l)) + '</span>' +
        (max || t.milestone ? '' : '<span class="arrow">→</span><span class="next">' + techFx(t, l + 1) + '</span>') + '</div>' +
        (max ? '' : '<div class="flex items-center justify-between gap-2 flex-wrap">' + costHTML(c).replace('class="cost"', 'class="cost" style="margin:6px 0 0"') +
          '<span class="tech-dur">⏱ ' + fmtTime(techTime(t, l) * 1000) + '</span></div>') + '</div>' +
        (max ? '<div class="btn sm ghost off">MAXED</div>' : running ? '<div class="btn sm ghost off">RUNNING…</div>' :
          '<button class="btn sm ' + (!act && hasLab && canAfford(c) ? '' : 'off') + '" data-action="tech-start" data-id="' + t.id + '">RESEARCH</button>') + '</div>';
    });
    return h + '</div>';
  }
  function techLive() {
    const a = S.tech.active; if (!a) return;
    const tm = $('#tech-time'), bar = $('#tech-bar'), gm = $('#tech-gem');
    if (tm) tm.textContent = fmtTime(a.endsAt - now());
    if (bar) bar.style.width = clamp(100 * (1 - (a.endsAt - now()) / a.dur), 0, 100) + '%';
    if (gm) gm.textContent = gemSkip();
  }
  function openTech() { openModal('tech', techHTML, true); techLive(); }
  function startTech(id) {
    const t = TECHS[id], l = techLv(id);
    if (!wLvl('lab')) return toast('Build a Research Lab wagon first', 'bad');
    if (S.tech.active) return toast('Another research is already running', 'bad');
    if (!t || l >= t.max) return;
    const c = techCost(t, l);
    if (!canAfford(c)) return deny(c);
    pay(c);
    const dur = techTime(t, l) * 1000;
    S.tech.active = { id, endsAt: now() + dur, dur, helped: false };
    toast('🔬 Researching ' + t.name + '…', 'good');
    refreshModal(); techLive(); afterChange();
  }
  function finishTech() {
    const a = S.tech.active, t = TECHS[a.id];
    S.tech.active = null; S.tech.levels[a.id] = techLv(a.id) + 1; emit('research');
    toast('✅ Research complete: ' + t.name + (t.milestone ? '' : ' Lv ' + techLv(a.id)), 'good');
    addChat('SYSTEM', 'Commander finished researching ' + t.name + '!', 'sys');
    shake();
    if (ui.modal === 'tech') refreshModal();
    afterChange();
  }
  function techHelp() {
    const a = S.tech.active; if (!a) return;
    if (a.helped) return toast('Your clan already helped with this research');
    a.helped = true; a.endsAt -= a.dur * 0.15;
    [0, 350, 700].forEach((d, i) => setTimeout(() => addChat(D.CHAT.names[(i * 3 + Math.floor(Math.random() * 3)) % D.CHAT.names.length], 'helped speed up your research 🤝'), d));
    floatText('−15% TIME', ui.mx, ui.my - 20, '#8dffa8', true);
    refreshModal(); techLive(); save();
  }
  function techToken() {
    const a = S.tech.active; if (!a) return;
    if (!S.tech.tokens) return toast('No Speed-Up tokens left — claim supply chests or beat bosses', 'bad');
    S.tech.tokens--; a.endsAt -= 60000;
    floatText('−60s', ui.mx, ui.my - 20, '#9fe3ff', true);
    refreshModal(); techLive(); save();
  }
  function techGems() {
    const a = S.tech.active; if (!a) return;
    const c = { gems: gemSkip() };
    if (!canAfford(c)) return deny(c);
    pay(c); a.endsAt = now();
  }

  /* ======================= HERO GEAR: FORGE, FUSION, EQUIP ======================= */
  const gk = (type, tier) => type + ':' + tier;
  const gCount = (type, tier) => S.gear.inv[gk(type, tier)] || 0;
  const gName = (type, tier) => D.GEAR.tiers[tier].name + ' ' + D.GEAR.types[type].name;
  function forgeHTML() {
    const G = D.GEAR, fk = ui.fuseKey; ui.fuseKey = null;
    let h = '<button class="x-btn close" data-action="modal-close">✕</button><h2>⚒️ WORKSHOP FORGE</h2>' +
      '<p class="sub">Forge Common gear, then fuse 3 identical pieces into the next tier. You have 🔩 ' + fmt(S.res.steel) + ' · ⚙️ ' + fmt(S.res.scrap) + ' Scrap (from raids, wrecks and repairs).</p>' +
      '<div class="forge-grid">';
    Object.keys(G.types).forEach(type => {
      const t = G.types[type];
      h += '<div class="forge-row"><div class="forge-head"><div class="d-ico">' + t.icon + '</div><div class="min-w-0"><b>' + t.name + '</b><small>+' + t.stat + '</small></div>' +
        '<button class="btn sm ' + (canAfford(G.forge) ? '' : 'off') + '" data-action="forge" data-type="' + type + '">FORGE<br><small>🔩 ' + G.forge.steel + ' ⚙️ ' + G.forge.scrap + '</small></button></div><div class="forge-tiers">';
      G.tiers.forEach((tr, i) => {
        const n = gCount(type, i), canFuse = n >= 3 && i < G.tiers.length - 1;
        h += '<div class="gear-cell' + (n ? '' : ' empty') + (fk === gk(type, i) ? ' just' : '') + '" style="--gc:' + tr.col + '"><span class="g-ico">' + t.icon + '</span><span class="g-n">×' + n + '</span>' +
          '<span class="g-t">' + tr.name + '</span><span class="g-v">+' + t.vals[i] + '%</span>' +
          (canFuse ? '<button class="fuse-btn" data-action="fuse" data-type="' + type + '" data-tier="' + i + '">🔥 FUSE 3→1</button>' : '') + '</div>';
      });
      h += '</div></div>';
    });
    return h + '</div><p class="sub" style="margin:12px 0 0;font-size:11px">Equip gear on the Hero Squad screen — click any hero card at the bottom of the screen.</p>';
  }
  function forgeGear(type) {
    if (!D.GEAR.types[type]) return;
    if (!canAfford(D.GEAR.forge)) return deny(D.GEAR.forge);
    pay(D.GEAR.forge);
    S.gear.inv[gk(type, 0)] = gCount(type, 0) + 1; ui.fuseKey = gk(type, 0); emit('forge');
    floatText('+1 ' + gName(type, 0), ui.mx, ui.my - 24, '#d9dfe8');
    refreshModal(); afterChange();
  }
  function fuseGear(type, tier) {
    if (gCount(type, tier) < 3 || tier >= D.GEAR.tiers.length - 1) return;
    S.gear.inv[gk(type, tier)] -= 3; S.gear.inv[gk(type, tier + 1)] = gCount(type, tier + 1) + 1;
    ui.fuseKey = gk(type, tier + 1); emit('fuse');
    Eng.burst(ui.mx, ui.my); Eng.burst(ui.mx, ui.my); shake(true);
    floatText('🔥 ' + gName(type, tier + 1) + '!', ui.mx, ui.my - 30, D.GEAR.tiers[tier + 1].col, true);
    if (tier + 1 >= 3) addChat('SYSTEM', 'Commander fused a ' + gName(type, tier + 1) + '!', 'sys');
    refreshModal(); afterChange();
  }
  function gearHTML(id) {
    const G = D.GEAR, eq = S.gear.eq[id] || {};
    let better = false;
    const cells = Object.keys(G.types).map(type => {
      const t = G.types[type], tr = eq[type];
      for (let i = G.tiers.length - 1; i > (tr == null ? -1 : tr); i--) if (gCount(type, i)) better = true;
      return tr == null ? '<div class="gear-slot empty" title="' + t.name + '"><span>' + t.icon + '</span><small>empty</small></div>' :
        '<button class="gear-slot" style="--gc:' + G.tiers[tr].col + '" data-action="gear-off" data-type="' + type + '" title="' + gName(type, tr) + ' — click to unequip"><span>' + t.icon + '</span><small>+' + t.vals[tr] + '% ' + t.stat + '</small></button>';
    }).join('');
    return '<div class="h-sec">🛠 GEAR</div><div class="gear-slots">' + cells + '</div>' +
      '<div class="flex gap-2" style="margin-top:6px"><button class="btn sm green flex-1 ' + (better ? '' : 'off') + '" data-action="gear-best">⚙ EQUIP BEST</button>' +
      '<button class="btn sm ghost flex-1" data-action="forge-open">⚒️ OPEN FORGE</button></div>';
  }
  function equipBest() {
    const id = ui.heroSel; if (!S.heroes[id]) return;
    const eq = S.gear.eq[id] || (S.gear.eq[id] = {}); let n = 0;
    Object.keys(D.GEAR.types).forEach(type => {
      const cur = eq[type] == null ? -1 : eq[type];
      for (let i = D.GEAR.tiers.length - 1; i > cur; i--) {
        if (!gCount(type, i)) continue;
        S.gear.inv[gk(type, i)]--; if (cur >= 0) S.gear.inv[gk(type, cur)] = gCount(type, cur) + 1;
        eq[type] = i; n++; break;
      }
    });
    if (!n) return toast('No better gear in the inventory — forge or fuse some in the Workshop');
    floatText('GEARED UP!', ui.mx, ui.my - 20, '#8dffa8', true); shake();
    refreshModal(); renderHeroBar(); afterChange();
  }
  function unequipGear(type) {
    const id = ui.heroSel, eq = S.gear.eq[id]; if (!eq || eq[type] == null) return;
    S.gear.inv[gk(type, eq[type])] = gCount(type, eq[type]) + 1; delete eq[type];
    refreshModal(); renderHeroBar(); afterChange();
  }

  /* ======================= LIFESTYLE WAGONS & MORALE ======================= */
  const feastCost = w => ({ food: 300 + 200 * w.level });
  const cdSpan = until => '<span class="cd" data-until="' + until + '"></span>';
  const LIFE_ACT = {
    restaurant: w => {
      const on = buff('feast'), c = feastCost(w);
      return '<h5>🍽️ Host Grand Feast</h5><p>Production +20% for 60 seconds. The restaurant itself gives <b>+' + Math.round((restK() - 1) * 100) + '%</b> production all the time.</p>' +
        (on ? '<div class="btn sm ghost wide off">FEAST RUNNING · ' + cdSpan(S.buffs.feast) + '</div>' :
          '<button class="btn sm wide ' + (canAfford(c) ? '' : 'off') + '" data-action="feast">HOST FEAST · 🍖 ' + fmt(c.food) + '</button>');
    },
    gym: w => {
      const cd = S.sparCd > now();
      return '<h5>🥊 Start Sparring Match</h5><p>Every squad hero gains +' + (2 + w.level) + ' shards and +10% combat power for 2 minutes. Heroes stationed here also earn ' + w.level + ' shard/min.</p>' +
        (cd ? '<div class="btn sm ghost wide off">RING COOLDOWN · ' + cdSpan(S.sparCd) + '</div>' :
          '<button class="btn sm wide ' + (S.res.food >= 300 ? '' : 'off') + '" data-action="spar">START MATCH · 🍖 300</button>');
    },
    casino: w => '<h5>🎰 Survivor Slot Machine</h5><p>The house earns ' + w.level + ' 💎 every 2 min. Spin for Gems, Recruit Tickets and Speed-Ups — one free spin a day.</p>' +
      '<button class="btn sm wide" data-action="slots-open">' + (S.casino.freeDay !== new Date().toDateString() ? '🎁 PLAY · FREE SPIN READY' : '🎰 PLAY SLOTS') + '</button>',
    spa: () => {
      const on = buff('steam');
      return '<h5>♨️ Steam Relaxation</h5><p>Frost Resistance for 90s: −10% coal burn, no freezing HP penalty on the map, and a cold engine only costs 20% production instead of 50%.</p>' +
        (on ? '<div class="btn sm ghost wide off">RELAXED · ' + cdSpan(S.buffs.steam) + '</div>' :
          '<button class="btn sm wide ' + (S.res.coal >= 30 ? '' : 'off') + '" data-action="steam">OPEN THE STEAM · 🪨 30</button>');
    },
    cinema: () => {
      const on = S.movie && S.movie.until > now();
      return '<h5>🎬 Screen a Movie</h5><p>Pick tonight\'s film (2 minutes, 🍖 200). Passive research bonus: +' + Math.round(cinemaBonus() * 100) + '%.</p>' +
        (on ? '<div class="btn sm ghost wide off">NOW SHOWING: ' + (S.movie.type === 'action' ? 'ACTION' : 'SCI-FI') + ' · ' + cdSpan(S.movie.until) + '</div>' :
          '<div class="flex gap-2"><button class="btn sm red flex-1 ' + (S.res.food >= 200 ? '' : 'off') + '" style="padding:0 4px" data-action="movie" data-v="action">💥 Action<br>+15% attack</button>' +
          '<button class="btn sm blue flex-1 ' + (S.res.food >= 200 ? '' : 'off') + '" style="padding:0 4px" data-action="movie" data-v="scifi">🛸 Sci-Fi<br>+15% research</button></div>');
    },
  };
  const lifeFloat = (text, col) => { floatText(text, ui.mx, ui.my - 22, col, true); shake(); afterChange(); updateLive(); };
  function hostFeast() {
    const w = S.wagons.find(x => x.type === 'restaurant'); if (!w) return;
    if (buff('feast')) return toast('A feast is already running');
    const c = feastCost(w); if (!canAfford(c)) return deny(c);
    pay(c); S.morale = 100; S.buffs.feast = now() + 60000; emit('feast');
    toast('🍽️ Grand Feast! Morale 100% and +20% production for 60s', 'good');
    lifeFloat('GRAND FEAST!', '#ffd98a');
  }
  function sparMatch() {
    const lv = wLvl('gym'); if (!lv) return;
    if (S.sparCd > now()) return toast('The ring is being cleaned — ' + fmtTime(S.sparCd - now()));
    if (S.res.food < 300) return deny({ food: 300 });
    pay({ food: 300 });
    S.squad.forEach(id => { S.heroes[id].shards += 2 + lv; });
    S.buffs.spar = now() + 120000; S.sparCd = now() + 180000;
    toast('🥊 Sparring match! +' + (2 + lv) + ' shards per squad hero, +10% combat power for 2 min', 'good');
    renderHeroBar(); lifeFloat('FIGHT!', '#ff9a8a');
  }
  function steamRelax() {
    if (buff('steam')) return toast('The crew is already relaxing');
    if (S.res.coal < 30) return deny({ coal: 30 });
    pay({ coal: 30 }); S.buffs.steam = now() + 90000;
    toast('♨️ Frost Resistance for 90s', 'good'); lifeFloat('FROST RESISTANCE', '#9fe3ff');
  }
  function screenMovie(type) {
    if (S.movie && S.movie.until > now()) return toast('A movie is already playing');
    if (S.res.food < 200) return deny({ food: 200 });
    pay({ food: 200 }); S.movie = { type, until: now() + 120000 };
    toast(type === 'action' ? '💥 Action night! +15% raid attack for 2 min' : '🛸 Documentary night! +15% research speed for 2 min', 'good');
    lifeFloat(type === 'action' ? 'ACTION!' : 'SCIENCE!', '#d9a8ff');
  }
  /* ---- Survivor Slot Machine ---- */
  const SYM = ['💎', '🎟️', '⏩', '🔩', '🍖', '💀'], SYM_W = [14, 10, 12, 22, 22, 20];
  const SPIN_COST = { steel: 150, food: 150 };
  const rollSym = () => { let r = Math.random() * 100; for (let i = 0; i < SYM.length; i++) { r -= SYM_W[i]; if (r < 0) return i; } return 3; };
  const slotFree = () => S.casino.freeDay !== new Date().toDateString();
  function slotsHTML() {
    const free = slotFree(), r = ui.slotRes || [0, 1, 2];
    return '<button class="x-btn close" data-action="modal-close">✕</button><div class="text-center"><h2>🎰 SURVIVOR SLOTS</h2>' +
      '<p class="sub">Match symbols to win. One free spin every day.</p>' +
      '<div class="slot-machine">' + r.map((s, i) => '<div class="reel" id="reel' + i + '">' + SYM[s] + '</div>').join('') + '</div>' +
      '<div class="slot-msg" id="slot-msg">' + (ui.slotMsg || 'Pull the lever, Commander.') + '</div>' +
      '<button class="btn wide" style="height:52px;font-size:18px" data-action="slots-spin">' + (free ? '🎁 FREE SPIN' : 'SPIN · 🔩 150 🍖 150') + '</button>' +
      '<div class="slot-pay"><span>💎💎💎 60 gems</span><span>🎟️🎟️🎟️ 3 tickets</span><span>⏩⏩⏩ 3 speed-ups</span><span>🔩🔩🔩 900 steel</span><span>🍖🍖🍖 900 food</span><span>any pair: small prize</span></div>' +
      '<p class="sub" style="margin:10px 0 0;font-size:11px">You have 💎 ' + fmt(S.res.gems) + ' · 🎟️ ' + S.tickets + ' Recruit Tickets · ⏩ ' + S.tech.tokens + ' Speed-Ups</p></div>';
  }
  function openSlots() {
    if (!wLvl('casino')) return toast('Build the Casino & Arcade wagon first', 'bad');
    ui.slotMsg = ''; openModal('slots', slotsHTML);
  }
  function spinSlots() {
    if (ui.spinning || ui.modal !== 'slots') return;
    if (slotFree()) S.casino.freeDay = new Date().toDateString();
    else { if (!canAfford(SPIN_COST)) return deny(SPIN_COST); pay(SPIN_COST); }
    const a = rollSym(), lucky = Math.random();
    const res = lucky < 0.07 ? [a, a, a] : lucky < 0.34 ? [a, a, rollSym()] : [a, rollSym(), rollSym()];
    ui.spinning = true; ui.slotRes = res; save(); emit('spin');
    const stopped = [false, false, false];
    const iv = setInterval(() => { for (let i = 0; i < 3; i++) if (!stopped[i]) { const el = $('#reel' + i); if (el) el.textContent = SYM[Math.floor(Math.random() * SYM.length)]; } }, 70);
    [0, 1, 2].forEach(i => setTimeout(() => {
      stopped[i] = true; const el = $('#reel' + i); if (el) { el.textContent = SYM[res[i]]; retrigger(el, 'stop', 300); }
      if (i === 2) { clearInterval(iv); setTimeout(() => slotPayout(res), 250); }
    }, 700 + i * 450));
  }
  function slotPayout(res) {
    ui.spinning = false;
    const cnt = {}; res.forEach(s => { cnt[s] = (cnt[s] || 0) + 1; });
    const top = +Object.keys(cnt).sort((x, y) => cnt[y] - cnt[x])[0], n = cnt[top], three = n === 3;
    let msg = 'No match — the kitchen sends 20 🍖 as consolation.', win = false;
    const give = (o, text) => { win = true; msg = text; if (o.tickets) S.tickets += o.tickets; if (o.tokens) S.tech.tokens += o.tokens; const r = {}; ['gems', 'steel', 'food'].forEach(k => { if (o[k]) r[k] = o[k]; }); gain(r); };
    if (n >= 2 && top !== 5) {
      if (top === 0) give({ gems: three ? 60 : 10 }, (three ? 'JACKPOT! ' : '') + '+' + (three ? 60 : 10) + ' 💎 Gems');
      else if (top === 1) give({ tickets: three ? 3 : 1 }, (three ? 'JACKPOT! ' : '') + '+' + (three ? 3 : 1) + ' 🎟️ Recruit Ticket' + (three ? 's' : ''));
      else if (top === 2) give({ tokens: three ? 3 : 1 }, (three ? 'JACKPOT! ' : '') + '+' + (three ? 3 : 1) + ' ⏩ Speed-Up' + (three ? 's' : ''));
      else if (top === 3) give({ steel: three ? 900 : 200 }, '+' + (three ? 900 : 200) + ' 🔩 Steel');
      else give({ food: three ? 900 : 200 }, '+' + (three ? 900 : 200) + ' 🍖 Food');
    } else if (three) msg = '💀💀💀 Frostbite! The house keeps everything.';
    else gain({ food: 20 });
    ui.slotMsg = msg;
    if (win) { const m = $('#modal-card').getBoundingClientRect(); Eng.burst(m.left + m.width / 2, m.top + 150); if (three) { Eng.burst(m.left + m.width / 2, m.top + 150); shake(true); } else shake(); }
    if (ui.modal === 'slots') refreshModal();
    afterChange();
  }

  /* ======================= TRAIN OVERVIEW ======================= */
  const perMin = v => fmt(Math.round(v * 60)) + ' / min';
  const dur = sec => (sec >= 3600 ? Math.floor(sec / 3600) + ' h ' + Math.floor(sec % 3600 / 60) + ' min' : sec >= 60 ? Math.round(sec / 60) + ' min' : Math.max(0, Math.round(sec)) + ' s');
  function ovCardsHTML() {
    const m = prodMult(), burn = coalBurn(), food = foodBase() * m, steel = steelBase() * m, cap = storageCap();
    const cprod = coalBase() * m, cnet = cprod - burn, left = cnet < 0 ? S.res.coal / -cnet : Infinity, urgent = left < 300;
    const bon = [];
    const add = (label, k) => { if (Math.abs(k - 1) > 0.001) bon.push('<span class="ov-chip ' + (k < 1 ? 'bad' : '') + '">' + label + ' ' + (k > 1 ? '+' : '−') + Math.round(Math.abs(k - 1) * 100) + '%</span>'); };
    add('😊 Morale', S.morale >= 80 ? 1.25 : 1); add('🍽️ Restaurant', restK()); add('🚂 Locomotive', D.F.engineBoost(wLvl('engine')));
    add('🔬 Lab', wLvl('lab') ? D.F.labBoost(wLvl('lab')) * (1 + 0.1 * aw('lab')) : 1);
    add('☢️ Reactor', wLvl('reactor') ? D.F.reactorBoost(wLvl('reactor')) * (1 + 0.06 * aw('reactor')) : 1);
    add('👑 VIP', 1 + 0.03 * (vipLevel() - 1)); add('⚡ Overdrive', overdrive() ? 1.5 : 1); add('🍽️ Feast', buff('feast') ? 1.2 : 1);
    add('❄️ Cold engine', ui.frozen ? (buff('steam') ? 0.8 : 0.5) : 1);
    return '<div class="ov-card coal ' + (urgent ? 'warn' : '') + '"><h4>🪨 COAL · FUEL</h4><div class="ov-big ' + (cnet < 0 ? 'neg' : '') + '"' + (cnet < 0 ? '' : ' style="color:#7dffa8"') + '>' + (cnet < 0 ? '−' : '+') + Math.abs(cnet).toFixed(2) + '/s</div>' +
      '<div class="ov-sub">+' + cprod.toFixed(2) + ' dredger − ' + burn.toFixed(2) + ' boiler · ' + (cnet < 0 ? '−' : '+') + perMin(Math.abs(cnet)) + '</div>' +
      '<div class="ov-note ' + (urgent ? 'neg' : '') + '">' + (cnet >= 0 ? '✅ Fuel is self-sufficient' : S.res.coal <= 0 ? '🧊 Boiler is out!' : '🔥 Boiler burns out in ' + dur(left)) + '</div></div>' +
      '<div class="ov-card food"><h4>🍖 FOOD</h4><div class="ov-big">+' + food.toFixed(1) + '/s</div><div class="ov-sub">' + perMin(food) + '</div>' +
      '<div class="ov-note">' + (S.res.food >= cap ? '📦 Storage full (' + fmt(cap) + ')' : 'Storage ' + fmt(S.res.food) + ' / ' + fmt(cap)) + '</div></div>' +
      '<div class="ov-card steel"><h4>🔩 STEEL</h4><div class="ov-big">+' + steel.toFixed(1) + '/s</div><div class="ov-sub">' + perMin(steel) + '</div>' +
      '<div class="ov-note">' + (S.res.steel >= cap ? '📦 Storage full (' + fmt(cap) + ')' : 'Storage ' + fmt(S.res.steel) + ' / ' + fmt(cap)) + '</div></div>' +
      '<div class="ov-card eff"><h4>📈 TOTAL EFFICIENCY</h4><div class="ov-big">' + Math.round(m * 100) + '%</div>' +
      '<div class="ov-chips">' + (bon.join('') || '<span class="ov-chip">No active bonuses</span>') + '</div></div>';
  }
  function wagonOutput(w) {
    const m = prodMult(), l = w.level, t = w.type, share = k => (wLvl(t) ? l / wLvl(t) : 1) * k;
    switch (t) {
      case 'engine': return ['−' + coalBurn().toFixed(2) + ' Coal/s', 'neg'];
      case 'dredger': return ['+' + (coalBase() * m).toFixed(2) + ' Coal/s', 'food'];
      case 'greenhouse': return ['+' + ((foodBase() - ranchBase()) * m).toFixed(1) + ' Food/s', 'food'];
      case 'ranch': return ['+' + (ranchBase() * m).toFixed(1) + ' Food/s', 'food'];
      case 'brig': return [S.prisoners + '/' + brigCells() + ' prisoners', 'food'];
      case 'workshop': return ['+' + (steelBase() * m).toFixed(1) + ' Steel/s', 'steel'];
      case 'lab': return ['+' + Math.round((D.F.labBoost(l) - 1) * 100) + '% production', ''];
      case 'reactor': return ['+' + Math.round((D.F.reactorBoost(l) - 1) * 100) + '% production', ''];
      case 'turret': case 'artillery': return ['⚔️ ' + fmt(D.WAGONS[t].power * l * (1 + 0.2 * aw(t))) + ' power', ''];
      case 'barracks': return ['+' + (D.F.barracksCrew(l) + Math.round(3 * aw(t))) + ' crew', ''];
      case 'medbay': return ['+' + (D.F.medbayCrew(l) + Math.round(3 * aw(t))) + ' crew', ''];
      case 'vault': return ['+' + (window.FLBoom ? window.FLBoom.vaultH() : 0).toFixed(1).replace('.0', '') + ' h offline', ''];
      case 'restaurant': return ['+' + Math.round((restK() - 1) * 100) + '% production', ''];
      case 'gym': return [l + ' shard/min per hero', ''];
      case 'casino': return ['+' + (l * 2 * (1 + 0.2 * aw(t))).toFixed(1) + ' Gems/min', ''];
      case 'spa': return ['−' + Math.min(30, 5 * l) + '% coal burn', ''];
      case 'cinema': return ['+' + Math.round(cinemaBonus() * 100) + '% research', ''];
      default: return ['—', ''];
    }
  }
  function ovTableHTML() {
    return S.wagons.map((w, i) => {
      const def = D.WAGONS[w.type], broken = S.event && S.event.type === w.type, max = w.level >= D.MAX_WAGON, cost = max ? null : upCost(w.type, w.level), out = wagonOutput(w);
      let slots = '<span class="ov-none">—</span>';
      if (STATION[w.type]) {
        slots = [0, 1].map(k => {
          const id = (S.assign[w.type] || [])[k];
          return id && HERO[id] ? '<button class="ov-hero rar-' + HERO[id].rarity + '" data-action="ov-assign" data-type="' + w.type + '" data-i="' + k + '" title="' + HERO[id].name + ' — click to change"><canvas width="64" height="64" data-portrait="' + id + '"></canvas></button>'
            : '<button class="ov-add" data-action="ov-assign" data-type="' + w.type + '" data-i="' + k + '">+ Assign</button>';
        }).join('');
      }
      return '<div class="ov-row' + (broken ? ' broken' : '') + '"><div class="ov-name"><span class="ov-idx">#' + (i + 1) + '</span><span class="ov-ico">' + def.icon + '</span>' +
        '<div class="min-w-0"><b>' + def.name + '</b><small class="' + (broken ? 'neg' : 'ok') + '">' + (broken ? '❗ ' + S.event.name : '✔ OK') + '</small></div></div>' +
        '<div class="ov-lv">Lv ' + w.level + '</div>' +
        '<div class="ov-up">' + (max ? '<span class="ov-none">MAX</span>' :
          '<button class="btn sm green ' + (canAfford(cost) ? '' : 'off') + '" data-action="ov-upgrade" data-i="' + i + '" title="Upgrade to Lv ' + (w.level + 1) + '">⬆ UPGRADE</button><small>' +
          Object.keys(cost).map(k => '<span class="' + (S.res[k] >= cost[k] ? '' : 'neg') + '">' + D.RES[k].icon + fmt(cost[k]) + '</span>').join(' ') + '</small>') + '</div>' +
        '<div class="ov-slots">' + slots + '</div>' +
        '<div class="ov-out ' + out[1] + '">' + out[0] + '</div>' +
        '<button class="btn sm blue" data-action="ov-zoom" data-i="' + i + '">🔍 ZOOM IN</button></div>';
    }).join('');
  }
  function ovActionsHTML() {
    const free = Object.keys(S.heroes).filter(id => !Object.keys(S.assign).some(t => (S.assign[t] || []).includes(id))).length;
    const open = S.wagons.reduce((a, w) => a + (STATION[w.type] ? 2 - nAssigned(w.type) : 0), 0), od = overdrive();
    return '<button class="btn green" data-action="upgrade-all">⏫ UPGRADE ALL WAGONS</button>' +
      '<button class="btn ' + (S.event ? 'red' : 'ghost off') + '" data-action="ov-fix">🔧 FIX ALL' + (S.event ? ' · 1 fault' : ' · all clear') + '</button>' +
      '<button class="btn ' + (od ? 'ghost off' : '') + '" data-action="ov-stoke">⚡ STOKE BOILER · 🪨 5<span class="ov-heat"><i style="width:' + (od ? 100 : Math.round(S.heat)) + '%"></i></span></button>' +
      '<button class="btn ' + (free && open ? 'green' : 'ghost off') + '" data-action="ov-auto">🤖 AUTO-ASSIGN HEROES · ' + free + ' free</button>';
  }
  function overviewHTML() {
    ui.ovSig = {};
    return '<button class="x-btn close" data-action="modal-close">✕</button><h2>📋 TRAIN OVERVIEW</h2>' +
      '<p class="sub">' + S.wagons.length + ' wagons · crew ' + crew() + '/' + crewCap() + ' · morale ' + Math.round(S.morale) + '% · combat power ⚔️ ' + fmt(totalPower()) + '</p>' +
      '<div class="ov-cards" id="ov-cards"></div><div class="ov-actions" id="ov-actions"></div>' +
      '<div class="ov-head"><span>WAGON</span><span>LEVEL</span><span>UPGRADE</span><span>HEROES</span><span>OUTPUT</span><span></span></div>' +
      '<div class="ov-table" id="ov-table"></div>';
  }
  function overviewLive() {
    [['ov-cards', ovCardsHTML], ['ov-actions', ovActionsHTML], ['ov-table', ovTableHTML]].forEach(([id, fn]) => {
      const el = document.getElementById(id), html = fn();
      if (el && ui.ovSig[id] !== html) { ui.ovSig[id] = html; el.innerHTML = html; if (id === 'ov-table') paint(el); }
    });
  }
  function openOverview() { openModal('overview', overviewHTML, true); $('#modal-card').classList.add('xwide'); overviewLive(); }
  function ovUpgrade(i) {
    const keep = ui.sel; ui.sel = i; upgradeWagon(); ui.sel = keep;
    renderDrawer(); overviewLive();
  }
  function ovZoom(i) {
    closeModal();
    if (ui.map) closeMap();
    Eng.scrollToCar(i); openDrawer(i);
  }
  function ovFix() {
    if (!S.event) return toast('Every wagon is running smoothly 👍');
    const k = 1 + 0.2 * (S.stage - 1), rw = { coal: Math.round(60 * k), food: Math.round(80 * k), steel: Math.round(60 * k), gems: 5 };
    Eng.burst(ui.mx, ui.my); shake();
    floatText('FIXED!', ui.mx, ui.my - 30, '#8dffa8', true); gain(rw, ui.mx, ui.my - 56);
    toast('🔧 ' + S.event.name + ' repaired — bonus supplies recovered', 'good');
    S.event = null; S.nextEventAt = now() + rand(45000, 60000); emit('fix');
    afterChange(); overviewLive();
  }
  /* put every unassigned hero into the free slot where they give the most (specialty first) */
  function autoAssign() {
    const taken = {}; Object.keys(S.assign).forEach(t => (S.assign[t] || []).forEach(id => { if (id) taken[id] = 1; }));
    const freeH = Object.keys(S.heroes).filter(id => !taken[id]).sort((a, b) => heroPower(b) - heroPower(a));
    const prio = ['dredger', 'workshop', 'greenhouse', 'ranch', 'brig', 'engine', 'reactor', 'lab', 'turret', 'artillery', 'spa', 'cinema', 'casino', 'restaurant', 'barracks', 'medbay', 'gym'];
    const hasSlot = t => wLvl(t) && STATION[t] && nAssigned(t) < 2;
    const put = (id, t) => { if (!S.assign[t]) S.assign[t] = [null, null]; S.assign[t][S.assign[t][0] ? 1 : 0] = id; };
    let n = 0; const rest = [];
    freeH.forEach(id => { if (hasSlot(HERO[id].spec)) { put(id, HERO[id].spec); n++; } else rest.push(id); });
    rest.forEach(id => { const t = prio.find(hasSlot); if (t) { put(id, t); n++; } });
    if (!n) return toast(freeH.length ? 'No free hero slots — build more wagons' : 'All heroes are already working');
    toast('🤖 ' + n + ' hero' + (n > 1 ? 'es' : '') + ' assigned to their best wagons', 'good');
    floatText('CREW ASSIGNED', ui.mx, ui.my - 24, '#8dffa8', true); shake();
    renderHeroBar(); afterChange(); overviewLive();
  }

  /* ======================= MODALS ======================= */
  function openModal(kind, renderFn, wide) {
    ui.modal = kind; ui.render = renderFn; ui.locked = false;
    const card = $('#modal-card');
    card.className = 'modal-card' + (wide ? ' wide' : '');
    card.innerHTML = renderFn(); paint(card);
    $('#modal').classList.add('open');
  }
  /* windows that refresh themselves (Soldiers, Regions…) used to be rebuilt whole every second, which made them flicker.
     Now only what really changed is touched: same elements stay in place, so pictures, scrolling and typed text stay put */
  function morph(live, next) {
    const a = Array.from(live.childNodes), b = Array.from(next.childNodes);
    if (a.length !== b.length) { live.innerHTML = next.innerHTML; return; }
    for (let i = 0; i < b.length; i++) {
      const x = a[i], y = b[i];
      if (x.nodeType !== y.nodeType || x.nodeName !== y.nodeName) { live.replaceChild(y, x); continue; }
      if (x.nodeType === 3 || x.nodeType === 8) { if (x.nodeValue !== y.nodeValue) x.nodeValue = y.nodeValue; continue; }
      if (x.nodeType !== 1 || x.isEqualNode(y)) continue;
      for (const at of Array.from(x.attributes)) if (!y.hasAttribute(at.name)) x.removeAttribute(at.name);
      for (const at of Array.from(y.attributes)) if (x.getAttribute(at.name) !== at.value) {
        x.setAttribute(at.name, at.value);
        if (at.name === 'value' && 'value' in x && x !== document.activeElement) x.value = at.value;
      }
      morph(x, y);
    }
  }
  function refreshModal() {
    if (!ui.modal || !ui.render) return;
    const card = $('#modal-card'), sc = card.scrollTop, tmp = document.createElement('div');
    tmp.innerHTML = ui.render();
    const E = window.Emo; if (E && E.walk) E.walk(tmp);   // the live window is already translated and has icon images
    if (window.FLPrune) window.FLPrune(tmp);             // the portal build removes buttons it does not offer, so compare without them too
    if (tmp.innerHTML === card.innerHTML) return;        // nothing changed: leave the window alone
    morph(card, tmp); paint(card); card.scrollTop = sc;
  }
  function closeModal() {
    if (ui.locked) return;
    if (ui.battle) { cancelAnimationFrame(ui.battle.raf); ui.battle = null; }
    const backToOv = ui.modal === 'assign' && ui.returnOv;
    ui.returnOv = false;
    ui.modal = null; ui.render = null; ui.pulling = false; ui.pullHTML = '';
    $('#modal').classList.remove('open');
    if (backToOv) openOverview();
  }
  const introHTML = () => '<div class="intro-hero"><img src="assets/landing/hero.jpg" alt=""><div class="intro-logo">EMBERAIL<span>KEEP THE FIRE ALIVE</span></div></div>' +
    '<p class="intro-lead">The world froze. Your armored train is the last warm place left — keep it moving.</p>' +
    '<div class="intro-grid">' +
    [['ico_coal.png', 'Coal', 'Keeps the train warm. Never let it run out.'],
     ['', 'Wagons', 'Tap a wagon to upgrade it.', '<img src="assets/loco.webp" alt="">'],
     ['ico_crate.png', 'Heroes', 'Level them up, recruit more from crates.'],
     ['ico_swords.png', 'Raids', 'Bring back coal, steel and gems.']]
      .map(c => '<div class="intro-card"><div class="ic-ico">' + (c[3] || '<img src="assets/' + c[0] + '" alt="">') + '</div><b>' + c[1] + '</b><small>' + c[2] + '</small></div>').join('') +
    '</div><button class="btn wide green intro-go" data-action="modal-close">▶ PLAY NOW<small>free · nothing to download · no sign-up needed</small></button>' +
    '<div class="intro-more"><button class="btn intro-login" data-action="acct-login">🔑 I have an account</button><button class="btn intro-login" data-action="code-open">🎁 I have a code</button></div>';   /* play first: the account is offered after 5 minutes of play (account.js) */
  const resetHTML = () => '<h2>Reset progress?</h2><p class="sub">This wipes your train, heroes and resources and starts a fresh run. This cannot be undone.</p>' +
    '<div class="flex gap-3 justify-end"><button class="btn ghost" data-action="modal-close">CANCEL</button><button class="btn red" data-action="reset-confirm">RESET EVERYTHING</button></div>';

  /* ======================= CHAT ======================= */
  function addChat(name, text, kind) {
    const log = $('#chat-log');
    const row = document.createElement('div'); row.className = kind || '';
    const n = document.createElement('span'); n.className = 'n'; n.textContent = (kind === 'alert' ? '⚠ ' : '') + name + ':';
    row.appendChild(n); row.appendChild(document.createTextNode(text));
    log.appendChild(row);
    while (log.children.length > 50) log.firstChild.remove();
    log.scrollTop = log.scrollHeight;
  }
  function chatLoop() {
    setTimeout(() => {
      if (Math.random() < 0.14) addChat('Clan', pick(D.CHAT.alerts), 'alert');
      else addChat(pick(D.CHAT.names), pick(D.CHAT.lines));
      if (Math.random() < 0.3) setText('chat-online', String(Math.round(rand(14, 23))));
      chatLoop();
    }, rand(3200, 8000));
  }
  function sendChat(text) {
    text = text.trim();
    if (!text) return;
    addChat(S.meta ? (S.meta.title ? '[' + S.meta.title + '] ' : '') + S.meta.name : 'You', text, 'me'); questEvent('chat');
    setTimeout(() => addChat(pick(D.CHAT.names), pick(D.CHAT.replies)), rand(1100, 2400));
  }

  /* ======================= INPUT ======================= */
  const ACTIONS = {
    shop: el => { ui.shopRes = el.dataset.res; openModal('shop', shopHTML); },
    buy: el => buy(el.dataset.offer),
    'free-gems': freeGems,
    'quest-claim': claimQuest,
    chest: claimChest,
    hero: el => { ui.heroSel = el.dataset.id; openModal('heroes', heroModalHTML, true); },
    'hero-select': el => { ui.heroSel = el.dataset.id; refreshModal(); },
    'hero-level': heroLevelUp,
    'd-more': () => { ui.drawerMore = !ui.drawerMore; renderDrawer(true); },
    'hero-ascend': heroAscend,
    'hero-deploy': el => heroDeploy(+el.dataset.slot),
    'recruit-open': () => { ui.pullHTML = ''; ui.pulling = false; openModal('recruit', recruitHTML); },
    pull: el => pull(+el.dataset.n, !!el.dataset.ticket),
    'raid-open': openRaid,
    'raid-start': () => startBattle(),
    ult: el => { const B = ui.battle; if (B) castUlt(B, B.heroes[+el.dataset.i]); },
    'auto-ult': () => {
      S.autoUlt = !S.autoUlt; save();
      const b = $('#tb-auto'); if (b) { b.classList.toggle('on', S.autoUlt); b.querySelector('b').textContent = S.autoUlt ? 'ON' : 'OFF'; }
    },
    'drawer-close': closeDrawer,
    upgrade: upgradeWagon,
    'buy-mode': () => { S.buyMode = ((S.buyMode || 0) + 1) % BUY.length; ui.drawerSig = ''; renderDrawer(true); save(); },
    build: el => buildWagon(el.dataset.type),
    'modal-close': closeModal,
    'map-open': openMap,
    'tech-open': openTech,
    'tech-tab': el => { ui.techTab = el.dataset.v; refreshModal(); techLive(); },
    'tech-start': el => startTech(el.dataset.id),
    'tech-help': techHelp,
    'tech-token': techToken,
    'tech-gems': techGems,
    'forge-open': () => openModal('forge', forgeHTML, true),
    'overview-open': openOverview,
    'ov-upgrade': el => ovUpgrade(+el.dataset.i),
    'upgrade-all': upgradeAll,
    'ov-zoom': el => ovZoom(+el.dataset.i),
    'ov-assign': el => { ui.assignAt = { type: el.dataset.type, i: +el.dataset.i }; ui.returnOv = true; openModal('assign', assignHTML); ui.returnOv = true; },
    'ov-fix': ovFix,
    'ov-stoke': () => { stoke(); overviewLive(); },
    'ov-auto': autoAssign,
    feast: hostFeast,
    spar: sparMatch,
    steam: steamRelax,
    movie: el => screenMovie(el.dataset.v),
    'slots-open': openSlots,
    'slots-spin': spinSlots,
    forge: el => forgeGear(el.dataset.type),
    fuse: el => fuseGear(el.dataset.type, +el.dataset.tier),
    'gear-best': equipBest,
    'gear-off': el => unequipGear(el.dataset.type),
    'map-close': closeMap,
    'map-deselect': () => { ui.mapSel = null; renderMapCard(true); },
    'map-region': el => { ui.mapSel = 'r:' + el.dataset.id; renderMapCard(true); },
    'map-node': el => { ui.mapSel = el.dataset.id; renderMapCard(true); },
    'map-deploy': deployTrain,
    'map-zin': () => WM.zoomAt(1.35),
    'map-zout': () => WM.zoomAt(1 / 1.35),
    'map-center': () => centerOnTrain(Math.max(WM.cam.z, 0.72)),
    'zoom-out': closeDrawer,
    'scroll-l': () => Eng.scrollBy(-window.innerWidth * 0.55),
    'scroll-r': () => Eng.scrollBy(window.innerWidth * 0.55),
    stoke,
    crop: el => { const c = CROPS[el.dataset.v]; if (!c || wLvl('greenhouse') < c.lv) return toast('Upgrade the Greenhouse to Lv ' + (c ? c.lv : '?') + ' to grow that', 'bad'); S.crop = el.dataset.v; S.berryAcc = 0; renderDrawer(true); afterChange(); },
    herd: el => { const c = HERDS[el.dataset.v]; if (!c || wLvl('ranch') < c.lv) return toast('Upgrade the Livestock Car to Lv ' + (c ? c.lv : '?') + ' for that herd', 'bad'); S.herd = el.dataset.v; S.pigAcc = 0; renderDrawer(true); afterChange(); },
    'mutiny-open': () => openModal('mutiny', mutinyHTML), 'mutiny-end': endMutiny, ransom: ransomPrisoners, 'wagon-move': moveWagon,
    craft: craftGear,
    train: trainCrew,
    ammo: el => { S.ammo = el.dataset.v; toast('🎯 ' + AMMO[S.ammo][0] + ' loaded — ' + AMMO[S.ammo][1], 'good'); afterChange(); },
    'assign-pick': el => assignHero(el.dataset.id),
    'assign-clear': () => assignHero(null),
    reset: () => openModal('reset', resetHTML),
    'reset-confirm': () => { ui.noSave = true; try { localStorage.removeItem(SAVE_KEY); } catch (e) { /* ignore */ } location.reload(); },
  };
  function bindInput() {
    document.addEventListener('click', e => {
      ui.mx = e.clientX; ui.my = e.clientY;
      const el = e.target.closest('[data-action]');
      if (el) { e.preventDefault(); ACTIONS[el.dataset.action] && ACTIONS[el.dataset.action](el); return; }
      if (e.target.id === 'modal') closeModal();
    });
    const cv = $('#scene');
    cv.addEventListener('mousemove', e => {
      const p = Eng.pick(e.clientX, e.clientY);
      ui.hover = p && p.kind === 'car' ? p.key : null;
      cv.style.cursor = p && !(p.kind === 'car' && p.key === ui.zoom) ? 'pointer' : 'default';
    });
    cv.addEventListener('mouseleave', () => { ui.hover = null; });
    let drag = null;
    const dragStart = x => { if (ui.zoom === null) drag = { x, moved: 0 }; };
    const dragMove = x => {
      if (!drag) return;
      const dx = x - drag.x; drag.x = x; drag.moved += Math.abs(dx);
      if (drag.moved > 6) { Eng.scrollBy(-dx, true); cv.style.cursor = 'grabbing'; }
    };
    const dragEnd = () => { if (!drag) return; ui.dragged = drag.moved > 6; drag = null; setTimeout(() => { ui.dragged = false; }, 0); };
    cv.addEventListener('mousedown', e => dragStart(e.clientX));
    window.addEventListener('mousemove', e => { if (drag && !e.buttons) return dragEnd(); dragMove(e.clientX); });
    window.addEventListener('mouseup', dragEnd);
    /* a finger tap is handled on touchend: iPhone Safari does not always turn a tap on the canvas into a click */
    let tap = null;
    cv.addEventListener('touchstart', e => { const t = e.touches[0]; tap = e.touches.length === 1 ? { x: t.clientX, y: t.clientY, at: Date.now() } : null; dragStart(t.clientX); }, { passive: true });
    cv.addEventListener('touchmove', e => { const t = e.touches[0]; if (tap && Math.hypot(t.clientX - tap.x, t.clientY - tap.y) > 10) tap = null; dragMove(t.clientX); }, { passive: true });
    cv.addEventListener('touchend', e => {
      const moved = drag && drag.moved > 6; dragEnd();
      const t = e.changedTouches[0];
      if (tap && !moved && t && Date.now() - tap.at < 600) { e.preventDefault(); ui.mx = t.clientX; ui.my = t.clientY; sceneTap(t.clientX, t.clientY); }
      tap = null;
    });
    cv.addEventListener('wheel', e => { if (ui.zoom === null) Eng.scrollBy(Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY); }, { passive: true });
    function sceneTap(x, y) {
      const p = Eng.pick(x, y);
      if (!p) { if (ui.zoom === null) closeDrawer(); return; }
      if (p.kind === 'slot') { ui.assignAt = { type: S.wagons[p.key].type, i: p.i }; return openModal('assign', assignHTML); }
      if (p.kind === 'station') return stationClick(p.key);
      if (p.key !== ui.zoom) openDrawer(p.key);
    }
    cv.addEventListener('click', e => { if (!ui.dragged) sceneTap(e.clientX, e.clientY); });
    const mc = $('#map-cv'), rel = e => { const r = mc.getBoundingClientRect(); return WM.pick(e.clientX - r.left, e.clientY - r.top); };
    const mxy = e => { const r = mc.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
    let mdrag = null;
    const mStart = (x, y, e) => { const p = mxy(e); if (WM.inView(p[0], p[1])) mdrag = { x, y, moved: 0, mini: WM.inMini(p[0], p[1]) }; };
    const mMove = (x, y, e) => {
      if (!mdrag) return;
      if (mdrag.mini) { const p = WM.pick.apply(null, mxy(e)); if (p && p.kind === 'mini') { WM.centerOn(p.x, p.y); WM.cam.follow = false; } mdrag.moved = 99; return; }
      const dx = x - mdrag.x, dy = y - mdrag.y; mdrag.x = x; mdrag.y = y; mdrag.moved += Math.abs(dx) + Math.abs(dy);
      if (mdrag.moved > 6) { WM.pan(dx, dy); mc.style.cursor = 'grabbing'; }
    };
    const mEnd = () => { if (!mdrag) return; ui.mapDragged = mdrag.moved > 6; mdrag = null; setTimeout(() => { ui.mapDragged = false; }, 0); };
    mc.addEventListener('mousedown', e => mStart(e.clientX, e.clientY, e));
    window.addEventListener('mousemove', e => { if (mdrag && !e.buttons) return mEnd(); if (ui.map) mMove(e.clientX, e.clientY, e); });
    window.addEventListener('mouseup', mEnd);
    // one finger pans, two fingers pinch-zoom around their midpoint
    let pinch = 0;
    const pd = e => Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY);
    mc.addEventListener('touchstart', e => { if (e.touches.length === 2) { pinch = pd(e); mdrag = null; ui.mapDragged = true; return; } mStart(e.touches[0].clientX, e.touches[0].clientY, e.touches[0]); }, { passive: true });
    mc.addEventListener('touchmove', e => {
      if (e.touches.length === 2 && pinch) {
        const d = pd(e), r = mc.getBoundingClientRect();
        WM.zoomAt(d / pinch, (e.touches[0].clientX + e.touches[1].clientX) / 2 - r.left, (e.touches[0].clientY + e.touches[1].clientY) / 2 - r.top); pinch = d; WM.cam.follow = false; return;
      }
      mMove(e.touches[0].clientX, e.touches[0].clientY, e.touches[0]);
    }, { passive: true });
    mc.addEventListener('touchend', e => { if (!e.touches.length && pinch) { pinch = 0; setTimeout(() => { ui.mapDragged = false; }, 0); } });
    mc.addEventListener('touchend', mEnd);
    mc.addEventListener('wheel', e => { e.preventDefault(); const p = mxy(e); WM.zoomAt(e.deltaY < 0 ? 1.15 : 1 / 1.15, p[0], p[1]); }, { passive: false });
    mc.addEventListener('mousemove', e => { if (!mdrag) { const p = rel(e); mc.style.cursor = p ? 'pointer' : 'grab'; } });
    mc.addEventListener('click', e => {
      if (ui.mapDragged) return;
      const p = rel(e);
      if (p && p.kind === 'mini') { WM.centerOn(p.x, p.y); WM.cam.follow = false; return; }
      ui.mapSel = p ? (p.kind === 'node' ? p.id : 'r:' + p.id) : null; renderMapCard(true);
    });
    $('#chat-form').addEventListener('submit', e => { e.preventDefault(); const i = $('#chat-input'); sendChat(i.value); i.value = ''; });
    document.addEventListener('keydown', e => { if (e.key === 'Escape') { if (ui.modal) closeModal(); else if (ui.map) closeMap(); else closeDrawer(); } });
    window.addEventListener('beforeunload', save);
    document.addEventListener('visibilitychange', () => { if (document.hidden) save(); });
  }

  /* ======================= LOOP ======================= */
  function view() {
    return {
      wagons: S.wagons.map(w => ({ type: w.type, level: w.level, jug: w.jug, canUpgrade: w.level < D.MAX_WAGON && canAfford(upCost(w.type, w.level)) })),
      skin: S.meta ? S.meta.skin : null, locoTier: S.meta && S.meta.world ? S.meta.world.loco : 0, locoSkin: window.FLLegend ? window.FLLegend.sprite() : null, bgTint: window.FLRegion ? window.FLRegion.tint() : null, bgKey: window.FLRegion ? window.FLRegion.bg() : null, bank: window.FLRegion ? window.FLRegion.bank() : null, showSlot: true, frozen: ui.frozen, hover: ui.hover, sel: ui.sel,
      zoom: ui.zoom, boost: overdrive(),
      alertKey: S.event ? S.wagons.findIndex(w => w.type === S.event.type) : null,
      interior: S.wagons.map(w => (!STATION[w.type] ? null : {
        slots: [0, 1].map(i => { const id = (S.assign[w.type] || [])[i]; return id && HERO[id] ? { look: HERO[id].look, badge: slotText(w.type, heroW(id, w.type)) } : null; }),
        badge: SLOT_BONUS[w.type], icon: STATION[w.type][0], alert: !!(S.event && S.event.type === w.type),
      })),
    };
  }
  let lastTs = 0, lastWall = 0;
  function frame(ts) {
    const wall = now(), gap = (wall - lastWall) / 1000;
    let dt = (ts - lastTs) / 1000;
    lastTs = ts; lastWall = wall;
    if (gap > 2) { const r = applyElapsed(gap); if (gap > 60 && window.FLBoom) window.FLBoom.welcome(r); dt = 0; } else { dt = clamp(dt, 0, 0.1); tick(dt); window.FL.hooks.tick.forEach(f => f(dt)); }
    S.last = wall;
    if (!ui.map) Eng.render(dt, view());
    ui.hudAcc += dt;
    if (ui.hudAcc >= 0.25) { ui.hudAcc = 0; refreshHUD(); }
    requestAnimationFrame(frame);
  }

  function boot() {
    S = load();
    window.FL.hooks.boot.forEach(f => f());
    Eng.init($('#scene'), () => {
      paint(document); Eng.drawPortrait($('#cmd-avatar'), D.COMMANDER); Eng.drawChest($('#chest-cv'));
    });
    Eng.drawPortrait($('#cmd-avatar'), D.COMMANDER);
    Eng.drawChest($('#chest-cv'));
    bindInput();
    const away = (now() - S.last) / 1000;
    if (S.seenIntro && away > 30) {
      const r = applyElapsed(away);
      if (!(window.FLBoom && window.FLBoom.welcome(r))) setTimeout(() => toast('Welcome back, Commander! While you were away: +' + fmt(r.food) + ' 🍖  +' + fmt(r.steel) + ' 🔩', 'good'), 600);
    }
    ui.frozen = S.res.coal <= 0;
    $('#frost').classList.toggle('on', ui.frozen); $('#cold-banner').classList.toggle('on', ui.frozen);
    renderHeroBar(); refreshHUD();
    addChat('SYSTEM', 'Welcome aboard, Commander. The rails are yours.', 'sys');
    addChat(pick(D.CHAT.names), pick(D.CHAT.lines));
    addChat('Clan', D.CHAT.alerts[0], 'alert');
    setInterval(save, 5000);
    if (!S.seenIntro) { S.seenIntro = true; openModal('intro', introHTML); }
    lastTs = performance.now(); lastWall = now();
    requestAnimationFrame(frame);
  }
  /* internal API for the meta layer (meta-core.js / meta-live.js) */
  window.FL = {
    D, Eng, WM, HERO, ui, ACTIONS, $, $$, now, rand, pick, clamp, fmt, fmtTime, toast, floatText, shake, retrigger, paint,
    gain, pay, canAfford, deny, costHTML, rewardHTML, openModal, refreshModal, closeModal, afterChange, save, addChat, renderHeroBar,
    escHTML: s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])),
    wLvl, heroCost, currentQuest, upCost, totalPower, battlePower, autoClear, squadPower, heroPower, vipLevel, storageCap, rollOne, startBattle, emit, crewN: () => crew(), renderMapCard,
    hooks: { boot: [], tick: [], hud: [], emit: [] },
    get S() { return S; },
    rates: () => ({ food: S.res.food < storageCap() ? foodBase() * prodMult() : 0, steel: S.res.steel < storageCap() ? steelBase() * prodMult() : 0, coal: coalBurn() }),
    /* shave time off whatever is currently running; returns what was sped up (or null) */
    speedUp(ms) {
      if (S.tech.active && S.tech.active.endsAt > now()) { S.tech.active.endsAt -= ms; return 'research'; }
      if (S.map.job && S.map.job.endsAt > now()) { S.map.job.endsAt -= ms; return 'expedition'; }
      if (S.chestAt > now()) { S.chestAt -= ms; return 'supply chest'; }
      return null;
    },
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
