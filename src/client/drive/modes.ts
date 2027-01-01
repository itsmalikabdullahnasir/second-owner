import { headingOf, REST, type SimCar } from "../../shared/sim.ts";
import { NATURES, Pilot } from "../../shared/race/pilot.ts";
import { gridSlot, Progress } from "../../shared/race/progress.ts";
import { speeds, type Track } from "../../shared/race/track.ts";
import type { Spec } from "../../shared/vehicle.ts";
import { rng } from "../../shared/world/town.ts";
import { sound } from "../audio/sound.ts";
import type { Trip } from "../app/road.ts";
import { plain, type Memory } from "./rewind.ts";
import type { CarView } from "./carview.ts";
import { clock } from "./hud.ts";
import type { Mark } from "./map.ts";
import { Signs } from "./signs.ts";

/** What a trip is for. The trip itself drives, shows and sounds; the mode knows the rules. */
export interface Mode {
  marks(): Mark[];
  /** 30 times a second, before the physics. */
  think(dt: number): void;
  /** Once a picture. */
  frame(dt: number): void;
  reset(): void;
  dispose(): void;
}
const esc = (t: string) => t.replace(/[<>&]/g, "");
export const nth = (n: number) => `${n}${n % 100 > 10 && n % 100 < 14 ? "th" : ["th", "st", "nd", "rd"][n % 10] ?? "th"}`;

export interface Racer { view: CarView; name: string; colour: string; progress: Progress; pilot: Pilot | null; finish: number; best: number; lapAt: number; laps: number; stuck: number; out?: boolean; /** Driven by a friend: the room says when they are home. */ away?: boolean }
export interface RaceResult { place: number; time: number; best: number; table: { name: string; time: number; me: boolean }[] }

