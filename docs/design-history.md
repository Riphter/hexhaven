# Hexhaven — Game Design Document

Nov 30, 2026 · @Riph

## Vision

Hexhaven is a turn-based village game for 1–10 players where everyone starts as a nobody in one small village and grows themselves and the village together. It plays in the spirit of Eco by Strange Loop Games: specialists depend on each other, and an NPC market is always there as a pricier fallback, so the game also works solo.

- **Players:** 1–10, playing at their own pace, in the browser or on PC.
- **No forced ending.** The world gets harder as the village grows, but there is no final turn. Time spent should feel rewarded and progress should be lasting.
- **Open and social.** Each player chooses co-op, competitive or something in between. Players can trade, cooperate, steal, accuse and vote.
- **Free to run.** No paid server; multiplayer runs on a free tier (Firebase).

## Core loop

Every player gets 50 action points (AP) each season and spends them whenever they like; nobody waits on anyone. A season ends when every player is done or out of AP, or after 24 hours.

- **Seasons cycle** spring, summer, autumn, winter, each with effects:
  - Spring: herbs +1, fields open.
  - Summer: fish +1.
  - Autumn: game +1, harvest at season end.
  - Winter: travel +1 AP, lakes and rivers freeze (walkable), herbs dormant, the village eats 50% more, sleeping outside without a camp hurts.
- **Season end** resolves in order: routines run, villagers gather food, harvest (autumn), hired villagers deliver, the village eats, it grows or shrinks, threat rises and a raid may hit, players eat a travel ration if outside, cold and healing apply, AP refills to 50.
- **Season popup.** Each player sees a popup the next time they open the game: the new season, what happened in the village and what happened to them.
- **Routines.** A player can set one repeating action (gathering, field work, building, crafting, garrison training). Unspent AP at season end goes into it, and the player counts as ready. Fighting is never a routine.
- **Done button.** A player presses Done to signal they are finished for the season.

## World and map

The world is a hex map that keeps generating as players explore, in rings of rising danger around the village. The same seed always gives the same map.

| Ring | Distance | What lives there |
| --- | --- | --- |
| Safe lands | 0–3 | Basic resources, wolves and boars |
| Borderlands | 4–7 | Coal, deer, bandits, giant spiders |
| Wilds | 8–11 | Iron, ancient hardwood, orcs, bog trolls |
| Deep wilds | 12–15 | Gold, dire bears, barrow wraiths |
| Forsaken lands | 16+ | Wyverns |

- **Terrain and move cost:** grassland 2 AP, forest 3, hills and swamp 4, river 5 (wading), mountains 6. Lakes and sea cannot be crossed, except lakes on winter ice. The sea never freezes.
- **Fog of war:** hexes you have not seen are hidden. Walking reveals neighbours; Scouting 20 doubles sight range.
- **Places inside a hex:** groves, ore veins, fishing spots, game trails, herb patches, monster lairs and ruins. The first is visible on arrival; searching (3 AP) reveals the rest. Any hex next to a river, lake or sea always has a visible fishing spot.
- **Unlimited resources** (for now). Lairs refill each season; ruins are looted once by whoever gets there first.
- **Ambushes:** moving through the borderlands and beyond can trigger a fight.
- **Camps claim a hex.** A hunter-made tent pitched on a hex gives its owner +1 per gather and +10% XP there, cooking, better rest, a 100-weight stash and safe winter sleep. One camp per hex; others can still gather. Later: guards and tolls for others gathering on your hex.
- **Town map:** each player has a personal map. The town map shows only what players have shared. Sharing earns Scouting XP and renown. Any hex can be marked **secret** and is never shared.

## Characters

Each player picks one of 10 classes. A class gives a starting kit, two class skills that start at level 5 and earn +25% XP, a perk, and a profession. It stays hidden from other players until revealed.

| Class | Class skills | Starts with | Perk |
| --- | --- | --- | --- |
| Farmer | Farming, Cooking | 2 extra bread | Field work counts 25% more |
| Hunter | Hunting, Scouting | Crude bow, 20 crude arrows | Sometimes an extra hide |
| Smith | Smithing, Mining | Crude pickaxe | Smelting sometimes saves ore |
| Woodsman | Woodcutting, Construction | Crude axe | Building work counts 25% more |
| Healer | Healing, Herbalism | 2 herb poultices | Resting heals more |
| Soldier | Attack, Defence | Wooden club (equipped) | Counts double defending raids |
| Fisherman | Fishing, Cooking | Crude fishing rod | Sometimes an extra fish |
| Merchant | Crafting, Scouting | Nothing extra | +15 carry, half auction tax |
| Cook | Cooking, Herbalism | Cooking kit | Only class that makes travel rations; sometimes an extra portion |
| Rogue | Scouting, Strength | 3 lockpicks | Only class that opens locked boxes; half as likely to be ambushed |

