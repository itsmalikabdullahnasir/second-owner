import type { Ground, GroundPoint, Surface } from "../vehicle.ts";
import { AREAS, ROADS, SIZE, type P } from "./layout.ts";

export const CELL = 2;
export const N = SIZE / CELL + 1;
const HALF = SIZE / 2;

const hash = (x: number, y: number) => {
  let h = Math.imul(x, 374761393) + Math.imul(y, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
export function noise(x: number, y: number): number {
  const i = Math.floor(x), j = Math.floor(y), f = x - i, g = y - j;
  const u = f * f * f * (f * (f * 6 - 15) + 10), v = g * g * g * (g * (g * 6 - 15) + 10);
  return ((hash(i, j) * (1 - u) + hash(i + 1, j) * u) * (1 - v) + (hash(i, j + 1) * (1 - u) + hash(i + 1, j + 1) * u) * v) * 2 - 1;
}
export function fbm(x: number, y: number, octaves: number): number {
  let s = 0, a = 0.5;
  for (let k = 0; k < octaves; k++, x = x * 2.03 + 17.1, y = y * 2.03 + 9.7, a *= 0.5) s += noise(x, y) * a;
  return s;
}
const step = (a: number, b: number, x: number) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const bell = (x: number, z: number, cx: number, cz: number, r: number) => Math.exp(-((x - cx) ** 2 + (z - cz) ** 2) / (r * r));

/** The land before anybody built on it. */
export function wild(x: number, z: number): number {
  const shore = -585 - 26 * noise(x * 0.004 + 3, 1.7) + 55 * step(560, 760, x) - 30 * step(-300, -600, x);
  const inland = z - shore;
  let y = inland < 0 ? Math.max(-11, inland * 0.075) : 2.4 * step(0, 34, inland) + 8.5 * step(60, 420, inland);
  const dry = step(10, 160, inland);
  y += 64 * Math.hypot(bell(x, z, 610, 430, 250), 0.6 * bell(x, z, 490, 170, 190)) * dry;
  y += 20 * bell(x, z, -630, 640, 260) + 26 * bell(x, z, 60, 960, 260) + 30 * bell(x, z, 900, 900, 260);
  y += fbm(x * 0.0045, z * 0.0045, 4) * 9 * dry;
  // The airfield was levelled long ago.
  const level = step(150, 30, Math.max(Math.abs((x + 610) * 0.73 - (z + 130) * 0.68) - 190, Math.abs((x + 610) * 0.68 + (z + 130) * 0.73) - 330));
  y += (11 - y) * level;
  // An island: cliffs in the north, west and east.
  const rim = Math.min(1010 - Math.abs(x), 965 - z) + noise(x * 0.012 + 5, z * 0.012) * 26 + noise(x * 0.05, z * 0.05) * 7;
  if (rim < 60) y = Math.min(y, rim < 0 ? -9 : -9 + (y + 9) * step(0, 16, rim) * (0.72 + 0.28 * step(10, 60, rim)));
  return y;
}

/** The hole of the quarry with its terraces. Added after the roads have found their way. */
function carve(x: number, z: number): number {
  const d = Math.hypot((x + 625) * 0.92, (z - 590) * 1.05) + noise(x * 0.03, z * 0.03) * 9;
  return -17 * (0.5 * step(122, 112, d) + 0.5 * step(100, 90, d));
}

export interface Road {
  id: string;
  plan: (typeof ROADS)[number];
  /** Points every two metres. */
  x: Float32Array;
  z: Float32Array;
  y: Float32Array;
  /** Direction of travel. */
  dx: Float32Array;
  dz: Float32Array;
  count: number;
  closed: boolean;
}

/** A smooth line through points, sampled evenly. */
export function trace(points: P[], closed: boolean, every = 2): P[] {
  const n = points.length, raw: P[] = [];
  const at = (i: number): P => (closed ? points[((i % n) + n) % n] : i < 0 ? [2 * points[0][0] - points[1][0], 2 * points[0][1] - points[1][1]] : i >= n ? [2 * points[n - 1][0] - points[n - 2][0], 2 * points[n - 1][1] - points[n - 2][1]] : points[i]);
  for (let i = 0; i < (closed ? n : n - 1); i++) {
    const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    // Centripetal Catmull-Rom: no loops at tight corners.
    const t1 = Math.hypot(b[0] - a[0], b[1] - a[1]) ** 0.5, t2 = t1 + Math.hypot(c[0] - b[0], c[1] - b[1]) ** 0.5, t3 = t2 + Math.hypot(d[0] - c[0], d[1] - c[1]) ** 0.5;
    for (let k = 0; k < 40; k++) {
      const t = t1 + ((t2 - t1) * k) / 40, q: P = [0, 0];
      for (const j of [0, 1] as const) {
        const A1 = ((t1 - t) * a[j] + t * b[j]) / t1, A2 = ((t2 - t) * b[j] + (t - t1) * c[j]) / (t2 - t1), A3 = ((t3 - t) * c[j] + (t - t2) * d[j]) / (t3 - t2);
        const B1 = ((t2 - t) * A1 + t * A2) / t2, B2 = ((t3 - t) * A2 + (t - t1) * A3) / (t3 - t1);
        q[j] = ((t2 - t) * B1 + (t - t1) * B2) / (t2 - t1);
      }
      raw.push(q);
    }
  }
  raw.push(closed ? [...raw[0]] : [...points[n - 1]]);
  return even(raw, closed, every);
}

export function even(raw: P[], closed: boolean, every: number): P[] {
  const len = [0];
  for (let i = 1; i < raw.length; i++) len.push(len[i - 1] + Math.hypot(raw[i][0] - raw[i - 1][0], raw[i][1] - raw[i - 1][1]));
  const total = len[len.length - 1], count = Math.max(2, Math.round(total / every)), out: P[] = [];
  for (let k = 0, j = 1; k < (closed ? count : count + 1); k++) {
    const s = (k * total) / count;
    while (j < len.length - 1 && len[j] < s) j++;
    const t = (s - len[j - 1]) / Math.max(1e-9, len[j] - len[j - 1]);
    out.push([raw[j - 1][0] + (raw[j][0] - raw[j - 1][0]) * t, raw[j - 1][1] + (raw[j][1] - raw[j - 1][1]) * t]);
  }
  return out;
}

export function inside(outline: P[], x: number, z: number): number {
  let best = Infinity, odd = false;
  for (let i = 0, j = outline.length - 1; i < outline.length; j = i++) {
    const [ax, az] = outline[j], [bx, bz] = outline[i], ex = bx - ax, ez = bz - az;
    const t = Math.max(0, Math.min(1, ((x - ax) * ex + (z - az) * ez) / (ex * ex + ez * ez)));
    best = Math.min(best, Math.hypot(x - ax - t * ex, z - az - t * ez));
    if (az > z !== bz > z && x < (ex * (z - az)) / ez + ax) odd = !odd;
  }
  return odd ? -best : best;
}

export const SURFACE_LIST: Surface[] = ["grass", "asphalt", "concrete", "cobbles", "gravel", "sand", "water"];

export interface Land {
  height: Float32Array;
  /** Distance to the edge of the nearest road or paved area, negative on it, at most 40. */
  edge: Float32Array;
  /** Surface of that road or area as an index of SURFACE_LIST. */
  kind: Uint8Array;
  /** The same two, for roads alone and for paved areas alone: the picture draws one above the other. */
  roadEdge: Float32Array;
  roadKind: Uint8Array;
  areaEdge: Float32Array;
  areaKind: Uint8Array;
  /** Number of the road the cell belongs to, or 255. */
  owner: Uint8Array;
  roads: Road[];
}

export function buildLand(): Land {
  const height = new Float32Array(N * N), edge = new Float32Array(N * N).fill(40), kind = new Uint8Array(N * N), owner = new Uint8Array(N * N).fill(255);
  const roadEdge = new Float32Array(N * N).fill(40), roadKind = new Uint8Array(N * N), areaEdge = new Float32Array(N * N).fill(40), areaKind = new Uint8Array(N * N);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) height[j * N + i] = wild(i * CELL - HALF, j * CELL - HALF);
  const plain = (x: number, z: number) => bilinear(height, x, z);

  // Heights along the roads: smooth, and equal where they meet.
  const roads: Road[] = [];
  for (const plan of ROADS) {
    const closed = !!plan.closed, pts = trace(plan.points, closed), count = pts.length;
    const x = Float32Array.from(pts, (p) => p[0]), z = Float32Array.from(pts, (p) => p[1]);
    let y = Float32Array.from(pts, (p) => Math.max(2.4, plain(p[0], p[1])));
    const pin = new Float32Array(count).fill(NaN);
    for (const a of AREAS) if (a.level !== undefined) for (let k = 0; k < count; k++) if (inside(a.outline, x[k], z[k]) < plan.half + 2) pin[k] = a.level;
    for (const r of roads)
      for (let k = 0; k < count; k++)
        for (let q = 0; q < r.count; q += 2) {
          const d = Math.hypot(r.x[q] - x[k], r.z[q] - z[k]);
          if (d < r.plan.half + plan.half * 0.6) { pin[k] = r.y[q]; break; }
        }
    for (let round = 0; round < plan.soft * 7; round++) {
      const next = new Float32Array(count);
      for (let k = 0; k < count; k++) {
        const a = closed ? (k - 1 + count) % count : Math.max(0, k - 1), b = closed ? (k + 1) % count : Math.min(count - 1, k + 1);
        next[k] = Number.isNaN(pin[k]) ? (y[a] + y[k] * 2 + y[b]) / 4 : pin[k];
      }
      y = next;
    }
    const dx = new Float32Array(count), dz = new Float32Array(count);
    for (let k = 0; k < count; k++) {
      const a = closed ? (k - 1 + count) % count : Math.max(0, k - 1), b = closed ? (k + 1) % count : Math.min(count - 1, k + 1);
      const l = Math.hypot(x[b] - x[a], z[b] - z[a]);
      dx[k] = (x[b] - x[a]) / l;
      dz[k] = (z[b] - z[a]) / l;
    }
    roads.push({ id: plan.id, plan, x, z, y, dx, dz, count, closed });
  }

  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) height[j * N + i] += carve(i * CELL - HALF, j * CELL - HALF);

  // Paved areas, then roads, press the land flat around them.
  const flat = new Float32Array(N * N), weight = new Float32Array(N * N);
  const paint = (cx: number, cz: number, reach: number, f: (x: number, z: number, at: number) => void) => {
    const i0 = Math.max(0, Math.floor((cx - reach + HALF) / CELL)), i1 = Math.min(N - 1, Math.ceil((cx + reach + HALF) / CELL));
    const j0 = Math.max(0, Math.floor((cz - reach + HALF) / CELL)), j1 = Math.min(N - 1, Math.ceil((cz + reach + HALF) / CELL));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) f(i * CELL - HALF, j * CELL - HALF, j * N + i);
  };
  for (const a of AREAS) {
    const xs = a.outline.map((p) => p[0]), zs = a.outline.map((p) => p[1]);
    const cx = (Math.min(...xs) + Math.max(...xs)) / 2, cz = (Math.min(...zs) + Math.max(...zs)) / 2, reach = Math.max(Math.max(...xs) - cx, Math.max(...zs) - cz) + 24;
    let level = a.level ?? 0;
    if (a.level === undefined) {
      // As high as the road beside it, so that one can drive on.
      let best = Infinity;
      for (const r of roads) for (let k = 0; k < r.count; k++) { const d = Math.abs(inside(a.outline, r.x[k], r.z[k])); if (d < best) { best = d; level = r.y[k]; } }
      if (a.id === "pitfloor") level = roads.find((r) => r.id === "pit")!.y[roads.find((r) => r.id === "pit")!.count - 1];
    }
    paint(cx, cz, reach, (x, z, at) => {
      const d = inside(a.outline, x, z);
      if (d < areaEdge[at] || (d < 0 && !a.drape)) { areaEdge[at] = Math.min(d, areaEdge[at]); areaKind[at] = SURFACE_LIST.indexOf(a.surface); }
      if (a.drape) { if (d < edge[at]) { edge[at] = d; kind[at] = SURFACE_LIST.indexOf(a.surface); } return; }
      if (d < edge[at]) { edge[at] = d; kind[at] = SURFACE_LIST.indexOf(a.surface); }
      // At the quay the land ends at the wall.
      const w = d < 1 ? 4 : a.level !== undefined && height[at] < 1.6 ? 0 : Math.max(0, 1 - (d - 1) / 16) ** 2;
      if (w > 0) { flat[at] += level * w; weight[at] += w; }
    });
  }
  roads.forEach((r, index) => {
    const own = new Map<number, [number, number]>(), reach = r.plan.half + 26;
    for (let k = 0; k < r.count; k++) paint(r.x[k], r.z[k], reach, (x, z, at) => {
      const d = Math.hypot(x - r.x[k], z - r.z[k]);
      const had = own.get(at);
      if (!had || d < had[0]) own.set(at, [d, r.y[k]]);
    });
    for (const [at, [d, y]] of own) {
      const e = d - r.plan.half;
      // The more important road keeps its surface where two cross.
      if (e < edge[at] ? edge[at] >= 0 || owner[at] === 255 : e < 0 && owner[at] === 255) kind[at] = SURFACE_LIST.indexOf(r.plan.surface);
      edge[at] = Math.min(edge[at], e);
      if (e < roadEdge[at]) { if (roadEdge[at] >= 0) roadKind[at] = SURFACE_LIST.indexOf(r.plan.surface); roadEdge[at] = e; }
      if (e < 0 && owner[at] === 255) owner[at] = index;
      const w = e < 1.5 ? 6 : Math.max(0, 1 - (e - 1.5) / 24) ** 3;
      if (w > 0) { flat[at] += y * w; weight[at] += w; }
    }
  });
  // The town is paved along its streets; behind the houses there are gardens.
  const town = AREAS.find((a) => a.drape)!, paving = SURFACE_LIST.indexOf(town.surface);
  for (let at = 0; at < N * N; at++) {
    if (areaKind[at] === paving && areaEdge[at] < 0 && roadEdge[at] > 7.5) {
      const x = (at % N) * CELL - HALF, z = Math.floor(at / N) * CELL - HALF;
      if (AREAS.some((a) => !a.drape && inside(a.outline, x, z) < 0)) continue;
      areaEdge[at] = roadEdge[at] - 9;
      edge[at] = Math.min(roadEdge[at], areaEdge[at]);
      if (edge[at] >= 0) kind[at] = areaKind[at];
    }
  }
  for (let at = 0; at < N * N; at++) {
    const w = Math.min(1, weight[at]);
    if (w > 0) height[at] += (flat[at] / weight[at] - height[at]) * w;
  }
  // A last smoothing of everything that is driven on.
  for (let round = 0; round < 3; round++) {
    const old = height.slice();
    for (let j = 1; j < N - 1; j++) for (let i = 1; i < N - 1; i++) {
      const at = j * N + i;
      if (edge[at] < 4) height[at] = old[at] * 0.4 + (old[at - 1] + old[at + 1] + old[at - N] + old[at + N]) * 0.1 + (old[at - N - 1] + old[at - N + 1] + old[at + N - 1] + old[at + N + 1]) * 0.05;
    }
  }
  return { height, edge, kind, roadEdge, roadKind, areaEdge, areaKind, owner, roads };
}

