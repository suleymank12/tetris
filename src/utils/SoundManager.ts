import { createAudioPlayer, setAudioModeAsync } from 'expo-audio';
import type { AudioPlayer } from 'expo-audio';
import { File, Paths } from 'expo-file-system';

// ─── Base64 encoder ───
function uint8ArrayToBase64(bytes: Uint8Array): string {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  let result = '';
  const len = bytes.length;
  for (let i = 0; i < len; i += 3) {
    const b1 = bytes[i];
    const b2 = i + 1 < len ? bytes[i + 1] : 0;
    const b3 = i + 2 < len ? bytes[i + 2] : 0;
    result += chars[b1 >> 2];
    result += chars[((b1 & 3) << 4) | (b2 >> 4)];
    result += i + 1 < len ? chars[((b2 & 15) << 2) | (b3 >> 6)] : '=';
    result += i + 2 < len ? chars[b3 & 63] : '=';
  }
  return result;
}

// ─── WAV writer ───
const SAMPLE_RATE = 44100;

// Bump this any time a sound generator algorithm changes — otherwise users
// keep hearing the old WAV from their on-disk cache.
const CACHE_VERSION = 3;

function createWav(samples: Float64Array): Uint8Array {
  const numSamples = samples.length;
  const dataSize = numSamples * 2;
  const fileSize = 44 + dataSize;
  const buffer = new ArrayBuffer(fileSize);
  const view = new DataView(buffer);

  view.setUint8(0, 0x52); view.setUint8(1, 0x49); view.setUint8(2, 0x46); view.setUint8(3, 0x46);
  view.setUint32(4, fileSize - 8, true);
  view.setUint8(8, 0x57); view.setUint8(9, 0x41); view.setUint8(10, 0x56); view.setUint8(11, 0x45);
  view.setUint8(12, 0x66); view.setUint8(13, 0x6D); view.setUint8(14, 0x74); view.setUint8(15, 0x20);
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, SAMPLE_RATE, true);
  view.setUint32(28, SAMPLE_RATE * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  view.setUint8(36, 0x64); view.setUint8(37, 0x61); view.setUint8(38, 0x74); view.setUint8(39, 0x61);
  view.setUint32(40, dataSize, true);

  for (let i = 0; i < numSamples; i++) {
    const clamped = Math.max(-1, Math.min(1, samples[i]));
    view.setInt16(44 + i * 2, Math.floor(clamped * 32767), true);
  }
  return new Uint8Array(buffer);
}

// ─── Oscillators ───
const TAU = 2 * Math.PI;
const sine = (t: number, f: number) => Math.sin(TAU * f * t);
const triangle = (t: number, f: number) => {
  const p = (t * f) % 1;
  return 4 * Math.abs(p - 0.5) - 1;
};

// Pseudo-random noise (deterministic — reproducible WAVs)
let noiseSeed = 1;
function noise(): number {
  noiseSeed = (noiseSeed * 16807) % 2147483647;
  return (noiseSeed / 2147483647) * 2 - 1;
}
function resetNoise() { noiseSeed = 1; }

// One-pole low-pass filter (for noise shaping)
function lowpass(samples: Float64Array, cutoff: number) {
  const dt = 1 / SAMPLE_RATE;
  const rc = 1 / (TAU * cutoff);
  const alpha = dt / (rc + dt);
  let prev = 0;
  for (let i = 0; i < samples.length; i++) {
    prev = prev + alpha * (samples[i] - prev);
    samples[i] = prev;
  }
}

// Simple reverb — layered delayed+attenuated copies. Adds space/air.
function addReverb(samples: Float64Array, delays: number[], gains: number[]) {
  const out = new Float64Array(samples);
  for (let d = 0; d < delays.length; d++) {
    const delaySamples = Math.floor(delays[d] * SAMPLE_RATE);
    const gain = gains[d];
    for (let i = delaySamples; i < samples.length; i++) {
      out[i] += samples[i - delaySamples] * gain;
    }
  }
  for (let i = 0; i < samples.length; i++) samples[i] = out[i];
}

// ─── ADSR ───
function adsr(i: number, total: number, aMs: number, dMs: number, sustain: number, rMs: number): number {
  const aS = (aMs / 1000) * SAMPLE_RATE;
  const dS = (dMs / 1000) * SAMPLE_RATE;
  const rS = (rMs / 1000) * SAMPLE_RATE;
  const rStart = total - rS;
  if (i < aS) return i / aS;
  if (i < aS + dS) return 1 - (1 - sustain) * ((i - aS) / dS);
  if (i >= rStart) return sustain * Math.max(0, 1 - (i - rStart) / rS);
  return sustain;
}

