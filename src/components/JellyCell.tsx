import React from 'react';
import { View, StyleSheet, ViewStyle } from 'react-native';
import { CELL_INNER_SIZE, CELL_MARGIN, THEME } from '../constants/theme';

interface JellyCellProps {
  filled?: boolean;
  color?: string;
  ghost?: boolean;   // translucent placement indicator
  style?: ViewStyle;
}

export const JellyCell: React.FC<JellyCellProps> = ({ filled, color, ghost, style }) => {
  if (ghost) {
    return (
      <View style={[styles.ghostCell, { backgroundColor: color }, style]} />
    );
  }

  if (!filled) {
    return <View style={[styles.emptyCell, style]} />;
  }

  return (
    <View style={[styles.filledCell, { backgroundColor: color }, style]}>
      <View style={styles.highlight} />
      <View style={styles.shadow} />
      {/* Inner shine dot */}
      <View style={styles.shine} />
    </View>
  );
};

const styles = StyleSheet.create({
  emptyCell: {
    width: CELL_INNER_SIZE,
    height: CELL_INNER_SIZE,
    margin: CELL_MARGIN,
    backgroundColor: THEME.cellEmpty,
    borderRadius: 4,
    borderWidth: 1,                                // Was 0.5 — now fully visible
    borderColor: 'rgba(255,255,255,0.08)',         // Was 0.04 — more contrast
  },
  ghostCell: {
    width: CELL_INNER_SIZE,
    height: CELL_INNER_SIZE,
    margin: CELL_MARGIN,
    borderRadius: 4,
    opacity: 0.35,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.3)',
  },
  filledCell: {
    width: CELL_INNER_SIZE,
    height: CELL_INNER_SIZE,
    margin: CELL_MARGIN,
    borderRadius: 4,
    position: 'relative',
    overflow: 'hidden',
    elevation: 3,
    shadowColor: '#000',
    shadowOpacity: 0.2,
    shadowOffset: { width: 0, height: 2 },
    shadowRadius: 3,
  },
  highlight: {
    ...StyleSheet.absoluteFillObject,
    borderWidth: 2,
    borderTopColor: 'rgba(255,255,255,0.55)',
    borderLeftColor: 'rgba(255,255,255,0.35)',
    borderBottomColor: 'transparent',
    borderRightColor: 'transparent',
    borderRadius: 4,
  },
  shadow: {
    ...StyleSheet.absoluteFillObject,
    borderWidth: 2,
    borderTopColor: 'transparent',
    borderLeftColor: 'transparent',
    borderBottomColor: 'rgba(0,0,0,0.22)',
    borderRightColor: 'rgba(0,0,0,0.15)',
    borderRadius: 4,
  },
  shine: {
    position: 'absolute',
    top: 3,
    left: 4,
    width: CELL_INNER_SIZE * 0.3,
    height: CELL_INNER_SIZE * 0.2,
    borderRadius: 3,
    backgroundColor: 'rgba(255,255,255,0.25)',
  },
});
