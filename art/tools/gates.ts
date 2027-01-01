// node art/tools/gates.ts → src/shared/online/gates.json: a point every 40 m or so along every circuit.
import { writeFileSync } from "node:fs"; import { buildLand } from "../../src/shared/world/land.ts"; import { buildTrack } from "../../src/shared/race/track.ts"; import { CIRCUIT_IDS } from "../../src/shared/online/talk.ts";
const land = buildLand(), out: Record<string, unknown> = {};
for (const id of CIRCUIT_IDS) { const t = buildTrack(land, id), n = Math.round(t.length / 40), at: number[][] = []; for (let k = 1; k <= n; k++) { const i = Math.round((k / n) * t.count) % t.count; at.push([Math.round(t.x[i] * 10) / 10, Math.round(t.z[i] * 10) / 10]); } out[id] = { length: Math.round(t.length), at }; console.log(id, Math.round(t.length), n); }
writeFileSync(new URL("../../src/shared/online/gates.json", import.meta.url), JSON.stringify(out));
