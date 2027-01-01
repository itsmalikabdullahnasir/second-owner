import { Dice } from "../../shared/game/random.ts";

/** The radio. Small tunes, played by rule on a plucked string, a soft keyboard, a bass and a few drums. */
export type Mood = "off" | "garage" | "drive" | "race" | "last";
interface Tune { bpm: number; swing: number; chords: number[][][]; root: number; scale: number[] }

// Chords are half steps above the root. Each tune has an A part and a B part of four bars.
const TUNES: Record<"garage" | "drive" | "race", Tune[]> = {
  garage: [
    { bpm: 74, swing: 0.12, root: 50, scale: [0, 2, 4, 7, 9], chords: [[[0, 4, 7, 11], [9, 12, 16, 19], [5, 9, 12, 16], [7, 11, 14, 16]], [[5, 9, 12, 16], [4, 7, 11, 14], [2, 5, 9, 12], [7, 11, 14, 17]]] },
    { bpm: 68, swing: 0.16, root: 45, scale: [0, 3, 5, 7, 10], chords: [[[0, 7, 10, 15], [8, 12, 15, 19], [3, 10, 14, 19], [10, 14, 17, 20]], [[5, 8, 12, 15], [0, 7, 10, 15], [8, 12, 15, 19], [7, 10, 14, 17]]] },
    { bpm: 82, swing: 0.1, root: 52, scale: [0, 2, 4, 7, 9], chords: [[[0, 7, 11, 16], [7, 11, 14, 19], [9, 12, 16, 19], [5, 9, 12, 16]], [[2, 9, 12, 17], [5, 9, 12, 16], [0, 7, 11, 16], [7, 11, 14, 17]]] },
  ],
  drive: [
    { bpm: 98, swing: 0.06, root: 45, scale: [0, 3, 5, 7, 10], chords: [[[0, 7, 12, 15], [0, 7, 12, 15], [10, 14, 17, 22], [5, 9, 12, 17]], [[8, 12, 15, 20], [10, 14, 17, 22], [0, 7, 12, 15], [0, 7, 12, 15]]] },
    { bpm: 104, swing: 0.04, root: 47, scale: [0, 2, 4, 7, 9], chords: [[[0, 7, 12, 16], [9, 12, 16, 21], [5, 9, 12, 17], [7, 11, 14, 19]], [[2, 9, 14, 17], [5, 9, 12, 17], [0, 7, 12, 16], [7, 11, 14, 19]]] },
  ],
  race: [
    { bpm: 138, swing: 0, root: 40, scale: [0, 3, 5, 7, 10], chords: [[[0, 7, 12, 15], [0, 7, 12, 15], [8, 12, 15, 20], [10, 14, 17, 22]], [[5, 8, 12, 17], [5, 8, 12, 17], [3, 7, 10, 15], [10, 14, 17, 22]]] },
    { bpm: 146, swing: 0, root: 45, scale: [0, 2, 3, 7, 10], chords: [[[0, 7, 12, 15], [10, 14, 17, 22], [8, 12, 15, 20], [7, 10, 14, 19]], [[3, 7, 10, 15], [10, 14, 17, 22], [5, 8, 12, 17], [7, 11, 14, 19]]] },
  ],
};
const hz = (n: number) => 440 * 2 ** ((n - 69) / 12);

