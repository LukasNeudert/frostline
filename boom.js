'use strict';
/* THE LAST STOKER — BOOM: the feeling of growth.
   - milestone celebrations (every ×2 becomes a full-screen moment)
   - upgrade combo: quick upgrades in a row raise a short production multiplier
   - the Golden Train: rolls by every few minutes, tap it for ×10 production
   - the VIP Shop: timed boosts and permanent multipliers bought with gems (gems spent raise the VIP level)
   - auto-upgrade (VIP 3) and the welcome-back screen with what the train earned while you were away */
(function () {
  const FL = window.FL, X = window.FLMeta; if (!FL || !X) return;
  const { $, now, fmt, toast } = FL;
  const S = () => FL.S, B = () => S().meta.boom;
  const MIN = 60000, HOUR = 3600000;
  const left = k => Math.max(0, ((B() && B().t[k]) || 0) - now());
  const on = k => left(k) > 0;

  /* ---------- multipliers ---------- */
  let combo = 0, comboUntil = 0;
  const comboK = () => (now() < comboUntil && combo >= 2 ? Math.min(3, 1 + 0.25 * (combo - 1)) : 1);
  const permK = () => Math.pow(2, (B() && B().perm) || 0);
  const boostK = () => (on('turbo') ? 2 : 1) * (on('mega') ? 5 : 1) * (on('golden') ? 10 : 1);
  X.mults.push(k => {
    if (!S().meta || !B()) return 1;
    if (k === 'food' || k === 'steel') return permK() * boostK() * comboK();
    return 1;
  });

  /* ---------- the big "×2!" moment ---------- */
  let flashN = 0, flashT = null;
  function boom(big, small, color) {
    let el = $('#boom-flash');
    if (!el) { el = document.createElement('div'); el.id = 'boom-flash'; document.body.appendChild(el); }
    el.innerHTML = '<b>' + big + '</b><small>' + small + '</small>';
    el.style.setProperty('--bc', color || '#ffe169');
    el.classList.remove('on'); void el.offsetWidth; el.classList.add('on');
    FL.shake(true);
  }
  FL.hooks.emit.push((type, n) => {
    if (!S().meta || !B()) return;
    if (type === 'milestone') {
      flashN++; clearTimeout(flashT);
      flashT = setTimeout(() => { const m = Math.pow(2, flashN); flashN = 0; boom('×' + fmt(m) + '!', 'OUTPUT MULTIPLIED', '#ffe169'); }, 60);
    }
    if (type === 'wagonUp') {
      const t = now();
      combo = t < comboUntil ? combo + 1 : 1; comboUntil = t + 5000;
      if (combo === 3 || combo === 5 || combo === 9) { const k = comboK(); FL.floatText('COMBO ×' + k.toFixed(k % 1 ? 2 : 0).replace(/0$/, '') + '!', innerWidth / 2, innerHeight * 0.38, '#ff8a3c', true); FL.emit('sfx:claim'); }
    }
  });

  /* ---------- the Golden Train ---------- */
  function scheduleGold(t) { const fast = on('rush'); B().nextGold = t + (fast ? 70 + Math.random() * 60 : 180 + Math.random() * 180) * 1000 * (window.FLWork ? window.FLWork.gold() : 1); }
  function spawnGold() {
    if ($('#gold-train')) return;
    const el = document.createElement('button');
    el.id = 'gold-train'; el.dataset.action = 'gold-tap'; el.innerHTML = '<img src="assets/loco_l4.webp" alt=""><b>×10</b>';
    el.title = 'The Golden Train — tap it!';
    document.body.appendChild(el);
    setTimeout(() => el.remove(), 13000);
  }
  function tapGold() {
    const el = $('#gold-train'); if (el) el.remove();
    B().t.golden = Math.max(now(), B().t.golden || 0) + 30000 * (window.FLMods ? window.FLMods.gold() : 1); B().golds = (B().golds || 0) + 1; FL.emit('golden');
    boom('×10', 'GOLD RUSH · 30 s', '#ffd24a'); FL.emit('sfx:unlock'); FL.afterChange();
  }

  /* ---------- VIP shop ---------- */
  const BOOSTS = [
    { id: 'turbo', ico: '🔥', n: 'Turbo Boiler', d: 'Food and Steel ×2 for 1 hour', ms: HOUR, gems: 100 },
    { id: 'mega', ico: '💥', n: 'Mega Boom', d: 'Food and Steel ×5 for 10 minutes', ms: 10 * MIN, gems: 150 },
    { id: 'rush', ico: '✨', n: 'Gold Fever', d: 'The Golden Train comes 3× more often for 1 hour', ms: HOUR, gems: 80 },
  ];
  const permCost = () => Math.round(1000 * Math.pow(3, B().perm || 0));
  const SHIFT_COST = 800, AUTO_VIP = 3, AUTO_COST = 1500;
  const vaultH = () => Math.min(12, 0.1 * FL.wLvl('vault'));   /* Cargo Vaults: every level +6 minutes of offline work, up to +12 h */
  const offCap = () => ((B() && B().shift ? 12 : 4) + (window.FLWork ? window.FLWork.offH() : 0) + vaultH()) * 3600;
  const nextVip = () => FL.D.VIP_STEPS.find(t => S().gemsSpent < t);
  function vipHTML() {
    const b = B(), v = FL.vipLevel(), nx = nextVip(), prev = FL.D.VIP_STEPS[v - 2] || 0;
    const pct = nx ? Math.round(100 * (S().gemsSpent - prev) / (nx - prev)) : 100;
    const btn = (ok, act, data, label) => '<button class="btn sm ' + (ok ? 'green' : 'ghost off') + '" data-action="' + act + '"' + data + '>' + label + '</button>';
    const payHTML = window.FLPay ? window.FLPay.html() : window.FLRewardHTML ? window.FLRewardHTML() : '';
    let h = '<button class="x-btn close pk-close" data-action="modal-close">✕</button>' + (payHTML ? '' : '<h2>🛒 SHOP</h2>') + (payHTML ? payHTML + '<div class="h-sec">👑 VIP · ' + (window.L10n && window.L10n.lang === 'en' ? 'spend gems' : 'za diamanty') + '</div>' : '') +
      '<p class="sub">Every gem you spend raises your VIP level. Each level: production +3% forever. You have 💎 ' + fmt(S().res.gems) + '.</p>' +
      '<div class="vip-head"><b>VIP ' + v + '</b><div class="meter"><i style="width:' + pct + '%"></i></div><small>' + (nx ? fmt(S().gemsSpent) + ' / ' + fmt(nx) + ' 💎 spent to VIP ' + (v + 1) : 'Top VIP level') + '</small></div>';
    h += '<div class="h-sec">⚡ BOOSTS — buy again to add more time</div>' + BOOSTS.map(o => '<div class="offer"><span class="o-ico">' + o.ico + '</span><div class="o-txt"><b>' + o.n + '</b><small>' + o.d + (on(o.id) ? ' · active <span class="cd" data-until="' + b.t[o.id] + '"></span>' : '') + '</small></div>' +
      btn(S().res.gems >= o.gems, 'vip-boost', ' data-id="' + o.id + '"', '💎 ' + o.gems) + '</div>').join('');
    h += '<div class="h-sec">♾️ FOREVER</div>' +
      '<div class="offer"><span class="o-ico">👑</span><div class="o-txt"><b>Eternal Multiplier · level ' + (b.perm || 0) + '</b><small>Food and Steel ×2 forever, again with every level (now ×' + fmt(permK()) + ')</small></div>' + btn(S().res.gems >= permCost(), 'vip-perm', '', '💎 ' + fmt(permCost())) + '</div>' +
      '<div class="offer"><span class="o-ico">🤖</span><div class="o-txt"><b>Auto-Upgrade</b><small>' + (b.auto ? 'Upgrades your cheapest wagon by itself every few seconds' : 'Needs VIP ' + AUTO_VIP + ' · upgrades your cheapest wagon by itself') + '</small></div>' +
      (b.auto ? btn(true, 'vip-auto-toggle', '', b.autoOn ? 'ON' : 'OFF') : btn(v >= AUTO_VIP && S().res.gems >= AUTO_COST, 'vip-auto', '', v >= AUTO_VIP ? '💎 ' + fmt(AUTO_COST) : '🔒 VIP ' + AUTO_VIP)) + '</div>' +
      '<div class="offer"><span class="o-ico">⏳</span><div class="o-txt"><b>Long Shift</b><small>The train earns while you are away for up to 12 hours instead of 4</small></div>' + (b.shift ? '<span class="chip">✔ Owned</span>' : btn(S().res.gems >= SHIFT_COST, 'vip-shift', '', '💎 ' + fmt(SHIFT_COST))) + '</div>';
    h += '<button class="btn sm wide ghost" style="margin-top:6px" data-action="shop" data-res="gems">🎁 FREE GEM CACHE & SUPPLIES</button>';
    return h;
  }
  const spend = g => { if (S().res.gems < g) { toast('Not enough gems', 'bad'); return false; } FL.pay({ gems: g }); FL.emit('sfx:claim'); return true; };

  /* ---------- auto-upgrade ---------- */
  function autoStep() {
    const s = S(), D = FL.D; let best = -1, bc = Infinity;
    s.wagons.forEach((w, i) => { if (w.level >= D.MAX_WAGON) return; const c = FL.upCost(w.type, w.level), sum = Object.keys(c).reduce((a, k) => a + c[k], 0); if (FL.canAfford(c) && sum < bc) { bc = sum; best = i; } });
    if (best < 0) return;
    const w = s.wagons[best], c = FL.upCost(w.type, w.level);
    FL.pay(c); w.level++;
    if (w.level % 25 === 0) { toast('⭐ MILESTONE! ' + D.WAGONS[w.type].name + ' reached Lv ' + w.level + ' — output ×2!', 'good'); FL.emit('milestone'); }
    FL.afterChange();
  }

  /* ---------- welcome back ---------- */
  function welcome(r) {
    if (!r || (!r.food && !r.steel) || r.sec < 60) return false;
    const hrs = r.sec / 3600, t = hrs >= 1 ? hrs.toFixed(1).replace('.0', '') + ' h' : Math.round(r.sec / 60) + ' min';
    const html = '<div class="text-center"><h2>🚂 WELCOME BACK</h2><p class="sub">The train kept rolling for ' + t + ' while you were away.</p>' +
      '<div class="wb-nums"><div><b>+' + fmt(r.food) + '</b><small>🍖 Food</small></div><div><b>+' + fmt(r.steel) + '</b><small>🔩 Steel</small></div></div>' +
      (r.capped ? '<p class="h-note">The train only works ' + (offCap() / 3600).toFixed(1).replace('.0', '') + ' hours on its own. 🏦 Cargo Vaults add more hours.' + (B().shift ? '' : ' The Long Shift in the VIP Shop adds 8.') + '</p>' : '') +
      '<button class="btn wide" data-action="modal-close">COLLECT</button></div>';
    setTimeout(() => { if (FL.ui.modal) return toast('While you were away: +' + fmt(r.food) + ' 🍖  +' + fmt(r.steel) + ' 🔩', 'good'); FL.openModal('welcome', () => html); boom('+' + fmt(r.steel), 'STEEL WHILE YOU WERE AWAY', '#ffd98a'); FL.emit('sfx:claim'); }, 700);
    return true;
  }

  /* ---------- boost chips in the event row ---------- */
  window.FLBarChips = (window.FLBarChips || []).concat([() => {
    if (!S().meta || !B()) return '';
    let h = '';
    if (on('golden')) h += '<span class="live-chip boost gold">✨ ×10 <span class="cd" data-until="' + B().t.golden + '"></span></span>';
    if (on('mega')) h += '<button class="live-chip boost" data-action="vip-open">💥 ×5 <span class="cd" data-until="' + B().t.mega + '"></span></button>';
    if (on('turbo')) h += '<button class="live-chip boost" data-action="vip-open">🔥 ×2 <span class="cd" data-until="' + B().t.turbo + '"></span></button>';
    if (comboK() > 1) h += '<span class="live-chip boost combo">⚡ ×' + comboK().toFixed(2).replace(/\.?0+$/, '') + '</span>';
    return h;
  }]);

  FL.hooks.boot.push(() => {
    const m = S().meta; if (!m) return;
    m.boom = Object.assign({ perm: 0, auto: false, autoOn: true, shift: false, t: {}, nextGold: 0, golds: 0 }, m.boom || {});
    m.boom.t = m.boom.t || {};
    if (!m.boom.nextGold) scheduleGold(now() - 120000);
  });
  let acc = 0, aacc = 0;
  FL.hooks.tick.push(dt => {
    if (!S().meta || !B()) return;
    acc += dt; aacc += dt;
    if (acc >= 1) {
      acc = 0; const t = now();
      if (FL.ui.modal === 'vip') document.querySelectorAll('#modal-card .cd').forEach(e => { e.textContent = FL.fmtTime(+e.dataset.until - t); });
      const ready = S().stage >= 3 || (S().meta.tut && S().meta.tut.done);
      if (ready && t >= B().nextGold && !FL.ui.modal && !FL.ui.map && !(FL.ui.battle && !FL.ui.battle.over)) { spawnGold(); scheduleGold(t); }
    }
    if (aacc >= 3) { aacc = 0; if (B().auto && B().autoOn && !FL.ui.battle) autoStep(); }
  });
  Object.assign(FL.ACTIONS, {
    'gold-tap': tapGold,
    'vip-open': () => FL.openModal('vip', vipHTML),
    'vip-boost': el => { const o = BOOSTS.find(x => x.id === el.dataset.id); if (!o || !spend(o.gems)) return; B().t[o.id] = Math.max(now(), B().t[o.id] || 0) + o.ms; if (o.id === 'rush') scheduleGold(now()); boom(o.ico, o.n.toUpperCase(), '#ff8a3c'); FL.refreshModal(); FL.afterChange(); },
    'vip-perm': () => { const c = permCost(); if (!spend(c)) return; B().perm = (B().perm || 0) + 1; boom('×' + fmt(permK()), 'FOREVER', '#ffd24a'); FL.refreshModal(); FL.afterChange(); },
    'vip-auto': () => { if (FL.vipLevel() < AUTO_VIP) return toast('Auto-Upgrade needs VIP ' + AUTO_VIP, 'bad'); if (!spend(AUTO_COST)) return; B().auto = true; B().autoOn = true; toast('🤖 Auto-Upgrade is on', 'good'); FL.refreshModal(); FL.afterChange(); },
    'vip-auto-toggle': () => { B().autoOn = !B().autoOn; FL.refreshModal(); FL.save(); },
    'vip-shift': () => { if (!spend(SHIFT_COST)) return; B().shift = true; toast('⏳ Long Shift: the train now earns for up to 12 hours while you are away', 'good'); FL.refreshModal(); FL.afterChange(); },
  });
  window.FLBoom = { welcome, offCap, boom, vaultH };
})();
