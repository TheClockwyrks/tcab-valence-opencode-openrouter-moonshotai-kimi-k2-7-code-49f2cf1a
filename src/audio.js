export class AudioManager {
  constructor(baseUrl) {
    this.baseUrl = baseUrl;
    this.ctx = null;
    this.buffers = new Map();
    this.muted = false;
    this.musicSource = null;
    this.musicStarted = false;
  }

  async init() {
    if (this.ctx) return;
    this.ctx = new (window.AudioContext || window.webkitAudioContext)();
    const names = [
      'audio/shot.wav',
      'audio/build.wav',
      'audio/bond_snap.wav',
      'audio/nuclear_crack.wav',
      'audio/neutralize.wav',
      'audio/leak_alarm.wav',
      'audio/reveal.wav',
      'audio/music.wav',
    ];
    for (const n of names) {
      try {
        const res = await fetch(this.baseUrl + n);
        const data = await res.arrayBuffer();
        const buffer = await this.ctx.decodeAudioData(data);
        this.buffers.set(n, buffer);
      } catch (e) {
        // Continue without sound if a file fails.
      }
    }
  }

  async resume() {
    if (!this.ctx) await this.init();
    if (this.ctx && this.ctx.state === 'suspended') await this.ctx.resume();
    if (this.ctx && !this.musicStarted && !this.muted) this.startMusic();
  }

  setMuted(m) {
    this.muted = m;
    if (!this.ctx) return;
    if (this.muted) {
      if (this.musicSource) { try { this.musicSource.stop(); } catch {} this.musicSource = null; this.musicStarted = false; }
    } else {
      this.startMusic();
    }
  }

  startMusic() {
    if (this.musicStarted || this.muted || !this.buffers.has('audio/music.wav')) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.buffers.get('audio/music.wav');
    src.loop = true;
    const gain = this.ctx.createGain();
    gain.gain.value = 0.35;
    src.connect(gain).connect(this.ctx.destination);
    src.start();
    this.musicSource = src;
    this.musicStarted = true;
  }

  play(name, volume = 1, variation = 0) {
    if (this.muted || !this.ctx || !this.buffers.has(name)) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.buffers.get(name);
    if (variation > 0) src.playbackRate.value = 1 + (Math.random() - 0.5) * variation;
    const gain = this.ctx.createGain();
    gain.gain.value = volume;
    src.connect(gain).connect(this.ctx.destination);
    src.start();
  }
}
