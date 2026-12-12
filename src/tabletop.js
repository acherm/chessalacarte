// Fixed-camera tabletop short. All coordinates, including those of pieces in
// flight, can be reconstructed from any point on the source clock.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = createCanvas => factory(require('./engine'), require('./reel'), createCanvas);
  } else {
    let open;
    root.playTabletop = (fr, silent = false, createStage) => {
      if (!open) open = factory(root.ChessALaCarte, root.ChessReel, (w, h) => {
        const canvas = document.createElement('canvas');
        canvas.width = w; canvas.height = h;
        return canvas;
      }).player();
      return open(fr, silent, createStage);
    };
  }
})(typeof self !== 'undefined' ? self : this, function (E, R, createCanvas) {
  'use strict';
  const { mix, ramp, smooth, paper, gold, rect, text, star, turns, duration } = R;
  const pi = Math.PI;
  const art = 'data:image/webp;base64,__STAUNTON__';
  const surface = (w, h) => createCanvas(w, h).getContext('2d');
  // Individually cut squares. Wavy fibres, pores and a thin brass inlay in
  // the darker frame are cached at full resolution, as is the wool cloth.
  function boardTexture() {
    const c = surface(1760, 1760), rand = E.mulberry32(117);
    function grain(x, y, w, h, base, angle) {
      c.save(); c.translate(x + w / 2, y + h / 2); c.rotate(angle);
      c.fillStyle = base; c.fillRect(-w / 2, -h / 2, w, h);
      c.beginPath(); c.rect(-w / 2, -h / 2, w, h); c.clip();
      const f = rand() * 4, u = (rand() - .5) * w;
      for (let i = -h; i < h; i++) {
        const y0 = i + rand() * 1.8;
        c.strokeStyle = rand() < .53 ? '#fff1c0' : '#36120a';
        c.globalAlpha = rand() * .11;
        c.lineWidth = rand() * 2.4;
        c.beginPath(); c.moveTo(-w * .5, y0);
        c.bezierCurveTo(u - 32, y0 + 24 * Math.sin(i / 77 + f), u + 50, y0 + 28 * Math.cos(i / 62 + f), w * .5, y0 + 9 * Math.sin(i / 41 + f)); c.stroke();
      }
      for (let i = 0; i < w * h / 41; i++) {
        c.fillStyle = rand() < .5 ? '#44160b' : '#fff3ce'; c.globalAlpha = rand() * .17;
        c.fillRect((rand() - .5) * w, (rand() - .5) * h, 1 + rand() * 9, rand() * 1.7);
      }
      c.restore();
    }
    grain(0, 0, 1760, 1760, '#59311f', 0);
    for (let i = 0; i < 2; i++) {
      c.save(); c.translate(i * 1760, 0); c.scale(i ? -1 : 1, 1);
      c.beginPath(); c.moveTo(0, 0); c.lineTo(80, 80); c.lineTo(80, 1680); c.lineTo(0, 1760); c.clip();
      grain(-840, 840, 1760, 80, '#613723', pi / 2); c.restore();
    }
    for (const [inset, weight, color] of [[4, 8, '#b37d49'], [13, 3, '#3e2113'], [67, 4, '#dfae6c'], [75, 4, '#2e160c']]) {
      c.strokeStyle = color; c.lineWidth = weight; c.strokeRect(inset, inset, 1760 - 2 * inset, 1760 - 2 * inset);
    }
    for (let i = 0; i < 8; i++) {
      const centre = 180 + i * 200;
      for (const [s, opposite, x, y] of [['hgfedcba'[i], 'abcdefgh'[i], centre, 1720], [i + 1, 8 - i, 1720, centre]]) {
        text(c, s, 'bold 42px Georgia, serif', x, y, '#ecd39c', 46);
        c.save(); c.translate(1760, 1760); c.rotate(pi);
        text(c, opposite, 'bold 42px Georgia, serif', x, y, '#ecd39c', 46); c.restore();
      }
      for (let j = 0; j < 8; j++) {
        const x = 80 + i * 200, y = 80 + j * 200;
        grain(x, y, 200, 200, (i + j) % 2 ? '#91553b' : '#e5c193', rand() < .5 ? 0 : pi / 2);
        c.fillStyle = 'rgba(58,26,6,' + rand() * .072 + ')'; c.fillRect(x, y, 200, 200);
        c.strokeStyle = '#380c0024'; c.lineWidth = 1.5; c.strokeRect(x, y, 200, 200);
      }
    }
    return c.canvas;
  }
  function cloth() {
    const c = surface(1024, 1024), rand = E.mulberry32(19);
    const img = c.createImageData(1024, 1024);
    for (let y = 0, i = 0; y < 1024; y++) for (let x = 0; x < 1024; x++, i += 4) {
      const n = rand() * 18 + rand() * 7 - 12 + ((x + y) % 3 - 1) * 2;
      img.data[i] = 18 + n; img.data[i + 1] = 67 + n; img.data[i + 2] = 57 + n; img.data[i + 3] = 255;
    }
    c.putImageData(img, 0, 0);
    const light = c.createRadialGradient(319, 360, 20, 473, 490, 702);
    light.addColorStop(0, '#c6e19c26'); light.addColorStop(.6, '#00161d3b'); light.addColorStop(1, '#000c12c9');
    c.fillStyle = light; c.fillRect(0, 0, 1024, 1024);
    return c.canvas;
  }
  function assets() {
    const deck = {};
    for (const k of ['back', ...turns.map(s => s.k)]) {
      const c = surface(440, 640); c.translate(220, 320); c.scale(2, 2);
      R.card(c, k); deck[k] = c.canvas;
    }
    const shade = surface(220, 220), gradient = shade.createRadialGradient(110, 110, 0, 110, 110, 110);
    gradient.addColorStop(0, '#1e0a03e0'); gradient.addColorStop(.48, '#190704bb'); gradient.addColorStop(1, '#1e0a0300');
    shade.fillStyle = gradient; shade.fillRect(0, 0, 220, 220);
    return { deck, shade: shade.canvas, cloth: cloth(), board: boardTexture() };
  }
  const sq = n => [3.5 - (n & 7), (n >> 3) - 3.5];
  const reserve = pc => E.colorOf(pc) === E.B ? [-1.6, -5.2] : [pc === E.Q ? -2.35 : -1.43, 5.32];
  // Captures leave for the near edge of the table. On +2 those very pieces
  // fly back from their resting places. A knight clears the row of pawns.
  function pieces(t, actions) {
    let board = actions[0].before;
    const airborne = [], captured = new Set();
    let trail = null;
    function travel(pc, start, end, u, height, bend) {
      const p = smooth(u), z = Math.sin(pi * u);
      airborne.push({ pc, x: mix(start[0], end[0], p) + bend * z, y: mix(start[1], end[1], p),
        z: z * height, tilt: Math.sin(2 * pi * u) * .112 });
    }
    for (const a of actions) {
      if (t < a.lift) break;
      const { from, to, piece, victim, land, lift } = a;
      const u = (t - lift) / (land - lift), dest = sq(to);
      const start = from === null ? reserve(piece) : sq(from);
      if (from === null) captured.delete(piece);
      if (victim) {
        const v = (t - (land - .32)) / .74;
        if (v >= 1) captured.add(victim);
        else if (v > 0) travel(victim, dest, reserve(victim), v, 1.48, -.51);
      }
      trail = { from, to, land };
      board = a.after;
      if (u < 1) {
        board = board.slice(); board[to] = victim && t <= land - .32 ? victim : 0;
        const far = Math.hypot(dest[0] - start[0], dest[1] - start[1]);
        travel(piece, start, dest, u, from === null || E.typeOf(piece) === E.N ? 1.54 : .24 + far * .16, from === null ? .38 : .063);
      }
    }
    const all = [...airborne];
    board.forEach((pc, n) => {
      if (!pc) return;
      const [x, y] = sq(n), hit = trail && n === trail.to && t >= trail.land ? t - trail.land : 1;
      const recoil = hit < .21 ? Math.exp(-hit * 16) * Math.sin(hit * 51) : 0;
      all.push({ pc, x, y, z: Math.abs(recoil) * .076, tilt: recoil * .078, n });
    });
    for (const pc of captured) {
      const [x, y] = reserve(pc); all.push({ pc, x, y, z: 0, tilt: 0 });
    }
    return { all, trail };
  }
  function drawBoard(c, img, a, actions, t, portrait) {
    const { all, trail } = pieces(t, actions);
    const flip = ramp(t, 19.78, 22.09);
    const angle = pi * flip - .036 + .011 * Math.sin(t * .58);
    const spin = Math.sin(pi * flip);
    const ca = Math.cos(angle), sa = Math.sin(angle), depth = .68;
    const punch = ramp(t, 26.36, 28.36);
    const size = (portrait ? 106 : 109) * (1 - .32 * spin ** .65 + .012 * Math.sin(t * .74) + .022 * punch);
    const project = (x, y) => [size * (ca * x - sa * y), size * depth * (sa * x + ca * y)];
    c.save();
    c.translate((portrait ? 540 : 537) - 6 * Math.sin(t * .39), (portrait ? 934 : 444) + 9 * Math.cos(t * .75));
    // Board thickness and projected contact shadow.
    const w = 8.8 * size;
    c.save(); c.translate(11, 33); c.scale(1, depth); c.rotate(angle);
    c.shadowBlur = 30; c.shadowColor = '#000b';
    rect(c, -w / 2, -w / 2, w, w, 7, '#08131280'); c.restore();
    c.save(); c.scale(1, depth); c.rotate(angle);
    for (let d = 29; d > 0; d -= 2) {
      rect(c, -w / 2 + sa * d, -w / 2 + ca * d, w, w, 4, d >= 27 ? '#210f0a' : d > 22 ? '#854928' : d > 5 ? '#472414' : '#a56739');
    }
    c.drawImage(a.board, -w / 2, -w / 2, w, w);
    const glow = c.createLinearGradient(-ca * w / 2, sa * w / 2, ca * w / 2, -sa * w / 2);
    glow.addColorStop(0, '#ffe4ae35'); glow.addColorStop(.48, '#ffd29605'); glow.addColorStop(1, '#3415063b');
    c.fillStyle = glow; c.fillRect(-w / 2, -w / 2, w, w);
    if (trail && t < trail.land + 1.3) {
      c.globalAlpha = ramp(t, trail.land + 1.3, trail.land + .47);
      for (const n of [trail.from, trail.to]) if (n !== null) {
        const [x, y] = sq(n);
        c.fillStyle = n === trail.to ? '#ffda54a6' : '#ffeb8275';
        c.fillRect((x - .5) * size, (y - .5) * size, size, size);
      }
    }
    // At mate, the bishop protects the queen. Leave that diagonal visible
    // after the gold landing flash has faded.
    if (t >= 27.76) {
      const end = ramp(t, 27.76, 28.38);
      c.globalAlpha = end;
      const [x, y] = sq(E.sqOf('e8'));
      c.fillStyle = '#e0472ebd';
      c.fillRect((x - .5) * size, (y - .5) * size, size, size);
      const [bx, by] = sq(E.sqOf('d5')), [qx, qy] = sq(trail.to);
      c.lineCap = 'round'; c.setLineDash([.06 * size, .12 * size]); c.lineWidth = .062 * size;
      c.strokeStyle = '#ffef96';
      c.beginPath(); c.moveTo(bx * size, by * size);
      c.lineTo(mix(bx, qx, end) * size, mix(by, qy, end) * size); c.stroke();
    }
    c.restore();
    for (const p of all) {
      [p.px, p.py] = project(p.x, p.y);
      c.save(); c.translate(p.px, p.py); c.scale(size, size);
      // Contact occlusion stays on the square while the sun shadow travels
      // farther to the right as a lifted piece gains height.
      const k = E.typeOf(p.pc) === E.P ? .84 : 1;
      c.globalAlpha = .9 / (1 + p.z * 9);
      c.drawImage(a.shade, -.53 * k, -.32 * k, 1.1 * k, .71 * k);
      c.globalAlpha = .49 / (1 + p.z);
      c.translate(.31 * k + p.z * .57, .146 * k + p.z * .24); c.rotate(.39);
      c.drawImage(a.shade, -.74 * k, -.34 * k, 1.48 * k, .68 * k);
      c.restore();
    }
    all.sort((a, b) => a.py - b.py + size * (a.z - b.z) * 1.4);
    for (const p of all) {
      const type = E.typeOf(p.pc), color = E.colorOf(p.pc);
      c.save(); c.translate(p.px, p.py - p.z * size * .76);
      if (trail && p.n === trail.to && t >= trail.land && t - trail.land < .49) {
        const q = ramp(t, trail.land, trail.land + .49);
        c.save(); c.globalAlpha = 1 - q; c.scale(1, depth);
        c.strokeStyle = '#ffeda0'; c.lineWidth = 5 * (1 - q);
        c.beginPath(); c.arc(0, 0, size * (.34 + .45 * q), 0, pi * 2); c.stroke(); c.restore();
      }
      c.rotate(p.tilt);
      const ratio = size / 208 * (1 + p.z * .036);
      c.scale(ratio, ratio);
      c.drawImage(img, 224 * (type - 1), color * 368, 224, 368, -112, -294, 224, 368);
      c.restore();
    }
    c.restore();
  }
  // Project a card rotating around its long axis. Thin strips share edges,
  // so the corner nearest the camera grows during the flip.
  function playingCard(c, a, face, x, y, scale, angle, pitch, flip = 1, lift = 0, shadow = true) {
    const cos = Math.cos(flip * pi), sin = Math.sin(flip * pi);
    const img = a.deck[cos > 0 ? 'back' : face];
    c.save(); c.translate(x, y); c.rotate(angle); c.scale(scale, scale * pitch);
    c.save(); c.translate(5 + lift * 29, 9 + lift * 30); c.scale(Math.max(.12, Math.abs(cos)), 1);
    c.globalAlpha = shadow ? .62 - .29 * lift : 0;
    c.drawImage(a.shade, -192, -250, 384, 500); c.restore();
    if (sin < .01) c.drawImage(img, -110, -160, 220, 320);
    else {
      const px = v => 1 / (1 + sin * v * Math.sign(cos) / 610);
      for (let u = -110; u < 110; u += 5) {
        const height = 320 * px(u + 2.5), left = u * px(u) * Math.abs(cos);
        const right = (u + 5) * px(u + 5) * Math.abs(cos);
        c.drawImage(img, (u + 110) * 2, 0, 10, 640, left, -height / 2, right - left + .8, height);
      }
      if (Math.abs(cos) < .04) rect(c, -2, -140, 4, 280, 2, paper);
    }
    c.restore();
  }
  function cards(c, a, t, pt) {
    const dx = pt ? 420 : 1209, y = pt ? 1507 : 690, mid = pt ? 540 : 1312;
    const dy = y - 19, targetY = pt ? 208 : 245, faceSize = pt ? .86 : .84;
    const small = pt ? .87 : .75;
    for (let i = 0; i < 10; i++) playingCard(c, a, 'back', dx + 1.3 * Math.sin(i * 19), y - i * 2, small, -.127 + .018 * Math.sin(7 * i), .71, 0, 0, i === 0);
    for (let j = 0; j < turns.length; j++) {
      const turn = turns[j], start = turn.reveal - .66;
      const down = (turns[j + 1]?.reveal ?? 33) - 1.17;
      if (t < start) break;
      const lift = ramp(t, start, turn.reveal + .24), drop = ramp(t, down, down + .59);
      const flip = ramp(t, turn.reveal - .32, turn.reveal + .29);
      const air = lift - drop, bow = Math.sin(lift * pi), fall = Math.sin(drop * pi);
      const skew = Math.sin(j * 49 + 3) * .15;
      const cx = mix(mix(dx, mid, lift), mid + (pt ? 124 : 99), drop) + 71 * fall - (pt ? 363 : 64) * bow;
      const cy = mix(mix(dy, targetY, lift), y - j * 2.5, drop) - 15 * bow - 34 * fall;
      const angle = mix(mix(-.127, -.1 + .041 * Math.sin(2.4 * t), lift), skew, drop) - bow * .29 + fall * .155;
      playingCard(c, a, turn.k, cx, cy, mix(small, faceSize, air) + .16 * bow, angle, .71 + .29 * air, flip, air, j === 0 || drop < 1);
    }
  }
  function lettering(c, t, f, fr, pt) {
    const mid = pt ? 540 : 1312, w = pt ? 969 : 465, y = pt ? 414 : 437;
    const headline = 'bold italic ' + (pt ? 86 : 51) + 'px Georgia, serif';
    const intro = !f.turn;
    c.save();
    c.shadowColor = '#00141296'; c.shadowOffsetY = 3; c.shadowBlur = 10;
    if (intro) {
      c.globalAlpha = ramp(t, 1.38, 1.07);
      const top = pt ? 244 : 257;
      text(c, f.title, 'bold italic ' + (pt ? 120 : 70) + 'px Georgia, serif', mid, top, paper, w);
      text(c, f.caption, 'bold ' + (pt ? 53 : 33) + 'px Arial, sans-serif', mid, top + (pt ? 102 : 79), gold, w);
      star(c, mid, top - (pt ? 122 : 87), 17, gold);
    } else {
      const age = t - f.turn.reveal;
      const next = turns[f.i + 1]?.reveal ?? 33;
      const fade = ramp(age, 0, .15) * ramp(t, next - 1.04, next - 1.23);
      c.globalAlpha = fade;
      text(c, f.who.toUpperCase(), 'bold ' + (pt ? 37 : 25) + 'px Arial, sans-serif', mid, pt ? 38 : 65, gold, w);
      const nameWidth = Math.min(w, c.measureText(f.who.toUpperCase()).width);
      for (const d of [-1, 1]) star(c, mid + d * (nameWidth / 2 + 28), pt ? 38 : 65, pt ? 10 : 7, gold);
      text(c, f.title, headline, mid, y + 15 * (1 - fade), paper, w);
      if (f.moves.length) {
        c.save(); c.translate(mid, y + (pt ? 63 : 48)); c.scale(pt ? 1 : .65, pt ? 1 : .65);
        const width = Math.min(705, f.moves.length * 183);
        R.moves(c, t, f.moves, -width / 2, 0, width); c.restore();
      } else {
        const label = f.i === 3 ? (fr ? 'INVERSION' : 'REVERSE') : (fr ? 'PASSE' : 'SKIP');
        text(c, label, 'bold ' + (pt ? 38 : 25) + 'px Arial, sans-serif', mid, y + (pt ? 88 : 63), gold, w);
      }
      c.globalAlpha = f.opacity;
      text(c, f.caption, 'bold ' + (pt ? 54 : 31) + 'px Arial, sans-serif', mid, (pt ? 1726 : 845) + 10 * (1 - f.opacity), paper, w);
    }
    c.restore();
  }
  function paint(c, img, a, actions, t, fr) {
    const width = c.canvas.width, height = c.canvas.height;
    const pt = width / height < 1.15;
    const w = pt ? 1080 : 1600, h = pt ? 1800 : 900;
    const s = Math.min(width / w, height / h);
    const f = R.frame(t, fr);
    c.save(); c.drawImage(a.cloth, 0, 0, width, height);
    c.translate((width - w * s) / 2, (height - h * s) / 2); c.scale(s, s);
    drawBoard(c, img, a, actions, t, pt);
    cards(c, a, t, pt); lettering(c, t, f, fr, pt);
    R.celebrate(c, t - 27.8, w, h);
    c.restore();
    return f;
  }
  // A short mono Foley track. Seeded noise gives the paper its rasp. Each
  // wooden contact excites a few rapidly decaying, inharmonic resonances.
  function soundtrack(actions, rate) {
    const samples = new Float32Array(Math.ceil(duration * rate));
    const rand = E.mulberry32(57), noise = () => rand() * 2 - 1;
    function sound(at, length, sample) {
      const first = Math.round(at * rate);
      for (let i = 0; i < length * rate && first + i < samples.length; i++) samples[first + i] += sample(i / rate);
    }
    function knock(at, frequency, volume) {
      sound(at, .32, t => {
        const s = 2 * pi * frequency * t;
        return volume * Math.min(1, t * 1700) * (noise() * .5 * Math.exp(-t * 210) +
          Math.sin(s) * .48 * Math.exp(-t * 35) + Math.sin(s * 2.71) * .34 * Math.exp(-t * 59) +
          Math.sin(s * 5.2) * .18 * Math.exp(-t * 82) + Math.sin(t * 741) * .37 * Math.exp(-t * 26));
      });
    }
    function slide(at, length, volume, damping) {
      let last = 0;
      sound(at, length, t => {
        const p = t / length;
        last += (noise() - last) * damping;
        return last * volume * Math.sin(pi * p) * (.8 + .2 * Math.sin(p * 18));
      });
    }
    function note(at, freq) {
      sound(at, 1, t => {
        const s = t * 2 * pi * freq;
        return Math.min(t * 100, 1) * Math.exp(-6 * t) * (.097 * Math.sin(s) + .038 * Math.sin(s * 2.01));
      });
    }
    for (const turn of turns) {
      slide(turn.reveal - .66, .34, .18, .46);
      slide(turn.reveal - .16, .21, .22, .76);
      if (turn.start) { slide(turn.reveal - .75, .19, .23, .6); knock(turn.reveal - .58, 233, .26); }
    }
    for (const a of actions) {
      slide(a.lift, .12, .13, .23);
      knock(a.land, 340 + rand() * 167, .65);
      knock(a.land + .042, 700, .12);
      if (a.victim) knock(a.land + .42, 301, .39);
    }
    slide(19.89, 2.14, .26, .064);
    knock(22.09, 146, .63);
    for (const [at, notes] of [[13.68, [523, 784]], [18.68, [392, 523, 659, 784]], [24, [330, 247]], [27.85, [523, 659, 784, 1047, 1319, 1568]]]) {
      notes.forEach((f, i) => note(at + i * .12, f));
    }
    return samples;
  }

  const paths = {
    play: 'M6 4l13 8-13 8Z', pause: 'M7 5v14M17 5v14', close: 'M5 5l14 14M5 19L19 5',
    prev: 'M5 5v14M19 5L8 12l11 7Z', next: 'M19 5v14M5 5l11 7-11 7Z',
    mute: 'M3 9h4l5-5v16l-5-5H3ZM16 9l6 6M22 9l-6 6',
    sound: 'M3 9h4l5-5v16l-5-5H3ZM16 8q3 4 0 8M19 5q6 7 0 14',
    replay: 'M4 10a8 8 0 1 1 2 8M4 4v6h6'
  };
  function player() {
    const d = document.createElement('dialog');
    d.id = 'tableFilm';
    d.innerHTML = '<div class="tableTop"><b>Chess à la Carte</b><a href="https://www.instagram.com/reel/Ddg737mMDe8/" target="_blank" rel="noopener"></a><button class="exit"></button></div>' +
      '<canvas tabindex="0" role="img"></canvas><span class="tableCaption" aria-live="polite"></span>' +
      '<div class="tableBar"><button class="prev"></button><button class="play"></button><button class="next"></button>' +
      '<input type="range" min="0" max="' + duration + '" step="0.01" value="0"><output></output><button class="rate"></button><button class="audio"></button></div>';
    document.body.appendChild(d);
    const q = key => d.querySelector(key);
    const seek = q('input'), canvas = q('canvas'), c = canvas.getContext('2d', { alpha: false });
    const img = new Image();
    let actions;
    let a, fr, stage, time = 0, speed = 1, running = false, last = 0, raf = 0;
    let audio, buffer, source, muted = false, scrubbing = false;
    const L = (en, french) => fr ? french : en;
    function button(cls, label, icon) {
      const el = q('.' + cls);
      el.title = label; el.setAttribute('aria-label', label);
      if (icon) el.innerHTML = '<svg aria-hidden="true" viewBox="0 0 24 24"><path d="' + paths[icon] + '"/></svg>';
    }
    function labels() {
      button('play', running ? L('Pause', 'Pause') : time === duration ? L('Replay', 'Revoir') : L('Play', 'Lecture'), running ? 'pause' : time === duration ? 'replay' : 'play');
      if (stage) q('.audio').setAttribute('aria-pressed',String(!muted));
      button('audio', muted ? L('Turn on sound', 'Activer le son') : L('Mute', 'Couper le son'), muted ? 'mute' : 'sound');
      q('.rate').textContent = speed + '×';
    }
    function stopAudio() {
      if (source) { source.stop(); source.disconnect(); source = null; }
    }
    function syncAudio() {
      stopAudio();
      if (muted || !running || scrubbing) return;
      if (!audio) {
        audio = new AudioContext();
        const effects = soundtrack(actions, 24000);
        const pcm = stage ? stage.mix(effects) : effects;
        buffer = audio.createBuffer(1, pcm.length, 24000);
        buffer.copyToChannel(pcm, 0);
      }
      if (audio.state === 'suspended') audio.resume();
      source = audio.createBufferSource(); source.buffer = buffer;
      source.playbackRate.value = speed; source.connect(audio.destination);
      source.start(0, time);
    }
    function draw() {
      const f = stage ? stage.draw(c, time, fr) : paint(c, img, a, actions, time, fr);
      const words = [f.turn && f.who, f.title, ...f.moves.filter(m => time >= m.land).map(m => m.label), f.caption].filter(Boolean).join('. ');
      if (q('.tableCaption').textContent !== words) q('.tableCaption').textContent = words;
      seek.value = time;
      q('output').value = '0:' + String(Math.floor(time)).padStart(2, '0') + ' / 0:30';
    }
    function resize() {
      if (!d.open || !a) return;
      const scale = Math.min(window.devicePixelRatio || 1, 2160 / Math.max(canvas.clientWidth, canvas.clientHeight));
      canvas.width = Math.round(canvas.clientWidth * scale); canvas.height = Math.round(canvas.clientHeight * scale);
      draw();
    }
    function tick(now) {
      if (!running || !d.open) return;
      time = Math.min(duration, time + Math.max(0, now - last) * speed / 1000); last = now;
      draw();
      if (time === duration) play(false);
      else raf = requestAnimationFrame(tick);
    }
    function play(on) {
      cancelAnimationFrame(raf);
      running = on;
      if (on && time === duration) time = 0;
      labels(); syncAudio(); last = performance.now();
      if (on) raf = requestAnimationFrame(tick);
    }
    function jump(t) {
      time = t; last = performance.now();
      if (time >= duration && running) play(false);
      if (a) draw();
      syncAudio(); labels();
    }
    function skip(dir) {
      const starts = turns.map(t => t.start);
      jump(dir > 0 ? starts.find(v => v > time + .1) ?? duration : starts.filter(v => v < time - .45).pop() || 0);
    }
    q('.play').onclick = canvas.onclick = () => play(!running);
    q('.prev').onclick = () => skip(-1);
    q('.next').onclick = () => skip(1);
    q('.exit').onclick = () => d.close();
    q('.rate').onclick = () => {
      speed = speed === 1 ? 1.5 : speed === 1.5 ? .75 : 1;
      syncAudio(); labels();
    };
    q('.audio').onclick = () => { muted = !muted; syncAudio(); labels(); };
    seek.onpointerdown = e => { seek.setPointerCapture(e.pointerId); scrubbing = true; stopAudio(); cancelAnimationFrame(raf); };
    seek.oninput = () => jump(+seek.value);
    seek.onlostpointercapture = seek.onpointerup = seek.onpointercancel = () => {
      if (!scrubbing) return;
      scrubbing = false; play(running);
    };
    d.onkeydown = e => {
      if (e.key === ' ' && e.target.tagName !== 'BUTTON') { e.preventDefault(); play(!running); }
      if (e.target !== seek && ['ArrowLeft', 'ArrowRight'].includes(e.key)) { e.preventDefault(); skip(e.key === 'ArrowRight' ? 1 : -1); }
    };
    d.onclose = () => { play(false); scrubbing = false; if (audio) audio.suspend(); };
    document.addEventListener('visibilitychange', () => { if (d.open && document.hidden) play(false); });
    window.addEventListener('resize', resize);
    img.src = art;
    return async function open(french, silent, createStage) {
      fr = french; time = 0; muted = silent || !window.AudioContext; speed = 1;
      await img.decode();
      if (!a) a = assets();
      actions = R.timeline(createStage ? R.filmedTurns : R.turns).actions;
      if (createStage) {
        stage = await createStage(a, actions);
        d.addEventListener('close', () => { location.href = 'chessalacarte.html?lang=' + (fr ? 'fr' : 'en'); }, { once: true });
      }
      q('a').textContent = L('Original video', 'Vidéo originale') + ' ↗';
      q('.audio').hidden = !window.AudioContext;
      const title = stage ? L('3D replay with Mia', 'Partie en 3D avec Mia') : L('Tabletop replay', 'La partie sur table');
      d.setAttribute('aria-label', title); canvas.setAttribute('aria-label', title);
      seek.setAttribute('aria-label', L('Seek', 'Position de lecture'));
      button('prev', L('Previous draw', 'Pioche précédente'), 'prev');
      button('next', L('Next draw', 'Pioche suivante'), 'next');
      button('exit', L('Close', 'Fermer'), 'close');
      button('rate', L('Speed', 'Vitesse'));
      d.showModal(); resize(); canvas.focus({ preventScroll: true });
      play(!window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    };
  }
  return { player, assets, paint, soundtrack, pieces };
});
