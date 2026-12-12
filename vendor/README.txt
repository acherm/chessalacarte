PeerJS 1.5.5 — https://github.com/peers/peerjs — MIT License
Copyright (c) 2015 Michelle Bu and Eric Zhang, http://peerjs.com
File taken unmodified from https://cdn.jsdelivr.net/npm/peerjs@1.5.5/dist/peerjs.min.js

nostr-tools 2.26.1 — https://github.com/nbd-wtf/nostr-tools — Unlicense (public domain)
File taken unmodified from https://cdn.jsdelivr.net/npm/nostr-tools@2.26.1/lib/nostr.bundle.js
Used by the lobby only, to make a key and to sign and check the events exchanged with the relays.

stage3d.min.js — Three.js r166 (0.166.1), including GLTFLoader, SkeletonUtils.clone
and BufferGeometryUtils.mergeGeometries. See three-LICENSE.txt (MIT) and
https://github.com/mrdoob/three.js/tree/r166
Only the 3D replay embeds this bundle. To regenerate it with three@0.166.1 and
esbuild@0.25.12 installed locally, run from the project root

  node_modules/.bin/esbuild vendor/stage3d.entry.mjs --minify --bundle --supported:template-literal=false --global-name=Stage3D --outfile=vendor/stage3d.min.js

src/mia.glb — adapted from models/mia_smart.glb in Rohit Biradar’s Avatar Studio
https://github.com/memoriesrohit/avatar-studio/tree/2fd9ec82fbe1613d40ae38aadcca3f410725f740
The original character is f005 from the Microsoft Rocketbox Avatar Library
https://github.com/microsoft/Microsoft-Rocketbox
See character-LICENSE.md for both MIT notices. The model retains the T-shirt,
head, hair, hands, selected face shapes and upper-body rotations from Think,
Laugh, Clap and Shrug. src/actor.js blends these gestures with the chess poses.
The model also keeps the original wrist and hand mesh for the near player.

The following Freesound recordings are CC0. The excerpts in src/sound have
been trimmed, filtered and converted to mono 24 kHz signed 16-bit PCM.
https://creativecommons.org/publicdomain/zero/1.0/

chuckle.wav — short - female - laugh - chuckle - giggle - AIFF 24 bits by amoyssiadis
https://freesound.org/people/amoyssiadis/sounds/397673/
gasp.wav — Female Gasp by kanyonwyvern
https://freesound.org/people/kanyonwyvern/sounds/740310/
laugh.wav — Woman, female, laughing, giggling.wav by SpliceSound
https://freesound.org/people/SpliceSound/sounds/218310/
