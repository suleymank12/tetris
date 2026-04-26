export type ShapeMatrix = number[][];

// Grid cell value seen by the shape algorithm — accepts either the game's
// colorIndex-based grid (number | null) or the internal `'x'` marker used
// during placement simulation. The algorithm only cares about null vs non-null.
type GridCell = string | number | null;

export interface ShapeDef {
  id: string;
  matrix: ShapeMatrix;
  colorIndex: number;
  /** Weight: higher = more likely to appear. Small shapes get higher weight. */
  weight: number;
}

// ─── All shapes ───
//
// Weights are FAMILY-NORMALIZED: each rotation's weight = family's target
// weight / rotation count. This keeps 4-rotation families (L, T, corner)
// from drowning out single-variant shapes like 2x2 and 3x3.
//
// Target family weights (aggregate share of the pie):
//   dot:5, pair:6, line3:4, line4:2, line5:1, 2x2:6, L-small:5, L-large:2,
//   T:4, S:3, Z:3, rect:1, 3x3:2.5, corner:5.
// Divide by rotation count to get per-shape weight below.
export const SHAPES: ShapeDef[] = [
  // ── Singles & tiny ──
  // dot weight intentionally low: playtesters reported it appearing too often
  // and breaking flow. 1x2/2x1 nudged up to keep the small-piece pool healthy.
  { id: 'dot',       matrix: [[1]],                                              colorIndex: 0, weight: 2 },
  { id: '1x2',       matrix: [[1], [1]],                                         colorIndex: 3, weight: 3.5 },
  { id: '2x1',       matrix: [[1, 1]],                                           colorIndex: 4, weight: 3.5 },
  { id: '1x3',       matrix: [[1], [1], [1]],                                    colorIndex: 5, weight: 2 },
  { id: '3x1',       matrix: [[1, 1, 1]],                                        colorIndex: 6, weight: 2 },

  // ── 2x2 square (single variant, no rotation drain) ──
  { id: '2x2',       matrix: [[1, 1], [1, 1]],                                   colorIndex: 1, weight: 6 },

  // ── Lines ──
  { id: '1x4',       matrix: [[1], [1], [1], [1]],                               colorIndex: 0, weight: 1 },
  { id: '4x1',       matrix: [[1, 1, 1, 1]],                                     colorIndex: 1, weight: 1 },
  { id: '1x5',       matrix: [[1], [1], [1], [1], [1]],                          colorIndex: 2, weight: 0.5 },
  { id: '5x1',       matrix: [[1, 1, 1, 1, 1]],                                  colorIndex: 3, weight: 0.5 },

  // ── Small L shapes (4 rotations, family weight 5 ÷ 4) ──
  { id: 'L-2-r0',    matrix: [[1, 0], [1, 1]],                                   colorIndex: 2, weight: 1.25 },
  { id: 'L-2-r1',    matrix: [[1, 1], [1, 0]],                                   colorIndex: 3, weight: 1.25 },
  { id: 'L-2-r2',    matrix: [[1, 1], [0, 1]],                                   colorIndex: 4, weight: 1.25 },
  { id: 'L-2-r3',    matrix: [[0, 1], [1, 1]],                                   colorIndex: 5, weight: 1.25 },

  // ── Large L shapes (4 rotations, family weight 2 ÷ 4) ──
  { id: 'L-3-r0',    matrix: [[1, 0, 0], [1, 0, 0], [1, 1, 1]],                 colorIndex: 6, weight: 0.5 },
  { id: 'L-3-r1',    matrix: [[1, 1, 1], [1, 0, 0], [1, 0, 0]],                 colorIndex: 0, weight: 0.5 },
  { id: 'L-3-r2',    matrix: [[1, 1, 1], [0, 0, 1], [0, 0, 1]],                 colorIndex: 1, weight: 0.5 },
  { id: 'L-3-r3',    matrix: [[0, 0, 1], [0, 0, 1], [1, 1, 1]],                 colorIndex: 2, weight: 0.5 },

  // ── T shapes (4 rotations, family weight 4 ÷ 4) ──
  { id: 'T-r0',      matrix: [[1, 1, 1], [0, 1, 0]],                            colorIndex: 3, weight: 1 },
  { id: 'T-r1',      matrix: [[0, 1, 0], [1, 1, 1]],                            colorIndex: 4, weight: 1 },
  { id: 'T-r2',      matrix: [[1, 0], [1, 1], [1, 0]],                          colorIndex: 5, weight: 1 },
  { id: 'T-r3',      matrix: [[0, 1], [1, 1], [0, 1]],                          colorIndex: 6, weight: 1 },

  // ── S shapes (2 rotations, family weight 3 ÷ 2) ──
  { id: 'S-r0',      matrix: [[0, 1, 1], [1, 1, 0]],                            colorIndex: 0, weight: 1.5 },
  { id: 'S-r1',      matrix: [[1, 0], [1, 1], [0, 1]],                          colorIndex: 1, weight: 1.5 },

  // ── Z shapes (2 rotations, family weight 3 ÷ 2) ──
  { id: 'Z-r0',      matrix: [[1, 1, 0], [0, 1, 1]],                            colorIndex: 2, weight: 1.5 },
  { id: 'Z-r1',      matrix: [[0, 1], [1, 1], [1, 0]],                          colorIndex: 3, weight: 1.5 },

  // ── 3x3 square ──
  // Seyrek tutuluyor: 9 hücre, perfect 3×3 delik gerekir — yüksek risk,
  // sürpriz-değer parça olarak kalması nadir gelmesine bağlı.
  { id: '3x3',       matrix: [[1, 1, 1], [1, 1, 1], [1, 1, 1]],                 colorIndex: 4, weight: 1.2 },

  // ── 2x3 / 3x2 rectangles (family weight 3 ÷ 2) ──
  // Dikdörtgen, planlaması kolay, tek hamlede 6 hücre → iki yarım satırı
  // birlikte başlatır (combo fırsatı). 3x3'ten belirgin daha sık gelir.
  { id: '2x3',       matrix: [[1, 1], [1, 1], [1, 1]],                           colorIndex: 5, weight: 1.5 },
  { id: '3x2',       matrix: [[1, 1, 1], [1, 1, 1]],                             colorIndex: 6, weight: 1.5 },

  // ── Corner 3-cell (4 rotations, family weight 5 ÷ 4) ──
  { id: 'corner-r0', matrix: [[1, 1], [1, 0]],                                   colorIndex: 1, weight: 1.25 },
  { id: 'corner-r1', matrix: [[1, 1], [0, 1]],                                   colorIndex: 2, weight: 1.25 },
  { id: 'corner-r2', matrix: [[0, 1], [1, 1]],                                   colorIndex: 3, weight: 1.25 },
  { id: 'corner-r3', matrix: [[1, 0], [1, 1]],                                   colorIndex: 4, weight: 1.25 },
];

