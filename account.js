'use strict';
/* EMBERAIL — player accounts and cloud save.
   Sign-in with an e-mail code (no password): Supabase Auth sends a short code, the player types it in.
   The whole save is then kept in the cloud, so progress survives a new phone, a cleared browser or playing on a computer.
   One-time reward for registering. Players can sign out or delete their account (and all its data) any time. */
(function () {
  const FL = window.FL; if (!FL) return;
  const { $, fmt, toast } = FL;
  const SAVE_KEY = 'frostline.save.v1', AUTH_KEY = 'emberail.auth';
  const REWARD = { gems: 300 }, REWARD_STARS = 5;
  const S = () => FL.S;
  const B = () => window.FLBoard || {};
  const cs = () => (window.L10n && window.L10n.lang === 'cs');
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  /* ---------- session ---------- */
  let auth = null;
  try { auth = JSON.parse(localStorage.getItem(AUTH_KEY) || 'null'); } catch (e) { auth = null; }
  const keep = () => { try { if (auth) localStorage.setItem(AUTH_KEY, JSON.stringify(auth)); else localStorage.removeItem(AUTH_KEY); } catch (e) { /* storage off */ } };
  const signedIn = () => !!(auth && auth.refresh_token);
  const url = p => B().url + p;
  const hdr = tok => ({ apikey: B().key, Authorization: 'Bearer ' + (tok || B().key), 'Content-Type': 'application/json' });
  async function post(p, body, tok) {
    try { const r = await fetch(url(p), { method: 'POST', headers: hdr(tok), body: JSON.stringify(body) }); const j = await r.json().catch(() => ({})); return { ok: r.ok, j }; } catch (e) { return { ok: false, j: { msg: 'offline' } }; }
  }
  function setSession(j) {
    if (!j || !j.access_token) return false;
    auth = { access_token: j.access_token, refresh_token: j.refresh_token, expires_at: Date.now() + (j.expires_in || 3600) * 1000, email: (j.user && j.user.email) || (auth && auth.email) || '', uid: (j.user && j.user.id) || (auth && auth.uid) || '' };
    keep(); return true;
  }
  async function token() {
    if (!signedIn()) return null;
    if (auth.expires_at - Date.now() > 60000) return auth.access_token;
    const r = await post('/auth/v1/token?grant_type=refresh_token', { refresh_token: auth.refresh_token });
    if (r.ok && setSession(r.j)) return auth.access_token;
    if (r.j && r.j.msg === 'offline') return null;
    auth = null; keep(); return null;   // the session was revoked or expired for good
  }

  /* ---------- cloud save ---------- */
  const localSave = () => { try { FL.save(); return JSON.parse(localStorage.getItem(SAVE_KEY) || 'null'); } catch (e) { return null; } };
  const summary = d => { const m = (d && d.meta) || {}; return { sec: Math.round(m.playSec || 0), reg: (m.region ? m.region.best : 0) + 1, lv: m.rank ? m.rank.lv : 1, stage: d ? d.stage || 1 : 1 }; };
  async function cloudGet() {
    const t = await token(); if (!t) return { err: true };
    try {
      const r = await fetch(url('/rest/v1/stoker_saves?select=data,play_sec,updated_at&user_id=eq.' + auth.uid), { headers: hdr(t) });
      if (!r.ok) return { err: true };
      const rows = await r.json(); return { row: rows[0] || null };
    } catch (e) { return { err: true }; }
  }
  let lastPush = 0, pushing = false;
  async function cloudPut(leaving) {
    if (!signedIn() || pushing) return false;
    const d = localSave(); if (!d) return false;
    const t = await token(); if (!t) return false;
    pushing = true;
    const s = summary(d), body = { user_id: auth.uid, player_id: d.meta && d.meta.board ? d.meta.board.id || null : null, data: d, play_sec: s.sec, region: s.reg, updated_at: new Date().toISOString() };
    try {
      const r = await fetch(url('/rest/v1/stoker_saves?on_conflict=user_id'), { method: 'POST', keepalive: !!leaving, headers: Object.assign(hdr(t), { Prefer: 'resolution=merge-duplicates,return=minimal' }), body: JSON.stringify(body) });
      if (r.ok) { lastPush = Date.now(); const m = S().meta; if (m) { m.acct = Object.assign(m.acct || {}, { synced: lastPush }); } }
      return r.ok;
    } catch (e) { return false; } finally { pushing = false; }
  }
  function loadFrom(data) {   // replace this device's progress with the account's and restart
    try { FL.ui.noSave = true; localStorage.setItem(SAVE_KEY, JSON.stringify(data)); } catch (e) { FL.ui.noSave = false; return toast('Could not load the save', 'bad'); }
    location.reload();
  }

  /* after signing in: decide whose progress wins */
  let conflict = null;
  async function afterSignIn() {
    const g = await cloudGet();
    if (g.err) { toast(cs() ? 'Přihlášeno, ale server teď neodpovídá — uložím později' : 'Signed in, but the server is not answering — will save later', 'bad'); return finish(); }
    const local = localSave(), ls = summary(local);
    if (!g.row) { await cloudPut(); return finish(true); }                 // new account: this device's progress becomes the account
    const cs2 = summary(g.row.data);
    if (ls.sec < 600 || cs2.sec >= ls.sec) { if (Math.abs(cs2.sec - ls.sec) < 30) return finish(); return loadFrom(g.row.data); }
    conflict = { local: ls, cloud: cs2, data: g.row.data };                // both have real progress: the player chooses
    FL.openModal('acct', conflictHTML);
  }
  function finish(fresh) {
    const m = S().meta; m.acct = Object.assign(m.acct || {}, { email: auth.email, since: (m.acct && m.acct.since) || Date.now() });
    if (!m.acct.rewarded) {
      m.acct.rewarded = 1; FL.gain(REWARD); if (window.FLWork) window.FLWork.giveStars(REWARD_STARS, 'account');
      FL.emit('sfx:unlock');
      toast((cs() ? '✅ Účet vytvořen! Odměna: ' : '✅ Account ready! Reward: ') + '💎 ' + REWARD.gems + ' · ⭐ ' + REWARD_STARS, 'good');
    } else toast(cs() ? '✅ Přihlášeno — postup se ukládá do cloudu' : '✅ Signed in — progress is saved to the cloud', 'good');
    if (window.FLStats) window.FLStats.track('signin', fresh ? 1 : 0);
    FL.save(); cloudPut(); FL.afterChange();
    if (FL.ui.modal === 'acct') FL.refreshModal();
  }

  /* ---------- screens ---------- */
  let step = 'email', email = '', busy = false, msg = '', mode = 'new', nick = '', refField = false, refCode = '';   /* mode: 'new' = save progress (new account), 'login' = I already have an account */
  const privacy = '<a href="privacy.html" target="_blank" rel="noopener" class="acct-link">Privacy</a>';
  function acctHTML() {
    let h = '<button class="x-btn close" data-action="modal-close">✕</button>';
    if (signedIn()) {
      const m = S().meta.acct || {};
      return h + '<div class="text-center"><h2>☁️ YOUR ACCOUNT</h2><p class="sub">Your progress is saved in the cloud. Sign in with the same e-mail on any phone or computer and continue where you left off.</p></div>' +
        '<div class="acct-box"><b class="no-tr">' + esc(auth.email || '') + '</b><small>' + (m.synced ? 'Saved · ' + new Date(m.synced).toTimeString().slice(0, 5) : 'Not saved yet') + '</small></div>' +
        (!S().meta.name || S().meta.name === 'Commander' ? '<div class="acct-nick-box"><b>' + (cs() ? '✏️ Ještě nemáš přezdívku' : '✏️ You have no nickname yet') + '</b><div class="adm-line"><input id="acct-nick2" class="name-input" maxlength="16" placeholder="' + (cs() ? 'např. Frajer' : 'e.g. IronFox') + '"><button class="btn sm green" data-action="acct-nick">' + (cs() ? 'ULOŽIT' : 'SAVE') + '</button></div></div>' : '') +
        '<button class="btn wide green" data-action="acct-sync">☁️ SAVE NOW</button>' +
        '<div class="flex gap-2" style="margin-top:8px"><button class="btn sm ghost flex-1" data-action="acct-out">SIGN OUT</button><button class="btn sm ghost flex-1" data-action="acct-del">DELETE ACCOUNT</button></div>' +
        '<p class="h-note text-center" style="margin-top:8px">' + privacy + '</p>';
    }
    h += '<div class="acct-modes"><button class="' + (mode === 'new' ? 'on' : '') + '" data-action="acct-mode" data-v="new">🆕 ' + (cs() ? 'Nový účet' : 'New account') + '</button><button class="' + (mode === 'login' ? 'on' : '') + '" data-action="acct-mode" data-v="login">🔑 ' + (cs() ? 'Mám účet' : 'I have an account') + '</button></div>';
    if (mode === 'login') h += '<div class="text-center"><h2>🔑 ' + (cs() ? 'PŘIHLÁŠENÍ' : 'SIGN IN') + '</h2><p class="sub">' + (cs() ? 'Zadej e-mail, se kterým už hraješ. Pošleme ti kód (žádné heslo) a hra načte tvůj vlak, kmen i nákupy.' : 'Enter the e-mail you already play with. We send you a code (no password) and the game loads your train, clan and purchases.') + '</p></div>';
    else h += '<div class="text-center"><h2>☁️ SAVE YOUR PROGRESS</h2><p class="sub">Create a free account with your e-mail — no password. Your train is then safe even if you change phones, and you can play on a computer too.</p>' +
      '<div class="acct-reward"><span>🎁</span><b>💎 ' + REWARD.gems + ' + ⭐ ' + REWARD_STARS + '</b><small>for creating an account</small></div></div>';
    if (step === 'email' && mode === 'new') {
      const nm = S().meta && S().meta.name && S().meta.name !== 'Commander' ? S().meta.name : nick;
      h += '<label class="acct-lbl">' + (cs() ? 'Tvoje přezdívka (uvidí ji ostatní hráči)' : 'Your nickname (other players will see it)') + '</label><input id="acct-nick" class="name-input" maxlength="16" autocomplete="nickname" placeholder="' + (cs() ? 'např. Frajer' : 'e.g. IronFox') + '" value="' + esc(nm) + '">' +
        '<label class="acct-lbl">' + (cs() ? 'Tvůj e-mail (pro přihlášení, nikdo ho neuvidí)' : 'Your e-mail (for signing in, nobody sees it)') + '</label>';
      refField = !(window.FLBoard && window.FLBoard.hasRef && window.FLBoard.hasRef());
    }
    if (step === 'email') {
      h += '<div class="acct-form"><input id="acct-email" class="name-input" type="email" inputmode="email" autocomplete="email" maxlength="80" placeholder="' + (cs() ? 'tvuj@email.cz' : 'your@email.com') + '" value="' + esc(email) + '">' + (mode === 'new' ? '<details class="acct-ref"' + (refCode ? ' open' : '') + '><summary>' + (cs() ? '🎁 Mám kód (od kamaráda nebo uvítací)' : '🎁 I have a code (friend\'s or welcome)') + '</summary><input id="acct-ref" class="name-input code-in" maxlength="24" autocomplete="off" autocapitalize="characters" placeholder="' + (cs() ? 'např. ABC123' : 'e.g. ABC123') + '" value="' + esc(refCode) + '"></details>' : '') + '<button class="btn wide green" data-action="acct-send"' + (busy ? ' disabled' : '') + '>' + (busy ? '…' : '📧 SEND ME A CODE') + '</button></div>';
    } else {
      h += '<div class="acct-form"><p class="h-note text-center">We sent a code to <b class="no-tr">' + esc(email) + '</b>. Check your inbox (and spam).</p>' +
        '<input id="acct-code" class="name-input acct-code" type="text" inputmode="numeric" autocomplete="one-time-code" maxlength="10" placeholder="123456"><button class="btn wide green" data-action="acct-verify"' + (busy ? ' disabled' : '') + '>' + (busy ? '…' : '✅ SIGN IN') + '</button>' +
        '<button class="btn sm ghost" style="margin-top:6px" data-action="acct-back">← OTHER E-MAIL</button></div>';
    }
    if (msg) h += '<p class="h-note text-center acct-msg">' + esc(msg) + '</p>';
    return h + '<p class="h-note text-center" style="margin-top:8px">We only use your e-mail to sign you in. ' + privacy + '</p>';
  }
  const line = (t, s) => '<div class="acct-opt"><b>' + t + '</b><small>region ' + s.reg + ' · level ' + s.lv + ' · ' + Math.floor(s.sec / 3600) + ' h ' + Math.floor(s.sec % 3600 / 60) + ' min</small></div>';
  function conflictHTML() {
    const c = conflict;
    return '<div class="text-center"><h2>☁️ WHICH TRAIN?</h2><p class="sub">This account already has a saved game. Choose which progress to keep.</p></div>' +
      line('☁️ Saved in the account', c.cloud) + '<button class="btn wide green" data-action="acct-take-cloud">USE THE ACCOUNT\'S PROGRESS</button>' +
      line('📱 On this device', c.local) + '<button class="btn wide ghost" data-action="acct-take-local">KEEP THIS DEVICE (overwrites the account)</button>';
  }

  /* ---------- actions ---------- */
  Object.assign(FL.ACTIONS, {
    'acct-open': () => { msg = ''; FL.openModal('acct', acctHTML); },
    'acct-nick': async () => { const i = $('#acct-nick2'), r = window.FLBoard ? await window.FLBoard.claimName(i && i.value) : 'offline'; if (r !== 'ok') return toast(cs() ? ({ taken: 'Tuhle přezdívku už někdo má, zkus jinou', rude: 'Takovou přezdívku nejde použít', short: 'Přezdívka potřebuje aspoň 2 znaky' })[r] || 'Přezdívku teď nejde ověřit' : window.FLBoard.nameMsg(r), 'bad'); toast('✔ ' + (cs() ? 'Přezdívka uložena' : 'Nickname saved'), 'good'); FL.refreshModal(); },
    'acct-new': () => { msg = ''; mode = 'new'; step = 'email'; FL.openModal('acct', acctHTML); },
    'acct-login': () => { msg = ''; mode = 'login'; step = 'email'; FL.openModal('acct', acctHTML); },
    'acct-mode': el => { const i = $('#acct-email'); if (i) email = i.value.trim(); mode = el.dataset.v === 'login' ? 'login' : 'new'; msg = ''; FL.refreshModal(); },
    'acct-send': async () => {
      const i = $('#acct-email'), v = (i && i.value || '').trim().toLowerCase();
      const rf0 = $('#acct-ref'); if (rf0) refCode = rf0.value.trim();      /* read every field before anything redraws the window */
      const nk0 = $('#acct-nick'); if (nk0) nick = nk0.value.trim();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v)) { msg = cs() ? 'Zkontroluj e-mail' : 'Please check the e-mail address'; return FL.refreshModal(); }
      if (mode === 'new' && nk0) {                                    /* new account: the nickname must be free */
        if (nick !== (S().meta.name || '')) {
          busy = true; FL.refreshModal();
          const nr = window.FLBoard && window.FLBoard.claimName ? await window.FLBoard.claimName(nick) : 'ok';
          busy = false;
          if (nr !== 'ok') { msg = cs() ? ({ taken: 'Tuhle přezdívku už někdo má, zkus jinou', rude: 'Takovou přezdívku nejde použít', short: 'Přezdívka potřebuje aspoň 2 znaky' })[nr] || 'Přezdívku teď nejde ověřit, zkus to za chvíli' : window.FLBoard.nameMsg(nr); email = v; return FL.refreshModal(); }
        }
      }
      if (mode === 'new' && refCode && window.FLBoard && window.FLBoard.useCode) {   /* a friend's or a welcome code: checked right away, before the e-mail goes out */
        busy = true; FL.refreshModal();
        const fr = await window.FLBoard.useCode(refCode);
        busy = false;
        if (fr !== 'ok') { msg = cs() ? ({ own: 'To je tvůj vlastní kód', used: 'Tenhle kód už jsi použil(a)', full: 'Uvítací kód už se rozebral — políčko vymaž a pokračuj', offline: 'Kód teď nejde ověřit, zkus to za chvíli' })[fr] || 'Tenhle kód neplatí — oprav ho, nebo políčko vymaž' : window.FLBoard.codeMsg(fr) + ' — fix it or clear the box'; email = v; return FL.refreshModal(); }
        refCode = '';
      }
      email = v; busy = true; msg = ''; FL.refreshModal();
      const r = await post('/auth/v1/otp', { email: v, create_user: true });
      busy = false;
      if (r.ok) { step = 'code'; msg = ''; } else msg = (r.j && (r.j.msg || r.j.error_description || r.j.message)) || 'Error';
      if (/rate|seconds/i.test(msg)) msg = cs() ? 'Moc pokusů — zkus to za chvíli' : 'Too many tries — please wait a moment';
      FL.refreshModal(); setTimeout(() => { const c = $('#acct-code'); if (c) c.focus(); }, 50);
    },
    'acct-verify': async () => {
      const i = $('#acct-code'), v = (i && i.value || '').replace(/\D/g, '');
      if (v.length < 6) { msg = cs() ? 'Opiš celý kód z e-mailu' : 'Type the whole code from the e-mail'; return FL.refreshModal(); }
      busy = true; msg = ''; FL.refreshModal();
      const r = await post('/auth/v1/verify', { type: 'email', email, token: v });
      busy = false;
      if (r.ok && setSession(r.j)) { step = 'email'; FL.refreshModal(); afterSignIn(); }
      else { msg = cs() ? 'Kód nesedí nebo už vypršel' : 'The code is wrong or has expired'; FL.refreshModal(); }
    },
    'acct-back': () => { step = 'email'; msg = ''; FL.refreshModal(); },
    'acct-sync': async () => { const ok = await cloudPut(); toast(ok ? (cs() ? '☁️ Uloženo' : '☁️ Saved') : (cs() ? 'Uložení se nepovedlo' : 'Could not save'), ok ? 'good' : 'bad'); FL.refreshModal(); },
    'acct-out': async () => {
      await cloudPut();
      const t = await token(); if (t) post('/auth/v1/logout', {}, t);
      auth = null; keep(); toast(cs() ? 'Odhlášeno. Postup zůstává i v tomto zařízení.' : 'Signed out. Your progress also stays on this device.'); FL.refreshModal();
    },
    'acct-del': () => FL.openModal('acct-del', () => '<div class="text-center"><h2>🗑 DELETE ACCOUNT?</h2><p class="sub">Your account and the game saved in the cloud will be deleted for good. The game on this device stays.</p>' +
      '<button class="btn wide red" data-action="acct-del-yes">DELETE FOR GOOD</button><button class="btn wide" style="margin-top:8px" data-action="acct-open">CANCEL</button></div>'),
    'acct-del-yes': async () => {
      const t = await token();
      const r = t ? await post('/rest/v1/rpc/stoker_delete_me', {}, t) : { ok: false };
      if (r.ok) { auth = null; keep(); const m = S().meta; if (m.acct) { delete m.acct.email; delete m.acct.synced; } FL.save(); toast(cs() ? 'Účet smazán' : 'Account deleted'); FL.openModal('acct', acctHTML); }
      else toast(cs() ? 'Smazání se nepovedlo, zkus to znovu' : 'Could not delete, please try again', 'bad');
    },
    'acct-take-cloud': () => { if (conflict) loadFrom(conflict.data); },
    'acct-take-local': async () => { conflict = null; FL.closeModal(); await cloudPut(); finish(); },
  });
  document.addEventListener('keydown', e => {
    if (e.key !== 'Enter') return;
    if (e.target.id === 'acct-email') FL.ACTIONS['acct-send'](); else if (e.target.id === 'acct-code') FL.ACTIONS['acct-verify']();
  });

  /* ---------- keep it in sync ---------- */
  /* resolves once this device and the cloud agree (no reload coming), so purchases are only collected into the save that stays */
  let readyDone; const ready = new Promise(r => { readyDone = r; });
  FL.hooks.boot.push(() => {
    if (/[?&]login\b/.test(location.search) && !signedIn()) { const q = new URLSearchParams(location.search); q.delete('login'); history.replaceState(null, '', location.pathname + (q.toString() ? '?' + q : '') + location.hash); setTimeout(() => FL.ACTIONS['acct-login'](), 1200); }
    const m = S().meta; if (!m) return readyDone();
    m.acct = Object.assign({}, m.acct || {});
    if (!signedIn()) return readyDone();
    /* another device may have played further: take the newer progress */
    setTimeout(async () => {
      const g = await cloudGet(); if (g.err || !g.row) return readyDone();
      const c = summary(g.row.data), l = summary(localSave());
      if (c.sec > l.sec + 60) { toast(cs() ? '☁️ Načítám novější postup z účtu…' : '☁️ Loading newer progress from your account…', 'good'); setTimeout(() => loadFrom(g.row.data), 900); return; }
      readyDone();
    }, 1500);
  });
  let acc = 0;
  FL.hooks.tick.push(dt => {
    acc += dt; if (acc < 10) return; acc = 0;
    const m = S().meta; if (!m) return;
    if (signedIn() && Date.now() - lastPush > 90000) cloudPut();
    /* suggest an account after 5 minutes of play, and once more after an hour, when nothing else is open */
    const ask = m.acct.asked || 0, due = ask === 0 ? 300 : ask === 1 ? 3600 : Infinity;
    if (!signedIn() && (m.playSec || 0) > due && !FL.ui.modal && !(FL.ui.battle && !FL.ui.battle.over) && m.tut && m.tut.done) { m.acct.asked = ask + 1; FL.save(); FL.openModal('acct', acctHTML); }
  });
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden' && signedIn()) cloudPut(true); });

  /* a glowing chip at the front of the main-screen row until the player has an account */
  window.FLBarChips = [() => {
    const m = S().meta;
    if (signedIn() || !m || (m.playSec || 0) < 45) return '';
    return '<button class="live-chip acct-chip" data-action="acct-open">☁️ Save · 💎 300</button>';
  }].concat(window.FLBarChips || []);

  window.FLAccount = { signedIn, token, ready, email: () => (auth ? auth.email : ''), sync: cloudPut, open: () => FL.ACTIONS['acct-open']() };
})();
