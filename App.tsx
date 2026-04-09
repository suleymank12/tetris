import { StatusBar } from 'expo-status-bar';
import * as NavigationBar from 'expo-navigation-bar';
import React, { useRef, useState, useCallback, useMemo, useEffect } from 'react';
import {
  StyleSheet, Text, View, TouchableOpacity, Platform, Animated,
  Modal, Switch,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Board, BoardRef, GhostPosition } from './src/components/Board';
import { DraggableBlock } from './src/components/DraggableBlock';
import { useGameState, setHapticEnabled as setGameHaptic } from './src/hooks/useGameState';
import { THEME, BOARD_SIZE, CELL_SIZE, BOARD_PADDING, DRAG_Y_OFFSET } from './src/constants/theme';
import { InstanceShape } from './src/constants/shapes';
import { HomeScreen } from './src/screens/HomeScreen';
import { soundManager } from './src/utils/SoundManager';
import { LinearGradient } from 'expo-linear-gradient';

const SOUND_PREF_KEY = '@block_puzzle_sound';
const MUSIC_PREF_KEY = '@block_puzzle_music';
const HAPTIC_PREF_KEY = '@block_puzzle_haptic';

interface DragState {
  shape: InstanceShape;
  currentPageX: number;
  currentPageY: number;
  touchOffsetX: number;
  touchOffsetY: number;
}

// ─── Animated combo badge ───
const ComboBadge: React.FC<{ combo: number }> = ({ combo }) => {
  const scaleAnim = useRef(new Animated.Value(0)).current;
  const prevCombo = useRef(0);

  useEffect(() => {
    if (combo > 1 && combo !== prevCombo.current) {
      scaleAnim.setValue(0);
      Animated.spring(scaleAnim, {
        toValue: 1,
        friction: 4,
        tension: 160,
        useNativeDriver: true,
      }).start();
    } else if (combo <= 1) {
      Animated.timing(scaleAnim, {
        toValue: 0,
        duration: 200,
        useNativeDriver: true,
      }).start();
    }
    prevCombo.current = combo;
  }, [combo]);

  return (
    <Animated.View
      style={[
        styles.comboBadge,
        { opacity: scaleAnim, transform: [{ scale: scaleAnim }] },
      ]}
      pointerEvents="none"
    >
      <Text style={styles.comboMultiplier}>×{combo}</Text>
      <Text style={styles.comboText}> COMBO</Text>
    </Animated.View>
  );
};

// ─── Animated score counter ───
const AnimatedScore: React.FC<{ score: number }> = ({ score }) => {
  const bounceAnim = useRef(new Animated.Value(1)).current;
  const prevScore = useRef(score);

  useEffect(() => {
    if (score !== prevScore.current) {
      prevScore.current = score;
      bounceAnim.setValue(1.25);
      Animated.spring(bounceAnim, {
        toValue: 1,
        friction: 3,
        tension: 200,
        useNativeDriver: true,
      }).start();
    }
  }, [score]);

  return (
    <Animated.Text style={[styles.scoreValue, { transform: [{ scale: bounceAnim }] }]}>
      {score}
    </Animated.Text>
  );
};

