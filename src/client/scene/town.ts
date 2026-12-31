import * as THREE from "three";
import type { House, Town } from "../../shared/world/town.ts";
import { rng } from "../../shared/world/town.ts";
import { heightAt, type Land } from "../../shared/world/land.ts";
import { Kit, WALL, type Mat } from "./kit.ts";

const FRAME: Mat = { layer: -1, tint: 0xe9e4d6, rough: 0.5 };
const STONE: Mat = { layer: WALL.concrete, tint: 0xb9b2a4, size: 2 };
const DARK: Mat = { layer: -1, tint: 0x15181a, rough: 0.12, metal: 0 };
const IRON: Mat = { layer: -1, tint: 0x2a2f31, rough: 0.55, metal: 0.4 };
const SHOPS = ["FISH & ICE", "CHANDLER", "BREAD", "RADIO & TV", "THE ANCHOR", "ROPE & TAR", "TOBACCO", "SHOES", "PRINTER", "BOOKS", "CYCLES", "LAUNDRY"];
const SHOP_TINT = [0x1f4d3f, 0x6a2320, 0x223a5e, 0x7a5a1c, 0x2c2c2c, 0x5b3a57];

function windowAt(k: Kit, x: number, y: number, z: number, w: number, h: number, frame: Mat, r: () => number, sill = true, face = 1) {
  const f = z + 0.05 * face, lit = r();
  const glass: Mat = lit < 0.42 ? { layer: -1, tint: [0x4a3c28, 0x54432c, 0x3c3a34][Math.floor(r() * 3)], rough: 0.1, glow: 1 } : DARK;
  const q = (x0: number, y0: number, x1: number, y1: number, d: number, m: Mat) => face > 0 ? k.face([[x0, y0, d], [x1, y0, d], [x1, y1, d], [x0, y1, d]], m) : k.face([[x1, y0, d], [x0, y0, d], [x0, y1, d], [x1, y1, d]], m);
  q(x - w / 2, y - h / 2, x + w / 2, y + h / 2, f - 0.03 * face, glass);
  const t = 0.055;
  k.box(x - w / 2, y, z + 0.02 * face, t, h / 2 + t, 0.05, frame, "bd");
  k.box(x + w / 2, y, z + 0.02 * face, t, h / 2 + t, 0.05, frame, "bd");
  k.box(x, y + h / 2, z + 0.02 * face, w / 2, t, 0.05, frame, "blr");
  k.box(x, y - h / 2, z + 0.02 * face, w / 2, t, 0.05, frame, "blr");
  k.box(x, y + h * 0.08, z + 0.02 * face, w / 2, 0.022, 0.035, frame, "blr");
  k.box(x, y, z + 0.02 * face, 0.02, h / 2, 0.03, frame, "bdt");
  if (sill) k.box(x, y - h / 2 - 0.1, z + 0.08 * face, w / 2 + 0.12, 0.045, 0.11, STONE, "b");
}

function gable(k: Kit, w: number, d: number, h: number, rise: number, wall: Mat, roof: Mat, over = 0.35) {
  // Ridge along the street.
  const X = w / 2, Z = d / 2, y = h, top = h + rise, s = rise / Z, ey = y - over * s;
  k.face([[X, y, Z], [X, y, -Z], [X, top, 0]], wall);
  k.face([[-X, y, -Z], [-X, y, Z], [-X, top, 0]], wall);
  const e = X + 0.06;
  k.face([[-e, ey, Z + over], [e, ey, Z + over], [e, top, 0], [-e, top, 0]], roof);
  k.face([[e, ey, -Z - over], [-e, ey, -Z - over], [-e, top, 0], [e, top, 0]], roof);
  const under: Mat = { layer: -1, tint: 0x4a453d };
  k.face([[-e, ey - 0.1, -Z - over], [e, ey - 0.1, -Z - over], [e, top - 0.1, 0], [-e, top - 0.1, 0]], under);
  k.face([[e, ey - 0.1, Z + over], [-e, ey - 0.1, Z + over], [-e, top - 0.1, 0], [e, top - 0.1, 0]], under);
  k.box(0, ey - 0.05, Z + over, e, 0.06, 0.05, IRON);
  k.box(0, ey - 0.05, -Z - over, e, 0.06, 0.05, IRON);
}

