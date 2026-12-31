// node art/tools/pack.mjs minnow → public/cars/minnow.glb: fewer triangles, three levels of detail, baked shading, compressed.
import { NodeIO, Document } from "@gltf-transform/core";
import { ALL_EXTENSIONS } from "@gltf-transform/extensions";
import { meshopt } from "@gltf-transform/functions";
import { MeshoptEncoder, MeshoptSimplifier } from "meshoptimizer";
import { BufferAttribute, BufferGeometry, DoubleSide, Ray, Vector3 } from "three";
import { MeshBVH } from "three-mesh-bvh";
import { statSync } from "node:fs";

await MeshoptEncoder.ready; await MeshoptSimplifier.ready;
const name = process.argv[2];
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ "meshopt.encoder": MeshoptEncoder });
const source = await io.read(`art/out/${name}.glb`);
const out = new Document(); out.createBuffer(); const scene = out.createScene("car");
scene.setExtras(source.getRoot().listScenes()[0].getExtras());
const isCar = name !== "wheels" && name !== "kit";
// error in metres per level, and materials that stay flat and simple
const LEVELS = isCar ? [0.0009, 0.0045, 0.018] : [0.0005, 0.0025, 0.009];
const FAR_SKIP = new Set(["gauges", "radio", "reflector", "carpet", "cloth", "trim", "liner"]);

const parts = [];
for (const node of source.getRoot().listNodes()) for (const prim of node.getMesh().listPrimitives()) {
  parts.push({ node: node.getName(), at: node.getTranslation(), extras: node.getExtras(), material: prim.getMaterial().getName(), p: prim.getAttribute("POSITION").getArray(), n: prim.getAttribute("NORMAL").getArray(), uv: prim.getAttribute("TEXCOORD_0").getArray(), i: prim.getIndices().getArray() });
}
function reduce(part, error) {
  if (part.i.length <= 36) return part;
  const attributes = new Float32Array(part.p.length / 3 * 5);
  for (let k = 0; k < part.p.length / 3; k++) attributes.set([part.n[k * 3], part.n[k * 3 + 1], part.n[k * 3 + 2], part.light ? part.light[k * 4] / 255 : 0, 0], k * 5);
  const [index] = MeshoptSimplifier.simplifyWithAttributes(new Uint32Array(part.i), new Float32Array(part.p), 3, attributes, 5, [0.012, 0.012, 0.012, 0.02, 0.0], null, 12, error, ["ErrorAbsolute"]);
  const map = new Map(); const order = [];
  const small = index.map((v) => { let k = map.get(v); if (k === undefined) { k = order.length; map.set(v, k); order.push(v); } return k; });
  const pick = (a, s) => { const r = new Float32Array(order.length * s); order.forEach((v, k) => { for (let c = 0; c < s; c++) r[k * s + c] = a[v * s + c]; }); return r; };
  return { ...part, p: pick(part.p, 3), n: pick(part.n, 3), uv: pick(part.uv, 2), light: part.light && pick(part.light, 4), i: new Uint32Array(small) };
}
const makeLevels = (from) => LEVELS.map((e, l) => from.filter((q) => l < 1 || !FAR_SKIP.has(q.material) || (l === 1 && q.material !== "reflector")).filter((q) => l < 2 || !FAR_SKIP.has(q.material)).map((q) => reduce(q, e)));

