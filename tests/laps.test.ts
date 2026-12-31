import { describe, expect, it, beforeAll } from "vitest";
import { BODIES, type BodyId } from "../src/shared/bodies.ts";
import { DT, loadPhysics, Sim, speedOf } from "../src/shared/sim.ts";
import { buildLand, groundOf, type Land } from "../src/shared/world/land.ts";
import { CIRCUITS } from "../src/shared/world/layout.ts";
import { buildTown, rng, type Town } from "../src/shared/world/town.ts";
import { buildTrack } from "../src/shared/race/track.ts";
import { NATURES, Pilot } from "../src/shared/race/pilot.ts";

let land: Land, town: Town;
beforeAll(async () => { await loadPhysics(); land = buildLand(); town = buildTown(land); }, 30000);

const only = process.env.CIRCUIT?.split(",");
describe("every car finishes a lap of every layout", () => {
  for (const c of CIRCUITS.filter((q) => !only || only.includes(q.id)))
    it(c.name, () => {
      const track = buildTrack(land, c.id), out: string[] = [];
      for (const body of Object.keys(BODIES) as BodyId[]) {
        const sim = new Sim(groundOf(land));
        for (const b of town.blocks) if (near(track, b.x, b.z)) sim.addBlock(b);
        const start = 0, car = sim.addCar(BODIES[body], BODIES[body].spec, track.x[start], track.z[start], Math.atan2(track.dx[start], track.dz[start]));
        const pilot = new Pilot(car, track, { ...NATURES.master, slips: 0 }, rng(3));
        let hits = 0, off = 0, top = 0, k = 0;
        for (; k < 600 / DT && pilot.distance < track.length; k++) {
          if (k % 4 === 0) pilot.think(DT * 4, []);
          sim.step();
          hits += sim.hits.filter((h) => h.power > 0.5).length;
          top = Math.max(top, speedOf(car.body));
          if (car.car.wheels.every((w) => w.onGround && (w.surface === "grass" || w.surface === "sand"))) off++;
          expect(Number.isFinite(car.body.position[0])).toBe(true);
        }
        out.push(`${body.padEnd(8)} ${(k * DT).toFixed(1).padStart(6)} s  top ${(top * 3.6).toFixed(0)}  hits ${hits}  off ${(off * DT).toFixed(1)} s`);
        sim.free();
        expect(pilot.distance, `${body} ${c.id}`).toBeGreaterThanOrEqual(track.length);
      }
      console.log(`${c.name}, ${track.length.toFixed(0)} m\n${out.join("\n")}`);
    }, 120000);
});
const near = (t: { x: Float32Array; z: Float32Array; count: number }, x: number, z: number) => { for (let k = 0; k < t.count; k += 4) if (Math.hypot(t.x[k] - x, t.z[k] - z) < 40) return true; return false; };
