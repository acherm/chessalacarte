// Position set (sim/bench/positions.jsonl): one turn of Chess à la Carte as a question with an exact answer.
// An item is a game stopped just after a number card n was drawn: the player has a series of n moves to choose.
// Shared by build.js (makes the set), baseline.js (scores the three AIs on it) and test/test.js.
const fs = require('fs');
const path = require('path');
const E = require('../../src/engine.js');
const AI = require('../../src/ai.js');

const FILE = path.join(__dirname, 'positions.jsonl');
const WIN_NODES = 3e6;   // budget of the exact win search; an item whose search runs out of it is not kept
const DROP_NODES = 5000; // budget of the search for a mate by drops (+2), counted in positions expanded

// The variants of the set, from classical chess to the default rules, then one rule changed at a time.
const VARIANTS = {
  classical: { deck: 'classical' },              // one move per turn, no special card: ordinary chess
  max1: { maxNumber: 1 },                        // one move per turn, with Skip, Reverse and +2
  max2: { maxNumber: 2 },
  max3: { maxNumber: 3 },
  default: {},                                   // numbers 1-4, a check ends the series
  lastOnly: { checkInSeries: 'lastOnly' },       // a check is only allowed on the last move of the series
  free: { checkInSeries: 'free' },               // a check does not end the series
  kingCapture: { winCondition: 'kingCapture' },  // no check rule: the king is captured
};

function fen(pos, color) {
  const rows = [];
  for (let r = 7; r >= 0; r--) {
    let row = '', gap = 0;
    for (let f = 0; f < 8; f++) {
      const p = pos.b[r * 8 + f];
      if (!p) { gap++; continue; }
      if (gap) { row += gap; gap = 0; }
      const ch = E.LETTER[E.typeOf(p)];
      row += E.colorOf(p) === E.W ? ch : ch.toLowerCase();
    }
    rows.push(row + (gap || ''));
  }
  const c = pos.castle, cas = (c & 1 ? 'K' : '') + (c & 2 ? 'Q' : '') + (c & 4 ? 'k' : '') + (c & 8 ? 'q' : '');
  return rows.join('/') + ' ' + (color === E.W ? 'w' : 'b') + ' ' + (cas || '-') + ' ' + (pos.ep >= 0 ? E.sqName(pos.ep) : '-');
}

/** The game of an item, at the moment of the decision: phase 'series', no move of the series played yet. */
function rebuild(item) {
  const G = E.newGame(item.rules, item.seed);
  for (const x of item.actions) E.apply(G, E.decodeAction(x));
  return G;
}
const atDecision = G => !G.result && G.phase === 'series' && G.idx === 0 && !G.rescue;

function sanLine(cfg, pos, color, line, n) {
  const out = [];
  line.forEach((m, i) => { const opts = E.seriesOptions(cfg, pos, color, i, n), o = opts.find(x => x.m === m); out.push(E.san(pos, color, o, opts)); pos = o.pos; });
  return out;
}

/**
 * Exact facts about a decision: is there a win inside this series, how short, and how many first moves keep it.
 * The opponent does not move during a series, so "a win exists" is a plain search over the player's own moves.
 * Returns null when the search ran out of budget (nothing is known for sure). brief: only whether a win exists.
 */
function label(G, brief) {
  const cfg = G.cfg, pos = G.pos, color = pos.stm, n = G.n;
  const r = AI.findWin(cfg, pos, color, n, WIN_NODES);
  if (!r.exact) return null;
  const first = E.seriesOptions(cfg, pos, color, 0, n);
  const out = { exists: !!r.line, legalFirst: first.length };
  if (!r.line || brief) return out;
  out.depth = r.line.length; out.line = sanLine(cfg, pos, color, r.line, n);
  let keep = 0;
  for (const o of first) {
    if (o.win || o.mate) { keep++; continue; }
    if (o.ends || n < 2) continue;
    const s = AI.findWin(cfg, o.pos, color, n - 1, WIN_NODES);
    if (!s.exact) return null;
    if (s.line) keep++;
  }
  out.winningFirst = keep;
  return out;
}

