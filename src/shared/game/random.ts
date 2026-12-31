/** Random numbers that can be repeated: the same seed gives the same life. */
export class Dice {
  private s: number;
  constructor(seed: number) { this.s = seed >>> 0; }
  next(): number { let t = (this.s = (this.s + 0x6d2b79f5) >>> 0); t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }
  between(a: number, b: number) { return a + (b - a) * this.next(); }
  int(a: number, b: number) { return Math.floor(this.between(a, b + 1)); }
  pick<T>(l: readonly T[]): T { return l[Math.floor(this.next() * l.length)]; }
  chance(p: number) { return this.next() < p; }
  shuffle<T>(l: readonly T[]): T[] { const o = [...l]; for (let k = o.length - 1; k > 0; k--) { const j = Math.floor(this.next() * (k + 1)); [o[k], o[j]] = [o[j], o[k]]; } return o; }
}
export const hash = (...n: (number | string)[]) => { let h = 2166136261; for (const c of n.join("|")) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; };
