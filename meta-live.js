'use strict';
/* THE LAST STOKER — meta layer, part 2: the 30-day Survival Pass and the Clan Headquarters
   (vault, clan tech, daily clan boss, clan shop). Clanmates are simulated; nothing here talks to a server. */
(function () {
  const FL = window.FL, X = window.FLMeta, { D, $, now, fmt, toast, shake, clamp } = FL;
  const { M, S, DAY, dayKey, stat, ITEMS, grant, rewardChips, refreshHub } = X;
  const cd = until => '<span class="cd" data-until="' + until + '"></span>';
  const midnight = () => { const d = new Date(); d.setHours(24, 0, 0, 0); return d.getTime(); };

  /* =====================================================================  SURVIVAL PASS  */
  const XP_PER = 250, MAX_LV = 50, SEASON = 30 * DAY, GOLD_COST = 1200;
  const DAILY = [
    { id: 'd_login', text: 'Daily check-in', stat: 'login', target: 1, xp: 50 },
    { id: 'd_raid', text: 'Win 3 Expeditions', stat: 'raidWin', target: 3, xp: 60 },
    { id: 'd_up', text: 'Upgrade wagons 4 times', stat: 'upgrade', target: 4, xp: 50 },
    { id: 'd_hero', text: 'Level up heroes 3 times', stat: 'heroLevel', target: 3, xp: 40 },
    { id: 'd_chest', text: 'Claim 2 supply chests', stat: 'chest', target: 2, xp: 40 },
    { id: 'd_fix', text: 'Repair 2 wagon faults', stat: 'fix', target: 2, xp: 40 },
    { id: 'd_steel', text: 'Produce 3,000 steel', stat: 'steel', target: 3000, xp: 50 },
  ];
  const WEEKLY = [
    { id: 'w_raid', text: 'Win 20 Expeditions', stat: 'raidWin', target: 20, xp: 250 },
    { id: 'w_boss', text: 'Defeat 2 bosses', stat: 'bossWin', target: 2, xp: 300 },
    { id: 'w_res', text: 'Complete 4 researches', stat: 'research', target: 4, xp: 250 },
    { id: 'w_fuse', text: 'Fuse 2 gear pieces', stat: 'fuse', target: 2, xp: 200 },
    { id: 'w_map', text: 'Finish 6 map expeditions', stat: 'mapJob', target: 6, xp: 250 },
    { id: 'w_gems', text: 'Spend 300 gems', stat: 'gemsSpent', target: 300, xp: 200 },
    { id: 'w_clan', text: 'Attack the Clan Boss 5 times', stat: 'clanHit', target: 5, xp: 250 },
  ];
  const P = () => M().pass;
  function passCheck() {
    const m = M(), t = now();
    if (!m.pass || t >= m.pass.start + SEASON) {
      if (m.pass) toast('🎖 A new Survival Pass season has begun!', 'good');
      m.pass = { season: m.pass ? m.pass.season + 1 : 1, start: t, xp: 0, free: {}, gold: {}, premium: false, dKey: '', dBase: {}, dClaim: {}, wKey: -1, wBase: {}, wClaim: {} };
    }
    const p = m.pass, wk = Math.floor((t - p.start) / (7 * DAY));
    if (p.dKey !== dayKey()) { p.dKey = dayKey(); p.dBase = Object.assign({}, m.stats); p.dClaim = {}; m.stats.login = (m.stats.login || 0) + 1; }
    if (p.wKey !== wk) { p.wKey = wk; p.wBase = Object.assign({}, m.stats); p.wClaim = {}; }
  }
  const passLv = () => Math.min(MAX_LV, 1 + Math.floor(P().xp / XP_PER));
  const prog = (t, base) => clamp(Math.floor(stat(t.stat) - (base[t.stat] || 0)), 0, t.target);
  function passReward(l, gold) {
    if (gold) {
      if (l === 25) return { skin: 'gold', gems: 200 };
      if (l === 50) return { hero: true, gems: 300 };
      if (l % 10 === 0) return { gems: 250, items: { rareCrate: 1, speed60: 2 } };
      if (l % 5 === 0) return { gems: 120, items: { ticket: 2 } };
      return [{ gems: 60 }, { items: { shard: 15 } }, { items: { speed60: 1 } }, { items: { resChest: 2 } }, { items: { shield: 1 } }][l % 5];
    }
    if (l % 10 === 0) return { gems: 100, items: { rareCrate: 1 } };
    if (l % 5 === 0) return { gems: 50, items: { speed60: 1 } };
    return [{ gems: 20 }, { items: { speed5: 1 } }, { items: { fuel: 1 } }, { items: { shard: 5 } }][l % 4];
  }
  const canClaim = (l, gold) => l <= passLv() && !(gold ? P().gold : P().free)[l] && (!gold || P().premium);
  function passBadge() {
    let n = 0;
    for (let l = 1; l <= passLv(); l++) { if (canClaim(l, false)) n++; if (canClaim(l, true)) n++; }
    DAILY.forEach(t => { if (!P().dClaim[t.id] && prog(t, P().dBase) >= t.target) n++; });
    WEEKLY.forEach(t => { if (!P().wClaim[t.id] && prog(t, P().wBase) >= t.target) n++; });
    return n;
  }
  function cellHTML(l, gold) {
    const r = passReward(l, gold), claimed = (gold ? P().gold : P().free)[l], ready = canClaim(l, gold), locked = gold && !P().premium;
    return '<button class="pass-cell ' + (gold ? 'gold ' : '') + (claimed ? 'claimed' : ready ? 'ready' : l > passLv() ? 'future' : '') + (locked ? ' locked' : '') + '" data-action="pass-claim" data-l="' + l + '" data-g="' + (gold ? 1 : 0) + '">' +
      rewardChips(r) + (claimed ? '<i class="pc-mark">✔</i>' : locked ? '<i class="pc-mark">🔒</i>' : '') + '</button>';
  }
  function taskHTML(t, base, claims, weekly) {
    const v = prog(t, base), done = v >= t.target, claimed = claims[t.id];
    return '<div class="task-row' + (done && !claimed ? ' ready' : '') + (claimed ? ' full' : '') + '"><div class="flex-1 min-w-0"><div class="flex justify-between gap-2"><b>' + t.text + '</b><span>' + fmt(v) + ' / ' + fmt(t.target) + '</span></div>' +
      '<div class="meter"><i style="width:' + (v / t.target * 100) + '%"></i></div></div>' +
      (claimed ? '<div class="btn sm ghost off">DONE</div>' : done ? '<button class="btn sm green" data-action="pass-task" data-id="' + t.id + '" data-w="' + (weekly ? 1 : 0) + '">+' + t.xp + ' XP</button>' : '<div class="task-xp">+' + t.xp + ' XP</div>') + '</div>';
  }
  function passHTML() {
    const p = P(), lv = passLv(), into = lv >= MAX_LV ? XP_PER : p.xp % XP_PER, n = passBadge();
    let cols = '';
    for (let l = 1; l <= MAX_LV; l++) cols += '<div class="pass-col' + (l === lv ? ' cur' : '') + (l <= lv ? ' got' : '') + '">' + cellHTML(l, false) + '<div class="pass-lv">' + l + '</div>' + cellHTML(l, true) + '</div>';
    return '<div class="pass-head"><div class="pass-badge"><small>SEASON ' + p.season + '</small><b>' + lv + '</b><small>LEVEL</small></div><div class="flex-1 min-w-0">' +
      '<div class="flex justify-between gap-2 flex-wrap"><b class="text-lg">🎖 SURVIVAL PASS</b><span class="h-note">Season ends in ' + Math.max(0, Math.ceil((p.start + SEASON - now()) / DAY)) + ' days</span></div>' +
      '<div class="meter pass-xp"><i style="width:' + (into / XP_PER * 100) + '%"></i></div><div class="h-note">' + (lv >= MAX_LV ? 'Max level reached' : into + ' / ' + XP_PER + ' XP to level ' + (lv + 1)) + ' · finish daily and weekly tasks to earn XP</div></div>' +
      '<div class="flex flex-col gap-2">' + (n ? '<button class="btn sm green" data-action="pass-all">CLAIM ALL (' + n + ')</button>' : '') +
      (p.premium ? '<span class="chip gold">✨ GOLD PASS ACTIVE</span>' : '<button class="btn sm gold pass-buy" data-action="pay-pick" data-id="pass">✨ GOLD PASS+ · 149 Kč<small>+10 levels now</small></button><button class="btn sm ghost" data-action="pass-gold">✨ GOLD · 💎 ' + GOLD_COST + '</button>') + '</div></div>' +
      '<div class="pass-rows"><span>FREE</span><span></span><span class="g">GOLD</span></div><div class="pass-track" data-keep="pass">' + cols + '</div>' +
      '<div class="task-cols"><div><div class="h-sec">DAILY TASKS · resets in ' + cd(midnight()) + '</div>' + DAILY.map(t => taskHTML(t, p.dBase, p.dClaim, false)).join('') + '</div>' +
      '<div><div class="h-sec">WEEKLY TASKS · resets in ' + Math.max(1, Math.ceil((p.start + (p.wKey + 1) * 7 * DAY - now()) / DAY)) + ' days</div>' + WEEKLY.map(t => taskHTML(t, p.wBase, p.wClaim, true)).join('') + '</div></div>';
  }
  function passClaim(l, gold, quiet) {
    if (!canClaim(l, gold)) { if (!quiet) toast(gold && !P().premium ? 'Activate the Gold Pass to claim the bottom row' : l > passLv() ? 'Reach pass level ' + l + ' first' : 'Already claimed'); return false; }
    (gold ? P().gold : P().free)[l] = 1;
    grant(passReward(l, gold), FL.ui.mx, FL.ui.my - 20);
    if (!quiet) { shake(); FL.afterChange(); refreshHub(); }
    return true;
  }
  function taskClaim(id, weekly, quiet) {
    const t = (weekly ? WEEKLY : DAILY).find(x => x.id === id), p = P(), claims = weekly ? p.wClaim : p.dClaim;
    if (!t || claims[id] || prog(t, weekly ? p.wBase : p.dBase) < t.target) return false;
    const before = passLv();
    claims[id] = 1; p.xp += t.xp;
    if (!quiet) { FL.floatText('+' + t.xp + ' PASS XP', FL.ui.mx, FL.ui.my - 20, '#ffe169', true); if (passLv() > before) { toast('🎖 Survival Pass level ' + passLv() + '!', 'good'); shake(true); } FL.afterChange(); refreshHub(); }
    return true;
  }
  const scrollToLevel = () => setTimeout(() => { const tr = $('.pass-track'), c = $('.pass-col.cur'); if (tr && c) tr.scrollLeft = Math.max(0, c.offsetLeft - tr.clientWidth / 2 + 40); }, 30);

  /* =====================================================================  CLAN HQ  */
  const rnd = i => { const s = Math.sin(i * 91.7 + 13.3) * 43758.5453; return s - Math.floor(s); };
  const NAMES = D.CHAT.names.concat(['Bjorn', 'Astrid_K', 'ZedLine', 'Mako', 'Runa', 'DaxVolt', 'OldOleg']);
  const C = () => M().clan;
  const CTECH = [
    { id: 'granary', icon: '🌾', name: 'Shared Granaries', k: 'food', per: 5, unit: '% Food output', sign: '+' },
    { id: 'alloy', icon: '⚙️', name: 'Alloy Exchange', k: 'steel', per: 5, unit: '% Steel output', sign: '+' },
    { id: 'drums', icon: '🥁', name: 'War Drums', k: 'atk', per: 5, unit: '% attack in every battle', sign: '+' },
    { id: 'convoy', icon: '🚚', name: 'Coal Convoys', k: 'coal', per: 4, unit: '% Coal burn', sign: '-' },
  ];
  const CT_MAX = 5;
  const ctCost = l => { const v = Math.round(2000 * Math.pow(1.8, l) / 100) * 100; return { coal: v, food: Math.round(v * 1.2), steel: v }; };
  const SHOP = [
    { id: 'fuel', price: 15, stock: 5 }, { id: 'resChest', price: 30, stock: 3 }, { id: 'speed60', price: 40, stock: 2 }, { id: 'shield', price: 45, stock: 1 },
    { id: 'shard', price: 50, stock: 2, n: 10 }, { id: 'ticket', price: 60, stock: 1 }, { id: 'rareCrate', price: 150, stock: 1 },
  ];
  const BOSS_REWARD = { gems: 60, coins: 80, items: { speed60: 1, shard: 10, rareCrate: 1 } };
  function clanCheck() {
    const m = M(), t = now();
    if (!m.clan) m.clan = { coins: 0, vault: { coal: 8000, food: 12000, steel: 9000 }, vaultAt: t, donated: 0, dayCoins: { key: '', n: 0 }, tech: {}, boss: { key: '' }, shop: { key: '', bought: {} }, checkin: '' };
    const c = m.clan, hrs = Math.min(12, (t - c.vaultAt) / 3600000);
    const sz = X.clanSize ? Math.min(1, X.clanSize() / 14) : 1;
    if (hrs > 0.003) { c.vault.coal += 600 * hrs * sz; c.vault.food += 900 * hrs * sz; c.vault.steel += 700 * hrs * sz; c.vaultAt = t; }   // clanmates keep donating
    const day = dayKey();
    if (c.boss.key !== day) c.boss = { key: day, max: Math.max(150000, Math.round(FL.totalPower() * 40)), dmg: 0, hits: 0, claimed: false };
    if (c.shop.key !== day) c.shop = { key: day, bought: {} };
    if (c.dayCoins.key !== day) c.dayCoins = { key: day, n: 0 };
  }
  X.mults.push(k => {
    const c = M() && M().clan; if (!c || (c.info && !c.info.in)) return 1;
    const t = CTECH.find(x => x.k === k); if (!t) return 1;
    return 1 + (t.sign === '-' ? -1 : 1) * t.per / 100 * (c.tech[t.id] || 0);
  });
  const clanLv = () => 1 + CTECH.reduce((a, t) => a + (C().tech[t.id] || 0), 0);
  const dayFrac = () => 1 - (midnight() - now()) / DAY;
  const members = () => {
    const base = Math.max(1500, FL.totalPower());
    const roster = X.clanRoster ? X.clanRoster() : NAMES.map((n, i) => ({ n, i }));
    return roster.map(r => { const n = r.n, i = r.i; return { name: n, role: r.role, power: Math.round(base * (0.45 + rnd(i) * 1.3)), don: Math.round((400 + rnd(i + 30) * 4200) * (0.4 + dayFrac())), w: 0.4 + rnd(i + 60), act: ['🟢 Online', '🟢 Raiding', '🟡 30 min ago', '🟢 Donating', '⚪ 5 h ago', '🟡 1 h ago'][Math.floor(rnd(i + 90 + Math.floor(dayFrac() * 6)) * 6)] }; });
  };
  const mateDmg = () => C().boss.max * 0.78 * Math.pow(dayFrac(), 0.8) * (X.clanSize ? Math.min(1, X.clanSize() / 14) : 1);
  const bossLeft = () => Math.max(0, C().boss.max - mateDmg() - C().boss.dmg);
  const HITS = 3;
  const clanBadge = () => (C().info && !C().info.in) ? (X.clanGateBadge ? X.clanGateBadge() : 0) : (X.clanExtraBadge ? X.clanExtraBadge() : 0) + (C().checkin !== dayKey() ? 1 : 0) + (C().boss.hits < HITS && bossLeft() > 0 ? 1 : 0) + (bossLeft() <= 0 && !C().boss.claimed ? 1 : 0);

  function clanHTML() {
    const c = C(), sub = FL.ui.clanTab || 'home', ci = c.info || { name: 'FROSTBORN', crest: '❄️', tag: 'FRB' };
    if (c.info && !c.info.in && X.clanGate) return X.clanGate();
    const subs = [['home', '🏰 Headquarters'], ['vault', '🏦 Vault'], ['tech', '🧪 Clan Tech'], ['boss', '🧊 Clan Boss'], ['shop', '🛒 Clan Shop']].concat(X.clanSubs || []);
    let h = '<div class="clan-banner"><div class="clan-crest">' + ci.crest + '</div><div class="flex-1"><b>' + FL.escHTML(ci.name) + ' <span class="h-note">[' + FL.escHTML(ci.tag || '') + ']</span></b><small>Clan level ' + clanLv() + ' · ' + (members().length + 1) + ' / 20 members · ' + (ci.role === 'leader' ? 'you are the leader' : 'simulated clanmates') + '</small></div>' +
      '<div class="clan-coins">🪙 <b>' + fmt(c.coins) + '</b><small>Clan Coins</small></div></div>' +
      '<div class="sub-tabs">' + subs.map(s => '<button class="sub-tab ' + (s[0] === sub ? 'on' : '') + '" data-action="clan-tab" data-v="' + s[0] + '">' + s[1] + '</button>').join('') + '</div>';
    const extraSub = X.clanSub && (X.clanSubs || []).some(s => s[0] === sub) ? X.clanSub(sub) : null;
    if (extraSub != null) h += extraSub;
    else if (sub === 'home') {
      const list = members().concat([{ name: M().name + ' (you)', role: ci.role, power: FL.totalPower(), don: Math.round(c.donated), me: true, act: '🟢 Online' }]).sort((a, b) => b.power - a.power);
      h += '<div class="hub-sum">' + (c.checkin !== dayKey() ? '<button class="btn sm green" data-action="clan-checkin">📅 DAILY CHECK-IN · +20 🪙</button>' : '<span class="chip">✔ Checked in today</span>') +
        ' Clan Tech bonuses apply to you all the time. Donate to the Vault and hit the Clan Boss to earn Clan Coins.</div>' +
        '<div class="clan-table"><div class="ct-head"><span>#</span><span>MEMBER</span><span>POWER</span><span>DONATED</span><span>ACTIVITY</span></div>' +
        list.map((m, i) => '<div class="ct-row' + (m.me ? ' me' : '') + '"><span>' + (i + 1) + '</span><span>' + (m.role === 'leader' || (!c.info && i === 0) ? '👑 ' : m.role === 'officer' ? '⭐ ' : '') + m.name + '</span><span>⚔️ ' + fmt(m.power) + '</span><span>' + fmt(m.don) + '</span><span>' + m.act + '</span></div>').join('') + '</div>';
    } else if (sub === 'vault') {
      const cap = Math.max(0, 300 - c.dayCoins.n);
      h += '<div class="hub-sum">Everyone pours supplies into the shared Vault; it pays for Clan Tech. You earn <b>1 🪙 per 50</b> donated (today: ' + cap + ' 🪙 left of 300). Lifetime donated: <b>' + fmt(c.donated) + '</b>.</div><div class="vault-grid">' +
        ['coal', 'food', 'steel'].map(k => '<div class="vault-card"><span class="v-ico">' + D.RES[k].icon + '</span><b>' + fmt(c.vault[k]) + '</b><small>' + D.RES[k].name + ' in the Vault</small>' +
          '<div class="flex gap-2 justify-center">' + [500, 2000].map(a => '<button class="btn sm ' + (S().res[k] >= a ? 'green' : 'ghost off') + '" data-action="clan-donate" data-k="' + k + '" data-n="' + a + '">GIVE ' + fmt(a) + '</button>').join('') + '</div>' +
          '<small>You have ' + fmt(S().res[k]) + '</small></div>').join('') + '</div>';
    } else if (sub === 'tech') {
      h += '<div class="hub-sum">Clan Tech is paid from the shared Vault and boosts every member. Vault: 🪨 ' + fmt(c.vault.coal) + ' · 🍖 ' + fmt(c.vault.food) + ' · 🔩 ' + fmt(c.vault.steel) + '</div><div class="tech-list" style="--tc:#7fe9ff">' +
        CTECH.map(t => {
          const l = c.tech[t.id] || 0, max = l >= CT_MAX, cost = ctCost(l), ok = !max && ['coal', 'food', 'steel'].every(k => c.vault[k] >= cost[k]);
          return '<div class="tech-card' + (max ? ' max' : '') + '"><div class="d-ico">' + t.icon + '</div><div class="flex-1 min-w-0"><div class="flex justify-between"><b>' + t.name + '</b><span class="tech-lv">Lv ' + l + ' / ' + CT_MAX + '</span></div>' +
            '<div class="tech-fx"><span>' + (l ? t.sign + t.per * l + t.unit : 'No bonus yet') + '</span>' + (max ? '' : '<span class="arrow">→</span><span class="next">' + t.sign + t.per * (l + 1) + t.unit + '</span>') + '</div>' +
            (max ? '' : '<div class="cost" style="margin:6px 0 0">' + ['coal', 'food', 'steel'].map(k => '<span class="chip ' + (c.vault[k] >= cost[k] ? '' : 'lack') + '">' + D.RES[k].icon + ' ' + fmt(cost[k]) + '</span>').join('') + '</div>') + '</div>' +
            (max ? '<div class="btn sm ghost off">MAXED</div>' : '<button class="btn sm ' + (ok ? '' : 'off') + '" data-action="clan-tech" data-id="' + t.id + '">FUND FROM VAULT</button>') + '</div>';
        }).join('') + '</div>';
    } else if (sub === 'boss') {
      const b = c.boss, left = bossLeft(), dead = left <= 0, md = mateDmg();
      const rank = members().map(m => ({ name: m.name, d: m.w })), sw = rank.reduce((a, r) => a + r.d, 0);
      rank.forEach(r => { r.d = md * r.d / sw; });
      rank.push({ name: M().name + ' (you)', d: b.dmg, me: true }); rank.sort((x, y) => y.d - x.d);
      const myPos = rank.findIndex(r => r.me) + 1;
      h += '<div class="boss-card"><canvas width="192" height="192" data-enemy="yeti"></canvas><div class="flex-1 min-w-0"><b class="text-xl">🧊 The Ice Leviathan</b>' +
        '<div class="h-note">Daily clan raid · a new giant arrives in ' + cd(midnight()) + '</div>' +
        '<div class="meter boss-hp"><i style="width:' + (left / b.max * 100).toFixed(1) + '%"></i></div><div class="flex justify-between text-sm font-bold"><span>' + (dead ? '☠️ DEFEATED' : fmt(left) + ' HP left') + '</span><span>' + fmt(b.max) + '</span></div>' +
        '<div class="flex items-center gap-2 flex-wrap" style="margin-top:8px">' +
        (dead ? (b.claimed ? '<span class="chip">✔ Clan chest claimed</span>' : '<button class="btn green" data-action="clan-boss-claim">🎁 CLAIM CLAN CHEST</button>') :
          b.hits < HITS ? '<button class="btn red" data-action="clan-boss-hit">⚔️ ATTACK · ' + (HITS - b.hits) + ' / ' + HITS + ' left today</button>' : '<span class="chip">No attacks left today</span>') +
        '<span class="h-note">Kill reward for everyone: ' + rewardChips(BOSS_REWARD) + '</span></div></div></div>' +
        '<div class="h-sec">DAMAGE RANKING · you are #' + myPos + ' with ' + fmt(b.dmg) + '</div><div class="clan-table">' +
        rank.slice(0, 7).concat(myPos > 7 ? [rank[myPos - 1]] : []).map(r => '<div class="ct-row three' + (r.me ? ' me' : '') + '"><span>' + (rank.indexOf(r) + 1) + '</span><span>' + r.name + '</span><span>💥 ' + fmt(r.d) + '</span></div>').join('') + '</div>';
    } else {
      h += '<div class="hub-sum">Spend Clan Coins from donations, check-ins and boss attacks. Stock refills every day in ' + cd(midnight()) + '.</div><div class="inv-grid">' +
        SHOP.map(o => {
          const it = ITEMS[o.id], left = o.stock - (c.shop.bought[o.id] || 0), ok = left > 0 && c.coins >= o.price;
          return '<div class="inv-card' + (left ? '' : ' empty') + '"><div class="inv-ico">' + it.icon + '<b>×' + (o.n || 1) + '</b></div><div class="inv-txt"><b>' + it.name + '</b><p>' + it.desc + '</p>' +
            '<div class="flex gap-2 items-center"><button class="btn sm ' + (ok ? '' : 'off') + '" data-action="clan-buy" data-id="' + o.id + '">🪙 ' + o.price + '</button><span class="inv-none">' + (left ? left + ' left today' : 'Sold out') + '</span></div></div></div>';
        }).join('') + '</div>';
    }
    return h;
  }
  function donate(k, n) {
    const c = C(), cost = {}; cost[k] = n;
    if (!FL.canAfford(cost)) return FL.deny(cost);
    FL.pay(cost); c.vault[k] += n; c.donated += n;
    const coins = Math.min(Math.floor(n / 50), Math.max(0, 300 - c.dayCoins.n));
    c.coins += coins; c.dayCoins.n += coins;
    FL.floatText(coins ? '+' + coins + ' 🪙' : 'Donated', FL.ui.mx, FL.ui.my - 20, '#ffe169', true);
    if (n >= 2000) FL.addChat(FL.pick(NAMES), 'thanks for the ' + D.RES[k].name.toLowerCase() + ', ' + M().name + '! 🙌');
    FL.afterChange(); refreshHub();
  }
  function fundTech(id) {
    const c = C(), t = CTECH.find(x => x.id === id), l = c.tech[id] || 0, cost = ctCost(l);
    if (!t || l >= CT_MAX) return;
    if (!['coal', 'food', 'steel'].every(k => c.vault[k] >= cost[k])) return toast('The Vault is short on supplies — donate, or wait for your clanmates', 'bad');
    ['coal', 'food', 'steel'].forEach(k => { c.vault[k] -= cost[k]; });
    c.tech[id] = l + 1;
    toast('🧪 Clan Tech upgraded: ' + t.name + ' Lv ' + (l + 1), 'good'); FL.addChat('SYSTEM', 'Clan Frostborn researched ' + t.name + ' Lv ' + (l + 1) + '!', 'sys');
    shake(true); FL.afterChange(); refreshHub();
  }
  function bossAttack() {
    const b = C().boss;
    if (b.hits >= HITS) return toast('No Clan Boss attacks left today', 'bad');
    if (bossLeft() <= 0) return toast('The Leviathan is already down — claim the clan chest');
    const pw = FL.totalPower();
    FL.ui.clanTab = 'boss';
    FL.openModal('raid', () => '', true);
    FL.startBattle({ n: 0, clanBoss: true, region: 'Clan Boss · Frostborn', kind: 'yeti', boss: false, title: 'The Ice Leviathan', power: pw, hp: pw * 14, atkPower: pw * 0.85, rewards: {} });
  }
  X.clanBossHit = dmg => {
    const c = C(), b = c.boss;
    b.dmg += dmg; b.hits++; c.coins += 25;
    FL.emit('clanHit'); FL.emit('seen:clan'); FL.gain({ gems: 10 });
    const dead = bossLeft() <= 0;
    if (dead) FL.addChat('SYSTEM', 'Clan Frostborn brought down the Ice Leviathan! 🧊', 'sys');
    return '<div><h3>' + (dead ? 'THE LEVIATHAN FALLS!' : 'DIRECT HIT!') + '</h3><p class="sub" style="margin:6px 0 10px">You dealt <b style="color:#ffe169">' + fmt(dmg) + '</b> damage to the Ice Leviathan.' +
      (dead ? ' The clan chest is ready.' : ' ' + fmt(bossLeft()) + ' HP to go.') + '</p><div class="mb-3"><span class="chip">🪙 25</span> <span class="chip">💎 10</span></div>' +
      '<button class="btn" data-action="clan-open">BACK TO CLAN HQ</button></div>';
  };

  /* =====================================================================  WIRING  */
  FL.hooks.boot.push(() => { passCheck(); clanCheck(); });
  let acc = 0;
  FL.hooks.tick.push(dt => { acc += dt; if (acc > 2) { acc = 0; passCheck(); clanCheck(); } });
  X.TABS.splice(2, 0,
    { id: 'pass', icon: '🎖', name: 'Survival Pass', html: passHTML, badge: passBadge, open: scrollToLevel },
    { id: 'clan', icon: '🛡', name: 'Clan HQ', html: clanHTML, badge: () => 0, hide: () => true }); /* clans retired from the UI (simulated members); clan tech bonuses stay */
  Object.assign(FL.ACTIONS, {
    'pass-claim': el => passClaim(+el.dataset.l, el.dataset.g === '1'),
    'pass-task': el => taskClaim(el.dataset.id, el.dataset.w === '1'),
    'pass-all': () => {
      let n = 0; const before = passLv();
      DAILY.forEach(t => { if (taskClaim(t.id, false, true)) n++; }); WEEKLY.forEach(t => { if (taskClaim(t.id, true, true)) n++; });
      for (let l = 1; l <= passLv(); l++) { if (passClaim(l, false, true)) n++; if (passClaim(l, true, true)) n++; }
      if (!n) return;
      toast('🎖 ' + n + ' pass reward' + (n > 1 ? 's' : '') + ' claimed' + (passLv() > before ? ' · now level ' + passLv() : ''), 'good');
      shake(true); FL.afterChange(); refreshHub(); scrollToLevel();
    },
    'pass-gold': () => {
      if (P().premium) return;
      const cost = { gems: GOLD_COST }; if (!FL.canAfford(cost)) return FL.deny(cost);
      FL.pay(cost); P().premium = true;
      toast('✨ Gold Survival Pass activated — the bottom row is yours', 'good'); shake(true); FL.afterChange(); refreshHub();
    },
    'clan-open': () => X.openHub('clan'),
    'clan-tab': el => { FL.ui.clanTab = el.dataset.v; refreshHub(); },
    'clan-checkin': () => { const c = C(); if (c.checkin === dayKey()) return; c.checkin = dayKey(); c.coins += 20; FL.floatText('+20 🪙', FL.ui.mx, FL.ui.my - 20, '#ffe169', true); FL.afterChange(); refreshHub(); },
    'clan-donate': el => donate(el.dataset.k, +el.dataset.n),
    'clan-tech': el => fundTech(el.dataset.id),
    'clan-boss-hit': bossAttack,
    'clan-boss-claim': () => { const b = C().boss; if (b.claimed || bossLeft() > 0) return; b.claimed = true; grant(BOSS_REWARD, FL.ui.mx, FL.ui.my - 20); toast('🎁 Clan chest opened!', 'good'); shake(true); FL.afterChange(); refreshHub(); },
    'clan-buy': el => {
      const o = SHOP.find(x => x.id === el.dataset.id), c = C(); if (!o) return;
      if ((c.shop.bought[o.id] || 0) >= o.stock) return toast('Sold out for today');
      if (c.coins < o.price) return toast('Not enough Clan Coins 🪙 — need ' + (o.price - c.coins) + ' more', 'bad');
      c.coins -= o.price; c.shop.bought[o.id] = (c.shop.bought[o.id] || 0) + 1; X.invAdd(o.id, o.n || 1);
      FL.floatText('+' + (o.n || 1) + ' ' + ITEMS[o.id].icon, FL.ui.mx, FL.ui.my - 20, '#8dffa8', true); FL.afterChange(); refreshHub();
    },
  });
})();
