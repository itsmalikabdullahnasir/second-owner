import * as THREE from "three";
import RAPIER from "@dimforge/rapier3d-compat";
import { BODIES, type BodyId } from "../../shared/bodies.ts";
import { DT, headingOf, loadPhysics, Sim, type Block, type SimCar } from "../../shared/sim.ts";
import type { GroundPoint, Harm, Spec } from "../../shared/vehicle.ts";
import { groundOf, heightAt } from "../../shared/world/land.ts";
import { buildCar, type CarModel } from "../car.ts";
import type { Coat } from "../paint.ts";
import type { WorldView } from "../scene/world.ts";
import type { Stage } from "../stage.ts";
import { DriveCamera } from "./camera.ts";
import { CarView } from "./carview.ts";
import { Effects } from "./effects.ts";
import { Input } from "./input.ts";

export interface Look { body: BodyId; coat: Coat; rim: string; spec?: Spec; harm?: Harm }

/** Everything that happens outside: the physics, the cars, the camera. What the trip is for is decided by others. */
export class Drive {
  sim: Sim;
  me!: CarView;
  cars: CarView[] = [];
  camera = new DriveCamera();
  effects = new Effects();
  input: Input;
  world: WorldView;
  stage: Stage;
  paused = false;
  /** Called at 30 Hz, before the controls are used: computer drivers think here. */
  think: ((dt: number) => void)[] = [];
  onHit: ((h: Sim["hits"][number]) => void)[] = [];
  auto = false;
  private rest = 0;
  private tick = 0;
  private point: GroundPoint = { y: 0, nx: 0, ny: 1, nz: 0, surface: "asphalt", water: 0 };
  private lift = 0;

  private constructor(stage: Stage, world: WorldView, input: Input) {
    this.stage = stage;
    this.world = world;
    this.input = input;
    this.sim = new Sim(groundOf(world.built.land, () => (world.weather.wet.value > 0.25 ? world.weather.wet.value * 0.004 : 0)));
    for (const b of world.built.town.blocks) this.sim.addBlock(b);
    world.scene.add(this.effects.group);
  }

  static async create(stage: Stage, world: WorldView, input: Input) {
    await loadPhysics();
    return new Drive(stage, world, input);
  }

  async add(look: Look, x: number, z: number, heading: number, mine = false, ghost = false): Promise<CarView> {
    const sheet = BODIES[look.body];
    const model: CarModel = await buildCar(look.body, look.coat, look.rim, mine ? 0 : Math.max(1, this.stage.quality.carLevel));
    const car = this.sim.addCar(sheet, look.spec ?? sheet.spec, x, z, heading, look.harm, ghost);
    const view = new CarView(car, model, this.world.scene);
    this.cars.push(view);
    if (mine) { this.me = view; this.camera.snap(); }
    return view;
  }

  remove(v: CarView) {
    v.dispose(this.world.scene);
    this.sim.removeCar(v.sim);
    this.cars.splice(this.cars.indexOf(v), 1);
  }

  private ray = new RAPIER.Ray({ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 1 });
  private clear = (from: THREE.Vector3, dir: THREE.Vector3, far: number) => {
    Object.assign(this.ray.origin, { x: from.x, y: from.y, z: from.z });
    Object.assign(this.ray.dir, { x: dir.x, y: dir.y, z: dir.z });
    const hit = this.sim.world.castRay(this.ray, far, true, RAPIER.QueryFilterFlags.ONLY_FIXED);
    return hit ? hit.timeOfImpact : far;
  };

  /** One picture. `dt` is the time since the last one in seconds. */
  frame(dt: number) {
    dt = Math.min(dt, 0.1);
    if (!this.paused) this.advance(dt);
    this.show(dt);
  }

  advance(dt: number) {
    const me = this.me.sim, b = me.body, h = headingOf(b);
    const speed = b.velocity[0] * Math.sin(h) + b.velocity[2] * Math.cos(h), side = b.velocity[0] * Math.cos(h) - b.velocity[2] * Math.sin(h);
    if (!this.auto) this.input.read(me.input, me.car, speed, Math.abs(speed) > 5 ? Math.atan2(side, Math.abs(speed)) : 0, dt);
    this.rest += dt;
    while (this.rest >= DT) {
      this.rest -= DT;
      if (this.tick++ % 4 === 0) for (const f of this.think) f(DT * 4);
      this.sim.step();
      for (const hit of this.sim.hits) {
        if (hit.car === me) this.camera.hit(hit.power);
        for (const f of this.onHit) f(hit);
      }
      if (this.tick % 4 === 0) for (const c of this.cars) this.effects.wheels(c.sim, DT * 4, this.world.weather.wet.value);
    }
    this.effects.update(dt);
  }

  show(dt: number) {
    const blend = this.rest / DT, ground = (x: number, z: number) => this.sim.ground(x, z, this.point);
    for (const c of this.cars) c.update(blend, ground);
    const w = this.stage.width / this.stage.height;
    if (this.camera.camera.aspect !== w) { this.camera.camera.aspect = w; this.camera.camera.updateProjectionMatrix(); }
    this.camera.update(this.me, dt, this.clear, (x, z) => heightAt(this.world.built.land, x, z));
    this.world.update(this.camera.camera, this.me.position, dt);
    this.stage.grade.uniforms.exposure.value = this.world.sky.exposure;
    this.stage.grade.uniforms.warm.value = this.world.sky.warm;
    this.stage.render(this.world.scene, this.camera.camera);
  }

  /** Back on the wheels, on the nearest road. */
  reset(car: SimCar = this.me.sim) {
    const { roads } = this.world.built.land, [x, , z] = car.body.position;
    let best = Infinity, at: [number, number, number] = [x, z, headingOf(car.body)];
    for (const r of roads) for (let k = 2; k < r.count - 2; k++) {
      const d = Math.hypot(r.x[k] - x, r.z[k] - z);
      if (d < best) { best = d; const h = Math.atan2(r.dx[k], r.dz[k]), mine = headingOf(car.body); at = [r.x[k], r.z[k], Math.cos(h - mine) >= 0 ? h : h + Math.PI]; }
    }
    this.sim.place(car, ...at);
    if (car === this.me.sim) this.camera.snap();
    this.lift = 0;
  }

  /** True while the car lies on its side or roof. */
  overturned(dt: number) {
    const [x, , z] = this.me.sim.body.rotation;
    this.lift = 1 - 2 * (x * x + z * z) < 0.4 ? this.lift + dt : 0;
    return this.lift > 1.5;
  }

  dispose() {
    for (const c of [...this.cars]) c.dispose(this.world.scene);
    this.cars = [];
    this.world.scene.remove(this.effects.group);
    this.sim.free();
  }
}
export type { Block };
