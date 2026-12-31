import { describe, expect, it } from "vitest";
import { gradeOf, runs, specOf, worth, type Car } from "../src/shared/game/cars.ts";
import { apply, has, newCareer, nextStep, overhaulPrice, room, TOOLS, type Action, type State } from "../src/shared/game/career.ts";
import { EVENTS, LIMIT } from "../src/shared/game/events.ts";
import { Dice } from "../src/shared/game/random.ts";
import { PARTS, SLOTS, STANDARD } from "../src/shared/parts.ts";
import { BODIES } from "../src/shared/bodies.ts";

interface Habit { name: string; care: number; races: number; skill: number; tells: boolean; hours: number; auction: number; jobs: number; greedy: number }
const HABITS: Habit[] = [
  { name: "careful restorer", care: 0.92, races: 0.1, skill: 0.4, tells: true, hours: 9, auction: 0.4, jobs: 0.2, greedy: 1.05 },
  { name: "quick flipper", care: 0.55, races: 0, skill: 0, tells: false, hours: 9, auction: 0.8, jobs: 0, greedy: 1.25 },
  { name: "racer", care: 0.75, races: 0.8, skill: 0.6, tells: true, hours: 10, auction: 0.4, jobs: 0.1, greedy: 1.0 },
  { name: "bad racer", care: 0.7, races: 0.8, skill: 0.08, tells: true, hours: 10, auction: 0.3, jobs: 0.3, greedy: 1.0 },
  { name: "beginner", care: 0.45, races: 0.3, skill: 0.15, tells: true, hours: 5, auction: 0.2, jobs: 0.5, greedy: 1.4 },
  { name: "driver for others", care: 0.6, races: 0, skill: 0, tells: true, hours: 9, auction: 0, jobs: 1, greedy: 0.95 },
];

