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

function createWav(samples: Float64Array): Uint8Array {
  const numSamples = samples.length;
  const dataSize = numSamples * 2;
  const fileSize = 44 + dataSize;
  const buffer = new ArrayBuffer(fileSize);
  const view = new DataView(buffer);

  // RIFF header
  view.setUint8(0, 0x52); view.setUint8(1, 0x49); view.setUint8(2, 0x46); view.setUint8(3, 0x46);
  view.setUint32(4, fileSize - 8, true);
  view.setUint8(8, 0x57); view.setUint8(9, 0x41); view.setUint8(10, 0x56); view.setUint8(11, 0x45);
  // fmt chunk
  view.setUint8(12, 0x66); view.setUint8(13, 0x6D); view.setUint8(14, 0x74); view.setUint8(15, 0x20);
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, SAMPLE_RATE, true);
  view.setUint32(28, SAMPLE_RATE * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  // data chunk
  view.setUint8(36, 0x64); view.setUint8(37, 0x61); view.setUint8(38, 0x74); view.setUint8(39, 0x61);
  view.setUint32(40, dataSize, true);

  for (let i = 0; i < numSamples; i++) {
    const clamped = Math.max(-1, Math.min(1, samples[i]));
    view.setInt16(44 + i * 2, Math.floor(clamped * 32767), true);
  }
  return new Uint8Array(buffer);
}

// ─── Oscillators ───
function sine(t: number, freq: number): number {
  return Math.sin(2 * Math.PI * freq * t);
}

function triangle(t: number, freq: number): number {
  const p = (t * freq) % 1;
  return 4 * Math.abs(p - 0.5) - 1;
}

// ─── Envelope generators ───
function adsr(
  i: number, total: number,
  attackMs: number, decayMs: number, sustain: number, releaseMs: number,
): number {
  const attackSamples = (attackMs / 1000) * SAMPLE_RATE;
  const decaySamples = (decayMs / 1000) * SAMPLE_RATE;
  const releaseSamples = (releaseMs / 1000) * SAMPLE_RATE;
  const releaseStart = total - releaseSamples;

  if (i < attackSamples) return i / attackSamples;
  if (i < attackSamples + decaySamples) {
    const decayProgress = (i - attackSamples) / decaySamples;
    return 1 - (1 - sustain) * decayProgress;
  }
  if (i >= releaseStart) {
    const releaseProgress = (i - releaseStart) / releaseSamples;
    return sustain * Math.max(0, 1 - releaseProgress);
  }
  return sustain;
}

// ─── Sound: Block Place (soft wooden tap) ───
function generatePlaceSound(): Uint8Array {
  const duration = 0.1;
  const total = Math.floor(SAMPLE_RATE * duration);
  const samples = new Float64Array(total);

  for (let i = 0; i < total; i++) {
    const t = i / SAMPLE_RATE;
    const env = adsr(i, total, 1, 25, 0.05, 30);

    // Soft thud: low-mid body + quick attack transient
    const body = sine(t, 350) * 0.4 + sine(t, 520) * 0.2;
    const click = triangle(t, 1200) * Math.exp(-t * 100) * 0.15;

    samples[i] = (body + click) * env * 0.35;
  }
  return createWav(samples);
}

// ─── Sound: Line Clear (warm wooden chime) ───
function generateClearSound(): Uint8Array {
  const duration = 0.4;
  const total = Math.floor(SAMPLE_RATE * duration);
  const samples = new Float64Array(total);

  for (let i = 0; i < total; i++) {
    const t = i / SAMPLE_RATE;
    // Gentle envelope: soft attack (8ms), smooth natural decay
    const env = Math.exp(-t * 4.5) * Math.min(1, i / (SAMPLE_RATE * 0.008));

    // Warm chime: lower fundamental, rich body, NO harsh upper harmonics
    const f = 440; // A4 — warm and familiar
    let sample = sine(t, f) * 0.35;
    // Warm low body (sub-octave)
    sample += sine(t, f * 0.5) * Math.exp(-t * 3.5) * 0.2;
    // Gentle octave that decays quickly
    sample += sine(t, f * 2.0) * Math.exp(-t * 12) * 0.08;

    samples[i] = sample * env * 0.3;
  }
  return createWav(samples);
}

// ─── Sound: Combo (rising xylophone arpeggio) ───
function generateComboSound(): Uint8Array {
  const duration = 0.6;
  const total = Math.floor(SAMPLE_RATE * duration);
  const samples = new Float64Array(total);

  // Pentatonic ascending: C5, E5, G5, B5 — bright and pleasant
  const notes = [523, 659, 784, 988];
  const noteGap = 0.065;

  for (let i = 0; i < total; i++) {
    const t = i / SAMPLE_RATE;
    let sample = 0;

    for (let n = 0; n < notes.length; n++) {
      const noteStart = n * noteGap;
      if (t < noteStart) continue;

      const noteT = t - noteStart;
      // Each note: quick attack, natural decay
      const noteEnv = Math.exp(-noteT * 5.5) * Math.min(1, noteT * SAMPLE_RATE / 40);

      sample += sine(noteT, notes[n]) * noteEnv * 0.25;
      sample += sine(noteT, notes[n] * 2) * Math.exp(-noteT * 10) * 0.06;
    }

    // Overall gentle envelope
    const masterEnv = adsr(i, total, 2, 40, 0.7, 200);
    samples[i] = sample * masterEnv * 0.45;
  }
  return createWav(samples);
}

