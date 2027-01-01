import { z } from "zod";
import { BODIES } from "../shared/bodies.ts";
import { SLOTS } from "../shared/parts.ts";
import { STEPS } from "../shared/game/career.ts";
import { SPOTS } from "../shared/game/cars.ts";
import { PHRASES } from "../shared/online/talk.ts";

/** Nothing from outside is believed before it has the right shape. */
const n = z.number(), id = z.string().max(24), hex = z.string().regex(/^#[0-9a-f]{6}$/i), pct = n.min(0).max(1000);
const dent = z.object({ x: n, y: n, z: n, nx: n, nz: n, r: n, d: n });
export const harm = z.object({ dents: z.array(dent).max(40), radiator: pct.optional(), springs: pct.optional(), lamps: pct.optional(), glass: pct.optional(), tyres: pct.optional(), km: n.min(0).max(2000) });
const slot = z.enum(SLOTS as unknown as [string, ...string[]]), finish = z.enum(["gloss", "matt", "metallic"]), spot = z.enum(SPOTS);
const sticker = z.object({ kind: z.string().max(20), colour: z.string().max(9), side: z.enum(["L", "R", "T"]), x: n, y: n, size: n, turn: n, text: z.string().max(40).optional() });
const setup = z.object({ final: n, height: n, front: n, rear: n, bias: n, tyres: n, wing: n });
void BODIES;
export const action = z.discriminatedUnion("t", [
  z.object({ t: z.literal("name"), name: z.string().max(60) }), z.object({ t: z.literal("heard"), id }),
  z.object({ t: z.literal("work"), car: id, step: z.enum(STEPS), q: n.min(0).max(1), coat: z.object({ colour: hex, finish }).optional(), by: z.literal("pia").optional() }),
  z.object({ t: z.literal("start"), car: id }), z.object({ t: z.literal("overhaul"), car: id, slot }), z.object({ t: z.literal("buyPart"), id }), z.object({ t: z.literal("sellPart"), uid: id }), z.object({ t: z.literal("fit"), car: id, uid: id }),
  z.object({ t: z.literal("dress"), car: id, coat: z.object({ stripe: z.string().max(10), stripeColour: hex, rim: hex, stickers: z.array(sticker).max(12), name: z.string().max(60) }), plate: z.string().max(20) }),
  z.object({ t: z.literal("tune"), car: id, setup }), z.object({ t: z.literal("tool"), id }), z.object({ t: z.literal("protect"), car: id, on: z.boolean() }),
  z.object({ t: z.literal("show"), who: id, car: id, tell: z.boolean() }), z.object({ t: z.literal("ask"), price: n }), z.object({ t: z.literal("take") }), z.object({ t: z.literal("bye") }), z.object({ t: z.literal("scrap"), car: id }), z.object({ t: z.literal("yard") }),
  z.object({ t: z.literal("look"), lot: id, spot }), z.object({ t: z.literal("bid"), lot: id, price: n.int().min(1).max(1e7) }), z.object({ t: z.literal("enter"), event: id, car: id }),
  z.object({ t: z.literal("race"), place: n.int().min(1).max(99), time: n.min(0).max(36000), points: n.min(0).max(1e6), touches: n.min(0).max(1e5), helps: n.min(0).max(5), harm }),
  z.object({ t: z.literal("duel"), rival: id, car: id, stake: z.enum(["money", "car"]), won: z.boolean(), time: n.min(0).max(36000), touches: n.min(0).max(1e5), harm }),
  z.object({ t: z.literal("want"), rival: id, uid: id.optional() }), z.object({ t: z.literal("job"), id, ok: z.boolean() }), z.object({ t: z.literal("drive"), car: id, harm }), z.object({ t: z.literal("find"), spot: id }), z.object({ t: z.literal("gull"), id }), z.object({ t: z.literal("feat"), id, value: n.min(0).max(1e6) }), z.object({ t: z.literal("chain"), points: n.min(0).max(1e6) }), z.object({ t: z.literal("perk"), id }), z.object({ t: z.literal("sleep") }), z.object({ t: z.literal("choose"), end: z.enum(["finish", "give", "sell"]) }),
]);
export const sync = z.object({ seed: n.int().min(0).max(4294967295), from: n.int().min(0), rev: n.int().min(-1), full: z.boolean().optional(), acts: z.array(z.unknown()).max(300) });
const offer = z.object({ money: n.int().min(0).max(1e9), cars: z.array(id).max(4), parts: z.array(id).max(12) });
export const ask = z.discriminatedUnion("t", [
  z.object({ t: z.literal("ping"), c: n }), z.object({ t: z.literal("say"), k: n.int().min(0).max(PHRASES.length - 1) }), z.object({ t: z.literal("card"), who: z.string().max(40) }), z.object({ t: z.literal("out"), car: id }), z.object({ t: z.literal("home") }),
  z.object({ t: z.literal("sit"), who: z.string().max(40) }), z.object({ t: z.literal("rise") }), z.object({ t: z.literal("offer"), offer }), z.object({ t: z.literal("nod"), rev: n }),
  z.object({ t: z.literal("race"), circuit: z.enum(["harbour", "quarry", "fenwick", "beacon", "tour"]), laps: n.int().min(1).max(5), night: z.boolean(), bet: z.boolean() }), z.object({ t: z.literal("unrace") }), z.object({ t: z.literal("join"), car: id, stake: offer }), z.object({ t: z.literal("sure"), rev: n, step: z.union([z.literal(1), z.literal(2)]) }), z.object({ t: z.literal("loaded") }), z.object({ t: z.literal("give") }), z.object({ t: z.literal("done"), time: n.min(0).max(36000), harm }),
  z.object({ t: z.literal("sale") }), z.object({ t: z.literal("look"), spot }), z.object({ t: z.literal("bid"), price: n.int().min(1).max(1e7) }), z.object({ t: z.literal("bye") }),
]);
