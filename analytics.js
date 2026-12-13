'use strict';
/* EMBERAIL — Google Analytics 4 with a cookie consent bar.
   Consent Mode v2: until the visitor says yes, Analytics stores no cookies and sends only cookieless pings;
   advertising storage is always off. The choice is kept in localStorage 'emberail.consent' ('yes' / 'no')
   and can be changed any time (privacy page, or window.EMBGA.ask()).
   window.EMBGA.event(name, params) sends a game event; it does nothing on local development hosts. */
(function () {
  const ID = 'G-W7SMNPDTQW', KEY = 'emberail.consent';
  const on = location.protocol === 'https:';
  const get = () => { try { return localStorage.getItem(KEY); } catch (e) { return null; } };
  const set = v => { try { localStorage.setItem(KEY, v); } catch (e) { /* storage off */ } };
  const cs = () => { let l = null; try { l = localStorage.getItem('frostline.lang'); } catch (e) { /* ignore */ } return l ? l === 'cs' : /^(cs|sk)/i.test(navigator.language || ''); };

  window.dataLayer = window.dataLayer || [];
  function gtag() { window.dataLayer.push(arguments); }
  window.gtag = window.gtag || gtag;
  const choice = get();
  gtag('consent', 'default', { ad_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied', analytics_storage: choice === 'yes' ? 'granted' : 'denied', wait_for_update: 500 });
  gtag('set', 'ads_data_redaction', true);
  gtag('js', new Date());
  const page = /\/play(\.html)?$/.test(location.pathname) ? 'game' : /obchodni|privacy/.test(location.pathname) ? 'legal' : 'landing';
  gtag('config', ID, { page_title: document.title, content_group: page, allow_google_signals: false, allow_ad_personalization_signals: false });
  if (on) { const s = document.createElement('script'); s.async = true; s.src = 'https://www.googletagmanager.com/gtag/js?id=' + ID; document.head.appendChild(s); }

  function decide(v) {
    set(v);
    gtag('consent', 'update', { analytics_storage: v === 'yes' ? 'granted' : 'denied' });
    if (v === 'yes') gtag('event', 'consent_given');
    const b = document.getElementById('emb-consent'); if (b) b.remove();
  }
  function bar() {
    if (document.getElementById('emb-consent')) return;
    const c = cs(), el = document.createElement('div');
    el.id = 'emb-consent'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', c ? 'Souhlas s cookies' : 'Cookie consent');
    el.innerHTML = '<p>' + (c ? '🍪 Abychom hru mohli zlepšovat, rádi bychom měřili návštěvnost přes Google Analytics (analytické cookies). Reklamní cookies nepoužíváme. <a href="privacy.html">Více</a>'
      : '🍪 To make the game better we would like to measure visits with Google Analytics (analytics cookies). No advertising cookies. <a href="privacy.html">More</a>') + '</p>' +
      '<div><button type="button" data-v="no">' + (c ? 'Odmítnout' : 'Decline') + '</button><button type="button" data-v="yes" class="yes">' + (c ? 'Přijmout' : 'Accept') + '</button></div>';
    el.addEventListener('click', e => { const b = e.target.closest('button[data-v]'); if (b) { e.stopPropagation(); decide(b.dataset.v); } });
    document.body.appendChild(el);
  }
  const css = document.createElement('style');
  css.textContent = '#emb-consent{position:fixed;left:10px;right:10px;bottom:calc(var(--nav-full,0px) + 10px);z-index:9999;max-width:620px;margin:0 auto;padding:12px 14px;border-radius:14px;' +
    'background:rgba(9,20,48,.97);border:1.5px solid #3a5aa0;box-shadow:0 10px 30px rgba(0,0,0,.5);color:#d4e1ff;font:14px/1.45 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;display:flex;flex-wrap:wrap;gap:10px;align-items:center}' +
    '#emb-consent p{margin:0;flex:1 1 260px}#emb-consent a{color:#7fe9ff}#emb-consent div{display:flex;gap:8px;flex:0 0 auto}' +
    '#emb-consent button{font:600 14px system-ui,-apple-system,sans-serif;padding:9px 16px;border-radius:10px;border:1.5px solid #5a78b8;background:transparent;color:#fff;cursor:pointer}' +
    '#emb-consent button.yes{background:#2fbf6a;border-color:#2fbf6a;color:#052a16}';
  document.head.appendChild(css);
  const start = () => { if (!get()) setTimeout(bar, page === 'game' ? 2500 : 800); };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();

  window.EMBGA = {
    event(name, params) { if (on) gtag('event', name, params || {}); },
    ask() { try { localStorage.removeItem(KEY); } catch (e) { /* ignore */ } bar(); },
    choice: get,
  };
})();
