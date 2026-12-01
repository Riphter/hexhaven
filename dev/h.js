// Loads the game rules (content, engine, ai) into Node so the dev scripts can run worlds without a browser.
// Usage in a script: const {E,AI,C} = require('./h.js');
const path = require('path');
const dir = process.env.HXP || path.join(__dirname, '..', 'js');
globalThis.window = globalThis;
for (const f of ['content', 'engine', 'ai']) require(path.join(dir, f + '.js'));
const { Engine: E, AI } = globalThis.HV;
module.exports = { E, AI, C: globalThis.HV.C };
