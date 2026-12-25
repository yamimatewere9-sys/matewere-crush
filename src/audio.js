/* ============================================================
   MATEWERE CRUSH — Web Audio Synthesizer & Haptics Engine
   Zero external audio files required; ultra-light for Android.
   ============================================================ */
(function (global) {
  'use strict';

  const PENTATONIC = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5, 1174.66, 1318.51, 1567.98];
  const BGM_MELODY = [
    523.25, 659.25, 783.99, 659.25, 880.0, 783.99, 659.25, 587.33,
    523.25, 587.33, 659.25, 783.99, 1046.5, 880.0, 783.99, 659.25,
    698.46, 880.0, 1046.5, 880.0, 783.99, 659.25, 587.33, 0,
    587.33, 698.46, 783.99, 659.25, 523.25, 0, 523.25, 0
  ];
  const BGM_BASS = [
    261.63, 0, 261.63, 0, 220.0, 0, 220.0, 0,
    196.0, 0, 196.0, 0, 261.63, 0, 261.63, 0,
    174.61, 0, 174.61, 0, 196.0, 0, 196.0, 0,
    196.0, 0, 174.61, 0, 130.81, 0, 196.0, 0
  ];

  class SoundEngine {
    constructor() {
      this.ctx = null;
      this.masterGain = null;
      this.musicGain = null;
      this.sfxGain = null;
      this.musicEnabled = true;
      this.sfxEnabled = true;
      this.hapticsEnabled = true;
      this.bgmTimer = null;
      this.bgmStep = 0;
      this.bgmPlaying = false;
      this.unlocked = false;
      this.noiseBuffer = null;
    }

    init() {
      if (this.ctx) return;
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      try {
        this.ctx = new AudioCtx();
        this.masterGain = this.ctx.createGain();
        this.masterGain.gain.value = 0.85;
        this.masterGain.connect(this.ctx.destination);

        this.musicGain = this.ctx.createGain();
        this.musicGain.gain.value = this.musicEnabled ? 0.16 : 0;
        this.musicGain.connect(this.masterGain);

        this.sfxGain = this.ctx.createGain();
        this.sfxGain.gain.value = this.sfxEnabled ? 0.55 : 0;
        this.sfxGain.connect(this.masterGain);

        // Pre-build short white noise buffer for crunches/bursts
        const sampleRate = this.ctx.sampleRate;
        const length = Math.floor(sampleRate * 0.25);
        this.noiseBuffer = this.ctx.createBuffer(1, length, sampleRate);
        const data = this.noiseBuffer.getChannelData(0);
        for (let i = 0; i < length; i++) {
          data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (sampleRate * 0.08));
        }
      } catch (e) {
        this.ctx = null;
      }
    }

    unlock() {
      if (!this.ctx) this.init();
      if (!this.ctx) return;
      if (this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      this.unlocked = true;
      if (this.musicEnabled && !this.bgmPlaying) {
        this.startMusic();
      }
    }

    configure({ musicEnabled, sfxEnabled, hapticsEnabled }) {
      if (typeof musicEnabled === 'boolean') this.musicEnabled = musicEnabled;
      if (typeof sfxEnabled === 'boolean') this.sfxEnabled = sfxEnabled;
      if (typeof hapticsEnabled === 'boolean') this.hapticsEnabled = hapticsEnabled;
      if (this.musicGain && this.ctx) {
        this.musicGain.gain.setTargetAtTime(this.musicEnabled ? 0.16 : 0, this.ctx.currentTime, 0.05);
      }
      if (this.sfxGain && this.ctx) {
        this.sfxGain.gain.setTargetAtTime(this.sfxEnabled ? 0.55 : 0, this.ctx.currentTime, 0.03);
      }
      if (this.musicEnabled && this.unlocked && !this.bgmPlaying) {
        this.startMusic();
      } else if (!this.musicEnabled && this.bgmPlaying) {
        this.stopMusic();
      }
    }

    startMusic() {
      if (this.bgmPlaying || !this.musicEnabled || !this.ctx) return;
      this.bgmPlaying = true;
      const stepMs = 215; // Cheerful upbeat ~140 BPM eighth notes
      const tick = () => {
        if (!this.bgmPlaying || !this.ctx || !this.musicEnabled) return;
        if (this.ctx.state === 'running' && !document.hidden) {
          const now = this.ctx.currentTime;
          const idx = this.bgmStep % BGM_MELODY.length;
          const note = BGM_MELODY[idx];
          const bass = BGM_BASS[idx];

          if (note > 0) {
            this._playTone(note, 'triangle', 0.16, 0.34, now, this.musicGain, 1.0);
            this._playTone(note * 2, 'sine', 0.05, 0.12, now, this.musicGain, 1.0);
          }
          if (bass > 0) {
            this._playTone(bass, 'sine', 0.22, 0.28, now, this.musicGain, 1.0);
          }
          // Soft tropical shaker on off-beats
          if (idx % 2 === 1 && this.noiseBuffer) {
            const src = this.ctx.createBufferSource();
            src.buffer = this.noiseBuffer;
            const filter = this.ctx.createBiquadFilter();
            filter.type = 'highpass';
            filter.frequency.value = 5000;
            const g = this.ctx.createGain();
            g.gain.setValueAtTime(0.06, now);
            g.gain.exponentialRampToValueAtTime(0.001, now + 0.045);
            src.connect(filter);
            filter.connect(g);
            g.connect(this.musicGain);
            src.start(now);
            src.stop(now + 0.05);
          }
          this.bgmStep++;
        }
        this.bgmTimer = setTimeout(tick, stepMs);
      };
      this.bgmTimer = setTimeout(tick, 120);
    }

    stopMusic() {
      this.bgmPlaying = false;
      if (this.bgmTimer) {
        clearTimeout(this.bgmTimer);
        this.bgmTimer = null;
      }
    }

    _playTone(freq, type, dur, vol, startTime, dest, pitchEndMult = 1.0) {
      if (!this.ctx || !dest) return;
      const t = startTime != null ? startTime : this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, t);
      if (pitchEndMult !== 1.0) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(30, freq * pitchEndMult), t + dur);
      }
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(vol, t + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      osc.connect(g);
      g.connect(dest);
      osc.start(t);
      osc.stop(t + dur + 0.02);
    }

    _playNoise(dur, vol, cutoff = 1800, type = 'bandpass') {
      if (!this.ctx || !this.sfxEnabled || !this.noiseBuffer) return;
      const t = this.ctx.currentTime;
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const filter = this.ctx.createBiquadFilter();
      filter.type = type;
      filter.frequency.value = cutoff;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(vol, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + dur);
      src.connect(filter);
      filter.connect(g);
      g.connect(this.sfxGain);
      src.start(t);
      src.stop(t + dur + 0.02);
    }

    vibrate(pattern) {
      if (!this.hapticsEnabled) return;
      try {
        if (window.AndroidBridge && typeof window.AndroidBridge.vibrate === 'function') {
          const ms = Array.isArray(pattern) ? pattern[0] : pattern;
          window.AndroidBridge.vibrate(ms);
        } else if (navigator.vibrate) {
          navigator.vibrate(pattern);
        }
      } catch (e) {}
    }

    click() {
      if (!this.sfxEnabled || !this.ctx) return;
      const t = this.ctx.currentTime;
      this._playTone(720, 'sine', 0.07, 0.25, t, this.sfxGain, 1.35);
      this.vibrate(8);
    }

    select() {
      if (!this.sfxEnabled || !this.ctx) return;
      const t = this.ctx.currentTime;
      this._playTone(580, 'triangle', 0.065, 0.22, t, this.sfxGain, 1.2);
      this.vibrate(10);
    }

    swap() {
      if (!this.sfxEnabled || !this.ctx) return;
      const t = this.ctx.currentTime;
      this._playTone(340, 'sine', 0.09, 0.18, t, this.sfxGain, 1.65);
    }

    invalid() {
      if (!this.sfxEnabled || !this.ctx) return;
      const t = this.ctx.currentTime;
      this._playTone(230, 'triangle', 0.11, 0.24, t, this.sfxGain, 0.72);
      this._playTone(170, 'triangle', 0.13, 0.2, t + 0.07, this.sfxGain, 0.65);
      this.vibrate([25, 30, 25]);
    }

    drop() {
      if (!this.sfxEnabled || !this.ctx) return;
      const t = this.ctx.currentTime;
      this._playTone(190, 'sine', 0.055, 0.11, t, this.sfxGain, 0.55);
    }

    match(combo = 1, count = 3) {
      if (!this.sfxEnabled || !this.ctx) return;
      const t = this.ctx.currentTime;
      const idx = Math.min(PENTATONIC.length - 1, Math.max(0, combo - 1));
      const base = PENTATONIC[idx];
      this._playTone(base, 'triangle', 0.18, 0.34, t, this.sfxGain, 1.15);
      this._playTone(base * 1.25, 'sine', 0.22, 0.22, t + 0.04, this.sfxGain, 1.05);
      if (count >= 4) {
        this._playTone(base * 1.5, 'sine', 0.28, 0.28, t + 0.08, this.sfxGain, 1.1);
      }
      this._playNoise(0.08, 0.14, 2200 + combo * 260, 'bandpass');
      this.vibrate(count >= 4 ? 24 : 14);
    }

    striped() {
      if (!this.sfxEnabled || !this.ctx) return;
      const t = this.ctx.currentTime;
      this._playTone(980, 'sawtooth', 0.24, 0.16, t, this.sfxGain, 0.28);
      this._playTone(440, 'triangle', 0.28, 0.28, t, this.sfxGain, 2.2);
      this._playNoise(0.22, 0.28, 3200, 'highpass');
      this.vibrate(32);
    }

    wrapped() {
      if (!this.sfxEnabled || !this.ctx) return;
      const t = this.ctx.currentTime;
      this._playTone(170, 'sine', 0.32, 0.45, t, this.sfxGain, 0.35);
      this._playTone(320, 'triangle', 0.22, 0.28, t + 0.02, this.sfxGain, 0.4);
      this._playNoise(0.26, 0.38, 700, 'lowpass');
      this.vibrate(45);
    }

    rainbow() {
      if (!this.sfxEnabled || !this.ctx) return;
      const t = this.ctx.currentTime;
      PENTATONIC.forEach((f, i) => {
        this._playTone(f, 'sine', 0.24, 0.18, t + i * 0.04, this.sfxGain, 1.1);
      });
      this._playTone(180, 'triangle', 0.4, 0.32, t, this.sfxGain, 0.5);
      this._playNoise(0.35, 0.25, 2400, 'bandpass');
      this.vibrate([35, 25, 55]);
    }

    frostBreak() {
      if (!this.sfxEnabled || !this.ctx) return;
      const t = this.ctx.currentTime;
      this._playTone(1450, 'sine', 0.08, 0.16, t, this.sfxGain, 0.65);
      this._playNoise(0.09, 0.2, 4800, 'highpass');
    }

    booster() {
      if (!this.sfxEnabled || !this.ctx) return;
      const t = this.ctx.currentTime;
      this._playTone(520, 'triangle', 0.12, 0.3, t, this.sfxGain, 1.8);
      this._playTone(780, 'sine', 0.2, 0.26, t + 0.06, this.sfxGain, 1.4);
      this.vibrate(25);
    }

    starPop(starNum) {
      if (!this.sfxEnabled || !this.ctx) return;
      const t = this.ctx.currentTime;
      const freq = [659.25, 783.99, 1046.5][Math.min(2, Math.max(0, starNum - 1))];
      this._playTone(freq, 'triangle', 0.28, 0.36, t, this.sfxGain, 1.04);
      this._playTone(freq * 1.5, 'sine', 0.28, 0.22, t + 0.04, this.sfxGain, 1.02);
      this.vibrate(22);
    }

    win() {
      if (!this.sfxEnabled || !this.ctx) return;
      const t = this.ctx.currentTime;
      const fanfare = [523.25, 659.25, 783.99, 1046.5, 783.99, 1046.5, 1318.51];
      const times = [0, 0.09, 0.18, 0.28, 0.42, 0.52, 0.64];
      fanfare.forEach((f, i) => {
        this._playTone(f, 'triangle', 0.38, 0.32, t + times[i], this.sfxGain, 1.01);
        this._playTone(f * 0.5, 'sine', 0.34, 0.18, t + times[i], this.sfxGain, 1.0);
      });
      this.vibrate([30, 30, 40, 30, 70]);
    }

    lose() {
      if (!this.sfxEnabled || !this.ctx) return;
      const t = this.ctx.currentTime;
      const notes = [440, 392, 349.23, 293.66];
      notes.forEach((f, i) => {
        this._playTone(f, 'triangle', 0.28, 0.26, t + i * 0.14, this.sfxGain, 0.94);
      });
      this.vibrate([40, 40, 60]);
    }

    reward() {
      if (!this.sfxEnabled || !this.ctx) return;
      const t = this.ctx.currentTime;
      [659.25, 880, 1046.5, 1318.51].forEach((f, i) => {
        this._playTone(f, 'sine', 0.25, 0.26, t + i * 0.07, this.sfxGain, 1.03);
      });
      this.vibrate([20, 20, 35]);
    }
  }

  global.MatewereAudio = new SoundEngine();
})(window);
