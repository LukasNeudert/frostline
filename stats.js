'use strict';
/* EMBERAIL — anonymous play statistics (how many people play, how long, where they stop).
   Sends the random player id from the save, a few event names with one number, and the current progress.
   No names, no e-mails. Nothing is sent from the developer's own machine or with the admin switch on.
   The admin panel (#velin) shows the totals. */
(function () {
  const FL = window.FL; if (!FL) return;
  const S = () => FL.S;
  const admin = () => { try { return localStorage.getItem('frostline.admin') === '1'; } catch (e) { return false; } };
  /* robots (search engines, link previews, automated browsers) are not players */
  const bot = () => !!navigator.webdriver || /bot|crawl|spider|slurp|headless|lighthouse|preview|facebookexternalhit|embedly|pingdom|gtmetrix/i.test(navigator.userAgent);
  const live = () => location.protocol === 'https:' && !admin() && !bot();
  const id = () => (window.FLBoard && window.FLBoard.id ? window.FLBoard.id() : '');
  const q = [];
  /* the same events also go to Google Analytics (analytics.js), with GA's standard names where one exists */
  const GA = { tut: 'tutorial_step', tut_done: 'tutorial_complete', level: 'level_up', region: 'unlock_region', legend: 'unlock_legend', boss: 'boss_win', golden: 'golden_train',
    app_install: 'app_install', push_on: 'notifications_on', push_off: 'notifications_off', nickname: 'set_nickname', invited: 'join_invite', signin: 'login' };
  const ga = (e, v) => {
    if (!window.EMBGA || e === 'open' || e === 'leave') return;
    if (e.startsWith('scr:')) return window.EMBGA.event('select_content', { content_type: 'screen', content_id: e.slice(4) });
    const p = {}; if (v != null) p[e === 'level' ? 'level' : e === 'region' ? 'region' : e === 'boss' ? 'stage' : e === 'tut' ? 'step' : 'value'] = +v;
    window.EMBGA.event(e === 'signin' && v ? 'sign_up' : GA[e] || e, p);
  };
  const track = (e, v) => { if (q.length < 60) q.push({ e, v: v == null ? null : +v }); if (!admin()) ga(e, v); };
  function state() {
    const m = S().meta, t = m.tut || {};
    return { sec: Math.round(m.playSec || 0), reg: (m.region ? m.region.best : 0) + 1, lv: window.FLRank ? window.FLRank.level() : 1, st: S().stage,
      tut: t.done ? 99 : (t.step || 0), app: !!(window.FLApp && window.FLApp.standalone()), lang: window.L10n ? window.L10n.lang : 'en', ref: (m.board && m.board.ref) || null, acct: !!(window.FLAccount && window.FLAccount.signedIn()) };
  }
  let lastFlush = 0;
  function flush(leaving) {
    if (!live() || !S().meta || !id() || !(window.FLBoard && window.FLBoard.call)) return;
    lastFlush = Date.now();
    const ev = q.splice(0, 20);
    window.FLBoard.call('stoker_track', { p_id: id(), p_events: ev, p_state: state() }, leaving);
  }

  /* ---------- what we count ---------- */
  let seen = {};
  FL.hooks.boot.push(() => {
    const m = S().meta; if (!m) return;
    track('open', Math.round((m.playSec || 0) / 60));
    seen = { tut: state().tut, lv: window.FLRank ? window.FLRank.level() : 1, app: !!m.appInstalled, push: !!(m.push && m.push.on), name: !!(m.name && m.name !== 'Commander'), ref: !!(m.board && m.board.ref) };
    /* screens people open: shows what interests them (shop, star workshop, leaderboards…) */
    ['vip-open', 'work-open', 'ev-open', 'board-open', 'invite-open', 'level-open', 'badges-open', 'reg-open', 'drills-open', 'tech-open', 'end-open'].forEach(a => {
      const f = FL.ACTIONS[a]; if (!f || f.__tracked) return;
      const g = function () { track('scr:' + a.replace('-open', '')); return f.apply(this, arguments); }; g.__tracked = 1; FL.ACTIONS[a] = g;
    });
  });
  FL.hooks.emit.push(type => {
    if (type === 'region') track('region', window.FLRegion ? window.FLRegion.at() + 1 : 0);
    else if (type === 'legend') track('legend');
    else if (type === 'bossWin') track('boss', S().stage);
    else if (type === 'golden') track('golden');
  });
  let acc = 0;
  FL.hooks.tick.push(dt => {
    acc += dt; if (acc < 5) return; acc = 0;
    const m = S().meta; if (!m) return;
    const st = state();
    if (st.tut !== seen.tut) { track(st.tut === 99 ? 'tut_done' : 'tut', st.tut); seen.tut = st.tut; }
    if (st.lv !== seen.lv) { track('level', st.lv); seen.lv = st.lv; }
    if (!!m.appInstalled !== seen.app) { seen.app = !!m.appInstalled; if (seen.app) track('app_install'); }
    const p = !!(m.push && m.push.on); if (p !== seen.push) { seen.push = p; track(p ? 'push_on' : 'push_off'); }
    const nm = !!(m.name && m.name !== 'Commander'); if (nm && !seen.name) { seen.name = true; track('nickname'); }
    const rf = !!(m.board && m.board.ref); if (rf && !seen.ref) { seen.ref = true; track('invited'); }
    if (Date.now() - lastFlush > (q.length ? 60000 : 300000)) flush(false);   // events within a minute, a heartbeat every 5 minutes
  });
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') { track('leave', Math.round((S().meta && S().meta.playSec || 0) / 60)); flush(true); } });
  window.FLStats = { track, flush, state };
})();

