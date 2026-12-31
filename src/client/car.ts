import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js";
import { carMaterials } from "./materials.ts";
import { carPaint, type Coat } from "./paint.ts";

const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
const files = new Map<string, Promise<THREE.Group>>();
export const loadModel = (name: string) => {
  if (!files.has(name)) files.set(name, loader.loadAsync(`/cars/${name}.glb`).then((g) => g.scene as THREE.Group));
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

/** Puts a car together from its parts. Level 0 is for the garage and the player, higher ones for the distance. */
export async function buildCar(body: string, coat: Coat, fitted: Look | string = "steel", level = 0): Promise<CarModel> {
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
    if (Number(l) !== level) continue;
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
  return { root, parts, wheels, eye: new THREE.Vector3(d[1], d[2], d[0]), paint, materials };
}
