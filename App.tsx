import { StatusBar } from 'expo-status-bar';
import * as NavigationBar from 'expo-navigation-bar';
import React, { useRef, useState, useCallback, useMemo, useEffect } from 'react';
import {
  StyleSheet, Text, View, TouchableOpacity, Platform, Animated,
  Modal, Switch, AppState,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Board, BoardRef, GhostPosition } from './src/components/Board';
import { DraggableBlock } from './src/components/DraggableBlock';
import { useGameState } from './src/hooks/useGameState';
import { THEME, BOARD_SIZE, CELL_SIZE, BOARD_PADDING, DRAG_Y_OFFSET, useThemeTick, nextPalette } from './src/constants/theme';
import { InstanceShape } from './src/constants/shapes';
import { HomeScreen } from './src/screens/HomeScreen';
import { GameOverScreen } from './src/screens/GameOverScreen';
import { soundManager } from './src/utils/SoundManager';
import { adsManager } from './src/utils/AdsManager';
import { LinearGradient } from 'expo-linear-gradient';
import { useT, setLang, getLang, Lang } from './src/i18n';

const SOUND_PREF_KEY = '@block_puzzle_sound';
const MUSIC_PREF_KEY = '@block_puzzle_music';
const LANG_PREF_KEY = '@block_puzzle_lang';

interface DragState {
  shape: InstanceShape;
  currentPageX: number;
  currentPageY: number;
  touchOffsetX: number;
  touchOffsetY: number;
}

