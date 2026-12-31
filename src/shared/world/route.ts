import type { Land } from "./land.ts";
import type { P } from "./layout.ts";

/** The shortest way over the roads between two places. */
interface Net { x: number[]; z: number[]; to: { n: number; d: number }[][] }
const nets = new WeakMap<Land, Net>();
function netOf(land: Land): Net {
  const had = nets.get(land); if (had) return had;
  const n: Net = { x: [], z: [], to: [] }, road: number[] = [], EVERY = 6;
  const join = (a: number, b: number, k = 1) => { const d = Math.hypot(n.x[a] - n.x[b], n.z[a] - n.z[b]) * k + 0.01; n.to[a].push({ n: b, d }); n.to[b].push({ n: a, d }); };
  land.roads.forEach((r, i) => {
    const first = n.x.length; let last = -1;
    for (let k = 0; k < r.count; k += EVERY) { const id = n.x.length; n.x.push(r.x[k]); n.z.push(r.z[k]); n.to.push([]); road.push(i); if (last >= 0) join(last, id, r.plan.surface === "asphalt" || r.plan.surface === "concrete" ? 1 : 1.25); last = id; }
    const id = n.x.length; n.x.push(r.x[r.count - 1]); n.z.push(r.z[r.count - 1]); n.to.push([]); road.push(i); join(last, id); if (r.closed) join(id, first);
  });
  for (let a = 0; a < n.x.length; a++) for (let b = a + 1; b < n.x.length; b++) if (road[a] !== road[b] && Math.abs(n.x[a] - n.x[b]) < 13 && Math.abs(n.z[a] - n.z[b]) < 13) { const near = Math.hypot(n.x[a] - n.x[b], n.z[a] - n.z[b]); if (near < 13) join(a, b, 1.1); }
  nets.set(land, n); return n;
}
export function route(land: Land, from: P, to: P): P[] {
  const n = netOf(land), close = (p: P) => { let b = 0, d = Infinity; for (let k = 0; k < n.x.length; k++) { const e = (n.x[k] - p[0]) ** 2 + (n.z[k] - p[1]) ** 2; if (e < d) { d = e; b = k; } } return b; };
  const a = close(from), z = close(to), dist = new Float64Array(n.x.length).fill(Infinity), back = new Int32Array(n.x.length).fill(-1), done = new Uint8Array(n.x.length); dist[a] = 0;
  // A small heap keeps this quick enough to repeat while driving.
  const heap: [number, number][] = [[0, a]], push = (v: [number, number]) => { heap.push(v); let k = heap.length - 1; while (k) { const p = (k - 1) >> 1; if (heap[p][0] <= heap[k][0]) break; [heap[p], heap[k]] = [heap[k], heap[p]]; k = p; } };
  const pop = () => { const top = heap[0], l = heap.pop()!; if (heap.length) { heap[0] = l; let k = 0; for (;;) { let c = 2 * k + 1; if (c >= heap.length) break; if (c + 1 < heap.length && heap[c + 1][0] < heap[c][0]) c++; if (heap[k][0] <= heap[c][0]) break; [heap[c], heap[k]] = [heap[k], heap[c]]; k = c; } } return top; };
  while (heap.length) { const [, u] = pop(); if (done[u]) continue; done[u] = 1; if (u === z) break; for (const e of n.to[u]) { const d = dist[u] + e.d; if (d < dist[e.n]) { dist[e.n] = d; back[e.n] = u; push([d, e.n]); } } }
  const out: P[] = []; for (let k = z; k >= 0; k = back[k]) out.push([n.x[k], n.z[k]]);
  return out.reverse();
}
export const lengthOf = (p: P[]) => p.reduce((t, q, k) => (k ? t + Math.hypot(q[0] - p[k - 1][0], q[1] - p[k - 1][1]) : 0), 0);
export function nearestRoad(land: Land, x: number, z: number) { let best = Infinity, at = { x, z, heading: 0, half: 4, d: 0 }; for (const r of land.roads) for (let k = 1; k < r.count - 1; k++) { const d = Math.hypot(r.x[k] - x, r.z[k] - z); if (d < best) { best = d; at = { x: r.x[k], z: r.z[k], heading: Math.atan2(r.dx[k], r.dz[k]), half: r.plan.half, d }; } } return at; }
