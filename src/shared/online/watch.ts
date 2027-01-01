import type { Spec } from "../vehicle.ts";
import { topSpeed } from "../race/track.ts";
import { engineAt, pushAt } from "./best.ts";
import type { Motion } from "./motion.ts";

/**
 * Looks over the shoulder of everybody who races against friends. Ten times a second a car says where it is and how fast.
 * From that follow things no story can hide: how much energy it gained, how hard it was pulled sideways, and how far it really came.
 * Measured with the game's own drivers, clean and wild ones in contact: they use up to 0.82 of the possible push and 0.84 of the possible hold.
 * A knock from behind can look strange for two seconds, so moments are counted that lie apart, and it takes several.
 */
type Seen = Pick<Motion, "t" | "p" | "v">;
export interface Watch { spec: Spec; top: number; seen: Seen[]; moments: number; at: number; why: Record<string, number>; first: number | null; ground: number; pushed: Tally; held: Tally }
/** How often which share of the possible was used, in hundredths. */
export interface Tally { n: number; at: number[] }
const tally = (): Tally => ({ n: 0, at: new Array<number>(161).fill(0) }), put = (t: Tally, v: number) => { t.n++; t.at[Math.max(0, Math.min(160, Math.round(v * 100)))]++; };
/** The share that is reached or passed in the top `part` of the time. */
export const best = (t: Tally, part: number) => { let left = t.n * part; for (let k = 160; k > 0; k--) { left -= t.at[k]; if (left <= 0) return k / 100; } return 0; };
/** `ground`: the grip of the best piece of road on this circuit, 1 is dry asphalt. */
export const watchOf = (spec: Spec, ground = 1): Watch => ({ ground, pushed: tally(), held: tally(), spec, top: topSpeed(spec), seen: [], moments: 0, at: -1e9, why: {}, first: null });
/** So many impossible moments, at least three seconds apart, are no accident. */
export const ENOUGH = 4;
const G = 9.81, PUSH = 0.9, HOLD = 0.92, flat = (v: number[]) => Math.hypot(v[0], v[2]);

export function look(w: Watch, q: Seen, now: number): void {
  const s = w.seen, last = s[s.length - 1]; if (last && q.t <= last.t) return;
  const say = (why: string) => { if (q.t - w.at < 3000) return; w.at = q.t; w.moments++; w.why[why] = (w.why[why] ?? 0) + 1; };
  // A clock that runs ahead would make every speed look smaller.
  if (w.first === null) w.first = q.t - now; else if (q.t - now - w.first > 1500) say("clock");
  // A hole in the line, or a car that was put back on the road: start again from here.
  if (last && (q.t - last.t > 600 || (Math.hypot(q.p[0] - last.p[0], q.p[2] - last.p[2]) > 8 + (q.t - last.t) * 0.012 && flat(q.v) < 3))) s.length = 0;
  s.push({ t: q.t, p: q.p, v: q.v }); while (s.length > 2 && q.t - s[1].t >= 2000) s.shift();
  const a = s[0], dt = (q.t - a.t) / 1000; if (dt < 0.7) return;
  let way = 0, could = 0, engine = 0, air2 = 0, turned = 0, low = 99, from = q.t;
  for (let k = s.length - 1; k > 0; k--) {
    const m = s[k - 1], n = s[k], g = (n.t - m.t) / 1000, v = (flat(m.v) + flat(n.v)) / 2; way += v * g; could += Math.max(0, pushAt(w.spec, v, w.ground)) * v * g; engine += Math.max(0, engineAt(w.spec, v, w.ground)) * v * g; air2 += ((w.spec.drag * v * v) / w.spec.mass) * v * g;
    if (q.t - m.t <= 850) { turned += Math.atan2(m.v[0] * n.v[2] - m.v[2] * n.v[0], m.v[0] * n.v[0] + m.v[2] * n.v[2]); low = Math.min(low, flat(m.v), flat(n.v)); from = m.t; }
  }
  const v0 = flat(a.v), v1 = flat(q.v), pull = (Math.abs(turned) * low * 1000) / Math.max(1, q.t - from), air = (-Math.min(0, w.spec.lift[0] + w.spec.lift[1]) * v1 * v1) / w.spec.mass;
  if (dt > 1.6 && way > 20 && engine > 15) put(w.pushed, ((v1 * v1 - v0 * v0) / 2 + G * (q.p[1] - a.p[1]) + air2) / engine);
  if (q.t - from > 600 && low > 9) put(w.held, pull / ((G * w.ground + air) * Math.max(...w.spec.grip)));
  if (Math.hypot(q.p[0] - a.p[0], q.p[2] - a.p[2]) > way * 1.12 + 3) say("way");
  else if (v1 > w.top * 1.15 + 4) say("top");
  else if (dt > 1.6 && way > 12 && (v1 * v1 - v0 * v0) / 2 + G * (q.p[1] - a.p[1]) - 8 > could * PUSH) say("push");
  else if (q.t - from > 600 && low > 9 && pull > (G * w.ground + air) * Math.max(...w.spec.grip) * HOLD) say("hold");
}

/**
 * The second look, over the whole race: not single odd moments, but how much of engine and tyres was used in the best fifth and tenth of the time.
 * Measured over 100 seconds on four circuits with eleven cars. Honest cars: at most 0.93 and 1.01 of the engine, also in a rough pack.
 * Of the tyres the game's drivers use 0.70 and 0.77; a car on a perfect circle reaches 0.87, and a person may be that good, so the line lies above it.
 */
export function tooGood(w: Watch): "" | "engine" | "tyres" {
  if (w.pushed.n >= 250 && (best(w.pushed, 0.2) > 1 || best(w.pushed, 0.1) > 1.05)) return "engine";
  if (w.held.n >= 250 && (best(w.held, 0.1) > 0.82 || best(w.held, 0.03) > 0.89)) return "tyres";
  return "";
}