function live(seed: number, h: Habit, days: number) {
  let s: State = newCareer(seed); const d = new Dice(seed * 77 + 5), track = { low: 0, tools: {} as Record<string, number>, maxDay: 0 };
  const go = (a: Action) => { const r = apply(s, a); if (r.ok) s = r.state; return r.ok; };
  for (let day = 0; day < days; day++) {
    for (let k = 0; k < 14 && s.hour < 8 + h.hours; k++) {
      const before = JSON.stringify([s.money, s.hour, s.cars.length]);
      for (const w of [...s.waiting]) go({ t: "heard", id: w });
      const car = s.cars.find((c) => (nextStep(c) && !(nextStep(c) === "polish" && s.steps[c.id]?.polish)) || !runs(c));
      if (d.chance(h.jobs) && s.jobs.length && s.money < 1500) go({ t: "job", id: s.jobs[0].id, ok: d.chance(0.7 + h.skill * 0.3) });
      else if (car) {
        const st = nextStep(car);
        const dead = (["battery", "engine", "carb", "gearbox", "tyres", "brakes"] as const).find((x) => car.parts[x].c < 35);
        if (dead) { const u = s.shelf.find((x) => PARTS.find((p) => p.id === x.id)!.slot === dead && x.c > 50); if (u) go({ t: "fit", car: car.id, uid: u.uid }); else if (!go({ t: "overhaul", car: car.id, slot: dead })) go({ t: "job", id: s.jobs[0]?.id ?? "", ok: true }); }
        else if (st && !(st === "polish" && s.steps[car.id]?.polish)) { const q = Math.min(1, Math.max(0, h.care + d.between(-0.12, 0.1))); if (!go({ t: "work", car: car.id, step: st, q, coat: { colour: "#a3271f", finish: "gloss" } }) && s.jobs.length) go({ t: "job", id: s.jobs[0].id, ok: true }); }
        else go({ t: "start", car: car.id });
      }
      const ready = s.cars.filter((c) => !c.apart && runs(c) && !nextStep(c));
      for (const c of ready) if (!c.alive) go({ t: "start", car: c.id });
      if (ready.length && d.chance(h.races)) { const e = d.pick(EVENTS.filter((x) => x.kind === "lap" && x.rep <= s.rep && gradeOf(ready[0]).score <= LIMIT[x.grade])); if (e && go({ t: "enter", event: e.id, car: ready[0].id })) go({ t: "race", place: d.chance(h.skill) ? 1 : d.int(2, 5), time: 120, points: 0, touches: d.int(0, 2), helps: 0, harm: { dents: d.chance(0.3) ? [{ x: 60, y: 60, z: 150, nx: -1, nz: 0, r: 20, d: d.int(2, 12) }] : [], km: 4 } }); }
      for (const p of s.people) for (const c of ready.filter((x) => s.cars.includes(x) && !x.safe)) {
        if (!s.people.includes(p) || !s.cars.some((x) => x.id === c.id)) continue;
        if (!go({ t: "show", who: p.id, car: c.id, tell: h.tells })) continue;
        const aim = worth(c, s.day) * h.greedy;
        for (let t = 0; t < 5 && s.talk && !s.talk.over; t++) if (s.talk.offer > c.paid * 1.05 && (s.talk.offer >= aim * 0.97 || t > 1)) go({ t: "take" }); else go({ t: "ask", price: Math.max(50, aim * (1.1 - t * 0.06)) });
        go({ t: "bye" });
      }
      if (s.cars.length < room(s) && s.money > 250) {
        const l = s.lots.map((x) => ({ x, need: Math.max(...x.bidders.map((b) => b.limit)) + 10 })).filter((x) => x.need < s.money * 0.75 && x.need < worth(x.x.car, s.day) * 1.02).sort((a, b) => a.need - b.need)[0];
        if (l && d.chance(h.auction)) go({ t: "bid", lot: l.x.id, price: Math.max(l.need, l.x.start) }); else if (s.yard && s.yard.price < s.money * 0.8) go({ t: "yard" });
      }
      if (!s.cars.length) go({ t: "yard" });
      const next = TOOLS.find((t) => !has(s, t.id) && (t.rep ?? 0) <= s.rep && (!t.needs || has(s, t.needs)) && t.price < s.money * 0.45);
      if (next && go({ t: "tool", id: next.id })) track.tools[next.id] = s.day;
      if (before === JSON.stringify([s.money, s.hour, s.cars.length])) { if (s.cars.length && d.chance(0.12) && s.money < 60) go({ t: "scrap", car: s.cars[0].id }); break; }
      expect(s.money).toBeGreaterThanOrEqual(0);
      expect(Number.isFinite(s.money)).toBe(true);
    }
    go({ t: "sleep" });
  }
  return { s, track };
}
const wealth = (s: State) => s.money + s.cars.reduce((t, c) => t + worth(c, s.day), 0) + TOOLS.filter((t) => has(s, t.id)).reduce((t, x) => t + x.price, 0);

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
      const body = d.pick(["minnow", "corrin", "drover", "kestrel"] as const), car: Car = { ...structuredClone(base), body };
      for (const slot of SLOTS) { const l = PARTS.filter((p) => p.slot === slot && (!p.fits || p.fits.includes(body))); car.parts[slot] = { id: d.pick(l).id, c: d.int(3, 100) }; }
      car.setup = { final: d.int(-10, 10), height: d.int(-40, 40), front: d.int(-10, 10), rear: d.int(-10, 10), bias: d.int(-10, 10), tyres: d.int(-10, 10), wing: d.int(0, 10) };
      const s = specOf(car), numbers = JSON.stringify(s); expect(numbers).not.toMatch(/null|NaN/);
      expect(s.mass).toBeGreaterThan(600); expect(s.mass).toBeLessThan(2100); expect(s.a).toBeGreaterThan(0.4); expect(s.b).toBeGreaterThan(0.4); expect(s.grip[0]).toBeGreaterThan(0.5); expect(s.grip[1]).toBeLessThan(1.6); expect(s.cg).toBeGreaterThan(0.25);
    }
  });
  it("factory cars sit in sensible classes", () => { const base = newCareer(1).cars[0]; const l = Object.keys(BODIES).map((b) => { const c = { ...structuredClone(base), body: b as Car["body"] }; for (const slot of SLOTS) c.parts[slot] = { id: STANDARD[slot], c: 100 }; return [b, gradeOf(c).score, gradeOf(c).letter, worth(c, 3)]; }); console.log(JSON.stringify(l)); expect(l[0][2]).toBe("D"); expect(l[3][2]).toBe("A"); });
});
