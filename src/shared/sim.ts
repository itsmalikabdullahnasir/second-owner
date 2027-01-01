import RAPIER from "@dimforge/rapier3d-compat";
import type { BodySheet } from "./bodies.ts";
import { newCar, stepCar, type Body, type Car, type Controls, type Ground, type GroundPoint, type Harm, type Helpers, type Spec, type Vec } from "./vehicle.ts";

export const DT = 1 / 120;
let ready: Promise<void> | null = null;
export const loadPhysics = () => (ready ??= RAPIER.init());

export interface Hit {
  car: SimCar;
  other: SimCar | null;
  /** Change of speed the blow caused, in metres a second. */
  power: number;
  /** Where on the car, in its own axes, and from which direction. */
  at: Vec;
  from: Vec;
}

export interface Block {
  x: number; y: number; z: number;
  hx: number; hy: number; hz: number;
  turn: number;
  /** Things that give way, such as cones and crates. */
  loose?: number;
}

export interface SimCar {
  id: number;
  car: Car;
  sheet: BodySheet;
  body: Body;
  rigid: RAPIER.RigidBody;
  collider: RAPIER.Collider;
  input: Controls;
  help: Helpers;
  /** Position and turn of the step before, for smooth drawing. */
  past: { position: Vec; rotation: [number, number, number, number] };
  /** Moved from outside, as another player's car. */
  ghost: boolean;
  scrape: number;
  /** Seconds in the air, and seconds since a real landing. */
  flown: number;
  down: number;
}

export interface Moment { body: Body; rest: Omit<Car, "wheels" | "harm" | "spec">; wheels: Car["wheels"][number][]; harm: Harm }

export const REST: Controls = { throttle: 0, brake: 0, steer: 0, handbrake: 0, shift: 0, clutch: 0 };
export const ALL_HELP: Helpers = { abs: true, traction: true, stability: true, autoGears: true };

export class Sim {
  world: RAPIER.World;
  cars: SimCar[] = [];
  hits: Hit[] = [];
  time = 0;
  /** On the open road a flying car stays level, as in a film. Races are left to nature. */
  level = 0;
  private events = new RAPIER.EventQueue(true);
  private byCollider = new Map<number, SimCar>();
  private push = { force: [0, 0, 0] as Vec, torque: [0, 0, 0] as Vec };
  private point: GroundPoint = { y: 0, nx: 0, ny: 1, nz: 0, surface: "asphalt", water: 0 };
  private next = 1;
  ground: Ground;

  constructor(ground: Ground) {
    this.ground = ground;
    this.world = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
    this.world.timestep = DT;
    // After each step the library looks at every wall on the island, in case a soft body has torn into new pieces.
    // There are no soft bodies here, and this took more time than the whole rest of the game.
    (this.world as unknown as { mapNewSoftBodies(): void }).mapNewSoftBodies = () => undefined;
  }