function house(k: Kit, b: House, base: number) {
  const r = rng(b.seed), deep = b.y - base + 0.6, w = b.w, d = b.d, X = w / 2, Z = d / 2;
  k.at(b.x, b.y, b.z, b.turn);
  const look = b.look;
  const wall: Mat = { layer: WALL[look], tint: b.tint, size: look === "tin" ? 2.2 : 2.8 };
  if (b.kind === "container") {
    const paint: Mat = { layer: WALL.tin, tint: b.tint, size: 2.6, rough: 0.75 };
    k.box(0, b.h / 2, 0, X, b.h / 2, Z, paint);
    for (const x of [-X, X]) for (const z of [-Z, Z]) k.box(x * 0.995, b.h / 2, z * 0.985, 0.08, b.h / 2 + 0.02, 0.08, { ...paint, layer: -1, rough: 0.7 });
    for (const y of [0.08, b.h - 0.08]) for (const z of [-Z, Z]) k.box(0, y, z, X, 0.08, 0.05, { ...paint, layer: -1, rough: 0.7 });
    return;
  }
  if (b.kind === "tower" && b.look === "tin") {
    // A harbour crane.
    const y: Mat = { layer: -1, tint: b.tint, rough: 0.6, metal: 0.2 };
    for (const x of [-X, X]) for (const z of [-Z, Z]) k.box(x, 7, z, 0.22, 7.5, 0.22, y);
    for (const h of [5, 13.6]) { for (const z of [-Z, Z]) k.box(0, h, z, X, 0.18, 0.18, y); for (const x of [-X, X]) k.box(x, h, 0, 0.18, 0.18, Z, y); }
    k.box(0, 16, 0, 1.9, 1.7, 2.4, { layer: WALL.tin, tint: 0xd8d2c0, size: 2 });
    k.box(0, 16.4, 2.42, 1.4, 0.7, 0.03, DARK);
    k.box(0, 21, 8, 0.4, 0.4, 16, y);
    k.box(0, 19, -3, 0.25, 4, 0.25, y);
    k.box(0, 14, 20, 0.04, 6.6, 0.04, IRON);
    return;
  }
  k.box(0, (b.h - deep) / 2, 0, X, (b.h + deep) / 2, Z, wall, "td");
  if (b.kind === "house" || b.kind === "shop" || (b.kind === "tower" && b.look === "plaster")) {
    k.box(0, 0.15, 0, X + 0.03, 0.45, Z + 0.03, STONE, "td");
    const across = Math.max(2, Math.floor(w / 2.6)), gap = w / across, fr = r() < 0.7 ? FRAME : { ...FRAME, tint: [0x35543f, 0x5b3324, 0x2b3a4a][Math.floor(r() * 3)] };
    const door = Math.floor(r() * across);
    for (let f = 0; f < b.floors; f++) for (let c = 0; c < across; c++) {
      const x = -X + gap * (c + 0.5), y = 1.75 + f * 2.75;
      if (f === 0 && b.kind === "shop") continue;
      if (f === 0 && c === door) {
        const paint: Mat = { layer: -1, tint: SHOP_TINT[Math.floor(r() * SHOP_TINT.length)], rough: 0.45 };
        k.box(x, 1.12, Z + 0.02, 0.48, 1.08, 0.05, paint, "bd");
        k.box(x, 1.65, Z + 0.075, 0.3, 0.28, 0.01, DARK, "bdlrt");
        k.box(x, 2.3, Z + 0.03, 0.6, 0.1, 0.09, STONE, "b");
        k.box(x, 0.02, Z + 0.35, 0.7, 0.12, 0.34, STONE, "b");
        k.box(x + 0.36, 1.05, Z + 0.09, 0.02, 0.07, 0.02, { layer: -1, tint: 0xb99746, rough: 0.3, metal: 1 }, "b");
      } else windowAt(k, x, y, Z, Math.min(1.05, gap * 0.45), 1.45, fr, r);
      if (r() < 0.75) windowAt(k, x, y, -Z, 0.9, 1.3, fr, r, true, -1);
    }
    if (b.kind === "shop") {
      const paint: Mat = { layer: -1, tint: SHOP_TINT[b.seed % SHOP_TINT.length], rough: 0.4 };
      k.box(0, 0.42, Z + 0.08, X * 0.94, 0.42, 0.08, paint, "b");
      k.box(0, 2.78, Z + 0.12, X * 0.94, 0.3, 0.12, paint, "b");
      const n = Math.max(2, Math.round(w / 2)), g = (w * 0.94) / n;
      for (let c = 0; c < n; c++) {
        const x = -X * 0.94 + g * (c + 0.5);
        k.face([[x - g / 2, 0.84, Z + 0.06], [x + g / 2, 0.84, Z + 0.06], [x + g / 2, 2.5, Z + 0.06], [x - g / 2, 2.5, Z + 0.06]], c % 2 ? { layer: -1, tint: 0x6a5635, rough: 0.08, glow: 1.2 } : { layer: -1, tint: 0x40382a, rough: 0.08, glow: 1.2 });
        k.box(x - g / 2, 1.65, Z + 0.08, 0.05, 0.85, 0.07, paint, "bd");
      }
      k.box(X * 0.94, 1.65, Z + 0.08, 0.05, 0.85, 0.07, paint, "bd");
      if (b.seed % 3 === 0) k.face([[-X * 0.9, 2.45, Z + 1.35], [X * 0.9, 2.45, Z + 1.35], [X * 0.9, 3.0, Z + 0.2], [-X * 0.9, 3.0, Z + 0.2]], { layer: -1, tint: [0xa33a2c, 0x3b6b57, 0xc7a14a][b.seed % 9 / 3 | 0], rough: 0.95 });
    }
    for (const y of [b.h - 0.1]) k.box(0, y, Z, X, 0.12, 0.09, STONE, "b");
  }
  if (b.kind === "shed" || b.kind === "hangar" || b.kind === "barn") {
    const dw = b.kind === "hangar" ? w * 0.7 : 4.2, dh = b.h * 0.74, door: Mat = { layer: b.look === "wood" ? WALL.wood : WALL.tin, tint: b.kind === "barn" ? 0x5e4030 : 0x5d6f70, size: 2 };
    for (const f of [1, -1]) k.box(b.kind === "hangar" ? 0 : -w * 0.18, dh / 2, f * (Z + 0.05), dw / 2, dh / 2, 0.06, door, "d");
    for (let x = -X + 2.2; x < X - 1; x += 4.4) if (Math.abs(x + w * 0.18) > dw / 2 + 0.7 && b.kind !== "hangar") { windowAt(k, x, 2.5, Z, 1.3, 0.8, IRON, r, false); windowAt(k, x, 2.5, -Z, 1.3, 0.8, IRON, r, false, -1); }
  }
  if (b.kind === "garage") {
    // Quay Road Motors. The big door faces the road.
    for (const x of [-4.4, 1.2]) {
      k.box(x, 1.7, Z + 0.03, 2.1, 1.72, 0.05, { layer: WALL.wood, tint: 0x3f6a58, size: 2.2 }, "d");
      for (let c = 0; c < 4; c++) k.box(x - 1.5 + c, 2.65, Z + 0.09, 0.36, 0.28, 0.01, { layer: -1, tint: 0x6b5a3a, rough: 0.1, glow: 1 }, "bdlrt");
      k.box(x, 3.5, Z + 0.06, 2.35, 0.14, 0.12, STONE, "b");
    }
    windowAt(k, 6.1, 1.9, Z, 2.4, 1.5, FRAME, r);
    k.box(-1.2, 4.35, Z + 0.1, 5.4, 0.42, 0.06, { layer: -1, tint: 0x1f4d3f, rough: 0.35 }, "b");
    k.box(8.2, 0.55, Z + 2.2, 0.35, 0.95, 0.3, { layer: -1, tint: 0xa33a2c, rough: 0.4 });
    k.box(8.2, 1.62, Z + 2.2, 0.28, 0.2, 0.2, { layer: -1, tint: 0xefe6d2, rough: 0.3, glow: 1.6 });
  }
  const roof: Mat = b.roof === "tile" ? { layer: WALL.tile, tint: [0xffffff, 0xe8c8b0, 0xd9d0c4][b.seed % 3], size: 2.6 } : b.roof === "slate" ? { layer: WALL.slate, tint: 0xd8dde0, size: 2.6 } : { layer: WALL.tin, tint: [0xa9b0ad, 0x9c7a62, 0x8f9b98][b.seed % 3], size: 3 };
  if (b.roof === "flat") {
    k.face([[-X, b.h, Z], [X, b.h, Z], [X, b.h, -Z], [-X, b.h, -Z]], { layer: WALL.concrete, tint: 0x9a968c, size: 3 });
    if (b.kind === "tower") { k.box(0, b.h + 1.3, 0, X * 0.9, 1.1, Z * 0.9, DARK); k.box(0, b.h + 2.6, 0, X + 0.3, 0.2, Z + 0.3, STONE); k.pipe(1, b.h + 2.6, b.h + 7, 1, 0.05, IRON); }
  } else {
    gable(k, w, d, b.h, d * (b.roof === "tin" ? 0.2 : 0.36), wall, roof);
    if (b.kind === "house" || b.kind === "shop") {
      const x = (r() < 0.5 ? -1 : 1) * (X - 0.7), top = b.h + d * 0.36;
      k.box(x, top + 0.1, -0.6, 0.42, 1.0, 0.32, { layer: WALL.redbrick, tint: 0xc8b8a8, size: 1.6 }, "d");
      for (const q of [-0.18, 0.18]) k.pipe(x + q, top + 1.1, top + 1.5, -0.6, 0.1, { layer: -1, tint: 0x9a5a3c });
      if (r() < 0.35) { k.pipe(x, top + 1.1, top + 3, -0.35, 0.02, IRON, 4); k.box(x, top + 2.8, -0.35, 0.7, 0.012, 0.012, IRON); k.box(x, top + 2.5, -0.35, 0.5, 0.012, 0.012, IRON); }
    }
  }
}

