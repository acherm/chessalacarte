> **Status after review (main session):** SI-7 is resolved — RULES.md §4.1 now says Reverse keeps the e.p. square, and `Game.lean` was changed accordingly (trace `reverse_keeps_ep_corner`). SI-5 is resolved the way this file proposes: RULES.md §5 and `engine.js` now let the drop phase continue while the dropper is still in check. SI-10 remains a documented difference between the two models. The text below is the original report.

# Spec issues found while formalizing RULES.md (v1) in Lean

Each item: what RULES.md says (or does not say), why it matters, **the choice made in the Lean
model**, and — where I looked — what `src/engine.js` / `AMBIGUITIES.md` do (read on the day of
writing; the JS engine was being written concurrently and was *not* executed by me, so remarks
about it come from reading the code only). Tags `[SI-n]` appear in the Lean sources at the
place where the choice is implemented.

Severity: **C** = contradiction between documents or within RULES.md, **A** = ambiguous (two
defensible readings give different games), **U** = underspecified (a reading had to be invented),
**N** = note / consequence worth knowing.

---

## SI-7 (C) Reverse and the en-passant square — and an instant "self-checkmate"

- RULES §4.1: "`ep` is set by a double pawn step and cleared by any subsequent move, drop, or
  **non-move card**." Reverse is a non-move card, so literally it clears `ep`.
- AMBIGUITIES §3: "Reverse … leaves castling rights, **e.p. square** and pools untouched", and §8:
  "A non-move card *other than Reverse* cancels the right". `engine.js` (`resolveCard`, reverse
  branch) keeps `ep`.
- These disagree. It matters: after a Reverse the *same colour* is still to move, so keeping the
  right is natural; clearing it can change the set of legal moves of the colour to move, so the
  terminal test of §2 step 1 must be re-run after Reverse, and it can fire.
- Machine-checked witness (`Traces.lean`, `reverse_clears_ep_corner`, hand-built position):
  White gives check with a double step; Black's only legal answer is the e.p. capture; Black's
  holder draws Reverse; under the literal RULES.md reading the other person now holds Black, has no
  legal move and is in check → **the person who gave the check is checkmated by it immediately**.
- **Choice: literal RULES.md (Reverse clears `ep`; `nextTurn` re-runs the terminal test).**
  Recommendation: amend RULES §4.1 to "non-move card other than Reverse" (then the terminal test
  after Reverse is provably redundant). In Lean this is a one-token change in `applyEffect`
  (`clearEp s` → `s` in the `.reverse` branch); no theorem depends on it.

## SI-5 (C) A drop that gives check while the dropper is still in check

- RULES §5: "after the drop phase the dropper's own king must not be in check", "a drop that gives
  check ends the drop phase" (endsSeries / lastOnly), and "every drop must keep a resolution
  possible". If the dropper is in check and a drop gives check *without* yet resolving the dropper's
  own check, the first two sentences conflict.
- Reading R1: such a drop is illegal. Reading R2: the phase only ends on a check once the dropper
  is out of check; until then the dropper goes on dropping.
- **Choice: R2.** After each drop: if the dropper is still in check, the remaining drops must be
  able to resolve it (else the drop is rejected) and the phase continues; only when the dropper is
  not in check are "drop mate" and "check ends the phase" tested. Reason: under R1, §3.1's test
  ("some sequence of drops removes the check") would have to take the check-giving side effects of
  every intermediate drop into account, otherwise a +2 can be accepted as "able to answer" and then
  leave the player with **no legal drop and no right to stop**.
- `engine.js` implements R1 (`dropOptions`: `o.ends` drops are skipped while in check) but its
  `canResolveByDrops` ignores check-giving. From reading the code this yields exactly the
  situation above, and `resolveCard` then calls `endTurn` because no drop is available — i.e. the
  turn would pass with the player still in check. Not tested; extremely rare; worth a look.
- Same question for "drop mate": **choice**: a drop wins only if the dropper's own king is not in
  check after it (engine: same).

