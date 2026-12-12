// The tabletop and the illustrated explainer share film.build's engine-checked
// shots. Only the tabletop needs a seekable clock and spatial cues.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./engine'), require('./ai'));
  else root.ChessShowcase = factory(root.ChessALaCarte, root.ChessALaCarteAI);
})(typeof self !== 'undefined' ? self : this, function (E, AI) {
  'use strict';
  const hand = { cardSource: 'hand' };
  const presets = [
    ['rules', 'Your rules', 'Vos règles', null],
    ['decks', 'Two decks', 'Deux pioches', { cardSource: 'separate' }],
    ['hand', 'Choose from seven', 'Sept cartes en main', hand],
    ['match', 'Match a card', 'Couleur ou symbole', { ...hand, handPolicy: 'uno' }],
    ['last', 'Last card wins', 'La dernière carte', { ...hand, handPolicy: 'uno', unoWin: true }],
    ['wild', 'Wild card', 'Le joker', { deck: 'fullUno' }],
    ['capture', 'Capture the king', 'Prendre le roi', { winCondition: 'kingCapture', maxNumber: 4 }],
    ['escape', 'One last chance', 'Dernière chance', { mateEscape: 'card' }],
    ['skip', 'Card mate', 'Mat à la carte', { checkEvasion: 'lose' }],
    ['free', 'Keep playing after check', 'Continuer après échec', { checkInSeries: 'free' }],
    ['decline', 'Play without a card', 'Jouer sans carte', { cardless: 'oneMove' }]
  ];

  // A teaching line prescribes possible draws, like the six-draw original.
  // Never substitute a different rule set to make a demonstration work.
  function lesson(c) {
    const max = Math.max(...c.numbersAvail);
    if (c.cardSource === 'hand') return null;
    if (c.winCondition === 'kingCapture') {
      if (max >= 4) return '3 e4 Bc4 Qh5 4 e6 Qf6 Qxf2 Qxe1';
      if (max >= 3) return '2 f3 g4 3 e5 Qh4 Qxe1';
      return '1 f3 1 e5 1 g4 1 Qh4 skip 1 Qxe1';
    }
    if (c.mateEscape === 'card') {
      if (max >= 3) return '3 e4 Bc4 Qh5 skip 1 Qxf7 2 Kxf7 Kg6';
      if (max === 2) return '2 f3 g4 2 e5 Qh4 2 Kf2 Ke3';
      return '1 f3 1 e5 1 g4 1 Qh4 1';
    }
    if (c.checkEvasion === 'lose') return '1 e4 1 a6 1 Qh5 1 a5 1 Qxf7 skip';
    if (c.checkInSeries === 'free' && max >= 2) return '2 e4 Qh5 1 a6 2 Qxf7 Qxf8';
    if (c.checkInSeries === 'lastOnly' && c.mustPlayAll && max >= 2) return '2 e4 Qh5 1 a6 2 Bc4 Qxf7';
    if (c.cardless === 'oneMove') return 'pass e4 1 a6 pass Bc4 1 b5 1 Qh5 skip pass Qxf7';
    if (!c.mustPlayAll && max >= 2) return max + ' e4 stop 2 f6 g5 1 Qh5';
    if (c.deck.wild) return max >= 2 ? '1 f3 1 e5 1 g4 wild w2 Qf6 Qh4' : '1 f3 1 e5 1 g4 wild w1 Qh4';
    if (max === 1) return '1 f3 1 e5 1 g4 1 Qh4';
    if (max === 2) return '2 e4 Bc4 1 a6 1 Qh5 1 b5 1 Qxf7';
    if (c.deckName === 'tame') return '1 e4 1 d5 1 exd5 1 Qxd5 2 Nc3 Nxd5';
    if (max >= 4 && c.cardSource !== 'separate') {
      const prep = ['a3', 'b3', 'c3', 'h3', 'g3'].slice(0, max - 4);
      return [String(max), ...prep, 'e4', 'Bc4', 'Qh5', 'Qxf7'].join(' ');
    }
    return '3 e4 Bc4 Qh5 2 Nf6 Nxh5 +2 Q@f3 reverse skip 1 Qxf7';
  }
  function parseLine(line, c) {
    const deck = E.buildDeck(c.deck);
    return line.split(' ').map(s => {
      if (s === 'pass') return { t: 'nocard' };
      if (s === 'stop') return { t: 'end' };
      if (/^w\d$/.test(s)) return { t: 'wild', as: s[1] };
      if (!/^(\d|skip|reverse|wild|\+2)$/.test(s)) return s;
      const i = deck.indexOf(s);
      if (i < 0) throw new Error('Unavailable draw ' + s);
      deck.splice(i, 1);
      return { card: s };
    });
  }

  // Cheap bounded rollouts. Prefer examples in which the selected rule
  // actually matters. In particular a seven-card win needs at least 13 turns.
  function sample(cfg, seed) {
    const g = E.newGame(cfg, seed), rng = E.mulberry32(seed), greedy = AI.greedyAgent(rng);
    const c = g.cfg, match = c.cardSource === 'hand' && c.handPolicy === 'uno', race = match && c.unoWin;
    const pick = a => a[Math.floor(rng() * a.length)];
    let score = 0, swaps = 0, moves = 0;
    const features = new Set();
    function reward(key, points) { if (!features.has(key)) score += points; features.add(key); }
    while (!g.result && g.turn < (race ? 18 : 6) && g.history.length < 110) {
      const acts = E.actions(g);
      if (!acts.length) break;
      let a;
      if (g.phase === 'choose') {
        const plays = acts.filter(x => x.t === 'play');
        const n = g.hands[E.actor(g)].length;
        if (match && g.top && plays.length && g.hands[E.actor(g)].some(x => !E.cardUsable(g, x))) reward('choice', 8);
        if (!plays.length) reward('blocked', 20);
        const good = plays.filter(x => x.card.k !== 'reverse' && (!x.card.k.startsWith('+') || g.pos.pool[g.pos.stm].some(Boolean)));
        if (race && n === 1) a = plays.find(x => x.card.k === 'skip');
        if (!a && race && n > 1) a = pick(good.filter(x => x.card.k !== 'skip'));
        if (!a) a = pick(good) || pick(plays);
      }
      if (!a && c.cardless === 'oneMove' && rng() < .32) a = acts.find(x => x.t === 'nocard');
      if (!a && !c.mustPlayAll && rng() < .35) a = acts.find(x => x.t === 'end');
      if (!a && g.phase === 'wild') a = pick(acts.filter(x => /^[1-3]$/.test(x.as)));
      if (!a && race && g.phase === 'series') a = pick(acts.filter(x => x.t === 'move' && !x.o.check && !x.o.win));
      if (!a) a = greedy.act(g);
      if (a.t === 'move') {
        moves++;
        if (a.san.includes('x')) reward('capture', 5);
        if (a.o.check && g.idx + 1 < g.n) reward('early check', 6);
      }
      if (a.t === 'nocard' || a.t === 'wild' || a.t === 'drop' || a.t === 'end') reward(a.t, 8);
      const old = g.whiteHolder;
      E.apply(g, a);
      if (g.whiteHolder !== old) swaps++;
      if (g.phase === 'draw' || g.phase === 'choose') {
        if (moves >= (race ? 32 : 14) || (!race && g.turn >= 4 && moves >= 6)) break;
      }
    }
    score += Math.min(7, moves) - Math.max(0, moves - 10) - Math.max(0, swaps - 1) * 4;
    if (!moves) score -= 20;
    if (g.result) score += 12;
    if (g.result?.reason === 'uno') score += g.top.k === 'skip' ? 200 : 100;
    return { seed, score, script: g.history.map(E.decodeAction) };
  }
  function select(cfg, another = false, seed = 1) {
    const c = E.normalizeCfg(cfg), line = !another && lesson(c);
    if (line) return { cfg, seed, script: parseLine(line, c), queenSwap: line.includes('Q@f3 reverse') };
    // Two actual deals. The index is in the hand at the time of play.
    // Deal 27 replenishes the first hand with +2. In deal 529 the red 2
    // drawn on a forced pass becomes playable after the red 1.
    if (!another && c.cardSource === 'hand' && c.deckName === 'demo' && c.maxNumber === 3 && c.handSize === 7 &&
        !c.unoWin && c.winCondition === 'checkmate' && c.mateEscape === 'none' && c.cardless === 'none') {
      const play = i => ({ t: 'play', i });
      if (c.handPolicy === 'refill') return { cfg, seed: 27, story: 'return', script: [
        play(0), 'e4', 'Bc4', 'Qh5', play(2), 'Nf6', 'Nxh5', play(6), 'Q@f3', play(0), 'b5', play(0), 'Qxf7'
      ] };
      return { cfg, seed: 529, story: 'match', script: [
        play(3), play(5), 'f6', { t: 'take' }, play(0), 'g5', play(6), 'e4', 'Qh5'
      ] };
    }
    const race = c.cardSource === 'hand' && c.unoWin;
    let best;
    for (let i = 0; i < (race ? 36 : 8); i++) {
      const candidate = sample(cfg, (seed + i) >>> 0);
      if (!best || candidate.score > best.score) best = candidate;
      if (best.score >= 200) break;
    }
    return { cfg, seed: best.seed, script: best.script };
  }
  function timeline(film, shots) {
    const cfg = E.normalizeCfg(film.cfg);
    // For a long game, retain the real position and hands at the start of
    // the final exchange. The full script remains available for verification.
    const all = shots.filter(s => s.kind === 'turn');
    const chosen = all.slice(-7), result = shots.at(-1).result;
    const turns = [], actions = [];
    let clock = 0, flips = 1 - chosen[0].state.wh;
    for (const s of chosen) {
      const ev = s.ev, start = clock, reveal = start + (start ? 1.12 : 1.63);
      const turn = { ...s, start, reveal, flips, k: ev.k, moves: [] };
      const reverse = s.events.some(e => e.e === 'reverse');
      const moves = s.events.filter(e => e.e === 'drop' || e.e === 'move');
      const step = moves.length >= 5 ? .75 : 1;
      clock = reveal + (ev.as ? 1.45 : .58);
      if (reverse) { turn.flip = clock; clock += 1.58; flips++; }
      for (const e of moves) {
        const lift = clock, land = lift + (e.e === 'drop' ? .86 : .67) * step;
        const to = e.to ?? e.sq, from = e.from ?? null;
        const before = e.before.b, after = e.after.b;
        const taken = e.flag === 1 ? to + (s.color === E.W ? -8 : 8) : to;
        const a = { before, after, from, to, piece: after[to], victim: before[taken], taken, lift, land, check: e.after.chk };
        if (e.flag === 2) a.rook = to > from ? [to + 1, to - 1] : [to - 2, to + 1];
        actions.push(a);
        turn.moves.push({ label: e.san, land, lost: e.lost, check: e.after.chk.length > 0 });
        clock = land + .29 * step;
      }
      turn.refill = clock;
      turn.draw = !!s.state.hands && s.end.hands[s.p].length > s.state.hands[s.p].length - (ev.e === 'card' ? 1 : 0);
      if (turn.draw && ev.e === 'nocard') turn.refill = reveal;
      clock += turn.draw ? 1.23 : moves.length || reverse ? .85 : 1.53;
      turn.until = clock;
      turns.push(turn);
    }
    const last = turns.at(-1);
    const finish = Math.max(last.reveal + .65, last.moves.at(-1)?.land ?? 0, (last.flip ?? -2) + 1.58);
    const duration = Math.round(Math.max(clock + .7, finish + (result ? 2.85 : 2.15)) * 100) / 100;
    return { cfg, turns, actions, result, finish, duration, initial: turns[0].state, excerpt: all.length > chosen.length,
      story: film.story, queenSwap: film.queenSwap, frame };
  }

  const colours = [['red', 'rouge'], ['blue', 'bleu'], ['green', 'vert'], ['yellow', 'jaune']];
  function frame(movie, t, fr) {
    const { cfg, turns, result } = movie, L = (a, b) => fr ? b : a;
    const i = turns.findLastIndex(x => x.start <= t), turn = turns[i];
    const { ev, moves, p, k, state } = turn, key = ev.as || k;
    const age = t - turn.reveal, last = i === turns.length - 1, end = last && t >= movie.finish;
    const hand = !!state.hands, own = !p, race = cfg.unoWin && hand;
    const side = turn.flip && t > turn.flip + .79 ? 1 - turn.color : turn.color;
    const name = own ? L('You', 'Vous') : L('Opponent', 'Adversaire');
    const who = name + '   /   ' + (side ? L('Black', 'Noirs') : L('White', 'Blancs'));
    const number = n => n === 1 ? L('One move', 'Un coup') : n + L(' moves', ' coups');
    const used = moves.filter(m => t >= m.land);
    let title, caption, tag = '';
    if (ev.e === 'nocard') {
      title = L('No card', 'Sans carte');
      caption = hand && cfg.handPolicy === 'uno' ? L('Draw one, then move once.', 'On pioche, puis on joue un coup.') : L('Just one chess move.', 'Un seul coup suffit.');
    } else if (ev.e === 'take' || ev.e === 'mulligan') {
      const replace = ev.e === 'mulligan';
      title = replace ? L('Fresh hand', 'Nouvelle main') : L('Draw a card', 'On pioche');
      caption = replace ? L('Nothing can answer check.', 'Aucune réponse à l’échec.') :
        !ev.pass ? L('Still in check. Try again!', 'Toujours en échec. On repioche !') :
        state.playable.some(Boolean) ? L('Draw and pass.', 'On pioche et on passe.') : L('Nothing matches. Turn lost!', 'Aucune carte ne va. Tour perdu !');
    } else if (k === 'wild' && age < 1.05) {
      title = L('Wild!', 'Joker !'); caption = L('What will it become?', 'Quelle carte choisir ?');
    } else if (key === 'reverse') {
      title = L('Swap sides!', 'On échange !');
      caption = cfg.cardSource === 'separate' ? L('Keep your own deck.', 'Gardez votre pioche.') : hand ? L('Keep your cards!', 'Gardez vos cartes !') : L('The pieces change hands.', 'Les pièces changent de camp.');
    } else if (key === 'skip' || key === '0') {
      title = L('Turn skipped', 'Tour passé');
      caption = ev.isVoid ? L('In check? Draw again!', 'En échec ? On repioche !') : L('No move this time.', 'Aucun coup ce tour-ci.');
    } else if (key === '+2' || key === '+4') {
      title = L('Back in play', 'Le retour');
      caption = ev.isVoid ? L('No defence. Draw again.', 'Pas de défense. On repioche.') :
        !moves.length ? L('No piece comes back.', 'Aucune pièce ne revient.') :
        key === '+2' ? L('Bring back up to two pieces.', 'Jusqu’à deux pièces reviennent.') : L('Up to four pieces return!', 'Jusqu’à quatre pièces de retour !');
    } else {
      title = number(Number(key));
      caption = L('Play them all in a row.', 'Jouez-les à la suite.');
      if (Number(key) <= 1) caption = L('One chance. Make it count.', 'Un seul coup pour faire la différence.');
      if (cfg.cardSource === 'separate') caption = own ? L('Draw from your own deck.', 'À chacun sa pioche.') : L('A separate deck for each player.', 'Chacun a sa propre pioche.');
      if (cfg.deckName === 'tame') caption = L('This deck favours ones.', 'Les 1 sont plus fréquents.');
      if (cfg.checkInSeries === 'lastOnly' && cfg.mustPlayAll && moves.length > 1) caption = L('Save check for the last move.', 'Échec au dernier coup seulement.');
      if (moves.length >= 4) caption = L('All in a single turn!', 'Tout ça en un seul tour !');
      if (ev.as) caption = L('Wild becomes a ', 'Le joker devient un ') + ev.as + '.';
      if (turn.events.some(x => x.e === 'stop')) caption = L('Stop here by choice.', 'On choisit de s’arrêter ici.');
      if (movie.queenSwap && used.at(-1)?.label === 'Nxh5') caption = L('Goodbye, queen!', 'Adieu, la dame !');
      if (movie.queenSwap && last) caption = L('One move. Whose queen?', 'Un coup. À qui la dame ?');
    }
    if (hand && k && !ev.as && !turn.flip) {
      if (cfg.handPolicy === 'refill' && turn.draw) {
        caption = t >= turn.refill - .18 ? L('Draw back to seven.', 'On repioche pour en avoir sept.') :
          own ? L('You choose which card to play.', 'À vous de choisir la carte.') : L('Their turn to choose.', 'À l’adversaire de choisir.');
      } else if (cfg.handPolicy === 'uno' && state.top && ev.col >= 0 && state.top.c >= 0) {
        caption = state.top.c === ev.col ? L('Same colour', 'Même couleur') + ' · ' + colours[ev.col][+fr] :
          L('Same symbol, different colour.', 'Même symbole, autre couleur.');
      }
      if (race && state.hands[p].length === 1) caption = L('One card left…', 'Une dernière carte…');
    }
    if (state.mated) { title = L('Last chance', 'Dernière chance'); caption = L('Can the king escape?', 'Le roi peut-il s’échapper ?'); }
    if (used.length) {
      const m = used.at(-1);
      if (m.check && m.lost) caption = L('Check ends the turn!', 'Échec, le tour s’arrête !');
      else if (m.check && used.length < moves.length && cfg.checkInSeries === 'free') caption = L('Check… keep going!', 'Échec… on continue !');
      else if (m.check && turn.end.mated && !last) caption = L('Mate… or is it?', 'Mat… vraiment ?');
      else if (m.check && !m.label.endsWith('#') && used.length === moves.length) caption = L('Check!', 'Échec !');
      else if (m.label.includes('x') && !m.check && !state.mated && cfg.winCondition === 'kingCapture') caption = L('The king is a target!', 'Le roi peut être pris !');
    }
    if (movie.story === 'return') {
      if (i === 0 && t >= turn.refill) caption = L('A +2! Save it for later.', 'Un +2 ! Gardez-le en réserve.');
      if (i === 1 && used.length === 2) caption = L('There goes your queen!', 'Adieu, votre dame !');
      if (i === 2) caption = L('Remember that +2?', 'Vous vous souvenez du +2 ?');
      if (i === 3 && used.length) caption = L('Your bishop is under attack.', 'Votre fou est en danger.');
      if (last) caption = L('The queen is back…', 'La dame est de retour…');
    }
    if (movie.story === 'match') {
      if (i === 2 && t >= turn.refill + .3) caption = L('A red 2… wait a turn.', 'Un 2 rouge… il faut attendre.');
      if (i === 3) caption = L('Another 1. Now it’s red!', 'Encore un 1. Rouge cette fois !');
      if (last) caption = L('Now play that red 2!', 'À vous de jouer le 2 rouge !');
    }
    // Let the viewer see a choice or a face-down draw before explaining it.
    if (age < 0 && i > 0) {
      title = state.mated ? L('Last chance', 'Dernière chance') :
        ev.e === 'nocard' ? L('No card?', 'Sans carte ?') :
        hand ? ev.e === 'take' && !state.playable.some(Boolean) ? L('No match?', 'Rien ne va ?') : L('Which card?', 'Quelle carte ?') : L('Draw a card', 'On pioche');
      caption = state.mated ? L('Can the king escape?', 'Le roi peut-il s’échapper ?') :
        state.chk.length ? L('The king is in check.', 'Le roi est en échec.') :
        race && state.hands[p].length === 1 ? L('One card left…', 'Une dernière carte…') :
        cfg.cardSource === 'separate' ? L('Each player has a deck.', 'À chacun sa pioche.') :
        hand && cfg.handPolicy === 'uno' ? L('Match colour or symbol.', 'Même couleur ou même symbole.') :
        hand ? L('Pick one of seven.', 'Une carte parmi sept.') : '';
    } else if (age < 0) {
      title = movie.excerpt ? L('Final turns', 'Derniers tours') :
        hand ? cfg.handPolicy === 'refill' ? L('Choose a card', 'À vous de choisir') : L('Colour or symbol', 'Couleur ou symbole') :
        cfg.cardSource === 'separate' ? L('Two decks', 'Deux pioches') : L('Draw a card', 'On pioche');
      caption = race ? L('An empty hand wins.', 'Videz votre main pour gagner.') : hand ? L('Watch both hands.', 'Observez les deux mains.') :
        cfg.winCondition === 'kingCapture' ? L('Take the king to win.', 'Prenez le roi pour gagner.') : L('The card sets the pace.', 'La carte donne le rythme.');
    }
    if (end && state.mated && !result) { title = L('Escaped!', 'Sauvé !'); caption = L('The game goes on.', 'La partie continue.'); }
    if (end && !result && cfg.checkInSeries === 'free' && moves.slice(0, -1).some(m => m.check)) caption = L('Even check didn’t stop the turn!', 'Même en donnant échec, on continue !');
    if (end && result) {
      const reason = result.reason;
      title = ({ uno: L('Last card!', 'Dernière carte !'), checkmate: L('Checkmate!', 'Échec et mat !'),
        'king-capture': L('King taken!', 'Roi capturé !'), 'card-mate': L('Card mate!', 'Mat à la carte !') })[reason] || L('Draw', 'Nulle');
      caption = result.winner === null ? L('No winner.', 'Match nul.') : !result.winner ? L('You win!', 'Vous gagnez !') : L('Opponent wins!', 'L’adversaire gagne !');
      if (reason === 'uno' && k === 'skip') caption = L('Skip a turn… and win!', 'Passer son tour… et gagner !');
      if (movie.queenSwap) caption = L('Your old queen beats you!', 'Votre ancienne dame vous bat !');
      if (reason === 'card-mate') caption = L('No answer to check.', 'Impossible de parer l’échec.');
      if (movie.story === 'return') caption = L('The rescued queen wins!', 'La dame sauvée vous fait gagner !');
      if (movie.story === 'match') caption = L('That forced draw won it!', 'Cette pioche forcée vous fait gagner !');
    }
    if (k === 'wild' && age >= 1.05) tag = L('Wild', 'Joker') + ' → ' + ev.as;
    else if (ev.isVoid) tag = L('REDRAW', 'REPIOCHE');
    else if (age >= 0 && key === 'reverse') tag = L('REVERSE', 'INVERSION');
    const labels = moves.map(m => ({ ...m, label: fr ? m.label.replace(/[KQRBN]/g, l => ({ K: 'R', Q: 'D', R: 'T', B: 'F', N: 'C' }[l])) : m.label }));
    return { i, turn, who, title, caption, moves: labels, end, tag };
  }
  function preview(build, id, rules, fresh = false) {
    const example = presets.find(p => p[0] === id);
    if (!example) throw new Error('Unknown example ' + id);
    const cfg = example[3] ? { maxNumber: 3, ...example[3] } : rules;
    const film = select(cfg, fresh, fresh ? (Math.random() * 2 ** 32) >>> 0 : 1);
    return timeline(film, build(film));
  }
  return { presets, select, timeline, frame, preview };
});
