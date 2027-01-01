import { DurableObject } from "cloudflare:workers";
import type { Harmed } from "../shared/game/career.ts";
import { FAULTS, nameOf, specOf, worth, type Car, type Spot } from "../shared/game/cars.ts";
import { rivalCar } from "../shared/game/field.ts";
import { makeCar } from "../shared/game/make.ts";
import { BIDDERS } from "../shared/game/people.ts";
import { Dice } from "../shared/game/random.ts";
import { empty, NOTHING, shown, sumOf, type Offer } from "../shared/online/deal.ts";
import { groundOfCircuit, leastTime } from "../shared/online/best.ts";
import { FASTEST, gates, REACH } from "../shared/online/gates.ts";
import { SIZE, unpack } from "../shared/online/motion.ts";
import { ENOUGH, look, tooGood, watchOf, type Watch } from "../shared/online/watch.ts";
import { LOAN, SEATS } from "../shared/online/talk.ts";
import type { Ask, Goods, Member, RaceView, Runner, SaleView, TableView, Tell, View } from "../shared/online/talk.ts";
import type { Card, Ledger } from "./ledger.ts";
import { ask } from "./schema.ts";
import type { Env } from "./worker.ts";

const BARE = sumOf([0, [], []]);
/** How long a chair stays free for somebody whose line broke. */
const SEAT = 60_000, EMPTY = 600_000;
const ROUND: Record<string, string> = { harbour: "the harbour", quarry: "the quarry", fenwick: "Fenwick airfield", beacon: "Beacon Hill", tour: "the whole coast" };
interface Table extends TableView { offer: Record<string, Offer>; print: Record<string, number>; busy: string }
interface RunnerX extends Runner { offer: Offer; print: number; harm?: Harmed; stakesCar: boolean }
interface Race extends Omit<RaceView, "runners"> { runners: RunnerX[]; bet: boolean; held: boolean; closing: boolean }
interface Sale extends Omit<SaleView, "seen" | "lot"> { lots: { car: Car; start: number; bidders: { id: string; limit: number }[] }[]; seen: Record<string, Spot[]>; no: number; selling: boolean }
interface State { code: string; no: number; members: Member[]; table: Table | null; race: Race | null; sale: Sale | null; timers: Record<string, number> }
interface Trace { watch: Watch | null; gate: number; gateAt: number; last: number; count: number }

