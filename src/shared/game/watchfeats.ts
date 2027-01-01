import type { Land, Road } from "../world/land.ts";
import { along, RAMP, type Ramp } from "../world/ramps.ts";
import { FEATS, type Feat } from "./feats.ts";

/** What the measuring of a challenge needs to know about the car. */
export interface Move { x: number; z: number; /** Metres a second. */ speed: number; /** Degrees between nose and way. */ angle: number; wheels: number; upright: boolean }
export type Said = { at: "begin" | "gone"; feat: Feat } | { at: "end"; feat: Feat; value: number };
interface Stretch { feat: Feat; x: number[]; z: number[]; half: number; length: number }
/** The points that a drift gives each second. The same everywhere: angle times speed. */
export const slide = (speed: number, angle: number) => Math.min(60, angle) * speed * 0.16;
const nearest = (r: Road, p: readonly number[]) => { let b = 0, d = Infinity; for (let k = 0; k < r.count; k++) { const e = (r.x[k] - p[0]) ** 2 + (r.z[k] - p[1]) ** 2; if (e < d) { d = e; b = k; } } return b; };
/** The piece of road that belongs to a challenge, from its beginning to its end. */
export function stretchOf(land: Land, f: Feat): Stretch {
  const r = land.roads.find((x) => x.id === f.road)!, a = nearest(r, f.at), b = f.to ? nearest(r, f.to) : a, x: number[] = [], z: number[] = []; let n = b - a, length = 0;
  if (r.closed) { if (n > r.count / 2) n -= r.count; else if (n < -r.count / 2) n += r.count; }
  if (!f.to) for (const k of [-1, 0, 1]) { const i = (a + k + r.count) % r.count; x.push(r.x[i]); z.push(r.z[i]); }
  else for (let k = 0; k <= Math.abs(n); k++) { const i = (a + k * Math.sign(n) + r.count) % r.count; x.push(r.x[i]); z.push(r.z[i]); }
  for (let k = 1; k < x.length; k++) length += Math.hypot(x[k] - x[k - 1], z[k] - z[k - 1]);
  return { feat: f, x, z, half: r.plan.half, length };
}

/** Watches one car on the open road and says what it has done. */
export class FeatWatch {
  /** The stretch that is being driven, and what has come together so far. */
  now: { s: Stretch; way: 1 | -1; time: number; points: number; slow: number } | null = null;
  list: Stretch[]; ramps: Ramp[];
  private last: [number, number] | null = null; private ramp: { r: Ramp; t: number } | null = null; private fly: { r: Ramp; t: number } | null = null;
  constructor(land: Land, ramps: Ramp[]) { this.list = FEATS.filter((f) => f.road).map((f) => stretchOf(land, f)); this.ramps = ramps; }
  /** Somebody was moved by hand: nothing that was going on counts. */
  drop() { this.now = null; this.last = null; this.ramp = this.fly = null; }
  get flying() { return this.fly?.r.feat ?? null; }
  tick(dt: number, m: Move): Said[] {
    const out: Said[] = [], was = this.last; this.last = [m.x, m.z]; if (!was || Math.hypot(m.x - was[0], m.z - was[1]) > 12) { this.now = null; this.fly = null; return out; }
    for (const s of this.list) {
      const n = s.x.length - 1;
      // A camera: the moment the nose goes through its light.
      if (s.feat.kind === "trap") { if (this.cross(s, 1, was, m, 1) || this.cross(s, 1, was, m, -1)) out.push({ at: "end", feat: s.feat, value: m.speed * 3.6 }); continue; }
      if (this.now) continue;
      const way = this.cross(s, 0, was, m, 1) ? 1 : this.cross(s, n, was, m, -1) ? -1 : 0;
      if (way) { this.now = { s, way, time: 0, points: 0, slow: 0 }; out.push({ at: "begin", feat: s.feat }); }
    }
    const a = this.now;
    if (a) {
      a.time += dt; if (a.s.feat.kind === "drift" && m.speed > 6 && m.angle > 12 && m.angle < 105 && m.wheels > 1) a.points += slide(m.speed, m.angle) * dt;
      a.slow = m.speed < 3 ? a.slow + dt : 0; const end = a.way > 0 ? a.s.x.length - 1 : 0;
      if (a.time > 1 && this.cross(a.s, end, was, m, a.way)) { this.now = null; out.push({ at: "end", feat: a.s.feat, value: a.s.feat.kind === "drift" ? a.points : (a.s.length / a.time) * 3.6 }); }
      else { let d = Infinity; for (let k = 0; k < a.s.x.length; k++) d = Math.min(d, (a.s.x[k] - m.x) ** 2 + (a.s.z[k] - m.z) ** 2); if (a.slow > 6 || Math.sqrt(d) > a.s.half + 14) { this.now = null; out.push({ at: "gone", feat: a.s.feat }); } }
    }
    // Ramps
    for (const r of this.ramps) { const [u, v] = along(r, m.x, m.z); if (u > 0.2 && u < 1.2 && Math.abs(v) < RAMP.half + 0.6 && m.wheels > 0) this.ramp = { r, t: 0 }; }
    if (this.ramp) { this.ramp.t += dt; if (m.wheels === 0 && along(this.ramp.r, m.x, m.z)[0] > 0.3) { if (!this.fly) { this.fly = { r: this.ramp.r, t: 0 }; out.push({ at: "begin", feat: this.ramp.r.feat }); } this.ramp = null; } else if (this.ramp.t > 0.5) this.ramp = null; }
    if (this.fly) {
      this.fly.t += dt; if (m.wheels > 1) { // Counted from the edge of the ramp, wherever the wheels let go.
      const f = this.fly, e = RAMP.long, far = along(f.r, m.x, m.z)[0] > 1 ? Math.hypot(m.x - f.r.x - e * f.r.sin, m.z - f.r.z - e * f.r.cos) : 0; this.fly = null; out.push(m.upright && far > 3 ? { at: "end", feat: f.r.feat, value: far } : { at: "gone", feat: f.r.feat }); } else if (this.fly.t > 8) { out.push({ at: "gone", feat: this.fly.r.feat }); this.fly = null; }
    }
    return out;
  }
  /** Did the car go over the line at this place, along the road or against it? */
  private cross(s: Stretch, k: number, was: [number, number], m: Move, way: 1 | -1) {
    const a = Math.max(0, Math.min(s.x.length - 2, k)), dx = s.x[a + 1] - s.x[a], dz = s.z[a + 1] - s.z[a], l = Math.hypot(dx, dz), side = ((m.x - s.x[k]) * dz - (m.z - s.z[k]) * dx) / l; if (Math.abs(side) > s.half + 5) return false;
    const p = ((was[0] - s.x[k]) * dx + (was[1] - s.z[k]) * dz) * way, q = ((m.x - s.x[k]) * dx + (m.z - s.z[k]) * dz) * way; return p < 0 && q >= 0;
  }
}
