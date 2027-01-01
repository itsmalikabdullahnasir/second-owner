import { apply, newCareer, type Action, type News, type State } from "../../shared/game/career.ts";

/** What this browser remembers: the life, what the server has not heard yet, and the settings. */
export interface Settings {
  all: number; engine: number; world: number; tools: number; music: number; ui: number;
  quality: "auto" | "low" | "medium" | "high"; unit: "kmh" | "mph"; shake: number; blur: number; calm: boolean; light: boolean;
  abs: boolean; traction: boolean; stability: boolean; autoGears: boolean; line: boolean; radio: boolean; keys: Record<string, string[]>; camera: "chase" | "bonnet" | "cockpit"; touch: "auto" | "on" | "off";
}
export const DEFAULTS: Settings = { all: 0.8, engine: 0.9, world: 0.8, tools: 0.8, music: 0.55, ui: 0.7, quality: "auto", unit: "kmh", shake: 1, blur: 0.5, calm: matchMedia("(prefers-reduced-motion: reduce)").matches, light: false, abs: true, traction: true, stability: true, autoGears: true, line: true, radio: true, keys: {}, camera: "chase", touch: "auto" };

const LIFE = "second-owner/life", SET = "second-owner/settings";
const read = <T>(k: string): T | null => { try { const v = localStorage.getItem(k); return v ? (JSON.parse(v) as T) : null; } catch { return null; } };

export interface Sent { n: number; a: Action }
export class Store {
  state: State;
  /** Everything that happened since the server last nodded. The server repeats it by the same rules. */
  queue: Sent[] = [];
  start: number;
  n = 0;
  fresh: boolean;
  settings: Settings;
  private hear = new Set<(s: State, a: Action | null, news: News[]) => void>();
  /** Set while a trade or a bet is being settled: nothing else may change hands. */
  locked = false;
  broken = false;

  constructor() {
    const kept = read<{ state: State; queue: Sent[]; n: number; start: number }>(LIFE);
    this.settings = { ...DEFAULTS, ...read<Settings>(SET) };
    this.fresh = !kept?.state?.v;
    this.start = kept?.start ?? crypto.getRandomValues(new Uint32Array(1))[0];
    this.state = this.fresh ? newCareer(this.start) : kept!.state;
    this.queue = kept?.queue ?? [];
    this.n = kept?.n ?? 0;
  }

  on(f: (s: State, a: Action | null, news: News[]) => void) { this.hear.add(f); return () => { this.hear.delete(f); }; }
  /** Does one thing. The answer says why, if it can not be done. */
  do(a: Action): { ok: true; news: News[] } | { ok: false; why: string } {
    if (this.locked && !["heard", "name"].includes(a.t)) return { ok: false, why: "First finish the deal on the table." };
    const r = apply(this.state, a);
    if (!r.ok) return r;
    this.state = r.state;
    this.queue.push({ n: ++this.n, a });
    this.save();
    for (const f of this.hear) f(this.state, a, r.news);
    return { ok: true, news: r.news };
  }
  /** The server's word replaces ours. */
  take(state: State, n: number) {
    this.state = state;
    this.queue = this.queue.filter((q) => q.n > n);
    for (const q of this.queue) { const r = apply(this.state, q.a); if (r.ok) this.state = r.state; }
    // The server counts without gaps.
    this.queue.forEach((q, k) => (q.n = n + 1 + k)); this.n = n + this.queue.length;
    this.save();
    for (const f of this.hear) f(this.state, null, []);
  }
  /** Another life, opened with its recovery code. */
  adopt(state: State, n: number) { this.queue = []; this.take(state, n); }
  confirmed(n: number) { this.queue = this.queue.filter((q) => q.n > n); this.save(); }
  save() {
    try { localStorage.setItem(LIFE, JSON.stringify({ state: this.state, queue: this.queue, n: this.n, start: this.start })); this.broken = false; } catch { this.broken = true; }
  }
  keep(s: Partial<Settings>) { Object.assign(this.settings, s); try { localStorage.setItem(SET, JSON.stringify(this.settings)); } catch { /* full or forbidden: the settings last until the page closes */ } }
  car(id: string) { return this.state.cars.find((c) => c.id === id); }
}