## SI-10 (A) `lastOnly` combined with `mustPlayAll = false`, and mate before the last move

- "only the `n`-th (last) move may give check". With `mustPlayAll = false` the player decides which
  move is last. Is a check on move k < n legal (and then simply the last move)?
- **Choice: literal — "last" means the n-th move of the card**, so the check is rejected even when
  the player could stop. `engine.js` instead applies the restriction only when `mustPlayAll` is
  true (otherwise behaves like `endsSeries`); AMBIGUITIES §4 mentions a UVL constraint
  `CheckOnlyOnLastMove => MustPlayAllMoves`, which RULES.md does not state. **The Lean model and
  the engine differ on the configuration `lastOnly + mustPlayAll=false`.**
- Consequence of the rule as written (both models agree): under `lastOnly` a move that would give
  *checkmate* on a non-last move is illegal too (unless every legal move gives check).

## SI-4 (A) Wild declared as a card that cannot answer a check

- §3: the choice "is then applied as that card". If the player is in check and declares Skip (or a
  +2 that cannot help), literally §3.1 applies: redraw, or immediate loss under `lose`.
- **Choice: such a declaration is rejected** (the player must choose something else; a number is
  always possible). `engine.js`: same (`wildChoices`), except that it offers every number present
  in the deck, including 0 if the deck has one — and "0" in check then goes through §3.1.
- Also unspecified: may a Wild stand for 0? (**No**: "a number 1..maxNumber".) May it stand for +4? (**No**.)

## SI-3 (A) What exactly does "discarded without effect" (redraw) preserve?

- "Non-move cards clear `ep`" (§4.1) vs. "discarded without effect" (§3.1). Does the turn counter
  advance (§2: "`maxTurns` turns (cards applied)")?
- **Choice: nothing changes except the discard pile** (`ep` kept, turn not counted). Engine: same.
- Note: with redraw, termination of a turn depends on the deck (a deck made only of Skips never
  lets a checked player move). The model treats the deck as external nondeterminism and does not
  rule this out.

## SI-8 (U) When does the drop phase end, and what is an "action"?

- RULES.md gives rules, not an action interface. Needed decisions: is "end the drop phase" always
  an explicit action? What if the pool is empty, or no legal drop exists?
- **Choice:** the phase ends automatically when the allowed number of drops is used up *or the
  pool becomes empty* (a +2 with an empty pool is a pass); otherwise an explicit `stop` is needed,
  which is rejected while the dropper is in check. Engine: ends automatically when *no drop option
  exists*, which also covers "pool non-empty but no legal square" (board full / only pawns left
  and only back-rank squares free) — in that negligible case the Lean model wants an explicit `stop`.
- Similarly the series: it ends automatically after n moves, on a series-ending check, or when
  the mover has no legal move; `stop` is only for `mustPlayAll = false` after ≥ 1 move.

## SI-6 (U) "No sequence of drops removes the check" (§3.1)

- Not said: are drops in that sequence subject to the other drop rules (pawn ranks: yes, obviously;
  phase-ending checks: see SI-5)? **Choice:** a sequence of at most k drops from the pool on empty
  squares (pawn rank rule respected) after which the king is not in check; check-giving is ignored
  (consistent with SI-5/R2).
- Implementation note: `canResolve` explores only drops that reduce the number of checking
  pieces. Argument for completeness (informal, UNPROVED in Lean): in a minimal resolving set each
  drop blocks a line no other drop blocks, so in any order each drop reduces the checker count.

## SI-9 (U) Number card when the player has no move

- §4.2 (king capture): "a player with no pseudo-legal move just passes". **Choice:** the turn
  passes at once when the number card is drawn, and also mid-series; the e.p. square is *not*
  cleared in that case (neither a move nor a non-move card happened; engine: same).
- Checkmate mode: cannot happen (proved: `reachable_live` — at every reachable turn boundary of a
  running game the colour to move has a legal move). If the state is reached artificially the
  model enters the series and no move is accepted.

