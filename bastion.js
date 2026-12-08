'use strict';
/* FROSTLINE: LAST BASTION — the home front.
   - Fortress: a permanent base with three districts and eight buildings (30 levels each), sieges and repairs
   - Fusion Bay: rebuild a Lv 10+ wagon as a double-deck Juggernaut car
   - Master Workshop: forging ranks and a maker's mark stamped on every Legendary piece (it travels through the Auction)
   - Referendum: every 14 days the server votes on a law for the next two weeks (other voters are simulated) */
(function () {
  const FL = window.FL, X = window.FLMeta; if (!FL || !X) return;
  const { D, $, now, fmt, toast, pick, rand, clamp } = FL;
  const S = () => FL.S, B = () => S().meta.bas;
  const me = () => S().meta.name || 'Commander';
  const say = (t, k) => { if (window.FLLive) window.FLLive.broadcast(t, k || 'you'); };
  const rnd = i => { const s = Math.sin(i * 71.3 + 3.1) * 43758.5453; return s - Math.floor(s); };
  const W = () => window.FLWorld, PARTS = () => W().PARTS;
  const partTxt = o => Object.keys(o).map(k => '<span class="' + ((S().meta.world.parts[k] || 0) >= o[k] ? '' : 'lackt') + '">' + PARTS()[k].ico + ' ' + o[k] + '</span>').join(' ');
  const payParts = o => { const neg = {}; Object.keys(o).forEach(k => { neg[k] = -o[k]; }); W().addParts(neg); };
  const HOUR = 3600000, DAY = 86400000;

  /* ======================= FORTRESS ======================= */
  const FORT_LV = 8, BMAX = 30;
  const BLD = [
    { id: 'walls', d: 1, ico: '🛡️', n: 'Curtain Walls', fx: l => 'Attack +' + l + '% · sieges hurt less' },
    { id: 'depot', d: 1, ico: '📦', n: 'Grain Depot', fx: l => 'Food output +' + 2 * l + '%' },
    { id: 'smelter', d: 1, ico: '🔩', n: 'Smelter Row', fx: l => 'Steel output +' + 2 * l + '%' },
    { id: 'tower', d: 2, ico: '🛰️', n: 'Watchtower', fx: l => 'Gem income +' + l + '%' },
    { id: 'infirm', d: 2, ico: '🏥', n: 'Infirmary', fx: l => 'Squad HP +' + (1.5 * l).toFixed(1) + '% in every battle' },
    { id: 'boiler', d: 3, ico: '♨️', n: 'Boiler House', fx: l => 'Coal burn −' + l + '%' },
    { id: 'academy', d: 3, ico: '📖', n: 'War Academy', fx: l => 'Power of every hero +' + l + '%' },
    { id: 'monument', d: 3, ico: '🏆', n: 'Monument of the Line', fx: l => 'Food and Steel +' + l + '% · Core Crystals +' + 2 * l + '%' },
  ];
  const DIST = [null, { n: 'The Keep' }, { n: 'Market Quarter', lv: 12, steel: 40000, parts: { tools: 15, spares: 15 } }, { n: 'Upper City', lv: 18, steel: 200000, parts: { wire: 30, seal: 30 } }];
  const fort = () => B().fort, bl = id => (fort().b[id] || 0);
  const fortK = () => (fort().integ >= 50 ? 1 : 0.5);
  const bCost = (d, l) => { const base = [0, 800, 6000, 20000][d.d], v = Math.round(base * Math.pow([0, 1.32, 1.3, 1.27][d.d], l) / 100) * 100, c = { steel: v, food: Math.round(v * 0.7 / 100) * 100 }; return { res: c, parts: (l + 1) % 5 === 0 ? { tools: 5 + l, wire: Math.ceil(l / 2) } : null }; };
  const bTime = l => Math.min(8 * 3600, Math.round(40 * Math.pow(1.38, l))) * 1000;
  const repairCost = () => ({ steel: Math.round((100 - fort().integ) * 60 * (1 + BLD.reduce((a, d) => a + bl(d.id), 0) * 0.15) / 10) * 10 });
  const fb = id => { const b = S().meta && B(); return b && b.fort.open ? (b.fort.b[id] || 0) * fortK() : 0; };
  X.mults.push(k => {
    if (!S().meta || !B()) return 1;
    if (k === 'food') return (1 + 0.02 * fb('depot')) * (1 + 0.01 * fb('monument'));
    if (k === 'steel') return (1 + 0.02 * fb('smelter')) * (1 + 0.01 * fb('monument'));
    if (k === 'atk') return 1 + 0.01 * fb('walls');
    if (k === 'gems') return 1 + 0.01 * fb('tower');
    if (k === 'coal') return Math.max(0.7, 1 - 0.01 * fb('boiler'));
    if (k === 'cry') return 1 + 0.02 * fb('monument');
    return 1;
  });
  X.heroKs.push(() => 1 + 0.01 * fb('academy'));
  X.battleMods.push(() => { const n = fb('infirm'); return n ? { hp: 1 + 0.015 * n } : null; });
  function fortTick() {
    const f = fort(), t = now(); if (!f.open) return;
    for (let i = f.q.length - 1; i >= 0; i--) if (t >= f.q[i].endsAt) { const q = f.q.splice(i, 1)[0], d = BLD.find(x => x.id === q.id); f.b[q.id] = bl(q.id) + 1; toast('🏯 ' + d.n + ' finished: level ' + f.b[q.id] + ' — ' + d.fx(f.b[q.id]), 'good'); FL.emit('fortBuild'); FL.emit('sfx:unlock'); FL.afterChange(); X.refreshHub(); }
    if (t >= f.siegeAt) {
      f.siegeAt = t + rand(40, 90) * 60000;
      const dmg = Math.round(Math.max(6, 34 - bl('walls') * 1.2) + rand(0, 8)), was = f.integ; f.integ = Math.max(0, f.integ - dmg);
      toast('⚠️ Raiders besieged your Fortress: walls −' + dmg + '%' + (was >= 50 && f.integ < 50 ? ' — below 50%, all Fortress bonuses are halved until you repair!' : ''), 'bad'); FL.emit('sfx:alarm');
      if (was >= 50 && f.integ < 50) say('The walls of ' + me() + '\'s fortress are breached. Masons wanted, good pay.', 'alert');
      FL.afterChange(); X.refreshHub();
    }
  }
  function fortHTML() {
    const f = fort(), eng = FL.wLvl('engine');
    if (!f.open) return '<div class="end-hero"><div class="eh-num"><b>🏯</b><small>Fortress</small></div><div class="flex-1 min-w-0"><b>A PLACE TO COME BACK TO</b><div class="h-note">A train is a home, but a people needs a city. From Locomotive Lv ' + FORT_LV + ' you can claim the ruins of an old rail fortress and rebuild it: walls, depots, smelters — eight buildings in three districts, thirty levels each. Its bonuses are permanent and survive a New World.</div></div>' +
      '<button class="btn ' + (eng >= FORT_LV ? 'green' : 'ghost off') + '" data-action="fort-claim">' + (eng >= FORT_LV ? 'CLAIM THE RUINS · 🔩 5,000' : '🔒 LOCOMOTIVE LV ' + FORT_LV) + '</button></div>';
    const ic = f.integ >= 75 ? '#7dffa8' : f.integ >= 50 ? '#ffe169' : '#ff8a7a', rc = repairCost(), total = BLD.reduce((a, d) => a + bl(d.id), 0);
    let h = '<div class="end-hero"><div class="eh-num"><b>' + total + '</b><small>/ ' + BLD.length * BMAX + ' building levels</small></div><div class="flex-1 min-w-0"><b>FORTRESS OF ' + FL.escHTML(me()).toUpperCase() + ' · ' + DIST[f.dist].n.toUpperCase() + '</b><div class="h-note">WALL INTEGRITY ' + Math.round(f.integ) + '% · ' + (f.integ >= 50 ? 'bonuses at full strength' : '<span class="lackt">breached — every Fortress bonus is halved</span>') + ' · next siege in <span class="cd" data-until="' + f.siegeAt + '"></span></div><div class="meter"><i style="width:' + f.integ + '%;background:linear-gradient(90deg,' + ic + ',' + ic + ')"></i></div></div>' +
      (f.integ < 100 ? '<button class="btn sm ' + (FL.canAfford(rc) ? 'green' : 'ghost off') + '" data-action="fort-repair">🔧 REPAIR · 🔩 ' + fmt(rc.steel) + '</button>' : '<span class="chip">Walls intact</span>') + '</div>';
    h += '<div class="h-sec">BUILDERS · ' + f.q.length + ' / ' + f.builders + ' busy</div>' + (f.q.length ? f.q.map(q => { const d = BLD.find(x => x.id === q.id), g = Math.max(1, Math.ceil((q.endsAt - now()) / 45000)); return '<div class="live-row on"><span class="lv-ico">' + d.ico + '</span><div class="flex-1 min-w-0"><b>' + d.n + ' → level ' + (bl(d.id) + 1) + '</b><div class="h-note">Ready in <span class="cd" data-until="' + q.endsAt + '"></span></div></div><button class="btn sm" data-action="fort-rush" data-id="' + q.id + '">FINISH NOW · 💎 ' + g + '</button></div>'; }).join('') : '<div class="h-note" style="padding:4px 2px">The builders are idle.</div>') +
      (f.builders < 2 ? '<div class="live-row"><span class="lv-ico">⚒️</span><div class="flex-1 min-w-0"><b>Second builder crew</b><div class="h-note">Build two things at once, forever.</div></div><button class="btn sm ' + (S().res.gems >= 400 ? 'green' : 'ghost off') + '" data-action="fort-builder">HIRE · 💎 400</button></div>' : '');
    [1, 2, 3].forEach(dn => {
      const dd = DIST[dn];
      if (dn > f.dist) {
        if (dn === f.dist + 1) { const ok = eng >= dd.lv && S().res.steel >= dd.steel && W().hasParts(dd.parts); h += '<div class="h-sec">DISTRICT ' + dn + ' · ' + dd.n.toUpperCase() + ' — LOCKED</div><div class="live-row"><span class="lv-ico">🚧</span><div class="flex-1 min-w-0"><b>Expand the Fortress</b><div class="h-note">Opens: ' + BLD.filter(b => b.d === dn).map(b => b.ico + ' ' + b.n).join(', ') + '</div><div class="h-note">Needs Locomotive Lv ' + dd.lv + ' · 🔩 ' + fmt(dd.steel) + ' · ' + partTxt(dd.parts) + '</div></div><button class="btn sm ' + (ok ? 'green' : 'ghost off') + '" data-action="fort-expand">' + (eng < dd.lv ? '🔒 LOCO LV ' + dd.lv : 'EXPAND') + '</button></div>'; }
        return;
      }
      h += '<div class="h-sec">DISTRICT ' + dn + ' · ' + dd.n.toUpperCase() + '</div>' + BLD.filter(b => b.d === dn).map(d => {
        const l = bl(d.id), busy = f.q.some(q => q.id === d.id), max = l >= BMAX, c = bCost(d, l), ok = !busy && !max && f.q.length < f.builders && FL.canAfford(c.res) && (!c.parts || W().hasParts(c.parts));
        return '<div class="live-row"><span class="lv-ico">' + d.ico + '</span><div class="flex-1 min-w-0"><b>' + d.n + ' · ' + l + ' / ' + BMAX + '</b><div class="h-note">' + (l ? d.fx(l) : 'Not built') + (max ? '' : ' → <b>' + d.fx(l + 1) + '</b>') + '</div>' + (max ? '' : '<div class="h-note">' + FL.costHTML(c.res) + (c.parts ? ' ' + partTxt(c.parts) : '') + ' · ⏱️ ' + FL.fmtTime(bTime(l)) + '</div>') + '</div>' +
          (max ? '<span class="chip">MAXED</span>' : busy ? '<span class="chip">Building…</span>' : '<button class="btn sm ' + (ok ? 'green' : 'ghost off') + '" data-action="fort-build" data-id="' + d.id + '">' + (l ? 'UPGRADE' : 'BUILD') + '</button>') + '</div>';
      }).join('');
    });
    return h;
  }

  /* ======================= FUSION BAY (Juggernaut wagons) ======================= */
  const JUG = {
    greenhouse: ['food', 1.25, 'Food output +25%'], ranch: ['food', 1.2, 'Food output +20%'], workshop: ['steel', 1.3, 'Steel output +30%'], dredger: ['coal', 0.88, 'Coal burn −12%'], engine: ['coal', 0.9, 'Coal burn −10%'],
    turret: ['atk', 1.12, 'Attack +12%'], artillery: ['atk', 1.12, 'Attack +12%'], barracks: ['hp', 1.1, 'Squad HP +10%'], medbay: ['hp', 1.1, 'Squad HP +10%'], lab: ['prod', 1.08, 'Food and Steel +8%'], reactor: ['prod', 1.1, 'Food and Steel +10%'],
  };
  const JDEF = ['gems', 1.03, 'Gem income +3%'], JLV = 10;
  const jug = t => JUG[t] || JDEF;
  const jugs = () => S().wagons.filter(w => w.jug);
  const jugCost = () => { const n = jugs().length; return { steel: Math.round(20000 * (1 + n * 0.5)), parts: { tools: 10 + 4 * n, spares: 16 + 4 * n, seal: 8 + 4 * n } }; };
  const jugK = k => jugs().reduce((a, w) => { const j = jug(w.type); return a * (j[0] === k || (j[0] === 'prod' && (k === 'food' || k === 'steel')) ? j[1] : 1); }, 1);
  X.mults.push(k => (k === 'food' || k === 'steel' || k === 'coal' || k === 'atk' || k === 'gems' ? jugK(k) : 1));
  X.battleMods.push(() => { const v = jugK('hp'); return v !== 1 ? { hp: v } : null; });
  function fuseHTML() {
    const c = jugCost(), list = S().wagons.map((w, i) => ({ w, i })), n = jugs().length;
    return '<div class="hub-sum">🚃 <b>Fusion Bay.</b> Weld a second deck onto a wagon of Level ' + JLV + ' or higher and it becomes a <b>Juggernaut</b>: a permanent bonus on top of everything the wagon already does. It keeps its level, its heroes and its place in the train — and stays a Juggernaut in every New World. Each one costs more than the last. Juggernauts built: <b>' + n + '</b>.</div>' +
      '<div class="h-note" style="margin-bottom:6px">Next fusion: 🔩 <span class="' + (S().res.steel >= c.steel ? '' : 'lackt') + '">' + fmt(c.steel) + '</span> · ' + partTxt(c.parts) + '</div>' +
      list.map(x => { const d = D.WAGONS[x.w.type], j = jug(x.w.type), ok = !x.w.jug && x.w.level >= JLV && S().res.steel >= c.steel && W().hasParts(c.parts);
        return '<div class="live-row' + (x.w.jug ? ' on' : '') + '"><span class="lv-ico">' + d.icon + '</span><div class="flex-1 min-w-0"><b>' + d.name + ' · Lv ' + x.w.level + (x.w.jug ? ' · JUGGERNAUT' : '') + '</b><div class="h-note">Juggernaut bonus: <b>' + j[2] + '</b></div></div>' +
          (x.w.jug ? '<span class="chip gold">✔ Double deck</span>' : '<button class="btn sm ' + (ok ? 'green' : 'ghost off') + '" data-action="jug-fuse" data-i="' + x.i + '">' + (x.w.level < JLV ? '🔒 LV ' + JLV : 'FUSE') + '</button>') + '</div>'; }).join('');
  }

  /* ======================= MASTER WORKSHOP (maker's mark) ======================= */
  const RANKS = [[0, 'Apprentice'], [5, 'Journeyman'], [15, 'Smith'], [40, 'Artisan'], [90, 'Master Smith'], [180, 'Grandmaster'], [350, 'Legend of the Forge'], [700, 'Mythic Maker']];
  const rank = () => { let r = 0; RANKS.forEach((x, i) => { if (B().crafted >= x[0]) r = i; }); return r; };
  const t4count = () => { const g = S().gear, o = {}; Object.keys(D.GEAR.types).forEach(t => { o[t] = g.inv[t + ':4'] || 0; }); Object.keys(g.eq).forEach(id => { Object.keys(g.eq[id]).forEach(t => { if (g.eq[id][t] === 4) o[t]++; }); }); return o; };
  const myMarks = () => B().marks.filter(m => m.mine).length;
  const AFFIX = [['atk', 1.02, 'Attack +2%'], ['food', 1.03, 'Food output +3%'], ['steel', 1.03, 'Steel output +3%'], ['coal', 0.98, 'Coal burn −2%'], ['gems', 1.02, 'Gem income +2%'], ['cry', 1.04, 'Core Crystals +4%'], ['ins', 1.03, 'Frost Run insulation +3%']];
  const affixK = k => { const b = S().meta && B(); if (!b) return 1; return b.marks.slice(0, 12).reduce((a, m) => { const f = m.fx != null && AFFIX[m.fx]; return f && f[0] === k ? a * f[1] : a; }, 1); };
  X.mults.push(affixK);
  function addMark(type, by, mine) {
    const b = B(); b.serial++;
    const m = { type, by, mine: !!mine, at: now(), sn: 'FL-' + String(b.serial).padStart(4, '0'), fx: Math.floor(Math.random() * AFFIX.length) }; b.marks.unshift(m); if (b.marks.length > 60) b.marks.length = 60;
    return m;
  }
  X.mults.push(k => { const b = S().meta && B(); return b && k === 'atk' ? (1 + 0.01 * rank()) * (1 + 0.015 * Math.min(15, myMarks())) : 1; });
  FL.hooks.emit.push(type => {
    const b = S().meta && B(); if (!b) return;
    if (type === 'forge' || type === 'fuse') {
      const was = rank(); b.crafted++;
      if (rank() > was) { toast('⚒️ Workshop rank up: ' + RANKS[rank()][1] + ' — attack +' + rank() + '%', 'good'); say('The hammers ring louder aboard ' + me() + '\'s train: a new ' + RANKS[rank()][1] + ' of the forge.'); }
      const cur = t4count(); Object.keys(cur).forEach(t => { for (let i = (b.t4[t] || 0); i < cur[t]; i++) { const m = addMark(t, me(), true); toast('⚒️ MASTERWORK! Legendary ' + D.GEAR.types[t].name + ' ' + m.sn + ' — stamped “Forged by ' + me() + '”', 'good'); say('A masterwork leaves the forge: Legendary ' + D.GEAR.types[t].name + ', stamped “Forged by ' + me() + '”. That name will travel.', 'event'); FL.shake(true); } });
      b.t4 = cur;
    }
  });
  function shopHTML() {
    const b = B(), r = rank(), nx = RANKS[r + 1], mine = myMarks();
    let h = '<div class="end-hero"><div class="eh-num"><b>' + b.crafted + '</b><small>pieces forged or fused</small></div><div class="flex-1 min-w-0"><b>MASTER WORKSHOP · ' + RANKS[r][1].toUpperCase() + '</b><div class="h-note">Every piece you forge or fuse counts. Each rank: +1% attack. Every Legendary you make yourself is stamped with your <b>maker\'s mark</b> and a serial number — the stamp stays on it when it is sold in the Auction — and each of your masterworks adds +1.5% attack (up to 15). Every Legendary piece also carries one random <b>special bonus</b>; the newest 12 in your armoury count.</div>' +
      (nx ? '<div class="meter"><i style="width:' + Math.round(100 * (b.crafted - RANKS[r][0]) / (nx[0] - RANKS[r][0])) + '%"></i></div><div class="h-note">Next rank: ' + nx[1] + ' at ' + nx[0] + ' pieces</div>' : '<div class="h-note"><b>Highest rank reached.</b></div>') + '</div><div class="chip gold">⚔️ +' + (r + Math.min(15, mine) * 1.5).toFixed(1) + '%</div></div>' +
      '<div class="live-row"><span class="lv-ico">⚒️</span><div class="flex-1 min-w-0"><b>The Forge</b><div class="h-note">Forge Common gear from steel and scrap, fuse three of a kind into the next tier. Five tiers up is a Legendary.</div></div><button class="btn sm" data-action="forge-open">OPEN FORGE</button></div>';
    h += '<div class="h-sec">MAKER\'S MARKS IN YOUR ARMOURY · ' + b.marks.length + ' (' + mine + ' your own)</div>' + (b.marks.length ? b.marks.map(m => { const g = D.GEAR.types[m.type]; return '<div class="live-row' + (m.mine ? ' on' : '') + '"><span class="lv-ico">' + g.icon + '</span><div class="flex-1 min-w-0"><b style="color:#ffc93c">Legendary ' + g.name + '</b><div class="h-note">Serial ' + m.sn + ' · ⚒️ Forged by <b>' + FL.escHTML(m.by) + '</b> · ' + new Date(m.at).toLocaleDateString('en-GB') + '</div>' + (m.fx != null && AFFIX[m.fx] ? '<div class="h-note">Special bonus: <b>' + AFFIX[m.fx][2] + '</b></div>' : '') + '</div>' + (m.mine ? '<span class="chip gold">Your mark</span>' : '<span class="chip">Bought</span>') + '</div>'; }).join('') :
      '<div class="h-note" style="padding:4px 2px">No masterworks yet. Fuse gear all the way up to Legendary and your name goes on it.</div>');
    return h;
  }

  /* ======================= REFERENDUM ======================= */
  const PERIOD = 14 * DAY, VOTE = 2 * DAY;
  const LAWS = [
    { id: 'coal', ico: '🪨', n: 'Coal Subsidy', d: 'Coal burn −10% for every train.', m: { coal: 0.9 } },
    { id: 'harvest', ico: '🌾', n: 'Greenhouse Act', d: 'Food output +15%.', m: { food: 1.15 } },
    { id: 'steel', ico: '🔩', n: 'Foundry Quotas', d: 'Steel output +15%.', m: { steel: 1.15 } },
    { id: 'war', ico: '⚔️', n: 'War Footing', d: 'Attack +12% in every battle, but Food output −5%.', m: { atk: 1.12, food: 0.95 } },
    { id: 'gems', ico: '💎', n: 'Free Market Charter', d: 'All Gem income +10%.', m: { gems: 1.1 } },
    { id: 'core', ico: '⛏️', n: 'Deep Mining Charter', d: 'Core Crystals from every source +20%.', m: { cry: 1.2 } },
    { id: 'frost', ico: '❄️', n: 'Insulation Mandate', d: 'Frost Run insulation +20%.', m: { ins: 1.2 } },
    { id: 'fest', ico: '🎉', n: 'Festival of Lights', d: 'Food and Steel output +8%.', m: { food: 1.08, steel: 1.08 } },
  ];
  const law = id => LAWS.find(l => l.id === id);
  const ref = () => B().ref;
  const weight = () => 1 + Math.min(24, Math.floor(FL.totalPower() / 4000));
  const tally = i => { const r = ref(), frac = r.closed ? 1 : clamp((now() - r.start) / VOTE, 0.03, 1); return Math.round((900 + rnd(r.n * 5 + i) * 1800) * frac) + (r.mine === i ? weight() : 0); };
  function newRef(t) {
    const r = ref(); r.n++; r.start = t; r.mine = null; r.closed = false;
    const ids = LAWS.map(l => l.id).filter(id => id !== r.law), out = []; for (let i = 0; out.length < 3; i++) { const id = ids[Math.floor(rnd(r.n * 13 + i) * ids.length)]; if (out.indexOf(id) < 0) out.push(id); }
    r.opts = out;
    say('Citizens of the rails! Referendum number ' + r.n + ' is open. On the ballot: ' + out.map(id => law(id).n).join(', ') + '. You have 48 hours — vote in the Bastion.', 'event');
  }
  function closeRef() {
    const r = ref(), t = r.opts.map((_, i) => tally(i)), w = t.indexOf(Math.max.apply(null, t));
    r.closed = true; r.result = t; r.law = r.opts[w]; r.lawUntil = r.start + PERIOD + VOTE;
    const l = law(r.law); toast('⚖️ Referendum result: ' + l.n + ' passes — ' + l.d, 'good');
    say('The votes are counted. By ' + fmt(t[w]) + ' votes the server passes: ' + l.n + '. ' + l.d + ' It is law for the next two weeks.', 'event');
  }
  function refCheck() {
    const r = ref(), t = now();
    if (!r.start) newRef(t);
    else if (t >= r.start + PERIOD) newRef(r.start + PERIOD * Math.floor((t - r.start) / PERIOD));
    if (!r.closed && t >= r.start + VOTE) closeRef();
    if (r.law && r.lawUntil && t > r.lawUntil) r.law = null;
  }
  X.mults.push(k => { const b = S().meta && B(), l = b && b.ref.law && law(b.ref.law); return l && l.m[k] ? l.m[k] : 1; });
  function refHTML() {
    const r = ref(), l = r.law && law(r.law), t = r.opts.map((_, i) => tally(i)), sum = t.reduce((a, b) => a + b, 0) || 1;
    let h = '<div class="hub-sum">⚖️ <b>The Referendum.</b> Every 14 days the whole server votes on one law. Voting is open for 48 hours; the winner is in force until the next result. Your vote weighs more the stronger your train is (yours: <b>' + weight() + '</b>). Other voters are simulated.</div>' +
      '<div class="h-sec">LAW IN FORCE</div>' + (l ? '<div class="live-row on"><span class="lv-ico">' + l.ico + '</span><div class="flex-1 min-w-0"><b>' + l.n + '</b><div class="h-note">' + l.d + '</div></div><span class="chip">until <span class="cd" data-until="' + r.lawUntil + '"></span></span></div>' : '<div class="h-note" style="padding:4px 2px">No law in force yet — the first vote is still open.</div>');
    h += '<div class="h-sec">REFERENDUM № ' + r.n + ' · ' + (r.closed ? 'CLOSED · next vote opens in <span class="cd" data-until="' + (r.start + PERIOD) + '"></span>' : 'VOTING OPEN · closes in <span class="cd" data-until="' + (r.start + VOTE) + '"></span>') + '</div>' +
      r.opts.map((id, i) => { const o = law(id), pc = Math.round(100 * t[i] / sum), win = r.closed && r.law === id;
        return '<div class="live-row' + (win || r.mine === i ? ' on' : '') + '"><span class="lv-ico">' + o.ico + '</span><div class="flex-1 min-w-0"><b>' + o.n + (win ? ' · PASSED' : '') + '</b><div class="h-note">' + o.d + '</div><div class="meter"><i style="width:' + pc + '%"></i></div><div class="h-note">' + fmt(t[i]) + ' votes · ' + pc + '%</div></div>' +
          (r.closed ? '' : r.mine === i ? '<span class="chip gold">✔ Your vote</span>' : r.mine != null ? '' : '<button class="btn sm green" data-action="ref-vote" data-i="' + i + '">VOTE · +30 💎</button>') + '</div>'; }).join('');
    return h;
  }
  const adminExtra = () => '<div class="h-sec">⚖️ REFERENDUM</div><div class="adm-line"><button class="btn sm" data-action="ref-adm-new">CALL A NEW REFERENDUM NOW</button><button class="btn sm" data-action="ref-adm-close">CLOSE THE VOTE NOW</button><span class="h-note">№ ' + ref().n + ' · ' + (ref().closed ? 'closed' : 'open') + '</span></div>';
  window.FLAdminExtra = (window.FLAdminExtra || []).concat([adminExtra]);

  /* ======================= TAB ======================= */
  const SUBS = [['fort', '🏯 Fortress'], ['fuse', '🚃 Fusion Bay'], ['shop', '⚒️ Master Workshop'], ['ref', '⚖️ Referendum']];
  function html() {
    const sub = FL.ui.basTab || 'fort';
    return '<div class="sub-tabs">' + SUBS.map(s => '<button class="sub-tab ' + (s[0] === sub ? 'on' : '') + '" data-action="bas-tab" data-v="' + s[0] + '">' + s[1] + '</button>').join('') + '</div>' + (sub === 'fuse' ? fuseHTML() : sub === 'shop' ? shopHTML() : sub === 'ref' ? refHTML() : fortHTML());
  }
  const badge = () => { const b = S().meta && B(); if (!b) return 0; return (!b.ref.closed && b.ref.mine == null ? 1 : 0) + (b.fort.open && b.fort.integ < 50 ? 1 : 0) + (b.fort.open && !b.fort.q.length && FL.wLvl('engine') >= FORT_LV ? 0 : 0); };
  FL.hooks.boot.push(() => {
    const m = S().meta; if (!m) return;
    m.bas = Object.assign({ fort: null, marks: [], crafted: 0, serial: 0, t4: null, ref: null }, m.bas || {});
    m.bas.fort = Object.assign({ open: false, dist: 1, b: {}, q: [], builders: 1, integ: 100, siegeAt: now() + 50 * 60000 }, m.bas.fort || {});
    m.bas.ref = Object.assign({ n: 0, start: 0, opts: [], mine: null, closed: false, law: null, lawUntil: 0 }, m.bas.ref || {});
    if (!m.bas.t4) m.bas.t4 = t4count();
    refCheck();
  });
  let acc = 0;
  FL.hooks.tick.push(dt => { acc += dt; if (acc > 2) { acc = 0; if (!S().meta || !B()) return; fortTick(); refCheck(); B().t4 = t4count(); } });
  X.TABS.push({ id: 'bastion', icon: '🏯', name: 'Bastion', html, badge, hide: () => S().stage < 8 && !B().fort.open });
  const fin = () => { FL.afterChange(); X.refreshHub(); };
  Object.assign(FL.ACTIONS, {
    'bastion-open': () => X.openHub('bastion'),
    'bas-tab': el => { FL.ui.basTab = el.dataset.v; X.refreshHub(); },
    'fort-claim': () => { const f = fort(); if (f.open) return; if (FL.wLvl('engine') < FORT_LV) return toast('Locomotive Lv ' + FORT_LV + ' required', 'bad'); const c = { steel: 5000 }; if (!FL.canAfford(c)) return FL.deny(c); FL.pay(c); f.open = true; f.siegeAt = now() + 60 * 60000; toast('🏯 The ruins are yours. Raise the walls first — raiders will test them within the hour.', 'good'); say(me() + ' has claimed an old rail fortress. A new city rises on the line.', 'event'); FL.emit('sfx:unlock'); FL.shake(true); fin(); },
    'fort-build': el => { const f = fort(), d = BLD.find(x => x.id === el.dataset.id), l = bl(d.id); if (!d || d.d > f.dist || l >= BMAX || f.q.some(q => q.id === d.id)) return; if (f.q.length >= f.builders) return toast('All builders are busy', 'bad'); const c = bCost(d, l); if (!FL.canAfford(c.res)) return FL.deny(c.res); if (c.parts && !W().hasParts(c.parts)) return toast('Not enough old-world parts for this level', 'bad');
      FL.pay(c.res); if (c.parts) payParts(c.parts); f.q.push({ id: d.id, endsAt: now() + bTime(l) }); FL.emit('build'); fin(); },
    'fort-rush': el => { const f = fort(), q = f.q.find(x => x.id === el.dataset.id); if (!q) return; const c = { gems: Math.max(1, Math.ceil((q.endsAt - now()) / 45000)) }; if (!FL.canAfford(c)) return FL.deny(c); FL.pay(c); q.endsAt = now(); fortTick(); fin(); },
    'fort-builder': () => { const f = fort(); if (f.builders >= 2) return; const c = { gems: 400 }; if (!FL.canAfford(c)) return FL.deny(c); FL.pay(c); f.builders = 2; toast('⚒️ A second builder crew signs on', 'good'); fin(); },
    'fort-repair': () => { const f = fort(), c = repairCost(); if (f.integ >= 100) return; if (!FL.canAfford(c)) return FL.deny(c); FL.pay(c); f.integ = 100; toast('🔧 The walls stand whole again', 'good'); FL.emit('fix'); fin(); },
    'fort-expand': () => { const f = fort(), dd = DIST[f.dist + 1]; if (!dd) return; if (FL.wLvl('engine') < dd.lv) return toast('Locomotive Lv ' + dd.lv + ' required', 'bad'); const c = { steel: dd.steel }; if (!FL.canAfford(c)) return FL.deny(c); if (!W().hasParts(dd.parts)) return toast('Not enough old-world parts', 'bad'); FL.pay(c); payParts(dd.parts); f.dist++; toast('🏯 The Fortress grows: ' + dd.n + ' is open', 'good'); say('Scaffolding everywhere: ' + me() + '\'s fortress just opened its ' + dd.n + '.'); FL.emit('sfx:unlock'); FL.shake(true); fin(); },
    'jug-fuse': el => { const w = S().wagons[+el.dataset.i], c = jugCost(); if (!w || w.jug) return; if (w.level < JLV) return toast('The wagon must be Level ' + JLV + ' or higher', 'bad'); if (S().res.steel < c.steel) return FL.deny({ steel: c.steel }); if (!W().hasParts(c.parts)) return toast('Not enough old-world parts — scavenge ruined cities or run the Metro', 'bad');
      FL.pay({ steel: c.steel }); payParts(c.parts); w.jug = true; const d = D.WAGONS[w.type]; toast('🚃 ' + d.name + ' rebuilt as a JUGGERNAUT: ' + jug(w.type)[2], 'good'); say('Two decks of steel: ' + me() + ' rolled a Juggernaut ' + d.name + ' out of the fusion bay.', 'event'); FL.emit('jug'); FL.emit('sfx:unlock'); FL.shake(true); fin(); },
    'ref-vote': el => { const r = ref(); if (r.closed || r.mine != null) return; r.mine = +el.dataset.i; FL.gain({ gems: 30 }, FL.ui.mx, FL.ui.my - 20); toast('⚖️ Vote cast for ' + law(r.opts[r.mine]).n + ' (weight ' + weight() + ')', 'good'); FL.emit('vote'); FL.emit('sfx:claim'); fin(); },
    'ref-adm-new': () => { newRef(now()); toast('⚖️ New referendum opened', 'good'); fin(); },
    'ref-adm-close': () => { const r = ref(); if (r.closed) return toast('The vote is already closed', 'bad'); r.start = now() - VOTE; closeRef(); fin(); },
  });
  window.FLBastion = { addMark, makerOf: () => me(), isJug: w => !!w.jug };
})();
