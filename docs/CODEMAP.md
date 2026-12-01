# Code map

Where each system lives. Names only, no line numbers (they drift). To jump to a name:
`node dev/where.js <name>` prints file and line. Prefixes: `C.` data in content.js,
`E.` helper and `A.` action in engine.js, plain names in ai.js / ui.js are local functions.

## Core
| System | Data (content.js) | Rules (engine.js) | AI (ai.js) | Screen (ui.js) |
| --- | --- | --- | --- | --- |
| Action entry | — | `E.apply`, `E.tick`, `A.*` | `run` | `dispatch`, events section (`data-*` clicks) |
| Season end | `C.SEASONS`, `C.AP_PER_SEASON`, `C.SEASON_HOURS` | `resolveSeason`, `E.seasonReady`, `A.done` | `takeTurn` | `seasonPopupHtml`, `checkSeasonPopup` |
| Old saves | — | `E.migrate` (add defaults for every new field here) | — | — |
| World / map | `C.TERRAIN`, `C.POIS`, `C.HERBS_BY_TERRAIN`, `C.ART` | `E.newWorld`, `E.terrainAt`, `E.ensureTile`, `E.moveCost`, `E.path`, `E.visionRadius`, `A.move`, `A.search` | `trip`, `exploreTarget`, `findTarget` | `renderMap`, `bindMap`, `renderCard`, `hereHtml`, `landPopHtml` |
| Named places | — | `E.regionMap`, `E.placeName`, `A.namePlace` | — | `placeLabel` (map) |
| Town map, secrets | — | `A.shareMap`, `A.toggleSecret`, `E.unshared` | — | Town board |

## Characters
| System | Data | Rules | AI | Screen |
| --- | --- | --- | --- | --- |
| Classes, skills, XP | `C.CLASSES`, `C.CLASS_KIT`, `C.SKILLS`, `C.CLASS_XP_BONUS` | `A.join`, `A.reveal`, `E.lvl`, `E.levelFromXp` | — | `cSkills`, `skillInfoHtml`, `charHtml` |
| Perks (lvl 20/40) | `C.PERKS`, `C.PERK_LEVELS` | `A.pickPerk`, `E.hasPerk`, `E.perksOpen`, `E.gatherAp` | `perks` | skill popup |
| Combat, gear | `C.MONSTERS` | `A.fight`, `E.simulateFight`, `E.combatStats`, `A.equip` | — | `fightPreview`, `cGear` |
| Health, hunger, chill, wounds | `C.HUNGER_*`, `C.CHILL_*`, `C.WOUND_AT` | `A.rest`, `A.eat`, `E.hungerAp` | `treat` | top-bar popups `topPopHtml` |
| Supper | — | `A.chooseMeal`, `E.mealOptions`, `E.isMeal` | — | supper modal |
| Renown, titles, votes | `C.RENOWN` | `E.renownTitle`, `E.voteWeight`, `E.nextTitle` | — | `topPopHtml` (renown) |
| First steps guide | `C.GUIDE` | `E.guideStep`, `A.guideClaim` | — | `guideHtml`, `goalHtml` |

## Gathering and making
| System | Data | Rules | AI | Screen |
| --- | --- | --- | --- | --- |
| Gathering, tools, wear | `C.POIS`, `C.ITEMS` | `A.gather`, `E.gatherYield`, `E.bestTool`, `E.wearTool`, `E.toolLeft` | `trip` | `hereHtml` |
| Seasonal plants | `C.GROWS` | `E.growsNow`, `E.growSeasonsText` | — | season popup calendar |
| Crafting, recipes | `C.RECIPES`, `C.RECIPE_LEARN`, `C.PROFESSIONS` | `A.craft`, `A.learn`, `E.knowsRecipe` | `craftAll` | `cCraft` |
| Home workstations | `C.STATIONS` | `A.buildStation`, `E.stationFor`, `E.fx`, `E.firewood` | `buildHome` | `vHome`, `homeStations` |
| Repairs | `C.MARKET_REPAIR_AP` | `A.askSmith`, `A.repairOwn`, `A.useKit`, `A.marketRepair`, `A.postRepair`, `A.doRepair` | `repairs` | `repairBody` |
| Animals | `C.ANIMALS` | `A.buildPen`, `A.slaughter`, animals at season end | `animals` | Home |
| Camps | — | `A.pitch`, `A.packup`, `A.stash`, `E.campOwner` | — | `hereHtml` |

