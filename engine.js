'use strict';
/* THE LAST STOKER — procedural canvas engine (scene, train, portraits) */
window.Engine = (function () {
  const TAU = Math.PI * 2;
  const FONT = "'Fredoka', ui-rounded, 'SF Pro Rounded', system-ui, sans-serif";
  let cv, ctx, W = 0, H = 0, DPR = 1;
  let t = 0, dist = 0, speed = 1;
  let U = 0, cars = [], railY = 0, groundY = 0;
  const snow = [], smoke = [], sparks = [];
  let scrollX = 0, scrollT = 0, scrollMax = 0, lastInterior = null, skin = null;
  let zk = 0, focusKey = null, cam = { s: 1, fx: 0, fy: 0, px: 0, py: 0 }, VX0 = 0, VX1 = 0, VY1 = 0;
  let smokeAcc = 0;

  const rnd = i => { const s = Math.sin(i * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };
  const tri = v => { v -= Math.floor(v); return 1 - Math.abs(v * 2 - 1); };
  const lerp = (a, b, k) => a + (b - a) * k;

  /* ---------- optional bitmap sprites (fall back to procedural art when a file is missing) ---------- */
  const SPRITE_SRC = {
    engine: 'assets/loco.webp', greenhouse: 'assets/greenhouse.webp', workshop: 'assets/workshop.webp',
    turret: 'assets/turret.webp', barracks: 'assets/barracks.webp', lab: 'assets/lab.webp',
    medbay: 'assets/medbay.webp', reactor: 'assets/reactor.webp', vault: 'assets/vault.webp', artillery: 'assets/artillery.webp',
    restaurant: 'assets/restaurant.webp', gym: 'assets/gym.webp', casino: 'assets/casino.webp', spa: 'assets/spa.webp', cinema: 'assets/cinema.webp', dredger: 'assets/dredger.webp', ranch: 'assets/ranch.webp', brig: 'assets/brig.webp', engine_t1: 'assets/loco_t1.webp', engine_t2: 'assets/loco_t2.webp', engine_t3: 'assets/loco_t3.webp',
    wheel: 'assets/wheel.png', bgBack: 'assets/bg_back.jpg', bgMid: 'assets/bg_mid.webp', chest: 'assets/ico_chest.png',
    enemyTrain: 'assets/enemy_train.webp', enemyBeast: 'assets/enemy_beast.webp', enemyDread: 'assets/enemy_dread.webp',
  };
  // w: sprite width in wagon units, base: underframe bottom above the rail (normalized)
  const SPRITE_CFG = {
    engine: { w: 1.63, base: 14 }, greenhouse: { w: 1.5, base: 11 }, workshop: { w: 1.5, base: 11 },
    turret: { w: 1.5, base: 11 }, barracks: { w: 1.5, base: 11 }, lab: { w: 1.5, base: 11 },
    medbay: { w: 1.5, base: 11 }, reactor: { w: 1.5, base: 11 }, vault: { w: 1.5, base: 11 }, artillery: { w: 1.5, base: 11 },
    restaurant: { w: 1.5, base: 11 }, gym: { w: 1.5, base: 11 }, casino: { w: 1.5, base: 11 }, spa: { w: 1.5, base: 11 }, cinema: { w: 1.5, base: 11 }, dredger: { w: 1.5, base: 11 }, ranch: { w: 1.5, base: 11 }, brig: { w: 1.5, base: 11 },
  };
  const PORTRAIT_KEYS = ['kael', 'mira', 'bram', 'juno', 'sable', 'torvald', 'nyx', 'ignis', 'pike', 'dara', 'vex', 'olga', 'finn', 'rhea', 'orin', 'vala', 'commander',
    'enemy_raider', 'enemy_wolf', 'enemy_yeti', 'enemy_wraith'];
  const SPR = {}, PIMG = {}, LAZY = {};
  /* pictures that only some players need (legendary locomotives, region backgrounds) load on first use */
  const LAZY_SRC = { engine_l1: 'assets/loco_l1.webp', engine_l2: 'assets/loco_l2.webp', engine_l3: 'assets/loco_l3.webp', engine_l4: 'assets/loco_l4.webp', engine_l5: 'assets/loco_l5.webp', engine_l6: 'assets/loco_l6.webp', engine_l7: 'assets/loco_l7.webp', engine_l8: 'assets/loco_l8.webp' };
  function lazySpr(k) { if (SPR[k] || LAZY[k]) return; LAZY[k] = 1; const im = new Image(); im.onload = () => { if (im.naturalWidth) SPR[k] = { im, ar: im.naturalWidth / im.naturalHeight }; }; im.src = LAZY_SRC[k] || 'assets/' + k + '.jpg'; }
  let onAsset = null, assetTimer = 0;
  const sprH = type => SPRITE_CFG[type].w / SPR[type].ar;
  function assetReady() { clearTimeout(assetTimer); assetTimer = setTimeout(() => { if (onAsset) onAsset(); }, 80); }
  function loadSprites() {
    Object.keys(SPRITE_SRC).forEach(k => {
      const im = new Image();
      im.onload = () => { if (im.naturalWidth) { SPR[k] = { im, ar: im.naturalWidth / im.naturalHeight }; assetReady(); } };
      im.src = SPRITE_SRC[k];
    });
    PORTRAIT_KEYS.forEach(k => {
      const im = new Image();
      im.onload = () => { if (im.naturalWidth) { PIMG[k] = im; assetReady(); } };
      im.src = 'assets/p_' + k + '.jpg';
    });
  }
  function drawCover(el, im) {
    const c = el.getContext('2d'), s = Math.min(im.naturalWidth, im.naturalHeight);
    c.clearRect(0, 0, el.width, el.height);
    c.drawImage(im, (im.naturalWidth - s) / 2, (im.naturalHeight - s) / 2, s, s, 0, 0, el.width, el.height);
  }
  function drawTiled(im, par, bottom, h, x0, x1) {
    if (x0 === undefined) { x0 = 0; x1 = W; }
    const w = Math.ceil(h * im.naturalWidth / im.naturalHeight), off = dist * par;
    for (let i = Math.floor((x0 - off) / w) - 1, x = i * w + off; x < x1; i++, x += w) {
      if (x + w < x0) continue;
      if (((i % 2) + 2) % 2) { ctx.save(); ctx.translate(x + w, bottom - h); ctx.scale(-1, 1); ctx.drawImage(im, -1, 0, w + 2, h); ctx.restore(); }
      else ctx.drawImage(im, x - 1, bottom - h, w + 2, h);
    }
  }

  /* ---------- drawing helpers (operate on current ctx) ---------- */
  function rr(x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }
  function circle(x, y, r) { ctx.beginPath(); ctx.arc(x, y, Math.max(0.01, r), 0, TAU); ctx.fill(); }
  function line(x1, y1, x2, y2) { ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke(); }
  function lin(x1, y1, x2, y2, a, b) { const g = ctx.createLinearGradient(x1, y1, x2, y2); g.addColorStop(0, a); g.addColorStop(1, b); return g; }
  function rad(x, y, r0, r1, a, b) { const g = ctx.createRadialGradient(x, y, r0, x, y, r1); g.addColorStop(0, a); g.addColorStop(1, b); return g; }
  const OUT = '#0d1422';
  function outline(w) { ctx.strokeStyle = OUT; ctx.lineWidth = w || 1.6; ctx.stroke(); }

  /* ---------- setup ---------- */
  function init(canvas, cb) {
    onAsset = cb || null;
    cv = canvas; ctx = cv.getContext('2d');
    resize();
    loadSprites();
    window.addEventListener('resize', resize);
    for (let i = 0; i < 170; i++) snow.push({ x: Math.random() * W, y: Math.random() * H, z: 0.3 + Math.random() * 0.7, p: Math.random() * 6 });
  }
  function resize() {
    DPR = Math.min(window.devicePixelRatio || 1, 2);
    W = window.innerWidth; H = window.innerHeight;
    cv.width = Math.round(W * DPR); cv.height = Math.round(H * DPR);
    measure();
  }
  /* free area for the train. Desktop keeps the fixed HUD margins; on phones the HUD is measured from the DOM. */
  let INS = { small: false, portrait: false, top: 128, bot: 182, L: 185, side: 470, pr: 350 };
  function measure() {
    const q = id => { const el = document.getElementById(id); return el ? el.getBoundingClientRect() : null; };
    const small = W <= 760 || H <= 520, tb = q('topbar'), sb = q('sidebar'), bb = q('bottombar'), root = document.documentElement.style;
    if (!small || !tb || !sb || !bb) { INS = { small: false, portrait: false, top: 128, bot: Math.max(182, H * 0.25), L: Math.min(185, W * 0.14), side: 470, pr: 350 }; root.removeProperty('--hud-top'); root.removeProperty('--tb-bottom'); return; }
    root.setProperty('--tb-bottom', Math.round(tb.bottom) + 'px');
    const wide = sb.width > W * 0.6, hudTop = wide ? sb.bottom : tb.bottom;
    root.setProperty('--hud-top', Math.round(hudTop) + 'px');
    root.setProperty('--bb-h', Math.round(H - bb.top) + 'px');
    INS = { small: true, portrait: H > W, top: hudTop + 44, bot: (H - bb.top) + (H > W ? 84 : 50), L: wide ? 10 : sb.right + 30, side: wide ? 0 : sb.bottom, pr: H > W ? 0 : 300 };
  }
  setInterval(() => { if (INS.small) measure(); }, 700);

  /* ---------- layout ---------- */
  function doLayout(view, dt) {
    const list = view.wagons.map((w, i) => ({
      kind: 'wagon', key: i, type: w.type, level: w.level, canUp: w.canUpgrade, jug: !!w.jug,
      spr: (SPRITE_CFG[w.type] && ((w.type === 'engine' && view.locoSkin && SPR[view.locoSkin]) || (w.type === 'engine' && view.locoTier && SPR['engine_t' + view.locoTier]) || SPR[w.type])) || null,
      w: SPRITE_CFG[w.type] && SPR[w.type] ? SPRITE_CFG[w.type].w * (w.type === 'engine' && ((view.locoSkin && SPR[view.locoSkin]) || (view.locoTier && SPR['engine_t' + view.locoTier])) ? 1.1 : 1) : (w.type === 'engine' ? 1.4 : 1),
    }));
    if (view.showSlot) list.push({ kind: 'slot', key: 'slot', type: 'slot', w: 0.66 });
    const GAP = 0.045;
    const units = list.reduce((a, c) => a + c.w, 0) + GAP * (list.length - 1);
    const R = W - 26;
    railY = Math.round(H - INS.bot);
    groundY = railY - 46;
    const hU = Math.max(70, (railY - INS.top) / 1.22), fit = l => Math.min(300, (R - l) / units, hU);
    // a short train is fitted to the screen; a long one keeps a readable size and becomes scrollable
    let L = 24, target = fit(L);
    if (railY - target * 1.3 < INS.side) { L = INS.L; target = fit(L); }
    const minU = Math.min(hU, INS.small ? (INS.portrait ? 112 : 150) : 180);
    if (target < minU) { target = minU; L = INS.L; }
    target = Math.max(60, target);
    U = U ? lerp(U, target, Math.min(1, dt * 6)) : target;
    if (Math.abs(U - target) < 0.3) U = target;
    const total = units * U, avail = R - L;
    scrollMax = Math.max(0, total - avail);
    scrollT = Math.max(0, Math.min(scrollMax, scrollT));
    scrollX = lerp(scrollX, scrollT, Math.min(1, dt * 10));
    if (Math.abs(scrollX - scrollT) < 0.5) scrollX = scrollT;
    let x = scrollMax > 0 ? L - scrollX : L + (avail - total) / 2;
    for (const c of list) { c.x = x; c.pw = c.w * U; x += c.pw + GAP * U; }
    cars = list;
  }
  function scrollBy(dx, instant) {
    scrollT = Math.max(0, Math.min(scrollMax, scrollT + dx));
    if (instant) scrollX = scrollT;
  }
  const scrollInfo = () => ({ x: scrollT, max: scrollMax });
  const scrollToEnd = () => { scrollT = 1e9; };
  function scrollToCar(key) {
    const c = cars.find(k => k.key === key);
    if (c) scrollT = Math.max(0, Math.min(scrollMax, scrollT + c.x + c.pw / 2 - W / 2));
  }
  function carTop(c) {
    if (c.spr) return railY - U * (sprH(c.type) + SPRITE_CFG[c.type].base / 100);
    return railY - U * (c.type === 'turret' ? 1.22 : c.type === 'engine' ? 1.03 : 0.97);
  }
  const toWorld = (mx, my) => ({ x: (mx - cam.px) / cam.s + cam.fx, y: (my - cam.py) / cam.s + cam.fy });
  const toScreen = (x, y) => ({ x: (x - cam.fx) * cam.s + cam.px, y: (y - cam.fy) * cam.s + cam.py });
  function hitTest(mx, my) {
    const p = toWorld(mx, my);
    for (const c of cars) {
      if (p.x >= c.x && p.x <= c.x + c.pw && p.y >= carTop(c) && p.y <= railY + 6) return c.key;
    }
    return null;
  }
  /* interior hotspots in normalized wagon space (feet of the 2 hero slots + the station) */
  function hotN(c) {
    if (c.spr) {
      const Wn = c.w * 100, Hn = sprH(c.type) * 100, by = -SPRITE_CFG[c.type].base;
      if (c.type === 'engine') return { slots: [{ x: 0.2 * Wn, y: by - 3 }, { x: 0.9 * Wn, y: by - 3 }], station: { x: 0.55 * Wn, y: by - 0.4 * Hn } };
      return { slots: [{ x: 0.165 * Wn, y: by - 14 }, { x: 0.835 * Wn, y: by - 14 }], station: { x: 0.5 * Wn, y: by - 40 } };
    }
    if (c.type === 'engine') return { slots: [{ x: 22, y: -27 }, { x: 126, y: -27 }], station: { x: 80, y: -43 } };
    return { slots: [{ x: 30, y: -31 }, { x: 70, y: -31 }], station: { x: 50, y: -56 } };
  }
  /* what is under the pointer: a hero slot / station of the zoomed wagon, or a wagon */
  function pick(mx, my) {
    const p = toWorld(mx, my), s = U / 100;
    const fc = zk > 0.6 ? cars.find(c => c.key === focusKey && c.kind === 'wagon' && lastInterior && lastInterior[c.key]) : null;
    if (fc) {
      const h = hotN(fc);
      for (let i = 0; i < 2; i++) {
        if (Math.hypot(p.x - (fc.x + h.slots[i].x * s), p.y - (railY + (h.slots[i].y - 12) * s)) < 13 * s) return { kind: 'slot', key: fc.key, i };
      }
      if (Math.hypot(p.x - (fc.x + h.station.x * s), p.y - (railY + h.station.y * s)) < 13 * s) return { kind: 'station', key: fc.key };
    }
    const k = hitTest(mx, my);
    return k === null ? null : { kind: 'car', key: k };
  }
  function anchor(key) {
    const c = cars.find(k => k.key === key);
    if (!c) return { x: W / 2, y: H / 2 };
    return toScreen(c.x + c.pw / 2, carTop(c) + U * 0.2);
  }
  function burst(x, y) {
    for (let i = 0; i < 34; i++) {
      const a = Math.random() * TAU, v = 90 + Math.random() * 320;
      sparks.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 140, life: 0, max: 0.5 + Math.random() * 0.6, hot: Math.random() < 0.5 });
    }
  }
  function drawSparks(dt) {
    for (let i = sparks.length - 1; i >= 0; i--) {
      const p = sparks[i];
      p.life += dt;
      if (p.life >= p.max) { sparks.splice(i, 1); continue; }
      p.vy += 620 * dt; p.x += p.vx * dt; p.y += p.vy * dt;
      const k = 1 - p.life / p.max;
      ctx.fillStyle = p.hot ? 'rgba(255,240,150,' + k.toFixed(2) + ')' : 'rgba(255,150,40,' + k.toFixed(2) + ')';
      ctx.fillRect(p.x - 2, p.y - 2, 4 * k + 1.5, 4 * k + 1.5);
    }
  }

  /* ---------- scenery ---------- */
  function drawSky() {
    const g = ctx.createLinearGradient(0, 0, 0, groundY);
    g.addColorStop(0, '#0b1d4d'); g.addColorStop(0.45, '#1f55a8'); g.addColorStop(0.82, '#63a4e8'); g.addColorStop(1, '#d3eaff');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, groundY + 4);
    for (let i = 0; i < 70; i++) {
      const a = 0.3 + 0.35 * Math.sin(t * 1.5 + i * 2.1);
      ctx.fillStyle = 'rgba(255,255,255,' + a.toFixed(2) + ')';
      ctx.fillRect(rnd(i) * W, rnd(i + 99) * groundY * 0.55, 1.7, 1.7);
    }
    // moon
    ctx.save();
    ctx.shadowColor = 'rgba(220,240,255,.9)'; ctx.shadowBlur = 40;
    ctx.fillStyle = '#f2f8ff'; circle(W * 0.68, groundY * 0.2, 22);
    ctx.restore();
    ctx.fillStyle = 'rgba(160,190,230,.5)'; circle(W * 0.68 - 6, groundY * 0.2 - 4, 5); circle(W * 0.68 + 8, groundY * 0.2 + 7, 3);
    // aurora ribbons
    for (let k = 0; k < 2; k++) {
      const base = groundY * (0.2 + 0.11 * k);
      ctx.beginPath(); ctx.moveTo(0, base);
      for (let x = 0; x <= W + 24; x += 24) ctx.lineTo(x, base + Math.sin(x / 260 + t * 0.25 + k * 2) * 26 + Math.sin(x / 90 + t * 0.4) * 8);
      for (let x = W + 24; x >= 0; x -= 24) ctx.lineTo(x, base + 80 + Math.sin(x / 300 + t * 0.2 + k) * 30);
      ctx.closePath();
      const ag = ctx.createLinearGradient(0, base - 30, 0, base + 120);
      ag.addColorStop(0, 'rgba(120,255,210,0)');
      ag.addColorStop(0.4, k ? 'rgba(150,130,255,.17)' : 'rgba(110,255,200,.2)');
      ag.addColorStop(1, 'rgba(120,255,210,0)');
      ctx.fillStyle = ag; ctx.fill();
    }
  }
  function drawRidge(amp, par, seed, c1, c2) {
    const off = dist * par, base = groundY;
    ctx.beginPath(); ctx.moveTo(0, base + 3);
    for (let x = 0; x <= W + 10; x += 10) {
      const wx = x - off;
      const h = 0.55 * tri(wx / 620 + seed) + 0.3 * tri(wx / 233 + seed * 2.3) + 0.15 * tri(wx / 97 + seed * 5.1);
      ctx.lineTo(x, base - h * amp);
    }
    ctx.lineTo(W + 10, base + 3); ctx.closePath();
    ctx.fillStyle = lin(0, base - amp, 0, base, c1, c2); ctx.fill();
  }
  function drawViaduct() {
    const sp = 120, pw = 14, off = dist * 0.1;
    const deckY = groundY - Math.min(150, groundY * 0.34);
    const r = (sp - 2 * pw) / 2;
    const i0 = Math.floor(-off / sp) - 1, i1 = Math.ceil((W - off) / sp) + 1;
    ctx.fillStyle = 'rgba(86,120,184,.62)';
    for (let i = i0; i <= i1; i++) {
      if (((i % 26) + 26) % 26 >= 16) continue;
      const x = i * sp + off;
      ctx.beginPath();
      ctx.moveTo(x, deckY); ctx.lineTo(x + sp + 0.5, deckY); ctx.lineTo(x + sp + 0.5, groundY + 2);
      ctx.lineTo(x + sp - pw, groundY + 2); ctx.lineTo(x + sp - pw, deckY + 18 + r);
      ctx.arc(x + sp / 2, deckY + 18 + r, r, 0, Math.PI, true);
      ctx.lineTo(x + pw, groundY + 2); ctx.lineTo(x, groundY + 2); ctx.closePath(); ctx.fill();
      ctx.fillStyle = 'rgba(235,245,255,.75)'; ctx.fillRect(x, deckY - 4, sp + 0.5, 4);
      ctx.fillStyle = 'rgba(60,90,150,.7)'; ctx.fillRect(x, deckY, sp + 0.5, 3);
      ctx.fillStyle = 'rgba(86,120,184,.62)';
    }
  }
  function drawPine(x, y, h) {
    ctx.fillStyle = '#3b2a20'; ctx.fillRect(x - h * 0.04, y - h * 0.15, h * 0.08, h * 0.15);
    for (let k = 0; k < 3; k++) {
      const w = h * (0.4 - 0.1 * k), ty = y - h * 0.12 - h * 0.25 * k;
      ctx.fillStyle = '#1d5b68';
      ctx.beginPath(); ctx.moveTo(x - w, ty); ctx.lineTo(x + w, ty); ctx.lineTo(x, ty - h * 0.42); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#eef7ff';
      ctx.beginPath(); ctx.moveTo(x - w * 0.55, ty - h * 0.19); ctx.lineTo(x + w * 0.55, ty - h * 0.19); ctx.lineTo(x, ty - h * 0.42); ctx.closePath(); ctx.fill();
    }
  }
  function drawGround() {
    if (SPR.bgBack) return;
    const g = ctx.createLinearGradient(0, groundY, 0, H);
    g.addColorStop(0, '#f2f8ff'); g.addColorStop(0.25, '#c5dcf5'); g.addColorStop(1, '#6e97cc');
    ctx.fillStyle = g; ctx.fillRect(0, groundY, W, H - groundY);
    const off = dist * 0.25;
    ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.moveTo(0, groundY + 12);
    for (let x = 0; x <= W + 12; x += 12) ctx.lineTo(x, groundY - 5 - 8 * Math.sin((x - off) / 140) - 4 * Math.sin((x - off) / 53));
    ctx.lineTo(W + 12, groundY + 12); ctx.closePath(); ctx.fill();
    if (SPR.bgBack) return;
    // pines
    const sp = 90, to = dist * 0.3;
    for (let i = Math.floor(-to / sp) - 1; i <= Math.ceil((W - to) / sp) + 1; i++) {
      if (rnd(i) > 0.42) continue;
      drawPine(i * sp + to + rnd(i + 5) * 50, groundY + 6 + rnd(i + 3) * 12, 36 + rnd(i + 9) * 44);
    }
  }
  let BANK = null;   // colour of the ground under the rails (per region)
  function drawTrack() {
    const x0 = VX0 - 2, w = VX1 - VX0 + 4, yb = Math.max(H, VY1) + 2;
    ctx.fillStyle = '#4a5f85'; ctx.fillRect(x0, railY + 2, w, 12);
    ctx.fillStyle = '#2c3a57';
    const sp = 22, off = dist % sp;
    for (let x = Math.floor((x0 - off) / sp) * sp + off; x < x0 + w + sp; x += sp) ctx.fillRect(x, railY + 3, 9, 8);
    ctx.fillStyle = '#1c2638'; ctx.fillRect(x0, railY, w, 4);
    ctx.fillStyle = '#c3d5ef'; ctx.fillRect(x0, railY, w, 1.5);
    // foreground snow bank
    ctx.fillStyle = lin(0, railY + 12, 0, H, BANK ? BANK[0] : '#eef6ff', BANK ? BANK[1] : '#86abd9');
    ctx.beginPath(); ctx.moveTo(x0, yb);
    for (let x = x0; x <= x0 + w + 16; x += 16) ctx.lineTo(x, railY + 15 + 3 * Math.sin((x - dist) / 60) + 2 * Math.sin((x - dist) / 23));
    ctx.lineTo(x0 + w + 16, yb); ctx.closePath(); ctx.fill();
    // speed streaks
    ctx.strokeStyle = 'rgba(255,255,255,.55)'; ctx.lineWidth = 2; ctx.lineCap = 'round';
    for (let i = 0; i < 16; i++) {
      const y = railY + 26 + rnd(i) * (H - railY - 30);
      const x = ((rnd(i + 40) * W * 2 + dist * (1.2 + rnd(i))) % (W + 300)) - 150;
      line(x, y, x + 20 + 70 * speed, y);
    }
  }

  /* ---------- particles ---------- */
  let smokeScroll = 0;
  function drawSmoke(dt) {
    if (smokeScroll !== scrollX) { const ds = scrollX - smokeScroll; smoke.forEach(p => { p.x -= ds; }); smokeScroll = scrollX; }
    const eng = cars.find(c => c.type === 'engine');
    if (eng) {
      const s = U / 100;
      smokeAcc += dt * (5 + 26 * speed);
      while (smokeAcc > 1 && smoke.length < 220) {
        smokeAcc -= 1;
        smoke.push({
          x: eng.x + (eng.spr ? eng.pw * 0.325 : 32 * s) + (Math.random() - 0.5) * 6 * s, y: eng.spr ? carTop(eng) + 4 : railY - 90 * s,
          vx: 30 + Math.random() * 30 + speed * 150, vy: -(55 + Math.random() * 35),
          life: 0, max: 1.5 + Math.random() * 1.1, r: U * 0.05,
        });
      }
      if (smokeAcc > 1) smokeAcc = 0;
    }
    for (let i = smoke.length - 1; i >= 0; i--) {
      const p = smoke[i];
      p.life += dt;
      if (p.life >= p.max) { smoke.splice(i, 1); continue; }
      p.x += p.vx * dt; p.y += p.vy * dt; p.vy *= (1 - Math.min(1, dt * 0.9)); p.r += U * 0.1 * dt;
      const k = p.life / p.max, sh = Math.round(120 + 115 * Math.min(1, k * 3));
      ctx.fillStyle = 'rgba(' + sh + ',' + (sh + 8) + ',' + Math.min(255, sh + 22) + ',' + ((1 - k) * 0.6).toFixed(3) + ')';
      circle(p.x, p.y, p.r);
    }
  }
  function drawSnow(dt, frozen) {
    const n = frozen ? snow.length : Math.round(snow.length * 0.7);
    for (let i = 0; i < n; i++) {
      const f = snow[i];
      f.x += (30 + speed * 330 + (frozen ? 120 : 0)) * f.z * dt + Math.sin(t * 2 + f.p) * 12 * dt;
      f.y += (40 + 55 * f.z) * dt;
      if (f.x > W + 10) f.x = -10;
      if (f.y > H + 10) { f.y = -10; f.x = Math.random() * W; }
      ctx.fillStyle = 'rgba(255,255,255,' + (0.45 + 0.5 * f.z).toFixed(2) + ')';
      circle(f.x, f.y, 1 + 2.1 * f.z);
    }
  }

  /* ---------- train parts (normalized: 100 units = one wagon length, origin on rail) ---------- */
  function wheel(cx, cy, r, nd, big) {
    const a = -nd / r, n = big ? 8 : 5;
    if (SPR.wheel) {
      ctx.save(); ctx.translate(cx, cy); ctx.rotate(a);
      ctx.drawImage(SPR.wheel.im, -r, -r, r * 2, r * 2);
      ctx.restore();
      return;
    }
    ctx.fillStyle = '#141b29'; circle(cx, cy, r);
    ctx.fillStyle = big ? '#c2452a' : '#44536e'; circle(cx, cy, r * 0.78);
    ctx.strokeStyle = '#141b29'; ctx.lineWidth = r * 0.16; ctx.lineCap = 'butt';
    for (let k = 0; k < n; k++) {
      const b = a + k * TAU / n;
      line(cx, cy, cx + Math.cos(b) * r * 0.76, cy + Math.sin(b) * r * 0.76);
    }
    ctx.fillStyle = '#d6e2f5'; circle(cx, cy, r * 0.22);
  }
  function bogie(cx, nd) {
    ctx.fillStyle = '#2a3548'; rr(cx - 17, -13, 34, 6, 2); ctx.fill();
    wheel(cx - 9, -7.5, 7.5, nd); wheel(cx + 9, -7.5, 7.5, nd);
  }
  function person(x, y, s, o, ph) {
    const b = Math.sin(t * 3 + ph) * 0.5;
    ctx.fillStyle = '#1f2636';
    ctx.fillRect(x - 3 * s, y - 6 * s, 2.4 * s, 6 * s); ctx.fillRect(x + 0.6 * s, y - 6 * s, 2.4 * s, 6 * s);
    ctx.fillStyle = o.coat; rr(x - 4.2 * s, y - 16 * s + b, 8.4 * s, 10.5 * s, 2 * s); ctx.fill();
    const sw = Math.sin(t * (o.fast ? 11 : 2.5) + ph) * (o.fast ? 3.2 : 1.4) * s;
    ctx.strokeStyle = o.coat; ctx.lineWidth = 2.2 * s; ctx.lineCap = 'round';
    line(x + 3.4 * s, y - 14 * s + b, x + 7 * s, y - 10.5 * s + b + sw);
    if (o.fast) { ctx.strokeStyle = '#3b3f4a'; ctx.lineWidth = 1.4 * s; line(x + 7 * s, y - 10.5 * s + b + sw, x + 10 * s, y - 14 * s + b + sw); ctx.fillStyle = '#6b7280'; ctx.fillRect(x + 8.6 * s, y - 16.5 * s + b + sw, 3.4 * s, 2.6 * s); }
    ctx.fillStyle = o.skin || '#f0c49a'; circle(x, y - 19.5 * s + b, 3.4 * s);
    ctx.fillStyle = o.hat || o.hair || '#3a2a1c';
    ctx.beginPath(); ctx.arc(x, y - 20.2 * s + b, 3.7 * s, Math.PI, 0); ctx.fill();
    if (o.hat) ctx.fillRect(x - 4.6 * s, y - 20.7 * s + b, 9.2 * s, 1.1 * s);
  }
  function gear(cx, cy, r, a) {
    ctx.save(); ctx.translate(cx, cy); ctx.rotate(a);
    ctx.fillStyle = '#5c4a3c';
    for (let k = 0; k < 8; k++) { ctx.rotate(TAU / 8); ctx.fillRect(-r * 0.2, -r * 1.25, r * 0.4, r * 0.5); }
    circle(0, 0, r); ctx.fillStyle = '#2e241c'; circle(0, 0, r * 0.38);
    ctx.restore();
  }

  const SHELL = {
    greenhouse: { a: '#3f8fe8', b: '#1f4f9e', roof: '#22324f', in1: '#d2ff8f', in2: '#1e9a3c' },
    workshop: { a: '#e0563a', b: '#8f2a1c', roof: '#3a2222', in1: '#ffe590', in2: '#b55a16' },
    turret: { a: '#667894', b: '#34405a', roof: '#222b3d', in1: '#ffa285', in2: '#6a1c22' },
    barracks: { a: '#a07a42', b: '#5a3f1e', roof: '#2e2416', in1: '#fff2b8', in2: '#b07a2a' },
    lab: { a: '#7a5bd6', b: '#3f2a8f', roof: '#221a44', in1: '#b0f8ff', in2: '#0f5a8a' },
  };

  const INTERIOR = {
    greenhouse() {
      ctx.fillStyle = 'rgba(245,255,205,.2)';
      [[18, 44], [56, 82]].forEach(([a, b]) => { ctx.beginPath(); ctx.moveTo(a, -73); ctx.lineTo(b, -73); ctx.lineTo(b + 8, -31); ctx.lineTo(a - 8, -31); ctx.closePath(); ctx.fill(); });
      ctx.fillStyle = '#fdffe6'; rr(18, -77, 26, 3.4, 1.6); ctx.fill(); rr(56, -77, 26, 3.4, 1.6); ctx.fill();
      ctx.fillStyle = '#2c6a35'; ctx.fillRect(9, -58, 82, 2);
      for (let i = 0; i < 8; i++) {
        const x = 14 + i * 10.4, sw = Math.sin(t * 2 + i) * 0.6;
        ctx.fillStyle = '#7a4a22'; ctx.fillRect(x - 2.4, -61, 4.8, 3);
        ctx.fillStyle = i % 2 ? '#56c653' : '#8be36f'; circle(x + sw, -63.5, 3.2); circle(x - 2 + sw, -62.5, 2.2);
        if (i % 3 === 0) { ctx.fillStyle = '#ff5a4a'; circle(x + 1.5, -63, 1.3); }
      }
      ctx.fillStyle = '#6b4423'; rr(27, -41, 46, 10, 2); ctx.fill();
      ctx.fillStyle = '#3d2410'; ctx.fillRect(27, -41, 46, 2.6);
      const sw = Math.sin(t * 1.6) * 0.5;
      ctx.fillStyle = '#4fc24f'; circle(34 + sw, -45, 5.2); ctx.fillStyle = '#8be36f'; circle(34 + sw, -45.5, 3.3);
      ctx.fillStyle = '#3aa845'; circle(44 - sw, -46.5, 4.6); circle(40, -44, 3);
      ctx.fillStyle = '#ff4d3d'; circle(50, -44.5, 3.1); circle(54.5, -46.5, 2.7); ctx.fillStyle = '#ff7b6b'; circle(49.2, -45.4, 1);
      ctx.fillStyle = '#ff9a2a';
      [60, 64, 68].forEach(x => { ctx.beginPath(); ctx.moveTo(x - 1.6, -41); ctx.lineTo(x + 1.6, -41); ctx.lineTo(x, -48); ctx.closePath(); ctx.fill(); });
      ctx.fillStyle = '#3aa845'; [60, 64, 68].forEach(x => circle(x + sw, -49.5, 1.9));
      person(18, -31, 1.15, { coat: '#3d6fd1', hat: '#e7c33a', skin: '#f2c79e' }, 0);
      person(82, -31, 1.15, { coat: '#d1863d', hat: '#f0d24a', skin: '#e0a877' }, 2);
    },
    workshop() {
      const flick = 0.7 + 0.3 * Math.sin(t * 14);
      ctx.fillStyle = '#2f2420'; ctx.fillRect(17, -78, 6, 18);
      ctx.fillStyle = '#3a2a25'; rr(11, -62, 18, 31, 2); ctx.fill();
      ctx.save(); ctx.shadowColor = '#ff8a1f'; ctx.shadowBlur = 16;
      ctx.fillStyle = 'rgb(255,' + Math.round(140 + 70 * flick) + ',40)'; rr(14, -50, 12, 13, 2); ctx.fill(); ctx.restore();
      gear(63, -64, 6.5, t * 1.5); gear(74, -59, 4.6, -t * 2.1);
      ctx.fillStyle = '#5a3a22'; ctx.fillRect(40, -41, 26, 3); ctx.fillRect(42, -38, 2.5, 7); ctx.fillRect(61.5, -38, 2.5, 7);
      ctx.fillStyle = '#2b3140';
      ctx.beginPath(); ctx.moveTo(46, -48); ctx.lineTo(60, -48); ctx.lineTo(58, -45); ctx.lineTo(56, -41); ctx.lineTo(50, -41); ctx.lineTo(48, -45); ctx.closePath(); ctx.fill();
      for (let r = 0; r < 3; r++) for (let k = 0; k < 3 - r; k++) {
        ctx.fillStyle = '#c3d0e4'; rr(70 + k * 6.6 + r * 3.3, -35 - r * 4, 6, 3.4, 1); ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,.6)'; ctx.fillRect(70.6 + k * 6.6 + r * 3.3, -34.6 - r * 4, 4.6, 0.8);
      }
      for (let k = 0; k < 6; k++) {
        const ph = (t * 2.2 + k * 0.17) % 1;
        ctx.fillStyle = 'rgba(255,235,130,' + (1 - ph).toFixed(2) + ')';
        ctx.fillRect(53 + Math.cos(k * 2.1) * ph * 12, -49 - Math.abs(Math.sin(k * 1.3 + 1)) * ph * 12 + ph * ph * 9, 1.4, 1.4);
      }
      person(38, -31, 1.15, { coat: '#8a4b2a', hat: '#3b3b44', skin: '#f0c090', fast: true }, 1);
    },
    turret() {
      for (let i = 0; i < 10; i++) {
        const x = 13 + i * 4.3;
        ctx.fillStyle = '#e8b93a'; rr(x, -47, 2.9, 14, 1.3); ctx.fill();
        ctx.fillStyle = '#b5722a'; ctx.fillRect(x, -35.5, 2.9, 2.2);
      }
      ctx.fillStyle = '#2a2f3d'; ctx.fillRect(11, -33.5, 46, 2.5);
      ctx.strokeStyle = '#2a2f3d'; ctx.lineWidth = 1.4; ctx.lineCap = 'butt';
      line(62, -78, 62, -31); line(69, -78, 69, -31);
      for (let y = -72; y < -32; y += 7) line(62, y, 69, y);
      const blink = Math.sin(t * 6) > 0;
      ctx.fillStyle = blink ? '#ff3b2f' : '#6a1c1c'; circle(20, -70, 2.4);
      if (blink) { ctx.fillStyle = 'rgba(255,60,50,.25)'; circle(20, -70, 6); }
      person(81, -31, 1.15, { coat: '#4d6b3a', hat: '#39502b', skin: '#eab892' }, 0);
    },
    barracks() {
      const cols = ['#c9463a', '#3f7fd1', '#4c9a57', '#b88a2e'];
      [13, 61].forEach((bx, bi) => {
        ctx.fillStyle = '#4a341d'; ctx.fillRect(bx, -70, 2, 39); ctx.fillRect(bx + 26, -70, 2, 39);
        [-56, -38].forEach((by, k) => {
          ctx.fillStyle = '#4a341d'; ctx.fillRect(bx, by, 28, 2.5);
          const br = Math.sin(t * 1.4 + bi * 2 + k) * 0.5;
          ctx.fillStyle = cols[bi * 2 + k]; rr(bx + 8, by - 5.5 - br, 18, 5.5 + br, 2); ctx.fill();
          ctx.fillStyle = '#f4f1e6'; rr(bx + 2.5, by - 3.6, 7, 3.4, 1.5); ctx.fill();
          ctx.fillStyle = '#eab892'; circle(bx + 6.5, by - 5, 2.5);
        });
      });
      const sw = Math.sin(t * 2) * 5;
      ctx.strokeStyle = '#2a1f12'; ctx.lineWidth = 0.8; line(50, -78, 50 + sw, -66);
      ctx.save(); ctx.shadowColor = '#ffe9a0'; ctx.shadowBlur = 16; ctx.fillStyle = '#fff6c4'; circle(50 + sw, -64.5, 2.8); ctx.restore();
      ctx.fillStyle = '#394355'; rr(44, -45, 12, 14, 2); ctx.fill();
      ctx.fillStyle = 'rgb(255,' + Math.round(150 + 60 * Math.sin(t * 12)) + ',50)'; rr(46.5, -41, 7, 6, 1.5); ctx.fill();
    },
    lab() {
      for (let i = 0; i < 3; i++) {
        const x = 13 + i * 27;
        ctx.fillStyle = '#0b2a4a'; rr(x, -74, 21, 14, 2); ctx.fill();
        ctx.strokeStyle = i === 1 ? '#8dff9a' : '#7ff0ff'; ctx.lineWidth = 0.9; ctx.lineCap = 'round';
        ctx.beginPath();
        for (let k = 0; k <= 8; k++) ctx.lineTo(x + 2.5 + k * 2, -67 + Math.sin(t * 4 + k * 1.3 + i * 2) * 3.4);
        ctx.stroke();
      }
      ctx.fillStyle = '#1c3f66'; rr(36, -39, 28, 8, 2); ctx.fill();
      ctx.fillStyle = 'rgba(160,246,255,.75)'; ctx.beginPath(); ctx.ellipse(50, -40, 12, 2.4, 0, 0, TAU); ctx.fill();
      ctx.fillStyle = 'rgba(160,246,255,.16)'; ctx.beginPath(); ctx.moveTo(40, -40); ctx.lineTo(60, -40); ctx.lineTo(57, -58); ctx.lineTo(43, -58); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = '#d9fcff'; ctx.lineWidth = 0.9;
      ctx.beginPath(); ctx.arc(50, -50, 5.4, 0, TAU); ctx.stroke();
      ctx.beginPath(); ctx.ellipse(50, -50, 5.4 * Math.abs(Math.cos(t * 1.3)) + 0.3, 5.4, 0, 0, TAU); ctx.stroke();
      ctx.beginPath(); ctx.ellipse(50, -50, 8, 2, t * 0.8, 0, TAU); ctx.stroke();
      person(23, -31, 1.15, { coat: '#f2f5fa', hair: '#2c2c36', skin: '#eab892' }, 0);
      person(79, -31, 1.15, { coat: '#f2f5fa', hat: '#7a5bd6', skin: '#f2c79e' }, 2);
    },
  };

  function drawWagon(c, nd) {
    const col = SHELL[c.type] || SHELL.lab;
    ctx.fillStyle = '#1a2233'; ctx.fillRect(-5, -21, 7, 4);
    bogie(24, nd); bogie(76, nd);
    ctx.fillStyle = '#1b2434'; rr(1, -25, 98, 8, 2); ctx.fill();
    ctx.fillStyle = lin(0, -86, 0, -24, col.a, col.b); rr(2, -86, 96, 62, 7); ctx.fill(); outline();
    ctx.fillStyle = 'rgba(255,255,255,.16)'; rr(4, -84.5, 92, 4, 2); ctx.fill();
    // glowing interior
    ctx.save(); ctx.shadowColor = col.in1; ctx.shadowBlur = 26; ctx.fillStyle = col.in2; rr(9, -78, 82, 47, 4); ctx.fill(); ctx.restore();
    ctx.save(); rr(9, -78, 82, 47, 4); ctx.clip();
    ctx.fillStyle = rad(50, -58, 3, 58, col.in1, col.in2); ctx.fillRect(9, -78, 82, 47);
    if (INTERIOR[c.type]) INTERIOR[c.type]();
    ctx.fillStyle = 'rgba(0,0,0,.18)'; ctx.fillRect(9, -33, 82, 2);
    ctx.restore();
    rr(9, -78, 82, 47, 4); outline(2);
    ctx.fillStyle = 'rgba(255,255,255,.4)';
    [5.5, 94.5].forEach(x => [-74, -62, -50, -38, -28].forEach(y => circle(x, y, 0.9)));
    // roof + snow
    ctx.fillStyle = col.roof; rr(0, -92, 100, 9, 4); ctx.fill(); outline();
    ctx.fillStyle = '#f4faff'; rr(4, -95.5, 92, 5.5, 2.7); ctx.fill();
    [14, 36, 61, 83].forEach((x, i) => circle(x, -94.5, 3 + (i % 2)));
    if (c.type === 'turret') drawTurretTop(c);
  }
  function drawTurretTop(c) {
    const cyc = (t * 0.6 + c.key * 0.37) % 1;
    const rec = cyc < 0.12 ? (0.12 - cyc) / 0.12 * 4 : 0;
    ctx.fillStyle = '#eab892'; circle(60, -117, 3.4);
    ctx.fillStyle = '#39502b'; ctx.beginPath(); ctx.arc(60, -117.6, 3.9, Math.PI, 0); ctx.fill();
    ctx.fillStyle = '#3d4a63'; rr(28, -103, 44, 11, 3); ctx.fill(); outline();
    ctx.fillStyle = lin(0, -118, 0, -102, '#f0694a', '#a3331f');
    ctx.beginPath(); ctx.arc(52, -102, 15, Math.PI, 0); ctx.closePath(); ctx.fill(); outline();
    ctx.save(); ctx.translate(44, -109); ctx.rotate(0.14);
    ctx.fillStyle = '#2a3448';
    rr(-36 + rec, -5.5, 36, 4.2, 1.5); ctx.fill(); rr(-33 + rec, 0.5, 33, 4.2, 1.5); ctx.fill();
    ctx.fillStyle = '#141b29'; ctx.fillRect(-36 + rec, -6, 4, 5.2); ctx.fillRect(-33 + rec, 0, 4, 5.2);
    if (cyc < 0.07) {
      ctx.save(); ctx.shadowColor = '#ffb02e'; ctx.shadowBlur = 20; ctx.fillStyle = '#ffe07a';
      ctx.beginPath();
      for (let k = 0; k < 10; k++) { const r = k % 2 ? 3 : 8.5, a = k * TAU / 10; ctx.lineTo(-41 + Math.cos(a) * r, -1 + Math.sin(a) * r); }
      ctx.closePath(); ctx.fill(); ctx.restore();
    }
    ctx.restore();
  }
  function drawLoco(c, nd) {
    const flick = 0.75 + 0.2 * Math.sin(t * 13) + 0.08 * Math.sin(t * 31);
    ctx.fillStyle = '#1a2233'; ctx.fillRect(134, -21, 9, 4);
    // headlight beam
    const bg = ctx.createLinearGradient(8, 0, -95, 0);
    bg.addColorStop(0, 'rgba(255,240,170,.5)'); bg.addColorStop(1, 'rgba(255,240,170,0)');
    ctx.fillStyle = bg; ctx.beginPath(); ctx.moveTo(8, -60); ctx.lineTo(-95, -84); ctx.lineTo(-95, -20); ctx.lineTo(8, -54); ctx.closePath(); ctx.fill();
    wheel(107, -7.5, 7.5, nd); wheel(125, -7.5, 7.5, nd); wheel(22, -6, 6, nd);
    ctx.fillStyle = '#1b2434'; rr(10, -26, 126, 8, 2); ctx.fill();
    // boiler
    ctx.fillStyle = lin(0, -68, 0, -26, '#5cb4ff', '#1c4f9e'); rr(14, -68, 78, 44, 15); ctx.fill(); outline();
    ctx.fillStyle = 'rgba(255,255,255,.28)'; rr(24, -64.5, 58, 4.5, 2.2); ctx.fill();
    ctx.fillStyle = '#ff8a2a'; ctx.fillRect(36, -67.4, 4, 42.6); ctx.fillRect(58, -67.4, 4, 42.6);
    ctx.fillStyle = '#232e44'; rr(8, -66, 13, 40, 6); ctx.fill(); outline();
    ctx.save(); ctx.shadowColor = '#ffe89a'; ctx.shadowBlur = 20; ctx.fillStyle = '#fff5c0'; circle(9, -57, 4.2); ctx.restore();
    // chimney, domes
    ctx.fillStyle = '#232e44';
    ctx.beginPath(); ctx.moveTo(25, -67); ctx.lineTo(27, -86); ctx.lineTo(37, -86); ctx.lineTo(39, -67); ctx.closePath(); ctx.fill(); outline();
    rr(23, -91, 18, 6, 2); ctx.fill(); outline();
    ctx.fillStyle = '#ff8a2a'; ctx.beginPath(); ctx.arc(49, -67.5, 7, Math.PI, 0); ctx.closePath(); ctx.fill(); outline();
    ctx.fillStyle = '#e9c545'; rr(66, -75, 4.6, 8, 1.5); ctx.fill(); outline(1);
    // firebox
    ctx.fillStyle = '#5a2314'; rr(68, -60, 24, 34, 3); ctx.fill(); outline();
    ctx.save(); ctx.shadowColor = '#ff7a1a'; ctx.shadowBlur = 30 * flick; ctx.globalAlpha = Math.min(1, 0.7 + 0.3 * flick);
    ctx.fillStyle = lin(0, -55, 0, -31, '#fff4a8', '#ff5a14'); rr(71, -55, 18, 24, 2); ctx.fill(); ctx.restore();
    ctx.strokeStyle = '#2a120a'; ctx.lineWidth = 1.7; ctx.lineCap = 'butt';
    [75.5, 80, 84.5].forEach(x => line(x, -55, x, -31));
    // cab
    ctx.fillStyle = lin(0, -92, 0, -26, '#3f8fe8', '#1f4f9e'); rr(92, -92, 44, 68, 5); ctx.fill(); outline();
    ctx.save(); ctx.shadowColor = '#ffcf6a'; ctx.shadowBlur = 16;
    ctx.fillStyle = rad(113, -70, 2, 24, '#ffeeb4', '#e08a2a'); rr(99, -84, 29, 27, 3); ctx.fill(); ctx.restore();
    ctx.save(); rr(99, -84, 29, 27, 3); ctx.clip();
    ctx.fillStyle = '#2c3b5e'; rr(107, -66.5, 15, 14, 4); ctx.fill();
    ctx.fillStyle = '#e6b48c'; circle(114, -71.5, 4.7);
    ctx.fillStyle = '#5a3a22'; ctx.beginPath(); ctx.arc(114, -70.5, 4.7, 0.1, Math.PI - 0.1); ctx.fill();
    ctx.fillStyle = '#1f2a44'; ctx.beginPath(); ctx.arc(114, -73, 5, Math.PI, 0); ctx.fill(); ctx.fillRect(106.5, -73.6, 9, 1.5);
    ctx.restore();
    rr(99, -84, 29, 27, 3); outline(1.8);
    ctx.fillStyle = '#e0563a'; rr(88, -98, 52, 8, 3); ctx.fill(); outline();
    ctx.fillStyle = '#f4faff'; rr(91, -101.5, 46, 5, 2.5); ctx.fill(); circle(102, -100.5, 3.2); circle(126, -100.5, 3.6);
    ctx.fillStyle = 'rgba(255,255,255,.4)'; [96, 132].forEach(x => [-52, -42, -32].forEach(y => circle(x, y, 0.9)));
    // plow
    ctx.fillStyle = '#e0563a'; ctx.beginPath(); ctx.moveTo(-7, -1); ctx.lineTo(10, -30); ctx.lineTo(15, -30); ctx.lineTo(15, -1); ctx.closePath(); ctx.fill(); outline();
    ctx.strokeStyle = '#ffd24a'; ctx.lineWidth = 1.6; line(1, -8, 12, -8); line(6, -17, 12.5, -17);
    ctx.fillStyle = '#2f3c57'; rr(15, -23, 16, 13, 3); ctx.fill(); outline();
    // drive wheels + rods
    const R = 11.5, cy = -11.5, xs = [42, 64, 86];
    xs.forEach(x => wheel(x, cy, R, nd, true));
    const a = -nd / R, px = Math.cos(a) * 6.5, py = Math.sin(a) * 6.5;
    ctx.strokeStyle = '#cfd9ea'; ctx.lineCap = 'round'; ctx.lineWidth = 2.6; line(xs[0] + px, cy + py, xs[2] + px, cy + py);
    ctx.lineWidth = 2; line(28, -16.5, xs[0] + px, cy + py);
    ctx.fillStyle = '#7d8aa1'; xs.forEach(x => circle(x + px, cy + py, 1.9));
    // snow spray
    for (let k = 0; k < 7; k++) {
      const ph = (t * 3 * (0.3 + speed) + k / 7) % 1;
      ctx.fillStyle = 'rgba(255,255,255,' + ((1 - ph) * 0.85).toFixed(2) + ')';
      circle(-6 - ph * 16, -3 - Math.sin(ph * 3.1) * (8 + k * 1.5), 2.4 * (1 - ph) + 0.7);
    }
  }
  function drawSlot(nd) {
    bogie(18, nd); bogie(48, nd);
    ctx.fillStyle = '#1a2233'; ctx.fillRect(-5, -21, 7, 4);
    ctx.fillStyle = '#1b2434'; rr(1, -25, 64, 8, 2); ctx.fill();
    const pulse = 0.5 + 0.5 * Math.sin(t * 3);
    rr(3, -86, 60, 60, 6);
    ctx.fillStyle = 'rgba(14,34,76,.42)'; ctx.fill();
    ctx.setLineDash([5, 4]); ctx.strokeStyle = 'rgba(255,221,110,' + (0.55 + 0.4 * pulse).toFixed(2) + ')'; ctx.lineWidth = 1.8; ctx.stroke(); ctx.setLineDash([]);
    ctx.save(); ctx.shadowColor = '#ffc93c'; ctx.shadowBlur = 14 + 10 * pulse;
    ctx.fillStyle = '#ffcd46'; circle(33, -60, 11 + pulse); ctx.restore();
    ctx.fillStyle = '#3a2600'; ctx.fillRect(26.5, -61.6, 13, 3.2); ctx.fillRect(31.4, -66.5, 3.2, 13);
    ctx.fillStyle = '#ffe9a8'; ctx.font = '700 6.5px ' + FONT; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('ADD WAGON', 33, -37);
  }

  /* Juggernaut wagons carry a second, gold-trimmed deck on the roof */
  function drawJug(c) {
    const cfg = SPRITE_CFG[c.type], Wn = c.w * 100, Hn = sprH(c.type) * 100, top = -cfg.base - Hn;
    const eng = false, x0 = Wn * 0.1, w = Wn * 0.8, h = 19, y = top + 9 - h;
    ctx.fillStyle = '#18202f'; ctx.fillRect(x0 + 4, y + h - 2, w - 8, 5);
    ctx.fillStyle = '#2c3a58'; ctx.strokeStyle = '#ffc93c'; ctx.lineWidth = 1.6; ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(x0, y, w, h, 4); else ctx.rect(x0, y, w, h);
    ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#3a4a6e'; ctx.fillRect(x0 + 2, y - 3, w - 4, 3.5);
    const n = eng ? 2 : 5, gap = w / (n + 0.6);
    for (let i = 0; i < n; i++) { ctx.fillStyle = 'rgba(255,214,130,' + (0.75 + 0.2 * Math.sin(t * 2 + i * 1.7)).toFixed(2) + ')'; ctx.fillRect(x0 + gap * (i + 0.45), y + 4.5, gap * 0.52, 6.5); }
  }
  function drawSpriteCar(c, nd) {
    const cfg = SPRITE_CFG[c.type], Wn = c.w * 100, Hn = sprH(c.type) * 100, by = -cfg.base;
    ctx.fillStyle = '#1a2233'; ctx.fillRect(-5, -21, 7, 4);
    if (c.type === 'engine') {
      const R = 14, cy = -R, xs = [0.5, 0.69, 0.88].map(f => f * Wn);
      wheel(0.2 * Wn, -8.5, 8.5, nd); wheel(0.33 * Wn, -8.5, 8.5, nd);
      xs.forEach(x => wheel(x, cy, R, nd, true));
      if (skin === 'gold') ctx.filter = 'sepia(1) saturate(2.6) hue-rotate(-14deg) brightness(1.1)';
      ctx.drawImage(c.spr.im, 0, by - Hn, Wn, Hn);
      ctx.filter = 'none';
      const a = -nd / R, px = Math.cos(a) * 7.5, py = Math.sin(a) * 7.5;
      ctx.strokeStyle = '#cfd9ea'; ctx.lineCap = 'round'; ctx.lineWidth = 2.8; line(xs[0] + px, cy + py, xs[2] + px, cy + py);
      ctx.fillStyle = '#7d8aa1'; xs.forEach(x => circle(x + px, cy + py, 2));
      // live light: furnace flicker + headlamp beam
      const flick = 0.55 + 0.3 * Math.sin(t * 13) + 0.15 * Math.sin(t * 31);
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      const fx = 0.55 * Wn, fy = by - Hn * 0.4;
      ctx.fillStyle = rad(fx, fy, 1, 22, 'rgba(255,170,40,' + (0.5 * flick).toFixed(2) + ')', 'rgba(255,120,20,0)'); circle(fx, fy, 22);
      const lx = 0.13 * Wn, ly = by - Hn * 0.62;
      const bg = ctx.createLinearGradient(lx, 0, lx - 100, 0);
      bg.addColorStop(0, 'rgba(255,240,170,.45)'); bg.addColorStop(1, 'rgba(255,240,170,0)');
      ctx.fillStyle = bg; ctx.beginPath(); ctx.moveTo(lx, ly - 4); ctx.lineTo(lx - 100, ly - 30); ctx.lineTo(lx - 100, ly + 34); ctx.lineTo(lx, ly + 4); ctx.closePath(); ctx.fill();
      ctx.restore();
      for (let k = 0; k < 7; k++) {
        const ph = (t * 3 * (0.3 + speed) + k / 7) % 1;
        ctx.fillStyle = 'rgba(255,255,255,' + ((1 - ph) * 0.85).toFixed(2) + ')';
        circle(-2 - ph * 16, -3 - Math.sin(ph * 3.1) * (8 + k * 1.5), 2.4 * (1 - ph) + 0.7);
      }
    } else {
      bogie(0.2 * Wn, nd); bogie(0.8 * Wn, nd);
      ctx.drawImage(c.spr.im, 0, by - Hn, Wn, Hn);
    }
  }

  /* hero avatars, slot pedestals and the station marker of a wagon (normalized wagon space) */
  function drawHeroMini(x, y, look, ph) {
    const b = Math.sin(t * 3 + ph) * 0.5;
    ctx.fillStyle = '#1b2233'; ctx.fillRect(x - 3.4, y - 5, 2.8, 5); ctx.fillRect(x + 0.6, y - 5, 2.8, 5);
    ctx.fillStyle = look.coat; rr(x - 5.5, y - 15 + b, 11, 11, 3); ctx.fill(); outline(0.9);
    ctx.fillStyle = look.accent; ctx.fillRect(x - 3, y - 15 + b, 6, 1.8);
    const hy = y - 20.5 + b, im = look.key && PIMG[look.key];
    ctx.save(); ctx.beginPath(); ctx.arc(x, hy, 6.8, 0, TAU); ctx.clip();
    if (im) { const w = im.naturalWidth; ctx.drawImage(im, w * 0.2, w * 0.06, w * 0.6, w * 0.6, x - 6.8, hy - 6.8, 13.6, 13.6); }
    else { ctx.fillStyle = look.skin; ctx.fillRect(x - 7, hy - 7, 14, 14); ctx.fillStyle = look.hair; ctx.fillRect(x - 7, hy - 7, 14, 5); }
    ctx.restore();
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(x, hy, 6.8, 0, TAU); ctx.stroke();
  }
  function drawInterior(c, info, za) {
    const h = hotN(c), pulse = 0.5 + 0.5 * Math.sin(t * 4);
    info.slots.forEach((sl, i) => {
      const p = h.slots[i];
      if (za > 0.02) {
        ctx.save(); ctx.globalAlpha *= za;
        ctx.shadowColor = sl ? '#5dffa0' : '#6fe6ff'; ctx.shadowBlur = 14 + 8 * pulse;
        ctx.fillStyle = sl ? 'rgba(80,255,150,.55)' : 'rgba(110,230,255,' + (0.35 + 0.3 * pulse).toFixed(2) + ')';
        ctx.beginPath(); ctx.ellipse(p.x, p.y + 0.5, 9.5, 2.6, 0, 0, TAU); ctx.fill();
        ctx.strokeStyle = '#eaffff'; ctx.lineWidth = 0.8; ctx.stroke();
        ctx.restore();
      }
      if (sl) drawHeroMini(p.x, p.y, sl.look, i * 2 + c.key);
      if (za > 0.02) {
        ctx.save(); ctx.globalAlpha *= za;
        if (!sl) {
          ctx.setLineDash([2.5, 2]); ctx.strokeStyle = '#bff4ff'; ctx.lineWidth = 1;
          ctx.fillStyle = 'rgba(10,30,70,.55)'; ctx.beginPath(); ctx.arc(p.x, p.y - 13, 7 + pulse * 0.8, 0, TAU); ctx.fill(); ctx.stroke(); ctx.setLineDash([]);
          ctx.fillStyle = '#eaffff'; ctx.fillRect(p.x - 3.5, p.y - 13.6, 7, 1.3); ctx.fillRect(p.x - 0.65, p.y - 16.5, 1.3, 7);
        } else {
          ctx.font = '700 4.6px ' + FONT; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
          const badge = sl.badge || info.badge, tw = ctx.measureText(badge).width + 6, by = p.y - 33 + Math.sin(t * 2.5 + i) * 0.8;
          ctx.fillStyle = '#1fbf5a'; rr(p.x - tw / 2, by - 3.6, tw, 7.2, 3.6); ctx.fill();
          ctx.strokeStyle = '#eaffef'; ctx.lineWidth = 0.6; ctx.stroke();
          ctx.fillStyle = '#fff'; ctx.fillText(badge, p.x, by + 0.3);
        }
        ctx.restore();
      }
    });
    if (za > 0.02) {
      const st = h.station, col = info.alert ? '#ff4a2e' : '#ffd24a';
      ctx.save(); ctx.globalAlpha *= za;
      ctx.shadowColor = col; ctx.shadowBlur = info.alert ? 18 + 14 * pulse : 10;
      ctx.fillStyle = info.alert ? 'rgba(120,16,8,.82)' : 'rgba(10,24,56,.72)';
      ctx.beginPath(); ctx.arc(st.x, st.y, 8.5 + (info.alert ? pulse * 1.6 : 0), 0, TAU); ctx.fill();
      ctx.strokeStyle = col; ctx.lineWidth = 1.3; ctx.stroke();
      ctx.shadowBlur = 0; ctx.font = '8px ' + FONT; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = '#fff';
      if (!(window.Emo && window.Emo.draw(ctx, info.alert ? '⚠️' : info.icon, st.x, st.y, 12))) ctx.fillText(info.alert ? '⚠️' : info.icon, st.x, st.y + 0.6);
      if (info.alert) {
        ctx.font = '700 4.4px ' + FONT;
        ctx.fillStyle = '#ff4a2e'; rr(st.x - 9, st.y + 10.5, 18, 6.6, 3.3); ctx.fill();
        ctx.fillStyle = '#fff'; ctx.fillText('CLICK TO FIX', st.x, st.y + 14);
        for (let k = 0; k < 5; k++) {
          const ph = (t * 1.8 + k * 0.2) % 1;
          ctx.fillStyle = 'rgba(255,200,80,' + (1 - ph).toFixed(2) + ')';
          ctx.fillRect(st.x + Math.cos(k * 2.3) * ph * 16, st.y - Math.abs(Math.sin(k * 1.7)) * ph * 16 + ph * ph * 10, 1.2, 1.2);
        }
      }
      ctx.restore();
    }
  }

  function drawTrain(view, ez) {
    const s = U / 100, nd = dist / s, dimA = 1 - 0.55 * ez;
    for (const c of cars) { ctx.fillStyle = 'rgba(10,20,50,.22)'; ctx.beginPath(); ctx.ellipse(c.x + c.pw / 2, railY + 7, c.pw * 0.52, 5, 0, 0, TAU); ctx.fill(); }
    for (const c of cars) {
      const focus = ez > 0 && c.key === focusKey;
      const bob = c.kind === 'slot' ? 0 : Math.sin(t * 9 + (c.key + 1) * 1.7) * 0.5 * speed * (focus ? 1 - ez * 0.7 : 1);
      ctx.save(); if (!focus) ctx.globalAlpha = dimA;
      ctx.translate(c.x, railY + bob); ctx.scale(s, s);
      if (c.kind === 'slot') drawSlot(nd); else if (c.spr) drawSpriteCar(c, nd); else if (c.type === 'engine') drawLoco(c, nd); else drawWagon(c, nd);
      if (c.jug && c.spr && c.type !== 'engine') drawJug(c);
      const info = c.kind === 'wagon' && view.interior && view.interior[c.key];
      if (info) drawInterior(c, info, focus ? ez : 0);
      ctx.restore();
    }
    // overlays (labels fade out while zoomed in)
    const oa = 1 - ez;
    for (const c of cars) {
      const top = carTop(c), cx = c.x + c.pw / 2;
      const hov = view.hover === c.key && !(ez > 0.5 && c.key === focusKey), sel = view.sel === c.key && ez < 0.05;
      if (hov || sel) {
        const col = hov ? 'rgba(255,225,130,.95)' : 'rgba(120,230,255,.9)';
        ctx.save(); ctx.strokeStyle = col; ctx.shadowColor = col; ctx.shadowBlur = 18; ctx.lineWidth = 3;
        rr(c.x - 5, top - 5, c.pw + 10, railY - top + 12, 14); ctx.stroke(); ctx.restore();
      }
      if (c.kind !== 'wagon' || oa < 0.03) continue;
      ctx.save(); ctx.globalAlpha = oa;
      const name = window.DATA.WAGONS[c.type].name, lv = 'Lv ' + c.level;
      ctx.font = '600 12px ' + FONT; const w1 = ctx.measureText(name).width;
      ctx.font = '700 12px ' + FONT; const w2 = ctx.measureText(lv).width;
      const pw = w1 + w2 + 26, px = cx - pw / 2, py = top - 30;
      ctx.fillStyle = 'rgba(8,18,42,.8)'; rr(px, py, pw, 21, 10.5); ctx.fill();
      ctx.strokeStyle = hov ? '#ffd86a' : 'rgba(110,160,240,.7)'; ctx.lineWidth = 1.2; ctx.stroke();
      ctx.textBaseline = 'middle'; ctx.textAlign = 'left';
      ctx.font = '600 12px ' + FONT; ctx.fillStyle = '#eaf4ff'; ctx.fillText(name, px + 10, py + 11);
      ctx.font = '700 12px ' + FONT; ctx.fillStyle = '#ffd24a'; ctx.fillText(lv, px + 16 + w1, py + 11);
      if (c.canUp) {
        const by = py + 10.5 + Math.sin(t * 5) * 2.5, bx = px + pw + 13;
        ctx.save(); ctx.shadowColor = '#4dff88'; ctx.shadowBlur = 10; ctx.fillStyle = '#2fd866'; circle(bx, by, 9.5); ctx.restore();
        ctx.fillStyle = '#053b17'; ctx.beginPath(); ctx.moveTo(bx, by - 5); ctx.lineTo(bx + 5, by + 3); ctx.lineTo(bx - 5, by + 3); ctx.closePath(); ctx.fill();
      }
      if (view.alertKey === c.key) {
        const pulse = 0.5 + 0.5 * Math.sin(t * 7), ay = py - 22 - pulse * 4;
        ctx.save(); ctx.shadowColor = '#ff5a2e'; ctx.shadowBlur = 12 + 14 * pulse;
        ctx.fillStyle = pulse > 0.5 ? '#ff4a2e' : '#ff8a1f'; rr(cx - 34, ay - 12, 68, 24, 12); ctx.fill();
        ctx.beginPath(); ctx.moveTo(cx - 6, ay + 11); ctx.lineTo(cx + 6, ay + 11); ctx.lineTo(cx, ay + 18); ctx.closePath(); ctx.fill();
        ctx.restore();
        ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.5; rr(cx - 34, ay - 12, 68, 24, 12); ctx.stroke();
        ctx.font = '700 13px ' + FONT; ctx.textAlign = 'center'; ctx.fillStyle = '#fff'; if (window.Emo && window.Emo.draw(ctx, '⚠️', cx - 17, ay, 17)) ctx.fillText('FIX', cx + 10, ay + 1); else ctx.fillText('! FIX', cx, ay + 1);
      }
      ctx.restore();
    }
  }

  /* ---------- frame ---------- */
  function render(dt, view) {
    t += dt; lastInterior = view.interior || null; skin = view.skin || null;
    speed = lerp(speed, view.frozen ? 0.2 : (view.boost ? 1.6 : 1), Math.min(1, dt * 0.8));
    dist += speed * 260 * dt;
    doLayout(view, dt);
    // camera: ease towards the zoomed wagon (or back out)
    const want = view.zoom != null && cars.some(c => c.key === view.zoom);
    if (want) focusKey = view.zoom;
    zk = lerp(zk, want ? 1 : 0, Math.min(1, dt * 7));
    if (Math.abs(zk - (want ? 1 : 0)) < 0.003) zk = want ? 1 : 0;
    const ez = zk * zk * (3 - 2 * zk), fc = cars.find(c => c.key === focusKey);
    if (fc && ez > 0) {
      const top = carTop(fc), fx = fc.x + fc.pw / 2, fy = (top + railY) / 2;
      // on phones the wagon is framed in the area the drawer leaves free (bottom sheet in portrait, side panel in landscape)
      const vTop = INS.small ? INS.top - 44 : 0, vBot = INS.small ? (INS.portrait ? H * 0.53 : H) : H, vh = INS.small ? vBot - vTop - 50 : H - 300;
      const s1 = Math.max(INS.small ? 1 : 1.4, Math.min(3.2, (W - INS.pr - 50) * 0.8 / fc.pw, vh / (railY - top + 30)));
      cam = { s: 1 + (s1 - 1) * ez, fx, fy, px: lerp(fx, (W - INS.pr) / 2 + (INS.small ? 0 : 10), ez), py: lerp(fy, INS.small ? (vTop + vBot) / 2 + 12 : H * 0.47, ez) };
    } else cam = { s: 1, fx: 0, fy: 0, px: 0, py: 0 };
    VX0 = cam.fx - cam.px / cam.s; VX1 = cam.fx + (W - cam.px) / cam.s; VY1 = cam.fy + (H - cam.py) / cam.s;

    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    if (view.bgKey) lazySpr(view.bgKey);
    if (view.locoSkin) lazySpr(view.locoSkin);
    BANK = view.bgKey && SPR[view.bgKey] ? view.bank || null : null;
    const regBg = view.bgKey && SPR[view.bgKey], BACK = regBg || SPR.bgBack;
    if (BACK) {
      ctx.fillStyle = '#16306e'; ctx.fillRect(0, 0, W, groundY);
      const bh = railY + (H - railY) * 0.55; drawTiled(BACK.im, 0.04, bh, bh);
    } else {
      drawSky();
      drawRidge(groundY * 0.56, 0.02, 0.37, '#eef6ff', '#7fa9de');
      drawRidge(groundY * 0.36, 0.05, 1.91, '#f6fbff', '#5c8fd0');
      drawViaduct();
    }
    drawGround();
    if (view.bgTint && !regBg) { ctx.fillStyle = view.bgTint; ctx.fillRect(0, 0, W, H); }
    if (ez > 0) { ctx.fillStyle = 'rgba(6,14,40,' + (0.5 * ez).toFixed(3) + ')'; ctx.fillRect(0, 0, W, H); }
    ctx.save();
    ctx.translate(cam.px, cam.py); ctx.scale(cam.s, cam.s); ctx.translate(-cam.fx, -cam.fy);
    if (SPR.bgMid && !regBg) drawTiled(SPR.bgMid.im, 0.3, railY + 3, Math.min(150, groundY * 0.34), VX0, VX1);
    drawTrack();
    drawSmoke(dt);
    drawTrain(view, ez);
    ctx.restore();
    drawSnow(dt, view.frozen);
    drawSparks(dt);
    if (speed < 0.95) { ctx.fillStyle = 'rgba(150,200,255,' + ((1 - speed) * 0.16).toFixed(3) + ')'; ctx.fillRect(0, 0, W, H); }
  }

  /* ---------- raid battle scene (drawn on the battle modal's own canvas, reusing sprites + helpers) ---------- */
  function battleCar(type, i) {
    const spr = (SPRITE_CFG[type] && SPR[type]) || null;
    return { kind: 'wagon', key: i, type, spr, w: spr ? SPRITE_CFG[type].w : (type === 'engine' ? 1.4 : 1) };
  }
  function roofSpots(c) {
    const Wn = c.w * 100;
    if (c.spr) {
      const by = -SPRITE_CFG[c.type].base;
      if (c.type === 'engine') return [{ x: 0.5 * Wn, y: by - sprH(c.type) * 100 * 0.8 }, { x: 0.8 * Wn, y: by - sprH(c.type) * 100 + 4 }];
      if (c.type === 'artillery') return [{ x: 0.13 * Wn, y: by - 60 }];
      if (c.type === 'turret') return [{ x: 0.13 * Wn, y: by - 60 }];
      return [{ x: 0.3 * Wn, y: by - 66 }, { x: 0.7 * Wn, y: by - 66 }];
    }
    if (c.type === 'engine') return [{ x: 60, y: -70 }, { x: 112, y: -98 }];
    if (c.type === 'turret') return [{ x: 86, y: -95 }];
    return [{ x: 30, y: -95 }, { x: 70, y: -95 }];
  }
  function drawBattle(el, sc, dt) {
    const main = ctx, cw = el.clientWidth, ch = el.clientHeight;
    if (!cw || !ch) return;
    const pw = Math.round(cw * DPR), ph = Math.round(ch * DPR);
    if (el.width !== pw || el.height !== ph) { el.width = pw; el.height = ph; }
    ctx = el.getContext('2d');
    try { battleScene(sc, dt, cw, ch); } finally { ctx = main; }
  }
  function battleScene(sc, dt, cw, ch) {
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    const st = sc._s || (sc._s = { p: [], fx: [], nums: [], t: 0, shake: 0, flash: 0, hit: 0, hflash: [0, 0, 0, 0, 0, 0], tflash: 0, hpos: [], tpos: null, ec: null });
    st.t += dt;
    const bt = st.t, bd = bt * 520, yB = ch * 0.57, yA = ch * 0.94;
    const tile = (im, off, bottom, h) => {
      const w = Math.ceil(h * im.naturalWidth / im.naturalHeight);
      for (let i = Math.floor(-off / w) - 1, x = i * w + off; x < cw; i++, x += w) {
        if (x + w < 0) continue;
        if (((i % 2) + 2) % 2) { ctx.save(); ctx.translate(x + w, bottom - h); ctx.scale(-1, 1); ctx.drawImage(im, -1, 0, w + 2, h); ctx.restore(); }
        else ctx.drawImage(im, x - 1, bottom - h, w + 2, h);
      }
    };
    const rails = (y, off) => {
      ctx.fillStyle = '#4a5f85'; ctx.fillRect(0, y + 1, cw, 8);
      ctx.fillStyle = '#2c3a57';
      for (let x = -18 + (off % 18); x < cw + 18; x += 18) ctx.fillRect(x, y + 2, 7, 6);
      ctx.fillStyle = '#1c2638'; ctx.fillRect(0, y, cw, 3);
      ctx.fillStyle = '#c3d5ef'; ctx.fillRect(0, y, cw, 1.2);
    };
    /* jagged electric line (stroked with the current style) */
    const zig = (x0, y0, x1, y1, n, amp) => {
      const nx = -(y1 - y0), ny = x1 - x0, L = Math.hypot(nx, ny) || 1;
      ctx.beginPath(); ctx.moveTo(x0, y0);
      for (let j = 1; j < n; j++) { const q = j / n, o = (Math.random() - 0.5) * 2 * amp; ctx.lineTo(lerp(x0, x1, q) + nx / L * o, lerp(y0, y1, q) + ny / L * o); }
      ctx.lineTo(x1, y1); ctx.stroke();
    };
    // scenery
    if (SPR.bgBack) tile(SPR.bgBack.im, bd * 0.1, ch * 1.25, ch * 1.25);
    else { ctx.fillStyle = lin(0, 0, 0, ch, '#16306e', '#6aa5e6'); ctx.fillRect(0, 0, cw, ch); }
    ctx.fillStyle = lin(0, yB - 16, 0, ch, '#f4f9ff', '#9dbfe6'); ctx.fillRect(0, yB - 16, cw, ch);
    if (SPR.bgMid) tile(SPR.bgMid.im, bd * 0.45, yB + 2, ch * 0.2);
    rails(yB, bd * 0.8);

    // enemy on the far track
    const key = sc.kind === 'dread' ? 'enemyDread' : sc.kind === 'beast' ? 'enemyBeast' : 'enemyTrain', spr = SPR[key];
    const isTrain = sc.kind !== 'beast', ar = spr ? spr.ar : (isTrain ? 2.1 : 1.5);
    let ew = cw * (sc.kind === 'dread' ? 0.5 : 0.42), eh = ew / ar;
    const maxH = yB - 40; if (eh > maxH) { eh = maxH; ew = eh * ar; }
    st.shake = Math.max(0, st.shake - dt * 4); st.hit -= dt;
    const dead = sc.enemyFrac <= 0, drop = dead ? Math.min(1, (sc.deadT = (sc.deadT || 0) + dt) / 1.2) : 0;
    const ex = cw - ew - 14 + Math.sin(bt * 1.3) * 8 + (Math.random() - 0.5) * st.shake * 10 + drop * cw * 0.5;
    const wr = eh * 0.085, gallop = isTrain ? 0 : Math.abs(Math.sin(bt * 9)) * 7;
    const ebot = isTrain ? yB - wr * 1.45 : yB + 5 - gallop;
    if (isTrain) [0.1, 0.24, 0.38, 0.62, 0.76, 0.9].forEach(f => wheel(ex + f * ew, yB - wr, wr, bd * 0.8));
    ctx.fillStyle = 'rgba(10,20,50,.2)'; ctx.beginPath(); ctx.ellipse(ex + ew / 2, yB + 5, ew * 0.48, 5, 0, 0, TAU); ctx.fill();
    ctx.save();
    if (sc.frozen) ctx.filter = 'hue-rotate(150deg) saturate(1.4) brightness(1.3)'; else if (st.hit > 0) ctx.filter = 'brightness(1.8)';
    if (dead) ctx.globalAlpha = 1 - drop * 0.6;
    if (!isTrain) { ctx.translate(ex + ew / 2, ebot); ctx.rotate(Math.sin(bt * 9) * 0.035); ctx.translate(-(ex + ew / 2), -ebot); }
    if (spr) ctx.drawImage(spr.im, ex, ebot - eh, ew, eh);
    else {
      ctx.fillStyle = sc.kind === 'dread' ? '#2a1c44' : isTrain ? '#5a1f1a' : '#c9d8ee'; rr(ex, ebot - eh, ew, eh, 14); ctx.fill(); outline(2);
      ctx.fillStyle = '#ff3b2f'; circle(ex + ew * 0.16, ebot - eh * 0.62, eh * 0.07); circle(ex + ew * 0.3, ebot - eh * 0.62, eh * 0.07);
    }
    ctx.restore();
    st.ec = { x: ex + ew / 2, y: ebot - eh / 2, w: ew, h: eh, mx: ex + ew * 0.12, my: ebot - eh * 0.62 };
    if (sc.frozen) {
      ctx.fillStyle = 'rgba(170,235,255,.28)'; rr(ex - 4, ebot - eh - 4, ew + 8, eh + 8, 16); ctx.fill();
      ctx.font = '700 22px ' + FONT; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = '#eaffff';
      ctx.fillText('FROZEN', st.ec.x, ebot - eh - 12); if (window.Emo) window.Emo.draw(ctx, '❄️', st.ec.x - 62, ebot - eh - 13, 22);
    }
    /* timed Ultimate effects on the enemy: Flare Shot mark, Chain Lightning stun */
    const tag = (txt, col, ico) => { ctx.font = '700 22px ' + FONT; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = col; ctx.fillText(txt, st.ec.x, ebot - eh - 12); if (window.Emo) window.Emo.draw(ctx, ico, st.ec.x - 68, ebot - eh - 13, 22); };
    if (sc.marked && !dead) {
      const mx = st.ec.x, my = st.ec.y, r = Math.min(ew, eh) * 0.32 * (1 + Math.sin(bt * 7) * 0.06), fy = ebot - eh - 4;
      ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = rad(mx, fy, 0, 48, 'rgba(255,120,80,' + (0.45 + Math.sin(bt * 23) * 0.15).toFixed(2) + ')', 'rgba(255,60,30,0)'); circle(mx, fy, 48); ctx.restore();
      ctx.save(); ctx.strokeStyle = 'rgba(255,70,50,.9)'; ctx.lineWidth = 2.5; ctx.lineCap = 'round'; ctx.shadowColor = '#ff3b1f'; ctx.shadowBlur = 10;
      ctx.beginPath(); ctx.arc(mx, my, r, 0, TAU); ctx.stroke();
      ctx.translate(mx, my); ctx.rotate(bt * 0.8);
      for (let j = 0; j < 4; j++) { ctx.rotate(TAU / 4); line(r * 0.7, 0, r * 1.3, 0); }
      ctx.restore();
      if (!sc.frozen && !sc.stunned) tag('MARKED', '#ffd0c4', '🎯');
    }
    if (sc.stunned && !dead) {
      ctx.save(); ctx.strokeStyle = '#fff6a8'; ctx.shadowColor = '#ffe14a'; ctx.shadowBlur = 10; ctx.lineWidth = 2; ctx.lineJoin = 'round';
      for (let j = 0; j < 5; j++) { const a = bt * 3 + j * TAU / 5, sx = st.ec.x + Math.cos(a) * ew * 0.3, sy = ebot - eh * 0.9 + Math.sin(a) * 7; zig(sx - 3, sy - 8, sx + 3, sy + 8, 3, 4); }
      ctx.restore();
      if (!sc.frozen) tag('STUNNED', '#fff6a8', '⚡');
    }
    // speed streaks between the tracks
    ctx.strokeStyle = 'rgba(255,255,255,.6)'; ctx.lineWidth = 2; ctx.lineCap = 'round';
    for (let i = 0; i < 9; i++) {
      const y = yB + 16 + rnd(i + 7) * (yA - yB - 30), x = ((rnd(i + 70) * cw * 2 + bd * (1.1 + rnd(i))) % (cw + 200)) - 100;
      line(x, y, x + 60, y);
    }
    rails(yA, bd);

    // player train on the near track
    const cars = sc.cars.map(battleCar), GAP = 0.045;
    const units = cars.reduce((a, c) => a + c.w, 0) + GAP * (cars.length - 1);
    const Ub = Math.min(cw * 0.62 / units, (yA - yB - 4) / 1.02), s = Ub / 100, nd = bd / s;
    let x = 10 + Math.sin(bt * 1.1) * 5;
    const spots = []; st.tpos = null; st.apos = null;
    cars.forEach((c, i) => {
      const bob = Math.sin(bt * 11 + i * 1.7) * 0.6, Wn = c.w * 100, flip = (c.type === 'turret' || c.type === 'artillery') && c.spr;
      ctx.save(); ctx.translate(x, yA + bob); ctx.scale(s, s);
      if (flip) { ctx.translate(Wn, 0); ctx.scale(-1, 1); }
      if (c.spr) drawSpriteCar(c, nd); else if (c.type === 'engine') drawLoco(c, nd); else drawWagon(c, nd);
      if (c.jug && c.spr && c.type !== 'engine') drawJug(c);
      ctx.restore();
      roofSpots(c).forEach(p => spots.push({ x: x + p.x * s, y: yA + p.y * s }));
      if (c.type === 'artillery') st.apos = c.spr ? { x: x + 0.7 * Wn * s, y: yA - (SPRITE_CFG.artillery.base + sprH('artillery') * 100 * 0.88) * s } : { x: x + 50 * s, y: yA - 100 * s };
      if (c.type === 'turret') st.tpos = c.spr ? { x: x + 0.74 * Wn * s, y: yA - (SPRITE_CFG.turret.base + sprH('turret') * 100 * 0.88) * s } : { x: x + 20 * s, y: yA - 110 * s };
      x += c.w * Ub + GAP * Ub;
    });
    while (spots.length && spots.length < sc.heroes.length) { const l = spots[spots.length - 1]; spots.push({ x: l.x + 22 * s, y: l.y }); }
    st.hpos = spots.slice(0, sc.heroes.length);
    const hs = s * 1.5;
    sc.heroes.forEach((h, i) => {
      const p = st.hpos[i]; if (!p) return;
      st.hflash[i] -= dt;
      if (!h.alive) { ctx.font = '14px ' + FONT; ctx.textAlign = 'center'; if (!(window.Emo && window.Emo.draw(ctx, '💥', p.x, p.y - 8, 22))) ctx.fillText('KO', p.x, p.y - 6); return; }
      ctx.save(); ctx.translate(p.x, p.y); ctx.scale(hs, hs); drawHeroMini(0, 0, h.look, i * 1.9); ctx.restore();
      if (st.hflash[i] > 0) { ctx.save(); ctx.shadowColor = '#ffb02e'; ctx.shadowBlur = 12; ctx.fillStyle = '#ffe98a'; circle(p.x + 9 * hs, p.y - 12 * hs, 5); ctx.restore(); }
    });
    /* timed Ultimate effects on the squad: Wall of Iron domes, Healing Spores */
    if (sc.shield) {
      ctx.save(); ctx.lineWidth = 3;
      st.hpos.forEach((p, i) => {
        if (!sc.heroes[i].alive) return;
        const r = 21 * hs;
        ctx.fillStyle = 'rgba(150,175,205,.2)'; ctx.strokeStyle = 'rgba(215,228,245,' + (0.7 + Math.sin(bt * 6 + i) * 0.2).toFixed(2) + ')';
        ctx.beginPath(); ctx.arc(p.x, p.y, r, Math.PI, TAU); ctx.closePath(); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#eef4ff'; for (let m = 0; m < 3; m++) { const a = Math.PI * (1.2 + m * 0.3); circle(p.x + Math.cos(a) * r * 0.82, p.y + Math.sin(a) * r * 0.82, 1.7); }
      });
      ctx.restore();
    }
    if (sc.regen) {
      ctx.save(); ctx.fillStyle = '#b8ff6a'; ctx.shadowColor = '#3ddc84'; ctx.shadowBlur = 8;
      st.hpos.forEach((p, i) => {
        if (!sc.heroes[i].alive) return;
        for (let m = 0; m < 4; m++) { const q = (bt * 0.7 + rnd(i * 7 + m)) % 1; ctx.globalAlpha = Math.sin(q * Math.PI); circle(p.x + Math.sin(bt * 2 + m * 1.9 + i) * 10 * hs, p.y - q * 32 * hs, 2 + rnd(m + i) * 1.4); }
      });
      ctx.restore();
    }
    st.tflash -= dt;
    if (st.tpos && st.tflash > 0) { ctx.save(); ctx.shadowColor = '#ffb02e'; ctx.shadowBlur = 18; ctx.fillStyle = '#fff3b0'; circle(st.tpos.x, st.tpos.y, 8); ctx.restore(); }
    if (sc.over) {   // Overload: the guns crackle while they fire at double speed
      ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.strokeStyle = '#7ff4ff'; ctx.shadowColor = '#4dffd2'; ctx.shadowBlur = 12; ctx.lineWidth = 1.8; ctx.lineJoin = 'round';
      [st.tpos, st.apos].forEach(g => { if (!g) return; for (let m = 0; m < 3; m++) { const a = Math.random() * TAU, r = 14 + Math.random() * 10; zig(g.x, g.y, g.x + Math.cos(a) * r, g.y + Math.sin(a) * r, 3, 4); } });
      ctx.restore();
    }

    // turn queued battle events into projectiles / effects
    const heroMuzzle = i => { const p = st.hpos[i] || st.hpos[0]; return p ? { x: p.x + 9 * hs, y: p.y - 12 * hs } : null; };
    const onEnemy = () => ({ x: st.ec.x + (Math.random() - 0.5) * st.ec.w * 0.5, y: st.ec.y + (Math.random() - 0.5) * st.ec.h * 0.45 });
    while (sc.ev.length) {
      const e = sc.ev.shift();
      if (e.k === 'shot') {
        let a, b;
        if (e.src === 'e') { a = { x: st.ec.mx, y: st.ec.my }; const hp = st.hpos[e.tgt] || st.hpos[0]; if (!hp) continue; b = { x: hp.x, y: hp.y - 16 * hs }; }
        else if (e.src === 'a') { a = st.apos || st.tpos; b = onEnemy(); }
        else if (e.src === 't') { a = st.tpos; b = onEnemy(); st.tflash = 0.09; }
        else { a = heroMuzzle(e.i); b = onEnemy(); st.hflash[e.i] = 0.09; }
        if (!a) continue;
        st.p.push({ x0: a.x, y0: a.y, x1: b.x, y1: b.y, t: -(e.delay || 0), dur: e.style === 'missile' ? 0.42 : e.style === 'slug' ? 0.13 : 0.2, style: e.style, text: e.text, crit: e.crit, foe: e.src === 'e' });
      } else if (e.k === 'ult') {
        st.flash = 0.4;
        const from = heroMuzzle(e.i) || { x: 60, y: yA - 60 };
        st.fx.push({ type: e.type, t: 0, from, text: e.text, rev: e.rev, direct: e.direct });
      }
    }
    // projectiles
    for (let i = st.p.length - 1; i >= 0; i--) {
      const p = st.p[i]; p.t += dt;
      if (p.t < 0) continue;
      const k = Math.min(1, p.t / p.dur), arc = p.style === 'missile' ? Math.sin(k * Math.PI) * 34 : 0;
      const px = lerp(p.x0, p.x1, k), py = lerp(p.y0, p.y1, k) - arc, a = Math.atan2(p.y1 - p.y0, p.x1 - p.x0);
      if (k >= 1) {
        st.p.splice(i, 1);
        st.fx.push({ type: 'boom', t: 0, x: p.x1, y: p.y1, col: p.style === 'cryo' ? '#9fe9ff' : p.foe ? '#ff5a3a' : '#ffc24a', r: p.style === 'missile' || p.crit ? 22 : 13 });
        if (p.text) st.nums.push({ x: p.x1, y: p.y1 - 10, text: p.text, crit: p.crit, foe: p.foe, t: 0 });
        if (!p.foe) { st.hit = 0.07; st.shake = Math.min(1, st.shake + (p.crit ? 0.5 : 0.2)); }
        continue;
      }
      ctx.save(); ctx.translate(px, py); ctx.rotate(a);
      if (p.style === 'missile') {
        ctx.fillStyle = 'rgba(230,235,245,.5)'; circle(-12, 0, 5); circle(-20, 1, 3.5);
        ctx.shadowColor = '#ff7a1a'; ctx.shadowBlur = 12; ctx.fillStyle = '#ff9a2a'; rr(-8, -3, 16, 6, 3); ctx.fill();
        ctx.fillStyle = '#fff1a8'; circle(-9, 0, 3.2);
      } else if (p.style === 'cryo') {
        ctx.shadowColor = '#6fe6ff'; ctx.shadowBlur = 14; ctx.fillStyle = '#d9fbff'; circle(0, 0, 4.5);
        ctx.fillStyle = 'rgba(140,230,255,.6)'; rr(-16, -1.5, 14, 3, 1.5); ctx.fill();
      } else if (p.style === 'slug') {
        ctx.fillStyle = 'rgba(255,255,255,.35)'; rr(-48, -1, 46, 2, 1); ctx.fill();
        ctx.shadowColor = '#fff'; ctx.shadowBlur = 10; ctx.fillStyle = '#fff8d8'; rr(-18, -2.2, 24, 4.4, 2.2); ctx.fill();
      } else {
        ctx.shadowColor = p.foe ? '#ff3b1f' : '#ffd24a'; ctx.shadowBlur = 8;
        ctx.fillStyle = p.foe ? '#ff7a5a' : '#fff1a0'; rr(-14, -1.6, 16, 3.2, 1.6); ctx.fill();
      }
      ctx.restore();
    }
    // effects
    for (let i = st.fx.length - 1; i >= 0; i--) {
      const f = st.fx[i]; f.t += dt;
      const E = st.ec;
      if (f.type === 'boom') {
        const k = f.t / 0.28; if (k >= 1) { st.fx.splice(i, 1); continue; }
        ctx.save(); ctx.globalAlpha = 1 - k; ctx.fillStyle = f.col; circle(f.x, f.y, f.r * (0.3 + k)); ctx.fillStyle = '#fff'; circle(f.x, f.y, f.r * 0.4 * (1 - k)); ctx.restore();
      } else if (f.type === 'laser') {
        const k = f.t / 0.8; if (k >= 1) { st.fx.splice(i, 1); continue; }
        const wv = (1 - k) * 26 + 4 + Math.sin(bt * 60) * 3;
        ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.shadowColor = '#ff5ad0'; ctx.shadowBlur = 30;
        ctx.strokeStyle = 'rgba(255,90,200,.85)'; ctx.lineWidth = wv; ctx.lineCap = 'round'; line(E.x - 70, -10, E.x, E.y);
        ctx.strokeStyle = '#fff'; ctx.lineWidth = wv * 0.35; line(E.x - 70, -10, E.x, E.y);
        ctx.fillStyle = 'rgba(255,200,240,.8)'; circle(E.x, E.y, 26 * (1 - k) + 10);
        ctx.restore(); st.shake = Math.max(st.shake, 0.8 * (1 - k)); st.hit = 0.05;
      } else if (f.type === 'cryo') {
        const k = f.t / 1.0; if (k >= 1) { st.fx.splice(i, 1); continue; }
        if (k < 0.35) {
          const q = k / 0.35, bx = lerp(f.from.x, E.x, q), byy = lerp(f.from.y, E.y, q) - Math.sin(q * Math.PI) * 60;
          ctx.save(); ctx.shadowColor = '#6fe6ff'; ctx.shadowBlur = 20; ctx.fillStyle = '#d9fbff'; circle(bx, byy, 9); ctx.restore();
        } else {
          const q = (k - 0.35) / 0.65;
          ctx.save(); ctx.globalAlpha = 1 - q; ctx.strokeStyle = '#bff4ff'; ctx.lineWidth = 6 * (1 - q) + 1; ctx.beginPath(); ctx.arc(E.x, E.y, 20 + q * E.w * 0.6, 0, TAU); ctx.stroke();
          ctx.fillStyle = '#eaffff';
          for (let j = 0; j < 12; j++) { const a = j * TAU / 12 + 0.3, r = 14 + q * E.w * 0.5; ctx.save(); ctx.translate(E.x + Math.cos(a) * r, E.y + Math.sin(a) * r * 0.6); ctx.rotate(a); ctx.fillRect(-6, -1.5, 12, 3); ctx.restore(); }
          ctx.restore(); st.shake = Math.max(st.shake, 0.6 * (1 - q));
        }
      } else if (f.type === 'repair') {
        const k = f.t / 1.0; if (k >= 1) { st.fx.splice(i, 1); continue; }
        ctx.save(); ctx.globalAlpha = 1 - k; ctx.fillStyle = '#7dffa8'; ctx.shadowColor = '#4dff88'; ctx.shadowBlur = 12;
        st.hpos.forEach((p, j) => { for (let m = 0; m < 3; m++) { const px = p.x + Math.sin(j * 3 + m * 2.1) * 12, py = p.y - 20 - k * 46 - m * 9; ctx.fillRect(px - 5, py - 1.5, 10, 3); ctx.fillRect(px - 1.5, py - 5, 3, 10); } });
        ctx.restore();
      } else if (f.type === 'flare') {
        const k = f.t / 1.0; if (k >= 1) { st.fx.splice(i, 1); continue; }
        const tx = E.x, ty = E.y - E.h * 0.5 - 4;
        ctx.save(); ctx.globalCompositeOperation = 'lighter';
        if (k < 0.4) {
          const q = k / 0.4, bx = lerp(f.from.x, tx, q), byy = lerp(f.from.y, ty, q) - Math.sin(q * Math.PI) * 50;
          ctx.fillStyle = 'rgba(255,90,60,.5)'; circle(bx - 9, byy + 5, 4); circle(bx - 17, byy + 9, 2.5);
          ctx.shadowColor = '#ff3b1f'; ctx.shadowBlur = 22; ctx.fillStyle = '#ffb0a0'; circle(bx, byy, 6);
        } else {
          const q = (k - 0.4) / 0.6, r = 30 + q * 60;
          ctx.globalAlpha = 1 - q; ctx.fillStyle = rad(tx, ty, 0, r, 'rgba(255,150,110,.95)', 'rgba(255,40,20,0)'); circle(tx, ty, r);
          ctx.strokeStyle = 'rgba(255,90,60,.8)'; ctx.lineWidth = 2; ctx.lineCap = 'round';
          for (let j = 0; j < 7; j++) { const a = Math.PI * (0.15 + j * 0.7 / 6); line(tx, ty, tx + Math.cos(a) * E.w * 0.5 * q, ty + Math.sin(a) * E.h * q); }
        }
        ctx.restore();
      } else if (f.type === 'spores') {
        const k = f.t / 1.0; if (k >= 1) { st.fx.splice(i, 1); continue; }
        ctx.save(); ctx.globalAlpha = (1 - k) * 0.85; ctx.fillStyle = '#9dff8a'; ctx.shadowColor = '#3ddc84'; ctx.shadowBlur = 10;
        for (let j = 0; j < 18; j++) { const a = rnd(j + 3) * TAU, r = k * (40 + rnd(j + 40) * 110); circle(f.from.x + Math.cos(a) * r, f.from.y - 6 + Math.sin(a) * r * 0.4 - k * 14, 2 + rnd(j + 9) * 3); }
        ctx.restore();
      } else if (f.type === 'overload') {
        const k = f.t / 0.7; if (k >= 1) { st.fx.splice(i, 1); continue; }
        ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 1 - k * k; ctx.shadowColor = '#4dffd2'; ctx.shadowBlur = 16; ctx.lineJoin = 'round';
        (f.direct ? [E] : [st.tpos, st.apos]).forEach(g => {
          if (!g) return;
          ctx.strokeStyle = '#7ff4ff'; ctx.lineWidth = f.direct ? 4.5 : 2.8; zig(f.from.x, f.from.y, g.x, g.y, 7, f.direct ? 16 : 9);
          ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.3; zig(f.from.x, f.from.y, g.x, g.y, 7, f.direct ? 8 : 5);
          ctx.fillStyle = 'rgba(190,255,250,.8)'; circle(g.x, g.y, (f.direct ? 30 : 12) * (1 - k) + 4);
        });
        ctx.restore();
        if (f.direct) { st.shake = Math.max(st.shake, 0.8 * (1 - k)); st.hit = 0.05; }
      } else if (f.type === 'wall') {
        const k = f.t / 0.6; if (k >= 1) { st.fx.splice(i, 1); continue; }
        ctx.save(); ctx.globalAlpha = 1 - k; ctx.strokeStyle = '#eef4ff'; ctx.lineWidth = 5 * (1 - k) + 1;
        st.hpos.forEach(p => { ctx.beginPath(); ctx.arc(p.x, p.y, 21 * hs * (0.5 + k), Math.PI, TAU); ctx.stroke(); });
        ctx.restore();
      } else if (f.type === 'volley') {
        const k = f.t / 0.5; if (k >= 1) { st.fx.splice(i, 1); continue; }
        ctx.save(); ctx.globalAlpha = 1 - k; ctx.strokeStyle = '#fff3c0'; ctx.lineWidth = 2; ctx.lineCap = 'round';
        for (let j = 0; j < 6; j++) { const a = -0.75 + j * 0.2, c = Math.cos(a), sn = Math.sin(a); line(f.from.x + c * 8, f.from.y + sn * 8, f.from.x + c * (18 + k * 28), f.from.y + sn * (18 + k * 28)); }
        ctx.fillStyle = 'rgba(230,235,245,.5)'; circle(f.from.x - 6 - k * 14, f.from.y + 4, 4 + k * 7); circle(f.from.x - 2 - k * 8, f.from.y - 6 - k * 6, 3 + k * 5);
        ctx.restore();
      } else if (f.type === 'rations') {
        const k = f.t / 1.0; if (k >= 1) { st.fx.splice(i, 1); continue; }
        ctx.save(); ctx.globalAlpha = 1 - k; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
        st.hpos.forEach((p, j) => {
          ctx.strokeStyle = 'rgba(255,196,140,.9)'; ctx.lineWidth = 2.5;
          for (let m = 0; m < 3; m++) { const x0 = p.x + (m - 1) * 7 * hs, y0 = p.y - 24 * hs - k * 26; ctx.beginPath(); ctx.moveTo(x0, y0); ctx.bezierCurveTo(x0 + 5, y0 - 6, x0 - 5, y0 - 12, x0 + Math.sin(bt * 5 + m + j) * 3, y0 - 18); ctx.stroke(); }
          ctx.strokeStyle = '#ffe169'; ctx.lineWidth = 3; const cy = p.y - 6 * hs - k * 30;
          for (let m = 0; m < 2; m++) { ctx.beginPath(); ctx.moveTo(p.x - 6, cy - m * 7 + 4); ctx.lineTo(p.x, cy - m * 7 - 2); ctx.lineTo(p.x + 6, cy - m * 7 + 4); ctx.stroke(); }
        });
        ctx.restore();
      } else if (f.type === 'chain') {
        const k = f.t / 0.9; if (k >= 1) { st.fx.splice(i, 1); continue; }
        const pts = [f.from]; for (let j = 0; j < 5; j++) pts.push({ x: E.x + (rnd(j + 11) - 0.5) * E.w * 0.8, y: E.y + (rnd(j + 21) - 0.5) * E.h * 0.7 });
        const seg = Math.min(pts.length - 1, 1 + Math.floor(k * 14));
        ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 1 - k * k; ctx.lineJoin = 'round'; ctx.shadowColor = '#7a5cff'; ctx.shadowBlur = 20;
        for (let j = 0; j < seg; j++) {
          const a = pts[j], b = pts[j + 1];
          ctx.strokeStyle = '#c9b8ff'; ctx.lineWidth = j ? 3 : 5; zig(a.x, a.y, b.x, b.y, 6, 12);
          ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.5; zig(a.x, a.y, b.x, b.y, 6, 6);
          ctx.fillStyle = 'rgba(210,200,255,.8)'; circle(b.x, b.y, 7 * (1 - k) + 2);
        }
        ctx.restore();
        if (k < 0.6) { st.shake = Math.max(st.shake, 0.8 * (1 - k)); st.hit = 0.05; }
      } else if (f.type === 'stand') {
        const k = f.t / 0.9; if (k >= 1) { st.fx.splice(i, 1); continue; }
        ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.lineCap = 'round'; ctx.shadowColor = '#ff5a3a'; ctx.shadowBlur = 24; ctx.globalAlpha = 1 - k;
        for (let j = 0; j < 2; j++) {
          const q = Math.min(1, (k - j * 0.15) / 0.25); if (q <= 0) continue;
          const sg = j ? -1 : 1, x0 = E.x - E.w * 0.5 * sg, y0 = E.y - E.h * 0.55, x1 = lerp(x0, E.x + E.w * 0.5 * sg, q), y1 = lerp(y0, E.y + E.h * 0.55, q);
          ctx.strokeStyle = '#ffc93c'; ctx.lineWidth = 10 * (1 - k) + 2; line(x0, y0, x1, y1);
          ctx.strokeStyle = '#fff'; ctx.lineWidth = 3 * (1 - k) + 1; line(x0, y0, x1, y1);
        }
        const rp = f.rev >= 0 ? st.hpos[f.rev] : null;
        if (rp) { const w = 22 * hs * (1 - k * 0.5); ctx.shadowBlur = 0; ctx.globalAlpha = (1 - k) * 0.85; ctx.fillStyle = lin(0, rp.y - 100, 0, rp.y, 'rgba(255,230,140,0)', 'rgba(255,230,140,.9)'); ctx.fillRect(rp.x - w / 2, rp.y - 100, w, 100); }
        ctx.restore();
        if (k < 0.5) { st.shake = Math.max(st.shake, 0.9 * (1 - k)); st.hit = 0.05; }
      } else st.fx.splice(i, 1);
    }
    // floating numbers
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    for (let i = st.nums.length - 1; i >= 0; i--) {
      const n = st.nums[i]; n.t += dt;
      const k = n.t / 0.85; if (k >= 1) { st.nums.splice(i, 1); continue; }
      ctx.save(); ctx.globalAlpha = k < 0.15 ? k / 0.15 : 1 - (k - 0.15) / 0.85;
      ctx.font = '700 ' + (n.big ? 26 : n.crit ? 20 : 14) + 'px ' + FONT;
      ctx.lineWidth = 3.5; ctx.strokeStyle = 'rgba(8,14,34,.9)';
      ctx.fillStyle = n.heal ? '#8dffa8' : n.foe ? '#ff9a8a' : n.crit || n.big ? '#ffe169' : '#fff';
      ctx.strokeText(n.text, n.x, n.y - k * 42); ctx.fillText(n.text, n.x, n.y - k * 42);
      ctx.restore();
    }
    if (sc.nums && sc.nums.length) { sc.nums.forEach(n => st.nums.push({ x: n.foe ? (st.hpos[n.i] || st.hpos[0] || { x: 80 }).x : st.ec.x, y: n.foe ? (st.hpos[n.i] || st.hpos[0] || { y: yA - 60 }).y - 30 : st.ec.y - 24, text: n.text, big: n.big, heal: n.heal, foe: false, t: 0 })); sc.nums.length = 0; }
    if (st.flash > 0) { ctx.fillStyle = 'rgba(255,255,255,' + Math.min(0.55, st.flash).toFixed(2) + ')'; ctx.fillRect(0, 0, cw, ch); st.flash -= dt * 1.6; }
  }

  /* ---------- portraits (independent canvases) ---------- */
  function drawPortrait(el, L) {
    if (L.key && PIMG[L.key]) { drawCover(el, PIMG[L.key]); return true; }   // true = the painted portrait is shown (not the stand-in)
    const c = el.getContext('2d'), s = el.width;
    const E = (x, y, rx, ry) => { c.beginPath(); c.ellipse(x * s, y * s, rx * s, ry * s, 0, 0, TAU); c.fill(); };
    const ln = (x1, y1, x2, y2) => { c.beginPath(); c.moveTo(x1 * s, y1 * s); c.lineTo(x2 * s, y2 * s); c.stroke(); };
    c.clearRect(0, 0, s, s);
    const g = c.createRadialGradient(s * 0.5, s * 0.35, s * 0.05, s * 0.5, s * 0.5, s * 0.75);
    g.addColorStop(0, L.bg[0]); g.addColorStop(1, L.bg[1]); c.fillStyle = g; c.fillRect(0, 0, s, s);
    c.fillStyle = L.coat; E(0.5, 1.02, 0.44, 0.34);
    c.fillStyle = L.accent; E(0.5, 0.8, 0.2, 0.085);
    if (L.hairStyle === 'long') { c.fillStyle = L.hair; E(0.5, 0.52, 0.3, 0.36); }
    if (L.hairStyle === 'hood') { c.fillStyle = L.coat; E(0.5, 0.44, 0.33, 0.36); c.fillStyle = 'rgba(0,0,0,.4)'; E(0.5, 0.46, 0.26, 0.29); }
    c.fillStyle = L.skin; c.fillRect(s * 0.43, s * 0.6, s * 0.14, s * 0.16);
    c.fillStyle = 'rgba(0,0,0,.18)'; c.fillRect(s * 0.43, s * 0.64, s * 0.14, s * 0.08);
    c.fillStyle = L.skin; E(0.29, 0.47, 0.035, 0.05); E(0.71, 0.47, 0.035, 0.05);
    E(0.5, 0.45, 0.21, 0.245);
    c.fillStyle = L.hair;
    if (L.hairStyle === 'mohawk') {
      c.beginPath(); c.moveTo(s * 0.39, s * 0.3); c.lineTo(s * 0.42, s * 0.07); c.lineTo(s * 0.49, s * 0.17); c.lineTo(s * 0.55, s * 0.03); c.lineTo(s * 0.63, s * 0.3); c.closePath(); c.fill();
      E(0.5, 0.26, 0.11, 0.06);
    } else if (L.hairStyle === 'slick') {
      c.beginPath(); c.ellipse(s * 0.5, s * 0.35, s * 0.225, s * 0.19, -0.15, Math.PI, TAU); c.fill();
      c.beginPath(); c.moveTo(s * 0.3, s * 0.34); c.quadraticCurveTo(s * 0.5, s * 0.1, s * 0.74, s * 0.26); c.lineTo(s * 0.7, s * 0.36); c.closePath(); c.fill();
    } else if (L.hairStyle !== 'hood') {
      c.beginPath(); c.ellipse(s * 0.5, s * 0.36, s * 0.222, s * 0.17, 0, Math.PI, TAU); c.fill();
    }
    if (L.cap) {
      c.fillStyle = L.cap; c.beginPath(); c.ellipse(s * 0.5, s * 0.31, s * 0.245, s * 0.15, 0, Math.PI, TAU); c.fill();
      c.fillRect(s * 0.235, s * 0.29, s * 0.53, s * 0.05);
      c.fillStyle = 'rgba(0,0,0,.3)'; c.fillRect(s * 0.235, s * 0.325, s * 0.53, s * 0.02);
      c.fillStyle = '#ff4d4d'; c.fillRect(s * 0.47, s * 0.21, s * 0.06, s * 0.02); c.fillRect(s * 0.49, s * 0.19, s * 0.02, s * 0.06);
    }
    if (L.beard) { c.fillStyle = L.hair; c.beginPath(); c.ellipse(s * 0.5, s * 0.53, s * 0.205, s * 0.19, 0, 0, Math.PI); c.fill(); }
    c.fillStyle = '#fff'; E(0.42, 0.46, 0.04, 0.035); E(0.58, 0.46, 0.04, 0.035);
    c.fillStyle = L.eye || '#23324f'; E(0.425, 0.465, 0.022, 0.027); E(0.585, 0.465, 0.022, 0.027);
    c.strokeStyle = L.hairStyle === 'hood' ? '#111' : L.hair; c.lineWidth = s * 0.024; c.lineCap = 'round';
    ln(0.37, 0.405, 0.46, 0.398); ln(0.54, 0.398, 0.63, 0.405);
    c.strokeStyle = L.beard ? '#f6dcc4' : '#8a3b2e'; c.lineWidth = s * 0.018;
    c.beginPath(); c.arc(s * 0.5, s * 0.545, s * 0.06, 0.18 * Math.PI, 0.82 * Math.PI); c.stroke();
    if (L.goggles) {
      c.fillStyle = '#1c1c22'; c.fillRect(s * 0.28, s * 0.33, s * 0.44, s * 0.035);
      c.fillStyle = '#2a2a33'; E(0.41, 0.345, 0.065, 0.05); E(0.59, 0.345, 0.065, 0.05);
      c.fillStyle = '#ffb02e'; E(0.41, 0.345, 0.045, 0.034); E(0.59, 0.345, 0.045, 0.034);
    }
  }
  function drawEnemy(el, kind) {
    if (PIMG['enemy_' + kind]) { drawCover(el, PIMG['enemy_' + kind]); return true; }
    const c = el.getContext('2d'), s = el.width;
    const E = (x, y, rx, ry) => { c.beginPath(); c.ellipse(x * s, y * s, rx * s, ry * s, 0, 0, TAU); c.fill(); };
    const T = (...p) => { c.beginPath(); for (let i = 0; i < p.length; i += 2) c.lineTo(p[i] * s, p[i + 1] * s); c.closePath(); c.fill(); };
    const bgs = { raider: ['#b5533a', '#3a1414'], wolf: ['#7f9cc4', '#1c2a4a'], yeti: ['#8fd0ff', '#1f4a80'], wraith: ['#b08cff', '#1a0f3d'] };
    c.clearRect(0, 0, s, s);
    const g = c.createRadialGradient(s * 0.5, s * 0.35, s * 0.05, s * 0.5, s * 0.5, s * 0.75);
    g.addColorStop(0, bgs[kind][0]); g.addColorStop(1, bgs[kind][1]); c.fillStyle = g; c.fillRect(0, 0, s, s);
    if (kind === 'raider') {
      c.fillStyle = '#2a2220'; E(0.5, 1.02, 0.46, 0.34);
      c.fillStyle = '#8a8f99'; T(0.14, 0.86, 0.22, 0.62, 0.3, 0.86); T(0.7, 0.86, 0.78, 0.62, 0.86, 0.86);
      c.fillStyle = '#3a2e2a'; E(0.5, 0.46, 0.34, 0.38);
      c.fillStyle = '#9aa0ab'; E(0.5, 0.48, 0.22, 0.26);
      c.fillStyle = '#15151a'; E(0.4, 0.44, 0.085, 0.075); E(0.6, 0.44, 0.085, 0.075);
      c.fillStyle = '#ff4433'; E(0.4, 0.44, 0.055, 0.048); E(0.6, 0.44, 0.055, 0.048);
      c.fillStyle = '#ffd0c8'; E(0.385, 0.425, 0.016, 0.014); E(0.585, 0.425, 0.016, 0.014);
      c.fillStyle = '#26282e'; c.fillRect(s * 0.39, s * 0.56, s * 0.22, s * 0.14);
      c.fillStyle = '#4b4f59'; E(0.39, 0.63, 0.06, 0.06); E(0.61, 0.63, 0.06, 0.06);
    } else if (kind === 'wolf') {
      c.fillStyle = '#93a4bf'; E(0.5, 1.0, 0.4, 0.3);
      c.fillStyle = '#b9c7dc'; T(0.22, 0.42, 0.26, 0.1, 0.44, 0.32); T(0.78, 0.42, 0.74, 0.1, 0.56, 0.32);
      c.fillStyle = '#e69aa6'; T(0.28, 0.36, 0.29, 0.19, 0.38, 0.32); T(0.72, 0.36, 0.71, 0.19, 0.62, 0.32);
      c.fillStyle = '#b9c7dc'; E(0.5, 0.5, 0.3, 0.27);
      c.fillStyle = '#eef3fa'; E(0.5, 0.64, 0.15, 0.14);
      c.fillStyle = '#15202f'; E(0.5, 0.57, 0.05, 0.035);
      c.fillStyle = '#6ff0ff'; T(0.32, 0.43, 0.45, 0.47, 0.34, 0.5); T(0.68, 0.43, 0.55, 0.47, 0.66, 0.5);
      c.fillStyle = '#7a1b22'; E(0.5, 0.7, 0.08, 0.04);
      c.fillStyle = '#fff'; T(0.43, 0.67, 0.47, 0.67, 0.45, 0.75); T(0.53, 0.67, 0.57, 0.67, 0.55, 0.75);
    } else if (kind === 'yeti') {
      c.fillStyle = '#e8d9b0'; T(0.2, 0.34, 0.12, 0.08, 0.34, 0.26); T(0.8, 0.34, 0.88, 0.08, 0.66, 0.26);
      c.fillStyle = '#f4f8ff'; E(0.5, 1.0, 0.48, 0.34); E(0.5, 0.5, 0.38, 0.4);
      for (let i = 0; i < 9; i++) T(0.14 + i * 0.08, 0.2 + Math.abs(4 - i) * 0.03, 0.18 + i * 0.08, 0.08 + Math.abs(4 - i) * 0.035, 0.22 + i * 0.08, 0.2 + Math.abs(4 - i) * 0.03);
      c.fillStyle = '#6f9bd1'; E(0.5, 0.53, 0.23, 0.22);
      c.fillStyle = '#ff3b2f'; E(0.41, 0.48, 0.045, 0.035); E(0.59, 0.48, 0.045, 0.035);
      c.fillStyle = '#1a2740'; c.fillRect(s * 0.33, s * 0.41, s * 0.14, s * 0.03); c.fillRect(s * 0.53, s * 0.41, s * 0.14, s * 0.03);
      c.fillStyle = '#1a2740'; E(0.5, 0.64, 0.12, 0.06);
      c.fillStyle = '#fff'; T(0.42, 0.62, 0.46, 0.62, 0.44, 0.56); T(0.54, 0.62, 0.58, 0.62, 0.56, 0.56);
    } else {
      c.fillStyle = 'rgba(190,240,255,.5)'; E(0.5, 1.0, 0.4, 0.4);
      c.fillStyle = '#9fe9ff'; for (let i = 0; i < 5; i++) T(0.24 + i * 0.13, 0.3, 0.28 + i * 0.13, 0.02 + Math.abs(2 - i) * 0.07, 0.34 + i * 0.13, 0.3);
      c.fillStyle = '#d7f6ff'; E(0.5, 0.46, 0.26, 0.26); c.fillRect(s * 0.36, s * 0.6, s * 0.28, s * 0.16);
      c.fillStyle = '#12092e'; E(0.39, 0.46, 0.085, 0.095); E(0.61, 0.46, 0.085, 0.095); T(0.47, 0.6, 0.53, 0.6, 0.5, 0.53);
      c.fillStyle = '#c77dff'; E(0.39, 0.47, 0.035, 0.035); E(0.61, 0.47, 0.035, 0.035);
      c.fillStyle = '#12092e'; for (let i = 0; i < 4; i++) c.fillRect(s * (0.4 + i * 0.06), s * 0.66, s * 0.018, s * 0.1);
    }
  }
  function drawChest(el) {
    if (SPR.chest) { const x = el.getContext('2d'); x.clearRect(0, 0, el.width, el.height); x.drawImage(SPR.chest.im, 0, 0, el.width, el.height); return; }
    const c = el.getContext('2d'), s = el.width;
    const R = (x, y, w, h, r) => { c.beginPath(); c.roundRect ? c.roundRect(x * s, y * s, w * s, h * s, r * s) : c.rect(x * s, y * s, w * s, h * s); };
    c.clearRect(0, 0, s, s);
    c.lineWidth = s * 0.035; c.strokeStyle = '#5a3200';
    let g = c.createLinearGradient(0, s * 0.45, 0, s * 0.9); g.addColorStop(0, '#f2a91c'); g.addColorStop(1, '#b86a08');
    c.fillStyle = g; R(0.1, 0.46, 0.8, 0.42, 0.06); c.fill(); c.stroke();
    g = c.createLinearGradient(0, s * 0.14, 0, s * 0.5); g.addColorStop(0, '#ffe169'); g.addColorStop(1, '#f2a91c');
    c.fillStyle = g; c.beginPath(); c.moveTo(s * 0.08, s * 0.5); c.quadraticCurveTo(s * 0.08, s * 0.14, s * 0.5, s * 0.14); c.quadraticCurveTo(s * 0.92, s * 0.14, s * 0.92, s * 0.5); c.closePath(); c.fill(); c.stroke();
    c.fillStyle = '#fff3b0'; R(0.2, 0.2, 0.34, 0.05, 0.025); c.fill();
    c.fillStyle = '#8a4b00'; c.fillRect(s * 0.24, s * 0.16, s * 0.07, s * 0.72); c.fillRect(s * 0.69, s * 0.16, s * 0.07, s * 0.72);
    c.fillStyle = '#e9f4ff'; R(0.42, 0.42, 0.16, 0.2, 0.03); c.fill(); c.stroke();
    c.fillStyle = '#5a3200'; c.beginPath(); c.arc(s * 0.5, s * 0.5, s * 0.028, 0, TAU); c.fill(); c.fillRect(s * 0.488, s * 0.5, s * 0.024, s * 0.07);
  }

  return { init, render, hitTest, pick, anchor, burst, scrollBy, scrollInfo, scrollToEnd, scrollToCar, drawBattle, drawPortrait, drawEnemy, drawChest };
})();
