'use strict';
/* THE LAST STOKER — legendary locomotives.
   Long-term goals for the endless climb: each one unlocks once, gives a permanent bonus (whether it pulls the train or not)
   and can be chosen as the look of the locomotive. */
(function () {
  const FL = window.FL, X = window.FLMeta; if (!FL || !X) return;
  const { $, fmt, toast } = FL;
  const S = () => FL.S, L = () => S().meta.legend, R = () => S().meta.route || { runs: 0, best: 0 };
  const best = () => Math.max(R().best || 0, S().stage);
  const reg = () => (window.FLRegion ? window.FLRegion.at() : 0);
  const LEG = [
    { id: 'mammoth', spr: 'engine_l1', img: 'assets/loco_l1.webp', n: 'Ember Mammoth', d: 'A heavy armoured engine with a lava-hot firebox and tusk plows.', fx: 'Food and Steel +25%', goal: 'Reach region 2', prog: () => [reg() + 1, 2] },
    { id: 'dragon', spr: 'engine_l2', img: 'assets/loco_l2.webp', n: 'Polar Dragon', d: 'An icy engine with a snarling dragon-head plow and frost breath.', fx: 'Power +50%', goal: 'Reach stage 50', prog: () => [best(), 50] },
    { id: 'cathedral', spr: 'engine_l3', img: 'assets/loco_l3.webp', n: 'Iron Cathedral', d: 'A two-storey fortress on rails with bell towers and stained glass.', fx: 'Embers from every New Line ×2', goal: 'Reach region 4', prog: () => [reg() + 1, 4] },
    { id: 'sun', spr: 'engine_l4', img: 'assets/loco_l4.webp', n: 'Last Sun', d: 'A golden engine carrying a miniature sun through the endless night.', fx: 'All production ×2', goal: 'Reach region 7', prog: () => [reg() + 1, 7] },
    { id: 'aurora', spr: 'engine_l5', img: 'assets/loco_l5.webp', n: 'Aurora Express', d: 'A streamlined arctic express wrapped in northern lights.', fx: 'Food and Steel ×2', goal: 'Reach region 10', prog: () => [reg() + 1, 10] },
    { id: 'leviathan', spr: 'engine_l6', img: 'assets/loco_l6.webp', n: 'Iron Leviathan', d: 'A sea-monster of armour plates with a jaw for a plough.', fx: 'Soldiers ×2 power', goal: 'Reach stage 150', prog: () => [best(), 150] },
    { id: 'titan', spr: 'engine_l7', img: 'assets/loco_l7.webp', n: 'Storm Titan', d: 'Tesla coils on the roof and lightning in the boiler.', fx: 'Food and Steel ×3', goal: 'Reach region 14', prog: () => [reg() + 1, 14] },
    { id: 'eternal', spr: 'engine_l8', img: 'assets/loco_l8.webp', n: 'Eternal Engine', d: 'A locomotive with a whole night sky inside its boiler.', fx: 'All production ×5', goal: 'Reach region 21', prog: () => [reg() + 1, 21] },
  ];
  const owned = id => !!(L() && L().own[id]);
  X.mults.push(k => {
    if (!S().meta || !L()) return 1;
    let m = 1;
    if ((k === 'food' || k === 'steel') && owned('mammoth')) m *= 1.25;
    if ((k === 'atk' || k === 'wpow') && owned('dragon')) m *= 1.5;
    if (k === 'ember' && owned('cathedral')) m *= 2;
    if ((k === 'food' || k === 'steel') && owned('sun')) m *= 2;
    if ((k === 'food' || k === 'steel') && owned('aurora')) m *= 2;
    if ((k === 'atk' || k === 'wpow') && owned('leviathan')) m *= 2;
    if ((k === 'food' || k === 'steel') && owned('titan')) m *= 3;
    if ((k === 'food' || k === 'steel') && owned('eternal')) m *= 5;
    return m;
  });
  X.heroKs.push(() => (S().meta && L() ? (owned('dragon') ? 1.5 : 1) * (owned('leviathan') ? 2 : 1) : 1));
  function check() {
    const l = L(); if (!l) return;
    LEG.forEach(g => {
      if (l.own[g.id]) return;
      const p = g.prog(); if (p[0] < p[1]) return;
      l.own[g.id] = Date.now(); l.sel = g.id;
      FL.openModal('legend', () => legendHTML(g));
      if (window.FLLive) window.FLLive.broadcast('Rails are shaking all over the network: ' + (S().meta.name || 'a commander') + ' just rolled out the legendary ' + g.n + '!', 'event');
      FL.emit('legend'); FL.emit('sfx:unlock'); FL.shake(true); FL.afterChange();
    });
  }
  function legendHTML(g) {
    return '<div class="text-center"><h2>🏆 LEGENDARY LOCOMOTIVE</h2><p class="sub">A new engine joins your depot for good.</p>' +
      '<img class="legend-big" src="' + g.img + '" alt=""><h3 class="legend-name">' + g.n + '</h3><p class="h-note">' + g.d + '</p>' +
      '<div class="chip gold" style="display:inline-block;margin:8px 0">' + g.fx + '</div><p class="h-note">It now pulls your train. Change the look any time in Profile → Legendary Locomotives.</p>' +
      '<button class="btn" data-action="modal-close">FULL STEAM AHEAD</button></div>';
  }
  /* the next goal, shown in the New Line window and the profile */
  const next = () => LEG.find(g => !owned(g.id));
  const KEEP = LEG.map(g => { const im = new Image(); im.decoding = 'async'; return im; });   /* filled on first profile view, kept so the pictures never blank out */
  function profileHTML() {
    LEG.forEach((g, i) => { if (!KEEP[i].src) KEEP[i].src = g.img; });
    const l = L();
    return '<div class="h-sec">LEGENDARY LOCOMOTIVES</div><div class="legend-grid">' + LEG.map(g => {
      const has = owned(g.id), p = g.prog(), on = l.sel === g.id;
      return '<div class="legend-card' + (has ? ' own' : '') + (on ? ' on' : '') + '"><img src="' + g.img + '" alt=""' + (has ? '' : ' class="locked"') + '><b>' + g.n + '</b><small>' + g.fx + '</small>' +
        (has ? '<button class="btn sm ' + (on ? 'ghost off' : 'green') + '" data-action="legend-use" data-id="' + g.id + '">' + (on ? 'IN USE' : 'USE THIS LOOK') + '</button>'
          : '<div class="meter"><i style="width:' + Math.min(100, Math.round(100 * p[0] / p[1])) + '%"></i></div><small>🔒 ' + g.goal + ' · ' + fmt(Math.min(p[0], p[1])) + ' / ' + fmt(p[1]) + '</small>') + '</div>';
    }).join('') + '</div>' + (l.sel ? '<button class="btn sm ghost" data-action="legend-use" data-id="">CLASSIC LOOK</button>' : '');
  }
  window.FLLegend = { LEG, next, owned, sprite: () => { const l = S().meta && L(); const g = l && l.sel && owned(l.sel) && LEG.find(x => x.id === l.sel); return g ? g.spr : null; }, profileHTML };
  FL.hooks.boot.push(() => {
    const m = S().meta; if (!m) return;
    m.legend = Object.assign({ own: {}, sel: null }, m.legend || {});
  });
  let acc = 0;
  FL.hooks.tick.push(dt => { acc += dt; if (acc < 2) return; acc = 0; if (S().meta && L() && !FL.ui.modal) check(); });
  FL.ACTIONS['legend-use'] = el => { const id = el.dataset.id; if (id && !owned(id)) return; L().sel = id || null; FL.afterChange(); X.refreshHub(); };
})();