// ---------- reading a written move ----------
/** "Nf3", "Nbd7", "exd5", "e8=Q", "O-O", "e2e4", "Ng1-f3"… -> what the text says, or null if it is not a move. */
function readMove(text) {
  const s = String(text).trim().replace(/\s*e\.?p\.?$/i, '').replace(/[+#!?]+$/, '');
  if (/^[0Oo]-[0Oo]-[0Oo]$/.test(s)) return { castle: -1 };
  if (/^[0Oo]-[0Oo]$/.test(s)) return { castle: 1 };
  const type = ch => E.LETTER.indexOf(ch.toUpperCase());
  let m = /^([KQRBNP])?([a-h][1-8])[-x:]?([a-h][1-8])=?([QRBNqrbn])?$/.exec(s);
  if (m) return { piece: m[1] ? type(m[1]) : 0, from: E.sqOf(m[2]), to: E.sqOf(m[3]), promo: m[4] ? type(m[4]) : 0 };
  m = /^([KQRBN])?([a-h])?([1-8])?[x:]?([a-h][1-8])=?([QRBNqrbn])?$/.exec(s);
  if (m) return { piece: m[1] ? type(m[1]) : E.P, from: -1, file: m[2] ? 'abcdefgh'.indexOf(m[2]) : -1, rank: m[3] ? Number(m[3]) - 1 : -1, to: E.sqOf(m[4]), promo: m[5] ? type(m[5]) : 0 };
  return null;
}
/** The moves of `opts` ([{m}]) that the written move can mean in `pos`. One = understood, several = ambiguous, none = not among them. */
function pickMove(desc, opts, pos) {
  return opts.filter(o => {
    const m = o.m, from = E.mFrom(m), to = E.mTo(m), t = E.typeOf(pos.b[from]);
    if (desc.castle) return E.mFlag(m) === 2 && Math.sign(to - from) === desc.castle;
    if (to !== desc.to || (desc.promo && E.mPromo(m) !== desc.promo)) return false;
    if (desc.from >= 0) return from === desc.from && (!desc.piece || t === desc.piece);
    return t === desc.piece && (desc.file < 0 || (from & 7) === desc.file) && (desc.rank < 0 || (from >> 3) === desc.rank);
  });
}
/** Why a written move is not allowed now (it matched none of the allowed moves). */
function whyNot(G, text) {
  const desc = readMove(text), pos = G.pos, color = pos.stm, wrap = ms => ms.map(m => ({ m }));
  if (!desc) return 'unreadable';
  if (G.cfg.winCondition !== 'kingCapture') {
    if (pickMove(desc, E.legalMoves(pos, color), pos).length) return 'variant-rule';           // legal in chess, forbidden at this point of the series
    if (pickMove(desc, wrap(E.genPseudo(pos, color, true)), pos).length) return 'own-king-in-check';
  }
  if (pickMove(desc, wrap(E.genPseudo(pos, 1 - color, false)), pos).length) return 'wrong-colour'; // a move of the other side's pieces
  return 'no-such-move';
}
/** "1. e4 Bc4, Qh5 Qxf7#" -> ['e4', 'Bc4', 'Qh5', 'Qxf7#'] */
const splitLine = text => String(text).replace(/\b\d+\.+/g, ' ').split(/[\s,;]+/).filter(t => /[a-zA-Z0-9]/.test(t));

// ---------- what a turn leaves behind ----------
function dropWin(cfg, pos, color, left, budget) {
  const opts = E.dropOptions(cfg, pos, color, left);
  if (opts.some(o => o.win)) return true;
  if (left <= 1) return false;
  for (const o of opts) {
    if (o.ends) continue;
    if (budget.nodes-- <= 0) { budget.exhausted = true; return false; }
    if (dropWin(cfg, o.pos, color, left - 1, budget)) return true;
  }
  return false;
}
/**
 * G just after a turn (the next player is about to draw): the probability that their card lets them win at once.
 * Taken over the cards left in the pile they draw from, which is public (every card played is seen); a card that is
 * drawn again because it cannot answer a check is left out. Returns { p, cards: {card: wins}, exact }.
 */
function threat(G) {
  const cfg = G.cfg, pos = G.pos, opp = pos.stm, cm = cfg.winCondition === 'checkmate', chk = cm && E.inCheck(pos, opp);
  const pile = E.pileOf(G, E.actor(G)), left = pile.deck.length ? pile.deck : pile.discard;
  const count = {};
  for (const c of left) { const k = typeof c === 'string' ? c : c.k; count[k] = (count[k] || 0) + 1; }
  let exact = true;
  const memo = {}, budget = { nodes: DROP_NODES, exhausted: false };
  const len = n => E.seriesLength ? E.seriesLength(G, n, opp) : n; // moves the card really gives (rule option firstTurn)
  const wins = card => {
    if (card in memo) return memo[card];
    let w = false;
    if (E.isNumber(card) && card !== '0') { const r = AI.findWin(cfg, pos, opp, len(Number(card)), WIN_NODES); if (!r.exact) exact = false; w = !!r.line; }
    else if (card === '+2' || card === '+4') w = cm && dropWin(cfg, pos, opp, card === '+2' ? 2 : 4, budget);
    else if (card === 'wild') w = E.wildChoices(G).some(wins);
    return (memo[card] = w);
  };
  const redrawn = card => chk && cfg.checkEvasion === 'redraw' &&
    (card === '0' || card === 'skip' || ((card === '+2' || card === '+4') && !E.canResolveByDrops(pos, opp, card === '+2' ? 2 : 4, cfg)));
  let total = 0, bad = 0;
  const cards = {};
  for (const card of Object.keys(count).sort()) {
    if (redrawn(card)) continue;
    cards[card] = wins(card); total += count[card]; if (cards[card]) bad += count[card];
  }
  if (budget.exhausted) exact = false;
  return { p: total ? bad / total : 0, cards, exact };
}

// ---------- scoring an answer ----------
/**
 * Plays a written series (a text or an array of moves) on the item and says what happened:
 *   legal    the whole answer is one complete, allowed turn
 *   error    else { at, move, kind }: the first thing wrong. kind is one of
 *            unreadable, no-such-move, wrong-colour, own-king-in-check, variant-rule, ambiguous (the move itself);
 *            after-check, too-many, after-the-end, too-few (the length of the series)
 *   played   the moves that were played before that, in the engine's notation
 *   end      how the turn ended, if it did: all-played, check, stuck (no move left), or the reason the game ended
 *   won, drawn   the game ended in this turn
 *   threat   if the turn ended and the game goes on: see threat()
 * won, end and threat describe the allowed part of the answer, so an answer that mates and then goes on is won and not legal.
 */
function scoreLine(item, answer) {
  const moves = Array.isArray(answer) ? answer : splitLine(answer);
  const G = rebuild(item), n = G.n, turn = G.turn, who = E.actor(G);
  const out = { legal: false, error: null, played: [], end: null, won: false, drawn: false, threat: null };
  const over = () => !!G.result || G.turn !== turn;
  for (let i = 0; i < moves.length && !out.error; i++) {
    if (over()) { out.error = { at: i, move: moves[i], kind: G.result ? 'after-the-end' : out.end === 'check' ? 'after-check' : 'too-many' }; break; }
    const acts = E.actions(G).filter(a => a.t === 'move'), desc = readMove(moves[i]), found = desc ? pickMove(desc, acts, G.pos) : [];
    if (found.length !== 1) { out.error = { at: i, move: moves[i], kind: found.length ? 'ambiguous' : whyNot(G, moves[i]) }; break; }
    out.played.push(found[0].san);
    E.apply(G, found[0]);
    if (over()) out.end = G.result ? G.result.reason : out.played.length === n ? 'all-played' : found[0].o.ends ? 'check' : 'stuck';
  }
  if (!out.error && !over()) {
    if (E.actions(G).some(a => a.t === 'end')) { E.apply(G, { t: 'end' }); out.end = 'ended'; }
    else out.error = { at: moves.length, move: null, kind: 'too-few' };
  }
  out.legal = !out.error;
  if (G.result) { out.won = G.result.winner === who; out.drawn = G.result.winner === null; }
  else if (over()) out.threat = threat(G);
  return out;
}

/**
 * A turn of one move: the threat left by every allowed move that does not end the game, as { best, mean, worst, exact }.
 * best is what a perfect defender leaves, mean what a move taken at random leaves. Exhaustive, so only asked for one move.
 */
function threatRange(item) {
  const ps = [];
  let exact = true;
  for (const a of E.actions(rebuild(item)).filter(a => a.t === 'move')) {
    const s = scoreLine(item, [a.san]);
    if (s.threat) { ps.push(s.threat.p); if (!s.threat.exact) exact = false; }
  }
  const r = x => Number(x.toFixed(4));
  return ps.length ? { best: r(Math.min(...ps)), mean: r(ps.reduce((a, b) => a + b, 0) / ps.length), worst: r(Math.max(...ps)), exact } : null;
}

const load = file => fs.readFileSync(file || FILE, 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l));

// ---------- results: one record per answer, whoever gave it ----------
/** { id, player, rep, moves, legal, error, won, end, threat }: threat is the probability of threat(), or null. */
function record(item, player, rep, answer) {
  const s = scoreLine(item, answer);
  return { id: item.id, player, rep, moves: Array.isArray(answer) ? answer : splitLine(answer), legal: s.legal, error: s.error ? s.error.kind : null,
    won: s.won, end: s.end, threat: s.threat ? Number(s.threat.p.toFixed(4)) : null, exact: s.threat ? s.threat.exact : true };
}
/**
 * Markdown table, one row per variant. For each player:
 *   legal   share of answers that are one complete, allowed turn
 *   found   where a win exists in the series, share of legal answers that play one
 *   threat  where none exists, mean probability that the opponent's next card wins at once after a legal answer
 *   avoidable  on the turns of one move among those, the same minus the least any move leaves (item.threat.best): 0% is a perfect defence
 * An answer that is not legal counts as a win not found; it has no threat.
 */
function table(items, records, players) {
  const byId = new Map(items.map(it => [it.id, it])), pct = (a, b) => b ? (100 * a / b).toFixed(0) + '%' : '-';
  const cellOf = (rs, pl) => {
    const mine = rs.filter(r => r.player === pl), wins = mine.filter(r => byId.get(r.id).win.exists);
    const quiet = mine.filter(r => !byId.get(r.id).win.exists && r.legal && r.threat !== null), one = quiet.filter(r => byId.get(r.id).threat);
    const mean = (rs2, f) => rs2.length ? (100 * rs2.reduce((a, r) => a + f(r), 0) / rs2.length).toFixed(1) + '%' : '-';
    return [pct(mine.filter(r => r.legal).length, mine.length), pct(wins.filter(r => r.legal && r.won).length, wins.length),
      mean(quiet, r => r.threat), mean(one, r => r.threat - byId.get(r.id).threat.best)];
  };
  const variants = Array.from(new Set(items.map(it => it.variant)));
  let out = '| variant | positions | with a win | ' + players.map(p => p + ': legal | ' + p + ': found | ' + p + ': threat | ' + p + ': avoidable').join(' | ') + ' |\n|---|---|---|' + players.map(() => '---|---|---|---|').join('') + '\n';
  for (const v of variants.concat(['all'])) {
    const its = items.filter(it => v === 'all' || it.variant === v), ids = new Set(its.map(it => it.id)), rs = records.filter(r => ids.has(r.id));
    out += '| ' + [v, its.length, its.filter(it => it.win.exists).length].concat(...players.map(p => cellOf(rs, p))).join(' | ') + ' |\n';
  }
  return out;
}

module.exports = { FILE, VARIANTS, WIN_NODES, fen, rebuild, atDecision, label, readMove, pickMove, whyNot, splitLine, threat, threatRange, scoreLine, load, record, table };
