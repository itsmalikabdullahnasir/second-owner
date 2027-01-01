import worklet from "./engine.worklet.ts?worker&url";
import type { EnginePlan } from "./engine.worklet.ts";
import { Music, type Mood } from "./music.ts";
import type { BodyId } from "../../shared/bodies.ts";
import { part, SLOTS } from "../../shared/parts.ts";
import type { Car } from "../../shared/game/cars.ts";

type Any = BaseAudioContext;
export type Group = "engine" | "world" | "tools" | "music" | "ui";
export type ToolSound = "wash" | "sand" | "grind" | "weld" | "spray" | "polish" | "crank" | "ratchet";
export type Once = "stamp" | "paper" | "coin" | "clunk" | "bolt" | "hammer" | "thud" | "glass" | "tape" | "bell" | "lamp" | "go" | "horn" | "gear" | "door" | "bad" | "good";

/** How an engine is built, for the ear. */
export function enginePlan(body: BodyId, engine = "engine-std", parts: string[] = []): EnginePlan {
  const own = !["engine-v8", "engine-six"].includes(engine);
  // The three late arrivals have voices of their own: a howl, a thunder and a hiss.
  const voice: Partial<Record<BodyId, EnginePlan>> = {
    rook: { fire: [0, 0.163, 0.337, 0.5, 0.663, 0.837], bank: [0, 0, 0, 1, 1, 1], pipe: 1.62, loud: 0.42, rough: 0.09, whistle: 0, deep: 1.18 },
    brawler: { fire: [0, 0.125, 0.25, 0.375, 0.5, 0.625, 0.75, 0.875], bank: [0, 1, 1, 0, 1, 0, 0, 1], pipe: 3.5, loud: 0.34, rough: 0.24, whistle: 0, deep: 0.58 },
    stoat: { fire: [0, 0.246, 0.5, 0.754], bank: [0, 0, 0, 0], pipe: 1.45, loud: 0.26, rough: 0.16, whistle: 0.55, deep: 0.98 },
  };
  const kind = engine === "engine-v8" ? "eight" : engine === "engine-six" || ((body === "corrin" || body === "kestrel") && engine !== "engine-v8") ? "six" : "four";
  const p: EnginePlan = own && voice[body] ? voice[body] : kind === "eight" ? { fire: [0, 0.125, 0.25, 0.375, 0.5, 0.625, 0.75, 0.875], bank: [0, 1, 0, 0, 1, 0, 1, 1], pipe: 2.9, loud: 0.22, rough: 0.16, whistle: 0, deep: 0.72 }
    : kind === "six" ? { fire: [0, 1 / 6, 2 / 6, 3 / 6, 4 / 6, 5 / 6], bank: body === "kestrel" ? [0, 1, 0, 1, 0, 1] : [0, 0, 0, 0, 0, 0], pipe: body === "kestrel" ? 1.25 : 2.5, loud: body === "kestrel" ? 0.3 : 0.14, rough: 0.05, whistle: 0, deep: body === "kestrel" ? 1.35 : 1 }
      : { fire: [0, 0.252, 0.5, 0.748], bank: [0, 0, 0, 0], pipe: body === "drover" ? 2.7 : 1.9, loud: 0.1, rough: body === "drover" ? 0.2 : 0.09, whistle: 0, deep: body === "drover" ? 0.8 : 1.12 };
  for (const id of parts) { const s = part(id).sound; if (s) { p.loud += s.loud ?? 0; p.rough += s.rough ?? 0; p.whistle += s.whistle ?? 0; } }
  return { ...p, loud: Math.min(1, p.loud), rough: Math.min(0.75, p.rough) };
}
export const planOf = (car: Car) => { const p = enginePlan(car.body, car.parts.engine.id, SLOTS.map((s) => car.parts[s].id)); const worn = 1 - car.parts.engine.c / 100, pipe = 1 - car.parts.exhaust.c / 100; return { ...p, rough: Math.min(0.8, p.rough + worn * 0.3), loud: Math.min(1, p.loud + pipe * 0.25) }; };

