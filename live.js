'use strict';
/* THE LAST STOKER — the living world.
   - hourly server-style events (and the multipliers they apply through FLMeta.mults)
   - "Voice of the Wasteland" radio: reacts to what really happens plus gossip from the (simulated) server
   - rail radar: ambush rival trains, and get ambushed yourself
   - mailbox
   - Admin panel (LiveOps): analytics, event switches, global broadcast, player tools, shop prices
   There is no backend: other players, revenue and traffic are simulated; everything that touches YOUR game is real. */
(function () {
  const FL = window.FL, X = window.FLMeta; if (!FL || !X) return;
  const { D, $, now, fmt, toast, pick, rand } = FL;
  const S = () => FL.S, L = () => S().meta.live;
  const HOUR = 3600000, EVENT_LEN = 20 * 60000;
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  const EVENTS = [
    { id: 'storm', ico: '🌨️', name: 'Arctic Super-Storm', short: 'Super-Storm', fx: 'Coal burn +50%, but storm salvage gives +30% Steel', mult: { coal: 1.5, steel: 1.3 }, on: 'The sky just went white. Arctic Super-Storm over every line — stoke those boilers, people!' },
    { id: 'gold', ico: '💎', name: '2× Gems & Mining', short: '2× Gems', fx: 'All Gem income ×2 and Steel ×2', mult: { gems: 2, steel: 2 }, on: 'Gem fever on the rails! Double gems and double steel for everyone who is still awake.' },
    { id: 'harvest', ico: '🌾', name: 'Harvest Festival', short: 'Harvest', fx: 'Food production ×2', mult: { food: 2 }, on: 'The greenhouses are overflowing. Harvest Festival — eat while it lasts!' },
    { id: 'war', ico: '⚔️', name: 'War Drums', short: 'War Drums', fx: 'Squad damage +25% in every battle, ambush loot ×2', mult: { atk: 1.25 }, on: 'You hear that? War drums. Every crew hits harder for the next few minutes.' },
    { id: 'phantom', ico: '👻', name: 'Phantom Train', short: 'Phantom Train', fx: 'A ghost loot train is on the network — catch it once for a huge haul', mult: {}, on: 'Something is running the northern line with no lights and no crew. The Phantom Train is out — first to catch it keeps the cargo.' },
  ];
  const EV = {}; EVENTS.forEach(e => { EV[e.id] = e; });
  const slot = t => Math.floor((t || now()) / HOUR);
  const scheduled = t => EVENTS[slot(t) % EVENTS.length];
  const schedUntil = () => (now() % HOUR < EVENT_LEN ? slot() * HOUR + EVENT_LEN : 0);
  function until(id) {
    const l = L(); if (!l) return 0;
    const f = l.forced[id] || 0, s = scheduled().id === id && !l.off[slot() + ':' + id] ? schedUntil() : 0;
    return Math.max(f > now() ? f : 0, s);
  }
  /* hourly events, ambushes and the radio belong to the control room only: ordinary players never see or feel them */
  function admOn() { try { return localStorage.getItem('frostline.admin') === '1'; } catch (e) { return false; } }
  const active = id => admOn() && until(id) > now();
  X.mults.push(k => { if (!S().meta || !L()) return 1; let m = 1; EVENTS.forEach(e => { if (e.mult[k] && active(e.id)) m *= e.mult[k]; }); return m; });

  /* ======================= RADIO ======================= */
  const NAMES = ['King_of_Frost', 'Rustbucket', 'Tundra_Tom', 'IronNadia', 'Volkov', 'SnowLeopard', 'Babushka99', 'Kolya_Diesel', 'Mad_Stoker', 'Aurora', 'Wolfsbane', 'Captain_Zima'];
  const CLANS = ['Iron Wolves', 'NordStar', 'Ash Riders', 'White Convoy', 'Boiler Saints', 'Last Mile'];
  const GANGS = ['Rust Jackals', 'Frost Vultures', 'Iron Hyenas', 'Bone Crows', 'Ash Riders'];   // bandit gangs (no real or fake players)
  const PLACES = ['the northern line', 'the Ural tunnel', 'the Rhine viaduct', 'the Baltic spur', 'the Alaska bridge', 'the Gobi cut'];
  const GOSSIP = [
    () => 'The ' + pick(GANGS) + ' were seen near ' + pick(PLACES) + '. Keep your turrets warm and your stores locked.',
    () => 'Two bandit gangs, the ' + pick(GANGS) + ' and the ' + pick(GANGS) + ', are fighting over a coal depot. Stay clear of ' + pick(PLACES) + '.',
    () => 'Traffic report: ' + Math.round(rand(3, 14)) + ' trains stuck behind a snow slide on ' + pick(PLACES) + '. Bring a plow.',
    () => 'A caller swears they saw lights under the ice near ' + pick(PLACES) + '. We say: less moonshine, more coal.',
    () => 'Market whisper: steel is up, food is down, and nobody is selling coal. Same as yesterday, then.',
    () => 'Somebody out there is pulling ' + Math.round(rand(9, 24)) + ' wagons. That train needs its own postcode.',
    () => 'Old rail workers say the deeper regions pay ten times better. And burn ten times hotter.',
    () => 'Tonight\'s low: minus ' + Math.round(rand(48, 71)) + '. If your boiler dies, you die. This has been your weather.',
  ];
  let lineTimer = 0;
  function broadcast(text, kind) {
    const l = L(); if (!l) return;
    l.log.unshift({ t: now(), text, kind: kind || 'news' }); if (l.log.length > 40) l.log.length = 40;
    const el = $('#radio-line'), box = $('#radio');
    if (el) { el.textContent = text; el.style.animation = 'none'; void el.offsetWidth; el.style.animation = ''; el.style.animationDuration = Math.max(9, text.length * 0.13) + 's'; }
    if (box) { box.classList.add('live'); clearTimeout(lineTimer); lineTimer = setTimeout(() => box.classList.remove('live'), 6000); }
    FL.emit('sfx:radio');
    if (FL.ui.modal === 'hub') X.refreshHub();
  }
  const me = () => (S().meta.name || 'Commander');

  /* ======================= RAIL RADAR: AMBUSHES ======================= */
  const RADAR_MS = 10 * 60000;
  function radar() {
    const l = L(), key = Math.floor(now() / RADAR_MS);
    if (!l.radar || l.radar.key !== key) {
      const p = Math.max(800, FL.totalPower()), k = X.stageK();
      l.radar = { key, hit: {}, list: [0.7, 1, 1.4].map((f, i) => ({
        name: pick(['Bandit Hauler', 'Raider Convoy', 'Scrapper Ore Train', 'Marauder Supply Run', 'Warlord War Wagon']), clan: pick(GANGS), power: Math.round(p * f * rand(0.92, 1.08) / 10) * 10,
        loot: { steel: Math.round(260 * k * (1 + i)), food: Math.round(180 * k * (1 + i)), gems: 10 + 10 * i, scrap: 3 + 3 * i },
      })) };
    }
    return l.radar;
  }
  function sideBattle(tag, title, region, power, rewards, kind) {
    FL.openModal('raid', () => '', true);
    FL.startBattle({ n: 0, side: tag, region, kind: kind || 'raider', boss: false, title, power, rewards });
  }
  function ambush(i) {
    const r = radar(), t = r.list[i]; if (!t || r.hit[i]) return;
    r.hit[i] = 1; L().cur = { loot: t.loot, name: t.name };
    const k = active('war') ? 2 : 1, loot = {}; Object.keys(t.loot).forEach(x => { loot[x] = t.loot[x] * k; });
    sideBattle('ambush', t.name, 'Rail ambush · ' + t.clan, t.power, loot);
  }
  function incoming() {
    const l = L(), p = Math.max(600, Math.round(FL.totalPower() * rand(0.75, 1.05) / 10) * 10);
    l.inc = { name: pick(GANGS), clan: '', power: p, until: now() + 45000 };
    FL.emit('sfx:alarm');
    broadcast('Heads up, ' + me() + '! The ' + l.inc.name + ' are closing on your tail with guns out.', 'alert');
    FL.openModal('ambush', incomingHTML);
  }
  function toll(silent) {
    const l = L(), s = S(); if (!l.inc) return;
    const f = Math.round(s.res.food * 0.06), st = Math.round(s.res.steel * 0.06);
    s.res.food -= f; s.res.steel -= st; l.inc = null; l.nextAmbush = now() + rand(7, 11) * 60000;
    toast('🏴 Toll paid to the raiders: −' + fmt(f) + ' 🍖  −' + fmt(st) + ' 🔩', 'bad'); if (!silent) FL.closeModal(); FL.afterChange();
  }
  function incomingHTML() {
    const i = L().inc; if (!i) return '<button class="x-btn close" data-action="modal-close">✕</button><h2>ALL CLEAR</h2><p class="sub">The rails behind you are empty.</p>';
    const mine = FL.totalPower(), odds = mine >= i.power * 1.1 ? ['FAVORABLE', '#7dffa8'] : mine >= i.power * 0.85 ? ['EVEN FIGHT', '#ffe169'] : ['DANGEROUS', '#ff8a7a'];
    return '<h2>🏴 AMBUSH!</h2><p class="sub">Bandits <b>' + esc(i.name) + '</b> pulled up alongside and want your cargo. Decide in <b><span class="cd" data-until="' + i.until + '"></span></b> or they take the toll themselves.</p>' +
      '<div class="flex justify-between text-sm font-bold mb-3"><span style="color:#8ec5ff">⚔️ You ' + fmt(mine) + '</span><span style="color:' + odds[1] + '">' + odds[0] + '</span><span style="color:#ff9a8a">Them ' + fmt(i.power) + ' ☠️</span></div>' +
      '<div class="flex gap-3 flex-wrap"><button class="btn red flex-1" data-action="amb-defend">⚔️ DEFEND THE TRAIN</button><button class="btn ghost flex-1" data-action="amb-toll">PAY TOLL · 6% 🍖 🔩</button></div>' +
      '<p class="sub" style="margin-top:10px">Win: you keep everything and loot their wagons. Lose: they take 10% of your Food and Steel. A 🛡 Shield in your Backpack stops ambushes.</p>';
  }

  /* ======================= BOOT / HOOKS ======================= */
  FL.hooks.boot.push(() => {
    const m = S().meta; if (!m) return;
    m.live = Object.assign({ forced: {}, off: {}, log: [], mail: [], banned: {}, priceK: 1, phantom: {}, warned: 0, lastSlot: 0, gossipAt: 0, nextAmbush: now() + 6 * 60000, inc: null, admQ: '' }, m.live || {});
    D.SHOP.forEach(s => { if (s.base == null) s.base = s.gems; s.gems = Math.max(1, Math.round(s.base * m.live.priceK)); });
    m.live.inc = null; m.live.gossipAt = now() + 8000;
    if (!m.live.mail.length && !m.live.welcomed) { m.live.welcomed = 1; m.live.mail.push({ id: now(), from: 'Stoker HQ', text: 'Welcome aboard, Commander. A little something to keep the boiler warm.', gems: 100 }); }
    setTimeout(() => { const e = EVENTS.find(x => active(x.id)); broadcast(e ? e.on : 'This is the Voice of the Wasteland, broadcasting to every boiler still burning. Stay warm, stay moving.'); }, 2500);
  });
  FL.hooks.emit.push((type) => {
    if (!S().meta || !L()) return;
    const s = S(), l = L();
    if (type === 'build') broadcast('Congratulations to Commander ' + me() + ' on coupling wagon number ' + s.wagons.length + '! ' + (s.wagons.length >= 10 ? 'A true lord of the rails.' : 'That train is getting long.'), 'you');
    else if (type === 'bossWin') broadcast('Breaking: Commander ' + me() + ' just took down a boss on the main line. Somebody buy that crew a drink!', 'you');
    else if (type === 'conquer') broadcast('The map is changing colour. ' + me() + ' captured another outpost — clan Frostborn is on the move.', 'you');
    else if (type === 'mutiny') broadcast('Rumours of a mutiny aboard ' + me() + '\'s train. Feed your people, Commander, they have long memories.', 'alert');
    else if (type === 'raidWin' && s.stage % 5 === 1 && s.stage > 1) broadcast(me() + ' cleared stage ' + (s.stage - 1) + '. The raiders are running out of raiders.', 'you');
    else if (type === 'side:ambush:win') broadcast('Rail piracy report: ' + me() + ' ambushed a convoy and got away clean.', 'you');
    else if (type === 'side:phantom:win') { s.tickets = (s.tickets || 0) + 2; toast('👻 The Phantom Train cargo: +2 🎟️ Recruit Tickets', 'good'); broadcast('They said it could not be caught. ' + me() + ' just caught the Phantom Train. Legend.', 'you'); }
    else if (type === 'side:defense:win') { l.inc = null; l.nextAmbush = now() + rand(7, 11) * 60000; broadcast(me() + ' fought off an ambush. Raiders, pick an easier target.', 'you'); }
    else if (type === 'side:defense:lose') {
      const f = Math.round(s.res.food * 0.1), st = Math.round(s.res.steel * 0.1); s.res.food -= f; s.res.steel -= st; l.inc = null; l.nextAmbush = now() + rand(7, 11) * 60000;
      toast('🏴 The raiders looted your train: −' + fmt(f) + ' 🍖  −' + fmt(st) + ' 🔩', 'bad');
    }
  });
  FL.hooks.hud.push(() => {
    if (!S().meta || !L()) return;
    const l = L(), s = S(), t = now();
    if (!admOn()) {   // players: mail is handed out straight away, no events, no ambushes
      if (l.mail.length) { const g = l.mail.reduce((a, m) => a + (m.gems || 0), 0); l.mail.length = 0; if (g) { FL.gain({ gems: g }); toast('🎁 +' + fmt(g) + ' 💎', 'good'); } }
      l.inc = null; if (FL.ui.modal === 'ambush') FL.closeModal(); renderBar(); return;
    }
    // event start / end announcements
    if (l.lastSlot !== slot()) {
      l.lastSlot = slot(); l.warned = 0;
      const e = scheduled(); if (t % HOUR < EVENT_LEN) { broadcast(e.on, 'event'); toast(e.ico + ' EVENT: ' + e.name + ' — ' + e.fx, 'good'); }
    }
    if (!l.warned && t % HOUR > HOUR - 15 * 60000) {
      l.warned = 1; const e = scheduled(t + HOUR);
      broadcast(e.id === 'storm' ? 'Meteorologists warn: in ' + Math.ceil((HOUR - t % HOUR) / 60000) + ' minutes an Arctic Super-Storm hits every line. Stock up on coal!' : 'Coming up in ' + Math.ceil((HOUR - t % HOUR) / 60000) + ' minutes: ' + e.name + '. ' + e.fx + '.', 'event');
    }
    if (t > l.gossipAt) { l.gossipAt = t + rand(50, 95) * 1000; broadcast(pick(GOSSIP)()); }
    // incoming ambush
    if (l.inc && t > l.inc.until && FL.ui.modal !== 'raid') toll(FL.ui.modal !== 'ambush');
    if (!l.inc && t > l.nextAmbush) {
      if (s.stage >= 3 && !FL.ui.modal && !FL.ui.map && !s.mutiny && !(s.meta.shieldUntil > t) && s.meta.tut && s.meta.tut.done) incoming();
      else l.nextAmbush = t + 60000;
    }
    renderBar();
  });

  let barSig = '';
  function renderBar() {
    const box = $('#live-bar'); if (!box) return;
    const on = EVENTS.filter(e => active(e.id));
    let h = on.map(e => '<button class="live-chip on" data-action="live-open">' + e.ico + ' ' + e.short + ' <span class="cd" data-until="' + until(e.id) + '"></span></button>').join('');
    (window.FLBarChips || []).forEach(f => { h += f(); });
    const mail = L().mail.length; if (mail) h += '<button class="live-chip mail" data-action="live-open">🎁 Mail ' + mail + '</button>';
    if (h !== barSig) { barSig = h; box.innerHTML = h; }
    box.querySelectorAll('.cd').forEach(e => { e.textContent = FL.fmtTime(+e.dataset.until - now()); });
  }

  /* ======================= EVENTS & RADIO TAB ======================= */
  function liveHTML() {
    const l = L(), on = EVENTS.filter(e => active(e.id)), r = radar(), ph = active('phantom'), phKey = Math.floor(until('phantom') / 1000);
    let h = '<div class="hub-sum">📡 The network runs an event at the top of every hour for 20 minutes. Bonuses apply to you automatically.</div><div class="h-sec">LIVE NOW</div>';
    h += on.length ? on.map(e => '<div class="live-row on"><span class="lv-ico">' + e.ico + '</span><div class="flex-1 min-w-0"><b>' + e.name + '</b><div class="h-note">' + e.fx + '</div></div><span class="chip">ends in <span class="cd" data-until="' + until(e.id) + '"></span></span>' +
      (e.id === 'phantom' ? (l.phantom[phKey] ? '<span class="chip">✔ Caught</span>' : '<button class="btn sm red" data-action="live-phantom">⚔️ CHASE IT</button>') : '') + '</div>').join('') : '<div class="h-note" style="padding:6px 2px">Nothing running right now.</div>';
    h += '<div class="h-sec">COMING UP</div>' + [1, 2, 3, 4].map(i => { const e = scheduled(now() + i * HOUR); return '<div class="live-row"><span class="lv-ico">' + e.ico + '</span><div class="flex-1 min-w-0"><b>' + e.name + '</b><div class="h-note">' + e.fx + '</div></div><span class="chip">in <span class="cd" data-until="' + (slot() + i) * HOUR + '"></span></span></div>'; }).join('');
    h += '<div class="h-sec">🛤️ RAIL RADAR — RAID A BANDIT TRAIN · new traffic in <span class="cd" data-until="' + (r.key + 1) * RADAR_MS + '"></span></div>' +
      r.list.map((t, i) => { const mine = FL.totalPower(), c = mine >= t.power * 1.1 ? '#7dffa8' : mine >= t.power * 0.85 ? '#ffe169' : '#ff8a7a';
        return '<div class="live-row"><span class="lv-ico">🏴</span><div class="flex-1 min-w-0"><b>' + esc(t.name) + '</b> <span class="h-note">' + t.clan + '</span><div class="h-note">Power <b style="color:' + c + '">' + fmt(t.power) + '</b> · cargo ' + X.rewardChips(t.loot) + (ph || active('war') ? (active('war') ? ' <span class="chip">×2 War Drums</span>' : '') : '') + '</div></div>' +
          (r.hit[i] ? '<span class="chip">✔ Hit</span>' : '<button class="btn sm red" data-action="live-ambush" data-i="' + i + '">⚔️ AMBUSH</button>') + '</div>'; }).join('');
    h += '<div class="h-sec">🎁 MAILBOX</div>' + (l.mail.length ? l.mail.map(m => '<div class="live-row"><span class="lv-ico">🎁</span><div class="flex-1 min-w-0"><b>' + esc(m.from) + '</b><div class="h-note">' + esc(m.text) + '</div></div><button class="btn sm green" data-action="mail-claim" data-id="' + m.id + '">CLAIM 💎 ' + m.gems + '</button></div>').join('') : '<div class="h-note" style="padding:6px 2px">No mail.</div>');
    h += '<div class="h-sec">📻 VOICE OF THE WASTELAND — RECENT BROADCASTS</div><div class="radio-log">' + (l.log.length ? l.log.slice(0, 14).map(x => '<div class="rl ' + x.kind + '"><i>' + new Date(x.t).toTimeString().slice(0, 5) + '</i> ' + esc(x.text) + '</div>').join('') : '<div class="h-note">…static…</div>') + '</div>';
    return h;
  }
  const liveBadge = () => (L() ? L().mail.length + (active('phantom') && !L().phantom[Math.floor(until('phantom') / 1000)] ? 1 : 0) : 0);

  /* ======================= ADMIN PANEL ======================= */
  const SIM = NAMES.map((n, i) => ({ name: n, clan: CLANS[i % CLANS.length], power: 1800 + i * 2350, vip: 1 + (i * 3) % 7 }));
  function analytics() {
    const t = Math.floor(now() / 10000), d = new Date(), day = (d.getHours() * 3600 + d.getMinutes() * 60 + d.getSeconds()) / 86400;
    const wave = Math.sin(day * Math.PI * 2 - 2.2) * 0.35 + 0.75, jit = Math.sin(t * 1.7) * 0.03 + Math.sin(t * 0.31) * 0.04;
    const boost = (active('gold') ? 1.35 : 1) * (active('phantom') ? 1.15 : 1) * (active('storm') ? 1.08 : 1);
    return { online: Math.round(2140 * (wave + jit) * boost), reg: Math.round(1260 * day * (1 + jit)), rev: 3870 * day * (1 + jit) * (active('gold') ? 1.2 : 1), ads: Math.round(18400 * day * (1 + jit)), arpdau: 0.21 * boost };
  }
  function adminHTML() {
    const l = L(), a = analytics(), q = (l.admQ || '').toLowerCase();
    const card = (cls, t, v, s) => '<div class="ov-card ' + cls + '"><h4>' + t + '</h4><div class="ov-big">' + v + '</div><div class="ov-sub">' + s + '</div></div>';
    let h = '<div class="hub-sum">🛠 <b>LiveOps console.</b> Event switches, broadcasts, mail and prices act on this game for real. Player counts, revenue and other players are <b>simulated</b> — there is no server behind this build yet.</div>' +
      '<div class="h-sec">ANALYTICS · SIMULATED</div><div class="ov-cards">' +
      card('food', 'ONLINE NOW', fmt(a.online), 'peak today ' + fmt(Math.round(2140 * 1.18))) + card('steel', 'NEW PLAYERS TODAY', fmt(a.reg), 'D1 retention 41%') +
      card('eff', 'REVENUE TODAY', '$' + a.rev.toFixed(0).replace(/\B(?=(\d{3})+(?!\d))/g, ','), 'ARPDAU $' + a.arpdau.toFixed(2)) + card('coal', 'VIDEO ADS WATCHED', fmt(a.ads), 'eCPM $11.40') + '</div>';
    h += '<div class="h-sec">LIVEOPS — ONE-CLICK EVENTS</div>' + EVENTS.map(e => {
      const u = until(e.id), on = u > now();
      return '<div class="live-row' + (on ? ' on' : '') + '"><span class="lv-ico">' + e.ico + '</span><div class="flex-1 min-w-0"><b>' + e.name.toUpperCase() + '</b><div class="h-note">' + e.fx + '</div></div>' +
        (on ? '<span class="chip">LIVE · <span class="cd" data-until="' + u + '"></span></span><button class="btn sm red" data-action="adm-stop" data-id="' + e.id + '">STOP</button>' :
          '<button class="btn sm green" data-action="adm-start" data-id="' + e.id + '" data-m="15">' + (e.id === 'phantom' ? 'RELEASE 15 MIN' : 'START 15 MIN') + '</button><button class="btn sm" data-action="adm-start" data-id="' + e.id + '" data-m="60">1 HOUR</button>') + '</div>';
    }).join('');
    h += '<div class="h-sec">GLOBAL BROADCAST</div><div class="adm-line"><input id="adm-msg" class="name-input" maxlength="120" placeholder="e.g. Weekend war for Antarctica starts in 10 minutes!"><button class="btn sm" data-action="adm-say">📻 SEND TO ALL</button></div>';
    const list = [{ name: me(), clan: 'Frostborn', power: FL.totalPower(), vip: FL.vipLevel(), me: true }].concat(SIM).filter(p => !q || p.name.toLowerCase().indexOf(q) >= 0 || p.clan.toLowerCase().indexOf(q) >= 0);
    h += '<div class="h-sec">PLAYERS — SEARCH, GIFT, BAN</div><div class="adm-line"><input id="adm-q" class="name-input" maxlength="20" placeholder="Search player or clan, then press Enter" value="' + esc(l.admQ || '') + '"><span class="h-note">' + list.length + ' found</span></div>' +
      '<div class="clan-table">' + list.slice(0, 8).map(p => '<div class="live-row' + (l.banned[p.name] ? ' banned' : '') + '"><span class="lv-ico">' + (p.me ? '⭐' : '👤') + '</span><div class="flex-1 min-w-0"><b>' + esc(p.name) + (p.me ? ' (you)' : '') + '</b> <span class="h-note">clan ' + p.clan + ' · VIP ' + p.vip + ' · ⚔️ ' + fmt(p.power) + (l.banned[p.name] ? ' · <b style="color:#ff8a7a">BANNED</b>' : '') + '</span></div>' +
        '<button class="btn sm green" data-action="adm-gift" data-n="' + esc(p.name) + '" data-g="200">GIFT 💎 200</button><button class="btn sm ghost" data-action="adm-ban" data-n="' + esc(p.name) + '">' + (l.banned[p.name] ? 'UNBAN' : 'BAN') + '</button></div>').join('') + '</div>';
    h += '<div class="h-sec">SHOP PRICES — LIVE, NO UPDATE NEEDED</div><div class="adm-line"><button class="btn sm ghost" data-action="adm-price" data-d="-0.1">−10%</button><span class="chip">Gem prices at <b>' + Math.round(l.priceK * 100) + '%</b></span><button class="btn sm ghost" data-action="adm-price" data-d="0.1">+10%</button><button class="btn sm ghost" data-action="adm-price" data-d="0">RESET</button>' +
      '<span class="h-note">' + D.SHOP.map(s => s.label + ' 💎' + s.gems).join(' · ') + '</span></div>';
    (window.FLAdminExtra || []).forEach(f => { h += f(); });
    return h;
  }

  /* the control room is hidden from players: open the game once with #velin in the address to switch it on for this browser (#velin-off turns it off) */
  const ADMIN_KEY = 'frostline.admin';
  try { if (location.hash === '#velin') localStorage.setItem(ADMIN_KEY, '1'); else if (location.hash === '#velin-off') localStorage.removeItem(ADMIN_KEY); } catch (e) { /* storage unavailable */ }
  const isAdmin = () => { try { return localStorage.getItem(ADMIN_KEY) === '1'; } catch (e) { return false; } };
  X.TABS.push({ id: 'live', icon: '📡', name: 'Events & Radio', html: liveHTML, badge: liveBadge, hide: () => !isAdmin() }, { id: 'admin', icon: '🛠', name: 'Admin', html: adminHTML, badge: () => 0, hide: () => !isAdmin() });

  document.addEventListener('change', e => { if (e.target.id === 'adm-q') { L().admQ = e.target.value.trim(); e.target.blur(); X.refreshHub(); } });
  document.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.id === 'adm-msg') FL.ACTIONS['adm-say'](); });

  Object.assign(FL.ACTIONS, {
    'live-open': () => { if (isAdmin()) X.openHub('live'); }, 'radio-open': () => { if (isAdmin()) X.openHub('live'); }, 'admin-open': () => { if (isAdmin()) X.openHub('admin'); },
    'live-ambush': el => ambush(+el.dataset.i),
    'live-phantom': () => {
      const key = Math.floor(until('phantom') / 1000); if (!active('phantom') || L().phantom[key]) return;
      L().phantom = {}; L().phantom[key] = 1; const k = X.stageK(), p = Math.max(900, Math.round(FL.totalPower() * 1.15 / 10) * 10);
      sideBattle('phantom', 'The Phantom Train', 'Live event · ghost line', p, { gems: Math.round(120 + 20 * k), steel: Math.round(900 * k), food: Math.round(600 * k), scrap: 25 });
    },
    'mail-claim': el => { const l = L(), i = l.mail.findIndex(m => String(m.id) === el.dataset.id); if (i < 0) return; const m = l.mail.splice(i, 1)[0]; FL.gain({ gems: m.gems }); toast('🎁 Mail from ' + m.from + ': +' + m.gems + ' 💎', 'good'); FL.emit('sfx:claim'); FL.afterChange(); X.refreshHub(); },
    'amb-defend': () => { const i = L().inc; if (!i) return FL.closeModal(); i.until = now() + 600000; const k = X.stageK(); sideBattle('defense', i.name, 'Ambush · ' + i.name, i.power, { steel: Math.round(220 * k), food: Math.round(150 * k), gems: 15, scrap: 4 }); },
    'amb-toll': () => toll(false),
    'adm-start': el => { const e = EV[el.dataset.id], l = L(); l.forced[e.id] = now() + (+el.dataset.m) * 60000; delete l.off[slot() + ':' + e.id]; broadcast(e.on, 'event'); toast(e.ico + ' EVENT STARTED: ' + e.name, 'good'); FL.save(); X.refreshHub(); },
    'adm-stop': el => { const l = L(); l.forced[el.dataset.id] = 0; l.off[slot() + ':' + el.dataset.id] = 1; broadcast('That is it, folks — ' + EV[el.dataset.id].name + ' is over. Back to ordinary misery.', 'event'); FL.save(); X.refreshHub(); },
    'adm-say': () => { const i = $('#adm-msg'), v = i ? i.value.trim() : ''; if (!v) return toast('Type a message first', 'bad'); i.value = ''; i.blur(); broadcast('📢 ' + v, 'admin'); toast('📢 ' + v, 'good'); FL.addChat('ADMIN', v, 'sys'); },
    'adm-gift': el => { const n = el.dataset.n, g = +el.dataset.g; if (n === me()) { L().mail.push({ id: now(), from: 'Admin', text: 'A gift from the operations team. Sorry for any trouble on the line.', gems: g }); toast('🎁 Gift of ' + g + ' 💎 sent to your mailbox', 'good'); } else toast('🎁 Gift of ' + g + ' 💎 queued for ' + n + ' (simulated player)', 'good'); FL.save(); X.refreshHub(); },
    'adm-ban': el => { const n = el.dataset.n, l = L(); if (n === me()) return toast('You cannot ban yourself, Commander', 'bad'); if (l.banned[n]) delete l.banned[n]; else { l.banned[n] = 1; broadcast('Server notice: ' + n + ' has been removed from the rails for cheating.', 'admin'); } FL.save(); X.refreshHub(); },
    'adm-price': el => { const l = L(), d = +el.dataset.d; l.priceK = d === 0 ? 1 : Math.min(2, Math.max(0.5, Math.round((l.priceK + d) * 10) / 10)); D.SHOP.forEach(s => { s.gems = Math.max(1, Math.round(s.base * l.priceK)); }); FL.save(); X.refreshHub(); },
  });
  window.FLLive = { active, until, broadcast, EVENTS };
})();
