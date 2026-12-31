import { SURFACES, torqueAt, type Spec } from "../vehicle.ts";
import { heightAt, type Land, type Road } from "../world/land.ts";
import { CIRCUITS, type CircuitPlan, type P } from "../world/layout.ts";

export const GAP = 4;

export interface Track {
  plan: { id: string; name: string; laps: number; closed: boolean };
  /** The ideal line, one point every four metres. */
  x: Float32Array;
  z: Float32Array;
  y: Float32Array;
  dx: Float32Array;
  dz: Float32Array;
  /** Bend of the line, positive to the left. */
  bend: Float32Array;
  /** Free road to the left and right of the line. */
  left: Float32Array;
  right: Float32Array;
  grip: Float32Array;
  count: number;
  length: number;
  closed: boolean;
}

interface Corridor { x: number; z: number; half: number; grip: number }

const nearest = (r: Road, p: P) => {
  let best = 0, d = Infinity;
  for (let k = 0; k < r.count; k++) { const e = Math.hypot(r.x[k] - p[0], r.z[k] - p[1]); if (e < d) { d = e; best = k; } }
  return best;
};

const built = new WeakMap<Land, Map<string, Track>>();
export function buildTrack(land: Land, id: string): Track {
  let mine = built.get(land); if (!mine) built.set(land, (mine = new Map()));
  let t = mine.get(id); if (!t) mine.set(id, (t = makeTrack(land, id)));
  return t;
}
function makeTrack(land: Land, id: string): Track {
  const plan = CIRCUITS.find((c) => c.id === id) as CircuitPlan;
  const centre: Corridor[] = [];
  for (const [road, from, to, dir] of plan.legs) {
    const r = land.roads.find((q) => q.id === road)!;
    const a = nearest(r, from), b = nearest(r, to), grip = SURFACES[r.plan.surface].grip;
    let k = a;
    const whole = a === b;
    for (let guard = 0; guard < r.count + 2; guard++) {
      centre.push({ x: r.x[k], z: r.z[k], half: r.plan.half, grip });
      if (k === b && (!whole || guard > 0)) break;
      k += dir;
      if (r.closed) k = (k + r.count) % r.count;
      else if (k < 0 || k >= r.count) break;
    }
  }
  return lineThrough(land, centre, { id, name: plan.name, laps: plan.laps, closed: true });
}

/** A line for any chain of places: drives between two spots, the drift grounds, the drag strip. */
export function pathTrack(land: Land, id: string, name: string, points: P[], half: number, closed: boolean, grip = 1, laps = 1, straight = false): Track {
  const centre: Corridor[] = [];
  for (let k = 0; k < points.length - (closed ? 0 : 1); k++) {
    const a = points[k], b = points[(k + 1) % points.length], n = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / 2));
    for (let q = 0; q < n; q++) centre.push({ x: a[0] + ((b[0] - a[0]) * q) / n, z: a[1] + ((b[1] - a[1]) * q) / n, half, grip });
  }
  if (!closed) centre.push({ x: points[points.length - 1][0], z: points[points.length - 1][1], half, grip });
  return lineThrough(land, centre, { id, name, laps, closed }, straight);
}