  addBlock(b: Block): RAPIER.Collider {
    const q = { x: 0, y: Math.sin(b.turn / 2), z: 0, w: Math.cos(b.turn / 2) };
    const desc = RAPIER.ColliderDesc.cuboid(b.hx, b.hy, b.hz).setFriction(0.35).setRestitution(0.08);
    if (b.loose) {
      const r = this.world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(b.x, b.y, b.z).setRotation(q).setAngularDamping(0.6).setLinearDamping(0.3));
      return this.world.createCollider(desc.setMass(b.loose), r);
    }
    return this.world.createCollider(desc.setTranslation(b.x, b.y, b.z).setRotation(q));
  }

  /** A solid triangle surface, for bridges and ramps. */
  addMesh(points: Float32Array, index: Uint32Array) {
    return this.world.createCollider(RAPIER.ColliderDesc.trimesh(points, index).setFriction(0.4));
  }

  addCar(sheet: BodySheet, spec: Spec, x: number, z: number, heading: number, harm?: Harm, ghost = false): SimCar {
    const g = this.ground(x, z, this.point);
    // Stand on the slope at once instead of falling onto it.
    const up: Vec = [g.nx, g.ny, g.nz];
    const q = standing(up, heading);
    const position: Vec = [x + up[0] * spec.cg, g.y + up[1] * spec.cg, z + up[2] * spec.cg];
    const desc = (ghost ? RAPIER.RigidBodyDesc.kinematicPositionBased() : RAPIER.RigidBodyDesc.dynamic()).setTranslation(...position).setRotation({ x: q[0], y: q[1], z: q[2], w: q[3] }).setCanSleep(false).setCcdEnabled(!ghost);
    const mid = (spec.a - spec.b) / 2;
    if (!ghost) desc.setAdditionalMassProperties(spec.mass, { x: 0, y: 0, z: 0 }, { x: spec.inertia[0], y: spec.inertia[1], z: spec.inertia[2] }, { x: 0, y: 0, z: 0, w: 1 });
    const rigid = this.world.createRigidBody(desc);
    const [hx, hy, hz, at] = sheet.hull;
    const collider = this.world.createCollider(
      RAPIER.ColliderDesc.roundCuboid(hx - 0.1, hy - 0.1, hz - 0.1, 0.1).setTranslation(0, at - spec.cg, mid).setDensity(0).setFriction(0.3).setRestitution(0.12).setActiveEvents(RAPIER.ActiveEvents.CONTACT_FORCE_EVENTS).setContactForceEventThreshold(400),
      rigid,
    );
    const car: SimCar = {
      id: this.next++, car: newCar(spec, harm), sheet, rigid, collider, input: { ...REST }, help: { ...ALL_HELP }, ghost, scrape: 0, flown: 0, down: 9,
      body: { position: [...position], rotation: q, velocity: [0, 0, 0], spin: [0, 0, 0] }, past: { position: [...position], rotation: [...q] },
    };
    car.car.wheels.forEach((w, i) => (w.squeeze = (spec.mass * 9.81 * (i < 2 ? spec.b : spec.a)) / (spec.a + spec.b) / 2 / spec.spring[i < 2 ? 0 : 1]));
    this.cars.push(car);
    this.byCollider.set(collider.handle, car);
    return car;
  }

  removeCar(car: SimCar) {
    this.byCollider.delete(car.collider.handle);
    this.world.removeRigidBody(car.rigid);
    this.cars.splice(this.cars.indexOf(car), 1);
  }

  place(car: SimCar, x: number, z: number, heading: number, speed = 0) {
    const g = this.ground(x, z, this.point), up: Vec = [g.nx, g.ny, g.nz], cg = car.car.spec.cg + 0.02;
    const q = standing(up, heading);
    car.rigid.setTranslation({ x: x + up[0] * cg, y: g.y + up[1] * cg, z: z + up[2] * cg }, true);
    car.rigid.setRotation({ x: q[0], y: q[1], z: q[2], w: q[3] }, true);
    car.rigid.setLinvel({ x: Math.sin(heading) * speed, y: 0, z: Math.cos(heading) * speed }, true);
    car.rigid.setAngvel({ x: 0, y: 0, z: 0 }, true);
    for (const w of car.car.wheels) w.spin = speed / car.car.spec.radius;
    this.read(car);
    car.past.position = [...car.body.position];
    car.past.rotation = [...car.body.rotation];
  }

  /** Everything that makes up the moment a car is in, for going back to it. */
  keep(c: SimCar): Moment {
    const { wheels, harm, spec: _spec, ...rest } = c.car; void _spec;
    return { body: { position: [...c.body.position], rotation: [...c.body.rotation], velocity: [...c.body.velocity], spin: [...c.body.spin] }, rest, wheels: wheels.map((w) => ({ ...w, at: [...w.at] as Vec })), harm: { ...harm, suspension: [...harm.suspension] } };
  }
  back(c: SimCar, m: Moment) {
    const b = m.body, [x, y, z] = b.position, [qx, qy, qz, qw] = b.rotation;
    c.rigid.setTranslation({ x, y, z }, true); c.rigid.setRotation({ x: qx, y: qy, z: qz, w: qw }, true);
    c.rigid.setLinvel({ x: b.velocity[0], y: b.velocity[1], z: b.velocity[2] }, true); c.rigid.setAngvel({ x: b.spin[0], y: b.spin[1], z: b.spin[2] }, true);
    Object.assign(c.car, m.rest); c.car.wheels.forEach((w, i) => Object.assign(w, m.wheels[i], { at: [...m.wheels[i].at] })); Object.assign(c.car.harm, m.harm, { suspension: [...m.harm.suspension] }); c.scrape = c.flown = 0; c.down = 9;
    this.read(c); c.past.position = [...b.position]; c.past.rotation = [...b.rotation];
  }

  private read(car: SimCar) {
    const p = car.rigid.translation(), q = car.rigid.rotation(), v = car.rigid.linvel(), w = car.rigid.angvel(), b = car.body;
    b.position[0] = p.x; b.position[1] = p.y; b.position[2] = p.z;
    b.rotation[0] = q.x; b.rotation[1] = q.y; b.rotation[2] = q.z; b.rotation[3] = q.w;
    b.velocity[0] = v.x; b.velocity[1] = v.y; b.velocity[2] = v.z;
    b.spin[0] = w.x; b.spin[1] = w.y; b.spin[2] = w.z;
  }

  step() {
    this.time += DT;
    this.hits.length = 0;
    for (const c of this.cars) {
      c.past.position[0] = c.body.position[0]; c.past.position[1] = c.body.position[1]; c.past.position[2] = c.body.position[2];
      for (let i = 0; i < 4; i++) c.past.rotation[i] = c.body.rotation[i];
      c.scrape *= 0.9;
      if (c.ghost) continue;
      const { force, torque } = stepCar(c.car, c.body, c.input, c.help, this.ground, DT, this.push);
      this.belly(c, force, torque);
      if (this.level) this.film(c, force, torque);
      c.rigid.resetForces(false);
      c.rigid.resetTorques(false);
      c.rigid.addForce({ x: force[0], y: force[1], z: force[2] }, true);
      c.rigid.addTorque({ x: torque[0], y: torque[1], z: torque[2] }, true);
    }
    this.world.step(this.events);
    // The place of a ghost comes from its own driver. The physics must not put it back.
    for (const c of this.cars) if (!c.ghost) this.read(c);
    this.events.drainContactForceEvents((e) => {
      const a = this.byCollider.get(e.collider1()), b = this.byCollider.get(e.collider2());
      const power = (e.totalForceMagnitude() * DT);
      const ca = this.world.getCollider(e.collider1()), cb = this.world.getCollider(e.collider2());
      if (!ca || !cb) return;
      this.world.contactPair(ca, cb, (m) => {
        const p = m.solverContactPoint(0);
        if (!p) return;
        const n = m.normal();
        for (const [car, other, s] of [[a, b, 1], [b, a, -1]] as const) {
          if (!car || car.ghost) continue;
          const dv = power / car.car.spec.mass;
          car.scrape = Math.max(car.scrape, Math.min(1, dv * 2 + 0.2));
          if (dv > 0.12) this.hits.push({ car, other: other ?? null, power: dv, at: toLocal(car, [p.x, p.y, p.z], true), from: toLocal(car, [n.x * s, n.y * s, n.z * s], false) });
        }
      });
    });
  }

  private film(c: SimCar, force: Vec, torque: Vec) {
    c.down += DT; if (c.car.wheels.every((w) => !w.onGround)) { c.flown += DT; this.glide(c, torque); } else { if (c.flown > 0.3) c.down = 0; c.flown = 0; }
    // The dampers swallow the landing instead of throwing the car up again like a ball.
    if (c.down < 0.7) { const p = c.body.position, v = c.body.velocity, g = this.ground(p[0], p[2], this.point), up = v[0] * g.nx + v[1] * g.ny + v[2] * g.nz - 0.7; if (up > 0) { const f = (-up * c.car.spec.mass * 0.35) / DT; force[0] += g.nx * f; force[1] += g.ny * f; force[2] += g.nz * f; } }
  }
  /** Turns the belly down again, gently, as long as the car is not on its back already. */
  private glide(c: SimCar, torque: Vec) {
    const [qx, qy, qz, qw] = c.body.rotation, w = c.body.spin, I = c.car.spec.inertia[0] * this.level;
    const ux = 2 * (qx * qy - qz * qw), uy = 1 - 2 * (qx * qx + qz * qz), uz = 2 * (qy * qz + qx * qw); if (uy < 0.2) return;
    // The nose may drop a little on the way down: that is how a jump looks.
    const v = c.body.velocity, l = Math.max(8, Math.hypot(v[0], v[2])), drop = Math.max(-0.16, Math.min(0.22, v[1] / l * 0.55)), fx = -v[0] / l * drop, fz = -v[2] / l * drop, n = Math.hypot(fx, 1, fz);
    const tx = fx / n, ty = 1 / n, tz = fz / n;
    torque[0] += I * ((uy * tz - uz * ty) * 22 - w[0] * 7); torque[2] += I * ((ux * ty - uy * tx) * 22 - w[2] * 7); torque[1] -= I * w[1] * 1.5;
  }

  /** The bodywork against the ground: when it bottoms out, rolls over or lands on its roof. */
  private belly(c: SimCar, force: Vec, torque: Vec) {
    const [hx, hy, hz, at] = c.sheet.hull, s = c.car.spec, mid = (s.a - s.b) / 2;
    const [qx, qy, qz, qw] = c.body.rotation, p = c.body.position, v = c.body.velocity, w = c.body.spin;
    const uy = 1 - 2 * (qx * qx + qz * qz);
    if (uy > 0.93 && c.car.wheels.every((k) => k.squeeze < s.travel)) return;
    for (let i = 0; i < 8; i++) {
      const lx = (i & 1 ? 1 : -1) * hx * 0.95, ly = at - s.cg + (i & 2 ? 1 : -1) * hy * 0.95, lz = mid + (i & 4 ? 1 : -1) * hz * 0.92;
      const [rx, ry, rz] = turn(qx, qy, qz, qw, lx, ly, lz);
      const g = this.ground(p[0] + rx, p[2] + rz, this.point);
      const deep = (g.y - p[1] - ry) * g.ny;
      if (deep <= 0) continue;
      const cx = v[0] + w[1] * rz - w[2] * ry, cy = v[1] + w[2] * rx - w[0] * rz, cz = v[2] + w[0] * ry - w[1] * rx;
      const into = cx * g.nx + cy * g.ny + cz * g.nz;
      const press = Math.max(0, Math.min(deep, 0.3) * s.mass * 190 - into * s.mass * 5);
      const tx = cx - into * g.nx, ty = cy - into * g.ny, tz = cz - into * g.nz;
      const rub = (0.55 * press) / Math.max(0.5, Math.hypot(tx, ty, tz));
      const fx = g.nx * press - tx * rub, fy = g.ny * press - ty * rub, fz = g.nz * press - tz * rub;
      force[0] += fx; force[1] += fy; force[2] += fz;
      torque[0] += ry * fz - rz * fy; torque[1] += rz * fx - rx * fz; torque[2] += rx * fy - ry * fx;
      c.scrape = Math.max(c.scrape, 0.7);
      const blow = -into * 0.35;
      if (blow > 1.2) this.hits.push({ car: c, other: null, power: blow, at: [lx, ly + s.cg, lz - mid], from: [0, i & 2 ? 1 : -1, 0] });
    }
  }

  free() {
    this.world.free();
    this.events.free();
  }
}

