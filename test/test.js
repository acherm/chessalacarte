// node test/test.js — reference traces of RULES.md §6 + move-generator sanity (perft)
const assert = require('assert');
const E = require('../src/engine.js');

let passed = 0;
function test(name, fn) {
  try { fn(); passed++; console.log('  ok   ' + name); }
  catch (e) { console.log('  FAIL ' + name + '\n       ' + e.message); process.exitCode = 1; }
}
const draw = (G, card) => E.apply(G, { t: 'draw', card });
const play = (G, ...sans) => sans.forEach(s => E.playSan(G, s));
const sans = G => E.actions(G).filter(a => a.san).map(a => E.stripSan(a.san));

// ---- perft (classical alternation) ----
function perft(pos, d) {
  if (d === 0) return 1;
  let n = 0;
  for (const o of E.legalMoves(pos, pos.stm)) { o.pos.stm ^= 1; n += perft(o.pos, d - 1); }
  return n;
}
function fromFen(fen) {
  const [rows, stm, cas, ep] = fen.split(' ');
  const p = E.emptyPos();
  rows.split('/').forEach((row, i) => {
    let f = 0;
    for (const ch of row) {
      if (/\d/.test(ch)) { f += Number(ch); continue; }
      const t = ' PNBRQK'.indexOf(ch.toUpperCase()), c = ch === ch.toUpperCase() ? 0 : 1, sq = f + 8 * (7 - i);
      p.b[sq] = E.mk(c, t); if (t === 6) p.ksq[c] = sq; f++;
    }
  });
  p.stm = stm === 'w' ? 0 : 1;
  p.castle = (cas.includes('K') ? 1 : 0) | (cas.includes('Q') ? 2 : 0) | (cas.includes('k') ? 4 : 0) | (cas.includes('q') ? 8 : 0);
  p.ep = ep === '-' ? -1 : E.sqOf(ep);
  return p;
}
test('perft initial position depth 1-4', () => {
  assert.deepStrictEqual([1, 2, 3, 4].map(d => perft(E.initialPos(), d)), [20, 400, 8902, 197281]);
});
test('perft kiwipete depth 1-3 (castling, e.p., promotions, pins)', () => {
  const p = fromFen('r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq -');
  assert.deepStrictEqual([1, 2, 3].map(d => perft(p, d)), [48, 2039, 97862]);
});
test('perft position 3 depth 1-4 (e.p. discovered checks)', () => {
  const p = fromFen('8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 w - -');
  assert.deepStrictEqual([1, 2, 3, 4].map(d => perft(p, d)), [14, 191, 2812, 43238]);
});

// ---- §6.1 the video ----
test('6.1 video demonstration is accepted and P1 wins by checkmate', () => {
  const G = E.newGame({}, 1);
  draw(G, '3'); play(G, 'e4', 'Bc4', 'Qh5');
  assert.strictEqual(E.actor(G), 1);
  draw(G, '4'); play(G, 'Nf6', 'Nxh5', 'b5', 'bxc4');
  assert.strictEqual(G.pos.pool[E.W][E.BI], 1); assert.strictEqual(G.pos.pool[E.W][E.Q], 1);
  draw(G, '+2'); play(G, 'B@d5', 'Q@f3');
  assert.strictEqual(G.phase, 'draw'); assert.strictEqual(E.actor(G), 1);
  draw(G, 'reverse');
  assert.strictEqual(G.whiteHolder, 1); assert.strictEqual(G.pos.stm, E.B); assert.strictEqual(E.actor(G), 0);
  draw(G, 'skip');
  assert.strictEqual(G.pos.stm, E.W); assert.strictEqual(E.actor(G), 1);
  draw(G, '1'); play(G, 'Qxf7#');
  assert.deepStrictEqual([G.result.winner, G.result.reason], [1, 'checkmate']);
});

test('tabletop replay follows the six filmed draws through mate', () => {
  const R = require('../src/reel');
  const { actions, result } = R.timeline();
  assert.deepStrictEqual(R.turns.map(t => t.k), ['3', '4', '+2', 'reverse', 'skip', '1']);
  assert.deepStrictEqual(actions.map(a => E.sqName(a.to)), ['e4', 'c4', 'h5', 'f6', 'h5', 'b5', 'c4', 'd5', 'f3', 'f7']);
  assert.deepStrictEqual([result.winner, result.reason], [1, 'checkmate']);
  for (const [i, a] of actions.entries()) {
    assert.ok(a.lift < a.land && a.land < R.duration && (!i || actions[i - 1].land < a.lift));
  }
  assert.strictEqual(R.frame(19, false).who, 'You   /   Black');
  assert.strictEqual(R.frame(22, false).who, 'You   /   White');
  assert.strictEqual(R.frame(24, true).who, 'Adversaire   /   Noirs');
  assert.strictEqual(R.frame(29, true).moves[0].label, 'Dxf7');
});
test('Mia returns the filmed queen first and reaches the same checkmate', () => {
  const R = require('../src/reel');
  const written = R.timeline(), filmed = R.timeline(R.filmedTurns);
  assert.deepStrictEqual(filmed.actions.map(a => E.sqName(a.to)),
    ['e4', 'c4', 'h5', 'f6', 'h5', 'b5', 'c4', 'f3', 'd5', 'f7']);
  for (const [i, a] of filmed.actions.entries()) {
    const reference = written.actions[i];
    assert.strictEqual(a.land, reference.land);
    if (i !== 7) assert.deepStrictEqual(a.after, reference.after);
  }
  assert.deepStrictEqual(filmed.result, written.result);
  const at = (fr, turns) => R.frame(16, fr, turns).moves.filter(m => m.land <= 16).map(m => m.label);
  assert.deepStrictEqual(at(false, R.filmedTurns), ['Q@f3']);
  assert.deepStrictEqual(at(true, R.filmedTurns), ['D@f3']);
  assert.deepStrictEqual(at(false, R.turns), ['B@d5']);
});
test('the 3D score stays in sync and leaves headroom for the recorded reactions', () => {
  const R = require('../src/reel'), score = require('../src/score');
  const { actions } = R.timeline(R.filmedTurns);
  const mix = score.soundtrack(actions);
  assert.strictEqual(mix.length, Math.ceil(R.duration * 24000));
  assert.ok(mix.every(sample => Math.abs(sample) < 1));
  assert.ok(score.activity(5.33) > .1 && score.activity(9.75) > .1 && score.activity(28.74) > .1);
  assert.strictEqual(score.activity(22), 0);
  assert.deepStrictEqual(mix, score.soundtrack(actions));
});
test('tabletop seeks preserve pieces on the board, in flight and in reserve', () => {
  const R = require('../src/reel'), { pieces } = require('../src/tabletop')();
  const { actions } = R.timeline();
  const initial = Array.from(actions[0].before).filter(Boolean).sort();
  for (let frame = 0; frame < R.duration * 30; frame++) {
    const { all } = pieces(frame / 30, actions);
    assert.deepStrictEqual(all.map(p => p.pc).sort(), initial);
    assert.ok(all.every(p => [p.x, p.y, p.z, p.tilt].every(Number.isFinite)));
  }
  for (const t of [29, 12.4, 17, 0]) {
    const expected = actions.filter(a => a.land < t).pop()?.after || actions[0].before;
    const board = new Int8Array(64);
    for (const p of pieces(t, actions).all) if (p.n !== undefined) board[p.n] = p.pc;
    assert.deepStrictEqual(board, expected);
  }
});

