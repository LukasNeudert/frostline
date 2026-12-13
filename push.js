'use strict';
/* THE LAST STOKER — push notifications.
   The phone gives us a push address once the player says yes; when the game goes to the background it tells the
   server which reminders to send and when (train arrived, the train stopped earning, daily rewards, we miss you).
   When the player comes back, the plan is cleared — nobody gets a reminder while playing.
   iPhone: only works when the game is added to the home screen (iOS 16.4+). */
(function () {
  const FL = window.FL; if (!FL) return;
  const { toast } = FL;
  const VAPID = 'BKhKjjM6jiqTTUhTgv8OvZ6bqQX-rTbJX3Y0DzU6CN7HMCEEPo30Dx9PwAwmxDICvuSfFVVW0Cb7rXUq4GYetps';
  const S = () => FL.S, P = () => S().meta.push;
  const ios = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const standalone = () => (window.FLApp ? window.FLApp.standalone() : false);
  const supported = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window && location.protocol === 'https:';
  const needsHome = () => ios && !standalone();
  const on = () => !!(S().meta && P() && P().on && supported() && Notification.permission === 'granted');
  const cs = () => (window.L10n && window.L10n.lang === 'cs');
  const b64 = s => { const p = '='.repeat((4 - s.length % 4) % 4), r = atob((s + p).replace(/-/g, '+').replace(/_/g, '/')); return Uint8Array.from(r, c => c.charCodeAt(0)); };
  const server = (fn, body, keep) => (window.FLBoard && window.FLBoard.call ? window.FLBoard.call(fn, body, keep) : Promise.resolve(null));
  const id = () => (window.FLBoard && window.FLBoard.id ? window.FLBoard.id() : '');

  async function enable() {
    if (!supported()) return toast(cs() ? 'Tenhle prohlížeč oznámení neumí' : 'This browser cannot show notifications', 'bad');
    if (needsHome()) return FL.openModal('push', homeHTML);
    let perm = Notification.permission;
    if (perm === 'default') perm = await Notification.requestPermission();
    if (perm !== 'granted') { toast(cs() ? '🔕 Oznámení jsou v nastavení telefonu vypnutá' : '🔕 Notifications are blocked in the phone settings', 'bad'); return; }
    try {
      const reg = await navigator.serviceWorker.ready;
      const sub = (await reg.pushManager.getSubscription()) || await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64(VAPID) });
      await server('stoker_push_save', { p_id: id(), p_sub: sub.toJSON() });
      P().on = 1; P().asked = 1; FL.save();
      toast(cs() ? '🔔 Oznámení zapnutá — dáme vědět, až vlak dorazí' : '🔔 Notifications on — we will tell you when the train arrives', 'good');
      if (FL.ui.modal === 'push') FL.closeModal();
      FL.refreshModal();
    } catch (e) { toast(cs() ? 'Oznámení se nepodařilo zapnout' : 'Could not turn notifications on', 'bad'); }
  }
  async function disable() {
    P().on = 0; FL.save();
    try { const reg = await navigator.serviceWorker.ready, sub = await reg.pushManager.getSubscription(); if (sub) await sub.unsubscribe(); } catch (e) { /* ignore */ }
    server('stoker_push_save', { p_id: id(), p_sub: null });
    toast(cs() ? '🔕 Oznámení vypnutá' : '🔕 Notifications off');
    FL.refreshModal();
  }

  /* ---------- what to remind about ---------- */
  function plan() {
    const s = S(), now = Date.now(), c = cs(), items = [];
    const reg = s.meta.region, trip = reg && reg.trip;
    if (trip && trip.until > now + 60000) {
      let nm = window.FLRegion ? window.FLRegion.name(trip.to) : '';
      try { if (c && window.L10n && window.L10n.tr) nm = window.L10n.tr(nm) || nm; } catch (e) { /* keep English */ }
      items.push({ k: 'trip', in: Math.round((trip.until - now) / 1000), t: c ? '🚂 Vlak dorazil!' : '🚂 Your train has arrived!', b: c ? 'Jsi v regionu ' + nm + '. Všechno tu vyrábí ×10 víc — pojď stavět!' : 'You reached ' + nm + '. Everything here produces ×10 more — come and build!' });
    }
    const cap = window.FLBoom ? window.FLBoom.offCap() : 4 * 3600;
    items.push({ k: 'cap', in: Math.round(cap), t: c ? '⛽ Vlak přestal vydělávat' : '⛽ Your train stopped earning', b: c ? 'Sklady jsou plné. Vyber zisk a vylepši vagony, ať to jede dál.' : 'The stores are full. Collect your earnings and upgrade, so it keeps going.' });
    items.push({ k: 'daily', in: 22 * 3600, t: c ? '🎁 Denní odměny čekají' : '🎁 Daily rewards are waiting', b: c ? 'Nové denní mise a série přihlášení. Nenech ji spadnout!' : 'New daily missions and your login streak. Do not let it drop!' });
    items.push({ k: 'miss', in: 3 * 86400, t: c ? '❄️ Kotel chladne…' : '❄️ The boiler is getting cold…', b: c ? 'Tvoje posádka čeká, veliteli. Vrať se a vezmi si offline zisk.' : 'Your crew is waiting, Commander. Come back for your offline earnings.' });
    return items;
  }
  let lastSent = 0;
  function sendPlan(leaving) {
    if (!on()) return;
    const t = Date.now(); if (leaving && t - lastSent < 3000) return; lastSent = t;
    server('stoker_push_plan', { p_id: id(), p_items: leaving ? plan() : [] }, leaving);
  }
  document.addEventListener('visibilitychange', () => sendPlan(document.visibilityState === 'hidden'));
  window.addEventListener('pagehide', () => sendPlan(true));

  /* ---------- screens ---------- */
  function homeHTML() {
    return '<button class="x-btn close" data-action="modal-close">✕</button><div class="text-center"><h2>🔔 NOTIFICATIONS</h2>' +
      '<p class="sub">On iPhone, notifications only work when the game is on your home screen. Add it first, open it from the home screen, then switch notifications on here.</p>' +
      '<button class="btn wide green" data-action="app-install">📲 ADD TO HOME SCREEN</button><button class="btn wide" style="margin-top:10px" data-action="modal-close">LATER</button></div>';
  }
  function askHTML() {
    return '<button class="x-btn close" data-action="modal-close">✕</button><div class="text-center"><h2>🔔 SHALL WE TELL YOU?</h2>' +
      '<p class="sub">Your train is on its way. Switch on notifications and we will let you know the moment it arrives — and when your stores are full.</p>' +
      '<button class="btn wide green" data-action="push-on">🔔 YES, NOTIFY ME</button><button class="btn wide ghost" style="margin-top:10px" data-action="modal-close">NOT NOW</button></div>';
  }
  /* offer it once, at the best moment: right after the first journey starts (or after 20 minutes of play) */
  let acc = 0;
  FL.hooks.tick.push(dt => {
    acc += dt; if (acc < 3) return; acc = 0;
    const m = S().meta; if (!m || !P() || P().asked || on() || !supported() || FL.ui.modal || (FL.ui.battle && !FL.ui.battle.over)) return;
    if (!(m.tut && m.tut.done)) return;
    const travelling = m.region && m.region.trip && m.region.trip.until > Date.now() + 120000;
    if (!travelling && (m.playSec || 0) < 1200) return;
    if (needsHome() && !(m.appAsked)) return;   // iPhone: the home-screen tip comes first
    P().asked = 1; FL.save(); FL.openModal('push', needsHome() ? homeHTML : askHTML);
  });
  FL.hooks.boot.push(() => { const m = S().meta; if (m) m.push = Object.assign({ on: 0, asked: 0 }, m.push || {}); });

  Object.assign(FL.ACTIONS, {
    'push-on': enable,
    'push-off': disable,
    'push-toggle': () => (on() ? disable() : enable()),
  });
  window.FLPush = { on, supported, enable, disable, plan };
})();
