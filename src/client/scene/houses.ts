import type { House } from "../../shared/world/town.ts";
import { rng } from "../../shared/world/town.ts";
import { Kit, WALL, type Mat } from "./kit.ts";
import { advert, badge, board, display, GARAGE, SHOP_TINT, SHOPS, uvOf, type Rect } from "./signs.ts";

/** What is seen from afar, what only matters nearby, and the painted signs. */
export interface Trio { shell: Kit; fine: Kit; sign: Kit }
export type V3 = [number, number, number];
export const plain = (tint: number, rough = 0.7, metal = 0, glow = 0): Mat => ({ layer: -1, tint, rough, metal, glow });
export const FRAME = plain(0xf1ecdf, 0.5), IRON = plain(0x2a2f31, 0.55, 0.4), DARK = plain(0x1b2328, 0.12);
export const STONE: Mat = { layer: WALL.concrete, tint: 0xcfc7b6, size: 2 };
/** Leaves borrow the grain of the plaster, so that a hedge is not a green box. */
export const leaf = (tint: number): Mat => ({ layer: WALL.plaster, tint, rough: 1, size: 0.7 });
const LEAF = leaf(0x41662c), BLOOMS = [0xe2483d, 0xf2b632, 0xe98bb0, 0xf4efe2, 0x9a5fb5];
const SHUTTERS = [0x2f6a55, 0x23508a, 0x9a2f28, 0x3c7f8c, 0xf1ecdf, 0xb9781c];
const WHITE: Mat = plain(0xffffff);

export const at = (t: Trio, x: number, y: number, z: number, turn: number) => { t.shell.at(x, y, z, turn); t.fine.at(x, y, z, turn); t.sign.at(x, y, z, turn); };
/** An upright picture or panel that looks along +z. */
const panel = (k: Kit, x: number, y: number, z: number, hx: number, hy: number, m: Mat, r?: Rect) => k.face([[x - hx, y - hy, z], [x + hx, y - hy, z], [x + hx, y + hy, z], [x - hx, y + hy, z]], m, r && uvOf(r));
/** The same, seen from both sides and turned across the street. */
const flag = (k: Kit, x: number, y: number, z: number, hz: number, hy: number, r: Rect) => { k.face([[x, y - hy, z + hz], [x, y - hy, z - hz], [x, y + hy, z - hz], [x, y + hy, z + hz]], WHITE, uvOf(r)); k.face([[x, y - hy, z - hz], [x, y - hy, z + hz], [x, y + hy, z + hz], [x, y + hy, z - hz]], WHITE, uvOf(r)); };

export function windowAt(t: Trio, x: number, y: number, z: number, w: number, h: number, frame: Mat, r: () => number, o: { sill?: boolean; shutter?: Mat | null; box?: boolean; head?: Mat | null } = {}) {
  const lit = r(), glass = lit < 0.42 ? plain([0x6a5636, 0x77603c, 0x565045][Math.floor(r() * 3)], 0.1, 0, 1) : lit < 0.7 ? plain(0x31434c, 0.1) : DARK, e = 0.06, k = t.fine;
  panel(t.shell, x, y, z + 0.03, w / 2 + e, h / 2 + e, frame); panel(t.shell, x, y, z + 0.045, w / 2, h / 2, glass);
  k.box(x - w / 2, y, z + 0.05, e, h / 2 + e, 0.05, frame, "bd"); k.box(x + w / 2, y, z + 0.05, e, h / 2 + e, 0.05, frame, "bd"); k.box(x, y + h / 2, z + 0.05, w / 2, e, 0.05, frame, "blr"); k.box(x, y - h / 2, z + 0.05, w / 2, e, 0.05, frame, "blr");
  k.box(x, y + h * 0.08, z + 0.05, w / 2, 0.022, 0.03, frame, "blr"); k.box(x, y, z + 0.05, 0.02, h / 2, 0.025, frame, "bdt");
  if (lit > 0.3 && lit < 0.8) { const c = plain([0xf3ead6, 0xe7d2b0, 0xd9dfe0][Math.floor(r() * 3)], 0.95); for (const s of [-1, 1]) panel(k, x + s * w * 0.38, y + h * 0.1, z + 0.05, w * 0.11, h * 0.38, c); }
  if (o.sill !== false) k.box(x, y - h / 2 - 0.1, z + 0.1, w / 2 + 0.13, 0.045, 0.12, STONE, "b");
  if (o.head) k.box(x, y + h / 2 + 0.16, z + 0.04, w / 2 + 0.16, 0.1, 0.06, o.head, "b");
  if (o.shutter) for (const s of [-1, 1]) { panel(t.shell, x + s * (w / 2 + e + w * 0.24), y, z + 0.05, w * 0.23, h / 2 + 0.03, o.shutter); for (const q of [-0.5, 0, 0.5]) k.box(x + s * (w / 2 + e + w * 0.24), y + q * h * 0.9, z + 0.06, w * 0.23, 0.035, 0.025, o.shutter, "blr"); }
  if (o.box) { k.box(x, y - h / 2 - 0.02, z + 0.22, w / 2, 0.1, 0.11, plain(0x6a4a30, 0.9), "b"); const n = 5, c = plain(BLOOMS[Math.floor(r() * 5)], 0.9); for (let q = 0; q < n; q++) { const u = x - w / 2 + (w * (q + 0.5)) / n; k.box(u, y - h / 2 + 0.13, z + 0.22, 0.09, 0.07, 0.1, LEAF, "bd"); k.box(u + 0.02, y - h / 2 + 0.2 + (q % 2) * 0.04, z + 0.25, 0.055, 0.045, 0.06, c, "bd"); } }
}

/** Ridge along x. */
function gable(k: Kit, w: number, d: number, h: number, rise: number, wall: Mat, roof: Mat, over = 0.35, end = 0.1) {
  const X = w / 2, Z = d / 2, top = h + rise, s = rise / Z, ey = h - over * s, e = X + end, under = plain(0x5a5146, 0.9);
  k.face([[X, h, Z], [X, h, -Z], [X, top, 0]], wall); k.face([[-X, h, -Z], [-X, h, Z], [-X, top, 0]], wall);
  k.face([[-e, ey, Z + over], [e, ey, Z + over], [e, top, 0], [-e, top, 0]], roof); k.face([[e, ey, -Z - over], [-e, ey, -Z - over], [-e, top, 0], [e, top, 0]], roof);
  k.face([[-e, ey - 0.1, -Z - over], [e, ey - 0.1, -Z - over], [e, top - 0.1, 0], [-e, top - 0.1, 0]], under); k.face([[e, ey - 0.1, Z + over], [-e, ey - 0.1, Z + over], [-e, top - 0.1, 0], [e, top - 0.1, 0]], under);
  k.box(0, ey - 0.05, Z + over, e, 0.07, 0.06, IRON); k.box(0, ey - 0.05, -Z - over, e, 0.07, 0.06, IRON);
  k.box(0, top + 0.03, 0, e, 0.07, 0.12, { ...roof, layer: -1, tint: roof.layer === WALL.tile ? 0x9a4a2f : 0x50585c, rough: 0.85 }, "d");
}

