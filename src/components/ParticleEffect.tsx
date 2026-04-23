import React, { useEffect, useRef } from 'react';
import { View, Animated, StyleSheet } from 'react-native';
import { CELL_SIZE } from '../constants/theme';

interface Particle {
  id: string;
  x: number;
  y: number;
  color: string;
}

interface ParticleEffectProps {
  particles: Particle[];
}

// Max particle bursts — fewer mount = less JS work during clear
const MAX_PARTICLES = 6;

/** Renders animated particles that burst outward from cleared cells */
export const ParticleEffect: React.FC<ParticleEffectProps> = ({ particles }) => {
  if (particles.length === 0) return null;

  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      {particles.map((p) => (
        <ParticleBurst key={p.id} x={p.x} y={p.y} color={p.color} />
      ))}
    </View>
  );
};

const BURST_COUNT = 3;

/** A single cell's particle burst — tiny dots that fly outward */
const ParticleBurst: React.FC<{ x: number; y: number; color: string }> = ({ x, y, color }) => {
  const anims = useRef(
    Array.from({ length: BURST_COUNT }, () => ({
      pos: new Animated.ValueXY({ x: 0, y: 0 }),
      opacity: new Animated.Value(1),
    }))
  ).current;

  useEffect(() => {
    const animations = anims.map((a, i) => {
      const angle = (Math.PI * 2 * i) / BURST_COUNT + Math.random() * 0.6;
      const distance = 16 + Math.random() * 22;

      return Animated.parallel([
        Animated.timing(a.pos, {
          toValue: {
            x: Math.cos(angle) * distance,
            y: Math.sin(angle) * distance - 8,
          },
          duration: 220,
          useNativeDriver: true,
        }),
        Animated.timing(a.opacity, {
          toValue: 0,
          duration: 240,
          useNativeDriver: true,
        }),
      ]);
    });

    const composite = Animated.stagger(12, animations);
    composite.start();
    return () => composite.stop();
  }, []);

  const centerX = x * CELL_SIZE + CELL_SIZE / 2;
  const centerY = y * CELL_SIZE + CELL_SIZE / 2;

  return (
    <>
      {anims.map((a, i) => (
        <Animated.View
          key={i}
          style={[
            styles.particle,
            {
              backgroundColor: color,
              left: centerX - 3,
              top: centerY - 3,
              opacity: a.opacity,
              transform: [
                { translateX: a.pos.x },
                { translateY: a.pos.y },
              ],
            },
          ]}
        />
      ))}
    </>
  );
};

const styles = StyleSheet.create({
  particle: {
    position: 'absolute',
    width: 5,
    height: 5,
    borderRadius: 2.5,
    zIndex: 100,
    elevation: 100,
  },
});

/** Helper to create particle data from cleared cells — samples evenly when too many */
export const createParticles = (
  cleared: { row: number; col: number; color: string }[]
): Particle[] => {
  // If many cells cleared (2+ lines), sample down to MAX_PARTICLES
  let selected = cleared;
  if (cleared.length > MAX_PARTICLES) {
    const step = cleared.length / MAX_PARTICLES;
    selected = [];
    for (let i = 0; i < MAX_PARTICLES; i++) {
      selected.push(cleared[Math.floor(i * step)]);
    }
  }

  return selected.map((c, i) => ({
    id: `particle_${c.col}_${c.row}_${Date.now()}_${i}`,
    x: c.col,
    y: c.row,
    color: c.color,
  }));
};
