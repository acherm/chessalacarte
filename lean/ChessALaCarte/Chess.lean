/-
  Chess à la Carte, part 1: classical chess (pieces, board, move generation, check).
  Nothing in this file knows about cards.  RULES.md §1 and the chess parts of §4.
-/
namespace ChessALaCarte

/-! ## Pieces and board -/

inductive Color | white | black
  deriving DecidableEq, Repr

def Color.other : Color → Color
  | .white => .black
  | .black => .white

/-- Rank direction in which the pawns of a colour advance. -/
def Color.fwd : Color → Int
  | .white => 1
  | .black => -1

inductive Kind | pawn | knight | bishop | rook | queen | king
  deriving DecidableEq, Repr

structure Piece where
  color : Color
  kind  : Kind
  deriving DecidableEq, Repr

/-- Square index = file + 8*rank (a1 = 0, h8 = 63), as in RULES.md §1. -/
abbrev Square := Fin 64

def mkSq (file rank : Nat) : Square := ⟨file % 8 + 8 * (rank % 8), by omega⟩
def Square.file (s : Square) : Nat := s.val % 8
def Square.rank (s : Square) : Nat := s.val / 8

/-- The square reached from `s` by the displacement `(df, dr)`, if it is on the board. -/
def Square.shift (s : Square) (df dr : Int) : Option Square :=
  let f : Int := s.file + df
  let r : Int := s.rank + dr
  if h : 0 ≤ f ∧ f < 8 ∧ 0 ≤ r ∧ r < 8 then some ⟨f.toNat + 8 * r.toNat, by omega⟩ else none

def allSquares : List Square := List.finRange 64

abbrev Board := Vector (Option Piece) 64

def Board.get (b : Board) (s : Square) : Option Piece := b[s.val]
def Board.put (b : Board) (s : Square) (v : Option Piece) : Board := b.set s.val v

def backRank : List Kind := [.rook, .knight, .bishop, .queen, .king, .bishop, .knight, .rook]

def Board.initial : Board := Vector.ofFn fun s : Square =>
  match s.rank with
  | 0 => some ⟨.white, backRank.getD s.file .pawn⟩
  | 1 => some ⟨.white, .pawn⟩
  | 6 => some ⟨.black, .pawn⟩
  | 7 => some ⟨.black, backRank.getD s.file .pawn⟩
  | _ => none

/-! ## Attacks and check -/

/-- Squares seen from `s` in direction `(df, dr)`: the empty squares, then the first occupied one. -/
def ray (b : Board) (df dr : Int) : Nat → Square → List Square
  | 0, _ => []
  | fuel + 1, s =>
    match s.shift df dr with
    | none => []
    | some t => if (b.get t).isSome then [t] else t :: ray b df dr fuel t

def knightDirs : List (Int × Int) :=
  [(1, 2), (2, 1), (2, -1), (1, -2), (-1, -2), (-2, -1), (-2, 1), (-1, 2)]
def rookDirs : List (Int × Int) := [(1, 0), (-1, 0), (0, 1), (0, -1)]
def bishopDirs : List (Int × Int) := [(1, 1), (1, -1), (-1, 1), (-1, -1)]

/-- Squares controlled by piece `p` standing on `s` (whatever stands on them). -/
def attacks (b : Board) (s : Square) (p : Piece) : List Square :=
  let leap (dirs : List (Int × Int)) := dirs.filterMap fun d => s.shift d.1 d.2
  let slide (dirs : List (Int × Int)) := dirs.flatMap fun d => ray b d.1 d.2 7 s
  match p.kind with
  | .pawn   => leap [(1, p.color.fwd), (-1, p.color.fwd)]
  | .knight => leap knightDirs
  | .king   => leap (rookDirs ++ bishopDirs)
  | .bishop => slide bishopDirs
  | .rook   => slide rookDirs
  | .queen  => slide (rookDirs ++ bishopDirs)

/-- Is square `t` controlled by some piece of colour `c`? -/
def attacked (b : Board) (t : Square) (c : Color) : Bool :=
  allSquares.any fun s =>
    match b.get s with
    | some p => p.color == c && (attacks b s p).contains t
    | none => false

def hasKing (b : Board) (c : Color) : Bool :=
  allSquares.any fun s => b.get s == some ⟨c, .king⟩

/-- Colour `c` is in check: (one of) its king(s) stands on a square controlled by the opponent. -/
def inCheck (b : Board) (c : Color) : Bool :=
  allSquares.any fun s => b.get s == some ⟨c, .king⟩ && attacked b s c.other

/-- Number of enemy pieces currently giving check to `c`. -/
def numCheckers (b : Board) (c : Color) : Nat :=
  (allSquares.filter fun s =>
    match b.get s with
    | some p => p.color == c.other && (attacks b s p).any fun t => b.get t == some ⟨c, .king⟩
    | none => false).length

/-! ## Positions and moves -/

/-- Castling rights. They belong to colours, not to persons. -/
structure Castling where
  wk : Bool := true
  wq : Bool := true
  bk : Bool := true
  bq : Bool := true
  deriving DecidableEq, Repr

/-- The classical part of the state. `ep` is the en-passant target square, if any. -/
structure Pos where
  board    : Board
  castling : Castling := {}
  ep       : Option Square := none
  deriving DecidableEq

/-- A move in coordinates. Castling is the king moving two files; en passant is a pawn
    moving diagonally to an empty square. -/
structure Move where
  src   : Square
  dst   : Square
  promo : Option Kind := none
  deriving DecidableEq, Repr

