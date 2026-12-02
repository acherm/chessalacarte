/-
  Chess à la Carte, part 3: the reference traces of RULES.md §6 as machine-checked theorems.
  Everything in this file is checked by evaluation (`native_decide`): the compiled `step`
  function is run on the trace.  Moves are in coordinate notation, SAN in comments.
-/
import ChessALaCarte.Game
namespace ChessALaCarte

/-! ## Small notation helpers -/

def parseSq (f r : Char) : Square := mkSq (f.toNat - 'a'.toNat) (r.toNat - '1'.toNat)

def parseKind : Char → Kind
  | 'n' | 'N' => .knight | 'b' | 'B' => .bishop | 'r' | 'R' => .rook
  | 'q' | 'Q' => .queen  | 'k' | 'K' => .king   | _ => .pawn

/-- `mv "e2e4"`, `mv "e7e8q"`. Malformed strings give a move that is never legal. -/
def mv (s : String) : Action :=
  match s.toList with
  | [a, b, c, d]    => .move ⟨parseSq a b, parseSq c d, none⟩
  | [a, b, c, d, p] => .move ⟨parseSq a b, parseSq c d, some (parseKind p)⟩
  | _ => .move ⟨0, 0, none⟩

/-- `dr "B@d5"`. -/
def dr (s : String) : Action :=
  match s.toList with
  | [k, '@', f, r] => .drop (parseKind k) (parseSq f r)
  | _ => .drop .king 0

def card (n : Nat) : Action := .draw (.num n)

def stateOf : Except String State → Option State
  | .ok s => some s
  | .error _ => none

/-- The trace is accepted and ends in a state satisfying `p`. -/
def accepts (cfg : Config) (s : State) (as : List Action) (p : State → Bool) : Bool :=
  match run cfg s as with
  | .ok s' => p s'
  | .error _ => false

/-- The prefix `as` is accepted, and then action `a` is rejected. -/
def rejectsAfter (cfg : Config) (s : State) (as : List Action) (a : Action) : Bool :=
  match run cfg s as with
  | .ok s' => !(step cfg s' a).isOk
  | .error _ => false

def wonBy (p : Person) (s : State) : Bool := s.result == some (.win p)
def running (s : State) : Bool := s.result == none

abbrev init := State.initial
def allConfigs : List Config := Id.run do
  let mut l := []
  for w in [WinCondition.checkmate, .kingCapture] do
    for c in [CheckInSeries.endsSeries, .lastOnly, .free] do
      for e in [CheckEvasion.redraw, .lose] do
        for m in [true, false] do
          l := { winCondition := w, checkInSeries := c, checkEvasion := e, mustPlayAll := m } :: l
  return l
def checkmateConfigs : List Config := allConfigs.filter (·.winCondition = .checkmate)

/-! ## §6.1 The video demonstration (default configuration) -/

def demo : List Action :=
  [ card 3, mv "e2e4", mv "f1c4", mv "d1h5",                 -- P0 (White): e4, Bc4, Qh5
    card 4, mv "g8f6", mv "f6h5", mv "b7b5", mv "b5c4",      -- P1 (Black): Nf6, Nxh5, b5, bxc4
    .draw .plus2, dr "B@d5", dr "Q@f3",                      -- P0 (White): B@d5, Q@f3
    .draw .reverse,                                          -- P1 draws Reverse
    .draw .skip,                                             -- P0 (now Black) draws Skip
    card 1, mv "f3f7" ]                                      -- P1 (now White): Qxf7#

/-- §6.1: the whole demonstration is accepted and P1 wins. -/
theorem demo_accepted_P1_wins : accepts {} init demo (wonBy .P1) = true := by native_decide

/-- §6.1: the win is a checkmate of Black, delivered by White, which P1 holds at that point. -/
theorem demo_is_checkmate :
    accepts {} init demo (fun s =>
      s.stm == .white && s.whiteHolder == .P1 &&
      inCheck s.pos.board .black && (legalMoves s.pos .black).isEmpty) = true := by native_decide

