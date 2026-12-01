// =====================================================================
// UI — draws the state and turns clicks into actions. No game rules here.
// =====================================================================
{
  const { C, Engine: E } = HV;
  const store = HV.LocalStore();
  const root = document.getElementById('root');
  const SIZE = 30, SQ3 = Math.sqrt(3);
  const COLORS = ['#d4553a', '#3b82c4', '#3f9d5a', '#c9a227', '#8e5bd0', '#d0548f', '#1aa3a3', '#8a5a33', '#5b6bd6', '#e07b1f'];

  const ls = { get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }, set(k, v) { try { localStorage.setItem(k, v); } catch (e) {} } };
  let me = ls.get('hexhaven.me');
  let tab = 'here', sel = null, modal = null, mapMode = 'mine';
  // Phones show the map or one panel at a time, switched from a bottom bar.
  let mview = 'map';
  const isPhone = () => window.matchMedia('(max-width: 760px)').matches;
  const showPanel = (id) => { if (id) tab = id; mview = 'panel'; };
  const view = { cx: 0, cy: 0, scale: 1 };
  let built = false;

  // ---------- cloud save status ----------
  const CLOUD_TEXT = { off: '', connecting: ['☁ …', 'Connecting to your cloud save'], pending: ['☁ Saving…', 'Changes will be saved to the cloud in a moment'], saving: ['☁ Saving…', 'Saving to the cloud'], saved: ['☁ Saved', 'Saved to the cloud'], offline: ['☁ Offline', 'Cloud save can\'t be reached right now. The game keeps saving on this device and syncs when it can.'], error: ['☁ Not saved', 'The last cloud save failed. The game is still saved on this device; it will try again on your next action.'], full: ['☁ Full', 'Cloud storage is full. The game is still saved on this device.'] };
  function paintCloud() {
    const { status, at } = store.cloudStatus();
    const t = CLOUD_TEXT[status];
    const chip = document.getElementById('cloudchip');
    if (chip) { chip.textContent = t ? t[0] : ''; chip.title = t ? t[1] + (at ? ' · last cloud save ' + new Date(at).toLocaleString() : '') : ''; chip.className = 'cloudchip ' + status; chip.hidden = !t; }
    const line = document.getElementById('cloudline');
    if (line) line.textContent = t ? '(' + t[1] + (at ? ', last cloud save ' + new Date(at).toLocaleTimeString() : '') + '.)' : '';
  }
  store.onCloud(paintCloud);
  store.subscribe((s, res) => {
    if (!res || !res.remote) return;
    built = false; modal = null;
    if (!s) { me = null; render(); return; }
    if (!s.players[me] || s.players[me].ai) me = firstHuman(s);
    render(); toast('Loaded your newest save from the cloud.');
  });

  // people (not AI villagers): only they can be played from this device
  const humans = (s) => (s ? s.order.filter((id) => !s.players[id].ai) : []);
  const firstHuman = (s) => humans(s)[0] || null;
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const st = () => store.get();
  const P = () => { const s = st(); return s && s.players[me]; };
  const btn = (a, label, o = {}) => `<button class="${o.cls || 'small'}" data-a="${esc(JSON.stringify(a))}"${o.dis ? ' disabled' : ''}${o.title ? ` title="${esc(o.title)}"` : ''}>${label}</button>`;
  const rep = (act, dis) => btn({ type: '_routine', act }, '↻ Repeat', { dis, title: 'Keep doing this with leftover AP every season' });
  let pendingRoutine = null, repairPay = null;
  // ---------- icons: a small picture for every item, skill, place and person, so lists read at a glance ----------
  const IEMO = { coin: '🪙', wood: '🪵', stone: '🪨', copper_ore: '🟠', coal: '⚫', iron_ore: '🔘', gold_ore: '🟡', fish: '🐟', raw_meat: '🥩', boar_meat: '🍖', hide: '🟫', firewood: '🔥', herbs: '🌿', yarrow: '🌼', chamomile: '🌼', willow_bark: '🌳', nettle: '🌿', marsh_mallow: '🌸', wintergreen: '🍃', mushrooms: '🍄', mushroom_soup: '🍲', tincture_willow: '🧪', tincture_chamomile: '🧪', nettle_tonic: '🧉', honey_roast: '🍯', honeycomb: '🍯', spider_venom: '🕷️', truffle: '🍄', mallow_syrup: '🧴', berries: '🫐', flax: '🌾', linen: '🧵', bandage: '🩹', linen_sack: '🎒', travel_cloak: '🧥', plank: '🪵', charcoal: '⬛', nails: '📌', feather: '🪶', fletched_arrow: '🎯', meat_pie: '🥧', honey_cake: '🍰', wolf_pelt: '🐺', bear_pelt: '🐻', spider_silk: '🕸️', scrap_iron: '🔩', troll_fat: '🫙', fur_cloak: '🧥', fish_oil: '🫗', fried_fish: '🍤', fish_pie: '🥧', fever_draught: '🧪', warming_balm: '🧴', wheat: '🌾', cooked_fish: '🐟', cooked_meat: '🍗', bread: '🍞', travel_ration: '🥪', stew: '🍲', poultice: '🌱', salve: '🧴', copper_bar: '🟧', iron_bar: '⚙️', leather: '🟫', small_skin: '🐇', tent: '⛺', crude_axe: '🪓', crude_pick: '⛏️', fishing_rod: '🎣', fine_rod: '🎣', crude_bow: '🏹', hunting_bow: '🏹', crude_arrow: '🎯', cooking_kit: '🍳', lockpicks: '🗝️', grinding_stone: '🥌', repair_kit: '🧰', locked_box: '🔒', copper_axe: '🪓', copper_pick: '⛏️', iron_axe: '🪓', iron_pick: '⛏️', club: '🏏', copper_sword: '🗡️', iron_sword: '⚔️', leather_armor: '🦺', copper_armor: '🛡️', iron_armor: '🛡️', lucky_charm: '🍀', old_amulet: '📿', wolf_fang: '🦷' };
  const iemo = (k) => { const I = C.ITEMS[k]; if (!I) return '•'; if (I.scroll) return '📜'; if (I.broken && IEMO[I.broken]) return IEMO[I.broken]; return IEMO[k] || (I.food ? '🍽️' : I.slot ? '🛡️' : I.tool ? '🛠️' : '📦'); };
  const SKEMO = { woodcutting: '🪓', mining: '⛏️', fishing: '🎣', hunting: '🏹', farming: '🌾', herbalism: '🌿', cooking: '🍳', smithing: '⚒️', crafting: '🪚', construction: '🧱', tailoring: '🧵', attack: '⚔️', strength: '💪', defence: '🛡️', health: '❤️', scouting: '🧭', healing: '⚕️', trading: '🤝' };
  const PEMO = { grove: '🌲', old_wood: '🌳', rocks: '🪨', copper: '🟠', coal: '⚫', iron: '🔘', gold: '🟡', fishing: '🎣', rabbits: '🐇', deer: '🦌', herbs: '🌿', berries: '🫐', wild_wheat: '🌾', mushrooms: '🍄', flax: '🌾', ruins: '🏚️', cache: '📦', wreck: '⚓' };
  const MEMO = { wolf: '🐺', boar: '🐗', bandit: '🗡️', spider: '🕷️', orc: '👹', troll: '🧌', bear: '🐻', wraith: '👻', wyvern: '🐉' };
  const TEMO = { village: '🏘️', plains: '🌾', forest: '🌲', hills: '⛰️', mountains: '🏔️', swamp: '🐸', river: '🏞️', lake: '💧', sea: '🌊' };
  const GEMO = { elder: '🧓', bram: '🪓', tilda: '🍳', hask: '⛏️', yara: '🌿', corin: '🛡️' };
  // a row of small dashboard tiles; each one is a button (popup, help or a jump)
  const tileRow = (ts, cls = 'compact') => `<div class="vtiles ${cls}">${ts.filter(Boolean).map((t) => `<button class="vtile ${t.tone || ''}" ${t.attr || ''}${t.title ? ` title="${esc(t.title)}"` : ''}><span class="vt-top"><span class="vi" aria-hidden="true">${t.icon}</span><small>${t.label}</small>${t.attr ? '<span class="vq" aria-hidden="true">i</span>' : ''}</span><b>${t.value}</b>${t.pct !== undefined && t.pct !== null ? `<span class="vbar"><i style="width:${Math.max(0, Math.min(100, t.pct))}%"></i></span>` : ''}${t.sub ? `<small class="vs">${t.sub}</small>` : ''}</button>`).join('')}</div>`;
  const shead = (icon, title, extra = '') => `<h3 class="vh"><span class="hi" aria-hidden="true">${icon}</span>${title}${extra}</h3>`;
  const itemName = (k) => esc(C.ITEMS[k].name);
  const ilink = (k) => `<span class="ilink" data-item="${k}" role="button" tabindex="0" title="What is this?"><i class="ie" aria-hidden="true">${iemo(k)}</i>${esc(C.ITEMS[k].name)}</span>`;
  const knowsHerbs = (p) => p && (p.cls === 'healer' || !!(p.licences || {}).healer);
  const HERB_SECRET = 'A wild herb. Only a healer knows what it is good for.';
  function itemDesc(k) { const I = C.ITEMS[k]; return I.herb && !knowsHerbs(P()) ? HERB_SECRET : (I.desc || I.note || ''); }
  function itemStats(k) {
    const I = C.ITEMS[k], out = [];
    if (I.food) out.push('eat: +' + I.food + ' health');
    if (C.GROWS[k]) out.push('gathered in ' + E.growSeasonsText(k));
    if (I.carry) out.push('in your bag: +' + I.carry + ' carrying capacity (one counts)');
    if (I.warm) out.push(I.warm === 2 ? 'in your bag: a quarter of the chill chance, no winter cold' : 'in your bag: half the chill chance and winter cold');
    if (I.heal) out.push('use: +' + I.heal + ' health (+ Healing bonus), treats a wound');
    if (I.wellFed) out.push('for supper: well fed, +' + I.wellFed + ' AP next season');
    if (I.effect === 'chill') out.push('cures a winter chill');
    if (I.effect === 'warm') out.push('winter: no cold damage outside, no chill this season');
    if (I.tool) out.push('tool for ' + C.SKILLS[I.tool].name.toLowerCase() + (I.crude ? ', ' + Math.round(E.CRUDE_SUCCESS * 100) + '% chance per try' : '') + (I.bonus ? ', +' + I.bonus + ' per gather' : ''));
    if (I.dur) out.push('lasts ' + I.dur + ' uses');
    if (I.broken) out.push('market repair: ' + C.ITEMS[I.broken].repairPrice + ' food + ' + C.MARKET_REPAIR_AP + ' AP');
    if (I.slot) out.push((I.slot === 'armor' ? 'armour' : I.slot) + ': ' + ['atk', 'dmg', 'def', 'hp'].filter((x) => I[x]).map((x) => '+' + I[x] + ' ' + { atk: 'accuracy', dmg: 'damage', def: 'armour', hp: 'health' }[x]).join(', '));
    if (I.req) out.push('needs ' + Object.entries(I.req).map(([a, l]) => C.SKILLS[a].name + ' ' + l).join(', '));
    if (C.VALUES[k]) out.push('worth about ' + C.VALUES[k] + ' coin' + (C.VALUES[k] === 1 ? '' : 's'));
    if (I.villageFood) out.push(I.villageFood + ' village food');
    out.push('weight ' + I.w);
    return out.join(' · ');
  }
  function itemInfoHtml(k) {
    const I = C.ITEMS[k], p = P();
    const makes = C.RECIPES.filter((R) => R.out[k]), uses = C.RECIPES.filter((R) => R.in[k] || R.tool === k);
    const src = [];
    for (const [pid, D] of Object.entries(C.POIS)) if (D.item === k || (D.extra || {})[k]) src.push('gathered at a ' + D.name.toLowerCase() + ' (' + C.SKILLS[D.skill].name + ' ' + D.lvl + (E.TOOL_SKILLS[D.skill] ? ', needs ' + E.TOOL_SKILLS[D.skill] : '') + ')');
    for (const [mid, M] of Object.entries(C.MONSTERS)) if ((M.loot || {})[k] || (M.rare || {})[k]) src.push('dropped by ' + M.name.toLowerCase() + 's');
    if (C.CARAVAN[k]) src.push('sold by the passing caravan, to merchants only');
    else if (C.MARKET.stock[k] !== undefined) src.push('sold at the market');
    if (k === 'coin') src.push('sunken purses when fishing, ruins, caches, shipwrecks, locked boxes, bandits, quests, and selling goods');
    for (const R of makes) src.push('made from ' + E.fmtItems(R.in) + (R.prof.length ? ' (' + R.prof.map((c) => C.CLASSES[c].name.toLowerCase() + 's').join(', ') + ' only)' : ''));
    const secret = I.herb && !knowsHerbs(p);
    return `<h2><span aria-hidden="true">${iemo(k)}</span> ${esc(I.name)}</h2><p>${esc(itemDesc(k))}</p><p class="note">${esc(itemStats(k))}</p>
      ${p && (p.inv[k] || p.storage[k]) ? `<p class="note">You have ${p.inv[k] || 0} in your bag and ${p.storage[k] || 0} in storage.</p>` : ''}
      ${src.length ? fold('i-src', '📍', 'Where it comes from', [...new Set(src)].length + ' way' + ([...new Set(src)].length > 1 ? 's' : ''), '<ul>' + [...new Set(src)].map((x) => '<li>' + esc(x) + '</li>').join('') + '</ul>') : ''}
      ${uses.length && !secret ? fold('i-use', '🛠️', 'Used to make', uses.length + ' recipe' + (uses.length > 1 ? 's' : ''), '<ul>' + uses.map((R) => '<li>' + ilink(Object.keys(R.out)[0]) + (R.tool === k ? ' (as a tool)' : '') + '</li>').join('') + '</ul>') : ''}`;
  }
  const r1 = (x) => Math.round(x * 10) / 10;

  // ---------- toasts ----------
  function toast(text, err) {
    const el = document.createElement('div');
    el.className = 'toast' + (err ? ' err' : '');
    el.textContent = text;
    const box = document.getElementById('toasts');
    box.appendChild(el);
    while (box.children.length > 2) box.firstChild.remove();
    setTimeout(() => el.remove(), err ? 4000 : 2600);
  }

  function dispatch(a) {
    if (a.type !== 'join' && !a.type.startsWith('admin')) a.pid = me;
    try {
      const res = store.dispatch(a);
      if (res.playerId && a.type === 'join') { me = res.playerId; ls.set('hexhaven.me', me); }
      res.messages.slice(-2).forEach((m) => toast(m));

      return true;
    } catch (e) { toast(e.message, true); return false; }
  }

  // ---------- skeleton ----------
  function render() {
    const s = st();
    if (!s) { built = false; root.innerHTML = welcomeHtml(); return; }
    if (!s.players[me] || s.players[me].ai) me = firstHuman(s);
    if (!me) { built = false; root.innerHTML = '<div class="welcome"></div>'; modal = modal || 'join'; renderModal(); return; }
    if (!built) {
      root.innerHTML = `<div class="app"><header class="top" id="top"></header><div class="main">
        <div class="mapwrap"><svg id="map" role="img" aria-label="Hex map"></svg>
          <div class="mapbtns"><button id="zin" aria-label="Zoom in">+</button><button id="zout" aria-label="Zoom out">−</button><button id="zme" aria-label="Centre on me">◎</button><button id="ztown" class="wide">Town map</button></div>
          <div class="mapbanner" id="banner" hidden></div>
          <div class="legend"><button class="help" data-help="map" aria-label="Map help">?</button></div>
          <div class="card" id="card" hidden></div></div>
        <aside class="side"><nav class="tabs" id="tabs"></nav><div class="pane" id="pane"></div></aside></div>
        <nav class="mnav" id="mnav" aria-label="Views"></nav></div>`;
      built = true;
      bindMap();
      centerOnMe();
    }
    renderTop(); renderMap(); renderCard(); renderTabs(); renderPane(); renderModal();
    checkSeasonPopup();
  }

  function welcomeHtml() {
    return `<div class="welcome"><div><h1>Hexhaven</h1>
      <p class="mute">Prototype, stage 1. Everyone starts as a nobody in a small village. Explore the hex wilds, gather, craft, take quests and grow the village together, or for yourself.</p>
      <label class="field"><span>World seed (same seed = same map)</span><input id="seed" value="${Math.random().toString(36).slice(2, 8)}"></label>
      <label class="field"><span>AI villagers (they take the trades nobody has, and buy, sell, trade and vote on their own)</span><select id="aicount">${[0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => `<option value="${n}"${n === 5 ? ' selected' : ''}>${n === 0 ? 'None' : n}</option>`).join('')}</select></label>
      <button class="primary" id="newworld">Create world</button>
      <h3>Have a save?</h3>
      <textarea id="importtxt" placeholder="Paste a save here"></textarea>
      <p><button id="importbtn">Load save</button></p></div></div>`;
  }

  // ---------- top bar ----------
  function timeLeft(s) {
    const ms = s.deadline - Date.now();
    if (ms <= 0) return 'now';
    const h = Math.floor(ms / 3600e3), m = Math.floor((ms % 3600e3) / 60e3);
    return h + 'h ' + m + 'm';
  }
  const ICONS = {
    bolt: '<path d="M13 2L4 14h6l-2 8 10-13h-6l2-7z" fill="currentColor"/>',
    heart: '<path d="M12 21s-7.5-4.6-9.5-9.3C1 8.2 3.2 4.5 6.9 4.5c2.1 0 3.6 1.1 5.1 3 1.5-1.9 3-3 5.1-3 3.7 0 5.9 3.7 4.4 7.2C19.5 16.4 12 21 12 21z" fill="currentColor"/>',
    star: '<path d="M12 2.5l2.9 6 6.6.9-4.8 4.6 1.2 6.5L12 17.4 6.1 20.5l1.2-6.5L2.5 9.4l6.6-.9z" fill="currentColor"/>',
    bag: '<path d="M8 7V6a4 4 0 018 0v1h3l1 14H4L5 7h3zm2 0h4V6a2 2 0 00-4 0v1z" fill="currentColor"/>',
    coin: '<circle cx="12" cy="12" r="9" fill="currentColor"/><circle cx="12" cy="12" r="6" fill="none" stroke="#7a5a12" stroke-width="1.5" opacity=".6"/><path d="M12 8v8" stroke="#7a5a12" stroke-width="1.8" stroke-linecap="round" opacity=".7"/>'
  };
  const ico = (k, sz = 18) => `<svg viewBox="0 0 24 24" width="${sz}" height="${sz}" aria-hidden="true">${ICONS[k]}</svg>`;
  const EMBLEM = `<svg viewBox="0 0 48 48" width="40" height="40" aria-hidden="true"><defs><linearGradient id="emb" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#f3d27a"/><stop offset="1" stop-color="#c8862f"/></linearGradient></defs><polygon points="24,2 43,13 43,35 24,46 5,35 5,13" fill="url(#emb)"/><polygon points="24,7 38.5,15.5 38.5,32.5 24,41 9.5,32.5 9.5,15.5" fill="#173226"/><path d="M14 33l7-11 4 6 3-4 6 9z" fill="#5f9b6a"/><path d="M19 33v-6l5-4 5 4v6z" fill="#f3d27a"/><rect x="22.5" y="29" width="3" height="4" fill="#173226"/></svg>`;
  function renderTop() {
    const s = st(), p = P();
    const max = E.maxHp(p), w = E.weight(p.inv), cap = E.carryCap(p), S = E.seasonDef(s), art = SEASON_ART[S.id];
    const waiting = s.order.filter((id) => { const o = s.players[id]; return !o.done && !(o.routine && !o.acted); }).length;
    const alerts = [];
    if (!E.inVillage(p) && !p.inv.travel_ration) alerts.push(`<button class="pill bad" data-help="rations">${p.hunger ? 'Hungry ×' + p.hunger : 'No ration'}</button>`);
    else if (E.inVillage(p) && !E.mealOptions(p).length) alerts.push(`<button class="pill bad" data-help="rations">${p.hunger ? 'Hungry ×' + p.hunger : 'No food for supper'}</button>`);
    else if (p.hunger) alerts.push(`<button class="pill bad" data-help="rations">Hungry ×${p.hunger}</button>`);
    if (w > cap) alerts.push(`<span class="pill bad" title="Moving costs +2 AP">Overloaded</span>`);
    if (p.chill > 0 || p.chillSeason === s.season) alerts.push(`<button class="pill bad" data-help="ailments">Chill −${C.CHILL_AP} AP</button>`);
    if (p.wounded) alerts.push(`<button class="pill bad" data-help="ailments">Wounded</button>`);
    if (p.sick) alerts.push(`<button class="pill bad" data-help="ailments">Sick −${C.SICKNESS.playerAp} AP</button>`);
    for (const k of Object.keys(p.inv).filter((k) => C.ITEMS[k].broken).slice(0, 2)) alerts.push(`<button class="pill bad" data-repair="${k}" title="Repair it">${esc(C.ITEMS[C.ITEMS[k].broken].name)} broken · Repair</button>`);
    const inc = (s.trades || []).filter((t) => t.to === me).length;
    if (inc) alerts.push(`<button class="pill hot" id="gotrades">${inc} trade offer${inc > 1 ? 's' : ''}</button>`);
    if (p.routine) alerts.push(`<span class="pill" title="${esc(p.routine.label)}">↻ ${esc(p.routine.label.length > 24 ? p.routine.label.slice(0, 23) + '…' : p.routine.label)} ${btn({ type: 'stopRoutine' }, 'Stop')}</span>`);
    const apPct = (p.ap / C.AP_PER_SEASON) * 100, hpPct = (p.hp / max) * 100;
    document.getElementById('top').innerHTML = `
      <div class="logo">${EMBLEM}<div><span class="wordmark">Hexhaven</span><span class="tagline">a village in the wilds</span></div></div>
      <button class="sbadge" data-help="season" style="--c1:${art.c1};--c2:${art.c2}" title="Season details">
        <svg viewBox="0 0 64 64" width="30" height="30" aria-hidden="true">${art.icon}</svg>
        <span><b>${S.name} · Y${Math.floor(s.season / 4) + 1}</b><small>${timeLeft(s)} left · ${waiting} playing</small></span></button>
      <button class="gauge ap tbtn" data-topop="ap" title="Action points: what changes them"><span class="gi">${ico('bolt')}</span><div class="gb"><div class="gt"><span>Action</span><b>${p.ap}<small>/${C.AP_PER_SEASON}</small></b></div><div class="track"><i style="width:${apPct}%"></i></div></div></button>
      <button class="gauge hp tbtn${hpPct < 35 ? ' low' : ''}" data-topop="hp" title="Health: what heals you"><span class="gi">${ico('heart')}</span><div class="gb"><div class="gt"><span>Health</span><b>${p.hp}<small>/${max}</small></b></div><div class="track"><i style="width:${hpPct}%"></i></div></div></button>
      ${E.coinsOn(s) ? `<div class="schip coin" title="Coins in your bag">${ico('coin', 16)}<b>${E.coins(p)}</b></div>` : ''}
      <button class="schip tbtn" data-topop="renown" title="Renown (${E.renownTitle(p)}): what it gives you and how to earn it">${ico('star', 16)}<b>${Math.floor(p.renown)}</b></button>
      <button class="schip tbtn${w > cap ? ' bad' : ''}" data-topop="bag" title="Your bag">${ico('bag', 16)}<b>${Math.round(w)}<small>/${cap}</small></b></button>
      ${alerts.join('')}
      <span class="spacer"></span>
      <label class="wchip" style="--pc:${p.color}"><span class="dot">${esc(p.name[0].toUpperCase())}</span><select id="who" aria-label="Playing as">${humans(s).map((id) => `<option value="${id}"${id === me ? ' selected' : ''}>${esc(s.players[id].name)}</option>`).join('')}<option value="+">+ Add player…</option></select></label>
      <span id="cloudchip" class="cloudchip"></span>
      <button id="donebtn" class="donebtn${p.done ? ' is-done' : ''}" title="${p.done ? 'Click to take your turn back' : 'Finished for this season'}">${p.done ? '✓ Done' : 'Done'}</button>
      <button id="menubtn" class="menubtn" aria-label="Menu">☰</button>`;
    paintCloud();
  }

  // ---------- map ----------
  const px = (q, r) => [SIZE * SQ3 * (q + r / 2), SIZE * 1.5 * r];
  const corners = (sz) => [...Array(6)].map((_, i) => { const a = Math.PI / 180 * (60 * i - 30); return (sz * Math.cos(a)).toFixed(1) + ',' + (sz * Math.sin(a)).toFixed(1); }).join(' ');
  const HEX = corners(SIZE - 0.5);
  const SYMBOLS = `<defs>
    <symbol id="sym-forest" viewBox="-12 -12 24 24"><path d="M-7 5 L-3 -7 L1 5 Z M-1 6 L4 -5 L9 6 Z" fill="#2f5a32"/><path d="M-3.6 5v3M4 6v3" stroke="#4a3523" stroke-width="1.5"/></symbol>
    <symbol id="sym-hills" viewBox="-12 -12 24 24"><path d="M-10 6 Q-5 -4 0 6 M-2 6 Q4 -7 10 6" fill="none" stroke="#7d6640" stroke-width="2"/></symbol>
    <symbol id="sym-mountains" viewBox="-12 -12 24 24"><path d="M-10 8 L-2 -8 L6 8 Z" fill="#6c6a67"/><path d="M-4.6 -3 L-2 -8 L0.6 -3 L-1 -2 L-2.6 -4 Z" fill="#f2f2f0"/><path d="M1 8 L6 -1 L11 8 Z" fill="#7d7a76"/></symbol>
    <symbol id="sym-swamp" viewBox="-12 -12 24 24"><path d="M-7 6v-8M-4 6v-11M5 6v-9M8 6v-6" stroke="#3f4f33" stroke-width="1.6"/><path d="M-10 7 h20" stroke="#4d6b6b" stroke-width="2"/></symbol>
    <symbol id="sym-plains" viewBox="-12 -12 24 24"><path d="M-7 4 l1.5 -4 l1.5 4 M3 0 l1.5 -4 l1.5 4 M-2 8 l1.5 -4 l1.5 4" fill="none" stroke="#6f8f4a" stroke-width="1.4"/></symbol>
    <symbol id="sym-lake" viewBox="-12 -12 24 24"><path d="M-8 -2 q2 -2 4 0 t4 0 t4 0 M-6 4 q2 -2 4 0 t4 0 t4 0" fill="none" stroke="#d6e8f2" stroke-width="1.5"/></symbol>
    <symbol id="sym-river" viewBox="-12 -12 24 24"><path d="M-11 -4 q5 -4 10 0 t11 0 M-11 4 q5 -4 10 0 t11 0" fill="none" stroke="#e4f1f7" stroke-width="1.6"/></symbol>
    <symbol id="sym-sea" viewBox="-12 -12 24 24"><path d="M-9 -3 q2.2 -2.5 4.5 0 t4.5 0 t4.5 0 M-6 4 q2.2 -2.5 4.5 0 t4.5 0 t4.5 0" fill="none" stroke="#a9cbe0" stroke-width="1.6"/></symbol>
    <symbol id="sym-lake-ice" viewBox="-12 -12 24 24"><path d="M-7 -3 l5 2 l4 -4 M-1 -1 l2 6 M2 -5 l6 3" fill="none" stroke="#8fb3c6" stroke-width="1"/></symbol>
    <symbol id="sym-river-ice" viewBox="-12 -12 24 24"><path d="M-8 0 l6 -2 l5 3 l6 -2" fill="none" stroke="#8fb3c6" stroke-width="1"/></symbol>
    <symbol id="sym-village" viewBox="-12 -12 24 24"><path d="M-9 8 V0 L-4 -5 L1 0 V8 Z" fill="#8c4f2b"/><path d="M-10 0 L-4 -6 L2 0" fill="none" stroke="#5a2f19" stroke-width="2"/><path d="M2 8 V2 L6 -2 L10 2 V8 Z" fill="#a86438"/><rect x="-5.5" y="3" width="3" height="5" fill="#3a2414"/></symbol>
  </defs>`;

  function visibleTo(s, p) {
    const vis = new Set();
    const [q, r] = E.unkey(p.pos), rad = E.visionRadius(p);
    for (let dq = -rad; dq <= rad; dq++) for (let dr = -rad; dr <= rad; dr++) if (E.hexDist(0, 0, dq, dr) <= rad) vis.add(E.key(q + dq, r + dr));
    vis.add('0,0');
    return vis;
  }

  // darker (f < 1) or lighter (f > 1) version of a #rrggbb colour
  const shade = (hex, f) => '#' + [1, 3, 5].map((i) => { const v = parseInt(hex.slice(i, i + 2), 16); return Math.max(0, Math.min(255, Math.round(f > 1 ? v + (255 - v) * (f - 1) : v * f))).toString(16).padStart(2, '0'); }).join('');
  // Width of a place name in map units (measured once per name and size).
  const textW = (() => { let ctx = null; const cache = {}; return (txt, fs) => { const k = fs + '|' + txt; if (cache[k]) return cache[k]; if (!ctx) { try { ctx = document.createElement('canvas').getContext('2d'); } catch (e) { ctx = null; } } let w = txt.length * fs * 0.7; if (ctx) { ctx.font = `700 ${fs}px Cinzel, Georgia, serif`; w = ctx.measureText(txt).width + txt.length * fs * 0.06; } return (cache[k] = w); }; })();
  // Pick where a place's name goes. The whole label must sit over hexes of that place (it may lie
  // flat, along a hex diagonal, or upright), never over the village or a place of interest
  // (ruins, lairs, caches), a camp, a pile or a player, and never over another name.
  // Tries big lettering near the middle first; shrinks to fit. Returns null if it cannot fit at all.
  const pxToKey = (x, y) => {
    const qf = (SQ3 / 3 * x - y / 3) / SIZE, rf = (2 / 3 * y) / SIZE, sf = -qf - rf;
    let q = Math.round(qf), r = Math.round(rf); const s3 = Math.round(sf);
    const dq = Math.abs(q - qf), dr = Math.abs(r - rf), ds = Math.abs(s3 - sf);
    if (dq > dr && dq > ds) q = -r - s3; else if (dr > ds) r = -q - s3;
    return E.key(q, r);
  };
  const ANGLES = [[0, 0], [-60, 1.6], [60, 1.6], [90, 2.6]]; // [degrees, penalty]
  function placeLabel(ks, id, comp, name, busy, known, taken) {
    const W1 = SIZE * SQ3;
    const set = new Set(ks);
    const pts = ks.map((k) => { const [q, r] = E.unkey(k); const [x, y] = px(q, r); return { x, y, k, q, r }; });
    const cx = pts.reduce((a, o) => a + o.x, 0) / pts.length, cy = pts.reduce((a, o) => a + o.y, 0) / pts.length;
    // candidate centres: each hex, and the midpoint of each pair of neighbouring hexes
    const cands = pts.filter((o) => !busy(o.k)).map((o) => ({ x: o.x, y: o.y }));
    for (const o of pts) for (const [a, b] of E.neighbors(o.q, o.r)) { const k2 = E.key(a, b); if (k2 > o.k && set.has(k2)) { const [x2, y2] = px(a, b); cands.push({ x: (o.x + x2) / 2, y: (o.y + y2) / 2 }); } }
    cands.sort((a, b) => Math.hypot(a.x - cx, a.y - cy) - Math.hypot(b.x - cx, b.y - cy));
    const big = Math.round(11 + Math.min(9, Math.sqrt(ks.length) * 2));
    // the hexes a label covers: sample along its length, on its middle line and a little above and below
    const covers = (c, ang, fs) => {
      const half = textW(name, fs) / 2 + 2, a = ang * Math.PI / 180, ux = Math.cos(a), uy = Math.sin(a), off = fs * 0.32;
      const out = new Set();
      for (let t = -half; t <= half + 0.1; t += Math.min(5, half)) for (const o of [0, -off, off]) out.add(pxToKey(c.x + ux * t - uy * o, c.y + uy * t + ux * o));
      return out;
    };
    let best = null;
    for (const c of cands.slice(0, 60)) {
      for (const [ang, pen] of ANGLES) {
        for (let fs = big; fs >= 9; fs--) {
          const hexes = covers(c, ang, fs);
          let ok = true;
          for (const k of hexes) if (!set.has(k) || !known.has(k) || busy(k) || taken.has(k)) { ok = false; break; }
          if (!ok) continue;
          const score = Math.hypot(c.x - cx, c.y - cy) / W1 * 0.6 + pen + (big - fs) * 0.35;
          if (!best || score < best.score) best = { x: c.x, y: c.y, fs, ang, score, hexes };
          break;
        }
      }
    }
    return best;
  }
  function renderMap() {
    const s = st(), p = P();
    const svg = document.getElementById('map');
    const town = mapMode === 'town';
    const known = new Set(town ? Object.keys(s.town.known) : [...Object.keys(p.known), ...Object.keys(s.town.known)]);
    const banner = document.getElementById('banner');
    banner.hidden = !town;
    if (town) banner.innerHTML = `<b>Town map</b> · everything players have shared (${known.size} hexes). <button class="small" id="townback">Back to my map</button>`;
    document.getElementById('ztown').textContent = town ? 'My map' : 'Town map';
    const fog = new Set();
    let tiles = '', marks = '';
    const vis = visibleTo(s, p);
    const winter = !!E.seasonDef(s).cold;
    for (const k of known) {
      const t = s.tiles[k]; if (!t) continue;
      for (const [a, b] of E.neighbors(t.q, t.r)) { const nk = E.key(a, b); if (!known.has(nk)) fog.add(nk); }
      const [x, y] = px(t.q, t.r);
      const art = C.ART.terrain[t.t];
      const iced = winter && art.ice;
      const fill = art.img ? '' : `<polygon class="hex" points="${HEX}" fill="${iced ? art.ice : art.fill}"/>`;
      const img = art.img ? `<clipPath id="c${k.replace(',', '_')}"><polygon points="${HEX}"/></clipPath><image href="${esc(art.img)}" x="${-SIZE}" y="${-SIZE}" width="${SIZE * 2}" height="${SIZE * 2}" clip-path="url(#c${k.replace(',', '_')})" preserveAspectRatio="xMidYMid slice"/>` : '';
      const dark = t.tier ? `<polygon points="${HEX}" fill="#000" opacity="${t.tier * 0.08}"/>` : '';
      const isSecret = !town && (p.secret || {})[k];
      const secret = town ? '' : isSecret ? `<circle cx="0" cy="${-SIZE * 0.6}" r="3.6" fill="#1b2420" stroke="#fff" stroke-width="1.3"><title>Kept secret</title></circle>` : !s.town.known[k] ? `<circle cx="0" cy="${-SIZE * 0.6}" r="3" fill="none" stroke="#fff" stroke-width="1.3" opacity=".9"><title>Not on the town map yet</title></circle>` : '';
      let pm = '';
      const found = town ? (s.town.pois[k] || []) : E.foundPois(s, p, k);
      found.slice(0, 4).forEach((i, n) => {
        const po = t.pois[i]; let c = '#f4efe0';
        if (po.type === 'lair') c = po.count > 0 ? '#d9473a' : '#7a7a7a';
        else if (po.type === 'ruins') c = po.looted ? '#7a7a7a' : '#9a6bd1';
        else if (C.POIS[po.type].kind === 'cache') c = po.looted ? '#7a7a7a' : '#e0b84a';
        pm += `<circle cx="${(n - (Math.min(found.length, 4) - 1) / 2) * 8}" cy="${SIZE * 0.55}" r="3.2" fill="${c}" stroke="rgba(0,0,0,.5)" stroke-width=".8"/>`;
      });
      if (t.piles.length) pm += `<rect x="${SIZE * 0.42}" y="${-SIZE * 0.2}" width="7" height="7" fill="#7b4f2a" stroke="#000" stroke-width=".6"/>`;
      const co = E.campOwner(s, k);
      if (co && (co.id === me || (!town && vis.has(k)))) pm += `<path d="M${-SIZE * 0.66} 5 l6.5 -11 l6.5 11 z" fill="${co.color}" stroke="${co.id === me ? '#fff' : '#000'}" stroke-width="${co.id === me ? 1.4 : .7}"><title>${co.id === me ? 'Your camp' : esc(co.name) + "'s camp"}</title></path>`;
      // the outpost hex is cleared of its terrain symbol so its icon and name don't glitch into the trees/hills/etc.
      const road = t.outpost ? `<circle cy="-4" r="${SIZE * 0.4}" fill="rgba(255,248,230,.9)" stroke="#b07a22" stroke-width="2"/><text y="1" text-anchor="middle" font-size="16">🏪</text><text y="19" text-anchor="middle" font-size="7" font-weight="700" fill="#3c2a12" stroke="#fdf6e3" stroke-width="2.2" paint-order="stroke" style="stroke-linejoin:round" textLength="30" lengthAdjust="spacingAndGlyphs">${esc(E.outpostName(s))}</text><title>${esc(E.outpostName(s))}, a trading village</title>` : '';
      const sym = t.outpost ? '' : `<use href="#sym-${t.t}${winter && art.ice ? '-ice' : ''}" x="-11" y="-13" width="22" height="22"/>`;
      tiles += `<g data-k="${k}" transform="translate(${x.toFixed(1)},${y.toFixed(1)})">${fill}${img}${dark}${road}${sym}${secret}${pm}</g>`;
    }
    const questMark = !town && s.outpost && !known.has(s.outpost) && E.errand(s, p) !== null;
    if (questMark) fog.add(s.outpost);
    for (const k of fog) {
      const [a, b] = E.unkey(k); const [x, y] = px(a, b);
      const mark = questMark && k === s.outpost ? `<text y="8" text-anchor="middle" font-size="22" font-weight="bold" fill="#6e6e6e" stroke="#fff" stroke-width="2.5" paint-order="stroke" style="stroke-linejoin:round">?</text><title>Somewhere out here, by your reckoning. Trading got you this far.</title>` : '';
      tiles += `<g data-k="${k}" transform="translate(${x.toFixed(1)},${y.toFixed(1)})"><polygon class="fog" points="${HEX}"/>${mark}</g>`;
    }
    // roads: a line from each road hex toward its road neighbours (and the villages), coloured by tier
    {
      let rd = '';
      const isNode = (k) => k === '0,0' || (s.tiles[k] && (s.tiles[k].road || s.tiles[k].outpost));
      for (const k of known) {
        const t = s.tiles[k]; if (!t || !t.road) continue;
        const R = C.ROADS[t.road], [q, r] = E.unkey(k), [x, y] = px(q, r); let any = false;
        for (const [a, b] of E.neighbors(q, r)) { const nk = E.key(a, b); if (!known.has(nk) || !isNode(nk)) continue; any = true; const [nx, ny] = px(a, b); rd += `<path d="M${x.toFixed(1)} ${y.toFixed(1)}L${((x + nx) / 2).toFixed(1)} ${((y + ny) / 2).toFixed(1)}" stroke="${R.color}" class="road r${t.road}"/>`; }
        if (!any) rd += `<path d="M${(x - SIZE * 0.45).toFixed(1)} ${(y + 6).toFixed(1)}L${(x + SIZE * 0.45).toFixed(1)} ${(y + 6).toFixed(1)}" stroke="${R.color}" class="road r${t.road}"/>`;
      }
      // the village and Millbrook draw their half of a road that touches them
      for (const k of ['0,0', s.outpost].filter(Boolean)) { if (!known.has(k)) continue; const [q, r] = E.unkey(k), [x, y] = px(q, r); for (const [a, b] of E.neighbors(q, r)) { const nk = E.key(a, b), t = s.tiles[nk]; if (!t || !t.road || !known.has(nk)) continue; const [nx, ny] = px(a, b); rd += `<path d="M${x.toFixed(1)} ${y.toFixed(1)}L${((x + nx) / 2).toFixed(1)} ${((y + ny) / 2).toFixed(1)}" stroke="${C.ROADS[t.road].color}" class="road r${t.road}"/>`; } }
      if (rd) tiles += `<g class="roads">${rd}</g>`;
    }
    // protected land: a golden line round the edge of what the village keeps safe
    {
      const prot = E.protectInfo(s).set; let edges = '';
      const cx = (i, sz) => { const a = Math.PI / 180 * (60 * i - 30); return [sz * Math.cos(a), sz * Math.sin(a)]; };
      for (const k of prot) {
        if (!known.has(k)) continue;
        const [q, r] = E.unkey(k), [x, y] = px(q, r);
        for (const [a, b] of E.neighbors(q, r)) {
          if (prot.has(E.key(a, b))) continue;
          const [nx, ny] = px(a, b), i = ((Math.round(Math.atan2(ny - y, nx - x) * 180 / Math.PI / 60) % 6) + 6) % 6;
          const [x1, y1] = cx(i, SIZE - 2.5), [x2, y2] = cx(i + 1, SIZE - 2.5);
          edges += `M${(x + x1).toFixed(1)} ${(y + y1).toFixed(1)}L${(x + x2).toFixed(1)} ${(y + y2).toFixed(1)}`;
        }
      }
      if (edges) tiles += `<path class="protline" d="${edges}"><title>Protected land: no ambushes, lairs kept thin</title></path>`;
    }
    // path preview
    if (sel && sel !== p.pos && known.has(sel)) {
      const path = E.path(s, p, sel);
      if (path) for (const k of path.steps) { const [a, b] = E.unkey(k); const [x, y] = px(a, b); marks += `<circle class="pathdot" cx="${x}" cy="${y}" r="4"/>`; }
    }
    if (sel) { const [a, b] = E.unkey(sel); const [x, y] = px(a, b); marks += `<polygon class="sel" transform="translate(${x},${y})" points="${corners(SIZE - 2)}"/>`; }
    // your helpers out gathering: a small figure on the hex they work
    if (!town) { const hc = {}; for (const x of p.hires || []) if (x.order && x.order.type === 'gather' && known.has(x.order.key)) { const [a, b] = E.unkey(x.order.key); const [hx, hy] = px(a, b); const n = hc[x.order.key] = (hc[x.order.key] || 0) + 1; marks += `<g class="helper" transform="translate(${(hx + SIZE * 0.5 - (n - 1) * 9).toFixed(1)},${(hy - SIZE * 0.45).toFixed(1)})"><circle r="6.5" fill="#fff" stroke="${p.color}" stroke-width="2"/><text y="3" text-anchor="middle" font-size="8.5" font-weight="800" fill="${p.color}">${esc(x.name[0])}</text><title>${esc(x.name)} works here for you</title></g>`; } }
    // player tokens
    const byTile = {};
    for (const id of s.order) { const o = s.players[id]; if (id === me || (!town && vis.has(o.pos))) (byTile[o.pos] = byTile[o.pos] || []).push(o); }
    for (const [k, list] of Object.entries(byTile)) {
      const [a, b] = E.unkey(k); const [x, y] = px(a, b);
      list.forEach((o, i) => {
        const ang = list.length > 1 ? (i / list.length) * Math.PI * 2 : 0, rr = list.length > 1 ? 11 : 0;
        const ox = x + Math.cos(ang) * rr, oy = y - 4 + Math.sin(ang) * rr;
        marks += `<g class="tok"><circle cx="${ox}" cy="${oy}" r="${o.id === me ? 10 : 8}" fill="${o.color}" stroke="${o.id === me ? '#fff' : '#000'}" stroke-width="${o.id === me ? 2.5 : 1}"><title>${esc(o.name)}</title></circle><text x="${ox}" y="${oy + 4}" text-anchor="middle">${esc(o.name[0].toUpperCase())}</text></g>`;
      });
    }
    // place names: on a row of hexes near the middle of the place, never touching the village
    // or any hex with something on it (places of interest, camps, piles, players)
    const rm = E.regionMap(s), byComp = {};
    for (const k of known) { const id = rm.comp[k]; if (id !== undefined) (byComp[id] = byComp[id] || []).push(k); }
    const busy = (k) => {
      if (k === '0,0') return true;
      const t = s.tiles[k]; if (!t) return false;
      // places of interest: ruins, lairs, caches and wrecks (gathering spots are fine to write over)
      if ((town ? (s.town.pois[k] || []) : E.foundPois(s, p, k)).some((i) => { const P0 = t.pois[i]; return P0 && C.POIS[P0.type].kind !== 'gather'; })) return true;
      if (t.piles.length) return true;
      const co = E.campOwner(s, k); if (co && (co.id === me || (!town && vis.has(k)))) return true;
      return !!byTile0[k];
    };
    const byTile0 = {}; for (const id of s.order) { const o = s.players[id]; if (id === me || (!town && vis.has(o.pos))) byTile0[o.pos] = 1; }
    let labels = '';
    const taken = new Set(); // hexes already under a name
    for (const [id, ks] of Object.entries(byComp).sort((a, b) => b[1].length - a[1].length)) { // big places choose first
      const name = E.placeName(s, rm, id, p, town); if (!name) continue;
      const spot = placeLabel(ks, id, rm.comp, name, busy, known, taken);
      if (!spot) continue; // the place is too small or too busy for its name: it shows on the hex card
      for (const k of spot.hexes) taken.add(k);
      const t = s.tiles[ks[0]], art = C.ART.terrain[t.t], base = winter && art.ice ? art.ice : art.fill;
      labels += `<text class="place" x="${spot.x.toFixed(1)}" y="${spot.y.toFixed(1)}" dominant-baseline="central"${spot.ang ? ` transform="rotate(${spot.ang} ${spot.x.toFixed(1)} ${spot.y.toFixed(1)})"` : ''} font-size="${spot.fs}" fill="${shade(base, 0.5)}" stroke="${shade(base, 1.12)}">${esc(name)}</text>`;
    }
    svg.innerHTML = SYMBOLS + `<g id="world">${tiles}${labels}${marks}</g>`;
    applyView();
  }

  function applyView() {
    const svg = document.getElementById('map'); if (!svg) return;
    const w = svg.clientWidth || 800, h = svg.clientHeight || 600;
    const vw = w / view.scale, vh = h / view.scale;
    svg.setAttribute('viewBox', `${view.cx - vw / 2} ${view.cy - vh / 2} ${vw} ${vh}`);
  }
  function centerOnMe() { const p = P(); if (!p) return; const [q, r] = E.unkey(p.pos); [view.cx, view.cy] = px(q, r); applyView(); }

  function bindMap() {
    const svg = document.getElementById('map');
    let down = null;
    const touches = new Map(); let pinch = null; // two fingers: pinch to zoom
    svg.addEventListener('pointerdown', (e) => {
      touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (touches.size === 2) { const [a, b] = [...touches.values()]; pinch = { d: Math.hypot(a.x - b.x, a.y - b.y) || 1, scale: view.scale }; down = null; return; }
      down = { x: e.clientX, y: e.clientY, cx: view.cx, cy: view.cy, moved: false }; svg.setPointerCapture(e.pointerId);
    });
    const lift = (e) => { touches.delete(e.pointerId); if (touches.size < 2) pinch = null; };
    svg.addEventListener('pointercancel', (e) => { lift(e); down = null; svg.classList.remove('drag'); });
    svg.addEventListener('pointermove', (e) => {
      if (touches.has(e.pointerId)) touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pinch && touches.size === 2) { const [a, b] = [...touches.values()]; view.scale = Math.max(0.35, Math.min(2.6, pinch.scale * Math.hypot(a.x - b.x, a.y - b.y) / pinch.d)); applyView(); return; }
      if (!down) return;
      const dx = e.clientX - down.x, dy = e.clientY - down.y;
      if (!down.moved && Math.hypot(dx, dy) < 5) return;
      down.moved = true; svg.classList.add('drag');
      view.cx = down.cx - dx / view.scale; view.cy = down.cy - dy / view.scale; applyView();
    });
    svg.addEventListener('pointerup', (e) => {
      const wasPinch = touches.size === 2 || pinch; lift(e);
      svg.classList.remove('drag');
      if (wasPinch) { down = null; return; }
      if (down && !down.moved) {
        const el = document.elementFromPoint(e.clientX, e.clientY);
        const g = el && el.closest('[data-k]');
        if (g) { sel = g.dataset.k === sel ? null : g.dataset.k; renderMap(); renderCard(); }
      }
      down = null;
    });
    svg.addEventListener('wheel', (e) => { e.preventDefault(); view.scale = Math.max(0.35, Math.min(2.6, view.scale * (e.deltaY < 0 ? 1.12 : 1 / 1.12))); applyView(); }, { passive: false });
    document.getElementById('zin').onclick = () => { view.scale = Math.min(2.6, view.scale * 1.25); applyView(); };
    document.getElementById('zout').onclick = () => { view.scale = Math.max(0.35, view.scale / 1.25); applyView(); };
    document.getElementById('zme').onclick = centerOnMe;
    new ResizeObserver(applyView).observe(svg);
  }

  // ---------- selected tile card ----------
  function renderCard() {
    const card = document.getElementById('card'); if (!card) return;
    const s = st(), p = P();
    if (!sel) { card.hidden = true; return; }
    card.hidden = false;
    const t = s.tiles[sel];
    if (!t || !E.knows(s, p, sel)) { card.innerHTML = `<b>Unexplored</b><p>Walk next to it to see what's there.</p><button class="small" data-close>Close</button>`; return; }
    const found = E.foundPois(s, p, sel);
    let travel = '';
    if (sel === p.pos) travel = '<p><b>You are here.</b> See the Location tab.</p>';
    else if (!isFinite(E.moveCost(s, p, sel))) travel = `<p>${C.TERRAIN[t.t].note || 'You cannot go there.'}</p>`;
    else {
      const path = E.path(s, p, sel);
      if (!path) travel = '<p>No known route. Explore toward it.</p>';
      else travel = `<p>${path.steps.length} step${path.steps.length > 1 ? 's' : ''}, ${path.cost} AP${path.cost > p.ap ? ' (you will stop partway)' : ''}. ${E.isProtected(s, sel) ? 'Protected: no ambushes.' : t.tier || E.seasonDef(s).beasts ? 'Ambushes possible.' : ''}</p>` + btn({ type: 'move', to: sel }, `Travel (${Math.min(path.cost, p.ap)} AP)`, { cls: 'primary', dis: p.ap < E.moveCost(s, p, path.steps[0]) });
    }
    let place = '';
    if (t.t !== 'village' && !t.outpost) {
      const rm = E.regionMap(s), id = rm.comp[sel], b = E.placeRecord(s, rm, id), nm = E.placeName(s, rm, id, p, mapMode === 'town');
      const size = (rm.list[id] || []).filter((k) => E.knows(s, p, k)).length, kind = C.TERRAIN[t.t].name.toLowerCase();
      const form = (lbl) => `<div class="placeform"><input id="pname" maxlength="24" placeholder="Name this ${kind}" value="${nm && b.r.by === me ? esc(nm) : ''}"><button class="small" id="pnamebtn" data-k="${sel}">${lbl}</button></div>`;
      if (nm) place = `<p class="placeline"><b>${esc(nm)}</b> · ${kind}, ${size} known hex${size > 1 ? 'es' : ''}${b.r.by !== me && s.players[b.r.by] ? ` · named by <b style="color:${s.players[b.r.by].color}">${esc(s.players[b.r.by].name)}</b>` : ''}${b.r.by === me && !E.placePublic(s, rm, id) ? ' · <span class="mute">only you see this name until it is on the town map</span>' : ''}</p>` + (b.r.by === me ? form('Rename') : '');
      else if (!b && mapMode !== 'town') place = `<p class="placeline mute">Unnamed ${kind}, ${size} known hex${size > 1 ? 'es' : ''}. Be the first to name it.</p>` + form('Name it');
      else if (b) place = `<p class="placeline mute">Someone has named this ${kind}, but it is not on the town map yet.</p>`;
    }
    let outpostBlk = '';
    if (t.outpost) {
      const nm = E.outpostName(s), by = s.outpostNamed && s.players[s.outpostNamed.by];
      const canName = s.town.known[sel] && s.town.by[sel] === me;
      const form = `<div class="placeform"><input id="oname" maxlength="24" placeholder="Name this outpost" value="${s.outpostNamed && s.outpostNamed.by === me ? esc(nm) : ''}"><button class="small" id="onamebtn" data-k="${sel}">${s.outpostNamed ? 'Rename' : 'Name it'}</button></div>`;
      outpostBlk = `<p class="placeline"><b>${esc(nm)}</b> · trading outpost${by ? ` · named by <b style="color:${by.color}">${esc(by.name)}</b>` : ''}</p>` + (canName ? form : !s.town.known[sel] ? '<p class="placeline mute">Share it on the town map to name it.</p>' : s.outpostNamed ? '' : '<p class="placeline mute">Only whoever first shared this on the town map can name it.</p>');
    }
    card.innerHTML = `<b>${C.TERRAIN[t.t].name}</b> <span class="tag">${C.TIER_NAMES[t.tier]}</span> <span class="tag">${sel}</span>${!s.town.known[sel] ? ' <span class="tag">not on town map</span>' : ''}
      ${outpostBlk}
      ${place}
      ${(() => { const co = E.campOwner(s, sel); return co && (co.id === me || visibleTo(s, p).has(sel)) ? `<p><b style="color:${co.color}">${co.id === me ? 'Your camp' : esc(co.name) + "'s camp"}</b></p>` : ''; })()}
      ${protCardHtml(s, p, sel, t)}
      <p>${found.length ? 'Known here: ' + found.map((i) => esc(E.poiName(t.pois[i]))).join(', ') : (t.t === 'lake' ? (E.seasonDef(s).cold ? 'Frozen lake. Walk across while winter lasts.' : 'Open water. It freezes in winter.') : t.t === 'sea' ? 'Open sea.' : 'Nothing found here yet.')}</p>
      ${mapMode === 'town' && s.town.by[sel] && s.players[s.town.by[sel]] ? `<p>Charted by <b style="color:${s.players[s.town.by[sel]].color}">${esc(s.players[s.town.by[sel]].name)}</b></p>` : ''}
      ${travel} ${p.known[sel] && (!s.town.known[sel] || (p.secret || {})[sel] || (p.found[sel] || []).some((i) => !(s.town.pois[sel] || []).includes(i))) ? btn({ type: 'toggleSecret', key: sel }, (p.secret || {})[sel] ? 'Allow sharing' : 'Keep secret', { title: 'Secret hexes are never added to the town map' }) : ''} <button class="small" data-close>Close</button>`;
  }

  // ---------- tabs ----------
  const TABS = [['here', 'Location'], ['village', 'Village'], ['char', 'Character'], ['chat', 'Chat'], ['log', 'Log']];
  const MNAV_ICONS = {
    map: '<path d="M3 6l6-2 6 2 6-2v14l-6 2-6-2-6 2z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/><path d="M9 4v14M15 6v14" stroke="currentColor" stroke-width="1.6"/>',
    here: '<path d="M12 21s-7-6.2-7-11.5A7 7 0 0 1 19 9.5C19 14.8 12 21 12 21z" fill="none" stroke="currentColor" stroke-width="1.8"/><circle cx="12" cy="9.5" r="2.5" fill="currentColor"/>',
    village: '<path d="M3 11l9-7 9 7" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/><path d="M5 10v10h14V10" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M10 20v-6h4v6" fill="none" stroke="currentColor" stroke-width="1.6"/>',
    char: '<circle cx="12" cy="8" r="4" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M4 21c1.5-4.5 4.5-6.5 8-6.5s6.5 2 8 6.5" fill="none" stroke="currentColor" stroke-width="1.8"/>',
    chat: '<path d="M4 5h16v11H9l-5 4z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/><path d="M8 9h8M8 12h5" stroke="currentColor" stroke-width="1.6"/>',
    log: '<path d="M6 3h9l4 4v14H6z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/><path d="M9 11h7M9 15h7M9 7h4" stroke="currentColor" stroke-width="1.6"/>'
  };
  function renderTabs() {
    const unread = chatUnread();
    document.getElementById('tabs').innerHTML = TABS.map(([id, n]) => `<button data-tab="${id}" class="${tab === id ? 'on' : ''}">${n}${id === 'chat' && unread ? ` <i class="tbadge">${unread}</i>` : ''}</button>`).join('');
    const app = document.querySelector('.app'); if (app) { app.classList.toggle('mv-map', mview === 'map'); app.classList.toggle('mv-panel', mview !== 'map'); }
    const nav = document.getElementById('mnav'); if (!nav) return;
    const p = P(), inc = p ? (st().trades || []).filter((t) => t.to === me).length : 0;
    nav.innerHTML = [['map', 'Map'], ...TABS].map(([id, n]) => { const on = id === 'map' ? mview === 'map' : mview !== 'map' && tab === id; return `<button data-mnav="${id}" class="${on ? 'on' : ''}"${on ? ' aria-current="page"' : ''}><svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">${MNAV_ICONS[id]}</svg><span>${n}</span>${id === 'here' && inc ? `<i class="mbadge">${inc}</i>` : id === 'chat' && unread ? `<i class="mbadge">${unread}</i>` : ''}</button>`; }).join('');
  }
  function renderPane() {
    const pane = document.getElementById('pane');
    const top = pane.scrollTop;
    pane.innerHTML = tab === 'here' ? hereHtml() : tab === 'village' ? villageHtml() : tab === 'char' ? charHtml() : tab === 'chat' ? chatHtml() : logHtml();
    pane.scrollTop = top;
    if (tab === 'chat' && (mview !== 'map' || window.innerWidth > 760)) chatOpened(pane);
  }

  // ----- collapsible sections (used sparingly inside sub-tabs) -----
  let openSecs;
  try { openSecs = new Set(JSON.parse(ls.get('hexhaven.open2') || 'null') || []); } catch (e) { openSecs = new Set(); }
  // UI rule: show the key fact first; anything longer than a line or two goes behind a tap. A fold is a
  // small expanding row (icon, title, a short hint on the right); it remembers whether it was left open.
  const fold = (id, icon, title, hint, body) => `<details class="fold" data-sec="f-${id}"${openSecs.has('f-' + id) ? ' open' : ''}><summary>${icon ? `<span class="fi" aria-hidden="true">${icon}</span>` : ''}<span class="ft">${title}</span>${hint ? `<span class="fh">${hint}</span>` : ''}</summary><div class="fb">${body}</div></details>`;
  const sec = (id, title, hint, body, hot) => `<details class="sec" data-sec="${id}"${openSecs.has(id) ? ' open' : ''}><summary><span>${title}</span>${hint ? `<span class="hint${hot ? ' hot' : ''}">${hint}</span>` : ''}</summary><div class="secb">${body}</div></details>`;

  // ----- help popups: long explanations live here, not on screen -----
  const HELP = {
    season: `<p>Every player gets ${C.AP_PER_SEASON} action points (AP) each season and spends them whenever they like. The season ends when everyone has pressed Done, or after ${C.SEASON_HOURS} hours. Then the village eats, harvests, may be raided, and everyone's AP refills.</p><p>Spring: herbs +1, fields open. Summer: fish +1. Autumn: game +1, harvest at season end. Winter: travel +1 AP, lakes and rivers freeze, hungry beasts roam (game +1, more attacks), the village eats 50% more, and sleeping out without a camp hurts.</p><p>Each wild plant can only be picked in two seasons; out of season its patch is bare and the market charges more for it. See the calendar under Village › Overview › Season.</p>`,
    soldiering: `<p><b>Raids</b> grow with the village: raiders bring a share of its ordinary strength (its people and everyone's plain fighting) on top of the threat that builds each season. Walls, the watchtower, the garrison, the watch and soldiers are what tip the scale. Soldiers count double.</p><p><b>Watch duty</b> (${C.WATCH.ap} AP, up to ${C.WATCH.maxShifts} a season, can be a routine): +${C.WATCH.def} defence a shift (+${C.WATCH.soldierDef} for soldiers) if raiders strike this season, and the village pays ${C.WATCH.pay} bread a shift (${C.WATCH.soldierPay} for soldiers) while it has food to spare.</p><p><b>Spoils:</b> beaten raiders leave leather, copper, pelts and later scrap iron, shared by how much each defender held the line.</p><p><b>Bounties:</b> clearing a lair within ${C.BOUNTY_RANGE} hexes of the village earns bread from the Elder: ${C.BOUNTY.join(', ')} by danger ring.</p><p><b>Monster parts</b> feed other trades: wolf pelts (leather, fur cloaks), spider silk (fine rods, hunting bows), orc scrap iron (iron bars), troll fat (salves, balms), dire bear pelts (fur cloaks).</p>`,
    chat: `<p>Town chat is shared by everyone in Hexhaven, wherever they are. AI villagers read it too: if they are on your hex (or you are both in the village) they answer trade talk with a real trade offer.</p><ul><li><b>You have something:</b> “anyone need wood?”, “selling 10 fish”. AI villagers who want it offer you their spare goods.</li><li><b>You want something:</b> “looking for bread”, “anyone have planks?”, “need 5 stone”. AI villagers with spare offer it for something you hold.</li></ul><p>Offers land under Location › Trade offers. Name a number to ask for an amount.</p>`,
    ailments: `<p><b>Winter chill.</b> At the end of every winter season you may catch a chill: 10% in your own house, 25% elsewhere in the village, 30% at a camp, 40% out in the open. A chill costs ${C.CHILL_AP} AP at the start of each of the next ${C.CHILL_SEASONS} seasons. A healer's fever draught cures it at once and gives back this season's AP. A warming balm, used during a winter season, keeps the chill off and lets you sleep outside without a camp.</p><p><b>Wounds.</b> A fight that leaves you at half health or less wounds you. While wounded, resting and the season's healing work at half strength. It clears when you are back to full health, or straight away when you use a healer's remedy: a poultice, salve, tincture, syrup or fever draught.</p>`,
    rations: `<p>Everyone eats once at the end of every season.</p><p><b>In the village</b> you eat one item of food from your bag or storage: bread, cooked meat, berries, stew and so on. When you press Done you pick which; if you don't, the cheapest is eaten. A cook's dish (minced meat pie +5, fish pie, honey cake and stew +3, fried fish +2) leaves you <b>well fed</b>: that much extra AP next season.</p><p><b>Out in the wilds</b> you eat one travel ration from your bag. Only cooks make them; the market sells them at a higher price.</p><p>With nothing to eat you go hungry, and it stacks: each season in a row costs ${Math.round(C.HUNGER_HP_PENALTY * 100)}% more health and ${C.HUNGER_AP_PENALTY} more AP next season, until you eat again.</p>`,
    gather: `<p>Wood needs an axe, ore and stone a pickaxe, fish a rod, game a bow and arrows. Herbs, berries and wheat need no tool.</p><p>Anyone can make crude tools, but they only work half the time. Better tools come from the trade that makes them (smiths, hunters, fishermen), or from the market and other players.</p><p>Gathering spots never run out. A camp on the hex gives its owner +1 per gather.</p>`,
    search: `<p>Some places in a hex are hidden. Searching (3 AP) can reveal them; better Scouting finds more often.</p>`,
    camp: `<p>A tent (made by hunters) lets you pitch camp on a hex. That claims it: you gather +1 there with +10% XP, can cook, rest better, keep a stash, and sleep safely in winter. Others can still gather there. Only one camp per hex.</p>`,
    routine: `<p>A routine keeps doing one thing with any AP you leave unspent when each season ends: gathering, field work, building, crafting or garrison training. While it runs you count as ready, so the season does not wait for you. Stay where you set it up. Fighting is never a routine.</p>`,
    quests: `<p>Elder Maren gives every newcomer a short chain of tasks. The quest board refreshes each season. You can carry ${C.MAX_ACTIVE_QUESTS} quests at once. Delivered goods go to the village.</p>`,
    build: `<p>Anyone can start a village building. Everyone can give materials (from their bag, their storage, or the shared stockpile for village buildings) and put in work shifts. Crafted goods (planks, nails, bars, linen, leather and so on) given to a village building are paid for: the village gives ${Math.round(C.COMMISSION * 100)}% of their worth in bread from its stores. Work can only keep pace with the materials: with 40% of the materials in, a building takes at most 40% of its work. When both are done, it is finished. Buildings need free plots, and the village gets more as it grows.</p>`,
    fields: `<p>Work done in the fields during spring to autumn becomes food at the autumn harvest. Each fields level can use ${E.fieldsCap({ village: { buildings: { fields: 1 } } })} work a year.</p><p>Everyone who works the fields earns a share of the harvest. Before autumn ends, pick what happens to your share: give it to the village (it feeds people so the village can grow, and earns renown), or keep it as wheat in your storage to bake, trade or sell to a cook.</p><p>In winter the village also burns firewood from its stockpile, 1 for every ${C.WINTER_FIREWOOD_PER} people. If it runs short, people eat more to keep warm.</p>`,
    market: `<p><b>Until the town builds its bank, there are no coins.</b> The market barters: pick a good from your bag to pay with, and it tells you how many it wants. It values your goods at a fair rate, but charges a markup on what it sells. After the bank opens, it also buys and sells for coins.</p><p>The market It keeps a shared stock: when players buy, stock falls and prices rise; when they sell, stock grows and prices fall. Stock drifts back toward normal every season.</p><p>Each player can buy at most ${C.MARKET.buyCap} and sell at most ${C.MARKET.sellCap} of any item per season, so nobody can corner it. Buying from other players is usually cheaper.</p>`,
    council: `<p>Once Hexhaven is a ${C.ERAS[C.COUNCIL_ERA].name}, the council meets. Anyone with ${C.RENOWN.proposeMin}+ renown can propose a law, a repeal, removing the Mayor, or pardoning a banished player. A proposal passes when more than half of all votes say yes. Votes are weighted by renown: 1, +1 per ${C.RENOWN.voteStep} renown, at most ${C.RENOWN.voteMax}; the Mayor gets +1. A tied trial goes the way of the far better-known side. Laws stay until a majority repeals them. Proposals with no majority expire after ${C.PROPOSAL_SEASONS} seasons.</p><p>Everyone picks a Mayor; votes are counted at the end of every winter. Only people with ${C.RENOWN.mayorMin}+ renown can be elected. The Mayor chooses which hexes the village protects and calls the harvest feast.</p>`,
    trials: `<p>Anyone can accuse another player and ask for a punishment: a fine paid to them, the stocks (−20 AP next season), or banishment. The accused can write a defence. Everyone else votes guilty or not guilty until the season ends; the Mayor's vote counts 2, and a tie means not guilty. A guilty thief also returns the stolen item if they still have it.</p>`,
    licences: `<p>Licences are sold for coins, so they arrive with the bank in the Town era. A licence lets you make another profession's goods and teaches its basic recipes. There is no limit, but each one costs ${C.LICENCE_MULT}× the last, starting at ${C.LICENCE_BASE} coins.</p>`,
    theft: `<p>Rogues can steal one item at a time (${C.THEFT_AP} AP) from another player's village storage, or from their camp stash while standing at it. Success chance grows with Scouting. Thefts leave a clue that points to the thief, except that a master thief (Scouting ${C.MASTER_THIEF_SCOUTING}+) sometimes leaves none. A failed attempt can get you seen, and anyone standing nearby is a witness.</p>`,
    auction: `<p>Players sell goods from their <b>village storage</b>. Payment comes from the buyer's storage and goes into the seller's, and bought goods land in the buyer's storage. Nothing moves from far away. ${Math.round(C.AUCTION_TAX * 100)}% of each sale goes to the village as tax; merchants pay half.</p>`,
    stations: `<p>Workstations are add-ons for your own house that make you better at your trade: more yield, bonus items, more XP. Only your class (or someone with that trade\'s licence) can build and use them. They take no village plot. Build them like a house: bring the materials, then put in work shifts. </p><p>Every station runs on firewood. Crafting stations and the training dummy burn 1 per use (bag first, then home storage); without it you get no bonus. Always-on stations (extra yield, carry, fields and so on) each burn 1 from your home storage at the end of every season, or go cold for the next one. Woodsmen split firewood, 4 from 1 wood, and the market sells it too.</p>`,
    storage: `<p>Your lean-to (or house, once built) in the village holds things you are not carrying. Trades at the auction house only use this storage.</p>`,
    give: `<p>Food you give goes to the village food stores. Everything else goes to the stockpile, which anyone can put into village buildings.</p>`,
    townmap: `<p>The town map shows what players have shared. Sharing new hexes and places earns Scouting XP and renown. To keep a hex secret, click it on your map and choose <b>Keep secret</b>.</p>`,
    board: `<p>The trade board is where everyone in the village puts goods up for trade, and asks for what they need.</p><p><b>Offers</b> sell straight from the seller's village storage, so they keep selling while the seller is out. Put one up from Storage with the Offer button: you choose how many go in one trade, what you want for them, and how many times it can be taken.</p><p><b>Requests</b> ask for goods at a price you set. The payment is set aside when you post, and handed over as people fill it. Take a post down any time.</p><p>AI villagers put their spare goods up every season, and take people's posts when the deal is fair to them.</p>`,
    hire: `<p>Helpers are villagers who work for you for good. Each season they spend ${C.HIRE.work} work points on the order you gave them (a player has ${C.AP_PER_SEASON} AP): gather at a spot you have found in the safe lands or on protected land, make a recipe you know from materials in your storage, work on a building, or work the fields (their harvest share is yours). They keep their order until you change it.</p><p>Give them a tool if the work needs one; it wears out like yours. They get better only at what you make them do, up to level ${C.HIRE.cap}.</p><p>Pay: ${C.HIRE.wage} food worth of real meals a season (bread, cooked meat or fish, rations or a cook's dish, counted by food value; raw food does not count), plus 1 for every 10 levels of their best skill. Set pay lets you name one meal and an amount${''}, or coins once the bank opens. Crafting costs them more for bigger items, as it does you. It comes out of your storage at the end of each season, or your bag if you are in the village. Miss a season and they work slower and want both seasons next time; miss again and they quit, leaving your tool in your storage.</p><p>You can keep ${C.HIRE.limitNoHouse} helper, or ${C.HIRE.limitHouse} once you have a house. Helpers come from the village, so the village gathers a little less food.</p>`,
    boxes: `<p>Locked boxes come from ruins. Only a rogue can open one. Leave yours here with a fee from your storage; any openly known rogue can open it, the contents go to you and the fee to them.</p>`,
    crafting: `<p>Each craft costs 1 to 3 AP: quick things 1, solid gear 2, the big pieces (armour, iron tools, repair kits) 3. "Fire" means the village hearth or your camp. Some recipes need a building (forge, workshop) or a tool in your bag (cooking kit). You only see recipes you know: others come with skill levels, scrolls from the market or ruins, or belong to another profession.</p>`,
    skills: `<p>Skills level up as you use them, up to ${C.SKILL_CAP}. Your class skills (★) earn 25% more XP. Tap a skill to see exactly what it gives you.</p>`,
    class: '',
    repairs: `<p>Tools wear out with every use, weapons with every fight, armour with every fight where you get hit. Worn-out gear breaks. You can top up worn gear or fix broken gear:</p><ul><li><b>A smith</b> uses a grinding stone (made from 3 stone) and ${C.SMITH_REPAIR_AP} AP. Post your item here with a fee (paid from your storage) and any smith can do it; it comes back to your storage.</li><li><b>A repair kit</b>, made by smiths, fixes one item anywhere for 2 AP. Pricey, but it saves a trip home.</li><li><b>The market</b> fixes it from your bag for food plus ${C.MARKET_REPAIR_AP} AP. Costs more the more worn it is.</li></ul>`,
    map: `<p>Click a hex to see it and plan a trip. Coloured dots are places: red = monster lair, purple = ruins, gold = cache or shipwreck, light = resource. A hollow ring means the hex is not on the town map yet; a filled dot means you keep it secret. The triangle is a camp.</p>`
  };
  const help = (k) => `<button class="help" data-help="${k}" aria-label="Explain">?</button>`;
  let vtab = ls.get('hexhaven.vtab') || 'overview', ctab = ls.get('hexhaven.ctab') || 'bag', craftReadyOnly = false;
  const chips = (group, items, cur, cls = '') => `<div class="chips ${cls}" role="tablist">${items.map(([id, label, badge]) => `<button class="chipbtn${cur === id ? ' on' : ''}" data-sub="${group}:${id}" role="tab" aria-selected="${cur === id}">${label}${badge ? `<span class="badge">${badge}</span>` : ''}</button>`).join('')}</div>`;
  const card = (title, sub, actions, cls = '', icon) => `<div class="act ${cls}${icon ? ' hasico' : ''}">${icon ? `<span class="aico" aria-hidden="true">${icon}</span>` : ''}<div class="grow"><b>${title}</b>${sub ? `<small>${sub}</small>` : ''}</div><div class="btns">${actions || ''}</div></div>`;

  // ----- the "what should I do now" card -----
  function goalHtml(s, p) {
    const q = p.starter_q;
    const ready = [...(q ? [q] : []), ...p.quests].filter((x) => E.questProgress(s, p, x) >= x.n);
    const errand = errandHtml(s, p); // shown alongside everything else: it should not wait behind starter quests
    if (!ready.length && !q) return errand + guideHtml(s, p);
    if (ready.length) return errand + `<div class="goal ready"><small>Ready</small><b>${esc(E.questText(ready[0]))}</b><span>Hand it in on the Village tab, under Quests.${E.inVillage(p) ? '' : ' Travel back to the village first.'}</span></div>`;
    if (!q) return errand;
    let hint = '';
    if (q.type === 'deliver' && q.item === 'wood' && !E.hasTool(p, 'woodcutting')) hint = 'You need an axe. Buy one at the market (Village › Trade), or craft a crude one (Character › Crafting) from 1 wood and 2 stone.';
    else if (q.type === 'deliver' && q.item === 'wood') hint = 'Forest hexes have groves. Walk to one and press Gather.';
    else if (q.type === 'explore') hint = 'Walk to hexes you have not seen. Click a hex on the map, then Travel.';
    else if (q.type === 'deliver' && q.item === '@food') hint = 'Bread counts. You can also cook meat or fish if you know how.';
    else if (q.type === 'work') hint = 'Start or join a project on the Village tab, under Build.';
    return errand + `<div class="goal"><small>Your task · ${E.questProgress(s, p, q)}/${q.n}</small><b>${esc(E.questText(q))}</b>${hint ? `<span>${hint}</span>` : ''}</div>`;
  }

  // ----- Location -----
  function hereHtml() {
    const s = st(), p = P(), t = s.tiles[p.pos], S = E.seasonDef(s);
    let h = `<div class="head"><span class="hico" aria-hidden="true">${TEMO[t.t] || '⬡'}</span><h2>${C.TERRAIN[t.t].name}</h2><span class="tag">${C.TIER_NAMES[t.tier]}</span>${p.pos !== '0,0' && E.isProtected(s, p.pos) ? '<span class="tag good" title="The village keeps this hex safe: no ambushes">🛡️ protected</span>' : ''}${t.road ? `<span class="tag">🛤️ ${C.ROADS[t.road].name.toLowerCase()}</span>` : ''}${t.outpost ? `<span class="tag good">🏪 ${esc(E.outpostName(s))}</span>` : ''}<span class="tag">${p.pos}</span>${!E.inVillage(p) && !s.town.known[p.pos] ? '<span class="tag">not on town map</span>' : ''}${(p.secret || {})[p.pos] ? '<span class="tag">secret</span>' : ''}</div>`;
    h += goalHtml(s, p);
    {
      const max = E.maxHp(p), w = E.weight(p.inv), cap = E.carryCap(p), home = E.inVillage(p), rations = p.inv.travel_ration || 0, meals = E.mealOptions(p).length;
      h += tileRow([
        { icon: t.tier ? '⚠️' : '🕊️', label: 'Danger', value: t.tier ? C.TIER_NAMES[t.tier].replace(' lands', '') : 'Safe', sub: `move ${E.moveCost(s, p, p.pos) === Infinity ? '—' : C.TERRAIN[t.t].move + (E.seasonDef(s).moveExtra || 0)} AP here`, tone: t.tier >= 2 ? 'bad' : t.tier ? 'warn' : 'good', attr: 'data-hpop="lpop:land"' },
        { icon: '❤️', label: 'Health', value: `${p.hp}<small>/${max}</small>`, pct: p.hp / max * 100, tone: p.hp < max * 0.35 ? 'bad' : p.hp < max * 0.7 ? 'warn' : 'good', attr: 'data-hpop="top:hp"' },
        { icon: '🎒', label: 'Bag', value: `${Math.round(w)}<small>/${cap}</small>`, pct: w / cap * 100, tone: w > cap ? 'bad' : w > cap * 0.85 ? 'warn' : '', attr: 'data-hpop="top:bag"' },
        home ? { icon: '🍽️', label: 'Supper', value: meals ? esc(C.ITEMS[E.mealOptions(p).includes(p.meal) ? p.meal : E.mealOptions(p)[0]].name) : 'Nothing', sub: meals ? meals + ' kind' + (meals > 1 ? 's' : '') + ' to choose from' : 'buy or make food', tone: meals ? '' : 'bad', attr: 'data-hpop="top:ap"' }
             : { icon: '🥪', label: 'Rations', value: rations, sub: rations ? 'one is eaten at season end' : 'none: you will go hungry', tone: rations ? '' : 'bad', attr: 'data-help="rations"' }
      ], 'compact four');
    }
    if (p.banished) h += `<div class="alert">You are banished from Hexhaven. The council can pardon you.</div>`;
    if (E.inVillage(p)) {
      h += `<p class="lead">You are in the village. Everything here is on the <b>Village</b> tab. To trade with someone, find them under <b>Others here</b> below.</p><p class="note">To explore, ${isPhone() ? 'open the Map, tap a hex' : 'click a hex on the map'} and press Travel. ${help('map')}</p>`;
    } else {
      const rations = p.inv.travel_ration || 0;
      if (!rations) { const nh = Math.min(C.HUNGER_MAX_STACK, (p.hunger || 0) + 1); h += `<div class="alert">No travel ration. If the season ends out here: −${Math.round(C.HUNGER_HP_PENALTY * nh * 100)}% health, −${C.HUNGER_AP_PENALTY * nh} AP next season. ${help('rations')}</div>`; }
      const co = E.campOwner(s, p.pos);
      if (co && co.id !== me) {
        h += `<p class="note"><b style="color:${co.color}">${esc(co.name)}'s camp</b> is on this hex. You can still gather.</p>`;
        if (p.cls === 'rogue') { const ks = Object.keys(co.campStash).filter((k) => co.campStash[k] > 0); if (ks.length) h += `<div class="form" style="grid-template-columns:1fr auto"><select id="stealpick">${ks.map((k) => `<option value="${co.id}|camp|${k}">${esc(C.ITEMS[k].name)} (${co.campStash[k]})</option>`).join('')}</select><button class="small" id="stealbtn"${p.ap >= C.THEFT_AP ? '' : ' disabled'}>Steal from stash · ${C.THEFT_AP}</button></div>`; }
      }
      const found = E.foundPois(s, p, p.pos);
      h += shead('🧺', 'Things to do', ' ' + help('gather'));
      for (const i of found) {
        const po = t.pois[i], D = C.POIS[po.type];
        if (D.kind === 'gather') {
          const lv = E.lvl(p, D.skill), hasTool = E.hasTool(p, D.skill), lvOk = lv >= D.lvl, dormant = !E.growsNow(s, po), plant = po.type === 'herbs' ? po.herb : D.item;
          const arrows = D.skill === 'hunting' ? Object.keys(p.inv).filter((it) => C.ITEMS[it].arrow).reduce((n, it) => n + p.inv[it], 0) : null;
          const y = E.gatherYield(s, p, po.type, p.pos, po), ch = E.gatherChance(p, D.skill);
          let sub, why = '';
          if (!hasTool) why = 'Needs ' + E.TOOL_SKILLS[D.skill];
          else if (!lvOk) why = 'Needs ' + C.SKILLS[D.skill].name + ' ' + D.lvl + ' (you have ' + lv + ')';
          else if (dormant) why = 'Out of season: grows in ' + E.growSeasonsText(plant);
          else if (arrows === 0) why = 'No arrows';
          const tl = E.bestTool(p, D.skill), tleft = tl ? E.toolLeft(p, tl) : null;
          sub = why ? `<span class="bad">${why}</span>${p.inv[Object.keys(C.ITEMS).find((x) => C.ITEMS[x].broken && C.ITEMS[C.ITEMS[x].broken].tool === D.skill && p.inv[x]) || '_'] ? ' · yours is broken' : ''}` : `${tl && tleft !== null ? `<span class="${tleft <= 5 ? 'warn' : 'mute'}">${itemName(tl).toLowerCase()} ${tleft}/${C.ITEMS[tl].dur}</span> · ` : ''}${ilink(E.poiItem(po))} ${y.base}–${y.base + 1}${ch < 1 ? ` · <span class="warn">${Math.round(ch * 100)}% chance (crude tool)</span>` : ''}${y.camp ? ' · camp +1' : ''}${arrows !== null ? ' · ' + arrows + ' arrows' : ''}`;
          h += card(esc(po.herb ? C.ITEMS[po.herb].name + ' patch' : E.poiName(po)), sub, btn({ type: 'gather', poi: i }, 'Gather · ' + E.gatherAp(p, D.skill), { cls: 'small primary', dis: !!why || p.ap < E.gatherAp(p, D.skill) }) + (why ? '' : rep({ type: 'gather', poi: i })), why ? 'faded' : '', po.herb ? iemo(po.herb) : PEMO[po.type] || '🧺');
        } else if (po.type === 'lair') {
          const M = C.MONSTERS[po.monster];
          h += `<div class="act lair hasico"><span class="aico" aria-hidden="true">${MEMO[po.monster] || '⚔️'}</span><div class="grow"><b>${M.name} lair</b><small>${po.count} left this season</small>${fightPreview(p, po.monster)}</div><div class="btns">${btn({ type: 'fight', poi: i }, 'Fight · 4', { cls: 'small primary', dis: !po.count || p.ap < 4 || p.hp <= E.maxHp(p) * 0.25, title: p.hp <= E.maxHp(p) * 0.25 ? 'Too hurt to fight' : '' })}</div></div>`;
        } else if (D.kind === 'cache') {
          h += card(esc(D.name), po.looted ? 'Already emptied' + (po.by === me ? ' by you' : '') : 'Nobody has opened it yet. Coins, and maybe a locked box.', btn({ type: 'cache', poi: i }, 'Open · 3', { cls: 'small primary', dis: po.looted || p.ap < 3 }), po.looted ? 'faded' : '', PEMO[po.type] || '📦');
        } else if (po.type === 'ruins') {
          h += card('Ruins', po.looted ? 'Already searched' + (po.by === me ? ' by you' : '') : 'Untouched. The first to search takes what is inside.', btn({ type: 'ruins', poi: i }, 'Search · 3', { cls: 'small primary', dis: po.looted || p.ap < 3 }), po.looted ? 'faded' : '', '🏚️');
        }
      }
      if (t.outpost) h += outpostHtml(s, p);
      { const nx = E.roadNext(s, t), R = nx && C.ROADS[nx], prob = E.roadProblem(s, p.pos, R && R.mat ? p.inv[R.mat] || 0 : undefined);
        if (R && !(prob && /between places|cannot build/.test(prob))) h += card(t.road ? 'Upgrade to ' + R.name.toLowerCase() : 'Build a ' + R.name.toLowerCase(), `${t.road ? C.ROADS[t.road].name + ' now · ' : ''}${t.roadWork ? 'work ' + t.roadWork + '/' + R.work + ' · ' : 'needs ' + R.work + ' work · '}${R.mat ? '1 ' + ilink(R.mat) + ' a shift (you have ' + (p.inv[R.mat] || 0) + ') · ' : 'just work · '}${R.cut >= 9 ? 'moving here will cost 1 AP' : 'moving here will cost ' + R.cut + ' AP less'}${R.ambush !== undefined ? ', ' + (R.ambush ? 'half the ambushes' : 'no ambushes') : ''}${prob ? ` · <span class="bad">${esc(prob)}</span>` : ''}`, btn({ type: 'road' }, 'Work · ' + R.ap, { cls: 'small primary', dis: !!prob || p.ap < R.ap }) + rep({ type: 'road' }, !!prob), 'quiet', '🛤️'); }
      h += card('Search the hex', found.length < t.pois.length ? 'There may be more hidden here.' : found.length ? 'You may have found everything here.' : 'Nothing found yet.', btn({ type: 'search' }, 'Search · 3', { dis: p.ap < 3 }) + help('search'), 'quiet', '🔍');
      for (const pl of t.piles) {
        const own = pl.owner === me, ownerName = s.players[pl.owner] ? s.players[pl.owner].name : 'someone';
        h += card(own ? 'Your dropped pack' : esc(ownerName) + "'s pack", esc(E.fmtItems(pl.items)), btn({ type: 'pickup', pile: pl.id }, own ? 'Pick up · 1' : 'Take · 1', { dis: p.ap < 1 }), 'pile', '🎒');
      }
      // camp
      let campBody;
      if (p.camp === p.pos) campBody = card('Your camp', `Stash ${E.weight(p.campStash)}/${C.CAMP_STORAGE}`, btn({ type: 'packup' }, 'Pack up · 1', { dis: p.ap < 1 })) + sec('h-stash', 'Camp stash', Object.keys(p.campStash).length + ' kinds of item', stashRows(p.campStash, p.inv));
      else if (p.inv.tent) campBody = card('Pitch camp here', p.camp ? 'Your camp is at ' + p.camp + '. Pack it up first.' : co ? 'Someone already camps here.' : 'Claims this hex for you.', btn({ type: 'pitch' }, 'Pitch · 1', { dis: p.ap < 1 || !!p.camp || !!co }));
      else campBody = `<p class="note">${p.camp ? 'Your camp is at ' + p.camp + '.' : 'No tent. Hunters make them.'}</p>`;
      h += shead('⛺', 'Camp', ' ' + help('camp')) + campBody;
    }
    // rest
    const max = E.maxHp(p), foods = Object.keys(p.inv).filter((k) => (C.ITEMS[k].food || C.ITEMS[k].heal) && !C.ITEMS[k].effect && !C.ITEMS[k].wellFed && k !== 'travel_ration'); // a cook's dish is kept for supper
    h += shead('❤️', `Health ${p.hp}/${max}`);
    h += card('Rest', E.inVillage(p) ? (p.house ? 'Your house heals best.' : 'The village heals well.') : p.camp === p.pos ? 'Camp heals better than open ground.' : 'Resting out here heals little.', btn({ type: 'rest' }, 'Rest · 2', { dis: p.hp >= max || p.ap < 2 }), 'quiet', '🛌');
    if (foods.length && p.hp < max) h += `<div class="pills">${foods.map((k) => btn({ type: 'eat', item: k }, `${C.ITEMS[k].heal ? 'Use' : 'Eat'} ${itemName(k)} +${C.ITEMS[k].food || C.ITEMS[k].heal} (${p.inv[k]})`)).join('')}</div>`;
    // ailments: a chill, a wound, winter cold
    const chilled = p.chill > 0 || p.chillSeason === s.season, winter = E.seasonDef(s).cold;
    if (chilled || p.wounded || winter) {
      const cure = [];
      if (chilled && p.inv.fever_draught) cure.push(btn({ type: 'eat', item: 'fever_draught' }, `Drink fever draught (${p.inv.fever_draught})`));
      if (winter && p.inv.warming_balm && p.warmSeason !== s.season) cure.push(btn({ type: 'eat', item: 'warming_balm' }, `Rub on warming balm (${p.inv.warming_balm})`));
      const lines = [];
      if (chilled) lines.push(`<b>Chill:</b> ${C.CHILL_AP} AP less each season until it passes or a fever draught cures it.`);
      if (p.wounded) lines.push('<b>Wounded:</b> healing works at half strength until you are at full health or use a healer\'s remedy.');
      if (winter) lines.push(p.warmSeason === s.season ? 'Warming balm on: no cold and no chill this season.' : 'Winter: you may catch a chill at season end (least in your own house). A warming balm keeps it off.');
      h += card('Ailments ' + help('ailments'), lines.join('<br>'), cure.join(''), chilled || p.wounded ? 'done' : 'quiet', chilled ? '🤧' : p.wounded ? '🩸' : '🥶');
    }
    h += tradesHtml(s, p);
    const others = s.order.filter((id) => id !== me && s.players[id].pos === p.pos);
    if (others.length) h += shead('👥', `Others here · ${others.length}`) + `<div class="people">` + others.map((id) => { const o = s.players[id]; return `<div class="person"><span class="twav sm" style="--pc:${o.color}">${esc(o.name[0].toUpperCase())}</span><div class="grow"><b style="color:${o.color}">${esc(o.name)}</b>${o.ai ? ' <span class="tag">AI</span>' : ''}<small>${o.revealed ? C.CLASSES[o.cls].name : 'class unknown'} · combat ${E.combatLevel(o)} · ${E.renownTitle(o)}</small></div><button class="small primary" data-trade="${id}">Trade</button></div>`; }).join('') + '</div>';
    h += `<p class="note season-line"><b>${S.name}:</b> ${esc(S.short || '')} ${help('season')}</p>`;
    return h;
  }

  // The hex you stand on: how dangerous, how slow, what is known to be here.
  function landPopHtml(s, p) {
    const t = s.tiles[p.pos], T = C.TERRAIN[t.t], S = E.seasonDef(s), found = E.foundPois(s, p, p.pos);
    const move = T.move + (S.moveExtra || 0);
    const danger = ['No lairs this close to home, and beasts rarely wander in.', 'Wolves and boars den here. Lairs refill each season.', 'Bandits, spiders and orcs. Go armed, with food and a ration.', 'Trolls and bears. Only for the well-armed.', 'The worst things in the wilds live here.'][t.tier] || '';
    let h = `<div class="vphead"><span class="vpi" aria-hidden="true">${TEMO[t.t] || '⬡'}</span><div><h2>${T.name}</h2><small>${C.TIER_NAMES[t.tier]} · hex ${p.pos}</small></div></div>`;
    h += `<div class="tprow"><span class="grow">Moving onto a ${T.name.toLowerCase()} hex</span><b>${move} AP</b></div>${S.moveExtra ? `<p class="note">${S.name}: +${S.moveExtra} AP for every move.</p>` : ''}`;
    const prot = p.pos !== '0,0' && E.isProtected(s, p.pos);
    h += `<p class="note">${prot ? '🛡️ <b>Protected by the village:</b> no ambushes here.' : danger + (S.beasts ? ' <b>Winter:</b> hungry beasts may jump you even here.' : '')}</p>`;
    h += fold('ln-found', '🔍', 'Found here', found.length + (found.length < t.pois.length ? ' · more hidden' : ''), (found.length ? found.map((i) => { const P = t.pois[i]; return `<div class="tprow"><span class="grow">${P.type === 'lair' ? MEMO[P.monster] + ' ' + C.MONSTERS[P.monster].name + ' lair' : (P.herb ? iemo(P.herb) : PEMO[P.type] || '•') + ' ' + esc(P.herb ? C.ITEMS[P.herb].name + ' patch' : E.poiName(P))}</span></div>`; }).join('') : '<p class="note">Nothing yet.</p>') + (found.length < t.pois.length ? '<p class="note">Search the hex (3 AP) to find more.</p>' : ''));
    h += fold('ln-far', '🧭', 'Further out', '', '<p>The further from the village, the richer the land and the worse what lives there.</p>');
    if (!E.inVillage(p)) h += fold('ln-out', '🌙', 'Staying out here', '', `<p class="note">If the season ends while you are out, you eat a travel ration (none: you go hungry). A camp of your own lets you rest better, keeps a stash and keeps you warm in winter.</p>`);
    return h;
  }
  // On the hex card: is this hex protected, is there a road, and (for the Mayor) protect or leave it.
  function protCardHtml(s, p, k, t) {
    if (k === '0,0') return '';
    const P = E.protectInfo(s), on = P.set.has(k), [q, r] = E.unkey(k), d = E.hexDist(0, 0, q, r), v = s.village;
    let h = `<p class="protline-card">${on ? '🛡️ <b>Protected</b>: no ambushes, lairs kept thin.' : P.border.has(k) ? '⚔️ <b>Frontier</b>: lairs here pay a bigger bounty.' : '<span class="mute">Not protected.</span>'}${t.road ? ' 🛤️ ' + C.ROADS[t.road].name + '.' : ''}${t.roadWork ? ` 🛤️ Road work ${t.roadWork}.` : ''}</p>${t.outpost ? `<p>🏪 <b>${esc(E.outpostName(s))}</b>, a trading village. ${E.isMerchant(p) ? 'Merchants buy a quarter cheaper here.' : 'Merchants buy cheaper here.'}</p>` : ''}`;
    if (s.mayor === me && d > 1) {
      const picked = (v.protect || []).includes(k), skipped = (v.noProtect || []).includes(k);
      if (d > P.reach) h += `<p class="note">Out of reach: the village protects ${P.reach} rings out. A watchtower level adds one.</p>`;
      else h += `<div class="btns">${!picked ? btn({ type: 'protectTile', key: k, on: true }, on ? '📌 Always keep' : '🛡️ Protect', { cls: 'small primary', title: 'Move it to the top of your list' }) : '<small class="ok">📌 On your list</small>'}${on || picked ? btn({ type: 'protectTile', key: k, on: false }, 'Leave unprotected') : skipped ? '<small class="mute">You left it out</small>' : ''}</div>`;
    }
    return h;
  }
  // A neighbour's home: what they have, a gift, and their workstations to borrow.
  let giftSt = { item: null, n: 1 };
  function visitHtml(s, p, o) {
    if (!o) return '<p>Nobody lives here.</p>';
    const here = E.inVillage(p), st = Object.keys(o.stations || {}), proj = s.village.projects.find((x) => x.b === 'house' && x.owner === o.id);
    let h = `<div class="vphead"><span class="twav" style="--pc:${o.color}">${esc(o.name[0].toUpperCase())}</span><div><h2>${o.house ? esc(o.name) + "'s house" : esc(o.name) + "'s corner"}</h2><small>${o.revealed ? C.CLASSES[o.cls].name + ' · ' : ''}${E.renownTitle(o)} · ⭐ ${Math.floor(o.renown)}${o.ai ? ' · AI' : ''}</small></div></div>`;
    h += tileRow([
      { icon: o.house ? '🏠' : '🛖', label: 'Home', value: o.house ? 'House' : proj ? 'Building' : 'Lean-to', sub: o.house ? 'storage ' + E.storageCap(o) : proj ? Math.round(E.matShare(proj) * 100) + '% of materials' : 'no house yet' },
      { icon: '🛠️', label: 'Workstations', value: st.length, sub: st.length ? st.map((id) => C.STATIONS[id].name).slice(0, 2).join(', ') : 'none yet' },
      { icon: '🧑‍🌾', label: 'Helpers', value: (o.hires || []).length, sub: 'working for them' }
    ]);
    if (st.length) {
      h += shead('🔧', 'Borrow a workstation', ` <small class="mute">${C.BORROW_FEE} bread to ${esc(o.name)} · this season</small>`);
      h += st.map((id) => { const T = C.STATIONS[id], can = E.canStation(p, id), own = id in (p.stations || {}), on = p.borrow && p.borrow.st === id && p.borrow.owner === o.id;
        return card(esc(T.name), can ? (own ? 'You have your own.' : on ? '<span class="ok">Yours to use until the season ends.</span>' : 'Crafting bonuses while you work in the village, no fuel needed.') : 'Only a ' + C.CLASSES[T.cls].name.toLowerCase() + ' can use it.', can && !own && !on ? btn({ type: 'borrowStation', owner: o.id, st: id }, 'Borrow · ' + C.BORROW_FEE + ' bread', { cls: 'small primary', dis: !here }) : '', can ? '' : 'faded', '🛠️'); }).join('');
    }
    const goods = Object.keys(p.inv).filter((k) => p.inv[k] > 0 && !C.ITEMS[k].broken && k !== 'locked_box' && k !== 'coin');
    if (!giftSt.item || !p.inv[giftSt.item]) giftSt = { item: goods[0] || null, n: 1 };
    h += fold('vi-gift', '🎁', 'Leave a gift', 'from your bag', goods.length ? `<div class="pills">${goods.map((k) => `<button class="small${giftSt.item === k ? ' primary' : ''}" data-gift="${k}">${iemo(k)} ${esc(C.ITEMS[k].name)} <small>${p.inv[k]}</small></button>`).join('')}</div>
      ${giftSt.item ? `<div class="hpayamt"><span>Amount</span><span class="step"><button data-giftn="-1"${giftSt.n <= 1 ? ' disabled' : ''}>−</button><span class="sv">${giftSt.n}</span><button data-giftn="1"${giftSt.n >= p.inv[giftSt.item] ? ' disabled' : ''}>+</button></span>${btn({ type: 'gift', to: o.id, item: giftSt.item, n: giftSt.n }, 'Give', { cls: 'small primary', dis: !here })}</div>` : ''}` : '<p class="note">Your bag is empty.</p>');
    return h;
  }
  // The trading outpost's market: pay with goods from your bag (it counts what it wants at more than worth), or coins once the bank is open.
  let outPay = null;
  function outpostHtml(s, p) {
    const coinsOn = E.coinsOn(s), merch = E.isMerchant(p);
    const goods = E.payGoods(p).sort((a, b) => (p.inv[b] * C.VALUES[b] * E.outpostWant(b)) - (p.inv[a] * C.VALUES[a] * E.outpostWant(a)));
    if (!outPay || (outPay !== 'coin' && !p.inv[outPay])) outPay = coinsOn && E.coins(p) ? 'coin' : goods[0] || null;
    let h = `<div class="vnote good"><span class="vi">🏪</span><span class="grow"><b>${esc(E.outpostName(s))}</b>, a trading village out in the wilds.${merch ? ' <b>Merchant price: a quarter off.</b>' : ' Merchants buy a quarter cheaper here.'}</span></div>`;
    h += `<div class="filters wrap">${coinsOn ? `<button class="fbtn${outPay === 'coin' ? ' on' : ''}" data-opay="coin">🪙 Coins <small>${E.coins(p)}</small></button>` : ''}${goods.map((g) => `<button class="fbtn${outPay === g ? ' on' : ''}" data-opay="${g}">${iemo(g)} ${esc(C.ITEMS[g].name)} <small>${p.inv[g]}${C.OUTPOST.wants[g] ? ' · ★' : ''}</small></button>`).join('') || '<p class="note">Nothing in your bag to pay with.</p>'}</div>`;
    h += Object.keys(C.OUTPOST.sells).map((it) => {
      const stock = Math.floor(E.outpostStock(s, it)), one = E.outpostPrice(s, it, 1, p), q1 = outPay === 'coin' ? one : outPay ? E.outpostBarter(outPay, one) : Infinity;
      const can = outPay && stock > 0 && (outPay === 'coin' ? E.coins(p) >= one : (p.inv[outPay] || 0) >= q1);
      return `<div class="mrow"><div class="grow"><span>${ilink(it)}</span><small>${stock} in stock${outPay ? ' · 1 for ' + q1 + ' ' + (outPay === 'coin' ? 'coins' : esc(C.ITEMS[outPay].name.toLowerCase())) : ''}</small></div><div class="btns">${btn({ type: 'outpostBuy', item: it, n: 1, payWith: outPay }, 'Buy 1', { cls: 'small primary', dis: !can })}${stock >= 3 ? btn({ type: 'outpostBuy', item: it, n: 3, payWith: outPay }, '×3', { dis: !outPay || !(outPay === 'coin' ? E.coins(p) >= E.outpostPrice(s, it, 3, p) : (p.inv[outPay] || 0) >= E.outpostBarter(outPay, E.outpostPrice(s, it, 3, p))) }) : ''}</div></div>`;
    }).join('');
    h += fold('ob-wants', '★', 'What ' + E.outpostName(s) + ' pays well for', Object.keys(C.OUTPOST.wants).length + ' goods', `<p class="note">Paying with these counts for more than their worth; anything else counts for less.</p>${Object.entries(C.OUTPOST.wants).map(([k, m]) => `<div class="tprow"><span class="grow">${ilink(k)}</span><b>×${m}</b></div>`).join('')}`);
    if (coinsOn) h += fold('ob-sell', '🪙', 'Sell for coins', '', E.payGoods(p).map((g) => `<div class="tprow"><span class="grow">${ilink(g)} <small>${p.inv[g]} in bag</small></span>${btn({ type: 'outpostSell', item: g, n: 1 }, Math.floor(C.VALUES[g] * E.outpostWant(g)) + 'c')}</div>`).join(''));
    h += `<p class="note">Carry it home with care: a heavy pack in the wilds draws ambushes.</p>`;
    return h;
  }
  function errandHtml(s, p) {
    const st = E.errand(s, p); if (st === null) return '';
    const [q, r] = E.unkey(s.outpost), dir = (() => { const [x, y] = [Math.sqrt(3) * (q + r / 2), 1.5 * r]; const a = Math.atan2(y, x) * 180 / Math.PI; return ['east', 'south-east', 'south', 'south-west', 'west', 'north-west', 'north', 'north-east'][((Math.round(a / 45) % 8) + 8) % 8]; })();
    return `<div class="goal guide"><small>Trading errand · ${st + 1}/2</small><b>🏪 ${st === 0 ? 'Find ' + E.outpostName(s) : 'Share the way to ' + E.outpostName(s)}</b><span>${st === 0 ? `A trading village lies far to the ${dir} (a gray ? marks it on your map). Get there, trade at a quarter off, and carry the goods home. The wilds are dangerous: take a ration.` : 'Share your map at the Town board so everyone can find it, and the village can build a road there.'}</span><span class="gbtm"><small class="mute">Reward: ${st === 0 ? esc(E.fmtItems(C.ERRAND.findReward)) : esc(E.fmtItems(C.ERRAND.shareReward))} · +1 renown</small>${st === 1 ? '<button class="small primary" data-vgo2="town">Town board ›</button>' : ''}</span></div>`;
  }
  // The Elder's guide for newcomers: one step at a time, with a reward.
  function guideHtml(s, p) {
    const g = E.guideStep(p); if (!g) return '';
    const i = p.guide || 0, done = E.guideDone(s, p, g), prog = E.guideProgress(p, g);
    return `<div class="goal guide${done ? ' ready' : ''}"><small>First steps · ${i + 1}/${C.GUIDE.length} <span class="gdots">${C.GUIDE.map((_, j) => `<i class="${j < i ? 'on' : j === i ? 'cur' : ''}"></i>`).join('')}</span></small><b>${g.icon} ${g.title}${prog ? ` <span class="mute">${prog}</span>` : ''}</b><span>${done ? 'Done! Claim your reward from Elder Maren.' : esc(g.text)}</span><span class="gbtm"><small class="mute">Reward: ${esc(E.fmtItems(g.reward))}</small>${btn({ type: 'guideClaim' }, done ? 'Claim' : 'Not yet', { cls: 'small' + (done ? ' primary' : ''), dis: !done })}</span></div>`;
  }
  function orderRow(s, p, o, here, full) {
    const mine = o.contrib[me] || 0, top = Object.entries(o.contrib).sort((a, b) => b[1] - a[1])[0], left = o.need - o.have;
    const bag = Math.min(left, p.inv[o.item] || 0), sto = Math.min(left, p.storage[o.item] || 0);
    const by = o.by === 'elder' ? 'Elder Maren' : s.players[o.by] ? s.players[o.by].name : 'the Mayor';
    return `<div class="orderrow"><div class="orh"><span class="aico" aria-hidden="true">${iemo(o.item)}</span><div class="grow"><b>${o.need} ${esc(C.ITEMS[o.item].name.toLowerCase())}</b><small>asked by ${esc(by)} · ${Math.max(0, o.until - s.season)} season${o.until - s.season === 1 ? '' : 's'} left${mine ? ' · you gave ' + mine : ''}</small></div><b class="orp">${o.have}/${o.need}</b></div><span class="vbar" style="--tc:var(--ok)"><i style="width:${Math.round(o.have / o.need * 100)}%"></i></span>
      ${top ? `<small class="mute">Most so far: ${esc(s.players[top[0]] ? s.players[top[0]].name : '?')} (${top[1]})</small>` : '<small class="mute">Nobody has given yet: be the first.</small>'}
      ${full ? `<div class="btns">${btn({ type: 'fillOrder', id: o.id, n: bag }, 'Give ' + bag + ' from bag', { cls: 'small primary', dis: !here || !bag })}${btn({ type: 'fillOrder', id: o.id, n: sto, from: 'storage' }, 'Give ' + sto + ' from storage', { dis: !here || !sto })}</div>` : ''}</div>`;
  }
  function needHtml(s, p, here) {
    const N = E.seasonNeed(s), have = (p.inv[N.item] || 0) + (p.storage[N.item] || 0), done = p.needDone === s.season;
    return card(`${C.GIVERS[N.giver].name} needs ${N.n} ${ilink(N.item)}`, done ? '<span class="ok">✓ You helped this season. A new need comes next season.</span>' : `You have ${have} · pays ${N.reward} bread and +${C.NEED_REWARD.renown} renown · once a season`, done ? '' : btn({ type: 'fillNeed' }, 'Give ' + N.n, { cls: 'small primary', dis: !here || have < N.n }), done ? 'done' : '', GEMO[N.giver] || '🙋');
  }
  function expeditionHtml(s, p, here) {
    const x = E.expedition(s), X = C.EXPEDITION;
    if (!x) return `<div class="jobrow"><div class="grow"><small>Gather people, AP and rations for a two-season trip into the deep wilds. Rare loot comes back, shared by how much each put in. Needs ${X.needAp} AP and ${X.needRations} rations from ${X.minMembers}+ people.</small></div><div class="btns">${btn({ type: 'planExpedition' }, 'Plan one', { cls: 'small primary', dis: !here })}</div></div>`;
    const tot = E.expTotals(x), mine = x.members[me];
    if (x.stage === 'away') return `<p class="note">🏕️ <b>Away in the deep wilds:</b> ${Object.keys(x.members).map((id) => esc(s.players[id] ? s.players[id].name : '?')).join(', ')}. Back at the end of season ${x.returns - 1 >= s.season ? 'in ' + (x.returns - s.season) + ' season' + (x.returns - s.season > 1 ? 's' : '') : 'soon'}.${mine ? ' You are with them.' : ''}</p>`;
    return `<div class="jobstat good"><span>⚡ AP <b>${tot.ap}/${X.needAp}</b></span><span>🥪 rations <b>${tot.rations}/${X.needRations}</b></span><span>👥 <b>${tot.n}</b> people</span></div>
      <span class="vbar" style="--tc:var(--ok)"><i style="width:${Math.min(100, Math.round(tot.ap / X.needAp * 100))}%"></i></span>
      <div class="jobrow"><div class="grow"><small>Leaves at a season end once it has enough; gives up after ${X.gatherSeasons} seasons (rations go back).${mine ? ` You put in ${mine.ap} AP and ${mine.rations} ration${mine.rations === 1 ? '' : 's'}.` : ''}</small></div><div class="btns">${btn({ type: 'joinExpedition' }, 'Add ' + X.apStep + ' AP', { cls: 'small primary', dis: !here || p.ap < X.apStep })}${btn({ type: 'joinExpedition', ration: true }, 'Add a ration', { dis: !here || !((p.inv.travel_ration || 0) + (p.storage.travel_ration || 0)) })}</div></div>`;
  }
  function tradesHtml(s, p) {
    const mineIn = (s.trades || []).filter((t) => t.to === me), mineOut = (s.trades || []).filter((t) => t.from === me);
    if (!mineIn.length && !mineOut.length) return '';
    const fmt = (o) => Object.keys(o).length ? Object.entries(o).map(([k, n]) => n + ' ' + ilink(k)).join(', ') : 'nothing';
    let h = '<h3>Trade offers</h3>';
    for (const t of mineIn) {
      const f = s.players[t.from], here = p.pos === t.at && f.pos === t.at, can = E.canPayTrade(p, t.want);
      h += card(`<span style="color:${f.color}">${esc(f.name)}</span>${f.ai ? ' <span class="tag">AI</span>' : ''} offers ${fmt(t.give)}`, `for ${fmt(t.want)}${!here ? ' · <span class="bad">you both need to be at ' + t.at + '</span>' : !can ? ' · <span class="bad">you do not have that' + (E.inVillage(p) ? '' : ' in your bag') + '</span>' : !E.hasItems(p.inv, t.want) ? ' · comes from your storage' : ''}`, btn({ type: 'acceptTrade', id: t.id }, 'Accept', { cls: 'small primary', dis: !here || !can }) + btn({ type: 'declineTrade', id: t.id }, 'Decline'), 'done');
    }
    for (const t of mineOut) {
      const o = s.players[t.to];
      h += card(`You offer <span style="color:${o.color}">${esc(o.name)}</span> ${fmt(t.give)}`, `for ${fmt(t.want)} · waiting for them`, btn({ type: 'declineTrade', id: t.id }, 'Cancel'), 'quiet');
    }
    return h;
  }

  function fightPreview(p, mid) {
    const cs = E.combatStats(p, mid), M = cs.M;
    const sim = E.simulateFight(p, mid, 400);
    const pct = (x) => Math.round(x * 100) + '%';
    let verdict, col;
    if (sim.win >= 0.9) { verdict = 'Easy'; col = 'var(--ok)'; } else if (sim.win >= 0.65) { verdict = 'Fair fight'; col = 'var(--ok)'; } else if (sim.win >= 0.35) { verdict = 'Risky'; col = '#c98a12'; } else { verdict = sim.dead > 0.3 ? 'Deadly' : 'Too strong'; col = 'var(--bad)'; }
    return `<div class="fight"><b style="color:${col}">${verdict}</b> · win ~${pct(sim.win)}${sim.dead >= 0.01 ? ', die ' + pct(sim.dead) : ''}${sim.hpLost !== null ? ' · costs ~' + sim.hpLost + ' HP' : ''}
      <table><tr class="mute"><td></td><td>You</td><td>${esc(M.name)}</td></tr>
        <tr><td>Health</td><td>${p.hp}/${E.maxHp(p)}</td><td>${M.hp}</td></tr>
        <tr><td>Hit chance</td><td>${pct(cs.hitP)}</td><td>${pct(cs.hitM)}</td></tr>
        <tr><td>Damage</td><td>1–${cs.pMax}</td><td>1–${M.dmg}</td></tr></table></div>`;
  }

  // Bag <-> storage, a few at a time: − amount + then Store / Take. In the village, Offer puts it on the trade board.
  const stashQty = {};
  // One row per item: counts, one-tap Store all / Take all, and an amounts drawer for partial moves and offers.
  const stashOpen = {};
  function stashRows(store, inv, offerable) {
    let h = '';
    const ks = new Set([...Object.keys(inv), ...Object.keys(store)]);
    if (!ks.size) return '<p class="note">Nothing to store.</p>';
    for (const k of [...ks].sort((a, b) => C.ITEMS[a].name.localeCompare(C.ITEMS[b].name))) {
      const a = inv[k] || 0, b = store[k] || 0, max = Math.max(a, b), q = Math.max(1, Math.min(stashQty[k] || 1, max));
      const posted = offerable && (st().offers || []).some((o) => o.by === me && o.kind === 'sell' && o.item === k);
      const open = stashOpen[k], pp = P(), I = C.ITEMS[k];
      const sw = I.dur ? E.storedWear(pp, k, store === pp.storage ? 'storage' : 'camp') : [], bw = I.dur && a ? (pp.wear || {})[k] || 0 : 0;
      const dur = I.dur ? [bw ? 'in bag ' + (I.dur - bw) + '/' + I.dur : '', sw.length ? 'stored ' + sw.map((w) => (I.dur - w) + '/' + I.dur).join(', ') : ''].filter(Boolean).join(' · ') : '';
      h += `<div class="srow${open ? ' open' : ''}"><div class="sname">${ilink(k)}<small>bag <b>${a}</b> · stored <b>${b}</b>${posted ? ' · <span class="ok">on offer</span>' : ''}</small>${dur ? `<small>worn: ${dur} uses left</small>` : ''}</div>
        <div class="squick">${a ? btn({ type: 'stash', dir: 'in', item: k, n: a }, 'Store ' + (a > 1 ? 'all ' + a : '1'), { title: 'Put it in storage' }) : ''}${b ? btn({ type: 'stash', dir: 'out', item: k, n: b }, 'Take ' + (b > 1 ? 'all ' + b : '1'), { title: 'Put it in your bag' }) : ''}<button class="small more" data-sopen="${k}" aria-expanded="${!!open}" title="Amounts and offers">${open ? '▴' : '⋯'}</button></div>
        ${open ? `<div class="sctl"><div class="step"><button class="small" data-sq="${k}" data-d="-1" aria-label="Fewer"${q <= 1 ? ' disabled' : ''}>−</button><span class="sv">${q}</span><button class="small" data-sq="${k}" data-d="1" aria-label="More"${q >= max ? ' disabled' : ''}>+</button></div>
        ${btn({ type: 'stash', dir: 'in', item: k, n: Math.min(q, a) }, 'Store ' + Math.min(q, a), { dis: !a })}${btn({ type: 'stash', dir: 'out', item: k, n: Math.min(q, b) }, 'Take ' + Math.min(q, b), { dis: !b })}
        ${offerable && val0(k) && !C.ITEMS[k].broken ? `<button class="small" data-post="sell:${k}"${b ? '' : ' disabled title="Store some first: offers sell from storage"'}>Post on board</button>` : ''}</div>` : ''}</div>`;
    }
    return h;
  }
  // goods that are fine to put away in one go: not tools or worn gear, and keep 3 meals in the bag
  function storeAllPlan(p) {
    const plan = []; let food = 0;
    for (const k of Object.keys(p.inv).sort((a, b) => (C.ITEMS[b].food || 0) - (C.ITEMS[a].food || 0))) {
      const I = C.ITEMS[k], n = p.inv[k]; if (!n || I.tool || I.slot || I.arrow || k === 'coin' || k === 'travel_ration' || I.carry || I.warm) continue;
      if (I.food && food < 3) { const keep = Math.min(n, 3 - food); food += keep; if (n - keep > 0) plan.push([k, n - keep]); continue; }
      plan.push([k, n]);
    }
    return plan;
  }
  const val0 = (k) => (k !== 'coin' && C.VALUES[k] && !C.ITEMS[k].scroll ? C.VALUES[k] : 0);

  // ----- Trade board -----
  let boardView = 'sell', boardQ = '';
  const priceTxt = (pi, n) => n + ' ' + (pi === 'coin' ? 'coin' + (n > 1 ? 's' : '') : esc(C.ITEMS[pi].name.toLowerCase()));
  const holds = (p, it) => (p.inv[it] || 0) + (p.storage[it] || 0);
  function vBoard(s, p, v, here) {
    const offers = s.offers || [];
    const q = boardQ.trim().toLowerCase();
    const match = (o) => !q || C.ITEMS[o.item].name.toLowerCase().includes(q) || (o.price.item !== 'coin' && C.ITEMS[o.price.item].name.toLowerCase().includes(q));
    const sells = offers.filter((o) => o.kind === 'sell' && o.by !== me && match(o) && E.offerLots(s, o) > 0);
    const buys = offers.filter((o) => o.kind === 'buy' && o.by !== me && match(o));
    const mine = offers.filter((o) => o.by === me);
    let h = fold('bd-why', '📌', 'How the board works', '', `<p>Goods players and AI villagers put up for trade, and what they are looking for. Offers sell straight from storage, so the seller can be away.</p>${help('board')}`);
    h += `<div class="filters">${[['sell', 'For trade', sells.length], ['buy', 'Wanted', buys.length], ['mine', 'Your posts', mine.length]].map(([id, n, c]) => `<button class="fbtn${boardView === id ? ' on' : ''}" data-bview="${id}">${n} <small>${c}</small></button>`).join('')}</div>`;
    if (boardView !== 'mine') h += `<input id="bq" type="search" placeholder="Search items…" value="${esc(boardQ)}" autocomplete="off" style="width:100%;margin-bottom:8px">`;
    const who = (o) => { const o2 = s.players[o.by]; return `<span style="color:${o2.color}">${esc(o2.name)}</span>${o2.ai ? ' <span class="tag">AI</span>' : ''}`; };
    if (boardView === 'sell') {
      h += sells.length ? sells.map((o) => {
        const left = E.offerLots(s, o), afford = Math.min(left, Math.floor(holds(p, o.price.item) / o.price.n));
        return `<div class="orow"><div class="grow"><b>${o.n} × ${ilink(o.item)}</b> <span class="mute">for</span> <b>${priceTxt(o.price.item, o.price.n)}</b><small>${who(o)} · ${left} left · you can pay for ${afford}</small></div><div class="btns">${btn({ type: 'takeOffer', id: o.id, lots: 1 }, 'Take 1', { cls: 'small primary', dis: !here || afford < 1 })}${afford > 1 ? btn({ type: 'takeOffer', id: o.id, lots: afford }, '×' + afford, { dis: !here }) : ''}</div></div>`;
      }).join('') : '<p class="note">Nothing on offer' + (q ? ' that matches' : '') + ' right now.</p>';
    } else if (boardView === 'buy') {
      h += buys.length ? buys.map((o) => {
        const can = Math.min(o.lots, Math.floor(holds(p, o.item) / o.n));
        return `<div class="orow"><div class="grow">${who(o)} <span class="mute">wants</span> <b>${o.n} × ${ilink(o.item)}</b> <span class="mute">and pays</span> <b>${priceTxt(o.price.item, o.price.n)}</b><small>${o.lots} time${o.lots > 1 ? 's' : ''} · you have enough for ${can}</small></div><div class="btns">${btn({ type: 'takeOffer', id: o.id, lots: 1 }, 'Fill 1', { cls: 'small primary', dis: !here || can < 1 })}${can > 1 ? btn({ type: 'takeOffer', id: o.id, lots: can }, '×' + can, { dis: !here }) : ''}</div></div>`;
      }).join('') : '<p class="note">Nobody is asking for anything' + (q ? ' that matches' : '') + '.</p>';
    } else {
      h += mine.length ? mine.map((o) => `<div class="orow"><div class="grow">${o.kind === 'sell' ? `<span class="tag">offer</span> <b>${o.n} × ${ilink(o.item)}</b> for <b>${priceTxt(o.price.item, o.price.n)}</b><small>${E.offerLots(s, o)} of ${o.lots} in stock${E.offerLots(s, o) < o.lots ? ' (sells from your storage)' : ''}</small>` : `<span class="tag">wanted</span> <b>${o.n} × ${ilink(o.item)}</b> for <b>${priceTxt(o.price.item, o.price.n)}</b><small>${o.lots} more time${o.lots > 1 ? 's' : ''} · ${priceTxt(o.price.item, o.escrow)} set aside</small>`}</div><div class="btns">${btn({ type: 'cancelOffer', id: o.id }, 'Take down')}</div></div>`).join('') : '<p class="note">You have nothing posted. Offer goods from Storage, or post a request.</p>';
    }
    h += `<p><button class="primary" data-post="buy:"${here ? '' : ' disabled'}>Post a request</button> <button data-vgo="storage">Offer from storage</button></p>`;
    return h;
  }
  // The post window: offer something from storage, or ask for something.
  let postSt = null;
  function postModalHtml(s, p) {
    const o = postSt, coinsOn = E.coinsOn(s);
    const item = o.item, I = item && C.ITEMS[item];
    const payOpts = [...new Set([...(coinsOn ? ['coin'] : []), ...E.popularItems(s, 8), 'bread', 'wood', 'stone', 'cooked_meat', 'firewood'])].filter((k) => k === 'coin' || (val0(k) && k !== item)).slice(0, 9);
    const step = (key, v, min, max) => `<div class="step"><button class="small" data-pst="${key}" data-d="-1"${v <= min ? ' disabled' : ''}>−</button><span class="sv">${v}</span><button class="small" data-pst="${key}" data-d="1"${v >= max ? ' disabled' : ''}>+</button></div>`;
    const maxLots = o.kind === 'sell' && item ? Math.max(1, Math.floor((p.storage[item] || 0) / o.n)) : 99;
    if (o.lots > maxLots) o.lots = maxLots;
    const gv = item ? val0(item) * o.n : 0, pv = o.pi === 'coin' ? o.pn : val0(o.pi) * o.pn;
    const fair = gv && pv ? pv / gv : 1;
    const word = !item ? '' : fair > 1.3 ? (o.kind === 'sell' ? 'Pricey: AI villagers will pass, players might not.' : 'Generous: it should be filled quickly.') : fair < 0.77 ? (o.kind === 'sell' ? 'Cheap: it will go fast.' : 'Low: few will want to fill it.') : 'About plain value.';
    let itemPick = '';
    if (o.kind === 'buy') {
      const q = (o.q || '').trim().toLowerCase();
      const hits = q ? Object.keys(C.ITEMS).filter((k) => val0(k) && C.ITEMS[k].name.toLowerCase().includes(q)).slice(0, 8) : E.popularItems(s, 8).filter(val0);
      itemPick = `<h3>What do you want?</h3><input id="pq" type="search" placeholder="Search items…" value="${esc(o.q || '')}" autocomplete="off" style="width:100%"><div class="pills">${hits.map((k) => `<button class="small${item === k ? ' primary' : ''}" data-pitem="${k}">${esc(C.ITEMS[k].name)}</button>`).join('')}</div>`;
    }
    return `<div><h2>${o.kind === 'sell' ? 'Offer ' + (I ? esc(I.name.toLowerCase()) : '') : 'Post a request'}</h2>
      <p class="note">${o.kind === 'sell' ? `Sells straight from your village storage (you have ${p.storage[item] || 0} there), so it keeps selling while you are away.` : 'What you pay with is set aside now and handed over as people fill your request. Take it down any time to get it back.'}</p>
      ${itemPick}
      ${item ? `<div class="pform">
        <div class="prow"><span>${o.kind === 'sell' ? 'You give' : 'You want'}</span>${step('n', o.n, 1, o.kind === 'sell' ? Math.max(1, p.storage[item] || 1) : 999)}<b>${esc(I.name)}</b></div>
        <div class="prow"><span>For</span>${step('pn', o.pn, 1, 9999)}<b>${o.pi === 'coin' ? 'coins' : esc(C.ITEMS[o.pi].name)}</b></div>
        <div class="pills">${payOpts.map((k) => `<button class="small${o.pi === k ? ' primary' : ''}" data-ppay="${k}">${k === 'coin' ? 'Coins' : esc(C.ITEMS[k].name)}</button>`).join('')}</div>
        <div class="prow"><span>Up to</span>${step('lots', o.lots, 1, maxLots)}<b>time${o.lots > 1 ? 's' : ''}</b></div>
        <p class="note">${o.kind === 'sell' ? `${o.n * o.lots} ${esc(I.name.toLowerCase())} in all, ${priceTxt(o.pi, o.pn * o.lots)} if it all sells.` : `${o.n * o.lots} ${esc(I.name.toLowerCase())} in all. ${priceTxt(o.pi, o.pn * o.lots)} will be set aside (you have ${holds(p, o.pi)}).`} <b>${word}</b></p>
      </div>` : ''}
      <p><button class="primary" id="postgo"${item ? '' : ' disabled'}>${o.kind === 'sell' ? 'Put on offer' : 'Post request'}</button> <button id="mclose">Cancel</button></p></div>`;
  }

  // ----- Village -----
  function threatWord(t) { return t < 2 ? 'Calm' : t < 5 ? 'Uneasy' : t < 9 ? 'Restless' : t < 14 ? 'Dangerous' : 'Dire'; }
  function questRow(s, p, q, mode) {
    const prog = E.questProgress(s, p, q);
    let b = '';
    if (mode === 'board') b = btn({ type: 'accept', qid: q.id }, 'Accept', { dis: !E.inVillage(p) || p.quests.length >= C.MAX_ACTIVE_QUESTS || p.quests.some((x) => x.id === q.id) || p.questsDone[q.id] });
    else b = btn({ type: 'turnIn', qid: q.id }, 'Hand in', { cls: prog >= q.n ? 'small primary' : 'small', dis: prog < q.n || !E.inVillage(p) }) + (mode === 'mine' ? btn({ type: 'abandon', qid: q.id }, 'Drop') : '');
    const reward = `${q.xp} ${C.SKILLS[q.skill].name} XP${Object.keys(q.reward || {}).length ? ' + ' + esc(E.fmtItems(q.reward)) : ''}`;
    const bar = mode !== 'board' ? `<span class="vbar qbar"><i style="width:${Math.min(100, Math.round(prog / q.n * 100))}%"></i></span>` : '';
    return card(esc(E.questText(q)), `${C.GIVERS[q.giver].name} · <span class="ok">${reward}</span>${mode !== 'board' ? ` · <b>${Math.min(prog, q.n)}/${q.n}</b>` : ''}${bar}`, b, mode !== 'board' && prog >= q.n ? 'done' : '', GEMO[q.giver] || '📜');
  }
  function villageHtml() {
    const s = st(), p = P(), v = s.village, here = E.inVillage(p);
    const all = [...(p.starter_q ? [p.starter_q] : []), ...p.quests];
    const ready = all.filter((q) => E.questProgress(s, p, q) >= q.n).length;
    let h = `<div class="head"><button class="crestbtn" data-hpop="vpop:identity" title="Crest, motto and what Hexhaven is known for" aria-label="Village crest">${v.crest || '🏘️'}</button><h2>Hexhaven</h2><span class="tag">${E.eraName(s)}</span><span class="tag">${v.pop} people</span>${v.trait ? `<span class="tag good" title="+${Math.round(C.TRAIT_XP * 100)}% ${C.SKILLS[v.trait].name} XP for everyone">${SKEMO[v.trait] || ''} ${C.VILLAGE_TRAITS[v.trait]}</span>` : ''}</div>${v.motto ? `<p class="motto">“${esc(v.motto)}”</p>` : ''}`;
    if (!here) h += `<div class="alert soft">You are away at ${p.pos}. You can look around, but you must travel back to act here.</div>`;
    const council = (s.proposals || []).filter((pr) => pr.votes[me] === undefined).length + (s.trials || []).filter((t) => t.votes[me] === undefined && t.accused !== me).length + (s.trials || []).filter((t) => t.accused === me && !t.defence).length;
    h += chips('v', [['overview', 'Overview'], ['quests', 'Quests', ready || ''], ['home', 'Home', v.projects.filter((x) => x.owner === me).length || ''], ['build', 'Build', v.projects.filter((x) => !x.owner).length || ''], ['trade', 'Market'], ['board', 'Board', (s.offers || []).filter((o) => o.by !== me && o.kind === 'buy').length || ''], ['council', 'Council', council || ''], ['helpers', 'Helpers', (p.hires || []).filter((x) => x.owed || E.orderProblem(s, p, x, x.order) || !x.order).length || ''], ['storage', 'Storage'], ['town', 'Town', (p.cls === 'smith' ? (s.repairJobs || []).filter((j) => j.owner !== me).length : p.cls === 'rogue' ? (s.lockJobs || []).filter((j) => j.owner !== me).length : 0) + (v.raidWarned && (p.watch || 0) < C.WATCH.maxShifts ? 1 : 0) || '']], vtab, 'grid5');
    const fn = { overview: vOverview, quests: vQuests, build: vBuild, home: vHome, trade: vTrade, council: vCouncil, helpers: vHelpers, board: vBoard, storage: vStorage, town: vTown }[vtab] || vOverview;
    return h + fn(s, p, v, here);
  }
  // ----- Village overview: a dashboard. Every tile and building is a button with a popup that explains it. -----
  const BICON = { town_hall: '🏛️', elder_hall: '📜', market: '⚖️', fields: '🌾', palisade: '🪵', forge: '⚒️', workshop: '🪚', granary: '🧺', infirmary: '⚕️', lumber_camp: '🪓', hunters_lodge: '🏹', watchtower: '🗼', garrison: '🛡️', auction_house: '🔨', bank: '🏦', house: '🏠' };
  const SICON = { spring: '🌱', summer: '☀️', autumn: '🍂', winter: '❄️' };
  const pctOf = (a, b) => Math.max(0, Math.min(100, Math.round(b > 0 ? a / b * 100 : 0)));
  const signed = (n) => (n > 0 ? '+' : n < 0 ? '−' : '') + Math.abs(n);
  const vgoBtn = (tab, label, cls = 'small') => `<button class="${cls}" data-vgo2="${tab}">${label}</button>`;
  function defenceVerdict(R) {
    const r = R.power ? R.def / R.power : 9;
    return r >= 1.25 ? ['good', 'Strong'] : r >= 1 ? ['warn', 'Holding'] : r >= 0.8 ? ['bad', 'Shaky'] : ['bad', 'Weak'];
  }
  // What the village needs from you right now, most urgent first. Each one jumps to where you can act on it.
  function villageAlerts(s, p, v) {
    const out = [], f = E.foodForecast(s), R = E.raidOdds(s), S = E.seasonDef(s);
    if (v.raidWarned) out.push({ tone: 'bad', icon: '⚔️', text: `<b>Raid at the end of this season!</b> Defence ${R.def} against about ${R.power}. Stand watch, and be in the village when it ends.`, go: 'town' });
    if (f.after < v.pop * 0.5) out.push({ tone: 'bad', icon: '🍞', text: `<b>Food is running out.</b> ${Math.round(v.food)} in store, only ${Math.round(f.after)} left by season end. Give food${S.fields ? ' or work the fields' : ''}.`, pop: 'vpop:food' });
    const nextH = C.ERAS[E.era(s) + 1];
    if (nextH && v.pop >= nextH.pop && !v.projects.some((x) => x.b === 'town_hall')) out.push({ tone: 'good', icon: '🏛️', text: `<b>The village can grow into a ${nextH.name.toLowerCase()}!</b> Start the town hall upgrade under Build.`, go: 'build' });
    if (S.cold && f.woodShort) out.push({ tone: 'warn', icon: '🔥', text: `<b>Cold hearths:</b> ${f.woodShort} firewood short this winter. Each missing log costs 2 food.`, pop: 'vpop:stock' });
    const council = (s.proposals || []).filter((pr) => pr.votes[me] === undefined).length + (s.trials || []).filter((t) => t.votes[me] === undefined && t.accused !== me).length;
    if (council) out.push({ tone: 'info', icon: '🗳️', text: `<b>${council} vote${council > 1 ? 's' : ''}</b> waiting for you in the council.`, go: 'council' });
    const ready = [...(p.starter_q ? [p.starter_q] : []), ...p.quests].filter((q) => E.questProgress(s, p, q) >= q.n).length;
    if (ready) out.push({ tone: 'good', icon: '✅', text: `<b>${ready} quest${ready > 1 ? 's' : ''} ready</b> to hand in.`, go: 'quests' });
    const helpers = (p.hires || []).filter((x) => x.owed || !x.order || E.orderProblem(s, p, x, x.order)).length;
    if (helpers) out.push({ tone: 'warn', icon: '🧑‍🌾', text: `<b>${helpers} helper${helpers > 1 ? 's' : ''}</b> need${helpers > 1 ? '' : 's'} orders or pay.`, go: 'helpers' });
    const jobs = p.cls === 'smith' ? (s.repairJobs || []).filter((j) => j.owner !== me).length : p.cls === 'rogue' ? (s.lockJobs || []).filter((j) => j.owner !== me).length : 0;
    if (jobs) out.push({ tone: 'info', icon: p.cls === 'smith' ? '⚒️' : '🔐', text: `<b>${jobs} job${jobs > 1 ? 's' : ''} for your trade</b> on the Town board.`, go: 'town' });
    const sk = E.sick(s); if (sk) out.push({ tone: 'bad', icon: '🤒', text: `<b>Sickness in the village:</b> ${sk.n} ill.${sk.age >= C.SICKNESS.harmAfter - 1 ? ' People will start dying.' : ' It spreads each season.'} Healers' remedies cure it.`, go: 'town' });
    if (E.perksOpen(p).length) out.push({ tone: 'good', icon: '✦', text: `<b>New perk${E.perksOpen(p).length > 1 ? 's' : ''} to choose</b> in ${E.perksOpen(p).map(([k, l]) => C.SKILLS[k].name + ' ' + l).join(', ')}.`, pop: 'skill:' + E.perksOpen(p)[0][0] });
    const wn = E.weatherNext(s); if (wn) out.push({ tone: wn.food > 1 || (wn.yield && Object.values(wn.yield).some((x) => x < 0)) ? 'warn' : 'info', icon: wn.icon, text: `<b>Next season: ${wn.name}.</b> ${wn.text}`, pop: 'vpop:season' });
    const os = E.orders(s).filter((o) => (p.inv[o.item] || 0) + (p.storage[o.item] || 0) > 0);
    if (os.length) out.push({ tone: 'info', icon: '📦', text: `<b>You can help a village order:</b> ${os.map((o) => o.need - o.have + ' more ' + esc(C.ITEMS[o.item].name.toLowerCase())).join(', ')}.`, go: 'town' });
    const N = E.seasonNeed(s); if (p.needDone !== s.season && (p.inv[N.item] || 0) + (p.storage[N.item] || 0) >= N.n) out.push({ tone: 'good', icon: GEMO[N.giver] || '🙋', text: `<b>${esc(C.GIVERS[N.giver].name)} needs ${N.n} ${esc(C.ITEMS[N.item].name.toLowerCase())}</b>, and you have it.`, go: 'town' });
    const xp = E.expedition(s); if (xp && xp.stage === 'forming') out.push({ tone: 'info', icon: '🏕️', text: `<b>An expedition is forming.</b> ${E.expTotals(xp).ap}/${C.EXPEDITION.needAp} AP so far.`, go: 'town' });
    if (!v.raidWarned && R.chance >= 0.2 && R.def < R.power) out.push({ tone: 'warn', icon: '🛡️', text: `<b>Defence is low</b> for how restless the wilds are (${Math.round(R.chance * 100)}% raid chance a season).`, pop: 'vpop:defence' });
    return out;
  }
  // The end-of-last-season report, as short lines.
  function lastSeasonNews(s) {
    const lines = [];
    for (const l of s.log) {
      if (l.to || l.e !== s.season) continue;
      if (l.text.startsWith('— End of')) l.text.replace(/^— End of [^—]+— /, '').split(/(?<=[.!])\s+/).filter(Boolean).forEach((x) => lines.push(x));
      else if (!/ begins\. /.test(l.text)) lines.push(l.text);
    }
    return lines;
  }
  const newsTone = (x) => (/RAID!.*broke|Hunger|left or died|spoiled|short|Cold/.test(x) ? 'bad' : /driven off|grew|finished|Harvest|opens/.test(x) ? 'good' : '');
  function vOverview(s, p, v, here) {
    const S = E.seasonDef(s), f = E.foodForecast(s), R = E.raidOdds(s), cap = E.popCap(s), era = E.era(s), next = C.ERAS[era + 1];
    const [dTone, dWord] = defenceVerdict(R);
    let h = goalHtml(s, p);
    const alerts = villageAlerts(s, p, v);
    if (alerts.length) h += `<div class="vnotes">${alerts.map((a) => `<button class="vnote ${a.tone}" ${a.go ? `data-vgo="${a.go}"` : `data-hpop="${a.pop}"`}><span class="vi" aria-hidden="true">${a.icon}</span><span class="grow">${a.text}</span><span class="chev" aria-hidden="true">›</span></button>`).join('')}</div>`;
    else h += `<div class="vnote calm"><span class="vi" aria-hidden="true">🌿</span><span class="grow"><b>All quiet.</b> Nothing urgent in the village right now.</span></div>`;
    const stockN = Object.values(v.stock).reduce((a, b) => a + (b > 0 ? b : 0), 0);
    const nextS = C.SEASONS[(s.season + 1) % 4];
    const tiles = [
      { k: 'season', icon: (E.weather(s) || {}).icon || SICON[S.id], label: 'Season', value: S.name, sub: E.weather(s) ? E.weather(s).name : `Year ${Math.floor(s.season / 4) + 1} · next ${nextS.name.toLowerCase()}${E.weatherNext(s) ? ' ' + E.weatherNext(s).icon : ''}`, tone: E.weather(s) ? 'warn' : '', pct: null },
      { k: 'food', icon: '🍞', label: 'Food', value: Math.round(v.food), sub: `${signed(f.net)} this season → ${Math.round(f.after)} left`, tone: f.after < v.pop * 0.5 ? 'bad' : f.after < v.pop * 1.5 ? 'warn' : 'good', pct: pctOf(f.after, v.pop * 3) },
      { k: 'people', icon: '👥', label: 'People', value: `${v.pop}<small>/${cap}</small>`, sub: v.pop >= cap ? 'full: build to grow' : v.food >= v.pop * 1.5 ? 'growing' : 'need more food to grow', tone: v.pop >= cap ? 'warn' : v.food >= v.pop * 1.5 ? 'good' : '', pct: pctOf(v.pop, cap) },
      { k: 'defence', icon: '🛡️', label: 'Defence', value: dWord, sub: v.raidWarned ? '<span class="bad">raid this season!</span>' : `${R.def} vs ~${R.power} · ${E.protectInfo(s).set.size - 1} hexes safe`, tone: v.raidWarned ? 'bad' : dTone, pct: pctOf(R.def, R.power * 1.5) },
      { k: 'hall', icon: BICON.town_hall, label: 'Town hall', value: E.eraName(s), sub: !next ? 'fully grown' : v.projects.some((x) => x.b === 'town_hall') ? `growing into a ${next.name.toLowerCase()}` : v.pop >= next.pop ? `<b class="ok">ready to become a ${next.name.toLowerCase()}!</b>` : `${next.name} at ${next.pop} people (${v.pop} now)`, tone: next && v.pop >= next.pop ? 'good' : '', pct: next ? pctOf(v.pop, next.pop) : 100 },
      { k: 'stock', icon: '📦', label: 'Stockpile', value: stockN, sub: S.cold || nextS.cold ? `firewood ${v.stock.firewood || 0} / ${Math.ceil(v.pop / C.WINTER_FIREWOOD_PER)} for winter` : (E.coinsOn(s) ? 'treasury ' + (s.treasury || 0) + 'c' : 'goods for buildings'), tone: (S.cold || nextS.cold) && (v.stock.firewood || 0) < Math.ceil(v.pop / C.WINTER_FIREWOOD_PER) ? 'warn' : '', pct: null }
    ];
    h += `<div class="vtiles">${tiles.map((t) => `<button class="vtile ${t.tone}" data-hpop="vpop:${t.k}" aria-label="${t.label}: more"><span class="vt-top"><span class="vi" aria-hidden="true">${t.icon}</span><small>${t.label}</small><span class="vq" aria-hidden="true">i</span></span><b>${t.value}</b>${t.pct !== null ? `<span class="vbar"><i style="width:${t.pct}%"></i></span>` : ''}<small class="vs">${t.sub}</small></button>`).join('')}</div>`;
    // building work going on
    const pub = v.projects.filter((x) => !x.owner);
    if (pub.length) h += `<h3 class="vh">Being built <button class="small link" data-vgo="build">Help build ›</button></h3><div class="vbuilds">${pub.map((pr) => { const B = C.BUILDINGS[pr.b] || { name: 'Town hall' }, mat = E.matShare ? Math.round(E.matShare(pr) * 100) : 0, wk = pctOf(pr.work, pr.workNeed); return `<button class="vbuild" data-vgo="build"><span class="vi" aria-hidden="true">${BICON[pr.b] || '🏗️'}</span><span class="grow"><b>${pr.b === 'town_hall' ? 'Town hall: ' + C.ERAS[era + 1].name : esc(B.name)}${B.levels ? ' ' + ((v.buildings[pr.b] || 0) + 1) : ''}</b><span class="vbar two"><i style="width:${mat}%"></i><b style="width:${wk}%"></b></span><small>materials ${mat}% · work ${Math.floor(pr.work)}/${pr.workNeed}</small></span></button>`; }).join('')}</div>`;
    // village orders
    if (E.orders(s).length) h += `<h3 class="vh">Village orders <button class="small link" data-vgo="town">Give ›</button></h3>` + E.orders(s).map((o) => orderRow(s, p, o, here, false)).join('');
    // buildings
    const built = Object.entries(v.buildings).filter(([b, l]) => l && C.BUILDINGS[b]);
    const canStart = Object.entries(C.BUILDINGS).filter(([id, B]) => B.cost && id !== 'house' && (v.buildings[id] || 0) < (B.levels || 1) && !v.projects.some((x) => x.b === id) && (C.BUILDING_ERA[id] || 0) <= era).length;
    h += `<h3 class="vh">Buildings · ${built.length}</h3><div class="bgrid">${built.map(([b, l]) => { const B = C.BUILDINGS[b]; return `<button class="btile" data-hpop="vpop:b:${b}"><span class="bi" aria-hidden="true">${BICON[b] || '🏠'}</span><span class="bn">${esc(B.name)}</span>${B.levels ? `<span class="blv">${l}/${B.levels}</span>` : ''}</button>`; }).join('')}${canStart ? `<button class="btile add" data-vgo="build"><span class="bi" aria-hidden="true">＋</span><span class="bn">${canStart} more to build</span></button>` : ''}</div>`;
    // who is home
    const home = s.order.map((id) => s.players[id]).filter((o) => E.inVillage(o) && !o.banished);
    h += `<h3 class="vh">In the village now · ${home.length} <button class="small link" data-hpop="vpop:people">Everyone ›</button></h3><div class="vpeople">${home.map((o) => `<button class="vpav" ${o.id === me ? 'disabled' : `data-trade="${o.id}"`} title="${esc(o.name)}${o.ai ? ' (AI)' : ''}${o.id === me ? ' (you)' : ' · trade'}"><span class="twav sm" style="--pc:${o.color}">${esc(o.name[0].toUpperCase())}</span><small>${esc(o.name)}</small></button>`).join('')}</div>`;
    // last season
    const news = lastSeasonNews(s).slice(0, 6);
    if (news.length) h += `<h3 class="vh">Last season <button class="small link" data-tabgo="log">Full log ›</button></h3><ul class="vnews">${news.map((x) => `<li class="${newsTone(x)}">${esc(x)}</li>`).join('')}</ul>`;
    h += `<p class="note">Village jobs like standing watch are on the <button class="link" data-vgo="town">Town</button> tab.</p>`;
    return h;
  }
  // ----- the popups behind the tiles -----
  const BINFO = {
    elder_hall: (s) => ['The Elder gives out quests, keeps the town map everyone adds to, and finds villagers you can hire as helpers.', [['quests', 'Quests'], ['helpers', 'Helpers'], ['town', 'Town map']]],
    market: (s) => [E.coinsOn(s) ? 'Buy and sell for coins. Prices follow supply: what is plentiful is cheap.' : 'Barter: pay with your goods. Prices follow supply, and wild plants are cheap in season, dear out of season.', [['trade', 'Market']]],
    fields: (s) => [`Each level feeds the village ${4} food every season (not in winter) and ${6} more at the autumn harvest. Each level also lets people work the fields 12 more times a year; every shift adds ${E.FOOD_PER_FIELD_WORK} food to the harvest, and the worker decides whether to keep it or give it to the village.`, [['build', 'Work the fields']]],
    palisade: () => ['+15 raid defence, all the time.', []],
    forge: () => ['Smiths can smelt ore into bars and forge metal tools, weapons and armour.', []],
    workshop: () => ['Advanced crafting: hunting bows, armour, tents and more.', []],
    granary: () => ['No food spoils in winter (15% would without it), and the village can hold 6 more people.', []],
    infirmary: () => ['Healers make healing salves, and resting in the village heals more.', []],
    lumber_camp: () => ['+1 wood from every grove and hardwood chop, for everyone.', []],
    hunters_lodge: () => ['+1 meat from every hunt, for everyone.', []],
    watchtower: () => ['+10 raid defence, and raids are announced a season before they strike.', [['town', 'Stand watch']]],
    garrison: () => ['+10 raid defence. Anyone can train combat in the village, also as a routine.', [['build', 'Train']]],
    auction_house: () => ['List goods from your storage; everyone sees every listing in one place. A small tax goes to the village stockpile.', [['trade', 'Auction house']]],
    bank: () => ['Coins circulate: the market buys and sells for coins, and coins turn up in ruins, purses and boxes.', [['trade', 'Market']]]
  };
  function villagePopHtml(s, p, key) {
    const v = s.village, S = E.seasonDef(s), era = E.era(s), next = C.ERAS[era + 1];
    const row = (label, val, cls = '') => `<div class="tprow"><span class="grow">${label}</span><b class="${cls}">${val}</b></div>`;
    const head = (icon, title, sub) => `<div class="vphead"><span class="vpi" aria-hidden="true">${icon}</span><div><h2>${title}</h2>${sub ? `<small>${sub}</small>` : ''}</div></div>`;
    if (key.startsWith('b:')) {
      const b = key.slice(2), B = C.BUILDINGS[b], lv = v.buildings[b] || 0, info = (BINFO[b] || (() => [B.desc, []]))(s);
      let h = head(BICON[b] || '🏠', esc(B.name), lv ? (B.levels ? `Level ${lv} of ${B.levels}` : 'Built') : 'Not built');
      h += `<p class="lead">${esc(info[0])}</p>`;
      if (B.position) h += `<p class="note">Opens the position of <b>${esc(B.position)}</b>.</p>`;
      if (B.levels && lv < B.levels) { const going = v.projects.some((x) => x.b === b); h += `<div class="tpsum"><span>Level ${lv + 1}</span><b>${going ? 'being built' : 'ready to start'}</b><small>needs ${esc(E.fmtItems(B.cost))} + ${B.work} work</small></div>`; }
      const links = [...info[1]]; if (B.levels && lv < B.levels) links.push(['build', 'Upgrade']);
      if (links.length) h += `<p class="btns">${links.map(([t, n]) => vgoBtn(t, n + ' ›')).join('')}</p>`;
      return h;
    }
    if (key === 'season') {
      const cur = s.season % 4, nextS = C.SEASONS[(cur + 1) % 4];
      let h = head(SICON[S.id], S.name, `Year ${Math.floor(s.season / 4) + 1} · ${esc(S.short || '')}`);
      const W = E.weather(s), WN = E.weatherNext(s);
      if (W) h += `<div class="vnote warn"><span class="vi">${W.icon}</span><span class="grow"><b>Now: ${W.name}.</b> ${W.text}</span></div>`;
      h += `<div class="vnote ${WN ? 'info' : 'calm'}" style="margin:6px 0"><span class="vi">${WN ? WN.icon : '🌤️'}</span><span class="grow">${WN ? `<b>Next season: ${WN.name}.</b> ${WN.text}` : '<b>Next season:</b> ordinary weather, as far as the old folk can tell.'}</span></div>`;
      h += fold('se-note', SICON[S.id], 'What ' + S.name.toLowerCase() + ' does', esc(S.short || ''), `<p>${esc(S.note || '')}</p>`);
      const inNow = Object.values(C.GROWS).filter((g) => g.includes(cur)).length;
      h += fold('se-cal', '🌿', 'What grows when', inNow + ' plants in season now', `<p class="note">Out of season the market runs short and they cost more, so laying some by pays.</p><div class="cal"><div class="calr hd"><span></span>${C.SEASONS.map((x, i) => `<span class="${i === cur ? 'on' : ''}" title="${x.name}">${SICON[x.id]}</span>`).join('')}</div>${Object.entries(C.GROWS).map(([k, g]) => `<div class="calr"><span>${ilink(k)}</span>${[0, 1, 2, 3].map((i) => `<span class="${i === cur ? 'on' : ''}">${g.includes(i) ? '<i class="dot"></i>' : ''}</span>`).join('')}</div>`).join('')}</div>`);
      h += fold('se-year', '📅', 'The year', 'next: ' + nextS.name.toLowerCase(), C.SEASONS.map((x, i) => row(`${SICON[x.id]} ${x.name}${i === cur ? ' <span class="tag">now</span>' : i === (cur + 1) % 4 ? ' <span class="tag">next</span>' : ''}`, `<small>${esc(x.short || '')}</small>`)).join('') + `<p class="note">A season ends when everyone has pressed Done, or after ${C.SEASON_HOURS} hours.</p>`);
      return h;
    }
    if (key === 'food') {
      const f = E.foodForecast(s);
      let h = head('🍞', `Food · ${Math.round(v.food)}`, `${Math.round(f.after)} left by season end · the village eats ${v.pop} a plain season`);
      h += `<h3>By the end of this season</h3>`;
      h += row('In store now', Math.round(v.food));
      h += row('Villagers gather' + (S.cold ? ' <small class="mute">(not in winter)</small>' : ''), signed(f.gather), 'ok');
      if (S.harvest) h += row('Autumn harvest (fields + shares given)', signed(f.harvest), 'ok');
      h += row(`The village eats${S.foodMult > 1 ? ' <small class="mute">(winter: +50%)</small>' : ''}`, signed(-f.eat), 'bad');
      if (f.woodShort) h += row(`Cold hearths: ${f.woodShort} firewood short`, signed(-f.woodShort * 2), 'bad');
      if (f.spoil) h += row('Spoils without a granary', signed(-f.spoil), 'bad');
      h += `<div class="tpsum"><span>Left at season end</span><b class="${f.after < v.pop ? 'bad' : ''}">${Math.round(f.after)}</b><small>${signed(f.net)} this season, before gifts${f.after >= v.pop * 1.5 ? ' · enough to grow' : ''}</small></div>`;
      h += fold('fo-help', '🤝', 'How you can help', 'give, farm, firewood', `<div class="tphelp"><div>🎁 <b>Give food</b> from your bag or storage. 6+ food at once earns renown.</div><div>🌾 <b>Work the fields</b> (spring to autumn): each shift adds ${E.FOOD_PER_FIELD_WORK} food to the harvest.</div><div>🔥 <b>Give firewood</b> before winter, so the hearths do not eat food.</div>${E.built(s, 'granary') ? '' : '<div>🧺 <b>Build a granary</b> to stop winter spoilage.</div>'}</div>`);
      h += fold('fo-why', '❓', 'Why food matters', '', '<p>The village shares one food store. It feeds the people who live here; when it runs dry people leave, and with plenty the village grows.</p>');
      h += `<p class="btns">${vgoBtn('storage', 'Give food ›', 'small primary')}${vgoBtn('build', 'Fields ›')}</p>`;
      return h;
    }
    if (key === 'people') {
      const cap = E.popCap(s), builtN = Object.entries(v.buildings).filter(([b, l]) => l > 0 && C.BUILDINGS[b]).length, houses = Object.values(s.players).filter((o) => o.house).length;
      let h = head('👥', `People · ${v.pop}/${cap}`, v.pop >= cap ? 'The village is full' : v.food >= v.pop * 1.5 ? 'Growing: well fed' : 'Not growing: needs more food');
      h += row('Hired as helpers', E.workersUsed(s) + ' of ' + E.workersTotal(s));
      if (next) h += row(`${next.name} needs`, v.pop + '/' + next.pop + ' people', v.pop >= next.pop ? 'ok' : '');
      h += fold('pe-room', '🏠', 'Room for people', 'up to ' + cap, `${row('Base', 12)}${row(`Buildings (${builtN} × 2)`, '+' + builtN * 2)}${E.built(s, 'granary') ? row('Granary', '+6') : ''}${row(`Players' houses (${houses} × 2)`, '+' + houses * 2)}`);
      h += fold('pe-grow', '📈', 'How the village grows', '', '<p>Villagers gather food, help defend, and can be hired as helpers. With food for 1.5 seasons in store the village grows by 1 a season (2 with food for 3). Hunger and lost raids drive people away.</p>');
      const all = s.order.map((id) => s.players[id]);
      h += fold('pe-who', '👥', 'Who lives here', all.length + ' players', `<div class="vpeople wrap">${all.map((o) => `<span class="vpav" title="${esc(o.name)}"><span class="twav sm" style="--pc:${o.color}">${esc(o.name[0].toUpperCase())}</span><small>${esc(o.name)}${o.ai ? ' · AI' : ''}${o.revealed ? '<br>' + C.CLASSES[o.cls].name : ''}</small></span>`).join('')}</div>`);
      return h;
    }
    if (key === 'defence') {
      const R = E.raidOdds(s), [tone, word] = defenceVerdict(R), mine = R.share[p.id];
      let h = head('🛡️', `Defence · ${word}`, v.raidWarned ? '<span class="bad">Raiders strike at the end of this season</span>' : `Threat: ${threatWord(v.threat).toLowerCase()} · ${Math.round(R.chance * 100)}% chance of a raid this season`);
      h += `<div class="vs-bar"><div><small>Our defence</small><b class="${tone === 'good' ? 'ok' : tone === 'bad' ? 'bad' : ''}">${R.def}</b></div><span class="vsx">vs</span><div><small>Raiders, about</small><b>${R.power}</b></div></div>`;
      h += `<p class="note">If a raid hit right now.</p>`;
      h += fold('de-why', '❓', 'How raids work', '', `<p>Threat builds every season and with bold deeds; a raid halves it. Raiders size up the village, so walls, the watch and soldiers tip the scale.${E.built(s, 'watchtower') ? '' : ' Without a watchtower, raids come without warning.'}</p>`);
      h += fold('de-from', '🧱', 'Where defence comes from', R.def + ' in all', `${row('Villagers', R.parts.villagers)}${row('Palisade', R.parts.palisade || '<small class="mute">not built</small>')}${row('Watchtower', R.parts.watchtower || '<small class="mute">not built</small>')}${row('Garrison', R.parts.garrison || '<small class="mute">not built</small>')}${R.parts.guards ? row('Paid guards (law)', R.parts.guards) : ''}${row('Fighters in the village now', R.parts.people)}${mine !== undefined ? row('&nbsp;&nbsp;you', mine + (p.watch ? ' <small class="mute">incl. watch</small>' : '')) : ''}`);
      h += fold('de-help', '🤝', 'How you can help', 'watch, be home, build', `<div class="tphelp"><div>👁️ <b>Stand watch</b>: +${C.WATCH.def} defence a shift (+${C.WATCH.soldierDef} for soldiers), paid in bread.</div><div>🏠 <b>Be in the village</b> when the season ends: defenders share the spoils and earn renown.</div><div>🪵 <b>Build walls</b>: palisade, watchtower, garrison.</div></div>`);
      h += `<button class="jobstat good" data-hpop="vpop:land"><span>🛡️ <b>${E.protectInfo(s).set.size - 1}</b> hexes of protected land around the village</span><span>how it works ›</span></button>`;
      h += `<p class="note">Raids so far: ${v.raidsWon || 0} driven off, ${v.raidsLost || 0} lost.</p><p class="btns">${vgoBtn('town', 'Stand watch ›', 'small primary')}${vgoBtn('build', 'Build ›')}</p>`;
      return h;
    }
    if (key === 'identity') {
      const canSet = s.mayor === me || (!s.mayor && E.feastHost(s) === me), A0 = E.activity(s), tot = Object.values(A0).reduce((a, b) => a + b, 0) || 1;
      let h = head(v.crest || '🏘️', 'Hexhaven', v.motto ? '“' + esc(v.motto) + '”' : 'No motto yet');
      h += v.trait ? `<div class="vnote good"><span class="vi">${SKEMO[v.trait] || '⭐'}</span><span class="grow"><b>Known as a ${C.VILLAGE_TRAITS[v.trait].toLowerCase()}.</b> Everyone gets +${Math.round(C.TRAIT_XP * 100)}% ${C.SKILLS[v.trait].name} XP.</span></div>` : '<p class="note">Hexhaven is not known for anything yet.</p>';
      h += fold('id-year', '📊', 'This year so far', 'decided at winter end', `<p class="note">What the village does most this year becomes what it is known for.</p>${Object.entries(A0).sort((a, b) => b[1] - a[1]).slice(0, 6).map(([k, n]) => `<div class="tprow"><span class="grow">${SKEMO[k] || ''} ${C.SKILLS[k].name} <small>${C.VILLAGE_TRAITS[k] || ''}</small><span class="vbar" style="--tc:var(--ok)"><i style="width:${Math.round(n / tot * 100)}%"></i></span></span><b>${n}</b></div>`).join('') || '<p class="note">Nothing yet.</p>'}`);
      if (canSet) h += fold('id-set', '🎨', 'Crest and motto', s.mayor === me ? 'you are Mayor' : 'you are the most renowned', `<div class="crests">${C.CRESTS.map((c) => `<button class="crestpick${v.crest === c ? ' on' : ''}" data-a='${esc(JSON.stringify({ type: 'setCrest', crest: c }))}'>${c}</button>`).join('')}</div><div class="form" style="grid-template-columns:1fr auto"><input id="mottoIn" maxlength="60" placeholder="A motto for Hexhaven" value="${esc(v.motto || '')}"><button class="small primary" id="mottobtn">Set motto</button></div>`);
      else h += '<p class="note">The Mayor chooses the crest and motto.</p>';
      return h;
    }
    if (key === 'land') {
      const P = E.protectInfo(s), steady = E.steadyDefence(s), tw = E.towerLv(s), fromDef = Math.floor(steady / C.PROTECT.per);
      const ring1 = E.neighbors(0, 0).filter(([a, b]) => s.tiles[E.key(a, b)]).length;
      let h = head('🛡️', `Protected land · ${P.set.size - 1} hexes`, `out to ${P.reach} rings from the village`);
      h += `<p class="note">The golden line on the map. Inside it: <b>no ambushes</b>.</p>`;
      h += fold('la-what', '🛡️', 'What protection does', '4 things', `<div class="tphelp"><div>🚫 No ambushes, not even hungry winter beasts.</div><div>🐺 Lairs are kept down to ${C.PROTECT.lairCap}.</div><div>🧑‍🌾 Helpers can work there, even outside the safe lands.</div><div>🛤️ Roads can be built.</div></div>`);
      h += fold('la-count', '🔢', 'How many hexes', (P.set.size - 1) + ' now', `${row('The first ring, always', ring1)}${row(`Steady defence ${steady} ÷ ${C.PROTECT.per}`, '+' + fromDef)}${row(`Watchtower level ${tw} × ${C.PROTECT.towerTiles}`, '+' + tw * C.PROTECT.towerTiles)}${row('Patrols this season', '+' + (v.patrol || 0))}${P.unused ? row('Not used (nothing left in reach)', P.unused, 'mute') : ''}<p class="note">Steady defence is villagers, walls and paid guards: not who happens to be home, so the land does not shrink when people go out.</p>`);
      h += fold('la-which', '📍', 'Which hexes', s.mayor ? 'the Mayor picks' : 'grows by itself', `<p>${s.mayor ? `<b style="color:${s.players[s.mayor].color}">${esc(s.players[s.mayor].name)}</b>, the Mayor, picks them: tap a hex on the map to protect it or leave it out.${s.mayor === me ? ' <b>That is you.</b>' : ''}` : 'There is no Mayor, so the land grows by itself.'} Hexes left over go to the busiest spots next to the protected land, inner rings first. It always stays in one piece around the village.</p>`);
      h += fold('la-grow', '📈', 'Grow it', 'patrol, watchtower, walls', `<div class="tphelp"><div>🧭 <b>Patrol</b> (Town): +1 hex this season, +2 for soldiers.</div><div>🗼 <b>Watchtower</b>: each level +${C.PROTECT.towerTiles} hexes and one ring more reach.</div><div>🪵 <b>Walls and people</b>: palisade, garrison and a bigger village raise steady defence.</div></div>`);
      h += fold('la-around', '🛤️', 'Roads and frontier', '', `<div class="tphelp"><div>🛤️ <b>Roads</b>: lay stones on a protected hex (${C.ROAD.stone} stone a shift) until it is done: moving there costs 1 AP less.</div><div>⚔️ <b>Frontier bounties</b>: lairs just outside the line pay +${C.PROTECT.borderBounty} bread and extra renown when cleared.</div></div>`);
      h += `<p class="btns">${vgoBtn('town', 'Patrol ›', 'small primary')}</p>`;
      return h;
    }
    if (key === 'hall') {
      let h = head(BICON.town_hall, `Town hall · ${E.eraName(s)}`, next ? 'Next: ' + next.name : 'Fully grown');
      h += fold('ha-why', '❓', 'What the town hall does', '', '<p>It sets how big the village is: each level opens new buildings, more building plots and new parts of the game, and makes raids stronger.</p>');
      if (next) {
        const upg = v.projects.find((x) => x.b === 'town_hall');
        h += `<h3>To become a ${next.name.toLowerCase()}</h3>${row('People', `${v.pop}/${next.pop}`, v.pop >= next.pop ? 'ok' : '')}`;
        h += upg ? row("Building it", `work ${Math.floor(upg.work)}/${upg.workNeed}`) : row('Then', esc(E.fmtItems(next.cost)) + ' + ' + next.work + ' work');
        h += `<p class="note"><b>Opens:</b> ${esc(next.opens)}</p>`;
      }
      h += `<div class="eras">${C.ERAS.map((x, i) => `<div class="eraq${i === era ? ' on' : i < era ? ' done' : ''}"><b>${x.name}</b><small>${i ? x.pop + ' people' : 'start'}</small></div>`).join('')}</div>`;
      h += `<p class="btns">${vgoBtn('build', 'Build ›', 'small primary')}</p>`;
      return h;
    }
    // stockpile
    const items = Object.entries(v.stock).filter(([, n]) => n > 0).sort((a, b) => b[1] - a[1]);
    const need = Math.ceil(v.pop / C.WINTER_FIREWOOD_PER);
    let h = head('📦', 'Village stockpile', items.length + ' kinds of goods');
    h += fold('st-why', '❓', 'What the stockpile is for', '', `<p>Gifts, auction taxes and fines land here. It goes into village buildings, and in winter the hearths burn ${need} firewood from it each season (1 per ${C.WINTER_FIREWOOD_PER} people). Every missing log costs 2 food.</p>`);
    h += row('🔥 Firewood for a winter season', `${v.stock.firewood || 0}/${need}`, (v.stock.firewood || 0) >= need ? 'ok' : 'bad');
    if (E.coinsOn(s)) h += row('Treasury', (s.treasury || 0) + ' coins');
    h += items.length ? fold('st-items', '📦', 'In the stockpile', items.length + ' kinds', items.map(([k, n]) => row(ilink(k), n)).join('')) : '<p class="note">Empty.</p>';
    h += `<p class="btns">${vgoBtn('storage', 'Give goods ›', 'small primary')}</p>`;
    return h;
  }
  function vQuests(s, p) {
    const all = [...(p.starter_q ? [p.starter_q] : []), ...p.quests], ready = all.filter((q) => E.questProgress(s, p, q) >= q.n).length;
    const open = s.board.filter((x) => !p.questsDone[x.id] && !p.quests.some((y) => y.id === x.id)).length;
    let h = tileRow([
      { icon: '📋', label: 'Quests', value: `${p.quests.length}<small>/${C.MAX_ACTIVE_QUESTS}</small>`, pct: p.quests.length / C.MAX_ACTIVE_QUESTS * 100, sub: p.quests.length >= C.MAX_ACTIVE_QUESTS ? 'full: finish one first' : 'room for ' + (C.MAX_ACTIVE_QUESTS - p.quests.length) + ' more', attr: 'data-help="quests"' },
      { icon: '✅', label: 'Ready', value: ready, sub: ready ? 'hand in for the reward' : 'nothing to hand in', tone: ready ? 'good' : '' },
      { icon: '📌', label: 'Board', value: open, sub: 'new ones each season' }
    ]);
    if (p.starter_q) h += shead('🧓', "Elder Maren's task") + questRow(s, p, p.starter_q, 'starter');
    h += shead('📋', `Your quests · ${p.quests.length}/${C.MAX_ACTIVE_QUESTS}`) + (p.quests.length ? p.quests.map((x) => questRow(s, p, x, 'mine')).join('') : '<p class="note">None. Take one from the board below.</p>');
    h += shead('📌', 'Quest board') + s.board.filter((x) => !p.questsDone[x.id] && !p.quests.some((y) => y.id === x.id)).map((x) => questRow(s, p, x, 'board')).join('');
    return h;
  }
  const buildQty = {};
  function projectBox(s, p, v, pr, here) {
    const era = E.era(s), B = pr.b === 'town_hall' ? { name: 'Town hall → ' + (C.ERAS[era + 1] || {}).name } : C.BUILDINGS[pr.b];
      let mats = '';
      for (const [it, n] of Object.entries(pr.need)) {
        const have = pr.have[it] || 0, still = n - have, key = pr.id + '|' + it;
        if (still <= 0) { mats += `<div class="brow done"><div class="grow">${ilink(it)} <small>${n}/${n}</small></div><small class="ok">✓ all in</small></div>`; continue; }
        const q = Math.max(1, Math.min(buildQty[key] || still, still));
        const src = [['bag', 'Bag', p.inv[it] || 0], ['storage', 'Storage', p.storage[it] || 0], ...(!pr.owner ? [['stock', 'Stockpile', v.stock[it] || 0]] : [])];
        const pay = !pr.owner ? E.commissionFor(it, q) : 0;
        mats += `<div class="brow"><div class="grow">${ilink(it)} <small>${have}/${n} · ${still} to go${pay ? ` · <span class="ok">village pays ~${pay} bread for ${q}</span>` : ''}</small><span class="bbar"><i style="width:${Math.round(have / n * 100)}%"></i></span></div>
          <div class="bctl"><span class="step"><button data-bq="${key}|-1|${still}" aria-label="Fewer"${q <= 1 ? ' disabled' : ''}>−</button><span class="sv">${q}</span><button data-bq="${key}|1|${still}" aria-label="More"${q >= still ? ' disabled' : ''}>+</button></span>
          ${src.map(([from, label, hv]) => btn({ type: 'contribute', project: pr.id, item: it, n: q, ...(from === 'bag' ? {} : { from }) }, `${label} <small>${hv}</small>`, { dis: !here || !hv, title: hv && hv < q ? 'Gives the ' + hv + ' you have' : '' })).join('')}</div></div>`;
      }
      const cap = E.workCap(pr), share = Math.round(E.matShare(pr) * 100), capped = pr.work >= cap && pr.work < pr.workNeed;
      return `<div class="box"><div class="act flat"><div class="grow"><b>${pr.b === 'station' ? 'Your ' + C.STATIONS[pr.st].name.toLowerCase() : pr.owner ? '🏠 Your house' : (BICON[pr.b] || '🏗️') + ' ' + B.name}</b><small>work ${pr.work}/${pr.workNeed} · materials ${share}%</small>${capped ? '<small class="bad">Bring materials first: work can only keep up with what is delivered.</small>' : ''}<span class="bbar two"><i style="width:${share}%"></i><b style="width:${Math.round(pr.work / pr.workNeed * 100)}%"></b></span></div><div class="btns">${btn({ type: 'work', project: pr.id }, 'Work · 3', { cls: 'small primary', dis: !here || pr.work >= cap || p.ap < 3 })}${rep({ type: 'work', project: pr.id }, !here || pr.work >= pr.workNeed)}</div></div>${mats}</div>`;
  }
  function vBuild(s, p, v, here) {
    const S0 = E.seasonDef(s), share0 = E.harvestShare(s, p);
    let h = tileRow([
      { icon: '🧱', label: 'Plots', value: `${E.plotsUsed(s)}<small>/${E.plotsTotal(s)}</small>`, pct: E.plotsUsed(s) / E.plotsTotal(s) * 100, sub: 'more come with people and the town hall', attr: 'data-help="build"' },
      { icon: '🌾', label: 'Fields', value: S0.fields ? `${Math.floor(v.fieldsWork)}<small>/${E.fieldsCap(s)}</small>` : 'Frozen', pct: S0.fields ? v.fieldsWork / Math.max(1, E.fieldsCap(s)) * 100 : null, sub: S0.fields ? 'shifts worked this year' : 'open again in spring', attr: 'data-help="fields"' },
      { icon: '🧺', label: 'Harvest', value: share0, sub: share0 ? 'food at the autumn harvest' : 'work the fields to earn some', tone: share0 ? 'good' : '' }
    ]);
    // town hall
    const era = E.era(s), next = C.ERAS[era + 1], upg = v.projects.find((x) => x.b === 'town_hall');
    h += `<div class="era"><div class="grow"><small>Town hall</small><b>${C.ERAS[era].name}</b><span>${next ? `Next: <b>${next.name}</b> · needs ${next.pop} people (have ${v.pop}) · ${esc(E.fmtItems(next.cost))} + ${next.work} work` : 'Fully grown.'}</span>${next ? `<span class="mute">Opens: ${esc(next.opens)} Raids grow stronger.</span>` : ''}</div>${next && !upg ? btn({ type: 'startProject', b: 'town_hall' }, 'Upgrade', { cls: 'small primary', dis: !here || v.pop < next.pop, title: v.pop < next.pop ? 'Not enough people yet' : '' }) : ''}</div>`;
    if (!v.projects.some((x) => !x.owner)) h += '<p class="note">No village building under construction.</p>';
    const mineP = v.projects.filter((x) => x.owner === me);
    if (mineP.length) h += `<p class="note">Your ${mineP.some((x) => x.b === 'house') ? 'house' : 'workstation'} build is under <button class="link" data-vgo="home">Home</button>.</p>`;
    for (const pr of v.projects.filter((x) => !x.owner)) h += projectBox(s, p, v, pr, here);
    const S = E.seasonDef(s), fcap = E.fieldsCap(s);
    h += shead('🌾', 'Fields', ' ' + help('fields')) + card('Work the fields', S.fields ? `This year ${v.fieldsWork}/${fcap} · each point = ${E.FOOD_PER_FIELD_WORK} food at harvest` : 'Frozen until spring', btn({ type: 'fields' }, 'Work · 3', { cls: 'small primary', dis: !here || !S.fields || p.ap < 3 || v.fieldsWork >= fcap }) + rep({ type: 'fields' }, !here), S.fields ? '' : 'faded', '🧑‍🌾');
    const share = E.harvestShare(s, p), keep = p.harvestKeep || 0;
    h += `<div class="box"><div class="act flat"><div class="grow"><b>Your harvest share: ${share} food</b><small>${share ? 'Comes in at the end of autumn. Kept food arrives as wheat in your storage; given food feeds the village and earns renown.' : 'Work the fields to earn a share of the autumn harvest.'}</small></div></div><div class="filters">${[[0, 'Give all to village'], [0.5, 'Keep half'], [1, 'Keep all']].map(([k, n]) => btn({ type: 'harvestChoice', keep: k }, n, { cls: 'fbtn' + (keep === k ? ' on' : '') })).join('')}</div></div>`;
    if (E.canTrain(s, p)) h += shead('🎯', E.built(s, 'garrison') ? 'Garrison' : 'Training dummy') + E.TRAIN_SKILLS.map((k) => card('Train ' + C.SKILLS[k].name.toLowerCase(), 'level ' + E.lvl(p, k) + ' · 30 XP' + (E.built(s, 'garrison') ? '' : ' · 1 firewood (you have ' + E.firewood(p) + ')'), btn({ type: 'train', skill: k }, 'Train · 3', { dis: !here || p.ap < 3 }) + rep({ type: 'train', skill: k }, !here), '', SKEMO[k])).join('');
    let nb = '', locked = '';
    for (const [id, B] of Object.entries(C.BUILDINGS)) {
      if (!B.cost) continue;
      const lv = v.buildings[id] || 0;
      if (id === 'house' || lv >= (B.levels || 1) || v.projects.some((x) => x.b === id)) continue;
      const needEra = C.BUILDING_ERA[id] || 0;
      if (needEra > era) { locked += `<div class="row faded"><span class="grow">${B.name}</span><small>needs a ${C.ERAS[needEra].name}</small></div>`; continue; }
      nb += card(`<span aria-hidden="true">${BICON[id] || '🏠'}</span> ` + B.name + (B.levels ? ' (level ' + (lv + 1) + ')' : ''), `${B.desc} <br>Needs ${esc(E.fmtItems(B.cost))} + ${B.work} work`, btn({ type: 'startProject', b: id }, 'Start', { dis: !here }));
    }
    h += sec('v-new', 'Start a new building', `${E.plotsUsed(s)}/${E.plotsTotal(s)} plots used`, (nb || '<p class="note">Nothing new to build yet.</p>') + (locked ? '<h3>Later</h3>' + locked : ''));
    return h;
  }

  // ----- Home: your house, its workstations, and other people's homes -----
  let homeTab = ls.get('hexhaven.htab') || 'mine';
  function vHome(s, p, v, here) {
    let h = `<div class="filters seg">${[['mine', 'My home'], ['visit', 'Visiting']].map(([id, n]) => `<button class="${homeTab === id ? 'on' : ''}" data-htab="${id}">${n}</button>`).join('')}</div>`;
    if (homeTab === 'visit') return h + homeVisit(s, p);
    const era = E.era(s), B = C.BUILDINGS.house, proj = v.projects.find((x) => x.b === 'house' && x.owner === me);
    if (!p.house) {
      h += `<div class="homehero"><div class="hh-ico" aria-hidden="true">⌂</div><div><h2>${proj ? 'Your house is going up' : 'You have no house yet'}</h2><p>You sleep in a lean-to by the hall. A house of your own changes that.</p></div></div>`;
      h += `<div class="homeperks">${homePerks(p, false)}</div>`;
      if (proj) h += projectBox(s, p, v, proj, here);
      else h += card('Build your house', `Needs ${esc(E.fmtItems(B.cost))} + ${B.work} work, and <b class="${p.renown >= C.RENOWN.house ? 'ok' : 'bad'}">${C.RENOWN.house} renown</b> (you have ${Math.floor(p.renown)}): the village grants land to people it knows. Bring the materials (from your bag or storage), then put in work shifts.`, btn({ type: 'startProject', b: 'house' }, 'Start building', { cls: 'small primary', dis: !here || p.renown < C.RENOWN.house, title: here ? '' : 'You must be in the village' }));
      h += `<h3>Workstations ${help('stations')}</h3><p class="note">Add-ons for your trade that go inside your house. Build the house first.</p>` + homeStations(s, p, v, here, era, true);
      return h;
    }
    h += `<div class="homehero built"><div class="hh-ico" aria-hidden="true">⌂</div><div><h2>Your house</h2><p>Your own roof in Hexhaven. More will come to it: rooms, furniture, guests.</p></div></div>`;
    h += `<div class="homeperks">${homePerks(p, true)}</div>`;
    const sp = v.projects.filter((x) => x.b === 'station' && x.owner === me);
    if (sp.length) h += '<h3>Being built</h3>' + sp.map((pr) => projectBox(s, p, v, pr, here)).join('');
    h += shead('🐾', 'Animals') + Object.entries(C.ANIMALS).map(([k, K]) => {
      const n = (p.pens || {})[k], has = n >= 0, feed = has ? Math.ceil(n * K.eat) : 0, wheat = (p.storage.wheat || 0) + (p.inv.wheat || 0);
      if (!has) return card(K.pen, `Costs ${esc(E.fmtItems(K.cost))}. Comes with ${K.start} ${K.name.toLowerCase()}. They eat wheat from your storage and give ${Object.keys(K.make).map((x) => C.ITEMS[x].name.toLowerCase()).join(', ')} every season.`, btn({ type: 'buildPen', kind: k }, 'Build', { cls: 'small primary', dis: !here }), 'quiet', K.icon);
      return card(`${K.pen} · ${n}/${K.cap} ${K.name.toLowerCase()}`, `Eats <b class="${wheat >= feed ? 'ok' : 'bad'}">${feed} wheat</b> a season (you have ${wheat}) · gives about ${Object.entries(K.make).map(([x, per]) => Math.round(n * per * 10) / 10 + ' ' + C.ITEMS[x].name.toLowerCase()).join(', ')}${n < K.cap ? ' · may breed' : ' · full'}`, btn({ type: 'slaughter', kind: k }, 'Butcher one', { dis: !here || n <= 1, title: 'Gives ' + E.fmtItems(K.meat) }), wheat >= feed ? '' : 'faded', K.icon);
    }).join('');
    const nHave = Object.keys(p.stations || {}).length;
    h += `<h3>Workstations · ${nHave} built ${help('stations')}</h3><p class="note">Add-ons for your trade: more yield, bonus items, more XP. Some burn firewood: ${ilink('firewood')} at home ${p.storage.firewood || 0} in storage, ${p.inv.firewood || 0} in your bag.</p>` + homeStations(s, p, v, here, era, false);
    return h;
  }
  function homePerks(p, has) {
    const rows = [
      ['Storage', has ? E.weight(p.storage) + '/' + E.storageCap(p) : C.SHACK_STORAGE + ' → ' + C.HOUSE_STORAGE],
      ['Healing each season', has ? 'full' : '25% → full'],
      ['Helpers', has ? C.HIRE.limitHouse + ' at once' : C.HIRE.limitNoHouse + ' → ' + C.HIRE.limitHouse],
      ['Winter chill', has ? Math.round(C.CHILL_CHANCE.house * 100) + '% chance' : Math.round(C.CHILL_CHANCE.village * 100) + '% → ' + Math.round(C.CHILL_CHANCE.house * 100) + '%'],
      ['Workstations', has ? 'build them below' : 'unlocked']
    ];
    return rows.map(([k, v]) => `<div class="hperk"><small>${k}</small><b>${v}</b></div>`).join('');
  }
  function homeStations(s, p, v, here, era, locked) {
    const mine = Object.entries(C.STATIONS).filter(([id]) => E.canStation(p, id));
    if (!mine.length) return '<p class="note">Workstations belong to a trade. Your class has none yet.</p>';
    let ws = '';
    for (const [id, T] of mine) {
      const has = (p.stations || {})[id] !== undefined, building = v.projects.some((x) => x.b === 'station' && x.st === id && x.owner === me);
      const sub = `${esc(T.desc)}${has || building ? '' : '<br>Needs ' + esc(E.fmtItems(T.cost)) + ' + ' + T.work + ' work'}`;
      let act;
      if (has) act = E.isPassive(id) ? ((p.lit || {})[id] ? '<small class="ok">✓ lit</small>' : '<small class="bad">cold: no firewood</small>') : '<small class="ok">✓ built</small>';
      else if (building) act = '<small class="mute">being built</small>';
      else if (T.era > era) act = `<small class="mute">needs a ${C.ERAS[T.era].name}</small>`;
      else act = btn({ type: 'buildStation', st: id }, 'Start', { dis: !here || !p.house, title: !p.house ? 'Build your house first' : '' });
      ws += card(T.name + ` <small class="mute">· ${C.CLASSES[T.cls].name}</small>`, sub, act, has ? 'quiet' : locked ? 'faded' : '');
    }
    return ws;
  }
  function homeVisit(s, p) {
    const people = s.order.map((id) => s.players[id]);
    const row = (o) => {
      const proj = s.village.projects.find((x) => x.b === 'house' && x.owner === o.id), n = Object.keys(o.stations || {}).length;
      const status = o.house ? 'Has a house' + (n ? ' · ' + n + ' workstation' + (n > 1 ? 's' : '') : '') : proj ? 'Building a house · ' + Math.round(E.matShare(proj) * 100) + '% of materials' : 'No house yet';
      return `<div class="person"><span class="twav sm" style="--pc:${o.color}">${esc(o.name[0].toUpperCase())}</span><div class="grow"><b style="color:${o.color}">${esc(o.name)}</b>${o.id === me ? ' <span class="tag">you</span>' : ''}${o.ai ? ' <span class="tag">AI</span>' : ''}<small>${status}</small></div>${o.id !== me ? `<button class="small${o.house ? ' primary' : ''}" data-hpop="visit:${o.id}">Visit</button>` : ''}</div>`;
    };
    const withH = people.filter((o) => o.house), rest = people.filter((o) => !o.house);
    return `<p class="note">Drop by: see how others live, leave a gift, or borrow a workstation of your trade.</p>
      <h3>Homes · ${withH.length}</h3><div class="people">${withH.map(row).join('') || '<p class="note">Nobody has built a house yet.</p>'}</div>
      ${rest.length ? `<h3>Still without a house · ${rest.length}</h3><div class="people">${rest.map(row).join('')}</div>` : ''}`;
  }

  // ----- Market: buy, sell, auction -----
  let marketMode = 'buy', marketCat = 'all', marketQ = '', payWith = null;
  // Market: pick what you pay with (chips), then each item has an amount and one Buy (or Sell) button
  // that shows the full price. Items are grouped by kind; unaffordable ones say what is missing.
  const mQty = {};
  function vTrade(s, p, v, here) {
    const coins = E.coins(p), coinsOn = E.coinsOn(s);
    if (!coinsOn && marketMode === 'sell') marketMode = 'buy';
    const goods = E.payGoods(p).sort((a, b) => (p.inv[b] * C.VALUES[b]) - (p.inv[a] * C.VALUES[a]));
    if (coinsOn && !payWith) payWith = 'coin';
    if (payWith !== 'coin' && !goods.includes(payWith)) payWith = coinsOn ? 'coin' : goods[0] || null;
    const fmt = (x) => (x < 10 ? Math.round(x * 10) / 10 : Math.round(x));
    let h = `<div class="mhead"><div class="filters seg">${[['buy', coinsOn ? 'Buy' : 'Barter'], ...(coinsOn ? [['sell', 'Sell']] : []), ['auction', 'Auction house']].map(([id, n]) => `<button class="${marketMode === id ? 'on' : ''}" data-mmode="${id}">${n}</button>`).join('')}</div>${help('market')}</div>`;
    if (!here) h += '<p class="note bad">You are away from the village: you can look, but buying and selling happen at the market.</p>';
    if (E.isMerchant(p) && marketMode === 'buy') h += `<p class="note">Merchant: you pay ${Math.round(C.MERCHANT_MARKET_DISCOUNT * 100)}% less, and only you can buy caravan rares.</p>`;
    if (marketMode === 'auction') return h + auctionHtml(s, p, here);
    if (marketMode === 'buy') {
      h += `<button class="paypick" data-paypop="1"${!goods.length && !coinsOn ? ' disabled' : ''}><span class="mute">Pay with</span><b>${payWith === 'coin' ? ico('coin', 16) + ' Coins' : payWith ? esc(C.ITEMS[payWith].name) : 'nothing'}</b><span class="pcount">${payWith === 'coin' ? coins : payWith ? p.inv[payWith] : 0} in bag</span><span class="pchange">Change ▾</span></button>`;
      if (!goods.length && !coinsOn) h += '<p class="note">You have nothing to pay with in your bag. Gather wood, stone, food or herbs, or take goods out of storage.</p>';
    } else h += `<div class="paychips"><span class="mute">You have</span><span class="pchip on">${ico('coin', 16)} ${coins}</span></div>`;
    const cats = [['all', 'All'], ['food', 'Food'], ['tools', 'Tools'], ['materials', 'Materials'], ['gear', 'Gear'], ['other', 'Other']];
    let keys;
    if (marketMode === 'buy') keys = Object.keys(C.ITEMS).filter((k) => E.marketSells(s, k, p) && (!C.ITEMS[k].scroll || E.hasProfession(p, C.RECIPES.find((R) => R.id === C.ITEMS[k].scroll))));
    else keys = Object.keys(p.inv).filter((k) => C.VALUES[k] && k !== 'coin');
    const counts = {}; for (const k of keys) counts[itemCat(k)] = (counts[itemCat(k)] || 0) + 1;
    h += `<input id="mq" type="search" placeholder="Search ${marketMode === 'sell' ? 'your bag' : 'the market'}…" value="${esc(marketQ)}" autocomplete="off" style="width:100%;margin:4px 0 6px">`;
    h += `<div class="filters wrap">${cats.filter(([id]) => id === 'all' || counts[id]).map(([id, n]) => `<button class="fbtn${marketCat === id ? ' on' : ''}" data-mcat="${id}">${n}${id !== 'all' ? ' <small>' + counts[id] + '</small>' : ''}</button>`).join('')}</div><div id="mlist">`;
    const q = marketQ.trim().toLowerCase();
    keys = keys.filter((k) => (marketCat === 'all' || itemCat(k) === marketCat) && (!q || C.ITEMS[k].name.toLowerCase().includes(q)));
    const catOrder = cats.map(([id]) => id);
    keys.sort((a, b) => catOrder.indexOf(itemCat(a)) - catOrder.indexOf(itemCat(b)) || C.ITEMS[a].name.localeCompare(C.ITEMS[b].name));
    if (!keys.length) h += `<p class="note">${marketMode === 'sell' ? 'Nothing in your bag the market wants.' : 'Nothing matches.'}</p>`;
    let lastCat = null;
    for (const k of keys) {
      if (marketCat === 'all' && !q && itemCat(k) !== lastCat) { lastCat = itemCat(k); h += `<div class="mcat">${cats.find(([id]) => id === lastCat)[1]}</div>`; }
      const arrow = k === 'crude_arrow', lot = arrow ? 10 : 1;
      if (marketMode === 'buy') {
        const stock = Math.floor(s.mstock[k] !== undefined ? s.mstock[k] : (C.ITEMS[k].scroll ? 3 : 0));
        const capN = arrow ? C.MARKET.buyCap * 10 : C.MARKET.buyCap, left = capN - ((p.mbuy || {})[k] || 0);
        const maxN = Math.max(0, Math.min(stock, left)), n = Math.max(lot, Math.min(mQty[k] || lot, Math.max(lot, maxN)));
        const val = maxN >= n ? E.marketQuote(s, k, n, 'buy', p) : null;
        const known = C.ITEMS[k].scroll && E.knowsRecipe(p, C.RECIPES.find((R) => R.id === C.ITEMS[k].scroll));
        let cost = null, haveP = 0, label = '–';
        if (val !== null && payWith) { if (payWith === 'coin') { cost = val; haveP = coins; label = val + ' ' + 'coins'; } else if (payWith !== k) { cost = E.barterQty(s, payWith, val); haveP = p.inv[payWith] || 0; label = cost + ' ' + C.ITEMS[payWith].name.toLowerCase(); } }
        // the exact price of one lot, worked out the same way as the Buy button (pay goods the market is flush with count for less)
        const one = stock >= lot ? E.marketQuote(s, k, lot, 'buy', p) : null;
        const each = one === null || !payWith || payWith === k ? '' : lot + ' for ' + (payWith === 'coin' ? one + 'c' : E.barterQty(s, payWith, one) + ' ' + C.ITEMS[payWith].name.toLowerCase());
        const payName = payWith && payWith !== 'coin' ? C.ITEMS[payWith].name.toLowerCase() : 'coins';
        const why = !maxN ? (stock < lot ? 'sold out' : 'bought the most you can this season') : cost === null ? (payWith === k ? 'pick something else to pay with' : '') : haveP < cost ? (n > lot ? n + ' cost ' : '') + cost + ' ' + payName + ', you have ' + haveP : '';
        h += `<div class="mrow${!maxN ? ' faded' : ''}"><div class="grow"><span>${ilink(k)}${known ? ' <span class="tag">known</span>' : ''}${C.CARAVAN[k] ? ' <span class="tag">caravan</span>' : ''}${C.GROWS[k] ? (E.inSeason(s, k) ? ' <span class="tag good" title="Picked this season: plenty about, prices fall">in season</span>' : ' <span class="tag warn" title="Not picked this season: stock runs low, prices rise">out of season</span>') : ''}</span><small>${stock} in stock${(p.inv[k] || p.storage[k]) ? ' · you have ' + ((p.inv[k] || 0) + (p.storage[k] || 0)) : ''}${each ? ' · ' + each : ''}${left < capN && maxN ? ' · ' + left + ' more this season' : ''}</small>${why ? `<small class="bad">${why}</small>` : ''}</div>
          <div class="mbuy">${maxN > lot ? `<span class="step"><button data-mqty="${k}|-${lot}" aria-label="Fewer"${n <= lot ? ' disabled' : ''}>−</button><span class="sv">${n}</span><button data-mqty="${k}|${lot}" aria-label="More"${n + lot > maxN ? ' disabled' : ''}>+</button></span>` : ''}${btn({ type: 'marketBuy', item: k, n, payWith }, (maxN > lot ? 'Buy' : 'Buy ' + n) + ' · ' + label, { cls: 'small primary', dis: !here || !!why || cost === null })}</div></div>`;
      } else {
        const have = p.inv[k], capN = arrow ? C.MARKET.sellCap * 10 : C.MARKET.sellCap, left = capN - ((p.msell || {})[k] || 0);
        const maxN = Math.min(have, left), n = Math.max(1, Math.min(mQty[k] || maxN, maxN));
        const val = maxN > 0 ? E.marketQuote(s, k, n, 'sell') : null;
        h += `<div class="mrow${maxN < 1 ? ' faded' : ''}"><div class="grow"><span>${ilink(k)} <span class="qty">×${have}</span></span><small>about ${fmt(E.unitPrice(s, k, 'sell'))}c each${left < capN ? ' · ' + Math.max(0, left) + ' more this season' : ''}</small></div>
          <div class="mbuy">${maxN > 1 ? `<span class="step"><button data-mqty="${k}|-1" aria-label="Fewer"${n <= 1 ? ' disabled' : ''}>−</button><span class="sv">${n}</span><button data-mqty="${k}|1" aria-label="More"${n >= maxN ? ' disabled' : ''}>+</button></span>` : ''}${btn({ type: 'marketSell', item: k, n }, 'Sell · ' + (val || 0) + 'c', { cls: 'small primary', dis: !here || maxN < 1 })}</div></div>`;
      }
    }
    h += '</div>';
    return h;
  }
  function auctionHtml(s, p, here) {
    let h = '';
    if (!E.built(s, 'auction_house')) return '<p class="note">The auction house is not built yet. It needs a Village (town hall level 2).</p>';
    const Ls = s.market.listings, mine = Ls.filter((L) => L.seller === me), others = Ls.filter((L) => L.seller !== me);
    const have = (k) => p.storage[k] || 0;
    h += `<p class="note">Uses your village storage only. Your tax: ${Math.round(E.auctionTax(p, s) * 1000) / 10}%. ${help('auction')}</p>`;
    if (!others.length) h += '<p class="note">Nobody is selling anything yet.</p>';
    for (const L of others.sort((x, y) => C.ITEMS[x.item].name.localeCompare(C.ITEMS[y.item].name))) {
      const lots = Math.floor(E.listingStock(s, L) / L.per), seller = s.players[L.seller];
      const afford = Math.min(lots, Math.floor(have(L.price.item) / L.price.n));
      h += card(`${L.per} ${ilink(L.item)} for ${L.price.n} ${ilink(L.price.item)}`, `from <span style="color:${seller ? seller.color : 'inherit'}">${esc(seller ? seller.name : '?')}</span> · ${lots ? lots + ' in stock' : 'sold out'} · you have ${have(L.price.item)} in storage`, btn({ type: 'buy', id: L.id, lots: 1 }, 'Buy 1', { dis: !here || afford < 1 }) + (afford > 1 ? btn({ type: 'buy', id: L.id, lots: afford }, 'Buy ' + afford) : ''), lots ? '' : 'faded');
    }
    // you list from storage: show what is there (with counts), and price in coins or everyday goods
    const sellable = Object.keys(p.storage).filter((k) => p.storage[k] > 0 && C.VALUES[k]).sort((x, y) => C.ITEMS[x].name.localeCompare(C.ITEMS[y].name));
    const opt = (ks, sel, cnt) => ks.map((k) => `<option value="${k}"${k === sel ? ' selected' : ''}>${esc(C.ITEMS[k].name)}${cnt ? ' (' + cnt(k) + ')' : ''}</option>`).join('');
    const payOpts = [...(E.coinsOn(s) ? ['coin'] : []), ...Object.keys(C.ITEMS).filter((k) => k !== 'coin' && C.VALUES[k] && !C.ITEMS[k].tool && !C.ITEMS[k].slot && !C.ITEMS[k].scroll && !C.ITEMS[k].broken).sort((x, y) => C.ITEMS[x].name.localeCompare(C.ITEMS[y].name))];
    let sell = mine.map((L) => card(`${L.per} ${itemName(L.item)} for ${L.price.n} ${itemName(L.price.item)}`, Math.floor(E.listingStock(s, L) / L.per) + ' in your storage', btn({ type: 'unlist', id: L.id }, 'Remove'))).join('');
    sell += !sellable.length ? '<p class="note">Your storage is empty. Store goods first (Village › Storage): listings sell from storage.</p>' : `<div class="form"><label><span>Sell</span><select id="lsItem">${opt(sellable, null, (k) => p.storage[k])}</select></label>
      <label><span>Per lot</span><input id="lsPer" type="number" min="1" value="1"></label>
      <label><span>Price</span><input id="lsN" type="number" min="1" value="1"></label>
      <label><span>Paid in</span><select id="lsPrice">${opt(payOpts, E.coinsOn(s) ? 'coin' : 'bread')}</select></label>
      <button class="small primary" id="listbtn"${here ? '' : ' disabled'}>List it</button></div>`;
    h += sec('v-sell', 'Your offers', mine.length + ' listed', sell);
    return h;
  }

  // ----- Council: Mayor, laws, trials, licences -----
  function vCouncil(s, p, v, here) {
    let h = '';
    if (p.banished) h += `<div class="alert">You are banished. You cannot enter the village or vote until the council pardons you.</div>`;
    if (!E.councilOpen(s)) return h + `<p class="lead">The council meets once Hexhaven is a <b>${C.ERAS[C.COUNCIL_ERA].name}</b>.</p><p class="note">Upgrade the town hall under Build. Trials and accusations already work.</p>` + trialsHtml(s, p);
    const mayor = s.players[s.mayor];
    h += tileRow([
      { icon: '👑', label: 'Mayor', value: mayor ? `<span style="color:${mayor.color}">${esc(mayor.name)}</span>` : 'None', sub: 'protects land, calls feasts, +1 vote', attr: 'data-help="council"' },
      { icon: E.coinsOn(s) ? '🪙' : '📦', label: 'Treasury', value: E.coinsOn(s) ? s.treasury : Object.values(v.stock).reduce((a, b) => a + b, 0), sub: E.coinsOn(s) ? 'coins' : 'goods in the stockpile', attr: 'data-hpop="vpop:stock"' },
      { icon: '📜', label: 'Laws', value: Object.keys(s.laws).length, sub: 'in force', attr: 'data-help="council"' },
      { icon: '🗳️', label: 'Your vote', value: '×' + E.voteWeight(s, me), sub: `from renown ${Math.floor(p.renown)}${s.mayor === me ? ', +1 as Mayor' : ''}${p.renown < C.RENOWN.proposeMin ? ' · ' + C.RENOWN.proposeMin + ' to propose' : ''}`, attr: 'data-hpop="top:renown"' }
    ], 'compact four');
    const cands = E.voters(s).map((id) => s.players[id]).filter((o) => o.campaign);
    h += shead('📣', 'Standing for Mayor') + (cands.length ? cands.map((o) => card(`<span style="color:${o.color}">${esc(o.name)}</span>${o.ai ? ' <span class="tag">AI</span>' : ''} <small class="mute">${E.renownTitle(o)}</small>`, `“${esc(o.campaign.text)}”`, o.id !== me ? `<button class="small${p.mayorVote === o.id ? '' : ' primary'}" data-vote="${o.id}"${p.mayorVote === o.id ? ' disabled' : ''}>${p.mayorVote === o.id ? '✓ Your vote' : 'Vote'}</button>` : '', o.id === me ? 'done' : '', '📣')).join('') : '<p class="note">Nobody is standing yet.</p>');
    h += p.campaign ? `<p class="btns">${btn({ type: 'campaign', text: '' }, 'Stand down')}</p>` : fold('co-stand', '📣', 'Stand for Mayor yourself', p.renown >= C.RENOWN.mayorMin ? 'say what you will do' : 'needs ' + C.RENOWN.mayorMin + ' renown', `<p class="note">AI villagers lean toward a real person who stands and has been busy for the village.</p><div class="form" style="grid-template-columns:1fr auto"><input id="campIn" maxlength="120" placeholder="e.g. Walls before winter, roads by spring"><button class="small primary" id="campbtn"${p.renown >= C.RENOWN.mayorMin ? '' : ' disabled'}>Stand</button></div>`);
    h += `<h3>Your vote for Mayor ${help('council')}</h3><div class="form" style="grid-template-columns:1fr auto"><select id="mayorpick"><option value="">— nobody —</option>${E.voters(s).map((id) => `<option value="${id}"${p.mayorVote === id ? ' selected' : ''}${s.players[id].renown < C.RENOWN.mayorMin ? ' disabled' : ''}>${esc(s.players[id].name)}${id === me ? ' (you)' : ''} · ${E.renownTitle(s.players[id])}${s.players[id].renown < C.RENOWN.mayorMin ? ' (needs ' + C.RENOWN.mayorMin + ' renown)' : ''}</option>`).join('')}</select><button class="small primary" id="mayorbtn">Cast vote</button></div><p class="note">Counted at the end of every winter. A majority can remove the Mayor sooner.</p>`;
    // proposals
    const props = s.proposals;
    h += `<h3>Open votes</h3>`;
    if (!props.length) h += '<p class="note">Nothing to vote on.</p>';
    for (const pr of props) {
      const t = E.tally(s, pr), mine = pr.votes[me];
      h += card(esc(E.proposalText(s, pr)), `by ${esc(s.players[pr.by] ? s.players[pr.by].name : '?')} · for ${t.yes}, against ${t.no}, needs more than ${t.total / 2}${mine !== undefined ? ' · you voted ' + (mine ? 'for' : 'against') : ''}`, btn({ type: 'vote', id: pr.id, yes: true }, 'For', { cls: mine === true ? 'small primary' : 'small' }) + btn({ type: 'vote', id: pr.id, yes: false }, 'Against', { cls: mine === false ? 'small primary' : 'small' }));
    }
    // laws
    h += `<h3>Laws</h3>`;
    for (const [id, L] of Object.entries(C.LAWS)) {
      const on = s.laws[id] !== undefined;
      h += card(`${L.name}${on ? ` <span class="tag big">${L.values ? s.laws[id] + L.unit : 'in force'}</span>` : ''}`, esc(L.desc) + (L.values && !on ? ` (now ${L.default}${L.unit})` : ''), (on ? btn({ type: 'propose', kind: 'repeal', law: id }, 'Propose repeal') : '') + (L.values ? `<select class="lawval" data-law="${id}">${L.values.map((x) => `<option value="${x}"${(on ? s.laws[id] : L.default) === x ? ' selected' : ''}>${x}${L.unit}</option>`).join('')}</select><button class="small" data-proposelaw="${id}">Propose</button>` : !on ? btn({ type: 'propose', kind: 'enact', law: id }, 'Propose') : ''));
    }
    if (s.mayor) h += `<p>${btn({ type: 'propose', kind: 'recall' }, 'Propose removing the Mayor')}</p>`;
    const banished = s.order.filter((id) => s.players[id].banished);
    if (banished.length) h += '<h3>Banished</h3>' + banished.map((id) => card(esc(s.players[id].name), 'cannot enter the village', btn({ type: 'propose', kind: 'pardon', target: id }, 'Propose pardon'))).join('');
    h += trialsHtml(s, p);
    // licences
    h += `<h3>Profession licences ${help('licences')}</h3>`;
    if (E.era(s) < C.LICENCE_ERA || !E.coinsOn(s)) h += `<p class="note">Sold for coins once Hexhaven is a ${C.ERAS[C.LICENCE_ERA].name} and its bank is open.</p>`;
    else {
      const cost = E.licenceCost(p), held = Object.keys(p.licences || {});
      if (held.length) h += `<p class="note">You hold: ${held.map((c) => C.CLASSES[c].name).join(', ')}.</p>`;
      h += Object.keys(C.PROFESSIONS).filter((c) => c !== p.cls && !held.includes(c)).map((c) => card(C.CLASSES[c].name, `makes ${C.PROFESSIONS[c].length} kinds of goods · ${cost} coins`, btn({ type: 'buyLicence', cls: c }, 'Buy', { dis: !here || E.coins(p) < cost }))).join('');
      h += `<p class="note">Each licence costs ${C.LICENCE_MULT}× the last. Fees go to the treasury.</p>`;
    }
    return h;
  }
  function trialsHtml(s, p) {
    let h = `<h3>Trials ${help('trials')}</h3>`;
    if (!s.trials.length) h += '<p class="note">No one stands accused.</p>';
    for (const t of s.trials) {
      const a = s.players[t.accused], by = s.players[t.accuser], mine = t.votes[me];
      let g = 0, ng = 0; for (const [pid, x] of Object.entries(t.votes)) { if (x) g += E.voteWeight(s, pid); else ng += E.voteWeight(s, pid); }
      h += `<div class="box"><b>${esc(a ? a.name : '?')}</b> accused by ${esc(by ? by.name : '?')}: “${esc(t.charge)}”<br><small class="mute">Asks for ${esc(C.PUNISHMENTS[t.punishment].toLowerCase())}${t.fine ? ' of ' + t.fine + (E.coinsOn(s) ? ' coins' : ' in value') : ''} · guilty ${g}, not guilty ${ng} · decided at season end</small>
        <p class="note">${t.defence ? 'Defence: “' + esc(t.defence) + '”' : 'No defence yet.'}</p>
        ${t.accused === me ? `<div class="form" style="grid-template-columns:1fr auto"><input id="defence" maxlength="400" placeholder="Your defence…" value="${esc(t.defence)}"><button class="small primary" id="defendbtn" data-id="${t.id}">Submit</button></div>` : `<div class="pills">${btn({ type: 'trialVote', id: t.id, guilty: true }, 'Guilty', { cls: mine === true ? 'small primary' : 'small', dis: p.banished })}${btn({ type: 'trialVote', id: t.id, guilty: false }, 'Not guilty', { cls: mine === false ? 'small primary' : 'small', dis: p.banished })}</div>`}</div>`;
    }
    // accuse form
    const known = s.crimes.filter((c) => c.victim === me || (c.witnesses || []).includes(me));
    const others = s.order.filter((id) => id !== me && !s.trials.some((t) => t.accused === id));
    if (others.length && !p.banished) h += sec('v-accuse', 'Accuse someone', 'bring a charge', `<div class="form" style="grid-template-columns:1fr 1fr">
        <label><span>Who</span><select id="acWho">${others.map((id) => `<option value="${id}">${esc(s.players[id].name)}</option>`).join('')}</select></label>
        <label><span>Ask for</span><select id="acPun">${Object.entries(C.PUNISHMENTS).map(([k, n]) => `<option value="${k}">${esc(n)}</option>`).join('')}</select></label>
        <label><span>${E.coinsOn(s) ? 'Fine (coins)' : 'Fine (value in goods)'}</span><input id="acFine" type="number" min="1" value="10"></label>
        <label><span>About</span><select id="acCrime"><option value="">— no specific crime —</option>${known.map((c) => `<option value="${c.id}">${esc(C.ITEMS[c.item].name)} from ${esc(s.players[c.victim] ? s.players[c.victim].name : '?')}'s ${esc(c.where)}${c.clue ? ' (' + esc(c.clue) + ')' : ''}</option>`).join('')}</select></label>
      </div><input id="acText" maxlength="200" placeholder="What did they do?" style="width:100%"><p><button class="small primary" id="accusebtn">Bring the charge</button></p>`);
    return h;
  }
  function vStorage(s, p, v, here) {
    const sw = E.weight(p.storage), sc = E.storageCap(p), bw = E.weight(p.inv), bc = E.carryCap(p);
    let h = tileRow([
      { icon: p.house ? '🏠' : '📦', label: 'Storage', value: `${Math.round(sw)}<small>/${sc}</small>`, pct: sw / sc * 100, tone: sw > sc * 0.9 ? 'bad' : sw > sc * 0.75 ? 'warn' : '', sub: p.house ? 'in your house' : 'a house holds ' + C.HOUSE_STORAGE, attr: 'data-help="storage"' },
      { icon: '🎒', label: 'Bag', value: `${Math.round(bw)}<small>/${bc}</small>`, pct: bw / bc * 100, tone: bw > bc ? 'bad' : '', sub: Object.keys(p.inv).length + ' kinds of goods', attr: 'data-hpop="top:bag"' },
      { icon: '🏘️', label: 'Stockpile', value: Object.values(v.stock).reduce((a, b) => a + (b > 0 ? b : 0), 0), sub: 'give goods below', attr: 'data-hpop="vpop:stock"' }
    ]);
    h += shead('📦', 'Bag and storage', ' ' + help('storage'));
    const plan = here ? storeAllPlan(p) : [];
    if (plan.length) h += `<div class="sbulk"><button class="primary small" data-storeall="1">Store all goods (${plan.reduce((t, [, n]) => t + n, 0)})</button><small class="mute">Keeps tools, gear, rations and 3 meals in your bag.</small></div>`;
    h += here ? stashRows(p.storage, p.inv, true) : '<p class="note">Travel home to use it.</p>';
    const give = Object.keys(p.inv);
    let g = give.length ? give.map((k) => `<div class="row"><div class="grow">${ilink(k)} ×${p.inv[k]}${C.ITEMS[k].villageFood ? ` <small>${C.ITEMS[k].villageFood} food each</small>` : ''}</div>${btn({ type: 'donate', item: k, n: p.inv[k] }, 'Give', { dis: !here })}</div>`).join('') : '<p class="note">Your bag is empty.</p>';
    g += `<p class="note">Stockpile: ${Object.keys(v.stock).length ? esc(E.fmtItems(v.stock)) : 'empty'}.</p>`;
    h += sec('v-give', 'Give to the village', 'food and materials', `<p class="note">${help('give')} Giving earns renown.</p>` + g);
    return h;
  }
  // ----- Helpers (hired hands) -----
  const ORDER_ICON = { gather: '⛏', craft: '⚒', build: '🧱', fields: '🌾', road: '🛤️', rest: '☾' };
  function orderLabel(s, o) {
    if (!o) return 'No orders yet';
    if (o.type === 'gather') { const t = s.tiles[o.key], P = t && t.pois[o.poi]; return P ? 'Gather: ' + E.poiName(P) + ' (' + o.key + ')' : 'Gather'; }
    if (o.type === 'craft') { const R = C.RECIPES.find((x) => x.id === o.recipe); return 'Make: ' + (R ? C.ITEMS[Object.keys(R.out)[0]].name : '?'); }
    if (o.type === 'build') { const pr = s.village.projects.find((x) => x.id === o.project); return 'Build: ' + (pr ? (pr.b === 'station' ? 'your ' + C.STATIONS[pr.st].name.toLowerCase() : pr.owner ? 'your house' : pr.b === 'town_hall' ? 'town hall' : C.BUILDINGS[pr.b].name) : 'finished'); }
    if (o.type === 'road') { const t = s.tiles[o.key], nx = t && E.roadNext(s, t); return 'Road: ' + (nx ? C.ROADS[nx].name.toLowerCase() : 'paved') + ' at ' + o.key; }
    return o.type === 'fields' ? 'Work the fields' : 'Rest';
  }
  // Everything a helper could be told to do, grouped for the order window.
  function orderChoices(s, p, h) {
    const spots = [];
    for (const k of new Set([...Object.keys(p.found || {}), ...Object.keys(s.town.pois || {})])) {
      const t = s.tiles[k]; if (!t || (t.tier > 0 && !E.isProtected(s, k))) continue;
      for (const i of E.foundPois(s, p, k)) { const P = t.pois[i], D = P && C.POIS[P.type]; if (D && D.kind === 'gather') spots.push({ order: { type: 'gather', key: k, poi: i }, title: E.poiName(P), sub: `${C.ITEMS[E.poiItem(P)].name} · ${k} · ${C.SKILLS[D.skill].name} ${D.lvl}${E.TOOL_SKILLS[D.skill] ? ' · needs ' + E.TOOL_SKILLS[D.skill] : ''}`, d: E.hexDist(0, 0, t.q, t.r) }); }
    }
    spots.sort((a, b) => a.d - b.d);
    const make = C.RECIPES.filter((R) => E.knowsRecipe(p, R) && E.hasProfession(p, R)).map((R) => ({ order: { type: 'craft', recipe: R.id }, title: C.ITEMS[Object.keys(R.out)[0]].name, sub: `${E.fmtItems(R.in)} from your storage · ${C.SKILLS[R.skill].name} ${R.lvl}` }));
    const build = s.village.projects.filter((x) => !x.owner || x.owner === me).map((x) => ({ order: { type: 'build', project: x.id }, title: orderLabel(s, { type: 'build', project: x.id }).slice(7), sub: `work ${x.work}/${x.workNeed}` }));
    const other = [{ order: { type: 'fields' }, title: 'Work the fields', sub: 'their harvest share is yours' }, { order: { type: 'rest' }, title: 'Rest', sub: 'a season off' }];
    // roads: hexes with road work, and the next hexes out from them and the village, where helpers will go
    const roads = [], seen = new Set();
    const addRoad = (k) => { if (seen.has(k)) return; seen.add(k); const t = s.tiles[k]; if (!t || !p.known[k] || (t.tier > 1 && !E.isProtected(s, k))) return; const nx = E.roadNext(s, t); if (!nx || E.roadProblem(s, k)) return; const R = C.ROADS[nx]; roads.push({ order: { type: 'road', key: k }, title: (t.road ? 'Upgrade to ' : '') + R.name + ' at ' + k, sub: `${C.TERRAIN[t.t].name}${t.roadWork ? ' · work ' + t.roadWork + '/' + R.work : ''}${R.mat ? ' · uses ' + C.ITEMS[R.mat].name.toLowerCase() + ' from your storage' : ' · just work'}`, d: E.hexDist(0, 0, t.q, t.r) }); };
    const net = Object.keys(s.tiles).filter((k) => s.tiles[k].road || s.tiles[k].roadWork);
    for (const k of net) addRoad(k);
    for (const k of ['0,0', ...net]) { const [q, r] = E.unkey(k); for (const [a, b] of E.neighbors(q, r)) addRoad(E.key(a, b)); }
    roads.sort((a, b) => a.d - b.d);
    return { gather: spots, make, build, other, roads: roads.slice(0, 30) };
  }
  let orderCat = 'gather', hpay = { item: null, n: 1 };
  function vHelpers(s, p, v, here) {
    const hires = p.hires || [], lim = E.hireLimit(p), free = E.workersTotal(s) - E.workersUsed(s);
    const wagesAll = hires.reduce((t, x) => t + E.hireWage(x), 0), mealsHave = E.mealValue(p.inv) + E.mealValue(p.storage);
    let h = tileRow([
      { icon: '🧑‍🌾', label: 'Helpers', value: `${hires.length}<small>/${lim}</small>`, pct: hires.length / Math.max(1, lim) * 100, sub: p.house ? 'villagers who work for you' : 'a house gives room for ' + C.HIRE.limitHouse, attr: 'data-help="hire"' },
      { icon: '👥', label: 'Free', value: Math.max(0, free), sub: 'a quarter of the village can be hired', attr: 'data-hpop="vpop:people"' },
      { icon: '🍞', label: 'Wages', value: wagesAll, sub: wagesAll ? `food a season · you hold ${Math.floor(mealsHave)}` : 'nobody to pay', tone: wagesAll && mealsHave < wagesAll * 2 ? 'warn' : '' }
    ]);
    for (const x of hires) {
      const prob = E.orderProblem(s, p, x, x.order), T = C.HIRE_TRAITS[x.trait] || {}, wage = E.hireWage(x);
      const top = C.HIRE_SKILLS.map((k) => [k, E.hireLvl(x, k)]).filter(([, l]) => l > 1).sort((a, b) => b[1] - a[1]).slice(0, 3);
      const r = E.handPayRatio(x), payTxt = x.pay ? x.pay.n + ' ' + C.ITEMS[x.pay.item].name.toLowerCase() : wage + ' food in meals';
      const mood = r >= C.HIRE.generous ? 'generous' : r >= 1 ? 'fair' : r >= C.HIRE.stingyFloor ? 'stingy' : 'too little';
      const status = x.owed ? `<span class="hstat bad">owed ${x.owed} season · wants ${wage * x.owed} food back pay</span>` : `<span class="hstat ${r >= 1 ? 'ok' : 'bad'}">${payTxt} a season · ${mood}</span>`;
      const toolI = x.tool && C.ITEMS[x.tool];
      h += `<div class="hcard${x.owed ? ' owed' : ''}">
        <div class="hhead"><span class="havatar">${esc(x.name[0])}</span><div class="grow"><b>${esc(x.name)}</b><small>${esc(T.name || x.trait)} · ${esc(T.desc || '')}</small></div>${status}</div>
        <div class="horder${prob || !x.order ? ' warn' : ''}"><span class="hicon" aria-hidden="true">${ORDER_ICON[x.order ? x.order.type : 'rest']}</span><div class="grow"><b>${esc(orderLabel(s, x.order))}</b>${prob ? `<small class="bad">${esc(prob)}</small>` : x.order ? '' : '<small class="bad">Give them something to do.</small>'}</div></div>
        <div class="hskills">${top.map(([k, l]) => `<span class="hskill"><span>${C.SKILLS[k].name}</span><i style="width:${Math.round(l / C.HIRE.cap * 100)}%"></i><b>${l}</b></span>`).join('') || '<span class="mute">No skills yet</span>'}</div>
        <div class="htool">${toolI ? `Tool: <b>${esc(toolI.name)}</b>${toolI.dur ? ` <small class="mute">${toolI.dur - (x.wear || 0)}/${toolI.dur}</small>` : ''}${toolI.broken ? ' <small class="bad">broken</small>' : ''}` : '<span class="mute">No tool</span>'}</div>
        ${x.last ? `<p class="hlast">Last season: ${esc(x.last)}</p>` : ''}
        <div class="hctl">
          <div class="btns"><button class="small primary" data-hpop="order:${x.id}">${x.order ? 'Change order' : 'Give an order'}</button><button class="small" data-hpop="tool:${x.id}">${x.tool ? 'Swap tool' : 'Give a tool'}</button><button class="small" data-hpay="${x.id}">Set pay</button>${x.tool ? btn({ type: 'takeHandTool', hid: x.id }, toolI && toolI.broken ? 'Take back to repair' : 'Take tool back', { dis: !here }) : ''}${x.owed ? btn({ type: 'payHand', hid: x.id }, 'Pay what you owe', { cls: 'small primary' }) : ''}${btn({ type: 'dismissHand', hid: x.id }, 'Let go')}</div>
        </div></div>`;
    }
    if (!hires.length) h += '<p class="note">No helpers yet. Hire one below.</p>';
    const cands = E.hireCandidates(s).filter((c) => !c.gone);
    h += shead('🙋', 'Looking for work this season') + (cands.length ? cands.map((c) => { const T = C.HIRE_TRAITS[c.trait], lvl = c.lvl || C.HIRE.goodSkill, cut = p.renown >= C.RENOWN.wageCutAt ? 1 : 0; const wage = Math.max(1, C.HIRE.wage + Math.floor(lvl / 10) + (T.wage || 0) - cut); const locked = c.need && p.renown < c.need; return card(`${esc(c.name)} <small class="mute">· ${esc(T.name)}</small>${c.need ? ` <span class="tag ${locked ? 'warn' : 'good'}">★ best of the season · ${c.need}+ renown</span>` : ''}`, `Good at ${C.SKILLS[c.skill].name} (level ${lvl}) · ${esc(T.desc)} · wants ${wage} food worth of meals a season, the first up front`, btn({ type: 'hireHand', cand: c.i }, 'Hire', { cls: 'small primary', dis: !here || locked || hires.length >= lim || free <= 0 || E.mealValue(p.inv) + E.mealValue(p.storage) < wage, title: locked ? 'Only works for someone with ' + c.need + ' renown' : hires.length >= lim ? 'No room for more helpers' : E.mealValue(p.inv) + E.mealValue(p.storage) < wage ? 'You need ' + wage + ' food worth of meals (bread, cooked meat or fish, a cook\'s dish)' : '' }), '', SKEMO[c.skill] || '🙋'); }).join('') : '<p class="note">Nobody else this season. New faces come every season.</p>');
    return h;
  }
  // ----- Town: the village job board. Work anyone can pick up, and services only some trades offer. -----
  const jobHead = (icon, title, who, mine, hk) => `<div class="jobhead"><span class="vi" aria-hidden="true">${icon}</span><div class="grow"><b>${title}</b><small>${who}</small></div>${mine ? `<span class="tag good">${typeof mine === 'string' ? mine : 'your trade'}</span>` : ''}${hk ? help(hk) : ''}</div>`;
  function vTown(s, p, v, here) {
    const sections = [];
    const job = (mine, inner, urgent) => sections.push({ mine: mine || urgent, html: `<section class="job${mine ? ' mine' : ''}${urgent ? ' urgent' : ''}">${inner}</section>` });
    // stand watch
    {
      const R = E.raidOdds(s), [tone, word] = defenceVerdict(R), sol = p.cls === 'soldier';
      let b = jobHead('👁️', 'Stand watch', `Anyone · soldiers count double and earn more`, sol, 'soldiering');
      b += `<button class="jobstat ${v.raidWarned ? 'bad' : tone}" data-hpop="vpop:defence"><span>Defence <b>${R.def}</b> vs raiders ~<b>${R.power}</b></span><span>${v.raidWarned ? '⚔️ Raid at season end!' : word + ' · ' + Math.round(R.chance * 100) + '% raid chance'} ›</span></button>`;
      b += `<div class="jobrow"><div class="grow"><small>Each shift: <b>+${sol ? C.WATCH.soldierDef : C.WATCH.def} defence</b> this season and <b>${sol ? C.WATCH.soldierPay : C.WATCH.pay} bread</b> from the village stores · +0.2 renown</small><span class="pips" aria-label="${p.watch || 0} of ${C.WATCH.maxShifts} shifts">${[...Array(C.WATCH.maxShifts)].map((_, i) => `<i class="${i < (p.watch || 0) ? 'on' : ''}"></i>`).join('')}<small>${p.watch || 0}/${C.WATCH.maxShifts} shifts</small></span></div><div class="btns">${btn({ type: 'watch' }, 'Watch · ' + C.WATCH.ap, { cls: 'small primary', dis: !here || p.ap < C.WATCH.ap || (p.watch || 0) >= C.WATCH.maxShifts })}${rep({ type: 'watch' }, !here)}</div></div>`;
      job(sol, b, v.raidWarned);
    }
    // the sick
    if (E.sick(s)) {
      const S = E.sick(s), rem = Object.keys(C.SICKNESS.cures).filter((k) => p.inv[k] > 0);
      let b = jobHead('🤒', `Tend the sick · ${S.n} ill`, 'Healers above all · anyone with remedies · paid in bread, +' + C.SICKNESS.renown + ' renown per cure', p.cls === 'healer', '');
      b += `<span class="vbar" style="--tc:var(--bad)"><i style="width:${Math.min(100, Math.round(S.n / Math.max(1, s.village.pop) * 400))}%"></i></span>`;
      b += rem.length ? rem.map((k) => `<div class="jobrow"><div class="grow">${ilink(k)} <small>you have ${p.inv[k]} · each cures ${C.SICKNESS.cures[k]}</small></div><div class="btns">${btn({ type: 'tendSick', item: k, n: 1 }, 'Give 1', { cls: 'small primary', dis: !here })}${p.inv[k] > 1 ? btn({ type: 'tendSick', item: k, n: p.inv[k] }, 'All ' + p.inv[k], { dis: !here }) : ''}</div></div>`).join('') : '<p class="note">You have no remedies in your bag. Healers make poultices, tinctures, draughts, syrups and salves.</p>';
      job(p.cls === 'healer', b, true);
    }
    // village orders
    {
      const os = E.orders(s);
      let b = jobHead('📦', 'Village orders', 'Anyone · paid in bread per delivery · the biggest giver earns +' + C.ORDERS.renownTop + ' renown', os.some((o) => (p.inv[o.item] || 0) + (p.storage[o.item] || 0) > 0), '');
      b += os.length ? os.map((o) => orderRow(s, p, o, here, true)).join('') : '<p class="note">No open orders. Elder Maren posts one when the village runs short.</p>';
      if (s.mayor === me) b += fold('or-post', '📝', 'Post an order (Mayor)', 'ask the village for something', `<div class="form" style="grid-template-columns:1fr 90px auto"><select id="ordItem">${Object.keys(C.VALUES).filter((k) => C.ITEMS[k] && !C.ITEMS[k].tool && !C.ITEMS[k].slot && !C.ITEMS[k].scroll && !C.ITEMS[k].broken && k !== 'coin' && k !== 'locked_box').sort((a, b) => C.ITEMS[a].name.localeCompare(C.ITEMS[b].name)).map((k) => `<option value="${k}">${esc(C.ITEMS[k].name)}</option>`).join('')}</select><input id="ordN" type="number" min="5" max="400" value="40"><button class="small primary" id="ordpost">Post</button></div>`);
      job(false, b, os.some((o) => o.until - s.season <= 1 && o.have < o.need));
    }
    // today's need
    { let b = jobHead('🙋', "Today's need", 'Anyone, once a season · a little bread and renown', false, ''); b += needHtml(s, p, here); job(p.needDone !== s.season && ((p.inv[E.seasonNeed(s).item] || 0) + (p.storage[E.seasonNeed(s).item] || 0)) >= E.seasonNeed(s).n, b); }
    // expedition
    { const x = E.expedition(s); let b = jobHead('🏕️', 'Expedition', 'Anyone · fighters and hunters welcome · rare loot', ['soldier', 'hunter'].includes(p.cls), ''); b += expeditionHtml(s, p, here); job(['soldier', 'hunter'].includes(p.cls) && !!x, b); }
    // patrol: protects more land this season
    {
      const P = E.protectInfo(s), sol = p.cls === 'soldier', add = sol ? C.PROTECT.soldierTiles : C.PROTECT.patrolTiles;
      let b = jobHead('🧭', 'Patrol', 'Anyone · soldiers cover twice the ground', sol, '');
      b += `<button class="jobstat good" data-hpop="vpop:land"><span>🛡️ <b>${P.set.size - 1}</b> hexes protected${v.patrol ? ` (${v.patrol} by patrols)` : ''}</span><span>reach ${P.reach} rings ›</span></button>`;
      b += `<div class="jobrow"><div class="grow"><small>Each patrol: <b>+${add} protected hex${add > 1 ? 'es' : ''}</b> until the season ends and <b>${sol ? C.PROTECT.soldierPay : C.PROTECT.patrolPay} bread</b> · Scouting XP · +0.2 renown</small><span class="pips">${[...Array(C.PROTECT.patrolMax)].map((_, i) => `<i class="${i < (p.patrol || 0) ? 'on' : ''}"></i>`).join('')}<small>${p.patrol || 0}/${C.PROTECT.patrolMax} patrols</small></span></div><div class="btns">${btn({ type: 'patrol' }, 'Patrol · ' + C.PROTECT.patrolAp, { cls: 'small primary', dis: !here || p.ap < C.PROTECT.patrolAp || (p.patrol || 0) >= C.PROTECT.patrolMax })}${rep({ type: 'patrol' }, !here)}</div></div>`;
      job(sol, b);
    }
    // harvest feast: the Mayor (or the most renowned at home) can call one a year
    {
      const host = E.feastHost(s), hostP = s.players[host], prob = E.feastProblem(s), mine = host === me;
      let b = jobHead('🍗', 'Harvest feast', `Called by ${s.mayor ? 'the Mayor' : 'the most renowned person in the village'} · once a year`, mine ? 'yours to call' : false, '');
      b += `<div class="jobrow"><div class="grow"><small>Costs <b>${E.feastCost(s)} food</b> from the stores. Everyone home at season end gets <b>+${C.FEAST.ap} AP</b> next season; whoever gave 6+ food this season earns <b>+${C.FEAST.giverRenown} renown</b>.</small><small>${v.feast === s.season ? '<b class="ok">🎉 A feast is set for tonight. Be home!</b>' : prob ? esc(prob) : hostP ? (mine ? 'You can call it now.' : esc(hostP.name) + ' can call it now.') : ''}</small></div><div class="btns">${mine ? btn({ type: 'feast' }, 'Call the feast', { cls: 'small primary', dis: !here || !!prob }) : ''}</div></div>`;
      job(mine, b, v.feast === s.season);
    }
    // town map
    {
      const unshared = E.unshared(s, p), secrets = Object.keys(p.secret || {}).filter((k) => p.known[k]).length;
      let b = jobHead('🗺️', 'Share your map', 'Anyone · Scouting XP and renown for new places', false, 'townmap');
      b += `<div class="jobrow"><div class="grow"><b>${unshared.length} new to share</b><small>${secrets ? secrets + ' kept secret · ' : ''}+1 renown per 4 new places</small></div><div class="btns">${btn({ type: 'shareMap', keys: unshared }, 'Share', { cls: 'small primary', dis: !here || !unshared.length })}<button class="small" id="townview">${mapMode === 'town' ? 'My map' : 'View town map'}</button></div></div>`;
      job(false, b);
    }
    // repairs (smiths)
    {
      const rj = s.repairJobs || [], smith = p.cls === 'smith';
      let b = jobHead('⚒️', 'Repairs', 'Smiths fix tools for a fee · anyone can post one', smith, 'repairs');
      for (const j of rj) {
        const o = s.players[j.owner];
        b += `<div class="jobrow"><div class="grow"><b>${j.owner === me ? 'Your' : esc(o ? o.name : '?') + "'s"} ${itemName(j.item).toLowerCase()}</b><small>${j.broken ? '<span class="bad">broken</span>' : 'worn'} · fee <b>${j.fee.n} ${itemName(j.fee.item).toLowerCase()}</b></small></div><div class="btns">${j.owner === me ? btn({ type: 'cancelRepair', id: j.id }, 'Take back') : smith ? btn({ type: 'doRepair', id: j.id }, 'Repair · ' + C.SMITH_REPAIR_AP, { cls: 'small primary', dis: !here || !p.inv.grinding_stone || p.ap < C.SMITH_REPAIR_AP, title: p.inv.grinding_stone ? '' : 'Needs a grinding stone' }) : '<small class="mute">for a smith</small>'}</div></div>`;
      }
      if (!rj.length) b += '<p class="note">No tools waiting for a smith.</p>';
      const needFix = [...new Set([...Object.keys(p.inv), ...Object.values(p.gear).filter(Boolean)])].filter((k) => E.repairTarget(p, k));
      if (needFix.length) {
        const fo = Object.keys(p.storage).map((k) => `<option value="${k}">${esc(C.ITEMS[k].name)} (${p.storage[k]})</option>`).join('');
        b += fo ? `<details class="jobpost"><summary>Post a tool of yours for repair</summary><div class="form"><label><span>Item</span><select id="rpItem">${needFix.map((k) => { const t = E.repairTarget(p, k); return `<option value="${k}">${esc(C.ITEMS[k].name)}${t.broken ? '' : ' (' + (C.ITEMS[k].dur - t.worn) + '/' + C.ITEMS[k].dur + ')'}</option>`; }).join('')}</select></label><label><span>Fee</span><input id="rpN" type="number" min="1" value="1"></label><label><span>of</span><select id="rpFee">${fo}</select></label><button class="small primary" id="postrepair"${here ? '' : ' disabled'}>Post for a smith</button></div></details>` : '<p class="note">You have a tool to fix. Put something in storage to offer as a fee.</p>';
      }
      job(smith, b);
    }
    // locked boxes (rogues)
    {
      const jobs = s.lockJobs || [], rogue = p.cls === 'rogue';
      let b = jobHead('🔐', 'Locked boxes', 'Rogues pick them open for a fee · anyone can post one', rogue, 'boxes');
      for (const j of jobs) {
        const o = s.players[j.owner];
        b += `<div class="jobrow"><div class="grow"><b>${j.owner === me ? 'Your box' : esc(o ? o.name : '?') + "'s box"}</b><small>fee <b>${j.fee.n} ${itemName(j.fee.item).toLowerCase()}</b> · +0.5 renown</small></div><div class="btns">${j.owner === me ? btn({ type: 'cancelBox', id: j.id }, 'Take back') : rogue ? btn({ type: 'pickFor', id: j.id }, 'Open · 2', { cls: 'small primary', dis: !here || !p.revealed || !p.inv.lockpicks || p.ap < 2, title: p.revealed ? '' : 'Reveal your class first' }) : '<small class="mute">for a rogue</small>'}</div></div>`;
      }
      if (!jobs.length) b += '<p class="note">No boxes waiting.</p>';
      if ((p.storage.locked_box || 0) > 0) {
        const o = Object.keys(p.storage).filter((k) => k !== 'locked_box').map((k) => `<option value="${k}">${esc(C.ITEMS[k].name)} (${p.storage[k]})</option>`).join('');
        b += o ? `<details class="jobpost" open><summary>Post your locked box (${p.storage.locked_box} in storage)</summary><div class="form"><label><span>Fee</span><input id="bxN" type="number" min="1" value="1"></label><label><span>of</span><select id="bxItem">${o}</select></label><button class="small primary" id="postbox"${here ? '' : ' disabled'}>Post a box</button></div></details>` : '<p class="note">Put something in storage to offer as a fee.</p>';
      }
      job(rogue, b);
    }
    // shady business: rogues only, and only they see it
    if (p.cls === 'rogue') {
      const targets = E.theftTargets(s, p).filter((t) => t.where === 'storage');
      const opts = targets.flatMap((t) => Object.keys(t.items).filter((k) => t.items[k] > 0).map((k) => `<option value="${t.pid}|storage|${k}">${esc(s.players[t.pid].name)}: ${esc(C.ITEMS[k].name)} (${t.items[k]})</option>`)).join('');
      let b = jobHead('🗝️', 'Shady business', `Only you can see this · ${Math.round(E.stealChance(p) * 100)}% chance${E.isMasterThief(p) ? ' · master thief' : ''}`, true, 'theft');
      b += opts ? `<div class="form" style="grid-template-columns:1fr auto"><select id="stealpick">${opts}</select><button class="small primary" id="stealbtn"${here && p.ap >= C.THEFT_AP ? '' : ' disabled'}>Steal one · ${C.THEFT_AP}</button></div>` : '<p class="note">Nobody has anything in storage worth taking.</p>';
      job(true, b);
    }
    let h = `<p class="note">Village jobs. Yours come first. Tap ? on a job to learn more.</p>`;
    sections.sort((a, b) => (b.html.includes(' urgent"') ? 1 : 0) - (a.html.includes(' urgent"') ? 1 : 0));
    h += sections.filter((x) => x.mine).concat(sections.filter((x) => !x.mine)).map((x) => x.html).join('');
    h += `<div class="jobmore"><span class="grow">More work: building shifts, the fields${E.canTrain(s, p) ? ' and training' : ''}.</span>${`<button class="small" data-vgo="build">Build ›</button>`}</div>`;
    return h;
  }

  // ----- Character -----
  let bagFilter = 'all';
  const ITEM_CATS = [['all', 'All'], ['food', 'Food & medicine'], ['tools', 'Tools'], ['gear', 'Gear'], ['materials', 'Materials'], ['other', 'Other']];
  function itemCat(k) {
    const I = C.ITEMS[k];
    if (I.slot) return 'gear';
    if (I.broken || k === 'grinding_stone' || k === 'repair_kit' || I.tool || I.arrow || k === 'cooking_kit' || k === 'lockpicks' || k === 'tent') return 'tools';
    if (I.food || I.heal || I.effect || k === 'travel_ration') return 'food';
    if (I.scroll || k === 'locked_box') return 'other';
    return 'materials';
  }
  function charHtml() {
    const s = st(), p = P(), Cl = C.CLASSES[p.cls];
    const h = `<div class="who" style="--pc:${p.color}">
        <div class="avatar">${esc(p.name[0].toUpperCase())}</div>
        <div class="grow"><h2>${esc(p.name)}</h2>
          <div class="classline"><span class="classname">${Cl.name}</span>${help('class')}
          <button class="vis${p.revealed ? ' open' : ''}" data-a="${esc(JSON.stringify({ type: 'reveal' }))}" title="${p.revealed ? 'Everyone can see your class. Click to hide it.' : 'Only you can see your class. Click to reveal it to everyone.'}">${p.revealed ? '● Known to all' : '◌ Hidden'}</button></div>
        </div>
      </div>`;
    return h + chips('c', [['bag', 'Bag'], ['gear', 'Gear'], ['craft', 'Crafting'], ['skills', 'Skills', E.perksOpen(p).length || '']], ctab) + ({ bag: cBag, gear: cGear, craft: cCraft, skills: cSkills }[ctab] || cBag)(s, p, Cl);
  }
  const gearTxt = (I) => ['atk', 'dmg', 'def', 'hp'].filter((x) => I[x]).map((x) => '+' + I[x] + ' ' + { atk: 'accuracy', dmg: 'damage', def: 'armour', hp: 'health' }[x]).join(', ');
  function cBag(s, p) {
    const inv = Object.keys(p.inv).sort((a, b) => C.ITEMS[a].name.localeCompare(C.ITEMS[b].name));
    if (!inv.length) return '<p class="note">Your bag is empty.</p>';
    const counts = {}; for (const k of inv) counts[itemCat(k)] = (counts[itemCat(k)] || 0) + 1;
    if (bagFilter !== 'all' && !counts[bagFilter]) bagFilter = 'all';
    const w = E.weight(p.inv), cap = E.carryCap(p), food = inv.filter((k) => C.ITEMS[k].food && !C.ITEMS[k].wellFed && k !== 'travel_ration').reduce((t, k) => t + p.inv[k], 0);
    const tools = inv.filter((k) => C.ITEMS[k].tool || C.ITEMS[k].broken), broken = inv.filter((k) => C.ITEMS[k].broken).length;
    let h = tileRow([
      { icon: '🎒', label: 'Weight', value: `${Math.round(w)}<small>/${cap}</small>`, pct: w / cap * 100, tone: w > cap ? 'bad' : w > cap * 0.85 ? 'warn' : '', sub: w > cap ? 'overloaded: +2 AP a move' : Math.round(cap - w) + ' room left', attr: 'data-hpop="top:bag"' },
      { icon: '🍞', label: 'Food', value: food, sub: (p.inv.travel_ration || 0) + ' travel ration' + ((p.inv.travel_ration || 0) === 1 ? '' : 's'), tone: food + (p.inv.travel_ration || 0) ? '' : 'warn', attr: 'data-hpop="top:hp"' },
      { icon: '🛠️', label: 'Tools', value: tools.length, sub: broken ? `<span class="bad">${broken} broken</span>` : tools.length ? 'all working' : 'none yet', tone: broken ? 'bad' : '' }
    ]);
    h += `<div class="filters">${ITEM_CATS.filter(([id]) => id === 'all' || counts[id]).map(([id, n]) => `<button class="fbtn${bagFilter === id ? ' on' : ''}" data-bag="${id}">${n}${id !== 'all' ? ' ' + counts[id] : ''}</button>`).join('')}</div>`;
    for (const k of inv) {
      if (bagFilter !== 'all' && itemCat(k) !== bagFilter) continue;
      const I = C.ITEMS[k];
      let b = '';
      if (I.food || I.heal || I.effect) b += btn({ type: 'eat', item: k }, I.heal || I.effect ? 'Use' : 'Eat', { dis: (!I.effect && p.hp >= E.maxHp(p)) || k === 'travel_ration', title: k === 'travel_ration' ? 'Rations are eaten automatically at season end' : p.hp >= E.maxHp(p) ? 'You are at full health' : '' });
      if (I.slot) b += btn({ type: 'equip', item: k }, 'Equip', { cls: 'small primary' });
      if (I.scroll) b += btn({ type: 'learn', item: k }, 'Read', { cls: 'small primary', dis: !!(p.recipes || {})[I.scroll] });
      if (k === 'locked_box' && p.cls === 'rogue') b += btn({ type: 'openBox' }, 'Pick lock · 2', { dis: !p.inv.lockpicks || p.ap < 2 });
      if (E.repairTarget(p, k)) b += `<button class="small${I.broken ? ' primary' : ''}" data-repair="${k}">${I.broken ? 'Repair' : 'Top up'}</button>`;
      if (!E.inVillage(p)) b += btn({ type: 'drop', item: k, n: p.inv[k] }, 'Drop');
      const left = E.toolLeft(p, k);
      const dura = left !== null ? `<span class="dura" title="Uses left on the one in use"><i style="width:${(left / I.dur) * 100}%;background:${left / I.dur < 0.25 ? 'var(--bad)' : 'var(--ok)'}"></i></span><small>${left}/${I.dur} ${I.slot ? 'fights' : 'uses'} left</small>` : '';
      h += `<div class="irow${I.broken ? ' broken' : ''}"><div class="grow"><span>${ilink(k)} <span class="qty">×${p.inv[k]}</span></span>${dura}<small class="clamp">${esc(itemDesc(k))}</small></div><div class="btns">${b}</div></div>`;
    }
    return h;
  }
  function cGear(s, p) {
    const SLOTI = { weapon: '⚔️', armor: '🛡️', trinket: '📿' };
    return tileRow([
      { icon: '🎯', label: 'Accuracy', value: E.accuracy(p), sub: 'Attack + gear', attr: 'data-skill="attack"' },
      { icon: '💥', label: 'Max hit', value: E.maxHit(p), sub: 'Strength + gear', attr: 'data-skill="strength"' },
      { icon: '🛡️', label: 'Armour', value: E.armour(p), sub: 'Defence + gear', attr: 'data-skill="defence"' },
      { icon: '❤️', label: 'Health', value: E.maxHp(p), sub: 'combat level ' + E.combatLevel(p), attr: 'data-skill="health"' }
    ], 'compact four') + ['weapon', 'armor', 'trinket'].map((sl) => { const it = p.gear[sl]; const I = it && C.ITEMS[it]; const left = it ? E.toolLeft(p, it) : null; return `<div class="irow slotrow${it ? '' : ' empty'}"><span class="aico" aria-hidden="true">${it ? iemo(it) : SLOTI[sl]}</span><div class="grow"><small class="slot">${sl === 'armor' ? 'Armour' : sl[0].toUpperCase() + sl.slice(1)}</small>${I ? `<span>${ilink(it)}</span><small>${gearTxt(I)}</small>${left !== null ? `<span class="dura"><i style="width:${(left / I.dur) * 100}%;background:${left / I.dur < 0.25 ? 'var(--bad)' : 'var(--ok)'}"></i></span><small>${left}/${I.dur} fights left</small>` : ''}` : '<span class="mute">empty</span>'}</div><div class="btns">${it && E.repairTarget(p, it) ? `<button class="small" data-repair="${it}">Top up</button>` : ''}${it ? btn({ type: 'unequip', slot: sl }, 'Remove') : ''}</div></div>`; }).join('') +
      '<p class="note">Equip weapons, armour and trinkets from the Bag.</p>';
  }
  function cCraft(s, p) {
    const where = { any: 'anywhere', fire: 'fire', forge: 'forge', workshop: 'workshop', infirmary: 'infirmary' };
    const rowsCan = [], rowsNot = [];
    for (const R of C.RECIPES) {
      if (!E.hasProfession(p, R) || !E.knowsRecipe(p, R)) continue;
      const lv = E.lvl(p, R.skill);
      const hasT = !R.tool || (p.inv[R.tool] || 0) > 0, place = E.whereOk(s, p, R.where), mats = E.hasItems(p.inv, R.in);
      const okLv = lv >= R.lvl, can = okLv && hasT && place && mats;
      if (craftReadyOnly && !can) continue;
      let maxN = 0; if (can) maxN = Math.min(Math.floor(p.ap / (R.ap || 1)), ...Object.entries(R.in).map(([k, n]) => Math.floor((p.inv[k] || 0) / n)));
      const out = Object.keys(R.out)[0];
      const why = !okLv ? `needs ${C.SKILLS[R.skill].name} ${R.lvl}` : !hasT ? 'needs ' + itemName(R.tool).toLowerCase() : !place ? 'needs ' + where[R.where] : !mats ? 'missing materials' : '';
      const row = `<div class="irow${can ? '' : ' faded'}"><div class="grow"><span>${ilink(out)}${R.out[out] > 1 ? ' <span class="qty">×' + R.out[out] + '</span>' : ''}</span><small>${esc(E.fmtItems(R.in))} · ${R.ap || 1} AP · ${where[R.where]}${why ? ` · <span class="bad">${why}</span>` : ''}</small></div><div class="btns">${btn({ type: 'craft', recipe: R.id, times: 1 }, 'Make', { cls: can ? 'small primary' : 'small', dis: !can })}${maxN > 1 ? btn({ type: 'craft', recipe: R.id, times: maxN }, '×' + maxN) : ''}${can ? rep({ type: 'craft', recipe: R.id }) : ''}</div></div>`;
      (can ? rowsCan : rowsNot).push(row);
    }
    const anyFuel = Object.keys(p.stations || {}).some((id) => E.canStation(p, id) && !C.STATIONS[id].noFuel && (C.STATIONS[id].fx.craftExtra || C.STATIONS[id].fx.craftXp));
    let h = anyFuel ? `<p class="note">Home workstation fuel: ${ilink('firewood')} ${E.firewood(p)} (1 per craft in the village; none = no bonus)</p>` : '';
    h = tileRow([
      { icon: '✅', label: 'Ready now', value: rowsCan.length, sub: rowsCan.length ? 'you have what they need' : 'gather or buy materials', tone: rowsCan.length ? 'good' : '' },
      { icon: '📜', label: 'Recipes', value: rowsCan.length + rowsNot.length, sub: 'you know · more from scrolls', attr: 'data-help="crafting"' },
      { icon: '⚡', label: 'AP', value: p.ap, sub: 'each craft costs AP', attr: 'data-hpop="top:ap"' }
    ]) + h;
    h += `<div class="toolbar"><label class="check"><input type="checkbox" id="craftready"${craftReadyOnly ? ' checked' : ''}> Only what I can make now (${rowsCan.length})</label>${help('crafting')}</div>`;
    return h + (rowsCan.join('') + rowsNot.join('') || '<p class="note">Nothing you can make here right now.</p>');
  }
  function cSkills(s, p, Cl) {
    const total = Object.keys(C.SKILLS).reduce((t, k) => t + E.lvl(p, k), 0);
    let sk = tileRow([
      { icon: '⚔️', label: 'Combat', value: E.combatLevel(p), sub: 'attack, strength, defence, health', attr: 'data-skill="attack"' },
      { icon: '📈', label: 'Total', value: total, sub: 'all skills together' },
      { icon: '⭐', label: 'Class', value: C.CLASSES[p.cls].name, sub: '+25% XP in ' + Cl.skills.length + ' skills', attr: 'data-help="class"' },
      E.perksOpen(p).length ? { icon: '✦', label: 'Perks', value: E.perksOpen(p).length, sub: 'to choose: tap the skill', tone: 'good', attr: `data-skill="${E.perksOpen(p)[0][0]}"` } : null
    ]);
    sk += `<p class="note">Tap a skill to see what it gives you. ★ = class skill. ${help('skills')}</p>`;
    const groups = {};
    for (const [k, S] of Object.entries(C.SKILLS)) (groups[S.group] = groups[S.group] || []).push(k);
    for (const [g, ks] of Object.entries(groups)) {
      sk += `<h3>${g}</h3><div class="skills">`;
      for (const k of ks) {
        const xp = p.skills[k] || 0, L = E.levelFromXp(xp), a = C.xpForLevel(L), b = C.xpForLevel(L + 1);
        const pct = L >= C.SKILL_CAP ? 100 : ((xp - a) / (b - a)) * 100;
        sk += `<button class="sk${E.perksOpen(p).some(([x]) => x === k) ? ' perkdue' : ''}" data-skill="${k}"><span><i class="ske" aria-hidden="true">${SKEMO[k] || ''}</i><b>${L}</b> ${C.SKILLS[k].name}${Cl.skills.includes(k) ? ' ★' : ''}</span><span class="bar"><i style="width:${pct}%"></i></span></button>`;
      }
      sk += '</div>';
    }
    return sk;
  }

  // ----- Log -----
  // ---------- town chat ----------
  const chatSeenKey = () => 'hexhaven.chatseen.' + me;
  function chatUnread() {
    const s = st(); if (!s || !s.chat || !me) return 0;
    const seen = +(ls.get(chatSeenKey()) || 0);
    return s.chat.filter((m) => m.id > seen && m.from !== me).length;
  }
  let chatLastId = 0;
  function chatOpened(pane) {
    const s = st(), last = s.chat && s.chat.length ? s.chat[s.chat.length - 1].id : 0;
    if (last !== chatLastId) { chatLastId = last; pane.scrollTop = pane.scrollHeight; }
    if (+(ls.get(chatSeenKey()) || 0) < last) { ls.set(chatSeenKey(), String(last)); renderTabs(); }
  }
  function chatHtml() {
    const s = st(), p = P(), msgs = (s.chat || []).slice(-120);
    const where = (k) => (k === '0,0' ? 'village' : k);
    let h = `<div class="head"><span class="hico" aria-hidden="true">💬</span><h2>Town chat</h2></div>` + fold('ch-why', '💡', 'Trade by chatting', 'try “anyone need wood?”', `<p>Everyone in Hexhaven sees this. AI villagers on your hex answer trade talk: try “anyone need wood?” or “looking for bread”.</p>${help('chat')}`);
    h += `<div class="chatlog">${msgs.length ? msgs.map((m) => { const o = s.players[m.from] || { name: '?', color: '#888' }, mine = m.from === me; return `<div class="cmsg${mine ? ' mine' : ''}${m.ai ? ' ai' : ''}">${mine ? '' : `<span class="twav sm" style="--pc:${o.color}">${esc(o.name[0].toUpperCase())}</span>`}<div class="cb"><div class="cmeta">${mine ? 'You' : `<b style="color:${o.color}">${esc(o.name)}</b>${o.ai ? ' <span class="tag">AI</span>' : ''}`} <span>${C.SEASONS[m.s % 4].name} y${Math.floor(m.s / 4) + 1}${m.at && m.at !== '0,0' ? ' · at ' + esc(where(m.at)) : ''}</span></div><div class="ctext">${esc(m.text)}</div>${m.ai && /offered/.test(m.text) && (s.trades || []).some((t) => t.from === m.from && t.to === me) ? '<button class="small primary cgo" data-gotr="1">See the offer</button>' : ''}</div></div>`; }).join('') : '<p class="note">No messages yet. Say hello.</p>'}</div>`;
    // quick lines from what you carry
    const sugg = [];
    const top = Object.keys(p.inv).filter((k) => C.VALUES[k] && !C.ITEMS[k].tool && !C.ITEMS[k].slot && !C.ITEMS[k].arrow).sort((a, b) => p.inv[b] * C.VALUES[b] - p.inv[a] * C.VALUES[a])[0];
    if (top) sugg.push(`Anyone need ${C.ITEMS[top].name.toLowerCase()}?`);
    sugg.push(E.mealOptions(p).length < 2 ? 'Looking for bread' : 'Anyone have cooked meat?');
    sugg.push('Hello!');
    h += `<div class="chatbar"><div class="chatsugg">${sugg.map((t) => `<button class="small" data-csay="${esc(t)}">${esc(t)}</button>`).join('')}</div>
      <div class="chatin"><input id="chatin" maxlength="${E.CHAT_MAX}" placeholder="Say something…" autocomplete="off" value="${esc(chatDraft)}"><button class="primary" id="chatsend">Send</button></div></div>`;
    return h;
  }
  let chatDraft = '';
  function chatSend(text) {
    const t = (text || '').trim(); if (!t) return;
    if (dispatch({ type: 'say', text: t })) { chatDraft = ''; render(); const i = document.getElementById('chatin'); if (i && window.innerWidth > 760) i.focus(); }
  }
  function logHtml() {
    const s = st();
    const st8 = (o) => o.done ? ['✓', 'done', 'ok'] : o.routine && !o.acted ? ['↻', 'on routine', 'mute'] : [o.ap + '', 'AP left', ''];
    let h = `<div class="head"><span class="hico" aria-hidden="true">📖</span><h2>People</h2><span class="tag">${s.order.filter((id) => s.players[id].done).length}/${s.order.length} done</span></div>`;
    h += `<div class="pgrid">${s.order.map((id) => { const o = s.players[id], [a, b, c] = st8(o); return `<button class="pcard${id === me ? ' me' : ''}" ${id === me ? 'disabled' : `data-trade="${id}"`} title="${id === me ? 'You' : 'Trade with ' + esc(o.name)}"><span class="twav sm" style="--pc:${o.color}">${esc(o.name[0].toUpperCase())}</span><span class="grow"><b style="color:${o.color}">${esc(o.name)}${id === me ? ' (you)' : ''}</b><small>${o.revealed || id === me ? C.CLASSES[o.cls].name : 'class ?'}${o.ai ? ' · AI' : ''} · ⭐ ${Math.floor(o.renown)} ${E.renownTitle(o)}</small></span><span class="pst ${c}" title="${b}"><b>${a}</b><small>${b}</small></span></button>`; }).join('')}</div>`;
    const items = s.log.filter((l) => !l.to || l.to === me).slice(-150).reverse();
    h += shead('📜', 'Chronicle') + '<div class="log">';
    let cur = null;
    for (const l of items) {
      if (l.s !== cur) { cur = l.s; const S = C.SEASONS[l.s % 4]; h += `<div class="logsep"><span aria-hidden="true">${SICON[S.id]}</span>${S.name} · year ${Math.floor(l.s / 4) + 1}</div>`; }
      const tone = /RAID!.*broke|Hunger|left or died|knocked out|hungry|stole|spoiled/.test(l.text) ? ' bad' : /driven off|grew|finished|level \d+|learned/.test(l.text) ? ' good' : '';
      h += `<p class="${l.to ? 'me' : ''}${tone}">${esc(l.text)}</p>`;
    }
    return h + '</div>';
  }

  // ---------- skill details ----------
  function skillInfoHtml(k) {
    const s = st(), p = P(), S = C.SKILLS[k], L = E.lvl(p, k), xp = p.skills[k] || 0;
    const nextXp = C.xpForLevel(L + 1), isClass = C.CLASSES[p.cls].skills.includes(k);
    const yes = '<span style="color:var(--ok)">✓</span>', no = '<span class="mute">🔒</span>';
    let h = `<h2>${SKEMO[k] || ''} ${S.name} <span class="mute">level ${L}</span></h2>
      <p class="note">${xp} XP${L < C.SKILL_CAP ? ' · ' + (nextXp - xp) + ' to level ' + (L + 1) : ' · maxed'}${isClass ? ' · class skill: +25% XP' : ''}</p>`;
    if (C.PERKS[k]) h += `<h3>Perks</h3>` + C.PERK_LEVELS.map((lv) => { const cur = E.perkOf(p, k, lv), open = L >= lv && !cur;
      return `<div class="perkrow${open ? ' open' : ''}"><small>Level ${lv}${open ? ' · <b class="ok">choose one</b>' : L < lv ? ' · ' + (lv - L) + ' levels to go' : ''}</small><div class="perks2">${C.PERKS[k][lv].map((o) => `<button class="perk${cur === o.id ? ' on' : ''}" ${open ? `data-a='${esc(JSON.stringify({ type: 'pickPerk', skill: k, lvl: lv, id: o.id }))}'` : 'disabled'}><b>${cur === o.id ? '✓ ' : ''}${esc(o.name)}</b><small>${esc(o.text)}</small></button>`).join('')}</div></div>`; }).join('') + '<p class="note">Your choice is for good.</p>';
    const rows = (pairs) => '<table style="width:100%;border-collapse:collapse">' + pairs.map(([a, b]) => `<tr style="border-bottom:1px solid var(--line)"><td style="padding:6px 0">${a}</td><td style="text-align:right;padding:6px 0">${b}</td></tr>`).join('') + '</table>';
    const spots = Object.entries(C.POIS).filter(([, D]) => D.skill === k);
    if (spots.length) {
      h += fold('sk-gather', '🧺', 'Gathering', spots.filter(([, D]) => L >= D.lvl).length + ' of ' + spots.length + ' spots open', '<p class="note">Every 12 levels above a spot\'s requirement gives +1 per gather. Tools, season, your camp and buildings add more.</p>' + rows(spots.map(([id, D]) => { const ok = L >= D.lvl; const y = ok ? E.gatherYield(s, p, id, null) : null; return [`${ok ? yes : no} ${D.name} <small class="mute">(${C.ITEMS[D.item].name}, level ${D.lvl})</small>`, ok ? `${y.base}–${y.base + 1} each · ${D.xp} XP` : 'needs ' + D.lvl]; })));
    }
    const recs = C.RECIPES.filter((R) => R.skill === k);
    const known = recs.filter((R) => E.hasProfession(p, R) && E.knowsRecipe(p, R));
    if (known.length) { h += fold('sk-rec', '📜', 'Your recipes', known.filter((R) => L >= R.lvl).length + ' of ' + known.length + ' usable', rows(known.map((R) => [`${L >= R.lvl ? yes : no} ${C.ITEMS[Object.keys(R.out)[0]].name}`, L >= R.lvl ? R.xp + ' XP each' : 'usable at level ' + R.lvl]))); }
    const gearReq = Object.entries(C.ITEMS).filter(([, I]) => I.req && I.req[k]);
    if (gearReq.length) h += fold('sk-gear', '🛡️', 'Gear you can wear', gearReq.filter(([, I]) => L >= I.req[k]).length + ' of ' + gearReq.length, rows(gearReq.map(([, I]) => [`${L >= I.req[k] ? yes : no} ${I.name}`, 'level ' + I.req[k]])));
    const extra = [];
    if (k === 'attack') extra.push(['Accuracy (level + gear)', E.accuracy(p)], ['Hit chance vs a wolf', Math.round(E.hitChance(E.accuracy(p), C.MONSTERS.wolf.def) * 100) + '%'], ['Each level', '+2.5% hit chance']);
    if (k === 'strength') extra.push(['Max hit', E.maxHit(p)], ['Next max-hit increase', 'level ' + (Math.floor(L / 3) + 1) * 3], ['Carrying capacity', E.carryCap(p) + ' (+1 per level)']);
    if (k === 'defence') extra.push(['Armour (level + gear)', E.armour(p)], ['Each level', 'enemies hit 2.5% less often']);
    if (k === 'health') extra.push(['Max health', E.maxHp(p) + ' (+3 per level)']);
    if (['attack', 'strength', 'defence', 'health'].includes(k)) extra.push(['Combat level', E.combatLevel(p)]);
    if (k === 'scouting') extra.push(['Chance a search finds something', Math.round(E.searchChance(p) * 100) + '%'], ['Sight range', E.visionRadius(p) + (L < 20 ? ' (2 at level 20)' : '')], ['XP per new hex', 8]);
    if (k === 'construction') extra.push(['Work per shift', E.workPower(p) + ' (+0.1 per level)']);
    if (k === 'farming') extra.push(['Field work per shift', E.fieldPower(p) + ' (+0.1 per level)'], ['Food at harvest per shift', r1(E.fieldPower(p) * E.FOOD_PER_FIELD_WORK)]);
    if (k === 'healing') extra.push(['Extra healing from poultices and salves', '+' + Math.floor(L / 2)]);
    if (extra.length) h += '<h3>What it does for you</h3>' + rows(extra);
    return h;
  }

  // ---------- modals ----------
  // Every way to fix a damaged tool, as rows (used by the repair window and the item window).
  function repairBody(s, p, it) {
    const t = E.repairTarget(p, it); if (!t) return '';
      const base = C.ITEMS[t.base], price = E.marketRepairPrice(p, it), fee = E.smithFee(p, it), here = E.inVillage(p);
      const opt = (title, sub, b) => card(title, sub, b);
      const coinsOn = E.coinsOn(s), goods = E.payGoods(p).filter((k) => k !== it);
      if (coinsOn && !repairPay) repairPay = 'coin';
      if (repairPay !== 'coin' && !goods.includes(repairPay)) repairPay = coinsOn ? 'coin' : goods[0] || null;
      const cost = (v) => (repairPay === 'coin' ? v : repairPay ? E.barterQty(s, repairPay, v) : null);
      const have = repairPay === 'coin' ? E.coins(p) : repairPay ? p.inv[repairPay] || 0 : 0;
      const payName = repairPay === 'coin' ? 'coins' : repairPay ? C.ITEMS[repairPay].name.toLowerCase() : '';
      const sel = `<label class="paywith"><span>Pay with</span><select id="rpaywith" aria-label="Pay with">${coinsOn ? `<option value="coin"${repairPay === 'coin' ? ' selected' : ''}>coins (${E.coins(p)})</option>` : ''}${goods.map((k) => `<option value="${k}"${repairPay === k ? ' selected' : ''}>${esc(C.ITEMS[k].name)} (${p.inv[k]})</option>`).join('')}</select></label>`;
      // smiths
      const smiths = s.order.map((id) => s.players[id]).filter((o) => o.cls === 'smith' && o.id !== me && (o.ai || o.revealed));
      const fq = cost(fee);
      const smithRows = smiths.map((o) => {
        const busy = E.smithBusy(s, o);
        if (o.ai) return opt(`Ask <span style="color:${o.color}">${esc(o.name)}</span> <span class="tag">AI smith</span>`, !here ? '<span class="mute">Go to the village to ask in person.</span>' : busy ? `<span class="bad">${esc(busy)}</span>` : `fixed right now · ${fq !== null ? fq + ' ' + esc(payName) : 'pick something to pay with'} · no AP`, btn({ type: 'askSmith', item: it, smith: o.id, payWith: repairPay }, 'Repair now', { cls: 'small primary', dis: !here || !!busy || fq === null || have < fq }));
        return opt(`Leave it for <span style="color:${o.color}">${esc(o.name)}</span> <span class="tag">smith</span>`, `posted on the repair board · ${fq !== null ? fq + ' ' + esc(payName) : '?'} · you get it back when they fix it`, repairPay === 'coin' ? '' : btn({ type: 'postRepair', item: it, feeItem: repairPay, feeN: fq }, 'Post', { dis: !here || fq === null || have < fq }));
      }).join('');
      const hiddenSmithNote = !smiths.length ? '<p class="note">No known smith in the village yet. Players can be smiths too without saying so: you can still post the job on the repair board under Village › Town.</p>' : '';
      // make a new one instead (crude tools)
      const R = t.broken && C.RECIPES.find((x) => x.id === t.base && x.learn && x.learn.everyone);
      const remake = R ? opt('Make a new one', `${esc(E.fmtItems(R.in))} · ${R.ap || 1} AP · anyone can`, btn({ type: 'craft', recipe: R.id, times: 1 }, 'Make', { dis: !E.hasItems(p.inv, R.in) || p.ap < 1 || !E.whereOk(s, p, R.where) })) : '';
      const tq = cost(price);
      return `
        <p class="note">${t.broken ? 'It is broken and useless until repaired.' : `It has ${base.dur - t.worn}/${base.dur} ${base.slot ? 'fights' : 'uses'} left. Topping up restores it to full.`}${here ? '' : ' Smiths, the tinker and making a new one need you in the village.'}</p>
        ${goods.length || coinsOn ? sel : ''}
        ${smithRows}${hiddenSmithNote}
        ${p.cls === 'smith' ? opt('Grind it yourself', `1 grinding stone · ${C.SMITH_REPAIR_AP} AP · you have ${p.inv.grinding_stone || 0}`, btn({ type: 'repairOwn', item: it }, 'Repair', { cls: 'small primary', dis: !p.inv.grinding_stone || p.ap < C.SMITH_REPAIR_AP })) : ''}
        ${p.inv.repair_kit ? opt('Repair kit', `works anywhere · 2 AP · you have ${p.inv.repair_kit}`, btn({ type: 'useKit', item: it }, 'Use kit', { dis: p.ap < 2 })) : ''}
        ${opt('Market tinker', here ? `right now · ${tq !== null ? tq + ' ' + esc(payName) : '?'} · ${C.MARKET_REPAIR_AP} AP · pricier` : 'only in the village', btn({ type: 'marketRepair', item: it, payWith: repairPay }, 'Pay', { dis: !here || tq === null || have < tq || p.ap < C.MARKET_REPAIR_AP }))}
        ${remake}`;
  }
  function renderModal() {
    let m = document.getElementById('modal');
    if (!modal) { if (m) m.remove(); return; }
    if (m) m.classList.remove('seasonal');
    if (!m) { m = document.createElement('div'); m.id = 'modal'; m.className = 'modal'; document.body.appendChild(m); }
    const s = st();
    if (modal === 'join') {
      const used = new Set(s ? s.order.map((id) => s.players[id].color) : []);
      const free = COLORS.find((c) => !used.has(c)) || COLORS[0];
      const taken = s ? E.takenClasses(s) : {};
      const chips = (id) => (taken[id] || []).map((pid) => { const o = s.players[pid]; return `<span class="tchip" style="--pc:${o.color}" title="${esc(o.name)}${o.ai ? ' (AI villager)' : ''}">${esc(o.name[0].toUpperCase())}</span>`; }).join('');
      m.innerHTML = `<div><h2>New character</h2><p class="note">Your class is hidden from other players unless you reveal it.${Object.keys(taken).length ? ' Letters under a trade show who already works it (AI villagers and players who revealed their class).' : ''}</p>
        <label class="field"><span>Name</span><input id="jname" maxlength="24" placeholder="e.g. Aldric"></label>
        <div class="field"><span>Colour</span><div class="swatches">${COLORS.map((c) => `<label style="--c:${c}"><input type="radio" name="jcol" value="${c}"${c === free ? ' checked' : ''}></label>`).join('')}</div></div>
        <div class="classes">${Object.entries(C.CLASSES).map(([id, Cl], i) => `<label><input type="radio" name="jcls" value="${id}"${id === (Object.keys(C.CLASSES).find((c) => !taken[c]) || 'farmer') ? ' checked' : ''}><b>${Cl.name}</b>${Cl.skills.map((k) => C.SKILLS[k].name).join(', ')}. ${Cl.perk}${Object.keys(C.CLASS_KIT[id] || {}).length ? '<br><i>Starts with: ' + esc(E.fmtItems(C.CLASS_KIT[id])) + '</i>' : ''}${chips(id) ? `<span class="tchips">${chips(id)}</span>` : ''}</label>`).join('')}</div>
        <p><button class="primary" id="joinbtn">Enter the village</button> ${humans(s).length ? '<button id="mclose">Cancel</button>' : ''}</p></div>`;
      setTimeout(() => { const i = document.getElementById('jname'); if (i) i.focus(); }, 0);
    } else if (modal === 'routine') {
      const p = P(), act = { ...pendingRoutine };
      let label = '';
      try { label = E.routineLabel(s, { ...act, at: p.pos }); } catch (e) { label = act.type; }
      const [hasStore] = [E.inVillage(p) || p.camp === p.pos];
      const warn = act.type === 'gather' && !hasStore ? `<div class="box" style="border-color:var(--bad)">There is no camp or storage here, so this stops each season once your pack is full (about ${Math.max(0, Math.floor((E.carryCap(p) - E.weight(p.inv)) / C.ITEMS[C.POIS[s.tiles[p.pos].pois[act.poi].type].item].w))} more). Pitch a camp here to keep it going.</div>` : '';
      m.innerHTML = `<div><h2>Keep doing this?</h2><p><b>${esc(label)}</b></p>
        <p class="note">When each season ends, any AP you have not spent goes into this. While a routine runs you count as ready, so the season will not wait for you. If you log in and play, you are back in control and need to press Done again. Stay at ${p.pos} for it to work.</p>${warn}
        <p class="note">${p.routine ? 'This replaces your current routine: ' + esc(p.routine.label) + '.' : ''}</p>
        <div style="display:flex;gap:8px;flex-wrap:wrap"><button data-seasons="1">This season</button><button data-seasons="2">2 seasons</button><button data-seasons="4">A year</button><button data-seasons="0" class="primary">Until I stop it</button></div>
        <p><button id="mclose">Cancel</button></p></div>`;
    } else if (modal === 'meal') {
      const p = P(), home = E.inVillage(p), opts = E.mealOptions(p), cur = opts.includes(p.meal) ? p.meal : opts[0];
      const hun = (p.hunger || 0) + 1, hp = Math.round(E.maxHp(p) * C.HUNGER_HP_PENALTY * Math.min(hun, C.HUNGER_MAX_STACK)), ap = C.HUNGER_AP_PENALTY * Math.min(hun, C.HUNGER_MAX_STACK);
      const warn = `<div class="alert">Going hungry costs <b>${hp} HP</b> now and <b>${ap} AP</b> next season, and it gets worse every season in a row.</div>`;
      if (!home) {
        m.innerHTML = `<div><h2>No travel ration</h2><p class="note">Out in the wilds you eat a travel ration at the end of the season, and you have none. Cooks make them, and the market sells them.</p>${warn}<p><button class="primary" id="mealskip">Finish anyway</button> <button id="mclose">Not yet</button></p></div>`;
      } else {
        m.innerHTML = `<div><h2>Supper</h2><p class="note">Pick what you eat tonight. A cook's dish gives extra AP next season.</p>
          ${opts.length ? `<div class="picks">${opts.map((k) => { const I = C.ITEMS[k]; return `<button class="pick${k === cur ? ' on' : ''}" data-meal="${k}"><span class="pi" aria-hidden="true">🍞</span><span class="pt"><b>${esc(I.name)}</b><small>${I.wellFed ? '<b style="color:var(--ok)">+' + I.wellFed + ' AP next season</b> · ' : ''}${p.inv[k] || 0} in bag · ${p.storage[k] || 0} in storage · worth ${C.VALUES[k] || 0}</small></span>${k === p.meal ? '<span class="pc">your pick</span>' : k === opts[0] ? '<span class="pc">cheapest</span>' : ''}</button>`; }).join('')}</div><p class="note">Tap one to eat it and finish your season.</p>` : `<p class="note">You have no food in your bag or storage.</p>${warn}<p><button data-vgo2="trade">Buy food at the market</button></p>`}
          <p>${opts.length ? '' : '<button class="primary" id="mealskip">Finish hungry</button> '}<button id="mclose">Not yet</button></p></div>`;
      }
    } else if (modal === 'post' && postSt) {
      m.innerHTML = postModalHtml(s, P());
    } else if (modal && modal.startsWith('order:')) {
      const p = P(), x = (p.hires || []).find((y) => y.id === modal.slice(6));
      if (!x) { modal = null; m.remove(); return; }
      const ch = orderChoices(s, p, x), cur = x.order ? JSON.stringify(x.order) : '';
      const cats = [['gather', 'Gather', ch.gather.length], ['make', 'Make', ch.make.length], ['build', 'Build', ch.build.length], ['roads', 'Roads', ch.roads.length], ['other', 'Fields & rest', 2]];
      if (!ch[orderCat] || !ch[orderCat].length) orderCat = cats.find(([id, , n]) => n)[0];
      const rows = ch[orderCat].map((c) => { const prob = E.orderProblem(s, p, x, c.order), on = JSON.stringify(c.order) === cur; return `<button class="pick${on ? ' on' : ''}" data-order='${esc(JSON.stringify(c.order))}' data-hid="${x.id}"><span class="pi" aria-hidden="true">${ORDER_ICON[c.order.type]}</span><span class="pt"><b>${esc(c.title)}</b><small>${esc(prob ? c.sub.replace(/ · needs .*$/, '') : c.sub)}</small>${prob ? `<small class="bad">${esc(prob)}</small>` : ''}</span>${on ? '<span class="pc">current</span>' : ''}</button>`; }).join('');
      m.innerHTML = `<div><h2>Orders for ${esc(x.name)}</h2><p class="note">They keep this order every season until you change it.</p>
        <div class="filters">${cats.map(([id, n, c]) => `<button class="fbtn${orderCat === id ? ' on' : ''}" data-ocat="${id}"${c ? '' : ' disabled'}>${n}${c && id !== 'other' ? ' <small>' + c + '</small>' : ''}</button>`).join('')}</div>
        <div class="picks">${rows || '<p class="note">Nothing here yet.</p>'}</div>
        <p><button id="mclose">Close</button></p></div>`;
    } else if (modal && modal.startsWith('visit:')) {
      m.innerHTML = `<div class="vpop">${visitHtml(s, P(), s.players[modal.slice(6)])}<p><button id="mclose">Close</button></p></div>`;
    } else if (modal === 'lpop:land') {
      m.innerHTML = `<div class="vpop">${landPopHtml(s, P())}<p><button id="mclose">Close</button></p></div>`;
    } else if (modal && modal.startsWith('vpop:')) {
      m.innerHTML = `<div class="vpop">${villagePopHtml(s, P(), modal.slice(5))}<p><button id="mclose">Close</button></p></div>`;
    } else if (modal && modal.startsWith('top:')) {
      m.innerHTML = `<div>${topPopHtml(s, P(), modal.slice(4))}<p><button class="primary" id="mclose">Close</button></p></div>`;
    } else if (modal === 'paywith') {
      const p = P(), coinsOn = E.coinsOn(s), goods = E.payGoods(p).sort((a, b) => (p.inv[b] * C.VALUES[b]) - (p.inv[a] * C.VALUES[a]));
      m.innerHTML = `<div><h2>Pay with</h2><p class="note">Goods in your bag the market takes. It counts each at 75% of its worth, less when it already has plenty.</p>
        <div class="paygrid">${coinsOn ? `<button class="payopt${payWith === 'coin' ? ' on' : ''}" data-pay="coin"><b>${ico('coin', 16)} Coins</b><small>${E.coins(p)} in bag</small></button>` : ''}${goods.map((k) => `<button class="payopt${payWith === k ? ' on' : ''}" data-pay="${k}"><b>${esc(C.ITEMS[k].name)}</b><small>${p.inv[k]} in bag · worth ${C.VALUES[k]}</small></button>`).join('') || '<p class="note">Nothing in your bag to pay with. Take goods out of storage first.</p>'}</div>
        <p><button id="mclose">Close</button></p></div>`;
    } else if (modal && modal.startsWith('hpay:')) {
      const p = P(), x = (p.hires || []).find((y) => y.id === modal.slice(5)); if (!x) { modal = null; m.remove(); return; }
      const ask = E.handAsk(x), goods = [...new Set([...Object.keys(p.storage), ...Object.keys(p.inv)])].filter((k) => k === 'coin' ? E.coinsOn(s) : E.isHelperMeal(k)).sort((a, b) => C.ITEMS[a].name.localeCompare(C.ITEMS[b].name));
      const it = hpay.item, n = hpay.n, val = it ? (C.VALUES[it] || 0) * n : ask, r = val / ask;
      const mood = r >= C.HIRE.generous ? ['good', 'Generous', 'They work 10% harder.'] : r >= 1 ? ['fair', 'Fair', 'They work normally.'] : r >= C.HIRE.stingyFloor ? ['bad', 'Stingy', 'They work ' + Math.round((1 - r) * 100) + '% slower.'] : ['bad', 'Too little', 'They count it as no pay: they slow down and quit after ' + (C.HIRE.grace + ((C.HIRE_TRAITS[x.trait] || {}).grace || 0)) + ' season(s).'];
      const fair = it ? Math.ceil(ask / (C.VALUES[it] || 1)) : 0;
      m.innerHTML = `<div><h2>Pay for ${esc(x.name)}</h2>
        <p class="note">${esc(x.name)} asks for <b>${E.hireWage(x)} food worth of meals a season</b> (worth ${ask}). Helpers eat real meals: bread, cooked meat or fish, rations or a cook's dish${E.coinsOn(s) ? ', or take coins' : ''}. Pick one to pay in a set amount; they judge it by its worth. Paid from your storage at the end of each season (and your bag when you are home).</p>
        <div class="picks hpaypicks"><button class="pick${!it ? ' on' : ''}" data-hpi=""><span class="pt"><b>Any meals</b><small>cheapest first · ${E.hireWage(x)} food worth</small></span></button>${goods.map((k) => `<button class="pick${it === k ? ' on' : ''}" data-hpi="${k}"><span class="pt"><b>${esc(C.ITEMS[k].name)}</b><small>worth ${C.VALUES[k]} · you have ${(p.storage[k] || 0) + (p.inv[k] || 0)} · fair is ${Math.ceil(ask / C.VALUES[k])}</small></span></button>`).join('')}</div>
        ${it ? `<div class="hpayamt"><span>Amount a season</span><span class="step"><button data-hpn="-1"${n <= 1 ? ' disabled' : ''} aria-label="Less">−</button><span class="sv">${n}</span><button data-hpn="1" aria-label="More">+</button></span><button class="small link" data-hpn="fair:${fair}">fair (${fair})</button></div>` : ''}
        <div class="judge ${mood[0]}"><div class="jtop"><span class="jdot" aria-hidden="true"></span><b>${mood[1]}</b><span class="mute">· worth ${Math.round(val * 10) / 10} of ${ask} asked</span></div><small>${mood[2]}</small></div>
        <p><button class="primary" id="hpaysave" data-hid="${x.id}">Save pay</button> <button id="mclose">Cancel</button></p></div>`;
    } else if (modal && modal.startsWith('tool:')) {
      const p = P(), x = (p.hires || []).find((y) => y.id === modal.slice(5));
      if (!x) { modal = null; m.remove(); return; }
      const tools = [...new Set([...Object.keys(p.inv), ...Object.keys(p.storage)])].filter((k) => { const I = C.ITEMS[k]; return I && !I.broken && (I.tool || k === 'cooking_kit'); });
      const cur = x.tool && C.ITEMS[x.tool];
      m.innerHTML = `<div><h2>Tool for ${esc(x.name)}</h2>
        <p class="note">${cur ? `Now: <b>${esc(cur.name)}</b>${cur.dur ? ' (' + (cur.dur - (x.wear || 0)) + '/' + cur.dur + ')' : ''}${cur.broken ? ' <span class="bad">broken</span>' : ''}. Giving another one puts this one in your storage.` : 'They have no tool. Gathering wood, stone, fish or game needs the right one.'}${E.inVillage(p) ? '' : ' <b>You need to be in the village to hand tools over.</b>'}</p>
        <div class="picks">${tools.map((k) => { const I = C.ITEMS[k], left = I.dur ? I.dur - ((p.wear || {})[k] && p.inv[k] ? p.wear[k] : 0) : null; return `<button class="pick" data-gtool="${k}" data-hid="${x.id}"${E.inVillage(p) ? '' : ' disabled'}><span class="pi" aria-hidden="true">${ORDER_ICON.gather}</span><span class="pt"><b>${esc(I.name)}</b><small>${I.tool ? 'for ' + C.SKILLS[I.tool].name.toLowerCase() : 'for cooking'}${left !== null ? ' · ' + left + '/' + I.dur : ''} · ${(p.inv[k] || 0)} in bag, ${(p.storage[k] || 0)} in storage</small></span></button>`; }).join('') || '<p class="note">You have no tools to give. Crude ones are cheap to make under Character › Crafting.</p>'}</div>
        <p>${x.tool ? btn({ type: 'takeHandTool', hid: x.id }, cur && cur.broken ? 'Take it back to repair' : 'Take the tool back', { dis: !E.inVillage(p) }) : ''} <button id="mclose">Close</button></p></div>`;
    } else if (modal && modal.startsWith('repair:')) {
      const p = P(), it = modal.slice(7), t = E.repairTarget(p, it);
      if (!t) { modal = null; m.remove(); return; }
      m.innerHTML = `<div><h2>${t.broken ? 'Repair' : 'Top up'} ${esc(C.ITEMS[t.base].name.toLowerCase())}</h2>${repairBody(s, p, it)}<p><button id="mclose">Close</button></p></div>`;
    } else if (modal === 'season') {
      m.innerHTML = seasonPopupHtml(s);
      m.classList.add('seasonal');
    } else if (modal && modal.startsWith('trade:')) {
      const keep = m.firstElementChild ? m.firstElementChild.scrollTop : 0;
      m.innerHTML = tradeHtml(s, P(), s.players[modal.slice(6)]);
      if (m.firstElementChild) m.firstElementChild.scrollTop = keep;
    } else if (modal && modal.startsWith('help:')) {
      const key = modal.slice(5);
      let body = HELP[key] || '';
      if (key === 'class') { const p = P(), Cl = C.CLASSES[p.cls]; body = `<h2>${Cl.name}</h2><p>${esc(Cl.perk)}</p><p>Class skills (+25% XP): ${Cl.skills.map((k) => C.SKILLS[k].name).join(', ')}.</p><p class="note">Your class is hidden from other players until you reveal it.</p>`; }
      m.innerHTML = `<div>${body}<p><button class="primary" id="mclose">Got it</button></p></div>`;
    } else if (modal && modal.startsWith('item:')) {
      const k = modal.slice(5), p = P(), rt = p && E.repairTarget(p, k);
      m.innerHTML = `<div>${itemInfoHtml(k)}${rt ? `<div class="repairbox"><h3>${rt.broken ? 'Repair it' : 'Top it up'}</h3>${repairBody(s, p, k)}</div>` : ''}<p><button class="primary" id="mclose">Close</button></p></div>`;
    } else if (modal && modal.startsWith('skill:')) {
      m.innerHTML = `<div>${skillInfoHtml(modal.slice(6))}<p><button class="primary" id="mclose">Close</button></p></div>`;
    } else if (modal === 'menu') {
      m.innerHTML = `<div><h2>Menu</h2>
        <h3>How it works</h3><p class="note">Every player gets ${C.AP_PER_SEASON} action points per season and spends them whenever they like. The season ends when everyone has pressed Done, or after ${C.SEASON_HOURS} hours. Then the village eats, harvests, maybe gets raided, and everyone's AP refills. This local version is hot-seat: switch players at the top.</p>
        ${inviteHtml(s)}
        <h3>Testing tools</h3><p><button id="endseason">End the season now</button> <button id="addp">Add a player</button></p>
        <h3>Save</h3><p class="note">${store.cloudStatus().status === 'off' ? 'The game saves in this browser. Open it from your claude.ai link while signed in to get cloud saves across your phone and PC.' : 'Cloud save is on: the game saves to your claude.ai account (only you can see it) and picks up the newest save on any device where you open this link. Play on one device at a time; the newest save wins.'} <span id="cloudline"></span></p>
        ${store.cloudStatus().status !== 'off' ? '<p><button id="syncnow">Save to cloud now</button></p>' : ''}
        <p class="note">You can also copy the save below to back it up.</p>
        <textarea id="savetxt" readonly>${esc(store.exportJSON())}</textarea>
        <p><button id="copysave">Copy save</button></p>
        <h3>Load a save</h3><textarea id="loadtxt" placeholder="Paste a save here"></textarea><p><button id="loadsave">Load</button></p>
        <h3>Danger zone</h3><p><button id="wipe">Delete this world and start over</button> <span id="wipeconfirm"></span></p>
        <p><button class="primary" id="mclose">Close</button></p></div>`;
    }
  }

  // Menu section: invite AI villagers into this world (up to 10 villagers in all).
  function inviteHtml(s) {
    const free = 10 - s.order.length, used = new Set(s.order.map((id) => s.players[id].cls));
    const next = C.AI_CLASS_ORDER.filter((c) => !used.has(c));
    const ais = s.order.filter((id) => s.players[id].ai).length;
    if (free < 1) return `<h3>AI villagers</h3><p class="note">The village is full: 10 villagers${ais ? ', ' + ais + ' of them AI' : ''}.</p>`;
    return `<h3>AI villagers</h3><p class="note">${ais ? ais + ' AI villager' + (ais > 1 ? 's live' : ' lives') + ' here. ' : ''}Invite more: each takes a trade nobody has yet${next.length ? ' (next: ' + next.slice(0, 3).map((c) => C.CLASSES[c].name.toLowerCase()).join(', ') + (next.length > 3 ? '…' : '') + ')' : ''}, arrives with a starting kit and takes its first turn right away.</p>
      <p class="invite"><select id="invn" aria-label="How many">${[...Array(free)].map((_, i) => `<option value="${i + 1}">${i + 1}</option>`).join('')}</select> <button id="invitebtn" class="primary">Invite</button></p>`;
  }

  // ---------- season change popup ----------
  const SEASON_ART = {
    spring: { c1: '#7cc47f', c2: '#2f7d55', icon: '<path d="M32 50V26" stroke="#fff" stroke-width="3"/><path d="M32 34c-10 0-14-8-14-14 8 0 14 4 14 14zM32 30c8 0 13-6 13-12-7 0-13 3-13 12z" fill="#fff"/>' },
    summer: { c1: '#f6c453', c2: '#d9822b', icon: '<circle cx="32" cy="32" r="10" fill="#fff"/>' + [...Array(8)].map((_, i) => { const a = i * Math.PI / 4; return `<line x1="${32 + Math.cos(a) * 15}" y1="${32 + Math.sin(a) * 15}" x2="${32 + Math.cos(a) * 22}" y2="${32 + Math.sin(a) * 22}" stroke="#fff" stroke-width="3" stroke-linecap="round"/>`; }).join('') },
    autumn: { c1: '#e9874a', c2: '#9c3d1f', icon: '<path d="M32 12c10 8 16 18 12 28-3 8-9 11-12 12-3-1-9-4-12-12-4-10 2-20 12-28z" fill="#fff"/><path d="M32 20v32" stroke="#9c3d1f" stroke-width="2"/>' },
    winter: { c1: '#9fc7e6', c2: '#3f6f9a', icon: [0, 60, 120].map((d) => `<g transform="rotate(${d} 32 32)"><line x1="32" y1="12" x2="32" y2="52" stroke="#fff" stroke-width="3" stroke-linecap="round"/><path d="M27 17l5 5 5-5M27 47l5-5 5 5" stroke="#fff" stroke-width="2.5" fill="none" stroke-linecap="round"/></g>`).join('') }
  };
  function seasonPopupHtml(s) {
    const S = E.seasonDef(s), art = SEASON_ART[S.id];
    const from = +(ls.get('hexhaven.seen.' + me) || s.season - 1);
    const entries = s.log.filter((l) => l.e && l.e > from && l.e <= s.season && (!l.to || l.to === me));
    const village = [], mine = [];
    for (const l of entries) {
      if (/ begins\. /.test(l.text) && !l.to) continue;
      if (!l.to && l.text.startsWith('— End of')) { const body = l.text.replace(/^— End of [^—]+— /, ''); body.split(/(?<=[.!])\s+/).filter(Boolean).forEach((x) => village.push(x)); }
      else (l.to ? mine : village).push(l.text);
    }
    const skipped = s.season - from > 1 ? `<p class="note">${s.season - from} seasons passed while you were away.</p>` : '';
    return `<div class="seasonpop" style="--c1:${art.c1};--c2:${art.c2}">
      <div class="sp-head"><svg viewBox="0 0 64 64" width="72" height="72" aria-hidden="true">${art.icon}</svg>
        <div><small>A new season begins</small><h2>${S.name}</h2><span>Year ${Math.floor(s.season / 4) + 1}</span></div></div>
      <div class="sp-body">${skipped}
        <p class="sp-effects">${esc(S.short || '')}</p>
        ${village.length ? fold('sp-village', '🏘️', 'In the village', village.length + ' thing' + (village.length > 1 ? 's' : '') + ' happened' + (village.some((x) => /RAID|Hunger|left or died|broke through/.test(x)) ? ' · <b class="bad">bad news</b>' : ''), `<ul>${village.map((x) => `<li${/RAID|Hunger|left or died|broke through/.test(x) ? ' class="bad"' : /driven off|grew/.test(x) ? ' class="ok"' : ''}>${esc(x)}</li>`).join('')}</ul>`) : ''}
        ${mine.length ? `<h3>For you</h3><ul>${mine.map((x) => `<li${/hungry|Hunger|cold|skipped/.test(x) ? ' class="bad"' : ''}>${esc(x)}</li>`).join('')}</ul>` : ''}
        <p class="sp-ap">Your action points are back to <b>${P().ap}</b>.</p>
        <button class="primary" id="seasonok">Begin ${S.name.toLowerCase()}</button>
      </div></div>`;
  }
  function checkSeasonPopup() {
    const s = st(); if (!s || !me || !s.players[me]) return;
    const k = 'hexhaven.seen.' + me, seen = ls.get(k);
    if (seen === null) { ls.set(k, String(s.season)); return; }
    if (+seen < s.season && !modal) { modal = 'season'; renderModal(); }
  }

  const ordinal = (n) => ['th', 'st', 'nd', 'rd'][n % 10 > 3 || [11, 12, 13].includes(n % 100) ? 0 : n % 10];
  // ---------- top bar popups: AP, health, bag, renown ----------
  function topPopHtml(s, p, kind) {
    const home = E.inVillage(p), max = E.maxHp(p);
    const held = (k) => (p.inv[k] || 0) + (p.storage[k] || 0);
    // one row per item you hold: where it is, and a button when it is in your bag
    const row = (k, what, act, storageOk) => {
      const bag = p.inv[k] || 0, sto = p.storage[k] || 0;
      return `<div class="tprow"><div class="grow">${ilink(k)} <span class="tpgain">${what}</span><small>${bag ? bag + ' in bag' : ''}${bag && sto ? ' · ' : ''}${sto ? sto + ' in storage' : ''}</small></div>${(bag || (storageOk && home)) && act ? act : sto && !bag ? `<small class="mute">${home ? 'take it from storage first' : 'at home in storage'}</small>` : ''}</div>`;
    };
    if (kind === 'ap') {
      const chilled = p.chill > 0 || p.chillSeason === s.season, meal = p.meal && C.ITEMS[p.meal] ? C.ITEMS[p.meal] : null;
      // supper (at home) or a ration (away) clears hunger before the next season
      const fed = home ? E.mealOptions(p).length > 0 : (p.inv.travel_ration || 0) > 0;
      const hungry = fed ? 0 : E.hungerAp({ ...p, hunger: (p.hunger || 0) + 1 });
      const next = C.AP_PER_SEASON - hungry - (p.chill > 0 ? C.CHILL_AP : 0) + (home && meal && meal.wellFed && held(p.meal) ? meal.wellFed : 0);
      const now = Object.keys(C.ITEMS).filter((k) => held(k) && (C.ITEMS[k].effect === 'ap' || C.ITEMS[k].effect === 'feast' || (C.ITEMS[k].effect === 'chill' && chilled)));
      const dishes = Object.keys(C.ITEMS).filter((k) => held(k) && C.ITEMS[k].wellFed).sort((a, b) => C.ITEMS[b].wellFed - C.ITEMS[a].wellFed);
      let h = `<h2>${ico('bolt')} Action points · ${p.ap}/${C.AP_PER_SEASON}</h2><p class="note">Everything you do costs AP. Each season starts at ${C.AP_PER_SEASON}.</p>`;
      h += `<div class="tpsum"><span>Next season</span><b>${next} AP</b><small>${[C.AP_PER_SEASON + ' base', hungry ? '−' + hungry + ' hungry (' + (home ? 'nothing for supper' : 'no travel ration') + ')' : '', p.chill > 0 ? '−' + C.CHILL_AP + ' chill' : '', meal && meal.wellFed && held(p.meal) ? '+' + meal.wellFed + ' well fed (' + meal.name.toLowerCase() + ' for supper)' : ''].filter(Boolean).join(' · ')}</small></div>`;
      h += '<h3>Use now</h3>' + (now.length ? now.map((k) => row(k, C.ITEMS[k].effect === 'chill' ? '+' + C.CHILL_AP + ' back, cures chill' : '+5 AP', btn({ type: 'eat', item: k }, 'Use'))).join('') : `<p class="note">Nothing. Healers make ${C.ITEMS.nettle_tonic.name.toLowerCase()} (+5 AP); cooks make ${C.ITEMS.honey_roast.name.toLowerCase()} (+5 AP, a feast).</p>`);
      h += '<h3>For supper: AP next season</h3>' + (dishes.length ? dishes.map((k) => row(k, '+' + C.ITEMS[k].wellFed + ' AP', p.meal === k ? '<small class="ok">✓ tonight\'s supper</small>' : btn({ type: 'chooseMeal', item: k }, 'Eat for supper'), true)).join('') : '<p class="note">No cook\'s dishes. Minced meat pie +5, fish pie, honey cake and stew +3, fried fish +2. Buy them from a cook.</p>');
      return h;
    }
    if (kind === 'hp') {
      const heals = Object.keys(C.ITEMS).filter((k) => held(k) && (C.ITEMS[k].heal || C.ITEMS[k].food) && k !== 'travel_ration' && !C.ITEMS[k].wellFed && C.ITEMS[k].effect !== 'ap' && C.ITEMS[k].effect !== 'feast' && C.ITEMS[k].effect !== 'warm')
        .sort((a, b) => (C.ITEMS[b].heal || C.ITEMS[b].food) - (C.ITEMS[a].heal || C.ITEMS[a].food));
      let h = `<h2>${ico('heart')} Health · ${p.hp}/${max}</h2>${p.wounded ? '<p class="note"><b class="bad">You are wounded:</b> healing works at half strength until you use a healer\'s remedy or are back to full.</p>' : ''}` + fold('hp-why', '❓', 'How health works', '', '<p>At 0 you are knocked out and lose part of your bag. Each season you heal some: most in your own house, then at home, then at a camp.</p>');
      h += card('Rest', home ? 'The village heals well.' : p.camp === p.pos ? 'Your camp helps.' : 'Out here rest heals less.', btn({ type: 'rest' }, 'Rest · 2', { dis: p.hp >= max || p.ap < 2 }), 'quiet');
      h += '<h3>Eat or use</h3>' + (heals.length ? heals.map((k) => { const I = C.ITEMS[k]; return row(k, '+' + (I.heal || I.food) + (I.heal ? ' · treats wounds' : ''), btn({ type: 'eat', item: k }, I.heal ? 'Use' : 'Eat', { dis: p.hp >= max && !(I.heal && p.wounded) })); }).join('') : '<p class="note">Nothing to eat or use. Food heals a little; healers make poultices, bandages, tinctures and salves.</p>');
      return h;
    }
    if (kind === 'bag') {
      const w = E.weight(p.inv), cap = E.carryCap(p), ks = Object.keys(p.inv).filter((k) => p.inv[k] > 0).sort((a, b) => C.ITEMS[a].name.localeCompare(C.ITEMS[b].name));
      let h = `<h2>${ico('bag')} Your bag · ${Math.round(w)}/${cap}</h2><p class="note">${w > cap ? '<b class="bad">Overloaded: moving costs +2 AP.</b> ' : ''}Carrying capacity grows with Strength${p.cls === 'merchant' ? ', +15 as a merchant' : ''}; a linen sack adds 10.</p>`;
      h += ks.length ? `<div class="tpbag">${ks.map((k) => { const I = C.ITEMS[k], left = I.dur ? E.toolLeft(p, k) : null; return `<div class="tprow"><div class="grow">${ilink(k)} <b>×${p.inv[k]}</b><small>weight ${Math.round(I.w * p.inv[k] * 10) / 10}${left !== null ? ' · ' + left + '/' + I.dur + ' uses' : ''}</small></div>${(I.food || I.heal || I.effect) && k !== 'travel_ration' && !I.wellFed ? btn({ type: 'eat', item: k }, I.food && !I.heal && !I.effect ? 'Eat' : 'Use') : ''}</div>`; }).join('')}</div>` : '<p class="note">Your bag is empty.</p>';
      h += `<p class="btns"><button class="small" data-vgo2="storage"${home ? '' : ' disabled'}>Storage</button><button class="small" data-cgo="bag">Open full bag</button></p>`;
      return h;
    }
    // renown
    const ranked = s.order.map((id) => s.players[id]).filter((o) => !o.banished).sort((a, b) => b.renown - a.renown);
    const place = ranked.findIndex((o) => o.id === p.id) + 1, R = C.RENOWN, rn = p.renown || 0, nt = E.nextTitle(p);
    const ok = (b) => b ? '<span class="ok">✓</span>' : '<span class="mute">🔒</span>';
    let h = `<h2>${ico('star')} Renown · ${Math.floor(rn)} · ${E.renownTitle(p)}</h2>`;
    h += `<div class="titles">${R.titles.map(([n, name]) => `<span class="ttl${rn >= n ? ' on' : ''}${E.renownTitle(p) === name ? ' cur' : ''}"><b>${name}</b><small>${n}+</small></span>`).join('')}</div>`;
    if (nt) h += `<span class="vbar" style="--tc:#e0b84a"><i style="width:${Math.round(rn / nt[0] * 100)}%"></i></span><p class="note">${Math.ceil(nt[0] - rn)} more to become ${nt[1]}.</p>`;
    h += `<p class="note">Fades ${Math.round(R.fade * 100)}% a season: it shows what you did lately.</p>`;
    const gives = [
      [`Your council vote counts ${E.voteWeight(s, p.id)} (1, +1 per ${R.voteStep} renown, at most ${R.voteMax}; the Mayor gets +1)`, ok(true)],
      [`Stand for Mayor (${R.mayorMin}+)`, ok(rn >= R.mayorMin)],
      [`Put proposals to the council (${R.proposeMin}+)`, ok(rn >= R.proposeMin)],
      [`Land to build your own house (${R.house}+)`, ok(rn >= R.house)],
      [`The season's best helper will work for you (${R.pickyAt}+)`, ok(rn >= R.pickyAt)],
      [`Helpers ask 1 food less a season (${R.wageCutAt}+)`, ok(rn >= R.wageCutAt)],
      ['A tied trial goes your way if you are far better known', ok(true)],
      ['AI villagers vote the most renowned in as Mayor', ok(true)]
    ];
    h += fold('rn-gives', '🎁', 'What it gives you', gives.filter((g) => g[1].includes('ok')).length + ' of ' + gives.length + ' unlocked', `<div class="tpearn">${gives.map(([t, n]) => `<div class="tprow"><span class="grow">${t}</span><b>${n}</b></div>`).join('')}</div>`);
    const earn = [['Defend a raid (be in the village when it hits)', '+2'], ['Finish a quest', '+1'], ['Clear a monster lair', '+1'], ['Clear a lair on the frontier (for the bounty)', '+1'], ['Search ruins', '+1'], ['Give the village 6+ food or 12+ firewood at once', '+1'], ['Gave 6+ food the season of a feast', '+' + C.FEAST.giverRenown], ['Share new map hexes and places', '+1 per 4'], ['Bring materials to a village building', '+1 per 100 worth'], ['Finish a road', '+0.5'], ['A lair bounty from the Elder', '+0.5'], ['Open a locked box for someone', '+0.5'], ['Work shift on a village building', '+0.25'], ['Stand watch or patrol', '+0.2'], ['Give your harvest share to the village', '+0.15 per food']];
    h += fold('rn-earn', '⭐', 'How to earn it', earn.length + ' ways', `<div class="tpearn">${earn.map(([t, n]) => `<div class="tprow"><span class="grow">${t}</span><b>${n}</b></div>`).join('')}</div>`);
    h += fold('rn-top', '🏆', 'Most renowned', 'you are ' + place + ordinal(place), ranked.slice(0, 5).map((o, i) => `<div class="tprow"><span class="grow">${i + 1}. <b style="color:${o.color}">${esc(o.name)}</b>${o.id === me ? ' (you)' : ''}${o.ai ? ' <span class="tag">AI</span>' : ''} <small>${E.renownTitle(o)}</small></span><b>${Math.floor(o.renown)}</b></div>`).join(''));
    return h;
  }

  // ---------- trade window ----------
  // One deal on screen: what you give and what you get side by side, with live amounts, what the other
  // side thinks, a Make it fair button, and below it the goods to pick from (theirs, yours, anything else).
  let tw = null;
  const twOpen = (pid) => { tw = { to: pid, give: {}, get: {}, tab: 'theirs', q: '', note: '' }; modal = 'trade:' + pid; renderModal(); };
  const twVal = (bag) => Object.entries(bag).reduce((t, [k, n]) => t + (C.VALUES[k] || 0) * n, 0);
  const twFmt = (v) => (v >= 10 ? Math.round(v) : Math.round(v * 10) / 10);
  // your goods: bag, plus storage when you are in the village (offers draw on both there)
  function twMine(p) {
    const out = {}, home = E.inVillage(p);
    for (const [k, n] of Object.entries(p.inv)) if (n > 0) out[k] = { bag: n, store: 0 };
    if (home) for (const [k, n] of Object.entries(p.storage)) if (n > 0) (out[k] = out[k] || { bag: 0, store: 0 }).store = n;
    return out;
  }
  // their goods: an AI's spare goods; a person's sell posts on the board
  function twTheirs(s, o) {
    if (o.ai && HV.AI) return HV.AI.offersOf(s, o.id).map((x) => ({ k: x.item, max: x.have, sub: x.have + ' spare' }));
    return (s.offers || []).filter((x) => x.by === o.id && x.kind === 'sell' && E.offerLots(s, x) > 0).map((x) => ({ k: x.item, max: E.offerLots(s, x) * x.n, sub: 'on the board' }));
  }
  function twJudge(s, o) {
    if (!o.ai || !HV.AI) {
      const g = twVal(tw.give), w = twVal(tw.get);
      if (!g && !w) return { verdict: 'empty', ratio: 1, reason: 'Pick goods below.' };
      return { verdict: 'person', ratio: w ? g / w : 4, reason: esc(o.name) + ' is a person: they answer when they look at it.' };
    }
    return HV.AI.judge(s, o.id, tw.give, tw.get);
  }
  // Make it fair: add or trim your side until the other side would take it, as cheaply as possible
  function twFair(s, p, o) {
    if (!Object.keys(tw.get).length) { tw.note = 'Ask for something first, or send it as a gift.'; return; }
    const J = () => twJudge(s, o), mine = twMine(p), have = (k) => (mine[k] ? mine[k].bag + mine[k].store : 0);
    let j = J();
    if (j.verdict === 'bad' && j.bar === undefined) { tw.note = j.reason; return; } // they won't or can't, whatever you add
    const wants = o.ai && HV.AI ? HV.AI.wishes(s, o) : {};
    const order = Object.keys(tw.give).concat(Object.keys(mine).filter((k) => !(k in tw.give) && !(k in tw.get) && (C.VALUES[k] || 0) > 0 && !C.ITEMS[k].tool && !C.ITEMS[k].slot)
      .sort((a, b) => (wants[b] ? 1 : 0) - (wants[a] ? 1 : 0) || have(b) * C.VALUES[b] - have(a) * C.VALUES[a]));
    for (const k of order) {
      while (j.verdict === 'bad' && (tw.give[k] || 0) < have(k)) { tw.give[k] = (tw.give[k] || 0) + 1; j = J(); }
      if (j.verdict !== 'bad') break;
    }
    if (j.verdict === 'bad') { tw.note = 'You do not have enough to make this fair. Ask for less.'; return; }
    // trim anything that tipped it over: take back what you can without making it bad
    for (const k of Object.keys(tw.give).reverse()) {
      while (tw.give[k] > 0) { tw.give[k]--; if (J().verdict === 'bad') { tw.give[k]++; break; } }
      if (!tw.give[k]) delete tw.give[k];
    }
    tw.note = '';
  }
  function twLine(side, k, n, max) {
    return `<div class="twl"><span class="twn">${ilink(k)}</span><span class="step"><button data-tws="${side}|${k}|-1" aria-label="One less">−</button><input class="twq" data-twq="${side}|${k}" inputmode="numeric" value="${n}" aria-label="How many ${esc(C.ITEMS[k].name)}"><button data-tws="${side}|${k}|1" aria-label="One more"${n >= max ? ' disabled' : ''}>+</button></span><button class="twx" data-tws="${side}|${k}|x" aria-label="Remove ${esc(C.ITEMS[k].name)}">✕</button></div>`;
  }
  // a goods card: tap to add one; once in the deal it shows the count with − and + right on the card
  function twCard(side, k, sub, max, want) {
    const n = tw[side][k] || 0;
    return `<div class="twc${n ? ' on' : ''}"><button class="twi" data-twadd="${side}|${k}|${max}"><b>${itemName(k)}</b><small>${sub}</small>${want ? '<span class="twwant">wants</span>' : ''}</button>${n ? `<div class="twcq"><button data-tws="${side}|${k}|-1" aria-label="One less ${esc(C.ITEMS[k].name)}">−</button><b>${n}</b><button data-twadd="${side}|${k}|${max}" aria-label="One more ${esc(C.ITEMS[k].name)}"${n >= max ? ' disabled' : ''}>+</button></div>` : ''}</div>`;
  }
  function tradeHtml(s, p, o) {
    if (!tw || tw.to !== o.id) tw = { to: o.id, give: {}, get: {}, tab: 'theirs', q: '', note: '' };
    const mine = twMine(p), theirs = twTheirs(s, o), tMax = Object.fromEntries(theirs.map((x) => [x.k, x.max]));
    const myMax = (k) => (mine[k] ? mine[k].bag + mine[k].store : 0), theirMax = (k) => tMax[k] || 999;
    const j = twJudge(s, o), gV = twVal(tw.give), wV = twVal(tw.get);
    const pos = j.verdict === 'empty' ? 50 : Math.max(3, Math.min(97, 50 + Math.log2(Math.max(0.05, j.ratio) / (j.bar || 1)) * 30));
    const word = { good: 'Gladly', fair: 'Fair deal', bad: 'No deal', empty: 'Pick goods', person: 'Your call' }[j.verdict];
    const nG = Object.keys(tw.give).length, nW = Object.keys(tw.get).length;
    const sendLabel = !nG && !nW ? 'Offer trade' : !nW ? 'Give as a gift' : !nG ? 'Ask for it' : 'Offer trade';
    const sendDis = !nG && !nW; // a bad deal can still be sent: they just say no
    const wants = o.ai && HV.AI ? HV.AI.wishes(s, o) : {};
    const trait = o.ai ? { honest: 'honest', steady: 'steady', civic: 'community-minded', greedy: 'drives a hard bargain', lazy: 'easy-going' }[o.ai.trait] : '';
    // pickers
    let list = '';
    if (tw.tab === 'theirs') {
      list = theirs.length ? theirs.map((x) => twCard('get', x.k, `${x.sub} · worth ${twFmt(C.VALUES[x.k] || 0)}`, x.max)).join('')
        : `<p class="note">${esc(o.name)} has nothing spare right now. Ask for something under Search.</p>`;
    } else if (tw.tab === 'mine') {
      const ks = Object.keys(mine).sort((a, b) => (wants[b] ? 1 : 0) - (wants[a] ? 1 : 0) || C.ITEMS[a].name.localeCompare(C.ITEMS[b].name));
      list = ks.length ? ks.map((k) => { const h = mine[k]; return twCard('give', k, `${h.bag ? h.bag + ' in bag' : ''}${h.bag && h.store ? ' · ' : ''}${h.store ? h.store + ' stored' : ''} · worth ${twFmt(C.VALUES[k] || 0)}`, h.bag + h.store, wants[k]); }).join('')
        : '<p class="note">You have nothing to give.</p>';
    } else {
      const t = tw.q.trim().toLowerCase();
      const hits = t ? Object.keys(C.ITEMS).filter((k) => C.ITEMS[k].name.toLowerCase().includes(t)).sort((a, b) => C.ITEMS[a].name.toLowerCase().indexOf(t) - C.ITEMS[b].name.toLowerCase().indexOf(t)).slice(0, 12) : E.popularItems(s);
      list = `<input id="tw-q" type="search" placeholder="Search any item to ask for…" autocomplete="off" value="${esc(tw.q)}">` + (hits.length ? hits.map((k) => twCard('get', k, `worth ${twFmt(C.VALUES[k] || 0)}`, 999)).join('') : '<p class="note">No item matches.</p>');
    }
    const side = (key, title, bag, maxOf, empty) => `<div class="twside"><div class="twsh"><span>${title}</span><small>worth ${twFmt(twVal(bag))}</small></div>${Object.keys(bag).length ? Object.entries(bag).map(([k, n]) => twLine(key, k, n, maxOf(k))).join('') : `<p class="twempty">${empty}</p>`}</div>`;
    return `<div class="tw">
      <div class="twtop"><span class="twav" style="--pc:${o.color}">${esc(o.name[0].toUpperCase())}</span><div class="grow"><h2>${esc(o.name)}</h2><small>${o.ai ? 'AI villager · ' + trait : 'Player'}${o.revealed ? ' · ' + C.CLASSES[o.cls].name : ''}</small></div><button id="mclose" class="small" aria-label="Close">✕</button></div>
      <div class="twdeal">
        ${side('give', 'You give', tw.give, myMax, 'Tap your goods below')}
        <div class="twswap" aria-hidden="true">⇄</div>
        ${side('get', 'You get', tw.get, theirMax, 'Tap their goods below')}
      </div>
      <div class="judge ${j.verdict === 'person' ? 'fair' : j.verdict}">
        <div class="jtop"><span class="jdot" aria-hidden="true"></span><b>${word}</b><span class="mute">${o.ai ? '· ' + esc(o.name) : ''}</span>${o.ai && nW ? '<button class="small twfair" data-twfair="1">⚖ Make it fair</button>' : ''}</div>
        ${j.verdict !== 'person' ? `<div class="jbar" aria-hidden="true"><span class="jzone bad"></span><span class="jzone fair"></span><span class="jzone good"></span><span class="jmark" style="left:${pos}%"></span></div>` : ''}
        <small>${tw.note ? esc(tw.note) : j.reason}${j.verdict === 'person' && (gV || wV) ? ` You give ${twFmt(gV)} for ${twFmt(wV)}.` : ''}</small>
      </div>
      <div class="twsend"><button class="primary" id="sendtrade" data-to="${o.id}"${sendDis ? ' disabled' : ''}>${sendLabel}</button>${nG || nW ? '<button class="link" data-twclear="1">Clear</button>' : ''}<small class="mute">${o.ai ? 'Answered at once.' : 'Your goods wait set aside until they answer.'}${E.inVillage(p) ? ' Storage counts.' : ''}</small></div>
      <div class="twtabs" role="tablist">${[['theirs', 'Theirs', theirs.length], ['mine', 'Yours', Object.keys(mine).length], ['any', 'Search']].map(([k, l, n]) => `<button role="tab" aria-selected="${tw.tab === k}" class="${tw.tab === k ? 'on' : ''}" data-twtab="${k}">${l}${n ? ' <small>' + n + '</small>' : ''}</button>`).join('')}</div>
      <div class="twgrid">${list}</div>
    </div>`;
  }
  function twSend(s, p, o) {
    const give = { ...tw.give }, want = { ...tw.get }, before = { ...p.inv };
    if (!dispatch({ type: 'offerTrade', to: o.id, give, want })) return;
    const s2 = st(), p2 = s2.players[me];
    const pending = (s2.trades || []).some((t) => t.from === me && t.to === o.id && JSON.stringify(t.want) === JSON.stringify(want));
    const got = Object.keys(want).length && Object.entries(want).every(([k, n]) => (p2.inv[k] || 0) >= (before[k] || 0) + n - (give[k] || 0));
    if (o.ai && !pending) {
      if (got || !Object.keys(want).length) { tw = null; modal = null; renderModal(); render(); toast((Object.keys(want).length ? '🤝 ' + o.name + ' accepted. You got ' + E.fmtItems(want) + '.' : '🎁 ' + o.name + ' thanks you for the gift.')); return; }
      tw.note = o.name + ' said no this time.'; renderModal(); render(); return;
    }
    tw = null; modal = null; renderModal(); render(); toast('Offer sent to ' + o.name + '. Your goods are set aside until they answer.');
  }
  document.addEventListener('input', (e) => {
    if (e.target.id === 'chatin') { chatDraft = e.target.value; return; }
    if (e.target.id === 'tw-q' && tw) { tw.q = e.target.value; const pos = e.target.selectionStart; renderModal(); const i = document.getElementById('tw-q'); if (i) { i.focus(); i.setSelectionRange(pos, pos); } return; }
    if (e.target.id === 'mq') { marketQ = e.target.value; const pos = e.target.selectionStart; renderPane(); const i = document.getElementById('mq'); if (i) { i.focus(); i.setSelectionRange(pos, pos); } return; }
    if (e.target.id === 'bq') { boardQ = e.target.value; const pos = e.target.selectionStart; renderPane(); const i = document.getElementById('bq'); if (i) { i.focus(); i.setSelectionRange(pos, pos); } return; }
    if (e.target.id === 'pq' && postSt) { postSt.q = e.target.value; const pos = e.target.selectionStart; renderModal(); const i = document.getElementById('pq'); if (i) { i.focus(); i.setSelectionRange(pos, pos); } return; }
  });

  // ---------- events ----------
  document.addEventListener('click', (e) => {
    const hpb = e.target.closest('[data-hpay]'); if (hpb) { const x = (P().hires || []).find((y) => y.id === hpb.dataset.hpay); hpay = x && x.pay ? { ...x.pay } : { item: null, n: 1 }; modal = 'hpay:' + hpb.dataset.hpay; renderModal(); return; }
    const hpi = e.target.closest('[data-hpi]'); if (hpi && modal && modal.startsWith('hpay:')) { const k = hpi.dataset.hpi || null, x = (P().hires || []).find((y) => y.id === modal.slice(5)); hpay = { item: k, n: k ? Math.ceil(E.handAsk(x) / (C.VALUES[k] || 1)) : 1 }; renderModal(); return; }
    const hpn = e.target.closest('[data-hpn]'); if (hpn && modal && modal.startsWith('hpay:')) { const d = hpn.dataset.hpn; hpay.n = d.startsWith('fair:') ? +d.slice(5) : Math.max(1, hpay.n + +d); renderModal(); return; }
    const op0 = e.target.closest('[data-opay]'); if (op0) { outPay = op0.dataset.opay; renderPane(); return; }
    const gf = e.target.closest('[data-gift]'); if (gf) { giftSt = { item: gf.dataset.gift, n: 1 }; renderModal(); return; }
    const gn = e.target.closest('[data-giftn]'); if (gn) { giftSt.n = Math.max(1, Math.min(P().inv[giftSt.item] || 1, giftSt.n + +gn.dataset.giftn)); renderModal(); return; }
    const dv = e.target.closest('[data-vote]'); if (dv) { if (dispatch({ type: 'voteMayor', pid: dv.dataset.vote })) render(); return; }
    const hp = e.target.closest('[data-hpop]'); if (hp) { modal = hp.dataset.hpop; renderModal(); return; }
    const ml = e.target.closest('[data-meal]'); if (ml) { if (dispatch({ type: 'chooseMeal', item: ml.dataset.meal })) { modal = null; renderModal(); dispatch({ type: 'done' }); render(); } return; }
    const vg2 = e.target.closest('[data-vgo2]'); if (vg2) { modal = null; renderModal(); vtab = vg2.dataset.vgo2; ls.set('hexhaven.vtab', vtab); showPanel('village'); render(); return; }
    // storage amounts
    const bq = e.target.closest('[data-bq]'); if (bq) { const [pid, it, d, max] = bq.dataset.bq.split('|'), key = pid + '|' + it; buildQty[key] = Math.max(1, Math.min(+max, (buildQty[key] || +max) + +d)); renderPane(); return; }
    const tg = e.target.closest('[data-tabgo]'); if (tg) { modal = null; renderModal(); showPanel(tg.dataset.tabgo); render(); return; }
    if (e.target.closest('[data-gotr]')) { showPanel('here'); renderTabs(); renderPane(); render(); return; }
    const cs = e.target.closest('[data-csay]'); if (cs) { chatSend(cs.dataset.csay); return; }
    if (e.target.id === 'chatsend') { chatSend((document.getElementById('chatin') || {}).value); return; }
    const ht = e.target.closest('[data-htab]'); if (ht) { homeTab = ht.dataset.htab; ls.set('hexhaven.htab', homeTab); renderPane(); return; }
    const so = e.target.closest('[data-sopen]'); if (so) { stashOpen[so.dataset.sopen] = !stashOpen[so.dataset.sopen]; renderPane(); return; }
    if (e.target.closest('[data-storeall]')) { const p = P(); let n = 0; for (const [k, q] of storeAllPlan(p)) { try { store.dispatch({ type: 'stash', dir: 'in', item: k, n: q, pid: me }); n += q; } catch (err) { toast(err.message, true); break; } } if (n) toast('Stored ' + n + ' goods.'); render(); return; }
    const sq = e.target.closest('[data-sq]'); if (sq) { const k = sq.dataset.sq, p = P(), max = Math.max(p.inv[k] || 0, p.storage[k] || 0, (p.campStash || {})[k] || 0); stashQty[k] = sq.dataset.d === 'all' ? max : Math.max(1, Math.min(max, (stashQty[k] || 1) + +sq.dataset.d)); renderPane(); return; }
    // trade board
    const bv = e.target.closest('[data-bview]'); if (bv) { boardView = bv.dataset.bview; renderPane(); return; }
    const vg = e.target.closest('[data-vgo]'); if (vg) { vtab = vg.dataset.vgo; ls.set('hexhaven.vtab', vtab); renderPane(); document.getElementById('pane').scrollTop = 0; return; }
    const fairLot = (item, pi) => { const a = C.VALUES[item] || 1, b = pi === 'coin' ? 1 : C.VALUES[pi] || 1; return a >= b ? { n: 1, pn: Math.max(1, Math.round(a / b)) } : { n: Math.max(1, Math.round(b / a)), pn: 1 }; };
    const pst = e.target.closest('[data-post]'); if (pst) {
      const [kind, item] = pst.dataset.post.split(':'), p = P();
      const pi = E.coinsOn(st()) ? 'coin' : item === 'bread' ? 'wood' : 'bread';
      const f = item ? fairLot(item, pi) : { n: 1, pn: 1 };
      postSt = { kind, item: item || null, pi, n: f.n, pn: f.pn, lots: kind === 'sell' ? Math.max(1, Math.floor((p.storage[item] || 0) / f.n)) : 1, q: '' };
      modal = 'post'; renderModal(); return;
    }
    const ps = e.target.closest('[data-pst]'); if (ps && postSt) { postSt[ps.dataset.pst] = Math.max(1, postSt[ps.dataset.pst] + +ps.dataset.d); renderModal(); return; }
    const pit = e.target.closest('[data-pitem]'); if (pit && postSt) { postSt.item = pit.dataset.pitem; if (postSt.pi === postSt.item) postSt.pi = postSt.item === 'bread' ? 'wood' : 'bread'; Object.assign(postSt, fairLot(postSt.item, postSt.pi)); renderModal(); return; }
    const pp = e.target.closest('[data-ppay]'); if (pp && postSt) { postSt.pi = pp.dataset.ppay; if (postSt.item) { const f = fairLot(postSt.item, postSt.pi); postSt.pn = Math.max(1, Math.round(f.pn * postSt.n / f.n)); } renderModal(); return; }
    // offers inside the trade window
    const oc = e.target.closest('[data-ocat]'); if (oc) { orderCat = oc.dataset.ocat; renderModal(); return; }
    const op = e.target.closest('[data-order]'); if (op) { if (dispatch({ type: 'orderHand', hid: op.dataset.hid, order: JSON.parse(op.dataset.order) })) { modal = null; renderModal(); render(); } return; }
    const gt = e.target.closest('[data-gtool]'); if (gt) { if (dispatch({ type: 'giveHandTool', hid: gt.dataset.hid, item: gt.dataset.gtool })) { modal = null; renderModal(); render(); } return; }
    const rb = e.target.closest('[data-repair]');
    if (rb) { modal = 'repair:' + rb.dataset.repair; renderModal(); return; }
    const tb = e.target.closest('[data-trade]');
    if (tb) { twOpen(tb.dataset.trade); return; }
    // trade window
    const twa = e.target.closest('[data-twadd]'); if (twa && tw) { const [sd, k, mx] = twa.dataset.twadd.split('|'); if ((tw[sd][k] || 0) >= +(mx || 999)) { tw.note = sd === 'get' ? 'That is all they have spare.' : 'That is all you have.'; } else { tw[sd][k] = (tw[sd][k] || 0) + 1; tw.note = ''; } renderModal(); return; }
    const tws = e.target.closest('[data-tws]'); if (tws && tw) { const [sd, k, d] = tws.dataset.tws.split('|'); if (d === 'x') delete tw[sd][k]; else { tw[sd][k] = Math.max(0, (tw[sd][k] || 0) + +d); if (!tw[sd][k]) delete tw[sd][k]; } tw.note = ''; renderModal(); return; }
    const twt = e.target.closest('[data-twtab]'); if (twt && tw) { tw.tab = twt.dataset.twtab; renderModal(); if (tw.tab === 'any') { const q = document.getElementById('tw-q'); if (q) q.focus(); } return; }
    if (e.target.closest('[data-twfair]') && tw) { const s = st(); twFair(s, P(), s.players[tw.to]); renderModal(); return; }
    if (e.target.closest('[data-twclear]') && tw) { tw.give = {}; tw.get = {}; tw.note = ''; renderModal(); return; }
    const hb = e.target.closest('[data-help]');
    if (hb) { modal = 'help:' + hb.dataset.help; renderModal(); return; }
    const tpo = e.target.closest('[data-topop]'); if (tpo) { modal = 'top:' + tpo.dataset.topop; renderModal(); return; }
    const cgo = e.target.closest('[data-cgo]'); if (cgo) { modal = null; renderModal(); ctab = cgo.dataset.cgo; showPanel('char'); render(); return; }
    if (e.target.closest('[data-paypop]')) { modal = 'paywith'; renderModal(); return; }
    const pc = e.target.closest('[data-pay]'); if (pc) { payWith = pc.dataset.pay; if (modal === 'paywith') { modal = null; renderModal(); } renderPane(); return; }
    const mqb = e.target.closest('[data-mqty]'); if (mqb) { const [k, d] = mqb.dataset.mqty.split('|'); mQty[k] = Math.max(1, (mQty[k] || (k === 'crude_arrow' ? 10 : 1)) + +d); renderPane(); return; }
    const mm = e.target.closest('[data-mmode]');
    if (mm) { marketMode = mm.dataset.mmode; renderPane(); return; }
    const mc = e.target.closest('[data-mcat]');
    if (mc) { marketCat = mc.dataset.mcat; renderPane(); return; }
    const pl = e.target.closest('[data-proposelaw]');
    if (pl) { const sel = document.querySelector('.lawval[data-law="' + pl.dataset.proposelaw + '"]'); if (dispatch({ type: 'propose', kind: 'enact', law: pl.dataset.proposelaw, value: sel ? +sel.value : undefined })) render(); return; }
    const fb = e.target.closest('[data-bag]');
    if (fb) { bagFilter = fb.dataset.bag; renderPane(); return; }
    const sb = e.target.closest('[data-sub]');
    if (sb) { const [g, id] = sb.dataset.sub.split(':'); if (g === 'v') { vtab = id; ls.set('hexhaven.vtab', id); } else { ctab = id; ls.set('hexhaven.ctab', id); } renderPane(); document.getElementById('pane').scrollTop = 0; return; }
    const il = e.target.closest('[data-item]');
    if (il) { modal = 'item:' + il.dataset.item; renderModal(); return; }
    const t = e.target.closest('button, [data-close]');
    if (!t) { if (e.target.classList && e.target.classList.contains('modal') && st() && humans(st()).length) { if (modal === 'season') ls.set('hexhaven.seen.' + me, String(st().season)); modal = null; renderModal(); } return; }
    if (t.dataset.a && JSON.parse(t.dataset.a).type === '_routine') { pendingRoutine = JSON.parse(t.dataset.a).act; modal = 'routine'; renderModal(); return; }
    if (t.dataset.seasons !== undefined) { if (dispatch({ type: 'setRoutine', act: pendingRoutine, seasons: +t.dataset.seasons })) { modal = null; render(); } return; }
    if (t.dataset.a) { const a = JSON.parse(t.dataset.a); if (dispatch(a)) { if (a.type === 'takeHandTool' && modal && modal.startsWith('tool:')) { modal = null; renderModal(); }
        if ((['repairOwn', 'useKit', 'marketRepair', 'askSmith', 'postRepair'].includes(a.type) || (a.type === 'craft' && modal && modal.startsWith('repair:'))) && modal && (modal.startsWith('repair:') || modal.startsWith('item:'))) { modal = null; renderModal(); } if (a.type === 'move') { sel = null; centerOnMe(); } render(); } return; }
    if (t.dataset.skill) { modal = 'skill:' + t.dataset.skill; renderModal(); return; }
    if (t.dataset.tab) { tab = t.dataset.tab; renderTabs(); renderPane(); document.getElementById('pane').scrollTop = 0; return; }
    if (t.dataset.mnav) {
      const id = t.dataset.mnav, same = id === 'map' ? mview === 'map' : mview !== 'map' && tab === id;
      if (id === 'map') mview = 'map'; else showPanel(id);
      renderTabs(); renderPane(); if (!same) document.getElementById('pane').scrollTop = 0; else if (id === 'map') centerOnMe();
      if (id === 'map') applyView();
      return;
    }
    if (t.hasAttribute('data-close')) { sel = null; renderMap(); renderCard(); return; }
    switch (t.id) {
      case 'newworld': {
        const seed = document.getElementById('seed').value.trim() || 'hexhaven', n = +(document.getElementById('aicount') || {}).value || 0;
        store.newGame(seed); if (n) store.dispatch({ type: 'adminAddAI', n });
        modal = 'join'; render(); break;
      }
      case 'importbtn': case 'loadsave': {
        const txt = document.getElementById(t.id === 'importbtn' ? 'importtxt' : 'loadtxt').value;
        try { store.importJSON(txt); modal = null; built = false; me = firstHuman(st()); render(); toast('Save loaded.'); } catch (err) { toast(err.message || 'Could not read that save.', true); }
        break;
      }
      case 'pnamebtn': { if (dispatch({ type: 'namePlace', key: t.dataset.k, name: document.getElementById('pname').value })) render(); break; }
      case 'onamebtn': { if (dispatch({ type: 'nameOutpost', name: document.getElementById('oname').value })) render(); break; }
      case 'postgo': {
        const o = postSt; if (!o || !o.item) break;
        if (dispatch({ type: 'postOffer', kind: o.kind, item: o.item, n: o.n, priceItem: o.pi, priceN: o.pn, lots: o.lots })) { modal = null; postSt = null; renderModal(); boardView = 'mine'; render(); }
        break;
      }
      case 'joinbtn': {
        const name = document.getElementById('jname').value;
        const color = (document.querySelector('input[name=jcol]:checked') || {}).value;
        const cls = (document.querySelector('input[name=jcls]:checked') || {}).value;
        if (dispatch({ type: 'join', name, color, cls })) { modal = null; built = false; render(); centerOnMe(); showPanel('village'); render(); }
        break;
      }
      case 'ztown': case 'townview': case 'townback': mapMode = mapMode === 'town' ? 'mine' : 'town'; sel = null; renderMap(); renderCard(); renderPane(); break;
      case 'gotrades': showPanel('here'); renderTabs(); renderPane(); break;
      case 'sendtrade': { const s = st(); if (tw) twSend(s, P(), s.players[t.dataset.to]); break; }
      case 'ordpost': if (dispatch({ type: 'postOrder', item: document.getElementById('ordItem').value, n: +document.getElementById('ordN').value })) render(); break;
      case 'campbtn': if (dispatch({ type: 'campaign', text: document.getElementById('campIn').value })) render(); break;
      case 'mottobtn': if (dispatch({ type: 'setCrest', motto: document.getElementById('mottoIn').value })) render(); break;
      case 'mayorbtn': if (dispatch({ type: 'voteMayor', pid: document.getElementById('mayorpick').value || null })) render(); break;
      case 'defendbtn': if (dispatch({ type: 'defend', id: t.dataset.id, text: document.getElementById('defence').value })) render(); break;
      case 'accusebtn': { const g = (id) => document.getElementById(id).value; if (dispatch({ type: 'accuse', target: g('acWho'), punishment: g('acPun'), fine: +g('acFine'), crime: g('acCrime') || null, charge: g('acText') })) render(); break; }
      case 'stealbtn': { const [target, where, item] = document.getElementById('stealpick').value.split('|'); if (dispatch({ type: 'steal', target, where, item })) render(); break; }
      case 'postrepair': if (dispatch({ type: 'postRepair', item: document.getElementById('rpItem').value, feeItem: document.getElementById('rpFee').value, feeN: +document.getElementById('rpN').value })) render(); break;
      case 'postbox': if (dispatch({ type: 'postBox', feeItem: document.getElementById('bxItem').value, feeN: +document.getElementById('bxN').value })) render(); break;
      case 'listbtn': {
        const g = (id) => document.getElementById(id).value;
        if (dispatch({ type: 'list', item: g('lsItem'), per: +g('lsPer'), priceN: +g('lsN'), priceItem: g('lsPrice') })) render();
        break;
      }
      case 'donebtn': {
        const p = P();
        if (p.done) { dispatch({ type: 'done' }); render(); break; }
        if (!E.inVillage(p) && (p.inv.travel_ration || 0) > 0) { dispatch({ type: 'done' }); render(); break; }
        modal = 'meal'; renderModal(); break;
      }
      case 'mealskip': modal = null; renderModal(); dispatch({ type: 'done' }); render(); break;
      case 'menubtn': modal = 'menu'; renderModal(); paintCloud(); break;
      case 'syncnow': store.syncNow(); break;
      case 'mclose': modal = null; renderModal(); break;
      case 'hpaysave': if (dispatch({ type: 'setHandPay', hid: t.dataset.hid, item: hpay.item, n: hpay.n })) { modal = null; renderModal(); render(); } break;
      case 'seasonok': ls.set('hexhaven.seen.' + me, String(st().season)); modal = null; renderModal(); checkSeasonPopup(); break;
      case 'endseason': dispatch({ type: 'adminEndSeason' }); modal = null; render(); break;
      case 'addp': modal = 'join'; renderModal(); break;
      case 'invitebtn': { const n = +document.getElementById('invn').value || 1; if (dispatch({ type: 'adminAddAI', n })) { modal = null; renderModal(); render(); toast(n === 1 ? 'A new villager settles in.' : n + ' new villagers settle in.'); } break; }
      case 'copysave': { const ta = document.getElementById('savetxt'); ta.select(); navigator.clipboard.writeText(ta.value).then(() => toast('Save copied.'), () => toast('Select the text and copy it by hand.', true)); break; }
      case 'wipe': document.getElementById('wipeconfirm').innerHTML = '<button id="wipeyes" class="primary">Yes, delete it</button>'; break;
      case 'wipeyes': store.wipe(); modal = null; built = false; me = null; render(); break;
    }
  });
  document.addEventListener('toggle', (e) => {
    const d = e.target; if (!d.dataset || !d.dataset.sec) return;
    if (d.open) openSecs.add(d.dataset.sec); else openSecs.delete(d.dataset.sec);
    ls.set('hexhaven.open2', JSON.stringify([...openSecs]));
  }, true);
  document.addEventListener('change', (e) => {
    if (e.target.dataset && e.target.dataset.twq && tw) { const [sd, k] = e.target.dataset.twq.split('|'); const n = Math.max(0, Math.floor(+e.target.value || 0)); if (n) tw[sd][k] = n; else delete tw[sd][k]; tw.note = ''; renderModal(); return; }
    if (e.target.id === 'paywith') { payWith = e.target.value; renderPane(); return; }
    if (e.target.id === 'rpaywith') { repairPay = e.target.value; renderModal(); return; }
    if (e.target.id === 'craftready') { craftReadyOnly = e.target.checked; renderPane(); return; }
    if (e.target.id === 'who') {
      if (e.target.value === '+') { modal = 'join'; renderModal(); e.target.value = me; return; }
      me = e.target.value; ls.set('hexhaven.me', me); sel = null; centerOnMe(); render();
    }
  });
  document.addEventListener('keydown', (e) => {
    if (e.target && e.target.id === 'chatin' && e.key === 'Enter') { e.preventDefault(); chatSend(e.target.value); return; }
    if (e.key === 'Escape') { if (modal && st() && humans(st()).length) { if (modal === 'season') ls.set('hexhaven.seen.' + me, String(st().season)); modal = null; renderModal(); } else if (sel) { sel = null; renderMap(); renderCard(); } }
    if ((e.key === 'Enter' || e.key === ' ') && e.target.dataset && e.target.dataset.item) { e.preventDefault(); modal = 'item:' + e.target.dataset.item; renderModal(); }
    if (e.key === 'Enter' && e.target.id === 'jname') document.getElementById('joinbtn').click();
    if (e.key === 'Enter' && e.target.id === 'pname') document.getElementById('pnamebtn').click();
    if (e.key === 'Enter' && e.target.id === 'oname') document.getElementById('onamebtn').click();
  });

  // season timeout check
  setInterval(() => { const before = st() && st().season; store.tick(); if (st() && built) { if (st().season !== before) render(); else renderTop(); } }, 30000);
  store.tick();
  render();
}