/** Up to four friends. The room knows who is here and keeps the clocks; the ledger keeps the goods. */
export class Room extends DurableObject<Env> {
  private r: State | null = null;
  private trace = new Map<string, Trace>();
  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    ctx.storage.sql.exec("CREATE TABLE IF NOT EXISTS room(k INTEGER PRIMARY KEY, v TEXT NOT NULL)");
    const was = ctx.storage.sql.exec("SELECT v FROM room WHERE k = 1").toArray()[0] as { v: string } | undefined; if (was) this.r = JSON.parse(was.v) as State;
  }
  private get ledger() { return this.env.LEDGER.get(this.env.LEDGER.idFromName("book")) as unknown as { [K in keyof Ledger]: Ledger[K] extends (...a: infer A) => infer R ? (...a: A) => Promise<Awaited<R>> : never }; }

  // ---- storage and clocks ----
  private async save() {
    const r = this.r; if (!r) return; this.ctx.storage.sql.exec("INSERT INTO room(k, v) VALUES (1, ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v", JSON.stringify(r));
    const next = Math.min(...Object.values(r.timers)); if (Number.isFinite(next)) await this.ctx.storage.setAlarm(Math.max(Date.now() + 1, next)); else await this.ctx.storage.deleteAlarm();
  }
  private set(name: string, ms: number) { this.r!.timers[name] = Date.now() + ms; }
  private drop(name: string) { delete this.r!.timers[name]; }
  override async alarm() {
    const r = this.r; if (!r) return; const now = Date.now();
    for (const [k, at] of Object.entries(r.timers).sort((a, b) => a[1] - b[1])) if (at <= now + 2 && r.timers[k] === at) { delete r.timers[k]; try { await this.ring(k); } catch (e) { console.error("timer", k, e); this.r && (this.r.timers[k] = Date.now() + 3000); } if (!this.r) return; }
    await this.tell();
  }
  private async ring(k: string) {
    const r = this.r!;
    if (k.startsWith("leave:")) return this.gone(k.slice(6));
    if (k === "end") { if (r.race?.held) { this.set("end", 60_000); return; } this.r = null; await this.ctx.storage.deleteAlarm(); this.ctx.storage.sql.exec("DELETE FROM room"); return; }
    if (k === "deal") return this.finishTable();
    if (k === "gather") { if (r.race?.phase === "gather") r.race = null; return; }
    if (k === "hold") return this.begin();
    if (k === "load") return this.allLoaded(true);
    if (k === "last") { for (const x of r.race?.runners ?? []) if (!x.time && !x.out) x.out = "did not finish"; return this.closeRace(); }
    if (k === "close") return this.closeRace();
    if (k === "look") return this.startBids();
    if (k === "bidder") return this.someoneBids();
    if (k === "hammer") return this.hammer();
    if (k === "nextlot") return this.nextLot();
  }

  // ---- the door ----
  async open(code: string): Promise<boolean> { if (this.r) return false; this.r = { code, no: 1, members: [], table: null, race: null, sale: null, timers: {} }; this.set("end", EMPTY); await this.save(); return true; }
  override async fetch(req: Request): Promise<Response> {
    const { 0: client, 1: server } = new WebSocketPair(), head = { status: 101, webSocket: client, headers: { "sec-websocket-protocol": "owner" } }, no = (why: string, code: number) => { server.accept(); server.send(JSON.stringify({ t: "full", why } satisfies Tell)); server.close(code, why.slice(0, 100)); return new Response(null, head); };
    const [, ticket = ""] = (req.headers.get("sec-websocket-protocol") ?? "").split(",").map((x) => x.trim()), [id, key] = ticket.split(".");
    if (!this.r) return no("There is no room with these letters.", 4004);
    const who = id && key ? await this.ledger.who(id, key) : null; if (!who) return no("The door does not know you. Open the letters again.", 4003);
    const r = this.r; if (!r) return no("There is no room with these letters.", 4004);
    let m = r.members.find((x) => x.id === id);
    if (!m) { const seat = [0, 1, 2, 3].find((s) => !r.members.some((x) => x.seat === s)); if (seat === undefined) return no("The room is full. Four is enough.", 4005); m = { id, name: who.name, seat, here: true, where: "garage", car: null }; r.members.push(m); }
    for (const old of this.ctx.getWebSockets(id)) { try { old.close(4001, "Opened somewhere else."); } catch { /* already gone */ } }
    m.here = true; m.name = who.name; if (r.members.some((x) => x !== m && x.name === m.name)) m.name = `${who.name} ${m.seat + 1}`; this.drop(`leave:${id}`); this.drop("end"); this.trace.delete(id);
    this.ctx.acceptWebSocket(server, [id]); server.serializeAttachment({ id, seat: m.seat }); await this.tell(); return new Response(null, head);
  }
  override async webSocketClose(ws: WebSocket, code: number) { await this.away(ws, code === 4001); }
  override async webSocketError(ws: WebSocket) { await this.away(ws, false); }
  private async away(ws: WebSocket, replaced: boolean) {
    const id = (ws.deserializeAttachment() as { id: string } | null)?.id, r = this.r, m = r?.members.find((x) => x.id === id); try { ws.close(); } catch { /* closed */ }
    if (!r || !m || replaced || this.ctx.getWebSockets(id).some((x) => x !== ws && x.readyState === WebSocket.OPEN)) return;
    m.here = false; this.set(`leave:${m.id}`, Number(this.env.SEAT_MS) || SEAT); if (r.table && !r.table.busy && (r.table.a === m.id || r.table.b === m.id)) { r.table.nods = []; r.table.rev++; }
    await this.tell();
  }
  /** The seat is free again. */
  private async gone(id: string) {
    const r = this.r!; r.members = r.members.filter((m) => m.id !== id); this.drop(`leave:${id}`); this.trace.delete(id);
    if (r.table && !r.table.busy && (r.table.a === id || r.table.b === id)) r.table = null;
    const c = r.race; if (c) { const x = c.runners.find((q) => q.id === id); if (x && c.phase === "gather") { c.runners = c.runners.filter((q) => q !== x); this.again(c); } else if (x && !x.time && !x.out && c.phase !== "over") { x.out = "left"; if (c.phase === "load") await this.allLoaded(false); else await this.maybeClose(); } }
    if (!r.members.length) { if (r.sale) { r.sale = null; for (const k of ["look", "bidder", "hammer", "nextlot"]) this.drop(k); } this.set("end", EMPTY); }
  }

  // ---- talking ----
  private send(id: string, m: Tell) { const s = JSON.stringify(m); for (const ws of this.ctx.getWebSockets(id)) try { ws.send(s); } catch { /* closing */ } }
  private all(m: Tell) { for (const x of this.r?.members ?? []) this.send(x.id, m); }
  private view(me: string): View {
    const r = this.r!, t = r.table, c = r.race, s = r.sale;
    return {
      code: r.code, me, now: Date.now(), members: r.members,
      table: t && { a: t.a, b: t.b, offers: t.offers, nods: t.nods, rev: t.rev, why: t.why },
      race: c && { no: c.no, by: c.by, circuit: c.circuit, laps: c.laps, bet: c.bet, sky: c.sky, phase: c.phase, rev: c.rev, startAt: c.startAt, until: c.until, winner: c.winner, why: c.why, runners: c.runners.map((x) => ({ id: x.id, car: x.car, stake: x.stake, sure: x.sure, loaded: x.loaded, gate: x.gate, time: x.time, out: x.out })) },
      sale: s && { phase: s.phase, k: s.k, of: s.lots.length, lot: { car: this.lotFor(s, me), start: s.lots[s.k].start, bidders: s.lots[s.k].bidders.map((b) => b.id) }, seen: s.seen[me] ?? [], price: s.price, top: s.top, until: s.until, said: s.said },
    };
  }
  private lotFor(s: Sale, me: string): Car { const c = s.lots[s.k].car, saw = s.seen[me] ?? []; return shown({ ...c, faults: c.faults.map((f) => ({ ...f, known: saw.includes(FAULTS[f.kind].spot) })) }); }
  /** Saves first, then tells everybody. What somebody has read is never lost again. */
  private async tell() { await this.save(); for (const m of this.r?.members ?? []) if (m.here) this.send(m.id, { t: "view", v: this.view(m.id) }); }

  override async webSocketMessage(ws: WebSocket, data: string | ArrayBuffer) {
    const at = ws.deserializeAttachment() as { id: string; seat: number } | null, r = this.r, m = r?.members.find((x) => x.id === at?.id); if (!at || !r || !m) { ws.close(4004, "The room is gone."); return; }
    const tr = this.traceOf(m.id), now = Date.now(); if (now - tr.last > 1000) { tr.last = now; tr.count = 0; } if (++tr.count > 60) { if (tr.count > 400) ws.close(4008, "Too many messages."); return; }
    if (typeof data !== "string") { this.moved(m, data, tr, now); return; }
    if (data.length > 20_000) return; let j: unknown; try { j = JSON.parse(data); } catch { return; } const a = ask.safeParse(j); if (!a.success) return;
    if (a.data.t === "ping") { ws.send(JSON.stringify({ t: "pong", c: a.data.c, s: Date.now() } satisfies Tell)); return; }
    try { const why = await this.hear(m, a.data as Ask); if (why) this.send(m.id, { t: "no", why }); } catch (e) { console.error(a.data.t, e); this.send(m.id, { t: "no", why: "That did not work. Try again." }); }
  }
  private traceOf(id: string) { let t = this.trace.get(id); if (!t) {
    // After a broken line or a restart of the server the race goes on where it was written down.
    const c = this.r?.race, x = c?.phase === "go" ? c.runners.find((q) => q.id === id) : undefined;
    t = { watch: null, gate: x?.gate ?? 0, gateAt: x?.gate ? Date.now() : c?.startAt ?? 0, last: 0, count: 0 }; this.trace.set(id, t); } return t; }

  private async hear(m: Member, a: Ask): Promise<string | void> {
    const r = this.r!, t = r.table, c = r.race, s = r.sale;
    switch (a.t) {
      case "say": this.all({ t: "say", who: m.id, k: a.k }); return;
      case "card": { if (!r.members.some((x) => x.id === a.who)) return "They have left."; const k: Card | null = await this.ledger.card(a.who); if (!k) return "This garage is closed."; this.send(m.id, { t: "card", who: a.who, name: k.name, cars: k.cars, tools: k.tools, day: k.day, money: k.money }); return; }
      case "out": { if (m.where === "race") return; const x = await this.carOf(m, a.car); if (!x) return "That car is not in your garage."; if (!x.runs) return "This car does not run."; m.where = "free"; m.car = x.car; this.trace.delete(m.id); break; }
      case "home": m.where = "garage"; m.car = null; break;
      case "bye": await this.gone(m.id); for (const ws of this.ctx.getWebSockets(m.id)) ws.close(1000, "Good night."); break;

      case "sit": {
        if (t) return "Somebody is at the table already."; const o = r.members.find((x) => x.id === a.who); if (!o || o === m) return "They have left."; if (!o.here) return "They are not here right now."; if (o.where !== "garage" || m.where !== "garage") return "First both of you have to be in the garage.";
        const g = (): Goods => ({ money: 0, cars: [], parts: [], worth: 0 }); r.table = { a: m.id, b: o.id, offers: { [m.id]: g(), [o.id]: g() }, offer: { [m.id]: NOTHING(), [o.id]: NOTHING() }, print: {}, nods: [], rev: 1, why: "", busy: "" }; break;
      }
      case "rise": if (!t || (t.a !== m.id && t.b !== m.id)) return; if (t.busy) return "The deal is being written down."; r.table = null; break;
      case "offer": {
        if (!t || (t.a !== m.id && t.b !== m.id)) return "There is no table."; if (t.busy) return "The deal is being written down.";
        const g = await this.ledger.goods(m.id, a.offer, false); if (typeof g === "string") return g; if (r.table !== t || t.busy) return "Too late.";
        // Every change clears both hands.
        t.offer[m.id] = a.offer; t.offers[m.id] = g.goods; t.print[m.id] = g.print; t.nods = []; t.rev++; t.why = ""; break;
      }
      case "nod": {
        if (!t || (t.a !== m.id && t.b !== m.id) || t.busy) return; if (a.rev !== t.rev) return "Something has changed. Look again."; if (empty(t.offer[t.a]) && empty(t.offer[t.b])) return "There is nothing on the table."; if (!r.members.every((x) => (x.id !== t.a && x.id !== t.b) || x.here)) return "They are not here right now.";
        if (!t.nods.includes(m.id)) t.nods.push(m.id); if (t.nods.length === 2) { t.busy = `${r.code}-t${r.no++}-${crypto.randomUUID().slice(0, 8)}`; this.set("deal", 1500); await this.save(); await this.finishTable(); } break;
      }

      case "race": {
        if (c && c.phase !== "over") return "There is a race already."; if (r.members.length < 2) return "You need somebody to race against."; const d = Math.random(), sky = a.night ? (d < 0.6 ? "clear" : d < 0.85 ? "rain" : "fog") : d < 0.45 ? "clear" : d < 0.7 ? "cloud" : d < 0.9 ? "rain" : "dust", wet = sky === "rain" ? 0.55 + Math.random() * 0.4 : sky === "fog" ? 0.25 : 0;
        r.race = { no: r.no++, by: m.id, circuit: a.circuit, laps: a.circuit === "tour" ? 1 : a.circuit === "beacon" ? Math.min(2, a.laps) : a.laps, bet: a.bet, sky: { sky, wet, night: a.night, words: { clear: a.night ? "Clear night" : "Dry and clear", cloud: "Grey, dry road", rain: wet > 0.8 ? "Heavy rain, standing water" : "Rain", fog: "Fog from the sea", dust: "Wind and dust from the quarry" }[sky] }, phase: "gather", rev: 1, startAt: 0, until: Date.now() + 300_000, runners: [], winner: "", why: "", held: false, closing: false }; this.set("gather", 300_000); break;
      }
      case "unrace": if (c?.phase === "gather" && !r.timers.hold) { if (c.by === m.id) { r.race = null; this.drop("gather"); } else { c.runners = c.runners.filter((x) => x.id !== m.id); this.again(c); } } else if (c?.phase === "over") r.race = null; break;
      case "join": {
        if (!c || c.phase !== "gather" || r.timers.hold) return "The race has begun without you."; const stake = c.bet ? a.stake : NOTHING(); if (c.bet && empty(stake)) return "In a bet everybody puts something down."; if (c.bet && a.car === LOAN) return "For a bet you need a car of your own.";
        const [x, g] = await Promise.all([this.carOf(m, a.car), this.ledger.goods(m.id, stake, true)]); if (!x) return "That car is not in your garage."; if (!x.runs) return "This car does not run."; if (typeof g === "string") return g; if (r.race !== c || c.phase !== "gather") return "Too late.";
        c.runners = c.runners.filter((q) => q.id !== m.id); c.runners.push({ id: m.id, car: x.car, stake: g.goods, offer: stake, print: g.print, sure: 0, loaded: false, gate: 0, time: 0, out: "", stakesCar: stake.cars.includes(a.car) }); this.again(c); break;
      }
      case "sure": {
        const x = c?.runners.find((q) => q.id === m.id); if (!c || !x || c.phase !== "gather" || r.timers.hold) return; if (a.rev !== c.rev) return "Something has changed. Look again."; if (c.runners.length < 2) return "You need somebody to race against."; if (a.step !== x.sure + 1) return; x.sure = (c.bet ? a.step : 2) as 1 | 2;
        if (c.runners.every((q) => q.sure === 2)) { this.set("hold", 1500); await this.save(); await this.begin(); } break;
      }
      case "loaded": { const x = c?.runners.find((q) => q.id === m.id); if (!c || !x || c.phase !== "load") return; x.loaded = true; m.where = "race"; m.car = x.car; await this.allLoaded(false); break; }
      case "give": { const x = c?.runners.find((q) => q.id === m.id); if (!c || !x || x.time || x.out || (c.phase !== "go" && c.phase !== "load")) return; x.out = "gave up"; if (c.phase === "load") await this.allLoaded(false); else await this.maybeClose(); break; }
      case "done": {
        const x = c?.runners.find((q) => q.id === m.id); if (!c || !x || c.phase !== "go" || x.time || x.out) return; x.harm = a.harm; const g = gates[c.circuit], need = g.at.length * c.laps, saw = (Date.now() - c.startAt) / 1000, time = Math.abs(a.time - saw) < 2.5 ? a.time : saw, tc = this.traceOf(m.id);
        if (Math.max(x.gate, tc.gate) < need - 3) x.out = "left the course"; else if ((x.car && time < leastTime(x.car, c.circuit, c.laps, c.sky.wet)) || (tc.watch?.moments ?? 0) >= ENOUGH || (tc.watch && tooGood(tc.watch))) x.out = "was faster than that car can go"; else { x.time = Math.round(time * 1000) / 1000; x.gate = need; if (!r.timers.last || r.timers.last > Date.now() + 90_000) { this.set("last", 90_000); c.until = r.timers.last; } }
        await this.maybeClose(); break;
      }

      case "sale": if (s && s.phase !== "over") return "An auction is running."; this.startSale(); break;
      case "look": { if (!s || s.phase !== "look") return "Time is up. The auctioneer coughs."; const l = (s.seen[m.id] ??= []); if (l.length >= 4) return "Time is up. The auctioneer coughs."; if (!l.includes(a.spot as Spot)) l.push(a.spot as Spot); break; }
      case "bid": {
        if (!s || s.phase !== "bid" || s.selling) return "Too late."; const want = this.ask(s); if (a.price !== want) return "Somebody was faster."; if (s.top === m.id) return; const k = s.k, no = s.no, card = await this.ledger.card(m.id); if (r.sale !== s || s.k !== k || s.no !== no || s.phase !== "bid" || s.selling || this.ask(s) !== want) return "Somebody was faster."; if (!card || card.money < want) return "You do not have that much."; if (card.space < 1) return "There is no room in your garage.";
        this.bidBy(s, m.id, m.name, want); break;
      }
    }
    await this.tell();
  }

  private async carOf(m: Member, id: string): Promise<{ car: Car; runs: boolean } | null> { return id === LOAN ? { car: { ...rivalCar({ name: m.name, body: "minnow", tune: 0, colour: SEATS[m.seat] }, "D"), id: LOAN }, runs: true } : this.ledger.car(m.id, id); }

  // ---- the table ----
  private async finishTable() {
    const r = this.r!, t = r.table; if (!t?.busy) { this.drop("deal"); return; }
    const x = await this.ledger.swap(t.busy, t.a, t.b, t.offer[t.a], t.offer[t.b], [t.print[t.a] ?? BARE, t.print[t.b] ?? BARE]); if (r.table !== t) return; this.drop("deal");
    if (x.ok) { r.table = null; for (const id of [t.a, t.b]) this.send(id, { t: "state" }); } else { t.busy = ""; t.nods = []; t.rev++; t.why = x.why; }
  }

  // ---- racing ----
  private again(c: Race) { c.rev++; c.why = ""; for (const x of c.runners) x.sure = 0; }
  private async begin() {
    const r = this.r!, c = r.race; if (!c || c.phase !== "gather") { this.drop("hold"); return; }
    if (c.bet && !c.held) { const x = await this.ledger.hold(`${r.code}-r${c.no}-${c.rev}`, c.runners.map((q) => ({ id: q.id, offer: q.offer, print: q.print })), Date.now() + 40 * 60_000); if (!x.ok) { this.drop("hold"); this.again(c); c.why = x.why; return; } c.held = true; for (const q of c.runners) this.send(q.id, { t: "state" }); }
    this.drop("hold"); this.drop("gather"); c.phase = "load"; c.until = Date.now() + 75_000; this.set("load", 75_000);
  }
  private async allLoaded(late: boolean) {
    const r = this.r!, c = r.race; if (c?.phase !== "load") return; const on = c.runners.filter((x) => !x.out);
    if (!late && !on.every((x) => x.loaded)) return; for (const x of on) if (!x.loaded) x.out = "did not come";
    this.drop("load"); if (c.runners.filter((x) => !x.out).length < 2) { c.why = "Nobody came to the line."; for (const x of c.runners) x.out ||= "no race"; await this.closeRace(); return; }
    const long = gates[c.circuit].length * c.laps; c.phase = "go"; c.startAt = Date.now() + 6500; c.until = c.startAt + Math.max(240_000, (long / 7) * 1000); this.set("last", c.until - Date.now()); for (const x of c.runners) { const t = this.traceOf(x.id); t.gate = x.gate = 0; t.gateAt = c.startAt; t.watch = null; }
  }
  private async maybeClose() { const c = this.r!.race; if (c?.phase === "go" && c.runners.every((x) => x.time || x.out)) await this.closeRace(); }
  private async closeRace() {
    const r = this.r!, c = r.race; if (!c || c.phase === "over" || c.phase === "gather") return; const done = c.runners.filter((x) => x.time).sort((a, b) => a.time - b.time), w = done[0]?.id ?? ""; this.drop("last"); this.drop("load"); c.winner = w; this.set("close", 4000); await this.save();
    const harms = Object.fromEntries(c.runners.filter((x) => x.harm && x.stakesCar && x.car).map((x) => [x.id, { car: x.car!.id, harm: x.harm! }]));
    if (c.held) await this.ledger.settle(`${r.code}-r${c.no}-${c.rev}`, w || null, harms); else if (w) { const x = c.runners.find((q) => q.id === w)!; await this.ledger.won(`${r.code}-w${c.no}-${c.startAt}`, w, x.car!.id, c.runners.filter((q) => q !== x).map((q) => r.members.find((m) => m.id === q.id)?.name ?? "a friend"), ROUND[c.circuit]); }
    this.drop("close"); c.held = false; c.phase = "over"; for (const x of c.runners) { const m = r.members.find((q) => q.id === x.id); if (m?.where === "race") { m.where = "garage"; m.car = null; } this.send(x.id, { t: "state" }); }
  }
  /** Positions are passed on at once and looked at on the way. */
  private moved(m: Member, data: ArrayBuffer, tr: Trace, now: number) {
    if (m.where === "garage" || data.byteLength !== SIZE) return; const q = unpack(data); if (!q) return; new DataView(data).setUint8(1, m.seat); const c = this.r!.race;
    if (m.where === "race" && c?.phase === "go" && now > c.startAt) {
      const x = c.runners.find((v) => v.id === m.id); if (x?.car && !x.time && !x.out) look((tr.watch ??= watchOf(specOf(x.car), groundOfCircuit(c.circuit))), q, now);
      const g = gates[c.circuit], n = g.at.length, need = n * c.laps, step = g.length / n;
      for (let k = 0; k < 9 && tr.gate + k < need; k++) { const p = g.at[(tr.gate + k) % n]; if (Math.hypot(p[0] - q.p[0], p[1] - q.p[2]) < REACH) { if ((now - tr.gateAt) / 1000 < ((k + 1) * step) / FASTEST / 1.6 - 1.2) break; tr.gate += k + 1; tr.gateAt = now; if (x) { x.gate = tr.gate; if (tr.gate % 6 === 0) void this.save(); } break; } }
    }
    for (const o of this.r!.members) if (o !== m && o.where === m.where && o.here) for (const ws of this.ctx.getWebSockets(o.id)) try { ws.send(data); } catch { /* closing */ }
  }

  // ---- the auction ----
  private ask(s: Sale) { const l = s.lots[s.k]; return s.price ? s.price + Math.max(10, Math.round((s.price * 0.06) / 10) * 10) : l.start; }
  private startSale() {
    const r = this.r!, d = new Dice(crypto.getRandomValues(new Uint32Array(1))[0]);
    const lots = [0, 1, 2].map((k) => { const car = makeCar(d, `l${k}`, d.pick((["minnow", "drover", "corrin", "stoat", "brawler", "kestrel", "rook"] as const).slice(0, k === 2 ? 7 : 4)), d.between(0.1, 0.7), 1), value = worth(car, 1); return { car, start: Math.max(40, Math.round((value * 0.35) / 10) * 10), bidders: d.shuffle(BIDDERS).slice(0, 2).map((b) => ({ id: b.id, limit: Math.round((value * (b.habit + d.between(-b.spread, b.spread))) / 10) * 10 })) }; });
    r.sale = { no: r.no++, phase: "look", k: 0, of: 3, lots, seen: {}, price: 0, top: "", until: Date.now() + 35_000, said: [], selling: false }; this.set("look", 35_000);
  }
  private say(s: Sale, t: string) { s.said.push(t); if (s.said.length > 5) s.said.shift(); }
  private startBids() { const s = this.r!.sale; if (!s || s.phase !== "look") return; s.phase = "bid"; s.price = 0; s.top = ""; this.say(s, `“${nameOf(s.lots[s.k].car)}. Who gives me ${s.lots[s.k].start.toLocaleString("en-GB")}?”`); this.turn(s); }
  private turn(s: Sale) { s.until = Date.now() + 9000; this.set("hammer", 9000); const want = this.ask(s); if (s.lots[s.k].bidders.some((b) => b.limit >= want && s.top !== `b:${b.id}`)) this.set("bidder", 1400 + Math.random() * 3600); else this.drop("bidder"); }
  private bidBy(s: Sale, who: string, name: string, price: number) { s.price = price; s.top = who; this.say(s, `${name}: ${price.toLocaleString("en-GB")}.`); this.turn(s); }
  private someoneBids() { const s = this.r!.sale; if (!s || s.phase !== "bid" || s.selling) return; const want = this.ask(s), l = s.lots[s.k].bidders.filter((b) => b.limit >= want && s.top !== `b:${b.id}`); if (!l.length) return; const b = l[Math.floor(Math.random() * l.length)]; this.bidBy(s, `b:${b.id}`, BIDDERS.find((x) => x.id === b.id)!.name, want); }
  private async hammer() {
    const r = this.r!, s = r.sale; if (!s || s.phase !== "bid") return; s.selling = true; this.drop("bidder"); this.set("hammer", 3000); await this.save(); const m = r.members.find((x) => x.id === s.top);
    if (!s.top) this.say(s, "“Nobody? A shame.”"); else if (s.top.startsWith("b:")) this.say(s, `“Sold to ${BIDDERS.find((x) => `b:${x.id}` === s.top)?.name}.”`);
    else { const x = await this.ledger.buy(`${r.code}-s${s.no}-${s.k}`, s.top, s.price, s.lots[s.k].car); this.say(s, x.ok ? `“Sold to ${m?.name ?? "the friend who just left"}.”` : `“No sale. ${x.why}”`); if (x.ok) this.send(s.top, { t: "state" }); }
    this.drop("hammer"); s.selling = false; s.until = Date.now() + 4000; if (s.k + 1 >= s.lots.length) s.phase = "over"; else { s.phase = "sold"; this.set("nextlot", 4000); }
  }
  private nextLot() { const s = this.r!.sale; if (!s || s.phase === "over") return; s.k++; s.seen = {}; s.price = 0; s.top = ""; s.phase = "look"; s.until = Date.now() + 30_000; this.set("look", 30_000); }
}
