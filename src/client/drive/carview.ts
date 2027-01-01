import * as THREE from "three";
import type { SimCar } from "../../shared/sim.ts";
import { staticSqueeze } from "../../shared/vehicle.ts";
import type { CarModel } from "../car.ts";
import type { SkinView } from "../garage/skin.ts";

let shade: THREE.Texture | null = null;
/** Soft shadow of a car seen from above: dark under the floor, darker at the tyres. */
export function contactPicture(): THREE.Texture {
  if (shade) return shade;
  const c = document.createElement("canvas");
  c.width = 128; c.height = 256;
  const g = c.getContext("2d")!;
  g.fillStyle = "#fff"; g.fillRect(0, 0, 128, 256);
  g.filter = "blur(9px)";
  g.fillStyle = "rgba(0,0,0,.93)"; g.beginPath(); g.roundRect(26, 30, 76, 196, 16); g.fill();
  g.filter = "blur(4px)";
  g.fillStyle = "rgba(0,0,0,.8)";
  for (const [x, y] of [[24, 56], [92, 56], [24, 176], [92, 176]]) g.fillRect(x, y, 13, 27);
  shade = new THREE.CanvasTexture(c);
  return shade;
}

let glow: THREE.Texture | null = null;
const beamPicture = () => {
  if (glow) return glow;
  const c = document.createElement("canvas"); c.width = 128; c.height = 256; const g = c.getContext("2d")!; g.fillStyle = "#000"; g.fillRect(0, 0, 128, 256); g.globalCompositeOperation = "lighter"; g.filter = "blur(7px)";
  for (const x of [42, 86]) { const r = g.createRadialGradient(x, 250, 4, x + (x - 64) * 0.3, 170, 170); r.addColorStop(0, "#8f7d55"); r.addColorStop(0.5, "#4a3f28"); r.addColorStop(1, "#000"); g.fillStyle = r; g.beginPath(); g.moveTo(x - 6, 256); g.lineTo(x + 6, 256); g.lineTo(x + 40, 20); g.lineTo(x - 40, 20); g.fill(); }
  glow = new THREE.CanvasTexture(c); glow.colorSpace = THREE.SRGBColorSpace; return glow;
};

export class CarView {
  model: CarModel;
  sim: SimCar;
  contact: THREE.Mesh;
  position = new THREE.Vector3();
  rotation = new THREE.Quaternion();
  private from = new THREE.Quaternion();
  private mid: number;
  private rest: [number, number];
  lights = 0;
  /** What is left of the headlamps after the walls. */
  lampsLeft = 1;
  skin: SkinView | null = null;
  private beam: THREE.Mesh | null = null;

  constructor(sim: SimCar, model: CarModel, scene: THREE.Scene) {
    this.sim = sim;
    this.model = model;
    const s = sim.car.spec;
    this.mid = (s.a - s.b) / 2;
    this.rest = [staticSqueeze(s, 0), staticSqueeze(s, 1)];
    const [hx, , hz] = sim.sheet.hull;
    this.contact = new THREE.Mesh(new THREE.PlaneGeometry(hx * 2 * 1.68, hz * 2 * 1.31).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: contactPicture(), blending: THREE.MultiplyBlending, premultipliedAlpha: true, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -6, fog: false, toneMapped: false }));
    this.contact.renderOrder = 1;
    scene.add(model.root, this.contact);
  }

  update(blend: number, ground: (x: number, z: number) => { y: number; nx: number; ny: number; nz: number }) {
    const { body, past, car } = this.sim, root = this.model.root;
    this.position.fromArray(past.position).lerp(V.fromArray(body.position), blend);
    this.rotation.copy(this.from.fromArray(past.rotation)).slerp(Q.fromArray(body.rotation), blend);
    root.quaternion.copy(this.rotation);
    root.position.copy(V.set(0, -car.spec.cg, this.mid).applyQuaternion(this.rotation).add(this.position));
    car.wheels.forEach((w, i) => {
      const g = this.model.wheels[i], right = i % 2 === 1;
      g.position.y = car.spec.radius + Math.max(-0.12, Math.min(0.14, w.squeeze - this.rest[i < 2 ? 0 : 1]));
      g.rotation.y = w.steer + (right ? Math.PI : 0);
      (g.userData.spin as THREE.Group).rotation.x = right ? -w.angle : w.angle;
    });
    this.model.roll?.();
    const p = root.position, at = ground(p.x, p.z), up = N.set(at.nx, at.ny, at.nz);
    const lift = Math.max(0, p.y - at.y);
    this.contact.position.set(p.x, at.y + 0.015, p.z);
    Q.setFromUnitVectors(Y, up);
    const h = Math.atan2(2 * (this.rotation.x * this.rotation.z + this.rotation.y * this.rotation.w), 1 - 2 * (this.rotation.x ** 2 + this.rotation.y ** 2));
    this.contact.quaternion.copy(Q).multiply(this.from.setFromAxisAngle(Y, h));
    this.contact.visible = lift < 0.8 && N.set(0, 1, 0).applyQuaternion(this.rotation).y > 0.6;
    const red = this.model.materials.lensRed as THREE.MeshPhysicalMaterial, clear = this.model.materials.reflector as THREE.MeshStandardMaterial;
    const braking = this.sim.input.brake > 0.05 && car.gear > 0 ? 1 : 0;
    if (red?.emissive) { red.emissive.set(0xff1a08); red.emissiveIntensity = braking * 2.6 + this.lights * 0.5; }
    if (clear?.emissive) { clear.emissive.set(0xfff0d0); clear.emissiveIntensity = this.lights * 9 * this.lampsLeft; }
  }

  /** Light on the road in front. */
  beamOn(v: number) {
    if (v <= 0.02) { if (this.beam) this.beam.visible = false; return; }
    if (!this.beam) {
      const hz = this.sim.sheet.hull[2];
      this.beam = new THREE.Mesh(new THREE.PlaneGeometry(9, 17).rotateX(-Math.PI / 2).rotateY(Math.PI).translate(0, 0.02, hz + 8.3), new THREE.MeshBasicMaterial({ map: beamPicture(), blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -8, polygonOffsetUnits: -8, fog: false }));
      this.beam.renderOrder = 2; this.contact.add(this.beam);
    }
    this.beam.visible = true; (this.beam.material as THREE.MeshBasicMaterial).color.setScalar(v * this.lampsLeft);
  }

  dispose(scene: THREE.Scene) {
    scene.remove(this.model.root, this.contact);
    this.skin?.dispose(); this.model.scrap?.(); this.beam?.geometry.dispose();
    this.contact.geometry.dispose();
  }
}
const V = new THREE.Vector3(), N = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0), Q = new THREE.Quaternion();
