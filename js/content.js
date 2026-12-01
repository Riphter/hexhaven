// =====================================================================
// CONTENT — all game data lives here. Tweak numbers freely while testing.
// Nothing in this file has logic; the engine reads it.
// =====================================================================
(function (G) {
  const C = {};

  C.AP_PER_SEASON = 50;
  C.SEASON_HOURS = 24;          // inactive timeout: season ends after this many hours
  C.START_POPULATION = 12;
  C.START_FOOD = 30;
  C.MAX_ACTIVE_QUESTS = 3;
  C.SKILL_CAP = 50;
  C.BASE_CARRY = 40;

  // XP needed to reach a level. Level 50 ≈ 12,500 XP.
  C.xpForLevel = (L) => 5 * (L - 1) * (L - 1) + 10 * (L - 1);

  // ---------- Seasons ----------
  C.SEASONS = [
    { id: 'spring', short: 'herbs +1 · fields open', name: 'Spring', note: 'Herbs grow back thick (+1 herb yield). Fields can be worked.', mods: { herbalism: 1 }, fields: true },
    { id: 'summer', short: 'fish +1 · fields open', name: 'Summer', note: 'Long days. Fish bite well (+1 fish yield). Fields can be worked.', mods: { fishing: 1 }, fields: true },
    { id: 'autumn', short: 'game +1 · harvest at season end', name: 'Autumn', note: 'Game is fat (+1 hunting yield). Harvest comes in at season end.', mods: { hunting: 1 }, fields: true, harvest: true },
    { id: 'winter', short: 'game +1 · beasts roam · lakes frozen · village eats more', name: 'Winter', note: 'Travel costs +1 AP, but lakes and rivers freeze so you can walk across them (not the sea). Most plants sleep; only willow bark and wintergreen can be gathered. Hungry animals come out looking for food: game is easier to find (+1 hunting), beast lairs refill faster and can hold one more, and wolves and boars may jump you even in the safe lands. Fishing is poor, the village eats 50% more. Sleeping out without a camp hurts.', mods: { fishing: -1, hunting: 1 }, fields: false, beasts: true, moveExtra: 1, noHerbs: true, foodMult: 1.5, cold: true }
  ];

  // ---------- Terrain ----------
  // move: AP to enter. passable:false = cannot enter.
  C.TERRAIN = {
    village:  { name: 'Village',   move: 1, passable: true },
    plains:   { name: 'Grassland', move: 2, passable: true },
    forest:   { name: 'Forest',    move: 3, passable: true },
    hills:    { name: 'Hills',     move: 4, passable: true },
    mountains:{ name: 'Mountains', move: 6, passable: true },
    swamp:    { name: 'Swamp',     move: 4, passable: true },
    river:    { name: 'River',     move: 5, passable: true, winterMove: 2, note: 'Wading across is slow. Frozen solid in winter.' },
    lake:     { name: 'Lake',      move: 0, passable: false, winterMove: 3, note: 'Too deep to cross, except on the winter ice.' },
    sea:      { name: 'Sea',       move: 0, passable: false, note: 'Never freezes. Boats will come later.' }
  };
  C.TIER_NAMES = ['Safe lands', 'Borderlands', 'Wilds', 'Deep wilds', 'Forsaken lands'];

  // ---------- Skills ----------
  C.SKILLS = {
    woodcutting: { name: 'Woodcutting', group: 'Gathering' },
    mining:      { name: 'Mining',      group: 'Gathering' },
    fishing:     { name: 'Fishing',     group: 'Gathering' },
    hunting:     { name: 'Hunting',     group: 'Gathering' },
    farming:     { name: 'Farming',     group: 'Gathering' },
    herbalism:   { name: 'Herbalism',   group: 'Gathering' },
    cooking:     { name: 'Cooking',     group: 'Making' },
    smithing:    { name: 'Smithing',    group: 'Making' },
    crafting:    { name: 'Crafting',    group: 'Making' },
    construction:{ name: 'Construction',group: 'Making' },
    tailoring:   { name: 'Tailoring',   group: 'Making' },
    attack:      { name: 'Attack',      group: 'Combat' },
    strength:    { name: 'Strength',    group: 'Combat' },
    defence:     { name: 'Defence',     group: 'Combat' },
    health:      { name: 'Health',      group: 'Combat' },
    scouting:    { name: 'Scouting',    group: 'Other' },
    healing:     { name: 'Healing',     group: 'Other' },
    trading:     { name: 'Trading',     group: 'Other' }
  };

  // ---------- Classes (hidden unless revealed) ----------
  // Class skills start at level 5 and earn +25% XP.
  C.CLASSES = {
    farmer:   { name: 'Farmer',   skills: ['farming', 'cooking'],     perk: 'Fields work counts 25% more.' },
    hunter:   { name: 'Hunter',   skills: ['hunting', 'scouting'],    perk: 'Sometimes gets an extra hide.' },
    smith:    { name: 'Smith',    skills: ['smithing', 'mining'],     perk: 'Smelting sometimes saves ore.' },
    woodsman: { name: 'Woodsman', skills: ['woodcutting', 'construction'], perk: 'Building work counts 25% more.' },
    healer:   { name: 'Healer',   skills: ['healing', 'herbalism'],   perk: 'Resting heals more.' },
    soldier:  { name: 'Soldier',  skills: ['attack', 'defence'],      perk: 'Counts double when defending raids.' },
    fisherman:{ name: 'Fisherman',skills: ['fishing', 'cooking'],     perk: 'Sometimes lands an extra fish.' },
    merchant: { name: 'Merchant', skills: ['crafting', 'scouting', 'trading'], perk: '+15 carrying capacity. Pays only half the auction house tax.' },
    cook:     { name: 'Cook',     skills: ['cooking', 'herbalism'],   perk: 'Knows travel rations from the start (the only class that does). Sometimes cooks an extra portion.' },
    rogue:    { name: 'Rogue',    skills: ['scouting', 'strength'],   perk: 'Capable of shady things, not necessarily bad. Starts with lockpicks and is the only one who can open locked boxes. Once openly known as a rogue, can open other players\' boxes for a fee. Half as likely to be ambushed. Stealing arrives in stage 2.' }
  };
  // What each class carries on day one. Everyone also gets 2 bread.
  C.CLASS_KIT = {
    woodsman:  { crude_axe: 1 },
    smith:     { crude_pick: 1 },
    fisherman: { fishing_rod: 1 },
    hunter:    { crude_bow: 1, crude_arrow: 20 },
    cook:      { cooking_kit: 1 },
    rogue:     { lockpicks: 3 },
    soldier:   { club: 1 },
    farmer:    { bread: 2 },
    healer:    { poultice: 2 },
    merchant:  {}
  };
  // The market sells basic gear for provisions (food value), like rations.
  // item: [food value price, how many you get]
  C.MARKET_GEAR = { crude_axe: [6, 1], crude_pick: [6, 1], fishing_rod: [4, 1], crude_bow: [6, 1], crude_arrow: [2, 10], cooking_kit: [12, 1], lockpicks: [24, 2], repair_kit: [24, 1] };
  C.LOCKPICK_BREAK = 0.15;
  C.LOCKED_BOX_LOOT = { coin: [3, 12], copper_bar: [1, 3], iron_bar: [0, 1], gold_ore: [0, 2], salve: [0, 1], leather: [0, 2], lucky_charm: [0, 1] };
  C.CLASS_XP_BONUS = 1.25;
  C.CLASS_START_LEVEL = 5;

  // ---------- Items ----------
  // w = weight. food = heal amount when eaten / food value when donated. slot = gear slot.
  C.ITEMS = {
    coin:        { name: 'Coin', w: 0.01 },
    wood:        { name: 'Wood', w: 2 },
    stone:       { name: 'Stone', w: 3 },
    copper_ore:  { name: 'Copper ore', w: 3 },
    coal:        { name: 'Coal', w: 2 },
    iron_ore:    { name: 'Iron ore', w: 3 },
    gold_ore:    { name: 'Gold ore', w: 3 },
    fish:        { name: 'Raw fish', w: 1, villageFood: 1 },
    raw_meat:    { name: 'Raw meat', w: 1, villageFood: 1, note: 'Small game and wolf meat.' },
    boar_meat:   { name: 'Boar meat', w: 2, villageFood: 2, note: 'Cooks into 2 cooked meat.' },
    hide:        { name: 'Hide', w: 2 },
    firewood:    { name: 'Firewood', w: 0.5, note: 'Split by woodsmen. Burns in home workstations: 1 per craft.' },
    herbs:       { name: 'Mixed herbs', w: 0.5 },   // legacy, converted to yarrow
    yarrow:      { name: 'Yarrow', w: 0.3, herb: true },
    chamomile:   { name: 'Chamomile', w: 0.3, herb: true },
    willow_bark: { name: 'Willow bark', w: 0.3, herb: true },
    nettle:      { name: 'Nettle', w: 0.3, herb: true },
    marsh_mallow:{ name: 'Marsh mallow', w: 0.3, herb: true },
    wintergreen: { name: 'Wintergreen', w: 0.3, herb: true },
    mushrooms:   { name: 'Forest mushrooms', w: 0.5, food: 3, villageFood: 1 },
    mushroom_soup:{ name: 'Mushroom soup', w: 1, food: 8, villageFood: 2, wellFed: 2 },
    egg:          { name: 'Egg', w: 0.2, food: 2, villageFood: 1 },
    wool:         { name: 'Wool', w: 0.5 },
    omelette:     { name: 'Omelette', w: 0.5, food: 7, villageFood: 2, wellFed: 2 },
    wool_cloak:   { name: 'Wool cloak', w: 2.5, warm: 2, note: 'In your bag: a quarter of the chill chance, and no cold damage sleeping outside.' },
    crushed_stone:{ name: 'Crushed stone', w: 1.5 },
    paving_stone: { name: 'Paving stone', w: 2 },
    nettle_soup:  { name: 'Nettle soup', w: 1, food: 6, villageFood: 2, wellFed: 1 },
    salt:         { name: 'Salt', w: 0.5 },
    salted_fish:  { name: 'Salted fish', w: 0.5, food: 6, villageFood: 2, keeps: true },
    salted_meat:  { name: 'Salted meat', w: 0.5, food: 7, villageFood: 2, keeps: true },
    dried_berries:{ name: 'Dried berries', w: 0.3, food: 4, villageFood: 1, keeps: true },
    tincture_willow: { name: 'Willow-bark tincture', w: 0.3, heal: 18 },
    tincture_chamomile: { name: 'Chamomile tincture', w: 0.3, effect: 'rest' },
    nettle_tonic: { name: 'Vigour tonic', w: 0.3, effect: 'ap' },
    honey_roast: { name: 'Honey-glazed roast', w: 1, food: 10, effect: 'feast' },
    honeycomb:   { name: 'Wild honeycomb', w: 0.5, note: 'Rare. Found now and then while picking berries; bears hoard it.' },
    spider_venom:{ name: 'Spider venom sac', w: 0.2, note: 'Rare drop from giant spiders.' },
    truffle:     { name: 'Truffle', w: 0.3, note: 'Rare. Wild boars sometimes root one up.' },
    mallow_syrup: { name: 'Mallow syrup', w: 0.3, heal: 5, effect: 'hunger' },
    berries:     { name: 'Berries', w: 0.5, food: 2, villageFood: 0.5 },
    flax:        { name: 'Flax', w: 0.5, note: 'Wild flax. Found with wild wheat, and in flax meadows.' },
    linen:       { name: 'Linen', w: 0.5 },
    bandage:     { name: 'Linen bandage', w: 0.2, heal: 8 },
    linen_sack:  { name: 'Linen sack', w: 1, carry: 10, note: '+10 carrying capacity while it is in your bag (one sack counts).' },
    travel_cloak:{ name: 'Travel cloak', w: 2, warm: true, note: 'In your bag: half the chance of a winter chill, and half the cold damage sleeping outside.' },
    plank:       { name: 'Plank', w: 2 },
    charcoal:    { name: 'Charcoal', w: 1, note: 'Burns hotter than wood. Smiths smelt iron with it instead of coal.' },
    nails:       { name: 'Nails', w: 0.1 },
    feather:     { name: 'Feather', w: 0.05 },
    fletched_arrow: { name: 'Fletched arrow', w: 0.05, arrow: true, fletched: true, note: 'Hunting uses up one per try. With a crude bow, 85% of shots hit instead of 65%.' },
    meat_pie:    { name: 'Minced meat pie', w: 1.5, food: 14, villageFood: 4, wellFed: 5 },
    honey_cake:  { name: 'Honey cake', w: 0.5, food: 8, villageFood: 2, wellFed: 3 },
    wolf_pelt:   { name: 'Wolf pelt', w: 1.5, note: 'Taken from wolves. Hunters tan it; farmers and merchants line cloaks with it.' },
    bear_pelt:   { name: 'Dire bear pelt', w: 4, note: 'A huge, warm pelt from a dire bear.' },
    spider_silk: { name: 'Spider silk', w: 0.2, note: 'Strong, fine silk from giant spiders. Fishing line and bowstrings.' },
    scrap_iron:  { name: 'Orc scrap iron', w: 2, note: 'Crude orc blades and buckles. A smith melts 2 into an iron bar.' },
    troll_fat:   { name: 'Troll fat', w: 1, note: 'Greasy, foul and wonderful for ointments.' },
    fur_cloak:   { name: 'Fur-lined cloak', w: 3, warm: 2, note: 'In your bag: a quarter of the chill chance, and no cold damage sleeping outside.' },
    fish_oil:    { name: 'Fish oil', w: 0.5, note: 'Rendered by fishermen from 3 fish. Cooks fry with it, healers make salves and balms, smiths oil repair kits.' },
    fried_fish:  { name: 'Fried fish', w: 1, food: 9, villageFood: 2, wellFed: 2 },
    fish_pie:    { name: 'Fish pie', w: 1.5, food: 14, villageFood: 4, wellFed: 3 },
    fever_draught: { name: 'Fever draught', w: 0.3, heal: 4, effect: 'chill' },
    warming_balm: { name: 'Warming balm', w: 0.3, effect: 'warm' },
    wheat:       { name: 'Wheat', w: 1, villageFood: 1 },
    cooked_fish: { name: 'Cooked fish', w: 1, food: 6, villageFood: 2 }, // legacy, no longer cooked
    cooked_meat: { name: 'Cooked meat', w: 1, food: 8, villageFood: 2 },
    bread:       { name: 'Bread', w: 1, food: 7, villageFood: 3 },
    travel_ration:{ name: 'Travel ration', w: 0.5, food: 4, villageFood: 2, note: 'You eat one at the end of every season you spend outside the village.' },
    stew:        { name: 'Hunter\'s stew', w: 1, food: 16, villageFood: 4, wellFed: 3 },
    poultice:    { name: 'Herb poultice', w: 0.5, heal: 10 },
    salve:       { name: 'Healing salve', w: 0.5, heal: 25 },
    copper_bar:  { name: 'Copper bar', w: 2 },
    iron_bar:    { name: 'Iron bar', w: 2 },
    leather:     { name: 'Leather', w: 1 },
    small_skin:  { name: 'Small skin', w: 0.5 },
    tent:        { name: 'Tent & bedroll', w: 5, note: 'Pitch it to make a camp.' },
    // tools: used automatically from your bag
    // Gathering tools. Woodcutting, mining, fishing and hunting need one in your bag; better tools gather more.
    crude_axe:   { name: 'Crude axe', w: 2, tool: 'woodcutting', bonus: 0, crude: true, dur: 20 },
    crude_pick:  { name: 'Crude pickaxe', w: 2, tool: 'mining', bonus: 0, crude: true, dur: 20 },
    fishing_rod: { name: 'Crude fishing rod', w: 1, tool: 'fishing', bonus: 0, crude: true, dur: 20 },
    fine_rod:    { name: 'Fine fishing rod', w: 1, tool: 'fishing', bonus: 1, dur: 60 },
    crude_bow:   { name: 'Crude bow', w: 1, tool: 'hunting', bonus: 0, crude: true, dur: 20 },
    hunting_bow: { name: 'Hunting bow', w: 1, tool: 'hunting', bonus: 1, dur: 60 },
    crude_arrow: { name: 'Crude arrow', w: 0.05, arrow: true, note: 'Hunting uses up one arrow per try.' },
    cooking_kit: { name: 'Cooking kit', w: 3, dur: 40, note: 'Pots, pans and spices. Needed for complex recipes like travel rations.' },
    lockpicks:   { name: 'Lockpicks', w: 0.2, note: 'Iron picks only a rogue knows how to use. They sometimes break.' },
    grinding_stone: { name: 'Grinding stone', w: 2 },
    repair_kit:  { name: 'Repair kit', w: 2 },
    locked_box:  { name: 'Locked box', w: 2, note: 'Something rattles inside. A rogue with lockpicks can open it.' },
    copper_axe:  { name: 'Copper axe', w: 2, tool: 'woodcutting', bonus: 1, dur: 50 },
    copper_pick: { name: 'Copper pickaxe', w: 2, tool: 'mining', bonus: 1, dur: 50 },
    iron_axe:    { name: 'Iron axe', w: 2, tool: 'woodcutting', bonus: 2, dur: 100 },
    iron_pick:   { name: 'Iron pickaxe', w: 2, tool: 'mining', bonus: 2, dur: 100 },
    // gear
    club:        { name: 'Wooden club', w: 2, slot: 'weapon', atk: 1, dmg: 1, dur: 30 },
    copper_sword:{ name: 'Copper sword', w: 2, slot: 'weapon', atk: 4, dmg: 2, req: { attack: 1 }, dur: 60 },
    iron_sword:  { name: 'Iron sword', w: 3, slot: 'weapon', atk: 9, dmg: 4, req: { attack: 15 }, dur: 120 },
    leather_armor:{ name: 'Leather armour', w: 3, slot: 'armor', def: 3, dur: 40 },
    copper_armor:{ name: 'Copper armour', w: 6, slot: 'armor', def: 7, req: { defence: 10 }, dur: 80 },
    iron_armor:  { name: 'Iron armour', w: 8, slot: 'armor', def: 12, req: { defence: 20 }, dur: 150 },
    lucky_charm: { name: 'Lucky charm', w: 0.2, slot: 'trinket', atk: 2, def: 2 },
    old_amulet:  { name: 'Old amulet', w: 0.2, slot: 'trinket', def: 4, hp: 5 },
    wolf_fang:   { name: 'Wolf-fang necklace', w: 0.2, slot: 'trinket', atk: 3 }
  };

  // ---------- Item descriptions (shown in the bag and item popups) ----------
  C.ITEM_DESC = {
    coin: 'Silver coins. Found in sunken purses, ruins, shipwrecks and locked boxes, paid for quests, and earned by selling to the market or other players.',
    wood: 'Logs from a grove. Used for building, crude tools, arrows, fuel and most crafting.',
    stone: 'Rough stone from an outcrop. Used for buildings and crude tools.',
    copper_ore: 'Smelt 2 at the forge into a copper bar (smiths only).',
    coal: 'Fuel for smelting iron. Found in the borderlands and beyond.',
    iron_ore: 'Smelt with coal into iron bars (smiths only). Found in the wilds.',
    gold_ore: 'Rare and valuable. Needed for the bank; worth trading.',
    fish: 'Raw fish. Cook it into cooked meat, or give it to the village as food.',
    raw_meat: 'Meat from small game and wolves. Cook it into cooked meat.',
    boar_meat: 'A big cut of boar. Cooks into 2 cooked meat.',
    hide: 'A large animal hide. A hunter tans it into leather.',
    herbs: 'A bundle of mixed herbs from older days.',
    wintergreen: 'A low evergreen with red berries and a sharp smell, found under the snow in winter and early spring. Healers brew it with willow bark into a fever draught when chamomile is long gone.',
    mushrooms: 'Mushrooms from the forest floor, up in spring and autumn. Edible raw in a pinch; cooks turn them into soup.',
    mushroom_soup: 'A thick soup of forest mushrooms and wheat, made by a cook. Eat it for supper and you start next season well fed: +2 AP.',
    egg: 'Fresh from a coop. Cooks make omelettes; the village eats them too.',
    wool: 'Shorn from sheep. Farmers and merchants make warm wool cloaks from it.',
    omelette: 'Eggs and wheat in a hot pan, made by a cook. Eat it for supper: +2 AP next season.',
    wool_cloak: 'A thick wool cloak. Kept in your bag: a quarter of the chill chance, and no cold damage sleeping outside.',
    crushed_stone: 'Stone broken small by a smith. Gravel roads need it.',
    paving_stone: 'Square-cut stone from a smith\'s forge. Paved roads need it.',
    nettle_soup: 'Green soup of young nettles and bread, made by a cook. Eat it for supper: +1 AP next season.',
    salt: 'Scraped from salt pans by the sea. Fishermen, hunters and cooks use it to salt fish and meat so they keep.',
    salted_fish: 'Fish packed in salt. It keeps: out in the wilds you eat it instead of a travel ration if you have none, and given to the village in winter it counts half again.',
    salted_meat: 'Meat packed in salt. It keeps: out in the wilds you eat it instead of a travel ration if you have none, and given to the village in winter it counts half again.',
    dried_berries: 'Berries dried by the fire. They keep: out in the wilds you eat them instead of a travel ration if you have none, and given to the village in winter they count half again.',
    yarrow: 'Feathery white flowers that stop bleeding. The base of poultices and salves.',
    chamomile: 'Small daisy-like flowers that calm the body. Brewed into a tincture that makes rest twice as healing.',
    willow_bark: 'Bitter inner bark of the willow that eases pain. Steeped into a strong healing tincture, and part of salves.',
    nettle: 'Stinging leaves full of strength. Brewed into a tonic that gives back a little energy, and adds body to a stew.',
    marsh_mallow: 'A soft swamp root that soothes an empty belly. Boiled into a syrup that eases hunger.',
    tincture_willow: 'A bitter tincture that dulls pain and closes wounds. Heals a good amount, more with Healing.',
    tincture_chamomile: 'A calming tincture. Drink it, and your next rest heals twice as much.',
    nettle_tonic: 'A bitter, fiery tonic of nettle, honey and a drop of spider venom. Gives 5 action points. Only one tonic works per season.',
    honey_roast: 'Boar roasted with truffle and a honey glaze. Heals, and gives 5 action points. Only one feast works per season, separate from the healer\'s tonic.',
    firewood: 'Split logs. A woodsman makes 4 from 1 wood. Home workstations burn 1 per craft to give their bonus.',
    honeycomb: 'Wild honeycomb. A rare find while picking berries; bears often carry some. Used by healers and cooks.',
    spider_venom: 'A venom sac from a giant spider. Rare. In tiny doses healers use it to wake the body.',
    truffle: 'A knobbly, fragrant fungus. Wild boars sometimes root one up. Prized by cooks.',
    mallow_syrup: 'A sweet, thick syrup. Eases one season of stacked hunger and heals a little.',
    berries: 'Wild berries. Edible in a pinch and used in some recipes.',
    flax: 'Long-stemmed wild flax. A farmer spins and weaves 3 into a bolt of linen.',
    linen: 'Woven flax cloth, made by farmers. Healers make bandages from it; farmers and merchants sew sacks and cloaks.',
    bandage: 'A clean linen strip with crushed yarrow. Heals a little and dresses a wound at once.',
    linen_sack: 'A stout sack of linen with leather straps. +10 carrying capacity while it is in your bag. Only one counts.',
    travel_cloak: 'A lined linen cloak with a leather hood. Kept in your bag, it halves your chance of a winter chill and the cold you take sleeping outside.',
    plank: 'Sawn timber, made by woodsmen from 2 wood. Needed for the bigger town hall upgrades, the auction house, garrison and second home workstations.',
    charcoal: 'Wood slow-burned by a woodsman. Smiths smelt iron with 2 charcoal instead of 1 coal, so iron no longer needs a trip to the borderlands for coal.',
    nails: 'Copper nails, made by smiths. Needed for the bigger town hall upgrades and some home workstations.',
    feather: 'Feathers from birds and game, found while hunting. Hunters fletch arrows with them.',
    fletched_arrow: 'A straight arrow with proper fletching, made by hunters. With a crude bow, 85% of shots hit instead of 65%.',
    meat_pie: 'Finely minced meat in a thick crust, baked by a cook. The most filling supper there is: eat it and you start next season well fed, +5 AP.',
    honey_cake: 'A sticky cake of wheat and wild honey. Eat it for supper and you start next season well fed: +3 AP.',
    wolf_pelt: 'A grey wolf pelt. A hunter tans it into 2 leather; farmers and merchants line a fur cloak with it. Soldiers bring them back from wolf dens.',
    bear_pelt: 'The pelt of a dire bear. Lines the warmest cloak there is.',
    spider_silk: 'Silk from a giant spider\'s web. Fishermen string fine rods with it and hunters string hunting bows, no leather needed.',
    scrap_iron: 'Crude iron from orc raiders. A smith melts 2 with 1 firewood into an iron bar: no ore, no coal.',
    troll_fat: 'Rendered from bog trolls. Healers make salves from it without an infirmary, and warming balm without fish oil.',
    fur_cloak: 'A linen cloak lined with fur. Kept in your bag: a quarter of the chill chance, and no cold damage sleeping outside.',
    fish_oil: 'Golden oil rendered from fish by a fisherman. Cooks fry fish and bake pies with it, healers make salves and warming balms, and smiths need it for repair kits.',
    fried_fish: 'Fish fried crisp in fish oil by a cook. Eat it for supper and you start next season well fed: +2 AP.',
    fish_pie: 'Fish and wheat baked in a pie with a splash of fish oil. Eat it for supper and you start next season well fed: +3 AP.',
    fever_draught: 'A bitter draught of willow bark and chamomile. Cures a winter chill at once and gives back the AP it cost you this season.',
    warming_balm: 'Fish oil and nettle rubbed into the skin. Use it in winter: you sleep warm outside without a camp and cannot catch a chill at that season\'s end.',
    wheat: 'Grain. Bake 2 into bread.',
    cooked_fish: 'An old-style cooked fish. Edible.',
    cooked_meat: 'Roasted meat or fish. Eat it to heal, or use it in travel rations.',
    bread: 'A hearty loaf. Eat it to heal, or use it in travel rations.',
    travel_ration: 'Packed food for the road. You eat one automatically at the end of every season you spend outside the village. Without one you go hungry, and hunger stacks.',
    stew: 'A rich hunter\'s stew. Heals a lot. Eat it for supper and you start next season well fed: +3 AP.',
    poultice: 'Crushed yarrow wrapped in cloth. Use it to heal wounds; heals more the higher your Healing.',
    salve: 'A strong healing ointment of yarrow and willow in fish oil. Use it to heal a lot of health; heals more the higher your Healing.',
    copper_bar: 'Smelted copper. Smiths forge it into tools, weapons, armour and cooking kits.',
    iron_bar: 'Smelted iron. Smiths forge it into strong gear and lockpicks.',
    leather: 'Tanned from hides or small skins by hunters. Used for bows, armour, tents and fine rods.',
    small_skin: 'Skins from rabbits and other small game. A hunter tans 3 into leather.',
    tent: 'Made by hunters. Pitch it on a hex to make a camp: claims the hex, +1 gathering there, better rest, a stash, and safe winter sleep.',
    crude_axe: 'A sharp stone on a stick. Lets you cut wood, but about one swing in three gets nothing.',
    crude_pick: 'A stone pick. Lets you mine stone and ore, but about one swing in three gets nothing.',
    fishing_rod: 'A stick and some line. Lets you fish, but about one try in three lands nothing. Fishermen make better rods.',
    fine_rod: 'A well-made rod. Lets you fish and catches more. Made by fishermen.',
    crude_bow: 'A rough bow. Lets you hunt, but about one shot in three misses (fletched arrows help). Each try uses an arrow.',
    hunting_bow: 'A proper hunting bow. Hunts better than a crude bow. Made by hunters.',
    crude_arrow: 'Whittled wood arrows. Hunting uses up one per try.',
    cooking_kit: 'Pots, pans and spices. Needed in your bag to cook complex recipes like travel rations and stew.',
    grinding_stone: 'A whetstone cut by a smith. A smith uses one to repair or top up a tool, weapon or armour.',
    repair_kit: 'A smith-made kit of files, rivets and fish oil. Anyone can use it anywhere to fully repair one tool, weapon or armour, even a broken one.',
    lockpicks: 'Iron picks. A rogue uses them to open locked boxes. They sometimes snap.',
    locked_box: 'Found in ruins. Something rattles inside. Only a rogue can open it, or post it at the village for a rogue to open for a fee.',
    copper_axe: 'A copper axe. Cuts more wood per swing than a crude axe.',
    copper_pick: 'A copper pickaxe. Mines more per swing than a crude pick.',
    iron_axe: 'An iron axe. Cuts much more wood per swing.',
    iron_pick: 'An iron pickaxe. Mines much more per swing.',
    club: 'A heavy wooden club. A basic weapon.',
    copper_sword: 'A copper blade. A solid early weapon.',
    iron_sword: 'An iron sword. Hits hard and true.',
    leather_armor: 'Light leather armour. Makes you harder to hit.',
    copper_armor: 'Copper scale armour. Good protection.',
    iron_armor: 'Iron plate. Heavy, and the best protection so far.',
    lucky_charm: 'A trinket that seems to bring luck in a fight.',
    old_amulet: 'An old amulet from a barrow. Protects and toughens its wearer.',
    wolf_fang: 'A necklace of wolf fangs. Makes your attacks sharper.'
  };

  // ---------- Recipes ----------
  // where: 'fire' = village or your camp. 'forge'/'workshop'/'infirmary' = that village building.
  C.RECIPES = [
    { id: 'cook_fish',   skill: 'cooking', lvl: 1,  xp: 12, where: 'fire', in: { fish: 1 }, out: { cooked_meat: 1 } },
    { id: 'cooked_meat', skill: 'cooking', lvl: 1,  xp: 12, where: 'fire', in: { raw_meat: 1 }, out: { cooked_meat: 1 } },
    { id: 'cook_boar',   skill: 'cooking', lvl: 4,  xp: 24, where: 'fire', in: { boar_meat: 1 }, out: { cooked_meat: 2 } },
    { id: 'bread',       skill: 'cooking', lvl: 3,  xp: 18, where: 'fire', in: { wheat: 2 }, out: { bread: 1 } },
    { id: 'travel_ration', skill: 'cooking', lvl: 1, xp: 40, where: 'fire', tool: 'cooking_kit', in: { bread: 2, cooked_meat: 2 }, out: { travel_ration: 2 } },
    { id: 'fried_fish',  skill: 'cooking', lvl: 4,  xp: 20, where: 'fire', in: { fish: 2, fish_oil: 1 }, out: { fried_fish: 2 } },
    { id: 'fish_pie',    skill: 'cooking', lvl: 10, xp: 34, where: 'fire', tool: 'cooking_kit', in: { fish: 2, wheat: 2, fish_oil: 1 }, out: { fish_pie: 1 } },
    { id: 'stew',        skill: 'cooking', lvl: 18, xp: 35, where: 'fire', tool: 'cooking_kit', in: { raw_meat: 2, nettle: 1, wheat: 1 }, out: { stew: 1 } },
    { id: 'poultice',    skill: 'healing', lvl: 1,  xp: 12, where: 'any',  in: { yarrow: 2 }, out: { poultice: 1 } },
    { id: 'tincture_willow', skill: 'healing', lvl: 3, xp: 18, where: 'fire', in: { willow_bark: 2 }, out: { tincture_willow: 1 } },
    { id: 'tincture_chamomile', skill: 'healing', lvl: 5, xp: 18, where: 'fire', in: { chamomile: 2 }, out: { tincture_chamomile: 1 } },
    { id: 'nettle_tonic', skill: 'healing', lvl: 15, xp: 60, where: 'fire', in: { nettle: 3, honeycomb: 1, spider_venom: 1 }, out: { nettle_tonic: 1 } },
    { id: 'honey_roast', skill: 'cooking', lvl: 15, xp: 60, where: 'fire', tool: 'cooking_kit', in: { boar_meat: 1, bread: 2, truffle: 1, honeycomb: 1 }, out: { honey_roast: 1 } },
    { id: 'mallow_syrup', skill: 'healing', lvl: 10, xp: 26, where: 'fire', in: { marsh_mallow: 2, berries: 2 }, out: { mallow_syrup: 1 } },
    { id: 'salve',       skill: 'healing', lvl: 12, xp: 30, where: 'infirmary', in: { yarrow: 2, willow_bark: 1, fish_oil: 1 }, out: { salve: 1 } },
    { id: 'fever_draught', skill: 'healing', lvl: 6, xp: 22, where: 'fire', in: { willow_bark: 1, chamomile: 1 }, out: { fever_draught: 1 } },
    { id: 'warming_balm', skill: 'healing', lvl: 8, xp: 24, where: 'fire', in: { fish_oil: 1, nettle: 2 }, out: { warming_balm: 1 } },
    { id: 'linen',       skill: 'tailoring', lvl: 1, xp: 12, where: 'any', in: { flax: 3 }, out: { linen: 1 } },
    { id: 'linen_sack',  skill: 'tailoring', lvl: 1, xp: 30, where: 'any', in: { linen: 2, leather: 1 }, out: { linen_sack: 1 } },
    { id: 'travel_cloak',skill: 'tailoring', lvl: 5, xp: 45, where: 'any', in: { linen: 3, leather: 1 }, out: { travel_cloak: 1 } },
    { id: 'bandage',     skill: 'healing', lvl: 4, xp: 14, where: 'any', in: { linen: 1, yarrow: 1 }, out: { bandage: 2 } },
    { id: 'plank',       skill: 'construction', lvl: 3, xp: 8, where: 'any', in: { wood: 2 }, out: { plank: 1 } },
    { id: 'charcoal',    skill: 'woodcutting', lvl: 6, xp: 10, where: 'fire', in: { wood: 3 }, out: { charcoal: 3 } },
    { id: 'nails',       skill: 'smithing', lvl: 5, xp: 14, where: 'forge', in: { copper_bar: 1 }, out: { nails: 12 } },
    { id: 'fletched_arrow', skill: 'hunting', lvl: 5, xp: 8, where: 'any', in: { wood: 1, feather: 2 }, out: { fletched_arrow: 6 } },
    { id: 'meat_pie',    skill: 'cooking', lvl: 8, xp: 36, ap: 2, where: 'fire', tool: 'cooking_kit', in: { raw_meat: 4, wheat: 1 }, out: { meat_pie: 1 } },
    { id: 'honey_cake',  skill: 'cooking', lvl: 8, xp: 30, where: 'fire', in: { wheat: 2, honeycomb: 1 }, out: { honey_cake: 2 } },
    { id: 'leather_pelt', skill: 'hunting', lvl: 1, xp: 14, where: 'any', in: { wolf_pelt: 1 }, out: { leather: 2 } },
    { id: 'fur_cloak',   skill: 'tailoring', lvl: 10, xp: 55, where: 'any', in: { linen: 2, wolf_pelt: 2 }, out: { fur_cloak: 1 } },
    { id: 'fur_cloak_bear', skill: 'tailoring', lvl: 10, xp: 55, where: 'any', in: { linen: 2, bear_pelt: 1 }, out: { fur_cloak: 1 } },
    { id: 'fine_rod_silk', skill: 'fishing', lvl: 8, xp: 30, where: 'any', in: { wood: 2, spider_silk: 2 }, out: { fine_rod: 1 } },
    { id: 'hunting_bow_silk', skill: 'hunting', lvl: 6, xp: 25, where: 'any', in: { wood: 3, spider_silk: 2 }, out: { hunting_bow: 1 } },
    { id: 'iron_bar_scrap', skill: 'smithing', lvl: 10, xp: 26, where: 'forge', in: { scrap_iron: 2, firewood: 1 }, out: { iron_bar: 1 } },
    { id: 'salve_troll', skill: 'healing', lvl: 8, xp: 28, where: 'fire', in: { troll_fat: 1, yarrow: 2 }, out: { salve: 1 } },
    { id: 'warming_balm_troll', skill: 'healing', lvl: 8, xp: 24, where: 'fire', in: { troll_fat: 1, nettle: 1 }, out: { warming_balm: 1 } },
    { id: 'fever_draught_winter', skill: 'healing', lvl: 6, xp: 22, where: 'fire', in: { willow_bark: 1, wintergreen: 1 }, out: { fever_draught: 1 } },
    { id: 'mushroom_soup', skill: 'cooking', lvl: 5, xp: 22, where: 'fire', in: { mushrooms: 3, wheat: 1 }, out: { mushroom_soup: 2 } },
    { id: 'omelette', skill: 'cooking', lvl: 4, xp: 18, where: 'fire', in: { egg: 3, wheat: 1 }, out: { omelette: 2 } },
    { id: 'wool_cloak', skill: 'tailoring', lvl: 8, xp: 50, where: 'any', in: { wool: 4, leather: 1 }, out: { wool_cloak: 1 } },
    { id: 'crushed_stone', skill: 'smithing', lvl: 4, xp: 10, where: 'any', in: { stone: 3 }, out: { crushed_stone: 2 } },
    { id: 'paving_stone', skill: 'smithing', lvl: 14, xp: 18, where: 'forge', in: { stone: 4 }, out: { paving_stone: 2 } },
    { id: 'nettle_soup', skill: 'cooking', lvl: 2, xp: 14, where: 'fire', in: { nettle: 3, bread: 1 }, out: { nettle_soup: 2 } },
    { id: 'linen_nettle', skill: 'tailoring', lvl: 4, xp: 14, where: 'any', in: { nettle: 4 }, out: { linen: 1 } },
    { id: 'salted_fish', skill: 'cooking', lvl: 2, xp: 12, where: 'any', in: { fish: 2, salt: 1 }, out: { salted_fish: 2 } },
    { id: 'salted_meat', skill: 'cooking', lvl: 2, xp: 12, where: 'any', in: { raw_meat: 2, salt: 1 }, out: { salted_meat: 2 } },
    { id: 'dried_berries', skill: 'cooking', lvl: 1, xp: 8, where: 'fire', in: { berries: 4 }, out: { dried_berries: 2 } },
    { id: 'fish_oil',    skill: 'fishing', lvl: 3, xp: 14, where: 'fire', in: { fish: 3 }, out: { fish_oil: 1 } },
    { id: 'firewood',    skill: 'woodcutting', lvl: 1, xp: 4, where: 'any', in: { wood: 1 }, out: { firewood: 4 } },
    { id: 'leather',     skill: 'hunting', lvl: 1, xp: 10, where: 'any',  in: { hide: 1 }, out: { leather: 1 } },
    { id: 'leather_skins', skill: 'hunting', lvl: 1, xp: 10, where: 'any', in: { small_skin: 3 }, out: { leather: 1 } },
    { id: 'fishing_rod', skill: 'crafting', lvl: 1, xp: 15, where: 'any',  in: { wood: 2 }, out: { fishing_rod: 1 } },
    { id: 'crude_axe',   skill: 'crafting', lvl: 1, xp: 15, where: 'any',  in: { wood: 1, stone: 2 }, out: { crude_axe: 1 } },
    { id: 'crude_pick',  skill: 'crafting', lvl: 1, xp: 15, where: 'any',  in: { wood: 1, stone: 2 }, out: { crude_pick: 1 } },
    { id: 'crude_bow',   skill: 'crafting', lvl: 1, xp: 15, where: 'any',  in: { wood: 3 }, out: { crude_bow: 1 } },
    { id: 'crude_arrow', skill: 'crafting', lvl: 1, xp: 6,  where: 'any',  in: { wood: 1 }, out: { crude_arrow: 5 } },
    { id: 'fine_rod',    skill: 'fishing',  lvl: 8, xp: 30, where: 'workshop', in: { wood: 2, leather: 1 }, out: { fine_rod: 1 } },
    { id: 'grinding_stone', skill: 'smithing', lvl: 1, xp: 12, where: 'any', in: { stone: 3 }, out: { grinding_stone: 1 } },
    { id: 'repair_kit', skill: 'smithing', lvl: 8, xp: 45, where: 'forge', in: { copper_bar: 2, grinding_stone: 2, leather: 1, fish_oil: 1 }, out: { repair_kit: 1 } },
    { id: 'cooking_kit', skill: 'smithing', lvl: 4, xp: 30, where: 'forge', in: { copper_bar: 3 }, out: { cooking_kit: 1 } },
    { id: 'lockpicks',   skill: 'smithing', lvl: 16, xp: 40, where: 'forge', in: { iron_bar: 1 }, out: { lockpicks: 2 } },
    { id: 'club',        skill: 'crafting', lvl: 1, xp: 10, where: 'any',  in: { wood: 2 }, out: { club: 1 } },
    { id: 'hunting_bow', skill: 'hunting', lvl: 6, xp: 25, where: 'workshop', in: { wood: 3, leather: 1 }, out: { hunting_bow: 1 } },
    { id: 'leather_armor', skill: 'crafting', lvl: 8, xp: 40, where: 'workshop', in: { leather: 4 }, out: { leather_armor: 1 } },
    { id: 'tent',        skill: 'hunting', lvl: 4, xp: 45, where: 'any', in: { leather: 3, wood: 2 }, out: { tent: 1 } },
    { id: 'copper_bar',  skill: 'smithing', lvl: 1,  xp: 12, where: 'forge', in: { copper_ore: 2, firewood: 1 }, out: { copper_bar: 1 } },
    { id: 'copper_axe',  skill: 'smithing', lvl: 3,  xp: 25, where: 'forge', in: { copper_bar: 2, wood: 1 }, out: { copper_axe: 1 } },
    { id: 'copper_pick', skill: 'smithing', lvl: 3,  xp: 25, where: 'forge', in: { copper_bar: 2, wood: 1 }, out: { copper_pick: 1 } },
    { id: 'copper_sword',skill: 'smithing', lvl: 6,  xp: 35, where: 'forge', in: { copper_bar: 3 }, out: { copper_sword: 1 } },
    { id: 'copper_armor',skill: 'smithing', lvl: 10, xp: 55, where: 'forge', in: { copper_bar: 5 }, out: { copper_armor: 1 } },
    { id: 'iron_bar',    skill: 'smithing', lvl: 15, xp: 30, where: 'forge', in: { iron_ore: 2, coal: 1 }, out: { iron_bar: 1 } },
    { id: 'iron_bar_charcoal', skill: 'smithing', lvl: 15, xp: 30, where: 'forge', in: { iron_ore: 2, charcoal: 2 }, out: { iron_bar: 1 } },
    { id: 'iron_axe',    skill: 'smithing', lvl: 18, xp: 50, where: 'forge', in: { iron_bar: 2, wood: 1 }, out: { iron_axe: 1 } },
    { id: 'iron_pick',   skill: 'smithing', lvl: 18, xp: 50, where: 'forge', in: { iron_bar: 2, wood: 1 }, out: { iron_pick: 1 } },
    { id: 'iron_sword',  skill: 'smithing', lvl: 20, xp: 70, where: 'forge', in: { iron_bar: 3 }, out: { iron_sword: 1 } },
    { id: 'iron_armor',  skill: 'smithing', lvl: 25, xp: 100, where: 'forge', in: { iron_bar: 5 }, out: { iron_armor: 1 } }
  ];

  // ---------- How recipes are learned ----------
  // start: classes that know it from day one. auto: learned automatically at this skill level.
  // scroll: a recipe scroll sold at the market for these goods (scrolls can also be found in ruins and traded).
  // A recipe with none of these can only come from a scroll found in ruins.
  C.RECIPE_LEARN = {
    cook_fish:    { start: ['fisherman', 'farmer', 'cook'], auto: 3 },
    cooked_meat:  { start: ['hunter', 'farmer', 'cook'], auto: 3 },
    cook_boar:    { start: ['hunter', 'cook'], auto: 6 },
    bread:        { start: ['farmer', 'cook'], auto: 12 },
    travel_ration:{ start: ['cook'] },
    stew:         { start: ['cook'], scroll: { cooked_meat: 4, nettle: 4 } },
    fried_fish:   { start: ['cook'] },
    fish_pie:     { start: ['cook'] },
    fish_oil:     { start: ['fisherman'] },
    linen:        { start: ['farmer'] },
    fever_draught_winter: { start: ['healer'] },
    mushroom_soup: { start: ['cook'] },
    nettle_soup: { start: ['cook'] },
    omelette: { start: ['cook'] },
    wool_cloak: { start: ['farmer', 'merchant'] },
    crushed_stone: { start: ['smith'] },
    paving_stone: { start: ['smith'] },
    linen_nettle: { start: ['farmer', 'merchant'] },
    salted_fish: { start: ['fisherman', 'cook'] },
    salted_meat: { start: ['hunter', 'cook'] },
    dried_berries: { start: ['farmer', 'cook', 'healer', 'fisherman', 'hunter', 'woodsman', 'smith', 'merchant', 'soldier', 'rogue'] },
    leather_pelt: { start: ['hunter'] },
    fur_cloak:    { start: ['farmer', 'merchant'] },
    fur_cloak_bear: { start: ['farmer', 'merchant'] },
    fine_rod_silk: { start: ['fisherman'] },
    hunting_bow_silk: { start: ['hunter'] },
    iron_bar_scrap: { start: ['smith'] },
    salve_troll:  { start: ['healer'] },
    warming_balm_troll: { start: ['healer'] },
    linen_sack:   { start: ['farmer', 'merchant'] },
    travel_cloak: { start: ['farmer', 'merchant'] },
    bandage:      { start: ['healer'] },
    plank:        { start: ['woodsman'] },
    charcoal:     { start: ['woodsman'] },
    nails:        { start: ['smith'] },
    iron_bar_charcoal: { start: ['smith'] },
    fletched_arrow: { start: ['hunter'] },
    meat_pie:     { start: ['cook'] },
    honey_cake:   { start: ['cook'] },
    fever_draught:{ start: ['healer'] },
    warming_balm: { start: ['healer'] },
    tincture_willow: { start: ['healer'] },
    tincture_chamomile: { start: ['healer'] },
    nettle_tonic: { start: ['healer'] },
    honey_roast:  { start: ['cook'] },
    mallow_syrup: { start: [], auto: 10 },
    poultice:     { start: ['healer'] },
    salve:        { start: [], auto: 12 },
    firewood:     { start: ['woodsman'] },
    leather:      { start: ['hunter'] },
    leather_skins:{ start: ['hunter'] },
    fishing_rod:  { everyone: true },
    crude_axe:    { everyone: true },
    crude_pick:   { everyone: true },
    crude_bow:    { everyone: true },
    crude_arrow:  { everyone: true },
    fine_rod:     { start: ['fisherman'] },
    cooking_kit:  { start: ['smith'] },
    grinding_stone: { start: ['smith'] },
    repair_kit:   { auto: 8 },
    lockpicks:    { auto: 16 },
    club:         { everyone: true },
    hunting_bow:  { start: ['hunter'] },
    leather_armor:{ start: [], scroll: { leather: 6, hide: 4 } },
    tent:         { start: ['hunter'] },
    copper_bar:   { start: ['smith'], auto: 3 },
    copper_axe:   { start: ['smith'] },
    copper_pick:  { start: ['smith'] },
    copper_sword: { start: ['smith'], auto: 6 },
    copper_armor: { start: [], scroll: { copper_bar: 6, leather: 4 } },
    iron_bar:     { start: [], auto: 15 },
    iron_axe:     { start: [], scroll: { iron_bar: 3, wood: 10 } },
    iron_pick:    { start: [], scroll: { iron_bar: 3, stone: 10 } },
    iron_sword:   { start: [], scroll: { iron_bar: 4, copper_bar: 4 } },
    iron_armor:   { start: [] }
  };
  // ---------- Professions ----------
  // Anyone can make crude tools. Better tools in a trade's category can only be made by that profession (class).
  // Later, other players will be able to buy a profession licence at the town hall.
  C.PROFESSIONS = {
    smith:     ['crushed_stone', 'paving_stone', 'grinding_stone', 'repair_kit', 'copper_bar', 'iron_bar', 'iron_bar_charcoal', 'iron_bar_scrap', 'nails', 'copper_axe', 'copper_pick', 'iron_axe', 'iron_pick', 'copper_sword', 'iron_sword', 'copper_armor', 'iron_armor', 'cooking_kit', 'lockpicks'],
    hunter:    ['hunting_bow', 'hunting_bow_silk', 'leather', 'leather_skins', 'leather_pelt', 'tent', 'fletched_arrow'],
    farmer:    ['linen', 'linen_nettle', 'wool_cloak', 'linen_sack', 'travel_cloak', 'fur_cloak', 'fur_cloak_bear'],
    merchant:  ['linen_nettle', 'wool_cloak', 'linen_sack', 'travel_cloak', 'fur_cloak', 'fur_cloak_bear'],
    fisherman: ['fine_rod', 'fine_rod_silk', 'fish_oil'],
    cook:      ['travel_ration', 'stew', 'honey_roast', 'fried_fish', 'fish_pie', 'meat_pie', 'honey_cake', 'mushroom_soup', 'nettle_soup', 'omelette'],
    woodsman:  ['firewood', 'plank', 'charcoal'],
    healer:    ['poultice', 'tincture_willow', 'tincture_chamomile', 'nettle_tonic', 'mallow_syrup', 'salve', 'fever_draught', 'fever_draught_winter', 'warming_balm', 'bandage', 'salve_troll', 'warming_balm_troll']
  };
  for (const [k, d] of Object.entries(C.ITEM_DESC)) if (C.ITEMS[k]) C.ITEMS[k].desc = d;
  // ---------- Durability ----------
  // Tools wear out with use (dur = number of uses). A worn-out tool becomes a broken one,
  // which a smith repairs with a grinding stone (for a fee) or the market repairs (pricier, costs AP).
  C.MARKET_REPAIR_AP = 3;
  C.SMITH_REPAIR_AP = 2;
  // Winter chill: at the end of each winter season a player may catch a chill (chance by where they sleep).
  // A chill costs CHILL_AP at the start of each of the next CHILL_SEASONS seasons, unless a fever draught cures it.
  C.CHILL_AP = 8; C.CHILL_SEASONS = 2;
  C.CHILL_CHANCE = { house: 0.1, village: 0.25, camp: 0.3, open: 0.4 };
  // Wounds: a fight that leaves you at half health or less wounds you. Wounded, resting and the season's
  // healing work at half strength until you are back to full health or use a healer's remedy.
  C.WOUND_AT = 0.5;
  // The village pays for crafted goods given to its public buildings (planks, nails, bars, linen, leather...):
  // this share of their worth, in bread from its stores (raw goods earn renown, not pay).
  C.COMMISSION = 0.5;
  // Soldiering: watch duty, lair bounties and raid spoils.
  C.WATCH = { ap: 5, maxShifts: 6, def: 4, soldierDef: 8, pay: 1, soldierPay: 1, xp: 14 };  // pay = bread from the village stores per shift
  C.BOUNTY = [2, 4, 7, 11, 16];   // bread the village pays for clearing a lair, by danger ring, within BOUNTY_RANGE of the village
  C.BOUNTY_RANGE = 8;
  C.RAID_SIZEUP = 0.5;            // raiders bring this share of the village's ordinary defence (people, everyone's plain fighting) on top of their threat
  C.RAID_SPOILS = 0.25;           // value of the spoils left behind by beaten raiders, as a share of their strength
  for (const [k, I] of Object.entries({ ...C.ITEMS })) if (I.dur) {
    C.ITEMS[k + '_broken'] = { name: 'Broken ' + I.name.toLowerCase(), w: I.w, broken: k, desc: 'Worn out and useless until repaired. A smith can fix it with a grinding stone, a repair kit fixes it anywhere, or the market will for a price.' };
    I.repairPrice = Math.max(2, Math.round(I.dur / 8));  // market price in food value
  }
  for (const R of C.RECIPES) {
    R.learn = C.RECIPE_LEARN[R.id] || {};
    R.prof = Object.keys(C.PROFESSIONS).filter((c) => C.PROFESSIONS[c].includes(R.id));
    const outName = C.ITEMS[Object.keys(R.out)[0]].name;
    C.ITEMS['scroll_' + R.id] = { name: 'Recipe: ' + outName, w: 0.1, scroll: R.id, note: 'Read it to learn how to make ' + outName.toLowerCase() + '.', desc: 'A recipe scroll. Read it from your bag to learn how to make ' + outName.toLowerCase() + ', or sell it at the auction house.' };
  }

  // ---------- Points of interest (inside a hex) ----------
  // kind gather: skill, lvl, item, xp, stock per season. tiers = which difficulty rings it appears in.
  C.POIS = {
    grove:      { name: 'Grove of trees', kind: 'gather', skill: 'woodcutting', lvl: 1,  item: 'wood', xp: 10, stock: [10, 16], terrain: ['forest', 'plains', 'swamp'], weight: { forest: 6, plains: 1, swamp: 1 }, yieldBonus: 1 },
    old_wood:   { name: 'Ancient hardwoods', kind: 'gather', skill: 'woodcutting', lvl: 15, item: 'wood', xp: 22, stock: [12, 18], terrain: ['forest'], weight: { forest: 2 }, minTier: 2, yieldBonus: 2 },
    rocks:      { name: 'Stone outcrop', kind: 'gather', skill: 'mining', lvl: 1,  item: 'stone', xp: 10, stock: [10, 16], terrain: ['hills', 'mountains', 'plains'], weight: { hills: 5, mountains: 4, plains: 1.5 }, yieldBonus: 1 },
    copper:     { name: 'Copper vein', kind: 'gather', skill: 'mining', lvl: 1,  item: 'copper_ore', xp: 14, stock: [6, 10], terrain: ['hills', 'mountains'], weight: { hills: 3, mountains: 2 } },
    coal:       { name: 'Coal seam', kind: 'gather', skill: 'mining', lvl: 10, item: 'coal', xp: 18, stock: [6, 10], terrain: ['hills', 'mountains', 'swamp'], weight: { hills: 2, mountains: 2, swamp: 1 }, minTier: 1 },
    iron:       { name: 'Iron vein', kind: 'gather', skill: 'mining', lvl: 15, item: 'iron_ore', xp: 24, stock: [5, 9], terrain: ['hills', 'mountains'], weight: { hills: 2, mountains: 3 }, minTier: 2 },
    gold:       { name: 'Gold vein', kind: 'gather', skill: 'mining', lvl: 30, item: 'gold_ore', xp: 40, stock: [3, 6], terrain: ['mountains'], weight: { mountains: 2 }, minTier: 3 },
    fishing:    { name: 'Fishing spot', kind: 'gather', skill: 'fishing', lvl: 1, item: 'fish', xp: 11, stock: [8, 14], terrain: ['swamp'], weight: { swamp: 2 } },
    rabbits:    { name: 'Rabbit warren', kind: 'gather', skill: 'hunting', lvl: 1, item: 'raw_meat', extra: { small_skin: 0.6, feather: 0.5 }, xp: 12, stock: [6, 10], terrain: ['plains', 'forest'], weight: { plains: 4, forest: 2 } },
    deer:       { name: 'Deer trail', kind: 'gather', skill: 'hunting', lvl: 10, item: 'raw_meat', extra: { hide: 1, feather: 0.3 }, xp: 22, stock: [5, 9], terrain: ['forest', 'hills'], weight: { forest: 3, hills: 1 }, minTier: 1 },
    herbs:      { name: 'Herb patch', kind: 'gather', skill: 'herbalism', lvl: 1, item: 'yarrow', xp: 10, stock: [8, 12], terrain: ['forest', 'swamp', 'plains'], weight: { forest: 2, swamp: 4, plains: 2 }, herb: true },
    berries:    { name: 'Berry bushes', kind: 'gather', skill: 'herbalism', lvl: 1, item: 'berries', xp: 8, stock: [8, 14], terrain: ['forest', 'plains'], weight: { forest: 2, plains: 2 }, herb: true, extra: { honeycomb: 0.03 } },
    wild_wheat: { name: 'Wild wheat', kind: 'gather', skill: 'farming', lvl: 1, item: 'wheat', xp: 10, stock: [6, 10], terrain: ['plains'], weight: { plains: 3 }, herb: true, extra: { flax: 0.35 } },
    mushrooms:  { name: 'Mushroom ring', kind: 'gather', skill: 'herbalism', lvl: 3, item: 'mushrooms', xp: 11, stock: [6, 10], terrain: ['forest', 'swamp'], weight: { forest: 2, swamp: 1 }, herb: true },
    salt_pan:   { name: 'Salt pan', kind: 'gather', skill: 'farming', lvl: 1, item: 'salt', xp: 9, stock: [6, 10], terrain: ['plains', 'swamp'], weight: { '@coast': 2.5 } },
    flax:       { name: 'Flax meadow', kind: 'gather', skill: 'farming', lvl: 3, item: 'flax', xp: 11, stock: [6, 10], terrain: ['plains', 'swamp'], weight: { plains: 2, swamp: 1 }, herb: true },
    lair:       { name: 'Monster lair', kind: 'lair', terrain: ['*'], weight: { '*': 2 } },
    ruins:      { name: 'Ruins', kind: 'ruins', terrain: ['*'], weight: { '*': 1 } },
    cache:      { name: 'Forgotten cache', kind: 'cache', terrain: ['forest', 'hills', 'mountains', 'swamp'], weight: { forest: 0.6, hills: 0.8, mountains: 0.8, swamp: 0.6 } },
    wreck:      { name: 'Shipwreck', kind: 'cache', terrain: ['@coast'], weight: { '@coast': 2.5 } }
  };

  // ---------- Monsters ----------
  C.MONSTERS = {
    wolf:     { name: 'Wolf',       tier: 0, hp: 10, atk: 3,  def: 1,  dmg: 3,  beast: true, terrain: ['forest', 'plains', 'hills'], loot: { raw_meat: [1, 1], wolf_pelt: [0, 1] }, rare: { wolf_fang: 0.04 } },
    boar:     { name: 'Wild boar',  tier: 0, hp: 13, atk: 2,  def: 3,  dmg: 3,  beast: true, terrain: ['forest', 'plains', 'swamp'], loot: { boar_meat: [1, 1], hide: [0, 1] }, rare: { truffle: 0.1 } },
    bandit:   { name: 'Bandit',     tier: 1, hp: 22, atk: 8,  def: 6,  dmg: 5,  terrain: ['*'], loot: { coin: [0, 3], copper_bar: [0, 1], bread: [0, 1], leather: [0, 1] }, rare: { lucky_charm: 0.05, copper_sword: 0.05 } },
    spider:   { name: 'Giant spider', tier: 1, hp: 18, atk: 9, def: 4,  dmg: 5,  beast: true, terrain: ['forest', 'swamp'], loot: { willow_bark: [0, 2], spider_silk: [1, 2] }, rare: { spider_venom: 0.25 } },
    orc:      { name: 'Orc raider', tier: 2, hp: 35, atk: 16, def: 14, dmg: 8,  terrain: ['hills', 'mountains', 'plains'], loot: { scrap_iron: [1, 2], cooked_meat: [0, 1] }, rare: { iron_sword: 0.03 } },
    troll:    { name: 'Bog troll',  tier: 2, hp: 50, atk: 14, def: 10, dmg: 10, beast: true, terrain: ['swamp', 'forest'], loot: { hide: [1, 2], coal: [0, 2], troll_fat: [1, 2] } },
    bear:     { name: 'Dire bear',  tier: 3, hp: 60, atk: 24, def: 20, dmg: 12, beast: true, terrain: ['forest', 'hills', 'mountains'], loot: { bear_pelt: [1, 1], hide: [1, 2], raw_meat: [2, 3] }, rare: { honeycomb: 0.5 } },
    wraith:   { name: 'Barrow wraith', tier: 3, hp: 45, atk: 28, def: 22, dmg: 12, terrain: ['*'], loot: { gold_ore: [0, 1] }, rare: { old_amulet: 0.08 } },
    wyvern:   { name: 'Wyvern',     tier: 4, hp: 90, atk: 34, def: 30, dmg: 16, beast: true, terrain: ['mountains', 'hills'], loot: { hide: [2, 4], gold_ore: [1, 2] } }
  };

  // Ruins loot tables by tier
  C.RUINS_LOOT = [
    { coin: [1, 4], copper_bar: [1, 2], bread: [1, 2], club: [0, 1], lucky_charm: [0, 1] },
    { coin: [2, 6], copper_bar: [2, 3], leather: [1, 3], poultice: [1, 2], copper_sword: [0, 1] },
    { coin: [4, 10], iron_bar: [1, 2], salve: [1, 2], copper_armor: [0, 1], old_amulet: [0, 1] },
    { coin: [6, 14], iron_bar: [2, 4], gold_ore: [1, 3], iron_sword: [0, 1] },
    { coin: [10, 20], gold_ore: [3, 5], iron_armor: [0, 1], old_amulet: [1, 1] }
  ];

  // ---------- Buildings ----------
  // public = owned by the village, anyone contributes. position = unlocked role (stage 2).
  C.BUILDINGS = {
    elder_hall: { name: "Elder's hall", public: true, start: true, desc: 'Quest board, the town map and hiring villagers.' },
    market:     { name: 'Market', public: true, start: true, desc: 'Sells travel rations in exchange for food. Gold coins arrive with the bank.' },
    fields:     { name: 'Fields', public: true, start: true, levels: 6, cost: { wood: 15 }, work: 6, desc: 'Each level grows more food every season. Work the fields to boost the harvest.' },
    palisade:   { name: 'Palisade', public: true, cost: { wood: 40 }, work: 12, desc: 'Wooden wall. +15 raid defence.' },
    forge:      { name: 'Forge', public: true, cost: { stone: 25, wood: 15 }, work: 12, desc: 'Unlocks smelting and smithing.', position: 'Master Smith' },
    workshop:   { name: 'Workshop', public: true, cost: { wood: 30, stone: 5 }, work: 10, desc: 'Unlocks advanced crafting: bows, armour, tents.', position: 'Master Crafter' },
    granary:    { name: 'Granary', public: true, cost: { wood: 30, stone: 15 }, work: 10, desc: 'Stops winter food spoilage and lets the village hold more people.', position: 'Head Farmer' },
    infirmary:  { name: 'Infirmary', public: true, cost: { wood: 25, stone: 10, yarrow: 10 }, work: 10, desc: 'Healing salves, and resting in the village heals more.', position: 'Village Healer' },
    lumber_camp:{ name: 'Lumber camp', public: true, cost: { stone: 25, wood: 10 }, work: 10, desc: '+1 wood from every grove and hardwood chop, for everyone.', position: 'Forester' },
    hunters_lodge:{ name: "Hunters' lodge", public: true, cost: { wood: 20, leather: 3 }, work: 8, desc: '+1 hunting yield for everyone.', position: 'Head Hunter' },
    watchtower: { name: 'Watchtower', public: true, levels: 2, cost: { wood: 20, stone: 20 }, work: 10, desc: '+10 raid defence. Raids are announced a season ahead. Each level lets the village protect 4 more hexes, one ring further out.', position: 'Captain of the Watch' },
    garrison:   { name: 'Garrison', public: true, cost: { wood: 30, stone: 30, plank: 8, nails: 20 }, work: 14, desc: 'Training yard. Lets anyone train combat in the village, also as a routine. +10 raid defence.', position: 'Drillmaster' },
    auction_house:{ name: 'Auction house', public: true, cost: { wood: 40, stone: 40, plank: 10, nails: 20, copper_bar: 4 }, work: 16, desc: 'Players list goods from their storage for sale. Everyone sees all offers in one place, and stock updates from the sellers\' storage automatically.', position: 'Auctioneer' },
    bank:       { name: 'Bank', public: true, cost: { stone: 200, iron_bar: 20, gold_ore: 15 }, work: 60, desc: 'Coins enter the world: the market starts paying and charging coins, and coins turn up in ruins, purses and boxes.', position: 'Banker' },
    house:      { name: 'House', public: false, cost: { wood: 20, stone: 10 }, work: 8, desc: 'Your own home: big storage, and resting there heals fully.' }
  };
  C.START_PLOTS = 10;
  C.AUCTION_TAX = 0.10;          // share of each sale's payment that goes to the village stockpile
  C.MERCHANT_TAX_DISCOUNT = 0.5;  // merchants pay half
  C.RATION_MARKET_PRICE = 8;   // food value the market wants per travel ration (a cook makes them cheaper)
  C.HUNGER_AP_PENALTY = 10;    // AP lost next season per season in a row without a meal (stacks)
  C.HUNGER_HP_PENALTY = 0.2;   // share of max health lost per season in a row spent hungry (stacks)
  C.HUNGER_MAX_STACK = 4;
  // ---------- Home workstations ----------
  // Private add-ons a player builds in their own house (needs a finished house).
  // Every station runs on firewood (the woodsman's trade):
  //   - crafting and training stations burn 1 firewood per use (bag first, then home storage); none = no bonus.
  //   - always-on stations (yield, carry, fields...) burn 1 firewood each from home at the end of every season
  //     to stay lit for the next one. A station is lit for free the season it is finished.
  //   - extra storage never needs fuel. Only that trade
  // (class, or a licence holder) can build and use them. No plot needed. Built like a house:
  // materials + work shifts. era = town hall level needed. fx = what it does:
  //   yield {skill:n}      +n per gather anywhere          gatherXp {skill:x}  +x XP from gathering
  //   craftExtra {skill:c} chance of a bonus item when crafting that skill in the village (at home)
  //   craftXp {skill:x}    +x XP when crafting that skill in the village
  //   work / fields        +x building / fields work       train  +x training XP, and train at home
  //   rest  +x of max HP when resting at home               raidDef +x your share of raid defence
  //   tax   auction tax cut   carry +n capacity   pickSafe  lockpicks break this much less   steal +x theft chance
  C.FX_PER_USE = ['craftExtra', 'craftXp', 'train'];
  C.FX_FREE = ['storage'];
  C.STATIONS = {
    smith_bellows:   { cls: 'smith', name: 'Home anvil & bellows', era: 1, cost: { stone: 20, wood: 10, copper_bar: 2, leather: 2 }, work: 6, fx: { craftExtra: { smithing: 0.25 }, craftXp: { smithing: 0.25 } }, desc: 'Smithing in the village: 25% chance of a bonus item and +25% XP.' },
    smith_sorting:   { cls: 'smith', name: 'Ore sorting bench', era: 2, cost: { wood: 20, plank: 6, stone: 30, iron_bar: 3 }, work: 12, fx: { yield: { mining: 1 } }, desc: '+1 ore or stone every time you mine, anywhere.' },
    hunter_rack:     { cls: 'hunter', name: 'Tanning rack', era: 0, cost: { wood: 15, stone: 5, hide: 3 }, work: 5, fx: { craftExtra: { hunting: 0.25 }, craftXp: { hunting: 0.25 } }, desc: 'Leatherwork in the village: 25% chance of a bonus item and +25% XP.' },
    hunter_trophy:   { cls: 'hunter', name: 'Trophy wall', era: 2, cost: { wood: 20, plank: 6, leather: 8, hide: 6 }, work: 12, fx: { yield: { hunting: 1 } }, desc: '+1 game every time you hunt, anywhere.' },
    woodsman_saw:    { cls: 'woodsman', name: 'Chopping block', era: 0, cost: { wood: 20, stone: 5 }, work: 5, fx: { craftExtra: { woodcutting: 0.25 } }, desc: 'Splitting firewood in the village: 25% chance of a bonus batch.' },
    woodsman_grind:  { cls: 'woodsman', name: 'Axe grinding wheel', era: 2, cost: { wood: 30, stone: 30, iron_bar: 2 }, work: 12, fx: { yield: { woodcutting: 1 } }, desc: '+1 wood every time you chop, anywhere.' },
    farmer_seeds:    { cls: 'farmer', name: 'Seed shelf', era: 0, cost: { wood: 20, wheat: 10 }, work: 5, fx: { fields: 0.25 }, desc: 'Your work in the fields counts 25% more toward the harvest.' },
    farmer_cellar:   { cls: 'farmer', name: 'Root cellar', era: 2, cost: { wood: 15, plank: 6, stone: 40, nails: 10 }, work: 14, fx: { yield: { farming: 1 }, craftExtra: { cooking: 0.1 } }, desc: '+1 wheat every time you gather wild wheat, and a 10% chance of a bonus item when cooking in the village.' },
    healer_drying:   { cls: 'healer', name: 'Herb drying rack', era: 0, cost: { wood: 15, yarrow: 6, chamomile: 4 }, work: 5, fx: { craftExtra: { healing: 0.25 }, craftXp: { healing: 0.25 } }, desc: 'Making medicine in the village: 25% chance of a bonus dose and +25% XP.' },
    healer_shelf:    { cls: 'healer', name: 'Apothecary shelf', era: 2, cost: { wood: 20, plank: 6, stone: 15, copper_bar: 4, marsh_mallow: 6 }, work: 12, fx: { yield: { herbalism: 1 }, rest: 0.15 }, desc: '+1 herb or berry every time you pick, anywhere. Resting at home heals 15% more.' },
    fisher_bait:     { cls: 'fisherman', name: 'Bait barrel', era: 0, cost: { wood: 15, fish: 6 }, work: 4, fx: { fishChance: 0.25 }, desc: '25% chance of an extra fish every time you fish, anywhere.' },
    fisher_loft:     { cls: 'fisherman', name: 'Net loft', era: 2, cost: { wood: 20, plank: 6, linen: 6, leather: 4 }, work: 12, fx: { yield: { fishing: 1 } }, desc: '+1 fish every time you fish, anywhere.' },
    cook_spice:      { cls: 'cook', name: 'Spice rack', era: 0, cost: { wood: 15, nettle: 5, chamomile: 5 }, work: 5, fx: { craftExtra: { cooking: 0.25 }, craftXp: { cooking: 0.25 } }, desc: 'Cooking in the village: 25% chance of a bonus portion and +25% XP.' },
    cook_oven:       { cls: 'cook', name: 'Bread oven', era: 2, cost: { stone: 40, wood: 20, copper_bar: 4 }, work: 14, fx: { craftExtra: { cooking: 0.15 }, gatherXp: { herbalism: 0.2 } }, desc: 'Another 15% chance of a bonus portion when cooking in the village, and +20% herb-picking XP.' },
    soldier_dummy:   { cls: 'soldier', only: true, name: 'Training dummy', era: 0, cost: { wood: 15, leather: 2 }, work: 5, fx: { train: 0 }, desc: 'Train combat at home, no garrison needed (burns 1 firewood a session). Soldiers only, a licence is not enough.' },
    soldier_rack:    { cls: 'soldier', name: 'Weapon rack', era: 2, cost: { plank: 8, nails: 10, iron_bar: 3, leather: 4 }, work: 12, fx: { raidDef: 0.5 }, desc: 'Your share of the village\'s raid defence is 50% bigger.' },
    merchant_ledger: { cls: 'merchant', name: 'Big wicker basket', era: 0, cost: { wood: 15, leather: 2 }, work: 4, fx: { carry: 10 }, desc: '+10 carrying capacity.' },
    merchant_strong: { cls: 'merchant', name: 'Strongroom', era: 2, cost: { stone: 40, iron_bar: 3, plank: 6, nails: 20 }, work: 14, fx: { tax: 0.5, storage: 40 }, desc: 'Auction house tax cut by half again, and +40 home storage.' },
    rogue_vise:      { cls: 'rogue', name: 'Lockpicking vise', era: 0, cost: { wood: 10, stone: 5, leather: 1 }, work: 4, fx: { pickSafe: 0.25 }, desc: 'When a lockpick would break, 25% chance it holds.' },
    rogue_cellar:    { cls: 'rogue', name: 'Hidden cellar', era: 2, cost: { stone: 30, plank: 6 }, work: 12, fx: { steal: 0.1, storage: 20 }, desc: '+10% theft success, and +20 home storage nobody knows about.' }
  };
  C.SHACK_STORAGE = 100;   // everyone has a lean-to before building a house
  // ---------- hired hands ----------
  // Villagers you hire for good. Give them an order and a tool; they work it every season,
  // get better at what you make them do, and want food each season (any food, by its food value).
  C.HIRE = {
    work: 20,            // work points a season (a player has 50 AP, and helpers skip travel, so they get fewer)
    cap: 30,             // their skills stop at this level, so they never outclass players
    wage: 5,             // meals a season by food value (bread 3, cooked meat 2...), +1 for every 10 levels of their best skill
    limitNoHouse: 1, limitHouse: 3,
    grace: 1,            // seasons they will wait for pay before they quit (cheerful: 2)
    lateWork: 0.7,       // unpaid hands work slower until you catch up
    candidates: 3,       // new faces at the Elder's hall each season
    goodSkill: 8,        // the one skill each candidate is already decent at
    valuePerFood: 1,     // what one point of asked-for food is worth when you pay in other goods
    generous: 1.5, generousWork: 1.1,   // paid at least 150% of what they ask: 10% more done
    stingyFloor: 0.5     // paid less than they ask: work scales down with it, to half at most; under half counts as unpaid
  };
  C.HIRE_SKILLS = ['woodcutting', 'mining', 'fishing', 'hunting', 'farming', 'herbalism', 'cooking', 'smithing', 'crafting', 'construction', 'healing'];
  C.HIRE_TRAITS = {
    diligent: { name: 'Diligent', desc: 'Gets 15% more done.', work: 1.15 },
    quick:    { name: 'Quick learner', desc: 'Learns 30% faster.', xp: 1.3 },
    frugal:   { name: 'Frugal', desc: 'Asks 1 food less a season.', wage: -1 },
    cheerful: { name: 'Cheerful', desc: 'Waits one more season for late pay.', grace: 1 },
    steady:   { name: 'Steady', desc: 'Nothing special, nothing bad.' }
  };
  C.HIRE_NAMES = ['Ada', 'Bertil', 'Cora', 'Dunstan', 'Elin', 'Fenn', 'Greta', 'Hob', 'Ilse', 'Jory', 'Kit', 'Lene', 'Mads', 'Nell', 'Orrin', 'Pell', 'Quill', 'Runa', 'Sten', 'Tove', 'Ulf', 'Vera', 'Wat', 'Yrsa'];
  C.HIRE_COST = { gather: 2, craft: 1, build: 3, fields: 3 };

  // ---------- AI villagers ----------
  // The host picks how many join a new world. They fill empty trades in this order, so a few
  // AI players already make a working economy.
  C.AI_CLASS_ORDER = ['woodsman', 'farmer', 'hunter', 'smith', 'cook', 'healer', 'fisherman', 'soldier', 'merchant', 'rogue'];
  C.AI_NAMES = ['Bram', 'Odda', 'Tamsin', 'Gerrit', 'Wenna', 'Corwin', 'Hild', 'Osric', 'Maud', 'Edric', 'Isolde', 'Piers', 'Rowena', 'Aldo', 'Signe', 'Hamo', 'Elske', 'Joss'];
  C.AI_TRAITS = ['honest', 'civic', 'greedy', 'lazy', 'steady'];
  C.COLORS = ['#d4553a', '#3b82c4', '#3f9d5a', '#c9a227', '#8e5bd0', '#d0548f', '#1aa3a3', '#8a5a33', '#5b6bd6', '#e07b1f'];
  C.HOUSE_STORAGE = 400;
  C.WINTER_FIREWOOD_PER = 3;   // in winter the village burns 1 firewood per this many people, from the stockpile
  C.HARVEST_RENOWN = 0.15;     // renown per food you give from your harvest share
  C.CAMP_STORAGE = 100;

  // ---------- Quest givers ----------
  C.GIVERS = {
    elder:  { name: 'Elder Maren' },
    bram:   { name: 'Bram the woodcutter' },
    tilda:  { name: 'Tilda of the hearth' },
    hask:   { name: 'Old Hask, the miner' },
    yara:   { name: 'Yara the herbwife' },
    corin:  { name: 'Corin, the watch' }
  };
  C.QUEST_TEMPLATES = [
    { giver: 'bram',  type: 'deliver', item: 'wood',       n: [8, 15],  skill: 'woodcutting', xpPer: 6 },
    { giver: 'bram',  type: 'deliver', item: 'stone',      n: [6, 12],  skill: 'mining', xpPer: 6 },
    { giver: 'hask',  type: 'deliver', item: 'copper_ore', n: [4, 8],   skill: 'mining', xpPer: 10 },
    { giver: 'hask',  type: 'deliver', item: 'copper_bar', n: [2, 4],   skill: 'smithing', xpPer: 20, needs: 'forge' },
    { giver: 'hask',  type: 'deliver', item: 'coal',       n: [3, 6],   skill: 'mining', xpPer: 14, minSeason: 3 },
    { giver: 'tilda', type: 'deliver', item: 'travel_ration', n: [2, 3], skill: 'cooking', xpPer: 30 },
    { giver: 'tilda', type: 'deliver', item: 'cooked_meat',n: [3, 5],   skill: 'cooking', xpPer: 14 },
    { giver: 'tilda', type: 'deliver', item: 'bread',      n: [2, 4],   skill: 'cooking', xpPer: 18 },
    { giver: 'yara',  type: 'deliver', item: 'yarrow',     n: [4, 8],   skill: 'herbalism', xpPer: 9 },
    { giver: 'yara',  type: 'deliver', item: 'willow_bark',n: [3, 6],   skill: 'herbalism', xpPer: 10 },
    { giver: 'yara',  type: 'deliver', item: 'poultice',   n: [2, 4],   skill: 'healing', xpPer: 15 },
    { giver: 'yara',  type: 'deliver', item: 'hide',       n: [3, 6],   skill: 'hunting', xpPer: 10 },
    { giver: 'corin', type: 'slay',    monster: 'wolf',    n: [2, 4],   skill: 'attack', xpPer: 25 },
    { giver: 'corin', type: 'slay',    monster: 'boar',    n: [2, 4],   skill: 'strength', xpPer: 25 },
    { giver: 'corin', type: 'slay',    monster: 'bandit',  n: [2, 3],   skill: 'attack', xpPer: 50, minSeason: 2 },
    { giver: 'corin', type: 'slay',    monster: 'spider',  n: [2, 3],   skill: 'defence', xpPer: 45, minSeason: 2 },
    { giver: 'elder', type: 'explore', n: [3, 6], skill: 'scouting', xpPer: 15 },
    { giver: 'elder', type: 'chart',   n: [4, 8], skill: 'scouting', xpPer: 12 }
  ];
  // Starter quests every new character gets, in order.
  C.STARTER_QUESTS = [
    { id: 's1', giver: 'elder', type: 'deliver', item: 'wood', n: 5, skill: 'woodcutting', xp: 40, reward: { bread: 2 }, text: 'Bring 5 wood for the hearth. Find a grove: forests have them.' },
    { id: 's2', giver: 'elder', type: 'explore', n: 3, skill: 'scouting', xp: 50, reward: { berries: 4 }, text: 'Discover 3 hexes nobody showed you.' },
    { id: 's3', giver: 'elder', type: 'deliver', item: '@food', n: 1, skill: 'cooking', xp: 40, reward: { fishing_rod: 1 }, text: 'Bring me any cooked food or bread. If you cannot cook, trade with someone who can.' },
    { id: 's4', giver: 'elder', type: 'work', n: 1, skill: 'construction', xp: 60, reward: { poultice: 2 }, text: 'Put in one shift of work on any village building project.' }
  ];

  // ---------- Art slots ----------
  // Replace `img` with an image URL / data URI later; colours are used until then.
  C.ART = {
    terrain: {
      village:   { fill: '#c9a66b', img: null },
      plains:    { fill: '#a9c47f', img: null },
      forest:    { fill: '#4f7f4a', img: null },
      hills:     { fill: '#b59a6a', img: null },
      mountains: { fill: '#8d8a86', img: null },
      swamp:     { fill: '#6f7f5a', img: null },
      lake:      { fill: '#5c8fb3', ice: '#cfe2ec', img: null },
      river:     { fill: '#7fb0c9', ice: '#d6e7ee', img: null },
      sea:       { fill: '#2f6690', img: null }
    }
  };

  // Which herb grows in a herb patch, by terrain.
  C.HERBS_BY_TERRAIN = { forest: ['yarrow', 'nettle', 'willow_bark', 'wintergreen'], plains: ['chamomile', 'yarrow', 'nettle'], swamp: ['marsh_mallow', 'willow_bark', 'yarrow', 'wintergreen'] };
  // When each plant can be gathered (0 spring, 1 summer, 2 autumn, 3 winter). Out of season its patch is bare.
  C.GROWS = {
    yarrow: [0, 1], chamomile: [0, 1], nettle: [0, 2], marsh_mallow: [1, 2], willow_bark: [2, 3], wintergreen: [3, 0],
    berries: [1, 2], wheat: [1, 2], flax: [0, 1], mushrooms: [0, 2]
  };
  // market stock of seasonal plants drifts toward base × this (price is set against the base stock)
  C.SEASON_MARKET = { inSeason: 1.5, outSeason: 0.4 };
  // ---------- Renown: what the village thinks of you ----------
  C.RENOWN = {
    fade: 0.02,                       // share lost each season: it reflects what you have done lately
    titles: [[0, 'Newcomer'], [5, 'Known'], [15, 'Respected'], [30, 'Honoured'], [60, 'Hero']],
    voteStep: 15, voteMax: 3,         // vote weight 1, +1 per 15 renown, at most 3 (the Mayor gets +1 on top)
    mayorMin: 5, proposeMin: 3,       // to be elected Mayor / to put a proposal to the council
    house: 5,                         // the village grants building land to people it knows
    pickyAt: 15,                      // the best helper candidate only works for the respected
    wageCutAt: 15,                    // helpers ask 1 food less from a respected employer
    matPer: 0.01                      // renown per point of worth delivered to a village building
  };
  // ---------- Protected land: the village keeps hexes around it safe ----------
  C.PROTECT = {
    per: 10,                          // 1 protected hex per this much steady defence (villagers, walls, guards)
    reach: 2,                         // rings out the village can reach (+1 per watchtower level)
    towerTiles: 4,                    // extra hexes per watchtower level
    lairCap: 1,                       // lairs on protected hexes are kept thin
    patrolAp: 4, patrolTiles: 1, soldierTiles: 2, patrolMax: 3, patrolPay: 1, soldierPay: 2, patrolXp: 15,
    borderBounty: 2                   // extra bread for clearing a lair just outside the protected land
  };
  C.ROAD = { ap: 3, work: 6, stone: 1, xp: 15 };   // a road on a protected hex: moving onto it costs 1 AP less
  C.FEAST = { ap: 3, costPerPerson: 1, minStoreSeasons: 2, giverRenown: 1 };
  // ---------- Village orders: big shared requests ----------
  C.ORDERS = { seasons: 4, renownTop: 2, renownAll: 0.5, payPerValue: 0.6, maxOpen: 2 }; // pay in bread worth this share of the goods
  // ---------- Weather: announced a season ahead ----------
  // yield: +n per gather for these skills · food: × what the village eats · ambush: × ambush chance · move: + AP per move
  C.WEATHER = {
    drought:    { season: 1, name: 'Drought', icon: '🌵', text: 'Berries, wheat and herbs give 1 less; fish bite badly.', yield: { herbalism: -1, farming: -1, fishing: -1 } },
    bumper:     { season: 1, name: 'Golden summer', icon: '🌻', text: 'Everything grows: herbs, berries and wheat give 1 more.', yield: { herbalism: 1, farming: 1 } },
    fishrun:    { season: 0, name: 'Spring fish run', icon: '🐟', text: 'The fish are running: fishing gives 1 more.', yield: { fishing: 1 } },
    wetspring:  { season: 0, name: 'Wet spring', icon: '🌧️', text: 'Mud everywhere: moving costs 1 AP more, but herbs give 1 more.', yield: { herbalism: 1 }, move: 1 },
    storms:     { season: 2, name: 'Autumn storms', icon: '⛈️', text: 'Rough water: fishing gives 1 less. Fallen trees: wood gives 1 more.', yield: { fishing: -1, woodcutting: 1 } },
    richhunt:   { season: 2, name: 'Fat game', icon: '🦌', text: 'The herds are big: hunting gives 1 more.', yield: { hunting: 1 } },
    hardwinter: { season: 3, name: 'Hard winter', icon: '🥶', text: 'Bitter cold: the village eats a quarter more and beasts attack half again as often.', food: 1.25, ambush: 1.5 },
    mildwinter: { season: 3, name: 'Mild winter', icon: '🌤️', text: 'A soft winter: the village eats a fifth less and travel is easier (no extra AP).', food: 0.8, move: -1 }
  };
  C.WEATHER_CHANCE = 0.45;
  // ---------- First steps: the Elder's guide for newcomers ----------
  C.GUIDE = [
    { id: 'tool', icon: '🪓', title: 'Get a tool', text: 'Craft a crude axe or pickaxe (Character › Crafting) or buy one at the market.', reward: { bread: 2 } },
    { id: 'gather', icon: '🧺', title: 'Gather 10 times', text: 'Go to a spot on the map and press Gather. Wood, stone, berries: anything counts.', n: 10, reward: { cooked_meat: 2 } },
    { id: 'trade', icon: '⚖️', title: 'Trade once', text: 'Buy something at the market, take an offer from the board, or trade with someone.', reward: { travel_ration: 2 } },
    { id: 'build', icon: '🧱', title: 'Help build', text: 'Put in a work shift on a village building (Village › Build).', reward: { bread: 3 } },
    { id: 'renown', icon: '⭐', title: 'Become known', text: 'Reach 5 renown: quests, gifts of food, work shifts and patrols all count.', reward: { poultice: 2 } },
    { id: 'house', icon: '🏠', title: 'Start your house', text: 'Start building your own house (Village › Home). It is yours for good.', reward: { plank: 4 } }
  ];
  C.GUIDE_RENOWN = 0.5;
  // ---------- Today's need: one small request a season, anyone can fill it once ----------
  C.NEEDS = [
    { giver: 'tilda', item: 'berries', n: 6 }, { giver: 'tilda', item: 'fish', n: 3 }, { giver: 'tilda', item: 'raw_meat', n: 3 }, { giver: 'tilda', item: 'wheat', n: 4 },
    { giver: 'bram', item: 'wood', n: 6 }, { giver: 'bram', item: 'firewood', n: 4 }, { giver: 'hask', item: 'stone', n: 6 }, { giver: 'hask', item: 'coal', n: 2 },
    { giver: 'yara', item: 'yarrow', n: 3 }, { giver: 'yara', item: 'chamomile', n: 3 }, { giver: 'yara', item: 'nettle', n: 4 }, { giver: 'yara', item: 'willow_bark', n: 2 }, { giver: 'yara', item: 'wintergreen', n: 2 },
    { giver: 'tilda', item: 'egg', n: 4 }, { giver: 'corin', item: 'bread', n: 2 }, { giver: 'corin', item: 'leather', n: 1 }, { giver: 'elder', item: 'linen', n: 1 }, { giver: 'elder', item: 'salt', n: 2 }
  ];
  C.NEED_REWARD = { renown: 0.5, payMult: 1.5 }; // paid in bread worth half again the goods (at least 1)
  // ---------- Visiting: gifts and borrowing a workstation ----------
  C.BORROW_FEE = 2;     // bread to the owner, for one season of use
  C.GIFT_RENOWN = 0.3;  // for a gift worth 6+
  // ---------- Expeditions ----------
  C.EXPEDITION = { needAp: 60, needRations: 4, minMembers: 2, gatherSeasons: 2, awaySeasons: 2, apStep: 10, renown: 2,
    loot: { gold_ore: 0.15, spider_silk: 0.15, troll_fat: 0.12, iron_ore: 0.18, bear_pelt: 0.1, truffle: 0.1, old_amulet: 0.05, lucky_charm: 0.05, honeycomb: 0.1 } };
  // ---------- Village identity: crest, motto, and a trait from what the village does most ----------
  C.CRESTS = ['🦌', '🐺', '🌲', '⚒️', '🐟', '🌾', '🛡️', '🏔️', '🦉', '🍯', '⚓', '🌻'];
  C.VILLAGE_TRAITS = {
    woodcutting: 'Timber town', mining: 'Stonecutters', fishing: 'Fisher town', hunting: 'Hunters\' hold', farming: 'Farm village', herbalism: 'Herb village',
    cooking: 'Kitchen town', smithing: 'Forge town', crafting: 'Crafters\' town', construction: 'Builders\' town', tailoring: 'Weavers\' town'
  };
  C.TRAIT_XP = 0.15; // everyone gets +15% XP in the village's trait skill
  // ---------- Perks: at levels 20 and 40 a trade skill offers a choice of two ----------
  // kinds: bounty +1 per gather · careful tools wear half as fast · keen +25% XP · double 1 in 5 gathers yield double ·
  // swift gathering costs 1 AP · thrifty 15% chance the materials are not used up · extra 15% chance of a bonus item ·
  // quick crafting costs 1 AP less (at least 1) · bulk 25% chance of one more · builder/architect +25% building work ·
  // roadman +50% road work · mason roads need half the materials
  const GP = (a, b, c, d, toolless) => ({ 20: [{ id: 'bounty', name: a, text: '+1 from every gather' }, toolless ? { id: 'keen', name: b, text: '+25% XP when gathering' } : { id: 'careful', name: b, text: 'Your tools wear half as fast' }], 40: [{ id: 'double', name: c, text: '1 in 5 gathers yield double' }, { id: 'swift', name: d, text: 'Gathering costs 1 AP instead of 2' }] });
  const MP = (a, b, c, d) => ({ 20: [{ id: 'thrifty', name: a, text: '15% chance the materials are not used up' }, { id: 'extra', name: b, text: '15% chance of a bonus item' }], 40: [{ id: 'quick', name: c, text: 'Crafting costs 1 AP less (at least 1)' }, { id: 'bulk', name: d, text: '25% chance of one more' }] });
  C.PERKS = {
    woodcutting: GP('Strong swing', 'Gentle edge', 'Lucky fall', 'Quick feller'),
    mining: GP('Rich vein', 'Steady pick', 'Mother lode', 'Fast digger'),
    fishing: GP('Big catch', 'Light line', 'Double hook', 'Quick cast'),
    hunting: GP('Clean shot', 'Bowyer\'s care', 'Brace of game', 'Swift stalker'),
    herbalism: GP('Green thumb', 'Herb lore', 'Bountiful patch', 'Quick picker', true),
    farming: GP('Good soil', 'Farm wisdom', 'Bumper crop', 'Quick hands', true),
    cooking: MP('Waste not', 'Second helping', 'Practised hands', 'Big pot'),
    smithing: MP('Scrap saver', 'Spare billet', 'Hot forge', 'Full anvil'),
    crafting: MP('Offcuts', 'Spare part', 'Sure hands', 'Workbench rhythm'),
    tailoring: MP('Tight weave', 'Extra bolt', 'Fast needle', 'Long thread'),
    construction: { 20: [{ id: 'builder', name: 'Builder', text: '+25% work on buildings' }, { id: 'roadman', name: 'Roadman', text: '+50% work on roads' }], 40: [{ id: 'architect', name: 'Architect', text: '+25% more work on buildings' }, { id: 'mason', name: 'Mason', text: 'Roads need half the materials' }] }
  };
  C.PERK_LEVELS = [20, 40];
  // ---------- Animals: pens at your house ----------
  C.ANIMALS = {
    chicken: { name: 'Chickens', one: 'chicken', pen: 'Chicken coop', icon: '🐔', cost: { wood: 10, plank: 2 }, start: 2, cap: 8, eat: 0.5, make: { egg: 1 }, meat: { raw_meat: 1, feather: 2 }, breed: 0.35 },
    sheep:   { name: 'Sheep', one: 'sheep', pen: 'Sheep fold', icon: '🐑', cost: { wood: 20, plank: 4 }, start: 2, cap: 6, eat: 1, make: { wool: 0.5 }, meat: { raw_meat: 3, hide: 1 }, breed: 0.25 }
  };
  // ---------- Sickness: outbreaks in the village that only healers can stop ----------
  C.SICKNESS = { chance: 0.05, winter: 2, infirmary: 0.5, start: [3, 5], grow: 1.3, harmAfter: 2, catch: 0.25, playerSeasons: 2, playerAp: 8, pay: 2, renown: 0.3,
    cures: { poultice: 1, tincture_willow: 2, tincture_chamomile: 2, fever_draught: 2, fever_draught_winter: 2, nettle_tonic: 2, mallow_syrup: 2, salve: 3, salve_troll: 3 } };
  // ---------- Roads: built anywhere, in tiers ----------
  // cut: AP less to move onto the hex (paved: always 1). mat: one per shift, from the bag. era: town hall level needed.
  C.ROADS = [null,
    { id: 'dirt', name: 'Dirt road', work: 6, cut: 1, era: 0, ap: 3, color: '#8b6b3e' },
    { id: 'gravel', name: 'Gravel road', work: 8, cut: 2, era: 2, ap: 3, mat: 'crushed_stone', ambush: 0.5, color: '#9a978c' },
    { id: 'paved', name: 'Paved road', work: 12, cut: 9, era: 3, ap: 3, mat: 'paving_stone', ambush: 0, color: '#d8cfb8' }];
  // ---------- the trading outpost: a small trading village far out in the wilds ----------
  // name: shown until someone names it (whoever first shares it on the town map may rename it, kept in state.outpostNamed)
  // sells: [stock, price × worth] · wants: what it pays well for (× worth) · everything else counts at `other`
  C.OUTPOST = { name: 'Trading Outpost', dist: 10, merchantOff: 0.25, other: 0.6, restock: 0.3, ambushCarry: 1.3,
    sells: { iron_bar: [6, 0.9], copper_bar: [8, 0.9], salt: [15, 0.7], honeycomb: [6, 0.9], linen: [8, 0.9], spider_silk: [4, 1], gold_ore: [3, 1], wool: [10, 0.8], paving_stone: [10, 0.9] },
    wants: { leather: 1.3, wolf_pelt: 1.4, fur_cloak: 1.4, wool_cloak: 1.3, plank: 1.25, meat_pie: 1.35, fish_oil: 1.3, bread: 1.2, firewood: 1.2, salted_fish: 1.35, salted_meat: 1.35, honey_cake: 1.3 } };
  C.ERRAND = { findRenown: 1, findReward: { bread: 4 }, shareRenown: 1, shareReward: { travel_ration: 2 } };
  // Trading skill: XP only from trading with other players or the outpost, never the village market. Level 10 reveals the outpost on the map.
  C.TRADE_XP = { per: 0.4, min: 2, max: 18 };
  C.TRADE_QUEST_LVL = 10;
  C.WINTER_BEASTS = { ambushSafe: 0.04, ambushMult: 1.5, lairRefill: 2, lairExtra: 1 };

  // ---------- Coins and the market ----------
  // Base value of one item, in coins. The market sells above it and buys below it, both moving with its stock.
  C.VALUES = {
    wood: 1, stone: 1, copper_ore: 2, coal: 2, iron_ore: 4, gold_ore: 12, fish: 1, raw_meat: 1, boar_meat: 2, hide: 2, small_skin: 1,
    nettle_soup: 3, salt: 1.5, egg: 1.5, wool: 2, omelette: 4, wool_cloak: 20, crushed_stone: 2, paving_stone: 3.5, salted_fish: 3, salted_meat: 3.5, dried_berries: 1.5,
    herbs: 1, yarrow: 1, chamomile: 1, willow_bark: 1.5, nettle: 1, marsh_mallow: 1.5, wintergreen: 1.5, mushrooms: 1, mushroom_soup: 3.5, tincture_willow: 5, tincture_chamomile: 4, firewood: 0.5, nettle_tonic: 18, honey_roast: 24, honeycomb: 4, spider_venom: 4, truffle: 4, mallow_syrup: 6, berries: 0.5, fish_oil: 4, fried_fish: 4, wolf_pelt: 4, bear_pelt: 12, spider_silk: 2.5, scrap_iron: 4.5, troll_fat: 3.5, fur_cloak: 28, flax: 0.8, linen: 3.5, bandage: 2.5, linen_sack: 14, travel_cloak: 18, plank: 3, charcoal: 1.5, nails: 0.8, feather: 0.2, fletched_arrow: 0.5, meat_pie: 10, honey_cake: 5, fish_pie: 11, fever_draught: 5, warming_balm: 7, wheat: 1, cooked_fish: 2, cooked_meat: 2.5, bread: 3, travel_ration: 7, stew: 9, poultice: 3, salve: 10,
    copper_bar: 7, iron_bar: 12, leather: 5, tent: 22, grinding_stone: 4, repair_kit: 34, cooking_kit: 22, lockpicks: 9, locked_box: 10,
    crude_axe: 5, crude_pick: 5, fishing_rod: 4, crude_bow: 5, crude_arrow: 0.25, fine_rod: 14, hunting_bow: 16,
    copper_axe: 18, copper_pick: 18, iron_axe: 36, iron_pick: 36, club: 3, copper_sword: 22, iron_sword: 45,
    leather_armor: 24, copper_armor: 40, iron_armor: 75, lucky_charm: 20, old_amulet: 40, wolf_fang: 15
  };
  for (const R of C.RECIPES) C.VALUES['scroll_' + R.id] = 10 + R.lvl * 2;
  // AP per craft grows with what it makes: quick things 1, solid gear 2, the big pieces 3
  for (const R of C.RECIPES) if (!R.ap) { const outV = Object.entries(R.out).reduce((t, [k, n]) => t + (C.VALUES[k] || 0) * n, 0); R.ap = outV >= 30 ? 3 : outV >= 15 ? 2 : 1; }
  C.MARKET = {
    buyMult: 1.6, sellMult: 0.45, barterMult: 0.75,   // barter: goods you pay with count at 75% of their value      // market sells at 160% of value, buys at 45%, before supply and demand
    buyCap: 10, sellCap: 30,           // per player, per item, per season
    drift: 0.3,                        // share of the gap to the target stock that closes each season
    // What the market keeps in stock (target amount). It buys anything with a value.
    stock: { wood: 50, stone: 40, copper_ore: 15, coal: 10, iron_ore: 8, fish: 20, raw_meat: 20, hide: 10, firewood: 20, small_skin: 15, yarrow: 10, chamomile: 8, willow_bark: 6, nettle: 8, marsh_mallow: 5, berries: 20, wheat: 20,
      cooked_meat: 15, bread: 15, travel_ration: 10, poultice: 8, fish_oil: 6, fever_draught: 4, flax: 10, linen: 4, plank: 10, charcoal: 8, nails: 30, honeycomb: 3, truffle: 2, spider_venom: 2, leather: 8, copper_bar: 8, iron_bar: 4,
      crude_axe: 5, crude_pick: 5, fishing_rod: 5, crude_bow: 5, crude_arrow: 120, cooking_kit: 2, repair_kit: 2, lockpicks: 2, grinding_stone: 4, tent: 2 }
  };
  // Caravan goods: a passing caravan sells these rares at the market, to merchants only (or merchant licence holders).
  C.CARAVAN = { honeycomb: true, truffle: true, spider_venom: true };
  C.MERCHANT_MARKET_DISCOUNT = 0.2;  // merchants pay 20% less at the market
  C.START_COINS = 0;      // nobody has coins until the bank opens
  C.PURSE_CHANCE = 0.03;   // fishing sometimes brings up a sunken purse

  // ---------- Town hall eras ----------
  // The town hall is upgraded like any building. Each era unlocks buildings, adds plots, opens features, and makes raids stronger.
  // A long game: each era is a big shared push. Camp, Hamlet and Village trade only in goods (barter).
  // Coins enter the world when a Town builds its bank.
  C.ERAS = [
    { name: 'Camp',    pop: 0,  cost: null, work: 0, plots: 0, raid: 1.0, opens: 'The start. Everything is bartered.' },
    { name: 'Hamlet',  pop: 16, cost: { wood: 120, stone: 80 }, work: 40, plots: 3, raid: 1.25, opens: 'The village council: laws, a Mayor and a stockpile treasury. Forge, granary, hunters\' lodge and watchtower.' },
    { name: 'Village', pop: 22, cost: { wood: 220, stone: 180, plank: 30, nails: 40, copper_bar: 10, leather: 12, linen: 10 }, work: 80, plots: 3, raid: 1.5, opens: 'Infirmary, garrison and the auction house (still barter).' },
    { name: 'Town',    pop: 30, cost: { wood: 400, stone: 380, plank: 60, nails: 120, copper_bar: 30, iron_bar: 30 }, work: 140, plots: 4, raid: 1.8, opens: 'The bank: once built, coins enter the world. Profession licences.' },
    { name: 'City',    pop: 40, cost: { wood: 800, stone: 700, iron_bar: 100, gold_ore: 30, coin: 500 }, work: 220, plots: 5, raid: 2.2, opens: 'The pride of the wilds. More to come.' }
  ];
  C.BUILDING_ERA = { lumber_camp: 0, palisade: 0, workshop: 0, house: 0, fields: 0, forge: 1, granary: 1, hunters_lodge: 1, watchtower: 1, infirmary: 2, garrison: 2, auction_house: 2, bank: 3 };

  // ---------- Licences ----------
  C.LICENCE_BASE = 60;   // coins for the first extra profession; each next one costs 4× the last
  C.LICENCE_MULT = 4;
  C.LICENCE_ERA = 3;     // town hall level needed (Town, and licences are paid in coins)

  // ---------- Laws ----------
  // A short fixed list. Any player proposes; a weighted majority (Mayor counts 2) enacts or repeals.
  C.LAWS = {
    no_pvp_village: { name: 'No fighting in the village', desc: 'Attacking a player in the village is a crime.' },
    auction_tax:    { name: 'Auction tax rate', desc: 'Share of each auction sale that goes to the treasury.', values: [0, 5, 10, 15, 20], unit: '%', default: 10 },
    market_levy:    { name: 'Market levy', desc: '5% on top of every market purchase goes to the village (goods to the stockpile, coins to the treasury).' },
    guard_wages:    { name: 'Pay the guard', desc: 'Each season the guard is paid 5 food from the village stores (5 coins once coins exist) for +15 raid defence.' },
    hunting_limit:  { name: 'Hunting limit in the safe lands', desc: 'Each player may hunt at most 8 times a season in the safe lands.' }
  };
  C.COUNCIL_ERA = 1;           // town hall level needed for the council
  C.PROPOSAL_SEASONS = 2;      // proposals that reach no majority expire after this many seasons

  // ---------- Theft and trials ----------
  C.THEFT_AP = 3;
  C.THEFT_BASE = 0.35;                // + Scouting level / 100
  C.MASTER_THIEF_SCOUTING = 30;       // rogue with this Scouting is a master thief
  C.MASTER_NO_CLUE = 0.2;             // master thieves leave no clue this often
  C.CAUGHT_ON_FAIL = 0.3;             // a failed attempt gets you seen this often
  C.PUNISHMENTS = { fine: 'Fine (goods or coins of a set value, paid to the victim)', stocks: 'The stocks (−20 AP next season)', banish: 'Banishment (cannot enter the village)' };
  C.COLOUR_NAMES = { '#d4553a': 'red', '#3b82c4': 'blue', '#3f9d5a': 'green', '#c9a227': 'mustard', '#8e5bd0': 'purple', '#d0548f': 'pink', '#1aa3a3': 'teal', '#8a5a33': 'brown', '#5b6bd6': 'indigo', '#e07b1f': 'orange' };

  G.HV = G.HV || {};
  G.HV.C = C;
})(typeof window !== 'undefined' ? window : globalThis);
