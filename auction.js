'use strict';
/* THE LAST STOKER — Black Market & Auction House.
   New lots every 6 hours: whole wagons, forged gear, old-world parts, blueprints, specialists, hero shards.
   Classic bidding (rivals bid back, last-minute bids extend the clock) or Buy Now; you can list your own goods.
   Every sale pays a tax (10% by default) and every price must stay inside the item's market band.
   Other bidders and buyers are simulated — there is no server behind this build. The catalog can be edited from the Admin tab. */
(function () {
  const FL = window.FL, X = window.FLMeta; if (!FL || !X) return;
  const { D, $, now, fmt, toast, rand } = FL;
  const S = () => FL.S, A = () => S().meta.auc;
  const ROT = 6 * 3600000, BAND = [0.5, 2];
  const SELLERS = ['King_of_Frost', 'IronNadia', 'Volkov', 'Babushka99', 'Kolya_Diesel', 'Aurora', 'Wolfsbane', 'Captain_Zima', 'Mad_Stoker', 'SnowLeopard'];
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  function rng(seed) { let a = seed >>> 0; return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

  const BP = {
    boiler: { n: 'Blueprint: Insulated Boiler', ico: '📜', d: 'Permanent: coal burn −3% per copy (max 5).', k: 'coal', v: -0.03 },
    hydro: { n: 'Blueprint: Hydro Racks', ico: '📜', d: 'Permanent: Food +4% per copy (max 5).', k: 'food', v: 0.04 },
    smelter: { n: 'Blueprint: Arc Smelter', ico: '📜', d: 'Permanent: Steel +4% per copy (max 5).', k: 'steel', v: 0.04 },
    scope: { n: 'Blueprint: Ballistic Tables', ico: '📜', d: 'Permanent: squad damage +4% per copy (max 5).', k: 'atk', v: 0.04 },
  };
  const SPEC = {
    smith: { n: 'Master Smith', ico: '⚒️', d: 'Specialist: Steel production +30%. Joins your crew for good.', k: 'steel', v: 1.3 },
    agro: { n: 'Agronomist', ico: '🌱', d: 'Specialist: Food production +25%.', k: 'food', v: 1.25 },
    stoker: { n: 'Veteran Stoker', ico: '🔥', d: 'Specialist: coal burn −10%.', k: 'coal', v: 0.9 },
    sergeant: { n: 'Drill Sergeant', ico: '🎖️', d: 'Specialist: squad damage +10%.', k: 'atk', v: 1.1 },
  };
  X.mults.push(k => {
    const a = S().meta && A(); if (!a) return 1; let m = 1;
    Object.keys(BP).forEach(id => { if (BP[id].k === k && a.bp[id]) m *= 1 + BP[id].v * a.bp[id]; });
    Object.keys(SPEC).forEach(id => { if (SPEC[id].k === k && a.spec[id]) m *= SPEC[id].v; });
    return m;
  });

  /* ---------- items: describe, price, deliver ---------- */
  const GEAR_REF = [30, 80, 200, 500, 1200];
  function info(it) {
    if (it.kind === 'wagon') { const d = D.WAGONS[it.type]; return { name: d.name + ' · Lv ' + it.level, ico: d.icon, cat: 'Wagon', desc: 'A finished wagon, uncoupled and ready. Needs Locomotive Lv ' + Math.ceil(it.level / 2) + ' to pull it.', ref: Math.round((30 * it.level + 4 * it.level * it.level) * (d.power >= 300 ? 1.5 : 1)) }; }
    if (it.kind === 'gear') { const g = D.GEAR.types[it.type], t = D.GEAR.tiers[it.tier]; return { name: t.name + ' ' + g.name, ico: g.icon, cat: 'Gear', desc: '+' + g.vals[it.tier] + '% ' + g.stat + ' for the hero who wears it.' + (it.tier === 4 ? ' ⚒️ Maker\'s mark: forged by ' + FL.escHTML(it.by || 'an unknown smith') + '.' : ''), ref: GEAR_REF[it.tier] }; }
    if (it.kind === 'parts') { const p = window.FLWorld.PARTS[it.part]; return { name: it.n + '× ' + p.n, ico: p.ico, cat: 'Parts', desc: p.d, ref: it.n * 12 }; }
    if (it.kind === 'bp') { const b = BP[it.id]; return { name: b.n, ico: b.ico, cat: 'Blueprint', desc: b.d, ref: 350 }; }
    if (it.kind === 'spec') { const s = SPEC[it.id]; return { name: s.n, ico: s.ico, cat: 'Specialist', desc: s.d, ref: 600 }; }
    if (it.kind === 'shards') { const h = FL.HERO[it.hero]; return { name: it.n + '× ' + h.name + ' shards', ico: '🔷', cat: 'Shards', desc: 'Hero shards for ' + h.name + ' the ' + h.title + '.', ref: it.n * 6 }; }
    return { name: '?', ico: '📦', cat: '?', desc: '', ref: 100 };
  }
  function blocked(it) {
    const s = S();
    if (it.kind === 'wagon') {
      if (FL.wLvl('engine') < Math.ceil(it.level / 2)) return 'Needs Locomotive Lv ' + Math.ceil(it.level / 2);
      const d = D.WAGONS[it.type], own = s.wagons.find(w => w.type === it.type);
      if (own && !d.repeat && own.level >= it.level) return 'Your ' + d.name + ' is already Lv ' + own.level;
    }
    if (it.kind === 'bp' && (A().bp[it.id] || 0) >= 5) return 'Already at 5 copies';
    if (it.kind === 'spec' && A().spec[it.id]) return 'Already in your crew';
    return '';
  }
  function deliver(it) {
    const s = S();
    if (it.kind === 'wagon') { const d = D.WAGONS[it.type], own = s.wagons.find(w => w.type === it.type); if (own && !d.repeat) own.level = Math.max(own.level, it.level); else s.wagons.push({ type: it.type, level: it.level }); }
    else if (it.kind === 'gear') { const k = it.type + ':' + it.tier; s.gear.inv[k] = (s.gear.inv[k] || 0) + 1; if (it.tier === 4 && window.FLBastion) { window.FLBastion.addMark(it.type, it.by || 'an unknown smith', false); s.meta.bas.t4[it.type] = (s.meta.bas.t4[it.type] || 0) + 1; } }
    else if (it.kind === 'parts') { const o = {}; o[it.part] = it.n; window.FLWorld.addParts(o); }
    else if (it.kind === 'bp') A().bp[it.id] = (A().bp[it.id] || 0) + 1;
    else if (it.kind === 'spec') A().spec[it.id] = 1;
    else if (it.kind === 'shards') { const id = s.heroes[it.hero] ? it.hero : Object.keys(s.heroes)[0]; s.heroes[id].shards += it.n; }
    FL.renderHeroBar(); FL.afterChange();
  }

  /* ---------- rotation ---------- */
  function makeLot(it, r, start0, custom, price) {
    const i = info(it), ref = price || i.ref, start = Math.max(1, Math.round(ref * (custom ? 0.6 : 0.5 + r() * 0.25)));
    return { id: Math.floor(r() * 1e9).toString(36), item: it, ref, start, buy: Math.round(ref * (1.35 + r() * 0.25)), bid: 0, bids: 0, top: null, mine: 0, nextRival: 0, done: null,
      cap: Math.round(ref * (0.8 + r() * 0.55)), seller: custom ? 'Stoker HQ' : SELLERS[Math.floor(r() * SELLERS.length)], opensAt: start0, endsAt: start0 + ROT * (0.62 + r() * 0.38), custom: !!custom };
  }
  function rotate(force) {
    const a = A(), key = Math.floor(now() / ROT);
    if (!force && a.key === key && a.lots.length) return;
    // bids on unfinished lots come back
    a.lots.forEach(l => { if (!l.done && l.top === 'me' && l.mine) { S().res.gems += l.mine; } });
    const r = rng(key * 7919 + (force ? Math.floor(now() / 1000) : 0)), t0 = force ? now() - ROT * 0.05 : key * ROT, eng = FL.wLvl('engine'), lots = [];
    const wtypes = ['greenhouse', 'workshop', 'dredger', 'ranch', 'turret', 'barracks', 'lab', 'medbay', 'artillery', 'vault', 'restaurant', 'gym'];
    const P = Object.keys(window.FLWorld.PARTS), H = D.HEROES.map(h => h.id), G = Object.keys(D.GEAR.types);
    const pickOf = l => l[Math.floor(r() * l.length)];
    [0, 1].forEach(() => lots.push(makeLot({ kind: 'wagon', type: pickOf(wtypes), level: Math.max(3, Math.min(D.MAX_WAGON, eng + 1 + Math.floor(r() * 7))) }, r, t0)));
    [0, 1].forEach(() => lots.push(makeLot({ kind: 'gear', type: pickOf(G), tier: 1 + Math.floor(r() * r() * 4), by: pickOf(['Volkov', 'IronMaggie', 'Halla', 'OldPete', 'Kestrel', 'Bjorn', 'Runa']) }, r, t0)));
    [0, 1].forEach(() => lots.push(makeLot({ kind: 'parts', part: pickOf(P), n: 4 + Math.floor(r() * 9) }, r, t0)));
    lots.push(makeLot({ kind: 'bp', id: pickOf(Object.keys(BP)) }, r, t0));
    lots.push(makeLot({ kind: 'spec', id: pickOf(Object.keys(SPEC)) }, r, t0));
    lots.push(makeLot({ kind: 'shards', hero: pickOf(H), n: 10 + Math.floor(r() * 21) }, r, t0));
    a.custom.forEach(c => lots.push(makeLot(c.item, r, t0, true, c.price)));
    a.key = key; a.lots = lots; a.rotAt = force ? now() : key * ROT;
    if (window.FLLive) window.FLLive.broadcast('The Black Market just restocked: ' + lots.length + ' fresh lots, including a ' + info(lots[0].item).name + '. Bring gems.', 'event');
  }
  const nextRot = () => (Math.floor(now() / ROT) + 1) * ROT;
  const price = l => Math.max(l.start, l.bid);
  const nextBid = l => (l.bids ? Math.max(l.bid + 1, Math.ceil(l.bid * 1.05)) : l.start);

  function tickLots() {
    const a = A(), t = now(); rotate(false);
    a.lots.forEach(l => {
      if (l.done) return;
      if (t >= l.endsAt) {
        if (l.top === 'me') { l.done = 'me'; a.spent += l.mine; a.taxPaid += 0; deliver(l.item); toast('⚖️ Auction won: ' + info(l.item).name + ' for 💎 ' + fmt(l.mine), 'good'); FL.emit('sfx:unlock'); if (window.FLLive) window.FLLive.broadcast('Sold! ' + (S().meta.name || 'The Commander') + ' takes the ' + info(l.item).name + ' at the Black Market.', 'you'); }
        else l.done = 'sim';
        return;
      }
      const f = Math.min(1, (t - l.opensAt) / (l.endsAt - l.opensAt));
      if (l.top !== 'me') {
        const target = Math.round(l.start + (l.cap * 0.92 - l.start) * f * f);
        if (target > price(l) * 1.02) { l.bid = target; l.bids = Math.max(l.bids + 1, Math.round(2 + f * 9)); l.top = 'sim'; }
      } else if (l.mine < l.cap && t > l.nextRival) {
        const nb = Math.min(l.cap + 1, Math.max(l.mine + 1, Math.round(l.mine * rand(1.05, 1.12))));
        S().res.gems += l.mine; l.mine = 0; l.bid = nb; l.bids++; l.top = 'sim';
        if (l.endsAt - t < 60000) l.endsAt = t + 60000;
        toast('⚖️ Outbid on ' + info(l.item).name + ' — now 💎 ' + fmt(nb) + '. Your gems are back.', 'bad'); FL.emit('sfx:alarm');
      }
    });
    // my listings: simulated buyers
    a.listed = a.listed.filter(m => {
      if (t >= m.sellAt && m.sellAt <= m.endsAt) {
        const net = Math.floor(m.price * (1 - a.tax)), tax = m.price - net; a.taxPaid += tax; a.earned += net;
        S().meta.live.mail.push({ id: t + Math.floor(Math.random() * 999), from: 'Auction House', text: 'Sold: ' + m.name + ' for 💎 ' + m.price + ' (tax ' + Math.round(a.tax * 100) + '% = ' + tax + ').', gems: net });
        toast('⚖️ Your ' + m.name + ' sold for 💎 ' + m.price + ' — collect ' + net + ' in the mailbox', 'good'); FL.emit('sfx:claim'); return false;
      }
      if (t >= m.endsAt) { deliver(m.item); toast('⚖️ No buyer for ' + m.name + ' — it was returned to you'); return false; }
      return true;
    });
  }

  /* ---------- actions ---------- */
  function bid(id) {
    const l = A().lots.find(x => x.id === id); if (!l || l.done) return;
    const why = blocked(l.item); if (why) return toast(why, 'bad');
    if (l.top === 'me') return toast('You already hold the top bid');
    const n = nextBid(l); if (S().res.gems < n) return FL.deny({ gems: n });
    FL.pay({ gems: n }); l.mine = n; l.bid = n; l.bids++; l.top = 'me';
    const left = l.endsAt - now(); if (left < 60000) l.endsAt = now() + 60000;
    l.nextRival = now() + (left < 120000 ? rand(5, 20) : rand(15, 70)) * 1000;
    toast('⚖️ Top bid: 💎 ' + fmt(n) + ' on ' + info(l.item).name, 'good'); FL.emit('sfx:claim'); FL.afterChange(); X.refreshHub();
  }
  function buyNow(id) {
    const l = A().lots.find(x => x.id === id); if (!l || l.done) return;
    const why = blocked(l.item); if (why) return toast(why, 'bad');
    const cost = l.buy - (l.top === 'me' ? l.mine : 0); if (S().res.gems < cost) return FL.deny({ gems: cost });
    FL.pay({ gems: cost }); l.mine = 0; l.done = 'bought'; A().spent += l.buy; deliver(l.item);
    toast('⚖️ Bought: ' + info(l.item).name + ' for 💎 ' + fmt(l.buy), 'good'); FL.emit('sfx:unlock'); X.refreshHub();
  }
  function sellables() {
    const s = S(), out = [], P = window.FLWorld.PARTS;
    s.wagons.forEach((w, i) => { if (i > 0 && w.level >= 3) out.push({ key: 'w' + i, item: { kind: 'wagon', type: w.type, level: w.level }, idx: i }); });
    Object.keys(s.gear.inv).forEach(k => { if (s.gear.inv[k] > 0) { const p = k.split(':'); out.push({ key: 'g' + k, item: { kind: 'gear', type: p[0], tier: +p[1], by: +p[1] === 4 ? (s.meta.name || 'Commander') : undefined }, count: s.gear.inv[k] }); } });
    Object.keys(P).forEach(k => { if ((s.meta.world.parts[k] || 0) >= 5) out.push({ key: 'p' + k, item: { kind: 'parts', part: k, n: 5 }, count: s.meta.world.parts[k] }); });
    return out;
  }
  function list(key) {
    const a = A(), s = S(), x = sellables().find(v => v.key === key); if (!x) return;
    if (a.listed.length >= 5) return toast('You can run 5 listings at a time', 'bad');
    const i = info(x.item), p = Math.round(i.ref * a.pct / 100);
    if (x.item.kind === 'wagon') {
      const w = s.wagons[x.idx]; if (!w) return;
      if (w.type === 'greenhouse' && !FL.wLvl('ranch')) return toast('That is your only food source — build a Livestock Car first', 'bad');
      FL.ACTIONS['zoom-out']({ dataset: {} }); s.wagons.splice(x.idx, 1); if (!FL.wLvl(w.type)) delete s.assign[w.type];
    } else if (x.item.kind === 'gear') s.gear.inv[x.item.type + ':' + x.item.tier]--;
    else s.meta.world.parts[x.item.part] -= 5;
    const dur = a.dur * 3600000;
    a.listed.push({ id: now(), item: x.item, name: i.name, ico: i.ico, ref: i.ref, price: p, endsAt: now() + dur, sellAt: now() + rand(60, 420) * 1000 * Math.pow(p / i.ref, 3) });
    toast('⚖️ Listed: ' + i.name + ' for 💎 ' + p + ' (' + a.dur + 'h)', 'good'); FL.renderHeroBar(); FL.afterChange(); X.refreshHub();
  }
  function unlist(id) { const a = A(), i = a.listed.findIndex(m => String(m.id) === id); if (i < 0) return; const m = a.listed.splice(i, 1)[0]; deliver(m.item); toast('Listing cancelled — ' + m.name + ' returned'); X.refreshHub(); }

  /* ---------- UI ---------- */
  const tleft = t => { const ms = t - now(); return '<span class="cd' + (ms < 300000 ? ' hot' : '') + '" data-until="' + t + '"></span>'; };
  function lotHTML(l) {
    const i = info(l.item), why = blocked(l.item), mine = l.top === 'me', closed = !!l.done;
    return '<div class="lot' + (mine ? ' mine' : '') + (closed ? ' closed' : '') + (l.custom ? ' hq' : '') + '"><div class="lot-ico">' + i.ico + '</div><div class="lot-main"><div class="lot-cat">' + i.cat.toUpperCase() + ' · seller ' + esc(l.seller) + '</div><b>' + i.name + '</b><div class="h-note">' + i.desc + '</div>' +
      '<div class="lot-price"><span>' + (l.bids ? 'Top bid' : 'Opens at') + ' <b>💎 ' + fmt(price(l)) + '</b></span><span class="h-note">' + l.bids + ' bid' + (l.bids === 1 ? '' : 's') + ' · market value 💎 ' + fmt(l.ref) + '</span></div></div>' +
      '<div class="lot-side">' + (closed ? '<span class="chip">' + (l.done === 'sim' ? 'SOLD to another bidder' : l.done === 'me' ? '✔ YOU WON' : '✔ BOUGHT') + '</span>' :
        '<span class="chip">⏱ ' + tleft(l.endsAt) + '</span>' + (why ? '<span class="chip lackt">🔒 ' + why + '</span>' :
          (mine ? '<span class="chip" style="border-color:#2fd866;color:#b8ffcf">✔ You lead · 💎 ' + fmt(l.mine) + '</span>' : '<button class="btn sm green" data-action="auc-bid" data-id="' + l.id + '">BID 💎 ' + fmt(nextBid(l)) + '</button>') +
          '<button class="btn sm" data-action="auc-buy" data-id="' + l.id + '">BUY NOW 💎 ' + fmt(l.buy) + '</button>')) + '</div></div>';
  }
  function aucHTML() {
    const a = A(), tab = a.tab || 'browse';
    const subs = [['browse', 'Lots (' + a.lots.filter(l => !l.done).length + ')'], ['mine', 'My bids (' + a.lots.filter(l => l.top === 'me' && !l.done).length + ')'], ['sell', 'Sell (' + a.listed.length + '/5)']];
    let h = '<div class="hub-sum">⚖️ <b>Black Market & Auction House.</b> New lots every 6 hours · next restock in <b>' + tleft(nextRot()) + '</b>. Bid, or Buy Now if you cannot wait. Sales pay a <b>' + Math.round(a.tax * 100) + '% tax</b>; prices must stay between 50% and 200% of market value.</div>' +
      '<div class="sub-tabs">' + subs.map(s => '<button class="sub-tab ' + (s[0] === tab ? 'on' : '') + '" data-action="auc-tab" data-v="' + s[0] + '">' + s[1] + '</button>').join('') + '</div>';
    if (tab === 'browse') {
      const cats = ['All', 'Wagon', 'Gear', 'Parts', 'Blueprint', 'Specialist', 'Shards'], f = a.filter || 'All';
      h += '<div class="adm-line">' + cats.map(c => '<button class="live-chip' + (c === f ? ' on' : '') + '" data-action="auc-filter" data-v="' + c + '">' + c + '</button>').join('') + '</div>' +
        a.lots.filter(l => f === 'All' || info(l.item).cat === f).sort((x, y) => (x.done ? 1 : 0) - (y.done ? 1 : 0) || x.endsAt - y.endsAt).map(lotHTML).join('');
    } else if (tab === 'mine') {
      const m = a.lots.filter(l => l.top === 'me' || l.done === 'me' || l.done === 'bought');
      h += (m.length ? m.map(lotHTML).join('') : '<div class="h-note" style="padding:8px 2px">No bids yet. Gems you bid are held until you are outbid or win.</div>') +
        '<div class="h-note" style="margin-top:8px">Spent at auction: 💎 ' + fmt(a.spent) + ' · earned from sales: 💎 ' + fmt(a.earned) + ' · tax paid: 💎 ' + fmt(a.taxPaid) + '</div>';
    } else {
      h += '<div class="adm-line"><span class="h-note">Asking price</span><button class="btn sm ghost" data-action="auc-pct" data-d="-10">−</button><span class="chip"><b>' + a.pct + '%</b> of market value</span><button class="btn sm ghost" data-action="auc-pct" data-d="10">+</button>' +
        '<span class="h-note">Duration</span>' + [12, 24].map(d => '<button class="live-chip' + (a.dur === d ? ' on' : '') + '" data-action="auc-dur" data-v="' + d + '">' + d + ' h</button>').join('') + '<span class="h-note">Cheaper sells faster. You receive the price minus ' + Math.round(a.tax * 100) + '% tax, by mail.</span></div>';
      h += '<div class="h-sec">MY LISTINGS</div>' + (a.listed.length ? a.listed.map(m => '<div class="lot mine"><div class="lot-ico">' + m.ico + '</div><div class="lot-main"><b>' + m.name + '</b><div class="lot-price"><span>Asking <b>💎 ' + fmt(m.price) + '</b></span><span class="h-note">you get 💎 ' + fmt(Math.floor(m.price * (1 - a.tax))) + ' · market value 💎 ' + fmt(m.ref) + '</span></div></div><div class="lot-side"><span class="chip">⏱ ' + tleft(m.endsAt) + '</span><button class="btn sm ghost" data-action="auc-unlist" data-id="' + m.id + '">CANCEL</button></div></div>').join('') : '<div class="h-note" style="padding:6px 2px">Nothing listed.</div>');
      const sl = sellables();
      h += '<div class="h-sec">WHAT YOU CAN SELL — wagons Lv 3+, forged gear, parts in bundles of 5</div>' + (sl.length ? sl.map(x => { const i = info(x.item); return '<div class="lot"><div class="lot-ico">' + i.ico + '</div><div class="lot-main"><div class="lot-cat">' + i.cat.toUpperCase() + (x.count ? ' · you own ' + x.count : '') + '</div><b>' + i.name + '</b><div class="h-note">Market value 💎 ' + fmt(i.ref) + ' · band 💎 ' + fmt(Math.round(i.ref * BAND[0])) + ' – ' + fmt(Math.round(i.ref * BAND[1])) + '</div></div><div class="lot-side"><button class="btn sm green" data-action="auc-list" data-k="' + x.key + '">LIST FOR 💎 ' + fmt(Math.round(i.ref * a.pct / 100)) + '</button></div></div>'; }).join('') : '<div class="h-note" style="padding:6px 2px">Nothing to sell yet — forge gear, scavenge parts or grow a wagon to Lv 3.</div>');
    }
    return h;
  }
  const aucBadge = () => (S().meta && A() ? A().lots.filter(l => l.top === 'me' && !l.done && l.endsAt - now() < 300000).length : 0);

  /* ---------- admin: catalog control ---------- */
  function presets() {
    const out = [];
    ['greenhouse', 'workshop', 'dredger', 'ranch', 'brig', 'turret', 'barracks', 'lab', 'medbay', 'artillery', 'vault', 'reactor', 'restaurant', 'gym', 'casino', 'spa', 'cinema'].forEach(t => out.push(['wagon:' + t, 'Wagon — ' + D.WAGONS[t].name + ' (uses level)']));
    Object.keys(D.GEAR.types).forEach(t => D.GEAR.tiers.forEach((tr, i) => out.push(['gear:' + t + ':' + i, 'Gear — ' + tr.name + ' ' + D.GEAR.types[t].name])));
    Object.keys(window.FLWorld.PARTS).forEach(p => out.push(['parts:' + p, 'Parts — 10× ' + window.FLWorld.PARTS[p].n]));
    Object.keys(BP).forEach(b => out.push(['bp:' + b, BP[b].n])); Object.keys(SPEC).forEach(b => out.push(['spec:' + b, 'Specialist — ' + SPEC[b].n]));
    D.HEROES.forEach(hh => out.push(['shards:' + hh.id, 'Shards — 30× ' + hh.name]));
    return out;
  }
  function parsePreset(v, lv) {
    const p = v.split(':');
    if (p[0] === 'wagon') return { kind: 'wagon', type: p[1], level: Math.max(1, Math.min(D.MAX_WAGON, lv || 10)) };
    if (p[0] === 'gear') return { kind: 'gear', type: p[1], tier: +p[2] };
    if (p[0] === 'parts') return { kind: 'parts', part: p[1], n: 10 };
    if (p[0] === 'bp') return { kind: 'bp', id: p[1] }; if (p[0] === 'spec') return { kind: 'spec', id: p[1] };
    return { kind: 'shards', hero: p[1], n: 30 };
  }
  function adminExtra() {
    const a = A(), ad = a.adm;
    return '<div class="h-sec">⚖️ AUCTION HOUSE — CATALOG CONTROL</div><div class="adm-line"><span class="chip">Sales tax <b>' + Math.round(a.tax * 100) + '%</b></span><button class="btn sm ghost" data-action="auc-tax" data-d="-0.05">−5%</button><button class="btn sm ghost" data-action="auc-tax" data-d="0.05">+5%</button>' +
      '<button class="btn sm" data-action="auc-force">🔄 FORCE NEW ROTATION NOW</button><span class="h-note">Next automatic restock in ' + tleft(nextRot()) + ' · tax collected 💎 ' + fmt(a.taxPaid) + '</span></div>' +
      '<div class="adm-line"><select id="adm-auc-item" class="name-input">' + presets().map(p => '<option value="' + p[0] + '"' + (ad.item === p[0] ? ' selected' : '') + '>' + p[1] + '</option>').join('') + '</select>' +
      '<input id="adm-auc-lv" class="name-input" style="flex:0 0 90px;min-width:0" type="number" min="1" max="30" value="' + ad.lv + '" title="Wagon level">' +
      '<input id="adm-auc-price" class="name-input" style="flex:0 0 120px;min-width:0" type="number" min="0" value="' + (ad.price || '') + '" placeholder="💎 price (auto)">' +
      '<button class="btn sm green" data-action="auc-add">ADD LOT</button></div>' +
      (a.custom.length ? a.custom.map((c, i) => { const inf = info(c.item); return '<div class="live-row"><span class="lv-ico">' + inf.ico + '</span><div class="flex-1 min-w-0"><b>' + inf.name + '</b><div class="h-note">Market value 💎 ' + fmt(c.price || inf.ref) + ' · appears in every rotation as a Stoker HQ lot</div></div><button class="btn sm ghost" data-action="auc-del" data-i="' + i + '">REMOVE</button></div>'; }).join('') : '<div class="h-note" style="padding:2px">No custom lots. Add one and it joins the current rotation at once.</div>');
  }

  FL.hooks.boot.push(() => {
    const m = S().meta; if (!m) return;
    m.auc = Object.assign({ key: -1, lots: [], listed: [], custom: [], bp: {}, spec: {}, tax: 0.1, pct: 100, dur: 12, spent: 0, earned: 0, taxPaid: 0, tab: 'browse', filter: 'All', adm: { item: 'wagon:greenhouse', lv: 15, price: 0 } }, m.auc || {});
    window.FLAdminExtra = (window.FLAdminExtra || []).concat([adminExtra]);
  });
  let acc = 0;
  FL.hooks.hud.push(() => { if (!S().meta || !A() || !S().meta.live || !window.FLWorld) return; if (++acc % 4 === 0 || !A().lots.length) tickLots(); });
  document.addEventListener('change', e => {
    if (!S().meta || !A()) return; const ad = A().adm;
    if (e.target.id === 'adm-auc-item') ad.item = e.target.value; else if (e.target.id === 'adm-auc-lv') ad.lv = Math.max(1, Math.min(30, +e.target.value || 10)); else if (e.target.id === 'adm-auc-price') ad.price = Math.max(0, +e.target.value || 0); else return;
    e.target.blur(); X.refreshHub();
  });

  X.TABS.splice(2, 0, { id: 'auction', icon: '⚖️', name: 'Auction', html: aucHTML, badge: () => 0, hide: () => true }); /* auction retired from the UI; owned bonuses stay */
  Object.assign(FL.ACTIONS, {
    'auction-open': () => X.openHub('auction'), 'auc-bid': el => bid(el.dataset.id), 'auc-buy': el => buyNow(el.dataset.id),
    'auc-tab': el => { A().tab = el.dataset.v; X.refreshHub(); }, 'auc-filter': el => { A().filter = el.dataset.v; X.refreshHub(); },
    'auc-pct': el => { A().pct = Math.max(BAND[0] * 100, Math.min(BAND[1] * 100, A().pct + (+el.dataset.d))); X.refreshHub(); },
    'auc-dur': el => { A().dur = +el.dataset.v; X.refreshHub(); }, 'auc-list': el => list(el.dataset.k), 'auc-unlist': el => unlist(el.dataset.id),
    'auc-tax': el => { A().tax = Math.max(0, Math.min(0.3, Math.round((A().tax + (+el.dataset.d)) * 100) / 100)); FL.save(); X.refreshHub(); },
    'auc-force': () => { rotate(true); toast('🔄 Auction restocked', 'good'); FL.save(); X.refreshHub(); },
    'auc-add': () => { const a = A(), it = parsePreset(a.adm.item, a.adm.lv), c = { item: it, price: a.adm.price || 0 }; a.custom.push(c); a.lots.unshift(makeLot(it, Math.random, now(), true, c.price || 0)); toast('⚖️ Lot added: ' + info(it).name, 'good'); FL.save(); X.refreshHub(); },
    'auc-del': el => { A().custom.splice(+el.dataset.i, 1); FL.save(); X.refreshHub(); },
  });
})();
