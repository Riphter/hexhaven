// Quick automatic test (runs in seconds, also on GitHub after every change).
// Builds 2 worlds with 9 AI villagers + 1 player, plays 30 seasons, and fails if
// anything throws, the village never grows past Camp, or a save can't round-trip.
// Usage: node dev/smoke.js
const { E, AI } = require('./h.js');
let fail = 0;
for (const seed of ['smoke1', 'smoke2']) {
  try {
    let now = Date.now();
    const s = E.newWorld(seed, now);
    E.apply(s, { type: 'adminAddAI', n: 9 }, now);
    E.apply(s, { type: 'join', name: 'Tester', color: '#000001', cls: 'rogue' }, now);
    const me = s.order.find((id) => !s.players[id].ai);
    AI.run(s, now);
    for (let i = 0; i < 30; i++) {
      now += 1000;
      try { E.apply(s, { type: 'done', pid: me }, now); } catch (e) { /* refusing an action is fine */ }
      AI.run(s, now);
    }
    const copy = JSON.parse(JSON.stringify(s));
    if (E.migrate) E.migrate(copy);
    const era = E.era(s);
    console.log(seed, 'season', s.season, 'era', E.eraName ? E.eraName(s) : era, 'pop', s.village.pop);
    if (s.season < 30) { console.log('  FAIL: seasons did not advance'); fail++; }
    if (era < 1) { console.log('  FAIL: never reached Hamlet in 30 seasons'); fail++; }
  } catch (e) { console.log(seed, 'FAIL: crashed:', e.stack); fail++; }
}
console.log(fail ? 'SMOKE TEST FAILED' : 'smoke test ok');
process.exit(fail ? 1 : 0);
