/-
  Chess à la Carte, part 2: configuration, cards, game state and the transition function `step`.
  Section numbers (§) refer to RULES.md.  Choices made where RULES.md is silent or ambiguous
  are tagged [SI-n] and explained in SPEC_ISSUES.md.
-/
import ChessALaCarte.Chess
namespace ChessALaCarte

/-! ## Configuration (variation points) -/

inductive WinCondition | checkmate | kingCapture
  deriving DecidableEq, Repr
inductive CheckInSeries | endsSeries | lastOnly | free
  deriving DecidableEq, Repr
inductive CheckEvasion | redraw | lose
  deriving DecidableEq, Repr

structure Config where
  winCondition  : WinCondition  := .checkmate
  checkInSeries : CheckInSeries := .endsSeries
  checkEvasion  : CheckEvasion  := .redraw
  mustPlayAll   : Bool          := true
  /-- Largest number card in the deck; also bounds the number a Wild may stand for. [SI-1] -/
  maxNumber     : Nat           := 9
  /-- The game is drawn after this many turns; `none` = no limit. [SI-2] -/
  maxTurns      : Option Nat    := none
  deriving DecidableEq, Repr

/-! ## Persons, cards, actions -/

inductive Person | P0 | P1
  deriving DecidableEq, Repr

def Person.other : Person → Person
  | .P0 => .P1
  | .P1 => .P0

inductive Card
  | num (n : Nat) | skip | reverse | plus2 | wild | wild4
  deriving DecidableEq, Repr

/-- What a Wild card may be declared as (§3). -/
inductive WildChoice
  | num (n : Nat) | skip | reverse | plus2
  deriving DecidableEq, Repr

/-- The effect of a card once Wild is resolved. -/
inductive Effect
  | series (n : Nat)   -- play n ≥ 1 chess moves
  | skip               -- no move (Skip, number 0)
  | reverse            -- swap colours
  | drops (k : Nat)    -- put back up to k captured pieces
  deriving DecidableEq, Repr

def Card.effect? : Card → Option Effect
  | .num 0   => some .skip
  | .num n   => some (.series n)
  | .skip    => some .skip
  | .reverse => some .reverse
  | .plus2   => some (.drops 2)
  | .wild4   => some (.drops 4)
  | .wild    => none            -- needs a `choose` action first

def WildChoice.effect : WildChoice → Effect
  | .num n   => .series n
  | .skip    => .skip
  | .reverse => .reverse
  | .plus2   => .drops 2

/-- Number cards go up to `cfg.maxNumber`. [SI-1] -/
def Card.inDeck (cfg : Config) : Card → Bool
  | .num n => n ≤ cfg.maxNumber
  | _ => true

/-- A Wild may stand for a number 1..maxNumber, Skip, Reverse or +2 (§3). -/
def WildChoice.allowed (cfg : Config) : WildChoice → Bool
  | .num n => 1 ≤ n && n ≤ cfg.maxNumber
  | _ => true

/-- The deck is external nondeterminism: the trace says which card is drawn. -/
inductive Action
  | draw (c : Card)                -- draw a card (the environment picks `c`)
  | choose (w : WildChoice)        -- declare what the Wild just drawn stands for
  | move (m : Move)                -- next chess move of the current series
  | drop (k : Kind) (t : Square)   -- put a captured piece back on square t
  | stop                           -- end the drop phase / stop the series early
  deriving DecidableEq, Repr

inductive Result
  | win (p : Person) | draw
  deriving DecidableEq, Repr

/-- Where we are inside a turn. -/
inductive Phase
  | awaitDraw                      -- turn boundary: the person to act must draw
  | awaitWild                      -- a Wild was drawn and must be declared
  | series (n played : Nat)        -- number card n: `played` moves made so far (played < n)
  | drops (left : Nat)             -- +2 / +4: `left` drops still allowed
  deriving DecidableEq, Repr

/-! ## Game state -/

structure State where
  pos         : Pos                 -- board, castling rights, en-passant square
  stm         : Color               -- colour to move
  whiteHolder : Person              -- who currently holds White
  poolW       : List Kind           -- captured white pieces (available to White for drops)
  poolB       : List Kind           -- captured black pieces
  phase       : Phase
  turns       : Nat                 -- number of cards applied so far
  discard     : List Card           -- every card drawn so far, most recent first
  result      : Option Result       -- `none` while the game is running
  deriving DecidableEq

def State.initial : State :=
  { pos := { board := Board.initial }, stm := .white, whiteHolder := .P0, poolW := [], poolB := [],
    phase := .awaitDraw, turns := 0, discard := [], result := none }

def State.pool (s : State) : Color → List Kind
  | .white => s.poolW
  | .black => s.poolB

def State.setPool (s : State) (c : Color) (l : List Kind) : State :=
  match c with
  | .white => { s with poolW := l }
  | .black => { s with poolB := l }

/-- The person holding colour `c` when `wh` holds White. -/
def holder (wh : Person) : Color → Person
  | .white => wh
  | .black => wh.other

