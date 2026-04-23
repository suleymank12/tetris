import { Dimensions } from 'react-native';
import { useEffect, useState } from 'react';

const { width, height } = Dimensions.get('window');

// Board fills most of the width
export const BOARD_PADDING = 10;
export const BOARD_SIZE = width - 32;
export const CELL_SIZE = BOARD_SIZE / 8;
export const CELL_MARGIN = 1;                          // Tight gap between cells — block-puzzle convention
export const CELL_INNER_SIZE = CELL_SIZE - CELL_MARGIN * 2;

// Tray blocks — larger for comfortable touch
export const TRAY_SCALE = 0.9;                        // Near-grid size for visual consistency

// How far above the finger the dragged piece floats.
// Enough clearance so a thumb doesn't cover the block while dragging —
// used by both the drag portal render and the screen→grid projection,
// so they stay in sync automatically.
export const DRAG_Y_OFFSET = CELL_SIZE * 2.5;

export const SCREEN_HEIGHT = height;

// ─── Palette type ───
export interface Palette {
  name: string;
  background: string;
  gradient: [string, string, string];   // Top → mid → bottom
  boardBackground: string;
  boardFrame: string;
  cellEmpty: string;
  text: string;
  scoreText: string;
  accent: string;                       // Gold / highlight
  comboColor: string;
  jellyColors: string[];                // 7 block colors
}

// ─── Palettes — rotated on full-board clear ───
// Block colors are chosen for AT-A-GLANCE readability: within each theme,
// each of the 7 jelly colors sits at a distinctly different hue or brightness
// so the player can instantly tell them apart while still feeling cohesive.
export const PALETTES: Palette[] = [
  {
    name: 'Ember',
    background:      '#B8382F',
    gradient:        ['#A52A1C', '#801810', '#540B06'],
    boardBackground: '#3D1410',
    boardFrame:      '#5A1F18',
    cellEmpty:       '#4A1A14',
    text:            '#FFFFFF',
    scoreText:       '#FFFFFF',
    accent:          '#FFD700',
    comboColor:      '#FF4500',
    jellyColors: [
      '#FFD700', // Bright gold
      '#FF7A00', // Vivid orange
      '#E8453C', // Fire red
      '#C2185B', // Deep rose
      '#8B4513', // Chestnut brown
      '#FFAA00', // Amber
      '#FF1744', // Crimson
    ],
  },
  {
    name: 'Ocean',
    background:      '#1A4A6E',
    gradient:        ['#1E5A84', '#123E5E', '#08243B'],
    boardBackground: '#0C2438',
    boardFrame:      '#1A3E5E',
    cellEmpty:       '#14304A',
    text:            '#FFFFFF',
    scoreText:       '#FFFFFF',
    accent:          '#5FE8F5',
    comboColor:      '#00D0FF',
    jellyColors: [
      '#00B4FF', // Bright sky
      '#5FE8F5', // Cyan
      '#00D2A0', // Teal
      '#1565C0', // Deep blue
      '#1DE9B6', // Mint
      '#0D47A1', // Navy
      '#B2EBF2', // Pale aqua
    ],
  },
  {
    name: 'Forest',
    background:      '#234F2C',
    gradient:        ['#2E6B38', '#1E4A27', '#0F2C18'],
    boardBackground: '#14301C',
    boardFrame:      '#244A30',
    cellEmpty:       '#1C3A24',
    text:            '#FFFFFF',
    scoreText:       '#FFFFFF',
    accent:          '#F5E061',
    comboColor:      '#FFCC33',
    jellyColors: [
      '#76FF03', // Spring green
      '#C6FF00', // Bright lime
      '#2E7D32', // Deep forest
      '#9CCC65', // Sage
      '#33691E', // Pine
      '#E3FF33', // Acid lime
      '#00C853', // Emerald
    ],
  },
  {
    name: 'Cosmos',
    background:      '#3B2163',
    gradient:        ['#4C2A7E', '#2E1855', '#160830'],
    boardBackground: '#1A0E36',
    boardFrame:      '#2E1955',
    cellEmpty:       '#251148',
    text:            '#FFFFFF',
    scoreText:       '#FFFFFF',
    accent:          '#FF6BD6',
    comboColor:      '#D946EF',
    jellyColors: [
      '#B983FF', // Lavender
      '#FF6BD6', // Hot pink
      '#6D28D9', // Deep purple
      '#F472D0', // Rose
      '#3F51B5', // Indigo
      '#EC4899', // Magenta
      '#E1BEE7', // Pale violet
    ],
  },
  {
    name: 'Neon',
    background:      '#0D0D1F',
    gradient:        ['#191935', '#0D0D1F', '#050510'],
    boardBackground: '#0A0A1A',
    boardFrame:      '#1A1A3A',
    cellEmpty:       '#15152E',
    text:            '#FFFFFF',
    scoreText:       '#FFFFFF',
    accent:          '#00FFD1',
    comboColor:      '#FF00FF',
    jellyColors: [
      '#00FFD1', // Neon mint
      '#FF00FF', // Magenta
      '#00B3FF', // Cyan blue
      '#FFEA00', // Electric yellow
      '#FF0088', // Hot pink
      '#8000FF', // Violet
      '#FF5500', // Electric orange
    ],
  },
];

// ─── Mutable active theme (same object reference, properties replaced) ───
let paletteIndex = 0;
export const THEME: Palette = { ...PALETTES[0] };

const listeners = new Set<() => void>();

export function getPaletteIndex(): number {
  return paletteIndex;
}

export function setPaletteIndex(index: number) {
  const next = ((index % PALETTES.length) + PALETTES.length) % PALETTES.length;
  if (next === paletteIndex) return;
  paletteIndex = next;
  Object.assign(THEME, PALETTES[next]);
  listeners.forEach((l) => l());
}

export function nextPalette() {
  setPaletteIndex(paletteIndex + 1);
}

/** Subscribe to theme changes — rerenders the caller when palette swaps. */
export function useThemeTick(): number {
  const [tick, setTick] = useState(0);
  useEffect(() => {
    const fn = () => setTick((n) => n + 1);
    listeners.add(fn);
    return () => {
      listeners.delete(fn);
    };
  }, []);
  return tick;
}
