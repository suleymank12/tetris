import React, { useEffect, useMemo, useRef } from 'react';
import { View, Animated, StyleSheet, Dimensions } from 'react-native';
import { THEME, useThemeTick } from '../constants/theme';

/**
 * Ambient background particles keyed to the active palette. Rendered at the
 * screen root, beneath all gameplay UI. Intentionally calm — slow motion,
 * low opacity, small footprint — so it sets mood without pulling focus.
 *
 * Only palettes that declare `ambient` get particles (currently Cosmos, Neon,
 * Arctic). Other palettes render nothing.
 *
 * Both ThemeAmbient and Particle are memoized, and every interpolation is
 * hoisted into useMemo — without this, App.tsx re-renders (every drag frame,
 * every score change) would cascade through all ~14 particles rebuilding 42
 * fresh AnimatedInterpolation bindings per frame. That cascade was the root
 * cause of per-theme stutter on particle themes.
 */

const { width: SCREEN_W, height: SCREEN_H } = Dimensions.get('window');

interface ParticleSpec {
  startX: number;
  startY: number;
  endY: number;
  size: number;
  duration: number;
  delay: number;
  drift: number;    // horizontal drift during travel (stars/snow)
  peakOpacity: number;
}

function specsFor(kind: 'stars' | 'snow' | 'pulse', count: number): ParticleSpec[] {
  const rand = (a: number, b: number) => a + Math.random() * (b - a);

  if (kind === 'stars') {
    return Array.from({ length: count }, () => ({
      startX: rand(0, SCREEN_W),
      startY: rand(-30, SCREEN_H),
      endY: -40,
      size: rand(2, 3.5),
      duration: rand(12000, 22000),
      delay: rand(0, 9000),
      drift: rand(-6, 6),
      peakOpacity: rand(0.35, 0.9),
    }));
  }

  if (kind === 'snow') {
    return Array.from({ length: count }, () => ({
      startX: rand(0, SCREEN_W),
      startY: rand(-60, 0),
      endY: SCREEN_H + 40,
      size: rand(2.5, 5),
      duration: rand(10000, 18000),
      delay: rand(0, 8000),
      drift: rand(-40, 40),
      peakOpacity: rand(0.4, 0.85),
    }));
  }

  // pulse — slow breathing dots, mostly stationary. Scattered loosely.
  return Array.from({ length: count }, () => ({
    startX: rand(0, SCREEN_W),
    startY: rand(0, SCREEN_H),
    endY: rand(0, SCREEN_H),
    size: rand(3, 5),
    duration: rand(3500, 6000),
    delay: rand(0, 4500),
    drift: 0,
    peakOpacity: rand(0.2, 0.55),
  }));
}

const ParticleInner: React.FC<{
  kind: 'stars' | 'snow' | 'pulse';
  color: string;
  spec: ParticleSpec;
}> = ({ kind, color, spec }) => {
  const t = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.delay(spec.delay),
        Animated.timing(t, {
          toValue: 1,
          duration: spec.duration,
          useNativeDriver: true,
        }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [spec.delay, spec.duration, t]);

  // Hoist every interpolation into useMemo so identical references are
  // returned across re-renders. Without these, each parent render would
  // create fresh AnimatedInterpolation objects that the native driver has
  // to bind/unbind — the actual source of the per-theme stutter.
  const translateY = useMemo(
    () => t.interpolate({ inputRange: [0, 1], outputRange: [spec.startY, spec.endY] }),
    [t, spec.startY, spec.endY]
  );
  const translateX = useMemo(
    () => t.interpolate({ inputRange: [0, 1], outputRange: [0, spec.drift] }),
    [t, spec.drift]
  );
  const opacity = useMemo(
    () =>
      kind === 'pulse'
        ? t.interpolate({
            inputRange: [0, 0.5, 1],
            outputRange: [0, spec.peakOpacity, 0],
          })
        : t.interpolate({
            inputRange: [0, 0.15, 0.85, 1],
            outputRange: [0, spec.peakOpacity, spec.peakOpacity, 0],
          }),
    [t, kind, spec.peakOpacity]
  );

  return (
    <Animated.View
      style={{
        position: 'absolute',
        left: spec.startX,
        top: 0,
        width: spec.size,
        height: spec.size,
        borderRadius: spec.size / 2,
        backgroundColor: color,
        opacity,
        transform: [{ translateY }, { translateX }],
      }}
    />
  );
};

const Particle = React.memo(ParticleInner);

const ThemeAmbientInner: React.FC = () => {
  useThemeTick(); // regenerate specs when palette swaps
  const ambient = THEME.ambient;

  // Keep the spec list stable across re-renders within a single palette, so
  // particles don't jump when the parent re-renders for unrelated reasons.
  // Regenerated only when palette kind changes.
  const specs = useMemo(() => {
    if (!ambient) return [];
    // Lowered default counts — 14 was visibly stuttery on mid-range phones;
    // 10 feels almost identical but halves the native binding cost.
    const defaultCount = ambient.kind === 'pulse' ? 8 : 10;
    return specsFor(ambient.kind, ambient.count ?? defaultCount);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ambient?.kind]);

  if (!ambient || specs.length === 0) return null;

  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      {specs.map((spec, i) => (
        <Particle
          key={`${ambient.kind}-${i}`}
          kind={ambient.kind}
          color={ambient.color}
          spec={spec}
        />
      ))}
    </View>
  );
};

// Memoize the whole component — App.tsx re-renders on every drag frame,
// every score change, every block change. Without this wrapper all particles
// re-render in lockstep with the game state even though their inputs never
// change.
export const ThemeAmbient = React.memo(ThemeAmbientInner);
