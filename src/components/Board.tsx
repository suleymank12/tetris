import React, { forwardRef, useImperativeHandle, useRef, useEffect, useState, useMemo } from 'react';
import { View, StyleSheet, Animated, Text, Easing } from 'react-native';
import { JellyCell } from './JellyCell';
import { ParticleEffect, createParticles } from './ParticleEffect';
import { BOARD_SIZE, CELL_SIZE, CELL_INNER_SIZE, CELL_MARGIN, THEME, useThemeTick } from '../constants/theme';
import { ClearedCell, ScorePopup } from '../hooks/useGameState';

// Grid stores the color INDEX, not a resolved color string. Render-time
// resolution via current THEME means a palette swap instantly retints every
// placed block (instead of leaving them frozen in the old theme's colors).
export type GridState = number | null;

export interface GhostPosition {
  startX: number;
  startY: number;
  matrix: number[][];
  color: string;
}

interface BoardProps {
  grid: GridState[][];
  justCleared: ClearedCell[];
  justPlaced: ClearedCell[];
  ghost: GhostPosition | null;
  combo: number;
  scorePopups: ScorePopup[];
}

export interface BoardRef {
  measureBoard: () => Promise<{ x: number; y: number; width: number; height: number }>;
}

/** Animated praise popup — bursts in with a spring, floats up, fades out.
 *  Style is tiered: bigger combos get bigger, brighter, more dramatic text. */
const PRAISE_STYLES: Record<string, {
  fontSize: number; color: string; shadowColor: string; shadowRadius: number; floatUp: number;
}> = {
  clear:    { fontSize: 22, color: '#FFFFFF', shadowColor: 'rgba(0,0,0,0.7)',    shadowRadius: 6,  floatUp: 56 },
  combo:    { fontSize: 28, color: '#FFE47A', shadowColor: 'rgba(255,170,0,0.7)',shadowRadius: 12, floatUp: 70 },
  bigCombo: { fontSize: 34, color: '#FFD700', shadowColor: 'rgba(255,120,0,0.9)',shadowRadius: 18, floatUp: 84 },
  perfect:  { fontSize: 44, color: '#FFFFFF', shadowColor: 'rgba(255,215,0,1)',  shadowRadius: 28, floatUp: 30 },
  // Silent per-placement +N: small, subtle, floats a short distance.
  place:    { fontSize: 16, color: 'rgba(255,255,255,0.9)', shadowColor: 'rgba(0,0,0,0.55)', shadowRadius: 4, floatUp: 38 },
};

const PraisePopupView: React.FC<{ popup: ScorePopup }> = ({ popup }) => {
  const anim = useRef(new Animated.Value(0)).current;
  const scale = useRef(new Animated.Value(0)).current;
  const rotate = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const duration = popup.tier === 'perfect' ? 1400 : 900;

    Animated.parallel([
      Animated.timing(anim, {
        toValue: 1,
        duration,
        useNativeDriver: true,
      }),
      Animated.spring(scale, {
        toValue: 1,
        friction: 4,
        tension: 220,
        useNativeDriver: true,
      }),
      Animated.sequence([
        Animated.timing(rotate, { toValue: 1, duration: 80, useNativeDriver: true }),
        Animated.spring(rotate, { toValue: 0, friction: 3, tension: 180, useNativeDriver: true }),
      ]),
    ]).start();
  }, []);

  const s = PRAISE_STYLES[popup.tier] ?? PRAISE_STYLES.clear;
  const tiltDeg = popup.tier === 'perfect' ? 0 : 6;

  return (
    <Animated.View
      style={[
        styles.praisePopup,
        {
          left: popup.x * CELL_SIZE - CELL_SIZE * 1.5,
          top: popup.y * CELL_SIZE - CELL_SIZE * 0.2,
          opacity: anim.interpolate({
            inputRange: [0, 0.1, 0.65, 1],
            outputRange: [0, 1, 1, 0],
          }),
          transform: [
            {
              translateY: anim.interpolate({
                inputRange: [0, 1],
                outputRange: [0, -s.floatUp],
              }),
            },
            {
              scale: scale.interpolate({
                inputRange: [0, 1],
                outputRange: [0.3, 1],
              }),
            },
            {
              rotate: rotate.interpolate({
                inputRange: [0, 1],
                outputRange: ['0deg', `${tiltDeg}deg`],
              }),
            },
          ],
        },
      ]}
      pointerEvents="none"
    >
      <Text
        style={[
          styles.praisePopupText,
          {
            fontSize: s.fontSize,
            color: s.color,
            textShadowColor: s.shadowColor,
            textShadowRadius: s.shadowRadius,
          },
        ]}
        numberOfLines={1}
      >
        {popup.text}
      </Text>
    </Animated.View>
  );
};

