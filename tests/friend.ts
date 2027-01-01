import { apply, newCareer, room, type Action, type State } from "../src/shared/game/career.ts";
import { runs } from "../src/shared/game/cars.ts";
import { gates } from "../src/shared/online/gates.ts";
import { pack } from "../src/shared/online/motion.ts";
import { sumOf } from "../src/shared/online/deal.ts";
import type { Ask, RaceView, Tell, View } from "../src/shared/online/talk.ts";

export const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
/** A friend made of code. Talks to a real server the way the browser does. */
export class Friend {
  id = ""; key = ""; code = ""; seed = Math.floor(Math.random() * 4e9); s: State; queue: Action[] = []; n = 0; rev = 0; ws: WebSocket | null = null; view: View | null = null; no: string[] = []; full = ""; off = 0; best = 1e9; delay = 0; loss = 0; refused = 0; base: string; ground: (x: number, z: number) => number = () => 1.5; states = 0;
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
  /** Drives the circuit as points on a line, at a steady speed. */
  async drive(speed: number, o: { stop?: number; harm?: number } = {}) {
    await this.till(() => this.view?.race?.phase === "go", 90000); this.say({ t: "ping", c: Date.now() }); await wait(100); const c = this.view!.race as RaceView, g = gates[c.circuit], n = g.at.length, total = g.length * c.laps; await wait(Math.max(0, c.startAt - this.now));
    for (;;) { const t = (this.now - c.startAt) / 1000, d = t * speed; if (o.stop && d / total > o.stop) return 0; if (d >= total) break; const f = (d / g.length) * n - 1, k = Math.floor(f), a = g.at[((k % n) + n) % n], b = g.at[(((k + 1) % n) + n) % n], u = f - k; if (this.ws?.readyState === 1 && Math.random() >= this.loss) { const long = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, hx = (b[0] - a[0]) / long, hz = (b[1] - a[1]) / long, x = a[0] + (b[0] - a[0]) * u, z = a[1] + (b[1] - a[1]) * u, turn = Math.atan2(hx, hz) / 2, data = pack({ seat: 0, t: this.now, p: [x, this.ground(x, z) + 0.52, z], q: [0, Math.sin(turn), 0, Math.cos(turn)], v: [hx * speed, 0, hz * speed], steer: 0, rpm: 3000, gear: 3, throttle: 1, brake: false, lights: false, horn: false }), w = this.ws; if (this.delay) setTimeout(() => w.readyState === 1 && w.send(data), this.delay); else w.send(data); } await wait(100); }
    const time = total / speed; this.say({ t: "done", time, harm: { dents: o.harm ? [{ x: 0, y: 60, z: 200, nx: 0, nz: -1, r: 30, d: o.harm }] : [], km: total / 1000 } }); return time;
  }
}
