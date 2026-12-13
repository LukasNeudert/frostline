'use strict';
/* EMBERAIL — admin: money and problems. Uses the same stats key as the statistics (localStorage 'frostline.statsKey').
   - revenue from the shop (live payments only, refunds left out): today, 7 and 30 days, all time, payers, average per payer,
     what sells, the last 14 days and the latest purchases
   - problems: player reports ("Report a problem") and script errors from players' games, grouped */
(function () {
  const FL = window.FL, X = window.FLMeta; if (!FL || !X) return;
  const key = () => { try { return localStorage.getItem('frostline.statsKey') || ''; } catch (e) { return ''; } };
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const kc = n => String(Math.round(+n || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, ' ') + ' Kč';
  const PACK = { starter: 'Startovní balíček', g300: 'Kapsa diamantů', g650: 'Hrst diamantů', g1800: 'Truhla diamantů', g4000: 'Trezor diamantů', g9000: 'Hora diamantů', g20000: 'Vagon diamantů', month: 'Měsíční zásoby', explorer: 'Průzkumník', legend: 'Legendární balíček', speedS: 'Zrychlení 2 h', speedL: 'Zrychlení 8 h', pass: 'Zlatý pass+' };
  const call = async (fn, body) => { const B = window.FLBoard; if (!B || !B.call) return null; return B.call(fn, body); };
  let money = null, probs = null, people = null, at = 0, loading = false, showProbs = false;
  let giftTo = null, giftN = 500, giftMsg = '', giftBusy = false;   /* sending a gift to one player */
  document.addEventListener('input', e => { if (e.target.id === 'adm-gift-msg') giftMsg = e.target.value; if (e.target.id === 'adm-gift-n') giftN = Math.max(0, Math.round(+e.target.value || 0)); });
  async function load() {
    if (loading || !key()) return; loading = true;
    [money, probs, people] = await Promise.all([call('stoker_revenue', { p_key: key() }), call('stoker_admin_errors', { p_key: key(), p_seen: showProbs }), call('stoker_admin_players', { p_key: key() })]);
    loading = false; at = Date.now(); if (FL.ui.modal === 'hub') X.refreshHub();
  }
  const card = (t, v, s) => '<div class="ov-card"><h4>' + t + '</h4><div class="ov-big">' + v + '</div><div class="ov-sub">' + (s || '') + '</div></div>';
  function moneyHTML() {
    let h = '<div class="h-sec">💰 TRŽBY Z OBCHODU (ostré platby, bez vrácených)</div>';
    if (!key()) return '';
    if (!money) { if (!loading && Date.now() - at > 3000) setTimeout(load, 0); return h + '<div class="h-note">Načítám…</div>'; }
    const m = money;
    h += '<div class="ov-cards">' + card('DNES', kc(m.today), m.today_n + ' nákupů') + card('7 DNÍ', kc(m.d7), '30 dní: ' + kc(m.d30)) + card('CELKEM', kc(m.total), m.count + ' nákupů · ' + m.refunds + ' vráceno') +
      card('PLATÍCÍ HRÁČI', m.payers, m.players ? (Math.round(1000 * m.payers / m.players) / 10) + ' % ze ' + m.players + ' hráčů' : '') + card('NA PLATÍCÍHO', kc(m.arppu), 'průměrně utratí') + '</div>';
    const bp = m.by_pack || [], mx = Math.max(1, ...bp.map(x => +x.sum));
    h += '<div class="h-sec">CO SE PRODÁVÁ</div>' + (bp.length ? '<div class="st-bars">' + bp.map(x => '<div class="st-bar"><span>' + esc(PACK[x.pack] || x.pack) + '</span><i style="width:' + Math.round(100 * x.sum / mx) + '%"></i><b>' + x.n + '× · ' + kc(x.sum) + '</b></div>').join('') + '</div>' : '<div class="h-note">Zatím žádný ostrý nákup.</div>');
    const ds = m.days || [], dm = Math.max(1, ...ds.map(x => +x.sum));
    if (ds.length) h += '<div class="h-sec">POSLEDNÍCH 14 DNÍ</div><div class="st-bars">' + ds.map(x => '<div class="st-bar"><span>' + String(x.d).slice(5) + '</span><i style="width:' + Math.round(100 * x.sum / dm) + '%"></i><b>' + kc(x.sum) + '</b></div>').join('') + '</div>';
    const rc = m.recent || [];
    if (rc.length) h += '<div class="h-sec">POSLEDNÍ NÁKUPY</div><div class="adm-list">' + rc.map(x => '<div class="adm-row' + (x.refunded ? ' off' : '') + '"><b>' + esc(PACK[x.pack] || x.pack) + (x.bonus ? ' · ×2' : '') + '</b><span>' + kc(x.kc) + (x.refunded ? ' · ↩️ vráceno' : '') + '</span><small>' + new Date(x.at).toLocaleString('cs-CZ', { day: 'numeric', month: 'numeric', hour: '2-digit', minute: '2-digit' }) + '</small></div>').join('') + '</div>';
    return h + '<div class="h-note">Podrobnosti a výplaty najdeš ve Stripe (Platby).</div>';
  }
  function probsHTML() {
    if (!key()) return '';
    let h = '<div class="h-sec">🐞 PROBLÉMY HRÁČŮ</div>';
    if (!probs) return h + '<div class="h-note">Načítám…</div>';
    const p = probs;
    h += '<div class="ov-cards">' + card('NOVÁ HLÁŠENÍ', p.new_reports, 'od hráčů') + card('CHYBY ZA 24 H', p.errors_24h, 've hrách hráčů') + '</div>';
    h += '<button class="btn sm wide" data-action="adm-probs">' + (showProbs ? '▲ SKRÝT' : '▼ ZOBRAZIT HLÁŠENÍ A CHYBY') + '</button>';
    if (!showProbs) return h;
    h += '<div class="h-sec">HLÁŠENÍ HRÁČŮ</div>' + ((p.reports || []).length ? p.reports.map(r => '<div class="adm-rep' + (r.seen ? '' : ' new') + '"><small>' + new Date(r.at).toLocaleString('cs-CZ') + (r.email ? ' · <a class="acct-link" href="mailto:' + esc(r.email) + '">' + esc(r.email) + '</a>' : '') + '</small><p>' + esc(r.msg) + '</p><small class="adm-ua">' + esc((r.info && [r.info.screen, r.info.app ? 'aplikace' : 'prohlížeč', 'R' + r.info.region, r.info.play_min + ' min'].join(' · ')) || '') + ' · ' + esc((r.ua || '').replace(/Mozilla\/5\.0 /, '').slice(0, 90)) + '</small></div>').join('') : '<div class="h-note">Žádná hlášení. 🎉</div>');
    h += '<div class="h-sec">CHYBY (7 DNÍ, SESKUPENÉ)</div>' + ((p.errors || []).length ? p.errors.map(e => '<div class="adm-rep err"><small>' + e.n + '× · ' + e.players + ' hráčů · naposledy ' + new Date(e.last).toLocaleString('cs-CZ') + ' · verze ' + esc(e.ver) + '</small><p>' + esc(e.msg) + '</p>' + (e.stack ? '<pre>' + esc(e.stack) + '</pre>' : '') + '<small class="adm-ua">' + esc((e.ua || '').slice(0, 120)) + '</small></div>').join('') : '<div class="h-note">Žádné chyby. 🎉</div>');
    return h;
  }
  const ago = t => { const s = (Date.now() - new Date(t).getTime()) / 1000; return s < 300 ? '🟢 teď' : s < 3600 ? Math.round(s / 60) + ' min' : s < 86400 ? Math.round(s / 3600) + ' h' : Math.round(s / 86400) + ' d'; };
  function peopleHTML() {
    if (!key() || !people) return '';
    return '<div class="h-sec">👥 SKUTEČNÍ HRÁČI · ' + people.length + ' (hráli aspoň minutu, nejnovější nahoře)</div>' +
      (people.length ? '<div class="adm-list">' + people.map(p => '<div class="adm-row"><b>' + (p.name === '—' ? '<i style="opacity:.6">bez přezdívky</i>' : esc(p.name)) + (p.acct ? ' ☁️' : '') + (p.app ? ' 📱' : '') + (p.clan ? ' <span class="km-tag">[' + esc(p.tag) + ']</span>' : '') + '</b>' +
        '<span>' + p.min + ' min <button class="btn sm adm-gift-btn" data-action="adm-gift-open" data-id="' + esc(p.id) + '">🎁</button></span><small>R' + p.region + ' · úroveň ' + p.level + (p.tut ? '' : ' · v návodu') + ' · naposledy ' + ago(p.last) + (p.clan ? ' · kmen ' + esc(p.clan) : '') +
        (+p.gifted ? ' · 🎁 posláno ' + p.gifted + ' 💎' + (+p.gift_wait ? ' (ještě nevyzvedl)' : '') : '') + '</small></div>' + (giftTo === p.id ? giftForm(p) : '')).join('') + '</div>' +
        '<div class="h-note">☁️ má účet · 📱 hraje z plochy · [ZKRATKA] kmen. Jedno zařízení = jeden řádek.</div>' : '<div class="h-note">Zatím nikdo.</div>');
  }
  function giftForm(p) {
    return '<div class="adm-gift"><b>🎁 Dárek pro ' + (p.name === '—' ? 'hráče bez přezdívky' : esc(p.name)) + '</b><div class="adm-gift-amts">' +
      [100, 300, 500, 1000, 2500].map(n => '<button class="btn sm' + (giftN === n ? ' green' : '') + '" data-action="adm-gift-n" data-n="' + n + '">' + n + ' 💎</button>').join('') +
      '</div><input id="adm-gift-n" class="name-input" type="number" min="1" max="100000" value="' + giftN + '" placeholder="Jiný počet">' +
      '<textarea id="adm-gift-msg" class="name-input rp-msg" maxlength="300" placeholder="Zpráva pro hráče (nepovinné), např. Díky, že hraješ!">' + esc(giftMsg) + '</textarea>' +
      '<div class="adm-gift-amts"><button class="btn sm green" data-action="adm-gift-send"' + (giftBusy ? ' disabled' : '') + '>' + (giftBusy ? '…' : '📨 POSLAT ' + giftN + ' 💎') + '</button><button class="btn sm" data-action="adm-gift-open" data-id="">Zrušit</button></div>' +
      '<small>Hráč dárek dostane, až bude mít hru otevřenou (do 2 minut), nebo při příštím spuštění.</small></div>';
  }
  window.FLAdminExtra = (window.FLAdminExtra || []).concat([() => moneyHTML() + peopleHTML() + probsHTML() + (key() ? '<button class="btn sm" style="margin-top:6px" data-action="adm-money-reload">🔄 OBNOVIT TRŽBY A PROBLÉMY</button>' : '')]);
  Object.assign(FL.ACTIONS, {
    'adm-money-reload': () => { money = null; probs = null; load(); X.refreshHub(); },
    'adm-gift-open': el => { giftTo = el.dataset.id || null; giftMsg = ''; X.refreshHub(); },
    'adm-gift-n': el => { giftN = +el.dataset.n; X.refreshHub(); },
    'adm-gift-send': async () => {
      const n = Math.round(giftN), p = (people || []).find(x => x.id === giftTo);
      if (!p || !(n >= 1 && n <= 100000)) return FL.toast('Zadej počet diamantů (1–100 000)', 'bad');
      giftBusy = true; X.refreshHub();
      const ok = await call('stoker_admin_gift', { p_key: key(), p_player: p.id, p_gems: n, p_msg: giftMsg });
      giftBusy = false;
      if (ok === true) { FL.toast('🎁 Posláno: ' + n + ' 💎 → ' + (p.name === '—' ? 'hráč bez přezdívky' : p.name), 'good'); giftTo = null; giftMsg = ''; money = null; probs = null; load(); }
      else FL.toast('Poslat se nepovedlo (zkontroluj připojení)', 'bad');
      X.refreshHub();
    },
    'adm-probs': () => { showProbs = !showProbs; if (showProbs) load(); else X.refreshHub(); },
  });
})();
