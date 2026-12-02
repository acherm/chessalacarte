// node sim/run.js [--games N] [--out file.json] [--only substring]
// AI-vs-AI experiments: how quickly do Chess à la Carte games end, under which rules/decks?
const fs = require('fs');
const path = require('path');
const E = require('../src/engine.js');
const AI = require('../src/ai.js');

const args = process.argv.slice(2);
const arg = (k, d) => { const i = args.indexOf('--' + k); return i >= 0 ? args[i + 1] : d; };
const GAMES = Number(arg('games', 200));
const ONLY = arg('only', '');
const SHARD = arg('shard', '0/1').split('/').map(Number);
const OUT = arg('out', path.join(__dirname, 'results.json'));

function playGame(cfg, kinds, seed, aiOpts) {
  const G = E.newGame(cfg, seed);
  const rng = E.mulberry32(seed * 7919 + 13);
  const agents = kinds.map(k => AI.makeAgent(k, rng, aiOpts));
  let guard = 0;
  while (!G.result && guard++ < 100000) E.apply(G, agents[E.actor(G)].act(G));
  const moves = G.log.filter(l => l.type === 'move').length;
  const last = G.result.card || 'no card';
  return { winner: G.result.winner, reason: G.result.reason, turns: G.turn + (G.result.winner !== null ? 1 : 0), moves, lastCard: last, redraws: G.stats.redraws };
}

const median = a => { const s = a.slice().sort((x, y) => x - y); return s.length ? s[Math.floor(s.length / 2)] : 0; };
const quant = (a, q) => { const s = a.slice().sort((x, y) => x - y); return s.length ? s[Math.min(s.length - 1, Math.floor(q * s.length))] : 0; };
const pct = x => (100 * x).toFixed(1) + '%';

function experiment(label, cfg, kinds, n, aiOpts) {
  const t0 = Date.now(), rs = [];
  for (let i = 0; i < n; i++) rs.push(playGame(cfg, kinds, 1000 + i, aiOpts));
  const turns = rs.map(r => r.turns), decisive = rs.filter(r => r.winner !== null);
  const reasons = {}, lastCards = {};
  for (const r of rs) reasons[r.reason] = (reasons[r.reason] || 0) + 1;
  for (const r of decisive) lastCards[r.lastCard] = (lastCards[r.lastCard] || 0) + 1;
  const hist = {};
  for (const t of turns) { const k = t <= 10 ? String(t) : t <= 20 ? '11-20' : t <= 50 ? '21-50' : t <= 100 ? '51-100' : '>100'; hist[k] = (hist[k] || 0) + 1; }
  return {
    label, cfg, kinds, games: n,
    p0Wins: rs.filter(r => r.winner === 0).length / n, p1Wins: rs.filter(r => r.winner === 1).length / n, draws: rs.filter(r => r.winner === null).length / n,
    medianTurns: median(turns), meanTurns: turns.reduce((a, b) => a + b, 0) / n, q10: quant(turns, 0.1), q90: quant(turns, 0.9),
    within4: turns.filter(t => t <= 4).length / n, within10: turns.filter(t => t <= 10).length / n,
    meanMoves: rs.reduce((a, r) => a + r.moves, 0) / n, reasons, lastCards, hist, seconds: (Date.now() - t0) / 1000,
  };
}

