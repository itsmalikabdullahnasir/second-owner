import { gradeOf, runs, worth } from "../src/shared/game/cars.ts";
import { apply, has, newCareer, nextStep, room, TOOLS, type Action, type State } from "../src/shared/game/career.ts";
import { EVENTS, LIMIT } from "../src/shared/game/events.ts";
import { Dice } from "../src/shared/game/random.ts";
import { PARTS } from "../src/shared/parts.ts";

/** Players made of habits: they live whole careers in a second. */
export interface Habit { name: string; care: number; races: number; skill: number; tells: boolean; hours: number; auction: number; jobs: number; greedy: number }
export const HABITS: Habit[] = [
  { name: "careful restorer", care: 0.92, races: 0.1, skill: 0.4, tells: true, hours: 9, auction: 0.4, jobs: 0.2, greedy: 1.05 },
  { name: "quick flipper", care: 0.55, races: 0, skill: 0, tells: false, hours: 9, auction: 0.8, jobs: 0, greedy: 1.25 },
  { name: "racer", care: 0.75, races: 0.8, skill: 0.6, tells: true, hours: 10, auction: 0.4, jobs: 0.1, greedy: 1.0 },
  { name: "bad racer", care: 0.7, races: 0.8, skill: 0.08, tells: true, hours: 10, auction: 0.3, jobs: 0.3, greedy: 1.0 },
  { name: "beginner", care: 0.45, races: 0.3, skill: 0.15, tells: true, hours: 5, auction: 0.2, jobs: 0.5, greedy: 1.4 },
  { name: "driver for others", care: 0.6, races: 0, skill: 0, tells: true, hours: 9, auction: 0, jobs: 1, greedy: 0.95 },
];

export function live(seed: number, h: Habit, days: number, diary?: (line: string) => void) {
  let s: State = newCareer(seed); const d = new Dice(seed * 77 + 5), track = { low: 0, tools: {} as Record<string, number>, maxDay: 0 };
  const go = (a: Action) => { const r = apply(s, a); if (r.ok) s = r.state; diary?.(`${s.day} ${s.hour}h ${s.money} ${JSON.stringify(a).slice(0, 110)} ${r.ok ? "" : "NO " + r.why}`); return r.ok; };
  const next = (c: State["cars"][number]) => { const st = nextStep(c); return st === "polish" && s.steps[c.id]?.polish ? (c.apart ? "refit" as const : null) : st; };
  for (let day = 0; day < days; day++) {
    for (let k = 0; k < 14 && s.hour < 8 + h.hours; k++) {
      const before = s.rolls;
      for (const w of [...s.waiting]) go({ t: "heard", id: w });
      const car = s.cars.find((c) => next(c) || !runs(c));
      if (d.chance(h.jobs) && s.jobs.length && s.money < 1500) go({ t: "job", id: s.jobs[0].id, ok: d.chance(0.7 + h.skill * 0.3) });
      else if (car) {
        const st = next(car);
        const dead = (["battery", "engine", "carb", "gearbox", "tyres", "brakes"] as const).find((x) => car.parts[x].c < 35);
        if (dead) { const u = s.shelf.find((x) => PARTS.find((p) => p.id === x.id)!.slot === dead && x.c > 50); if (u) go({ t: "fit", car: car.id, uid: u.uid }); else if (!go({ t: "overhaul", car: car.id, slot: dead })) go({ t: "job", id: s.jobs[0]?.id ?? "", ok: true }); }
        else if (st) { const q = Math.min(1, Math.max(0, h.care + d.between(-0.12, 0.1))); if (!go({ t: "work", car: car.id, step: st, q, coat: { colour: "#a3271f", finish: "gloss" } }) && s.jobs.length) go({ t: "job", id: s.jobs[0].id, ok: true }); }
        else go({ t: "start", car: car.id });
      }
      const ready = s.cars.filter((c) => !c.apart && runs(c) && !next(c));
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
      const tool = TOOLS.find((t) => !has(s, t.id) && (t.rep ?? 0) <= s.rep && (!t.needs || has(s, t.needs)) && t.price < s.money * 0.45);
      if (tool && go({ t: "tool", id: tool.id })) track.tools[tool.id] = s.day;
      if (before === s.rolls) { if (s.cars.length && d.chance(0.12) && s.money < 60) go({ t: "scrap", car: s.cars[0].id }); break; }
      if (!(s.money >= 0) || !Number.isFinite(s.money)) throw new Error(`money is ${s.money}`);
    }
    go({ t: "sleep" });
  }
  return { s, track };
}
export const wealth = (s: State) => s.money + s.cars.reduce((t, c) => t + worth(c, s.day), 0) + TOOLS.filter((t) => has(s, t.id)).reduce((t, x) => t + x.price, 0);

