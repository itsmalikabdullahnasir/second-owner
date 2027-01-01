import { beforeAll, describe, expect, it } from "vitest";
import { BODIES, type BodyId } from "../src/shared/bodies.ts";
import { specOf } from "../src/shared/game/cars.ts";
import { rivalCar } from "../src/shared/game/field.ts";
import { bestSprint, groundOfCircuit, leastTime, schedule } from "../src/shared/online/best.ts";
import { pack, unpack, type Motion } from "../src/shared/online/motion.ts";
import { ENOUGH, look, tooGood, watchOf } from "../src/shared/online/watch.ts";
import { NATURES, Pilot } from "../src/shared/race/pilot.ts";
import { buildTrack } from "../src/shared/race/track.ts";
import { DT, loadPhysics, Sim } from "../src/shared/sim.ts";
import type { Spec } from "../src/shared/vehicle.ts";
import { buildLand, groundOf, type Land } from "../src/shared/world/land.ts";
import { rng } from "../src/shared/world/town.ts";

let land: Land;
beforeAll(async () => { await loadPhysics(); land = buildLand(); }, 30000);
const car = (body: BodyId, tune: number) => rivalCar({ name: "x", body, tune, colour: "#fff" }, "A");
/** Lets a good driver drive a lap and reports it over a bad line, as the page does. `tamper` changes the car behind the server's back. */
function lap(circuit: string, body: BodyId, tune: number, tamper: (s: Spec) => void = () => undefined, clock = 1, laps = 1) {
  const c = car(body, tune), spec = specOf(c), t = buildTrack(land, circuit), sim = new Sim(groundOf(land)), mine = structuredClone(spec); tamper(mine);
  const me = sim.addCar(BODIES[body], mine, t.x[0], t.z[0], Math.atan2(t.dx[0], t.dz[0])), p = new Pilot(me, t, { ...NATURES.master, pace: 1, slips: 0 }, rng(3)), w = watchOf(spec, groundOfCircuit(circuit)), r = rng(9); let k = 0, next = 0;
  for (; k < 220 / DT && p.distance < t.length * laps; k++) {
    if (k % 4 === 0) p.think(DT * 4, []); sim.step(); const at = k * DT * 1000; if (at < next) continue; next = at + 96 + r() * 20;
    const b = me.body, q = unpack(pack({ seat: 0, t: 1e6 + at * clock, p: [...b.position] as Motion["p"], q: [...b.rotation] as Motion["q"], v: b.velocity.map((v) => v / clock) as Motion["v"], steer: 0, rpm: 0, gear: 1, throttle: 0, brake: false, lights: false, horn: false })); if (q && r() > 0.08) look(w, q, 1e6 + at + 60 + r() * 90);
  }
  sim.free(); return { time: k * DT, least: leastTime(c, circuit, 1), moments: w.moments, second: tooGood(w) };
}
describe("the server's eye on races", () => {
  for (const circuit of ["harbour", "fenwick", "beacon", "quarry"]) it(`believes honest drivers: ${circuit}`, () => {
    for (const [body, tune] of [["minnow", 0], ["corrin", 0.5], ["kestrel", 1], ["drover", 0.3], ["stoat", 0.2], ["brawler", 0.4], ["rook", 0.1]] as const) { const x = lap(circuit, body, tune); expect(x.second, body).toBe(""); expect(x.time, body).toBeGreaterThan(x.least * 1.05); expect(x.moments, body).toBeLessThan(ENOUGH - 1); }
  }, 60000);
  it("notices an engine that is not in the car", () => { expect(lap("fenwick", "minnow", 0, (s) => { s.torque = s.torque.map(([r, t]) => [r, t * 1.5]); }).moments).toBeGreaterThanOrEqual(ENOUGH); }, 30000);
  it("notices a fifth more power than the car has, over two laps", () => {
    for (const [c, body, tune] of [["harbour", "minnow", 0], ["fenwick", "minnow", 0], ["beacon", "minnow", 0], ["fenwick", "stoat", 0.2]] as const) { const x = lap(c, body, tune, (s) => { s.torque = s.torque.map(([r, t]) => [r, t * 1.2]); }, 1, 2); expect(x.second || (x.moments >= ENOUGH ? "moments" : ""), c).not.toBe(""); }
  }, 60000);
  it("notices tyres that are not on the car", () => { expect(lap("beacon", "minnow", 0, (s) => { s.grip = [s.grip[0] * 1.4, s.grip[1] * 1.4]; }).moments).toBeGreaterThanOrEqual(ENOUGH); }, 30000);
  it("notices a clock that runs ahead", () => { expect(lap("harbour", "minnow", 0, undefined, 1.25).moments).toBeGreaterThanOrEqual(ENOUGH); }, 30000);
  it("gives every car its own limit", () => {
    for (const c of ["harbour", "quarry", "fenwick", "beacon", "tour"]) { expect(leastTime(car("kestrel", 1), c, 1)).toBeLessThan(leastTime(car("minnow", 0), c, 1)); expect(schedule(specOf(car("minnow", 0)), c, 2).length).toBeGreaterThan(500); }
  });
  it("believes an honest quarter mile", () => {
    const t = buildTrack(land, "fenwick"); let from = 0, run = 0; for (let k = 0; k < t.count; k++) { run = Math.abs(t.bend[k]) < 0.001 ? run + 1 : 0; if (run * 4 > 440) { from = k - run + 1; break; } }
    for (const [body, tune] of [["minnow", 0], ["kestrel", 1]] as const) { const s = specOf(car(body, tune)), sim = new Sim(groundOf(land)), me = sim.addCar(BODIES[body], s, t.x[from], t.z[from], Math.atan2(t.dx[from], t.dz[from])); let k = 0; me.input.throttle = 1; for (; k < 60 / DT && Math.hypot(me.body.position[0] - t.x[from], me.body.position[2] - t.z[from]) < 402; k++) sim.step(); sim.free(); expect(k * DT, body).toBeGreaterThan(bestSprint(s)); }
  }, 30000);
});
