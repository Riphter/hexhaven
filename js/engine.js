// =====================================================================
// ENGINE — pure game rules. No DOM, no storage, no clocks of its own.
//
// Multiplayer contract:
//   Engine.apply(state, action, now) mutates `state` (the caller passes a
//   copy) and returns { messages }. It throws Error('...') for illegal
//   actions. All randomness comes from state.seed + state.tick, so running
//   the same action on the same state always gives the same result. That
//   lets a Firebase transaction safely retry it later.
// =====================================================================
(function (G) {
  const C = G.HV.C;
  const E = {};

  // ---------- small utils ----------
  const key = (q, r) => q + ',' + r;
  const unkey = (k) => k.split(',').map(Number);
  const DIRS = [[1, 0], [1, -1], [0, -1], [-1, 0], [-1, 1], [0, 1]];
  const neighbors = (q, r) => DIRS.map(([dq, dr]) => [q + dq, r + dr]);
  const hexDist = (q1, r1, q2, r2) => (Math.abs(q1 - q2) + Math.abs(r1 - r2) + Math.abs(q1 + r1 - q2 - r2)) / 2;
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  const r1 = (x) => Math.round(x * 10) / 10;
  E.key = key; E.unkey = unkey; E.neighbors = neighbors; E.hexDist = hexDist;

  function hashStr(s) {
    let h = 2166136261 >>> 0;
    for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
    // final avalanche so strings that differ only in the last character still hash far apart
    h ^= h >>> 16; h = Math.imul(h, 0x85ebca6b); h ^= h >>> 13; h = Math.imul(h, 0xc2b2ae35); h ^= h >>> 16;
    return h >>> 0;
  }
  function mulberry(a) {
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  const h01 = (...parts) => hashStr(parts.join('|')) / 4294967296;
  function makeRng(seedStr) {
    const r = mulberry(hashStr(seedStr));
    r.int = (a, b) => a + Math.floor(r() * (b - a + 1));
    r.pick = (arr) => arr[Math.floor(r() * arr.length)];
    r.weighted = (pairs) => { const tot = pairs.reduce((s, p) => s + p[1], 0); let x = r() * tot; for (const p of pairs) { x -= p[1]; if (x <= 0) return p[0]; } return pairs[pairs.length - 1][0]; };
    return r;
  }

  // ---------- world generation (deterministic from seed + coords) ----------
  function vnoise(seed, salt, x, y) {
    const x0 = Math.floor(x), y0 = Math.floor(y);
    const fx = x - x0, fy = y - y0;
    const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
    const v = (i, j) => h01(seed, salt, x0 + i, y0 + j);
    const a = v(0, 0) + (v(1, 0) - v(0, 0)) * sx;
    const b = v(0, 1) + (v(1, 1) - v(0, 1)) * sx;
    return a + (b - a) * sy;
  }
  function tierAt(seed, q, r) {
    const d = hexDist(0, 0, q, r);
    if (d === 0) return 0;
    const jitter = (h01(seed, 'tier', q, r) - 0.5) * 1.6;
    return clamp(Math.floor((d + jitter) / 4), 0, 4);
  }
  // Different kinds of water never touch (a river running into a lake reads as one confusing blob):
  // where two meet, the lesser one (river < lake < sea) becomes dry land instead.
  const WATER_RANK = { river: 1, lake: 2, sea: 3 };
  function terrainAt(seed, q, r) {
    const raw = rawTerrain(seed, q, r);
    const rank = WATER_RANK[raw];
    if (!rank) return raw;
    for (const [a, b] of neighbors(q, r)) { const n = rawTerrain(seed, a, b); if (WATER_RANK[n] > rank) return landAt(seed, q, r); }
    return raw;
  }
  function landAt(seed, q, r) {
    const x = q + r / 2, y = r * 0.866;
    const e = 0.65 * vnoise(seed, 'e', x / 3.5, y / 3.5) + 0.35 * vnoise(seed, 'e2', x / 1.4, y / 1.4) + tierAt(seed, q, r) * 0.03;
    const m = 0.7 * vnoise(seed, 'm', x / 4, y / 4) + 0.3 * vnoise(seed, 'm2', x / 1.6, y / 1.6);
    if (e > 0.75) return 'mountains';
    if (e > 0.61) return 'hills';
    if (m > 0.6) return 'swamp';   // wet ground by the water
    if (m > 0.5) return 'forest';
    return 'plains';
  }
  function rawTerrain(seed, q, r) {
    const d = hexDist(0, 0, q, r);
    if (d === 0) return 'village';
    const x = q + r / 2, y = r * 0.866;
    const tier = tierAt(seed, q, r);
    let e = 0.65 * vnoise(seed, 'e', x / 3.5, y / 3.5) + 0.35 * vnoise(seed, 'e2', x / 1.4, y / 1.4) + tier * 0.03;
    const m = 0.7 * vnoise(seed, 'm', x / 4, y / 4) + 0.3 * vnoise(seed, 'm2', x / 1.6, y / 1.6);
    if (d <= 1) { return m > 0.5 ? 'forest' : 'plains'; }
    if (d === 2) e = clamp(e, 0.36, 0.62);
    // sea: big low-frequency basins, never close to the village
    const c = vnoise(seed, 'sea', x / 13, y / 13);
    if (d >= 5 && c < 0.27) return 'sea';
    if (e < 0.3) return 'lake';
    // rivers: thin winding lines where a noise field crosses its midpoint
    const rv = 0.75 * vnoise(seed, 'rv', x / 5, y / 5) + 0.25 * vnoise(seed, 'rv2', x / 2, y / 2);
    if (d >= 2 && e < 0.7 && Math.abs(rv - 0.5) < 0.03) return 'river';
    if (e > 0.75) return 'mountains';
    if (e > 0.61) return 'hills';
    if (m > 0.64 && e < 0.46) return 'swamp';
    if (m > 0.5) return 'forest';
    return 'plains';
  }
  E.terrainAt = terrainAt;
  E.makeRng = (s) => makeRng(s);

  function herbFor(seed, t, q, r) { const list = C.HERBS_BY_TERRAIN[t] || C.HERBS_BY_TERRAIN.forest; return list[Math.floor(h01(seed, 'herb', q, r) * list.length)]; }
  E.poiItem = (P) => P.herb || C.POIS[P.type].item;
  function genTile(seed, q, r) {
    const t = terrainAt(seed, q, r), tier = tierAt(seed, q, r);
    const tile = { q, r, t, tier, pois: [], piles: [] };
    if (t === 'lake' || t === 'sea' || t === 'village') return tile;
    const rng = makeRng(seed + '|poi|' + q + '|' + r);
    const d = hexDist(0, 0, q, r);
    // Water next door (or underfoot) always gives a fishing spot you can see straight away.
    const nb = neighbors(q, r).map(([a, b]) => terrainAt(seed, a, b));
    const water = t === 'river' ? 'river' : nb.includes('sea') ? 'sea' : nb.includes('lake') ? 'lake' : nb.includes('river') ? 'river' : null;
    if (water) tile.pois.push({ type: 'fishing', water });
    if (t === 'river') return tile;
    const roll = rng();
    let n = 1 + (roll < 0.6 ? 1 : 0) + (roll < 0.22 ? 1 : 0) - (water ? 1 : 0);
    const used = new Set();
    for (let i = 0; i < n; i++) {
      const pairs = [];
      for (const [id, P] of Object.entries(C.POIS)) {
        if (used.has(id) || (id === 'fishing' && water)) continue;
        if ((P.minTier || 0) > tier) continue;
        if (P.kind === 'lair' && d < 2) continue;
        let w = 0;
        if (P.weight['*']) w = P.weight['*'];
        if (P.weight[t]) w = Math.max(w, P.weight[t]);
        if (P.weight['@coast'] && nb.includes('sea')) w = Math.max(w, P.weight['@coast']);
        if (P.kind === 'lair') w += tier * 0.6;
        if (w > 0) pairs.push([id, w]);
      }
      if (!pairs.length) break;
      const id = rng.weighted(pairs);
      used.add(id);
      const P = C.POIS[id];
      if (P.kind === 'gather') {
        tile.pois.push(id === 'herbs' ? { type: id, herb: herbFor(seed, t, q, r) } : { type: id });
      } else if (P.kind === 'lair') {
        let mt = tier;
        if (tier > 0 && rng() < 0.3) mt = tier - 1;
        let opts = Object.entries(C.MONSTERS).filter(([, M]) => M.tier === mt && (M.terrain.includes('*') || M.terrain.includes(t))).map(([k]) => k);
        if (!opts.length) opts = Object.entries(C.MONSTERS).filter(([, M]) => M.tier === mt).map(([k]) => k);
        const max = rng.int(2, 4);
        tile.pois.push({ type: 'lair', monster: rng.pick(opts), count: max, max });
      } else if (P.kind === 'ruins' || P.kind === 'cache') {
        tile.pois.push({ type: id, looted: false, by: null });
      }
    }
    return tile;
  }
  function ensureTile(state, q, r) {
    const k = key(q, r);
    if (!state.tiles[k]) state.tiles[k] = genTile(state.seed, q, r);
    return state.tiles[k];
  }
  E.ensureTile = ensureTile;

  // ---------- character helpers ----------
  const levelFromXp = (xp) => { let L = 1; while (L < C.SKILL_CAP && C.xpForLevel(L + 1) <= xp) L++; return L; };
  E.levelFromXp = levelFromXp;
  E.lvl = (p, s) => levelFromXp(p.skills[s] || 0);
  E.gearStat = (p, stat) => ['weapon', 'armor', 'trinket'].reduce((s, sl) => s + ((p.gear[sl] && C.ITEMS[p.gear[sl]][stat]) || 0), 0);
  E.maxHp = (p) => 20 + 3 * E.lvl(p, 'health') + E.gearStat(p, 'hp');
  E.combatLevel = (p) => Math.floor((E.lvl(p, 'attack') + E.lvl(p, 'strength') + E.lvl(p, 'defence') + E.lvl(p, 'health')) / 4);
  // ---------- home workstations ----------
  E.canStation = (p, id) => { const T = C.STATIONS[id]; return !!T && (p.cls === T.cls || (!T.only && !!(p.licences || {})[T.cls])); };
  E.isPassive = (id) => Object.keys(C.STATIONS[id].fx).some((k) => !C.FX_PER_USE.includes(k) && !C.FX_FREE.includes(k));
  // Take 1 firewood from the bag, then home storage. Returns false if there is none.
  function burnFirewood(p) {
    if (p.inv.firewood) { addItems(p.inv, { firewood: -1 }); return true; }
    if (p.storage.firewood) { addItems(p.storage, { firewood: -1 }); return true; }
    return false;
  }
  E.firewood = (p) => (p.inv.firewood || 0) + (p.storage.firewood || 0);
  // Does crafting recipe R at home use a station bonus, and does that station need fuel?
  E.stationFor = (p, R) => Object.keys(p.stations || {}).find((id) => E.canStation(p, id) && ['craftExtra', 'craftXp'].some((k) => (C.STATIONS[id].fx[k] || {})[R.skill])) || (p.borrow && ['craftExtra', 'craftXp'].some((k) => ((C.STATIONS[p.borrow.st] || { fx: {} }).fx[k] || {})[R.skill]) ? '@borrow' : null);
  // Sum of one effect over the stations a player owns (and can still use). sub = skill for per-skill effects.
  E.fx = (p, key, sub) => {
    let n = 0;
    for (const id of Object.keys(p.stations || {})) {
      if (!E.canStation(p, id)) continue;
      if (!C.FX_PER_USE.includes(key) && !C.FX_FREE.includes(key) && !(p.lit || {})[id]) continue;
      const v = C.STATIONS[id].fx[key];
      if (v === undefined) continue;
      n += sub === undefined ? (typeof v === 'number' ? v : 0) : (v[sub] || 0);
    }
    // a workstation borrowed from a neighbour this season (crafting and training bonuses only)
    if (p.borrow && C.FX_PER_USE.includes(key) && C.STATIONS[p.borrow.st]) { const v = C.STATIONS[p.borrow.st].fx[key]; if (v !== undefined) n += sub === undefined ? (typeof v === 'number' ? v : 0) : (v[sub] || 0); }
    return n;
  };
  E.carryCap = (p) => C.BASE_CARRY + E.lvl(p, 'strength') + (p.cls === 'merchant' ? 15 : 0) + E.fx(p, 'carry') + Math.max(0, ...Object.keys(p.inv || {}).map((k) => (C.ITEMS[k] && C.ITEMS[k].carry) || 0));
  E.warmth = (p) => Math.max(0, ...Object.keys(p.inv || {}).map((k) => (C.ITEMS[k] && C.ITEMS[k].warm ? +C.ITEMS[k].warm : 0)));
  E.weight = (inv) => Math.round(Object.entries(inv).reduce((s, [k, n]) => s + C.ITEMS[k].w * n, 0) * 10) / 10;
  E.storageCap = (p) => (p.house ? C.HOUSE_STORAGE : C.SHACK_STORAGE) + E.fx(p, 'storage');
  E.seasonDef = (state) => C.SEASONS[state.season % 4];
  E.seasonName = (state) => E.seasonDef(state).name + ', year ' + (Math.floor(state.season / 4) + 1);
  E.inVillage = (p) => p.pos === '0,0';
  E.built = (state, b) => (state.village.buildings[b] || 0) > 0;
  E.knows = (state, p, k) => !!(p.known[k] || state.town.known[k]);
  E.foundPois = (state, p, k) => {
    const s = new Set([...(p.found[k] || []), ...(state.town.pois[k] || [])]);
    return [...s].sort((a, b) => a - b);
  };
  E.moveCost = (state, p, k) => {
    const t = state.tiles[k]; if (!t) return Infinity;
    const T = C.TERRAIN[t.t], S = E.seasonDef(state);
    const frozen = S.cold && T.winterMove;
    if (!T.passable && !frozen) return Infinity;
    const base = frozen ? T.winterMove : Math.max(1, T.move + (S.moveExtra || 0) + ((E.weather(state) || {}).move || 0));
    const R = C.ROADS[t.road || 0];
    return (R ? (R.cut >= 9 ? 1 : Math.max(1, base - R.cut)) : base) + (E.weight(p.inv) > E.carryCap(p) ? 2 : 0);
  };
  E.workersTotal = (state) => Math.floor(state.village.pop / 4);
  E.workersUsed = (state) => Object.values(state.players).reduce((s, p) => s + (p.hires || []).length, 0);
  E.plotsUsed = (state) => {
    const v = state.village;
    let n = 0;
    for (const [b, lv] of Object.entries(v.buildings)) if (lv > 0 && C.BUILDINGS[b] && !C.BUILDINGS[b].start) n++;
    n += Object.values(state.players).filter((p) => p.house).length;
    n += v.projects.filter((pr) => !(pr.b === 'fields' || pr.b === 'station')).length;
    return n;
  };
  E.era = (state) => state.village.buildings.town_hall || 0;
  E.eraName = (state) => C.ERAS[E.era(state)].name;
  E.plotsTotal = (state) => C.START_PLOTS + C.ERAS.slice(1, E.era(state) + 1).reduce((s, e) => s + e.plots, 0) + Math.floor(Math.max(0, state.village.pop - C.START_POPULATION) / 3);

  function addItems(inv, items, mult = 1) { for (const [k, n] of Object.entries(items)) { inv[k] = (inv[k] || 0) + n * mult; if (inv[k] <= 0) delete inv[k]; } }
  function hasItems(inv, items) { return Object.entries(items).every(([k, n]) => (inv[k] || 0) >= n); }
  E.hasItems = hasItems;
  const fmtItems = (items) => Object.entries(items).filter(([, n]) => n > 0).map(([k, n]) => n + ' ' + C.ITEMS[k].name.toLowerCase()).join(', ');
  E.fmtItems = fmtItems;

  // ---------- recipes ----------
  E.starterRecipes = (cls) => Object.fromEntries(C.RECIPES.filter((R) => (R.learn.start || []).includes(cls)).map((R) => [R.id, 1]));
  E.knowsRecipe = (p, R) => !!R.learn.everyone || !!(p.recipes || {})[R.id] || (R.learn.auto && E.lvl(p, R.skill) >= R.learn.auto);
  E.hasProfession = (p, R) => !R.prof.length || R.prof.includes(p.cls) || R.prof.some((c) => (p.licences || {})[c]);

  // ---------- new world / players ----------
  E.newWorld = function (seedStr, now) {
    const state = {
      version: 1,
      seed: String(seedStr),
      tick: 0,
      season: 0,
      seasonStartedAt: now,
      deadline: now + C.SEASON_HOURS * 3600e3,
      tiles: {},
      town: { known: {}, pois: {}, by: {} },
      market: { listings: [] },
      village: { pop: C.START_POPULATION, food: C.START_FOOD, fieldsWork: 0, stock: {}, buildings: { elder_hall: 1, market: 1, fields: 1 }, projects: [], threat: 0, deeds: 0, raidWarned: false, raidsWon: 0, raidsLost: 0 },
      board: [],
      players: {},
      order: [],
      piles: 0,
      crimes: [],
      lockJobs: [],
      trades: [], chat: [],
      mstock: { ...C.MARKET.stock },
      treasury: 0, laws: {}, proposals: [], mayor: null, trials: [],
      repairJobs: [],
      log: [],
      nextId: 1
    };
    ensureTile(state, 0, 0);
    for (const [q, r] of neighbors(0, 0)) { const t = ensureTile(state, q, r); state.town.known[key(q, r)] = 1; if (t.pois.length) state.town.pois[key(q, r)] = [0]; }
    state.town.known['0,0'] = 1;
    state.board = makeBoard(state);
    logAll(state, 'The village of Hexhaven wakes to its first ' + E.seasonName(state) + '. ' + E.seasonDef(state).note);
    return state;
  };

  function newPlayer(state, { name, color, cls }) {
    if (!name || !String(name).trim()) throw new Error('Give your character a name.');
    if (!C.CLASSES[cls]) throw new Error('Pick a class.');
    const id = 'p' + state.nextId++;
    const skills = {};
    for (const s of Object.keys(C.SKILLS)) skills[s] = 0;
    for (const s of C.CLASSES[cls].skills) skills[s] = C.xpForLevel(C.CLASS_START_LEVEL);
    if (cls === 'merchant') skills.trading = C.xpForLevel(C.TRADE_QUEST_LVL); // merchants start knowing the outpost's rough whereabouts
    const p = {
      id, name: String(name).trim().slice(0, 24), color: color || '#d4553a', cls, revealed: false,
      pos: '0,0', ap: C.AP_PER_SEASON, hp: 0, skills, inv: { bread: 2, ...(C.START_COINS ? { coin: C.START_COINS } : {}) }, recipes: E.starterRecipes(cls), licences: {}, mbuy: {}, msell: {}, mayorVote: null, gear: { weapon: null, armor: null, trinket: null },
      known: {}, found: {}, quests: [], questsDone: {}, starter: 0, done: false, renown: 0,
      camp: null, campStash: {}, storage: {}, house: false, stations: {}, lit: {}, hires: [], kills: {},
      stats: { discovered: 0, charted: 0, work: 0, deaths: 0 }, joined: state.season, kitGiven: 1, arrowsGiven: 1
    };
    addItems(p.inv, C.CLASS_KIT[cls] || {});
    for (const it of Object.keys(p.inv)) { const I = C.ITEMS[it]; if (I.slot && !p.gear[I.slot]) { p.gear[I.slot] = it; addItems(p.inv, { [it]: -1 }); } }
    p.hp = E.maxHp(p);
    state.players[id] = p;
    state.order.push(id);
    reveal(state, p, 0, 0, 1, true);
    return p;
  }

  // ---------- logging ----------
  function logAll(state, text) { state.log.push({ s: state.season, text, to: null, ...(state._eos ? { e: state._eos } : {}) }); trimLog(state); }
  function logTo(state, p, text) { state.log.push({ s: state.season, text, to: p.id, ...(state._eos ? { e: state._eos } : {}) }); trimLog(state); }
  function trimLog(state) { if (state.log.length > 500) state.log.splice(0, state.log.length - 500); }

  // ---------- XP ----------
  function addXp(state, p, skill, amount, ctx) {
    if (!amount) return;
    const mult = (C.CLASSES[p.cls].skills.includes(skill) ? C.CLASS_XP_BONUS : 1) * (state.village && state.village.trait === skill ? 1 + C.TRAIT_XP : 1);
    const before = E.lvl(p, skill);
    p.skills[skill] = Math.min(C.xpForLevel(C.SKILL_CAP), (p.skills[skill] || 0) + Math.round(amount * mult));
    const after = E.lvl(p, skill);
    if (after > before) {
      const msg = C.SKILLS[skill].name + ' is now level ' + after + '.';
      ctx.msg(msg); logTo(state, p, msg);
      if (skill === 'health') p.hp += 3 * (after - before);
      for (const R of C.RECIPES) if (R.skill === skill && R.learn.auto > before && R.learn.auto <= after && !(p.recipes || {})[R.id]) {
        const m = 'You worked out how to make ' + C.ITEMS[Object.keys(R.out)[0]].name.toLowerCase() + '.'; ctx.msg(m); logTo(state, p, m);
      }
    }
  }

  // ---------- vision ----------
  function reveal(state, p, q, r, radius, silent, ctx) {
    let found = 0;
    for (let dq = -radius; dq <= radius; dq++) for (let dr = -radius; dr <= radius; dr++) {
      if (hexDist(0, 0, dq, dr) > radius) continue;
      const a = q + dq, b = r + dr, k = key(a, b);
      ensureTile(state, a, b);
      if (!p.known[k]) {
        p.known[k] = 1;
        if (!state.town.known[k] && !silent) { found++; p.stats.discovered++; }
      }
    }
    const here = state.tiles[key(q, r)];
    if (here.pois.length) { p.found[key(q, r)] = p.found[key(q, r)] || []; if (!p.found[key(q, r)].includes(0)) p.found[key(q, r)].push(0); }
    if (found && ctx) { addXp(state, p, 'scouting', 8 * found, ctx); ctx.msg('Discovered ' + found + ' new hex' + (found > 1 ? 'es' : '') + '.'); }
  }
  const visionRadius = (p) => (E.lvl(p, 'scouting') >= 20 ? 2 : 1);
  E.visionRadius = visionRadius;

  // ---------- pathfinding over hexes you know ----------
  E.path = function (state, p, toKey) {
    if (!E.knows(state, p, toKey)) return null;
    const start = p.pos;
    const dist = { [start]: 0 }, prev = {};
    const open = [[0, start]];
    while (open.length) {
      open.sort((a, b) => a[0] - b[0]);
      const [d, k] = open.shift();
      if (k === toKey) break;
      if (d > dist[k]) continue;
      const [q, r] = unkey(k);
      for (const [a, b] of neighbors(q, r)) {
        const nk = key(a, b);
        if (!E.knows(state, p, nk)) continue;
        const c = E.moveCost(state, p, nk);
        if (!isFinite(c)) continue;
        const nd = d + c;
        if (dist[nk] === undefined || nd < dist[nk]) { dist[nk] = nd; prev[nk] = k; open.push([nd, nk]); }
      }
      if (open.length > 4000) break;
    }
    if (dist[toKey] === undefined) return null;
    const steps = [];
    let k = toKey;
    while (k !== start) { steps.unshift(k); k = prev[k]; }
    return { steps, cost: dist[toKey] };
  };

  // ---------- combat ----------
  E.accuracy = (p) => E.lvl(p, 'attack') + E.gearStat(p, 'atk');
  E.armour = (p) => E.lvl(p, 'defence') + E.gearStat(p, 'def');
  E.maxHit = (p) => 2 + Math.floor(E.lvl(p, 'strength') / 3) + E.gearStat(p, 'dmg');
  E.hitChance = (atk, def) => clamp(0.55 + (atk - def) * 0.025, 0.1, 0.95);
  E.combatStats = (p, mid) => {
    const M = C.MONSTERS[mid];
    return { M, pAtk: E.accuracy(p), pDef: E.armour(p), pMax: E.maxHit(p), hitP: E.hitChance(E.accuracy(p), M.def), hitM: clamp(0.55 + (M.atk - E.armour(p)) * 0.025, 0.08, 0.95) };
  };
  // Preview only: runs the same fight many times without touching state.
  E.simulateFight = function (p, mid, runs = 300, rand = Math.random) {
    const { M, pMax, hitP, hitM } = E.combatStats(p, mid);
    const maxHp = E.maxHp(p);
    const ri = (a, b) => a + Math.floor(rand() * (b - a + 1));
    let win = 0, dead = 0, lost = 0;
    for (let i = 0; i < runs; i++) {
      let mhp = M.hp, hp = p.hp, res = 'fled';
      for (let r = 0; r < 80; r++) {
        if (rand() < hitP) mhp -= ri(1, pMax);
        if (mhp <= 0) { res = 'win'; break; }
        if (rand() < hitM) hp -= ri(1, M.dmg);
        if (hp <= 0) { res = 'dead'; break; }
        if (hp <= maxHp * 0.25 && mhp > M.hp * 0.3) break;
      }
      if (res === 'win') { win++; lost += p.hp - hp; } else if (res === 'dead') dead++;
    }
    return { win: win / runs, dead: dead / runs, fled: (runs - win - dead) / runs, hpLost: win ? Math.round(lost / win) : null };
  };
  function fight(state, p, mid, ctx, rng) {
    const { M, pMax, hitP, hitM } = E.combatStats(p, mid);
    let mhp = M.hp, dealt = 0, taken = 0, result = null;
    const maxHp = E.maxHp(p);
    for (let round = 0; round < 80; round++) {
      if (rng() < hitP) { const d = rng.int(1, pMax); mhp -= d; dealt += d; }
      if (mhp <= 0) { result = 'win'; break; }
      if (rng() < hitM) { const d = rng.int(1, M.dmg); p.hp -= d; taken += d; }
      if (p.hp <= 0) { p.hp = 0; result = 'dead'; break; }
      if (p.hp <= maxHp * 0.25 && mhp > M.hp * 0.3) { result = 'fled'; break; }
    }
    if (!result) result = 'fled';
    if (result !== 'dead' && taken > 0 && p.hp <= maxHp * C.WOUND_AT && !p.wounded) { p.wounded = true; ctx.msg('You are wounded. Resting and the season\'s healing work at half strength until you are back to full health or use a healer\'s remedy (poultice, salve, tincture).'); }
    if (p.gear.armor && taken > 0) wearTool(state, p, p.gear.armor, ctx);
    dealt = Math.min(dealt, M.hp);
    addXp(state, p, 'attack', dealt * 1.5, ctx);
    addXp(state, p, 'strength', dealt * 1.5, ctx);
    addXp(state, p, 'defence', dealt * 1.5, ctx);
    addXp(state, p, 'health', dealt * 1, ctx);
    let loot = {};
    if (result === 'win') {
      p.kills[mid] = (p.kills[mid] || 0) + 1;
      for (const [it, [a, b]] of Object.entries(M.loot)) { const n = rng.int(a, b); if (n > 0) loot[it] = n; }
      for (const [it, ch] of Object.entries(M.rare || {})) if (rng() < ch) loot[it] = (loot[it] || 0) + 1;
      stripCoins(state, loot);
      addItems(p.inv, loot);
      ctx.msg('You beat the ' + M.name.toLowerCase() + ' (took ' + taken + ' damage).' + (Object.keys(loot).length ? ' Loot: ' + fmtItems(loot) + '.' : ''));
    } else if (result === 'fled') {
      ctx.msg('The ' + M.name.toLowerCase() + ' was too much. You got away with ' + p.hp + ' HP.');
    } else {
      die(state, p, M, ctx, rng);
      p.wounded = true;
    }
    return result;
  }

  function die(state, p, M, ctx, rng) {
    const k = p.pos;
    const tile = state.tiles[k];
    let items = { ...p.inv };
    let lost = false;
    if (!M.beast) {
      for (const it of Object.keys(items)) { const keep = Math.floor(items[it] / 2); if (keep < items[it]) lost = true; items[it] = keep; if (!items[it]) delete items[it]; }
    }
    if (Object.keys(items).length && k !== '0,0') {
      tile.piles.push({ id: 'pile' + state.nextId++, owner: p.id, items, by: M.name, season: state.season });
    }
    p.inv = {};
    p.stats.deaths++;
    p.pos = p.banished ? (p.camp || '1,0') : '0,0';
    p.hp = Math.max(1, Math.round(E.maxHp(p) * 0.3));
    const where = state.tiles[k] ? C.TERRAIN[state.tiles[k].t].name.toLowerCase() : 'wilds';
    ctx.msg('You were killed by a ' + M.name.toLowerCase() + '. You wake in the village. Your pack lies where you fell' + (lost ? ', half of it carried off.' : '.'));
    logAll(state, p.name + ' was killed by a ' + M.name.toLowerCase() + ' in the ' + where + ' (' + k + ').');
  }

  // ---------- quests ----------
  function makeBoard(state) {
    const rng = makeRng(state.seed + '|board|' + state.season);
    const pool = C.QUEST_TEMPLATES.filter((t) => (t.minSeason || 0) <= state.season && (!t.needs || E.built(state, t.needs)));
    const board = [];
    const used = new Set();
    const N = 5;
    for (let i = 0; i < N && used.size < pool.length; i++) {
      let t; do { t = rng.pick(pool); } while (used.has(t));
      used.add(t);
      const n = rng.int(t.n[0], t.n[1]);
      const reward = {};
      const rr = rng();
      if (E.coinsOn(state)) reward.coin = rng.int(2, 6);
      if (rr < 0.3) reward.bread = 1 + rng.int(0, 1); else if (rr < 0.55) reward.poultice = 1; else if (rr < 0.7) reward.leather = 2;
      board.push({ id: 'q' + state.season + '_' + i, giver: t.giver, type: t.type, item: t.item, monster: t.monster, n, skill: t.skill, xp: t.xpPer * n, reward });
    }
    return board;
  }
  E.questText = function (q) {
    if (q.text) return q.text;
    if (q.type === 'deliver') return 'Bring ' + q.n + ' ' + C.ITEMS[q.item].name.toLowerCase() + '.';
    if (q.type === 'slay') return 'Kill ' + q.n + ' ' + C.MONSTERS[q.monster].name.toLowerCase() + (q.n > 1 ? 's' : '') + '.';
    if (q.type === 'explore') return 'Discover ' + q.n + ' hexes nobody has charted.';
    if (q.type === 'chart') return 'Add ' + q.n + ' hexes to the town map.';
    if (q.type === 'work') return 'Do ' + q.n + ' shift of building work.';
    return '?';
  };
  function foodItemsIn(inv) { return Object.keys(inv).filter((k) => C.ITEMS[k].food && k !== 'berries' && k !== 'travel_ration'); }
  E.questProgress = function (state, p, q) {
    if (q.type === 'deliver') {
      if (q.item === '@food') return Math.min(q.n, foodItemsIn(p.inv).reduce((s, k) => s + p.inv[k], 0));
      return Math.min(q.n, p.inv[q.item] || 0);
    }
    if (q.type === 'slay') return Math.min(q.n, (p.kills[q.monster] || 0) - (q.base || 0));
    if (q.type === 'explore') return Math.min(q.n, p.stats.discovered - (q.base || 0));
    if (q.type === 'chart') return Math.min(q.n, p.stats.charted - (q.base || 0));
    if (q.type === 'work') return Math.min(q.n, p.stats.work - (q.base || 0));
    return 0;
  };
  function questBase(p, q) {
    if (q.type === 'slay') return p.kills[q.monster] || 0;
    if (q.type === 'explore') return p.stats.discovered;
    if (q.type === 'chart') return p.stats.charted;
    if (q.type === 'work') return p.stats.work;
    return 0;
  }

  function giveToVillage(state, item, n) {
    const I = C.ITEMS[item];
    if (I.villageFood) state.village.food += I.villageFood * n * (I.keeps && E.seasonDef(state).cold ? 1.5 : 1);
    else state.village.stock[item] = (state.village.stock[item] || 0) + n;
  }

  // ---------- actions ----------
  const A = {};
  function need(cond, msg) { if (!cond) throw new Error(msg); }
  function spend(p, n) { need(p.ap >= n, 'Not enough action points (need ' + n + ', have ' + p.ap + ').'); p.ap -= n; }
  function here(state, p) { return state.tiles[p.pos]; }
  function poiAt(state, p, idx) {
    const t = here(state, p);
    const P = t.pois[idx];
    need(P, 'Nothing there.');
    need(E.foundPois(state, p, p.pos).includes(idx), "You haven't found that yet.");
    return P;
  }

  // Add AI villagers. Each takes a trade nobody has yet (in C.AI_CLASS_ORDER), an unused colour
  // and a name. Their class is public so players can see which trades are covered.
  E.takenClasses = (state) => { const out = {}; for (const id of state.order) { const o = state.players[id]; if (o.ai || o.revealed) (out[o.cls] = out[o.cls] || []).push(id); } return out; };
  A.adminAddAI = (state, a, ctx) => {
    const n = clamp(Math.floor(a.n || 0), 0, 10 - state.order.length);
    need(n > 0, 'No room for more villagers (10 at most).');
    const rng = makeRng(state.seed + '|ai|' + state.order.length);
    const usedCls = new Set(state.order.map((id) => state.players[id].cls)), usedCol = new Set(state.order.map((id) => state.players[id].color)), usedName = new Set(state.order.map((id) => state.players[id].name));
    for (let i = 0; i < n; i++) {
      const cls = C.AI_CLASS_ORDER.find((c) => !usedCls.has(c)) || C.AI_CLASS_ORDER[i % C.AI_CLASS_ORDER.length];
      const color = C.COLORS.find((c) => !usedCol.has(c)) || C.COLORS[i % C.COLORS.length];
      const names = C.AI_NAMES.filter((x) => !usedName.has(x)); const name = names.length ? rng.pick(names) : 'Villager ' + (i + 1);
      usedCls.add(cls); usedCol.add(color); usedName.add(name);
      const p = newPlayer(state, { name, color, cls });
      p.ai = { trait: rng.pick(C.AI_TRAITS), season: -1, mem: {} };
      if (cls === 'smith') addItems(p.inv, { grinding_stone: 3 }); // an AI smith opens shop ready to do repairs
      p.revealed = true;
      logAll(state, name + ' the ' + C.CLASSES[cls].name.toLowerCase() + ' settles in the village.');
    }
  };
  A.join = (state, a, ctx) => { const p = newPlayer(state, a); ctx.playerId = p.id; p.starter_q = { ...C.STARTER_QUESTS[0], base: questBase(p, C.STARTER_QUESTS[0]) }; logAll(state, p.name + ' arrives in the village, a nobody with a bedroll and two loaves of bread.'); };

  A.move = (state, a, ctx, p, rng) => {
    need(a.to !== p.pos, 'You are already there.');
    const path = E.path(state, p, a.to);
    need(path, "You don't know a way there.");
    need(path.steps.length, 'Already there.');
    let moved = 0;
    need(!(p.banished && path.steps.includes('0,0')), 'You are banished. The village will not let you in.');
    const safe = E.protectInfo(state).set;
    for (const k of path.steps) {
      const c = E.moveCost(state, p, k);
      if (p.ap < c) { if (!moved) throw new Error('Not enough AP (need ' + c + ').'); ctx.msg('You stop: not enough AP to go further.'); break; }
      p.ap -= c; p.pos = k; moved++;
      const [q, r] = unkey(k);
      reveal(state, p, q, r, visionRadius(p), false, ctx);
      const t = state.tiles[k];
      const wb = E.seasonDef(state).beasts;
      if ((t.tier >= 1 || wb) && k !== '0,0' && k !== p.camp && !safe.has(k) && !t.outpost) {
        const chance = (t.tier >= 1 ? 0.06 * t.tier * (wb ? C.WINTER_BEASTS.ambushMult : 1) : C.WINTER_BEASTS.ambushSafe) * (p.cls === 'rogue' ? 0.5 : 1) * ((E.weather(state) || {}).ambush || 1) * (C.ROADS[t.road || 0] && C.ROADS[t.road].ambush !== undefined ? C.ROADS[t.road].ambush : 1) * (E.weight(p.inv) > 25 && t.tier >= 1 ? C.OUTPOST.ambushCarry : 1);
        if (rng() < chance) {
          let opts = Object.entries(C.MONSTERS).filter(([, M]) => (t.tier === 0 ? M.tier === 0 && M.beast : M.tier === t.tier - 1 || M.tier === t.tier)).filter(([, M]) => M.terrain.includes('*') || M.terrain.includes(t.t)).map(([id]) => id);
          if (wb && t.tier >= 1 && opts.some((id) => C.MONSTERS[id].beast)) opts = opts.concat(opts.filter((id) => C.MONSTERS[id].beast)); // beasts are out in force
          if (opts.length) {
            const mid = rng.pick(opts);
            ctx.msg(wb && C.MONSTERS[mid].beast ? 'A starving ' + C.MONSTERS[mid].name.toLowerCase() + ' comes at you out of the snow!' : 'Ambush! A ' + C.MONSTERS[mid].name.toLowerCase() + ' attacks on the road.');
            const res = fight(state, p, mid, ctx, rng);
            if (res !== 'win') break;
          }
        }
      }
    }
  };

  E.fieldsCap = (state) => (state.village.buildings.fields || 0) * 12;
  E.FOOD_PER_FIELD_WORK = 2;
  E.searchChance = (p) => Math.min(0.98, 0.55 + E.lvl(p, 'scouting') / 100);
  E.workPower = (p) => r1((1 + E.lvl(p, 'construction') / 10) * (p.cls === 'woodsman' ? 1.25 : 1) * (1 + E.fx(p, 'work')) * (E.hasPerk(p, 'construction', 'builder') ? 1.25 : 1) * (E.hasPerk(p, 'construction', 'architect') ? 1.25 : 1));
  E.fieldPower = (p) => r1((1 + E.lvl(p, 'farming') / 10) * (p.cls === 'farmer' ? 1.25 : 1) * (1 + E.fx(p, 'fields')));
  A.search = (state, a, ctx, p, rng) => {
    const t = here(state, p);
    need(t.t !== 'village', 'You know every corner of the village.');
    spend(p, 3);
    addXp(state, p, 'scouting', 10, ctx);
    const known = new Set(E.foundPois(state, p, p.pos));
    const hidden = t.pois.map((_, i) => i).filter((i) => !known.has(i));
    if (!hidden.length) { ctx.msg('You search everywhere. Nothing more to find here.'); return; }
    const chance = E.searchChance(p);
    if (rng() < chance) {
      const i = hidden[0];
      (p.found[p.pos] = p.found[p.pos] || []).push(i);
      ctx.msg('You found: ' + poiName(t.pois[i]) + '.');
      addXp(state, p, 'scouting', 10, ctx);
    } else ctx.msg('You search for a while but find nothing new. There may be more here.');
  };
  function poiName(P) {
    if (P.type === 'lair') return C.MONSTERS[P.monster].name + ' lair';
    if (P.type === 'fishing' && P.water) return { lake: 'Lakeshore fishing', river: 'River fishing', sea: 'Coastal fishing' }[P.water];
    return C.POIS[P.type].name;
  }
  E.poiName = poiName;

  // Yield breakdown for one gather action (before the 40% lucky +1).
  E.gatherYield = function (state, p, type, k, poi) {
    const D = C.POIS[type], S = E.seasonDef(state), L = E.lvl(p, D.skill);
    let tool = 0;
    for (const it of Object.keys(p.inv)) { const I = C.ITEMS[it]; if (I.tool === D.skill) tool = Math.max(tool, I.bonus); }
    const parts = { base: 1, skill: Math.max(0, Math.floor((L - D.lvl) / 12)), tool, season: S.mods[D.skill] || 0, spot: (D.yieldBonus || 0) + (poi && poi.water === 'sea' ? 1 : 0), lodge: (D.skill === 'hunting' && E.built(state, 'hunters_lodge')) || (D.skill === 'woodcutting' && E.built(state, 'lumber_camp')) ? 1 : 0, home: E.fx(p, 'yield', D.skill), camp: k && p.camp === k ? 1 : 0, weather: ((E.weather(state) || {}).yield || {})[D.skill] || 0, perk: E.hasPerk(p, D.skill, 'bounty') ? 1 : 0 };
    const base = Object.values(parts).reduce((a, b) => a + b, 0);
    return { base, parts, camp: !!parts.camp };
  };
 E.TOOL_SKILLS = { woodcutting: 'an axe', mining: 'a pickaxe', fishing: 'a fishing rod', hunting: 'a bow' };
  E.bestTool = (p, skill) => Object.keys(p.inv).filter((it) => C.ITEMS[it].tool === skill).sort((a, b) => (C.ITEMS[b].bonus - C.ITEMS[a].bonus) || ((C.ITEMS[a].crude ? 1 : 0) - (C.ITEMS[b].crude ? 1 : 0)))[0] || null;
  E.CRUDE_SUCCESS = 0.65; // a crude tool works about two times in three
  // Worn tools kept in storage (or the camp stash) keep their wear: a list of wear values per item,
  // one per worn unit; the rest of the stored units are fresh. The bag tracks one wear per item (the one in use).
  const wearList = (p, where) => { const key = where === 'camp' ? 'campWear' : 'storeWear'; p[key] = p[key] || {}; return p[key]; };
  E.storedWear = (p, it, where) => ((p[where === 'camp' ? 'campWear' : 'storeWear'] || {})[it] || []);
  function putWorn(p, it, wear, where) { if (!wear || !C.ITEMS[it] || !C.ITEMS[it].dur) return; const L = wearList(p, where); (L[it] = L[it] || []).push(wear); }
  // n units leave a store: fresh ones first; returns the wear values of the worn ones that left
  function takeWorn(p, it, n, storeCount, where) {
    const L = wearList(p, where), list = L[it] || []; const fresh = Math.max(0, storeCount - list.length);
    const out = n > fresh ? list.splice(0, n - fresh) : [];
    if (!list.length) delete L[it];
    return out;
  }
  E.toolLeft = (p, it) => (C.ITEMS[it].dur ? C.ITEMS[it].dur - ((p.wear || {})[it] || 0) : null);
  E.wearTool = (...a) => wearTool(...a);
  function wearTool(state, p, it, ctx) {
    const I = C.ITEMS[it]; if (!I || !I.dur) return;
    p.wear = p.wear || {};
    p.wear[it] = (p.wear[it] || 0) + 1;
    if (p.wear[it] >= I.dur) {
      if (I.slot && p.gear[I.slot] === it && !p.inv[it]) { p.gear[I.slot] = null; addItems(p.inv, { [it + '_broken']: 1 }); p.hp = Math.min(p.hp, E.maxHp(p)); }
      else addItems(p.inv, { [it]: -1, [it + '_broken']: 1 });
      p.wear[it] = 0;
      ctx.msg('Your ' + I.name.toLowerCase() + ' broke! Tap Repair on it in your bag: a smith or the market can fix it.');
      logTo(state, p, 'Your ' + I.name.toLowerCase() + ' broke.');
    }
  }
  // Is this spot's plant in season? (animals, wood, stone and fish always are)
  E.growsNow = (state, P) => { const D = C.POIS[P.type]; if (!D || !D.herb) return true; const it = P.type === 'herbs' ? P.herb : D.item, g = C.GROWS[it]; return !g || g.includes(state.season % 4); };
  E.growSeasonsText = (it) => { const g = C.GROWS[it]; return g ? g.map((i) => C.SEASONS[i].name.toLowerCase()).join(' and ') : ''; };
  E.gatherChance = (p, skill) => { const t = E.bestTool(p, skill); if (!(t && C.ITEMS[t].crude)) return 1; return skill === 'hunting' && p.inv.fletched_arrow ? 0.85 : E.CRUDE_SUCCESS; };
  E.arrowFor = (p) => (p.inv.fletched_arrow ? 'fletched_arrow' : Object.keys(p.inv).find((it) => C.ITEMS[it].arrow)) || null;
  E.hasTool = (p, skill) => !E.TOOL_SKILLS[skill] || Object.keys(p.inv).some((it) => C.ITEMS[it].tool === skill);
  E.campOwner = (state, k) => Object.values(state.players).find((o) => o.camp === k) || null;

  A.gather = (state, a, ctx, p, rng) => {
    const P = poiAt(state, p, a.poi);
    const D = C.POIS[P.type];
    need(D.kind === 'gather', "You can't gather that.");
    const S = E.seasonDef(state);
    need(E.growsNow(state, P), 'Nothing to pick: ' + C.ITEMS[P.type === 'herbs' ? P.herb : D.item].name.toLowerCase() + ' grows in ' + E.growSeasonsText(P.type === 'herbs' ? P.herb : D.item) + '.');
    need(E.lvl(p, D.skill) >= D.lvl, 'Needs ' + C.SKILLS[D.skill].name + ' level ' + D.lvl + '.');
    need(E.hasTool(p, D.skill), 'You need ' + E.TOOL_SKILLS[D.skill] + ' in your bag. Buy one at the village market or from another player, or make a crude one.');
    const arrow = D.skill === 'hunting' ? E.arrowFor(p) : null;
    const chance = E.gatherChance(p, D.skill); // decided before the arrow is used up
    need(D.skill !== 'hunting' || arrow, 'You are out of arrows. Make crude arrows from wood, or buy some at the market.');
    if (D.skill === 'hunting' && state.laws.hunting_limit && state.tiles[p.pos].tier === 0) { need((p.hunts || 0) < 8, 'The village law limits hunting in the safe lands to 8 tries a season.'); p.hunts = (p.hunts || 0) + 1; }
    need(E.weight(p.inv) < E.carryCap(p), 'Your pack is full. Drop or store something first.');
    state.tiles[p.pos].use = (state.tiles[p.pos].use || 0) + 1; // busy spots are the ones the village protects first
    gbump(p, 'gather'); act(state, D.skill);
    spend(p, E.gatherAp(p, D.skill));
    if (arrow) addItems(p.inv, { [arrow]: -1 });
    const usedTool = E.bestTool(p, D.skill);
    if (usedTool && !(E.hasPerk(p, D.skill, 'careful') && rng() < 0.5)) wearTool(state, p, usedTool, ctx);
    if (rng() >= chance) {
      addXp(state, p, D.skill, Math.round(D.xp / 4), ctx);
      ctx.msg({ woodcutting: 'Your crude axe glances off the trunk.', mining: 'Your crude pick barely chips the rock.', fishing: 'Nothing bites on your crude rod.', hunting: 'Your arrow goes wide.' }[D.skill] || 'You come away with nothing.');
      return;
    }
    const y = E.gatherYield(state, p, P.type, p.pos, P);
    let n = y.base;
    if (rng() < 0.4) n++;
    if (p.cls === 'fisherman' && D.skill === 'fishing' && rng() < 0.3) n++;
    if (D.skill === 'fishing' && rng() < E.fx(p, 'fishChance')) n++;
    n = Math.max(1, n);
    if (E.hasPerk(p, D.skill, 'double') && rng() < 0.2) n *= 2;
    const got = { [E.poiItem(P)]: n };
    for (const [it, ch] of Object.entries(D.extra || {})) { let m = 0; for (let i = 0; i < n; i++) if (rng() < ch) m++; if (p.cls === 'hunter' && (it === 'hide' || it === 'small_skin') && rng() < 0.3) m++; if (m) got[it] = m; }
    if (D.skill === 'fishing' && E.coinsOn(state) && rng() < C.PURSE_CHANCE) { const c = rng.int(2, 8); got.coin = c; ctx.msg('Your line snags a sunken purse with ' + c + ' coins!'); }
    addItems(p.inv, got);
    addXp(state, p, D.skill, D.xp * n * (y.camp ? 1.1 : 1) * (1 + E.fx(p, 'gatherXp', D.skill)) * (E.hasPerk(p, D.skill, 'keen') ? 1.25 : 1), ctx);
    ctx.msg('Gathered ' + fmtItems(got) + '.' + (y.camp ? ' (camp bonus)' : ''));
  };

  A.fight = (state, a, ctx, p, rng) => {
    const P = poiAt(state, p, a.poi);
    need(P.type === 'lair', 'Nothing to fight there.');
    need(P.count > 0, 'The lair is empty for now. More will come next season.');
    need(p.hp > E.maxHp(p) * 0.25, 'You are too hurt to fight. Rest or heal first.');
    spend(p, 4);
    const res = fight(state, p, P.monster, ctx, rng);
    if (res === 'win') {
      P.count--;
      if (P.count === 0) {
        const tier = state.tiles[p.pos] ? state.tiles[p.pos].tier : 0;
        ctx.msg('The lair is cleared for this season.');
        // the village pays a bounty in bread for lairs near home, while its stores allow
        const [q, r] = unkey(p.pos), v = state.village, border = E.protectInfo(state).border.has(p.pos);
        const b = C.BOUNTY[Math.min(tier, C.BOUNTY.length - 1)] + (border ? C.PROTECT.borderBounty : 0);
        // once a year per lair: it takes a year for a cleared lair to trouble the village again. Lairs on the
        // edge of the protected land pay extra: the village wants its frontier pushed back.
        if ((border || hexDist(0, 0, q, r) <= C.BOUNTY_RANGE) && !(P.bountyAt > state.season - 4) && v.food - b * 3 >= v.pop * 2) { P.bountyAt = state.season; v.food -= b * 3; addItems(p.inv, { bread: b }); p.renown += border ? 1 : 0.5; ctx.msg('The Elder pays a bounty of ' + b + ' bread for clearing it' + (border ? ', with extra for pushing back the frontier.' : '.')); }
        if (tier >= 2) { state.village.deeds += tier - 1; ctx.msg('Something out in the wilds has noticed.'); }
        p.renown += 1;
      }
    }
  };

  A.ruins = (state, a, ctx, p, rng) => {
    const P = poiAt(state, p, a.poi);
    need(P.type === 'ruins', 'Those are not ruins.');
    need(!P.looted, 'Someone already picked these ruins clean' + (P.by ? ' (' + (state.players[P.by] ? 'you can see fresh tracks' : '') + ')' : '') + '.');
    spend(p, 3);
    const tier = here(state, p).tier;
    const loot = {};
    for (const [it, [lo, hi]] of Object.entries(C.RUINS_LOOT[tier])) { const n = rng.int(lo, hi); if (n) loot[it] = n; }
    if (rng() < 0.35) {
      const opts = C.RECIPES.filter((R) => R.lvl <= 8 + tier * 8 && !(p.recipes || {})[R.id]);
      if (opts.length) { const R = rng.pick(opts); loot['scroll_' + R.id] = 1; }
    }
    if (rng() < 0.4) loot.locked_box = 1;
    stripCoins(state, loot);
    P.looted = true; P.by = p.id;
    addItems(p.inv, loot);
    addXp(state, p, 'scouting', 30 + tier * 20, ctx);
    p.renown += 1;
    ctx.msg('You search the ruins and find ' + (Object.keys(loot).length ? fmtItems(loot) : 'only dust') + '.');
  };

  A.cache = (state, a, ctx, p, rng) => {
    const P = poiAt(state, p, a.poi);
    need(C.POIS[P.type].kind === 'cache', 'Nothing to open there.');
    need(!P.looted, 'Someone has already emptied it.');
    spend(p, 3);
    const tier = here(state, p).tier, loot = { coin: rng.int(3, 8) + tier * 3 };
    if (P.type === 'wreck' || rng() < 0.6) loot.locked_box = 1;
    if (P.type === 'wreck') { const extra = rng.pick(['leather', 'copper_bar', 'cooked_meat', 'crude_arrow']); loot[extra] = (extra === 'crude_arrow' ? 10 : 2); }
    stripCoins(state, loot);
    if (!Object.keys(loot).length) loot.leather = 1;
    P.looted = true; P.by = p.id;
    addItems(p.inv, loot);
    addXp(state, p, 'scouting', 25 + tier * 15, ctx);
    ctx.msg((P.type === 'wreck' ? 'You pick through the wreck and find ' : 'You pry open the cache and find ') + fmtItems(loot) + '.');
  };

  A.pickup = (state, a, ctx, p) => {
    const t = here(state, p);
    const i = t.piles.findIndex((x) => x.id === a.pile);
    need(i >= 0, 'Nothing lies there anymore.');
    spend(p, 1);
    const pile = t.piles[i];
    addItems(p.inv, pile.items);
    t.piles.splice(i, 1);
    if (pile.owner && pile.owner !== p.id && state.players[pile.owner]) {
      state.crimes.push({ type: 'took_belongings', by: p.id, from: pile.owner, at: p.pos, season: state.season });
      ctx.msg('You took ' + state.players[pile.owner].name + "'s belongings: " + fmtItems(pile.items) + '.');
      logTo(state, state.players[pile.owner], 'When you came back for your pack near ' + p.pos + ', it was gone.');
    } else ctx.msg('Picked up ' + fmtItems(pile.items) + '.');
  };

  A.drop = (state, a, ctx, p) => {
    const n = Math.floor(a.n || 0);
    need(n > 0 && (p.inv[a.item] || 0) >= n, "You don't have that many.");
    need(!E.inVillage(p), 'Store things in your home instead.');
    addItems(p.inv, { [a.item]: -n });
    const t = here(state, p);
    const mine = t.piles.find((x) => x.owner === p.id && x.by === 'dropped');
    if (mine) addItems(mine.items, { [a.item]: n });
    else t.piles.push({ id: 'pile' + state.nextId++, owner: p.id, items: { [a.item]: n }, by: 'dropped', season: state.season });
    ctx.msg('Dropped ' + n + ' ' + C.ITEMS[a.item].name.toLowerCase() + '.');
  };

  A.rest = (state, a, ctx, p) => {
    const max = E.maxHp(p);
    need(p.hp < max, 'You are already at full health.');
    spend(p, 2);
    let pct = 0.1;
    if (E.inVillage(p)) pct = p.house ? 0.4 : 0.2;
    if (E.inVillage(p) && E.built(state, 'infirmary')) pct += 0.1;
    if (p.camp === p.pos) pct = 0.3;
    if (p.cls === 'healer') pct += 0.05;
    if (E.inVillage(p)) pct += E.fx(p, 'rest');
    if (p.restBoost) { pct *= 2; p.restBoost = false; }
    if (p.wounded) pct /= 2;
    const h = Math.max(1, Math.round(max * pct));
    p.hp = Math.min(max, p.hp + h);
    if (p.hp >= max) p.wounded = false;
    ctx.msg('You rest and recover ' + h + ' HP.');
  };

  A.eat = (state, a, ctx, p) => {
    const I = C.ITEMS[a.item];
    if (p.sick && C.SICKNESS.cures[a.item] && (p.inv[a.item] || 0) > 0) { addItems(p.inv, { [a.item]: -1 }); p.sick = 0; if (I.heal) p.hp = Math.min(E.maxHp(p), p.hp + I.heal); ctx.msg('The remedy works: the sickness has left you.'); return; }
    need(I && (I.food || I.heal || I.effect), "You can't eat that.");
    need((p.inv[a.item] || 0) > 0, "You don't have any.");
    const max = E.maxHp(p);
    if (I.effect) {
      if (I.effect === 'ap') { need(p.tonicSeason !== state.season, 'Only one tonic works per season.'); p.tonicSeason = state.season; p.ap += 5; }
      if (I.effect === 'feast') { need(p.feastSeason !== state.season, 'Only one feast works per season.'); p.feastSeason = state.season; p.ap += 5; }
      if (I.effect === 'rest') { need(!p.restBoost, 'You are already calm; your next rest is doubled.'); p.restBoost = true; }
      if (I.effect === 'hunger') { need((p.hunger || 0) > 0 || p.hp < max, 'You are neither hungry nor hurt.'); if (p.hunger) p.hunger--; }
      let backAp = false;
      if (I.effect === 'chill') { need(p.chill > 0 || p.chillSeason === state.season || p.hp < max, 'You have no chill and no wounds to treat.'); if (p.chillSeason === state.season) { p.ap += C.CHILL_AP; backAp = true; } p.chill = 0; p.chillSeason = null; }
      if (I.effect === 'warm') { need(E.seasonDef(state).cold, 'The balm only matters in winter.'); need(p.warmSeason !== state.season, 'You are already rubbed with balm this season.'); p.warmSeason = state.season; }
      addItems(p.inv, { [a.item]: -1 });
      if (I.heal) p.wounded = false;
      if (I.heal) p.hp = Math.min(max, p.hp + I.heal + Math.floor(E.lvl(p, 'healing') / 2));
      else if (I.food) p.hp = Math.min(max, p.hp + I.food);
      ctx.msg({ ap: 'The tonic stings, then fills you with energy: +5 AP.', rest: 'A calm settles over you. Your next rest heals twice as much.', hunger: 'The syrup settles your stomach. One season of hunger eased.', feast: 'A proper feast. You feel ready for anything: +5 AP.', chill: 'The fever breaks. Your chill is gone' + (backAp ? ' and its ' + C.CHILL_AP + ' AP are back.' : '.'), warm: 'The balm burns pleasantly. You will sleep warm tonight, wherever you are.' }[I.effect]);
      return;
    }
    need(p.hp < max, 'You are already at full health.');
    addItems(p.inv, { [a.item]: -1 });
    let h = I.food || I.heal;
    if (I.heal) { h += Math.floor(E.lvl(p, 'healing') / 2); addXp(state, p, 'healing', 6, ctx); }
    p.hp = Math.min(max, p.hp + h);
    const treated = I.heal && p.wounded; if (I.heal) p.wounded = false;
    ctx.msg('You use the ' + I.name.toLowerCase() + ' and recover ' + h + ' HP.' + (treated ? ' Your wound is dressed and heals normally again.' : ''));
  };

  function whereOk(state, p, where) {
    if (where === 'any') return true;
    if (where === 'fire') return E.inVillage(p) || p.camp === p.pos;
    return E.inVillage(p) && E.built(state, where);
  }
  E.whereOk = whereOk;
  A.craft = (state, a, ctx, p, rng) => {
    const R = C.RECIPES.find((r) => r.id === a.recipe);
    need(R, 'Unknown recipe.');
    need(E.hasProfession(p, R), 'Only a ' + R.prof.map((c) => C.CLASSES[c].name.toLowerCase()).join(' or ') + ' can make that. (Profession licences will be sold at the town hall later.)');
    need(E.knowsRecipe(p, R), "You don't know that recipe yet.");
    need(!R.tool || (p.inv[R.tool] || 0) > 0, 'You need a ' + (R.tool ? C.ITEMS[R.tool].name.toLowerCase() : '') + ' in your bag for this.');
    need(E.lvl(p, R.skill) >= R.lvl, 'Needs ' + C.SKILLS[R.skill].name + ' level ' + R.lvl + '.');
    if (!whereOk(state, p, R.where)) throw new Error(R.where === 'fire' ? 'You need a fire: the village hearth or your camp.' : 'You need the ' + C.BUILDINGS[R.where].name.toLowerCase() + ' in the village.');
    const times = clamp(Math.floor(a.times || 1), 1, 20);
    let made = 0, bonus = 0, cold = false;
    const st = E.inVillage(p) ? E.stationFor(p, R) : null;
    for (let i = 0; i < times; i++) {
      const apC = E.hasPerk(p, R.skill, 'quick') ? Math.max(1, (R.ap || 1) - 1) : R.ap || 1;
      if (!hasItems(p.inv, R.in) || p.ap < apC || (R.tool && !p.inv[R.tool])) break;
      p.ap -= apC;
      let input = R.in;
      if (E.hasPerk(p, R.skill, 'thrifty') && rng() < 0.15) input = {};
      if (p.cls === 'smith' && R.skill === 'smithing' && R.id.endsWith('_bar') && rng() < 0.2) input = {};
      addItems(p.inv, input, -1);
      addItems(p.inv, R.out);
      if (R.tool) wearTool(state, p, R.tool, ctx);
      if (p.cls === 'cook' && R.skill === 'cooking' && rng() < 0.2) addItems(p.inv, R.out);
      if (E.hasPerk(p, R.skill, 'extra') && rng() < 0.15) addItems(p.inv, R.out);
      if (E.hasPerk(p, R.skill, 'bulk') && rng() < 0.25) addItems(p.inv, { [Object.keys(R.out)[0]]: 1 });
      let home = !!st;
      if (home && st !== '@borrow' && !burnFirewood(p)) { home = false; cold = true; }
      if (home && rng() < E.fx(p, 'craftExtra', R.skill)) { addItems(p.inv, R.out); bonus++; }
      addXp(state, p, R.skill, R.xp * (home ? 1 + E.fx(p, 'craftXp', R.skill) : 1), ctx);
      act(state, R.skill);
      made++;
    }
    need(made > 0, p.ap < (R.ap || 1) ? 'Not enough AP (needs ' + (R.ap || 1) + ').' : 'Missing materials: needs ' + fmtItems(R.in) + '.');
    ctx.msg('Made ' + made + ' × ' + C.ITEMS[Object.keys(R.out)[0]].name.toLowerCase() + '.' + (bonus ? ' Your workstation gave ' + bonus + ' extra.' : '') + (cold ? ' No firewood, so your ' + C.STATIONS[st].name.toLowerCase() + ' gave no bonus' + (made > 1 ? ' for some of it' : '') + '.' : ''));
  };

  A.equip = (state, a, ctx, p) => {
    const I = C.ITEMS[a.item];
    need(I && I.slot, "You can't equip that.");
    need((p.inv[a.item] || 0) > 0, "You don't have it.");
    for (const [s, l] of Object.entries(I.req || {})) need(E.lvl(p, s) >= l, 'Needs ' + C.SKILLS[s].name + ' level ' + l + '.');
    const old = p.gear[I.slot];
    if (old) addItems(p.inv, { [old]: 1 });
    addItems(p.inv, { [a.item]: -1 });
    p.gear[I.slot] = a.item;
    p.hp = Math.min(p.hp, E.maxHp(p));
  };
  A.unequip = (state, a, ctx, p) => {
    const it = p.gear[a.slot]; need(it, 'Nothing there.');
    addItems(p.inv, { [it]: 1 }); p.gear[a.slot] = null; p.hp = Math.min(p.hp, E.maxHp(p));
  };

  A.pitch = (state, a, ctx, p) => {
    need((p.inv.tent || 0) > 0, 'You need a tent.');
    need(!E.inVillage(p), 'No need to camp in the village.');
    need(!p.camp, 'You already have a camp. Pack it up first.');
    const other = E.campOwner(state, p.pos);
    need(!other, other ? other.name + ' already has a camp on this hex.' : '');
    spend(p, 1);
    addItems(p.inv, { tent: -1 });
    p.camp = p.pos;
    ctx.msg('You pitch camp and claim this hex. You gather +1 here, cook, rest better, stash things and sleep safely in winter.');
    logAll(state, p.name + ' set up camp at ' + p.pos + '.');
  };
  A.packup = (state, a, ctx, p) => {
    need(p.camp === p.pos, 'Your camp is not here.');
    spend(p, 1);
    addItems(p.inv, { tent: 1 }); addItems(p.inv, p.campStash); p.campStash = {}; p.camp = null;
    ctx.msg('You pack up your camp.');
  };

  A.stash = (state, a, ctx, p) => {
    let store, cap;
    if (E.inVillage(p)) { store = p.storage; cap = E.storageCap(p); }
    else if (p.camp === p.pos) { store = p.campStash; cap = C.CAMP_STORAGE; }
    else throw new Error('You can only store things at home or at your camp.');
    const n = Math.floor(a.n || 0);
    need(n > 0, 'How many?');
    const where = store === p.storage ? 'storage' : 'camp', it = a.item;
    if (a.dir === 'in') {
      need((p.inv[it] || 0) >= n, "You don't have that many.");
      need(E.weight(store) + C.ITEMS[it].w * n <= cap, 'Not enough room (' + cap + ' weight max).');
      // the worn one in use goes with them only when the bag is emptied of it (and it is not worn as gear)
      const worn = (p.wear || {})[it] || 0, inGear = Object.values(p.gear || {}).includes(it);
      if (worn && n >= p.inv[it] && !inGear) { putWorn(p, it, worn, where); delete p.wear[it]; }
      addItems(p.inv, { [it]: -n }); addItems(store, { [it]: n });
    } else {
      need((store[it] || 0) >= n, 'Not that many stored.');
      const worn = takeWorn(p, it, n, store[it] || 0, where);
      addItems(store, { [it]: -n }); addItems(p.inv, { [it]: n });
      if (worn.length) { p.wear = p.wear || {}; p.wear[it] = Math.max(p.wear[it] || 0, ...worn); }
    }
  };

  A.donate = (state, a, ctx, p) => {
    need(E.inVillage(p), 'You must be in the village.');
    const n = Math.floor(a.n || 0);
    need(n > 0 && (p.inv[a.item] || 0) >= n, "You don't have that many.");
    addItems(p.inv, { [a.item]: -n });
    giveToVillage(state, a.item, n);
    const I = C.ITEMS[a.item];
    if (I.villageFood) { const g = (state.village.gave = state.village.gave || {}); g[p.id] = (g[p.id] || 0) + I.villageFood * n; }
    if ((I.villageFood && I.villageFood * n >= 6) || (a.item === 'firewood' && n >= 12)) p.renown += 1;
    ctx.msg('You give ' + n + ' ' + I.name.toLowerCase() + (I.villageFood ? ' to the village food stores.' : ' to the village stockpile.'));
  };

  A.startProject = (state, a, ctx, p) => {
    need(E.inVillage(p), 'You must be in the village.');
    const v = state.village;
    if (a.b === 'town_hall') {
      const next = C.ERAS[E.era(state) + 1];
      need(next, 'The town hall cannot grow any further.');
      need(!v.projects.some((x) => x.b === 'town_hall'), 'The town hall upgrade is already under way.');
      need(v.pop >= next.pop, 'Becoming a ' + next.name + ' needs ' + next.pop + ' people (you have ' + v.pop + ').');
      v.projects.push({ id: 'pr' + state.nextId++, b: 'town_hall', owner: null, need: { ...next.cost }, have: {}, work: 0, workNeed: next.work, by: p.id });
      ctx.msg('You call the village together to raise a bigger town hall.');
      logAll(state, p.name + ' started the town hall upgrade: from ' + E.eraName(state) + ' to ' + next.name + '.');
      return;
    }
    const B = C.BUILDINGS[a.b]; need(B && B.cost, 'Unknown building.');
    const needEra = C.BUILDING_ERA[a.b] || 0;
    need(E.era(state) >= needEra, 'Needs a ' + C.ERAS[needEra].name + ' first: upgrade the town hall.');
    if (a.b === 'house') { need(!p.house, 'You already have a house.'); need(p.renown >= C.RENOWN.house, 'The village grants building land to people it knows. You need ' + C.RENOWN.house + ' renown (you have ' + Math.floor(p.renown) + '): help build, finish quests or give food.'); need(!v.projects.some((x) => x.b === 'house' && x.owner === p.id), 'Your house is already being built.'); }
    else {
      const lv = v.buildings[a.b] || 0;
      need(lv < (B.levels || 1), B.levels ? 'Fields are at their largest.' : 'Already built.');
      need(!v.projects.some((x) => x.b === a.b), 'Already being built.');
    }
    need(v.projects.filter((x) => !x.owner).length < 3 || a.b === 'house', 'The village can only manage 3 building projects at once.');
    if (a.b !== 'fields') need(E.plotsUsed(state) < E.plotsTotal(state), 'No free building plots. The village needs to grow first.');
    const pr = { id: 'pr' + state.nextId++, b: a.b, owner: B.public ? null : p.id, need: { ...B.cost }, have: {}, work: 0, workNeed: B.work, by: p.id };
    v.projects.push(pr);
    ctx.msg('You mark out the ground for a new ' + B.name.toLowerCase() + '.');
    logAll(state, p.name + ' started a project: ' + (B.public ? B.name : p.name + "'s house") + '.');
  };

  A.buildStation = (state, a, ctx, p) => {
    const T = C.STATIONS[a.st]; need(T, 'Unknown workstation.');
    need(E.inVillage(p), 'Your house is in the village.');
    need(p.house, 'Build your house first. Workstations go inside it.');
    need(E.canStation(p, a.st), 'Only a ' + C.CLASSES[T.cls].name.toLowerCase() + ' knows how to set that up.');
    need(E.era(state) >= T.era, 'Needs a ' + C.ERAS[T.era].name + ' first.');
    need(!(a.st in (p.stations || {})), 'You already have one.');
    const v = state.village;
    need(!v.projects.some((x) => x.b === 'station' && x.st === a.st && x.owner === p.id), 'It is already being built.');
    v.projects.push({ id: 'pr' + state.nextId++, b: 'station', st: a.st, owner: p.id, need: { ...T.cost }, have: {}, work: 0, workNeed: T.work, by: p.id });
    ctx.msg('You clear a corner of your house for a ' + T.name.toLowerCase() + '.');
  };

  A.contribute = (state, a, ctx, p) => {
    need(E.inVillage(p), 'You must be in the village.');
    const pr = state.village.projects.find((x) => x.id === a.project); need(pr, 'No such project.');
    const still = (pr.need[a.item] || 0) - (pr.have[a.item] || 0);
    need(still > 0, 'That is not needed anymore.');
    const src = a.from === 'stock' ? state.village.stock : a.from === 'storage' ? p.storage : p.inv;
    need(a.from !== 'stock' || !pr.owner, 'The village stockpile only goes to village buildings.');
    const n = Math.min(still, Math.floor(a.n || still), src[a.item] || 0);
    need(n > 0, a.from === 'stock' ? 'The stockpile has none.' : a.from === 'storage' ? 'Your storage has none.' : "You don't have any in your bag.");
    addItems(src, { [a.item]: -n });
    pr.have[a.item] = (pr.have[a.item] || 0) + n;
    if (a.from !== 'stock' && !pr.owner) { addXp(state, p, 'construction', n * 2, ctx); p.renown += (C.VALUES[a.item] || 0) * n * C.RENOWN.matPer; }
    // crafted goods for a public building: the village pays for them in bread, while its stores allow
    let paid = 0;
    if (a.from !== 'stock' && !pr.owner && E.isCrafted(a.item)) {
      const v = state.village, owed = (C.VALUES[a.item] || 0) * n * C.COMMISSION / C.VALUES.bread + (v.commissionLeft || 0);
      paid = Math.max(0, Math.min(Math.floor(owed), Math.floor((v.food - v.pop * 2) / C.ITEMS.bread.villageFood)));
      v.commissionLeft = Math.min(1, owed - paid) % 1; // fractions carry over to the next delivery
      if (paid > 0) { v.food -= paid * C.ITEMS.bread.villageFood; addItems(p.inv, { bread: paid }); }
    }
    ctx.msg('Added ' + n + ' ' + C.ITEMS[a.item].name.toLowerCase() + '.' + (paid ? ' The village pays you ' + paid + ' bread for it.' : ''));
    finishIfDone(state, pr, ctx);
  };

  // Work can only keep pace with the materials: a building with 40% of its materials in can take
  // at most 40% of its work.
  E.matShare = (pr) => { const tot = Object.values(pr.need).reduce((a, b) => a + b, 0); return tot ? Object.entries(pr.need).reduce((t, [k, n]) => t + Math.min(n, pr.have[k] || 0), 0) / tot : 1; };
  E.workCap = (pr) => Math.round(pr.workNeed * E.matShare(pr) * 10) / 10;
  A.work = (state, a, ctx, p) => {
    need(E.inVillage(p), 'You must be in the village.');
    const pr = state.village.projects.find((x) => x.id === a.project); need(pr, 'No such project.');
    need(pr.work < pr.workNeed, 'No more work needed. It is waiting for materials.');
    need(pr.work < E.workCap(pr), 'Bring materials first: work can only keep up with what has been delivered (' + Math.round(E.matShare(pr) * 100) + '% so far).');
    spend(p, 3);
    const w = E.workPower(p);
    pr.work = Math.min(E.workCap(pr), Math.round((pr.work + w) * 10) / 10);
    p.stats.work++;
    addXp(state, p, 'construction', 20, ctx);
    if (!pr.owner) p.renown += 0.25;
    ctx.msg('You put in a hard shift (' + pr.work + '/' + pr.workNeed + ' work).');
    finishIfDone(state, pr, ctx);
  };

  function finishIfDone(state, pr, ctx) {
    if (pr.work < pr.workNeed || !hasItems(pr.have, pr.need)) return;
    const v = state.village;
    v.projects = v.projects.filter((x) => x !== pr);
    if (pr.b === 'town_hall') {
      v.buildings.town_hall = E.era(state) + 1;
      const era = C.ERAS[v.buildings.town_hall];
      logAll(state, 'The new town hall stands! Hexhaven is now a ' + era.name + '. ' + era.opens + ' Raids will grow stronger.');
      ctx.msg('Hexhaven is now a ' + era.name + '!');
      return;
    }
    if (pr.b === 'station') {
      const o = state.players[pr.owner], T = C.STATIONS[pr.st];
      (o.stations = o.stations || {})[pr.st] = state.season;
      if (E.isPassive(pr.st)) (o.lit = o.lit || {})[pr.st] = true;
      logTo(state, o, 'Your ' + T.name.toLowerCase() + ' is ready. ' + T.desc);
      ctx.msg(T.name + ' is finished!');
      return;
    }
    const B = C.BUILDINGS[pr.b];
    if (pr.b === 'house') { state.players[pr.owner].house = true; logAll(state, state.players[pr.owner].name + "'s house is finished."); }
    else { v.buildings[pr.b] = (v.buildings[pr.b] || 0) + 1;
      if (pr.b === 'bank' && !state.coinsEnabled) { state.coinsEnabled = true; logAll(state, 'The bank opens its doors! Coins now circulate: the market buys and sells for coins, and coins turn up in ruins, purses and boxes.'); } logAll(state, 'The village finished: ' + B.name + (B.levels ? ' (level ' + v.buildings[pr.b] + ')' : '') + '!' + (B.position ? ' It will open the position of ' + B.position + '.' : '')); }
    ctx.msg(B.name + ' is finished!');
  }

  A.fields = (state, a, ctx, p) => {
    need(E.inVillage(p), 'The fields are by the village.');
    need(E.seasonDef(state).fields, 'The ground is frozen. Nothing to do in the fields in winter.');
    need(state.village.fieldsWork < E.fieldsCap(state), 'The fields have all the work they can use this year. Expand the fields to use more.');
    spend(p, 3);
    const w = E.fieldPower(p);
    state.village.fieldsWork = Math.round((state.village.fieldsWork + w) * 10) / 10;
    const by = (state.village.fieldsBy = state.village.fieldsBy || {});
    by[p.id] = Math.round(((by[p.id] || 0) + w) * 10) / 10;
    addXp(state, p, 'farming', 18, ctx);
    ctx.msg('You work the fields. Your share of the harvest grows to ' + E.harvestShare(state, p) + ' food.');
  };

  // Your share of the harvest: the food your fields work will bring in (capped with everyone else's at the fields cap).
  E.harvestShare = (state, p) => {
    const v = state.village, by = v.fieldsBy || {}, mine = by[p.id] || 0;
    if (!mine) return 0;
    const scale = v.fieldsWork > E.fieldsCap(state) ? E.fieldsCap(state) / v.fieldsWork : 1;
    return Math.round(mine * scale * E.FOOD_PER_FIELD_WORK);
  };
  A.harvestChoice = (state, a, ctx, p) => {
    need([0, 0.5, 1].includes(a.keep), 'Pick give all, keep half or keep all.');
    p.harvestKeep = a.keep;
    ctx.msg(a.keep === 0 ? 'Your whole harvest share will go to the village.' : a.keep === 1 ? 'You will keep your whole harvest share, as wheat in your storage.' : 'Half your harvest share goes to the village, half to your storage as wheat.');
  };
  E.TRAIN_SKILLS = ['attack', 'strength', 'defence', 'health'];
  E.canTrain = (state, p) => E.built(state, 'garrison') || (p.house && 'soldier_dummy' in (p.stations || {}) && E.canStation(p, 'soldier_dummy'));
  A.train = (state, a, ctx, p) => {
    need(E.inVillage(p), 'The garrison is in the village.');
    need(E.canTrain(state, p), 'The village needs a garrison first (or build a training dummy at home).');
    need(E.TRAIN_SKILLS.includes(a.skill), 'Pick attack, strength, defence or health.');
    const dummy = !E.built(state, 'garrison');
    if (dummy) need(E.firewood(p) > 0, 'No firewood to heat your training shed. A woodsman can split some for you, or the market sells it.');
    spend(p, 3);
    if (dummy) burnFirewood(p);
    addXp(state, p, a.skill, 30 * (1 + E.fx(p, 'train')), ctx);
    if (a.skill !== 'health') addXp(state, p, 'health', 8, ctx);
    ctx.msg('You drill ' + C.SKILLS[a.skill].name.toLowerCase() + ' at the garrison.');
  };
  // Watch duty: stand guard in the village. Each shift adds to the raid defence this season and the
  // village pays in bread from its stores (soldiers count and earn double).
  E.watchDef = (p) => (p.watch || 0) * (p.cls === 'soldier' ? C.WATCH.soldierDef : C.WATCH.def);
  // How a raid would go if it hit now: the village's defence with who is home, against the raiders' likely strength.
  E.raidOdds = (state, defenders) => {
    const v = state.village, players = state.order.map((id) => state.players[id]).filter((p) => !p.banished);
    defenders = defenders || players.filter((p) => E.inVillage(p));
    let civ = Math.round(v.pop * 0.8), share = {};
    for (const p of defenders) {
      let d = E.combatLevel(p) * 2 + E.gearStat(p, 'atk') + E.gearStat(p, 'def');
      if (p.hp < E.maxHp(p) * 0.3) d *= 0.5;
      civ += Math.round(d);
      if (p.cls === 'soldier') d *= 2;
      d *= 1 + E.fx(p, 'raidDef');
      d += E.watchDef(p);
      share[p.id] = Math.round(d);
    }
    const parts = { villagers: Math.round(v.pop * 0.8), palisade: E.built(state, 'palisade') ? 15 : 0, watchtower: E.built(state, 'watchtower') ? 10 : 0, garrison: E.built(state, 'garrison') ? 10 : 0, guards: state.guardsPaid ? 15 : 0, people: Object.values(share).reduce((a, b) => a + b, 0) };
    const def = Object.values(parts).reduce((a, b) => a + b, 0);
    const n = Math.max(1, players.length);
    const power = Math.round((v.threat * 3 * (0.5 + 0.25 * n) + 2.5) * C.ERAS[E.era(state)].raid + C.RAID_SIZEUP * civ);
    const chance = state.season >= 4 ? Math.min(0.5, v.threat * 0.05) : 0; // a raid at the end of this season (if none is announced)
    return { def, power, parts, share, civ, chance, warned: !!v.raidWarned };
  };
  // ---------- protected land ----------
  // The village keeps the hexes around it safe: no ambushes, and lairs there are kept thin. The first ring is
  // always protected; then 1 hex per 10 steady defence (villagers, walls, paid guards: not who happens to be
  // home), 4 per watchtower level and whatever patrols add this season. Protected land stays in one piece around
  // the village. The Mayor picks which hexes; the rest is filled where people work most, ring by ring.
  E.steadyDefence = (state) => { const R = E.raidOdds(state, []); return R.def; };
  E.towerLv = (state) => state.village.buildings.watchtower || 0;
  E.protectReach = (state) => C.PROTECT.reach + E.towerLv(state);
  E.protectExtra = (state) => Math.floor(E.steadyDefence(state) / C.PROTECT.per) + E.towerLv(state) * C.PROTECT.towerTiles + (state.village.patrol || 0);
  E.protectInfo = (state) => {
    const v = state.village, reach = E.protectReach(state), tiles = state.tiles;
    const dist = (k) => { const [q, r] = unkey(k); return hexDist(0, 0, q, r); };
    const ok = (k) => tiles[k] && tiles[k].t !== 'sea' && dist(k) <= reach;
    const set = new Set(['0,0']);
    for (const [q, r] of neighbors(0, 0)) if (tiles[key(q, r)]) set.add(key(q, r));
    const touches = (k) => { const [q, r] = unkey(k); return neighbors(q, r).some(([a, b]) => set.has(key(a, b))); };
    let n = E.protectExtra(state);
    const no = new Set(v.noProtect || []), picks = (v.protect || []).filter((k) => ok(k) && !set.has(k));
    // the Mayor's picks first (a pick further out waits until the land reaches it)
    for (let changed = true; changed && n > 0;) { changed = false; for (const k of picks) if (n > 0 && !set.has(k) && touches(k)) { set.add(k); n--; changed = true; } }
    // then the busiest hexes next to the protected land, inner rings first
    while (n > 0) {
      let best = null, bs = -Infinity;
      for (const k of set) { const [q, r] = unkey(k); for (const [a, b] of neighbors(q, r)) { const nk = key(a, b); if (set.has(nk) || no.has(nk) || !ok(nk)) continue; const t = tiles[nk]; const sc = (t.use || 0) * 2 + (state.town.pois[nk] || []).length - dist(nk) * 3 + (t.tier ? 0 : 1); if (sc > bs) { bs = sc; best = nk; } } }
      if (!best) break; set.add(best); n--;
    }
    const border = new Set();
    for (const k of set) { const [q, r] = unkey(k); for (const [a, b] of neighbors(q, r)) { const nk = key(a, b); if (!set.has(nk) && tiles[nk]) border.add(nk); } }
    return { set, border, extra: E.protectExtra(state), reach, unused: n };
  };
  E.isProtected = (state, k) => E.protectInfo(state).set.has(k);
  // who may choose: the Mayor, or with no Mayor nobody (it fills itself)
  A.protectTile = (state, a, ctx, p) => {
    need(state.mayor === p.id, 'Only the Mayor chooses which hexes the village protects.');
    const v = state.village, k = String(a.key || ''), t = state.tiles[k]; need(t && k !== '0,0', 'Pick a hex.');
    const [q, r] = unkey(k); need(hexDist(0, 0, q, r) > 1, 'The first ring around the village is always protected.');
    v.protect = (v.protect || []).filter((x) => x !== k); v.noProtect = (v.noProtect || []).filter((x) => x !== k);
    if (a.on) { need(hexDist(0, 0, q, r) <= E.protectReach(state), 'Too far: the village reaches ' + E.protectReach(state) + ' rings out (a watchtower level adds one).'); v.protect.unshift(k); v.protect = v.protect.slice(0, 40); ctx.msg('Hex ' + k + ' goes to the top of the list. It is protected as long as the village has enough defence and it joins the protected land.'); }
    else { v.noProtect.push(k); ctx.msg('The watch will leave hex ' + k + ' alone.'); }
  };
  // Patrol: walk the edge of the protected land. Each shift protects one more hex this season (two for soldiers).
  A.patrol = (state, a, ctx, p) => {
    need(E.inVillage(p), 'Patrols set out from the village.');
    need((p.patrol || 0) < C.PROTECT.patrolMax, 'You have walked ' + C.PROTECT.patrolMax + ' patrols this season.');
    spend(p, C.PROTECT.patrolAp);
    p.patrol = (p.patrol || 0) + 1;
    const v = state.village, sol = p.cls === 'soldier', add = sol ? C.PROTECT.soldierTiles : C.PROTECT.patrolTiles, pay = sol ? C.PROTECT.soldierPay : C.PROTECT.patrolPay;
    v.patrol = (v.patrol || 0) + add;
    let paid = 0; if (v.food - pay * 3 >= v.pop * 2) { v.food -= pay * 3; addItems(p.inv, { bread: pay }); paid = pay; }
    addXp(state, p, 'scouting', C.PROTECT.patrolXp, ctx); addXp(state, p, 'attack', C.PROTECT.patrolXp / 2, ctx);
    p.renown += 0.2;
    ctx.msg('You walk the edge of the protected land: ' + add + ' more hex' + (add > 1 ? 'es' : '') + ' safe this season.' + (paid ? ' The village pays you ' + paid + ' bread.' : ''));
  };
  // Roads: work on a protected hex until it is done; moving onto it then costs 1 AP less, for everyone.
  // Harvest feast: once a year the Mayor (or, with no Mayor, the most renowned person at home) spends spare
  // food on a feast. Everyone at home at season end starts the next season with extra AP; those who gave food
  // this season earn renown.
  E.feastHost = (state) => state.mayor || (state.order.map((id) => state.players[id]).filter((o) => !o.banished && E.inVillage(o)).sort((a, b) => b.renown - a.renown)[0] || {}).id || null;
  E.feastCost = (state) => state.village.pop * C.FEAST.costPerPerson;
  E.feastProblem = (state) => {
    const v = state.village, year = Math.floor(state.season / 4);
    if (v.feastYear === year) return 'There has already been a feast this year.';
    if (v.feast === state.season) return 'The feast is set for tonight.';
    if (v.food - E.feastCost(state) < v.pop * C.FEAST.minStoreSeasons) return 'Not enough spare food: the stores must keep ' + v.pop * C.FEAST.minStoreSeasons + ' after the feast (' + Math.round(v.food) + ' now, the feast costs ' + E.feastCost(state) + ').';
    return null;
  };
  A.feast = (state, a, ctx, p) => {
    need(E.inVillage(p), 'You must be in the village.');
    need(E.feastHost(state) === p.id, state.mayor ? 'Only the Mayor can call a feast.' : 'With no Mayor, the most renowned person in the village calls the feast.');
    const prob = E.feastProblem(state); need(!prob, prob || '');
    const v = state.village; v.food -= E.feastCost(state); v.feast = state.season; v.feastYear = Math.floor(state.season / 4);
    logAll(state, p.name + ' calls a harvest feast! Everyone in the village when the season ends starts the next one with +' + C.FEAST.ap + ' AP.');
    ctx.msg('The tables go up. Be home at season end to enjoy it.');
  };
  // Most people the village can hold: buildings, the granary and players' houses make room.
  E.popCap = (state) => {
    const v = state.village, built = Object.entries(v.buildings).filter(([b, l]) => l > 0 && C.BUILDINGS[b]).length;
    return 12 + built * 2 + (E.built(state, 'granary') ? 6 : 0) + Object.values(state.players).filter((p) => p.house).length * 2;
  };
  // What the end of this season will do to the village food store (before gifts and players' meals).
  E.foodForecast = (state) => {
    const v = state.village, S = E.seasonDef(state);
    const gather = S.cold ? 0 : Math.round(Math.max(0, v.pop - E.workersUsed(state)) * 0.6 + (v.buildings.fields || 0) * 4);
    let harvest = 0;
    if (S.harvest) {
      harvest = (v.buildings.fields || 0) * 6;
      for (const p of Object.values(state.players)) { const sh = E.harvestShare(state, p); harvest += sh - Math.round(sh * (p.harvestKeep || 0)); }
    }
    const eat = Math.round(v.pop * (S.foodMult || 1) * ((E.weather(state) || {}).food || 1));
    const woodNeed = S.cold ? Math.ceil(v.pop / C.WINTER_FIREWOOD_PER) : 0, woodShort = Math.max(0, woodNeed - (v.stock.firewood || 0));
    const after = v.food + gather + harvest - eat - woodShort * 2;
    const spoil = S.cold && !E.built(state, 'granary') && after > 0 ? Math.round(after * 0.15) : 0;
    const net = gather + harvest - eat - woodShort * 2 - spoil;
    // seasons of food at a plain season's appetite, counting no new gathering (the worst case)
    const left = v.pop ? v.food / v.pop : 99;
    return { gather, harvest, eat, woodNeed, woodShort, spoil, net, after: Math.max(0, after - spoil), left };
  };
  A.watch = (state, a, ctx, p) => {
    need(E.inVillage(p), 'Watch duty is in the village.');
    need((p.watch || 0) < C.WATCH.maxShifts, 'You have stood ' + C.WATCH.maxShifts + ' watches this season. Get some sleep.');
    spend(p, C.WATCH.ap);
    p.watch = (p.watch || 0) + 1;
    const v = state.village, pay = p.cls === 'soldier' ? C.WATCH.soldierPay : C.WATCH.pay;
    let paid = 0; if (v.food - pay * 3 >= v.pop * 2) { v.food -= pay * 3; addItems(p.inv, { bread: pay }); paid = pay; }
    addXp(state, p, 'defence', C.WATCH.xp, ctx); addXp(state, p, 'attack', C.WATCH.xp / 2, ctx);
    p.renown += 0.2;
    ctx.msg('You walk the palisade. Raid defence +' + (p.cls === 'soldier' ? C.WATCH.soldierDef : C.WATCH.def) + ' this season (+' + E.watchDef(p) + ' from you so far).' + (paid ? ' The village pays you ' + paid + ' bread.' : ' The stores are too low to pay you this time.'));
  };
  // Town chat: everyone sees it. AI villagers on your hex answer trade talk ("anyone need wood?").
  E.CHAT_MAX = 200; E.CHAT_KEEP = 300;
  E.chatPost = (state, from, text, at, extra) => {
    state.chat = state.chat || [];
    state.chat.push({ id: state.nextId++, from, text: String(text).slice(0, E.CHAT_MAX), at, s: state.season, ...(extra || {}) });
    if (state.chat.length > E.CHAT_KEEP) state.chat.splice(0, state.chat.length - E.CHAT_KEEP);
  };
  A.say = (state, a, ctx, p) => {
    const text = String(a.text || '').replace(/\s+/g, ' ').trim();
    need(text.length > 0, 'Say something first.');
    need(text.length <= E.CHAT_MAX, 'Keep it under ' + E.CHAT_MAX + ' characters.');
    E.chatPost(state, p.id, text, p.pos);
  };
  A.toggleSecret = (state, a, ctx, p) => {
    need(p.known[a.key], "You don't know that hex.");
    p.secret = p.secret || {};
    if (p.secret[a.key]) delete p.secret[a.key]; else p.secret[a.key] = 1;
  };
  E.unshared = (state, p) => Object.keys(p.known).filter((k) => !(p.secret || {})[k] && (!state.town.known[k] || (p.found[k] || []).some((i) => !(state.town.pois[k] || []).includes(i))));

  A.learn = (state, a, ctx, p) => {
    const I = C.ITEMS[a.item]; need(I && I.scroll, 'That is not a recipe.');
    need((p.inv[a.item] || 0) > 0, "You don't have it.");
    const R = C.RECIPES.find((x) => x.id === I.scroll);
    need(!(p.recipes || {})[R.id], 'You already know it.');
    addItems(p.inv, { [a.item]: -1 });
    (p.recipes = p.recipes || {})[R.id] = 1;
    ctx.msg('You learned to make ' + C.ITEMS[Object.keys(R.out)[0]].name.toLowerCase() + '.' + (E.lvl(p, R.skill) < R.lvl ? ' You need ' + C.SKILLS[R.skill].name + ' ' + R.lvl + ' to use it.' : ''));
  };
  // ---------- the market: coins, shared stock, supply and demand ----------
  E.coins = (p) => p.inv.coin || 0;
  E.coinsOn = (state) => !!state.coinsEnabled;
  // Goods the market and fines will take as payment: plain materials and food, cheapest first.
  E.payGoods = (p) => Object.keys(p.inv).filter((k) => C.VALUES[k] && k !== 'coin' && k !== 'travel_ration' && !C.ITEMS[k].tool && !C.ITEMS[k].slot && !C.ITEMS[k].scroll && !C.ITEMS[k].broken && k !== 'locked_box' && !C.ITEMS[k].arrow && !['cooking_kit', 'lockpicks', 'repair_kit', 'grinding_stone', 'tent'].includes(k));
  // How many of `good` the market wants for something worth `value`.
  E.barterQty = (state, good, value) => { const u = C.VALUES[good] * C.MARKET.barterMult * E.marketFactor(state, good); return u > 0 ? Math.ceil(value / u) : Infinity; };
  function stripCoins(state, loot) { if (!E.coinsOn(state)) delete loot.coin; return loot; }
  E.stripCoins = stripCoins;
  function payCoins(p, n) { need(E.coins(p) >= n, 'You need ' + n + ' coins in your bag (you have ' + E.coins(p) + ').'); addItems(p.inv, { coin: -n }); }
  E.isMerchant = (p) => !!p && (p.cls === 'merchant' || !!(p.licences || {}).merchant);
  E.marketSells = (state, it, p) => (C.CARAVAN[it] ? E.isMerchant(p) : C.MARKET.stock[it] !== undefined) || (C.ITEMS[it] && C.ITEMS[it].scroll && C.RECIPES.find((R) => R.id === C.ITEMS[it].scroll).learn.scroll);
  const targetStock = (it) => C.MARKET.stock[it] || 6;
  const stockOf = (state, it) => (state.mstock[it] !== undefined ? state.mstock[it] : (C.ITEMS[it].scroll ? 3 : 0));
  E.marketFactor = (state, it, delta = 0) => clamp(Math.sqrt(targetStock(it) / Math.max(0.5, stockOf(state, it) + delta)), 0.5, 3);
  // total price for n items, each unit priced at the stock level it leaves or arrives at
  E.marketQuote = (state, it, n, side, p) => {
    const v = C.VALUES[it]; if (!v) return null;
    let t = 0;
    for (let i = 0; i < n; i++) t += side === 'buy' ? v * C.MARKET.buyMult * E.marketFactor(state, it, -i) : v * C.MARKET.sellMult * E.marketFactor(state, it, i);
    if (side === 'buy' && E.isMerchant(p)) t *= 1 - C.MERCHANT_MARKET_DISCOUNT;
    if (side === 'buy') { if (state.laws.market_levy) t *= 1.05; return Math.max(1, Math.ceil(t)); }
    return Math.floor(t);
  };
  E.unitPrice = (state, it, side) => { const v = C.VALUES[it]; if (!v) return null; return v * (side === 'buy' ? C.MARKET.buyMult * (state.laws.market_levy ? 1.05 : 1) : C.MARKET.sellMult) * E.marketFactor(state, it); };
  A.marketBuy = (state, a, ctx, p) => {
    need(E.inVillage(p), 'The market is in the village.');
    const it = a.item; need(E.marketSells(state, it, p), C.CARAVAN[it] ? 'Only merchants can buy from the caravan.' : 'The market does not sell that.');
    const n = clamp(Math.floor(a.n || 1), 1, 200);
    const stock = Math.floor(stockOf(state, it)); need(stock >= n, 'The market only has ' + stock + ' left. More arrive each season.');
    const bought = (p.mbuy || {})[it] || 0, cap = it === 'crude_arrow' ? C.MARKET.buyCap * 10 : C.MARKET.buyCap;
    need(bought + n <= cap, 'You can buy at most ' + cap + ' of that per season from the market (' + (cap - bought) + ' left).');
    const price = E.marketQuote(state, it, n, 'buy', p);
    let paidTxt;
    if (E.coinsOn(state) && (!a.payWith || a.payWith === 'coin')) {
      payCoins(p, price); paidTxt = price + ' coins';
      if (state.laws.market_levy) state.treasury += Math.round(price - price / 1.05);
    } else {
      const g = a.payWith; need(g && E.payGoods(p).includes(g), 'Pick goods from your bag to pay with.');
      need(g !== it, 'You cannot pay for something with itself.');
      const q = E.barterQty(state, g, price);
      need((p.inv[g] || 0) >= q, 'The market wants ' + q + ' ' + C.ITEMS[g].name.toLowerCase() + ' for that (you have ' + (p.inv[g] || 0) + ').');
      addItems(p.inv, { [g]: -q });
      const levy = state.laws.market_levy ? Math.floor(q - q / 1.05) : 0;
      if (levy) giveToVillage(state, g, levy);
      state.mstock[g] = stockOf(state, g) + q - levy;
      paidTxt = q + ' ' + C.ITEMS[g].name.toLowerCase();
    }
    state.mstock[it] = stockOf(state, it) - n;
    (p.mbuy = p.mbuy || {})[it] = bought + n;
    addItems(p.inv, { [it]: n });
    ctx.msg('Bought ' + n + ' ' + C.ITEMS[it].name.toLowerCase() + ' for ' + paidTxt + '.');
  };
  A.marketSell = (state, a, ctx, p) => {
    need(E.inVillage(p), 'The market is in the village.');
    need(E.coinsOn(state), 'There are no coins yet. Until the bank opens, the market only barters: pay for things with your goods.');
    const it = a.item; need(C.VALUES[it], 'The market will not buy that.');
    const n = clamp(Math.floor(a.n || 1), 1, 500);
    need((p.inv[it] || 0) >= n, 'You do not have that many in your bag.');
    const sold = (p.msell || {})[it] || 0, cap = it === 'crude_arrow' ? C.MARKET.sellCap * 10 : C.MARKET.sellCap;
    need(sold + n <= cap, 'The market takes at most ' + cap + ' of that from you per season (' + (cap - sold) + ' left).');
    const price = E.marketQuote(state, it, n, 'sell');
    addItems(p.inv, { [it]: -n, coin: price });
    state.mstock[it] = stockOf(state, it) + n;
    (p.msell = p.msell || {})[it] = sold + n;
    ctx.msg('Sold ' + n + ' ' + C.ITEMS[it].name.toLowerCase() + ' for ' + price + ' coins.');
  };
  // Wild plants are only picked in their seasons: the market is full of them then (cheap) and
  // runs short out of season (dear), so a good laid by in summer sells well in winter.
  E.inSeason = (state, it) => { const g = C.GROWS[it]; return !g || g.includes(state.season % 4); };
  E.seasonStockMult = (state, it) => (!C.GROWS[it] ? 1 : E.inSeason(state, it) ? C.SEASON_MARKET.inSeason : C.SEASON_MARKET.outSeason);
  function marketSeason(state) {
    for (const it of new Set([...Object.keys(state.mstock), ...Object.keys(C.MARKET.stock)])) {
      const t = (C.MARKET.stock[it] || (C.ITEMS[it] && C.ITEMS[it].scroll ? 3 : 0)) * E.seasonStockMult(state, it), cur = stockOf(state, it);
      const drift = cur > t * 2 && C.ITEMS[it] && (C.ITEMS[it].food || C.GROWS[it] || C.ITEMS[it].herb) ? C.MARKET.drift * 2 : C.MARKET.drift; // a glut of perishables spoils or is carted off fast
      state.mstock[it] = Math.round((cur + (t - cur) * drift) * 10) / 10;
    }
  }

  // ---------- licences ----------
  E.licenceCount = (p) => Object.keys(p.licences || {}).length;
  E.licenceCost = (p) => C.LICENCE_BASE * Math.pow(C.LICENCE_MULT, E.licenceCount(p));
  A.buyLicence = (state, a, ctx, p) => {
    need(E.inVillage(p), 'Licences are sold at the town hall.');
    need(E.era(state) >= C.LICENCE_ERA, 'Licences need a ' + C.ERAS[C.LICENCE_ERA].name + ': upgrade the town hall.');
    need(C.PROFESSIONS[a.cls], 'That is not a profession.');
    need(a.cls !== p.cls && !(p.licences || {})[a.cls], 'You already practise that trade.');
    need(E.coinsOn(state), 'Licences are paid in coins. The town needs its bank first.');
    const cost = E.licenceCost(p);
    payCoins(p, cost);
    state.treasury += cost;
    (p.licences = p.licences || {})[a.cls] = state.season;
    p.recipes = { ...E.starterRecipes(a.cls), ...(p.recipes || {}) };
    ctx.msg('You hold a ' + C.CLASSES[a.cls].name.toLowerCase() + '\'s licence now, and know their basic recipes.');
    logAll(state, p.name + ' bought a ' + C.CLASSES[a.cls].name.toLowerCase() + '\'s licence.');
  };

  // ---------- repairs & top-ups ----------
  // Target can be a broken item (fully repaired) or a worn one you carry or wear (wear reset to 0).
  const brokenOf = (it) => C.ITEMS[it] && C.ITEMS[it].broken;
  const hasOrWears = (p, it) => (p.inv[it] || 0) > 0 || Object.values(p.gear).includes(it);
  E.repairTarget = (p, it) => {
    const I = C.ITEMS[it]; if (!I) return null;
    if (I.broken) return (p.inv[it] || 0) > 0 ? { broken: true, base: I.broken, worn: C.ITEMS[I.broken].dur } : null;
    if (I.dur && hasOrWears(p, it) && ((p.wear || {})[it] || 0) > 0) return { broken: false, base: it, worn: p.wear[it] };
    return null;
  };
  E.marketRepairPrice = (p, it) => { const t = E.repairTarget(p, it); if (!t) return null; const I = C.ITEMS[t.base]; return Math.max(1, Math.round(I.repairPrice * t.worn / I.dur)); }; // in coins
  function applyRepair(p, it) {
    const t = E.repairTarget(p, it);
    if (t.broken) addItems(p.inv, { [it]: -1, [t.base]: 1 }); else delete p.wear[it];
    return t;
  }
  // ---------- asking a smith directly ----------
  // A smith's fee is half what the market tinker charges, paid in goods (or coins) from your bag.
  E.smithFee = (p, it) => { const v = E.marketRepairPrice(p, it); return v ? Math.max(1, Math.ceil(v / 2)) : null; };
  // AI smiths fix things on the spot if they have a grinding stone and the time; people get a job posted.
  E.smithBusy = (state, sm) => {
    if (!sm || sm.cls !== 'smith' || sm.banished) return 'not a smith';
    if (!E.inVillage(sm)) return sm.name + ' is out of the village.';
    if (!sm.ai) return null;
    if (((sm.inv.grinding_stone || 0) + (sm.storage.grinding_stone || 0)) < 1) return sm.name + ' has no grinding stones left.';
    if (sm.ap < C.SMITH_REPAIR_AP) return sm.name + ' is out of time this season. Try again next season.';
    return null;
  };
  A.askSmith = (state, a, ctx, p) => {
    need(E.inVillage(p), 'Smiths work in the village.');
    const sm = state.players[a.smith]; need(sm && sm.id !== p.id && sm.cls === 'smith', 'Pick a smith.');
    const busy = E.smithBusy(state, sm); need(!busy, busy);
    need(sm.ai, sm.name + ' is a player: leave it on the repair board instead.');
    const t = E.repairTarget(p, a.item); need(t, 'That does not need repairing.');
    const fee = E.smithFee(p, a.item);
    let paid;
    if (E.coinsOn(state) && (!a.payWith || a.payWith === 'coin')) { need(E.coins(p) >= fee, sm.name + ' wants ' + fee + ' coins.'); paid = { coin: fee }; }
    else { const g = a.payWith; need(g && E.payGoods(p).includes(g) && g !== a.item, 'Pick goods to pay with.'); const q = E.barterQty(state, g, fee); need((p.inv[g] || 0) >= q, sm.name + ' wants ' + q + ' ' + C.ITEMS[g].name.toLowerCase() + '.'); paid = { [g]: q }; }
    if (!sm.inv.grinding_stone) addItems(sm.storage, { grinding_stone: -1 }); else addItems(sm.inv, { grinding_stone: -1 });
    sm.ap -= C.SMITH_REPAIR_AP;
    addItems(p.inv, paid, -1); addItems(sm.storage, paid);
    applyRepair(p, a.item);
    addXp(state, sm, 'smithing', 10 + Math.round(t.worn / 2), ctx);
    ctx.msg(sm.name + ' fixed your ' + C.ITEMS[t.base].name.toLowerCase() + ' for ' + fmtItems(paid) + '. It is back in your bag.');
    logTo(state, sm, 'You repaired ' + p.name + '\'s ' + C.ITEMS[t.base].name.toLowerCase() + ' for ' + fmtItems(paid) + '.');
  };
  A.repairOwn = (state, a, ctx, p) => {
    need(p.cls === 'smith', 'Only a smith can repair with a grinding stone.');
    need(E.repairTarget(p, a.item), 'That does not need repairing.');
    need((p.inv.grinding_stone || 0) > 0, 'You need a grinding stone.');
    spend(p, C.SMITH_REPAIR_AP);
    addItems(p.inv, { grinding_stone: -1 });
    const t = applyRepair(p, a.item);
    addXp(state, p, 'smithing', 10 + Math.round(t.worn / 2), ctx);
    ctx.msg('You grind a fresh edge. ' + C.ITEMS[t.base].name + ' is as good as new.');
  };
  A.useKit = (state, a, ctx, p) => {
    need((p.inv.repair_kit || 0) > 0, 'You have no repair kit.');
    need(E.repairTarget(p, a.item), 'That does not need repairing.');
    spend(p, 2);
    addItems(p.inv, { repair_kit: -1 });
    const t = applyRepair(p, a.item);
    ctx.msg('You patch up your ' + C.ITEMS[t.base].name.toLowerCase() + '. Good as new.');
  };
  A.marketRepair = (state, a, ctx, p) => {
    need(E.inVillage(p), 'The market is in the village.');
    const price = E.marketRepairPrice(p, a.item); need(price, 'That does not need repairing.');
    let paid;
    if (E.coinsOn(state) && (!a.payWith || a.payWith === 'coin')) { need(E.coins(p) >= price, 'The tinker wants ' + price + ' coins.'); paid = { coin: price }; }
    else { const g = a.payWith; need(g && E.payGoods(p).includes(g), 'Pick goods to pay the tinker with.'); const q = E.barterQty(state, g, price); need((p.inv[g] || 0) >= q, 'The tinker wants ' + q + ' ' + C.ITEMS[g].name.toLowerCase() + '.'); paid = { [g]: q }; }
    spend(p, C.MARKET_REPAIR_AP);
    addItems(p.inv, paid, -1);
    const t = applyRepair(p, a.item);
    ctx.msg('The market tinker fixed your ' + C.ITEMS[t.base].name.toLowerCase() + ' for ' + fmtItems(paid) + '.');
  };
  A.postRepair = (state, a, ctx, p) => {
    need(E.inVillage(p), 'Post repairs at the village.');
    const t = E.repairTarget(p, a.item); need(t, 'That does not need repairing.');
    const fi = a.feeItem, fn = Math.floor(a.feeN || 0);
    need(C.ITEMS[fi] && fn > 0, 'Set a fee.');
    need((p.storage[fi] || 0) + (p.inv[fi] || 0) >= fn, 'You do not have that much to pay with.');
    { const fromBag = Math.min(fn, Math.max(0, (p.inv[fi] || 0) - (fi === a.item ? 1 : 0))); addItems(p.inv, { [fi]: -fromBag }); addItems(p.storage, { [fi]: -(fn - fromBag) }); }
    if (t.broken) addItems(p.inv, { [a.item]: -1 });
    else if ((p.inv[a.item] || 0) > 0) addItems(p.inv, { [a.item]: -1 });
    else { const sl = C.ITEMS[a.item].slot; p.gear[sl] = null; p.hp = Math.min(p.hp, E.maxHp(p)); }
    if (!t.broken) delete p.wear[a.item];
    state.repairJobs.push({ id: 'r' + state.nextId++, owner: p.id, item: t.base, worn: t.worn, broken: t.broken, fee: { item: fi, n: fn } });
    ctx.msg('Your ' + C.ITEMS[t.base].name.toLowerCase() + ' waits for a smith, with a fee of ' + fn + ' ' + C.ITEMS[fi].name.toLowerCase() + '.');
  };
  A.cancelRepair = (state, a, ctx, p) => {
    const i = state.repairJobs.findIndex((j) => j.id === a.id && j.owner === p.id); need(i >= 0, 'No such job.');
    const j = state.repairJobs.splice(i, 1)[0];
    addItems(p.storage, { [j.broken ? j.item + '_broken' : j.item]: 1, [j.fee.item]: j.fee.n });
    if (!j.broken) { p.wear = p.wear || {}; p.wear[j.item] = Math.max(p.wear[j.item] || 0, j.worn); }
    ctx.msg('Taken back to your storage, still unrepaired.');
  };
  A.doRepair = (state, a, ctx, p) => {
    need(E.inVillage(p), 'Repairs are done at the village.');
    need(p.cls === 'smith', 'Only a smith can do repairs.');
    const i = state.repairJobs.findIndex((j) => j.id === a.id); need(i >= 0, 'That job is gone.');
    const j = state.repairJobs[i]; need(j.owner !== p.id, 'That is your own. Repair it from your bag.');
    need((p.inv.grinding_stone || 0) > 0, 'You need a grinding stone in your bag.');
    spend(p, C.SMITH_REPAIR_AP);
    state.repairJobs.splice(i, 1);
    const owner = state.players[j.owner];
    addItems(p.inv, { grinding_stone: -1 });
    const toBag = E.inVillage(owner);
    addItems(toBag ? owner.inv : owner.storage, { [j.item]: 1 });
    addItems(p.storage, { [j.fee.item]: j.fee.n });
    addXp(state, p, 'smithing', 10 + Math.round((j.worn || 0) / 2), ctx);
    ctx.msg('Repaired ' + owner.name + '\'s ' + C.ITEMS[j.item].name.toLowerCase() + '. Your fee is in your storage.');
    logTo(state, owner, p.name + ' repaired your ' + C.ITEMS[j.item].name.toLowerCase() + '. It is in your ' + (toBag ? 'bag' : 'village storage') + '.');
  };

  // ---------- locked boxes ----------
  function openBoxLoot(state, rng) {
    const loot = {};
    for (const [it, [lo, hi]] of Object.entries(C.LOCKED_BOX_LOOT)) { const n = rng.int(lo, hi); if (n) loot[it] = n; }
    if (rng() < 0.25) { const R = rng.pick(C.RECIPES.filter((x) => x.lvl <= 20)); loot['scroll_' + R.id] = 1; }
    return stripCoins(state, loot);
  }
  function tryPick(p, rng, ctx) {
    need(p.cls === 'rogue', 'Only a rogue knows how to pick a lock.');
    need((p.inv.lockpicks || 0) > 0, 'You need lockpicks in your bag.');
    spend(p, 2);
    if (rng() < C.LOCKPICK_BREAK * (1 - E.fx(p, 'pickSafe'))) { addItems(p.inv, { lockpicks: -1 }); ctx.msg('Snap! A lockpick broke. The box is still locked.' + (p.inv.lockpicks ? '' : ' That was your last one.')); return false; }
    return true;
  }
  A.openBox = (state, a, ctx, p, rng) => {
    need((p.inv.locked_box || 0) > 0, 'You have no locked box.');
    if (!tryPick(p, rng, ctx)) return;
    addItems(p.inv, { locked_box: -1 });
    const loot = openBoxLoot(state, rng); addItems(p.inv, loot);
    ctx.msg('Click. Inside: ' + (Object.keys(loot).length ? fmtItems(loot) : 'nothing but dust') + '.');
  };
  A.postBox = (state, a, ctx, p) => {
    need(E.inVillage(p), 'Post boxes at the village.');
    need((p.storage.locked_box || 0) > 0, 'Put a locked box in your village storage first.');
    const fi = a.feeItem, fn = Math.floor(a.feeN || 0);
    need(C.ITEMS[fi] && fn > 0, 'Set a fee.');
    need((p.storage[fi] || 0) >= fn, 'The fee must be in your storage (' + fn + ' ' + C.ITEMS[fi].name.toLowerCase() + ').');
    addItems(p.storage, { locked_box: -1, [fi]: -fn });
    state.lockJobs.push({ id: 'b' + state.nextId++, owner: p.id, fee: { item: fi, n: fn }, season: state.season });
    ctx.msg('Your locked box waits at the Elder\'s hall for a rogue, with a fee of ' + fn + ' ' + C.ITEMS[fi].name.toLowerCase() + '.');
  };
  A.cancelBox = (state, a, ctx, p) => {
    const i = state.lockJobs.findIndex((j) => j.id === a.id && j.owner === p.id); need(i >= 0, 'No such box.');
    const j = state.lockJobs.splice(i, 1)[0];
    addItems(p.storage, { locked_box: 1, [j.fee.item]: j.fee.n });
  };
  A.pickFor = (state, a, ctx, p, rng) => {
    need(E.inVillage(p), 'The boxes are at the village.');
    need(p.cls === 'rogue' && p.revealed, 'Only someone openly known as a rogue is trusted with other people\'s boxes. Reveal your class first.');
    const i = state.lockJobs.findIndex((j) => j.id === a.id); need(i >= 0, 'That box is gone.');
    const j = state.lockJobs[i]; need(j.owner !== p.id, 'That is your own box.');
    if (!tryPick(p, rng, ctx)) return;
    state.lockJobs.splice(i, 1);
    const owner = state.players[j.owner];
    const loot = openBoxLoot(state, rng);
    addItems(owner.storage, loot);
    addItems(p.storage, { [j.fee.item]: j.fee.n });
    p.renown += 0.5;
    ctx.msg('You open ' + owner.name + '\'s box. The contents go to their storage; your fee of ' + j.fee.n + ' ' + C.ITEMS[j.fee.item].name.toLowerCase() + ' is in your storage.');
    logTo(state, owner, p.name + ' opened your locked box. Inside: ' + (Object.keys(loot).length ? fmtItems(loot) : 'nothing but dust') + '. It is in your storage.');
  };

  // ---------- face-to-face trading ----------
  // Offer: your items are set aside right away. The other player accepts while standing on the same hex.
  function countTrade(state, items) { const t = state.tradeStats || (state.tradeStats = {}); for (const k of Object.keys(items)) t[k] = (t[k] || 0) + 1; }
  // ---------- trading skill: only grows from trading with other players or the outpost, never the village market ----------
  const tradeWorth = (items) => Object.entries(items).reduce((s, [k, n]) => s + (C.VALUES[k] || 0) * Math.abs(n), 0);
  function tradeXp(state, p, worth, ctx) { if (worth > 0) addXp(state, p, 'trading', clamp(Math.round(worth * C.TRADE_XP.per), C.TRADE_XP.min, C.TRADE_XP.max), ctx); }
  function tradeXpBoth(state, p, other, worth, ctx) { tradeXp(state, p, worth, ctx); if (other) tradeXp(state, other, worth, { msg: (m) => logTo(state, other, m) }); }
  E.DEFAULT_POPULAR = ['wood', 'stone', 'bread', 'cooked_meat', 'travel_ration'];
  E.popularItems = (state, n = 5) => {
    const t = state.tradeStats || {};
    const ranked = Object.keys(t).sort((a, b) => t[b] - t[a]);
    return [...new Set([...ranked, ...E.DEFAULT_POPULAR])].filter((k) => C.ITEMS[k]).slice(0, n);
  };
  const cleanItems = (o) => Object.fromEntries(Object.entries(o || {}).map(([k, n]) => [k, Math.floor(n)]).filter(([k, n]) => C.ITEMS[k] && n > 0));
  A.offerTrade = (state, a, ctx, p) => {
    const other = state.players[a.to];
    need(other && other.id !== p.id, 'Pick someone to trade with.');
    need(other.pos === p.pos, 'You can only trade with someone on the same hex.');
    const give = cleanItems(a.give), want = cleanItems(a.want);
    need(Object.keys(give).length || Object.keys(want).length, 'Put something in the trade.');
    need(E.canPayTrade(p, give), E.inVillage(p) ? 'You do not have all of that.' : 'You do not have all of that in your bag.');
    // in the village, whatever the bag is short of comes from storage
    for (const [k, n] of Object.entries(give)) { const short = n - (p.inv[k] || 0); if (short > 0) { addItems(p.storage, { [k]: -short }); addItems(p.inv, { [k]: short }); } }
    addItems(p.inv, give, -1);
    state.trades.push({ id: 't' + state.nextId++, from: p.id, to: other.id, give, want, at: p.pos, season: state.season });
    if (!other.ai) ctx.msg('Offer sent to ' + other.name + '. Your goods are set aside until they answer or you cancel.'); // AI villagers answer at once
    logTo(state, other, p.name + ' offers you ' + (Object.keys(give).length ? fmtItems(give) : 'nothing') + (Object.keys(want).length ? ' for ' + fmtItems(want) : ' as a gift') + '.');
  };
  // Can p hand over these goods? From the bag, or in the village from bag and storage together.
  E.canPayTrade = (p, want) => Object.entries(want).every(([k, n]) => (p.inv[k] || 0) + (E.inVillage(p) ? (p.storage[k] || 0) : 0) >= n);
  A.acceptTrade = (state, a, ctx, p) => {
    const i = state.trades.findIndex((t) => t.id === a.id && t.to === p.id); need(i >= 0, 'That offer is gone.');
    const t = state.trades[i], from = state.players[t.from];
    need(p.pos === t.at && from.pos === t.at, 'You both need to be at ' + t.at + ' to trade.');
    state._lastTradeFrom = t.from;
    need(E.canPayTrade(p, t.want), 'You need ' + fmtItems(t.want) + (E.inVillage(p) ? ' in your bag or storage.' : ' in your bag.'));
    // in the village, whatever the bag is short of comes from storage
    for (const [k, n] of Object.entries(t.want)) { const short = n - (p.inv[k] || 0); if (short > 0) { addItems(p.storage, { [k]: -short }); addItems(p.inv, { [k]: short }); } }
    addItems(p.inv, t.want, -1); addItems(from.inv, t.want);
    addItems(p.inv, t.give);
    countTrade(state, { ...t.give, ...t.want });
    tradeXpBoth(state, p, from, tradeWorth({ ...t.give, ...t.want }), ctx);
    state.trades.splice(i, 1);
    ctx.msg('Trade done with ' + from.name + '.');
    logTo(state, from, p.name + ' accepted your trade: you got ' + (Object.keys(t.want).length ? fmtItems(t.want) : 'their thanks') + '.');
  };
  A.declineTrade = (state, a, ctx, p) => {
    const i = state.trades.findIndex((t) => t.id === a.id && (t.to === p.id || t.from === p.id)); need(i >= 0, 'That offer is gone.');
    const t = state.trades.splice(i, 1)[0], from = state.players[t.from];
    addItems(from.inv, t.give);
    if (t.to === p.id) logTo(state, from, p.name + ' turned down your trade. Your goods are back in your bag.');
  };

  E.auctionTax = (p, state) => (state && state.laws.auction_tax !== undefined ? state.laws.auction_tax / 100 : C.AUCTION_TAX) * (p.cls === 'merchant' ? C.MERCHANT_TAX_DISCOUNT : 1) * (1 - E.fx(p, 'tax'));
  E.hungerAp = (p) => C.HUNGER_AP_PENALTY * (p.hunger || 0);
  E.listingStock = (state, L) => { const sp = state.players[L.seller]; return sp ? Math.min(sp.storage[L.item] || 0, L.max || Infinity) : 0; };
  A.list = (state, a, ctx, p) => {
    need(E.built(state, 'auction_house'), 'The village needs an auction house first.');
    need(E.inVillage(p), 'List goods at the auction house in the village.');
    need(C.ITEMS[a.item] && C.ITEMS[a.priceItem], 'Pick what you sell and what you want for it.');
    need(a.item !== a.priceItem, 'Selling something for itself? No.');
    const n = Math.floor(a.priceN || 0); need(n > 0 && n <= 999, 'Set a price.');
    const per = Math.max(1, Math.floor(a.per || 1));
    const ls = state.market.listings;
    const old = ls.findIndex((L) => L.seller === p.id && L.item === a.item);
    const L = { id: 'l' + state.nextId++, seller: p.id, item: a.item, per, price: { item: a.priceItem, n }, max: a.max ? Math.floor(a.max) : null, season: state.season };
    if (old >= 0) ls.splice(old, 1, L); else ls.push(L);
    ctx.msg('Listed ' + C.ITEMS[a.item].name.toLowerCase() + ': ' + per + ' for ' + n + ' ' + C.ITEMS[a.priceItem].name.toLowerCase() + '. Stock comes from your storage.');
  };
  A.unlist = (state, a, ctx, p) => {
    const i = state.market.listings.findIndex((L) => L.id === a.id && L.seller === p.id);
    need(i >= 0, 'No such listing.'); state.market.listings.splice(i, 1);
  };
  A.buy = (state, a, ctx, p) => {
    need(E.built(state, 'auction_house'), 'There is no auction house.');
    need(E.inVillage(p), 'Buy at the auction house in the village.');
    const L = state.market.listings.find((x) => x.id === a.id); need(L, 'That offer is gone.');
    need(L.seller !== p.id, 'That is your own listing.');
    const lots = Math.max(1, Math.floor(a.lots || 1));
    const avail = Math.floor(E.listingStock(state, L) / L.per);
    need(avail >= lots, 'Only ' + avail + ' lot' + (avail === 1 ? '' : 's') + ' in stock.');
    const cost = L.price.n * lots, have = p.storage[L.price.item] || 0;
    need(have >= cost, 'You need ' + cost + ' ' + C.ITEMS[L.price.item].name.toLowerCase() + ' in your village storage (you have ' + have + ' there). Trades only use what is in storage.');
    const seller = state.players[L.seller];
    const tax = Math.floor(cost * E.auctionTax(seller, state));
    addItems(p.storage, { [L.price.item]: -cost });
    addItems(seller.storage, { [L.item]: -L.per * lots });
    addItems(seller.storage, { [L.price.item]: cost - tax });
    if (tax) { if (L.price.item === 'coin') state.treasury += tax; else giveToVillage(state, L.price.item, tax); }
    addItems(p.storage, { [L.item]: L.per * lots });
    countTrade(state, { [L.item]: lots, [L.price.item]: lots });
    tradeXpBoth(state, p, seller, tradeWorth({ [L.item]: L.per * lots, [L.price.item]: cost }), ctx);
    ctx.msg('Bought ' + L.per * lots + ' ' + C.ITEMS[L.item].name.toLowerCase() + ' from ' + seller.name + '. It is in your storage.');
    logTo(state, seller, p.name + ' bought ' + L.per * lots + ' ' + C.ITEMS[L.item].name.toLowerCase() + ' from you for ' + cost + ' ' + C.ITEMS[L.price.item].name.toLowerCase() + (tax ? ' (' + tax + ' went to the village as tax)' : '') + '. Payment is in your storage.');
  };

  A.accept = (state, a, ctx, p) => {
    need(E.inVillage(p), 'Quests are taken in the village.');
    const q = state.board.find((x) => x.id === a.qid); need(q, 'That quest is gone.');
    need(!p.quests.some((x) => x.id === q.id) && !p.questsDone[q.id], 'You already took that one.');
    need(p.quests.length < C.MAX_ACTIVE_QUESTS, 'You can only carry ' + C.MAX_ACTIVE_QUESTS + ' quests at once.');
    p.quests.push({ ...q, base: questBase(p, q) });
  };
  A.abandon = (state, a, ctx, p) => { p.quests = p.quests.filter((x) => x.id !== a.qid); };
  A.turnIn = (state, a, ctx, p) => {
    need(E.inVillage(p), 'Hand quests in at the village.');
    let q, starter = false;
    if (p.starter_q && p.starter_q.id === a.qid) { q = p.starter_q; starter = true; }
    else q = p.quests.find((x) => x.id === a.qid);
    need(q, 'No such quest.');
    need(E.questProgress(state, p, q) >= q.n, 'Not done yet.');
    if (q.type === 'deliver') {
      if (q.item === '@food') {
        let left = q.n;
        for (const k of foodItemsIn(p.inv)) { const take = Math.min(left, p.inv[k]); addItems(p.inv, { [k]: -take }); giveToVillage(state, k, take); left -= take; if (!left) break; }
      } else { addItems(p.inv, { [q.item]: -q.n }); giveToVillage(state, q.item, q.n); }
    }
    addXp(state, p, q.skill, q.xp, ctx);
    addItems(p.inv, q.reward || {});
    p.renown += 1;
    ctx.msg(C.GIVERS[q.giver].name + ' thanks you.' + (Object.keys(q.reward || {}).length ? ' Reward: ' + fmtItems(q.reward) + '.' : ''));
    if (starter) {
      p.starter++;
      const next = C.STARTER_QUESTS[p.starter];
      p.starter_q = next ? { ...next, base: questBase(p, next) } : null;
    } else { p.quests = p.quests.filter((x) => x !== q); p.questsDone[q.id] = true; }
  };

  // ---------- named places ----------
  // A place is a connected body of the same terrain (a forest, a lake, a range of hills...) among the hexes
  // generated so far. Names are pinned to the hex they were given from (state.places[key]); if two named
  // bodies grow together, the older name wins. A name is private to its giver until any hex of the place
  // is on the town map; then everyone sees it.
  E.regionMap = (state) => {
    const comp = {}, list = {};
    for (const k of Object.keys(state.tiles)) {
      if (comp[k] !== undefined) continue;
      const t = state.tiles[k]; if (t.t === 'village') continue;
      const id = k, keys = [k]; comp[k] = id;
      for (let i = 0; i < keys.length; i++) {
        const c = state.tiles[keys[i]];
        for (const [a, b] of E.neighbors(c.q, c.r)) { const nk = E.key(a, b), nt = state.tiles[nk]; if (nt && nt.t === t.t && comp[nk] === undefined) { comp[nk] = id; keys.push(nk); } }
      }
      list[id] = keys;
    }
    return { comp, list };
  };
  // The name record that counts for this place (oldest), or null.
  E.placeRecord = (state, rm, id) => {
    let best = null;
    for (const k of rm.list[id] || []) { const r = (state.places || {})[k]; if (r && (!best || r.n < best.r.n)) best = { k, r }; }
    return best;
  };
  E.placePublic = (state, rm, id) => (rm.list[id] || []).some((k) => state.town.known[k]);
  // What a player sees as the name (townOnly = the town map view).
  E.placeName = (state, rm, id, p, townOnly) => {
    const b = E.placeRecord(state, rm, id); if (!b) return null;
    if (E.placePublic(state, rm, id) || (!townOnly && p && b.r.by === p.id)) return b.r.name;
    return null;
  };
  A.namePlace = (state, a, ctx, p) => {
    const t = state.tiles[a.key];
    need(t && E.knows(state, p, a.key), "You don't know that hex.");
    need(t.t !== 'village', 'The village already has a name.');
    const name = String(a.name || '').replace(/[<>"&]/g, '').replace(/\s+/g, ' ').trim();
    need(name.length >= 2 && name.length <= 24, 'Names are 2 to 24 letters.');
    const rm = E.regionMap(state), id = rm.comp[a.key], b = E.placeRecord(state, rm, id);
    if (b && b.r.by !== p.id) throw new Error(E.placePublic(state, rm, id) ? 'This place is already called ' + b.r.name + '.' : 'Someone has already named this place.');
    state.places = state.places || {};
    for (const k of rm.list[id]) if (state.places[k] && state.places[k].by === p.id) delete state.places[k];
    state.placeSeq = (state.placeSeq || 0) + 1;
    state.places[a.key] = { name, by: p.id, season: state.season, n: b ? b.r.n : state.placeSeq };
    const pub = E.placePublic(state, rm, id);
    ctx.msg('You name this ' + C.TERRAIN[t.t].name.toLowerCase() + ' "' + name + '".' + (pub ? ' It is on the town map, so everyone sees the name.' : ' Others will see the name once any of it is on the town map.'));
    if (pub) logAll(state, p.name + ' named a ' + C.TERRAIN[t.t].name.toLowerCase() + ': ' + name + '.');
  };

  A.shareMap = (state, a, ctx, p) => {
    need(E.inVillage(p), "The town map hangs in the Elder's hall.");
    const rm = state.places && Object.keys(state.places).length ? E.regionMap(state) : null;
    const wasPublic = rm ? new Set(Object.keys(rm.list).filter((id) => E.placePublic(state, rm, id))) : null;
    let hexes = 0, pois = 0;
    for (const k of a.keys || []) {
      if (!p.known[k]) continue;
      if (!state.town.known[k]) { state.town.known[k] = 1; state.town.by[k] = p.id; hexes++; }
      const mine = p.found[k] || [];
      const town = state.town.pois[k] || (state.town.pois[k] = []);
      for (const i of mine) if (!town.includes(i)) { town.push(i); pois++; }
    }
    need(hexes + pois > 0, 'Nothing new to add.');
    if (rm) for (const id of Object.keys(rm.list)) {
      if (wasPublic.has(id) || !E.placePublic(state, rm, id)) continue;
      const b = E.placeRecord(state, rm, id); if (!b) continue;
      const by = state.players[b.r.by];
      logAll(state, 'New on the town map: ' + b.r.name + ', a ' + C.TERRAIN[state.tiles[b.k].t].name.toLowerCase() + (by ? ' named by ' + by.name : '') + '.');
    }
    p.stats.charted += hexes;
    addXp(state, p, 'scouting', hexes * 6 + pois * 4, ctx);
    const tierBonus = (a.keys || []).reduce((s, k) => s + (state.tiles[k] ? state.tiles[k].tier : 0), 0);
    p.renown += Math.floor((hexes + pois + tierBonus) / 4);
    ctx.msg('You add ' + hexes + ' hexes and ' + pois + ' places to the town map.');
    if (hexes >= 3) logAll(state, p.name + ' added ' + hexes + ' hexes to the town map.');
  };

  // ---------- hired hands ----------
  E.hireLvl = (h, sk) => Math.min(C.HIRE.cap, levelFromXp((h.skills || {})[sk] || 0));
  E.hireBest = (h) => Math.max(...C.HIRE_SKILLS.map((k) => E.hireLvl(h, k)));
  E.hireWage = (h) => Math.max(1, C.HIRE.wage + Math.floor(E.hireBest(h) / 10) + ((C.HIRE_TRAITS[h.trait] || {}).wage || 0) - (h.wageCut || 0));
  E.hireLimit = (p) => (p.house ? C.HIRE.limitHouse : C.HIRE.limitNoHouse);
  // Helpers eat real meals: cooked or baked food (bread, cooked meat or fish, rations, a cook's dishes), not raw goods.
  // made by a recipe (not food): what the village pays for when given to a public building
  let CRAFTED = null;
  E.isCrafted = (k) => { if (!CRAFTED) { CRAFTED = new Set(); for (const R of C.RECIPES) for (const o of Object.keys(R.out)) if (!C.ITEMS[o].food && !C.ITEMS[o].villageFood) CRAFTED.add(o); } return CRAFTED.has(k); };
  E.commissionFor = (k, n) => (E.isCrafted(k) ? Math.floor((C.VALUES[k] || 0) * n * C.COMMISSION / C.VALUES.bread) : 0);
  E.isHelperMeal = (k) => { const I = C.ITEMS[k]; return !!(I && I.villageFood && I.food && k !== 'berries'); };
  E.mealValue = (box) => Object.entries(box || {}).reduce((s, [k, n]) => s + (E.isHelperMeal(k) ? C.ITEMS[k].villageFood * n : 0), 0);
  E.foodValue = (box) => Object.entries(box || {}).reduce((s, [k, n]) => s + (C.ITEMS[k] && C.ITEMS[k].villageFood ? C.ITEMS[k].villageFood * n : 0), 0);
  // Pay food worth `amount` from storage first, then the bag. All or nothing. Cheapest food goes first.
  function payFood(p, amount, useBag) {
    const boxes = useBag ? [p.storage, p.inv] : [p.storage];
    if (boxes.reduce((s, b) => s + E.mealValue(b), 0) < amount) return false;
    let left = amount;
    for (const b of boxes) {
      const foods = Object.keys(b).filter((k) => E.isHelperMeal(k) && b[k] > 0).sort((x, y) => C.ITEMS[x].villageFood - C.ITEMS[y].villageFood);
      for (const k of foods) while (left > 0 && b[k] > 0) { addItems(b, { [k]: -1 }); left -= C.ITEMS[k].villageFood; }
    }
    return true;
  }
  E.hireCandidates = (state) => {
    const rng = makeRng(state.seed + '|cands|' + state.season);
    const taken = new Set(Object.values(state.players).flatMap((o) => (o.hires || []).map((h) => h.name)));
    const names = C.HIRE_NAMES.filter((n) => !taken.has(n));
    const out = [];
    for (let i = 0; i < C.HIRE.candidates && names.length; i++) {
      const name = names.splice(Math.floor(rng() * names.length), 1)[0];
      const skill = rng.pick(C.HIRE_SKILLS), trait = rng.pick(Object.keys(C.HIRE_TRAITS));
      out.push({ i, name, skill, trait, gone: ((state.candsTaken || {})[state.season] || []).includes(i) });
    }
    // the pick of the season: more skilled and hard-working, and only works for someone the village respects
    if (names.length) {
      const i = C.HIRE.candidates, name = names.splice(Math.floor(rng() * names.length), 1)[0];
      out.push({ i, name, skill: rng.pick(C.HIRE_SKILLS), trait: rng.pick(['diligent', 'quick', 'frugal']), lvl: C.HIRE.goodSkill + 6, need: C.RENOWN.pickyAt, gone: ((state.candsTaken || {})[state.season] || []).includes(i) });
    }
    return out;
  };
  const findHand = (p, id) => { const h = (p.hires || []).find((x) => x.id === id); need(h, 'No such helper.'); return h; };
  A.hireHand = (state, a, ctx, p) => {
    need(E.inVillage(p), "Hire helpers at the Elder's hall.");
    p.hires = p.hires || [];
    need(p.hires.length < E.hireLimit(p), p.house ? 'You have room for ' + C.HIRE.limitHouse + ' helpers.' : 'Without a house you can keep only ' + C.HIRE.limitNoHouse + ' helper. Build a house for room for ' + C.HIRE.limitHouse + '.');
    need(E.workersUsed(state) < E.workersTotal(state), 'Nobody in the village is free to work for you. The village needs more people.');
    const c = E.hireCandidates(state).find((x) => x.i === a.cand); need(c && !c.gone, 'Someone already hired them.');
    need(!c.need || p.renown >= c.need, c.name + ' only works for someone the village respects (' + c.need + ' renown; you have ' + Math.floor(p.renown) + ').');
    const h = { id: 'h' + state.nextId++, name: c.name, trait: c.trait, skills: { [c.skill]: C.xpForLevel(c.lvl || C.HIRE.goodSkill) }, order: null, tool: null, wear: 0, owed: 0, hired: state.season, last: '', wageCut: p.renown >= C.RENOWN.wageCutAt ? 1 : 0 };
    const wage = E.hireWage(h);
    need(payFood(p, wage, true), c.name + ' wants ' + wage + ' food worth of meals up front: bread, cooked meat or fish, rations or a cook\'s dish (raw food does not count).');
    ((state.candsTaken = state.candsTaken || {})[state.season] = state.candsTaken[state.season] || []).push(c.i);
    p.hires.push(h);
    ctx.msg(c.name + ' works for you now. Give them an order and, if the work needs one, a tool.');
    logAll(state, p.name + ' hired ' + c.name + '.');
  };
  E.ORDER_TYPES = ['gather', 'craft', 'build', 'fields', 'road', 'rest'];
  // Why an order cannot run right now (null if it can).
  E.orderProblem = (state, p, h, o) => {
    if (!o || o.type === 'rest') return null;
    const S = E.seasonDef(state);
    if (o.type === 'gather') {
      const t = state.tiles[o.key], P = t && t.pois[o.poi]; if (!P) return 'That spot is gone.';
      if (t.tier > 0 && !E.isProtected(state, o.key)) return 'Helpers only work in the safe lands or on hexes the village protects.';
      if (!E.foundPois(state, p, o.key).includes(o.poi)) return 'You have not found that spot.';
      const D = C.POIS[P.type]; if (D.kind !== 'gather') return 'Nothing to gather there.';
      if (!E.growsNow(state, P)) return 'Out of season: it grows in ' + E.growSeasonsText(P.type === 'herbs' ? P.herb : D.item) + '.';
      if (E.hireLvl(h, D.skill) < D.lvl) return 'Needs ' + C.SKILLS[D.skill].name + ' ' + D.lvl + '.';
      if (h.tool && C.ITEMS[h.tool].broken) return 'Their ' + C.ITEMS[C.ITEMS[h.tool].broken].name.toLowerCase() + ' is broken. Take it back and get it repaired.';
      if (E.TOOL_SKILLS[D.skill] && !(h.tool && C.ITEMS[h.tool].tool === D.skill)) return 'Needs ' + E.TOOL_SKILLS[D.skill] + '. Give them one.';
      if (D.skill === 'hunting' && !Object.keys(p.storage).some((k) => C.ITEMS[k].arrow && p.storage[k] > 0)) return 'Needs arrows in your storage.';
      return null;
    }
    if (o.type === 'craft') {
      const R = C.RECIPES.find((x) => x.id === o.recipe); if (!R) return 'Unknown recipe.';
      if (!E.knowsRecipe(p, R) || !E.hasProfession(p, R)) return 'You do not know that recipe yourself.';
      if (E.hireLvl(h, R.skill) < R.lvl) return 'Needs ' + C.SKILLS[R.skill].name + ' ' + R.lvl + ' (they have ' + E.hireLvl(h, R.skill) + ').';
      if (R.where !== 'any' && R.where !== 'fire' && !E.built(state, R.where)) return 'Needs the ' + C.BUILDINGS[R.where].name.toLowerCase() + '.';
      if (R.tool && h.tool !== R.tool) return 'Needs a ' + C.ITEMS[R.tool].name.toLowerCase() + '. Give them one.';
      if (!hasItems(p.storage, R.in)) return 'Missing materials in your storage: ' + fmtItems(R.in) + ' each.';
      return null;
    }
    if (o.type === 'build') {
      const pr = state.village.projects.find((x) => x.id === o.project); if (!pr) return 'That building is finished or gone.';
      if (pr.owner && pr.owner !== p.id) return 'That is someone else\'s house.';
      if (pr.work >= pr.workNeed) return 'No more work needed there; it waits for materials.';
      if (pr.work >= E.workCap(pr)) return 'Waiting for materials: work can only keep up with what has been delivered.';
      return null;
    }
    if (o.type === 'fields') {
      if (!S.fields) return 'The fields are frozen in winter.';
      if (state.village.fieldsWork >= E.fieldsCap(state)) return 'The fields have all the work they can use this year.';
      return null;
    }
    if (o.type === 'road') {
      const t = state.tiles[o.key]; if (!t || !p.known[o.key]) return 'You do not know that hex.';
      if (t.tier > 1 && !E.isProtected(state, o.key)) return 'Helpers will not work out in the wilds (only the safe lands, the borderlands and protected land).';
      const R = C.ROADS[E.roadNext(state, t) || 0];
      return E.roadProblem(state, o.key, R && R.mat ? p.storage[R.mat] || 0 : undefined);
    }
    return 'Unknown order.';
  };
  A.orderHand = (state, a, ctx, p) => {
    const h = findHand(p, a.hid);
    const o = a.order && E.ORDER_TYPES.includes(a.order.type) ? a.order : null; need(o, 'Pick an order.');
    const clean = o.type === 'gather' ? { type: 'gather', key: o.key, poi: +o.poi } : o.type === 'craft' ? { type: 'craft', recipe: o.recipe } : o.type === 'build' ? { type: 'build', project: o.project } : o.type === 'road' ? { type: 'road', key: String(o.key) } : { type: o.type };
    const prob = E.orderProblem(state, p, h, clean);
    h.order = clean;
    ctx.msg(h.name + ': "' + (clean.type === 'rest' ? 'A season off? Gladly."' : 'Will do."') + (prob ? ' (For now: ' + prob + ')' : ''));
  };
  A.giveHandTool = (state, a, ctx, p) => {
    need(E.inVillage(p), 'Hand tools over in the village.');
    const h = findHand(p, a.hid), I = C.ITEMS[a.item]; need(I && (I.tool || I.dur || a.item === 'cooking_kit'), 'That is not a tool.');
    const from = (p.inv[a.item] || 0) > 0 ? p.inv : (p.storage[a.item] || 0) > 0 ? p.storage : null; need(from, 'You do not have one.');
    const fromStoreWear = from === p.storage ? takeWorn(p, a.item, 1, p.storage[a.item], 'storage') : [];
    if (h.tool) { addItems(p.storage, { [h.tool]: 1 }); putWorn(p, h.tool, h.wear, 'storage'); }
    addItems(from, { [a.item]: -1 });
    h.tool = a.item; h.wear = from === p.inv && p.wear && p.wear[a.item] && !p.inv[a.item] ? p.wear[a.item] : fromStoreWear[0] || 0;
    if (from === p.inv && !p.inv[a.item] && p.wear) delete p.wear[a.item];
    ctx.msg(h.name + ' takes the ' + I.name.toLowerCase() + '.');
  };
  A.takeHandTool = (state, a, ctx, p) => {
    need(E.inVillage(p), 'Take tools back in the village.');
    const h = findHand(p, a.hid); need(h.tool, 'They have no tool.');
    addItems(p.inv, { [h.tool]: 1 }); if (h.wear && C.ITEMS[h.tool].dur) { p.wear = p.wear || {}; p.wear[h.tool] = Math.max(p.wear[h.tool] || 0, h.wear); }
    ctx.msg('You take back the ' + C.ITEMS[h.tool].name.toLowerCase() + '.'); h.tool = null; h.wear = 0;
  };
  // What you pay a helper each season. Default: any food (cheapest first) worth what they ask.
  // Or name a good and an amount: they take it and judge it by its value against what they ask.
  E.handAsk = (h) => E.hireWage(h) * C.HIRE.valuePerFood;
  E.handPayValue = (h) => (h.pay ? (C.VALUES[h.pay.item] || 0) * h.pay.n : E.handAsk(h));
  E.handPayRatio = (h) => { const ask = E.handAsk(h); return ask ? E.handPayValue(h) / ask : 1; };
  E.handWorkMult = (h) => { const r = E.handPayRatio(h); return r >= C.HIRE.generous ? C.HIRE.generousWork : r >= 1 ? 1 : Math.max(C.HIRE.stingyFloor, r); };
  A.setHandPay = (state, a, ctx, p) => {
    const h = findHand(p, a.hid);
    if (!a.item) { h.pay = null; ctx.msg(h.name + ' will be paid in food again, ' + E.hireWage(h) + ' worth a season.'); return; }
    need(a.item === 'coin' ? E.coinsOn(state) : E.isHelperMeal(a.item), a.item === 'coin' ? 'There are no coins yet.' : 'Helpers want real meals: bread, cooked meat or fish, rations or a cook\'s dish' + (E.coinsOn(state) ? ', or coins.' : '.'));
    const n = Math.max(1, Math.floor(a.n || 1));
    h.pay = { item: a.item, n };
    const r = E.handPayRatio(h);
    ctx.msg(h.name + ' will take ' + n + ' ' + C.ITEMS[a.item].name.toLowerCase() + ' a season. ' + (r >= C.HIRE.generous ? 'Generous: they will work harder.' : r >= 1 ? 'Fair pay.' : r >= C.HIRE.stingyFloor ? 'Less than they ask: they will work slower.' : 'Far too little: they count it as unpaid.'));
  };
  A.payHand = (state, a, ctx, p) => {
    const h = findHand(p, a.hid); need(h.owed > 0, h.name + ' is paid up.');
    const due = E.hireWage(h) * h.owed;
    need(payFood(p, due, E.inVillage(p)), 'You need ' + due + ' food worth of meals' + (E.inVillage(p) ? '' : ' in your storage') + '.');
    h.owed = 0; ctx.msg('You pay ' + h.name + ' what you owe. They look relieved.');
  };
  A.dismissHand = (state, a, ctx, p) => {
    const h = findHand(p, a.hid);
    if (h.tool) { addItems(p.storage, { [h.tool]: 1 }); putWorn(p, h.tool, h.wear, 'storage'); }
    p.hires = p.hires.filter((x) => x !== h);
    ctx.msg(h.name + ' goes back to village life.' + (h.tool ? ' Their tool is in your storage.' : ''));
  };
  // One season of work for a helper. Goods go to the owner's storage.
  function handWork(state, p, h) {
    const o = h.order; if (!o || o.type === 'rest') { h.last = o ? 'Took the season off.' : 'Waited for orders.'; return; }
    const prob = E.orderProblem(state, p, h, o); if (prob) { h.last = 'Could not work: ' + prob; return; }
    const T = C.HIRE_TRAITS[h.trait] || {};
    let pts = Math.round(C.HIRE.work * (T.work || 1) * (h.owed ? C.HIRE.lateWork : E.handWorkMult(h)));
    const rng = makeRng(state.seed + '|hand|' + h.id + '|' + state.season);
    const xpMul = T.xp || 1, got = {}, ctx = { msg: () => {} };
    const xp = (sk, n) => { h.skills[sk] = Math.min(C.xpForLevel(C.HIRE.cap), (h.skills[sk] || 0) + Math.round(n * xpMul)); };
    const before = {};
    for (const sk of C.HIRE_SKILLS) before[sk] = E.hireLvl(h, sk);
    let rounds = 0, stop = '';
    const wearTool = () => {
      const I = C.ITEMS[h.tool]; if (!I || !I.dur) return;
      h.wear++; if (h.wear >= I.dur) { h.tool = h.tool + '_broken'; h.wear = 0; stop = 'their ' + I.name.toLowerCase() + ' broke'; }
    };
    if (o.type === 'gather') {
      const t = state.tiles[o.key], P = t.pois[o.poi], D = C.POIS[P.type], S = E.seasonDef(state);
      while (pts >= C.HIRE_COST.gather && !stop) {
        if (E.orderProblem(state, p, h, o)) break;
        if (E.weight(p.storage) >= E.storageCap(p)) { stop = 'your storage is full'; break; }
        pts -= C.HIRE_COST.gather; rounds++;
        if (D.skill === 'hunting') { const ar = Object.keys(p.storage).find((k) => C.ITEMS[k].arrow && p.storage[k] > 0); addItems(p.storage, { [ar]: -1 }); }
        const I = h.tool ? C.ITEMS[h.tool] : null;
        if (I && I.dur) wearTool();
        if (I && I.crude && rng() >= E.CRUDE_SUCCESS) { xp(D.skill, D.xp / 4); continue; }
        let n = 1 + Math.max(0, Math.floor((E.hireLvl(h, D.skill) - D.lvl) / 12)) + (I && I.bonus ? I.bonus : 0) + (S.mods[D.skill] || 0) + (D.yieldBonus || 0) + (rng() < 0.4 ? 1 : 0);
        n = Math.max(1, n);
        got[E.poiItem(P)] = (got[E.poiItem(P)] || 0) + n;
        for (const [it, ch] of Object.entries(D.extra || {})) { let m = 0; for (let i = 0; i < n; i++) if (rng() < ch) m++; if (m) got[it] = (got[it] || 0) + m; }
        xp(D.skill, D.xp * n);
      }
      addItems(p.storage, got);
    } else if (o.type === 'craft') {
      const R = C.RECIPES.find((x) => x.id === o.recipe);
      const st = E.stationFor(p, R);
      const cc = C.HIRE_COST.craft * (R.ap || 1);
      while (pts >= cc && !stop) {
        if (!hasItems(p.storage, R.in)) { stop = 'materials ran out'; break; }
        if (R.tool && h.tool !== R.tool) break;
        pts -= cc; rounds++;
        addItems(p.storage, R.in, -1); addItems(p.storage, R.out);
        for (const [k, n] of Object.entries(R.out)) got[k] = (got[k] || 0) + n;
        if (st && p.storage.firewood > 0) { addItems(p.storage, { firewood: -1 }); if (rng() < E.fx(p, 'craftExtra', R.skill)) { addItems(p.storage, R.out); for (const [k, n] of Object.entries(R.out)) got[k] += n; } }
        if (R.tool) wearTool();
        xp(R.skill, R.xp);
      }
    } else if (o.type === 'build') {
      const pr = state.village.projects.find((x) => x.id === o.project);
      while (pts >= C.HIRE_COST.build && pr.work < E.workCap(pr)) {
        pts -= C.HIRE_COST.build; rounds++;
        pr.work = Math.min(E.workCap(pr), Math.round((pr.work + 1 + E.hireLvl(h, 'construction') / 10) * 10) / 10);
        xp('construction', 20);
      }
      finishIfDone(state, pr, { msg: () => {} });
    } else if (o.type === 'road') {
      while (pts >= C.HIRE_COST.build && !stop) {
        const t = state.tiles[o.key], n = E.roadNext(state, t), R = n && C.ROADS[n];
        if (!R || E.roadProblem(state, o.key, R.mat ? p.storage[R.mat] || 0 : undefined)) { stop = R && R.mat ? 'no ' + C.ITEMS[R.mat].name.toLowerCase() + ' in your storage' : 'the road is as good as it gets for now'; break; }
        pts -= C.HIRE_COST.build; rounds++;
        if (R.mat) addItems(p.storage, { [R.mat]: -1 });
        const done = roadShift(state, o.key, 1 + E.hireLvl(h, 'construction') / 10, p.name + "'s helper " + h.name, rng);
        xp('construction', 20);
        if (done) got['road'] = 1;
      }
      delete got.road;
    } else if (o.type === 'fields') {
      const v = state.village, by = (v.fieldsBy = v.fieldsBy || {});
      while (pts >= C.HIRE_COST.fields && v.fieldsWork < E.fieldsCap(state)) {
        pts -= C.HIRE_COST.fields; rounds++;
        const w = r1(1 + E.hireLvl(h, 'farming') / 10);
        v.fieldsWork = Math.round((v.fieldsWork + w) * 10) / 10; by[p.id] = Math.round(((by[p.id] || 0) + w) * 10) / 10;
        xp('farming', 18);
      }
    }
    const ups = C.HIRE_SKILLS.filter((sk) => E.hireLvl(h, sk) > before[sk]).map((sk) => C.SKILLS[sk].name + ' ' + E.hireLvl(h, sk));
    const what = o.type === 'road' ? rounds + ' shifts on the road at ' + o.key : o.type === 'build' ? rounds + ' shifts on the building' : o.type === 'fields' ? rounds + ' shifts in the fields' : Object.keys(got).length ? (o.type === 'craft' ? 'made ' : 'brought ') + fmtItems(got) + ' to your storage' : 'nothing came of it';
    h.last = (h.owed ? 'Worked slowly (unpaid). ' : '') + what.charAt(0).toUpperCase() + what.slice(1) + '.' + (stop ? ' Stopped: ' + stop + '.' : '') + (ups.length ? ' Now ' + ups.join(', ') + '.' : '');
    h.got = got;
  }
  function payHands(state, p) {
    for (const h of (p.hires || []).slice()) {
      if (h.pay && !(E.isHelperMeal(h.pay.item) || (h.pay.item === 'coin' && E.coinsOn(state)))) { h.pay = null; logTo(state, p, h.name + ' only takes real meals now, so you pay them in meals again.'); }
      const wage = E.hireWage(h), due = wage * (1 + h.owed);
      // pay in the goods you chose (from storage, and your bag if you are home); back pay is always food
      if (h.pay && E.handPayRatio(h) >= C.HIRE.stingyFloor) {
        const it = h.pay.item, n = h.pay.n, home = E.inVillage(p), have = (p.storage[it] || 0) + (home ? p.inv[it] || 0 : 0);
        if (have >= n && (!h.owed || payFood(p, wage * h.owed, home))) {
          const fromSt = Math.min(n, p.storage[it] || 0); addItems(p.storage, { [it]: -fromSt }); if (n > fromSt) addItems(p.inv, { [it]: -(n - fromSt) });
          if (h.owed) logTo(state, p, h.name + ' got the pay you owed. All square.'); h.owed = 0; continue;
        }
      } else if (!h.pay && payFood(p, due, E.inVillage(p))) { if (h.owed) logTo(state, p, h.name + ' got the pay you owed. All square.'); h.owed = 0; continue; }
      const grace = C.HIRE.grace + ((C.HIRE_TRAITS[h.trait] || {}).grace || 0);
      if (h.owed >= grace) {
        if (h.tool) { addItems(p.storage, { [h.tool]: 1 }); putWorn(p, h.tool, h.wear, 'storage'); }
        p.hires = p.hires.filter((x) => x !== h);
        logTo(state, p, h.name + ' quit: you owed them ' + h.owed + ' season' + (h.owed > 1 ? 's' : '') + ' of pay and could not pay again.' + (h.tool ? ' They left your ' + C.ITEMS[h.tool].name.toLowerCase() + ' in your storage.' : ''));
        logAll(state, h.name + ' quit working for ' + p.name + ' over unpaid wages.');
      } else {
        h.owed++;
        logTo(state, p, 'You could not pay ' + h.name + ' (' + (h.pay ? h.pay.n + ' ' + C.ITEMS[h.pay.item].name.toLowerCase() + (E.handPayRatio(h) < C.HIRE.stingyFloor ? ', which they call no pay at all' : '') : wage + ' food') + '). They will work slower, and next season they want their pay plus ' + wage * h.owed + ' food owed in your storage or they quit.');
      }
    }
  }

  // ---------- the trade board: public offers and requests ----------
  // A 'sell' offer: n of an item from the poster's village storage, for a price, up to `lots` times.
  //   Anyone in the village takes some lots; goods move straight from storage, so the poster can be away.
  // A 'buy' request: the poster wants n of an item and has set the payment aside (escrow), up to `lots` times.
  //   Anyone in the village fills some lots and is paid from the escrow.
  E.offerLots = (state, o) => {
    if (o.kind === 'buy') return o.lots;
    const sp = state.players[o.by]; if (!sp) return 0;
    return Math.min(o.lots, Math.floor((sp.storage[o.item] || 0) / o.n));
  };
  const cleanPrice = (state, it) => (it === 'coin' ? E.coinsOn(state) : !!(C.ITEMS[it] && C.VALUES[it] && !C.ITEMS[it].scroll));
  A.postOffer = (state, a, ctx, p) => {
    need(E.inVillage(p), 'Post on the trade board in the village.');
    need(a.kind === 'sell' || a.kind === 'buy', 'Offer or request?');
    const item = a.item, n = clamp(Math.floor(a.n || 0), 1, 999), pi = a.priceItem, pn = clamp(Math.floor(a.priceN || 0), 1, 9999), lots = clamp(Math.floor(a.lots || 1), 1, 999);
    need(C.ITEMS[item] && item !== 'coin', 'Pick an item.');
    need(cleanPrice(state, pi), E.coinsOn(state) ? 'Pick what you want in return.' : 'Pick goods to ask for (no coins exist yet).');
    need(pi !== item, 'Ask for something else in return.');
    state.offers = state.offers || [];
    need(state.offers.filter((o) => o.by === p.id).length < 12, 'You have 12 posts up already. Take one down first.');
    const o = { id: 'o' + state.nextId++, by: p.id, kind: a.kind, item, n, price: { item: pi, n: pn }, lots, season: state.season };
    if (a.kind === 'sell') {
      need((p.storage[item] || 0) >= n, 'Put at least ' + n + ' ' + C.ITEMS[item].name.toLowerCase() + ' in your village storage first. Offers sell straight from storage.');
    } else {
      const total = pn * lots;
      const have = (p.storage[pi] || 0) + (p.inv[pi] || 0);
      need(have >= total, 'You need ' + total + ' ' + (pi === 'coin' ? 'coins' : C.ITEMS[pi].name.toLowerCase()) + ' set aside to pay for it (you have ' + have + ').');
      const fromSt = Math.min(total, p.storage[pi] || 0); addItems(p.storage, { [pi]: -fromSt }); addItems(p.inv, { [pi]: -(total - fromSt) });
      o.escrow = total;
    }
    state.offers.push(o);
    ctx.msg(a.kind === 'sell' ? 'On the trade board: ' + n + ' ' + C.ITEMS[item].name.toLowerCase() + ' for ' + pn + ' ' + (pi === 'coin' ? 'coins' : C.ITEMS[pi].name.toLowerCase()) + (lots > 1 ? ', up to ' + lots + ' times.' : ', once.') : 'Request posted. The payment is set aside until someone fills it or you take it down.');
  };
  A.cancelOffer = (state, a, ctx, p) => {
    const i = (state.offers || []).findIndex((o) => o.id === a.id && o.by === p.id); need(i >= 0, 'No such post.');
    const o = state.offers.splice(i, 1)[0];
    if (o.kind === 'buy' && o.escrow) addItems(p.storage, { [o.price.item]: o.escrow });
    ctx.msg('Taken down.' + (o.kind === 'buy' && o.escrow ? ' The payment is back in your storage.' : ''));
  };
  A.takeOffer = (state, a, ctx, p) => {
    need(E.inVillage(p), 'The trade board is in the village.');
    const o = (state.offers || []).find((x) => x.id === a.id); need(o, 'That post is gone.');
    need(o.by !== p.id, 'That is your own post.');
    const other = state.players[o.by]; need(other, 'That post is gone.');
    const k = clamp(Math.floor(a.lots || 1), 1, E.offerLots(state, o)); need(k >= 1 && E.offerLots(state, o) >= 1, 'Nothing left on that post.');
    const pi = o.price.item, pay = o.price.n * k, goods = o.n * k;
    const takeFrom = (who, it, n) => { const fromInv = Math.min(n, who.inv[it] || 0); addItems(who.inv, { [it]: -fromInv }); addItems(who.storage, { [it]: -(n - fromInv) }); };
    if (o.kind === 'sell') {
      need((p.inv[pi] || 0) + (p.storage[pi] || 0) >= pay, 'You need ' + pay + ' ' + (pi === 'coin' ? 'coins' : C.ITEMS[pi].name.toLowerCase()) + '.');
      takeFrom(p, pi, pay); addItems(other.storage, { [pi]: pay });
      addItems(other.storage, { [o.item]: -goods }); addItems(p.inv, { [o.item]: goods });
      o.lots -= k;
      ctx.msg('You traded ' + pay + ' ' + (pi === 'coin' ? 'coins' : C.ITEMS[pi].name.toLowerCase()) + ' for ' + goods + ' ' + C.ITEMS[o.item].name.toLowerCase() + ' from ' + other.name + '.');
      logTo(state, other, p.name + ' took your offer: ' + goods + ' ' + C.ITEMS[o.item].name.toLowerCase() + ' for ' + pay + ' ' + (pi === 'coin' ? 'coins' : C.ITEMS[pi].name.toLowerCase()) + ' (in your storage).');
    } else {
      need((p.inv[o.item] || 0) + (p.storage[o.item] || 0) >= goods, 'You need ' + goods + ' ' + C.ITEMS[o.item].name.toLowerCase() + '.');
      takeFrom(p, o.item, goods); addItems(other.storage, { [o.item]: goods });
      addItems(p.inv, { [pi]: pay }); o.escrow -= pay; o.lots -= k;
      ctx.msg('You gave ' + other.name + ' ' + goods + ' ' + C.ITEMS[o.item].name.toLowerCase() + ' and got ' + pay + ' ' + (pi === 'coin' ? 'coins' : C.ITEMS[pi].name.toLowerCase()) + '.');
      logTo(state, other, p.name + ' filled your request: ' + goods + ' ' + C.ITEMS[o.item].name.toLowerCase() + ' are in your storage.');
    }
    countTrade(state, { [o.item]: goods, [pi]: pay });
    tradeXpBoth(state, p, other, tradeWorth({ [o.item]: goods, [pi]: pay }), ctx);
    if (o.lots <= 0) state.offers = state.offers.filter((x) => x !== o);
  };

  // ---------- council: Mayor, laws, treasury ----------
  E.councilOpen = (state) => E.era(state) >= C.COUNCIL_ERA;
  // Renown: a title for everyone to see, and a heavier vote for the respected (capped, so nobody rules alone).
  E.renownTitle = (p) => { let t = C.RENOWN.titles[0][1]; for (const [n, name] of C.RENOWN.titles) if ((p.renown || 0) >= n) t = name; return t; };
  E.nextTitle = (p) => C.RENOWN.titles.find(([n]) => (p.renown || 0) < n) || null;
  E.renownVote = (p) => Math.min(C.RENOWN.voteMax, 1 + Math.floor((p.renown || 0) / C.RENOWN.voteStep));
  E.voteWeight = (state, pid) => { const p = state.players[pid]; return (p ? E.renownVote(p) : 1) + (state.mayor === pid ? 1 : 0); };
  E.voters = (state) => state.order.filter((id) => !state.players[id].banished);
  E.totalWeight = (state) => E.voters(state).reduce((s, id) => s + E.voteWeight(state, id), 0);
  E.tally = (state, pr) => {
    let yes = 0, no = 0;
    for (const [pid, v] of Object.entries(pr.votes)) { if (!state.players[pid] || state.players[pid].banished) continue; if (v) yes += E.voteWeight(state, pid); else no += E.voteWeight(state, pid); }
    return { yes, no, total: E.totalWeight(state) };
  };
  E.proposalText = (state, pr) => {
    if (pr.kind === 'recall') return 'Remove ' + (state.players[pr.target] ? state.players[pr.target].name : '?') + ' as Mayor';
    if (pr.kind === 'pardon') return 'Pardon ' + (state.players[pr.target] ? state.players[pr.target].name : '?') + ' and lift the banishment';
    const L = C.LAWS[pr.law];
    if (pr.kind === 'repeal') return 'Repeal: ' + L.name;
    return 'Enact: ' + L.name + (L.values ? ' at ' + pr.value + L.unit : '');
  };
  function needCouncil(state, p) {
    need(E.councilOpen(state), 'The village council meets once Hexhaven is a ' + C.ERAS[C.COUNCIL_ERA].name + '. Upgrade the town hall.');
    need(!p.banished, 'Banished players have no voice in the council.');
  }
  A.propose = (state, a, ctx, p) => {
    needCouncil(state, p);
    need(p.renown >= C.RENOWN.proposeMin, 'The council only hears proposals from people it knows: you need ' + C.RENOWN.proposeMin + ' renown (you have ' + Math.floor(p.renown) + ').');
    const pr = { id: 'v' + state.nextId++, kind: a.kind, by: p.id, votes: { [p.id]: true }, season: state.season };
    if (a.kind === 'enact' || a.kind === 'repeal') {
      const L = C.LAWS[a.law]; need(L, 'Unknown law.');
      pr.law = a.law;
      if (a.kind === 'enact') {
        if (L.values) { need(L.values.includes(+a.value), 'Pick one of the allowed values.'); pr.value = +a.value; need(state.laws[a.law] !== pr.value, 'That is already the law.'); }
        else need(!state.laws[a.law], 'That is already the law.');
      } else need(state.laws[a.law] !== undefined, 'That is not a law right now.');
    } else if (a.kind === 'recall') { need(state.mayor, 'There is no Mayor to remove.'); pr.target = state.mayor; }
    else if (a.kind === 'pardon') { const t = state.players[a.target]; need(t && t.banished, 'That player is not banished.'); pr.target = a.target; }
    else throw new Error('Unknown proposal.');
    need(!state.proposals.some((x) => x.kind === pr.kind && x.law === pr.law && x.target === pr.target), 'The same proposal is already up for a vote.');
    state.proposals.push(pr);
    logAll(state, p.name + ' proposes: ' + E.proposalText(state, pr) + '.');
    settleProposal(state, pr, ctx);
  };
  A.vote = (state, a, ctx, p) => {
    needCouncil(state, p);
    const pr = state.proposals.find((x) => x.id === a.id); need(pr, 'That vote is over.');
    pr.votes[p.id] = !!a.yes;
    ctx.msg('You voted ' + (a.yes ? 'for' : 'against') + ': ' + E.proposalText(state, pr) + '.');
    settleProposal(state, pr, ctx);
  };
  function settleProposal(state, pr, ctx) {
    const t = E.tally(state, pr);
    if (t.yes * 2 > t.total) {
      state.proposals = state.proposals.filter((x) => x !== pr);
      if (pr.kind === 'enact') state.laws[pr.law] = C.LAWS[pr.law].values ? pr.value : true;
      else if (pr.kind === 'repeal') delete state.laws[pr.law];
      else if (pr.kind === 'recall') { state.mayor = null; electMayor(state, pr.target); }
      else if (pr.kind === 'pardon') { const t2 = state.players[pr.target]; if (t2) { t2.banished = false; logTo(state, t2, 'The village voted to pardon you. You may return home.'); } }
      logAll(state, 'The council passed: ' + E.proposalText(state, pr) + '.');
      if (ctx) ctx.msg('Passed: ' + E.proposalText(state, pr) + '.');
    } else if (t.no * 2 >= t.total) {
      state.proposals = state.proposals.filter((x) => x !== pr);
      logAll(state, 'The council rejected: ' + E.proposalText(state, pr) + '.');
    }
  }
  A.voteMayor = (state, a, ctx, p) => {
    needCouncil(state, p);
    need(!a.pid || (state.players[a.pid] && !state.players[a.pid].banished), 'Pick a candidate.');
    p.mayorVote = a.pid || null;
    if (!state.mayor) electMayor(state);
    ctx.msg(a.pid ? 'Your vote for Mayor goes to ' + state.players[a.pid].name + '. Votes are counted at the end of every winter.' : 'You withdrew your Mayor vote.');
  };
  function electMayor(state, exclude) {
    const count = {};
    for (const id of E.voters(state)) { const v = state.players[id].mayorVote; if (v && v !== exclude && state.players[v] && !state.players[v].banished && state.players[v].renown >= C.RENOWN.mayorMin) count[v] = (count[v] || 0) + E.renownVote(state.players[id]); }
    const ranked = Object.entries(count).sort((a, b) => b[1] - a[1] || (a[0] === state.mayor ? -1 : b[0] === state.mayor ? 1 : 0));
    const winner = ranked.length ? ranked[0][0] : null;
    if (winner !== state.mayor) { state.mayor = winner; if (winner) logAll(state, state.players[winner].name + ' is now Mayor of Hexhaven (' + ranked[0][1] + ' vote' + (ranked[0][1] > 1 ? 's' : '') + ').'); }
  }

  // ---------- theft ----------
  E.isMasterThief = (p) => p.cls === 'rogue' && E.lvl(p, 'scouting') >= C.MASTER_THIEF_SCOUTING;
  E.stealChance = (p) => Math.min(0.9, C.THEFT_BASE + E.lvl(p, 'scouting') / 100 + E.fx(p, 'steal'));
  E.theftTargets = (state, p) => {
    const out = [];
    for (const id of state.order) {
      if (id === p.id) continue; const o = state.players[id];
      if (E.inVillage(p)) out.push({ pid: id, where: 'storage', items: o.storage });
      if (o.camp && o.camp === p.pos) out.push({ pid: id, where: 'camp', items: o.campStash });
    }
    return out;
  };
  A.steal = (state, a, ctx, p, rng) => {
    need(p.cls === 'rogue', 'Only a rogue knows how to steal without being caught red-handed.');
    const v = state.players[a.target]; need(v && v.id !== p.id, 'Pick someone to steal from.');
    let box;
    if (a.where === 'camp') { need(v.camp === p.pos, 'You are not at their camp.'); box = v.campStash; }
    else { need(E.inVillage(p), 'Their storage is in the village.'); box = v.storage; }
    need((box[a.item] || 0) > 0, 'That is not there.');
    spend(p, C.THEFT_AP);
    const witnesses = state.order.filter((id) => id !== p.id && id !== v.id && state.players[id].pos === p.pos);
    const crime = { id: 'c' + state.nextId++, type: 'theft', by: p.id, victim: v.id, item: a.item, where: a.where === 'camp' ? 'camp at ' + p.pos : 'village storage', season: state.season, witnesses, success: false, clue: null };
    if (rng() < E.stealChance(p)) {
      addItems(box, { [a.item]: -1 }); addItems(p.inv, { [a.item]: 1 });
      crime.success = true;
      const noClue = E.isMasterThief(p) && rng() < C.MASTER_NO_CLUE;
      if (!noClue) crime.clue = 'a scrap of ' + (C.COLOUR_NAMES[p.color] || 'odd-coloured') + ' cloth caught on the latch';
      addXp(state, p, 'scouting', 15, ctx);
      ctx.msg('You slip away with 1 ' + C.ITEMS[a.item].name.toLowerCase() + '.' + (noClue ? ' You left no trace.' : ''));
      logTo(state, v, 'Someone stole 1 ' + C.ITEMS[a.item].name.toLowerCase() + ' from your ' + crime.where + '.' + (crime.clue ? ' You found ' + crime.clue + '.' : ' Whoever it was left no trace.'));
    } else {
      const seen = rng() < C.CAUGHT_ON_FAIL;
      ctx.msg('The lock holds and you back off empty-handed.' + (seen ? ' Someone may have seen you.' : ''));
      if (seen) { crime.clue = 'seen by the owner\'s neighbours: ' + p.name; logTo(state, v, p.name + ' was seen trying to break into your ' + crime.where + '.'); }
      else if (!witnesses.length) return;
    }
    for (const w of witnesses) logTo(state, state.players[w], 'You saw ' + p.name + ' ' + (crime.success ? 'steal' : 'try to steal') + ' from ' + v.name + '\'s ' + crime.where + '.');
    state.crimes.push(crime);
  };

  // ---------- trials ----------
  A.accuse = (state, a, ctx, p) => {
    need(!p.banished, 'Banished players cannot bring charges.');
    const acc = state.players[a.target]; need(acc && acc.id !== p.id, 'Accuse whom?');
    need(!state.trials.some((t) => t.accused === acc.id), acc.name + ' already faces a trial.');
    need(C.PUNISHMENTS[a.punishment], 'Choose a punishment to ask for.');
    const fine = a.punishment === 'fine' ? clamp(Math.floor(a.fine || 10), 1, 500) : 0;
    const charge = String(a.charge || '').trim().slice(0, 200);
    need(charge.length >= 3, 'Say what they did.');
    const t = { id: 't' + state.nextId++, accused: acc.id, accuser: p.id, charge, crime: a.crime || null, punishment: a.punishment, fine, defence: '', votes: {}, season: state.season };
    state.trials.push(t);
    logAll(state, p.name + ' accuses ' + acc.name + ': "' + charge + '". Asking for: ' + C.PUNISHMENTS[a.punishment].toLowerCase() + (fine ? ' of ' + fine + ' coins' : '') + '. The village votes until the season ends.');
    logTo(state, acc, 'You stand accused by ' + p.name + '. Write your defence on the Village tab before the season ends.');
  };
  A.defend = (state, a, ctx, p) => {
    const t = state.trials.find((x) => x.id === a.id && x.accused === p.id); need(t, 'No trial against you.');
    t.defence = String(a.text || '').trim().slice(0, 400);
    ctx.msg('Your defence is heard.');
  };
  A.trialVote = (state, a, ctx, p) => {
    need(!p.banished, 'Banished players cannot vote.');
    const t = state.trials.find((x) => x.id === a.id); need(t, 'That trial is over.');
    need(p.id !== t.accused, 'You cannot vote on your own trial.');
    t.votes[p.id] = !!a.guilty;
    ctx.msg('You voted ' + (a.guilty ? 'guilty' : 'not guilty') + '.');
  };
  function resolveTrials(state, lines) {
    for (const t of state.trials.slice()) {
      const acc = state.players[t.accused], accuser = state.players[t.accuser];
      let g = 0, ng = 0;
      for (const [pid, v] of Object.entries(t.votes)) { if (!state.players[pid]) continue; if (v) g += E.voteWeight(state, pid); else ng += E.voteWeight(state, pid); }
      state.trials = state.trials.filter((x) => x !== t);
      if (!acc) continue;
      // a tie goes to whoever the village trusts more: the accuser or the accused
      const tieGuilty = g === ng && g > 0 && accuser && accuser.renown > acc.renown + C.RENOWN.voteStep;
      if (g < ng || (g === ng && !tieGuilty)) { lines.push(acc.name + ' was found not guilty (' + g + ' to ' + ng + ').'); logTo(state, acc, 'The village found you not guilty.'); continue; }
      let what = '';
      if (t.punishment === 'fine' && E.coinsOn(state)) {
        let left = t.fine; const fromInv = Math.min(left, acc.inv.coin || 0); addItems(acc.inv, { coin: -fromInv }); left -= fromInv;
        const fromSt = Math.min(left, acc.storage.coin || 0); addItems(acc.storage, { coin: -fromSt }); left -= fromSt;
        const paid = t.fine - left; if (accuser) addItems(accuser.storage, { coin: paid });
        what = 'fined ' + paid + ' coins' + (left ? ' and put in the stocks for the rest' : '');
        if (left) acc.stocks = true;
      } else if (t.punishment === 'fine') {
        // barter era: goods of that value, taken from storage then bag, cheapest goods first
        let left = t.fine; const taken = {};
        for (const box of [acc.storage, acc.inv]) {
          const goods = Object.keys(box).filter((k) => C.VALUES[k] && !C.ITEMS[k].slot && !C.ITEMS[k].tool).sort((x, y) => C.VALUES[x] - C.VALUES[y]);
          for (const k of goods) while (left > 0 && box[k] > 0) { addItems(box, { [k]: -1 }); taken[k] = (taken[k] || 0) + 1; left -= C.VALUES[k]; }
        }
        if (accuser) addItems(accuser.storage, taken);
        what = 'fined ' + (Object.keys(taken).length ? fmtItems(taken) : 'nothing (they had nothing)') + (left > 0 ? ', and put in the stocks for the rest' : '');
        if (left > 0) acc.stocks = true;
      } else if (t.punishment === 'stocks') { acc.stocks = true; what = 'put in the stocks'; }
      else if (t.punishment === 'banish') {
        acc.banished = true; what = 'banished from Hexhaven';
        if (E.inVillage(acc)) { const nb = neighbors(0, 0).map(([a, b]) => ensureTile(state, a, b)).find((x) => C.TERRAIN[x.t].passable); acc.pos = nb ? key(nb.q, nb.r) : '1,0'; }
      }
      const crime = t.crime && state.crimes.find((c) => c.id === t.crime);
      if (crime && crime.success && crime.by === acc.id && crime.item) {
        const victim = state.players[crime.victim];
        const from = (acc.inv[crime.item] || 0) > 0 ? acc.inv : (acc.storage[crime.item] || 0) > 0 ? acc.storage : null;
        if (from && victim) { addItems(from, { [crime.item]: -1 }); addItems(victim.storage, { [crime.item]: 1 }); what += ', and the stolen ' + C.ITEMS[crime.item].name.toLowerCase() + ' returned'; }
      }
      lines.push(acc.name + ' was found guilty (' + g + ' to ' + ng + ') and ' + what + '.');
      logTo(state, acc, 'The village found you guilty: ' + what + '.');
    }
  }

  // ---------- routines: keep doing one thing with leftover AP, season after season ----------
  const ROUTINE_TYPES = ['gather', 'fields', 'work', 'craft', 'train', 'watch', 'patrol', 'road'];
  E.routineLabel = function (state, act) {
    if (act.type === 'gather') { const t = state.tiles[act.at]; return 'Gathering at ' + poiName(t.pois[act.poi]) + ' (' + act.at + ')'; }
    if (act.type === 'fields') return 'Working the village fields';
    if (act.type === 'work') { const pr = state.village.projects.find((x) => x.id === act.project); return 'Building ' + (pr ? (pr.b === 'station' ? 'your ' + C.STATIONS[pr.st].name.toLowerCase() : pr.owner ? 'your house' : pr.b === 'town_hall' ? 'the town hall' : C.BUILDINGS[pr.b].name.toLowerCase()) : 'a project'); }
    if (act.type === 'craft') { const R = C.RECIPES.find((x) => x.id === act.recipe); return 'Making ' + C.ITEMS[Object.keys(R.out)[0]].name.toLowerCase(); }
    if (act.type === 'train') return 'Training ' + C.SKILLS[act.skill].name.toLowerCase() + ' at the garrison';
    if (act.type === 'watch') return 'Standing watch in the village';
    if (act.type === 'patrol') return 'Patrolling the protected land';
    if (act.type === 'road') return 'Building the road at ' + act.at;
    return act.type;
  };
  A.setRoutine = (state, a, ctx, p) => {
    const act = { ...a.act };
    need(act && ROUTINE_TYPES.includes(act.type), 'That cannot be done on repeat.');
    delete act.pid; delete act.times;
    if (act.type === 'gather') { poiAt(state, p, act.poi); need(C.POIS[here(state, p).pois[act.poi].type].kind === 'gather', 'Only gathering can repeat.'); }
    if (act.type === 'fields' || act.type === 'work' || act.type === 'train' || act.type === 'watch' || act.type === 'patrol') need(E.inVillage(p), 'You must be in the village.');
    if (act.type === 'train') need(E.built(state, 'garrison') && E.TRAIN_SKILLS.includes(act.skill), 'Training needs a garrison.');
    if (act.type === 'craft') { const R = C.RECIPES.find((x) => x.id === act.recipe); need(R && E.knowsRecipe(p, R) && E.hasProfession(p, R), "You can't make that."); }
    act.at = p.pos;
    const n = Math.floor(a.seasons || 0);
    p.routine = { act, label: E.routineLabel(state, act), until: n > 0 ? state.season + n - 1 : null, since: state.season };
    ctx.msg('Routine set: ' + p.routine.label + (n > 0 ? ' for ' + n + ' season' + (n > 1 ? 's' : '') : ' until you stop it') + '. Any AP you leave unspent goes into it when each season ends. You count as ready until you act yourself.');
  };
  A.stopRoutine = (state, a, ctx, p) => { need(p.routine, 'No routine running.'); p.routine = null; ctx.msg('Routine stopped.'); };

  function localStore(p) { if (E.inVillage(p)) return [p.storage, E.storageCap(p)]; if (p.camp === p.pos) return [p.campStash, C.CAMP_STORAGE]; return [null, 0]; }
  function storeProducts(p, items) {
    const [st, cap] = localStore(p); if (!st) return;
    for (const it of items) { let n = p.inv[it] || 0; const w = C.ITEMS[it].w; while (n > 0 && E.weight(st) + w <= cap) { addItems(p.inv, { [it]: -1 }); addItems(st, { [it]: 1 }); n--; } }
  }
  function runRoutine(state, p, outerCtx) {
    const R = p.routine, act = R.act;
    if (p.ap <= 0) return;
    if (p.pos !== act.at) { logTo(state, p, 'Your routine (' + R.label + ') was skipped: you were not at ' + act.at + '.'); return; }
    const rng = makeRng(state.seed + '|routine|' + state.season + '|' + p.id);
    const msgs = [];
    const ctx = { now: outerCtx.now, msg: (m) => msgs.push(m) };
    const before = { ...p.inv }, apBefore = p.ap;
    const products = act.type === 'gather' ? [E.poiItem(state.tiles[act.at].pois[act.poi]), ...Object.keys(C.POIS[state.tiles[act.at].pois[act.poi].type].extra || {})] : act.type === 'craft' ? Object.keys(C.RECIPES.find((x) => x.id === act.recipe).out) : [];
    let stopReason = '';
    for (let i = 0; i < 100 && p.ap > 0; i++) {
      try { A[act.type](state, act, ctx, p, rng); }
      catch (e) {
        if (act.type === 'gather' && /pack is full/.test(e.message)) { const w = E.weight(p.inv); storeProducts(p, products); if (E.weight(p.inv) < w) continue; }
        if (act.type === 'craft' && /Missing materials/.test(e.message)) {
          const [st] = localStore(p); const Rc = C.RECIPES.find((x) => x.id === act.recipe);
          if (st && hasItems(st, Rc.in)) { addItems(st, Rc.in, -1); addItems(p.inv, Rc.in); continue; }
        }
        stopReason = e.message; break;
      }
    }
    storeProducts(p, products);
    const gained = {};
    for (const k of new Set([...Object.keys(before), ...Object.keys(p.inv)])) { const d = (p.inv[k] || 0) - (before[k] || 0); if (d) gained[k] = d; }
    const [st] = localStore(p);
    const levels = msgs.filter((m) => /is now level/.test(m));
    const made = Object.fromEntries(Object.entries(gained).filter(([, n]) => n > 0));
    let text = 'Routine (' + R.label + '): used ' + (apBefore - p.ap) + ' AP.';
    if (act.type === 'gather' || act.type === 'craft') {
      const stored = products.filter((k) => st && st[k]).length;
      text += ' ' + (msgs.filter((m) => /^Gathered|^Made/.test(m)).length) + ' rounds of work' + (stored ? ', goods put in your ' + (E.inVillage(p) ? 'storage' : 'camp stash') : '') + '.';
    }
    if (Object.keys(made).length) text += ' In your pack now: +' + fmtItems(made) + '.';
    if (levels.length) text += ' ' + levels.join(' ');
    if (stopReason) text += ' Stopped early: ' + stopReason;
    logTo(state, p, text);
  }

  A.reveal = (state, a, ctx, p) => { p.revealed = !p.revealed; if (p.revealed) logAll(state, p.name + ' is openly known as a ' + C.CLASSES[p.cls].name + '.'); };
  A.done = (state, a, ctx, p) => { p.done = !p.done; };
  // ---------- the season's meal ----------
  // Everyone eats once at the end of every season. In the village: one item of food from the bag or
  // storage (picked when pressing Done, or the cheapest one if not picked). Out in the wilds: a travel ration.
  // No food means going hungry: lost HP and AP next season, stacking season after season.
  E.isMeal = (k) => !!(C.ITEMS[k] && C.ITEMS[k].food > 0);
  E.mealOptions = (p) => {
    const ks = new Set([...Object.keys(p.inv), ...(E.inVillage(p) ? Object.keys(p.storage) : [])]);
    return [...ks].filter((k) => E.isMeal(k) && ((p.inv[k] || 0) + (E.inVillage(p) ? p.storage[k] || 0 : 0)) > 0)
      .sort((a, b) => (C.VALUES[a] || 0) - (C.VALUES[b] || 0) || C.ITEMS[a].food - C.ITEMS[b].food);
  };
  A.chooseMeal = (state, a, ctx, p) => {
    need(E.inVillage(p), 'Out in the wilds you eat a travel ration at the end of the season.');
    need(E.mealOptions(p).includes(a.item), 'You have none of that to eat.');
    p.meal = a.item;
  };
  A.adminEndSeason = (state, a, ctx) => { resolveSeason(state, ctx); };

  // ---------- season resolution ----------
  function resolveSeason(state, ctx) {
    const rng = makeRng(state.seed + '|season|' + state.season);
    const v = state.village;
    const S = E.seasonDef(state);
    const players = state.order.map((id) => state.players[id]);
    const lines = [];
    state._eos = state.season + 1; // tag everything logged during this resolution
    for (const p of players) if (p.routine) runRoutine(state, p, ctx);
    for (const p of players) for (const h of p.hires || []) handWork(state, p, h);

    // food production
    if (!S.cold) {
      const prod = Math.round(Math.max(0, v.pop - E.workersUsed(state) - (v.sick ? v.sick.n : 0)) * 0.6 + (v.buildings.fields || 0) * 4); // the sick do not work // helpers work for players, not the village
      v.food += prod; lines.push('Villagers gathered ' + prod + ' food.');
    }
    if (S.harvest) {
      const base = (v.buildings.fields || 0) * 6, by = v.fieldsBy || {};
      let given = 0, kept = 0, owned = 0;
      for (const p of players) {
        const share = E.harvestShare(state, p); if (!share) continue;
        owned += by[p.id] || 0;
        const keep = Math.round(share * (p.harvestKeep || 0)), give = share - keep;
        if (keep) { addItems(p.storage, { wheat: keep }); kept += keep; }
        if (give) { given += give; p.renown += give * C.HARVEST_RENOWN; }
        logTo(state, p, 'Harvest: your share was ' + share + ' food. ' + (keep ? keep + ' wheat went to your storage' + (give ? ', ' : '.') : '') + (give ? give + ' went to the village.' : ''));
      }
      // fields work nobody owns (older saves) goes to the village
      const unowned = Math.round(Math.max(0, Math.min(v.fieldsWork, E.fieldsCap(state)) - owned * (v.fieldsWork > E.fieldsCap(state) ? E.fieldsCap(state) / v.fieldsWork : 1)) * E.FOOD_PER_FIELD_WORK);
      const h = base + given + unowned;
      v.food += h; v.fieldsWork = 0; v.fieldsBy = {};
      lines.push('Harvest brought in ' + h + ' food for the village' + (kept ? ' (farmers kept ' + kept + ' wheat for themselves)' : '') + '.');
    }
    // helpers' wages
    for (const p of players) payHands(state, p);
    // eating
    let eat = Math.round(v.pop * (S.foodMult || 1) * ((E.weather(state) || {}).food || 1));
    if (S.cold) {
      const needWood = Math.ceil(v.pop / C.WINTER_FIREWOOD_PER), have = v.stock.firewood || 0, burn = Math.min(needWood, have);
      if (burn) addItems(v.stock, { firewood: -burn });
      const short = needWood - burn;
      if (short) { eat += short * 2; lines.push('Cold hearths: the village was ' + short + ' firewood short, so people ate ' + short * 2 + ' extra food to keep warm.'); }
      else lines.push('The village burned ' + burn + ' firewood to stay warm.');
    }
    v.food -= eat;
    lines.push('The village ate ' + eat + ' food.');
    if (S.cold && !E.built(state, 'granary') && v.food > 0) { const sp = Math.round(v.food * 0.15); v.food -= sp; if (sp) lines.push(sp + ' food spoiled without a granary.'); }
    if (v.food < 0) {
      const lost = Math.max(1, Math.ceil(-v.food / 4));
      v.pop = Math.max(4, v.pop - lost); v.food = 0;
      lines.push('Hunger! ' + lost + ' villager' + (lost > 1 ? 's' : '') + ' left or died.');
    } else {
      const cap = E.popCap(state);
      if (v.food >= v.pop * 1.5 && v.pop < cap && !v.sick) { const g = v.food >= v.pop * 3 ? 2 : 1; v.pop = Math.min(cap, v.pop + g); lines.push('Well fed, the village grew to ' + v.pop + ' people.'); }
      else if (v.pop >= cap) lines.push('The village is full (' + cap + '). More buildings would let it grow.');
    }

    // threat and raids
    if (state.season >= 3) v.threat += 1;
    v.threat += v.deeds; v.deeds = 0;
    let raidNow = false;
    if (v.raidWarned) { raidNow = true; v.raidWarned = false; }
    else if (state.season >= 4 && rng() < Math.min(0.5, v.threat * 0.05)) {
      if (E.built(state, 'watchtower')) { v.raidWarned = true; lines.push('From the watchtower: a host is gathering in the wilds. They will strike at the end of next season!'); }
      else raidNow = true;
    }
    if (raidNow) {
      const n = Math.max(1, players.length);
      const defenders = players.filter((p) => E.inVillage(p));
      // raiders size up the village: they bring a share of its ordinary defence (people and everyone's
      // plain fighting) on top of their threat. Walls, the watch and soldiers are what tip the scale.
      const R = E.raidOdds(state, defenders);
      const share = R.share, power = Math.round((v.threat * 3 * (0.5 + 0.25 * n) + rng.int(0, 5)) * C.ERAS[E.era(state)].raid + C.RAID_SIZEUP * R.civ);
      const def = R.def;
      if (def >= power) {
        v.raidsWon++;
        lines.push('RAID! Raiders (strength ' + power + ') hit the village and were driven off (defence ' + def + ').' + (defenders.length ? ' Defenders: ' + defenders.map((p) => p.name).join(', ') + '.' : ''));
        for (const p of defenders) { for (const s of ['attack', 'strength', 'defence']) addXp(state, p, s, 40, ctx); p.renown += 2; }
        // spoils: what the beaten raiders dropped, shared by how much each defender held the line
        const total = Object.values(share).reduce((a, b) => a + b, 0);
        if (total > 0) {
          const era = E.era(state), pool = C.RAID_SPOILS * power;
          const table = era >= 2 ? { scrap_iron: 0.35, leather: 0.25, copper_bar: 0.2, wolf_pelt: 0.2 } : { leather: 0.35, copper_bar: 0.25, wolf_pelt: 0.25, bread: 0.15 };
          for (const p of defenders) {
            const part = pool * share[p.id] / total, got = {};
            for (const [it, f] of Object.entries(table)) { const q = Math.floor(part * f / C.VALUES[it] + rng()); if (q > 0) got[it] = q; }
            if (E.coinsOn(state)) got.coin = Math.round(part * 0.3);
            if (Object.keys(got).length) { addItems(p.inv, got); logTo(state, p, 'Your share of the raiders\' spoils: ' + fmtItems(got) + '.'); }
          }
        }
      } else {
        v.raidsLost++;
        const fl = Math.round(v.food * 0.3); v.food -= fl;
        const pl = rng.int(1, 3); v.pop = Math.max(4, v.pop - pl);
        for (const k of Object.keys(v.stock)) v.stock[k] = Math.floor(v.stock[k] * 0.7);
        lines.push('RAID! Raiders (strength ' + power + ') broke through (defence ' + def + '). They took ' + fl + ' food, part of the stockpile, and ' + pl + ' villager' + (pl > 1 ? 's' : '') + ' are gone.');
        for (const p of defenders) p.hp = Math.max(1, Math.round(p.hp - E.maxHp(p) * 0.4));
      }
      v.threat = Math.floor(v.threat / 2);
    }

    // council: guard wages, trials, proposals, yearly election
    state.guardsPaid = false;
    if (state.laws.guard_wages) {
      if (E.coinsOn(state) && state.treasury >= 5) { state.treasury -= 5; state.guardsPaid = true; }
      else if (!E.coinsOn(state) && v.food >= 5) { v.food -= 5; state.guardsPaid = true; }
    }
    resolveTrials(state, lines);
    state.proposals = state.proposals.filter((pr) => { const keep = state.season - pr.season < C.PROPOSAL_SEASONS - 1; if (!keep) logAll(state, 'The proposal "' + E.proposalText(state, pr) + '" expired without a majority.'); return keep; });
    if (S.cold && E.councilOpen(state)) { electMayor(state); lines.push(state.mayor ? 'Year-end election: ' + state.players[state.mayor].name + ' is Mayor.' : 'Year-end election: no Mayor, nobody got a vote.'); }
    marketSeason(state);
    outpostSeason(state);
    { const srng = makeRng(state.seed + '|sick|' + state.season); sicknessSeason(state, srng, players); for (const p of players) if (p.pens) animalsSeason(state, p, makeRng(state.seed + '|pen|' + p.id + '|' + state.season)); }
    elderOrders(state);
    expeditionSeason(state);
    if (S.cold) yearTrait(state);

    // players: rations, cold, healing, reset
    for (const p of players) {
      const max = E.maxHp(p);
      const home = E.inVillage(p), camp = p.camp === p.pos;
      let fed = 0;
      if (home) {
        const opts = E.mealOptions(p), dish = opts.includes(p.meal) ? p.meal : opts[0];
        if (dish) { if (p.inv[dish]) addItems(p.inv, { [dish]: -1 }); else addItems(p.storage, { [dish]: -1 }); p.hunger = 0; fed = C.ITEMS[dish].wellFed || 0; logTo(state, p, 'Supper: you ate ' + C.ITEMS[dish].name.toLowerCase() + '.' + (fed ? ' You start next season well fed: +' + fed + ' AP.' : '')); }
        else {
          p.hunger = Math.min(C.HUNGER_MAX_STACK, (p.hunger || 0) + 1);
          const d = Math.round(max * C.HUNGER_HP_PENALTY * p.hunger); p.hp = Math.max(1, p.hp - d);
          logTo(state, p, 'You had nothing to eat this season. Hunger cost you ' + d + ' HP and you start next season ' + E.hungerAp(p) + ' AP short. Keep some food in your bag or storage.');
        }
        p.meal = null;
      }
      else if ((p.inv.travel_ration || 0) > 0) { addItems(p.inv, { travel_ration: -1 }); p.hunger = 0; logTo(state, p, 'You ate a travel ration out at ' + p.pos + (p.inv.travel_ration ? ' (' + p.inv.travel_ration + ' left).' : '. That was your last one!')); }
      else if (Object.keys(p.inv).some((k) => C.ITEMS[k].keeps && p.inv[k] > 0)) { const k = Object.keys(p.inv).find((x) => C.ITEMS[x].keeps && p.inv[x] > 0); addItems(p.inv, { [k]: -1 }); p.hunger = 0; logTo(state, p, 'No ration, but you had ' + C.ITEMS[k].name.toLowerCase() + ': you ate that out at ' + p.pos + '.'); }
      else {
        p.hunger = Math.min(C.HUNGER_MAX_STACK, (p.hunger || 0) + 1);
        const d = Math.round(max * C.HUNGER_HP_PENALTY * p.hunger); p.hp = Math.max(1, p.hp - d);
        logTo(state, p, 'Season ' + p.hunger + ' in a row out at ' + p.pos + ' with no travel ration. Hunger cost you ' + d + ' HP and you start next season ' + E.hungerAp(p) + ' AP short. It gets worse each season until you eat a ration or sleep in the village.');
      }
      const warm = p.warmSeason === state.season;
      if (S.cold && !home && !camp && !warm) { const d = Math.round(max * [0.25, 0.12, 0][E.warmth(p)]); if (d > 0) { p.hp = Math.max(1, p.hp - d); logTo(state, p, 'You slept out in the winter cold without a camp and lost ' + d + ' HP.'); } }
      // winter chill: where you sleep decides the chance; a warming balm keeps it off
      if (S.cold && !warm) {
        const ch = C.CHILL_CHANCE[home ? (p.house ? 'house' : 'village') : camp ? 'camp' : 'open'] * [1, 0.5, 0.25][E.warmth(p)];
        if (rng() < ch) { p.chill = C.CHILL_SEASONS; logTo(state, p, 'You caught a winter chill: ' + C.CHILL_AP + ' AP less for each of the next ' + C.CHILL_SEASONS + ' seasons, unless a healer\'s fever draught cures it.'); }
      }
      let pct = 0.15;
      if (home) pct = p.house ? 1 : (E.built(state, 'infirmary') ? 0.4 : 0.25);
      else if (camp) pct = 0.4;
      if (p.cls === 'healer') pct += 0.1;
      if (p.wounded) pct /= 2;
      p.hp = Math.min(max, p.hp + Math.round(max * pct));
      if (p.hp >= max) p.wounded = false;
      const feasted = state.village.feast === state.season && home ? C.FEAST.ap : 0;
      if (feasted) { logTo(state, p, 'You feasted with the village: +' + feasted + ' AP this season.'); const gave = (state.village.gave || {})[p.id] || 0; if (gave >= 6) { p.renown += C.FEAST.giverRenown; logTo(state, p, 'Your gifts of food were toasted at the feast: +' + C.FEAST.giverRenown + ' renown.'); } }
      if (p.sick > 0) p.sick--;
      p.ap = C.AP_PER_SEASON - (p.hunger ? E.hungerAp(p) : 0) - (p.stocks ? 20 : 0) + fed + feasted - (p.sick > 0 ? C.SICKNESS.playerAp : 0); p.done = false; p.acted = false;
      if (p.chill > 0) { p.ap -= C.CHILL_AP; p.chill--; p.chillSeason = state.season + 1; }
      if (p.stocks) { logTo(state, p, 'You spend the start of the season in the stocks: 20 AP lost.'); p.stocks = false; }
      // always-on workstations burn 1 firewood each from home to stay lit next season
      const passive = Object.keys(p.stations || {}).filter((id) => E.canStation(p, id) && E.isPassive(id));
      if (passive.length) {
        p.lit = {}; const cold = [];
        for (const id of passive) { if (p.storage.firewood || (home && p.inv.firewood)) { if (p.storage.firewood) addItems(p.storage, { firewood: -1 }); else addItems(p.inv, { firewood: -1 }); p.lit[id] = true; } else cold.push(C.STATIONS[id].name.toLowerCase()); }
        if (cold.length) logTo(state, p, 'No firewood at home: your ' + cold.join(' and ') + (cold.length > 1 ? ' are' : ' is') + ' cold this season. Keep firewood in your home storage.');
      }
      p.mbuy = {}; p.msell = {}; p.hunts = 0; p.watch = 0; p.patrol = 0; delete p.borrow;
      p.renown = Math.round(p.renown * (1 - C.RENOWN.fade) * 100) / 100; // renown fades: it reflects what you did lately
      if (p.routine && p.routine.until !== null && p.routine.until <= state.season) { logTo(state, p, 'Your routine (' + p.routine.label + ') has finished.'); p.routine = null; }
    }

    // world: regrow resources, lairs refill
    // hungry beasts in winter: their lairs refill faster and can hold one more
    const nextWinter = C.SEASONS[(state.season + 1) % 4].beasts;
    for (const t of Object.values(state.tiles)) for (const P of t.pois) {
      if (P.type !== 'lair') continue;
      const beast = C.MONSTERS[P.monster] && C.MONSTERS[P.monster].beast, cap = P.max + (nextWinter && beast ? C.WINTER_BEASTS.lairExtra : 0);
      P.count = Math.min(cap, P.count + (nextWinter && beast ? C.WINTER_BEASTS.lairRefill : 1));
      if (P.count > P.max && !nextWinter) P.count = P.max;
    }
    // protected land: patrols keep its lairs thin; then this season's patrols and busy-ness wind down
    {
      const prot = E.protectInfo(state).set;
      for (const k of prot) { const t = state.tiles[k]; if (t) for (const P of t.pois) if (P.type === 'lair' && P.count > C.PROTECT.lairCap) P.count = C.PROTECT.lairCap; }
      for (const t of Object.values(state.tiles)) if (t.use) { t.use = Math.floor(t.use * 0.7 * 10) / 10; if (t.use < 0.5) delete t.use; }
      state.village.patrol = 0; state.village.gave = {};
      if (state.village.feast === state.season) delete state.village.feast;
    }

    const endedName = E.seasonName(state);
    state.season++;
    rollWeather(state);
    // spring thaw: anyone standing on lake ice scrambles ashore
    if (!E.seasonDef(state).cold) for (const p of players) {
      const t = state.tiles[p.pos];
      if (t && !C.TERRAIN[t.t].passable) {
        const land = neighbors(t.q, t.r).map(([a, b]) => ensureTile(state, a, b)).find((x) => C.TERRAIN[x.t].passable);
        p.pos = land ? key(land.q, land.r) : '0,0';
        reveal(state, p, ...unkey(p.pos), visionRadius(p), true);
        logTo(state, p, 'The ice cracked with the thaw. You scrambled ashore at ' + p.pos + '.');
      }
    }
    state.seasonStartedAt = ctx.now;
    state.deadline = ctx.now + C.SEASON_HOURS * 3600e3;
    state.board = makeBoard(state);
    // drop quests that have expired off the board? Keep them: accepted quests stay until done.
    logAll(state, '— End of ' + endedName + ' — ' + lines.join(' '));
    logAll(state, E.seasonName(state) + ' begins. ' + E.seasonDef(state).note);
    delete state._eos;
    ctx.seasonEnded = true;
  }

  E.seasonReady = function (state, now) {
    const ps = Object.values(state.players);
    if (!ps.length) return false;
    if (now >= state.deadline) return true;
    // A season only ends early when everyone has pressed Done (running out of AP does not count:
    // you can still eat, trade, store things and pick your supper). The deadline ends it regardless.
    return ps.every((p) => p.done || (p.routine && !p.acted));
  };

  // ---------- save upgrades: keep older saves working ----------
  E.migrate = function (state) {
    if (state.outpost === undefined && state.tiles) placeOutpost(state);
    if (!state.outpostClear && state.outpost && state.tiles[state.outpost] && state.tiles[state.outpost].t !== 'plains') {
      // older worlds: the outpost kept whatever terrain it landed on, which could clutter its icon
      state.outpostClear = 1;
      const t = state.tiles[state.outpost];
      t.t = 'plains'; t.pois = [];
      for (const p of Object.values(state.players)) delete p.found[state.outpost];
      delete state.town.pois[state.outpost];
    } else if (!state.outpostClear) state.outpostClear = 1;
    if (!state.market) state.market = { listings: [] };
    if (!state.lockJobs) state.lockJobs = [];
    if (!state.trades) state.trades = [];
    if (!state.offers) state.offers = [];
    if (!state.waterFix) {
      // older worlds: dry out water hexes that touch a bigger kind of water
      state.waterFix = 1;
      for (const [k, t] of Object.entries(state.tiles)) {
        if (!WATER_RANK[t.t]) continue;
        const nt = terrainAt(state.seed, t.q, t.r); if (nt === t.t) continue;
        const fresh = genTile(state.seed, t.q, t.r);
        t.t = nt; t.pois = fresh.pois;
        for (const p of Object.values(state.players)) delete p.found[k];
        delete state.town.pois[k];
      }
      // fishing spots next to water that is gone now say which water is really there
      for (const t of Object.values(state.tiles)) for (const P of t.pois) if (P.type === 'fishing' && t.t !== 'river') {
        const nb = neighbors(t.q, t.r).map(([a, b]) => terrainAt(state.seed, a, b));
        P.water = nb.includes('sea') ? 'sea' : nb.includes('lake') ? 'lake' : nb.includes('river') ? 'river' : P.water;
      }
    }
    if (!state.village.fieldsBy) state.village.fieldsBy = {};
    if (!state.repairJobs) state.repairJobs = [];
    if (!state.mstock) state.mstock = { ...C.MARKET.stock };
    if (!state.chat) state.chat = [];
    for (const [k, n] of Object.entries(C.MARKET.stock)) if (state.mstock[k] === undefined) state.mstock[k] = n;
    if (!state.herbsSplit) {
      state.herbsSplit = 1;
      const conv = (box) => { if (box && box.herbs) { box.yarrow = (box.yarrow || 0) + box.herbs; delete box.herbs; } };
      for (const p of Object.values(state.players)) { conv(p.inv); conv(p.storage); conv(p.campStash); }
      conv(state.village.stock);
      if (state.mstock) { delete state.mstock.herbs; for (const k of ['yarrow', 'chamomile', 'willow_bark', 'nettle', 'marsh_mallow']) if (state.mstock[k] === undefined) state.mstock[k] = C.MARKET.stock[k]; }
      for (const t of Object.values(state.tiles)) for (const P of t.pois) if (P.type === 'herbs' && !P.herb) P.herb = herbFor(state.seed, t.t, t.q, t.r);
      for (const pr of state.village.projects) for (const box of [pr.need, pr.have]) conv(box);
    }
    if (!state.coinsEnabled && !state.coinPurge) { state.coinPurge = 1; for (const p of Object.values(state.players)) { delete p.inv.coin; delete p.storage.coin; } }
    if (state.treasury === undefined) { state.treasury = 0; state.laws = {}; state.proposals = []; state.mayor = null; state.trials = []; }
    for (const p of Object.values(state.players)) { if (!p.licences) { p.licences = {}; p.mbuy = {}; p.msell = {}; p.mayorVote = null; } if (p.inv.coin === 0) delete p.inv.coin; if (!p.stations) p.stations = {}; if (!p.hires) { p.hires = []; delete p.workers; } if (!p.lit) { p.lit = {}; for (const id of Object.keys(p.stations)) if (C.STATIONS[id] && E.isPassive(id)) p.lit[id] = true; } }
    for (const p of Object.values(state.players)) if (p.cls === 'hunter' && !p.arrowsGiven) { p.arrowsGiven = 1; addItems(p.inv, { crude_arrow: 20 }); }
    for (const p of Object.values(state.players)) if (!p.kitGiven) {
      p.kitGiven = 1;
      for (const [it, n] of Object.entries(C.CLASS_KIT[p.cls] || {})) if (C.ITEMS[it].tool || it === 'cooking_kit' || it === 'lockpicks') if (!p.inv[it] && !p.storage[it]) addItems(p.inv, { [it]: n });
    }
    if (!state.village.buildings.market) state.village.buildings.market = 1;
    for (const p of Object.values(state.players)) { p.recipes = { ...E.starterRecipes(p.cls), ...(p.recipes || {}) }; delete p.skills.bartering; if (p.recipes) for (const r of ['ration_fish', 'ration_meat', 'ration_batch', 'cooked_fish']) delete p.recipes[r]; }
    // older saves made before the trading skill existed: merchants start knowing the outpost's rough whereabouts too
    for (const p of Object.values(state.players)) if (p.cls === 'merchant' && E.lvl(p, 'trading') < C.TRADE_QUEST_LVL) p.skills.trading = C.xpForLevel(C.TRADE_QUEST_LVL);
    return state;
  };

  // ---------- entry point ----------
  // =====================================================================
  // ---------- village orders: big shared requests ----------
  // The Elder (or the Mayor) asks for a lot of one thing. Everyone chips in; each delivery is paid in bread
  // while the stores allow, the goods go to the village buildings that need them (the rest to the stockpile),
  // and when it is filled the biggest giver and everyone who helped earn renown.
  E.orders = (state) => state.village.orders || (state.village.orders = []);
  function postOrder(state, by, item, n) {
    const o = { id: 'o' + state.nextId++, item, need: n, have: 0, by, season: state.season, until: state.season + C.ORDERS.seasons, contrib: {} };
    E.orders(state).push(o);
    logAll(state, (by === 'elder' ? 'Elder Maren' : state.players[by] ? state.players[by].name : 'The Mayor') + ' asks the village for ' + n + ' ' + C.ITEMS[item].name.toLowerCase() + '. Everyone who helps is paid in bread; the biggest giver earns renown.');
    return o;
  }
  A.postOrder = (state, a, ctx, p) => {
    need(state.mayor === p.id, 'Only the Mayor posts village orders (the Elder posts some too).');
    const I = C.ITEMS[a.item]; need(I && C.VALUES[a.item] && !I.tool && !I.slot && !I.scroll && a.item !== 'coin', 'Pick a material or food.');
    const n = clamp(Math.floor(a.n || 0), 5, 400);
    need(E.orders(state).length < C.ORDERS.maxOpen + 1, 'There are enough open orders already.');
    need(!E.orders(state).some((o) => o.item === a.item), 'There is already an order for that.');
    postOrder(state, p.id, a.item, n);
    ctx.msg('Order posted.');
  };
  A.fillOrder = (state, a, ctx, p) => {
    need(E.inVillage(p), 'You must be in the village.');
    const o = E.orders(state).find((x) => x.id === a.id); need(o, 'That order is closed.');
    const box = a.from === 'storage' ? p.storage : p.inv;
    const n = Math.min(o.need - o.have, Math.floor(a.n || 0), box[o.item] || 0);
    need(n > 0, a.from === 'storage' ? 'None in your storage.' : 'None in your bag.');
    addItems(box, { [o.item]: -n });
    o.have += n; o.contrib[p.id] = (o.contrib[p.id] || 0) + n;
    // the goods: village buildings that need them first, the rest to the stockpile
    let left = n;
    for (const pr of state.village.projects.filter((x) => !x.owner)) { const still = (pr.need[o.item] || 0) - (pr.have[o.item] || 0); if (still > 0 && left > 0) { const g = Math.min(still, left); pr.have[o.item] = (pr.have[o.item] || 0) + g; left -= g; finishIfDone(state, pr, ctx); } }
    if (left > 0) giveToVillage(state, o.item, left);
    const v = state.village, owed = (C.VALUES[o.item] || 0) * n * C.ORDERS.payPerValue / C.VALUES.bread + (o.carry || 0);
    const paid = Math.max(0, Math.min(Math.floor(owed), Math.floor((v.food - v.pop * 2) / C.ITEMS.bread.villageFood)));
    o.carry = Math.min(1, owed - paid) % 1;
    if (paid) { v.food -= paid * C.ITEMS.bread.villageFood; addItems(p.inv, { bread: paid }); }
    addXp(state, p, 'construction', n, ctx);
    ctx.msg('You give ' + n + ' ' + C.ITEMS[o.item].name.toLowerCase() + ' to the order (' + o.have + '/' + o.need + ').' + (paid ? ' The village pays you ' + paid + ' bread.' : ''));
    if (o.have >= o.need) closeOrder(state, o, true);
  };
  function closeOrder(state, o, filled) {
    state.village.orders = E.orders(state).filter((x) => x !== o);
    const ranked = Object.entries(o.contrib).sort((a, b) => b[1] - a[1]);
    if (!ranked.length) { logAll(state, 'The order for ' + C.ITEMS[o.item].name.toLowerCase() + ' lapsed: nobody gave anything.'); return; }
    for (const [pid] of ranked) { const q = state.players[pid]; if (q) q.renown += filled ? C.ORDERS.renownAll : C.ORDERS.renownAll / 2; }
    const top = state.players[ranked[0][0]]; if (top && filled) top.renown += C.ORDERS.renownTop;
    logAll(state, filled ? 'The village order for ' + o.need + ' ' + C.ITEMS[o.item].name.toLowerCase() + ' is filled! ' + (top ? top.name + ' gave the most (' + ranked[0][1] + ').' : '') : 'The village order for ' + C.ITEMS[o.item].name.toLowerCase() + ' closed at ' + o.have + '/' + o.need + '.');
  }
  // the Elder looks at what the village is short of: building materials, or firewood before winter
  function elderOrders(state) {
    const v = state.village, open = E.orders(state);
    for (const o of open.slice()) if (state.season >= o.until) closeOrder(state, o, false);
    if (E.orders(state).filter((o) => o.by === 'elder').length >= 1) return;
    const nextS = C.SEASONS[(state.season + 1) % 4];
    const short = {};
    for (const pr of v.projects.filter((x) => !x.owner)) for (const [k, n] of Object.entries(pr.need)) { const s = n - (pr.have[k] || 0) - (v.stock[k] || 0); if (s > 0 && C.VALUES[k]) short[k] = (short[k] || 0) + s; }
    if (nextS.cold) { const fw = Math.ceil(v.pop / C.WINTER_FIREWOOD_PER) * 2 - (v.stock.firewood || 0); if (fw > 0) short.firewood = fw; }
    const pick = Object.entries(short).filter(([k]) => !E.orders(state).some((o) => o.item === k)).sort((a, b) => b[1] * C.VALUES[b[0]] - a[1] * C.VALUES[a[0]])[0];
    if (pick && pick[1] >= 8) postOrder(state, 'elder', pick[0], Math.min(pick[1], pick[0] === 'wood' || pick[0] === 'stone' ? 120 : 40));
  }

  // ---------- Mayor campaigns ----------
  A.campaign = (state, a, ctx, p) => {
    const text = String(a.text || '').trim().slice(0, 120);
    if (!text) { delete p.campaign; ctx.msg('You stand down.'); return; }
    need(E.councilOpen(state), 'The council meets once Hexhaven is a ' + C.ERAS[C.COUNCIL_ERA].name + '.');
    need(!p.banished, 'Banished players cannot stand.');
    need(p.renown >= C.RENOWN.mayorMin, 'You need ' + C.RENOWN.mayorMin + ' renown to stand for Mayor.');
    p.campaign = { text, season: state.season };
    if (p.mayorVote !== p.id) p.mayorVote = p.id;
    logAll(state, p.name + ' stands for Mayor: "' + text + '"');
    ctx.msg('You stand for Mayor. AI villagers weigh who is active and asking, not just who is most renowned.');
  };
  // how an AI villager rates a candidate: renown, plus a real person who asks and has been doing things lately
  E.mayorScore = (state, o, voter) => {
    if (!o || o.banished || o.renown < C.RENOWN.mayorMin) return -1;
    const active = Math.min(10, ((o.stats && o.stats.work) || 0) * 0.15 + ((o.gstat && o.gstat.gather) || 0) * 0.02);
    const noise = ((voter.id + o.id).split('').reduce((t, c) => t + c.charCodeAt(0), 0) % 7) - 3;
    return o.renown + (o.campaign ? 4 + (o.ai ? 0 : 8 + active) : 0) + (voter.ai && voter.ai.trait === 'civic' && o.campaign && !o.ai ? 4 : 0) + noise;
  };

  // ---------- weather: announced a season ahead ----------
  E.weather = (state) => (state.weather && state.weather.season === state.season ? C.WEATHER[state.weather.id] : null);
  E.weatherNext = (state) => (state.weatherNext && state.weatherNext.season === state.season + 1 ? C.WEATHER[state.weatherNext.id] : null);
  function rollWeather(state) {
    if (state.weatherNext && state.weatherNext.season === state.season) state.weather = state.weatherNext;
    const rng = makeRng(state.seed + '|weather|' + state.season), nxt = (state.season + 1) % 4;
    const opts = Object.entries(C.WEATHER).filter(([, W]) => W.season === nxt).map(([id]) => id);
    state.weatherNext = rng() < C.WEATHER_CHANCE && opts.length ? { id: rng.pick(opts), season: state.season + 1 } : null;
    if (state.weatherNext) { const W = C.WEATHER[state.weatherNext.id]; logAll(state, 'The old folk read the sky: next season brings ' + W.name.toLowerCase() + '. ' + W.text); }
  }

  // ---------- first steps: the Elder's guide ----------
  E.guideStep = (p) => (p.ai ? null : C.GUIDE[p.guide || 0] || null);
  E.guideDone = (state, p, g) => {
    if (!g) return false;
    if (g.id === 'tool') return [...Object.keys(p.inv), ...Object.keys(p.storage), ...Object.values(p.gear).filter(Boolean)].some((k) => C.ITEMS[k] && C.ITEMS[k].tool && !C.ITEMS[k].broken);
    if (g.id === 'gather') return ((p.gstat || {}).gather || 0) >= g.n;
    if (g.id === 'trade') return ((p.gstat || {}).trade || 0) >= 1;
    if (g.id === 'build') return (p.stats.work || 0) >= 1;
    if (g.id === 'renown') return p.renown >= C.RENOWN.house;
    if (g.id === 'house') return !!p.house || state.village.projects.some((x) => x.b === 'house' && x.owner === p.id);
    return false;
  };
  E.guideProgress = (p, g) => (g && g.id === 'gather' ? Math.min(g.n, (p.gstat || {}).gather || 0) + '/' + g.n : g && g.id === 'renown' ? Math.min(5, Math.floor(p.renown)) + '/5' : '');
  A.guideClaim = (state, a, ctx, p) => {
    const g = E.guideStep(p); need(g, 'You have finished the Elder\'s guide.');
    need(E.guideDone(state, p, g), 'Not done yet: ' + g.text);
    addItems(p.inv, g.reward); p.renown += C.GUIDE_RENOWN; p.guide = (p.guide || 0) + 1;
    ctx.msg('Elder Maren nods. You get ' + fmtItems(g.reward) + '.' + (C.GUIDE[p.guide] ? ' Next: ' + C.GUIDE[p.guide].title.toLowerCase() + '.' : ' That was the last step: you know your way around now.'));
  };
  const gbump = (p, k) => { p.gstat = p.gstat || {}; p.gstat[k] = (p.gstat[k] || 0) + 1; };

  // ---------- today's need: one small request a season ----------
  E.seasonNeed = (state) => {
    const rng = makeRng(state.seed + '|need|' + state.season);
    const opts = C.NEEDS.filter((x) => !C.GROWS[x.item] || C.GROWS[x.item].includes(state.season % 4));
    const n = rng.pick(opts);
    return { ...n, reward: Math.max(1, Math.round((C.VALUES[n.item] || 1) * n.n * C.NEED_REWARD.payMult / C.VALUES.bread)) };
  };
  A.fillNeed = (state, a, ctx, p) => {
    need(E.inVillage(p), 'You must be in the village.');
    need(p.needDone !== state.season, 'You already helped this season. A new need comes next season.');
    const N = E.seasonNeed(state), have = (p.inv[N.item] || 0) + (p.storage[N.item] || 0);
    need(have >= N.n, C.GIVERS[N.giver].name + ' needs ' + N.n + ' ' + C.ITEMS[N.item].name.toLowerCase() + ' (you have ' + have + ').');
    const fromBag = Math.min(N.n, p.inv[N.item] || 0); addItems(p.inv, { [N.item]: -fromBag }); if (N.n - fromBag) addItems(p.storage, { [N.item]: -(N.n - fromBag) });
    addItems(p.inv, { bread: N.reward }); p.renown += C.NEED_REWARD.renown; p.needDone = state.season;
    ctx.msg(C.GIVERS[N.giver].name + ' thanks you: ' + N.reward + ' bread.');
  };

  // ---------- visiting: gifts and borrowing a workstation ----------
  A.gift = (state, a, ctx, p) => {
    need(E.inVillage(p), 'You must be in the village.');
    const o = state.players[a.to]; need(o && o.id !== p.id, 'Give to whom?');
    const n = Math.floor(a.n || 0), I = C.ITEMS[a.item]; need(I && n > 0 && (p.inv[a.item] || 0) >= n, "You don't have that many in your bag.");
    need(!I.broken && a.item !== 'locked_box', 'Not that.');
    need(E.weight(o.storage) + I.w * n <= E.storageCap(o), o.name + "'s storage is full.");
    addItems(p.inv, { [a.item]: -n }); addItems(o.storage, { [a.item]: n });
    const worth = (C.VALUES[a.item] || 0) * n; if (worth >= 6) p.renown += C.GIFT_RENOWN;
    logTo(state, o, p.name + ' left you a gift: ' + n + ' ' + I.name.toLowerCase() + ' (in your storage).');
    ctx.msg('You leave ' + n + ' ' + I.name.toLowerCase() + ' at ' + o.name + "'s home.");
  };
  A.borrowStation = (state, a, ctx, p) => {
    need(E.inVillage(p), 'You must be in the village.');
    const o = state.players[a.owner], T = C.STATIONS[a.st]; need(o && o.id !== p.id && T && (o.stations || {})[a.st] !== undefined, 'They have no such workstation.');
    need(E.canStation(p, a.st), 'Only a ' + C.CLASSES[T.cls].name.toLowerCase() + ' knows how to use it.');
    need(!(a.st in (p.stations || {})), 'You have your own.');
    need(!(p.borrow && p.borrow.st === a.st), 'You are already using it this season.');
    const fee = C.BORROW_FEE, have = (p.inv.bread || 0) + (p.storage.bread || 0); need(have >= fee, 'The fee is ' + fee + ' bread (you have ' + have + ').');
    const fb = Math.min(fee, p.inv.bread || 0); addItems(p.inv, { bread: -fb }); if (fee - fb) addItems(p.storage, { bread: -(fee - fb) });
    addItems(o.storage, { bread: fee });
    p.borrow = { owner: o.id, st: a.st };
    logTo(state, o, p.name + ' borrowed your ' + T.name.toLowerCase() + ' this season and paid ' + fee + ' bread.');
    ctx.msg('You can use ' + o.name + "'s " + T.name.toLowerCase() + ' for crafting in the village until the season ends.');
  };

  // ---------- expeditions ----------
  E.expedition = (state) => state.expedition || null;
  E.expTotals = (x) => Object.values(x.members).reduce((t, m) => ({ ap: t.ap + m.ap, rations: t.rations + m.rations, n: t.n + 1 }), { ap: 0, rations: 0, n: 0 });
  A.planExpedition = (state, a, ctx, p) => {
    need(E.inVillage(p), 'You must be in the village.');
    need(!state.expedition, 'An expedition is already being planned or is away.');
    state.expedition = { id: 'x' + state.nextId++, stage: 'forming', by: p.id, season: state.season, members: {} };
    logAll(state, p.name + ' is gathering an expedition to the deep wilds. Join with AP and travel rations on the Town board.');
    ctx.msg('Expedition planned. It leaves at a season end once it has ' + C.EXPEDITION.needAp + ' AP and ' + C.EXPEDITION.needRations + ' rations from at least ' + C.EXPEDITION.minMembers + ' people.');
  };
  A.joinExpedition = (state, a, ctx, p) => {
    const x = state.expedition; need(x && x.stage === 'forming', 'No expedition is forming.');
    need(E.inVillage(p), 'You must be in the village.');
    const m = x.members[p.id] || (x.members[p.id] = { ap: 0, rations: 0 });
    if (a.ration) {
      const have = (p.inv.travel_ration || 0) + (p.storage.travel_ration || 0); need(have > 0, 'You have no travel ration.');
      if (p.inv.travel_ration) addItems(p.inv, { travel_ration: -1 }); else addItems(p.storage, { travel_ration: -1 });
      m.rations++; ctx.msg('You pack a ration for the expedition.'); return;
    }
    spend(p, C.EXPEDITION.apStep); m.ap += C.EXPEDITION.apStep;
    ctx.msg('You put ' + C.EXPEDITION.apStep + ' AP into the expedition (' + m.ap + ' from you).');
  };
  function expeditionSeason(state) {
    const x = state.expedition; if (!x) return;
    const X = C.EXPEDITION, tot = E.expTotals(x);
    if (x.stage === 'forming') {
      if (tot.ap >= X.needAp && tot.rations >= X.needRations && tot.n >= X.minMembers) {
        x.stage = 'away'; x.returns = state.season + 1 + X.awaySeasons;
        logAll(state, 'The expedition sets out into the deep wilds: ' + Object.keys(x.members).map((id) => state.players[id] ? state.players[id].name : '?').join(', ') + '. Back in ' + X.awaySeasons + ' seasons.');
      } else if (state.season - x.season >= X.gatherSeasons - 1) {
        for (const [id, m] of Object.entries(x.members)) { const q = state.players[id]; if (q && m.rations) addItems(q.storage, { travel_ration: m.rations }); }
        logAll(state, 'The expedition never set out: not enough people, AP or rations. Rations went back to their owners.');
        state.expedition = null;
      }
      return;
    }
    if (state.season + 1 < x.returns) return;
    const rng = makeRng(state.seed + '|exp|' + x.id);
    let power = 0; for (const [id, m] of Object.entries(x.members)) { const q = state.players[id]; power += m.ap * (1 + (q ? E.combatLevel(q) : 1) / 10); }
    const chance = clamp(0.35 + power / 400, 0.35, 0.9), win = rng() < chance;
    const pool = tot.ap * (win ? 1.5 : 0.4) + tot.rations * 2;
    const lines = [];
    for (const [id, m] of Object.entries(x.members)) {
      const q = state.players[id]; if (!q) continue;
      const part = pool * m.ap / Math.max(1, tot.ap), got = {};
      for (const [it, f] of Object.entries(X.loot)) { const n = Math.floor(part * f / C.VALUES[it] + rng()); if (n > 0) got[it] = n; }
      if (Object.keys(got).length) addItems(q.storage, got);
      q.renown += win ? X.renown : X.renown / 4;
      if (!win) q.hp = Math.max(1, Math.round(q.hp - E.maxHp(q) * 0.3));
      logTo(state, q, 'The expedition is back ' + (win ? 'in triumph' : 'battered') + '. Your share went to your storage: ' + (Object.keys(got).length ? fmtItems(got) : 'nothing') + '.');
      lines.push(q.name);
    }
    logAll(state, win ? 'The expedition is back from the deep wilds with treasure! (' + lines.join(', ') + ')' : 'The expedition limps home, beaten back by the deep wilds. (' + lines.join(', ') + ')');
    state.expedition = null;
  }

  // ---------- village identity ----------
  A.setCrest = (state, a, ctx, p) => {
    need(state.mayor === p.id || (!state.mayor && E.feastHost(state) === p.id), 'Only the Mayor (or, with no Mayor, the most renowned person home) sets the crest and motto.');
    const v = state.village;
    if (a.crest !== undefined) { need(C.CRESTS.includes(a.crest), 'Pick one of the crests.'); v.crest = a.crest; }
    if (a.motto !== undefined) v.motto = String(a.motto || '').trim().slice(0, 60);
    ctx.msg('The village banner is updated.');
  };
  E.activity = (state) => state.village.activity || (state.village.activity = {});
  const act = (state, skill) => { if (C.VILLAGE_TRAITS[skill]) { const a = E.activity(state); a[skill] = (a[skill] || 0) + 1; } };
  E.villageTrait = (state) => state.village.trait || null;
  function yearTrait(state) {
    const a = E.activity(state), top = Object.entries(a).sort((x, y) => y[1] - x[1])[0];
    const old = state.village.trait;
    if (top && top[1] >= 20) state.village.trait = top[0];
    state.village.activity = {};
    if (state.village.trait && state.village.trait !== old) logAll(state, 'Word spreads: Hexhaven is known as a ' + C.VILLAGE_TRAITS[state.village.trait].toLowerCase() + '. Everyone gets +' + Math.round(C.TRAIT_XP * 100) + '% ' + C.SKILLS[state.village.trait].name + ' XP.');
  }
  // =====================================================================
  // ---------- perks ----------
  E.perkOf = (p, skill, lvl) => ((p.perks || {})[skill + lvl]) || null;
  E.hasPerk = (p, skill, id) => !!p && C.PERKS[skill] && C.PERK_LEVELS.some((L) => E.perkOf(p, skill, L) === id);
  E.perksOpen = (p) => { const out = []; for (const sk of Object.keys(C.PERKS)) for (const L of C.PERK_LEVELS) if (E.lvl(p, sk) >= L && !E.perkOf(p, sk, L)) out.push([sk, L]); return out; };
  A.pickPerk = (state, a, ctx, p) => {
    const P = C.PERKS[a.skill]; need(P && P[a.lvl], 'No such perk.');
    need(E.lvl(p, a.skill) >= a.lvl, 'Reach ' + C.SKILLS[a.skill].name + ' ' + a.lvl + ' first.');
    need(!E.perkOf(p, a.skill, a.lvl), 'You already chose.');
    const ch = P[a.lvl].find((x) => x.id === a.id); need(ch, 'Pick one of the two.');
    (p.perks = p.perks || {})[a.skill + a.lvl] = ch.id;
    ctx.msg('Perk chosen: ' + ch.name + ' (' + ch.text.toLowerCase() + ').');
  };
  E.gatherAp = (p, skill) => (E.hasPerk(p, skill, 'swift') ? 1 : 2);

  // ---------- animals ----------
  A.buildPen = (state, a, ctx, p) => {
    const K = C.ANIMALS[a.kind]; need(K, 'Which animals?');
    need(E.inVillage(p), 'Pens go at your house in the village.');
    need(p.house, 'Build your house first: the pen goes behind it.');
    need(!((p.pens || {})[a.kind] >= 0), 'You already have a ' + K.pen.toLowerCase() + '.');
    const have = (k) => (p.inv[k] || 0) + (p.storage[k] || 0);
    for (const [k, n] of Object.entries(K.cost)) need(have(k) >= n, 'A ' + K.pen.toLowerCase() + ' needs ' + fmtItems(K.cost) + ' (bag or storage).');
    for (const [k, n] of Object.entries(K.cost)) { const fb = Math.min(n, p.inv[k] || 0); addItems(p.inv, { [k]: -fb }); if (n - fb) addItems(p.storage, { [k]: -(n - fb) }); }
    (p.pens = p.pens || {})[a.kind] = K.start;
    addXp(state, p, 'construction', 40, ctx);
    ctx.msg('Your ' + K.pen.toLowerCase() + ' is up, with ' + K.start + ' ' + K.name.toLowerCase() + '. Keep wheat in your storage to feed them.');
    logAll(state, p.name + ' built a ' + K.pen.toLowerCase() + '.');
  };
  A.slaughter = (state, a, ctx, p) => {
    const K = C.ANIMALS[a.kind]; need(K && (p.pens || {})[a.kind] > 1, 'Keep at least one so they can breed.');
    need(E.inVillage(p), 'You must be at home.');
    p.pens[a.kind]--; addItems(p.inv, K.meat);
    ctx.msg('You butcher a ' + K.one + ': ' + fmtItems(K.meat) + '.');
  };
  function animalsSeason(state, p, rng) {
    for (const [kind, n0] of Object.entries(p.pens || {})) {
      const K = C.ANIMALS[kind]; let n = n0; if (!K || n <= 0) continue;
      const feed = Math.ceil(n * K.eat), have = (p.storage.wheat || 0) + (E.inVillage(p) ? p.inv.wheat || 0 : 0);
      if (have < feed) {
        if (rng() < 0.25 && n > 1) { p.pens[kind] = n - 1; logTo(state, p, 'Your ' + K.name.toLowerCase() + ' went hungry (they need ' + feed + ' wheat in storage). One wandered off.'); }
        else logTo(state, p, 'Your ' + K.name.toLowerCase() + ' went hungry: no ' + feed + ' wheat in storage, so nothing from them this season.');
        continue;
      }
      const fs = Math.min(feed, p.storage.wheat || 0); addItems(p.storage, { wheat: -fs }); if (feed - fs) addItems(p.inv, { wheat: -(feed - fs) });
      const got = {}; for (const [it, per] of Object.entries(K.make)) { const q = Math.floor(n * per + rng()); if (q > 0) got[it] = q; }
      if (Object.keys(got).length) addItems(p.storage, got);
      if (n < K.cap && rng() < K.breed * (p.cls === 'farmer' ? 1.5 : 1)) p.pens[kind] = n + 1;
      logTo(state, p, 'Your ' + K.name.toLowerCase() + ' ate ' + feed + ' wheat' + (Object.keys(got).length ? ' and gave ' + fmtItems(got) + ' (in storage)' : '') + (p.pens[kind] > n ? '. One more was born!' : '.'));
    }
  }

  // ---------- sickness ----------
  E.sick = (state) => state.village.sick || null;
  A.tendSick = (state, a, ctx, p) => {
    need(E.inVillage(p), 'The sick are in the village.');
    const S = state.village.sick; need(S && S.n > 0, 'Nobody is sick right now.');
    const per = C.SICKNESS.cures[a.item]; need(per, 'That will not help. Remedies: poultices, tinctures, fever draughts, syrups, salves.');
    const n = Math.min(Math.floor(a.n || 1), p.inv[a.item] || 0, Math.ceil(S.n / per)); need(n > 0, 'You have none in your bag.');
    addItems(p.inv, { [a.item]: -n });
    const cured = Math.min(S.n, n * per); S.n -= cured;
    const v = state.village, pay = Math.min(cured * C.SICKNESS.pay, Math.max(0, Math.floor((v.food - v.pop) / C.ITEMS.bread.villageFood)));
    if (pay) { v.food -= pay * C.ITEMS.bread.villageFood; addItems(p.inv, { bread: pay }); }
    p.renown += cured * C.SICKNESS.renown;
    addXp(state, p, 'healing', 25 * cured, ctx);
    ctx.msg('You tend ' + cured + ' sick villager' + (cured > 1 ? 's' : '') + '.' + (pay ? ' The village pays you ' + pay + ' bread.' : ''));
    if (S.n <= 0) { state.village.sick = null; logAll(state, 'The sickness is over, thanks to ' + p.name + ' and the healers.'); }
  };
  function sicknessSeason(state, rng, players) {
    const v = state.village, S = E.seasonDef(state), K = C.SICKNESS;
    if (v.sick) {
      v.sick.n = Math.min(v.pop, Math.ceil(v.sick.n * K.grow));
      v.sick.age = (v.sick.age || 0) + 1;
      if (v.sick.age >= K.harmAfter) { const lost = Math.max(1, Math.floor(v.sick.n / 4)); v.pop = Math.max(4, v.pop - lost); logAll(state, 'The sickness takes its toll: ' + lost + ' villager' + (lost > 1 ? 's' : '') + ' died. ' + v.sick.n + ' are still sick.'); }
    } else {
      const ch = K.chance * (S.cold ? K.winter : 1) * (E.built(state, 'infirmary') ? K.infirmary : 1) * (v.pop >= 30 ? 1.5 : 1);
      if (state.season >= 6 && rng() < ch) { v.sick = { n: rng.int(K.start[0], K.start[1]), age: 0, since: state.season }; logAll(state, 'A sickness is going round the village: ' + v.sick.n + ' villagers are ill. Healers\' remedies can cure them; left alone it spreads and kills.'); }
    }
    // players at home may catch it
    if (v.sick) for (const p of players) if (E.inVillage(p) && !p.sick && rng() < K.catch * Math.min(1, v.sick.n / 6)) { p.sick = K.playerSeasons; logTo(state, p, 'You caught the sickness going round: ' + K.playerAp + ' AP less each season until you use a remedy (poultice, tincture, draught...) or it passes.'); }
  }

  // ---------- the trading outpost ----------
  E.outpostKey = (state) => state.outpost || null;
  // Shown until named: whoever first shares it on the town map (state.town.by[outpost]) may name it, like a named place.
  E.outpostName = (state) => (state.outpostNamed && state.outpostNamed.name) || C.OUTPOST.name;
  A.nameOutpost = (state, a, ctx, p) => {
    need(state.outpost && state.town.known[state.outpost], 'The trading outpost needs to be on the town map first.');
    need(state.town.by[state.outpost] === p.id, 'Only whoever first shared it on the town map can name it.');
    const name = String(a.name || '').replace(/[<>"&]/g, '').replace(/\s+/g, ' ').trim();
    need(name.length >= 2 && name.length <= 24, 'Names are 2 to 24 letters.');
    state.outpostNamed = { name, by: p.id, season: state.season };
    ctx.msg('You name the trading outpost "' + name + '".');
    logAll(state, p.name + ' named the trading outpost: ' + name + '.');
  };
  function placeOutpost(state) {
    if (state.outpost !== undefined) return;
    const rng = makeRng(state.seed + '|outpost'), D = C.OUTPOST.dist;
    const dirs = [[1, 0], [1, -1], [0, -1], [-1, 0], [-1, 1], [0, 1]], start = Math.floor(rng() * 6);
    for (let k = 0; k < 6 * D; k++) {
      // walk the ring at distance D starting from a random corner
      const [dq, dr] = dirs[(start + Math.floor(k / D)) % 6], [sq, sr] = dirs[(start + Math.floor(k / D) + 2) % 6], j = k % D;
      const q = dq * D + sq * j, r = dr * D + sr * j;
      const t = ensureTile(state, q, r);
      if (t && C.TERRAIN[t.t].passable && t.t !== 'river') { state.outpost = key(q, r); t.outpost = true; t.t = 'plains'; t.pois = []; return; }
    }
    state.outpost = null;
  }
  E.atOutpost = (state, p) => !!state.outpost && p.pos === state.outpost;
  const ostock = (state, it) => { state.ostock = state.ostock || {}; return state.ostock[it] !== undefined ? state.ostock[it] : (C.OUTPOST.sells[it] || [0])[0]; };
  E.outpostStock = ostock;
  E.outpostPrice = (state, it, n, p) => { const S = C.OUTPOST.sells[it]; if (!S) return null; return Math.max(1, Math.ceil(C.VALUES[it] * S[1] * n * (E.isMerchant(p) ? 1 - C.OUTPOST.merchantOff : 1))); };
  E.outpostWant = (it) => (C.OUTPOST.wants[it] || C.OUTPOST.other);
  E.outpostBarter = (good, price) => { const u = (C.VALUES[good] || 0) * E.outpostWant(good); return u > 0 ? Math.ceil(price / u) : Infinity; };
  A.outpostBuy = (state, a, ctx, p) => {
    need(E.atOutpost(state, p), 'You must be at ' + E.outpostName(state) + '.');
    const it = a.item, n = clamp(Math.floor(a.n || 1), 1, 100); need(C.OUTPOST.sells[it], E.outpostName(state) + ' does not sell that.');
    need(ostock(state, it) >= n, E.outpostName(state) + ' only has ' + Math.floor(ostock(state, it)) + ' left.');
    const price = E.outpostPrice(state, it, n, p);
    if (a.payWith === 'coin') { need(E.coinsOn(state), 'No coins yet.'); need(E.coins(p) >= price, 'You need ' + price + ' coins.'); addItems(p.inv, { coin: -price }); }
    else { const g = a.payWith, q = E.outpostBarter(g, price); need(g && isFinite(q) && E.payGoods(p).includes(g), 'Pay with goods from your bag.'); need((p.inv[g] || 0) >= q, 'That costs ' + q + ' ' + C.ITEMS[g].name.toLowerCase() + ' (you have ' + (p.inv[g] || 0) + ').'); addItems(p.inv, { [g]: -q }); }
    addItems(p.inv, { [it]: n }); state.ostock[it] = ostock(state, it) - n; gbump(p, 'trade');
    tradeXp(state, p, C.VALUES[it] * n, ctx);
    ctx.msg('Bought ' + n + ' ' + C.ITEMS[it].name.toLowerCase() + ' at ' + E.outpostName(state) + '.' + (E.isMerchant(p) ? ' (merchant price)' : ''));
  };
  A.outpostSell = (state, a, ctx, p) => {
    need(E.atOutpost(state, p), 'You must be at ' + E.outpostName(state) + '.');
    need(E.coinsOn(state), E.outpostName(state) + ' barters until the bank opens: pay for its goods with yours.');
    const it = a.item, n = clamp(Math.floor(a.n || 1), 1, 200); need((p.inv[it] || 0) >= n && E.payGoods(p).includes(it), 'Not in your bag.');
    const coins = Math.floor(C.VALUES[it] * E.outpostWant(it) * n);
    addItems(p.inv, { [it]: -n, coin: coins }); gbump(p, 'trade');
    tradeXp(state, p, C.VALUES[it] * n, ctx);
    ctx.msg('Sold ' + n + ' ' + C.ITEMS[it].name.toLowerCase() + ' for ' + coins + ' coins.');
  };
  function outpostSeason(state) {
    state.ostock = state.ostock || {};
    for (const [it, [base]] of Object.entries(C.OUTPOST.sells)) { const cur = ostock(state, it); state.ostock[it] = Math.round((cur + (base - cur) * C.OUTPOST.restock) * 10) / 10; }
  }
  // the trading errand: once trading reaches level 10 the outpost shows as a "?" on the map; find it, then put it on the town map
  E.errand = (state, p) => (!p.ai && E.lvl(p, 'trading') >= C.TRADE_QUEST_LVL && state.outpost && (p.errand || 0) < 2 ? (p.errand || 0) : null);
  function errandCheck(state, p, ctx) {
    if (E.lvl(p, 'trading') < C.TRADE_QUEST_LVL || !state.outpost) return;
    const st = p.errand || 0;
    if (st === 0 && p.pos === state.outpost) { p.errand = 1; p.renown += C.ERRAND.findRenown; addItems(p.inv, C.ERRAND.findReward); logTo(state, p, 'You reached ' + E.outpostName(state) + '! Merchants deal here at a quarter off. Now share the way on the town map so others can come.'); logAll(state, p.name + ' found the way to ' + E.outpostName(state) + ', a trading village in the wilds.'); }
    if ((p.errand || 0) === 1 && state.town.known[state.outpost]) { p.errand = 2; p.renown += C.ERRAND.shareRenown; addItems(p.inv, C.ERRAND.shareReward); logTo(state, p, E.outpostName(state) + ' is on the town map now. Everyone can find it, and roads can be built toward it.'); }
  }

  // ---------- roads, in tiers ----------
  E.roadTier = (t) => (t && t.road) || 0;
  E.roadNext = (state, t) => { const n = E.roadTier(t) + 1; return C.ROADS[n] ? n : null; };
  E.roadProblem = (state, k, mat) => {
    const t = state.tiles[k]; if (!t || k === '0,0' || t.outpost) return 'Roads are laid between places, not in them.';
    if (!C.TERRAIN[t.t].passable || t.t === 'river') return 'You cannot build a road here.';
    const n = E.roadNext(state, t); if (!n) return 'This road is already paved.';
    const R = C.ROADS[n]; if (E.era(state) < R.era) return R.name + 's need a ' + C.ERAS[R.era].name + ' (town hall).';
    if (R.mat && mat !== undefined && mat < 1) return 'Each shift on a ' + R.name.toLowerCase() + ' takes 1 ' + C.ITEMS[R.mat].name.toLowerCase() + '.';
    return null;
  };
  function roadShift(state, k, power, by, rng) {
    const t = state.tiles[k], n = E.roadNext(state, t), R = C.ROADS[n];
    t.roadWork = Math.round(((t.roadWork || 0) + power) * 10) / 10;
    if (t.roadWork >= R.work) { t.road = n; t.roadWork = 0; logAll(state, (by ? by + ' finished' : 'A') + ' ' + R.name.toLowerCase() + ' at ' + k + '.'); return R; }
    return null;
  }
  A.road = (state, a, ctx, p, rng) => {
    const t = state.tiles[p.pos], n = E.roadNext(state, t), R = n && C.ROADS[n];
    const prob = E.roadProblem(state, p.pos, R && R.mat ? p.inv[R.mat] || 0 : undefined); need(!prob, prob || '');
    spend(p, R.ap);
    if (R.mat && !(E.hasPerk(p, 'construction', 'mason') && rng() < 0.5)) addItems(p.inv, { [R.mat]: -1 });
    const done = roadShift(state, p.pos, E.workPower(p) * (E.hasPerk(p, 'construction', 'roadman') ? 1.5 : 1), p.name, rng);
    addXp(state, p, 'construction', C.ROAD.xp + n * 5, ctx);
    if (done) { p.renown += 0.5 * n; ctx.msg('The ' + done.name.toLowerCase() + ' is done! ' + (done.cut >= 9 ? 'Moving onto this hex costs 1 AP.' : 'Moving onto this hex costs ' + done.cut + ' AP less.')); }
    else ctx.msg(R.name + ': ' + t.roadWork + '/' + R.work + ' work.');
  };
  E.apply = function (state, action, now) {
    E.migrate(state);
    const handler = A[action.type];
    if (!handler) throw new Error('Unknown action ' + action.type);
    const messages = [];
    const ctx = { now, msg: (m) => messages.push(m), seasonEnded: false, playerId: action.pid };
    const rng = makeRng(state.seed + '|t|' + state.tick++);
    let p = null;
    if (action.type !== 'join' && !action.type.startsWith('admin')) {
      p = state.players[action.pid];
      if (!p) throw new Error('No such player.');
    }
    handler(state, action, ctx, p, rng);
    if (p) errandCheck(state, p, ctx);
    if (p && ['marketBuy', 'marketSell', 'takeOffer', 'acceptTrade', 'buy'].includes(action.type)) { gbump(p, 'trade'); if (action.type === 'acceptTrade') { const t0 = (state._lastTradeFrom && state.players[state._lastTradeFrom]); if (t0) gbump(t0, 'trade'); delete state._lastTradeFrom; } }
    if (p && p.wear) for (const k of Object.keys(p.wear)) if (!p.inv[k] && !Object.values(p.gear).includes(k)) delete p.wear[k];
    if (p) for (const [key, box] of [['storeWear', p.storage], ['campWear', p.campStash || {}]]) for (const k of Object.keys(p[key] || {})) { const L = p[key][k]; L.sort((x, y) => y - x); L.length = Math.min(L.length, box[k] || 0); if (!L.length) delete p[key][k]; }
    if (p && !['setRoutine', 'stopRoutine', 'done', 'reveal', 'toggleSecret', 'offerTrade', 'acceptTrade', 'declineTrade', 'say', 'propose', 'vote', 'voteMayor', 'trialVote', 'defend', 'accuse'].includes(action.type)) p.acted = true;
    if (p) for (const m of messages) logTo(state, p, m);
    if (!ctx.seasonEnded && E.seasonReady(state, now)) resolveSeason(state, ctx);
    return { messages, seasonEnded: ctx.seasonEnded, playerId: ctx.playerId };
  };
  // Called on load / timer: ends the season if the 24h deadline passed.
  E.tick = function (state, now) {
    if (Object.keys(state.players).length && now >= state.deadline) {
      const ctx = { now, msg: () => {}, seasonEnded: false };
      resolveSeason(state, ctx);
      return true;
    }
    return false;
  };

  G.HV.Engine = E;
})(typeof window !== 'undefined' ? window : globalThis);
