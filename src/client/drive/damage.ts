import type { Hit, SimCar } from "../../shared/sim.ts";
import type { Dent } from "../../shared/game/cars.ts";
import type { Harmed } from "../../shared/game/career.ts";

/** Turns blows into dents, broken lamps and bent steering, and writes them down for the way home. */
export class Damage {
  harm: Harmed = { dents: [], km: 0 }; touches = 0; fresh = false; total = 0;
  private last = -9; private touched = -9; light = false; car: SimCar;
  onBreak: ((what: "glass" | "lamp") => void) | null = null;
  constructor(car: SimCar, light: boolean) { this.car = car; this.light = light; }
  keep() { const c = this.car.car.harm; return { harm: structuredClone(this.harm), touches: this.touches, total: this.total, last: this.last, touched: this.touched, car: { ...c, suspension: [...c.suspension] as typeof c.suspension } }; }
  /** Back to an earlier moment. The dents are beaten out by the same hand that made them. */
  back(k: ReturnType<Damage["keep"]>) { const km = k.harm.km; this.harm = { ...structuredClone(k.harm), km }; this.touches = k.touches; this.total = k.total; this.last = k.last; this.touched = k.touched; this.fresh = true; }
  hit(h: Hit, time: number) {
    if (h.car !== this.car) return;
    if (h.other && h.power > 0.35 && time - this.touched > 1.2) { this.touches++; this.touched = time; }
    if (h.power < 1.1) return;
    const [x, high, z] = h.at.map((v) => v * 100), deep = Math.min(24, (h.power - 0.8) * 3.2 + 1), n = Math.hypot(h.from[0], h.from[2]) || 1, side = Math.abs(x) / this.car.sheet.hull[0] > Math.abs(z) / this.car.sheet.hull[2];
    // Walls and other cars meet the bumpers and the flanks, not the roof.
    const y = Math.abs(h.from[1]) > 0.7 ? high : Math.min(high, side ? 68 : 62);
    const nx = side ? -Math.sign(x) : (h.from[0] / n) * 0.35 * (Math.sign(h.from[0]) === Math.sign(-x) ? 1 : 0), nz = side ? 0 : -Math.sign(z), near = this.harm.dents.find((d) => Math.hypot(d.x - x, d.z - z) < 45);
    if (near && time - this.last < 0.4) { if (deep > near.d) { near.d = deep; this.fresh = true; } } else if (near) { near.d = Math.min(28, near.d + deep * 0.5); near.r = Math.min(75, near.r + 6); this.fresh = true; } else if (this.harm.dents.length < 12) { const d: Dent = { x, y: Math.max(28, Math.min(110, y)), z, nx, nz, r: 24 + deep * 2, d: deep }; this.harm.dents.push(d); this.fresh = true; }
    this.last = time; this.total += deep;
    const front = z > 110, k = this.light ? 0.25 : 1, c = this.car.car.harm;
    if (deep > 5) {
      if (front) { this.harm.radiator = (this.harm.radiator ?? 0) + deep * 1.3 * k; c.cooling = Math.min(1, c.cooling + deep * 0.011 * k); if (Math.random() < deep * 0.05) { this.harm.lamps = (this.harm.lamps ?? 0) + 45; this.onBreak?.("lamp"); } }
      if (deep > 13) { this.harm.glass = (this.harm.glass ?? 0) + deep * 1.2; this.onBreak?.("glass"); }
      this.harm.springs = (this.harm.springs ?? 0) + deep * (side ? 0.9 : 0.4) * k;
      if (Math.abs(x) > 45) { const w = (z > 0 ? 0 : 2) + (x > 0 ? 0 : 1); c.suspension[w] = Math.min(0.75, c.suspension[w] + deep * 0.012 * k); }
      c.steering = Math.min(0.55, c.steering + deep * (front ? 0.009 : 0.004) * k);
    }
    c.body = Math.min(1, c.body + deep * 0.012 * k);
  }
}
