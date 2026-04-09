export type ShapeMatrix = number[][];

export interface ShapeDef {
  id: string;
  matrix: ShapeMatrix;
  colorIndex: number;
  /** Weight: higher = more likely to appear. Small shapes get higher weight. */
  weight: number;
}

// ─── All shapes ───
export const SHAPES: ShapeDef[] = [
  // ── Singles & tiny ──
  { id: 'dot',       matrix: [[1]],                                              colorIndex: 0, weight: 5 },
  { id: '1x2',       matrix: [[1], [1]],                                         colorIndex: 3, weight: 4 },
  { id: '2x1',       matrix: [[1, 1]],                                           colorIndex: 4, weight: 4 },
  { id: '1x3',       matrix: [[1], [1], [1]],                                    colorIndex: 5, weight: 3 },
  { id: '3x1',       matrix: [[1, 1, 1]],                                        colorIndex: 6, weight: 3 },

  // ── 2x2 square ──
  { id: '2x2',       matrix: [[1, 1], [1, 1]],                                   colorIndex: 1, weight: 3 },

  // ── Lines ──
  { id: '1x4',       matrix: [[1], [1], [1], [1]],                               colorIndex: 0, weight: 2 },
  { id: '4x1',       matrix: [[1, 1, 1, 1]],                                     colorIndex: 1, weight: 2 },
  { id: '1x5',       matrix: [[1], [1], [1], [1], [1]],                          colorIndex: 2, weight: 1 },
  { id: '5x1',       matrix: [[1, 1, 1, 1, 1]],                                  colorIndex: 3, weight: 1 },

  // ── Small L shapes (all 4 rotations) ──
  { id: 'L-2-r0',    matrix: [[1, 0], [1, 1]],                                   colorIndex: 2, weight: 3 },
  { id: 'L-2-r1',    matrix: [[1, 1], [1, 0]],                                   colorIndex: 3, weight: 3 },
  { id: 'L-2-r2',    matrix: [[1, 1], [0, 1]],                                   colorIndex: 4, weight: 3 },
  { id: 'L-2-r3',    matrix: [[0, 1], [1, 1]],                                   colorIndex: 5, weight: 3 },

  // ── Large L shapes (all 4 rotations) ──
  { id: 'L-3-r0',    matrix: [[1, 0, 0], [1, 0, 0], [1, 1, 1]],                 colorIndex: 6, weight: 1 },
  { id: 'L-3-r1',    matrix: [[1, 1, 1], [1, 0, 0], [1, 0, 0]],                 colorIndex: 0, weight: 1 },
  { id: 'L-3-r2',    matrix: [[1, 1, 1], [0, 0, 1], [0, 0, 1]],                 colorIndex: 1, weight: 1 },
  { id: 'L-3-r3',    matrix: [[0, 0, 1], [0, 0, 1], [1, 1, 1]],                 colorIndex: 2, weight: 1 },

  // ── T shapes (all 4 rotations) ──
  { id: 'T-r0',      matrix: [[1, 1, 1], [0, 1, 0]],                            colorIndex: 3, weight: 2 },
  { id: 'T-r1',      matrix: [[0, 1, 0], [1, 1, 1]],                            colorIndex: 4, weight: 2 },
  { id: 'T-r2',      matrix: [[1, 0], [1, 1], [1, 0]],                          colorIndex: 5, weight: 2 },
  { id: 'T-r3',      matrix: [[0, 1], [1, 1], [0, 1]],                          colorIndex: 6, weight: 2 },

  // ── S shapes (2 rotations) ──
  { id: 'S-r0',      matrix: [[0, 1, 1], [1, 1, 0]],                            colorIndex: 0, weight: 2 },
  { id: 'S-r1',      matrix: [[1, 0], [1, 1], [0, 1]],                          colorIndex: 1, weight: 2 },

  // ── Z shapes (2 rotations) ──
  { id: 'Z-r0',      matrix: [[1, 1, 0], [0, 1, 1]],                            colorIndex: 2, weight: 2 },
  { id: 'Z-r1',      matrix: [[0, 1], [1, 1], [1, 0]],                          colorIndex: 3, weight: 2 },

  // ── 3x3 square (rare!) ──
  { id: '3x3',       matrix: [[1, 1, 1], [1, 1, 1], [1, 1, 1]],                 colorIndex: 4, weight: 0.5 },

  // ── 2x3 / 3x2 rectangles ──
  { id: '2x3',       matrix: [[1, 1], [1, 1], [1, 1]],                           colorIndex: 5, weight: 1 },
  { id: '3x2',       matrix: [[1, 1, 1], [1, 1, 1]],                             colorIndex: 6, weight: 1 },

  // ── Plus / cross ──
  { id: 'plus',      matrix: [[0, 1, 0], [1, 1, 1], [0, 1, 0]],                 colorIndex: 0, weight: 1 },

  // ── Corner 3-cell ──
  { id: 'corner-r0', matrix: [[1, 1], [1, 0]],                                   colorIndex: 1, weight: 3 },
  { id: 'corner-r1', matrix: [[1, 1], [0, 1]],                                   colorIndex: 2, weight: 3 },
  { id: 'corner-r2', matrix: [[0, 1], [1, 1]],                                   colorIndex: 3, weight: 3 },
  { id: 'corner-r3', matrix: [[1, 0], [1, 1]],                                   colorIndex: 4, weight: 3 },
];