let globalShapeId = 0;

export interface InstanceShape extends ShapeDef {
  instanceId: string;
}

export interface ShapeGenOptions {
  /** If true, gently boost shapes that can clear at least one line on the
   *  current grid — used by the hook when the player hasn't cleared in a
   *  while. Invisible to the user; nudges, never scripts. */
  pity?: boolean;
  /** True during the onboarding window (before the player's first few line
   *  clears). Biases toward line-building pieces and away from jam-prone
   *  S/Z/T so the first few clears arrive quickly and the player hooks in. */
  warmup?: boolean;
}

// ─── Cross-batch memory ───
// Tracks the shape IDs drawn in recent batches so the next batch can de-prefer
// them. Keeps block variety feeling "fresh" without being deterministic.
const RECENT_MEMORY = 6;
let recentShapeIds: string[] = [];

// ─── Warm-up shape categories ───
// Straight lines build clean rows/columns — the fastest path to a first clear.
const LINE_BUILDER_IDS = new Set(['1x3', '3x1', '1x4', '4x1', '1x5', '5x1']);
// S/Z/T rotations create awkward 1-cell holes — the main source of early-game
// frustration for new players. Down-weighted during warm-up.
const JAM_PRONE_IDS = new Set([
  'T-r0', 'T-r1', 'T-r2', 'T-r3',
  'S-r0', 'S-r1',
  'Z-r0', 'Z-r1',
]);

// ─── Weighted random selection ───
function weightedRandom(shapes: ShapeDef[]): ShapeDef {
  const totalWeight = shapes.reduce((sum, s) => sum + s.weight, 0);
  let r = Math.random() * totalWeight;
  for (const s of shapes) {
    r -= s.weight;
    if (r <= 0) return s;
  }
  return shapes[shapes.length - 1];
}

