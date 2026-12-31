// An engine for the ear: every cylinder fires, the pulses run down a pipe, the pipe answers.
declare const sampleRate: number;
declare class AudioWorkletProcessor { port: MessagePort; constructor(o?: unknown); }
declare function registerProcessor(name: string, c: unknown): void;

export interface EnginePlan {
  /** Where in the two turns of the crank each cylinder fires, 0 to 1. */
  fire: number[];
  /** Cylinders on the second pipe. */
  bank: number[];
  pipe: number;
  loud: number;
  rough: number;
  whistle: number;
  deep: number;
}

class EngineVoice extends AudioWorkletProcessor {
  plan: EnginePlan = { fire: [0, 0.25, 0.5, 0.75], bank: [0, 0, 0, 0], pipe: 2, loud: 0, rough: 0.1, whistle: 0, deep: 1 };
  rpm = 0; load = 0; vol = 0; boost = 0;
  toRpm = 0; toLoad = 0; toVol = 0; toBoost = 0;
  turn = 0;
  age: number[] = []; amp: number[] = [];
  lines = [new Float32Array(4096), new Float32Array(4096)];
  at = 0;
  low = [0, 0]; muf = [0, 0]; muf2 = [0, 0];
  b1 = [0, 0]; b2 = [0, 0]; n1 = 0; n2 = 0; hp = 0; hpx = 0; tone = 0; spit = 0; spitWait = 0; dc = 0; dcx = 0; blow = 0; seed = 1;

  constructor(o?: unknown) {
    super(o);
    this.port.onmessage = (e: MessageEvent) => {
      const d = e.data;
      if (d.plan) { this.plan = d.plan; this.age = d.plan.fire.map(() => 99); this.amp = d.plan.fire.map(() => 0); }
      if (d.rpm !== undefined) { this.toRpm = d.rpm; this.toLoad = d.load; this.toVol = d.vol; if (this.boost > 0.4 && d.boost < this.toBoost && d.load < 0.1) this.blow = 1; this.toBoost = d.boost ?? 0; }
      if (d.now) { this.rpm = this.toRpm; this.load = this.toLoad; }
    };
  }
  random() { this.seed = (this.seed * 1664525 + 1013904223) >>> 0; return this.seed / 2147483648 - 1; }

  process(_: Float32Array[][], out: Float32Array[][]) {
    const o = out[0][0], p = this.plan, n = p.fire.length, sr = sampleRate;
    const glide = 1 - Math.exp(-1 / (sr * 0.018)), soft = 1 - Math.exp(-1 / (sr * 0.03));
    for (let k = 0; k < o.length; k++) {
      this.rpm += (this.toRpm - this.rpm) * glide;
      this.load += (this.toLoad - this.load) * soft;
      this.vol += (this.toVol - this.vol) * soft;
      this.boost += (this.toBoost - this.boost) * soft * 0.3;
      const cycle = this.rpm / 120, step = cycle / sr, was = this.turn;
      this.turn += step;
      if (this.turn >= 1) this.turn -= 1;
      const bank = [0, 0], noise = this.random();
      // One pulse lasts a part of a turn, so it gets shorter as the engine speeds up.
      const fade = Math.max(0.0011, 0.052 / Math.max(4, cycle));
      for (let c = 0; c < n; c++) {
        const f = p.fire[c];
        if (was <= f ? this.turn > f || this.turn < was : this.turn > f && this.turn < was) {
          this.age[c] = 0;
          this.amp[c] = (0.16 + 0.84 * this.load) * (1 + p.rough * 1.3 * this.random()) * (1 - p.rough * 0.5 * (this.rpm < 1600 ? Math.max(0, this.random()) : 0));
        }
        this.age[c] += 1 / sr;
        const x = this.age[c] / fade;
        if (x < 9) bank[p.bank[c]] += this.amp[c] * (x * Math.exp(1 - x) * 1.25 - 0.32 * Math.exp(-x * 0.5)) * (1 + noise * (0.10 + 0.5 * p.loud) * this.load);
      }
      // Unburnt fuel in a loud pipe.
      if (this.spitWait-- < 0) { this.spitWait = sr * (0.02 + 0.18 * Math.abs(this.random())); if (this.load < 0.06 && this.rpm > 3000 && p.loud > 0.25 && this.random() > 0.1) this.spit = 0.5 + p.loud * 0.8; }
      this.spit *= 1 - 1 / (sr * 0.012);
      let y = 0;
      const damp = 0.16 + 0.5 * p.loud, cut = 0.055 + 0.34 * p.loud + 0.10 * this.load;
      for (let b = 0; b < 2; b++) {
        const line = this.lines[b], far = Math.min(4000, (p.pipe * (b ? 1.13 : 1) * 2 / 470) * sr), i = Math.floor(far), f = far - i;
        const back = line[(this.at - i + 8192) & 4095] * (1 - f) + line[(this.at - i - 1 + 8192) & 4095] * f;
        this.low[b] += (back - this.low[b]) * (0.22 + damp * 0.4);
        const v = bank[b] + this.spit * noise * 0.9 - this.low[b] * 0.62;
        line[this.at] = v;
        // The silencer: two soft filters that open with throttle and with louder pipes.
        this.muf[b] += (v - this.muf[b]) * cut; this.muf2[b] += (this.muf[b] - this.muf2[b]) * Math.min(1, cut * 1.8);
        y += this.muf2[b];
      }
      this.at = (this.at + 1) & 4095;
      // The floor of the car hums with it.
      const w1 = 2 * Math.sin(Math.PI * (78 * p.deep) / sr); this.b1[0] += w1 * this.b1[1]; this.b1[1] += w1 * (y - this.b1[0] - this.b1[1] * 0.55);
      const w2 = 2 * Math.sin(Math.PI * (285 * p.deep) / sr); this.b2[0] += w2 * this.b2[1]; this.b2[1] += w2 * (y - this.b2[0] - this.b2[1] * 0.45);
      let s = y * 0.62 + this.b1[1] * 0.55 + this.b2[1] * 0.30;
      // Air rushing in, valves ticking.
      const wn = 2 * Math.sin(Math.PI * Math.min(5200, 420 + this.rpm * 0.32) / sr); this.n1 += wn * this.n2; this.n2 += wn * (noise - this.n1 - this.n2 * 0.7);
      s += this.n2 * (0.015 + 0.11 * this.load) * Math.min(1, this.rpm / 3500);
      s += noise * 0.012 * Math.max(0, Math.sin(this.turn * Math.PI * 2 * n)) ** 8;
      if (p.whistle) { this.tone += ((2600 + 6800 * this.boost) * Math.PI * 2) / sr; s += Math.sin(this.tone) * 0.035 * p.whistle * this.boost ** 2 + this.blow * noise * 0.13 * p.whistle; this.blow *= 1 - 1 / (sr * 0.09); }
      this.dc = s - this.dcx + 0.9985 * this.dc; this.dcx = s;
      o[k] = Math.tanh(this.dc * (0.85 + 0.5 * p.loud)) * this.vol;
    }
    return true;
  }
}
registerProcessor("engine-voice", EngineVoice);