- **Skills:** 17 skills, RuneScape style, level 1–50 by use: Woodcutting, Mining, Fishing, Hunting, Farming, Herbalism, Cooking, Smithing, Crafting, Construction, Attack, Strength, Defence, Health, Scouting, Healing, Tailoring.
- **Professions:** anyone makes crude tools. Better gear in a trade's category is made only by that profession (smiths: metal, tools, weapons, armour, kits, lockpicks; hunters: leather, hunting bows, tents; fishermen: fine rods; cooks: rations, stew).
- **Licences** (planned) are bought at the town hall to take up another profession. No limit on how many, but each extra licence costs much more, roughly 4× the previous (e.g. 100, 400, 1,600 coins).
- **Recipes** are learned from the start (class), automatically at a skill level, from scrolls (market or ruins), or not at all if they belong to another profession. Unknown recipes are not shown.
- **Renown** is earned by quests, giving to the village, sharing the map, defending raids and clearing lairs.
- **Rogue identity:** capable of shady things, not necessarily bad. A rogue who reveals their class can open other players' boxes for a fee.
- **Mastery** (planned): at high levels, titles like Master Smith and signature items.

  **Herbs and healers** (built): there are five herbs: yarrow, chamomile, willow bark, nettle and marsh mallow. Each patch grows one kind, chosen by terrain. Only healers see what a herb does, and only healers make simple medicine:
  - Poultice and salve: heal.
  - Willow-bark tincture: heals.
  - Chamomile tincture: the next rest heals double.
  - Nettle tonic: +5 AP, once a season.
  - Mallow syrup: eases one season of hunger.

  **+5 AP boosts** (built): there are two, each usable once per season, and they stack. The healer's Vigour tonic needs 3 nettle, 1 honeycomb and 1 spider venom sac. The cook's Honey-glazed roast needs 1 boar meat, 2 bread, 1 truffle and 1 honeycomb. Both need skill level 15. The rare ingredients: honeycomb from berry picking (3%) or bears, spider venom from giant spiders (25%), truffles from wild boars (10%).

  **Home workstations** (built): these are add-ons you build inside your own house, for your trade only (your class, or a trade licence). They need no village plot and are built like a house, with materials plus work shifts. Each class has two. The first can be built from the Camp era. Starter stations: smith, hunter, healer and cook stations give a 25% chance of a bonus item when crafting in the village, and burn 1 firewood per craft (no firewood means no bonus). Woodsman: chopping block, 25% bonus when splitting firewood (1 wood → 4 firewood, a woodsman recipe; needs no fuel). Soldier: training dummy, which lets you train at home without a garrison (soldiers only, not licence holders). Merchant: big wicker basket, +10 carry. Rogue: lockpicking vise, 25% chance a lockpick that would break holds. Farmer: seed shelf, fields work +25% toward the harvest. Fisherman: bait barrel, 25% chance of an extra fish. The second needs a Village and mostly gives +1 yield on every gather, anywhere. The pairs: smith (anvil & bellows / ore sorting bench), hunter (tanning rack / trophy wall), woodsman (sawhorse / axe grinding wheel), farmer (seed shelf / root cellar), healer (herb drying rack / apothecary shelf), fisherman (bait barrel / net loft), cook (spice rack / bread oven), soldier (training dummy, which also lets you train at home / weapon rack, +50% raid defence share), merchant (ledger desk, +10 carry / strongroom, half auction tax and +40 storage), rogue (lockpicking vise, picks break half as often / hidden cellar, +10% theft and +20 storage).

  **Firewood economy** (built): woodsmen split 1 wood into 4 firewood, and the market sells it at its usual higher price. Every home workstation runs on it. Crafting stations and the training dummy burn 1 per use; always-on stations burn 1 each from home storage at the end of every season, or go cold for the next one. In winter the village burns 1 firewood per 3 people from its stockpile; if it runs short, people eat 2 extra food per missing firewood. Giving 12 or more firewood to the village earns renown.

  **Harvest shares** (built): fields work is tracked per player. At the autumn harvest each worker's share (2 food per work point) is either given to the village (feeds growth, 0.15 renown per food) or kept as wheat in their storage, to bake, trade or sell to a cook. Each player picks give all, keep half or keep all. Field shifts no longer give renown by themselves; giving does.

  **Supply and demand web** (balance pass, by logic): wood is in almost every station and building, so woodsmen always have buyers, with firewood as steady upkeep for everyone. Starter stations cost another trade's goods: leather from hunters for the smith, soldier, merchant and rogue; wood from woodsmen for all. Farmers who keep wheat sell it to cooks and bakers; cooks need hunters or fishermen for meat and farmers for bread; healers and cooks need rare drops that soldiers and hunters bring back. The village needs food (from harvest gifts) and winter firewood, both of which pay in renown. The NPC market stays the pricier fallback for everything. Value fixes: the cooking kit was worth less than its 3 copper bars (14 → 22); lockpicks were a big profit from 1 iron bar (15 → 9 each); the roast and tonic now earn a margin over their rare ingredients (rares 6 → 4, roast 24, tonic 18). The smith's anvil needs a Hamlet, since copper bars need the forge.

  **Named places** (built): a place is any connected body of the same terrain: a forest, a lake, a range of hills, a stretch of sea. The first player to name it picks the name (2 to 24 letters) from the hex card, and can rename it later. Nobody else can. The name is private to its namer until any hex of the place is on the town map; then everyone sees it, and the log announces it. On the map the name is drawn in a darker shade of that terrain's colour, sized by how big the place is, on a hex near the middle of the place. The whole label always sits over hexes of its own place. It never covers the village, a place of interest (ruins, lairs, caches), a camp, a pile or a player; ordinary gathering spots are fine. It never covers a hex another name already uses. It lies flat if it can, otherwise along a hex diagonal or upright, so it can follow a long thin lake or river, and it shrinks if it has to. Bigger places pick their spot first. A place too small or busy to hold its name shows it on the hex card only. Different kinds of water never touch: where a river meets a lake or sea, or a lake meets the sea, the lesser water hex becomes dry land. If two named places grow together as the map is explored, the older name wins.

  **AI villagers** (built): when creating a world the host picks 0 to 9 AI villagers (default 5). They take the trades nobody has, in this order: woodsman, farmer, hunter, smith, cook, healer, fisherman, soldier, merchant, rogue. Their class is public, and the character screen shows each trade's takers as small coloured letter icons. They use exactly the same actions and rules as players, so they cannot cheat. Each season, right at its start, an AI villager trades with the other AI villagers (needs for surplus, at plain value), buys what it still lacks at the market, crafts its trade's goods, goes out to gather or scout and comes home, then helps the village (food when it runs low, firewood before winter, materials for buildings, starting a new building when nothing is under way), builds a house and its first workstation, has tools repaired by the smith, picks its harvest share, votes and presses Done. Between turns it answers trade offers from players: it takes fair deals and turns down lopsided ones or ones that would take what it needs. While a player builds an offer to an AI villager, a live meter shows what it thinks: a dot on a red, grey and green line, labelled Bad offer (it will refuse), Fair (it will accept) or Good deal (it will gladly accept), with a one-line reason. The meter uses the same judgement the AI uses to answer, so it never lies. Each has a trait (honest, civic, greedy, lazy, steady) that shifts how generous, choosy and hard-working it is. They keep reserves, cap how much they stockpile, and choose a little imperfectly on purpose, so they keep the economy moving without gaming it. They do not chat, steal or bring charges. They run wherever the game runs: this device now, the server later.

  **Repairs** (built): every broken or worn tool has a Repair button in the bag and gear, and a broken tool also shows a "broken · Repair" alert in the top bar. The repair window lists every way to fix it, with one pay-with choice for all of them:
  - Ask a named AI smith: fixed on the spot, back in your bag, for half the market tinker's price. The smith keeps a few AP and grinding stones for this, and AI smiths start with 3 grinding stones.
  - Leave it for a human smith on the repair board: the fee can now come from your bag, and the tool comes back to your bag if you are in the village.
  - Grind it yourself (smiths), use a repair kit, or pay the market tinker.
  - Make a new crude tool instead.

  **Helpers** (built, replaces the old hired villagers): permanent hired hands, on Village → Helpers.
  - Each season the Elder's hall has 3 candidates, each with a name, a trait (diligent, quick learner, frugal, cheerful, steady) and one skill at level 8.
  - You can keep 1 helper, or 3 with a house. Helpers come out of the village's free workers, so the village gathers a little less food.
  - Orders, kept until changed: gather at a spot you have found in the safe lands, make a recipe you know from your storage (using your workstations and firewood), work on a building, work the fields (the share is yours), or rest. Each helper has 30 work points a season.
  - You give them a tool from bag or storage; it wears out. A broken tool stops the work until you take it back and repair it.
  - They level only in what they do, up to level 30.
  - Pay: 4 food a season by food value, plus 1 for every 10 levels of their best skill, taken from storage (or your bag in the village) at season end. The first season is paid up front.
  - One missed season: they work at 70% and next season want both seasons' pay. Miss again (cheerful ones wait one more) and they quit, leaving your tool in your storage.
  - Each helper's card shows their trait, pay status, current order (with what blocks it), skill bars, tool and wear, and what they did last season. A small lettered marker on the map shows where each one gathers.

  **Trade board** (built, Village → Trade):
  - **Offers** sell straight from the seller's village storage, so they keep selling while the seller is away. You post one from Storage with Offer: so many items, for so many of something (or coins once the bank opens), up to so many times. A hint says whether the price is cheap, about plain value or pricey.
  - **Requests** ask for goods at a price you set. The payment is set aside when you post, and paid out as people fill it.
  - The board has tabs for For trade, Wanted and Your posts, plus search. Anyone in the village takes or fills one lot or as many as they can afford. You can take a post down any time; a request's set-aside payment goes back to storage.
  - AI villagers post their spare goods every season, priced at value plus a markup set by their trait, asking for what they need. Between turns they buy players' offers they need and fill players' requests for things they have spare, when the deal is fair to them.
  - The trade window has an **Offers** button: for an AI villager it lists what they have spare and roughly what they want, and Ask adds it to your offer; for a player it lists their posts, with a Take button.

  **Storage** (reworked): each item has a − amount + stepper with Store and Take, an "all" shortcut, and an Offer button.

  **Ending a season** (changed): a season now ends early only when every player has pressed Done (or is on a routine), or when the 24-hour deadline passes. Running out of AP no longer counts as done: at 0 AP you can still eat, store, trade and pick your supper.

  **Supper** (built): everyone, players and AI villagers, eats once at the end of every season.
  - In the village: one item of food (anything with a food value: bread, cooked meat, berries, stew, rations and so on) from the bag or storage. Pressing Done opens a Supper window to pick which; tapping one eats it and finishes the season. If nothing was picked, the cheapest is eaten.
  - Out in the wilds: a travel ration, as before. Pressing Done without one shows a warning first.
  - With nothing to eat, hunger applies in the village too: health lost now, AP lost next season, stacking each season in a row until you eat.
  - The top bar warns "No food for supper".
  - AI villagers pick their cheapest food, keep at least 3 meals' worth, cook their own raw meat or fish when short, and dig into anything they have to buy food or tools when they have nothing spare.

  **AI villagers and people (built):** AI villagers now deal with players directly, not only through the board.
  - **Offers to you.** When you are in the village and hold something an AI villager wants (its needs, or inputs its trade cannot gather), it sends you a trade offer, paying in its spare goods at about plain value: civic 115%, honest 110%, steady and lazy 105%, greedy 95%. Each AI has at most one open offer to people and makes at most one new one a season; an unanswered offer is taken back after two seasons. A food offer always leaves you 3 meals. The offer card is tagged AI.
  - **Accepting from storage.** In the village, accepting any trade takes what your bag is short of from your storage; the card says so. Out in the wilds it still needs to be in your bag.
  - **Auction house.** Once it is built, each AI lists its two best spare goods there each season (stock capped at its spare amount, so it never sells its reserve), and buys people's listings it needs when the price is fair to it, paying from storage.
  - **Woodsmen keep wood for sale.** An AI woodsman keeps 12 wood on top of its own needs, splits only wood beyond that into firewood, sells other AI villagers at most half of that stock, holds it back from building gifts, and always lists wood first on the board and auction house.
  - **Inviting AI villagers.** Menu → AI villagers: invite 1 or more into a running world, up to 10 villagers in all. Each takes the next free trade, arrives with its kit and takes its first turn at once.

  **AI fixes (built):** an AI with a broken tool now gets it fixed first thing in the morning (from an AI smith on the spot, or the repair board), paying with spare goods or, if it has none, any goods but its last 3 meals. Before, a woodsman with a broken axe and no spare goods could sit idle for good. A hungry AI buys the cheapest meal the market has, one at a time, trades for food with any goods, and picks berries and wild wheat first when short of food or without its trade's tool; with nothing to eat it goes out down to 15% health instead of 35%.

  **Fish oil, cooks and healers (built):** two new demand loops tie fishermen, cooks and healers to everyone else.
  - **Fish oil.** Fishermen render 3 fish into 1 fish oil at a fire (Fishing 3, fishermen only; worth 4; the market sells a little at its usual markup). Cooks fry and bake with it, healers make salves and warming balms with it, and smiths need 1 for each repair kit (now worth 34).
  - **Well fed (the cook loop).** A cook's dish eaten for supper gives extra AP next season: fried fish +2 (2 fish + 1 fish oil → 2, Cooking 4), fish pie +3 (2 fish + 2 wheat + 1 fish oil, cooking kit, Cooking 10), hunter's stew +3. Only cooks make them and the market never sells them, so every player has a reason to buy from a cook every season. Cooks in turn buy fish and oil from fishermen, wheat from farmers, meat from hunters. The supper window shows each dish's AP; the quick Eat buttons leave dishes alone so they are kept for supper.
  - **Winter chill (the healer loop, part 1).** At the end of every winter season each player may catch a chill: 10% in their own house, 25% elsewhere in the village, 30% at a camp, 40% in the open. A chill costs 8 AP at the start of each of the next 2 seasons. Healers make the cure, a fever draught (1 willow bark + 1 chamomile, Healing 6), which ends it at once and gives back this season's 8 AP; the market keeps a few at a markup. A warming balm (1 fish oil + 2 nettle, Healing 8), used during winter, keeps the chill off and stops cold damage outside without a camp.
  - **Wounds (the healer loop, part 2).** A fight that leaves you at half health or less, or kills you, wounds you. While wounded, resting and the season's healing work at half strength. It clears at full health or at once with any healer remedy (poultice, salve, tincture, syrup, fever draught). This gives soldiers, hunters and explorers a steady reason to carry the healer's goods.
  - **Salve** now uses 1 fish oil in place of 2 berries (worth 10).
  - **Screens.** The top bar shows Chill and Wounded pills; the Location tab has an Ailments card with one-tap draught and balm buttons; item pages show the AP, cure and winter effects.
  - **AI villagers** make and use all of this: fishermen render oil first, cooks bake pies and fry fish, healers brew draughts and balms; any AI with a chill buys a draught, dresses its wounds and rubs on balm in winter, and once it has 3 meals it wants a cook's dish and eats it for supper. In test worlds (10 villagers, 30 seasons) a quarter of all suppers were cook's dishes, and seasons where the AI cook or fisherman did nothing fell from about half to 3% and 16%.

  **Trade web expansion and balance pass (built):** every trade now makes something at least two other trades need, and the town hall's bigger upgrades need goods from most trades.

  | Trade | New goods | Who needs them |
  | --- | --- | --- |
  | Farmer | Flax (wild wheat 35%, flax meadows), linen (3 flax), linen sack, travel cloak | Healers (bandages), merchants (sacks, cloaks), Village upgrade (10 linen), fisherman's net loft |
  | Merchant | Linen sack, travel cloak; pays 20% less at the market; only buyer of caravan rares (honeycomb, truffle, spider venom) | Everyone (sack +10 carry, cloak halves chill and winter cold), cooks and healers (rares) |
  | Woodsman | Plank (2 wood), charcoal (3 wood → 2) | Village and Town upgrades, garrison, auction house, every second home workstation; smiths (iron with charcoal instead of coal) |
  | Smith | Nails (1 copper bar → 10); copper bars now also burn 1 firewood | Village and Town upgrades, garrison, auction house, some workstations |
  | Hunter | Feathers (rabbits 50%, deer 30%), fletched arrows (crude bow hits 75% instead of 50%) | Anyone who hunts |
  | Healer | Linen bandage (linen + yarrow → 2; heals, dresses wounds) | Fighters and explorers |
  | Cook | Minced meat pie (+5 AP supper; 4 raw meat + 1 wheat, cooking kit, Cooking 8, 2 AP; hunters' steady buyer), honey cake (+3 AP; farmer + caravan honey) | Everyone at supper |
  - **New skill: Tailoring** (17 skills now): linen, sacks and cloaks. Sack needs Tailoring 1, cloak 5.
  - **Town hall costs:** Hamlet 120 wood, 80 stone (was 150/100). Village 220 wood, 180 stone, 30 planks, 40 nails, 10 copper bars, 12 leather, 10 linen. Town 400 wood, 380 stone, 60 planks, 120 nails, 30 copper bars, 30 iron bars. Hunters' lodge now 20 wood + 3 leather (was 6 hide).
  - **Balance found by simulation** (5 worlds, 10 villagers, 60 seasons): before, no world reached Hamlet in 40 seasons because nobody brought stone, and AI villagers always started the next town hall before the forge or workshop, so crafted goods never appeared. Now AI villagers build this era's key buildings first, gather what public buildings lack (getting a pickaxe for stone if needed), give from their working stock (keeping 4), the civic and honest ones buy a few missing materials at the market, and they finish their own houses. Hamlet now arrives in seasons 12–31 and Village in about 47–49 with AI villagers alone; real players should be faster.
  - **Values:** plank 3, charcoal 2, nails 0.7, linen 3, sack 14, cloak 18, copper bar 6.5.
  - **Still uneven:** fishermen, cooks and healers end up 2–4× richer than woodsmen, smiths and merchants in AI-only worlds. Hunters sit idle in about a quarter of seasons once they have 40 meat, because nobody buys more.

  **Balance pass 2 (built):** a value-per-AP table showed crafting paid 2–15 value per AP while chopping wood, mining stone and fishing paid 0.35–0.7, so gathering trades fell behind. Changes:
  - **Craft AP by size:** worth under 15 costs 1 AP, 15–29 costs 2 AP, 30 or more costs 3 AP (iron and copper armour, iron tools and swords, repair kits). The minced meat pie is set to 2 AP.
  - **Bulk yields:** groves and stone outcrops give +1 per gather, ancient hardwoods +2.
  - **Value fixes:** charcoal 3 wood → 3 (worth 1.5 each), nails 12 per copper bar, flax 0.8, linen 3.5.
  - **Minced meat pie** (+5 AP supper) replaces the old meat pie: 4 raw meat + 1 wheat, so hunters always have a buyer.

  | Measure (5 worlds, 10 villagers, 60 seasons) | Before | After |
  | --- | --- | --- |
  | Hamlet reached (season) | 15–33 | 11–25 |
  | Village reached | 2 of 5 worlds (seasons 44, 58) | 2 of 5 worlds (seasons 33, 49) |
  | Hunter idle seasons | 24% | 8% |
  | Woodsman average wealth | 223 | 288 |
  | AI suppers that are a cook's dish | 58% | 62% |

  Still open: cooks (734) and fishermen (622) end up richest and soldiers poorest (192); healers sit idle in about a quarter of seasons, mostly winter when herbs sleep; wood is overstocked at the market a third of the time.

  **Soldiers (built):** soldiers were the poorest trade (average wealth 192) because raids were won 13–0 with or without them and their fights produced nothing others needed. Five changes give them work, pay and goods to sell:
  - **Raids grow with the village.** Raiders now bring half of the village's ordinary defence (its people and every defender's plain fighting) on top of the threat that builds each season. Walls, the watchtower, the garrison, the watch and soldiers (still counted double) decide the fight. Raid win rate with 10 villagers including a soldier: 99%; with 5 villagers and no soldier: 64% (was 81%).
  - **Watch duty** (5 AP, up to 6 shifts a season, can be a routine): +4 raid defence per shift, +8 for soldiers, for that season; the village pays 1 bread a shift from its stores while it has food to spare (at least 2 per person after paying). Card on Village → Overview.
  - **Raid spoils:** beaten raiders leave goods worth 25% of their strength (leather, copper bars, wolf pelts, bread; scrap iron from Village onward; coins once the bank is open), shared by each defender's share of the defence.
  - **Lair bounties:** clearing a lair within 8 hexes of the village pays 2, 4, 7, 11 or 16 bread by danger ring, once a year per lair, while the stores allow.
  - **Monster parts feed other trades:**

  | Monster | New drop | Used by |
  | --- | --- | --- |
  | Wolf | Wolf pelt (replaces hide) | Hunters: 1 pelt → 2 leather. Farmers, merchants: fur-lined cloak (2 linen + 2 pelts) |
  | Bandit | Leather | Anyone |
  | Giant spider | Spider silk (1–2) | Fishermen: fine rod (2 wood + 2 silk). Hunters: hunting bow (3 wood + 2 silk) |
  | Orc raider | Scrap iron (1–2, replaces iron bar) | Smiths: 2 scrap + 1 firewood → iron bar, no ore or coal |
  | Bog troll | Troll fat (1–2) | Healers: salve without an infirmary (fat + 2 yarrow), warming balm (fat + nettle) |
  | Dire bear | Dire bear pelt | Farmers, merchants: fur-lined cloak (2 linen + 1 pelt) |
  - **Fur-lined cloak** (worth 28): in your bag, a quarter of the chill chance and no cold damage sleeping outside.
  - **AI soldiers** stand 4 watches a season; every AI stands 2 when the watchtower warns of a raid. AI villagers no longer use up goods a public building is still waiting for, which had kept linen from the Village upgrade.
  - **Result** (5 worlds, 60 seasons): soldier average wealth 192 → about 660 (mostly bread from watch pay that AI soldiers hoard; real players will spend it). 4 or 5 of 5 worlds now reach Village within 60 seasons (seasons 33–57), up from 2 of 5.

  **Trade window (rebuilt):** one screen shows the whole deal. Location → Others here → Trade opens it.
  - **Top:** the other villager's name, colour, AI trait in words (honest, steady, community-minded, drives a hard bargain, easy-going) and class if revealed.
  - **The deal:** You give and You get side by side, each item with − / + and a typed amount, ✕ to remove, and the total worth of each side.
  - **Verdict:** for AI villagers, a live meter (No deal / Fair deal / Gladly) with their reason, and **Make it fair**, which adds the fewest of your goods (what they want first, then what you hold most of) until they would accept, then trims any excess. If they will never accept (they need it, or don't have enough) it says why. For players it just shows both sides' worth.
  - **Send** names what happens: Offer trade, Give as a gift, or Ask for it. It is greyed out while an AI would say no. AI villagers answer at once: a toast says they accepted and what you got, or the window stays open with their answer.
  - **Pick goods** from three tabs: Theirs (an AI's spare goods, or a player's board posts), Yours (bag, plus storage in the village, with a “wants” badge on what that AI is looking for) and Search (any item, most traded first). Tapping a card adds 1; a badge shows how many are in the deal.
  - **Storage counts in the village:** offers now draw on storage there, as accepting already did.
  - AI villagers now price their goods in everyday things people can pay with, not in things like a linen sack.

  **Screens pass (built):**
  - **Village tabs** sit in two rows of five and four, all visible at once (no sideways scrolling). The trade board tab is now called Board, so it is not confused with Market. Overview's numbers are a 2×2 grid on phones.
  - **Market:** a Barter (or Buy / Sell) | Auction house switch; **Pay with** is a row of chips showing what you can pay with and how many you hold; items are grouped under Food, Tools, Materials, Gear and Other, with counts on the filters. Each item has an amount stepper and one Buy button that shows the full price (“Buy · 20 wood”), plus stock, what you already have, the rough price each, and in red why you cannot buy (“you need 20, have 12”, sold out, season limit). Selling (once coins exist) works the same way.
  - **Auction house form** lists only what is in your storage, with counts, and prices only in coins or everyday goods.
  - **Storage:** one-tap **Store all** / **Take all** per item, a ⋯ drawer for exact amounts and Post on board, and a **Store all goods** button that keeps tools, gear, rations and 3 meals in your bag.
  - **Others here** (Location) is a compact list: colour badge, name, class, combat level and a Trade button.
  - **Trade window:** goods cards never grey out. A card in the deal shows − count + right on it, so you can change your mind from the list; tapping past what they have says so. Send stays available even when an AI would say no: they answer with their reason and the window stays open.

  **Building, storage and helpers (built):**
  - **Materials from storage:** each material row on Build has an amount stepper (starts at what is still needed) and Bag, Storage and Stockpile buttons (stockpile for village buildings only), each showing how many you hold. A progress bar shows each material and the whole project.
  - **Work follows materials:** a building can take at most the same share of its work as the share of its materials delivered (by count: 40% of materials in → at most 40% of the work). Work beyond that is refused with a note; helpers and AI villagers follow the same rule. Test worlds still reach Hamlet in seasons 12–21 and Village in 35–56.
  - **Storage without a house:** 100 (was 60). A house still gives 400.
  - **Helper pay is your choice:** Set pay on a helper opens a picker: food (any, cheapest first, the default) or any good you hold (not tools or gear) with an amount, and a fair-amount shortcut. The helper judges pay by value against what they ask (their food wage, 1 value per food): 150% or more → Generous, 10% more work; 100–149% → Fair; 50–99% → Stingy, work drops by the shortfall; under 50% → counts as unpaid (slower, then they quit after their grace). Pay comes from storage, and your bag when home; back pay is always in food. Hiring still takes the first season in food up front.

  **Tool wear in storage (fixed):** worn tools now keep their wear in storage and the camp stash (a list of wear values per item; other stored units are fresh). Storing the last one from your bag takes its wear along; taking from storage brings fresh units first, then worn ones; a helper's tool going to storage (swap, let go, quit) keeps its wear, and handing a tool from storage gives a fresh one first. Before, a stored tool came back as new. Storage rows show uses left for worn tools.

  **Top bar popups (built):** tap AP, health, renown or the bag in the top bar.
  - **AP:** next season's AP with the reasons (base 50, hungry if nothing for supper or no ration, chill, well fed from tonight's supper); items to use now (+5 AP tonics and feasts, a fever draught when chilled) with Use buttons; cook's dishes you hold with “Eat for supper” (works from storage at home).
  - **Health:** what it means, Rest, and every food and remedy you hold, best first, with Eat/Use and “treats wounds” where it does.
  - **Bag:** everything in it with weight, uses left on tools, quick Eat/Use, and links to Storage and the full bag.
  - **Renown:** your rank, what it does (AI villagers vote the most renowned for Mayor and back them against recall; it shows who did most for the village), every way to earn it with amounts, and the top 5. Renown has no other effect yet: a candidate for small perks later.

  **Home tab (built, to grow into a big part of the game):** Village now has 10 tabs in two rows of five: Overview, Quests, Home, Build, Market / Board, Council, Helpers, Storage, Town. Home has two views:
  - **My home.** Without a house: what a house changes (storage 100 → 400, season healing 25% → full, helpers 1 → 3, winter chill 25% → 10%, workstations unlocked), a Start building button, then the house project itself with its materials and work, and your trade's workstations shown greyed out. With a house: a summary (storage used, full healing, 3 helpers, 10% chill), workstations being built, and all workstations with Start / built / lit status and firewood at home.
  - **Visiting.** Everyone with a house (with how many workstations) and everyone still without one (or building, with materials %). Each home has a Visit button marked “soon”: visiting is not built yet.
  - **Build** now holds village buildings only; your house and workstations moved to Home (Build links there when you have one going).
  - **Next for Home (ideas, not built):** visiting homes (see how others live, leave a gift), rooms and furniture with small bonuses, guests.

  **Town chat (built):** a new Chat tab (bottom bar on phones, side tabs on PC) with an unread badge. One shared chat for everyone, messages up to 200 characters, the last 300 kept; each shows the season and where it was said if not in the village. Quick lines suggest “Anyone need \<your biggest stack>?”, “Looking for bread” and “Hello!”; Enter sends.
  - **AI villagers answer trade talk** when they are on the speaker's hex (or both in the village). The game reads item names (singular or plural) and an optional number, and the intent: “anyone need / selling / spare / for sale” means you have it; “need / want / looking for / anyone have / who sells” means you want it.
  - **You have it:** up to 2 AI villagers who want it (needs or inputs they cannot gather) send a real trade offer, paying in their spare goods at about plain value, and say so in chat. If they want it but cannot pay, one says so.
  - **You want it:** up to 2 AI villagers with it spare offer about 10 worth of it (or the number you named) for something you hold, what they want first, at their usual markup. If you have nothing they would take, one says so.
  - **Nobody:** one villager on the hex says nobody has it spare / needs it right now. A greeting gets a hello back.
  - AI messages with an open offer have a “See the offer” button that jumps to Location › Trade offers.

  **Balance pass 3 (built):**
  - **Helpers do less:** 20 work points a season (was 30), so a helper gathers about half what an active player does. Their crafting now costs work by the recipe's AP like yours (big items cost them 2–3 points each).
  - **Helpers eat real meals:** pay is 5 food worth a season (was 4) in bread, cooked meat or fish, rations or a cook's dish; raw fish, meat, wheat and berries no longer count. Set pay offers only meals (and coins once the bank opens). Hiring up front and back pay are in meals too. Old saves that paid in other goods switch back to meals with a log note. This gives cooks and bakers a steady buyer in every player who keeps helpers.
  - **Wood shortage:** in test worlds half of all waiting on buildings was waiting on wood. Changes: crude tools work 65% of the time (was 50%; fletched arrows 85%), a new **Lumber camp** village building (Camp era, 25 stone + 10 wood + 10 work, +1 wood per chop for everyone; AI villagers build it first), the market keeps 50 wood and 40 stone (was 30/30), and helpful AI villagers get a crude axe when a public building is short of wood, as they already did a pickaxe for stone.
  - **Result** (5 worlds, 10 villagers, 60 seasons): Hamlet in seasons 11–23, Village in all 5 worlds (seasons 40–54; was 4 of 5). Raids still won 99% with a soldier.
  - **Still uneven:** soldiers (\~700), fishermen (\~650), cooks and healers (\~580) end up richer than woodsmen, farmers, smiths and merchants (\~270–310) in AI-only worlds; much of the soldier and cook wealth is food AI villagers hoard rather than spend.

  **AI villagers spend their surplus (built):** an AI villager (not the lazy ones) with spare goods worth over 80 and meals for 3 seasons of wages hires helpers, up to its limit and the village's free workers. It keeps meals for 2 seasons of wages (buying bread when short) and orders helpers each evening: public building work first (within what materials allow), then its own house or workstation, then the fields, then a found spot that needs no tool. In test worlds the village's helper slots fill (6–13 helpers by season 60), and the richest-to-poorest gap between trades narrowed from about 2.9× to 2.7× (smith \~250 to healer \~680). Nails are now worth 0.8 and copper bars 7, a small lift for smiths.

  **Village commissions (built):** crafted goods (anything a recipe makes that is not food: planks, nails, copper and iron bars, linen, leather, grinding stones, firewood) given from your bag or storage to a public building are paid for: 50% of their worth in bread from the village's stores, while it keeps at least 2 food per person; fractions carry over. Raw goods still earn renown, not pay. Build shows “village pays \~N bread” on each crafted material. In test worlds smiths rose from \~250 to \~320 and woodsmen to \~410; the richest-to-poorest gap is now about 2.3× (hunters \~290, soldiers \~670). Also fixed: the helper-meal rule had a name clash with the supper rule, so berries briefly counted as helper pay.

  (built) Seasons drive the wilds. Each plant can only be picked in two of the four seasons (C.GROWS: 0 spring, 1 summer, 2 autumn, 3 winter): yarrow, chamomile and flax spring/summer; nettle and mushrooms spring/autumn; marsh mallow, berries and wild wheat summer/autumn; willow bark autumn/winter; the new wintergreen winter/spring (forest and swamp herb patches). Out of season a patch is bare: the Location card says "Out of season: grows in …" and item info shows when an item is gathered. New: a mushroom ring POI (mushrooms), mushroom soup (cook: 3 mushrooms + 1 wheat → 2, well-fed) and a winter fever draught (healer: willow bark + wintergreen) so remedies exist in the cold. Winter beasts (C.WINTER\_BEASTS): hunting +1 in winter, lairs refill 2 a season and can hold 1 extra, starving tier-0 beasts can ambush even in the safe lands (4%), and ambushes in wilder lands are ×1.5. Seasonal market (C.SEASON\_MARKET): seasonal plants drift toward 1.5× base stock in season (cheap) and 0.4× out of season (dear; price is set against base stock), so goods laid by in summer sell well in winter; market rows show an in season / out of season tag; gluts of perishables drift back twice as fast. AI fixes found while balancing: hunters sat idle because spare bows and tents filled their bag (now one tool per kind goes out, spares and tents stay home, heavy inputs kept to 3); out of arrows they buy wood or crude arrows; urgent market buys fall back to any goods; stashing puts in what fits; a nearly full storage gives by-product piles to the village stockpile. Sims after: every run reaches village era (seasons 27–51), hunter idle \~1%, meat pies \~210 a run (was 47).

  (built) Village Overview is a dashboard. Top: the task banner, then "needs attention" notes (raid announced, food running out, cold hearths, town hall ready to grow, council votes, quests ready, helpers needing orders, jobs for your trade, low defence), each a button that jumps to the right tab or popup; "All quiet" when none. Six tiles (Season, Food, People, Defence, Town hall, Stockpile) with icon, big value, coloured top edge (good/warn/bad), a bar and a one-line hint; each opens a popup (modal 'vpop:\<key>') with the deeper story: Season = this season's note, a plant calendar from C.GROWS and the year at a glance; Food = end-of-season forecast (gather, harvest, eaten, cold hearths, spoilage) and how to help; People = room for people breakdown, helpers, residents; Defence = defence vs likely raid strength, where defence comes from, raid chance, how to help; Town hall = next era requirements and the era road; Stockpile = firewood for winter, treasury, contents. Then "Being built" (progress bars, to Build), a Buildings grid of icon tiles (each opens a popup with what it does, level, position it opens, next level cost, links), "In the village now" avatars (tap to trade) and "Last season" news. Engine helpers for this: E.raidOdds (shared with the raid code), E.popCap, E.foodForecast. Town tab is now the village job board: Stand watch (moved from Overview; shows defence vs raiders, shift pips; jumps to the top when a raid is announced), Share your map, Repairs (smiths), Locked boxes (rogues), Shady business (rogues only); your trade's jobs come first and are marked; the Town chip badge counts jobs for your trade plus an announced raid. Build cards show building icons.

  (built) Dashboard style on every tab. Shared pieces in ui.js: icon maps (IEMO items, SKEMO skills, PEMO places, MEMO monsters, TEMO terrain, GEMO quest givers; iemo(k) falls back by kind, scrolls 📜, broken tools use the base icon), ilink() now shows the item's icon everywhere, card(title, sub, actions, cls, icon) draws an icon square, tileRow(tiles, 'compact'|'compact four') draws small clickable tiles (popup via data-hpop, help via data-help, skill via data-skill), shead(icon, title) for section headings. Tabs: Location = terrain icon, tiles Danger (popup lpop:land: move cost, danger by ring, what is found here, staying out), Health, Bag, Rations or Supper; every spot, lair, ruin, search, pack, rest and ailment card has an icon. Quests = tiles Quests/Ready/Board, giver icons and progress bars. Build = tiles Plots/Fields/Harvest. Council = tiles Mayor/Treasury/Laws. Helpers = tiles Helpers/Free/Wages, candidate skill icons. Storage = tiles Storage/Bag/Stockpile. Bag = Weight/Food/Tools. Gear = Accuracy/Max hit/Armour/Health (open the skill popups) and slot icons. Crafting = Ready now/Recipes/AP. Skills = Combat/Total/Class and skill icons. Log = People as a card grid (tap to trade, ✓ done / AP left / ↻ routine) and the chronicle grouped under season headers with red/green marks. On phones compact tiles drop the i marker and wrap values.

  (built) Renown matters (C.RENOWN). It fades 2% a season. Titles: Newcomer 0, Known 5, Respected 15, Honoured 30, Hero 60 (shown in Log, Others here, the renown popup, Mayor vote list). Vote weight = 1 + 1 per 15 renown, at most 3, +1 for the Mayor (proposals, trials, Mayor election). Mayor candidates need 5, proposals need 3, starting a house needs 5. The season's best helper candidate (level 14, diligent/quick/frugal) only works for 15+; helpers hired at 15+ ask 1 food less (h.wageCut). Tied trials go to the far better-known side. New sources: materials for village buildings (+1 per 100 worth), patrols, finished roads, frontier lairs, feast givers. Protected land (C.PROTECT, E.protectInfo): the first ring is always protected, plus 1 hex per 10 steady defence (E.steadyDefence = villagers, walls, paid guards, not who is home), +4 per watchtower level (watchtower now has 2 levels, each also +1 ring of reach; base reach 2) and patrol hexes this season. Land stays connected; the Mayor's picks first (A.protectTile, hex card buttons Protect / Always keep / Leave unprotected; picks further out wait), then the busiest hexes (tile.use from gathering, decays 30% a season) inner rings first. Effects: no ambushes (incl. winter beasts), lairs capped at 1 at season end, helpers can gather there even outside the safe lands, roads can be built. Map draws a dashed golden line around it. Patrol (Town job, 4 AP, max 3, +1 hex / +2 soldiers this season, 1/2 bread, Scouting XP, +0.2 renown, routine-able). Roads (A.road on a protected hex, 3 AP + 1 stone a shift, work 6 by construction power; done = 1 AP less to enter, +0.5 renown; drawn on the map; routine-able). Frontier bounties: lairs just outside the line pay +2 bread and +1 renown, any distance. Harvest feast (A.feast): the Mayor, or with no Mayor the most renowned person home, once a year, costs pop food and needs 2× pop left; everyone home at season end gets +3 AP, givers of 6+ food that season +1 renown. AI: soldiers patrol 2/season (civic sometimes), host calls the feast at harvest when it can, non-lazy AI lays road on busy protected hexes when carrying stone, AI hires respect the renown gate. Sims: every run still reaches village era; protected land grows from \~9 to \~16-20 hexes.

  (rule) UI text rule, for every new screen: show the key fact first (a number, a verdict, a button); anything longer than a line or two goes behind a tap. Use fold(id, icon, title, hint, body) in ui.js: a small expanding row with an icon, a title and a short hint on the right ("8 of 8 unlocked", "15 ways", "14 now") so players know what is inside before opening it. Folds start closed and remember being opened (stored with the section state). Long explanations of a whole system stay in the ? help popups. No intro paragraphs at the top of tabs: a one-line note at most. (built) Applied to: renown popup (What it gives you / How to earn it / Most renowned), village popups (season note, plant calendar, the year; food help and why; people room, growth, residents; defence how raids work, sources, help; protected land what/how many/which/grow/roads; town hall; stockpile), the hex popup, item info (where it comes from, used to make), skill info (gathering, recipes, gear), health popup, supper, board and chat intros, and the new-season report (village news folded with a count and a bad-news flag).

  (built) Ten social and seasonal features. 1 Village orders (C.ORDERS, village.orders): Elder Maren posts one at a time for what public buildings are short of (or firewood before winter); the Mayor can post more (A.postOrder). A.fillOrder from bag or storage: goods go to buildings that need them, the rest to the stockpile; each delivery paid in bread (0.6 of worth) while stores allow; filled = +2 renown to the top giver, +0.5 to everyone who gave; lapse after 4 seasons. Shown on Overview and the Town board; AI give spare goods. 2 Mayor campaigns: A.campaign (5+ renown, a line of text, stand down with empty text); AI vote by E.mayorScore = renown + campaign bonus, and a real player who stands gets +8 and up to +10 for recent work and gathering. Council shows candidates with Vote buttons. 3 Nettle: nettle soup (cook, +1 AP) and nettle linen (farmers, merchants). 4 Weather (C.WEATHER, state.weather / weatherNext): 45% chance each season of an event for the coming season, announced a season ahead (drought, golden summer, fish run, wet spring, storms, fat game, hard winter, mild winter) changing yields, village food, ambushes or move cost; shown in the Overview alerts, Season tile and popup. 5 Preserving: salt pans by the sea (farming 1, no tool; added to new worlds via @coast weight), salt; salted fish and meat (fishermen, hunters, cooks), dried berries (everyone). Items with keeps: eaten instead of a travel ration when out with none; worth 1.5× when given to the village in winter. 6 First steps guide (C.GUIDE, p.guide): after the Elder's starter quests, six steps (tool, gather 10, trade once, help build, 5 renown, start a house), each with a reward and +0.5 renown; shown as the task card. 7 Today's need (C.NEEDS): one villager request a season, in-season items only; anyone fills it once (A.fillNeed) for bread and +0.5 renown. 8 Visiting: Home › Visiting › Visit opens a home: tiles, borrow a workstation of your trade for 2 bread to the owner for the season (per-use crafting bonuses, no fuel; p.borrow), and leave a gift from your bag (worth 6+ = +0.3 renown). 9 Expeditions (C.EXPEDITION): anyone plans; people add 10 AP at a time and travel rations; leaves at a season end with 60 AP, 4 rations, 2+ people (gives up after 2 seasons, rations returned); away 2 seasons; success chance from AP × combat level; rare loot by share to storage, +2 renown (failure: less loot, −30% HP). AI soldiers and hunters plan and join. 10 Identity: crest and motto set by the Mayor (crest button in the Village header opens the identity popup; AI Mayors pick one); what the village does most in a year (gathering and crafting by skill) becomes its trait at winter end, e.g. Kitchen town, giving everyone +15% XP in that skill. Sims: all runs reach village era; market overstock gone.

  (built) Perks (C.PERKS, A.pickPerk, p.perks): at levels 20 and 40 each trade skill offers two perks, chosen for good. Gathering skills: +1 per gather or tools wear half as fast (herbalism and farming: +25% XP), then 1 in 5 gathers yield double or gathering costs 1 AP. Making skills: 15% materials not used up or 15% bonus item, then crafting costs 1 AP less or 25% one more. Construction: +25% building work or +50% road work, then +25% more building work or roads need half the materials. Shown in the skill popup; Skills chip badge, a Perks tile and an Overview note when one is waiting. AI picks at random. Animals (C.ANIMALS, p.pens): with a house, build a chicken coop (10 wood, 2 planks) or sheep fold (20 wood, 4 planks), each starting with 2 animals. Each season they eat wheat from storage (0.5 per chicken, 1 per sheep); fed, they give eggs (1 each) or wool (1 per 2 sheep) to storage and may breed up to 8/6 (farmers 1.5×); unfed, nothing and one may wander off. Butcher one for meat. New recipes: omelette (cook, +2 AP), wool cloak (farmers, merchants; as warm as fur); eggs in Today's need. AI farmers keep both, cooks a coop. Sickness (C.SICKNESS, village.sick): from year 2, about 5% a season (twice in winter, half with an infirmary, more in a big village) a sickness starts with 3–5 ill; it grows 30% a season, the sick do not gather food, the village does not grow, and after 2 seasons people die. Players at home can catch it (−8 AP a season for 2 seasons, cured by any remedy). Remedies given at the Town board (Tend the sick) cure 1–3 each and pay 2 bread and +0.3 renown per cure. AI healers tend the sick. Millbrook (C.OUTPOST): a trading village placed 8 hexes out (existing worlds get it on load). Merchants (class or licence) see it on their map and get an errand: reach it (+1 renown, 4 bread), then share it on the town map (+1 renown, 2 rations). Its market sells iron and copper bars, salt, honeycomb, linen, spider silk, gold ore, wool and paving stone; pay with goods from your bag (it counts what it wants, like leather, pelts, cloaks, planks and pies, at 1.2–1.4× worth, anything else at 0.6×) or coins; merchants buy at a quarter off. Carrying more than 25 weight through the wilds raises ambush chance by 30%. AI merchants scout toward it and make trading runs. Roads (C.ROADS): built anywhere outside the villages, as a group or alone, in tiers: dirt road (6 work, no materials, −1 AP to enter), gravel road (Village era, 8 work, 1 crushed stone per shift, −2 AP, half the ambushes), paved road (Town era, 12 work, 1 paving stone per shift, entering costs 1 AP, no ambushes). Smiths make crushed stone (3 stone → 2) and paving stone (forge, 4 stone → 2). Helpers get a Roads order tab: road hexes and the hexes next to them and the village, in the safe lands, borderlands or protected land, materials from your storage. Roads are drawn on the map as lines between road hexes, coloured by tier; Millbrook has a marker.

  **Potion Brewer** (planned): a later, advanced class that makes all kinds of potions and elixirs.

