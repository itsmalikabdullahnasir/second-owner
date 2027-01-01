import type { Block } from "../sim.ts";
import { bilinear, edgeAt, heightAt, inside, noise, type Land } from "./land.ts";
import { AREAS, type P } from "./layout.ts";

export type Look = "plaster" | "brick" | "redbrick" | "tin" | "wood" | "concrete";
export interface House {
  kind: "house" | "shop" | "shed" | "hangar" | "container" | "garage" | "barn" | "tower" | "loft" | "church" | "lighthouse" | "ship" | "pier" | "mole";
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
export interface Post { x: number; z: number; y: number; turn: number; kind: Prop; seed: number }
export type Prop = "lamp" | "bollard" | "pole" | "tyres" | "crates" | "barrel" | "pots" | "boat" | "bench" | "bin" | "phone" | "bale" | "sign" | "wallbit" | "rubble" | "mast" | "gwall" | "hedge" | "planter" | "stall" | "parasol" | "fountain" | "rack";
/** Half width, half height and half length of the props that stop a car; the third says how heavy the loose ones are. */
const SOLID: Partial<Record<Prop, [number, number, number]>> = { gwall: [1.5, 0.95, 0.14], hedge: [1.5, 0.6, 0.4], planter: [0.62, 0.35, 0.62], stall: [1.5, 1.2, 0.9], parasol: [0.5, 0.45, 0.5], fountain: [2.6, 0.7, 2.6], rack: [2.2, 1, 0.3], bollard: [0.18, 0.35, 0.18], tyres: [0.55, 0.45, 0.55], crates: [0.9, 0.7, 0.7], barrel: [0.3, 0.45, 0.3], pots: [0.7, 0.4, 0.5], boat: [1.15, 1.1, 3.1], bench: [0.8, 0.4, 0.3], bin: [0.3, 0.5, 0.3], phone: [0.45, 1.2, 0.45], bale: [0.75, 0.75, 0.75], sign: [0.06, 1, 0.06], wallbit: [1.55, 0.6, 0.2], rubble: [1.2, 0.6, 1], mast: [0.2, 3, 0.2] };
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

/** The paints of a harbour town: whatever was left over from the boats. */
const PLASTER = [0xf2e3bd, 0xe6b04c, 0x8fbfc9, 0xe2957c, 0x9fc4a0, 0xd9694c, 0xf6efdd, 0x6f9dbd];
const STEEL = [0x8c3b2a, 0x2f5568, 0xb98a2f, 0x55694a, 0x7d7f80, 0x3b4b7a, 0xa85a2a];

export function buildTown(land: Land): Town {
  const r = rng(417), houses: House[] = [], trees: Tree[] = [], posts: Post[] = [], rails: Rail[] = [], blocks: Block[] = [];
  const pick = <T,>(a: T[]) => a[Math.floor(r() * a.length)];
  const corners = (h: { x: number; z: number; turn: number; w: number; d: number }, grow = 0): P[] => {
    const c = Math.cos(h.turn), s = Math.sin(h.turn), a = h.w / 2 + grow, b = h.d / 2 + grow;
    return [[-a, -b], [a, -b], [a, b], [-a, b]].map(([u, v]) => [h.x + u * c + v * s, h.z - u * s + v * c] as P);
  };
  const free = (h: { x: number; z: number; turn: number; w: number; d: number }, clear: number, gap = (x: number, z: number) => roadGap(land, x, z)) => {
    const grid: P[] = [];
    for (let u = -1; u <= 1; u += 0.25) for (const v of [-1, -0.5, 0, 0.5, 1]) {
      const c = Math.cos(h.turn), s = Math.sin(h.turn), a = (u * h.w) / 2, b = (v * h.d) / 2;
      grid.push([h.x + a * c + b * s, h.z - a * s + b * c]);
    }
    for (const [x, z] of grid) if (gap(x, z) < clear) return false;
    const mine = corners(h, 0);
    for (const o of houses) {
      if (Math.hypot(o.x - h.x, o.z - h.z) > (o.w + o.d + h.w + h.d) / 2) continue;
      const other = corners(o);
      if (mine.some(([x, z]) => inside(other, x, z) < 0) || other.some(([x, z]) => inside(mine, x, z) < 0) || inside(other, h.x, h.z) < 0) return false;
    }
    return true;
  };
  const onlyRoads = (x: number, z: number) => bilinear(land.roadEdge, x, z);
  const add = (plan: Omit<House, "y" | "seed">) => {
    const h = { ...plan };
    // Never on a road: step aside in growing circles until there is room.
    if (h.kind !== "container" && h.kind !== "garage") for (let k = 0; k < 160 && !free(h, 1.5, onlyRoads); k++) { const a = k * 2.4, d = 1 + k * 0.35; h.x = plan.x + Math.cos(a) * d; h.z = plan.z + Math.sin(a) * d; }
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
      for (let s = 6; s < road.count - 6; s = Math.round(s)) {
        const town = inside(AREAS[0].outline, road.x[s], road.z[s]) < 6;
        if (id === "ring" && (!town || side === -1)) { s += 4; continue; }
        const w = garden > 2 ? 9 + r() * 4 : [5.96, 7.96, 7.96, 9.96][Math.floor(r() * 4)], d = 8 + r() * 3.5;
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
          s += Math.round((w + (garden > 2 ? 12 + r() * 30 : r() < 0.1 ? 2 : 0)) / 2);
        } else s += 1;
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

  // The harbour front and the square, with their own dice, so that the rest of the island stays as it was.
  const q = rng(1907), any = <T,>(a: readonly T[]) => a[Math.floor(q() * a.length)];
  /** Puts something down exactly there, also in the water. */
  const fix = (h: Omit<House, "seed">, solid: [x: number, y: number, z: number, hx: number, hy: number, hz: number][]) => {
    houses.push({ ...h, seed: Math.floor(q() * 1e6) }); const c = Math.cos(h.turn), s = Math.sin(h.turn);
    for (const [x, y, z, hx, hy, hz] of solid) blocks.push({ x: h.x + x * c + z * s, y: h.y + y, z: h.z - x * s + z * c, hx, hy, hz, turn: h.turn });
  };
  for (const [x0, n] of [[96, 5], [-26, 6], [-128, 4], [222, 4]] as const) for (let k = 0; k < n; k++) {
    const x = x0 + k * 5.7 + q() * 0.5;
    fix({ kind: "loft", x, z: -590 + q() * 1.2, y: 2.4, turn: Math.PI + (q() - 0.5) * 0.05, w: 4.4, d: 5.6, h: 5.2 + q() * 2.6, floors: 2, look: "wood", tint: any([0x2b2f33, 0x9b3d2d, 0x2f5f77, 0xe3d8bd, 0x3f6b52, 0xd39a34, 0x2b2f33]), roof: "slate" }, [[0, 3.5, 0, 2.2, 4, 2.8]]);
  }
  fix({ kind: "church", x: 130, z: -384, y: heightAt(land, 136, -384), turn: Math.PI / 2, w: 11, d: 26, h: 8.5, floors: 1, look: "concrete", tint: 0xd8cdb8, roof: "slate" }, [[0, 5, -3, 5.5, 7, 10], [0, 10, 10, 3.4, 14, 3.4]]);
  for (const [x, l] of [[-165, 40], [-72, 46], [62, 52], [196, 44]] as const) fix({ kind: "pier", x, z: -606 - l / 2, y: 2.38, turn: 0, w: 4.4, d: l, h: 0.2, floors: 0, look: "wood", tint: 0xb39a78, roof: "flat" }, [[0, -0.2, 0, 2.2, 0.2, l / 2]]);
  // The mole, and the light at its end.
  fix({ kind: "mole", x: -262, z: -664, y: 2.6, turn: 0, w: 9, d: 120, h: 0.2, floors: 0, look: "concrete", tint: 0xb9b0a0, roof: "flat" }, [[0, -3, 0, 4.5, 3, 60], [-4, 0.5, 0, 0.4, 0.6, 60]]);
  fix({ kind: "mole", x: -240, z: -728, y: 2.6, turn: Math.PI / 2, w: 9, d: 53, h: 0.2, floors: 0, look: "concrete", tint: 0xb9b0a0, roof: "flat" }, [[0, -3, 0, 4.5, 3, 26.5], [4, 0.5, 0, 0.4, 0.6, 26.5]]);
  fix({ kind: "lighthouse", x: -219, z: -728, y: 2.6, turn: 0, w: 7, d: 7, h: 22, floors: 5, look: "plaster", tint: 0xf3ecdc, roof: "flat" }, [[0, 10, 0, 2.6, 10, 2.6]]);
  fix({ kind: "ship", x: 452, z: -631.5, y: -0.55, turn: Math.PI / 2, w: 11, d: 62, h: 6, floors: 3, look: "tin", tint: 0x9e2f26, roof: "flat" }, [[0, 2, 0, 5.5, 4, 31]]);

  // Small things that make a place: always beside the road, never on it.
  const put = (kind: Prop, x: number, z: number, turn = r() * 6.28, room = 0.5) => {
    if (onlyRoads(x, z) < room || houses.some((h) => Math.hypot(h.x - x, h.z - z) < (h.w + h.d) / 2 + 2 && inside(corners(h, 0.4), x, z) < 0)) return;
    if (posts.some((p) => Math.hypot(p.x - x, p.z - z) < (kind === "wallbit" && p.kind === "wallbit" ? 1 : 1.4))) return;
    const y = heightAt(land, x, z), s = SOLID[kind];
    posts.push({ x, z, y, turn, kind, seed: Math.floor(r() * 1e5) });
    if (s) blocks.push({ x, y: y + s[1], z, hx: s[0], hy: s[1], hz: s[2], turn });
  };
  for (let x = -248; x < 322; x += 5 + r() * 9) {
    const near = r();
    put(pick(["crates", "barrel", "pots", "pots", "crates", "barrel", "bench"] as Prop[]), x, near < 0.6 ? -600 - r() * 2 : -566 - r() * 8, r() * 0.6);
    if (r() < 0.45) put("barrel", x + 1.6, -600.5 - r(), 0);
  }
  for (const [x, z, t] of [[-120, -592, 1.5], [-105, -590, 1.62], [60, -594, 1.45], [84, -593, 1.6], [232, -594, 1.5], [-222, -574, 0.2], [352, -540, 0.7]]) put("boat", x, z, t);
  for (const [x, z] of [[-70, -556.4], [118, -555.8], [222, -555.5]]) { put("phone", x, z, 0); put("bin", x + 1.6, z, 0); put("bench", x - 2.4, z, Math.PI); }
  for (const id of ["high", "market", "chandler", "net", "ring"]) {
    const road = land.roads.find((q) => q.id === id)!;
    for (let k = 10; k < road.count - 8; k += 9) {
      if (inside(AREAS[0].outline, road.x[k], road.z[k]) > 4) continue;
      const side = r() < 0.5 || id === "ring" ? 1 : -1, off = road.plan.half + 1.45;
      const x = road.x[k] + road.dz[k] * off * side, z = road.z[k] - road.dx[k] * off * side, t = Math.atan2(-road.dz[k] * side, road.dx[k] * side);
      put(pick(["bin", "bench", "barrel", "crates", "bin"] as Prop[]), x, z, t, 0.9);
    }
  }
  for (const [x, z] of [[-9.5, -511], [-10.6, -512.6], [-9.8, -514], [10.5, -511]]) put(x > 0 ? "barrel" : "tyres", x, z);
  // Stone walls along the lanes, as farmers build them.
  for (const [id, side, a, b] of [["north", 1, 60, 330], ["north", -1, 90, 210], ["farm", 1, 20, 120], ["foot", -1, 20, 180], ["ring", 1, 640, 860], ["ring", 1, 1560, 1800], ["farm", -1, 180, 320]] as const) {
    const road = land.roads.find((q) => q.id === id)!;
    for (let k = a; k < Math.min(b, road.count - 2); k += 1.5) {
      const i = Math.floor(k), f = k - i, off = road.plan.half + 3.4, x = (road.x[i] * (1 - f) + road.x[i + 1] * f) + road.dz[i] * off * side, z = (road.z[i] * (1 - f) + road.z[i + 1] * f) - road.dx[i] * off * side;
      if (noise(k * 0.07, side * 3 + a) > 0.42 || roadGap(land, x, z) < 1.6) continue;
      put("wallbit", x, z, Math.atan2(-road.dz[i], road.dx[i]), 1.6);
    }
  }
  for (let k = 0; k < 26; k++) put("bale", -190 + r() * 120, 110 + r() * 120, undefined, 4);
  for (let k = 0; k < 60; k++) { const a = r() * 6.28, d = 60 + r() * 30; put("rubble", -625 + Math.cos(a) * d, 590 + Math.sin(a) * d * 0.9, undefined, 2); }
  for (const t of [0.08, 0.3, 0.52, 0.74, 0.94]) for (const s of [1, -1]) put("tyres", -850 + 450 * t + s * 21 * 0.68, -310 + 420 * t - s * 21 * 0.73);
  put("mast", -300, -130, 0);

  // The square on a market day.
  put("fountain", 176, -373, 0);
  for (let k = 0; k < 4; k++) { put("stall", 166 + k * 9, -400, 0); if (k !== 1) put("stall", 168 + k * 9, -358, Math.PI); }
  for (const [x, z, t] of [[168, -378, 1.57], [176, -365.5, 3.14], [184, -373, -1.57], [204, -382, -1.57]]) put("bench", x, z, t);
  for (let k = 0; k < 5; k++) { put("stall", 64 + k * 5.4, -575, Math.PI); put("crates", 66.5 + k * 5.4, -577.5, 0.1); }
  // A café in the sun, flower tubs under the trees, nets drying on the quay.
  for (const [x, z] of [[-45, -560], [-41, -562.5], [-48, -563], [140, -560], [144.5, -562], [137, -563.5], [203, -395], [207, -391], [203, -388]]) put("parasol", x, z);
  for (const [x, z] of [[-90, -596], [-84, -596], [44, -596], [50, -596], [170, -603], [-215, -600], [-208, -600]]) put("rack", x, z, 0);
  // Boats out of the water for a coat of paint, and the yard round the garage.
  for (const [x, z, t] of [[22, -592, 1.5], [34, -587, 1.1], [-150, -575, 0.3], [-138, -576, 0.25], [212, -580, 1.4], [248, -570, 0.2], [-240, -590, 1.2]]) { put("boat", x, z, t); put(any(["pots", "crates", "barrel"] as Prop[]), x + 3, z + 2.5); }
  for (let k = 0; k < 9; k++) { const z = -538 + k * 3; if (k > 1) { put("gwall", -41, z, Math.PI / 2, 1.7); put("gwall", 41, z, Math.PI / 2, 1.7); } }
  for (let k = 0; k < 27; k++) put("gwall", -39.5 + k * 3.04, -498.2, 0, 1.7);
  for (const [x, z] of [[-36, -534], [-26, -534], [26, -534], [36, -534], [-37, -503], [37, -503], [22, -503]]) put("planter", x, z, 0);
  for (const [x, z, n] of [[-20, -503, "crates"], [-23, -504, "tyres"], [-26, -502, "barrel"], [16, -502, "barrel"], [18.5, -502.5, "crates"], [30, -502, "tyres"], [-33, -503, "crates"], [14, -531, "bench"]] as const) put(n, x, z, 0);
  const shade: P[] = [];
  for (let x = -236; x < 318; x += 15) { if (Math.abs(x - 2) < 34 || onlyRoads(x, -558.5) < 2.2) continue; shade.push([x, -558.5]); }
  for (const [x, z] of [[158, -410], [158, -396], [158, -372], [158, -359], [194, -359], [207, -404], [207, -366]]) shade.push([x, z]);
  for (const [x, z] of shade) { if (houses.some((h) => inside(corners(h, 1.5), x, z) < 0)) continue; put("planter", x, z, 0); }
  // Garden walls and hedges close the gaps between the houses.
  for (const h of houses.slice()) {
    if (h.kind !== "house" && h.kind !== "shop") continue;
    const c = Math.cos(h.turn), s = Math.sin(h.turn), kind: Prop = h.seed % 3 ? "gwall" : "hedge";
    for (const side of [1, -1]) for (let k = 0; k < 4; k++) {
      const u = side * (h.w / 2 + 1.55 + k * 3), v = h.d / 2 - 0.5, x = h.x + u * c + v * s, z = h.z - u * s + v * c;
      const ends = [-1.5, 0, 1.5].map((e) => [x + e * c, z - e * s] as P);
      if (ends.some(([a, b]) => onlyRoads(a, b) < 1.7 || Math.abs(heightAt(land, a, b) - heightAt(land, x, z)) > 0.7) || houses.some((o) => o !== h && Math.hypot(o.x - x, o.z - z) < 22 && ends.some(([a, b]) => inside(corners(o, 0.1), a, b) < 0))) break;
      const before = posts.length; put(kind, x, z, h.turn, 1.7); if (posts.length === before) break;
    }
  }

  // Trees where nobody drives and nobody lives.
  for (let k = 0; k < 30000 && trees.length < 6400; k++) {
    const x = (r() - 0.5) * 2000, z = -560 + r() * 1560, y = heightAt(land, x, z);
    const yard = inside(AREAS[0].outline, x, z) < 0;
    if (y < 3.4 || (yard ? edgeAt(land, x, z) < 3 || r() < 0.55 : roadGap(land, x, z) < 6.5)) continue;
    const wood = noise(x * 0.006 + 7, z * 0.006) + noise(x * 0.02, z * 0.02 + 4) * 0.5 + (y > 24 ? 0.16 : -0.05);
    const airfield = Math.abs((x + 610) * 0.73 - (z + 130) * 0.68) < 210 && Math.abs((x + 610) * 0.68 + (z + 130) * 0.73) < 350;
    if (airfield || (!yard && wood < 0.12 + r() * 0.35) || Math.hypot(x + 625, z - 590) < 145) continue;
    if (houses.some((h) => Math.hypot(h.x - x, h.z - z) < (h.w + h.d) / 2 + 2)) continue;
    trees.push({ x, z, y: y - 0.1, size: yard ? 4 + r() * 3 : 6 + r() * 7, kind: yard ? 1 : y > 30 || noise(x * 0.01, z * 0.01) > 0.1 ? 0 : 1, turn: r() * 6.28 });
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
      posts.push({ x, z, y, turn: Math.atan2(-road.dz[k] * sd, road.dx[k] * sd), kind: town ? "lamp" : "pole", seed: 0 });
      blocks.push({ x, y: y + 2, z, hx: 0.09, hy: 2.4, hz: 0.09, turn: 0 });
    }
  }
  for (let x = -245; x < 325; x += 9) posts.push({ x, z: -604.6, y: 2.4, turn: 0, kind: "bollard", seed: 0 });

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
