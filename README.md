# Chess à la Carte

Classical chess where each turn starts by drawing a card: a number `n` gives `n` moves in a row,
Skip loses the turn, Reverse swaps the players' colours, +2 puts two captured pieces back on the board.

The name says two things. It is chess played **with cards**; and it is a game composed **à la carte**:
each rule is an option (highest number, kind of deck, pile or hand, how the game is won, what a check
does to a series…), and each combination of options is a variant that can be played at once, against
the computer, a friend or anyone in the lobby. That space of variants is modelled (`chessalacarte.uvl`,
`RULES.md`, `AMBIGUITIES.md`, the Lean formalization, the simulation campaigns in `sim/`) and is the
subject of research on one question: **which features, and which combinations of them, make the most
interesting variants of Chess à la Carte?**

The idea comes from [a video](https://www.instagram.com/reel/Ddg737mMDe8/) in which chess is played with UNO® cards;
its demonstration game is the reference test case here. UNO is a trademark of Mattel;
this project is not affiliated with or endorsed by Mattel. Where the documents below mention Uno, it is
to compare a rule with the card game it was borrowed from.

| File | What |
|---|---|
| `chessalacarte.html` | The game, one self-contained page (open it in a browser). By default it plays the video's rules with number cards capped at 3 (the video has 4s) and only asks for the opponent (another person, or a random / greedy / smart AI); every rule variant is under a collapsed "Advanced options" section, "Replay the video game" and "Try Giri's line" buttons. Deep links: `chessalacarte.html#demo`, `#giri&win=kingCapture`, `#p0=smart&p1=smart&deck=tame`. |
| `RULES.md` | Normative rules, shared by the JS engine and the Lean model, with the reference traces (§7). |
| `AMBIGUITIES.md` | Every question the video leaves open, the options, the choice made. |
| `chessalacarte.uvl` | Feature model of the variation points (implemented or only identified). Not yet checked with a UVL parser. |
| `lean/` | Lean 4 formalization (see `lean/README.md` or the section below). |
| `src/engine.js`, `src/ai.js`, `src/ui.html`, `build.js` | Sources; `node build.js` regenerates `chessalacarte.html`. |
| `src/reel.js`, `src/tabletop.js`, `src/tabletop.css`, `src/staunton.webp` | The 30-second tabletop replay (`#tabletop`). The silent animation draws the chessmen, board and cards on a canvas. |
| `at-the-table.html` | Self-contained 3D replay with Mia. Open directly or choose **Discover → Watch Mia play in 3D**. |
| `src/club.html`, `src/club.js`, `src/actor.js`, `src/mia.glb` | WebGL scene, camera, character and hand animation for the 3D replay. The sources and licenses for the character and Three.js are listed in [vendor/README.txt](vendor/README.txt). |
| `scripts/render-club.js` | Optional portrait MP4 export of Mia’s replay. |
| `scripts/render.js` | Optional MP4 export of the animation or a local annotated edit of the original footage. |
| `src/film.js`, `src/film.css` | "Animated explanation" in the Discover menu (`chessalacarte.html#film`; the files keep the name "film"): the video's game as an animation in plain HTML/CSS/JS. One scene, seen from one side of the table: the far player faces the viewer behind the board, draws cards, shows them and moves the pieces by hand; of the near player only the hands are seen, coming from the bottom of the picture. The script is run by the engine, so the film shows only what the rules accept. "Animated explanation of the configured variant" (in the advanced options) shows, with the same animation, an example game for whatever rules are selected (hands of cards, matching rule and Wild cards included): the computer plays a dozen short games against itself and the liveliest one is kept. |
| `test/test.js` | `node test/test.js`: perft checks of the move generator, the video game, Giri's line under each variant, cards drawn while in check. |
| `sim/` | `node sim/analysis.js` (exhaustive first-turn facts, section D for `firstTurn = one`), `sh sim/all.sh 400` (AI-vs-AI campaign → `results.json`, `results.md`; about one hour on 16 cores). `sim/BATCH2.md`: design of the next campaign, with the literature it draws on. |

## Watch Mia play in 3D

Open **Discover → Watch Mia play in 3D** or [at-the-table.html](at-the-table.html).
You sit opposite Mia on a seaside terrace. She plays White until Reverse swaps
your colours. Turn on sound for the laughter, the card and piece sounds and
a short swing accompaniment.
The chess engine supplies the moves. The hands, pieces, captions and camera use
a shared clock, so you can pause or drag the timeline to examine a capture.
On +2, Mia returns the queen to f3 and then the bishop to d5, in the order
shown in the original recording.

Run `node build.js` to rebuild both game pages and the separate 3D replay.
The replay contains its own model, textures, sounds and renderer. It can run from
a local file in a browser with WebGL 2. Open `at-the-table.html?lang=fr` for
French or use `?lang=en` for English. The controls work as in the tabletop replay.

The terrace is built in `src/terrace.js` with a [generated background](src/bay.md).
Mia’s captured thinking, shrugging, laughing and clapping gestures blend into
the hand animation. `src/score.js` mixes the music and [recorded reactions](vendor/README.txt)
with the board sounds and drives her jaw from the strength of the recordings.
The short lines in quotation marks are captions.

## Watch the tabletop replay

Open **Discover → Watch the tabletop replay** or load `chessalacarte.html#tabletop`.
You start on the near side with Black. Watch the captured queen come back on +2,
then follow her as Reverse gives you White. The replay uses the six draws in §7.1 of
`RULES.md`. To see a different game, use the variant preview below.

Click the picture or press Space to pause. The arrows step between draws. Drag the
timeline to inspect a landing. The speed button cycles through 1×, 1.5× and 0.75×.
The deck, face-up card and discard pile stay to the right of the board, including
during Reverse. This replay is silent. Reduced-motion mode starts paused. English and French
follow the language selected in the game.

### See your variant in action

Open **Discover → See your variant in action** or use the same button under
**Configure the rules**. **Your rules** follows the current form. The other
entries show examples without changing the form or playing moves in your game.
**Another game** simulates a fresh example locally with the selected rules.
The preview shows both hands of its own demonstration game. It never uses the
hands of a live match.

Try `chessalacarte.html?lang=fr#showcase=match` for the forced draw that wins
the game, `#showcase=last` to win with a Skip, or `#showcase&src=separate&max=3`
for two independent decks. Each player keeps their deck when colours swap.
The other sample names are `decks`, `hand`, `wild`, `capture`, `escape`, `skip`,
`free` and `decline`.

`src/showcase.js` combines teaching lines, reproducible deals and short simulations.
The game engine validates moves through the same event builder as the illustrated
explainer. A preview highlights one interaction and may end before the game is
over. Longer examples start at the last seven turns with their actual positions
and hands. The selection favours relevant events without guaranteeing that
every rule in a combination will occur. Run `node test/test.js` to check the
scenarios. With Chrome and Playwright installed, run `node build.js` then
`node test/variants-browser.js` for the browser checks.

### Optional video export

Both exporters need FFmpeg with libx264. Run from the repository root and
choose a new output filename each time. Use `fr` or `en` for the captions.

For Mia’s 1080 × 1440 replay at 30 fps, install Chrome and the Node package
`playwright`. Build the HTML first, then run

```sh
node scripts/render-club.js mia.mp4 en
```

For the tabletop animation and annotated footage, install the Node package
`@napi-rs/canvas` (tested with 0.1.100).

```sh
node scripts/render.js tabletop tabletop.mp4 en
node scripts/render.js showcase:match match-fr.mp4 fr
node scripts/render.js reel-Ddg737mMDe8/Ddg737mMDe8.mp4 terrace-fr.mp4 fr
```

The first two commands produce silent 1920 × 1080 animations. Replace `match`
with any sample name from the preview. The third
uses a local copy of Alexandre Berthaut’s original 1080 × 1920, 30 fps reel. Its
captions and highlights are timed to that recording. The queen touches down first
on the filmed +2. The tabletop follows the written trace, bishop first. The position
after both placements is identical. The footage and MP4 exports stay outside Git.

## Live play with a friend (peer-to-peer, same mechanism as ASHFALL / FIFAcher)

Opponent "A friend, live (with a code)": one player clicks "Create a game" and gets a 4-character
code (or an invitation link, `…#join=CODE`); the other enters the code. Both boards then update as
moves are made.

- **How**: WebRTC data channel through [PeerJS](https://peerjs.com) 1.5.5 (vendored in `vendor/`, MIT,
  loaded only when live play is used). The free PeerJS broker is used for signalling only; the ICE
  configuration (Google STUN, Open Relay TURN) is the one of ASHFALL's `netplay.js`. No server of ours.
- **Protocol**: the host is P0 and its copy of the game is the reference. On connection it sends the
  whole game (settings, seed, actions); afterwards each side sends its actions one by one, numbered.
  Anything out of step triggers a resend of the whole game. The host chooses the rules; "New game" or
  opening a saved game on the host's side is pushed to the guest.
- **Watching**: with the same code, "Watch" (or the host's spectator link, `#watch=CODE`) opens the game on the
  normal page without the ability to play. Spectators connect to the host, who sends them the game and then every
  action of both players. Up to 30 at a time; hands stay hidden on their screen, but like the guest they receive
  the whole game state.
- **When the two browsers cannot reach each other** (typically a phone on a mobile network): the
  free TURN relay of the ICE configuration no longer answers (checked in December 2026: no relay
  address is handed out), so a direct connection is not always possible. If it has not opened after
  6 seconds, the guest asks for the same game through the Nostr relays of the lobby and the game is
  played that way: the same messages (`init`, `act`, `sync`), each in a short-lived signed event (kind
  21078, topic `chessalacarte-g-<code>`, addressed to the other browser's key). The page says so under
  the connection status. Events can be lost, so every 5 s each side says how many actions it holds and
  a difference that lasts makes the host send the whole game again; 30 s without news closes the
  connection. A host therefore listens on the relays as soon as its game has a code, listed or not;
  and a relayed game, card order included, can be read on the relays by whoever knows its code.
  `localStorage['chessalacarte.nortc'] = '1'` forbids the direct connection, to try this path.
- **Reconnection**: if the guest drops, the host keeps the code alive and the guest can join again and
  receives the current game. If the *host* closes the page, the session is gone; the game is still in
  the host's saved games and can be reopened after creating a new live game.
- **Limits**: both browsers hold the whole game including the card order, as with links. Checked with
  two frames in one headless Chrome through the real broker (create, join by link, six turns in sync,
  new game pushed, leave and rejoin); not checked across two different networks or on phones.

## Lobby: play with anyone, watch games, played games (no server of ours)

The lobby is a view of its own, shown instead of the board: the "Lobby" button of the header, "Play
online: lobby" in the Game panel, or the address `chessalacarte.html#lobby`. It lists the public games
in three columns: those waiting for an opponent (Join), those being played (Watch) and those that are
finished (Open). "Play with anyone" creates a live game and lists it; the first person who clicks Join
plays it. Games created with "Create a game" (a friend's code) are never listed.

- **Rules, à la carte**: in the lobby the logo is the map of the rules. Each of its parts stands for
  one field of the rules form; a click on it (or on its name under the logo) changes nothing but opens
  that rule's card: one or two sentences on what the rule is for, and all its choices as buttons, the
  current one highlighted and the default one marked (for the highest number card: 1 to 9). The logo
  shows the state: the left badge is the
  highest number card, the right badge (≡ for the shared pile, 2 for separate decks, 7 for a hand of 7) and the cards behind are the "Pile or hand" rule, the piece is the
  way to win (it turns into a red king when kings can be captured), and the six squares are the other
  cards, playing without a card, the last chance when checkmated, checks in a series, Skip / +2 when in
  check and the length of a series (green or amber when not the default). Under the card, the text of
  the rules is rewritten at each choice,
  with what differs from the original game in green. "Configure the rules" (the same form as in the
  Game panel, moved from one view to the other) is still there. A listed game shows how many rules
  differ from the defaults, and which.
- **Against the computer**: "Play against the computer" in the lobby starts a game on this page only,
  with the level and the rules chosen there. Nothing is published.
- **Elsewhere in the page**: the "Discover" menu of the header holds, in this order, "How to play Chess à la Carte?" (the animated
  explanation of the video's game), "Watch Mia play in 3D", "Watch the tabletop replay", "See your variant in action", "Replay the game of the Insta video", "Try Giri's line (and discussions on the rules)"
  and "Guided tour of the variants (and how to configure Chess à la Carte)". The replay and Giri's line open a short context panel first: where
  the line comes from and what the selected rules make of it, then a button plays it on the board; once Giri's line has been played, the panel
  recalls that this objection motivated the exploration of variants, and offers the tour. The link to the video is in that panel, in the tour,
  in the animation and in the rules list (these entries were in the Game panel); the
  opponent "Anyone, online (lobby)" of the Game panel leads to the lobby.
- **Status**: a dot and a line say how many relays are reached; a card says where this page stands
  (listed and waiting, with Cancel; connecting; in a live game; refused). The board comes back by
  itself when a game starts, when one is watched or when a played game is opened. Once the lobby has
  been visited, the page stays in touch with the relays and the header button shows how many games
  can be joined; before that, the page contacts no relay.

- **How**: the lists are kept on public [Nostr](https://github.com/nostr-protocol/nips) relays: free
  WebSocket servers that store small signed messages and send them to whoever subscribes to a topic.
  The page talks to several at once (`RELAYS` in `src/ui.html`; replaceable with
  `localStorage['chessalacarte.relays'] = '["wss://…"]'`). The game itself still goes from browser to
  browser through PeerJS, exactly as with a friend: the lobby only carries the 4-character code.
- **Events**: kind 30078 (application data, an author's new event replaces the previous one with the
  same `d` tag). An *announcement* per player, topic `chessalacarte-lobby-1`:
  `{ s: seek | live | over | gone, code, name, opp, rules, turn, wait }`, sent again every 45 s and
  ignored by the page once older than 2 minutes, so a closed page leaves the lobby by itself. A
  *record* per finished game, topic `chessalacarte-games-1`: `{ g: the serialized game, names, date }`.
- **Identity**: a name typed in the lobby (optional, 20 characters) and a signing key made by the
  browser on first use; both stay in the browser's storage. There is no account: a new browser is a
  new player.
- **What is checked**: signatures; and a record is listed only if the engine replays it to its end,
  so the result shown is the result of the moves, not what the author claims. Names are free text.
- **A listed game has two seats**: once two players are connected, another browser that tries the code
  is told the game is full (it can watch). With a friend's code the old behaviour is kept: a new
  connection replaces the previous one.
- **Limits**: anyone can write to the relays, so the lists can be spammed and nobody can be banned; a
  relay may throttle, forget records or disappear; the two players' browsers connect directly, so each
  can learn the other's IP address; the host's copy of the game is still the reference and both
  browsers hold the order of the cards. A lobby with ratings or enforced hidden cards needs a server.
- **Checked** with a stand-in relay on the local machine and five separate headless Chrome profiles
  through the real PeerJS broker: create, list, join, the second joiner refused, watch, a whole game
  played, its record listed and opened in a fresh browser, a forged record ignored, the entry leaving
  the lobby when the host leaves, French. **Not checked against the public relays** of the default list.

## Saved games and remote play (works on GitHub Pages, no server)

A game is fully determined by its settings, its shuffle seed and its list of actions; the engine can
turn that into a short URL-safe text and rebuild the game from it (`serialize` / `deserialize`).

- **Saved games**: every game is saved automatically in the browser (last 30), listed under
  "Saved games" with Open / Delete. This storage is per browser; nothing is uploaded.
- **Links**: "Copy a link to the current game" gives a URL that reopens the game anywhere.
- **Game files**: under "Saved games", "Download this game" writes the current game as a JSON file and
  "Load a game file" opens such a file (the game can be continued if it is not over). The format
  (`"format": "chess-a-la-carte", "version": 1`): `rules` (only what differs from the defaults), `seed`
  (the shuffle) and `actions` (the engine's action codes, in order) rebuild the game exactly; `date`,
  `players`, `result` and `turns` (card and moves of each turn, in algebraic notation) are there for
  people and other tools and are ignored by the loader. A file whose actions are not legal is refused,
  with the number of the first action that fails. In code: `exportGame(G, meta)` / `importGame(text)`.
  "Download all" writes every saved game in one file (`"games": [...]`, each entry as above); loading
  such a file adds the games to the saved games (a longer version already saved is kept) and opens the
  most recent one (`exportGames(list)` / `importGames(text)`).
- **Installable as an app**: `manifest.webmanifest`, `icons/` and `sw.js` let Chrome (and other
  browsers) install the page from its https address; an "Install the app" link appears in the footer
  when the browser offers it. The service worker serves the network first and keeps a copy, so the
  installed app also starts without a connection (live play still needs one). The logo
  (`icons/icon.svg`: a card, a board, a pawn) is inlined in the page by `build.js`; the PNG icons are
  renderings of it. Clicking the title goes back to the page as it opens.
- **Rules that follow the settings**: the "Rules" list is written from the rules of the game on screen
  (new, saved, loaded or live). What differs from the original game (the video: shared pile, numbers
  1 to 4, Skip / Reverse / +2, checkmate) is shown in green, with the number of differences next to
  the title. If the settings are changed during a game, a line says the list describes the game in
  progress.
- **Hands of cards are hidden**: in the hand variants a player sees only their own cards; the other
  hand is shown face down with its number of cards. On a shared screen (two people, one device) both
  hands are face down and the player to act asks for theirs ("Show the cards of P0"); they are hidden
  again when the turn passes. "Hands of cards: Open" in the advanced options shows both hands (never in
  a game with a friend or in the lobby). Hands are shown when the game is over. This is what the page
  displays, not a protection: the browser still holds the whole game.
- **Looking back**: once something has been played, ⏮ ◀ ▶ ⏭ above the cards (or the left / right
  arrow keys) show the board, cards and log at any earlier action of the game. Nothing can be played
  while looking back, and the computer waits; going to the end resumes the game. In a live game, an
  action that arrives brings the page back to the present.
- **Remote play, turn by turn**: choose the opponent "A friend, by link". After your turn the page
  shows a link to send (mail, chat…); your friend opens it, sees the board from their side, plays,
  and sends back the link the page gives them. Opening an outdated link does not rewind a game the
  browser already knows.
- The link is offered only once your turn is finished (never mid-turn), with "Copy link", a "Send…"
  button on devices that have a share sheet, and a field to paste the link you received.
  Links always use the https address of the site.
- **Limit**: a link contains the whole game, including the order of the pile (and both hands in the
  hand variants), so a curious player can look ahead. Preventing that needs a server that deals the cards.
- **Publishing**: `node build.js` also writes `index.html` (identical to `chessalacarte.html`); commit it
  to a repository with GitHub Pages enabled and the game is online, links included.

Checked: exact round trips in `test/test.js`, and a game exchanged between two separate headless
Chrome profiles (P0 plays, P1 opens the link and plays, P0 opens the reply, a stale link is ignored).
Real-time play is the subject of the two sections above.

## The video game as a test case

`3: e4 Bc4 Qh5 · 4: Nf6 Nxh5 b5 bxc4 · +2: B@d5 Q@f3 · Reverse · Skip · 1: Qxf7#` is accepted by the
engine under the default rules and ends with P1 (who started as Black) winning by checkmate. It is
checked in `test/test.js`, replayable in the page, and was also played through real click events in
headless Chrome.

## Giri's remark

"With 4 moves Black could just take the king" is true only if kings can be captured.
Exhaustive search (`sim/analysis.js`):

- Video position, Black to play a "4": **no forced checkmate** under any checkmate-based reading;
  a king capture exists (`e6 Qf6 Qxf2 Qxe1`, also `c6 Qb6 Qe3 Qxe1`).
- "King capture is forbidden" alone does not settle it: after `Qxf2+` Black still has a move to
  play while White is in check, which classical chess never allows. One more rule is needed; three are
  implemented (a check ends the series — default; only the last move may check; checks do not stop
  the series). See `AMBIGUITIES.md` §1.
- From the initial position the first card wins by force iff it is ≥ 4, whatever the reading:
  `e3 Qf3 Bc4 Qxf7#`, or `Nc3 Nd5 Nf6 Nxe8` with king capture. No forced win with 1, 2 or 3 (proved).

## Do games end too quickly?

Depends entirely on who plays. Turns = cards applied; 400 games per row for random/greedy,
200 for smart (100 with the full deck). Full table: `sim/results.md`.

| Players | Deck | Win rule | Median turns | Over within 4 turns | Draws (300-turn cap) |
|---|---|---|---|---|---|
| random vs random | 1–4 (video-like) | checkmate | 194 | 0% | 27% |
| random vs random | 1–4 | king capture | 62 | 0% | 1% |
| greedy vs greedy | 1–4 | checkmate | 41 | 0.3% | 1% |
| greedy vs greedy | 1–4 | king capture | 13 | 4% | 0% |
| **smart vs smart** | **1–4** | **checkmate** | **6** | **43%** | 0% |
| smart vs smart | 1–4 | king capture | 4 | 52% | 0% |
| smart vs smart | full Uno 0–9 + wilds | checkmate | 2 | 89% | 0% |
| smart vs smart | tame (mostly 1s, few 2s/3s) | checkmate | 19 | 1% | 0% |
| smart vs smart | 1–2 only | checkmate | 23 | 0% | 0% |
| smart vs random | 1–4 | checkmate | 11 | 27% | 0% (smart wins 200/200) |

What the numbers say:

1. **Random players never finish**: they cannot mate. So random play is useless for answering the question.
2. **Players who look for mates finish almost at once.** With the video-like deck, smart vs smart
   lasts a median of 6 turns; 166 of 200 games were decided by a "4" card, 27 by a +2 (drop mate).
   In that sample 19% ended on the very first card (expected value 1/7 ≈ 14%; the excess is sampling
   noise — the shuffle is uniform over 20 000 seeds).
3. **The check rule hardly matters** (median 5–6 turns for the three checkmate readings and for
   "card mate"); king capture is a little faster (4).
4. **A full Uno deck is not a game**: 47% of games end on card one, median 2 turns, and the first
   player wins 68%.
5. **Capping the numbers at 2–3 gives real games** (median ~20 turns) — but then the **+2 becomes
   the killer card**: 186 of 200 "1–2 only" games ended with a drop mate. Dropping a queen next to the
   king, supported by a second dropped piece, is a mate that needs no preparation.
6. First-player advantage with the video-like deck: 56%–44% (smart vs smart).

Caveats on these numbers. The smart AI's *attack* is exact within its node budget: if a forced
mate (or king capture) exists in the current series, it plays it. Its *defence* is heuristic: it
avoids positions where the opponent has a forced win with a number card up to 4 moves long (3 with
the full deck), within a node budget, and it does not look for the opponent's drop mates at all.
A perfect defender would last longer, especially against +2; how much longer is not measured.
The bound from the exhaustive analysis still stands: only 5 of White's 20 first moves, and 167 of 380
two-move openings, survive a Black "4".

Suggested fixes, by expected effect (only the first is measured):
- no card above 3, or above 2 (measured: median 19–23 turns);
- restrict +2: drops may not give mate, or not give check, or only land on your own half (engine options
  `dropCheck`, `dropZone`, `RULES.md` §5.1; no control in the page yet, effect not measured);
- first series of each colour limited to one move (engine option `firstTurn = one`, `RULES.md` §6.6; no
  control in the page yet, effect not measured).

## Optional card, hands of 7, Uno rules and Uno win (second iteration)

Three further variation points (`RULES.md` §6, `AMBIGUITIES.md` §12), selectable in the page under
"Cards" and "Without a card": the card is optional (else one ordinary move); each player holds 7 cards
and chooses; with hands, Uno's matching rule applies and emptying the hand is a second way to win.

Smart vs smart, default chess rules, 200 games per row:

| Cards | Deck 1–4: median turns | P0 wins | Tame deck: median turns | Ended by Uno win |
|---|---|---|---|---|
| pile, card mandatory (base game) | 6 | 56% | 19 | — |
| pile, card optional | 6 | 56% | 19 | — |
| hand of 7, refill | **1** | 75% | 10 | — |
| hand of 7, refill, card optional | 1 | 76% | 11 | — |
| hand of 7, Uno matching | 1 | 76% | 20 | — |
| hand of 7, Uno matching + Uno win | 1 | 76% | 15 | 40% (tame), 3% (1–4) |
| hand of 7, Uno matching + Uno win, card optional | 1 | 78% | 17 | 27% (tame), 3% (1–4) |

- **Hands make the "too quick" problem much worse if the deck has 4s.** A first card of 4 wins by
  force, and a 7-card hand contains a 4 about two times out of three: 68% of the refill games ended
  on turn 1, and the first player won 75% overall. With a pile, a turn-1 win needs the 1-in-7 draw.
- **With a tame deck (nothing above 3) hands give playable games**, shorter than with a pile under
  refill (10 vs 19 turns: you choose when to use your +2) and about as long under Uno matching (20),
  where the right card is often not playable.
- **Uno win is a real second victory route only with a tame deck**: 40% of games end by emptying the
  hand, against 3% with the 1–4 deck where the board is decided first.
- **Making the card optional slows the Uno race** (27% instead of 40%): declining a card under Uno
  rules means drawing one.
- **"Pile, card optional" shows no effect here, by construction**: the smart AI always draws unless it
  already has a mate in one, so its games are identical to the base game. Whether a strong player
  should decline more often is not measured.
- **Dead cards probably clog a refilled hand.** Greedy players with "refill, card optional" never play
  a Skip or Reverse when they can move without a card, and 18% of their games reach the 300-turn cap
  (none do with a mandatory card). I did not inspect the hands to confirm that this is the cause.

The smart AI's card choice is heuristic (it plays a winning card if one exists, otherwise compares
the positions each card leads to, with a small cost for spending big numbers and a bonus for shedding
cards in a Uno race). It does not model the opponent's hand beyond its size.

## Is checkmate final? (third iteration)

Optional rule "When checkmated → last chance" (`RULES.md` §6.4, `AMBIGUITIES.md` §13): the mated player
still gets a card. A number ≥ 2 may save the king — the king may stay in check between the moves and
must be safe at the end — and so may a +2 that interposes a returned piece. 1, Skip and **Reverse never
save**: a checkmate is not handed over to the opponent.

| Smart vs smart, pile, card mandatory | Checkmate final | Checkmate escapable |
|---|---|---|
| Deck 1–4: median turns | 6 | 11 |
| Deck 1–4: over within 4 turns | 43% | 21% |
| Tame deck: median turns | 19 | 24 |

Games roughly double in length with the 1–4 deck. In all 200 games of each deck, the card on which the
mated player finally lost was a 1, Skip, Reverse or +2 — never a 2, 3 or 4: with two or more moves a
rescue was always found. A mate is thus a win with the probability of those cards (about 4/7 with the
1–4 deck), and the AIs — which still value a mate as a win — are not tuned for this rule.

## Highest number card (fourth iteration)

Advanced option "Highest number card", 1 to 9 (`RULES.md` §6.5). The video uses 4; **the page defaults to 3**, the highest value for which the first card cannot win by force (table below): the deck has 8 copies of
each number up to it, plus 8 Skip, 8 Reverse, 8 +2. Smart vs smart, video rules otherwise, 200 games per value:

| Highest number | Median turns | 10%–90% | Over on turn 1 | Over within 4 turns | First player wins |
|---|---|---|---|---|---|
| 1 | 126 | 75–213 | 0% | 0% | 54% |
| 2 | 30 | 19–46 | 0% | 0% | 46% |
| 3 | 17 | 9–32 | 0% | 2% | 47% |
| **4 (video)** | **6** | 1–18 | 19% | 43% | 56% |
| 5 | 3 | 1–10 | 29% | 67% | 57% |
| 6 | 2 | 1–9 | 36% | 71% | 62% |
| 7 | 2 | 1–8 | 42% | 78% | 66% |
| 8 | 2 | 1–6 | 47% | 84% | 67% |
| 9 | 1 | 1–6 | 51% | 86% | 69% |

- **The cliff is between 3 and 4.** Up to 3 no game ends on the first card and the first player has no
  measurable advantage; from 4 on, the first card wins by force whenever it is ≥ 4 — probability
  (max − 3)/(max + 3) with this deck, i.e. 14% at 4 and 50% at 9, which the turn-1 column tracks
  (the 19% at 4 is sampling noise, see above).
- **From 4 upwards almost every game is decided by a card ≥ 4**; with 1 to 3 most games end on a +2
  drop mate instead (171, 161 and 133 of 200).
- **With 1** the game is slow (median 126 turns) but still decisive: only 1% draws.
- Greedy players are much less sensitive (median 113 turns at 1, about 40 from 4 to 9): the effect
  comes from players who actually search for mates.

Same caveats as before: the smart AI's defence is heuristic and it does not anticipate drop mates.
For values above 5 it also searched less deeply (node budget), so those games may be slightly longer than optimal play.

## Lean formalization (`lean/`, Lean 4.29, no Mathlib)

`cd lean && lake build` succeeds with no `sorry` and no declared axiom. `step : Config → State → Action → Except String State`
is the executable transition function; the deck is not modelled (the trace supplies each drawn card, so results hold for any deck).

- **Checked by evaluation (`native_decide`, `Traces.lean`)**: the video game (`demo_accepted_P1_wins`,
  `demo_is_checkmate`); the four rows of Giri's table (`giri_kingCapture`, `giri_endsSeries`,
  `giri_lastOnly_rejected`, `giri_lastOnly_as_last`, `giri_free`); `scholars_mate` in all 12 checkmate
  configurations; Skip / 0 / +2 / Reverse drawn while in check; e.p., castling, Wild.
- **Proved for all configurations, states and actions (`Theorems.lean`)**:
  persons strictly alternate (`step_turn`, `reachable_toAct`); Reverse changes neither board nor side
  to move (`reverse_board`); in checkmate mode both kings stay on the board (`reachable_kings`), the
  side not to move is never in check at a turn boundary (`nonmover_not_in_check`), and the side to
  move always has a legal move, i.e. mate/stalemate is never detected late (`reachable_live`);
  under king capture a win is always a king-capturing move by the winner (`kingCapture_win`).
  The "kings stay" result for chess moves holds because legality is *defined* to require it; the
  no-check invariant is a genuine induction over the rules.
- **Not proved** (comments marked UNPROVED): "exactly one king left after a king-capture win";
  completeness of the pruning used to decide whether drops can resolve a check.
- The JS engine and the Lean model were written independently from `RULES.md` and agree on the shared
  reference traces; they are not otherwise cross-tested, and differ on one excluded configuration
  (`lastOnly` with optional series length).

Formalizing turned up 13 spec issues (`lean/SPEC_ISSUES.md`). Two were real contradictions and are now fixed:
- *Reverse and en passant*: clearing the e.p. right on Reverse would let a Reverse **checkmate the person
  who just gave check** when the only answer was an e.p. capture. Reverse now leaves the position untouched.
- *A drop that gives check while the dropper is still in check*: "check ends the drop phase" contradicted
  "the phase cannot end in check"; the JS engine could in principle have ended such a turn with the
  player still in check. The phase now continues until the dropper's check is resolved.

## More than two players?

Not implemented. Two designs that fit the rules are sketched in `AMBIGUITIES.md` §11 and in the UVL
model: two teams alternating, or — closer to Uno — an odd number of players with colours rotating
each turn and "whoever delivers mate wins", where Reverse and Skip get their Uno meaning back.

## AIs

- **random**: uniform over legal actions.
- **greedy**: plays a mate-in-one / king capture if a single action gives it, else the biggest capture, else random.
- **smart**: exact depth-first search for a win inside the current series (transposition set, node
  budget); otherwise beam search over the series, scoring final positions by material, hanging pieces
  and the probability that the opponent's next card gives a forced win. Looks for one- and two-drop
  mates on +2. Picks Reverse on a Wild when far behind.

## Languages

The page is in English and French. French is chosen when the browser's preferred language is French;
the FR / EN switch in the header overrides this and is remembered in the browser, and `?lang=fr` or
`?lang=en` in the address forces a language (useful in a shared link). In French, moves are written
with French piece letters (R D T F C). English is the source text in `src/ui.html`; the `FR` table
maps each English string to its translation.

## Sharing a set of rules

"Copy a link to these rules" (Advanced options) gives an address that opens the page with the rules
chosen there, e.g. `…/chessalacarte/#src=refill` for a hand of 7 cards, or `#src=refill&max=4&esc=card`.
Keys: `max`, `deck`, `src`, `free`, `esc`, `win`, `chk`, `eva`, `all`, and `p1` for the opponent;
values are those of the corresponding options. Add `?lang=fr` before the `#` to force French.

## Disclaimer

Chess à la Carte is an independent, non-commercial fan project. UNO® is a registered trademark of
Mattel, Inc.; this project is not affiliated with, sponsored by or endorsed by Mattel. "Uno" appears
here only to describe the card mechanics the idea borrows (numbers, Skip, Reverse, +2, Wild). The
page uses no Mattel artwork or logo. The idea comes from the video linked above, which is not part
of this repository.

## Tour of the variants

"Tour of the variants" (or the address `…/chessalacarte/#tour`) opens a guided tour in 11 steps.
Each step explains one rule variant, sets the corresponding options and replays a short line on the
board (or, for the hands of cards, lets you play against the AI). "Play with these rules" keeps the
variant of the current step; "Close" gives back the settings you had before.