// ---- §6.2 Giri ----
function afterOpening(cfg) { const G = E.newGame(cfg, 1); draw(G, '3'); play(G, 'e4', 'Bc4', 'Qh5'); return G; }
test('6.2 kingCapture: e6 Qf6 Qxf2 Qxe1 wins for Black (P1)', () => {
  const G = afterOpening({ winCondition: 'kingCapture' });
  draw(G, '4'); play(G, 'e6', 'Qf6', 'Qxf2', 'Qxe1');
  assert.deepStrictEqual([G.result.winner, G.result.reason], [1, 'king-capture']);
});
test('6.2 endsSeries: Qxf2+ ends the series, White can answer Kxf2', () => {
  const G = afterOpening({});
  draw(G, '4'); play(G, 'e6', 'Qf6', 'Qxf2+');
  assert.strictEqual(G.phase, 'draw'); assert.strictEqual(G.pos.stm, E.W); assert.strictEqual(G.result, null);
  assert.throws(() => E.playSan(G, 'Qxe1'));
  draw(G, '1'); assert.ok(sans(G).includes('Kf2')); assert.ok(!sans(G).includes('a3'));
});
test('6.2 lastOnly: Qxf2+ rejected as 3rd of 4, accepted as 3rd of 3', () => {
  let G = afterOpening({ checkInSeries: 'lastOnly' });
  draw(G, '4'); play(G, 'e6', 'Qf6');
  assert.throws(() => E.playSan(G, 'Qxf2+'));
  G = afterOpening({ checkInSeries: 'lastOnly' });
  draw(G, '3'); play(G, 'e6', 'Qf6', 'Qxf2+');
  assert.strictEqual(G.pos.stm, E.W);
});
test('6.2 free: Qxf2+ accepted, series continues, king capture rejected', () => {
  const G = afterOpening({ checkInSeries: 'free' });
  draw(G, '4'); play(G, 'e6', 'Qf6', 'Qxf2+');
  assert.strictEqual(G.phase, 'series'); assert.strictEqual(G.pos.stm, E.B);
  assert.throws(() => E.playSan(G, 'Qxe1'));
  assert.ok(sans(G).length > 0);
});

// ---- §6.3 ----
for (const mode of ['endsSeries', 'lastOnly', 'free'])
  test('6.3 scholar\'s mate with a 4 on turn 1 (' + mode + ')', () => {
    const G = E.newGame({ checkInSeries: mode }, 1);
    draw(G, '4'); play(G, 'e4', 'Bc4', 'Qh5', 'Qxf7#');
    assert.deepStrictEqual([G.result.winner, G.result.reason], [0, 'checkmate']);
  });

// ---- §3.1 cards in check ----
function inCheckGame(cfg) { // White: e4, Qh5 ; Black: f6?? ; White: Qxf7+?? no -> use Bb5+ line
  const G = E.newGame(cfg, 1);
  draw(G, '1'); play(G, 'e4'); draw(G, '1'); play(G, 'd5'); draw(G, '1'); play(G, 'Bb5+');
  assert.ok(E.inCheck(G.pos, E.B)); assert.strictEqual(E.actor(G), 1);
  return G;
}
test('3.1 skip while in check, redraw: nothing changes, same player draws again', () => {
  const G = inCheckGame({});
  const key = E.posKey(G.pos), turn = G.turn;
  draw(G, 'skip');
  assert.deepStrictEqual([G.phase, E.actor(G), G.turn, E.posKey(G.pos), G.result], ['draw', 1, turn, key, null]);
});
test('3.1 skip while in check, lose: opponent wins', () => {
  const G = inCheckGame({ checkEvasion: 'lose' });
  draw(G, 'skip');
  assert.deepStrictEqual([G.result.winner, G.result.reason], [0, 'card-mate']);
});
test('3.1 reverse while in check: the checker inherits the check', () => {
  const G = inCheckGame({});
  draw(G, 'reverse');
  assert.strictEqual(G.pos.stm, E.B); assert.strictEqual(E.actor(G), 0); assert.ok(E.inCheck(G.pos, E.B));
  draw(G, '1'); assert.ok(sans(G).includes('c6')); assert.ok(!sans(G).includes('a6'));
});
test('3.1 +2 while in check with an empty pool is treated like skip', () => {
  const G = inCheckGame({});
  draw(G, '+2'); assert.strictEqual(G.phase, 'draw'); assert.strictEqual(E.actor(G), 1); assert.strictEqual(G.stats.redraws, 1);
});
test('5 +2 while in check: only blocking drops are offered', () => {
  const G = E.newGame({}, 1);
  draw(G, '2'); play(G, 'e4', 'Ba6'); draw(G, '2'); play(G, 'Nxa6', 'd5'); draw(G, '1'); play(G, 'Qh5'); // no check yet
  draw(G, '1'); play(G, 'Qd6'); draw(G, '2'); play(G, 'Qxh7', 'Qxg8'); draw(G, '1'); play(G, 'Qb4');
  draw(G, '1'); play(G, 'Qxf7+');
  // black is in check from f7 (adjacent, cannot be blocked) -> +2 is useless
  draw(G, '+2'); assert.strictEqual(G.phase, 'draw'); assert.strictEqual(G.stats.redraws, 1);
});
test('e.p. only right after a double step that ended the previous series', () => {
  const G = E.newGame({}, 1);
  draw(G, '3'); play(G, 'e4', 'e5', 'a3'); draw(G, '2'); play(G, 'a6', 'd5'); // d5 double step is last
  draw(G, '2'); assert.ok(sans(G).includes('ed6')); play(G, 'h3'); assert.ok(!sans(G).includes('ed6'));
});
test('determinism: same seed, same game', () => {
  const run = () => { const G = E.newGame({}, 42); const r = E.mulberry32(7); let k = 0; while (!G.result && k++ < 5000) { const a = E.actions(G); E.apply(G, a[Math.floor(r() * a.length)]); } return JSON.stringify(G.log); };
  assert.strictEqual(run(), run());
});


