import React, { useEffect, useRef } from 'react';
import {
  View, Text, TouchableOpacity, StyleSheet, Animated, Easing,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { THEME, CELL_SIZE, BOARD_SIZE, SCREEN_HEIGHT, useThemeTick } from '../constants/theme';
import { useT } from '../i18n';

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
    const anim = Animated.sequence([
      Animated.delay(delay),
      Animated.parallel([
        Animated.timing(fade, { toValue: 1, duration: 800, useNativeDriver: true }),
        Animated.loop(
          Animated.sequence([
            Animated.timing(float, { toValue: 1, duration: 3500, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
            Animated.timing(float, { toValue: 0, duration: 3500, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
          ])
        ),
      ]),
    ]);
    anim.start();
    return () => anim.stop();
  }, []);

  return (
    <Animated.View
      style={{
        position: 'absolute',
        left: startX,
        top: startY,
        width: size,
        height: size,
        borderRadius: size * 0.22,
        backgroundColor: color,
        opacity: fade.interpolate({ inputRange: [0, 1], outputRange: [0, 0.14] }),
        transform: [
          { translateY: float.interpolate({ inputRange: [0, 1], outputRange: [0, -18] }) },
        ],
      }}
    />
  );
};

export const HomeScreen: React.FC<HomeScreenProps> = ({ bestScore, onPlay, onSettings }) => {
  const t = useT();
  useThemeTick();
  const titleScale = useRef(new Animated.Value(0.7)).current;
  const titleOpacity = useRef(new Animated.Value(0)).current;
  const pulseAnim = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    const intro = Animated.parallel([
      Animated.spring(titleScale, { toValue: 1, friction: 7, tension: 140, useNativeDriver: true }),
      Animated.timing(titleOpacity, { toValue: 1, duration: 220, useNativeDriver: true }),
    ]);
    const pulse = Animated.loop(
      Animated.sequence([
        Animated.timing(pulseAnim, { toValue: 1.045, duration: 1200, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
        Animated.timing(pulseAnim, { toValue: 1, duration: 1200, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
      ])
    );
    intro.start();
    pulse.start();
    return () => { intro.stop(); pulse.stop(); };
  }, []);

  const decoBlocks = [
    { size: 40, color: THEME.jellyColors[0], x: 30, y: 120, delay: 0 },
    { size: 50, color: THEME.jellyColors[2], x: 60, y: SCREEN_HEIGHT * 0.6, delay: 200 },
    { size: 35, color: THEME.jellyColors[3], x: BOARD_SIZE - 80, y: SCREEN_HEIGHT * 0.65, delay: 100 },
    { size: 32, color: THEME.jellyColors[6], x: BOARD_SIZE - 40, y: SCREEN_HEIGHT * 0.5, delay: 300 },
  ];

  return (
    <LinearGradient colors={THEME.gradient} style={styles.root}>
      {decoBlocks.map((b, i) => (
        <FloatingBlock key={i} size={b.size} color={b.color} startX={b.x} startY={b.y} delay={b.delay} />
      ))}

      <View style={styles.centerWrap}>
        {/* ── Title ── */}
        <Animated.View style={[styles.titleWrap, { opacity: titleOpacity, transform: [{ scale: titleScale }] }]}>
          <View style={styles.titleRow}>
            <Text style={styles.titleMain}>GRID</Text>
            <Text style={styles.titleAccent}>FIT</Text>
          </View>
          <View style={styles.titleDivider} />
          <Text style={styles.subtitle}>{t('blockPuzzle')}</Text>
        </Animated.View>

        {/* ── Decorative mini grid ── */}
        <View style={styles.miniGridWrap}>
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
                          borderTopColor: 'rgba(255,255,255,0.35)',
                          borderLeftColor: 'rgba(255,255,255,0.22)',
                          borderBottomColor: 'rgba(0,0,0,0.18)',
                          borderRightColor: 'rgba(0,0,0,0.12)',
                          borderWidth: 1,
                        },
                      ]}
                    />
                  );
                })}
              </View>
            ))}
          </View>
        </View>

        {/* ── Best score card ── */}
        {bestScore > 0 && (
          <View style={styles.bestCard}>
            <View style={styles.bestIconWrap}>
              <MaterialCommunityIcons name="trophy" size={20} color={THEME.accent} />
            </View>
            <View>
              <Text style={styles.bestLabel}>{t('bestScore')}</Text>
              <Text style={styles.bestValue}>{bestScore}</Text>
            </View>
          </View>
        )}

        {/* ── Buttons ── */}
        <View style={styles.buttonsWrap}>
          <Animated.View style={{ transform: [{ scale: pulseAnim }], width: '85%' }}>
            <TouchableOpacity
              style={[styles.playButton, { backgroundColor: THEME.accent, shadowColor: THEME.accent }]}
              onPress={onPlay}
              activeOpacity={0.8}
            >
              <View style={styles.playContent}>
                <MaterialCommunityIcons name="play" size={30} color="#1a0a08" />
                <Text style={styles.playText}>{t('play')}</Text>
              </View>
            </TouchableOpacity>
          </Animated.View>

          <TouchableOpacity style={styles.settingsButton} onPress={onSettings} activeOpacity={0.7}>
            <MaterialCommunityIcons name="cog-outline" size={20} color="rgba(255,255,255,0.85)" />
            <Text style={styles.settingsText}>{t('settings')}</Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* ── Footer signature ── */}
      <View style={styles.footer}>
        <Text style={styles.footerText}>{t('tapPlayToStart')}</Text>
      </View>
    </LinearGradient>
  );
};

