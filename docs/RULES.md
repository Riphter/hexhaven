# Hexhaven — current rules

The reference for how the game works **now**. One short section per system; exact numbers live in
`js/content.js` (named `C.*` below), so check there before quoting a number. Keep this file current:
when a rule changes, edit its section instead of adding a log entry. History: `design-history.md`.

## Vision
Turn-based village game for 1–10 players (plus AI villagers), in the spirit of Eco: specialists depend
on each other, the NPC market is a pricier fallback, so it also works solo. No forced ending; the world
gets harder as the village grows. Open and social: co-op, competition, trade, theft, votes. Barter only
until a Town builds its bank. Must work well on phones.

## Seasons and AP
- 50 AP a season (`C.AP_PER_SEASON`), spent any time. A season ends when everyone pressed Done (or is on
  a routine) or after 24 hours. At 0 AP you can still eat, store, trade and pick supper.
- Spring herbs +1 and fields open; summer fish +1; autumn game +1 and harvest; winter travel +1 AP,
  water freezes, the village eats 1.5×, sleeping out without a camp hurts.
- Plants grow in two seasons each (`C.GROWS`); out of season a patch is bare.
- Season end order (`resolveSeason`): routines, villager food, harvest, helpers, animals, village eats,
  growth, sickness, threat and raids, rations/supper, cold and healing, weather roll, AP refill.
- Routine: one repeating action that uses leftover AP (never fighting). Season popup reports what happened.
- Weather (`C.WEATHER`): 45% chance a season of an event for the next season, announced a season ahead.

## World
- Hex map in rings of danger: safe lands 0–3, borderlands 4–7, wilds 8–11, deep wilds 12–15, forsaken 16+.
  Same seed, same map. Move cost by terrain (`C.TERRAIN`), lowered by roads.
- Fog of war; places of interest inside hexes (`C.POIS`): first visible, search (3 AP) for the rest.
  Lairs refill; ruins looted once. Ambushes beyond the safe lands; winter beasts can ambush anywhere.
- Camps (hunter tents) claim a hex: +1 gather, +10% XP, stash, safe winter sleep.
- Town map shows only what players shared (Scouting XP + renown); hexes can be secret. Places can be named.
- The trading outpost (`C.OUTPOST`): a trading village 10 hexes out (see Economy). Shown as "Trading Outpost"
  until whoever first shares it on the town map names it, like a named place. Its hex is always cleared to
  plains with no other points of interest, so its icon and name never clash with forest/hill/etc symbols.

