import { headingOf, type SimCar } from "../sim.ts";
import { GAP, locate, speeds, type Track } from "./track.ts";

export interface Nature {
  /** Share of the possible speed in corners, about 0.8 to 1. */
  pace: number;
  /** How late they brake and how close they go, 0 to 1. */
  nerve: number;
  /** Readiness to lean on others, 0 to 1. */
  elbows: number;
  /** Mistakes an hour under no pressure. Pressure doubles them. */
  slips: number;
}
export const NATURES: Record<string, Nature> = {
  careful: { pace: 0.86, nerve: 0.2, elbows: 0, slips: 6 },
  steady: { pace: 0.91, nerve: 0.5, elbows: 0.15, slips: 12 },
  dirty: { pace: 0.93, nerve: 0.8, elbows: 0.9, slips: 22 },
  nervous: { pace: 0.985, nerve: 0.95, elbows: 0.1, slips: 48 },
  master: { pace: 0.975, nerve: 0.8, elbows: 0.2, slips: 5 },
};

/** Drives a car along a line with the same controls and the same physics as a player. */
export class Pilot {
  k = -1;
  /** Metres driven along the line since the start, counting laps. */
  distance = 0;
  private profile: Float32Array;
  private offset = 0;
  private want = 0;
  private slip = 0;
  private slipKind = 0;
  private stuck = 0;
  private back = 0;
  private lastS = -1;
  /** Everybody drives a little slower than possible, on purpose or not. */
  hold = false;
  /** Everyday traffic keeps to its own side and to a speed. */
  lane = 0;
  cap = Infinity;
  done = false;

  me: SimCar;
  track: Track;
  nature: Nature;
  private random: () => number;

  constructor(me: SimCar, track: Track, nature: Nature, random: () => number, wet = 0) {
    this.me = me;
    this.track = track;
    this.nature = nature;
    this.random = random;
    this.profile = speeds(track, me.car.spec, wet);
  }

  setWet(wet: number) {
    this.profile = speeds(this.track, this.me.car.spec, wet);
  }