/** A pyramid on four sides. */
const spire = (k: Kit, x: number, y: number, z: number, hx: number, hz: number, rise: number, m: Mat) => { const c: V3[] = [[x - hx, y, z + hz], [x + hx, y, z + hz], [x + hx, y, z - hz], [x - hx, y, z - hz]], top: V3 = [x, y + rise, z]; for (let q = 0; q < 4; q++) k.face([c[q], c[(q + 1) % 4], top], m); };

const roofOf = (b: House): Mat => b.roof === "tile" ? { layer: WALL.tile, tint: [0xffffff, 0xf0c8a8, 0xffd9c0][b.seed % 3], size: 2.6 } : b.roof === "slate" ? { layer: WALL.slate, tint: 0xd8dde0, size: 2.6 } : { layer: WALL.tin, tint: [0xb9c0bd, 0xb07a58, 0x8fa39f][b.seed % 3], size: 3 };

/** `open` says whether the left and the right wall can be seen at all. */
function home(t: Trio, b: House, deep: number, open: [left: boolean, right: boolean]) {
  const r = rng(b.seed), { shell: s, fine: f } = t, w = b.w, d = b.d, X = w / 2, Z = d / 2, shop = b.kind === "shop", stone = b.look !== "plaster", chance = r();
  const style = chance < 0.5 ? "street" : chance < 0.72 ? "front" : w < 9 ? "steps" : "street", timber = !stone && r() < 0.28, boards = !timber && !shop && r() < 0.16;
  const wall: Mat = { layer: WALL[b.look], tint: b.tint, size: 2.8 }, upper: Mat = timber ? { layer: WALL.plaster, tint: 0xf3ead4, size: 2.8 } : boards ? { layer: WALL.wood, tint: b.seed % 2 ? 0xdfe6e2 : 0x8fb0b8, size: 2.2 } : wall;
  const beam: Mat = { layer: WALL.wood, tint: 0x4a3626, size: 1.5 }, frame = r() < 0.75 ? FRAME : plain([0x2f6a55, 0x6b3a28, 0x23508a][Math.floor(r() * 3)], 0.5), trim: Mat = stone ? STONE : plain(0xf6f0e2, 0.8);
  const shutter = !timber && !stone && r() < 0.6 ? plain(SHUTTERS[Math.floor(r() * 6)], 0.6) : null, flowers = r() < 0.55, roof = roofOf(b), first = 2.9;
  const go = (turn: number) => at(t, b.x, b.y, b.z, b.turn + turn);
  go(0);
  s.box(0, (first - deep) / 2, 0, X, (first + deep) / 2, Z, wall, "td"); s.box(0, (b.h + first) / 2, 0, X, (b.h - first) / 2, Z, upper, "td"); s.box(0, 0.05, 0, X + 0.04, 0.5, Z + 0.04, STONE, "td");
  // String course, cornice, corner stones.
  s.box(0, first, Z, X, 0.09, 0.1, timber ? beam : trim, "blr"); s.box(0, b.h - 0.12, Z, X, 0.14, 0.14, timber ? beam : trim, "b");
  if (!timber) for (const u of [-1, 1]) for (let y = 0.7, q = 0; y < b.h - 0.4; y += 0.5, q++) f.box(u * (X - 0.13 - (q % 2) * 0.06), y, Z, 0.15 + (q % 2) * 0.07, 0.2, 0.035, trim, "btd");
  const across = Math.max(2, Math.round(w / 2.7)), gap = w / across, door = Math.floor(r() * across), bay = !shop && !timber && w > 7 && r() < 0.3 ? (door + 1) % across : -1;
  if (timber) {
    for (let q = 0; q <= across; q++) panel(s, Math.max(-X + 0.09, Math.min(X - 0.09, -X + gap * q)), (b.h + first) / 2, Z + 0.03, 0.09, (b.h - first) / 2, beam);
    for (let fl = 1; fl < b.floors; fl++) { const y = first + fl * 2.75; if (y < b.h - 0.4) panel(s, 0, y, Z + 0.032, X, 0.09, beam); for (const e of [-1, 1]) { const x0 = e * (X - 0.1), y0 = first + (fl - 1) * 2.75 + 0.1, x1 = e * (X - gap * 0.42); const p: V3[] = [[x1 - 0.09, y0, Z + 0.028], [x1 + 0.09, y0, Z + 0.028], [x0 + 0.05, y0 + 1.05, Z + 0.028], [x0 - 0.13, y0 + 1.05, Z + 0.028]]; s.face(p, beam); } }
  }
  for (let fl = 0; fl < b.floors; fl++) for (let c = 0; c < across; c++) {
    const x = -X + gap * (c + 0.5), y = 1.75 + fl * 2.75;
    if (r() < 0.7) { /* The back is plain: only gardens see it. */ const g = r() < 0.4 ? plain(0x6a5636, 0.1, 0, 1) : DARK; for (const [hx, hy, m, o] of [[0.52, 0.72, frame, 0.03], [0.45, 0.65, g, 0.045]] as const) s.face([[x + hx, y - hy, -Z - o], [x - hx, y - hy, -Z - o], [x - hx, y + hy, -Z - o], [x + hx, y + hy, -Z - o]], m); }
    if (fl === 0 && shop) continue;
    if (fl === 0 && c === door) {
      const paint = plain(SHUTTERS[Math.floor(r() * 4)], 0.45); s.box(x, 1.12, Z + 0.03, 0.5, 1.08, 0.05, paint, "bd"); s.box(x, 0.02, Z + 0.4, 0.75, 0.14, 0.4, STONE, "b");
      panel(f, x, 2.02, Z + 0.09, 0.34, 0.13, plain(0xc98f45, 0.1, 0, 1.3)); for (const q of [0.55, 1.35]) for (const u of [-0.21, 0.21]) f.box(x + u, q, Z + 0.085, 0.15, 0.3, 0.015, paint, "b"); f.box(x + 0.38, 1.05, Z + 0.1, 0.025, 0.06, 0.03, plain(0xc9a24a, 0.3, 1), "b");
      for (const u of [-0.58, 0.58]) f.box(x + u, 1.15, Z + 0.04, 0.08, 1.15, 0.08, trim, "bd");
      if (r() < 0.5) { f.box(x, 2.5, Z + 0.42, 0.85, 0.06, 0.45, trim, ""); for (const u of [-0.7, 0.7]) f.box(x + u, 2.28, Z + 0.25, 0.04, 0.18, 0.22, trim, "b"); } else f.box(x, 2.38, Z + 0.06, 0.72, 0.1, 0.12, trim, "b");
      f.box(x + 0.95, 2.1, Z + 0.16, 0.08, 0.13, 0.08, plain(0xffd08a, 0.4, 0, 2.2), ""); f.box(x + 0.95, 2.26, Z + 0.1, 0.1, 0.03, 0.12, IRON, "");
      continue;
    }
    if (c === bay && fl < 2) { // A bay window over two floors.
      const m = fl ? upper : wall; s.box(x, y, Z + 0.3, 0.95, 1.38, 0.32, m, "bd"); windowAt(t, x, y + 0.05, Z + 0.62, 1.25, 1.5, frame, r, { box: flowers }); if (fl === 1 || b.floors === 1) { s.box(x, y + 1.42, Z + 0.32, 1.08, 0.08, 0.42, trim, ""); spire(s, x, y + 1.5, Z + 0.3, 1.05, 0.4, 0.5, { ...roof, size: 2 }); } continue;
    }
    windowAt(t, x, y, Z, Math.min(1.05, gap * 0.4), fl === b.floors - 1 && b.floors > 2 ? 1.25 : 1.5, frame, r, { shutter, box: flowers && (c + fl) % 2 === 0 && fl > 0, head: stone && !timber ? STONE : null });
  }
  if (shop) {
    const n = b.seed % SHOPS.length, paint = plain(SHOP_TINT[n % SHOP_TINT.length], 0.4), P = X * 0.94, parts = Math.max(2, Math.round(w / 2.4)), g = (P * 2) / parts, way = parts > 2 ? 1 + (b.seed % (parts - 2)) : 1;
    s.box(0, 1.35, Z + 0.06, P, 1.35, 0.08, paint, "bd"); s.box(0, 2.84, Z + 0.14, P + 0.06, 0.36, 0.14, paint, ""); panel(t.sign, 0, 2.84, Z + 0.285, Math.min(P, 2.5), Math.min(P, 2.5) / 8, WHITE, board(n));
    for (let c = 0; c < parts; c++) {
      const x = -P + g * (c + 0.5);
      if (c === way) { s.box(x, 1.15, Z + 0.1, 0.46, 1.1, 0.05, plain(SHUTTERS[(n + 2) % 4], 0.4), "bd"); panel(f, x, 1.5, Z + 0.16, 0.32, 0.6, plain(0x8a6a3a, 0.1, 0, 1.2)); panel(f, x + 0.02, 1.75, Z + 0.17, 0.13, 0.08, plain(0xf6f0e2)); continue; }
      const [u0, v1, uw, uh] = display((n + (c > way ? 1 : 0)) % 4), half = g / 2 - 0.12; panel(t.sign, x, 1.5, Z + 0.15, half, 0.78, WHITE, [u0 + (c % 2) * uw * 0.45, v1, uw * 0.55, uh]);
      for (const e of [-1, 1]) f.box(x + e * half, 1.5, Z + 0.15, 0.05, 0.84, 0.05, FRAME, "bd"); f.box(x, 2.05, Z + 0.15, half, 0.03, 0.04, FRAME, "blr"); f.box(x, 0.7, Z + 0.16, half + 0.05, 0.05, 0.1, FRAME, "b"); panel(f, x, 0.35, Z + 0.15, half - 0.05, 0.2, { ...paint, rough: 0.7 });
    }
    if (b.seed % 5 < 3) { // A striped awning with a scalloped edge.
      const c1 = plain([0xc8402f, 0x2f7f6b, 0xe0a42c, 0x2b64a0][b.seed % 4], 0.95), c2 = plain(0xf8f1e0, 0.95), m = Math.round(P * 2 / 0.5), e = (P * 2) / m, y0 = 2.35, y1 = 2.9, z0 = Z + 1.45, z1 = Z + 0.24;
      for (let q = 0; q < m; q++) { const a = -P + e * q, c = a + e, k = q % 2 ? c1 : c2; s.face([[a, y0, z0], [c, y0, z0], [c, y1, z1], [a, y1, z1]], k); s.face([[c, y0 - 0.01, z0], [a, y0 - 0.01, z0], [a, y1 - 0.02, z1], [c, y1 - 0.02, z1]], k); s.face([[a, y0 - 0.16, z0], [(a + c) / 2, y0 - 0.26, z0], [c, y0 - 0.16, z0], [c, y0, z0], [a, y0, z0]], k); }
    }
    { const x = b.seed % 2 ? X - 0.35 : -X + 0.35; f.box(x, 4.15, Z + 0.45, 0.02, 0.02, 0.45, IRON, ""); flag(t.sign, x + 0.012, 3.68, Z + 0.52, 0.36, 0.36, badge(n)); f.box(x, 3.68, Z + 0.52, 0.008, 0.38, 0.38, IRON, ""); }
    for (let q = 0; q < 3; q++) { const x = -P + 0.45 + q * 0.62; if (Math.abs(x - (-P + g * (way + 0.5))) < 0.95) continue; f.box(x, 0.3, Z + 0.52, 0.28, 0.3, 0.22, { layer: WALL.wood, tint: 0xd2b488, size: 1 }, "bd"); for (let m = 0; m < 6; m++) f.box(x - 0.18 + (m % 3) * 0.18, 0.64, Z + 0.43 + Math.floor(m / 3) * 0.18, 0.075, 0.06, 0.075, plain([0xd9462f, 0xe9a52c, 0x6f9a3a][(b.seed + q) % 3], 0.6), "bd"); }
  }
  // The sides, where somebody can see them.
  for (const [side, turn] of [[0, -Math.PI / 2], [1, Math.PI / 2]] as const) {
    if (!open[side]) continue; go(turn); const ad = b.floors > 1 && !timber && r() < 0.3, D = d / 2;
    s.box(0, first, X, D, 0.08, 0.06, timber ? beam : trim, "blr");
    if (timber) for (const u of [-D + 0.1, 0, D - 0.1]) panel(s, u, (b.h + first) / 2, X + 0.03, 0.09, (b.h - first) / 2, beam);
    if (ad) panel(t.sign, 0, Math.min(b.h - 1.7, 4.9), X + 0.02, Math.min(D - 0.5, 2.4), Math.min(D - 0.5, 2.4) * 0.75, plain(0xe9e2d4), advert(b.seed % 4));
    for (let fl = ad ? b.floors : 0; fl < b.floors; fl++) for (const u of [-d * 0.23, d * 0.23]) if (r() < 0.75) windowAt(t, u, 1.75 + fl * 2.75, X, 0.9, 1.35, frame, r, { shutter: fl ? shutter : null });
    for (const u of [D - 0.25]) f.pipe(u, 0, b.h, X + 0.09, 0.05, IRON, 5);
    if (style === "street") { windowAt(t, 0, b.h + d * 0.1, X, 0.6, 0.7, frame, r, { sill: false }); f.pipe(0, b.h + d * 0.2, b.h + d * 0.2 + 0.05, X, 0.16, trim, 8); }
  }
  go(0);
  if (style === "street") {
    const rise = d * 0.36; gable(s, w, d, b.h, rise, upper, roof);
    const n = b.floors > 1 && r() < 0.55 ? (w > 8.5 ? 2 : 1) : 0;
    for (let q = 0; q < n; q++) { // Dormers with little roofs of their own.
      const x = n === 1 ? 0 : (q ? 1 : -1) * w * 0.24, zf = Z * 0.74, y = b.h + rise * 0.26, h = 1.25; s.box(x, y + h / 2 - 0.1, zf - 0.75, 0.72, h / 2 + 0.1, 0.75, upper, "bdt"); windowAt(t, x, y + 0.62, zf, 0.8, 0.85, frame, r, { sill: false });
      for (const e of [-1, 1]) { const p: V3[] = [[x + e * 0.9, y + h - 0.1, zf + 0.14], [x, y + h + 0.6, zf + 0.14], [x, y + h + 0.6, zf - 1.9], [x + e * 0.9, y + h - 0.1, zf - 1.5]]; s.face(e < 0 ? p.slice().reverse() : p.slice(), roof); s.face((e < 0 ? p.slice() : p.slice().reverse()).map(([a, c, z]) => [a, c - 0.06, z] as V3), trim); }
      s.face([[x - 0.78, y + h - 0.02, zf], [x + 0.78, y + h - 0.02, zf], [x, y + h + 0.56, zf]], upper);
    }
  } else {
    const rise = w * 0.46; go(Math.PI / 2); gable(s, d, w, b.h, rise, upper, roof, 0.06, style === "steps" ? -0.1 : 0.22); go(0);
    if (style === "steps") { const n = Math.max(4, Math.round(w / 1.3)), h = (rise + 0.5) / n; for (let q = 0; q < n; q++) { const u = X * (1 - q / n) + 0.02; s.box(0, b.h + h * (q + 0.5), Z - 0.13, u, h / 2, 0.17, upper, "d"); s.box(0, b.h + h * (q + 1) + 0.04, Z - 0.13, u + 0.05, 0.05, 0.23, trim, ""); } }
    else if (timber) { panel(s, 0, b.h + rise * 0.3, Z + 0.03, X * 0.7, 0.09, beam); panel(s, 0, b.h + rise * 0.62, Z + 0.032, 0.09, rise * 0.32, beam); }
    else for (const e of [-1, 1]) { const p: V3[] = [[e * (X + 0.1), b.h - 0.24, Z + 0.24], [e * (X + 0.1), b.h + 0.02, Z + 0.24], [0, b.h + rise + 0.08, Z + 0.24], [0, b.h + rise - 0.2, Z + 0.24]]; s.face(e < 0 ? p.reverse() : p, trim); }
    windowAt(t, timber ? w * 0.16 : 0, b.h + rise * 0.3, Z + (style === "steps" ? 0.04 : 0), 0.85, 1.1, frame, r, { shutter: timber ? null : shutter, box: flowers });
    if (style === "steps") { f.box(0, b.h + rise * 0.72, Z + 0.3, 0.06, 0.06, 0.35, beam, ""); f.pipe(0, b.h + rise * 0.72 - 0.5, b.h + rise * 0.72, Z + 0.6, 0.015, IRON, 4); }
  }
  f.pipe(-X + 0.12, 0, b.h - 0.1, Z + 0.1, 0.05, IRON, 5);
  const cz = style === "street" ? -0.6 : -Z * 0.5, cx = (r() < 0.5 ? -1 : 1) * (style === "street" ? X - 0.7 : X * 0.45), top = b.h + (style === "street" ? d * 0.36 : w * 0.46 * 0.6);
  s.box(cx, top + 0.2, cz, 0.45, 1.15, 0.34, { layer: WALL.redbrick, tint: 0xe0c8b4, size: 1.6 }, "d"); s.box(cx, top + 1.38, cz, 0.52, 0.07, 0.41, STONE, ""); for (const q of [-0.2, 0.2]) s.pipe(cx + q, top + 1.4, top + 1.85, cz, 0.11, plain(0xb5683f, 0.9), 6, 0.09);
  if (r() < 0.3) { f.pipe(cx, top + 1.3, top + 3.2, cz + 0.3, 0.02, IRON, 4); f.box(cx, top + 3, cz + 0.3, 0.7, 0.012, 0.012, IRON); f.box(cx, top + 2.7, cz + 0.3, 0.5, 0.012, 0.012, IRON); }
}

