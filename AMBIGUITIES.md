# Chess à la Carte — ambiguities, edge cases and how they are handled

The video fixes very little. This file lists what it *does* fix, every question it leaves open that
came up while implementing (`src/engine.js`) and formalizing (`lean/`) the game, the options, and the
choice made. "Impl." says whether the alternative is selectable in the engine/UI.
The same variation points are in `chessalacarte.uvl`.

## What the demonstration game establishes

| Observation in the video | Rule inferred |
|---|---|
| "3" → e4, Bc4, Qh5; "4" → Nf6, Nxh5, b5, bxc4 | A number card `n` gives `n` moves in a row; captures are normal. |
| "+2" → White takes back the captured bishop and queen and puts them on d5 and f3 | +2 acts on the *drawer* (not on the next player as in Uno), returns the drawer's *own* captured pieces, on squares that are not their home squares, and replaces the move. |
| "Reverse" → the board is turned, then the *other* person draws | Reverse swaps colours between persons and consumes the turn. Persons alternate strictly. |
| "Passe ton tour" → the drawer does not play | Skip hits the drawer (in Uno it hits the next player). |
| "1" → Qxf7# ends the game | Checkmate ends the game; the winner is a *person*, here the one who started with Black. |

Everything below is not determined by the video.

## 1. Giri's objection: can you take the king with several moves in a row?

After `3: e4 Bc4 Qh5`, Black holds a "4". `e6 Qf6 Qxf2+ Qxe1` captures the king.

Three coherent readings, all implemented:

| Reading | Rule | Giri's line | Impl. |
|---|---|---|---|
| **King capture** (Giri) | Moves are pseudo-legal, no notion of check, capturing the king wins. | wins on move 4 | yes |
| **Checkmate, a check ends the series** (default; "Scottish" progressive chess) | Each move must be classically legal; giving check ends your series. | stops after `Qxf2+`; White plays `Kxf2` | yes |
| **Checkmate, only the last move may check** ("Italian" progressive chess) | A checking move is illegal unless it is move `n` of `n`. | `Qxf2+` is illegal as move 3 of 4 | yes |
| **Checkmate, checks do not stop the series** | You may keep moving while the opponent is in check, but can never capture the king. | `Qxf2+` fine, `Qxe1` illegal; the 4th move must be something else | yes |

"Taking the king is forbidden as in classical chess" is therefore *not sufficient by itself*: classical
chess never has a position where the side **not** to move is in check, so a rule is needed for what
happens to the rest of the series after a check. The first two readings restore the classical
invariant; the last one deliberately breaks it during a series (only).

Facts established by exhaustive search (`node sim/analysis.js`):

