# Chess à la Carte — rules specification (v1)

This is the normative spec shared by the JavaScript engine (`src/engine.js`), the
single-page UI (`chessalacarte.html`) and the Lean formalization (`lean/`).
Ambiguities of the original video and how each is resolved are listed in `AMBIGUITIES.md`;
the variation points are modelled in `chessalacarte.uvl`.

## 1. State

- `board`: 8x8, standard initial chess position. Square index = file + 8*rank (a1 = 0, h8 = 63).
- `stm`: colour to move (White first).
- `whiteHolder`: which *person* (P0 or P1) currently holds White. Initially P0.
  The person to act is always the holder of `stm`.
- `castling` rights (K, Q per colour), `ep` (en-passant target square or none).
- `pool[c]`: multiset of pieces of colour `c` that have been captured (kings never are, in checkmate mode).
- `deck` / `discard`: shuffled cards, drawn without replacement; when the deck is empty the
  discard pile is reshuffled.

## 2. Turn structure

Each turn, the person holding `stm`:

1. **Terminal test** (checkmate mode only, before drawing): if `stm` has no legal chess move:
   in check → *checkmate*, the holder of the other colour wins; not in check → *stalemate*, draw.
2. **Draws one card** and applies it (section 3).
3. Unless the card was *Reverse*, `stm` flips. Persons therefore strictly alternate.

The game is also drawn after `maxTurns` turns (cards applied). No 50-move or repetition rule.

## 3. Cards

| Card | Effect |
|---|---|
| Number `n` ≥ 1 | The player plays a *series* of `n` chess moves in a row with colour `stm` (section 4). |
| Number `0`, Skip | No move. ("passe ton tour": the *drawer* loses the turn.) |
| Reverse | The two persons swap colours (`whiteHolder` flips). `stm` does **not** flip: the other person now holds `stm` and plays next. |
| +2 | The player may put back up to 2 pieces from `pool[stm]` on empty squares (section 5). No chess move. |
| Wild | The player chooses one of: a number `1..maxNumber` in the deck configuration, Skip, Reverse, +2; it is then applied as that card. |
| Wild +4 | Like +2 but up to 4 drops. |

Uno card colours are ignored.

### 3.1 Cards that cannot answer a check (checkmate mode)

If `stm` is in check and the drawn card does not let the player leave check
(Skip, 0, or a +2/+4 with which no sequence of allowed drops removes the check — §5, §5.1), policy `checkEvasion`:

- `redraw` (default): the card is discarded without effect and the player draws again.
- `lose`: the player loses at once ("card mate").

Reverse is always applicable in check: the players swap colours and the *other* person must now
answer the check they gave themselves.

## 4. Series of moves (number cards)

### 4.1 `winCondition = checkmate` (default)

Every move of a series must be a legal classical chess move for `stm` in the current position,
where the opponent is considered to "pass" between moves. In particular **a king can never be
captured**, and the mover's king may not be left in check after any move of the series.
If in check at the start, the first move must leave check.

Policy `checkInSeries` for moves giving check to the opponent:

- `endsSeries` (default, "Scottish" progressive rule): a move that gives check ends the series
  immediately; remaining moves are lost.
- `lastOnly` ("Italian" progressive rule): only the `n`-th (last) move may give check.
  Exception: if at some point *every* legal move gives check, such a move may be played and it
  ends the series.
- `free`: checks do not interrupt the series. The mover goes on (the opponent's king still
  cannot be captured). Whether the opponent is in check/mate matters only as below.

Checkmate is tested after **every** move: if the opponent is in check and would have no legal
move, the game ends immediately and the mover's holder wins.

With `lastOnly` and `mustPlayAll = false` the notion of "last move" is the player's choice; this
combination is excluded in `chessalacarte.uvl` (the JS engine treats it as `endsSeries`, the Lean model
takes "last" as the n-th move).

`mustPlayAll` (default true): the player must play all `n` moves, unless the series is ended by
a check (above) or the mover has no legal move left (the series then just ends).
If false, the player may stop after at least one move.

En passant: `ep` is set by a double pawn step and cleared by any subsequent move, drop, or
non-move card other than Reverse (Reverse leaves the whole position untouched). So e.p. is only possible on the first move of the series that immediately follows
a series whose last move was the double step.

Castling: classical conditions (rights, empty squares, king not in check, not through/into attack).
Rights are tied to colours, not persons, and are lost classically (king/rook moved, rook captured).
A rook dropped back on its home square does not restore rights.

