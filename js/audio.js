// Todo el sonido se sintetiza con WebAudio: no hay archivos.
'use strict';
const Sound = {
  ctx: null, playing: false, step: 0, next: 0,
  init() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {}); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const c = this.ctx = new AC();
    this.sfx = c.createGain(); this.music = c.createGain();
    this.sfx.connect(c.destination); this.music.connect(c.destination);
    this.noiseBuf = c.createBuffer(1, c.sampleRate / 2, c.sampleRate);
    const d = this.noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    this.volumes();
    setInterval(() => this.schedule(), 60);
  },
  volumes() {
    if (!this.ctx) return;
    this.sfx.gain.value = Save.data.sfx; this.music.gain.value = Save.data.music * .5;
  },
  tone(type, f0, f1, dur, vol, at = this.ctx.currentTime, out = this.sfx) {
    const c = this.ctx, o = c.createOscillator(), g = c.createGain();
    o.type = type; o.frequency.setValueAtTime(f0, at); o.frequency.exponentialRampToValueAtTime(f1, at + dur);
    g.gain.setValueAtTime(.0001, at); g.gain.linearRampToValueAtTime(vol, at + .008); g.gain.exponentialRampToValueAtTime(.0001, at + dur);
    o.connect(g).connect(out); o.start(at); o.stop(at + dur + .02);
  },
  noise(freq, dur, vol, at = this.ctx.currentTime, out = this.sfx, type = 'bandpass') {
    const c = this.ctx, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    s.buffer = this.noiseBuf; f.type = type; f.frequency.value = freq;
    g.gain.setValueAtTime(vol, at); g.gain.exponentialRampToValueAtTime(.0001, at + dur);
    s.connect(f).connect(g).connect(out); s.start(at); s.stop(at + dur);
  },
  quack(at, pitch = 1) { // sierra filtrada con formante nasal
    const c = this.ctx, o = c.createOscillator(), f = c.createBiquadFilter(), g = c.createGain();
    o.type = 'sawtooth'; o.frequency.setValueAtTime(330 * pitch, at); o.frequency.exponentialRampToValueAtTime(190 * pitch, at + .17);
    f.type = 'bandpass'; f.Q.value = 4; f.frequency.setValueAtTime(1500, at); f.frequency.exponentialRampToValueAtTime(850, at + .17);
    g.gain.setValueAtTime(.0001, at); g.gain.linearRampToValueAtTime(.9, at + .015); g.gain.exponentialRampToValueAtTime(.0001, at + .19);
    o.connect(f).connect(g).connect(this.sfx); o.start(at); o.stop(at + .2);
  },
  corns: 0, lastCorn: 0,
  play(name) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    switch (name) {
      case 'corn':
        this.corns = t - this.lastCorn < .4 ? Math.min(this.corns + 1, 12) : 0; this.lastCorn = t;
        this.tone('triangle', 700 * 2 ** (this.corns / 12), 1050 * 2 ** (this.corns / 12), .1, .28); break;
      case 'jump': this.tone('sine', 280, 620, .17, .35); break;
      case 'slide': this.noise(900, .28, .4); break;
      case 'lane': this.noise(1800, .08, .16); break;
      case 'quack': this.quack(t); break;
      case 'power': [0, 4, 7, 12].forEach((n, i) => this.tone('square', 440 * 2 ** (n / 12), 440 * 2 ** (n / 12), .13, .14, t + i * .07)); break;
      case 'pop': this.tone('sine', 900, 180, .16, .5); this.noise(3000, .12, .3); break;
      case 'flap': this.noise(700, .12, .5); this.tone('sine', 380, 760, .12, .22); break;
      case 'boing': this.tone('sine', 150, 560, .28, .5); this.tone('sine', 900, 180, .16, .3); break;
      case 'splash': this.noise(700, .5, .7, t, this.sfx, 'lowpass'); this.noise(2600, .25, .25); break;
      case 'bump': this.tone('square', 150, 70, .15, .3); this.quack(t + .05, 1.25); break;
      case 'crash': this.noise(300, .4, 1, t, this.sfx, 'lowpass'); this.tone('triangle', 1250, 1180, .6, .3); this.quack(t + .12, .8); this.quack(t + .36, .62); break;
      case 'click': this.tone('sine', 520, 700, .06, .25); break;
      case 'tick': this.tone('square', 660, 660, .08, .14); break;
    }
  },
  // Bucle de música: Do - La m - Fa - Sol con bajo saltarín y melodía.
  schedule() {
    if (!this.ctx || !this.playing || Save.data.music <= 0) { this.next = 0; return; }
    const now = this.ctx.currentTime, len = 60 / this.bpm() / 4;
    if (this.next < now) this.next = now + .05;
    const hz = n => 261.63 * 2 ** (n / 12);
    const roots = [0, -3, -7, -5, 0, -3, -7, -5], minor = [0, 1, 0, 0, 0, 1, 0, 0];
    const tune = [12, , 7, 12, , 16, , 14, 12, , 9, , 7, , 4, , 9, , 5, 9, , 12, , 9, 11, , 7, 11, 14, , 11, , 12, , 16, , 19, , 16, , 12, , 9, 12, 16, , 12, , 17, , 16, , 14, , 12, , 14, , 11, , 7, , , ,];
    while (this.next < now + .2) {
      const s = this.step++ % 128, bar = s >> 4, b = s % 16, at = this.next, r = roots[bar];
      if (b % 8 === 0) this.tone('triangle', hz(r - 12), hz(r - 12), .22, .5, at, this.music);
      if (b % 8 === 6) this.tone('triangle', hz(r - 5), hz(r - 5), .14, .4, at, this.music);
      if (b % 4 === 2) for (const n of [0, minor[bar] ? 3 : 4, 7]) this.tone('triangle', hz(r + n), hz(r + n), .1, .11, at, this.music);
      const n = tune[s % 64];
      if (n !== undefined) this.tone('square', hz(n), hz(n), .13, .07, at, this.music);
      if (b % 8 === 4) this.noise(1800, .1, .2, at, this.music);
      if (b % 2 === 0) this.noise(8000, .03, .1, at, this.music);
      this.next += len;
    }
  },
  bpm: () => 118,
};
