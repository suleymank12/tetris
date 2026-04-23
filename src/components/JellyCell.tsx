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

  // Empty — dark inset well showing the grid slot
  if (!filled) {
    return (
      <View style={[
        styles.emptyCell,
        { backgroundColor: THEME.cellEmpty, borderRadius: CORNER },
        style,
      ]}>
        <View pointerEvents="none" style={styles.insetTop} />
        <View pointerEvents="none" style={styles.insetLeft} />
        <View pointerEvents="none" style={styles.insetBottom} />
        <View pointerEvents="none" style={styles.insetRight} />
      </View>
    );
  }

  // Filled — Block-Blast-inspired chunky 3D bevel via asymmetric colored borders.
  // When the 4 border colors differ and widths meet at the corners, React Native
  // renders them with natural diagonal joins → chamfered/pyramidal look without
  // any extra layers.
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
    />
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

  // ─── Empty (inset / recessed look) ───
  emptyCell: {
    width: CELL_INNER_SIZE,
    height: CELL_INNER_SIZE,
    margin: CELL_MARGIN,
    position: 'relative',
    overflow: 'hidden',
  },
  insetTop: {
    position: 'absolute',
    top: 0, left: 0, right: 0, height: 1.5,
    backgroundColor: 'rgba(0,0,0,0.22)',
  },
  insetLeft: {
    position: 'absolute',
    top: 0, left: 0, bottom: 0, width: 1.5,
    backgroundColor: 'rgba(0,0,0,0.18)',
  },
  insetBottom: {
    position: 'absolute',
    bottom: 0, left: 0, right: 0, height: 1,
    backgroundColor: 'rgba(255,255,255,0.07)',
  },
  insetRight: {
    position: 'absolute',
    top: 0, right: 0, bottom: 0, width: 1,
    backgroundColor: 'rgba(255,255,255,0.04)',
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
