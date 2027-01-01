import type { Moment } from "../../shared/sim.ts";
import type { CarView } from "./carview.ts";
import type { Damage } from "./damage.ts";
import type { Drive } from "./drive.ts";

/** Things with a memory of their own, such as a race: what they were, and a way to be it again. */
export interface Memory { keep(): unknown; back(was: unknown): void }
interface Shot { t: number; cars: Map<CarView, Moment>; harm: ReturnType<Damage["keep"]>; rest: unknown[] }
const EVERY = 0.1, LONG = 20;
/** Plain values of a thing, without what it points at. */
export const plain = (o: object) => Object.fromEntries(Object.entries(o).filter(([, v]) => ["number", "boolean", "string"].includes(typeof v)));

/** Takes a small note of everybody ten times a second. Going back reads the notes backwards. */
export class Rewind {
  /** How often it may be used. */
  left: number; running = false; used = 0;
  private shots: Shot[] = []; private since = 0; private time = 0; private back = 0; private from = 0;
  memories: Memory[] = []; private drive: Drive; private damage: Damage;
  constructor(drive: Drive, damage: Damage, left: number) { this.drive = drive; this.damage = damage; this.left = left; }
  get can() { return !this.running && this.left > 0 && this.shots.length > 12; }
  /** What happened before this moment is out of reach. */
  forget() { this.shots = []; this.since = 0; }
  note(dt: number) {
    if (this.running) return; this.time += dt; this.since += dt; if (this.since < EVERY) return; this.since = 0;
    this.shots.push({ t: this.time, cars: new Map(this.drive.cars.filter((c) => !c.sim.ghost).map((c) => [c, this.drive.sim.keep(c.sim)])), harm: this.damage.keep(), rest: this.memories.map((m) => m.keep()) });
    while (this.shots.length > LONG / EVERY) this.shots.shift();
  }
  begin() { if (!this.can) return false; this.running = true; this.left--; this.used++; this.from = this.time; this.back = 0; this.drive.frozen = true; return true; }
  /** One picture backwards. Three seconds at least, then as long as the button is held. True when time runs forward again. */
  frame(dt: number, held: boolean): boolean {
    const first = this.shots[0].t; this.back += dt * (this.back < 3 ? 3.2 : 4.5); const t = Math.max(first, this.from - this.back); let k = this.shots.length - 1; while (k > 0 && this.shots[k].t > t) k--;
    const a = this.shots[k], b = this.shots[k + 1], f = b ? Math.max(0, Math.min(1, (t - a.t) / (b.t - a.t))) : 0;
    for (const [c, m] of a.cars) {
      const n = b?.cars.get(c), s = c.sim; if (!this.drive.cars.includes(c)) continue; const p = s.body.position, q = s.body.rotation;
      for (let i = 0; i < 3; i++) { p[i] = m.body.position[i] + ((n?.body.position[i] ?? m.body.position[i]) - m.body.position[i]) * f; s.body.velocity[i] = m.body.velocity[i]; }
      let dot = 0; if (n) for (let i = 0; i < 4; i++) dot += m.body.rotation[i] * n.body.rotation[i]; const sign = dot < 0 ? -1 : 1; let l = 0; for (let i = 0; i < 4; i++) { q[i] = m.body.rotation[i] * (1 - f) + (n ? n.body.rotation[i] * sign : m.body.rotation[i]) * f; l += q[i] * q[i]; } l = Math.sqrt(l) || 1; for (let i = 0; i < 4; i++) q[i] /= l;
      s.past.position = [...p]; s.past.rotation = [...q]; s.car.wheels.forEach((w, i) => { w.angle = m.wheels[i].angle; w.steer = m.wheels[i].steer; w.squeeze = m.wheels[i].squeeze; });
    }
    if ((this.back >= 3 && !held) || t <= first) { this.land(k); return true; }
    return false;
  }
  private land(k: number) {
    const s = this.shots[k]; for (const [c, m] of s.cars) if (this.drive.cars.includes(c)) this.drive.sim.back(c.sim, m);
    this.damage.back(s.harm); this.memories.forEach((m, i) => { if (i in s.rest) m.back(s.rest[i]); }); this.shots.length = k + 1; this.time = s.t; this.since = 0; this.running = false; this.drive.frozen = false;
  }
}