type V3 = [number, number, number];
function prop(k: Kit, kind: string, r: () => number) {
  const wood: Mat = { layer: WALL.wood, tint: [0xc8b08a, 0xb39a78, 0x9a9488][Math.floor(r() * 3)], size: 1.1 }, plain = (tint: number, rough = 0.7, metal = 0): Mat => ({ layer: -1, tint, rough, metal });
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
    for (const z of [-1.6, 1.4]) { k.box(0, 0.3, z, 0.8, 0.06, 0.08, wood); for (const x of [-0.6, 0.6]) k.box(x, 0.2, z, 0.05, 0.35, 0.05, wood); }
  } else if (kind === "bench") { for (const z of [-0.12, 0.02, 0.16]) k.box(0, 0.45, z, 0.75, 0.02, 0.055, wood); for (const y of [0.62, 0.78]) k.box(0, y, -0.24, 0.75, 0.055, 0.02, wood); for (const x of [-0.6, 0.6]) { k.box(x, 0.22, 0, 0.03, 0.22, 0.2, IRON); k.box(x, 0.6, -0.26, 0.03, 0.26, 0.02, IRON); } }
  else if (kind === "bin") { const m = plain(0x1f3a30, 0.5, 0.3); k.pipe(0, 0.08, 0.85, 0, 0.23, m, 12, 0.27); k.pipe(0, 0.85, 0.95, 0, 0.3, m, 12, 0.16); }
  else if (kind === "phone") { const m = plain(0x8f2a20, 0.4); for (const x of [-0.42, 0.42]) for (const z of [-0.42, 0.42]) k.box(x, 1.15, z, 0.05, 1.15, 0.05, m); k.box(0, 2.35, 0, 0.5, 0.13, 0.5, m); k.box(0, 0.12, 0, 0.47, 0.12, 0.47, m); k.box(0, 1.2, 0, 0.4, 1.0, 0.4, { layer: -1, tint: 0x5a6a68, rough: 0.06, glow: 1.1 }); for (const y of [0.6, 1, 1.4, 1.8]) k.box(0, y, 0, 0.43, 0.015, 0.43, m); k.box(0, 2.3, 0, 0.36, 0.06, 0.515, { layer: -1, tint: 0xefe6d2, glow: 1.6 }); }
  else if (kind === "tyres") { for (const [x, z] of [[-0.3, 0], [0.32, 0.12]]) for (let y = 0; y < 4 - (x > 0 ? 1 : 0); y++) { const m = plain(0x141414, 0.9); k.pipe(x + r() * 0.05, y * 0.2 + 0.02, y * 0.2 + 0.1, z, 0.27, m, 12, 0.31); k.pipe(x, y * 0.2 + 0.1, y * 0.2 + 0.19, z, 0.31, m, 12, 0.27); k.face(Array.from({ length: 12 }, (_, q) => [x + Math.sin((q / 12) * 6.283) * 0.28, y * 0.2 + 0.18, z + Math.cos((q / 12) * 6.283) * 0.28] as V3), m); } }
  else if (kind === "bale") { const m = plain(0xb39a56, 1), n = 14; for (let q = 0; q < n; q++) { const a = (q / n) * 6.283, b = ((q + 1) / n) * 6.283; k.face([[-0.6, 0.72 + Math.cos(a) * 0.72, Math.sin(a) * 0.72], [-0.6, 0.72 + Math.cos(b) * 0.72, Math.sin(b) * 0.72], [0.6, 0.72 + Math.cos(b) * 0.72, Math.sin(b) * 0.72], [0.6, 0.72 + Math.cos(a) * 0.72, Math.sin(a) * 0.72]].reverse() as V3[], m); } for (const x of [-0.6, 0.6]) { const p = Array.from({ length: n }, (_, q) => [x, 0.72 + Math.cos((q / n) * 6.283) * 0.72, Math.sin((q / n) * 6.283) * 0.72] as V3); k.face(x > 0 ? p.reverse() : p, plain(0xc7ae68, 1)); } }
  else if (kind === "wallbit") {
    // Dry stone: courses of uneven blocks.
    for (let y = 0; y < 4; y++) for (let x = -1.55; x < 1.5; ) { const w = 0.26 + r() * 0.36, h = 0.13; k.box(x + w / 2, y * 0.25 + 0.08, (r() - 0.5) * 0.05, w / 2 + 0.01, h, 0.2 - y * 0.02, { layer: WALL.concrete, tint: [0xb8b0a0, 0x9d978a, 0xc6bda9, 0x8b8880][Math.floor(r() * 4)], size: 0.9 }, "d"); x += w; }
  } else if (kind === "rubble") { for (let q = 0; q < 9; q++) { const s = 0.15 + r() * 0.5; k.box((r() - 0.5) * 2, s * 0.6, (r() - 0.5) * 1.8, s, s * 0.7, s * (0.6 + r() * 0.6), { layer: WALL.concrete, tint: 0xb6a58c, size: 1 }, "d"); } }
  else if (kind === "mast") { k.pipe(0, 0, 8, 0, 0.09, FRAME, 8, 0.05); for (let q = 0; q < 4; q++) k.pipe(0.35 + q * 0.42, 7.2 - q * 0.05, 7.8 - q * 0.12, 0, 0.26 - q * 0.04, plain(q % 2 ? 0xefe6d2 : 0xd8582f, 0.9), 8); }
}