/-- The person to act: always the holder of `stm` (§1). -/
def State.toAct (s : State) : Person := holder s.whiteHolder s.stm

/-- Moves available to colour `c` under the configured win condition (§4.1 / §4.2). -/
def moves (cfg : Config) (P : Pos) (c : Color) : List Move :=
  match cfg.winCondition with
  | .checkmate   => legalMoves P c
  | .kingCapture => pseudoMoves false P c

/-! ## Turn bookkeeping -/

/-- A new turn begins for colour `s.stm`: count the finished turn, then apply the terminal
    test of §2 step 1 (checkmate mode only), then the turn limit [SI-2].
    The test is done eagerly, when the previous turn ends, so that the result is part of
    the state before anybody draws [SI-12]. -/
def nextTurn (cfg : Config) (s : State) : State :=
  let s := { s with phase := .awaitDraw, turns := s.turns + 1 }
  if cfg.winCondition = .checkmate ∧ (legalMoves s.pos s.stm).isEmpty then
    { s with result := some (if inCheck s.pos.board s.stm
                             then .win (holder s.whiteHolder s.stm.other)   -- checkmate
                             else .draw) }                                  -- stalemate
  else if cfg.maxTurns.any (· ≤ s.turns) then { s with result := some .draw }
  else s

/-- The turn passes to the other colour (§2 step 3). -/
def pass (cfg : Config) (s : State) : State :=
  nextTurn cfg { s with stm := s.stm.other }

/-- Non-move cards and drops clear the en-passant square (§4.1). -/
def clearEp (s : State) : State := { s with pos := { s.pos with ep := none } }

/-! ## Cards -/

/-- §3.1: can `c` (in check) get out of check with at most `k` drops from `pool`?
    Only drops that reduce the number of checking pieces are explored; this loses no solution
    because in a minimal resolving set of drops each one blocks a line no other blocks. [SI-6] -/
def canResolve (b : Board) (c : Color) (pool : List Kind) : Nat → Bool
  | 0 => !inCheck b c
  | k + 1 =>
    !inCheck b c ||
    pool.eraseDups.any fun kd => allSquares.any fun t =>
      (b.get t).isNone && !(kd == .pawn && (t.rank == 0 || t.rank == 7)) &&
      (let b' := b.put t (some ⟨c, kd⟩)
       numCheckers b' c < numCheckers b c && canResolve b' c (pool.erase kd) k)

/-- §3.1: does this effect let a player who is in check leave check? -/
def answersCheck (s : State) : Effect → Bool
  | .skip     => false
  | .drops k  => canResolve s.pos.board s.stm (s.pool s.stm) k
  | .series _ => true    -- a legal move exists, otherwise the game would already be over
  | .reverse  => true    -- always applicable: the other person inherits the check

/-- Apply a card effect at the start of a turn. -/
def applyEffect (cfg : Config) (s : State) : Effect → State
  | .series n =>
    -- §4.2: in king-capture mode a player without any move just passes. [SI-9]
    if cfg.winCondition = .kingCapture ∧ (pseudoMoves false s.pos s.stm).isEmpty
    then pass cfg s                             -- no move, no non-move card: e.p. square kept
    else { s with phase := .series n 0 }        -- e.p. square kept for the first move
  | .skip    => pass cfg (clearEp s)
  | .reverse =>
    -- colours are swapped, `stm` is NOT flipped: the other person now holds `stm` and plays.
    -- Reverse leaves the whole position untouched, including the e.p. square (§4.1 as amended) [SI-7].
    -- (Clearing it would let a Reverse checkmate the person who gave a check whose only answer
    -- is an e.p. capture.)
    nextTurn cfg { s with whiteHolder := s.whiteHolder.other }
  | .drops k =>
    -- with an empty pool the card is a pass [SI-8]
    if (s.pool s.stm).isEmpty then pass cfg (clearEp s)
    else { clearEp s with phase := .drops k }

/-- The person to act draws card `c`. -/
def drawCard (cfg : Config) (s : State) (c : Card) : Except String State :=
  let s := { s with discard := c :: s.discard }
  match c.effect? with
  | none => .ok { s with phase := .awaitWild }
  | some e =>
    if ¬ c.inDeck cfg then
      .error "no such number card in the deck"
    else if cfg.winCondition = .checkmate ∧ inCheck s.pos.board s.stm ∧ ¬ answersCheck s e then
      -- §3.1: the card cannot answer the check
      match cfg.checkEvasion with
      | .redraw => .ok s                                           -- discarded, draw again [SI-3]
      | .lose   => .ok { s with result := some (.win s.toAct.other) }  -- "card mate"
    else .ok (applyEffect cfg s e)

/-- The person to act declares the Wild card just drawn. -/
def chooseWild (cfg : Config) (s : State) (w : WildChoice) : Except String State :=
  if ¬ w.allowed cfg then
    .error "a Wild may stand for a number 1..maxNumber only"
  else if cfg.winCondition = .checkmate ∧ inCheck s.pos.board s.stm ∧ ¬ answersCheck s w.effect then
    .error "this choice does not answer the check"                 -- [SI-4]
  else .ok (applyEffect cfg s w.effect)

