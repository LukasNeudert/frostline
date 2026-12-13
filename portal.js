'use strict';
/* EMBERAIL — the CrazyGames build (only active when the page sets window.EMB_PORTAL = 'crazygames').
   - CrazyGames SDK v3: loading / gameplay events, the platform's mute setting
   - ads only through the SDK: short video for a reward (inside shop windows, with a cooldown, never on the play screen)
     and an occasional ad after a finished battle; the game is muted and input blocked while an ad runs
   - features CrazyGames does not allow on their site are left out of the build or hidden here:
     own payments, own accounts and e-mail login, links to other sites, gift codes, invites, push, install, analytics */
(function () {
  if (window.EMB_PORTAL !== 'crazygames') return;
  const FL = window.FL; if (!FL) return;
  const cs = () => window.L10n && window.L10n.lang === 'cs';
  const T = (c, e) => (cs() ? c : e);

  /* ---------- buttons for features this build does not have ---------- */
  const OFF = new Set(['code-redeem', 'code-open', 'invite-open', 'board-open', 'app-install', 'push-toggle', 'rp-open', 'acct-open', 'acct-new', 'acct-login', 'km-open', 'pay-pick', 'pay-open', 'admin-open']);
  const gone = a => OFF.has(a) || !FL.ACTIONS[a];
  function prune(root) {
    if (!root || !root.querySelectorAll) return;
    root.querySelectorAll('[data-action]').forEach(el => {
      if (!gone(el.dataset.action)) return;
      const line = el.closest('.adm-line');                 // e.g. the gift-code field in the profile goes with its button
      if (line) { const h = line.previousElementSibling; if (h && h.classList.contains('h-sec')) h.remove(); line.remove(); } else el.remove();
    });
  }
  window.FLPrune = prune;
  prune(document.body);
  new MutationObserver(ms => ms.forEach(m => m.addedNodes.forEach(n => {
    if (n.nodeType !== 1) return;
    if (n.dataset && n.dataset.action && gone(n.dataset.action)) n.remove(); else prune(n);
  }))).observe(document.body, { childList: true, subtree: true });

  /* ---------- SDK ---------- */
  let sdk = null, ready = false, playing = false, adBusy = false, lastMid = Date.now();
  const live = () => ready && sdk && (sdk.environment === 'crazygames' || sdk.environment === 'local');
  const hush = (why, yes) => { if (window.Sfx && window.Sfx.hush) window.Sfx.hush(why, yes); };
  function applySettings() { try { hush('platform', !!(sdk.game.settings && sdk.game.settings.muteAudio)); } catch (e) { /* ignore */ } }
  (async () => {
    sdk = window.CrazyGames && window.CrazyGames.SDK; if (!sdk) return;
    try { await sdk.init(); } catch (e) { return; }
    ready = sdk.environment === 'crazygames' || sdk.environment === 'local'; if (!ready) return;
    try { sdk.game.loadingStart(); } catch (e) { /* ignore */ }
    const done = () => { try { sdk.game.loadingStop(); } catch (e) { /* ignore */ } };
    if (document.readyState === 'complete') done(); else window.addEventListener('load', done);
    applySettings();
    try { sdk.game.addSettingsChangeListener(applySettings); } catch (e) { /* ignore */ }
  })();
  /* "gameplay" = the train screen with nothing open over it; menus, shops and ads pause it */
  setInterval(() => {
    if (!live()) return;
    const want = !FL.ui.modal && !adBusy;
    if (want === playing) return;
    playing = want;
    try { if (want) sdk.game.gameplayStart(); else sdk.game.gameplayStop(); } catch (e) { /* ignore */ }
  }, 1000);

  /* ---------- ads ---------- */
  function blocker() {
    const d = document.createElement('div');
    d.style.cssText = 'position:fixed;inset:0;z-index:2147483646;background:rgba(0,0,0,.35)';
    document.body.appendChild(d); return d;
  }
  function ad(type) {
    return new Promise(res => {
      if (!live() || adBusy) return res('busy');
      adBusy = true; let cover = blocker();
      const end = r => { adBusy = false; hush('ad', false); if (cover) { cover.remove(); cover = null; } res(r); };
      try {
        sdk.ad.requestAd(type, {
          adStarted: () => hush('ad', true),
          adFinished: () => end(true),
          adError: e => end((e && e.code) || 'other'),
        });
      } catch (e) { end('other'); }
    });
  }
  /* an ad now and then after a battle, never in the first 3 minutes of a visit (the SDK also keeps its own cooldown) */
  FL.hooks.emit.push(type => {
    if (type !== 'battleEnd' || !live() || Date.now() - lastMid < 180000) return;
    lastMid = Date.now();
    setTimeout(() => ad('midgame'), 1200);
  });

  /* ---------- short video for a reward ---------- */
  const CD = 4 * 60 * 1000;
  const RW = {
    gems: { icon: '💎', name: () => T('Hrst diamantů', 'Handful of gems'), what: () => '+40 💎', give: () => FL.gain({ gems: 40 }) },
    turbo: { icon: '🔥', name: () => T('Turbo kotel', 'Turbo Boiler'), what: () => T('15 minut rychlejší výroba', '15 minutes of faster production'),
      give: () => { const b = FL.S.meta && FL.S.meta.boom; if (b && b.t) b.t.turbo = Math.max(Date.now(), b.t.turbo || 0) + 15 * 60000; else FL.gain({ gems: 25 }); } },
  };
  const st = () => { const m = FL.S.meta; m.cg = m.cg || {}; return m.cg; };
  window.FLRewardHTML = () => {
    if (!live()) return '';
    return Object.keys(RW).map(k => {
      const r = RW[k], left = (st()[k] || 0) + CD - Date.now();
      return '<div class="offer"><span class="o-ico">' + r.icon + '</span><div class="o-txt"><b>📺 ' + r.name() + '</b><small>' + r.what() + ' · ' + T('za krátké video', 'for a short video') + '</small></div>' +
        '<button class="btn sm ' + (left > 0 ? 'off' : 'green') + '" data-action="cg-reward" data-r="' + k + '">' + (left > 0 ? FL.fmtTime(left) : '▶ ' + T('VIDEO', 'WATCH')) + '</button></div>';
    }).join('');
  };
  FL.ACTIONS['cg-reward'] = async el => {
    const k = el.dataset.r, r = RW[k]; if (!r) return;
    if ((st()[k] || 0) + CD > Date.now()) return FL.toast(T('Další video bude brzy k dispozici', 'The next video will be ready soon'));
    const res = await ad('rewarded');
    if (res === true) { st()[k] = Date.now(); r.give(); FL.toast('🎁 ' + r.name() + ': ' + r.what(), 'good'); FL.emit('sfx:claim'); FL.afterChange(); }
    else if (res === 'adblock') FL.toast(T('Reklamy jsou zablokované, tenhle bonus je za krátké video', 'Ads are blocked, this bonus comes with a short video'), 'bad');
    else if (res !== 'busy') FL.toast(T('Video teď není k dispozici, zkus to za chvíli', 'No video available right now, try again in a moment'), 'bad');
    FL.refreshModal();
  };
  setInterval(() => { if (live() && (FL.ui.modal === 'shop' || FL.ui.modal === 'vip')) FL.refreshModal(); }, 1000);
})();
