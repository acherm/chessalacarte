// The six draws filmed on the terrace. Time is in seconds on the source reel.
// Both the tabletop and the local video edit use these cues, faces and captions.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./engine'));
  else root.ChessReel = factory(root.ChessALaCarte);
})(typeof self !== 'undefined' ? self : this, function (E) {
  'use strict';
  const turns = [
    // Start of reach, card visible, landings (SAN, lift, contact).
    { k: '3', start: 0, reveal: 1.48, moves: [['e4', 2.45, 2.95], ['Bc4', 3.18, 3.85], ['Qh5', 4.12, 4.76]] },
    { k: '4', start: 5.29, reveal: 7.07, moves: [['Nf6', 7.78, 8.44], ['Nxh5', 8.73, 9.40], ['b5', 10.24, 10.87], ['bxc4', 11.15, 11.69]] },
    { k: '+2', start: 12.17, reveal: 13.66, moves: [['B@d5', 15.03, 15.99], ['Q@f3', 16.09, 16.79]] },
    { k: 'reverse', start: 17.36, reveal: 18.64, moves: [] },
    { k: 'skip', start: 22.37, reveal: 23.97, moves: [] },
    { k: '1', start: 24.92, reveal: 26.35, moves: [['Qxf7', 27.01, 27.76]] }
  ];
  // The written game lists the bishop first. The reel shows the queen
  // land first on +2. Both traces use the same squares and landing times.
  const filmedTurns = turns.map(turn => turn.k !== '+2' ? turn : {
    ...turn, moves: turn.moves.map(([, lift, land], i) => [turn.moves[1 - i][0], lift, land])
  });
  const script = turns.flatMap(t => [{ card: t.k }, ...t.moves.map(m => m[0])]);
  const duration = 30.23;
  function timeline(sequence = turns) {
    const game = E.newGame({ maxNumber: 4 }, 1), actions = [];
    for (const turn of sequence) {
      E.apply(game, { t: 'draw', card: turn.k });
      for (const [san, lift, land] of turn.moves) {
        const before = game.pos.b;
        const a = E.playSan(game, san);
        const from = a.t === 'drop' ? null : E.mFrom(a.m), to = a.t === 'drop' ? a.sq : E.mTo(a.m);
        actions.push({ lift, land, from, to, piece: game.pos.b[to], victim: before[to], before, after: game.pos.b });
      }
    }
    return { actions, result: game.result };
  }
  const clamp = x => Math.max(0, Math.min(1, x));
  const mix = (a, b, t) => a + (b - a) * t;
  const smooth = x => (x = clamp(x), x * x * (3 - 2 * x));
  const ramp = (t, a, b) => smooth((t - a) / (b - a));
  const pi = Math.PI;
  const paper = '#fff6dc', gold = '#ffdb85', ink = '#112725';
  const palette = {
    '3': ['#ffcc39', '#e37a0d', '#602106'], '4': ['#ffcc39', '#e37a0d', '#602106'],
    '+2': ['#38b9fd', '#144ace', '#0d2363'], '1': ['#38b9fd', '#144ace', '#0d2363'],
    reverse: ['#38d899', '#02815e', '#063b38'], skip: ['#ff6447', '#cd1436', '#6c1127'],
    back: ['#205754', '#082428', '#041c1c']
  };
  const suits = [palette.skip, palette['1'], palette.reverse, palette['3']];
  function rect(c, x, y, w, h, r, color) {
    c.fillStyle = color;
    c.beginPath(); c.roundRect(x, y, w, h, r); c.fill();
  }
  function star(c, x, y, r, color) {
    c.save(); c.translate(x, y); c.scale(r, r); c.fillStyle = color;
    c.beginPath(); c.moveTo(0, -1.32);
    for (let i = 0; i < 4; i++) {
      c.quadraticCurveTo(0, 0, i % 2 ? 0 : (i ? -1 : 1), i % 2 ? (i === 1 ? 1.32 : -1.32) : 0);
    }
    c.fill(); c.restore();
  }
  // Draw at (0,0), 200 by 288. The faces have two readable corners even in the discard pile.
  function card(c, k, colour = -2) {
    const back = k === 'back' || k === 'back2', wild = k === 'wild' || k === '+4';
    const [light, dark, edge] = k === 'back2' ? ['#944947', '#531b32', '#361524'] :
      wild ? ['#46415e', '#15112c', '#0a061b'] : suits[colour] || palette[k] || suits[Number(k) % 4];
    c.save();
    rect(c, -100, -141, 200, 288, 16, '#ae956e');
    rect(c, -100, -144, 200, 288, 16, '#fff9e9');
    const g = c.createLinearGradient(-72, -109, 52, 124);
    g.addColorStop(0, light); g.addColorStop(1, dark);
    rect(c, -93, -137, 186, 274, 11, g);
    c.clip();
    for (let i = 0; i < 40; i++) {
      c.rotate(pi / 20);
      c.fillStyle = back ? '#ffda8b22' : '#fff9e525';
      c.beginPath(); c.moveTo(0, 0); c.lineTo(-1, -190); c.lineTo(13, -190); c.fill();
    }
    c.strokeStyle = back ? gold : '#fff8dba6'; c.lineWidth = 1.7;
    c.beginPath(); c.roundRect(-84, -128, 168, 256, 7); c.stroke();
    if (back) {
      for (let i = 0; i < 4; i++) star(c, i % 2 ? 66 : -66, i > 1 ? 107 : -107, 9, gold);
      c.beginPath(); c.arc(0, 0, 65, 0, 2 * pi); c.fillStyle = ink; c.fill(); c.stroke();
      c.beginPath(); c.arc(0, 0, 60, 0, 2 * pi); c.stroke();
      for (const d of [-1, 1]) star(c, 0, d * 87, 11, gold);
      c.fillStyle = gold; c.beginPath(); c.arc(0, -26, 17, 0, 2 * pi); c.fill();
      rect(c, -20, -10, 40, 7, 3.5, gold);
      c.beginPath(); c.moveTo(-12, -1); c.quadraticCurveTo(-11, 16, -26, 26); c.lineTo(26, 26); c.quadraticCurveTo(11, 16, 12, -1); c.fill();
      rect(c, -30, 29, 60, 9, 4, gold);
    } else {
      const symbol = (x, y, s, color) => {
        c.save(); c.translate(x, y); c.scale(s, s); c.strokeStyle = c.fillStyle = color;
        if (k === 'wild') {
          for (const [light] of suits) {
            c.fillStyle = color === edge ? edge : light;
            c.beginPath(); c.moveTo(0, 0); c.arc(0, 0, 66, 0, Math.PI / 2); c.fill();
            c.rotate(Math.PI / 2);
          }
          star(c, 0, 0, 31, color);
        } else if (k === 'skip') {
          c.lineWidth = 20; c.beginPath(); c.arc(0, 0, 53, 0, 2 * pi); c.moveTo(-36, 36); c.lineTo(36, -36); c.stroke();
        } else if (k === 'reverse') {
          c.rotate(-.53);
          for (let i = 0; i < 2; i++) {
            c.rotate(pi); c.beginPath(); c.moveTo(-60, 14); c.quadraticCurveTo(-60, -39, -9, -39);
            c.lineTo(14, -39); c.lineTo(14, -62); c.lineTo(61, -25); c.lineTo(14, 11);
            c.lineTo(14, -11); c.lineTo(-17, -11); c.quadraticCurveTo(-42, -11, -60, 14); c.fill();
          }
        } else {
          c.transform(1, 0, -.13, 1, 0, 0);
          const size = k[0] === '+' ? 119 : 182;
          c.font = '900 ' + size + 'px Arial, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'alphabetic';
          c.fillText(k, -2, size * .355, 149);
        }
        c.restore();
      };
      symbol(1, 6, 1, edge); symbol(0, 0, 1, '#fffdf1');
      for (let j = 0; j < 2; j++) {
        c.rotate(pi);
        symbol(-63, -104, .224, edge); star(c, 57, -99, 10, paper);
      }
    }
    c.restore();
  }

  const lines = [
    ['Three moves in a row', 'Trois coups de suite'],
    ['Four moves for you!', 'À vous de jouer 4 fois !'],
    ['Bring back two pieces', 'Deux pièces reviennent'],
    ['Swap sides!', 'Échangez vos camps !'],
    ['Lose your turn', 'Passez votre tour'],
    ['One move', 'Un seul coup']
  ];
  const beats = [
    [0, 1.48, 'Draw a card every turn', 'Une carte à chaque tour'],
    [4.52, 6.72, 'Your king is in trouble.', 'Votre roi est en danger.'],
    [9.47, 11.48, 'There goes the queen!', 'Adieu, la dame !'],
    [11.69, 13.39, 'And the bishop!', 'Et le fou !'],
    [14.03, 16.28, 'Remember those captures?', 'Ces deux prises, vous vous souvenez ?'],
    [16.68, 18.55, 'Both are back!', 'Les voilà de retour !'],
    [19.25, 22.85, 'Now you have the white pieces.', 'À vous les blancs.'],
    [23.96, 26.11, 'No chance to defend!', 'Pas le temps de se défendre !'],
    [26.34, 27.68, 'Is one enough?', 'Un seul, ça suffit ?'],
    [27.8, 30.55, 'You win with the queen you took!', 'Vous gagnez avec la dame capturée !']
  ];
  function frame(t, fr, sequence = turns) {
    const i = sequence.findLastIndex(d => t >= d.reveal);
    const turn = sequence[i], end = t >= 27.78;
    const player = i === 1 || i === 3 || i === 5;
    const white = i === 0 || i === 2 || i === 5 || (i === 3 && t > 20.99);
    const side = white ? (fr ? 'Blancs' : 'White') : (fr ? 'Noirs' : 'Black');
    const name = player ? (fr ? 'Vous' : 'You') : (fr ? 'Adversaire' : 'Opponent');
    const who = name + '   /   ' + side;
    const title = end ? (fr ? 'Échec et mat !' : 'Checkmate!') : i < 0 ? 'Chess à la Carte' : lines[i][+fr];
    const beat = beats.find(b => b[0] <= t && t < b[1]);
    const caption = beat ? beat[2 + +fr] : '';
    const opacity = beat ? ramp(t, beat[0] - .02, beat[0] + .12) * ramp(t, beat[1], beat[1] - .15) : 0;
    const moves = turn ? turn.moves.map(([san, , land]) => ({
      label: fr ? san.replace(/[QBN]/g, l => ({ Q: 'D', B: 'F', N: 'C' }[l])) : san, land
    })) : [];
    return { i, turn, who, title, caption, opacity, moves, end };
  }
  function text(c, str, font, x, y, color, max, align = 'center') {
    c.fillStyle = color; c.font = font; c.textAlign = align; c.textBaseline = 'middle';
    c.fillText(str, x, y, max);
  }
  function moves(c, t, list, x, y, w, original = true) {
    if (!list.length) return;
    const step = w / list.length;
    list.forEach(({ label, land }, j) => {
      const left = x + j * step;
      const progress = ramp(t, land - .07, land + .09);
      rect(c, left + 6, y, step - 12, 7, 3.5, '#fff9e74d');
      if (progress) {
        rect(c, left + 6, y, (step - 12) * progress, 7, 3.5, gold);
        text(c, label + (original && label.endsWith('xf7') ? '#' : ''), 'bold 42px Arial, sans-serif', left + step / 2, y + 40 - 9 * (1 - progress), paper, step - 6);
      }
    });
  }
  function celebrate(c, time, w, h) {
    if (time < 0) return;
    const rand = E.mulberry32(106);
    for (let i = 0; i < 120; i++) {
      const edge = i % 2;
      const t = time - rand() * .32, vx = .04 + .57 * rand(), vy = .65 + .90 * rand();
      const x = w * (edge + (edge ? -1 : 1) * vx * t), y = h * (.87 - vy * t + .63 * t * t);
      const size = (.003 + rand() * .008) * Math.min(w, h);
      if (t <= 0 || y > h || y < 0) continue;
      c.save(); c.translate(x, y); c.rotate(i + 8 * time); c.scale(Math.sin(time * 10 + i), 1);
      rect(c, -size / 2, -size, size, size * 2, 1, [gold, '#ff704c', paper, '#43d59e'][i % 4]); c.restore();
    }
  }
  return { turns, filmedTurns, script, duration, timeline, mix, smooth, ramp, paper, gold, ink, rect, card, text, star, moves, frame, celebrate };
});