/** Weighted pick using a pre-computed weight per shape (parallel arrays). */
function weightedPick(shapes: ShapeDef[], weights: number[]): ShapeDef {
  const total = weights.reduce((a, b) => a + b, 0);
  let r = Math.random() * total;
  for (let i = 0; i < shapes.length; i++) {
    r -= weights[i];
    if (r <= 0) return shapes[i];
  }
  return shapes[shapes.length - 1];
}

// Classify shape by orientation
function getOrientation(shape: ShapeDef): 'horizontal' | 'vertical' | 'square' {
  const rows = shape.matrix.length;
  const cols = shape.matrix[0].length;
  if (cols > rows) return 'horizontal';
  if (rows > cols) return 'vertical';
  return 'square';
}

// Shape size (number of cells)
function shapeSize(shape: ShapeDef): number {
  return shape.matrix.flat().filter(v => v === 1).length;
}

/** Check if a shape can be placed at (x, y) on the grid */
function canPlaceAt(shape: ShapeDef, x: number, y: number, grid: GridCell[][]): boolean {
  for (let sy = 0; sy < shape.matrix.length; sy++) {
    for (let sx = 0; sx < shape.matrix[sy].length; sx++) {
      if (shape.matrix[sy][sx]) {
        const bx = x + sx;
        const by = y + sy;
        if (bx >= 8 || by >= 8 || grid[by][bx] !== null) return false;
      }
    }
  }
  return true;
}

/** Check if a shape can be placed anywhere on the grid */
function canFitOnGrid(shape: ShapeDef, grid: GridCell[][]): boolean {
  for (let y = 0; y < 8; y++) {
    for (let x = 0; x < 8; x++) {
      if (canPlaceAt(shape, x, y, grid)) return true;
    }
  }
  return false;
}

/** Place a shape and clear completed rows/columns — mirrors real game logic */
function simulatePlace(shape: ShapeDef, x: number, y: number, grid: GridCell[][]): GridCell[][] {
  const g = grid.map((r) => r.slice());
  for (let sy = 0; sy < shape.matrix.length; sy++) {
    for (let sx = 0; sx < shape.matrix[sy].length; sx++) {
      if (shape.matrix[sy][sx]) g[y + sy][x + sx] = 'x';
    }
  }
  // Clear full rows
  for (let yy = 0; yy < 8; yy++) {
    if (g[yy].every((c) => c !== null)) {
      for (let xx = 0; xx < 8; xx++) g[yy][xx] = null;
    }
  }
  // Clear full cols
  for (let xx = 0; xx < 8; xx++) {
    let full = true;
    for (let yy = 0; yy < 8; yy++) { if (g[yy][xx] !== null) continue; full = false; break; }
    if (full) for (let yy = 0; yy < 8; yy++) g[yy][xx] = null;
  }
  return g;
}

/**
 * Can ALL these shapes be placed sequentially in some order?
 * Simulates line clears between placements — reflects real gameplay.
 * Early-exits as soon as one valid ordering is found.
 */
function canFitAll(shapes: ShapeDef[], grid: GridCell[][]): boolean {
  if (shapes.length === 0) return true;
  for (let i = 0; i < shapes.length; i++) {
    const shape = shapes[i];
    const rest = shapes.slice(0, i).concat(shapes.slice(i + 1));
    for (let y = 0; y < 8; y++) {
      for (let x = 0; x < 8; x++) {
        if (canPlaceAt(shape, x, y, grid)) {
          const newGrid = simulatePlace(shape, x, y, grid);
          if (canFitAll(rest, newGrid)) return true;
        }
      }
    }
  }
  return false;
}

/**
 * Evaluate a batch of shapes: explores placement orderings and returns the
 * best achievable final-empty-count plus whether any ordering triggers a
 * line clear. Used in lookahead mode to pick the batch that leaves the
 * healthiest grid state — "fits" alone is not enough on a busy board.
 *
 * Capped at MAX_BRANCHES to keep worst-case runtime bounded.
 */
