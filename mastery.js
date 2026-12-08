'use strict';
/* FROSTLINE: LAST BASTION — hero mastery.
   - Awakening: six ranks per hero, paid with Core Crystals and shards
   - Talents: three branches of ten nodes for every hero (30 nodes each)
   - Relics: found in the Descent and the Metro, levelled with Core Crystals, worn by heroes
   - Teams: three saved squads, swapped with one click (the reserve squad fights twin guardians in the Descent) */
(function () {
  const FL = window.FL, X = window.FLMeta; if (!FL || !X) return;
  const { D, HERO, $, now, fmt, toast, pick } = FL;
  const S = () => FL.S, H = () => S().meta.hx;
  const cry = () => (window.FLEnd ? window.FLEnd.cry() : 0), spend = n => !!window.FLEnd && window.FLEnd.spendCry(n);
  const me = () => S().meta.name || 'Commander';
  const say = t => { if (window.FLLive) window.FLLive.broadcast(t, 'you'); };

  /* ======================= AWAKENING ======================= */
  const AWK_MAX = 6, AWK_NAMES = ['—', 'Stirred', 'Roused', 'Kindled', 'Ascendant', 'Unbound', 'Mythic'];
  const awk = id => (H().awk[id] || 0);
  const awkCost = r => ({ cry: 40 * (r + 1) * (r + 1), shards: 30 * (r + 1), lvl: Math.min(50, 10 * (r + 1)) });

  /* ======================= TALENTS ======================= */
  const BR = [
    { k: 'a', n: 'Assault', ico: '⚔️', col: '#ff8a7a', per: 'This hero: +4% power per node', cap: 'Capstone: another +10% power' },
    { k: 'b', n: 'Bulwark', ico: '🛡️', col: '#7fe9ff', per: 'This hero +2% power · whole squad +1% HP per node while this hero fights', cap: 'Capstone: squad +5% HP' },
    { k: 'c', n: 'Logistics', ico: '🚂', col: '#7dffa8', per: 'Whole train: +0.6% Food and Steel per node', cap: 'Capstone: +3% Food and Steel' },
  ];
  const tal = id => (H().tal[id] || (H().tal[id] = { a: 0, b: 0, c: 0 }));
  const talUsed = id => { const t = tal(id); return t.a + t.b + t.c; };
  const talTotal = id => Math.min(30, Math.floor(S().heroes[id].level / 3) + 3 * awk(id));

  /* ======================= RELICS ======================= */
  const RAR = [['Uncommon', '#3ddc84'], ['Rare', '#4aa8ff'], ['Epic', '#b678ff'], ['Legendary', '#ffc93c']];
  const KIND = { pow: 'wearer power', food: 'Food output', steel: 'Steel output', coal: 'Coal burn', gems: 'Gem income', ins: 'Frost Run insulation', all: 'power, Food and Steel' };
  const RELICS = [
    { id: 'tags', n: 'Sergeant\'s Dog Tags', ico: '🎖️', rar: 0, k: 'pow', v: 6 }, { id: 'whet', n: 'Whetstone of the North', ico: '🗡️', rar: 0, k: 'pow', v: 7 },
    { id: 'seed', n: 'Seed Vault Key', ico: '🗝️', rar: 1, k: 'food', v: 4 }, { id: 'ingot', n: 'Pre-War Ingot', ico: '🔩', rar: 1, k: 'steel', v: 4 },
    { id: 'flask', n: 'Everwarm Flask', ico: '♨️', rar: 1, k: 'coal', v: 3 }, { id: 'helm', n: 'Icebreaker\'s Helm', ico: '🪖', rar: 1, k: 'pow', v: 10 },
    { id: 'lens', n: 'Prospector Lens', ico: '🔍', rar: 2, k: 'gems', v: 3 }, { id: 'coil', n: 'Tesla Coil Core', ico: '⚡', rar: 2, k: 'pow', v: 14 },
    { id: 'pelt', n: 'Mammoth Pelt', ico: '❄️', rar: 2, k: 'ins', v: 6 }, { id: 'crown', n: 'Crown of the Last King', ico: '👑', rar: 3, k: 'pow', v: 20 },
    { id: 'heart', n: 'Heart of the Glacier', ico: '🧊', rar: 3, k: 'ins', v: 10 }, { id: 'star', n: 'Fallen Star Shard', ico: '⭐', rar: 3, k: 'all', v: 3 },
  ];
  const RMAX = 20, R = id => RELICS.find(r => r.id === id);
  const rVal = r => R(r.id).v * (1 + 0.15 * (r.lv - 1));
  const rCost = r => 15 * r.lv * (R(r.id).rar + 1);
  const slots = id => 1 + (awk(id) >= 3 ? 1 : 0);
  const worn = id => (H().eq[id] || []).map(u => H().relics.find(r => r.uid === u)).filter(Boolean);
  const wearer = uid => Object.keys(H().eq).find(id => (H().eq[id] || []).indexOf(uid) >= 0);
  const allWorn = () => Object.keys(H().eq).filter(id => S().heroes[id]).reduce((a, id) => a.concat(worn(id)), []);
  function dropRelic(maxRar) {
    const pool = RELICS.filter(r => r.rar <= maxRar), top = pool.filter(r => r.rar === maxRar), d = Math.random() < 0.45 && top.length ? pick(top) : pick(pool);
    H().relics.push({ uid: now() + '' + Math.floor(Math.random() * 999), id: d.id, lv: 1 });
    return d.n;
  }
  const sumRel = k => allWorn().reduce((a, r) => a + (R(r.id).k === k || (R(r.id).k === 'all' && (k === 'food' || k === 'steel')) ? rVal(r) : 0), 0);

  /* ======================= EFFECTS ======================= */
  X.heroKs.push(id => {
    const h = S().meta && H(); if (!h || !S().heroes[id]) return 1;
    const t = h.tal[id] || { a: 0, b: 0, c: 0 }, rel = worn(id).reduce((a, r) => a + (R(r.id).k === 'pow' || R(r.id).k === 'all' ? rVal(r) : 0), 0);
    return (1 + 0.2 * (h.awk[id] || 0)) * (1 + 0.04 * t.a + 0.02 * t.b + (t.a >= 10 ? 0.1 : 0)) * (1 + rel / 100);
  });
  X.mults.push(k => {
    const h = S().meta && H(); if (!h) return 1;
    if (k === 'food' || k === 'steel') { let n = 0; Object.keys(h.tal).forEach(id => { if (S().heroes[id]) n += h.tal[id].c * 0.006 + (h.tal[id].c >= 10 ? 0.03 : 0); }); return (1 + n) * (1 + sumRel(k) / 100); }
    if (k === 'coal') return Math.max(0.6, 1 - sumRel('coal') / 100);
    if (k === 'gems') return 1 + sumRel('gems') / 100;
    if (k === 'ins') return 1 + sumRel('ins') / 100;
    return 1;
  });
  X.battleMods.push(st => {
    const h = S().meta && H(); if (!h) return null;
    const ids = st.ids || S().squad; let n = 0; ids.forEach(id => { const t = h.tal[id]; if (t) n += t.b * 0.01 + (t.b >= 10 ? 0.05 : 0); });
    return n ? { hp: 1 + n } : null;
  });

  /* ======================= SCREENS ======================= */
  const sel = () => (S().heroes[FL.ui.hxSel] ? FL.ui.hxSel : (FL.ui.hxSel = S().squad[0] || Object.keys(S().heroes)[0]));
  const picker = () => '<div class="hx-pick">' + Object.keys(S().heroes).map(id => '<button class="roster-item rar-' + HERO[id].rarity + (id === sel() ? ' sel' : '') + '" data-action="hx-sel" data-id="' + id + '" title="' + HERO[id].name + '"><canvas width="128" height="128" data-portrait="' + id + '"></canvas><em>' + (awk(id) ? '⚡' + awk(id) + ' ' : '') + talUsed(id) + '/' + talTotal(id) + '</em></button>').join('') + '</div>';
  function heroHTML() {
    const id = sel(), h = HERO[id], st = S().heroes[id], r = awk(id), c = awkCost(r), max = r >= AWK_MAX, t = tal(id), free = talTotal(id) - talUsed(id);
    const ok = !max && st.level >= c.lvl && st.shards >= c.shards && cry() >= c.cry;
    let s = picker() + '<div class="end-hero"><div class="eh-num"><b>⚡ ' + r + '</b><small>/ ' + AWK_MAX + ' · ' + AWK_NAMES[r] + '</small></div><div class="flex-1 min-w-0"><b>' + h.name.toUpperCase() + ' THE ' + h.title.toUpperCase() + '</b><div class="h-note">Power <b>' + fmt(FL.heroPower(id)) + '</b> · Level ' + st.level + ' · every Awakening rank: +20% power and +3 talent points. Rank 3 opens a second relic slot.</div>' +
      (max ? '<div class="h-note"><b>Fully awakened.</b></div>' : '<div class="h-note">Next rank needs: <span class="' + (st.level >= c.lvl ? '' : 'lackt') + '">Level ' + c.lvl + '</span> · <span class="' + (st.shards >= c.shards ? '' : 'lackt') + '">🔷 ' + st.shards + ' / ' + c.shards + '</span> · <span class="' + (cry() >= c.cry ? '' : 'lackt') + '">✨ ' + fmt(cry()) + ' / ' + c.cry + '</span></div>') + '</div>' +
      (max ? '<span class="chip gold">MYTHIC</span>' : '<button class="btn ' + (ok ? 'green' : 'ghost off') + '" data-action="hx-awaken">⚡ AWAKEN</button>') + '</div>';
    s += '<div class="h-sec">⭐ TALENTS · ' + free + ' point' + (free === 1 ? '' : 's') + ' free · ' + talUsed(id) + ' / 30 spent · 1 point every 3 hero levels, +3 per Awakening</div><div class="tal-grid">' + BR.map(b => {
      const n = t[b.k];
      return '<div class="tal-col" style="--tc:' + b.col + '"><div class="tal-head">' + b.ico + ' <b>' + b.n + '</b> <span>' + n + ' / 10</span></div><div class="tal-pips">' + Array.from({ length: 10 }, (_, i) => '<i class="' + (i < n ? 'on' : '') + (i === 9 ? ' cap' : '') + '"></i>').join('') + '</div><div class="h-note">' + b.per + '.</div><div class="h-note">' + b.cap + '.</div>' +
        '<button class="btn sm wide ' + (n < 10 && free > 0 ? 'green' : 'ghost off') + '" data-action="hx-tal" data-k="' + b.k + '">' + (n >= 10 ? 'MASTERED' : '+ LEARN NODE ' + (n + 1)) + '</button></div>';
    }).join('') + '</div><div class="flex items-center gap-2" style="margin-top:6px"><span class="h-note flex-1">Changed your mind? A full reset returns every point of this hero.</span><button class="btn sm ' + (talUsed(id) ? '' : 'ghost off') + '" data-action="hx-respec">RESET · 💎 100</button></div>';
    const w = worn(id);
    s += '<div class="h-sec">🧩 RELICS WORN · ' + w.length + ' / ' + slots(id) + ' slot' + (slots(id) > 1 ? 's' : '') + '</div>' + (w.length ? w.map(x => relicRow(x, id)).join('') : '<div class="h-note" style="padding:4px 2px">Nothing equipped. Open the Relics tab to hand this hero one.</div>');
    return s;
  }
  function relicRow(x, forHero) {
    const d = R(x.id), wr = wearer(x.uid), max = x.lv >= RMAX, c = rCost(x), id = sel(), canEq = !wr && worn(id).length < slots(id);
    return '<div class="live-row" style="border-color:' + RAR[d.rar][1] + '"><span class="lv-ico">' + d.ico + '</span><div class="flex-1 min-w-0"><b style="color:' + RAR[d.rar][1] + '">' + d.n + ' · Lv ' + x.lv + '</b><div class="h-note">' + RAR[d.rar][0] + ' · ' + (d.k === 'coal' ? '−' : '+') + rVal(x).toFixed(1) + '% ' + KIND[d.k] + (wr ? ' · worn by <b>' + HERO[wr].name + '</b>' : ' · in the reliquary') + '</div></div>' +
      (max ? '<span class="chip">MAX</span>' : '<button class="btn sm ' + (cry() >= c ? '' : 'ghost off') + '" data-action="hx-rel-up" data-u="' + x.uid + '">⬆️ ✨ ' + c + '</button>') +
      (wr ? '<button class="btn sm ghost" data-action="hx-rel-off" data-u="' + x.uid + '">TAKE OFF</button>' : '<button class="btn sm ' + (canEq ? 'green' : 'ghost off') + '" data-action="hx-rel-on" data-u="' + x.uid + '">GIVE TO ' + HERO[id].name.toUpperCase() + '</button>' + (forHero ? '' : '<button class="btn sm ghost" data-action="hx-rel-melt" data-u="' + x.uid + '" title="Break it down for Core Crystals">MELT ✨ ' + Math.round(20 * (d.rar + 1) + rCostSum(x) / 2) + '</button>')) + '</div>';
  }
  const rCostSum = x => { let n = 0; for (let l = 1; l < x.lv; l++) n += 15 * l * (R(x.id).rar + 1); return n; };
  function relicsHTML() {
    const list = H().relics.slice().sort((a, b) => R(b.id).rar - R(a.id).rar || b.lv - a.lv);
    return picker() + '<div class="hub-sum">🧩 <b>Relics</b> drop from twin guardians in the Descent (every 50th floor) and from the Tunnel Mother at the end of a Metro line. Level them with Core Crystals. Selected hero: <b>' + HERO[sel()].name + '</b> (' + worn(sel()).length + ' / ' + slots(sel()) + ' slots used) · ✨ <b>' + fmt(cry()) + '</b></div>' +
      '<div class="live-row"><span class="lv-ico">🧰</span><div class="flex-1 min-w-0"><b>Reliquary Crate</b><div class="h-note">One random relic — mostly Uncommon and Rare, sometimes better.</div></div><button class="btn sm ' + (cry() >= 300 ? 'green' : 'ghost off') + '" data-action="hx-rel-buy">OPEN · ✨ 300</button></div>' +
      '<div class="h-sec">YOUR RELICS · ' + list.length + '</div>' + (list.length ? list.map(x => relicRow(x)).join('') : '<div class="h-note" style="padding:4px 2px">No relics yet.</div>') +
      '<div class="h-sec">RELIC CODEX</div><div class="inv-shards">' + RELICS.map(d => '<span class="chip" style="border-color:' + RAR[d.rar][1] + '" title="' + (d.k === 'coal' ? '−' : '+') + d.v + '% ' + KIND[d.k] + ' at Lv 1">' + d.ico + ' ' + d.n + '</span>').join(' ') + '</div>';
  }
  const teamPower = ids => ids.filter(id => S().heroes[id]).reduce((a, id) => a + FL.heroPower(id), 0);
  function teamsHTML() {
    const h = H(), cur = S().squad;
    return '<div class="hub-sum">👥 <b>Three saved squads.</b> Save the squad you are fielding into a slot and deploy it again with one click — one for raids, one for the Descent, one for the Frost roads. In twin-guardian fights the game fields your main squad first and the strongest remaining heroes second.</div>' +
      '<div class="live-row on"><span class="lv-ico">⚔️</span><div class="flex-1 min-w-0"><b>Fielded now · ⚔️ ' + fmt(teamPower(cur)) + '</b><div class="team-faces">' + cur.map(id => '<span class="roster-item rar-' + HERO[id].rarity + '"><canvas width="64" height="64" data-portrait="' + id + '"></canvas></span>').join('') + '</div></div></div>' +
      [0, 1, 2].map(i => { const t = (h.teams[i] || []).filter(id => S().heroes[id]), same = t.length && t.join() === cur.join();
        return '<div class="live-row"><span class="lv-ico"><b>' + ['A', 'B', 'C'][i] + '</b></span><div class="flex-1 min-w-0"><b>Team ' + ['A', 'B', 'C'][i] + (t.length ? ' · ⚔️ ' + fmt(teamPower(t)) : ' · empty') + '</b><div class="team-faces">' + t.map(id => '<span class="roster-item rar-' + HERO[id].rarity + '"><canvas width="64" height="64" data-portrait="' + id + '"></canvas></span>').join('') + '</div></div>' +
          '<button class="btn sm" data-action="hx-team-save" data-i="' + i + '">SAVE CURRENT</button><button class="btn sm ' + (t.length && !same ? 'green' : 'ghost off') + '" data-action="hx-team-use" data-i="' + i + '">' + (same ? 'IN THE FIELD' : 'DEPLOY') + '</button></div>'; }).join('');
  }
  const SUBS = [['hero', '⚡ Awakening & Talents'], ['relics', '🧩 Relics'], ['teams', '👥 Teams']];
  function html() {
    const sub = FL.ui.hxTab || 'hero';
    return '<div class="sub-tabs">' + SUBS.map(s => '<button class="sub-tab ' + (s[0] === sub ? 'on' : '') + '" data-action="hx-tab" data-v="' + s[0] + '">' + s[1] + '</button>').join('') + '</div>' + (sub === 'relics' ? relicsHTML() : sub === 'teams' ? teamsHTML() : heroHTML());
  }
  const badge = () => { const h = S().meta && H(); if (!h) return 0; return Object.keys(S().heroes).some(id => talTotal(id) - talUsed(id) > 0) ? 1 : 0; };

  FL.hooks.boot.push(() => {
    const m = S().meta; if (!m) return;
    m.hx = Object.assign({ awk: {}, tal: {}, relics: [], eq: {}, teams: [[], [], []] }, m.hx || {});
  });
  X.TABS.push({ id: 'mastery', icon: '⚡', name: 'Mastery', html, badge, hide: () => S().stage < 3 && !Object.keys(H().awk).length });
  const done = () => { FL.renderHeroBar(); FL.afterChange(); X.refreshHub(); };
  const rel = u => H().relics.find(r => r.uid === u);
  Object.assign(FL.ACTIONS, {
    'mastery-open': () => X.openHub('mastery'),
    'hx-tab': el => { FL.ui.hxTab = el.dataset.v; X.refreshHub(); },
    'hx-sel': el => { FL.ui.hxSel = el.dataset.id; X.refreshHub(); },
    'hx-awaken': () => { const id = sel(), st = S().heroes[id], r = awk(id), c = awkCost(r); if (r >= AWK_MAX) return;
      if (st.level < c.lvl) return toast(HERO[id].name + ' must reach Level ' + c.lvl + ' first', 'bad'); if (st.shards < c.shards) return toast('Not enough shards for ' + HERO[id].name + ' (' + st.shards + ' / ' + c.shards + ')', 'bad'); if (!spend(c.cry)) return;
      st.shards -= c.shards; H().awk[id] = r + 1; toast('⚡ ' + HERO[id].name + ' awakened to rank ' + (r + 1) + ' — ' + AWK_NAMES[r + 1] + '! +20% power, +3 talent points', 'good'); FL.emit('awaken'); FL.emit('sfx:unlock'); FL.shake(true);
      if (r + 1 >= 3) say('Something woke up aboard ' + me() + '\'s train. They say ' + HERO[id].name + ' is ' + AWK_NAMES[r + 1].toLowerCase() + ' now.'); done(); },
    'hx-tal': el => { const id = sel(), t = tal(id), k = el.dataset.k; if (t[k] >= 10) return; if (talTotal(id) - talUsed(id) <= 0) return toast('No free talent points — level ' + HERO[id].name + ' up or awaken them', 'bad'); t[k]++; FL.emit('talent'); FL.emit('sfx:claim'); if (t[k] === 10) toast('⭐ ' + BR.find(b => b.k === k).n + ' mastered by ' + HERO[id].name + '!', 'good'); done(); },
    'hx-respec': () => { const id = sel(); if (!talUsed(id)) return; const c = { gems: 100 }; if (!FL.canAfford(c)) return FL.deny(c); FL.pay(c); H().tal[id] = { a: 0, b: 0, c: 0 }; toast('Talents of ' + HERO[id].name + ' reset', 'good'); done(); },
    'hx-rel-buy': () => { if (!spend(300)) return; const r = Math.random(), n = dropRelic(r < 0.04 ? 3 : r < 0.2 ? 2 : r < 0.6 ? 1 : 0); toast('🧩 Reliquary Crate: ' + n, 'good'); FL.emit('sfx:unlock'); done(); },
    'hx-rel-up': el => { const x = rel(el.dataset.u); if (!x || x.lv >= RMAX) return; if (!spend(rCost(x))) return; x.lv++; FL.emit('sfx:claim'); done(); },
    'hx-rel-on': el => { const x = rel(el.dataset.u), id = sel(); if (!x || wearer(x.uid)) return; if (worn(id).length >= slots(id)) return toast(HERO[id].name + ' has no free relic slot' + (awk(id) < 3 ? ' — Awakening rank 3 opens a second one' : ''), 'bad'); (H().eq[id] = (H().eq[id] || []).filter(u => rel(u))).push(x.uid); done(); },
    'hx-rel-off': el => { const w = wearer(el.dataset.u); if (!w) return; H().eq[w] = H().eq[w].filter(u => u !== el.dataset.u); done(); },
    'hx-rel-melt': el => { const x = rel(el.dataset.u); if (!x || wearer(x.uid)) return; const n = Math.round(20 * (R(x.id).rar + 1) + rCostSum(x) / 2); H().relics = H().relics.filter(r => r.uid !== x.uid); window.FLEnd.addCry(n); toast('Relic melted down: +' + n + ' ✨', 'good'); done(); },
    'hx-team-save': el => { H().teams[+el.dataset.i] = S().squad.slice(); toast('Team ' + ['A', 'B', 'C'][+el.dataset.i] + ' saved', 'good'); FL.save(); X.refreshHub(); },
    'hx-team-use': el => { const t = (H().teams[+el.dataset.i] || []).filter(id => S().heroes[id]); if (!t.length) return; S().squad = t.slice(); toast('Team ' + ['A', 'B', 'C'][+el.dataset.i] + ' deployed', 'good'); done(); },
  });
  window.FLHero = { dropRelic, awk, RELICS };
})();