## Gathering, tools and repairs

Wood, ore, fish and game each need a tool in the bag; herbs, berries and wild wheat need none. Every tool wears out, which keeps smiths and the market in constant demand.

- **Gathering** costs 2 AP. Yield grows with skill level, tool tier, season, camp and buildings. Hunting also uses up one arrow per try.
- **Crude tools** (axe, pickaxe, fishing rod, bow, arrows, club) can be made by anyone but only succeed 50% of the time. A miss still costs AP and gives a quarter of the XP.
- **Better tools** come from professions: copper and iron axes and picks (smiths), hunting bow (hunters), fine rod (fishermen).

| Item | Lasts |
| --- | --- |
| Crude tools | 20 uses |
| Cooking kit | 40 uses |
| Copper axe or pickaxe | 50 uses |
| Fine rod, hunting bow | 60 uses |
| Iron axe or pickaxe | 100 uses |
| Club / copper sword / iron sword | 30 / 60 / 120 fights |
| Leather / copper / iron armour | 40 / 80 / 150 fights (only when hit) |

- **Breaking:** a worn-out item becomes a broken item and is unusable until repaired.
- **Repairs and top-ups** restore a worn or broken item to full:
  - **Smith with a grinding stone** (3 stone, smith-made): 2 AP. Others post the item at the village with a fee; any smith can do the job and the game guarantees the hand-off.
  - **Repair kit** (smith-made from 2 copper bars, 2 grinding stones, 1 leather, 1 fish oil; market 24 food): anyone, anywhere, 2 AP.
  - **Market tinker:** food price that scales with wear, plus 3 AP, village only.