export class EngineSound {
  node: AudioWorkletNode;
  out: GainNode;
  pan: StereoPannerNode;
  private last = 0;
  constructor(sound: Sound, plan: EnginePlan, to: AudioNode) {
    const c = sound.ctx!;
    this.node = new AudioWorkletNode(c, "engine-voice", { numberOfInputs: 0, outputChannelCount: [1] });
    this.node.port.postMessage({ plan });
    this.pan = c.createStereoPanner();
    this.out = c.createGain();
    this.out.gain.value = 0;
    this.out.gain.setTargetAtTime(1, c.currentTime, 0.05);
    this.node.connect(this.pan).connect(this.out).connect(to);
  }
  set(rpm: number, load: number, vol: number, boost = 0, pan = 0) {
    const now = performance.now();
    if (now - this.last < 12) return;
    this.last = now;
    this.node.port.postMessage({ rpm, load, vol, boost });
    this.pan.pan.value = Math.max(-0.9, Math.min(0.9, pan));
  }
  plan(p: EnginePlan) { this.node.port.postMessage({ plan: p }); }
  stop() {
    const c = this.out.context;
    this.out.gain.cancelScheduledValues(c.currentTime);
    this.out.gain.setTargetAtTime(0, c.currentTime, 0.04);
    setTimeout(() => { this.node.disconnect(); this.out.disconnect(); }, 400);
  }
}

/** A sound that goes on while something is being done. Quiet at first, so that it never clicks. */
interface Loop { gain: GainNode; tune: (v: number) => void }

let noises: { white: AudioBuffer; grit: AudioBuffer; stones: AudioBuffer } | null = null;
function noiseOf(c: Any) {
  if (noises) return noises;
  const white = c.createBuffer(1, c.sampleRate * 2.5, c.sampleRate), grit = c.createBuffer(1, c.sampleRate * 2.5, c.sampleRate), stones = c.createBuffer(1, c.sampleRate * 2.5, c.sampleRate), a = white.getChannelData(0), b = grit.getChannelData(0), s = stones.getChannelData(0);
  let e = 0, now = 0.5, to = 0.5;
  for (let k = 0; k < a.length; k++) { a[k] = Math.random() * 2 - 1; if (Math.random() < 0.006) e = Math.random(); e *= 0.985; b[k] = (Math.random() * 2 - 1) * e;
    // Stones under a tyre: many and soft, one flowing into the next. Single sharp ones sound like a broken loudspeaker.
    if (Math.random() < 90 / c.sampleRate) to = 0.25 + 0.75 * Math.random(); now += (to - now) * (180 / c.sampleRate); s[k] = (Math.random() * 2 - 1) * now; }
  // The end flows into the beginning, so the loop has no seam.
  const f = 2000; for (const d of [a, b, s]) for (let k = 0; k < f; k++) { const t = k / f; d[d.length - f + k] = d[d.length - f + k] * Math.sqrt(1 - t) + d[k] * Math.sqrt(t); }
  return (noises = { white, grit, stones });
}

export class Sound {
  ctx: AudioContext | null = null;
  groups = {} as Record<Group, GainNode>;
  room!: GainNode;
  private master!: GainNode;
  private echo!: ConvolverNode;
  private loops = new Map<string, Loop>();
  volumes: Record<Group | "all", number> = { all: 0.8, engine: 0.9, world: 0.8, tools: 0.8, music: 0.55, ui: 0.7 };
  private waiting: (() => void)[] = [];
  ready = false;
  meter!: AnalyserNode;

  /** Browsers only allow sound after the first touch or key. */
  listen() {
    const go = () => { void this.begin(); for (const e of ["pointerdown", "keydown"]) removeEventListener(e, go, true); };
    for (const e of ["pointerdown", "keydown"]) addEventListener(e, go, true);
    document.addEventListener("visibilitychange", () => { if (!this.ctx) return; if (document.hidden) void this.ctx.suspend(); else void this.ctx.resume(); });
  }
  whenReady(f: () => void) { if (this.ready) f(); else this.waiting.push(f); }

