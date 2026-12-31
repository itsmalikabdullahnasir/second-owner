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

interface WheelPlan { front: number; rear: number; track: number; radius: number; rim: number; width: number }

/** Puts a car together from its parts. Level 0 is for the garage and the player, higher ones for the distance. */
export async function buildCar(body: string, coat: Coat, rim = "steel", level = 0): Promise<CarModel> {
  const [file, wheelFile] = await Promise.all([loadModel(body), loadModel("wheels")]);
  const materials = carMaterials();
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
