import type { Block } from "../sim.ts";
import { edgeAt, heightAt, inside, noise, type Land } from "./land.ts";
import { AREAS, type P } from "./layout.ts";

export type Look = "plaster" | "brick" | "redbrick" | "tin" | "wood" | "concrete";
export interface House {
  kind: "house" | "shop" | "shed" | "hangar" | "container" | "garage" | "barn" | "tower";
  x: number; z: number; y: number; turn: number;
  /** Width along the street, depth, height of the walls. */
  w: number; d: number; h: number;
  floors: number;
  look: Look;
  tint: number;
  roof: "tile" | "slate" | "tin" | "flat";
  seed: number;
}
export interface Tree { x: number; z: number; y: number; size: number; kind: number; turn: number }
export interface Post { x: number; z: number; y: number; turn: number; kind: "lamp" | "bollard" | "pole" | "cone" | "bale" | "tyres" }
export interface Rail { points: P[]; kind: "guard" | "wall" | "fence" }

export interface Town { houses: House[]; trees: Tree[]; posts: Post[]; rails: Rail[]; blocks: Block[] }

export function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const PLASTER = [0xe8dcc0, 0xd9c3a0, 0xc9d3cf, 0xe3c9b2, 0xb9c6b4, 0xd8a98a, 0xf0ead9, 0xa9bac2];
const STEEL = [0x8c3b2a, 0x2f5568, 0xb98a2f, 0x55694a, 0x7d7f80, 0x3b4b7a, 0xa85a2a];

