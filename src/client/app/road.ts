import * as THREE from "three";
import { groundOf, heightAt, type Land } from "../../shared/world/land.ts";
import { rampMesh, rampsOn, withRamps } from "../../shared/world/ramps.ts";
import { KIND, starsFor, UNIT, type Feat } from "../../shared/game/feats.ts";
import { Chain } from "../../shared/game/skills.ts";
import type { Said } from "../../shared/game/watchfeats.ts";
import { CIRCUITS, DRAG, DRIFTS, PLACES, type P } from "../../shared/world/layout.ts";
import { lengthOf, nearestRoad, route } from "../../shared/world/route.ts";
import { buildTrack, locate, pathTrack } from "../../shared/race/track.ts";
import { NATURES, Pilot } from "../../shared/race/pilot.ts";
import { BODIES } from "../../shared/bodies.ts";
import { rideOf, rivalCar } from "../../shared/game/field.ts";
import { fieldOf, weatherAt, type EventPlan, type Opponent, type Weather } from "../../shared/game/events.ts";
import { GULLS, HIDEOUTS, perk, room, starsOf, STOPS, type Job, type News } from "../../shared/game/career.ts";
import { nameOf, type Car } from "../../shared/game/cars.ts";
import { part } from "../../shared/parts.ts";
import { figuresOf, sentence, type Figures } from "../../shared/game/figures.ts";
import { RIVALS, type Rival } from "../../shared/game/story.ts";
import { rng } from "../../shared/world/town.ts";
import { headingOf, REST } from "../../shared/sim.ts";
import { gates } from "../../shared/online/gates.ts";
import { hash } from "../../shared/game/random.ts";
import { planOf, sound } from "../audio/sound.ts";
import { dentCar } from "../car.ts";
import { Drive, lookFor } from "../drive/drive.ts";
import type { CarView } from "../drive/carview.ts";
import { Damage } from "../drive/damage.ts";
import { Ears } from "../drive/ears.ts";
import { Friends } from "../drive/friends.ts";
import type { Line } from "../net/line.ts";
import { LOAN, SEATS, type RaceView } from "../../shared/online/talk.ts";
import { Challenges, say as tellFeat } from "../drive/challenges.ts";
import { Rewind } from "../drive/rewind.ts";
import { featSheet } from "../ui/feats.ts";
import { clock, Hud, mapSheet } from "../drive/hud.ts";
import { Input, KEYS } from "../drive/input.ts";
import type { Mark } from "../drive/map.ts";
import { Drag, DriftShow, LapRace, nth, type Mode } from "../drive/modes.ts";
import { beacon } from "../drive/signs.ts";
import { Towed } from "../drive/towed.ts";
import { Rain, setWeather } from "../scene/weather.ts";
import { WorldView } from "../scene/world.ts";
import type { Stage } from "../stage.ts";
import { add, calm, h, note, pounds, sheet, sheetOpen, stamp, topSheet } from "../ui/dom.ts";
import { runGraph } from "../ui/book.ts";
import { keyName, settingsSheet } from "../ui/settings.ts";
import type { Settings, Store } from "./store.ts";

export type Plan = { kind: "free"; car: string; at?: [number, number, number] } | { kind: "test"; car: string } | { kind: "race"; event: EventPlan; car: string } | { kind: "duel"; rival: Rival; car: string; stake: "money" | "car" } | { kind: "job"; id: string } | { kind: "finale" } | { kind: "room"; no: number };
export interface Done { news: News[]; next?: Plan }
/** Remembers a running duel, so that closing the page is not a way out of a lost bet. */
export const DUEL = "second-owner/duel";
export class Refused extends Error { refused = true; }

let world: WorldView | null = null, coming: Promise<WorldView> | null = null, input: Input | null = null;
const island = (stage: Stage) => (coming ??= WorldView.load(stage.quality).then((w) => (world = w)).catch((e) => { coming = null; throw e; }));
/** Builds the island while the player still has oily hands, so that the gate opens quickly. */
export async function prepare(stage: Stage) {
  const w = await island(stage), c = new THREE.PerspectiveCamera(60, 1.6, 0.1, 4000); c.position.set(0, 6, -540); c.lookAt(40, 3, -540); c.updateMatrixWorld(); w.update(c, c.position, 0);
  await stage.renderer.compileAsync(w.scene, c).catch(() => undefined);
}

export class Trip {
  drive!: Drive; world!: WorldView; hud!: Hud; ears!: Ears; damage!: Damage; mode!: Mode; store: Store; stage: Stage; land!: Land; weather!: Weather; wet = 0; lastLap = false;
  private car: Car | null = null; private rain!: Rain; private lampsOn = 0; private way: P[] | null = null; private flag: THREE.Group | null = null; private props: THREE.Object3D[] = []; private time = 0; private ended = false; private resolve!: (d: Done) => void; private promise = new Promise<Done>((r) => (this.resolve = r)); private last: [number, number] = [0, 0]; private hits = 0; private slow = 0; private traffic: { p: Pilot; v: CarView }[] = []; private towed: Towed | null = null;
  chain: Chain | null = null; rewind: Rewind | null = null; feats: Challenges | null = null; private blow = 0; private best = 99; private glass: [number, number, number] | null = null;
  plan: Plan; news: News[] = []; line: Line | null; friends: Friends | null = null; private deaf: () => void = () => undefined;

  private constructor(plan: Plan, o: { stage: Stage; store: Store; line: Line | null }) { this.line = o.line; this.plan = plan; this.stage = o.stage; this.store = o.store; }