function evaluateBatch(
  shapes: ShapeDef[],
  grid: GridCell[][]
): { fits: boolean; bestFinalEmpty: number; hadClear: boolean } {
  let bestFinalEmpty = -1;
  let hadClear = false;
  let branches = 0;
  // Tight cap so refill never blocks the UI noticeably. Empirically 600
  // branches already covers "did any ordering trigger a clear" for busy
  // grids — higher cap returns diminishing value at a visible latency cost.
  const MAX_BRANCHES = 600;

  function recurse(
    remaining: ShapeDef[],
    g: GridCell[][],
    clearedSoFar: boolean
  ): void {
    if (branches > MAX_BRANCHES) return;
    if (remaining.length === 0) {
      const finalEmpty = countEmpty(g);
      if (finalEmpty > bestFinalEmpty) bestFinalEmpty = finalEmpty;
      if (clearedSoFar) hadClear = true;
      return;
    }
    for (let i = 0; i < remaining.length; i++) {
      const shape = remaining[i];
      const rest = remaining.slice(0, i).concat(remaining.slice(i + 1));
      const size = shapeSize(shape);
      for (let y = 0; y < 8; y++) {
        for (let x = 0; x < 8; x++) {
          if (branches > MAX_BRANCHES) return;
          if (canPlaceAt(shape, x, y, g)) {
            branches++;
            const before = countEmpty(g);
            const newGrid = simulatePlace(shape, x, y, g);
            const after = countEmpty(newGrid);
            const thisClears = after > before - size;
            recurse(rest, newGrid, clearedSoFar || thisClears);
          }
        }
      }
    }
  }

  recurse(shapes, grid, false);
  return {
    fits: bestFinalEmpty >= 0,
    bestFinalEmpty: Math.max(bestFinalEmpty, 0),
    hadClear,
  };
}

/** True if placing this shape somewhere on the grid clears at least one line. */
function canTriggerClear(shape: ShapeDef, grid: GridCell[][]): boolean {
  const beforeEmpty = countEmpty(grid);
  const size = shapeSize(shape);
  for (let y = 0; y < 8; y++) {
    for (let x = 0; x < 8; x++) {
      if (canPlaceAt(shape, x, y, grid)) {
        const sim = simulatePlace(shape, x, y, grid);
        // A clear happened iff simulated empties > (before − size) — i.e. more
        // cells vanished than just the ones we placed.
        if (countEmpty(sim) > beforeEmpty - size) return true;
      }
    }
  }
  return false;
}

/** Count empty cells on grid */
function countEmpty(grid: GridCell[][]): number {
  let count = 0;
  for (let y = 0; y < 8; y++) {
    for (let x = 0; x < 8; x++) {
      if (grid[y][x] === null) count++;
    }
  }
  return count;
}