Promotion: Q, R, B or N. A promoted piece that is captured goes to the pool as the promoted piece.

### 4.2 `winCondition = kingCapture` ("Giri mode")

Moves are pseudo-legal: there is no notion of check, a king may be left or put en prise,
castling needs only rights and empty squares. A player who captures the enemy king wins
immediately. `checkInSeries` and `checkEvasion` are irrelevant. There is no terminal test in step 1
(a player with no pseudo-legal move just passes).

## 5. Drops (+2, Wild +4)

- A drop puts one piece of `pool[stm]` on an empty square. Pawns may not be dropped on ranks 1 and 8.
- Drops are optional ("up to" k).
- Checkmate mode: after the drop phase the dropper's own king must not be in check; if `stm`
  is in check, every drop must keep a resolution possible (see 3.1). A drop may give check;
  a drop that gives checkmate wins immediately. Under `checkInSeries = endsSeries` or `lastOnly`
  a drop that gives check ends the drop phase — except while the dropper is still in check:
  the phase then continues until the dropper's own check is resolved.
- Pieces dropped keep no special status (a dropped pawn on rank 2/7 may double-step).

### 5.1 Restricted drops: `dropZone`, `dropCheck`

Two options limit where a piece may come back and what it may do there. They apply to every drop of +2
and Wild +4, including the drops that answer a check (§3.1) or a checkmate (§6.4): a drop that an option
forbids is not an answer, so the card may be void. Implemented in the JS engine; no control in the page yet.

- `dropZone`: `any` (default) | `ownHalf` — a piece may only be put back on the four ranks of its own
  side: 1–4 for White, 5–8 for Black (pawns still not on ranks 1 and 8). The half belongs to the colour,
  not to the person: after a Reverse a player drops on the half of the colour they now hold.
- `dropCheck` (checkmate mode only; with king capture there is no check, and the option is ignored):
  - `any` (default): a drop may give check, and may give checkmate.
  - `noMate`: no drop may leave the opponent checkmated, i.e. in check with no legal move as if it were
    their turn. A drop that only gives check is allowed. With `checkInSeries = free` this also refuses the
    quiet second drop that takes the last flight square from a king the first drop has put in check.
  - `noCheck`: a drop after which the opponent's king is in check is not allowed.

## 6. Where cards come from, and whether a card is needed (v2)

Sections 2–5 describe the base game: `cardSource = pile`, `cardless = none`. The following variants
change step 2 of the turn ("draws one card"). They are implemented in the JS engine and UI;
the Lean model covers the base game only.

With `cardSource = separate`, each player starts with a separately shuffled copy of
the selected deck. Draws, discards, redraws in check and reshuffles use that player's
own piles. Reverse swaps chess colours. Each person keeps both of their piles.

### 6.1 `cardless` — is a card mandatory?

- `none` (default): a card is used every turn.
- `oneMove`: instead of drawing (pile) or playing a card (hand), the player may play **one**
  classical move, i.e. a series with `n = 1` under §4. No card is consumed. With a pile the choice
  is made *before* seeing the card.

### 6.2 `cardSource = hand` — a hand of 7 cards

Cards have one of four colours (Wild and Wild +4 have none). Each player is dealt `handSize = 7`
cards, hidden from the opponent. On their turn the player chooses one card of their hand and applies
it as in §3. `handPolicy`:

- `refill` (default): any card may be played; at the end of the turn the player draws back to 7.
- `uno`: Uno's rules decide which card may be played and hands are not refilled:
  - a card is playable iff it has the colour or the symbol of the last card played, or it is a
    Wild/Wild +4, or the last card played was one, or no card has been played yet;
  - instead of playing, the player may draw one card into their hand; then the turn passes with no
    chess move (`cardless = none`) or the player plays one move (`cardless = oneMove`).
    The drawn card cannot be played in the same turn.

In check (checkmate mode) only cards that can answer the check are playable (§3.1: numbers, Reverse,
a +2/+4 that can block, Wild). If there is none and no card-less move is allowed, `checkEvasion` applies:
`redraw` — refill policy: the whole hand is discarded and replaced; uno policy: the player draws one
card and tries again, as often as needed; `lose` — the player loses ("card mate").

### 6.3 `unoWin` — two ways to win (requires `handPolicy = uno`)

