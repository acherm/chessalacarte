// node build.js — build the self-contained game and the separate WebGL replay.
const fs = require('fs'), path = require('path');
const rd = f => fs.readFileSync(path.join(__dirname, 'src', f), 'utf8');
const pieces = fs.readFileSync(path.join(__dirname, 'src', 'staunton.webp')).toString('base64');
const logo = fs.readFileSync(path.join(__dirname, 'icons', 'icon.svg'), 'utf8'); // the logo is inlined (tab icon and header), so that the page still stands alone
const html = rd('ui.html').replace('/*__ENGINE__*/', () => rd('engine.js')).replace('/*__AI__*/', () => rd('ai.js')).replace('/*__FILM__*/', () => rd('film.js')).replace('/*__FILMCSS__*/', () => rd('film.css'))
  .replace('/*__REEL__*/', () => rd('reel.js')).replace('/*__TABLETOP__*/', () => rd('tabletop.js').replace('__STAUNTON__', pieces))
  .replace('/*__SHOWCASE__*/', () => rd('showcase.js'))
  .replace('/*__TABLECSS__*/', () => rd('tabletop.css'))
  .replace('__BUILD__', () => new Date().toISOString().slice(0, 16).replace('T', ' ') + ' UTC') // shown in the footer: tells which version a device is running
  .replace('__LOGO_URI__', () => 'data:image/svg+xml;base64,' + Buffer.from(logo).toString('base64')).replace('<!--__LOGO__-->', () => logo.replace('<svg ', '<svg class="logo" aria-hidden="true" ').replace(/id="k"|#k\)/g, m => m.replace('k', 'logok')));
fs.writeFileSync(path.join(__dirname, 'chessalacarte.html'), html);
fs.writeFileSync(path.join(__dirname, 'index.html'), html); // same page under the name GitHub Pages serves by default
// manifest.webmanifest, sw.js and icons/*.png make the page installable as an app when it is served over https
// vendor/peerjs.min.js (PeerJS 1.5.5, MIT) is loaded at run time by the page, only for live play
// vendor/nostr.bundle.js (nostr-tools 2.26.1, Unlicense) is loaded at run time by the page, only when the lobby is opened or a game is listed in it
console.log('chessalacarte.html', html.length, 'bytes');

// Keep the optional 3D player and its textures out of the main game.
const vendor = f => fs.readFileSync(path.join(__dirname, 'vendor', f), 'utf8');
const recordings = Object.fromEntries(['gasp', 'chuckle', 'laugh'].map(name =>
  [name, fs.readFileSync(path.join(__dirname, 'src', 'sound', name + '.wav')).toString('base64')]));
const club = rd('club.html').replace('/*__ENGINE__*/', () => rd('engine.js'))
  .replace('/*__REEL__*/', () => rd('reel.js'))
  .replace('/*__TABLETOP__*/', () => rd('tabletop.js').replace('__STAUNTON__', pieces))
  .replace('/*__TABLECSS__*/', () => rd('tabletop.css'))
  .replace('/*__THREE__*/', () => vendor('stage3d.min.js'))
  .replace('/*__SCORE__*/', () => rd('score.js').replace('/*__VOICE__*/{}', JSON.stringify(recordings)))
  .replace('/*__SET__*/', () => rd('terrace.js').replace('__BAY__', fs.readFileSync(path.join(__dirname, 'src', 'bay.webp')).toString('base64')))
  .replace('/*__ACTOR__*/', () => rd('actor.js'))
  .replace('/*__CLUB__*/', () => rd('club.js').replace('__MODEL__', fs.readFileSync(path.join(__dirname, 'src', 'mia.glb')).toString('base64')))
  .replace('<!--__CREDITS__-->', () => '<!--\n' + vendor('three-LICENSE.txt') + '\n' + vendor('character-LICENSE.md') + '\n-->');
fs.writeFileSync(path.join(__dirname, 'at-the-table.html'), club);
console.log('at-the-table.html', Buffer.byteLength(club), 'bytes');
