import { expect, it } from "vitest";
import { buildLand, groundOf, heightAt } from "../src/shared/world/land.ts";
import { ROADS } from "../src/shared/world/layout.ts";
import { GULLS, HIDEOUTS } from "../src/shared/game/career.ts";
import { buildTown } from "../src/shared/world/town.ts";

it("builds roads that a car can climb, and that meet at the same height", () => {
  const t = performance.now();
  const land = buildLand();
  const took = performance.now() - t;
  const lines: string[] = [];
  for (const r of land.roads) {
    let steep = 0, tilt = 0, off = 0, length = 0, high = -99, low = 99;
    for (let k = 1; k < r.count; k++) {
      const d = Math.hypot(r.x[k] - r.x[k - 1], r.z[k] - r.z[k - 1]);
      length += d;
      const a = heightAt(land, r.x[k], r.z[k]), b = heightAt(land, r.x[k - 1], r.z[k - 1]);
      steep = Math.max(steep, Math.abs(a - b) / d);
      const w = r.plan.half * 0.9;
      tilt = Math.max(tilt, Math.abs(heightAt(land, r.x[k] + r.dz[k] * w, r.z[k] - r.dx[k] * w) - heightAt(land, r.x[k] - r.dz[k] * w, r.z[k] + r.dx[k] * w)) / (2 * w));
      off = Math.max(off, Math.abs(a - r.y[k]));
      high = Math.max(high, a); low = Math.min(low, a);
    }
    lines.push(`${r.id.padEnd(9)} ${length.toFixed(0).padStart(5)} m  height ${low.toFixed(0)}–${high.toFixed(0)}  steepest ${(steep * 100).toFixed(0)} %  tilt ${(tilt * 100).toFixed(0)} %  off ${off.toFixed(1)}`);
    expect(steep, r.id).toBeLessThan(0.24);
  }
  console.log(`${took.toFixed(0)} ms\n${lines.join("\n")}`);
  expect(land.roads).toHaveLength(ROADS.length);
  const p = groundOf(land)(-120, -548, { y: 0, nx: 0, ny: 1, nz: 0, surface: "grass", water: 0 });
  expect(p.surface).toBe("asphalt");
}, 30000);
it("hides nothing inside a wall: every tin gull and every wreck can be reached by car", () => {
  const land = buildLand(), town = buildTown(land), gap = (x: number, z: number) => Math.min(...town.blocks.map((b) => { const s = Math.sin(b.turn), c = Math.cos(b.turn), dx = x - b.x, dz = z - b.z, u = Math.abs(dx * c - dz * s) - b.hx, v = Math.abs(dx * s + dz * c) - b.hz; return u < 0 && v < 0 ? Math.max(u, v) : Math.hypot(Math.max(0, u), Math.max(0, v)); }));
  for (const g of GULLS) { expect(gap(...g.at), g.id).toBeGreaterThan(1.5); expect(heightAt(land, ...g.at), g.id).toBeGreaterThan(0.5); }
  for (const h of HIDEOUTS) { let near = false; for (let a = 0; a < 32; a++) for (const r of [3, 6, 9]) near ||= gap(h.at[0] + r * Math.cos(a / 5.1), h.at[1] + r * Math.sin(a / 5.1)) > 1.5; expect(near, h.id).toBe(true); }
}, 30000);
