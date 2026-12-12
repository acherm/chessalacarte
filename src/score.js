// The same mono mix drives the Web Audio buffer, the MP4 and Mia's mouth.
// Keep the recordings inside the optional replay only.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(require('./engine'), require('./reel'), name => require('fs').readFileSync(require.resolve('./sound/' + name + '.wav')));
  } else {
    const recordings = /*__VOICE__*/{};
    root.ChessScore = factory(root.ChessALaCarte, root.ChessReel, name => Uint8Array.from(atob(recordings[name]), ch => ch.charCodeAt(0)));
  }
})(typeof self === 'undefined' ? this : self, function (E, R, read) {
  const rate = 24000;
  const cues = [
    ['chuckle',5.01,.54], ['gasp',9.49,.47], ['laugh',28.43,.57]
  ].map(([name, time, level]) => {
    // All three WAVs are uncompressed mono, signed 16-bit, no metadata.
    const wav = read(name);
    const frames = new Int16Array(wav.buffer,wav.byteOffset+44,(wav.length-44)/2);
    return { start:Math.round(time*rate), frames, level };
  });

  // Short look-ahead: jaw opening slightly precedes a voiced syllable.
  function activity(t) {
    const n = Math.round(t*rate);
    for (const {start,frames} of cues) {
      const centre = n-start;
      if (centre < -.06*rate || centre > frames.length+.04*rate) continue;
      let energy = 0;
      for (let j=Math.max(0,centre-930); j<Math.min(frames.length,centre+1440); j+=6) {
        energy += (frames[j]/32768)**2;
      }
      return Math.min(1,Math.sqrt(energy/395)*6.8);
    }
    return 0;
  }

  // A short mono Foley track. Seeded noise gives the paper its rasp. Each
  // wooden contact excites a few rapidly decaying, inharmonic resonances.
  function effects(actions) {
    const { turns, duration } = R, pi = Math.PI;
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

  function soundtrack(actions) {
    const board = effects(actions);
    const out = new Float32Array(board.length);
    const beat = .495, tau = 2*Math.PI;
    let seed = 127;
    const noise = () => ((seed=seed*16807%2147483647)/1073741824)-1;
    function play(at, length, fn) {
      const start = Math.round(at*rate);
      const end = Math.min(out.length-start,Math.round(length*rate));
      for (let i=0;i<end;i++) out[start+i] += fn(i/rate);
    }
    function pluck(at, midi, level, decay) {
      const freq = 440*2**((midi-69)/12);
      play(at, Math.min(1.8,decay*5.5), t => {
        const a = tau*freq*(t+.00016*(1-Math.exp(-45*t)));
        const ring = Math.sin(a)+.46*Math.sin(2.003*a)+.17*Math.sin(3.008*a)*Math.exp(-14*t);
        return level*Math.min(1,520*t)*Math.exp(-t/decay)*(ring+.21*noise()*Math.exp(-190*t));
      });
    }
    // A small walking bass with brushed offbeats and three-note guitar chords.
    const harmony = [
      [36,55,64,69],[40,55,62,71],[38,57,60,65],[43,55,59,65],
      [36,55,64,71],[40,56,62,71],[45,55,60,64],[38,54,60,69],
      [38,53,60,69],[43,55,59,65],[36,55,64,71],[45,55,61,64],
      [38,53,60,69],[43,55,59,65]
    ];
    harmony.forEach(([root,...chord],bar) => {
      const start = .041 + 4*bar*beat;
      for (const [j,step] of [0,1.58,2,3.60].entries()) {
        const at = start+step*beat+.009*noise();
        if (at>27.11 || (at>18.52 && at<19.7) || (at>23.54 && at<25.1)) continue;
        if (!(j%2)) pluck(at,root+(j ? (root>40 ? -5 : 7) : 0),.052,.23);
        if (j!==2 || bar%2) {
          chord.forEach((note,i) => pluck(at+i*.012,note,(j%2 ? .017 : .012),j%2 ? .064 : .12));
        }
        let filter = 0;
        play(at,.16,t=>{
          const hiss=noise();
          filter += (hiss-filter)*.51;
          return (hiss-filter)*Math.exp(-28*t)*.018;
        });
      }
    });
    for (const [at,notes] of [[.06,[72,76,79,81]],[6.06,[74,71,67]],[12.51,[69,72,76]],
      [17.02,[77,74,69]],[21.99,[67,64,60]],[25.8,[62,65,69,71]]]) {
      notes.forEach((note,j) => pluck(at+[0,.293,.48,.79][j],note,.028,.16));
    }
    [36,55,64,67,72].forEach((note,i) => pluck(27.79+i*.043,note,.05,.38));
    // Soft handclaps keyed to palm contacts in the captured applause.
    for (const contact of [28.68,28.98,29.25,29.56,29.84,30.15]) {
      let low = 0;
      const gain = .23+.026*noise();
      play(contact,.105,t=>{
        low += (noise()-low)*.34;
        const decay = Math.exp(-66*t) + (t>.013 ? .53*Math.exp(-65*(t-.013)) : 0);
        return (low+.15*Math.sin(t*tau*866))*decay*gain;
      });
    }
    let gain = .88;
    // Give the sound of the board and the reactions room to come through.
    for (let i=0;i<out.length;i++) {
      const t=i/rate;
      const hush = (t>4.93 && t<5.96) || (t>9.33 && t<10.35) || t>28.4;
      gain += ((hush ? .46 : .88)-gain)*.0011;
      out[i] = (out[i]*gain + board[i]*.80)*Math.min(1,(out.length-i)/1200);
    }
    for (const {frames,start,level} of cues) {
      for (let i=0;i<frames.length && start+i<out.length;i++) out[start+i]+=level*frames[i]/32768;
    }
    return out;
  }
  return { soundtrack, activity, rate };
});