  /** Call at a steady rate, `dt` seconds apart. */
  think(dt: number, others: SimCar[]) {
    const t = this.track, me = this.me, b = me.body, s = me.car.spec, input = me.input;
    const heading = headingOf(b), fx = Math.sin(heading), fz = Math.cos(heading);
    const speed = b.velocity[0] * fx + b.velocity[2] * fz;
    const here = locate(t, b.position[0], b.position[2], this.k);
    this.k = here.k;
    if (this.lastS >= 0) {
      let d = here.s - this.lastS;
      if (t.closed) { if (d < -t.length / 2) d += t.length; else if (d > t.length / 2) d -= t.length; }
      this.distance += d;
    }
    this.lastS = here.s;
    if (this.hold) { input.throttle = 0.35; input.brake = 1; input.handbrake = 1; input.steer = 0; return; }
    input.handbrake = 0;

    // ---- who is around ----
    const room = { left: t.left[this.k] - 1.1, right: t.right[this.k] - 1.1 };
    let slowTo = Infinity, crowd = 0;
    this.want = this.lane;
    for (const o of others) {
      if (o === me) continue;
      const dx = o.body.position[0] - b.position[0], dz = o.body.position[2] - b.position[2];
      const ahead = dx * t.dx[this.k] + dz * t.dz[this.k], side = dx * t.dz[this.k] - dz * t.dx[this.k];
      if (Math.abs(ahead) > 45 || Math.abs(side) > 12) continue;
      const theirs = o.body.velocity[0] * t.dx[this.k] + o.body.velocity[2] * t.dz[this.k];
      const long = me.sheet.hull[2] + o.sheet.hull[2], wide = me.sheet.hull[0] + o.sheet.hull[0];
      const theirOff = here.off + side;
      if (ahead > long * 0.6 && ahead < 8 + speed * 1.1 && speed > theirs - 1) {
        crowd++;
        // Pass where there is more room.
        const gapL = room.left - theirOff - wide / 2, gapR = room.right + theirOff - wide / 2;
        const need = wide * (0.85 - this.nature.elbows * 0.3);
        if (Math.max(gapL, gapR) > need - 0.6) this.want = gapL > gapR ? Math.min(room.left, theirOff + wide + 0.55) : Math.max(-room.right, theirOff - wide - 0.55);
        const clear = Math.abs(side) > wide * 0.98;
        if (!clear) {
          const gap = ahead - long - 0.6 + this.nature.elbows * 0.8;
          slowTo = Math.min(slowTo, Math.max(0, theirs) + Math.max(-3, gap * (0.7 + this.nature.nerve * 0.5)));
        }
      } else if (Math.abs(ahead) <= long * 1.1) {
        crowd++;
        // Side by side: leave space, or not.
        const space = wide * (1.12 - this.nature.elbows * 0.22);
        if (Math.abs(side) < space + 0.4) this.want = side > 0 ? Math.max(-room.right, theirOff - space) : Math.min(room.left, theirOff + space);
      }
    }
    this.offset += Math.max(-dt * 3.2, Math.min(dt * 3.2, this.want - this.offset));

    // ---- mistakes ----
    if (this.slip > 0) this.slip -= dt;
    else if (this.random() < (this.nature.slips / 3600) * dt * (crowd ? 2.2 : 1)) { this.slip = 0.7 + this.random() * 1.1; this.slipKind = Math.floor(this.random() * 3); }
    const err = this.slip > 0;

    // ---- speed ----
    const corner = this.nature.pace * (err && this.slipKind === 0 ? 1.13 : 1), n = t.count;
    let target = Infinity;
    const ahead = Math.ceil((speed * 0.22 + 2) / GAP);
    for (let q = 0; q <= ahead; q++) {
      const k = t.closed ? (this.k + q) % n : Math.min(n - 1, this.k + q);
      // Away from the ideal line the bend is tighter.
      const shift = 1 - Math.min(0.25, Math.abs(here.off - 0) * Math.abs(t.bend[k]) * 1.2);
      target = Math.min(target, this.profile[k] * corner * shift);
    }
    // Wide of the line: lift until the car is back.
    const wide = Math.abs(here.off - this.offset);
    if (wide > 1.6) target *= Math.max(0.55, 1 - (wide - 1.6) * 0.09);
    target = Math.min(target, slowTo, this.cap);
    const diff = target - speed;
    const sliding = Math.max(me.car.wheels[2].slide, me.car.wheels[3].slide) > s.peak[1] * 1.6;
    if (diff < -0.35) { input.brake = Math.min(1, -diff * (0.32 + this.nature.nerve * 0.12)); input.throttle = 0; }
    else { input.brake = 0; input.throttle = Math.min(1, Math.max(0, 0.25 + diff * 0.7)) * (sliding ? 0.45 : 1); }
    if (err && this.slipKind === 1) input.throttle *= 0.2;

    // ---- steering: aim at a point ahead on the line ----
    const look = 4.5 + Math.max(0, speed) * 0.42;
    const ks = this.k + look / GAP, k0 = Math.floor(ks), f = ks - k0;
    const g = (k: number) => (t.closed ? (k + n) % n : Math.min(n - 1, k));
    const a = g(k0), c = g(k0 + 1);
    const off = Math.max(-t.right[a] + 1, Math.min(t.left[a] - 1, this.offset)) + (err && this.slipKind === 2 ? 0.9 : 0);
    const tx = t.x[a] * (1 - f) + t.x[c] * f + t.dz[a] * off, tz = t.z[a] * (1 - f) + t.z[c] * f - t.dx[a] * off;
    const rx = tx - b.position[0], rz = tz - b.position[2], reach = Math.hypot(rx, rz);
    const alpha = Math.atan2(rx * fz - rz * fx, rx * fx + rz * fz);
    const wheelbase = s.a + s.b;
    let steer = Math.atan((2 * wheelbase * Math.sin(alpha)) / Math.max(3, reach));
    // Correct slides: turn into them.
    const vx = b.velocity[0] * fz - b.velocity[2] * fx;
    if (speed > 5) { const beta = Math.atan2(vx, speed), calm = 0.05 + 0.15 * (1 - t.grip[this.k]); steer += Math.sign(beta) * Math.max(0, Math.abs(beta) - calm) * 0.8; steer -= (b.spin[1] - speed * ((2 * Math.sin(alpha)) / Math.max(3, reach))) * 0.07; }
    // Front tyres that slip more than their best angle only push wide.
    const slipNow = speed > 4 ? Math.atan2(vx + b.spin[1] * s.a, speed) : 0, most = s.peak[1] * 1.15;
    if (speed > 6) steer = Math.max(slipNow - most, Math.min(slipNow + most, steer));
    let share = Math.max(-1, Math.min(1, steer / s.steer));
    const rate = dt * 5;
    share = input.steer + Math.max(-rate, Math.min(rate, share - input.steer));

    // ---- stuck: reverse out ----
    if (this.back > 0) {
      this.back -= dt;
      input.throttle = 0; input.brake = 0.8; input.steer = -Math.sign(alpha || 1) * 0.8;
      return;
    }
    if (Math.abs(speed) < 0.8 && input.throttle > 0.3) this.stuck += dt; else this.stuck = Math.max(0, this.stuck - dt * 2);
    if (this.stuck > 1.6) { this.stuck = 0; this.back = 1.7; }
    input.steer = share;
  }

}
