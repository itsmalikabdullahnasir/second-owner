import * as THREE from "three";
import type { House, Town } from "../../shared/world/town.ts";
import { rng } from "../../shared/world/town.ts";
import { heightAt, type Land } from "../../shared/world/land.ts";
import { Kit, WALL, type Mat } from "./kit.ts";
import { DARK, FRAME, house, IRON, leaf, plain, STONE, type Trio, type V3 } from "./houses.ts";

function prop(k: Kit, kind: string, r: () => number, afloat = false) {
  const wood: Mat = { layer: WALL.wood, tint: [0xd8b98a, 0xc4a06e, 0xb0a48e][Math.floor(r() * 3)], size: 1.1 };
  if (kind === "crates") { k.box(-0.4, 0.35, 0, 0.42, 0.35, 0.42, wood, "d"); if (r() < 0.8) k.box(0.5, 0.3, 0.1, 0.38, 0.3, 0.38, wood, "d"); if (r() < 0.6) k.box(-0.3, 1.02, 0.02, 0.36, 0.32, 0.36, wood, "d"); }
  else if (kind === "barrel") {
    const m = plain([0x2f5568, 0xa33a2c, 0x55694a, 0xb98a2f, 0x3a4046][Math.floor(r() * 5)], 0.55, 0.3);
    k.pipe(0, 0, 0.88, 0, 0.29, m, 14); for (const y of [0.29, 0.58]) k.pipe(0, y - 0.015, y + 0.015, 0, 0.305, m, 14);
    k.face(Array.from({ length: 14 }, (_, q) => [Math.sin((q / 14) * 6.283) * 0.285, 0.86, Math.cos((q / 14) * 6.283) * 0.285] as V3), m);
  } else if (kind === "pots") {
    // Lobster pots with netting, piled up.
    for (const [x, y, z] of [[-0.4, 0, 0], [0.4, 0, 0.1], [0, 0.42, 0]]) for (const e of [-0.3, 0, 0.3]) for (let a = 0; a < 6; a++) { const p = (q: number): V3 => [x + Math.cos((q / 6) * Math.PI) * 0.34, y + Math.sin((q / 6) * Math.PI) * 0.36 + 0.03, z + e]; const A = p(a), B = p(a + 1); k.box((A[0] + B[0]) / 2, (A[1] + B[1]) / 2, z + e, Math.abs(A[0] - B[0]) / 2 + 0.015, Math.abs(A[1] - B[1]) / 2 + 0.015, 0.015, wood); }
    for (const [x, y, z] of [[-0.4, 0, 0], [0.4, 0, 0.1], [0, 0.42, 0]]) { k.box(x, y + 0.02, z, 0.35, 0.02, 0.33, wood); k.box(x, y + 0.17, z, 0.26, 0.14, 0.29, plain(0x2c4a3e, 0.95)); }
    k.pipe(0.75, 0, 0.16, 0.5, 0.16, plain(0xe0662f, 0.5), 10, 0.1);
  } else if (kind === "boat") {
    // A clinker fishing boat on trestles.
    const paint = plain([0x1f4d3f, 0x23405e, 0x8a2f24, 0xe8e2d0][Math.floor(r() * 4)], 0.45), below = plain(0x7a2f22, 0.8), L = 3.1, n = 10;
    const at = (t: number, up: number): [number, number, number] => { const w = 1.1 * Math.pow(Math.sin(Math.min(1, (1 - t) * 1.15) * Math.PI * 0.5), 0.6) * (t < 0.12 ? 0.86 + t : 1), y = 0.55 + up * (0.95 + 0.4 * t * t) + (1 - up) * 0.25 * t * t * t; return [w * (0.12 + 0.88 * Math.pow(up, 0.55)), y, -L + 2 * L * t]; };
    for (let i = 0; i < n; i++) for (let j = 0; j < 5; j++) { const a = at(i / n, j / 5), b = at((i + 1) / n, j / 5), c = at((i + 1) / n, (j + 1) / 5), d = at(i / n, (j + 1) / 5), m = j < 2 ? below : j === 4 ? FRAME : paint; k.face([a, d, c, b].reverse() as V3[], m); k.face([a, d, c, b].map(([x, y, z]) => [-x, y, z] as V3), m); k.face([a, d, c, b].map(([x, y, z]) => [x * 0.94, y, z] as V3), wood); k.face(([a, d, c, b].map(([x, y, z]) => [-x * 0.94, y, z] as V3)).reverse(), wood); }
    const back = Array.from({ length: 6 }, (_, j) => at(0, j / 5)); k.face([...back, ...back.map(([x, y, z]) => [-x, y, z] as V3).reverse()].reverse(), paint);
    k.box(0, 1.0, -0.3, 0.9, 0.03, 2.2, wood); k.box(0, 1.75, 0.6, 0.55, 0.6, 0.6, FRAME); k.box(0, 1.95, 1.21, 0.42, 0.24, 0.01, DARK); k.box(0, 2.38, 0.6, 0.65, 0.04, 0.7, paint); k.pipe(0, 2.4, 4.3, 0.2, 0.035, wood, 6);
    if (!afloat) for (const z of [-1.6, 1.4]) { k.box(0, 0.3, z, 0.8, 0.06, 0.08, wood); for (const x of [-0.6, 0.6]) k.box(x, 0.2, z, 0.05, 0.35, 0.05, wood); }
  } else if (kind === "bench") { for (const z of [-0.12, 0.02, 0.16]) k.box(0, 0.45, z, 0.75, 0.02, 0.055, wood); for (const y of [0.62, 0.78]) k.box(0, y, -0.24, 0.75, 0.055, 0.02, wood); for (const x of [-0.6, 0.6]) { k.box(x, 0.22, 0, 0.03, 0.22, 0.2, IRON); k.box(x, 0.6, -0.26, 0.03, 0.26, 0.02, IRON); } }
  else if (kind === "bin") { const m = plain(0x1f3a30, 0.5, 0.3); k.pipe(0, 0.08, 0.85, 0, 0.23, m, 12, 0.27); k.pipe(0, 0.85, 0.95, 0, 0.3, m, 12, 0.16); }
  else if (kind === "phone") { const m = plain(0x8f2a20, 0.4); for (const x of [-0.42, 0.42]) for (const z of [-0.42, 0.42]) k.box(x, 1.15, z, 0.05, 1.15, 0.05, m); k.box(0, 2.35, 0, 0.5, 0.13, 0.5, m); k.box(0, 0.12, 0, 0.47, 0.12, 0.47, m); k.box(0, 1.2, 0, 0.4, 1.0, 0.4, { layer: -1, tint: 0x5a6a68, rough: 0.06, glow: 1.1 }); for (const y of [0.6, 1, 1.4, 1.8]) k.box(0, y, 0, 0.43, 0.015, 0.43, m); k.box(0, 2.3, 0, 0.36, 0.06, 0.515, { layer: -1, tint: 0xefe6d2, glow: 1.6 }); }
  else if (kind === "tyres") { for (const [x, z] of [[-0.3, 0], [0.32, 0.12]]) for (let y = 0; y < 4 - (x > 0 ? 1 : 0); y++) { const m = plain(0x141414, 0.9); k.pipe(x + r() * 0.05, y * 0.2 + 0.02, y * 0.2 + 0.1, z, 0.27, m, 12, 0.31); k.pipe(x, y * 0.2 + 0.1, y * 0.2 + 0.19, z, 0.31, m, 12, 0.27); k.face(Array.from({ length: 12 }, (_, q) => [x + Math.sin((q / 12) * 6.283) * 0.28, y * 0.2 + 0.18, z + Math.cos((q / 12) * 6.283) * 0.28] as V3), m); } }
  else if (kind === "bale") { const m = plain(0xb39a56, 1), n = 14; for (let q = 0; q < n; q++) { const a = (q / n) * 6.283, b = ((q + 1) / n) * 6.283; k.face([[-0.6, 0.72 + Math.cos(a) * 0.72, Math.sin(a) * 0.72], [-0.6, 0.72 + Math.cos(b) * 0.72, Math.sin(b) * 0.72], [0.6, 0.72 + Math.cos(b) * 0.72, Math.sin(b) * 0.72], [0.6, 0.72 + Math.cos(a) * 0.72, Math.sin(a) * 0.72]].reverse() as V3[], m); } for (const x of [-0.6, 0.6]) { const p = Array.from({ length: n }, (_, q) => [x, 0.72 + Math.cos((q / n) * 6.283) * 0.72, Math.sin((q / n) * 6.283) * 0.72] as V3); k.face(x > 0 ? p.reverse() : p, plain(0xc7ae68, 1)); } }
  else if (kind === "wallbit") {
    // Dry stone: courses of uneven blocks.
    for (let y = 0; y < 4; y++) for (let x = -1.55; x < 1.5; ) { const w = 0.26 + r() * 0.36, h = 0.13; k.box(x + w / 2, y * 0.25 + 0.08, (r() - 0.5) * 0.05, w / 2 + 0.01, h, 0.2 - y * 0.02, { layer: WALL.concrete, tint: [0xb8b0a0, 0x9d978a, 0xc6bda9, 0x8b8880][Math.floor(r() * 4)], size: 0.9 }, "d"); x += w; }
  } else if (kind === "rubble") { for (let q = 0; q < 9; q++) { const s = 0.15 + r() * 0.5; k.box((r() - 0.5) * 2, s * 0.6, (r() - 0.5) * 1.8, s, s * 0.7, s * (0.6 + r() * 0.6), { layer: WALL.concrete, tint: 0xb6a58c, size: 1 }, "d"); } }
  else if (kind === "gwall") { const m: Mat = { layer: WALL.redbrick, tint: 0xe8d8c4, size: 2.4 }; k.box(0, 0.6, 0, 1.52, 1.1, 0.13, m, "d"); k.box(0, 1.74, 0, 1.55, 0.06, 0.2, STONE, "d"); if (r() < 0.45) for (let q = 0; q < 4; q++) k.ball(-1.2 + r() * 2.4, 1.62 + r() * 0.2, 0.08, 0.3 + r() * 0.2, leaf([0x41662c, 0x365a28, 0x58783a][q % 3]), 7, 0.75, 0.16); }
  else if (kind === "hedge") { k.box(0, 0.45, 0, 1.55, 0.72, 0.36, leaf(0x38592a), "d"); for (let q = 0; q < 4; q++) k.ball(-1.15 + q * 0.77, 1.02, 0, 0.47, leaf([0x3c6029, 0x456b2f][q % 2]), 7, 0.62, 0.1); }
  else if (kind === "planter") { k.pipe(0, 0, 0.55, 0, 0.55, { layer: WALL.wood, tint: 0xb98a5a, size: 0.9 }, 10, 0.64); k.pipe(0, 0.42, 0.48, 0, 0.66, IRON, 10); k.face(Array.from({ length: 10 }, (_, q) => [Math.sin((q / 10) * 6.283) * 0.6, 0.5, Math.cos((q / 10) * 6.283) * 0.6] as V3), plain(0x4a3826, 1)); for (let q = 0; q < 12; q++) { const a = q * 0.5236, o = 0.46; k.box(Math.sin(a) * o, 0.58, Math.cos(a) * o, 0.11, 0.1, 0.11, leaf(0x41662c), "d"); k.box(Math.sin(a) * o, 0.71, Math.cos(a) * o, 0.07, 0.05, 0.07, plain([0xe2483d, 0xf2b632, 0xf4efe2, 0xe98bb0][q % 4], 0.9), "d"); } k.pipe(0, 0.4, 2.5, 0, 0.075, { layer: WALL.wood, tint: 0x8a7458, size: 0.8 }, 6, 0.06); const g = [0x47702f, 0x3e6530, 0x5a8038][Math.floor(r() * 3)], big = 1.05 + r() * 0.3; k.ball(0, 3.1, 0, big, leaf(g), 11, 0.95, 0.07); k.ball(0.15, 3.35, 0.1, big * 0.86, leaf(0x6a9142), 9, 1, 0.1); }
  else if (kind === "stall") {
    const c = plain([0xc8402f, 0x2f7f6b, 0xe0a42c, 0x2b64a0, 0x8a4a86][Math.floor(r() * 5)], 0.95), w = plain(0xf8f1e0, 0.95);
    for (const x of [-1.4, 1.4]) for (const z of [-0.85, 0.85]) k.box(x, 1.15, z, 0.04, 1.2, 0.04, wood, "d");
    for (let q = 0; q < 8; q++) { const a = -1.6 + q * 0.4, b = a + 0.4, m = q % 2 ? c : w; for (const e of [1, -1]) { const p: V3[] = [[a, 2.25, e * 1.1], [b, 2.25, e * 1.1], [b, 2.85, 0], [a, 2.85, 0]], v: V3[] = [[a, 2.02, e * 1.1], [b, 2.02, e * 1.1], [b, 2.25, e * 1.1], [a, 2.25, e * 1.1]]; for (const f of [p, v]) { k.face(e > 0 ? f.slice() : f.slice().reverse(), m); k.face(e > 0 ? f.slice().reverse() : f.slice(), m); } } }
    k.box(0, 0.8, 0.35, 1.45, 0.05, 0.5, wood); k.box(0, 0.4, 0.8, 1.45, 0.36, 0.03, c); for (let q = 0; q < 4; q++) { const x = -1.08 + q * 0.72; k.box(x, 0.94, 0.38, 0.32, 0.1, 0.38, wood, "d"); for (let i = 0; i < 9; i++) k.box(x - 0.2 + (i % 3) * 0.2, 1.07, 0.16 + Math.floor(i / 3) * 0.2, 0.085, 0.06, 0.085, plain([0xd9462f, 0xe9a52c, 0x6f9a3a, 0xc9d2d4][(q + Math.floor(r() * 2)) % 4], 0.5), "d"); }
  } else if (kind === "parasol") {
    const c = plain([0xc8402f, 0xe0a42c, 0x2b64a0, 0x2f7f6b][Math.floor(r() * 4)], 0.95), w = plain(0xf8f1e0, 0.95), n = 10; k.pipe(0, 0, 2.5, 0, 0.03, FRAME, 6);
    for (let q = 0; q < n; q++) { const a = (q / n) * 6.283, b = ((q + 1) / n) * 6.283, p: V3[] = [[Math.sin(a) * 1.5, 2.1, Math.cos(a) * 1.5], [Math.sin(b) * 1.5, 2.1, Math.cos(b) * 1.5], [0, 2.6, 0]]; k.face(p.slice(), q % 2 ? c : w); k.face(p.slice().reverse(), q % 2 ? c : w); }
    k.pipe(0, 0.7, 0.75, 0, 0.48, FRAME, 12); k.face(Array.from({ length: 12 }, (_, q) => [Math.sin((q / 12) * 6.283) * 0.48, 0.76, Math.cos((q / 12) * 6.283) * 0.48] as V3), FRAME); for (const a of [0.4, 2.5, 4.6]) { const x = Math.sin(a) * 0.95, z = Math.cos(a) * 0.95; k.box(x, 0.45, z, 0.2, 0.02, 0.2, c); for (const u of [-0.17, 0.17]) for (const v of [-0.17, 0.17]) k.box(x + u, 0.22, z + v, 0.015, 0.22, 0.015, IRON, "td"); k.box(x + Math.sin(a) * 0.2, 0.7, z + Math.cos(a) * 0.2, 0.18, 0.13, 0.03, c); }
  } else if (kind === "fountain") {
    const water = plain(0x5fa3b5, 0.05), n = 16, ring = (o: number, y: number, m: Mat) => k.face(Array.from({ length: n }, (_, q) => [Math.sin((q / n) * 6.283) * o, y, Math.cos((q / n) * 6.283) * o] as V3), m);
    k.pipe(0, 0, 0.16, 0, 3, STONE, n); ring(3, 0.16, STONE); k.pipe(0, 0.16, 0.8, 0, 2.5, STONE, n); ring(2.5, 0.8, STONE); ring(2.2, 0.815, water); k.pipe(0, 0.8, 2, 0, 0.36, STONE, 10, 0.26); k.pipe(0, 1.9, 2.2, 0, 0.4, STONE, n, 1.25); ring(1.25, 2.2, STONE); ring(1.1, 2.215, water); k.pipe(0, 2.2, 3, 0, 0.2, STONE, 8, 0.14);
    { const m = plain(0x4f8a7a, 0.45, 0.5); k.pipe(0, 3, 3.25, 0, 0.3, m, 10, 0.1); k.ball(0, 3.55, 0, 0.34, m, 10); k.pipe(0, 3.85, 4.5, 0, 0.1, m, 6, 0.02); } for (let q = 0; q < 10; q++) { const a = q * 0.6283; k.box(Math.sin(a) * 1.24, 1.55, Math.cos(a) * 1.24, 0.018, 0.64, 0.018, plain(0xd6edf2, 0.1, 0), "td"); }
  } else if (kind === "rack") {
    for (const x of [-2.2, 0, 2.2]) k.box(x, 1, 0, 0.05, 1, 0.05, wood, "d"); k.box(0, 2, 0, 2.3, 0.04, 0.04, wood); const net = plain([0x2f6f6a, 0xb5562f, 0x35507a][Math.floor(r() * 3)], 1);
    for (let q = 0; q < 18; q++) { const x = -2.15 + q * 0.253, l = 1.1 + Math.sin(q * 0.9) * 0.3; k.box(x, 2 - l / 2, 0.03 * (q % 2), 0.035, l / 2, 0.02, net, "t"); } for (let y = 0; y < 4; y++) k.box(0, 1.85 - y * 0.3, 0.02, 2.15, 0.014, 0.014, net); for (let q = 0; q < 6; q++) k.box(-1.9 + q * 0.75, 1.96, 0.1, 0.09, 0.08, 0.08, plain(0xf0642f, 0.6));
  } else if (kind === "mast") { k.pipe(0, 0, 8, 0, 0.09, FRAME, 8, 0.05); for (let q = 0; q < 4; q++) k.pipe(0.35 + q * 0.42, 7.2 - q * 0.05, 7.8 - q * 0.12, 0, 0.26 - q * 0.04, plain(q % 2 ? 0xefe6d2 : 0xd8582f, 0.9), 8); }
}