// ─── Place: soft pleasant "pop" — gentle, never harsh ───
function generatePlaceSound(): Uint8Array {
  const duration = 0.12;
  const total = Math.floor(SAMPLE_RATE * duration);
  const samples = new Float64Array(total);

  for (let i = 0; i < total; i++) {
    const t = i / SAMPLE_RATE;
    // Warm fundamental with soft octave — no noise, no high click
    const s = sine(t, 280) * 0.55 + sine(t, 560) * 0.12;
    // Gentle attack (8ms) + soft exponential decay — no sharp edges
    const env = Math.min(1, t / 0.008) * Math.exp(-t * 22);
    samples[i] = s * env * 0.22; // kept quiet — subtle feedback, not intrusive
  }
  return createWav(samples);
}

// ─── Clear: crystalline bell/chime with long tail ───
function generateClearSound(): Uint8Array {
  const duration = 0.9;
  const total = Math.floor(SAMPLE_RATE * duration);
  const samples = new Float64Array(total);

  // Bell-like inharmonic partials (tubular bell ratios)
  const f = 523; // C5
  const partials = [
    { ratio: 1.0,  amp: 0.38, decay: 3.0 },
    { ratio: 2.0,  amp: 0.22, decay: 4.5 },
    { ratio: 2.76, amp: 0.15, decay: 5.5 },  // inharmonic — gives metallic shimmer
    { ratio: 4.0,  amp: 0.08, decay: 7.0 },
    { ratio: 5.4,  amp: 0.05, decay: 9.0 },
  ];

  for (let i = 0; i < total; i++) {
    const t = i / SAMPLE_RATE;
    let s = 0;
    for (const p of partials) {
      s += sine(t, f * p.ratio) * p.amp * Math.exp(-t * p.decay);
    }
    // Very soft attack (avoids click)
    const atk = Math.min(1, t / 0.006);
    // Sub-octave warmth
    s += sine(t, f * 0.5) * Math.exp(-t * 2.5) * 0.15;
    samples[i] = s * atk * 0.38;
  }

  // Spacious reverb for chime tail
  addReverb(samples, [0.035, 0.07, 0.13, 0.21], [0.35, 0.22, 0.14, 0.08]);
  return createWav(samples);
}

// ─── Combo: rising sparkly arpeggio with glitter ───
function generateComboSound(): Uint8Array {
  const duration = 0.9;
  const total = Math.floor(SAMPLE_RATE * duration);
  const samples = new Float64Array(total);
  resetNoise();

  // Pentatonic ascending: C5, E5, G5, C6, E6
  const notes = [523, 659, 784, 1047, 1319];
  const noteGap = 0.06;

  for (let i = 0; i < total; i++) {
    const t = i / SAMPLE_RATE;
    let s = 0;

    for (let n = 0; n < notes.length; n++) {
      const start = n * noteGap;
      if (t < start) continue;
      const nt = t - start;
      const atk = Math.min(1, nt / 0.003);
      const env = Math.exp(-nt * 4.0) * atk;

      // Bell-like harmonics per note
      s += sine(nt, notes[n]) * env * 0.22;
      s += sine(nt, notes[n] * 2.0) * Math.exp(-nt * 8) * atk * 0.08;
      s += sine(nt, notes[n] * 2.76) * Math.exp(-nt * 12) * atk * 0.04;
    }

    // Sparkle: high-freq shimmer (filtered noise, slowly fades)
    const sparkleEnv = Math.exp(-t * 1.8) * Math.min(1, t / 0.02);
    s += noise() * 0.04 * sparkleEnv;

    samples[i] = s * 0.55;
  }

  // Shape the sparkle (filter it to sound like air/hiss, not static)
  const noiseOnly = new Float64Array(total);
  for (let i = 0; i < total; i++) {
    noiseOnly[i] = samples[i];
  }
  // Actually the noise is already mixed in. Add reverb.
  addReverb(samples, [0.04, 0.09, 0.18, 0.3], [0.32, 0.22, 0.14, 0.08]);
  return createWav(samples);
}

// ─── Game Over: melancholy minor descent with low rumble ───
function generateGameOverSound(): Uint8Array {
  const duration = 1.4;
  const total = Math.floor(SAMPLE_RATE * duration);
  const samples = new Float64Array(total);

  // A minor descent: A4 → F4 → D4 → A3 (minor third intervals)
  const notes = [440, 349, 294, 220];
  const noteLen = 0.28;

  for (let i = 0; i < total; i++) {
    const t = i / SAMPLE_RATE;
    let s = 0;

    for (let n = 0; n < notes.length; n++) {
      const start = n * noteLen;
      if (t < start) continue;
      const nt = t - start;
      const atk = Math.min(1, nt / 0.015);
      const env = Math.exp(-nt * 2.2) * atk;

      // Warm organ-like tone
      s += sine(nt, notes[n]) * env * 0.28;
      s += sine(nt, notes[n] * 0.5) * env * 0.12;    // sub
      s += triangle(nt, notes[n] * 2.0) * Math.exp(-nt * 5) * atk * 0.06;
    }

    // Slow low rumble underneath
    const rumble = sine(t, 55) * Math.min(1, t / 0.2) * Math.exp(-t * 1.0) * 0.1;
    samples[i] = (s + rumble) * 0.45;
  }

  // Deep reverb (cathedral-like)
  addReverb(samples, [0.06, 0.13, 0.24, 0.4, 0.6], [0.4, 0.3, 0.2, 0.12, 0.06]);
  return createWav(samples);
}

