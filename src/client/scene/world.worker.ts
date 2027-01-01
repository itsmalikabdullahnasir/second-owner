import { buildLand } from "../../shared/world/land.ts";
import { buildTown } from "../../shared/world/town.ts";
import type { Kit } from "./kit.ts";
import { landTextures } from "./ground.ts";
import { floatingBoat, markings, townMeshes } from "./town.ts";

// Builds the map away from the main thread, so that the garage stays smooth while it happens.
const land = buildLand();
const town = buildTown(land);
const data = landTextures(land);
const made = townMeshes(town, land), { lamps } = made, cut = (m: Map<string, Kit>) => [...m.values()].map((k) => k.take());
const kits = cut(made.near), fine = cut(made.fine), sign = made.sign.take(), boats = [0, 1, 2, 3].map((n) => floatingBoat(n).take());
const m = markings(land);
const marks = { pos: m.getAttribute("position").array as Float32Array, nor: m.getAttribute("normal").array as Float32Array, index: new Uint32Array(m.index!.array) };
const all = { land, town, data, kits, fine, sign, boats, lamps, marks };
export type Built = typeof all;
const move: Transferable[] = [data.height.buffer, data.shape.buffer, data.kind.buffer, data.soft.buffer, ...[...kits, ...fine, sign, ...boats].flatMap((k) => [k.pos.buffer, k.nor.buffer, k.uv.buffer, k.col.buffer, k.data.buffer, k.index.buffer])] as Transferable[];
(self as unknown as { postMessage(v: unknown, t: Transferable[]): void }).postMessage(all, move);
