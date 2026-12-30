// Síntese com Web Audio. Todo som nasce aqui; não há nenhuma amostra gravada.
import { LAYERS, ROWS, STEPS, midiFor, midiToHz } from './theory.js';

const LOOKAHEAD = 0.12;
const TICK_MS = 25;

/** Grafo de mixagem e instrumentos, sobre qualquer contexto (ao vivo ou offline). */
class Synth {
  constructor(ctx) {
    this.ctx = ctx;
    const master = ctx.createDynamicsCompressor();
    master.threshold.value = -14;
    master.ratio.value = 5;
    const out = ctx.createGain();
    out.gain.value = 0.8;
    master.connect(out).connect(ctx.destination);

    const reverb = ctx.createConvolver();
    reverb.buffer = this.impulse(3.2);
    this.wet = ctx.createGain();
    reverb.connect(this.wet).connect(master);

    const sends = [0.9, 0.8, 0.12, 0.3];
    this.buses = LAYERS.map((_, i) => {
      const bus = ctx.createGain();
      const send = ctx.createGain();
      send.gain.value = sends[i];
      bus.connect(master);
      bus.connect(send).connect(reverb);
      return bus;
    });
    this.noise = this.noiseBuffer(1);
  }

  noiseBuffer(seconds) {
    const buffer = this.ctx.createBuffer(1, this.ctx.sampleRate * seconds, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    return buffer;
  }

  impulse(seconds) {
    const length = Math.floor(this.ctx.sampleRate * seconds);
    const buffer = this.ctx.createBuffer(2, length, this.ctx.sampleRate);
    for (let c = 0; c < 2; c++) {
      const data = buffer.getChannelData(c);
      let smooth = 0;
      for (let i = 0; i < length; i++) {
        const t = i / length;
        smooth += (Math.random() * 2 - 1 - smooth) * (0.75 - 0.6 * t);
        data[i] = smooth * (1 - t) ** 3.2;
      }
    }
    return buffer;
  }

  mix(song) {
    const now = this.ctx.currentTime;
    this.buses.forEach((bus, i) => bus.gain.setTargetAtTime((song.volumes[i] / 100) ** 1.6, now, 0.02));
    this.wet.gain.setTargetAtTime((song.space / 100) * 1.5, now, 0.02);
  }

  envelope(time, attack, peak, decay) {
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, time);
    g.gain.linearRampToValueAtTime(peak, time + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, time + attack + decay);
    return g;
  }

  osc(type, hz, start, stop, target, detune = 0) {
    const o = this.ctx.createOscillator();
    o.type = type;
    o.frequency.value = hz;
    o.detune.value = detune;
    o.connect(target);
    o.start(start);
    o.stop(stop);
    return o;
  }

  play(layer, row, time, song, stepLength) {
    if (layer === 3) return this.drum(row, time);
    const hz = midiToHz(midiFor(layer, row, song.root, song.scale));
    [this.bell, this.pad, this.bass][layer].call(this, hz, time, stepLength);
  }

  bell(hz, t) {
    const amp = this.envelope(t, 0.003, 0.26, 1.5);
    amp.connect(this.buses[0]);
    const depth = this.envelope(t, 0.001, hz * 1.6, 0.45);
    this.osc('sine', hz * 3.5, t, t + 1.6, depth);
    const carrier = this.osc('sine', hz, t, t + 1.6, amp);
    depth.connect(carrier.frequency);
    this.osc('sine', hz * 2.001, t, t + 1.6, amp, 3);
  }

