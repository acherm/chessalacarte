/* Chess à la Carte AIs: random, greedy, smart (exact win-in-series search + risk-aware beam search). */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./engine.js'));
  else root.ChessALaCarteAI = factory(root.ChessALaCarte);
})(typeof self !== 'undefined' ? self : this, function (E) {
  'use strict';
  const { VALUE, P, Q } = E;

  // ---------- exact "win within this series" search ----------
  /**
   * Is there a sequence of at most `depth` moves (as moves idx.. of a series of n) that wins
   * (checkmate, or king capture in kingCapture mode)? Depth-first with a transposition set.
   * Returns the list of moves or null. budget = {nodes, exhausted}; if not exhausted, null is a proof of absence.
   */
  function winSearch(cfg, pos, color, idx, n, depth, budget, seen) {
    if (budget.nodes-- <= 0) { budget.exhausted = true; return null; }
    const key = E.posKey(pos) + ':' + depth;
    if (seen.has(key)) return null;
    seen.add(key);
    const opts = E.seriesOptions(cfg, pos, color, idx, n);
    for (const o of opts) if (o.win || o.mate) return [o.m];
    if (depth <= 1 || idx + 1 >= n) return null;
    for (const o of opts) {
      if (o.ends) continue;
      const r = winSearch(cfg, o.pos, color, idx + 1, n, depth - 1, budget, seen);
      if (r) { r.unshift(o.m); return r; }
      if (budget.exhausted) return null;
    }
    return null;
  }
  /** Shortest winning line for a series of n moves, or null. result.exact tells whether the answer is proven. */
  function findWin(cfg, pos, color, n, nodeBudget) {
    const budget = { nodes: nodeBudget, exhausted: false };
    const lastOnly = cfg.winCondition === 'checkmate' && cfg.checkInSeries === 'lastOnly' && cfg.mustPlayAll;
    for (let d = lastOnly ? n : 1; d <= n; d++) {
      const line = winSearch(cfg, pos, color, 0, n, d, budget, new Set());
      if (line) return { line, exact: true };
      if (budget.exhausted) return { line: null, exact: false };
    }
    return { line: null, exact: true };
  }
  /**
   * Probability that `color`, to play next from pos, draws a number card with which it has a forced win (numbers <= maxLen examined).
   * firstOne: that series would be the colour's first under firstTurn = 'one', so every number card gives a single move.
   */
  function danger(cfg, pos, color, probs, maxLen, nodeBudget, firstOne) {
    let p = 0;
    const lastOnly = cfg.winCondition === 'checkmate' && cfg.checkInSeries === 'lastOnly' && cfg.mustPlayAll;
    maxLen = Math.min(maxLen, cfg.numbersAvail[cfg.numbersAvail.length - 1]);
    if (cfg.winCondition === 'checkmate' && !E.hasLegal(pos, color)) return 0;
    if (firstOne) {
      if (maxLen < 1 || !findWin(cfg, pos, color, 1, nodeBudget).line) return 0;
      for (const n of cfg.numbersAvail) p += probs[n] || 0;
      return p;
    }
    if (lastOnly) {
      for (const n of cfg.numbersAvail) if (n <= maxLen && findWin(cfg, pos, color, n, nodeBudget).line) p += probs[n] || 0;
      return p;
    }
    let shortest = Infinity;
    const budget = { nodes: nodeBudget, exhausted: false };
    for (let d = 1; d <= maxLen && shortest === Infinity && !budget.exhausted; d++)
      if (winSearch(cfg, pos, color, 0, 99, d, budget, new Set())) shortest = d;
    for (const n of cfg.numbersAvail) if (n >= shortest) p += probs[n] || 0;
    return p;
  }

  // ---------- evaluation ----------
  function material(pos, color) {
    let s = 0;
    const b = pos.b;
    for (let sq = 0; sq < 64; sq++) {
      const p = b[sq];
      if (!p) continue;
      const t = p & 7, c = p >> 3;
      let v = VALUE[t];
      if (t === P) v += 4 * (c === 0 ? (sq >> 3) - 1 : 6 - (sq >> 3));
      s += c === color ? v : -v;
    }
    for (let t = P; t <= Q; t++) s += 0.3 * VALUE[t] * (pos.pool[color][t] - pos.pool[1 - color][t]);
    if (pos.ksq[color] < 0) s -= 1e6;
    if (pos.ksq[1 - color] < 0) s += 1e6;
    return s;
  }
  function hanging(pos, color) { // most valuable piece of `color` that the opponent attacks
    let worst = 0;
    for (let sq = 0; sq < 64; sq++) {
      const p = pos.b[sq];
      if (p && (p >> 3) === color && (p & 7) !== 6 && VALUE[p & 7] > worst && E.attacked(pos.b, sq, 1 - color)) worst = VALUE[p & 7];
    }
    return worst;
  }

  // ---------- agents ----------
  const pick = (arr, rng) => arr[Math.floor(rng() * arr.length)];

  function randomAgent(rng) {
    rng = rng || Math.random;
    return { name: 'random', act: G => pick(E.actions(G), rng) };
  }

  /** greedy: wins at once if a single action wins, else best capture, else random. No look-ahead. */
  function greedyAgent(rng) {
    rng = rng || Math.random;
    return {
      name: 'greedy',
      act(G) {
        const acts = E.actions(G);
        const win = acts.find(a => a.o && (a.o.win || a.o.mate));
        if (win) return win;
        if (G.phase === 'series') {
          let best = null, bv = 0;
          for (const a of acts) if (a.t === 'move') { const v = VALUE[G.pos.b[E.mTo(a.m)] & 7]; if (v > bv) { bv = v; best = a; } }
          if (best) return best;
        }
        if (G.phase === 'drop') { const d = acts.filter(a => a.t === 'drop'); if (d.length) return pick(d, rng); }
        if (G.phase === 'wild') return acts.find(a => a.as === String(G.cfg.numbersAvail[G.cfg.numbersAvail.length - 1]));
        if (G.phase === 'draw') return acts[0];
        if (G.phase === 'choose') { // biggest number, else +2/+4, else a card-less move, else anything
          const plays = acts.filter(a => a.t === 'play');
          const nums = plays.filter(a => /^[1-9]$/.test(a.card.k)).sort((x, y) => Number(y.card.k) - Number(x.card.k));
          return nums[0] || plays.find(a => a.card.k[0] === '+') || acts.find(a => a.t === 'nocard') || plays.find(a => a.card.k === 'wild') || pick(acts, rng);
        }
        return pick(acts, rng);
      },
    };
  }

  /**
   * smart: (1) plays a forced win inside the current series whenever one exists (exact up to the node budget);
   * (2) otherwise beam-searches the series and picks the final position with the best
   *     material/safety score, where safety = probability that the opponent then draws a number card
   *     giving a forced win (examined up to `riskLen` moves).
   */
  function smartAgent(opts) {
    const o = Object.assign({ winNodes: 40000, beam: 10, finals: 8, riskLen: 3, riskNodes: 1500, rng: Math.random }, opts || {});
    const rng = o.rng;
    const stats = { winsFound: 0, inexact: 0 };

    function scoreFinal(G, pos, color) {
      const cfg = G.cfg, probs = G._probs || (G._probs = E.deckProbs(cfg.deck));
      let d = danger(cfg, pos, 1 - color, probs, o.riskLen, o.riskNodes, cfg.firstTurn === 'one' && !G.started[1 - color]);
      // hand mode: the opponent chooses among several (hidden) cards
      if (cfg.cardSource === 'hand') d = 1 - Math.pow(1 - Math.min(d, 1), Math.max(1, G.hands[1 - E.actor(G)].length));
      return material(pos, color) - 0.4 * hanging(pos, color) - 3000 * d + rng();
    }
    function planSeries(G, n) {
      const cfg = G.cfg, color = G.pos.stm;
      const w = findWin(cfg, G.pos, color, n, o.winNodes);
      if (w.line) { stats.winsFound++; return { line: w.line, score: 1e6 }; }
      if (!w.exact) stats.inexact++;
      let beam = [{ pos: G.pos, line: [] }];
      const finals = [];
      for (let idx = 0; idx < n && beam.length; idx++) {
        const next = new Map();
        for (const node of beam) {
          const opts2 = E.seriesOptions(cfg, node.pos, color, idx, n);
          if (!opts2.length || (!cfg.mustPlayAll && idx > 0)) finals.push(node);
          for (const m of opts2) {
            const child = { pos: m.pos, line: node.line.concat(m.m), q: 0 };
            if (m.ends || idx === n - 1) finals.push(child);
            else { const k = E.posKey(m.pos); if (!next.has(k)) { child.q = material(m.pos, color) + rng(); next.set(k, child); } }
          }
        }
        beam = Array.from(next.values()).sort((a, b) => b.q - a.q).slice(0, o.beam * (idx === 0 ? 3 : 1));
      }
      let cands = finals.filter(f => f.line.length);
      for (const f of cands) f.q = material(f.pos, color) - 0.4 * hanging(f.pos, color) + rng();
      cands = cands.sort((a, b) => b.q - a.q).slice(0, o.finals);
      let best = null, bs = -Infinity;
      for (const f of cands) { const s = scoreFinal(G, f.pos, color); if (s > bs) { bs = s; best = f; } }
      return { line: best ? best.line : [], score: best ? bs : -Infinity };
    }
    /** Hand mode: which card to play (or none). */
    function chooseCard(G) {
      const acts = E.actions(G), cfg = G.cfg, color = G.pos.stm, who = E.actor(G);
      const plays = acts.filter(a => a.t === 'play'), byK = k => plays.find(a => a.card.k === String(k));
      const nums = Array.from(new Set(plays.filter(a => /^[1-9]$/.test(a.card.k)).map(a => Number(a.card.k)))).sort((x, y) => x - y);
      const nocard = acts.find(a => a.t === 'nocard');
      const unoRace = cfg.handPolicy === 'uno' && cfg.unoWin;
      const len = n => E.seriesLength(G, n, color); // moves the card really gives (firstTurn)
      // 1. immediate wins: on the board, or by playing the last card
      if (nocard && findWin(cfg, G.pos, color, 1, o.winNodes).line) return nocard;
      for (const n of nums) if (findWin(cfg, G.pos, color, len(n), o.winNodes).line) return byK(n);
      if (cfg.winCondition === 'checkmate') for (const k of ['+2', '+4'])
        if (byK(k) && E.dropOptions(cfg, G.pos, color, k === '+2' ? 2 : 4).some(x => x.win || x.mate)) return byK(k);
      if (unoRace && G.hands[who].length === 1 && plays.length) return plays[0];
      // 2. otherwise compare what each option leads to; spending a big number has a cost, shedding a card has a value in a Uno race
      const shed = unoRace ? 120 : 0, here = scoreFinal(G, G.pos, color);
      let best = null, bs = -Infinity;
      const consider = (a, sc) => { if (a && sc > bs) { bs = sc; best = a; } };
      for (const n of nums) consider(byK(n), planSeries(G, len(n)).score - 15 * n + shed);
      if (nocard) consider(nocard, planSeries(G, 1).score);
      for (const k of ['+2', '+4']) if (byK(k)) {
        const vals = []; for (let t = P; t <= Q; t++) for (let i = 0; i < G.pos.pool[color][t]; i++) vals.push(VALUE[t]);
        vals.sort((x, y) => y - x);
        consider(byK(k), here + 0.7 * vals.slice(0, k === '+2' ? 2 : 4).reduce((x, y) => x + y, 0) + shed - 20);
      }
      if (byK('wild')) consider(byK('wild'), planSeries(G, len(cfg.numbersAvail[cfg.numbersAvail.length - 1])).score - 200 + shed);
      consider(byK('skip') || byK('0'), here - 60 + shed);
      consider(byK('reverse'), -material(G.pos, color) - 250 + shed);
      consider(acts.find(a => a.t === 'take'), here - 90);
      return best || acts[0];
    }
    function planDrop(G) {
      const acts = E.actions(G), drops = acts.filter(a => a.t === 'drop'), color = G.pos.stm, cfg = G.cfg;
      const win = drops.find(a => a.o.win || a.o.mate);
      if (win) return win;
      if (G.left >= 2 && cfg.winCondition === 'checkmate') // two-drop mate
        for (const a of drops) {
          if (a.o.ends) continue;
          if (E.dropOptions(cfg, a.o.pos, color, G.left - 1).some(x => x.win || x.mate)) return a;
        }
      if (!drops.length) return acts[0];
      // otherwise: bring back the most valuable piece, on a square the enemy does not attack, close to the enemy king
      const ek = G.pos.ksq[1 - color];
      const topType = Math.max.apply(null, drops.map(a => a.type));
      let cands = drops.filter(a => a.type === topType).map(a => {
        const dist = ek < 0 ? 0 : Math.max(Math.abs((a.sq & 7) - (ek & 7)), Math.abs((a.sq >> 3) - (ek >> 3)));
        const att = E.attacked(a.o.pos.b, a.sq, 1 - color) ? VALUE[a.type] * 0.5 : 0;
        return { a, q: -att - 8 * dist + rng() };
      }).sort((x, y) => y.q - x.q).slice(0, 5);
      let best = cands[0], bs = -Infinity;
      for (const c of cands) { const s = c.q + scoreFinal(G, c.a.o.pos, color); if (s > bs) { bs = s; best = c; } }
      return best.a;
    }
    return {
      name: 'smart', stats,
      act(G) {
        const acts = E.actions(G);
        if (G.phase === 'draw') { // pile: draw, unless a card-less single move already wins
          const nocard = acts.find(a => a.t === 'nocard');
          return nocard && findWin(G.cfg, G.pos, G.pos.stm, 1, o.winNodes).line ? nocard : acts[0];
        }
        if (G.phase === 'choose') return chooseCard(G);
        if (G.phase === 'wild') {
          const color = G.pos.stm, max = G.cfg.numbersAvail[G.cfg.numbersAvail.length - 1];
          for (const n of G.cfg.numbersAvail) if (findWin(G.cfg, G.pos, color, E.seriesLength(G, n, color), o.winNodes / 4).line) return acts.find(a => a.as === String(n));
          if (material(G.pos, color) < -800) return acts.find(a => a.as === 'reverse');
          return acts.find(a => a.as === String(max));
        }
        if (G.phase === 'drop') return planDrop(G);
        // series
        if (G.rescue && E.inCheck(G.pos, G.pos.stm)) { // escaping a checkmate: leave check as soon as possible, keeping material
          let best = acts[0], bs = -Infinity;
          for (const a of acts) if (a.t === 'move') { const sc = (E.inCheck(a.o.pos, G.pos.stm) ? 0 : 5000) + material(a.o.pos, G.pos.stm) + rng(); if (sc > bs) { bs = sc; best = a; } }
          return best;
        }
        if (!G._plan || G._plan.turn !== G.turn || G._plan.idx !== G.idx) G._plan = { turn: G.turn, idx: G.idx, moves: planSeries(G, G.n - G.idx).line };
        const m = G._plan.moves.shift(); G._plan.idx = G.idx + 1;
        const a = acts.find(x => x.t === 'move' && x.m === m);
        if (a) return a;
        const end = acts.find(x => x.t === 'end');
        return end || pick(acts, rng);
      },
    };
  }

  function makeAgent(kind, rng, opts) {
    if (kind === 'random') return randomAgent(rng);
    if (kind === 'greedy') return greedyAgent(rng);
    if (kind === 'smart') return smartAgent(Object.assign({ rng: rng || Math.random }, opts || {}));
    throw new Error('unknown agent ' + kind);
  }
  return { makeAgent, randomAgent, greedyAgent, smartAgent, findWin, danger, material };
});
