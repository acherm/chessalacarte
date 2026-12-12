// The board, card piles, players and hands share one 3D space in metres.
async function createClub(art, actions) {
  const T = Stage3D, R = ChessReel, E = ChessALaCarte;
  const { ramp, mix, paper, gold, text } = R, pi = Math.PI;
  const v = (x, y, z) => new T.Vector3(x, y, z);
  const scene = new T.Scene(), camera = new T.PerspectiveCamera(42, 1, .02, 6);
  const renderer = new T.WebGLRenderer({ antialias: true, alpha: false });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFSoftShadowMap;
  const model = await new T.GLTFLoader().parseAsync(Uint8Array.from(atob('__MODEL__'), x => x.charCodeAt(0)).buffer, '');
  const actors = [chessActor(T, model.scene, false, model.animations), chessActor(T, T.clone(model.scene), true)];
  for (const actor of actors) scene.add(actor.rig);
  const mat = (color, roughness = .58, metalness = 0) => new T.MeshStandardMaterial({ color, roughness, metalness });
  function mesh(parent, geo, material, x = 0, y = 0, z = 0) {
    const item = new T.Mesh(geo, material);
    item.position.set(x, y, z); item.castShadow = item.receiveShadow = true;
    parent.add(item); return item;
  }
  function box(parent, width, height, depth, material, x, y, z) {
    return mesh(parent, new T.BoxGeometry(width, height, depth), material, x, y, z);
  }
  function map(image) {
    const t = new T.CanvasTexture(image);
    t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4;
    return t;
  }
  function plane(parent, width, height, material, x, y, z) {
    const m = mesh(parent, new T.PlaneGeometry(width, height), material, x, y, z);
    m.rotation.x = -pi / 2; m.castShadow = false; return m;
  }
  const frameBay = await terrace(T, scene, E, { mat, mesh, box, plane, map });
  const bronze = mat(0xe4aa67, .24, .45), walnut = mat(0x5e341f, .29);
  const board = new T.Group(); scene.add(board);
  const unit = .046, top = .019, width = unit * 8.8;
  box(board, width, top, width, walnut, 0, top / 2, 0);
  box(board, width + .0007, .0017, width + .0007, bronze, 0, .005, 0);
  const veneer = mat(0xfff9f1, .43); veneer.map = map(art.board);
  plane(board, width, width, veneer, 0, top + .0001, 0);
  const square = n => v((3.5 - (n & 7)) * unit, top, ((n >> 3) - 3.5) * unit);
  const reserve = pc => pc === E.BI ? v(.228, 0, -.113) : pc === E.Q ? v(-.233, 0, -.014) : v(.24, 0, .12);
  function marker(color) {
    return plane(board, unit, unit, new T.MeshBasicMaterial({ color, transparent: true, depthWrite: false }), 0, top + .00032, 0);
  }
  const highlights = [marker(0xffde55), marker(0xffd333), marker(0xe32e2e)];
  // The bishop returned on +2 guards the queen on f7.
  const trail = Array.from({length:7},(_,i) => {
    const p = square(E.sqOf('d5')).lerp(square(E.sqOf('f7')),.19+.1*i);
    const dot = mesh(board,new T.SphereGeometry(.0031,12,8),new T.MeshBasicMaterial({color:0xffe399}),p.x,top+.001,p.z);
    dot.castShadow = false;
    return dot;
  });
  // Turned boxwood and ebonised pieces. All profiles use the square as one unit.
  const heights = [0, .81, 1.11, 1.21, .94, 1.34, 1.51];
  const grip = p => unit * (heights[E.typeOf(p)] - .135);
  function geometry(id) {
    const parts = [];
    const base = [[0,0],[.315,0],[.345,.028],[.348,.065],[.314,.086],[.335,.125],[.32,.163],[.24,.207],[.205,.235],[.242,.251],[.24,.271],[.19,.281]];
    const lathe = points => parts.push(new T.LatheGeometry(points.map(([r,y]) => new T.Vector2(r,y)), 32).toNonIndexed());
    const ball = (x,y,z,r) => parts.push(new T.SphereGeometry(r,16,12).translate(x,y,z).toNonIndexed());
    const block = (w,h,d,x,y,z,angle=0) => parts.push(new T.BoxGeometry(w,h,d).translate(x,y,z).rotateY(angle).toNonIndexed());
    if (id === E.R) {
      lathe([...base,[.196,.59],[.263,.69],[.265,.72],[.245,.75],[.255,.78],[.255,.835],[0,.835]]);
      for (let i = 0; i < 6; i++) block(.14,.11,.094,0,.876,.209,i*pi/3);
    } else if (id === E.N) {
      lathe([...base,[.263,.32],[.218,.362],[0,.362]]);
      const shape = new T.Shape();
      shape.moveTo(-.22,.33); shape.quadraticCurveTo(-.31,.91,-.028,1.005);
      shape.lineTo(.027,1.084); shape.lineTo(.063,.963); shape.lineTo(.151,.906);
      shape.lineTo(.322,.687); shape.lineTo(.266,.596); shape.lineTo(.11,.643); shape.lineTo(.026,.711);
      shape.quadraticCurveTo(.075,.53,.213,.36); shape.closePath();
      parts.push(new T.ExtrudeGeometry(shape, { depth: .145, bevelSize: .027, bevelThickness: .035, bevelSegments: 3 }).translate(0,0,-.072));
      for (const z of [-.11,.11]) ball(.09,.85,z,.031);
    } else {
      const h = id === E.P ? .485 : id === E.BI ? .74 : .85;
      lathe([...base,[.161,.32],[.118,h-.096],[.134,h-.06],[.184,h-.04],[.20,h-.018],[.196,h+.01],[.148,h+.04],[.144,h+.06],[0,h+.062]]);
      if (id === E.P) ball(0,.655,0,.16);
      if (id === E.BI) {
        lathe([[0,.77],[.105,.785],[.159,.855],[.17,.927],[.139,1.009],[.034,1.146],[0,1.164]]);
        ball(0,1.17,0,.045);
      }
      if (id === E.Q) {
        lathe([[0,.88],[.107,.88],[.165,1.03],[.231,1.191],[.155,1.16],[0,1.19]]);
        for (let i=0;i<8;i++) ball(.201*Math.sin(pi*i/4),1.2,.201*Math.cos(pi*i/4),.042);
        ball(0,1.235,0,.101);
      }
      if (id === E.K) {
        lathe([[0,.88],[.139,.88],[.178,.998],[.217,1.114],[.235,1.151],[.22,1.186],[.11,1.23],[0,1.24]]);
        block(.066,.306,.06,0,1.35,0); block(.221,.067,.061,0,1.391,0);
      }
    }
    const geo = T.mergeGeometries(parts), scale = id === E.P ? .846 : 1;
    return geo.scale(unit * scale, unit, unit * scale);
  }
  const geometryByType = [null,...[1,2,3,4,5,6].map(geometry)];
  const colors = [mat(0xf6cb8d,.3), mat(0x221b1d,.275)];
  const pieceSet = [];
  const contact = new T.MeshBasicMaterial({ map: map(art.shade), transparent: true, depthWrite: false, opacity: .79 });
  for (const x of [-.114, .114]) {
    const shadow = plane(scene, .35, .154, contact.clone(), x, .0003, -.279);
    shadow.material.opacity = .53;
  }
  plane(scene, .107, .143, contact.clone(), .317, .0003, -.057);
  const createPiece = pc => {
    const m = mesh(board, geometryByType[E.typeOf(pc)], colors[E.colorOf(pc)]);
    const shadow = plane(board, unit * 1.12, unit * 1.12, contact.clone(), 0, top+.00052, 0);
    const piece = { m, shadow, pc }; pieceSet.push(piece); return piece;
  };
  const squares = Array.from(actions[0].before, pc => pc && createPiece(pc));
  const captured = new Map(), paths = [];
  for (const [i, a] of actions.entries()) {
    const piece = a.from === null ? captured.get(a.piece) : squares[a.from];
    if (a.victim) captured.set(a.victim, squares[a.to]);
    paths.push({ ...a, piece, victim: squares[a.to], i });
    if (a.from !== null) squares[a.from] = 0;
    squares[a.to] = piece;
  }
  const opening = Array.from(actions[0].before.keys()).filter(n => actions[0].before[n]).map(square);
  const deck = v(.317, .019, -.057), discard = v(.317, .001, .05);
  box(scene,.055,.018,.079,mat(0xf8e8d5),deck.x,.009,deck.z);
  const cardMat = key => {
    const m = mat(0xffffff,.53); m.map = map(art.deck[key]);
    m.map.repeat.set(.909,.90); m.map.offset.set(.0455,.05);
    m.alphaTest=.65; return m;
  };
  const back = cardMat('back');
  plane(scene,.055,.079,back,deck.x,.0185,deck.z);
  const deckCards = R.turns.map(turn => {
    const group = new T.Group(); scene.add(group);
    mesh(group, new T.PlaneGeometry(.055,.079),cardMat(turn.k));
    const reverse = mesh(group, new T.PlaneGeometry(.055,.079),back);
    reverse.rotation.y = pi; return group;
  });
  // Plan the grip and the prop together. Convert each target to the local
  // coordinates of the player who reaches it. No animation depends on the
  // preceding frame.
  const sides = [-1,1];
  function animate(t) {
    const turn = .5 * (ramp(t,19.78,20.78) + ramp(t,21.13,22.09));
    board.rotation.y = -pi * turn;
    const contacts = [ [[],[]], [[],[]] ];
    function reach(near, side, from, until, target, lead=.48, release=.43) {
      const weight = ramp(t, from-lead, from-.025) * ramp(t, until+release, until+.025);
      if (!weight) return;
      const pinch = ramp(t,from-.115,from+.022) * ramp(t,until+.11,until-.016);
      const point = target.clone();
      if (near) { point.x *= -1; point.z *= -1; }
      contacts[+near][side === -1 ? 0 : 1].push({ weight, point, pinch });
    }
    const focus = v(0,0,0);
    pieceSet.forEach(({m},i) => { m.position.copy(opening[i]); m.rotation.z = 0; });
    for (const h of highlights) h.visible = false;
    function spot(which, where, alpha) {
      const m = highlights[which]; m.visible=true; m.material.opacity=alpha;
      m.position.copy(square(where)); m.position.y+=.0003;
    }
    function flight(piece, src, dest, u, height, bend) {
      const travel = ramp(u,.085,.942);
      const p = piece.m.position.lerpVectors(src,dest,travel);
      const lift = Math.sin(pi * ramp(u,-.04,1.04)) * Math.min(1,u*19,(1-u)*19);
      p.y += height * lift; p.x += bend * lift;
      piece.m.rotation.z = .073 * Math.sin(pi*2*travel);
    }
    for (const {from,to,piece,victim,lift,land,i} of paths) {
      const near = E.colorOf(piece.pc) === E.B || i === 9;
      const side = [-1,-1,-1,1,1,-1,-1,-1,1,1][i];
      const src = from === null ? reserve(piece.pc) : square(from), end = square(to);
      const u = Math.min(1,Math.max(0,(t-lift)/(land-lift)));
      if (t >= lift) {
        const height = [.033,.071,.089,.075,.069,.032,.066,.123,.093,.092][i];
        flight(piece,src,end,u,height,side*(i%2 ? .009 : .004));
      }
      const target = t < lift ? src.clone() : piece.m.position.clone();
      target.y += grip(piece.pc);
      // At a capture the spare fingers take the victim at the outside
      // of the square while the thumb and index finger release the mover.
      const release = victim ? land + .42 : land;
      if (victim && t >= land - .18) {
        const outside = Math.sign(end.x);
        const pick = ramp(t, land-.18, land);
        const carry = ramp(t, land, release);
        const p = victim.m.position.lerpVectors(end, reserve(victim.pc), carry);
        p.x += outside * .043 * pick * (1 - carry);
        p.y += .014 * pick * (1 - carry) + .084 * Math.sin(pi * carry);
        if (t < land) {
          const offset = -outside * .031 * Math.sin(pi * pick);
          piece.m.position.x += offset;
          target.x += offset;
        }
        target.lerp(p.clone().add(v(0,grip(victim.pc),0)),ramp(t,land-.14,land+.08));
      }
      target.applyAxisAngle(v(0,1,0),board.rotation.y);
      if (t > lift-.26 && t < land+.52) {
        focus.lerp(target, ramp(t,lift-.26,lift+.07) * ramp(t,land+.52,land+.17));
        spot(1, to, ramp(t,lift-.26,lift+.07)*.67);
        if (from !== null) spot(0, from, .31);
      }
      // The knight and b-pawn each move twice without changing hands.
      if (i < 3) {
        // White plays all three moves with her right hand. Between the
        // landings she opens her grip and arcs directly to the next piece.
        const next = paths[i+1];
        if ((t >= lift && t <= land) || (i === 0 && t < lift) || (i === 2 && t > land)) {
          reach(near,side,lift,land,target);
        } else if (i < 2 && t > land && t < next.lift) {
          const k = (t-land)/(next.lift-land);
          const dest = square(next.from);
          dest.y += grip(next.piece.pc);
          const point = target.lerp(dest,ramp(k,.02,.98));
          point.y += .083*Math.sin(k*pi);
          contacts[0][0].push({point,weight:1,pinch:1-Math.sin(pi*k)});
        }
      } else if (i === 3 || i === 5) {
        if (t < land) reach(near, side, lift, paths[i+1].land, target);
      } else if (i === 4 || i === 6) {
        if (t >= paths[i-1].land) reach(near, side, paths[i-1].lift, release, target);
      } else reach(near, side, lift, release, target);
    }
    trail.forEach((dot,j) => {
      dot.visible = t>28.04 && t<28.83;
      dot.scale.setScalar(ramp(t,28.04+.037*j,28.12+.037*j));
    });
    if(t>27.76) { spot(2,E.sqOf('e8'),.84); spot(1,E.sqOf('f7'),.6); }
    for (const p of pieceSet) {
      const a = p.m.position;
      p.shadow.position.copy(a); p.shadow.position.y = Math.abs(a.x) > .201 ? .0006 : top+.00055;
      p.shadow.material.opacity = .82 / (1 + Math.max(0,a.y - p.shadow.position.y) * 57);
      p.m.rotation.y = E.typeOf(p.pc) === E.N ? (a.x<0 ? -.38 : pi+.38) : 0;
    }
    // Draw and turn a real two-sided card, then lay it on the discard pile.
    for (const [j, card] of deckCards.entries()) {
      const {reveal} = R.turns[j];
      const age=t-reveal, near=j%2===1, dir=near?-1:1;
      card.visible=age >= -.68;
      if(age < -1.32) continue;
      const lift = ramp(age,-.68,-.08);
      const put = ramp(age,j===4 ? .03 : .17,.59), high = lift-put;
      const flourish = [1,.62,1.22,.91,.85,.58][j];
      const wobble = .08*Math.sin(age*12+.7*j);
      card.position.copy(deck).lerp(discard,put);
      card.position.y += .00092*j*put + high*(.078+.105*flourish);
      card.position.z -= dir*high*(.028+.078*flourish);
      card.position.x -= high*(.018+.099*flourish+.012*Math.sin(9*age));
      const flip = ramp(age,-.48,.06);
      const turnCard = flip*.55+.45*ramp(age,.14,.56);
      card.rotation.set(pi/2-pi*turnCard+wobble*high, (.37-flourish*.41)*high,
        (.18*Math.sin(j+2)+wobble)*high + .14*put*Math.sin(j*23+1),'XYZ');
      const target = v(.022,-.018*dir,0).applyQuaternion(card.quaternion).add(card.position);
      reach(near,dir,reveal-.68,reveal+.59,target,.54,.42);
      focus.lerp(card.position,ramp(age,-1.14,-.83) * ramp(age,.68,.38));
    }
    // Both players turn the board in two quarter turns, switching edges
    // halfway round so their forearms never need to cross.
    if(t>19.12 && t<22.63) {
      const swap = ramp(t,20.78,21.13);
      const corner = v(.202,.013,-.156).applyAxisAngle(v(0,1,0),-turn*pi);
      const next = v(.202,.013,-.156).applyAxisAngle(v(0,1,0),(.5-turn)*pi);
      corner.lerp(next, swap);
      corner.y += Math.sin(swap*pi) * .092;
      reach(false,1,19.78,22.09,corner);
      reach(true,1,19.78,22.09,corner.clone().multiply(v(-1,1,-1)));
    }
    for (const [i, actor] of actors.entries()) {
      const hands = sides.map((s,h) => {
        const wait = ramp(t,4.87,5.48)*ramp(t,12.76,12.12);
        const turnAside = ramp(t,19.31,19.81)*ramp(t,22.68,22.1);
        const rest = .077+.013*Math.sin(t*1.73+s)+.051*turnAside+.034*wait;
        const idle = i ? v(s*.375,.036,-.85) :
          v(s*rest+.022*Math.sin(t*.91),-.011+.004*Math.cos(t*2.35+s),-.292+.016*Math.sin(t*1.23+s*1.4));
        const list = contacts[i][h];
        // Crossfade overlapping approaches as the grip opens.
        const total=list.reduce((sum,c)=>sum+c.weight,0);
        const hold = Math.max(0,...list.map(c=>c.weight)), point = v();
        let pinch = 0;
        for (const c of list) {
          const k = c.weight / total;
          point.addScaledVector(c.point,k); pinch+=c.pinch*k;
        }
        point.lerp(idle,1-hold);
        point.y += Math.sin(hold*pi) * (i ? .09 : .076);
        point.x += Math.sin(hold*pi) * s * (i ? .038 : .019);
        return { point, hold, pinch };
      });
      actor.pose(t,hands,focus);
    }
  }

  // Keep the frame on the players, cutting to the board for fast captures.
  // Reserve space inside the shot for the card instead of a separate panel.
  function frameCamera(t, W, H, portrait) {
    const aspect = W/H;
    const reaction = (t>=4.94 && t<5.96) || (t>=9.61 && t<10.22) || t>=28.83;
    const low = t>=14.87 && t<17.27;
    const detail = low || (t>=7.56 && t<12.36 && !reaction) || (t>=26.88 && !reaction);
    const reverse = ramp(t,19.5,20.23)*ramp(t,22.58,21.98);
    const sway = .028*Math.sin(t*.57)+.004*Math.sin(3*t);
    const push = ramp(t,.22,4.84)*ramp(t,5.88,5.13);
    let extent, side;
    if (reaction) {
      const end = t>28;
      camera.position.set((end ? -.084 : .085)+sway,.565,.64);
      camera.lookAt(end ? .032 : .006,end ? .36 : .409,-.36);
      extent = end ? .355-.028*ramp(t,28.55,30) : .282;
      side = .23;
    } else if (detail) {
      camera.position.set((low ? .157 : -.064)+sway,low ? .74 : .943,.594);
      camera.lookAt(.002,.045,-.025);
      extent = low ? .336 : .288;
      side = .304;
    } else {
      camera.position.set(sway,.744+.019*Math.cos(.92*t)+reverse*.216,.813-.026*push-.16*reverse);
      camera.lookAt(.01,.292-.231*reverse,-.065+.053*reverse);
      extent = .485-.02*push-.135*reverse;
      side = .382;
    }
    const half = Math.max(extent/(portrait ? .814 : .97), side/aspect);
    camera.fov = 2*Math.atan(half)*180/pi;
    camera.setViewOffset(W,H,portrait ? 0 : -W*.095,portrait ? H*Math.min(.088,aspect*.093) : 0,W,H);
    camera.updateProjectionMatrix();
    frameBay(camera,t,reaction);
  }

  function overlay(c,t,fr,f,W,H,portrait) {
    const q = Math.min(W, H * (portrait ? .855 : .99));
    const s = q / 1000;
    const intro = f.i < 0;
    const shade = portrait ? c.createLinearGradient(0,H-.38*q,0,H)
      : c.createLinearGradient(0,H,.54*q,H-.12*q);
    shade.addColorStop(0,portrait ? '#100b0b00' : '#100b0cee');
    shade.addColorStop(.52,portrait ? '#10090ac4' : '#1109079e');
    shade.addColorStop(1,portrait ? '#0d0a11f8' : '#0e0b0b00');
    c.save();
    c.fillStyle = shade; c.fillRect(0,portrait ? H-.38*q : 0,W,portrait ? .38*q : H);
    c.translate((portrait ? W*.5-q*.5 : 0)+s*54,H-s*(portrait ? 145 : 166));
    c.scale(s,s);
    const age = intro ? t : t-f.turn.reveal;
    const appear = ramp(age,0,.19);
    const big = intro ? (fr ? 'Une carte par tour.' : 'One card per turn.') : f.title;
    const title = intro ? 'CHESS À LA CARTE' : f.who.toUpperCase();
    const length = portrait ? 705 : Math.min(484,W/s*.289);
    const left = portrait && !intro ? 196 : 0;
    if (!intro) {
      c.save();
      c.translate(portrait ? 72 : 68,portrait ? 6 : -230);
      c.rotate(-.166 + .13 * Math.sin(14*age)*Math.exp(-5*age));
      const zoom = (portrait ? .74 : .812)*(.78+.22*appear+.13*Math.sin(pi*appear));
      c.scale(zoom*Math.max(.015,appear),zoom);
      c.shadowColor='#220e03b0'; c.shadowBlur=14*s; c.shadowOffsetY=10*s;
      R.card(c,f.turn.k); c.restore();
    }
    c.shadowColor='#110809ad'; c.shadowBlur=5*s; c.shadowOffsetY=2*s;
    const row = portrait ? -77 : -62;
    text(c,title,'bold 28px Arial, sans-serif',left,row,gold,304,'left');
    const landed = f.moves.filter(m => t >= m.land).map(m => m.label+(m.label.endsWith('xf7') ? '#' : ''));
    if (landed.length) {
      text(c,landed.join('  ·  '),'bold 28px Arial, sans-serif',portrait ? 924 : length,row,paper,portrait ? 420 : length-208,'right');
    }
    const size = f.end ? 80 : portrait ? 63 : 58;
    const width = intro ? (portrait ? 880 : 429) : length;
    text(c,big,'bold italic '+size+'px Georgia, serif',left,8*(1-appear),paper,width,'left');
    c.globalAlpha = f.opacity;
    if (!intro && f.caption) {
      text(c,f.caption,'bold 37px Arial, sans-serif',left,76,'#fff8e4',width,'left');
    }
    c.restore();
  }

  function draw(c,t,fr) {
    const W=c.canvas.width,H=c.canvas.height,portrait=W/H<1.3;
    if (renderer.domElement.width!==W || renderer.domElement.height!==H) renderer.setSize(W,H,false);
    frameCamera(t,W,H,portrait);
    animate(t);
    renderer.render(scene,camera);
    c.drawImage(renderer.domElement,0,0);
    const f=R.frame(t,fr,R.filmedTurns);
    if (f.i >= 0 && f.i % 2 === 0) f.who = f.who.replace(/Opponent|Adversaire/,'Mia');
    if (f.i===3 && t>20.92) f.title = fr ? 'Les blancs sont à vous !' : 'You’re White now!';
    if (f.i===4) f.title = fr ? 'Mia passe son tour !' : 'Mia misses a turn!';
    if (t>=4.52 && t<6.72) f.caption = fr ? 'Un petit problème avec votre roi ?' : 'Worried about your king?';
    if (t>=9.47 && t<11.48) f.caption = fr ? '« Ma dame ! »' : '“My queen!”';
    if (t>=11.69 && t<13.39) f.caption = fr ? '« Et mon fou ?! »' : '“And my bishop?!”';
    if (t>=14.03 && t<16.28) f.caption = fr ? '« Rebonjour ! »' : '“Missed me?”';
    if (t>=19.25 && t<22.85) f.caption = t < 20.92 ? (fr ? 'Attendez… quoi ?' : '“Wait, what?”') : '';
    if (t>=23.96 && t<26.11) f.caption = fr ? '« Ah non, là… »' : '“Oh, come on!”';
    if (f.end) f.caption = fr ? 'Avec sa propre dame !' : 'With her own queen!';
    R.celebrate(c,t-27.8,W,H);
    overlay(c,t,fr,f,W,H,portrait);
    return f;
  }
  return { draw, mix: ChessScore.mix };
}