export interface Lamp { x: number; y: number; z: number }

/** The town as a few big meshes, one per square of 160 m, so that what is behind the camera costs nothing. */
export function townMeshes(town: Town, land: Land): { near: Map<string, Kit>; lamps: Lamp[] } {
  const near = new Map<string, Kit>(), lamps: Lamp[] = [];
  const kit = (x: number, z: number) => {
    const key = `${Math.floor(x / 160)},${Math.floor(z / 160)}`;
    if (!near.has(key)) near.set(key, new Kit());
    return near.get(key)!;
  };
  for (const b of town.houses) {
    const c = Math.cos(b.turn), s = Math.sin(b.turn);
    let low = b.y;
    for (const u of [-1, 1]) for (const v of [-1, 1]) low = Math.min(low, heightAt(land, b.x + (u * b.w * c) / 2 + (v * b.d * s) / 2, b.z - (u * b.w * s) / 2 + (v * b.d * c) / 2));
    house(kit(b.x, b.z), b, b.kind === "container" ? b.y : low);
  }
  for (const p of town.posts) {
    const k = kit(p.x, p.z).at(p.x, p.y, p.z, p.turn);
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
  // The quay wall down to the water.
  const wall: Mat = { layer: WALL.concrete, tint: 0x8f8a7e, size: 4 };
  for (const [x0, x1, z] of [[-255, 326, -606.3], [326, 575, -622.3]] as const) for (let x = x0; x < x1; x += 40) kit(x, z).at(0, 0, 0, 0).box((x + Math.min(x1, x + 40)) / 2, -1.8, z, (Math.min(x1, x + 40) - x) / 2, 4.25, 0.5, wall, "d");
  return { near, lamps };
}

export { SHOPS };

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
