// STILLWATER — every sound is synthesized with WebAudio: no audio files.
// A soft pad chord drifts under birdsong-ish chirps and water noise; the
// fishing actions (cast, plop, nibble, bite, reel, catch) are small
// envelopes of noise and sine. Starts on the first user gesture.

export class PondAudio {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.master = null;
    this.padTimer = 0;
    this.chordStep = 0;
  }

  ensure() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.85;
    this.master.connect(this.ctx.destination);
    this.startAmbience();
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.master) this.master.gain.value = this.muted ? 0 : 0.85;
    return this.muted;
  }

  // ---- building blocks -------------------------------------------------
  tone(freq, { type = 'sine', dur = 0.3, vol = 0.15, slideTo = null, delay = 0 } = {}) {
    if (!this.ctx) return;
    const t0 = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t0 + dur);
    gain.gain.setValueAtTime(0, t0);
    gain.gain.linearRampToValueAtTime(vol, t0 + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(gain).connect(this.master);
    osc.start(t0); osc.stop(t0 + dur + 0.05);
  }

  noise({ dur = 0.3, vol = 0.15, freq = 800, q = 0.8, slideTo = null, delay = 0, type = 'bandpass' } = {}) {
    if (!this.ctx) return;
    const t0 = this.ctx.currentTime + delay;
    const len = Math.max(1, Math.floor(this.ctx.sampleRate * dur));
    const buffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    const src = this.ctx.createBufferSource(); src.buffer = buffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = type; filter.Q.value = q;
    filter.frequency.setValueAtTime(freq, t0);
    if (slideTo) filter.frequency.exponentialRampToValueAtTime(Math.max(40, slideTo), t0 + dur);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0, t0);
    gain.gain.linearRampToValueAtTime(vol, t0 + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(filter).connect(gain).connect(this.master);
    src.start(t0);
  }

  // ---- ambience: slow pad chords + water + occasional chirp -------------
  startAmbience() {
    // Gentle water: looped filtered noise, breathing slowly.
    const len = this.ctx.sampleRate * 3;
    const buffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) { const w = Math.random() * 2 - 1; last = (last + 0.03 * w) / 1.03; data[i] = last * 3.2; }
    const src = this.ctx.createBufferSource(); src.buffer = buffer; src.loop = true;
    const filter = this.ctx.createBiquadFilter(); filter.type = 'lowpass'; filter.frequency.value = 420;
    const gain = this.ctx.createGain(); gain.gain.value = 0.05;
    const lfo = this.ctx.createOscillator(); lfo.frequency.value = 0.09;
    const lfoGain = this.ctx.createGain(); lfoGain.gain.value = 0.02;
    lfo.connect(lfoGain).connect(gain.gain);
    src.connect(filter).connect(gain).connect(this.master);
    src.start(); lfo.start();
    this.padChord();
  }

  padChord() {
    if (!this.ctx) return;
    // A slow I–vi–IV–V drift in D major, two soft detuned sines per note.
    const chords = [[146.83, 220, 293.66], [123.47, 185, 246.94], [98, 196, 293.66], [110, 164.81, 220]];
    const chord = chords[this.chordStep % chords.length];
    this.chordStep++;
    for (const f of chord) {
      this.tone(f, { dur: 7.5, vol: 0.028 });
      this.tone(f * 2.003, { dur: 7.5, vol: 0.011 });
    }
    this.padTimer = setTimeout(() => this.padChord(), 6200);
    if (Math.random() < 0.55) this.chirp();
  }

  chirp() {
    const base = 2400 + Math.random() * 1400;
    const notes = 2 + Math.floor(Math.random() * 3);
    for (let i = 0; i < notes; i++) {
      this.tone(base * (1 + Math.random() * 0.18), { dur: 0.11, vol: 0.022, slideTo: base * 0.82, delay: i * 0.16 });
    }
  }

  // ---- fishing actions ---------------------------------------------------
  cast()   { this.noise({ dur: 0.45, vol: 0.1, freq: 500, slideTo: 2200, q: 2.2 }); }
  plop()   { this.tone(320, { dur: 0.22, vol: 0.16, slideTo: 90 }); this.noise({ dur: 0.25, vol: 0.07, freq: 900, slideTo: 300 }); }
  nibble() { this.tone(660, { dur: 0.09, vol: 0.05, slideTo: 520 }); }
  bite()   { this.noise({ dur: 0.35, vol: 0.2, freq: 1400, slideTo: 500 }); this.tone(880, { dur: 0.16, vol: 0.1, slideTo: 1320 }); }
  hook()   { this.tone(520, { dur: 0.14, vol: 0.12, slideTo: 940 }); this.noise({ dur: 0.2, vol: 0.12, freq: 1800, slideTo: 700 }); }
  reelClick() { this.noise({ dur: 0.03, vol: 0.05, freq: 2600, q: 4 }); }
  surge()  { this.noise({ dur: 0.5, vol: 0.13, freq: 700, slideTo: 1600 }); }
  snap()   { this.noise({ dur: 0.12, vol: 0.22, freq: 3200, q: 1 }); this.tone(1400, { dur: 0.3, vol: 0.08, slideTo: 300 }); }
  escape() { this.noise({ dur: 0.6, vol: 0.12, freq: 1000, slideTo: 350 }); this.tone(392, { dur: 0.4, vol: 0.07, slideTo: 262 }); }
  coin()   { this.tone(1318, { dur: 0.12, vol: 0.09 }); this.tone(1760, { dur: 0.22, vol: 0.09, delay: 0.09 }); }
  buy()    { this.coin(); this.tone(1046, { dur: 0.18, vol: 0.07, delay: 0.18 }); }
  catchChime(rarity = 0) {
    const base = [523.25, 587.33, 659.25, 783.99, 1046.5][Math.min(4, rarity)];
    [1, 1.25, 1.5, 2].forEach((m, i) => this.tone(base * m, { dur: 0.5, vol: 0.09, delay: i * 0.11 }));
    this.noise({ dur: 0.4, vol: 0.1, freq: 1200, slideTo: 500 });
  }
  questDone() { [659.25, 783.99, 1046.5].forEach((f, i) => this.tone(f, { dur: 0.4, vol: 0.08, delay: i * 0.12 })); }
  dayEnd() { [392, 329.63, 261.63].forEach((f, i) => this.tone(f, { dur: 0.9, vol: 0.07, delay: i * 0.35 })); }
}