/** Tall sheds where the nets hang dry: a hoist over a door over a door. */
function loft(t: Trio, b: House) {
  const r = rng(b.seed), { shell: s, fine: f } = t, X = b.w / 2, Z = b.d / 2, wood: Mat = { layer: WALL.wood, tint: b.tint, size: 2 }, trim = plain(0xf1ecdf, 0.7), paint = plain(SHUTTERS[b.seed % 6], 0.5), rise = b.w * 0.55;
  at(t, b.x, b.y, b.z, b.turn); s.box(0, b.h / 2, 0, X, b.h / 2, Z, wood, "td"); at(t, b.x, b.y, b.z, b.turn + Math.PI / 2); gable(s, b.d, b.w, b.h, rise, wood, { layer: WALL.slate, tint: 0xb9a99a, size: 2.2 }, 0.2, 0.25); at(t, b.x, b.y, b.z, b.turn);
  const ring = plain(0xf0642f, 0.6), lamp = plain(0xffd9a0, 0.4, 0, 1);
  // Both ends are worked from: one at the water, one at the road.
  for (const side of [0, 1]) {
    at(t, b.x, b.y, b.z, b.turn + side * Math.PI);
    for (const [y, h] of [[1.15, 1.1], [b.h * 0.62, 0.85]] as const) { s.box(0, y, Z + 0.03, 0.75, h, 0.04, paint, "b"); for (const u of [-0.78, 0.78]) f.box(u, y, Z + 0.05, 0.06, h + 0.06, 0.05, trim, "b"); f.box(0, y + h, Z + 0.05, 0.84, 0.06, 0.05, trim, "b"); f.box(0, y, Z + 0.08, 0.02, h, 0.01, IRON, "b"); for (const u of [-0.5, 0.5]) f.box(0, y + u * h, Z + 0.08, 0.7, 0.035, 0.015, IRON, "b"); }
    for (const u of [-X, X]) s.box(u, b.h / 2, Z, 0.09, b.h / 2, 0.06, trim, "bd"); windowAt(t, 0, b.h + rise * 0.32, Z, 0.55, 0.55, trim, r, { sill: false });
    for (const u of [-1.5, 1.5]) windowAt(t, u, b.h * 0.62, Z, 0.6, 0.8, trim, r, { sill: false });
    s.box(0, b.h + rise * 0.72, Z + 0.45, 0.07, 0.08, 0.6, wood, ""); f.pipe(0, b.h * 0.62, b.h + rise * 0.72, Z + 0.9, 0.015, IRON, 4);
    f.box(1.25, 2.25, Z + 0.14, 0.09, 0.12, 0.09, lamp); f.box(1.25, 2.4, Z + 0.12, 0.14, 0.03, 0.14, IRON);
    if ((b.seed + side) % 2) for (let q = 0; q < 10; q++) { const a = (q / 10) * 6.283, e = ((q + 1) / 10) * 6.283, p = (c: number, o: number): V3 => [-1.45 + Math.sin(c) * o, 1.5 + Math.cos(c) * o, Z + 0.07]; f.face([p(a, 0.19), p(a, 0.34), p(e, 0.34), p(e, 0.19)], q % 5 < 1 ? trim : ring); f.face([p(e, 0.19), p(e, 0.34), p(a, 0.34), p(a, 0.19)], q % 5 < 1 ? trim : ring); }
  }
}

