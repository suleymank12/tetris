import { Dimensions } from 'react-native';

const { width, height } = Dimensions.get('window');

// Board fills most of the width
export const BOARD_PADDING = 10;
export const BOARD_SIZE = width - 32;
export const CELL_SIZE = BOARD_SIZE / 8;
export const CELL_MARGIN = 0.25;                      // Tighter cells (was 0.5)
export const CELL_INNER_SIZE = CELL_SIZE - CELL_MARGIN * 2;

// Tray blocks — larger for comfortable touch
export const TRAY_SCALE = 0.75;                        // Bigger touch targets (was 0.65)

// How far above the finger the dragged piece floats
export const DRAG_Y_OFFSET = CELL_SIZE * 2;

export const SCREEN_HEIGHT = height;

export const THEME = {
  background: '#B8382F',         // Rich warm red
  boardBackground: '#3D1410',    // Dark brown board
  boardFrame: '#5A1F18',         // Board border/frame color
  cellEmpty: '#4A1A14',          // Dark cell
  text: '#FFFFFF',
  scoreText: '#FFFFFF',          // White — readable on dark bg
  accent: '#FFD700',             // Gold accent
  comboColor: '#FF4500',         // Orange-red combo text
  jellyColors: [
    '#FFB800', // Gold
    '#FF6B35', // Vibrant orange
    '#E8453C', // Warm red
    '#FF8C42', // Tangerine
    '#D4881A', // Dark gold
    '#C75B39', // Burnt sienna
    '#F0A030', // Light amber
  ],
};
