import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { NOTHING } from "../../src/shared/online/deal.ts";
import { Friend, wait } from "../friend.ts";
import { gold, look, plates, Site } from "./site.ts";

const site = new Site(18803), { all, base, pair, person } = site;
beforeAll(() => site.open(), 60000);
afterAll(() => site.close(), 30000);

describe.concurrent("bets", () => {
  const ready = async (x: Friend, stake: "car" | "money") => { const car = x.ready[0]; x.say({ t: "join", car: car.id, stake: stake === "car" ? { ...NOTHING(), cars: [car.id] } : { ...NOTHING(), money: 100 } }); await x.till(() => !!x.view!.race?.runners.some((r) => r.id === x.id)); return car; };
  const agree = async (...f: Friend[]) => { await wait(300); for (const step of [1, 2] as const) { for (const x of f) x.say({ t: "sure", rev: x.view!.race!.rev, step }); await wait(350); } for (const x of f) await x.till(() => x.view!.race?.phase === "load", 20000); for (const x of f) x.say({ t: "loaded" }); };
  it("pays the winner once and writes it into the book", async () => {
    const { a, b } = await pair(), was = plates(a, b), sum = gold(a, b); a.say({ t: "race", circuit: "harbour", laps: 1, night: false, bet: true }); await b.till(() => !!b.view!.race); const car = await ready(a, "car"); await ready(b, "money");
    // Saying yes once is not enough, and saying it twice at once neither.
    b.say({ t: "sure", rev: b.view!.race!.rev, step: 2 }); await wait(250); expect(b.view!.race!.runners.every((r) => r.sure === 0)).toBe(true); await agree(a, b); await a.sync(true); expect(a.s.cars.some((c) => c.id === car.id)).toBe(false);
    await Promise.all([a.drive(0.72, { harm: 12 }), b.drive(0.9)]); await b.till(() => b.view!.race?.phase === "over", 30000); expect(b.view!.race!.winner).toBe(b.id); await look(a, b); expect(plates(a, b)).toEqual(was); expect(gold(a, b)).toBe(sum); const won = b.s.cars.find((c) => c.log.some((e) => e.kind === "bet" && e.text.includes("Anna")))!; expect(won.plate).toBe(car.plate); expect(won.dents.length).toBeGreaterThanOrEqual(car.dents.length);
  }, 150000);
  it("never takes a last car or a protected one", async () => {
    const a = new Friend(base, "Solo"); await a.join(); all.push(a); const b = await person("Safe", 2); b.do({ t: "protect", car: b.ready[0].id, on: true }); await b.sync(); const code = await b.room(); await a.enter(code); await b.enter(code); a.say({ t: "race", circuit: "harbour", laps: 1, night: false, bet: true }); await b.till(() => !!b.view!.race); b.say({ t: "join", car: b.ready[0].id, stake: { ...NOTHING(), cars: [b.ready[0].id] } }); await b.till(() => b.no.length > 0); expect(b.no[0]).toMatch(/protected/); a.say({ t: "offer", offer: NOTHING() }); a.say({ t: "join", car: a.s.cars[0].id, stake: { ...NOTHING(), cars: [a.s.cars[0].id] } }); await a.till(() => a.no.length > 1); expect(a.no.join()).toMatch(/last car|does not run/);
  }, 40000);
  it("lets a runner come back, and puts out whoever flies", async () => {
    const { a, b, code } = await pair(); a.say({ t: "race", circuit: "harbour", laps: 1, night: false, bet: false }); await b.till(() => !!b.view!.race); await ready(a, "money"); await ready(b, "money"); await wait(200); for (const x of [a, b]) x.say({ t: "sure", rev: x.view!.race!.rev, step: 1 }); for (const x of [a, b]) await x.till(() => x.view!.race?.phase === "load"); for (const x of [a, b]) x.say({ t: "loaded" });
    const back = (async () => { await a.till(() => a.view!.race?.phase === "go"); await wait(22000); const gate = () => a.view!.race!.runners.find((x) => x.id === a.id)!.gate; a.cut(); await wait(1500); await a.enter(code); const g = gate(); expect(g).toBeGreaterThan(3); await wait(700); a.cut(); await wait(200); await a.enter(code); expect(gate()).toBeGreaterThanOrEqual(g); })(); await Promise.all([a.drive(0.85), b.drive(1.25), back]); await a.till(() => a.view!.race?.phase === "over", 30000); const r = a.view!.race!.runners; expect(r.find((x) => x.id === b.id)!.out).toMatch(/fast|course/); expect(r.find((x) => x.id === a.id)!.time).toBeGreaterThan(20); expect(a.view!.race!.winner).toBe(a.id);
  }, 150000);
  it("four friends on a bad line finish, and one who leaves does not stop them", async () => {
    const f = await Promise.all(["Ida", "Jo", "Kai", "Lu"].map((n) => person(n, 2))), code = await f[0].room(); for (const x of f) { await x.enter(code); x.delay = 75 + Math.random() * 75; x.loss = 0.12; } const was = plates(...f), sum = gold(...f); f[0].say({ t: "race", circuit: "quarry", laps: 1, night: true, bet: true }); await f[3].till(() => !!f[3].view!.race); for (const x of f) await ready(x, "money"); await wait(400);
    for (const step of [1, 2] as const) { for (const x of f) x.say({ t: "sure", rev: x.view!.race!.rev, step }); await wait(700); } for (const x of f) await x.till(() => x.view!.race?.phase === "load", 20000); for (const x of f) x.say({ t: "loaded" }); await Promise.all([f[0].drive(0.75), f[1].drive(0.9), f[2].drive(0.8), f[3].drive(0.85, { stop: 0.5 }).then(() => f[3].cut())]);
    /* The public server keeps a lost seat for 60 seconds, the local one for 3. */ await f[0].till(() => f[0].view!.race?.phase === "over", process.env.SITE ? 90000 : 30000); expect(f[0].view!.race!.winner).toBe(f[1].id); expect(f[0].view!.race!.runners.find((r) => r.id === f[3].id)!.out).toBe("left"); await look(...f); expect(plates(...f)).toEqual(was); expect(gold(...f)).toBe(sum); expect(f[1].s.money).toBeGreaterThan(f[0].s.money - 1e6);
  }, 240000);
});
