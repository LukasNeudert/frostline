'use strict';
/* FROSTLINE: LAST BASTION — Global Rail Network.
   A 3000 x 1800 virtual world with a pan / zoom camera, a branching rail graph (36 nodes, junctions, gated tunnels,
   secret dead-end spurs, boss-guarded intercontinental bridges), path-finding and the canvas renderer + minimap.
   Node coordinates are normalized (0..1) on the world artwork. */
window.WorldMap = (function () {
  const TAU = Math.PI * 2, WW = 3000, WH = 1800;
  const FONT = "'Fredoka', ui-rounded, 'SF Pro Rounded', system-ui, sans-serif";
  const img = new Image(); img.src = 'assets/world_map.jpg';

  const REGIONS = [
    { id: 'eu', name: 'Europe', lvl: 1, power: 0, temp: -40, hub: [0.505, 0.235], blurb: 'Starting region. Coal mines, abandoned villages and starter raider camps.', fog: [] },
    { id: 'na', name: 'North America', lvl: 5, power: 5000, temp: -50, hub: [0.17, 0.27], blurb: 'Industrial belt. Rich steel foundries and cross-country freight raids.', fog: [[0.17, 0.26, 0.15], [0.3, 0.09, 0.07]] },
    { id: 'as', name: 'Asia', lvl: 10, power: 15000, temp: -60, hub: [0.73, 0.21], blurb: 'Mountain passes and mega-tunnels. Crystal nodes and elite mercenary bosses.', fog: [[0.745, 0.2, 0.13], [0.855, 0.25, 0.11], [0.77, 0.4, 0.09]] },
    { id: 'sa', name: 'South America', lvl: 15, power: 40000, temp: -70, hub: [0.27, 0.555], blurb: 'Frozen jungles and ancient bunkers. Rare hero shards and fuel refineries.', fog: [[0.27, 0.56, 0.11], [0.24, 0.74, 0.07]] },
    { id: 'af', name: 'Africa & Australia', lvl: 20, power: 60000, temp: -80, hub: [0.5, 0.5], blurb: 'Scorched-turned-frozen wastelands. High-risk PvP resource zones and oil rigs.', fog: [[0.5, 0.5, 0.12], [0.52, 0.67, 0.08], [0.87, 0.69, 0.09]] },
    { id: 'an', name: 'Antarctica · Core Reactor', lvl: 30, power: 110000, temp: -100, hub: [0.5, 0.9], blurb: 'Endgame zone. Massive clan bosses and ultimate leaderboard territory.', fog: [[0.15, 0.93, 0.13], [0.38, 0.93, 0.13], [0.62, 0.93, 0.13], [0.86, 0.93, 0.13]] },
  ];
  const TIER = {}; REGIONS.forEach((r, i) => { TIER[r.id] = i; });
  const K = [1, 3, 7, 15, 30, 60];
  const EP = [800, 4500, 14000, 38000, 55000, 100000];
  const TYPE = {
    mine: { icon: '⛏️', label: 'Resource Depot', col: '#2f7de0' },
    wreck: { icon: '📦', label: 'Supply Wreck', col: '#a8662a' },
    secret: { icon: '🗝️', label: 'Secret Spur', col: '#1f9c8f' },
    checkpoint: { icon: '🚧', label: 'Fortified Checkpoint', col: '#c2351f' },
    boss: { icon: '👑', label: 'Regional Mega-Boss', col: '#7a2ad6' },
    city: { icon: '🏚️', label: 'Ruined City', col: '#5a6a80' },
    rig: { icon: '🏗️', label: 'Extractor Site', col: '#b5651a' },
  };
  const mul = (o, k) => { const r = {}; for (const key in o) r[key] = Math.round(o[key] * k / 5) * 5; return r; };

  const NODES = [], JUNCS = {}, REG = {}, BY_ID = {};
  REGIONS.forEach(r => { REG[r.id] = r; });
  /* from: the node / junction / hub this one branches off; need: checkpoint that must be conquered to use that track */
  function N(region, key, type, name, x, y, from, o) {
    const t = TIER[region], n = Object.assign({ id: region + '_' + key, region, type, name, x, y, tier: t, from }, o || {});
    if (type === 'mine') { n.rewards = mul(n.yield, K[t]); n.dur = 40 + 10 * t; n.cooldown = 60; }
    else if (type === 'wreck') { n.rewards = Object.assign(mul({ food: 150, steel: 120 }, K[t]), { gems: 8 + 4 * t, scrap: 4 + 2 * t }); n.dur = 12; n.cooldown = 120; }
    else if (type === 'city') { n.city = true; n.rewards = {}; n.dur = 0; n.cooldown = 600; }
    else if (type === 'rig') { n.rewards = {}; n.dur = 0; n.cooldown = 0; }
    else if (type === 'secret') { n.rewards = { gems: 60 + 30 * t, scrap: 10 + 4 * t }; n.shards = 10 + 4 * t; n.dur = 20; n.once = true; }
    else {
      const boss = type === 'boss';
      n.fight = true; n.once = true; n.power = Math.round(EP[t] * (boss ? 1.6 : 1));
      n.rewards = Object.assign(mul({ coal: 200, steel: 150 }, K[t] * (boss ? 2.5 : 1)), { gems: boss ? 80 + 30 * t : 25 + 10 * t, scrap: (boss ? 12 : 6) + 3 * t });
    }
    NODES.push(n); BY_ID[n.id] = n;
  }
  const J = (id, x, y, from, need) => { JUNCS[id] = { id, x, y, from, need, region: id.slice(0, 2) }; };

  // ---- Europe
  N('eu', 'mine', 'mine', 'Ruhr Coal Mine', 0.455, 0.213, 'eu', { yield: { coal: 220 } });
  N('eu', 'wreck', 'wreck', 'Abandoned Village', 0.517, 0.165, 'eu');
  N('eu', 'outpost', 'checkpoint', 'Carpathian Checkpoint', 0.546, 0.252, 'eu', { kind: 'raider', style: 'tunnel' });
  J('eu_j2', 0.566, 0.27, 'eu_outpost', 'eu_outpost');
  N('eu', 'depot', 'mine', 'Black Sea Steel Depot', 0.593, 0.243, 'eu_j2', { yield: { steel: 140 } });
  N('eu', 'secret', 'secret', 'Alpine Bunker', 0.533, 0.306, 'eu_j2', { hide: 'eu_outpost' });
  N('eu', 'boss', 'boss', 'Alpine Warlord', 0.589, 0.298, 'eu_j2', { kind: 'raider' });
  N('eu', 'city', 'city', 'Ruins of Berlin', 0.478, 0.268, 'eu');
  N('eu', 'rig', 'rig', 'Ploiești Oil Field', 0.552, 0.195, 'eu', { rig: 'eu_oil' });
  // ---- North America
  N('na', 'city', 'city', 'Buried Chicago', 0.212, 0.232, 'na');
  N('na', 'rig', 'rig', 'Yellowstone Geothermal Well', 0.145, 0.33, 'na', { rig: 'na_geo' });
  N('na', 'mine', 'mine', 'Great Lakes Steel Foundry', 0.207, 0.305, 'na', { yield: { steel: 160 } });
  N('na', 'wreck', 'wreck', 'Derailed Freight Train', 0.25, 0.2, 'na');
  N('na', 'outpost', 'checkpoint', 'Rocky Mountain Tunnel', 0.126, 0.262, 'na', { kind: 'raider', style: 'tunnel' });
  J('na_j2', 0.1, 0.225, 'na_outpost', 'na_outpost');
  N('na', 'depot', 'mine', 'Alaska Coal Depot', 0.07, 0.165, 'na_j2', { yield: { coal: 240 } });
  N('na', 'secret', 'secret', 'Yukon Vault', 0.14, 0.155, 'na_j2', { hide: 'na_outpost' });
  N('na', 'boss', 'boss', 'Rustbelt Baron', 0.16, 0.385, 'na_j2', { kind: 'raider' });
  // ---- Asia
  N('as', 'mine', 'mine', 'Himalaya Crystal Node', 0.725, 0.33, 'as', { yield: { gems: 6 } });
  N('as', 'rig', 'rig', 'Baku Offshore Rig', 0.668, 0.258, 'as', { rig: 'as_oil' });
  N('as', 'wreck', 'wreck', 'Mega-Tunnel Wreck', 0.655, 0.15, 'as');
  N('as', 'outpost', 'checkpoint', 'Great Wall Checkpoint', 0.79, 0.245, 'as', { kind: 'yeti', style: 'tunnel' });
  J('as_j2', 0.825, 0.235, 'as_outpost', 'as_outpost');
  N('as', 'depot', 'mine', 'Siberian Coal Depot', 0.85, 0.15, 'as_j2', { yield: { coal: 260 } });
  N('as', 'secret', 'secret', 'Sunken Temple', 0.8, 0.37, 'as_j2', { hide: 'as_outpost' });
  N('as', 'boss', 'boss', 'Elite Mercenary Warlord', 0.868, 0.285, 'as_j2', { kind: 'raider' });
  // ---- South America
  N('sa', 'mine', 'mine', 'Amazon Fuel Refinery', 0.317, 0.585, 'sa', { yield: { coal: 260 } });
  N('sa', 'wreck', 'wreck', 'Derailed Jungle Express', 0.232, 0.5, 'sa');
  N('sa', 'rig', 'rig', 'Maracaibo Derricks', 0.305, 0.505, 'sa', { rig: 'sa_oil' });
  N('sa', 'outpost', 'checkpoint', 'Frozen Jungle Fortress', 0.268, 0.635, 'sa', { kind: 'wolf' });
  J('sa_j2', 0.255, 0.682, 'sa_outpost', 'sa_outpost');
  N('sa', 'depot', 'mine', 'Andes Steel Depot', 0.222, 0.665, 'sa_j2', { yield: { steel: 200 }, style: 'tunnel' });
  N('sa', 'secret', 'secret', 'Ancient Bunker', 0.305, 0.69, 'sa_j2', { hide: 'sa_outpost' });
  N('sa', 'boss', 'boss', 'Bunker Guardian', 0.235, 0.785, 'sa_j2', { kind: 'yeti' });
  // ---- Africa & Australia
  N('af', 'depot', 'mine', 'Sahara Coal Depot', 0.455, 0.42, 'af', { yield: { coal: 240 } });
  N('af', 'wreck', 'wreck', 'Savanna Convoy Wreck', 0.565, 0.555, 'af');
  N('af', 'rig', 'rig', 'Rift Valley Steam Vents', 0.56, 0.455, 'af', { rig: 'af_geo' });
  N('af', 'outpost', 'checkpoint', 'Congo Fortress', 0.52, 0.588, 'af', { kind: 'raider' });
  J('af_j2', 0.533, 0.632, 'af_outpost', 'af_outpost');
  N('af', 'mine', 'mine', 'Outback Oil Rig', 0.865, 0.69, 'af_j2', { yield: { coal: 200, steel: 120 }, style: 'ice' });
  N('af', 'secret', 'secret', 'Smugglers\' Cove', 0.598, 0.665, 'af_j2', { hide: 'af_outpost', style: 'ice' });
  N('af', 'boss', 'boss', 'Wasteland Tyrant', 0.512, 0.7, 'af_j2', { kind: 'raider' });
  // ---- Antarctica
  N('an', 'mine', 'mine', 'Reactor Coolant Vent', 0.3, 0.925, 'an', { yield: { gems: 8, coal: 150 } });
  N('an', 'wreck', 'wreck', 'Frozen Fleet Wreck', 0.14, 0.945, 'an_mine');
  N('an', 'outpost', 'checkpoint', 'Leaderboard Citadel', 0.69, 0.93, 'an', { kind: 'wolf' });
  N('an', 'rig', 'rig', 'Erebus Magma Tap', 0.6, 0.875, 'an', { rig: 'an_geo' });
  J('an_j2', 0.78, 0.94, 'an_outpost', 'an_outpost');
  N('an', 'depot', 'mine', 'Deep Ice Steel Mine', 0.87, 0.935, 'an_j2', { yield: { steel: 260 } });
  N('an', 'secret', 'secret', 'Pre-Collapse Seed Vault', 0.935, 0.958, 'an_j2', { hide: 'an_outpost' });
  N('an', 'boss', 'boss', 'Clan Boss · Core Titan', 0.5, 0.965, 'an', { kind: 'wraith', need: 'an_outpost', style: 'tunnel' });

  const pos = id => (REG[id] ? REG[id].hub : JUNCS[id] ? [JUNCS[id].x, JUNCS[id].y] : [BY_ID[id].x, BY_ID[id].y]);
  const regionOf = id => (REG[id] ? id : JUNCS[id] ? JUNCS[id].region : BY_ID[id].region);
  function curve(a, b, c, n) {
    const pts = [];
    for (let i = 0; i <= n; i++) { const t = i / n, u = 1 - t; pts.push([u * u * a[0] + 2 * u * t * c[0] + t * t * b[0], u * u * a[1] + 2 * u * t * c[1] + t * t * b[1]]); }
    return pts;
  }
  N('as', 'city', 'city', 'Frozen Shanghai', 0.775, 0.255, 'as');
  N('sa', 'city', 'city', 'Sunken São Paulo', 0.308, 0.6, 'sa');
  N('af', 'city', 'city', 'Cairo Under Ice', 0.542, 0.452, 'af');
  N('an', 'city', 'city', 'Vostok Research City', 0.565, 0.878, 'an');
  const EDGES = [], LINKS = [];
  [['eu', 'na', 'ice', [0.33, 0.1], 'eu_boss'], ['eu', 'as', 'tunnel', [0.62, 0.15], 'eu_boss'], ['na', 'sa', 'viaduct', [0.2, 0.45], 'na_boss'],
    ['eu', 'af', 'tunnel', [0.475, 0.38], 'eu_boss'], ['as', 'af', 'viaduct', [0.63, 0.42], 'as_boss'], ['sa', 'an', 'ice', [0.36, 0.8], 'sa_boss'], ['af', 'an', 'ice', [0.57, 0.78], 'af_boss'],
  ].forEach(([a, b, style, c, guard]) => { const e = { a, b, style, link: true, guard, pts: curve(REG[a].hub, REG[b].hub, c, 26) }; EDGES.push(e); LINKS.push(e); });
  function spur(a, b, style, need, bend) {
    const pa = pos(a), pb = pos(b), d = Math.hypot(pb[0] - pa[0], pb[1] - pa[1]), k = (bend || 1) * 0.16;
    const c = d > 0.2 ? [(pa[0] + pb[0]) / 2 + 0.02, (pa[1] + pb[1]) / 2 + 0.06] : [(pa[0] + pb[0]) / 2 + (pb[1] - pa[1]) * k, (pa[1] + pb[1]) / 2 - (pb[0] - pa[0]) * k];
    EDGES.push({ a, b, style: style || (d > 0.2 ? 'ice' : 'spur'), link: false, need, pts: curve(pa, pb, c, d > 0.2 ? 20 : 9) });
  }
  Object.keys(JUNCS).forEach(id => { const j = JUNCS[id]; spur(j.from, id, 'spur', j.need, -1); });
  NODES.forEach((n, i) => spur(n.from, n.id, n.style, n.need, i % 2 ? 1 : -1));
  const ADJ = {};
  EDGES.forEach(e => { (ADJ[e.a] = ADJ[e.a] || []).push({ to: e.b, e, rev: false }); (ADJ[e.b] = ADJ[e.b] || []).push({ to: e.a, e, rev: true }); });

  /* which tracks the train may use: st = { unlocked, done, pass } */
  const cleared = (st, id) => !id || !!(st.done[id] || (st.pass && st.pass[id]));
  const edgeOpen = (st, e) => st.unlocked[regionOf(e.a)] && st.unlocked[regionOf(e.b)] && cleared(st, e.need) && cleared(st, e.guard);
  /* a checkpoint / boss node itself can be reached, but not passed through, until it is conquered */
  const canPass = (st, id) => !BY_ID[id] || !BY_ID[id].fight || cleared(st, id);
  function findPath(from, to, st) {
    if (from === to) return [pos(from)];
    const prev = {}, q = [from]; prev[from] = null;
    while (q.length) {
      const cur = q.shift();
      if (cur === to) break;
      if (cur !== from && !canPass(st, cur)) continue;
      for (const s of ADJ[cur] || []) {
        if (s.to in prev || !edgeOpen(st, s.e)) continue;
        prev[s.to] = { from: cur, s }; q.push(s.to);
      }
    }
    if (!(to in prev)) return null;
    const segs = [];
    for (let c = to; prev[c]; c = prev[c].from) segs.unshift(prev[c].s.rev ? prev[c].s.e.pts.slice().reverse() : prev[c].s.e.pts);
    return segs.reduce((a, p) => a.concat(a.length ? p.slice(1) : p), []);
  }
  /* why a node cannot be reached (for the tactical card) */
  function blocker(n, st) {
    if (!st.unlocked[n.region]) return 'Region locked';
    for (let id = n.id, guard = 0; id && guard < 8; guard++) {
      const o = BY_ID[id] || JUNCS[id]; if (!o) break;
      if (o.need && !cleared(st, o.need)) return 'Conquer ' + BY_ID[o.need].name + ' to open this track';
      id = o.from;
    }
    const g = LINKS.filter(l => (l.a === n.region || l.b === n.region) && !cleared(st, l.guard)).map(l => BY_ID[l.guard].name);
    return g.length ? 'The bridge is guarded — defeat ' + g[0] : 'No open rail line';
  }
  const hidden = (n, st) => !!n.hide && !cleared(st, n.hide);
  const pathLen = pts => { let l = 0; for (let i = 1; i < pts.length; i++) l += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); return l; };
  function pointAt(pts, d) {
    for (let i = 1; i < pts.length; i++) {
      const dx = pts[i][0] - pts[i - 1][0], dy = pts[i][1] - pts[i - 1][1], l = Math.hypot(dx, dy);
      if (d <= l || i === pts.length - 1) { const k = l ? Math.min(1, d / l) : 0; return { x: pts[i - 1][0] + dx * k, y: pts[i - 1][1] + dy * k, dx, dy }; }
      d -= l;
    }
    return { x: pts[0][0], y: pts[0][1], dx: 1, dy: 0 };
  }

  /* ---------- camera ---------- */
  const cam = { x: WW * 0.5, y: WH * 0.3, z: 0.7, tz: 0.7, follow: false };
  let ctx, R = { x: 0, y: 0, w: 1, h: 1 }, MM = null, t = 0, last = null, zmin = 0.3;
  const ZMAX = 1.35;
  const X = v => R.x + R.w / 2 + (v * WW - cam.x) * cam.z, Y = v => R.y + R.h / 2 + (v * WH - cam.y) * cam.z;
  function clampCam() {
    cam.tz = Math.max(zmin, Math.min(ZMAX, cam.tz)); cam.z = Math.max(zmin, Math.min(ZMAX, cam.z));
    const hw = R.w / 2 / cam.z, hh = R.h / 2 / cam.z;
    cam.x = hw * 2 >= WW ? WW / 2 : Math.max(hw, Math.min(WW - hw, cam.x));
    cam.y = hh * 2 >= WH ? WH / 2 : Math.max(hh, Math.min(WH - hh, cam.y));
  }
  function pan(dx, dy) { cam.x -= dx / cam.z; cam.y -= dy / cam.z; cam.follow = false; clampCam(); }
  /* zoom by factor f, keeping the world point under (mx, my) fixed */
  function zoomAt(f, mx, my) {
    if (mx == null) { mx = R.x + R.w / 2; my = R.y + R.h / 2; }
    const wx = cam.x + (mx - R.x - R.w / 2) / cam.z, wy = cam.y + (my - R.y - R.h / 2) / cam.z;
    const nz = Math.max(zmin, Math.min(ZMAX, cam.z * f));
    cam.x = wx - (mx - R.x - R.w / 2) / nz; cam.y = wy - (my - R.y - R.h / 2) / nz; cam.z = cam.tz = nz; clampCam();
  }
  function centerOn(nx, ny, z) { cam.x = nx * WW; cam.y = ny * WH; if (z) cam.z = cam.tz = z; clampCam(); }

  /* ---------- renderer ---------- */
  const RIVALS = [
    { name: 'IronWolves', col: '#e0563a', e: 0, sp: 0.045, ph: 0.2 }, { name: 'NordStar', col: '#b678ff', e: 1, sp: 0.06, ph: 0.6 },
    { name: 'RustKings', col: '#3ddc84', e: 4, sp: 0.05, ph: 0.4 }, { name: 'Polaris', col: '#ffc93c', e: 2, sp: 0.04, ph: 0.8 },
  ];
  const BERGS = [[0.36, 0.31], [0.385, 0.57], [0.065, 0.5], [0.665, 0.63], [0.955, 0.45], [0.115, 0.72], [0.7, 0.8], [0.93, 0.86], [0.4, 0.2], [0.62, 0.75]];
  function strokePts(pts) { ctx.beginPath(); pts.forEach((p, i) => (i ? ctx.lineTo(X(p[0]), Y(p[1])) : ctx.moveTo(X(p[0]), Y(p[1])))); ctx.stroke(); }
  function pill(x, y, text, o) {
    ctx.font = (o.bold ? '700 ' : '600 ') + (o.size || 12) + 'px ' + FONT;
    const w = ctx.measureText(text).width + 16, h = (o.size || 12) + 9;
    ctx.fillStyle = o.bg || 'rgba(8,18,42,.86)'; ctx.beginPath(); ctx.roundRect(x - w / 2, y - h / 2, w, h, h / 2); ctx.fill();
    if (o.border) { ctx.strokeStyle = o.border; ctx.lineWidth = 1.5; ctx.stroke(); }
    ctx.fillStyle = o.col || '#eaf4ff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(text, x, y + 0.5);
  }
  function miniTrain(x, y, dx, dy, col, sc, glow) {
    const a = Math.atan2(dy * WH, dx * WW), flip = Math.cos(a) < 0;
    ctx.save(); ctx.translate(x, y); ctx.rotate(a); if (flip) ctx.scale(1, -1); ctx.scale(sc, sc);
    if (glow) { ctx.shadowColor = '#ffe169'; ctx.shadowBlur = 16; }
    ctx.lineWidth = 1.5; ctx.strokeStyle = '#0d1422';
    [[-27, '#3d4a63'], [-14, '#3d4a63']].forEach(([wx, c]) => { ctx.fillStyle = c; ctx.beginPath(); ctx.roundRect(wx, -6, 11.5, 9, 2.5); ctx.fill(); ctx.stroke(); ctx.fillStyle = col; ctx.fillRect(wx + 2, -4.5, 7.5, 3); });
    ctx.fillStyle = col; ctx.beginPath(); ctx.roundRect(-1, -6.5, 16, 9.5, 3); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#232e44'; ctx.fillRect(9.5, -10.5, 3.2, 5); ctx.fillRect(1, -9.5, 5, 4);
    ctx.fillStyle = '#ffd24a'; ctx.beginPath(); ctx.arc(15, -2, 1.7, 0, TAU); ctx.fill();
    ctx.shadowBlur = 0; ctx.fillStyle = '#141b29';
    [-24, -18, -11, -5, 2, 7, 12].forEach(wx => { ctx.beginPath(); ctx.arc(wx, 4, 2, 0, TAU); ctx.fill(); });
    for (let k = 0; k < 3; k++) { const ph = (t * 1.6 + k / 3) % 1; ctx.fillStyle = 'rgba(240,246,255,' + ((1 - ph) * 0.8).toFixed(2) + ')'; ctx.beginPath(); ctx.arc(10 - ph * 14, -12 - ph * 9, 2.5 + ph * 3.5, 0, TAU); ctx.fill(); }
    ctx.restore();
  }
  function portal(p, q, u) {      // tunnel mouth at point p, facing q
    const a = Math.atan2(Y(q[1]) - Y(p[1]), X(q[0]) - X(p[0]));
    ctx.save(); ctx.translate(X(p[0]), Y(p[1])); ctx.rotate(a);
    ctx.fillStyle = '#56657f'; ctx.strokeStyle = '#1c2638'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.roundRect(-4 * u, -9 * u, 10 * u, 18 * u, 4 * u); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#0a1226'; ctx.beginPath(); ctx.roundRect(0, -5.5 * u, 6 * u, 11 * u, 3 * u); ctx.fill();
    ctx.restore();
  }
  function signal(x, y, green, u) {
    const on = green || Math.sin(t * 5 + x) > 0;
    ctx.save(); ctx.shadowColor = green ? '#3dff7a' : '#ff3b2f'; ctx.shadowBlur = on ? 12 : 0;
    ctx.fillStyle = '#141b29'; ctx.beginPath(); ctx.arc(x, y, 4.6 * u, 0, TAU); ctx.fill();
    ctx.fillStyle = green ? '#3dff7a' : (on ? '#ff3b2f' : '#5a1410'); ctx.beginPath(); ctx.arc(x, y, 3.2 * u, 0, TAU); ctx.fill(); ctx.restore();
  }

  let SMALL = false, TALL = false;
  function draw(el, m, dt) {
    const cw = el.clientWidth, ch = el.clientHeight, dpr = Math.min(window.devicePixelRatio || 1, 2);
    if (!cw || !ch) return;
    if (el.width !== Math.round(cw * dpr) || el.height !== Math.round(ch * dpr)) { el.width = Math.round(cw * dpr); el.height = Math.round(ch * dpr); }
    ctx = el.getContext('2d'); ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    t += dt; last = m;
    const phone = cw <= 760 || ch <= 520, padR = cw > 900 ? 342 : (phone && cw > ch ? 274 : 0), padT = phone ? 48 : 60;
    SMALL = phone; TALL = phone && ch > cw;
    R = { x: 12, y: padT, w: cw - padR - 24, h: ch - padT - 12 };
    zmin = Math.max(R.w / WW, R.h / WH);
    // camera: smooth zoom, optional follow of the moving train
    cam.z += (cam.tz - cam.z) * Math.min(1, dt * 10);
    if (cam.follow && m.train) { cam.x += (m.train.x * WW - cam.x) * Math.min(1, dt * 4); cam.y += (m.train.y * WH - cam.y) * Math.min(1, dt * 4); }
    clampCam();
    const u = Math.max(0.72, Math.min(1.3, 0.55 + cam.z * 0.62));

    const bg = ctx.createLinearGradient(0, 0, 0, ch); bg.addColorStop(0, '#0a2a66'); bg.addColorStop(1, '#0b3f8c');
    ctx.fillStyle = bg; ctx.fillRect(0, 0, cw, ch);
    ctx.save(); ctx.beginPath(); ctx.roundRect(R.x, R.y, R.w, R.h, 16); ctx.clip();
    if (img.naturalWidth) ctx.drawImage(img, X(0), Y(0), WW * cam.z, WH * cam.z);
    else { ctx.fillStyle = '#e8f3ff'; REGIONS.forEach(r => r.fog.concat([[r.hub[0], r.hub[1], 0.08]]).forEach(f => { ctx.beginPath(); ctx.ellipse(X(f[0]), Y(f[1]), f[2] * WW * cam.z, f[2] * WW * cam.z * 0.7, 0, 0, TAU); ctx.fill(); })); }
    drawWorld(m, u);
    drawMinimap(m);
    ctx.restore();
    ctx.strokeStyle = '#5d8fe6'; ctx.lineWidth = 3; ctx.beginPath(); ctx.roundRect(R.x, R.y, R.w, R.h, 16); ctx.stroke();
  }

  function drawWorld(m, u) {
    const S = WW * cam.z;   // world width in screen px
    BERGS.forEach((b, i) => {
      const x = X(b[0] + Math.sin(t * 0.07 + i * 2.1) * 0.012), y = Y(b[1] + Math.cos(t * 0.05 + i) * 0.01), k = (9 + (i % 3) * 3) * u;
      ctx.fillStyle = 'rgba(120,200,255,.5)'; ctx.beginPath(); ctx.ellipse(x, y + k * 0.5, k * 1.3, k * 0.4, 0, 0, TAU); ctx.fill();
      ctx.fillStyle = '#f4fbff'; ctx.strokeStyle = '#2a5ea8'; ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.moveTo(x - k, y + k * 0.5); ctx.lineTo(x - k * 0.3, y - k); ctx.lineTo(x + k * 0.2, y - k * 0.4); ctx.lineTo(x + k * 0.6, y - k * 1.2); ctx.lineTo(x + k, y + k * 0.5); ctx.closePath(); ctx.fill(); ctx.stroke();
    });

    // ---- rail network
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    EDGES.forEach(e => {
      const ra = regionOf(e.a), rb = regionOf(e.b), regOk = m.unlocked[ra] && m.unlocked[rb], open = regOk && edgeOpen(m, e);
      if (!e.link && !m.unlocked[ra]) return;
      if (!e.link && BY_ID[e.b] && hidden(BY_ID[e.b], m)) return;       // secret spur not discovered yet
      ctx.save(); ctx.globalAlpha = open ? 1 : 0.55;
      if (e.style === 'ice') { ctx.strokeStyle = 'rgba(40,90,170,.55)'; ctx.lineWidth = 13 * u; strokePts(e.pts); ctx.strokeStyle = 'rgba(214,244,255,.92)'; ctx.lineWidth = 10 * u; strokePts(e.pts); }
      else if (e.style === 'viaduct') {
        ctx.strokeStyle = '#56657f'; ctx.lineWidth = 9 * u; strokePts(e.pts);
        ctx.strokeStyle = '#2c3a57'; ctx.lineWidth = 3 * u;
        e.pts.forEach((p, i) => { if (i % 2) { ctx.beginPath(); ctx.moveTo(X(p[0]), Y(p[1])); ctx.lineTo(X(p[0]), Y(p[1]) + 9 * u); ctx.stroke(); } });
      } else if (e.style === 'tunnel') { ctx.setLineDash([9 * u, 6 * u]); ctx.strokeStyle = 'rgba(12,22,52,.72)'; ctx.lineWidth = 9 * u; strokePts(e.pts); ctx.setLineDash([]); }
      else { ctx.strokeStyle = 'rgba(20,34,70,.5)'; ctx.lineWidth = 6 * u; strokePts(e.pts); }
      ctx.strokeStyle = '#1c2638'; ctx.lineWidth = 2.6 * u; strokePts(e.pts);
      ctx.setLineDash([1.6 * u, 5 * u]); ctx.strokeStyle = 'rgba(235,245,255,.85)'; ctx.lineWidth = 5 * u; ctx.lineCap = 'butt'; strokePts(e.pts); ctx.setLineDash([]); ctx.lineCap = 'round';
      ctx.restore();
      if (e.style === 'tunnel') { const n = e.pts.length; portal(e.pts[2], e.pts[4], u); portal(e.pts[n - 3], e.pts[n - 5], u); }
      if (e.link) {
        [3, e.pts.length - 4].forEach(pi => signal(X(e.pts[pi][0]), Y(e.pts[pi][1]) - 9 * u, open, u));
        if (regOk && !open) { const p = e.pts[e.pts.length >> 1]; pill(X(p[0]), Y(p[1]) - 16 * u, 'Guarded by ' + BY_ID[e.guard].name, { size: Math.max(9, 10 * u), bold: true, bg: 'rgba(90,20,120,.92)', border: '#e0c2ff' }); }
      } else if (e.need) { const p = e.pts[1]; signal(X(p[0]), Y(p[1]) - 8 * u, open, u); }
    });
    // junction switches
    Object.keys(JUNCS).forEach(id => {
      const j = JUNCS[id]; if (!m.unlocked[j.region]) return;
      const x = X(j.x), y = Y(j.y);
      ctx.fillStyle = '#232e44'; ctx.strokeStyle = '#ffd24a'; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.arc(x, y, 6 * u, 0, TAU); ctx.fill(); ctx.stroke();
      ctx.strokeStyle = '#ffd24a'; ctx.lineWidth = 1.4; ctx.beginPath(); ctx.moveTo(x - 3 * u, y + 2 * u); ctx.lineTo(x + 3 * u, y - 2 * u); ctx.moveTo(x - 3 * u, y - 2 * u); ctx.lineTo(x + 1 * u, y - 2 * u); ctx.stroke();
    });

    // ---- nodes
    const now = m.now, names = cam.z > zmin * 1.45;
    NODES.forEach(n => {
      if (!m.unlocked[n.region]) return;
      const x = X(n.x), y = Y(n.y), ty = TYPE[n.type], r = (n.type === 'boss' ? 19 : 16) * u;
      if (hidden(n, m)) { ctx.globalAlpha = 0.55; ctx.fillStyle = '#14284f'; ctx.beginPath(); ctx.arc(x, y, r * 0.7, 0, TAU); ctx.fill(); ctx.globalAlpha = 1; ctx.font = '700 ' + Math.round(r * 0.9) + 'px ' + FONT; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = '#9fe3ff'; ctx.fillText('?', x, y + 1); return; }
      const conquered = n.once && m.done[n.id], cd = m.cd[n.id] && m.cd[n.id] > now, sel = m.sel === n.id;
      if (sel) { ctx.strokeStyle = 'rgba(255,225,110,' + (0.6 + 0.4 * Math.sin(t * 6)).toFixed(2) + ')'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(x, y, r + 7 + Math.sin(t * 6) * 2, 0, TAU); ctx.stroke(); }
      ctx.save(); ctx.shadowColor = 'rgba(4,10,30,.6)'; ctx.shadowBlur = 8; ctx.shadowOffsetY = 3;
      ctx.fillStyle = conquered ? '#1f9c4c' : cd ? '#4a5568' : ty.col; ctx.beginPath();
      if (n.type === 'checkpoint') ctx.roundRect(x - r, y - r, r * 2, r * 2, r * 0.35); else ctx.arc(x, y, r, 0, TAU);
      ctx.fill(); ctx.restore();
      ctx.strokeStyle = conquered ? '#b8ffcf' : '#fff'; ctx.lineWidth = 2.2; ctx.stroke();
      ctx.font = Math.round(r * 1.05) + 'px ' + FONT; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = '#fff';
      if (conquered || !(window.Emo && window.Emo.draw(ctx, ty.icon, x, y, r * 1.45))) ctx.fillText(conquered ? '✔' : ty.icon, x, y + 1);
      if (m.job && m.job.id === n.id) { ctx.strokeStyle = '#7dffa8'; ctx.lineWidth = 4; ctx.beginPath(); ctx.arc(x, y, r + 5, -Math.PI / 2, -Math.PI / 2 + TAU * Math.max(0, Math.min(1, m.job.frac))); ctx.stroke(); }
      if (n.type === 'boss' && !conquered) pill(x, y + r + 11 * u, 'MEGA-BOSS', { size: Math.max(9, 10 * u), bold: true, bg: '#7a2ad6', border: '#e0c2ff' });
      else if (names || sel) pill(x, y + r + 10 * u, n.name, { size: Math.max(9, 10 * u), bg: 'rgba(8,18,42,.78)' });
    });

    // ---- region hubs
    REGIONS.forEach(r => {
      if (!m.unlocked[r.id]) return;
      const x = X(r.hub[0]), y = Y(r.hub[1]);
      ctx.fillStyle = '#ffc93c'; ctx.strokeStyle = '#5a3200'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(x, y, 9 * u, 0, TAU); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#5a3200'; ctx.font = '700 ' + Math.round(9 * u) + 'px ' + FONT; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('★', x, y + 0.5);
      pill(x, y - 23 * u, r.name + '  ' + r.temp + '°C', { size: Math.max(10, 12 * u), bold: true, border: m.sel === 'r:' + r.id ? '#ffe169' : 'rgba(110,160,240,.8)' });
    });

    // ---- rival clan trains
    RIVALS.forEach(rv => {
      const e = LINKS[rv.e], len = pathLen(e.pts), ph = (t * rv.sp / len + rv.ph) % 2, p = pointAt(e.pts, Math.abs(ph - 1) * len), dir = ph < 1 ? -1 : 1;
      miniTrain(X(p.x), Y(p.y), p.dx * dir, p.dy * dir, rv.col, u * 0.95);
      pill(X(p.x), Y(p.y) + 17 * u, rv.name, { size: Math.max(8, 9 * u), col: rv.col, bg: 'rgba(8,18,42,.7)' });
    });

    // ---- fog of war over locked continents
    REGIONS.forEach(r => {
      if (m.unlocked[r.id]) return;
      r.fog.forEach((f, i) => {
        for (let k = 0; k < 4; k++) {
          const a = t * (0.25 + k * 0.07) * (k % 2 ? 1 : -1) + k * 1.7 + i, rr = f[2] * S, cx = X(f[0]) + Math.cos(a) * rr * 0.3, cy = Y(f[1]) + Math.sin(a) * rr * 0.22;
          const g = ctx.createRadialGradient(cx, cy, rr * 0.08, cx, cy, rr * (0.8 + 0.1 * Math.sin(t + k)));
          g.addColorStop(0, 'rgba(240,248,255,.86)'); g.addColorStop(0.6, 'rgba(210,232,255,.58)'); g.addColorStop(1, 'rgba(210,232,255,0)');
          ctx.fillStyle = g; ctx.beginPath(); ctx.arc(cx, cy, rr, 0, TAU); ctx.fill();
        }
      });
      const x = X(r.hub[0]), y = Y(r.hub[1]);
      pill(x, y - 12 * u, 'LOCKED · ' + r.name, { size: Math.max(10, 13 * u), bold: true, bg: 'rgba(8,18,42,.9)', border: m.sel === 'r:' + r.id ? '#ffe169' : '#ff8a7a' });
      pill(x, y + 11 * u, 'Loco Lv ' + r.lvl + (r.power ? ' · Power ' + r.power.toLocaleString('en-US') : ''), { size: Math.max(9, 11 * u), col: '#ffd0c8', bg: 'rgba(8,18,42,.8)' });
    });

    // ---- the player's train
    const T = m.train, tx = X(T.x), ty2 = Y(T.y);
    { const au = window.FLEnd && window.FLEnd.aura(); if (au) { ctx.save(); ctx.globalAlpha = 0.45 + 0.2 * Math.sin(t * 3); ctx.strokeStyle = au; ctx.shadowColor = au; ctx.shadowBlur = 22 * u; ctx.lineWidth = 5 * u; ctx.beginPath(); ctx.arc(tx, ty2, 34 * u, 0, TAU); ctx.stroke(); ctx.globalAlpha *= 0.35; ctx.fillStyle = au; ctx.fill(); ctx.restore(); } }
    ctx.fillStyle = 'rgba(255,225,110,' + (0.25 + 0.15 * Math.sin(t * 4)).toFixed(2) + ')'; ctx.beginPath(); ctx.arc(tx, ty2, 26 * u, 0, TAU); ctx.fill();
    miniTrain(tx, ty2 + (T.moving ? Math.sin(t * 22) * 0.8 : 0), T.dx || 1, T.dy || 0, '#3f8fe8', u * 1.35, true);
    pill(tx, ty2 + 22 * u + Math.abs(Math.sin(t * 3)) * 3, '▲ YOU', { size: Math.max(9, 11 * u), bold: true, col: '#3a2400', bg: '#ffd24a', border: '#8a5a00' });
  }

  function drawMinimap(m) {
    const w = SMALL ? 132 : 208, h = w * WH / WW, x = SMALL ? R.x - 4 : R.x + 12, y = TALL ? R.y + 6 : R.y + R.h - h - (SMALL ? 4 : 12);
    MM = { x, y, w, h };
    ctx.save();
    ctx.fillStyle = 'rgba(8,18,42,.92)'; ctx.beginPath(); ctx.roundRect(x - 4, y - 4, w + 8, h + 8, 10); ctx.fill();
    ctx.beginPath(); ctx.roundRect(x, y, w, h, 7); ctx.clip();
    if (img.naturalWidth) ctx.drawImage(img, x, y, w, h); else { ctx.fillStyle = '#0b3f8c'; ctx.fillRect(x, y, w, h); }
    REGIONS.forEach(r => { if (!m.unlocked[r.id]) r.fog.forEach(f => { ctx.fillStyle = 'rgba(225,240,255,.8)'; ctx.beginPath(); ctx.arc(x + f[0] * w, y + f[1] * h, f[2] * w * 0.8, 0, TAU); ctx.fill(); }); });
    NODES.forEach(n => { if (!m.unlocked[n.region] || hidden(n, m)) return; ctx.fillStyle = n.once && m.done[n.id] ? '#3dff7a' : TYPE[n.type].col; ctx.fillRect(x + n.x * w - 1.5, y + n.y * h - 1.5, 3, 3); });
    const vw = R.w / cam.z / WW * w, vh = R.h / cam.z / WH * h;
    ctx.fillStyle = 'rgba(255,225,110,.14)'; ctx.strokeStyle = '#ffe169'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.rect(x + cam.x / WW * w - vw / 2, y + cam.y / WH * h - vh / 2, vw, vh); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#fff'; ctx.strokeStyle = '#1f55c0'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(x + m.train.x * w, y + m.train.y * h, 4 + Math.sin(t * 5), 0, TAU); ctx.fill(); ctx.stroke();
    ctx.restore();
    ctx.strokeStyle = '#5d8fe6'; ctx.lineWidth = 2; ctx.beginPath(); ctx.roundRect(x - 4, y - 4, w + 8, h + 8, 10); ctx.stroke();
  }

  const inView = (mx, my) => mx >= R.x && mx <= R.x + R.w && my >= R.y && my <= R.y + R.h;
  const inMini = (mx, my) => MM && mx >= MM.x && mx <= MM.x + MM.w && my >= MM.y && my <= MM.y + MM.h;
  function pick(mx, my) {
    if (!last || !inView(mx, my)) return null;
    if (inMini(mx, my)) return { kind: 'mini', x: (mx - MM.x) / MM.w, y: (my - MM.y) / MM.h };
    const u = Math.max(0.72, Math.min(1.3, 0.55 + cam.z * 0.62));
    let best = null, bd = 22 * u + 6;
    NODES.forEach(n => { if (!last.unlocked[n.region] || hidden(n, last)) return; const d = Math.hypot(mx - X(n.x), my - Y(n.y)); if (d < bd) { bd = d; best = { kind: 'node', id: n.id }; } });
    if (best) return best;
    for (const r of REGIONS) {
      if (Math.hypot(mx - X(r.hub[0]), my - (Y(r.hub[1]) - 10 * u)) < 40 * u) return { kind: 'region', id: r.id };
      if (!last.unlocked[r.id] && r.fog.some(f => Math.hypot(mx - X(f[0]), my - Y(f[1])) < f[2] * WW * cam.z * 0.7)) return { kind: 'region', id: r.id };
    }
    return null;
  }

  return {
    REGIONS, NODES, LINKS, TYPE, REG, node: id => BY_ID[id], pos, regionOf, findPath, blocker, hidden, pathLen, pointAt, draw, pick,
    cam, pan, zoomAt, centerOn, inView, inMini,
  };
})();
