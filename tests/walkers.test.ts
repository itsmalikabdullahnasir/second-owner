import { expect, test } from "vitest";
import * as THREE from "three";
import { BODIES } from "../src/shared/bodies.ts";
import type { SimCar } from "../src/shared/sim.ts";
import { Walkers } from "../src/client/scene/walkers.ts";
import { buildLand, heightAt } from "../src/shared/world/land.ts";
import { solids, strollsOf } from "../src/shared/world/strolls.ts";
import { buildTown } from "../src/shared/world/town.ts";

const land = buildLand(), town = buildTown(land);
test("pavements are long enough, dry and free of walls", () => {
  const { walks, spots } = strollsOf(land, town), solid = solids(town.blocks); expect(walks.reduce((n, w) => n + w.length, 0)).toBeGreaterThan(2500); expect(spots.length).toBeGreaterThan(20);
  for (const [x, z] of [...walks.flatMap((w) => w.points), ...spots.map((s) => [s.x, s.z])]) { expect(solid(x, z, 0.2)).toBe(false); expect(heightAt(land, x, z)).toBeGreaterThan(0.8); }
});
test("nobody is ever hit, at any speed", () => {
  const w = new Walkers(land, town, 60, false), cam = new THREE.PerspectiveCamera(); let least = 9, jumped = 0;
  for (const [k, p] of w.list.entries()) for (const v of [6, 18, 40]) {
    const a = k * 1.3, x0 = p.x - Math.sin(a) * v * 1.4, z0 = p.z - Math.cos(a) * v * 1.4, body = { position: [x0, 1, z0], rotation: [0, Math.sin(a / 2), 0, Math.cos(a / 2)], velocity: [Math.sin(a) * v, 0, Math.cos(a) * v], spin: [0, 0, 0] }, car = { body, sheet: BODIES.rook } as unknown as SimCar; cam.position.set(p.x, 2, p.z); cam.updateMatrixWorld();
    for (let t = 0; t < 2.4; t += 1 / 60) { body.position[0] += Math.sin(a) * v / 60; body.position[2] += Math.cos(a) * v / 60; w.update(cam, 1 / 60, [car], 200); for (const q of w.list) { const dx = q.x - body.position[0], dz = q.z - body.position[2], u = Math.abs(dx * Math.cos(a) - dz * Math.sin(a)) - BODIES.rook.hull[0], f = Math.abs(dx * Math.sin(a) + dz * Math.cos(a)) - BODIES.rook.hull[2]; least = Math.min(least, Math.max(u, f)); } }
    if (p.fear > 0) jumped++; for (let t = 0; t < 6; t += 1 / 30) w.update(cam, 1 / 30, [], 200);
  }
  expect(least).toBeGreaterThan(0.15); expect(jumped).toBeGreaterThan(30);
}, 30_000);
