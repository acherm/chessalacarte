// Fixed set in world space. Only the distant bay is a background plate.
async function terrace(T, scene, E, { mat, mesh, plane, box, map }) {
  const view = new Image();
  view.src = 'data:image/webp;base64,__BAY__';
  await view.decode();
  const sky = scene.background = map(view);
  sky.matrixAutoUpdate = false;

  scene.add(new T.HemisphereLight(0xedf7ff, 0xffc7ad, 1.61));
  const sun = new T.DirectionalLight(0xffe5c4, 1.96);
  sun.position.set(-1.68, 2.23, .95);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -.72, right: .72, bottom: -.66, top: .94, near: .4, far: 4.7 });
  sun.shadow.normalBias = .00135;
  sun.shadow.bias = -.00012;
  scene.add(sun);
  const rim = new T.DirectionalLight(0xffdfb3, 3.14);
  rim.position.set(-1.3, 1.1, -1.74);
  scene.add(rim);
  const fill = new T.DirectionalLight(0xd0eeff, .49);
  fill.position.set(1, .1, 1);
  scene.add(fill);

  const brass = mat(0xe4aa67, .24, .45), oak = mat(0x773f24, .32);
  const enamel = mat(0xf8ebce, .28);
  box(scene,4,.023,.04,enamel,0,.133,-.936);
  box(scene,4,.011,.032,enamel,0,-.162,-.936);
  for (let i=-10;i<=10;i++) box(scene,.012,2.4,.016,enamel,i*.206,-1.07,-.936);
  box(scene, .403, .15, .026, oak, 0, .168, -.638);
  box(scene, .41, .009, .032, brass, 0, .243, -.638);

  // Grain follows the planks with a fresh seed for every board.
  const wood = document.createElement('canvas'), rand = E.mulberry32(536);
  wood.width = 2048; wood.height = 1120;
  const g = wood.getContext('2d');
  for (let j = 0; j < 10; j++) {
    g.save();
    g.translate(0, j*112);
    g.fillStyle = ['#9e5632','#a25937','#ae6339','#9e5431'][j%4];
    g.fillRect(0,0,2048,112);
    for (let k=0; k<1150; k++) {
      const x=rand()*2800-740, y=rand()*112;
      g.strokeStyle = rand()>.5 ? '#30160712' : '#ffd17c11';
      g.lineWidth = .4 + rand() * 1.4;
      g.beginPath(); g.moveTo(x,y);
      g.bezierCurveTo(x+200,y+5*Math.sin(y),x+360,y-6,x+420+340*rand(),y+3);
      g.stroke();
    }
    g.fillStyle = '#351906bb'; g.fillRect(0,0,2048,2);
    g.fillStyle = '#ffc87b77'; g.fillRect(0,2,2048,1.3);
    g.restore();
  }
  const varnish = mat(0xe1dddc,.52);
  varnish.map = map(wood);
  box(scene, 2, .052, 1.1, oak, 0, -.027, .202);
  plane(scene, 2, 1.10, varnish, 0, 0, .202);
  box(scene, 2, .006, .015, oak, 0, .001, -.342);

  function turn(parent, material, points, x=0,y=0,z=0) {
    return mesh(parent,new T.LatheGeometry(points.map(p => new T.Vector2(...p)),48),material,x,y,z);
  }
  // Citrus soda in a glass, at the edge of the table and out of reach of Reverse.
  const cup = new T.Group(); scene.add(cup);
  cup.position.set(-.35,0,-.17);
  const glass = mat(0xefffff,.1,.24);
  Object.assign(glass,{ transparent:true, opacity:.22, depthWrite:false });
  turn(cup, enamel, [[0,0],[.052,0],[.052,.005],[.051,.006],[0,.006]]);
  turn(cup, mat(0xdd6510,.17), [[0,.01],[.032,.01],[.036,.112],[0,.112]]);
  turn(cup,glass,[[.032,.006],[.035,.007],[.039,.146],[.036,.147],[.031,.009],[0,.009]]);
  turn(cup,glass,[[.037,.144],[.0397,.146],[.037,.148],[.035,.146]]);
  const ice = mat(0xffeabd,.21);
  Object.assign(ice,{transparent:true,opacity:.67});
  for (let j=0; j<4; j++) {
    const cube=box(cup,.024,.021,.022,ice,.017*Math.sin(j*1.6),.110,.017*Math.cos(j*1.6));
    cube.rotation.set(rand(),rand(),rand());
  }
  turn(cup,mat(0x027774),[[.0028,-.091],[.0028,.091],[.0018,.091]],-.01,.126,0).rotation.z=.22;
  const lemon=new T.Group(); cup.add(lemon); lemon.position.set(.033,.144,.009); lemon.rotation.set(1.35,.2,.26);
  turn(lemon,mat(0xffb200),[[0,-.004],[.028,-.004],[.028,.004],[0,.004]]);
  turn(lemon,enamel,[[.026,.0041],[.022,.0042]]);
  for(let i=0;i<8;i++) {
    const angle=i*Math.PI/4;
    box(lemon,.024,.001,.0009,enamel,.011*Math.cos(angle),.0042,.011*Math.sin(angle)).rotation.y=-angle;
  }
  return (camera, t, reaction) => {
    const close = reaction ? .23 : 0;
    const width = Math.min(1, .77 + .25*(camera.aspect-1) - close);
    const height = Math.min(reaction ? .83 : .64,1.42*width / camera.aspect);
    const horizon = reaction ? .4 : .16;
    const y = Math.max(0, .5-height*(1-horizon));
    sky.matrix.setUvTransform((1-width)*(.47+.06*Math.sin(.63*t)),y,width,height,0,0,0);
  };
}
