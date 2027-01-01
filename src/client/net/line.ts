import { unpack, type Motion } from "../../shared/online/motion.ts";
import type { Ask, Member, Tell, View } from "../../shared/online/talk.ts";
import type { Post } from "./post.ts";

const KEY = "second-owner/room", WAY = "second-owner/way";
/** From the Vercel address the short way leads straight to the rooms. Where a network cuts it, the same talk goes through our own address. */
const WAYS = location.hostname.endsWith(".vercel.app") ? ["https://second-owner.malikabdullahnasir5.workers.dev", location.origin] : [location.origin];
type Hear = (m: Tell) => void;
/** The line to a room. It mends itself when it breaks, because the room keeps the chair for a minute. */
export class Line {
  view: View | null = null; code = ""; state: "off" | "calling" | "on" | "broken" = "off"; why = ""; private ws: WebSocket | null = null; private post: Post; private ears = new Set<Hear>(); private tries = 0; private since = 0; private timer = 0; private off = 0; private best = Infinity; private beat = 0; private way = Number(localStorage.getItem(WAY) ?? 0) % WAYS.length;
  onmotion: (m: Motion) => void = () => undefined;
  constructor(post: Post) { this.post = post; addEventListener("online", () => { if (this.state === "broken") this.call(); }); }
  on(f: Hear) { this.ears.add(f); return () => { this.ears.delete(f); }; }
  private tell(m: Tell) { for (const f of [...this.ears]) f(m); }
  /** The clock of the room, in milliseconds. */
  get now() { return Date.now() + this.off; }
  get me(): Member | null { return this.view?.members.find((m) => m.id === this.view!.me) ?? null; }
  get others(): Member[] { return this.view?.members.filter((m) => m.id !== this.view!.me) ?? []; }
  name(id: string) { return this.view?.members.find((m) => m.id === id)?.name ?? "somebody who left"; }
  /** The room this page was in before it was loaded again. */
  static last() { try { return sessionStorage.getItem(KEY) ?? ""; } catch { return ""; } }

  enter(code: string): Promise<void> {
    this.leave(); this.code = code.toUpperCase(); this.why = ""; this.since = Date.now(); this.best = Infinity; try { sessionStorage.setItem(KEY, this.code); } catch { /* fine */ }
    return new Promise((ok, no) => { const stop = this.on((m) => { if (m.t === "view") { stop(); ok(); } else if (m.t === "full") { stop(); no(new Error(m.why)); } }); this.call(); });
  }
  private call() {
    clearTimeout(this.timer); this.state = this.view ? "broken" : "calling"; const ws = new WebSocket(`${WAYS[this.way].replace("http", "ws")}/api/room/${this.code}`, ["owner", this.post.ticket]); ws.binaryType = "arraybuffer"; this.ws = ws; let opened = false; const slow = setTimeout(() => ws.close(), WAYS.length > 1 && !this.way ? 4000 : 9000);
    ws.onopen = () => { clearTimeout(slow); opened = true; this.tries = 0; try { localStorage.setItem(WAY, String(this.way)); } catch { /* fine */ } for (let k = 0; k < 6; k++) setTimeout(() => this.ping(), k * 180); clearInterval(this.beat); this.beat = window.setInterval(() => this.ping(), 20_000); };
    ws.onmessage = (e) => {
      if (this.ws !== ws) return; if (typeof e.data !== "string") { const m = unpack(e.data as ArrayBuffer); if (m) this.onmotion(m); return; }
      const m = JSON.parse(e.data) as Tell; if (m.t === "pong") { const now = Date.now(), trip = now - m.c; if (trip < this.best) { this.best = trip; this.off = m.s - (now + m.c) / 2; } this.best += 2; return; }
      if (m.t === "view") { this.view = m.v; this.state = "on"; this.since = 0; if (this.best === Infinity) this.off = m.v.now - Date.now(); } if (m.t === "full") { this.end(m.why); } this.tell(m);
    };
    ws.onclose = (e) => {
      clearTimeout(slow); if (this.ws !== ws) return; this.ws = null; clearInterval(this.beat);
      const other = !opened && WAYS.length > 1; if (other) this.way = (this.way + 1) % WAYS.length;
      if (e.code === 4001) { this.end("The room was opened in another window."); this.tell({ t: "full", why: this.why }); return; }
      if (!this.code) return; this.since ||= Date.now(); this.state = this.view ? "broken" : "calling";
      if (Date.now() - this.since > 75_000) { this.end("The line to the room is gone."); this.tell({ t: "full", why: this.why }); return; }
      this.tell({ t: "state" }); this.timer = window.setTimeout(() => this.call(), other && this.tries++ < 1 ? 20 : Math.min(6000, 300 * 2 ** this.tries++));
    };
  }
  private ping() { this.say({ t: "ping", c: Date.now() }); }
  private end(why: string) { this.why = why; this.view = null; this.code = ""; this.state = "off"; clearTimeout(this.timer); clearInterval(this.beat); const w = this.ws; this.ws = null; w?.close(); try { sessionStorage.removeItem(KEY); } catch { /* fine */ } }
  say(a: Ask): boolean { if (this.ws?.readyState !== WebSocket.OPEN) return false; this.ws.send(JSON.stringify(a)); return true; }
  move(b: ArrayBuffer) { if (this.ws?.readyState === WebSocket.OPEN && this.ws.bufferedAmount < 4000) this.ws.send(b); }
  leave() { if (!this.code) return; this.say({ t: "bye" }); this.end(""); }
}