function church(t: Trio, b: House) {
  const r = rng(b.seed), { shell: s, fine: f } = t, X = b.w / 2, wall: Mat = { layer: WALL.concrete, tint: b.tint, size: 2.4 }, slate = roofOf(b), lead = { ...slate, tint: 0x8fb5a8 }, T = 3.4;
  at(t, b.x, b.y, b.z, b.turn); const go = (q: number) => at(t, b.x, b.y, b.z, b.turn + q);
  s.box(0, b.h / 2 - 1.5, -3, X, b.h / 2 + 1.5, 10, wall, "td"); go(Math.PI / 2); { const k = s; const c = Math.cos(b.turn), n = Math.sin(b.turn); k.at(b.x - 3 * n, b.y, b.z - 3 * c, b.turn + Math.PI / 2); gable(k, 20, b.w, b.h, 5.6, wall, slate, 0.4, 0.3); }
  for (const e of [1, -1]) { go((e * Math.PI) / 2); for (let q = 0; q < 4; q++) { const u = -e * (q * 4.6 - 10.8); s.box(u - 2.3, 2.2, X + 0.25, 0.4, 3.6, 0.45, wall, "d"); s.box(u, 4.3, X + 0.02, 0.62, 1.7, 0.05, plain([0x8a3b55, 0x2f6f8f, 0xc98f35, 0x3f7f5a][q], 0.2, 0, 1.4), "b"); spire(s, u, 6, X + 0.02, 0.62, 0.06, 0.9, STONE); f.box(u, 4.3, X + 0.07, 0.04, 1.7, 0.03, STONE, "b"); for (const y of [3.4, 4.5, 5.4]) f.box(u, y, X + 0.07, 0.62, 0.035, 0.03, STONE, "b"); } }
  go(0); s.box(0, 9, 10, T, 11, T, wall, "td"); for (const y of [6, 12.5, 19.6]) s.box(0, y, 10, T + 0.14, 0.16, T + 0.14, STONE, "");
  for (const u of [-1, 1]) for (const v of [-1, 1]) { s.box(u * T, 6, 10 + v * T, 0.5, 8, 0.5, STONE, "d"); s.box(u * (T - 0.1), 20.8, 10 + v * (T - 0.1), 0.35, 0.9, 0.35, STONE, "d"); spire(s, u * (T - 0.1), 21.7, 10 + v * (T - 0.1), 0.38, 0.38, 1.5, lead); }
  spire(s, 0, 19.9, 10, T - 0.3, T - 0.3, 13, lead); s.pipe(0, 32.8, 35, 10, 0.06, IRON, 5); s.box(0, 34.6, 10, 0.5, 0.04, 0.04, plain(0xe0b64a, 0.3, 1), ""); f.box(0.35, 34.95, 10, 0.3, 0.2, 0.03, plain(0xe0b64a, 0.3, 1), "");
  s.box(0, 1.6, 13.45, 1.15, 1.6, 0.08, plain(0x6b3326, 0.6), "bd"); spire(s, 0, 3.2, 13.45, 1.3, 0.14, 1.5, STONE); for (const u of [-1.25, 1.25]) s.box(u, 1.6, 13.5, 0.14, 1.6, 0.16, STONE, "d"); s.box(0, 0, 14.4, 2.2, 0.2, 0.9, STONE, "d");
  for (let q = 0; q < 4; q++) { // Clock faces and the louvres of the bell room on all four sides.
    const a = (q * Math.PI) / 2, c = Math.cos(b.turn), n = Math.sin(b.turn); at(t, b.x + 10 * n, b.y, b.z + 10 * c, b.turn + a);
    const dial = (o: number, z: number, m: Mat) => s.face(Array.from({ length: 20 }, (_, i) => [-Math.sin((i / 20) * 6.283) * o, 14.6 + Math.cos((i / 20) * 6.283) * o, z] as V3), m);
    dial(1.45, T + 0.05, plain(0xd8ac3f, 0.35, 0.8)); dial(1.3, T + 0.07, plain(0x1f4d6b, 0.4, 0, 0.5)); for (let h = 0; h < 12; h++) { const g = (h / 12) * 6.283; f.box(Math.sin(g) * 1.08, 14.6 + Math.cos(g) * 1.08, T + 0.09, 0.06, 0.09, 0.02, plain(0xf2d98a, 0.4), "b"); }
    s.box(0.0, 15, T + 0.1, 0.05, 0.5, 0.02, plain(0xf2d98a, 0.4), "b"); s.box(0.36, 14.6, T + 0.1, 0.4, 0.05, 0.02, plain(0xf2d98a, 0.4), "b");
    s.box(0, 17.7, T + 0.02, 0.9, 1.1, 0.04, plain(0x2a2c2c, 0.9), "b"); for (let y = 16.8; y < 18.8; y += 0.3) f.box(0, y, T + 0.07, 0.9, 0.04, 0.07, STONE, "b");
  }
  void r;
}