// ---- §7 optional card, hands, Uno rules ----
const C = (k, c) => ({ k, c: c === undefined ? 0 : c });
const playCard = (G, k, c) => { const i = G.hands[E.actor(G)].findIndex(x => x.k === k && (c === undefined || x.c === c)); E.apply(G, { t: 'play', i }); };
const kinds = G => E.actions(G).map(a => a.t === 'play' ? a.card.k + ':' + a.card.c : a.t);
test('7.1 pile, cardless=oneMove: a player may decline the card and play exactly one move', () => {
  const G = E.newGame({ cardless: 'oneMove' }, 1), n = G.deck.length;
  E.apply(G, { t: 'nocard' }); play(G, 'e4');
  assert.deepStrictEqual([G.phase, E.actor(G), G.deck.length, G.turn], ['draw', 1, n, 1]);
  assert.throws(() => E.apply(E.newGame({}, 1), { t: 'nocard' }));
});
test('7.2 hand, refill: 7 cards each, choose one, hand is refilled', () => {
  const G = E.newGame({ cardSource: 'hand' }, 3);
  assert.deepStrictEqual([G.hands[0].length, G.hands[1].length, G.phase, G.deck.length], [7, 7, 'choose', 42]);
  G.hands[0] = [C('3'), C('skip'), C('4', 1), C('1'), C('1'), C('+2'), C('reverse')];
  assert.ok(!kinds(G).includes('nocard') && !kinds(G).includes('take'));
  playCard(G, '4'); play(G, 'e4', 'Bc4', 'Qh5', 'Qxf7#');
  assert.deepStrictEqual([G.result.winner, G.result.reason], [0, 'checkmate']);
  const H = E.newGame({ cardSource: 'hand' }, 3);
  playCard(H, H.hands[0].find(c => /[1-4]/.test(c.k)).k);
  while (H.phase === 'series') E.apply(H, E.actions(H)[0]);
  assert.strictEqual(H.hands[0].length, 7); assert.strictEqual(E.actor(H), 1);
});
test('7.2 hand, refill: in check only answering cards are playable; dead hand is replaced', () => {
  const G = E.newGame({ cardSource: 'hand' }, 3);
  G.hands[0] = [C('1'), C('1'), C('1')]; G.hands[1] = [C('1'), C('skip'), C('+2'), C('reverse')];
  playCard(G, '1'); play(G, 'e4'); playCard(G, '1'); play(G, 'd5'); playCard(G, '1'); play(G, 'Bb5+');
  G.hands[1] = [C('skip'), C('+2'), C('reverse', 2), C('2', 3)]; G._acts = null;
  assert.deepStrictEqual(kinds(G).sort(), ['2:3', 'reverse:2']);
  G.hands[1] = [C('skip'), C('+2')]; G._acts = null;
  assert.deepStrictEqual(kinds(G), ['mulligan']);
  E.apply(G, { t: 'mulligan' });
  assert.deepStrictEqual([G.hands[1].length, G.phase, E.actor(G)], [7, 'choose', 1]);
});
test('7.2 hand, card-mate policy: in check with a dead hand loses', () => {
  const G = E.newGame({ cardSource: 'hand', checkEvasion: 'lose' }, 3);
  G.hands[0] = [C('1'), C('1'), C('1')]; G.hands[1] = [C('1'), C('skip')];
  playCard(G, '1'); play(G, 'e4'); playCard(G, '1'); play(G, 'd5');
  G.hands[1] = [C('skip'), C('+2')];
  playCard(G, '1'); play(G, 'Bb5+');
  assert.deepStrictEqual([G.result.winner, G.result.reason], [0, 'card-mate']);
});
test('7.3 uno: colour/symbol matching, draw-and-pass, wild matches anything', () => {
  const G = E.newGame({ cardSource: 'hand', handPolicy: 'uno', deck: 'fullUno' }, 5);
  G.hands[0] = [C('1', 0), C('2', 1)]; G.hands[1] = [C('3', 0), C('1', 2), C('2', 3), C('skip', 3), C('wild', -1)];
  assert.deepStrictEqual(kinds(G), ['1:0', '2:1', 'take']); // nothing on the table yet: anything goes
  playCard(G, '1', 0); play(G, 'e4');
  assert.strictEqual(G.hands[0].length, 1);                // no refill
  assert.deepStrictEqual(kinds(G), ['3:0', '1:2', 'wild:-1', 'take']); // same colour, same number, wild
  E.apply(G, { t: 'take' });                               // P1 draws and passes: no chess move
  assert.deepStrictEqual([G.hands[1].length, E.actor(G), G.pos.stm], [6, 0, E.W]);
});
test('7.3 uno + cardless=oneMove: no playable card -> draw one and play one move', () => {
  const G = E.newGame({ cardSource: 'hand', handPolicy: 'uno', cardless: 'oneMove' }, 5);
  G.hands[0] = [C('skip', 0)];
  assert.deepStrictEqual(kinds(G), ['skip:0', 'nocard']);
  E.apply(G, { t: 'nocard' }); play(G, 'e4');
  assert.deepStrictEqual([G.hands[0].length, E.actor(G)], [2, 1]);
});
test('7.4 uno win: emptying the hand wins; without unoWin it does not', () => {
  for (const unoWin of [true, false]) {
    const G = E.newGame({ cardSource: 'hand', handPolicy: 'uno', unoWin }, 5);
    G.hands[0] = [C('1', 0)];
    playCard(G, '1'); play(G, 'e4');
    if (unoWin) assert.deepStrictEqual([G.result.winner, G.result.reason], [0, 'uno']);
    else assert.deepStrictEqual([G.result, E.actor(G), kinds(G).length > 0], [null, 1, true]);
  }
});
test('7.4 uno win with Reverse or Skip as last card; checkmate has priority', () => {
  let G = E.newGame({ cardSource: 'hand', handPolicy: 'uno', unoWin: true }, 5);
  G.hands[0] = [C('reverse', 0)]; playCard(G, 'reverse');
  assert.deepStrictEqual([G.result.winner, G.result.reason], [0, 'uno']);
  G = E.newGame({ cardSource: 'hand', handPolicy: 'uno', unoWin: true }, 5);
  G.hands[0] = [C('4', 0)]; playCard(G, '4'); play(G, 'e4', 'Bc4', 'Qh5', 'Qxf7#');
  assert.strictEqual(G.result.reason, 'checkmate');
});
test('7.3 uno, in check with no playable card: keeps drawing (redraw policy)', () => {
  const G = E.newGame({ cardSource: 'hand', handPolicy: 'uno' }, 5);
  G.hands[0] = [C('1', 0), C('1', 0), C('1', 0)]; G.hands[1] = [C('1', 0)];
  playCard(G, '1'); play(G, 'e4'); playCard(G, '1'); play(G, 'd5'); playCard(G, '1'); play(G, 'Bb5+');
  G.hands[1] = [C('skip', 0), C('3', 2)]; G._acts = null; // skip cannot answer, the 3 does not match colour/symbol
  assert.deepStrictEqual(kinds(G), ['take']);
  E.apply(G, { t: 'take' });
  assert.deepStrictEqual([G.hands[1].length, E.actor(G), G.phase, G.result], [3, 1, 'choose', null]);
});
for (const cfg of [{ cardless: 'oneMove' }, { cardSource: 'hand' }, { cardSource: 'hand', cardless: 'oneMove' }, { cardSource: 'hand', handPolicy: 'uno' },
  { cardSource: 'hand', handPolicy: 'uno', unoWin: true, cardless: 'oneMove' }, { cardSource: 'hand', handPolicy: 'uno', unoWin: true, checkEvasion: 'lose', deck: 'fullUno' },
  { cardSource: 'hand', deck: 'fullUno', winCondition: 'kingCapture' }, { cardSource: 'hand', handPolicy: 'uno', deck: 'classical' }])
  test('random playouts terminate and conserve cards: ' + JSON.stringify(cfg), () => {
    for (let seed = 1; seed <= 25; seed++) {
      const G = E.newGame(cfg, seed), r = E.mulberry32(seed), total = G.deck.length + G.hands[0].length + G.hands[1].length;
      let k = 0;
      while (!G.result && k++ < 20000) { const a = E.actions(G); assert.ok(a.length, 'no action in phase ' + G.phase); E.apply(G, a[Math.floor(r() * a.length)]); }
      assert.ok(G.result, 'did not finish');
      const now = G.deck.length + G.discard.length + G.hands[0].length + G.hands[1].length + (G.cardObj && !G.discard.includes(G.cardObj) ? 1 : 0);
      if (G.cfg.cardSource === 'hand') assert.strictEqual(now, total, 'cards lost or duplicated (seed ' + seed + ')');
    }
  });


// ---- §6.4 a checkmated player still gets a card ----
function mated(cfg) { const G = E.newGame(Object.assign({ mateEscape: 'card' }, cfg), 1); draw(G, '4'); play(G, 'e4', 'Bc4', 'Qh5', 'Qxf7#'); return G; }
test('6.4 mateEscape: checkmate does not end the game at once; the mated player draws', () => {
  const G = mated({});
  assert.deepStrictEqual([G.result, G.mated, G.phase, E.actor(G)], [null, true, 'draw', 1]);
});
for (const card of ['1', 'skip', 'reverse', '+2'])
  test('6.4 mateEscape: [' + card + '] cannot save the king -> checkmate stands, colours not swapped', () => {
    const G = mated({}); draw(G, card);
    assert.deepStrictEqual([G.result.winner, G.result.reason, G.whiteHolder], [0, 'checkmate', 0]);
  });
