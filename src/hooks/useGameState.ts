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
const HIGH_SCORE_KEY = '@block_puzzle_high_score_v3';

// Per-line escalating bonus (1st, 2nd, 3rd, 4th+). Multiplied by combo.
const LINE_BONUSES = [30, 80, 150, 250];

// After this many consecutive non-clearing placements the hook asks the
// shape generator for a pity boost on the next refill.
const PITY_THRESHOLD = 3;

// Grid fill threshold (filled cells out of 64) at which pity fires
// immediately — the player is on the edge of losing, any hand-holding
// we can offer is cheaper than the game ending on a bad draw.
const CRITICAL_FILLED_CELLS = 42; // ~66% of the 8×8 grid

// Score interval per theme rotation. Pairs with the (rare) perfect-clear
// trigger so the theme-change feature is actually reachable in a typical
// run. At the current scoring pace ~1500 lands roughly every 4–6 minutes
// of casual play; tune this to taste.
const SCORE_PER_THEME = 1500;

// Warm-up window: before the player has cleared this many lines, the shape
// generator biases toward line-building pieces (3x3 excluded entirely).
// Purpose is onboarding momentum — the first few clears should feel quick
// so the player hooks in. Auto-ends the moment they cross the threshold.
const WARMUP_CLEARS = 5;

