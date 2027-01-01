import LINES from "./lines.json" with { type: "json" };
import type { Action } from "../game/career.ts";
import { specOf, type Car } from "../game/cars.ts";
import { eventOf } from "../game/events.ts";
import { GAP, speeds, type Track } from "../race/track.ts";
import { torqueAt, type Spec } from "../vehicle.ts";

/**
 * The fastest time a car could drive, worked out from its own engine, tyres and brakes. The server asks here before it believes a result.
 * It is made from the same numbers that move the car on the road, so a repaired or tuned car gets its own limit.
 */
type Line = { length: number; bend: number[]; y: number[]; grip: number[] };
const tracks = new Map<string, Track>();
function trackOf(id: string): Track | null {
  const have = tracks.get(id); if (have) return have; const l = (LINES as Record<string, Line>)[id]; if (!l) return null;
  const real = (a: number[], by: number) => Float32Array.from(a, (v) => v / by);
  const t = { closed: true, count: l.bend.length, length: l.length, bend: real(l.bend, 1e4), y: real(l.y, 100), grip: real(l.grip, 100) } as unknown as Track; tracks.set(id, t); return t;
}
/** The hardest push at a speed, in metres a second squared, with the best gear always in. */
export const pushAt = (s: Spec, v: number, grip = 1) => engineAt(s, v, grip) - (s.drag * v * v * 0.6) / s.mass;
/** The same before the wind takes its part. */
export function engineAt(s: Spec, v: number, grip = 1): number {
  let best = 0;
  for (const ratio of s.gears) { const rpm = Math.max(s.idle * 1.6, (v / s.radius) * ratio * s.final * 9.549); if (rpm <= s.redline * 1.02) best = Math.max(best, (torqueAt(s, rpm) * (1 + s.boost) * ratio * s.final * 0.9) / s.radius); }
  const hold = Math.max(...s.grip) * grip * 9.81 * (s.drive === "all" ? 1 : 0.75);
  return Math.min(best / s.mass, hold);
}
/** The game's best drivers need 1.13 times this at least, on every circuit and in every car. This much is forgiven on top. */
const MERCY = 0.97;
/** The grip of the best piece of road on a circuit. */
export const groundOfCircuit = (circuit: string) => { const t = trackOf(circuit); if (!t) return 1; let g = 0; for (const v of t.grip) g = Math.max(g, v); return g; };
/** Seconds from the standing start to every point of the line, for as many laps. */
export function schedule(s: Spec, circuit: string, laps: number, wet = 0): Float64Array {
  const t = trackOf(circuit); if (!t) return new Float64Array(1); const cap = speeds(t, s, wet), step = t.length / t.count, out = new Float64Array(t.count * laps + 1); let v = 1;
  for (let k = 0; k < t.count * laps; k++) {
    const i = k % t.count, j = (i + 1) % t.count, a = pushAt(s, v, t.grip[i]) - (9.81 * (t.y[j] - t.y[i])) / GAP, next = Math.min(Math.max(cap[j], 2), Math.sqrt(Math.max(1, v * v + 2 * a * step)));
    out[k + 1] = out[k] + (2 * step) / (v + next); v = next;
  }
  return out;
}
/** Nobody finishes sooner than this in this car. Rain is counted only by half, because puddles can be avoided. */
export const leastTime = (car: Car, circuit: string, laps: number, wet = 0) => { const t = schedule(specOf(car), circuit, laps, wet / 2); return t[t.length - 1] * MERCY; };
/** The quarter mile from a standing start. */
export function bestSprint(s: Spec, metres = 402): number { let v = 0, x = 0, t = 0; while (x < metres && t < 90) { v = Math.max(0.1, v + pushAt(s, v) * 0.02); x += v * 0.02; t += 0.02; } return t; }

/** Says no to results that this car can not drive. */
export function impossible(a: Action, event: string | undefined, car: Car | undefined): string | null {
  if (a.t !== "race" || a.place > 90) return null;
  const e = eventOf(event ?? ""); if (!e || !car) return "No such race.";
  if (e.kind === "lap" && a.time < leastTime(car, e.place, e.laps)) return "This car is not that fast.";
  if (e.kind === "drag" && a.place === 1 && a.time < bestSprint(specOf(car)) * 0.93) return "This car is not that fast.";
  if (e.kind === "drift" && a.points > 60000) return "Nobody slides that much.";
  return null;
}
