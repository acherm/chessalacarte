# Positions with exact answers (`sim/bench/`)

638 single turns of Chess à la Carte, each with facts that are computed, not judged. They are the instrument
for one question: **how well does a player, in particular a language model, choose a turn?**

Why turns and not games. Between players who look for mates a game is short and follows the cards (smart
against smart, default rules: median 6 turns, 43% over within 4, `sim/results.md`), so a game gives a few
decisions and one noisy result. A turn with a number card n is a closed question, because the opponent does
not move during a series: "is there a win in these n moves?" has an exact answer, found by a plain search.

Nothing here calls a language model yet. This is the set, its labels, the scorer and the figures of the
three AIs on it.

| File | What |
|---|---|
| `positions.jsonl` | The set, one position per line. |
| `build.js` | `node sim/bench/build.js` makes the set again, byte for byte (one process per variant, about five minutes of CPU in all). |
| `lib.js` | Rebuilds a position, computes the labels, reads a written series and scores it. |
| `baseline.js` | `node sim/bench/baseline.js`: the three AIs answer every position. Writes `baseline.jsonl` (one record per answer) and `baseline.md`. |
| `test/test.js` | The six tests whose name starts with "bench". |

## The set

| Variant | Rules (`rules` of the item) | Number cards | Positions |
|---|---|---|---|
| `classical` | deck `classical`: one move per turn and no other card, ordinary chess | 1 | 80 |
| `max1` | `maxNumber: 1`: one move per turn, with Skip, Reverse and +2 | 1 | 80 |
| `max2` | `maxNumber: 2` | 1–2 | 80 |
| `max3` | `maxNumber: 3` | 1–3 | 78 |
| `default` | the video's rules: a check ends the series | 1–4 | 80 |
| `lastOnly` | a check is only allowed on the last move of the series | 1–4 | 80 |
| `free` | a check does not end the series | 1–4 | 80 |
| `kingCapture` | no check rule, the king is captured | 1–4 | 80 |

- **Balanced.** For every variant and every number card, half of the positions have a win inside the series
  and half have none: 319 and 319 in all.
- **Where they come from.** Games between the three AIs in seven pairings, from smart against smart to
  random against random (57 to 155 positions per pairing), at any moment of the game, at most two per game,
  no position twice in a variant.
- **Pilot.** 46 positions are marked `pilot`: one per variant, number card and answer.

A position is a game stopped just after a number card was drawn. Its fields:

| Field | Meaning |
|---|---|
| `id`, `variant`, `pilot` | |
| `rules`, `seed`, `actions` | The game up to the decision, as in a game file: `E.newGame(rules, seed)` then each action. They hold the order of the cards, so they are never shown to the player who is tested. |
| `source`, `turn` | Who played that game, and how many turns it had lasted. |
| `player`, `colour`, `swapped` | Who is to play (0 or 1), with which colour, and whether Reverse has swapped the colours since the start. |
| `n`, `fen`, `check`, `legalFirst` | Moves of the series, the board, whether the player is in check, how many first moves are allowed. |
| `win.exists` | A win exists inside the series. Exact: the search finished within its budget for every position kept. |
| `win.depth`, `win.line` | The shortest winning series and its length. Other winning series are as good. |
| `win.winningFirst` | How many first moves still allow a win (1 for 155 of the 319). |
| `taken` | In the game the position comes from, the player did win in that turn. |
| `threat.best`, `.mean`, `.worst` | Only on the 153 turns of one move without a win: the threat (below) left by the best move, by a move taken at random, by the worst move. Exact, every move is tried. |

## Measures

An answer is a series of moves in text. `scoreLine` plays it and gives:

