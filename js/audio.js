(function (global) {
  "use strict";

  const NB = (global.NB = global.NB || {});

  class SoundEngine {
    constructor() {
      this.ctx = null;
      this.masterGain = null;
      this.volume = 0.75;
      this.enabled = true;
      this.muted = false;
      this.lastCollisionTime = 0;
    }

    init() {
      if (this.ctx) return;
      const AudioCtx = global.AudioContext || global.webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this._effectiveGain();
      this.masterGain.connect(this.ctx.destination);
    }

    unlock() {
      this.init();
      if (this.ctx && this.ctx.state === "suspended") {
        this.ctx.resume().catch(() => {});
      }
    }

    _effectiveGain() {
      if (!this.enabled || this.muted) return 0;
      return Math.max(0, Math.min(1, this.volume));
    }

    _syncGain() {
      if (this.masterGain && this.ctx) {
        this.masterGain.gain.setTargetAtTime(this._effectiveGain(), this.ctx.currentTime, 0.015);
      }
    }

    setVolume(val) {
      this.volume = Math.max(0, Math.min(1, val));
      this._syncGain();
    }

    setEnabled(flag) {
      this.enabled = Boolean(flag);
      this._syncGain();
    }

    setMuted(flag) {
      this.muted = Boolean(flag);
      this._syncGain();
    }

    _canPlay() {
      if (!this.enabled || this.muted) return false;
      this.unlock();
      return Boolean(this.ctx && this.masterGain);
    }

    playButton() {
      if (!this._canPlay()) return;
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(620, now);
      osc.frequency.exponentialRampToValueAtTime(920, now + 0.055);

      gain.gain.setValueAtTime(0.14, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.065);

      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.07);
    }

    playLaunch(powerRatio = 0.6) {
      if (!this._canPlay()) return;
      const now = this.ctx.currentTime;
      const p = Math.max(0.15, Math.min(1, powerRatio));

      // Kinetic coil thump + rising sweep
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(140 + p * 80, now);
      osc.frequency.exponentialRampToValueAtTime(360 + p * 260, now + 0.14);

      gain.gain.setValueAtTime(0.28 * (0.6 + 0.4 * p), now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);

      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.19);

      // Air burst transient
      const osc2 = this.ctx.createOscillator();
      const gain2 = this.ctx.createGain();
      osc2.type = "triangle";
      osc2.frequency.setValueAtTime(520 * p + 240, now);
      osc2.frequency.exponentialRampToValueAtTime(160, now + 0.09);
      gain2.gain.setValueAtTime(0.11, now);
      gain2.gain.exponentialRampToValueAtTime(0.001, now + 0.095);
      osc2.connect(gain2);
      gain2.connect(this.masterGain);
      osc2.start(now);
      osc2.stop(now + 0.1);
    }

    playCollision(impactSpeed = 200, material = "steel") {
      if (!this._canPlay()) return;
      const nowMs = performance.now();
      if (nowMs - this.lastCollisionTime < 35) return;
      this.lastCollisionTime = nowMs;

      const intensity = Math.max(0.08, Math.min(1, impactSpeed / 950));
      if (intensity < 0.09) return;

      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();

      let baseFreq = 260;
      let endFreq = 110;
      let wave = "triangle";

      if (material === "bumper") {
        baseFreq = 520;
        endFreq = 780;
        wave = "sine";
      } else if (material === "wall") {
        baseFreq = 210;
        endFreq = 95;
        wave = "triangle";
      } else if (material === "moving") {
        baseFreq = 340;
        endFreq = 180;
        wave = "square";
      }

      osc.type = wave;
      osc.frequency.setValueAtTime(baseFreq * (0.9 + intensity * 0.35), now);
      osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), now + 0.085);

      gain.gain.setValueAtTime(0.24 * intensity, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.095);

      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.1);
    }

    playTargetDestroy() {
      if (!this._canPlay()) return;
      const now = this.ctx.currentTime;
      const freqs = [523.25, 659.25, 1046.5];

      freqs.forEach((f, idx) => {
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        const start = now + idx * 0.035;
        osc.type = idx === 2 ? "sine" : "triangle";
        osc.frequency.setValueAtTime(f, start);
        osc.frequency.exponentialRampToValueAtTime(f * 1.12, start + 0.16);

        gain.gain.setValueAtTime(0.2, start);
        gain.gain.exponentialRampToValueAtTime(0.001, start + 0.24);

        osc.connect(gain);
        gain.connect(this.masterGain);
        osc.start(start);
        osc.stop(start + 0.25);
      });
    }

    playStepComplete() {
      if (!this._canPlay()) return;
      const now = this.ctx.currentTime;
      [587.33, 880].forEach((freq, i) => {
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        const t = now + i * 0.09;
        osc.type = "sine";
        osc.frequency.setValueAtTime(freq, t);
        gain.gain.setValueAtTime(0.2, t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.25);
        osc.connect(gain);
        gain.connect(this.masterGain);
        osc.start(t);
        osc.stop(t + 0.26);
      });
    }

    playHazard() {
      if (!this._canPlay()) return;
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = "sawtooth";
      osc.frequency.setValueAtTime(190, now);
      osc.frequency.linearRampToValueAtTime(75, now + 0.22);

      gain.gain.setValueAtTime(0.22, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);

      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.25);
    }

    playVictory() {
      if (!this._canPlay()) return;
      const now = this.ctx.currentTime;
      const notes = [523.25, 659.25, 783.99, 1046.5];
      notes.forEach((freq, i) => {
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        const t = now + i * 0.085;
        osc.type = "triangle";
        osc.frequency.setValueAtTime(freq, t);
        gain.gain.setValueAtTime(0.22, t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.34);
        osc.connect(gain);
        gain.connect(this.masterGain);
        osc.start(t);
        osc.stop(t + 0.35);
      });
    }

    playGameOver() {
      if (!this._canPlay()) return;
      const now = this.ctx.currentTime;
      const notes = [330, 277.18, 220, 164.81];
      notes.forEach((freq, i) => {
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        const t = now + i * 0.11;
        osc.type = "sawtooth";
        osc.frequency.setValueAtTime(freq, t);
        gain.gain.setValueAtTime(0.14, t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.28);
        osc.connect(gain);
        gain.connect(this.masterGain);
        osc.start(t);
        osc.stop(t + 0.3);
      });
    }
  }

  NB.Audio = new SoundEngine();
})(window);

