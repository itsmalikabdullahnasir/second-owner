// node art/tools/textures.mjs → public/tex/{ground,wall}-{colour,shape}.webp: strips of tiles, one below the other.
// shape holds the normal in r and g, roughness in b.
import sharp from "sharp"; import { statSync } from "node:fs";
const S = 512, sets = { ground: ["leafy_grass", "clean_asphalt", "concrete_pavement", "cobblestone_floor_04", "gravel_road", "coast_sand_01", "rock_face_03", "withered_grass"], wall: ["white_plaster_rough_01", "brick_wall_001", "red_brick_03", "clay_roof_tiles", "grey_roof_tiles", "corrugated_iron_02", "concrete_floor_worn_001", "wood_planks_grey"] };
for (const [name, list] of Object.entries(sets)) {
  const colour = [], shape = [];
  for (const [k, t] of list.entries()) {
    const d = `art/cache/tex/${t}`;
    colour.push({ input: await sharp(`${d}/Diffuse.jpg`).resize(S, S).toBuffer(), left: 0, top: k * S });
    const n = await sharp(`${d}/nor_gl.jpg`).resize(S, S).removeAlpha().raw().toBuffer(); const r = await sharp(`${d}/Rough.jpg`).resize(S, S).greyscale().raw().toBuffer();
    const both = Buffer.alloc(S * S * 3); const rs = r.length / (S * S); for (let i = 0; i < S * S; i++) { both[i * 3] = n[i * 3]; both[i * 3 + 1] = n[i * 3 + 1]; both[i * 3 + 2] = r[i * rs]; }
    shape.push({ input: both, raw: { width: S, height: S, channels: 3 }, left: 0, top: k * S });
  }
  for (const [part, layers, q] of [["colour", colour, 80], ["shape", shape, 82]]) { const f = `public/tex/${name}-${part}.webp`; await sharp({ create: { width: S, height: S * list.length, channels: 3, background: "#000" } }).composite(layers).webp({ quality: q, smartSubsample: true }).toFile(f); console.log(f, Math.round(statSync(f).size / 1024), "KB"); }
}
