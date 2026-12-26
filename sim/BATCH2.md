# Batch 2 — design of the next simulation campaign

*Proposal, 19 December 2026. Implemented so far: the three new rule options of §5 (engine, AI awareness,
tests, `RULES.md` §5.1 and §6.6, UVL). Nothing else: no new agent level, no campaign script. The pilot of
§1 ran on a scratch copy of the AI, before those options existed.*

The research question (README): **which features, and which combinations of them, make the most
interesting variants of Chess à la Carte?** Batch 1 (`sim/results.md`) answered a narrower one — how
fast do games end. This document says what batch 1 leaves open (§1), how the literature decides whether
a rule set is good (§2), and then fixes the measures (§3), the agents (§4), the factors (§5), the sample
and its cost (§6), the learning step (§7) and the human check (§8) of batch 2.

## 1. What batch 1 leaves open

| Limit of batch 1 | Consequence |
|---|---|
| One factor at a time around two decks: 89 cells, while the engine accepts 1 980 rule combinations per deck family (220 × 9 highest numbers) | No interaction between options can be estimated, and interactions are the question |
| Only aggregates were kept (winner, turns, last card), not the games | Nothing about what happens inside a game; no measure can be added afterwards |
| Three agents very far apart (smart beats random 200–0) and one pairing across strengths | Whether a variant rewards skill, and how much the cards decide, is not measured |
| The smart AI does not foresee drop mates (README caveat) | "+2 is the killer card" could describe the AI, not the game |
| 200 games per cell | ±7 points on a win rate at 95%: none of the first-player figures between 44% and 56% is an effect |

**Pilot** (19 December; 1 600 games; video rules with the page's deck "max 3" and with the tame deck;
a scratch copy of the smart AI given a defence against one- and two-drop mates). Batch-1 figures
reproduce on the same seeds (max 3: median 18 turns against 17, +2 endings 67% against 66.5%). Four checks
that the design depends on:

| Check | Result | Consequence |
|---|---|---|
| Is "+2 is the killer card" a blind spot of the AI? | Partly. With both players drop-aware, games ending on a +2 go from 67% to 60% (max 3) and from 73% to 53% (tame); median length from 18 to 22 and from 20 to 23 turns | The finding holds in direction; its size belonged to the agent. The drop-aware agent becomes the reference |
| Does a ladder of agents separate? | The bottom does, the top barely. Score of the stronger over 200 games (±7): "sees its own mates" over greedy 88–89%; adding the defence against numbers 56–59%; adding the defence against drops 55–60% | The top of the ladder is too flat to rank variants by skill; it needs a real upper level (§4) |
| Who decides, the deal or the player? Same seed played twice with seats swapped, 100 seeds per pairing | "Sees its own mates" against greedy: the stronger wins both games for 77–79% of the seeds, the same seat wins both for 19–22%. Between neighbours at the top: the same seat wins both for 62–77%, the stronger for 16–28% | A luck measure that needs no baseline (S4). At the top of today's ladder these two decks are mostly decided by the cards — or the agents differ too little. Batch 2 must tell which |
| Does material say who is winning? | No. One turn before the end the eventual winner is ahead by more than a pawn in 35–38% of smart-against-smart games and behind in 41–47% | Lead changes and comebacks cannot be read from material, and the smart AI's evaluation between tactics does not point towards winning. A likely cause, not checked: captured pieces are the ammunition of +2 |

Timings taken during the pilot are not usable: the machine was running many other jobs (load average in
the hundreds when I looked). The max-3 cell of `sim/run.js` took 1.2 s per game against 0.39 s recorded in
`results.json` on 1 December; I take that to be the load, to be confirmed by one run on an idle machine.

## 2. Literature: how a rule set is judged

Sources I read for this note are linked; where I rely on memory or on a search summary only, it is said.

### 2.1 Filters first, quality second

