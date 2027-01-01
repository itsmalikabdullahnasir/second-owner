import { describe, expect, it } from "vitest";
import { HABITS, live, wealth } from "./bots.ts";
import { blockers, gradeOf, specOf, worth, type Car } from "../src/shared/game/cars.ts";
import { apply, newCareer, nextStep, overhaulPrice, type Action, type State } from "../src/shared/game/career.ts";
import { EVENTS, fieldOf, LIMIT } from "../src/shared/game/events.ts";
import { rivalCar } from "../src/shared/game/field.ts";
import { Dice } from "../src/shared/game/random.ts";
import { PARTS, SLOTS, STANDARD } from "../src/shared/parts.ts";
import { BODIES, BODY_IDS } from "../src/shared/bodies.ts";

describe("hundreds of lives", () => {
  for (const h of HABITS) it(h.name, () => {
    const n = 36, days = 45, end: number[] = [], first: number[] = [], sold: number[] = [];
    for (let k = 0; k < n; k++) { const { s, track } = live(k + 1, h, days); end.push(wealth(s)); sold.push(s.count.sold); first.push(Math.min(99, ...Object.values(track.tools))); }
    end.sort((a, b) => a - b); first.sort((a, b) => a - b);
    console.log(h.name.padEnd(18), "poorest", end[0], "middle", end[n / 2], "richest", end[n - 1], "| first tool on day", first[n / 2], "worst", first[n - 1], "| sold", sold.reduce((a, b) => a + b) / n);
    expect(end[0], "nobody gets stuck").toBeGreaterThan(300);
    expect(end[n - 1], "no endless money").toBeLessThan(260000);
    expect(end[n / 2]).toBeGreaterThan(900);
  }, 60000);
});

describe("the next step", () => {
  it("lets a new player drive at once, and pay for all the fast work", () => {
    for (let k = 0; k < 60; k++) {
      const go = (s: State, a: Action) => { const r = apply(s, a); if (!r.ok) throw new Error(r.why); return r.state; }; let s = newCareer(k + 1);
      s = go(s, { t: "fit", car: "c0", uid: s.shelf[0].uid }); expect(blockers(s.cars[0]), "only the battery was flat").toEqual([]); s = go(s, { t: "start", car: "c0" }); expect(s.cars[0].alive).toBe(true);
      for (let n = 0; n < 16; n++) { const st = nextStep(s.cars[0]); if (!st) break; s = go(s, { t: "work", car: "c0", step: st, q: 0.9 }); }
      expect(nextStep(s.cars[0])).toBeNull(); expect(s.cars[0].apart).toBe(false); expect(s.money).toBeGreaterThan(50);
    }
  });
  it("always comes to an end, however badly somebody works", () => {
    for (let k = 0; k < 120; k++) for (const care of [0.35, 0.6, 0.85, 1]) {
      let s = newCareer(k + 1); const d = new Dice(k * 7 + 1), id = s.cars[0].id, done: string[] = [];
      for (let day = 0; day < 6; day++) {
        for (let n = 0; n < 40; n++) { s.money = 9000; const c = s.cars.find((x) => x.id === id)!, st = nextStep(c); if (!st) break; done.push(st); const r = apply(s, { t: "work", car: id, step: st, q: Math.min(1, care + d.between(-0.1, 0.1)) }); if (!r.ok) throw new Error(`${st}: ${r.why}`); s = r.state; if (n === 39) throw new Error(`seed ${k + 1}, care ${care}: ${done.slice(-12).join(" ")}`); }
        expect(s.cars.find((x) => x.id === id)!.apart).toBe(false); const r = apply(s, { t: "sleep" }); if (r.ok) s = r.state;
      }
    }
  });
});

describe("the grid", () => {
  it("keeps to the class, and has somebody to beat and somebody to chase", () => {
    for (const e of EVENTS.filter((x) => x.field)) for (let day = 1; day <= 40; day++) {
      const all = fieldOf(e, day).map((o) => gradeOf(rivalCar(o, e.grade, day)).score); expect(all).toHaveLength(e.field);
      for (const s of all) expect(s, `${e.id} day ${day}`).toBeLessThanOrEqual(LIMIT[e.grade]);
      const low = { D: 0, C: LIMIT.D, B: LIMIT.C, A: LIMIT.B }[e.grade]; if (e.kind === "lap" && low) { expect(Math.min(...all), `${e.id} day ${day}: somebody to beat`).toBeLessThan(low * 1.2); expect(Math.max(...all), `${e.id} day ${day}: somebody to chase`).toBeGreaterThan(low * 1.1); }
    }
  });
});

