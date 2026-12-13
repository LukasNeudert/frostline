'use strict';
/* EMBERAIL — the shop for real money.
   Packs are bought on Stripe's payment page (card, Apple Pay, Google Pay). Buying needs an account, so a purchase
   can never get lost: Stripe tells our server (edge function stoker-stripe), the server records it for the player,
   and the game collects it here with stoker_claim() and adds the gems and items once per save (shop.got).
   Prices are set on the server (edge function stoker-pay); this list only shows them. */
(function () {
  const FL = window.FL; if (!FL) return;
  const { $, fmt, toast } = FL;
  const S = () => FL.S, M = () => FL.S.meta;
  const cs = () => !(window.L10n && window.L10n.lang === 'en');
  const T = (c, e) => (cs() ? c : e);
  const B = () => window.FLBoard || {};
  const A = () => window.FLAccount;
  /* false = the shop shows only in admin mode (for testing on Stripe's test keys); true = open to everyone */
  const OPEN = true;
  const visible = () => { if (OPEN) return true; try { return localStorage.getItem('frostline.admin') === '1'; } catch (e) { return false; } };

  const PACKS = [
    { id: 'starter', kc: 49, ico: '🎁', cs: 'Startovní balíček', en: 'Starter Pack', give: { gems: 300, hero: true }, once: true },
    { id: 'g650', kc: 99, ico: '💎', cs: 'Hrst diamantů', en: 'Handful of Gems', give: { gems: 650 } },
    { id: 'g1800', kc: 249, ico: '💰', cs: 'Truhla diamantů', en: 'Chest of Gems', give: { gems: 1800 }, bonus: 10 },
    { id: 'g4000', kc: 499, ico: '🏦', cs: 'Trezor diamantů', en: 'Vault of Gems', give: { gems: 4000 }, bonus: 20, tag: ['OBLÍBENÝ', 'POPULAR'] },
    { id: 'g9000', kc: 999, ico: '👑', cs: 'Poklad diamantů', en: 'Treasure of Gems', give: { gems: 9000 }, bonus: 35, tag: ['NEJVÝHODNĚJŠÍ', 'BEST VALUE'] },
    { id: 'speedS', kc: 49, ico: '⏩', cs: 'Balíček zrychlení', en: 'Speed-Up Pack', give: { items: { speed5: 6, speed15: 4, speed30: 1 } }, hours: 2 },
    { id: 'speedL', kc: 149, ico: '⏭️', cs: 'Velký balíček zrychlení', en: 'Big Speed-Up Pack', give: { items: { speed5: 12, speed15: 8, speed30: 10 } }, hours: 8, bonus: 33 },
  ];
  const P = id => PACKS.find(p => p.id === id);
  const gaItem = p => ({ item_id: p.id, item_name: p.en, item_category: p.give.gems ? 'gems' : 'speed', price: p.kc, quantity: 1 });
  const ga = (name, p, extra) => { if (window.EMBGA) window.EMBGA.event(name, Object.assign({ currency: 'CZK', value: p ? p.kc : 0, items: p ? [gaItem(p)] : PACKS.map(gaItem) }, extra || {})); };
  let listSeen = 0;
  const name = p => T(p.cs, p.en);
  const shop = () => { const m = M(); m.shop = Object.assign({ got: [], starter: 0, spentKc: 0 }, m.shop || {}); return m.shop; };
  const contents = p => {
    const g = p.give, out = [];
    if (g.gems) out.push('💎 ' + fmt(g.gems));
    if (g.hero) out.push(T('🦸 legendární hrdina', '🦸 legendary hero'));
    if (g.items) out.push(Object.keys(g.items).map(k => g.items[k] + '× ' + k.replace('speed', '') + ' min').join(' · '));
    return out.join(' + ');
  };

  /* ---------- the shop section (shown at the top of the 🛒 shop) ---------- */
  function shopHTML() {
    if (!visible()) return '';
    if (Date.now() - listSeen > 60000) { listSeen = Date.now(); ga('view_item_list', null, { value: 0, item_list_name: 'shop' }); }
    const sh = shop(), price = p => '<span class="pk-price">' + p.kc + ' Kč</span>';
    const card = p => '<button class="pk-card' + (p.tag ? ' hot' : '') + '" data-action="pay-pick" data-id="' + p.id + '">' +
      (p.tag ? '<span class="pk-tag">' + T(p.tag[0], p.tag[1]) + '</span>' : '') +
      (p.bonus ? '<span class="pk-bonus">+' + p.bonus + ' %</span>' : '') +
      '<span class="pk-ico">' + p.ico + '</span><b class="pk-amt">' + (p.give.gems ? fmt(p.give.gems) : p.hours + ' h') + '</b><small>' + name(p) + '</small>' + price(p) + '</button>';
    let h = '<div class="h-sec">💎 ' + T('DIAMANTY', 'GEMS') + '</div>';
    const st = P('starter');
    if (!sh.starter) h += '<button class="pk-starter" data-action="pay-pick" data-id="starter"><span class="pk-ico">' + st.ico + '</span><span class="pk-st-txt"><span class="pk-tag">' + T('JEN JEDNOU', 'ONE TIME ONLY') + '</span><b>' + name(st) + '</b><small>💎 300 + ' + T('legendární hrdina', 'a legendary hero') + '</small></span>' + price(st) + '</button>';
    h += '<div class="pk-grid">' + PACKS.filter(p => p.id[0] === 'g').map(card).join('') + '</div>';
    h += '<div class="h-sec">⏩ ' + T('ZRYCHLENÍ · výzkum, výpravy, truhla', 'SPEED-UPS · research, expeditions, chest') + '</div><div class="pk-grid">' + PACKS.filter(p => p.id.startsWith('speed')).map(card).join('') + '</div>';
    h += '<div class="pk-foot">' + T('Platba kartou, Apple Pay nebo Google Pay přes Stripe. Ceny jsou konečné. ', 'Pay by card, Apple Pay or Google Pay via Stripe. Final prices. ') +
      '<a href="obchodni-podminky.html" target="_blank" rel="noopener">' + T('Obchodní podmínky', 'Terms of sale') + '</a></div>';
    return h;
  }

  /* ---------- buying ---------- */
  let busy = false;
  function confirmHTML() {
    const p = P(FL.ui.payPick); if (!p) return '';
    return '<button class="x-btn close" data-action="vip-open">✕</button><div class="text-center"><div class="pk-big">' + p.ico + '</div><h2>' + name(p).toUpperCase() + '</h2>' +
      '<p class="sub">' + contents(p) + (p.hours ? ' · ' + T('celkem ', 'total ') + p.hours + ' h' : '') + '</p>' +
      (p.hero ? '' : '') + '</div>' +
      '<label class="pay-ok"><input type="checkbox" id="pay-ok"><span>' + T('Souhlasím s <a href="obchodni-podminky.html" target="_blank" rel="noopener">obchodními podmínkami</a> a chci obsah dostat hned. Beru na vědomí, že tím ztrácím právo odstoupit od smlouvy do 14 dnů.',
        'I agree to the <a href="obchodni-podminky.html" target="_blank" rel="noopener">terms of sale</a> and want the content right away. I understand that this ends my 14-day right of withdrawal.') + '</span></label>' +
      '<button class="btn wide green pay-go" data-action="pay-go"' + (busy ? ' disabled' : '') + '>' + (busy ? '…' : '🔒 ' + T('ZAPLATIT ', 'PAY ') + p.kc + ' Kč') + '</button>' +
      '<p class="pk-foot">' + T('Otevře se zabezpečená platební stránka Stripe. Po zaplacení se vrátíš do hry a nákup se ti hned připíše k účtu ', 'Stripe\'s secure payment page opens. After paying you come back to the game and the purchase is added to your account ') + '<span class="no-tr">' + (A() ? A().email() : '') + '</span>.</p>';
  }
  async function go() {
    const p = P(FL.ui.payPick); if (!p || busy) return;
    const ok = $('#pay-ok'); if (!ok || !ok.checked) { toast(T('Nejdřív zaškrtni souhlas s podmínkami', 'Please tick the box first'), 'bad'); return; }
    const tok = A() && await A().token(); if (!tok) { toast(T('Přihlas se prosím znovu', 'Please sign in again'), 'bad'); return A().open(); }
    busy = true; FL.refreshModal(); ga('begin_checkout', p);
    let r = null, j = {};
    try { r = await fetch(B().url + '/functions/v1/stoker-pay', { method: 'POST', headers: { apikey: B().key, Authorization: 'Bearer ' + tok, 'Content-Type': 'application/json' }, body: JSON.stringify({ pack: p.id, lang: cs() ? 'cs' : 'en' }) }); j = await r.json().catch(() => ({})); } catch (e) { r = null; }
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
  async function claim() {
    if (claiming || !A() || !A().signedIn() || !M()) return 0;
    claiming = true;
    try { if (A().ready) await A().ready; } catch (e) { /* ignore */ }
    const tok = await A().token(); if (!tok) { claiming = false; return 0; }
    let rows = [];
    try { const r = await rpc('stoker_claim', tok); if (r.ok) rows = await r.json(); } catch (e) { rows = []; }
    const sh = shop(); let n = 0;
    if (!rows || !rows.length) { claiming = false; return 0; }
    rows.forEach(row => {
      const p = P(row.pack); if (!p || sh.got.includes(row.session_id)) return;
      sh.got.push(row.session_id); if (sh.got.length > 600) sh.got.shift();
      if (p.once) sh.starter = 1;
      sh.spentKc += p.kc; n++;
      window.FLMeta.grant(p.give, innerWidth / 2, innerHeight / 2);
      if (window.FLBoom) window.FLBoom.boom(p.give.gems ? '+' + fmt(p.give.gems) + ' 💎' : p.ico + ' ' + p.hours + ' h', T('DĚKUJEME! ', 'THANK YOU! ') + name(p).toUpperCase(), '#7fe9ff');
      toast('✅ ' + name(p) + ': ' + contents(p), 'good');
      FL.emit('sfx:unlock');
    });
    if (n) { FL.afterChange(); FL.save(); if (FL.ui.modal === 'pay-wait') FL.closeModal(); }
    if (n) {   /* save to the cloud, then note the delivery on the server (only for records) */
      let saved = false;
      for (let i = 0; i < 4 && !saved; i++) { saved = await A().sync(); if (!saved) await new Promise(r => setTimeout(r, 1500)); }
      if (saved) { try { const t2 = await A().token(); if (t2) await rpc('stoker_ack', t2, { ids: rows.map(r => r.session_id) }); } catch (e) { /* records only */ } }
    }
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
  });
  window.FLPay = { html: shopHTML, claim, PACKS };
})();
