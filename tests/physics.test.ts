import { beforeAll, describe, expect, it } from "vitest";
import { BODIES, type BodyId } from "../src/shared/bodies.ts";
import { ALL_HELP, DT, headingOf, loadPhysics, Sim, speedOf, type SimCar } from "../src/shared/sim.ts";
import type { Ground, Helpers } from "../src/shared/vehicle.ts";

const flat = (surface: "asphalt" | "gravel" = "asphalt", water = 0): Ground => (_x, _z, o) => Object.assign(o, { y: 0, nx: 0, ny: 1, nz: 0, surface, water });
beforeAll(() => loadPhysics());

function drive(id: BodyId, ground: Ground, seconds: number, steer: (c: SimCar, t: number) => void, help: Helpers = ALL_HELP, speed = 0) {
  const sim = new Sim(ground);
  const c = sim.addCar(BODIES[id], BODIES[id].spec, 0, 0, 0);
  c.help = { ...help };
  if (speed) { sim.place(c, 0, 0, 0, speed); c.car.gear = c.car.wanted = 3; }
  for (let t = 0; t < seconds; t += DT) { steer(c, t); sim.step(); }
  return { sim, c };
}

describe.each(Object.keys(BODIES) as BodyId[])("%s", (id) => {
  it("stands still, and pulls, brakes and corners like a real car", () => {
    const rest = drive(id, flat(), 4, () => {});
    expect(speedOf(rest.c.body)).toBeLessThan(0.03);
    expect(rest.c.body.position[1]).toBeCloseTo(BODIES[id].spec.cg, 1);

    let to100 = 0, top = 0;
    drive(id, flat(), 70, (c, t) => { c.input.throttle = 1; const v = speedOf(c.body); if (!to100 && v > 27.8) to100 = t; top = Math.max(top, v * 3.6); });

    let stopAt = 0;
    const stop = drive(id, flat(), 7, (c) => { c.input.brake = speedOf(c.body) > 0.5 ? 1 : 0; if (!stopAt && speedOf(c.body) < 0.6) stopAt = c.body.position[2]; }, ALL_HELP, 27.8);

    // Largest steady cornering, helpers off: hold 70 km/h and turn in slowly.
    let g = 0;
    drive(id, flat(), 9, (c, t) => { c.input.steer = Math.min(1, t / 9) * 0.5; c.input.throttle = speedOf(c.body) < 19 ? 0.5 : 0; const v = speedOf(c.body); g = Math.max(g, (Math.abs(c.body.spin[1]) * v) / 9.81 * (v > 15 ? 1 : 0)); }, { ...ALL_HELP, stability: false }, 19);
    console.log(id, "0-100", to100.toFixed(1), "s | top", top.toFixed(0), "km/h | 100-0 in", stopAt.toFixed(1), "m, drift", stop.c.body.position[0].toFixed(2), "| corner", g.toFixed(2), "g");
    expect(to100).toBeGreaterThan(4);
    expect(to100).toBeLessThan(19);
    expect(stopAt).toBeGreaterThan(34);
    expect(stopAt).toBeLessThan(62);
    expect(Math.abs(stop.c.body.position[0])).toBeLessThan(0.4);
    expect(g).toBeGreaterThan(0.7);
    expect(g).toBeLessThan(1.4);
  });

  it("gives the same result for the same input", () => {
    const run = () => { const r = drive(id, flat("gravel"), 12, (c, t) => { c.input.throttle = 0.9; c.input.steer = Math.sin(t) * 0.5; c.input.brake = t % 5 > 4 ? 0.7 : 0; }); return [...r.c.body.position, ...r.c.body.rotation, r.c.car.engine, r.c.car.wheels[2].heat]; };
    expect(run()).toEqual(run());
  });

  it("goes backwards when a beginner keeps braking", () => {
    const r = drive(id, flat(), 6, (c) => (c.input.brake = 1));
    expect(r.c.body.position[2]).toBeLessThan(-4);
    expect(Math.abs(headingOf(r.c.body))).toBeLessThan(0.1);
  });
});