  static async start(plan: Plan, o: { stage: Stage; store: Store; line: Line | null; say: (t: string) => void }): Promise<Trip> {
    const t = new Trip(plan, o), s = o.store.state, mark = (n: string) => performance.mark(`road:${n}`); mark("start");
    const line = o.line?.view ? o.line : null, race = plan.kind === "room" ? line?.view?.race : null, runner = race?.runners.find((x) => x.id === line!.view!.me); if (plan.kind === "room" && (!race || race.no !== plan.no || !runner?.car)) throw new Refused("That race is over.");
    const own = (id: string) => { const c = id === LOAN ? line?.me?.car : o.store.car(id); if (!c) throw new Refused("That car is not here."); return c; };
    // What can be refused is refused before anything is loaded.
    if (plan.kind === "race" && !s.entered) { const r = o.store.do({ t: "enter", event: plan.event.id, car: plan.car }); if (!r.ok) throw new Refused(r.why); }
    const job = plan.kind === "job" ? s.jobs.find((x) => x.id === plan.id) : undefined; if (plan.kind === "job" && !job) throw new Refused("Somebody else did it.");
    if (!world) o.say("Down to the harbour"); await island(o.stage);
    mark("world"); const w = (t.world = world!), day = s.day, late = !!race?.sky.night || plan.kind === "finale" || (plan.kind === "duel" && plan.rival.night) || (plan.kind === "race" && plan.event.night); t.land = w.built.land;
    t.weather = plan.kind === "finale" ? { sky: "rain", wet: 0.45, night: true, words: "Rain, as it was then" } : race ? race.sky : line && plan.kind === "free" ? weatherAt(hash(line.code, Math.floor(line.now / 1.2e6)) % 300, 14) : weatherAt(day, late ? 21 : s.hour); t.wet = t.weather.wet;
    o.say(t.weather.words); t.lampsOn = await setWeather(w, t.weather, late ? 21 : line && (race || plan.kind === "free") ? 14 : s.hour);
    t.drive = await Drive.create(o.stage, w, (input ??= new Input())); input.clear(); t.drive.lights = t.lampsOn;
    t.rain = new Rain(o.stage.quality.level === "low" ? 1500 : o.stage.quality.level === "medium" ? 3600 : 6000); t.rain.amount = t.weather.sky === "rain" ? 0.35 + t.wet * 0.65 : 0; w.scene.add(t.rain.mesh);
    t.drive.effects.light = new THREE.Color(...(t.weather.night ? [0.16, 0.18, 0.24] : t.lampsOn > 0.5 ? [0.62, 0.55, 0.5] : [0.82, 0.82, 0.82]) as [number, number, number]);

    mark("sky");
    // ---- the car ----
    t.car = plan.kind === "job" ? null : plan.kind === "room" ? o.store.car(runner!.car!.id) ?? runner!.car : plan.kind === "finale" ? s.cars.find((c) => c.special === "wren") ?? null : own(plan.car);
    const spawn = plan.kind === "free" && plan.at ? plan.at : ([PLACES.spawn.x, PLACES.spawn.z, PLACES.spawn.heading] as [number, number, number]);
    let me: CarView;
    if (t.car) { me = await t.drive.add(lookFor(t.car), ...spawn, true); t.ears = new Ears(t.drive); t.ears.voice(me, planOf(t.car)); }
    else {
      const body = job!.body, c = rivalCar({ name: `owner ${job!.id}`, body, tune: 0, colour: ["#1f4a3a", "#e6dcc2", "#2f5d8a", "#a3271f"][job!.to % 4] }, "D", day), look = lookFor(c); if (job!.kind === "tow") { look.spec = { ...look.spec!, mass: look.spec!.mass + 420, coat: undefined } as typeof look.spec; }
      me = await t.drive.add(look, ...spawn, true); t.ears = new Ears(t.drive); t.ears.voice(me, planOf(c));
    }
    mark("mine"); t.damage = new Damage(me.sim, o.store.settings.light); t.damage.onBreak = (x) => { if (x === "glass") { sound.play("glass"); const m = me.model.materials.glassFront as THREE.MeshPhysicalMaterial; t.glass ??= [m.roughness, m.opacity, m.color.getHex()]; m.roughness = 0.4; m.opacity = Math.max(m.opacity, 0.46); m.color.set(0x7d8787); } else { me.lampsLeft = Math.max(0.25, me.lampsLeft - 0.4); sound.play("glass", 0.6); } };
    if (t.car && t.car.parts.lamps.c < 15) me.lampsLeft = 0.35;
    t.drive.onHit.push((x) => t.hit(x));
    t.hud = new Hud(t.land, t.drive, o.store.settings, { pause: () => t.pause(), camera: () => t.nextCamera(), reset: () => t.reset(), map: () => t.map(), rewind: () => t.turnBack() }); document.querySelector("#ui")!.append(t.hud.root);
    t.settings();
    if (line && (plan.kind === "free" || plan.kind === "room")) t.friends = new Friends(line, t.drive, t.ears, plan.kind === "free" ? "free" : "race");
    o.say("Turning the key"); await t.prepare(job, o.say); t.stunts();
    mark("others");
    t.drive.think.push((dt) => { t.mode.think(dt); t.watch(dt); for (const x of t.traffic) x.p.think(dt, t.drive.sim.cars); });
    for (let k = 0; k < 40; k++) t.drive.sim.step();
    t.last = [me.sim.body.position[0], me.sim.body.position[2]]; t.drive.camera.snap(); sound.inside(0); addEventListener("keydown", t.key);
    // Compile everything once behind the curtain, so that the first corner does not stutter.
    t.drive.show(0.001, false); await o.stage.renderer.compileAsync(w.scene, t.drive.camera.camera).catch(() => undefined); t.drive.show(0.001); mark("compiled");
    return t;
  }

  // ---- the kinds of trip ----
  private async prepare(job: Job | undefined, say: (t: string) => void) {
    const p = this.plan, s = this.store.state;
    if (p.kind === "room") await this.startRoom(say);
    else if (p.kind === "race" && p.event.kind === "lap") {
      const e = p.event, race = new LapRace(this, buildTrack(this.land, e.place), e.laps, (r) => this.raceOver(e, r.place, r.time, 0, () => add(h("div"), table(r.table), r.best ? h("p", { class: "quiet" }, `Best lap ${clock(r.best)}`) : null))); this.mode = race;
      const list = fieldOf(e, s.day); say("Meeting the others");
      // In the lowest class nobody has to start at the very back.
      const mine = e.grade === "D" ? Math.floor(list.length / 2) : list.length; for (const [k, o] of list.entries()) race.join(await this.other(o, e.grade), o.name, o.colour, k >= mine ? k + 1 : k, o.nature);
      race.join(this.drive.me, s.name, this.car!.coat.colour, mine);
    } else if (p.kind === "race" && p.event.kind === "drift") {
      const e = p.event, g = DRIFTS.find((x) => x.id === e.place)!; this.mode = new DriftShow(this, pathTrack(this.land, g.id, g.name, g.points, g.half, true, 1, 1), g.half, e.marks!, (r) => this.raceOver(e, 1, 75, r.points, () => h("table", null, line("Best run", `${Math.round(r.best).toLocaleString("en-GB")}`), line("Mean angle", `${Math.round(r.angle)}°`))));
    } else if (p.kind === "race") {
      const e = p.event, o = fieldOf(e, s.day)[0], v = await this.other(o, e.grade); this.mode = new Drag(this, pathTrack(this.land, "strip", "The strip", [DRAG.from, DRAG.to], 9, false), v, o.name, o.nature, (r) => this.raceOver(e, r.won ? 1 : 2, r.time, 0, () => h("table", null, line("You", r.time ? `${r.time.toFixed(2)} s` : "too early"), line(r.otherName, `${r.other.toFixed(2)} s`), r.time ? line("You saw green after", `${r.reaction.toFixed(2)} s`) : null, r.time ? line("At the line", this.speed(r.speed)) : null), r.won));
    } else if (p.kind === "duel" || p.kind === "finale") {
      const r = p.kind === "duel" ? p.rival : RIVALS.find((x) => x.id === "silas")!, laps = p.kind === "duel" ? r.laps : 1;
      if (p.kind === "duel") localStorage.setItem(DUEL, JSON.stringify({ rival: r.id, car: p.car, stake: p.stake }));
      const race = new LapRace(this, buildTrack(this.land, p.kind === "duel" ? r.circuit : "tour"), laps, (x) => (p.kind === "duel" ? this.duelOver(r, p.stake, x.place === 1, x.time) : this.finaleOver(x.place === 1, x.time))); this.mode = race;
      race.join(await this.other({ name: r.name, body: r.body, nature: r.nature, tune: r.tune, colour: r.colour }, "A"), r.short, r.colour, 0, r.nature); race.join(this.drive.me, s.name, this.car!.coat.colour, 1);
    } else if (p.kind === "job") await this.startJob(job!);
    else if (p.kind === "test") this.startTest();
    else await this.startFree();
  }
  private async other(o: Opponent, grade: "D" | "C" | "B" | "A"): Promise<CarView> {
    const c = rivalCar(o, grade, this.store.state.day, this.wet > 0.4 ? "tyres-rain" : o.body && this.plan.kind === "race" && this.plan.event.place === "quarry" ? "tyres-gravel" : ""), v = await this.drive.add({ ...lookFor(c), spec: rideOf(c).spec }, 400, -580, 0); this.ears.voice(v, planOf(c)); return v;
  }

