'use strict';
/* THE LAST STOKER — the simple shell.
   A bottom bar with five clear places: Train, Drills, Soldiers, Regions and More.
   The main screen keeps only the resources, a row of small chips (goal, quest, chest, boosts, events) and the train. */
(function () {
  const FL = window.FL, X = window.FLMeta; if (!FL || !X) return;
  const { $, fmt, toast } = FL;
  const S = () => FL.S;

  /* ---------- bottom bar ---------- */
  const TABS = [
    ['nav-train', '<img class="nb-loco" src="assets/loco.webp" alt="">', 'Train'], ['drills-open', '⛏️', 'Drills'], ['nav-soldiers', '⚔️', 'Soldiers'], ['reg-open', '🗺️', 'Regions'], ['km-open', '<img class="nb-emb" src="assets/clan/e0.webp" alt="">', 'Clan'], ['nav-more', '☰', 'More'],
  ];
  function buildBar() {
    if ($('#navbar')) return;
    const nb = document.createElement('nav'); nb.id = 'navbar';
    nb.innerHTML = TABS.map(t => '<button data-action="' + t[0] + '"><span class="nb-ico">' + t[1] + '</span><span class="nb-t">' + t[2] + '</span><i class="nb-dot"></i></button>').join('');
    /* no tab switching in the middle of a battle */
    nb.addEventListener('click', e => { if (FL.ui.locked || (FL.ui.battle && !FL.ui.battle.over)) { e.stopPropagation(); e.preventDefault(); } }, true);
    $('#game').appendChild(nb); FL.paint(nb);
  }
  const heroCanUp = () => S().squad.some(id => { const st = S().heroes[id]; return st && st.level < FL.D.MAX_HERO && FL.canAfford(FL.heroCost(st.level)); });
  function dots() {
    const nb = $('#navbar'); if (!nb) return;
    const set = (a, on) => { const b = nb.querySelector('[data-action="' + a + '"] .nb-dot'); if (b) b.classList.toggle('on', !!on); };
    set('drills-open', window.FLDrills && window.FLDrills.canUp());
    set('nav-soldiers', heroCanUp());
    set('reg-open', document.querySelector('.reg-chip.ready'));
    const cur = FL.ui.modal === 'drills' ? 'drills-open' : FL.ui.modal === 'soldiers' ? 'nav-soldiers' : (FL.ui.modal === 'regions' || FL.ui.modal === 'reg-confirm') ? 'reg-open' : (FL.ui.modal === 'more' || FL.ui.modal === 'hub') ? 'nav-more' : !FL.ui.modal ? 'nav-train' : '';
    nb.querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.action === cur));
  }

  /* ---------- soldiers ---------- */
  function soldiersHTML() {
    const s = S(), r = s.meta.route || {}, autoOk = s.stage >= 4 || (r.runs || 0) > 0;
    let h = '<button class="x-btn close" data-action="modal-close">✕</button><h2>⚔️ SOLDIERS</h2>' +
      '<p class="sub">Level up your squad and send it on expeditions. Victories bring steel, gems and new heroes.</p>' +
      '<div class="sol-top"><button class="btn red" data-action="raid-open">⚔️ EXPEDITION · STAGE ' + s.stage + '</button>' +
      (autoOk ? '<button class="btn sm ' + (r.auto ? 'green' : 'ghost') + '" data-action="auto-raid">AUTO ' + (r.auto ? 'ON' : 'OFF') + '</button>' : '<span class="h-note">Auto from stage 4</span>') + '</div><div class="sol-list">';
    const pick = FL.ui.solPick && s.heroes[FL.ui.solPick] && !s.squad.includes(FL.ui.solPick) ? FL.ui.solPick : null;
    const row = (id, slot) => {
      const hh = FL.HERO[id], st = s.heroes[id]; if (!hh || !st) return '';
      const max = st.level >= FL.D.MAX_HERO, c = FL.heroCost(st.level), ok = !max && FL.canAfford(c);
      let btn;
      if (pick && slot != null) btn = '<button class="btn sm red" data-action="sol-in" data-slot="' + slot + '">↔ SWAP HERE</button>';
      else btn = (max ? '<span class="chip gold">MAX</span>' : '<button class="btn sm ' + (ok ? 'green' : 'ghost off') + '" data-action="sol-level" data-id="' + id + '">LEVEL UP<br><small>🍖 ' + fmt(c.food) + ' · 🔩 ' + fmt(c.steel) + '</small></button>') +
        (slot == null ? '<button class="btn sm ' + (pick === id ? 'gold' : 'ghost') + '" data-action="sol-pick" data-id="' + id + '">TO SQUAD</button>' : '');
      return '<div class="sol-row rar-' + hh.rarity + (pick === id ? ' picked' : '') + '"><button class="sol-ava" data-action="hero" data-id="' + id + '"><canvas width="96" height="96" data-portrait="' + id + '"></canvas></button>' +
        '<div class="flex-1 min-w-0"><b>' + hh.name + '</b><div class="h-note">Lv ' + st.level + ' · ' + '★'.repeat(st.stars) + ' · ⚔️ ' + fmt(FL.heroPower(id)) + '</div></div><div class="sol-btns">' + btn + '</div></div>';
    };
    h += '<div class="h-sec">SQUAD · these ' + s.squad.length + ' fight</div>';
    if (pick) h += '<div class="h-note sol-hint">Pick who ' + FL.HERO[pick].name + ' replaces · <button class="link" data-action="sol-pick" data-id="">cancel</button></div>';
    s.squad.forEach((id, i) => { h += row(id, i); });
    const bench = Object.keys(s.heroes).filter(id => !s.squad.includes(id) && FL.HERO[id]).sort((a, b) => FL.heroPower(b) - FL.heroPower(a));
    h += '</div><div class="h-sec">RESERVE · ' + bench.length + ' more heroes</div><div class="sol-list">';
    if (!bench.length) h += '<div class="h-note">New heroes from crates and boss fights show up here.</div>';
    bench.forEach(id => { h += row(id, null); });
    return h + '</div><button class="btn wide" data-action="recruit-open">📦 RECRUIT NEW HEROES · 💎 ' + FL.D.GACHA.single + '</button>' +
      '<div class="h-note" style="margin-top:6px">Tap a portrait for details, gear and stars.</div>';
  }

  /* ---------- more ---------- */
  function moreHTML() {
    const tiles = [
      ['km-open', '🛡️', 'Clan', 'Friends, boss and chat'], ['work-open', '⭐', 'Star Workshop', 'Endless upgrades'], ['vip-open', '🛒', 'Shop & VIP', 'Boosts and multipliers'],
      ['ev-open', '🎪', 'Weekly Event', 'Tickets and rewards'], ['tech-open', '🔬', 'Research', 'Permanent upgrades'],
      ['level-open', '🎖️', 'Commander Level', 'XP and rewards'], ['badges-open', '🏅', 'Badges', 'Hundreds to collect'],
      ['board-open', '🏆', 'Leaderboards', 'Real players'], ['invite-open', '🤝', 'Invite Friends', 'Gifts for both of you'],
      ['codex-open', '🏆', 'Codex', 'Achievements and collection'], ['more-hub', '🎖', 'Survival Pass', '30 days of rewards', 'pass'],
      ['overview-open', '📋', 'Train Overview', 'The whole economy'], ['more-hub', '🎒', 'Backpack', 'Your items', 'inventory'],
      ['end-open', '⛏️', 'Descent', 'A thousand floors deep'],
      window.FLAccount && window.FLAccount.signedIn() ? ['acct-open', '☁️', 'Account', 'Saved in the cloud'] : ['acct-open', '☁️', 'Account', 'Sign in or save progress'],
      ['profile-open', '👤', 'Profile', 'Name, legends, codes'], ['code-open', '🎁', 'Enter a code', 'From a friend or a gift'], ['rp-open', '🐞', 'Report a problem', 'Something wrong? Tell us'], ['mute', '🔊', 'Sound', 'On / off'],
      ['push-toggle', window.FLPush && window.FLPush.on() ? '🔔' : '🔕', 'Notifications', window.FLPush && window.FLPush.on() ? 'On — tap to turn off' : 'Know when the train arrives'],
    ].concat(window.FLApp && window.FLApp.standalone() ? [] : [['app-install', '📲', 'Add to phone', 'Play it as an app']]).concat(window.FLMeta && window.FLMeta.TABS.some(t => t.id === 'admin' && !t.hide()) ? [['admin-open', '🛠', 'Admin', 'Players, money, problems']] : []);
    return '<button class="x-btn close" data-action="modal-close">✕</button><h2>☰ MORE</h2><div class="more-grid">' +
      tiles.map(t => '<button class="more-tile" data-action="' + t[0] + '"' + (t[4] ? ' data-v="' + t[4] + '"' : '') + '><span class="mt-ico">' + t[1] + '</span><b>' + t[2] + '</b><small>' + t[3] + '</small></button>').join('') + '</div>';
  }

  /* ---------- small chips on the main screen: daily quest and supply chest ---------- */
  window.FLBarChips = [() => {
    if (!S().meta) return '';
    const q = FL.currentQuest(), done = S().quest.progress >= q.target, left = S().chestAt - Date.now();
    let h = '';
    h += left <= 0 ? '<button class="live-chip ready" data-action="chest">🎁 Chest!</button>' : '<button class="live-chip" data-action="chest">🎁 <span class="cd" data-until="' + S().chestAt + '"></span></button>';
    if (!(S().meta.tut && S().meta.tut.done) || done) h += done ? '<button class="live-chip ready" data-action="quest-claim">📋 Claim 💎 ' + (q.reward.gems || 0) + '</button>' : '<span class="live-chip">📋 ' + q.text + ' ' + S().quest.progress + '/' + q.target + '</span>';
    return h;
  }].concat(window.FLBarChips || []);

  FL.hooks.boot.push(() => { buildBar(); document.body.classList.add('shell'); });
  let acc = 0;
  FL.hooks.tick.push(dt => {
    acc += dt; if (acc < 0.5) return; acc = 0;
    if (S().meta) { S().morale = 100; dots(); }
    if (FL.ui.modal === 'soldiers') FL.refreshModal();
  });
  Object.assign(FL.ACTIONS, {
    'nav-train': () => { if (FL.ui.modal && !FL.ui.locked) FL.closeModal(); if (FL.ui.zoom != null && FL.ACTIONS['zoom-out']) FL.ACTIONS['zoom-out']({ dataset: {} }); },
    'nav-soldiers': () => { FL.ui.solPick = null; FL.openModal('soldiers', soldiersHTML); },
    'nav-more': () => FL.openModal('more', moreHTML),
    'more-hub': el => X.openHub(el.dataset.v),
    'sol-pick': el => { FL.ui.solPick = el.dataset.id && FL.ui.solPick !== el.dataset.id ? el.dataset.id : null; FL.refreshModal(); },
    'sol-in': el => { const id = FL.ui.solPick; if (!id) return; FL.ui.heroSel = id; FL.ACTIONS['hero-deploy']({ dataset: { slot: el.dataset.slot } }); FL.ui.solPick = null; FL.refreshModal(); },
    'sol-level': el => { FL.ui.heroSel = el.dataset.id; FL.ACTIONS['hero-level']({ dataset: {} }); },
  });
})();
