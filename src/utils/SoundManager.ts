import { createAudioPlayer, setAudioModeAsync } from 'expo-audio';
import type { AudioPlayer } from 'expo-audio';
import { File, Paths } from 'expo-file-system';

// ─── SFX assets ───
// Bundled MP3s — no runtime generation, no disk cache, no warm-up cost.
// Replacing the previous procedural synth cut ~220 lines of oscillator/ADSR
// code and produces far more musical / less "digital" feedback.
const SFX_SOURCES: Record<string, number> = {
  place:    require('../../assets/sounds/place.mp3'),
  clear:    require('../../assets/sounds/clear.mp3'),
  combo:    require('../../assets/sounds/combo.mp3'),
  gameOver: require('../../assets/sounds/gameOver.mp3'),
};

// ─── Ambient music (still procedural — replace with an MP3 asset later
//     if you want a fully curated soundscape) ───
const SAMPLE_RATE = 44100;
const CACHE_VERSION = 3;
const TAU = 2 * Math.PI;
const sine = (t: number, f: number) => Math.sin(TAU * f * t);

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

      // SFX — bundled assets, ready instantly. createAudioPlayer accepts
      // the module number returned by require() directly.
      for (const [name, source] of Object.entries(SFX_SOURCES)) {
        this.players[name] = createAudioPlayer(source);
      }

      this.initialized = true;

      // Ambient music — deferred so UI is interactive first.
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
