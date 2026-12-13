'use strict';
/* EMBERAIL — the game as an app on the phone's home screen.
   Registers the service worker (offline + instant start) and offers "add to home screen":
   Android/Chrome gets the real install prompt, iPhone/Safari gets the two-tap instructions. */
(function () {
  const FL = window.FL; if (!FL) return;
  const { toast } = FL;
  if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
  let deferred = null;
  window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); deferred = e; });
  window.addEventListener('appinstalled', () => { deferred = null; const m = FL.S && FL.S.meta; if (m) m.appInstalled = 1; toast('📲 Emberail is on your home screen!', 'good'); });
  const standalone = () => (window.matchMedia && matchMedia('(display-mode: standalone)').matches) || navigator.standalone === true;
  const ios = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  function guideHTML() {
    const st = a => '<div class="app-steps">' + a.map((t, k) => '<div><b>' + (k + 1) + '</b><span>' + t + '</span></div>').join('') + '</div>';
    const steps = ios ? st(['In Safari tap the Share button ⬆️', 'Choose “Add to Home Screen” ➕', 'Tap “Add” — done!']) : st(['Open the browser menu ⋮', 'Choose “Install app” or “Add to Home screen”', 'Confirm — done!']);
    return '<button class="x-btn close" data-action="modal-close">✕</button><div class="text-center"><h2>📲 THE GAME AS AN APP</h2><p class="sub">Put Emberail on your home screen: full screen, starts in a second, works even without signal.</p>' + (deferred ? '<button class="btn wide green" data-action="app-prompt">📲 INSTALL NOW</button>' : steps) +
      '<button class="btn wide" style="margin-top:12px" data-action="modal-close">GOT IT</button></div>';
  }
  async function install() {
    if (standalone()) return toast('📲 You are already playing the app', 'good');
    if (deferred) { deferred.prompt(); try { await deferred.userChoice; } catch (e) { /* ignore */ } deferred = null; return; }
    FL.openModal('app', guideHTML);
  }
  /* suggest it once, after a while of playing, when nothing else is open */
  let acc = 0;
  FL.hooks.tick.push(dt => {
    acc += dt; if (acc < 5) return; acc = 0;
    const m = FL.S && FL.S.meta; if (!m || m.appAsked || standalone()) return;
    if ((m.playSec || 0) < 180 || FL.ui.modal || (FL.ui.battle && !FL.ui.battle.over)) return;   // also for players who never finish the tutorial
    m.appAsked = 1; FL.openModal('app', guideHTML); FL.save();   // the real install prompt needs a tap, so the window offers the button
  });
  FL.ACTIONS['app-install'] = install;
  FL.ACTIONS['app-prompt'] = async () => { if (!deferred) return FL.closeModal(); FL.closeModal(); deferred.prompt(); try { await deferred.userChoice; } catch (e) { /* ignore */ } deferred = null; };
  window.FLApp = { standalone, install };
})();
