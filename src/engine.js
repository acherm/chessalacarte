/* Chess à la Carte engine — implements RULES.md. Works in Node (module.exports) and in the browser (window.ChessALaCarte). */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.ChessALaCarte = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const W = 0, B = 1;
  const P = 1, N = 2, BI = 3, R = 4, Q = 5, K = 6;
  const LETTER = ' PNBRQK';
  const VALUE = [0, 100, 300, 320, 500, 900, 0];

  const colorOf = p => p >> 3;
  const typeOf = p => p & 7;
  const mk = (c, t) => t | (c << 3);
  const sqName = s => 'abcdefgh'[s & 7] + ((s >> 3) + 1);
  const sqOf = n => 'abcdefgh'.indexOf(n[0]) + 8 * (parseInt(n[1], 10) - 1);

  // ---------- precomputed geometry ----------
  const KNIGHT = [], KING = [], RAYS = [], PAWN_ATT = [[], []];
  const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]; // 0-3 orthogonal, 4-7 diagonal
  for (let s = 0; s < 64; s++) {
    const f = s & 7, r = s >> 3;
    const on = (ff, rr) => ff >= 0 && ff < 8 && rr >= 0 && rr < 8;
    KNIGHT[s] = []; KING[s] = []; RAYS[s] = [];
    for (const [df, dr] of [[1, 2], [2, 1], [-1, 2], [-2, 1], [1, -2], [2, -1], [-1, -2], [-2, -1]])
      if (on(f + df, r + dr)) KNIGHT[s].push(f + df + 8 * (r + dr));
    for (const [df, dr] of DIRS) {
      if (on(f + df, r + dr)) KING[s].push(f + df + 8 * (r + dr));
      const ray = [];
      for (let ff = f + df, rr = r + dr; on(ff, rr); ff += df, rr += dr) ray.push(ff + 8 * rr);
      RAYS[s].push(ray);
    }
    PAWN_ATT[W][s] = []; PAWN_ATT[B][s] = [];
    for (const df of [-1, 1]) {
      if (on(f + df, r + 1)) PAWN_ATT[W][s].push(f + df + 8 * (r + 1));
      if (on(f + df, r - 1)) PAWN_ATT[B][s].push(f + df + 8 * (r - 1));
    }
  }

  // ---------- position ----------
  function emptyPos() {
    return { b: new Int8Array(64), stm: W, castle: 0, ep: -1, pool: [new Int8Array(7), new Int8Array(7)], ksq: [-1, -1] };
  }
  function initialPos() {
    const p = emptyPos();
    const back = [R, N, BI, Q, K, BI, N, R];
    for (let f = 0; f < 8; f++) {
      p.b[f] = mk(W, back[f]); p.b[8 + f] = mk(W, P);
      p.b[48 + f] = mk(B, P); p.b[56 + f] = mk(B, back[f]);
    }
    p.castle = 15; p.ksq = [4, 60];
    return p;
  }
  function clonePos(p) {
    return { b: p.b.slice(), stm: p.stm, castle: p.castle, ep: p.ep, pool: [p.pool[0].slice(), p.pool[1].slice()], ksq: [p.ksq[0], p.ksq[1]] };
  }
  function posKey(p) { return String.fromCharCode.apply(null, p.b) + p.castle + ',' + p.ep; }

  /** Is square `sq` attacked by a piece of colour `by`? */
  function attacked(b, sq, by) {
    let i, t, ray, d, j, p;
    const pa = PAWN_ATT[1 - by][sq], pawn = mk(by, P);
    for (i = 0; i < pa.length; i++) if (b[pa[i]] === pawn) return true;
    t = KNIGHT[sq]; p = mk(by, N);
    for (i = 0; i < t.length; i++) if (b[t[i]] === p) return true;
    t = KING[sq]; p = mk(by, K);
    for (i = 0; i < t.length; i++) if (b[t[i]] === p) return true;
    const rook = mk(by, R), bishop = mk(by, BI), queen = mk(by, Q);
    for (d = 0; d < 8; d++) {
      ray = RAYS[sq][d];
      for (j = 0; j < ray.length; j++) {
        p = b[ray[j]];
        if (p === 0) continue;
        if (p === queen || p === (d < 4 ? rook : bishop)) return true;
        break;
      }
    }
    return false;
  }
  function inCheck(pos, color) { return pos.ksq[color] >= 0 && attacked(pos.b, pos.ksq[color], 1 - color); }

  // move = from | to<<6 | promo<<12 | flag<<15 ; flag: 1 en passant, 2 castling, 3 double pawn step
  const mFrom = m => m & 63, mTo = m => (m >> 6) & 63, mPromo = m => (m >> 12) & 7, mFlag = m => m >> 15;

  /** Pseudo-legal moves. strict=true: classical (no king capture, castling attack tests). */
  function genPseudo(pos, color, strict) {
    const b = pos.b, out = [], opp = 1 - color;
    const canTake = t => t !== 0 && colorOf(t) === opp && (!strict || typeOf(t) !== K);
    for (let s = 0; s < 64; s++) {
      const p = b[s];
      if (p === 0 || colorOf(p) !== color) continue;
      const t = typeOf(p);
      if (t === P) {
        const dir = color === W ? 8 : -8, to = s + dir;
        const last = color === W ? 7 : 0, start = color === W ? 1 : 6;
        const push = (dst, flag) => {
          if ((dst >> 3) === last) for (const pr of [Q, R, BI, N]) out.push(s | dst << 6 | pr << 12);
          else out.push(s | dst << 6 | flag << 15);
        };
        if (to >= 0 && to < 64 && b[to] === 0) {
          push(to, 0);
          if ((s >> 3) === start && b[to + dir] === 0) out.push(s | (to + dir) << 6 | 3 << 15);
        }
        for (const c of PAWN_ATT[color][s]) {
          if (canTake(b[c])) push(c, 0);
          else if (c === pos.ep && b[c] === 0 && b[c - dir] === mk(opp, P)) out.push(s | c << 6 | 1 << 15);
        }
      } else if (t === N || t === K) {
        const tb = t === N ? KNIGHT[s] : KING[s];
        for (const c of tb) if (b[c] === 0 || canTake(b[c])) out.push(s | c << 6);
        if (t === K) {
          const home = color === W ? 4 : 60, rk = mk(color, R);
          if (s === home && !(strict && attacked(b, home, opp))) {
            if ((pos.castle & (color === W ? 1 : 4)) && b[home + 1] === 0 && b[home + 2] === 0 && b[home + 3] === rk &&
              !(strict && (attacked(b, home + 1, opp) || attacked(b, home + 2, opp)))) out.push(s | (home + 2) << 6 | 2 << 15);
            if ((pos.castle & (color === W ? 2 : 8)) && b[home - 1] === 0 && b[home - 2] === 0 && b[home - 3] === 0 && b[home - 4] === rk &&
              !(strict && (attacked(b, home - 1, opp) || attacked(b, home - 2, opp)))) out.push(s | (home - 2) << 6 | 2 << 15);
          }
        }
      } else {
        const d0 = t === BI ? 4 : 0, d1 = t === R ? 4 : 8;
        for (let d = d0; d < d1; d++) {
          const ray = RAYS[s][d];
          for (let j = 0; j < ray.length; j++) {
            const c = ray[j];
            if (b[c] === 0) { out.push(s | c << 6); continue; }
            if (canTake(b[c])) out.push(s | c << 6);
            break;
          }
        }
      }
    }
    return out;
  }

  const ROOK_RIGHT = { 0: 2, 7: 1, 56: 8, 63: 4 };
  /** Apply a move; returns a new position. Does NOT flip stm (series!). */
  function make(pos, m) {
    const n = clonePos(pos), b = n.b;
    const from = mFrom(m), to = mTo(m), promo = mPromo(m), flag = mFlag(m);
    const p = b[from], color = colorOf(p), t = typeOf(p), victim = b[to];
    if (victim) {
      n.pool[colorOf(victim)][typeOf(victim)]++;
      if (typeOf(victim) === K) n.ksq[colorOf(victim)] = -1;
      if (ROOK_RIGHT[to]) n.castle &= ~ROOK_RIGHT[to];
    }
    if (flag === 1) { const c = to + (color === W ? -8 : 8); n.pool[1 - color][P]++; b[c] = 0; }
    b[from] = 0; b[to] = promo ? mk(color, promo) : p;
    if (flag === 2) {
      if (to > from) { b[to - 1] = b[to + 1]; b[to + 1] = 0; } else { b[to + 1] = b[to - 2]; b[to - 2] = 0; }
    }
    if (t === K) { n.ksq[color] = to; n.castle &= color === W ? ~3 : ~12; }
    if (ROOK_RIGHT[from]) n.castle &= ~ROOK_RIGHT[from];
    n.ep = flag === 3 ? (from + to) >> 1 : -1;
    return n;
  }
  function dropPos(pos, color, type, sq) {
    const n = clonePos(pos);
    n.b[sq] = mk(color, type); n.pool[color][type]--; n.ep = -1;
    return n;
  }

  /** Classical legal moves of `color` as [{m, pos}] (pos = position after the move). */
  function legalMoves(pos, color) {
    const out = [];
    for (const m of genPseudo(pos, color, true)) {
      const c = make(pos, m);
      if (!attacked(c.b, c.ksq[color], 1 - color)) out.push({ m, pos: c });
    }
    return out;
  }
  function hasLegal(pos, color) {
    for (const m of genPseudo(pos, color, true)) {
      const c = make(pos, m);
      if (!attacked(c.b, c.ksq[color], 1 - color)) return true;
    }
    return false;
  }

  // ---------- configuration ----------
  const DECKS = {
    demo: { numbers: { 1: 8, 2: 8, 3: 8, 4: 8 }, skip: 8, reverse: 8, draw2: 8, wild: 0, wild4: 0 },
    fullUno: { numbers: { 0: 4, 1: 8, 2: 8, 3: 8, 4: 8, 5: 8, 6: 8, 7: 8, 8: 8, 9: 8 }, skip: 8, reverse: 8, draw2: 8, wild: 4, wild4: 4 },
    tame: { numbers: { 1: 16, 2: 8, 3: 4 }, skip: 4, reverse: 4, draw2: 8, wild: 0, wild4: 0 },
    upTo2: { numbers: { 1: 12, 2: 12 }, skip: 4, reverse: 4, draw2: 8, wild: 0, wild4: 0 },
    classical: { numbers: { 1: 1 }, skip: 0, reverse: 0, draw2: 0, wild: 0, wild4: 0 },
  };
  const DEFAULTS = {
    winCondition: 'checkmate',   // 'checkmate' | 'kingCapture'
    checkInSeries: 'endsSeries', // 'endsSeries' | 'lastOnly' | 'free'
    checkEvasion: 'redraw',      // 'redraw' | 'lose'
    mustPlayAll: true,
    maxNumber: undefined,        // 1..9: highest number card (8 copies of each number 1..max); undefined = the deck preset's own numbers (4 for the default deck)
    mateEscape: 'none',          // 'none' (checkmate ends the game) | 'card' (the mated player still gets a card: n >= 2 moves or +2/+4 may save the king; Reverse never does)
    cardSource: 'pile',          // 'pile' (shared) | 'separate' (one pile per player) | 'hand' (choose a card)
    cardless: 'none',            // 'none' | 'oneMove' (a player may decline the card and play one classical move)
    handPolicy: 'refill',        // hand only: 'refill' (draw back up to handSize) | 'uno' (colour/symbol matching, hand shrinks)
    unoWin: false,               // hand + uno only: emptying your hand wins
    handSize: 7,
    firstTurn: 'free',           // 'free' | 'one' (the first series of each colour has a single move, whatever the number on the card)
    dropCheck: 'any',            // checkmate mode, +2 / +4: 'any' | 'noMate' (no drop may leave the opponent checkmated) | 'noCheck' (a returned piece may not give check)
    dropZone: 'any',             // +2 / +4: 'any' | 'ownHalf' (pieces come back on the dropper's own four ranks only)
    deck: 'demo',
    maxTurns: 300,
  };
  function normalizeCfg(cfg) {
    const c = Object.assign({}, DEFAULTS, cfg || {});
    if (typeof c.deck === 'string') { c.deckName = c.deck; c.deck = DECKS[c.deck]; }
    if (!c.deck) throw new Error('unknown deck');
    for (const [k, values] of [['firstTurn', ['free', 'one']], ['dropCheck', ['any', 'noMate', 'noCheck']], ['dropZone', ['any', 'ownHalf']]])
      if (!values.includes(c[k])) throw new Error(k + ' must be one of ' + values.join(', '));
    if (c.maxNumber !== undefined && c.maxNumber !== null) { // highest number card: the preset's numbers become 1..maxNumber, 8 of each
      const max = Number(c.maxNumber);
      if (!(Number.isInteger(max) && max >= 1 && max <= 9)) throw new Error('maxNumber must be 1..9');
      const numbers = {};
      if (c.deck.numbers[0]) numbers[0] = c.deck.numbers[0];
      for (let n = 1; n <= max; n++) numbers[n] = 8;
      c.deck = Object.assign({}, c.deck, { numbers });
    }
    const nums = Object.keys(c.deck.numbers).map(Number).filter(n => n >= 1 && c.deck.numbers[n] > 0);
    if (!nums.length) throw new Error('the deck needs at least one number card >= 1');
    c.numbersAvail = nums.sort((a, b) => a - b);
    return c;
  }
  function buildDeck(d) {
    const cards = [];
    for (const n of Object.keys(d.numbers)) for (let i = 0; i < d.numbers[n]; i++) cards.push(String(n));
    for (const [k, name] of [['skip', 'skip'], ['reverse', 'reverse'], ['draw2', '+2'], ['wild', 'wild'], ['wild4', '+4']])
      for (let i = 0; i < (d[k] || 0); i++) cards.push(name);
    return cards;
  }
  /** Hand mode: cards carry one of 4 colours (c = 0..3), wilds have c = -1. */
  function buildColouredDeck(d) {
    const cards = [];
    const add = (k, n, wild) => { for (let i = 0; i < n; i++) cards.push({ k, c: wild ? -1 : i % 4 }); };
    for (const n of Object.keys(d.numbers)) add(String(n), d.numbers[n]);
    add('skip', d.skip || 0); add('reverse', d.reverse || 0); add('+2', d.draw2 || 0);
    add('wild', d.wild || 0, true); add('+4', d.wild4 || 0, true);
    return cards;
  }
  /** Probability of each card kind in a fresh deck. */
  function deckProbs(d) {
    const cards = buildDeck(d), pr = {};
    for (const c of cards) pr[c] = (pr[c] || 0) + 1 / cards.length;
    return pr;
  }
  function mulberry32(a) {
    return function () {
      a |= 0; a = a + 0x6D2B79F5 | 0;
      let t = Math.imul(a ^ a >>> 15, 1 | a);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }
  function shuffle(a, rng) {
    for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); const t = a[i]; a[i] = a[j]; a[j] = t; }
    return a;
  }

  // ---------- series of moves (RULES §4) ----------
  /** Allowed moves for move number idx (0-based) of a series of n. Each: {m,pos,check,mate,win,ends}. */
  function seriesOptions(cfg, pos, color, idx, n) {
    const opp = 1 - color;
    if (cfg.winCondition === 'kingCapture') {
      if (pos.ksq[color] < 0) return [];
      return genPseudo(pos, color, false).map(m => {
        const c = make(pos, m), win = c.ksq[opp] < 0;
        return { m, pos: c, check: false, mate: false, win, ends: win };
      });
    }
    const all = legalMoves(pos, color);
    for (const o of all) {
      o.check = inCheck(o.pos, opp);
      o.mate = o.check && !hasLegal(o.pos, opp);
      o.win = o.mate && cfg.mateEscape !== 'card';
    }
    const mode = cfg.checkInSeries;
    if (mode === 'free') { for (const o of all) o.ends = o.mate; return all; }
    if (mode === 'lastOnly' && cfg.mustPlayAll && idx < n - 1) {
      const quiet = all.filter(o => !o.check);
      if (quiet.length) { for (const o of quiet) o.ends = false; return quiet; }
    }
    for (const o of all) o.ends = o.check;
    return all;
  }

  // ---------- rescue series (RULES §6.4): a checkmated player with a number card n >= 2 ----------
  /** Can `color` reach a position where its king is not in check within k pseudo-legal moves (kings are never captured)? */
  function rescueExists(pos, color, k, budget) {
    budget = budget || { nodes: 300000 };
    for (let d = 0; d <= k; d++) { if (rescueDfs(pos, color, d, budget, new Set())) return true; if (budget.nodes <= 0) return false; }
    return false;
  }
  function rescueDfs(pos, color, d, budget, seen) {
    if (!inCheck(pos, color)) return true;
    if (d <= 0 || budget.nodes-- <= 0) return false;
    const key = posKey(pos) + ':' + d;
    if (seen.has(key)) return false;
    seen.add(key);
    for (const m of genPseudo(pos, color, true)) if (rescueDfs(make(pos, m), color, d - 1, budget, seen)) return true;
    return false;
  }
  /** Moves of a rescue series while the mover is still in check: own king may stay in check, provided the series can still end safely. */
  function rescueOptions(cfg, pos, color, idx, n) {
    const out = [], opp = 1 - color;
    for (const m of genPseudo(pos, color, true)) {
      const c = make(pos, m), still = inCheck(c, color);
      if (still && !(idx + 1 < n && rescueExists(c, color, n - idx - 1))) continue;
      const check = inCheck(c, opp), mate = !still && check && !hasLegal(c, opp);
      out.push({ m, pos: c, check, mate, win: false, ends: !still && (cfg.checkInSeries === 'free' ? mate : check) });
    }
    return out;
  }

  // ---------- drops (RULES §5) ----------
  function checkers(pos, color) {
    // squares of enemy pieces giving check to `color`, with the squares in between (for sliders)
    const k = pos.ksq[color], b = pos.b, opp = 1 - color, res = [];
    for (const s of PAWN_ATT[color][k]) if (b[s] === mk(opp, P)) res.push({ sq: s, between: [] });
    for (const s of KNIGHT[k]) if (b[s] === mk(opp, N)) res.push({ sq: s, between: [] });
    for (let d = 0; d < 8; d++) {
      const ray = RAYS[k][d], bt = [];
      for (const s of ray) {
        const p = b[s];
        if (p === 0) { bt.push(s); continue; }
        if (colorOf(p) === opp && (typeOf(p) === Q || typeOf(p) === (d < 4 ? R : BI))) res.push({ sq: s, between: bt });
        break;
      }
    }
    return res;
  }
  const dropOk = (type, sq) => type !== P || ((sq >> 3) !== 0 && (sq >> 3) !== 7);
  /** RULES §5.1, dropZone: may `color` put a piece back on this square at all? */
  const zoneOk = (cfg, color, sq) => !cfg || cfg.dropZone !== 'ownHalf' || (color === W ? (sq >> 3) <= 3 : (sq >> 3) >= 4);
  /** RULES §5.1, dropCheck (checkmate mode): `c` is the position after a drop by `color`; does the rule forbid it? */
  function dropForbidden(cfg, c, color) {
    if (!cfg || cfg.winCondition !== 'checkmate' || cfg.dropCheck === 'any' || !inCheck(c, 1 - color)) return false;
    return cfg.dropCheck === 'noCheck' || !hasLegal(c, 1 - color);
  }
  /** Can `color` leave check using at most k drops? With cfg, only drops that its dropZone / dropCheck allow are counted. */
  function canResolveByDrops(pos, color, k, cfg) {
    if (!inCheck(pos, color)) return true;
    if (k <= 0) return false;
    const ch = checkers(pos, color);
    if (ch.length > k) return false;
    for (const c of ch) for (const s of c.between) for (let t = P; t <= Q; t++) {
      if (pos.pool[color][t] <= 0 || !dropOk(t, s) || !zoneOk(cfg, color, s)) continue;
      const d = dropPos(pos, color, t, s);
      if (!dropForbidden(cfg, d, color) && canResolveByDrops(d, color, k - 1, cfg)) return true;
    }
    return false;
  }
  /** Allowed drops with `left` drops remaining. Each: {type, sq, pos, check, mate, win, ends}. */
  function dropOptions(cfg, pos, color, left) {
    const out = [], opp = 1 - color, cm = cfg.winCondition === 'checkmate';
    const chk = cm && inCheck(pos, color);
    const stopOnCheck = cfg.checkInSeries !== 'free';
    for (let t = P; t <= Q; t++) {
      if (pos.pool[color][t] <= 0) continue;
      for (let s = 0; s < 64; s++) {
        if (pos.b[s] !== 0 || !dropOk(t, s) || !zoneOk(cfg, color, s)) continue;
        const c = dropPos(pos, color, t, s);
        const o = { type: t, sq: s, pos: c, check: false, mate: false, win: false, ends: false };
        if (cm) {
          o.check = inCheck(c, opp);
          const dead = o.check && !hasLegal(c, opp); // the opponent is checkmated on the board
          if (o.check && (cfg.dropCheck === 'noCheck' || (cfg.dropCheck === 'noMate' && dead))) continue; // RULES §5.1
          o.mate = dead && !inCheck(c, color);
          const still = chk && inCheck(c, color); // dropper still in check: the phase cannot end yet
          o.win = o.mate && cfg.mateEscape !== 'card'; o.ends = o.check && stopOnCheck && !still;
          if (still && (left <= 1 || !canResolveByDrops(c, color, left - 1, cfg))) continue;
        }
        out.push(o);
      }
    }
    return out;
  }

  // ---------- notation ----------
  function san(pos, color, o, all) {
    const m = o.m, from = mFrom(m), to = mTo(m), flag = mFlag(m), t = typeOf(pos.b[from]);
    let s;
    if (flag === 2) s = to > from ? 'O-O' : 'O-O-O';
    else {
      const cap = pos.b[to] !== 0 || flag === 1;
      if (t === P) s = (cap ? 'abcdefgh'[from & 7] + 'x' : '') + sqName(to) + (mPromo(m) ? '=' + LETTER[mPromo(m)] : '');
      else {
        let dis = '';
        const others = all.filter(x => x.m !== m && mTo(x.m) === to && typeOf(pos.b[mFrom(x.m)]) === t);
        if (others.length) {
          if (!others.some(x => (mFrom(x.m) & 7) === (from & 7))) dis = 'abcdefgh'[from & 7];
          else if (!others.some(x => (mFrom(x.m) >> 3) === (from >> 3))) dis = String((from >> 3) + 1);
          else dis = sqName(from);
        }
        s = LETTER[t] + dis + (cap ? 'x' : '') + sqName(to);
      }
    }
    return s + (o.mate ? '#' : o.check ? '+' : o.win ? '#' : '');
  }
  const stripSan = s => s.replace(/[+#x=]/g, '');

  // ---------- game (RULES §2, §3) ----------
  function newGame(cfg, seed) {
    const c = normalizeCfg(cfg);
    if (seed === undefined) seed = (Math.random() * 2 ** 32) >>> 0;
    const rng = mulberry32(seed);
    const hand = c.cardSource === 'hand';
    const G = {
      cfg: c, rng, pos: initialPos(), whiteHolder: 0, deck: shuffle(hand ? buildColouredDeck(c.deck) : buildDeck(c.deck), rng), discard: [],
      hands: [[], []], top: null, cardObj: null, cur: 0,
      seed, cfgIn: Object.assign({}, cfg || {}), history: [], // enough to rebuild the game: see serialize()
      turn: 0, phase: hand ? 'choose' : 'draw', card: null, n: 0, idx: 0, left: 0, result: null, log: [], _acts: null,
      started: [false, false], // per colour: has it begun a series yet? (firstTurn)
      stats: { redraws: 0, cards: [] },
    };
    if (c.cardSource === 'separate') G.secondPile = { deck: shuffle(buildDeck(c.deck), rng), discard: [] };
    if (hand) for (let i = 0; i < c.handSize; i++) for (const p of [0, 1]) drawToHand(G, p);
    return G;
  }
  function drawToHand(G, who) { const c = drawCard(G); if (c) G.hands[who].push(c); return !!c; }
  /** Hand mode: may this card be played now? Uno matching (uno policy) and, in check, only cards that can answer the check. */
  function cardUsable(G, card) {
    const cfg = G.cfg, pos = G.pos, color = pos.stm, top = G.top;
    if (cfg.handPolicy === 'uno' && top && card.c >= 0 && top.c >= 0 && card.c !== top.c && card.k !== top.k) return false;
    if (G.mated) return cardRescues(G, card.k);
    if (!(cfg.winCondition === 'checkmate' && inCheck(pos, color))) return true;
    if (card.k === 'skip' || card.k === '0') return false;
    if (card.k === '+2') return canResolveByDrops(pos, color, 2, cfg);
    if (card.k === '+4') return canResolveByDrops(pos, color, 4, cfg);
    return true;
  }
  const holder = (G, color) => color === W ? G.whiteHolder : 1 - G.whiteHolder;
  const actor = G => holder(G, G.pos.stm);
  const isNumber = card => /^[0-9]$/.test(card);
  /** RULES §6.6, firstTurn: how many moves a number card n gives to `color` now. Its first series has one move. */
  const seriesLength = (G, n, color) => G.cfg.firstTurn === 'one' && n > 1 && !G.started[color] ? 1 : n;

  /** RULES §6.4: can this card save a checkmated player? Reverse, Skip, 0 and a single move never do. */
  function cardRescues(G, k) {
    const pos = G.pos, color = pos.stm;
    if (isNumber(k)) { const n = seriesLength(G, Number(k), color); return n >= 2 && rescueExists(pos, color, n); }
    if (k === '+2') return canResolveByDrops(pos, color, 2, G.cfg);
    if (k === '+4') return canResolveByDrops(pos, color, 4, G.cfg);
    if (k === 'wild') return wildChoices(G).length > 0;
    return false;
  }
  function wildChoices(G) {
    if (G.mated) return G.cfg.numbersAvail.map(String).concat(['+2']).filter(k => cardRescues(G, k));
    const cm = G.cfg.winCondition === 'checkmate', chk = cm && inCheck(G.pos, G.pos.stm);
    const out = G.cfg.numbersAvail.map(String);
    if (!chk) out.push('skip');
    out.push('reverse');
    if (!chk || canResolveByDrops(G.pos, G.pos.stm, 2, G.cfg)) out.push('+2');
    return out;
  }

  function actions(G) {
    if (G._acts) return G._acts;
    let a = [];
    const color = G.pos.stm;
    if (G.result) a = [];
    else if (G.phase === 'draw') { a = [{ t: 'draw' }]; if (G.cfg.cardless === 'oneMove' && !G.mated) a.push({ t: 'nocard' }); }
    else if (G.phase === 'choose') {
      const hand = G.hands[actor(G)], seen = new Set();
      const chk = G.cfg.winCondition === 'checkmate' && inCheck(G.pos, color);
      hand.forEach((card, i) => {
        const key = card.k + card.c;
        if (seen.has(key) || !cardUsable(G, card)) return;
        seen.add(key); a.push({ t: 'play', i, card });
      });
      if (G.mated) { /* only a rescuing card; beginTurn has already ended the game if there is none */ }
      else if (G.cfg.cardless === 'oneMove') a.push({ t: 'nocard' });     // one classical move (uno policy: after drawing a card)
      else if (G.cfg.handPolicy === 'uno') { if (!chk || !a.length) a.push({ t: 'take' }); } // draw one; pass unless in check
      else if (!a.length) a.push({ t: 'mulligan' });                      // refill policy, in check, no card answers it
    }
    else if (G.phase === 'wild') a = wildChoices(G).map(c => ({ t: 'wild', as: c }));
    else if (G.phase === 'series') {
      const opts = G.rescue && inCheck(G.pos, color) ? rescueOptions(G.cfg, G.pos, color, G.idx, G.n) : seriesOptions(G.cfg, G.pos, color, G.idx, G.n);
      a = opts.map(o => ({ t: 'move', m: o.m, o, san: san(G.pos, color, o, opts) }));
      if (!G.cfg.mustPlayAll && G.idx > 0) a.push({ t: 'end' });
    } else if (G.phase === 'drop') {
      a = dropOptions(G.cfg, G.pos, color, G.left).map(o => ({ t: 'drop', type: o.type, sq: o.sq, o, san: LETTER[o.type] + '@' + sqName(o.sq) + (o.mate ? '#' : o.check ? '+' : '') }));
      if (!(G.cfg.winCondition === 'checkmate' && inCheck(G.pos, color))) a.push({ t: 'end' });
    }
    G._acts = a;
    return a;
  }

  function finish(G, winner, reason) {
    G.result = { winner, reason, turn: G.turn, card: G.card };
    G.phase = 'over';
    G.log.push({ type: 'result', winner, reason });
  }
  // Reverse changes ownership of the chessmen only. A drawn card goes back
  // to the drawer's own discard, even if the board has already turned.
  function pileOf(G, who) { return who === 1 && G.secondPile ? G.secondPile : G; }
  function drawCard(G) {
    const pile = pileOf(G, actor(G));
    if (!pile.deck.length) { pile.deck = shuffle(pile.discard, G.rng); pile.discard = []; }
    return pile.deck.pop();
  }
  function endTurn(G) {
    if (G.phase !== 'series') G.pos.ep = -1;
    G.pos.stm ^= 1;
    closeTurn(G);
  }
  /** End-of-turn bookkeeping common to all cards (Reverse included, which does not flip stm). */
  function closeTurn(G) {
    const cfg = G.cfg, hand = cfg.cardSource === 'hand';
    G.turn++;
    if (G.cardObj) G.discard.push(G.cardObj); else if (G.card && !hand) pileOf(G, G.cur).discard.push(G.card);
    G.mated = false; G.rescue = false;
    if (cfg.winCondition === 'checkmate' && !hasLegal(G.pos, G.pos.stm)) {
      if (!inCheck(G.pos, G.pos.stm)) return finish(G, null, 'stalemate');
      if (cfg.mateEscape !== 'card') return finish(G, holder(G, 1 - G.pos.stm), 'checkmate');
      G.mated = true; // the mated player gets one card (RULES §6.4)
    }
    if (hand) {
      if (cfg.handPolicy === 'uno') { if (cfg.unoWin && G.cardObj && !G.hands[G.cur].length) return finish(G, G.cur, 'uno'); }
      else while (G.hands[G.cur].length < cfg.handSize && drawToHand(G, G.cur));
    }
    G.cardObj = null;
    if (G.turn >= cfg.maxTurns) return finish(G, null, 'turn-limit');
    beginTurn(G);
  }
  function beginTurn(G) {
    const cfg = G.cfg, hand = cfg.cardSource === 'hand';
    G.phase = hand ? 'choose' : 'draw'; G._acts = null;
    if (G.mated && hand && !G.hands[actor(G)].some(c => cardUsable(G, c))) return finish(G, holder(G, 1 - G.pos.stm), 'checkmate');
    // hand mode, "card mate": in check, no card in hand answers it, and no card-less move allowed
    if (hand && cfg.winCondition === 'checkmate' && cfg.checkEvasion === 'lose' && cfg.cardless === 'none' &&
      inCheck(G.pos, G.pos.stm) && !G.hands[actor(G)].some(c => cardUsable(G, c))) finish(G, holder(G, 1 - G.pos.stm), 'card-mate');
  }
  function evade(G, card) { // RULES §3.1
    if (G.cfg.checkEvasion === 'lose') return finish(G, holder(G, 1 - G.pos.stm), 'card-mate');
    G.stats.redraws++; pileOf(G, G.cur).discard.push(card); G.phase = 'draw';
    G.log.push({ type: 'redraw', card });
  }
  function resolveCard(G, card) {
    const pos = G.pos, color = pos.stm;
    const chk = G.cfg.winCondition === 'checkmate' && inCheck(pos, color);
    if (G.mated) { // RULES §6.4: last chance
      if (!cardRescues(G, card)) { G.log.push({ type: 'note', text: 'This card cannot save the king.' }); return finish(G, holder(G, 1 - color), 'checkmate'); }
      G.rescue = isNumber(card);
    }
    if (isNumber(card) && card !== '0') {
      G.phase = 'series'; G.n = seriesLength(G, Number(card), color); G.idx = 0; G._acts = null;
      if (G.n < Number(card)) G.log.push({ type: 'note', text: 'First series: one move only.' });
      G.started[color] = true;
      if (!actions(G).some(a => a.t === 'move')) endTurn(G);
    } else if (card === '0' || card === 'skip') {
      if (chk) evade(G, card); else { G.phase = 'skip'; endTurn(G); }
    } else if (card === 'reverse') {
      G.whiteHolder ^= 1; closeTurn(G);
    } else if (card === '+2' || card === '+4') {
      const k = card === '+2' ? 2 : 4;
      if (chk && !canResolveByDrops(pos, color, k, G.cfg)) return evade(G, card);
      G.phase = 'drop'; G.left = k; G._acts = null;
      if (!actions(G).some(a => a.t === 'drop')) endTurn(G);
    } else if (card === 'wild') {
      G.phase = 'wild';
    } else throw new Error('unknown card ' + card);
  }

  /** Apply an action. {t:'draw', card?} | {t:'move', m} | {t:'drop', type, sq} | {t:'end'} | {t:'wild', as}. Throws if illegal. */
  function apply(G, a) {
    applyAction(G, a);
    G.history.push(encodeAction(a));
  }
  // ---------- saving / sharing: a game is its settings, its shuffle seed and its list of actions ----------
  function encodeAction(a) {
    switch (a.t) {
      case 'draw': return a.card ? 'd' + a.card : 'd';
      case 'move': return 'm' + a.m.toString(36);
      case 'drop': return 'p' + a.type + '.' + a.sq;
      case 'wild': return 'w' + a.as;
      case 'play': return 'c' + a.i;
      case 'end': return 'e'; case 'nocard': return 'n'; case 'take': return 't'; case 'mulligan': return 'u';
    }
    throw new Error('unknown action');
  }
  function decodeAction(x) {
    const r = x.slice(1);
    switch (x[0]) {
      case 'd': return r ? { t: 'draw', card: r } : { t: 'draw' };
      case 'm': return { t: 'move', m: parseInt(r, 36) };
      case 'p': { const [type, sq] = r.split('.').map(Number); return { t: 'drop', type, sq }; }
      case 'w': return { t: 'wild', as: r };
      case 'c': return { t: 'play', i: Number(r) };
      case 'e': return { t: 'end' }; case 'n': return { t: 'nocard' }; case 't': return { t: 'take' }; case 'u': return { t: 'mulligan' };
    }
    throw new Error('unreadable action ' + x);
  }
  /** Compact URL-safe text from which deserialize() rebuilds exactly this game. */
  function serialize(G) {
    const cfg = {}; // only what differs from the default (video) rules
    for (const k of Object.keys(G.cfgIn)) if (G.cfgIn[k] !== DEFAULTS[k]) cfg[k] = G.cfgIn[k];
    return btoa(JSON.stringify([1, cfg, G.seed, G.history.join(' ')])).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }
  function deserialize(code) {
    let data;
    try { data = JSON.parse(atob(code.replace(/-/g, '+').replace(/_/g, '/'))); } catch (e) { throw new Error('this is not a Chess à la Carte game link'); }
    if (!Array.isArray(data) || data[0] !== 1) throw new Error('unsupported game link');
    const G = newGame(data[1], data[2] >>> 0);
    for (const x of data[3] ? String(data[3]).split(' ') : []) apply(G, decodeAction(x));
    return G;
  }
  // ---------- game files: the same content as a link, as readable JSON that can be downloaded and loaded again ----------
  const FILE_FORMAT = 'chess-a-la-carte', FILE_VERSION = 1;
  /** A plain object for JSON.stringify. The loader uses "rules", "seed" and "actions"; "turns", "result", "players" and "date" are there for people and other tools. */
  function exportGame(G, meta) {
    const rules = {};
    for (const k of Object.keys(G.cfgIn)) if (G.cfgIn[k] !== undefined && G.cfgIn[k] !== DEFAULTS[k]) rules[k] = G.cfgIn[k];
    const turns = [];
    let cur = null;
    for (const l of G.log) {
      if (l.type === 'card') { cur = { turn: l.turn + 1, player: l.who, colour: l.color ? 'black' : 'white', card: l.card + (l.col ? ' ' + l.col : ''), moves: [] }; turns.push(cur); }
      else if (l.type === 'wild' && cur) cur.as = l.as;
      else if ((l.type === 'move' || l.type === 'drop') && cur) cur.moves.push(l.san);
      else if (l.type === 'redraw' && cur) cur.redraw = String(l.card && l.card.k !== undefined ? l.card.k : l.card);
    }
    const out = { format: FILE_FORMAT, version: FILE_VERSION };
    if (meta && meta.date) out.date = meta.date;
    if (meta && meta.players) out.players = meta.players;
    out.result = G.result ? { winner: G.result.winner, reason: G.result.reason } : null;
    out.rules = rules; out.seed = G.seed; out.actions = G.history.slice(); out.turns = turns;
    return out;
  }
  /** Rebuilds a game from the text of a game file (or from an object already parsed). Returns { G, players, date }. Throws with a readable message. */
  function importGame(text) {
    let d = text;
    if (typeof text === 'string') { try { d = JSON.parse(text); } catch (e) { throw new Error('this file is not JSON'); } }
    if (!d || typeof d !== 'object' || d.format !== FILE_FORMAT) throw new Error('this is not a Chess à la Carte game file');
    if (d.version !== FILE_VERSION) throw new Error('unsupported file version ' + d.version);
    if (!Number.isInteger(d.seed) || d.seed < 0 || d.seed > 0xffffffff) throw new Error('the seed is missing or invalid');
    if (!Array.isArray(d.actions) || d.actions.length > 20000 || d.actions.some(x => typeof x !== 'string' || !x || x.length > 12)) throw new Error('the list of actions is missing or invalid');
    const rules = {};
    if (d.rules !== undefined) {
      if (!d.rules || typeof d.rules !== 'object' || Array.isArray(d.rules)) throw new Error('the rules are invalid');
      for (const k of Object.keys(d.rules)) {
        if (!Object.prototype.hasOwnProperty.call(DEFAULTS, k)) throw new Error('unknown rule "' + k + '"');
        const v = d.rules[k];
        if (v !== null && !['string', 'number', 'boolean'].includes(typeof v)) throw new Error('invalid value for the rule "' + k + '"');
        if (v !== null) rules[k] = v;
      }
    }
    let G;
    try { G = newGame(rules, d.seed); } catch (e) { throw new Error('the rules are invalid: ' + e.message); }
    d.actions.forEach((x, i) => { try { apply(G, decodeAction(x)); } catch (e) { throw new Error('action ' + (i + 1) + ' ("' + x + '") cannot be played: ' + e.message); } });
    const kinds = ['human', 'random', 'greedy', 'smart'];
    const players = Array.isArray(d.players) && d.players.length === 2 && d.players.every(k => kinds.includes(k)) ? d.players.slice() : ['human', 'human'];
    return { G, players, date: typeof d.date === 'string' ? d.date : null };
  }
  /** Like importGame, for a file that holds one game or several ({ format, version, games: [...] }). Returns a list of { G, players, date }. */
  function importGames(text) {
    let d = text;
    if (typeof text === 'string') { try { d = JSON.parse(text); } catch (e) { throw new Error('this file is not JSON'); } }
    if (!d || typeof d !== 'object' || !Array.isArray(d.games)) return [importGame(d)];
    if (d.format !== FILE_FORMAT) throw new Error('this is not a Chess à la Carte game file');
    if (d.version !== FILE_VERSION) throw new Error('unsupported file version ' + d.version);
    if (!d.games.length || d.games.length > 500) throw new Error('the list of games is empty or too long');
    return d.games.map((g, i) => { try { return importGame(g); } catch (e) { throw new Error('game ' + (i + 1) + ': ' + e.message); } });
  }
  /** One file for several games: list = [{ G, players, date }]. */
  function exportGames(list) { return { format: FILE_FORMAT, version: FILE_VERSION, games: list.map(x => exportGame(x.G, x)) }; }
  function applyAction(G, a) {
    if (G.result) throw new Error('game is over');
    const acts = actions(G), color = G.pos.stm, who = actor(G);
    if (a.t === 'draw') {
      if (G.phase !== 'draw') throw new Error('not the time to draw');
      const card = a.card || drawCard(G);
      G.card = card; G.cur = who; G.stats.cards.push(card); G._acts = null;
      G.log.push({ type: 'card', who, color, card, turn: G.turn });
      resolveCard(G, card);
    } else if (a.t === 'nocard') { // one classical move without a card
      if (!acts.some(x => x.t === 'nocard')) throw new Error('a card is mandatory');
      G.cur = who; G.card = null; G.cardObj = null; G._acts = null;
      if (G.cfg.cardSource === 'hand' && G.cfg.handPolicy === 'uno') drawToHand(G, who);
      G.log.push({ type: 'card', who, color, card: 'no card', turn: G.turn });
      G.phase = 'series'; G.n = 1; G.idx = 0; G.started[color] = true;
      if (!actions(G).some(x => x.t === 'move')) endTurn(G);
    } else if (a.t === 'play') { // hand mode: play a card from the hand (a.i = index in the hand)
      const card = G.phase === 'choose' ? G.hands[who][a.i] : null;
      if (!card || !acts.some(x => x.t === 'play' && x.card.k === card.k && x.card.c === card.c)) throw new Error('this card cannot be played now');
      G.hands[who].splice(a.i, 1);
      G.cur = who; G.card = card.k; G.cardObj = card; G.top = card; G.stats.cards.push(card.k); G._acts = null;
      G.log.push({ type: 'card', who, color, card: card.k, col: card.c, turn: G.turn });
      resolveCard(G, card.k);
    } else if (a.t === 'take') { // uno policy: draw one card instead of playing
      if (!acts.some(x => x.t === 'take')) throw new Error('cannot draw now');
      const chk = G.cfg.winCondition === 'checkmate' && inCheck(G.pos, color);
      const ok = drawToHand(G, who);
      G.cur = who; G._acts = null;
      if (chk) { // still has to answer the check: keeps drawing (RULES §6.2)
        G.stats.redraws++; G.log.push({ type: 'note', text: 'P' + who + ' in check with no playable card: draws one' });
        if (!ok) return finish(G, holder(G, 1 - color), 'card-mate');
      } else {
        G.card = null; G.cardObj = null;
        G.log.push({ type: 'card', who, color, card: 'draws, passes', turn: G.turn });
        G.phase = 'skip'; endTurn(G);
      }
    } else if (a.t === 'mulligan') { // refill policy, in check, dead hand: replace it
      if (!acts.some(x => x.t === 'mulligan')) throw new Error('cannot replace the hand now');
      G.stats.redraws++; G._acts = null;
      for (const c of G.hands[who].splice(0)) G.discard.push(c);
      while (G.hands[who].length < G.cfg.handSize && drawToHand(G, who));
      G.log.push({ type: 'note', text: 'P' + who + ' in check with a dead hand: replaces it' });
      if (!G.hands[who].length) { G.cur = who; G.card = null; G.phase = 'skip'; endTurn(G); }
    } else if (a.t === 'wild') {
      if (G.phase !== 'wild' || !acts.some(x => x.as === a.as)) throw new Error('illegal wild choice ' + a.as);
      G._acts = null; G.log.push({ type: 'wild', who, as: a.as });
      resolveCard(G, a.as);
    } else if (a.t === 'move') {
      const act = G.phase === 'series' && acts.find(x => x.t === 'move' && x.m === a.m);
      if (!act) throw new Error('illegal move');
      G._acts = null; G.pos = act.o.pos; G.idx++;
      G.log.push({ type: 'move', who, color, san: act.san, m: a.m });
      if (act.o.win) return finish(G, who, G.cfg.winCondition === 'kingCapture' ? 'king-capture' : 'checkmate');
      if (act.o.ends || G.idx >= G.n || !actions(G).some(x => x.t === 'move')) { G._acts = null; endTurn(G); }
    } else if (a.t === 'drop') {
      const act = G.phase === 'drop' && acts.find(x => x.t === 'drop' && x.type === a.type && x.sq === a.sq);
      if (!act) throw new Error('illegal drop');
      G._acts = null; G.pos = act.o.pos; G.left--;
      G.log.push({ type: 'drop', who, color, san: act.san });
      if (act.o.win) return finish(G, who, 'checkmate');
      if (act.o.ends || G.left <= 0 || !actions(G).some(x => x.t === 'drop')) { G._acts = null; endTurn(G); }
    } else if (a.t === 'end') {
      if (!acts.some(x => x.t === 'end')) throw new Error('cannot end now');
      G._acts = null; endTurn(G);
    } else throw new Error('unknown action');
    G._acts = null;
  }

  /** Convenience for tests and replays: play a move/drop given in SAN ("Nxh5", "B@d5"). */
  function playSan(G, text) {
    const want = stripSan(text);
    const act = actions(G).find(a => a.san && stripSan(a.san) === want);
    if (!act) throw new Error('illegal or unknown move: ' + text);
    apply(G, act);
    return act;
  }

  return {
    W, B, P, N, BI, R, Q, K, LETTER, VALUE, DECKS, DEFAULTS, KING, KNIGHT, RAYS, PAWN_ATT,
    colorOf, typeOf, mk, sqName, sqOf, mFrom, mTo, mPromo, mFlag,
    initialPos, emptyPos, clonePos, posKey, attacked, inCheck, genPseudo, make, dropPos, legalMoves, hasLegal,
    normalizeCfg, buildDeck, deckProbs, mulberry32, seriesOptions, dropOptions, canResolveByDrops,
    newGame, pileOf, actions, apply, playSan, actor, holder, wildChoices, san, stripSan, isNumber, seriesLength, cardUsable, buildColouredDeck, rescueExists, cardRescues, serialize, deserialize, encodeAction, decodeAction, exportGame, importGame, exportGames, importGames,
  };
});