  /** A race against friends. The room has the clock and says who won; everybody drives their own car. */
  private async startRoom(say: (t: string) => void) {
    const line = this.line!, c = line.view!.race!, me = line.view!.me, race = new LapRace(this, buildTrack(this.land, c.circuit), c.laps, () => undefined), g = gates[c.circuit], f = this.friends!; this.mode = race; race.hold = true; race.clock = () => Math.max(0, (line.now - c.startAt) / 1000); let sent = false, over = false, last = -1, went = false, mine: number | null = null;
    say("Meeting the others"); for (const [k, x] of c.runners.entries()) { const m = line.view!.members.find((q) => q.id === x.id); if (x.id === me) race.join(this.drive.me, this.store.state.name, SEATS[line.me!.seat], k); else if (m && x.car && !x.out) { const r = race.join(await f.add(m, x.car, 400, -580, 0), m.name, SEATS[m.seat], k); r.away = true; (r as { id?: string }).id = x.id; } }
    const home = () => { if (mine === null || sent) return; sent = line.say({ t: "done", time: mine, harm: this.harm() }); }; race.onhome = (t) => { mine = t; home(); this.tableFor(c.no); };
    const look = () => {
      const now = line.view?.race; if (!now || now.no !== c.no) { if (!line.code && !over && !this.ended) { over = true; this.result("The room is gone", "HOME", () => h("p", null, "The line to the others broke for too long. If there was a bet, the room settles it without you; the letters will tell.")); } return; }
      Object.assign(c, { startAt: now.startAt, phase: now.phase, until: now.until }); for (const r of race.racers) { const x = now.runners.find((q) => q.id === (r as { id?: string }).id); if (x) { if (x.time && !r.finish) { r.finish = x.time; this.hud.call(`${r.name} is home`, clock(x.time), 2); } r.out = !!x.out; r.view.model.root.visible = r.view.contact.visible = !x.out; } }
      const x = now.runners.find((q) => q.id === me); if (x?.time) sent = true; else if (mine !== null && now.phase === "go" && !x?.out) { sent = false; home(); }
      if ((now.phase === "over" || x?.out) && !over) { over = true; this.tableFor(c.no); }
    };
    this.deaf = line.on((m) => { if (m.t !== "say" && m.t !== "card") look(); }); const r0 = c.runners.find((x) => x.id === me)!; if (c.phase === "go" && line.now > c.startAt && r0.gate) race.resume((r0.gate / g.at.length) * g.length);
    line.say({ t: "loaded" }); this.hud.call("At the line", "Waiting for the others", 60);
    const think = race.think.bind(race); race.think = (dt) => {
      if (race.phase === "lamps" && c.phase === "go") { const left = (c.startAt - line.now) / 1000, n = left > 3 ? 0 : Math.min(3, 3 - Math.floor(left)); if (!went) { went = true; this.hud.hush(); } if (n !== last && left > 0) { last = n; this.hud.lamps.hidden = false; this.hud.lamps.innerHTML = [1, 2, 3].map((k) => `<i class="${k <= n ? "red" : ""}"></i>`).join(""); if (n) sound.play("lamp"); } if (left <= 0) race.start(); }
      think(dt);
      // Somebody who was far away for a moment is found again with the help of the points the server has counted.
      for (const r of race.racers) if (r.away && r.progress.lost && !r.out) { const x = line.view?.race?.runners.find((q) => q.id === (r as { id?: string }).id), q = r.view.sim.body.position, l = locate(race.track, q[0], q[2]), long = race.track.length; if (x && Math.hypot(q[0] - race.track.x[l.k], q[2] - race.track.z[l.k]) < 14) r.progress.start(q[0], q[2], l.s + Math.round(((x.gate / g.at.length) * long - l.s) / long) * long); }
      const w = race.phase === "race" ? (c.until - line.now) / 1000 : 99; if (w < 30 && w > 0) this.hud.gauge(`${Math.ceil(w)} s until the book closes`, w / 30);
    }; look();
  }
  /** The paper after a race between friends. It fills while the others come home. */
  private tableFor(no: number) {
    if (this.ended) return; const line = this.line!, me = line.view?.me ?? ""; let mark = "", closed = false; const got = (c: RaceView) => { const w = c.runners.find((x) => x.id === c.winner), lost = c.runners.filter((x) => x !== w).flatMap((x) => [...x.stake.cars.map(nameOf), ...x.stake.parts.map((p) => part(p.id).name), ...(x.stake.money ? [pounds(x.stake.money)] : [])]); return lost; };
    this.ended = true; sound.play("bell"); this.hud.root.classList.add("still");
    const s = sheet("Between friends", (b) => {
      const c = line.view?.race; if (!c || c.no !== no) { add(b, h("p", null, "The room has moved on."), h("button", { class: "enamel", onclick: () => s.close() }, "To the garage")); return; }
      const done = c.phase === "over", won = c.winner === me, now = done ? (won ? "WON" : c.winner ? "RAN" : "NOBODY") : ""; if (done && !mark) { mark = now; sound.play(won ? "good" : "stamp"); }
      add(b, done && h("div", { class: "stamp", style: "position:absolute;right:34px;top:22px;font-size:30px" }, now), h("table", null, [...c.runners].sort((a, z) => (a.time || 1e9) - (z.time || 1e9) || z.gate - a.gate).map((r, k) => h("tr", { class: r.id === me ? "me" : "" }, h("td", null, `${k + 1}. ${line.name(r.id)}`), h("td", { class: "num" }, r.time ? clock(r.time) : r.out || "still driving")))),
        !done && h("p", { class: "quiet" }, "The others are still out. You can wait here, or go home: the room writes everything down."), c.bet && done && (c.winner ? h("p", { class: "hand" }, won ? `Yours now: ${got(c).join(", ")}.` : `${line.name(c.winner)} takes ${got(c).join(", ")}.`) : h("p", { class: "hand" }, "Nobody came home. Everybody takes their stake back.")),
        done && won && !c.bet && h("p", { class: "hand" }, "The win is in the log book of the car."), h("div", { class: "row" }, h("button", { class: "enamel", onclick: () => s.close() }, "To the garage")));
    }, { onclose: () => { closed = true; stop(); this.leave(); } });
    const stop = line.on((m) => { if (m.t === "view" && !closed) s.draw(); }); s.root.querySelector<HTMLElement>(".enamel")?.focus({ preventScroll: true });
  }
  /** Called by the page when a race of the room begins while somebody is out for a drive. */
  jump(next: Plan) { if (this.ended) return; this.ended = true; this.leave(next); }

  // ---- skills, stars and turning back time ----
  private stunts() {
    const s = this.store.state, k = this.plan.kind, lap = this.mode instanceof LapRace; if (k === "free" || lap) this.chain = new Chain(s.perks ?? []);
    if ((k === "free" && !this.friends) || (lap && k !== "room")) { this.rewind = new Rewind(this.drive, this.damage, k === "free" ? Infinity : perk(s, "tape") ? 5 : 3); if (this.chain) this.rewind.memories.push(this.chain as never); if (this.mode instanceof LapRace) this.rewind.memories.push(this.mode.memory); }
    this.hud.turns(this.rewind ? this.rewind.left : null);
  }
  /** Thirty times a second: what did the car just do? */
  private watch(dt: number) {
    const c = this.chain; if (!c || this.ended) return; const me = this.drive.me.sim, b = me.body, h = headingOf(b), sin = Math.sin(h), cos = Math.cos(h), speed = Math.hypot(b.velocity[0], b.velocity[2]), ahead = b.velocity[0] * sin + b.velocity[2] * cos, across = b.velocity[0] * cos - b.velocity[2] * sin;
    const angle = speed > 3 ? Math.abs(Math.atan2(across, ahead)) * 57.3 : 0, wheels = me.car.wheels.reduce((n, w) => n + (w.onGround ? 1 : 0), 0), upright = 1 - 2 * (b.rotation[0] ** 2 + b.rotation[2] ** 2) > 0.45, mode = this.mode;
    const racing = mode instanceof LapRace; if (racing && mode.phase !== "race") { this.blow = 0; return; }
    const others: { id: number; gap: number; pass: number }[] = []; for (const o of this.drive.sim.cars) { if (o === me) continue; const q = o.body.position, x = q[0] - b.position[0], z = q[2] - b.position[2]; if (x * x + z * z > 400) { others.push({ id: o.id, gap: 99, pass: 0 }); continue; } const side = Math.abs(x * cos - z * sin) - me.sheet.hull[0] - o.sheet.hull[0], long = Math.abs(x * sin + z * cos) - me.sheet.hull[2] - o.sheet.hull[2]; others.push({ id: o.id, gap: long < 0.4 ? side : 99, pass: Math.hypot(b.velocity[0] - o.body.velocity[0], b.velocity[2] - o.body.velocity[2]) }); }
    const news = c.tick(dt, { speed, angle, wheels, upright, yaw: b.spin[1], blow: this.blow, others }); this.blow = 0;
    if (racing) { const place = mode.order.indexOf(mode.me) + 1; if (this.best === 99 || mode.time < 4) this.best = place; else if (place < this.best) { this.best = place; c.add("pass", 220); } }
    for (const n of news) if (n.what === "bank") this.bank(n.points, n.text); else if (n.what === "lost") { this.hud.ended(n.text, n.points, false); sound.play("bad", 0.6); } else if (n.what === "saved") note("That knock did not count. Good nerves."); else sound.play("tape", 0.8);
    if (this.feats) for (const x of this.feats.watch.tick(dt, { x: b.position[0], z: b.position[2], speed, angle, wheels, upright })) this.feat(x);
  }
  private bank(points: number, text: string) {
    if (points < 1) return; const r = this.store.do({ t: "chain", points }); this.hud.ended(text === "×1" ? "Banked" : `Banked ${text}`, points, true); sound.play("coin", 0.7);
    if (r.ok) for (const n of r.news) { sound.play("good"); note(`${n.text}. Spend it under Stars, in the garage or on the map.`, "hand", 6000); }
  }
  private feat(x: Said) {
    const f = x.feat; if (x.at === "begin") { if (f.kind !== "jump") { this.hud.call(f.name, f.kind === "drift" ? "Slide through to the other board" : "Fast to the other board", 1.8); sound.play("lamp", 0.6); } return; }
    if (x.at !== "end") { if (f.kind !== "jump") this.hud.call("Off the stretch", f.name, 1.4); return; }
    const was = this.store.state.feats?.[f.id] ?? 0, had = starsFor(f, was), now = starsFor(f, x.value), next = f.stars[Math.max(now, had)], r = this.store.do({ t: "feat", id: f.id, value: x.value });
    if (f.kind === "trap") sound.play("lamp"); this.hud.call(`${"★".repeat(now)}${"☆".repeat(3 - now)}`, `${tellFeat(f, x.value)}${next ? `, next star at ${Math.round(next).toLocaleString("en-GB")}` : r.ok ? ", your best" : ""}`, 2.6);
    if (now > had) { this.feats?.fresh(f.id); this.chain?.add("star", 400 * now, now - 1); sound.play("good"); if (r.ok) for (const n of r.news) if (n.kind === "money") note(`${n.text}: +${pounds(n.amount ?? 0)}. ${starsOf(this.store.state)} stars.`); else if (n.kind === "find") { sound.play("bell"); note(n.text, "hand", 9000); } } else if (r.ok) this.feats?.fresh(f.id);
  }
  private turnBack() {
    const r = this.rewind; if (!r || this.ended || r.running || sheetOpen()) return; if (this.mode instanceof LapRace && this.mode.phase !== "race") return;
    if (!r.left) { note("No time left to turn back in this race."); return; } if (!r.begin()) return; sound.play("paper"); this.hud.noQuestion(); this.hud.root.classList.add("back"); this.hud.turns(r.left);
  }
  private turned() {
    this.hud.root.classList.remove("back"); this.feats?.watch.drop(); this.drive.input.clear(); this.blow = 0; const p = this.drive.me.sim.body.position; this.last = [p[0], p[2]]; sound.play("lamp", 0.5);
    if (this.glass && !this.damage.harm.glass) { const m = this.drive.me.model.materials.glassFront as THREE.MeshPhysicalMaterial; [m.roughness, m.opacity] = this.glass; m.color.setHex(this.glass[2]); this.glass = null; } if (!this.damage.harm.lamps) this.drive.me.lampsLeft = this.car && this.car.parts.lamps.c < 15 ? 0.35 : 1;
  }

