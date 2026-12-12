// Export the tabletop, or supply the original terrace reel for a local-only portrait edit.
// node scripts/render.js tabletop|showcase:match|input.mp4 output.mp4 [en|fr]
const { createCanvas, loadImage } = require('@napi-rs/canvas');
const { spawn } = require('node:child_process');
const { once } = require('node:events');
const R = require('../src/reel');
const { ramp, mix, gold, paper, text, star } = R;
const W = 1080, H = 1920;
const pi = Math.PI;

// Centres of the actual landings, in source pixels (the camera stays fixed).
// Both pieces are picked up together on +2. The queen touches down first on film.
const marks = [
  [516, 309], [670, 311], [217, 363], [396, 412], [213, 365],
  null, [668, 312], [428, 258], [597, 361], [665, 210]
];
const actions = R.timeline().actions;
function highlight(c, x, y, age, mate) {
  const size = ramp(age, -.05, .47);
  c.save();
  c.translate(x, y); c.scale(1, .61);
  c.globalAlpha = ramp(age, -.10, .09) * ramp(age, mate ? 2.45 : .79, mate ? 1.94 : .38);
  c.shadowBlur = 9; c.shadowColor = '#29120b';
  c.strokeStyle = gold; c.lineWidth = 6;
  c.beginPath(); c.arc(0, 0, 39 + 10 * size, 0, pi * 2); c.stroke();
  c.globalAlpha *= 1 - size;
  c.lineWidth = 4;
  c.beginPath(); c.arc(0, 0, 40 + 60 * size, 0, pi * 2); c.stroke();
  c.restore();
}
function overlay(c, t, fr) {
  c.clearRect(0, 0, W, H);
  const f = R.frame(t, fr, R.filmedTurns);
  const grad = c.createLinearGradient(0, 0, 0, 445);
  grad.addColorStop(0, '#031b20f8'); grad.addColorStop(.52, '#041f23bb'); grad.addColorStop(1, '#06192000');
  c.fillStyle = grad; c.fillRect(0, 0, W, 445);
  c.save();
  c.shadowColor = '#061619c9'; c.shadowBlur = 14; c.shadowOffsetY = 4;
  const headline = 'bold italic 85px Georgia, serif';
  if (!f.turn) {
    c.globalAlpha = ramp(t, 1.48, 1.28);
    text(c, f.title, 'bold italic 109px Georgia, serif', 540, 117, paper, 940);
    text(c, f.caption.toUpperCase(), 'bold 42px Arial, sans-serif', 540, 238, gold, 890);
    star(c, 84, 236, 13, gold); star(c, 996, 236, 13, gold);
  } else {
    const age = t - f.turn.reveal, a = ramp(age, 0, .21);
    c.globalAlpha = a;
    c.translate(0, (a - 1) * 40);
    text(c, f.who.toUpperCase(), 'bold 37px Arial, sans-serif', 270, 69, gold, 735, 'left');
    text(c, f.title, headline, 267, 155, paper, 767, 'left');
    if (f.moves.length) R.moves(c, t, f.moves, 263, 219, Math.min(750, 192 * f.moves.length));
    else text(c, f.i === 3 ? (fr ? 'INVERSION' : 'REVERSE') : (fr ? 'PASSE' : 'SKIP'), 'bold 42px Arial, sans-serif', 270, 245, gold, 715, 'left');
  }
  c.restore();
  for (const [j, turn] of R.turns.entries()) {
    const age = t - turn.reveal, enter = ramp(age, -.3, .24);
    const leave = ramp(t, (R.turns[j + 1]?.reveal ?? 31) - .4, (R.turns[j + 1]?.reveal ?? 31) - .1);
    if (!enter || leave === 1) continue;
    c.save();
    c.translate(mix(-143, 134, enter) - 330 * leave, 164 + (1 - enter) * 181 - 48 * leave);
    c.rotate(-.119 - .52 * (1 - enter) - .4 * leave + .044 * Math.sin(age * 2.1));
    const k = .83 + .08 * Math.sin(pi * enter);
    c.scale(k * Math.max(.03, Math.abs(Math.cos(enter * pi))), k);
    c.shadowColor = '#061719b5'; c.shadowBlur = 14; c.shadowOffsetY = 10;
    R.card(c, enter > .5 ? turn.k : 'back');
    c.restore();
  }
  actions.forEach(({land}, i) => {
    if (!marks[i]) return; // The card pile covers b5.
    const [x, y] = marks[i];
    const age = t - land;
    if (age >= -.1 && age < 2.45) highlight(c, x, y + 1030, age, i === 9);
  });
  // Trace the bishop's protection of f7 as the queen delivers mate.
  if (f.end) {
    c.save();
    c.globalAlpha = .9 * ramp(t, 28.1, 28.32) * ramp(t, 30.23, 29.78);
    c.shadowColor = '#211209'; c.shadowBlur = 6;
    c.strokeStyle = gold; c.lineWidth = 6; c.lineCap = 'round'; c.setLineDash([6, 14]);
    const q = ramp(t, 28.17, 28.7);
    c.beginPath(); c.moveTo(500, 1321); c.lineTo(500 + q * 117, 1321 - q * 58); c.stroke();
    c.restore();
  }
  if (f.turn && f.opacity) {
    c.save(); c.globalAlpha = f.opacity;
    const shade = c.createLinearGradient(0, 1600, 0, H);
    shade.addColorStop(0, '#051a1c00'); shade.addColorStop(1, '#06171df5');
    c.fillStyle = shade; c.fillRect(0, 1600, W, 320);
    c.shadowColor = '#160804'; c.shadowBlur = 12; c.shadowOffsetY = 3;
    text(c, f.caption, 'bold 61px Arial, sans-serif', 540, (f.end ? 1756 : 1800) + (1 - f.opacity) * 20, paper, 984);
    if (f.end) text(c, (fr ? 'Vidéo' : 'Footage') + '  ·  Alexandre Berthaut   /   @beralo007', 'bold 33px Arial, sans-serif', 540, 1844, gold, 960);
    c.restore();
  }
  R.celebrate(c, t - 27.8, W, H);
}
async function render(input, output, lang = 'en') {
  if (!input || !output || !['en', 'fr'].includes(lang)) throw Error('Usage: node scripts/render.js tabletop|showcase:NAME|input.mp4 output.mp4 [en|fr]');
  const variant = input.startsWith('showcase:');
  const table = variant || input === 'tabletop', fr = lang === 'fr';
  const canvas = createCanvas(table ? 1920 : W, table ? 1080 : H);
  const c = canvas.getContext('2d');
  let draw, duration = R.duration;
  if (table) {
    const movie = require('../src/tabletop')(createCanvas);
    const images = movie.assets(), pieces = await loadImage(require.resolve('../src/staunton.webp'));
    let clip;
    if (variant) {
      const { build } = require('../src/film').ChessALaCarteFilm({ E: require('../src/engine') });
      clip = require('../src/showcase').preview(build, input.slice('showcase:'.length), { maxNumber: 3 });
      duration = clip.duration;
    }
    draw = t => movie.paint(c, pieces, images, clip ? clip.actions : actions, t, fr, clip);
  } else draw = t => overlay(c, t, fr);

  // The tabletop replay is silent. The terrace edit keeps its original audio.
  const encoder = spawn('ffmpeg', ['-n', '-loglevel', 'error',
    '-f', 'rawvideo', '-pix_fmt', 'rgba', '-s', canvas.width + 'x' + canvas.height, '-r', '30', '-i', 'pipe:0',
    ...(table ? ['-an'] : ['-i', input, '-filter_complex', '[1:v][0:v]overlay=shortest=1:format=auto,format=yuv420p[v]',
      '-map', '[v]', '-map', '1:a?', '-c:a', 'aac', '-b:a', '160k']),
    '-pix_fmt', 'yuv420p', '-c:v', 'libx264', '-preset', 'fast', '-crf', '17', '-movflags', '+faststart', output],
  { stdio: ['pipe', 'inherit', 'inherit'] });
  const done = once(encoder, 'close');
  // If ffmpeg refuses an existing output, report its exit status instead of EPIPE.
  encoder.stdin.on('error', () => {});
  for (let frame = 0; frame < duration * 30; frame++) {
    draw(frame / 30);
    await new Promise(resolve => encoder.stdin.write(canvas.data(), resolve));
    if (encoder.stdin.destroyed) break;
  }
  encoder.stdin.end();
  const [code] = await done;
  if (code !== 0) throw Error('ffmpeg failed (' + code + ')');
}
render(...process.argv.slice(2)).catch(e => { console.error(e); process.exitCode = 1; });