## Crafting

Each craft costs 1 to 3 AP by what it makes (worth under 15: 1 AP; 15–29: 2 AP; 30 or more: 3 AP) and needs the right skill level, the materials, and sometimes a place or a tool.

- **Places:** anywhere; fire (the village hearth or your camp); or a village building (forge, workshop, infirmary).
- **Tools in the bag:** the cooking kit for travel rations and stew.
- **Key chains:**
  - Fish or raw meat → 1 cooked meat; boar meat → 2 cooked meat; 2 wheat → bread.
  - 2 bread + 2 cooked meat → 2 travel rations (cooks only, needs the cooking kit).
  - Hide or 3 small skins → leather (hunters); leather + wood → tent (hunters).
  - 2 copper ore → copper bar; 2 iron ore + coal → iron bar (smiths, at the forge).
  - Iron bar → 2 lockpicks (smiths, Smithing 16).
- **Learning:** from class, from skill levels, from scrolls sold by the market scribe, or from scrolls found in ruins and locked boxes. Scrolls can be traded.
- **Hidden recipes:** players only see recipes they know, so discovering one feels like a reward.

## Food, rations and hunger

Travel rations limit exploration early on and give cooks a purpose: either come home at season end, carry a ration, or accept a punishment that stacks.

- **Season end outside the village:** eat one travel ration from your bag. Ending the season in the village needs none. Camps count as outside.
- **Hunger stacks:** each season in a row without a ration costs 20% more health and 10 more AP next season, up to 4 deep (−80% health, −40 AP). It resets on eating a ration or sleeping in the village.
- **Sources:** only cooks make rations (2 bread + 2 cooked meat → 2). The market sells them for 8 food worth of provisions. New characters start with none.
- **Village food:** the village eats its population each season (1.5× in winter). Villagers gather some food themselves; the fields and the autumn harvest add more. Field work is capped by the fields' level (12 per level per year), so expanding the fields matters.
- **Growth and hunger:** a well-fed village grows up to its building-based cap; a starving one loses people. Without a granary, 15% of food spoils in winter.
- **Eating to heal:** cooked meat, bread and stew restore health; poultices and salves heal more with Healing.