function lighthouse(t: Trio, b: House) {
  const { shell: s, fine: f } = t, white = plain(0xf6efe0, 0.75), red = plain(0xc8392b, 0.7), n = 20, o = (y: number) => 2.7 - y * 0.055; at(t, b.x, b.y, b.z, b.turn);
  s.pipe(0, -3, 0.6, 0, 4.2, STONE, n, 4); s.face(Array.from({ length: n }, (_, q) => [Math.sin((q / n) * 6.283) * 4, 0.6, Math.cos((q / n) * 6.283) * 4] as V3), STONE);
  for (let q = 0; q < 6; q++) { const y = 0.6 + q * 2.9; s.pipe(0, y, y + 2.9, 0, o(y), q % 2 ? red : white, n, o(y + 2.9)); }
  const y = 18; s.pipe(0, y - 0.1, y + 0.25, 0, 2.6, IRON, n); s.face(Array.from({ length: n }, (_, q) => [Math.sin((q / n) * 6.283) * 2.6, y + 0.25, Math.cos((q / n) * 6.283) * 2.6] as V3), IRON); s.pipe(0, y + 0.25, y + 2.5, 0, 1.25, plain(0xffdf9a, 0.1, 0, 5), 12); for (let q = 0; q < 12; q++) { const a = (q / 12) * 6.283; f.box(Math.sin(a) * 2.5, y + 0.75, Math.cos(a) * 2.5, 0.025, 0.5, 0.025, white, "d"); f.box(Math.sin(a) * 1.28, y + 1.4, Math.cos(a) * 1.28, 0.04, 1.1, 0.04, IRON, "d"); }
  f.pipe(0, y + 1.22, y + 1.28, 0, 2.52, white, n); s.pipe(0, y + 2.5, y + 2.7, 0, 1.6, red, 12); s.pipe(0, y + 2.7, y + 4, 0, 1.55, red, 12, 0.15); s.pipe(0, y + 4, y + 5.2, 0, 0.05, IRON, 5);
  s.box(0, 1.8, 2.62, 0.6, 1.2, 0.15, plain(0x23508a, 0.5), "b"); for (const h of [6, 11]) s.box(0, h, o(h) - 0.05, 0.35, 0.5, 0.1, DARK, "b");
}