  private async startFree() {
    // The ramps belong to the open road only: no race meets them.
    { const ramps = rampsOn(groundOf(this.land)), sim = this.drive.sim; sim.ground = withRamps(sim.ground, ramps); sim.level = 1; for (const r of ramps) { const m = rampMesh(r); sim.addMesh(m.points, m.index); } this.feats = new Challenges(this.land, ramps, () => this.store.state); this.world.scene.add(this.feats.group); }
    const s = this.store.state, land = this.land, gulls = new Map<string, THREE.Object3D>();
    for (const g of GULLS) if (!s.spots.includes(g.id)) { const m = tinGull(); m.position.set(g.at[0], landY(land, ...g.at) + 1.1, g.at[1]); this.prop(m); gulls.set(g.id, m); }
    // Rivals who know the name stand beside their cars.
    const met: { r: Rival; v: THREE.Object3D; x: number; z: number }[] = [];
    for (const r of RIVALS) if (s.rep >= r.rep) { const at = nearestRoad(land, ...r.spot), side = at.half + 1.9, x = at.x + Math.cos(at.heading) * side, z = at.z - Math.sin(at.heading) * side; const c = rivalCar({ name: r.name, body: r.body, tune: r.tune, colour: r.colour }, "A", 1), v = await this.drive.add(lookFor(c), x, z, at.heading); v.sim.input.handbrake = 1; met.push({ r, v: v.model.root, x, z }); }
    const sheds = HIDEOUTS.filter((x) => !s.spots.includes(x.id)); for (const x of sheds) { const m = sheet3d(BODIES[x.body].hull); m.position.set(x.at[0], landY(land, ...x.at), x.at[1]); m.rotation.y = x.at[0]; this.prop(m); }
    // A little everyday traffic on the coast road, each on their own side.
    if (this.stage.quality.level !== "low") for (let k = 0; k < 4; k++) {
      const ring = land.roads.find((r) => r.id === "ring")!, back = k % 2 === 1, pts: P[] = []; for (let i = 0; i < ring.count; i += 6) pts.push([ring.x[i], ring.z[i]]); if (back) pts.reverse();
      const track = pathTrack(land, `traffic${k}`, "", pts, 1.7, true, 1, 1, true); track.left.fill(4.6); track.right.fill(4.6); const c = rivalCar({ name: `traffic ${k}`, body: (["minnow", "drover", "minnow", "corrin"] as const)[k], tune: 0, colour: ["#86a9b8", "#4b5358", "#d9c27a", "#5c6b3f"][k] }, "D", 1), i = Math.floor(track.count * (0.14 + k * 0.24)), v = await this.drive.add(lookFor(c), track.x[i] - track.dz[i] * 1.9, track.z[i] + track.dx[i] * 1.9, Math.atan2(track.dx[i], track.dz[i])); this.ears.voice(v, planOf(c)); const p = new Pilot(v.sim, track, { ...NATURES.careful, pace: 0.6, slips: 0 }, rng(k + 3), this.wet); p.lane = -1.9; p.cap = 14 + k; this.traffic.push({ p, v });
    }
    let near = "", place = "", since = 0;
    if (s.count.km < 1) setTimeout(() => this.hud.call("Your car. Your road.", this.drive.input.device === "touch" ? "Thumb left to steer, pedals right" : "W or ↑ to go, C for the camera", 5), 400);
    this.mode = {
      marks: () => [...this.feats!.marks(this.drive.me.position.x, this.drive.me.position.z, 260), { x: 0, z: -520, kind: "home" }, ...[...(this.friends?.list.values() ?? [])].filter((f) => f.past.length).map((f) => ({ x: f.view.position.x, z: f.view.position.z, heading: headingOf(f.view.sim.body), kind: "car" as const, colour: SEATS[f.m.seat] })), ...met.map((m) => ({ x: m.x, z: m.z, kind: "rival" as const, colour: m.r.colour })), ...sheds.filter((x) => !this.store.state.spots.includes(x.id) && Math.hypot(x.at[0] - this.drive.me.position.x, x.at[1] - this.drive.me.position.z) < 330).map((x) => ({ x: x.at[0], z: x.at[1], kind: "find" as const })), ...this.gulls().filter((g) => Math.hypot(g.x - this.drive.me.position.x, g.z - this.drive.me.position.z) < 300)],
      think: () => undefined,
      frame: (dt) => {
        const p = this.drive.me.position, v = Math.hypot(...this.drive.me.sim.body.velocity), st = this.store.state;
        for (const [id, m] of gulls) { m.rotation.y += dt * 1.2; if (Math.hypot(m.position.x - p.x, m.position.z - p.z) < 3.4) { m.removeFromParent(); gulls.delete(id); const r = this.store.do({ t: "gull", id }); if (r.ok) { this.chain?.add("gull", 300); sound.play("coin"); for (const n of r.news) if (n.kind === "stamp") stamp(n.text); else note(`${n.text}: +${pounds(n.amount ?? 0)}`); } } }
        since += dt; if (since > 0.6) { since = 0; const r = nearestName(land, p.x, p.z); if (r && r !== place) { place = r; } }
        const shed = sheds.find((x) => !st.spots.includes(x.id) && Math.hypot(x.at[0] - p.x, x.at[1] - p.z) < 11), who = met.find((m) => Math.hypot(m.x - p.x, m.z - p.z) < 9), home = Math.hypot(p.x, p.z + 522) < 13, key = shed?.id ?? who?.r.id ?? (home ? "home" : ""); if (key !== near) { near = key; this.hud.noQuestion(); }
        if (v < 4.5) { if (shed) this.hud.question(`${shed.name}. Something stands under a sheet.`, "Look", () => this.look(shed)); else if (who) this.hud.question(`${who.r.short} is leaning on ${who.r.car}.`, "Talk", () => this.talk(who.r)); else if (home) this.hud.question("Home.", "Into the garage", () => this.home()); } else this.hud.noQuestion();
        this.hud.slip(`${place || "Saltmarrow"}<br><small>${this.weather.words}${this.way ? `<br>${Math.round(lengthOf(this.way) / 10) * 10} m to the flag` : ""}${[...(this.friends?.list.values() ?? [])].map((f) => `<br>${f.m.name.replace(/[<>&]/g, "")}: ${Math.round(f.view.position.distanceTo(p) / 10) * 10} m`).join("")}</small>`);
      },
      reset: () => { this.drive.reset(); this.feats?.watch.drop(); }, dispose: () => undefined,
    };
  }
  private look(x: (typeof HIDEOUTS)[number]) {
    const s = sheet(x.name, (b) => { const st = this.store.state, full = st.cars.length >= room(st), poor = st.money < x.price, shut = starsOf(st) < (x.stars ?? 0); if (shut) { add(b, h("p", { class: "hand" }, x.line), h("p", null, `There is a lock on it, and ${x.stars} stars are scratched into the steel. You have ${starsOf(st)}.`), h("p", { class: "quiet" }, "Stars wait on the open road: cameras, drift bends, jumps and fast stretches. The map shows them."), h("div", { class: "row" }, h("button", { class: "enamel", onclick: () => s.close() }, "I will be back"))); return; } add(b, h("p", { class: "hand" }, x.line), h("p", null, x.price ? `They want ${pounds(x.price)} for it, as it stands.` : "It costs nothing. It only has to leave."), full && h("p", { class: "bad" }, "There is no room in your garage."), poor && h("p", { class: "bad" }, "You do not have that much."), h("div", { class: "row" }, h("button", { class: "enamel", disabled: full || poor, onclick: () => { const r = this.store.do({ t: "find", spot: x.id }); s.close(); if (r.ok) { sound.play("stamp"); stamp("Found", "The tow truck brings it home"); for (const p of this.props) if (Math.hypot(p.position.x - x.at[0], p.position.z - x.at[1]) < 2) p.removeFromParent(); } else note(r.why, "bad"); } }, x.price ? "Pay and tow it home" : "Tow it home"), h("button", { class: "tape", onclick: () => s.close() }, "Leave it"))); });
  }
  private talk(r: Rival) {
    const st = this.store.state, got = st.pages.includes(r.id), car = this.car!; sound.play("door", 0.5);
    const s = sheet(r.name, (b) => add(b, h("p", { class: "quiet" }, r.who), h("p", { class: "hand" }, `“${got ? r.thanks : r.hello}”`), got ? null : h("p", null, h("b", null, "Or: "), r.want.text), h("p", null, `${CIRCUITS.find((c) => c.id === r.circuit)!.name}, ${r.laps === 1 ? "one lap" : `${r.laps} laps`}${r.night ? ", by night" : ""}. The stake is ${pounds(r.stake)}.`), h("div", { class: "row" }, h("button", { class: "enamel", disabled: st.money < r.stake, onclick: () => { s.close(); this.leave({ kind: "duel", rival: r, car: car.id, stake: "money" }); } }, st.money < r.stake ? "You can not cover that" : `Race for ${pounds(r.stake)}`), h("button", { class: "tape", onclick: () => s.close() }, "Another day"))));
  }