- **legal**: the whole answer is one complete, allowed turn. If not, the first thing wrong is named:
  `unreadable`, `no-such-move`, `wrong-colour` (a move of the other side's pieces), `own-king-in-check`,
  `variant-rule` (legal in chess, forbidden at this point of the series), `ambiguous`; and for the length of
  the series `after-check` (it went on after a check that ended the series), `too-many`, `too-few`,
  `after-the-end`. Moves are read in SAN, with or without extra disambiguation, and in long notation
  (`Nf3`, `Ngf3`, `g1f3`, `Ng1-f3`), so that notation is not what is measured.
- **found**: on a position with a win, the answer is legal and wins.
- **threat**: after a turn that does not end the game, the probability that the opponent's next card lets
  them win at once. It is taken over the cards left in the pile, which the players can know since every card
  played is seen. A number card counts if a win exists with it; +2 counts if two drops can mate.
- **avoidable threat**: the threat minus the least any move would have left (`threat.best`). 0% is a perfect
  defence. Known only for turns of one move.

## The three AIs on the set

`baseline.md`, from `node sim/bench/baseline.js`. Random and greedy answer three times each, smart once.
All 4 466 answers are scored legal: the scorer and the engine agree.

On the 319 positions with a win:

| Variant | Random: found | Greedy: found | Smart: found |
|---|---|---|---|
| classical | 3% | 100% | 100% |
| max1 | 3% | 100% | 100% |
| max2 | 3% | 58% | 100% |
| max3 | 4% | 49% | 100% |
| default | 2% | 35% | 100% |
| lastOnly | 1% | 28% | 100% |
| free | 3% | 45% | 100% |
| kingCapture | 2% | 53% | 100% |
| all | 3% | 58% | 100% |

On the 319 positions without a win (mean threat), and on those of one move among them (mean avoidable threat):

| Variant | Threat: random | greedy | smart | One-move positions | Avoidable: random | greedy | smart |
|---|---|---|---|---|---|---|---|
| classical | 0.8% | 0.8% | 0.0% | 40 | 0.8% | 0.8% | 0.0% |
| max1 | 1.5% | 1.7% | 1.3% | 40 | 1.5% | 1.7% | 1.3% |
| max2 | 3.6% | 4.4% | 5.0% | 20 | 2.8% | 5.1% | 5.1% |
| max3 | 7.2% | 5.1% | 5.6% | 13 | 8.2% | 7.4% | 2.9% |
| default | 18.4% | 14.8% | 11.3% | 10 | 15.9% | 8.6% | 5.9% |
| lastOnly | 18.4% | 14.3% | 11.6% | 10 | 19.3% | 12.7% | 14.7% |
| free | 18.7% | 17.2% | 15.2% | 10 | 10.0% | 9.8% | 7.6% |
| kingCapture | 29.6% | 28.1% | 23.5% | 10 | 3.4% | 2.3% | 1.4% |
| all | 12.3% | 10.8% | 9.2% | 153 | 4.8% | 4.1% | 3.2% |

- **"Found" separates players widely**: 3%, 58% and 100%. Greedy finds every mate in one and loses ground as
  the series get longer.
- **"Threat" hardly separates them**: 12.3%, 10.8% and 9.2%. Much of it cannot be avoided. On the one-move
  turns of `default` the best move still leaves 5.0%, a move at random 20.6%, the worst 31.9%; in
  `kingCapture` the best leaves 22.5%. In `classical` and `max1` the move changes nothing in 72 of their 80
  one-move positions without a win.
- **So the defence has to be read as avoidable threat**, and that is only known for turns of one move. In the
  four variants with cards up to 4 it rests on 10 positions each: an indication, not a measure yet.
- **The smart AI is not the best possible defender**: it leaves 5.9% of avoidable threat in `default` and
  14.7% in `lastOnly`. Its defence is a heuristic and it does not foresee mates by +2 (main `README.md`).

## Scoring an answer

```js
const L = require('./sim/bench/lib.js');
const item = L.load().find(it => it.id === 'default-061'); // the first card of the game is a 4
L.scoreLine(item, 'e4 Bc4 Qh5 Qxf7#');
// { legal: true, error: null, played: ['e4', 'Bc4', 'Qh5', 'Qxf7#'], end: 'checkmate', won: true, drawn: false, threat: null }
L.record(item, 'some-model', 0, 'e4 Qh5 Qxf7+ Qxe8');
// { id: 'default-061', player: 'some-model', rep: 0, moves: [...], legal: false, error: 'after-check', won: false, end: 'check', threat: 0, exact: true }
L.table(items, records, players); // the Markdown table of baseline.md, for any players
```

## What the set does not cover

- Only turns with a number card drawn from a pile. No +2 turn (where to put pieces back), no card chosen from
  a hand, no Wild.
- The positions come from games between the AIs, a quarter of them from random against random, and not from
  games a language model would reach. `source` and `turn` are stored so that results can be split.
- "Threat" looks one card ahead and counts only wins at once. The least threat a longer series could leave is
  not computed: it means a proof for every series, which is costly from two moves on.
- No prompt and no model: how a position is shown to a model, and what it is asked, is the next step.