const RULES = {
  'default (checkmate, check ends series)': {},
  'lastOnly (Italian)': { checkInSeries: 'lastOnly' },
  'free checks': { checkInSeries: 'free' },
  'card-mate (skip in check loses)': { checkEvasion: 'lose' },
  'kingCapture (Giri)': { winCondition: 'kingCapture' },
  'checkmate can be escaped by a card': { mateEscape: 'card' },
};
const plan = [];
for (const pairing of [['random', 'random'], ['greedy', 'greedy'], ['smart', 'smart'], ['smart', 'random'], ['random', 'smart']])
  for (const deck of ['demo', 'fullUno', 'tame', 'upTo2', 'classical'])
    for (const [rname, r] of Object.entries(RULES)) {
      const heavy = pairing.includes('smart');
      if (heavy && deck === 'classical') continue;
      if (pairing[0] !== pairing[1] && !(deck === 'demo' && rname.startsWith('default'))) continue;
      if (deck !== 'demo' && !(rname.startsWith('default') || rname.startsWith('kingCapture') || (rname.startsWith('checkmate can') && deck === 'tame' && heavy))) continue;
      plan.push({ label: `${pairing.join(' vs ')} | deck=${deck} | ${rname}`, cfg: Object.assign({ deck }, r), kinds: pairing, n: heavy ? Math.max(20, Math.floor(GAMES / (deck === 'fullUno' ? 4 : 2))) : GAMES,
        aiOpts: deck === 'fullUno' ? { winNodes: 15000, riskLen: 3, riskNodes: 800 } : { winNodes: 40000, riskLen: 4, riskNodes: 3000 } });
    }

// card-source variation points (default chess rules)
const SOURCES = {
  'pile, card optional (else 1 move)': { cardless: 'oneMove' },
  'hand of 7, refill': { cardSource: 'hand' },
  'hand of 7, refill, card optional': { cardSource: 'hand', cardless: 'oneMove' },
  'hand of 7, Uno matching': { cardSource: 'hand', handPolicy: 'uno' },
  'hand of 7, Uno matching, card optional': { cardSource: 'hand', handPolicy: 'uno', cardless: 'oneMove' },
  'hand of 7, Uno matching + Uno win': { cardSource: 'hand', handPolicy: 'uno', unoWin: true },
  'hand of 7, Uno matching + Uno win, card optional': { cardSource: 'hand', handPolicy: 'uno', unoWin: true, cardless: 'oneMove' },
};
for (const pairing of [['random', 'random'], ['greedy', 'greedy'], ['smart', 'smart']])
  for (const deck of ['demo', 'tame'])
    for (const [sname, c] of Object.entries(SOURCES)) {
      const heavy = pairing.includes('smart');
      if (deck === 'tame' && !heavy) continue;
      plan.push({ label: `${pairing.join(' vs ')} | deck=${deck} | ${sname}`, cfg: Object.assign({ deck }, c), kinds: pairing, n: heavy ? Math.max(20, Math.floor(GAMES / 2)) : GAMES,
        aiOpts: { winNodes: 40000, riskLen: 4, riskNodes: 3000 } });
    }

// highest number card (video-like deck: 8 of each number 1..max, 8 Skip, 8 Reverse, 8 +2)
for (const pairing of [['greedy', 'greedy'], ['smart', 'smart']])
  for (let max = 1; max <= 9; max++)
    plan.push({ label: `${pairing.join(' vs ')} | deck=max ${max} | highest number card`, cfg: { maxNumber: max }, kinds: pairing, n: pairing[0] === 'smart' ? Math.max(20, Math.floor(GAMES / 2)) : GAMES,
      aiOpts: max > 5 ? { winNodes: 15000, riskLen: 3, riskNodes: 800 } : { winNodes: 40000, riskLen: 4, riskNodes: 3000 } });

const results = [];
console.log('label'.padEnd(72) + 'games  P0     P1     draw   med  q10-q90  <=4T    <=10T   sec');
const selected = plan.filter(p => !ONLY || p.label.includes(ONLY)).filter((p, i) => i % SHARD[1] === SHARD[0]);
for (const p of selected) {
  const r = experiment(p.label, p.cfg, p.kinds, p.n, p.aiOpts);
  results.push(r);
  console.log(r.label.padEnd(72) + String(r.games).padEnd(7) + pct(r.p0Wins).padEnd(7) + pct(r.p1Wins).padEnd(7) + pct(r.draws).padEnd(7) +
    String(r.medianTurns).padEnd(5) + (r.q10 + '-' + r.q90).padEnd(9) + pct(r.within4).padEnd(8) + pct(r.within10).padEnd(8) + r.seconds.toFixed(1));
}
fs.writeFileSync(OUT, JSON.stringify(results, null, 1));
console.log('written ' + OUT);
