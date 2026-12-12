// Chess à la Carte — the film: a scripted game shown as an animation, in plain HTML/CSS/JS.
// One scene, seen from one side of the table: the far player faces us behind the board, draws cards and moves pieces by hand;
// of the near player we only see the hands, coming from the bottom of the picture.
// The game itself is run by the engine: the film only shows what the engine accepted.
(function (root) {
  'use strict';
  root.ChessALaCarteFilm = function (api) {
    const { E, tr, pn, sanL, paintCard, GLYPH, CNAME } = api;
    const CANCEL = { cancel: true };
    const LOOK = [
      { skin: '#e9b48a', sd: '#c58c62', hair: '#3a2a20', iris: '#4a6b7c', shirt: '#2f8079', dark: '#22605b', wall: '#cfe1d9', style: 0 },
    ];
    const WHY = { uno: 'played their last card', checkmate: 'checkmate', 'king-capture': 'the king was captured', 'card-mate': 'in check with a card that cannot answer it', stalemate: 'stalemate', 'turn-limit': 'turn limit reached' };
    const who = (p, color) => pn(p) + ' (' + tr(CNAME[color]) + ')';
    const lerp = (a, b, t) => a + (b - a) * t;
    const ease = t => t * t * t * (t * (6 * t - 15) + 10); // starts and stops gently, like a hand does

    // ---------- the game as a list of events, then as a list of shots ----------
    function snap(G) {
      const chk = [];
      if (G.cfg.winCondition === 'checkmate') for (const c of [0, 1]) if (E.inCheck(G.pos, c)) chk.push(G.pos.ksq[c]);
      const cp = h => h.map(c => ({ k: c.k, c: c.c }));
      return { b: Array.from(G.pos.b), pool: [Array.from(G.pos.pool[0]), Array.from(G.pos.pool[1])], wh: G.whiteHolder, chk, mated: G.mated,
        playable: G.phase === 'choose' ? G.hands[E.actor(G)].map(card => E.cardUsable(G, card)) : null,
        hands: G.cfg.cardSource === 'hand' ? [cp(G.hands[0]), cp(G.hands[1])] : null, top: G.top ? { k: G.top.k, c: G.top.c } : null };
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
        const mine = a.t === 'play' ? G.hands[p][a.i] : null;
        const drop = a.t === 'drop' ? acts.find(x => x.t === 'drop' && x.type === a.type && x.sq === a.sq) : null;
        E.apply(G, a);
        const after = snap(G), logs = G.log.slice(logN), ended = G.turn !== turn || !!G.result;
        if (a.t === 'draw') {
          const k = logs.find(l => l.type === 'card').card;
          ev = { e: 'card', k, col: -2, n: E.isNumber(k) ? Number(k) : 0, isVoid: logs.some(l => l.type === 'redraw'), reversed: after.wh !== before.wh };
        } else if (a.t === 'play') { // a card chosen in the hand
          ev = { e: 'card', k: mine.k, col: mine.c, hi: a.i, n: E.isNumber(mine.k) ? Number(mine.k) : 0, isVoid: false, reversed: after.wh !== before.wh };
        } else if (a.t === 'wild') { ev = { e: 'wild', as: a.as, reversed: after.wh !== before.wh };
        } else if (a.t === 'take') { ev = { e: 'take', k: null, n: 0, pass: ended };
        } else if (a.t === 'mulligan') { ev = { e: 'mulligan', k: null, n: 0 };
        } else if (a.t === 'nocard') ev = { e: 'nocard', k: null, n: 1 };
        else if (a.t === 'move') ev = { e: 'move', from: E.mFrom(a.m), to: E.mTo(a.m), flag: E.mFlag(a.m), san: a.san, i: idx + 1, n, lost: !G.result && ended && a.o && a.o.ends ? n - idx - 1 : 0 };
        else if (a.t === 'drop') ev = { e: 'drop', sq: a.sq, san: drop ? drop.san : '' };
        else if (a.t === 'end') ev = { e: 'stop' };
        else continue;
        events.push(Object.assign(ev, { p, color, before, after }));
        if (G.result) events.push({ e: 'result', winner: G.result.winner, reason: G.result.reason, before: after, after });
      }
      // one scene per turn: the card (or the choice to play without one), then what it lets the player do
      const shots = [{ kind: 'title' }];
      let turn = null;
      for (const ev of events) {
        if (ev.e === 'card' || ev.e === 'nocard' || ev.e === 'take' || ev.e === 'mulligan') {
          if (turn) turn.end = ev.before;
          turn = { kind: 'turn', state: ev.before, p: ev.p, color: ev.color, ev, events: [], end: ev.after }; shots.push(turn);
          if (ev.reversed) turn.events.push({ e: 'reverse', before: ev.before, after: ev.after });
        } else if (ev.e === 'wild' && turn) { // the Wild card becomes another card
          turn.ev.as = ev.as; turn.ev.n = E.isNumber(ev.as) ? Number(ev.as) : 0;
          if (ev.reversed) turn.events.push({ e: 'reverse', before: ev.before, after: ev.after });
        } else if (turn) turn.events.push(ev);
        if (turn && ev.after) turn.end = ev.after;
      }
      const last = events[events.length - 1];
      shots.push({ kind: 'end', result: last && last.e === 'result' ? last : null });
      return shots;
    }

    // ---------- the two players ----------
    function toonHead(L) { // a cartoon girl: big head, big eyes, two bunches and a sprout of hair
      const eye = (cx, id) => '<clipPath id="' + id + '"><ellipse cx="' + cx + '" cy="152" rx="19" ry="23"/></clipPath>' +
        '<ellipse cx="' + cx + '" cy="152" rx="19" ry="23" fill="#fff"/>' +
        '<g clip-path="url(#' + id + ')"><g class="fpup"><circle cx="' + cx + '" cy="153" r="12" fill="' + L.iris + '"/><circle cx="' + cx + '" cy="153" r="6.5" fill="#1a1020"/><circle cx="' + (cx + 4.5) + '" cy="147.5" r="4" fill="#fff"/><circle cx="' + (cx - 4) + '" cy="158" r="1.8" fill="#fff"/></g></g>' +
        '<ellipse cx="' + cx + '" cy="152" rx="19" ry="23" fill="none" stroke="#2b1d26" stroke-width="3"/>';
      const lash = (x, d) => '<path d="M' + x + ' 136 l' + 9 * d + ' -8M' + (x + 5 * d) + ' 144 l' + 10 * d + ' -4" fill="none" stroke="#2b1d26" stroke-width="3" stroke-linecap="round"/>';
      const bunch = (c, x, d) => '<g class="fpig ' + c + '"><ellipse cx="' + (x + 34 * d) + '" cy="134" rx="33" ry="44" transform="rotate(' + -18 * d + ' ' + (x + 34 * d) + ' 134)" fill="' + L.hair + '"/>' +
        '<path d="M' + (x + 38 * d) + ' 104 q' + 14 * d + ' 22 ' + 2 * d + ' 54" fill="none" stroke="#fff" stroke-width="4" stroke-linecap="round" opacity=".16"/>' +
        '<ellipse cx="' + (x + 6 * d) + '" cy="112" rx="9" ry="15" transform="rotate(' + -24 * d + ' ' + (x + 6 * d) + ' 112)" fill="' + L.tie + '"/></g>';
      return '<g class="fhead">' + bunch('l', 190, -1) + bunch('r', 350, 1) +
        '<circle cx="184" cy="164" r="13" fill="' + L.skin + '"/><circle cx="356" cy="164" r="13" fill="' + L.skin + '"/><path d="M180 160 q5 4 2 10M360 160 q-5 4 -2 10" fill="none" stroke="' + L.sd + '" stroke-width="2.2" stroke-linecap="round"/>' +
        '<path d="M182 150 C182 96 222 66 270 66 C318 66 358 96 358 150 C358 204 322 236 270 236 C218 236 182 204 182 150Z" fill="' + L.skin + '"/>' +
        '<path d="M268 56 C258 36 276 30 290 36 C280 37 277 44 279 56Z" fill="' + L.hair + '"/>' +
        '<path d="M180 152 C170 86 212 50 270 50 C328 50 370 86 360 152 C354 130 345 114 333 105 C323 124 304 127 292 108 C282 127 258 129 248 108 C238 127 217 125 208 106 C196 115 186 131 180 152Z" fill="' + L.hair + '"/>' +
        '<path d="M222 76 Q262 58 312 72" fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round" opacity=".18"/>' +
        '<circle cx="214" cy="190" r="15" fill="#ff6b81" opacity=".28"/><circle cx="326" cy="190" r="15" fill="#ff6b81" opacity=".28"/>' +
        '<g fill="' + L.sd + '"><circle cx="207" cy="186" r="1.8"/><circle cx="216" cy="182" r="1.8"/><circle cx="221" cy="190" r="1.8"/><circle cx="333" cy="186" r="1.8"/><circle cx="324" cy="182" r="1.8"/><circle cx="319" cy="190" r="1.8"/></g>' +
        '<g class="feye">' + eye(238, 'fel') + eye(302, 'fer') + lash(221, -1) + lash(319, 1) + '</g>' +
        '<g class="fey2" fill="none" stroke="#2b1d26" stroke-width="5" stroke-linecap="round"><path d="M220 156 Q238 134 256 156"/><path d="M284 156 Q302 134 320 156"/></g>' +
        '<g class="fbrow" fill="none" stroke="' + L.hair + '" stroke-width="6" stroke-linecap="round"><path class="fbl" d="M222 120 Q238 112 254 119"/><path class="fbr" d="M286 119 Q302 112 318 120"/></g>' +
        '<path d="M265 178 q5 5 10 0" fill="none" stroke="' + L.sd + '" stroke-width="2.6" stroke-linecap="round"/>' +
        '<path class="mo m-neutral" d="M252 199 Q268 211 290 197" fill="none" stroke="#8a2f3a" stroke-width="4" stroke-linecap="round"/>' +
        '<g class="mo m-happy"><path d="M244 194 Q270 189 296 194 Q294 226 270 228 Q246 226 244 194Z" fill="#7a2030"/><path d="M249 195 Q270 191 291 195 L290 203 Q270 199 250 203Z" fill="#fff"/><ellipse cx="270" cy="220" rx="12" ry="6" fill="#ff7a8a"/></g>' +
        '<g class="mo m-sad"><path d="M254 210 Q262 198 270 204 Q278 198 286 210" fill="none" stroke="#8a2f3a" stroke-width="4" stroke-linecap="round"/><path d="M226 176 q-6 12 0 16 q6 -4 0 -16Z" fill="#7cc7f2"/></g>' +
        '<ellipse class="mo m-wow" cx="270" cy="207" rx="11" ry="14" fill="#7a2030"/>' +
        '<g class="mo m-think"><path d="M254 202 Q268 208 284 200" fill="none" stroke="#8a2f3a" stroke-width="4" stroke-linecap="round"/><ellipse cx="285" cy="205" rx="8" ry="6" transform="rotate(20 285 205)" fill="#ff7a8a" stroke="#d9566a" stroke-width="1.2"/></g></g>';
    }
    function toonBody(L) {
      return '<svg class="fch toon" data-mood="neutral" viewBox="0 0 540 540" aria-hidden="true">' +
        '<path d="M254 214 L254 256 C254 268 236 276 214 284 L326 284 C304 276 286 268 286 256 L286 214Z" fill="' + L.skin + '"/><path d="M254 232 Q270 250 286 232 L286 246 Q270 262 254 246Z" fill="#000" opacity=".12"/>' +
        '<path d="M140 560 L146 338 C146 304 174 290 212 280 L246 270 Q270 298 294 270 L328 280 C366 290 394 304 394 338 L400 560Z" fill="' + L.shirt + '"/><path d="M245 270 Q270 299 295 270" fill="none" stroke="' + L.dark + '" stroke-width="8" stroke-linecap="round"/>' +
        '<path d="M270 322 l8 17 l19 2 l-14 13 l4 19 l-17 -10 l-17 10 l4 -19 l-14 -13 l19 -2Z" fill="#fff" opacity=".9"/>' +
        toonHead(L) + '</svg>';
    }
    function classyHead(L) { // an elegant woman: hair up in a chignon, pearls, red lips
      const eye = (cx, id) => '<clipPath id="' + id + '"><path d="M' + (cx - 12) + ' 148 Q' + cx + ' 137 ' + (cx + 12) + ' 148 Q' + cx + ' 156 ' + (cx - 12) + ' 148Z"/></clipPath>' +
        '<path d="M' + (cx - 14) + ' 147 Q' + cx + ' 131 ' + (cx + 14) + ' 147Z" fill="#7b5a6e" opacity=".22"/>' +
        '<path d="M' + (cx - 12) + ' 148 Q' + cx + ' 137 ' + (cx + 12) + ' 148 Q' + cx + ' 156 ' + (cx - 12) + ' 148Z" fill="#fff"/>' +
        '<g clip-path="url(#' + id + ')"><g class="fpup"><circle cx="' + cx + '" cy="147.5" r="5.8" fill="' + L.iris + '"/><circle cx="' + cx + '" cy="147.5" r="2.7" fill="#111"/><circle cx="' + (cx + 2) + '" cy="145.4" r="1.3" fill="#fff"/></g></g>' +
        '<path d="M' + (cx - 13) + ' 148 Q' + cx + ' 136 ' + (cx + 13) + ' 148" fill="none" stroke="#1d1310" stroke-width="3.2" stroke-linecap="round"/>';
      const pearl = (x, y, r) => '<circle cx="' + x + '" cy="' + y + '" r="' + r + '" fill="#f7f3ea" stroke="#cfc6b4" stroke-width=".8"/><circle cx="' + (x - r * .3) + '" cy="' + (y - r * .3) + '" r="' + r * .3 + '" fill="#fff"/>';
      return '<g class="fhead">' +
        '<circle cx="272" cy="62" r="31" fill="' + L.hair + '"/><path d="M252 50 Q272 36 294 52" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round" opacity=".14"/>' +
        '<ellipse cx="212" cy="152" rx="7.5" ry="14" fill="' + L.skin + '"/><ellipse cx="328" cy="152" rx="7.5" ry="14" fill="' + L.skin + '"/>' +
        '<path d="M213 138 C213 96 238 74 270 74 C302 74 327 96 327 138 C327 152 326 164 322 176 C316 200 297 224 270 224 C243 224 224 200 218 176 C214 164 213 152 213 138Z" fill="' + L.skin + '"/>' +
        '<path d="M300 78 C320 90 327 112 327 138 C327 152 326 164 322 176 C316 200 297 224 270 224 C296 210 306 180 306 140 C306 112 304 94 300 78Z" fill="#000" opacity=".06"/>' +
        '<path d="M210 154 C202 102 228 62 272 62 C316 62 338 102 330 154 C328 130 320 110 306 97 C288 114 250 124 222 121 C215 131 211 142 210 154Z" fill="' + L.hair + '"/>' +
        '<path d="M236 80 Q266 66 300 78" fill="none" stroke="#fff" stroke-width="4" stroke-linecap="round" opacity=".14"/>' +
        pearl(212, 170, 4.6) + pearl(328, 170, 4.6) +
        '<circle cx="236" cy="180" r="11" fill="#e2574c" opacity=".12"/><circle cx="304" cy="180" r="11" fill="#e2574c" opacity=".12"/>' +
        '<g class="feye">' + eye(247, 'fel') + eye(293, 'fer') + '</g>' +
        '<g class="fbrow" fill="none" stroke="' + L.hair + '" stroke-width="3.4" stroke-linecap="round"><path class="fbl" d="M233 131 Q246 123 260 129"/><path class="fbr" d="M280 129 Q294 123 307 131"/></g>' +
        '<path d="M270 152 C268 165 264 172 265 178 C268 182 274 182 277 178" fill="none" stroke="' + L.sd + '" stroke-width="2.2" stroke-linecap="round"/>' +
        '<path class="mo m-neutral" d="M254 199 Q262 194 270 197 Q278 194 286 199 Q270 209 254 199Z" fill="' + L.lips + '"/>' +
        '<g class="mo m-happy"><path d="M250 196 Q262 193 270 196 Q278 193 290 196 Q270 219 250 196Z" fill="' + L.lips + '"/><path d="M256 198 Q270 201 284 198 Q270 208 256 198Z" fill="#fff"/></g>' +
        '<path class="mo m-sad" d="M256 203 Q263 197 270 199 Q277 197 284 203 Q270 201 256 203Z" fill="' + L.lips + '" stroke="' + L.lips + '" stroke-width="2" stroke-linejoin="round"/>' +
        '<ellipse class="mo m-wow" cx="270" cy="202" rx="6" ry="8" fill="#5a1420" stroke="' + L.lips + '" stroke-width="3.2"/>' +
        '<path class="mo m-think" d="M255 200 Q263 196 270 198 Q279 195 288 195 Q274 207 255 200Z" fill="' + L.lips + '"/></g>';
    }
    function classyBody(L) {
      let pearls = '';
      for (let i = 0; i <= 10; i++) { const t = i / 10, x = 243 + 54 * t, y = 262 + 88 * t * (1 - t); pearls += '<circle cx="' + x.toFixed(1) + '" cy="' + y.toFixed(1) + '" r="3.6" fill="#f7f3ea" stroke="#cfc6b4" stroke-width=".7"/>'; }
      return '<svg class="fch classy" data-mood="neutral" viewBox="0 0 540 540" aria-hidden="true">' +
        '<path d="M253 200 L253 252 C253 266 236 274 216 282 L324 282 C304 274 287 266 287 252 L287 200Z" fill="' + L.skin + '"/><path d="M253 220 Q270 240 287 220 L287 236 Q270 254 253 236Z" fill="#000" opacity=".12"/>' +
        '<path d="M236 264 L270 352 L304 264Z" fill="' + L.skin + '"/>' +
        '<path d="M140 560 L146 338 C146 304 174 290 212 280 L244 268 L270 350 L296 268 L328 280 C366 290 394 304 394 338 L400 560Z" fill="' + L.shirt + '"/>' +
        '<path d="M244 268 L270 350 L250 366 L222 300Z M296 268 L270 350 L290 366 L318 300Z" fill="' + L.dark + '"/>' +
        '<path d="M244 268 L270 350 L296 268" fill="none" stroke="#fff" stroke-width="1.5" opacity=".25"/>' + pearls +
        classyHead(L) + '</svg>';
    }
    function firstHead(L) { // the first lady: long dark hair, glasses
      const eye = (cx, id) => '<clipPath id="' + id + '"><path d="M' + (cx - 11) + ' 148 Q' + cx + ' 138 ' + (cx + 11) + ' 148 Q' + cx + ' 156 ' + (cx - 11) + ' 148Z"/></clipPath>' +
        '<path d="M' + (cx - 11) + ' 148 Q' + cx + ' 138 ' + (cx + 11) + ' 148 Q' + cx + ' 156 ' + (cx - 11) + ' 148Z" fill="#fff"/>' +
        '<g clip-path="url(#' + id + ')"><g class="fpup"><circle cx="' + cx + '" cy="147.5" r="5.4" fill="' + L.iris + '"/><circle cx="' + cx + '" cy="147.5" r="2.6" fill="#111"/><circle cx="' + (cx + 1.8) + '" cy="145.6" r="1.2" fill="#fff"/></g></g>' +
        '<path d="M' + (cx - 12) + ' 148 Q' + cx + ' 137 ' + (cx + 12) + ' 148" fill="none" stroke="#2b1d16" stroke-width="3" stroke-linecap="round"/>';
      return '<g class="fhead">' +
        '<ellipse cx="212" cy="152" rx="8" ry="15" fill="' + L.skin + '"/><ellipse cx="328" cy="152" rx="8" ry="15" fill="' + L.skin + '"/>' +
        '<path d="M210 150 Q213 144 215 158M330 150 Q327 144 325 158" fill="none" stroke="' + L.sd + '" stroke-width="2"/>' +
        '<path d="M213 138 C213 94 238 72 270 72 C302 72 327 94 327 138 C327 152 326 164 322 176 C316 200 297 224 270 224 C243 224 224 200 218 176 C214 164 213 152 213 138Z" fill="' + L.skin + '"/>' +
        '<path d="M300 76 C320 88 327 112 327 138 C327 152 326 164 322 176 C316 200 297 224 270 224 C296 210 306 180 306 140 C306 112 304 92 300 76Z" fill="#000" opacity=".07"/>' +
        '<path d="M210 152 C203 98 232 56 272 56 C314 56 337 98 330 152 C323 122 306 98 284 88 C262 114 232 126 215 130 Q210 140 210 152Z" fill="' + L.hair + '"/><path d="M236 78 Q262 62 296 72" fill="none" stroke="#fff" stroke-width="4" stroke-linecap="round" opacity=".13"/>' +
        '<circle cx="236" cy="178" r="11" fill="#e2574c" opacity=".14"/><circle cx="304" cy="178" r="11" fill="#e2574c" opacity=".14"/>' +
        '<g class="feye">' + eye(247, 'fel') + eye(293, 'fer') + '</g>' +
        '<g class="fbrow" fill="none" stroke="' + L.hair + '" stroke-width="4.5" stroke-linecap="round"><path class="fbl" d="M234 133 Q246 126 259 131"/><path class="fbr" d="M281 131 Q294 126 306 133"/></g>' +
        '<g fill="none" stroke="#2b2b2b" stroke-width="2.6"><rect x="230" y="134" width="34" height="27" rx="11"/><rect x="276" y="134" width="34" height="27" rx="11"/><path d="M264 146 Q270 142 276 146M230 144 L214 140M310 144 L326 140"/></g>' +
        '<path d="M270 152 C268 165 263 172 264 178 C267 183 274 183 278 178" fill="none" stroke="' + L.sd + '" stroke-width="2.4" stroke-linecap="round"/>' +
        '<path class="mo m-neutral" d="M255 199 Q270 207 285 199" fill="none" stroke="#9c4a4a" stroke-width="3.4" stroke-linecap="round"/>' +
        '<g class="mo m-happy"><path d="M252 196 Q270 218 288 196Z" fill="#7a2e2e"/><path d="M255 197 Q270 204 285 197 L286 196 L254 196Z" fill="#fff"/></g>' +
        '<path class="mo m-sad" d="M256 204 Q270 196 284 204" fill="none" stroke="#9c4a4a" stroke-width="3.4" stroke-linecap="round"/>' +
        '<ellipse class="mo m-wow" cx="270" cy="202" rx="7" ry="9" fill="#7a2e2e"/>' +
        '<path class="mo m-think" d="M258 202 Q270 204 284 198" fill="none" stroke="#9c4a4a" stroke-width="3.4" stroke-linecap="round"/></g>';
    }
    function firstBody(L) {
      return '<svg class="fch first" data-mood="neutral" viewBox="0 0 540 540" aria-hidden="true">' +
        '<path class="fback" d="M202 160 C192 90 230 50 270 50 C312 50 348 90 338 160 C338 214 350 262 364 306 L176 306 C190 262 202 214 202 160Z" fill="' + L.hair + '"/>' +
        '<path d="M250 200 L250 252 C250 266 232 274 212 282 L328 282 C308 274 290 266 290 252 L290 200Z" fill="' + L.skin + '"/><path d="M250 220 Q270 242 290 220 L290 238 Q270 256 250 238Z" fill="#000" opacity=".13"/>' +
        '<path d="M240 262 L270 326 L300 262Z" fill="' + L.skin + '"/><path d="M140 560 L146 338 C146 304 174 290 212 280 L246 270 L270 322 L294 270 L328 280 C366 290 394 304 394 338 L400 560Z" fill="' + L.shirt + '"/>' +
        '<path d="M146 338 C146 304 174 290 212 280 L222 277 C196 292 176 312 172 350Z M394 338 C394 304 366 290 328 280 L318 277 C344 292 364 312 368 350Z" fill="#fff" opacity=".1"/>' +
        '<path d="M246 270 L270 322 L294 270" fill="none" stroke="' + L.dark + '" stroke-width="6" stroke-linejoin="round" stroke-linecap="round"/>' +
        firstHead(L) + '</svg>';
    }
    function retroHead(L) { // a sixties chess prodigy, half portrait, half cartoon: copper bob, winged eyes, one eyebrow up, a smirk
      const eye = (cx, id, d) => '<clipPath id="' + id + '"><path d="M' + (cx - 16) + ' 151 Q' + cx + ' 134 ' + (cx + 16) + ' 151 Q' + cx + ' 163 ' + (cx - 16) + ' 151Z"/></clipPath>' +
        '<path d="M' + (cx - 16) + ' 151 Q' + cx + ' 134 ' + (cx + 16) + ' 151 Q' + cx + ' 163 ' + (cx - 16) + ' 151Z" fill="#fff"/>' +
        '<g clip-path="url(#' + id + ')"><g class="fpup"><circle cx="' + cx + '" cy="150" r="9" fill="' + L.iris + '"/><circle cx="' + cx + '" cy="150" r="4.4" fill="#111"/><circle cx="' + (cx + 3.2) + '" cy="146.4" r="2.4" fill="#fff"/></g>' +
        '<rect class="flid" x="' + (cx - 18) + '" y="132" width="36" height="16" fill="' + L.skin + '"/></g>' +
        '<path d="M' + (cx - 17) + ' 152 Q' + cx + ' 132 ' + (cx + 17) + ' 151 l' + 9 * d + ' -8" fill="none" stroke="#1d1310" stroke-width="3.6" stroke-linecap="round" stroke-linejoin="round" transform="' + (d < 0 ? 'translate(' + 2 * cx + ' 0) scale(-1 1)' : '') + '"/>';
      return '<g class="fhead">' +
        '<path d="M194 150 C184 82 220 42 270 42 C320 42 356 82 346 150 C346 182 352 200 342 216 C332 228 316 224 316 210 L316 150 L224 150 L224 210 C224 224 208 228 198 216 C188 200 194 182 194 150Z" fill="' + L.hair + '"/>' +
        '<path d="M205 140 C205 92 234 66 270 66 C306 66 335 92 335 140 C335 156 333 170 328 182 C320 208 298 230 270 230 C242 230 220 208 212 182 C207 170 205 156 205 140Z" fill="' + L.skin + '"/>' +
        '<path d="M304 72 C326 86 335 112 335 140 C335 156 333 170 328 182 C320 208 298 230 270 230 C298 214 310 184 310 142 C310 112 308 90 304 72Z" fill="#000" opacity=".06"/>' +
        '<path d="M203 146 C198 92 228 54 270 54 C312 54 342 92 337 146 C330 124 316 108 298 103 C278 114 240 116 222 105 C213 116 206 130 203 146Z" fill="' + L.hair + '"/>' +
        '<path d="M228 76 Q264 58 308 74" fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round" opacity=".2"/><path d="M204 170 q-6 22 2 40M336 170 q6 22 -2 40" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round" opacity=".14"/>' +
        '<circle cx="230" cy="186" r="13" fill="#e2574c" opacity=".16"/><circle cx="310" cy="186" r="13" fill="#e2574c" opacity=".16"/><circle cx="302" cy="200" r="1.9" fill="#4a2a1c"/>' +
        '<g class="feye">' + eye(244, 'fel', -1) + eye(296, 'fer', 1) + '</g>' +
        '<g class="fbrow" fill="none" stroke="' + L.brow + '" stroke-width="4.6" stroke-linecap="round"><path class="fbl" d="M226 130 Q242 121 260 129"/><path class="fbr" d="M280 124 Q296 112 314 122"/></g>' +
        '<path d="M270 156 C268 168 264 176 266 181 C269 185 274 185 277 181" fill="none" stroke="' + L.sd + '" stroke-width="2.3" stroke-linecap="round"/>' +
        '<path class="mo m-neutral" d="M254 205 Q262 201 270 203 Q280 200 291 196 Q277 213 254 205Z" fill="' + L.lips + '"/>' +
        '<g class="mo m-happy"><path d="M246 198 Q270 194 294 198 Q290 224 270 225 Q250 224 246 198Z" fill="#6a1722"/><path d="M250 199 Q270 196 290 199 L288 207 Q270 203 252 207Z" fill="#fff"/><path d="M246 198 Q270 194 294 198 Q290 224 270 225 Q250 224 246 198Z" fill="none" stroke="' + L.lips + '" stroke-width="3.4" stroke-linejoin="round"/></g>' +
        '<g class="mo m-sad"><path d="M257 208 Q270 199 283 208 Q270 205 257 208Z" fill="' + L.lips + '" stroke="' + L.lips + '" stroke-width="3" stroke-linejoin="round"/></g>' +
        '<ellipse class="mo m-wow" cx="270" cy="206" rx="9" ry="12" fill="#6a1722" stroke="' + L.lips + '" stroke-width="3.4"/>' +
        '<g class="mo m-think"><path d="M256 204 Q270 209 286 201" fill="none" stroke="' + L.lips + '" stroke-width="5" stroke-linecap="round"/><rect x="272" y="200" width="7" height="5" rx="1.5" fill="#fff"/></g></g>';
    }
    function retroBody(L) {
      return '<svg class="fch retro" data-mood="neutral" viewBox="0 0 540 540" aria-hidden="true">' +
        '<path d="M253 206 L253 254 C253 266 236 274 216 282 L324 282 C304 274 287 266 287 254 L287 206Z" fill="' + L.skin + '"/><path d="M253 226 Q270 246 287 226 L287 242 Q270 258 253 242Z" fill="#000" opacity=".12"/>' +
        '<path d="M140 560 L146 338 C146 304 174 290 212 280 L246 270 Q270 290 294 270 L328 280 C366 290 394 304 394 338 L400 560Z" fill="' + L.shirt + '"/>' +
        '<path d="M268 290 C258 268 238 262 222 272 C220 298 242 316 266 310Z M272 290 C282 268 302 262 318 272 C320 298 298 316 274 310Z" fill="#f6f2e8" stroke="#d8d0bf" stroke-width="1.5"/>' +
        '<path d="M270 300 l-13 -8 v18Z M270 300 l13 -8 v18Z" fill="#1a1a1a"/><circle cx="270" cy="300" r="3.4" fill="#1a1a1a"/>' +
        '<circle cx="270" cy="336" r="3.2" fill="' + L.dark + '"/><circle cx="270" cy="362" r="3.2" fill="' + L.dark + '"/>' +
        retroHead(L) + '</svg>';
    }
    // who sits in front of us: chosen with a button of the film, and remembered
    const CAST = [
      { id: 'first', body: firstBody, skin: '#b97a4f', sd: '#8d5836', hair: '#1f1a22', iris: '#3d2a1c', shirt: '#d9892b', dark: '#a96a1b', wall: '#f0dcbd' },
      { id: 'retro', body: retroBody, chin: true, skin: '#f3d0b2', sd: '#d2a183', hair: '#b4472a', brow: '#7a2e1a', iris: '#6b4a2b', lips: '#c9343f', shirt: '#1f4d3d', dark: '#12332a', cuff: '#f6f2e8', wall: '#e6d6ae' },
      { id: 'classy', body: classyBody, skin: '#ecc7a6', sd: '#c9997a', hair: '#3a241a', iris: '#5a4632', lips: '#b3263a', shirt: '#22304a', dark: '#16203a', cuff: '#f4f1ea', wall: '#e4ddd0' },
      { id: 'toon', body: toonBody, skin: '#f6cba6', sd: '#d99a72', hair: '#8a3fc0', tie: '#ff5d8f', iris: '#2f9e6e', shirt: '#f2b134', dark: '#c98a12', wall: '#d9ecf2' },
    ];
    let ci = 0;
    try { ci = Math.max(0, CAST.findIndex(c => c.id === localStorage.getItem('chessalacarte-film-cast3'))); } catch (e) { /* not kept */ }
    const look = p => p === FAR ? CAST[ci] : LOOK[0];
    // scene coordinates (600 x 540). The far player faces us behind the board; of the near player we only see the forearms, coming from the bottom edge.
    const FAR = 1, NEAR = 0;
    const BD = { x: 78, y: 240, w: 344, h: 258 }, PILE = [505, 282], DISC = [505, 342], FLAT = { s: .37, sy: .43 }; // FLAT: a card lying on the table
    const SHF = { r: [301, 158], l: [199, 158] }; // shoulders of the far player
    const HELD = { fr: { x: 378, y: 84, s: .3, r: 4 }, nr: { x: 512, y: 436, s: .4, r: -3 } }, HOLD = { fr: [372, 138], nr: [506, 521] }; // a card in hand, and the wrist that holds it
    const thumbSVG = L => '<g class="ftb"><rect x="3" y="-18" width="17" height="8" rx="4" transform="rotate(-30 5 -12)" fill="' + L.skin + '" stroke="' + L.sd + '" stroke-width=".8"/></g>';
    function handSVG(L, cls) { // x runs along the forearm, from the wrist to the fingertips
      let f = '';
      [[-11, 17], [-5.4, 19.5], [.2, 18.5], [5.8, 14.5]].forEach(v => { f += '<rect class="fg" x="17" y="' + v[0] + '" width="' + v[1] + '" height="5.3" rx="2.65" fill="' + L.skin + '" stroke="' + L.sd + '" stroke-width=".7"/>'; });
      return '<g class="' + cls + '"><g transform="scale(1.4)">' + f + '<rect x="-1" y="-11.2" width="23" height="22.4" rx="8" fill="' + L.skin + '"/>' + thumbSVG(L) +
        '<rect x="-10" y="-11.5" width="11" height="23" rx="3.5" fill="' + (L.cuff || L.dark) + '"/></g></g>';
    }
    function armsSVG() {
      const far = c => '<g class="fa" fill="' + look(FAR).shirt + '"><path class="fua-f' + c + '"/><path class="ffa-f' + c + '"/>' + handSVG(look(FAR), 'fhand-f' + c) + '</g>';
      const near = c => '<g class="fa" fill="' + look(NEAR).shirt + '"><path class="fua-n' + c + '"/><path class="ffa-n' + c + '"/>' + handSVG(look(NEAR), 'fhand-n' + c) + '</g>';
      return '<svg viewBox="0 0 600 540" aria-hidden="true">' + far('l') + far('r') + near('l') + near('r') + '</svg>';
    }

    // ---------- the stage ----------
    let dlg, stage, el = {}, shots = [], film = null, hooks = {}, cur = 0, run = 0, paused = false, speed = 1, trail = [];
    const q = s => stage.querySelector(s);
    function make() {
      dlg = document.createElement('dialog'); dlg.id = 'film';
      dlg.innerHTML = '<div class="fbar"><span class="ft"></span><button class="fwho">👤</button><button class="fclose"></button></div>' +
        '<div class="fwrap"><div class="fstage">' +
        '<div class="fshot fscene"><div class="fwall"></div><div class="frig"><div class="fbody"></div><div class="fdesk"></div>' +
        '<div class="fbd"><div class="fbdin"><div class="fgrid"></div><div class="fpcs"></div></div></div><div class="ftray"></div><div class="frack" hidden></div><div class="fhands"></div><div class="fdeck"></div><div class="fdiscard" hidden></div>' +
        '<div class="ffloat" hidden></div><div class="farms"></div><div class="fban" hidden></div></div>' +
        '<div class="fstrip fs1"></div><div class="fstrip fs0"></div>' +
        '<div class="fcard" hidden><div class="card back fface"></div><div class="ffront"></div><div class="fstamp" hidden>✗</div></div>' +
        '<div class="frig fover"></div></div>' +
        '<div class="fshot ftitle"><div class="frow"></div><h2>Chess à la Carte</h2><div class="fsub"></div><p></p><div class="fvar"></div></div>' +
        '<div class="fshot fend"><h2></h2><p></p><div class="fbtns"><button class="pri fplay"></button><button class="fagain"></button><a class="fvid" target="_blank" rel="noopener"></a></div></div>' +
        '<div class="fcap" aria-live="polite"></div></div></div>' +
        '<div class="fbar"><button class="fprev">⏮</button><button class="fpp"></button><button class="fnext">⏭</button><div class="fprog"></div><button class="fspeed"></button></div>';
      document.body.appendChild(dlg);
      stage = dlg.querySelector('.fstage');
      for (const k of ['fscene', 'ftitle', 'fend', 'fbody', 'farms', 'fover', 'fdiscard', 'ffloat', 'ftray', 'frack', 'fhands', 'fs0', 'fs1', 'fbd', 'fbdin', 'fgrid', 'fpcs', 'fban', 'fcard', 'ffront', 'fstamp', 'fcap']) el[k] = q('.' + k);
      el.back = el.fcard.firstChild;
      const b = c => dlg.querySelector('.' + c);
      b('fclose').onclick = close;
      b('fwho').onclick = () => { ci = (ci + 1) % CAST.length; try { localStorage.setItem('chessalacarte-film-cast3', CAST[ci].id); } catch (e) { /* not kept */ } cast(); play(cur); };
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
      stage.addEventListener('click', e => { if (!e.target.closest('.fend, a')) toggle(); });
      window.addEventListener('resize', layout);
    }
    function labels() {
      const b = c => dlg.querySelector('.' + c), set = (c, text, label) => { const x = b(c); if (text !== null) x.textContent = text; x.setAttribute('aria-label', label); x.title = label; };
      dlg.querySelector('.ft').textContent = tr('Animated explanation') + ' — ' + tr(film.t);
      set('fclose', '✕ ' + tr('Close'), tr('Close the animated explanation')); set('fwho', null, tr('Change the player facing you'));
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
    const rig = () => portrait ? { x: -30, y: 110, s: 1 } : { x: 195, y: 0, s: .9 }; // must match --rx, --ry, --rs in film.css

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
    function place(e, s) { const c = cell(s, bflip); e.style.transform = 'translate(' + c[0] * 100 + '%,' + c[1] * 100 + '%)'; e.style.zIndex = c[1] + 1; }
    const sqc = s => { const c = cell(s, bflip); return [BD.x + (c[0] + .5) * BD.w / 8, BD.y + (c[1] + .5) * BD.h / 8 - 3]; }; // where a piece stands, in scene coordinates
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
        b.className = 'fstrip fs' + p + (active === p ? ' act' : '');
        b.innerHTML = '<span class="disc fdisc ' + (color ? 'b' : 'w') + '"></span><b>' + pn(p) + ' · ' + tr(CNAME[color]) + '</b>' +
          (active === p && pips ? '<span class="fpips">' + pips + '</span>' : '');
      }
    }
    // captured pieces stand beside the board, on the side of the player who took them; a +2 or +4 card takes them back from there
    const trayList = (st, p) => { const oc = st.wh === p ? 1 : 0, l = []; for (let t = 5; t >= 1; t--) for (let i = 0; i < st.pool[oc][t]; i++) l.push(t); return l; };
    const slot = (p, i) => [50 - 27 * Math.floor(i / 7), p === FAR ? 258 + 31 * (i % 7) : 482 - 31 * (i % 7)];
    function drawTrays(st) {
      let h = '';
      for (const p of [0, 1]) trayList(st, p).forEach((t, i) => { const q = slot(p, i); h += '<div class="ftp" style="transform:translate(' + (q[0] - 22) + 'px,' + (q[1] - 24) + 'px)">' + pcHTML(E.mk(st.wh === p ? 1 : 0, t)) + '</div>'; });
      el.ftray.innerHTML = h;
    }
    // hands of cards: hers stand on a rack, backs towards us; ours lie face up in front of us
    function handSlot(p, i, n) {
      if (p === FAR) { const st = Math.min(11, 84 / Math.max(1, n - 1)); return [383 + st * (i - (n - 1) / 2), 166]; }
      if (portrait) { const st = Math.min(48, 400 / Math.max(1, n - 1)); return [270 + st * (i - (n - 1) / 2), 566]; }
      return [465 + Math.min(34, 230 / Math.max(1, n - 1)) * i, 462];
    }
    const MINI = [.2, .15]; // size of a card of a hand, as a share of the large card
    function drawHands(st, skip) { // skip: { p, i }, a card that has just left the hand
      el.fhands.innerHTML = ''; el.frack.hidden = !st.hands; if (!st.hands) return;
      for (const p of [0, 1]) st.hands[p].forEach((c, i) => {
        if (skip && skip.p === p && skip.i === i) return;
        const d = document.createElement('div'), q = handSlot(p, i, st.hands[p].length), w = 200 * MINI[p], h = 288 * MINI[p];
        if (p === FAR) d.className = 'card back fmini ffar'; else paintCard(d, c, 'fmini ');
        d.style.left = q[0] - w / 2 + 'px'; d.style.top = q[1] - h / 2 + 'px'; el.fhands.appendChild(d);
      });
    }
    function pipsHTML(n, done, lost) {
      let h = '';
      for (let i = 0; i < n; i++) h += '<span class="fpip' + (i < done ? ' done' : i >= n - (lost || 0) ? ' x' : '') + '"></span>';
      return h;
    }
    const at = {}, hsOf = {}, pinned = {}; let holdKey = null;
    const rest = key => key[0] === 'f' ? (look(FAR).chin ? (key[1] === 'r' ? [277, 129] : [223, 129]) : (key[1] === 'r' ? [297, 207] : [203, 207])) : [nsh(key[1])[0] - (key[1] === 'r' ? 30 : -30), portrait ? 940 : 740]; // the far hands lie on the table, the near ones are out of sight
    const capsule = (a, b, ra, rb) => { // a limb: wider at one end than at the other, round at both
      const dx = b[0] - a[0], dy = b[1] - a[1], n = Math.hypot(dx, dy) || 1, nx = -dy / n, ny = dx / n, P = (c, r, k) => (c[0] + k * nx * r).toFixed(1) + ' ' + (c[1] + k * ny * r).toFixed(1);
      return 'M' + P(a, ra, 1) + 'L' + P(b, rb, 1) + 'A' + rb.toFixed(1) + ' ' + rb.toFixed(1) + ' 0 0 0 ' + P(b, rb, -1) + 'L' + P(a, ra, -1) + 'A' + ra.toFixed(1) + ' ' + ra.toFixed(1) + ' 0 0 0 ' + P(a, ra, 1) + 'Z';
    };
    // the far player leans over the table when a hand has far to go: the body comes closer (larger, lower) and the shoulders with it
    const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
    function poseOf(hl, hr) { // ln: how far she leans (0 to 1); tw: how much the shoulders turn towards the reaching hand, in degrees
      const dl = dist(hl, SHF.l), dr = dist(hr, SHF.r), ln = Math.max(0, Math.min(1, (Math.max(dl, dr) - 125) / 150)), h = dl > dr ? hl : hr;
      return { ln, tw: 5 * ln * Math.max(-1, Math.min(1, (h[0] - 250) / 150)) };
    }
    const bodyPt = (B, P) => { const k = bodyK(P.ln), a = P.tw * Math.PI / 180, x = k * (B[0] - 250), y = k * (B[1] - 196.6); return [250 + x * Math.cos(a) - y * Math.sin(a), 196.6 + x * Math.sin(a) + y * Math.cos(a) + bodyY(P.ln)]; }; // a point of the body, once she has leant and turned
    let br = 0, hrT = 0, hrNow = 0, hyT = 0, hyNow = 0, hyL = 0, ticking = false; // breathing, and the head that turns towards what the eyes look at
    const bodyK = ln => 1 + .2 * ln, bodyY = ln => 28 * ln;
    const nsh = side => [side === 'r' ? 520 : 190, portrait ? 800 : 640]; // shoulders of the near player, below the picture
    function solve(key, h, pin) { // shoulder, elbow and hand of one arm, for a wrist at h
      const far = key[0] === 'f', side = key[1], out = side === 'r' ? 1 : -1;
      let S, k = 1, L1, L2;
      if (far) { const P = key === 'fl' ? poseOf(h, at.fr) : poseOf(at.fl, h); k = bodyK(P.ln); S = bodyPt(SHF[side], P); L1 = 76 * k; L2 = 70 * k; }
      else { const N = nsh(side), t = Math.max(0, Math.min(.45, 1 - 340 / (dist(N, h) || 1))); S = mix(N, h, t); L1 = 170; L2 = 190; } // the near shoulder comes forward too
      const d0 = dist(S, h), f = Math.max(1, d0 / ((L1 + L2) * .97)); L1 *= f; L2 *= f; // what is left to cover is an arm stretched towards the viewer, which looks longer
      const d = Math.max(Math.abs(L1 - L2) + 2, Math.min(L1 + L2 - 1, d0)), base = Math.atan2(h[1] - S[1], h[0] - S[0]), bend = Math.acos(Math.max(-1, Math.min(1, (L1 * L1 + d * d - L2 * L2) / (2 * L1 * d))));
      const e1 = [S[0] + L1 * Math.cos(base + bend), S[1] + L1 * Math.sin(base + bend)], e2 = [S[0] + L1 * Math.cos(base - bend), S[1] + L1 * Math.sin(base - bend)];
      let El = out * e1[0] + .6 * e1[1] > out * e2[0] + .6 * e2[1] ? e1 : e2;
      if (far && look(FAR).chin) { const w = pin ? 1 : Math.max(0, 1 - dist(h, rest(key)) / 70); if (w) El = mix(El, [S[0] + out * 32 * k, S[1] + 60 * k], w); } // chin on the hands: the elbows are on the table, wide apart
      const hs = far ? k * (1 + .45 * (f - 1)) : 1, n = dist(El, h) || 1; // the elbow points outwards and down
      return { S, El, k, f, hs, len: far ? 26 * hs + 2 : 54, dir: [(h[0] - El[0]) / n, (h[1] - El[1]) / n] };
    }
    function drawArm(key) {
      const far = key[0] === 'f', side = key[1], P0 = far && pinned[key] ? poseOf(at.fl, at.fr) : null;
      const h = !(P0 && P0.ln) ? at[key] : look(FAR).chin ? bodyPt(at[key], P0) : [250 + (at[key][0] - 250) * (1 + .5 * P0.ln), at[key][1] + 10 * P0.ln], r = solve(key, h, pinned[key]), // a hand under the chin follows the body when she leans
        q = c => el.farms.querySelector(c + key), g = r.k * (1 + .25 * (r.f - 1));
      q('.fua-').setAttribute('d', far ? capsule(r.S, r.El, 13 * r.k, 11 * g) : capsule(r.S, r.El, 38, 29));
      q('.ffa-').setAttribute('d', far ? capsule(r.El, h, 11 * g, 8.2 * r.hs) : capsule(r.El, h, 29, 16.5));
      const ang = Math.atan2(r.dir[1], r.dir[0]), flip = Math.sin(ang) * (side === 'l' ? 1 : -1) + .6 * Math.cos(ang) >= 0 ? 1 : -1, sc = far ? .52 * r.hs : 1; // the thumb points inwards, or up
      const tf = 'translate(' + h[0].toFixed(1) + ' ' + h[1].toFixed(1) + ') rotate(' + (ang * 180 / Math.PI).toFixed(1) + ') scale(' + sc.toFixed(3) + ' ' + (sc * flip).toFixed(3) + ')';
      q('.fhand-').setAttribute('transform', tf);
      if (holdKey === key) el.fover.querySelector('g').setAttribute('transform', tf);
    }
    function farPose() { // body and both arms of the far player, from where her two wrists are
      const P = poseOf(at.fl, at.fr);
      el.fbody.firstChild.style.transform = 'translateY(' + bodyY(P.ln).toFixed(2) + 'px) rotate(' + P.tw.toFixed(2) + 'deg) scale(' + bodyK(P.ln).toFixed(4) + ')';
      hyL = 5 * P.ln; // and the head bows over the board
      drawArm('fl'); drawArm('fr');
    }
    function limb(key, h) { at[key] = h; pinned[key] = key[0] === 'f' && dist(h, rest(key)) < .5; if (key[0] === 'f') farPose(); else drawArm(key); } // key: f or n (far, near) then l or r (side of the screen); h is the wrist
    function grip(key, P) { // the wrist that puts the fingertips of this hand on P
      let h = [P[0], P[1] + (key[0] === 'f' ? -30 : 54)];
      for (let i = 0; i < 8; i++) { const r = solve(key, h); h = mix(h, [P[0] - r.dir[0] * r.len, P[1] - r.dir[1] * r.len], .6); }
      return h;
    }
    function tip(key) { const h = at[key], r = solve(key, h); return [h[0] + r.dir[0] * r.len, h[1] + r.dir[1] * r.len]; } // and back: where the fingertips are
    const grab = (key, on) => el.farms.querySelector('.fhand-' + key).classList.toggle('grab', on); // fingers curled round a piece
    function tick() { // she is never quite still: she breathes, and her head follows her eyes
      if (!dlg.open) { ticking = false; return; }
      if (!paused && el.fbody.firstChild) {
        br = .9 * Math.sin(performance.now() / 1100); hrNow += (hrT - hrNow) * .09; hyNow += (hyT + hyL - hyNow) * .09;
        el.fbody.firstChild.style.setProperty('--hr', hrNow.toFixed(2) + 'deg'); el.fbody.firstChild.style.setProperty('--br', (br + hyNow).toFixed(2) + 'px'); // only the head: shoulders and arms stay still
      }
      requestAnimationFrame(tick);
    }
    function discard(c, rot) { el.fdiscard.hidden = !c; if (c) { paintCard(el.fdiscard, c, 'fdiscard '); el.fdiscard.style.transform = 'rotate(' + (rot || 0) + 'deg)'; } } // the last card played lies face up in front of the pile
    function thumb(key) { // the thumb of the hand that holds the card is drawn again in front of the card
      holdKey = key; el.fover.style.visibility = key ? 'visible' : 'hidden';
      if (key) { el.fover.innerHTML = '<svg viewBox="0 0 600 540" aria-hidden="true"><g><g transform="scale(1.4)">' + thumbSVG(look(key[0] === 'f' ? FAR : NEAR)) + '</g></g></svg>'; limb(key, at[key]); }
    }
    function cast() { // the far player and the four arms
      stage.style.setProperty('--wall', look(FAR).wall);
      el.fbody.innerHTML = look(FAR).body(look(FAR)); el.farms.innerHTML = armsSVG();
      for (const k of ['fl', 'fr', 'nl', 'nr']) at[k] = rest(k);
    }
    function relax() { thumb(null); hrT = 0; hyT = 0; for (const k of ['fl', 'fr', 'nl', 'nr']) { limb(k, rest(k)); grab(k, false); } el.fcard.hidden = true; el.ffloat.hidden = true; }
    const big = () => { const R = rig(), b = portrait ? [270, 500, 1] : [812, 215, .9]; return { x: (b[0] - R.x) / R.s, y: (b[1] - R.y) / R.s, s: b[2] / R.s }; }; // the card shown large: beside the scene, or over the board on a narrow screen
    function card(c) { // c: centre x, y in rig coordinates, scale s, horizontal and vertical squeeze, rotation, opacity
      const R = rig();
      el.fcard.style.transform = 'translate(' + (R.x + R.s * c.x - 100) + 'px,' + (R.y + R.s * c.y - 144) + 'px)' + (c.sx === undefined ? '' : ' perspective(420px)') + ' rotate(' + (c.r || 0) + 'deg)' + (c.sx === undefined ? '' : ' rotateY(' + (Math.acos(Math.max(0, Math.min(1, c.sx))) * 180 / Math.PI * (c.back ? -1 : 1)).toFixed(1) + 'deg)') + ' scale(' + R.s * c.s + ',' + R.s * c.s * (c.sy === undefined ? 1 : c.sy) + ')'; // sx: the card seen edge-on (0) to face-on (1) while it is turned over
      el.fcard.style.opacity = c.o === undefined ? 1 : c.o;
    }
    function cardText(k) {
      if (k === '0') return tr('0: no move');
      if (E.isNumber(k)) return k === '1' ? tr('1: one move') : tr('{0}: {0} moves in a row', k);
      return tr({ wild: 'Wild: the player chooses what it becomes', skip: 'Skip: the turn is lost', reverse: 'Reverse: the two players swap colours', '+2': '+2: up to 2 captured pieces come back', '+4': '+4: up to 4 captured pieces come back' }[k] || k);
    }
    function resultText(r) { return r.winner === null ? tr('Draw — {0}', tr(WHY[r.reason])) : tr('P{0} wins — {1}', r.winner, tr(WHY[r.reason])); }

    // ---------- the scenes ----------
    function show(i, follows) { // follows: the film arrives here from the previous scene, so the player and the board are already on screen
      cur = i; const s = shots[i];
      el.fscene.classList.toggle('on', s.kind !== 'title'); el.ftitle.classList.toggle('on', s.kind === 'title'); el.fend.classList.toggle('on', s.kind === 'end');
      el.fban.hidden = true; cap('');
      dlg.querySelectorAll('.fprog button').forEach((b, j) => { b.className = j < i ? 'done' : j === i ? 'cur' : ''; });
      if (s.kind === 'turn') {
        if (!follows) { relax(); let c = s.state.top; for (let j = i - 1; j > 0 && !c; j--) if (shots[j].ev.k) c = { k: shots[j].ev.k, c: shots[j].ev.col }; discard(c); }
        el.fstamp.hidden = true; trail = []; el.fbdin.style.setProperty('--rot', '0deg'); el.fbdin.style.setProperty('--sc', '1'); el.fbd.classList.remove('turning');
        drawBoard(s.state); drawTrays(s.state); drawHands(s.state); drawStrips(s.state, s.p);
      } else if (s.kind === 'title') {
        const row = q('.ftitle .frow'); row.innerHTML = '';
        for (const k of ['3', 'reverse', '+2', 'skip', '1']) { const c = document.createElement('div'); paintCard(c, { k, c: -2 }, ''); row.appendChild(c); }
        q('.ftitle .fsub').textContent = tr(film.t); const lead = q('.ftitle p'); lead.textContent = tr(film.lead) + ' ';
        const ch = q('.ftitle .fvar'); ch.innerHTML = ''; el.ftitle.classList.toggle('many', !!film.choices && film.choices.length > 5);
        if (film.choices) { // a game with chosen rules: the choices that differ from the original game are recalled first
          const h = document.createElement('div'); h.className = 'fchh'; h.textContent = film.choices.length ? tr('What differs from the original game:') : tr('These are the rules of the original game (the video).'); ch.appendChild(h);
          const ul = document.createElement('ul'); for (const [k, v] of film.choices) { const li = document.createElement('li'), b = document.createElement('b'); b.textContent = k; li.append(b, ' ' + v); ul.appendChild(li); } if (film.choices.length) ch.appendChild(ul);
        }
        if (film.video) { const v = document.createElement('a'); v.href = film.video; v.target = '_blank'; v.rel = 'noopener'; v.textContent = film.video.replace(/^https?:\/\/(www\.)?/, ''); lead.appendChild(v); }
      } else {
        q('.fend h2').textContent = s.result ? resultText(s.result) : tr('To be continued…');
        q('.fend p').textContent = tr(film.outro || '');
        q('.fplay').textContent = tr('Play a game'); q('.fagain').textContent = '↺ ' + tr('Watch again');
        const v = q('.fvid'); v.hidden = !film.video; if (film.video) { v.href = film.video; v.textContent = tr('Watch the video ↗'); }
      }
    }
    const mix = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t)];
    const reach = (key, to, ms, arc) => { const from = at[key]; return tween(ms, t => { const e = ease(t), h = mix(from, to, e); if (arc) h[1] -= arc * Math.sin(Math.PI * e); limb(key, h); }); }; // arc: the hand rises on the way
    async function playTurn(s) {
      const ev = s.ev, name = who(s.p, s.color), far = s.p === FAR, K = far ? 'f' : 'n', inHand = ev.hi !== undefined, mini = MINI[s.p];
      const hold = K + 'r', act = hold; // one hand takes the card, lays it down and plays
      const body = el.fbody.firstChild, mood = m => { body.dataset.mood = m; }, look = (x, y) => { body.style.setProperty('--px', x + 'px'); body.style.setProperty('--py', y + 'px'); hrT = x * 1.7; hyT = y * .7; };
      mood('neutral'); body.classList.remove('shake', 'nod'); void body.offsetWidth;
      let count = s.state.hands ? s.state.hands[s.p].length : 0; // cards of this player on screen
      const fromPile = async () => { // one card from the pile to the hand
        look(3, 2); await reach(hold, grip(hold, PILE), 520, far ? 16 : 0);
        const to = handSlot(s.p, count, count + 1), W0 = at[hold], W1 = grip(hold, to); count++;
        el.back.hidden = false; el.ffront.hidden = true; el.fcard.hidden = false;
        await tween(520, t => { const e = ease(t); limb(hold, mix(W0, W1, e)); card({ x: lerp(PILE[0], to[0], e), y: lerp(PILE[1] - 5, to[1], e), s: lerp(FLAT.s, mini, e), sy: lerp(FLAT.sy, 1, e) }); });
        el.fcard.hidden = true;
      };
      if (ev.e === 'take') { // matching rule: nothing to play, or nothing wanted
        cap(tr(ev.pass ? '{0} does not play a card: draws one and passes' : '{0} is in check with no card that answers it: draws one', name));
        await sleep(500); await fromPile(); drawHands(ev.after); look(0, 0);
        await reach(hold, rest(hold), 340); await sleep(1500); return;
      }
      if (ev.e === 'mulligan') {
        cap(tr('In check with no card that answers it: {0} replaces the whole hand', name));
        await sleep(900); drawHands(ev.after); await sleep(2000); return;
      }
      if (ev.e === 'nocard') {
        cap(tr('{0} plays without a card: one classical move', name));
        await sleep(400); if (far) body.classList.add('shake'); await sleep(1700);
      } else {
        const O = inHand ? handSlot(s.p, ev.hi, count) : [PILE[0], PILE[1] - 5], o = inHand ? { s: mini, sy: 1 } : FLAT, faceUp = inHand && !far; // where the card comes from
        const held = inHand && !far ? { x: O[0], y: O[1] - 62, s: .4, r: -3 } : HELD[hold], HW = inHand && !far ? [held.x - 6, held.y + 85] : HOLD[hold];
        cap(tr(inHand ? '{0} plays a card from the hand' : '{0} draws a card', name));
        await sleep(450); look(3, 2);
        const DW = grip(hold, inHand ? [O[0], O[1] + (far ? -14 : 20)] : PILE);
        await reach(hold, DW, 560, far ? 16 : 0);
        el.back.hidden = faceUp; el.ffront.hidden = !faceUp; if (faceUp) paintCard(el.ffront, { k: ev.k, c: ev.col }, 'fface ');
        card({ x: O[0], y: O[1], s: o.s, sy: o.sy }); el.fcard.hidden = false;
        if (inHand) { drawHands(s.state, { p: s.p, i: ev.hi }); count--; }
        await sleep(140);
        await tween(inHand ? 520 : 700, t => {
          const e = ease(t), bow = (far && !inHand ? 18 : 0) * Math.sin(Math.PI * e); limb(hold, [lerp(DW[0], HW[0], e) + bow, lerp(DW[1], HW[1], e)]);
          card({ x: lerp(O[0], held.x, e) + bow, y: lerp(O[1], held.y, e), s: lerp(o.s, held.s, e), sy: lerp(o.sy, 1, e), r: lerp(0, held.r, e) });
        });
        thumb(hold);
        const kk = () => ev.as || ev.k, bad = () => ev.isVoid || kk() === 'skip' || kk() === '0';
        const react = () => { // she reacts to her own card, and to ours
          if (far) { mood(bad() ? 'sad' : ev.k === 'reverse' ? 'wow' : ev.k === '1' ? 'neutral' : 'happy'); if (bad()) body.classList.add('shake'); else if (ev.n > 1) body.classList.add('nod'); }
          else mood(bad() ? 'happy' : ev.n ? 'neutral' : 'wow');
        };
        const turnOver = async k => { // the card is turned over, on the spot
          const c = { x: held.x, y: held.y, s: held.s, r: held.r }, big = !holdKey; if (big) Object.assign(c, B, { r: 0 });
          await tween(170, t => card(Object.assign({}, c, { sx: 1 - t })));
          paintCard(el.ffront, { k, c: k === ev.k ? ev.col : -2 }, 'fface '); el.back.hidden = true; el.ffront.hidden = false;
          await tween(170, t => card(Object.assign({}, c, { sx: t })));
        };
        let B = null;
        if (faceUp) { await sleep(250); look(2.5, 3); react(); }
        else {
          if (far) { look(3.5, -1.5); await sleep(inHand ? 250 : 650); react(); await sleep(inHand ? 250 : 500); } else await sleep(300); // she sees her card before we do
          await turnOver(ev.k);
          if (far) look(0, 0); else { look(2.5, 3); react(); }
        }
        await sleep(380);
        look(0, 0); thumb(null); cap(cardText(ev.k));
        B = big();
        await tween(420, t => { const e = ease(t); card({ x: lerp(held.x, B.x, e), y: lerp(held.y, B.y, e), s: lerp(held.s, B.s, e), r: lerp(held.r, 0, e) }); });
        await sleep(1700);
        if (ev.as) { await turnOver(ev.as); cap(cardText(ev.as)); react(); await sleep(1700); } // a Wild card becomes the card that was chosen
        if (ev.isVoid) { el.fstamp.hidden = false; cap(tr('In check: this card cannot answer it. It is void, draw again.')); await sleep(2000); }
        await tween(380, t => { const e = ease(t); card({ x: lerp(B.x, held.x, e), y: lerp(B.y, held.y, e), s: lerp(B.s, held.s, e), r: lerp(0, held.r, e) }); });
        thumb(hold);
        if (kk() === 'skip' || kk() === '0') { cap(tr('{0} does not play this turn', name)); await sleep(1300); }
        else await sleep(250);
        thumb(null); // the card is laid face up in front of the pile, on top of the previous one: the hand is free to play
        const down = grip(hold, DISC), skew = (ev.k.charCodeAt(0) * 7 + cur * 5) % 13 - 6; // never laid quite straight
        await tween(460, t => { const e = ease(t); limb(hold, mix(HW, down, e)); card({ x: lerp(held.x, DISC[0], e), y: lerp(held.y, DISC[1], e) - 14 * Math.sin(Math.PI * e), s: lerp(held.s, FLAT.s, e), sy: lerp(1, FLAT.sy, e), r: lerp(held.r, skew, e) }); });
        discard({ k: ev.k, c: ev.col }, skew); el.fcard.hidden = true;
        if (!s.events.some(x => x.e === 'move' || x.e === 'drop')) await reach(hold, rest(hold), 340);
      }
      // the card is played on the board
      let done = 0;
      const strips = (st, lost) => drawStrips(st, s.p, ev.n ? pipsHTML(ev.n, done, lost) : '');
      const carry = (to, ms) => { const from = at[act]; return tween(ms, u => { const e = ease(u), h = mix(from, to, e); h[1] -= 10 * Math.sin(Math.PI * e); limb(act, h); const q = tip(act); el.ffloat.style.transform = 'translate(' + (q[0] - 22) + 'px,' + (q[1] - 24) + 'px)'; }); }; // a piece in the hand, off the board
      const letGo = () => reach(act, mix(at[act], rest(act), far ? .85 : .6), 340);
      if (s.events.length) strips(s.state);
      for (const x of s.events) {
        if (x.e === 'move') {
          cap(tr('{0}: move {1} of {2}', name, x.i, x.n) + ' — ' + sanL(x.san));
          const st = x.before, m = pcs.get(x.from), t = E.typeOf(st.b[x.from]), P1 = sqc(x.from), P2 = sqc(x.to), c1 = cell(x.from, bflip), c2 = cell(x.to, bflip);
          let vsq = st.b[x.to] ? x.to : -1;
          if (vsq < 0 && t === 1 && (x.from & 7) !== (x.to & 7)) vsq = (x.to & 7) + 8 * (x.from >> 3); // en passant
          const victim = vsq >= 0 ? pcs.get(vsq) : null, vp = vsq >= 0 ? st.b[vsq] : 0;
          look(P1[0] > 250 ? 2 : -2, 3.5); if (far) mood('think'); // tongue out: she concentrates
          await reach(act, grip(act, P1), 460, far ? 12 : 0);
          grab(act, true); await sleep(110); m.classList.add('mv'); await sleep(90);
          if (t === 6 && Math.abs(x.to - x.from) === 2) { const k = x.to > x.from; place(pcs.get(k ? x.from + 3 : x.from - 4), k ? x.from + 1 : x.from - 1); }
          await tween(540, u => {
            const e = ease(u), up = 15 * Math.sin(Math.PI * e), P = mix(P1, P2, e); P[1] -= up; limb(act, grip(act, P)); // carried in a slight arc
            m.style.transform = 'translate(' + lerp(c1[0], c2[0], e) * 100 + '%,' + (lerp(c1[1], c2[1], e) * 100 - up / .3225) + '%)';
            if (victim && u > .75) victim.classList.add('gone');
          });
          await sleep(120);
          trail = [x.from, x.to]; drawBoard(x.after); pcs.get(x.to).classList.add('land'); done++; strips(x.after, x.lost);
          const tl = trayList(x.after, s.p);
          if (vp && tl.length > trayList(st, s.p).length) { // the captured piece is taken off the board and stood beside it
            el.ffloat.innerHTML = pcHTML(vp); el.ffloat.hidden = false; look(-3, 3);
            await carry(grip(act, slot(s.p, tl.lastIndexOf(E.typeOf(vp)))), 560);
            el.ffloat.hidden = true; drawTrays(x.after);
          }
          grab(act, false); await letGo();
          await sleep(520);
          if (x.lost) { cap(tr(x.lost > 1 ? 'Check! The series stops here: {0} moves are lost' : 'Check! The series stops here: {0} move is lost', x.lost)); await sleep(1900); }
        } else if (x.e === 'drop') { // the piece is taken back from the other side of the board
          cap(tr('{0} puts a captured piece back', name) + ' — ' + sanL(x.san));
          const pc = x.after.b[x.sq], i = trayList(x.before, 1 - s.p).lastIndexOf(E.typeOf(pc));
          look(far ? -3 : -3, far ? 3.5 : 1.5);
          await reach(act, i < 0 ? rest(act) : grip(act, slot(1 - s.p, i)), 620, far ? 12 : 0);
          grab(act, true); await sleep(160);
          drawTrays(x.after); el.ffloat.innerHTML = pcHTML(pc); el.ffloat.hidden = false;
          look(0, 3.5);
          await carry(grip(act, sqc(x.sq)), 760);
          el.ffloat.hidden = true; trail = [x.sq]; drawBoard(x.after); pcs.get(x.sq).classList.add('land'); strips(x.after); grab(act, false);
          await sleep(200); await letGo();
          await sleep(650);
        } else if (x.e === 'stop') { cap(tr('{0} stops here', name)); await sleep(1500); }
        else if (x.e === 'reverse') {
          cap(tr('Reverse: the two players swap colours')); look(0, 3.5); await sleep(700);
          el.fbd.classList.add('turning');
          let swapped = false;
          await tween(1300, t => {
            el.fbdin.style.setProperty('--rot', 180 * ease(t) + 'deg'); el.fbdin.style.setProperty('--sc', String(1 - .22 * Math.sin(Math.PI * t))); // shrinks while turning, to stay clear of the pile
            if (t > .5 && !swapped) { swapped = true; drawStrips(x.after, -1); drawTrays(x.after); for (const d of stage.querySelectorAll('.fdisc')) d.classList.add('swap'); }
          });
          el.fbdin.style.setProperty('--rot', '0deg'); el.fbdin.style.setProperty('--sc', '1'); el.fbd.classList.remove('turning'); drawBoard(x.after);
          cap(tr('{0} now plays White, {1} plays Black', pn(x.after.wh), pn(1 - x.after.wh)));
          await sleep(2300);
        } else if (x.e === 'result') {
          mood(x.winner === null ? 'neutral' : x.winner === FAR ? 'happy' : 'sad'); look(0, 0); if (x.winner === FAR) { body.classList.remove('nod'); void body.offsetWidth; body.classList.add('nod'); }
          drawStrips(x.after, x.winner === null ? -1 : x.winner);
          await reach(act, rest(act), 380);
          el.fban.textContent = resultText(x); el.fban.hidden = false; cap('');
          await sleep(2800); return;
        }
      }
      look(0, 0); if (far && body.dataset.mood === 'think') mood('neutral');
      const more = s.end.hands ? s.end.hands[s.p].length - count : 0; // refill policy: back to a full hand; matching rule: the card that comes with a card-less move
      if (more > 0) {
        cap(film.cfg && film.cfg.handPolicy === 'uno' ? tr('{0} draws a card', name) : tr('{0} draws back to {1} cards', name, s.end.hands[s.p].length));
        for (let i = 0; i < more; i++) await fromPile();
        look(0, 0);
      }
      if (s.end.hands) drawHands(s.end);
      await reach(act, rest(act), 320); await sleep(more > 0 ? 900 : 250);
    }
    function playShot(s) { return s.kind === 'turn' ? playTurn(s) : s.kind === 'title' ? sleep(6000 + 1500 * (film.choices ? film.choices.length : 0)) : Promise.resolve(); }
    function play(i) {
      ++run; paused = false; labels();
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
      cast();
      const prog = dlg.querySelector('.fprog'); prog.innerHTML = '';
      shots.forEach((s, i) => { const b = document.createElement('button'); b.setAttribute('aria-label', tr('Scene {0}', i + 1)); b.onclick = () => play(i); prog.appendChild(b); });
      if (!dlg.open) dlg.showModal();
      layout(); play(0); if (!ticking) { ticking = true; requestAnimationFrame(tick); } dlg.querySelector('.fpp').focus();
    }
    return { open, close, build, get state() { return { cur, n: shots.length, paused, kind: shots[cur] && shots[cur].kind }; }, goto: i => play(i), pause: () => { paused = true; labels(); } };
  };
})(typeof self !== 'undefined' ? self : this);
