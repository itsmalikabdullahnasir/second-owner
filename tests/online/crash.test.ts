import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { NOTHING } from "../../src/shared/online/deal.ts";
import { wait } from "../friend.ts";
import { gold, look, plates, SITE, Site } from "./site.ts";

const site = new Site(18805), { pair } = site;
beforeAll(() => site.open(), 60000);
afterAll(() => site.close(), 30000);

describe.skipIf(!!SITE)("a server that falls over", () => {
  it("keeps the clock of the race and gives the stakes back", async () => {
    const { a, b, code } = await pair(), was = plates(a, b), sum = gold(a, b); a.say({ t: "race", circuit: "harbour", laps: 1, night: false, bet: true }); await b.till(() => !!b.view!.race); for (const x of [a, b]) { const c = x.ready[0]; x.say({ t: "join", car: c.id, stake: { ...NOTHING(), cars: [c.id] } }); await x.till(() => x.view!.race!.runners.some((r) => r.id === x.id)); } await wait(300); for (const step of [1, 2] as const) { for (const x of [a, b]) x.say({ t: "sure", rev: x.view!.race!.rev, step }); await wait(300); } await a.till(() => a.view!.race?.phase === "load"); a.say({ t: "loaded" }); await wait(300); await look(a, b); expect(plates(a, b).length).toBe(was.length - 2);
    await site.stop(); a.ws = b.ws = null; await site.start(); await a.enter(code); expect(a.view!.race?.phase).toBe("load"); // Ben never comes back: his chair is given away, the race is called off, and the cars go home.
    await a.till(() => a.view!.race?.phase === "over", 90000); await wait(500); await look(a, b); expect(plates(a, b)).toEqual(was); expect(gold(a, b)).toBe(sum);
  }, 150000);
});
