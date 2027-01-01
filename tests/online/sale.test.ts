import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { worth } from "../../src/shared/game/cars.ts";
import { wait } from "../friend.ts";
import { gold, look, Site } from "./site.ts";

const site = new Site(18804), { pair } = site;
beforeAll(() => site.open(), 60000);
afterAll(() => site.close(), 30000);

describe("the auction among friends", () => {
  it("sells every car once and takes the money once", async () => {
    const { a, b } = await pair(); await look(a, b); const cars = [a.s.cars.length, b.s.cars.length]; a.say({ t: "sale" }); await b.till(() => !!b.view!.sale); for (const s of ["engine", "under", "carpet", "doors", "boot"] as const) a.say({ t: "look", spot: s }); await a.till(() => a.no.length > 0); expect(a.view!.sale!.seen.length).toBe(4); expect(b.view!.sale!.seen.length).toBe(0); expect(JSON.stringify(b.view)).not.toContain("limit");
    await a.till(() => a.view!.sale!.phase === "bid", 45000); const sums = gold(a, b); let last = 0; while (a.view!.sale!.phase === "bid" && a.view!.sale!.k === 0) { const s = a.view!.sale!, want = s.price ? s.price + Math.max(10, Math.round((s.price * 0.06) / 10) * 10) : s.lot.start; if (want !== last && s.top !== a.id && s.top !== b.id && want < 1200) { last = want; a.say({ t: "bid", price: want }); b.say({ t: "bid", price: want }); } await wait(60); }
    await wait(500); await look(a, b); const s = a.view!.sale!, more = a.s.cars.length + b.s.cars.length - cars[0] - cars[1]; if (s.top === a.id || s.top === b.id) { expect(more).toBe(1); expect(sums - gold(a, b)).toBe(s.price); } else { expect(more).toBe(0); expect(gold(a, b)).toBe(sums); } expect(worth(a.s.cars[0], 1)).toBeGreaterThan(0);
  }, 180000);
});