- **Browne & Maire, *Evolutionary Game Design*** ([IEEE TCIAIG 2010](https://cris.maastrichtuniversity.nl/en/publications/evolutionary-game-design); Browne's 2008 thesis; the Ludi system that produced Yavalath).
  57 criteria computed from self-play, in three groups: *intrinsic* (read off the rules), *viability*
  (completion, balance, first-player advantage, drawishness, duration) and *quality* (drama, lead change,
  uncertainty, permanence, killer moves, decisiveness…). The criteria were correlated with human rankings
  of the games and a subset of about 16 was kept. Criterion names are from memory of the paper; I did not
  re-read the list of those that predicted the rankings.
- **Browne's 2022 talk on measuring games** ([slides](https://ludii.games/TalksWorkshop/Metrics.pdf)): a
  *typical* game is fair, decisive and of good length; these three filter out broken rule sets quickly,
  with random playouts, but "don't give much insight into actual quality". His worked example is exactly
  our situation: four rule variants of one game, each failing a different filter.
- **Hom & Marks, *Automatic Design of Balanced Board Games*** ([AIIDE 2007](https://ojs.aaai.org/index.php/AIIDE/article/view/18777)):
  a genetic search over rule sets with two targets only — equally hard to win from either side, rarely drawn.
- **GAVEL** (Todd et al., [NeurIPS 2024](https://arxiv.org/abs/2407.09388)): hard filters (balance and
  agency below 0.5 → rejected), then the **harmonic mean** of six values in [0,1]: balance, decisiveness,
  completion, agency (turns with more than one legal move), coverage, strategic depth (MCTS win rate over
  random), from only 10 MCTS games. The harmonic mean is chosen because it punishes a game that fails one
  criterion. Search is MAP-Elites, i.e. the output is a map of different good games, not one winner.
  The authors say unused rule components go undetected and that no quantitative human validation was done.

→ For us: viability is a set of labels (which filter failed), cheap to compute on every sampled
configuration; quality is measured only on what survives. The failure labels are also the training data
for "bad combinations".

### 2.2 Changing the rules of chess

- **Tomašev, Paquet, Hassabis & Kramnik, *Assessing Game Balance with AlphaZero*** ([arXiv 2009.04374](https://arxiv.org/abs/2009.04374),
  CACM 2022). Nine atomic rule changes (no castling, torpedo pawns, stalemate = win, self-capture…), one
  AlphaZero trained per variant, 10 000 games at 1 s/move and 1 000 at 1 min/move. Measures: draw rate and
  White's expected score with Bayesian intervals, the same from four fixed openings, **how often the new
  rule is actually used** (share of games and of moves), opening diversity, refitted piece values, and
  the change of all of these **with thinking time**. The numbers are paired with Kramnik's reading of the
  games; the authors call the transfer to human play a hypothesis "that would need to be practically validated".
- **Kowalski & Szykuła, *Evolving Chess-like Games Using Relative Algorithm Performance Profiles*** ([EvoApplications 2016](https://www.academia.edu/21541219/Evolving_Chess_like_Games_Using_Relative_Algorithm_Performance_Profiles)),
  after Nielsen, Barros, Togelius & Nelson ([2015](https://www.kmjn.org/publications/GVGprofiles_Evostar15.pdf)):
  a rule set is good if its **profile of results between weak and strong algorithms** resembles the profile
  of known good games. No need to know what good play is. Read from abstracts.
- **Janko & Guid, *A program for Progressive chess*** ([TCS 2016](https://dblp.dagstuhl.de/rec/journals/tcs/JankoG16.html)):
  the closest existing engine to ours (series of moves, Italian rules): A* with dedicated heuristics to find
  mates inside a series, combined with minimax between series. Read from the abstract.
- Precedents for our "too quick" problem in the chess-variant folklore (from memory, not checked here):
  balanced Marseillais chess gives White a single move on the first turn; shogi forbids mate by a dropped pawn.

→ For us: report rule usage and sensitivity to thinking time for every variant; treat a human expert
reading games as part of the method, not as decoration.

### 2.3 Depth: does the game reward thinking?

- **Lantz, Isaksen, Jaffe, Nealen & Togelius, *Depth in Strategic Games*** ([AAAI workshop 2017](https://researchr.org/publication/LantzIJNT17)):
  depth as a long *strategy ladder* — many distinguishable levels of play, each reachable from the one
  below. Seen through slides and citations, not the paper.
- **Browne, *Quickly Detecting Skill Trace in Games*** ([CoG 2022](https://cris.maastrichtuniversity.nl/en/publications/quickly-detecting-skill-trace-in-games);
  procedure taken from the slides above): play UCT with *2m × branching factor* playouts against UCT with
  *m ×*, for m = 1, 2, 4, 8…, 100 games per match or until 95% confidence; plot the stronger side's win rate
  against log₂ m. A pure-chance game gives a flat 0.5; a trivial game falls to 0.5 quickly; a deep game
  keeps rewarding the doubled budget. It needs no game-specific AI; its result depends on search time.
- **Jaffe et al., *Evaluating Competitive Game Balance with Restricted Play*** ([AIIDE 2012](https://ojs.aaai.org/index.php/AIIDE/article/view/12513)):
  balance questions asked as matches between a normal agent and an agent deprived of one capability
  ("never plays this card"). Applied by the authors to a card game.

### 2.4 Luck and skill

- **Duersch, Lambrecht & Oechssler, *Measuring skill and chance in games*** ([EER 2020](https://www.awi.uni-heidelberg.de/md/awi/professuren/with2/duersch_lambrecht_oechssler_2017_dp0643.pdf)):
  fit Elo ratings, take the **standard deviation of the ratings** as the amount of skill, and calibrate it
  against chess mixed with coin flips. Their table: chess 123, tetris 52, **50%-chess 28**, backgammon 12,
  crazy eights 7.5, poker 6 — poker has as much skill as chess with 3 games out of 4 replaced by a coin flip.
  The benchmark is literally "chess diluted by chance", which is what our cards do.
- **Luck analysis in backgammon** ([GNU Backgammon manual](https://www.gnu.org/software/gnubg/manual/html_node/Luck-analysis.html))
  and **AIVAT** (Burch et al., [AAAI 2018](https://arxiv.org/abs/1612.06915)): the luck of a chance event is
  the value after it minus its expected value before it; what remains of the result is attributed to
  decisions. AIVAT uses the same correction to cut the variance of agent comparisons.

→ For us: a card draw is an explicit chance event, so both ideas apply directly (§3, S3–S5).

### 2.5 Tension

- Browne's *drama* (how far behind the eventual winner was), *lead change* and *uncertainty* (how late the
  result stays open) all need an estimate of who is ahead at each turn.
- **Ely, Frankel & Kamenica, *Suspense and Surprise*** ([JPE 2015](https://www.journals.uchicago.edu/doi/10.1086/677350)):
  suspense = variance of the next belief, surprise = size of the last belief change. Read from the abstract.
- **Iida, Takeshita & Yoshimura** ([2003](https://link.springer.com/doi/10.1007/978-0-387-35660-0_8)) and
  the later *game refinement* papers: √B / D (branching factor, game length), about 0.074 for chess, claimed
  to be similar across refined games. Cheap; the evidence is mostly the authors' own. Worth logging, not
  worth optimising.

### 2.6 Searching a space of variants

- **Isaksen, Gopstein, Togelius & Nealen** ([IEEE TCIAIG 2018](https://researchr.org/publication/IsaksenGTN18)):
  a parameterised game explored by simulated players, difficulty read from **survival analysis**; an
  earlier paper looks for variants as *different from each other* as possible.
- **Zook, Fruchter & Riedl** ([FDG 2014](https://arxiv.org/abs/1908.01417)): playtesting as **active learning**
  — choose the next parameter setting to test so as to learn the most.
- **Volz, Rudolph & Naujoks** ([GECCO 2016](https://arxiv.org/abs/1603.03795)): balancing a card deck is
  **multi-objective** (fairness and excitement); a single objective gives worse decks.
- **Fontaine et al.** ([GECCO 2019](https://arxiv.org/abs/1904.10656)), MAP-Elites on Hearthstone decks: keep
  the best candidate *per cell* of a behaviour map.
- 2026 work puts language models in the loop — RuleSmith ([arXiv 2602.06232](https://arxiv.org/abs/2602.06232):
  LLM players plus Bayesian optimisation of rule parameters), MeepleLM ([arXiv 2601.07251](https://arxiv.org/abs/2601.07251):
  a model that criticises rulebooks like a playtester). Known from search results only; not needed here,
  since we have an exact engine and fast agents.

### 2.7 What the literature warns about

1. **The numbers describe a pair (game, agent).** Tomašev's results move with thinking time; skill trace
   "depends on search time"; batch 1 says the same (random: 194 turns, smart: 6).
2. **Self-play metrics are proxies.** GAVEL and Tomašev both stop at "a human should confirm". Rupp et al.
   ([2024](https://arxiv.org/abs/2407.11396)) tested automatically balanced levels on people and found
   that balanced is not the same as good.
3. **One score hides the trade-offs**; the systems that work keep several objectives or a map.

## 3. Measures

A variant is described by a vector, not a score. Thresholds marked ⚑ are conventions to be fixed before
looking at batch 2 data and reported with a sensitivity check. Agreed on 19 December: a median under
8 turns is too short (V3). The others are still proposals.

**A. Viability** — on every sampled configuration, from mirror matches.

| | Measure | Definition here | From |
|---|---|---|---|
| V1 | Completion | share of games with a winner before the turn cap; stalemates and cap counted apart | Browne, GAVEL |
| V2 | Seat advantage | first player's score − 50% ⚑ bad beyond ±5 points | all |
| V3 | Length | time-to-end curve in turns and in chess moves, the cap treated as censoring; ⚑ bad if the median is under 8 turns or over 80 | Browne; Isaksen |
| V4 | Early kills | share of games over within two turns each; plus the exact probability that the first card (or first hand) holds a forced win, from `sim/analysis.js` and the deck — no simulation | batch 1 |
| V5 | Dominant ending | share of wins per ending card kind; ⚑ bad if one kind other than a plain number exceeds 60% | Jaffe |
| V6 | Dead rules | for each option and card of the configuration, how often it changes anything: card-less move chosen, redraw, rescue attempted and successful, Reverse played, hand replaced, cards never played. ⚑ an option active in under 1% of games is dead: the variant behaves as a simpler one | Tomašev (rule usage); GAVEL (stated gap) |

**B. Skill and luck** — on the configurations that pass A, from matches across the ladder of §4.

| | Measure | Definition here | From |
|---|---|---|---|
| S1 | Ladder order | score of each level against the level below, same seeds with seats swapped. Bad if not monotone, or saturated at 100% | RAPP |
| S2 | Skill trace | score gained per doubling of the search budget, over three doublings | Browne 2022 |
| S3 | Skill spread | spread of the ladder's Elo ratings under this variant, relative to the widest spread in the sample. Duersch's absolute scale ("x%-chess") would need the same agents to finish classical games; ours do not (greedy against greedy on the classical deck: 78% reach the turn cap) | Duersch et al. |
| S4 | Seat or player | over pairs of games (same seed, seats swapped): share won twice by the stronger agent, twice by the same seat, twice by the weaker | duplicate play |
| S5 | Earned wins | *q* = probability, before the draw, that the card to come gives a forced win (exact, from `findWin` and the drop search). Distribution of *q* at the winning draw: a win at *q* = 0.1 is a lottery ticket, at 0.6 it was prepared | backgammon luck; Ely et al. |
| S6 | What matters | score lost by an agent deprived of one capability: never drops, never declines a card, always plays its highest number, ignores the opponent's threats, never Reverses by choice | Jaffe |

**C. Tension** — from per-turn traces of the same games.

| | Measure | Definition here | From |
|---|---|---|---|
| T1 | Lead changes | changes of the favourite according to the fitted model of §4 (not material), per game; those produced by a Reverse card counted apart | Browne |
| T2 | Comebacks | share of wins in which the winner had been below ⚑ 25%; depth of that deficit | Browne (drama) |
| T3 | Build-up | course of *q* over the game: mean, and share of wins arriving at *q* < 0.2 ("out of the blue") | Ely et al. |
| T4 | Open until when | fraction of the game elapsed when a fitted predictor of the winner first stays above 80% | Browne (uncertainty) |
| T5 | √B / D | game refinement value, logged for comparison with published games | Iida |

**D. Agency and variety**

| | Measure | Definition here | From |
|---|---|---|---|
| A1 | Real choices | share of turns with at least two options whose evaluated results differ; share of idle turns (Skip, 0, Reverse, forced redraw) | GAVEL (weaker form) |
| A2 | Card choices | hands only: playable cards per turn; entropy of the kinds played | — |
| A3 | Variety | entropy of the first series, of the mating pattern (piece, move or drop); share of games in which both sides castle, promote, reach 10 moves each | Tomašev |

**E. Cost of the rules** — read off the configuration.

| | Measure | Definition here | From |
|---|---|---|---|
| C1 | Rule distance | number of options that differ from the video's rules; from classical chess plus the card game | Browne (intrinsic) |
| C2 | Exceptions | special cases fired per game: redraw in check, rescue series, Italian exception, hand replaced | Browne (elegance) |

There is deliberately **no target for luck**. A game in which the cards never decide has useless cards; one
in which they always decide has a useless board. Where the good band lies is a question for §8; the map of
§7 keeps luck as an axis.

## 4. The instrument: a ladder of agents

Every measure of §3 is a property of a (variant, agent) pair, so the agents are specified like an
apparatus: fixed levels, the same for all variants, each defined by what it sees.

| Level | Agent | Sees |
|---|---|---|
| L0 | random | nothing |
| L1 | greedy | a win in one action, captures |
| L2 | smart, `riskLen: 0` | every forced win inside its own series; no defence |
| L3 | smart (batch 1) | + avoids leaving a forced win to the opponent's next number card |
| L4 | smart, drop-aware (pilot) | + avoids leaving a mate by one or two drops |
| L5 | L4 with doubled budgets (`winNodes`, `beam`, `finals`, `riskNodes`) | same, searched wider — for S2 |

Pilot: L1 → L2 is worth about 350 Elo; L2 → L3 and L3 → L4 between 30 and 70 each (two decks, 200 games
per pairing). So today's ladder has one large step and then a plateau.

Rules for the instrument:

- **Calibrate before measuring.** Run the ladder on six reference configurations (classical; video;
  page default; tame; tame with hands; king capture) and check L(k+1) beats L(k) on each. A rule family in
  which the order breaks (the README already suspects "checkmate escapable" and the Uno race) is reported
  as *not measured*, not as a bad variant.
- **Give the ladder a top.** If L5 does not beat L4 clearly at stage 0, wider search is not what is
  missing. Two candidates, in this order: (1) replace material by an **evaluation fitted on the outcomes**
  of stage 0 games (logistic model on material, pieces in hand, *q* for both sides, check, cards left) —
  the pilot shows material does not predict the winner; (2) one more ply: expectation over the opponent's
  next card *and* our best reply. Stage B waits for a level that scores at least 60% against L4 on the
  references.
- **Who is ahead** is the same fitted model, used for the tension measures. If it cannot name the winner
  two turns before the end in ⚑ 60% of games, the variant is reported as having *no readable lead* —
  itself a description — and T1, T2, T4 are left empty.
- **Log what the search did not prove**: `stats.inexact` per game, so that results for numbers above 5 can
  be discounted.
- **Hands**: the agents do not model the opponent's hand. Hand variants get the same measures with this
  caveat attached; fixing it (sampling the hidden hand) is outside batch 2.
- **Keep the games.** One JSON line per game: seed, configuration, agents, result, and per turn the card,
  the moves, material seen by P0, *q*, number of options, idle or not. The engine already replays a game
  from `seed` and `history`, so any later measure can be computed without playing again.

## 5. Factors

Existing options (engine names), all crossed:

| Factor | Levels |
|---|---|
| `winCondition` × `checkInSeries` × `checkEvasion` × `mateEscape` | 13 valid combinations |
| `mustPlayAll` | true, false (not with `lastOnly`) |
| `cardSource` / `handPolicy` / `unoWin` | pile, separate, hand-refill, hand-uno, hand-uno + Uno win |
| `cardless` | none, oneMove |
| `handSize` | 3, 5, 7 (hands only) |

The deck becomes numeric instead of five presets (the engine already takes counts):

| Deck factor | Range | Why |
|---|---|---|
| highest number | 1–6 (7–9 only as a few known-bad points) | the cliff of batch 1 |
| shape of the numbers | flat (video: 8 of each) … halving (tame: 16, 8, 4) | separates "has a 3" from "often a 3" |
| share of Skip + 0 | 0–25% | idle turns |
| share of Reverse | 0–25% | lead changes by card |
| share of +2 | 0–25% | drop mates |
| Wild, Wild +4 | 0, 4, 8 each | choice; `FirstCardCanWin` holds as soon as there is a Wild |

Derived features are given to the learner next to the raw ones, because they are what should generalise:
expected moves per card, its variance, P(card ≥ 4), P(idle card), P(+2), and for hands P(a hand of *h* cards
holds a card ≥ 4).

**Three new options**, because batch 1 already identified the two mechanisms that kill games (numbers ≥ 4
on the first cards; drop mates) and the README listed these fixes as "not implemented". Without them batch 2
can only rediscover "cap the numbers at 3". They are now in the engine (`RULES.md` §5.1 and §6.6,
`AMBIGUITIES.md` §15, 14 tests); the page has no control for them yet.

| New option | Levels | Precedent |
|---|---|---|
| `firstTurn` | free; `one`: the first series of each *colour* has a single move, whatever the card | balanced Marseillais chess |
| `dropCheck` | any; `noMate`: no drop may leave the opponent checkmated; `noCheck`: a returned piece may not give check | shogi's pawn-drop rule |
| `dropZone` | any; `ownHalf`: pieces come back on ranks 1–4 (White) or 5–8 (Black) only | README suggestion |

`firstTurn` is counted per colour so that a Reverse cannot give a full series against an army that has not
moved. With it the first card cannot win, whatever the deck (exhaustive over the 15 card kinds and five
readings of the rules). `dropCheck` exists in checkmate mode only (UVL: `KingCapture => DropMayGiveCheck`),
and both drop options matter only when the deck has a +2. The smart AI knows the first-series limit when it
chooses a card and when it weighs the opponent's next card; the drop options reach it through the list of
legal drops. The Lean model covers the base game only and is unchanged.

What `firstTurn = one` buys, exactly (`sim/analysis.js`, section D: the 400 positions after one move each,
White then playing its first whole series):

| Win rule | White wins by force with a 2 | with a 3 | with a 4 | Can Black choose a reply that holds? |
|---|---|---|---|---|
| checkmate, check ends the series | 0 of 400 | 32 | 285 | Always, against a 4 too — but after e3, e4 or Nf3 only …Nh6 does |
| king capture | 12 | 184 | 400 | Never against a 4; not even against a 3 after e3, e4, c3, Nc3 or Na3 |

So with checkmate the rule replaces "a first 4 wins" by "a 4 on the third card wins unless Black found the
reply" — a real decision on move one, which 285 of the 400 pairs of first moves get wrong. With king
capture it only postpones the kill by one turn.

A first look at the effect on games: smart against smart (the batch-1 agent, not drop-aware), video rules,
100 games per row on the batch-1 seeds — so ±10 points on a rate.

| Rules | Median turns | 10%–90% | Over within 4 turns | First player wins | Ends on a +2 | Ends on the top number |
|---|---|---|---|---|---|---|
| numbers 1–4 (video) | 5 | 1–17 | 48% | 57% | 11% | 85% |
| numbers 1–4, `firstTurn = one` | 11 | 5–24 | 10% | 50% | 28% | 65% |
| numbers 1–3 (page) | 18 | 9–35 | 1% | 51% | 67% | 30% |
| numbers 1–3, `firstTurn = one` | 19 | 9–33 | 1% | 53% | 69% | 28% |
| numbers 1–3, `dropCheck = noMate` | 26 | 10–62 | 1% | 43% | 0% | 76% |
| numbers 1–3, `dropCheck = noCheck` | 25 | 12–43 | 1% | 44% | 0% | 69% |
| numbers 1–3, `dropZone = ownHalf` | 34 | 14–66 | 1% | 51% | 7% | 76% |
| numbers 1–3, `noMate` and `ownHalf` | 34 | 14–69 | 1% | 52% | 0% | 80% |
| numbers 1–4, `firstTurn = one` and `noMate` | 12 | 5–31 | 10% | 53% | 0% | 85% |

- `firstTurn = one` matters only when the deck has a 4: games twice as long, early kills from 48% to 10%.
  The 4 still decides two games in three.
- Each drop restriction removes the +2 kill and hands it to the top number. `ownHalf` does it almost alone
  (7% of +2 endings left) and gives the longest games, nearly twice the base; adding `noMate` changes little.
- No option, and neither pair tried, gives games that are not ended by one kind of card in 65–85% of cases.
  That is V5 failing everywhere in this corner of the space — the reason to cross the options with the deck
  factors (fewer top numbers, not only a lower top) rather than to tune one at a time.


Size: 220 existing rule combinations × 2 × 3 × 2 new ones = 2 640, × hand sizes on the 3/5 that use hands,
× a continuous deck. Not enumerable; sampled.

## 6. Sample, stages and cost

Cost basis, one core, from the times recorded by batch 1: 0.4–0.5 s per game for L3 on a pile with numbers
up to 3, a few milliseconds for L1; the drop-aware L4 cost 15–25% more than L3 in the pilot (same load on
both). Hands cost about twice a pile, and "hand + card optional" 15 to 35 times (three such cells took 71%
of batch 1's CPU time), so every configuration gets a wall-clock cap and those that hit it are listed. The
table assumes 0.8 s per game on average and 12 fast cores (the machine has 4 slow ones too) on an otherwise
idle machine: about **18 hours** in all.

Sampling: **level-balanced** rather than uniform over valid configurations — king capture is 9% of the
valid configurations only because it has no check sub-options, and the learner needs each level of each
factor equally often. Deck factors by Latin hypercube. With 2 000 configurations every triple of levels
is covered many times (the rarest — one highest number, one card source, one check rule: 1 in 90 — about 20 times), so no covering array is needed.
The 89 cells of batch 1 and the six reference configurations are added as fixed points.

| Stage | Configurations | Games per configuration | Agents | Purpose | Hours (12 cores) |
|---|---|---|---|---|---|
| 0 Calibration | 6 references | 400 per pairing | full ladder, round robin | §4: is the instrument ordered, does it have a top? Fit the evaluation | under 1 |
| A Screening | 2 000 sampled + 95 fixed | up to 100 | L4 mirror | viability labels V1–V6 for all; a configuration stops early once a filter is failed beyond doubt (sequential test) | 2–4 |
| B Quality | those that pass A (my guess: 300) + 100 that fail, drawn at random | 400 mirror + 3 ladder pairings × 100 seeds × 2 seats | top four levels | S1–S5, T1–T5, A1–A3 | 7 |
| C Active round | 300 new configurations chosen by the models of §7 | as A, then B for those that pass | | sharpen the boundary and the best regions | 2–3 |
| D Finalists | about 20, one or two per cell of the map | 2 000 mirror on **fresh seeds**, round robin of the ladder, S6 probes | all | confirm; candidates for §8 | 4 |

Statistics:

- 400 mirror games give ±5 points on a rate; the paired design of S1/S4 (same seed, seats swapped) removes
  the deal from the comparison of two agents.
- Thousands of configurations are compared, so the best ones are partly lucky. Stage D replays the
  finalists on seeds not used before; only stage D figures are quoted for a named variant.
- Length is censored at 300 turns: use the survival curve, not the median of truncated values.

## 7. Learning step

Data: one row per configuration; columns = options (one-hot), deck factors, derived features; targets =
the failure labels of A, then each measure of B–D.

1. **Bad combinations.** Shallow trees and rule lists on each failure label separately (ends at once;
   never ends; seat-biased; one card decides; dead rule), because "bad" has several unrelated causes and a
   single label would blur them. Output: rules of the form *hand ∧ P(card ≥ 4) > 0.1 ⇒ ends at once*, with
   precision and recall on held-out configurations. A crisp rule about the first turns is then **proved or
   refuted exhaustively** with `sim/analysis.js`, as was done for `FirstCardCanWin`, and enters the UVL
   file as a constraint or a derived comment.
2. **Effects and interactions.** A boosted model per measure, read through main effects and pairwise
   interaction strength; and, for readable sizes, a linear model with the pairwise terms the boosted model
   ranks first. Answers "which pairs of options matter together".
3. **Map, not podium.** Cells = length (short / medium / long) × share of seeds decided by the seat, S4 (three bands) × pile or hand.
   In each cell keep the non-dominated configurations on (S1–S2 depth, T2–T3 tension, A1 agency, −C1 rule
   distance). This is what "the most interesting variants" will mean operationally: the best variant of
   each kind, plus the rules that predict membership.
4. **Does it transfer across players?** Fit on L3 games, test on L4 and L5. A rule that holds at every
   level is about the game. A rule that flips is about the player — and is itself a result: a variant
   may be good for beginners and broken for experts. The level plays the role a workload plays for a
   configurable system.

Stage C picks configurations where the viability models disagree or are near 0.5, and where the model
predicts a place on a cell's front with high uncertainty.

## 8. Human check

No composite is trusted before it has met people; every paper of §2.7 says so.

- **Free data first.** Every finished lobby game is already published on the relays as a record that the
  engine replays (`chessalacarte-games-1`), and saved games can be exported. For each configuration
  actually played by humans, compute V1–V6 and T1–T2 on those games and compare with the
  prediction at each level: which level of the ladder do human games resemble?
- **One question after a game** ("again with these rules?" yes / no), stored with the rules. This is the
  cheapest label that Browne's method needs to select which measures predict preference.
- **Finalists played for real**: the 20 variants of stage D as presets in the page, in random order.
- A strong chess player reading twenty games per finalist, as Kramnik did.

## 9. Threats to validity

- The agents were tuned on the default rules; variants that need another plan (escapable mate, Uno race)
  are measured with a weaker instrument. Mitigation: §4 calibration per family, S6 probes.
- Node budgets make the search inexact for long series; logged, not corrected.
- "Who is ahead" rests on a fitted model (material fails, §1). T3 and S5 do not depend on it: *q* is
  computed exactly, within the node budget.
- The pilot covers two decks, one rule set and 100 seeds per cell. Its four results are reasons for the
  design, not findings about the game.
- Thresholds ⚑ are choices. They are fixed beforehand and varied afterwards.
- The agents do not get tired, do not misread a four-move series and do not bluff. Humans do. §8.

## 10. Order of work

1. Time one batch-1 cell again on an idle machine (§1): 0.39 s per game expected.
2. Agents: drop-aware defence in `src/ai.js` (appendix), named levels L0–L5, per-game JSON lines with traces in `sim/`.
   Stage 0 on the six references. **Decision point**: is the ladder ordered, and does it have a top? If not,
   fit the evaluation and repeat stage 0 before anything else is run.
3. The three new options (engine, rules, UVL, tests) — **done**; a control in the page is still to add.
4. Stage A, then B. First learning pass (§7.1–7.2).
5. Stage C, then D. Map and rules; README section.
6. Human check on the finalists.

## Appendix: the drop-aware defence used in the pilot

Added to the smart agent's `scoreFinal`, next to the existing `danger` (probability that the opponent's
next number card gives a forced win): `d = min(1, d + dropDanger(...))`.

```js
/** Probability that `color`, to play next, draws a +2/+4 with which it mates by one or two drops. */
function dropDanger(cfg, pos, color, probs) {
  if (cfg.winCondition !== 'checkmate') return 0;
  const p = (probs['+2'] || 0) + (probs['+4'] || 0);
  if (!p) return 0;
  let npool = 0; for (let t = P; t <= Q; t++) npool += pos.pool[color][t];
  if (!npool || E.inCheck(pos, color)) return 0;
  const first = E.dropOptions(cfg, pos, color, 2);
  if (first.some(x => x.mate)) return p;
  if (npool < 2) return 0;
  for (const a of first) { if (a.ends) continue; if (E.dropOptions(cfg, a.pos, color, 1).some(x => x.mate)) return p; }
  return 0;
}
```

It ignores a drop mate delivered while the dropper is in check, three- and four-drop mates of a Wild +4,
and a Wild declared as +2.