/-- §6.1, intermediate facts: after the captures White's pool is {B, Q}; after Reverse it is
    Black to move and P0 holds Black; before the last card the game is still running. -/
theorem demo_intermediate :
    accepts {} init (demo.take 9) (fun s => s.poolW == [.bishop, .queen] && s.toAct == .P0) = true ∧
    accepts {} init (demo.take 13) (fun s => s.stm == .black && s.toAct == .P0 && s.whiteHolder == .P1) = true ∧
    accepts {} init (demo.take 14) (fun s => s.stm == .white && s.toAct == .P1 && running s) = true := by
  native_decide

/-! ## §6.2 Giri's objection -/

def opening : List Action := [card 3, mv "e2e4", mv "f1c4", mv "d1h5"]
/-- Black draws 4 and plays e6, Qf6; then wants Qxf2+ and Qxe1. -/
def giriPrefix : List Action := opening ++ [card 4, mv "e7e6", mv "d8f6"]
def Qxf2 := mv "f6f2"
def Qxe1 := mv "f2e1"

/-- Row 1, `kingCapture`: accepted, P1 (Black) wins by capturing the king on move 4. -/
theorem giri_kingCapture :
    accepts { winCondition := .kingCapture } init (giriPrefix ++ [Qxf2, Qxe1])
      (fun s => wonBy .P1 s && !hasKing s.pos.board .white) = true := by native_decide

/-- Row 2, `checkmate + endsSeries`: Qxf2+ is accepted and ends the series (White is to draw,
    and is in check); Qxe1 is then rejected; White can answer with a 1: Kxf2. -/
theorem giri_endsSeries :
    accepts {} init (giriPrefix ++ [Qxf2])
      (fun s => s.phase == .awaitDraw && s.stm == .white && inCheck s.pos.board .white && running s) = true ∧
    rejectsAfter {} init (giriPrefix ++ [Qxf2]) Qxe1 = true ∧
    accepts {} init (giriPrefix ++ [Qxf2, card 1, mv "e1f2"]) running = true := by native_decide

/-- Row 3, `checkmate + lastOnly`: Qxf2+ is rejected as 3rd move of 4 … -/
theorem giri_lastOnly_rejected :
    rejectsAfter { checkInSeries := .lastOnly } init giriPrefix Qxf2 = true := by native_decide

/-- … but the same move is accepted as the last move of a series of 3. -/
theorem giri_lastOnly_as_last :
    accepts { checkInSeries := .lastOnly } init
      (opening ++ [card 3, mv "e7e6", mv "d8f6", Qxf2])
      (fun s => s.phase == .awaitDraw && s.stm == .white && running s) = true := by native_decide

/-- Row 4, `checkmate + free`: Qxf2+ is accepted and the series continues (move 4 of 4 is due),
    but Qxe1 is rejected (it would capture the king). -/
theorem giri_free :
    accepts { checkInSeries := .free } init (giriPrefix ++ [Qxf2])
      (fun s => s.phase == .series 4 3 && s.stm == .black && running s) = true ∧
    rejectsAfter { checkInSeries := .free } init (giriPrefix ++ [Qxf2]) Qxe1 = true := by native_decide

/-! ## §6.3 Scholar's mate on turn 1 -/

/-- White draws 4: e4, Bc4, Qh5, Qxf7# wins at once in all 12 checkmate-mode configurations. -/
theorem scholars_mate :
    checkmateConfigs.length = 12 ∧
    checkmateConfigs.all (fun cfg =>
      accepts cfg init [card 4, mv "e2e4", mv "f1c4", mv "d1h5", mv "h5f7"] (wonBy .P0)) = true := by
  native_decide

/-! ## §3.1 Cards that cannot answer a check -/

/-- White draws 3: e4, Qh5, Qxf7+ (not mate: Kxf7). Black (P1) is in check and must draw. -/
def checked : List Action := [card 3, mv "e2e4", mv "d1h5", mv "h5f7"]

