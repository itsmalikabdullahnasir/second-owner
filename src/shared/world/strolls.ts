import type { Block } from "../sim.ts";
import { bilinear, inside, type Land } from "./land.ts";
import { AREAS, type P } from "./layout.ts";
import { rng, type Town } from "./town.ts";

/** A piece of pavement that somebody walks up and down, or a spot where people stand and talk. */
export interface Stroll { points: P[]; length: number }
export interface Spot { x: number; z: number; turn: number }

/** Quick answers to: is there something solid here? */
export function solids(blocks: Block[]) {
  const cells = new Map<string, Block[]>(), C = 12;
  for (const b of blocks) { const r = Math.hypot(b.hx, b.hz) + 1; for (let i = Math.floor((b.x - r) / C); i <= Math.floor((b.x + r) / C); i++) for (let j = Math.floor((b.z - r) / C); j <= Math.floor((b.z + r) / C); j++) { const k = `${i},${j}`, l = cells.get(k); if (l) l.push(b); else cells.set(k, [b]); } }
  return (x: number, z: number, room: number) => (cells.get(`${Math.floor(x / C)},${Math.floor(z / C)}`) ?? []).some((b) => { const s = Math.sin(b.turn), c = Math.cos(b.turn), dx = x - b.x, dz = z - b.z; return Math.abs(dx * c - dz * s) - b.hx < room && Math.abs(dx * s + dz * c) - b.hz < room; });
}
const STREETS = ["ring", "high", "net", "chandler", "market"];
/** Where the people of the town can walk without standing in a wall or in the road. */
export function strollsOf(land: Land, town: Town): { walks: Stroll[]; spots: Spot[] } {
  const solid = solids(town.blocks), area = AREAS.find((a) => a.id === "town")!.outline, quay = AREAS.find((a) => a.id === "quay")!.outline, walks: Stroll[] = [], spots: Spot[] = [], r = rng(77);
  const edge = (x: number, z: number) => bilinear(land.roadEdge, x, z);
  const here = (x: number, z: number) => inside(area, x, z) < 0 || inside(quay, x, z) < 0, free = (x: number, z: number, gap: number) => here(x, z) && !solid(x, z, 0.38) && edge(x, z) > gap;
  const keep = (line: P[]) => { let long = 0; for (let k = 1; k < line.length; k++) long += Math.hypot(line[k][0] - line[k - 1][0], line[k][1] - line[k - 1][1]); if (long > 14) walks.push({ points: line, length: long }); };
  for (const q of land.roads) if (STREETS.includes(q.plan.id)) for (const side of [-1, 1]) for (const out of [1.5, 2.6]) {
    let line: P[] = []; const n = q.count;
    for (let k = 0; k < n; k++) { const o = side * (q.plan.half + out), x = q.x[k] + q.dz[k] * o, z = q.z[k] - q.dx[k] * o, last = line[line.length - 1]; if (last && Math.hypot(last[0] - x, last[1] - z) < 1.2) continue; const mid = last && [(x + last[0]) / 2, (z + last[1]) / 2]; if (free(x, z, 0.8) && (!mid || !solid(mid[0], mid[1], 0.38))) line.push([x, z]); else { keep(line); line = []; } }
    keep(line);
  }
  // Along the water
  { let line: P[] = []; for (let x = 318; x > -245; x -= 2) { const z = -588; if (!solid(x, z, 0.5)) line.push([x, z]); else { keep(line); line = []; } } keep(line); }
  // Two or three together, in the square and on the quay
  for (let k = 0; k < 400 && spots.length < 30; k++) {
    const sq = k % 3 > 0, x = sq ? 150 + r() * 66 : -235 + r() * 540, z = sq ? -418 + r() * 66 : -596 + r() * 36; if (!free(x, z, 2.2) || solid(x, z, 1.3) || spots.some((s) => Math.hypot(s.x - x, s.z - z) < 7)) continue;
    const turn = r() * 6.28, n = 2 + Math.floor(r() * 2); for (let i = 0; i < n; i++) { const a = turn + (i / n) * 6.283, px = x + Math.sin(a) * 0.62, pz = z + Math.cos(a) * 0.62; spots.push({ x: px, z: pz, turn: a + Math.PI }); }
  }
  return { walks, spots };
}
