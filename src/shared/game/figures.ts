import { torqueAt, type Spec } from "../vehicle.ts";

/** What a car does, worked out from the same numbers the road uses. */
export interface Figures { power: number; mass: number; nose: number; sprint: number; top: number; stop: number; corner: number; /** Above 0 the nose runs wide first, below 0 the tail comes first. */ balance: number; curve: [number, number][]; run: [number, number][] }

const G = 9.81;
/** Share of the grip an axle has left when the car leans: more weight moving across it means less grip. */
function axles(s: Spec, lat: number): [number, number] {
  const base = s.a + s.b, load = [(s.mass * G * s.b) / base, (s.mass * G * s.a) / base];
  const stiff = [0, 1].map((k) => s.spring[k] * s.track ** 2 * 0.5 + s.bar[k] * s.track ** 2 * 0.5), all = stiff[0] + stiff[1];
  return [0, 1].map((k) => {
    const move = (s.mass * lat * s.cg * (stiff[k] / all)) / s.track, w = load[k] / 2, over = (x: number) => 1 - 0.09 * (x / s.designLoad - 1);
    const hold = s.grip[k] * ((w + move) * over(w + move) + Math.max(0, w - move) * over(Math.max(0, w - move)));
    // How much sideways the axle can hold, in g of its own load.
    return hold / load[k];
  }) as [number, number];
}

export function figuresOf(s: Spec): Figures {
  let watts = 0; const curve: [number, number][] = [];
  for (let r = 1000; r <= s.redline; r += 100) { const w = torqueAt(s, r) * (1 + s.boost * Math.min(1, r / 3600)) * r / 9549; curve.push([r, w * 1.341]); watts = Math.max(watts, w); }
  const base = s.a + s.b;
  let v = 0, t = 0, x = 0, sprint = 99, gear = 0, wait = 0, top = 0; const run: [number, number][] = [[0, 0]];
  while (t < 60) {
    const dt = 0.02, rpm = Math.max(s.idle * 1.6, (v / s.radius) * s.gears[gear] * s.final * 9.549);
    if (rpm > s.redline * 0.97 && gear < s.gears.length - 1) { gear++; wait = s.shiftTime; }
    let push = 0;
    if ((wait -= dt) <= 0 && rpm <= s.redline * 1.01) push = (torqueAt(s, rpm) * (1 + s.boost * Math.min(1, t / (s.lag + 0.3))) * s.gears[gear] * s.final * 0.9) / s.radius;
    const acc = Math.max(0, push / s.mass), shift = (acc * s.cg) / base, front = (s.b / base) * G - shift, rear = (s.a / base) * G + shift;
    const hold = s.drive === "front" ? front * s.grip[0] : s.drive === "rear" ? rear * s.grip[1] : front * s.grip[0] + rear * s.grip[1];
    v += (Math.min(acc, hold) - (s.drag * v * v * 0.6) / s.mass - 0.012 * s.roll * G) * dt; v = Math.max(0, v); x += v * dt; t += dt;
    if (v >= 27.78 && sprint === 99) sprint = t;
    if (Math.round(t * 50) % 12 === 0 && t <= 24) run.push([t, v * 3.6]);
    top = Math.max(top, v);
  }
  let vb = 27.78, stop = 0; const mu = (s.grip[0] * s.b + s.grip[1] * s.a) / base;
  const force = s.brake / s.radius;
  while (vb > 0) { const d = Math.min(mu * G * 0.97, (force * 2) / s.mass) + (s.drag * vb * vb * 0.6) / s.mass; vb -= d * 0.01; stop += Math.max(0, vb) * 0.01; }
  const [f, r] = axles(s, 8.2);
  return { power: watts * 1.341, mass: s.mass, nose: (s.b / base) * 100, sprint, top: top * 3.6, stop, corner: Math.min(f, r), balance: (r - f) * 100 / ((f + r) / 2), curve, run };
}

/** One plain sentence about what has changed. */
export function sentence(a: Figures, b: Figures): string {
  const say: [number, string][] = [], d = (x: number, y: number) => (y - x) / Math.max(0.001, Math.abs(x));
  const push = (size: number, more: string, less: string, least = 0.008) => { if (Math.abs(size) > least) say.push([Math.abs(size), size > 0 ? more : less]); };
  push(-d(a.sprint, b.sprint), "pulls away harder", "takes longer to get going"); push(d(a.top, b.top), "runs faster on the straight", "runs out of breath sooner on the straight");
  push(-d(a.stop, b.stop) * 1.3, "stops shorter", "needs more road to stop"); push(d(a.corner, b.corner) * 1.8, "holds on longer in corners", "lets go earlier in corners");
  push((a.balance - b.balance) / 22, "turns in faster, slides sooner", "is calmer, and runs wide sooner", 0.012); push(-d(a.mass, b.mass) * 1.5, "feels lighter on its feet", "carries more weight about");
  if (!say.length) return "You would need a very good day to feel the difference.";
  say.sort((x, y) => y[0] - x[0]);
  const s = say.slice(0, 2).map((x) => x[1]), clash = say.length > 1;
  const text = clash ? `${s[0]}, and ${s[1]}` : s[0];
  return text[0].toUpperCase() + text.slice(1) + ".";
}