export interface Lamp { x: number; y: number; z: number }

/** A fishing boat afloat, for the harbour: the one on trestles without the trestles. */
export function floatingBoat(n: number): Kit { const k = new Kit(); k.at(0, -1.05, 0, 0); prop(k, "boat", rng(n * 7 + 3), true); return k; }
/** Where the boats lie: beside the piers and along the quay. */
export const MOORINGS: [x: number, z: number, turn: number, kind: number][] = [-165, -72, 62, 196].flatMap((x, p) => [0, 1, 2].flatMap((q) => [1, -1].filter((e) => (p * 5 + q * 3 + e) % 7 !== 0).map((e) => [x + e * (3.9 + ((q + p) % 2) * 0.4), -617 - q * 10.5, ((p + q + e) % 2 ? 0 : Math.PI) + e * 0.05, (p + q * 2 + (e > 0 ? 1 : 0)) % 4] as [number, number, number, number]))).concat([[-118, -609.5, 1.57, 1], [20, -609.6, -1.6, 2], [120, -609.4, 1.54, 0], [262, -609.8, 1.6, 3], [-20, -640, 0.7, 1], [130, -665, 2.1, 2], [-120, -690, -0.6, 0]]);

/** Strings of flags and, for the night, of lamps: from house to house over the old streets. */
function bunting(land: Land, town: Town, kit: (x: number, z: number) => Kit) {
  const inHouse = (x: number, z: number) => town.houses.some((h) => { const dx = x - h.x, dz = z - h.z; if (dx * dx + dz * dz > 300) return false; const c = Math.cos(h.turn), s = Math.sin(h.turn); return Math.abs(dx * c - dz * s) < h.w / 2 && Math.abs(dx * s + dz * c) < h.d / 2 && h.h > 5.5; });
  const colours = [0xd9462f, 0xf2b632, 0xf8f1e0, 0x2f7f9a, 0x4d8a4a];
  const string = (a: V3, b: V3, lamps: boolean) => {
    const l = Math.hypot(b[0] - a[0], b[2] - a[2]), n = Math.max(6, Math.round(l / 0.55)), k = kit((a[0] + b[0]) / 2, (a[2] + b[2]) / 2).at(a[0], 0, a[2], Math.atan2(b[0] - a[0], b[2] - a[2]));
    const y = (t: number) => a[1] + (b[1] - a[1]) * t - Math.sin(t * Math.PI) * l * 0.055;
    for (let q = 0; q < n; q++) {
      const z0 = (q / n) * l, z1 = ((q + 1) / n) * l, y0 = y(q / n), y1 = y((q + 1) / n), line: V3[] = [[0, y0, z1 * 0 + z0], [0, y0 + 0.03, z0], [0, y1 + 0.03, z1], [0, y1, z1]]; k.face(line.slice(), IRON); k.face(line.slice().reverse(), IRON);
      if (lamps) { k.box(0, y0 - 0.1, z0, 0.055, 0.08, 0.055, plain(0xffd58c, 0.4, 0, 4), ""); continue; }
      const m = plain(colours[q % 5], 0.95), f: V3[] = [[0, y0, z0 + 0.06], [0, y1, z1 - 0.06], [0, (y0 + y1) / 2 - 0.42, (z0 + z1) / 2]]; k.face(f.slice(), m); k.face(f.slice().reverse(), m);
    }
  };
  const trees = town.posts.filter((p) => p.kind === "planter" && p.z < -550).sort((a, b) => a.x - b.x);
  for (let q = 1; q < trees.length; q++) { const a = trees[q - 1], b = trees[q]; if (b.x - a.x < 20) string([a.x, a.y + 3, a.z], [b.x, b.y + 3, b.z], q % 2 === 0); }
  let turn = 0;
  for (const id of ["high", "market", "chandler", "net"]) {
    const r = land.roads.find((q) => q.id === id)!;
    for (let k = 8; k < r.count - 8; k += 3) {
      const reach = [1, -1].map((side) => { for (let o = r.plan.half + 1; o < 9; o += 0.25) if (inHouse(r.x[k] + r.dz[k] * o * side, r.z[k] - r.dx[k] * o * side)) return o; return 0; }); if (!reach[0] || !reach[1]) continue;
      const end = (o: number, side: number): V3 => [r.x[k] + r.dz[k] * o * side, r.y[k] + 5.3, r.z[k] - r.dx[k] * o * side]; string(end(reach[0], 1), end(reach[1], -1), turn++ % 3 === 2); k += 11;
    }
  }
}