export function buildTown(land: Land): Town {
  const r = rng(417), houses: House[] = [], trees: Tree[] = [], posts: Post[] = [], rails: Rail[] = [], blocks: Block[] = [];
  const pick = <T,>(a: T[]) => a[Math.floor(r() * a.length)];
  const corners = (h: { x: number; z: number; turn: number; w: number; d: number }, grow = 0): P[] => {
    const c = Math.cos(h.turn), s = Math.sin(h.turn), a = h.w / 2 + grow, b = h.d / 2 + grow;
    return [[-a, -b], [a, -b], [a, b], [-a, b]].map(([u, v]) => [h.x + u * c + v * s, h.z - u * s + v * c] as P);
  };
  const free = (h: { x: number; z: number; turn: number; w: number; d: number }, clear: number) => {
    const grid: P[] = [];
    for (let u = -1; u <= 1; u += 0.25) for (const v of [-1, -0.5, 0, 0.5, 1]) {
      const c = Math.cos(h.turn), s = Math.sin(h.turn), a = (u * h.w) / 2, b = (v * h.d) / 2;
      grid.push([h.x + a * c + b * s, h.z - a * s + b * c]);
    }
    for (const [x, z] of grid) if (roadGap(land, x, z) < clear) return false;
    const mine = corners(h, 0.15);
    for (const o of houses) {
      if (Math.hypot(o.x - h.x, o.z - h.z) > (o.w + o.d + h.w + h.d) / 2) continue;
      const other = corners(o);
      if (mine.some(([x, z]) => inside(other, x, z) < 0) || other.some(([x, z]) => inside(mine, x, z) < 0) || inside(other, h.x, h.z) < 0) return false;
    }
    return true;
  };
  const add = (plan: Omit<House, "y" | "seed">) => {
    const h = { ...plan };
    // Never on a road: step aside in growing circles until there is room.
    if (h.kind !== "container" && h.kind !== "garage") for (let k = 0; k < 160 && !free(h, 1.5); k++) { const a = k * 2.4, d = 1 + k * 0.35; h.x = plan.x + Math.cos(a) * d; h.z = plan.z + Math.sin(a) * d; }
    const ys = [...corners(h), [h.x, h.z] as P].map(([x, z]) => heightAt(land, x, z));
    const y = Math.max(...ys), low = Math.min(...ys);
    const house = { ...h, y, seed: Math.floor(r() * 1e6) };
    houses.push(house);
    const top = h.h + (h.roof === "flat" ? 0 : 1);
    blocks.push({ x: h.x, y: (low - 1 + y + top) / 2, z: h.z, hx: h.w / 2, hy: (y + top - low + 1) / 2, hz: h.d / 2, turn: h.turn });
    return house;
  };

  // The garage first: everything else keeps clear of it.
  add({ kind: "garage", x: 0, z: -506, turn: Math.PI, w: 17, d: 12, h: 5.2, floors: 1, look: "brick", tint: 0xd8cfc0, roof: "tin" });

  // Rows of houses along the streets of the old town.
  for (const [id, chance, garden] of [["high", 0.97, 0], ["market", 0.95, 0], ["chandler", 0.95, 0], ["net", 0.92, 0], ["ring", 0.9, 0.6], ["foot", 0.3, 5], ["north", 0.22, 6]] as const) {
    const road = land.roads.find((q) => q.id === id)!;
    for (const side of [1, -1]) {
      let s = 6;
      while (s < road.count - 6) {
        const town = inside(AREAS[0].outline, road.x[s], road.z[s]) < 6;
        if (id === "ring" && (!town || side === -1)) { s += 4; continue; }
        const w = garden > 2 ? 9 + r() * 4 : 6.2 + r() * 5.5, d = 8 + r() * 3.5;
        const k = Math.min(road.count - 1, Math.round(s + w / 4));
        const off = road.plan.half + 1.9 + garden + d / 2;
        // left of the direction (dx, dz) is (dz, -dx)
        const x = road.x[k] + road.dz[k] * off * side, z = road.z[k] - road.dx[k] * off * side;
        const turn = Math.atan2(road.dz[k] * side, -road.dx[k] * side) + Math.PI;
        const shop = town && garden < 1 && Math.floor(k / 5) % 3 === 0, floors = garden > 2 ? 1 + Math.floor(r() * 2) : 2 + Math.floor(r() * 2.2);
        const look = pick<Look>(["plaster", "plaster", "plaster", "brick", "redbrick"]);
        const h = { kind: shop ? "shop" : "house", x, z, turn, w, d, h: floors * 2.75 + 0.5, floors, look, tint: look === "plaster" ? pick(PLASTER) : 0xffffff, roof: pick(["tile", "tile", "slate"] as const) } as const;
        if (r() < chance && free(h, garden > 2 ? 3 : 1.5)) {
          add(h);
          s += (w + (garden > 2 ? 12 + r() * 30 : r() < 0.15 ? 2.5 : 0.05)) / 2;
        } else s += 2;
      }
    }
  }

  // Docks: sheds, containers in blocks to slide around, a crane tower.
  for (const [x, z, w, d] of [[285, -585, 34, 16], [160, -590, 28, 14], [-60, -590, 30, 14], [-190, -588, 36, 15]]) add({ kind: "shed", x, z, turn: 0, w, d, h: 6.5, floors: 1, look: "tin", tint: pick([0x9fb0ad, 0xb7a58c, 0x8c9aa3]), roof: "tin" });
  for (const [x, z, turn, n] of [[452, -574, 0.1, 5], [405, -574, 1.5, 2], [505, -565, 1.45, 3], [560, -510, 0.1, 2], [350, -612, 0, 3], [450, -616, 0, 4], [395, -520, 0.12, 2]] as const)
    for (let k = 0; k < n; k++) for (let up = 0; up < 1 + Math.floor(r() * 2.4); up++) {
      const c = Math.cos(turn), s = Math.sin(turn), u = 0, v = (k - (n - 1) / 2) * 2.7;
      const h = { kind: "container", x: x + u * c + v * s + (r() - 0.5) * 0.3, z: z - u * s + v * c, turn: turn + (r() - 0.5) * 0.04, w: 12.2, d: 2.44, h: 2.6, floors: 1, look: "tin", tint: pick(STEEL), roof: "flat" } as const;
      const made = add(h);
      made.y += up * 2.62;
      blocks[blocks.length - 1].y += up * 2.62;
    }
  add({ kind: "tower", x: 480, z: -512, turn: 0.1, w: 5, d: 5, h: 26, floors: 1, look: "tin", tint: 0xb98a2f, roof: "flat" });

  // Airfield: hangars and a control tower. Quarry: sheds. Farm: barns.
  for (const [x, z, turn, w, d, h] of [[-392, -262, 0.75, 34, 26, 9], [-352, -178, 1.45, 30, 24, 9]] as const) add({ kind: "hangar", x: x + 26, z, turn, w, d, h, floors: 1, look: "tin", tint: 0x8fa39a, roof: "tin" });
  add({ kind: "tower", x: -315, z: -110, turn: 0.2, w: 7, d: 7, h: 12, floors: 3, look: "plaster", tint: 0xe4e0d4, roof: "flat" });
  for (const [x, z, turn, w, d] of [[-520, 420, 0.3, 14, 9], [-585, 425, 0, 12, 8], [-660, 600, 0.5, 16, 9]] as const) add({ kind: "shed", x, z, turn, w, d, h: 5, floors: 1, look: "tin", tint: 0xa79a80, roof: "tin" });
  for (const [x, z, turn, w, d] of [[-160, 78, 0.6, 20, 11], [-205, 60, 0.6, 14, 9], [-246, 190, 1.5, 18, 10], [845, -330, 0.4, 13, 9], [-330, 380, 0.2, 17, 10], [830, 560, 0.5, 14, 9]] as const) add({ kind: "barn", x, z, turn, w, d, h: 4.4, floors: 1, look: "wood", tint: pick([0x9b8d78, 0x8a6a4c, 0x7f8078]), roof: "tin" });

  // Trees where nobody drives and nobody lives.
  for (let k = 0; k < 26000 && trees.length < 5200; k++) {
    const x = (r() - 0.5) * 2000, z = -560 + r() * 1560, y = heightAt(land, x, z);
    if (y < 3.4 || roadGap(land, x, z) < 6.5) continue;
    const wood = noise(x * 0.006 + 7, z * 0.006) + noise(x * 0.02, z * 0.02 + 4) * 0.5 + (y > 24 ? 0.16 : -0.05);
    const airfield = Math.abs((x + 610) * 0.73 - (z + 130) * 0.68) < 210 && Math.abs((x + 610) * 0.68 + (z + 130) * 0.73) < 350;
    if (airfield || wood < 0.12 + r() * 0.35 || Math.hypot(x + 625, z - 590) < 145) continue;
    if (houses.some((h) => Math.hypot(h.x - x, h.z - z) < (h.w + h.d) / 2 + 2)) continue;
    trees.push({ x, z, y: y - 0.1, size: 6 + r() * 7, kind: y > 30 || noise(x * 0.01, z * 0.01) > 0.1 ? 0 : 1, turn: r() * 6.28 });
    blocks.push({ x, y: y + 1.5, z, hx: 0.22, hy: 1.8, hz: 0.22, turn: 0 });
  }

  // Lamps in town and on the quay, poles along the coast.
  for (const id of ["ring", "high", "market", "chandler", "net", "north", "foot"]) {
    const road = land.roads.find((q) => q.id === id)!;
    for (let k = 8, side = 1; k < road.count; k += 14, side = -side) {
      const town = inside(AREAS[0].outline, road.x[k], road.z[k]) < 14;
      if (!town && k % 28 > 14) continue;
      const off = road.plan.half + (town ? 1.0 : 2.6), sd = town ? side : 1;
      const x = road.x[k] + road.dz[k] * off * sd, z = road.z[k] - road.dx[k] * off * sd;
      if (roadGap(land, x, z) < 0.7 || houses.some((h) => inside(corners(h, 0.3), x, z) < 0)) continue;
      const y = heightAt(land, x, z);
      posts.push({ x, z, y, turn: Math.atan2(-road.dz[k] * sd, road.dx[k] * sd), kind: town ? "lamp" : "pole" });
      blocks.push({ x, y: y + 2, z, hx: 0.09, hy: 2.4, hz: 0.09, turn: 0 });
    }
  }
  for (let x = -245; x < 325; x += 9) posts.push({ x, z: -604.6, y: 2.4, turn: 0, kind: "bollard" });

  // Rails where the land falls away beside the road, and along the quay.
  for (const id of ["ring", "beacon"]) {
    const road = land.roads.find((q) => q.id === id)!;
    for (const side of [1, -1]) {
      let run: P[] = [];
      const end = () => { if (run.length > 6) rails.push({ points: run, kind: "guard" }); run = []; };
      for (let k = 0; k < road.count; k += 2) {
        const off = road.plan.half + 1.5, x = road.x[k] + road.dz[k] * off * side, z = road.z[k] - road.dx[k] * off * side;
        const far = heightAt(land, road.x[k] + road.dz[k] * (off + 14) * side, road.z[k] - road.dx[k] * (off + 14) * side);
        const drop = road.y[k] - far > 3.2, clear = roadGap(land, x, z) > 1.1;
        if (drop && clear) run.push([x, z]); else end();
      }
      end();
    }
  }
  rails.push({ points: [[575, -622], [326, -622], [326, -606], [330, -606]], kind: "wall" }, { points: [[-255, -606], [-255, -556]], kind: "wall" });
  for (const rail of rails) for (let k = 1; k < rail.points.length; k++) {
    const [ax, az] = rail.points[k - 1], [bx, bz] = rail.points[k], l = Math.hypot(bx - ax, bz - az), x = (ax + bx) / 2, z = (az + bz) / 2;
    blocks.push({ x, y: heightAt(land, x, z) + 0.45, z, hx: 0.12, hy: 0.55, hz: l / 2 + 0.05, turn: Math.atan2(bx - ax, bz - az) });
  }
  return { houses, trees, posts, rails, blocks };
}

/** Distance to the nearest road, not counting the paving of the town. */
export function roadGap(land: Land, x: number, z: number): number {
  const e = edgeAt(land, x, z);
  if (e > 0 || inside(AREAS[0].outline, x, z) > 0) return e;
  let best = 40;
  for (const r of land.roads) for (let k = 0; k < r.count; k += 2) best = Math.min(best, Math.hypot(r.x[k] - x, r.z[k] - z) - r.plan.half);
  for (const a of AREAS.slice(1)) best = Math.min(best, inside(a.outline, x, z));
  return best;
}
