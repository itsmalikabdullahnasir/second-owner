import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { Friend } from "../friend.ts";
import { Site } from "./site.ts";

const site = new Site(18801), { all, base, person } = site;
beforeAll(() => site.open(), 60000);
afterAll(() => site.close(), 30000);

describe.concurrent("the book", () => {
  it("repeats a whole career and comes to the same sum", async () => { const a = new Friend(base, "Long"); a.work(4, 40); const local = JSON.stringify(a.s); await a.join(); all.push(a); await a.sync(true); expect(JSON.stringify(a.s)).toBe(local); expect(a.refused).toBe(0); }, 40000);
  it("counts an action that is sent twice only once", async () => { const a = await person("Twice"), j = a.s.jobs[0], money = a.s.money, body = { seed: a.seed, from: a.n + 1, rev: a.rev, acts: [{ t: "job", id: j.id, ok: true }] }; await Promise.all([1, 2, 3, 4].map(() => a.post("/api/sync", body))); a.n++; await a.sync(true); expect(a.s.money).toBe(money + j.pay); }, 30000);
  it("refuses wrong keys, odd shapes and lap times nobody can drive", async () => {
    const a = await person("Cheat"); const car = a.ready[0], money = a.s.money; expect((await a.post("/api/sync", { seed: 1, from: a.n + 1, rev: 0, acts: [] }, { authorization: `Owner ${a.id}.WRONG` })).status).toBe(401); expect((await a.post("/api/sync", { hello: 1 })).status).toBe(400);
    await a.post("/api/sync", { seed: a.seed, from: a.n + 1, rev: a.rev, acts: [{ t: "money", sum: 1e6 }, { t: "enter", event: "harbour-d", car: car.id }, { t: "race", place: 1, time: 3, points: 0, touches: 0, helps: 5, harm: { dents: [], km: 1 } }, { t: "race", place: 1, time: 1e999, points: 0, touches: 0, helps: 5, harm: { dents: [], km: 1 } }] }); a.n += 4; await a.sync(true); expect(a.s.money).toBeLessThanOrEqual(money);
  }, 30000);
  it("opens a garage on another device with the recovery code, and closes the old door", async () => { const a = await person("Mover"), b = new Friend(base, "x"); const r = await b.post("/api/recover", { code: `${a.code.slice(0, 4)}-${a.code.slice(4, 8)} ${a.code.slice(8).toLowerCase()}` }); expect(r.status).toBe(200); expect((await a.post("/api/sync", { seed: 1, from: 1, rev: 0, acts: [] })).status).toBe(401); Object.assign(b, r.j, { queue: [], n: 0, rev: -1 }); await b.sync(true); expect(b.s.name).toBe("Mover"); a.key = b.key; expect((await b.post("/api/recover", { code: "AAAA-BBBB-CCCC" })).status).toBe(404); }, 30000);
});