/** The coaster that brings coal and takes fish. Her length lies along z. */
function ship(t: Trio, b: House) {
  const { shell: s, fine: f } = t, L = b.d / 2, B = b.w / 2, red = plain(0xa8352a, 0.7, 0.1), black = plain(0x1f2a33, 0.5, 0.1), white = plain(0xf4eee0, 0.55), deck = plain(0x8a5a3c, 0.9), buff = plain(0xe3a53a, 0.5), n = 18; at(t, b.x, b.y, b.z, b.turn);
  const rib = (q: number, up: number): V3 => { const u = q / n, bow = Math.max(0, (u - 0.68) / 0.32), stern = Math.max(0, (0.14 - u) / 0.14), half = B * (1 - bow ** 1.7) * (1 - stern ** 2 * 0.45) * (up < 0.3 ? 0.93 : 1), sheer = 4.6 + bow ** 2 * 2.2 + stern * 0.8; return [Math.max(0.05, half), -2 + (sheer + 2) * up, -L + 2 * L * u + bow * up * 2.2]; };
  for (let q = 0; q < n; q++) for (const [a, c, m] of [[0, 0.36, red], [0.36, 0.4, white], [0.4, 1, black]] as const) { const p = [rib(q, a), rib(q + 1, a), rib(q + 1, c), rib(q, c)]; s.face(p.slice().reverse(), m); s.face(p.map(([x, y, z]) => [-x, y, z] as V3), m); }
  for (let q = 0; q < n; q++) { const a = rib(q, 0.93), c = rib(q + 1, 0.93); s.face([[a[0], a[1], a[2]], [c[0], c[1], c[2]], [-c[0], c[1], c[2]], [-a[0], a[1], a[2]]], deck); }
  { const a = rib(0, 0), c = rib(0, 1); s.face([[c[0], c[1], c[2]], [a[0], a[1], a[2]], [-a[0], a[1], a[2]], [-c[0], c[1], c[2]]], black); }
  for (const z of [-3, 9]) { s.box(0, 5.1, z, 3.4, 0.8, 4.4, plain(0x6d7a72, 0.8, 0.1), "d"); for (let q = -4; q <= 4; q++) f.box(0, 5.95, z + q, 3.4, 0.05, 0.08, IRON, "d"); }
  s.pipe(0, 4, 17, 3, 0.28, buff, 8, 0.18); for (const e of [-1, 1]) { s.beam([0, 6, 3 + e * 0.4], [0, 15.5, 3 + e * 9.5], 0.15, buff); f.beam([0, 16.6, 3], [0, 15.5, 3 + e * 9.5], 0.025, IRON); f.beam([0, 15.5, 3 + e * 9.5], [0, 7.5, 3 + e * 9.5], 0.02, IRON); } s.pipe(0, 5, 13, 21, 0.2, buff, 6, 0.1);
  for (const [y, hx, hz, z] of [[6, 4.4, 5.6, -20], [8.6, 3.9, 4.6, -20], [11.1, 4.6, 2.6, -18.4]]) { s.box(0, y, z, hx, 1.25, hz, white, "d"); s.box(0, y + 1.27, z, hx + 0.35, 0.06, hz + 0.35, plain(0xc9c2b2), ""); for (const e of [-1, 1]) for (let v = -hz + 0.9; v < hz - 0.4; v += 1.5) s.box(e * hx, y + 0.1, z + v, 0.04, y > 11 ? 0.45 : 0.3, y > 11 ? 0.55 : 0.3, plain(0x6a5636, 0.1, 0, 1.3), "fbd"); }
  for (let u = -3.6; u <= 3.6; u += 1.2) s.box(u, 11.3, -15.78, 0.48, 0.45, 0.04, DARK, "b"); s.pipe(0, 12, 17.2, -22.5, 1.35, buff, 14, 1.25); s.pipe(0, 15.2, 16.4, -22.5, 1.4, red, 14, 1.37); s.pipe(0, 17.2, 17.6, -22.5, 1.3, black, 14); s.pipe(0, 12, 19, -17.5, 0.1, white, 6);
  for (const e of [-1, 1]) { for (let q = 1; q < n; q++) { const a = rib(q, 1); f.box(e * a[0], a[1] + 0.5, a[2], 0.03, 0.5, 0.03, white, "d"); } s.box(e * 4.7, 9.6, -23, 0.6, 0.5, 2, plain(0xe06a2c, 0.6), ""); }
}