export class Music {
  private c: BaseAudioContext; private out: GainNode; private wood: BiquadFilterNode; private small: BiquadFilterNode; private low: BiquadFilterNode; private bar = 0; private tune: Tune = TUNES.garage[0]; private at = 0; private dice = new Dice(1); private phrase: [number, number, number][] = []; private strings = new Map<number, AudioBuffer>(); private noise: AudioBuffer;
  mood: Mood = "off";
  constructor(c: BaseAudioContext, to: AudioNode) {
    this.c = c; this.out = c.createGain(); this.out.gain.value = 0; this.low = c.createBiquadFilter(); this.low.type = "highpass"; this.low.frequency.value = 40; this.small = c.createBiquadFilter(); this.small.type = "lowpass"; this.small.frequency.value = 9000;
    this.wood = c.createBiquadFilter(); this.wood.type = "peaking"; this.wood.frequency.value = 1100; this.wood.Q.value = 0.8; this.wood.gain.value = 0; const level = c.createGain(); level.gain.value = 0.62; this.wood.connect(this.low).connect(this.small).connect(level).connect(this.out).connect(to);
    this.noise = c.createBuffer(1, c.sampleRate, c.sampleRate); const d = this.noise.getChannelData(0); for (let k = 0; k < d.length; k++) d[k] = Math.random() * 2 - 1;
  }
  play(mood: Mood, now = this.c.currentTime) {
    if (mood === this.mood) return; const was = this.mood; this.mood = mood; const g = this.out.gain; g.cancelScheduledValues(now); g.setTargetAtTime(mood === "off" ? 0 : 1, now, mood === "off" ? 0.35 : 0.8);
    // In the garage it comes out of a small radio on a shelf.
    const box = mood === "garage"; this.low.frequency.setTargetAtTime(box ? 210 : 45, now, 0.3); this.small.frequency.setTargetAtTime(box ? 3600 : 11000, now, 0.3); this.wood.gain.setTargetAtTime(box ? 5 : 0, now, 0.3);
    if (mood === "off" || (mood === "last" && was === "race") || (mood === "race" && was === "last")) return; this.pick(now + 0.25);
  }
  private pick(at: number) { const l = TUNES[this.mood === "garage" ? "garage" : this.mood === "drive" ? "drive" : "race"], k = Math.floor(Math.random() * l.length); this.tune = l[k] === this.tune ? l[(k + 1) % l.length] : l[k]; this.bar = 0; this.at = Math.max(this.at, at); this.dice = new Dice(Math.floor(Math.random() * 1e9)); this.phrase = []; }
  /** Writes the bars that begin before `until`. Called a few times a second. */
  fill(until = this.c.currentTime + 0.6) {
    if (this.mood === "off") return; if (this.at < this.c.currentTime) this.at = this.c.currentTime + 0.05;
    while (this.at < until) { this.write(this.at); this.at += (60 / this.tune.bpm) * 4; if (++this.bar >= 32) this.pick(this.at + (this.mood === "garage" ? 2.5 : 0)); }
  }
  private write(t0: number) {
    const t = this.tune, beat = 60 / t.bpm, b = this.bar, part = Math.floor(b / 8) % 2, ch = t.chords[part][b % 4], root = t.root, d = this.dice, when = (q: number) => t0 + q * beat + (Math.round(q * 2) % 2 ? t.swing * beat * 0.5 : 0), full = b >= 4, fast = this.mood === "race" || this.mood === "last", human = () => (d.next() - 0.5) * (fast ? 0.004 : 0.014);
    if (this.mood === "garage") {
      [0, 2, 1, 3, 2, 1, 3, 2].forEach((n, k) => { if (k && d.chance(0.12)) return; this.pluck(root + ch[n] + (n === 0 ? 0 : 12), when(k / 2) + human(), 0.2 * (k % 4 ? 0.75 : 1)); });
      this.bass(root + ch[0] - 12, when(0), beat * 1.7, 0.24); if (d.chance(0.6)) this.bass(root + ch[2] - 12, when(2.5), beat * 1.1, 0.17);
      if (full) { for (const k of [1, 3]) this.brush(when(k), 0.06, 0.16); for (const k of [0, 1.5, 2, 3.5]) this.brush(when(k), 0.03, 0.06); if (b % 2 === 0) for (const n of ch.slice(1)) this.keys(root + n + 12, when(0) + human() + 0.01, beat * 3.6, 0.045); }
      if (b >= 8) this.lead(t0, beat, 24, 0.09, 0.45);
    } else if (this.mood === "drive") {
      for (let k = 0; k < 8; k++) if (k % 3 !== 2 || d.chance(0.3)) this.bass(root + ch[0] - (k === 7 ? 5 : 0), when(k / 2), beat * 0.42, k % 4 ? 0.17 : 0.25);
      for (const k of [0.5, 1.5, 2.5, 3.5]) for (const n of ch.slice(1)) this.pluck(root + n + 12, when(k) + human() + n * 0.0006, 0.075);
      if (full) { this.kick(when(0), 0.5); this.kick(when(2.5), 0.4); this.snare(when(1), 0.2); this.snare(when(3), 0.22); for (let k = 0; k < 8; k++) this.brush(when(k / 2), k % 2 ? 0.05 : 0.028, 0.04); }
      if (b >= 8) this.lead(t0, beat, 24, 0.1, 0.55);
    } else {
      const last = this.mood === "last"; for (let k = 0; k < 8; k++) { this.bass(root + ch[0], when(k / 2), beat * 0.36, k % 2 ? 0.2 : 0.27); this.pluck(root + ch[k % 4 === 3 ? 1 : 0] + 12, when(k / 2) + human(), k % 2 ? 0.1 : 0.15, 0.18); }
      this.kick(when(0), 0.62); this.kick(when(1.75), 0.35); this.kick(when(2), 0.55); if (last) { this.kick(when(1), 0.5); this.kick(when(3), 0.5); } this.snare(when(1), 0.27); this.snare(when(3), 0.3); if (b % 8 === 7) for (const k of [3.25, 3.5, 3.75]) this.snare(when(k), 0.16 + k * 0.03);
      for (let k = 0; k < (last ? 16 : 8); k++) this.brush(when(k / (last ? 4 : 2)), (k % 2 ? 0.07 : 0.045) * (last ? 1.2 : 1), 0.035);
      if (b >= 4 || last) for (const k of [0, 1.5, 3]) for (const n of ch.slice(1)) this.keys(root + n + 12, when(k), beat * 1.1, last ? 0.062 : 0.045, true);
      if (b >= 8 || last) this.lead(t0, beat, last ? 36 : 24, last ? 0.13 : 0.1, last ? 0.85 : 0.6);
    }
  }
  /** A melody that remembers: two bars are invented, then repeated with a new ending. */
  private lead(t0: number, beat: number, up: number, g: number, busy: number) {
    const d = this.dice, s = this.tune.scale, odd = this.bar % 2; if (this.bar % 8 === 0) this.phrase = [];
    if (this.phrase.length === 0) { let p = d.int(2, 5); for (let q = 0; q < 8; q += 0.5) if (d.chance(q % 2 === 0 ? 0.35 + busy * 0.6 : busy * 0.55)) { p = Math.max(0, Math.min(8, p + d.pick([-2, -1, -1, 1, 1, 2]))); this.phrase.push([q, p, d.pick([0.5, 1, 1, 1.5])]); } }
    for (const [q, p, long] of this.phrase) if (Math.floor(q / 4) === odd) { const n = this.bar % 4 === 3 && q >= 6 ? p - 1 : p, k = ((n % s.length) + s.length) % s.length; this.pluck(this.tune.root + up + s[k] + 12 * Math.floor(n / s.length) - 12, t0 + (q % 4) * beat, g, Math.max(0.6, long * beat * 2)); }
  }