// ─── SFX generators map (lazy — NOT called at module load) ───
const SFX_GENERATORS: Record<string, () => Uint8Array> = {
  place:    generatePlaceSound,
  clear:    generateClearSound,
  combo:    generateComboSound,
  gameOver: generateGameOverSound,
};

// ─── Ambient music: lighter 10s loop, 4 voices ───
function generateAmbientLoop(): Uint8Array {
  const duration = 10;
  const total = Math.floor(SAMPLE_RATE * duration);
  const samples = new Float64Array(total);

  const padNotes = [147, 196, 220, 262]; // D3, G3, A3, C4

  for (let voice = 0; voice < 4; voice++) {
    const freq = padNotes[voice];
    const vStart = (voice * duration) / 4;
    const vLen = duration * 0.6;

    for (let i = 0; i < total; i++) {
      const t = i / SAMPLE_RATE;
      const vt = ((t - vStart + duration) % duration);
      if (vt > vLen) continue;

      const fadeIn = Math.min(1, vt / 2);
      const fadeOut = Math.min(1, (vLen - vt) / 2);
      const env = fadeIn * fadeOut;

      let s = sine(t, freq) * 0.22;
      s += sine(t, freq * 0.5) * 0.08;

      samples[i] += s * env * 0.1;
    }
  }

  // Crossfade loop edges (1s) for seamless repeat
  const xfade = SAMPLE_RATE * 1;
  for (let i = 0; i < xfade; i++) {
    const f = i / xfade;
    const endIdx = total - xfade + i;
    samples[i] = samples[i] * f + samples[endIdx] * (1 - f);
  }

  return createWav(samples);
}

// ─── Manager ───
class SoundManagerClass {
  private players: Record<string, AudioPlayer> = {};
  private musicPlayer: AudioPlayer | null = null;
  private initialized = false;
  private _enabled = true;
  private _musicEnabled = true;
  private _musicWanted = false; // play was requested before musicPlayer was ready

  get enabled() { return this._enabled; }
  set enabled(val: boolean) { this._enabled = val; }

  get musicEnabled() { return this._musicEnabled; }
  set musicEnabled(val: boolean) {
    this._musicEnabled = val;
    if (val) this.startMusic();
    else this.stopMusic();
  }

  async init() {
    if (this.initialized) return;
    try {
      await setAudioModeAsync({
        playsInSilentMode: true,
        shouldPlayInBackground: false,
      });

      // Phase 1: SFX — use cached WAV if it exists, otherwise generate
      for (const [name, generator] of Object.entries(SFX_GENERATORS)) {
        const file = new File(Paths.cache, `sound_v${CACHE_VERSION}_${name}.wav`);
        if (!file.exists) {
          const wavData = generator();
          file.write(uint8ArrayToBase64(wavData), { encoding: 'base64' } as any);
        }
        this.players[name] = createAudioPlayer(file.uri);
      }

      this.initialized = true;

      // Phase 2: ambient music — deferred, runs after UI is interactive
      setTimeout(() => this.initMusic(), 400);
    } catch (e) {
      console.warn('SoundManager init failed:', e);
    }
  }

  private initMusic() {
    if (this.musicPlayer) return;
    try {
      const musicFile = new File(Paths.cache, `ambient_loop_v${CACHE_VERSION}.wav`);
      if (!musicFile.exists) {
        const ambientData = generateAmbientLoop();
        musicFile.write(uint8ArrayToBase64(ambientData), { encoding: 'base64' } as any);
      }
      this.musicPlayer = createAudioPlayer(musicFile.uri);
      this.musicPlayer.loop = true;
      this.musicPlayer.volume = 0.32;
      // If music was requested before it was ready, start it now
      if (this._musicEnabled && this._musicWanted) {
        this.musicPlayer.play();
      }
    } catch (e) {
      console.warn('Music init failed:', e);
    }
  }

  async play(name: string) {
    if (!this._enabled || !this.initialized) return;
    const player = this.players[name];
    if (!player) return;
    try {
      player.seekTo(0);
      player.play();
    } catch (_) {}
  }

  startMusic() {
    if (!this._musicEnabled) return;
    this._musicWanted = true;
    if (!this.musicPlayer) return; // not ready yet — will autostart in initMusic()
    try { this.musicPlayer.play(); } catch (_) {}
  }

  stopMusic() {
    this._musicWanted = false;
    if (!this.musicPlayer) return;
    try { this.musicPlayer.pause(); } catch (_) {}
  }
}

export const soundManager = new SoundManagerClass();