/** The town as a few big meshes, one per square of 160 m, so that what is behind the camera costs nothing. Small things are in squares of 80 m and only drawn nearby. */
export function townMeshes(town: Town, land: Land): { near: Map<string, Kit>; fine: Map<string, Kit>; sign: Kit; lamps: Lamp[] } {
  const near = new Map<string, Kit>(), small = new Map<string, Kit>(), sign = new Kit(), lamps: Lamp[] = [];
  const cell = (m: Map<string, Kit>, size: number) => (x: number, z: number) => { const key = `${Math.floor(x / size)},${Math.floor(z / size)}`; if (!m.has(key)) m.set(key, new Kit()); return m.get(key)!; }, kit = cell(near, 160), detail = cell(small, 80);
  /** Is there a house right beside this wall? */
  const hidden = (b: House, side: number) => [-0.3, 0.3].every((v) => { const c = Math.cos(b.turn), s = Math.sin(b.turn), u = side * (b.w / 2 + 0.7), x = b.x + u * c + v * b.d * s, z = b.z - u * s + v * b.d * c; return town.houses.some((o) => { if (o === b) return false; const dx = x - o.x, dz = z - o.z, e = Math.cos(o.turn), n = Math.sin(o.turn); return Math.abs(dx * e - dz * n) < o.w / 2 && Math.abs(dx * n + dz * e) < o.d / 2 && o.y + o.h > b.y + b.h - 1; }); });
  for (const b of town.houses) {
    const c = Math.cos(b.turn), s = Math.sin(b.turn), afloat = b.kind === "pier" || b.kind === "mole" || b.kind === "ship" || b.kind === "lighthouse";
    let low = b.y;
    if (!afloat) for (const u of [-1, 1]) for (const v of [-1, 1]) low = Math.min(low, heightAt(land, b.x + (u * b.w * c) / 2 + (v * b.d * s) / 2, b.z - (u * b.w * s) / 2 + (v * b.d * c) / 2));
    const t: Trio = { shell: kit(b.x, b.z), fine: detail(b.x, b.z), sign }; house(t, b, b.kind === "container" ? b.y : low, [!hidden(b, -1), !hidden(b, 1)]);
    if (b.kind === "pier") lamps.push({ x: b.x + b.w / 2 - 0.5, y: b.y + 2.6, z: b.z - b.d / 2 + 0.7 });
  }
  bunting(land, town, detail);
  for (const p of town.posts) {
    const big = p.kind === "gwall" || p.kind === "hedge" || p.kind === "boat" || p.kind === "planter" || p.kind === "stall" || p.kind === "wallbit" || p.kind === "pole" || p.kind === "fountain" || p.kind === "mast", k = (big ? kit : detail)(p.x, p.z).at(p.x, p.y, p.z, p.turn);
    if (p.kind === "lamp") {
      k.pipe(0, 0, 0.7, 0, 0.09, IRON, 8, 0.07);
      k.pipe(0, 0.7, 4.6, 0, 0.05, IRON, 6, 0.04);
      k.box(0, 4.55, 0.45, 0.025, 0.025, 0.5, IRON);
      k.box(0, 4.5, 0.95, 0.13, 0.05, 0.22, IRON);
      k.face([[-0.1, 4.44, 0.78], [0.1, 4.44, 0.78], [0.1, 4.44, 1.12], [-0.1, 4.44, 1.12]], { layer: -1, tint: 0xffc987, glow: 6 });
      lamps.push({ x: p.x + Math.sin(p.turn) * 0.95, y: p.y + 4.4, z: p.z + Math.cos(p.turn) * 0.95 });
    } else if (p.kind === "pole") {
      const wood: Mat = { layer: WALL.wood, tint: 0x6e6355, size: 1.4 };
      k.pipe(0, 0, 7.4, 0, 0.13, wood, 6, 0.09);
      k.box(0, 6.8, 0, 0.9, 0.06, 0.06, wood);
      for (const x of [-0.8, -0.3, 0.3, 0.8]) k.pipe(x, 6.86, 7.02, 0, 0.035, { layer: -1, tint: 0x9fb8b0, rough: 0.2 }, 5);
    } else if (p.kind !== "bollard") prop(k, p.kind, rng(p.seed + 1));
    else {
      k.pipe(0, 0, 0.55, 0, 0.17, IRON, 8, 0.14);
      k.pipe(0, 0.55, 0.68, 0, 0.23, IRON, 8, 0.2);
      k.face(Array.from({ length: 8 }, (_, q) => [Math.sin((q / 8) * 6.283) * 0.2, 0.68, Math.cos((q / 8) * 6.283) * 0.2] as [number, number, number]), IRON);
    }
  }
  for (const rail of town.rails) for (let q = 1; q < rail.points.length; q++) {
    const [ax, az] = rail.points[q - 1], [bx, bz] = rail.points[q], l = Math.hypot(bx - ax, bz - az), x = (ax + bx) / 2, z = (az + bz) / 2;
    const y = heightAt(land, ax, az), y1 = heightAt(land, bx, bz), k = kit(x, z).at(ax, y, az, Math.atan2(bx - ax, bz - az));
    const steel: Mat = { layer: -1, tint: 0xa9adab, rough: 0.45, metal: 0.7 }, dy = y1 - y;
    if (rail.kind === "guard") {
      for (const side of [1, -1]) for (const [lo, hi, a, b] of [[0.5, 0.6, 0.02, 0.06], [0.6, 0.68, 0.06, 0.02], [0.68, 0.78, 0.02, 0.06], [0.78, 0.86, 0.06, 0.02]]) {
        const p: [number, number, number][] = [[a, lo, 0], [a, lo + dy, l], [b, hi + dy, l], [b, hi, 0]];
        k.face(side > 0 ? p.reverse() : p, steel);
      }
      k.box(-0.04, 0.35, 0, 0.05, 0.5, 0.05, IRON);
    } else k.box(0, 0.4, l / 2, 0.2, 0.5, l / 2, STONE, "d");
  }
  // Rails for the cranes, sunk into the quay.
  for (const z of [-597.6, -594.8]) for (let x = -250; x < 320; x += 30) if (!town.houses.some((h) => h.kind !== "pier" && Math.abs(h.x - x - 15) < 15 + h.w / 2 && Math.abs(h.z - z) < h.d / 2)) detail(x + 15, z).at(0, 2.4, 0, 0).box(x + 15, 0.008, z, 15, 0.012, 0.05, { layer: -1, tint: 0x6b655c, rough: 0.35, metal: 0.8 }, "dlr");
  // The quay wall down to the water.
  const wall: Mat = { layer: WALL.concrete, tint: 0x8f8a7e, size: 4 };
  for (const [x0, x1, z] of [[-255, 326, -606.3], [326, 575, -622.3]] as const) for (let x = x0; x < x1; x += 40) kit(x, z).at(0, 0, 0, 0).box((x + Math.min(x1, x + 40)) / 2, -1.8, z, (Math.min(x1, x + 40) - x) / 2, 4.25, 0.5, wall, "d");
  return { near, fine: small, sign, lamps };
}