  // ---- the players ----
  private env(t: number, top: number, rise: number, long: number, to: AudioNode = this.wood) { const g = this.c.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(top, t + rise); g.gain.exponentialRampToValueAtTime(0.0001, t + rise + long); g.gain.linearRampToValueAtTime(0, t + rise + long + 0.01); g.connect(to); return g; }
  /** A plucked string: a burst of noise that runs round in a loop and gets softer. */
  private string(n: number) {
    let b = this.strings.get(n); if (b) return b; const sr = this.c.sampleRate, f = hz(n), long = Math.floor(sr * 1.9), p = sr / f - 0.5, i = Math.floor(p), fr = p - i; b = this.c.createBuffer(1, long, sr); const d = b.getChannelData(0), line = new Float32Array(i + 2); let lp = 0; for (let k = 0; k < line.length; k++) { lp += (Math.random() * 2 - 1 - lp) * 0.55; line[k] = lp; }
    // A pluck near the bridge leaves out some overtones.
    const pos = Math.max(1, Math.floor(i * 0.17)); for (let k = line.length - 1; k >= pos; k--) line[k] -= line[k - pos] * 0.8; const damp = 0.9965 - Math.min(0.004, f / 260000); let peak = 0.0001;
    for (let k = 0; k < long; k++) { const at = k - i - 1, a = at < 0 ? line[k] : d[at], c = at + 1 < 0 ? 0 : k - i < 0 ? 0 : d[k - i], e = at - 1 < 0 ? a : d[at - 1]; d[k] = k <= i ? line[k] : damp * ((c * (1 - fr) + a * fr) * 0.5 + (a * (1 - fr) + e * fr) * 0.5); peak = Math.max(peak, Math.abs(d[k])); }
    for (let k = 0; k < long; k++) d[k] = (d[k] / peak) * Math.min(1, k / 40) * Math.min(1, (long - k) / 2000); this.strings.set(n, b); return b;
  }
  private pluck(n: number, t: number, g: number, long = 1.8) { const s = this.c.createBufferSource(); s.buffer = this.string(Math.round(n)); const e = this.c.createGain(); e.gain.setValueAtTime(g, t); e.gain.setValueAtTime(g, t + long * 0.6); e.gain.linearRampToValueAtTime(0, t + long); s.connect(e).connect(this.wood); s.start(t); s.stop(t + long + 0.02); }
  private keys(n: number, t: number, long: number, g: number, bright = false) { const o = this.c.createOscillator(), m = this.c.createOscillator(), a = this.c.createGain(), f = hz(n); o.frequency.value = f; m.frequency.value = f * (bright ? 2 : 1); a.gain.setValueAtTime(f * (bright ? 1.7 : 0.9), t); a.gain.exponentialRampToValueAtTime(f * 0.08, t + long * 0.7); m.connect(a).connect(o.frequency); o.connect(this.env(t, g, 0.012, long)); o.start(t); m.start(t); o.stop(t + long + 0.05); m.stop(t + long + 0.05); }
  private bass(n: number, t: number, long: number, g: number) { const o = this.c.createOscillator(), f = this.c.createBiquadFilter(); while (n > 52) n -= 12; while (n < 28) n += 12; o.type = "sawtooth"; o.frequency.value = hz(n); f.type = "lowpass"; f.Q.value = 1.2; f.frequency.setValueAtTime(700, t); f.frequency.exponentialRampToValueAtTime(190, t + long); o.connect(f).connect(this.env(t, g, 0.008, long)); o.start(t); o.stop(t + long + 0.05); }
  private burst(t: number, type: BiquadFilterType, freq: number, q: number, g: number, long: number) { const s = this.c.createBufferSource(), f = this.c.createBiquadFilter(); s.buffer = this.noise; f.type = type; f.frequency.value = freq; f.Q.value = q; s.connect(f).connect(this.env(t, g, 0.002, long)); s.start(t, Math.random() * 0.5); s.stop(t + long + 0.05); }
  private brush(t: number, g: number, long: number) { this.burst(t, "highpass", 5200, 0.5, g, long); }
  private snare(t: number, g: number) { this.burst(t, "bandpass", 1900, 0.6, g, 0.13); const o = this.c.createOscillator(); o.type = "triangle"; o.frequency.setValueAtTime(210, t); o.frequency.exponentialRampToValueAtTime(150, t + 0.09); o.connect(this.env(t, g * 0.8, 0.002, 0.09)); o.start(t); o.stop(t + 0.15); }
  private kick(t: number, g: number) { const o = this.c.createOscillator(); o.frequency.setValueAtTime(125, t); o.frequency.exponentialRampToValueAtTime(44, t + 0.1); o.connect(this.env(t, g, 0.003, 0.2)); o.start(t); o.stop(t + 0.26); }
}
