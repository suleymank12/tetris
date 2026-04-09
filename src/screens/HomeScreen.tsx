import React, { useEffect, useRef } from 'react';
import {
  View, Text, TouchableOpacity, StyleSheet, Animated, Easing,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { THEME, CELL_SIZE, BOARD_SIZE, SCREEN_HEIGHT } from '../constants/theme';

interface HomeScreenProps {
  bestScore: number;
  onPlay: () => void;
  onSettings: () => void;
}

/** A single floating decorative block */
const FloatingBlock: React.FC<{
  size: number; color: string; startX: number; startY: number; delay: number;
}> = ({ size, color, startX, startY, delay }) => {
  const float = useRef(new Animated.Value(0)).current;
  const fade = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.sequence([
      Animated.delay(delay),
      Animated.parallel([
        Animated.timing(fade, { toValue: 1, duration: 800, useNativeDriver: true }),
        Animated.loop(
          Animated.sequence([
            Animated.timing(float, { toValue: 1, duration: 3000 + Math.random() * 1500, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
            Animated.timing(float, { toValue: 0, duration: 3000 + Math.random() * 1500, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
          ])
        ),
      ]),
    ]).start();
  }, []);

  return (
    <Animated.View
      style={{
        position: 'absolute',
        left: startX,
        top: startY,
        width: size,
        height: size,
        borderRadius: size * 0.25,
        backgroundColor: color,
        opacity: fade.interpolate({ inputRange: [0, 1], outputRange: [0, 0.12] }),
        transform: [
          { translateY: float.interpolate({ inputRange: [0, 1], outputRange: [0, -16] }) },
        ],
      }}
    />
  );
};

export const HomeScreen: React.FC<HomeScreenProps> = ({ bestScore, onPlay, onSettings }) => {
  const titleScale = useRef(new Animated.Value(0.5)).current;
  const titleOpacity = useRef(new Animated.Value(0)).current;
  const btnSlide = useRef(new Animated.Value(60)).current;
  const btnOpacity = useRef(new Animated.Value(0)).current;
  const pulseAnim = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    Animated.sequence([
      Animated.parallel([
        Animated.spring(titleScale, { toValue: 1, friction: 5, tension: 80, useNativeDriver: true }),
        Animated.timing(titleOpacity, { toValue: 1, duration: 500, useNativeDriver: true }),
      ]),
      Animated.parallel([
        Animated.spring(btnSlide, { toValue: 0, friction: 6, tension: 60, useNativeDriver: true }),
        Animated.timing(btnOpacity, { toValue: 1, duration: 400, useNativeDriver: true }),
      ]),
    ]).start();

    // Subtle pulse on play button
    Animated.loop(
      Animated.sequence([
        Animated.timing(pulseAnim, { toValue: 1.04, duration: 1200, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
        Animated.timing(pulseAnim, { toValue: 1, duration: 1200, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
      ])
    ).start();
  }, []);

  // Decorative floating blocks
  const decoBlocks = [
    { size: 40, color: THEME.jellyColors[0], x: 30, y: 120, delay: 0 },
    { size: 28, color: THEME.jellyColors[1], x: BOARD_SIZE - 50, y: 160, delay: 200 },
    { size: 50, color: THEME.jellyColors[2], x: 60, y: SCREEN_HEIGHT * 0.6, delay: 400 },
    { size: 35, color: THEME.jellyColors[3], x: BOARD_SIZE - 80, y: SCREEN_HEIGHT * 0.65, delay: 100 },
    { size: 22, color: THEME.jellyColors[4], x: BOARD_SIZE / 2 - 10, y: 90, delay: 300 },
    { size: 45, color: THEME.jellyColors[5], x: 20, y: SCREEN_HEIGHT * 0.45, delay: 500 },
    { size: 32, color: THEME.jellyColors[6], x: BOARD_SIZE - 40, y: SCREEN_HEIGHT * 0.5, delay: 150 },
    { size: 26, color: THEME.jellyColors[0], x: BOARD_SIZE / 2 + 40, y: SCREEN_HEIGHT * 0.75, delay: 350 },
  ];

  return (
    <LinearGradient colors={['#8B1A10', '#B8382F', '#C04030']} style={styles.root}>
      {/* Floating background blocks */}
      {decoBlocks.map((b, i) => (
        <FloatingBlock key={i} size={b.size} color={b.color} startX={b.x} startY={b.y} delay={b.delay} />
      ))}

      {/* Title */}
      <Animated.View style={[styles.titleWrap, { opacity: titleOpacity, transform: [{ scale: titleScale }] }]}>
        <View style={styles.titleRow}>
          <Text style={styles.titleMain}>GRID</Text>
          <Text style={styles.titleAccent}> FIT</Text>
        </View>
        <View style={styles.titleDivider} />
        <Text style={styles.subtitle}>BLOCK PUZZLE</Text>
      </Animated.View>

      {/* Decorative mini grid */}
      <View style={styles.miniGrid}>
        {[0, 1, 2, 3, 4].map((row) => (
          <View key={row} style={styles.miniRow}>
            {[0, 1, 2, 3, 4].map((col) => {
              const filled = (row + col) % 3 === 0 || (row === 1 && col >= 2) || (row === 3 && col <= 2);
              return (
                <View
                  key={col}
                  style={[
                    styles.miniCell,
                    filled && {
                      backgroundColor: THEME.jellyColors[(row * 2 + col) % 7],
                      borderTopColor: 'rgba(255,255,255,0.3)',
                      borderLeftColor: 'rgba(255,255,255,0.2)',
                      borderBottomColor: 'rgba(0,0,0,0.15)',
                      borderRightColor: 'rgba(0,0,0,0.1)',
                      borderWidth: 1,
                    },
                  ]}
                />
              );
            })}
          </View>
        ))}
      </View>

      {/* Buttons */}
      <Animated.View style={[styles.buttonsWrap, { opacity: btnOpacity, transform: [{ translateY: btnSlide }] }]}>
        <Animated.View style={{ transform: [{ scale: pulseAnim }], width: '80%' }}>
          <TouchableOpacity style={styles.playButton} onPress={onPlay} activeOpacity={0.8}>
            <MaterialCommunityIcons name="play" size={28} color="#1a0a08" />
            <Text style={styles.playText}>PLAY</Text>
          </TouchableOpacity>
        </Animated.View>

        <TouchableOpacity style={styles.settingsButton} onPress={onSettings} activeOpacity={0.7}>
          <MaterialCommunityIcons name="cog-outline" size={20} color="rgba(255,255,255,0.7)" />
          <Text style={styles.settingsText}>Settings</Text>
        </TouchableOpacity>
      </Animated.View>

      {/* Best score */}
      {bestScore > 0 && (
        <View style={styles.bestScoreWrap}>
          <MaterialCommunityIcons name="trophy" size={16} color="#FFD700" />
          <Text style={styles.bestScoreText}>  Best: {bestScore}</Text>
        </View>
      )}
    </LinearGradient>
  );
};

const MINI_CELL = CELL_SIZE * 0.55;

const styles = StyleSheet.create({
  root: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 30,
  },

  // Title
  titleWrap: {
    alignItems: 'center',
    marginBottom: 30,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
  },
  titleMain: {
    fontSize: 52,
    fontWeight: '900',
    color: '#FFFFFF',
    letterSpacing: 6,
    textShadowColor: 'rgba(0,0,0,0.35)',
    textShadowOffset: { width: 0, height: 4 },
    textShadowRadius: 12,
  },
  titleAccent: {
    fontSize: 52,
    fontWeight: '900',
    color: '#FFD700',
    letterSpacing: 6,
    textShadowColor: 'rgba(255,215,0,0.5)',
    textShadowOffset: { width: 0, height: 0 },
    textShadowRadius: 25,
  },
  titleDivider: {
    width: 60,
    height: 3,
    backgroundColor: 'rgba(255,215,0,0.4)',
    borderRadius: 2,
    marginTop: 8,
    marginBottom: 8,
  },
  subtitle: {
    fontSize: 13,
    fontWeight: '700',
    color: 'rgba(255,255,255,0.4)',
    letterSpacing: 8,
  },

  // Mini grid preview
  miniGrid: {
    marginBottom: 40,
    padding: 10,
    backgroundColor: 'rgba(0,0,0,0.25)',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.06)',
  },
  miniRow: {
    flexDirection: 'row',
  },
  miniCell: {
    width: MINI_CELL,
    height: MINI_CELL,
    margin: 1.5,
    borderRadius: 4,
    backgroundColor: 'rgba(255,255,255,0.06)',
  },

  // Buttons
  buttonsWrap: {
    alignItems: 'center',
    width: '100%',
  },
  playButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FFD700',
    paddingVertical: 18,
    borderRadius: 30,
    width: '100%',
    elevation: 8,
    shadowColor: '#FFD700',
    shadowOpacity: 0.5,
    shadowOffset: { width: 0, height: 6 },
    shadowRadius: 16,
    marginBottom: 16,
  },
  playText: {
    fontSize: 24,
    fontWeight: '900',
    color: '#1a0a08',
    letterSpacing: 6,
    marginLeft: 8,
  },
  settingsButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.08)',
    paddingHorizontal: 30,
    paddingVertical: 12,
    borderRadius: 25,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
  },
  settingsText: {
    fontSize: 15,
    fontWeight: '600',
    color: 'rgba(255,255,255,0.65)',
    marginLeft: 8,
  },

  // Best score
  bestScoreWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    position: 'absolute',
    bottom: 40,
  },
  bestScoreText: {
    fontSize: 14,
    fontWeight: '700',
    color: 'rgba(255,255,255,0.4)',
    letterSpacing: 1,
  },
});
