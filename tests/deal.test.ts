import { describe, expect, it } from "vitest";
import { buildLand } from "../src/shared/world/land.ts";
import { buildTrack } from "../src/shared/race/track.ts";
import { apply, newCareer, type State } from "../src/shared/game/career.ts";
import { FAULTS, type FaultKind } from "../src/shared/game/cars.ts";
import { NOTHING, shown, swap } from "../src/shared/online/deal.ts";
import { gates } from "../src/shared/online/gates.ts";
import { pack, unpack } from "../src/shared/online/motion.ts";
import { CIRCUIT_IDS } from "../src/shared/online/talk.ts";

const life = (seed: number, f: (s: State) => void = () => {}) => { const s = structuredClone(newCareer(seed, `P${seed}`)); f(s); return s; };
describe("rules between two garages", () => {
  it("has the same points along the road as the tracks of today", () => { const land = buildLand(); for (const id of CIRCUIT_IDS) { const t = buildTrack(land, id), g = gates[id]; expect(Math.abs(g.length - t.length)).toBeLessThan(2); for (const [k, p] of g.at.entries()) { const i = Math.round(((k + 1) / g.at.length) * t.count) % t.count; expect(Math.hypot(p[0] - t.x[i], p[1] - t.z[i])).toBeLessThan(0.2); } } }, 30000);
  it("packs and unpacks a moving car", () => { const m = { seat: 2, t: 1798800000123, p: [1, 2.5, -700.25], q: [0, 0.6, 0, 0.8], v: [-40, 0.5, 61], steer: -0.4, rpm: 6100, gear: -1, throttle: 0.5, brake: true, lights: true, horn: false } as const, r = unpack(pack({ ...m, p: [...m.p], q: [...m.q], v: [...m.v] }))!; expect(r.t).toBe(m.t); expect(r.gear).toBe(-1); expect(r.brake).toBe(true); r.v.forEach((v, k) => expect(v).toBeCloseTo(m.v[k], 1)); r.q.forEach((v, k) => expect(v).toBeCloseTo(m.q[k], 3)); expect(unpack(new ArrayBuffer(12))).toBeNull(); });
  it("keeps both garages as they were when anything is wrong", () => {
    const a = life(1, (s) => { s.money = 500; }), b = life(2, (s) => { s.money = 10; }), was = JSON.stringify([a, b]), car = a.cars[0].id, bad = [swap(a, b, NOTHING(), NOTHING()), swap(a, b, { ...NOTHING(), money: 501 }, NOTHING()), swap(a, b, { ...NOTHING(), money: -5 }, NOTHING()), swap(a, b, { ...NOTHING(), money: 0.5 }, NOTHING()), swap(a, b, { ...NOTHING(), cars: [car, car] }, NOTHING()), swap(a, b, { ...NOTHING(), cars: ["c999"] }, NOTHING()), swap(a, b, { ...NOTHING(), parts: ["u999"] }, NOTHING())]; for (const r of bad) expect(typeof r).toBe("string"); expect(JSON.stringify([a, b])).toBe(was);
    const safe = life(3, (s) => { s.cars[0].safe = true; }); expect(swap(safe, b, { ...NOTHING(), cars: [safe.cars[0].id] }, NOTHING())).toMatch(/protected/);
  });
  it("gives a traded car a new number and lets the garage go on", () => { const a = life(4, (s) => { s.money = 500; }), b = life(5, (s) => { s.money = 900; s.tools = [...s.tools, "yard"]; }), r = swap(a, b, { ...NOTHING(), cars: [a.cars[0].id] }, { ...NOTHING(), money: 400 }); if (typeof r === "string") throw new Error(r); expect(r.a.cars.length + r.b.cars.length).toBe(a.cars.length + b.cars.length); expect(r.a.money + r.b.money).toBe(1400); expect(new Set(r.b.cars.map((c) => c.id)).size).toBe(r.b.cars.length); expect(r.b.cars.at(-1)!.log.at(-1)!.text).toContain("P4"); const next = apply(r.a, { t: "sleep" }); expect(next.ok).toBe(true); });
  it("does not tell a friend about a fault nobody has found", () => { const a = life(6, (s) => { s.cars[0].faults = [{ kind: Object.keys(FAULTS)[0] as FaultKind, known: false }]; }), v = shown(a.cars[0]); expect(v.faults).toEqual([]); expect(v.dark).toBe(true); });
});