## Characters
- 10 classes (`C.CLASSES`): kit, two class skills starting at 5 with +25% XP, a perk, a profession.
  Class hidden until revealed (AI villagers' classes are public).
- 18 skills, levels 1–50 by use. Perks at 20 and 40 (`C.PERKS`): pick one of two, for good.
  Trading only grows from trading with other players or the outpost, never the NPC market; merchants
  start at level 10 (everyone else levels it up by trading). Level 10 reveals the trading outpost as a
  gray "?" on the map, even unexplored (`C.TRADE_QUEST_LVL`).
- Professions: anyone makes crude gear; better gear only by that trade. Licences (coins) add a trade.
- Renown (`C.RENOWN`): fades 2% a season. Titles Newcomer 0 / Known 5 / Respected 15 / Honoured 30 /
  Hero 60. Vote weight 1 + 1 per 15 (max 3), Mayor +1. Needed for: Mayor candidacy 5, proposals 3,
  starting a house 5, best helper candidate 15, helpers ask 1 food less at 15+.
  Earned from quests, gifts to the village, sharing the map, raids, lairs, patrols, roads, feasts, orders, needs.
- First steps guide (`C.GUIDE`): six starter steps after the Elder's quests, each with a reward.

## Health, food and sickness
- Supper at every season end: one food in the village, a travel ration outside (salted/dried food
  counts). Nothing to eat = hunger: health now, AP next season, stacking.
- Cook's dishes give well-fed AP next season; healer tonics and the honey roast give +5 AP once a season.
- Winter chill (chance by where you sleep; cloaks reduce it), wounds after bad fights (half healing).
  Healer remedies cure them.
- Sickness (`C.SICKNESS`): from year 2 outbreaks in the village grow each season, stop growth and kill
  after 2 seasons; tending with remedies at the Town board cures and pays.

## Gathering, tools, crafting
- Gather 2 AP; wood, ore, fish and game need a tool; crude tools succeed 65%. Tools wear out and break.
- Repairs: ask an AI smith, the repair board (human smiths), grind yourself (smiths), repair kit, or the market tinker.
- Craft AP by value: under 15 → 1 AP, 15–29 → 2, 30+ → 3. Places: anywhere, fire, or a building.
  Recipes known by class, skill level or scroll; unknown recipes are hidden.
- Home workstations (`C.STATIONS`): two per class, built in your house, mostly burning firewood.
- Animals (`C.ANIMALS`): coop and fold at your house; fed wheat, they give eggs and wool and breed.
- Preserved food (salt from salt pans; salted fish/meat, dried berries) keeps and counts as a ration.

## Village
- Eras (`C.ERAS`): Camp → Hamlet → Village → Town → City by upgrading the town hall. Each era unlocks
  buildings (`C.BUILDING_ERA`) and brings stronger raids.
- Projects: anyone starts one, gives materials and work; work can't run ahead of materials delivered.
  Crafted goods given are paid 50% of worth in bread while stores allow.
- Food: the village eats its people (1.5× in winter), gathers some itself, plus fields and the autumn
  harvest (each worker gives, keeps half or keeps all of their share). Granary stops winter spoilage.
  Winter burns firewood per 3 people. Growth up to the building-based cap.
- Raids after the first winter; threat grows and halves after a raid. Defence: villagers, walls,
  watchtower, garrison, people home (soldiers ×2), watch shifts (5 AP each, paid in bread). Spoils shared.
- Protected land (`C.PROTECT`): first ring + 1 hex per 10 steady defence + 4 per watchtower level +
  patrol hexes. Mayor picks hexes, else the busiest. No ambushes, lairs capped, helpers can gather there.
- Patrol (Town job), lair bounties (more just outside the protected line), harvest feast once a year.
- Roads (`C.ROADS`) anywhere outside villages, alone or together: dirt (work only, −1 AP), gravel
  (Village era, crushed stone, −2 AP, half ambushes), paved (Town era, paving stone, 1 AP, no ambushes).
- Village orders (`C.ORDERS`), today's need (`C.NEEDS`), expeditions (`C.EXPEDITION`), identity
  (crest, motto, yearly trait +15% XP in the village's main skill).
- Helpers (`C.HIRE`): 1 (3 with a house) permanent hired hands, 20 work a season, paid in meals; orders:
  gather, craft, build, fields, roads, rest. Underpaid helpers slow down, then quit.
- Home: house (renown 5) gives 400 storage, full healing, 3 helpers, less chill, workstations, pens.
  Visiting: borrow a workstation for 2 bread, leave gifts.

## Economy
- NPC market (`C.MARKET`): shared stock with supply and demand, per-player season caps, seasonal prices
  (`C.SEASON_MARKET`). Paid in goods until coins exist. Merchants pay 20% less.
- Face-to-face trade (same hex), trade board (offers and requests from storage), auction house (10% tax,
  merchants half).
- The trading outpost: anyone at trading level 10 gets an errand to find it and share it (`C.ERRAND`);
  its market sells rarer goods, wants certain goods at 1.2–1.4× worth; merchants buy at a quarter off;
  heavy loads raise ambush chance. Without anyone at level 10, it can still be stumbled on while exploring.
- Coins arrive with the Town's bank. Licences cost coins, ×4 each.

## Politics and crime
- Council (from `C.COUNCIL_ERA`): Mayor elected yearly (campaigns; AI vote by `E.mayorScore`), laws by
  weighted vote, treasury from taxes.
- Rogues open locked boxes and can steal (clues, witnesses). Victims accuse; the village votes at
  season end; punishments in `C.PUNISHMENTS`.

## AI villagers
0–9 at world creation (more can be invited), taking free trades in `C.AI_CLASS_ORDER`. Same actions and
rules as players. Each season: trade with each other, buy needs, craft, gather or scout, help the village,
build homes and stations, repair, hire helpers, vote, eat, Done. They answer players' trade offers by
fair value (live meter in the trade window), make offers, answer chat trade talk, use the board and
auction house. Traits (honest, civic, greedy, lazy, steady) shift behaviour.

## Technology
Plain HTML/JS: `content` (data), `engine` (rules), `ai`, `store` (saves), `ui`. Every click is an
action checked and applied by the engine with seeded randomness, so a server store (Firebase) can
replace the local one later without changing rules or UI. Hot-seat on one device for now.
