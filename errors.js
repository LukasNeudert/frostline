'use strict';
/* EMBERAIL — error monitoring and "Report a problem".
   Script errors from players' games are sent to the server (stoker_log) with the phone, browser, game version and
   where the player is in the game, so problems show up in the admin panel before anyone writes in.
   Max 5 error reports per visit, the same error only once; nothing is sent from the developer's own machine.
   "Report a problem" (More → Report a problem) sends the player's own words plus the same device details. */
(function () {
  const ON = location.protocol === 'https:';
  const cs = () => !(window.L10n && window.L10n.lang === 'en');
  const T = (c, e) => (cs() ? c : e);
  const ver = () => { const s = [...document.scripts].find(x => /\/game\.js\?v=/.test(x.src)); return s ? s.src.split('v=')[1] : '?'; };
  const player = () => { try { return window.FLBoard && window.FLBoard.id ? window.FLBoard.id() : ''; } catch (e) { return ''; } };
  function info() {
    const FL = window.FL, S = FL && FL.S, m = S && S.meta;
    try {
      return {
        screen: innerWidth + 'x' + innerHeight + '@' + (window.devicePixelRatio || 1), app: !!(window.matchMedia && matchMedia('(display-mode: standalone)').matches) || navigator.standalone === true,
        lang: window.L10n ? window.L10n.lang : navigator.language, stage: S ? S.stage : null, region: window.FLRegion ? window.FLRegion.at() + 1 : null,
        level: window.FLRank ? window.FLRank.level() : null, play_min: m ? Math.round((m.playSec || 0) / 60) : null, modal: FL && FL.ui ? FL.ui.modal : null,
        account: !!(window.FLAccount && window.FLAccount.signedIn()), clan: !!(window.FLKmen && window.FLKmen.inClan()), online: navigator.onLine,
      };
    } catch (e) { return {}; }
  }
  async function token() { try { return window.FLAccount && window.FLAccount.signedIn() ? await window.FLAccount.token() : null; } catch (e) { return null; } }
  async function send(kind, msg, stack, email) {
    const B = window.FLBoard; if (!B || !B.url) return false;
    const tok = await token();
    try {
      const r = await fetch(B.url + '/rest/v1/rpc/stoker_log', {
        method: 'POST', keepalive: kind === 'error', headers: { apikey: B.key, Authorization: 'Bearer ' + (tok || B.key), 'Content-Type': 'application/json' },
        body: JSON.stringify({ p_kind: kind, p_player: player(), p_msg: String(msg).slice(0, kind === 'report' ? 2000 : 500), p_stack: String(stack || '').slice(0, 3000), p_url: location.pathname + location.search, p_ua: navigator.userAgent.slice(0, 300), p_ver: ver(), p_info: info(), p_email: email || null }),
      });
      return r.ok && (await r.json().catch(() => false)) === true;
    } catch (e) { return false; }
  }

  /* ---------- automatic error reports ---------- */
  let sent = 0; const seen = new Set();
  function report(msg, stack) {
    if (!ON || sent >= 5) return;
    msg = String(msg || 'unknown error');
    if (/^Script error\.?(\s|@|$)/i.test(msg) || /ResizeObserver loop|chrome-extension:|safari-extension:|moz-extension:/i.test(msg + ' ' + (stack || ''))) return;   // browser noise: "Script error." = a script from another site (analytics, the Instagram browser) that hides its details; extensions
    if (seen.has(msg)) return; seen.add(msg); sent++;
    setTimeout(() => send('error', msg, stack), 50);
  }
  window.addEventListener('error', e => { if (e && e.message) report(e.message + (e.filename ? ' @ ' + e.filename.split('/').pop() + ':' + e.lineno + ':' + e.colno : ''), e.error && e.error.stack); });
  window.addEventListener('unhandledrejection', e => { const r = e && e.reason; if (!r) return; if (r && /Failed to fetch|NetworkError|Load failed|AbortError/i.test(String(r.message || r))) return; report('Unhandled promise: ' + (r.message || String(r)), r.stack); });

  /* ---------- "Report a problem" ---------- */
  function boot() {
    const FL = window.FL; if (!FL || !FL.ACTIONS) return setTimeout(boot, 500);
    const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    let busy = false;
    const html = () => {
      const mail = window.FLAccount && window.FLAccount.signedIn() ? window.FLAccount.email() : '';
      return '<button class="x-btn close" data-action="modal-close">✕</button><h2>🐞 ' + T('NAHLÁSIT PROBLÉM', 'REPORT A PROBLEM') + '</h2>' +
        '<p class="sub">' + T('Co se stalo? Čím víc toho napíšeš (co jsi dělal, co se ukázalo), tím rychleji to opravíme. Informace o zařízení a o tom, kde ve hře jsi, přidáme automaticky.', 'What happened? The more you tell us (what you did, what you saw), the faster we can fix it. Device details and where you are in the game are added automatically.') + '</p>' +
        '<textarea id="rp-msg" class="name-input rp-msg" maxlength="2000" placeholder="' + T('Např. Po nákupu se mi nepřipsaly diamanty…', 'e.g. My gems did not arrive after buying…') + '"></textarea>' +
        '<label class="rp-lbl">' + T('E-mail pro odpověď (nepovinné)', 'E-mail for a reply (optional)') + '</label><input id="rp-mail" class="name-input" type="email" maxlength="120" value="' + esc(mail) + '" placeholder="' + T('tvuj@email.cz', 'you@email.com') + '">' +
        '<button class="btn wide green" style="margin-top:12px" data-action="rp-send"' + (busy ? ' disabled' : '') + '>' + (busy ? '…' : '📨 ' + T('ODESLAT', 'SEND')) + '</button>' +
        '<p class="h-note" style="margin-top:8px;text-align:center">' + T('Nebo napiš na ', 'Or write to ') + '<a class="acct-link" href="mailto:kontakt@craftistmedia.cz">kontakt@craftistmedia.cz</a></p>';
    };
    Object.assign(FL.ACTIONS, {
      'rp-open': () => FL.openModal('report', html),
      'rp-send': async () => {
        const m = document.getElementById('rp-msg'), e = document.getElementById('rp-mail'), txt = m ? m.value.trim() : '';
        if (txt.length < 5) return FL.toast(T('Napiš prosím pár slov, co se stalo', 'Please write a few words about what happened'), 'bad');
        if (busy) return; busy = true;
        const ok = await send('report', txt, '', e ? e.value.trim() : '');
        busy = false;
        if (ok) { FL.closeModal(); FL.toast('🙏 ' + T('Díky! Zpráva dorazila, podíváme se na to.', 'Thanks! We got your message and will look into it.'), 'good'); }
        else FL.toast(T('Nepodařilo se odeslat. Zkus to za chvíli, nebo napiš na kontakt@craftistmedia.cz', 'Could not send. Try again soon or write to kontakt@craftistmedia.cz'), 'bad');
      },
    });
  }
  boot();
  window.EMBErr = { report, send };
})();