  private async startJob(job: Job) {
    const from = nearestRoad(this.land, ...STOPS[job.from].at), to = nearestRoad(this.land, ...STOPS[job.to].at), way = route(this.land, [from.x, from.z], [to.x, to.z]), long = lengthOf(way), limit = Math.max(job.seconds, Math.round(long / 13.5 + 18));
    const a = way[0], b = way[Math.min(way.length - 1, 2)], side = Math.min(1.8, from.half - 1.4), hd = Math.atan2(b[0] - a[0], b[1] - a[1]), begin: [number, number, number] = [a[0] - Math.cos(hd) * side, a[1] + Math.sin(hd) * side, hd];
    this.drive.sim.place(this.drive.me.sim, ...begin); this.drive.show(0); if (job.kind === "tow") this.towed = await Towed.make((["minnow", "corrin"] as const)[job.from % 2], this.land, this.world.scene, this.drive.me); this.drive.camera.tail = this.towed ? 5.2 : 0;
    this.setWay([to.x, to.z]); this.flag = this.prop(beacon(this.land, to.x, to.z)) as THREE.Group; let left = limit, over = false, going = false, warned = false;
    this.hud.call(job.kind === "tow" ? "Bring them both home" : "One careful delivery", `To ${STOPS[job.to].name}. ${job.line}`, 5);
    this.mode = {
      marks: () => [{ x: to.x, z: to.z, kind: "goal" }], think: () => undefined, reset: () => { this.drive.reset(); this.towed?.snap(); }, dispose: () => undefined,
      frame: (dt) => {
        const p = this.drive.me.position, v = Math.hypot(...this.drive.me.sim.body.velocity), d = Math.hypot(p.x - to.x, p.z - to.z); going ||= v > 2; if (going && !over && !this.drive.paused) left -= dt;
        if (left < 0 && !warned) { warned = true; this.hud.call("Late", "Bring it anyway, for less", 3); sound.play("bad"); }
        const care = Math.max(0, 100 - Math.round((this.damage.total / 24) * 100));
        this.hud.slip(`To ${STOPS[job.to].name}<div class="pos"><b>${left < 0 ? "late" : `${Math.floor(left / 60)}:${String(Math.floor(left % 60)).padStart(2, "0")}`}</b></div>${d < 60 ? Math.round(d) : Math.round(Math.max(d, lengthOf(this.way ?? [])) / 10) * 10} m · ${job.kind === "tow" ? "both cars" : "the car"} ${care > 0 ? `${care}% whole` : "bent"}<br>pays ${pounds(job.pay)}`);
        if (!over && d < 9.6 && v < 2.2) { // the nose is in the ring, that is enough
          over = true; const ok = left >= 0 && care > 0, r = this.store.do({ t: "job", id: job.id, ok }); if (r.ok) this.news.push(...r.news); sound.play(ok ? "good" : "bell"); this.result(ok ? "Delivered" : left < 0 ? "Delivered, late" : "Delivered, bent", ok ? "PAID" : "PAID, SOME", () => h("table", null, line("Time left", left < 0 ? "none" : `${Math.floor(left)} s`), line("In one piece", `${care}%`), line("Money", `+${pounds(r.ok ? r.news.find((n) => n.kind === "money")?.amount ?? 0 : 0)}`))); }
      },
    };
  }

  /** The short road beside the garage: pull away, brake, and compare with the last time. */
  private startTest() {
    const [fx, fz] = PLACES.test.from, a = nearestRoad(this.land, fx, fz), way = route(this.land, [a.x, a.z], PLACES.test.to), hd = Math.atan2(way[2][0] - way[0][0], way[2][1] - way[0][1]); this.drive.sim.place(this.drive.me.sim, a.x, a.z, hd);
    let phase = 0, t = 0, sprint = 0, stop = 0, from: [number, number] = [0, 0], v0 = 0, top = 0, over = false; const c = this.car!, now = figuresOf(this.drive.me.sim.car.spec), begin = [a.x, a.z];
    const flag = way.find((q) => Math.hypot(q[0] - a.x, q[1] - a.z) > 255) ?? way[way.length - 1]; this.prop(beacon(this.land, ...flag, 0x1f4d3f)); this.hud.call("Full gas to the flag", "Then brake as hard as you can", 4);
    const best = JSON.parse(localStorage.getItem("second-owner/tests") ?? "{}") as Record<string, { sprint: number; stop: number; f: Figures }>, old = best[c.id];
    this.mode = {
      marks: () => [{ x: flag[0], z: flag[1], kind: "goal" }], reset: () => { phase = 0; t = sprint = 0; this.drive.sim.place(this.drive.me.sim, a.x, a.z, hd); this.drive.camera.snap(); }, dispose: () => undefined,
      think: (dt) => {
        const b = this.drive.me.sim.body, v = Math.hypot(b.velocity[0], b.velocity[2]), d = Math.hypot(b.position[0] - begin[0], b.position[2] - begin[1]); top = Math.max(top, v); if (phase === 0 && v > 0.4) phase = 1;
        if (phase === 1) { t += dt; if (!sprint && v >= 22.22) sprint = t; if (d > 255) { phase = 2; this.hud.call("Brake", "", 1.2); sound.play("bell"); } }
        if (phase === 2 && this.drive.me.sim.input.brake > 0.5) { phase = 3; v0 = v; from = [b.position[0], b.position[2]]; }
        if (phase === 3 && v < 0.6 && !over) { over = true; stop = (Math.hypot(b.position[0] - from[0], b.position[2] - from[1]) * 22.22 ** 2) / Math.max(25, v0 * v0); best[c.id] = { sprint, stop, f: now }; localStorage.setItem("second-owner/tests", JSON.stringify(best));
          this.result("The test road", "NOTED", () => add(h("div", { class: "stack" }), h("p", { class: "hand" }, old ? sentence(old.f, now) : "The first numbers of this car. Change something, then come back."), h("table", null, h("tr", null, h("th", null, ""), old && h("th", null, "Last time"), h("th", null, "Today")), three("0 to 80 km/h", old?.sprint, sprint, (x) => (x ? `${x.toFixed(1)} s` : "not reached")), three("80 to 0, in metres", old?.stop, stop, (x) => `${x.toFixed(1)} m`), three("Holds on in bends", old?.f.corner, now.corner, (x) => `${x.toFixed(2)} g`), three("Weight", old?.f.mass, now.mass, (x) => `${Math.round(x)} kg`)), h("div", { style: "max-width:430px" }, runGraph(old ? old.f.run : now.run, old ? now.run : null, "seconds", "km/h")), old && h("p", { class: "quiet" }, "Pencil is last time, ink is today.")), { kind: "test", car: c.id }, "Drive it again"); }
      },
      frame: () => this.hud.slip(`Test road<div class="pos"><b>${(sprint || t).toFixed(1)}</b> s</div>0 to 80 km/h${sprint ? " reached" : ""}`),
    };
  }

