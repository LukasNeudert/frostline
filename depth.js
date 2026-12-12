'use strict';
/* THE LAST STOKER — depth: always something to choose, build and come back for.
   - Region rules: every region plays a little differently.
   - Run cards: at locomotive Lv 10, 25, 50, 75 … pick 1 of 3 cards; they last until you travel to the next region.
   - Region projects: three big buildings per region; each one gives a bonus that stays forever.
   - Daily missions (3 a day) and a 7-day login streak. */
(function () {
  const FL = window.FL, X = window.FLMeta; if (!FL || !X) return;
  const { $, fmt, toast } = FL;
  const S = () => FL.S, M = () => S().meta, DP = () => S().meta.depth;
  const reg = () => (window.FLRegion ? window.FLRegion.at() : 0);

  /* ---------- region rules ---------- */
  const RULES = [
    { d: 'Classic rules — the line where every stoker learns the trade.' },
    { d: 'Hard ice: drills ×2, but coal burns 50% faster.', drill: 2, coal: 1.5 },
    { d: 'Hot coal: coal burns 3× slower, but food −30%.', coal: 1 / 3, food: 0.7 },
    { d: 'Scrap heaps: all upgrades 40% cheaper, but drills −50%.', cost: 0.6, drill: 0.5 },
    { d: 'Blizzard: earnings while away ×3, but steel −25%.', off: 3, steel: 0.75 },
    { d: 'Deep wells: drills ×5, but wagons produce 30% less.', drill: 5, food: 0.7, steel: 0.7 },
    { d: 'Molten core: all production ×2, but coal burns 2× faster.', food: 2, steel: 2, coal: 2 },
  ];
  const rule = (i) => RULES[(i == null ? reg() : i) % RULES.length];

  /* ---------- run cards ---------- */
  const CARDS = [
    { id: 'prod', ico: '📈', n: 'Boom Town', d: 'Food and Steel +50%', k: { food: 1.5, steel: 1.5 } },
    { id: 'drill', ico: '⛏️', n: 'Deep Bore', d: 'Drills ×2', k: { drill: 2 } },
    { id: 'cheap', ico: '🏷️', n: 'Bulk Deals', d: 'All upgrades 25% cheaper', k: { cost: 0.75 } },
    { id: 'gold', ico: '✨', n: 'Gold Fever', d: 'Golden Train bonus lasts 2× longer', k: { gold: 2 } },
    { id: 'power', ico: '⚔️', n: 'War Drums', d: 'Soldiers +50% power', k: { atk: 1.5 } },
    { id: 'coal', ico: '🔥', n: 'Slow Burn', d: 'Coal burns 40% slower', k: { coal: 0.6 } },
    { id: 'store', ico: '📦', n: 'Big Barns', d: 'Storage ×5', k: { store: 5 } },
    { id: 'off', ico: '🌙', n: 'Night Shift', d: 'Earnings while away ×2', k: { off: 2 } },
  ];
  const CARD_AT = [10, 25, 50, 75, 100, 150, 200, 250, 300, 400, 500, 600, 700, 800, 900, 1000];
  const card = id => CARDS.find(c => c.id === id);
  const earned = () => CARD_AT.filter(l => FL.wLvl('engine') >= l).length;

  /* ---------- region projects (bonuses stay forever) ---------- */
  const PROJ = [
    { id: 'depot', ico: '🏭', n: 'Rail Depot', d: 'Food and Steel +10% forever', part: 0.04, k: { food: 1.1, steel: 1.1 } },
    { id: 'tower', ico: '🗼', n: 'Watchtower', d: 'Soldiers +15% power forever', part: 0.15, k: { atk: 1.15 } },
    { id: 'foundry', ico: '🔥', n: 'Great Foundry', d: 'Drills +25% forever', part: 0.5, k: { drill: 1.25 } },
  ];
  /* a project costs a share of the next region's price, so it stays a real goal in every region */
  const projCost = (p, i) => { const v = Math.round((window.FLRegion ? window.FLRegion.cost(i + 1).steel : 1.2e6) * p.part); return { steel: v, food: Math.round(v * 0.3) }; };
  const built = (i, id) => !!(DP() && DP().proj[i] && DP().proj[i][id]);

  /* ---------- the combined modifier ---------- */
  function K(key) {
    if (!S().meta || !DP()) return 1;
    let m = rule()[key] || 1;
    (DP().cards || []).forEach(id => { const c = card(id); if (c && c.k[key]) m *= c.k[key]; });
    Object.keys(DP().proj).forEach(i => PROJ.forEach(p => { if (DP().proj[i][p.id] && p.k[key]) m *= p.k[key]; }));
    return m;
  }
  X.mults.push(k => (k === 'food' || k === 'steel' || k === 'coal' ? K(k) : k === 'atk' || k === 'wpow' ? K('atk') : 1));
  X.heroKs.push(() => K('atk'));
  window.FLMods = { cost: () => K('cost'), drill: () => K('drill'), store: () => K('store'), off: () => K('off'), gold: () => K('gold'), rule, RULES };

  /* ---------- cards: offer and pick ---------- */
  function offer() {
    const d = DP(); if (d.offer && d.offer.length) return d.offer;
    const pool = CARDS.map(c => c.id).sort(() => Math.random() - 0.5);
    d.offer = pool.slice(0, 3 + (window.FLWork ? window.FLWork.cards() : 0)); return d.offer;
  }
  function cardsHTML() {
    const d = DP(), o = offer();
    return '<div class="text-center"><h2>🃏 PICK A CARD</h2><p class="sub">Locomotive Lv ' + CARD_AT[d.given] + '! Choose one bonus. It lasts until you travel to the next region.</p><div class="card-pick">' +
      o.map(id => { const c = card(id); return '<button class="run-card" data-action="card-pick" data-id="' + c.id + '"><span class="rc-ico">' + c.ico + '</span><b>' + c.n + '</b><small>' + c.d + '</small></button>'; }).join('') + '</div>' +
      ((d.cards || []).length ? '<div class="h-note" style="margin-top:8px">Your cards in this region: ' + d.cards.map(id => card(id).ico + ' ' + card(id).n).join(' · ') + '</div>' : '') + '</div>';
  }
  function pick(id) {
    const d = DP(); if (!d.offer || d.offer.indexOf(id) < 0) return;
    d.cards.push(id); d.given++; d.offer = null;
    FL.closeModal(); if (window.FLBoom) window.FLBoom.boom(card(id).ico, card(id).n.toUpperCase(), '#b678ff');
    FL.emit('sfx:unlock'); FL.afterChange();
  }

  /* ---------- daily missions and streak ---------- */
  const MIS = [
    { id: 'up', ev: 'wagonUp', t: 40, n: 'Upgrade wagons {n} times' },
    { id: 'drill', ev: 'drillUp', t: 20, n: 'Upgrade drills {n} times' },
    { id: 'raid', ev: 'raidWin', t: 5, n: 'Win {n} expeditions' },
    { id: 'chest', ev: 'chest', t: 3, n: 'Open {n} supply chests' },
    { id: 'ms', ev: 'milestone', t: 2, n: 'Reach {n} ×2 milestones' },
    { id: 'hero', ev: 'heroLevel', t: 8, n: 'Level up soldiers {n} times' },
    { id: 'gold', ev: 'golden', t: 2, n: 'Catch {n} Golden Trains' },
  ];
  const STREAK = [20, 30, 40, 60, 80, 120, 300];
  const dayKey = (t) => { const d = new Date(t || Date.now()); return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate(); };
  const misText = m => { const x = MIS.find(y => y.id === m.id); return x.n.replace('{n}', m.t); };
  function newDay() {
    const d = DP(), k = dayKey(); if (d.day === k) return false;
    const yest = dayKey(Date.now() - 864e5);
    d.streak = d.day === yest ? d.streak + 1 : Math.max(1, (d.streak || 1) - 1);   // a missed day costs one step, not the whole streak
    if (!d.day) d.streak = 1;
    d.day = k; d.streakClaimed = false;
    const pool = MIS.slice().sort(() => Math.random() - 0.5).slice(0, 3);
    d.mis = pool.map(x => ({ id: x.id, t: x.t, p: 0, claimed: false })); d.bonusClaimed = false;
    return true;
  }
  function dailyHTML() {
    const d = DP(), sd = ((d.streak - 1) % 7);
    let h = '<button class="x-btn close" data-action="modal-close">✕</button><h2>📅 DAILY</h2>' +
      '<div class="h-sec">LOGIN STREAK · day ' + d.streak + '</div><div class="streak-row">' +
      STREAK.map((g, i) => '<div class="streak-day' + (i < sd ? ' done' : i === sd ? ' today' : '') + '"><small>Day ' + (i + 1) + '</small><b>💎 ' + g + '</b>' + (i === 6 ? '<small>+ 💥 Mega Boom</small>' : '') + '</div>').join('') + '</div>' +
      (d.streakClaimed ? '<div class="btn ghost wide off">✔ COME BACK TOMORROW</div>' : '<button class="btn wide green" data-action="streak-claim">🎁 CLAIM DAY ' + (sd + 1) + ' · 💎 ' + STREAK[sd] + '</button>') +
      '<div class="h-sec">TODAY\'S MISSIONS · new ones every day</div><div class="mis-list">';
    d.mis.forEach((m, i) => {
      const done = m.p >= m.t;
      h += '<div class="mis-row' + (m.claimed ? ' claimed' : '') + '"><div class="flex-1 min-w-0"><b>' + misText(m) + '</b><div class="meter"><i style="width:' + Math.round(100 * Math.min(1, m.p / m.t)) + '%"></i></div><small class="h-note">' + Math.min(m.p, m.t) + ' / ' + m.t + '</small></div>' +
        (m.claimed ? '<span class="chip">✔</span>' : '<button class="btn sm ' + (done ? 'green' : 'ghost off') + '" data-action="mis-claim" data-i="' + i + '">💎 40</button>') + '</div>';
    });
    const all = d.mis.every(m => m.claimed);
    h += '</div><div class="mis-row bonus"><div class="flex-1 min-w-0"><b>All three done</b><div class="h-note">💎 100 + 🔥 Turbo Boiler for 30 minutes</div></div>' +
      (d.bonusClaimed ? '<span class="chip">✔</span>' : '<button class="btn sm ' + (all ? 'green' : 'ghost off') + '" data-action="mis-bonus">CLAIM</button>') + '</div>';
    return h;
  }
  const addTurbo = ms => { const b = M().boom; if (b) { b.t.turbo = Math.max(Date.now(), b.t.turbo || 0) + ms; } };
  const addMega = ms => { const b = M().boom; if (b) { b.t.mega = Math.max(Date.now(), b.t.mega || 0) + ms; } };

  /* ---------- regions screen additions: rule + projects ---------- */
  function regionExtraHTML() {
    const i = reg();
    let h = '<div class="h-sec">📜 RULE HERE</div><div class="h-note rule-note">' + rule(i).d + '</div>' +
      '<div class="h-sec">🏗️ PROJECTS IN THIS REGION · their bonus stays forever</div><div class="dr-list">';
    PROJ.forEach(p => {
      const c = projCost(p, i), done = built(i, p.id), ok = !done && S().res.steel >= c.steel && S().res.food >= c.food;
      h += '<div class="dr-row' + (done ? ' proj-done' : '') + '"><span class="dr-ico">' + p.ico + '</span><div class="flex-1 min-w-0"><b>' + p.n + '</b><div class="h-note">' + p.d + '</div>' +
        (done ? '' : '<div class="h-note">🔩 ' + fmt(c.steel) + ' · 🍖 ' + fmt(c.food) + '</div>') + '</div>' +
        (done ? '<span class="chip gold">✔ BUILT</span>' : '<button class="btn sm ' + (ok ? 'green' : 'ghost off') + '" data-action="proj-build" data-id="' + p.id + '">BUILD</button>') + '</div>';
    });
    return h + '</div>';
  }

  /* ---------- chips on the main screen ---------- */
  window.FLBarChips = (window.FLBarChips || []).concat([() => {
    if (!S().meta || !DP()) return '';
    let h = '';
    if (earned() > DP().given) h += '<button class="live-chip ready" data-action="card-open">🃏 Pick a card!</button>';
    if (M().tut && M().tut.done && DP().mis) {
      const ready = DP().mis.filter(m => m.p >= m.t && !m.claimed).length + (DP().streakClaimed ? 0 : 1), done = DP().mis.filter(m => m.claimed).length;
      h += '<button class="live-chip' + (ready ? ' ready' : '') + '" data-action="daily-open">📅 Daily ' + done + '/3</button>';
    }
    return h;
  }]);

  FL.hooks.boot.push(() => {
    const m = S().meta; if (!m) return;
    m.depth = Object.assign({ cards: [], given: 0, offer: null, at: 0, proj: {}, day: '', streak: 0, streakClaimed: false, mis: [], bonusClaimed: false }, m.depth || {});
    if (m.depth.at !== reg()) { m.depth.at = reg(); }
    newDay();
  });
  FL.hooks.emit.push((type, n) => {
    if (!S().meta || !DP()) return;
    if (type === 'region') { const d = DP(); d.cards = []; d.given = 0; d.offer = null; d.at = reg(); }
    (DP().mis || []).forEach(m => { const x = MIS.find(y => y.id === m.id); if (x && x.ev === type && !m.claimed) m.p = Math.min(m.t, m.p + (type === 'wagonUp' || type === 'drillUp' ? (n || 1) : 1)); });
  });
  let acc = 0, shownDay = '';
  FL.hooks.tick.push(dt => {
    acc += dt; if (acc < 1) return; acc = 0;
    if (!S().meta || !DP()) return;
    newDay();
    const free = !FL.ui.modal && !(FL.ui.battle && !FL.ui.battle.over) && M().tut && M().tut.done;
    if (free && !DP().streakClaimed && shownDay !== DP().day) { shownDay = DP().day; FL.openModal('daily', dailyHTML); return; }
    if (free && earned() > DP().given && !DP().autoShown) { DP().autoShown = 1; FL.openModal('cards', cardsHTML); }
  });
  Object.assign(FL.ACTIONS, {
    'card-open': () => FL.openModal('cards', cardsHTML),
    'card-pick': el => { pick(el.dataset.id); DP().autoShown = 0; },
    'daily-open': () => FL.openModal('daily', dailyHTML),
    'streak-claim': () => { const d = DP(); if (d.streakClaimed) return; const sd = (d.streak - 1) % 7; d.streakClaimed = true; FL.gain({ gems: STREAK[sd] }); if (sd === 6) addMega(10 * 60000); FL.emit('sfx:claim'); FL.refreshModal(); FL.afterChange(); },
    'mis-claim': el => { const m = DP().mis[+el.dataset.i]; if (!m || m.claimed || m.p < m.t) return; m.claimed = true; FL.gain({ gems: 40 }); FL.emit('sfx:claim'); FL.refreshModal(); FL.afterChange(); },
    'mis-bonus': () => { const d = DP(); if (d.bonusClaimed || !d.mis.every(m => m.claimed)) return; d.bonusClaimed = true; FL.gain({ gems: 100 }); addTurbo(30 * 60000); if (window.FLBoom) window.FLBoom.boom('🔥', 'TURBO BOILER · 30 MIN', '#ff8a3c'); FL.refreshModal(); FL.afterChange(); },
    'proj-build': el => { const i = reg(), p = PROJ.find(x => x.id === el.dataset.id); if (!p || built(i, p.id)) return; const c = projCost(p, i); if (S().res.steel < c.steel || S().res.food < c.food) return toast('Not enough Steel and Food yet', 'bad'); FL.pay(c); DP().proj[i] = DP().proj[i] || {}; DP().proj[i][p.id] = 1; if (window.FLBoom) window.FLBoom.boom(p.ico, p.n.toUpperCase() + ' · FOREVER', '#ffd24a'); FL.emit('sfx:unlock'); FL.refreshModal(); FL.afterChange(); },
  });
  window.FLDepth = { regionExtraHTML, rule, CARDS, PROJ };
})();