function toInstance(shape: ShapeDef): InstanceShape {
  // Matrix shared by reference — it's treated as immutable throughout the
  // codebase (read-only in placement, rendering, simulation). Skipping the
  // deep clone cuts ~5-10ms off every shape refill.
  return {
    ...shape,
    colorIndex: Math.floor(Math.random() * 7),
    instanceId: `shape_${globalShapeId++}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
  };
}

/**
 * Generate a set of random shapes with strict playability:
 * - ALL 3 blocks must be placeable sequentially (with line clears considered)
 * - Pool narrows based on grid fullness so tight boards get smaller pieces
 * - 3x3 excluded at ≤28 empty (needs a perfect 3×3 hole — disproportionate risk)
 * - Variety: at least one small piece + mixed orientations when possible
 * - No-repeat within a batch (never draws the same shape id twice at once)
 * - Cross-batch memory fades recently drawn shapes' weight for fresh feel
 * - Progressive clear boost: clear-capable shapes get 1.3× → 2.0× → 3.0×
 *   weight nudge as the grid fills; pity bumps the active tier further.
 * - Lookahead (≤36 empty): evaluates candidate batches by best-achievable
 *   final grid state, picks the batch that leaves the healthiest board.
 * - Clear preference (≤30 empty): same as lookahead but strongly prefers
 *   batches whose placement can trigger a clear — pressure release.
 */
export const getRandomShapes = (
  count: number = 3,
  grid?: GridCell[][],
  options: ShapeGenOptions = {}
): InstanceShape[] => {
  const empty = grid ? countEmpty(grid) : 64;

  // Progressive difficulty: narrow pool as grid fills up. Thresholds are
  // tighter than before — real tightness starts around 20 empty cells,
  // and even 4-cell L/T pieces jam badly at that density.
  let maxCellSize: number;
  if (empty <= 20)      maxCellSize = 3;   // very tight: tiny pieces only
  else if (empty <= 28) maxCellSize = 4;   // tight: no T/S/Z/big-L
  else if (empty <= 36) maxCellSize = 5;   // medium
  else if (empty <= 44) maxCellSize = 6;   // loose
  else                  maxCellSize = 9;   // open: big pieces (3x3 etc.) eligible

  // 3x3 is disproportionately dangerous vs other ≥5-cell shapes because
  // it requires a perfect 3×3 hole. Exclude earlier than the size cap,
  // and exclude entirely during warm-up (new players can't plan around it).
  const basePool = SHAPES.filter((s) => {
    if (shapeSize(s) > maxCellSize) return false;
    if (s.id === '3x3' && (empty <= 28 || options.warmup)) return false;
    return true;
  });

  // Per-shape clear-capable tag for weighting.
  let clearCapableIds: Set<string> | null = null;
  if (grid) {
    clearCapableIds = new Set();
    for (const s of basePool) {
      if (canTriggerClear(s, grid)) clearCapableIds.add(s.id);
    }
    if (clearCapableIds.size === 0) clearCapableIds = null;
  }

  // Progressive clear boost: stakes rise with grid fullness. Pity bumps
  // the active tier further so a stuck player gets a stronger rescue.
  let clearBoost: number;
  if (empty <= 20)      clearBoost = options.pity ? 3.5 : 3.0;
  else if (empty <= 32) clearBoost = options.pity ? 2.6 : 2.0;
  else                  clearBoost = options.pity ? 1.8 : 1.3;

  // Compute an effective weight for a shape given current context.
  const computeWeight = (s: ShapeDef): number => {
    let w = s.weight;

    // Cross-batch recency fade: recently drawn shapes drop to ~30%, older
    // remembered ones recover toward ~85%. Anything outside memory is 100%.
    const recentIdx = recentShapeIds.indexOf(s.id);
    if (recentIdx !== -1) {
      const fade = 0.3 + 0.55 * (recentIdx / RECENT_MEMORY);
      w *= fade;
    }

    // Boost shapes that can resolve into a clear on the current grid.
    if (clearCapableIds?.has(s.id)) {
      w *= clearBoost;
    }

    // Warm-up bias: favor line-builders, discourage jam-prone S/Z/T so the
    // first few clears arrive fast and the player gets hooked.
    if (options.warmup) {
      if (LINE_BUILDER_IDS.has(s.id))    w *= 1.8;
      else if (JAM_PRONE_IDS.has(s.id))  w *= 0.5;
    }

    // Open-grid momentum: on a nearly-empty grid (first 1-2 rounds), give
    // 2x3/3x2 rectangles an extra nudge — the "one piece, 6 cells" moment
    // is the most satisfying way to start a run. Fades as grid fills up.
    if (empty >= 55 && (s.id === '2x3' || s.id === '3x2')) {
      w *= 1.5;
    }

    return Math.max(0.05, w);
  };

  // Lookahead kicks in on busy grids — candidates are scored by the best
  // final-empty count achievable after placing all 3 blocks. On REALLY busy
  // grids we also prefer (but don't hard-require) batches whose placement
  // can trigger at least one clear, so the player has a pressure release.
  const useLookahead = !!grid && empty <= 36;
  const preferClear = !!grid && empty <= 30;

  let bestCandidate: {
    batch: ShapeDef[];
    finalEmpty: number;
    hadClear: boolean;
  } | null = null;
  const scoreCandidate = (finalEmpty: number, hadClear: boolean): number =>
    finalEmpty + (preferClear && hadClear ? 1000 : 0);

  // Tighter in lookahead mode since each attempt runs evaluateBatch;
  // open-grid path is cheap so we keep more attempts for variety.
  const maxAttempts = useLookahead ? 25 : 40;

  // Hard wall-clock budget for the lookahead path. Even in pathological grid
  // states where no clear-capable batch exists, the player must never wait
  // longer than this between tray refills. Measured at the start of the
  // search loop so variety/composition rejections count toward the budget.
  const LOOKAHEAD_TIME_BUDGET_MS = 150;
  const searchStart = Date.now();

  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    const selected: ShapeDef[] = [];
    const usedIds = new Set<string>();

    for (let i = 0; i < count; i++) {
      // In-batch no-repeat: exclude shape IDs already picked in this draw.
      let pool = basePool.filter((s) => !usedIds.has(s.id));
      if (pool.length === 0) pool = basePool; // fallback if pool exhausts

      const weights = pool.map(computeWeight);
      const pick = weightedPick(pool, weights);
      selected.push(pick);
      usedIds.add(pick.id);
    }

    // Variety: at least one small piece; mixed orientations preferred.
    // Orientation variety is dropped on very tight grids — fit wins over feel.
    const hasSmall = selected.some((s) => shapeSize(s) <= 3);
    if (!hasSmall) continue;
    const orientations = new Set(selected.map(getOrientation));
    if (attempt < 20 && orientations.size < 2 && empty > 20) continue;

    // Batch composition rule — only when the grid is busy (≥ ~40% full).
    // Prevents the unfair "three medium/large blocks at once" game-over
    // without constraining the early, open grid.
    //
    //   • At least one TRUE easy block (size ≤ 2): dot, 1x2 or 2x1.
    //   • At most one HARD block (size ≥ 5): big L, 2x3, 3x2, 3x3.
    if (empty <= 38) {
      const easyCount = selected.filter((s) => shapeSize(s) <= 2).length;
      const hardCount = selected.filter((s) => shapeSize(s) >= 5).length;
      if (easyCount < 1) continue;
      if (hardCount > 1) continue;
    }

    if (!grid) {
      recentShapeIds = [
        ...selected.map((s) => s.id),
        ...recentShapeIds,
      ].slice(0, RECENT_MEMORY);
      return selected.map(toInstance);
    }

    if (!useLookahead) {
      // Open-grid fast path: check playability and commit.
      if (!canFitAll(selected, grid)) continue;
      recentShapeIds = [
        ...selected.map((s) => s.id),
        ...recentShapeIds,
      ].slice(0, RECENT_MEMORY);
      return selected.map(toInstance);
    }

    // Lookahead path: fast canFitAll pre-check so we don't waste MAX_BRANCHES
    // worth of recursion on unplayable batches. evaluateBatch runs only on
    // candidates already known to fit.
    if (!canFitAll(selected, grid)) continue;
    const res = evaluateBatch(selected, grid);
    if (!res.fits) continue;

    const score = scoreCandidate(res.bestFinalEmpty, res.hadClear);
    const bestScore = bestCandidate
      ? scoreCandidate(bestCandidate.finalEmpty, bestCandidate.hadClear)
      : -1;
    if (score > bestScore) {
      bestCandidate = {
        batch: selected,
        finalEmpty: res.bestFinalEmpty,
        hadClear: res.hadClear,
      };
    }

    // Progressive early exit — three escalating guards so the player is
    // never kept waiting, regardless of grid pathology:
    //
    //   1. attempt >= 15 with a clear-capable candidate (when preferClear) —
    //      ideal outcome, finish optimizing.
    //   2. attempt >= 8 with ANY valid candidate — stop hunting for clears
    //      that may not exist on this grid. First 8 attempts explored
    //      enough; take what we have.
    //   3. wall-clock > 150ms with ANY valid candidate — hard time cap so
    //      pathological grids can't freeze the refill for 2-3 seconds.
    if (bestCandidate) {
      const hasClearIfNeeded =
        !preferClear || bestCandidate.hadClear;
      if (attempt >= 15 && hasClearIfNeeded) break;
      if (attempt >= 8) break;
      if (Date.now() - searchStart >= LOOKAHEAD_TIME_BUDGET_MS) break;
    }
  }

  // Commit best candidate from lookahead exploration.
  if (useLookahead && bestCandidate) {
    recentShapeIds = [
      ...bestCandidate.batch.map((s) => s.id),
      ...recentShapeIds,
    ].slice(0, RECENT_MEMORY);
    return bestCandidate.batch.map(toInstance);
  }

  // Fallback: build a guaranteed-playable set greedily from small shapes
  const smallShapes = SHAPES.filter((s) => shapeSize(s) <= 2);
  if (grid) {
    let workingGrid = grid.map((r) => r.slice());
    const result: ShapeDef[] = [];
    for (let i = 0; i < count; i++) {
      const fitting = smallShapes.filter((s) => canFitOnGrid(s, workingGrid));
      if (fitting.length === 0) {
        result.push(smallShapes[0]);
        continue;
      }
      const pick = weightedRandom(fitting);
      outer: for (let y = 0; y < 8; y++) {
        for (let x = 0; x < 8; x++) {
          if (canPlaceAt(pick, x, y, workingGrid)) {
            workingGrid = simulatePlace(pick, x, y, workingGrid);
            break outer;
          }
        }
      }
      result.push(pick);
    }
    return result.map(toInstance);
  }

  // No grid provided — just return small shapes
  return [0, 1, 2].map(() => weightedRandom(smallShapes)).map(toInstance);
};

/** Clear the cross-batch memory — call this on game restart so each run
 *  feels like a fresh draw. */
export function resetShapeMemory() {
  recentShapeIds = [];
}