// ─── Settings Modal ───
const SettingsModal: React.FC<{
  visible: boolean;
  soundEnabled: boolean;
  musicEnabled: boolean;
  hapticEnabled: boolean;
  onToggleSound: (val: boolean) => void;
  onToggleMusic: (val: boolean) => void;
  onToggleHaptic: (val: boolean) => void;
  onClose: () => void;
}> = ({ visible, soundEnabled, musicEnabled, hapticEnabled, onToggleSound, onToggleMusic, onToggleHaptic, onClose }) => (
  <Modal visible={visible} transparent animationType="fade">
    <View style={styles.modalOverlay}>
      <View style={styles.modalCard}>
        <Text style={styles.modalTitle}>Settings</Text>

        <View style={styles.settingRow}>
          <View style={styles.settingLabelWrap}>
            <MaterialCommunityIcons
              name={soundEnabled ? 'volume-high' : 'volume-off'}
              size={22}
              color="#fff"
            />
            <Text style={styles.settingLabel}>Sound Effects</Text>
          </View>
          <Switch
            value={soundEnabled}
            onValueChange={onToggleSound}
            trackColor={{ false: 'rgba(255,255,255,0.15)', true: 'rgba(255,215,0,0.4)' }}
            thumbColor={soundEnabled ? '#FFD700' : '#888'}
          />
        </View>

        <View style={styles.settingRow}>
          <View style={styles.settingLabelWrap}>
            <MaterialCommunityIcons
              name={musicEnabled ? 'music' : 'music-off'}
              size={22}
              color="#fff"
            />
            <Text style={styles.settingLabel}>Music</Text>
          </View>
          <Switch
            value={musicEnabled}
            onValueChange={onToggleMusic}
            trackColor={{ false: 'rgba(255,255,255,0.15)', true: 'rgba(255,215,0,0.4)' }}
            thumbColor={musicEnabled ? '#FFD700' : '#888'}
          />
        </View>

        <View style={styles.settingRow}>
          <View style={styles.settingLabelWrap}>
            <MaterialCommunityIcons
              name={hapticEnabled ? 'vibrate' : 'vibrate-off'}
              size={22}
              color="#fff"
            />
            <Text style={styles.settingLabel}>Vibration</Text>
          </View>
          <Switch
            value={hapticEnabled}
            onValueChange={onToggleHaptic}
            trackColor={{ false: 'rgba(255,255,255,0.15)', true: 'rgba(255,215,0,0.4)' }}
            thumbColor={hapticEnabled ? '#FFD700' : '#888'}
          />
        </View>

        <TouchableOpacity style={styles.modalCloseBtn} onPress={onClose} activeOpacity={0.7}>
          <Text style={styles.modalCloseBtnText}>Done</Text>
        </TouchableOpacity>
      </View>
    </View>
  </Modal>
);