  async begin(ctx: AudioContext = new AudioContext({ latencyHint: "interactive" })) {
    if (this.ctx) return;
    this.ctx = ctx;
    const c = ctx;
    this.master = c.createGain();
    this.master.gain.value = 0;
    const press = c.createDynamicsCompressor();
    press.threshold.value = -12; press.knee.value = 10; press.ratio.value = 6; press.attack.value = 0.004; press.release.value = 0.16;
    const roof = c.createWaveShaper(), curve = new Float32Array(2049);
    for (let k = 0; k < 2049; k++) { const x = (k - 1024) / 1024; curve[k] = Math.abs(x) < 0.7 ? x : Math.sign(x) * (0.7 + 0.25 * Math.tanh((Math.abs(x) - 0.7) / 0.25)); }
    roof.curve = curve;
    this.meter = c.createAnalyser(); this.meter.fftSize = 2048;
    this.master.connect(press).connect(roof).connect(this.meter).connect(c.destination);
    for (const g of ["engine", "world", "tools", "music", "ui"] as Group[]) { this.groups[g] = c.createGain(); this.groups[g].gain.value = this.volumes[g]; this.groups[g].connect(this.master); }
    // The hall answers: a short tail of its own.
    this.echo = c.createConvolver();
    const len = c.sampleRate * 1.3, ir = c.createBuffer(2, len, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) { const d = ir.getChannelData(ch); let low = 0; for (let k = 0; k < len; k++) { const t = k / c.sampleRate; low += ((Math.random() * 2 - 1) - low) * Math.max(0.08, 0.6 - t * 0.6); d[k] = low * Math.exp(-t * 4.6) * (k < 300 ? k / 300 : 1); } }
    this.echo.buffer = ir;
    this.room = c.createGain(); this.room.gain.value = 0;
    this.echo.connect(this.room).connect(this.master);
    for (const g of ["engine", "tools"] as Group[]) this.groups[g].connect(this.echo);
    await c.audioWorklet.addModule(worklet);
    if (c.state !== "running") await c.resume().catch(() => undefined);
    this.master.gain.setTargetAtTime(this.volumes.all, c.currentTime, 0.12);
    this.ready = true;
    this.music = new Music(c, this.groups.music); this.music.play(this.mood); setInterval(() => { if (!document.hidden) this.music!.fill(); }, 150);
    for (const f of this.waiting.splice(0)) f();
  }

  music: Music | null = null; private mood: Mood = "off";
  /** What the radio plays. It starts as soon as the browser allows sound. */
  radio(m: Mood) { this.mood = m; this.music?.play(m); }
  volume(g: Group | "all", v: number) {
    this.volumes[g] = v;
    if (!this.ctx) return;
    (g === "all" ? this.master : this.groups[g]).gain.setTargetAtTime(v, this.ctx.currentTime, 0.05);
  }
  inside(v: number) { if (this.ctx) this.room.gain.setTargetAtTime(v, this.ctx.currentTime, 0.3); }
  engine(plan: EnginePlan): EngineSound | null { return this.ready ? new EngineSound(this, plan, this.groups.engine) : null; }

  private source(buffer: AudioBuffer, to: AudioNode) { const s = this.ctx!.createBufferSource(); s.buffer = buffer; s.loop = true; s.connect(to); s.start(0, Math.random() * 2); return s; }
  private filter(type: BiquadFilterType, f: number, q: number, to: AudioNode) { const b = this.ctx!.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; b.connect(to); return b; }

  /** Sounds that last. `v` is how strong, `tune` moves with speed. */
  hold(name: string, v: number, tune = 0.5) {
    if (!this.ready) return;
    const c = this.ctx!;
    let l = this.loops.get(name);
    if (!l) { if (v <= 0.001) return; l = this.build(name); this.loops.set(name, l); }
    l.gain.gain.setTargetAtTime(Math.max(0, v), c.currentTime, 0.035);
    l.tune(tune);
  }
  hush(prefix = "") { for (const [n, l] of this.loops) if (n.startsWith(prefix)) l.gain.gain.setTargetAtTime(0, this.ctx!.currentTime, 0.05); }

