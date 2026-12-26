// node sim/analysis.js — exact facts about the first turns (exhaustive search, no heuristics)
const E = require('../src/engine.js');
const AI = require('../src/ai.js');
const san = (cfg, pos, color, line, n) => { const out = []; line.forEach((m, i) => { const opts = E.seriesOptions(cfg, pos, color, i, n); const o = opts.find(x => x.m === m); out.push(E.san(pos, color, o, opts)); pos = o.pos; }); return out.join(' '); };
const MODES = { endsSeries: {}, lastOnly: { checkInSeries: 'lastOnly' }, free: { checkInSeries: 'free' }, kingCapture: { winCondition: 'kingCapture' } };
console.log('A. Shortest forced win for White with the very first card (exhaustive):');
for (const [name, c] of Object.entries(MODES)) {
  const cfg = E.normalizeCfg(c), pos = E.initialPos();
  for (let n = 1; n <= 5; n++) {
    const r = AI.findWin(cfg, pos, 0, n, 5e6);
    console.log(`  ${name.padEnd(12)} card ${n}: ${r.line ? 'WIN  ' + san(cfg, pos, 0, r.line, n) : (r.exact ? 'no forced win (proved)' : 'none found (budget exhausted)')}`);
    if (r.line) break;
  }
}
console.log('\nB. After the video opening (3: e4 Bc4 Qh5), can Black win at once with card n?');
for (const [name, c] of Object.entries(MODES)) {
  const cfg = E.normalizeCfg(c), G = E.newGame(c, 1);
  E.apply(G, { t: 'draw', card: '3' }); ['e4', 'Bc4', 'Qh5'].forEach(s => E.playSan(G, s));
  for (let n = 1; n <= 4; n++) {
    const r = AI.findWin(cfg, G.pos, 1, n, 5e6);
    console.log(`  ${name.padEnd(12)} card ${n}: ${r.line ? 'WIN  ' + san(cfg, G.pos, 1, r.line, n) : (r.exact ? 'no forced win (proved)' : 'none found (budget exhausted)')}`);
    if (r.line) break;
  }
}
console.log('\nC. After a first series of k moves by White, how often is there a White move sequence that leaves Black NO immediate win with card n?');
console.log('   (exhaustive over all White series; "safe" = Black has no forced win with a card <= n)');
for (const [name, c] of Object.entries({ endsSeries: {}, kingCapture: { winCondition: 'kingCapture' } })) {
  const cfg = E.normalizeCfg(c);
  for (const k of [1, 2]) {
    const finals = new Map();
    (function rec(pos, idx) {
      if (idx === k) { finals.set(E.posKey(pos), pos); return; }
      for (const o of E.seriesOptions(cfg, pos, 0, idx, k)) { if (o.ends) finals.set(E.posKey(o.pos), o.pos); else rec(o.pos, idx + 1); }
    })(E.initialPos(), 0);
    for (const n of [2, 3, 4]) {
      let safe = 0;
      for (const pos of finals.values()) { let lost = false; for (let d = 1; d <= n && !lost; d++) if (AI.findWin(cfg, pos, 1, d, 2e6).line) lost = true; if (!lost) safe++; }
      console.log(`  ${name.padEnd(12)} White plays ${k} move(s): ${finals.size} positions, ${safe} are safe against a Black card <= ${n}`);
    }
  }
}
console.log('\nD. firstTurn = one (the first series of each colour has one move): after one move each, can White win at once with its next card n?');
console.log('   (exhaustive over the 400 positions; "safe" = White has no forced win with a card <= n)');
for (const [name, c] of Object.entries({ endsSeries: {}, kingCapture: { winCondition: 'kingCapture' } })) {
  const rules = Object.assign({ firstTurn: 'one' }, c), start = () => { const G = E.newGame(rules, 1); E.apply(G, { t: 'draw', card: '4' }); return G; };
  const lost = { 2: 0, 3: 0, 4: 0 }, none = { 3: [], 4: [] }, single = [];
  let pairs = 0, unproved = 0;
  for (const w of E.actions(start()).filter(a => a.t === 'move')) {
    const G1 = start(); E.apply(G1, w); E.apply(G1, { t: 'draw', card: '4' }); // each 4 gives one move
    const safe = { 3: [], 4: [] };
    for (const b of E.actions(G1).filter(a => a.t === 'move')) {
      const G = E.deserialize(E.serialize(G1)); E.apply(G, E.actions(G).find(a => a.m === b.m));
      let shortest = Infinity;
      for (let n = 2; n <= 4 && shortest === Infinity; n++) { const r = AI.findWin(G.cfg, G.pos, 0, n, 3e6); if (r.line) shortest = n; else if (!r.exact) unproved++; }
      pairs++;
      for (const n of [2, 3, 4]) if (shortest <= n) lost[n]++;
      for (const n of [3, 4]) if (shortest > n) safe[n].push(b.san);
    }
    for (const n of [3, 4]) if (!safe[n].length) none[n].push(w.san);
    if (safe[4].length === 1) single.push(w.san + ' (' + safe[4][0] + ')');
  }
  console.log(`  ${name.padEnd(12)} ${pairs} positions: White wins by force with a 2 in ${lost[2]}, with a 3 in ${lost[3]}, with a 4 in ${lost[4]}` + (unproved ? ` (${unproved} searches not proved)` : ''));
  for (const n of [3, 4]) console.log(`  ${''.padEnd(12)} White first moves after which no Black reply is safe against a ${n}: ${none[n].join(' ') || 'none'}`);
  console.log(`  ${''.padEnd(12)} White first moves after which exactly one Black reply is safe against a 4: ${single.join(', ') || 'none'}`);
}