const MINI_CELL = CELL_SIZE * 0.58;

const styles = StyleSheet.create({
  root: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  centerWrap: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 30,
    width: '100%',
  },

  // Title
  titleWrap: {
    alignItems: 'center',
    marginBottom: 28,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
  },
  titleMain: {
    fontSize: 58,
    fontWeight: '900',
    color: '#FFFFFF',
    letterSpacing: 7,
    textShadowColor: 'rgba(0,0,0,0.45)',
    textShadowOffset: { width: 0, height: 4 },
    textShadowRadius: 14,
  },
  titleAccent: {
    fontSize: 58,
    fontWeight: '900',
    color: THEME.accent,
    letterSpacing: 7,
    marginLeft: 8,
    textShadowColor: 'rgba(255,215,0,0.6)',
    textShadowOffset: { width: 0, height: 0 },
    textShadowRadius: 28,
  },
  titleDivider: {
    width: 80,
    height: 3,
    backgroundColor: 'rgba(255,215,0,0.55)',
    borderRadius: 2,
    marginTop: 10,
    marginBottom: 10,
  },
  subtitle: {
    fontSize: 13,
    fontWeight: '800',
    color: 'rgba(255,255,255,0.55)',
    letterSpacing: 8,
  },

  // Mini grid preview
  miniGridWrap: {
    marginBottom: 26,
    shadowColor: '#000',
    shadowOpacity: 0.35,
    shadowOffset: { width: 0, height: 6 },
    shadowRadius: 14,
    elevation: 6,
  },
  miniGrid: {
    padding: 10,
    backgroundColor: 'rgba(0,0,0,0.35)',
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: 'rgba(255,215,0,0.15)',
  },
  miniRow: {
    flexDirection: 'row',
  },
  miniCell: {
    width: MINI_CELL,
    height: MINI_CELL,
    margin: 1.5,
    borderRadius: 5,
    backgroundColor: 'rgba(255,255,255,0.06)',
  },

  // Best score card
  bestCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#2A100A',
    paddingHorizontal: 20,
    paddingVertical: 14,
    borderRadius: 18,
    marginBottom: 28,
    shadowColor: '#000',
    shadowOpacity: 0.3,
    shadowOffset: { width: 0, height: 4 },
    shadowRadius: 10,
    elevation: 5,
  },
  bestIconWrap: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: 'rgba(255,215,0,0.15)',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 14,
  },
  bestLabel: {
    fontSize: 10,
    fontWeight: '800',
    color: 'rgba(255,215,0,0.75)',
    letterSpacing: 1.8,
    marginBottom: 3,
  },
  bestValue: {
    fontSize: 26,
    fontWeight: '900',
    color: THEME.accent,
    includeFontPadding: false,
    textAlignVertical: 'center',
  },

  // Buttons
  buttonsWrap: {
    alignItems: 'center',
    width: '100%',
  },
  playButton: {
    backgroundColor: '#FFD700',
    paddingVertical: 20,
    borderRadius: 32,
    width: '100%',
    elevation: 10,
    shadowColor: '#FFD700',
    shadowOpacity: 0.55,
    shadowOffset: { width: 0, height: 6 },
    shadowRadius: 20,
    marginBottom: 14,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  playContent: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  playText: {
    fontSize: 26,
    fontWeight: '900',
    color: '#1a0a08',
    letterSpacing: 8,
    marginLeft: 8,
  },
  settingsButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.1)',
    paddingHorizontal: 32,
    paddingVertical: 13,
    borderRadius: 25,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.2)',
  },
  settingsText: {
    fontSize: 15,
    fontWeight: '700',
    color: 'rgba(255,255,255,0.85)',
    marginLeft: 8,
    letterSpacing: 1,
  },

  // Footer
  footer: {
    position: 'absolute',
    bottom: 40,
    alignSelf: 'center',
  },
  footerText: {
    fontSize: 11,
    fontWeight: '700',
    color: 'rgba(255,255,255,0.35)',
    letterSpacing: 4,
  },
});
