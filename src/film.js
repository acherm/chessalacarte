// Chess à la Carte — the film: a scripted game shown as an animation, in plain HTML/CSS/JS.
// A turn is two shots: the player, facing us, draws a card and shows it; then the board, where the card is played.
// The game itself is run by the engine: the film only shows what the engine accepted.
(function (root) {
  'use strict';
  root.ChessALaCarteFilm = function (api) {
    const { E, tr, pn, sanL, paintCard, GLYPH, CNAME } = api;
    const CANCEL = { cancel: true };
    const LOOK = [
      { skin: '#e9b48a', sd: '#c58c62', hair: '#3a2a20', iris: '#4a6b7c', shirt: '#2f8079', dark: '#22605b', wall: '#cfe1d9', style: 0 },
      { skin: '#b97a4f', sd: '#8d5836', hair: '#1f1a22', iris: '#3d2a1c', shirt: '#d9892b', dark: '#a96a1b', wall: '#f0dcbd', style: 1 },
    ];
    const WHY = { uno: 'played their last card', checkmate: 'checkmate', 'king-capture': 'the king was captured', 'card-mate': 'in check with a card that cannot answer it', stalemate: 'stalemate', 'turn-limit': 'turn limit reached' };
    const who = (p, color) => pn(p) + ' (' + tr(CNAME[color]) + ')';
    const lerp = (a, b, t) => a + (b - a) * t;
    const ease = t => t < .5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;

    // ---------- the game as a list of events, then as a list of shots ----------
    function snap(G) {
      const chk = [];
      if (G.cfg.winCondition === 'checkmate') for (const c of [0, 1]) if (E.inCheck(G.pos, c)) chk.push(G.pos.ksq[c]);
      return { b: Array.from(G.pos.b), pool: [Array.from(G.pos.pool[0]), Array.from(G.pos.pool[1])], wh: G.whiteHolder, chk };
    }
    function build(film) {
      const G = E.newGame(film.cfg || {}, film.seed === undefined ? 1 : film.seed), events = [];
      for (const s of film.script) {
        if (G.result) break;
        const acts = E.actions(G), before = snap(G), p = E.actor(G), color = G.pos.stm, n = G.n, idx = G.idx, turn = G.turn, logN = G.log.length;
        let a, ev;
        if (typeof s === 'string') { a = acts.find(x => x.san && E.stripSan(x.san) === E.stripSan(s)); if (!a) throw new Error(s + ' is not allowed here'); }
        else if (s.card) a = { t: 'draw', card: s.card };
        else if (s.nocard) a = { t: 'nocard' };
        else if (s.end) a = { t: 'end' };
        else a = s;
        if (a.t === 'move' && !a.san) a = acts.find(x => x.t === 'move' && x.m === a.m) || a;
        const drop = a.t === 'drop' ? acts.find(x => x.t === 'drop' && x.type === a.type && x.sq === a.sq) : null;
        E.apply(G, a);
        const after = snap(G), logs = G.log.slice(logN), ended = G.turn !== turn || !!G.result;
        if (a.t === 'draw') {
          const k = logs.find(l => l.type === 'card').card;
          ev = { e: 'card', k, n: E.isNumber(k) ? Number(k) : 0, isVoid: logs.some(l => l.type === 'redraw'), reversed: after.wh !== before.wh };
        } else if (a.t === 'nocard') ev = { e: 'nocard', k: null, n: 1 };
        else if (a.t === 'move') ev = { e: 'move', from: E.mFrom(a.m), to: E.mTo(a.m), san: a.san, i: idx + 1, n, lost: !G.result && ended && a.o && a.o.ends ? n - idx - 1 : 0 };
        else if (a.t === 'drop') ev = { e: 'drop', sq: a.sq, san: drop ? drop.san : '' };
        else if (a.t === 'end') ev = { e: 'stop' };
        else continue; // hands and wild cards: not filmed yet
        events.push(Object.assign(ev, { p, color, before, after }));
        if (G.result) events.push({ e: 'result', winner: G.result.winner, reason: G.result.reason, before: after, after });
      }
      // one scene per turn: the card (or the choice to play without one), then what it lets the player do
      const shots = [{ kind: 'title' }];
      let turn = null;
      for (const ev of events) {
        if (ev.e === 'card' || ev.e === 'nocard') {
          turn = { kind: 'turn', state: ev.before, p: ev.p, color: ev.color, ev, events: [] }; shots.push(turn);
          if (ev.reversed) turn.events.push({ e: 'reverse', before: ev.before, after: ev.after });
        } else if (turn) turn.events.push(ev);
      }
      const last = events[events.length - 1];
      shots.push({ kind: 'end', result: last && last.e === 'result' ? last : null });
      return shots;
    }

    // ---------- the two players ----------
    function headSVG(L) {
      const g = L.style === 1;
      const eye = (cx, id) => '<clipPath id="' + id + '"><path d="M' + (cx - 11) + ' 148 Q' + cx + ' 138 ' + (cx + 11) + ' 148 Q' + cx + ' 156 ' + (cx - 11) + ' 148Z"/></clipPath>' +
        '<path d="M' + (cx - 11) + ' 148 Q' + cx + ' 138 ' + (cx + 11) + ' 148 Q' + cx + ' 156 ' + (cx - 11) + ' 148Z" fill="#fff"/>' +
        '<g clip-path="url(#' + id + ')"><g class="fpup"><circle cx="' + cx + '" cy="147.5" r="5.4" fill="' + L.iris + '"/><circle cx="' + cx + '" cy="147.5" r="2.6" fill="#111"/><circle cx="' + (cx + 1.8) + '" cy="145.6" r="1.2" fill="#fff"/></g></g>' +
        '<path d="M' + (cx - 12) + ' 148 Q' + cx + ' 137 ' + (cx + 12) + ' 148" fill="none" stroke="#2b1d16" stroke-width="' + (g ? 3 : 2.3) + '" stroke-linecap="round"/>';
      return '<g class="fhead">' +
        '<ellipse cx="212" cy="152" rx="8" ry="15" fill="' + L.skin + '"/><ellipse cx="328" cy="152" rx="8" ry="15" fill="' + L.skin + '"/>' +
        '<path d="M210 150 Q213 144 215 158M330 150 Q327 144 325 158" fill="none" stroke="' + L.sd + '" stroke-width="2"/>' +
        '<path d="M213 138 C213 94 238 72 270 72 C302 72 327 94 327 138 C327 152 326 164 322 176 C316 200 297 224 270 224 C243 224 224 200 218 176 C214 164 213 152 213 138Z" fill="' + L.skin + '"/>' +
        '<path d="M300 76 C320 88 327 112 327 138 C327 152 326 164 322 176 C316 200 297 224 270 224 C296 210 306 180 306 140 C306 112 304 92 300 76Z" fill="#000" opacity=".07"/>' +
        (g ? '<path d="M210 152 C203 98 232 56 272 56 C314 56 337 98 330 152 C323 122 306 98 284 88 C262 114 232 126 215 130 Q210 140 210 152Z" fill="' + L.hair + '"/><path d="M236 78 Q262 62 296 72" fill="none" stroke="#fff" stroke-width="4" stroke-linecap="round" opacity=".13"/>'
          : '<path d="M210 152 C202 100 226 54 272 54 C318 54 338 100 330 152 L324 152 C324 128 318 110 308 100 C290 110 252 112 234 98 C222 108 216 128 216 152Z" fill="' + L.hair + '"/><path d="M240 72 Q268 60 300 74" fill="none" stroke="#fff" stroke-width="4" stroke-linecap="round" opacity=".13"/>') +
        '<circle cx="236" cy="178" r="11" fill="#e2574c" opacity=".14"/><circle cx="304" cy="178" r="11" fill="#e2574c" opacity=".14"/>' +
        '<g class="feye">' + eye(247, 'fel') + eye(293, 'fer') + '</g>' +
        '<g class="fbrow" fill="none" stroke="' + L.hair + '" stroke-width="4.5" stroke-linecap="round"><path d="M234 133 Q246 126 259 131"/><path d="M281 131 Q294 126 306 133"/></g>' +
        (g ? '<g fill="none" stroke="#2b2b2b" stroke-width="2.6"><rect x="230" y="134" width="34" height="27" rx="11"/><rect x="276" y="134" width="34" height="27" rx="11"/><path d="M264 146 Q270 142 276 146M230 144 L214 140M310 144 L326 140"/></g>' : '') +
        '<path d="M270 152 C268 165 263 172 264 178 C267 183 274 183 278 178" fill="none" stroke="' + L.sd + '" stroke-width="2.4" stroke-linecap="round"/>' +
        '<path class="mo m-neutral" d="M255 199 Q270 207 285 199" fill="none" stroke="#9c4a4a" stroke-width="3.4" stroke-linecap="round"/>' +
        '<g class="mo m-happy"><path d="M252 196 Q270 218 288 196Z" fill="#7a2e2e"/><path d="M255 197 Q270 204 285 197 L286 196 L254 196Z" fill="#fff"/></g>' +
        '<path class="mo m-sad" d="M256 204 Q270 196 284 204" fill="none" stroke="#9c4a4a" stroke-width="3.4" stroke-linecap="round"/>' +
        '<ellipse class="mo m-wow" cx="270" cy="202" rx="7" ry="9" fill="#7a2e2e"/></g>';
    }
    function bodySVG(p) {
      const L = LOOK[p], g = L.style === 1;
      return '<svg class="fch" data-mood="neutral" viewBox="0 0 540 540" aria-hidden="true">' +
        (g ? '<path d="M202 160 C192 90 230 50 270 50 C312 50 348 90 338 160 C338 214 350 262 364 306 L176 306 C190 262 202 214 202 160Z" fill="' + L.hair + '"/>' : '') +
        '<path d="M250 200 L250 252 C250 266 232 274 212 282 L328 282 C308 274 290 266 290 252 L290 200Z" fill="' + L.skin + '"/><path d="M250 220 Q270 242 290 220 L290 238 Q270 256 250 238Z" fill="#000" opacity=".13"/>' +
        (g ? '<path d="M240 262 L270 326 L300 262Z" fill="' + L.skin + '"/><path d="M140 560 L146 338 C146 304 174 290 212 280 L246 270 L270 322 L294 270 L328 280 C366 290 394 304 394 338 L400 560Z" fill="' + L.shirt + '"/><path d="M246 270 L270 322 L294 270" fill="none" stroke="' + L.dark + '" stroke-width="6" stroke-linejoin="round" stroke-linecap="round"/>'
          : '<path d="M140 560 L146 338 C146 304 174 290 212 280 L246 270 Q270 298 294 270 L328 280 C366 290 394 304 394 338 L400 560Z" fill="' + L.shirt + '"/><path d="M245 270 Q270 299 295 270" fill="none" stroke="' + L.dark + '" stroke-width="8" stroke-linecap="round"/>') +
        headSVG(L) + '</svg>';
    }
    // rig coordinates (540 x 540): shoulders, wrists at rest on the desk, the pile and the discard in front of it, where a card is held up
    const SH = { r: [368, 330], l: [172, 330] }, REST = { r: [302, 462], l: [238, 462] }, PILE = [489, 452], DISC = [489, 500], DECK = [468, 446], SHOW = [440, 306], BIG = { x: 436, y: 240, s: .92 };
    const FLAT = { s: .37, sy: .43 }; // a card lying on the desk
    const thumbSVG = L => '<rect x="3" y="-18" width="17" height="8" rx="4" transform="rotate(-30 5 -12)" fill="' + L.skin + '" stroke="' + L.sd + '" stroke-width=".8"/>';
    function handSVG(L, cls) { // x runs along the forearm, from the wrist to the fingertips
      let f = '';
      [[-11, 17], [-5.4, 19.5], [.2, 18.5], [5.8, 14.5]].forEach(v => { f += '<rect x="17" y="' + v[0] + '" width="' + v[1] + '" height="5.3" rx="2.65" fill="' + L.skin + '" stroke="' + L.sd + '" stroke-width=".7"/>'; });
      return '<g class="' + cls + '"><g transform="scale(1.4)">' + f + '<rect x="-1" y="-11.2" width="23" height="22.4" rx="8" fill="' + L.skin + '"/>' + thumbSVG(L) +
        '<rect x="-10" y="-11.5" width="11" height="23" rx="3.5" fill="' + L.dark + '"/></g></g>';
    }
    function armsSVG(p) {
      const L = LOOK[p], one = c => '<g class="fa" fill="' + L.shirt + '"><path class="fua-' + c + '"/><path class="ffa-' + c + '"/>' + handSVG(L, 'fhand-' + c) + '</g>';
      return '<svg viewBox="0 0 540 540" aria-hidden="true">' + one('l') + one('r') + '</svg>';
    }

    // ---------- the stage ----------
    let dlg, stage, el = {}, shots = [], film = null, hooks = {}, cur = 0, run = 0, paused = false, speed = 1, trail = [], shown = -1;
    const q = s => stage.querySelector(s);
    function make() {
      dlg = document.createElement('dialog'); dlg.id = 'film';
      dlg.innerHTML = '<div class="fbar"><span class="ft"></span><button class="fclose"></button></div>' +
        '<div class="fwrap"><div class="fstage">' +
        '<div class="fshot fscene"><div class="fwall"></div><div class="frig"><div class="fwho2 fbody"></div><div class="fdesk"></div><div class="fdeck"></div><div class="fdiscard" hidden></div><div class="fwho2 farms"></div></div>' +
        '<div class="fname"></div>' +
        '<div class="fstrip fs1"></div><div class="fbd"><div class="fbdin"><div class="fgrid"></div><div class="fpcs"></div></div><div class="fban" hidden></div></div><div class="fstrip fs0"></div>' +
        '<div class="fcard" hidden><div class="card back fface"></div><div class="ffront"></div><div class="fstamp" hidden>✗</div></div>' +
        '<div class="frig fover"></div></div>' +
        '<div class="fshot ftitle"><div class="frow"></div><h2>Chess à la Carte</h2><div class="fsub"></div><p></p></div>' +
        '<div class="fshot fend"><h2></h2><p></p><div class="fbtns"><button class="pri fplay"></button><button class="fagain"></button><a class="fvid" target="_blank" rel="noopener"></a></div></div>' +
        '<div class="fcap" aria-live="polite"></div></div></div>' +
        '<div class="fbar"><button class="fprev">⏮</button><button class="fpp"></button><button class="fnext">⏭</button><div class="fprog"></div><button class="fspeed"></button></div>';
      document.body.appendChild(dlg);
      stage = dlg.querySelector('.fstage');
      for (const k of ['fscene', 'ftitle', 'fend', 'fbody', 'farms', 'fover', 'fdiscard', 'fname', 'fs0', 'fs1', 'fbd', 'fbdin', 'fgrid', 'fpcs', 'fban', 'fcard', 'ffront', 'fstamp', 'fcap']) el[k] = q('.' + k);
      el.back = el.fcard.firstChild;
      const b = c => dlg.querySelector('.' + c);
      b('fclose').onclick = close;
      b('fprev').onclick = () => play(Math.max(0, cur - 1));
      b('fnext').onclick = () => play(Math.min(shots.length - 1, cur + 1));
      b('fpp').onclick = toggle;
      b('fspeed').onclick = () => { speed = { 1: 1.5, 1.5: 2, 2: .75, .75: 1 }[speed]; labels(); };
      b('fagain').onclick = () => play(0);
      b('fplay').onclick = () => { close(); if (hooks.onPlay) hooks.onPlay(); };
      dlg.addEventListener('close', () => { run++; });
      dlg.addEventListener('keydown', e => {
        if (e.target.closest('.fend')) return;
        if (e.key === ' ' && e.target.tagName !== 'BUTTON') { e.preventDefault(); toggle(); }
        else if (e.key === 'ArrowLeft') b('fprev').click(); else if (e.key === 'ArrowRight') b('fnext').click();
      });
      stage.addEventListener('click', e => { if (!e.target.closest('.fend')) toggle(); });
      window.addEventListener('resize', layout);
    }
    function labels() {
      const b = c => dlg.querySelector('.' + c), set = (c, text, label) => { const x = b(c); if (text !== null) x.textContent = text; x.setAttribute('aria-label', label); x.title = label; };
      dlg.querySelector('.ft').textContent = tr('The film') + ' — ' + tr(film.t);
      set('fclose', '✕ ' + tr('Close'), tr('Close the film'));
      set('fprev', null, tr('Previous scene')); set('fnext', null, tr('Next scene'));
      set('fpp', paused ? '▶' : '⏸', tr(paused ? 'Play' : 'Pause'));
      set('fspeed', speed + '×', tr('Speed'));
      stage.style.setProperty('--fk', String(1 / speed));
    }
    let portrait = false, W = 960, H = 540;
    function layout() {
      if (!dlg || !dlg.open) return;
      const w = dlg.querySelector('.fwrap'), cw = w.clientWidth - 12, chh = w.clientHeight - 8;
      portrait = cw < chh * .85; W = portrait ? 540 : 960; H = portrait ? 960 : 540;
      stage.classList.toggle('pt', portrait);
      stage.style.transform = 'translate(-50%,-50%) scale(' + Math.min(cw / W, chh / H) + ')';
    }
    const rig = () => portrait ? { x: 102, y: 0, s: .62 } : { x: 464, y: 4, s: .9 }; // must match --rx, --ry, --rs in film.css

    // ---------- time: one clock, which stops on pause and follows the speed ----------
    function tween(ms, f) {
      const my = run;
      return new Promise((res, rej) => {
        let t = 0, last = performance.now();
        (function step() {
          if (my !== run) return rej(CANCEL);
          const now = performance.now(); if (!paused) t += Math.min(100, now - last) * speed; last = now;
          if (f) f(Math.min(1, t / ms));
          if (t >= ms) res(); else requestAnimationFrame(step);
        })();
      });
    }
    const sleep = ms => tween(ms, null);
    const cap = text => { el.fcap.textContent = text; };

    // ---------- drawing ----------
    const pcHTML = p => '<span class="pc ' + (E.colorOf(p) ? 'b' : 'w') + '">' + GLYPH[E.typeOf(p)] + '</span>';
    const cell = (s, flip) => [flip ? 7 - (s & 7) : s & 7, flip ? s >> 3 : 7 - (s >> 3)];
    let pcs = new Map(), bflip = false;
    function place(e, s) { const c = cell(s, bflip); e.style.transform = 'translate(' + c[0] * 100 + '%,' + c[1] * 100 + '%)'; }
    function drawBoard(st) {
      bflip = st.wh !== 0; // P0 sits at the bottom, with whichever colour they hold
      let h = '';
      for (let row = 0; row < 8; row++) for (let col = 0; col < 8; col++) {
        const r = bflip ? row : 7 - row, f = bflip ? 7 - col : col, s = f + 8 * r;
        h += '<div class="fsq ' + ((f + r) % 2 ? 'l' : 'd') + (trail.includes(s) ? ' tr' : '') + (st.chk.includes(s) ? ' ck' : '') + '">' +
          (col === 7 ? '<i class="r">' + (r + 1) + '</i>' : '') + (row === 7 ? '<i class="f">' + 'abcdefgh'[f] + '</i>' : '') + '</div>';
      }
      el.fgrid.innerHTML = h; el.fpcs.innerHTML = ''; pcs = new Map();
      for (let s = 0; s < 64; s++) if (st.b[s]) {
        const d = document.createElement('div'); d.className = 'fpc'; d.innerHTML = pcHTML(st.b[s]); place(d, s);
        el.fpcs.appendChild(d); pcs.set(s, d);
      }
    }
    function drawStrips(st, active, pips) { // one line per player along the board: colour held, pieces in reserve, moves of the card
      for (const p of [0, 1]) {
        const color = st.wh === p ? 0 : 1, b = el['fs' + p];
        let res = '';
        for (let t = 5; t >= 1; t--) for (let i = 0; i < st.pool[color][t]; i++) res += pcHTML(E.mk(color, t));
        b.className = 'fstrip fs' + p + (active === p ? ' act' : '');
        b.innerHTML = '<span class="disc fdisc ' + (color ? 'b' : 'w') + '"></span><b>' + pn(p) + ' · ' + tr(CNAME[color]) + '</b>' +
          (res ? '<span class="fres"><small>' + tr('reserve') + '</small>' + res + '</span>' : '') + (active === p && pips ? '<span class="fpips">' + pips + '</span>' : '');
      }
    }
    function pipsHTML(n, done, lost) {
      let h = '';
      for (let i = 0; i < n; i++) h += '<span class="fpip' + (i < done ? ' done' : i >= n - (lost || 0) ? ' x' : '') + '"></span>';
      return h;
    }
    const at = { r: REST.r, l: REST.l };
    const capsule = (a, b, ra, rb) => { // a limb: wider at one end than at the other, round at both
      const dx = b[0] - a[0], dy = b[1] - a[1], n = Math.hypot(dx, dy) || 1, nx = -dy / n, ny = dx / n, P = (c, r, k) => (c[0] + k * nx * r).toFixed(1) + ' ' + (c[1] + k * ny * r).toFixed(1);
      return 'M' + P(a, ra, 1) + 'L' + P(b, rb, 1) + 'A' + rb + ' ' + rb + ' 0 0 0 ' + P(b, rb, -1) + 'L' + P(a, ra, -1) + 'A' + ra + ' ' + ra + ' 0 0 0 ' + P(a, ra, 1) + 'Z';
    };
    function arm(side, h) { // upper arm and forearm jointed at the elbow (which points outwards), then the hand; h is the wrist
      at[side] = h;
      const S = SH[side], L1 = 112, L2 = 104, dx = h[0] - S[0], dy = h[1] - S[1], d = Math.max(Math.abs(L1 - L2) + 4, Math.min(L1 + L2 - 2, Math.hypot(dx, dy)));
      const base = Math.atan2(dy, dx), bend = Math.acos((L1 * L1 + d * d - L2 * L2) / (2 * L1 * d)), out = side === 'r' ? 1 : -1;
      const e1 = [S[0] + L1 * Math.cos(base + bend), S[1] + L1 * Math.sin(base + bend)], e2 = [S[0] + L1 * Math.cos(base - bend), S[1] + L1 * Math.sin(base - bend)];
      const El = out * e1[0] > out * e2[0] ? e1 : e2;
      el.farms.querySelector('.fua-' + side).setAttribute('d', capsule(S, El, 25, 21));
      el.farms.querySelector('.ffa-' + side).setAttribute('d', capsule(El, h, 21, 15.5));
      const ang = Math.atan2(h[1] - El[1], h[0] - El[0]), flip = Math.cos(ang) < -.2 ? -1 : 1; // the thumb stays on the upper side
      const tf = 'translate(' + h[0].toFixed(1) + ' ' + h[1].toFixed(1) + ') rotate(' + (ang * 180 / Math.PI).toFixed(1) + ') scale(1 ' + flip + ')';
      el.farms.querySelector('.fhand-' + side).setAttribute('transform', tf);
      if (side === 'r') { const th = el.fover.querySelector('g'); if (th) th.setAttribute('transform', tf); }
    }
    function discard(k) { el.fdiscard.hidden = !k; if (k) paintCard(el.fdiscard, { k, c: -2 }, 'fdiscard '); } // the last card played lies face up in front of the pile
    const thumb = on => { el.fover.style.visibility = on ? 'visible' : 'hidden'; };
    function setPlayer(p, st) {
      shown = p; const color = st.wh === p ? 0 : 1, L = LOOK[p];
      stage.style.setProperty('--wall', L.wall);
      el.fbody.innerHTML = bodySVG(p); el.farms.innerHTML = armsSVG(p);
      el.fover.innerHTML = '<svg viewBox="0 0 540 540" aria-hidden="true"><g><g transform="scale(1.4)">' + thumbSVG(L) + '</g></g></svg>'; thumb(false);
      arm('l', REST.l); arm('r', REST.r);
      el.fname.innerHTML = '<span class="disc ' + (color ? 'b' : 'w') + '"></span>' + pn(p) + ' · ' + tr(CNAME[color]);
    }
    function card(c) { // c: centre x, y in rig coordinates, scale s, horizontal and vertical squeeze, rotation, opacity
      const R = rig();
      el.fcard.style.transform = 'translate(' + (R.x + R.s * c.x - 100) + 'px,' + (R.y + R.s * c.y - 144) + 'px) rotate(' + (c.r || 0) + 'deg) scale(' + R.s * c.s * (c.sx === undefined ? 1 : c.sx) + ',' + R.s * c.s * (c.sy === undefined ? 1 : c.sy) + ')';
      el.fcard.style.opacity = c.o === undefined ? 1 : c.o;
    }
    function cardText(k) {
      if (k === '0') return tr('0: no move');
      if (E.isNumber(k)) return k === '1' ? tr('1: one move') : tr('{0}: {0} moves in a row', k);
      return tr({ skip: 'Skip: the turn is lost', reverse: 'Reverse: the two players swap colours', '+2': '+2: up to 2 captured pieces come back', '+4': '+4: up to 4 captured pieces come back' }[k] || k);
    }
    function resultText(r) { return r.winner === null ? tr('Draw — {0}', tr(WHY[r.reason])) : tr('P{0} wins — {1}', r.winner, tr(WHY[r.reason])); }

    // ---------- the scenes ----------
    function show(i, follows) { // follows: the film arrives here from the previous scene, so the player and the board are already on screen
      cur = i; const s = shots[i];
      el.fscene.classList.toggle('on', s.kind !== 'title'); el.ftitle.classList.toggle('on', s.kind === 'title'); el.fend.classList.toggle('on', s.kind === 'end');
      el.fban.hidden = true; cap('');
      dlg.querySelectorAll('.fprog button').forEach((b, j) => { b.className = j < i ? 'done' : j === i ? 'cur' : ''; });
      if (s.kind === 'turn') {
        if (!follows) { el.fcard.hidden = true; setPlayer(s.p, s.state); let k = null; for (let j = i - 1; j > 0 && !k; j--) k = shots[j].ev.k; discard(k); }
        el.fstamp.hidden = true; trail = []; el.fbdin.style.setProperty('--rot', '0deg'); el.fbdin.style.setProperty('--sc', '1'); el.fbd.classList.remove('turning');
        drawBoard(s.state); drawStrips(s.state, s.p);
      } else if (s.kind === 'title') {
        const row = q('.ftitle .frow'); row.innerHTML = '';
        for (const k of ['3', 'reverse', '+2', 'skip', '1']) { const c = document.createElement('div'); paintCard(c, { k, c: -2 }, ''); row.appendChild(c); }
        q('.ftitle .fsub').textContent = tr(film.t); q('.ftitle p').textContent = tr(film.lead);
      } else {
        q('.fend h2').textContent = s.result ? resultText(s.result) : tr('To be continued…');
        q('.fend p').textContent = tr(film.outro || '');
        q('.fplay').textContent = tr('Play a game'); q('.fagain').textContent = '↺ ' + tr('Watch again');
        const v = q('.fvid'); v.hidden = !film.video; if (film.video) { v.href = film.video; v.textContent = tr('Watch the video ↗'); }
      }
    }
    const mix = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t)];
    async function playTurn(s) {
      const ev = s.ev, name = who(s.p, s.color);
      if (shown !== s.p) { // the other player takes the seat
        el.fcard.hidden = true; stage.classList.add('swap'); await sleep(260); setPlayer(s.p, s.state); stage.classList.remove('swap'); await sleep(300);
      } else setPlayer(s.p, s.state);
      const body = el.fbody.firstChild, mood = m => { body.dataset.mood = m; }; let look = (x, y) => { body.style.setProperty('--px', x + 'px'); body.style.setProperty('--py', y + 'px'); };
      const held = { x: SHOW[0], y: SHOW[1] - 96, s: .5, r: 4 }, look0 = look; look = (x, y) => look0(x * .45, y * .45);
      let holding = false;
      if (ev.e === 'nocard') {
        cap(tr('{0} plays without a card: one classical move', name));
        await sleep(400); body.classList.add('shake'); await sleep(1700);
      } else {
        cap(tr('{0} draws a card', name));
        await sleep(500); look(6, 6);
        await tween(420, t => arm('r', mix(REST.r, DECK, ease(t))));
        el.back.hidden = false; el.ffront.hidden = true; el.fcard.hidden = false; card({ x: PILE[0], y: PILE[1] - 5, s: FLAT.s, sy: FLAT.sy });
        await sleep(140);
        await tween(620, t => {
          const e = ease(t), h = [lerp(DECK[0], SHOW[0], e) + 26 * Math.sin(Math.PI * e), lerp(DECK[1], SHOW[1], e)]; arm('r', h);
          card({ x: lerp(PILE[0], held.x, e) + 26 * Math.sin(Math.PI * e), y: lerp(PILE[1] - 5, held.y, e), s: lerp(FLAT.s, held.s, e), sy: lerp(FLAT.sy, 1, e), r: lerp(0, held.r, e) });
        });
        thumb(true); holding = true; look(7, -2); await sleep(300);
        await tween(150, t => card(Object.assign({}, held, { sx: 1 - t })));
        paintCard(el.ffront, { k: ev.k, c: -2 }, 'fface '); el.back.hidden = true; el.ffront.hidden = false;
        await tween(150, t => card(Object.assign({}, held, { sx: t })));
        mood(ev.isVoid || ev.k === 'skip' || ev.k === '0' ? 'sad' : ev.k === 'reverse' ? 'wow' : ev.k === '1' ? 'neutral' : 'happy');
        if (ev.k === 'skip' || ev.k === '0') body.classList.add('shake'); else if (ev.n > 1) body.classList.add('nod');
        await sleep(380);
        look(0, 0); thumb(false); cap(cardText(ev.k));
        await tween(420, t => { const e = ease(t); card({ x: lerp(held.x, BIG.x, e), y: lerp(held.y, BIG.y, e), s: lerp(held.s, BIG.s, e), r: lerp(held.r, 0, e) }); });
        await sleep(1700);
        if (ev.isVoid) { el.fstamp.hidden = false; cap(tr('In check: this card cannot answer it. It is void, draw again.')); await sleep(2000); }
        await tween(380, t => { const e = ease(t); card({ x: lerp(BIG.x, held.x, e), y: lerp(BIG.y, held.y, e), s: lerp(BIG.s, held.s, e), r: lerp(0, held.r, e) }); });
        thumb(true);
        if (ev.k === 'skip' || ev.k === '0') { cap(tr('{0} does not play this turn', name)); await sleep(1300); }
      }
      // the card is played on the board, next to the player who keeps it in hand
      let done = 0;
      const strips = (st, lost) => drawStrips(st, s.p, ev.n ? pipsHTML(ev.n, done, lost) : '');
      if (s.events.length) strips(s.state);
      for (const x of s.events) {
        if (x.e === 'move') {
          cap(tr('{0}: move {1} of {2}', name, x.i, x.n) + ' — ' + sanL(x.san)); look(-9, 5);
          const st = x.before, m = pcs.get(x.from), t = E.typeOf(st.b[x.from]);
          let victim = st.b[x.to] ? pcs.get(x.to) : null;
          if (!victim && t === 1 && (x.from & 7) !== (x.to & 7)) victim = pcs.get((x.to & 7) + 8 * (x.from >> 3)); // en passant
          m.classList.add('mv'); place(m, x.to);
          if (t === 6 && Math.abs(x.to - x.from) === 2) { const k = x.to > x.from; place(pcs.get(k ? x.from + 3 : x.from - 4), k ? x.from + 1 : x.from - 1); }
          await sleep(300); if (victim) victim.classList.add('gone'); await sleep(170);
          trail = [x.from, x.to]; drawBoard(x.after); done++; strips(x.after, x.lost);
          await sleep(780);
          if (x.lost) { cap(tr(x.lost > 1 ? 'Check! The series stops here: {0} moves are lost' : 'Check! The series stops here: {0} move is lost', x.lost)); await sleep(1900); }
        } else if (x.e === 'drop') {
          cap(tr('{0} puts a captured piece back', name) + ' — ' + sanL(x.san)); look(-9, 5);
          await sleep(350);
          trail = [x.sq]; drawBoard(x.after); strips(x.after); pcs.get(x.sq).classList.add('pop');
          await sleep(1250);
        } else if (x.e === 'stop') { cap(tr('{0} stops here', name)); await sleep(1500); }
        else if (x.e === 'reverse') {
          cap(tr('Reverse: the two players swap colours')); look(-9, 5); await sleep(700);
          el.fbd.classList.add('turning');
          let swapped = false;
          await tween(1100, t => {
            el.fbdin.style.setProperty('--rot', 180 * ease(t) + 'deg'); el.fbdin.style.setProperty('--sc', String(1 - .3 * Math.sin(Math.PI * t))); // shrinks while turning, to stay inside its frame
            if (t > .5 && !swapped) {
              swapped = true; drawStrips(x.after, -1); for (const d of stage.querySelectorAll('.fdisc')) d.classList.add('swap');
              const c = x.after.wh === s.p ? 0 : 1; el.fname.innerHTML = '<span class="disc ' + (c ? 'b' : 'w') + '"></span>' + pn(s.p) + ' · ' + tr(CNAME[c]);
            }
          });
          el.fbdin.style.setProperty('--rot', '0deg'); el.fbdin.style.setProperty('--sc', '1'); el.fbd.classList.remove('turning'); drawBoard(x.after);
          cap(tr('{0} now plays White, {1} plays Black', pn(x.after.wh), pn(1 - x.after.wh)));
          await sleep(2300);
        } else if (x.e === 'result') {
          mood(x.winner === null ? 'neutral' : x.winner === s.p ? 'happy' : 'sad'); look(0, 0); if (x.winner === s.p) { body.classList.remove('nod'); void body.offsetWidth; body.classList.add('nod'); }
          drawStrips(x.after, x.winner === null ? -1 : x.winner);
          el.fban.textContent = resultText(x); el.fban.hidden = false; cap('');
          await sleep(2800); return;
        }
      }
      look(0, 0);
      if (holding) { // the card is laid face up in front of the pile, on top of the previous one
        thumb(false);
        const down = [DISC[0] - 22, DISC[1] - 14];
        await tween(420, t => { const e = ease(t); arm('r', mix(SHOW, down, e)); card({ x: lerp(held.x, DISC[0], e), y: lerp(held.y, DISC[1], e), s: lerp(held.s, FLAT.s, e), sy: lerp(1, FLAT.sy, e), r: lerp(held.r, 0, e) }); });
        discard(ev.k); el.fcard.hidden = true;
        await tween(320, t => arm('r', mix(down, REST.r, ease(t))));
      }
      await sleep(250);
    }
    function playShot(s) { return s.kind === 'turn' ? playTurn(s) : s.kind === 'title' ? sleep(3600) : Promise.resolve(); }
    function play(i) {
      ++run; paused = false; labels(); shown = -1;
      (async () => {
        try { for (let j = i; j < shots.length; j++) { show(j, j > i && shots[j - 1].kind === 'turn'); await playShot(shots[j]); } }
        catch (e) { if (e !== CANCEL) throw e; }
      })();
    }
    function toggle() { if (cur === shots.length - 1) return play(0); paused = !paused; labels(); }
    function close() { if (dlg && dlg.open) dlg.close(); }
    function open(f, h) {
      film = f; hooks = h || {}; shots = build(f);
      if (!dlg) make();
      const prog = dlg.querySelector('.fprog'); prog.innerHTML = '';
      shots.forEach((s, i) => { const b = document.createElement('button'); b.setAttribute('aria-label', tr('Scene {0}', i + 1)); b.onclick = () => play(i); prog.appendChild(b); });
      if (!dlg.open) dlg.showModal();
      layout(); play(0); dlg.querySelector('.fpp').focus();
    }
    return { open, close, build, get state() { return { cur, n: shots.length, paused, kind: shots[cur] && shots[cur].kind }; }, goto: i => play(i), pause: () => { paused = true; labels(); } };
  };
})(typeof self !== 'undefined' ? self : this);