function deck(t: Trio, b: House) {
  const { shell: s, fine: f } = t, L = b.d / 2, X = b.w / 2; at(t, b.x, b.y, b.z, b.turn);
  if (b.kind === "mole") { s.box(0, -4, 0, X, 4, L, { layer: WALL.concrete, tint: b.tint, size: 3.4 }, "d"); const e = b.d > 80 ? -1 : 1; s.box(e * (X - 0.4), 0.5, 0, 0.4, 0.55, L, { layer: WALL.concrete, tint: 0xd8cfbc, size: 1.6 }, "d"); for (let z = -L + 6; z < L; z += 12) f.pipe(-e * (X - 0.5), 0, 0.6, z, 0.17, IRON, 8, 0.2); return; }
  const wood: Mat = { layer: WALL.wood, tint: b.tint, size: 1.6 }, pole: Mat = { layer: WALL.wood, tint: 0x8a7458, size: 1.2 }; s.box(0, -0.14, 0, X, 0.14, L, wood, ""); for (let z = -L + 0.6; z < L; z += 1.2) f.box(0, 0.006, z, X, 0.006, 0.02, plain(0x4d4030, 1), "dlr");
  for (let z = -L + 0.6; z < L; z += 5.2) for (const x of [-X + 0.05, X - 0.05]) { s.pipe(x, -6, z < L - 8 ? 0.95 : 0, z, 0.17, pole, 6); if (z < L - 8 && z > -L + 1) f.box(x, 0.75, z - 2.6, 0.04, 0.05, 2.6, pole, ""); }
  f.pipe(X - 0.5, 0, 2.6, -L + 0.7, 0.06, IRON, 6); f.box(X - 0.5, 2.7, -L + 0.7, 0.14, 0.16, 0.14, plain(0xffcf87, 0.4, 0, 3), "");
}

