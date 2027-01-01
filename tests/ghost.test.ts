import { expect, it } from "vitest";
import { BODIES } from "../src/shared/bodies.ts";
import { loadPhysics, Sim } from "../src/shared/sim.ts";

it("leaves a friend's car where its own driver puts it", async () => {
  await loadPhysics(); const sim = new Sim((_x, _z, o) => Object.assign(o, { y: 0, nx: 0, ny: 1, nz: 0, surface: "asphalt" as const, water: 0 })), sheet = BODIES.minnow, mine = sim.addCar(sheet, sheet.spec, 0, 0, 0), ghost = sim.addCar(sheet, sheet.spec, 400, 400, 0, undefined, true);
  ghost.collider.setEnabled(false); for (let k = 0; k < 120; k++) { ghost.body.position = [20 + k, 0.5, 5]; sim.step(); expect(ghost.body.position).toEqual([20 + k, 0.5, 5]); } expect(Math.abs(mine.body.position[0])).toBeLessThan(0.5); sim.free();
});