let globalShapeId = 0;

export interface InstanceShape extends ShapeDef {
  instanceId: string;
}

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

/** Check if a shape can be placed anywhere on the grid */
function canFitOnGrid(shape: ShapeDef, grid: (string | null)[][]): boolean {
  for (let y = 0; y < 8; y++) {
    for (let x = 0; x < 8; x++) {
      let fits = true;
      for (let sy = 0; sy < shape.matrix.length && fits; sy++) {
        for (let sx = 0; sx < shape.matrix[sy].length && fits; sx++) {
          if (shape.matrix[sy][sx]) {
            const bx = x + sx;
            const by = y + sy;
            if (bx >= 8 || by >= 8 || grid[by][bx] !== null) {
              fits = false;
            }
          }
        }
      }
      if (fits) return true;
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
 * Generate a set of random shapes with guaranteed variety AND playability:
 * - At least one small piece (≤ 3 cells)
 * - Not all same orientation
 * - If grid is provided: at least 1 block must be placeable
 * - If grid is very full: only small blocks are generated
 */
export const getRandomShapes = (count: number = 3, grid?: (string | null)[][]): InstanceShape[] => {
  // If grid is very full, only offer small shapes
  const isTight = grid ? countEmpty(grid) <= 12 : false;
  const pool = isTight
    ? SHAPES.filter(s => shapeSize(s) <= 3)
    : SHAPES;

  const maxAttempts = 30;

  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    const selected: ShapeDef[] = [];
    for (let i = 0; i < count; i++) {
      selected.push(weightedRandom(pool));
    }

    // Validate variety
    const orientations = new Set(selected.map(getOrientation));
    const hasSmall = selected.some(s => shapeSize(s) <= 3);
    if (orientations.size < 2 && !hasSmall) continue;

    // Validate playability: at least 1 block must fit on the grid
    if (grid) {
      const anyFits = selected.some(s => canFitOnGrid(s, grid));
      if (!anyFits) continue;
    }

    return selected.map(toInstance);
  }

  // Fallback: force small + playable blocks
  const smallShapes = SHAPES.filter(s => shapeSize(s) <= 2);
  const mediumShapes = SHAPES.filter(s => shapeSize(s) >= 3 && shapeSize(s) <= 4);

  // If we have a grid, pick blocks that actually fit
  if (grid) {
    const fittingSmall = smallShapes.filter(s => canFitOnGrid(s, grid));
    const fittingMedium = mediumShapes.filter(s => canFitOnGrid(s, grid));
    const fittingAny = SHAPES.filter(s => canFitOnGrid(s, grid));

    if (fittingAny.length > 0) {
      const result: ShapeDef[] = [];
      const pickFrom = (arr: ShapeDef[]) => arr.length > 0 ? weightedRandom(arr) : weightedRandom(fittingAny);
      result.push(pickFrom(fittingSmall));
      result.push(pickFrom(fittingMedium));
      result.push(pickFrom(fittingAny));
      return result.map(toInstance);
    }
  }

  // Absolute fallback (grid is nearly empty or no grid provided)
  return [
    weightedRandom(smallShapes),
    weightedRandom(mediumShapes.length > 0 ? mediumShapes : smallShapes),
    weightedRandom(pool),
  ].map(toInstance);
};