## Village and town hall

The town hall is the main building: each upgrade unlocks better buildings and progression, and brings stronger raids. Anyone can start any building, including an upgrade; players who do not want to choose just put resources into the projects they like most.

1. **Camp** — the start: Elder's hall, market, fields.
2. **Hamlet** — first town hall upgrade.
3. **Village**
4. **Town**
5. **City**

What each level costs and unlocks is still to be designed (see Open questions).

- **Building projects:** anyone starts one; anyone gives materials (from their bag or the shared stockpile) and work shifts (3 AP each). Finished when both are complete. Buildings need free plots, and the village gets more plots as it grows.
- **Buildings so far:**

| Building | Unlocks | Position |
| --- | --- | --- |
| Elder's hall | Quest board, town map, hiring, posting boxes and repairs | — |
| Market | Rations, tools, scrolls, repairs | — |
| Fields (6 levels) | More food and field work | — |
| Palisade | +15 raid defence | — |
| Forge | Smelting and smithing | Master Smith |
| Workshop | Bows, armour, fine rods | Master Crafter |
| Granary | No winter spoilage, more people | Head Farmer |
| Infirmary | Salves, better village healing | Village Healer |
| Hunters' lodge | +1 hunting yield | Head Hunter |
| Watchtower | +10 defence, raids announced a season early | Captain of the Watch |
| Garrison | Combat training (also as a routine), +10 defence | Drillmaster |
| Auction house | Shared player market | Auctioneer |
| Bank | Gold coins (planned) | Banker |
| House (personal) | 400-weight storage, full rest | — |

