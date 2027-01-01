import { beforeAll, expect, test } from "vitest";
import { BODIES } from "../src/shared/bodies.ts";
import type { GroundPoint } from "../src/shared/vehicle.ts";
import { DT, headingOf, loadPhysics, Sim, type SimCar } from "../src/shared/sim.ts";
import { apply, freePoints, HIDEOUTS, newCareer, starsOf, type Action, type State } from "../src/shared/game/career.ts";
import { CHAIN_TOP, FEATS, PERKS, pointsFor, skillsFrom, starsFor, TOP_STARS } from "../src/shared/game/feats.ts";
import { Chain, type Look } from "../src/shared/game/skills.ts";
import { FeatWatch, type Said } from "../src/shared/game/watchfeats.ts";
import { buildLand, groundOf } from "../src/shared/world/land.ts";
import { buildTown } from "../src/shared/world/town.ts";
import { rampMesh, rampsOn, withRamps } from "../src/shared/world/ramps.ts";

const land = buildLand(), town = buildTown(land), flat = groundOf(land), ramps = rampsOn(flat), spot: GroundPoint = { y: 0, nx: 0, ny: 1, nz: 0, surface: "asphalt", water: 0 };
beforeAll(loadPhysics);
const look = (o: Partial<Look> = {}): Look => ({ speed: 20, angle: 0, wheels: 4, upright: true, yaw: 0, blow: 0, others: [], ...o });
const run = (c: Chain, seconds: number, o: Partial<Look>) => { const all = []; for (let t = 0; t < seconds; t += 1 / 30) all.push(...c.tick(1 / 30, look(o))); return all; };
const move = (c: SimCar) => { const b = c.body, h = headingOf(b), a = b.velocity[0] * Math.sin(h) + b.velocity[2] * Math.cos(h), s = b.velocity[0] * Math.cos(h) - b.velocity[2] * Math.sin(h), v = Math.hypot(b.velocity[0], b.velocity[2]); return { x: b.position[0], z: b.position[2], speed: v, angle: v > 3 ? Math.abs(Math.atan2(s, a)) * 57.3 : 0, wheels: c.car.wheels.filter((w) => w.onGround).length, upright: 1 - 2 * (b.rotation[0] ** 2 + b.rotation[2] ** 2) > 0.45 }; };
const must = (s: State, a: Action) => { const r = apply(s, a); if (!r.ok) throw new Error(r.why); return r; };

test("tricks in a row multiply, a pause banks them, a knock loses them", () => {
  const c = new Chain(); run(c, 1.5, { angle: 35 }); run(c, 0.7, {}); expect(c.points).toBeGreaterThan(100); expect(c.times).toBe(1);
  c.tick(1 / 30, look({ others: [{ id: 1, gap: 0.5, pass: 20 }] })); c.tick(1 / 30, look({ others: [{ id: 1, gap: 99, pass: 20 }] })); run(c, 0.6, { wheels: 0 }); run(c, 0.1, {});
  expect([...c.kinds].sort()).toEqual(["air", "drift", "near"]); expect(c.times).toBe(3); const sum = c.total, said = run(c, 3.4, {}).filter((x) => x.what === "bank"); expect(said).toHaveLength(1); expect(said[0].points).toBe(sum); expect(c.on).toBe(false);
  run(c, 1.5, { angle: 35 }); run(c, 0.7, {}); expect(run(c, 0.01, { blow: 2 })[0].what).toBe("lost"); expect(c.total).toBe(0);
});
test("good nerves forgive one knock, and turning back time never cashes a chain twice", () => {
  const c = new Chain(["nerves", "breath", "seven"]); expect(c.most).toBe(7); run(c, 1.5, { angle: 35 }); run(c, 0.7, {}); const before = c.total; expect(c.tick(1 / 30, look({ blow: 2 }))[0].what).toBe("saved"); expect(c.total).toBe(before); expect(c.tick(1 / 30, look({ blow: 2 }))[0].what).toBe("lost");
  run(c, 1.5, { angle: 35 }); run(c, 0.7, {}); const k = c.keep(), had = c.total; run(c, 0.01, { blow: 2 }); run(c, 0.01, { blow: 2 }); expect(c.total).toBe(0); c.back(k); expect(c.total).toBe(had);
  const again = c.keep(); run(c, 6, {}); expect(c.on).toBe(false); c.back(again); expect(c.total).toBe(0);
});
test("touching somebody is not a near miss", () => { const c = new Chain(); c.tick(1 / 30, look({ others: [{ id: 1, gap: 0.1, pass: 20 }] })); c.tick(1 / 30, look({ blow: 0.6, others: [{ id: 1, gap: 0, pass: 20 }] })); c.tick(1 / 30, look({ others: [{ id: 1, gap: 99, pass: 20 }] })); expect(c.on).toBe(false); });

