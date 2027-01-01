import { DurableObject } from "cloudflare:workers";
import { apply, newCareer, room, write, type Action, type Harmed, type State } from "../shared/game/career.ts";
import { nameOf, runs, worth, type Car } from "../shared/game/cars.ts";
import { bruise, checkOffer, empty, give, NOTHING, shown, sumOf, swap, take, wonLine, type Offer, type Pot } from "../shared/online/deal.ts";
import { impossible } from "../shared/online/best.ts";
import { secondsOf } from "../shared/online/gates.ts";
import type { Goods } from "../shared/online/talk.ts";
import { action, sync as syncShape } from "./schema.ts";
import type { Env } from "./worker.ts";

const HOUR = 3600, DAY = 86400e3;
type Row = { id: string; key: string; code: string; state: string | null; n: number; rev: number; budget: number; seen: number; seed: number };
export type Synced = { ok: true; n: number; rev: number; sum: number; refused: number; state?: State } | { ok: false; why: "who" | "shape" };
export interface Card { name: string; cars: ReturnType<typeof shown>[]; tools: string[]; day: number; money: number; space: number }

const sha = async (t: string) => [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(t)))].map((b) => b.toString(16).padStart(2, "0")).join("");
const LETTERS = "ABCDEFGHJKMNPQRSTVWXYZ23456789";
export const letters = (long: number) => { let s = ""; while (s.length < long) for (const b of crypto.getRandomValues(new Uint8Array(long * 2))) if (b < 240 && s.length < long) s += LETTERS[b % 30]; return s; };