export function turn(qx: number, qy: number, qz: number, qw: number, x: number, y: number, z: number): Vec {
  const tx = 2 * (qy * z - qz * y), ty = 2 * (qz * x - qx * z), tz = 2 * (qx * y - qy * x);
  return [x + qw * tx + qy * tz - qz * ty, y + qw * ty + qz * tx - qx * tz, z + qw * tz + qx * ty - qy * tx];
}

/** Into the axes of the model: origin on the ground between the axles. */
function toLocal(c: SimCar, v: Vec, isPoint: boolean): Vec {
  const [x, y, z, w] = c.body.rotation, p = c.body.position, s = c.car.spec;
  if (!isPoint) return turn(-x, -y, -z, w, v[0], v[1], v[2]);
  const l = turn(-x, -y, -z, w, v[0] - p[0], v[1] - p[1], v[2] - p[2]);
  return [l[0], l[1] + s.cg, l[2] - (s.a - s.b) / 2];
}

export function standing(up: Vec, heading: number): [number, number, number, number] {
  let fx = Math.sin(heading), fy = 0, fz = Math.cos(heading);
  const d = fx * up[0] + fz * up[2];
  fx -= d * up[0]; fy -= d * up[1]; fz -= d * up[2];
  const l = Math.hypot(fx, fy, fz);
  fx /= l; fy /= l; fz /= l;
  const lx = up[1] * fz - up[2] * fy, ly = up[2] * fx - up[0] * fz, lz = up[0] * fy - up[1] * fx;
  const t = lx + up[1] + fz;
  if (t > 0) {
    const s = 0.5 / Math.sqrt(t + 1);
    return [(up[2] - fy) * s, (fx - lz) * s, (ly - up[0]) * s, 0.25 / s];
  }
  if (lx > up[1] && lx > fz) {
    const s = 2 * Math.sqrt(1 + lx - up[1] - fz);
    return [0.25 * s, (up[0] + ly) / s, (fx + lz) / s, (up[2] - fy) / s];
  }
  if (up[1] > fz) {
    const s = 2 * Math.sqrt(1 + up[1] - lx - fz);
    return [(up[0] + ly) / s, 0.25 * s, (fy + up[2]) / s, (fx - lz) / s];
  }
  const s = 2 * Math.sqrt(1 + fz - lx - up[1]);
  return [(fx + lz) / s, (fy + up[2]) / s, 0.25 * s, (ly - up[0]) / s];
}

export const headingOf = (b: Body) => Math.atan2(2 * (b.rotation[0] * b.rotation[2] + b.rotation[1] * b.rotation[3]), 1 - 2 * (b.rotation[0] ** 2 + b.rotation[1] ** 2));
export const speedOf = (b: Body) => Math.hypot(...b.velocity);
