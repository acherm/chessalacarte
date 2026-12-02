/-
  Chess à la Carte, part 4: general theorems about `step` (quantified over all configurations,
  states and actions — not test cases).  All proofs here are structural (case analysis on the
  definition of `step`); no `native_decide`, except `decide`-style evaluation of the initial
  position where indicated.
-/
import ChessALaCarte.Game
namespace ChessALaCarte

/-! ## Small algebra -/

theorem Color.other_other (c : Color) : c.other.other = c := by cases c <;> rfl
theorem Person.other_other (p : Person) : p.other.other = p := by cases p <;> rfl
theorem Person.other_ne (p : Person) : p.other ≠ p := by cases p <;> simp [Person.other]

theorem holder_other_color (wh : Person) (c : Color) : holder wh c.other = (holder wh c).other := by
  cases c <;> cases wh <;> rfl
theorem holder_other_person (wh : Person) (c : Color) : holder wh.other c = (holder wh c).other := by
  cases c <;> cases wh <;> rfl

theorem Board.get_put (b : Board) (s t : Square) (v : Option Piece) :
    (b.put s v).get t = if s = t then v else b.get t := by
  simp [Board.get, Board.put, Vector.getElem_set, Fin.ext_iff]

/-- Putting something on an empty square cannot remove a king. -/
theorem hasKing_put {b : Board} {c : Color} {t : Square} (v : Option Piece)
    (h : hasKing b c = true) (he : b.get t = none) : hasKing (b.put t v) c = true := by
  simp only [hasKing, List.any_eq_true] at *
  obtain ⟨s, hs, hk⟩ := h
  refine ⟨s, hs, ?_⟩
  have hne : t ≠ s := by intro e; subst e; simp [he] at hk
  simpa [Board.get_put, hne] using hk

/-! ## How the helper functions act on the fields of the state -/

section fields
variable (cfg : Config) (s : State)

@[simp] theorem setPool_pos (c l) : (s.setPool c l).pos = s.pos := by cases c <;> rfl
@[simp] theorem setPool_stm (c l) : (s.setPool c l).stm = s.stm := by cases c <;> rfl
@[simp] theorem setPool_whiteHolder (c l) : (s.setPool c l).whiteHolder = s.whiteHolder := by cases c <;> rfl
@[simp] theorem setPool_turns (c l) : (s.setPool c l).turns = s.turns := by cases c <;> rfl
@[simp] theorem setPool_phase (c l) : (s.setPool c l).phase = s.phase := by cases c <;> rfl
@[simp] theorem setPool_result (c l) : (s.setPool c l).result = s.result := by cases c <;> rfl

@[simp] theorem nextTurn_pos : (nextTurn cfg s).pos = s.pos := by
  unfold nextTurn; dsimp only; split <;> (try split) <;> rfl
@[simp] theorem nextTurn_stm : (nextTurn cfg s).stm = s.stm := by
  unfold nextTurn; dsimp only; split <;> (try split) <;> rfl
@[simp] theorem nextTurn_whiteHolder : (nextTurn cfg s).whiteHolder = s.whiteHolder := by
  unfold nextTurn; dsimp only; split <;> (try split) <;> rfl
@[simp] theorem nextTurn_turns : (nextTurn cfg s).turns = s.turns + 1 := by
  unfold nextTurn; dsimp only; split <;> (try split) <;> rfl
@[simp] theorem nextTurn_phase : (nextTurn cfg s).phase = .awaitDraw := by
  unfold nextTurn; dsimp only; split <;> (try split) <;> rfl

@[simp] theorem pass_pos : (pass cfg s).pos = s.pos := by simp [pass]
@[simp] theorem pass_stm : (pass cfg s).stm = s.stm.other := by simp [pass]
@[simp] theorem pass_whiteHolder : (pass cfg s).whiteHolder = s.whiteHolder := by simp [pass]
@[simp] theorem pass_turns : (pass cfg s).turns = s.turns + 1 := by simp [pass]
@[simp] theorem pass_phase : (pass cfg s).phase = .awaitDraw := by simp [pass]

@[simp] theorem clearEp_board : (clearEp s).pos.board = s.pos.board := rfl
@[simp] theorem clearEp_stm : (clearEp s).stm = s.stm := rfl
@[simp] theorem clearEp_whiteHolder : (clearEp s).whiteHolder = s.whiteHolder := rfl
@[simp] theorem clearEp_turns : (clearEp s).turns = s.turns := rfl
@[simp] theorem clearEp_phase : (clearEp s).phase = s.phase := rfl
@[simp] theorem clearEp_result : (clearEp s).result = s.result := rfl

