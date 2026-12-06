# Rubik's Cube Solver — make.fun, 6 December 2026

[![make.fun](https://img.shields.io/badge/make.fun-rubiks--cube--solver--01--run--20261206-blue)](https://make.fun/bounty/rubiks-cube-solver-01-run-20261206)

A solver for the 3×3×3 cube that answers every instance of a drawn set
with a short move string in the half-turn metric.

## Method

Herbert Kociemba's two-phase algorithm, implemented from scratch in pure
JavaScript (no dependencies, no network, no clock):

- **Coordinates.** Corner orientation (3⁷), edge orientation (2¹¹), the
  positions of the four UD-slice edges (C(12,4)), corner permutation (8!),
  U/D-edge permutation (8!) and slice-edge permutation (4!).
- **Pruning tables.** Exact BFS distances for the (slice, twist) and
  (slice, flip) pairs in phase 1, and for corner, U/D-edge and slice-edge
  permutations in phase 2 — all built at start-up, in about a second.
- **Search.** Branch and bound over the phase-1 depth: each depth is
  searched once, every subgroup state found is completed by phase 2 with
  iterative deepening (so each state contributes its shortest completion),
  and only strictly shorter totals are kept. All budgets are node counts,
  never the wall clock, so two runs write byte-identical answers.
- **Move order.** Same-face repeats and wrong-order opposite-face pairs
  are pruned inside each phase (opposite-face turns commute).

## Practice set (from the kit)

| | |
|---|---|
| Score | **663,744 / 1,000,000** |
| House baseline (two-phase 1.0.0) | 585,405 |
| Mean solution length | 19.8 moves (par 14–16) |
| Wall time, whole set | ~14 s (limit 60 s) |

Every instance solved; two runs produce identical `solution.txt` files.

## Run

```
node main.ts
```

Reads `/input/<id>/cube.txt`, writes `/output/<id>/solution.txt`.
`MAKEFUN_INPUT_DIR` / `MAKEFUN_OUTPUT_DIR` override the paths for local
runs. Entry point is `main.ts`; the solver lives in `solver.ts`.

## Licence

MIT — see `LICENSE`.
