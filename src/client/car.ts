import { unpacked } from "./scene/fetch.ts";
import { within } from "./weld.ts";
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js";
import { carMaterials } from "./materials.ts";
import { carPaint, type Coat } from "./paint.ts";

const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
const files = new Map<string, Promise<THREE.Group>>();
export const loadModel = (name: string) => {
  if (!files.has(name)) files.set(name, unpacked(`/cars/${name}.glb`, (u) => loader.loadAsync(u)).then((g) => g.scene as THREE.Group));
  return files.get(name)!;
};

export interface CarModel {
  root: THREE.Group;
  parts: Map<string, THREE.Group>;
  wheels: THREE.Group[];
  /** The eyes of the driver. */
  eye: THREE.Vector3;
  paint: ReturnType<typeof carPaint>;
  materials: Record<string, THREE.Material>;
  /** Set once the pieces are joined, see weld.ts. */
  inside?: THREE.Mesh[]; /** Moves four wheels that are drawn as one. */ roll?: () => void; casters?: THREE.Mesh[]; reweld?: () => void; settle?: () => void; scrap?: () => void;
}

/** What can be seen of the parts that are fitted. */
export interface Look {
  rim: string;
  rimColour?: string;
  spoiler?: string;
  seats?: string;
  bonnet?: string;
  bumpers?: string;
  wheel?: string;
  cage?: boolean;
  pipe?: string;
  lamps?: boolean;
  engine?: string;
  turbo?: boolean;
  plate?: string;
}

interface Mounts { engine: number[]; spoiler: number[]; seats: number[][]; cage: number[]; exhaust: number[] }
interface WheelPlan { front: number; rear: number; track: number; radius: number; rim: number; width: number }

