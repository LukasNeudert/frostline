'use strict';
/* THE LAST STOKER — static game data & balance formulas */
window.DATA = (function () {
  const r5 = n => Math.max(5, Math.round(n / 5) * 5);
  const pct = v => '+' + Math.round(v * 100) + '%';
  const scale = (base, g, l) => {
    const o = {};
    for (const k in base) o[k] = r5(base[k] * Math.pow(g, l - 1));
    return o;
  };

  const MAX_WAGON = 1000;
  const MAX_HERO = 300;
  const MAX_STARS = 5;

  /* every 25 levels a wagon doubles its output: the heart of the endless climb */
  const MS = l => Math.pow(2, Math.floor(l / 25));
  const F = {
    milestone: MS,
    engineBoost: l => (1 + 0.06 * (l - 1)) * MS(l),
    coalBurn: l => 0.55 * (1 + 0.15 * (l - 1)),
    engineCrew: l => 3 * (l - 1),
    foodRate: l => 2.2 * l * MS(l),
    steelRate: l => 1.3 * l * MS(l),
    labBoost: l => 1 + 0.04 * l,
    barracksCrew: l => 6 * l,
    medbayCrew: l => 4 * l,
    coalRate: l => 0.2 * l * MS(l),
    reactorBoost: l => 1.15 + 0.03 * (l - 1),
  };

  const RES = {
    coal: { icon: '🪨', name: 'Coal', color: '#d5dbe6' },
    food: { icon: '🍖', name: 'Food', color: '#ffb4a8' },
    steel: { icon: '🔩', name: 'Steel', color: '#a9c8ff' },
    gems: { icon: '💎', name: 'Gems', color: '#7fe9ff' },
    scrap: { icon: '⚙️', name: 'Scrap', color: '#d9c7a8' },
  };

  const WAGONS = {
    engine: {
      name: 'Locomotive', icon: '🚂', power: 100, crew: 4,
      desc: 'The heart of the Bastion. Burns coal to keep everyone alive. Each level boosts all production and adds crew quarters.',
      up: { steel: 140, food: 90 }, g: 1.6,
      stats: l => [
        ['All production', pct(F.engineBoost(l) - 1)],
        ['Coal burn', F.coalBurn(l).toFixed(2) + '/s'],
        ['Crew quarters', '+' + F.engineCrew(l)],
        ['Combat power', 100 * l],
      ],
    },
    greenhouse: {
      name: 'Greenhouse', icon: '🥬', power: 100, crew: 4,
      desc: 'Hydroponic racks under UV lamps. Grows food for the crew every second.',
      up: { steel: 70 }, g: 1.5,
      stats: l => [
        ['Food output', F.foodRate(l).toFixed(1) + '/s'],
        ['Combat power', 100 * l],
      ],
    },
    workshop: {
      name: 'Workshop', icon: '⚒️', power: 100, crew: 4,
      desc: 'Forge and smelter. Recycles wasteland scrap into steel every second.',
      up: { food: 90, steel: 30 }, g: 1.5,
      stats: l => [
        ['Steel output', F.steelRate(l).toFixed(1) + '/s'],
        ['Combat power', 100 * l],
      ],
    },
    turret: {
      name: 'Turret Wagon', icon: '🔫', power: 380, crew: 4,
      desc: 'Twin-barrel flak turret. Massive combat power for expeditions and raid defense.',
      build: { steel: 350, food: 200 }, up: { steel: 160, food: 60 }, g: 1.55,
      stats: l => [['Combat power', 380 * l]],
    },
    barracks: {
      name: 'Barracks', icon: '🛏️', power: 160, crew: 0,
      desc: 'Warm bunks for survivors. Expands crew capacity so you can staff more wagons.',
      build: { food: 320, steel: 220 }, up: { food: 180, steel: 90 }, g: 1.55,
      stats: l => [
        ['Crew capacity', '+' + F.barracksCrew(l)],
        ['Combat power', 160 * l],
      ],
    },
    lab: {
      name: 'Research Lab', icon: '🔬', power: 130, crew: 4,
      desc: 'Pre-collapse tech salvaged from the ice. Multiplies food and steel production.',
      build: { steel: 450, food: 350 }, up: { steel: 200, food: 200 }, g: 1.6,
      stats: l => [
        ['Production bonus', pct(F.labBoost(l) - 1)],
        ['Combat power', 130 * l],
      ],
    },
  };
  Object.assign(WAGONS, {
    medbay: {
      name: 'Medbay Wagon', icon: '🏥', power: 140, crew: 4,
      desc: 'A warm ward for the wounded. Heroes go into raids healthier and more survivors can live aboard.',
      build: { food: 900, steel: 600 }, up: { food: 400, steel: 250 }, g: 1.55,
      stats: l => [['Crew capacity', '+' + F.medbayCrew(l)], ['Squad HP in raids', pct(0.05 * l)], ['Combat power', 140 * l]],
    },
    reactor: {
      name: 'Nuclear Reactor', icon: '☢️', power: 200, crew: 4, req: 5,
      desc: 'A salvaged pre-collapse fission core. High-tier energy that supercharges every production wagon.',
      build: { steel: 3000, food: 1500 }, up: { steel: 1500, food: 800 }, g: 1.6,
      stats: l => [['All production', pct(F.reactorBoost(l) - 1)], ['Combat power', 200 * l]],
    },
    vault: {
      name: 'Armored Cargo Vault', icon: '🏦', power: 80, crew: 2, repeat: true, max: 10,
      desc: 'Armoured cargo cars that keep the train working while you are away: every level adds 6 minutes of offline earnings (up to +12 hours), and raids bring extra loot. You can couple up to 10 of them.',
      build: { steel: 1200, food: 400 }, up: { steel: 600 }, g: 1.5,
      stats: l => [['Offline earnings', '+' + (0.1 * l).toFixed(1).replace('.0', '') + ' h'], ['Raid loot', pct(0.05 * l)], ['Combat power', 80 * l]],
    },
    artillery: {
      name: 'Heavy Artillery', icon: '🚀', power: 600, crew: 4, req: 4,
      desc: 'Six-tube missile launcher. Fires heavy salvos in every Expedition and Raid.',
      build: { steel: 2500, food: 800 }, up: { steel: 1200, food: 400 }, g: 1.55,
      stats: l => [['Combat power', 600 * l]],
    },
  });
  Object.assign(WAGONS, {
    restaurant: {
      name: 'Restaurant & Brewery', icon: '🍽️', power: 60, crew: 3, life: true,
      desc: 'Chandeliers, copper vats and a hot meal. A well-fed crew works harder: +2% production per level.',
      build: { food: 1500, steel: 800 }, up: { food: 700, steel: 400 }, g: 1.5,
      stats: l => [['Production bonus', '+' + (2 * l) + '%'], ['Combat power', 60 * l]],
    },
    gym: {
      name: 'Gym & Sparring Arena', icon: '🥊', power: 90, crew: 3, life: true,
      desc: 'Weights, bags and a ring. Heroes stationed here train and earn shards over time.',
      build: { steel: 1200, food: 900 }, up: { steel: 600, food: 400 }, g: 1.5,
      stats: l => [['Shards for stationed heroes', l + ' / min'], ['Sparring match reward', '+' + (2 + l) + ' shards'], ['Combat power', 90 * l]],
    },
    casino: {
      name: 'Casino & Arcade', icon: '🎰', power: 60, crew: 3, life: true, req: 3,
      desc: 'Neon, cards and golden slot machines. Earns gems over time and hosts the Survivor Slots.',
      build: { steel: 2500, food: 1500 }, up: { steel: 1200, food: 700 }, g: 1.55,
      stats: l => [['Gem income', l + ' 💎 / 30s'], ['Combat power', 60 * l]],
    },
    spa: {
      name: 'Thermal Spa & Pool', icon: '♨️', power: 60, crew: 3, life: true, req: 3,
      desc: 'A heated pool run on waste engine heat. Saves coal and keeps heroes in shape.',
      build: { steel: 2000, food: 1000 }, up: { steel: 900, food: 500 }, g: 1.55,
      stats: l => [['Coal burn', '-' + Math.min(30, 5 * l) + '%'], ['Hero HP in raids', pct(0.03 * l)], ['Combat power', 60 * l]],
    },
    cinema: {
      name: 'Cinema & Academy', icon: '🎬', power: 60, crew: 3, life: true, req: 2,
      desc: 'Red velvet seats, a glowing screen and tall bookshelves. Speeds up all research.',
      build: { steel: 1800, food: 1200 }, up: { steel: 800, food: 600 }, g: 1.55,
      stats: l => [['Research speed', pct(0.15 + 0.03 * (l - 1))], ['Combat power', 60 * l]],
    },
  });
  WAGONS.dredger = {
    name: 'Coal Dredger', icon: '⛏️', power: 80, crew: 4,
    desc: 'Scrapes old coal seams and frozen peat from under the track bed and crushes it into fuel. Your own coal supply.',
    build: { steel: 400, food: 250 }, up: { steel: 180, food: 120 }, g: 1.55,
    stats: l => [['Coal output', F.coalRate(l).toFixed(1) + '/s'], ['Combat power', 80 * l]],
  };
  WAGONS.ranch = {
    name: 'Livestock Car', icon: '🐄', power: 80, crew: 3, req: 2,
    desc: 'Straw, heat lamps and a stubborn herd. Chickens, pigs or cows turn scraps into meat, eggs and milk for a growing crew.',
    build: { food: 600, steel: 500 }, up: { food: 320, steel: 220 }, g: 1.5,
    stats: l => [['Food output', '+' + (1.6 * l).toFixed(1) + '/s'], ['Combat power', 80 * l]],
  };
  WAGONS.brig = {
    name: 'Brig & Security Car', icon: '⛓️', power: 150, crew: 3, req: 3,
    desc: 'Steel cells and a duty officer. Slows unrest when morale drops, lets you jail mutiny ringleaders and hold captured raiders for labour or ransom.',
    build: { steel: 1400, food: 500 }, up: { steel: 700, food: 250 }, g: 1.5,
    stats: l => [['Unrest build-up', '-' + Math.min(60, 12 * l) + '%'], ['Cells', 2 + l], ['Combat power', 150 * l]],
  };
  const BUILDABLE = ['dredger', 'ranch', 'brig', 'turret', 'barracks', 'lab', 'medbay', 'restaurant', 'gym', 'cinema', 'artillery', 'spa', 'casino', 'reactor', 'vault'];

  const RARITY = {
    R: { name: 'Rare', stars: 1, color: '#4aa8ff', bg: ['#6fc0ff', '#1c4f9e'] },
    SR: { name: 'Epic', stars: 2, color: '#b678ff', bg: ['#c79bff', '#4a2a9a'] },
    SSR: { name: 'Legendary', stars: 3, color: '#ffc93c', bg: ['#ffe58a', '#b5651a'] },
  };

  const HEROES = [
    { id: 'kael', name: 'Kael', title: 'Stormblade', cls: 'Vanguard', clsIcon: '🛡️', rarity: 'R', base: 310, tank: true,
      skill: 'Shield Slam', starter: true,
      look: { skin: '#f1c7a3', hair: '#3cc7e8', hairStyle: 'mohawk', coat: '#5b3fa8', accent: '#ffcf5a' } },
    { id: 'mira', name: 'Mira', title: 'Deadeye', cls: 'Marksman', clsIcon: '🎯', rarity: 'R', base: 290,
      skill: 'Piercing Shot', starter: true,
      look: { skin: '#f6d2b8', hair: '#ff5d8f', hairStyle: 'long', coat: '#2d7a8a', accent: '#ffe08a' } },
    { id: 'bram', name: 'Bram', title: 'Ironhand', cls: 'Engineer', clsIcon: '🔧', rarity: 'R', base: 280,
      skill: 'Rivet Storm', starter: true,
      look: { skin: '#e6b48c', hair: '#5a3a22', hairStyle: 'short', beard: true, coat: '#2f6fb5', accent: '#e0563a' } },
    { id: 'juno', name: 'Juno', title: 'Field Medic', cls: 'Medic', clsIcon: '➕', rarity: 'R', base: 270, heal: true,
      skill: 'Adrenaline Shot', starter: true,
      look: { skin: '#e9b99a', hair: '#6b3f2a', hairStyle: 'long', cap: '#4d7a3a', coat: '#4d7a3a', accent: '#f4f7fb' } },
    { id: 'sable', name: 'Sable', title: 'Nightstalker', cls: 'Assassin', clsIcon: '🗡️', rarity: 'SR', base: 430,
      skill: 'Shadow Flurry',
      look: { skin: '#c98f6b', hair: '#1c1c28', hairStyle: 'hood', coat: '#2a2a3d', accent: '#b04dff', eye: '#b04dff' } },
    { id: 'torvald', name: 'Torvald', title: 'Icebreaker', cls: 'Bruiser', clsIcon: '🪓', rarity: 'SR', base: 450, tank: true,
      skill: 'Avalanche Cleave',
      look: { skin: '#eab892', hair: '#f0c64a', hairStyle: 'slick', beard: true, coat: '#8a3a22', accent: '#d9dfe8' } },
    { id: 'nyx', name: 'Nyx', title: 'Frost Witch', cls: 'Mystic', clsIcon: '❄️', rarity: 'SSR', base: 640,
      skill: 'Absolute Zero',
      look: { skin: '#dfe9ff', hair: '#eaf6ff', hairStyle: 'long', coat: '#3a5bd6', accent: '#7ff0ff', eye: '#18b8ff' } },
    { id: 'ignis', name: 'Ignis', title: 'Furnace Lord', cls: 'Pyro', clsIcon: '🔥', rarity: 'SSR', base: 660,
      skill: 'Boiler Burst',
      look: { skin: '#d99a6c', hair: '#ff6a1f', hairStyle: 'mohawk', goggles: true, coat: '#3a1c1c', accent: '#ffb02e', eye: '#ff7a1a' } },
    { id: 'pike', name: 'Pike', title: 'Railwarden', cls: 'Scout', clsIcon: '🔍', rarity: 'R', base: 300,
      skill: 'Flare Shot',
      look: { skin: '#d8a27a', hair: '#7a5a3a', hairStyle: 'short', cap: '#8a5a2a', coat: '#6b4a2a', accent: '#ffd24a' } },
    { id: 'dara', name: 'Dara', title: 'Greenthumb', cls: 'Botanist', clsIcon: '🌱', rarity: 'R', base: 275, heal: true,
      skill: 'Healing Spores',
      look: { skin: '#f0c9a8', hair: '#3ddc84', hairStyle: 'long', coat: '#2f7a4a', accent: '#b8ff6a' } },
    { id: 'vex', name: 'Vex', title: 'Wirehead', cls: 'Technician', clsIcon: '⚡', rarity: 'SR', base: 440,
      skill: 'Overload',
      look: { skin: '#e8c0a0', hair: '#ffe14a', hairStyle: 'mohawk', goggles: true, coat: '#1f3a5c', accent: '#4dffd2', eye: '#4dffd2' } },
    { id: 'olga', name: 'Olga', title: 'Mammoth', cls: 'Guardian', clsIcon: '🛡️', rarity: 'SR', base: 460, tank: true,
      skill: 'Wall of Iron',
      look: { skin: '#f2cdb0', hair: '#d9dfe8', hairStyle: 'long', cap: '#5a6a80', coat: '#5a6a80', accent: '#ff8a7a' } },
    { id: 'finn', name: 'Finn', title: 'Wrangler', cls: 'Gunner', clsIcon: '🎯', rarity: 'SR', base: 445,
      skill: 'Stampede Volley',
      look: { skin: '#c98f6b', hair: '#8a3a22', hairStyle: 'slick', beard: true, coat: '#a8662a', accent: '#f4f7fb' } },
    { id: 'rhea', name: 'Rhea', title: 'Firebrand', cls: 'Quartermaster', clsIcon: '🍽️', rarity: 'SR', base: 435, heal: true,
      skill: 'Hot Rations',
      look: { skin: '#b9825c', hair: '#c2371f', hairStyle: 'short', coat: '#f4f7fb', accent: '#ff7a1a' } },
    { id: 'orin', name: 'Orin', title: 'Stormcaller', cls: 'Tesla Knight', clsIcon: '⚡', rarity: 'SSR', base: 650,
      skill: 'Chain Lightning',
      look: { skin: '#e3d2c0', hair: '#7a5cff', hairStyle: 'slick', beard: true, coat: '#2a2a6a', accent: '#9fe3ff', eye: '#9fe3ff' } },
    { id: 'vala', name: 'Vala', title: 'Valkyrie', cls: 'Warlord', clsIcon: '⚔️', rarity: 'SSR', base: 670, tank: true,
      skill: 'Last Stand',
      look: { skin: '#f6d9c4', hair: '#ffc93c', hairStyle: 'long', coat: '#8a1f2a', accent: '#ffe58a', eye: '#ffc93c' } },
  ];
  const LORE = {
    kael: { role: 'Frontline Tank & Train Defender', combat: 'Tank', spec: 'engine', bio: 'Held the last tunnel gate for nine days with a boiler plate for a shield. Takes the hits so the squad does not have to.' },
    mira: { role: 'Deadeye Sniper & Turret Gunner', combat: 'Sniper', spec: 'turret', bio: 'Circus sharpshooter turned wasteland scout. Never wastes a bullet, or a word.' },
    bram: { role: 'Combat Engineer & Master Smith', combat: 'Engineer', spec: 'workshop', bio: 'Built half the Bastion with his own hands and still complains about the other half.' },
    juno: { role: 'Field Medic & Ward Keeper', combat: 'Medic', spec: 'medbay', bio: 'Keeps the crew breathing at −46°C. Her patch-ups work on people and pipes alike.' },
    sable: { role: 'Silent Assassin & Night Watch', combat: 'Assassin', spec: 'barracks', bio: 'Nobody saw her board the train. The crew sleeps better knowing she is the one awake.' },
    torvald: { role: 'Heavy Bruiser & Artillery Loader', combat: 'Bruiser', spec: 'artillery', bio: 'An ice-fisher who wrestles missiles into their tubes bare-handed, laughing the whole time.' },
    nyx: { role: 'Frost Witch & Chief Researcher', combat: 'Mage', spec: 'lab', bio: 'The cold does not bite her. It listens. She reads pre-collapse data cores like bedtime stories.' },
    pike: { role: 'Track Scout & Dredger Foreman', combat: 'Scout', spec: 'dredger', bio: 'Walked every mile of the northern line alone. Knows which bridges hold and which ones only look like it.' },
    dara: { role: 'Botanist & Greenhouse Keeper', combat: 'Medic', spec: 'greenhouse', bio: 'Talks to her seedlings. They grow anyway. So do the wounded she looks after.' },
    vex: { role: 'Signal Hacker & Projectionist', combat: 'Engineer', spec: 'cinema', bio: 'Pulled a working film archive out of a dead satellite. Says the turrets are just bigger projectors.' },
    olga: { role: 'Iron Guardian & Brig Warden', combat: 'Tank', spec: 'brig', bio: 'Former prison-train conductor. Nobody has ever left her car without permission, and nobody has got past her either.' },
    finn: { role: 'Herd Wrangler & Sharpshooter', combat: 'Sniper', spec: 'ranch', bio: 'Drove cattle across the ice shelf with a rifle and a harmonica. The cows still follow the harmonica.' },
    rhea: { role: 'Quartermaster & Field Cook', combat: 'Medic', spec: 'restaurant', bio: 'Feeds two hundred people from one stove. Her stew has ended more mutinies than any speech.' },
    orin: { role: 'Tesla Knight & Steam Master', combat: 'Mage', spec: 'spa', bio: 'Rides the lightning rod during storms, on purpose. The heat exchangers hum when he walks past.' },
    vala: { role: 'Warlord & Drill Sergeant', combat: 'Tank', spec: 'gym', bio: 'Led the last cavalry charge in history, on a snowmobile. Trains the crew until they stop complaining, then some more.' },
    ignis: { role: 'Furnace Lord & Reactor Tamer', combat: 'Pyro', spec: 'reactor', bio: 'Raised in a boiler room. Fire is the only thing he trusts, and it trusts him back.' },
  };
  HEROES.forEach(h => { h.look.bg = RARITY[h.rarity].bg; h.look.key = h.id; Object.assign(h, LORE[h.id]); });

  const COMMANDER = { key: 'commander', skin: '#f0c7a0', hair: '#3a2c22', hairStyle: 'slick', coat: '#2f5fb5', accent: '#ffcf5a', bg: ['#7fc4ff', '#1b3f86'] };

  const ENEMY_NAMES = {
    raider: ['Scav Raider', 'Rust Marauder', 'Ash Bandit', 'Pike Runner'],
    wolf: ['Frost Wolf', 'Ice Fang', 'Pale Stalker', 'Rime Howler'],
    yeti: ['Snow Brute', 'Tundra Yeti', 'Cave Mauler', 'Hoarfrost Ogre'],
    wraith: ['Glacier Wraith'],
  };
  const ENEMY_SKILL = { raider: 'Scrap Grenade', wolf: 'Pack Frenzy', yeti: 'Boulder Toss', wraith: 'Soul Freeze' };
  const STAGE_TITLE = { raider: 'Raider Ambush', wolf: 'Frost Wolf Den', yeti: 'Yeti Territory', wraith: 'BOSS · The Glacier Wraith' };

  function stage(n) {
    const boss = n % 5 === 0;
    const kind = boss ? 'wraith' : ['raider', 'wolf', 'raider', 'yeti'][(n - 1) % 4];
    return {
      n, boss, kind,
      title: STAGE_TITLE[kind],
      count: boss ? 1 : (n < 3 ? 3 : 4),
      power: Math.round(1300 * Math.pow(1.3, Math.min(n, 12) - 1) * Math.pow(1.23, Math.min(Math.max(0, n - 12), 8)) * Math.pow(1.3, Math.max(0, n - 20))),   // the wall that makes a New Line worth it
      rewards: {
        coal: Math.round((100 + 30 * n) * Math.pow(1.13, n - 1)),
        food: Math.round((50 + 15 * n) * Math.pow(1.13, n - 1)),
        steel: Math.round((70 + 22 * n) * Math.pow(1.13, n - 1)),
        gems: (boss ? 40 : 12) + 2 * n,
        scrap: (boss ? 8 : 3) + Math.floor(n / 3),
      },
    };
  }

  const QUESTS = [
    { type: 'upgrade', text: 'Upgrade a Wagon', target: 1, reward: { gems: 20, steel: 120 } },
    { type: 'raidWin', text: 'Win an Expedition', target: 1, reward: { gems: 25, coal: 150 } },
    { type: 'heroLevel', text: 'Level up Heroes', target: 2, reward: { gems: 20, food: 200 } },
    { type: 'recruit', text: 'Open a Supply Crate', target: 1, reward: { gems: 30 } },
    { type: 'build', text: 'Build a new Wagon', target: 1, reward: { gems: 40, steel: 200 } },
    { type: 'chest', text: 'Claim the Supply Chest', target: 1, reward: { gems: 15, coal: 100 } },
    { type: 'chat', text: 'Send a Clan message', target: 1, reward: { gems: 10, food: 150 } },
    { type: 'upgrade', text: 'Upgrade Wagons', target: 3, reward: { gems: 30, steel: 250 } },
    { type: 'raidWin', text: 'Win Expeditions', target: 2, reward: { gems: 40, coal: 250 } },
  ];

  const SHOP = [
    { id: 'coal', res: 'coal', amount: 250, gems: 25, label: 'Coal Shipment' },
    { id: 'coalbig', res: 'coal', amount: 1400, gems: 120, label: 'Coal Convoy' },
    { id: 'food', res: 'food', amount: 600, gems: 25, label: 'Ration Crates' },
    { id: 'steel', res: 'steel', amount: 400, gems: 25, label: 'Steel Plates' },
  ];
  const FREE_GEMS = { amount: 20, cooldown: 4 * 3600000 };
  const GACHA = { single: 100, ten: 900, pity: 10, rateSSR: 0.06, rateSR: 0.22 };
  const VIP_STEPS = [200, 600, 1500, 3000, 6000, 10000, 16000, 25000, 40000];
  const RAID_FOOD = 40;
  const CHEST_CD = 150000;

  const CHAT = {
    names: ['IronMaggie', 'Volkov', 'SnowFox_88', 'Dr.Ember', 'Rustbucket', 'Halla', 'OldPete', 'Kestrel', 'Tundra_Tom', 'Wren'],
    lines: [
      'anyone got spare coal? boiler is at 5%',
      'just hit stage 12, the wraith boss is brutal',
      'greenhouse lvl 9 finally 🥬',
      'who is up for a joint raid at the viaduct?',
      'pulled Nyx from a crate!! 🎉',
      'temperature dropping again, keep those furnaces fed',
      'upgrade your locomotive first, trust me',
      'need 2 more for the convoy escort',
      'wolves on the north track, heads up',
      'gg on that raid everyone',
      'turret wagon is worth every plate of steel',
      'saving gems for the 10x crate',
      'my barracks are full, time to expand',
      'the research lab bonus stacks, build it early',
      'remember to claim the supply chest o7',
    ],
    alerts: [
      'Base attack incoming! Help!',
      'Raiders spotted near the viaduct!',
      'Frost beasts are hitting our rear wagons!',
      'Enemy convoy detected — all squads ready!',
    ],
    replies: [
      'copy that, Commander 🫡',
      'on it!',
      'haha true',
      'sending reinforcements',
      'welcome aboard the Bastion!',
      'good call',
      'stay warm out there',
      '+1',
    ],
  };

  const TECH = {
    eco: { name: 'Economy', icon: '💰', color: '#ffc93c', list: [
      { id: 'hydro', icon: '🥬', name: 'Hydroponic Mastery', max: 10, per: 10, unit: '% Food output', cost: { food: 300, steel: 150 }, desc: 'Denser racks and smarter lamps in every greenhouse.' },
      { id: 'mining', icon: '⛏️', name: 'Deep Core Mining', max: 10, per: 10, unit: '% Steel output', cost: { steel: 300, food: 150 }, desc: 'Smelt scrap from deeper, older wrecks under the ice.' },
      { id: 'modular', icon: '🧩', name: 'Modular Engineering', max: 5, per: 5, neg: true, unit: '% Wagon upgrade cost', cost: { steel: 600, food: 400 }, desc: 'Standardised parts make every wagon upgrade cheaper.' },
    ] },
    mil: { name: 'Military', icon: '⚔️', color: '#ff6a5a', list: [
      { id: 'ap', icon: '🎯', name: 'Armor-Piercing Rounds', max: 10, per: 10, unit: '% Hero, Turret & Artillery attack', cost: { steel: 400, food: 200 }, desc: 'Tungsten cores punch through raider plating.' },
      { id: 'plating', icon: '🛡️', name: 'Composite Plating', max: 10, per: 10, unit: '% Hero HP', cost: { steel: 400, food: 250 }, desc: 'Layered armor for everyone who rides the roof.' },
      { id: 'command', icon: '⭐', name: 'Tactical Command', max: 1, milestone: true, time: 120, cost: { steel: 6000, food: 4000 }, text: 'Unlocks a 5th active hero slot in battle', desc: 'Milestone tech. Your strongest reserve hero joins every raid as a fifth fighter.' },
    ] },
    sur: { name: 'Survival', icon: '❄️', color: '#7fe9ff', list: [
      { id: 'thermal', icon: '🔥', name: 'Thermal Insulation', max: 10, per: 6, neg: true, unit: '% Coal burn rate', cost: { steel: 350, food: 300 }, desc: 'Seal every seam. Less heat lost, less coal burned.' },
      { id: 'icebreaker', icon: '🧊', name: 'Icebreaker Hull', max: 1, milestone: true, time: 90, cost: { steel: 4000, food: 2500 }, text: 'Enter Asia & Antarctica without freezing penalties', desc: 'Milestone tech. Without it, deep-cold regions double travel fuel and cut squad HP by 25%.' },
    ] },
  };
  const GEAR = {
    forge: { steel: 200, scrap: 5 },
    tiers: [{ name: 'Common', col: '#9aa3b2' }, { name: 'Uncommon', col: '#3ddc84' }, { name: 'Rare', col: '#4aa8ff' }, { name: 'Epic', col: '#b678ff' }, { name: 'Legendary', col: '#ffc93c' }],
    types: {
      rifle: { name: 'Frost Rifle', icon: '🔫', stat: 'Attack', vals: [5, 10, 18, 30, 50] },
      vest: { name: 'Titan Vest', icon: '🦺', stat: 'HP', vals: [5, 10, 18, 30, 50] },
      visor: { name: 'Tactical Visor', icon: '🥽', stat: 'Crit chance', vals: [3, 6, 10, 16, 25] },
      boots: { name: 'Thermal Boots', icon: '🥾', stat: 'Ultimate charge', vals: [6, 12, 20, 32, 50] },
    },
  };

  return {
    TECH, GEAR,
    F, RES, WAGONS, BUILDABLE, RARITY, HEROES, COMMANDER, QUESTS, SHOP, FREE_GEMS, GACHA, VIP_STEPS,
    RAID_FOOD, CHEST_CD, CHAT, ENEMY_NAMES, ENEMY_SKILL, MAX_WAGON, MAX_HERO, MAX_STARS,
    stage,
    upgradeCost: (type, l) => scale(WAGONS[type].up, 1 + (WAGONS[type].g - 1) * 0.22, l),
    heroCost: l => ({ food: r5(95 * Math.pow(1.38, l - 1)), steel: r5(12 * Math.pow(1.38, l - 1)) }),   // heroes eat food; steel stays for the wagons
    ascendCost: stars => 40 * stars,
  };
})();
