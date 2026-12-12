// Procedural WebAudio: no audio files, every sound is a few oscillators.
// A low tide-drone under the game, bright chimes for seals, a wail for wraiths.

export class SoundEngine {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.droneNodes = null;
  }

  ensure() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.5;
    this.master.connect(this.ctx.destination);
    this.startDrone();
  }

  startDrone() {
    const ctx = this.ctx;
    const gain = ctx.createGain();
    gain.gain.value = 0.035;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 320;
    for (const freq of [55, 82.5, 110.3]) {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.value = freq;
      osc.connect(filter);
      osc.start();
    }
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 0.07;
    const lfoGain = ctx.createGain();
    lfoGain.gain.value = 140;
    lfo.connect(lfoGain).connect(filter.frequency);
    lfo.start();
    filter.connect(gain).connect(this.master);
    this.droneNodes = { gain };
  }

  tone(freq, dur, type = 'sine', vol = 0.16, slideTo = null, delay = 0) {
    if (!this.ctx || this.muted) return;
    const ctx = this.ctx;
    const t0 = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
    gain.gain.setValueAtTime(vol, t0);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(gain).connect(this.master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  step() { this.tone(140 + Math.random() * 40, 0.05, 'triangle', 0.03); }
  seal() { [880, 1174, 1568].forEach((f, i) => this.tone(f, 0.22, 'sine', 0.14, null, i * 0.07)); }
  key() { this.tone(660, 0.14, 'square', 0.06); this.tone(990, 0.2, 'square', 0.06, null, 0.1); }
  gate() { this.tone(90, 0.5, 'sawtooth', 0.1, 55); this.tone(440, 0.3, 'sine', 0.1, null, 0.15); }
  powerup() { [523, 784, 1046].forEach((f, i) => this.tone(f, 0.16, 'triangle', 0.12, null, i * 0.06)); }
  hurt() { this.tone(220, 0.3, 'sawtooth', 0.16, 70); }
  trap() { this.tone(1200, 0.12, 'square', 0.08, 300); }
  portal() { this.tone(300, 0.45, 'sine', 0.14, 1400); }
  wail() { this.tone(740, 0.7, 'sine', 0.05, 980); }
  locked() { this.tone(180, 0.15, 'square', 0.09); this.tone(160, 0.18, 'square', 0.09, null, 0.14); }
  clear() { [523, 659, 784, 1046, 1318].forEach((f, i) => this.tone(f, 0.4, 'triangle', 0.15, null, i * 0.11)); }
  gameOver() { [392, 330, 262, 196].forEach((f, i) => this.tone(f, 0.45, 'triangle', 0.14, null, i * 0.18)); }
  click() { this.tone(700, 0.06, 'triangle', 0.08); }

  toggleMute() {
    this.muted = !this.muted;
    if (this.master) this.master.gain.value = this.muted ? 0 : 0.5;
    return this.muted;
  }
}
