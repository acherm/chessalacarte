import ChessALaCarte
open ChessALaCarte

/-- `lake exe playout [games-per-config]`: randomized self-play with invariant checks. -/
def main (args : List String) : IO UInt32 := do
  let n := (args.head? >>= String.toNat?).getD 20
  let mut bad := 0
  for cfg in playoutConfigs 60 do
    let mut p0 := 0
    let mut p1 := 0
    let mut draws := 0
    let mut fails := 0
    for seed in List.range n do
      match playout cfg 5000 (1000 + 7919 * seed) init with
      | none => fails := fails + 1
      | some s =>
        match s.result with
        | some (.win .P0) => p0 := p0 + 1
        | some (.win .P1) => p1 := p1 + 1
        | _ => draws := draws + 1
    bad := bad + fails
    IO.println s!"{repr cfg.winCondition} {repr cfg.checkInSeries} {repr cfg.checkEvasion} mustPlayAll={cfg.mustPlayAll}: P0 wins {p0}, P1 wins {p1}, draws/unfinished {draws}, FAILED {fails}"
  IO.println (if bad = 0 then "all checks passed" else s!"{bad} game(s) FAILED")
  return (if bad = 0 then 0 else 1)
