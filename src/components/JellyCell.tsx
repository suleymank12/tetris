import React from 'react';
import { View, StyleSheet, ViewStyle } from 'react-native';
import { CELL_INNER_SIZE, CELL_MARGIN, THEME, useThemeTick } from '../constants/theme';

interface JellyCellProps {
  filled?: boolean;
  color?: string;
  ghost?: boolean;
  style?: ViewStyle;
}

// Asymmetric bevel — top/bottom thicker than sides, matching block-puzzle
// convention (the light source is directly above, so horizontal edges read
// strongest). Tuned to produce the chunky "jelly cube" pop at grid scale.
const BEVEL_V = Math.max(3, Math.round(CELL_INNER_SIZE * 0.115)); // top + bottom
const BEVEL_H = Math.max(2, Math.round(CELL_INNER_SIZE * 0.07));  // left + right
const CORNER  = Math.max(4, Math.round(CELL_INNER_SIZE * 0.13));

const JellyCellInner: React.FC<JellyCellProps> = ({ filled, color, ghost, style }) => {
  // Ghost — semi-transparent hint of where the block will land
  if (ghost) {
    return (
      <View style={[
        styles.ghostCell,
        { backgroundColor: color, borderRadius: CORNER },
        style,
      ]} />
    );
  }

  // Empty — dark inset well showing the grid slot. Inset look is faked via
  // asymmetric colored borders in a single View (instead of 4 child inset
  // stripes) so grid clears don't mount 120+ views at once — the main cause
  // of the multi-line-clear stutter.
  if (!filled) {
    return (
      <View style={[
        styles.emptyCell,
        {
          backgroundColor: THEME.cellEmpty,
          borderRadius: CORNER,
          borderTopWidth: 1.5,
          borderLeftWidth: 1.5,
          borderBottomWidth: 1,
          borderRightWidth: 1,
          borderTopColor:    'rgba(0,0,0,0.22)',
          borderLeftColor:   'rgba(0,0,0,0.18)',
          borderBottomColor: 'rgba(255,255,255,0.07)',
          borderRightColor:  'rgba(255,255,255,0.04)',
        },
        style,
      ]} />
    );
  }

  // Filled — Block-Blast-inspired chunky 3D bevel via asymmetric colored borders.
  // When the 4 border colors differ and widths meet at the corners, React Native
  // renders them with natural diagonal joins → chamfered/pyramidal look without
  // any extra layers.
  //
  // Two child overlays carry the depth:
  //   • sheen       (top) — bright light-catching highlight
  //   • underShadow (bot) — inner shadow reading as "bottom face of the cube"
  return (
    <View
      style={[
        styles.filledCell,
        {
          backgroundColor: color,
          borderRadius: CORNER,
          borderTopWidth:    BEVEL_V,
          borderBottomWidth: BEVEL_V,
          borderLeftWidth:   BEVEL_H,
          borderRightWidth:  BEVEL_H,
        },
        style,
      ]}
    >
      <View pointerEvents="none" style={styles.sheen} />
      <View pointerEvents="none" style={styles.underShadow} />
    </View>
  );
};

/** Board-level theme subscription — rerenders all cells when palette swaps. */
const JellyCellThemed: React.FC<JellyCellProps> = (props) => {
  useThemeTick();
  return <JellyCellInner {...props} />;
};

export const JellyCell = React.memo(JellyCellThemed, (prev, next) =>
  prev.filled === next.filled &&
  prev.color === next.color &&
  prev.ghost === next.ghost &&
  prev.style === next.style
);

const styles = StyleSheet.create({
  // ─── Filled ───
  // Asymmetric border colors = chamfered 3D look. Top/left catch "light",
  // bottom/right fall into "shadow". Corners become pyramidal joints.
  //
  // NOTE: no per-cell shadow/elevation. At 64 cells the shadow pass is
  // the #1 source of dropped frames on Android — the chamfered bevel
  // alone carries enough 3D weight for the Block-Blast feel.
  filledCell: {
    width: CELL_INNER_SIZE,
    height: CELL_INNER_SIZE,
    margin: CELL_MARGIN,

    // Light sources
    borderTopColor:    'rgba(255,255,255,0.45)',
    borderLeftColor:   'rgba(255,255,255,0.28)',
    // Shadow sides
    borderBottomColor: 'rgba(0,0,0,0.42)',
    borderRightColor:  'rgba(0,0,0,0.24)',
  },

  // ─── Sheen / highlight band ───
  // A soft white veil across the top of the cell. Because it's a translucent
  // overlay, the underlying color shows through tinted — so the top reads as
  // "lit" without being color-shifted into white. Stronger than before (0.14
  // → 0.22) so the Block-Blast-style glossy pop actually registers on phones.
  sheen: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: '38%',
    backgroundColor: 'rgba(255,255,255,0.22)',
    borderTopLeftRadius: CORNER * 0.85,
    borderTopRightRadius: CORNER * 0.85,
  },

  // ─── Under-shadow (inner bottom) ───
  // Dark translucent band at the bottom — reads as the shadowed "bottom face"
  // of the cube, which is the detail most responsible for the Block Blast
  // chunky-3D feel. Without this the block looks flat no matter how bright
  // the top sheen is.
  underShadow: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    height: '22%',
    backgroundColor: 'rgba(0,0,0,0.22)',
    borderBottomLeftRadius: CORNER * 0.85,
    borderBottomRightRadius: CORNER * 0.85,
  },

  // ─── Empty (inset / recessed look) ───
  emptyCell: {
    width: CELL_INNER_SIZE,
    height: CELL_INNER_SIZE,
    margin: CELL_MARGIN,
  },

  // ─── Ghost ───
  ghostCell: {
    width: CELL_INNER_SIZE,
    height: CELL_INNER_SIZE,
    margin: CELL_MARGIN,
    opacity: 0.4,
    borderWidth: 1.5,
    borderColor: 'rgba(255,255,255,0.4)',
  },
});