/** Laps against others, with red lamps, places and lap times. */
export class LapRace implements Mode {
  racers: Racer[] = []; me!: Racer; time = 0; phase: "lamps" | "race" | "over" = "lamps"; private lamp = -1; private wait = 0; private wrong = 0; private lost = 0; private signs: Signs; private limit: Float32Array; private go = 3 + 0.6 + Math.random() * 0.7; private late = 0;
  /** Online races are started by the room. */
  hold = false;
  /** The clock of the room, in seconds since the start. */
  clock: (() => number) | null = null;
  onhome: (time: number) => void = () => undefined;
  trip: Trip; track: Track; laps: number; private end: (r: RaceResult) => void;
  constructor(trip: Trip, track: Track, laps: number, end: (r: RaceResult) => void) {
    this.trip = trip; this.track = track; this.laps = laps; this.end = end; this.signs = new Signs(trip.land, track, trip.store.settings.line); trip.world.scene.add(this.signs.group); this.limit = new Float32Array(0);
  }
  /** What a race remembers of a moment, so that time can be turned back. */
  memory: Memory = {
    keep: () => ({ race: plain({ time: this.time, wrong: this.wrong, lost: this.lost }), last: this.trip.lastLap, all: this.racers.map((r) => ({ me: plain({ finish: r.finish, best: r.best, lapAt: r.lapAt, laps: r.laps, stuck: r.stuck }), way: plain(r.progress), pilot: r.pilot && plain(r.pilot) })) }),
    back: (k) => { const w = k as { race: object; last: boolean; all: { me: object; way: object; pilot: object | null }[] }; Object.assign(this, w.race); this.trip.lastLap = w.last; this.racers.forEach((r, i) => { const o = w.all[i]; if (!o) return; Object.assign(r, o.me); Object.assign(r.progress, o.way); if (r.pilot && o.pilot) Object.assign(r.pilot, o.pilot); }); },
  };
  /** Takes somebody up again who was away for a moment. */
  resume(distance: number) { const t = this.track, k = Math.max(0, Math.round((distance / t.length) * t.count)) % t.count; this.trip.drive.sim.place(this.me.view.sim, t.x[k], t.z[k], Math.atan2(t.dx[k], t.dz[k])); this.me.progress.start(t.x[k], t.z[k], distance); this.me.laps = Math.floor(distance / t.length); }
  join(view: CarView, name: string, colour: string, slot: number, nature?: string): Racer {
    const g = gridSlot(this.track, slot);
    const progress = new Progress(this.track); this.trip.drive.sim.place(view.sim, g.x, g.z, g.heading); progress.start(g.x, g.z, g.distance);
    const pilot = nature ? new Pilot(view.sim, this.track, NATURES[nature] ?? NATURES.steady, rng(slot * 97 + Math.floor(Math.random() * 1e6)), this.trip.wet) : null; if (pilot) pilot.hold = true;
    const r: Racer = { view, name, colour, progress, pilot, finish: 0, best: 0, lapAt: 0, laps: 0, stuck: 0 }; this.racers.push(r);
    if (view === this.trip.drive.me) { this.me = r; this.limit = speeds(this.track, view.sim.car.spec, this.trip.wet).map((v) => v * 0.94) as Float32Array; }
    return r;
  }
  get total() { return this.laps * this.track.length; }
  get order() { return [...this.racers].sort((a, b) => (a.finish || Infinity) - (b.finish || Infinity) || b.progress.distance - a.progress.distance); }
  start() { this.phase = "race"; for (const r of this.racers) { if (r.pilot) r.pilot.hold = false; r.lapAt = 0; } this.trip.hud.call("Go", "", 1); this.trip.hud.lamps.innerHTML = '<i class="go"></i><i class="go"></i><i class="go"></i>'; sound.play("go"); setTimeout(() => (this.trip.hud.lamps.hidden = true), 900); this.trip.ears.rev = 0; }
  think(dt: number) {
    const { drive, hud } = this.trip, cars = drive.sim.cars;
    if (this.phase === "lamps") {
      const i = this.me.view.sim.input; this.trip.ears.rev = i.throttle * 0.95 || 0.001; Object.assign(i, REST, { handbrake: 1 });
      if (!this.hold) {
        this.wait += dt; const n = Math.min(3, Math.floor(this.wait)); if (n !== this.lamp) { this.lamp = n; hud.lamps.hidden = false; hud.lamps.innerHTML = [1, 2, 3].map((k) => `<i class="${k <= n ? "red" : ""}"></i>`).join(""); if (n) sound.play("lamp"); }
        if (this.wait > this.go) this.start();
      }
    } else this.time = this.clock ? this.clock() : this.time + dt;
    for (const r of this.racers) {
      r.pilot?.think(dt, cars); const p = r.view.sim.body.position; if (this.phase === "lamps") continue;
      r.progress.update(p[0], p[2]);
      const lap = Math.floor(r.progress.distance / this.track.length);
      if (r.away) { r.laps = Math.max(0, lap); continue; }
      if (lap > r.laps && !r.finish) {
        const t = this.time - r.lapAt; r.lapAt = this.time; r.laps = lap; r.best = r.best ? Math.min(r.best, t) : t;
        if (lap >= this.laps) { r.finish = this.time; if (r === this.me) this.done(); } else if (r === this.me) { hud.call(lap === this.laps - 1 ? "Last lap" : `Lap ${lap + 1}`, clock(t)); sound.play("bell"); this.trip.lastLap = lap === this.laps - 1; }
      }
      if (r.pilot) this.help(r, dt);
    }
    if (this.phase === "over") { this.late += dt; const c = this.me.view.sim.input; if (this.late > 0.6) { c.throttle = Math.min(c.throttle, 0.3); } }
  }
  /** Puts drivers back who lie on the roof or have not moved for a long time. */
  private help(r: Racer, dt: number) {
    const s = r.view.sim, [x, , z] = s.body.rotation, up = 1 - 2 * (x * x + z * z), v = Math.hypot(s.body.velocity[0], s.body.velocity[2]); r.stuck = up < 0.35 || v < 0.7 || r.progress.lost ? r.stuck + dt : 0;
    if (r.stuck > 5) { r.stuck = 0; this.put(s, r.progress.k); }
  }
  private put(s: SimCar, k: number) { const t = this.track, a = (Math.max(0, k) + t.count) % t.count, clear = this.racers.every((o) => o.view.sim === s || Math.hypot(o.view.sim.body.position[0] - t.x[a], o.view.sim.body.position[2] - t.z[a]) > 6), j = clear ? a : (a - 3 + t.count) % t.count; this.trip.drive.sim.place(s, t.x[j], t.z[j], Math.atan2(t.dx[j], t.dz[j])); }
  reset() { if (this.phase !== "race") return; this.put(this.me.view.sim, this.me.progress.k); this.lost = 0; this.trip.drive.camera.snap(); }
  private done() {
    this.phase = "over"; const place = this.order.indexOf(this.me) + 1; this.trip.hud.call(place === 1 ? "First!" : nth(place), clock(this.me.finish), 3); sound.play(place <= 3 ? "good" : "bell"); if (place === 1) sound.play("horn", 0.5); this.onhome(this.me.finish);
    setTimeout(() => this.end(this.result(place)), 2600);
  }
  result(place: number): RaceResult { const me = this.me; return { place, time: me.finish, best: me.best, table: this.order.map((r) => ({ name: r.name, me: r === me, time: r.finish || (r.out ? 0 : Math.max(this.time, me.finish) * (this.total / Math.max(1, r.progress.distance))) })) }; }
  marks(): Mark[] { return this.racers.filter((r) => r !== this.me && !r.out).map((r) => ({ x: r.view.position.x, z: r.view.position.z, heading: headingOf(r.view.sim.body), kind: "car" as const, colour: r.colour })); }
  frame(dt: number) {
    const { hud, drive } = this.trip, me = this.me, s = me.view.sim, list = this.order, place = list.indexOf(me) + 1, b = s.body, v = Math.hypot(b.velocity[0], b.velocity[2]);
    if (this.phase === "race") {
      const k = Math.max(0, me.progress.k), along = b.velocity[0] * this.track.dx[k] + b.velocity[2] * this.track.dz[k];
      this.wrong = along < -4 ? this.wrong + dt : 0; if (this.wrong > 1.2) { hud.call("Wrong way", "", 0.5); }
      this.lost = me.progress.lost ? this.lost + dt : 0; if (this.lost > 2.5 && !this.wrong) hud.call("Off the course", drive.input.device === "touch" ? "The round arrow puts you back" : "R puts you back", 0.5);
    }
    this.signs.update(me.progress.k, v, this.limit);
    const lap = Math.min(this.laps, Math.max(1, me.laps + 1));
    hud.slip(`<div class="pos"><b>${place}</b> of ${list.length}</div>${this.laps > 1 ? `Lap ${lap} of ${this.laps}` : `${Math.max(0, Math.round((this.total - me.progress.distance) / 100) / 10).toFixed(1)} km to go`}<br>${clock(this.phase === "over" ? me.finish : this.time).slice(0, -1)}<ol>${list.slice(0, 6).map((r) => `<li class="${r === me ? "me" : ""}"><i style="background:${r.colour}"></i>${esc(r.name)}</li>`).join("")}</ol>`);
  }
  dispose() { this.trip.world.scene.remove(this.signs.group); this.signs.dispose(); this.trip.lastLap = false; }
}

