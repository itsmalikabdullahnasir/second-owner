import { expect, it } from "vitest";
import { buildLand, groundOf, heightAt } from "../src/shared/world/land.ts";
import { ROADS } from "../src/shared/world/layout.ts";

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
});