- In the video position, with a "4", Black has **no forced checkmate** under any of the three checkmate
  readings. Black *does* have a king capture in 4 (Giri's line, or `c6 Qb6 Qe3 Qxe1`). So the objection
  holds only under the king-capture reading — and under that reading White should never have played
  `e4 Bc4 Qh5` (see next point).
- From the initial position, the first card wins by force **iff it is ≥ 4**, under every reading:
  `e3 Qf3 Bc4 Qxf7#` (checkmate readings) or `Nc3 Nd5 Nf6 Nxe8` (king capture). With 1, 2 or 3 there is
  no forced win (proved).
- Under king capture, after White's first one- or two-move series there is **no** position that is safe
  against a Black "4" (0 of 20, 0 of 380). Under checkmate, 5 of 20 one-move and 167 of 380 two-move
  positions are safe against 4.

## 2. A player in check draws a card that cannot answer the check

Skip, 0, or +2 with no captured piece able to block. If the player simply passes, the opponent is on
move with the enemy king in check — again the forbidden situation of §1.

| Option | Effect | Impl. |
|---|---|---|
| **Redraw** (default) | The card is void; draw again until a card lets you answer. Keeps the classical invariant. | yes |
| **Card mate** | You lose immediately. Dramatic: every check wins with the probability of a dead card (2/7 with the video-like deck when no captured piece can block: Skip or +2). | yes |
| King may then be captured | Only makes sense in king-capture mode, where it is simply what happens. | yes (king-capture mode) |

A +2 *can* answer a check by interposing a returned piece; the engine offers only such drops, and
treats the +2 as a dead card if no sequence of ≤ 2 drops removes the check
(double checks from two sliders need two blockers).

## 3. Reverse while a check is on the board

P0 gives check; P1 draws Reverse. Colours swap, and P0 — who is next — now owns the checked king and
must answer **the check they just gave**. Nothing needs to be forbidden here (the side to move is the
one in check, as in classical chess), so Reverse is always playable. It is the strongest defensive card,
and it means a winning attack that is not yet mate is a liability with probability P(Reverse).
Consequence for strategy: material and position belong to a *colour*, the result to a *person*.

Reverse does not flip the side to move and leaves castling rights, e.p. square and pools untouched;
rights and pools belong to colours.

## 4. Must all `n` moves be played?

Default: yes (as in progressive chess), unless a check ends the series or no legal move remains.
Alternative "may stop after ≥ 1 move": implemented. Interaction: with "may stop early",
"only the last move may check" degenerates into "a check ends the series", since the player decides
which move is last — a cross-tree constraint in the UVL model (`CheckOnlyOnLastMove => MustPlayAllMoves`).

Sub-cases:
- *No legal move left in the middle of a series* (self-stalemate): the series just ends. Not a draw.
- *"Only last move may check" but every legal move gives check*: such a move is allowed and ends the
  series (Italian progressive chess would call this a loss; we chose the non-punitive rule). Impl.: fixed.

## 5. When are checkmate and stalemate decided?

- Checkmate is tested after **every** move and drop: the game stops at once, the remaining moves of
  the series are irrelevant (matters under "checks do not stop the series", where the mover could
  otherwise un-mate).
- Stalemate is tested for the player about to draw, **before** drawing. Alternative (not implemented):
  let the stalemated player draw first — a Reverse or a +2 could rescue the game.
- A drop may give check and even mate ("drop mate"). Alternative "drops may not give check": not implemented.

## 6. Skip and +2 point at the drawer, not the next player

In Uno both cards hit the *next* player. The video applies both to the drawer. With two players and
one card per turn, "next player skips" would mean the drawer plays nothing now and draws again after
the skipped turn — essentially a redraw — so the video's reading is the only interesting one.
The Uno reading becomes meaningful with hands of cards or with 3+ players (not implemented).

## 7. Details of +2

| Question | Choice | Impl. of alternatives |
|---|---|---|
| Whose pieces? | Pieces of the colour you currently hold that were captured (as in the video). After a Reverse you can bring back pieces *you* captured earlier. | — |
| Mandatory? | Optional, "up to 2". With an empty pool the card is a pass. | no |
| Where? | Any empty square; pawns not on ranks 1/8. | "own half only": yes, `dropZone = ownHalf` (§15) |
| May a returned piece give check, or mate? | Yes to both. | "check but not mate", "no check": yes, `dropCheck` (§15) |
| Captured promoted piece | Stays what it was (queen). | "reverts to pawn": no |
| Does a rook dropped on h1 restore castling? | No. | no |
| Can a dropped pawn on its start rank double-step? | Yes. | no |
| Wild +4 | Same with up to 4 pieces (our invention; the video shows no such card). | — |

Because captured pieces can always return, material never disappears for good: there is no
"insufficient material" draw, and no 50-move/repetition rule is implemented (a turn limit is used instead).

## 8. En passant and castling inside a series

- **En passant**: allowed only on the *first* move of a series and only if the *last* move of the
  opponent's previous series was the double step. A double step earlier in the series is not capturable
  (progressive-chess federations differ on this; alternative not implemented). A non-move card other
  than Reverse cancels the right.
- **Castling**: classical conditions, evaluated on the current position. A player may spend moves of the
  series to prepare it (Nf3, Bc4, O-O is a legal "3"). In king-capture mode only rights and empty
  squares matter.

## 9. Deck

Not specified by the video (only 1, 3, 4, +2, Reverse, Skip are seen). Open questions and choices:

- Which numbers? A real Uno deck has 0–9. Nine moves in a row is a forced win in practically any
  position; even 4 wins on the first turn (§1). Presets: *video-like* (1–4), *full Uno* (0–9 + wilds),
  *tame* (mostly 1s), *1–2 only*, *only 1s* (= classical chess, sanity check).
- "0": treated as Skip. Wild: the player chooses number/Skip/Reverse/+2 (our invention).
- Card colours are unused. A variant with hands and colour matching would add real card play
  (not implemented).
- Draws are without replacement from a shared shuffled pile, reshuffled when empty.

## 10. First-move advantage and fairness

Since a first card ≥ 4 wins by force, P(first player wins on turn 1) ≥ P(card ≥ 4): 1/7 with the
video-like deck, 52/108 with a full Uno deck (48 cards 4–9 plus 4 Wilds; Wild +4 does nothing on turn 1).
See `README.md` for the measured game lengths.
With `firstTurn = one` (§15) the first card gives one move, and one move cannot win from the initial
position (proved, `sim/analysis.js`): that probability is 0. The danger moves to the third card, White's
first whole series (`sim/analysis.js`, section D, over the 400 positions after one move each). With checkmate,
a 4 then wins by force in 285 of them and a 3 in 32, but after every White move Black has a reply that
holds — after e3, e4 or Nf3 only …Nh6. With king capture a 4 wins in all 400: the rule only delays the kill.

## 11. More than two players?

Not implemented; the rules above suggest two workable designs (both in the UVL model):

1. **Two teams, alternating**: players sit W, B, W, B…; each draws for their team's colour.
   Reverse can then mean *both* things at once or be split in two cards: swap colours (video) or
   reverse the direction of play (Uno). Skip can regain its Uno meaning (next player skipped).
2. **Rotating colours, "the one who mates wins"**: with an odd number of players around the table and
   colours alternating every turn, nobody owns a colour: each player in turn plays the colour to move
   and the winner is the person who delivers mate. Reverse = Uno's direction change, Skip = next
   player skipped, +2 = current colour's pieces. This needs no four-army board and makes Reverse/Skip
   real interference cards. Open issue: kingmaking (a player who cannot win soon may set up the next one).

## 12. Optional card, hands, and Uno's own rules (second iteration)

Three variation points proposed after the first version; all implemented (`RULES.md` §6), not in Lean.

**12.1 Is a card mandatory?** With `cardless = oneMove` a player may play one ordinary move instead.
- *Decide before or after seeing the card?* Before (with a pile). "Draw, look, then ignore the card"
  would make every bad card harmless; not implemented.
- *Why decline a card?* A drawn card is a Skip with probability 1/7 (video-like deck), and when in
  check a card-less move is a guaranteed answer. So this rule also dissolves most of §2
  (a player in check can always decline); §2 still applies to a player who chose to draw.
- With hands, declining costs nothing under the refill policy; under Uno rules the player first
  draws a card (Uno's "cannot or will not play → draw").

**12.2 A hand of 7 cards.**
- *Hidden or open hands?* Hidden (the page shows only the human's hand). Open hands: not implemented.
- *Refill or not?* Both: `refill` keeps 7 cards (the hand is a choice buffer), `uno` lets it shrink.
- *Skip in a hand.* Nobody plays "lose my turn" voluntarily under the refill policy: Skips become
  dead weight that clogs the hand — unless the player is forced to (in check they are not playable
  at all). Under Uno rules Skip becomes a real trade: shed a card, lose a chess tempo. Giving Skip
  its Uno meaning (the *opponent* is skipped, so I play a second card) is the natural alternative
  with hands; not implemented.
- *+2 in a hand.* Same question: Uno's meaning (opponent draws two) would matter once emptying the
  hand wins. We kept the video's meaning (return two pieces). Both at once is conceivable.
- *In check with a hand where nothing answers it*: replace the hand (refill) / keep drawing (uno) /
  lose (card mate) — see `RULES.md` §6.2.

**12.3 Uno rules for the cards.**
- First card: free. On a Wild: anything may follow (Uno would have the player name a colour).
- A drawn card cannot be played in the same turn (Uno allows it); no stacking, no "Uno!" call.
- The chess effect and the Uno legality are independent: a card may be the right chess move and
  unplayable, or playable and bad chess. That tension is the point of the variant.

**12.4 Two ways to win.** Emptying the hand wins at the end of the turn, after the board is tested.
- Last card = Reverse: the player swaps colours *and* wins; last card = Skip: wins without moving.
- A player close to a Uno win can be stopped only on the board (mate) — there is no card that makes
  the opponent draw, unless +2 gets its Uno meaning (12.2).
- Interaction with "card optional": declining under Uno rules *adds* a card, so the one-move option
  slows the Uno race; measured in `README.md`.

## 13. Is checkmate final? (third iteration)

Proposed rule: a checkmated player may still draw a card, and e.g. a "2" may save the king.
Implemented as `mateEscape = card` (`RULES.md` §6.4). Questions it raised:

- **Two moves cannot help under the base rules.** Checkmate means there is no legal *first* move, and
  §4 requires every move of a series to be legal. The variant therefore needs a second relaxation:
  during a rescue the king may remain in check between moves, and only has to be safe once the
  series is over. We restrict this licence to the moves made while still in check; afterwards the
  series is an ordinary one.
- **Reverse must not transfer a checkmate** (explicit design decision): for a mated player Reverse is
  a losing card. This is an asymmetry with a mere check, where Reverse does hand the check over (§3).
- **Which other cards save?** +2/+4 if a returned piece can interpose (already the rule for checks);
  1, 0 and Skip never. A Wild may be declared only as a saving card.
- **Hands**: only saving cards are playable, Uno matching still applies; no saving card → game over.
  The card-less move (12.1) is not offered to a mated player — one move cannot help by definition.
- **A mate is no longer a win but a lottery ticket.** Measured (smart vs smart): the cards on which
  mated players actually lost were only 1, Skip, Reverse and +2 — never a 2, 3 or 4. With the
  video-like deck a mate therefore holds with probability of roughly 4/7.
- **Not done**: the same "last card" for a stalemated player; giving check during a rescue while still
  in check does not end the series (same convention as for drops, §5).

## 14. Highest number card (fourth iteration)

The video shows 1, 3 and 4; a Uno deck goes up to 9. `maxNumber` (1–9; the video has 4, the page now defaults to 3) makes this explicit
and replaces the earlier ad-hoc presets "1–2 only" and "only 1s" in the page.
- It is the variation point with the largest effect on game length (table in `README.md`): the cliff
  is between 3 and 4, because 4 moves are exactly what a forced mate from the initial position needs (§1).
- With 1 the game is chess plus Skip, Reverse and +2 — and most games are then decided by +2 drop mates.
- Open: whether all numbers should be equally frequent. A deck with few high cards (as in the
  "weighted" preset) is a different lever on the same problem; only equal frequencies are implemented here.

## 15. A short first series and restricted drops (fifth iteration)

Three options for the two ways games end before they have started (`README.md`): a long series on the
first cards, and a mate by returned pieces that needs no preparation. Engine only for now (`RULES.md`
§5.1, §6.6); the page has no control for them, and their effect is not measured yet (`sim/BATCH2.md`).

| Question | Choice | Alternatives |
|---|---|---|
| `firstTurn = one`: whose first series? | Each **colour's**. A Reverse can hand a player an army that has not moved: its first series is still one move. | Each person's first series: a player could then get a full series against an army that has not moved. Only the very first card of the game (balanced Marseillais chess): Black's first card stays whole. Neither implemented |
| Is the card spent? | Yes, whatever its number. | Play it as a 1 and keep the rest for later: no |
| Does a card-less move count as the first series? | Yes: it is a series of one move. | no |
| Do Skip, Reverse or +2 use up the first series? | No, only a series does. | "the first *turn*": no |
| Mated before the first series (`mateEscape = card`) | A number card gives one move, so it cannot save. | Exempt the rescue series from the limit: no |
| `dropCheck = noMate`: what is a mate by drop? | Any drop after which the opponent is in check with no legal move — also a quiet drop completing a mate, which can only happen when checks do not stop the series. | Only the piece that gives the check (shogi's rule, for pawns only): no |
| `dropCheck = noCheck` while in check | A block that gives check is not an answer; if every block does, the +2 is void (§2). | Allow a checking drop when it is the only answer: no |
| `dropCheck` with king capture | Ignored: there is no check to forbid. | "may not attack the king": no |
| `dropZone = ownHalf`: whose half? | The colour's, ranks 1–4 or 5–8. After a Reverse the half changes with the colour. | The person's starting side: no |