- **Positions** (planned): craft positions go to the highest skill; political ones are elected.
- **Hired villagers:** pay food to have a villager work a charted spot for 2 seasons, delivering 4 a season to your storage. More people means more workers.
- **Storage:** every player has a lean-to (60 weight) in the village, or a house (400).

## Economy

Players trade with each other cheaper than the NPC market, which is always available as a fallback. Before the bank, everything is barter and paid in goods or food.

- **NPC market** (built, fixed prices for now): rations, crude tools, arrows, cooking kit, lockpicks (steep), repair kits, recipe scrolls, repairs. Paid in provisions from your bag (bread 3, cooked meat 2, raw food 1, berries ½).
- **Supply and demand** (planned): buying from the market pushes its price up, selling pushes it down, and prices drift back over time. The market has shared stock that refills each season, and each player can buy at most a set amount of an item per season, so no one can corner it.
- **Face-to-face trade** (built): on the same hex, offer items for items or as a gift. Offered items are set aside until accepted, declined or cancelled. A search box and the 5 most-traded items help find what to ask for.
- **Auction house** (built, must be constructed): sellers list from their village storage; buyers pay from theirs; goods land in storage. Nothing moves from far away. 10% sales tax goes to the village; merchants pay half.
- **Gold and the bank** (planned): Camp, Hamlet and Village are a pure barter economy: no coins exist, and the market takes goods as payment. Coins enter the world when a Town builds its bank. From then on coins come from selling to the market, quests, sunken purses, ruins, caches, shipwrecks, locked boxes and bandits, not from minting gold ore. Licences are sold for coins, so they arrive with the bank.
- **Contracts** (planned): "20 coins for 50 wood by next season". The game holds the payment until delivery.
- **Player workshops** (planned): a smith builds their own forge; others pay a fee to use it, as with Eco's crafting tables.
- **Services with guaranteed hand-off** (built): rogues open posted locked boxes, smiths repair posted tools; the fee is held and paid on completion.