/** The one book in which money, cars and parts are written. Everything here happens completely or not at all. */
export class Ledger extends DurableObject<Env> {
  private tries = new Map<string, { n: number; at: number }>();
  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    ctx.storage.sql.exec(`CREATE TABLE IF NOT EXISTS player(id TEXT PRIMARY KEY, key TEXT NOT NULL, code TEXT NOT NULL UNIQUE, state TEXT, n INTEGER NOT NULL DEFAULT 0, rev INTEGER NOT NULL DEFAULT 0, budget REAL NOT NULL, seen INTEGER NOT NULL, seed INTEGER NOT NULL DEFAULT 0);
      CREATE TABLE IF NOT EXISTS deal(id TEXT PRIMARY KEY, at INTEGER NOT NULL, done TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS bet(id TEXT PRIMARY KEY, status TEXT NOT NULL, pots TEXT NOT NULL, due INTEGER NOT NULL);`);
  }
  private get sql() { return this.ctx.storage.sql; }
  private row(id: string): Row | null { return (this.sql.exec("SELECT * FROM player WHERE id = ?", id).toArray()[0] as unknown as Row) ?? null; }
  private life(id: string): { row: Row; s: State } | null { const row = this.row(id); return row?.state ? { row, s: JSON.parse(row.state) as State } : null; }
  /** A change from outside: the owner's browser has to fetch the new state. */
  private put(id: string, s: State) { this.sql.exec("UPDATE player SET state = ?, rev = rev + 1 WHERE id = ?", JSON.stringify(s), id); }
  private often(who: string, most: number) { const now = Date.now(), t = this.tries.get(who); if (!t || now - t.at > 3600e3) { if (this.tries.size > 5000) this.tries.clear(); this.tries.set(who, { n: 1, at: now }); return false; } return ++t.n > most; }

  // ---- people ----
  async join(from: string) {
    if (from && this.often(`j${from}`, 60)) return null;
    const id = crypto.randomUUID(), key = letters(32), code = letters(12), [k, c] = [await sha(key), await sha(code)];
    this.sql.exec("INSERT INTO player(id, key, code, budget, seen) VALUES (?, ?, ?, ?, ?)", id, k, c, 100 * HOUR, Date.now());
    return { id, key, code };
  }
  /** The code opens the garage on another device and locks it on the old one. */
  async recover(code: string, from: string) {
    if (this.often(`r${from}`, 20)) return { why: "often" as const };
    const c = await sha(code.toUpperCase().replace(/[^A-Z0-9]/g, "")), key = letters(32), k = await sha(key), r = this.sql.exec("SELECT id FROM player WHERE code = ?", c).toArray()[0] as { id: string } | undefined;
    if (!r) return { why: "unknown" as const };
    this.sql.exec("UPDATE player SET key = ? WHERE id = ?", k, r.id); return { id: r.id, key };
  }
  async who(id: string, key: string): Promise<{ name: string } | null> { const k = await sha(key), l = this.life(id); return l && l.row.key === k ? { name: l.s.name } : null; }

  /** Repeats what the browser did, by the same rules. What can not be true is left out, and the browser is told the state that holds. */
  async sync(id: string, key: string, body: unknown): Promise<Synced> {
    const k = await sha(key), shape = syncShape.safeParse(body); if (!shape.success) return { ok: false, why: "shape" };
    const row = this.row(id), b = shape.data; if (!row || row.key !== k) return { ok: false, why: "who" };
    const first = !row.state; let s: State = first ? newCareer(b.seed) : (JSON.parse(row.state!) as State), n = row.n, refused = 0;
    const now = Date.now(); let budget = Math.min(200 * HOUR, row.budget + (now - row.seen) / 1000);
    for (let i = 0; i < b.acts.length; i++) {
      const at = b.from + i; if (at <= n) continue; if (at !== n + 1) { refused++; break; }
      n = at; const a = action.safeParse(b.acts[i]); if (!a.success) { refused++; continue; }
      const act = a.data as Action, cost = secondsOf(act); if (budget < cost || impossible(act, s.entered?.event, s.cars.find((c) => c.id === s.entered?.car))) { refused++; if (act.t === "race") s = { ...s, entered: null }; continue; }
      let r; try { r = apply(s, act); } catch { refused++; continue; }
      if (!r.ok || !Number.isFinite(r.state.money) || !Number.isFinite(r.state.rep)) { refused++; continue; }
      s = r.state; budget -= cost;
    }
    const text = JSON.stringify(s); this.sql.exec("UPDATE player SET state = ?, n = ?, budget = ?, seen = ?, seed = ? WHERE id = ?", text, n, budget, now, first ? b.seed : row.seed, id);
    return { ok: true, n, rev: row.rev, sum: sumOf(s), refused, ...(refused || b.full || b.rev !== row.rev ? { state: s } : {}) };
  }

  // ---- looking ----
  card(id: string): Card | null { const l = this.life(id); return l && { name: l.s.name, cars: l.s.cars.map(shown), tools: l.s.tools, day: l.s.day, money: l.s.money, space: room(l.s) - l.s.cars.length }; }
  car(id: string, car: string): { car: Car; runs: boolean } | null { const c = this.life(id)?.s.cars.find((x) => x.id === car); return c ? { car: shown(c), runs: runs(c) && !c.apart } : null; }
  goods(id: string, o: Offer, bet: boolean): { goods: Goods; print: number } | string {
    const l = this.life(id); if (!l) return "This garage is closed."; const why = checkOffer(l.s, o, bet); if (why) return why;
    const cars = l.s.cars.filter((c) => o.cars.includes(c.id)), parts = l.s.shelf.filter((p) => o.parts.includes(p.uid));
    return { goods: { money: o.money, cars: cars.map(shown), parts, worth: Math.round(o.money + cars.reduce((t, c) => t + worth(shown(c), l.s.day), 0)) }, print: sumOf([o.money, cars, parts]) };
  }
  private print(s: State, o: Offer) { return sumOf([o.money, s.cars.filter((c) => o.cars.includes(c.id)), s.shelf.filter((p) => o.parts.includes(p.uid))]); }

  // ---- deals ----
  /** The same deal number always gives the same answer, however often it is sent. */
  private once<T>(deal: string, f: () => T): T {
    return this.ctx.storage.transactionSync(() => {
      const was = this.sql.exec("SELECT done FROM deal WHERE id = ?", deal).toArray()[0] as { done: string } | undefined; if (was) return JSON.parse(was.done) as T;
      const r = f(); this.sql.exec("INSERT INTO deal(id, at, done) VALUES (?, ?, ?)", deal, Date.now(), JSON.stringify(r)); return r;
    });
  }
  swap(deal: string, a: string, b: string, oa: Offer, ob: Offer, prints: [number, number]): { ok: boolean; why: string } {
    return this.once(deal, () => {
      const x = this.life(a), y = this.life(b); if (!x || !y || a === b) return { ok: false, why: "One of the garages is closed." };
      if (this.print(x.s, oa) !== prints[0] || this.print(y.s, ob) !== prints[1]) return { ok: false, why: "Something on the table has changed. Look again." };
      const r = swap(x.s, y.s, oa, ob); if (typeof r === "string") return { ok: false, why: r };
      this.put(a, r.a); this.put(b, r.b); return { ok: true, why: "" };
    });
  }
  /** Everybody's stake is taken out of the garages and waits here, so that it can not be sold twice. */
  async hold(bet: string, stakes: { id: string; offer: Offer; print: number }[], due: number): Promise<{ ok: boolean; why: string }> {
    const r = this.once(`hold-${bet}`, () => {
      const pots: Record<string, Pot> = {}, lives: [string, State][] = [];
      for (const k of stakes) { const l = this.life(k.id); if (!l) return { ok: false, why: "One of the garages is closed." }; if (empty(k.offer)) return { ok: false, why: `${l.s.name} bets nothing.` }; if (this.print(l.s, k.offer) !== k.print) return { ok: false, why: "A stake has changed. Look again." }; const t = take(l.s, k.offer, true); if (typeof t === "string") return { ok: false, why: t }; pots[k.id] = t.pot; lives.push([k.id, t.state]); }
      for (const [id, s] of lives) this.put(id, s);
      this.sql.exec("INSERT INTO bet(id, status, pots, due) VALUES (?, 'held', ?, ?)", bet, JSON.stringify(pots), due); return { ok: true, why: "" };
    });
    await this.wake(); return r;
  }
  /** Gives the stakes to the winner, or back to everybody. */
  settle(bet: string, winner: string | null, harms: Record<string, { car: string; harm: Harmed }>): "paid" | "back" | "none" {
    return this.ctx.storage.transactionSync(() => {
      const b = this.sql.exec("SELECT status, pots FROM bet WHERE id = ?", bet).toArray()[0] as { status: string; pots: string } | undefined; if (!b) return "none"; if (b.status !== "held") return b.status as "paid" | "back";
      const pots = JSON.parse(b.pots) as Record<string, Pot>; for (const [id, h] of Object.entries(harms)) for (const c of pots[id]?.cars ?? []) if (c.id === h.car) bruise(c, h.harm);
      const w = winner ? this.life(winner) : null, paid = !!w && !!pots[winner!];
      if (paid) { let s = give(w.s, pots[winner!], null); for (const [id, pot] of Object.entries(pots)) if (id !== winner) { const from = this.life(id)?.s.name ?? "a friend"; s = give(s, pot, wonLine(from)); } s = { ...s, rep: Math.min(100, s.rep + 1) }; this.put(winner!, s); for (const id of Object.keys(pots)) if (id !== winner) this.sql.exec("UPDATE player SET rev = rev + 1 WHERE id = ?", id); }
      else for (const [id, pot] of Object.entries(pots)) { const l = this.life(id); if (l) this.put(id, give(l.s, pot, null)); }
      const status = paid ? "paid" : "back"; this.sql.exec("UPDATE bet SET status = ?, pots = '{}' WHERE id = ?", status, bet); return status;
    });
  }
  /** A car from an auction among friends. */
  buy(deal: string, id: string, price: number, car: Car): { ok: boolean; why: string } {
    return this.once(deal, () => {
      const l = this.life(id); if (!l) return { ok: false, why: "This garage is closed." }; if (l.s.money < price) return { ok: false, why: `${l.s.name} can not pay.` }; if (l.s.cars.length >= room(l.s)) return { ok: false, why: `${l.s.name} has no room.` };
      const t = take(l.s, { ...NOTHING(), money: price }); if (typeof t === "string") return { ok: false, why: t };
      this.put(id, give(t.state, { money: 0, cars: [{ ...car, alive: car.alive && runs(car) }], parts: [] }, () => ({ kind: "sold", text: "Bought at Crane & Co, in good company.", price }))); return { ok: true, why: "" };
    });
  }
  /** A race without a bet still belongs into the book of the car that won it. */
  won(deal: string, id: string, car: string, over: string[], circuit: string): boolean {
    return this.once(deal, () => { const l = this.life(id), c = l?.s.cars.find((x) => x.id === car); if (!l || !c) return false; c.wins++; write(c, { day: l.s.day, kind: "win", by: l.s.name, text: `Beat ${over.join(" and ")} at ${circuit}, between friends.` }); this.put(id, l.s); return true; });
  }
  nameOfCar(c: Car) { return nameOf(c); }

  // ---- clocks ----
  private async wake() { const d = this.sql.exec("SELECT MIN(due) AS due FROM bet WHERE status = 'held'").toArray()[0] as { due: number | null }; if (d?.due) await this.ctx.storage.setAlarm(Math.max(Date.now() + 1000, d.due)); }
  override async alarm() {
    // A bet whose race nobody finished goes back to its owners, even if the room is gone.
    for (const b of this.sql.exec("SELECT id FROM bet WHERE status = 'held' AND due <= ?", Date.now()).toArray() as { id: string }[]) this.settle(b.id, null, {});
    this.sql.exec("DELETE FROM deal WHERE at < ?", Date.now() - 30 * DAY); this.sql.exec("DELETE FROM bet WHERE status <> 'held' AND due < ?", Date.now() - 30 * DAY); await this.wake();
  }
  /** Removes players made by a test run. Only reachable with the secret of the tests. */
  forget(ids: string[]) { let n = 0; for (const id of ids) n += this.sql.exec("DELETE FROM player WHERE id = ?", id).rowsWritten > 0 ? 1 : 0; return n; }
  count() { return (this.sql.exec("SELECT COUNT(*) AS n FROM player").toArray()[0] as { n: number }).n; }
}