const BoardInner = forwardRef<BoardRef, BoardProps>(
  ({ grid, justCleared, justPlaced, ghost, combo, scorePopups }, ref) => {
    // Subscribe to theme so cell color resolution refreshes on palette swap.
    useThemeTick();
    const boardRef = useRef<View>(null);

    // Animation values
    const clearAnim = useRef(new Animated.Value(0)).current;
    const flashAnim = useRef(new Animated.Value(0)).current;
    const shakeAnim = useRef(new Animated.Value(0)).current;
    const placeAnim = useRef(new Animated.Value(0)).current; // 0→1: pop settles from oversized to 1.0

    // Particles state
    const [particles, setParticles] = useState<ReturnType<typeof createParticles>>([]);

    useEffect(() => {
      if (justCleared.length > 0) {
        setParticles(createParticles(justCleared));

        clearAnim.setValue(1);
        Animated.timing(clearAnim, {
          toValue: 0,
          duration: 160,
          useNativeDriver: true,
        }).start();

        flashAnim.setValue(0.35);
        Animated.timing(flashAnim, {
          toValue: 0,
          duration: 110,
          useNativeDriver: true,
        }).start();

        // Shake always fires on clears — intensity scales with combo.
        // Base shake on single clear is subtle; combos punch harder.
        const intensity = Math.min(3 + combo * 2, 12);
        Animated.sequence([
          Animated.timing(shakeAnim, { toValue: intensity,        duration: 14, useNativeDriver: true }),
          Animated.timing(shakeAnim, { toValue: -intensity,       duration: 14, useNativeDriver: true }),
          Animated.timing(shakeAnim, { toValue: intensity * 0.55, duration: 14, useNativeDriver: true }),
          Animated.timing(shakeAnim, { toValue: -intensity * 0.3, duration: 14, useNativeDriver: true }),
          Animated.timing(shakeAnim, { toValue: 0,                duration: 14, useNativeDriver: true }),
        ]).start();

        setTimeout(() => setParticles([]), 220);
      }
    }, [justCleared, combo]);

    // Placement settle — when new cells land (no clear), an oversized
    // overlay copy eases down to 1.0 and fades out. Timing + cubic ease-out
    // instead of a spring so the overlay never overshoots and oscillates
    // (the "block wobbling in and out" feel from springs with low friction).
    // Runs on native driver so the JS refill deferral can coexist.
    useEffect(() => {
      if (justPlaced.length > 0) {
        placeAnim.setValue(0);
        Animated.timing(placeAnim, {
          toValue: 1,
          duration: 160,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }).start();
      }
    }, [justPlaced]);

    useImperativeHandle(ref, () => ({
      measureBoard: () =>
        new Promise((resolve) => {
          const view = boardRef.current;
          if (!view) {
            // Ref not mounted yet — resolve with zero layout rather than never.
            resolve({ x: 0, y: 0, width: 0, height: 0 });
            return;
          }
          view.measure((_x, _y, width, height, pageX, pageY) => {
            resolve({ x: pageX, y: pageY, width, height });
          });
        }),
    }), []);

    // Hoisted clear-overlay scale interpolation. Without this, each of the
    // up-to-24 cleared cells would rebuild a fresh interpolation on every
    // Board re-render during the clear window (multi-line clear + particle
    // state updates), creating dozens of redundant native-side bindings.
    const clearScale = useMemo(
      () => clearAnim.interpolate({ inputRange: [0, 1], outputRange: [1.5, 1] }),
      [clearAnim]
    );

    // Placement pop — 1.18× oversized → 1.0, with fade that trails the scale.
    const placeScale = useMemo(
      () => placeAnim.interpolate({ inputRange: [0, 1], outputRange: [1.18, 1] }),
      [placeAnim]
    );
    const placeOpacity = useMemo(
      () => placeAnim.interpolate({ inputRange: [0, 0.85, 1], outputRange: [0.85, 0.35, 0] }),
      [placeAnim]
    );

    // Ghost lookup — memoized. Map key is `${x},${y}`, value is the ghost cell color.
    const ghostSet = useMemo(() => {
      const map = new Map<string, string>();
      if (ghost) {
        for (let y = 0; y < ghost.matrix.length; y++) {
          for (let x = 0; x < ghost.matrix[y].length; x++) {
            if (ghost.matrix[y][x]) {
              const gx = ghost.startX + x;
              const gy = ghost.startY + y;
              if (gx >= 0 && gx < 8 && gy >= 0 && gy < 8) {
                map.set(`${gx},${gy}`, ghost.color);
              }
            }
          }
        }
      }
      return map;
    }, [ghost]);

    return (
      <Animated.View style={{ transform: [{ translateX: shakeAnim }] }}>
        <View ref={boardRef} style={styles.container}>
          {/* Main grid */}
          {grid.map((row, y) => (
            <View key={y} style={styles.row}>
              {row.map((cell, x) => {
                const key = `${x},${y}`;
                const ghostColor = ghostSet.get(key);

                if (cell !== null) {
                  return <JellyCell key={key} filled color={THEME.jellyColors[cell]} />;
                }
                if (ghostColor) {
                  return <JellyCell key={key} ghost color={ghostColor} />;
                }
                return <JellyCell key={key} />;
              })}
            </View>
          ))}

          {/* Clearing overlay — lightweight colored squares, no JellyCell */}
          {justCleared.map(({ row, col, color }) => (
            <Animated.View
              key={`clear-${col}-${row}`}
              style={[
                styles.clearOverlayCell,
                {
                  left: col * CELL_SIZE + CELL_MARGIN,
                  top: row * CELL_SIZE + CELL_MARGIN,
                  width: CELL_INNER_SIZE,
                  height: CELL_INNER_SIZE,
                  backgroundColor: color,
                  opacity: clearAnim,
                  transform: [{ scale: clearScale }],
                },
              ]}
            />
          ))}

          {/* Placement pop overlay — an oversized copy of each freshly-placed
              cell that springs back to size and fades out, layered over the
              real JellyCell (which is already at its final color). */}
          {justPlaced.map(({ row, col, color }) => (
            <Animated.View
              key={`place-${col}-${row}`}
              style={[
                styles.placeOverlayCell,
                {
                  left: col * CELL_SIZE + CELL_MARGIN,
                  top: row * CELL_SIZE + CELL_MARGIN,
                  width: CELL_INNER_SIZE,
                  height: CELL_INNER_SIZE,
                  backgroundColor: color,
                  opacity: placeOpacity,
                  transform: [{ scale: placeScale }],
                },
              ]}
              pointerEvents="none"
            />
          ))}

          {/* Flash overlay on clear */}
          <Animated.View
            style={[styles.flashOverlay, { opacity: flashAnim }]}
            pointerEvents="none"
          />

          {/* Particles */}
          <ParticleEffect particles={particles} />

          {/* Praise popups (Nice! / Excellent! / PERFECT! etc.) */}
          {scorePopups.map((popup) => (
            <PraisePopupView key={popup.id} popup={popup} />
          ))}
        </View>
      </Animated.View>
    );
  }
);

export const Board = React.memo(BoardInner) as typeof BoardInner;

const styles = StyleSheet.create({
  container: {
    width: BOARD_SIZE,
    height: BOARD_SIZE,
    backgroundColor: 'transparent',
    flexDirection: 'column',
    position: 'relative',
  },
  row: {
    flexDirection: 'row',
  },
  clearOverlayCell: {
    position: 'absolute',
    zIndex: 50,
    borderRadius: 4,
  },
  placeOverlayCell: {
    position: 'absolute',
    zIndex: 60,
    borderRadius: 6,
  },
  flashOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: '#FFFFFF',
    borderRadius: 10,
    zIndex: 40,
  },
  praisePopup: {
    position: 'absolute',
    zIndex: 200,
    alignItems: 'center',
    justifyContent: 'center',
    width: CELL_SIZE * 4,
  },
  praisePopupText: {
    fontWeight: '900',
    letterSpacing: 0.5,
    textShadowOffset: { width: 0, height: 2 },
    textAlign: 'center',
  },
});