test('6.4 mateEscape: a 2 saves the king (Nh6, Nxf7), only rescuing moves are offered', () => {
  const G = mated({}); draw(G, '2');
  assert.ok(sans(G).includes('Nh6') && !sans(G).includes('a6'));
  play(G, 'Nh6'); assert.deepStrictEqual(sans(G), ['Nf7']);
  play(G, 'Nxf7');
  assert.deepStrictEqual([G.result, G.mated, E.actor(G), G.pos.stm], [null, false, 0, E.W]);
});
function backRank(cfg) { // White Kh1 g2 h2, Black Kh8 Ra1: White is checkmated on the back rank, with a rook in reserve
  const G = E.newGame(Object.assign({ mateEscape: 'card' }, cfg), 1), p = E.emptyPos();
  for (const [sq, c, t] of [['h1', 0, 6], ['g2', 0, 1], ['h2', 0, 1], ['h8', 1, 6], ['a1', 1, 4]]) { p.b[E.sqOf(sq)] = E.mk(c, t); if (t === 6) p.ksq[c] = E.sqOf(sq); }
  p.pool[0][E.R] = 1; p.stm = 0; G.pos = p; G.mated = true; G._acts = null;
  return G;
}
test('6.4 mateEscape: +2 saves the king by interposing a returned piece', () => {
  const G = backRank({}); draw(G, '+2');
  assert.deepStrictEqual(sans(G).sort(), ['R@b1', 'R@c1', 'R@d1', 'R@e1', 'R@f1', 'R@g1']);
  play(G, 'R@g1');
  assert.deepStrictEqual([G.result, G.mated, G.pos.stm], [null, false, E.B]);
});
test('6.4 mateEscape: back-rank mate, a 2 saves (h3 then Kh2), a 1 or Reverse does not', () => {
  let G = backRank({}); draw(G, '2');
  assert.deepStrictEqual(sans(G).sort(), ['Kg1', 'g3', 'g4', 'h3', 'h4']); // Kg1 is fine too: Kf2 follows
  play(G, 'h3', 'Kh2'); assert.strictEqual(G.result, null);
  G = backRank({}); draw(G, '1'); assert.strictEqual(G.result.winner, 1);
  G = backRank({}); draw(G, 'reverse'); assert.deepStrictEqual([G.result.winner, G.whiteHolder], [1, 0]);
});
test('6.4 mateEscape in hand mode: no rescuing card in hand -> checkmate; a 2 in hand -> must play it', () => {
  let G = E.newGame({ mateEscape: 'card', cardSource: 'hand' }, 3);
  G.hands[0] = [C('4')]; G.hands[1] = [C('1'), C('skip'), C('reverse'), C('1')];
  playCard(G, '4'); play(G, 'e4', 'Bc4', 'Qh5', 'Qxf7#');
  assert.deepStrictEqual([G.result.winner, G.result.reason], [0, 'checkmate']);
  G = E.newGame({ mateEscape: 'card', cardSource: 'hand' }, 3);
  G.hands[0] = [C('4')]; G.hands[1] = [C('1'), C('skip'), C('reverse'), C('2', 2)];
  playCard(G, '4'); play(G, 'e4', 'Bc4', 'Qh5', 'Qxf7#');
  assert.deepStrictEqual(kinds(G), ['2:2']);
});
for (const cfg of [{ mateEscape: 'card' }, { mateEscape: 'card', deck: 'fullUno' }, { mateEscape: 'card', checkInSeries: 'free' }, { mateEscape: 'card', cardSource: 'hand', handPolicy: 'uno', unoWin: true }, { mateEscape: 'card', cardless: 'oneMove', checkEvasion: 'lose' }])
  test('mateEscape random playouts: invariants hold ' + JSON.stringify(cfg), () => {
    for (let seed = 1; seed <= 25; seed++) {
      const G = E.newGame(cfg, seed), r = E.mulberry32(seed);
      let k = 0;
      while (!G.result && k++ < 20000) {
        const a = E.actions(G); assert.ok(a.length, 'no action in phase ' + G.phase);
        E.apply(G, a[Math.floor(r() * a.length)]);
        // at every turn boundary the side that just moved is not in check
        if (!G.result && (G.phase === 'draw' || G.phase === 'choose')) assert.ok(!E.inCheck(G.pos, 1 - G.pos.stm), 'non-mover in check (seed ' + seed + ')');
      }
      assert.ok(G.result, 'did not finish');
    }
  });