/** Puts a car together from its parts. Level 0 is for the garage, higher ones for the road; `inner` is for what the driver sees. */
export async function buildCar(body: string, coat: Coat, fitted: Look | string = "steel", level = 0, inner = level): Promise<CarModel> {
  const look: Look = typeof fitted === "string" ? { rim: fitted } : fitted, rim = look.rim;
  const extra = !!(look.engine || look.cage || look.lamps || look.pipe || look.spoiler || look.wheel === "sport" || look.seats === "bucket");
  const [file, wheelFile, kit] = await Promise.all([loadModel(body), loadModel("wheels"), extra ? loadModel("kit") : null]);
  const materials = carMaterials(look.plate);
  if (look.rimColour) (materials.rim as THREE.MeshStandardMaterial).color.set(look.rimColour);
  const paint = carPaint(coat);
  materials.paint = paint;
  const root = new THREE.Group();
  const parts = new Map<string, THREE.Group>();
  const dress = (source: THREE.Object3D) => {
    const copy = source.clone(true);
    copy.traverse((o) => {
      if (!(o instanceof THREE.Mesh)) return;
      const name = (o.material as THREE.Material).name;
      o.material = materials[name] ?? materials.plastic;
      const clear = (o.material as THREE.Material).transparent;
      o.castShadow = !clear;
      o.receiveShadow = true;
      if (clear) o.renderOrder = 2;
    });
    return copy;
  };
  for (const node of file.children) {
    const [name, l] = node.name.replace("#", "").match(/^(.*?)(\d)$/)!.slice(1);
    if (Number(l) !== (name === "cabin" || name === "steering" ? inner : level)) continue;
    const copy = dress(node);
    const holder = new THREE.Group();
    holder.name = name;
    holder.add(copy);
    parts.set(name, holder);
    root.add(holder);
  }
  const recolour = (name: string, from: string, to: THREE.Material) => parts.get(name)?.traverse((o) => { if (o instanceof THREE.Mesh && o.material === materials[from]) o.material = to; });
  if (look.seats === "leather") recolour("seats", "cloth", materials.leather);
  if (look.bonnet) recolour("bonnet", "paint", materials.blackTrim);
  if (look.bumpers) for (const n of ["bumperF", "bumperR"]) { recolour(n, "plastic", paint); recolour(n, "chrome", paint); }
  if (look.wheel === "wood") recolour("steering", "dash", materials.wood);
  if (kit) {
    const mount = file.userData.mounts as Mounts;
    const bolt = (piece: string, as: string, [x, y, z]: number[], scale: [number, number, number] = [1, 1, 1], turn = 0) => {
      const node = kit.children.find((c) => c.name.replace("#", "") === `${piece}${level}`);
      if (!node) return null;
      const holder = parts.get(as) ?? new THREE.Group();
      const copy = new THREE.Group();
      copy.add(dress(node));
      copy.position.set(y, z, x);
      copy.scale.set(...scale);
      copy.rotation.y = turn;
      holder.name = as;
      holder.add(copy);
      parts.set(as, holder);
      root.add(holder);
      return copy;
    };
    if (look.engine) {
      const across = body === "minnow" && look.engine === "four";
      bolt(`engine-${look.engine}`, "engine", mount.engine, [1, 1, 1], across ? Math.PI / 2 : 0);
      if (look.turbo) bolt("turbo", "engine", [mount.engine[0] + (across ? 0.22 : 0.05), across ? -0.1 : 0.30, mount.engine[2] + 0.2]);
      // It has to fit under the bonnet, or whatever covers it in this car.
      const all = parts.get("engine")!, cover = parts.get(body === "kestrel" ? "boot" : "bonnet");
      if (cover) {
        root.updateMatrixWorld(true);
        const box = new THREE.Box3().setFromObject(all, true), ray = new THREE.Raycaster(); let low = 9;
        for (let i = 0; i < 5; i++) for (let k = 0; k < 7; k++) {
          ray.set(new THREE.Vector3(box.min.x + (box.max.x - box.min.x) * (0.1 + i * 0.2), 2, box.min.z + (box.max.z - box.min.z) * (0.05 + k * 0.15)), new THREE.Vector3(0, -1, 0));
          const h = ray.intersectObject(cover, true)[0]; if (h) low = Math.min(low, h.point.y);
        }
        const k = Math.min(1, (low - 0.035 - box.min.y) / (box.max.y - box.min.y)); if (k < 1 && k > 0.4) { all.scale.set(1, k, 1); all.position.y = box.min.y * (1 - k); }
      }
    }
    if (look.spoiler) { const [x, y, z, w] = mount.spoiler; bolt(`spoiler-${look.spoiler}`, "spoiler", [x, y, z], [w, 1, 1]); }
    if (look.pipe) bolt(`pipe-${look.pipe}`, "exhaust", mount.exhaust);
    if (look.cage) { const [x, h, top, low] = mount.cage; bolt("cage", "cage", [x, 0, low], [h / 0.5, (top - low) / 0.97, 0.8]); }
    if (look.lamps) { const b = parts.get("bumperF")!, box = new THREE.Box3().setFromObject(b); bolt("lamps-rally", "bumperF", [box.max.z - 0.10, 0, box.max.y + 0.03]); }
    if (look.wheel === "sport") { const s = parts.get("steering")!, at = new THREE.Box3().setFromObject(s).getCenter(new THREE.Vector3()); s.children[0].visible = false; bolt("wheel-sport", "steering", [at.z, at.x, at.y]); }
    if (look.seats === "bucket") { const s = parts.get("seats")!; s.children[0].visible = false; for (const p of mount.seats) bolt("seat-bucket", "seats", [p[0], p[1], p[2] + 0.01]); }
  }
  const plan = file.userData.wheels as WheelPlan;
  const wheels: THREE.Group[] = [];
  const pick = (name: string) => wheelFile.children.find((c) => c.name.replace("#", "") === `${name}${level}`)!;
  for (const [x, side] of [[plan.front, 1], [plan.front, -1], [plan.rear, 1], [plan.rear, -1]] as const) {
    const w = new THREE.Group();
    const spin = new THREE.Group();
    const tyre = dress(pick("tyre"));
    const metal = dress(pick(`rim-${rim}`));
    const fit = plan.rim / 0.165, wide = plan.width / 0.165;
    const tyreBox = new THREE.Group();
    tyreBox.add(tyre);
    tyreBox.scale.set(wide, plan.radius / 0.285, plan.radius / 0.285);
    const rimBox = new THREE.Group();
    rimBox.add(metal);
    rimBox.scale.set(wide, fit, fit);
    spin.add(tyreBox, rimBox);
    const brake = dress(pick(x > 0 ? "brake-disc" : "brake-drum"));
    w.add(spin, brake);
    w.userData.spin = spin;
    w.position.set(plan.track * side, plan.radius, x);
    if (side < 0) w.rotation.y = Math.PI;
    wheels.push(w);
    root.add(w);
  }
  const d = (file.userData.driver as number[]) ?? [-0.12, 0.35, 1.12];
  // The bodywork remembers where on the car it belongs, also when a door lies on the floor.
  root.updateMatrixWorld(true);
  root.traverse((o) => { if (o instanceof THREE.Mesh && o.material === paint) remember(o); });
  return { root, parts, wheels, eye: new THREE.Vector3(d[1], d[2], d[0]), paint, materials };
}

