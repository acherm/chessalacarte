/-
  Chess à la Carte, part 5: randomized self-play as a sanity check of the model.
  This is TESTING, not proof: pseudo-random games are played with `step` and a number of
  properties are checked in every visited state — including the properties listed as UNPROVED
  in Theorems.lean.  The final `theorem` only says "these particular games passed the checks"
  (evaluated with `native_decide`).
-/
import ChessALaCarte.Traces
namespace ChessALaCarte

def nextSeed (x : Nat) : Nat := (x * 6364136223846793005 + 1442695040888963407) % 2 ^ 64
def pick (seed n : Nat) : Nat := (seed / 2 ^ 33) % n

/-- A small deck to draw from (with replacement). -/
def sampleCards : List Card :=
  [.num 0, .num 1, .num 1, .num 2, .num 2, .num 3, .num 4, .num 5,
   .skip, .reverse, .plus2, .plus2, .wild, .wild4]

/-- Candidate actions in the current phase, in pseudo-random order (not all of them legal). -/
def candidates (s : State) (seed : Nat) : List Action :=
  let rot {α} (l : List α) : List α := l.rotateLeft (pick seed l.length)
  match s.phase with
  | .awaitDraw => [.draw (sampleCards.getD (pick seed sampleCards.length) .skip)]
  | .awaitWild => rot [.choose (.num 1), .choose (.num 3), .choose .skip, .choose .reverse, .choose .plus2]
  | .series _ _ =>
    let ms := rot ((pseudoMoves false s.pos s.stm).map Action.move)
    if seed % 5 = 0 then .stop :: ms else ms ++ [.stop]
  | .drops _ =>
    let ds := rot ((s.pool s.stm).eraseDups.flatMap fun kd => allSquares.map fun t => Action.drop kd t)
    if seed % 3 = 0 then .stop :: ds else ds ++ [.stop]

def kingCount (b : Board) (c : Color) : Nat :=
  (allSquares.filter fun s => b.get s == some ⟨c, .king⟩).length

/-- Legal moves computed WITHOUT the both-kings validation of `safeAfter`:
    pseudo-legal, does not capture a king, does not leave the mover in check. -/
def legalMovesAlt (P : Pos) (c : Color) : List Move :=
  (pseudoMoves true P c).filter fun m =>
    !((applyMove P m).2.any fun q => q.kind == .king) && !inCheck (applyMove P m).1.board c

/-- Properties checked in every visited state. -/
def stateOk (cfg : Config) (s : State) : Bool :=
  let b := s.pos.board
  let w := kingCount b .white
  let k := kingCount b .black
  -- person to act is determined by the parity of the turn counter (proved: `reachable_toAct`)
  (s.toAct == if s.turns % 2 = 0 then .P0 else .P1) &&
  (match cfg.winCondition with
   | .checkmate =>
     -- exactly one king each, always (proved in the weaker "at least one" form: `reachable_kings`)
     w == 1 && k == 1 &&
     (s.result.isSome ||
       -- UNPROVED claim: the king validation in `safeAfter` is redundant
       (legalMoves s.pos s.stm == legalMovesAlt s.pos s.stm &&
        (s.phase != .awaitDraw ||
          -- proved: `nonmover_not_in_check`, `reachable_live`
          (!inCheck b s.stm.other && !(legalMoves s.pos s.stm).isEmpty))))
   | .kingCapture =>
     -- UNPROVED claim: one king each while running or drawn; exactly one king after a win,
     -- and it belongs to the winner
     match s.result with
     | some (.win p) =>
       w + k == 1 && (if holder s.whiteHolder .white = p then w == 1 else k == 1)
     | _ => w == 1 && k == 1)

/-- Play one pseudo-random game for at most `fuel` actions. Returns `none` if a check failed
    or a running state was found in which no candidate action is accepted (deadlock);
    otherwise the final state. -/
def playout (cfg : Config) : Nat → Nat → State → Option State
  | 0, _, s => some s
  | fuel + 1, seed, s =>
    if !stateOk cfg s then none
    else if s.result.isSome then some s
    else match (candidates s seed).findSome? fun a => stateOf (step cfg s a) with
      | some s' => playout cfg fuel (nextSeed seed) s'
      | none => none

/-- The 12 checkmate-mode configurations and the 2 king-capture ones, with a turn limit. -/
def playoutConfigs (maxTurns : Nat) : List Config :=
  (allConfigs.filter fun c =>
      c.winCondition = .checkmate ∨ (c.checkInSeries = .endsSeries ∧ c.checkEvasion = .redraw)).map
    fun c => { c with maxTurns := some maxTurns }

/-- TEST (not a general theorem): one short game (15 turns) per configuration; all checks pass,
    no deadlock.  `lake exe playout [n]` plays n 60-turn games per configuration, compiled. -/
theorem playouts_pass :
    ((playoutConfigs 15).all fun cfg => (playout cfg 300 11 init).isSome) = true := by
  native_decide

end ChessALaCarte
