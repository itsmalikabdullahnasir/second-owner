import type { Car } from "../../shared/game/cars.ts";
import { pack, RATE, type Motion } from "../../shared/online/motion.ts";
import { SEATS, type Member } from "../../shared/online/talk.ts";
import { headingOf } from "../../shared/sim.ts";
import { rpmOf } from "../../shared/vehicle.ts";
import { planOf, sound } from "../audio/sound.ts";
import type { Line } from "../net/line.ts";
import type { CarView } from "./carview.ts";
import { lookFor, type Drive } from "./drive.ts";
import type { Ears } from "./ears.ts";

/** Everybody is shown a little in the past, so that there is always a next point to move to. */
const LATE = 160, AHEAD = 260;
interface Friend { m: Member; view: CarView; past: Motion[]; seen: number; horn: boolean; lights: number }

/** The cars of the others. Their own computers drive them; here they only follow. */
export class Friends {
  list = new Map<string, Friend>(); private line: Line; private drive: Drive; private ears: Ears; private where: "free" | "race"; private sent = 0; private coming = new Set<string>(); private gone = false; private bump = 0; private stop: () => void;
  onjoin: (m: Member, v: CarView) => void = () => undefined;
  constructor(line: Line, drive: Drive, ears: Ears, where: "free" | "race") {
    this.line = line; this.drive = drive; this.ears = ears; this.where = where; line.onmotion = (m) => this.heard(m); this.stop = line.on((t) => { if (t.t === "view" && where === "free") this.look(); }); drive.think.push(() => this.push()); if (where === "free") this.look();
  }
  /** Who is out on the road right now. */
  private look() {
    const now = this.line.others.filter((m) => m.where === "free" && m.car); for (const [id, f] of this.list) { const m = now.find((x) => x.id === id); if (!m || m.car!.id !== f.m.car!.id) { this.drive.remove(f.view); this.list.delete(id); } else f.m = m; }
    for (const m of now) if (!this.list.has(m.id) && !this.coming.has(m.id)) void this.add(m, m.car!, 0, -620, 0).catch((e: Error) => { this.coming.delete(m.id); if (!this.gone) console.error(e); });
  }
  async add(m: Member, car: Car, x: number, z: number, heading: number): Promise<CarView> {
    this.coming.add(m.id); const view = await this.drive.add(lookFor(car), x, z, heading, false, true); this.coming.delete(m.id); if (this.gone) return view;
    // Ghosts are felt by a soft push, not by the hard walls of the physics: under delay nobody is where they seem to be.
    view.sim.collider.setEnabled(false); this.ears.voice(view, planOf(car)); this.list.set(m.id, { m, view, past: [], seen: 0, horn: false, lights: 0 }); view.model.root.visible = view.contact.visible = this.where === "race"; this.onjoin(m, view); return view;
  }
  private heard(m: Motion) {
    const f = [...this.list.values()].find((x) => x.m.seat === m.seat); if (!f) return; const last = f.past[f.past.length - 1]; if (last && m.t <= last.t) return; if (!f.past.length) f.view.model.root.visible = true;
    f.past.push(m); if (f.past.length > 24) f.past.shift(); f.seen = this.line.now; if (m.horn && !f.horn && f.view.position.distanceTo(this.drive.me.position) < 120) sound.play("horn", 0.5); f.horn = m.horn;
  }
  /** Sends our own place and moves the others. */
  frame(dt: number, horn: boolean) {
    const now = this.line.now, me = this.drive.me.sim, b = me.body; if (now - this.sent >= 1000 / RATE - 4 && (this.where === "race" || this.list.size)) { this.sent = now; const i = me.input; this.line.move(pack({ seat: 0, t: now, p: [...b.position] as Motion["p"], q: [...b.rotation] as Motion["q"], v: [...b.velocity] as Motion["v"], steer: me.car.wheels[0].steer, rpm: rpmOf(me.car), gear: me.car.gear, throttle: i.throttle, brake: i.brake > 0.05, lights: this.drive.lights > 0.3, horn })); }
    for (const f of this.list.values()) {
      const p = f.past, s = f.view.sim; if (!p.length) continue; const t = now - LATE; let k = p.length - 1; while (k > 0 && p[k].t > t) k--; const a = p[k], c = p[k + 1], over = Math.min(AHEAD, Math.max(0, t - a.t)) / 1000;
      if (c && t >= a.t) {
        // A smooth curve through both points, with the speeds both had.
        const h = (c.t - a.t) / 1000, u = (t - a.t) / 1000 / h, u2 = u * u, u3 = u2 * u; for (let i = 0; i < 3; i++) { s.body.position[i] = (2 * u3 - 3 * u2 + 1) * a.p[i] + (u3 - 2 * u2 + u) * h * a.v[i] + (3 * u2 - 2 * u3) * c.p[i] + (u3 - u2) * h * c.v[i]; s.body.velocity[i] = a.v[i] + (c.v[i] - a.v[i]) * u; }
        const d = a.q.reduce((n, v, i) => n + v * c.q[i], 0) < 0 ? -1 : 1; let l = 0; for (let i = 0; i < 4; i++) { s.body.rotation[i] = a.q[i] + (c.q[i] * d - a.q[i]) * u; l += s.body.rotation[i] ** 2; } for (let i = 0; i < 4; i++) s.body.rotation[i] /= Math.sqrt(l) || 1;
      } else for (let i = 0; i < 4; i++) { if (i < 3) { s.body.position[i] = a.p[i] + a.v[i] * over; s.body.velocity[i] = a.v[i]; } s.body.rotation[i] = a.q[i]; }
      s.past.position = [...s.body.position]; s.past.rotation = [...s.body.rotation]; const h = headingOf(s.body), v = s.body.velocity[0] * Math.sin(h) + s.body.velocity[2] * Math.cos(h), r = s.car.spec.radius;
      s.car.wheels.forEach((w, i) => { w.angle += (v / r) * dt; w.steer = i < 2 ? a.steer : 0; w.onGround = true; }); s.car.engine = a.rpm / (30 / Math.PI); s.car.gear = a.gear; s.car.load = a.throttle; s.input.brake = a.brake ? 1 : 0;
      f.view.lampsLeft = a.lights || this.drive.lights > 0.3 ? 1 : 0.2;
    }
  }
  /** Seconds since somebody was last heard. */
  silent(id: string) { const f = this.list.get(id); return f?.seen ? (this.line.now - f.seen) / 1000 : 0; }
  colour(id: string) { return SEATS[this.line.view?.members.find((m) => m.id === id)?.seat ?? 0]; }
  /** Three round bumpers along every car. Where two meet, both are pushed apart gently. */
  private push() {
    this.bump -= 1 / 30; const me = this.drive.me.sim, mb = me.body, mh = headingOf(mb), hull = me.sheet.hull;
    for (const f of this.list.values()) {
      const s = f.view.sim, b = s.body; if (!f.past.length || Math.abs(b.position[1] - mb.position[1]) > 1.6 || Math.hypot(b.position[0] - mb.position[0], b.position[2] - mb.position[2]) > 7) continue; const h = headingOf(b), o = s.sheet.hull; let deep = 0, nx = 0, nz = 0, side = 0;
      for (const i of [-1, 0, 1]) for (const j of [-1, 0, 1]) { const ra = hull[0], rb = o[0], ax = mb.position[0] + Math.sin(mh) * (hull[2] - ra) * i, az = mb.position[2] + Math.cos(mh) * (hull[2] - ra) * i, bx = b.position[0] + Math.sin(h) * (o[2] - rb) * j, bz = b.position[2] + Math.cos(h) * (o[2] - rb) * j, dx = ax - bx, dz = az - bz, l = Math.hypot(dx, dz) || 0.01, d = ra + rb - l; if (d > deep) { deep = d; nx = dx / l; nz = dz / l; side = i; } }
      if (!deep) continue; const v = me.rigid.linvel(), w = me.rigid.angvel(), near = -((v.x - b.velocity[0]) * nx + (v.z - b.velocity[2]) * nz), give = Math.min(3.2, Math.max(0, near) * 0.55 + Math.min(0.6, deep) * 1.6); me.rigid.setLinvel({ x: v.x + nx * give, y: v.y, z: v.z + nz * give }, true); me.rigid.setAngvel({ x: w.x, y: w.y + side * (Math.cos(mh) * nx - Math.sin(mh) * nz) * give * 0.12, z: w.z }, true);
      if (near > 1.4 && this.bump <= 0) { this.bump = 0.35; const c = Math.cos(mh), q = Math.sin(mh), lx = -(nx * c - nz * q), lz = -(nx * q + nz * c), at: [number, number, number] = [Math.max(-hull[0], Math.min(hull[0], lx * 9)), -0.1, Math.max(-hull[2], Math.min(hull[2], lz * 9))]; for (const g of this.drive.onHit) g({ car: me, other: s, power: Math.min(3, near * 0.35), at, from: [-lx, 0, -lz] } as never); }
    }
  }
  dispose() { this.gone = true; this.stop(); this.line.onmotion = () => undefined; this.list.clear(); }
}
