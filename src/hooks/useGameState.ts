import { useState, useCallback, useEffect, useRef } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { GridState } from '../components/Board';
import { InstanceShape, getRandomShapes, resetShapeMemory } from '../constants/shapes';
import { THEME } from '../constants/theme';
import { soundManager } from '../utils/SoundManager';
import { randomPraise, randomPerfect, PraiseTier } from '../constants/praise';
import { getLang } from '../i18n';

export interface ClearedCell {
  row: number;
  col: number;
  color: string;
}

export interface ScorePopup {
  id: string;
  text: string;
  x: number;
  y: number;
  tier: PraiseTier;
}

export interface UseGameStateOptions {
  /** Fires when a theme rotation is earned — either by a perfect clear
   *  (rare, celebratory) or by crossing a cumulative-line-clear milestone
   *  (the reliable trigger that keeps the feature visible). */
  onThemeMilestone?: () => void;
}

// Storage key is versioned — bumping it invalidates legacy high scores
// when the scoring formula changes, so players don't stare at a
// permanently-unreachable best from a prior balance.
const HIGH_SCORE_KEY = '@block_puzzle_high_score_v2';

// Per-line escalating bonus (1st, 2nd, 3rd, 4th+). Multiplied by combo.
const LINE_BONUSES = [10, 25, 45, 70];

// After this many consecutive non-clearing placements the hook asks the
// shape generator for a pity boost on the next refill.
const PITY_THRESHOLD = 5;

// Grid fill threshold (filled cells out of 64) at which pity fires
// immediately — the player is on the edge of losing, any hand-holding
// we can offer is cheaper than the game ending on a bad draw.
const CRITICAL_FILLED_CELLS = 48; // 75% of the 8×8 grid

// Cumulative line clears per theme rotation. Pairs with the (rare) perfect
// clear trigger so the theme-change feature is actually reachable in a
// typical run rather than a once-in-50-games easter egg.
const LINES_PER_THEME = 20;

