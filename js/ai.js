// =====================================================================
// AI VILLAGERS — players run by the game. They use exactly the same
// actions and rules as people (Engine.apply), so they cannot cheat.
//
// Each AI acts once at the start of every season (gather, craft, trade,
// help the village, vote, then press Done), and between turns it answers
// trade offers sent to it. Decisions are simple and a bit imperfect on
// purpose: they value goods at their plain worth, keep sensible reserves,
// and never chase price swings, so they run the economy without gaming it.
//
// Runs wherever the store runs (this device now, the server later).
// =====================================================================
(function (G) {
  const { C, Engine: E } = G.HV;
  const VILLAGE = '0,0';

  // What each trade gathers and makes, in order of preference.
  const PLAN = {
    woodsman:  { gather: ['old_wood', 'grove'], make: ['plank', 'firewood', 'charcoal', 'crude_axe'], tools: ['crude_axe'] },
    smith:     { gather: ['iron', 'copper', 'coal', 'rocks'], make: ['crushed_stone', 'paving_stone', 'grinding_stone', 'iron_bar_scrap', 'iron_bar', 'iron_bar_charcoal', 'copper_bar', 'nails', 'copper_pick', 'copper_axe', 'cooking_kit', 'repair_kit', 'lockpicks', 'copper_sword', 'crude_pick'], tools: ['crude_pick'] },
    hunter:    { gather: ['deer', 'rabbits'], make: ['fletched_arrow', 'crude_arrow', 'leather_pelt', 'leather', 'leather_skins', 'hunting_bow_silk', 'hunting_bow', 'tent', 'salted_meat'], tools: ['crude_bow'] },
    healer:    { gather: ['herbs', 'mushrooms', 'berries'], make: ['fever_draught', 'fever_draught_winter', 'bandage', 'warming_balm_troll', 'salve_troll', 'warming_balm', 'salve', 'mallow_syrup', 'tincture_willow', 'tincture_chamomile', 'nettle_tonic', 'poultice'], tools: [] },
    fisherman: { gather: ['fishing', 'salt_pan'], make: ['fish_oil', 'salted_fish', 'cook_fish', 'fine_rod_silk', 'fine_rod'], tools: ['fishing_rod'] },
    cook:      { gather: ['berries', 'wild_wheat', 'mushrooms', 'herbs'], make: ['meat_pie', 'honey_roast', 'honey_cake', 'fish_pie', 'stew', 'fried_fish', 'mushroom_soup', 'omelette', 'nettle_soup', 'travel_ration', 'dried_berries', 'cook_boar', 'cooked_meat', 'cook_fish', 'bread'], tools: [] },
    farmer:    { gather: ['wild_wheat', 'flax', 'berries', 'salt_pan'], make: ['bread', 'linen', 'linen_nettle', 'wool_cloak', 'fur_cloak_bear', 'fur_cloak', 'travel_cloak', 'linen_sack'], tools: [], fields: true },
    soldier:   { gather: ['grove', 'rocks'], make: ['club', 'crude_axe', 'crude_pick'], tools: ['crude_axe'], fight: true },
    merchant:  { gather: ['grove', 'rocks', 'berries', 'herbs'], make: ['fur_cloak_bear', 'fur_cloak', 'travel_cloak', 'linen_sack', 'crude_axe', 'crude_pick'], tools: ['crude_axe', 'crude_pick'] },
    rogue:     { gather: ['rocks', 'berries', 'herbs'], make: ['crude_pick'], tools: ['crude_pick'], boxes: true }
  };
  // How much of a made or gathered good an AI keeps for itself before it counts as surplus.
  const KEEP = { linen_sack: 1, travel_cloak: 1, fur_cloak: 1, bread: 3, cooked_meat: 2, travel_ration: 2, crude_arrow: 25, firewood: 6, wood: 6, stone: 4, copper_bar: 2, leather: 2, poultice: 2 };
  const FOODS = ['bread', 'cooked_meat', 'stew', 'berries', 'travel_ration', 'fried_fish', 'fish_pie'];
  const DISHES = Object.keys(C.ITEMS).filter((k) => C.ITEMS[k].wellFed); // a cook's dishes: supper that leaves you well fed
  const MAKE_CAP = 16; // stop making a product once it has this many (bag + storage)
  const GATHER_CAP = 40; // stop gathering a raw good once it has this many
  const MAKE_CAP_OF = { crushed_stone: 10, paving_stone: 8, omelette: 6, wool_cloak: 2, salted_meat: 6, salted_fish: 6, dried_berries: 6, nettle_soup: 8, fur_cloak: 2, plank: 20, charcoal: 12, nails: 60, linen: 12, linen_sack: 3, travel_cloak: 3, bandage: 8, fletched_arrow: 40, meat_pie: 12, honey_cake: 6, fish_oil: 8, fever_draught: 6, warming_balm: 4, fried_fish: 10, fish_pie: 6, firewood: 12, crude_arrow: 40, tent: 2, hunting_bow: 2, repair_kit: 3, cooking_kit: 2, lockpicks: 4, grinding_stone: 10 };
  const WOOD_FOR_SALE = 12; // a woodsman keeps this much wood on top of its own needs, for sale on the board and auction house
  const BUILD_ORDER = ['lumber_camp', 'palisade', 'workshop', 'forge', 'granary', 'hunters_lodge', 'watchtower', 'infirmary', 'garrison', 'auction_house', 'bank'];

  const have = (p, it) => (p.inv[it] || 0) + (p.storage[it] || 0);
  const foodCount = (p) => FOODS.reduce((s, f) => s + have(p, f), 0);
  // what an AI will give away to the village (a woodsman holds back its wood for sale)
  const giftable = (state, p, it) => Math.max(0, (surplus(state, p)[it] || 0) - (p.cls === 'woodsman' && it === 'wood' ? WOOD_FOR_SALE : 0));
  const val = (it) => C.VALUES[it] || 0;
  const bagVal = (b) => Object.entries(b).reduce((s, [k, n]) => s + val(k) * n, 0);
  const isTool = (it) => { const I = C.ITEMS[it]; return !!(I && (I.tool || I.slot || I.broken || I.scroll || it === 'locked_box' || it === 'cooking_kit' || it === 'lockpicks' || it === 'repair_kit' || it === 'tent' || it === 'coin')); };

  function ctxFor(state, pid, now) {
    const p = state.players[pid];
    const act = (a) => {
      try { E.apply(state, { ...a, pid }, now); return true; } catch (e) { return false; }
    };
    return { p, act };
  }

  // ---------- needs and surplus ----------
  function inputsWanted(p) {
    const plan = PLAN[p.cls]; const want = p.cls === 'woodsman' ? { wood: 4 } : {};
    for (const rid of plan.make) {
      const R = C.RECIPES.find((x) => x.id === rid); if (!R || !E.knowsRecipe(p, R) || !E.hasProfession(p, R) || E.lvl(p, R.skill) < R.lvl) continue;
      for (const [k, n] of Object.entries(R.in)) want[k] = Math.max(want[k] || 0, n * 3);
    }
    return want;
  }
  function needs(state, p) {
    const n = {};
    const food = FOODS.reduce((s, f) => s + have(p, f), 0);
    if (food < 3) n.bread = 3; // one meal a season, plus a little spare
    for (const t of PLAN[p.cls].tools) {
      const sk = C.ITEMS[t].tool; if (!sk || E.hasTool(p, sk)) continue;
      n[t] = 1;
      const R = C.RECIPES.find((x) => x.id === t); if (R) for (const [k, q] of Object.entries(R.in)) if (have(p, k) < q) n[k] = q - have(p, k);
    }
    if (p.cls === 'hunter' && have(p, 'crude_arrow') + have(p, 'fletched_arrow') < 10 && have(p, 'wood') < 2) { n.wood = 4; n.crude_arrow = 15; }
    if (Object.keys(p.stations || {}).length && E.firewood(p) < 4) n.firewood = 8;
    // a house needs stone too (those without a pick buy it), and a farmer's coop needs a few planks
    if (!p.house && !state.village.projects.some((x) => x.b === 'house' && x.owner === p.id) && have(p, 'wood') >= 12 && have(p, 'stone') < 10 && p.renown >= C.RENOWN.house) n.stone = 10;
    if (p.house && (p.cls === 'farmer' || p.cls === 'cook') && !((p.pens || {}).chicken >= 0) && have(p, 'plank') < 2) n.plank = 2;
    if ((p.chill > 0 || p.chillSeason === state.season) && !have(p, 'fever_draught') && p.cls !== 'healer') n.fever_draught = 1;
    // a cook's dish for supper (extra AP), once the basics are covered
    // meals to pay its helpers for two seasons
    const wages = (p.hires || []).reduce((t, h) => t + E.hireWage(h), 0);
    if (wages) { const short = wages * 2 - (E.mealValue(p.inv) + E.mealValue(p.storage)); if (short > 0) n.bread = Math.max(n.bread || 0, Math.ceil(short / C.ITEMS.bread.villageFood)); }
    // what its own house or workstation still lacks
    for (const pr of state.village.projects) if (pr.owner === p.id) for (const [it, q] of Object.entries(pr.need)) { const short = q - (pr.have[it] || 0) - have(p, it); if (short > 0) n[it] = Math.max(n[it] || 0, short); }
    const comfy = FOODS.reduce((s, f) => s + have(p, f), 0) >= 3;
    // a public building short of stone or ore: get a pickaxe to help (not the lazy or greedy)
    const short = (skill) => state.village.projects.some((pr) => !pr.owner && Object.entries(pr.need).some(([it, q]) => q > (pr.have[it] || 0) && Object.values(C.POIS).some((D) => D.item === it && D.skill === skill)));
    const helpful = p.ai && !['lazy', 'greedy'].includes(p.ai.trait);
    if (helpful && comfy && short('mining') && !E.hasTool(p, 'mining')) n.crude_pick = 1;
    if (helpful && comfy && short('woodcutting') && !E.hasTool(p, 'woodcutting')) n.crude_axe = 1;
    if (p.cls !== 'cook' && comfy && !DISHES.some((d) => have(p, d))) {
      // the best dish an AI cook has spare, else fried fish
      const cooks = state.order.map((id) => state.players[id]).filter((o) => o.ai && o.cls === 'cook' && o.id !== p.id);
      const best = DISHES.filter((d) => cooks.some((c) => have(c, d) > (KEEP[d] || 1))).sort((a, b) => C.ITEMS[b].wellFed - C.ITEMS[a].wellFed)[0];
      n[best || 'fried_fish'] = 1;
    }
    if (comfy && !have(p, 'linen_sack') && !['farmer', 'merchant'].includes(p.cls)) n.linen_sack = 1;
    if (comfy && !E.warmth(p) && !have(p, 'travel_cloak') && !have(p, 'fur_cloak') && !['farmer', 'merchant'].includes(p.cls) && ['autumn', 'winter'].includes(E.seasonDef(state).id)) n.travel_cloak = 1;
    const ins = inputsWanted(p);
    for (const [k, q] of Object.entries(ins)) {
      // inputs this trade cannot gather itself
      const selfGathers = PLAN[p.cls].gather.some((t) => C.POIS[t] && (C.POIS[t].item === k || (C.POIS[t].herb && C.ITEMS[k] && C.ITEMS[k].herb)));
      if (!selfGathers && have(p, k) < q) n[k] = Math.max(n[k] || 0, q - have(p, k));
    }
    return n;
  }
  function surplus(state, p) {
    const want = inputsWanted(p), out = {};
    for (const k of new Set([...Object.keys(p.inv), ...Object.keys(p.storage)])) {
      if (!val(k) || isTool(k) || C.ITEMS[k].arrow && p.cls === 'hunter') continue;
      const keep = Math.max(KEEP[k] || 0, want[k] || 0);
      const extra = have(p, k) - keep;
      if (extra > 0) out[k] = extra;
    }
    return out;
  }
  // What it can pay with when the need is urgent (food, a working tool): spare goods first,
  // then anything it holds that the market takes, but never its last meals.
  function urgentPool(state, p, skip) {
    const sur = surplus(state, p), all = [...new Set([...Object.keys(p.inv), ...Object.keys(p.storage)])];
    const ok = (k) => k !== skip && val(k) > 0 && E.payGoods({ inv: { [k]: 1 } }).includes(k);
    const spare = Object.entries(sur).filter(([k, n]) => n > 0 && ok(k)).sort((a, b) => b[1] * val(b[0]) - a[1] * val(a[0]));
    const broad = all.filter((k) => ok(k) && !(sur[k] > 0)).map((k) => [k, have(p, k) - (FOODS.includes(k) ? Math.min(3, have(p, k)) : 0)]).filter(([, n]) => n > 0).sort((a, b) => b[1] * val(b[0]) - a[1] * val(a[0]));
    return spare.concat(broad);
  }
  // Bring n of an item from storage into the bag (in the village).
  function toBag(ctx, it, n) { const p = ctx.p; const short = n - (p.inv[it] || 0); if (short > 0 && (p.storage[it] || 0) > 0) ctx.act({ type: 'stash', dir: 'out', item: it, n: Math.min(short, p.storage[it]) }); return (p.inv[it] || 0) >= n; }

  // ---------- village actions ----------
  function storeAway(state, ctx) {
    const p = ctx.p, want = inputsWanted(p);
    // spare tools stay home: one of each kind in the bag (the best), no spare gear, tents or boxes
    const bestOf = {};
    for (const k of Object.keys(p.inv)) { const sk = C.ITEMS[k].tool; if (sk && (!bestOf[sk] || val(k) > val(bestOf[sk]))) bestOf[sk] = k; }
    for (const k of Object.keys(p.inv)) {
      const I = C.ITEMS[k]; if (!isTool(k) || k === 'coin' || I.scroll || I.broken) continue;
      const keep = I.tool ? (bestOf[I.tool] === k ? 1 : 0) : ['cooking_kit', 'lockpicks', 'repair_kit'].includes(k) ? 1 : 0;
      const n = (p.inv[k] || 0) - keep;
      if (n > 0) ctx.act({ type: 'stash', dir: 'in', item: k, n });
    }
    for (const k of Object.keys(p.inv)) {
      if (isTool(k) || (C.ITEMS[k].arrow)) continue;
      const keep = FOODS.includes(k) ? 3 : (want[k] ? Math.min(want[k], (C.ITEMS[k].w || 0) >= 1 ? 3 : 6) : 0);
      let n = (p.inv[k] || 0) - keep;
      if (n <= 0) continue;
      const w = C.ITEMS[k].w || 0, room = E.storageCap(p) - E.weight(p.storage);
      if (w > 0) n = Math.min(n, Math.floor(room / w)); // what fits
      if (n > 0) ctx.act({ type: 'stash', dir: 'in', item: k, n });
    }
    // storage nearly full: give the bulkiest spare goods (by-products piling up) to the village stockpile
    const cap = E.storageCap(p);
    if (E.weight(p.storage) > cap * 0.9) {
      const sur = surplus(state, p);
      const piles = Object.entries(sur).filter(([k, q]) => q > 0 && (p.storage[k] || 0) > 0 && !FOODS.includes(k) && !isTool(k) && !C.ITEMS[k].arrow).sort((x, y) => y[1] * (C.ITEMS[y[0]].w || 0) - x[1] * (C.ITEMS[x[0]].w || 0));
      for (const [k, q] of piles) {
        if (E.weight(p.storage) <= cap * 0.75) break;
        const n = Math.min(q, p.storage[k]);
        if (toBag(ctx, k, (p.inv[k] || 0) + n)) ctx.act({ type: 'donate', item: k, n });
      }
    }
  }
  function craftAll(state, ctx, apFloor) {
    const p = ctx.p;
    const food = FOODS.reduce((n, f) => n + have(p, f), 0);
    const meals = food < 4 ? ['cooked_meat', 'cook_fish', 'cook_boar', 'bread'] : []; // cook their own supper when short
    for (const rid of [...new Set(PLAN[p.cls].make.concat(meals, ['crude_axe', 'crude_pick', 'crude_bow', 'fishing_rod']))]) {
      const R = C.RECIPES.find((x) => x.id === rid); if (!R) continue;
      if (!E.hasProfession(p, R) || !E.knowsRecipe(p, R) || E.lvl(p, R.skill) < R.lvl || !E.whereOk(state, p, R.where)) continue;
      const out = Object.keys(R.out)[0];
      if ((out === 'crushed_stone' && E.era(state) < 2) || (out === 'paving_stone' && E.era(state) < 3)) continue; // road stone only once roads need it
      const isToolRecipe = ['crude_axe', 'crude_pick', 'crude_bow', 'fishing_rod'].includes(rid);
      const I = C.ITEMS[out];
      if (isToolRecipe) { if (!PLAN[p.cls].tools.includes(rid) || E.hasTool(p, C.ITEMS[rid].tool)) continue; }
      else if ((I.tool || I.slot) && have(p, out) + Object.values(p.gear).filter((g) => g === out).length >= (p.cls === 'smith' ? 3 : 1)) continue; // gear: one for itself (smiths keep a few to trade)
      else if (have(p, out) >= (MAKE_CAP_OF[out] || MAKE_CAP)) continue;
      // wood is wanted for building too, and a woodsman keeps a stock of it for sale
      // don't use up what a public building is still waiting for (unless there is plenty)
      const pubShort = (it) => state.village.projects.filter((x) => !x.owner).reduce((t, x) => t + Math.max(0, (x.need[it] || 0) - (x.have[it] || 0)), 0);
      if (Object.keys(R.in).some((k) => k !== 'wood' && k !== 'stone' && pubShort(k) > 0 && have(p, k) <= pubShort(k) + R.in[k])) continue;
      const usesWood = ['firewood', 'plank', 'charcoal'].includes(rid);
      const woodFloor = usesWood ? 14 + (p.cls === 'woodsman' ? WOOD_FOR_SALE : 0) : 0;
      if (usesWood && have(p, 'wood') < woodFloor + R.in.wood) continue;
      for (const [k, n] of Object.entries(R.in)) toBag(ctx, k, n * 6);
      let times = Math.min(isToolRecipe ? 1 : 6, Math.floor((p.ap - apFloor) / (R.ap || 1)), ...Object.entries(R.in).map(([k, n]) => Math.floor((p.inv[k] || 0) / n)));
      if (woodFloor) times = Math.min(times, Math.floor((have(p, 'wood') - woodFloor) / R.in.wood));
      if (R.tool && !p.inv[R.tool]) times = 0;
      if (times > 0) ctx.act({ type: 'craft', recipe: rid, times });
    }
  }
  // Trade with other AI villagers in the village: needs for surplus, at plain value.
  function exchange(state, ctx, rng) {
    const p = ctx.p, need = needs(state, p);
    for (const [it, q] of Object.entries(need)) {
      if (!val(it)) continue;
      // a woodsman keeps half its wood-for-sale stock back for people
      const spareFor = (o) => Math.max(0, (surplus(state, o)[it] || 0) - (o.cls === 'woodsman' && it === 'wood' ? WOOD_FOR_SALE / 2 : 0));
      const sellers = state.order.map((id) => state.players[id]).filter((o) => o.ai && o.id !== p.id && o.pos === p.pos && spareFor(o) > 0);
      if (!sellers.length) continue;
      const s = rng.pick(sellers), qty = Math.min(q, spareFor(s));
      const price = val(it) * qty;
      const urgent = FOODS.includes(it) && foodCount(p) < 2;
      const mine = (urgent ? urgentPool(state, p, it) : Object.entries(surplus(state, p)).filter(([k]) => k !== it && val(k) > 0).sort((a, b) => b[1] * val(b[0]) - a[1] * val(a[0])))
        .filter(([g, gHave]) => Math.ceil(price / val(g)) <= gHave);
      if (!mine.length) continue;
      const [g] = mine[0], gq = Math.ceil(price / val(g));
      if (!toBag(ctx, g, gq)) continue;
      const sctx = ctxFor(state, s.id, ctx.now);
      if (!toBag(sctx, it, qty)) continue;
      if (!ctx.act({ type: 'offerTrade', to: s.id, give: { [g]: gq }, want: { [it]: qty } })) continue;
      const t = state.trades[state.trades.length - 1];
      if (!sctx.act({ type: 'acceptTrade', id: t.id })) ctx.act({ type: 'declineTrade', id: t.id });
    }
  }
  // Fill remaining needs at the market (pricier, but always there).
  function market(state, ctx) {
    const p = ctx.p, coins = E.coinsOn(state);
    for (const [it, q] of Object.entries(needs(state, p))) {
      if (!E.marketSells(state, it, p) || have(p, it) >= q) continue;
      const n = Math.max(1, q - have(p, it));
      if (coins && ctx.act({ type: 'marketBuy', item: it, n, payWith: 'coin' })) continue;
      // pay with spare goods; for tools, food and arrow wood (what keeps it working and fed) dig into anything but its last meals
      const broad = Object.fromEntries([...new Set([...Object.keys(p.inv), ...Object.keys(p.storage)])].filter((k) => !FOODS.includes(k) || have(p, k) > 3).map((k) => [k, have(p, k) - (FOODS.includes(k) ? 3 : 0)]));
      const urgent = C.ITEMS[it].tool || FOODS.includes(it) || it === 'wood' || C.ITEMS[it].arrow;
      const spare = Object.entries(surplus(state, p)).filter(([k, q]) => q > 0 && k !== it && E.payGoods({ ...p, inv: { [k]: 1 } }).includes(k));
      // spare goods first; if none of them covers it and it is urgent, anything but its last meals
      const pools = urgent ? [Object.fromEntries(spare), broad] : [Object.fromEntries(spare)];
      let got = false;
      for (const pool of pools) {
        const goods = Object.entries(pool).filter(([k, q]) => q > 0 && k !== it && E.payGoods({ ...p, inv: { [k]: 1 } }).includes(k)).sort((a, b) => b[1] * val(b[0]) - a[1] * val(a[0]));
        for (const [g, gHave] of goods) {
          const price = E.marketQuote(state, it, n, 'buy', p), gq = E.barterQty(state, g, price);
          if (!isFinite(gq) || gq > gHave) continue;
          toBag(ctx, g, gq);
          if (ctx.act({ type: 'marketBuy', item: it, n, payWith: g })) { got = true; break; }
        }
        if (got) break;
      }
    }
    // still nothing to eat: buy the cheapest meal the market has, one at a time, with anything but tools
    for (let tries = 0; foodCount(p) < 2 && tries < 3; tries++) {
      let bought = false;
      const meals = FOODS.filter((f) => E.marketSells(state, f, p) && C.ITEMS[f].food).sort((a, b) => E.unitPrice(state, a, 'buy') / C.ITEMS[a].food - E.unitPrice(state, b, 'buy') / C.ITEMS[b].food);
      for (const f of meals) {
        if (coins && ctx.act({ type: 'marketBuy', item: f, n: 1, payWith: 'coin' })) { bought = true; break; }
        const price = E.marketQuote(state, f, 1, 'buy', p);
        for (const [g, gHave] of urgentPool(state, p, f)) {
          const gq = E.barterQty(state, g, price); if (!isFinite(gq) || gq > gHave) continue;
          toBag(ctx, g, gq);
          if (ctx.act({ type: 'marketBuy', item: f, n: 1, payWith: g })) { bought = true; break; }
        }
        if (bought) break;
      }
      if (!bought) break;
    }
    // a merchant stocks up on caravan rares to sell on to cooks and healers
    if (E.isMerchant(p)) for (const it of Object.keys(C.CARAVAN)) {
      if (have(p, it) >= 4) continue;
      if (coins && ctx.act({ type: 'marketBuy', item: it, n: 2, payWith: 'coin' })) continue;
      const price = E.marketQuote(state, it, 2, 'buy', p);
      for (const [g, gHave] of Object.entries(surplus(state, p)).filter(([k, q]) => q > 0 && !C.CARAVAN[k] && E.payGoods({ inv: { [k]: 1 } }).includes(k)).sort((a, b) => b[1] * val(b[0]) - a[1] * val(a[0]))) {
        const gq = E.barterQty(state, g, price); if (!isFinite(gq) || gq > gHave) continue;
        toBag(ctx, g, gq); if (ctx.act({ type: 'marketBuy', item: it, n: 2, payWith: g })) break;
      }
    }
    // with coins around, sell a share of real surplus (not everything: they keep stock for trades)
    if (coins) for (const [it, n] of Object.entries(surplus(state, p))) {
      const sell = Math.floor(n / 2); if (sell < 2) continue;
      toBag(ctx, it, sell); ctx.act({ type: 'marketSell', item: it, n: Math.min(sell, p.inv[it] || 0) });
    }
  }
  function helpVillage(state, ctx, rng) {
    const p = ctx.p, v = state.village, trait = p.ai.trait, giving = trait === 'civic' ? 1 : trait === 'greedy' ? 0.3 : 0.6;
    const sur = surplus(state, p);
    // village orders: give spare goods (the civic dig a little deeper), from storage first
    for (const o of E.orders(state)) {
      const spare = Math.floor((sur[o.item] || 0) * giving) + (trait === 'civic' ? Math.max(0, have(p, o.item) - (sur[o.item] || 0) - 4) : 0);
      let n = Math.min(o.need - o.have, spare); if (n <= 0) continue;
      const fromSt = Math.min(n, p.storage[o.item] || 0);
      if (fromSt > 0) { ctx.act({ type: 'fillOrder', id: o.id, n: fromSt, from: 'storage' }); n -= fromSt; }
      if (n > 0 && (p.inv[o.item] || 0) > 0) ctx.act({ type: 'fillOrder', id: o.id, n: Math.min(n, p.inv[o.item]) });
    }
    // food when the village is going hungry
    if (v.food < v.pop * 2.5 && rng() < giving + 0.2) {
      for (const it of Object.keys(sur).filter((k) => C.ITEMS[k].villageFood)) { const n = Math.ceil(sur[it] * 0.6); if (n > 0 && toBag(ctx, it, n)) ctx.act({ type: 'donate', item: it, n }); }
    }
    // firewood before winter
    if (E.seasonDef(state).id === 'autumn' && (sur.firewood || 0) > 0 && (v.stock.firewood || 0) < Math.ceil(v.pop / C.WINTER_FIREWOOD_PER)) {
      const n = Math.min(sur.firewood, Math.ceil(v.pop / C.WINTER_FIREWOOD_PER) - (v.stock.firewood || 0)); if (toBag(ctx, 'firewood', n)) ctx.act({ type: 'donate', item: 'firewood', n });
    }
    // materials for buildings under way
    for (const pr of v.projects) {
      if (pr.owner && pr.owner !== p.id) continue;
      for (const [it, n] of Object.entries(pr.need)) {
        const still = n - (pr.have[it] || 0); if (still <= 0) continue;
        // for a public building it digs a little deeper than its plain surplus: it keeps at most 4 of its working stock
        const deep = Math.max(giftable(state, p, it), have(p, it) - Math.min(4, Math.max(KEEP[it] || 0, inputsWanted(p)[it] || 0)));
        const mine = pr.owner === p.id ? have(p, it) : Math.floor((FOODS.includes(it) ? giftable(state, p, it) : deep) * giving);
        const give = Math.min(still, mine); if (give <= 0) continue;
        if (toBag(ctx, it, give)) ctx.act({ type: 'contribute', project: pr.id, item: it, n: give });
      }
    }
    // the community-minded buy a few missing materials at the market for a public building, out of real surplus
    if ((trait === 'civic' || trait === 'honest') && bagVal(surplus(state, p)) > 30) for (const pr of v.projects.filter((x) => !x.owner)) {
      for (const [it, n] of Object.entries(pr.need)) {
        const still = n - (pr.have[it] || 0); if (still <= 0 || !E.marketSells(state, it, p)) continue;
        const q = Math.min(5, still), price = E.marketQuote(state, it, q, 'buy', p);
        const pay = Object.entries(surplus(state, p)).filter(([k, m]) => m > 0 && k !== it && !FOODS.includes(k) && E.payGoods({ inv: { [k]: 1 } }).includes(k)).sort((a, b) => b[1] * val(b[0]) - a[1] * val(a[0]))[0];
        if (!pay) continue;
        const gq = E.barterQty(state, pay[0], price); if (!isFinite(gq) || gq > pay[1]) continue;
        toBag(ctx, pay[0], gq);
        if (ctx.act({ type: 'marketBuy', item: it, n: q, payWith: pay[0] })) ctx.act({ type: 'contribute', project: pr.id, item: it, n: q });
        break;
      }
    }
    // start a village building when nothing public is under way (the community-minded ones do)
    if (trait !== 'greedy' && trait !== 'lazy' && !v.projects.some((x) => !x.owner) && rng() < 0.5) {
      // this era's key buildings first (the forge, workshop, granary...), then the next town hall upgrade
      const era = E.era(state), next = C.ERAS[era + 1];
      let started = false;
      for (const b of BUILD_ORDER) { if ((C.BUILDING_ERA[b] || 0) <= era && !E.built(state, b) && ctx.act({ type: 'startProject', b })) { started = true; break; } }
      if (!started && next && v.pop >= next.pop) ctx.act({ type: 'startProject', b: 'town_hall' });
    }
    // share what it has charted so far
    if (E.unshared(state, p).length) ctx.act({ type: 'shareMap', keys: E.unshared(state, p) });
  }
  // Broken tools: a smith grinds its own; others post the job with a small fee for a smith.
  function repairs(state, ctx) {
    const p = ctx.p;
    const broken = Object.keys(p.inv).filter((k) => C.ITEMS[k].broken);
    if (p.cls === 'smith') {
      for (const k of broken) { toBag(ctx, 'grinding_stone', 1); ctx.act({ type: 'repairOwn', item: k }); }
      for (const j of state.repairJobs.slice()) { if (p.ap < 6) break; toBag(ctx, 'grinding_stone', 1); ctx.act({ type: 'doRepair', id: j.id }); }
      return;
    }
    if (p.pos !== VILLAGE) return;
    const payPool = (skip) => urgentPool(state, p, skip);
    const smiths = state.order.map((id) => state.players[id]).filter((o) => o.ai && o.cls === 'smith' && o.id !== p.id && o.pos === VILLAGE);
    for (const k of broken) {
      if (!p.inv[k]) continue;
      // an AI smith fixes it on the spot, for half the tinker's price
      let fixed = false;
      for (const sm of smiths) {
        if (E.smithBusy(state, sm)) continue;
        if (E.coinsOn(state) && ctx.act({ type: 'askSmith', smith: sm.id, item: k, payWith: 'coin' })) { fixed = true; break; }
        const fee = E.smithFee(p, k);
        for (const [g, gHave] of payPool(k)) {
          const q = E.barterQty(state, g, fee); if (!isFinite(q) || q > gHave) continue;
          toBag(ctx, g, q);
          if (ctx.act({ type: 'askSmith', smith: sm.id, item: k, payWith: g })) { fixed = true; break; }
        }
        if (fixed) break;
      }
      if (fixed) continue;
      // otherwise leave it on the board for a smith, with a small fee
      if (!state.order.some((id) => state.players[id].cls === 'smith' && id !== p.id)) continue;
      if (state.repairJobs.some((j) => j.owner === p.id && j.item === C.ITEMS[k].broken)) continue;
      const fee = payPool(k)[0]; if (!fee) continue;
      const n = Math.max(1, Math.ceil(3 / val(fee[0])));
      if (fee[1] >= n) ctx.act({ type: 'postRepair', item: k, feeItem: fee[0], feeN: n });
    }
  }
  // A house, then the trade's first workstation: makes AI villagers buy wood, stone and firewood.
  function buildHome(state, ctx) {
    const p = ctx.p, v = state.village;
    if (!p.house) {
      if (!v.projects.some((x) => x.b === 'house' && x.owner === p.id) && have(p, 'wood') >= 12 && have(p, 'stone') >= 6) ctx.act({ type: 'startProject', b: 'house' });
      return;
    }
    const st = Object.entries(C.STATIONS).find(([id, T]) => T.cls === p.cls && !(id in (p.stations || {})) && T.era <= E.era(state));
    if (st && !v.projects.some((x) => x.b === 'station' && x.owner === p.id) && Object.entries(st[1].cost).every(([k, n]) => have(p, k) >= Math.ceil(n / 2))) ctx.act({ type: 'buildStation', st: st[0] });
    if (Object.keys(p.stations || {}).length && (p.inv.firewood || 0) > 0) ctx.act({ type: 'stash', dir: 'in', item: 'firewood', n: p.inv.firewood });
  }
  function workShifts(state, ctx, apFloor) {
    const p = ctx.p, v = state.village;
    const mine = v.projects.find((x) => x.owner === p.id && x.work < x.workNeed);
    const pub = v.projects.find((x) => !x.owner && x.work < x.workNeed);
    let guard = 0;
    while (p.ap - 3 >= apFloor && guard++ < 20) {
      if (PLAN[p.cls].fields && E.seasonDef(state).fields && v.fieldsWork < E.fieldsCap(state)) { if (ctx.act({ type: 'fields' })) continue; }
      const pr = mine && mine.work < mine.workNeed ? mine : pub && pub.work < pub.workNeed ? pub : null;
      if (pr && ctx.act({ type: 'work', project: pr.id })) continue;
      if (E.seasonDef(state).fields && v.fieldsWork < E.fieldsCap(state) && ctx.act({ type: 'fields' })) continue;
      break;
    }
  }
  function vote(state, ctx, rng) {
    const p = ctx.p, trait = p.ai.trait, v = state.village;
    if (!E.councilOpen(state) || p.banished) return;
    for (const pr of state.proposals) {
      if (pr.votes[p.id] !== undefined) continue;
      let yes = 0.5;
      if (pr.kind === 'enact' || pr.kind === 'repeal') {
        const L = pr.law, on = pr.kind === 'enact';
        if (L === 'no_pvp_village') yes = p.cls === 'rogue' ? 0.3 : 0.85;
        else if (L === 'guard_wages') yes = v.raidsLost > v.raidsWon ? 0.85 : v.food > v.pop * 3 ? 0.6 : 0.3;
        else if (L === 'market_levy') yes = trait === 'civic' ? 0.75 : trait === 'greedy' ? 0.2 : 0.45;
        else if (L === 'hunting_limit') yes = p.cls === 'hunter' ? 0.1 : 0.5;
        else if (L === 'auction_tax') yes = (pr.value || 0) <= 10 ? 0.65 : p.cls === 'merchant' ? 0.1 : 0.35;
        if (!on) yes = 1 - yes;
      } else if (pr.kind === 'recall') { const m = state.players[pr.target]; yes = m && m.renown < p.renown ? 0.6 : 0.3; }
      else if (pr.kind === 'pardon') yes = trait === 'civic' || trait === 'honest' ? 0.6 : 0.35;
      ctx.act({ type: 'vote', id: pr.id, yes: rng() < yes });
    }
    // Mayor: the most respected villager (AI villagers vote for themselves only if they lead)
    const best = state.order.map((id) => state.players[id]).filter((o) => E.mayorScore(state, o, p) >= 0).sort((a, b) => E.mayorScore(state, b, p) - E.mayorScore(state, a, p))[0];
    if (best && p.mayorVote !== best.id) ctx.act({ type: 'voteMayor', pid: best.id });
    // the well-known stand for Mayor now and then; a Mayor without a banner raises one
    if (E.councilOpen(state) && !p.campaign && p.renown >= 20 && rng() < 0.15) ctx.act({ type: 'campaign', text: ['Full stores before every winter.', 'Walls first, then everything else.', 'More roads, safer fields.', 'A fair market for everyone.', 'Every lair cleared, every hearth warm.', 'A road to Millbrook.', 'Healers in every street.'][(p.name.length * 7 + state.season) % 7] });
    if (state.mayor === p.id && !state.village.crest) ctx.act({ type: 'setCrest', crest: C.CRESTS[Math.floor(rng() * C.CRESTS.length)], motto: ['Together through winter.', 'Wood, stone and bread.', 'The wilds will not have us.', 'Every hand counts.'][Math.floor(rng() * 4)] });
    // trials: guilty only if the clue points at the accused
    for (const t of state.trials) {
      if (t.votes[p.id] !== undefined || t.accused === p.id) continue;
      const crime = (state.crimes || []).find((c) => c.id === t.crime), acc = state.players[t.accused];
      const fits = crime && crime.clue && acc && crime.clue.includes(C.COLOUR_NAMES[acc.color] || '#');
      ctx.act({ type: 'trialVote', id: t.id, guilty: !!fits });
    }
  }
  function harvestChoice(state, ctx) {
    const p = ctx.p, v = state.village;
    const keep = v.food < v.pop * 2 ? 0 : p.ai.trait === 'civic' ? 0 : p.ai.trait === 'greedy' || p.cls === 'farmer' || p.cls === 'cook' ? 0.5 : 0;
    if ((p.harvestKeep || 0) !== keep) ctx.act({ type: 'harvestChoice', keep });
  }

  // ---------- out in the wilds ----------
  function usable(state, p, P) {
    const D = C.POIS[P.type]; if (!D || D.kind !== 'gather') return false;
    if (!E.growsNow(state, P)) return false;
    if (E.lvl(p, D.skill) < D.lvl || !E.hasTool(p, D.skill)) return false;
    if (D.skill === 'hunting' && !Object.keys(p.inv).some((it) => C.ITEMS[it].arrow)) return false;
    return true;
  }
  // Travel cost from where the AI stands to every hex it knows (one pass, not one search per hex).
  function distances(state, p) {
    const dist = { [p.pos]: 0 }, open = [[0, p.pos]], done = new Set();
    while (open.length) {
      let bi = 0; for (let i = 1; i < open.length; i++) if (open[i][0] < open[bi][0]) bi = i;
      const [d, k] = open.splice(bi, 1)[0];
      if (done.has(k)) continue; done.add(k);
      const [q, r] = E.unkey(k);
      for (const [a, b] of E.neighbors(q, r)) {
        const nk = E.key(a, b); if (!E.knows(state, p, nk)) continue;
        const nt = state.tiles[nk]; if (nt && (nt.t === 'lake' || nt.t === 'river')) continue; // never plan a trip over ice: it thaws
        const c = E.moveCost(state, p, nk); if (!isFinite(c)) continue;
        if (dist[nk] === undefined || d + c < dist[nk]) { dist[nk] = d + c; open.push([d + c, nk]); }
      }
    }
    return dist;
  }
  // A smith without a forge, or low on grinding stones, mines stone first.
  // Short of food, it picks berries first; without its trade's tool, it picks berries and wheat to pay its way.
  const gatherPrefs = (state, p) => {
    const base = p.cls === 'smith' && (!E.built(state, 'forge') || have(p, 'grinding_stone') < 4) ? ['rocks', 'copper', 'coal', 'iron'] : PLAN[p.cls].gather;
    const toolless = PLAN[p.cls].tools.length && !PLAN[p.cls].tools.some((t) => E.hasTool(p, C.ITEMS[t].tool));
    if (foodCount(p) < 2 || toolless) return [...new Set(['berries', 'wild_wheat', ...base])];
    // village duty: raw goods a public building still needs (the community-minded put them right after their own trade)
    const duty = [];
    for (const pr of state.village.projects) if (!pr.owner) for (const [it, n] of Object.entries(pr.need)) {
      if (n - (pr.have[it] || 0) <= 0) continue;
      for (const [type, D] of Object.entries(C.POIS)) if (D.kind === 'gather' && D.item === it && !duty.includes(type)) duty.push(type);
    }
    if (!duty.length) return base;
    const t = p.ai && p.ai.trait;
    return [...new Set(t === 'greedy' || t === 'lazy' ? [...base, ...duty] : [base[0], ...duty, ...base])];
  };
  function findTarget(state, p, rng, dist) {
    const prefs = gatherPrefs(state, p);
    let best = null;
    for (const k of Object.keys(dist)) {
      const t = state.tiles[k]; if (!t || k === VILLAGE) continue;
      const found = E.foundPois(state, p, k);
      for (const i of found) {
        const P = t.pois[i]; if (!P) continue;
        let rank = prefs.indexOf(P.type);
        if (PLAN[p.cls].fight && P.type === 'lair' && P.count > 0) {
          const sim = E.simulateFight(p, P.monster, 120, rng);
          if (sim.win >= 0.85) rank = -1; else continue;
        } else if (rank < 0 || !usable(state, p, P) || have(p, E.poiItem(P)) >= GATHER_CAP) continue;
        const cost = dist[k];
        const score = cost * 1.5 + rank * 3 + rng() * 2; // not perfectly efficient on purpose
        if (!best || score < best.score) best = { k, i, P, cost, score };
      }
    }
    return best;
  }
  function exploreTarget(state, p, rng, dist) {
    // nearest known hex that may still hide something
    let best = null;
    for (const k of Object.keys(dist)) {
      const t = state.tiles[k]; if (!t || k === VILLAGE || k === p.pos) continue;
      if (E.foundPois(state, p, k).length >= t.pois.length || ((p.ai.mem.searched || {})[k] || 0) >= 3) continue;
      const score = dist[k] + rng() * 2;
      if (!best || score < best.score) best = { k, cost: dist[k], score };
    }
    return best;
  }
  function trip(state, ctx, rng, apFloor) {
    const p = ctx.p;
    const exploring = rng() < 0.4 || Object.keys(p.known).length < 20; // some seasons they scout for new spots
    let guard = 0;
    while (guard++ < 40) {
      const dist = distances(state, p);
      const back = p.pos === VILLAGE ? 0 : (E.path(state, p, VILLAGE) || { cost: 99 }).cost;
      if (p.ap - back <= apFloor + 2) break;
      if (E.weight(p.inv) >= E.carryCap(p) - 1) break;
      if (p.hp < E.maxHp(p) * (foodCount(p) < 1 ? 0.15 : 0.35)) break; // with nothing to eat it goes out anyway, carefully
      const here = state.tiles[p.pos];
      // work the spot we're on if it's what we want
      const spot = gatherPrefs(state, p).map((type) => E.foundPois(state, p, p.pos).find((i) => here.pois[i] && here.pois[i].type === type && usable(state, p, here.pois[i]) && have(p, E.poiItem(here.pois[i])) < GATHER_CAP)).find((i) => i !== undefined);
      if (spot !== undefined && p.ap - back - 2 >= apFloor) { if (ctx.act({ type: 'gather', poi: spot })) continue; }
      if (p.pos !== VILLAGE && p.ai.trait !== 'lazy' && p.ai.trait !== 'greedy' && p.ap - back - 3 >= apFloor + 4 && (here.use || 0) >= 1 && rng() < 0.5) { const nx = E.roadNext(state, here), R = nx && C.ROADS[nx]; if (R && !E.roadProblem(state, p.pos, R.mat ? p.inv[R.mat] || 0 : undefined) && (R.mat || E.isProtected(state, p.pos))) { if (ctx.act({ type: 'road' })) continue; } }
      if (PLAN[p.cls].fight) {
        const lair = E.foundPois(state, p, p.pos).find((i) => here.pois[i] && here.pois[i].type === 'lair' && here.pois[i].count > 0);
        if (lair !== undefined && p.ap - back - 4 >= apFloor && E.simulateFight(p, here.pois[lair].monster, 120, rng).win >= 0.85) { if (ctx.act({ type: 'fight', poi: lair })) continue; }
      }
      if (PLAN[p.cls].boxes) {
        const ru = E.foundPois(state, p, p.pos).find((i) => here.pois[i] && (here.pois[i].type === 'ruins' || C.POIS[here.pois[i].type].kind === 'cache') && !here.pois[i].looted);
        if (ru !== undefined && p.ap - back - 3 >= apFloor) { if (ctx.act({ type: here.pois[ru].type === 'ruins' ? 'ruins' : 'cache', poi: ru })) continue; }
      }
      // search the hex once if it may hide something
      const mem = p.ai.mem; mem.searched = mem.searched || {};
      if (p.pos !== VILLAGE && E.foundPois(state, p, p.pos).length < here.pois.length && (mem.searched[p.pos] || 0) < 3 && p.ap - back - 3 >= apFloor) {
        mem.searched[p.pos] = (mem.searched[p.pos] || 0) + 1;
        if (ctx.act({ type: 'search' })) continue;
      }
      const tgt = findTarget(state, p, rng, dist) || (exploring ? exploreTarget(state, p, rng, dist) : null);
      if (!tgt || tgt.k === p.pos) break;
      const backFromThere = tgt.cost + 2; // rough: the way home is about as long as the way out
      if (p.ap - tgt.cost - backFromThere < apFloor + 2) break;
      if (!ctx.act({ type: 'move', to: tgt.k })) break;
    }
    if (p.pos !== VILLAGE) ctx.act({ type: 'move', to: VILLAGE });
  }

  // ---------- helpers ----------
  // An AI villager with real wealth to spare hires helpers and feeds them meals. Helpers work on public
  // buildings first, then the fields, then a spot that needs no tool (berries, herbs, wheat, flax).
  function helperOrder(state, p, h) {
    const v = state.village;
    const pr = v.projects.find((x) => !x.owner && x.work < E.workCap(x)) || v.projects.find((x) => x.owner === p.id && x.work < E.workCap(x));
    if (pr) return { type: 'build', project: pr.id };
    if (E.seasonDef(state).fields && v.fieldsWork < E.fieldsCap(state)) return { type: 'fields' };
    for (const k of Object.keys(p.found || {})) {
      const t = state.tiles[k]; if (!t || (t.tier > 0 && !E.isProtected(state, k))) continue;
      for (const i of E.foundPois(state, p, k)) {
        const P = t.pois[i], D = P && C.POIS[P.type]; if (!D || D.kind !== 'gather' || E.TOOL_SKILLS[D.skill]) continue;
        const o = { type: 'gather', key: k, poi: i }; if (!E.orderProblem(state, p, h, o)) return o;
      }
    }
    return { type: 'rest' };
  }
  function manageHelpers(state, ctx) {
    const p = ctx.p; if (p.pos !== VILLAGE) return;
    const hires = p.hires || [], meals = E.mealValue(p.inv) + E.mealValue(p.storage), wages = hires.reduce((t, h) => t + E.hireWage(h), 0);
    const rich = bagVal(surplus(state, p)) > 80 && p.ai.trait !== 'lazy';
    if (rich && hires.length < E.hireLimit(p) && E.workersUsed(state) < E.workersTotal(state) && meals >= wages + 3 * (C.HIRE.wage + 1)) {
      const c = E.hireCandidates(state).find((x) => !x.gone && (!x.need || p.renown >= x.need));
      if (c) ctx.act({ type: 'hireHand', cand: c.i });
    }
    for (const h of p.hires || []) {
      const o = helperOrder(state, p, h);
      if (JSON.stringify(o) !== JSON.stringify(h.order)) ctx.act({ type: 'orderHand', hid: h.id, order: o });
    }
  }

  // A chill, a wound, winter cold: use a remedy if it has one.
  function treat(state, ctx) {
    const p = ctx.p;
    if ((p.chill > 0 || p.chillSeason === state.season) && toBag(ctx, 'fever_draught', 1)) ctx.act({ type: 'eat', item: 'fever_draught' });
    if (p.wounded && p.hp < E.maxHp(p)) { const r = ['poultice', 'tincture_willow', 'salve'].find((k) => have(p, k) > (p.cls === 'healer' ? 2 : 0)); if (r && toBag(ctx, r, 1)) ctx.act({ type: 'eat', item: r }); }
    if (E.seasonDef(state).cold && p.warmSeason !== state.season && have(p, 'warming_balm') && toBag(ctx, 'warming_balm', 1)) ctx.act({ type: 'eat', item: 'warming_balm' });
    if (p.sick) { const r = Object.keys(C.SICKNESS.cures).find((k) => have(p, k) > 0); if (r && toBag(ctx, r, 1)) ctx.act({ type: 'eat', item: r }); }
  }
  // perks: pick as soon as they come (a steady AI likes the sure bonus, the rest take their chances)
  function perks(state, ctx, rng) {
    const p = ctx.p;
    for (const [sk, L] of E.perksOpen(p)) { const ch = C.PERKS[sk][L]; ctx.act({ type: 'pickPerk', skill: sk, lvl: L, id: ch[rng() < 0.5 ? 0 : 1].id }); }
  }
  // animals: farmers (and the odd cook) keep a coop, farmers a sheep fold too; extra animals go to the pot
  function animals(state, ctx) {
    const p = ctx.p; if (!p.house || !E.inVillage(p)) return;
    const want = p.cls === 'farmer' ? ['chicken', 'sheep'] : p.cls === 'cook' ? ['chicken'] : [];
    for (const k of want) {
      const K = C.ANIMALS[k];
      if (!((p.pens || {})[k] >= 0) && Object.entries(K.cost).every(([it, n]) => have(p, it) >= n)) ctx.act({ type: 'buildPen', kind: k });
      if ((p.pens || {})[k] >= K.cap) ctx.act({ type: 'slaughter', kind: k });
    }
  }
  // the sick in the village: healers spend their remedies on them (keeping a couple)
  function tendSick(state, ctx) {
    const p = ctx.p, S = E.sick(state); if (!S || !E.inVillage(p)) return;
    for (const k of Object.keys(C.SICKNESS.cures)) {
      const spare = have(p, k) - (p.cls === 'healer' ? 2 : 4); if (spare <= 0 || !E.sick(state)) continue;
      toBag(ctx, k, (p.inv[k] || 0) + Math.min(spare, p.storage[k] || 0)); ctx.act({ type: 'tendSick', item: k, n: Math.min(spare, p.inv[k] || 0) });
    }
  }
  // experienced traders: a trading run to the far outpost now and then, when there is time for the round trip
  function tradeRun(state, ctx, rng) {
    const p = ctx.p, k = state.outpost; if (!k || E.lvl(p, 'trading') < C.TRADE_QUEST_LVL || rng() > 0.4) return;
    // with a travel ration it may sleep out on the way and come home next season
    const ration = toBag(ctx, 'travel_ration', 1);
    const path = E.path(state, p, k);
    if (!path) {
      // the way is not known yet: push the map further toward it
      const dist = (x) => { const [q, r] = E.unkey(x), [a, b] = E.unkey(k); return E.hexDist(q, r, a, b); };
      let best = null, bc = 0;
      for (const x of Object.keys(p.known)) { if (x === k) continue; const t = state.tiles[x]; if (!t || !C.TERRAIN[t.t].passable) continue; const pp = E.path(state, p, x); if (!pp || pp.cost + 4 > p.ap || (!ration && pp.cost * 2 + 6 > p.ap)) continue; const sc = dist(x) * 10 + pp.cost; if (!best || sc < bc) { best = x; bc = sc; } }
      if (best && best !== p.pos) { ctx.act({ type: 'move', to: best }); if (!ration) ctx.act({ type: 'move', to: VILLAGE }); }
      return;
    }
    const round = p.ap >= path.cost * 2 + 6;
    if (!round && !(ration && p.ap >= path.cost + 4)) return;
    if (!ctx.act({ type: 'move', to: k }) || p.pos !== k) { if (round && p.pos !== VILLAGE) ctx.act({ type: 'move', to: VILLAGE }); return; }
    const sur = surplus(state, p), goods = Object.keys(p.inv).filter((g) => E.payGoods(p).includes(g) && (sur[g] || 0) > 0).sort((a, b) => E.outpostWant(b) - E.outpostWant(a));
    for (const it of Object.keys(C.OUTPOST.sells).sort(() => rng() - 0.5).slice(0, 3)) {
      const n = Math.min(3, Math.floor(E.outpostStock(state, it))); if (n < 1) continue;
      const price = E.outpostPrice(state, it, n, p);
      for (const g of goods) { const q = E.outpostBarter(g, price); if (isFinite(q) && (p.inv[g] || 0) >= q && ctx.act({ type: 'outpostBuy', item: it, n, payWith: g })) break; }
    }
    if (round) ctx.act({ type: 'move', to: VILLAGE });
  }


  // ---------- one AI season ----------
  function takeTurn(state, pid, now) {
    const ctx = ctxFor(state, pid, now); ctx.now = now;
    const p = ctx.p; if (!p || !p.ai || p.ai.season === state.season) return;
    p.ai.season = state.season;
    const rng = E.makeRng(state.seed + '|aiturn|' + pid + '|' + state.season);
    const lazy = p.ai.trait === 'lazy' ? 8 : 0;
    if (p.pos !== VILLAGE && !p.banished) ctx.act({ type: 'move', to: VILLAGE });
    // morning in the village
    if (p.hp < E.maxHp(p) * 0.6) { const f = FOODS.find((k) => (p.inv[k] || 0) > 0 && C.ITEMS[k].food && !C.ITEMS[k].wellFed); if (f) ctx.act({ type: 'eat', item: f }); else ctx.act({ type: 'rest' }); }
    treat(state, ctx);
    repairs(state, ctx); // a broken tool first, so the day's work can go ahead
    exchange(state, ctx, rng);
    market(state, ctx);
    craftAll(state, ctx, 18 + lazy);
    treat(state, ctx); // a healer may just have made what it needed
    storeAway(state, ctx);
    // out to work: take tools and arrows along, wear the best gear it has
    for (const k of Object.keys(p.storage)) {
      const I = C.ITEMS[k];
      if (I.arrow) toBag(ctx, k, (p.inv[k] || 0) + p.storage[k]);
      else if (k === 'travel_ration') toBag(ctx, k, 1);
      else if (I.tool) { const cur = Object.keys(p.inv).find((x) => C.ITEMS[x].tool === I.tool); if (!cur || val(k) > val(cur)) toBag(ctx, k, 1); }
    }
    for (const k of Object.keys(p.inv)) { const I = C.ITEMS[k]; if (I.slot && (!p.gear[I.slot] || val(k) > val(p.gear[I.slot]))) ctx.act({ type: 'equip', item: k }); }
    perks(state, ctx, rng);
    animals(state, ctx);
    tendSick(state, ctx);
    if (!p.banished) tradeRun(state, ctx, rng);
    if (!p.banished && p.pos === VILLAGE) trip(state, ctx, rng, 10 + lazy);
    // evening in the village
    if (p.pos === VILLAGE) {
      craftAll(state, ctx, 4 + lazy);
      exchange(state, ctx, rng);
      helpVillage(state, ctx, rng);
      storeAway(state, ctx);
      repairs(state, ctx);
      buildHome(state, ctx);
      market(state, ctx);
      if (E.seasonDef(state).harvest || E.seasonDef(state).fields) harvestChoice(state, ctx);
      vote(state, ctx, rng);
      storeAway(state, ctx);
      postOffers(state, ctx);
      listAtAuction(state, ctx);
      const reserve = p.cls === 'smith' ? 3 * C.SMITH_REPAIR_AP : 0; // smiths keep time for repairs people ask for
      // soldiers stand watch (paid in bread); anyone does when the watchtower warns of a raid
      if (p.cls === 'soldier' || state.village.raidWarned) { const shifts = p.cls === 'soldier' ? 4 : 2; for (let i = 0; i < shifts && p.ap - C.WATCH.ap >= lazy + reserve; i++) if (!ctx.act({ type: 'watch' })) break; }
      // soldiers (and the community-minded, now and then) walk a patrol to protect more land
      if (!state.village.raidWarned && (p.cls === 'soldier' || (p.ai.trait === 'civic' && rng() < 0.4))) { const n = p.cls === 'soldier' ? 2 : 1; for (let i = 0; i < n && p.ap - C.PROTECT.patrolAp >= lazy + reserve; i++) if (!ctx.act({ type: 'patrol' })) break; }
      // expeditions: soldiers and hunters plan one now and then, and those with time to spare join in
      const xp0 = E.expedition(state);
      if (!xp0 && E.era(state) >= 1 && (p.cls === 'soldier' || p.cls === 'hunter') && rng() < 0.08) ctx.act({ type: 'planExpedition' });
      else if (xp0 && xp0.stage === 'forming' && ['soldier', 'hunter', 'merchant'].includes(p.cls) || (xp0 && xp0.stage === 'forming' && p.ai.trait === 'civic' && rng() < 0.3)) {
        const tot = E.expTotals(xp0);
        if (tot.ap < C.EXPEDITION.needAp && p.ap - C.EXPEDITION.apStep >= lazy + reserve + 4) ctx.act({ type: 'joinExpedition' });
        if (tot.rations < C.EXPEDITION.needRations && have(p, 'travel_ration') >= 3) { toBag(ctx, 'travel_ration', 1); ctx.act({ type: 'joinExpedition', ration: true }); }
      }
      // the Mayor (or the most renowned, with no Mayor) throws a harvest feast when the stores are full
      if (E.feastHost(state) === p.id && E.seasonDef(state).harvest && !E.feastProblem(state)) ctx.act({ type: 'feast' });
      if (p.cls === 'smith') toBag(ctx, 'grinding_stone', 3);
      workShifts(state, ctx, lazy + reserve);
      manageHelpers(state, ctx);
      if (p.hp < E.maxHp(p) && p.ap >= 2 + reserve) ctx.act({ type: 'rest' });
    }
    if (p.pos === VILLAGE) { const o = E.mealOptions(p), m = o.find((k) => C.ITEMS[k].wellFed && !(p.cls === 'cook' && have(p, k) <= 1 && o.length > 1)) || o[0]; if (m) ctx.act({ type: 'chooseMeal', item: m }); }
    if (!p.done) ctx.act({ type: 'done' });
  }

  // How an AI villager sees an offer. give = what the AI would get, want = what it would hand over.
  // verdict: 'good' (gladly accepts), 'fair' (accepts), 'bad' (turns it down), 'empty' (nothing in it yet).
  function judge(state, pid, give, want) {
    const p = state.players[pid]; if (!p || !p.ai) return null;
    const g = Object.fromEntries(Object.entries(give || {}).filter(([, n]) => n > 0)), w = Object.fromEntries(Object.entries(want || {}).filter(([, n]) => n > 0));
    if (!Object.keys(g).length && !Object.keys(w).length) return { verdict: 'empty', ratio: 1, reason: 'Add something to see what ' + p.name + ' thinks.' };
    if (!Object.keys(w).length) return { verdict: 'good', ratio: 4, reason: 'A gift. ' + p.name + ' will gladly take it.' };
    for (const [k, n] of Object.entries(w)) {
      if (isTool(k)) return { verdict: 'bad', ratio: 0, reason: p.name + ' will not part with ' + (C.ITEMS[k].name || k).toLowerCase() + '.' };
      if (have(p, k) < n) return { verdict: 'bad', ratio: 0, reason: have(p, k) ? p.name + ' only has ' + have(p, k) + ' ' + C.ITEMS[k].name.toLowerCase() + '.' : p.name + ' has no ' + C.ITEMS[k].name.toLowerCase() + '.' };
    }
    const myNeeds = needs(state, p);
    const needed = Object.keys(w).find((k) => myNeeds[k] || (FOODS.includes(k) && FOODS.reduce((s, f) => s + have(p, f), 0) - w[k] < 2));
    if (needed) return { verdict: 'bad', ratio: 0, reason: p.name + ' needs that ' + C.ITEMS[needed].name.toLowerCase() + ' themselves.' };
    const getV = bagVal(g), payV = bagVal(w), ratio = payV ? getV / payV : 4;
    const bar = { honest: 0.9, steady: 0.95, civic: 0.85, greedy: 1.15, lazy: 1 }[p.ai.trait] || 1;
    if (ratio < bar) return { verdict: 'bad', ratio, bar, reason: 'Not worth it to ' + p.name + '. Offer more or ask for less.' };
    if (ratio < bar * 1.2) return { verdict: 'fair', ratio, bar, reason: 'Fair enough. ' + p.name + ' would accept.' };
    return { verdict: 'good', ratio, bar, reason: 'A good deal for ' + p.name + '. They would gladly accept.' };
  }

  // Answer trade offers sent to AI villagers: take fair deals, turn down the rest.
  function answerTrades(state, now) {
    for (const t of state.trades.slice()) {
      const p = state.players[t.to]; if (!p || !p.ai) continue;
      const from = state.players[t.from]; if (!from || from.ai) continue; // AI-to-AI trades settle at once
      const ctx = ctxFor(state, p.id, now);
      const ok = judge(state, p.id, t.give, t.want).verdict !== 'bad';
      if (ok) { for (const [k, n] of Object.entries(t.want)) toBag(ctx, k, n); if (ctx.act({ type: 'acceptTrade', id: t.id })) { storeAway(state, ctx); continue; } }
      ctx.act({ type: 'declineTrade', id: t.id });
    }
  }

  // ---------- the trade board ----------
  const MARKUP = { greedy: 1.3, honest: 1.1, civic: 1.0, lazy: 1.15, steady: 1.1 };
  const BAR = (p) => ({ honest: 0.9, steady: 0.95, civic: 0.85, greedy: 1.15, lazy: 1 }[p.ai.trait] || 1);
  // How an AI prices one lot of an item it has spare: what it wants back and how much.
  function lotPrice(state, p, item) {
    const mk = MARKUP[p.ai.trait] || 1.1, v = val(item) * mk;
    let pay;
    if (E.coinsOn(state)) pay = 'coin';
    else {
      // ask for something it needs, if that is an everyday good people can pay with
      const nd = Object.keys(needs(state, p)).filter((k) => k !== item && val(k) > 0 && val(k) <= 5 && !isTool(k) && E.payGoods({ inv: { [k]: 1 } }).includes(k));
      const sur = surplus(state, p);
      pay = nd[0] || ['bread', 'wood', 'stone', 'cooked_meat', 'berries', 'wheat'].find((k) => k !== item && !(sur[k] > 0)) || 'bread';
    }
    const pv = pay === 'coin' ? 1 : val(pay);
    if (v >= pv) return { item, n: 1, priceItem: pay, priceN: Math.max(1, Math.round(v / pv)) };
    return { item, n: Math.max(1, Math.round(pv / v)), priceItem: pay, priceN: 1 };
  }
  // What an AI villager has to offer right now (for the trade window's Offers list).
  function offersOf(state, pid) {
    const p = state.players[pid]; if (!p || !p.ai) return [];
    const first = (k) => (p.cls === 'woodsman' && k === 'wood' ? 1 : 0); // a woodsman always has wood on offer
    return Object.entries(surplus(state, p)).filter(([k, n]) => n > 0 && val(k) > 0 && !isTool(k)).sort((a, b) => first(b[0]) - first(a[0]) || b[1] * val(b[0]) - a[1] * val(a[0])).slice(0, 12)
      .map(([k, n]) => ({ ...lotPrice(state, p, k), have: n }));
  }
  // Post the AI's best spare goods on the public board (replacing its old posts).
  function postOffers(state, ctx) {
    const p = ctx.p;
    for (const o of (state.offers || []).filter((x) => x.by === p.id)) ctx.act({ type: 'cancelOffer', id: o.id });
    for (const of of offersOf(state, p.id).slice(0, 4)) {
      const inStore = p.storage[of.item] || 0; if (inStore < of.n) continue;
      const lots = Math.floor(Math.min(of.have, inStore) / of.n); if (lots < 1) continue;
      ctx.act({ type: 'postOffer', kind: 'sell', item: of.item, n: of.n, priceItem: of.priceItem, priceN: of.priceN, lots: Math.min(lots, 20) });
    }
  }
  // Take people's posts that suit an AI: buy what it needs, fill requests for what it has spare. Fair deals only.
  function useBoard(state, now) {
    for (const o of (state.offers || []).slice()) {
      const poster = state.players[o.by]; if (!poster || poster.ai || !state.offers.includes(o)) continue;
      const left = E.offerLots(state, o); if (left < 1) continue;
      for (const id of state.order) {
        const p = state.players[id]; if (!p.ai || p.pos !== VILLAGE || p.banished) continue;
        const ctx = ctxFor(state, id, now);
        if (o.kind === 'sell') {
          const want = needs(state, p)[o.item]; if (!want) continue;
          const pi = o.price.item, spare = pi === 'coin' ? E.coins(p) : (surplus(state, p)[pi] || 0);
          const k = Math.min(left, Math.ceil(want / o.n), Math.floor(spare / o.price.n)); if (k < 1) continue;
          const getV = val(o.item) * o.n, payV = (pi === 'coin' ? 1 : val(pi)) * o.price.n;
          if (getV / payV < BAR(p)) continue;
          if (ctx.act({ type: 'takeOffer', id: o.id, lots: k })) { storeAway(state, ctx); break; }
        } else {
          const spare = surplus(state, p)[o.item] || 0;
          const k = Math.min(left, Math.floor(spare / o.n)); if (k < 1) continue;
          const getV = (o.price.item === 'coin' ? 1 : val(o.price.item)) * o.price.n, payV = val(o.item) * o.n;
          if (getV / payV < BAR(p)) continue;
          toBag(ctx, o.item, o.n * k);
          if (ctx.act({ type: 'takeOffer', id: o.id, lots: k })) { storeAway(state, ctx); break; }
        }
      }
    }
  }

  // ---------- offers to people ----------
  // What an AI would like to get from people: its real needs first, then a stock of the inputs its trade
  // cannot gather itself (a cook short of meat, a smith short of leather).
  function wishes(state, p) {
    const w = { ...needs(state, p) }, ins = inputsWanted(p);
    for (const [k, q] of Object.entries(ins)) {
      const selfGathers = PLAN[p.cls].gather.some((t) => C.POIS[t] && (C.POIS[t].item === k || (C.POIS[t].herb && C.ITEMS[k] && C.ITEMS[k].herb)));
      if (!selfGathers && have(p, k) < q * 2) w[k] = Math.max(w[k] || 0, q * 2 - have(p, k));
    }
    return w;
  }
  // How much more than plain value an AI pays when it comes asking.
  const GENEROUS = { civic: 1.15, honest: 1.1, steady: 1.05, lazy: 1.05, greedy: 0.95 };
  // When a person is in the village and holds something an AI wants, the AI offers a trade for it,
  // paying in its own spare goods at about plain value. One open offer per AI, at most one new one a season;
  // an offer nobody answers is taken back after two seasons.
  function offerToPeople(state, now) {
    for (const id of state.order) {
      const p = state.players[id]; if (!p.ai || p.banished) continue;
      const ctx = ctxFor(state, id, now);
      for (const t of state.trades.filter((x) => x.from === id && !state.players[x.to].ai && x.season < state.season - 1)) ctx.act({ type: 'declineTrade', id: t.id });
      if (p.pos !== VILLAGE || p.ai.mem.offeredSeason === state.season) continue;
      if (state.trades.some((x) => x.from === id && !state.players[x.to].ai)) continue;
      const people = state.order.map((o) => state.players[o]).filter((o) => !o.ai && !o.banished && o.pos === VILLAGE);
      if (!people.length) continue;
      const wish = Object.entries(wishes(state, p)).filter(([k]) => val(k) > 0 && !isTool(k)).sort((a, b) => b[1] * val(b[0]) - a[1] * val(a[0]));
      let done = false;
      for (const [it, q] of wish) {
        // someone who holds more than they need of it (a meal or three of food stays theirs)
        const keep = FOODS.includes(it) ? 3 : 0;
        const who = people.map((o) => [o, have(o, it) - keep]).filter(([, n]) => n > 0).sort((a, b) => b[1] - a[1])[0];
        if (!who) continue;
        const [o, spareN] = who, qty = Math.min(q, spareN);
        const mine = Object.entries(surplus(state, p)).filter(([k, n]) => k !== it && n > 0 && val(k) > 0 && !isTool(k)).sort((a, b) => b[1] * val(b[0]) - a[1] * val(a[0]));
        const gen = GENEROUS[p.ai.trait] || 1.05;
        for (const [g, gHave] of mine) {
          // ask for as much as its spare goods can pay for
          const n = Math.min(qty, Math.floor(gHave * val(g) / (val(it) * gen))); if (n < 1) continue;
          const gq = Math.max(1, Math.round(val(it) * n * gen / val(g)));
          if (gq > gHave || val(g) * gq > val(it) * n * gen * 1.5) continue; // never pay wildly over the odds because of a lumpy good
          if (!toBag(ctx, g, gq)) continue;
          if (ctx.act({ type: 'offerTrade', to: o.id, give: { [g]: gq }, want: { [it]: n } })) { done = true; break; }
        }
        if (done) break;
      }
      p.ai.mem.offeredSeason = state.season; // one try a season, offer made or not
      if (!done) storeAway(state, ctx);
    }
  }

  // ---------- chat: AI villagers answer trade talk ----------
  // Which items a message names: item names, singular or plural ("wood", "planks", "raw fish", "fish").
  let NAME_INDEX = null;
  function chatItems(text) {
    if (!NAME_INDEX) {
      NAME_INDEX = [];
      for (const [k, I] of Object.entries(C.ITEMS)) {
        if (!val(k) || I.scroll || k === 'coin') continue;
        const n = I.name.toLowerCase(), names = new Set([n, n.replace(/^(raw|wild|crude) /, ''), k.replace(/_/g, ' ')]);
        for (const x of [...names]) { names.add(x + 's'); names.add(x + 'es'); if (x.endsWith('y')) names.add(x.slice(0, -1) + 'ies'); }
        for (const x of names) if (x.length > 2) NAME_INDEX.push([x, k]);
      }
      NAME_INDEX.sort((a, b) => b[0].length - a[0].length);
    }
    let t = ' ' + text.toLowerCase().replace(/[^a-z0-9 ]+/g, ' ') + ' ';
    const out = [];
    for (const [x, k] of NAME_INDEX) {
      const i = t.indexOf(' ' + x + ' '); if (i < 0) continue;
      if (!out.includes(k)) out.push(k);
      t = t.slice(0, i) + ' ' + '#'.repeat(x.length) + ' ' + t.slice(i + x.length + 2); // a longer name wins over its parts
    }
    return out;
  }
  // 'sell': the speaker has it to give ("anyone need wood?", "selling fish"); 'buy': the speaker wants it.
  function chatIntent(text) {
    const t = text.toLowerCase();
    if (/\b(anyone|anybody|any1|who)\b[^?.!]*\b(needs?|wants?|use)\b|\b(selling|for sale|spare|extra|giving away|offering|to trade|have some|got some)\b/.test(t)) return 'sell';
    if (/\b(need|needs|want|wants|looking for|buy|buying|wtb|anyone (have|got)|anybody (have|got)|who (has|sells|got)|got any|have any|sell me)\b/.test(t)) return 'buy';
    return null;
  }
  const say = (state, ai, text) => E.chatPost(state, ai.id, text, ai.pos, { ai: true });
  function respondChat(state, now) {
    let changed = false;
    for (const m of (state.chat || [])) {
      if (m.ai || m.done) continue;
      m.done = 1;
      const h = state.players[m.from]; if (!h || h.ai) continue;
      const here = state.order.map((id) => state.players[id]).filter((o) => o.ai && !o.banished && o.pos === m.at && o.pos === h.pos);
      if (!here.length) continue;
      const items = chatItems(m.text), intent = chatIntent(m.text);
      const qtyAsked = +((m.text.match(/\b(\d{1,3})\b/) || [])[1] || 0);
      if (!items.length || !intent) {
        if (/\b(hi|hello|hey|good (morning|day|evening))\b/i.test(m.text)) { say(state, here[0], 'Hello, ' + h.name + '.'); changed = true; }
        continue;
      }
      let replies = 0;
      for (const it of items.slice(0, 2)) {
        const iname = C.ITEMS[it].name.toLowerCase();
        if (intent === 'sell') {
          // the speaker has it: AI villagers who want it make an offer
          const theirs = have(h, it); if (!theirs) continue;
          const keen = here.filter((o) => (wishes(state, o)[it] || 0) > 0 || (needs(state, o)[it] || 0) > 0);
          let made = 0;
          for (const ai of keen) {
            if (made >= 2) break;
            const want = Math.max(wishes(state, ai)[it] || 0, needs(state, ai)[it] || 0, 3);
            const n = Math.min(theirs, qtyAsked || want, want);
            const r = makeOfferFor(state, ai, h, it, n, now);
            if (r) { say(state, ai, 'I could use ' + n + ' ' + iname + '. I offered you ' + E.fmtItems(r) + ' for it: see your trade offers.'); made++; }
          }
          if (!made && keen.length) say(state, keen[0], 'I would take some ' + iname + ', but I have nothing spare to pay with right now.');
          if (keen.length) { replies++; changed = true; }
        } else {
          // the speaker wants it: AI villagers with spare make an offer
          const sellers = here.filter((o) => (surplus(state, o)[it] || 0) > 0);
          let made = 0;
          for (const ai of sellers) {
            if (made >= 2) break;
            const spare = surplus(state, ai)[it], lot = Math.max(1, Math.round(10 / Math.max(0.2, val(it))));
            const n = Math.min(spare, qtyAsked || Math.min(lot, spare));
            const r = sellOfferTo(state, ai, h, it, n, now);
            if (r) { say(state, ai, 'I have ' + n + ' ' + iname + ' spare. I offered it to you for ' + E.fmtItems(r) + ': see your trade offers.'); made++; }
          }
          if (!made && sellers.length) say(state, sellers[0], 'I have ' + iname + ' spare, but you have nothing I would take for it.');
          if (sellers.length) { replies++; changed = true; }
        }
      }
      if (!replies) { say(state, here[0], intent === 'sell' ? 'Nobody here needs ' + items.map((k) => C.ITEMS[k].name.toLowerCase()).join(' or ') + ' right now.' : 'Nobody here has ' + items.map((k) => C.ITEMS[k].name.toLowerCase()).join(' or ') + ' to spare right now.'); changed = true; }
    }
    return changed;
  }
  // AI asks a person for n of an item, paying in its spare goods at about plain value. Returns what it offered.
  function makeOfferFor(state, ai, h, it, n, now) {
    const ctx = ctxFor(state, ai.id, now), gen = GENEROUS[ai.ai.trait] || 1.05;
    const mine = Object.entries(surplus(state, ai)).filter(([k, q]) => k !== it && q > 0 && val(k) > 0 && !isTool(k)).sort((a, b) => b[1] * val(b[0]) - a[1] * val(a[0]));
    for (const [g, gHave] of mine) {
      const gq = Math.max(1, Math.round(val(it) * n * gen / val(g)));
      if (gq > gHave || val(g) * gq > val(it) * n * gen * 1.5) continue;
      if (!toBag(ctx, g, gq)) continue;
      if (ctx.act({ type: 'offerTrade', to: h.id, give: { [g]: gq }, want: { [it]: n } })) return { [g]: gq };
    }
    return null;
  }
  // AI offers a person n of its spare item, asking for something the person holds (what it wants first).
  function sellOfferTo(state, ai, h, it, n, now) {
    const ctx = ctxFor(state, ai.id, now), price = val(it) * n * (MARKUP[ai.ai.trait] || 1.1);
    const w = wishes(state, ai), home = E.inVillage(h);
    const pool = [...new Set([...Object.keys(h.inv), ...(home ? Object.keys(h.storage) : [])])].filter((k) => k !== it && val(k) > 0 && !isTool(k) && E.payGoods({ inv: { [k]: 1 } }).includes(k))
      .map((k) => [k, (h.inv[k] || 0) + (home ? h.storage[k] || 0 : 0)]).sort((a, b) => (w[b[0]] ? 1 : 0) - (w[a[0]] ? 1 : 0) || b[1] * val(b[0]) - a[1] * val(a[0]));
    for (const [g, gHave] of pool) {
      const gq = Math.max(1, Math.ceil(price / val(g)));
      if (gq > gHave || val(g) * gq > price * 1.5) continue;
      if (!toBag(ctx, it, n)) return null;
      if (ctx.act({ type: 'offerTrade', to: h.id, give: { [it]: n }, want: { [g]: gq } })) return { [g]: gq };
    }
    return null;
  }

  // ---------- the auction house ----------
  // Once the village has an auction house, each AI lists its two best spare goods there (stock comes
  // from its storage and never dips into its reserve), and buys from people's listings that it needs.
  function listAtAuction(state, ctx) {
    const p = ctx.p; if (!E.built(state, 'auction_house') || p.pos !== VILLAGE) return;
    for (const L of state.market.listings.filter((x) => x.seller === p.id)) ctx.act({ type: 'unlist', id: L.id });
    for (const of of offersOf(state, p.id).slice(0, 2)) {
      if ((p.storage[of.item] || 0) < of.n) continue;
      ctx.act({ type: 'list', item: of.item, per: of.n, priceItem: of.priceItem, priceN: of.priceN, max: of.have });
    }
  }
  function buyAtAuction(state, now) {
    if (!E.built(state, 'auction_house')) return;
    for (const L of state.market.listings.slice()) {
      const seller = state.players[L.seller]; if (!seller || seller.ai) continue;
      for (const id of state.order) {
        const p = state.players[id]; if (!p.ai || p.pos !== VILLAGE || p.banished) continue;
        const want = needs(state, p)[L.item]; if (!want) continue;
        const avail = Math.floor(E.listingStock(state, L) / L.per); if (avail < 1) break;
        const pi = L.price.item, spare = pi === 'coin' ? (p.storage.coin || 0) : Math.min(surplus(state, p)[pi] || 0, p.storage[pi] || 0);
        const lots = Math.min(avail, Math.ceil(want / L.per), Math.floor(spare / L.price.n)); if (lots < 1) continue;
        const getV = val(L.item) * L.per, payV = (pi === 'coin' ? 1 : val(pi)) * L.price.n;
        if (getV / payV < BAR(p)) continue;
        if (ctxFor(state, id, now).act({ type: 'buy', id: L.id, lots })) break;
      }
    }
  }

  // Run everything the AI villagers should do right now. Safe to call often.
  function run(state, now) {
    if (!state || !state.order.some((id) => state.players[id].ai)) return false;
    if (!state.order.some((id) => !state.players[id].ai)) return false; // wait for a person to join
    let changed = false, guard = 0;
    const snap = () => JSON.stringify([state.trades, state.offers || [], state.market.listings]);
    const before = snap();
    answerTrades(state, now);
    useBoard(state, now);
    buyAtAuction(state, now);
    if (respondChat(state, now)) changed = true;
    offerToPeople(state, now);
    if (snap() !== before) changed = true;
    // each AI takes its season turn once; if that ends the season, the next season's turns follow
    while (guard++ < 6) {
      const todo = state.order.filter((id) => { const o = state.players[id]; return o.ai && o.ai.season !== state.season; });
      if (!todo.length) break;
      const season = state.season;
      for (const id of todo) { if (state.season !== season) break; takeTurn(state, id, now); changed = true; }
      if (state.season === season) break;
    }
    return changed;
  }

  G.HV.AI = { run, takeTurn, needs, surplus, judge, offersOf, wishes, PLAN, val };
})(typeof window !== 'undefined' ? window : globalThis);
