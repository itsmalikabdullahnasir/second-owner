import { unpacked } from "./fetch.ts";
import * as THREE from "three";
import { HDRLoader } from "three/addons/loaders/HDRLoader.js";
import { SIZE } from "../../shared/world/layout.ts";
import type { Quality } from "../stage.ts";
import { loadLayers } from "./arrays.ts";
import { grassMesh } from "./grass.ts";
import { GroundView, NOISE_GLSL, type Weather } from "./ground.ts";
import { geometryOf, kitMaterial } from "./kit.ts";
import { signMaterial } from "./signs.ts";
import { MOORINGS, type Lamp } from "./town.ts";
import { treeMeshes } from "./trees.ts";
import { Walkers } from "./walkers.ts";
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
  clear: { file: "clear", sun: [0.55, 0.74, 0.38], colour: 0xffedd0, power: 7.6, ambient: 2.2, fog: 0.00042, fogColour: 0xa3b7c9, exposure: 1.32, turn: 1.25, warm: 0.6, background: 1 },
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
  weather: Weather = { wet: { value: 0 }, time: { value: 0 }, night: { value: 0 }, bounce: { value: 0 } };
  sun = new THREE.DirectionalLight(0xffffff, 3);
  ground!: GroundView;
  built!: Built;
  lamps: Lamp[] = [];
  private lights: THREE.PointLight[] = [];
  private fine: { mesh: THREE.Mesh; reach: number }[] = [];
  /** How much of its usual distance small things are drawn at. */
  far = 1;
  private turn = 0;
  private fleet: { mesh: THREE.InstancedMesh; list: typeof MOORINGS }[] = [];
  private beam = lightBeam();
  headlight = new THREE.SpotLight(0xffe6bd, 0, 130, 0.5, 0.7, 0.9);
  private sunAt = new THREE.Vector3(0, 1, 0);
  private trees!: ReturnType<typeof treeMeshes>;
  sky!: SkyPlan;
  walkers!: Walkers;

  static async load(quality: Quality): Promise<WorldView> {
    const v = new WorldView();
    const [b, gc, gs, wc, ws, leaves] = await Promise.all([buildWorld(), loadLayers("/tex/ground-colour.webp", true, quality.anisotropy), loadLayers("/tex/ground-shape.webp", false, quality.anisotropy), loadLayers("/tex/wall-colour.webp", true, quality.anisotropy), loadLayers("/tex/wall-shape.webp", false, quality.anisotropy), new THREE.TextureLoader().loadAsync("/tex/trees.webp")]);
    v.built = b;
    v.lamps = b.lamps;
    v.ground = new GroundView(b.data, gc, gs, v.weather, quality.reach);
    v.scene.add(v.ground.group);
    if (quality.grass) v.scene.add((v.grass = grassMesh(v.ground.uniforms, quality.grass, quality.level === "high" ? 38 : 26)));
    const walls = kitMaterial(wc, ws, v.weather);
    for (const k of b.kits) { const mesh = new THREE.Mesh(geometryOf(k), walls); mesh.castShadow = mesh.receiveShadow = true; v.scene.add(mesh); }
    const reachOf = { low: 55, medium: 95, high: 170 }[quality.level];
    for (const k of b.fine) { const mesh = new THREE.Mesh(geometryOf(k), walls); mesh.receiveShadow = true; v.fine.push({ mesh, reach: reachOf }); v.scene.add(mesh); }
    await document.fonts.load("40px 'League Gothic'").catch(() => []);
    { const mesh = new THREE.Mesh(geometryOf(b.sign), signMaterial(v.weather, quality.anisotropy)); mesh.receiveShadow = true; mesh.renderOrder = 1; v.scene.add(mesh); }
    b.boats.forEach((k, n) => { const list = MOORINGS.filter((m) => m[3] === n), mesh = new THREE.InstancedMesh(geometryOf(k), walls, list.length); mesh.receiveShadow = true; mesh.castShadow = quality.level !== "low"; v.fleet.push({ mesh, list }); v.scene.add(mesh); });
    v.rock(); for (const { mesh } of v.fleet) { mesh.computeBoundingSphere(); mesh.boundingSphere!.radius += 2; }
    v.scene.add(v.beam);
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
    v.walkers = new Walkers(b.land, b.town, { low: 26, medium: 54, high: 80 }[quality.level], quality.level !== "low"); v.scene.add(v.walkers.mesh);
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
    // What never moves need not be asked in every picture where it is.
    v.scene.updateMatrixWorld(true); const moves = new Set<THREE.Object3D>([v.sun, v.sun.target, v.headlight, v.headlight.target, v.beam, v.ground.group, ...(v.grass ? [v.grass] : []), ...v.lights]); for (const o of v.scene.children) if (!moves.has(o)) o.updateMatrixWorld = () => undefined;
    await v.setSky(SKIES.overcast);
    return v;
  }

  /** Boats at their moorings never lie quite still. */
  private rock() {
    const t = this.weather.time.value, m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), one = new THREE.Vector3(1, 1, 1), at = new THREE.Vector3();
    for (const { mesh, list } of this.fleet) { list.forEach(([x, z, turn], k) => mesh.setMatrixAt(k, m.compose(at.set(x, -0.45 + Math.sin(t * 0.9 + x) * 0.07, z), q.setFromEuler(e.set(Math.sin(t * 0.7 + z) * 0.018, turn, Math.sin(t * 1.1 + x * 2) * 0.04, "YXZ")), one))); mesh.instanceMatrix.needsUpdate = true; }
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
    this.sunAt.set(...p.sun).normalize().applyAxisAngle(new THREE.Vector3(0, 1, 0), p.turn);
    this.weather.bounce.value = Math.min(0.3, 0.1 + p.power * 0.03) * (p.file === "night" ? 0.1 : p.file === "dusk" ? 0.5 : 1);
  }

  /** `focus` is what the player looks at; shadows and lamps stay around it. */
  update(camera: THREE.Camera, focus: THREE.Vector3, dt: number) {
    this.weather.time.value += dt;
    this.ground.update(camera);
    this.grass?.userData.update(camera);
    this.trees.update(camera);
    // Where small things begin and end changes slowly: a few squares in each picture are enough.
    for (let n = Math.ceil(this.fine.length / 8); n > 0; n--) { const f = this.fine[(this.turn = (this.turn + 1) % this.fine.length)]; f.mesh.visible = f.mesh.geometry.boundingSphere!.center.distanceTo(camera.position) < f.mesh.geometry.boundingSphere!.radius + f.reach * this.far; }
    if (camera.position.z < -380 && (this.turn & 1)) this.rock();
    this.beam.visible = this.weather.night.value > 0.3; if (this.beam.visible) this.beam.rotation.y = this.weather.time.value * 0.6;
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

/** The beam of the lighthouse: two long cones that turn, only by night. */
function lightBeam(): THREE.Group {
  const g = new THREE.Group(), m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, vertexShader: "varying float far; void main() { far = uv.y; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1. ); }", fragmentShader: "varying float far; void main() { gl_FragColor = vec4( vec3( 1., .86, .58 ) * .22 * far * far, 1. ); }" });
  for (const e of [0, Math.PI]) { const c = new THREE.Mesh(new THREE.ConeGeometry(9, 170, 20, 1, true).translate(0, -85, 0).rotateX(-Math.PI / 2), m); c.rotation.y = e; g.add(c); }
  g.position.set(-219, 21.9, -728); g.visible = false; return g;
}