theorem checked_spec :
    accepts {} init checked (fun s =>
      s.phase == .awaitDraw && s.stm == .black && s.toAct == .P1 &&
      inCheck s.pos.board .black && running s) = true := by native_decide

/-- `redraw`: Skip in check is discarded; the state is unchanged except for the discard pile,
    so it is still P1's turn to draw. Same for the number card 0. -/
theorem skip_in_check_redraw :
    (match run {} init checked with
     | .ok s => stateOf (step {} s (.draw .skip)) == some { s with discard := .skip :: s.discard }
                && stateOf (step {} s (card 0)) == some { s with discard := .num 0 :: s.discard }
     | .error _ => false) = true := by native_decide

/-- `lose`: Skip in check loses at once; the opponent (P0) wins. -/
theorem skip_in_check_lose :
    accepts { checkEvasion := .lose } init (checked ++ [.draw .skip]) (wonBy .P0) = true := by
  native_decide

/-- Reverse in check is accepted (under both policies): the board is unchanged, Black is still
    to move and still in check, but it is now P0 who holds Black and must answer. -/
theorem reverse_in_check :
    [CheckEvasion.redraw, .lose].all (fun e =>
      match run { checkEvasion := e } init checked with
      | .ok s =>
        (match step { checkEvasion := e } s (.draw .reverse) with
         | .ok s' => s'.pos.board == s.pos.board && s'.stm == .black && s'.toAct == .P0 &&
                     s'.whiteHolder == .P1 && s'.phase == .awaitDraw &&
                     inCheck s'.pos.board .black && running s'
         | .error _ => false)
      | .error _ => false) = true := by native_decide

/-- +2 in check when no drop can help (the checking queen is adjacent): treated like Skip. -/
theorem plus2_useless_in_check :
    (match run {} init checked with
     | .ok s => s.poolB == [.pawn] &&
                stateOf (step {} s (.draw .plus2)) == some { s with discard := .plus2 :: s.discard }
     | .error _ => false) = true ∧
    accepts { checkEvasion := .lose } init (checked ++ [.draw .plus2]) (wonBy .P0) = true := by
  native_decide

/-- +2 in check when a drop can block: 1.e4 / d5 / exd5 / Nf6 / Bb5+, Black holds a pawn.
    The card is accepted; P@c6 blocks and is accepted (the pool is then empty, so the turn
    ends); P@a6 (which makes the check
    unanswerable with the remaining drops) is rejected; ending the phase in check is rejected. -/
def blockable : List Action :=
  [card 1, mv "e2e4", card 1, mv "d7d5", card 1, mv "e4d5", card 1, mv "g8f6", card 1, mv "f1b5",
   .draw .plus2]

theorem plus2_blocks_check :
    accepts {} init blockable (fun s => s.phase == .drops 2 && inCheck s.pos.board .black) = true ∧
    accepts {} init (blockable ++ [dr "P@c6"])
      (fun s => s.stm == .white && s.phase == .awaitDraw && running s) = true ∧
    rejectsAfter {} init blockable (dr "P@a6") = true ∧
    rejectsAfter {} init blockable .stop = true := by native_decide

/-- +2 with an empty pool is a pass. -/
theorem plus2_empty_pool :
    accepts {} init [.draw .plus2] (fun s => s.stm == .black && s.turns == 1 && s.phase == .awaitDraw) = true := by
  native_decide

/-! ## A corner case of the literal rules: Reverse clears the e.p. square (SPEC_ISSUES SI-7)

Hand-built position (not shown reachable): White Kh1 Rb1 Rh6 Bd7 Pb2, Black Ka5 Pc4, White (P0)
to move.  After `1: b4+` Black's only legal move is the e.p. capture cxb3.  If Black (P1) draws
a 1, cxb3 is accepted.  If P1 draws Reverse, the e.p. square is cleared (non-move card), P0 now
holds Black, has no legal move and is in check: P0 is checkmated by the check P0 gave, at once. -/

