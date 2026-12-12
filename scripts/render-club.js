// node scripts/render-club.js output.mp4 [en|fr]
// Needs Playwright, Chrome and FFmpeg. Use the same WebGL scene as the page,
// advancing its playhead once per frame, independent of GPU speed.
const { chromium } = require('playwright');
const { spawn } = require('node:child_process');
const { once } = require('node:events');
const { pathToFileURL } = require('node:url');
const { resolve } = require('node:path');
const R = require('../src/reel');

async function render(output, lang = 'en') {
  if (!output || !['en', 'fr'].includes(lang)) throw Error('Usage: node scripts/render-club.js output.mp4 [en|fr]');
  const fps = 30, width = 1080, height = 1440;
  const browser = await chromium.launch({
    channel: 'chrome', headless: true,
    args: process.platform === 'darwin' ? ['--enable-gpu', '--use-angle=metal'] : ['--enable-gpu']
  });
  let encoder;
  try {
    const page = await browser.newPage({ viewport: { width, height }, reducedMotion: 'reduce' });
    page.on('pageerror', e => console.error(e));
    const file = pathToFileURL(resolve(__dirname, '../at-the-table.html'));
    file.searchParams.set('lang', lang);
    await page.goto(file.href);
    const slider = page.locator('#tableFilm[open] input');
    await slider.waitFor({ timeout: 15000 });
    // Fix the canvas size independently of the transport bar and its CSS.
    await slider.evaluate((input, { width, height }) => {
      input.step = 'any';
      const canvas = document.querySelector('#tableFilm canvas');
      canvas.width = width;
      canvas.height = height;
    }, { width, height });
    const effects = require('../src/tabletop')().soundtrack(R.timeline(R.filmedTurns).actions, 24000);
    const music = require('../src/score').mix(effects);
    encoder = spawn('ffmpeg', ['-n', '-loglevel', 'error',
      '-f', 'image2pipe', '-framerate', String(fps), '-vcodec', 'mjpeg', '-i', 'pipe:0',
      '-f', 'f32le', '-ar', '24000', '-ac', '1', '-i', 'pipe:3',
      '-pix_fmt', 'yuv420p', '-c:v', 'libx264', '-preset', 'fast', '-crf', '17',
      '-c:a', 'aac', '-b:a', '128k', '-movflags', '+faststart', output],
    { stdio: ['pipe', 'inherit', 'inherit', 'pipe'] });
    const done = once(encoder, 'close');
    // Let FFmpeg report a closed pipe or an existing output file.
    encoder.stdin.on('error', () => {});
    encoder.stdio[3].on('error', () => {});
    encoder.stdio[3].end(Buffer.from(music.buffer));
    for (let frame = 0; frame < R.duration * fps && !encoder.stdin.destroyed; frame++) {
      const jpeg = await slider.evaluate((input, t) => {
        input.value = t;
        input.dispatchEvent(new Event('input'));
        return document.querySelector('#tableFilm canvas').toDataURL('image/jpeg', .97).split(',')[1];
      }, frame / fps);
      await new Promise(resolve => encoder.stdin.write(Buffer.from(jpeg, 'base64'), resolve));
    }
    encoder.stdin.end();
    const [code] = await done;
    if (code !== 0) throw Error('ffmpeg failed (' + code + ')');
  } finally {
    if (encoder && encoder.exitCode === null) encoder.kill();
    await browser.close();
  }
}
render(...process.argv.slice(2)).catch(e => { console.error(e); process.exitCode = 1; });
