import { unpacked } from "../scene/fetch.ts";
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js";
import { loadDome, loadSky } from "../scene/world.ts";
import type { Quality } from "../stage.ts";

export type Room = "work" | "paint";
/** Metres in front of the eye that are kept free; 0 shows everything. */
export const CLEAR = { value: 0 };
/** Where the lifts stand: the middle of each bay. */
export const BAYS = [{ x: 2.0, z: 0.3 }, { x: -2.9, z: 0.3 }] as const;
export const PAINT_SPOT = { x: -9.6, z: 0.4 };
export const SHOW_SPOTS = [{ x: 8.6, z: 2.6, turn: 0.5 }, { x: 8.6, z: 0.0, turn: 0.5 }] as const;

/** The garage as a place: baked light, things that move, things that grow. */
export class Hall {
  scene = new THREE.Scene();
  groups = new Map<string, THREE.Object3D>();
  glass: THREE.Mesh[] = [];
  sun = new THREE.DirectionalLight(0xffd9ae, 2.2);
  private env = new Map<Room, THREE.Texture>();
  private tubes: THREE.MeshStandardMaterial[] = [];
  private drops!: THREE.Points;
  private puddle!: THREE.Mesh;
  private motes!: THREE.Points;
  private time = 0;

  static async load(quality: Quality): Promise<Hall> {
    const h = new Hall(), t = new THREE.TextureLoader();
    const [file, light, work, paint, dome, sea] = await Promise.all([unpacked("/garage/hall.glb", (u) => new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(u)), t.loadAsync("/garage/light.webp"), loadSky("garage"), loadSky("paintroom"), loadDome("clear"), t.loadAsync("/garage/view.webp")]);
    h.env.set("work", work).set("paint", paint);
    light.colorSpace = THREE.SRGBColorSpace;
    light.flipY = false;
    light.channel = 1;
    light.anisotropy = 4;
    const done = new Map<THREE.Material, THREE.Material>();
    file.scene.traverse((o) => {
      if (!(o instanceof THREE.Mesh)) return;
      const old = o.material as THREE.MeshStandardMaterial, baked = o.geometry.hasAttribute("uv1");
      const key = old;
      if (!done.has(key)) {
        const emit = (old.userData.emit as number) ?? 0;
        if (old.map) { old.map.anisotropy = quality.anisotropy; old.map.wrapS = old.map.wrapT = THREE.RepeatWrapping; }
        // Dull walls take all their light from the baked picture. They need no reflections, and that saves a lot of work.
        const dull = baked && old.name !== "floor" && !emit && old.roughness > 0.45 && old.metalness < 0.35;
        const m = dull ? (new THREE.MeshLambertMaterial({ name: old.name, map: old.map, color: old.color }) as unknown as THREE.MeshStandardMaterial) : new THREE.MeshStandardMaterial({ name: old.name, map: old.map, color: old.color, roughness: old.name === "floor" ? 0.42 : old.roughness, metalness: old.metalness, side: THREE.FrontSide });
        if (baked) { m.lightMap = light; m.lightMapIntensity = 6 * Math.PI; }
        if (emit) { m.emissive.copy(old.color); m.emissiveIntensity = emit > 40 ? 9 : 4.5; m.color.set(0); this_tubes.push(m); }
        m.envMapIntensity = 0.85;
        // The baked light already holds the light of the surroundings: take only the shine from them.
        // While somebody works on a car, whatever stands between the eye and the car steps aside.
        m.onBeforeCompile = (s) => {
          s.uniforms.clear = CLEAR;
          s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nvarying float vHigh;").replace("#include <project_vertex>", "#include <project_vertex>\nvHigh = ( modelMatrix * vec4( transformed, 1. ) ).y;");
          s.fragmentShader = s.fragmentShader.replace("#include <common>", "#include <common>\nvarying float vHigh; uniform float clear;").replace("#include <clipping_planes_fragment>", `#include <clipping_planes_fragment>
          if ( clear > 0. && vHigh > .012 && vViewPosition.z < clear ) { vec2 q = abs( vViewPosition.xy ) / vViewPosition.z; float open = ( 1. - smoothstep( .42, .60, q.x ) ) * ( 1. - smoothstep( clear - .4, clear, vViewPosition.z ) ); open = max( open, 1. - smoothstep( .9, 1.3, length( vViewPosition ) ) );
            if ( fract( 52.9829189 * fract( dot( gl_FragCoord.xy, vec2( .06711056, .00583715 ) ) ) ) < open ) discard; }`);
          if (baked) s.fragmentShader = s.fragmentShader.replace("#include <lights_fragment_maps>", THREE.ShaderChunk.lights_fragment_maps.replace("iblIrradiance += getIBLIrradiance( geometryNormal );", ""));
        };
        m.customProgramCacheKey = () => `hall${baked}`;
        done.set(key, m);
      }
      o.material = done.get(key)!;
      o.receiveShadow = !baked;
    });
    h.tubes = this_tubes.splice(0);
    for (const n of [...file.scene.children]) { h.groups.set(n.name, n); h.scene.add(n); }
    h.scene.environment = work;
    h.scene.background = dome;
    h.scene.backgroundIntensity = 5.5;
    h.scene.backgroundRotation.y = 2.2;
    h.addGlass();
    h.addView(sea);
    h.addLeak();
    h.addMotes();
    h.sun.position.set(6.4, 7.8, 12.5);
    h.sun.target.position.set(1.6, 0, 0.6);
    h.sun.castShadow = true;
    h.sun.shadow.mapSize.setScalar(Math.min(2048, quality.shadow));
    Object.assign(h.sun.shadow.camera, { left: -4, right: 4, top: 4, bottom: -4, near: 2, far: 28 });
    h.sun.shadow.bias = -0.0004;
    h.sun.shadow.normalBias = 0.02;
    h.sun.shadow.radius = 5;
    h.scene.add(h.sun, h.sun.target);
    return h;
  }