/** Centre lines, kerbs and the numbers of the runway: thin strips just above the ground. */
export function markings(land: Land): THREE.BufferGeometry {
  const pos: number[] = [], index: number[] = [];
  const quad = (p: [number, number][]) => {
    const b = pos.length / 3;
    for (const [x, z] of p) pos.push(x, heightAt(land, x, z) + 0.022, z);
    index.push(b, b + 1, b + 2, b, b + 2, b + 3);
  };
  for (const r of land.roads) {
    if (r.plan.marks === "none") continue;
    const run = r.plan.marks === "runway" ? 12 : 3, gap = r.plan.marks === "runway" ? 10 : 5, w = r.plan.marks === "runway" ? 0.3 : 0.06;
    if (r.plan.marks === "edges") continue;
    for (let k = 2; k + run < r.count - 2; k += gap) for (let q = k; q < k + run / (r.plan.marks === "runway" ? 2 : 1.5) && q + 1 < r.count; q++) {
      if (land.roads.some((o) => o !== r && near(o, r.x[q], r.z[q]))) continue;
      quad([[r.x[q] + r.dz[q] * w, r.z[q] - r.dx[q] * w], [r.x[q + 1] + r.dz[q + 1] * w, r.z[q + 1] - r.dx[q + 1] * w], [r.x[q + 1] - r.dz[q + 1] * w, r.z[q + 1] + r.dx[q + 1] * w], [r.x[q] - r.dz[q] * w, r.z[q] + r.dx[q] * w]]);
    }
    if (r.plan.marks === "runway") for (const k of [6, r.count - 14]) for (let b = -6; b <= 6; b++) {
      if (!b) continue;
      const o = b * 2.2;
      quad([[k, o - 0.6], [k + 7, o - 0.6], [k + 7, o + 0.6], [k, o + 0.6]].map(([i, s]) => [r.x[i] + r.dz[i] * s, r.z[i] - r.dx[i] * s] as [number, number]));
    }
  }
  const flat = (p: [number, number][]) => quad(p.reverse());
  // The quay: bays for the fish lorries, and hatching that nobody may park on.
  for (let x = -240; x < 316; x += 3.2) { if (Math.abs(x - 2) < 30 || (x > 128 && x < 152) || (x > -56 && x < -36)) continue; flat([[x - 0.05, -569.5], [x + 0.05, -569.5], [x + 0.05, -564.5], [x - 0.05, -564.5]]); if (Math.abs(x + 3.2 - 2) >= 30) flat([[x, -564.55], [x + 3.2, -564.55], [x + 3.2, -564.45], [x, -564.45]]); }
  for (const [x0, x1, z0, z1] of [[-8, 26, -603, -599.5], [-210, -150, -602.5, -600], [340, 420, -617, -613], [480, 560, -617, -613]]) { for (let x = x0; x < x1 - 3; x += 2.4) flat([[x, z0], [x + 0.35, z0], [x + 0.35 + (z1 - z0) * 0.8, z1], [x + (z1 - z0) * 0.8, z1]]); for (const z of [z0, z1]) flat([[x0, z - 0.07], [x1, z - 0.07], [x1, z + 0.07], [x0, z + 0.07]]); }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("normal", new THREE.Float32BufferAttribute(pos.map((_, k) => (k % 3 === 1 ? 1 : 0)), 3));
  g.setIndex(index);
  return g;
}

const near = (r: Land["roads"][number], x: number, z: number) => {
  for (let k = 0; k < r.count; k += 3) if (Math.hypot(r.x[k] - x, r.z[k] - z) < r.plan.half + 1.5) return true;
  return false;
};