## Quests

Quests come from village NPCs and pay XP, items and renown; delivered goods go to the village.

- **Starter chain** from Elder Maren: bring 5 wood, discover 3 hexes, bring cooked food or bread, do one shift of building work.
- **Quest board:** 5 new quests each season from Bram the woodcutter, Old Hask the miner, Tilda of the hearth, Yara the herbwife, Corin of the watch and the Elder. Types: deliver, slay, explore, chart.
- **Limit:** 3 quests at once.
- **Task card:** the current task, its progress and a hint about what you are missing (e.g. "you need an axe") show at the top of the Location tab and the Village overview.

## Combat, raids and death

Everyday monster fights resolve automatically; PvP and big events will use small tactical fights.

- **Monster fights** (built): 4 AP at a lair. A preview shows the verdict (Easy to Deadly), win and death chance, expected health cost, and both sides' health, hit chance and damage. You flee automatically below 25% health.
- **Raids** (built): begin after the first winter. Threat grows each season and from clearing lairs in the wilds, and halves after a raid. Defence = villagers + palisade + watchtower + garrison + players in the village at season end (soldiers count double). A loss costs food, stockpile and people.
- **Visible raids, world bosses** (planned): raids approaching on the map so players can prepare; bosses that need several players.
- **PvP** (planned): allowed everywhere until a law forbids it in the village or another town location; breaking that law is a crime. Tactical fights for PvP, with an auto option.
- **Death:** killed by an animal, your pack stays where you fell for you, a friend or a thief to pick up; killed by bandits, half of it is lost; killed by a player, they decide (planned). You wake in the village with 30% health.