function lineThrough(land: Land, centre: Corridor[], plan: Track["plan"], straight = false): Track {
  const closed = plan.closed, margin = 1.35;
  // Each square of twelve metres knows the pieces of road in and around it.
  const cell = 12, key = (i: number, j: number) => (i + 512) * 1024 + (j + 512), own = new Map<number, Corridor[]>(), around = new Map<number, Corridor[]>();
  for (const c of centre) { const k = key(Math.floor(c.x / cell), Math.floor(c.z / cell)), l = own.get(k); if (l) l.push(c); else own.set(k, [c]); }
  const gather = (i: number, j: number, r: number) => { const l: Corridor[] = []; for (let a = i - r; a <= i + r; a++) for (let b = j - r; b <= j + r; b++) { const o = own.get(key(a, b)); if (o) l.push(...o); } return l; };
  let away = Infinity;
  /** The nearest piece of road; `away` is then the distance to its edge, negative inside. */
  const close = (x: number, z: number): Corridor | null => {
    const i = Math.floor(x / cell), j = Math.floor(z / cell), k = key(i, j); let l = around.get(k);
    if (!l) { l = gather(i, j, 1); if (!l.length) l = gather(i, j, 4); around.set(k, l); }
    let best: Corridor | null = null; away = Infinity;
    for (let q = 0; q < l.length; q++) { const c = l[q], dx = c.x - x, dz = c.z - z, e = Math.sqrt(dx * dx + dz * dz) - c.half; if (e < away) { away = e; best = c; } }
    return best;
  };
  let pts: P[] = centre.map((c) => [c.x, c.z]);
  // The line with the least bend inside the road, coarse first, then finer.
  for (const [every, rounds] of straight ? [] : ([[16, 900], [8, 700], [GAP, 500]] as const)) {
    pts = spread(pts, closed, every);
    const n = pts.length, px = Float64Array.from(pts, (p) => p[0]), pz = Float64Array.from(pts, (p) => p[1]), ox = new Float64Array(n), oz = new Float64Array(n), first = closed ? 0 : 2, last = n - first;
    for (let round = 0; round < rounds; round++) {
      ox.set(px); oz.set(pz);
      for (let k = first; k < last; k++) {
        const a = k > 1 ? k - 2 : k - 2 + n, b = k > 0 ? k - 1 : n - 1, c = k < n - 1 ? k + 1 : 0, d = k < n - 2 ? k + 2 : k + 2 - n;
        px[k] = ox[k] - 0.055 * (ox[a] - 4 * ox[b] + 6 * ox[k] - 4 * ox[c] + ox[d]) + 0.012 * (ox[b] + ox[c] - 2 * ox[k]);
        pz[k] = oz[k] - 0.055 * (oz[a] - 4 * oz[b] + 6 * oz[k] - 4 * oz[c] + oz[d]) + 0.012 * (oz[b] + oz[c] - 2 * oz[k]);
        const near = close(px[k], pz[k]);
        if (near && away > -margin) {
          const dx = px[k] - near.x, dz = pz[k] - near.z, l = Math.sqrt(dx * dx + dz * dz) || 1, over = away + margin;
          px[k] -= (dx / l) * over; pz[k] -= (dz / l) * over;
        }
      }
    }
    pts = Array.from(px, (x, k) => [x, pz[k]] as P);
  }
  pts = spread(pts, closed, GAP);
  const n = pts.length, F = () => new Float32Array(n);
  const t: Track = { plan, x: F(), z: F(), y: F(), dx: F(), dz: F(), bend: F(), left: F(), right: F(), grip: F(), count: n, length: 0, closed };
  const at = (k: number) => pts[closed ? (k + n) % n : Math.max(0, Math.min(n - 1, k))];
  for (let k = 0; k < n; k++) {
    const [ax, az] = at(k - 1), [bx, bz] = at(k + 1), [x, z] = pts[k], l = Math.hypot(bx - ax, bz - az) || 1;
    t.x[k] = x; t.z[k] = z; t.y[k] = heightAt(land, x, z);
    t.dx[k] = (bx - ax) / l; t.dz[k] = (bz - az) / l;
    if (closed || k < n - 1) t.length += Math.hypot(at(k + 1)[0] - x, at(k + 1)[1] - z);
    for (const [side, room] of [[1, t.left], [-1, t.right]] as const) {
      let w = 0;
      while (w < 14 && (close(x + t.dz[k] * w * side, z - t.dx[k] * w * side), away < -0.2)) w += 0.4;
      room[k] = w;
    }
    t.grip[k] = close(x, z)?.grip ?? 1;
  }
  const raw = F();
  for (let k = 0; k < n; k++) {
    const a = closed ? (k - 1 + n) % n : Math.max(0, k - 1), b = closed ? (k + 1) % n : Math.min(n - 1, k + 1);
    const cross = t.dz[a] * t.dx[b] - t.dx[a] * t.dz[b];
    raw[k] = Math.asin(Math.max(-1, Math.min(1, cross))) / (2 * GAP);
  }
  for (let k = 0; k < n; k++) t.bend[k] = (raw[(k - 1 + n) % n] + 2 * raw[k] + raw[(k + 1) % n]) / 4;
  return t;
}