// ─── Sound: Game Over (gentle descending) ───
function generateGameOverSound(): Uint8Array {
  const duration = 0.9;
  const total = Math.floor(SAMPLE_RATE * duration);
  const samples = new Float64Array(total);

  // Descending: E4 → C4 → A3 → soft close
  const notes = [330, 262, 220];
  const noteLen = 0.22;

  for (let i = 0; i < total; i++) {
    const t = i / SAMPLE_RATE;
    let sample = 0;

    for (let n = 0; n < notes.length; n++) {
      const noteStart = n * noteLen;
      if (t < noteStart) continue;

      const noteT = t - noteStart;
      const noteEnv = Math.exp(-noteT * 3) * Math.min(1, noteT * SAMPLE_RATE / 100);

      sample += sine(noteT, notes[n]) * noteEnv * 0.3;
      sample += sine(noteT, notes[n] * 0.5) * noteEnv * 0.1;
    }

    const masterEnv = adsr(i, total, 5, 80, 0.5, 350);
    samples[i] = sample * masterEnv * 0.4;
  }
  return createWav(samples);
}

// ─── Pre-generate all sounds ───
const SOUND_DEFS: Record<string, Uint8Array> = {
  place:    generatePlaceSound(),
  clear:    generateClearSound(),
  combo:    generateComboSound(),
  gameOver: generateGameOverSound(),
};

// ─── Ambient music generator (calming pentatonic pad) ───
function generateAmbientLoop(): Uint8Array {
  const duration = 30; // 30-second loop
  const total = Math.floor(SAMPLE_RATE * duration);
  const samples = new Float64Array(total);

  // Pentatonic notes in Hz (C3, D3, E3, G3, A3, C4) — always peaceful
  const notes = [131, 147, 165, 196, 220, 262];

  // Generate 6 overlapping pad voices, each fading in/out at different times
  for (let voice = 0; voice < 6; voice++) {
    const noteFreq = notes[voice % notes.length];
    const voiceStart = (voice * duration) / 6; // Stagger starts
    const voiceDuration = duration / 2;        // Each voice lasts half the loop

    for (let i = 0; i < total; i++) {
      const t = i / SAMPLE_RATE;

      // Voice time relative to its start (wrapping for loop)
      const vt = ((t - voiceStart + duration) % duration);
      if (vt > voiceDuration) continue;

      // Smooth fade in/out envelope
      const fadeIn = Math.min(1, vt / 3);          // 3 second fade in
      const fadeOut = Math.min(1, (voiceDuration - vt) / 3); // 3 second fade out
      const env = fadeIn * fadeOut;

      // Pad sound: sine + detuned sine + sub octave
      const lfo = 1 + Math.sin(2 * Math.PI * 0.15 * t) * 0.002; // Very slow vibrato
      let sample = Math.sin(2 * Math.PI * noteFreq * lfo * t) * 0.25;
      sample += Math.sin(2 * Math.PI * noteFreq * 1.002 * t) * 0.15; // Slight chorus
      sample += Math.sin(2 * Math.PI * noteFreq * 0.5 * t) * 0.08;   // Sub octave

      samples[i] += sample * env * 0.12; // Keep quiet — background ambience
    }
  }

  // Crossfade loop edges (first/last 1 second) for seamless looping
  const crossfadeSamples = SAMPLE_RATE * 1;
  for (let i = 0; i < crossfadeSamples; i++) {
    const fade = i / crossfadeSamples;
    const endIdx = total - crossfadeSamples + i;
    samples[i] = samples[i] * fade + samples[endIdx] * (1 - fade);
  }

  return createWav(samples);
}

// ─── Manager singleton (using expo-audio) ───
class SoundManagerClass {
  private players: Record<string, AudioPlayer> = {};
  private musicPlayer: AudioPlayer | null = null;
  private initialized = false;
  private _enabled = true;
  private _musicEnabled = true;

  get enabled() { return this._enabled; }
  set enabled(val: boolean) { this._enabled = val; }

  get musicEnabled() { return this._musicEnabled; }
  set musicEnabled(val: boolean) {
    this._musicEnabled = val;
    if (val) {
      this.startMusic();
    } else {
      this.stopMusic();
    }
  }

  async init() {
    if (this.initialized) return;
    try {
      await setAudioModeAsync({
        playsInSilentMode: true,
        shouldPlayInBackground: false,
      });

      // Load SFX
      for (const [name, wavData] of Object.entries(SOUND_DEFS)) {
        const file = new File(Paths.cache, `sound_${name}.wav`);
        const base64 = uint8ArrayToBase64(wavData);
        file.write(base64, { encoding: 'base64' } as any);
        const player = createAudioPlayer(file.uri);
        this.players[name] = player;
      }

      // Load ambient music
      const ambientData = generateAmbientLoop();
      const musicFile = new File(Paths.cache, 'ambient_loop.wav');
      musicFile.write(uint8ArrayToBase64(ambientData), { encoding: 'base64' } as any);
      this.musicPlayer = createAudioPlayer(musicFile.uri);
      this.musicPlayer.loop = true;
      this.musicPlayer.volume = 0.35; // Quiet background

      this.initialized = true;
    } catch (e) {
      console.warn('SoundManager init failed:', e);
    }
  }

  async play(name: string) {
    if (!this._enabled || !this.initialized) return;
    const player = this.players[name];
    if (!player) return;
    try {
      player.seekTo(0);
      player.play();
    } catch (_) {
      // Ignore
    }
  }

  startMusic() {
    if (!this.initialized || !this.musicPlayer || !this._musicEnabled) return;
    try {
      this.musicPlayer.play();
    } catch (_) {}
  }

  stopMusic() {
    if (!this.musicPlayer) return;
    try {
      this.musicPlayer.pause();
    } catch (_) {}
  }
}

export const soundManager = new SoundManagerClass();

