export type ShapeMatrix = number[][];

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
  { id: 'dot',       matrix: [[1]],                                              colorIndex: 0, weight: 5 },
  { id: '1x2',       matrix: [[1], [1]],                                         colorIndex: 3, weight: 3 },
  { id: '2x1',       matrix: [[1, 1]],                                           colorIndex: 4, weight: 3 },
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
  { id: '3x3',       matrix: [[1, 1, 1], [1, 1, 1], [1, 1, 1]],                 colorIndex: 4, weight: 2.5 },

  // ── 2x3 / 3x2 rectangles (family weight 1 ÷ 2) ──
  { id: '2x3',       matrix: [[1, 1], [1, 1], [1, 1]],                           colorIndex: 5, weight: 0.5 },
  { id: '3x2',       matrix: [[1, 1, 1], [1, 1, 1]],                             colorIndex: 6, weight: 0.5 },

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
}

// ─── Cross-batch memory ───
// Tracks the shape IDs drawn in recent batches so the next batch can de-prefer
// them. Keeps block variety feeling "fresh" without being deterministic.
const RECENT_MEMORY = 6;
let recentShapeIds: string[] = [];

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
function canPlaceAt(shape: ShapeDef, x: number, y: number, grid: (string | null)[][]): boolean {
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
function canFitOnGrid(shape: ShapeDef, grid: (string | null)[][]): boolean {
  for (let y = 0; y < 8; y++) {
    for (let x = 0; x < 8; x++) {
      if (canPlaceAt(shape, x, y, grid)) return true;
    }
  }
  return false;
}

/** Place a shape and clear completed rows/columns — mirrors real game logic */
function simulatePlace(shape: ShapeDef, x: number, y: number, grid: (string | null)[][]): (string | null)[][] {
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
function canFitAll(shapes: ShapeDef[], grid: (string | null)[][]): boolean {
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

/** True if placing this shape somewhere on the grid clears at least one line. */
function canTriggerClear(shape: ShapeDef, grid: (string | null)[][]): boolean {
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
function countEmpty(grid: (string | null)[][]): number {
  let count = 0;
  for (let y = 0; y < 8; y++) {
    for (let x = 0; x < 8; x++) {
      if (grid[y][x] === null) count++;
    }
  }
  return count;
}

function toInstance(shape: ShapeDef): InstanceShape {
  return {
    ...JSON.parse(JSON.stringify(shape)),
    colorIndex: Math.floor(Math.random() * 7),
    instanceId: `shape_${globalShapeId++}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
  };
}

/**
 * Generate a set of random shapes with strict playability:
 * - ALL 3 blocks must be placeable sequentially (with line clears considered)
 * - Pool narrows based on grid fullness so tight boards get smaller pieces
 * - Variety: at least one small piece + mixed orientations when possible
 * - No-repeat within a batch (never draws the same shape id twice at once)
 * - Cross-batch memory fades recently drawn shapes' weight for fresh feel
 * - Pity boost: when `options.pity`, shapes that can resolve a line on the
 *   current grid get a ~2.6× weight nudge. Invisible to the user.
 */
export const getRandomShapes = (
  count: number = 3,
  grid?: (string | null)[][],
  options: ShapeGenOptions = {}
): InstanceShape[] => {
  const empty = grid ? countEmpty(grid) : 64;

  // Progressive difficulty: narrow pool as grid fills up
  let maxCellSize: number;
  if (empty <= 12)      maxCellSize = 3;   // very tight: tiny pieces only
  else if (empty <= 20) maxCellSize = 4;   // tight
  else if (empty <= 32) maxCellSize = 5;   // medium
  else if (empty <= 40) maxCellSize = 6;   // loose
  else                  maxCellSize = 9;   // open: big pieces (3x3 etc.) eligible

  const basePool = SHAPES.filter((s) => shapeSize(s) <= maxCellSize);

  // Compute line-clear capability ALWAYS when a grid is provided — not just
  // on pity. Capable shapes get a mild ambient boost (1.3×) that makes
  // clears feel naturally more frequent, and a strong boost (2.6×) when
  // pity kicks in to rescue a stuck player.
  let clearCapableIds: Set<string> | null = null;
  if (grid) {
    clearCapableIds = new Set();
    for (const s of basePool) {
      if (canTriggerClear(s, grid)) clearCapableIds.add(s.id);
    }
    if (clearCapableIds.size === 0) clearCapableIds = null;
  }

  const clearBoost = options.pity ? 2.6 : 1.3;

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

    return Math.max(0.05, w);
  };

  const maxAttempts = 50;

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

    // Variety: at least one small piece, ideally mixed orientations
    const orientations = new Set(selected.map(getOrientation));
    const hasSmall = selected.some((s) => shapeSize(s) <= 3);
    if (!hasSmall) continue;
    if (attempt < 20 && orientations.size < 2) continue;

    // Batch composition rule — only when the grid is busy (≥ ~40% full).
    // Prevents the unfair "three medium/large blocks at once" game-over
    // without constraining the early, open grid.
    //
    //   • At least one TRUE easy block (size ≤ 2): dot, 1x2 or 2x1.
    //     Size-3 pieces (L, T, S, Z, corner, 1x3) don't count as easy
    //     because they frequently jam in tight grids.
    //   • At most one HARD block (size ≥ 5): big L, 2x3, 3x2, 3x3.
    //     Two hard pieces in one batch on a busy grid is a near-lock.
    if (empty <= 38) {
      const easyCount = selected.filter((s) => shapeSize(s) <= 2).length;
      const hardCount = selected.filter((s) => shapeSize(s) >= 5).length;
      if (easyCount < 1) continue;
      if (hardCount > 1) continue;
    }

    // Playability: ALL blocks must be placeable in some order (with line clears)
    if (grid && !canFitAll(selected, grid)) continue;

    // Commit this draw to recent memory so the next batch prefers variety.
    recentShapeIds = [
      ...selected.map((s) => s.id),
      ...recentShapeIds,
    ].slice(0, RECENT_MEMORY);

    return selected.map(toInstance);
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

