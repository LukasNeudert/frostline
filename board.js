'use strict';
/* EMBERAIL — real leaderboards and invites.
   Talks to a small Supabase database (see server/leaderboard.sql). Until BOARD_URL and BOARD_KEY are filled in,
   the screens say "starting soon" and show the player's own records — there are never any made-up players.
   Players are anonymous: a random id in the save, a nickname, and a few numbers. */
(function () {
  const FL = window.FL; if (!FL) return;
  const { $, fmt, toast } = FL;
  const BOARD_URL = 'https://jzeqqcgspwtjaqjrdmsk.supabase.co';
  const BOARD_KEY = 'sb_publishable_rIg12jkoFo20t_OjgFBQGg_QelGePrF';   // the project's publishable (anon) key — safe to ship, the database only allows the checked functions
  const online = () => !!(BOARD_URL && BOARD_KEY);
  const S = () => FL.S, BD = () => S().meta.board;
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  /* ---------- identity ---------- */
  const uuid = () => (crypto.randomUUID ? crypto.randomUUID() : 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, c => { const r = Math.random() * 16 | 0; return (c === 'x' ? r : (r & 3 | 8)).toString(16); }));
  const codeOf = id => { const A = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; let h = 2166136261; for (const ch of id) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619) >>> 0; } let c = ''; for (let i = 0; i < 6; i++) { c += A[h % A.length]; h = Math.floor(h / A.length) || (h ^ 0x9e3779b9) >>> 0; } return c; };
  const link = () => location.origin + '/?ref=' + BD().code;   // the landing page shows the invite and passes the code into the game
  const nick = () => (S().meta.name && S().meta.name !== 'Commander' ? S().meta.name : '');

  /* ---------- server calls ---------- */
  const H = () => ({ apikey: BOARD_KEY, Authorization: 'Bearer ' + BOARD_KEY, 'Content-Type': 'application/json' });
  const rpc = (fn, body) => fetch(BOARD_URL + '/rest/v1/rpc/' + fn, { method: 'POST', headers: H(), body: JSON.stringify(body) }).then(r => (r.ok ? r.json().catch(() => null) : null)).catch(() => null);
  const get = q => fetch(BOARD_URL + '/rest/v1/stoker_scores?' + q, { headers: H() }).then(r => (r.ok ? r.json() : [])).catch(() => []);
  const mine = () => ({ region: (S().meta.region ? S().meta.region.best : 0) + 1, level: window.FLRank ? window.FLRank.level() : 1, stage: S().stage, badges: window.FLRank ? window.FLRank.totalBadges() : 0 });
  /* registers this player's own invite code on the server (also without a nickname) and, with a friend's code, links the two */
  const friendGift = () => { if (BD().gift) return; BD().gift = 1; FL.gain({ gems: 300 }); const b = S().meta.boom; if (b) b.t.turbo = Math.max(Date.now(), b.t.turbo || 0) + 3600000; toast('🤝 Your friend\'s code worked! +300 💎 and Turbo Boiler for 1 hour', 'good'); FL.emit('sfx:unlock'); FL.afterChange(); };
  async function join() {
    if (!online() || !BD() || !BD().code) return null;
    const ok = await rpc('stoker_join', { p_id: BD().id, p_code: BD().code, p_ref: BD().ref || null });
    if (ok === null) return null;                      // offline: try again later
    BD().joined = 1; FL.save();
    if (ok === true) friendGift();
    return ok;
  }
  async function useFriendCode(v) {
    v = String(v || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (v.length !== 6) return 'bad';
    if (v === BD().code) return 'own';
    if (BD().ref) return 'used';
    BD().ref = v;
    const ok = await join();
    if (ok === true) return 'ok';
    BD().ref = ''; FL.save();
    return ok === null ? 'offline' : 'bad';
  }
  /* welcome / launch codes (e.g. EMBER100): limited number of uses, checked and counted on the server, once per player */
  async function usePromo(v) {
    v = String(v || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (v.length < 4) return 'bad';
    if (!online() || !BD()) return 'offline';
    const m = S().meta; m.promos = m.promos || {};
    if (m.promos[v]) return 'used';
    const r = await rpc('stoker_promo_redeem', { p_code: v, p_id: BD().id });
    if (!r) return 'offline';
    if (r.err) return r.err;
    m.promos[v] = Date.now();
    const rw = r.reward || {};
    if (window.FLMeta && window.FLMeta.grant) window.FLMeta.grant(rw); else if (rw.gems) FL.gain({ gems: rw.gems });
    const b = S().meta.boom; if (rw.turbo_h && b) b.t.turbo = Math.max(Date.now(), b.t.turbo || 0) + rw.turbo_h * 3600000;
    toast('🎉 Welcome code accepted! +' + (rw.gems || 0) + ' 💎, Recruit Tickets, Speed-Ups, a Rare Crate and Turbo Boiler', 'good');
    FL.emit('sfx:unlock'); FL.afterChange();
    return 'ok';
  }
  /* any code typed by a player: 6 characters = a friend's invite code, anything longer = a welcome code */
  const useCode = v => (String(v || '').replace(/[^A-Za-z0-9]/g, '').length === 6 ? useFriendCode(v) : usePromo(v));
  const codeMsg = res => ({ own: 'That is your own code, send it to your friends', used: 'You have already used this code', full: 'Sorry, this welcome code has already been used up', offline: 'No connection, try again in a moment' })[res] || 'This code is not valid';
  async function submit() {
    if (!online() || location.protocol !== 'https:') return;      // test copies on the developer's machine never enter the real leaderboard
    if (!BD().joined) await join();
    if (!nick()) return;
    const m = mine();
    await rpc('stoker_submit', { p_id: BD().id, p_name: nick(), p_region: m.region, p_level: m.level, p_stage: m.stage, p_badges: m.badges });
  }

  /* ---------- leaderboards ---------- */
  const TABS = [['far', '🗺️ Farthest', 'order=region.desc,level.desc'], ['lvl', '🎖️ Level', 'order=level.desc,region.desc'], ['badge', '🏅 Badges', 'order=badges.desc,level.desc'], ['clan', '🛡️ Clans', 'order=power.desc'], ['clanw', '👹 Clan bosses', 'order=boss_kills.desc,power.desc']];
  /* the clan week, same as the server: ISO week in Prague time, e.g. 2026-50 */
  const isoWeek = () => {
    const p = new Date(new Date().toLocaleString('en-US', { timeZone: 'Europe/Prague' })), d = new Date(Date.UTC(p.getFullYear(), p.getMonth(), p.getDate()));
    const day = d.getUTCDay() || 7; d.setUTCDate(d.getUTCDate() + 4 - day);
    const y = d.getUTCFullYear(), w = Math.ceil(((d - Date.UTC(y, 0, 1)) / 864e5 + 1) / 7); return y + '-' + String(w).padStart(2, '0');
  };
  const getClans = q => fetch(BOARD_URL + '/rest/v1/stoker_clans?select=id,name,tag,emblem,members,power,boss_kills,boss_week&' + q + '&limit=50', { headers: H() }).then(r => (r.ok ? r.json() : [])).catch(() => []);
  let tab = 'far', rows = null, loading = false;
  async function load() {
    if (!online()) return; loading = true; const t = TABS.find(x => x[0] === tab);
    rows = tab === 'clan' ? await getClans(t[2]) : tab === 'clanw' ? await getClans(t[2] + '&boss_week=eq.' + isoWeek() + '&boss_kills=gt.0') : await get('select=id,name,region,level,badges&name=neq.Stoker&' + t[2] + '&limit=50');
    loading = false; if (FL.ui.modal === 'board') FL.refreshModal();
  }
  function clanRows() {
    const my = window.FLKmen && window.FLKmen.inClan() ? window.FLKmen.state().clan.id : null;
    if (!rows.length) return '<div class="h-note board-soon">' + (tab === 'clanw' ? 'No clan has beaten a boss this week yet. Be the first!' : 'No clans yet. Found the first one!') + '</div><button class="btn wide green" data-action="km-open">🛡️ CLANS</button>';
    return '<div class="board-list">' + rows.map((c, i) => '<button class="board-row board-clan' + (c.id === my ? ' me' : '') + '" data-action="km-preview" data-id="' + c.id + '"><span class="br-n">' + (i < 3 ? ['🥇', '🥈', '🥉'][i] : i + 1) + '</span>' +
      '<img class="km-emb" src="assets/clan/e' + (+c.emblem || 0) + '.webp" alt=""><b class="flex-1 min-w-0"><span><span class="no-tr">' + esc(c.name) + '</span> <span class="km-tag">[' + esc(c.tag) + ']</span></span><small>👥 ' + c.members + '/30</small></b>' +
      '<small>' + (tab === 'clanw' ? '👹 ' + c.boss_kills : '⚔️ ' + FL.fmt(c.power)) + '</small></button>').join('') + '</div>' +
      (my ? '' : '<button class="btn wide" style="margin-top:8px" data-action="km-open">🛡️ FIND OR FOUND A CLAN</button>');
  }
  function boardHTML() {
    const m = mine();
    let h = '<button class="x-btn close" data-action="modal-close">✕</button><h2>🏆 LEADERBOARDS</h2>';
    h += '<div class="sub-tabs">' + TABS.map(t => '<button class="sub-tab ' + (t[0] === tab ? 'on' : '') + '" data-action="board-tab" data-v="' + t[0] + '">' + t[1] + '</button>').join('') + '</div>';
    h += '<div class="star-bal"><b>' + esc(nick() || '—') + '</b><small>region ' + m.region + ' · level ' + m.level + ' · 🏅 ' + m.badges + '</small></div>';
    if (!nick()) h += nameHTML();
    if (!online()) return h + '<div class="h-note board-soon">🏆 Leaderboards with real players are starting soon. Your records are already being counted.</div>';
    if (loading || !rows) return h + '<div class="h-note">Loading…</div>';
    if (tab === 'clan' || tab === 'clanw') return h + '<div class="h-note">' + (tab === 'clan' ? 'Clans by total power of their members.' : 'Clan bosses beaten this week. A new boss every Monday.') + '</div>' + clanRows();
    h += '<div class="board-list">' + rows.map((r, i) => '<div class="board-row' + (r.id === BD().id ? ' me' : '') + '"><span class="br-n">' + (i < 3 ? ['🥇', '🥈', '🥉'][i] : i + 1) + '</span><b class="flex-1 min-w-0">' + esc(r.name) + '</b><small>' +
      (tab === 'badge' ? '🏅 ' + r.badges : tab === 'lvl' ? 'Lv ' + r.level : 'R' + r.region + ' · Lv ' + r.level) + '</small></div>').join('') + '</div>';
    if (!rows.length) h += '<div class="h-note">Be the first on the board!</div>';
    return h + '<div class="h-note" style="margin-top:6px">Other players see your nickname and these numbers. Nothing else.</div>';
  }
  const nameHTML = () => '<div class="adm-line" style="margin:6px 0"><input id="board-name" class="name-input" maxlength="16" placeholder="Your nickname" autocomplete="off"><button class="btn sm green" data-action="board-name">SAVE</button></div>';

  /* ---------- invites ---------- */
  const TIERS = [[1, { gems: 200 }, 0], [3, { gems: 500 }, 5], [5, { gems: 1000 }, 10], [10, { gems: 2000 }, 15], [25, { gems: 5000 }, 40], [50, { gems: 10000 }, 100], [100, { gems: 25000 }, 250]];
  let friends = null;
  async function loadFriends() { if (!online()) return; friends = (await rpc('stoker_invites', { p_code: BD().code })) || []; if (FL.ui.modal === 'invite') FL.refreshModal(); }
  const qualified = () => (friends || []).filter(f => f.region >= 2).length;
  function inviteHTML() {
    let h = '<button class="x-btn close" data-action="modal-close">✕</button><h2>🤝 INVITE FRIENDS</h2>' +
      '<p class="sub">Send your link. Your friend gets 💎 300 and a Turbo Boiler right away; you collect bigger and bigger rewards for every friend who reaches region 2.</p>';
    if (!online()) return h + '<div class="h-note board-soon">🤝 Invites are starting soon together with the leaderboards.</div>';
    h += '<div class="inv-code"><small>YOUR CODE</small><b>' + BD().code + '</b></div><div class="flex gap-2"><button class="btn green flex-1" data-action="inv-share">📤 SHARE LINK</button><button class="btn ghost" data-action="inv-copy">📋 COPY</button></div>';
    const q = qualified();
    h += '<div class="h-sec">REWARDS · ' + q + ' friends counted</div><div class="ev-track">' + TIERS.map((t, i) => {
      const got = BD().claimed[i], ok = q >= t[0];
      return '<div class="ev-tier' + (got ? ' got' : ok ? ' ready' : '') + '"><span class="ev-n">' + t[0] + '</span><div class="flex-1 min-w-0"><b>' + t[0] + ' friends</b><div class="h-note"><span>💎 ' + fmt(t[1].gems) + '</span>' + (t[2] ? ' · <span>⭐ ' + t[2] + '</span>' : '') + '</div></div>' +
        (got ? '<span class="chip">✔</span>' : '<button class="btn sm ' + (ok ? 'green' : 'ghost off') + '" data-action="inv-claim" data-i="' + i + '">CLAIM</button>') + '</div>';
    }).join('') + '</div>';
    h += '<div class="h-sec">YOUR FRIENDS</div>' + (friends === null ? '<div class="h-note">Loading…</div>' : !friends.length ? '<div class="h-note">Nobody yet — send your link!</div>' :
      '<div class="board-list">' + friends.map(f => '<div class="board-row"><span class="br-n">' + (f.region >= 2 ? '✔' : '⏳') + '</span><b class="flex-1 min-w-0">' + esc(f.name) + '</b><small>R' + f.region + ' · Lv ' + f.level + '</small></div>').join('') + '</div>');
    if (!BD().ref && (S().meta.playSec || 0) < 3 * 3600) h += '<div class="h-sec">GOT A FRIEND\'S CODE?</div><div class="adm-line"><input id="inv-ref" class="name-input" maxlength="6" placeholder="ABC123" autocomplete="off" autocapitalize="characters"><button class="btn sm green" data-action="inv-ref">USE</button></div>';
    return h;
  }

  /* ---------- wiring ---------- */
  FL.hooks.boot.push(() => {
    const m = S().meta; if (!m) return;
    m.board = Object.assign({ id: '', code: '', ref: '', joined: 0, gift: 0, claimed: {} }, m.board || {});
    if (!m.board.id) m.board.id = uuid();
    if (!m.board.code) m.board.code = codeOf(m.board.id);
    const ref = (new URLSearchParams(location.search).get('ref') || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (ref && !m.board.ref && ref !== m.board.code && (m.playSec || 0) < 3 * 3600) m.board.ref = ref;
  });
  let acc = 50;
  FL.hooks.tick.push(dt => { acc += dt; if (acc < 60) return; acc = 0; if (S().meta && BD()) submit(); });
  Object.assign(FL.ACTIONS, {
    'board-open': () => { rows = null; FL.openModal('board', boardHTML); load(); },
    'board-tab': el => { tab = el.dataset.v; rows = null; FL.refreshModal(); load(); },
    'board-name': async () => { const i = $('#board-name'), r = await claimName(i && i.value); if (r !== 'ok') return toast(nameMsg(r), 'bad'); toast('✔ Nickname saved', 'good'); submit().then(load); FL.refreshModal(); },
    'invite-open': () => { friends = null; FL.openModal('invite', inviteHTML); loadFriends(); },
    'inv-share': async () => { const url = link(), text = 'Jedu posledním vlakem lidstva. Přidej se k Emberail a dostaneš 300 💎 navíc!'; if (navigator.share) { try { await navigator.share({ title: 'Emberail', text, url }); } catch (e) { /* cancelled */ } } else FL.ACTIONS['inv-copy'](); },
    'inv-copy': async () => { try { await navigator.clipboard.writeText(link()); toast('📋 Link copied', 'good'); } catch (e) { toast(link()); } },
    /* one box for every code: a friend's invite code (6 letters/digits) or a gift code */
    'code-open': () => FL.openModal('code', () => '<button class="x-btn close" data-action="modal-close">✕</button><div class="text-center"><div class="km-big">🎁</div><h2>GOT A CODE?</h2>' +
      '<p class="sub">Type the code from a friend (6 characters), a welcome code or a gift code. Your friend\'s code gives you 💎 300 and a Turbo Boiler.</p></div>' +
      '<input id="any-code" class="name-input code-in" maxlength="24" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="ABC123">' +
      '<button class="btn wide green" style="margin-top:10px" data-action="code-any">✔ USE THE CODE</button>'),
    'code-any': async () => {
      const i = $('#any-code'), raw = (i && i.value || '').trim().toUpperCase().replace(/\s+/g, '');
      if (!raw) return toast('Type your code first', 'bad');
      if (window.crypto && crypto.subtle) {                 // a gift code?
        const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(raw));
        const h = Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, '0')).join('').slice(0, 24);
        if ((window.FL_CODE_HASHES || []).indexOf(h) >= 0) {
          const f = document.createElement('input'); f.id = 'gift-code'; f.value = raw; f.style.display = 'none'; document.body.appendChild(f);
          await FL.ACTIONS['code-redeem'](); f.remove(); FL.closeModal(); return;
        }
      }
      const res = await useCode(raw);                      // a friend's code or a welcome code, checked on the server right away
      if (res === 'ok') return FL.closeModal();
      toast(codeMsg(res), 'bad');
    },
    'inv-ref': async () => { const i = $('#inv-ref'), res = await useFriendCode(i && i.value); if (res !== 'ok') toast(({ own: 'That is your own code, send it to your friends', used: 'You have already used a friend\'s code', offline: 'No connection, try again in a moment' })[res] || 'This code is not valid', 'bad'); FL.refreshModal(); },
    'inv-claim': el => { const i = +el.dataset.i, t = TIERS[i]; if (!t || BD().claimed[i] || qualified() < t[0]) return; BD().claimed[i] = 1; FL.gain(t[1]); if (t[2] && window.FLWork) window.FLWork.giveStars(t[2], 'invites'); FL.emit('sfx:claim'); FL.refreshModal(); FL.afterChange(); },
  });
  const call = (fn, body, keep) => (online() ? fetch(BOARD_URL + '/rest/v1/rpc/' + fn, { method: 'POST', headers: H(), body: JSON.stringify(body), keepalive: !!keep }).then(r => (r.ok ? r.json().catch(() => null) : null)).catch(() => null) : Promise.resolve(null));
  /* nicknames are unique (the server checks, ignoring case, accents and spaces); on success the nickname is saved in the game too */
  async function claimName(v) {
    v = String(v || '').replace(/[<>&"']/g, '').trim().slice(0, 16);
    if (v.length < 2) return 'short';
    if (!online() || !BD()) return 'offline';
    const r = await call('stoker_name_claim', { p_id: BD().id, p_name: v });
    if (r === 'ok') { S().meta.name = v; FL.save(); }
    return r || 'offline';
  }
  const nameMsg = r => ({ taken: 'This nickname is taken, try another one', rude: 'That nickname is not allowed', short: 'At least 2 characters', offline: 'Could not check the nickname, try again in a moment' })[r] || 'Could not save the nickname';
  /* gifts the team sends from the admin panel: collected with this device's id and a secret only this device knows */
  let giftShow = null;
  function giftHTML() {
    const g = giftShow || { gems: 0, msgs: [] };
    return '<div class="text-center"><div class="km-big">🎁</div><h2>A GIFT FROM THE EMBERAIL TEAM</h2>' +
      '<div class="gift-amt">+' + FL.fmt(g.gems) + ' 💎</div>' +
      g.msgs.map(m => '<p class="gift-msg">„' + FL.escHTML(m) + '“</p>').join('') +
      '<button class="btn wide green" style="margin-top:14px" data-action="modal-close">THANKS! 🙏</button></div>';
  }
  function showGift() {
    if (!giftShow) return;
    if (FL.ui.modal || (FL.ui.battle && !FL.ui.battle.over)) return setTimeout(showGift, 3000);
    FL.openModal('gift', giftHTML); FL.emit('sfx:unlock'); setTimeout(() => { if (FL.ui.modal !== 'gift') giftShow = null; }, 1000);
  }
  async function checkGifts() {
    if (!online() || !BD() || !BD().id || !(window.crypto && crypto.getRandomValues)) return;
    if (!BD().gsec) { const a = new Uint8Array(16); crypto.getRandomValues(a); BD().gsec = Array.from(a).map(b => b.toString(16).padStart(2, '0')).join(''); FL.save(); }
    const g = await rpc('stoker_gift_claim', { p_id: BD().id, p_secret: BD().gsec });
    if (!Array.isArray(g) || !g.length) return;
    const gems = g.reduce((a, x) => a + (+x.gems || 0), 0);
    FL.gain({ gems }); FL.afterChange(); FL.save();
    giftShow = { gems: (giftShow ? giftShow.gems : 0) + gems, msgs: (giftShow ? giftShow.msgs : []).concat(g.map(x => x.msg).filter(Boolean)) };
    showGift();
  }
  setTimeout(checkGifts, 8000); setInterval(checkGifts, 120000);
  window.FLBoard = { online, submit, call, claimName, nameMsg, useFriendCode, usePromo, useCode, codeMsg, hasRef: () => !!(BD() && BD().ref), url: BOARD_URL, key: BOARD_KEY, id: () => (S().meta && BD() ? BD().id : '') };
})();