  private build(name: string): Loop {
    const c = this.ctx!, n = noiseOf(c), gain = c.createGain();
    gain.gain.value = 0;
    const world = /^(tyre|roll|gravel|grass|beach|wind|rain|scrape|sea|leak)/.test(name);
    gain.connect(this.groups[world ? "world" : "tools"]);
    const mix = (v: number, to: AudioNode = gain) => { const g = c.createGain(); g.gain.value = v; g.connect(to); return g; };
    const osc = (type: OscillatorType, f: number, to: AudioNode | AudioParam) => { const o = c.createOscillator(); o.type = type; o.frequency.value = f; if (to instanceof AudioParam) o.connect(to); else o.connect(to); o.start(); return o; };
    const at = () => c.currentTime;
    let tune: Loop["tune"] = () => undefined;
    switch (name) {
      case "wash": this.source(n.white, this.filter("bandpass", 2600, 0.5, mix(0.5))); this.source(n.grit, this.filter("highpass", 1500, 0.5, mix(0.6))); break;
      case "sand": { const f = this.filter("bandpass", 1900, 1.1, mix(0.8)); this.source(n.white, f); tune = (t) => f.frequency.setTargetAtTime(1300 + 1700 * t, at(), 0.04); break; }
      case "grind": { const g = mix(0.16), a = osc("sawtooth", 212, g), b = osc("sawtooth", 427, g); this.source(n.white, this.filter("bandpass", 3900, 1.4, mix(0.5))); tune = (t) => { a.frequency.setTargetAtTime(236 - 44 * t, at(), 0.05); b.frequency.setTargetAtTime(470 - 80 * t, at(), 0.05); }; break; }
      case "weld": { const buzz = mix(0.0); osc("square", 100, buzz); buzz.gain.value = 0.05; this.source(n.grit, this.filter("highpass", 900, 0.7, mix(1.5))); this.source(n.white, this.filter("bandpass", 3200, 0.8, mix(0.13))); break; }
      case "spray": this.source(n.white, this.filter("highpass", 3400, 0.4, mix(0.42))); break;
      case "polish": { const g = this.filter("lowpass", 900, 0.6, mix(0.34)), a = osc("triangle", 96, g); osc("sawtooth", 191, mix(0.10, g)); this.source(n.white, this.filter("bandpass", 1500, 0.6, mix(0.12))); tune = (t) => a.frequency.setTargetAtTime(92 + 26 * t, at(), 0.05); break; }
      case "crank": { const g = mix(0.0), lfo = osc("sine", 5.4, g.gain); void lfo; g.gain.value = 0.12; const sh = this.filter("lowpass", 1300, 1, g); osc("sawtooth", 118, sh); osc("square", 59, sh); this.source(n.white, this.filter("bandpass", 900, 1, mix(0.10))); break; }
      case "ratchet": { const g = mix(0), lfo = osc("square", 17, g.gain); void lfo; this.source(n.white, this.filter("bandpass", 3300, 3, g)); break; }
      case "tyre": { const g = mix(0.42), f1 = this.filter("bandpass", 760, 9, g), f2 = this.filter("bandpass", 1130, 11, g), f3 = this.filter("bandpass", 1720, 7, mix(0.18)); this.source(n.white, f1); this.source(n.white, f2); this.source(n.white, f3); const o = mix(0.05), a = osc("sawtooth", 640, this.filter("bandpass", 900, 2, o)); tune = (t) => { const k = 0.82 + 0.42 * t; f1.frequency.setTargetAtTime(760 * k, at(), 0.05); f2.frequency.setTargetAtTime(1130 * k, at(), 0.05); a.frequency.setTargetAtTime(610 * k, at(), 0.03); }; break; }
      case "roll": { const f = this.filter("lowpass", 420, 0.5, mix(0.6)); this.source(n.white, f); tune = (t) => f.frequency.setTargetAtTime(180 + 900 * t, at(), 0.1); break; }
      // Away from the tar every ground has a voice of its own: a low rumble first, and a little of what lies there on top.
      case "gravel": { const f = this.filter("lowpass", 300, 0.5, mix(0.75)), g = this.filter("bandpass", 1100, 0.5, mix(0.42)); this.source(n.white, f); this.source(n.stones, g); tune = (t) => { f.frequency.setTargetAtTime(160 + 420 * t, at(), 0.12); g.frequency.setTargetAtTime(800 + 900 * t, at(), 0.12); }; break; }
      case "grass": { const f = this.filter("lowpass", 240, 0.5, mix(0.95)), g = this.filter("bandpass", 1500, 0.4, mix(0.07)); this.source(n.white, f); this.source(n.white, g); tune = (t) => { f.frequency.setTargetAtTime(130 + 330 * t, at(), 0.12); g.frequency.setTargetAtTime(1100 + 1100 * t, at(), 0.12); }; break; }
      case "beach": { const f = this.filter("lowpass", 420, 0.4, mix(0.7)), g = this.filter("bandpass", 2300, 0.4, mix(0.06)); this.source(n.white, f); this.source(n.stones, g); tune = (t) => f.frequency.setTargetAtTime(220 + 420 * t, at(), 0.12); break; }
      case "wind": { const f = this.filter("bandpass", 500, 0.5, mix(0.55)); this.source(n.white, f); tune = (t) => f.frequency.setTargetAtTime(260 + 900 * t, at(), 0.15); break; }
      case "rain": this.source(n.white, this.filter("highpass", 2400, 0.3, mix(0.20))); this.source(n.grit, this.filter("bandpass", 3600, 0.6, mix(1.1))); this.source(n.white, this.filter("lowpass", 600, 0.4, mix(0.14))); break;
      case "scrape": this.source(n.white, this.filter("bandpass", 2500, 2.2, mix(0.8))); this.source(n.stones, this.filter("bandpass", 1100, 1.2, mix(0.5))); break;
      case "sea": { const g = mix(0.0), deep = c.createGain(); deep.gain.value = 0.10; deep.connect(g.gain); const lfo = osc("sine", 0.11, deep); void lfo; g.gain.value = 0.16; this.source(n.white, this.filter("lowpass", 520, 0.3, g)); break; }
    }
    return { gain, tune };
  }

