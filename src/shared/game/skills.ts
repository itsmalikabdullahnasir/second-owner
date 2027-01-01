/** What the eyes of the crowd see: angle, air, near misses. Tricks in a row multiply each other until a knock or a pause ends it. */
export interface Look {
  /** Metres a second. */
  speed: number;
  /** Degrees between nose and way. */
  angle: number;
  /** Wheels on the ground, 0 to 4. */
  wheels: number;
  upright: boolean;
  /** Radians a second around the vertical. */
  yaw: number;
  /** The strongest blow since the last look, metres a second. */
  blow: number;
  /** Others on the road: how far the sides are apart, and how fast they pass. */
  others: { id: number; gap: number; pass: number }[];
}
export type Trick = "drift" | "air" | "near" | "speed" | "spin" | "pass" | "gull" | "star";
export const TRICK: Record<Trick, string[]> = {
  drift: ["Sideways", "Very sideways", "Mostly sideways"], air: ["Air", "More air", "Gull's view"], near: ["Near miss", "Nearer miss", "Paint to paint"], speed: ["Quick", "Very quick", "Blown away"],
  spin: ["About turn", "About turn", "About turn"], pass: ["Passed", "Passed", "Passed"], gull: ["Tin gull", "Tin gull", "Tin gull"], star: ["Star", "Two stars", "Three stars"],
};
export interface Said { what: "trick" | "bank" | "lost" | "saved"; text: string; points: number }

export class Chain {
  points = 0; kinds = new Set<Trick>(); tricks = 0; rest = 0; last = "";
  most = 5; wait = 3.2; lives = 0;
  private spare = 0; private drift = 0; private driftFor = 0; private calm = 0; private air = 0; private fast = 0; private turned = 0; private turnFor = 0; private seen = new Map<number, number>(); private near = new Map<number, number>(); private t = 0;
  private news: Said[] = [];
  constructor(perks: string[] = []) { if (perks.includes("breath")) this.wait += 2; if (perks.includes("seven")) this.most = 7; this.lives = this.spare = perks.includes("nerves") ? 1 : 0; }
  get times() { return Math.min(this.most, 1 + Math.floor((this.kinds.size - 1) * 0.75 + (this.tricks - 1) * 0.25)); }
  get on() { return this.points > 0; }
  get total() { return Math.round(this.points * Math.max(1, this.times)); }
  /** What is being built up right now and not yet counted. */
  get now() { return Math.round(this.drift); }
  add(k: Trick, points: number, level = 0) {
    this.points += points; this.kinds.add(k); this.tricks++; this.rest = 0; this.last = TRICK[k][Math.min(2, level)]; this.news.push({ what: "trick", text: this.last, points: Math.round(points) });
  }
  tick(dt: number, v: Look): Said[] {
    this.news = []; this.t += dt;
    if (v.blow > 1 && (this.on || this.drift > 30)) {
      this.drift = this.driftFor = 0;
      if (this.spare > 0) { this.spare--; this.news.push({ what: "saved", text: "Nerves held", points: 0 }); } else { const p = this.total; this.drop(); this.news.push({ what: "lost", text: "Chain broken", points: p }); }
      return this.news;
    }
    // Sideways
    if (v.speed > 7 && v.angle > 14 && v.angle < 105 && v.wheels > 1) { this.calm = 0; this.driftFor += dt; this.drift += dt * Math.min(60, v.angle) * v.speed * 0.16; this.rest = 0; } else if (this.drift) {
      this.calm += dt; if (this.calm > 0.55) { if (this.driftFor > 0.7 && this.drift > 40) this.add("drift", this.drift, this.driftFor > 5 ? 2 : this.driftFor > 2.4 ? 1 : 0); this.drift = this.driftFor = this.calm = 0; }
    }
    // Off the ground
    if (v.wheels === 0 && v.upright) this.air += dt; else if (this.air) { if (this.air > 0.38 && v.wheels > 0 && v.upright) this.add("air", 120 + this.air * 420, this.air > 1.5 ? 2 : this.air > 0.9 ? 1 : 0); this.air = 0; }
    // Flat out
    if (v.speed > 41.5 && v.wheels > 1) { this.fast += dt; if (this.fast > 2.5) { this.fast = 0; this.add("speed", v.speed * 5, v.speed > 62 ? 2 : v.speed > 51 ? 1 : 0); } } else this.fast = Math.max(0, this.fast - dt);
    // Right round on purpose
    if (v.speed > 4.5 && Math.abs(v.yaw) > 1.2) { this.turned += v.yaw * dt; this.turnFor += dt; if (Math.abs(this.turned) > 2.75 && this.turnFor < 2.6) { this.add("spin", 260); this.turned = -99 * Math.sign(this.turned); } } else { this.turned = this.turnFor = 0; }
    // Past somebody with a hand's width to spare: counted when they are behind, and only without a touch
    for (const o of v.others) {
      const was = this.near.get(o.id);
      if (o.gap < 1.5 && o.pass > 9 && v.speed > 11) this.near.set(o.id, Math.min(was ?? 9, o.gap));
      else if (was !== undefined && o.gap > 3) { this.near.delete(o.id); if (this.t - (this.seen.get(o.id) ?? -99) > 4) { this.seen.set(o.id, this.t); this.add("near", 180 + (1.5 - Math.max(0, was)) * 160, was < 0.45 ? 2 : was < 0.9 ? 1 : 0); } }
    }
    if (v.blow > 0.3) this.near.clear();
    if (this.on && !this.drift) { this.rest += dt; if (this.rest > this.wait) { const p = this.total, text = `×${this.times}`; this.banked++; this.drop(); this.news.push({ what: "bank", text, points: p }); } }
    return this.news;
  }
  /** The chain as it is, and back to it. The counter of banked chains stops anybody from cashing one twice. */
  banked = 0;
  keep() { const { news: _n, kinds, seen, near, ...rest } = this as unknown as Record<string, unknown> & { news: unknown; kinds: Set<Trick>; seen: Map<number, number>; near: Map<number, number> }; void _n; return { rest, kinds: new Set(kinds), seen: new Map(seen), near: new Map(near) }; }
  back(k: ReturnType<Chain["keep"]>) { if (k.rest.banked !== this.banked) { this.drop(); return; } Object.assign(this, k.rest, { kinds: new Set(k.kinds), seen: new Map(k.seen), near: new Map(k.near) }); }
  /** Forget everything, as if it had not happened. */
  drop() { this.points = this.tricks = this.rest = this.drift = this.driftFor = this.air = this.fast = 0; this.kinds.clear(); this.near.clear(); this.spare = this.lives; }
  /** Count what there is: the drive is over. */
  flush() { const p = this.total; this.banked++; this.drop(); return p; }
}
