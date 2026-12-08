'use strict';
/* FROSTLINE: LAST BASTION — the guide.
   The first time a screen of the later systems is opened it shows a short card: what this is, and what to do first.
   When a new part of the hub unlocks during play, the player is told once. */
(function () {
  const FL = window.FL, X = window.FLMeta; if (!FL || !X) return;
  const S = () => FL.S, G = () => S().meta.guide;
  const SUB = { end: ['endTab', 'core'], mastery: ['hxTab', 'hero'], frontier: ['frTab', 'metro'], bastion: ['basTab', 'fort'], clan: ['clanTab', 'home'] };
  const CARDS = {
    'world': ['Campaign & Depot', 'The Campaign is an endless chain of chapters: one travel order on the World Map plus three goals. Old-world parts from ruined cities pay for locomotive hulls and many later upgrades.', 'Check the travel order, press MAP and send the train there.'],
    'auction': ['The Auction', 'New lots every 6 hours: wagons, gear, parts, blueprints and specialists. Bid, or pay the Buy Now price. You can sell your own wagons, gear and parts; the house keeps a tax.', 'Look for a blueprint or a specialist — their bonuses are permanent.'],
    'live': ['Events & Radio', 'An event runs for 20 minutes at the top of every hour and its bonus applies automatically. The radar shows rival trains you can ambush, and gifts land in the mailbox.', 'Claim your mail, then ambush a train whose power is shown in green.'],
    'clan:home': ['Clan HQ', 'Clan Tech works for you all the time. Donations and the daily Clan Boss earn Clan Coins for the Clan Shop.', 'Check in every day and use all three boss attacks.'],
    'end:core': ['Descent to the Core', 'A thousand floors under the ice, one fight per floor. Every floor you attempt burns one of 10 daily torches. Every 10th floor has a guardian, every 50th drops a relic.', 'Press DESCEND and go as deep as the squad can today. Come back later for the Core Drill crystals.'],
    'end:run': ['Frost Run', 'An endless ride where it only gets colder. Insulation decides how long the boiler lasts, and every shovel of coal comes from your own stock.', 'Depart, stoke when the heat bar falls under a third, and take the safe choice at events until you know the road.'],
    'end:world': ['New World', 'A fresh start with a stronger train. Expedition stage and wagon levels go back to 1; heroes, gear, research and every endgame record stay. Each Mark makes the whole game faster.', 'Do not rush. Go when progress has slowed to a crawl, then spend the medals on perks.'],
    'end:fame': ['Hall of Fame', 'Your Commander card: records, server rankings, card frames and an aura for your train on the World Map.', 'Frames and auras unlock from milestones in the other endgame modes.'],
    'mastery:hero': ['Awakening & Talents', 'Every hero earns a talent point every 3 levels. Assault strengthens the hero, Bulwark toughens the whole squad, Logistics lifts production. Awakening costs Core Crystals and shards.', 'Spend the free points of the four heroes you field first.'],
    'mastery:relics': ['Relics', 'Relics are worn by heroes and give a permanent bonus — to the wearer, or to the whole train. They drop from twin guardians and from the Tunnel Mother in the Metro.', 'Hand your best relic to the hero you always field.'],
    'mastery:teams': ['Teams', 'Three saved squads you can swap with one click. In twin-guardian fights the reserve squad fights the second wave, so the heroes outside your main squad matter too.', 'Save the squad you are fielding as Team A.'],
    'frontier:metro': ['The Metro', 'Eight stations, three doors at each. Wounds carry over from fight to fight and blessings stack. Retreat any time to keep the loot — lose a fight and you keep a quarter.', 'Fight while the squad is healthy and visit an aid post before the last platform.'],
    'frontier:merc': ['Mercenaries', 'A hired gun joins every battle as an extra fighter for a few fights. Heroes outside your squad can be rented out on contracts and come back with pay.', 'Hire one before a boss you cannot beat, and send an idle hero on a short contract.'],
    'frontier:rigs': ['Extractors', 'Oil fields and geothermal wells are sites on the World Map. Capture one with the train, upgrade it and post a hero as garrison — raiders come back every hour or so.', 'Travel to the Ploiești Oil Field in Europe and capture it.'],
    'bastion:fort': ['The Fortress', 'A permanent base. Its buildings give bonuses that survive a New World. Raiders besiege it now and then; under 50% wall integrity every bonus is halved until you repair.', 'Build the Curtain Walls first, then the Grain Depot and Smelter Row.'],
    'bastion:fuse': ['Fusion Bay', 'A wagon of level 10 or higher can get a second deck and become a Juggernaut with a permanent bonus. Each fusion costs more old-world parts than the last.', 'Fuse the wagon whose bonus you need most — usually the Workshop or the Greenhouse.'],
    'bastion:shop': ['Master Workshop', 'Every piece you forge or fuse raises your workshop rank. Legendary pieces you make carry your name, a serial number and a random special bonus — even after you sell them.', 'Forge Common gear and fuse three of a kind upward.'],
    'bastion:ref': ['The Referendum', 'Every 14 days the server votes on one law. The winner applies to everyone until the next vote.', 'Vote now — every vote pays Gems.'],
  };
  const keyOf = id => id + (SUB[id] ? ':' + (FL.ui[SUB[id][0]] || SUB[id][1]) : '');
  function card(id) {
    const g = S().meta && G(); if (!g) return '';
    if (id === 'clan' && !(S().meta.clan && S().meta.clan.info && S().meta.clan.info.in)) return '';
    if (id === 'frontier' && FL.ui.rigPick) return '';
    const k = keyOf(id), c = CARDS[k]; if (!c || g.seen[k]) return '';
    return '<div class="guide-card"><span class="lv-ico">📖</span><div class="flex-1 min-w-0"><b>' + c[0] + '</b><div class="h-note">' + c[1] + '</div><div class="h-note gc-first">First step: <b>' + c[2] + '</b></div></div><button class="btn sm" data-action="guide-ok" data-k="' + k + '">GOT IT</button></div>';
  }
  FL.hooks.boot.push(() => {
    const m = S().meta; if (!m) return;
    m.guide = Object.assign({ seen: {}, un: {} }, m.guide || {});
    X.TABS.forEach(t => { if (t.guided) return; t.guided = true; const orig = t.html; t.html = () => card(t.id) + orig(); });
  });
  let first = true;
  FL.hooks.hud.push(() => {
    const g = S().meta && G(); if (!g) return;
    X.TABS.forEach(t => {
      if (!t.hide || g.un[t.id] || t.hide()) return;
      g.un[t.id] = 1;
      if (!first) { FL.toast('🔓 New in the Commander menu: ' + t.name + ' — open it for a short guide', 'good'); FL.addChat('SYSTEM', 'Unlocked: ' + t.name + '.', 'sys'); FL.emit('sfx:unlock'); }
    });
    first = false;
  });
  FL.ACTIONS['guide-ok'] = el => { G().seen[el.dataset.k] = 1; FL.save(); X.refreshHub(); };
})();