test("stars are kept, paid once, and open the last container", () => {
  let s = newCareer(3); const f = FEATS[0]; expect(apply(s, { t: "find", spot: "box" }).ok).toBe(false); const m = s.money;
  s = must(s, { t: "feat", id: f.id, value: f.stars[1] + 1 }).state; expect(starsOf(s)).toBe(2); const paid = s.money - m; expect(paid).toBeGreaterThan(0);
  expect(apply(s, { t: "feat", id: f.id, value: f.stars[0] }).ok).toBe(false); const once = s.money; s = must(s, { t: "feat", id: f.id, value: f.stars[1] + 2 }).state; expect(s.money).toBe(once);
  let told = 0; for (const x of FEATS.slice(1)) { const r = must(s, { t: "feat", id: x.id, value: x.stars[2] }); told += r.news.filter((n) => n.kind === "find").length; s = r.state; } expect(told).toBe(1); expect(starsOf(s)).toBe(TOP_STARS - 1);
  s.tools.push("yard", "lift", "show"); s = must(s, { t: "find", spot: "box" }).state; const car = s.cars[s.cars.length - 1]; expect(car.body).toBe("rook"); expect(car.coat.stripe).toBe("claw"); expect(car.parts.spoiler.id).toBe("spoiler-wing"); expect(HIDEOUTS.find((h) => h.id === "box")!.stars).toBeLessThan(TOP_STARS * 0.5);
});
test("skill points buy talents, and nobody can write down any number", () => {
  let s = newCareer(4); expect(freePoints(s)).toBe(0); expect(apply(s, { t: "perk", id: "breath" }).ok).toBe(false); s = must(s, { t: "chain", points: 1e6 }).state; expect(s.xp).toBe(CHAIN_TOP); const n = skillsFrom(CHAIN_TOP); expect(pointsFor(n)).toBeLessThanOrEqual(CHAIN_TOP);
  s = must(s, { t: "perk", id: "hands" }).state; expect(freePoints(s)).toBe(n - PERKS.find((p) => p.id === "hands")!.cost); expect(apply(s, { t: "perk", id: "hands" }).ok).toBe(false);
});
test("a life from before there were stars goes on", () => { const old = newCareer(5) as State; delete old.feats; delete old.xp; delete old.perks; const s = must(JSON.parse(JSON.stringify(old)), { t: "feat", id: "t-quay", value: 200 }).state; expect(starsOf(s)).toBe(3); expect(must(s, { t: "chain", points: 500 }).state.xp).toBe(500); });