export interface DragResult { won: boolean; time: number; reaction: number; speed: number; early: boolean; other: number; otherName: string }
/** 402 metres, two cars, one set of lamps. */
export class Drag implements Mode {
  private phase: "warm" | "stage" | "run" | "over" = "warm"; private t = 0; private lamp = 0; private go = 0; private reaction = 0; private from: [number, number, number][] = []; private mine = 0; private theirs = 0; private early = false; private trap = 0; private pilot: Pilot; private traction: boolean; private light = 0.2 + Math.random() * 0.25;
  trip: Trip; track: Track; other: CarView; name: string; private end: (r: DragResult) => void;
  constructor(trip: Trip, track: Track, other: CarView, name: string, nature: string, end: (r: DragResult) => void) {
    this.trip = trip; this.track = track; this.other = other; this.name = name; this.end = end; const t = track, h = Math.atan2(t.dx[0], t.dz[0]);
    for (const [v, side] of [[trip.drive.me, -3.4], [other, 3.4]] as const) { const x = t.x[4] + t.dz[4] * side, z = t.z[4] - t.dx[4] * side; trip.drive.sim.place(v.sim, x, z, h); this.from.push([x, z, h]); }
    this.pilot = new Pilot(other.sim, track, { ...(NATURES[nature] ?? NATURES.steady), slips: 0 }, rng(5), trip.wet); this.pilot.lane = 3.4; this.pilot.hold = true; this.light *= nature === "master" ? 0.6 : nature === "nervous" ? 1.5 : 1;
    this.traction = trip.drive.me.sim.help.traction; trip.drive.me.sim.help.traction = false; this.slick(true); trip.hud.call("Warm the tyres", "Hold the gas. Let go when the needle is in the green", 5);
  }
  private dry: Spec[] = [];
  /** Water on the ground lets the wheels spin while the car stands. */
  private slick(on: boolean) { [this.trip.drive.me, this.other].forEach((v, k) => { if (on) { this.dry[k] = v.sim.car.spec; v.sim.car.spec = { ...v.sim.car.spec, grip: v.sim.car.spec.grip.map((g) => g * 0.34) as [number, number] }; } else if (this.dry[k]) v.sim.car.spec = this.dry[k]; }); if (!on) this.dry = []; }
  private pin(v: CarView, n: number) { const b = v.sim, [x, z] = this.from[n], y = b.body.position[1]; b.rigid.setTranslation({ x, y, z }, true); const w = b.rigid.linvel(); b.rigid.setLinvel({ x: 0, y: w.y, z: 0 }, true); b.rigid.setAngvel({ x: 0, y: 0, z: 0 }, true); }
  private gone(v: CarView, n: number) { const [x, z] = this.from[n], t = this.track; return (v.sim.body.position[0] - x) * t.dx[0] + (v.sim.body.position[2] - z) * t.dz[0]; }
  private heat() { const s = this.trip.drive.me.sim, w = s.car.wheels, d = s.car.spec.drive; return d === "front" ? (w[0].heat + w[1].heat) / 2 : (w[2].heat + w[3].heat) / 2; }
  think(dt: number) {
    const { drive, hud } = this.trip, me = drive.me, i = me.sim.input; this.t += dt; this.pilot.think(dt, []);
    if (this.phase === "warm") {
      i.handbrake = 0; i.brake = 0; i.steer = 0; this.pin(me, 0); this.pin(this.other, 1); this.other.sim.input.handbrake = 0; this.other.sim.input.brake = 0; this.other.sim.input.throttle = this.t > 1 && this.t < 3.4 ? 0.9 : 0;
      if (this.t > 8) { this.phase = "stage"; this.t = 0; me.sim.help.traction = this.traction; this.slick(false); hud.meter.hidden = true; hud.call("Wait for green", "", 1.5); for (const [n, v] of [me, this.other].entries()) drive.sim.place(v.sim, ...this.from[n]); }
      return;
    }
    if (this.phase === "stage") {
      const n = Math.max(0, Math.min(3, Math.floor((this.t - 1.4) / 0.5))); if (n !== this.lamp) { this.lamp = n; hud.lamps.hidden = false; hud.lamps.innerHTML = [1, 2, 3].map((k) => `<i class="${k <= n ? "amber" : ""}"></i>`).join("") + "<i></i>"; sound.play("lamp"); }
      if (this.gone(me, 0) > 0.35 && !this.early) { this.early = true; hud.lamps.innerHTML = '<i class="red"></i>'.repeat(4); hud.call("Too early", "The lamp was not green yet", 2.5); sound.play("bad"); this.phase = "over"; setTimeout(() => this.finish(), 2300); return; }
      if (this.t > 3.4 + (this.go ||= Math.random() * 0.25)) { this.phase = "run"; this.t = 0; hud.lamps.innerHTML = '<i class="go"></i>'.repeat(4); sound.play("go"); setTimeout(() => (hud.lamps.hidden = true), 1200); }
      return;
    }
    if (this.phase === "run" || this.phase === "over") {
      if (this.t > this.light) this.pilot.hold = false; const a = this.gone(me, 0), b = this.gone(this.other, 1); if (!this.reaction && a > 0.3) this.reaction = this.t;
      if (!this.theirs && b >= 402) this.theirs = this.t;
      if (!this.mine && a >= 402) { this.mine = this.t; this.trap = Math.hypot(me.sim.body.velocity[0], me.sim.body.velocity[2]); this.phase = "over"; const won = !this.theirs; hud.call(won ? "Yours" : "So close", `${this.mine.toFixed(2)} s`, 3); sound.play(won ? "good" : "bell"); setTimeout(() => this.finish(), 2600); }
      if (this.gone(me, 0) > 470) { i.throttle = 0; i.brake = 1; } if (b > 430) { this.other.sim.input.throttle = 0; this.other.sim.input.brake = 1; }
      if (this.phase === "run" && this.t > 60) { this.phase = "over"; this.finish(); }
    }
  }
  private finish() { const o = this.theirs || (this.mine ? this.mine + (402 - this.gone(this.other, 1)) / 40 : 0); this.end({ won: !this.early && !!this.mine && (!this.theirs || this.mine < this.theirs), time: this.mine, reaction: this.reaction, speed: this.trap, early: this.early, other: o, otherName: this.name }); }
  frame() {
    const { hud } = this.trip, s = this.trip.drive.me.sim; if (this.phase === "warm") { hud.gauge("Tyres", (this.heat() - 30) / 110, [0.33, 0.62]); hud.slip(`Tyre heat<div class="pos"><b>${Math.round(this.heat())}</b> degrees</div>best from 66 to 98`); }
    else hud.slip(`Against ${esc(this.name)}<div class="pos"><b>${Math.max(0, Math.round(402 - this.gone(this.trip.drive.me, 0)))}</b> m</div>${this.t && this.phase !== "stage" ? (this.mine || this.t).toFixed(2) : "0.00"} s${s.help.autoGears ? "" : "<br>Change up before the red"}`);
  }
  marks(): Mark[] { return [{ x: this.other.position.x, z: this.other.position.z, heading: headingOf(this.other.sim.body), kind: "car" }]; }
  reset() {}
  dispose() { this.slick(false); this.trip.drive.me.sim.help.traction = this.traction; }
}