  // ---- endings ----
  private get helps() { const s = this.store.settings; return [s.abs, s.traction, s.stability, s.autoGears, s.line].filter((x) => !x).length; }
  private harm() { return { ...this.damage.harm, dents: this.damage.harm.dents.map((d) => ({ ...d })), tyres: Math.min(25, this.slow * 0.6) }; }
  private raceOver(e: EventPlan, place: number, time: number, points: number, more: () => HTMLElement, won?: boolean) {
    if (this.ended) return; const k = e.marks ? (points >= e.marks[0] ? 0 : points >= e.marks[1] ? 1 : points >= e.marks[2] ? 2 : 3) : place - 1, r = this.store.do({ t: "race", place: e.kind === "drag" && won === false ? 2 : place, time, points, touches: this.damage.touches, helps: this.helps, harm: this.harm() }); if (r.ok) this.news.push(...r.news.filter((n) => n.kind !== "money")); const got = r.ok ? r.news.find((n) => n.kind === "money")?.amount ?? 0 : 0;
    const title = e.kind === "drift" ? `${Math.round(points).toLocaleString("en-GB")} points` : e.kind === "drag" ? (place === 1 ? "You won" : "They were quicker") : place > 90 ? "Did not finish" : `${nth(place)} place`;
    const again = this.store.state.money >= e.fee && this.store.car(this.car!.id) ? { kind: "race" as const, event: e, car: this.car!.id } : undefined;
    this.result(title, k === 0 ? "WON" : k < 3 && e.kind !== "drag" ? ["", "SECOND", "THIRD"][k] : "RAN", () => add(h("div", { class: "stack" }), more(), h("table", null, line("Prize", got ? `+${pounds(got)}` : "nothing"), line("Touched", this.damage.touches ? `${this.damage.touches} ${this.damage.touches === 1 ? "time" : "times"}` : e.field > 1 ? "nobody, 8% more" : "nobody"), this.helps ? line("Helpers off", `${this.helps}, ${this.helps * 4}% more`) : null)), again, `Again, ${pounds(e.fee)}`);
  }
  private duelOver(r: Rival, stake: "money" | "car", won: boolean, time: number) {
    if (this.ended) return; localStorage.removeItem(DUEL); const had = this.store.state.pages.includes(r.id), x = this.store.do({ t: "duel", rival: r.id, car: this.car!.id, stake, won, time, touches: this.damage.touches, harm: this.harm() }); if (x.ok) this.news.push(...x.news);
    this.result(won ? `You beat ${r.short}` : `${r.short} was faster`, won ? "WON" : "LOST", () => add(h("div", { class: "stack" }), h("p", { class: "hand" }, `“${won ? r.won : r.lost}”`), won && !had ? h("div", { class: "slip" }, h("b", null, "A torn page"), h("p", { class: "hand" }, r.page)) : null));
  }
  private finaleOver(won: boolean, time: number) {
    if (this.ended) return; if (won) { const r = this.store.do({ t: "choose", end: "finish" }); if (r.ok) this.news.push(...r.news); }
    this.result(won ? "The race of 17 November is over" : "Not tonight", won ? "FINISHED" : "AGAIN", () => h("p", { class: "hand" }, won ? `One lap of the coast in ${clock(time)}. Silas Crane pulled in behind you at the sea wall and did not get out of the car.` : "“A pity. Tobias was quicker,” says Silas. He will be there again tomorrow night."), won ? undefined : { kind: "finale" }, "Once more");
  }
  /** The paper one takes home. */
  private result(title: string, mark: string, draw: () => HTMLElement, again?: Plan, word = "Again") {
    if (this.ended) return; this.ended = true; sound.play("stamp"); this.hud.root.classList.add("still");
    const s = sheet(title, (b) => add(b, h("div", { class: "stamp", style: "position:absolute;right:34px;top:22px;font-size:30px" }, mark), draw(), h("div", { class: "row" }, h("button", { class: "enamel", onclick: () => { s.close(); this.leave(); } }, "To the garage"), again && h("button", { class: "tape", onclick: () => { s.close(); this.leave(again); } }, word))), { locked: true });
    s.root.querySelector<HTMLElement>(".enamel")?.focus({ preventScroll: true });
  }
  private wentHome = false; private handsOff = false;
  /** Out of the car. Whatever the drive did to it is written down. */
  private leave(next?: Plan) {
    if (this.wentHome) return; this.wentHome = true; const c = this.chain?.flush() ?? 0; if (c > 0) this.store.do({ t: "chain", points: c }); if (this.line?.me?.where === "free") this.line.say({ t: "home" });
    if ((this.plan.kind === "free" || this.plan.kind === "test" || (this.plan.kind === "room" && !this.staked)) && this.car && this.store.car(this.car.id)) { const r = this.store.do({ t: "drive", car: this.car.id, harm: this.harm() }); if (r.ok) this.news.push(...r.news); }
    this.resolve({ news: this.news, next });
  }
  /** A car that was the stake gets its scratches from the room, whoever owns it now. */
  private get staked() { const v = this.line?.view, c = v?.race; return !!c?.runners.find((x) => x.id === v!.me)?.stake.cars.some((x) => x.id === this.car?.id); }
  private home() { this.ended = true; sound.play("door"); this.leave(); }
  private giveUp() {
    const p = this.plan; if (this.ended) return;
    if (p.kind === "room") { this.line?.say({ t: "give" }); this.tableFor(p.no); }
    else if (p.kind === "race") this.raceOver(p.event, 99, 0, 0, () => h("p", null, "The entry is lost, the car is not."));
    else if (p.kind === "duel") this.duelOver(p.rival, p.stake, false, 0);
    else if (p.kind === "job") { const r = this.store.do({ t: "job", id: p.id, ok: false }); if (r.ok) this.news.push(...r.news); this.home(); }
    else this.home();
  }
  finished() { return this.promise; }
  get racing() { return this.plan.kind === "room" || this.plan.kind === "race" || this.plan.kind === "duel" || this.plan.kind === "finale"; }

