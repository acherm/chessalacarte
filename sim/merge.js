// node sim/merge.js — merges sim/parts/*.json into results.json and results.md (later files override same labels)
const fs = require('fs');
const byLabel = new Map();
for (const f of fs.readdirSync('sim/parts').filter(f => f.endsWith('.json')).sort()) for (const r of JSON.parse(fs.readFileSync('sim/parts/' + f))) byLabel.set(r.label, r);
const all = Array.from(byLabel.values());
const order = ['random vs random', 'greedy vs greedy', 'smart vs smart', 'smart vs random', 'random vs smart'];
all.sort((a, b) => order.indexOf(a.kinds.join(' vs ')) - order.indexOf(b.kinds.join(' vs ')) || a.label.localeCompare(b.label));
fs.writeFileSync('sim/results.json', JSON.stringify(all, null, 1));
const pct = x => (100 * x).toFixed(1) + '%';
let out = '| players | deck | rules | games | P0 wins | P1 wins | draws | median turns | 10%-90% | over in <=4 turns | over in <=10 turns | how games ended |\n|---|---|---|---|---|---|---|---|---|---|---|---|\n';
for (const r of all) { const [pl, dk, ru] = r.label.split(' | '); out += '| ' + [pl, dk.replace('deck=', ''), ru, r.games, pct(r.p0Wins), pct(r.p1Wins), pct(r.draws), r.medianTurns, r.q10 + '-' + r.q90, pct(r.within4), pct(r.within10), Object.entries(r.reasons).map(([k, v]) => k + ' ' + v).join(', ')].join(' | ') + ' |\n'; }
fs.writeFileSync('sim/results.md', out);
console.log(all.length + ' experiments merged');