const at3 = new THREE.Vector3();
/** Gives a mesh its place on the car, once; copies of a car share the shape. */
function remember(mesh: THREE.Mesh) {
  const g = mesh.geometry;
  if (g.hasAttribute("rest")) return;
  const p = g.getAttribute("position"), at = new Float32Array(p.count * 3);
  for (let k = 0; k < p.count; k++) at3.fromBufferAttribute(p, k).applyMatrix4(mesh.matrixWorld).toArray(at, k * 3);
  g.setAttribute("rest", new THREE.BufferAttribute(at, 3));
}

/** Bends the bodywork where it was hit. The shape is this car's own from then on. */
export function dentCar(model: CarModel, dents: { x: number; y: number; z: number; nx: number; nz: number; r: number; d: number }[]) {
  const n = new THREE.Vector3(), inverse = new THREE.Matrix4(), turn = new THREE.Matrix3();
  for (const [name, holder] of model.parts) {
    if (["cabin", "seats", "steering", "engine", "cage"].includes(name)) continue;
    holder.traverse((o) => {
      if (!(o instanceof THREE.Mesh)) return;
      const first = (o.userData.whole ??= o.geometry) as THREE.BufferGeometry;
      if (!dents.length) { o.geometry = first; return; }
      remember(o.geometry === first ? o : Object.assign(new THREE.Mesh(first), { matrixWorld: o.matrixWorld }));
      const rest = first.getAttribute("rest"), pos = first.getAttribute("position"), nor = first.getAttribute("normal");
      let out: Float32Array | null = null, bent: Float32Array | null = null;
      // From the car back into the shape's own measure: only a size and a shift lie between them.
      const box = first.boundingBox ?? (first.computeBoundingBox(), first.boundingBox!), size = new THREE.Vector3(); box.getSize(size);
      within(o, (p) => p === model.root || p === null || !p.parent, inverse).invert(); turn.setFromMatrix4(inverse);
      for (let k = 0; k < pos.count; k++) {
        const x = rest.getX(k), y = rest.getY(k), z = rest.getZ(k); let dx = 0, dy = 0, dz = 0, tilt = 0;
        for (const d of dents) {
          const ax = x - d.x / 100, ay = (y - d.y / 100) * 1.25, az = z - d.z / 100, r = (d.r / 100) * (1 + 0.25 * Math.sin(x * 23 + z * 17 + y * 31)), q = (ax * ax + ay * ay + az * az) / (r * r);
          if (q >= 1) continue;
          const f = (1 - q) ** 2 * (d.d / 100) * (0.82 + 0.36 * Math.sin(x * 41 + y * 57 + z * 37));
          dx += d.nx * f; dz += d.nz * f; dy -= f * 0.12; tilt += f * Math.sin(x * 61 + z * 53 + y * 71) * 3;
        }
        if (!dx && !dz) continue;
        if (!out) { out = new Float32Array(pos.count * 3); bent = new Float32Array(pos.count * 3); for (let j = 0; j < pos.count; j++) { out.set([pos.getX(j), pos.getY(j), pos.getZ(j)], j * 3); bent.set([nor.getX(j), nor.getY(j), nor.getZ(j)], j * 3); } }
        n.set(dx, dy, dz).applyMatrix3(turn);
        out[k * 3] += n.x; out[k * 3 + 1] += n.y; out[k * 3 + 2] += n.z;
        n.set(nor.getX(k) + tilt, nor.getY(k) + tilt * 0.6, nor.getZ(k) - tilt).normalize().toArray(bent!, k * 3);
      }
      if (!out) { o.geometry = first; return; }
      if (o.geometry !== first) o.geometry.dispose();
      const g = new THREE.BufferGeometry();
      for (const [a, b] of Object.entries(first.attributes)) g.setAttribute(a, b);
      g.setIndex(first.index); g.setAttribute("position", new THREE.BufferAttribute(out, 3)); g.setAttribute("normal", new THREE.BufferAttribute(bent!, 3));
      o.geometry = g;
    });
  }
  model.reweld?.();
}
