import * as THREE from "three";
import type { CarView } from "./carview.ts";

export const VIEWS = ["chase", "bonnet", "cockpit"] as const;
export type View = (typeof VIEWS)[number];

/** The camera behind the car leans into the direction of travel and gives way to walls. */
export class DriveCamera {
  camera = new THREE.PerspectiveCamera(60, 1, 0.08, 4000);
  view: View = "chase";
  shake = 1;
  private yaw = NaN;
  private height = 0;
  private jolt = 0;
  private far = 1;
  private time = 0;
  back = false;
  /** Metres of something that hangs behind the car. */
  tail = 0;

  hit(power: number) { this.jolt = Math.min(1, this.jolt + power * 0.18); }
  snap() { this.yaw = NaN; }
  next() { this.view = VIEWS[(VIEWS.indexOf(this.view) + 1) % VIEWS.length]; this.snap(); }

  update(v: CarView, dt: number, clear: (from: THREE.Vector3, dir: THREE.Vector3, far: number) => number, groundY: (x: number, z: number) => number) {
    const c = this.camera, b = v.sim.body, hull = v.sim.sheet.hull;
    const forward = F.set(0, 0, 1).applyQuaternion(v.rotation), speed = Math.hypot(b.velocity[0], b.velocity[2]);
    this.time += dt;
    this.jolt *= Math.exp(-dt * 7);
    const rough = v.sim.car.wheels.reduce((n, w) => n + (w.onGround && w.surface !== "asphalt" && w.surface !== "concrete" ? 0.25 : 0), 0);
    const amount = this.shake * (this.jolt * 0.1 + Math.min(1, speed / 60) ** 2 * 0.006 + rough * Math.min(1, speed / 25) * 0.007);
    const sx = (Math.sin(this.time * 47) + Math.sin(this.time * 31.7)) * amount, sy = (Math.sin(this.time * 53.3) + Math.sin(this.time * 37.1)) * amount;
    if (this.view === "chase") {
      const heading = Math.atan2(forward.x, forward.z);
      const moving = speed > 3 && b.velocity[0] * forward.x + b.velocity[2] * forward.z > 0 ? Math.atan2(b.velocity[0], b.velocity[2]) : heading;
      const wanted = heading + wrap(moving - heading) * 0.55;
      if (Number.isNaN(this.yaw)) { this.yaw = wanted; this.height = v.position.y; this.far = 1; }
      this.yaw += wrap(wanted - this.yaw) * (1 - Math.exp(-dt * (3.4 + speed * 0.06)));
      this.height += (v.position.y - this.height) * (1 - Math.exp(-dt * 14));
      const yaw = this.back ? this.yaw + Math.PI : this.yaw, d = hull[2] + 3.0 + speed * 0.012 + this.tail, h = hull[1] * 2 + 0.72 + this.tail * 0.3;
      const focus = P.set(v.position.x, this.height + hull[1] + 0.25, v.position.z);
      const dir = D.set(-Math.sin(yaw) * d, h - hull[1] - 0.05, -Math.cos(yaw) * d), far = dir.length();
      dir.normalize();
      const free = Math.min(1, Math.max(0.3, (clear(focus, dir, far + 0.3) - 0.3) / far));
      this.far += (free - this.far) * (free < this.far ? 1 : 1 - Math.exp(-dt * 3));
      c.position.copy(focus).addScaledVector(dir, far * this.far);
      c.position.y = Math.max(c.position.y, groundY(c.position.x, c.position.z) + 0.35);
      c.up.set(0, 1, 0);
      c.lookAt(focus.x + Math.sin(yaw) * 4 + sx, focus.y + 0.12 + sy, focus.z + Math.cos(yaw) * 4);
      this.fov(56 + Math.min(1, speed / 60) * 15, dt);
      c.near = 0.15;
    } else {
      const mid = (v.sim.car.spec.a - v.sim.car.spec.b) / 2;
      const eye = v.model.eye;
      const at = this.view === "bonnet" ? P.set(0, hull[3] + hull[1] * 0.78, mid + hull[2] * 0.34) : P.set(eye.x, eye.y, eye.z);
      if (this.view === "bonnet") at.z -= mid;
      c.position.copy(at.applyQuaternion(v.model.root.quaternion)).add(v.model.root.position);
      const ahead = D.set(this.view === "cockpit" ? v.sim.input.steer * 0.12 : 0, -0.03, this.back ? -1 : 1).applyQuaternion(v.rotation);
      c.up.set(0, 1, 0).applyQuaternion(v.rotation);
      c.lookAt(T.copy(c.position).add(ahead).add(D.set(sx * 0.4, sy * 0.6, 0)));
      this.fov(this.view === "cockpit" ? 68 : 64 + Math.min(1, speed / 60) * 10, dt);
      c.near = 0.06;
    }
    c.updateMatrixWorld();
  }

  private fov(v: number, dt: number) {
    const c = this.camera;
    // On upright screens widen, so that the road stays in the picture.
    if (c.aspect < 1) v = Math.min(95, v * 1.25);
    c.fov += (v - c.fov) * (1 - Math.exp(-dt * 4));
    c.updateProjectionMatrix();
  }
}
const F = new THREE.Vector3(), P = new THREE.Vector3(), D = new THREE.Vector3(), T = new THREE.Vector3();
export const wrap = (a: number) => a - Math.PI * 2 * Math.round(a / (Math.PI * 2));