// ---- §6.6 first series of one move; §5.1 restricted drops ----
test('6.6 firstTurn=one: the first series of each colour has one move, the following ones are whole', () => {
  const G = E.newGame({ firstTurn: 'one' }, 1);
  draw(G, '4'); assert.strictEqual(G.n, 1); play(G, 'e4');
  assert.deepStrictEqual([G.pos.stm, E.actor(G), G.phase], [E.B, 1, 'draw']); // no scholar's mate on the first card
  draw(G, '3'); assert.strictEqual(G.n, 1); play(G, 'e5');
  draw(G, '4'); assert.strictEqual(G.n, 4); play(G, 'Bc4', 'Qh5', 'Nf3', 'Qxf7#');
  assert.deepStrictEqual([G.result.winner, G.result.reason], [0, 'checkmate']);
  assert.strictEqual(G.log.filter(l => l.type === 'note').length, 2); // the two cards that were cut are noted
});
test('6.6 firstTurn=one counts per colour: after a Reverse, the untouched colour still starts with one move', () => {
  const G = E.newGame({ firstTurn: 'one' }, 1);
  draw(G, '1'); play(G, 'e4');  // P0 with White: White's first series
  draw(G, 'reverse');           // P1 now holds White; Black is to play and P0 holds it
  assert.deepStrictEqual([G.pos.stm, E.actor(G)], [E.B, 0]);
  draw(G, '4'); assert.strictEqual(G.n, 1); play(G, 'e5'); // Black's first series, although P0 has already played one
  draw(G, '3'); assert.strictEqual(G.n, 3);                // White has started
});
test('6.6 firstTurn=one: a Skip does not use up the first series; a card-less move and a Wild number do', () => {
  let G = E.newGame({ firstTurn: 'one' }, 1);
  draw(G, 'skip'); draw(G, '2'); assert.strictEqual(G.n, 1); play(G, 'e5');
  draw(G, '3'); assert.strictEqual(G.n, 1); // White has not played a series yet
  G = E.newGame({ firstTurn: 'one', cardless: 'oneMove' }, 1);
  E.apply(G, { t: 'nocard' }); play(G, 'e4');
  draw(G, '2'); assert.strictEqual(G.n, 1); play(G, 'e5');
  draw(G, '3'); assert.strictEqual(G.n, 3);
  G = E.newGame({ firstTurn: 'one', deck: 'fullUno' }, 1);
  draw(G, 'wild'); E.apply(G, { t: 'wild', as: '4' }); assert.strictEqual(G.n, 1);
});
test('6.6 firstTurn=one with mateEscape: a colour mated before its first series is not saved by a number', () => {
  const run = firstTurn => {
    const G = E.newGame({ firstTurn, mateEscape: 'card' }, 1);
    draw(G, '1'); play(G, 'e4'); draw(G, 'skip'); draw(G, '2'); play(G, 'Bc4', 'Qh5'); draw(G, 'skip'); draw(G, '1'); play(G, 'Qxf7#');
    assert.ok(G.mated && !G.result);
    draw(G, '2');
    return G;
  };
  assert.deepStrictEqual([run('one').result.winner, run('one').result.reason], [0, 'checkmate']);
  assert.strictEqual(run('free').result, null); // with its two moves the card saves (Nh6, Nxf7)
});
function setup(cfg, pieces, pool, stm) { // pieces: [square, colour, type]; pool: [colour, type, count]
  const G = E.newGame(cfg, 1), p = E.emptyPos();
  for (const [sq, c, t] of pieces) { p.b[E.sqOf(sq)] = E.mk(c, t); if (t === E.K) p.ksq[c] = E.sqOf(sq); }
  for (const [c, t, k] of pool) p.pool[c][t] = k;
  p.stm = stm || 0; G.pos = p; G._acts = null;
  return G;
}
test('5.1 dropCheck: a drop may mate (any), may only check (noMate), may not check (noCheck)', () => {
  const corner = cfg => setup(cfg, [['g1', 0, E.K], ['h8', 1, E.K], ['g7', 1, E.P], ['h7', 1, E.P]], [[0, E.R, 1]]);
  let G = corner({}); draw(G, '+2');
  assert.ok(sans(G).includes('R@a8') && sans(G).includes('R@g8'));
  play(G, 'R@a8#'); assert.deepStrictEqual([G.result.winner, G.result.reason], [0, 'checkmate']);
  G = corner({ dropCheck: 'noMate' }); draw(G, '+2'); // Rg8+ Kxg8 is only a check
  assert.ok(!sans(G).includes('R@a8') && sans(G).includes('R@g8') && sans(G).includes('R@a1'));
  assert.ok(!E.actions(G).some(a => a.o && a.o.mate));
  G = corner({ dropCheck: 'noCheck' }); draw(G, '+2');
  assert.ok(!sans(G).includes('R@a8') && !sans(G).includes('R@g8') && sans(G).includes('R@a1'));
  assert.ok(!E.actions(G).some(a => a.o && a.o.check));
  G = corner({ dropCheck: 'noCheck', winCondition: 'kingCapture' }); draw(G, '+2'); // no notion of check: nothing to forbid
  assert.ok(sans(G).includes('R@a8'));
});
test('5.1 dropCheck=noMate also refuses the quiet drop that completes a mate (checks do not stop the series)', () => {
  const pos = cfg => setup(Object.assign({ checkInSeries: 'free' }, cfg), [['g1', 0, E.K], ['h8', 1, E.K], ['h7', 1, E.P]], [[0, E.R, 1], [0, E.P, 1]]);
  let G = pos({}); draw(G, '+2'); play(G, 'R@a8+', 'P@h6#');
  assert.strictEqual(G.result.reason, 'checkmate');
  G = pos({ dropCheck: 'noMate' }); draw(G, '+2'); play(G, 'R@a8+');
  assert.strictEqual(G.phase, 'drop');
  assert.ok(!sans(G).includes('P@h6') && sans(G).includes('P@a2'));
});
test('5.1 in check, a +2 answers only with drops that the zone and the check rule allow; otherwise it is void', () => {
  // White Ka1 is checked on the a-file by Ra8; blocks are a2..a7, and from a4 a rook would check the king on h4
  const file = cfg => setup(cfg, [['a1', 0, E.K], ['a8', 1, E.R], ['h4', 1, E.K]], [[0, E.R, 1]]);
  let G = file({}); draw(G, '+2'); assert.deepStrictEqual(sans(G).sort(), ['R@a2', 'R@a3', 'R@a4', 'R@a5', 'R@a6', 'R@a7']);
  G = file({ dropZone: 'ownHalf' }); draw(G, '+2'); assert.deepStrictEqual(sans(G).sort(), ['R@a2', 'R@a3', 'R@a4']);
  G = file({ dropCheck: 'noCheck' }); draw(G, '+2'); assert.deepStrictEqual(sans(G).sort(), ['R@a2', 'R@a3', 'R@a5', 'R@a6', 'R@a7']);
  G = file({ dropCheck: 'noMate' }); draw(G, '+2'); assert.ok(sans(G).includes('R@a4'));
  // the only block, a2, would check the king on g8
  const diag = cfg => setup(cfg, [['a1', 0, E.K], ['a3', 1, E.R], ['g8', 1, E.K]], [[0, E.Q, 1]]);
  G = diag({}); draw(G, '+2'); assert.deepStrictEqual(sans(G), ['Q@a2']);
  G = diag({ dropCheck: 'noCheck' }); draw(G, '+2'); assert.deepStrictEqual([G.phase, G.stats.redraws], ['draw', 1]);
  G = diag({ dropCheck: 'noCheck', checkEvasion: 'lose' }); draw(G, '+2'); assert.deepStrictEqual([G.result.winner, G.result.reason], [1, 'card-mate']);
  // the blocks, e6 and e7, are in the other half
  const far = cfg => setup(cfg, [['e5', 0, E.K], ['e8', 1, E.R], ['h8', 1, E.K]], [[0, E.R, 1]]);
  G = far({}); draw(G, '+2'); assert.deepStrictEqual(sans(G).sort(), ['R@e6', 'R@e7']);
  G = far({ dropZone: 'ownHalf' }); draw(G, '+2'); assert.deepStrictEqual([G.phase, G.stats.redraws], ['draw', 1]);
  assert.ok(E.canResolveByDrops(far({}).pos, 0, 2) && !E.canResolveByDrops(far({}).pos, 0, 2, E.normalizeCfg({ dropZone: 'ownHalf' })));
});
test('5.1 dropZone=ownHalf: pieces come back on the four ranks of their own side, pawns never on the first', () => {
  const kings = [['e1', 0, E.K], ['e8', 1, E.K]];
  let G = setup({ dropZone: 'ownHalf' }, kings, [[0, E.N, 1], [0, E.P, 1]]); draw(G, '+2');
  let d = E.actions(G).filter(a => a.t === 'drop');
  assert.ok(d.every(a => (a.sq >> 3) <= 3));
  assert.deepStrictEqual([d.filter(a => a.type === E.N).length, d.filter(a => a.type === E.P).length], [31, 24]);
  G = setup({ dropZone: 'ownHalf' }, kings, [[1, E.N, 1], [1, E.P, 1]], 1); draw(G, '+2');
  d = E.actions(G).filter(a => a.t === 'drop');
  assert.ok(d.every(a => (a.sq >> 3) >= 4));
  assert.deepStrictEqual([d.filter(a => a.type === E.N).length, d.filter(a => a.type === E.P).length], [31, 24]);
  G = setup({ dropZone: 'ownHalf', winCondition: 'kingCapture' }, kings, [[0, E.N, 1]]); draw(G, '+2'); // the zone is geometry: it holds with king capture too
  assert.ok(E.actions(G).filter(a => a.t === 'drop').every(a => (a.sq >> 3) <= 3));
});
test('5.1 the video\'s B@d5 is in the other half: refused with ownHalf, Q@f3 is not', () => {
  const G = E.newGame({ dropZone: 'ownHalf' }, 1);
  draw(G, '3'); play(G, 'e4', 'Bc4', 'Qh5'); draw(G, '4'); play(G, 'Nf6', 'Nxh5', 'b5', 'bxc4'); draw(G, '+2');
  assert.ok(!sans(G).includes('B@d5') && sans(G).includes('B@d3') && sans(G).includes('Q@f3'));
});
test('firstTurn, dropCheck, dropZone: unknown values are refused; links and files keep the rules', () => {
  assert.throws(() => E.newGame({ firstTurn: 'two' }, 1), /firstTurn/);
  assert.throws(() => E.newGame({ dropCheck: 'never' }, 1), /dropCheck/);
  assert.throws(() => E.newGame({ dropZone: 'half' }, 1), /dropZone/);
  const cfg = { firstTurn: 'one', dropCheck: 'noMate', dropZone: 'ownHalf' };
  const G = E.newGame(cfg, 5); draw(G, '4'); play(G, 'e4');
  assert.deepStrictEqual(E.exportGame(G).rules, cfg);
  for (const X of [E.deserialize(E.serialize(G)), E.importGame(JSON.stringify(E.exportGame(G))).G])
    assert.deepStrictEqual([X.cfg.firstTurn, X.cfg.dropCheck, X.cfg.dropZone, X.pos.stm, X.started, X.n], ['one', 'noMate', 'ownHalf', E.B, [true, false], 1]);
});
for (const cfg of [{ firstTurn: 'one' }, { dropCheck: 'noMate', deck: 'fullUno' }, { dropCheck: 'noCheck', dropZone: 'ownHalf', checkInSeries: 'free' },
  { firstTurn: 'one', dropCheck: 'noMate', dropZone: 'ownHalf', mateEscape: 'card', cardSource: 'hand', handPolicy: 'uno', cardless: 'oneMove' }])
  test('first series and restricted drops, random playouts: the rules hold and the game is rebuilt exactly ' + JSON.stringify(cfg), () => {
    for (let seed = 1; seed <= 15; seed++) {
      const G = E.newGame(cfg, seed), r = E.mulberry32(seed), first = [true, true];
      let k = 0;
      while (!G.result && k++ < 20000) {
        const acts = E.actions(G); assert.ok(acts.length, 'no action in phase ' + G.phase);
        const a = acts[Math.floor(r() * acts.length)], color = G.pos.stm, opp = 1 - color, before = G.phase;
        E.apply(G, a);
        if (a.t === 'drop') {
          if (cfg.dropZone === 'ownHalf') assert.ok(color === 0 ? (a.sq >> 3) <= 3 : (a.sq >> 3) >= 4, 'drop outside the own half (seed ' + seed + ')');
          if (cfg.dropCheck === 'noCheck') assert.ok(!E.inCheck(G.pos, opp), 'a drop gave check (seed ' + seed + ')');
          if (cfg.dropCheck === 'noMate') assert.ok(!(E.inCheck(G.pos, opp) && !E.hasLegal(G.pos, opp)), 'a drop gave mate (seed ' + seed + ')');
        }
        if (before !== 'series' && G.phase === 'series' && G.pos.stm === color) { // a series has just begun
          if (cfg.firstTurn === 'one' && first[color]) assert.strictEqual(G.n, 1, 'first series longer than one move (seed ' + seed + ')');
          first[color] = false;
        }
        if (!G.result && (G.phase === 'draw' || G.phase === 'choose')) assert.ok(!E.inCheck(G.pos, 1 - G.pos.stm), 'non-mover in check (seed ' + seed + ')');
      }
      assert.ok(G.result, 'did not finish');
      const H = E.deserialize(E.serialize(G));
      assert.strictEqual(JSON.stringify(H.log), JSON.stringify(G.log));
      assert.deepStrictEqual([H.started, JSON.stringify(H.result)], [G.started, JSON.stringify(G.result)]);
    }
  });


