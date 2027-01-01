import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { Friend, wait } from "../friend.ts";
import { gold, look, plates, Site } from "./site.ts";

const site = new Site(18802), { base, pair, person } = site;
beforeAll(() => site.open(), 60000);
afterAll(() => site.close(), 30000);

describe.concurrent("the table", () => {
  it("trades a car for money, and the log book travels", async () => {
    const { a, b } = await pair(), was = plates(a, b), sum = gold(a, b), car = a.s.cars[1], price = Math.min(300, b.s.money); a.say({ t: "sit", who: b.id }); await b.till(() => !!b.view!.table); a.say({ t: "offer", offer: { money: 0, cars: [car.id], parts: [] } }); b.say({ t: "offer", offer: { money: price, cars: [], parts: [] } }); await a.till(() => a.view!.table!.offers[a.id].cars.length === 1 && a.view!.table!.offers[b.id].money === price);
    // Any change clears both hands.
    b.say({ t: "nod", rev: b.view!.table!.rev }); await a.till(() => a.view!.table!.nods.length === 1); b.say({ t: "offer", offer: { money: price - 50, cars: [], parts: [] } }); await a.till(() => a.view!.table!.offers[b.id].money === price - 50); expect(a.view!.table!.nods).toEqual([]);
    a.say({ t: "nod", rev: a.view!.table!.rev - 1 }); await a.till(() => a.no.length > 0); expect(a.view!.table!.nods).toEqual([]);
    a.say({ t: "nod", rev: a.view!.table!.rev }); b.say({ t: "nod", rev: a.view!.table!.rev }); await a.till(() => a.states > 0 && b.states > 0); await look(a, b);
    expect(plates(a, b)).toEqual(was); expect(gold(a, b)).toBe(sum); const got = b.s.cars.find((c) => c.plate === car.plate && c.year === car.year)!; expect(got.log[got.log.length - 1]).toMatchObject({ kind: "sold", by: "Ben", price: price - 50 }); expect(got.log[0]).toEqual(car.log[0]); expect(new Set(b.s.cars.map((c) => c.id)).size).toBe(b.s.cars.length);
  }, 40000);
  it("does not sell the same car at two tables at once", async () => {
    const { a, b } = await pair(), c = await person("Cleo", 2), twin = new Friend(base, "x"); Object.assign(twin, { id: a.id, key: a.key }); const code = await c.room(); await c.enter(code); await twin.enter(code); await c.till(() => c.view!.members.length === 2); const was = plates(a, b, c), sum = gold(a, b, c), car = a.s.cars[1].id;
    a.say({ t: "sit", who: b.id }); twin.say({ t: "sit", who: c.id }); await b.till(() => !!b.view!.table); await c.till(() => !!c.view!.table); for (const x of [a, twin]) x.say({ t: "offer", offer: { money: 0, cars: [car], parts: [] } }); for (const x of [b, c]) x.say({ t: "offer", offer: { money: 20, cars: [], parts: [] } }); await b.till(() => b.view!.table!.rev === 3); await c.till(() => c.view!.table!.rev === 3);
    for (const x of [a, b, twin, c]) for (let k = 0; k < 4; k++) x.say({ t: "nod", rev: 3 }); await wait(2500); await look(a, b, c); expect(plates(a, b, c)).toEqual(was); expect(gold(a, b, c)).toBe(sum); expect(b.s.cars.length + c.s.cars.length).toBe(5); twin.cut();
  }, 40000);
  it("loses and copies nothing when the line is cut at any step", async () => {
    await Promise.all([0, 1, 2, 3, 4].map(async (step) => {
      const { a, b, code } = await pair(), was = plates(a, b), sum = gold(a, b), cut = () => { (step % 2 ? a : b).cut(); }; a.say({ t: "sit", who: b.id }); await b.till(() => !!b.view!.table); if (step === 0) cut();
      a.say({ t: "offer", offer: { money: 0, cars: [a.s.cars[1].id], parts: [] } }); await wait(300); if (step === 1) cut(); b.say({ t: "offer", offer: { money: 33, cars: [], parts: [] } }); await wait(300); if (step === 2) cut();
      const rev = (a.ws ? a : b).view!.table?.rev ?? 0; a.say({ t: "nod", rev }); await wait(step === 4 ? 0 : 150); if (step === 3) cut(); b.say({ t: "nod", rev }); if (step === 4) { await wait(8); a.cut(); b.cut(); } await wait(2200);
      if (!a.ws) await a.enter(code); if (!b.ws) await b.enter(code); await look(a, b); expect(plates(a, b)).toEqual(was); expect(gold(a, b)).toBe(sum);
    }));
  }, 60000);
});