/** Points for driving sideways: angle, speed, and how close to the edge. */
export class DriftScore {
  bank = 0; chain = 0; long = 0; private rest = 0; best = 0; angle = 0; sum = { deg: 0, t: 0 };
  get times() { return Math.min(5, 1 + Math.floor(this.long / 2.2)); }
  tick(dt: number, car: SimCar, edge: number, on: boolean): "" | "bank" | "lost" {
    const b = car.body, h = headingOf(b), v = Math.hypot(b.velocity[0], b.velocity[2]), a = v > 3 ? Math.abs(Math.atan2(Math.sin(Math.atan2(b.velocity[0], b.velocity[2]) - h), Math.cos(Math.atan2(b.velocity[0], b.velocity[2]) - h))) * 57.3 : 0; this.angle = a;
    if (a > 110 && this.chain) { this.drop(); return "lost"; }
    if (v > 5.5 && a > 13 && a <= 110 && on) { this.rest = 0; this.long += dt; this.sum.deg += a * dt; this.sum.t += dt; this.chain += dt * Math.min(60, a) * v * 0.15 * (1 + 0.7 * Math.max(0, edge - 0.35)) * this.times; return ""; }
    if (!this.chain) return ""; this.rest += dt; if (this.rest < 1.1) return "";
    this.best = Math.max(this.best, this.chain); this.bank += this.chain; this.chain = this.long = this.rest = 0; return "bank";
  }
  drop() { this.chain = this.long = this.rest = 0; }
  flush() { this.bank += this.chain; this.best = Math.max(this.best, this.chain); this.drop(); }
}
export interface DriftResult { points: number; best: number; angle: number }
export class DriftShow implements Mode {
  score = new DriftScore(); left = 75; private going = false; private place: Progress; private done = false; private signs: Signs; private half: number;
  trip: Trip; track: Track; private marksAt: [number, number, number]; private end: (r: DriftResult) => void;
  constructor(trip: Trip, track: Track, half: number, marks: [number, number, number], end: (r: DriftResult) => void) {
    this.trip = trip; this.track = track; this.half = half; this.marksAt = marks; this.end = end; const t = track; trip.drive.sim.place(trip.drive.me.sim, t.x[0], t.z[0], Math.atan2(t.dx[0], t.dz[0])); this.place = new Progress(t, 5); this.place.start(t.x[0], t.z[0], 0);
    this.signs = new Signs(trip.land, track, false); trip.world.scene.add(this.signs.group); trip.hud.call("Go sideways", "Handbrake into the bend, then gas. The clock starts when you do", 4.5);
    trip.drive.onHit.push((h) => { if (h.car === trip.drive.me.sim && h.power > 0.8 && this.score.chain > 0) { this.score.drop(); trip.hud.call("Lost it", "", 1); sound.play("bad"); } });
  }
  think(dt: number) {
    const s = this.trip.drive.me.sim, p = s.body.position; if (this.done) return; if (!this.going) { this.going = Math.hypot(s.body.velocity[0], s.body.velocity[2]) > 3; return; }
    this.left -= dt; this.place.update(p[0], p[2]); const got = this.score.tick(dt, s, Math.min(1, Math.abs(this.place.off) / this.half), !this.place.lost), h = this.trip.hud;
    if (got === "bank" && this.score.bank) { sound.play("coin"); h.call(`+${Math.round(this.score.bank - this.was).toLocaleString("en-GB")}`, "", 1.1); this.was = this.score.bank; } else if (got === "lost") { h.call("Spun round", "", 1); sound.play("bad"); }
    if (this.left <= 0) { this.done = true; this.score.flush(); h.call("Time", `${Math.round(this.score.bank).toLocaleString("en-GB")} points`, 3); sound.play("bell"); setTimeout(() => this.end({ points: this.score.bank, best: this.score.best, angle: this.score.sum.t ? this.score.sum.deg / this.score.sum.t : 0 }), 2200); }
  }
  private was = 0;
  frame() { const s = this.score, h = this.trip.hud, t = s.bank + s.chain, next = [...this.marksAt].reverse().find((m) => m > t); h.slip(`${Math.max(0, this.left).toFixed(1)} s<div class="pos"><b>${Math.round(t).toLocaleString("en-GB")}</b></div>${next ? `${["gold", "silver", "bronze"][this.marksAt.indexOf(next)]} at ${next.toLocaleString("en-GB")}` : "gold"}`); if (s.chain > 5) h.gauge(`${Math.round(s.angle)}°  ×${s.times}`, s.angle / 90, [0.2, 0.7]); else h.meter.hidden = true; }
  marks(): Mark[] { return []; }
  reset() { this.score.drop(); const t = this.track, k = Math.max(0, this.place.k); this.trip.drive.sim.place(this.trip.drive.me.sim, t.x[k], t.z[k], Math.atan2(t.dx[k], t.dz[k])); this.trip.drive.camera.snap(); }
  dispose() { this.trip.world.scene.remove(this.signs.group); this.signs.dispose(); }
}
