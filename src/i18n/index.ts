import { useEffect, useState } from 'react';

export type Lang = 'en' | 'tr';

const strings = {
  en: {
    // Settings
    settings: 'Settings',
    soundEffects: 'Sound Effects',
    music: 'Music',
    vibration: 'Vibration',
    language: 'Language',
    done: 'Done',
    english: 'English',
    turkish: 'Türkçe',

    // Score panel
    score: 'SCORE',
    best: 'BEST',
    bestScore: 'BEST SCORE',

    // Game over
    noMovesLeft: 'No Moves Left!',
    gameOverTitle: 'GAME OVER',
    scoreLabel: 'Score',
    newBest: 'NEW BEST',
    playAgain: 'PLAY AGAIN',
    homeUpper: 'HOME',

    // Pause
    paused: 'PAUSED',
    resume: 'Resume',
    restart: 'Restart',
    home: 'Home',

    // Home screen
    play: 'PLAY',
    tapPlayToStart: 'TAP PLAY TO START',
    blockPuzzle: 'BLOCK PUZZLE',

    // Revive
    reviveTitle: 'ONE MORE CHANCE?',
    reviveBody: 'Watch a short ad to keep playing.',
    reviveButton: 'WATCH AD & CONTINUE',
    reviveNoThanks: 'No Thanks',
    reviveLoading: 'Loading ad…',
    reviveUnavailable: 'Ad not available',
  },
  tr: {
    settings: 'Ayarlar',
    soundEffects: 'Ses Efektleri',
    music: 'Müzik',
    vibration: 'Titreşim',
    language: 'Dil',
    done: 'Tamam',
    english: 'English',
    turkish: 'Türkçe',

    score: 'SKOR',
    best: 'REKOR',
    bestScore: 'EN İYİ SKOR',

    noMovesLeft: 'Hamle Kalmadı!',
    gameOverTitle: 'OYUN BİTTİ',
    scoreLabel: 'Skor',
    newBest: 'YENİ REKOR',
    playAgain: 'TEKRAR OYNA',
    homeUpper: 'ANA MENÜ',

    paused: 'DURAKLATILDI',
    resume: 'Devam Et',
    restart: 'Yeniden Başlat',
    home: 'Ana Menü',

    play: 'OYNA',
    tapPlayToStart: "BAŞLAMAK İÇİN OYNA'YA BAS",
    blockPuzzle: 'BLOK BULMACA',

    reviveTitle: 'BİR ŞANS DAHA?',
    reviveBody: 'Kısa bir reklam izle, oyuna devam et.',
    reviveButton: 'REKLAM İZLE & DEVAM ET',
    reviveNoThanks: 'Hayır, teşekkürler',
    reviveLoading: 'Reklam yükleniyor…',
    reviveUnavailable: 'Reklam kullanılamıyor',
  },
};

export type TKey = keyof typeof strings.en;

let current: Lang = 'en';
const listeners = new Set<() => void>();

export function getLang(): Lang {
  return current;
}

export function setLang(lang: Lang) {
  if (current === lang) return;
  current = lang;
  listeners.forEach((l) => l());
}

/** Subscribe to language changes; returns current lang + setter */
export function useLang(): [Lang, (l: Lang) => void] {
  const [, tick] = useState(0);
  useEffect(() => {
    const fn = () => tick((n) => n + 1);
    listeners.add(fn);
    return () => {
      listeners.delete(fn);
    };
  }, []);
  return [current, setLang];
}

/** Translation hook — returns t(key) function, rerenders on language change */
export function useT() {
  const [lang] = useLang();
  return (key: TKey) => strings[lang][key];
}
