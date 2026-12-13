'use strict';
/* THE LAST STOKER — commander level and badges.
   - Commander level: XP from everything you do. Levels never end; each one gives +1% production for ever,
     gems every level, stars every 5 levels and a boost every 10.
   - Badges: twenty tracks, each with tiers Bronze → Silver → Gold → Platinum → Diamond → Master → … that go on for ever.
     Every new badge pays gems and XP. */
(function () {
  const FL = window.FL, X = window.FLMeta; if (!FL || !X) return;
  const { $, fmt, toast } = FL;
  const S = () => FL.S, RK = () => S().meta.rank;

  /* ======================= COMMANDER LEVEL ======================= */
  const need = L => Math.round(100 * Math.pow(L, 1.6));
  const XP = { wagonUp: 1, drillUp: 1, milestone: 25, raidWin: 15, bossWin: 60, golden: 25, chest: 12, region: 600, legend: 300, heroLevel: 4, build: 40 };
  function addXp(n, x, y) {
    const r = RK(); if (!r || !n) return;
    r.xp += n; r.xpTotal += n; let ups = 0;
    while (r.xp >= need(r.lv)) { r.xp -= need(r.lv); r.lv++; ups++; levelReward(r.lv); }
    if (ups) {
      if (window.FLBoom) window.FLBoom.boom('⭐ ' + r.lv, 'COMMANDER LEVEL', '#7fe9ff');
      FL.emit('sfx:unlock'); FL.afterChange();
    }
  }
  function levelReward(L) {
    const gems = 10 + 2 * L; FL.gain({ gems });
    if (L % 5 === 0 && window.FLWork) window.FLWork.giveStars(2, 'commander level ' + L);
    if (L % 10 === 0) { const b = S().meta.boom; if (b) b.t.mega = Math.max(Date.now(), b.t.mega || 0) + 10 * 60000; }
    toast('⭐ Commander level ' + L + '! +' + gems + ' 💎 · production +1% for ever' + (L % 5 === 0 ? ' · ⭐ +2' : '') + (L % 10 === 0 ? ' · 💥 Mega Boom' : ''), 'good');
  }
  X.mults.push(k => (S().meta && RK() && (k === 'food' || k === 'steel') ? 1 + 0.01 * (RK().lv - 1) : 1));

  /* ======================= BADGES ======================= */
  const TIER = ['Bronze', 'Silver', 'Gold', 'Platinum', 'Diamond', 'Master', 'Grandmaster', 'Legend', 'Mythic', 'Eternal'];
  const TCOL = ['#c98a4b', '#c9d6e6', '#ffd24a', '#7fe9ff', '#b678ff', '#ff6a5a', '#ff8a3c', '#ffe169', '#ff4ad2', '#ffffff'];
  const ROMAN = ['', ' II', ' III', ' IV', ' V', ' VI', ' VII', ' VIII', ' IX', ' X'];
  const tierName = k => TIER[Math.min(k, TIER.length - 1)] + (k >= TIER.length ? (ROMAN[k - TIER.length + 1] || ' ' + (k - TIER.length + 2)) : '');
  const tierCol = k => TCOL[Math.min(k, TCOL.length - 1)];
  const st = k => (RK() && RK().stat[k]) || 0;
  const meta = () => S().meta;
  /* each track: a stat and the first threshold; every next tier needs ×mul more, for ever */
  const TRACKS = [
    { id: 'wup', ico: '⬆️', n: 'Engineer', d: 'wagon levels bought', v: () => st('wagonUp'), b: 25, mul: 3 },
    { id: 'dup', ico: '⛏️', n: 'Driller', d: 'drill levels bought', v: () => st('drillUp'), b: 20, mul: 3 },
    { id: 'ms', ico: '⭐', n: 'Doubler', d: '×2 milestones reached', v: () => st('milestone'), b: 3, mul: 2.5 },
    { id: 'raid', ico: '⚔️', n: 'Raider', d: 'expeditions won', v: () => st('raidWin'), b: 5, mul: 2.5 },
    { id: 'boss', ico: '👑', n: 'Boss Breaker', d: 'bosses defeated', v: () => st('bossWin'), b: 2, mul: 2.5 },
    { id: 'gold', ico: '✨', n: 'Gold Catcher', d: 'Golden Trains caught', v: () => st('golden'), b: 3, mul: 2.5 },
    { id: 'chest', ico: '🎁', n: 'Scavenger', d: 'supply chests opened', v: () => st('chest'), b: 5, mul: 2.5 },
    { id: 'reg', ico: '🗺️', n: 'Pathfinder', d: 'regions reached', v: () => (meta().region ? meta().region.best + 1 : 1), b: 2, mul: 1.6 },
    { id: 'loco', ico: '🚂', n: 'Locomotive', d: 'highest locomotive level', v: () => Math.max(st('locoMax'), FL.wLvl('engine')), b: 10, mul: 2 },
    { id: 'stage', ico: '🚩', n: 'Vanguard', d: 'highest expedition stage', v: () => S().stage, b: 5, mul: 1.8 },
    { id: 'hero', ico: '🦸', n: 'Recruiter', d: 'heroes owned', v: () => Object.keys(S().heroes).length, b: 5, mul: 1.5 },
    { id: 'hlv', ico: '💪', n: 'Trainer', d: 'soldier levels bought', v: () => st('heroLevel'), b: 10, mul: 2.5 },
    { id: 'wagon', ico: '🚃', n: 'Train Builder', d: 'wagons built', v: () => st('build'), b: 3, mul: 2 },
    { id: 'lvl', ico: '🎖️', n: 'Veteran', d: 'commander level', v: () => RK().lv, b: 5, mul: 1.8 },
    { id: 'gems', ico: '💎', n: 'Big Spender', d: 'gems spent', v: () => S().gemsSpent || 0, b: 200, mul: 3 },
    { id: 'stars', ico: '🌟', n: 'Stargazer', d: 'stars earned', v: () => (meta().stars ? meta().stars.total : 0), b: 10, mul: 2.5 },
    { id: 'proj', ico: '🏗️', n: 'Architect', d: 'region projects built', v: () => (meta().depth ? Object.values(meta().depth.proj).reduce((a, o) => a + Object.keys(o).length, 0) : 0), b: 1, mul: 2 },
    { id: 'days', ico: '📅', n: 'Faithful', d: 'login streak days', v: () => (meta().depth ? meta().depth.streak : 0), b: 3, mul: 2 },
    { id: 'leg', ico: '🏆', n: 'Legend Hunter', d: 'legendary locomotives', v: () => (meta().legend ? Object.keys(meta().legend.own).length : 0), b: 1, mul: 2 },
    { id: 'hours', ico: '⏱️', n: 'Stoker', d: 'hours on the rails', v: () => Math.floor((meta().playSec || 0) / 3600), b: 1, mul: 2.5 },
  ];
  const thr = (t, k) => Math.ceil(t.b * Math.pow(t.mul, k));
  const tiersOf = t => { const v = t.v(); let k = 0; while (v >= thr(t, k) && k < 60) k++; return k; };
  const totalBadges = () => TRACKS.reduce((a, t) => a + tiersOf(t), 0);
  function badgeCheck() {
    const r = RK(); if (!r) return;
    TRACKS.forEach(t => {
      const k = tiersOf(t), had = r.got[t.id] || 0;
      if (k > had) {
        for (let i = had; i < k; i++) { FL.gain({ gems: 5 * (i + 1) }); addXp(50 * (i + 1)); }
        r.got[t.id] = k;
        toast('🏅 New badge: ' + t.n + ' · ' + tierName(k - 1) + ' (+' + 5 * k + ' 💎)', 'good');
      }
    });
  }
  function badgesHTML() {
    const tot = totalBadges();
    let h = '<button class="x-btn close" data-action="modal-close">✕</button><h2>🏅 BADGES</h2>' +
      '<p class="sub">Every track goes on for ever: Bronze, Silver, Gold, Platinum, Diamond, Master, Grandmaster, Legend, Mythic, Eternal… Each new badge pays gems and XP. The number is only the goal of the next badge — after it comes a bigger one.</p>' +
      '<div class="star-bal"><b>🏅 ' + fmt(tot) + '</b><small>badges earned</small></div><div class="badge-grid">';
    TRACKS.forEach(t => {
      const k = tiersOf(t), v = t.v(), next = thr(t, k), prev = k ? thr(t, k - 1) : 0, p = Math.max(0, Math.min(1, (v - prev) / Math.max(1, next - prev)));
      h += '<div class="badge-card" style="--bc:' + (k ? tierCol(k - 1) : '#3a4d73') + '"><div class="bc-ico">' + t.ico + '</div><b>' + t.n + '</b><small class="bc-tier">' + (k ? tierName(k - 1) : 'No badge yet') + '</small>' +
        '<small class="bc-next"><span>Next: ' + tierName(k) + '</span> <span class="no-tr">· +' + 5 * (k + 1) + ' 💎</span></small><div class="meter"><i style="width:' + Math.round(p * 100) + '%"></i></div><small>' + fmt(v) + ' / ' + fmt(next) + ' ' + t.d + '</small></div>';
    });
    return h + '</div>';
  }

  /* ======================= LEVEL ON THE AVATAR ======================= */
  FL.hooks.hud.push(() => {
    const r = S().meta && RK(); if (!r) return;
    const av = $('.avatar-frame'); if (!av) return;
    let b = $('#lvl-badge');
    if (!b) { b = document.createElement('span'); b.id = 'lvl-badge'; b.className = 'lvl-badge'; b.dataset.action = 'level-open'; b.innerHTML = '<em></em><i class="xp-bar"><b></b></i>'; av.appendChild(b); }
    const txt = String(r.lv), em = b.firstChild; if (em.textContent !== txt) em.textContent = txt;
    b.lastChild.firstChild.style.width = Math.round(100 * r.xp / need(r.lv)) + '%';
  });
  function levelHTML() {
    const r = RK(), L = r.lv;
    const next = [L + 1, L + 2, L + 3].map(l => '<div class="lv-next"><b>Lv ' + l + '</b><small>💎 ' + (10 + 2 * l) + (l % 5 === 0 ? ' · ⭐ 2' : '') + (l % 10 === 0 ? ' · 💥 Mega Boom' : '') + '</small></div>').join('');
    return '<button class="x-btn close" data-action="modal-close">✕</button><div class="text-center"><h2>🎖️ COMMANDER LEVEL ' + L + '</h2>' +
      '<p class="sub">Everything you do gives XP: upgrades, milestones, expeditions, bosses, Golden Trains, chests, new regions and badges. Every level: production +1% for ever.</p>' +
      '<div class="meter lv-meter"><i style="width:' + Math.round(100 * r.xp / need(L)) + '%"></i></div><div class="h-note">' + fmt(r.xp) + ' / ' + fmt(need(L)) + ' XP · production +' + (L - 1) + '% from levels</div>' +
      '<div class="h-sec" style="text-align:left">NEXT REWARDS</div><div class="lv-row">' + next + '</div>' +
      '<button class="btn wide" style="margin-top:10px" data-action="badges-open">🏅 BADGES · ' + fmt(totalBadges()) + '</button></div>';
  }

  /* ======================= WIRING ======================= */
  FL.hooks.boot.push(() => {
    const m = S().meta; if (!m) return;
    m.rank = Object.assign({ lv: 1, xp: 0, xpTotal: 0, stat: {}, got: {} }, m.rank || {});
    if (!m.rank.seeded) {   /* existing players start with credit for what they already did */
      m.rank.seeded = 1;
      const s = m.stats || {};
      m.rank.stat.raidWin = s.raids || s.raidWin || 0; m.rank.stat.wagonUp = s.upgrades || 0; m.rank.stat.build = Math.max(0, S().wagons.length - 2);
      m.rank.stat.locoMax = FL.wLvl('engine');
      TRACKS.forEach(t => { m.rank.got[t.id] = tiersOf(t); });   // no flood of old badges at once — they count, they just don't pop up
    }
  });
  FL.hooks.emit.push((type, n) => {
    if (!S().meta || !RK()) return;
    const r = RK();
    if (type in XP || type === 'heroLevel') {
      const k = type === 'wagonUp' || type === 'drillUp' ? (n || 1) : 1;
      r.stat[type] = (r.stat[type] || 0) + k;
      addXp(XP[type] * k * (type === 'region' && window.FLRegion ? window.FLRegion.at() : 1));
    }
    if (type === 'wagonUp') r.stat.locoMax = Math.max(r.stat.locoMax || 0, FL.wLvl('engine'));
  });
  let acc = 0;
  FL.hooks.tick.push(dt => { acc += dt; if (acc < 2) return; acc = 0; if (S().meta && RK()) badgeCheck(); });
  Object.assign(FL.ACTIONS, {
    'level-open': () => FL.openModal('level', levelHTML),
    'badges-open': () => FL.openModal('badges', badgesHTML),
  });
  function profileHTML() {
    const r = RK(); if (!r) return '';
    return '<div class="h-sec">🎖️ COMMANDER LEVEL</div><div class="rank-card" data-action="level-open"><span class="rank-lv">' + r.lv + '</span><div class="flex-1 min-w-0"><b>Level {L} · production +{P}% for ever</b>'.replace('{L}', r.lv).replace('{P}', r.lv - 1) +
      '<div class="meter lv-meter"><i id="rank-bar"></i></div><small class="no-tr" id="rank-xp"></small><div class="h-note">Levels never end. Every level adds +1% production and gems.</div></div></div>' +
      '<div class="flex gap-2" style="margin:6px 0 4px"><button class="btn sm flex-1" data-action="level-open">🎖️ LEVEL REWARDS</button><button class="btn sm flex-1" data-action="badges-open">🏅 BADGES · ' + fmt(totalBadges()) + '</button></div>';
  }
  FL.hooks.hud.push(() => {
    const bar = $('#rank-bar'), r = RK(); if (!bar || !r) return;
    bar.style.width = Math.round(100 * r.xp / need(r.lv)) + '%';
    const t = fmt(r.xp) + ' / ' + fmt(need(r.lv)) + ' XP', x = $('#rank-xp'); if (x && x.textContent !== t) x.textContent = t;
  });
  window.FLRank = { addXp, totalBadges, TRACKS, level: () => (RK() ? RK().lv : 1), need, profileHTML };
})();
