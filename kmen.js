'use strict';
/* EMBERAIL — clans (kmeny) with real players.
   Everything lives on the server (server/clans.sql): the game only reads through RLS and changes things through
   stoker_clan_* functions, which check who you are and what your role allows.
   - found a clan (💎 500), name + tag + painted emblem + bio, join mode (open / on request / closed), minimum power
   - browse and search clans, join or ask to join, invite link (?clan=<id>)
   - roles: leader, officers, members; accept requests, promote, demote, kick, hand over leadership, disband
   - clan chat with quick messages and free text; the server masks rude words, links and phone numbers; report and block
   - weekly clan boss (3 attacks a day, damage from your power) and a weekly shared goal, both with rewards
   Clans need an account, so nobody loses their clan with a new phone. */
(function () {
  const FL = window.FL, X = window.FLMeta; if (!FL || !X) return;
  const { $, toast } = FL;
  const S = () => FL.S, M = () => FL.S.meta;
  const A = () => window.FLAccount, B = () => window.FLBoard || {};
  const cs = () => !(window.L10n && window.L10n.lang === 'en');
  const T = (c, e) => (cs() ? c : e);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const num = n => { n = Math.round(+n || 0); if (n >= 1e15) return FL.fmt(n); return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ' '); };
  const big = n => FL.fmt(+n || 0);
  const FOUND_COST = 500, MAXM = 30;
  const EMB = i => '<img class="km-emb" src="assets/clan/e' + (Math.max(0, Math.min(11, +i || 0))) + '.webp" alt="">';
  const BOSSES = [
    { cs: 'Ledový titán', en: 'The Ice Titan' }, { cs: 'Železný dreadnought', en: 'The Iron Dreadnought' },
    { cs: 'Mrazivý drak', en: 'The Frost Wyrm' }, { cs: 'Mechanický mamut', en: 'The Steel Mammoth' },
  ];
  const GOALS = {
    upgrade: { ico: '⬆️', cs: 'Vylepšete vagony', en: 'Upgrade wagons' }, raid: { ico: '⚔️', cs: 'Vyhrajte výpravy', en: 'Win expeditions' },
    golden: { ico: '✨', cs: 'Chyťte zlaté vlaky', en: 'Catch Golden Trains' }, chest: { ico: '🎁', cs: 'Otevřete zásobovací truhly', en: 'Open supply chests' },
  };
  const QUICK = [
    ['hi', '👋 Ahoj všichni!', '👋 Hi everyone!'], ['attack', '⚔️ Útočím na bosse!', '⚔️ Attacking the boss!'], ['boss', '👹 Pojďme dorazit bosse!', '👹 Let\'s finish the boss!'],
    ['goal', '🎯 Makám na cíli!', '🎯 Working on the goal!'], ['thanks', '🙏 Díky!', '🙏 Thanks!'], ['gg', '🏆 Skvělá práce!', '🏆 Great job!'],
    ['welcome', '🎉 Vítej v kmeni!', '🎉 Welcome to the clan!'], ['help', '🆘 Kdo pomůže?', '🆘 Who can help?'], ['night', '🌙 Dobrou noc!', '🌙 Good night!'], ['morning', '☀️ Dobré ráno!', '☀️ Good morning!'],
  ];
  const ROLE = { leader: ['👑', 'Vůdce', 'Leader'], officer: ['⭐', 'Důstojník', 'Officer'], member: ['', 'Člen', 'Member'] };
  const roleName = r => T(ROLE[r][1], ROLE[r][2]);
  const MODES = { open: ['🔓', 'Otevřený', 'Open'], request: ['✋', 'Na žádost', 'On request'], closed: ['🔒', 'Zavřený', 'Closed'] };

  /* ---------- local state ---------- */
  const K = () => { const m = M(); m.kmen = Object.assign({ pending: {}, blocked: [], lastRead: 0, rewards: {} }, m.kmen || {}); return m.kmen; };
  let lastSig = '', st = null, loading = false, loadedAt = 0, tab = 'home', view = null, list = null, listQ = '', preview = null, msgs = [], lastMsgId = 0, unread = 0, busy = false, form = null;

  /* ---------- server ---------- */
  async function rpc(fn, body) {
    const tok = A() && await A().token(); if (!tok) return { error: 'signin' };
    try {
      const r = await fetch(B().url + '/rest/v1/rpc/' + fn, { method: 'POST', headers: { apikey: B().key, Authorization: 'Bearer ' + tok, 'Content-Type': 'application/json' }, body: JSON.stringify(body || {}) });
      const j = await r.json().catch(() => null); if (!r.ok) return { error: (j && j.message) || 'server' }; return j || {};
    } catch (e) { return { error: 'offline' }; }
  }
  async function get(path) {
    const tok = A() && A().signedIn() ? await A().token() : null;
    try { const r = await fetch(B().url + '/rest/v1/' + path, { headers: { apikey: B().key, Authorization: 'Bearer ' + (tok || B().key) } }); return r.ok ? await r.json() : null; } catch (e) { return null; }
  }
  const me = () => ({ p_pname: (M().name && M().name !== 'Commander' ? M().name : T('Velitel', 'Commander')), p_power: Math.round(FL.totalPower ? FL.totalPower() : 0), p_region: window.FLRegion ? window.FLRegion.at() + 1 : 1, p_level: window.FLRank ? window.FLRank.level() : 1 });
  async function load(force) {
    if (!A() || !A().signedIn()) { st = null; return; }
    if (loading || (!force && Date.now() - loadedAt < 4000)) return;
    loading = true; const r = await rpc('stoker_clan_me'); loading = false; loadedAt = Date.now();
    if (!r || r.error) return;
    const sig = JSON.stringify(Object.assign({}, r, { now: 0 }));   /* redraw only when something really changed */
    st = r; if (sig === lastSig) return; lastSig = sig;
    refresh();
  }
  const inClan = () => !!(st && st.clan);
  const myRole = () => (st && st.me ? st.me.role : null);
  const isOfficer = () => myRole() === 'leader' || myRole() === 'officer';
  const err = e => toast(({
    signin: T('Kmeny potřebují účet. Přihlas se e-mailem, je to zdarma.', 'Clans need an account. Sign in with your e-mail, it is free.'),
    in_clan: T('Už jsi v kmeni', 'You are already in a clan'), name: T('Název musí mít 3 až 22 znaků a být slušný', 'The name needs 3 to 22 characters and must be polite'),
    name_rude: T('Takový název nejde', 'That name is not allowed'), tag: T('Zkratka musí mít 2 až 4 písmena nebo číslice', 'The tag needs 2 to 4 letters or digits'),
    name_taken: T('Tenhle název už má jiný kmen', 'Another clan already has this name'), tag_taken: T('Tuhle zkratku už má jiný kmen', 'Another clan already uses this tag'),
    full: T('Kmen je plný (30 členů)', 'The clan is full (30 members)'), closed: T('Kmen je zavřený', 'The clan is closed'), power: T('Na tenhle kmen máš zatím malou sílu', 'Your power is too low for this clan'),
    rights: T('Na to nemáš práva', 'You are not allowed to do that'), no_attacks: T('Dnes už nemáš útoky. Zítra zase 3!', 'No attacks left today. 3 more tomorrow!'),
    slow: T('Pomaleji, ať chat nezahltíš 🙂', 'Slow down a little 🙂'), offline: T('Server neodpovídá, zkus to za chvíli', 'The server is not answering, try again soon'), gone: T('Už neexistuje', 'No longer exists'),
  })[e] || T('Něco se nepovedlo, zkus to znovu', 'Something went wrong, please try again'), 'bad');

  /* ---------- the window ---------- */
  const open = (v) => { view = v || null; FL.openModal('kmen', html); if (A() && A().signedIn()) load(true); if (!inClan() && !list) loadList(); };
  /* redraw the clan window without losing what the player is typing (text, cursor, focus) or the chat scroll position;
     the found / edit form is never redrawn by background updates */
  function refresh(force) {
    if (FL.ui.modal !== 'kmen') return;
    if (!force && (view === 'create' || view === 'edit')) return;
    const card = $('#modal-card'), keep = {}, act = document.activeElement;
    if (card) card.querySelectorAll('input[id], textarea[id], select[id]').forEach(e => { keep[e.id] = { v: e.value, f: act === e, a: e.selectionStart, b: e.selectionEnd }; });
    const sc = $('#km-chat-log'), atBottom = sc ? sc.scrollHeight - sc.scrollTop - sc.clientHeight < 60 : true, top = sc ? sc.scrollTop : 0;
    FL.refreshModal();
    Object.keys(keep).forEach(id => {
      const e = document.getElementById(id); if (!e) return; const k = keep[id];
      e.value = k.v; if (k.f) { e.focus({ preventScroll: true }); try { if (k.a != null) e.setSelectionRange(k.a, k.b); } catch (x) { /* not a text field */ } }
    });
    const n = $('#km-chat-log'); if (n) n.scrollTop = atBottom ? n.scrollHeight : top;
  }
  function html() {
    let h = '<button class="x-btn close pk-close" data-action="modal-close">✕</button>';
    if (!A() || !A().signedIn()) return h + hero(T('KMENY', 'CLANS'), T('Hraj s přáteli z celé země', 'Play together with friends')) + signinHTML();
    if (view === 'create' || view === 'edit') return h + formHTML();
    if (view === 'preview' && preview) return h + previewHTML();
    if (!st) return h + hero(T('KMENY', 'CLANS'), '') + '<div class="h-note km-pad">' + T('Načítám…', 'Loading…') + '</div>';
    if (!inClan()) return h + noClanHTML();
    return h + clanHTML();
  }
  const hero = (t, s, extra) => '<div class="pk-hero km-hero"><img src="assets/clan/hall.jpg" alt=""><div class="pk-hero-txt km-ht">' + (extra || '') + '<div><b>' + t + '</b><span>' + s + '</span></div></div></div>';
  function signinHTML() {
    return '<div class="km-card km-center"><div class="km-big">🛡️</div><h3>' + T('Kmeny potřebují účet', 'Clans need an account') + '</h3><p class="sub">' +
      T('Přihlas se e-mailem (bez hesla). Kmen, chat i odměny pak máš na každém zařízení a nikdy o ně nepřijdeš.', 'Sign in with your e-mail (no password). Your clan, chat and rewards then follow you to every device.') +
      '</p><button class="btn wide green" data-action="acct-open">☁️ ' + T('PŘIHLÁSIT SE', 'SIGN IN') + '</button></div>';
  }

  /* ----- no clan: directory ----- */
  async function loadList() {
    const q = listQ.trim().replace(/[%*,()]/g, '');
    const filt = q ? '&or=(name.ilike.*' + encodeURIComponent(q) + '*,tag.ilike.*' + encodeURIComponent(q) + '*)' : '';
    list = await get('stoker_clans?select=id,name,tag,emblem,bio,members,power,join_mode,min_power,boss_kills,week_kills_total,lang&order=power.desc&limit=60' + filt) || [];
    refresh();
  }
  function noClanHTML() {
    const reqs = (st && st.requests) || [], pw = me().p_power;
    let h = hero(T('KMENY', 'CLANS'), T('Spoj se s ostatními, poražte bosse a sdílejte odměny', 'Team up, beat bosses together and share the rewards'));
    h += '<div class="km-actions"><button class="btn green km-found" data-action="km-create"><span>🛡️ ' + T('ZALOŽIT KMEN', 'FOUND A CLAN') + '</span><small>💎 ' + FOUND_COST + '</small></button></div>';
    if (reqs.length) h += '<div class="h-sec">✋ ' + T('MOJE ŽÁDOSTI', 'MY REQUESTS') + '</div>' + reqs.map(r => '<div class="km-row"><b>' + esc(r.name) + ' <span class="km-tag">[' + esc(r.tag) + ']</span></b><span class="h-note">' + T('čeká na schválení', 'waiting for approval') + '</span><button class="btn sm ghost" data-action="km-req-cancel" data-id="' + r.clan_id + '">' + T('ZRUŠIT', 'CANCEL') + '</button></div>').join('');
    h += '<div class="h-sec">🔎 ' + T('NAJDI SVŮJ KMEN', 'FIND YOUR CLAN') + '</div><div class="km-search"><input id="km-q" class="name-input" maxlength="22" placeholder="' + T('Název nebo zkratka…', 'Name or tag…') + '" value="' + esc(listQ) + '"><button class="btn sm" data-action="km-search">🔎</button></div>';
    if (!list) h += '<div class="h-note km-pad">' + T('Načítám kmeny…', 'Loading clans…') + '</div>';
    else if (!list.length) h += '<div class="km-card km-center"><div class="km-big">🏕️</div><p class="sub">' + (listQ ? T('Nic jsme nenašli.', 'Nothing found.') : T('Zatím tu žádný kmen není. Buď první a založ ho!', 'No clans yet. Be the first to found one!')) + '</p></div>';
    else h += '<div class="km-list">' + list.map(c => {
      const ok = c.join_mode !== 'closed' && c.members < MAXM && pw >= c.min_power;
      return '<button class="km-clan" data-action="km-preview" data-id="' + c.id + '">' + EMB(c.emblem) + '<span class="km-clan-txt"><b>' + esc(c.name) + ' <span class="km-tag">[' + esc(c.tag) + ']</span></b>' +
        '<small>' + (c.bio ? esc(c.bio).slice(0, 70) : T('Bez popisu', 'No description')) + '</small>' +
        '<span class="km-chips"><i>👥 ' + c.members + '/' + MAXM + '</i><i>⚔️ ' + big(c.power) + '</i><i>' + MODES[c.join_mode][0] + ' ' + T(MODES[c.join_mode][1], MODES[c.join_mode][2]) + '</i>' + (c.min_power ? '<i>' + T('min. ', 'min ') + big(c.min_power) + '</i>' : '') + '</span></span>' +
        '<span class="km-go' + (ok ? '' : ' off') + '">›</span></button>';
    }).join('') + '</div>';
    return h;
  }
  async function openPreview(id) {
    const c = await get('stoker_clans?select=*&id=eq.' + id); if (!c || !c[0]) return err('gone');
    const mem = await get('stoker_clan_members?select=name,role,power,region,last_seen&clan_id=eq.' + id + '&order=power.desc&limit=30') || [];
    preview = { c: c[0], mem }; open('preview');
  }
  function previewHTML() {
    const c = preview.c, pw = me().p_power, can = c.join_mode !== 'closed' && c.members < MAXM && pw >= c.min_power;
    let h = '<div class="km-head">' + EMB(c.emblem) + '<div><h2>' + esc(c.name) + ' <span class="km-tag">[' + esc(c.tag) + ']</span></h2>' +
      '<span class="km-chips"><i>👥 ' + c.members + '/' + MAXM + '</i><i>⚔️ ' + big(c.power) + '</i><i>' + MODES[c.join_mode][0] + ' ' + T(MODES[c.join_mode][1], MODES[c.join_mode][2]) + '</i>' + (c.min_power ? '<i>' + T('min. síla ', 'min power ') + big(c.min_power) + '</i>' : '') + '</span></div></div>' +
      (c.bio ? '<div class="km-bio">' + esc(c.bio) + '</div>' : '');
    h += can ? '<button class="btn wide green" data-action="km-join" data-id="' + c.id + '">' + (c.join_mode === 'request' ? '✋ ' + T('POŽÁDAT O VSTUP', 'ASK TO JOIN') : '🛡️ ' + T('VSTOUPIT DO KMENE', 'JOIN THE CLAN')) + '</button>'
      : '<div class="btn wide ghost off">' + (c.join_mode === 'closed' ? T('Kmen je zavřený', 'The clan is closed') : c.members >= MAXM ? T('Kmen je plný', 'The clan is full') : T('Potřebuješ sílu ', 'You need power ') + big(c.min_power)) + '</div>';
    h += '<div class="h-sec">👥 ' + T('ČLENOVÉ', 'MEMBERS') + '</div><div class="km-members">' + preview.mem.map(m => memberRow(m, false)).join('') + '</div>';
    return h + '<button class="btn wide ghost" style="margin-top:10px" data-action="km-back">‹ ' + T('ZPĚT', 'BACK') + '</button>';
  }

  /* ----- found / edit form ----- */
  function formHTML() {
    const f = form;
    const modes = ['open', 'request', 'closed'].map(m => '<button class="km-seg' + (f.mode === m ? ' on' : '') + '" data-action="km-f-mode" data-v="' + m + '">' + MODES[m][0] + ' ' + T(MODES[m][1], MODES[m][2]) + '</button>').join('');
    const mins = [0, 1e3, 1e4, 1e5, 1e6, 1e7, 1e8].map(v => '<option value="' + v + '"' + (+f.min === v ? ' selected' : '') + '>' + (v ? big(v) : T('Bez limitu', 'No limit')) + '</option>').join('');
    const edit = view === 'edit', leader = !edit || myRole() === 'leader';
    return '<h2>' + (edit ? '⚙️ ' + T('ÚPRAVA KMENE', 'EDIT CLAN') : '🛡️ ' + T('ZALOŽIT KMEN', 'FOUND A CLAN')) + '</h2>' +
      '<div class="km-form">' +
      '<label>' + T('Erb kmene', 'Clan emblem') + '</label><div class="km-embs">' + Array.from({ length: 12 }, (_, i) => '<button class="' + (f.emblem === i ? 'on' : '') + '" data-action="km-f-emb" data-v="' + i + '">' + EMB(i) + '</button>').join('') + '</div>' +
      (leader ? '<label>' + T('Název (3–22 znaků)', 'Name (3–22 characters)') + '</label><input id="km-f-name" class="name-input" maxlength="22" value="' + esc(f.name) + '" placeholder="' + T('Např. Strážci Severu', 'e.g. Wardens of the North') + '">' +
        '<label>' + T('Zkratka (2–4 znaky)', 'Tag (2–4 characters)') + '</label><input id="km-f-tag" class="name-input km-tag-in" maxlength="4" value="' + esc(f.tag) + '" placeholder="SEV">' : '<div class="h-note">' + T('Název a zkratku může měnit jen vůdce.', 'Only the leader can change the name and tag.') + '</div>') +
      '<label>' + T('O kmeni (bio, až 200 znaků)', 'About the clan (up to 200 characters)') + '</label><textarea id="km-f-bio" class="name-input km-bio-in" maxlength="200" placeholder="' + T('Kdo jste, co hrajete, jak aktivní jste…', 'Who you are, how active you are…') + '">' + esc(f.bio) + '</textarea>' +
      '<label>' + T('Kdo může vstoupit', 'Who can join') + '</label><div class="km-segs">' + modes + '</div>' +
      '<label>' + T('Minimální síla nového člena', 'Minimum power to join') + '</label><select id="km-f-min" class="name-input">' + mins + '</select>' +
      '</div><button class="btn wide green" data-action="km-f-save"' + (busy ? ' disabled' : '') + '>' + (busy ? '…' : edit ? '💾 ' + T('ULOŽIT', 'SAVE') : '🛡️ ' + T('ZALOŽIT', 'FOUND') + ' · 💎 ' + FOUND_COST) + '</button>' +
      '<button class="btn wide ghost" style="margin-top:8px" data-action="km-back">' + T('ZPĚT', 'BACK') + '</button>';
  }
  const readForm = () => { const v = id => { const e = $('#' + id); return e ? e.value : null; }; if (v('km-f-name') != null) form.name = v('km-f-name'); if (v('km-f-tag') != null) form.tag = v('km-f-tag'); if (v('km-f-bio') != null) form.bio = v('km-f-bio'); if (v('km-f-min') != null) form.min = +v('km-f-min'); };

  /* ----- my clan ----- */
  const ago = t => { const s = (Date.now() - new Date(t).getTime()) / 1000; return s < 600 ? '<i class="km-on"></i>' + T('online', 'online') : s < 3600 ? Math.round(s / 60) + ' min' : s < 86400 ? Math.round(s / 3600) + ' h' : Math.round(s / 86400) + ' ' + T('d', 'd'); };
  function memberRow(m, actions) {
    const r = ROLE[m.role] || ROLE.member, mine = !!(st && m.id && m.id === st.uid);
    return '<div class="km-mem' + (m.role !== 'member' ? ' ' + m.role : '') + '"' + (actions && !mine ? ' data-action="km-mem" data-id="' + m.id + '"' : '') + '>' +
      '<span class="km-role">' + (r[0] || '🛡️') + '</span><span class="km-mem-txt"><b>' + esc(m.name) + (mine ? ' <em>(' + T('ty', 'you') + ')</em>' : '') + '</b><small>' + roleName(m.role) + ' · R' + (m.region || 1) + ' · ' + ago(m.last_seen) + '</small></span>' +
      '<span class="km-mem-num"><b>⚔️ ' + big(m.power) + '</b>' + (m.week_damage != null ? '<small>👹 ' + big(m.week_damage) + '</small>' : '') + '</span></div>';
  }
  const weekNo = () => +String((st && st.week) || '0-0').split('-')[1] || 0;
  const boss = () => BOSSES[weekNo() % BOSSES.length];
  const attacksLeft = () => { const m = st.me, d = new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Prague' }); return m.att_day === d ? Math.max(0, 3 - m.att_today) : 3; };
  const goalTiers = () => { const c = st.clan; return Math.min(3, Math.floor(3 * c.goal_progress / Math.max(1, c.goal_target))); };
  const claimable = () => { if (!inClan()) return 0; const m = st.me, c = st.clan; let n = 0; if (m.week_attacks > 0 && c.boss_kills > m.boss_claimed) n += c.boss_kills - m.boss_claimed; if (m.week_goal > 0 && goalTiers() > m.goal_claimed) n += goalTiers() - m.goal_claimed; return n; };

  function clanHTML() {
    const c = st.clan, reqN = (st.requests || []).length;
    let h = hero(esc(c.name), '[' + esc(c.tag) + '] · ' + T('Kmen #', 'Clan #') + st.rank, EMB(c.emblem));
    const tabs = [['home', '🏠', T('Kmen', 'Clan')], ['chat', '💬', T('Chat', 'Chat'), unread], ['boss', '👹', T('Boss', 'Boss'), attacksLeft()], ['goal', '🎯', T('Cíl', 'Goal')], ['members', '👥', T('Členové', 'Members'), reqN], ['top', '🏆', T('Žebříček', 'Ranking')]].concat(isOfficer() ? [['admin', '⚙️', T('Správa', 'Manage')]] : []);
    h += '<div class="pk-jump km-tabs">' + tabs.map(t => '<button class="' + (tab === t[0] ? 'on' : '') + '" data-action="km-tab" data-v="' + t[0] + '">' + t[1] + ' ' + t[2] + (t[3] ? '<i class="km-badge">' + t[3] + '</i>' : '') + '</button>').join('') + '</div>';
    if (tab === 'chat') return h + chatHTML();
    if (tab === 'boss') return h + bossHTML();
    if (tab === 'goal') return h + goalHTML();
    if (tab === 'members') return h + membersHTML();
    if (tab === 'top') return h + topHTML();
    if (tab === 'admin' && isOfficer()) return h + adminHTML();
    return h + homeHTML();
  }
  function homeHTML() {
    const c = st.clan, cl = claimable();
    let h = (c.bio ? '<div class="km-bio">' + esc(c.bio) + '</div>' : '') +
      '<div class="km-stats"><div><b>' + c.members + '/' + MAXM + '</b><small>' + T('členů', 'members') + '</small></div><div><b>' + big(c.power) + '</b><small>' + T('síla kmene', 'clan power') + '</small></div><div><b>#' + st.rank + '</b><small>' + T('v žebříčku', 'ranking') + '</small></div><div><b>' + c.boss_kills + '</b><small>' + T('bossů tento týden', 'bosses this week') + '</small></div></div>';
    if (cl) h += '<button class="btn wide gold km-claim" data-action="km-claim">🎁 ' + T('VYZVEDNOUT ODMĚNY KMENE', 'COLLECT CLAN REWARDS') + ' (' + cl + ')</button>';
    h += '<button class="km-card km-mini boss" data-action="km-tab" data-v="boss"><img src="assets/clan/boss' + (weekNo() % 4) + '.jpg" alt=""><span><b>👹 ' + T(boss().cs, boss().en) + ' · ' + T('úroveň ', 'level ') + c.boss_level + '</b>' + hpBar() + '<small>' + T('Tvoje útoky dnes: ', 'Your attacks today: ') + attacksLeft() + '/3</small></span></button>';
    const g = GOALS[c.goal_kind] || GOALS.upgrade;
    h += '<button class="km-card km-mini" data-action="km-tab" data-v="goal"><span class="km-goal-ico">' + g.ico + '</span><span><b>🎯 ' + T('Týdenní cíl: ', 'Weekly goal: ') + T(g.cs, g.en) + '</b>' + goalBar() + '<small>' + num(c.goal_progress) + ' / ' + num(c.goal_target) + '</small></span></button>';
    h += '<div class="km-actions two"><button class="btn" data-action="km-tab" data-v="chat">💬 ' + T('Chat', 'Chat') + (unread ? ' (' + unread + ')' : '') + '</button><button class="btn" data-action="km-invite">🤝 ' + T('Pozvat přátele', 'Invite friends') + '</button></div>';
    const sys = msgs.filter(x => x.kind === 'system').slice(-5).reverse();
    if (sys.length) h += '<div class="h-sec">📜 ' + T('CO SE DĚJE', 'LATEST') + '</div>' + sys.map(x => '<div class="km-sys">' + sysText(x.body) + '</div>').join('');
    return h + '<button class="btn wide ghost km-leave" data-action="km-leave">🚪 ' + T('Opustit kmen', 'Leave the clan') + '</button>';
  }
  const hpBar = () => { const c = st.clan, p = Math.max(0, Math.min(100, 100 * c.boss_hp / Math.max(1, c.boss_max))); return '<span class="km-hp"><i style="width:' + p.toFixed(1) + '%"></i><em>' + big(c.boss_hp) + ' / ' + big(c.boss_max) + '</em></span>'; };
  const goalBar = () => { const c = st.clan, p = Math.max(0, Math.min(100, 100 * c.goal_progress / Math.max(1, c.goal_target))); return '<span class="km-goal"><i style="width:' + p.toFixed(1) + '%"></i><u style="left:33.3%"></u><u style="left:66.6%"></u></span>'; };

  /* boss */
  const bossReward = lv => ({ gems: 25 + 5 * lv, items: lv % 3 === 0 ? { rareCrate: 1 } : undefined, scrap: 5 });
  function bossHTML() {
    const c = st.clan, m = st.me, left = attacksLeft();
    const top = (st.members || []).filter(x => x.week_damage > 0).sort((a, b) => b.week_damage - a.week_damage).slice(0, 10);
    return '<div class="km-boss"><img src="assets/clan/boss' + (weekNo() % 4) + '.jpg" alt=""><div class="km-boss-name"><b>' + T(boss().cs, boss().en) + '</b><span>' + T('Úroveň ', 'Level ') + c.boss_level + '</span></div><div id="km-hit"></div></div>' + hpBar() +
      '<p class="h-note km-center">' + T('Každý den máš 3 útoky. Síla útoku = tvoje bojová síla. Každá poražená úroveň dá odměnu všem, kdo tento týden zaútočili.', 'You get 3 attacks a day. Damage = your combat power. Every level beaten rewards everyone who attacked this week.') + '</p>' +
      '<div class="km-dots">' + [0, 1, 2].map(i => '<i class="' + (i < left ? 'on' : '') + '">⚔️</i>').join('') + '</div>' +
      (left ? '<button class="btn wide red km-attack" data-action="km-attack"' + (busy ? ' disabled' : '') + '>⚔️ ' + T('ZAÚTOČIT', 'ATTACK') + ' · ' + big(me().p_power) + '</button>' : '<div class="btn wide ghost off">⏳ ' + T('Zítra zase 3 útoky', '3 more attacks tomorrow') + '</div>') +
      (claimable() ? '<button class="btn wide gold km-claim" data-action="km-claim">🎁 ' + T('VYZVEDNOUT ODMĚNY', 'COLLECT REWARDS') + ' (' + claimable() + ')</button>' : '') +
      '<div class="h-sec">🎁 ' + T('ODMĚNA ZA KAŽDOU ÚROVEŇ', 'REWARD FOR EVERY LEVEL') + '</div><div class="h-note">💎 25 + 5 × ' + T('úroveň', 'level') + ' · ⚙️ 5 · 🧰 ' + T('každá 3. úroveň vzácná bedna', 'a rare crate every 3rd level') + '</div>' +
      '<div class="h-sec">🏆 ' + T('NEJVĚTŠÍ POŠKOZENÍ TENTO TÝDEN', 'TOP DAMAGE THIS WEEK') + '</div>' +
      (top.length ? '<div class="km-top">' + top.map((x, i) => '<div><span>' + (['🥇', '🥈', '🥉'][i] || (i + 1) + '.') + '</span><b>' + esc(x.name) + '</b><em>' + big(x.week_damage) + '</em></div>').join('') + '</div>' : '<div class="h-note">' + T('Zatím nikdo neútočil. Buď první!', 'Nobody has attacked yet. Be the first!') + '</div>') +
      '<div class="h-note km-center">' + T('Tvoje poškození tento týden: ', 'Your damage this week: ') + '<b>' + big(m.week_damage) + '</b> · ' + T('nový boss každé pondělí', 'a new boss every Monday') + '</div>';
  }
  /* goal */
  const goalReward = t => (t === 1 ? { gems: 60 } : t === 2 ? { gems: 100, items: { rareCrate: 1 } } : { gems: 150, items: { rareCrate: 2, speed30: 2 } });
  function goalHTML() {
    const c = st.clan, g = GOALS[c.goal_kind] || GOALS.upgrade, tiers = goalTiers();
    const rw = t => { const r = goalReward(t); return '💎 ' + r.gems + (r.items && r.items.rareCrate ? ' · 🧰 ' + r.items.rareCrate : '') + (r.items && r.items.speed30 ? ' · ⏩ 2× 30 min' : ''); };
    return '<div class="km-card km-center"><div class="km-big">' + g.ico + '</div><h3>' + T(g.cs, g.en) + '</h3><p class="sub">' + T('Společný cíl celého kmene na tento týden. Počítá se, co uděláte ve hře.', 'The whole clan\'s goal for this week. Everything you do in the game counts.') + '</p>' + goalBar() +
      '<b class="km-goal-num">' + num(c.goal_progress) + ' / ' + num(c.goal_target) + '</b></div>' +
      '<div class="km-tiers">' + [1, 2, 3].map(t => '<div class="' + (tiers >= t ? 'done' : '') + '"><b>' + Math.round(33.33 * t) + ' %</b><small>' + rw(t) + '</small></div>').join('') + '</div>' +
      (claimable() ? '<button class="btn wide gold km-claim" data-action="km-claim">🎁 ' + T('VYZVEDNOUT ODMĚNY', 'COLLECT REWARDS') + ' (' + claimable() + ')</button>' : '') +
      '<div class="h-note km-center">' + T('Tvůj příspěvek: ', 'Your share: ') + '<b>' + num(st.me.week_goal) + '</b> · ' + T('odměnu dostane každý, kdo přispěl', 'everyone who helped gets the reward') + '</div>' +
      '<div class="h-sec">👥 ' + T('KDO NEJVÍC POMÁHÁ', 'TOP HELPERS') + '</div><div class="km-top">' + (st.members || []).filter(x => x.week_goal > 0).sort((a, b) => b.week_goal - a.week_goal).slice(0, 10).map((x, i) => '<div><span>' + (['🥇', '🥈', '🥉'][i] || (i + 1) + '.') + '</span><b>' + esc(x.name) + '</b><em>' + num(x.week_goal) + '</em></div>').join('') + '</div>';
  }
  /* members */
  function membersHTML() {
    const reqs = st.requests || [];
    let h = '';
    if (isOfficer() && reqs.length) h += '<div class="h-sec">✋ ' + T('ŽÁDOSTI O VSTUP', 'JOIN REQUESTS') + ' · ' + reqs.length + '</div>' + reqs.map(r => '<div class="km-row"><b>' + esc(r.name) + '</b><small>⚔️ ' + big(r.power) + ' · R' + r.region + '</small><span class="km-row-btns"><button class="btn sm green" data-action="km-answer" data-id="' + r.id + '" data-v="1">✔</button><button class="btn sm ghost" data-action="km-answer" data-id="' + r.id + '" data-v="0">✕</button></span></div>').join('');
    h += '<div class="h-sec">👥 ' + T('ČLENOVÉ', 'MEMBERS') + ' · ' + (st.members || []).length + '/' + MAXM + '</div><div class="km-members">' + (st.members || []).map(m => memberRow(m, true)).join('') + '</div>';
    return h + '<div class="h-note km-center">' + T('Ťukni na člena pro další možnosti.', 'Tap a member for options.') + '</div>';
  }
  function memberMenuHTML(id) {
    const m = (st.members || []).find(x => x.id === id); if (!m) return '';
    const my = myRole(), can = d => (d === 'kick' ? (my === 'leader' || (my === 'officer' && m.role === 'member')) : my === 'leader');
    const blocked = K().blocked.includes(id);
    return '<button class="x-btn close" data-action="km-back">✕</button><div class="km-center"><div class="km-big">' + (ROLE[m.role][0] || '🛡️') + '</div><h2>' + esc(m.name) + '</h2><p class="sub">' + roleName(m.role) + ' · ⚔️ ' + big(m.power) + ' · R' + m.region + '</p></div>' +
      '<div class="km-menu">' +
      (can('promote') && m.role === 'member' ? '<button class="btn wide" data-action="km-do" data-id="' + id + '" data-v="promote">⭐ ' + T('Povýšit na důstojníka', 'Promote to officer') + '</button>' : '') +
      (can('demote') && m.role === 'officer' ? '<button class="btn wide" data-action="km-do" data-id="' + id + '" data-v="demote">⬇️ ' + T('Sesadit na člena', 'Demote to member') + '</button>' : '') +
      (can('leader') ? '<button class="btn wide" data-action="km-do" data-id="' + id + '" data-v="leader">👑 ' + T('Předat vedení kmene', 'Make clan leader') + '</button>' : '') +
      (can('kick') && m.role !== 'leader' ? '<button class="btn wide red" data-action="km-do" data-id="' + id + '" data-v="kick">🚪 ' + T('Vyhodit z kmene', 'Kick from the clan') + '</button>' : '') +
      '<button class="btn wide ghost" data-action="km-block" data-id="' + id + '">' + (blocked ? '🔈 ' + T('Odblokovat zprávy', 'Unblock messages') : '🔇 ' + T('Blokovat jeho zprávy', 'Block their messages')) + '</button>' +
      '</div>';
  }
  /* ranking */
  let topList = null;
  async function loadTop() { topList = await get('stoker_clans?select=id,name,tag,emblem,members,power,boss_kills&order=power.desc&limit=50') || []; refresh(); }
  function topHTML() {
    if (!topList) { loadTop(); return '<div class="h-note km-pad">' + T('Načítám…', 'Loading…') + '</div>'; }
    return '<div class="km-list">' + topList.map((c, i) => '<button class="km-clan' + (c.id === st.clan.id ? ' mine' : '') + '" data-action="km-preview" data-id="' + c.id + '"><span class="km-rank">' + (['🥇', '🥈', '🥉'][i] || (i + 1)) + '</span>' + EMB(c.emblem) + '<span class="km-clan-txt"><b>' + esc(c.name) + ' <span class="km-tag">[' + esc(c.tag) + ']</span></b><span class="km-chips"><i>👥 ' + c.members + '</i><i>⚔️ ' + big(c.power) + '</i><i>👹 ' + c.boss_kills + '</i></span></span></button>').join('') + '</div>';
  }
  /* admin */
  function adminHTML() {
    const c = st.clan;
    return '<div class="km-menu"><button class="btn wide" data-action="km-edit">✏️ ' + T('Upravit kmen (erb, bio, vstup)', 'Edit clan (emblem, bio, joining)') + '</button>' +
      '<button class="btn wide" data-action="km-invite">🤝 ' + T('Pozvánka pro přátele (odkaz)', 'Invite link for friends') + '</button>' +
      '<button class="btn wide" data-action="km-tab" data-v="members">✋ ' + T('Žádosti a členové', 'Requests and members') + ((st.requests || []).length ? ' (' + st.requests.length + ')' : '') + '</button>' +
      '<div class="h-note">' + T('Režim vstupu: ', 'Joining: ') + MODES[c.join_mode][0] + ' ' + T(MODES[c.join_mode][1], MODES[c.join_mode][2]) + (c.min_power ? ' · ' + T('min. síla ', 'min power ') + big(c.min_power) : '') + '</div>' +
      (myRole() === 'leader' ? '<button class="btn wide red" style="margin-top:14px" data-action="km-disband">💥 ' + T('Rozpustit kmen', 'Disband the clan') + '</button>' : '') + '</div>' +
      '<div class="h-note km-center">' + T('Vůdce může vše. Důstojník přijímá žádosti, vyhazuje členy, upravuje bio a maže nevhodné zprávy.', 'The leader can do everything. Officers accept requests, kick members, edit the bio and delete bad messages.') + '</div>';
  }

  /* ----- chat ----- */
  const quickText = k => { const q = QUICK.find(x => x[0] === k); return q ? T(q[1], q[2]) : '💬'; };
  function sysText(b) {
    const p = String(b).split('|'), n = esc(p[1] || '');
    return ({ founded: '🛡️ ' + n + T(' založil(a) kmen', ' founded the clan'), joined: '👋 ' + n + T(' se přidal(a) ke kmeni', ' joined the clan'), left: '🚪 ' + n + T(' opustil(a) kmen', ' left the clan'),
      kicked: '🚫 ' + n + T(' byl(a) vyhozen(a)', ' was kicked'), promote: '⭐ ' + n + T(' je nový důstojník', ' is now an officer'), demote: '⬇️ ' + n + T(' už není důstojník', ' is no longer an officer'),
      leader: '👑 ' + n + T(' teď vede kmen', ' now leads the clan'), boss: '👹 ' + esc(p[2] || '') + T(' porazil(a) bosse úrovně ', ' beat the boss level ') + esc(p[1] || '') + '!' })[p[0]] || esc(b);
  }
  function chatHTML() {
    const blocked = K().blocked;
    const rows = msgs.filter(x => !blocked.includes(x.user_id)).map(x => {
      if (x.kind === 'system') return '<div class="km-sys">' + sysText(x.body) + '</div>';
      const mine = x.user_id && x.user_id === st.uid;
      const t = new Date(x.created_at), time = t.toLocaleTimeString(cs() ? 'cs-CZ' : 'en-GB', { hour: '2-digit', minute: '2-digit' });
      return '<div class="km-msg' + (mine ? ' mine' : '') + (x.kind === 'quick' ? ' quick' : '') + '" data-action="km-msg" data-id="' + x.id + '"><small>' + (ROLE[x.role] ? ROLE[x.role][0] + ' ' : '') + esc(x.name) + ' · ' + time + '</small><p>' + (x.kind === 'quick' ? quickText(x.body) : esc(x.body)) + '</p></div>';
    }).join('');
    return '<div id="km-chat-log" class="km-chat">' + (rows || '<div class="h-note km-center">' + T('Zatím ticho. Napiš první zprávu! 👋', 'Quiet so far. Say hi! 👋') + '</div>') + '</div>' +
      '<div class="km-quick">' + QUICK.map(q => '<button data-action="km-quick" data-v="' + q[0] + '">' + T(q[1], q[2]) + '</button>').join('') + '</div>' +
      '<div class="km-say"><input id="km-say" class="name-input" maxlength="200" placeholder="' + T('Napiš zprávu…', 'Write a message…') + '" autocomplete="off"><button class="btn green" data-action="km-send">➤</button></div>' +
      '<p class="h-note km-center">' + T('Buď slušný. Sprostá slova, odkazy a telefonní čísla se automaticky skryjí. Zprávu nahlásíš nebo autora zablokuješ ťuknutím na ni.', 'Be nice. Rude words, links and phone numbers are hidden automatically. Tap a message to report it or block its author.') + '</p>';
  }
  function msgMenuHTML(id) {
    const x = msgs.find(m => m.id === id); if (!x) return '';
    return '<button class="x-btn close" data-action="km-back">✕</button><div class="km-center"><h2>💬 ' + esc(x.name) + '</h2><div class="km-bio">' + (x.kind === 'quick' ? quickText(x.body) : esc(x.body)) + '</div></div><div class="km-menu">' +
      '<button class="btn wide" data-action="km-report" data-id="' + id + '">🚩 ' + (isOfficer() ? T('Smazat zprávu', 'Delete message') : T('Nahlásit zprávu', 'Report message')) + '</button>' +
      (x.user_id ? '<button class="btn wide ghost" data-action="km-block" data-id="' + x.user_id + '">🔇 ' + (K().blocked.includes(x.user_id) ? T('Odblokovat autora', 'Unblock author') : T('Blokovat autora', 'Block author')) + '</button>' : '') + '</div>';
  }
  async function pullChat() {
    if (!inClan()) return;
    const rows = await get('stoker_clan_messages?select=id,user_id,name,role,kind,body,created_at&clan_id=eq.' + st.clan.id + (lastMsgId ? '&id=gt.' + lastMsgId : '') + '&order=id.desc&limit=60');
    if (!rows || !rows.length) return;
    rows.reverse(); msgs = msgs.concat(rows).slice(-150); lastMsgId = msgs[msgs.length - 1].id;
    if (FL.ui.modal === 'kmen' && tab === 'chat') { K().lastRead = lastMsgId; unread = 0; }
    else unread = msgs.filter(x => x.id > (K().lastRead || 0) && x.kind !== 'system' && x.user_id !== st.uid && !K().blocked.includes(x.user_id)).length;
    refresh();
  }

  /* ----- rewards and progress ----- */
  async function claimRewards() {
    if (busy) return; busy = true;
    const r = await rpc('stoker_clan_claim'); busy = false;
    if (r.error) return err(r.error);
    let gems = 0, crates = 0;
    for (let i = 0; i < (r.boss_levels || 0); i++) { const rw = bossReward(r.boss_from + i); X.grant(rw, innerWidth / 2, innerHeight / 2); gems += rw.gems; if (rw.items) crates += rw.items.rareCrate; }
    for (let i = 0; i < (r.goal_tiers || 0); i++) { const rw = goalReward(r.goal_from + i); X.grant(rw, innerWidth / 2, innerHeight / 2); gems += rw.gems; if (rw.items && rw.items.rareCrate) crates += rw.items.rareCrate; }
    if (gems) { if (window.FLBoom) window.FLBoom.boom('+' + num(gems) + ' 💎', T('ODMĚNY KMENE', 'CLAN REWARDS') + (crates ? ' · 🧰 ' + crates : ''), '#ffd24a'); FL.emit('sfx:unlock'); FL.afterChange(); }
    else toast(T('Zatím tu nic není', 'Nothing to collect yet'));
    load(true);
  }
  async function sync() {
    if (!inClan()) return;
    const p = K().pending, goal = { upgrade: p.upgrade || 0, raid: p.raid || 0, golden: p.golden || 0, chest: p.chest || 0 };
    const r = await rpc('stoker_clan_sync', Object.assign(me(), { p_goal: goal }));
    if (r && r.ok) { K().pending = {}; FL.save(); }
  }
  FL.hooks.emit.push((type, n) => {
    if (!M() || !inClan()) return;
    const key = { wagonUp: 'upgrade', raidWin: 'raid', golden: 'golden', chest: 'chest' }[type]; if (!key) return;
    const p = K().pending; p[key] = (p[key] || 0) + (typeof n === 'number' && n > 0 && n < 1000 ? n : 1);
  });

  /* ---------- timers ---------- */
  let tSync = 0, tChat = 0, tLoad = 0;
  FL.hooks.tick.push(dt => {
    if (!M() || !A() || !A().signedIn()) return;
    tSync += dt; tChat += dt; tLoad += dt;
    const open = FL.ui.modal === 'kmen';
    if (tLoad > (open ? 15 : 90)) { tLoad = 0; load(true); }
    if (inClan() && tChat > (open && tab === 'chat' ? 4 : 40)) { tChat = 0; pullChat(); }
    if (inClan() && tSync > 75) { tSync = 0; sync(); }
  });
  FL.hooks.boot.push(() => {
    if (!M()) return; K();
    const q = new URLSearchParams(location.search), inv = q.get('clan');
    if (inv && /^[0-9a-f-]{36}$/i.test(inv)) { M().kmen.invite = inv; q.delete('clan'); history.replaceState(null, '', location.pathname + (q.toString() ? '?' + q : '') + location.hash); }
    setTimeout(async () => {
      await load(true); if (inClan()) { pullChat(); sync(); }
      const iv = K().invite; if (iv && !inClan()) { K().invite = null; openPreview(iv); }
    }, 4000);
  });

  /* main-screen chip: boss attacks, rewards, requests, unread chat */
  window.FLBarChips = (window.FLBarChips || []).concat([() => {
    if (!M() || !inClan()) return '';
    const n = claimable(), a = attacksLeft(), r = isOfficer() ? (st.requests || []).length : 0;
    if (n) return '<button class="live-chip ready" data-action="km-open" data-v="home">🛡️ ' + T('Odměny kmene', 'Clan rewards') + ' · ' + n + '</button>';
    if (a) return '<button class="live-chip km-chip" data-action="km-open" data-v="boss">👹 ' + T('Boss kmene', 'Clan boss') + ' · ' + a + '/3</button>';
    if (r) return '<button class="live-chip km-chip" data-action="km-open" data-v="members">✋ ' + r + ' ' + T('žádost', 'request') + '</button>';
    if (unread) return '<button class="live-chip km-chip" data-action="km-open" data-v="chat">💬 ' + unread + '</button>';
    return '';
  }]);

  /* ---------- actions ---------- */
  const confirmBox = (title, text, act, id, btn) => FL.openModal('kmen-confirm', () => '<div class="km-center"><h2>' + title + '</h2><p class="sub">' + text + '</p></div><button class="btn wide red" data-action="' + act + '"' + (id ? ' data-id="' + id + '"' : '') + ' data-ok="1">' + btn + '</button><button class="btn wide ghost" style="margin-top:8px" data-action="km-open">' + T('ZRUŠIT', 'CANCEL') + '</button>');
  Object.assign(FL.ACTIONS, {
    'km-open': el => { if (el && el.dataset && el.dataset.v) tab = el.dataset.v; open(null); if (tab === 'chat') pullChat(); },
    'km-back': () => { const v = view; view = null; preview = null; if (v === 'create' || v === 'edit') form = null; open(null); },
    'km-tab': el => { tab = el.dataset.v; if (tab === 'chat') { K().lastRead = lastMsgId; unread = 0; pullChat(); setTimeout(() => { const n = $('#km-chat-log'); if (n) n.scrollTop = n.scrollHeight; }, 50); } if (tab === 'top') topList = null; FL.refreshModal(); },
    'km-search': () => { const i = $('#km-q'); listQ = i ? i.value : ''; list = null; FL.refreshModal(); loadList(); },
    'km-preview': el => openPreview(el.dataset.id),
    'km-create': () => {
      if (S().res.gems < FOUND_COST) return toast(T('Na založení kmene potřebuješ 💎 ' + FOUND_COST, 'You need 💎 ' + FOUND_COST + ' to found a clan'), 'bad');
      form = { name: '', tag: '', bio: '', emblem: Math.floor(Math.random() * 12), mode: 'open', min: 0 }; open('create');
    },
    'km-edit': () => { const c = st.clan; form = { name: c.name, tag: c.tag, bio: c.bio, emblem: c.emblem, mode: c.join_mode, min: c.min_power }; open('edit'); },
    'km-f-emb': el => { readForm(); form.emblem = +el.dataset.v; FL.refreshModal(); },
    'km-f-mode': el => { readForm(); form.mode = el.dataset.v; FL.refreshModal(); },
    'km-f-save': async () => {
      readForm(); if (busy) return;
      const edit = view === 'edit';
      if (!edit && S().res.gems < FOUND_COST) return toast(T('Nemáš dost diamantů', 'Not enough gems'), 'bad');
      busy = true; FL.refreshModal();
      const r = edit ? await rpc('stoker_clan_set', { p_name: myRole() === 'leader' ? form.name : '', p_tag: form.tag, p_bio: form.bio, p_emblem: form.emblem, p_mode: form.mode, p_min: form.min })
        : await rpc('stoker_clan_create', Object.assign({ p_name: form.name, p_tag: form.tag, p_bio: form.bio, p_emblem: form.emblem, p_mode: form.mode, p_min: form.min, p_lang: cs() ? 'cs' : 'en' }, me()));
      busy = false;
      if (r.error) { FL.refreshModal(); return err(r.error); }
      if (!edit) { FL.pay({ gems: FOUND_COST }); if (window.FLBoom) window.FLBoom.boom('🛡️', T('KMEN ZALOŽEN!', 'CLAN FOUNDED!'), '#ffd24a'); FL.emit('sfx:unlock'); if (window.FLStats) window.FLStats.track('clan_create'); FL.afterChange(); }
      else toast(T('Uloženo', 'Saved'), 'good');
      view = null; form = null; tab = 'home'; msgs = []; lastMsgId = 0; await load(true); pullChat(); open(null);
    },
    'km-join': async el => {
      if (busy) return; busy = true;
      const r = await rpc('stoker_clan_join', Object.assign({ p_clan: el.dataset.id }, me())); busy = false;
      if (r.error) return err(r.error);
      if (r.requested) { toast(T('Žádost odeslána. Jakmile tě přijmou, jsi v kmeni.', 'Request sent. You are in as soon as they accept.'), 'good'); view = null; preview = null; await load(true); return open(null); }
      if (window.FLBoom) window.FLBoom.boom('🛡️', T('JSI V KMENI!', 'YOU JOINED!'), '#7fe9ff'); FL.emit('sfx:unlock'); if (window.FLStats) window.FLStats.track('clan_join');
      view = null; preview = null; tab = 'home'; msgs = []; lastMsgId = 0; await load(true); pullChat(); open(null);
    },
    'km-req-cancel': async el => { await rpc('stoker_clan_request_cancel', { p_clan: el.dataset.id }); load(true); },
    'km-answer': async el => { const r = await rpc('stoker_clan_answer', { p_user: el.dataset.id, p_accept: el.dataset.v === '1' }); if (r.error) err(r.error); load(true); pullChat(); },
    'km-mem': el => FL.openModal('kmen-mem', () => memberMenuHTML(el.dataset.id)),
    'km-do': el => {
      const id = el.dataset.id, d = el.dataset.v, m = (st.members || []).find(x => x.id === id);
      const go = async () => { const r = await rpc('stoker_clan_member', { p_user: id, p_do: d }); if (r.error) err(r.error); else toast(T('Hotovo', 'Done'), 'good'); await load(true); pullChat(); open(null); };
      if ((d === 'kick' || d === 'leader') && !el.dataset.ok) return confirmBox(d === 'kick' ? '🚪 ' + T('Vyhodit?', 'Kick?') : '👑 ' + T('Předat vedení?', 'Hand over leadership?'), esc(m ? m.name : ''), 'km-do', id + '" data-v="' + d, T('ANO', 'YES'));
      go();
    },
    'km-block': el => { const k = K(), id = el.dataset.id, i = k.blocked.indexOf(id); if (i >= 0) k.blocked.splice(i, 1); else k.blocked.push(id); FL.save(); toast(i >= 0 ? T('Odblokováno', 'Unblocked') : T('Zprávy tohoto hráče už neuvidíš', 'You will no longer see this player\'s messages'), 'good'); tab = 'chat'; open(null); },
    'km-msg': el => FL.openModal('kmen-msg', () => msgMenuHTML(+el.dataset.id)),
    'km-report': async el => { const id = +el.dataset.id; const r = await rpc('stoker_clan_report', { p_msg: id }); if (r.error) err(r.error); else { if (r.hidden) msgs = msgs.filter(x => x.id !== id); toast(isOfficer() ? T('Zpráva smazána', 'Message deleted') : T('Díky, nahlášeno. Po dvou nahlášeních zpráva zmizí.', 'Thanks, reported. After two reports the message disappears.'), 'good'); } tab = 'chat'; open(null); },
    'km-quick': async el => { const r = await rpc('stoker_clan_say', { p_kind: 'quick', p_body: el.dataset.v }); if (r.error) return err(r.error); pullChat(); },
    'km-send': async () => {
      const i = $('#km-say'); const v = i ? i.value.trim() : ''; if (!v) return;
      i.value = '';
      const r = await rpc('stoker_clan_say', { p_kind: 'text', p_body: v }); if (r.error) { i.value = v; return err(r.error); }
      if (r.filtered) toast(T('Část zprávy byla skryta filtrem 🙂', 'Part of your message was hidden by the filter 🙂'));
      pullChat();
    },
    'km-attack': async () => {
      if (busy) return; busy = true; FL.refreshModal();
      const r = await rpc('stoker_clan_attack'); busy = false;
      if (r.error) { FL.refreshModal(); return err(r.error); }
      FL.shake(true); FL.emit('sfx:claim');
      if (window.FLBoom) window.FLBoom.boom((r.crit ? '💥 ' : '⚔️ ') + big(r.damage), r.killed ? T('BOSS PORAŽEN! ÚROVEŇ ', 'BOSS DOWN! LEVEL ') + r.level : r.crit ? T('KRITICKÝ ZÁSAH!', 'CRITICAL HIT!') : T('ZÁSAH', 'HIT'), r.killed ? '#ffd24a' : '#ff8a3c');
      if (window.FLStats) window.FLStats.track('clan_attack');
      await load(true); pullChat();
    },
    'km-claim': claimRewards,
    'km-invite': async () => {
      const c = st.clan, url = location.origin + '/play.html?clan=' + c.id, text = T('Přidej se k mému kmeni ' + c.name + ' [' + c.tag + '] v Emberailu!', 'Join my clan ' + c.name + ' [' + c.tag + '] in Emberail!');
      if (navigator.share) { try { await navigator.share({ title: 'Emberail', text, url }); return; } catch (e) { /* cancelled */ } }
      try { await navigator.clipboard.writeText(url); toast(T('📋 Odkaz zkopírován', '📋 Link copied'), 'good'); } catch (e) { toast(url); }
    },
    'km-leave': el => {
      if (!el.dataset.ok) return confirmBox('🚪 ' + T('Opustit kmen?', 'Leave the clan?'), myRole() === 'leader' ? T('Vedení převezme důstojník nebo nejstarší člen.', 'An officer or the longest member takes over.') : T('Můžeš se pak přidat k jinému.', 'You can join another one afterwards.'), 'km-leave', '', T('OPUSTIT', 'LEAVE'));
      (async () => { const r = await rpc('stoker_clan_leave'); if (r.error) return err(r.error); st = null; msgs = []; lastMsgId = 0; tab = 'home'; list = null; await load(true); open(null); })();
    },
    'km-disband': el => {
      if (!el.dataset.ok) return confirmBox('💥 ' + T('Rozpustit kmen?', 'Disband the clan?'), T('Kmen, chat i postup na bossovi se smažou pro všechny členy. Nejde to vrátit.', 'The clan, chat and boss progress are deleted for every member. This cannot be undone.'), 'km-disband', '', T('ROZPUSTIT NAVŽDY', 'DISBAND FOR GOOD'));
      (async () => { const r = await rpc('stoker_clan_disband'); if (r.error) return err(r.error); st = null; msgs = []; lastMsgId = 0; tab = 'home'; list = null; await load(true); open(null); })();
    },
  });
  document.addEventListener('keydown', e => { if (e.key !== 'Enter') return; if (e.target.id === 'km-say') FL.ACTIONS['km-send'](); else if (e.target.id === 'km-q') FL.ACTIONS['km-search'](); });
  window.FLKmen = { open: () => FL.ACTIONS['km-open']({ dataset: {} }), inClan, state: () => st, pull: pullChat, reload: () => load(true) };
})();