/-! ## Series of moves (§4) -/

/-- The state right after chess move `m`: new position, captured piece sent to its pool. -/
def afterMove (s : State) (m : Move) : State :=
  let s' := { s with pos := (applyMove s.pos m).1 }
  match (applyMove s.pos m).2 with
  | some q => if q.kind = .king then s' else s'.setPool q.color (q.kind :: s'.pool q.color)
  | none => s'

/-- Move number `k+1` of a series of `n`. -/
def playMove (cfg : Config) (s : State) (n k : Nat) (m : Move) : Except String State :=
  let me := s.stm
  let opp := me.other
  if ¬ (moves cfg s.pos me).contains m then .error "illegal move" else
  let s' := afterMove s m
  let last := k + 1 = n
  if cfg.winCondition = .kingCapture then
    -- §4.2: no notion of check; capturing the king wins at once
    if ((applyMove s.pos m).2.any fun q => q.kind = .king) then
      .ok { s' with result := some (.win s.toAct) }
    else if last ∨ (pseudoMoves false s'.pos me).isEmpty then .ok (pass cfg s')
    else .ok { s' with phase := .series n (k + 1) }
  else
    -- §4.1
    let check := inCheck s'.pos.board opp
    let allMovesCheck := (legalMoves s.pos me).all fun m' => inCheck (applyMove s.pos m').1.board opp
    if cfg.checkInSeries = .lastOnly ∧ check ∧ ¬ last ∧ ¬ allMovesCheck then   -- [SI-10]
      .error "under lastOnly only the last move of the series may give check"
    else if check ∧ (legalMoves s'.pos opp).isEmpty then
      .ok { s' with result := some (.win s.toAct) }                -- checkmate, tested after every move
    else if (check ∧ cfg.checkInSeries ≠ .free)                    -- a check ends the series
          ∨ last                                                   -- all n moves played
          ∨ (legalMoves s'.pos me).isEmpty then                    -- mover has no legal move left
      .ok (pass cfg s')
    else .ok { s' with phase := .series n (k + 1) }

/-! ## Drops (§5) -/

/-- Drop a piece of kind `kd` from the mover's pool on `t`; `left` drops remain after this one. -/
def playDrop (cfg : Config) (s : State) (left : Nat) (kd : Kind) (t : Square) : Except String State :=
  let me := s.stm
  let opp := me.other
  if ¬ (s.pool me).contains kd then .error "no such piece in the pool"
  else if (s.pos.board.get t).isSome then .error "square is not empty"
  else if kd = .pawn ∧ (t.rank = 0 ∨ t.rank = 7) then .error "pawns may not be dropped on ranks 1 and 8"
  else
    let s' := ({ s with pos := { s.pos with board := s.pos.board.put t (some ⟨me, kd⟩), ep := none } }
                ).setPool me ((s.pool me).erase kd)
    let b := s'.pos.board
    if cfg.winCondition = .kingCapture then
      .ok (if left = 0 ∨ (s'.pool me).isEmpty then pass cfg s' else { s' with phase := .drops left })
    else if inCheck b me then
      -- still in check: the remaining drops must be able to resolve it (§5, §3.1) [SI-5]
      if canResolve b me (s'.pool me) left then .ok { s' with phase := .drops left }
      else .error "drop leaves no way to get out of check"
    else if inCheck b opp ∧ (legalMoves s'.pos opp).isEmpty then
      .ok { s' with result := some (.win s.toAct) }                -- drop mate
    else if (inCheck b opp ∧ cfg.checkInSeries ≠ .free)             -- a check ends the phase
          ∨ left = 0 ∨ (s'.pool me).isEmpty then                    -- nothing left to drop [SI-8]
      .ok (pass cfg s')
    else .ok { s' with phase := .drops left }

/-! ## The transition function -/

def step (cfg : Config) (s : State) (a : Action) : Except String State :=
  if s.result.isSome then .error "the game is over" else
  match s.phase, a with
  | .awaitDraw, .draw c => drawCard cfg s c
  | .awaitWild, .choose w => chooseWild cfg s w
  | .series n k, .move m => playMove cfg s n k m
  | .series _ k, .stop =>
    -- `mustPlayAll = false`: the player may stop after at least one move
    if cfg.mustPlayAll ∨ k = 0 then .error "the series must be played in full" else .ok (pass cfg s)
  | .drops (left + 1), .drop kd t => playDrop cfg s left kd t
  | .drops _, .stop =>
    -- drops are optional, but the dropper may not end the phase in check
    if cfg.winCondition = .checkmate ∧ inCheck s.pos.board s.stm
    then .error "cannot end the drop phase in check" else .ok (pass cfg s)
  | _, _ => .error "action not allowed in this phase"

/-- Run a list of actions; the first rejected action aborts. -/
def run (cfg : Config) (s : State) (as : List Action) : Except String State :=
  as.foldlM (step cfg) s

end ChessALaCarte