export function house(t: Trio, b: House, base: number, open: [boolean, boolean]) {
  const r = rng(b.seed), deep = b.y - base + 0.6, w = b.w, d = b.d, X = w / 2, Z = d / 2, { shell: k, fine: f } = t;
  if (b.kind === "house" || b.kind === "shop") return home(t, b, deep, open);
  if (b.kind === "loft") return loft(t, b); if (b.kind === "church") return church(t, b); if (b.kind === "lighthouse") return lighthouse(t, b); if (b.kind === "ship") return ship(t, b); if (b.kind === "pier" || b.kind === "mole") return deck(t, b);
  at(t, b.x, b.y, b.z, b.turn);
  const look = b.look, wall: Mat = { layer: WALL[look], tint: b.tint, size: look === "tin" ? 2.2 : 2.8 };
  if (b.kind === "container") {
    const paint: Mat = { layer: WALL.tin, tint: b.tint, size: 2.6, rough: 0.75 }, edge: Mat = { ...paint, layer: -1, rough: 0.7 }; k.box(0, b.h / 2, 0, X, b.h / 2, Z, paint);
    for (const x of [-X, X]) for (const z of [-Z, Z]) k.box(x * 0.995, b.h / 2, z * 0.985, 0.08, b.h / 2 + 0.02, 0.08, edge); for (const y of [0.08, b.h - 0.08]) for (const z of [-Z, Z]) k.box(0, y, z, X, 0.08, 0.05, edge);
    for (const z of [-0.7, -0.25, 0.25, 0.7]) f.box(X + 0.03, b.h / 2, z, 0.025, b.h / 2 - 0.1, 0.025, plain(0xb9bdb9, 0.5, 0.5), "r"); return;
  }
  if (b.kind === "tower" && b.look === "tin") {
    const y = plain(b.tint, 0.6, 0.2);
    for (const x of [-X, X]) for (const z of [-Z, Z]) k.box(x, 7, z, 0.22, 7.5, 0.22, y); for (const h of [5, 13.6]) { for (const z of [-Z, Z]) k.box(0, h, z, X, 0.18, 0.18, y); for (const x of [-X, X]) k.box(x, h, 0, 0.18, 0.18, Z, y); }
    k.box(0, 16, 0, 1.9, 1.7, 2.4, { layer: WALL.tin, tint: 0xd8d2c0, size: 2 }); k.box(0, 16.4, 2.42, 1.4, 0.7, 0.03, DARK); for (const u of [-0.45, 0.45]) k.box(u, 20.6, 8, 0.1, 0.1, 16, y); k.box(0, 21.8, 7, 0.1, 0.1, 14, y); for (let z = -7; z < 23; z += 1.6) f.box(0, 21.2, z, 0.4, 0.6, 0.06, y, ""); k.box(0, 19, -3, 0.25, 4, 0.25, y); k.box(0, 20.2, -6.5, 1, 0.9, 1, STONE); k.box(0, 14, 20, 0.04, 6.6, 0.04, IRON); k.box(0, 7.3, 20, 0.3, 0.35, 0.15, y); return;
  }
  k.box(0, (b.h - deep) / 2, 0, X, (b.h + deep) / 2, Z, wall, "td");
  if (b.kind === "tower") { k.box(0, 0.15, 0, X + 0.03, 0.45, Z + 0.03, STONE, "td"); for (let q = 0; q < 4; q++) { at(t, b.x, b.y, b.z, b.turn + (q * Math.PI) / 2); for (let fl = 0; fl < b.floors; fl++) for (const u of [-1.9, 0, 1.9]) windowAt(t, u, 1.75 + fl * 2.75, X, 1.05, 1.45, FRAME, r); k.box(0, 10.6, X, X, 0.5, 0.05, plain(0xc8392b, 0.7), "blr"); } at(t, b.x, b.y, b.z, b.turn); }
  if (b.kind === "shed" || b.kind === "hangar" || b.kind === "barn") {
    const dw = b.kind === "hangar" ? w * 0.7 : 4.2, dh = b.h * 0.74, door: Mat = { layer: b.look === "wood" ? WALL.wood : WALL.tin, tint: b.kind === "barn" ? 0x9a3d2c : [0x2f6f8f, 0xc8702c, 0x3f7f5a][b.seed % 3], size: 2 }, x0 = b.kind === "hangar" ? 0 : -w * 0.18;
    for (const e of [1, -1]) { k.box(x0, dh / 2, e * (Z + 0.05), dw / 2, dh / 2, 0.06, door, "d"); k.box(x0, dh + 0.12, e * (Z + 0.06), dw / 2 + 0.3, 0.12, 0.1, FRAME, "d"); k.box(0, b.h - 0.25, e * Z, X, 0.22, 0.07, b.kind === "barn" ? FRAME : door, "lr"); if (b.kind === "barn") for (const u of [-1, 1]) f.box(x0 + u * dw / 2, dh / 2, e * (Z + 0.08), 0.1, dh / 2, 0.08, FRAME, "d"); }
    for (const turn of [0, Math.PI]) { at(t, b.x, b.y, b.z, b.turn + turn); const e = turn ? -1 : 1; for (let x = -X + 2.2; x < X - 1; x += 4.4) if (Math.abs(x * e - x0) > dw / 2 + 0.9 && b.kind !== "hangar") windowAt(t, x, 2.6, Z, 1.9, 1.1, FRAME, r, { sill: false }); } at(t, b.x, b.y, b.z, b.turn);
    // The short ends: a gate for the lorries, a hatch above it, a lamp and a stripe at the height of a bumper.
    if (b.kind === "shed") for (const q of [1, 3]) { at(t, b.x, b.y, b.z, b.turn + (q * Math.PI) / 2); const gw = Math.min(1.9, Z * 0.4), gh = b.h * 0.36; k.box(0, gh, X + 0.05, gw, gh, 0.06, door, "bd"); k.box(0, gh * 2 + 0.12, X + 0.06, gw + 0.25, 0.12, 0.1, FRAME, "bd"); for (const u of [-1, 1]) k.box(u * (gw + 0.1), gh, X + 0.06, 0.1, gh, 0.09, FRAME, "bd"); for (const u of [-0.5, 0, 0.5]) f.box(u * gw, gh, X + 0.12, 0.03, gh, 0.02, IRON, "bd");
      for (const u of [-1, 1]) if (Z > 5) windowAt(t, u * (Z - 1.9), 2.6, X, 1.5, 1.1, FRAME, r, { sill: false }); for (const u of [-1, 1]) k.box(u * (Z + gw + 0.2) / 2, 0.55, X + 0.03, (Z - gw - 0.2) / 2, 0.1, 0.04, plain(0xe0b021, 0.7), "b"); windowAt(t, 0, b.h * 0.92, X, 1.1, 0.8, FRAME, r, { sill: false }); } at(t, b.x, b.y, b.z, b.turn);
  }
  if (b.kind === "garage") {
    // Quay Road Motors. The big door faces the road.
    for (const x of [-4.4, 1.2]) { k.box(x, 1.7, Z + 0.03, 2.1, 1.72, 0.05, { layer: WALL.wood, tint: 0x3f8a70, size: 2.2 }, "d"); for (let c = 0; c < 4; c++) k.box(x - 1.5 + c, 2.65, Z + 0.09, 0.36, 0.28, 0.01, plain(0x8a7040, 0.1, 0, 1), "bdlrt"); k.box(x, 3.5, Z + 0.06, 2.35, 0.14, 0.12, STONE, "b"); f.box(x, 1.7, Z + 0.09, 0.025, 1.7, 0.02, IRON, "b"); }
    windowAt(t, 6.1, 1.9, Z, 2.4, 1.5, FRAME, r, { box: true }); k.box(-1.2, 4.35, Z + 0.1, 5.6, 0.53, 0.06, plain(0x1f4d3f, 0.35), "b"); panel(t.sign, -1.2, 4.35, Z + 0.175, 5.5, 0.515, WHITE, GARAGE);
    for (const x of [-5.6, -1.2, 3.2]) { f.box(x, 5.1, Z + 0.4, 0.02, 0.02, 0.4, IRON, ""); f.pipe(x, 4.95, 5.12, Z + 0.78, 0.17, IRON, 8, 0.05); panel(f, x, 4.93, Z + 0.78, 0.1, 0.03, plain(0xffd08a, 0.4, 0, 4)); }
    k.box(8.2, 0.55, Z + 2.2, 0.35, 0.95, 0.3, plain(0xc8392b, 0.4)); k.box(8.2, 1.62, Z + 2.2, 0.28, 0.2, 0.2, plain(0xefe6d2, 0.3, 0, 1.6)); f.box(8.2, 0.9, Z + 2.51, 0.22, 0.2, 0.01, plain(0xf6f0e2, 0.3, 0, 1), "b"); f.pipe(8.62, 0.3, 1.2, Z + 2.2, 0.03, plain(0x161616, 0.8), 5);
  }
  const roof = roofOf(b);
  if (b.roof === "flat") { k.face([[-X, b.h, Z], [X, b.h, Z], [X, b.h, -Z], [-X, b.h, -Z]], { layer: WALL.concrete, tint: 0x9a968c, size: 3 }); k.box(0, b.h + 1.3, 0, X * 0.9, 1.1, Z * 0.9, DARK); k.box(0, b.h + 2.6, 0, X + 0.3, 0.2, Z + 0.3, STONE); k.pipe(1, b.h + 2.6, b.h + 7, 1, 0.05, IRON); }
  else gable(k, w, d, b.h, d * 0.2, wall, roof);
}