function spread(raw: P[], closed: boolean, every: number): P[] {
  const p = closed ? [...raw, raw[0]] : raw, len = [0];
  for (let i = 1; i < p.length; i++) len.push(len[i - 1] + Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]));
  const total = len[len.length - 1], n = Math.max(4, Math.round(total / every)), out: P[] = [];
  for (let k = 0, j = 1; k < (closed ? n : n + 1); k++) {
    const s = (total * k) / n;
    while (j < len.length - 1 && len[j] < s) j++;
    const f = (s - len[j - 1]) / Math.max(1e-9, len[j] - len[j - 1]);
    out.push([p[j - 1][0] + (p[j][0] - p[j - 1][0]) * f, p[j - 1][1] + (p[j][1] - p[j - 1][1]) * f]);
  }
  return out;
}

/** The speed a car can carry at every point of the line. `wet` is 0 dry to 1 streaming. */
export function speeds(t: Track, s: Spec, wet = 0): Float32Array {
  const n = t.count, v = new Float32Array(n), g = 9.81, tyre = Math.min(s.grip[0], s.grip[1]);
  const mu = (k: number) => {
    const loose = t.grip[k] < 0.7 ? 1 + 0.28 * s.loose : 1;
    return tyre * t.grip[k] * loose * (1 - wet * (0.32 - 0.14 * s.tread)) * 0.97;
  };
  const top = topSpeed(s);
  // Over a crest the car gets light, and lifting bodywork does the same.
  const crest = (i: number) => {
    const k = t.closed ? (i + n) % n : Math.max(0, Math.min(n - 1, i));
    const w = 2, a = t.closed ? (k - w + n) % n : Math.max(0, k - w), b = t.closed ? (k + w) % n : Math.min(n - 1, k + w);
    return -(t.y[a] - 2 * t.y[k] + t.y[b]) / (w * GAP) ** 2;
  };
  for (let k = 0; k < n; k++) {
    const light = 1.25 * Math.max(0, crest(k - 1), crest(k), crest(k + 1)) + (s.lift[0] + s.lift[1]) / s.mass;
    v[k] = Math.min(top, Math.sqrt((mu(k) * g) / Math.max(1e-4, Math.abs(t.bend[k]) * 1.04 + mu(k) * light)));
  }
  const laps = t.closed ? 2 : 1;
  for (let r = 0; r < laps * n; r++) {
    const k = n - 1 - (r % n), b = t.closed ? (k + 1) % n : Math.min(n - 1, k + 1);
    const side = (v[b] * v[b] * Math.abs(t.bend[k])) / (mu(k) * g), slope = (t.y[b] - t.y[k]) / GAP;
    const slow = mu(k) * g * 0.78 * Math.sqrt(Math.max(0.05, 1 - side * side)) + g * slope;
    v[k] = Math.min(v[k], Math.sqrt(v[b] * v[b] + 2 * Math.max(1.5, slow) * GAP));
  }
  return v;
}

export function topSpeed(s: Spec): number {
  let v = 5;
  for (; v < 110; v += 0.5) {
    let best = 0;
    for (const ratio of s.gears) {
      const rpm = (v / s.radius) * ratio * s.final * 9.549;
      if (rpm < s.redline) best = Math.max(best, (torqueAt(s, rpm) * (1 + s.boost) * ratio * s.final * 0.9) / s.radius);
    }
    if (best < s.drag * v * v * 0.6 + s.mass * 9.81 * 0.012 * s.roll) break;
  }
  return v;
}

/** Finds the place on the line near a point; looks around the last place first. */
export function locate(t: Track, x: number, z: number, hint = -1): { k: number; s: number; off: number } {
  let best = 0, d = Infinity;
  const look = (k: number) => { const e = (t.x[k] - x) ** 2 + (t.z[k] - z) ** 2; if (e < d) { d = e; best = k; } };
  if (hint >= 0) for (let q = -10; q <= 14; q++) look(t.closed ? (hint + q + t.count) % t.count : Math.max(0, Math.min(t.count - 1, hint + q)));
  if (hint < 0 || d > 900) for (let k = 0; k < t.count; k++) look(k);
  const along = (x - t.x[best]) * t.dx[best] + (z - t.z[best]) * t.dz[best];
  const off = (x - t.x[best]) * t.dz[best] - (z - t.z[best]) * t.dx[best];
  return { k: best, s: best * (t.length / (t.closed ? t.count : t.count - 1)) + along, off };
}
