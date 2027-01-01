import { unpacked } from "./fetch.ts";
import * as THREE from "three";
import { HDRLoader } from "three/addons/loaders/HDRLoader.js";
import { SIZE } from "../../shared/world/layout.ts";
import type { Quality } from "../stage.ts";
import { loadLayers } from "./arrays.ts";
import { grassMesh } from "./grass.ts";
import { GroundView, NOISE_GLSL, type Weather } from "./ground.ts";
import { kitMaterial } from "./kit.ts";
import type { Lamp } from "./town.ts";
import { treeMeshes } from "./trees.ts";
import type { Built } from "./world.worker.ts";

let built: Promise<Built> | null = null;
export const buildWorld = () =>
  (built ??= new Promise((done, fail) => {
    const w = new Worker(new URL("./world.worker.ts", import.meta.url), { type: "module" });
    w.onmessage = (e) => { done(e.data as Built); w.terminate(); };
    w.onerror = (e) => fail(new Error(e.message));
  }));

export interface SkyPlan { file: string; sun: [number, number, number]; colour: number; power: number; ambient: number; fog: number; fogColour: number; exposure: number; turn: number; warm: number; background: number; /** Nothing but haze behind the houses. */ flat?: boolean }
export const SKIES: Record<string, SkyPlan> = {
  clear: { file: "clear", sun: [0.55, 0.74, 0.38], colour: 0xfff0d8, power: 6.4, ambient: 2.1, fog: 0.00042, fogColour: 0xa3b7c9, exposure: 1.32, turn: 0, warm: 0.6, background: 1 },
  overcast: { file: "overcast", sun: [0.8, 0.5, 0.45], colour: 0xe6edf2, power: 1.1, ambient: 1.7, fog: 0.0008, fogColour: 0xaeb8bf, exposure: 1.3, turn: 0, warm: 0.25, background: 1 },
};

const hdr = new HDRLoader();
const skies = new Map<string, Promise<THREE.DataTexture>>();
/** Drawn skies are made once and used for the picture and for the light. */
const drawn = new Map<string, Promise<THREE.Texture>>();
const draw = (name: "night" | "dusk") => { if (!drawn.has(name)) drawn.set(name, import("./weather.ts").then((m) => m.paintSky(name))); return drawn.get(name)!; };
export const loadSky = (name: string): Promise<THREE.Texture> => {
  if (name === "night" || name === "dusk") return draw(name);
  if (!skies.has(name)) skies.set(name, unpacked(`/env/${name}.hdr`, (u) => hdr.loadAsync(u)).then((t) => { t.mapping = THREE.EquirectangularReflectionMapping; return t; }));
  return skies.get(name)!;
};

/** The visible sky: a sharp ordinary picture, stored as the square root of light / 4. */
const domes = new Map<string, Promise<THREE.Texture>>();
export const loadDome = (name: string): Promise<THREE.Texture> => {
  if (name === "night" || name === "dusk") return draw(name);
  if (!domes.has(name)) domes.set(name, new THREE.TextureLoader().loadAsync(`/env/${name}-sky.webp`).then((t) => { t.mapping = THREE.EquirectangularReflectionMapping; t.colorSpace = THREE.SRGBColorSpace; t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; return t; }));
  return domes.get(name)!;
};

export class WorldView {
  private grass: THREE.InstancedMesh | null = null;
  scene = new THREE.Scene();
  weather: Weather = { wet: { value: 0 }, time: { value: 0 }, night: { value: 0 } };
  sun = new THREE.DirectionalLight(0xffffff, 3);
  ground!: GroundView;
  built!: Built;
  lamps: Lamp[] = [];
  private lights: THREE.PointLight[] = [];
  headlight = new THREE.SpotLight(0xffe6bd, 0, 130, 0.5, 0.7, 0.9);
  private sunAt = new THREE.Vector3(0, 1, 0);
  private trees!: ReturnType<typeof treeMeshes>;
  sky!: SkyPlan;

