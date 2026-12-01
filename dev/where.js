// Live code map: finds where things are defined, with file and line. Never goes out of date.
// Usage: node dev/where.js            -> outline of every file (section headers)
//        node dev/where.js road        -> every definition whose name contains "road"
//        node dev/where.js C.ROADS     -> exact name
const fs = require('fs'), path = require('path');
const dir = path.join(__dirname, '..', 'js');
const q = (process.argv[2] || '').toLowerCase();
const DEF = /^\s*(?:(C|E|A|AI|U)\.([A-Za-z_$][\w$]*)\s*=|function\s+([A-Za-z_$][\w$]*)\s*\(|const\s+([A-Za-z_$][\w$]*)\s*=\s*(?:\(|async|function|[a-z_$][\w$]*\s*=>))/;
const SEC = /^\s*\/\/\s*-{3,}\s*(.+?)\s*-{3,}/;
for (const f of fs.readdirSync(dir).filter((x) => x.endsWith('.js'))) {
  const lines = fs.readFileSync(path.join(dir, f), 'utf8').split('\n'); const hits = [];
  lines.forEach((l, i) => {
    if (!q) { const m = l.match(SEC); if (m) hits.push(`${String(i + 1).padStart(5)}  ${m[1]}`); return; }
    const m = l.match(DEF); if (!m) return;
    const name = m[1] ? m[1] + '.' + m[2] : (m[3] || m[4]);
    if (name.toLowerCase().includes(q)) hits.push(`${String(i + 1).padStart(5)}  ${name}`);
  });
  if (hits.length) console.log(`== js/${f} (${lines.length} lines)\n` + hits.join('\n'));
}