  pad(hz, t, stepLength) {
    const hold = stepLength * 7;
    const end = t + hold + 0.9;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.085, t + Math.min(0.45, hold / 2));
    g.gain.setValueAtTime(0.085, t + hold);
    g.gain.linearRampToValueAtTime(0, end);
    const f = this.ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.Q.value = 0.8;
    f.frequency.setValueAtTime(380, t);
    f.frequency.linearRampToValueAtTime(1700, t + hold * 0.6);
    f.frequency.linearRampToValueAtTime(420, end);
    f.connect(g).connect(this.buses[1]);
    for (const detune of [-11, 0, 10]) this.osc('sawtooth', hz, t, end, f, detune);
  }

  bass(hz, t) {
    const amp = this.envelope(t, 0.008, 0.55, 0.55);
    const f = this.ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.setValueAtTime(900, t);
    f.frequency.exponentialRampToValueAtTime(180, t + 0.4);
    f.connect(amp).connect(this.buses[2]);
    this.osc('sawtooth', hz, t, t + 0.6, f);
    this.osc('sine', hz, t, t + 0.6, amp);
  }

  hit(t, type, freq, q, peak, decay) {
    const src = this.ctx.createBufferSource();
    src.buffer = this.noise;
    const f = this.ctx.createBiquadFilter();
    f.type = type;
    f.frequency.value = freq;
    f.Q.value = q;
    const amp = this.envelope(t, 0.001, peak, decay);
    src.connect(f).connect(amp).connect(this.buses[3]);
    src.start(t, Math.random() * 0.4);
    src.stop(t + decay + 0.02);
  }

  tone(t, type, from, to, peak, decay) {
    const amp = this.envelope(t, 0.002, peak, decay);
    amp.connect(this.buses[3]);
    const o = this.osc(type, from, t, t + decay + 0.02, amp);
    o.frequency.setValueAtTime(from, t);
    o.frequency.exponentialRampToValueAtTime(to, t + Math.min(0.12, decay));
  }

  drum(row, t) {
    switch (row) {
      case 0: return this.tone(t, 'sine', 150, 44, 0.95, 0.38);
      case 1: return this.tone(t, 'sine', 210, 95, 0.6, 0.3);
      case 2: this.tone(t, 'triangle', 240, 160, 0.3, 0.12); return this.hit(t, 'highpass', 1500, 0.5, 0.42, 0.18);
      case 3: this.hit(t, 'bandpass', 1300, 1.2, 0.6, 0.03); return this.hit(t + 0.022, 'bandpass', 1300, 1.2, 0.65, 0.16);
      case 4: return this.tone(t, 'triangle', 860, 780, 0.35, 0.06);
      case 5: return this.hit(t, 'highpass', 7500, 0.7, 0.24, 0.05);
      case 6: return this.hit(t, 'highpass', 6500, 0.7, 0.22, 0.32);
      default: this.tone(t, 'sine', 3100, 2950, 0.09, 0.5); return this.tone(t, 'sine', 4730, 4600, 0.06, 0.35);
    }
  }
}

const stepSeconds = (song) => 60 / song.bpm / 4;
const swingDelay = (song, step) => (step % 2 ? stepSeconds(song) * (song.swing / 100) : 0);

function playStep(synth, song, step, time, onNote) {
  for (let layer = 0; layer < LAYERS.length; layer++) {
    for (let row = 0; row < ROWS; row++) {
      if (!(song.grid[layer][row] & (1 << step))) continue;
      synth.play(layer, row, time, song, stepSeconds(song));
      onNote?.(layer, row);
    }
  }
}

export class Engine {
  /** @param getSong função que devolve o estado atual, lido a cada passo */
  constructor(getSong) {
    this.getSong = getSong;
    this.playing = false;
    this.queue = [];
    this.onBar = null;
  }

  async unlock() {
    if (!this.ctx) {
      this.ctx = new AudioContext({ latencyHint: 'interactive' });
      this.synth = new Synth(this.ctx);
      this.mix();
    }
    if (this.ctx.state !== 'running') await this.ctx.resume();
  }

  mix() { this.synth?.mix(this.getSong()); }

  async start() {
    await this.unlock();
    if (this.playing) return;
    this.playing = true;
    this.step = 0;
    this.nextTime = this.ctx.currentTime + 0.06;
    this.timer = setInterval(() => this.schedule(), TICK_MS);
    this.schedule();
  }

  stop() {
    this.playing = false;
    clearInterval(this.timer);
    this.queue = [];
  }

  schedule() {
    // Depois de uma aba suspensa, recomeça do agora em vez de disparar o atraso todo.
    if (this.nextTime < this.ctx.currentTime - 0.2) this.nextTime = this.ctx.currentTime + 0.05;
    while (this.nextTime < this.ctx.currentTime + LOOKAHEAD) {
      const song = this.getSong();
      const { step } = this;
      const time = this.nextTime + swingDelay(song, step);
      const notes = [];
      playStep(this.synth, song, step, time, (layer, row) => notes.push([layer, row]));
      this.queue.push({ time, step, notes });
      this.nextTime += stepSeconds(song);
      this.step = (step + 1) % STEPS;
      if (this.step === 0) this.onBar?.();
    }
  }

  /** Eventos cujo som já saiu, para o visual acompanhar o ouvido. */
  due() {
    const out = [];
    while (this.queue.length && this.queue[0].time <= this.ctx.currentTime) out.push(this.queue.shift());
    return out;
  }

  async preview(layer, row) {
    await this.unlock();
    const song = this.getSong();
    this.synth.play(layer, row, this.ctx.currentTime + 0.005, song, Math.min(0.1, stepSeconds(song)));
  }
}

/** Renderiza a música mais rápido que o tempo real. */
export async function renderSong(song, bars = 4, sampleRate = 44100) {
  const tail = 3;
  const length = stepSeconds(song) * STEPS * bars;
  const ctx = new OfflineAudioContext(2, Math.ceil((length + tail) * sampleRate), sampleRate);
  const synth = new Synth(ctx);
  synth.mix(song);
  for (let i = 0; i < bars * STEPS; i++) {
    const step = i % STEPS;
    playStep(synth, song, step, 0.05 + i * stepSeconds(song) + swingDelay(song, step));
  }
  return ctx.startRendering();
}
