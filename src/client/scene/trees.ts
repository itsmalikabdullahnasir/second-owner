import * as THREE from "three";
import type { Tree } from "../../shared/world/town.ts";

/** Pictures in the tree sheet: four across. Width over height of each. */
const SHEET = 4, WIDTH = [0.44, 0.44, 0.7, 1.15];

/** Trees as crossed pictures of real tree models, in squares of 200 m. */
export function treeMeshes(trees: Tree[], picture: THREE.Texture) {
  const group = new THREE.Group();
  const cross = new THREE.BufferGeometry();
  const pos: number[] = [], uv: number[] = [], nor: number[] = [], index: number[] = [];
  for (let k = 0; k < 3; k++) {
    const a = (k / 3) * Math.PI, c = Math.cos(a) * 0.5, s = Math.sin(a) * 0.5, b = pos.length / 3;
    pos.push(-c, 0, -s, c, 0, s, c, 1, s, -c, 1, -s);
    uv.push(0, 0, 1, 0, 1, 1, 0, 1);
    // Normals like a ball, so that light wraps round the crown instead of revealing the cards.
    for (const [x, y] of [[-1, 0.15], [1, 0.15], [1, 0.9], [-1, 0.9]]) { const v = new THREE.Vector3(x * c * 1.3, y + 0.25, x * s * 1.3).normalize(); nor.push(v.x, v.y, v.z); }
    index.push(b, b + 1, b + 2, b, b + 2, b + 3);
  }
  cross.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  cross.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  cross.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
  cross.setIndex(index);
  const material = new THREE.MeshStandardMaterial({ map: picture, alphaTest: 0.42, side: THREE.DoubleSide, roughness: 0.95, alphaToCoverage: true });
  const patchUv = (s: { vertexShader: string; fragmentShader: string }) => {
    s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nattribute vec2 which;").replace("#include <uv_vertex>", `#include <uv_vertex>\n#ifdef USE_MAP\nvMapUv = vec2( ( uv.x * .98 + .01 + which.x ) / ${SHEET}., uv.y );\n#endif\n#ifdef USE_ALPHAMAP\nvAlphaMapUv = vMapUv;\n#endif`);
    s.fragmentShader = s.fragmentShader.replace("#include <normal_fragment_begin>", "#include <normal_fragment_begin>\nnormal = normalize( vNormal );");
  };
  material.onBeforeCompile = patchUv;
  const depth = new THREE.MeshDepthMaterial({ map: picture, alphaTest: 0.42, side: THREE.DoubleSide });
  depth.onBeforeCompile = patchUv;
  const cells = new Map<string, Tree[]>();
  for (const t of trees) {
    const key = `${Math.floor(t.x / 200)},${Math.floor(t.z / 200)}`;
    cells.set(key, [...(cells.get(key) ?? []), t]);
  }
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), tint = new THREE.Color();
  for (const list of cells.values()) {
    const g = cross.clone(), which = new Float32Array(list.length * 2);
    const mesh = new THREE.InstancedMesh(g, material, list.length);
    list.forEach((t, k) => {
      const firs = t.kind === 0, rare = Math.floor(t.turn * 100) % 4 === 0, one = firs ? (rare ? 0 : 1) : rare ? 3 : 2, wide = WIDTH[one] * (firs ? 1.25 : 1);
      which[k * 2] = one;
      mesh.setMatrixAt(k, m.compose(new THREE.Vector3(t.x, t.y, t.z), q.setFromAxisAngle(up, t.turn), new THREE.Vector3(t.size * wide, t.size * (firs ? 1.25 : 1), t.size * wide)));
      mesh.setColorAt(k, tint.setHSL(0.2 + (t.turn % 0.1), 0.18, 0.74 + (t.size % 1) * 0.2));
    });
    g.setAttribute("which", new THREE.InstancedBufferAttribute(which, 2));
    mesh.computeBoundingSphere();
    mesh.castShadow = true;
    mesh.receiveShadow = false;
    mesh.customDepthMaterial = depth;
    group.add(mesh);
  }
  return {
    group,
    update(camera: THREE.Camera) {
      for (const c of group.children as THREE.InstancedMesh[]) c.castShadow = c.boundingSphere!.center.distanceTo(camera.position) < c.boundingSphere!.radius + 60;
    },
  };
}