describe("prices", () => {
  it("never pay for buying and selling the same car", () => {
    for (let k = 0; k < 200; k++) {
      let s = newCareer(k + 1); s.money = 50000; const start = s.money + 0;
      const r = apply(s, { t: "yard" }); if (!r.ok) continue; s = r.state; const id = s.cars[1].id, q = apply(s, { t: "scrap", car: id }); expect(q.ok).toBe(true); if (q.ok) expect(q.state.money).toBeLessThan(start);
    }
    for (const p of PARTS) if (p.price) { let s = newCareer(3); s.money = 20000; const a = apply(s, { t: "buyPart", id: p.id }); if (!a.ok) throw new Error(a.why); s = a.state; const b = apply(s, { t: "sellPart", uid: s.shelf[s.shelf.length - 1].uid }); expect(b.ok && b.state.money).toBeLessThan(20000); }
  });
  it("rebuilding a part costs more than it brings back at the shop", () => { for (const p of PARTS) if (p.price > 30) for (const c of [5, 30, 60]) expect(overhaulPrice(p.id, c, 96)).toBeGreaterThan(p.price * 0.45 * (96 - c) / 100 * 0.9); });
  it("a player without anything can always go on", () => {
    let s = newCareer(9); s.money = 0; s.cars = []; const r = apply(s, { t: "yard" }); expect(r.ok).toBe(true); s = newCareer(9); s.money = 0; const j = apply(s, { t: "job", id: s.jobs[0].id, ok: true }); expect(j.ok && j.state.money).toBeGreaterThan(50);
  });
  it("same life, same result", () => { const a = live(5, HABITS[2], 12).s, b = live(5, HABITS[2], 12).s; expect(JSON.stringify(a)).toBe(JSON.stringify(b)); });
});

const freeze = <T>(v: T): T => { if (v && typeof v === "object" && !Object.isFrozen(v)) { Object.freeze(v); Object.values(v).forEach(freeze); } return v; };
it("an action never touches the state it started from", () => {
  let s = freeze(newCareer(11)); const go = (a: Action) => { const r = apply(s, a); if (r.ok) s = freeze(r.state); };
  const d = new Dice(3);
  for (let k = 0; k < 400; k++) {
    if (s.money < 3000) s = freeze({ ...s, money: 9000, rep: 60, pages: [], tools: ["hoist", "yard", "lift", "show", "pia"] });
    const c = d.pick(s.cars.length ? s.cars : [{ id: "none", body: "minnow" } as Car]), st = nextStep(c.skin ? c : newCareer(1).cars[0]) ?? "wash", l = s.lots[0], f = { dents: [{ x: 60, y: 50, z: 100, nx: -1, nz: 0, r: 20, d: 5 }], km: 3 };
    go(d.pick<Action>([{ t: "work", car: c.id, step: st, q: 0.8, by: "pia" }, { t: "work", car: c.id, step: st, q: 0.8 }, { t: "overhaul", car: c.id, slot: "engine" }, { t: "overhaul", car: c.id, slot: "battery" }, { t: "start", car: c.id }, { t: "yard" }, { t: "sleep" }, { t: "look", lot: l?.id ?? "", spot: "engine" }, { t: "bid", lot: l?.id ?? "", price: 8000 }, { t: "buyPart", id: "turbo-small" }, { t: "fit", car: c.id, uid: s.shelf[0]?.uid ?? "" }, { t: "tune", car: c.id, setup: { final: 2, height: 0, front: 0, rear: 0, bias: 0, tyres: 0, wing: 5 } }, { t: "show", who: s.people[0]?.id ?? "", car: c.id, tell: true }, { t: "ask", price: 3000 }, { t: "take" }, { t: "bye" }, { t: "enter", event: "drift-docks", car: c.id }, { t: "race", place: 1, time: 60, points: 6000, touches: 0, helps: 2, harm: f }, { t: "duel", rival: d.pick(["nell", "ivo", "maud"]), car: c.id, stake: d.pick(["money", "car"]), won: d.chance(0.6), time: 90, touches: 0, harm: f }, { t: "find", spot: "nets" }, { t: "drive", car: c.id, harm: f }, { t: "scrap", car: c.id }]));
  }
  expect(s.day).toBeGreaterThan(5);
});

describe("parts", () => {
  it("there are at least sixty, each with real numbers behind it", () => { expect(PARTS.length).toBeGreaterThanOrEqual(60); expect(new Set(PARTS.map((p) => p.id)).size).toBe(PARTS.length); });
  it("no combination breaks the car", () => {
    const d = new Dice(4), base = newCareer(1).cars[0];
    for (let k = 0; k < 3000; k++) {
      const body = d.pick(BODY_IDS), car: Car = { ...structuredClone(base), body };
      for (const slot of SLOTS) { const l = PARTS.filter((p) => p.slot === slot && (!p.fits || p.fits.includes(body))); car.parts[slot] = { id: d.pick(l).id, c: d.int(3, 100) }; }
      car.setup = { final: d.int(-10, 10), height: d.int(-40, 40), front: d.int(-10, 10), rear: d.int(-10, 10), bias: d.int(-10, 10), tyres: d.int(-10, 10), wing: d.int(0, 10) };
      const s = specOf(car), numbers = JSON.stringify(s); expect(numbers).not.toMatch(/null|NaN/);
      expect(s.mass).toBeGreaterThan(600); expect(s.mass).toBeLessThan(2100); expect(s.a).toBeGreaterThan(0.4); expect(s.b).toBeGreaterThan(0.4); expect(s.grip[0]).toBeGreaterThan(0.5); expect(s.grip[1]).toBeLessThan(1.6); expect(s.cg).toBeGreaterThan(0.25);
    }
  });
  it("factory cars sit in sensible classes", () => { const base = newCareer(1).cars[0]; const l = Object.keys(BODIES).map((b) => { const c = { ...structuredClone(base), body: b as Car["body"] }; for (const slot of SLOTS) c.parts[slot] = { id: STANDARD[slot], c: 100 }; return [b, gradeOf(c).score, gradeOf(c).letter, worth(c, 3)]; }); console.log(JSON.stringify(l)); expect(l[0][2]).toBe("D"); expect(l[3][2]).toBe("A"); });
});
