// Entry point: node /bot/main.ts — reads /input/<id>/cube.txt, writes
// /output/<id>/solution.txt. Pure JavaScript in a .ts file. Node budgets
// are fixed counts, never the wall clock, so two runs write identical
// bytes. Set MAKEFUN_INPUT_DIR / MAKEFUN_OUTPUT_DIR to override the
// default /input and /output paths (used for local practice runs).
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { initTables, moveName, solveFacelets } from './solver.ts';

// Total node budget per cube. The branch-and-bound search spends it
// across phase-1 depths (deepest useful depth 12), keeping only
// strictly shorter solutions; the per-depth cap concentrates the
// budget where 19-20 move solutions live.
const BUDGET = 3000000;
const OPTS = { d1Max: 12, p2Cap: 16, perD1Cap: 1500000, callCap: 20000, useIda: true };

const I = process.env.MAKEFUN_INPUT_DIR ?? '/input';
const O = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

initTables();
for (const id of readdirSync(I).sort()) {
  const facelets = readFileSync(join(I, id, 'cube.txt'), 'utf8').trim();
  const moves = solveFacelets(facelets, BUDGET, OPTS);
  // A null here would mean even the last-resort pass found nothing;
  // answer empty rather than failing the whole set (the instance then
  // scores 0, but the other nine still count).
  mkdirSync(join(O, id), { recursive: true });
  writeFileSync(join(O, id, 'solution.txt'), moves === null ? '\n' : moves.map(moveName).join(' ') + '\n');
}
