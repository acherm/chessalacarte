// Upper-body animation in metres, Y up. Both actors face their own +Z.
// Every frame starts in the bind pose so a seek is as precise as continuous play.
function chessActor(T, model, near, animations = []) {
  const v = (x, y, z) => new T.Vector3(x, y, z);
  const { ramp, mix } = ChessReel;
  const nodes = {}, face = [];
  model.traverse(o => {
    if (o.isBone) {
      nodes[o.name.replace('mixamorig', '')] = o;
      o.rest = o.quaternion.clone();
    }
    if (!o.isMesh) return;
    o.visible = near ? o.name === 'Skin_original' : o.name !== 'Skin_original';
    if (!o.visible) return;
    if (o.name === 'Top_tee') o.material.color.set('#e4503e');
    o.castShadow = true; o.receiveShadow = true; o.frustumCulled = false;
    const m = o.material;
    m.metalness = 0;
    if (o.name === 'Hair') {
      m.transparent = false; m.alphaTest = .41; m.alphaToCoverage = true; m.roughness = .81;
    } else {
      m.roughness = o.name === 'Body' ? .73 : .94;
      if (o.name === 'Body') m.normalScale.set(.66,.66);
    }
    if (o.morphTargetDictionary) face.push(o);
  });
  if (!near) {
    // Brass sunglasses tucked into the hair, attached in the rest pose.
    const glasses = new T.Group();
    const brass = new T.MeshStandardMaterial({color:0xe9a64a,metalness:.48,roughness:.24});
    const tint = new T.MeshStandardMaterial({color:0x182439,roughness:.18,metalness:.35});
    function bar(w,h,d,x,y,z,angle) {
      const m = new T.Mesh(new T.BoxGeometry(w,h,d),brass);
      m.position.set(x,y,z); m.rotation.x=angle; glasses.add(m);
    }
    for (const s of [-1,1]) {
      const rim = new T.Mesh(new T.LatheGeometry([
        [.031,0],[.033,-.003],[.034,0],[.033,.003],[.030,.003],[.031,0]
      ].map(p => new T.Vector2(...p)),48),brass);
      const lens = new T.Mesh(new T.SphereGeometry(.032,36,22),tint);
      rim.scale.z=.82; lens.scale.set(1,.11,.82);
      for (const m of [rim,lens]) {
        m.position.set(.039*s,1.701,.046);
        m.rotation.set(.76,0,-.17*s,'YXZ');
        glasses.add(m);
      }
      bar(.0038,.004,.119,.076*s,1.662,.005,-.69);
    }
    bar(.025,.0045,.004,0,1.709,.048,0);
    model.add(glasses);
    nodes.Head.attach(glasses);
  }
  const corners = ['L','R'].map(side => {
    const node = nodes['Bip01_' + side + 'MouthCorner'];
    return { node, rest:node.position.clone() };
  });
  const rig = new T.Group(); rig.rotation.y = near ? Math.PI : 0;
  rig.add(model);
  // Only wrists and hands are visible from the near seat. The sleeves
  // continue out of shot, clear of the camera as it leans over the board.
  const sleeves = {};
  if (near) for (const s of [-1, 1]) {
    const profile = [[.019,-.01],[.03,-.01],[.031,-.008]];
    for (let j = 0; j < 19; j++) profile.push([.031 + (j % 2) * .0007, j * .0018]);
    profile.push([.035,.035],[.039,.043],[.036,.051],[.04,.061],[.04,.09],[.043,.18],
      [.046,.204],[.044,.21],[.048,.218],[.048,.26],[.046,.27],[.05,.282],[.064,1.26]);
    const sleeve = new T.Mesh(new T.LatheGeometry(profile.map(p => new T.Vector2(...p)), 32),
      new T.MeshStandardMaterial({ color:0x27415b, roughness:.92 }));
    sleeve.castShadow = sleeve.receiveShadow = true;
    rig.add(sleeve); sleeves[s] = sleeve;
  }
  const quat = () => new T.Quaternion(), pos = o => o.getWorldPosition(v());
  const world = o => o.getWorldQuaternion(quat());
  function orient(o, rotation) {
    o.quaternion.copy(world(o.parent).invert().multiply(rotation));
    o.updateMatrixWorld(true);
  }
  function frame(x, z) {
    const y = z.clone().cross(x).normalize();
    return quat().setFromRotationMatrix(new T.Matrix4().makeBasis(x, y, x.clone().cross(y)));
  }
  // Read only the rotation channels. The seated pose owns the hips. Free
  // gestures can be blended into either the torso or the unoccupied arm.
  const takes = {};
  for (const clip of animations) {
    takes[clip.name] = clip.tracks.map(track => {
      const key = track.name.split('.')[0].replace('mixamorig','');
      return { key, bone:nodes[key], sample:track.createInterpolant() };
    });
  }
  const timed = (t,a,b,d) => ramp(t,a,a+d) * ramp(t,b,b-d);
  function motion(t, arms) {
    if (near) return;
    function blend(name, at, amount, body, head) {
      if (!amount) return;
      for (const {key,bone,sample} of takes[name]) {
        const limb = /Arm|Hand/.test(key);
        if (limb !== arms) continue;
        const w = limb ? 1 : /Head|Neck/.test(key) ? head : body;
        bone.quaternion.slerp(quat().fromArray(sample.evaluate(at)),amount*w);
      }
    }
    blend('Think',1.85+(t-6.1)*.84,timed(t,5.75,10.36,.52),.58,.44);
    blend('Shrug',t-24.39,timed(t,24.52,26.12,.41),.86,.42);
    blend('Clap',1.31+(t-28.19)*.96,ramp(t,28.13,28.65),.23,.12);
    blend('Laugh',.16+(t-28.3)*1.01,ramp(t,28.27,28.76),.82,.72);
    blend('Laugh',1.07+(t-5.01)*.92,timed(t,4.78,6.1,.4),.52,.38);
  }
  function expression(t) {
    if (near) return;
    const pulse = (a, b, d) => ramp(t, a, a + d) * ramp(t, b, b - d);
    const smile = .14 + .72*pulse(-.4,.91,.36) + .58*pulse(1.43,3.14,.28) +
      .79*pulse(4.41,6.72,.38) + .89*pulse(13.45,18.75,.39) +
      .45*pulse(24.97,26.1,.36) + .94*pulse(28.24,31.7,.32);
    const surprise = pulse(9.27,10.43,.22) + pulse(18.57,19.84,.24) + .92*pulse(23.86,25.03,.22);
    const frown = pulse(11.53,13.43,.4) + pulse(22.18,23.96,.29) + pulse(26.63,28.16,.27);
    const wink = pulse(5.18,5.57,.14);
    const chuckle = pulse(5.06,5.99,.16);
    const laugh = pulse(28.42,30.25,.25);
    const blink = Math.max(...[.72, 2.32, 4.65, 6.28, 8.63, 10.02, 12.31, 14.54, 17.14, 19.35, 22.54, 24.79, 25.11, 27.86, 29.21].map(s => pulse(s, s + .165, .076)));
    const open = .056*smile + .31*surprise + .049*chuckle + .14*laugh
      + (.128+.15*laugh)*ChessScore.activity(t);
    for (const {node,rest} of corners) {
      node.position.copy(rest);
      node.position.x += .0043 * smile - .002 * frown;
      node.position.z += Math.sign(rest.z) * .003 * smile;
    }
    const weights = {
      eyeBlink: blink, browInnerUp: .76*surprise + .19*smile, eyeWide: .72*surprise,
      mouthSmile: 1.23*smile, jawOpen: open, mouthUpperUp: .38*laugh+.13*chuckle,
      mouthDimple: .47*smile, browDown: .47*frown, mouthFrown: .5*frown, mouthPress: .46*frown,
      cheekSquint: .44*smile+.31*laugh, eyeSquint: .4*smile+.44*laugh, mouthPucker: .47*surprise
    };
    for (const mesh of face) for (const [k,i] of Object.entries(mesh.morphTargetDictionary)) {
      let amount = weights[k.replace(/Left|Right/g,'')] || 0;
      if (k === 'eyeBlinkLeft') amount = Math.max(blink,wink);
      if (k === 'browOuterUpRight') amount = .94*wink+.72*surprise+.42*pulse(17.25,18.58,.32);
      if (k === 'browOuterUpLeft') amount = .69*surprise;
      mesh.morphTargetInfluences[i] = amount;
    }
  }
  function fingers(key, s, pinch, hold) {
    // The local X axis of each bone points towards its child. Positive Z
    // rotation closes all four fingers. The thumb opposes the index finger.
    for (const [i, digit] of ['Index', 'Middle', 'Ring', 'Pinky'].entries()) {
      const bend = pinch * (1 + i * .052) + (1 - hold) * (.322 - .02 * i);
      const curl = [.20 * hold + .41 * bend, .32 * hold + .64 * bend, .13 * hold + .37 * bend];
      for (let j = 0; j < 3; j++) {
        const joint = nodes[key + digit + (j + 1)];
        joint.quaternion.copy(joint.rest);
        joint.rotateZ(curl[j]);
        if (!j) joint.rotateY(-s * .10 * hold);
      }
    }
    const thumb = nodes[key + 'Thumb1'];
    thumb.quaternion.copy(thumb.rest);
    const dir = v(.63, .73, -.295 * s).normalize();
    const start = v(1, 0, 0).applyQuaternion(thumb.rest);
    thumb.quaternion.premultiply(quat().setFromUnitVectors(start, dir).slerp(quat(), 1 - hold));
    for (let j = 2; j <= 3; j++) {
      const joint = nodes[key + 'Thumb' + j];
      joint.quaternion.copy(joint.rest); joint.rotateZ((j === 2 ? .16 : .34) * pinch);
    }
  }
  function arm(s, cue, t) {
    const side = s < 0 ? 'Right' : 'Left', key = side + 'Hand';
    const arm = nodes[side + 'Arm'], fore = nodes[side + 'ForeArm'], hand = nodes[key];
    const { point, hold, pinch } = cue;
    const yaw = mix(-s * 1.32, Math.atan2(point.x - .215 * s, Math.max(.18, point.z + .36)), hold);
    const pitch = mix(-.16, .52, hold);
    const axis = v(Math.sin(yaw) * Math.cos(pitch), -Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch));
    const basis = frame(axis, v(Math.cos(yaw), 0, -Math.sin(yaw)));
    const wrist = point.clone().sub(v(mix(.105,.098,hold), mix(.062,.057,hold), -.017 * s).applyQuaternion(basis));
    if (near) {
      const back = v(.26*s - wrist.x,.008,Math.min(-.28,-.53 - wrist.z)).normalize();
      const direction = frame(back.clone().negate(), v(1,0,0));
      fore.position.copy(arm.worldToLocal(wrist.clone().sub(hand.position.clone().applyQuaternion(direction))));
      orient(fore, direction);
      orient(hand, basis);
      fingers(key, s, pinch, hold);
      const sleeve = sleeves[s];
      sleeve.position.copy(wrist);
      sleeve.quaternion.setFromUnitVectors(v(0,1,0), back);
      return;
    }
    // Flash two fingers for +2, then open both palms in disbelief at Skip.
    // These are wrist targets, so elbows still follow the same arm solver.
    const two = s === -1 ? timed(t,13.44,14.61,.32) : 0;
    const shrug = timed(t,s < 0 ? 24.11 : 24.76,26.13+.12*s,.39);
    const show = two + shrug;
    if (show) {
      const target = two ? v(-.189,.278+.012*Math.sin(12*t),-.205)
        : v(.25*s,.159+.019*s+.012*Math.sin(11*t+s),-.24);
      const dir = two ? v(-.24,.961,.13) : v(.65*s,.39,.66);
      const palm = two ? v(.07,0,1) : v(-.51*s,1,.21);
      basis.slerp(frame(dir.normalize(),dir.clone().cross(palm)), show);
      wrist.lerp(target,show);
    }
    const shoulder = pos(arm);
    const to = wrist.clone().sub(shoulder);
    const d = to.length(), axisArm = to.normalize();
    // Two-link inverse kinematics. Keep elbows outside the torso and below the wrist.
    const a = fore.position.length(), b = hand.position.length();
    const length = Math.min(d, a + b - .001);
    const along = (length * length + a * a - b * b) / (2 * length);
    const pole = v(.44 * s, -1, -.26);
    pole.addScaledVector(axisArm, -axisArm.dot(pole)).normalize();
    const elbow = shoulder.clone().addScaledVector(axisArm, along).addScaledVector(pole, Math.sqrt(Math.max(0, a * a - along * along)));
    const upper = elbow.clone().sub(shoulder).normalize(), lower = wrist.clone().sub(elbow).normalize();
    const hinge = lower.clone().cross(upper).normalize();
    orient(arm, frame(upper, hinge));
    // Distribute pronation between the forearm and wrist.
    const expected = frame(lower, hinge);
    const twist = basis.clone().multiply(quat().setFromAxisAngle(v(1, 0, 0), s * 1.48));
    const z = v(0, 0, 1).applyQuaternion(twist);
    orient(fore, expected.slerp(frame(lower, z), .62));
    orient(hand, basis);
    fingers(key, s, pinch, hold);
    if (two) {
      for (const d of ['Pinky','Ring']) for (let j=1; j<=3; j++) nodes[key+d+j].rotateZ(two*(j===2 ? 1.12 : .73));
      nodes[key+'Index1'].rotateY(-two*.18);
      nodes[key+'Middle1'].rotateY(two*.105);
    }
  }
  // Solve the arms in player-local coordinates before turning the near player around.
  function pose(t, hands, gaze) {
    rig.rotation.y = 0;
    for (const o of Object.values(nodes)) o.quaternion.copy(o.rest);
    // Lead each group of moves with the shoulders so rapid hand changes
    // don't send the torso back and forth between squares.
    const leanIn = (a,b) => ramp(t,a,a+.69) * ramp(t,b,b-.57);
    const reach = .55*leanIn(.27,5.43) + .58*leanIn(12.45,17.45)
      + 1.13*leanIn(19.15,22.64) + .67*leanIn(22.82,25.16);
    const breath = Math.sin(t*2.08) + .3*Math.sin(t*4.64);
    const rock = .065*leanIn(4.72,6.76) - .042*leanIn(8.7,10.58) + .039*leanIn(12.37,14.87)
      - .047*leanIn(17.28,19.93) + .03*leanIn(24.14,26.33);
    const lookUp = [[-.5,.7],[4.73,6.12],[9.38,10.47],[13.5,14.64],[17.31,18.31],[18.74,19.82],[24.04,25.92],[28.15,31.9]]
      .reduce((a, [u, w]) => a + ramp(t, u, u + .27) * ramp(t, w, w - .28), 0);
    const lean = .168 + .324 * reach + .012 * breath - .052 * lookUp;
    model.position.set(.007 * Math.sin(t * 1.47) + rock*.44, -1.085 + .003 * breath, -.446 + reach * .045);
    nodes.Spine.rotateZ(lean * .59);
    nodes.Spine1.rotateZ(lean * .41);
    nodes.Spine2.rotateX(.32*gaze.x-.98*rock);
    nodes.Spine1.rotateY(rock*.64);
    nodes.RightShoulder.rotateZ(-.053*reach);
    const laugh = ramp(t,28.49,28.92) * ramp(t,30.23,29.8);
    const shake = ramp(t, 24.19, 24.5) * ramp(t, 25.75, 25.48) * .17 * Math.sin(t * 10);
    const nod = ramp(t, 13.8, 14.16) * ramp(t, 14.83, 14.6) * .09 * Math.cos(t * 12);
    const turn = gaze.x * (1 - lookUp) * 1.36 + shake + rock*.81;
    const tilt = .10*leanIn(4.44,6.17) - .14*leanIn(13.14,14.95) + .11*leanIn(17.02,18.48)
      - .16*leanIn(18.47,20.06) + .17*leanIn(24.06,26.4);
    const down = mix(.46 - .28 * gaze.z, -.037, lookUp) - lean + nod + laugh * .048 * Math.sin(t * 15);
    for (const [o, k] of [[nodes.Neck,.35],[nodes.Head,.65]]) {
      o.rotateZ(down * k);
      o.rotateX(turn * k);
      o.rotateY((.024*Math.sin(2.4*t)+tilt) * k);
    }
    motion(t,false);
    for (const eye of [nodes.LeftEye, nodes.RightEye]) {
      const delta = quat().setFromEuler(new T.Euler(.235*(1-lookUp)-.026,turn*.29+.016*Math.sin(t*11.41),0, 'YXZ'));
      const ref = nodes.Neck.getWorldQuaternion(quat()).multiply(nodes.Head.rest);
      eye.quaternion.premultiply(ref.clone().invert().multiply(delta).multiply(ref));
    }
    expression(t);
    rig.updateMatrixWorld(true);
    arm(-1, hands[0], t); arm(1, hands[1], t);
    motion(t,true);
    rig.rotation.y = near ? Math.PI : 0;
  }
  return { rig, pose };
}