// ─── Main App ───
export default function App() {
  const [screen, setScreen] = useState<'home' | 'game'>('home');
  const [settingsVisible, setSettingsVisible] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [musicEnabled, setMusicEnabled] = useState(true);
  const [hapticEnabled, setHapticEnabled] = useState(true);
  const [isPaused, setIsPaused] = useState(false);

  const {
    grid, score, bestScore, blocks, isGameOver, justCleared,
    combo, scorePopups,
    checkPlacementValid, placeBlock, restart,
  } = useGameState();

  const boardRef = useRef<BoardRef>(null);
  const boardLayoutRef = useRef({ x: 0, y: 0, width: 0, height: 0 });
  const [dragState, setDragState] = useState<DragState | null>(null);

  // Init sound + load preference
  useEffect(() => {
    soundManager.init().then(() => {
      // Start music if on game screen
      if (musicEnabled) {
        soundManager.startMusic();
      }
    });

    AsyncStorage.getItem(SOUND_PREF_KEY).then((val) => {
      if (val !== null) {
        const enabled = val === 'true';
        setSoundEnabled(enabled);
        soundManager.enabled = enabled;
      }
    });

    AsyncStorage.getItem(MUSIC_PREF_KEY).then((val) => {
      if (val !== null) {
        const enabled = val === 'true';
        setMusicEnabled(enabled);
        soundManager.musicEnabled = enabled;
      }
    });

    AsyncStorage.getItem(HAPTIC_PREF_KEY).then((val) => {
      if (val !== null) {
        const enabled = val === 'true';
        setHapticEnabled(enabled);
        setGameHaptic(enabled);
      }
    });

    // Hide Android navigation bar aggressively
    if (Platform.OS === 'android') {
      NavigationBar.setPositionAsync('absolute');
      NavigationBar.setVisibilityAsync('hidden');

      const { AppState } = require('react-native');
      const sub = AppState.addEventListener('change', (state: string) => {
        if (state === 'active') {
          NavigationBar.setPositionAsync('absolute');
          NavigationBar.setVisibilityAsync('hidden');
        }
      });
      return () => sub.remove();
    }
  }, []);

  const toggleSound = useCallback((val: boolean) => {
    setSoundEnabled(val);
    soundManager.enabled = val;
    AsyncStorage.setItem(SOUND_PREF_KEY, val.toString());
  }, []);

  const toggleMusic = useCallback((val: boolean) => {
    setMusicEnabled(val);
    soundManager.musicEnabled = val;
    AsyncStorage.setItem(MUSIC_PREF_KEY, val.toString());
  }, []);

  const toggleHaptic = useCallback((val: boolean) => {
    setHapticEnabled(val);
    setGameHaptic(val);
    AsyncStorage.setItem(HAPTIC_PREF_KEY, val.toString());
  }, []);

  const screenToGrid = useCallback(
    (pageX: number, pageY: number, offsetX: number, offsetY: number) => {
      const b = boardLayoutRef.current;
      const blockX = pageX - offsetX;
      const blockY = pageY - DRAG_Y_OFFSET - offsetY;
      return {
        cellX: Math.round((blockX - b.x) / CELL_SIZE),
        cellY: Math.round((blockY - b.y) / CELL_SIZE),
      };
    },
    []
  );

  const ghost: GhostPosition | null = useMemo(() => {
    if (!dragState) return null;
    const { cellX, cellY } = screenToGrid(
      dragState.currentPageX, dragState.currentPageY,
      dragState.touchOffsetX, dragState.touchOffsetY
    );
    if (checkPlacementValid(dragState.shape, cellX, cellY, grid)) {
      return {
        startX: cellX, startY: cellY,
        matrix: dragState.shape.matrix,
        color: THEME.jellyColors[dragState.shape.colorIndex],
      };
    }
    return null;
  }, [dragState, grid, screenToGrid, checkPlacementValid]);

  const handleDragStart = useCallback(
    async (shape: InstanceShape, pageX: number, pageY: number, _lx: number, _ly: number) => {
      const layout = await boardRef.current?.measureBoard();
      if (layout) boardLayoutRef.current = layout;
      const offsetX = (shape.matrix[0].length * CELL_SIZE) / 2;
      const offsetY = (shape.matrix.length * CELL_SIZE) / 2;
      setDragState({ shape, currentPageX: pageX, currentPageY: pageY, touchOffsetX: offsetX, touchOffsetY: offsetY });
    },
    []
  );

  const handleDragMove = useCallback((pageX: number, pageY: number) => {
    setDragState((prev) => prev ? { ...prev, currentPageX: pageX, currentPageY: pageY } : null);
  }, []);

  const handleDragEnd = useCallback(
    (pageX: number, pageY: number) => {
      setDragState((current) => {
        if (current) {
          const { cellX, cellY } = screenToGrid(pageX, pageY, current.touchOffsetX, current.touchOffsetY);
          placeBlock(current.shape, cellX, cellY);
        }
        return null;
      });
    },
    [screenToGrid, placeBlock]
  );

  const handlePlay = useCallback(() => {
    restart();
    setIsPaused(false);
    setScreen('game');
    soundManager.startMusic();
  }, [restart]);

  const handleBackToHome = useCallback(() => {
    setIsPaused(false);
    setScreen('home');
    soundManager.stopMusic();
  }, []);

  const floatingLeft = dragState ? dragState.currentPageX - dragState.touchOffsetX : 0;
  const floatingTop = dragState ? dragState.currentPageY - DRAG_Y_OFFSET - dragState.touchOffsetY : 0;

  // ──────── Home Screen ────────
  if (screen === 'home') {
    return (
      <>
        <StatusBar style="light" translucent />
        <HomeScreen
          bestScore={bestScore}
          onPlay={handlePlay}
          onSettings={() => setSettingsVisible(true)}
        />
        <SettingsModal
          visible={settingsVisible}
          soundEnabled={soundEnabled}
          musicEnabled={musicEnabled}
          hapticEnabled={hapticEnabled}
          onToggleSound={toggleSound}
          onToggleMusic={toggleMusic}
          onToggleHaptic={toggleHaptic}
          onClose={() => setSettingsVisible(false)}
        />
      </>
    );
  }

  // ──────── Game Screen ────────
  return (
    <LinearGradient colors={['#8B1A10', '#B8382F', '#C04030']} style={styles.root}>
      <StatusBar style="light" translucent />

      {/* ── Header ── */}
      <View style={styles.header}>
        <View style={styles.headerLeft}>
          <TouchableOpacity onPress={() => setIsPaused(true)} style={styles.pauseButton} activeOpacity={0.7}>
            <MaterialCommunityIcons name="pause" size={24} color="#fff" />
          </TouchableOpacity>
          <View>
            <Text style={styles.title}>Grid Fit</Text>
            {bestScore > 0 && (
              <Text style={styles.bestScoreText}>BEST  {bestScore}</Text>
            )}
          </View>
        </View>
        <View style={styles.headerRight}>
          <TouchableOpacity
            onPress={() => setSettingsVisible(true)}
            style={styles.soundToggle}
            activeOpacity={0.7}
          >
            <MaterialCommunityIcons
              name={soundEnabled ? 'volume-high' : 'volume-off'}
              size={20}
              color="rgba(255,255,255,0.6)"
            />
          </TouchableOpacity>
          <View style={styles.scoreBoard}>
            <Text style={styles.scoreLabel}>SCORE</Text>
            <AnimatedScore score={score} />
          </View>
        </View>
      </View>

      {/* ── Combo Badge ── */}
      <ComboBadge combo={combo} />

      {/* ── Board ── */}
      <View style={styles.boardContainer}>
        <Board
          ref={boardRef}
          grid={grid}
          justCleared={justCleared}
          ghost={ghost}
          combo={combo}
          scorePopups={scorePopups}
        />
        {isGameOver && (
          <View style={styles.gameOverOverlay}>
            <Text style={styles.gameOverText}>No Moves Left!</Text>
            <Text style={styles.finalScoreText}>Score: {score}</Text>
            {score >= bestScore && score > 0 && (
              <View style={styles.newBestRow}>
                <MaterialCommunityIcons name="trophy" size={20} color="#FFD700" />
                <Text style={styles.newBestText}> NEW BEST!</Text>
              </View>
            )}
            <TouchableOpacity style={styles.restartButton} onPress={restart}>
              <Text style={styles.restartButtonText}>PLAY AGAIN</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.homeButton} onPress={handleBackToHome}>
              <Text style={styles.homeButtonText}>HOME</Text>
            </TouchableOpacity>
          </View>
        )}
      </View>

      {/* ── Block Tray (fixed 3 slots) ── */}
      <View style={styles.tray}>
        {[0, 1, 2].map((index) => {
          const block = blocks[index] ?? null;
          const isDragging = block ? dragState?.shape.instanceId === block.instanceId : false;
          return (
            <View key={`slot-${index}`} style={styles.blockSlot}>
              {block && (
                <DraggableBlock
                  shape={block}
                  hidden={isDragging}
                  onDragStart={handleDragStart}
                  onDragMove={handleDragMove}
                  onDragEnd={handleDragEnd}
                />
              )}
            </View>
          );
        })}
      </View>

      {/* ── Floating portal ── */}
      {dragState && (
        <View style={[styles.floatingBlock, { left: floatingLeft, top: floatingTop }]} pointerEvents="none">
          <DraggableBlock.RenderShape shape={dragState.shape} />
        </View>
      )}

      {/* Settings Modal */}
      <SettingsModal
        visible={settingsVisible}
        soundEnabled={soundEnabled}
        musicEnabled={musicEnabled}
        hapticEnabled={hapticEnabled}
        onToggleSound={toggleSound}
        onToggleMusic={toggleMusic}
        onToggleHaptic={toggleHaptic}
        onClose={() => setSettingsVisible(false)}
      />

      {/* ── Pause Overlay ── */}
      {isPaused && (
        <View style={styles.pauseOverlay}>
          <View style={styles.pauseCard}>
            <Text style={styles.pauseTitle}>PAUSED</Text>
            <TouchableOpacity style={styles.pauseResumeBtn} onPress={() => setIsPaused(false)} activeOpacity={0.8}>
              <MaterialCommunityIcons name="play" size={22} color="#1a0a08" />
              <Text style={styles.pauseResumeTxt}>Resume</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.pauseSecondaryBtn} onPress={() => { restart(); setIsPaused(false); }} activeOpacity={0.7}>
              <MaterialCommunityIcons name="restart" size={18} color="rgba(255,255,255,0.8)" />
              <Text style={styles.pauseSecondaryTxt}>Restart</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.pauseSecondaryBtn} onPress={handleBackToHome} activeOpacity={0.7}>
              <MaterialCommunityIcons name="home" size={18} color="rgba(255,255,255,0.8)" />
              <Text style={styles.pauseSecondaryTxt}>Home</Text>
            </TouchableOpacity>
          </View>
        </View>
      )}
    </LinearGradient>
  );
}

