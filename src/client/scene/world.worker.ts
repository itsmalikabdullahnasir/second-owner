import { buildLand } from "../../shared/world/land.ts";
import { buildTown } from "../../shared/world/town.ts";
import { landTextures } from "./ground.ts";
import { markings, townMeshes } from "./town.ts";

// Builds the map away from the main thread, so that the garage stays smooth while it happens.
const land = buildLand();
const town = buildTown(land);
const data = landTextures(land);
const { near, lamps } = townMeshes(town, land);
const kits = [...near].map(([key, k]) => ({ key, pos: new Float32Array(k.pos), nor: new Float32Array(k.nor), uv: new Float32Array(k.uv), col: new Float32Array(k.col), data: new Float32Array(k.data), index: new Uint32Array(k.index) }));
const m = markings(land);
const marks = { pos: m.getAttribute("position").array as Float32Array, nor: m.getAttribute("normal").array as Float32Array, index: new Uint32Array(m.index!.array) };
const all = { land, town, data, kits, lamps, marks };
export type Built = typeof all;
const move: Transferable[] = [data.height.buffer, data.shape.buffer, data.kind.buffer, data.soft.buffer, ...kits.flatMap((k) => [k.pos.buffer, k.nor.buffer, k.uv.buffer, k.col.buffer, k.data.buffer, k.index.buffer])] as Transferable[];
(self as unknown as { postMessage(v: unknown, t: Transferable[]): void }).postMessage(all, move);
