import type { Action, State } from "../../shared/game/career.ts";
import { sumOf } from "../../shared/online/deal.ts";
import type { Store } from "../app/store.ts";

const KEY = "second-owner/owner", MANY = 250, LONG = 600;
interface Owner { id: string; key: string; code?: string; rev: number }
interface Answer { n: number; rev: number; sum: number; refused: number; state?: State }
export class PostError extends Error { status: number; constructor(why: string, status: number) { super(why); this.status = status; } }

/** Letters to the book on the server. Nobody has to sign up: the first letter makes a garage and brings back a code for it. */
export class Post {
  owner: Owner | null = null; private store: Store; private line: Promise<unknown> = Promise.resolve(); private timer = 0;
  /** Called when the server had to correct something. */
  onfix: (n: number) => void = () => undefined;
  constructor(store: Store) {
    this.store = store; try { this.owner = JSON.parse(localStorage.getItem(KEY) ?? "null"); } catch { /* unreadable */ }
    // Now and then, when something has happened, and when the page is put away.
    setInterval(() => { if (this.owner ? this.store.queue.length : this.store.queue.length > LONG) void this.sync().catch(() => undefined); }, 120_000);
    document.addEventListener("visibilitychange", () => { if (document.hidden && this.owner && this.store.queue.length) { clearTimeout(this.timer); this.timer = window.setTimeout(() => void this.sync().catch(() => undefined), 50); } });
  }
  get ticket() { return this.owner ? `${this.owner.id}.${this.owner.key}` : ""; }
  private keep() { try { localStorage.setItem(KEY, JSON.stringify(this.owner)); } catch { /* lasts until the page closes */ } }
  private async send<T>(path: string, body: unknown = {}): Promise<T> {
    const stop = new AbortController(), t = setTimeout(() => stop.abort(), 15_000);
    try {
      const r = await fetch(path, { method: "POST", body: JSON.stringify(body), headers: this.owner ? { authorization: `Owner ${this.ticket}` } : {}, signal: stop.signal }), j = (await r.json().catch(() => ({}))) as T & { why?: string };
      if (!r.ok) throw new PostError(j.why === "who" ? "This garage was opened on another device. Use its code to bring it back here." : j.why || "The post office does not answer.", r.status); return j;
    } catch (e) { if (e instanceof PostError) throw e; throw new PostError("No connection to the post office. Everything else works without it.", 0); } finally { clearTimeout(t); }
  }
  /** One letter after the other, never two at once. */
  private queue<T>(f: () => Promise<T>): Promise<T> { const p = this.line.then(f, f); this.line = p.catch(() => undefined); return p; }
  join() { return this.queue(async () => { if (!this.owner) { this.owner = { ...(await this.send<Omit<Owner, "rev">>("/api/join")), rev: -1 }; this.keep(); } }).then(() => this.sync()); }
  /** Tells the server what happened, and takes its word where the two differ. */
  sync(full = false): Promise<void> {
    if (!this.owner) return this.join();
    return this.queue(async () => {
      const s = this.store; let ask = full;
      for (let k = 0; k < 60; k++) {
        const acts = s.queue.slice(0, MANY), a = await this.send<Answer>("/api/sync", { seed: s.start, from: acts[0]?.n ?? s.n + 1, rev: this.owner!.rev, acts: acts.map((q) => q.a as Action), full: ask }); ask = false;
        if (a.state) s.take(a.state, a.n); else s.confirmed(a.n); if (a.refused) this.onfix(a.refused); this.owner!.rev = a.rev; this.keep();
        if (s.queue.length) continue; if (a.state || a.sum === sumOf(s.state)) return; ask = true;
      }
    });
  }
  async room(): Promise<string> { await this.sync(); return (await this.send<{ code: string }>("/api/room")).code; }
  async recover(code: string) {
    const was = this.owner; this.owner = null; try { const r = await this.send<{ id: string; key: string }>("/api/recover", { code }); this.owner = { ...r, code: code.toUpperCase().replace(/[^A-Z0-9]/g, ""), rev: -1 }; } catch (e) { this.owner = was; throw e; }
    await this.queue(async () => { const a = await this.send<Answer>("/api/sync", { seed: 0, from: 1, rev: -1, acts: [], full: true }); this.owner!.rev = a.rev; this.keep(); this.store.adopt(a.state!, a.n); });
  }
}
