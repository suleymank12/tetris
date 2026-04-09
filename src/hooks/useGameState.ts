import { useState, useCallback, useEffect, useRef } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { GridState } from '../components/Board';
import { InstanceShape, getRandomShapes, SHAPES } from '../constants/shapes';
import { THEME } from '../constants/theme';
import { soundManager } from '../utils/SoundManager';
import * as Haptics from 'expo-haptics';

// Global haptic toggle (controlled from App settings)
export let hapticEnabled = true;
export function setHapticEnabled(val: boolean) { hapticEnabled = val; }

function haptic(style: Haptics.ImpactFeedbackStyle) {
  if (hapticEnabled) Haptics.impactAsync(style);
}
function hapticNotify(type: Haptics.NotificationFeedbackType) {
  if (hapticEnabled) Haptics.notificationAsync(type);
}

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
}

const HIGH_SCORE_KEY = '@block_puzzle_high_score';

export const useGameState = () => {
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

  // Animated score popups
  const [scorePopups, setScorePopups] = useState<ScorePopup[]>([]);

  const gridRef = useRef(grid);
  gridRef.current = grid;

  const bestScoreRef = useRef(bestScore);
  bestScoreRef.current = bestScore;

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
    });
  }, []);

  // Update best score reactively (backup — main save is in placeBlock)
  useEffect(() => {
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
      hapticNotify(Haptics.NotificationFeedbackType.Error);
    }
  }, [isGameOver]);

  const addScorePopup = useCallback((text: string, row: number, col: number) => {
    const popup: ScorePopup = {
      id: `popup_${Date.now()}_${Math.random()}`,
      text,
      x: col,
      y: row,
    };
    setScorePopups((prev) => [...prev, popup]);
    setTimeout(() => {
      setScorePopups((prev) => prev.filter((p) => p.id !== popup.id));
    }, 1200);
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

      // 3) Score — with combo multiplier + sounds
      const placed = shape.matrix.flat().filter((v) => v === 1).length;
      const lines = rowsToClear.length + colsToClear.length;

      if (lines > 0) {
        const newCombo = comboRef.current + 1;
        comboRef.current = newCombo;
        setCombo(newCombo);

        const multiplier = Math.min(newCombo, 5);
        const lineScore = lines * 100 * multiplier;
        const totalScore = placed * 10 + lineScore;
        setScore((s) => s + totalScore);

        // Sound + haptic: combo or clear
        if (newCombo > 1) {
          soundManager.play('combo');
          haptic(Haptics.ImpactFeedbackStyle.Heavy);
        } else {
          soundManager.play('clear');
          haptic(Haptics.ImpactFeedbackStyle.Medium);
        }

        // Score popup at center of cleared area
        const centerRow = rowsToClear.length > 0
          ? rowsToClear[Math.floor(rowsToClear.length / 2)]
          : 4;
        const centerCol = colsToClear.length > 0
          ? colsToClear[Math.floor(colsToClear.length / 2)]
          : 4;
        const comboText = newCombo > 1
          ? `+${totalScore}  x${newCombo} COMBO!`
          : `+${totalScore}`;
        addScorePopup(comboText, centerRow, centerCol);
      } else {
        setScore((s) => s + placed * 10);
        comboRef.current = 0;
        setCombo(0);

        // Sound + haptic: simple place
        soundManager.play('place');
        haptic(Haptics.ImpactFeedbackStyle.Light);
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

        // Set the visual overlay for animation (matches Board's 350ms anim)
        setJustCleared(cleared);
        setTimeout(() => setJustCleared([]), 400);
      } else {
        setGrid(newGrid);
      }

      // 5) Remove used block from its slot; refill when all 3 are null
      setBlocks((prev) => {
        const newBlocks = prev.map((b) => (b && b.instanceId === shape.instanceId ? null : b));
        if (newBlocks.every((b) => b === null)) {
          // Generate new blocks that are playable on the current grid
          return getRandomShapes(3, newGrid);
        }
        return newBlocks;
      });

      return true;
    },
    [checkPlacementValid, addScorePopup]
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
      // Defer game-over check to avoid blocking the frame that just cleared the animation
      const timerId = setTimeout(() => {
        requestAnimationFrame(() => {
          setIsGameOver(checkGameOver(grid, blocks));
        });
      }, 50);
      return () => clearTimeout(timerId);
    }
  }, [grid, blocks, justCleared, checkGameOver]);

  const restart = () => {
    setGrid(Array(8).fill(null).map(() => Array(8).fill(null)));
    setScore(0);
    setBlocks(getRandomShapes(3) as (InstanceShape | null)[]);
    setIsGameOver(false);
    setJustCleared([]);
    setCombo(0);
    comboRef.current = 0;
    setScorePopups([]);
  };

  return {
    grid, score, bestScore, blocks, isGameOver, justCleared,
    combo, scorePopups,
    checkPlacementValid, placeBlock, restart,
  };
};
