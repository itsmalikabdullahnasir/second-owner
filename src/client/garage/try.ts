// A bench for the garage: garage.html?car=minnow&fly=x,y,z,tx,ty,tz&bay=0&raise=0
import * as THREE from "three";
import { buildCar } from "../car.ts";
import { contactPicture } from "../drive/carview.ts";
import { Pace, QUALITY, Stage, type Level } from "../stage.ts";
import { BAYS, Hall, PAINT_SPOT } from "./hall.ts";

const q = new URLSearchParams(location.search), get = (k: string, d: string) => q.get(k) ?? d, num = (k: string, d: number) => Number(q.get(k) ?? d);
const quality = { ...QUALITY[get("q", "high") as Level] }, stage = new Stage(document.querySelector("canvas#view")!, quality), start = performance.now();
const hall = await Hall.load(quality);
let car: Awaited<ReturnType<typeof buildCar>>, was = "";
const load = async () => {
  const key = ["car", "colour", "finish", "rim", "engine", "spoiler", "seats", "cage", "wheel", "pipe", "lamps", "turbo", "off"].map((k) => get(k, "")).join();
  if (key === was) return;
  was = key;
  if (car) hall.scene.remove(car.root);
  car = await buildCar(get("car", "minnow"), { colour: get("colour", "#a3271f"), finish: get("finish", "gloss") as never }, { rim: get("rim", "steel"), engine: get("engine", "") || undefined, turbo: get("turbo", "") === "1", spoiler: get("spoiler", "") || undefined, seats: get("seats", "") || undefined, cage: get("cage", "") === "1", wheel: get("wheel", "") || undefined, pipe: get("pipe", "") || undefined, lamps: get("lamps", "") === "1" }, num("level", 0));
  for (const n of get("off", "").split(",")) car.parts.get(n)?.removeFromParent();
  hall.scene.add(car.root);
};
await load();
const shade = new THREE.Mesh(new THREE.PlaneGeometry(2.55, 4.7).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: contactPicture(), blending: THREE.MultiplyBlending, premultipliedAlpha: true, transparent: true, depthWrite: false, toneMapped: false }));
hall.scene.add(shade);
const cam = new THREE.PerspectiveCamera(num("fov", 60), 1, 0.05, 300);
const set = () => {
  const [a, b, c, d, e, f] = get("fly", "4.4,1.7,4.6,0.6,0.7,-1.4").split(",").map(Number);
  if (get("near", "")) { const [r, u, h, t] = get("near", "").split(",").map(Number), p = BAYS[num("bay", 0)]; cam.position.set(p.x + Math.sin(u) * r, h, p.z + Math.cos(u) * r); cam.lookAt(p.x, t, p.z); } else { cam.position.set(a, b, c); cam.lookAt(d, e, f); }
  hall.show("lift", get("lift", "1") === "1"); cam.fov = num("fov", 60); cam.aspect = stage.width / stage.height; cam.updateProjectionMatrix();
  const spot = get("room", "work") === "paint" ? PAINT_SPOT : BAYS[num("bay", 0)];
  hall.setRoom(get("room", "work") as never);
  car.root.position.set(spot.x, num("raise", 0), spot.z); car.root.rotation.y = num("turn", 0);
  hall.raise(num("bay", 0), num("raise", 0)); shade.position.set(spot.x, 0.008, spot.z);
  stage.grade.uniforms.exposure.value = num("exp", 1.5); stage.grade.uniforms.warm.value = num("warm", 0.55);
};
set();
const pace = new Pace(stage, () => false), info = document.querySelector("#info")!;
let last = performance.now(), frames = 0;
const loop = (now: number) => {
  const ms = Math.max(0, now - last); last = now; pace.tick(ms); hall.update(ms / 1000); stage.render(hall.scene, cam);
  if (++frames === 4) { document.title = "ready"; (window as never as { loaded: number }).loaded = performance.now() - start; }
  const i = stage.renderer.info.render;
  if (frames % 20 === 0 && get("hud", "0") === "1") info.textContent = `${(1000 / pace.mean).toFixed(0)} fps  ${i.calls} calls  ${(i.triangles / 1000).toFixed(0)}k tris`;
  requestAnimationFrame(loop);
};
requestAnimationFrame(loop);
const go = async (o: Record<string, string>) => { for (const [k, v] of Object.entries(o)) q.set(k, v); await load(); set(); for (let n = 0; n < 4; n++) await new Promise((f) => requestAnimationFrame(f)); };
Object.assign(window, { hall, stage, go });
