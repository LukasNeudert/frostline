'use strict';
/* THE LAST STOKER — drills: a clear list of passive income.
   Build a drill, then upgrade it (×1, ×10, ×100 or MAX). Every 25 levels its output doubles.
   Drills work all the time, also while you are away; travelling to a new region starts them again from level 1. */
(function () {
  const FL = window.FL, X = window.FLMeta; if (!FL || !X) return;
  const { $, fmt, toast } = FL;
  const S = () => FL.S, DR = () => S().meta.drills;
  const LIST = [
    { id: 'coal', ico: '⛏️', n: 'Coal Drill', res: 'coal', base: 3, build: 0, up: 50, g: 1.12, d: 'Digs coal for the boiler.' },
    { id: 'iron', ico: '🔩', n: 'Iron Mine', res: 'steel', base: 2.5, build: 1200, up: 300, g: 1.13, d: 'Iron ore, smelted straight into steel.' },
    { id: 'geo', ico: '♨️', n: 'Geothermal Well', res: 'food', base: 5, build: 9000, up: 2200, g: 1.13, d: 'Hot water for the greenhouses.' },
    { id: 'oil', ico: '🛢️', n: 'Oil Rig', res: 'steel', base: 60, build: 200000, up: 50000, g: 1.14, d: 'Black gold, refined into tons of steel.' },
    { id: 'crystal', ico: '💎', n: 'Crystal Drill', res: 'gems', base: 0.004, build: 4e6, up: 9e5, g: 1.17, d: 'Pulls gems out of the deep ice, up to a daily limit that grows with every region.' },
  ];
  /* gems from the Crystal Drill are capped per day (30, +10 for every region after the first), so the drill is a nice bonus, not a gem fountain */
  const dayKey = () => { const d = new Date(); return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate(); };
  const gemCap = () => 30 + 10 * (window.FLRegion ? window.FLRegion.at() : 0);
  const gemToday = () => (DR() && DR().gemDay === dayKey() ? DR().gemToday || 0 : 0);
  const BUY = [1, 10, 100, 0], BUYN = ['×1', '×10', '×100', 'MAX'];
  const lv = id => (DR() && DR().lv[id]) || 0;
  const regK = () => (window.FLRegion ? window.FLRegion.k() : 1);
  const boostK = r => (r === 'food' || r === 'steel' ? X.mult(r) : 1);
  const rate = (d, l) => (l <= 0 ? 0 : d.base * l * Math.pow(2, Math.floor(l / 25)) * (d.res === 'gems' ? 1 + (window.FLRegion ? window.FLRegion.at() : 0) : regK()) * boostK(d.res) * (window.FLMods ? window.FLMods.drill() : 1) * (window.FLWork ? window.FLWork.drill() : 1));
  const costK = () => (window.FLRegion ? window.FLRegion.costK() : 1);
  const upCost = (d, l) => Math.round(d.up * Math.pow(d.g, l - 1) * costK());
  const buildCost = d => Math.round(d.build * costK());
  const steel = () => S().res.steel;
  function plan(d) {
    const want = BUY[S().buyMode || 0] || 1e9; let n = 0, tot = 0, l = lv(d.id);
    while (n < want && l < 1000) { const c = upCost(d, l); if (tot + c > steel()) break; tot += c; l++; n++; }
    if (!n) return { n: want === 1e9 ? 1 : want, cost: (() => { let t = 0, k = lv(d.id); for (let i = 0; i < (want === 1e9 ? 1 : want); i++) t += upCost(d, k + i); return t; })(), ok: false };
    return { n, cost: tot, ok: true };
  }
  const income = () => { const o = { coal: 0, food: 0, steel: 0, gems: 0 }; LIST.forEach(d => { o[d.res] += rate(d, lv(d.id)); }); return o; };

  function listHTML() {
    const inc = income(), m = S().buyMode || 0;
    let h = '<button class="x-btn close" data-action="modal-close">✕</button><h2>⛏️ DRILLS</h2>' +
      '<p class="sub">Drills earn all the time, even while you are away. Every 25 levels: output ×2.</p>' +
      '<div class="dr-top"><span>Income: 🪨 ' + fmt(inc.coal) + '/s · 🍖 ' + fmt(inc.food) + '/s · 🔩 ' + fmt(inc.steel) + '/s' + (inc.gems ? ' · 💎 ' + inc.gems.toFixed(2) + '/s' : '') + '</span>' +
      '<button class="btn sm buy-mode" data-action="dr-mode">' + BUYN[m] + '</button></div><div class="dr-list">';
    LIST.forEach(d => {
      const l = lv(d.id);
      if (!l) {
        const ok = steel() >= buildCost(d);
        h += '<div class="dr-row locked"><span class="dr-ico">' + d.ico + '</span><div class="flex-1 min-w-0"><b>' + d.n + '</b><div class="h-note">' + d.d + '</div></div>' +
          '<button class="btn sm ' + (ok ? 'green' : 'ghost off') + '" data-action="dr-build" data-id="' + d.id + '">BUILD · 🔩 ' + fmt(buildCost(d)) + '</button></div>';
        return;
      }
      const p = plan(d), nextMs = (Math.floor(l / 25) + 1) * 25;
      h += '<div class="dr-row"><span class="dr-ico">' + d.ico + '</span><div class="flex-1 min-w-0"><b>' + d.n + ' <span class="dr-lv">Lv ' + l + '</span></b>' +
        '<div class="dr-inc">+' + (d.res === 'gems' ? rate(d, l).toFixed(3) : fmt(rate(d, l))) + ' ' + FL.D.RES[d.res].icon + '/s' + (d.res === 'gems' ? ' <span class="h-note">· today ' + gemToday() + ' / ' + gemCap() + ' 💎</span>' : '') + '</div>' +
        '<div class="meter dr-ms"><i style="width:' + Math.round(100 * (l % 25) / 25) + '%"></i></div><small class="h-note">×2 at Lv ' + nextMs + '</small></div>' +
        '<button class="btn sm ' + (p.ok ? 'green' : 'ghost off') + ' dr-up" data-action="dr-up" data-id="' + d.id + '">UPGRADE ' + (p.n > 1 ? '+' + p.n : '') + '<br><small>🔩 ' + fmt(p.cost) + '</small></button></div>';
    });
    return h + '</div>';
  }
  function upgrade(id) {
    const d = LIST.find(x => x.id === id); if (!d || !lv(id)) return;
    const p = plan(d); if (!p.ok) return toast('Not enough Steel', 'bad');
    const before = lv(id);
    FL.pay({ steel: p.cost }); DR().lv[id] = before + p.n;
    const ms = Math.floor(DR().lv[id] / 25) - Math.floor(before / 25);
    for (let i = 0; i < ms; i++) FL.emit('milestone');
    FL.emit('sfx:claim'); FL.emit('drillUp', p.n); FL.refreshModal(); FL.afterChange();
  }
  function build(id) {
    const d = LIST.find(x => x.id === id); if (!d || lv(id)) return;
    if (steel() < buildCost(d)) return toast('Not enough Steel', 'bad');
    if (d.build) FL.pay({ steel: buildCost(d) });
    DR().lv[id] = 1; toast('⛏️ ' + d.n + ' is running!', 'good'); FL.emit('sfx:unlock'); FL.refreshModal(); FL.afterChange();
  }
  function add(inc, sec) {
    const s = S(), cap = FL.storageCap();
    ['coal', 'food', 'steel'].forEach(k => { const v = inc[k] * sec; if (v > 0 && s.res[k] < cap) s.res[k] = Math.min(cap, s.res[k] + v); });
    if (inc.gems) {
      DR().gemAcc = (DR().gemAcc || 0) + inc.gems * sec; const g = Math.floor(DR().gemAcc);
      if (g > 0) {
        DR().gemAcc -= g;
        if (DR().gemDay !== dayKey()) { DR().gemDay = dayKey(); DR().gemToday = 0; }
        const give = Math.min(g, Math.max(0, gemCap() - (DR().gemToday || 0)));
        if (give > 0) { DR().gemToday = (DR().gemToday || 0) + give; s.res.gems += give; }
      }
    }
  }

  FL.hooks.boot.push(() => {
    const m = S().meta; if (!m) return;
    m.drills = Object.assign({ lv: { coal: 1 }, gemAcc: 0 }, m.drills || {});
  });
  FL.hooks.emit.push((type) => { if (type === 'region' && DR()) { DR().lv = { coal: 1 }; DR().gemAcc = 0; } });
  let acc = 0, racc = 0;
  FL.hooks.tick.push(dt => {
    if (!S().meta || !DR()) return;
    acc += dt; racc += dt;
    if (acc >= 0.25) { add(income(), acc); acc = 0; }
    if (racc >= 1) { racc = 0; if (FL.ui.modal === 'drills') FL.refreshModal(); }
  });
  /* drills' share is added to the resource rates in the top bar */
  window.FLDrills = {
    income, LIST, lv,
    nextCost: id => { const d = LIST.find(x => x.id === id); return lv(id) ? upCost(d, lv(id)) : buildCost(d); },
    offline: (sec, r) => { const inc = income(); const f0 = S().res.food, s0 = S().res.steel; add(inc, sec); r.food += Math.max(0, S().res.food - f0); r.steel += Math.max(0, S().res.steel - s0); },
    canUp: () => LIST.some(d => lv(d.id) ? plan(d).ok : steel() >= buildCost(d)),
  };
  Object.assign(FL.ACTIONS, {
    'drills-open': () => FL.openModal('drills', listHTML),
    'dr-up': el => upgrade(el.dataset.id),
    'dr-build': el => build(el.dataset.id),
    'dr-mode': () => { S().buyMode = ((S().buyMode || 0) + 1) % BUY.length; FL.refreshModal(); FL.save(); },
  });
})();
