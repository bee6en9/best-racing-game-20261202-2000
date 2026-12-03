// EMBER APEX — sound, synthesized with WebAudio (code only, no audio
// files). Engine hum follows speed, skid is filtered noise, laps chime,
// the countdown beeps, the finish plays a short arpeggio. Everything ducks
// briefly on a hard wall hit (dachshund #1: music dips half a beat).

export class AudioEngine {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.engineOsc1 = null;
    this.engineOsc2 = null;
    this.engineGain = null;
    this.skidSrc = null;
    this.skidGain = null;
    this.muted = false;
    this._duckUntil = 0;
  }

  // Must be called from a user gesture (click / key).
  unlock() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.5;
    this.master.connect(this.ctx.destination);
    // Engine: two detuned saws through a lowpass.
    this.engineOsc1 = this.ctx.createOscillator();
    this.engineOsc1.type = 'sawtooth';
    this.engineOsc2 = this.ctx.createOscillator();
    this.engineOsc2.type = 'square';
    const filt = this.ctx.createBiquadFilter();
    filt.type = 'lowpass';
    filt.frequency.value = 900;
    this.engineGain = this.ctx.createGain();
    this.engineGain.gain.value = 0;
    this.engineOsc1.connect(filt);
    this.engineOsc2.connect(filt);
    filt.connect(this.engineGain);
    this.engineGain.connect(this.master);
    this.engineOsc1.start();
    this.engineOsc2.start();
    // Skid: looping noise buffer through a bandpass.
    const len = this.ctx.sampleRate * 1;
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    this.skidSrc = this.ctx.createBufferSource();
    this.skidSrc.buffer = buf;
    this.skidSrc.loop = true;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 900;
    bp.Q.value = 0.8;
    this.skidGain = this.ctx.createGain();
    this.skidGain.gain.value = 0;
    this.skidSrc.connect(bp);
    bp.connect(this.skidGain);
    this.skidGain.connect(this.master);
    this.skidSrc.start();
  }

  setMuted(m) {
    this.muted = m;
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(m ? 0 : 0.5, this.ctx.currentTime, 0.05);
    }
  }

  // Per-frame: engine pitch follows speed, skid noise follows drifting.
  update(speed, maxSpeed, drifting, offTrack) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const k = Math.min(1, Math.abs(speed) / maxSpeed);
    const duck = t < this._duckUntil ? 0.35 : 1;
    this.engineOsc1.frequency.setTargetAtTime(55 + k * 165, t, 0.06);
    this.engineOsc2.frequency.setTargetAtTime((55 + k * 165) * 1.5, t, 0.06);
    this.engineGain.gain.setTargetAtTime((0.05 + k * 0.075) * duck, t, 0.08);
    const skid = drifting && Math.abs(speed) > 120 ? 0.11 : 0;
    this.skidGain.gain.setTargetAtTime(offTrack ? skid * 0.4 : skid, t, 0.05);
  }

  duck() {
    if (this.ctx) this._duckUntil = this.ctx.currentTime + 0.25;
  }

  beep(freq, dur, vol = 0.2, when = 0) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime + when;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = 'sine';
    o.frequency.value = freq;
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g);
    g.connect(this.master);
    o.start(t);
    o.stop(t + dur + 0.02);
  }

  countdownTick() {
    this.beep(440, 0.12, 0.22);
  }

  go() {
    this.beep(880, 0.35, 0.28);
  }

  lapChime() {
    this.beep(660, 0.12, 0.2);
    this.beep(990, 0.2, 0.2, 0.1);
  }

  wallThud(hard) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = 'sine';
    o.frequency.setValueAtTime(hard ? 90 : 140, t);
    o.frequency.exponentialRampToValueAtTime(45, t + 0.14);
    g.gain.setValueAtTime(hard ? 0.5 : 0.25, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
    o.connect(g);
    g.connect(this.master);
    o.start(t);
    o.stop(t + 0.2);
    if (hard) this.duck();
  }

  fanfare() {
    const notes = [523, 659, 784, 1047];
    notes.forEach((f, i) => this.beep(f, 0.28, 0.22, i * 0.13));
  }
}
