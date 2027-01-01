import type { EnginePlan } from "../audio/engine.worklet.ts";
import { sound, type EngineSound } from "../audio/sound.ts";
import { rpmOf } from "../../shared/vehicle.ts";
import { heightAt } from "../../shared/world/land.ts";
import type { CarView } from "./carview.ts";
import type { Drive } from "./drive.ts";

/** What one hears at the wheel: the engine first, then the tyres, then everything else. */
export class Ears {
  private mine: EngineSound | null = null; private others = new Map<CarView, EngineSound>(); private gear = 1; private plans = new Map<CarView, EnginePlan>();
  private drive: Drive;
  /** Turns played while the car is held on the line. */
  rev = 0;
  /** What the ear has settled on. Wheels that hop and slip change a hundred times a second; nobody hears an engine or a field like that. */
  private ease = { load: 0, rpm: 0, gravel: 0, grass: 0, sand: 0, hard: 0 }; private then = 0;
  constructor(drive: Drive) { this.drive = drive; }
  voice(v: CarView, p: EnginePlan) { this.plans.set(v, p); }
  update(rain: number) {
    const d = this.drive, me = d.me, s = me.sim, b = s.body, speed = Math.hypot(b.velocity[0], b.velocity[2]), inside = d.camera.view === "cockpit"; if (!sound.ready) return;
    if (d.paused) { this.quiet(); return; }
    const plan = this.plans.get(me); if (!this.mine && plan) this.mine = sound.engine(plan);
    const now = performance.now(), dt = Math.min(0.1, (now - this.then) / 1000), h = this.ease, off = h.gravel + h.grass + h.sand, go = (from: number, to: number, time: number) => from + (to - from) * (1 - Math.exp(-dt / time)); this.then = now;
    // On the road the engine answers at once. On loose ground the grip help cuts in and out, so there only the mean is heard.
    h.load = go(h.load, s.car.load, 0.03 + 0.15 * off); h.rpm = h.rpm ? go(h.rpm, rpmOf(s.car), 0.005 + 0.07 * off) : rpmOf(s.car);
    const idle = s.car.spec.idle; this.mine?.set(this.rev ? idle + this.rev * (s.car.spec.redline * 0.7 - idle) : h.rpm, this.rev || h.load, inside ? 0.62 : 0.5, s.car.boost);
    if (s.car.gear !== this.gear) { if (s.car.gear > 0 && this.gear !== 0) sound.play("gear", 0.35); this.gear = s.car.gear; }
    // The two nearest engines beside our own.
    const c = d.camera.camera, e = c.matrixWorld.elements, near = d.cars.filter((v) => v !== me && this.plans.has(v)).map((v) => ({ v, dx: v.position.x - c.position.x, dy: v.position.y - c.position.y, dz: v.position.z - c.position.z })).map((o) => ({ ...o, l: Math.hypot(o.dx, o.dy, o.dz) })).sort((a, z) => a.l - z.l).slice(0, 2);
    for (const [v, n] of this.others) if (!near.some((o) => o.v === v && o.l < 90)) { n.stop(); this.others.delete(v); }
    for (const o of near) if (o.l < 85) { let n = this.others.get(o.v); if (!n) { const got = sound.engine(this.plans.get(o.v)!); if (!got) continue; this.others.set(o.v, (n = got)); } n.set(rpmOf(o.v.sim.car), o.v.sim.car.load, 0.42 / (1 + (o.l / 9) ** 1.5), 0, ((o.dx * e[0] + o.dy * e[1] + o.dz * e[2]) / o.l) * 0.8); }
    let squeal = 0, hard = 0, firm = 0; const on = { gravel: 0, grass: 0, sand: 0 };
    for (const w of s.car.wheels) { if (!w.onGround) continue; if (w.surface === "gravel" || w.surface === "sand" || w.surface === "grass") on[w.surface] += 0.25; else { firm += 0.25; squeal = Math.max(squeal, (w.strain - 0.84) * (0.4 + Math.min(1, speed / 14))); hard = Math.max(hard, w.strain); } }
    const wet = d.world.weather.wet.value, q = Math.min(1, speed / 32);
    // One ground fades into the next, and a wheel in the air for a moment leaves no hole in the sound.
    for (const k of ["gravel", "grass", "sand"] as const) h[k] = go(h[k], on[k], 0.14); h.hard = go(h.hard, firm, 0.14);
    sound.hold("tyre", Math.min(0.55, Math.max(0, squeal * 0.75)) * (1 - wet * 0.65) * Math.min(1, h.hard * 1.4), Math.min(1, hard / 2.4));
    sound.hold("roll", Math.min(0.5, speed / 70) * (1 + wet * 0.6) * h.hard, Math.min(1, speed / 45));
    for (const [k, name] of [["gravel", "gravel"], ["grass", "grass"], ["sand", "beach"]] as const) sound.hold(name, h[k] * Math.min(0.45, speed / 52), q);
    sound.hold("wind", Math.min(0.5, (speed / 62) ** 2) * (inside ? 0.6 : 1), Math.min(1, speed / 60));
    sound.hold("scrape", s.scrape > 0.12 && speed > 1.5 ? Math.min(0.5, s.scrape * 0.6) * (1 - 0.65 * Math.min(1, off)) : 0);
    sound.hold("rain", rain * (inside ? 0.55 : 0.36));
    const y = heightAt(d.world.built.land, me.position.x, me.position.z); sound.hold("sea", y < 6 ? 0.5 * (1 - y / 6) : 0);
  }
  quiet() { this.mine?.stop(); this.mine = null; for (const n of this.others.values()) n.stop(); this.others.clear(); sound.hush(); }
}
