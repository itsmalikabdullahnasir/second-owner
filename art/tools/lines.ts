// node art/tools/lines.ts → src/shared/online/lines.json: bend, height and grip of every circuit, so that the server can work out the best lap of any car.
import { writeFileSync } from "node:fs"; import { buildLand } from "../../src/shared/world/land.ts"; import { buildTrack } from "../../src/shared/race/track.ts"; import { CIRCUIT_IDS } from "../../src/shared/online/talk.ts";
const land = buildLand(), out: Record<string, unknown> = {}, whole = (a: Float32Array, by: number) => Array.from(a, (v) => Math.round(v * by));
for (const id of CIRCUIT_IDS) { const t = buildTrack(land, id); out[id] = { length: Math.round(t.length * 10) / 10, bend: whole(t.bend, 1e4), y: whole(t.y, 100), grip: whole(t.grip, 100) }; }
writeFileSync(new URL("../../src/shared/online/lines.json", import.meta.url), JSON.stringify(out));