A player who has played their last card wins at the end of that turn ("Uno win"), whatever the card
was. The board is tested first: a checkmate delivered with the last card is a checkmate, and a
stalemate is a draw. Without `unoWin`, a player with an empty hand simply draws each turn.

### 6.4 `mateEscape` — is checkmate final? (checkmate mode only)

- `none` (default): checkmate ends the game (§2 step 1, §4.1).
- `card`: a checkmating move or drop ends the mover's turn but not the game. The mated player gets
  one card (drawn from the pile, or chosen in their hand among the cards that save them):
  - **Number `n` ≥ 2** — a *rescue series*: while the mover's king is in check, moves only need to be
    pseudo-legal (the king may stay in check; no king is ever captured), but a move is allowed only
    if the king can still be out of check within the moves that remain. As soon as the king is out
    of check the normal rules of §4 apply to the rest of the series.
  - **+2 / +4** — if returned pieces can block every check (§5).
  - **Wild** — as one of the above.
  - **Number 1, 0, Skip, and Reverse never save**: the checkmate stands and the mated player loses.
    In particular Reverse does *not* hand the checkmate to the opponent.
  - No card-less move, hand replacement or extra draw is available to a mated player; with hands,
    if no card in hand saves, the game is over at once.
- Stalemate is unaffected (still an immediate draw).

Implementation limit: the search that decides whether a rescue exists is exhaustive up to 300 000
positions; beyond that (only conceivable with numbers above 5) the card is treated as not saving.

### 6.5 `maxNumber` — highest number card (1 to 9; 4 in the video, 3 by default in the page)

The deck holds 8 copies of each number card from 1 to `maxNumber`, plus its other cards
(8 Skip, 8 Reverse, 8 +2 in the default deck; also four 0s, 4 Wild, 4 Wild +4 in the extended one).
The page defaults to 3, because with a 4 the first card can win by force (`README.md`); the engine's
built-in default deck, used by the tests, the simulations and older game links, remains the video's 1–4.
4 reproduces the video-like deck, 9 a real Uno deck's range, 1 gives one move per card.
A Wild may be declared as any number up to `maxNumber`.

### 6.6 `firstTurn` — a short first series

Implemented in the JS engine; no control in the page yet.

- `free` (default): every number card gives its full number of moves. With a 4, the first card of the
  game then wins by force (§7.3).
- `one`: **the first series played by each colour has a single move**, whatever the number on the card
  (the card is used up all the same). From its second series on, a colour plays its cards in full.
  - Counted per colour, not per person: if a Reverse hands a player a colour that has not moved yet, their
    next number card is that colour's first series and gives one move, even if they have played before.
  - A card-less move (§6.1) is a series, and counts as the first one. A Wild declared as a number is that number card.
  - Skip, 0, Reverse, +2 and +4 are not series: they are applied as usual and the first series is still to come.
  - With `mateEscape = card`, a colour checkmated before its first series is not saved by a number card:
    the card gives one move, and one move never saves (§6.4).

## 7. Reference traces (test cases)

### 7.1 The video demonstration (<https://www.instagram.com/reel/Ddg737mMDe8/>) (default configuration) — must be accepted and end in checkmate

```
P0 (White) draws 3      : e4, Bc4, Qh5
P1 (Black) draws 4      : Nf6, Nxh5, b5, bxc4
P0 (White) draws +2     : B@d5, Q@f3
P1 (Black) draws Reverse: P1 is now White, P0 is now Black; Black (P0) to play
P0 (Black) draws Skip   : nothing
P1 (White) draws 1      : Qxf7#          → P1 wins
```

### 7.2 Giri's objection, after `3: e4, Bc4, Qh5`, Black draws 4 and tries `e6, Qf6, Qxf2+, Qxe1`

| Configuration | Outcome |
|---|---|
| `kingCapture` | accepted; Black (P1) wins by capturing the king on move 4 |
| `checkmate` + `endsSeries` | series stops after `Qxf2+`; `Qxe1` rejected; White answers e.g. `Kxf2` |
| `checkmate` + `lastOnly` | `Qxf2+` rejected as 3rd move of 4 (it would be legal as the 4th) |
| `checkmate` + `free` | `Qxf2+` accepted, the series continues, but `Qxe1` is rejected (king capture) |

### 7.3 Scholar's mate on turn 1

White draws 4: `e4, Bc4, Qh5, Qxf7#` is accepted in every checkmate-mode configuration and wins at once
— except with `firstTurn = one` (§6.6), where that card gives the single move `e4`.