  // ---- while driving ----
  private hit(x: { car: CarView["sim"]; power: number; at: number[]; from: number[] }) {
    const me = this.drive.me, d = this.damage;
    // A landing on the wheels costs nothing on the open road: nobody should pay for a good jump.
    const landing = this.drive.sim.level > 0 && x.car === me.sim && Math.abs(x.from[1]) > 0.7 && x.power < 6 && 1 - 2 * (me.sim.body.rotation[0] ** 2 + me.sim.body.rotation[2] ** 2) > 0.5; if (!landing) { if (x.car === me.sim) this.blow = Math.max(this.blow, x.power); d.hit(x as never, this.time); } if (x.power < 0.35) return; const c = this.drive.cars.find((v) => v.sim === x.car); if (!c) return;
    const p = new THREE.Vector3(x.at[0], x.at[1], x.at[2] + 0).applyQuaternion(c.model.root.quaternion).add(c.model.root.position), v = c.sim.body.velocity;
    if (this.time - this.hits > 0.07) { this.hits = this.time; const far = p.distanceTo(this.drive.camera.camera.position); sound.play("thud", Math.min(1, x.power * 0.28) / (1 + far * 0.05)); const n = Math.min(9, 2 + x.power * 2); for (let k = 0; k < n * this.drive.effects.amount; k++) this.drive.effects.puff(p.x, p.y, p.z, v[0] * 0.5 + (Math.random() - 0.5) * 5, 1 + Math.random() * 2.5, v[2] * 0.5 + (Math.random() - 0.5) * 5, 0.045, 0.35 + Math.random() * 0.3, 4, 1); if (x.power > 1.4) this.drive.effects.puff(p.x, p.y, p.z, 0, 0.6, 0, 0.5, 0.9, 1, 0.3); }
    if (c === me && me.skin && !calm()) { me.model.root.updateMatrixWorld(true); me.skin.stroke("sand", p, p, new THREE.Vector3(-x.from[0], 0.3, -x.from[2]).applyQuaternion(me.model.root.quaternion).normalize(), 0.1 + Math.min(0.22, x.power * 0.05), Math.min(0.9, 0.35 + x.power * 0.15), 0.8); }
  }
  private reset() { if (this.ended || this.rewind?.running) return; this.chain?.drop(); this.mode.reset(); this.damage.harm.km += 0; this.hud.hush(); }
  private nextCamera() { this.drive.camera.next(); this.drive.me.model.root.visible = true; this.store.keep({ camera: this.drive.camera.view }); }
  private key = (e: KeyboardEvent) => { if ((e.code === "Enter" || e.code === "NumpadEnter") && !sheetOpen()) { const b = this.hud.ask.querySelector("button"); if (b) { e.preventDefault(); b.click(); } } };
  private prop<T extends THREE.Object3D>(o: T): T { this.props.push(o); this.world.scene.add(o); return o; }
  private speed(v: number) { return this.store.settings.unit === "kmh" ? `${Math.round(v * 3.6)} km/h` : `${Math.round(v * 2.237)} mph`; }
  private goal: P | null = null;
  setWay(to: P | null) { this.goal = to; this.way = to ? route(this.land, [this.drive.me.position.x || this.drive.me.sim.body.position[0], this.drive.me.position.z || this.drive.me.sim.body.position[2]], to) : null; }
  private places(): (Mark & { name?: string })[] {
    const st = this.store.state, p = this.drive.me; return [...(this.feats?.marks(0, 0, 9999) ?? []), { x: 0, z: -520, kind: "home", name: "Quay Road Motors" }, ...RIVALS.filter((r) => st.rep >= r.rep).map((r) => ({ x: r.spot[0], z: r.spot[1], kind: "rival" as const, colour: r.colour, name: r.short })), ...HIDEOUTS.filter((x) => !st.spots.includes(x.id)).map((x) => ({ x: x.at[0], z: x.at[1], kind: "find" as const, name: x.name })), ...this.gulls(), ...(this.goal ? [{ x: this.goal[0], z: this.goal[1], kind: "goal" as const }] : []), { x: p.position.x, z: p.position.z, heading: headingOf(p.sim.body), kind: "me" as const }];
  }
  private map() { sound.play("paper"); mapSheet(this.land, () => this.places(), this.way, (p) => { if (this.plan.kind !== "free") return; if (this.flag) this.flag.removeFromParent(); this.flag = null; this.setWay(p); if (p) this.flag = this.prop(beacon(this.land, p[0], p[1])); }, () => (this.plan.kind === "free" ? h("button", { class: "tape", onclick: () => this.list() }, `Stars and talents, ${starsOf(this.store.state)} so far`) : null)); }
  private list() { featSheet(this.store, this.plan.kind === "free" ? (f: Feat) => { topSheet()?.close(); this.flag?.removeFromParent(); this.setWay(f.at); this.flag = this.prop(beacon(this.land, ...f.at)); this.hud.call(f.name, `${KIND[f.kind]}. One star at ${f.stars[0]} ${UNIT[f.kind]}`, 3); } : undefined); }
  private pause() {
    if (topSheet()) return; sound.play("paper"); const k = this.store.settings.keys, key = (a: keyof typeof KEYS) => (k[a] ?? KEYS[a]).map(keyName).join(" or "), free = this.plan.kind === "free" || this.plan.kind === "test";
    const s = sheet(this.friends ? "The others drive on" : "Engine off", (b) => add(b, h("div", { class: "row" }, h("button", { class: "enamel", onclick: () => s.close() }, "Drive on"), h("button", { class: "tape", onclick: () => settingsSheet(this.store, (x) => this.changed(x)) }, "Settings"), this.chain && h("button", { class: "tape", onclick: () => this.list() }, "Stars and talents"), h("button", { class: "tape", onclick: () => { s.close(); this.giveUp(); } }, free ? "Go home" : this.plan.kind === "duel" || (this.plan.kind === "room" && this.line?.view?.race?.bet) ? "Give up. The stake is gone" : "Give up")), this.drive.input.device === "touch" ? h("p", { class: "hand" }, "Left thumb on the wheel, right thumb on the pedals. The round arrow puts the car back on the road.") : h("table", { style: "max-width:460px;margin-top:16px" }, ([["throttle", "Gas"], ["brake", "Brake, then reverse"], ["left", "Left"], ["right", "Right"], ["handbrake", "Handbrake"], ["up", "Gear up"], ["down", "Gear down"], ["camera", "Camera"], ["reset", "Back on the road"], ["rewind", "Turn back time"], ["lights", "Lamps"], ["map", "Map"]] as const).map(([a, n]) => line(n, key(a))))));
  }
  /** Set by the page, so that sound and picture follow the settings sheet. */
  onchange: (k: keyof Settings) => void = () => undefined;
  private changed(k: keyof Settings) { this.onchange(k); this.settings(); }
  settings(_k?: keyof Settings) {
    const s = this.store.settings, d = this.drive, me = d.me; Object.assign(me.sim.help, { abs: s.abs, traction: s.traction, stability: s.stability, autoGears: s.autoGears }); d.camera.view = s.camera; d.camera.shake = s.calm ? 0 : s.shake; d.input.keys = { ...KEYS, ...s.keys } as typeof KEYS; this.damage.light = s.light; d.effects.amount = this.stage.quality.level === "low" ? 0.5 : 1; this.hud?.setup(d, s);
  }
  frame(dt: number) {
    const d = this.drive, inp = d.input, me = d.me, was = d.paused || d.auto, shut = sheetOpen(), live = !!this.friends && (this.plan.kind === "room" || this.friends.list.size > 0); d.paused = shut && !live; if (shut && live) d.auto = this.handsOff = true; else if (this.handsOff) d.auto = this.handsOff = false; if (this.handsOff) Object.assign(me.sim.input, REST, { brake: me.sim.car.gear > 0 && Math.hypot(...me.sim.body.velocity) > 0.5 ? 0.35 : 0, handbrake: 1 }); if (was && !shut) inp.clear(); if (document.hidden) return; this.time += d.paused ? 0 : dt;
    if (this.rewind) { if (inp.hit("rewind") && !shut) this.turnBack(); if (this.rewind.running) { if (!shut && this.rewind.frame(Math.min(dt, 0.1), inp.rewinding)) this.turned(); } else if (!d.paused && !(this.mode instanceof LapRace && this.mode.phase !== "race")) this.rewind.note(Math.min(dt, 0.1)); }
    this.friends?.frame(dt, inp.down("horn") && !shut); d.frame(dt); this.towed?.update();
    if (!shut) {
      if (inp.hit("camera")) this.nextCamera(); if (inp.hit("reset")) this.reset(); if (inp.hit("lights")) { this.lampsOn = this.lampsOn > 0.05 ? 0 : 1; } if (inp.hit("horn")) { const b = this.hud.ask.querySelector("button"); if (b && inp.device === "pad") b.click(); else sound.play("horn"); } if (inp.hit("map")) this.map(); if (inp.hit("pause")) this.pause(); d.camera.back = inp.down("look");
      if (d.overturned(dt)) { this.hud.call("On the roof", inp.device === "touch" ? "The round arrow turns it over" : "R turns it over", 0.6); }
      const p = me.sim.body.position, step = Math.hypot(p[0] - this.last[0], p[2] - this.last[1]); if (step < 20) this.damage.harm.km += step / 1000; this.last = [p[0], p[2]]; if (me.sim.car.wheels.some((w) => w.strain > 1.4 && w.onGround)) this.slow += dt;
      if (this.damage.fresh) { this.damage.fresh = false; dentCar(me.model, [...(this.car?.dents ?? []), ...this.damage.harm.dents]); }
      if (me.sim.car.temperature > 114 && Math.random() < dt * 14) { const n = new THREE.Vector3(0, 0.95, me.sim.sheet.hull[2] * 0.7).applyQuaternion(me.model.root.quaternion).add(me.model.root.position); d.effects.puff(n.x, n.y, n.z, 0, 1.6, 0, 0.35, 1.8, 0, 0.24); }
      if (this.goal && this.plan.kind !== "race" && this.plan.kind !== "room") this.steerWay(dt);
    }
    d.lights += (this.lampsOn - d.lights) * Math.min(1, dt * 5);
    this.mode.frame(d.paused || d.frozen ? 0 : dt); this.hud.update(d, dt, this.marks()); if (this.chain && !this.ended) { this.hud.chain(this.chain); this.stretch(); } this.ears.update(this.rain.amount);
    this.rain.update(d.camera.camera.position, me.sim.body.velocity, d.paused ? 0 : dt);
    for (const q of this.props) (q.userData.wave as ((t: number) => void) | undefined)?.(this.time);
    const v = Math.hypot(...me.sim.body.velocity), s = this.store.settings, u = this.stage.grade.uniforms; u.speed.value = s.calm || d.paused ? 0 : s.blur * 0.11 * Math.max(0, Math.min(1, (v - 12) / 38)); u.fade.value += (1 - u.fade.value) * Math.min(1, dt * 4);
  }
  /** The bar at the bottom while a drift bend or a fast stretch is running. */
  private gauged = false;
  private stretch() {
    const a = this.feats?.watch.now; if (!a) { if (this.gauged) { this.gauged = false; this.hud.meter.hidden = true; } return; } this.gauged = true; const f = a.s.feat, p = this.drive.me.position; let k = 0, d = Infinity; for (let i = 0; i < a.s.x.length; i++) { const e = (a.s.x[i] - p.x) ** 2 + (a.s.z[i] - p.z) ** 2; if (e < d) { d = e; k = i; } }
    const part = (a.way > 0 ? k : a.s.x.length - 1 - k) / (a.s.x.length - 1), v = f.kind === "drift" ? a.points : a.time > 0.8 ? ((part * a.s.length) / a.time) * 3.6 : 0, got = starsFor(f, v), goal = f.stars[Math.min(2, got)]; this.hud.gauge(`${Math.round(v).toLocaleString("en-GB")} ${f.kind === "drift" ? "" : "km/h"} ${"★".repeat(got)}${got < 3 ? ` / ${goal.toLocaleString("en-GB")}` : ""}`, part);
  }
  /** The talent "Nose for barns" puts the tin gulls that are left on the map. */
  private gulls() { const s = this.store.state; return perk(s, "nose") ? GULLS.filter((g) => !s.spots.includes(g.id)).map((g) => ({ x: g.at[0], z: g.at[1], kind: "gull" as const, name: "Tin gull" })) : []; }
  private marks(): Mark[] { const m = this.mode.marks(); if (this.goal && this.plan.kind === "free") m.push({ x: this.goal[0], z: this.goal[1], kind: "goal" }); this.hud.mini.way = this.way; return m; }
  private wayT = 0;
  private steerWay(dt: number) {
    const p = this.drive.me.position, w = this.way; if (!w || !this.goal) return; if (this.plan.kind === "free" && Math.hypot(p.x - this.goal[0], p.z - this.goal[1]) < 14) { this.flag?.removeFromParent(); this.flag = null; this.setWay(null); sound.play("bell"); return; }
    // Forget what lies behind; look for a new way when far from the old one.
    let k = 0, d = Infinity; for (let i = 0; i < Math.min(14, w.length); i++) { const e = Math.hypot(w[i][0] - p.x, w[i][1] - p.z); if (e < d) { d = e; k = i; } } if (k > 0) w.splice(0, k); this.wayT += dt; if (d > 45 && this.wayT > 1.5) { this.wayT = 0; this.setWay(this.goal); }
  }
  dispose() {
    removeEventListener("keydown", this.key); this.deaf(); this.friends?.dispose(); this.ears.quiet(); this.feats?.dispose(); this.mode.dispose(); this.towed?.dispose(this.world.scene); for (const p of this.props) p.removeFromParent(); this.world.scene.remove(this.rain.mesh); this.hud.root.remove(); this.drive.input.touch.active = false; this.drive.input.clear(); this.stage.grade.uniforms.speed.value = 0; this.drive.dispose();
  }
}