// Baked shading: how much of the sky each point of the assembled car sees.
const clear = new Set(["glass", "glassFront", "lensClear", "lensRed", "lensAmber"]);
let bvh = null;
if (isCar) {
  const solid = parts.map((q) => reduce(q, 0.0045)).filter((q) => !clear.has(q.material)); const total = solid.reduce((s, q) => s + q.i.length, 0);
  const pos = new Float32Array(total * 3); let w = 0;
  for (const q of solid) for (const v of q.i) for (let c = 0; c < 3; c++) pos[w++] = q.p[v * 3 + c] + q.at[c];
  const g = new BufferGeometry(); g.setAttribute("position", new BufferAttribute(pos, 3)); bvh = new MeshBVH(g);
}
const dirs = Array.from({ length: 32 }, (_, k) => { const z = 1 - (k + 0.5) / 32, a = k * 2.399963; const r = Math.sqrt(1 - z * z); return [Math.cos(a) * r, Math.sin(a) * r, z]; });
const INSIDE = new Set(["cloth", "leather", "dash", "liner", "carpet", "trim", "gauges", "radio", "wood"]);
const ray = new Ray(), N = new Vector3(), T = new Vector3(), B = new Vector3();
function shade(q) {
  const count = q.p.length / 3; const c = new Uint8Array(count * 4).fill(255);
  if (!bvh || q.material === "reflector" || clear.has(q.material)) return c;
  const inside = INSIDE.has(q.material);
  for (let k = 0; k < count; k++) {
    N.fromArray(q.n, k * 3).normalize(); T.set(Math.abs(N.y) < 0.9 ? 0 : 1, Math.abs(N.y) < 0.9 ? 1 : 0, 0).cross(N).normalize(); B.crossVectors(N, T);
    let open = 0, sum = 0;
    for (const [x, y, z] of dirs) {
      ray.direction.set(0, 0, 0).addScaledVector(T, x).addScaledVector(B, y).addScaledVector(N, z).normalize();
      ray.origin.set(q.p[k * 3] + q.at[0], q.p[k * 3 + 1] + q.at[1], q.p[k * 3 + 2] + q.at[2]).addScaledVector(N, 0.015).addScaledVector(ray.direction, 0.003);
      sum += z; const hit = bvh.raycastFirst(ray, DoubleSide);
      if (!hit || hit.distance > 1.6) open += z; else open += z * Math.min(1, hit.distance / 1.6) * 0.35;
    }
    let o = Math.min(1, open / sum * 1.03); if (inside) o = 0.3 + 0.7 * Math.sqrt(o); const v = Math.round(255 * o); c[k * 4] = c[k * 4 + 1] = c[k * 4 + 2] = v;
  }
  return c;
}
const levels = makeLevels(parts.map((q) => { const r = reduce(q, 0.00025); return { ...r, light: shade(r) }; }));
const materials = new Map(); const buffer = out.getRoot().listBuffers()[0]; const counts = [];
levels.forEach((level, l) => {
  const meshes = new Map(); let tris = 0;
  for (const q of level) {
    if (!q.i.length) continue;
    tris += q.i.length / 3;
    if (!materials.has(q.material)) materials.set(q.material, out.createMaterial(q.material));
    const key = `${q.node}#${l}`;
    if (!meshes.has(key)) { const m = out.createMesh(key); meshes.set(key, m); scene.addChild(out.createNode(key).setMesh(m).setTranslation(q.at).setExtras(q.extras)); }
    const acc = (a, t) => out.createAccessor().setType(t).setArray(a).setBuffer(buffer);
    const col = out.createAccessor().setType("VEC4").setArray(new Uint8Array(q.light)).setNormalized(true).setBuffer(buffer);
    meshes.get(key).addPrimitive(out.createPrimitive().setMaterial(materials.get(q.material)).setIndices(acc(q.i.length / 3 < 21000 && q.p.length / 3 < 65535 ? new Uint16Array(q.i) : q.i, "SCALAR")).setAttribute("POSITION", acc(q.p, "VEC3")).setAttribute("NORMAL", acc(q.n, "VEC3")).setAttribute("TEXCOORD_0", acc(q.uv, "VEC2")).setAttribute("COLOR_0", col));
  }
  counts.push(tris);
});
await out.transform(meshopt({ encoder: MeshoptEncoder, level: "high", quantizePosition: 14, quantizeNormal: 10, quantizeTexcoord: 14, quantizeColor: 8 }));
await io.write(`public/cars/${name}.glb`, out);
console.log(name, "triangles", counts.join(" / "), Math.round(statSync(`public/cars/${name}.glb`).size / 1024), "KB");
