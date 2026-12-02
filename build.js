// node build.js — inlines src/engine.js and src/ai.js into src/ui.html → chessalacarte.html (single self-contained page)
const fs = require('fs'), path = require('path');
const rd = f => fs.readFileSync(path.join(__dirname, 'src', f), 'utf8');
const html = rd('ui.html').replace('/*__ENGINE__*/', () => rd('engine.js')).replace('/*__AI__*/', () => rd('ai.js'));
fs.writeFileSync(path.join(__dirname, 'chessalacarte.html'), html);
fs.writeFileSync(path.join(__dirname, 'index.html'), html); // same page under the name GitHub Pages serves by default
// vendor/peerjs.min.js (PeerJS 1.5.5, MIT) is loaded at run time by the page, only for live play
console.log('chessalacarte.html', html.length, 'bytes');