  /** Sounds that happen once. */
  play(name: Once, v = 1) {
    if (!this.ready || document.hidden) return;
    const c = this.ctx!, t = c.currentTime + 0.004, n = noiseOf(c), out = c.createGain(), ui = ["stamp", "paper", "coin", "tape", "bell", "good", "bad", "lamp", "go"].includes(name);
    out.gain.value = v;
    out.connect(this.groups[ui ? "ui" : name === "horn" || name === "thud" || name === "glass" || name === "gear" ? "world" : "tools"]);
    const hit = (type: BiquadFilterType, f: number, q: number, g: number, long: number, start = 0, rise = 0.002) => { const s = c.createBufferSource(), e = c.createGain(); s.buffer = n.white; e.gain.setValueAtTime(0, t + start); e.gain.linearRampToValueAtTime(g, t + start + rise); e.gain.exponentialRampToValueAtTime(0.0001, t + start + rise + long); s.connect(this.filter(type, f, q, e)); e.connect(out); s.start(t + start, Math.random() * 2, long + 0.1); };
    const tone = (type: OscillatorType, f: number, to: number, g: number, long: number, start = 0, rise = 0.003) => { const o = c.createOscillator(), e = c.createGain(); o.type = type; o.frequency.setValueAtTime(f, t + start); o.frequency.exponentialRampToValueAtTime(to, t + start + long); e.gain.setValueAtTime(0, t + start); e.gain.linearRampToValueAtTime(g, t + start + rise); e.gain.exponentialRampToValueAtTime(0.0001, t + start + rise + long); o.connect(e).connect(out); o.start(t + start); o.stop(t + start + long + 0.05); };
    switch (name) {
      case "stamp": tone("sine", 150, 62, 0.7, 0.12); hit("lowpass", 900, 0.6, 0.6, 0.07); hit("bandpass", 2600, 1, 0.12, 0.05, 0.05); break;
      case "paper": hit("highpass", 2600, 0.4, 0.13, 0.16, 0, 0.03); hit("bandpass", 1700, 0.6, 0.09, 0.12, 0.06, 0.03); break;
      case "tape": hit("highpass", 3000, 0.5, 0.16, 0.07, 0, 0.012); break;
      case "coin": tone("sine", 2310, 2300, 0.12, 0.26); tone("sine", 3570, 3560, 0.08, 0.2, 0.05); tone("sine", 2890, 2880, 0.09, 0.3, 0.1); break;
      case "clunk": tone("triangle", 190, 88, 0.55, 0.14); hit("bandpass", 1300, 1.5, 0.3, 0.06); break;
      case "bolt": hit("bandpass", 4200, 5, 0.5, 0.03); tone("triangle", 1320, 1180, 0.10, 0.07); break;
      case "hammer": tone("triangle", 520, 300, 0.5, 0.2); tone("sine", 1410, 1380, 0.16, 0.34); hit("bandpass", 2600, 1, 0.4, 0.03); break;
      case "thud": tone("sine", 96, 38, 0.95, 0.24); hit("lowpass", 1400, 0.6, 0.75, 0.16); hit("bandpass", 3100, 0.8, 0.22, 0.10, 0.015); break;
      case "glass": for (let k = 0; k < 7; k++) tone("sine", 2600 + Math.random() * 3800, 2400 + Math.random() * 3000, 0.07, 0.12 + Math.random() * 0.2, Math.random() * 0.2); hit("highpass", 4200, 0.5, 0.35, 0.22); break;
      case "bell": tone("sine", 1318, 1316, 0.2, 0.9); tone("sine", 2637, 2634, 0.09, 0.6); tone("sine", 3560, 3555, 0.04, 0.3); break;
      case "lamp": tone("sine", 440, 440, 0.26, 0.16); break;
      case "go": tone("sine", 880, 880, 0.3, 0.5); break;
      case "horn": tone("sawtooth", 392, 392, 0.13, 0.42, 0, 0.02); tone("sawtooth", 494, 494, 0.12, 0.42, 0, 0.02); break;
      case "gear": hit("bandpass", 1700, 1.4, 0.16, 0.04); tone("triangle", 150, 90, 0.16, 0.06); break;
      case "door": tone("triangle", 130, 70, 0.5, 0.15); hit("lowpass", 1100, 0.6, 0.35, 0.12); hit("bandpass", 2300, 2, 0.12, 0.04, 0.09); break;
      case "bad": tone("triangle", 220, 150, 0.25, 0.25); break;
      case "good": tone("triangle", 523, 523, 0.14, 0.22); tone("triangle", 784, 784, 0.14, 0.4, 0.1); break;
    }
  }
}
export const sound = new Sound();
