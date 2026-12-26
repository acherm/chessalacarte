// node sim/bench/build.js [--size 80] [--rounds 400] [--out file]
// Makes the position set: decisions taken from games between the three AIs, each with exact facts (lib.js: label).
// For every variant and every number card n, it looks for as many decisions where a win exists in the series as
// decisions where none does, about --size per variant in all. One process per variant; the same command always gives the same file.
const fs = require('fs');
const { fork } = require('child_process');
const E = require('../../src/engine.js');
const AI = require('../../src/ai.js');
const L = require('./lib.js');

const args = process.argv.slice(2);
const arg = (k, d) => { const i = args.indexOf('--' + k); return i >= 0 ? args[i + 1] : d; };
const SIZE = Number(arg('size', 80)), ROUNDS = Number(arg('rounds', 400)), OUT = arg('out', L.FILE), ONLY = arg('variant', '');
const NAMES = Object.keys(L.VARIANTS);

// Who played the games the decisions come from. Games with the smart AI are slow and short: fewer of them.
const SOURCES = [['smart', 'smart'], ['smart', 'greedy'], ['greedy', 'smart'], ['greedy', 'greedy'], ['greedy', 'random'], ['random', 'greedy'], ['random', 'random']];
const SMART_ROUNDS = 60, PER_GAME = 2, AI_OPTS = { winNodes: 30000, riskLen: 3, riskNodes: 1200 };

/** One game; returns its decisions (a number card was just drawn), each as the list of actions that leads to it. */
function decisions(rules, kinds, seed) {
  const G = E.newGame(rules, seed), rng = E.mulberry32(seed * 7919 + 13);
  const agents = kinds.map(k => AI.makeAgent(k, rng, AI_OPTS));
  const out = [];
  for (let guard = 0; !G.result && guard < 100000; guard++) {
    E.apply(G, agents[E.actor(G)].act(G));
    if (L.atDecision(G) && G.history[G.history.length - 1] === 'd')
      out.push({ actions: G.history.slice(), n: G.n, turn: G.turn, player: E.actor(G), colour: G.pos.stm, key: E.posKey(G.pos) + G.pos.stm + G.n });
  }
  for (const d of out) d.taken = !!G.result && G.result.turn === d.turn && G.result.winner === d.player; // the player went on to win in that turn
  return out;
}

/** The items of one variant, and the line of the report about it. */
function collect(variant) {
  const rules = L.VARIANTS[variant], vi = NAMES.indexOf(variant);
  const ns = E.normalizeCfg(rules).numbersAvail, per = Math.round(SIZE / (2 * ns.length));
  const cell = (n, win) => n + (win ? ' win' : ' none'), got = {}, seen = new Set();
  for (const n of ns) for (const w of [true, false]) got[cell(n, w)] = [];
  const open = n => got[cell(n, true)].length < per || got[cell(n, false)].length < per;
  let games = 0, dropped = 0;
  for (let r = 0; r < ROUNDS && ns.some(open); r++) SOURCES.forEach((kinds, si) => {
    if (kinds.includes('smart') && r >= SMART_ROUNDS) return;
    const seed = 100000 + vi * 10000 + si * 1000 + r, pick = E.mulberry32(seed ^ 0x5bd1e995);
    const ds = decisions(rules, kinds, seed);
    games++;
    for (let i = ds.length - 1; i > 0; i--) { const j = Math.floor(pick() * (i + 1)); [ds[i], ds[j]] = [ds[j], ds[i]]; } // any moment of the game, not the first ones
    let used = 0;
    for (const d of ds) {
      if (used >= PER_GAME) break;
      if (!open(d.n) || seen.has(d.key)) continue;
      const G = L.rebuild({ rules, seed, actions: d.actions }), quick = L.label(G, true);
      if (!quick) { dropped++; continue; }
      const list = got[cell(d.n, quick.exists)];
      if (list.length >= per) continue;
      const win = L.label(G); // the full label only for a decision that is kept
      if (!win) { dropped++; continue; }
      seen.add(d.key); used++;
      const legalFirst = win.legalFirst; delete win.legalFirst;
      const range = d.n === 1 && !win.exists ? L.threatRange({ rules, seed, actions: d.actions }) : null; // what each move leaves: only cheap for one move
      list.push({ variant, rules, seed, actions: d.actions, source: kinds.join(' vs '), turn: d.turn, player: d.player, colour: d.colour ? 'black' : 'white',
        swapped: G.whiteHolder !== 0, n: d.n, fen: L.fen(G.pos, d.colour), check: G.cfg.winCondition === 'checkmate' && E.inCheck(G.pos, d.colour), legalFirst, win, taken: d.taken, ...(range ? { threat: range } : {}) });
    }
  });
  const items = [];
  for (const n of ns) for (const w of [true, false]) got[cell(n, w)].forEach((it, i) => items.push(Object.assign({ id: variant + '-' + String(items.length + 1).padStart(3, '0'), pilot: i === 0 }, it)));
  return { items, line: variant.padEnd(12) + String(games).padEnd(7) + String(items.length).padEnd(7) + Object.entries(got).map(([c, l]) => c + ' ' + l.length).join(', ') + (dropped ? '  (' + dropped + ' left out: search budget)' : '') };
}

if (ONLY) process.send(collect(ONLY)); // a child: one variant
else {
  const done = {};
  console.log('variant     games  items  per number card: decisions with a win in the series / with none (wanted: ' + SIZE + ' per variant, evenly)');
  for (const v of NAMES) fork(__filename, args.concat(['--variant', v])).on('message', m => { done[v] = m; console.log(m.line); }).on('exit', code => {
    if (code) { process.exitCode = 1; return; }
    if (NAMES.some(x => !done[x])) return;
    const items = NAMES.flatMap(x => done[x].items);
    fs.writeFileSync(OUT, items.map(it => JSON.stringify(it)).join('\n') + '\n');
    console.log(items.length + ' positions (' + items.filter(it => it.pilot).length + ' marked pilot) written to ' + OUT);
  });
}
