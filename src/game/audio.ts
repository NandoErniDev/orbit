type Sfx = "jump" | "land" | "pickup" | "secret" | "node" | "launch" | "ui" | "checkpoint" | "hurt" | "wake";

const AMBIENCE: Record<string, { root: number; fifth: number; filter: number; noise: number }> = {
  verdant: { root: 110, fifth: 164.8, filter: 700, noise: 0.016 },
  dune: { root: 82.4, fifth: 123.5, filter: 420, noise: 0.05 },
  nivalis: { root: 146.8, fifth: 220, filter: 1500, noise: 0.028 },
  vulcan: { root: 61.7, fifth: 92.5, filter: 260, noise: 0.07 },
  machina: { root: 98, fifth: 147, filter: 1100, noise: 0.02 },
  space: { root: 55, fifth: 82.4, filter: 320, noise: 0.012 },
};

export class Sound {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private ambientGain: GainNode | null = null;
  private ambientNodes: AudioNode[] = [];
  private volume = 0.55;
  private muted = false;
  private currentAmbience = "";

  get ready() {
    return this.ctx !== null;
  }

  init() {
    if (this.ctx) {
      void this.ctx.resume();
      return;
    }
    const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return;
    const ctx = new Ctor();
    this.ctx = ctx;
    this.master = ctx.createGain();
    this.master.gain.value = this.muted ? 0 : this.volume;
    this.master.connect(ctx.destination);
    this.ambientGain = ctx.createGain();
    this.ambientGain.gain.value = 0.0;
    this.ambientGain.connect(this.master);
    this.currentAmbience = "";
    this.setAmbience("space");
  }

  setVolume(volume: number) {
    this.volume = volume;
    if (this.master) this.master.gain.value = this.muted ? 0 : volume;
  }

  setMuted(muted: boolean) {
    this.muted = muted;
    if (this.master) this.master.gain.value = muted ? 0 : this.volume;
  }

  setAmbience(id: string) {
    if (!this.ctx || !this.ambientGain) return;
    if (this.currentAmbience === id) return;
    this.currentAmbience = id;
    const ctx = this.ctx;
    const cfg = AMBIENCE[id] ?? AMBIENCE.space;
    for (const node of this.ambientNodes) {
      try {
        (node as OscillatorNode).stop?.();
      } catch {
        /* already stopped */
      }
      node.disconnect();
    }
    this.ambientNodes = [];

    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = cfg.filter;
    filter.Q.value = 0.7;
    filter.connect(this.ambientGain);
    this.ambientNodes.push(filter);

    for (const [freq, gainValue, type] of [
      [cfg.root, 0.16, "sine"],
      [cfg.fifth, 0.09, "triangle"],
      [cfg.root * 0.5, 0.12, "sine"],
    ] as [number, number, OscillatorType][]) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.value = freq;
      gain.gain.value = gainValue;
      osc.connect(gain);
      gain.connect(filter);
      osc.start();
      this.ambientNodes.push(osc, gain);
    }

    // Slow breathing filter so the pad never feels static.
    const lfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();
    lfo.frequency.value = 0.045 + Math.random() * 0.03;
    lfoGain.gain.value = cfg.filter * 0.28;
    lfo.connect(lfoGain);
    lfoGain.connect(filter.frequency);
    lfo.start();
    this.ambientNodes.push(lfo, lfoGain);

    if (cfg.noise > 0) {
      const buffer = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      source.loop = true;
      const noiseFilter = ctx.createBiquadFilter();
      noiseFilter.type = "bandpass";
      noiseFilter.frequency.value = 240 + Math.random() * 380;
      noiseFilter.Q.value = 0.6;
      const noiseGain = ctx.createGain();
      noiseGain.gain.value = cfg.noise;
      source.connect(noiseFilter);
      noiseFilter.connect(noiseGain);
      noiseGain.connect(this.ambientGain);
      source.start();
      this.ambientNodes.push(source, noiseFilter, noiseGain);
    }

    this.ambientGain.gain.cancelScheduledValues(ctx.currentTime);
    this.ambientGain.gain.setTargetAtTime(0.55, ctx.currentTime, 1.2);
  }

  private tone(freq: number, duration: number, gainValue: number, type: OscillatorType, from = freq, to = freq) {
    if (!this.ctx || !this.master) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(from, now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, to), now + duration);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, gainValue), now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain);
    gain.connect(this.master);
    osc.start(now);
    osc.stop(now + duration + 0.05);
  }

  play(name: Sfx) {
    if (!this.ctx) return;
    switch (name) {
      case "jump":
        this.tone(190, 0.32, 0.1, "sine", 180, 320);
        break;
      case "land":
        this.tone(90, 0.22, 0.12, "sine", 120, 55);
        break;
      case "pickup":
        this.tone(520, 0.22, 0.075, "sine", 520, 780);
        this.tone(780, 0.3, 0.05, "triangle", 780, 1040);
        break;
      case "secret":
        this.tone(440, 0.5, 0.07, "sine", 440, 660);
        this.tone(660, 0.7, 0.05, "triangle", 660, 990);
        this.tone(990, 0.9, 0.035, "sine", 990, 1320);
        break;
      case "node":
        this.tone(220, 0.5, 0.08, "triangle", 220, 440);
        this.tone(440, 0.8, 0.05, "sine", 440, 880);
        break;
      case "checkpoint":
        this.tone(330, 0.4, 0.06, "sine", 330, 495);
        break;
      case "launch":
        this.tone(70, 1.7, 0.16, "sawtooth", 60, 240);
        this.tone(140, 1.4, 0.1, "triangle", 120, 480);
        break;
      case "hurt":
        this.tone(160, 0.3, 0.1, "square", 160, 80);
        break;
      case "wake":
        this.tone(110, 1.2, 0.09, "sine", 90, 220);
        this.tone(165, 1.4, 0.06, "triangle", 165, 330);
        break;
      case "ui":
        this.tone(660, 0.07, 0.035, "sine", 640, 700);
        break;
    }
  }
}
