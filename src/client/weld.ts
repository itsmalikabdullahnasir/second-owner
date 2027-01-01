import * as THREE from "three";
import type { CarModel } from "./car.ts";

/**
 * A car is built from about ninety pieces, and every piece costs the processor time in every picture.
 * What can not come off any more is joined here: one shape for each material. The pieces themselves stay on a bench,
 * because dents and dirt are still worked out on them.
 */
interface Joint { from: THREE.Mesh[]; shapes: THREE.BufferGeometry[]; mesh: THREE.Mesh }
const M = new THREE.Matrix4(), N = new THREE.Matrix3(), V = new THREE.Vector3();

/** From a piece up to the group it is joined in, whatever the car itself is doing. */
export function within(o: THREE.Object3D, top: (o: THREE.Object3D) => boolean, m = new THREE.Matrix4()) {
  m.copy(o.matrix); for (let p = o.parent; p && !top(p); p = p.parent) m.premultiply(p.matrix); return m;
}

function shapeOf(list: THREE.Mesh[], top: (o: THREE.Object3D) => boolean): THREE.BufferGeometry {
  let count = 0, ends = 0; for (const o of list) { count += o.geometry.getAttribute("position").count; ends += o.geometry.index!.count; }
  const has = (k: string) => list.some((o) => o.geometry.hasAttribute(k)), pos = new Float32Array(count * 3), nor = new Float32Array(count * 3), uv = has("uv") ? new Float32Array(count * 2) : null, colour = has("color") ? new Float32Array(count * 3).fill(1) : null, rest = has("rest") ? new Float32Array(count * 3) : null, index = new Uint32Array(ends);
  let at = 0, e = 0;
  for (const o of list) {
    const g = o.geometry, p = g.getAttribute("position"), n = g.getAttribute("normal"), t = g.getAttribute("uv"), c = g.getAttribute("color"), r = g.getAttribute("rest"), ix = g.index!; within(o, top, M); N.getNormalMatrix(M);
    for (let k = 0; k < p.count; k++) {
      V.fromBufferAttribute(p, k).applyMatrix4(M).toArray(pos, (at + k) * 3);
      if (rest) (r ? V.fromBufferAttribute(r, k) : V).toArray(rest, (at + k) * 3);
      V.fromBufferAttribute(n, k).applyMatrix3(N).normalize().toArray(nor, (at + k) * 3);
      if (uv && t) { uv[(at + k) * 2] = t.getX(k); uv[(at + k) * 2 + 1] = t.getY(k); }
      if (colour && c) { colour[(at + k) * 3] = c.getX(k); colour[(at + k) * 3 + 1] = c.getY(k); colour[(at + k) * 3 + 2] = c.getZ(k); }
    }
    for (let k = 0; k < ix.count; k++) index[e + k] = ix.getX(k) + at;
    at += p.count; e += ix.count;
  }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(pos, 3)); g.setAttribute("normal", new THREE.BufferAttribute(nor, 3));
  if (uv) g.setAttribute("uv", new THREE.BufferAttribute(uv, 2)); if (colour) g.setAttribute("color", new THREE.BufferAttribute(colour, 3)); if (rest) g.setAttribute("rest", new THREE.BufferAttribute(rest, 3));
  g.setIndex(new THREE.BufferAttribute(index, 1)); return g;
}

function join(from: THREE.Object3D[], top: (o: THREE.Object3D) => boolean): Joint[] {
  const by = new Map<THREE.Material, THREE.Mesh[]>();
  const walk = (o: THREE.Object3D) => { if (!o.visible) return; if (o instanceof THREE.Mesh) { const m = o.material as THREE.Material; if (!by.has(m)) by.set(m, []); by.get(m)!.push(o); } o.children.forEach(walk); };
  from.forEach(walk);
  return [...by].map(([material, list]) => { const mesh = new THREE.Mesh(shapeOf(list, top), material); mesh.castShadow = list[0].castShadow; mesh.receiveShadow = list[0].receiveShadow; mesh.renderOrder = list[0].renderOrder; return { from: list, shapes: list.map((o) => o.geometry), mesh }; });
}

/** Seen only through the windows: drawn without a shadow, and not at all on a car far away. */
const INSIDE = ["cabin", "seats", "steering", "engine", "cage"];

export function weld(model: CarModel, loose: readonly string[] = []) {
  if (model.reweld) return;
  const { root } = model, bench = new THREE.Group(); bench.matrixAutoUpdate = false; root.updateMatrixWorld(true);
  for (const [name, holder] of model.parts) if (!loose.includes(name)) bench.add(holder);
  const top = (o: THREE.Object3D) => o === bench || o === root, held = (yes: boolean) => [...model.parts].filter(([n, h]) => h.parent === bench && INSIDE.includes(n) === yes).map(([, h]) => h), within1 = join(held(true), top), joints = [...join(held(false), top), ...within1], body = new THREE.Group(); body.add(...joints.map((j) => j.mesh)); root.add(body);
  for (const j of within1) j.mesh.castShadow = false; model.inside = within1.map((j) => j.mesh);
  for (const w of model.wheels) {
    const spin = w.userData.spin as THREE.Group, a = join([...spin.children], (o) => o === spin), still = w.children.filter((c) => c !== spin), b = join(still, (o) => o === w);
    for (const j of [...a, ...b]) if (j.from[0].material !== model.materials.tyre && j.from[0].material !== model.materials.rubber) j.mesh.castShadow = false;
    spin.clear(); w.remove(...still); spin.add(...a.map((j) => j.mesh)); w.add(...b.map((j) => j.mesh));
  }
  model.casters = []; root.traverse((o) => { if (o instanceof THREE.Mesh && o.castShadow) model.casters!.push(o); });
  /** After a dent: only what has changed is joined again. */
  model.reweld = () => { for (const j of joints) if (j.from.some((o, k) => o.geometry !== j.shapes[k])) { j.mesh.geometry.dispose(); j.mesh.geometry = shapeOf(j.from, top); j.shapes = j.from.map((o) => o.geometry); } };
  /** Puts the bench where the car stands, for everybody who measures on the pieces. */
  model.settle = () => { root.updateMatrixWorld(true); bench.matrix.copy(root.matrixWorld); bench.updateMatrixWorld(true); };
  model.scrap = () => { for (const j of joints) j.mesh.geometry.dispose(); for (const w of model.wheels) w.traverse((o) => { if (o instanceof THREE.Mesh) o.geometry.dispose(); }); };
  model.settle();
}