@[simp] theorem afterMove_pos (m) : (afterMove s m).pos = (applyMove s.pos m).1 := by
  unfold afterMove; dsimp only; split <;> (try split) <;> simp
@[simp] theorem afterMove_stm (m) : (afterMove s m).stm = s.stm := by
  unfold afterMove; dsimp only; split <;> (try split) <;> simp
@[simp] theorem afterMove_whiteHolder (m) : (afterMove s m).whiteHolder = s.whiteHolder := by
  unfold afterMove; dsimp only; split <;> (try split) <;> simp
@[simp] theorem afterMove_turns (m) : (afterMove s m).turns = s.turns := by
  unfold afterMove; dsimp only; split <;> (try split) <;> simp
@[simp] theorem afterMove_phase (m) : (afterMove s m).phase = s.phase := by
  unfold afterMove; dsimp only; split <;> (try split) <;> simp
@[simp] theorem afterMove_result (m) : (afterMove s m).result = s.result := by
  unfold afterMove; dsimp only; split <;> (try split) <;> simp

end fields

/-! ## Inversion of `step`: the six ways an action can be accepted -/

theorem step_inv {cfg : Config} {s s' : State} {a : Action} (h : step cfg s a = .ok s') :
    s.result = none ∧
    ((∃ c, s.phase = .awaitDraw ∧ a = .draw c ∧ drawCard cfg s c = .ok s') ∨
     (∃ w, s.phase = .awaitWild ∧ a = .choose w ∧ chooseWild cfg s w = .ok s') ∨
     (∃ n k m, s.phase = .series n k ∧ a = .move m ∧ playMove cfg s n k m = .ok s') ∨
     (∃ n k, s.phase = .series n k ∧ a = .stop ∧ cfg.mustPlayAll = false ∧ k ≠ 0 ∧ s' = pass cfg s) ∨
     (∃ l kd t, s.phase = .drops (l + 1) ∧ a = .drop kd t ∧ playDrop cfg s l kd t = .ok s') ∨
     (∃ l, s.phase = .drops l ∧ a = .stop ∧
        ¬ (cfg.winCondition = .checkmate ∧ inCheck s.pos.board s.stm = true) ∧ s' = pass cfg s)) := by
  unfold step at h
  split at h
  · cases h
  next hr =>
    refine ⟨by simpa using hr, ?_⟩
    split at h
    · exact .inl ⟨_, ‹_›, rfl, h⟩
    · exact .inr (.inl ⟨_, ‹_›, rfl, h⟩)
    · exact .inr (.inr (.inl ⟨_, _, _, ‹_›, rfl, h⟩))
    · split at h
      · cases h
      next hc =>
        cases h
        exact .inr (.inr (.inr (.inl ⟨_, _, ‹_›, rfl, by simpa using hc⟩)))
    · exact .inr (.inr (.inr (.inr (.inl ⟨_, _, _, ‹_›, rfl, h⟩))))
    · split at h
      · cases h
      next hc =>
        cases h
        exact .inr (.inr (.inr (.inr (.inr ⟨_, ‹_›, rfl, hc, rfl⟩))))
    · cases h

/-- A finished game accepts no action. -/
theorem step_finished {cfg : Config} {s : State} {a : Action} (h : s.result ≠ none) :
    ∃ e, step cfg s a = .error e := by
  cases hr : s.result with
  | none => exact absurd hr h
  | some r => exact ⟨"the game is over", by simp [step, hr]⟩

/-! ## Theorem A: persons strictly alternate between turns (§2)

`Turn s s'` says: either we are still in the same turn and the same person acts, or exactly one
turn was completed and the *other* person acts. Every accepted action satisfies it. -/

def Turn (s s' : State) : Prop :=
  (s'.turns = s.turns ∧ s'.toAct = s.toAct) ∨ (s'.turns = s.turns + 1 ∧ s'.toAct = s.toAct.other)

theorem turn_pass (cfg : Config) (s s₁ : State) (ht : s₁.turns = s.turns) (hs : s₁.stm = s.stm)
    (hw : s₁.whiteHolder = s.whiteHolder) : Turn s (pass cfg s₁) :=
  .inr ⟨by simp [ht], by simp [State.toAct, hs, hw, holder_other_color]⟩

theorem turn_same (s s₁ : State) (ht : s₁.turns = s.turns) (hs : s₁.stm = s.stm)
    (hw : s₁.whiteHolder = s.whiteHolder) : Turn s s₁ :=
  .inl ⟨ht, by simp [State.toAct, hs, hw]⟩

theorem applyEffect_turn (cfg : Config) (s s₀ : State) (e : Effect) (ht : s₀.turns = s.turns)
    (hs : s₀.stm = s.stm) (hw : s₀.whiteHolder = s.whiteHolder) : Turn s (applyEffect cfg s₀ e) := by
  cases e with
  | series n =>
    simp only [applyEffect]; split
    · exact turn_pass _ _ _ (by simp [ht]) (by simp [hs]) (by simp [hw])
    · exact turn_same _ _ ht hs hw
  | skip => exact turn_pass _ _ _ (by simp [ht]) (by simp [hs]) (by simp [hw])
  | reverse =>
    exact .inr ⟨by simp [applyEffect, ht], by simp [applyEffect, State.toAct, hs, hw, holder_other_person]⟩
  | drops k =>
    simp only [applyEffect]; split
    · exact turn_pass _ _ _ (by simp [ht]) (by simp [hs]) (by simp [hw])
    · exact turn_same _ _ ht hs hw

theorem drawCard_turn {cfg s s' c} (h : drawCard cfg s c = .ok s') : Turn s s' := by
  unfold drawCard at h; dsimp only at h
  split at h
  · cases h; exact turn_same _ _ rfl rfl rfl
  · split at h
    · cases h
    · split at h
      · split at h <;> cases h <;> exact turn_same _ _ rfl rfl rfl
      · cases h; exact applyEffect_turn _ _ _ _ rfl rfl rfl

theorem chooseWild_turn {cfg s s' w} (h : chooseWild cfg s w = .ok s') : Turn s s' := by
  unfold chooseWild at h
  split at h
  · cases h
  · split at h
    · cases h
    · cases h; exact applyEffect_turn _ _ _ _ rfl rfl rfl

theorem playMove_turn {cfg s s' n k m} (h : playMove cfg s n k m = .ok s') : Turn s s' := by
  unfold playMove at h; dsimp only at h
  repeat' split at h
  all_goals cases h
  all_goals first
    | exact turn_pass _ _ _ (by simp) (by simp) (by simp)
    | exact turn_same _ _ (by simp) (by simp) (by simp)

theorem playDrop_turn {cfg s s' l kd t} (h : playDrop cfg s l kd t = .ok s') : Turn s s' := by
  unfold playDrop at h; dsimp only at h
  repeat' split at h
  all_goals cases h
  all_goals first
    | exact turn_pass _ _ _ (by simp) (by simp) (by simp)
    | exact turn_same _ _ (by simp) (by simp) (by simp)

/-- **Theorem A.** Every accepted action either stays within the turn (same person to act)
    or completes exactly one turn and hands over to the other person. -/
theorem step_turn {cfg : Config} {s s' : State} {a : Action} (h : step cfg s a = .ok s') :
    Turn s s' := by
  obtain ⟨_, h | h | h | h | h | h⟩ := step_inv h
  · obtain ⟨_, _, _, h⟩ := h; exact drawCard_turn h
  · obtain ⟨_, _, _, h⟩ := h; exact chooseWild_turn h
  · obtain ⟨_, _, _, _, _, h⟩ := h; exact playMove_turn h
  · obtain ⟨_, _, _, _, _, _, h⟩ := h; subst h; exact turn_pass _ _ _ rfl rfl rfl
  · obtain ⟨_, _, _, _, _, h⟩ := h; exact playDrop_turn h
  · obtain ⟨_, _, _, _, h⟩ := h; subst h; exact turn_pass _ _ _ rfl rfl rfl

/-- States reachable from the initial position under configuration `cfg`. -/
inductive Reachable (cfg : Config) : State → Prop
  | init : Reachable cfg State.initial
  | step {s s' : State} {a : Action} : Reachable cfg s → step cfg s a = .ok s' → Reachable cfg s'

/-- **Corollary A'.** In every reachable state the person to act is determined by the parity of
    the number of completed turns: P0 on even turns, P1 on odd turns — whatever cards
    (Reverse included) were drawn. -/
theorem reachable_toAct {cfg : Config} {s : State} (h : Reachable cfg s) :
    s.toAct = if s.turns % 2 = 0 then .P0 else .P1 := by
  induction h with
  | init => rfl
  | step _ hs ih =>
    rcases step_turn hs with ⟨ht, hp⟩ | ⟨ht, hp⟩
    · rw [hp, ht, ih]
    · rw [hp, ht, ih]
      split <;> split <;> first | rfl | omega

/-! ## Theorem B: Reverse does not change the board (§3) -/

/-- **Theorem B.** Drawing Reverse (when accepted) leaves the board, the pools and the colour
    to move untouched, swaps the holders, and completes one turn. -/
theorem reverse_board {cfg : Config} {s s' : State} (h : step cfg s (.draw .reverse) = .ok s') :
    s'.pos.board = s.pos.board ∧ s'.stm = s.stm ∧ s'.whiteHolder = s.whiteHolder.other ∧
    s'.turns = s.turns + 1 ∧ s'.toAct = s.toAct.other := by
  obtain ⟨_, h | h | h | h | h | h⟩ := step_inv h
  · obtain ⟨c, _, hc, h⟩ := h
    cases hc
    simp [drawCard, Card.effect?, Card.inDeck, answersCheck] at h
    subst h
    simp [applyEffect, State.toAct, holder_other_person]
  all_goals (obtain ⟨_, h⟩ := h; simp at h)

/-- Same for a Wild declared as Reverse. -/
theorem wild_reverse_board {cfg : Config} {s s' : State}
    (h : step cfg s (.choose .reverse) = .ok s') :
    s'.pos.board = s.pos.board ∧ s'.stm = s.stm ∧ s'.whiteHolder = s.whiteHolder.other := by
  obtain ⟨_, h | h | h | h | h | h⟩ := step_inv h
  rotate_left
  · obtain ⟨w, _, hw, h⟩ := h
    cases hw
    simp [chooseWild, WildChoice.effect, WildChoice.allowed, answersCheck] at h
    subst h
    simp [applyEffect]
  all_goals (obtain ⟨_, h⟩ := h; simp at h)

/-! ## Theorem C: in checkmate mode no king ever leaves the board (§4.1)

Honesty note. For chess moves this holds because the *definition* of a legal move (`safeAfter`)
requires both kings to be on the board after the move — that is how "a king can never be
captured" is formalized — so for moves the invariant is validated by `step`, not derived from
the geometry of the move generator.  For drops, card effects and turn bookkeeping it is a
genuine structural proof. -/

def Kings (s : State) : Prop :=
  hasKing s.pos.board .white = true ∧ hasKing s.pos.board .black = true

theorem legal_safe {cfg : Config} {P : Pos} {c : Color} {m : Move}
    (hc : cfg.winCondition = .checkmate) (hm : (moves cfg P c).contains m = true) :
    safeAfter P c m = true := by
  simp [moves, hc, legalMoves] at hm
  exact hm.2

theorem safe_kings {P : Pos} {c : Color} {m : Move} (h : safeAfter P c m = true) :
    hasKing (applyMove P m).1.board .white = true ∧ hasKing (applyMove P m).1.board .black = true := by
  simp [safeAfter] at h
  cases c <;> simp_all [Color.other]

theorem safe_notCheck {P : Pos} {c : Color} {m : Move} (h : safeAfter P c m = true) :
    inCheck (applyMove P m).1.board c = false := by
  simp [safeAfter] at h
  exact h.2

theorem kings_of_board {s s₁ : State} (hk : Kings s) (hb : s₁.pos.board = s.pos.board) : Kings s₁ := by
  unfold Kings; rw [hb]; exact hk

theorem applyEffect_board (cfg : Config) (s : State) (e : Effect) :
    (applyEffect cfg s e).pos.board = s.pos.board := by
  cases e <;> simp [applyEffect] <;> split <;> simp

theorem drawCard_board {cfg s s' c} (h : drawCard cfg s c = .ok s') : s'.pos.board = s.pos.board := by
  unfold drawCard at h; dsimp only at h
  split at h
  · cases h; rfl
  · split at h
    · cases h
    · split at h
      · split at h <;> cases h <;> rfl
      · cases h; exact applyEffect_board _ _ _

theorem chooseWild_board {cfg s s' w} (h : chooseWild cfg s w = .ok s') : s'.pos.board = s.pos.board := by
  unfold chooseWild at h
  split at h
  · cases h
  · split at h
    · cases h
    · cases h; exact applyEffect_board _ _ _

theorem playMove_kings {cfg s s' n k m} (hc : cfg.winCondition = .checkmate)
    (h : playMove cfg s n k m = .ok s') : Kings s' := by
  unfold playMove at h; dsimp only at h
  split at h
  · cases h
  next hm =>
    have hk := safe_kings (legal_safe hc (by simpa using hm))
    repeat' split at h
    all_goals cases h
    all_goals simpa [Kings] using hk

theorem playDrop_kings {cfg s s' l kd t} (hk : Kings s) (h : playDrop cfg s l kd t = .ok s') :
    Kings s' := by
  unfold playDrop at h; dsimp only at h
  split at h
  · cases h
  · split at h
    · cases h
    next he =>
      have he : s.pos.board.get t = none := by simpa using he
      have hk' : hasKing (s.pos.board.put t (some ⟨s.stm, kd⟩)) .white = true ∧
                 hasKing (s.pos.board.put t (some ⟨s.stm, kd⟩)) .black = true :=
        ⟨hasKing_put _ hk.1 he, hasKing_put _ hk.2 he⟩
      repeat' split at h
      all_goals cases h
      all_goals simpa [Kings] using hk'

/-- **Theorem C.** In checkmate mode, `step` preserves "both kings are on the board". -/
theorem step_kings {cfg : Config} {s s' : State} {a : Action}
    (hc : cfg.winCondition = .checkmate) (hk : Kings s) (h : step cfg s a = .ok s') : Kings s' := by
  obtain ⟨_, h | h | h | h | h | h⟩ := step_inv h
  · obtain ⟨_, _, _, h⟩ := h; exact kings_of_board hk (drawCard_board h)
  · obtain ⟨_, _, _, h⟩ := h; exact kings_of_board hk (chooseWild_board h)
  · obtain ⟨_, _, _, _, _, h⟩ := h; exact playMove_kings hc h
  · obtain ⟨_, _, _, _, _, _, h⟩ := h; subst h; exact kings_of_board hk (by simp)
  · obtain ⟨_, _, _, _, _, h⟩ := h; exact playDrop_kings hk h
  · obtain ⟨_, _, _, _, h⟩ := h; subst h; exact kings_of_board hk (by simp)

/-- **Corollary C'.** In checkmate mode every reachable state has both kings on the board. -/
theorem reachable_kings {cfg : Config} {s : State} (hc : cfg.winCondition = .checkmate)
    (h : Reachable cfg s) : Kings s := by
  induction h with
  | init => exact ⟨by decide, by decide⟩
  | step _ hs ih => exact step_kings hc ih hs

/-! ## Theorem D: the side not to move is never in check at a turn boundary (§4.1, §5)

`Safe` is the inductive invariant: while the game is running,
  * when a card is to be drawn (or a Wild to be declared), the colour NOT to move is not in check;
  * inside a series, after at least one move, the mover is not in check.
This is a structural proof.  It relies on rules that `step` enforces: legal moves do not leave
the mover in check (`safeAfter`), Skip/0 is not applied to a player in check (§3.1), and the
drop phase cannot end with the dropper in check (§5). -/

def Safe (s : State) : Prop :=
  s.result = none →
    ((s.phase = .awaitDraw ∨ s.phase = .awaitWild) → inCheck s.pos.board s.stm.other = false) ∧
    (∀ n k, s.phase = .series n (k + 1) → inCheck s.pos.board s.stm = false)

/-- A fresh turn is safe as soon as the colour not to move is not in check. -/
theorem nextTurn_safe (cfg : Config) (s : State) (h : inCheck s.pos.board s.stm.other = false) :
    Safe (nextTurn cfg s) := by
  intro _
  refine ⟨fun _ => by simpa using h, fun n k hp => ?_⟩
  simp at hp

theorem pass_safe (cfg : Config) (s : State) (h : inCheck s.pos.board s.stm = false) :
    Safe (pass cfg s) :=
  nextTurn_safe _ _ (by simpa [Color.other_other] using h)

theorem canResolve_nil (b : Board) (c : Color) (k : Nat) : canResolve b c [] k = !inCheck b c := by
  cases k <;> simp [canResolve]

theorem applyEffect_safe {cfg : Config} {s : State} {e : Effect}
    (hc : cfg.winCondition = .checkmate)
    (hopp : inCheck s.pos.board s.stm.other = false)
    (hans : ¬ (inCheck s.pos.board s.stm = true ∧ ¬ answersCheck s e = true)) :
    Safe (applyEffect cfg s e) := by
  cases e with
  | series n =>
    simp only [applyEffect, hc]
    intro _
    exact ⟨fun hp => by simp at hp, fun n k hp => by simp at hp⟩
  | skip =>
    refine pass_safe _ _ ?_
    simpa [answersCheck] using hans
  | reverse => exact nextTurn_safe _ _ (by simpa using hopp)
  | drops k =>
    simp only [applyEffect]; split
    next he =>
      -- empty pool: the card is a pass, and it was accepted, so the player is not in check
      refine pass_safe _ _ ?_
      have he : s.pool s.stm = [] := by simpa using he
      simpa [answersCheck, he, canResolve_nil] using hans
    · intro _
      exact ⟨fun hp => by simp at hp, fun n k hp => by simp at hp⟩

theorem drawCard_safe {cfg s s' c} (hc : cfg.winCondition = .checkmate)
    (hph : s.phase = .awaitDraw) (hopp : inCheck s.pos.board s.stm.other = false)
    (h : drawCard cfg s c = .ok s') : Safe s' := by
  unfold drawCard at h; dsimp only at h
  split at h
  · cases h; intro _; exact ⟨fun _ => hopp, fun n k hp => by simp at hp⟩
  · split at h
    · cases h
    · split at h
      · split at h <;> cases h
        · -- redraw: the state is unchanged, so it is a draw phase again
          intro _
          exact ⟨fun _ => hopp, fun n k hp => by simp [hph] at hp⟩
        · intro hr; simp at hr
      next hans =>
        cases h
        exact applyEffect_safe hc hopp (by simpa [hc] using hans)

theorem chooseWild_safe {cfg s s' w} (hc : cfg.winCondition = .checkmate)
    (hopp : inCheck s.pos.board s.stm.other = false)
    (h : chooseWild cfg s w = .ok s') : Safe s' := by
  unfold chooseWild at h
  split at h
  · cases h
  · split at h
    · cases h
    next hans =>
      cases h
      exact applyEffect_safe hc hopp (by simpa [hc] using hans)

theorem playMove_safe {cfg s s' n k m} (hc : cfg.winCondition = .checkmate)
    (h : playMove cfg s n k m = .ok s') : Safe s' := by
  unfold playMove at h; dsimp only at h
  split at h
  · cases h
  next hm =>
    -- the move is legal, hence the mover is not in check after it
    have hs := safe_notCheck (legal_safe hc (by simpa using hm))
    split at h
    · exact absurd ‹cfg.winCondition = .kingCapture› (by simp [hc])
    · repeat' split at h
      all_goals cases h
      all_goals first
        | exact pass_safe _ _ (by simpa using hs)
        | (intro hr; simp at hr; done)
        | (intro _; exact ⟨fun hp => by simp at hp, fun _ _ _ => by simpa using hs⟩)

theorem playDrop_safe {cfg s s' l kd t} (hc : cfg.winCondition = .checkmate)
    (h : playDrop cfg s l kd t = .ok s') : Safe s' := by
  unfold playDrop at h; dsimp only at h
  split at h
  · cases h
  split at h
  · cases h
  split at h
  · cases h
  split at h
  · exact absurd ‹cfg.winCondition = .kingCapture› (by simp [hc])
  split at h
  · -- dropper still in check: the drop phase goes on
    split at h <;> cases h
    intro _; exact ⟨fun hp => by simp at hp, fun _ _ hp => by simp at hp⟩
  next hnc =>
    split at h
    · cases h; intro hr; simp at hr
    split at h <;> cases h
    · exact pass_safe _ _ (by simpa using hnc)     -- phase ends: the dropper is not in check
    · intro _; exact ⟨fun hp => by simp at hp, fun _ _ hp => by simp at hp⟩

/-- **Theorem D.** In checkmate mode `step` preserves `Safe`. -/
theorem step_safe {cfg : Config} {s s' : State} {a : Action}
    (hc : cfg.winCondition = .checkmate) (hs : Safe s) (h : step cfg s a = .ok s') : Safe s' := by
  obtain ⟨hr, h | h | h | h | h | h⟩ := step_inv h
  · obtain ⟨_, hp, _, h⟩ := h; exact drawCard_safe hc hp ((hs hr).1 (.inl hp)) h
  · obtain ⟨_, hp, _, h⟩ := h; exact chooseWild_safe hc ((hs hr).1 (.inr hp)) h
  · obtain ⟨_, _, _, _, _, h⟩ := h; exact playMove_safe hc h
  · obtain ⟨n, k, hp, _, _, hk, h⟩ := h
    subst h
    obtain ⟨k, rfl⟩ : ∃ j, k = j + 1 := ⟨k - 1, by omega⟩
    exact pass_safe _ _ ((hs hr).2 n k hp)       -- stopping early: at least one move was played
  · obtain ⟨_, _, _, _, _, h⟩ := h; exact playDrop_safe hc h
  · obtain ⟨_, _, _, hn, h⟩ := h
    subst h
    exact pass_safe _ _ (by simpa [hc] using hn)

theorem reachable_safe {cfg : Config} {s : State} (hc : cfg.winCondition = .checkmate)
    (h : Reachable cfg s) : Safe s := by
  induction h with
  | init => intro _; exact ⟨fun _ => by decide, fun n k hp => by simp [State.initial] at hp⟩
  | step _ hs ih => exact step_safe hc ih hs

/-- **Corollary D'.** In checkmate mode, in every reachable running state where a card is to be
    drawn, the colour that is not to move is not in check. -/
theorem nonmover_not_in_check {cfg : Config} {s : State} (hc : cfg.winCondition = .checkmate)
    (h : Reachable cfg s) (hr : s.result = none) (hp : s.phase = .awaitDraw) :
    inCheck s.pos.board s.stm.other = false :=
  (reachable_safe hc h hr).1 (.inl hp)

/-! ## Theorem E: the terminal test is never "late" (§2 step 1)

In checkmate mode, whenever a card is to be drawn in a running reachable game, the colour to
move has at least one legal move: checkmate and stalemate have already been recorded in
`result` by `nextTurn`.  (This also justifies `answersCheck (.series _) = true`.) -/

def Live (s : State) : Prop :=
  s.result = none → (s.phase = .awaitDraw ∨ s.phase = .awaitWild) → legalMoves s.pos s.stm ≠ []

theorem nextTurn_live {cfg : Config} (s : State) (hc : cfg.winCondition = .checkmate) :
    Live (nextTurn cfg s) := by
  intro hr _
  unfold nextTurn at hr ⊢; dsimp only at hr ⊢
  split at hr
  · simp at hr
  next hne =>
    rw [if_neg hne]
    have : legalMoves s.pos s.stm ≠ [] := by simpa [hc] using hne
    split <;> exact this

theorem applyEffect_live {cfg : Config} (s : State) (e : Effect) (hc : cfg.winCondition = .checkmate) :
    Live (applyEffect cfg s e) := by
  cases e with
  | series n => simp only [applyEffect, hc]; intro _ hp; simp at hp
  | skip => exact nextTurn_live _ hc
  | reverse => exact nextTurn_live _ hc
  | drops k =>
    simp only [applyEffect]; split
    · exact nextTurn_live _ hc
    · intro _ hp; simp at hp

theorem step_live {cfg : Config} {s s' : State} {a : Action}
    (hc : cfg.winCondition = .checkmate) (hl : Live s) (h : step cfg s a = .ok s') : Live s' := by
  obtain ⟨hr, h | h | h | h | h | h⟩ := step_inv h
  · obtain ⟨_, hp, _, h⟩ := h
    have hl := hl hr (.inl hp)
    unfold drawCard at h; dsimp only at h
    split at h
    · cases h; intro _ _; exact hl
    · split at h
      · cases h
      · split at h
        · split at h <;> cases h
          · intro _ _; exact hl
          · intro hr; simp at hr
        · cases h; exact applyEffect_live _ _ hc
  · obtain ⟨_, _, _, h⟩ := h
    unfold chooseWild at h
    split at h
    · cases h
    · split at h
      · cases h
      · cases h; exact applyEffect_live _ _ hc
  · obtain ⟨_, _, _, _, _, h⟩ := h
    unfold playMove at h; dsimp only at h
    repeat' split at h
    all_goals cases h
    all_goals first
      | exact nextTurn_live _ hc
      | (intro hr; simp at hr; done)
      | (intro _ hp; simp at hp; done)
  · obtain ⟨_, _, _, _, _, _, h⟩ := h; subst h; exact nextTurn_live _ hc
  · obtain ⟨_, _, _, _, _, h⟩ := h
    unfold playDrop at h; dsimp only at h
    repeat' split at h
    all_goals cases h
    all_goals first
      | exact nextTurn_live _ hc
      | (intro hr; simp at hr; done)
      | (intro _ hp; simp at hp; done)
  · obtain ⟨_, _, _, _, h⟩ := h; subst h; exact nextTurn_live _ hc

theorem reachable_Live {cfg : Config} {s : State} (hc : cfg.winCondition = .checkmate)
    (h : Reachable cfg s) : Live s := by
  induction h with
  | init => intro _ _; decide
  | step _ hs ih => exact step_live hc ih hs

/-- **Corollary E'.** In checkmate mode, at every reachable running turn boundary the colour
    to move has a legal move. -/
theorem reachable_live {cfg : Config} {s : State} (hc : cfg.winCondition = .checkmate)
    (h : Reachable cfg s) (hr : s.result = none) (hp : s.phase = .awaitDraw) :
    legalMoves s.pos s.stm ≠ [] :=
  reachable_Live hc h hr (.inl hp)

/-! ## Theorem F: in king-capture mode, the only way to win is to capture a king (§4.2) -/

theorem nextTurn_result_kc {cfg : Config} {s : State} (hc : cfg.winCondition = .kingCapture)
    (hr : s.result = none) : (nextTurn cfg s).result = none ∨ (nextTurn cfg s).result = some .draw := by
  unfold nextTurn; dsimp only
  rw [if_neg (by simp [hc])]
  split
  · exact .inr rfl
  · exact .inl hr

/-- **Theorem F.** Under `kingCapture`, if an accepted action produces a win for person `p`,
    then the action is a chess move that captures a king and `p` is the person who played it.
    (Draws can only come from the turn limit.) -/
theorem kingCapture_win {cfg : Config} {s s' : State} {a : Action} {p : Person}
    (hc : cfg.winCondition = .kingCapture) (h : step cfg s a = .ok s')
    (hw : s'.result = some (.win p)) :
    ∃ m, a = .move m ∧ ((applyMove s.pos m).2.any fun q => q.kind = .king) = true ∧ p = s.toAct := by
  have nt : ∀ s₁ : State, s₁.result = none → (nextTurn cfg s₁).result ≠ some (.win p) := by
    intro s₁ h₁ h₂
    rcases nextTurn_result_kc hc h₁ with h₃ | h₃ <;> simp [h₃] at h₂
  have ae : ∀ (s₁ : State) e, s₁.result = none → (applyEffect cfg s₁ e).result ≠ some (.win p) := by
    intro s₁ e h₁
    cases e with
    | series n => simp only [applyEffect]; split; exact nt _ h₁; simp [h₁]
    | skip => exact nt _ h₁
    | reverse => exact nt _ h₁
    | drops k => simp only [applyEffect]; split; exact nt _ h₁; simp [h₁]
  obtain ⟨hr, h | h | h | h | h | h⟩ := step_inv h
  · obtain ⟨_, _, _, h⟩ := h
    unfold drawCard at h; dsimp only at h
    split at h
    · cases h; simp [hr] at hw
    · split at h
      · cases h
      · split at h
        · exact absurd ‹_ ∧ _›.1 (by simp [hc])
        · cases h; exact absurd hw (ae _ _ hr)
  · obtain ⟨_, _, _, h⟩ := h
    unfold chooseWild at h
    split at h
    · cases h
    · split at h
      · cases h
      · cases h; exact absurd hw (ae _ _ hr)
  · obtain ⟨_, _, m, _, ha, h⟩ := h
    refine ⟨m, ha, ?_⟩
    unfold playMove at h; dsimp only at h
    split at h
    · cases h
    · try rw [if_pos hc] at h
      split at h
      next hk => cases h; simp at hw; exact ⟨hk, hw.symm⟩
      · split at h <;> cases h
        · exact absurd hw (nt _ (by simp [hr]))
        · simp [hr] at hw
  · obtain ⟨_, _, _, _, _, _, h⟩ := h; subst h; exact absurd hw (nt _ hr)
  · obtain ⟨_, _, _, _, _, h⟩ := h
    unfold playDrop at h; dsimp only at h
    split at h
    · cases h
    split at h
    · cases h
    split at h
    · cases h
    try rw [if_pos hc] at h
    cases h
    split at hw
    · exact absurd hw (nt _ (by simp [hr]))
    · simp [hr] at hw
  · obtain ⟨_, _, _, _, h⟩ := h; subst h; exact absurd hw (nt _ hr)

/-
  UNPROVED (not stated as theorems; see also the randomized checks in Playout.lean):

  * "Under kingCapture a won game has exactly one king on the board; a running game has exactly
    one king of each colour."  This needs a counting argument through the move generator
    (pseudo-legal moves never capture a piece of their own colour, castling/e.p. only remove
    rooks/pawns, promotion only replaces pawns).  Theorem F gives the weaker structural fact that
    a win is always produced by a king capture.

  * "In checkmate mode the both-kings-present test inside `safeAfter` is redundant with
    'the destination square does not hold a king'" (i.e. Theorem C would also hold for a
    `safeAfter` that only forbids capturing a king).  Same geometric reasoning needed.

  * Completeness of the pruning in `canResolve` (only drops that reduce the number of checkers
    are explored) with respect to the unpruned "some sequence of ≤ k drops removes the check".
-/

end ChessALaCarte