def epCorner : State :=
  let put (b : Board) (x : String × Piece) : Board :=
    match x.1.toList with
    | [f, r] => b.put (parseSq f r) (some x.2)
    | _ => b
  { State.initial with
    pos := { board := [("h1", ⟨.white, .king⟩), ("b1", ⟨.white, .rook⟩), ("h6", ⟨.white, .rook⟩),
                       ("d7", ⟨.white, .bishop⟩), ("b2", ⟨.white, .pawn⟩),
                       ("a5", ⟨.black, .king⟩), ("c4", ⟨.black, .pawn⟩)].foldl put (Vector.replicate 64 none)
             castling := ⟨false, false, false, false⟩ } }

theorem reverse_keeps_ep_corner :
    accepts {} epCorner [card 1, mv "b2b4"] (fun s =>
      running s && s.toAct == .P1 && inCheck s.pos.board .black &&
      legalMoves s.pos .black == [⟨parseSq 'c' '4', parseSq 'b' '3', none⟩]) = true ∧
    accepts {} epCorner [card 1, mv "b2b4", card 1, mv "c4b3"] running = true ∧
    accepts {} epCorner [card 1, mv "b2b4", .draw .reverse] (fun s =>
      running s && s.toAct == .P0 && inCheck s.pos.board .black &&
      legalMoves s.pos .black == [⟨parseSq 'c' '4', parseSq 'b' '3', none⟩]) = true := by native_decide

/-! ## A few more sanity checks of the classical rules inside series -/

/-- En passant is available on the first move of the next series only (§4.1). -/
theorem en_passant :
    -- White: e4, e5 (2 moves). Black: d5 (double step, last move). White: exd6 e.p. accepted.
    accepts {} init [card 2, mv "e2e4", mv "e4e5", card 1, mv "d7d5", card 1, mv "e5d6"]
      (fun s => s.poolB == [.pawn] && s.pos.board.get (parseSq 'd' '5') == none) = true ∧
    -- not as the second move of the series
    rejectsAfter {} init [card 2, mv "e2e4", mv "e4e5", card 1, mv "d7d5", card 2, mv "a2a3"]
      (mv "e5d6") = true ∧
    -- still available after an intervening Reverse (P1 now holds White): Reverse keeps the position
    accepts {} init [card 2, mv "e2e4", mv "e4e5", card 1, mv "d7d5", .draw .reverse, card 1, mv "e5d6"]
      (fun s => s.poolB == [.pawn] && s.toAct == .P0) = true := by native_decide

/-- Castling inside a series; `mustPlayAll = false` allows stopping after one move but not before. -/
theorem castling_and_stop :
    accepts {} init [card 4, mv "g1f3", mv "e2e3", mv "f1e2", mv "e1g1"]
      (fun s => s.pos.board.get (parseSq 'f' '1') == some ⟨.white, .rook⟩ &&
                s.pos.castling.wk == false && s.pos.castling.wq == false && s.pos.castling.bk) = true ∧
    rejectsAfter {} init [card 3, mv "e2e4"] .stop = true ∧
    rejectsAfter { mustPlayAll := false } init [card 3] .stop = true ∧
    accepts { mustPlayAll := false } init [card 3, mv "e2e4", .stop]
      (fun s => s.stm == .black && s.turns == 1) = true := by native_decide

/-- Wild: must be declared; here as a 2. A drawn card above `maxNumber` is rejected. -/
theorem wild_card :
    accepts {} init [.draw .wild, .choose (.num 2), mv "e2e4", mv "d2d4"] (fun s => s.stm == .black) = true ∧
    rejectsAfter {} init [.draw .wild] (mv "e2e4") = true ∧
    rejectsAfter {} init [.draw .wild] (.choose (.num 0)) = true ∧
    rejectsAfter {} init [] (card 10) = true := by native_decide

end ChessALaCarte
