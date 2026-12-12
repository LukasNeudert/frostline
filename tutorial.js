'use strict';
/* THE LAST STOKER — first-session guide and progressive feature unlocks.
   A small coach bubble walks a new commander through the core loop; the bigger systems
   (map, tech, overview, codex, clan) appear one by one instead of all at once. Old saves skip all of it. */
(function () {
  const FL = window.FL; if (!FL) return;
  const $ = FL.$, S = () => FL.S, T = () => S().meta.tut;
  const STEPS = [
    { on: 'upgrade', text: 'Welcome aboard, Commander! Tap the <b>Greenhouse</b> wagon and press <b>UPGRADE</b> — more food for the crew.' },
    { on: 'sfx:claim', sel: '.live-chip[data-action="quest-claim"]', text: 'Quest complete. Tap the golden <b>📋 Claim</b> chip at the top for gems.' },
    { on: 'raidWin', sel: '#raid-btn', text: 'Raiders on the line! Press <b>EXPEDITION / RAID</b> and win a battle. Tap glowing portraits to fire Ultimates.' },
    { on: 'chest', sel: '.live-chip[data-action="chest"]', text: 'Free supplies arrive on a timer. Tap the <b>🎁 Chest</b> chip at the top when it is ready.' },
    { on: 'build', text: 'Grow the train: tap <b>+ ADD WAGON</b> behind the last car and build something new.' },
    { on: 'heroLevel', sel: '#navbar [data-action="nav-soldiers"]', text: 'Battles make your soldiers stronger. Open <b>SOLDIERS</b> below and press <b>LEVEL UP</b>.' },
  ];
  const FEATS = [ /* everything lives in the bottom bar now — no unlock gates */
  ];
  let box = null, shownStep = -2, glow = null;

  FL.hooks.boot.push(() => {
    const m = S().meta; if (!m) return;
    if (!m.tut) {
      const veteran = S().stage > 1 || S().wagons.length > 3 || S().seenIntro;
      m.tut = { step: veteran ? STEPS.length : 0, done: veteran, un: {} };
      if (veteran) FEATS.forEach(f => { m.tut.un[f.k] = 1; });
    }
    box = document.createElement('div'); box.id = 'coach'; document.getElementById('game').appendChild(box);
    const orig = FL.ACTIONS['quest-claim'];
    FL.ACTIONS['quest-claim'] = function () { const q = S().quest, before = JSON.stringify(q), r = orig.apply(this, arguments); if (JSON.stringify(S().quest) !== before) FL.emit('sfx:claim'); return r; };
    FL.ACTIONS['tut-skip'] = () => { T().step = STEPS.length; T().done = true; FL.save(); render(); };
    render(); gates(true);
  });
  FL.hooks.emit.push(type => {
    const t = S().meta && T(); if (!t || t.done) return;
    const st = STEPS[t.step]; if (!st || st.on !== type) return;
    t.step++;
    if (t.step >= STEPS.length) {
      t.done = true; FL.gain({ gems: 150 });
      FL.toast('🎖️ Training complete — +150 💎. The rails are yours, Commander.', 'good');
    }
    FL.save(); setTimeout(render, 400);
  });
  FL.hooks.hud.push(() => { gates(false); aim(); });

  function render() {
    const t = T(); if (!box) return;
    document.body.classList.toggle('newbie', !t.done);
    if (t.done) { box.className = ''; unglow(); shownStep = -1; return; }
    if (shownStep === t.step) return;
    shownStep = t.step;
    box.innerHTML = '<span class="coach-n">' + (t.step + 1) + ' / ' + STEPS.length + '</span><span class="coach-t">' + STEPS[t.step].text + '</span><button data-action="tut-skip">Skip</button>';
    box.className = 'on'; aim();
  }
  function unglow() { if (glow) glow.classList.remove('tut-glow'); glow = null; }
  function aim() {
    const t = T(); if (!t || t.done) return;
    const st = STEPS[t.step], el = st && st.sel ? $(st.sel) : null;
    if (el === glow) return;
    unglow(); if (el) { el.classList.add('tut-glow'); glow = el; }
  }
  function gates(silent) {
    const t = S().meta && T(); if (!t) return;
    FEATS.forEach(f => {
      let open = !!t.un[f.k];
      if (!open && f.ok(S())) {
        open = true; t.un[f.k] = 1;
        if (!silent) { FL.toast('🔓 New feature: ' + f.name + ' — ' + f.hint, 'good'); FL.addChat('SYSTEM', 'Unlocked: ' + f.name + '.', 'sys'); FL.emit('sfx:unlock'); }
      }
      document.querySelectorAll(f.sel).forEach(el => { el.classList.toggle('feat-locked', !open); if (open && !silent && !el.dataset.seenNew && t.un[f.k] === 1) { /* first reveal pulse */ } });
    });
  }
})();