## Crime and justice (planned)

Theft is possible but risky, and the village decides punishment together.

- **Stealing:** only rogues. One item per attempt, costing AP and a success roll, from another player's storage, house or camp stash.
- **Clues:** every theft leaves a clue, except for a **master thief**, who has a low chance of leaving none.
- **Witnesses:** players nearby can see a crime happen and report it.
- **Already recorded:** taking someone else's dropped pack is logged as a crime today, ready for this system.
- **Trials:** a victim accuses someone; the village votes at season end.
- **Punishments:** fine, the stocks (lose AP), banishment (become an outlaw: no village access, can still trade in the open, may found an outlaw camp), or execution (start a new character with a small legacy item).
- **Breaking laws** (such as PvP where it is forbidden) is a crime handled the same way.

## Government and laws (planned)

The village governs itself by vote at the town hall, with an elected Mayor whose vote counts double.

- **Mayor:** elected every year (4 seasons). Can be voted out early by a majority. Mayor's vote counts 2; everyone else's 1.
- **Laws:** anyone can propose one. It becomes law with a majority and stays law until a majority removes it.
- **Example laws:** forbid PvP in the village or other town locations, set the auction tax, entry fees for outsiders, hunting limits.
- **Treasury:** taxes fill a village treasury that pays for walls, guards and NPC wages.
- **Positions:** political ones (Mayor, Captain, Banker) are elected; craft ones go to the highest skill.

## Future world features (planned)

The world grows in calm, grounded ways; nothing world-ending.

- **Roads:** players build them on hexes to cut movement cost, as shared infrastructure.
- **Dungeons and shipwrecks:** one-time places with locked boxes, rare scrolls and bosses. Shipwrecks wash up on the coast after storms.
- **Boats:** made by a shipwright; they open the sea and islands.
- **Events:** a wandering merchant, migrating herds, storms. No plagues, meteors or similar.
- **Homes:** house rooms (storage, workshop) and a shop front that lists your goods at the auction house.
- **Camp upgrades:** guards and a toll for other players gathering on your hex.
- **Not now:** guilds (too few players), town specializations, limited resources.

## Technology and multiplayer

The game is a browser page built so the same rules can move to free online multiplayer without a rewrite.

- **Four parts:** content (all game data and numbers, easy to tune), engine (the rules), store (where the game state lives) and UI.
- **Actions:** every click becomes an action the engine checks and applies. Randomness comes from the world seed, so an action always has the same result and can be safely retried.
- **Now:** a local store in the browser, hot-seat players switched from the top bar, save copy and load in the menu.
- **Next:** a Firebase store (free tier): actions run inside database transactions, every player sees changes live, Google sign-in. The season end can be triggered by whichever player's browser notices first.
- **Art:** simple shapes for now; every terrain type has an image slot ready for real art.

## Build status

The local prototype already plays the full stage 1 loop; most social and political systems are designed but not yet built.

| Area | Status |
| --- | --- |
| Hex world, terrain, rivers, sea, winter ice, fog, search | Built |
| Seasons, AP, routines, season popup | Built |
| 10 classes, kits, hidden class, 17 skills | Built |
| Gathering, required tools, crude 50% chance, arrows | Built |
| Durability, repairs, top-ups, repair kits | Built |
| Crafting, professions, learned recipes, scrolls | Built |
| Rations, stacking hunger, village food and growth | Built |
| Buildings, projects, fields, garrison, hired villagers | Built |
| Market, face-to-face trade, auction house | Built |
| Locked boxes, smith repair board | Built |
| Monster fights with preview, raids, death and dropped packs | Built |
| Town map, secrets, camps claiming hexes | Built |
| Town hall eras | Built (costs are first guesses) |
| Coins, supply and demand market, bank | Coins and market built; bank planned |
| Licences, positions, mastery | Licences built; positions and mastery planned |
| Laws, Mayor, elections, treasury | Built |
| Stealing, witnesses, trials, punishments | Built (no execution yet) |
| PvP and tactical fights | Planned |
| Contracts, workshops, shop fronts | Planned |
| Roads, dungeons, shipwrecks, boats | Shipwrecks and caches built; roads, dungeons, boats planned |
| Firebase multiplayer | Planned |

## Open questions

- [x] **Town hall levels:** what each level costs (materials, work, population) and what it unlocks.
- [x] **Market stock:** decided. Shared stock that refills a little each season, plus a per-player cap per season (e.g. 10 of an item). Prices rise as stock drops and fall as players sell, then drift back. Nobody can buy out the market alone. A per-player limit per season is one fix.
- [ ] **Solo play:** its own setting with adjusted numbers, or the same game with NPCs filling the gaps. Parked for now.
- [x] **Licence prices:** confirm the roughly 4× curve (100, 400, 1,600 coins).
- [x] **Balance:** AP costs, XP rates, food, ration and repair prices, raid strength. Tune later through play; no simulations until asked.
- [x] **Coins:** how fast the bank mints coins from gold ore, and what the market buys.

## Handover for a new chat

**Game:** https://claude.ai/artifact/6ZM75bi2DaX7ug1z5P8Jn8 (artifact "Hexhaven prototype", slug 2d01e24c-0656-4ccd-ad1f-3c7bd7b721d5). It is a multi-file artifact: read and edit its files with the artifact tools (list\_files, read\_file), then republish.

**Files:**

- `index.html`: all CSS, including the phone layout under `@media (max-width:760px)`.
- `js/content.js`: all game data and numbers (items, recipes, classes, stations, hire settings, AI names).
- `js/engine.js`: all rules. `Engine.apply(state, action, now)` with action handlers `A.*`, `resolveSeason`, and `E.migrate`, which upgrades old saves.
- `js/ai.js`: the AI villagers. `HV.AI.run(state)` is called by the store after every action and tick.
- `js/store.js`: saves to localStorage, plus a cloud save to the artifact's `db`, private per user and split into chunks.
- `js/ui.js`: everything drawn on screen. It sends actions only, no rules.

**Working rules from the owner:**

- No balance simulations unless asked. Quick functional checks and screenshots are fine.
- Use sensible defaults rather than asking, except for big redesigns: pitch the ideas first.
- Keep the game long: barter only until the Town's bank.
- It must work well on phones.
- After each change, update this doc.

**State of play:** everything marked (built) above is live. Hot-seat on one device for now; built so a Firebase-style server can replace the store later.

**Open ideas, not built:**

- The Potion Brewer class.
- A real server.
