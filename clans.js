'use strict';
/* THE LAST STOKER — clans.
   Found a clan (costs Gems), run it (join mode, minimum power, motto, promote / kick, invites, join requests),
   or browse the clan directory, search it, join open clans and apply to the others.
   Every other commander and clan is simulated on this device; there is no server behind this build. */
(function () {
  const FL = window.FL, X = window.FLMeta; if (!FL || !X) return;
  const { $, now, fmt, toast, pick, rand } = FL;
  const S = () => FL.S, C = () => S().meta.clan, I = () => C().info, esc = FL.escHTML;
  const me = () => S().meta.name || 'Commander';
  const say = (t, k) => { if (window.FLLive) window.FLLive.broadcast(t, k || 'you'); };
  const rnd = i => { const s = Math.sin(i * 91.7 + 13.3) * 43758.5453; return s - Math.floor(s); };
  const FOUND_COST = 500, MAXM = 20;
  const POOL = ['IronMaggie', 'Volkov', 'SnowFox_88', 'Dr.Ember', 'Rustbucket', 'Halla', 'OldPete', 'Kestrel', 'Tundra_Tom', 'Wren', 'Bjorn', 'Astrid_K', 'ZedLine', 'Mako', 'Runa', 'DaxVolt', 'OldOleg',
    'Yara', 'Koss', 'IronMaud', 'Tycho', 'Halvard', 'Sif', 'Orlo', 'Pike', 'Nadia_R', 'Ghost77', 'Brakk', 'Lumi', 'Vesna', 'Garrick', 'Mireille', 'Stokes', 'Ulla', 'Bronn', 'Zofia', 'Kettle', 'Nox', 'Ingrid', 'Dmitri_V'];
  const CRESTS = ['❄️', '🐺', '🔥', '👑', '⚔️', '🛡️', '☠️', '⚡', '🚂', '⭐'];
  const MODES = { open: ['Open', 'Anyone who meets the power limit joins at once.'], request: ['By request', 'Commanders apply; the leader accepts or declines.'], closed: ['Invite only', 'Nobody can apply. Members join by invitation.'] };
  const MINP = [0, 1000, 3000, 8000, 20000, 50000, 120000];
  /* the public directory: [name, tag, crest, motto, mode, minPower, members, average power] */
  const DIR = [
    ['FROSTBORN', 'FRB', '❄️', 'First through the snow, last to leave.', 'open', 0, 15, 4200],
    ['Iron Wolves', 'IRW', '🐺', 'The pack eats together.', 'request', 3000, 19, 21000],
    ['Coal Kings', 'CKG', '👑', 'We own the fire.', 'closed', 50000, 20, 96000],
    ['Night Shift', 'NSH', '⭐', 'Casual, friendly, always somebody awake.', 'open', 0, 11, 2600],
    ['Red Signal', 'RED', '🔥', 'Raid first, ask later.', 'request', 8000, 18, 38000],
    ['Bastion Guard', 'BGD', '🛡️', 'Defence wins winters.', 'open', 1000, 17, 9800],
    ['Skull Express', 'SKX', '☠️', 'Top 3 or nothing.', 'request', 20000, 20, 71000],
    ['Voltage', 'VLT', '⚡', 'Tech nerds with turrets.', 'request', 3000, 14, 15500],
    ['Long Haul', 'LHL', '🚂', 'Daily donors only. Vault is always full.', 'open', 1000, 16, 7400],
    ['White Tigers', 'WTG', '⚔️', 'Clan boss down before breakfast.', 'request', 8000, 19, 44000],
    ['Ash & Ember', 'ASH', '🔥', 'New players welcome — we teach.', 'open', 0, 9, 1900],
    ['Polar Crown', 'PLC', '👑', 'Old guard of server one.', 'closed', 120000, 20, 150000],
    ['Railrats', 'RAT', '🚂', 'No rules, no drama.', 'open', 0, 12, 3300],
    ['Winterwatch', 'WWT', '🛡️', 'Slow and steady.', 'request', 1000, 13, 6100],
    ['Thunderline', 'THL', '⚡', 'Frost Run addicts.', 'request', 3000, 16, 18200],
    ['The Stokers', 'STK', '🔥', 'Shovel more.', 'open', 0, 10, 2200],
  ];
  const dir = i => { const d = DIR[i]; return { id: i, name: d[0], tag: d[1], crest: d[2], motto: d[3], mode: d[4], min: d[5], size: d[6], power: d[6] * d[7], lv: 1 + Math.floor(rnd(i + 5) * 14) + Math.floor(d[7] / 20000) }; };
  const simRoster = id => { const d = dir(id), out = []; for (let k = 0; k < d.size - 1; k++) { const p = (id * 3 + k) % POOL.length; out.push({ n: POOL[p], i: p + id * 7, role: k === 0 ? 'leader' : k < 3 ? 'officer' : 'member' }); } return out; };
  const roster = () => { const i = I(); return !i || !i.in ? [] : i.id === 'own' ? i.members : simRoster(i.id); };
  const myPower = () => FL.totalPower();
  const ownPower = () => { const base = Math.max(1500, myPower()); return Math.round(myPower() + I().members.reduce((a, m) => a + base * (0.45 + rnd(m.i) * 1.3), 0)); };

  /* ======================= JOIN / LEAVE / FOUND ======================= */
  function enter(info, techSeed) {
    const c = C();
    c.info = Object.assign({ in: true, members: [], requests: [], pending: [], applied: null, inbox: [], nextApp: now() + rand(25, 50) * 1000, nextInv: 0 }, info);
    c.tech = {}; if (techSeed != null) ['granary', 'alloy', 'drums', 'convoy'].forEach((t, k) => { c.tech[t] = Math.min(5, Math.floor(rnd(techSeed * 4 + k) * 4)); });
    c.vault = techSeed != null ? { coal: 6000 + rnd(techSeed) * 9000, food: 8000 + rnd(techSeed + 1) * 12000, steel: 6000 + rnd(techSeed + 2) * 9000 } : { coal: 0, food: 0, steel: 0 };
    c.vaultAt = now(); c.boss = { key: '', max: Math.max(150000, Math.round(FL.totalPower() * 40)), dmg: 0, hits: 0, claimed: false }; FL.ui.clanTab = 'home';
    FL.emit('sfx:unlock'); FL.afterChange(); X.refreshHub();
  }
  function join(id) {
    const d = dir(id);
    enter({ id, name: d.name, tag: d.tag, crest: d.crest, motto: d.motto, mode: d.mode, minPower: d.min, role: 'member' }, id + 1);
    toast(d.crest + ' You joined clan ' + d.name + '. Their Clan Tech now works for you.', 'good');
    FL.addChat(d.name, 'Welcome aboard, ' + me() + '! Check in daily and hit the boss.', 'sys');
    say('Clan news: ' + me() + ' now rides under the banner of ' + d.name + '.');
  }
  function found() {
    const nm = ($('#cl-name') ? $('#cl-name').value : FL.ui.clName || '').trim().replace(/\s+/g, ' ').slice(0, 18), tg = (($('#cl-tag') ? $('#cl-tag').value : FL.ui.clTag || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '')).slice(0, 4);
    if (nm.length < 3) return toast('The clan name needs at least 3 characters', 'bad');
    if (tg.length < 2) return toast('The tag needs 2–4 letters or digits', 'bad');
    if (DIR.some(d => d[0].toLowerCase() === nm.toLowerCase() || d[1] === tg)) return toast('That name or tag is already taken on this server', 'bad');
    const cost = { gems: FOUND_COST }; if (!FL.canAfford(cost)) return FL.deny(cost);
    FL.pay(cost);
    enter({ id: 'own', name: nm, tag: tg, crest: FL.ui.clCrest || CRESTS[0], motto: 'A new banner on the rails.', mode: FL.ui.clMode || 'request', minPower: 0, role: 'leader', founded: now() });
    FL.ui.clName = FL.ui.clTag = ''; FL.ui.clanTab = 'manage';
    toast('🏰 Clan ' + nm + ' [' + tg + '] founded! Recruit members: invite commanders or wait for applications.', 'good'); FL.shake(true);
    say('A new banner on the rails: clan ' + nm + ' [' + tg + '], founded by ' + me() + '. They are recruiting.', 'event');
  }
  function leave() {
    const i = I(); if (!i || !i.in) return;
    if (!(FL.ui.clLeave > now())) { FL.ui.clLeave = now() + 6000; return X.refreshHub(); }
    FL.ui.clLeave = 0;
    const own = i.id === 'own', heir = own && i.members.length ? (i.members.find(m => m.role === 'officer') || i.members[0]).n : null;
    toast(own ? (heir ? 'You stepped down. ' + heir + ' now leads ' + i.name + '.' : 'Clan ' + i.name + ' was disbanded.') : 'You left clan ' + i.name + '.', 'good');
    C().info = { in: false, members: [], requests: [], pending: [], applied: null, inbox: [], nextInv: now() + rand(60, 120) * 1000 };
    C().tech = {}; FL.ui.clanTab = 'home'; FL.afterChange(); X.refreshHub();
  }
  const freeName = () => { const used = I().members.map(m => m.n).concat(I().requests.map(r => r.n), I().pending.map(p => p.n)); return pick(POOL.filter(n => used.indexOf(n) < 0)); };
  const addMember = (n, i) => { I().members.push({ n, i: i != null ? i : Math.floor(Math.random() * 900), role: 'member', at: now() }); };

  /* ======================= SIMULATED TRAFFIC ======================= */
  let acc = 0;
  /* clans are retired from the UI: the simulated join/invite traffic no longer runs */
  false && FL.hooks.tick.push(dt => {
    acc += dt; if (acc < 2) return; acc = 0;
    const c = S().meta && C(), i = c && c.info; if (!i) return;
    const t = now();
    if (!i.in) {
      if (i.applied && t >= i.applied.at) {
        const d = dir(i.applied.id); i.applied = null;
        if (myPower() >= d.min && Math.random() < 0.8) return join(d.id);
        toast(d.crest + ' ' + d.name + ' declined your application' + (myPower() < d.min ? ' — power below their minimum' : '') + '.', 'bad'); X.refreshHub();
      }
      if (t >= i.nextInv && i.inbox.length < 3) { i.nextInv = t + rand(240, 420) * 1000; const cand = DIR.map((d, k) => k).filter(k => DIR[k][4] !== 'open' && DIR[k][5] <= myPower() * 1.5 && i.inbox.indexOf(k) < 0); if (cand.length) { const k = pick(cand); i.inbox.push(k); toast(DIR[k][2] + ' Clan ' + DIR[k][0] + ' sent you an invitation', 'good'); X.refreshHub(); } }
      return;
    }
    if (i.id !== 'own' || i.role !== 'leader') return;
    for (let k = i.pending.length - 1; k >= 0; k--) {
      const p = i.pending[k]; if (t < p.at) continue;
      i.pending.splice(k, 1);
      if (i.members.length + 1 < MAXM && Math.random() < 0.65) { addMember(p.n); toast('🤝 ' + p.n + ' accepted your invitation and joined ' + i.name, 'good'); FL.addChat(i.name, p.n + ' joined the clan.', 'sys'); }
      else toast(p.n + ' turned the invitation down.', 'bad');
      X.refreshHub();
    }
    if (t >= i.nextApp && i.mode !== 'closed' && i.members.length + 1 < MAXM) {
      i.nextApp = t + rand(40, 95) * 1000;
      const n = freeName(); if (!n) return;
      const seed = Math.floor(Math.random() * 900), pw = Math.round(Math.max(1500, myPower()) * (0.45 + rnd(seed) * 1.3));
      if (pw < i.minPower) return;
      if (i.mode === 'open') { addMember(n, seed); toast('🤝 ' + n + ' joined ' + i.name + ' (open clan)', 'good'); FL.addChat(i.name, n + ' joined the clan.', 'sys'); }
      else if (i.requests.length < 6) { i.requests.push({ n, i: seed, power: pw, at: t }); toast('📋 ' + n + ' asks to join ' + i.name, 'good'); }
      X.refreshHub();
    }
  });

  /* ======================= SCREENS ======================= */
  const modeChip = m => '<span class="chip' + (m === 'open' ? '" style="border-color:#2fd866;color:#b8ffcf' : m === 'closed' ? ' lack' : '') + '">' + MODES[m][0] + '</span>';
  function dirRows(q, mine) {
    const i = I(), list = DIR.map((d, k) => dir(k)).filter(d => !q || (d.name + ' ' + d.tag).toLowerCase().indexOf(q) >= 0);
    if (mine && i.in && i.id === 'own') list.push({ id: 'own', name: i.name, tag: i.tag, crest: i.crest, motto: i.motto, mode: i.mode, min: i.minPower, size: i.members.length + 1, power: ownPower(), lv: 1 });
    return list.sort((a, b) => b.power - a.power);
  }
  function gateHTML() {
    const i = I(), q = (FL.ui.clanQ || '').toLowerCase(), list = dirRows(q), p = myPower(), cr = FL.ui.clCrest || CRESTS[0], md = FL.ui.clMode || 'request';
    let h = '<div class="hub-sum">🛡️ <b>You ride alone.</b> Join a clan for Clan Tech bonuses, the Vault, the daily Clan Boss and the Clan Shop — or found your own and run it your way. Your Clan Coins stay with you: 🪙 <b>' + fmt(C().coins) + '</b>.</div>';
    if (i.inbox.length) h += '<div class="h-sec">INVITATIONS</div>' + i.inbox.map(k => { const d = dir(k); return '<div class="live-row on"><span class="lv-ico">' + d.crest + '</span><div class="flex-1 min-w-0"><b>' + d.name + ' [' + d.tag + ']</b><div class="h-note">' + d.motto + ' · ' + d.size + ' / ' + MAXM + ' members · ⚔️ ' + fmt(d.power) + '</div></div><button class="btn sm green" data-action="cl-inv-yes" data-id="' + k + '">ACCEPT</button><button class="btn sm ghost" data-action="cl-inv-no" data-id="' + k + '">DECLINE</button></div>'; }).join('');
    h += '<div class="h-sec">FIND A CLAN</div><div class="adm-line"><input id="cl-q" class="name-input" maxlength="18" placeholder="Search by name or tag…" value="' + esc(FL.ui.clanQ || '') + '"><button class="btn sm" data-action="cl-search">🔍 SEARCH</button>' + (q ? '<button class="btn sm ghost" data-action="cl-clear">SHOW ALL</button>' : '') + '</div>' +
      (list.length ? list.map(d => {
        const low = p < d.min, wait = i.applied && i.applied.id === d.id;
        return '<div class="live-row"><span class="lv-ico">' + d.crest + '</span><div class="flex-1 min-w-0"><b>' + d.name + ' <span class="h-note">[' + d.tag + '] · Lv ' + d.lv + '</span></b><div class="h-note">' + d.motto + '</div><div class="h-note">👥 ' + d.size + ' / ' + MAXM + ' · ⚔️ ' + fmt(d.power) + ' · min. power ' + (d.min ? '<span class="' + (low ? 'lackt' : '') + '">' + fmt(d.min) + '</span>' : 'none') + '</div></div>' + modeChip(d.mode) +
          (d.size >= MAXM ? '<span class="chip">Full</span>' : d.mode === 'closed' ? '<span class="chip">🔒 Invite only</span>' : wait ? '<span class="chip">Applied · <span class="cd" data-until="' + i.applied.at + '"></span></span>' :
            '<button class="btn sm ' + (low || (i.applied && d.mode === 'request') ? 'ghost off' : 'green') + '" data-action="cl-join" data-id="' + d.id + '">' + (d.mode === 'open' ? 'JOIN' : 'APPLY') + '</button>') + '</div>';
      }).join('') : '<div class="h-note" style="padding:6px 2px">No clan matches “' + esc(q) + '”.</div>');
    h += '<div class="h-sec">🏰 FOUND YOUR OWN CLAN · 💎 ' + FOUND_COST + '</div><div class="found-box"><div class="adm-line"><input id="cl-name" class="name-input" maxlength="18" placeholder="Clan name (3–18 characters)" value="' + esc(FL.ui.clName || '') + '"><input id="cl-tag" class="name-input" style="max-width:110px" maxlength="4" placeholder="TAG" value="' + esc(FL.ui.clTag || '') + '"></div>' +
      '<div class="h-note">Crest</div><div class="crest-row">' + CRESTS.map(c => '<button class="crest-pick' + (c === cr ? ' on' : '') + '" data-action="cl-crest" data-v="' + c + '">' + c + '</button>').join('') + '</div>' +
      '<div class="h-note">Who may join</div><div class="sub-tabs">' + Object.keys(MODES).map(k => '<button class="sub-tab' + (k === md ? ' on' : '') + '" data-action="cl-mode" data-v="' + k + '" title="' + MODES[k][1] + '">' + MODES[k][0] + '</button>').join('') + '</div><div class="h-note">' + MODES[md][1] + '</div>' +
      '<button class="btn wide ' + (S().res.gems >= FOUND_COST ? 'green' : 'ghost off') + '" style="margin-top:8px" data-action="cl-found">FOUND THE CLAN · 💎 ' + FOUND_COST + '</button></div>';
    return h;
  }
  function manageHTML() {
    const i = I(), lead = i.id === 'own' && i.role === 'leader', conf = FL.ui.clLeave > now();
    let h = '';
    if (!lead) {
      const ld = roster().find(m => m.role === 'leader');
      h += '<div class="hub-sum">' + i.crest + ' <b>' + esc(i.name) + ' [' + esc(i.tag) + ']</b> — “' + esc(i.motto || '') + '”. Leader: <b>' + (ld ? ld.n : '—') + '</b>. Join mode: ' + MODES[i.mode][0] + '. You are a member here; only the leader can change settings.</div>';
    } else {
      h += '<div class="hub-sum">👑 <b>You lead ' + esc(i.name) + '.</b> ' + (i.members.length + 1) + ' / ' + MAXM + ' members. Vault income and Clan Boss damage grow with every commander you recruit.</div>';
      h += '<div class="h-sec">JOIN REQUESTS' + (i.requests.length ? ' · ' + i.requests.length : '') + '</div>' + (i.requests.length ? i.requests.map(r => '<div class="live-row on"><span class="lv-ico">📋</span><div class="flex-1 min-w-0"><b>' + r.n + '</b><div class="h-note">Power ⚔️ ' + fmt(r.power) + '</div></div><button class="btn sm green" data-action="cl-req" data-n="' + r.n + '" data-ok="1">ACCEPT</button><button class="btn sm ghost" data-action="cl-req" data-n="' + r.n + '">DECLINE</button></div>').join('') :
        '<div class="h-note" style="padding:4px 2px">' + (i.mode === 'request' ? 'Nobody is waiting. Applications arrive every minute or so.' : i.mode === 'open' ? 'The clan is open — commanders join without asking.' : 'Invite only — nobody can apply.') + '</div>');
      h += '<div class="h-sec">INVITE A COMMANDER</div><div class="adm-line"><input id="cl-inv" class="name-input" maxlength="18" placeholder="Commander name…"><button class="btn sm" data-action="cl-invite">🤝 SEND INVITATION</button></div>' +
        (i.pending.length ? '<div class="h-note">Waiting for an answer: ' + i.pending.map(p => '<span class="chip">' + esc(p.n) + ' · <span class="cd" data-until="' + p.at + '"></span></span>').join(' ') + '</div>' : '<div class="h-note">Try a name from the radio or the chat, e.g. ' + POOL.slice(3, 6).join(', ') + '.</div>');
      h += '<div class="h-sec">SETTINGS</div><div class="found-box"><div class="h-note">Who may join</div><div class="sub-tabs">' + Object.keys(MODES).map(k => '<button class="sub-tab' + (k === i.mode ? ' on' : '') + '" data-action="cl-set-mode" data-v="' + k + '">' + MODES[k][0] + '</button>').join('') + '</div><div class="h-note">' + MODES[i.mode][1] + '</div>' +
        '<div class="h-note" style="margin-top:6px">Minimum Combat Power</div><div class="sub-tabs">' + MINP.map(v => '<button class="sub-tab' + (v === i.minPower ? ' on' : '') + '" data-action="cl-set-min" data-v="' + v + '">' + (v ? fmt(v) : 'None') + '</button>').join('') + '</div>' +
        '<div class="h-note" style="margin-top:6px">Motto</div><div class="adm-line"><input id="cl-motto" class="name-input" maxlength="60" value="' + esc(i.motto || '') + '"><button class="btn sm" data-action="cl-set-motto">SAVE</button></div>' +
        '<div class="h-note" style="margin-top:6px">Crest</div><div class="crest-row">' + CRESTS.map(c => '<button class="crest-pick' + (c === i.crest ? ' on' : '') + '" data-action="cl-set-crest" data-v="' + c + '">' + c + '</button>').join('') + '</div></div>';
      h += '<div class="h-sec">MEMBERS</div>' + (i.members.length ? i.members.map(m => '<div class="live-row"><span class="lv-ico">' + (m.role === 'officer' ? '⭐' : '👤') + '</span><div class="flex-1 min-w-0"><b>' + m.n + '</b><div class="h-note">' + (m.role === 'officer' ? 'Officer' : 'Member') + ' · ⚔️ ' + fmt(Math.round(Math.max(1500, myPower()) * (0.45 + rnd(m.i) * 1.3))) + '</div></div>' +
        '<button class="btn sm" data-action="cl-rank" data-n="' + m.n + '">' + (m.role === 'officer' ? 'DEMOTE' : 'PROMOTE') + '</button><button class="btn sm ghost" data-action="cl-kick" data-n="' + m.n + '">KICK</button></div>').join('') : '<div class="h-note" style="padding:4px 2px">Just you so far.</div>');
    }
    h += '<div class="h-sec">' + (lead ? 'STEP DOWN' : 'LEAVE') + '</div><div class="live-row"><span class="lv-ico">🚩</span><div class="flex-1 min-w-0"><b>' + (lead ? (i.members.length ? 'Hand over the clan and leave' : 'Disband the clan') : 'Leave ' + esc(i.name)) + '</b><div class="h-note">You lose this clan\'s Tech bonuses and Vault. Clan Coins stay with you.' + (lead ? ' The founding fee is not refunded.' : '') + '</div></div>' +
      '<button class="btn sm ' + (conf ? 'red' : 'ghost') + '" data-action="cl-leave">' + (conf ? 'CONFIRM' : lead ? (i.members.length ? 'STEP DOWN' : 'DISBAND') : 'LEAVE CLAN') + '</button></div>';
    return h;
  }
  function ladderHTML() {
    const i = I(), rows = dirRows('', true);
    return '<div class="hub-sum">🏆 Clans of this server by total Combat Power. Other clans are simulated.</div><div class="clan-table"><div class="ct-head"><span>#</span><span>CLAN</span><span>POWER</span><span>MEMBERS</span><span>JOIN</span></div>' +
      rows.map((d, k) => '<div class="ct-row' + (d.id === i.id ? ' me' : '') + '"><span>' + (k + 1) + '</span><span>' + d.crest + ' ' + esc(d.name) + ' [' + esc(d.tag) + ']</span><span>⚔️ ' + fmt(d.power) + '</span><span>' + d.size + ' / ' + MAXM + '</span><span>' + MODES[d.mode][0] + '</span></div>').join('') + '</div>';
  }
  X.clanRoster = roster;
  X.clanSize = () => roster().length + 1;
  X.clanSubs = [['manage', '⚙️ Manage'], ['ladder', '🏆 Clan Ladder']];
  X.clanSub = sub => (sub === 'manage' ? manageHTML() : sub === 'ladder' ? ladderHTML() : null);
  X.clanGate = gateHTML;
  X.clanGateBadge = () => I().inbox.length;
  X.clanExtraBadge = () => (I() && I().id === 'own' ? I().requests.length : 0);

  FL.hooks.boot.push(() => {
    const c = S().meta && C(); if (!c) return;
    if (!c.info) {
      const vet = S().stage > 1 || c.coins > 0 || c.donated > 0 || Object.keys(c.tech || {}).length > 0;
      c.info = vet ? { in: true, id: 0, name: 'FROSTBORN', tag: 'FRB', crest: '❄️', motto: DIR[0][3], mode: 'open', minPower: 0, role: 'member' } : { in: false, nextInv: now() + 180000 };
    }
    c.info = Object.assign({ members: [], requests: [], pending: [], applied: null, inbox: [], nextApp: now() + 40000, nextInv: now() + 240000 }, c.info);
  });
  let chatSig = null;
  FL.hooks.hud.push(() => {
    const c = S().meta && C(), i = c && c.info; if (!i) return;
    const sig = i.in ? i.name : '';
    if (sig === chatSig) return; chatSig = sig;
    const a = $('#chat-kind'), b = $('#chat-clan'); if (a) a.textContent = i.in ? 'Clan chat' : 'World chat'; if (b) b.textContent = i.in ? i.name : 'no clan';
  });
  const keepInputs = () => { const a = $('#cl-name'), b = $('#cl-tag'); if (a) FL.ui.clName = a.value; if (b) FL.ui.clTag = b.value; };
  const find = n => I().members.find(m => m.n === n);
  Object.assign(FL.ACTIONS, {
    'cl-search': () => { const q = $('#cl-q'); FL.ui.clanQ = q ? q.value.trim() : ''; if (q) q.blur(); keepInputs(); X.refreshHub(); },
    'cl-clear': () => { FL.ui.clanQ = ''; keepInputs(); X.refreshHub(); },
    'cl-crest': el => { keepInputs(); FL.ui.clCrest = el.dataset.v; X.refreshHub(); },
    'cl-mode': el => { keepInputs(); FL.ui.clMode = el.dataset.v; X.refreshHub(); },
    'cl-found': found,
    'cl-join': el => { const d = dir(+el.dataset.id), i = I(); if (i.in) return; if (myPower() < d.min) return toast(d.name + ' requires ' + fmt(d.min) + ' Combat Power', 'bad'); if (d.size >= MAXM || d.mode === 'closed') return;
      if (d.mode === 'open') return join(d.id);
      if (i.applied) return toast('You already have an application out — wait for the answer', 'bad');
      i.applied = { id: d.id, at: now() + rand(12, 30) * 1000 }; toast('📋 Application sent to ' + d.name + '. Their leader will answer shortly.', 'good'); keepInputs(); FL.save(); X.refreshHub(); },
    'cl-inv-yes': el => { const k = +el.dataset.id; if (I().in) return; join(k); },
    'cl-inv-no': el => { const i = I(), k = i.inbox.indexOf(+el.dataset.id); if (k >= 0) i.inbox.splice(k, 1); keepInputs(); FL.save(); X.refreshHub(); },
    'cl-req': el => { const i = I(), k = i.requests.findIndex(r => r.n === el.dataset.n); if (k < 0) return; const r = i.requests.splice(k, 1)[0];
      if (el.dataset.ok) { if (i.members.length + 1 >= MAXM) return toast('The clan is full', 'bad'); addMember(r.n, r.i); toast('🤝 ' + r.n + ' is now a member of ' + i.name, 'good'); FL.addChat(i.name, r.n + ' joined the clan.', 'sys'); FL.emit('sfx:claim'); } else toast(r.n + ' was turned away.');
      FL.afterChange(); X.refreshHub(); },
    'cl-invite': () => { const i = I(), f = $('#cl-inv'), n = f ? f.value.trim().slice(0, 18) : ''; if (!n) return toast('Type a commander name first', 'bad');
      if (n.toLowerCase() === me().toLowerCase()) return toast('You are already in, Commander', 'bad');
      if (find(n) || i.pending.some(p => p.n === n)) return toast(n + ' is already a member or already invited', 'bad');
      if (i.members.length + i.pending.length + 1 >= MAXM) return toast('No free seats for more invitations', 'bad');
      i.pending.push({ n, at: now() + rand(15, 40) * 1000 }); f.value = ''; f.blur(); toast('🤝 Invitation sent to ' + n, 'good'); FL.save(); X.refreshHub(); },
    'cl-set-mode': el => { I().mode = el.dataset.v; toast('Join mode: ' + MODES[el.dataset.v][0], 'good'); FL.save(); X.refreshHub(); },
    'cl-set-min': el => { I().minPower = +el.dataset.v; I().requests = I().requests.filter(r => r.power >= I().minPower); FL.save(); X.refreshHub(); },
    'cl-set-motto': () => { const f = $('#cl-motto'); if (!f) return; I().motto = f.value.trim().slice(0, 60); f.blur(); toast('Motto saved', 'good'); FL.save(); X.refreshHub(); },
    'cl-set-crest': el => { I().crest = el.dataset.v; FL.save(); X.refreshHub(); },
    'cl-rank': el => { const m = find(el.dataset.n); if (!m) return; m.role = m.role === 'officer' ? 'member' : 'officer'; toast(m.n + (m.role === 'officer' ? ' promoted to Officer ⭐' : ' is a regular member again'), 'good'); FL.save(); X.refreshHub(); },
    'cl-kick': el => { const i = I(), k = i.members.findIndex(m => m.n === el.dataset.n); if (k < 0) return; const m = i.members.splice(k, 1)[0]; toast(m.n + ' was removed from the clan.'); FL.addChat(i.name, m.n + ' left the clan.', 'sys'); FL.afterChange(); X.refreshHub(); },
    'cl-leave': leave,
  });
})();
