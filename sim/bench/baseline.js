// node sim/bench/baseline.js [--file positions.jsonl] [--reps 3] [--jobs 4] [--out baseline.jsonl]
// The three AIs answer every position of the set; their answers are scored like anyone's (lib.js: scoreLine).
// Gives the reference figures a language model is compared with, and checks the scorer: every answer must be legal.
// Writes one record per answer (baseline.jsonl) and the summary table (baseline.md). The same command gives the same files.
const fs = require('fs');
const { fork } = require('child_process');
const E = require('../../src/engine.js');
const AI = require('../../src/ai.js');
const L = require('./lib.js');

const args = process.argv.slice(2);
const arg = (k, d) => { const i = args.indexOf('--' + k); return i >= 0 ? args[i + 1] : d; };
const REPS = Number(arg('reps', 3)), JOBS = Number(arg('jobs', 4)), SHARD = arg('shard', '').split('/').map(Number);
const OUT = arg('out', L.FILE.replace('positions', 'baseline'));
const PLAYERS = ['random', 'greedy', 'smart'], AI_OPTS = { winNodes: 40000, riskLen: 4, riskNodes: 3000 }; // the smart AI of the campaigns (sim/run.js)
const items = L.load(arg('file'));

function answers(k) { // item number k: random and greedy REPS times each, smart once
  const item = items[k], out = [];
  for (const player of PLAYERS) for (let rep = 0; rep < (player === 'smart' ? 1 : REPS); rep++) {
    const G = L.rebuild(item), turn = G.turn, from = G.log.length;
    const agent = AI.makeAgent(player, E.mulberry32(item.seed * 31 + rep * 7 + k), AI_OPTS);
    while (!G.result && G.turn === turn) E.apply(G, agent.act(G));
    out.push(L.record(item, player, rep, G.log.slice(from).filter(l => l.type === 'move').map(l => l.san)));
  }
  return out;
}

if (SHARD.length === 2) { // a child: its share of the items, sent back to the parent
  const out = [];
  items.forEach((_, k) => { if (k % SHARD[1] === SHARD[0]) out.push([k, answers(k)]); });
  process.send(out);
} else {
  const parts = [];
  let left = JOBS;
  for (let i = 0; i < JOBS; i++) fork(__filename, args.concat(['--shard', i + '/' + JOBS])).on('message', m => parts.push(...m)).on('exit', code => {
    if (code) process.exitCode = 1;
    if (--left) return;
    const records = parts.sort((a, b) => a[0] - b[0]).flatMap(p => p[1]), md = L.table(items, records, PLAYERS);
    fs.writeFileSync(OUT, records.map(r => JSON.stringify(r)).join('\n') + '\n');
    fs.writeFileSync(OUT.replace(/\.jsonl$/, '.md'), md);
    console.log(md);
    const bad = records.filter(r => !r.legal);
    if (bad.length) { console.log(bad.length + ' answers of the AIs were scored as not legal: the scorer and the engine disagree, e.g. ' + JSON.stringify(bad[0])); process.exitCode = 1; }
  });
}