def pawnMoves (P : Pos) (s : Square) (c : Color) : List Move :=
  let b := P.board
  let startRank := if c = .white then 1 else 6
  let promoRank := if c = .white then 7 else 0
  -- Rank of the e.p. targets `c` may capture on. Needed because inside a series the mover's
  -- own double step leaves an e.p. square while the same colour moves again. [SI-11]
  let epRank    := if c = .white then 5 else 2
  let free (t : Square) := (b.get t).isNone
  let pushes : List Square :=
    match s.shift 0 c.fwd with
    | none => []
    | some t =>
      if !free t then [] else
        t :: (if s.rank = startRank then
                match t.shift 0 c.fwd with
                | some u => if free u then [u] else []
                | none => []
              else [])
  let captures := (attacks b s ⟨c, .pawn⟩).filter fun t =>
    match b.get t with
    | some q => q.color != c
    | none => P.ep == some t && t.rank == epRank
  (pushes ++ captures).flatMap fun t =>
    if t.rank = promoRank then
      [Kind.queen, .rook, .bishop, .knight].map fun k => ⟨s, t, some k⟩
    else [⟨s, t, none⟩]

def pieceMoves (P : Pos) (s : Square) (p : Piece) : List Move :=
  if p.kind = .pawn then pawnMoves P s p.color else
    ((attacks P.board s p).filter fun t =>
      match P.board.get t with
      | some q => q.color != p.color
      | none => true).map fun t => ⟨s, t, none⟩

/-- Castling moves. `strict = true`: classical conditions (king not in check, does not cross or
    land on an attacked square). `strict = false` (king-capture mode): rights and empty squares only. -/
def castleMoves (strict : Bool) (P : Pos) (c : Color) : List Move :=
  let b := P.board
  let r := if c = .white then 0 else 7
  let empty (f : Nat) := (b.get (mkSq f r)).isNone
  let has (f : Nat) (k : Kind) := b.get (mkSq f r) == some ⟨c, k⟩
  let safe (f : Nat) := !strict || !attacked b (mkSq f r) c.other
  let kingside  := if c = .white then P.castling.wk else P.castling.bk
  let queenside := if c = .white then P.castling.wq else P.castling.bq
  (if kingside && has 4 .king && has 7 .rook && empty 5 && empty 6
      && safe 4 && safe 5 && safe 6 then [⟨mkSq 4 r, mkSq 6 r, none⟩] else [])
  ++
  (if queenside && has 4 .king && has 0 .rook && empty 1 && empty 2 && empty 3
      && safe 4 && safe 3 && safe 2 then [⟨mkSq 4 r, mkSq 2 r, none⟩] else [])

/-- Pseudo-legal moves of colour `c`: piece movement rules only; kings may be left en prise
    or captured. These are exactly the moves of king-capture mode (with `strict = false`). -/
def pseudoMoves (strict : Bool) (P : Pos) (c : Color) : List Move :=
  (allSquares.flatMap fun s =>
    match P.board.get s with
    | some p => if p.color = c then pieceMoves P s p else []
    | none => [])
  ++ castleMoves strict P c

/-- Rights lost when square `s` is the origin or destination of a move
    (king or rook moved, rook captured). -/
def Castling.touch (cr : Castling) (s : Square) : Castling :=
  { wk := cr.wk && s != 4  && s != 7
    wq := cr.wq && s != 4  && s != 0
    bk := cr.bk && s != 60 && s != 63
    bq := cr.bq && s != 60 && s != 56 }

/-- Play a (pseudo-legal) move. Returns the new position and the captured piece, if any. -/
def applyMove (P : Pos) (m : Move) : Pos × Option Piece :=
  match P.board.get m.src with
  | none => (P, none)
  | some p =>
    let b := P.board
    let r := m.src.rank
    let isEp := p.kind = .pawn ∧ m.src.file ≠ m.dst.file ∧ (b.get m.dst).isNone
    let capSq := if isEp then mkSq m.dst.file r else m.dst
    let captured := b.get capSq
    let b := ((b.put m.src none).put capSq none).put m.dst (some ⟨p.color, m.promo.getD p.kind⟩)
    -- castling: the rook jumps over the king
    let b :=
      if p.kind = .king ∧ m.src.file = 4 ∧ m.dst.file = 6 then
        (b.put (mkSq 7 r) none).put (mkSq 5 r) (some ⟨p.color, .rook⟩)
      else if p.kind = .king ∧ m.src.file = 4 ∧ m.dst.file = 2 then
        (b.put (mkSq 0 r) none).put (mkSq 3 r) (some ⟨p.color, .rook⟩)
      else b
    -- a double pawn step sets the e.p. target; every other move clears it
    let ep :=
      if p.kind = .pawn ∧ (m.src.rank + 2 = m.dst.rank ∨ m.dst.rank + 2 = m.src.rank) then
        some (mkSq m.src.file ((m.src.rank + m.dst.rank) / 2))
      else none
    (⟨b, (P.castling.touch m.src).touch m.dst, ep⟩, captured)

/-- Checkmate-mode filter on pseudo-legal moves (RULES.md §4.1): after the move both kings are
    still on the board ("a king can never be captured") and the mover is not in check. -/
def safeAfter (P : Pos) (c : Color) (m : Move) : Bool :=
  let b := (applyMove P m).1.board
  hasKing b c && hasKing b c.other && !inCheck b c

/-- Legal classical moves of colour `c` (it need not be "its turn": the opponent passes). -/
def legalMoves (P : Pos) (c : Color) : List Move :=
  (pseudoMoves true P c).filter (safeAfter P c)

end ChessALaCarte