/* ---------- admin: the real numbers ---------- */
(function () {
  const FL = window.FL, X = window.FLMeta; if (!FL || !X) return;
  const { fmt, toast, $ } = FL;
  const KEY = 'frostline.statsKey';
  const getKey = () => { try { return localStorage.getItem(KEY) || ''; } catch (e) { return ''; } };
  let data = null, loading = false, at = 0;
  async function load() {
    if (loading || !getKey() || !(window.FLBoard && window.FLBoard.call)) return;
    loading = true; data = await window.FLBoard.call('stoker_stats', { p_key: getKey() }); loading = false; at = Date.now();
    if (data === null) toast('📊 The stats key is wrong', 'bad');
    if (FL.ui.modal === 'hub') X.refreshHub();
  }
  const card = (t, v, s) => '<div class="ov-card"><h4>' + t + '</h4><div class="ov-big">' + v + '</div><div class="ov-sub">' + (s || '') + '</div></div>';
  const bars = (obj, label) => { const ks = Object.keys(obj), mx = Math.max(1, ...ks.map(k => obj[k])); return '<div class="st-bars">' + ks.map(k => '<div class="st-bar"><span>' + label(k) + '</span><i style="width:' + Math.round(100 * obj[k] / mx) + '%"></i><b>' + fmt(obj[k]) + '</b></div>').join('') + '</div>'; };
  function html() {
    let h = '<div class="h-sec">📊 REAL PLAYERS — LIVE STATISTICS</div>';
    if (!getKey()) return h + '<div class="adm-line"><input id="stats-key" class="name-input" maxlength="40" placeholder="Stats key" autocomplete="off"><button class="btn sm green" data-action="stats-key">SAVE</button></div>';
    if (!data) { if (!loading) setTimeout(load, 0); return h + '<div class="h-note">Loading…</div>'; }
    const d = data, pct = v => (v == null ? '—' : v + ' %');
    h += '<div class="h-note">Counted are devices that played at least 1 minute. One person on a phone and a computer counts twice; accounts show real people who signed in.</div>';
    h += '<div class="ov-cards">' + card('PLAYERS', fmt(d.players), 'new today ' + fmt(d.new_today) + ' · visits ' + fmt(d.visits || 0)) + card('ACCOUNTS', fmt(d.accounts || 0), 'signed-in people') + card('ONLINE NOW', fmt(d.online_now), 'last 5 minutes') +
      card('ACTIVE TODAY', fmt(d.active_today), '7 days: ' + fmt(d.active_7d)) + card('COME BACK', pct(d.d1), 'next day · after a week ' + pct(d.d7)) +
      card('PLAY TIME', (d.avg_min || 0) + ' min', 'average · median ' + (d.median_min || 0) + ' min') + card('ON HOME SCREEN', fmt(d.app), 'tutorial finished ' + fmt(d.tut_done)) + '</div>';
    h += '<div class="h-sec">HOW LONG PEOPLE PLAY (players who reached…)</div>' + bars(d.funnel_min || {}, k => (+k >= 60 ? (k / 60) + ' h' : k + ' min'));
    h += '<div class="h-sec">FARTHEST REGION</div>' + bars(d.regions || {}, k => 'R' + k);
    h += '<div class="h-sec">WHERE THE TUTORIAL STOPS (99 = finished)</div>' + bars(d.tut_steps || {}, k => (k === '99' ? '✔' : 'step ' + k));
    h += '<div class="h-sec">LAST 14 DAYS · new / active</div><div class="st-bars">' + (d.days || []).map(x => '<div class="st-bar"><span>' + String(x.d).slice(5) + '</span><i style="width:' + Math.min(100, x.active * 4) + '%"></i><b>' + x.new + ' / ' + x.active + '</b></div>').join('') + '</div>';
    const ev = d.events_7d || {}, top = Object.keys(ev).sort((a, b) => ev[b] - ev[a]).slice(0, 16), evo = {}; top.forEach(k => { evo[k] = ev[k]; });
    h += '<div class="h-sec">WHAT PEOPLE DO (7 days)</div>' + bars(evo, k => k);
    return h + '<div class="flex gap-2" style="margin-top:6px"><button class="btn sm" data-action="stats-reload">🔄 REFRESH</button><span class="h-note">updated ' + new Date(at).toTimeString().slice(0, 5) + '</span></div>';
  }
  window.FLAdminExtra = [html].concat(window.FLAdminExtra || []);
  Object.assign(FL.ACTIONS, {
    'stats-key': () => { const i = $('#stats-key'), v = (i && i.value || '').trim(); if (!v) return; try { localStorage.setItem(KEY, v); } catch (e) { /* ignore */ } data = null; load(); X.refreshHub(); },
    'stats-reload': () => { data = null; X.refreshHub(); load(); },
  });
})();