  static async load(quality: Quality): Promise<WorldView> {
    const v = new WorldView();
    const [b, gc, gs, wc, ws, leaves] = await Promise.all([buildWorld(), loadLayers("/tex/ground-colour.webp", true, quality.anisotropy), loadLayers("/tex/ground-shape.webp", false, quality.anisotropy), loadLayers("/tex/wall-colour.webp", true, quality.anisotropy), loadLayers("/tex/wall-shape.webp", false, quality.anisotropy), new THREE.TextureLoader().loadAsync("/tex/trees.webp")]);
    v.built = b;
    v.lamps = b.lamps;
    v.ground = new GroundView(b.data, gc, gs, v.weather, quality.reach);
    v.scene.add(v.ground.group);
    if (quality.grass) v.scene.add((v.grass = grassMesh(v.ground.uniforms, quality.grass, quality.level === "high" ? 38 : 26)));
    const walls = kitMaterial(wc, ws, v.weather);
    for (const k of b.kits) {
      const g = new THREE.BufferGeometry();
      for (const [name, a, n] of [["position", k.pos, 3], ["normal", k.nor, 3], ["uv", k.uv, 2], ["color", k.col, 3], ["kit", k.data, 4]] as const) g.setAttribute(name, new THREE.BufferAttribute(a, n));
      g.setIndex(new THREE.BufferAttribute(k.index, 1));
      const mesh = new THREE.Mesh(g, walls);
      mesh.castShadow = mesh.receiveShadow = true;
      v.scene.add(mesh);
    }
    const mg = new THREE.BufferGeometry();
    mg.setAttribute("position", new THREE.BufferAttribute(b.marks.pos, 3));
    mg.setAttribute("normal", new THREE.BufferAttribute(b.marks.nor, 3));
    mg.setIndex(new THREE.BufferAttribute(b.marks.index, 1));
    const paint = new THREE.MeshStandardMaterial({ color: 0xb9b6a8, roughness: 0.75, transparent: true, opacity: 0.72, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
    const lines = new THREE.Mesh(mg, paint);
    lines.receiveShadow = true;
    v.scene.add(lines);
    leaves.colorSpace = THREE.SRGBColorSpace;
    leaves.anisotropy = quality.anisotropy;
    v.trees = treeMeshes(b.town.trees, leaves);
    v.scene.add(v.trees.group);
    v.scene.add(sea(v.weather));
    v.sun.castShadow = true;
    v.sun.shadow.mapSize.setScalar(quality.shadow);
    v.sun.shadow.bias = -0.0004;
    v.sun.shadow.normalBias = 0.05;
    v.sun.shadow.radius = 2.5;
    const reach = 34;
    Object.assign(v.sun.shadow.camera, { left: -reach, right: reach, top: reach, bottom: -reach, near: 1, far: 220 });
    v.scene.add(v.sun, v.sun.target, v.headlight, v.headlight.target);
    for (let k = 0; k < (quality.level === "low" ? 0 : 4); k++) {
      const l = new THREE.PointLight(0xffb765, 0, 17, 1.6);
      v.lights.push(l);
      v.scene.add(l);
    }
    await v.setSky(SKIES.overcast);
    return v;
  }

  async setSky(p: SkyPlan) {
    this.sky = p;
    const [t, picture] = await Promise.all([loadSky(p.file), loadDome(p.file)]);
    this.scene.environment = t;
    this.scene.background = p.flat ? new THREE.Color(p.fogColour) : picture;
    this.scene.environmentRotation.y = this.scene.backgroundRotation.y = p.turn;
    this.scene.environmentIntensity = p.ambient;
    this.scene.backgroundIntensity = p.background * 4;
    this.scene.fog = new THREE.FogExp2(p.fogColour, p.fog);
    this.sun.color.set(p.colour);
    this.sun.intensity = p.power;
    this.sunAt.set(...p.sun).normalize();
  }

  /** `focus` is what the player looks at; shadows and lamps stay around it. */
  update(camera: THREE.Camera, focus: THREE.Vector3, dt: number) {
    this.weather.time.value += dt;
    this.ground.update(camera);
    this.grass?.userData.update(camera);
    this.trees.update(camera);
    // Move the shadow in whole texels, so that its edges do not crawl.
    const texel = 68 / this.sun.shadow.mapSize.x;
    const ahead = new THREE.Vector3();
    camera.getWorldDirection(ahead).setY(0).normalize().multiplyScalar(16);
    const at = ahead.add(focus);
    at.set(Math.round(at.x / texel) * texel, Math.round(at.y / texel) * texel, Math.round(at.z / texel) * texel);
    this.sun.target.position.copy(at);
    this.sun.position.copy(at).addScaledVector(this.sunAt, 110);
    const night = this.weather.night.value;
    if (this.lights.length && night > 0.05) {
      const close = this.lamps.map((l) => ({ l, d: (l.x - focus.x) ** 2 + (l.z - focus.z) ** 2 })).sort((a, b) => a.d - b.d);
      this.lights.forEach((light, k) => { const c = close[k]; light.position.set(c.l.x, c.l.y, c.l.z); light.intensity = 90 * night * Math.max(0, 1 - Math.sqrt(c.d) / 75); });
    }
    // The weather is settled before a trip starts, so a lamp that is off by day costs nothing at all.
    for (const l of this.lights) l.visible = night > 0.05;
  }
}

function sea(weather: Weather): THREE.Mesh {
  const g = new THREE.PlaneGeometry(9000, 9000, 1, 1).rotateX(-Math.PI / 2);
  const m = new THREE.MeshStandardMaterial({ color: 0x1b2f35, roughness: 0.12, metalness: 0 });
  m.onBeforeCompile = (s) => {
    s.uniforms.time = weather.time;
    s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vSea;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvSea = position;");
    s.fragmentShader = s.fragmentShader.replace("#include <common>", `#include <common>\nvarying vec3 vSea; uniform float time; ${NOISE_GLSL}
      vec2 swell( vec2 p ) { float e = .35, a = soft( p + time * .5 ) + soft( p * 2.3 - time * .7 ) * .5; float b = soft( p + vec2( e, 0. ) + time * .5 ) + soft( ( p + vec2( e, 0. ) ) * 2.3 - time * .7 ) * .5, c = soft( p + vec2( 0., e ) + time * .5 ) + soft( ( p + vec2( 0., e ) ) * 2.3 - time * .7 ) * .5; return vec2( a - b, a - c ); }`)
      .replace("#include <normal_fragment_maps>", `float away = length( vViewPosition ); vec2 w = swell( vSea.xz * .5 ) * .26 + swell( vSea.xz * .07 ) * .22; w *= 1. - smoothstep( 60., 900., away ) * .75; normal = normalize( ( viewMatrix * vec4( normalize( vec3( w.x, 1., w.y ) ), 0. ) ).xyz );`);
  };
  const mesh = new THREE.Mesh(g, m);
  mesh.position.set(0, -0.55, -SIZE / 2);
  return mesh;
}