test("every ramp can be jumped by a small car and by the fastest one, and they land on their wheels", () => {
  for (const r of ramps) for (const [body, v] of [["minnow", 27], ["rook", 36]] as const) {
    const sim = new Sim(withRamps(flat, ramps)); sim.level = 1; for (const b of town.blocks) if (Math.hypot(b.x - r.x, b.z - r.z) < 240) sim.addBlock(b); for (const q of ramps) { const m = rampMesh(q); sim.addMesh(m.points, m.index); }
    const c = sim.addCar(BODIES[body], BODIES[body].spec, 0, 0, 0), w = new FeatWatch(land, ramps), said: Said[] = []; sim.place(c, r.x - r.sin * 75, r.z - r.cos * 75, r.turn, v); c.car.gear = 3; let blow = 0, hop = 0, landed = false;
    for (let k = 0; k < 6.5 / DT; k++) { c.input.throttle = k < 300 ? 0.6 : 0; c.input.brake = said.some((x) => x.at === "end") ? 0.5 : 0; sim.step(); for (const h of sim.hits) if (Math.abs(h.from[1]) < 0.7) blow = Math.max(blow, h.power); if (k % 4 === 0) said.push(...w.tick(DT * 4, move(c))); landed ||= said.some((x) => x.at === "end"); if (landed) hop = Math.max(hop, c.body.position[1] - flat(c.body.position[0], c.body.position[2], spot).y); }
    expect(hop, `${r.feat.id} ${body} bounces`).toBeLessThan(0.9); const end = said.find((x) => x.at === "end" && x.feat === r.feat); expect(end, `${r.feat.id} ${body}: ${JSON.stringify(said)}`).toBeTruthy(); expect(starsFor(r.feat, (end as { value: number }).value), `${r.feat.id} ${body}`).toBeGreaterThanOrEqual(body === "rook" ? 2 : 1); expect(move(c).upright).toBe(true); expect(blow, `${r.feat.id} ${body}`).toBeLessThan(2); sim.free();
  }
}, 60_000);
test("cameras, bends and stretches count from both ends", () => {
  const w = new FeatWatch(land, ramps); for (const s of w.list) for (const way of [1, -1]) {
    w.drop(); const said: Said[] = [], n = s.x.length - 1, v = 20; let px = 0, pz = 0;
    // A point that slides along the middle of the road, ten metres before and after the boards too.
    const pts: [number, number][] = s.x.map((x, k) => [x, s.z[k]]); const a = pts[0], b = pts[1], y = pts[n], z = pts[n - 1], far = (p: number[], q: number[]): [number, number] => { const l = Math.hypot(p[0] - q[0], p[1] - q[1]); return [p[0] + ((p[0] - q[0]) / l) * 10, p[1] + ((p[1] - q[1]) / l) * 10]; }; pts.unshift(far(a, b)); pts.push(far(y, z)); if (way < 0) pts.reverse(); [px, pz] = pts[0];
    for (let k = 1; k < pts.length; k++) { const l = Math.hypot(pts[k][0] - px, pts[k][1] - pz), m = Math.max(1, Math.round(l / (v / 30))); for (let i = 1; i <= m; i++) said.push(...w.tick(1 / 30, { x: px + ((pts[k][0] - px) * i) / m, z: pz + ((pts[k][1] - pz) * i) / m, speed: v, angle: 30, wheels: 4, upright: true })); [px, pz] = pts[k]; }
    const end = said.find((x) => x.at === "end" && x.feat === s.feat) as { value: number } | undefined; expect(end, `${s.feat.id} ${way}`).toBeTruthy(); if (s.feat.kind === "drift") expect(end!.value).toBeGreaterThan(s.length * 0.16 * 30 * 0.9); else expect(Math.abs(end!.value - 72)).toBeLessThan(8);
  }
});
test("a car goes back to exactly the moment it was in", () => {
  const sim = new Sim(flat), c = sim.addCar(BODIES.rook, BODIES.rook.spec, -660, -160, 0.8); c.input.throttle = 1; for (let k = 0; k < 300; k++) sim.step(); const m = sim.keep(c), here = [...c.body.position], gear = c.car.gear;
  const go = () => { for (let k = 0; k < 120; k++) { c.input.steer = 0.3; sim.step(); } return [...c.body.position]; }; const one = go(); sim.back(c, m); expect(c.body.position.every((v, i) => Math.abs(v - here[i]) < 1e-3)).toBe(true); expect(c.car.gear).toBe(gear); const two = go(); expect(Math.hypot(one[0] - two[0], one[2] - two[2])).toBeLessThan(0.15); sim.free();
});
