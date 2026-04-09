import React, { forwardRef, useImperativeHandle, useRef, useEffect, useState, useMemo } from 'react';
import { View, StyleSheet, Animated, Text } from 'react-native';
import { JellyCell } from './JellyCell';
import { ParticleEffect, createParticles } from './ParticleEffect';
import { BOARD_SIZE, CELL_SIZE, CELL_INNER_SIZE, CELL_MARGIN, THEME } from '../constants/theme';
import { ClearedCell, ScorePopup } from '../hooks/useGameState';

export type GridState = string | null;

export interface GhostPosition {
  startX: number;
  startY: number;
  matrix: number[][];
  color: string;
}

interface BoardProps {
  grid: GridState[][];
  justCleared: ClearedCell[];
  ghost: GhostPosition | null;
  combo: number;
  scorePopups: ScorePopup[];
}

export interface BoardRef {
  measureBoard: () => Promise<{ x: number; y: number; width: number; height: number }>;
}

/** Animated floating score popup */
const ScorePopupView: React.FC<{ popup: ScorePopup }> = ({ popup }) => {
  const anim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.timing(anim, {
      toValue: 1,
      duration: 1000,
      useNativeDriver: true,
    }).start();
  }, []);

  const isCombo = popup.text.includes('COMBO');

  return (
    <Animated.View
      style={[
        styles.scorePopup,
        {
          left: popup.x * CELL_SIZE,
          top: popup.y * CELL_SIZE,
          opacity: anim.interpolate({
            inputRange: [0, 0.15, 0.6, 1],
            outputRange: [0, 1, 1, 0],
          }),
          transform: [
            {
              translateY: anim.interpolate({
                inputRange: [0, 1],
                outputRange: [0, -70],
              }),
            },
            {
              scale: anim.interpolate({
                inputRange: [0, 0.12, 0.25, 1],
                outputRange: [0.4, 1.4, 1, 0.85],
              }),
            },
          ],
        },
      ]}
      pointerEvents="none"
    >
      <Text
        style={[
          styles.scorePopupText,
          isCombo && styles.comboPopupText,
        ]}
      >
        {popup.text}
      </Text>
    </Animated.View>
  );
};

export const Board = forwardRef<BoardRef, BoardProps>(
  ({ grid, justCleared, ghost, combo, scorePopups }, ref) => {
    const boardRef = useRef<View>(null);

    // Animation values
    const clearAnim = useRef(new Animated.Value(0)).current;
    const flashAnim = useRef(new Animated.Value(0)).current;
    const shakeAnim = useRef(new Animated.Value(0)).current;

    // Particles state
    const [particles, setParticles] = useState<ReturnType<typeof createParticles>>([]);

    useEffect(() => {
      if (justCleared.length > 0) {
        // ── Particles burst ──
        setParticles(createParticles(justCleared));

        // ── Clear overlay: simple pop out ──
        clearAnim.setValue(1);
        Animated.timing(clearAnim, {
          toValue: 0,
          duration: 350,
          useNativeDriver: true,
        }).start();

        // ── Flash overlay ──
        flashAnim.setValue(0.4);
        Animated.timing(flashAnim, {
          toValue: 0,
          duration: 250,
          useNativeDriver: true,
        }).start();

        // ── Screen shake on combo ──
        if (combo > 1) {
          const intensity = Math.min(combo * 2, 8);
          Animated.sequence([
            Animated.timing(shakeAnim, { toValue: intensity, duration: 30, useNativeDriver: true }),
            Animated.timing(shakeAnim, { toValue: -intensity, duration: 30, useNativeDriver: true }),
            Animated.timing(shakeAnim, { toValue: intensity * 0.5, duration: 30, useNativeDriver: true }),
            Animated.timing(shakeAnim, { toValue: 0, duration: 30, useNativeDriver: true }),
          ]).start();
        }

        // Cleanup particles after animation
        setTimeout(() => setParticles([]), 500);
      }
    }, [justCleared]);

    useImperativeHandle(ref, () => ({
      measureBoard: () =>
        new Promise((resolve) => {
          boardRef.current?.measure((_x, _y, width, height, pageX, pageY) => {
            resolve({ x: pageX, y: pageY, width, height });
          });
        }),
    }));

    // Ghost lookup — memoized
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
                  return <JellyCell key={key} filled color={cell} />;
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
                  transform: [
                    {
                      scale: clearAnim.interpolate({
                        inputRange: [0, 1],
                        outputRange: [1.5, 1],
                      }),
                    },
                  ],
                },
              ]}
            />
          ))}

          {/* Flash overlay on clear */}
          <Animated.View
            style={[styles.flashOverlay, { opacity: flashAnim }]}
            pointerEvents="none"
          />

          {/* Particles */}
          <ParticleEffect particles={particles} />

          {/* Score popups */}
          {scorePopups.map((popup) => (
            <ScorePopupView key={popup.id} popup={popup} />
          ))}
        </View>
      </Animated.View>
    );
  }
);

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
  flashOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: '#FFFFFF',
    borderRadius: 10,
    zIndex: 40,
  },
  scorePopup: {
    position: 'absolute',
    zIndex: 200,
    alignItems: 'center',
    justifyContent: 'center',
    width: CELL_SIZE * 4,
    marginLeft: -CELL_SIZE,
  },
  scorePopupText: {
    fontSize: 20,
    fontWeight: '900',
    color: '#FFFFFF',
    textShadowColor: 'rgba(0,0,0,0.6)',
    textShadowOffset: { width: 0, height: 2 },
    textShadowRadius: 6,
  },
  comboPopupText: {
    fontSize: 24,
    color: '#FFD700',
    textShadowColor: 'rgba(255,100,0,0.5)',
    textShadowRadius: 8,
  },
});