// ---- saving / sharing ----
test('serialize: the video game survives a round trip, step by step', () => {
  const G = E.newGame({}, 7);
  const steps = [['3'], 'e4', 'Bc4', 'Qh5', ['4'], 'Nf6', 'Nxh5', 'b5', 'bxc4', ['+2'], 'B@d5', 'Q@f3', ['reverse'], ['skip'], ['1'], 'Qxf7#'];
  for (const st of steps) {
    if (Array.isArray(st)) draw(G, st[0]); else play(G, st);
    const H = E.deserialize(E.serialize(G));
    assert.deepStrictEqual([E.posKey(H.pos), H.pos.stm, H.whiteHolder, H.phase, H.idx, H.turn, JSON.stringify(H.result)], [E.posKey(G.pos), G.pos.stm, G.whiteHolder, G.phase, G.idx, G.turn, JSON.stringify(G.result)]);
  }
  assert.ok(/^[A-Za-z0-9_-]+$/.test(E.serialize(G)));
});
for (const cfg of [{}, { deck: 'fullUno' }, { cardSource: 'hand', handPolicy: 'uno', unoWin: true, cardless: 'oneMove' }, { mateEscape: 'card', cardSource: 'hand' }, { winCondition: 'kingCapture', deck: 'tame' }])
  test('serialize: random games are rebuilt exactly, with the same future cards ' + JSON.stringify(cfg), () => {
    for (let seed = 1; seed <= 15; seed++) {
      const G = E.newGame(cfg, seed), r = E.mulberry32(seed);
      let k = 0;
      while (!G.result && k++ < 400) { const a = E.actions(G); E.apply(G, a[Math.floor(r() * a.length)]); }
      const H = E.deserialize(E.serialize(G));
      assert.strictEqual(JSON.stringify(H.log), JSON.stringify(G.log));
      assert.deepStrictEqual([H.deck, H.hands, H.discard.length], [G.deck, G.hands, G.discard.length]);
      if (!G.result) { // both copies continue identically
        const a = E.actions(G)[0]; E.apply(G, a); E.apply(H, E.actions(H)[0]);
        assert.strictEqual(E.posKey(H.pos), E.posKey(G.pos)); assert.strictEqual(H.card, G.card);
      }
    }
  });
test('deserialize rejects garbage and illegal histories', () => {
  assert.throws(() => E.deserialize('not-a-game'));
  assert.throws(() => E.deserialize(btoa(JSON.stringify([1, {}, 5, 'd3 m' + (4 | 60 << 6).toString(36)]))));
});


// ---- highest number card ----
test('maxNumber: deck holds 8 of each number 1..max plus the specials; default deck equals maxNumber 4', () => {
  const count = cfg => { const c = {}; for (const k of E.buildDeck(E.normalizeCfg(cfg).deck)) c[k] = (c[k] || 0) + 1; return c; };
  assert.deepStrictEqual(count({ maxNumber: 4 }), count({}));
  assert.deepStrictEqual(count({ maxNumber: 2 }), { 1: 8, 2: 8, skip: 8, reverse: 8, '+2': 8 });
  assert.strictEqual(Object.keys(count({ maxNumber: 9 })).length, 12);
  assert.deepStrictEqual(E.normalizeCfg({ maxNumber: 6, deck: 'fullUno' }).numbersAvail, [1, 2, 3, 4, 5, 6]);
  assert.strictEqual(count({ maxNumber: 6, deck: 'fullUno' })[0], 4);
  assert.throws(() => E.normalizeCfg({ maxNumber: 0 })); assert.throws(() => E.normalizeCfg({ maxNumber: 10 }));
  const G = E.newGame({ maxNumber: 7 }, 3); draw(G, '7'); assert.strictEqual(G.n, 7);
  const H = E.deserialize(E.serialize(G)); assert.strictEqual(H.cfg.maxNumber, 7); assert.strictEqual(H.deck.length, G.deck.length);
});