export const useGameState = (options: UseGameStateOptions = {}) => {
  const onThemeMilestoneRef = useRef(options.onThemeMilestone);
  onThemeMilestoneRef.current = options.onThemeMilestone;
  const [grid, setGrid] = useState<GridState[][]>(
    Array(8).fill(null).map(() => Array(8).fill(null))
  );
  const [score, setScore] = useState(0);
  const [bestScore, setBestScore] = useState(0);
  const [blocks, setBlocks] = useState<(InstanceShape | null)[]>(
    getRandomShapes(3, undefined, { warmup: true })
  );
  const [isGameOver, setIsGameOver] = useState(false);

  // Cells that were JUST cleared — Board will show an animated overlay for these
  const [justCleared, setJustCleared] = useState<ClearedCell[]>([]);

  // Cells that were JUST placed (without triggering a clear) — Board pops them
  // with a brief spring for tactile "this landed" feedback. Skipped on clears
  // because the clear burst already carries all the impact.
  const [justPlaced, setJustPlaced] = useState<ClearedCell[]>([]);

  // Timeout handles for the visual overlay clearers. Rapid play fires these
  // faster than 230–260 ms, so each new placement/clear must cancel the
  // pending "wipe" from the previous event — otherwise the new bounce gets
  // erased prematurely and React burns re-renders on stale no-ops.
  const justPlacedTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const justClearedTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Micro-debounce for placeBlock. A real finger can't fire two drag-drops
  // within 30 ms, but touch events can sometimes double-fire on glitchy
  // devices. This guard keeps the hot path from running twice per frame.
  const lastPlaceTimeRef = useRef(0);

  // Combo tracking — consecutive moves that clear lines
  const [combo, setCombo] = useState(0);
  const comboRef = useRef(0);

  // Pity tracking — number of placements since the last line clear.
  // When this exceeds PITY_THRESHOLD the next shape refill gets a gentle
  // nudge toward line-clearing pieces. Resets on any clear.
  const movesSinceClearRef = useRef(0);

  // Cumulative line clears this run — used by the warm-up bias in the shape
  // generator. Theme rotation is now score-driven (see SCORE_PER_THEME); this
  // counter no longer feeds milestones. Reset only on restart.
  const totalLinesClearedRef = useRef(0);

  // Animated score popups
  const [scorePopups, setScorePopups] = useState<ScorePopup[]>([]);

  const gridRef = useRef(grid);
  gridRef.current = grid;

  const bestScoreRef = useRef(bestScore);
  bestScoreRef.current = bestScore;

  // Mirrors `score` synchronously so placeBlock can compute the score before
  // and after this turn's gain in one pass — needed for the score-crossing
  // milestone check (theme rotation).
  const scoreRef = useRef(score);
  scoreRef.current = score;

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
    // Cap the active popup stack at MAX_POPUPS. Rapid combos otherwise
    // queue 10+ animated views on top of each other, each with its own
    // Animated.Values + mount cost. Oldest is dropped silently.
    const MAX_POPUPS = 5;
    setScorePopups((prev) => {
      const next = prev.concat(popup);
      return next.length > MAX_POPUPS ? next.slice(next.length - MAX_POPUPS) : next;
    });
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
      // Micro-debounce: reject repeat calls within 30 ms. Protects against
      // touch-event double-fires without being noticeable to real users.
      const now = Date.now();
      if (now - lastPlaceTimeRef.current < 30) return false;
      lastPlaceTimeRef.current = now;

      const currentGrid = gridRef.current;
      if (!checkPlacementValid(shape, startX, startY, currentGrid)) return false;

      // 1) Place the block into a new grid copy. Store the color INDEX so
      // the board retints cleanly on theme swaps (render resolves via THEME).
      const newGrid = currentGrid.map((row) => [...row]);
      for (let y = 0; y < shape.matrix.length; y++) {
        for (let x = 0; x < shape.matrix[y].length; x++) {
          if (shape.matrix[y][x]) {
            newGrid[startY + y][startX + x] = shape.colorIndex;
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

      // 3) Score — 2 points per placed cell, with escalating line bonuses × combo
      const placed = shape.matrix.flat().filter((v) => v === 1).length;
      const lines = rowsToClear.length + colsToClear.length;

      // 2 points per cell — a 4-cell square gives 8, a 5-cell line gives 10.
      // Beefier base feel keeps the score climbing visibly even between clears.
      const placeScore = placed * 2;
      const prevScore = scoreRef.current;

      if (lines > 0) {
        const newCombo = comboRef.current + 1;
        comboRef.current = newCombo;
        setCombo(newCombo);
        movesSinceClearRef.current = 0;

        const multiplier = Math.min(newCombo, 8);

        // Escalating: 1 line = 30, 2 = 110, 3 = 260, 4 = 510, 5+ adds 250 each.
        // Multi-line clears in a single move get disproportionately rewarded.
        let lineBonus = 0;
        for (let i = 0; i < lines; i++) {
          lineBonus += LINE_BONUSES[Math.min(i, LINE_BONUSES.length - 1)];
        }
        lineBonus *= multiplier;

        const newScore = prevScore + placeScore + lineBonus;
        scoreRef.current = newScore;
        setScore(newScore);

        if (newCombo > 1) {
          soundManager.play('combo');
        } else {
          soundManager.play('clear');
        }

      } else {
        const newScore = prevScore + placeScore;
        scoreRef.current = newScore;
        setScore(newScore);
        comboRef.current = 0;
        setCombo(0);
        movesSinceClearRef.current += 1;

        soundManager.play('place');
      }

      // Score-crossing milestone — theme rotates each time the score crosses
      // a multiple of SCORE_PER_THEME. Computed once here so both the clear
      // and no-clear branches below can fire the rotation off the same value.
      const scoreMilestone =
        Math.floor(scoreRef.current / SCORE_PER_THEME) >
        Math.floor(prevScore / SCORE_PER_THEME);

      // 4) Collect cells to clear WITH their colors, then IMMEDIATELY clear the grid.
      // ClearedCell.color is resolved NOW (string) — the clear animation is
      // transient and should stay visually stable even if the theme rotates
      // immediately after (e.g. milestone triggered by this same clear).
      if (lines > 0) {
        const cleared: ClearedCell[] = [];
        const seen = new Set<string>();
        const resolveColor = (idx: number) => THEME.jellyColors[idx];
        rowsToClear.forEach((r) => {
          for (let c = 0; c < 8; c++) {
            const k = `${r},${c}`;
            if (!seen.has(k)) { seen.add(k); cleared.push({ row: r, col: c, color: resolveColor(newGrid[r][c]!) }); }
          }
        });
        colsToClear.forEach((c) => {
          for (let r = 0; r < 8; r++) {
            const k = `${r},${c}`;
            if (!seen.has(k)) { seen.add(k); cleared.push({ row: r, col: c, color: resolveColor(newGrid[r][c]!) }); }
          }
        });

        // Clear the grid NOW (no delay)
        cleared.forEach(({ row, col }) => { newGrid[row][col] = null; });
        setGrid(newGrid);

        // Visual overlay for animation (matches Board's clear anim).
        // Cancel any pending wipe from a previous clear so rapid combos
        // don't erase the new overlay before it finishes animating.
        if (justClearedTimeoutRef.current) clearTimeout(justClearedTimeoutRef.current);
        setJustCleared(cleared);
        justClearedTimeoutRef.current = setTimeout(() => {
          setJustCleared([]);
          justClearedTimeoutRef.current = null;
        }, 180);

        // Praise popup — positioned at centroid of cleared cells
        const newCombo = comboRef.current;
        const lang = getLang();
        const cx = cleared.reduce((s, c) => s + c.col, 0) / cleared.length;
        const cy = cleared.reduce((s, c) => s + c.row, 0) / cleared.length;

        // Cumulative line counter still tracked for the warm-up bias; no
        // longer feeds theme milestones (those are score-driven now).
        totalLinesClearedRef.current += lines;

        // Perfect clear detection (board fully empty after this clear)
        const isPerfectClear = newGrid.flat().filter((c) => c !== null).length === 0;

        // Theme rotation fires on EITHER trigger. De-duped so overlapping
        // events (perfect clear that also crosses a score milestone in the
        // same move) animate once.
        if (isPerfectClear || scoreMilestone) {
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

        // Score milestone can also be crossed by a non-clear placement
        // (placeScore alone tipping over a SCORE_PER_THEME boundary).
        if (scoreMilestone) {
          onThemeMilestoneRef.current?.();
        }

        // Tactile feedback on no-clear placements: bounce the placed cells +
        // show a tiny "+N" score indicator above them. On clears we skip
        // both — the clear burst already carries all the impact.
        const placedCells: ClearedCell[] = [];
        let cx = 0;
        let cy = 0;
        const placedColor = THEME.jellyColors[shape.colorIndex];
        for (let y = 0; y < shape.matrix.length; y++) {
          for (let x = 0; x < shape.matrix[y].length; x++) {
            if (shape.matrix[y][x]) {
              const row = startY + y;
              const col = startX + x;
              placedCells.push({ row, col, color: placedColor });
              cx += col;
              cy += row;
            }
          }
        }
        cx /= placedCells.length;
        cy /= placedCells.length;

        // Cancel any pending wipe from a previous placement so rapid-tap
        // players don't see the bounce disappear mid-animation.
        if (justPlacedTimeoutRef.current) clearTimeout(justPlacedTimeoutRef.current);
        setJustPlaced(placedCells);
        justPlacedTimeoutRef.current = setTimeout(() => {
          setJustPlaced([]);
          justPlacedTimeoutRef.current = null;
        }, 200);

        pushPopup(`+${placeScore}`, cx, cy, 'place', 650);
      }

      // 5) Remove used block from its slot; refill when all 3 are null.
      //
      // Refill is DEFERRED — running the shape generator synchronously during
      // a clear would jam the animation (100-200ms of JS work right when the
      // UI thread needs to render the burst). On clears we wait ~120ms so the
      // peak of the clear/flash/shake is past before generation kicks in; on
      // no-clear placements a zero-delay schedule still yields the frame back
      // to React so the placement renders before the heavy work.
      setBlocks((prev) => {
        const newBlocks = prev.map((b) => (b && b.instanceId === shape.instanceId ? null : b));
        if (newBlocks.every((b) => b === null)) {
          const filled = 64 - newGrid.flat().filter((c) => c === null).length;
          const pity =
            movesSinceClearRef.current >= PITY_THRESHOLD ||
            filled >= CRITICAL_FILLED_CELLS;
          const warmup = totalLinesClearedRef.current < WARMUP_CLEARS;
          const delay = lines > 0 ? 120 : 0;
          setTimeout(() => {
            setBlocks(getRandomShapes(3, newGrid, { pity, warmup }) as (InstanceShape | null)[]);
          }, delay);
          return newBlocks; // tray briefly empty while we defer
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
    scoreRef.current = 0;
    setBlocks(getRandomShapes(3, undefined, { warmup: true }) as (InstanceShape | null)[]);
    setIsGameOver(false);
    // Cancel any pending overlay wipes from the previous run so a fresh
    // game doesn't inherit a ghost timeout that fires mid-first-move.
    if (justClearedTimeoutRef.current) { clearTimeout(justClearedTimeoutRef.current); justClearedTimeoutRef.current = null; }
    if (justPlacedTimeoutRef.current)  { clearTimeout(justPlacedTimeoutRef.current);  justPlacedTimeoutRef.current  = null; }
    setJustCleared([]);
    setJustPlaced([]);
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
          cleared.push({ row: y, col: x, color: THEME.jellyColors[cell] });
          return null;
        }
        return cell;
      })
    );

    setGrid(newGrid);
    if (cleared.length > 0) {
      if (justClearedTimeoutRef.current) clearTimeout(justClearedTimeoutRef.current);
      setJustCleared(cleared);
      justClearedTimeoutRef.current = setTimeout(() => {
        setJustCleared([]);
        justClearedTimeoutRef.current = null;
      }, 230);
    }
    // Revive resets momentum — fresh blocks, pity counter goes back to 0
    // so the player gets a clean slate rather than an instant boost.
    // Warm-up still honors the cumulative clear count (revive doesn't reset
    // it), so an early revive keeps the onboarding boost, a late one doesn't.
    const warmup = totalLinesClearedRef.current < WARMUP_CLEARS;
    setBlocks(getRandomShapes(3, newGrid, { warmup }) as (InstanceShape | null)[]);
    setIsGameOver(false);
    setCombo(0);
    comboRef.current = 0;
    movesSinceClearRef.current = 0;
    soundManager.play('clear');
  }, []);

  return {
    grid, score, bestScore, blocks, isGameOver, justCleared, justPlaced,
    combo, scorePopups,
    checkPlacementValid, placeBlock, restart, revive,
  };
};