export function bilinear(a: Float32Array, x: number, z: number): number {
  const u = Math.max(0, Math.min(N - 1.001, (x + HALF) / CELL)), v = Math.max(0, Math.min(N - 1.001, (z + HALF) / CELL));
  const i = Math.floor(u), j = Math.floor(v), f = u - i, g = v - j, at = j * N + i;
  return (a[at] * (1 - f) + a[at + 1] * f) * (1 - g) + (a[at + N] * (1 - f) + a[at + N + 1] * f) * g;
}

export const edgeAt = (land: Land, x: number, z: number) => bilinear(land.edge, x, z);
export const heightAt = (land: Land, x: number, z: number) => bilinear(land.height, x, z);

/** The ground for the wheels. `rain` is the depth of water from the weather, collected in puddles. */
export function groundOf(land: Land, rain: () => number = () => 0): Ground {
  const h = land.height;
  return (x: number, z: number, out: GroundPoint) => {
    const u = Math.max(1, Math.min(N - 2.001, (x + HALF) / CELL)), v = Math.max(1, Math.min(N - 2.001, (z + HALF) / CELL));
    const i = Math.floor(u), j = Math.floor(v), f = u - i, g = v - j;
    // Cubic B-spline: smooth height and smooth slope, so the springs feel the road and not the grid.
    const wx = [(1 - f) ** 3 / 6, (3 * f ** 3 - 6 * f * f + 4) / 6, (-3 * f ** 3 + 3 * f * f + 3 * f + 1) / 6, f ** 3 / 6];
    const wz = [(1 - g) ** 3 / 6, (3 * g ** 3 - 6 * g * g + 4) / 6, (-3 * g ** 3 + 3 * g * g + 3 * g + 1) / 6, g ** 3 / 6];
    const sx = [-((1 - f) ** 2) / 2, (3 * f * f - 4 * f) / 2, (-3 * f * f + 2 * f + 1) / 2, (f * f) / 2];
    const sz = [-((1 - g) ** 2) / 2, (3 * g * g - 4 * g) / 2, (-3 * g * g + 2 * g + 1) / 2, (g * g) / 2];
    let y = 0, gx = 0, gz = 0;
    for (let b = 0; b < 4; b++) {
      const row = Math.min(N - 1, j - 1 + b) * N;
      let line = 0, slope = 0;
      for (let a = 0; a < 4; a++) {
        const q = h[row + Math.min(N - 1, i - 1 + a)];
        line += q * wx[a];
        slope += q * sx[a];
      }
      y += line * wz[b];
      gx += slope * wz[b];
      gz += line * sz[b];
    }
    gx /= CELL; gz /= CELL;
    const l = 1 / Math.sqrt(gx * gx + gz * gz + 1);
    out.y = y;
    out.nx = -gx * l; out.ny = l; out.nz = -gz * l;
    const e = bilinear(land.edge, x, z);
    const near = land.kind[Math.round(v) * N + Math.round(u)];
    out.surface = y < -0.25 ? "water" : e < 0 ? SURFACE_LIST[near] : e < 1.1 && near !== 0 && y > 2 ? "gravel" : y < 3.2 && z < -430 ? "sand" : "grass";
    const wet = rain();
    out.water = y < -0.25 ? 0.05 : wet <= 0 ? 0 : Math.max(0, wet * (0.55 + puddle(x, z) * 3.2));
    return out;
  };
}

/** Where water stands: 0 dry to 1 deep. The road shader uses the same formula. */
export function puddle(x: number, z: number): number {
  const n = noise(x * 0.09, z * 0.09) * 0.6 + noise(x * 0.31 + 5, z * 0.31) * 0.4;
  return Math.max(0, Math.min(1, (n - 0.22) * 4));
}