const line = (a: string, b: string) => h("tr", null, h("td", null, a), h("td", { class: "num" }, b));
const three = (n: string, a: number | undefined, b: number, f: (x: number) => string) => h("tr", null, h("td", null, n), a !== undefined && h("td", { class: "num" }, f(a)), h("td", { class: "num" }, f(b)));
const table = (l: { name: string; time: number; me: boolean }[]) => h("table", null, l.map((r, k) => h("tr", { class: r.me ? "me" : "" }, h("td", null, `${k + 1}. ${r.name}`), h("td", { class: "num" }, r.time ? clock(r.time) : "did not finish"))));
const landY = heightAt;
const nearestName = (land: Land, x: number, z: number) => { let best = 16, name = ""; for (const r of land.roads) for (let k = 0; k < r.count; k += 3) { const d = Math.hypot(r.x[k] - x, r.z[k] - z) - r.plan.half; if (d < best) { best = d; name = r.plan.name; } } return name || "Off the road"; };

/** A gull cut from tin, on a wire. */
function tinGull(): THREE.Group {
  const g = new THREE.Group(), s = new THREE.Shape(); s.moveTo(-0.75, 0.12); s.quadraticCurveTo(-0.35, 0.42, 0, 0.02); s.quadraticCurveTo(0.35, 0.42, 0.75, 0.12); s.quadraticCurveTo(0.36, 0.16, 0.05, -0.16); s.lineTo(0, -0.34); s.lineTo(-0.05, -0.16); s.quadraticCurveTo(-0.36, 0.16, -0.75, 0.12);
  const m = new THREE.Mesh(new THREE.ExtrudeGeometry(s, { depth: 0.03, bevelEnabled: false }), new THREE.MeshStandardMaterial({ color: 0xf4ecd8, metalness: 0.55, roughness: 0.32, emissive: 0xf4ecd8, emissiveIntensity: 0.22, side: THREE.DoubleSide })), wire = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 1.2, 5), new THREE.MeshStandardMaterial({ color: 0x3a4046 })); wire.position.y = -0.7; m.castShadow = true; g.add(m, wire); return g;
}
/** Something with four wheels under a sheet of canvas. */
function sheet3d([hx, , hz]: readonly number[]): THREE.Mesh {
  const g = new THREE.BoxGeometry(hx * 2.15, 1.35, hz * 2.1, 22, 12, 34), p = g.getAttribute("position");
  for (let k = 0; k < p.count; k++) { const x = p.getX(k) / hx, y = p.getY(k) / 0.675, z = p.getZ(k) / hz, top = (y + 1) / 2, cab = Math.exp(-((z + 0.12) ** 2) * 5.5), hgt = 0.72 + 0.62 * cab, fold = Math.sin(x * 9 + z * 5) * 0.02 + Math.sin(z * 17 + x * 3) * 0.022 * (1 - top * 0.6); const pull = 1 - 0.2 * top ** 3 + (1 - top) * 0.05; p.setXYZ(k, x * hx * pull + fold, top * hgt * (1 - 0.1 * Math.abs(x) ** 4) + fold * 0.8, z * hz * (1 - 0.09 * top ** 3) + fold); }
  g.computeVertexNormals(); const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: 0x5f6f7c, roughness: 0.95, side: THREE.DoubleSide })); m.castShadow = m.receiveShadow = true; return m;
}
