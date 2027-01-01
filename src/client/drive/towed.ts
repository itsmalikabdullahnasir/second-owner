import * as THREE from "three";
import { BODIES, type BodyId } from "../../shared/bodies.ts";
import { heightAt, type Land } from "../../shared/world/land.ts";
import { buildCar, type CarModel } from "../car.ts";
import { contactPicture, type CarView } from "./carview.ts";

/** A broken car on a rope. It follows like a trailer: the front is pulled, the rest comes after. */
export class Towed {
  root = new THREE.Group(); private at = new THREE.Vector3(); private heading = 0; private rope: THREE.Mesh; private shade: THREE.Mesh; private long: number; model: CarModel; private front: number; private land: Land;
  private constructor(model: CarModel, body: BodyId, land: Land, scene: THREE.Scene, private behind: CarView) {
    this.model = model; this.land = land; const [hx, , hz] = BODIES[body].hull; this.front = hz; this.long = hz * 0.8;
    this.rope = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 1, 6).rotateX(Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0xc9b98c, roughness: 0.9 }));
    this.shade = new THREE.Mesh(new THREE.PlaneGeometry(hx * 3.36, hz * 2.62).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: contactPicture(), blending: THREE.MultiplyBlending, premultipliedAlpha: true, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -6, fog: false }));
    this.root.add(model.root, this.rope, this.shade); scene.add(this.root); this.snap();
  }
  static async make(body: BodyId, land: Land, scene: THREE.Scene, behind: CarView) { return new Towed(await buildCar(body, { colour: "#8c9488", finish: "matt" }, { rim: "steel" }, 1), body, land, scene, behind); }
  private hook() { const r = this.behind.model.root, z = -this.behind.sim.sheet.hull[2] - 0.02; return new THREE.Vector3(0, 0.45, z).applyQuaternion(r.quaternion).add(r.position); }
  snap() { const h = this.hook(), q = this.behind.rotation; this.heading = Math.atan2(2 * (q.x * q.z + q.y * q.w), 1 - 2 * (q.x ** 2 + q.y ** 2)); this.at.set(h.x - Math.sin(this.heading) * (1.7 + this.long), 0, h.z - Math.cos(this.heading) * (1.7 + this.long)); this.update(); }
  update() {
    const h = this.hook(), rope = 1.7, d = rope + this.long, dx = h.x - this.at.x, dz = h.z - this.at.z, l = Math.hypot(dx, dz); if (l > 30) { this.snap(); return; }
    // A tight rope pulls. When the truck rolls back, its bumper pushes, and nobody drives through the broken car.
    const near = this.long + 0.55, off = l > d ? l - d : l < near ? l - near : 0;
    if (off && l > 0.01) { this.at.x += (dx / l) * off; this.at.z += (dz / l) * off; const w = Math.atan2(dx, dz); this.heading += Math.atan2(Math.sin(w - this.heading), Math.cos(w - this.heading)) * Math.min(1, Math.abs(off) * 1.2); }
    const s = Math.sin(this.heading), c = Math.cos(this.heading), y = (a: number) => heightAt(this.land, this.at.x + s * a, this.at.z + c * a), f = y(1.3), b = y(-1.3), r = this.model.root; const moved = r.position.distanceTo(new THREE.Vector3(this.at.x, (f + b) / 2, this.at.z));
    r.position.set(this.at.x, (f + b) / 2, this.at.z); r.rotation.set(-Math.atan2(f - b, 2.6), this.heading, 0, "YXZ"); this.shade.position.copy(r.position); this.shade.position.y += 0.015; this.shade.rotation.copy(r.rotation);
    for (const [i, w] of this.model.wheels.entries()) (w.userData.spin as THREE.Group).rotation.x += ((i % 2 ? -1 : 1) * Math.min(2, moved)) / 0.3;
    const nose = new THREE.Vector3(0, 0.4, this.front).applyEuler(r.rotation).add(r.position), len = nose.distanceTo(h); this.rope.position.copy(nose).lerp(h, 0.5); this.rope.scale.z = len; this.rope.lookAt(h);
  }
  dispose(scene: THREE.Scene) { scene.remove(this.root); }
}
