// Upper-body animation in metres, Y up. Both actors face their own +Z.
// Every frame starts in the bind pose so a seek is as precise as continuous play.
function chessActor(T, model, near) {
  const v = (x, y, z) => new T.Vector3(x, y, z);
  const { ramp, mix } = ChessReel;
  const nodes = {}, face = [];
  model.traverse(o => {
    if (o.isBone) {
      nodes[o.name.replace('mixamorig', '')] = o;
      o.rest = o.quaternion.clone();
    }
    if (!o.isMesh) return;
    o.visible = !near || o.name === 'Skin_original';
    o.castShadow = true; o.receiveShadow = true; o.frustumCulled = false;
    const m = o.material;
    m.metalness = 0;
    if (o.name === 'Hair') {
      m.transparent = false; m.alphaTest = .41; m.alphaToCoverage = true; m.roughness = .81;
    } else {
      m.roughness = o.name === 'Body' ? .83 : .97;
    }
    if (o.morphTargetDictionary) face.push(o);
  });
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
      [.046,.204],[.044,.21],[.048,.218],[.048,.26],[.046,.27],[.05,.282],[.061,.65]);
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
  function expression(t) {
    if (near) return;
    const pulse = (a, b, d) => ramp(t, a, a + d) * ramp(t, b, b - d);
    const smile = .14 + .66 * pulse(-.3, 1.05, .4) + .62 * pulse(1.48, 3.1, .41) +
      .51 * pulse(4.5, 6.72, .62) + .82 * pulse(13.58, 18.88, .61) + .71 * pulse(28.53, 31.7, .52);
    const surprise = pulse(9.33, 10.96, .3) + pulse(18.64, 20.25, .35) + .7 * pulse(23.97, 25.32, .3);
    const frown = pulse(11.56, 13.66, .32) + pulse(24, 28.27, .39);
    const blink = Math.max(...[1.14, 4.93, 7.72, 10.07, 12.32, 14.43, 17.45, 19.56, 22.54, 24.65, 27.91, 29.61].map(s => pulse(s, s + .18, .082)));
    for (const {node,rest} of corners) {
      node.position.copy(rest);
      node.position.x += .006 * smile - .002 * frown;
      node.position.z += Math.sign(rest.z) * .003 * smile;
    }
    const weights = { eyeBlink: blink, browInnerUp: .84 * surprise + .34 * smile, eyeWide: .55 * surprise,
        mouthSmile: 1.53 * smile, jawOpen: .094 * smile + .26 * surprise + (.13 + .05 * Math.sin(t * 15)) * pulse(28.6, 30.65, .42),
        browDown: .43 * frown, mouthFrown: .6 * frown, cheekSquint: .29 * smile, eyeSquint: .22 * smile,
        mouthPucker: .36 * surprise };
    for (const mesh of face) for (const [k, i] of Object.entries(mesh.morphTargetDictionary)) {
      mesh.morphTargetInfluences[i] = weights[k.replace(/Left|Right/g, '')] || 0;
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
  function arm(s, cue) {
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
  }
  // Solve the arms in player-local coordinates before turning the near player around.
  function pose(t, hands, gaze) {
    rig.rotation.y = 0;
    for (const o of Object.values(nodes)) o.quaternion.copy(o.rest);
    // Lead each group of moves with the shoulders so rapid hand changes
    // don't send the torso back and forth between squares.
    const leanIn = (a,b) => ramp(t,a,a+.69) * ramp(t,b,b-.57);
    const reach = .55*leanIn(.27,5.43) + .58*leanIn(12.45,17.45)
      + 1.13*leanIn(19.15,22.64) + .52*leanIn(22.82,25.09);
    const breath = Math.sin(t * 3.15);
    const lookUp = [[-.5,.7],[4.86,6.17],[9.69,10.48],[13.88,14.75],[18.88,19.92],[24.3,25.9],[28.2,31.9]]
      .reduce((a, [u, w]) => a + ramp(t, u, u + .27) * ramp(t, w, w - .28), 0);
    const lean = .168 + .324 * reach + .012 * breath - .052 * lookUp;
    model.position.set(.007 * Math.sin(t * 1.47), -1.085 + .003 * breath, -.446 + reach * .045);
    nodes.Spine.rotateZ(lean * .59);
    nodes.Spine1.rotateZ(lean * .41);
    nodes.Spine2.rotateX(.15 * gaze.x);
    const laugh = ramp(t,28.49,28.92) * ramp(t,30.23,29.8);
    const shake = ramp(t, 24.19, 24.5) * ramp(t, 25.75, 25.48) * .17 * Math.sin(t * 10);
    const nod = ramp(t, 13.8, 14.16) * ramp(t, 14.83, 14.6) * .09 * Math.cos(t * 12);
    const turn = gaze.x * (1 - lookUp) * 1.28 + shake;
    const down = mix(.46 - .28 * gaze.z, -.037, lookUp) - lean + nod + laugh * .048 * Math.sin(t * 15);
    for (const [o, k] of [[nodes.Neck,.35],[nodes.Head,.65]]) {
      o.rotateZ(down * k);
      o.rotateX(turn * k);
      o.rotateY((.025 * Math.sin(2.4 * t) + .108 * lookUp * Math.cos(1.27 * t)) * k);
    }
    for (const eye of [nodes.LeftEye, nodes.RightEye]) {
      const delta = quat().setFromEuler(new T.Euler(.27 * (1 - lookUp) - .025, turn * .35, 0, 'YXZ'));
      const ref = nodes.Neck.getWorldQuaternion(quat()).multiply(nodes.Head.rest);
      eye.quaternion.premultiply(ref.clone().invert().multiply(delta).multiply(ref));
    }
    expression(t);
    rig.updateMatrixWorld(true);
    arm(-1, hands[0]); arm(1, hands[1]);
    rig.rotation.y = near ? Math.PI : 0;
  }
  return { rig, pose };
}
