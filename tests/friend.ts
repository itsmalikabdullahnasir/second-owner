import { apply, newCareer, room, type Action, type State } from "../src/shared/game/career.ts";
import { runs, specOf } from "../src/shared/game/cars.ts";
import { schedule } from "../src/shared/online/best.ts";
import { buildTrack } from "../src/shared/race/track.ts";
import { buildLand, type Land } from "../src/shared/world/land.ts";
import { pack } from "../src/shared/online/motion.ts";
import { sumOf } from "../src/shared/online/deal.ts";
import type { Ask, RaceView, Tell, View } from "../src/shared/online/talk.ts";

let land: Land | null = null; const island = () => (land ??= buildLand());
export const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
/** A friend made of code. Talks to a real server the way the browser does. */
export class Friend {
  id = ""; key = ""; code = ""; seed = Math.floor(Math.random() * 4e9); s: State; queue: Action[] = []; n = 0; rev = 0; ws: WebSocket | null = null; view: View | null = null; no: string[] = []; full = ""; off = 0; best = 1e9; delay = 0; loss = 0; refused = 0; base: string; states = 0;
  constructor(base: string, name: string) { this.base = base; this.s = newCareer(this.seed); this.do({ t: "name", name }); }
  do(a: Action) { const r = apply(this.s, a); if (!r.ok) throw new Error(r.why); this.s = r.state; this.queue.push(a); return r; }
  async post(path: string, body: unknown = {}, head: Record<string, string> = {}) { const r = await fetch(this.base + path, { method: "POST", body: JSON.stringify(body), headers: { authorization: `Owner ${this.id}.${this.key}`, ...head } }); return { status: r.status, j: (await r.json()) as Record<string, never> }; }
  async join() { const r = await this.post("/api/join", {}, process.env.TEST_KEY ? { "x-test": process.env.TEST_KEY } : {}); if (r.status !== 200) throw new Error(JSON.stringify(r.j)); Object.assign(this, r.j); await this.sync(); return this; }
  async sync(full = false) {
    do { const acts = this.queue.slice(0, 250), r = await this.post("/api/sync", { seed: this.seed, from: this.n + 1, rev: this.rev, acts, full }); if (r.status !== 200) throw new Error(`sync ${r.status}`); const j = r.j as unknown as { n: number; rev: number; sum: number; refused: number; state?: State }; this.queue.splice(0, acts.length); this.n = j.n; this.rev = j.rev; this.refused += j.refused; if (j.state) this.s = j.state; else if (!this.queue.length && j.sum !== sumOf(this.s)) throw new Error("The two books differ."); } while (this.queue.length); return this.s;
  }
  /** A few honest days of work: money, a bigger yard, and more than one car. */
  work(cars = 3, days = 16) {
    for (let d = 0; d < 60 && (d < days || this.s.cars.length < cars); d++) { for (const j of [...this.s.jobs]) this.do({ t: "job", id: j.id, ok: true }); if (!this.s.tools.includes("yard") && this.s.money > 1500) this.do({ t: "tool", id: "yard" }); if (this.s.cars.length < Math.min(cars, room(this.s)) && this.s.yard && this.s.money > this.s.yard.price + 100) this.do({ t: "yard" }); this.do({ t: "sleep" }); }
    for (const c of [...this.s.cars]) { for (const slot of ["battery", "engine", "carb", "gearbox", "tyres", "brakes"] as const) if (this.s.cars.find((x) => x.id === c.id)!.parts[slot].c < 40) this.do({ t: "overhaul", car: c.id, slot }); }
    return this;
  }
  get ready() { return this.s.cars.filter((c) => runs(c) && !c.apart); }
  async room() { return ((await this.post("/api/room")).j as unknown as { code: string }).code; }
  async enter(code: string) {
    this.view = null; this.full = ""; const ws = new WebSocket(`${this.base.replace("http", "ws")}/api/room/${code}`, ["owner", `${this.id}.${this.key}`]); ws.binaryType = "arraybuffer"; this.ws = ws;
    ws.onmessage = (e) => { if (typeof e.data !== "string") return; const m = JSON.parse(e.data) as Tell; if (m.t === "view") this.view = m.v; else if (m.t === "no") this.no.push(m.why); else if (m.t === "full") this.full = m.why; else if (m.t === "state") this.states++; else if (m.t === "pong") { const now = Date.now(); if (now - m.c < this.best) { this.best = now - m.c; this.off = m.s - (now + m.c) / 2; } } };
    await this.till(() => !!this.view || !!this.full); return this;
  }
  say(a: Ask) { const s = JSON.stringify(a); if (this.delay) setTimeout(() => this.ws?.readyState === 1 && this.ws.send(s), this.delay); else this.ws?.send(s); }
  async till(f: () => boolean, ms = 15000) { const t = Date.now(); while (!f()) { if (Date.now() - t > ms) throw new Error(`waited too long: ${f} ${JSON.stringify(this.no)} ${this.full}`); await wait(15); } }
  cut() { const w = this.ws; this.ws = null; w?.close(); }
  get now() { return Date.now() + this.off; }
  /** Drives the real line of the circuit as a share of the best this very car can do. Above 1 nobody can. */
  async drive(share: number, o: { stop?: number; harm?: number } = {}) {
    await this.till(() => this.view?.race?.phase === "go", 90000); this.say({ t: "ping", c: Date.now() }); await wait(100); const c = this.view!.race as RaceView, line = buildTrack(island(), c.circuit), n = line.count, total = line.length * c.laps, step = line.length / n;
    const plan = schedule(specOf(c.runners.find((x) => x.id === this.id)!.car!), c.circuit, c.laps, c.sky.wet), time = plan[plan.length - 1] / share; await wait(Math.max(0, c.startAt - this.now));
    for (let k = 0; ; ) {
      const t = (this.now - c.startAt) / 1000; while (k < plan.length - 1 && plan[k + 1] / share <= t) k++; if (o.stop && k / plan.length > o.stop) return 0; if (k >= plan.length - 1) break;
      const long = (plan[k + 1] - plan[k]) / share, u = (t - plan[k] / share) / long, i = k % n, j = (i + 1) % n, mix = (a: Float32Array) => a[i] + (a[j] - a[i]) * u, v = step / long, hx = mix(line.dx), hz = mix(line.dz), turn = Math.atan2(hx, hz) / 2;
      if (this.ws?.readyState === 1 && Math.random() >= this.loss) { const data = pack({ seat: 0, t: this.now, p: [mix(line.x), mix(line.y) + 0.52, mix(line.z)], q: [0, Math.sin(turn), 0, Math.cos(turn)], v: [hx * v, 0, hz * v], steer: 0, rpm: 3000, gear: 3, throttle: 1, brake: false, lights: false, horn: false }), w = this.ws; if (this.delay) setTimeout(() => w.readyState === 1 && w.send(data), this.delay); else w.send(data); }
      await wait(100);
    }
    this.say({ t: "done", time, harm: { dents: o.harm ? [{ x: 0, y: 60, z: 200, nx: 0, nz: -1, r: 30, d: o.harm }] : [], km: total / 1000 } }); return time;
  }
}
