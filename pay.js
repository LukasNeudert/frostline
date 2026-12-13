'use strict';
/* EMBERAIL — the shop for real money.
   Packs are bought on Stripe's payment page (card, Apple Pay, Google Pay). Buying needs an account, so a purchase
   can never get lost: Stripe tells our server (edge function stoker-stripe), the server records it for the player,
   and the game collects it here with stoker_claim() and adds the gems and items once per save (shop.got).
   Prices are set on the server (edge function stoker-pay); this list only shows them and must match it.
   The first purchase of each gem pack pays double (the server decides: row.bonus). */
(function () {
  const FL = window.FL; if (!FL) return;
  const { $, toast } = FL;
  const S = () => FL.S, M = () => FL.S.meta;
  const cs = () => !(window.L10n && window.L10n.lang === 'en');
  const T = (c, e) => (cs() ? c : e);
  const B = () => window.FLBoard || {};
  const A = () => window.FLAccount;
  /* false = the shop shows only in admin mode (for testing on Stripe's test keys); true = open to everyone */
  const OPEN = true;
  const visible = () => { if (OPEN) return true; try { return localStorage.getItem('frostline.admin') === '1'; } catch (e) { return false; } };
  const num = n => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
  const DAY = 864e5, MONTH_DAYS = 30, MONTH_DAILY = 80;
  const SPEED_S = { speed5: 6, speed15: 4, speed30: 1 };

  const PACKS = [
    { id: 'starter', kc: 49, img: 'starter', cs: 'Startovní balíček', en: 'Starter Pack', give: { gems: 300, hero: true }, once: true },
    { id: 'month', kc: 129, img: 'month', cs: 'Měsíční zásoby', en: 'Monthly Supply', give: { gems: 300 }, month: true },
    { id: 'explorer', kc: 199, img: 'explorer', cs: 'Balíček průzkumníka', en: 'Explorer Bundle', give: { gems: 800, items: Object.assign({ rareCrate: 3 }, SPEED_S) } },
    { id: 'legend', kc: 599, img: 'legend', cs: 'Legendární balíček', en: 'Legendary Bundle', give: { gems: 3000, hero: true, items: { rareCrate: 5, shard: 20 } }, tag: ['EPICKÝ', 'EPIC'] },
    { id: 'g300', kc: 49, img: 'g300', cs: 'Kapsa diamantů', en: 'Pocket of Gems', give: { gems: 300 } },
    { id: 'g650', kc: 99, img: 'g650', cs: 'Hrst diamantů', en: 'Handful of Gems', give: { gems: 650 } },
    { id: 'g1800', kc: 249, img: 'g1800', cs: 'Truhla diamantů', en: 'Chest of Gems', give: { gems: 1800 }, extra: 160 },
    { id: 'g4000', kc: 499, img: 'g4000', cs: 'Trezor diamantů', en: 'Vault of Gems', give: { gems: 4000 }, extra: 700, tag: ['OBLÍBENÝ', 'POPULAR'] },
    { id: 'g9000', kc: 999, img: 'g9000', cs: 'Hora diamantů', en: 'Mountain of Gems', give: { gems: 9000 }, extra: 2400 },
    { id: 'g20000', kc: 1999, img: 'g20000', cs: 'Vagon diamantů', en: 'Wagon of Gems', give: { gems: 20000 }, extra: 6800, tag: ['NEJVÝHODNĚJŠÍ', 'BEST VALUE'] },
    { id: 'speedS', kc: 49, img: 'speedS', cs: 'Balíček zrychlení', en: 'Speed-Up Pack', give: { items: SPEED_S }, hours: 2 },
    { id: 'pass', kc: 149, img: 'pass', cs: 'Zlatý pass+', en: 'Gold Pass+', give: { pass: true } },
    { id: 'speedL', kc: 149, img: 'speedL', cs: 'Velký balíček zrychlení', en: 'Big Speed-Up Pack', give: { items: { speed5: 12, speed15: 8, speed30: 10 } }, hours: 8, pct: 33 },
  ];
  const P = id => PACKS.find(p => p.id === id);
  const isGems = p => p.id[0] === 'g';
  const img = p => '<img class="pk-img" src="assets/shop/' + p.img + '.webp" alt="" loading="lazy">';
  const name = p => T(p.cs, p.en);
  const gaItem = p => ({ item_id: p.id, item_name: p.en, item_category: isGems(p) ? 'gems' : p.id.startsWith('speed') ? 'speed' : 'bundle', price: p.kc, quantity: 1 });
  const ga = (n, p, extra) => { if (window.EMBGA) window.EMBGA.event(n, Object.assign({ currency: 'CZK', value: p ? p.kc : 0, items: p ? [gaItem(p)] : PACKS.map(gaItem) }, extra || {})); };
  let listSeen = 0;
  const shop = () => { const m = M(); m.shop = Object.assign({ got: [], starter: 0, spentKc: 0, bought: {}, monthUntil: 0, monthDay: '' }, m.shop || {}); m.shop.bought = m.shop.bought || {}; return m.shop; };
  const today = () => { const d = new Date(); return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate(); };
  const monthLeft = () => Math.max(0, Math.ceil((shop().monthUntil - Date.now()) / DAY));
  const monthReady = () => shop().monthUntil > Date.now() && shop().monthDay !== today();
  const firstX2 = p => isGems(p) && !shop().bought[p.id];

  /* what is inside, as chips */
  function chips(p) {
    const g = p.give, out = [];
    if (g.gems) out.push('💎 ' + num(g.gems) + (p.month ? ' ' + T('hned', 'now') : ''));
    if (p.month) out.push('📅 ' + MONTH_DAILY + ' 💎 ' + T('denně · 30 dní', 'a day · 30 days'));
    if (g.hero) out.push('🦸 ' + T('legendární hrdina', 'legendary hero'));
    if (g.pass) { out.push('✨ ' + T('zlatá řada odměn celou sezónu', 'gold reward row all season')); out.push('⏩ +10 ' + T('úrovní passu hned', 'pass levels now')); }
    if (g.items) {
      const it = g.items;
      if (it.rareCrate) out.push('🧰 ' + it.rareCrate + '× ' + T('vzácná bedna', 'rare crate'));
      if (it.shard) out.push('🔷 ' + it.shard + '× ' + T('úlomek hrdiny', 'hero shard'));
      const mins = (it.speed5 || 0) * 5 + (it.speed15 || 0) * 15 + (it.speed30 || 0) * 30;
      if (mins) out.push('⏩ ' + (mins % 60 ? mins + ' min' : mins / 60 + ' h') + ' ' + T('zrychlení', 'speed-ups'));
    }
    return out;
  }
  const chipHTML = p => '<span class="pk-chips">' + chips(p).map(c => '<i>' + c + '</i>').join('') + '</span>';
  const priceBtn = p => '<span class="pk-price">' + num(p.kc) + ' Kč</span>';

  /* ---------- the shop (top of the 🛒 window) ---------- */
  function shopHTML() {
    if (!visible()) return '';
    if (Date.now() - listSeen > 60000) { listSeen = Date.now(); ga('view_item_list', null, { value: 0, item_list_name: 'shop' }); }
    const sh = shop();
    let h = '<div class="pk-hero"><img src="assets/shop/banner.jpg" alt=""><div class="pk-hero-txt"><b>' + T('OBCHOD', 'SHOP') + '</b><span>' + T('Posil svůj vlak', 'Power up your train') + '</span></div></div>' +
      '<div class="pk-jump"><button data-action="pk-jump" data-v="pk-offers">🔥 ' + T('Nabídky', 'Offers') + '</button><button data-action="pk-jump" data-v="pk-gems">💎 ' + T('Diamanty', 'Gems') + '</button><button data-action="pk-jump" data-v="pk-speed">⏩ ' + T('Zrychlení', 'Speed') + '</button><button data-action="pk-jump" data-v="pk-vip">👑 VIP</button></div>';

    /* offers */
    h += '<div class="h-sec" id="pk-offers">🔥 ' + T('NABÍDKY', 'OFFERS') + '</div>';
    const wide = (p, extraTop, extraBtn) => '<button class="pk-wide' + (p.tag || p.once ? ' gold' : '') + '" data-action="pay-pick" data-id="' + p.id + '">' + img(p) +
      '<span class="pk-wide-txt">' + (extraTop || '') + '<b>' + name(p) + '</b>' + chipHTML(p) + '</span>' + (extraBtn || priceBtn(p)) + '</button>';
    if (!sh.starter) h += wide(P('starter'), '<span class="pk-tag inline">' + T('JEN JEDNOU', 'ONE TIME ONLY') + '</span>');
    if (sh.monthUntil > Date.now()) {
      h += '<div class="pk-wide month on">' + img(P('month')) + '<span class="pk-wide-txt"><span class="pk-tag inline green">' + T('AKTIVNÍ', 'ACTIVE') + ' · ' + monthLeft() + ' ' + T('dní', 'days') + '</span><b>' + name(P('month')) + '</b>' +
        '<span class="pk-chips"><i>📅 ' + MONTH_DAILY + ' 💎 ' + T('každý den', 'every day') + '</i></span></span>' +
        (monthReady() ? '<button class="pk-price claim" data-action="pk-month">' + T('VYZVEDNOUT', 'CLAIM') + '</button>' : '<span class="pk-done">✔ ' + T('Zítra zas', 'Tomorrow') + '</span>') + '</div>';
    } else h += wide(P('month'), '<span class="pk-tag inline">' + T('CELKEM 2 700 💎', '2,700 💎 IN TOTAL') + '</span>');
    const pa = M().pass;
    if (!(pa && pa.premium)) h += wide(P('pass'), '<span class="pk-tag inline">' + T('SURVIVAL PASS · SEZÓNA ', 'SURVIVAL PASS · SEASON ') + (pa ? pa.season : 1) + '</span>');
    h += wide(P('explorer')) + wide(P('legend'), '<span class="pk-tag inline">' + T('EPICKÝ', 'EPIC') + '</span>');

    /* gems */
    h += '<div class="h-sec" id="pk-gems">💎 ' + T('DIAMANTY', 'GEMS') + '</div><div class="pk-grid">';
    PACKS.filter(isGems).forEach(p => {
      const x2 = firstX2(p), total = p.give.gems;
      h += '<button class="pk-card' + (p.tag ? ' hot' : '') + '" data-action="pay-pick" data-id="' + p.id + '">' +
        (p.tag ? '<span class="pk-tag">' + T(p.tag[0], p.tag[1]) + '</span>' : '') +
        (x2 ? '<span class="pk-x2">' + T('1. NÁKUP', '1ST BUY') + '<b>×2</b></span>' : '') +
        img(p) + '<b class="pk-amt">' + num(x2 ? total * 2 : total) + '</b>' +
        '<small class="pk-sub">' + (x2 ? '<s>' + num(total) + '</s> ' + T('poprvé dvojnásob', 'double the first time') : p.extra ? num(total - p.extra) + ' + <em>' + num(p.extra) + ' bonus</em>' : name(p)) + '</small>' +
        priceBtn(p) + '</button>';
    });
    h += '</div>';

    /* speed */
    h += '<div class="h-sec" id="pk-speed">⏩ ' + T('ZRYCHLENÍ · výzkum, výpravy, truhla', 'SPEED-UPS · research, expeditions, chest') + '</div><div class="pk-grid">';
    PACKS.filter(p => p.id.startsWith('speed')).forEach(p => {
      h += '<button class="pk-card" data-action="pay-pick" data-id="' + p.id + '">' + (p.pct ? '<span class="pk-x2 red"><b>+' + p.pct + ' %</b></span>' : '') + img(p) +
        '<b class="pk-amt">' + p.hours + ' h</b><small class="pk-sub">' + name(p) + '</small>' + priceBtn(p) + '</button>';
    });
    h += '</div>';
    h += '<div class="pk-trust"><b>🔒 ' + T('Bezpečná platba přes Stripe', 'Secure payment by Stripe') + '</b><span>💳 ' + T('Karta', 'Card') + '</span><span> Apple Pay</span><span>G Pay</span></div>' +
      '<div class="pk-foot">' + T('Ceny jsou konečné. Nákupy se ukládají k tvému účtu. Nezletilí nakupují jen se souhlasem rodiče. ', 'Final prices. Purchases are kept on your account. Minors buy only with a parent\'s consent. ') +
      '<a href="obchodni-podminky.html" target="_blank" rel="noopener">' + T('Obchodní podmínky', 'Terms of sale') + '</a></div><div id="pk-vip"></div>';
    return h;
  }

  /* ---------- buying ---------- */
  let busy = false;
  function confirmHTML() {
    const p = P(FL.ui.payPick); if (!p) return '';
    const x2 = firstX2(p);
    return '<button class="x-btn close" data-action="vip-open">✕</button><div class="text-center pk-confirm">' + img(p) + '<h2>' + name(p).toUpperCase() + '</h2>' +
      chipHTML(p) + (x2 ? '<div class="pk-x2-note">🎉 ' + T('První nákup: dostaneš dvojnásobek, tedy <b>' + num(p.give.gems * 2) + ' 💎</b>', 'First purchase: you get double, <b>' + num(p.give.gems * 2) + ' 💎</b>') + '</div>' : '') + '</div>' +
      '<label class="pay-ok"><input type="checkbox" id="pay-ok"><span>' + T('Souhlasím s <a href="obchodni-podminky.html" target="_blank" rel="noopener">obchodními podmínkami</a> a chci obsah dostat hned. Beru na vědomí, že tím ztrácím právo odstoupit od smlouvy do 14 dnů.',
        'I agree to the <a href="obchodni-podminky.html" target="_blank" rel="noopener">terms of sale</a> and want the content right away. I understand that this ends my 14-day right of withdrawal.') + '</span></label>' +
      '<label class="pay-ok"><input type="checkbox" id="pay-adult"><span>' + T('Je mi 18 let, nebo s tímto nákupem souhlasí můj rodič či zákonný zástupce.', 'I am 18 or older, or my parent or legal guardian agrees to this purchase.') + '</span></label>' +
      '<button class="btn wide green pay-go" data-action="pay-go"' + (busy ? ' disabled' : '') + '>' + (busy ? '…' : '🔒 ' + T('ZAPLATIT ', 'PAY ') + num(p.kc) + ' Kč') + '</button>' +
      '<p class="pk-foot">' + T('Otevře se zabezpečená platební stránka Stripe (karta, Apple Pay, Google Pay). Po zaplacení se vrátíš do hry a nákup se ti připíše k účtu ', 'Stripe\'s secure payment page opens (card, Apple Pay, Google Pay). After paying you come back to the game and the purchase is added to your account ') + '<span class="no-tr">' + (A() ? A().email() : '') + '</span>.</p>';
  }
  async function go() {
    const p = P(FL.ui.payPick); if (!p || busy) return;
    const ok = $('#pay-ok'), ad = $('#pay-adult');
    if (!ok || !ok.checked || !ad || !ad.checked) { toast(T('Nejdřív zaškrtni obě políčka', 'Please tick both boxes first'), 'bad'); return; }
    const tok = A() && await A().token(); if (!tok) { toast(T('Přihlas se prosím znovu', 'Please sign in again'), 'bad'); return A().open(); }
    busy = true; FL.refreshModal(); ga('begin_checkout', p);
    let r = null, j = {};
    try { r = await fetch(B().url + '/functions/v1/stoker-pay', { method: 'POST', headers: { apikey: B().key, Authorization: 'Bearer ' + tok, 'Content-Type': 'application/json' }, body: JSON.stringify({ pack: p.id, lang: cs() ? 'cs' : 'en', terms: true, adult: true }) }); j = await r.json().catch(() => ({})); } catch (e) { r = null; }
    busy = false;
    if (r && r.ok && j.url) { try { sessionStorage.setItem('emberail.paying', p.id); } catch (e) { /* ignore */ } location.href = j.url; return; }
    FL.refreshModal();
    const e = j.error;
    if (e === 'once') { shop().starter = 1; FL.save(); toast(T('Startovní balíček už máš', 'You already have the Starter Pack'), 'bad'); return FL.ACTIONS['vip-open'](); }
    toast(e === 'not_ready' ? T('Obchod se právě spouští, zkus to prosím za chvíli', 'The shop is just opening, please try again soon') : T('Platbu se nepodařilo otevřít, zkus to znovu', 'Could not open the payment, please try again'), 'bad');
  }

  /* ---------- collecting paid purchases ---------- */
  /* the server lists all of the player's purchases; this save remembers which ones it already got (shop.got),
     so every save gets each purchase exactly once — a reload, a cloud sync or a second device can never lose or double one */
  let claiming = false;
  const rpc = (fn, tok, body) => fetch(B().url + '/rest/v1/rpc/' + fn, { method: 'POST', headers: { apikey: B().key, Authorization: 'Bearer ' + tok, 'Content-Type': 'application/json' }, body: JSON.stringify(body || {}) });
  function deliver(p, row) {
    const sh = shop(), give = Object.assign({}, p.give);
    if (row.bonus && give.gems) give.gems *= 2;
    window.FLMeta.grant(give, innerWidth / 2, innerHeight / 2);
    if (give.pass) { const pa = M().pass; if (pa) { pa.premium = true; pa.xp = Math.min((pa.xp || 0) + 10 * 250, 49 * 250); } }
    if (p.month) { const from = Math.max(Date.now(), sh.monthUntil || 0); sh.monthUntil = from + MONTH_DAYS * DAY; sh.monthDay = ''; }
    if (window.FLBoom) window.FLBoom.boom(give.gems ? '+' + num(give.gems) + ' 💎' : give.pass ? '✨ GOLD' : '⏩ ' + p.hours + ' h', (row.bonus ? T('×2 PRVNÍ NÁKUP! ', '×2 FIRST BUY! ') : T('DĚKUJEME! ', 'THANK YOU! ')) + name(p).toUpperCase(), '#7fe9ff');
    toast('✅ ' + name(p) + ': ' + chips(Object.assign({}, p, { give })).join(' · '), 'good');
    FL.emit('sfx:unlock');
  }
  function revoke(p, row) {
    const sh = shop(), g = p.give, res = S().res;
    const gems = (g.gems || 0) * (row.bonus ? 2 : 1) + (p.month ? MONTH_DAILY * MONTH_DAYS : 0);
    const took = Math.min(res.gems, gems); res.gems -= took;
    if (g.items) for (const id in g.items) { const have = window.FLMeta.invCount(id); window.FLMeta.invAdd(id, -Math.min(have, g.items[id])); }
    if (p.month) sh.monthUntil = 0;
    if (g.pass && M().pass) M().pass.premium = false;
    sh.spentKc = Math.max(0, (sh.spentKc || 0) - p.kc);
    toast('↩️ ' + T('Platba za „' + name(p) + '“ byla vrácena, obsah byl odebrán', 'The payment for "' + name(p) + '" was refunded, its content was removed') + (took ? ' (−' + num(took) + ' 💎)' : ''), 'bad');
  }
  async function claim() {
    if (claiming || !A() || !A().signedIn() || !M()) return 0;
    claiming = true;
    try { if (A().ready) await A().ready; } catch (e) { /* ignore */ }
    const tok = await A().token(); if (!tok) { claiming = false; return 0; }
    let rows = [];
    try { const r = await rpc('stoker_claim', tok); if (r.ok) rows = await r.json(); } catch (e) { rows = []; }
    const sh = shop(); let n = 0;
    if (!rows || !rows.length) { claiming = false; return 0; }
    rows.slice().reverse().forEach(row => {                 // oldest first
      const p = P(row.pack); if (!p) return;
      sh.bought[p.id] = 1; if (p.once) sh.starter = 1;
      if (row.refunded) {                                  // money went back: take the content back once (or never give it)
        sh.revoked = sh.revoked || [];
        if (!sh.revoked.includes(row.session_id)) { sh.revoked.push(row.session_id); if (sh.got.includes(row.session_id)) { revoke(p, row); n++; } else sh.got.push(row.session_id); }
        return;
      }
      if (sh.got.includes(row.session_id)) return;
      sh.got.push(row.session_id); if (sh.got.length > 600) sh.got.shift();
      sh.spentKc += p.kc; n++;
      deliver(p, row);
    });
    FL.save();
    if (n) { FL.afterChange(); if (FL.ui.modal === 'pay-wait') FL.closeModal(); }
    if (n) {   /* save to the cloud, then note the delivery on the server (only for records) */
      let saved = false;
      for (let i = 0; i < 4 && !saved; i++) { saved = await A().sync(); if (!saved) await new Promise(r => setTimeout(r, 1500)); }
      if (saved) { try { const t2 = await A().token(); if (t2) await rpc('stoker_ack', t2, { ids: rows.map(r => r.session_id) }); } catch (e) { /* records only */ } }
    }
    if (FL.ui.modal === 'vip') FL.refreshModal();
    claiming = false;
    return n;
  }
  /* back from Stripe: ?paid=<session> or ?paid=cancel */
  function backFromStripe() {
    const q = new URLSearchParams(location.search), paid = q.get('paid'); if (!paid) return;
    q.delete('paid'); history.replaceState(null, '', location.pathname + (q.toString() ? '?' + q : '') + location.hash);
    let boughtPack = null; try { boughtPack = sessionStorage.getItem('emberail.paying'); sessionStorage.removeItem('emberail.paying'); } catch (e) { /* ignore */ }
    if (paid === 'cancel') { if (window.EMBGA) window.EMBGA.event('checkout_cancel'); toast(T('Platba zrušena, nic se nestrhlo', 'Payment cancelled, nothing was charged')); return; }
    FL.openModal('pay-wait', () => '<div class="text-center"><div class="pk-big">⏳</div><h2>' + T('PŘIPISUJI NÁKUP…', 'ADDING YOUR PURCHASE…') + '</h2><p class="sub">' + T('Platba proběhla. Za pár vteřin to máš ve hře.', 'Payment done. It will be in your game in a few seconds.') + '</p></div>');
    let tries = 0;
    const poll = async () => {
      await claim(); if (shop().got.includes(paid)) { if (FL.ui.modal === 'pay-wait') FL.closeModal(); const p = P(boughtPack); if (p) ga('purchase', p, { transaction_id: paid }); return; }
      if (++tries < 20) return setTimeout(poll, 2500);
      if (FL.ui.modal === 'pay-wait') FL.closeModal();
      toast(T('Platba je zaplacená, nákup se připíše hned, jak ho Stripe potvrdí. Nic dalšího dělat nemusíš.', 'Paid. The purchase is added as soon as Stripe confirms it, nothing else to do.'), 'good');
    };
    setTimeout(poll, 1200);
  }

  /* monthly supply: a chip on the main screen when today's gems are waiting */
  window.FLBarChips = (window.FLBarChips || []).concat([() => (M() && monthReady() ? '<button class="live-chip ready" data-action="pk-month">📅 ' + MONTH_DAILY + ' 💎</button>' : '')]);

  FL.hooks.boot.push(() => {
    if (!M()) return; shop();
    setTimeout(() => { backFromStripe(); if (A() && A().signedIn()) setTimeout(claim, 3000); }, 600);
  });
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && M()) claim(); });

  Object.assign(FL.ACTIONS, {
    'pay-pick': el => {
      const p = P(el.dataset.id); if (!p) return;
      if (p.once && shop().starter) return toast(T('Startovní balíček už máš', 'You already have the Starter Pack'), 'bad');
      FL.ui.payPick = p.id; ga('select_item', p, { item_list_name: 'shop' });
      if (!A() || !A().signedIn()) { toast(T('Nákupy se ukládají k účtu, aby se nikdy neztratily. Přihlas se e-mailem, je to zdarma.', 'Purchases are kept on your account so they never get lost. Sign in with your e-mail, it is free.'), 'good'); return A() && A().open(); }
      FL.openModal('pay', confirmHTML);
    },
    'pay-go': go,
    'pk-month': () => {
      if (!monthReady()) return;
      const sh = shop(); sh.monthDay = today();
      FL.gain({ gems: MONTH_DAILY }, innerWidth / 2, innerHeight / 2); FL.emit('sfx:claim');
      toast('📅 ' + T('Měsíční zásoby: +', 'Monthly Supply: +') + MONTH_DAILY + ' 💎 · ' + T('zbývá ', '') + monthLeft() + T(' dní', ' days left'), 'good');
      FL.afterChange(); if (FL.ui.modal === 'vip') FL.refreshModal();
    },
    'pk-jump': el => { const t = document.getElementById(el.dataset.v); if (t) t.scrollIntoView({ behavior: 'smooth', block: 'start' }); },
  });
  window.FLPay = { html: shopHTML, claim, PACKS };
})();