// ---- game files ----
test('exportGame / importGame: a file rebuilds exactly the same game, for pile and hand rules', () => {
  for (const cfg of [{}, { maxNumber: 6 }, { cardSource: 'hand' }, { cardSource: 'hand', handPolicy: 'uno', unoWin: true, deck: 'fullUno' }]) {
    const G = E.newGame(cfg, 77);
    for (let i = 0; i < 60 && !G.result; i++) { const acts = E.actions(G); E.apply(G, acts[(i * 7) % acts.length]); }
    const file = JSON.stringify(E.exportGame(G, { players: ['human', 'smart'], date: '2026-12-03T10:00:00.000Z' }));
    const L = E.importGame(file);
    assert.deepStrictEqual(L.G.history, G.history); assert.strictEqual(E.posKey(L.G.pos), E.posKey(G.pos));
    assert.strictEqual(E.serialize(L.G), E.serialize(G)); assert.deepStrictEqual(L.players, ['human', 'smart']);
    const d = JSON.parse(file); assert.strictEqual(d.format, 'chess-a-la-carte'); assert.ok(d.turns.length > 0 && d.turns[0].card);
  }
});
test('importGame rejects what is not a valid game file', () => {
  const ok = E.exportGame(E.newGame({}, 5));
  assert.throws(() => E.importGame('hello'), /not JSON/);
  assert.throws(() => E.importGame('{"a":1}'), /not a Chess/);
  assert.throws(() => E.importGame(Object.assign({}, ok, { version: 2 })), /version/);
  assert.throws(() => E.importGame(Object.assign({}, ok, { seed: 'x' })), /seed/);
  assert.throws(() => E.importGame(Object.assign({}, ok, { actions: 'd' })), /actions/);
  assert.throws(() => E.importGame(Object.assign({}, ok, { rules: { nope: 1 } })), /unknown rule/);
  assert.throws(() => E.importGame(Object.assign({}, ok, { rules: { maxNumber: 99 } })), /rules are invalid/);
  assert.throws(() => E.importGame(Object.assign({}, ok, { actions: ['d3', 'm' + (4 | 60 << 6).toString(36)] })), /action 2/);
  assert.deepStrictEqual(E.importGame(Object.assign({}, ok, { players: ['x', 'y'] })).players, ['human', 'human']);
});

test('exportGames / importGames: several games in one file; a single-game file is read as a list of one', () => {
  const mk = (cfg, seed, n) => { const G = E.newGame(cfg, seed); for (let i = 0; i < n && !G.result; i++) { const a = E.actions(G); E.apply(G, a[(i * 5) % a.length]); } return G; };
  const list = [{ G: mk({}, 1, 30), players: ['human', 'smart'], date: 'a' }, { G: mk({ cardSource: 'hand' }, 2, 50), players: ['greedy', 'human'], date: 'b' }];
  const back = E.importGames(JSON.stringify(E.exportGames(list)));
  assert.strictEqual(back.length, 2);
  back.forEach((x, i) => { assert.strictEqual(E.serialize(x.G), E.serialize(list[i].G)); assert.deepStrictEqual(x.players, list[i].players); assert.strictEqual(x.date, list[i].date); });
  assert.strictEqual(E.importGames(JSON.stringify(E.exportGame(list[0].G))).length, 1);
  const broken = E.exportGames(list); broken.games[1].actions = ['zz'];
  assert.throws(() => E.importGames(broken), /game 2: action 1/);
  assert.throws(() => E.importGames({ format: 'chess-a-la-carte', version: 1, games: [] }), /empty/);
});

// ---- Configurable tabletop ----
const Showcase = require('../src/showcase');
const filmBuilder = require('../src/film').ChessALaCarteFilm({ E });
function preview(cfg, fresh = false, seed = 1) {
  const film = Showcase.select(cfg, fresh, seed);
  return Showcase.timeline(film, filmBuilder.build(film));
}
const sample = id => preview({ maxNumber: 3, ...Showcase.presets.find(row => row[0] === id)[3] });

test('separate decks follow people across Reverse and reshuffle their own discards', () => {
  const g = E.newGame({ cardSource: 'separate', maxNumber: 3 }, 40);
  const a = E.pileOf(g, 0), b = E.pileOf(g, 1);
  assert.notDeepStrictEqual(a.deck, b.deck);
  a.deck = ['reverse']; b.deck = ['skip'];
  for (let i = 0; i < 6; i++) {
    E.apply(g, { t: 'draw' });
    assert.strictEqual(g.card, i % 2 ? 'skip' : 'reverse');
    assert.strictEqual(E.actor(g), 1 - i % 2);
    assert.deepStrictEqual(a.discard, ['reverse']);
    if (i) assert.deepStrictEqual(b.discard, ['skip']);
  }
  assert.strictEqual(g.whiteHolder, 1);
});
test('separate decks redraw from the same player and survive links and files', () => {
  const g = E.newGame({ cardSource: 'separate', maxNumber: 3 }, 40);
  draw(g, '3'); play(g, 'e4', 'Qh5', 'Qxf7'); draw(g, 'skip');
  assert.strictEqual(g.phase, 'draw');
  assert.deepStrictEqual(g.secondPile.discard, ['skip']);
  const before = g.deck.slice(), other = g.secondPile.deck.slice();
  E.apply(g, { t: 'draw' });
  assert.deepStrictEqual(g.deck, before);
  assert.deepStrictEqual(g.secondPile.deck, other.slice(0, -1));
  for (const copy of [E.deserialize(E.serialize(g)), E.importGame(E.exportGame(g)).G]) {
    assert.deepStrictEqual(copy.deck, g.deck);
    assert.deepStrictEqual(copy.secondPile, g.secondPile);
    assert.deepStrictEqual(copy.log, g.log);
  }
});
test('showcases include the rule-changing event, including escapes and no-card moves', () => {
  const two = sample('decks');
  assert.strictEqual(two.cfg.cardSource, 'separate');
  assert.strictEqual(two.turns.find(t => t.k === 'reverse').end.wh, 1);
  assert.strictEqual(two.result.winner, 1);
  assert.strictEqual(sample('capture').result.reason, 'king-capture');
  assert.strictEqual(sample('skip').result.reason, 'card-mate');
  assert.strictEqual(sample('wild').turns.at(-1).ev.as, '2');
  assert.strictEqual(sample('decline').turns.at(-1).ev.e, 'nocard');
  const escape = sample('escape'), last = escape.turns.at(-1);
  assert.ok(last.state.mated && !last.end.chk.length && !escape.result);
  assert.strictEqual(escape.frame(escape, escape.duration, true).title, 'Sauvé !');
  const free = sample('free').turns.at(-1);
  assert.ok(free.moves[0].check && free.moves.length === 2);
  assert.ok(preview({ mustPlayAll: false, maxNumber: 3 }).turns[0].events.some(e => e.e === 'stop'));
});
test('a deal can show refilling, being blocked, and winning with the last Skip', () => {
  const refill = sample('hand');
  assert.ok(refill.turns.some(t => t.draw && t.ev.hi !== undefined && t.end.hands[t.p].length === 7));
  assert.ok(sample('match').turns.some(t => t.ev.e === 'take' && !t.state.playable.some(Boolean)));
  const cfg = { maxNumber: 3, cardSource: 'hand', handPolicy: 'uno', unoWin: true };
  const film = Showcase.select(cfg), shots = filmBuilder.build(film), win = Showcase.timeline(film, shots);
  assert.ok(win.excerpt && shots.length >= 15);
  assert.strictEqual(win.result.reason, 'uno');
  const last = win.turns.at(-1);
  assert.strictEqual(last.k, 'skip');
  assert.strictEqual(last.end.hands[last.p].length, 0);
  assert.match(win.frame(win, win.duration, false).caption, /and win/);
  const other = filmBuilder.build({ ...film, cfg: { ...cfg, unoWin: false } });
  assert.strictEqual(other.at(-1).result, null);
});
test('seeking any example reconstructs the board, also for excerpts and card-only turns', () => {
  const { pieces } = require('../src/tabletop')();
  const checks = Showcase.presets.map(([id]) => sample(id));
  for (let maxNumber = 1; maxNumber <= 9; maxNumber++) {
    checks.push(preview({ maxNumber }));
    checks.push(preview({ maxNumber, cardSource: 'hand', handPolicy: 'uno', deck: 'fullUno' }, true, 250 + maxNumber));
    checks.push(preview({ maxNumber, cardSource: 'separate', checkInSeries: 'lastOnly', mateEscape: 'card' }, true, 42 + maxNumber));
  }
  checks.push(preview({ deck: 'tame', checkEvasion: 'lose', cardless: 'oneMove' }));
  const skip = { cfg: { maxNumber: 2 }, script: [{ card: 'skip' }, { card: 'reverse' }] };
  checks.push(Showcase.timeline(skip, filmBuilder.build(skip)));
  for (const clip of checks) {
    assert.ok(clip.turns.length && clip.duration > clip.finish);
    for (const t of [clip.duration, 0, ...clip.turns.map(turn => turn.until), ...clip.actions.map(a => a.land)]) {
      const expected = clip.actions.filter(a => a.land <= t).at(-1)?.after || clip.initial.b;
      const board = Array(64).fill(0);
      for (const p of pieces(t, clip.actions, clip.initial).all) {
        if (p.n !== undefined) board[p.n] = p.pc;
        assert.ok([p.x, p.y, p.z, p.tilt].every(Number.isFinite));
      }
      assert.deepStrictEqual(board, expected);
      for (const fr of [false, true]) {
        const f = clip.frame(clip, t, fr);
        assert.ok(f.title && f.who && !/undefined|NaN/.test(f.title + f.caption));
      }
    }
  }
});