## Village
| System | Data | Rules | AI | Screen |
| --- | --- | --- | --- | --- |
| Buildings, eras | `C.BUILDINGS`, `C.ERAS`, `C.BUILDING_ERA` | `A.startProject`, `A.contribute`, `A.work`, `E.era`, `E.workCap`, `E.matShare` | `helpVillage`, `workShifts` | `vBuild`, `projectBox`, `vOverview` |
| Fields, harvest | `C.HARVEST_RENOWN` | `A.fields`, `A.harvestChoice`, `E.fieldsCap` | `harvestChoice` | `vBuild` |
| Food, growth | `C.START_FOOD`, `C.WINTER_FIREWOOD_PER` | `resolveSeason`, `E.foodForecast`, `E.popCap` | — | Overview tiles, `villagePopHtml` |
| Raids, defence, watch | `C.WATCH`, `C.RAID_*`, `C.BOUNTY` | `A.watch`, `E.raidOdds`, `E.steadyDefence` | `takeTurn` | Town board, Defence popup |
| Protected land, patrol | `C.PROTECT` | `E.protectInfo`, `E.isProtected`, `A.protectTile`, `A.patrol` | `takeTurn` | `protCardHtml`, map line |
| Roads | `C.ROADS` (`C.ROAD` legacy) | `A.road`, `E.roadTier`, `E.roadNext`, `E.roadProblem`, `roadShift` | `takeTurn`, helper `road` order | map lines, `addRoad`, Helpers › Roads |
| Feast | `C.FEAST` | `A.feast`, `E.feastHost`, `E.feastProblem` | `takeTurn` | Overview |
| Village orders | `C.ORDERS` | `A.postOrder`, `A.fillOrder`, `E.orders` | `helpVillage` | `orderRow` |
| Today's need | `C.NEEDS` | `A.fillNeed`, `E.seasonNeed` | — | `needHtml` |
| Weather | `C.WEATHER`, `C.WEATHER_CHANCE` | `E.weather`, `E.weatherNext` | — | Season tile/popup |
| Sickness | `C.SICKNESS` | `A.tendSick`, `E.sick` | `tendSick` | Town board |
| Expeditions | `C.EXPEDITION` | `A.planExpedition`, `A.joinExpedition`, `E.expedition` | `takeTurn` | `expeditionHtml` |
| Identity (crest, trait) | `C.CRESTS`, `C.VILLAGE_TRAITS`, `C.TRAIT_XP` | `A.setCrest`, `E.villageTrait`, `E.activity` | — | identity popup |
| Quests | `C.GIVERS`, `C.QUEST_TEMPLATES`, `C.STARTER_QUESTS` | `A.accept`, `A.turnIn`, `A.abandon`, `E.questProgress` | — | `vQuests`, `questRow` |
| Helpers (hired hands) | `C.HIRE*` | `A.hireHand`, `A.orderHand`, `A.setHandPay`, `E.hireCandidates`, `E.orderProblem`, `E.hireWage` | `manageHelpers`, `helperOrder` | `vHelpers`, `orderChoices` |
| Visiting, gifts | `C.BORROW_FEE`, `C.GIFT_RENOWN` | `A.gift`, `A.borrowStation` | — | `homeVisit`, `visitHtml` |
| Storage | `C.SHACK_STORAGE`, `C.HOUSE_STORAGE` | `A.donate`, `E.storageCap` | `storeAway` | `vStorage`, `storeAllPlan` |

## Economy and politics
| System | Data | Rules | AI | Screen |
| --- | --- | --- | --- | --- |
| Market | `C.MARKET`, `C.VALUES`, `C.SEASON_MARKET`, `C.CARAVAN` | `A.marketBuy`, `A.marketSell`, `E.marketQuote`, `E.unitPrice`, `E.seasonStockMult` | `market` | `vTrade` |
| Face-to-face trade | — | `A.offerTrade`, `A.acceptTrade`, `A.declineTrade` | `judge`, `answerTrades`, `offerToPeople` | trade window `tw*`, `tradeHtml` |
| Trade board | — | `A.postOffer`, `A.takeOffer`, `A.cancelOffer` | `postOffers`, `useBoard` | `vBoard` |
| Auction house | `C.AUCTION_TAX` | `A.list`, `A.unlist`, `A.buy` | `listAtAuction`, `buyAtAuction` | `auctionHtml` |
| Trading outpost, errand, naming | `C.OUTPOST`, `C.ERRAND`, `C.TRADE_QUEST_LVL` | `A.outpostBuy`, `A.outpostSell`, `A.nameOutpost`, `E.outpostPrice`, `E.outpostName`, `E.errand` | `tradeRun` | `outpostHtml`, `errandHtml`, outpost naming in `openHexCard` |
| Trading skill XP | `C.TRADE_XP` | `tradeXp`, `tradeXpBoth`, `tradeWorth` (in `A.acceptTrade`, `A.buy`, `A.takeOffer`, `A.outpostBuy`/`Sell`) | — | — |
| Coins, licences | `C.LICENCE_*`, `C.START_COINS` | `A.buyLicence`, `E.coins`, `E.licenceCost` | — | Council |
| Council, Mayor, laws | `C.LAWS`, `C.COUNCIL_ERA` | `A.propose`, `A.vote`, `A.voteMayor`, `A.campaign`, `E.mayorScore`, `E.tally` | `vote` | `vCouncil` |
| Theft, trials | `C.THEFT_*`, `C.PUNISHMENTS` | `A.steal`, `A.accuse`, `A.defend`, `A.trialVote` | — | `trialsHtml` |
| Locked boxes | `C.LOCKED_BOX_LOOT` | `A.openBox`, `A.postBox` | — | Town board |
| Chat | — | `A.say`, `E.chatPost` | `respondChat` | `chatHtml` |
| Routines | — | `A.setRoutine`, `A.stopRoutine` | — | `routineLabel` |

## UI building blocks (ui.js)
`card`, `tileRow`, `shead`, `fold`, `help`, `chips`, `ilink`, `iemo`, `toast`, `renderModal`,
`renderTop`, `renderTabs`, `renderPane`. Village tabs: `villageHtml` → `vOverview`, `vQuests`, `vHome`,
`vBuild`, `vTrade`, `vBoard`, `vCouncil`, `vHelpers`, `vStorage`, `vTown`. Character: `cBag`, `cGear`, `cCraft`, `cSkills`.
Tab ids for screenshots: `here`, `village:<overview|quests|home|build|trade|board|council|helpers|storage|town>`,
`char:<bag|gear|craft|skills>`, `chat`, `log`.
