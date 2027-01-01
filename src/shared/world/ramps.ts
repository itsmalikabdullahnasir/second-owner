import { FEATS, type Feat } from "../game/feats.ts";
import type { Ground, GroundPoint } from "../vehicle.ts";

/** Wooden ramps for the open road. They are not there in races. */
export const RAMP = { long: 15, half: 3.1 };
export interface Ramp { feat: Feat; x: number; z: number; sin: number; cos: number; turn: number; /** Height of the ground at the foot. */ foot: number; high: number }
export function rampsOn(ground: Ground): Ramp[] {
  const p: GroundPoint = { y: 0, nx: 0, ny: 1, nz: 0, surface: "asphalt", water: 0 };
  return FEATS.filter((f) => f.kind === "jump").map((f) => { const turn = (f.turn! * Math.PI) / 180, sin = Math.sin(turn), cos = Math.cos(turn); ground(f.at[0], f.at[1], p); return { feat: f, x: f.at[0], z: f.at[1], sin, cos, turn, foot: p.y, high: f.high! }; });
}
/** How far along a ramp, 0 at the foot and 1 at the edge, and how far beside its middle. */
export const along = (r: Ramp, x: number, z: number): [number, number] => [((x - r.x) * r.sin + (z - r.z) * r.cos) / RAMP.long, (x - r.x) * r.cos - (z - r.z) * r.sin];
/** Gentle at the foot, straight at the top. */
export const rise = (u: number) => (u < 0.6 ? (u * u) / 1.2 : 0.3 + (u - 0.6)) / 0.7;
const slope = (u: number) => (u < 0.6 ? u / 0.6 : 1) / 0.7;
/** The ground with the ramps standing on it. */
export function withRamps(base: Ground, ramps: Ramp[]): Ground {
  return (x, z, o) => {
    base(x, z, o);
    for (const r of ramps) {
      if (Math.abs(x - r.x) > 20 || Math.abs(z - r.z) > 20) continue;
      const [u, v] = along(r, x, z); if (u < 0 || u > 1 || Math.abs(v) > RAMP.half) continue;
      const y = r.foot + r.high * rise(u); if (y <= o.y) continue;
      const k = (slope(u) * r.high) / RAMP.long, l = 1 / Math.hypot(k, 1); o.y = y; o.nx = -k * r.sin * l; o.nz = -k * r.cos * l; o.ny = l; o.surface = "concrete"; o.water = 0;
    }
    return o;
  };
}
/** The body of a ramp for the walls of cars, a little lower than where the wheels roll. */
export function rampMesh(r: Ramp, low = 0.14): { points: Float32Array; index: Uint32Array } {
  const p: number[] = [], i: number[] = [], n = 6, at = (u: number, v: number, y: number) => p.push(r.x + u * RAMP.long * r.sin + v * r.cos, y, r.z + u * RAMP.long * r.cos - v * r.sin);
  for (let k = 0; k <= n; k++) { const u = k / n, y = r.foot + Math.max(-0.4, r.high * rise(u) - low); for (const s of [-1, 1]) { at(u, s * RAMP.half, y); at(u, s * RAMP.half, r.foot - 0.6); } }
  for (let k = 0; k < n; k++) { const a = k * 4, b = a + 4; i.push(a, b, a + 2, a + 2, b, b + 2, a, a + 1, b, b, a + 1, b + 1, a + 2, b + 2, a + 3, a + 3, b + 2, b + 3); }
  const e = n * 4; i.push(e, e + 1, e + 2, e + 2, e + 1, e + 3);
  return { points: new Float32Array(p), index: new Uint32Array(i) };
}