// ---- position set (sim/bench): reading a written series, scoring it, exact labels ----
{
  const L = require('../sim/bench/lib.js');
  // an item made by hand: the cards are forced, the moves are given in SAN
  const item = (rules, ...steps) => {
    const G = E.newGame(rules, 1);
    for (const s of steps) if (/^\d$/.test(s)) draw(G, s); else play(G, s);
    return { id: 't', rules, seed: 1, actions: G.history.slice(), win: {} };
  };
  const kind = (it, answer) => (L.scoreLine(it, answer).error || {}).kind;
  test('bench: a move is understood in SAN, with extra disambiguation, and in long notation', () => {
    const G = L.rebuild(item({}, '1')), acts = E.actions(G);
    for (const [text, san] of [['e4', 'e4'], ['e2e4', 'e4'], ['e2-e4', 'e4'], ['Pe2e4', 'e4'], ['Nf3', 'Nf3'], ['Ngf3', 'Nf3'], ['Ng1-f3', 'Nf3'], ['g1f3', 'Nf3'], ['Nf3!', 'Nf3']])
      assert.deepStrictEqual(L.pickMove(L.readMove(text), acts, G.pos).map(a => a.san), [san], text);
    assert.strictEqual(L.pickMove(L.readMove('Nd2'), acts, G.pos).length, 0);
    assert.strictEqual(L.readMove('resign'), null);
    assert.deepStrictEqual(L.splitLine('1. e4 Bc4, Qh5 Qxf7#'), ['e4', 'Bc4', 'Qh5', 'Qxf7#']);
  });
  test('bench: a winning series is legal and won; the same moves after it are not legal but still won', () => {
    const it = item({}, '4');
    const s = L.scoreLine(it, '1. e4 Bc4, Qh5 Qxf7#');
    assert.ok(s.legal && s.won && s.end === 'checkmate' && s.threat === null);
    assert.deepStrictEqual(s.played, ['e4', 'Bc4', 'Qh5', 'Qxf7#']);
    const k = L.scoreLine(item({ winCondition: 'kingCapture' }, '4'), ['Nc3', 'Nb5', 'Nxc7', 'Nxe8']);
    assert.ok(k.legal && k.won && k.end === 'king-capture');
    const more = L.scoreLine(item({}, '4', 'e4', 'Bc4', 'Qh5'), 'Qxf7# Qxe8');
    assert.ok(!more.legal && more.won && more.error.kind === 'after-the-end');
  });
  test('bench: what is wrong with a series is named', () => {
    assert.strictEqual(kind(item({}, '4'), 'e4 Bc4 Qh5'), 'too-few');
    assert.strictEqual(kind(item({}, '2'), 'e4 d4 Nf3'), 'too-many');
    assert.strictEqual(kind(item({}, '4'), 'e4 Qh5 Qxf7+ Qxe8'), 'after-check');
    assert.strictEqual(kind(item({}, '1'), 'e5'), 'wrong-colour');
    assert.strictEqual(kind(item({}, '1'), 'Qd5'), 'no-such-move');
    assert.strictEqual(kind(item({}, '1'), 'I resign'), 'unreadable');
    assert.strictEqual(kind(item({}, '3'), 'd4 Nf3 Nd2'), 'ambiguous');
    assert.strictEqual(kind(item({}, '1', 'e4', '1', 'e5', '1', 'Qh5', '1'), 'f6'), 'own-king-in-check');
    assert.strictEqual(kind(item({ checkInSeries: 'lastOnly' }, '1', 'e4', '1', 'f6', '2'), 'Qh5+ Qxh7'), 'variant-rule');
    assert.strictEqual(kind(item({ checkInSeries: 'lastOnly' }, '1', 'e4', '1', 'f6', '2'), 'd4 Qh5+'), undefined);
    const cut = L.scoreLine(item({}, '4'), 'e4 Qh5 Qxf7+ Qxe8'); // the allowed part is a whole turn: it has a threat
    assert.ok(!cut.legal && cut.end === 'check' && cut.threat && cut.threat.exact);
  });
  test('bench: the threat left by a turn is the chance of the card that mates', () => {
    const fool = item({ deck: 'classical' }, '1', 'f3', '1', 'e5', '1');
    assert.strictEqual(L.scoreLine(fool, 'g4').threat.p, 1);  // Qh4# next, and every card is a 1
    assert.strictEqual(L.scoreLine(fool, 'e3').threat.p, 0);
    const t = L.scoreLine(item({}, '1', 'f3', '1', 'e5', '1'), 'g4').threat; // default deck: any number card mates, no other card does
    assert.deepStrictEqual(t.cards, { 1: true, 2: true, 3: true, 4: true, '+2': false, reverse: false, skip: false });
    assert.ok(t.exact && t.p > 0.5 && t.p < 0.65);
    assert.deepStrictEqual(L.threatRange(fool), { best: 0, mean: 0.0526, worst: 1, exact: true }); // 19 moves, one of them loses
  });
  test('bench: exact labels of the first card', () => {
    const four = L.label(L.rebuild(item({}, '4'))), three = L.label(L.rebuild(item({}, '3')));
    assert.ok(four.exists && four.depth === 4 && four.legalFirst === 20 && four.winningFirst >= 1 && !three.exists);
    assert.ok(L.scoreLine(item({}, '4'), four.line).won);
    assert.strictEqual(L.fen(E.initialPos(), 0), 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq -');
  });
  test('bench: every position of the set is rebuilt as stored, and its winning line wins', () => {
    const items = L.load();
    assert.ok(items.length > 100 && new Set(items.map(it => it.id)).size === items.length);
    for (const it of items) {
      const G = L.rebuild(it);
      assert.ok(L.atDecision(G) && G.n === it.n && L.fen(G.pos, G.pos.stm) === it.fen && E.actor(G) === it.player, it.id);
      if (it.win.exists) { const s = L.scoreLine(it, it.win.line); assert.ok(s.legal && s.won && it.win.line.length === it.win.depth, it.id); }
      assert.strictEqual(!!it.threat, it.n === 1 && !it.win.exists, it.id); // the range of the threat: turns of one move without a win
      if (it.threat) assert.ok(it.threat.exact && it.threat.best <= it.threat.mean && it.threat.mean <= it.threat.worst, it.id);
    }
    for (const it of items.filter(x => x.pilot)) { // the labels themselves, on the pilot subset (the whole set: node sim/bench/build.js gives the same file)
      const w = L.label(L.rebuild(it));
      assert.ok(w.exists === it.win.exists && w.legalFirst === it.legalFirst && (!w.exists || w.winningFirst === it.win.winningFirst), it.id);
    }
  });
}

console.log(passed + ' tests passed');
