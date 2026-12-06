// Rubik's Cube solver: Herbert Kociemba's two-phase algorithm, implemented
// fresh for this entry. Cube model data (faces, facelet layout, the six face
// turns) follows the competition kit's subject cube, which is Kociemba's
// model; the search, coordinates, tables and pruning below are this
// entry's own implementation. Pure JavaScript in a .ts file (no TypeScript
// syntax), deterministic: every budget is a node count, never the clock,
// so two runs write identical bytes.

export const FACES = 'URFDLB';

// ---- The six face turns (face order U R F D L B) -------------------------
// cp/co: corner permutation / orientation change; ep/eo: edge permutation /
// orientation change. A quarter turn of face f sends the cubie at position
// cp[f][to] to position to, adding co[f][to] to its orientation (and the
// same for edges). These six tables ARE the definition of the moves.
const CP = [
  [3, 0, 1, 2, 4, 5, 6, 7],
  [4, 1, 2, 0, 7, 5, 6, 3],
  [1, 5, 2, 3, 0, 4, 6, 7],
  [0, 1, 2, 3, 5, 6, 7, 4],
  [0, 2, 6, 3, 4, 1, 5, 7],
  [0, 1, 3, 7, 4, 5, 2, 6],
];
const CO = [
  [0, 0, 0, 0, 0, 0, 0, 0],
  [2, 0, 0, 1, 1, 0, 0, 2],
  [1, 2, 0, 0, 2, 1, 0, 0],
  [0, 0, 0, 0, 0, 0, 0, 0],
  [0, 1, 2, 0, 0, 2, 1, 0],
  [0, 0, 1, 2, 0, 0, 2, 1],
];
const EP = [
  [3, 0, 1, 2, 4, 5, 6, 7, 8, 9, 10, 11],
  [8, 1, 2, 3, 11, 5, 6, 7, 4, 9, 10, 0],
  [0, 9, 2, 3, 4, 8, 6, 7, 1, 5, 10, 11],
  [0, 1, 2, 3, 5, 6, 7, 4, 8, 9, 10, 11],
  [0, 1, 10, 3, 4, 5, 9, 7, 8, 2, 6, 11],
  [0, 1, 2, 11, 4, 5, 6, 10, 8, 9, 3, 7],
];
const EO = [
  [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  [0, 1, 0, 0, 0, 1, 0, 0, 1, 1, 0, 0],
  [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  [0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 1, 1],
];

// ---- Facelet layout (Kociemba's order, faces U R F D L B) ---------------
// Corner cubies URF UFL ULB UBR DFR DLF DBL DRB; edge cubies UR UF UL UB
// DR DF DL DB FR FL BL BR. Each entry lists the facelet indices of one
// cubie, primary facelet first.
const CORNER_FACELET = [
  [8, 9, 20], [6, 18, 38], [0, 36, 47], [2, 45, 11],
  [29, 26, 15], [27, 44, 24], [33, 53, 42], [35, 17, 51],
];
const EDGE_FACELET = [
  [5, 10], [7, 19], [3, 37], [1, 46],
  [32, 16], [28, 25], [30, 43], [34, 52],
  [23, 12], [21, 41], [50, 39], [48, 14],
];
const CORNER_COLOR = ['URF', 'UFL', 'ULB', 'UBR', 'DFR', 'DLF', 'DBL', 'DRB'];
const EDGE_COLOR = ['UR', 'UF', 'UL', 'UB', 'DR', 'DF', 'DL', 'DB', 'FR', 'FL', 'BL', 'BR'];

export const moveName = (m) => FACES[(m / 3) | 0] + ['', '2', "'"][m % 3];

// A cube in cubie form: { cp, co, ep, eo }.
export function cubeFromFacelets(s) {
  if (typeof s !== 'string' || !/^[URFDLB]{54}$/.test(s)) return null;
  for (let i = 0; i < 6; i++) if (s[9 * i + 4] !== FACES[i]) return null;
  const cp = new Array(8);
  const co = new Array(8);
  const ep = new Array(12);
  const eo = new Array(12);
  const seenC = new Set();
  for (let i = 0; i < 8; i++) {
    let ori = 0;
    while (ori < 3 && s[CORNER_FACELET[i][ori]] !== 'U' && s[CORNER_FACELET[i][ori]] !== 'D') ori++;
    if (ori === 3) return null;
    const c0 = s[CORNER_FACELET[i][ori]];
    const c1 = s[CORNER_FACELET[i][(ori + 1) % 3]];
    const c2 = s[CORNER_FACELET[i][(ori + 2) % 3]];
    const j = CORNER_COLOR.findIndex((cc) => cc[0] === c0 && cc[1] === c1 && cc[2] === c2);
    if (j < 0 || seenC.has(j)) return null;
    seenC.add(j);
    cp[i] = j;
    co[i] = ori;
  }
  const seenE = new Set();
  for (let i = 0; i < 12; i++) {
    const a = s[EDGE_FACELET[i][0]];
    const b = s[EDGE_FACELET[i][1]];
    let j = EDGE_COLOR.findIndex((ec) => ec[0] === a && ec[1] === b);
    let o = 0;
    if (j < 0) {
      j = EDGE_COLOR.findIndex((ec) => ec[0] === b && ec[1] === a);
      o = 1;
    }
    if (j < 0 || seenE.has(j)) return null;
    seenE.add(j);
    ep[i] = j;
    eo[i] = o;
  }
  const cube = { cp, co, ep, eo };
  if (cubeToFacelets(cube) !== s) return null;
  return cube;
}

export function cubeToFacelets(c) {
  const out = new Array(54);
  for (let i = 0; i < 6; i++) out[9 * i + 4] = FACES[i];
  for (let i = 0; i < 8; i++) {
    for (let n = 0; n < 3; n++) out[CORNER_FACELET[i][(n + c.co[i]) % 3]] = CORNER_COLOR[c.cp[i]][n];
  }
  for (let i = 0; i < 12; i++) {
    for (let n = 0; n < 2; n++) out[EDGE_FACELET[i][(n + c.eo[i]) % 2]] = EDGE_COLOR[c.ep[i]][n];
  }
  return out.join('');
}

// Apply one move number (face*3 + power) to a cubie cube, in place.
export function applyMove(c, m) {
  const face = (m / 3) | 0;
  const times = (m % 3) + 1;
  for (let t = 0; t < times; t++) {
    const ncp = new Array(8);
    const nco = new Array(8);
    for (let to = 0; to < 8; to++) {
      const from = CP[face][to];
      ncp[to] = c.cp[from];
      nco[to] = (c.co[from] + CO[face][to]) % 3;
    }
    const nep = new Array(12);
    const neo = new Array(12);
    for (let to = 0; to < 12; to++) {
      const from = EP[face][to];
      nep[to] = c.ep[from];
      neo[to] = (c.eo[from] + EO[face][to]) % 2;
    }
    c.cp = ncp;
    c.co = nco;
    c.ep = nep;
    c.eo = neo;
  }
  return c;
}

export function cubeSolved(c) {
  for (let i = 0; i < 8; i++) if (c.cp[i] !== i || c.co[i] !== 0) return false;
  for (let i = 0; i < 12; i++) if (c.ep[i] !== i || c.eo[i] !== 0) return false;
  return true;
}

// ---- Coordinates --------------------------------------------------------
// twist: corner orientation, 3^7. flip: edge orientation, 2^11.
// slice: positions of the four UD-slice edges (FR FL BL BR) among the 12
// edge slots, C(12,4) = 495. cornerPerm / edgePerm: permutations of the
// eight corners / eight U-D edges, 8! each. middle: permutation of the
// four slice edges, 4!.
const FACT = [1, 1, 2, 6, 24, 120, 720, 5040, 40320];
const BINOM = [];
for (let n = 0; n <= 12; n++) {
  BINOM[n] = [];
  for (let k = 0; k <= 4; k++) {
    if (k < 0 || k > n) BINOM[n][k] = 0;
    else if (k === 0 || k === n) BINOM[n][k] = 1;
    else BINOM[n][k] = BINOM[n - 1][k - 1] + BINOM[n - 1][k];
  }
}

function twistIndex(co) {
  let t = 0;
  for (let i = 6; i >= 0; i--) t = t * 3 + co[i];
  return t;
}
function coFromTwist(t) {
  const co = new Array(8);
  let sum = 0;
  for (let i = 0; i < 7; i++) {
    co[i] = t % 3;
    sum += co[i];
    t = (t / 3) | 0;
  }
  co[7] = (3 - (sum % 3)) % 3;
  return co;
}
function flipIndex(eo) {
  let f = 0;
  for (let i = 10; i >= 0; i--) f = f * 2 + eo[i];
  return f;
}
function eoFromFlip(f) {
  const eo = new Array(12);
  let sum = 0;
  for (let i = 0; i < 11; i++) {
    eo[i] = f % 2;
    sum += eo[i];
    f = (f / 2) | 0;
  }
  eo[11] = (2 - (sum % 2)) % 2;
  return eo;
}
function sliceIndex(ep) {
  const pos = [];
  for (let i = 0; i < 12; i++) if (ep[i] >= 8) pos.push(i);
  return BINOM[pos[0]][1] + BINOM[pos[1]][2] + BINOM[pos[2]][3] + BINOM[pos[3]][4];
}
function sliceMask(s) {
  let mask = 0;
  let rest = s;
  let p = 11;
  for (let k = 4; k >= 1; k--) {
    while (BINOM[p][k] > rest) p--;
    mask |= 1 << p;
    rest -= BINOM[p][k];
    p--;
  }
  return mask;
}
function permIndex(p, n) {
  let idx = 0;
  for (let i = 0; i < n; i++) {
    let smaller = 0;
    for (let j = i + 1; j < n; j++) if (p[j] < p[i]) smaller++;
    idx += smaller * FACT[n - 1 - i];
  }
  return idx;
}
function permFromIndex(idx, n) {
  const rem = [];
  for (let i = 0; i < n; i++) rem.push(i);
  const p = new Array(n);
  for (let i = 0; i < n; i++) {
    const f = FACT[n - 1 - i];
    const q = (idx / f) | 0;
    p[i] = rem[q];
    rem.splice(q, 1);
    idx -= q * f;
  }
  return p;
}
const cornerPermIndex = (cp) => permIndex(cp, 8);
const edgePermIndex = (ep) => permIndex(ep.slice(0, 8), 8);
const middleIndex = (ep) => permIndex([ep[8] - 8, ep[9] - 8, ep[10] - 8, ep[11] - 8], 4);

// The solved slice coordinate under the ranking above: the solved cube
// has its four slice edges at positions 8, 9, 10, 11.
const SLICE_SOLVED = sliceIndex([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]);

// ---- Move tables (built once) -------------------------------------------
// Phase-2 moves: quarter/half turns of U and D, half turns of R, F, L, B.
const P2 = [0, 1, 2, 9, 10, 11, 4, 7, 13, 16];
const P2_FACE = P2.map((m) => (m / 3) | 0);

let twistMove, flipMove, sliceMove; // [coord * 18 + move]
let cpMove, epMove, midMove; // phase 2: [coord * 10 + k]
let sliceTwistPrune, sliceFlipPrune; // Int8, exact phase-1 distance bounds
let cpPrune, epPrune, midPrune; // Int8, exact phase-2 distance bounds

function buildMoveTables() {
  twistMove = new Int32Array(2187 * 18);
  for (let t = 0; t < 2187; t++) {
    const co = coFromTwist(t);
    for (let m = 0; m < 18; m++) {
      const face = (m / 3) | 0;
      const times = (m % 3) + 1;
      let cur = co;
      for (let k = 0; k < times; k++) {
        const next = new Array(8);
        for (let to = 0; to < 8; to++) next[to] = (cur[CP[face][to]] + CO[face][to]) % 3;
        cur = next;
      }
      twistMove[t * 18 + m] = twistIndex(cur);
    }
  }
  flipMove = new Int32Array(2048 * 18);
  for (let f = 0; f < 2048; f++) {
    const eo = eoFromFlip(f);
    for (let m = 0; m < 18; m++) {
      const face = (m / 3) | 0;
      const times = (m % 3) + 1;
      let cur = eo;
      for (let k = 0; k < times; k++) {
        const next = new Array(12);
        for (let to = 0; to < 12; to++) next[to] = (cur[EP[face][to]] + EO[face][to]) % 2;
        cur = next;
      }
      flipMove[f * 18 + m] = flipIndex(cur);
    }
  }
  sliceMove = new Int32Array(495 * 18);
  for (let s = 0; s < 495; s++) {
    const mask = sliceMask(s);
    for (let m = 0; m < 18; m++) {
      const face = (m / 3) | 0;
      const times = (m % 3) + 1;
      let cur = mask;
      for (let k = 0; k < times; k++) {
        let next = 0;
        for (let to = 0; to < 12; to++) if (cur & (1 << EP[face][to])) next |= 1 << to;
        cur = next;
      }
      sliceMove[s * 18 + m] = sliceIndexFromMask(cur);
    }
  }
  cpMove = new Int32Array(40320 * 10);
  for (let c = 0; c < 40320; c++) {
    const cp = permFromIndex(c, 8);
    for (let k = 0; k < 10; k++) {
      const m = P2[k];
      const face = (m / 3) | 0;
      const times = (m % 3) + 1;
      let cur = cp;
      for (let t = 0; t < times; t++) {
        const next = new Array(8);
        for (let to = 0; to < 8; to++) next[to] = cur[CP[face][to]];
        cur = next;
      }
      cpMove[c * 10 + k] = permIndex(cur, 8);
    }
  }
  // Phase-2 edge tables must be composed on the FULL 12-edge array: a
  // quarter turn of R/F/L/B moves a U/D edge into a slice slot (and vice
  // versa), so composing on the 8 U/D edges alone reads out of range.
  // The composed half turn preserves the U/D vs slice partition, so the
  // two halves can then be read off separately.
  const applyEdge12 = (ep12, face, times) => {
    let cur = ep12;
    for (let t = 0; t < times; t++) {
      const next = new Array(12);
      for (let to = 0; to < 12; to++) next[to] = cur[EP[face][to]];
      cur = next;
    }
    return cur;
  };
  epMove = new Int32Array(40320 * 10);
  for (let e = 0; e < 40320; e++) {
    const ep = permFromIndex(e, 8);
    for (let k = 0; k < 10; k++) {
      const m = P2[k];
      const face = (m / 3) | 0;
      const times = (m % 3) + 1;
      const full = applyEdge12(ep.concat([8, 9, 10, 11]), face, times);
      epMove[e * 10 + k] = permIndex(full.slice(0, 8), 8);
    }
  }
  midMove = new Int32Array(24 * 10);
  for (let v = 0; v < 24; v++) {
    const mp = permFromIndex(v, 4);
    for (let k = 0; k < 10; k++) {
      const m = P2[k];
      const face = (m / 3) | 0;
      const times = (m % 3) + 1;
      const full = applyEdge12([0, 1, 2, 3, 4, 5, 6, 7].concat(mp.map((x) => x + 8)), face, times);
      midMove[v * 10 + k] = permIndex([full[8] - 8, full[9] - 8, full[10] - 8, full[11] - 8], 4);
    }
  }
}

function sliceIndexFromMask(mask) {
  const pos = [];
  for (let i = 0; i < 12; i++) if (mask & (1 << i)) pos.push(i);
  return BINOM[pos[0]][1] + BINOM[pos[1]][2] + BINOM[pos[2]][3] + BINOM[pos[3]][4];
}

// Breadth-first distances from the solved coordinate. moveTable is flat
// [coord * nMoves + move]; nMoves moves, all self-inverse-free.
function buildPruning(moveTable, nCoords, nMoves) {
  const dist = new Int8Array(nCoords).fill(-1);
  const queue = new Int32Array(nCoords);
  let head = 0;
  let tail = 0;
  dist[0] = 0;
  queue[tail++] = 0;
  while (head < tail) {
    const c = queue[head++];
    const d = dist[c] + 1;
    const base = c * nMoves;
    for (let m = 0; m < nMoves; m++) {
      const n = moveTable[base + m];
      if (dist[n] < 0) {
        dist[n] = d;
        queue[tail++] = n;
      }
    }
  }
  return dist;
}

function buildPruning2D(moveA, sizeA, moveB, sizeB, start) {
  // Distance of the pair (a, b) under the same 18 moves, from `start`
  // (the solved pair). The graph is undirected (every move has its
  // inverse among the 18), so BFS from solved gives exact distances.
  const total = sizeA * sizeB;
  const dist = new Int8Array(total).fill(-1);
  const queue = new Int32Array(total);
  let head = 0;
  let tail = 0;
  dist[start] = 0;
  queue[tail++] = start;
  while (head < tail) {
    const c = queue[head++];
    const a = (c / sizeB) | 0;
    const b = c % sizeB;
    const d = dist[c] + 1;
    const baseA = a * 18;
    const baseB = b * 18;
    for (let m = 0; m < 18; m++) {
      const n = moveA[baseA + m] * sizeB + moveB[baseB + m];
      if (dist[n] < 0) {
        dist[n] = d;
        queue[tail++] = n;
      }
    }
  }
  return dist;
}

export function initTables() {
  buildMoveTables();
  // The solved slice coordinate is NOT 0 under this ranking: the solved
  // cube has its slice edges at positions 8..11, which rank to 494.
  sliceTwistPrune = buildPruning2D(sliceMove, 495, twistMove, 2187, SLICE_SOLVED * 2187);
  sliceFlipPrune = buildPruning2D(sliceMove, 495, flipMove, 2048, SLICE_SOLVED * 2048);
  cpPrune = buildPruning(cpMove, 40320, 10);
  epPrune = buildPruning(epMove, 40320, 10);
  midPrune = buildPruning(midMove, 24, 10);
}

// ---- Search --------------------------------------------------------------
// Two-phase branch and bound: phase 1 reaches the subgroup G1 (oriented
// cube, slice edges in place) in d1 moves; phase 2 solves inside G1 in
// d2 moves. Phase-1 depth d1 is tried ascending, each depth searched
// exactly once; every G1 state found is completed by phase 2 with a
// limit that only accepts a solution strictly shorter than the best so
// far, so the search keeps improving instead of re-searching the same
// trees for every total length. Budgets are node counts, so the search
// is identical on every run.
//
// Move-order rule (within each phase): never turn the same face twice
// in a row, and of two opposite faces on one axis (U/D, R/L, F/B) only
// the later one in the order U<D, R<L, F<B may follow the other, since
// opposite-face turns commute. The rule is NOT carried across the phase
// boundary: the order of the two moves matters there, because phase 1
// must end exactly in G1.

const P1_PATH = new Int8Array(26);
const P2_PATH = new Int8Array(26);
let nodes = 0;
let nodeLimit = 0; // global per-cube budget
let levelLimit = 0; // per-d1 budget
let levelStart = 0;
let abortAll = false;
let abortLevel = false;
let p2FoundLen = 0;
let bestLen = 99;
let bestMoves = null;
let P2_CAP = 16;
// Per phase-2 call node cap: one hard G1 state must not eat the budget
// (a failed deep IDA* is the usual sink); the state is skipped and the
// next one is tried instead.
let P2_CALL_CAP = 20000;
let USE_IDA = true;
let callStart = 0;
let abortCall = false;

// Scratch cube for applying a phase-1 path (no allocation on the hot path).
const SCR = { cp: new Array(8), co: new Array(8), ep: new Array(12), eo: new Array(12) };
const T_CP = new Array(8);
const T_CO = new Array(8);
const T_EP = new Array(12);
const T_EO = new Array(12);
function applyPathScratch(start, path, len) {
  for (let j = 0; j < 8; j++) {
    SCR.cp[j] = start.cp[j];
    SCR.co[j] = start.co[j];
  }
  for (let j = 0; j < 12; j++) {
    SCR.ep[j] = start.ep[j];
    SCR.eo[j] = start.eo[j];
  }
  for (let i = 0; i < len; i++) {
    const m = path[i];
    const face = (m / 3) | 0;
    const times = (m % 3) + 1;
    for (let t = 0; t < times; t++) {
      for (let to = 0; to < 8; to++) {
        T_CP[to] = SCR.cp[CP[face][to]];
        T_CO[to] = (SCR.co[CP[face][to]] + CO[face][to]) % 3;
      }
      for (let to = 0; to < 12; to++) {
        T_EP[to] = SCR.ep[EP[face][to]];
        T_EO[to] = (SCR.eo[EP[face][to]] + EO[face][to]) % 2;
      }
      for (let j = 0; j < 8; j++) {
        SCR.cp[j] = T_CP[j];
        SCR.co[j] = T_CO[j];
      }
      for (let j = 0; j < 12; j++) {
        SCR.ep[j] = T_EP[j];
        SCR.eo[j] = T_EO[j];
      }
    }
  }
  return SCR;
}

function phase2(cp, ep, mid, depth, maxDepth, lastFace) {
  const h = Math.max(cpPrune[cp], epPrune[ep], midPrune[mid]);
  if (depth + h > maxDepth) return false;
  if (cp === 0 && ep === 0 && mid === 0) {
    p2FoundLen = depth;
    return true;
  }
  if (++nodes > nodeLimit) {
    abortAll = true;
    return false;
  }
  if (nodes - levelStart > levelLimit) {
    abortLevel = true;
    return false;
  }
  if (nodes - callStart > P2_CALL_CAP) {
    abortCall = true;
    return false;
  }
  for (let k = 0; k < 10; k++) {
    const f = P2_FACE[k];
    if (lastFace >= 0 && f % 3 === lastFace % 3 && f <= lastFace) continue;
    P2_PATH[depth] = P2[k];
    if (phase2(cpMove[cp * 10 + k], epMove[ep * 10 + k], midMove[mid * 10 + k], depth + 1, maxDepth, f)) return true;
    if (abortAll || abortLevel || abortCall) return false;
  }
  return false;
}

function phase1(twist, flip, slice, depth, maxDepth, lastFace, start) {
  if (depth === maxDepth) {
    if (twist === 0 && flip === 0 && slice === SLICE_SOLVED) {
      const c = applyPathScratch(start, P1_PATH, maxDepth);
      const cp = cornerPermIndex(c.cp);
      const ep = edgePermIndex(c.ep);
      const mid = middleIndex(c.ep);
      const limit = Math.min(P2_CAP, bestLen - 1 - maxDepth);
      // Phase 2 by iterative deepening: the first limit that succeeds
      // gives this G1 state's SHORTEST completion (a shorter one would
      // have succeeded at its own limit), so each G1 state contributes
      // its best, and the bound tightens as the best improves.
      const h2 = Math.max(cpPrune[cp], epPrune[ep], midPrune[mid]);
      callStart = nodes;
      abortCall = false;
      if (!USE_IDA) {
        // Fixed-depth phase 2: one DFS at the limit (cheap per state,
        // first solution found, often near the limit in length).
        if (h2 <= limit && phase2(cp, ep, mid, 0, limit, -1)) {
          const total = maxDepth + p2FoundLen;
          if (total < bestLen) {
            bestLen = total;
            bestMoves = Array.from(P1_PATH.slice(0, maxDepth)).concat(Array.from(P2_PATH.slice(0, p2FoundLen)));
          }
        }
      } else {
        for (let l2 = h2; l2 <= limit; l2++) {
          if (phase2(cp, ep, mid, 0, l2, -1)) {
            const total = maxDepth + p2FoundLen;
            if (total < bestLen) {
              bestLen = total;
              bestMoves = Array.from(P1_PATH.slice(0, maxDepth)).concat(Array.from(P2_PATH.slice(0, p2FoundLen)));
            }
            break;
          }
          if (abortAll || abortLevel || abortCall) break;
        }
      }
    }
    return;
  }
  const h = Math.max(sliceTwistPrune[slice * 2187 + twist], sliceFlipPrune[slice * 2048 + flip]);
  if (depth + h > maxDepth) return;
  if (++nodes > nodeLimit) {
    abortAll = true;
    return;
  }
  if (nodes - levelStart > levelLimit) {
    abortLevel = true;
    return;
  }
  for (let m = 0; m < 18; m++) {
    const f = (m / 3) | 0;
    if (lastFace >= 0 && f % 3 === lastFace % 3 && f <= lastFace) continue;
    P1_PATH[depth] = m;
    phase1(twistMove[twist * 18 + m], flipMove[flip * 18 + m], sliceMove[slice * 18 + m], depth + 1, maxDepth, f, start);
    if (abortAll || abortLevel) return;
  }
}

// One branch-and-bound pass: d1 from h1 to d1Max, per-d1 node cap.
// Returns the best move list found, or null.
function searchBB(cube, budget, d1Max, p2Cap, perD1Cap, callCap, useIda, perD1Cap13) {
  nodes = 0;
  nodeLimit = budget;
  abortAll = false;
  bestLen = 99;
  bestMoves = null;
  P2_CAP = p2Cap;
  if (callCap !== undefined) P2_CALL_CAP = callCap;
  USE_IDA = useIda !== undefined ? useIda : true;
  const cap13 = perD1Cap13 !== undefined ? perD1Cap13 : perD1Cap;
  const tw = twistIndex(cube.co);
  const fl = flipIndex(cube.eo);
  const sl = sliceIndex(cube.ep);
  const h1 = Math.max(sliceTwistPrune[sl * 2187 + tw], sliceFlipPrune[sl * 2048 + fl]);
  for (let d1 = h1; d1 <= d1Max && d1 < bestLen; d1++) {
    levelStart = nodes;
    levelLimit = d1 >= 13 ? cap13 : perD1Cap;
    abortLevel = false;
    phase1(tw, fl, sl, 0, d1, -1, cube);
    if (abortAll) break;
  }
  return bestMoves;
}

// Solve one cube: a bounded branch-and-bound pass, then a deeper
// last-resort pass if the first found nothing (near-impossible: every
// cube reaches G1 within 12 moves and solves inside it well under the
// phase-2 cap). opts tunes the pass; defaults are the shipped settings.
export function solveCube(cube, budget, opts) {
  const o = opts || {};
  const d1Max = o.d1Max !== undefined ? o.d1Max : 13;
  const p2Cap = o.p2Cap !== undefined ? o.p2Cap : 16;
  const perD1Cap = o.perD1Cap !== undefined ? o.perD1Cap : 500000;
  const perD1Cap13 = o.perD1Cap13 !== undefined ? o.perD1Cap13 : perD1Cap;
  const callCap = o.callCap !== undefined ? o.callCap : 20000;
  const useIda = o.useIda !== undefined ? o.useIda : true;
  let moves = searchBB(cube, budget, d1Max, p2Cap, perD1Cap, callCap, useIda, perD1Cap13);
  // Last resort, still bounded: deeper phase 1 and a wider phase-2 cap.
  // The primary pass finds a solution for every reachable cube, so this
  // is a safety net, not a second full search.
  if (moves === null) moves = searchBB(cube, 6000000, 13, 18, 3000000, 200000, true, 3000000);
  return moves;
}

export function solveFacelets(facelets, budget, opts) {
  const cube = cubeFromFacelets(facelets);
  if (cube === null) return null;
  return solveCube(cube, budget, opts);
}
