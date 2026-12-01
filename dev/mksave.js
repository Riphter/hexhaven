// Makes a test save for screenshots: a world played N seasons with 9 AI villagers and you.
// Writes dev/out/save.json and dev/out/me.txt (your player id).
// Usage: SEASONS=20 CLS=merchant node dev/mksave.js
// Edit the "tweak" section to set up whatever a screen needs (house, perks, sickness, roads...).
const fs = require('fs'), path = require('path');
const { E, AI, C } = require('./h.js');
const N = +(process.env.SEASONS || 20), CLS = process.env.CLS || 'merchant';
let now = Date.now(); const s = E.newWorld(process.env.SEED || 'shots', now);
E.apply(s, { type: 'adminAddAI', n: 9 }, now);
E.apply(s, { type: 'join', name: 'Riph', color: '#e4572e', cls: CLS }, now);
const me = s.order.find((id) => !s.players[id].ai); AI.run(s, now);
for (let i = 0; i < N; i++) { now += 1000; try { E.apply(s, { type: 'done', pid: me }, now); } catch (e) {} AI.run(s, now); }
const p = s.players[me];
// ---- tweak (examples, change freely) ----
p.starter_q = null; p.guide = 6; p.ap = 50;
// p.house = true; p.pens = { chicken: 4, sheep: 2 };
// p.skills.cooking = C.xpForLevel(41);
// s.village.sick = { n: 5, age: 1 };
// p.pos = s.outpost; p.known[s.outpost] = 1;
// ------------------------------------------
const out = path.join(__dirname, 'out'); fs.mkdirSync(out, { recursive: true });
fs.writeFileSync(path.join(out, 'save.json'), JSON.stringify(s));
fs.writeFileSync(path.join(out, 'me.txt'), me);
console.log('saved season', s.season, E.eraName(s), '->', path.join(out, 'save.json'));