// ──────────────────── Styles ────────────────────
const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: THEME.background,
  },

  // ─── Header ───
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingTop: 48,
    paddingBottom: 8,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  headerRight: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  pauseButton: {
    padding: 8,
    marginRight: 6,
    backgroundColor: 'rgba(0,0,0,0.25)',
    borderRadius: 12,
  },
  title: {
    fontSize: 24,
    fontWeight: '900',
    color: THEME.text,
    letterSpacing: 1,
  },
  bestScoreText: {
    fontSize: 10,
    fontWeight: '700',
    color: 'rgba(255,255,255,0.5)',
    letterSpacing: 1.5,
    marginTop: 1,
  },
  soundToggle: {
    padding: 8,
    marginRight: 8,
  },
  scoreBoard: {
    backgroundColor: 'rgba(0,0,0,0.35)',
    paddingHorizontal: 18,
    paddingVertical: 8,
    borderRadius: 16,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: 'rgba(255,215,0,0.2)',
  },
  scoreLabel: {
    fontSize: 9,
    fontWeight: '800',
    color: 'rgba(255,255,255,0.5)',
    letterSpacing: 1.5,
  },
  scoreValue: {
    fontSize: 24,
    fontWeight: '900',
    color: THEME.scoreText,
    textShadowColor: 'rgba(255,215,0,0.35)',
    textShadowOffset: { width: 0, height: 0 },
    textShadowRadius: 8,
  },

  // ─── Combo ───
  comboBadge: {
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(0,0,0,0.45)',
    paddingHorizontal: 18,
    paddingVertical: 6,
    borderRadius: 20,
    marginBottom: 4,
    borderWidth: 1,
    borderColor: 'rgba(255,215,0,0.3)',
  },
  comboMultiplier: {
    fontSize: 18,
    fontWeight: '900',
    color: '#FFD700',
    textShadowColor: 'rgba(255,215,0,0.6)',
    textShadowOffset: { width: 0, height: 0 },
    textShadowRadius: 8,
  },
  comboText: {
    fontSize: 14,
    fontWeight: '800',
    color: 'rgba(255,255,255,0.85)',
    letterSpacing: 1,
    textShadowColor: 'rgba(0,0,0,0.3)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 3,
  },

  // ─── Board ───
  boardContainer: {
    alignSelf: 'center',
    width: BOARD_SIZE + BOARD_PADDING * 2,
    height: BOARD_SIZE + BOARD_PADDING * 2,
    backgroundColor: THEME.boardBackground,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOpacity: 0.35,
    shadowOffset: { width: 0, height: 6 },
    shadowRadius: 16,
    elevation: 8,
    position: 'relative',
    borderWidth: 1.5,
    borderColor: 'rgba(255,215,0,0.12)',
  },

  // ─── Game Over ───
  gameOverOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(30, 10, 8, 0.92)',
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  gameOverText: {
    fontSize: 28,
    fontWeight: '900',
    color: THEME.text,
    marginBottom: 8,
  },
  finalScoreText: {
    fontSize: 20,
    fontWeight: '700',
    color: 'rgba(255,255,255,0.7)',
    marginBottom: 6,
  },
  newBestRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 20,
  },
  newBestText: {
    fontSize: 18,
    fontWeight: '900',
    color: '#FFD700',
    textShadowColor: 'rgba(255,215,0,0.5)',
    textShadowOffset: { width: 0, height: 0 },
    textShadowRadius: 10,
  },
  restartButton: {
    backgroundColor: THEME.accent,
    paddingHorizontal: 30,
    paddingVertical: 14,
    borderRadius: 25,
    elevation: 4,
    marginBottom: 12,
  },
  restartButtonText: {
    color: '#1a0a08',
    fontSize: 16,
    fontWeight: 'bold',
    letterSpacing: 1,
  },
  homeButton: {
    backgroundColor: 'rgba(255,255,255,0.12)',
    paddingHorizontal: 30,
    paddingVertical: 12,
    borderRadius: 25,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.15)',
  },
  homeButtonText: {
    color: 'rgba(255,255,255,0.7)',
    fontSize: 14,
    fontWeight: '700',
    letterSpacing: 1,
  },

  // ─── Tray (fixed slots) ───
  tray: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    width: '100%',
    paddingHorizontal: 4,
  },
  blockSlot: {
    alignItems: 'center',
    justifyContent: 'center',
    flex: 1,
    overflow: 'hidden',
  },

  // ─── Floating (dragging) ───
  floatingBlock: {
    position: 'absolute',
    zIndex: 9999,
    elevation: 9999,
    shadowColor: '#000',
    shadowOpacity: 0.4,
    shadowOffset: { width: 0, height: 8 },
    shadowRadius: 12,
    transform: [{ scale: 1.05 }],
  },

  // ─── Settings Modal ───
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.6)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalCard: {
    backgroundColor: '#3D1410',
    borderRadius: 20,
    paddingHorizontal: 28,
    paddingVertical: 30,
    width: '80%',
    maxWidth: 340,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
    elevation: 10,
    shadowColor: '#000',
    shadowOpacity: 0.4,
    shadowRadius: 20,
    shadowOffset: { width: 0, height: 8 },
  },
  modalTitle: {
    fontSize: 22,
    fontWeight: '900',
    color: '#fff',
    letterSpacing: 2,
    marginBottom: 24,
  },
  settingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    width: '100%',
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255,255,255,0.08)',
    marginBottom: 20,
  },
  settingLabelWrap: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  settingLabel: {
    fontSize: 16,
    fontWeight: '600',
    color: '#fff',
    marginLeft: 10,
  },
  modalCloseBtn: {
    backgroundColor: THEME.accent,
    paddingHorizontal: 40,
    paddingVertical: 12,
    borderRadius: 25,
  },
  modalCloseBtnText: {
    fontSize: 16,
    fontWeight: '800',
    color: '#1a0a08',
    letterSpacing: 1,
  },

  // ─── Pause Overlay ───
  pauseOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(0,0,0,0.65)',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 5000,
    elevation: 5000,
  },
  pauseCard: {
    backgroundColor: '#3D1410',
    borderRadius: 24,
    paddingHorizontal: 36,
    paddingVertical: 32,
    width: '75%',
    maxWidth: 320,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
  },
  pauseTitle: {
    fontSize: 28,
    fontWeight: '900',
    color: '#fff',
    letterSpacing: 4,
    marginBottom: 28,
  },
  pauseResumeBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FFD700',
    paddingHorizontal: 36,
    paddingVertical: 14,
    borderRadius: 25,
    width: '100%',
    marginBottom: 14,
  },
  pauseResumeTxt: {
    fontSize: 18,
    fontWeight: '800',
    color: '#1a0a08',
    marginLeft: 8,
    letterSpacing: 1,
  },
  pauseSecondaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.08)',
    paddingHorizontal: 24,
    paddingVertical: 11,
    borderRadius: 22,
    width: '100%',
    marginBottom: 10,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
  },
  pauseSecondaryTxt: {
    fontSize: 15,
    fontWeight: '600',
    color: 'rgba(255,255,255,0.8)',
    marginLeft: 8,
  },
});
