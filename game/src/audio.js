// WebAudio synth sounds — no audio files, everything is generated.
// The context is created lazily on the first user gesture; headless runs stay silent.
export function createSfx() {
  const sfx = {
    ctx: null,
    master: null,
    muted: false,
    thrustOsc: null,
    thrustGain: null,

    ensure() {
      if (this.ctx) return true;
      try {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return false;
        this.ctx = new AC();
        this.master = this.ctx.createGain();
        this.master.gain.value = 0.35;
        this.master.connect(this.ctx.destination);
        return true;
      } catch {
        return false;
      }
    },

    unlock() {
      if (this.ensure() && this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
    },

    toggleMute() {
      this.muted = !this.muted;
      if (this.master) this.master.gain.value = this.muted ? 0 : 0.35;
      return this.muted;
    },

    // Short oscillator blip with an exponential decay envelope.
    tone(freq, dur, type = 'sine', vol = 0.5, slideTo = null) {
      if (this.muted || !this.ensure()) return;
      try {
        const t0 = this.ctx.currentTime;
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = type;
        osc.frequency.setValueAtTime(freq, t0);
        if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t0 + dur);
        g.gain.setValueAtTime(vol, t0);
        g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
        osc.connect(g);
        g.connect(this.master);
        osc.start(t0);
        osc.stop(t0 + dur + 0.02);
      } catch { /* audio is cosmetic; never break the game */ }
    },

    ping() { this.tone(880, 0.5, 'sine', 0.4, 440); this.tone(1320, 0.3, 'sine', 0.15); },
    chime() {
      this.tone(523, 0.35, 'sine', 0.4);
      setTimeout(() => this.tone(659, 0.35, 'sine', 0.4), 110);
      setTimeout(() => this.tone(784, 0.6, 'sine', 0.45), 220);
    },
    clink() { this.tone(1900, 0.12, 'triangle', 0.35, 1200); this.tone(2500, 0.08, 'square', 0.12); },
    dock() { this.tone(180, 0.25, 'triangle', 0.5, 90); this.tone(90, 0.3, 'sine', 0.5, 60); },
    alarm() { this.tone(220, 0.35, 'sawtooth', 0.3, 160); },
    click() { this.tone(660, 0.07, 'square', 0.2); },

    // Looping engine hum while thrusting; gain follows the thrust key.
    thrust(on) {
      if (this.muted) on = false;
      if (on && !this.thrustOsc) {
        if (!this.ensure()) return;
        try {
          const osc = this.ctx.createOscillator();
          const g = this.ctx.createGain();
          osc.type = 'sawtooth';
          osc.frequency.value = 55;
          g.gain.value = 0.0;
          g.gain.linearRampToValueAtTime(0.16, this.ctx.currentTime + 0.1);
          const filt = this.ctx.createBiquadFilter();
          filt.type = 'lowpass';
          filt.frequency.value = 320;
          osc.connect(filt);
          filt.connect(g);
          g.connect(this.master);
          osc.start();
          this.thrustOsc = osc;
          this.thrustGain = g;
        } catch { /* ignore */ }
      } else if (!on && this.thrustOsc) {
        try {
          const osc = this.thrustOsc;
          const g = this.thrustGain;
          g.gain.linearRampToValueAtTime(0.0, this.ctx.currentTime + 0.08);
          setTimeout(() => { try { osc.stop(); } catch { /* ignore */ } }, 150);
        } catch { /* ignore */ }
        this.thrustOsc = null;
        this.thrustGain = null;
      }
    },
  };
  return sfx;
}