// ─── Animated score counter — tweens displayed number from old → new via rAF ───
const AnimatedScore: React.FC<{ score: number }> = ({ score }) => {
  const [display, setDisplay] = useState(score);
  const displayRef = useRef(score);
  const bounceAnim = useRef(new Animated.Value(1)).current;
  const rafRef = useRef<number | null>(null);

  useEffect(() => {
    const from = displayRef.current;
    if (score === from) return;

    // Subtle pop on every change
    bounceAnim.setValue(1.18);
    Animated.spring(bounceAnim, {
      toValue: 1,
      friction: 4,
      tension: 220,
      useNativeDriver: true,
    }).start();

    // Cancel any in-flight tween
    if (rafRef.current != null) cancelAnimationFrame(rafRef.current);

    const diff = score - from;
    // Longer counts for bigger jumps, capped so it never feels sluggish
    const duration = Math.min(550, 220 + Math.abs(diff) * 3);
    const startTime = Date.now();

    const tick = () => {
      const elapsed = Date.now() - startTime;
      const progress = Math.min(1, elapsed / duration);
      // easeOut quad — fast start, gentle settle
      const eased = 1 - (1 - progress) * (1 - progress);
      const value = Math.round(from + diff * eased);
      displayRef.current = value;
      setDisplay(value);
      if (progress < 1) {
        rafRef.current = requestAnimationFrame(tick);
      } else {
        rafRef.current = null;
      }
    };
    rafRef.current = requestAnimationFrame(tick);

    return () => {
      if (rafRef.current != null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
    };
  }, [score]);

  return (
    <Animated.Text style={[styles.scoreValue, { transform: [{ scale: bounceAnim }] }]}>
      {display}
    </Animated.Text>
  );
};

// ─── Settings Modal ───
const SettingsModal: React.FC<{
  visible: boolean;
  soundEnabled: boolean;
  musicEnabled: boolean;
  language: Lang;
  onToggleSound: (val: boolean) => void;
  onToggleMusic: (val: boolean) => void;
  onChangeLanguage: (lang: Lang) => void;
  onClose: () => void;
}> = ({ visible, soundEnabled, musicEnabled, language, onToggleSound, onToggleMusic, onChangeLanguage, onClose }) => {
  const t = useT();
  return (
  <Modal visible={visible} transparent animationType="fade">
    <View style={styles.modalOverlay}>
      <View style={styles.modalCard}>
        <Text style={styles.modalTitle}>{t('settings')}</Text>

        <View style={styles.settingRow}>
          <View style={styles.settingLabelWrap}>
            <MaterialCommunityIcons
              name={soundEnabled ? 'volume-high' : 'volume-off'}
              size={22}
              color="#fff"
            />
            <Text style={styles.settingLabel}>{t('soundEffects')}</Text>
          </View>
          <Switch
            value={soundEnabled}
            onValueChange={onToggleSound}
            trackColor={{ false: 'rgba(255,255,255,0.15)', true: 'rgba(255,215,0,0.4)' }}
            thumbColor={soundEnabled ? THEME.accent : '#888'}
          />
        </View>

        <View style={styles.settingRow}>
          <View style={styles.settingLabelWrap}>
            <MaterialCommunityIcons
              name={musicEnabled ? 'music' : 'music-off'}
              size={22}
              color="#fff"
            />
            <Text style={styles.settingLabel}>{t('music')}</Text>
          </View>
          <Switch
            value={musicEnabled}
            onValueChange={onToggleMusic}
            trackColor={{ false: 'rgba(255,255,255,0.15)', true: 'rgba(255,215,0,0.4)' }}
            thumbColor={musicEnabled ? THEME.accent : '#888'}
          />
        </View>

        <View style={styles.settingRow}>
          <View style={styles.settingLabelWrap}>
            <MaterialCommunityIcons name="translate" size={22} color="#fff" />
            <Text style={styles.settingLabel}>{t('language')}</Text>
          </View>
          <View style={styles.langToggle}>
            <TouchableOpacity
              onPress={() => onChangeLanguage('en')}
              style={[styles.langBtn, language === 'en' && styles.langBtnActive]}
              activeOpacity={0.7}
            >
              <Text style={[styles.langBtnText, language === 'en' && styles.langBtnTextActive]}>EN</Text>
            </TouchableOpacity>
            <TouchableOpacity
              onPress={() => onChangeLanguage('tr')}
              style={[styles.langBtn, language === 'tr' && styles.langBtnActive]}
              activeOpacity={0.7}
            >
              <Text style={[styles.langBtnText, language === 'tr' && styles.langBtnTextActive]}>TR</Text>
            </TouchableOpacity>
          </View>
        </View>

        <TouchableOpacity style={styles.modalCloseBtn} onPress={onClose} activeOpacity={0.7}>
          <Text style={styles.modalCloseBtnText}>{t('done')}</Text>
        </TouchableOpacity>
      </View>
    </View>
  </Modal>
  );
};

// ─── Main App ───
export default function App() {
  const t = useT();
  useThemeTick(); // rerender on palette swap

  const [screen, setScreen] = useState<'home' | 'game' | 'gameover'>('home');
  const [settingsVisible, setSettingsVisible] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [musicEnabled, setMusicEnabled] = useState(true);
  const [language, setLanguage] = useState<Lang>('en');
  const [isPaused, setIsPaused] = useState(false);

  // ── Theme transition animation state ──
  const themeFlash = useRef(new Animated.Value(0)).current;      // fullscreen white fade
  const themeRing  = useRef(new Animated.Value(0)).current;      // expanding bright ring

  const triggerThemeTransition = useCallback(() => {
    themeFlash.setValue(0);
    themeRing.setValue(0);

    // Ring blooms → flash peaks (palette swaps under the cover) → fade out.
    Animated.parallel([
      Animated.timing(themeRing, { toValue: 1, duration: 750, useNativeDriver: true }),
      Animated.sequence([
        Animated.timing(themeFlash, { toValue: 1, duration: 200, useNativeDriver: true }),
        Animated.timing(themeFlash, { toValue: 0, duration: 550, useNativeDriver: true }),
      ]),
    ]).start();

    // Swap palette at peak of flash (when screen is ~white)
    setTimeout(() => { nextPalette(); }, 210);

    soundManager.play('combo');
  }, [themeFlash, themeRing]);

  const {
    grid, score, bestScore, blocks, isGameOver, justCleared,
    combo, scorePopups,
    checkPlacementValid, placeBlock, restart, revive,
  } = useGameState({ onThemeMilestone: triggerThemeTransition });

  // Revive state — one ad-powered revive allowed per run.
  //   - reviveUsed:    player already watched an ad this run, hide button
  //   - reviveExpired: 5-second decision window elapsed without interaction
  //   - reviveLoading: ad is currently being fetched / shown
  const REVIVE_WINDOW_SECONDS = 5;
  const [reviveUsed, setReviveUsed] = useState(false);
  const [reviveExpired, setReviveExpired] = useState(false);
  const [reviveLoading, setReviveLoading] = useState(false);
  const [reviveCountdown, setReviveCountdown] = useState(REVIVE_WINDOW_SECONDS);
  const reviveProgress = useRef(new Animated.Value(1)).current; // 1 → 0 over 5s
  const revivePulse    = useRef(new Animated.Value(1)).current;
  const reviveIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const reviveAnimRef     = useRef<Animated.CompositeAnimation | null>(null);
  const revivePulseRef    = useRef<Animated.CompositeAnimation | null>(null);

  const stopReviveTimers = useCallback(() => {
    if (reviveIntervalRef.current) {
      clearInterval(reviveIntervalRef.current);
      reviveIntervalRef.current = null;
    }
    reviveAnimRef.current?.stop();
    reviveAnimRef.current = null;
    revivePulseRef.current?.stop();
    revivePulseRef.current = null;
  }, []);

  // Start the countdown + progress bar + pulse when game-over first appears.
  // Player has REVIVE_WINDOW_SECONDS to tap the button or it expires silently.
  useEffect(() => {
    if (!isGameOver || reviveUsed || !adsManager.isAvailable) {
      stopReviveTimers();
      return;
    }

    setReviveCountdown(REVIVE_WINDOW_SECONDS);
    setReviveExpired(false);
    reviveProgress.setValue(1);
    revivePulse.setValue(1);

    const bar = Animated.timing(reviveProgress, {
      toValue: 0,
      duration: REVIVE_WINDOW_SECONDS * 1000,
      useNativeDriver: false,
    });
    reviveAnimRef.current = bar;
    bar.start();

    const pulse = Animated.loop(
      Animated.sequence([
        Animated.timing(revivePulse, { toValue: 1.045, duration: 620, useNativeDriver: true }),
        Animated.timing(revivePulse, { toValue: 1,     duration: 620, useNativeDriver: true }),
      ])
    );
    revivePulseRef.current = pulse;
    pulse.start();

    reviveIntervalRef.current = setInterval(() => {
      setReviveCountdown((n) => {
        if (n <= 1) {
          stopReviveTimers();
          setReviveExpired(true);
          return 0;
        }
        return n - 1;
      });
    }, 1000);

    return stopReviveTimers;
  }, [isGameOver, reviveUsed, stopReviveTimers, reviveProgress, revivePulse]);

  // Auto-navigate to the dedicated Game Over screen once the revive
  // decision window is done (either expired, declined, or unavailable).
  //   - Revive still offered & countdown running → wait.
  //   - Ad currently showing                     → wait.
  //   - Otherwise, brief beat for player to register the loss, then go.
  useEffect(() => {
    if (!isGameOver || screen !== 'game') return;

    // Revive option still in play — let it finish
    const reviveStillActive =
      !reviveUsed && !reviveExpired && adsManager.isAvailable;
    if (reviveStillActive) return;

    // Ad showing — stall until revive resolves
    if (reviveLoading) return;

    // Shorter pause after an expired countdown (player was already waiting),
    // longer pause when revive was never an option (they need to absorb).
    const delay = reviveExpired ? 300 : 1200;
    const timer = setTimeout(() => {
      soundManager.stopMusic();
      setDragState(null);
      setScreen('gameover');
    }, delay);
    return () => clearTimeout(timer);
  }, [isGameOver, reviveExpired, reviveUsed, reviveLoading, screen]);

  const boardRef = useRef<BoardRef>(null);
  const boardLayoutRef = useRef({ x: 0, y: 0, width: 0, height: 0 });
  const [dragState, setDragState] = useState<DragState | null>(null);

  // Init sound + load preference
  useEffect(() => {
    // Defer sound init so UI is interactive immediately.
    // SFX generation + file write would otherwise block the main JS thread
    // for seconds on first launch (especially the ambient music WAV).
    const soundInitTimer = setTimeout(() => {
      soundManager.init();
    }, 600);

    // AdMob init — deferred so it doesn't block UI
    const adInitTimer = setTimeout(() => {
      adsManager.init();
    }, 1200);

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

    AsyncStorage.getItem(LANG_PREF_KEY).then((val) => {
      if (val === 'en' || val === 'tr') {
        setLang(val);
        setLanguage(val);
      }
    });

    // Hide Android navigation bar (immersive sticky)
    const hideNavBar = () => {
      if (Platform.OS !== 'android') return;
      NavigationBar.setVisibilityAsync('hidden').catch(() => {});
      NavigationBar.setBehaviorAsync('overlay-swipe').catch(() => {});
      NavigationBar.setBackgroundColorAsync('#00000000').catch(() => {});
      NavigationBar.setButtonStyleAsync('light').catch(() => {});
    };
    hideNavBar();

    // Re-hide when app returns to foreground or user swipes
    const appSub = AppState.addEventListener('change', (state) => {
      if (state === 'active') hideNavBar();
    });
    const navSub = Platform.OS === 'android'
      ? NavigationBar.addVisibilityListener?.(({ visibility }) => {
          if (visibility === 'visible') {
            setTimeout(hideNavBar, 1200);
          }
        })
      : null;

    return () => {
      clearTimeout(soundInitTimer);
      clearTimeout(adInitTimer);
      appSub.remove();
      navSub?.remove?.();
    };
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

  const changeLanguage = useCallback((lang: Lang) => {
    setLanguage(lang);
    setLang(lang);
    AsyncStorage.setItem(LANG_PREF_KEY, lang);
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

  // Stable-reference ghost: return the SAME object when cell coordinates
  // haven't changed, so Board.memo can skip re-render during drag moves
  // within a single grid cell (60+ moves per cell at 60fps).
  const ghostCacheRef = useRef<{ key: string; value: GhostPosition | null }>({ key: '', value: null });
  const ghost: GhostPosition | null = useMemo(() => {
    if (!dragState) {
      if (ghostCacheRef.current.value !== null) {
        ghostCacheRef.current = { key: '', value: null };
      }
      return null;
    }
    const { cellX, cellY } = screenToGrid(
      dragState.currentPageX, dragState.currentPageY,
      dragState.touchOffsetX, dragState.touchOffsetY
    );
    const valid = checkPlacementValid(dragState.shape, cellX, cellY, grid);
    const key = valid ? `${dragState.shape.instanceId}-${cellX},${cellY}` : 'invalid';
    if (key === ghostCacheRef.current.key) {
      return ghostCacheRef.current.value;
    }
    const next: GhostPosition | null = valid
      ? {
          startX: cellX, startY: cellY,
          matrix: dragState.shape.matrix,
          color: THEME.jellyColors[dragState.shape.colorIndex],
        }
      : null;
    ghostCacheRef.current = { key, value: next };
    return next;
  }, [dragState, grid, screenToGrid, checkPlacementValid]);

  const handleDragStart = useCallback(
    (shape: InstanceShape, pageX: number, pageY: number, _lx: number, _ly: number) => {
      // Use cached layout — no await, no delay
      const offsetX = (shape.matrix[0].length * CELL_SIZE) / 2;
      const offsetY = (shape.matrix.length * CELL_SIZE) / 2;
      setDragState({ shape, currentPageX: pageX, currentPageY: pageY, touchOffsetX: offsetX, touchOffsetY: offsetY });
      // Refresh layout in background for next frame
      boardRef.current?.measureBoard().then((layout) => {
        if (layout) boardLayoutRef.current = layout;
      });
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

  const handleDragCancel = useCallback(() => {
    setDragState(null);
  }, []);

  const handlePlay = useCallback(() => {
    // Defer heavy screen transition so TouchableOpacity press feedback renders first
    requestAnimationFrame(() => {
      restart();
      setReviveUsed(false);
      setReviveExpired(false);
      setReviveLoading(false);
      setIsPaused(false);
      setScreen('game');
      soundManager.startMusic();
      adsManager.preload();
    });
  }, [restart]);

  const handleRevive = useCallback(async () => {
    if (reviveLoading) return;
    // User engaged — freeze the countdown / progress bar / pulse.
    stopReviveTimers();
    setReviveLoading(true);
    try {
      const earned = await adsManager.showRewarded();
      if (earned) {
        revive();
        setReviveUsed(true);
      } else {
        // Ad failed or was skipped — collapse the revive option so the
        // game-over screen is clean (don't pester the player).
        setReviveExpired(true);
      }
    } finally {
      setReviveLoading(false);
    }
  }, [revive, reviveLoading, stopReviveTimers]);

  const handleRestartFromGameOver = useCallback(() => {
    stopReviveTimers();
    restart();
    setReviveUsed(false);
    setReviveExpired(false);
    setReviveLoading(false);
    adsManager.preload();
  }, [restart, stopReviveTimers]);

  const openSettings = useCallback(() => {
    setDragState(null); // cancel any in-progress drag so the floating block doesn't linger behind the modal
    requestAnimationFrame(() => setSettingsVisible(true));
  }, []);

  // Pre-cache board layout when game screen mounts so first drag is instant
  useEffect(() => {
    if (screen !== 'game') return;
    const cache = () => {
      boardRef.current?.measureBoard().then((layout) => {
        if (layout && layout.width > 0) boardLayoutRef.current = layout;
      });
    };
    const t1 = setTimeout(cache, 50);
    const t2 = setTimeout(cache, 300);
    return () => { clearTimeout(t1); clearTimeout(t2); };
  }, [screen]);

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
          onSettings={openSettings}
        />
        <SettingsModal
          visible={settingsVisible}
          soundEnabled={soundEnabled}
          musicEnabled={musicEnabled}
          language={language}
          onToggleSound={toggleSound}
          onToggleMusic={toggleMusic}
          onChangeLanguage={changeLanguage}
          onClose={() => setSettingsVisible(false)}
        />
      </>
    );
  }

  // ──────── Game Over Screen ────────
  if (screen === 'gameover') {
    const isNewBest = score > 0 && score >= bestScore;
    return (
      <>
        <StatusBar style="light" translucent />
        <GameOverScreen
          score={score}
          bestScore={bestScore}
          isNewBest={isNewBest}
          onPlayAgain={handlePlay}
          onHome={handleBackToHome}
        />
      </>
    );
  }

  // ──────── Game Screen ────────
  return (
    <LinearGradient colors={THEME.gradient} style={styles.root}>
      <StatusBar style="light" translucent />

      {/* ── Top bar (pause + settings) ── */}
      <View style={styles.topBar}>
        <TouchableOpacity
          onPress={() => { setDragState(null); setIsPaused(true); }}
          style={styles.iconButton}
          activeOpacity={0.7}
        >
          <MaterialCommunityIcons name="pause" size={22} color="#fff" />
        </TouchableOpacity>
        <View style={styles.titleBlock}>
          <Text style={styles.titleSmall}>GRID</Text>
          <Text style={[styles.titleAccentSmall, { color: THEME.accent, textShadowColor: THEME.accent }]}>FIT</Text>
        </View>
        <TouchableOpacity
          onPress={openSettings}
          style={styles.iconButton}
          activeOpacity={0.7}
        >
          <MaterialCommunityIcons
            name={soundEnabled ? 'volume-high' : 'volume-off'}
            size={22}
            color="#fff"
          />
        </TouchableOpacity>
      </View>

      {/* ── Score panel (prominent, central) ── */}
      <View style={styles.scorePanel}>
        <View style={styles.scoreCurrentWrap}>
          <Text style={styles.scoreLabel}>{t('score')}</Text>
          <AnimatedScore score={score} />
        </View>
        <View style={styles.scoreDivider} />
        <View style={styles.scoreBestWrap}>
          <View style={styles.scoreBestLabelRow}>
            <MaterialCommunityIcons name="trophy" size={13} color={THEME.accent} />
            <Text style={styles.scoreBestLabel}>  {t('best')}</Text>
          </View>
          <Text style={[styles.scoreBestValue, { color: THEME.accent, textShadowColor: THEME.accent }]}>{bestScore}</Text>
        </View>
      </View>

      {/* ── Board ── */}
      <View style={[styles.boardContainer, { backgroundColor: THEME.boardBackground }]}>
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
            <Text style={styles.gameOverText}>{t('noMovesLeft')}</Text>
            <Text style={styles.finalScoreText}>{t('scoreLabel')}: {score}</Text>

            {/* Revive — rewarded ad, once per run, 5-second decision window.
                After the window elapses, the parent auto-navigates to the
                dedicated Game Over screen (Play Again / Home live there). */}
            {!reviveUsed && !reviveExpired && adsManager.isAvailable && (
              <Animated.View style={{ transform: [{ scale: revivePulse }], width: '85%', maxWidth: 320, marginTop: 8 }}>
                <TouchableOpacity
                  style={[styles.reviveButton, { borderColor: THEME.accent }]}
                  onPress={handleRevive}
                  activeOpacity={0.85}
                  disabled={reviveLoading}
                >
                  <View style={styles.reviveRow}>
                    <MaterialCommunityIcons
                      name={reviveLoading ? 'timer-sand' : 'play-circle'}
                      size={22}
                      color={THEME.accent}
                    />
                    <Text
                      style={[styles.reviveButtonText, { color: THEME.accent }]}
                      numberOfLines={1}
                      adjustsFontSizeToFit
                    >
                      {reviveLoading ? t('reviveLoading') : t('reviveButton')}
                    </Text>
                    {!reviveLoading && (
                      <View style={[styles.reviveCountdownBadge, { borderColor: THEME.accent }]}>
                        <Text style={[styles.reviveCountdownText, { color: THEME.accent }]}>
                          {reviveCountdown}
                        </Text>
                      </View>
                    )}
                  </View>
                  {!reviveLoading && (
                    <Animated.View
                      style={[
                        styles.reviveProgressBar,
                        {
                          backgroundColor: THEME.accent,
                          width: reviveProgress.interpolate({
                            inputRange: [0, 1],
                            outputRange: ['0%', '100%'],
                          }),
                        },
                      ]}
                    />
                  )}
                </TouchableOpacity>
              </Animated.View>
            )}
          </View>
        )}
      </View>

      {/* ── Spacer: pushes tray down, board stays centered ── */}
      <View style={{ flex: 1 }} />

      {/* ── Block Tray (fixed 3 slots) ── */}
      <View
        style={[styles.tray, isGameOver && { opacity: 0.5 }]}
        pointerEvents={isGameOver ? 'none' : 'auto'}
      >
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
                  onDragCancel={handleDragCancel}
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
        language={language}
        onToggleSound={toggleSound}
        onToggleMusic={toggleMusic}
        onChangeLanguage={changeLanguage}
        onClose={() => setSettingsVisible(false)}
      />

      {/* ── Theme Transition Overlay ── */}
      {/* Expanding ring + white flash. Fires when the board is fully
          cleared, revealing the next palette underneath. */}
      <Animated.View
        style={[styles.themeRing, {
          opacity: themeRing.interpolate({
            inputRange: [0, 0.4, 1],
            outputRange: [0, 0.9, 0],
          }),
          transform: [{
            scale: themeRing.interpolate({
              inputRange: [0, 1],
              outputRange: [0, 14],
            }),
          }],
        }]}
        pointerEvents="none"
      />
      <Animated.View
        style={[styles.themeFlash, { opacity: themeFlash }]}
        pointerEvents="none"
      />

      {/* ── Pause Overlay ── */}
      {isPaused && (
        <View style={styles.pauseOverlay}>
          <View style={styles.pauseCard}>
            <Text style={styles.pauseTitle} numberOfLines={1} adjustsFontSizeToFit>{t('paused')}</Text>
            <TouchableOpacity style={[styles.pauseResumeBtn, { backgroundColor: THEME.accent }]} onPress={() => setIsPaused(false)} activeOpacity={0.8}>
              <MaterialCommunityIcons name="play" size={22} color="#1a0a08" />
              <Text style={styles.pauseResumeTxt}>{t('resume')}</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.pauseSecondaryBtn} onPress={() => { handleRestartFromGameOver(); setIsPaused(false); }} activeOpacity={0.7}>
              <MaterialCommunityIcons name="replay" size={20} color="rgba(255,255,255,0.85)" />
              <Text style={styles.pauseSecondaryTxt}>{t('restart')}</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.pauseSecondaryBtn} onPress={handleBackToHome} activeOpacity={0.7}>
              <MaterialCommunityIcons name="home" size={18} color="rgba(255,255,255,0.8)" />
              <Text style={styles.pauseSecondaryTxt}>{t('home')}</Text>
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

  // ─── Top bar ───
  topBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingTop: 50,
    paddingBottom: 4,
  },
  iconButton: {
    width: 42,
    height: 42,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(0,0,0,0.32)',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: 'rgba(255,215,0,0.18)',
  },
  titleBlock: {
    flexDirection: 'row',
    alignItems: 'baseline',
  },
  titleSmall: {
    fontSize: 20,
    fontWeight: '900',
    color: '#FFFFFF',
    letterSpacing: 3,
  },
  titleAccentSmall: {
    fontSize: 20,
    fontWeight: '900',
    color: '#FFD700',
    letterSpacing: 3,
    marginLeft: 4,
    textShadowColor: 'rgba(255,215,0,0.55)',
    textShadowOffset: { width: 0, height: 0 },
    textShadowRadius: 12,
  },

  // ─── Score panel ───
  scorePanel: {
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'stretch',
    backgroundColor: 'rgba(20,8,6,0.55)',
    paddingHorizontal: 18,
    paddingVertical: 16,
    borderRadius: 20,
    marginTop: 14,
    marginBottom: 12,
    shadowColor: '#000',
    shadowOpacity: 0.35,
    shadowOffset: { width: 0, height: 4 },
    shadowRadius: 12,
    elevation: 6,
    width: BOARD_SIZE + BOARD_PADDING * 2,
  },
  scoreCurrentWrap: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 8,
  },
  scoreDivider: {
    width: 1,
    alignSelf: 'center',
    height: '70%',
    backgroundColor: 'rgba(255,215,0,0.22)',
  },
  scoreBestWrap: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 8,
  },
  scoreBestLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 4,
  },
  scoreBestLabel: {
    fontSize: 10,
    fontWeight: '800',
    color: 'rgba(255,215,0,0.75)',
    letterSpacing: 1.6,
  },
  scoreBestValue: {
    fontSize: 24,
    fontWeight: '900',
    color: '#FFD700',
    textShadowColor: 'rgba(255,215,0,0.45)',
    textShadowOffset: { width: 0, height: 0 },
    textShadowRadius: 8,
    includeFontPadding: false,
    textAlignVertical: 'center',
  },
  scoreLabel: {
    fontSize: 10,
    fontWeight: '800',
    color: 'rgba(255,255,255,0.55)',
    letterSpacing: 1.8,
    marginBottom: 4,
  },
  scoreValue: {
    fontSize: 32,
    fontWeight: '900',
    color: '#FFFFFF',
    textShadowColor: 'rgba(255,215,0,0.5)',
    textShadowOffset: { width: 0, height: 0 },
    textShadowRadius: 10,
    includeFontPadding: false,
    textAlignVertical: 'center',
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
  reviveButton: {
    backgroundColor: 'rgba(0,0,0,0.38)',
    borderRadius: 26,
    borderWidth: 1.5,
    marginBottom: 14,
    overflow: 'hidden',           // clips progress bar to rounded corners
    shadowColor: '#000',
    shadowOpacity: 0.3,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 4,
  },
  reviveRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 18,
    paddingVertical: 13,
  },
  reviveButtonText: {
    fontSize: 14,
    fontWeight: '900',
    letterSpacing: 1,
    marginLeft: 8,
    marginRight: 10,
    flexShrink: 1,
  },
  reviveCountdownBadge: {
    minWidth: 28,
    height: 28,
    paddingHorizontal: 8,
    borderRadius: 14,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  reviveCountdownText: {
    fontSize: 14,
    fontWeight: '900',
    textAlign: 'center',
    includeFontPadding: false,
  },
  reviveProgressBar: {
    position: 'absolute',
    left: 0,
    bottom: 0,
    height: 3,
    opacity: 0.9,
  },
  // ─── Tray (fixed slots) ───
  tray: {
    flexDirection: 'row',
    justifyContent: 'space-evenly',
    alignItems: 'center',
    width: '100%',
    paddingHorizontal: 10,
    paddingTop: 14,
    paddingBottom: 70,
  },
  blockSlot: {
    alignItems: 'center',
    justifyContent: 'center',
    flex: 1,
    maxWidth: 140,
    height: 130,
    marginHorizontal: 4,
  },

  // ─── Floating (dragging) ───
  floatingBlock: {
    position: 'absolute',
    zIndex: 9999,
    elevation: 9999,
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
  langToggle: {
    flexDirection: 'row',
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderRadius: 10,
    padding: 2,
  },
  langBtn: {
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 8,
  },
  langBtnActive: {
    backgroundColor: '#FFD700',
  },
  langBtnText: {
    fontSize: 13,
    fontWeight: '800',
    color: 'rgba(255,255,255,0.65)',
    letterSpacing: 1,
  },
  langBtnTextActive: {
    color: '#1a0a08',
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
    backgroundColor: 'rgba(0,0,0,0.42)',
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
    fontSize: 22,
    fontWeight: '900',
    color: '#fff',
    letterSpacing: 2,
    marginBottom: 26,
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

  // ─── Theme Transition ───
  themeFlash: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: '#FFFFFF',
    zIndex: 8000,
    elevation: 8000,
  },
  themeRing: {
    position: 'absolute',
    alignSelf: 'center',
    top: '50%',
    marginTop: -60,
    width: 120,
    height: 120,
    borderRadius: 60,
    borderWidth: 6,
    borderColor: '#FFFFFF',
    shadowColor: '#FFFFFF',
    shadowOpacity: 1,
    shadowRadius: 30,
    shadowOffset: { width: 0, height: 0 },
    zIndex: 7000,
    elevation: 7000,
  },
});