  /** What one sees through the gates: a photograph of our own harbour, as large as it looks from the middle of the hall. */
  private addView(sea: THREE.Texture) {
    sea.colorSpace = THREE.SRGBColorSpace; const d = 46, w = d * 3.2, h = d * 1.1 * ((sea.image as HTMLImageElement).height / 704);
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h).rotateY(Math.PI), new THREE.MeshBasicMaterial({ map: sea, transparent: true, depthWrite: false, fog: false, color: new THREE.Color().setScalar(2.7) }));
    m.position.set(1.5, h / 2 - 0.1, d); m.renderOrder = -1; this.scene.add(m);
    // The yard in front of the gates is the same concrete as the quay in the photograph.
    const yard = this.groups.get("outside"), stone = this.scene.getObjectByName("hall"); let map: THREE.Texture | null = null; stone?.traverse((o) => { const f = o instanceof THREE.Mesh ? (o.material as THREE.MeshStandardMaterial) : null; if (f?.name === "floor") map = f.map; });
    yard?.traverse((o) => { if (o instanceof THREE.Mesh) o.material = new THREE.MeshBasicMaterial({ map, color: new THREE.Color(0xfff6ea).multiplyScalar(map ? 4.6 : 1.5) }); });
    // The lamp one holds over the work.
    this.torch.penumbra = 1; this.torch.angle = 0.62; this.torch.decay = 1.2; this.scene.add(this.torch, this.torch.target);
  }
  torch = new THREE.SpotLight(0xffe9cc, 0, 14);

  private addGlass() {
    const m = new THREE.MeshPhysicalMaterial({ color: 0xcfe0dc, transparent: true, opacity: 0.1, roughness: 0.05, metalness: 0, envMapIntensity: 1.5, depthWrite: false, side: THREE.DoubleSide });
    const pane = (w: number, h: number, x: number, y: number, z: number, side = false) => {
      const g = new THREE.Mesh(new THREE.PlaneGeometry(w, h), m);
      g.position.set(x, y, z);
      if (side) g.rotation.y = Math.PI / 2;
      g.renderOrder = 4;
      this.glass.push(g);
      this.scene.add(g);
    };
    pane(5.8, 2.65, 8.5, 1.875, 6.1); pane(3.4, 1.5, -7, 1.95, 2.7, true); pane(4.4, 2.05, 5.2, 1.975, -0.4, true);
  }

  private addLeak() {
    const g = new THREE.BufferGeometry(), n = 14, p = new Float32Array(n * 3);
    g.setAttribute("position", new THREE.BufferAttribute(p, 3));
    this.drops = new THREE.Points(g, new THREE.PointsMaterial({ color: 0xcfe4ee, size: 0.035, transparent: true, opacity: 0.85 }));
    this.drops.frustumCulled = false;
    const c = document.createElement("canvas");
    c.width = c.height = 128;
    const x = c.getContext("2d")!, grad = x.createRadialGradient(64, 64, 6, 64, 64, 62);
    grad.addColorStop(0, "rgba(10,14,16,.75)"); grad.addColorStop(0.7, "rgba(10,14,16,.6)"); grad.addColorStop(1, "rgba(10,14,16,0)");
    x.fillStyle = grad; x.beginPath(); x.ellipse(64, 64, 62, 50, 0.4, 0, 7); x.fill();
    this.puddle = new THREE.Mesh(new THREE.PlaneGeometry(1.9, 1.6).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: new THREE.CanvasTexture(c), transparent: true, roughness: 0.03, metalness: 0, envMapIntensity: 1.6, depthWrite: false }));
    this.puddle.position.set(-0.9, 0.006, 1.6);
    this.scene.add(this.drops, this.puddle);
  }

  /** Dust that floats in the sunlight. */
  private addMotes() {
    const n = 170, p = new Float32Array(n * 3);
    for (let k = 0; k < n; k++) p.set([-1.5 + Math.random() * 5, Math.random() * 3.4, -2 + Math.random() * 7.6], k * 3);
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(p, 3));
    this.motes = new THREE.Points(g, new THREE.PointsMaterial({ color: 0xffdcae, size: 0.012, transparent: true, opacity: 0.4, depthWrite: false, blending: THREE.AdditiveBlending }));
    this.motes.frustumCulled = false;
    this.scene.add(this.motes);
  }

  set leaking(v: boolean) { this.drops.visible = this.puddle.visible = v; const b = this.groups.get("leak"); if (b) b.visible = v; }
  setRoom(r: Room) { this.scene.environment = this.env.get(r)!; }
  show(name: string, on: boolean) { for (const [k, o] of this.groups) if (k.startsWith(name)) o.visible = on; }

  /** Height of the arms of a lift; the car on it stands on them. */
  raise(bay: number, y: number) { const a = this.groups.get(`lift${bay + 1}arms`); if (a) a.position.y = y; }

  update(dt: number) {
    this.time += dt;
    if (this.drops.visible) {
      const p = this.drops.geometry.getAttribute("position") as THREE.BufferAttribute;
      for (let k = 0; k < p.count; k++) {
        const t = (this.time * 0.75 + k / p.count * 3.1) % 1.55, y = 5.4 - 4.9 * t * t;
        if (y > 0.36) p.setXYZ(k, -0.9 + Math.sin(k * 9.1) * 0.05, y, 1.6 + Math.cos(k * 5.3) * 0.05);
        else { const s = Math.min(0.35, t - 1.0), a = k * 2.4; p.setXYZ(k, -0.9 + Math.cos(a) * s * 0.5, 0.36 + s * 1.2 - s * s * 5, 1.6 + Math.sin(a) * s * 0.5); }
      }
      p.needsUpdate = true;
    }
    const m = this.motes.geometry.getAttribute("position") as THREE.BufferAttribute;
    for (let k = 0; k < m.count; k++) m.setXYZ(k, m.getX(k) + Math.sin(this.time * 0.3 + k) * dt * 0.03, (m.getY(k) + dt * (0.012 + 0.02 * Math.sin(k * 7))) % 3.4, m.getZ(k) + Math.cos(this.time * 0.23 + k * 1.7) * dt * 0.03);
    m.needsUpdate = true;
    // One tube never got its new starter.
    const bad = this.tubes[0];
    if (bad && !bad.name.startsWith("bulb")) bad.emissiveIntensity = 4.5 * (Math.sin(this.time * 1.3) > 0.985 ? (Math.random() < 0.5 ? 0.3 : 1) : 1);
  }
}
const this_tubes: THREE.MeshStandardMaterial[] = [];