export const useGameState = (options: UseGameStateOptions = {}) => {
  const onThemeMilestoneRef = useRef(options.onThemeMilestone);
  onThemeMilestoneRef.current = options.onThemeMilestone;
  const [grid, setGrid] = useState<GridState[][]>(
    Array(8).fill(null).map(() => Array(8).fill(null))
  );
  const [score, setScore] = useState(0);
  const [bestScore, setBestScore] = useState(0);
  const [blocks, setBlocks] = useState<(InstanceShape | null)[]>(getRandomShapes(3));
  const [isGameOver, setIsGameOver] = useState(false);

  // Cells that were JUST cleared — Board will show an animated overlay for these
  const [justCleared, setJustCleared] = useState<ClearedCell[]>([]);

  // Combo tracking — consecutive moves that clear lines
  const [combo, setCombo] = useState(0);
  const comboRef = useRef(0);

  // Pity tracking — number of placements since the last line clear.
  // When this exceeds PITY_THRESHOLD the next shape refill gets a gentle
  // nudge toward line-clearing pieces. Resets on any clear.
  const movesSinceClearRef = useRef(0);

  // Cumulative line clears this run. Crosses a multiple of LINES_PER_THEME
  // → theme rotates. Reset only on restart (not on revive — momentum
  // should survive a second chance).
  const totalLinesClearedRef = useRef(0);

  // Animated score popups
  const [scorePopups, setScorePopups] = useState<ScorePopup[]>([]);

  const gridRef = useRef(grid);
  gridRef.current = grid;

  const bestScoreRef = useRef(bestScore);
  bestScoreRef.current = bestScore;

  // Tracks whether the stored high score has been read yet.
  // Without this, if the user scores points BEFORE AsyncStorage resolves,
  // we would overwrite a legitimate saved high score with a lower value.
  const highScoreLoadedRef = useRef(false);

  // Load high score on mount
  useEffect(() => {
    AsyncStorage.getItem(HIGH_SCORE_KEY).then((val) => {
      if (val) {
        const parsed = parseInt(val, 10);
        if (!isNaN(parsed)) {
          setBestScore(parsed);
          bestScoreRef.current = parsed;
        }
      }
      highScoreLoadedRef.current = true;
    });
  }, []);

  // Update best score reactively — guarded against write-before-load
  useEffect(() => {
    if (!highScoreLoadedRef.current) return;
    if (score > bestScoreRef.current && score > 0) {
      setBestScore(score);
      bestScoreRef.current = score;
      AsyncStorage.setItem(HIGH_SCORE_KEY, score.toString());
    }
  }, [score]);

  // Play game over sound
  useEffect(() => {
    if (isGameOver) {
      soundManager.play('gameOver');
    }
  }, [isGameOver]);

  const pushPopup = useCallback((text: string, cx: number, cy: number, tier: PraiseTier, ttl = 900) => {
    const popup: ScorePopup = {
      id: `popup_${Date.now()}_${Math.random()}`,
      text,
      x: cx,
      y: cy,
      tier,
    };
    setScorePopups((prev) => [...prev, popup]);
    setTimeout(() => {
      setScorePopups((prev) => prev.filter((p) => p.id !== popup.id));
    }, ttl);
  }, []);

  const checkPlacementValid = useCallback(
    (shape: InstanceShape, startX: number, startY: number, currentGrid: GridState[][]) => {
      for (let y = 0; y < shape.matrix.length; y++) {
        for (let x = 0; x < shape.matrix[y].length; x++) {
          if (shape.matrix[y][x]) {
            const boardX = startX + x;
            const boardY = startY + y;
            if (boardX < 0 || boardX >= 8 || boardY < 0 || boardY >= 8) return false;
            if (currentGrid[boardY][boardX] !== null) return false;
          }
        }
      }
      return true;
    },
    []
  );

  const placeBlock = useCallback(
    (shape: InstanceShape, startX: number, startY: number): boolean => {
      const currentGrid = gridRef.current;
      if (!checkPlacementValid(shape, startX, startY, currentGrid)) return false;

      // 1) Place the block into a new grid copy
      const newGrid = currentGrid.map((row) => [...row]);
      for (let y = 0; y < shape.matrix.length; y++) {
        for (let x = 0; x < shape.matrix[y].length; x++) {
          if (shape.matrix[y][x]) {
            newGrid[startY + y][startX + x] = THEME.jellyColors[shape.colorIndex];
          }
        }
      }

      // 2) Find full rows / columns
      const rowsToClear: number[] = [];
      const colsToClear: number[] = [];
      for (let y = 0; y < 8; y++) {
        if (newGrid[y].every((c) => c !== null)) rowsToClear.push(y);
      }
      for (let x = 0; x < 8; x++) {
        let full = true;
        for (let y = 0; y < 8; y++) {
          if (newGrid[y][x] === null) { full = false; break; }
        }
        if (full) colsToClear.push(x);
      }

      // 3) Score — 1 point per placed cell, with escalating line bonuses × combo
      const placed = shape.matrix.flat().filter((v) => v === 1).length;
      const lines = rowsToClear.length + colsToClear.length;

      // 1:1 — 4-cell square gives 4 points, 5-cell line gives 5, etc.
      const placeScore = placed;

      if (lines > 0) {
        const newCombo = comboRef.current + 1;
        comboRef.current = newCombo;
        setCombo(newCombo);
        movesSinceClearRef.current = 0;

        const multiplier = Math.min(newCombo, 5);

        // Escalating: 1 line = 10, 2 = 35, 3 = 80, 4 = 150, 5+ adds 70 each.
        // Multi-line clears in a single move get disproportionately rewarded.
        let lineBonus = 0;
        for (let i = 0; i < lines; i++) {
          lineBonus += LINE_BONUSES[Math.min(i, LINE_BONUSES.length - 1)];
        }
        lineBonus *= multiplier;

        setScore((s) => s + placeScore + lineBonus);

        if (newCombo > 1) {
          soundManager.play('combo');
        } else {
          soundManager.play('clear');
        }

      } else {
        setScore((s) => s + placeScore);
        comboRef.current = 0;
        setCombo(0);
        movesSinceClearRef.current += 1;

        soundManager.play('place');
      }

      // 4) Collect cells to clear WITH their colors, then IMMEDIATELY clear the grid
      if (lines > 0) {
        const cleared: ClearedCell[] = [];
        const seen = new Set<string>();
        rowsToClear.forEach((r) => {
          for (let c = 0; c < 8; c++) {
            const k = `${r},${c}`;
            if (!seen.has(k)) { seen.add(k); cleared.push({ row: r, col: c, color: newGrid[r][c]! }); }
          }
        });
        colsToClear.forEach((c) => {
          for (let r = 0; r < 8; r++) {
            const k = `${r},${c}`;
            if (!seen.has(k)) { seen.add(k); cleared.push({ row: r, col: c, color: newGrid[r][c]! }); }
          }
        });

        // Clear the grid NOW (no delay)
        cleared.forEach(({ row, col }) => { newGrid[row][col] = null; });
        setGrid(newGrid);

        // Visual overlay for animation (matches Board's 200ms anim)
        setJustCleared(cleared);
        setTimeout(() => setJustCleared([]), 230);

        // Praise popup — positioned at centroid of cleared cells
        const newCombo = comboRef.current;
        const lang = getLang();
        const cx = cleared.reduce((s, c) => s + c.col, 0) / cleared.length;
        const cy = cleared.reduce((s, c) => s + c.row, 0) / cleared.length;

        // Update cumulative line counter and check if we just crossed a
        // theme-milestone boundary (multiple of LINES_PER_THEME).
        const prevTotal = totalLinesClearedRef.current;
        totalLinesClearedRef.current = prevTotal + lines;
        const hitMilestone =
          Math.floor(totalLinesClearedRef.current / LINES_PER_THEME) >
          Math.floor(prevTotal / LINES_PER_THEME);

        // Perfect clear detection (board fully empty after this clear)
        const isPerfectClear = newGrid.flat().filter((c) => c !== null).length === 0;

        // Theme rotation fires on EITHER trigger. De-duped so overlapping
        // events (perfect clear that also crosses a milestone) animate once.
        if (isPerfectClear || hitMilestone) {
          onThemeMilestoneRef.current?.();
        }

        if (isPerfectClear) {
          // Delay slightly so the perfect word doesn't collide with clear flash
          setTimeout(() => {
            pushPopup(randomPerfect(lang), 3.5, 3.5, 'perfect', 1400);
          }, 180);
        } else {
          const { text, tier } = randomPraise(newCombo, lang);
          pushPopup(text, cx, cy, tier);
        }
      } else {
        setGrid(newGrid);
      }

      // 5) Remove used block from its slot; refill when all 3 are null
      setBlocks((prev) => {
        const newBlocks = prev.map((b) => (b && b.instanceId === shape.instanceId ? null : b));
        if (newBlocks.every((b) => b === null)) {
          // Generate new blocks that are playable on the current grid.
          // Pity fires on either of two triggers:
          //   (1) reactive — player hasn't cleared for PITY_THRESHOLD moves
          //   (2) pre-emptive — grid is past the critical fill mark and the
          //       player is in serious danger of losing on the next draw.
          const filled = 64 - newGrid.flat().filter((c) => c === null).length;
          const pity =
            movesSinceClearRef.current >= PITY_THRESHOLD ||
            filled >= CRITICAL_FILLED_CELLS;
          return getRandomShapes(3, newGrid, { pity });
        }
        return newBlocks;
      });

      return true;
    },
    [checkPlacementValid, pushPopup]
  );

  // Game-over
  const checkGameOver = useCallback(
    (g: GridState[][], b: (InstanceShape | null)[]) => {
      const active = b.filter((x): x is InstanceShape => x !== null);
      if (active.length === 0) return false;
      for (const block of active) {
        for (let y = 0; y < 8; y++) {
          for (let x = 0; x < 8; x++) {
            if (checkPlacementValid(block, x, y, g)) return false;
          }
        }
      }
      return true;
    },
    [checkPlacementValid]
  );

  useEffect(() => {
    if (justCleared.length === 0) {
      const raf = requestAnimationFrame(() => {
        setIsGameOver(checkGameOver(grid, blocks));
      });
      return () => cancelAnimationFrame(raf);
    }
  }, [grid, blocks, justCleared, checkGameOver]);

  const restart = useCallback(() => {
    resetShapeMemory();
    setGrid(Array(8).fill(null).map(() => Array(8).fill(null)));
    setScore(0);
    setBlocks(getRandomShapes(3) as (InstanceShape | null)[]);
    setIsGameOver(false);
    setJustCleared([]);
    setCombo(0);
    comboRef.current = 0;
    movesSinceClearRef.current = 0;
    totalLinesClearedRef.current = 0;
    setScorePopups([]);
  }, []);

  /** Revive: clear the bottom 3 rows + regenerate fitting blocks.
   *  Called after the user watches a rewarded ad. */
  const revive = useCallback(() => {
    const current = gridRef.current;
    const cleared: ClearedCell[] = [];
    const newGrid = current.map((row, y) =>
      row.map((cell, x) => {
        if (y >= 5 && cell !== null) {
          cleared.push({ row: y, col: x, color: cell });
          return null;
        }
        return cell;
      })
    );

    setGrid(newGrid);
    if (cleared.length > 0) {
      setJustCleared(cleared);
      setTimeout(() => setJustCleared([]), 230);
    }
    // Revive resets momentum — fresh blocks, pity counter goes back to 0
    // so the player gets a clean slate rather than an instant boost.
    setBlocks(getRandomShapes(3, newGrid) as (InstanceShape | null)[]);
    setIsGameOver(false);
    setCombo(0);
    comboRef.current = 0;
    movesSinceClearRef.current = 0;
    soundManager.play('clear');
  }, []);

  return {
    grid, score, bestScore, blocks, isGameOver, justCleared,
    combo, scorePopups,
    checkPlacementValid, placeBlock, restart, revive,
  };
};
