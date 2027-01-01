// A page for looking at one car in a given light. Used to judge and improve the look.
import * as THREE from "three";
import { HDRLoader } from "three/addons/loaders/HDRLoader.js";
import { buildCar } from "./car.ts";

const q = new URLSearchParams(location.search);
const get = (k: string, d: string) => q.get(k) ?? d;
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(1);
renderer.setSize(innerWidth, innerHeight);
renderer.toneMapping = get("tone", "aces") === "agx" ? THREE.AgXToneMapping : THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = Number(get("exposure", "1"));
renderer.shadowMap.enabled = true;
document.body.append(renderer.domElement);
const scene = new THREE.Scene();
const env = await new HDRLoader().loadAsync(`/env/${get("env", "garage")}.hdr`);
env.mapping = THREE.EquirectangularReflectionMapping;
scene.environment = env;
scene.background = env;
scene.backgroundBlurriness = Number(get("blur", "0"));
scene.environmentRotation.y = scene.backgroundRotation.y = Number(get("turn", "0"));
const sun = new THREE.DirectionalLight(0xfff2e0, Number(get("sun", "1.5")));
sun.position.set(3, 6, 2);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.radius = 6;
Object.assign(sun.shadow.camera, { left: -4, right: 4, top: 4, bottom: -4 });
sun.shadow.bias = -0.0005;
sun.shadow.normalBias = 0.02;
scene.add(sun);
const floor = new THREE.Mesh(new THREE.CircleGeometry(12, 64).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x5a5a58, roughness: 0.7 }));
floor.receiveShadow = true;
scene.add(floor);
const fit = { rim: get("rim", "steel"), rimColour: q.has("rimc") ? `#${get("rimc", "")}` : undefined, spoiler: q.get("wing") ?? undefined, lamps: q.has("lamps") };
const car = await buildCar(get("car", "minnow"), { colour: `#${get("colour", "9c1f1a")}`, finish: get("finish", "gloss") as "gloss" }, fit, Number(get("level", "0")));
scene.add(car.root);
for (const n of get("off", "").split(",").filter(Boolean)) car.parts.get(n)!.visible = false;
if (get("wire", "")) car.root.traverse((o) => { if (o instanceof THREE.Mesh) (o.material as THREE.MeshStandardMaterial).wireframe = true; });
const views: Record<string, [number, number, number, number, number, number, number]> = {
  front34: [3.1, 1.25, 3.9, 0, 0.62, 0.1, 32], rear34: [-3.0, 1.45, -3.9, 0, 0.62, -0.1, 32], side: [6.5, 0.9, 0, 0, 0.66, 0, 32], front: [0, 0.9, 6, 0, 0.65, 0, 26], rear: [0, 0.95, -6, 0, 0.65, 0, 26],
  top: [0.01, 7.5, 0, 0, 0, 0, 32], close: [1.5, 0.95, 2.6, 0.55, 0.6, 1.4, 34], wheel: [1.9, 0.45, 1.9, 0.72, 0.3, 1.15, 30], low: [2.6, 0.45, 3.6, 0, 0.6, 0.2, 34], cabin: [0.34, 1.13, -0.2, 0.3, 1.0, 1, 75], door: [2.2, 1.35, 0.9, 0.3, 0.7, 0, 40],
};
const v = views[get("view", "front34")];
const camera = new THREE.PerspectiveCamera(v[6], innerWidth / innerHeight, 0.03, 200);
camera.position.set(v[0], v[1], v[2]);
camera.lookAt(v[3], v[4], v[5]);
renderer.render(scene, camera);
await new Promise((r) => setTimeout(r, 100));
renderer.render(scene, camera);
document.title = `ready ${renderer.info.render.triangles} ${renderer.info.render.calls}`;
