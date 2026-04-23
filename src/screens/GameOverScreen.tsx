import React, { useEffect, useRef, useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, Animated, Easing } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { THEME, useThemeTick } from '../constants/theme';
import { useT } from '../i18n';

interface GameOverScreenProps {
  score: number;
  bestScore: number;
  isNewBest: boolean;
  onPlayAgain: () => void;
  onHome: () => void;
}

/** Tweens the displayed number from 0 up to target using easeOutCubic.
 *  Duration scales mildly with target so small scores feel snappy and
 *  big scores land with satisfying weight. */
const RollingScore: React.FC<{ target: number }> = ({ target }) => {
  const [display, setDisplay] = useState(0);
  const rafRef = useRef<number | null>(null);

  useEffect(() => {
    if (target <= 0) { setDisplay(0); return; }
    const start = Date.now();
    const duration = Math.min(1800, 800 + Math.sqrt(target) * 25);

    const tick = () => {
      const elapsed = Date.now() - start;
      const progress = Math.min(1, elapsed / duration);
      const eased = 1 - Math.pow(1 - progress, 3);
      setDisplay(Math.round(target * eased));
      if (progress < 1) {
        rafRef.current = requestAnimationFrame(tick);
      } else {
        rafRef.current = null;
      }
    };
    rafRef.current = requestAnimationFrame(tick);
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, [target]);

  return <Text style={styles.scoreBig}>{display.toLocaleString()}</Text>;
};

export const GameOverScreen: React.FC<GameOverScreenProps> = ({
  score, bestScore, isNewBest, onPlayAgain, onHome,
}) => {
  const t = useT();
  useThemeTick();

  // Staggered-entry animation driver values
  const titleOpacity   = useRef(new Animated.Value(0)).current;
  const titleY         = useRef(new Animated.Value(-18)).current;
  const cardScale      = useRef(new Animated.Value(0.86)).current;
  const cardOpacity    = useRef(new Animated.Value(0)).current;
  const buttonsOpacity = useRef(new Animated.Value(0)).current;
  const buttonsY       = useRef(new Animated.Value(28)).current;
  const ribbonShine    = useRef(new Animated.Value(0)).current;
  const playPulse      = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    // Title → card → buttons, each flowing into the next
    const intro = Animated.sequence([
      Animated.parallel([
        Animated.timing(titleOpacity, { toValue: 1, duration: 360, useNativeDriver: true }),
        Animated.timing(titleY, {
          toValue: 0, duration: 420, easing: Easing.out(Easing.cubic), useNativeDriver: true,
        }),
      ]),
      Animated.parallel([
        Animated.spring(cardScale, { toValue: 1, friction: 7, tension: 100, useNativeDriver: true }),
        Animated.timing(cardOpacity, { toValue: 1, duration: 360, useNativeDriver: true }),
      ]),
      Animated.parallel([
        Animated.timing(buttonsOpacity, { toValue: 1, duration: 320, useNativeDriver: true }),
        Animated.timing(buttonsY, {
          toValue: 0, duration: 380, easing: Easing.out(Easing.cubic), useNativeDriver: true,
        }),
      ]),
    ]);
    intro.start();

    // Ribbon shimmer loops only when a new best was achieved.
    // The shimmer pulses scale + opacity subtly — nothing loud.
    let ribbonLoop: Animated.CompositeAnimation | null = null;
    if (isNewBest) {
      ribbonLoop = Animated.loop(
        Animated.sequence([
          Animated.timing(ribbonShine, { toValue: 1, duration: 1300, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
          Animated.timing(ribbonShine, { toValue: 0, duration: 1300, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
        ])
      );
      ribbonLoop.start();
    }

    // Primary CTA pulse — draws the eye to Play Again
    const pulse = Animated.loop(
      Animated.sequence([
        Animated.timing(playPulse, { toValue: 1.045, duration: 900, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
        Animated.timing(playPulse, { toValue: 1,     duration: 900, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
      ])
    );
    pulse.start();

    return () => {
      intro.stop();
      ribbonLoop?.stop();
      pulse.stop();
    };
  }, [isNewBest]);

  return (
    <LinearGradient colors={THEME.gradient} style={styles.root}>
      <View style={styles.centerWrap}>

        {/* ── Title ── */}
        <Animated.View
          style={[
            styles.titleWrap,
            { opacity: titleOpacity, transform: [{ translateY: titleY }] },
          ]}
        >
          <Text style={styles.title}>{t('gameOverTitle')}</Text>
          <View style={[styles.titleDivider, { backgroundColor: THEME.accent }]} />
        </Animated.View>

        {/* ── Score Card ── */}
        <Animated.View
          style={[
            styles.card,
            { opacity: cardOpacity, transform: [{ scale: cardScale }] },
          ]}
        >
          {isNewBest && (
            <Animated.View
              style={[
                styles.newBestRibbon,
                {
                  backgroundColor: THEME.accent,
                  shadowColor: THEME.accent,
                  opacity: ribbonShine.interpolate({
                    inputRange: [0, 1],
                    outputRange: [0.88, 1],
                  }),
                  transform: [{
                    scale: ribbonShine.interpolate({
                      inputRange: [0, 1],
                      outputRange: [1, 1.05],
                    }),
                  }],
                },
              ]}
            >
              <MaterialCommunityIcons name="crown" size={15} color="#1a0a08" />
              <Text style={styles.newBestRibbonText}>{t('newBest')}</Text>
            </Animated.View>
          )}

          <Text style={styles.cardLabel}>{t('scoreLabel').toUpperCase()}</Text>
          <RollingScore target={score} />

          <View style={[styles.cardDivider, { backgroundColor: THEME.accent }]} />

          <View style={styles.bestRow}>
            <MaterialCommunityIcons name="trophy" size={18} color={THEME.accent} />
            <Text style={styles.bestLabel}>{t('best')}</Text>
            <Text style={[styles.bestValue, { color: THEME.accent }]}>
              {bestScore.toLocaleString()}
            </Text>
          </View>
        </Animated.View>

        {/* ── Buttons ── */}
        <Animated.View
          style={[
            styles.buttonsWrap,
            { opacity: buttonsOpacity, transform: [{ translateY: buttonsY }] },
          ]}
        >
          <Animated.View style={{ transform: [{ scale: playPulse }], width: '100%' }}>
            <TouchableOpacity
              style={[
                styles.playButton,
                { backgroundColor: THEME.accent, shadowColor: THEME.accent },
              ]}
              onPress={onPlayAgain}
              activeOpacity={0.85}
            >
              <MaterialCommunityIcons name="refresh" size={24} color="#1a0a08" />
              <Text style={styles.playButtonText}>{t('playAgain')}</Text>
            </TouchableOpacity>
          </Animated.View>

          <TouchableOpacity style={styles.homeButton} onPress={onHome} activeOpacity={0.7}>
            <MaterialCommunityIcons name="home" size={20} color="rgba(255,255,255,0.85)" />
            <Text style={styles.homeButtonText}>{t('homeUpper')}</Text>
          </TouchableOpacity>
        </Animated.View>

      </View>
    </LinearGradient>
  );
};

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

  // ─── Title ───
  titleWrap: {
    alignItems: 'center',
    marginBottom: 30,
  },
  title: {
    fontSize: 36,
    fontWeight: '900',
    color: '#FFFFFF',
    letterSpacing: 5,
    textShadowColor: 'rgba(0,0,0,0.5)',
    textShadowOffset: { width: 0, height: 4 },
    textShadowRadius: 14,
  },
  titleDivider: {
    width: 70,
    height: 3,
    borderRadius: 2,
    marginTop: 10,
    opacity: 0.7,
  },

  // ─── Card ───
  card: {
    width: '100%',
    maxWidth: 340,
    backgroundColor: 'rgba(0,0,0,0.42)',
    borderRadius: 22,
    paddingHorizontal: 28,
    paddingVertical: 28,
    alignItems: 'center',
    marginBottom: 34,
    borderWidth: 1.5,
    borderColor: 'rgba(255,255,255,0.08)',
    shadowColor: '#000',
    shadowOpacity: 0.35,
    shadowOffset: { width: 0, height: 8 },
    shadowRadius: 18,
    elevation: 8,
    position: 'relative',
  },
  newBestRibbon: {
    position: 'absolute',
    top: -14,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 16,
    shadowOpacity: 0.65,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 0 },
    elevation: 10,
  },
  newBestRibbonText: {
    fontSize: 11,
    fontWeight: '900',
    color: '#1a0a08',
    letterSpacing: 2,
    marginLeft: 6,
  },
  cardLabel: {
    fontSize: 11,
    fontWeight: '800',
    color: 'rgba(255,255,255,0.55)',
    letterSpacing: 3,
    marginBottom: 10,
    marginTop: 8,
  },
  scoreBig: {
    fontSize: 56,
    fontWeight: '900',
    color: '#FFFFFF',
    letterSpacing: 1,
    includeFontPadding: false,
    textShadowColor: 'rgba(0,0,0,0.45)',
    textShadowOffset: { width: 0, height: 3 },
    textShadowRadius: 10,
  },
  cardDivider: {
    width: '55%',
    height: 1,
    opacity: 0.32,
    marginVertical: 18,
  },
  bestRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  bestLabel: {
    fontSize: 13,
    fontWeight: '800',
    color: 'rgba(255,255,255,0.65)',
    letterSpacing: 2,
    marginHorizontal: 8,
  },
  bestValue: {
    fontSize: 22,
    fontWeight: '900',
    includeFontPadding: false,
  },

  // ─── Buttons ───
  buttonsWrap: {
    width: '100%',
    maxWidth: 340,
    alignItems: 'center',
  },
  playButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 18,
    borderRadius: 28,
    width: '100%',
    elevation: 8,
    shadowOpacity: 0.5,
    shadowOffset: { width: 0, height: 5 },
    shadowRadius: 16,
    marginBottom: 14,
  },
  playButtonText: {
    fontSize: 20,
    fontWeight: '900',
    color: '#1a0a08',
    letterSpacing: 5,
    marginLeft: 10,
  },
  homeButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 32,
    paddingVertical: 12,
    borderRadius: 24,
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.15)',
  },
  homeButtonText: {
    fontSize: 14,
    fontWeight: '700',
    color: 'rgba(255,255,255,0.85)',
    letterSpacing: 2.5,
    marginLeft: 8,
  },
});