## SI-11 (U) The e.p. square inside a series

- A double step on move i < n of a series sets `ep`, and the *same colour* moves next. A literal
  "pawn may capture diagonally onto the `ep` square" would let the mover's own pawn "capture en
  passant" its own pawn's skipped square. **Choice:** a pawn may only use an e.p. target on its
  6th rank (White: rank 6, Black: rank 3). (Engine: requires an enemy pawn behind the target.)
- §4.1's summary sentence ("only possible on the first move of the series that immediately follows
  a series whose last move was the double step") is a consequence in the model, not an extra rule;
  with SI-7 it reads "…follows, with no Skip/0/+2/Reverse turn in between".

## SI-12 (U) Timing of the terminal test; mid-series stalemate

- §2 step 1 tests mate/stalemate "before drawing"; §4.1 tests mate "after every move". The state
  of §1 has no `result`, turn counter or "phase" component.
- **Choice:** the result is part of the state and is computed eagerly when a turn ends
  (`nextTurn`), which is equivalent to "before drawing" because nothing happens in between.
  Checkmate is additionally tested after every move and after every drop that leaves the dropper
  out of check.
- Asymmetry worth stating in RULES.md: stalemate of the *opponent* in the middle of a series is
  not a draw (the mover may lift it with a later move); stalemate of the *mover* in the middle of
  the series just ends the series. Only a stalemate at the start of a turn is a draw.

## SI-2 (U) `maxTurns`

- No default value in RULES.md (engine: 300); order with respect to the terminal test and to a
  win on the last turn not given.
- **Choice:** `maxTurns : Option Nat`, default `none` (no limit). A turn is counted when a card
  has been fully applied (redraws do not count). At the end of a turn: mate/stalemate first, then
  the limit; a win found during the last turn stands. Engine: same order.

## SI-1 (U) Deck composition and `maxNumber`

- §3 refers to "a number `1..maxNumber` in the deck configuration", but the deck configuration is
  not defined in RULES.md. **Choice:** the deck is not modelled (the trace supplies the drawn
  card; theorems therefore hold for every deck and every shuffle, with or without replacement);
  `Config.maxNumber` (default 9) bounds number cards and Wild declarations; a drawn number above
  it is rejected. Number 0 is identified with Skip.

## SI-13 (N) Smaller points

- **King capture mode and the pool.** A captured king is not put in a pool (the game is over).
  `checkEvasion`/`checkInSeries` are ignored, also for drops (no "check ends the drop phase").
- **King capture mode never ends by stalemate**; without `maxTurns` a game can be infinite.
- **"Card mate" winner** = the person not holding `stm` at that moment (matters after Reverse).
- **"The first move must leave check"** (§4.1) is not a separate rule in the model: it follows
  from "the mover's king may not be left in check after any move".
- **Castling "rights are lost classically"**: implemented as "any move from or to e1/a1/h1/e8/a8/h8
  clears the corresponding rights" (also when something lands on a rook's home square).
- RULES.md refers to `AMBIGUITIES.md` and `chessalacarte.uvl`; RULES.md was taken as the only
  normative text. AMBIGUITIES.md was consulted only to cross-check (SI-7, SI-10).

---

## Known differences between the Lean model and `engine.js` (from reading the code)

| Topic | Lean model | engine.js |
|---|---|---|
| Reverse and `ep` (SI-7) | cleared, terminal test re-run | kept, no terminal test |
| Drop giving check while dropper in check, endsSeries/lastOnly (SI-5) | allowed, phase continues | rejected |
| `lastOnly` with `mustPlayAll=false` (SI-10) | check allowed on the n-th move only | behaves like `endsSeries` |
| Drop phase with non-empty pool but no legal drop (SI-8) | explicit `stop` | ends automatically |
| Wild declared as 0 (SI-4) | rejected | allowed if the deck has 0s |
| `maxTurns` default (SI-2) | none | 300 |
