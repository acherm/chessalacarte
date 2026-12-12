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
  const actors = [chessActor(T, model.scene, false), chessActor(T, T.clone(model.scene), true)];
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
  // Diffuse daylight and a soft, out-of-focus garden through the café windows.
  function backdrop() {
    const bg = document.createElement('canvas'); bg.width = 1536; bg.height = 1024;
    const c = bg.getContext('2d'), rand = E.mulberry32(170);
    const gradient = c.createLinearGradient(0, 0, 0, 1024);
    for (const [f, color] of [[0, '#f4e1b4'], [.56, '#88a898'], [1, '#153434']]) gradient.addColorStop(f, color);
    c.fillStyle = gradient; c.fillRect(0, 0, 1536, 1024);
    for (let i = 0; i < 4200; i++) {
      const x = rand() * 1536, y = rand() * 1024;
      const r = rand() * 28 + 9;
      const light = rand() > .83;
      c.globalAlpha = .12 + rand() * .36;
      c.fillStyle = light ? '#fffde1' : ['#16332f','#527252','#87ab64','#1c593d','#d8c273'][i % 5];
      c.beginPath(); c.arc(x, y, r, 0, pi * 2); c.fill();
    }
    c.globalAlpha = 1;
    for (const x of [44, 443, 1052, 1451]) {
      c.fillStyle = '#281f1e'; c.fillRect(x, 0, 41, 1024);
      c.fillStyle = '#644634'; c.fillRect(x + 4, 0, 12, 1024);
      c.fillStyle = '#f2b976'; c.fillRect(x + 38, 0, 4, 1024);
    }
    for (const y of [74, 490, 869]) {
      c.fillStyle = '#332721'; c.fillRect(0, y, 1536, 25);
      c.fillStyle = '#c28e55'; c.fillRect(0, y, 1536, 4);
    }
    const soft = document.createElement('canvas'); soft.width = 1536; soft.height = 1024;
    const ctx = soft.getContext('2d'); ctx.filter = 'blur(10px)'; ctx.drawImage(bg, -22, -22, 1580, 1068);
    scene.background = map(soft);
  }
  backdrop();
  scene.add(new T.HemisphereLight(0xfff8eb, 0xe9c5b4, 1.53));
  const sun = new T.DirectionalLight(0xffebce, 2.12);
  sun.position.set(-1.3, 2.1, 1.52); sun.castShadow = true;
  sun.shadow.mapSize.set(1536, 1536);
  Object.assign(sun.shadow.camera, { left: -.66, right: .66, bottom: -.57, top: .90, near: .4, far: 4.5 });
  sun.shadow.normalBias = .00135; sun.shadow.bias = -.00012;
  scene.add(sun);
  const rim = new T.DirectionalLight(0xffdda3, 2.68);
  rim.position.set(1.37, 1.58, -1.7); scene.add(rim);
  const bronze = mat(0xe4aa67, .24, .45), walnut = mat(0x5e341f, .29);
  const felt = mat(0xc0ebe5, .82); felt.map = map(art.cloth);
  box(scene, 2, .057, 1.10, walnut, 0, -.031, .202);
  plane(scene, 2, 1.10, felt, 0, 0, .202);
  box(scene, 2, .004, .011, bronze, 0, .001, -.342);
  // Bentwood chair.
  box(scene, .395, .26, .024, walnut, 0, .134, -.542);
  box(scene, .401, .009, .028, bronze, 0, .264, -.542);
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
    function flight(piece, src, dest, u, height, bend=0) {
      const p = piece.m.position.lerpVectors(src, dest, ramp(u,.09,.91));
      const lift = Math.sin(pi * u);
      p.y += height * lift; p.x += bend * lift;
      piece.m.rotation.z = .054 * Math.sin(pi*2*u);
    }
    for (const {from,to,piece,victim,lift,land,i} of paths) {
      const near = E.colorOf(piece.pc) === E.B || i === 9;
      const side = [-1,1,-1,1,1,-1,-1,-1,1,1][i];
      const src = from === null ? reserve(piece.pc) : square(from), end = square(to);
      const u = Math.min(1,Math.max(0,(t-lift)/(land-lift)));
      if (t >= lift) flight(piece,src,end,u,from===null ? .112 : (E.typeOf(piece.pc) === E.N ? .083 : .06));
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
      if (i === 3 || i === 5) {
        if (t < land) reach(near, side, lift, paths[i+1].land, target);
      } else if (i === 4 || i === 6) {
        if (t >= paths[i-1].land) reach(near, side, paths[i-1].lift, release, target);
      } else reach(near, side, lift, release, target);
    }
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
      const lift = ramp(age,-.68,-.03), put = ramp(age,.18,.59), high = lift-put;
      card.position.copy(deck).lerp(discard,put);
      card.position.y += .00092*j*put + high*.135;
      card.position.z -= dir * high * .042;
      card.position.x -= high * .027;
      card.rotation.set(pi/2 - pi*ramp(age,-.41,.5),0, -.12*high + .12*put*Math.sin(j*23+1),'XYZ');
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
        const rest = .077 + .006 * Math.sin(t * 2.4 + s) + .043 * ramp(t,19.31,19.81) * ramp(t,22.68,22.1);
        const idle = i ? v(s*.314,.046,-.61) : v(s*rest,-.012,-.279);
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
        point.y += Math.sin(hold*pi) * (i ? .097 : .088);
        return { point, hold, pinch };
      });
      actor.pose(t,hands,focus);
    }
  }

  function draw(c,t,fr) {
    const W=c.canvas.width,H=c.canvas.height;
    const pt=W/H<1.17, sw=pt?W:Math.round(W*.68), sh=pt?Math.round(H*.775):H;
    if(renderer.domElement.width!==sw || renderer.domElement.height!==sh) renderer.setSize(sw,sh,false);
    const aspect=sw/sh;
    camera.aspect=aspect;
    const detail = (start,end) => ramp(t,start,start+.59)*ramp(t,end,end-.58);
    const close = detail(7.2,12.72) + detail(14.55,17.74) + ramp(t,26.65,27.24);
    camera.position.set(.036*Math.sin(t*.57),.78+close*.126,.815-close*.179);
    camera.fov=Math.max(51-close*20, 2*Math.atan((.37-.028*close)/aspect)*180/pi);
    camera.lookAt(.022,.296-close*.274,-.065+close*.04);
    // Cut in for the two reactions after the board action has settled.
    if ((t >= 5.02 && t < 5.96) || t >= 29.12) {
      camera.position.set(.078 * Math.sin(t),.559,.645);
      camera.lookAt(0,.427,-.36);
      camera.fov = Math.max(29,2*Math.atan(.203/aspect)*180/pi);
    }
    camera.updateProjectionMatrix();
    animate(t);
    renderer.render(scene,camera);
    c.drawImage(art.cloth,0,0,W,H);
    c.drawImage(renderer.domElement,0,0);
    const f=R.frame(t,fr,R.filmedTurns);
    if (f.i >= 0 && f.i % 2 === 0) f.who = f.who.replace(/Opponent|Adversaire/,'Mia');
    const intro=!f.turn, age=intro ? 0 : t-f.turn.reveal;
    c.save();
    const x=pt?0:sw,y=pt?sh:0;
    c.translate(x,y);
    const w=W-x,h=H-y;
    const mid=w*.5, align=pt?'left':'center';
    const pos=pt ? .267*w : mid;
    const line=pt?w*.70:w*.92;
    if (!intro) {
      c.save(); c.translate(pt ? .132*w : mid, pt?h*.47:h*.34);
      c.rotate(-.11+.036*Math.cos(t*2.7));
      const k = pt?Math.min(w*.00093,h*.0022):Math.min(w*.00215,h*.0011);
      c.scale(k*Math.max(.015,ramp(age,0,.24)),k); R.card(c,f.turn.k); c.restore();
    }
    const tx=intro?mid:pos;
    const headline=intro?'center':align;
    text(c,intro?'CHESS  À  LA  CARTE':f.who.toUpperCase(),'bold '+w*(pt ? .034 : .051)+'px Arial, sans-serif',tx,h*(intro ? .33 : pt ? .135 : .088),gold,line,headline);
    const title = intro ? f.caption : f.title;
    const split = !pt && title.length > 16;
    const words = title.split(' ');
    const cut = Math.floor(words.length / 2);
    const parts = split ? [words.slice(0,cut).join(' '), words.slice(cut).join(' ')] : [title];
    parts.forEach((part,i) => text(c,part,'bold italic '+Math.min(w*(pt ? .067 : .104),h*(pt ? .19 : .065))+'px Georgia, serif',
      tx,h*((intro ? .57 : pt ? .37 : .594)+(split ? (i-.5)*.064 : 0)),paper,intro?w*.92:line,headline));
    if(!intro){
      c.save();
      const s=w*(pt ? .00083 : .00115); c.translate(pos,h*(pt ? .536 : .69)); c.scale(s,s);
      const length=Math.min(740,f.moves.length*213);
      if(f.moves.length) R.moves(c,t,f.moves,pt?0:-length/2,0,length);
      else text(c,f.i===3?(fr?'INVERSION':'REVERSE'):(fr?'PASSE':'SKIP'),'bold 42px Arial, sans-serif',0,22,gold,710,align);
      c.restore();
      c.globalAlpha=f.opacity;
      text(c,f.caption,'bold '+Math.min(w*(pt ? .044 : .064),h*(pt ? .135 : .048))+'px Arial, sans-serif',pt ? .60*w : mid,h*.862,paper,pt ? .75*w : w*.93);
    }
    c.restore();
    R.celebrate(c,t-27.8,sw,sh);
    return f;
  }
  return { draw };
}
