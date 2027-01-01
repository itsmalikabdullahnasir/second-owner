// node art/garage/pack.mjs → public/garage/hall.glb: small pictures, few materials, compressed
import { NodeIO } from "@gltf-transform/core"; import { ALL_EXTENSIONS } from "@gltf-transform/extensions"; import { meshopt, prune, dedup, weld } from "@gltf-transform/functions"; import { MeshoptEncoder } from "meshoptimizer"; import sharp from "sharp"; import { statSync } from "node:fs";
await MeshoptEncoder.ready; const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ "meshopt.encoder": MeshoptEncoder }); const doc = await io.read("art/out/garage.glb"); const root = doc.getRoot();
const seen = new Map(); let bytes = 0;
for (const m of root.listMaterials()) {
  const x = m.getExtras(), own = x.tex !== undefined; if (own) { m.setBaseColorFactor([...x.colour, 1]); m.setRoughnessFactor(x.rough); m.setMetallicFactor(x.metal); if (x.boost) m.setBaseColorFactor([...x.colour.map((v) => v * x.boost), 1]); }
  const arm = m.getMetallicRoughnessTexture(); if (!own && arm) { const s = await sharp(Buffer.from(arm.getImage())).removeAlpha().stats(); m.setRoughnessFactor(s.channels[1].mean / 255); m.setMetallicFactor(Math.min(0.6, s.channels[2].mean / 255)); }
  m.setMetallicRoughnessTexture(null).setNormalTexture(null).setOcclusionTexture(null); m.setExtras({ own, emit: x.emit ?? 0 }); if (own) m.setEmissiveFactor([0, 0, 0]);
  if (own && x.tex) {
    // The pictures of the hall come from our own cache: the exporter does not know our tint.
    let t = seen.get(x.tex); if (!t) { const size = /floor|brick|grey/.test(x.tex) ? 1024 : 512; const img = await sharp(`art/cache/tex/${x.tex}/Diffuse.jpg`).resize(size, size).webp({ quality: size > 512 ? 56 : 66 }).toBuffer(); t = doc.createTexture(x.tex).setImage(img).setMimeType("image/webp"); seen.set(x.tex, t); }
    m.setBaseColorTexture(t);
  } else if (!own && m.getBaseColorTexture()) { const t = m.getBaseColorTexture(); if (!seen.has(t)) { const big = /covered|chest|stove|desk|cart|compressor|sofa|shelves/.test(m.getName()); t.setImage(await sharp(Buffer.from(t.getImage())).resize(big ? 384 : 256, big ? 384 : 256).webp({ quality: 64 }).toBuffer()).setMimeType("image/webp"); seen.set(t, t); } }
  else m.setBaseColorTexture(null);
}
for (const t of root.listTextures()) if (!t.getImage() || t.getMimeType() !== "image/webp") t.dispose();
await doc.transform(prune({ keepAttributes: true, keepExtras: true }), dedup(), weld());
for (const t of root.listTextures()) bytes += t.getImage().length;
await doc.transform(meshopt({ encoder: MeshoptEncoder, level: "high", quantizePosition: 14, quantizeTexcoord: 14 }));
await io.write("public/garage/hall.glb", doc); let tri = 0, prims = 0; for (const n of root.listNodes()) for (const p of n.getMesh()?.listPrimitives() ?? []) { tri += p.getIndices().getCount() / 3; prims++; }
console.log("hall.glb", Math.round(statSync("public/garage/hall.glb").size / 1024), "KB, pictures", Math.round(bytes / 1024), "KB,", root.listMaterials().length, "materials,", prims, "pieces,", Math.round(tri), "triangles", root.listNodes().map((n) => n.getName()).join(" "));
