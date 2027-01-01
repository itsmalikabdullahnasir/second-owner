import { weld } from "../weld.ts";
import * as THREE from "three";
import RAPIER from "@dimforge/rapier3d-compat";
import { BODIES, type BodyId } from "../../shared/bodies.ts";
import { DT, headingOf, loadPhysics, Sim, type Block, type SimCar } from "../../shared/sim.ts";
import type { GroundPoint, Harm, Spec } from "../../shared/vehicle.ts";
import { groundOf, heightAt } from "../../shared/world/land.ts";
import { buildCar, dentCar, type CarModel, type Look as Fit } from "../car.ts";
import { drawDecals, SkinView } from "../garage/skin.ts";
import { harmOf, lookOf, specOf, type Car as Owned } from "../../shared/game/cars.ts";
import type { Coat } from "../paint.ts";
import type { WorldView } from "../scene/world.ts";
import { EASE, LIGHT, type Stage } from "../stage.ts";
import { DriveCamera } from "./camera.ts";
import { CarView } from "./carview.ts";
import { Effects } from "./effects.ts";
import { Input } from "./input.ts";

export interface Look { body: BodyId; coat: Coat; rim: string | Fit; spec?: Spec; harm?: Harm; owned?: Owned }
/** A car out of the books, with its parts, paint, dirt and dents. */
export const lookFor = (c: Owned): Look => ({ body: c.body, coat: { colour: c.coat.colour, finish: c.coat.finish }, rim: lookOf(c), spec: specOf(c), harm: harmOf(c), owned: c });

/** What the daylight does to the stuff inside a car: material, colour, how much. */
const CABIN = [["liner", 0x9c9382, 0.42], ["trim", 0x8a6f52, 0.4], ["dash", 0x4a4540, 0.55], ["carpet", 0x4a3f34, 0.35], ["cloth", 0x8a7c66, 0.4], ["leather", 0x8a4a2c, 0.4], ["wood", 0x9a5a2c, 0.5]] as const;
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
  /** Set while time runs backwards: the physics waits. */
  frozen = false;
  private rest = 0;
  /** Set when the trip is over. A car that is still being built must not enter a world that is gone. */
  over = false;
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
    const model: CarModel = await buildCar(look.body, look.coat, look.rim, mine && this.stage.quality.level === "high" ? 0 : Math.max(1, this.stage.quality.carLevel), mine ? 0 : undefined);
    if (this.over) throw new Error("The trip is over.");
    let skin: SkinView | null = null;
    if (look.owned) {
      if (look.owned.dents.length) dentCar(model, look.owned.dents);
      if (mine || this.stage.quality.level === "high") skin = new SkinView(this.stage.renderer, model, look.owned, mine ? 1024 : 512);
      drawDecals(model, look.owned.coat);
    }
    weld(model, [], mine ? (this.stage.quality.level === "high" ? "no" : "outside") : "all");
    const car = this.sim.addCar(sheet, look.spec ?? sheet.spec, x, z, heading, look.harm, ghost);
    const view = new CarView(car, model, this.world.scene);
    view.skin = skin;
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
    if (!this.paused && !this.frozen) this.advance(dt);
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

  /** `draw` off: everything is put in its place, but not drawn yet. */
  show(dt: number, draw = true) {
    const blend = this.frozen ? 1 : this.rest / DT, ground = (x: number, z: number) => this.sim.ground(x, z, this.point), lean = LIGHT[this.stage.light];
    for (const c of this.cars) { c.update(blend, ground); const far = c === this.me ? 0 : c.position.distanceTo(this.camera.camera.position), sun = c === this.me || far < (this.stage.quality.level === "high" && !this.stage.light ? 60 : this.stage.ease > 3 ? Math.min(11, lean.sun) : lean.sun); for (const m of c.model.inside ?? []) m.visible = c === this.me || far < lean.cabin; for (const m of c.model.casters ?? []) m.castShadow = sun; }
    const w = this.stage.width / this.stage.height;
    if (this.camera.camera.aspect !== w) { this.camera.camera.aspect = w; this.camera.camera.updateProjectionMatrix(); }
    this.cabin();
    this.lightUp();
    this.camera.update(this.me, dt, this.clear, (x, z) => heightAt(this.world.built.land, x, z));
    this.world.far = EASE[this.stage.ease].far * lean.far;
    this.world.walkers.update(this.camera.camera, this.paused || this.frozen ? 0 : dt, this.sim.cars, (this.stage.quality.level === "low" ? 75 : 130) * this.world.far);
    this.world.update(this.camera.camera, this.me.position, dt);
    this.stage.renderer.shadowMap.autoUpdate = true;
    this.stage.grade.uniforms.exposure.value = this.world.sky.exposure;
    this.stage.grade.uniforms.warm.value = this.world.sky.warm;
    if (draw) this.stage.render(this.world.scene, this.camera.camera);
  }

  /** Daylight comes in through the windows, and the dials have lamps of their own. Only worth it from the driver's seat. */
  private cabin() {
    const day = this.camera.view === "cockpit" ? 1 - this.world.weather.night.value : 0, m = this.me.model.materials as Record<string, THREE.MeshStandardMaterial>;
    for (const [name, light, much] of CABIN) { const k = m[name]; if (!k) continue; k.emissive.set(light); k.emissiveIntensity = (0.04 + day) * (this.camera.view === "cockpit" ? much : 0); }
    const g = m.gauges; if (g) { if (!g.emissiveMap) { g.emissiveMap = g.map; g.needsUpdate = true; } g.emissive.set(0xffe2b0); g.emissiveIntensity = this.camera.view === "cockpit" ? 0.9 : 0; }
  }

  /** Lamps: a real beam for the player, a drawn one on the road for everybody else. */
  lights = 0;
  private lightUp() {
    const l = this.world.headlight, me = this.me;
    for (const c of this.cars) { c.lights = this.lights; c.beamOn(this.lights * (c === me ? 0.25 : 0.8)); }
    l.intensity = this.lights > 0.05 ? 420 * this.lights * me.lampsLeft : 0;
    const f = F.set(0, 0, 1).applyQuaternion(me.rotation), hull = me.sim.sheet.hull;
    l.position.copy(me.model.root.position).addScaledVector(f, hull[2] * 0.9); l.position.y += 0.78;
    l.target.position.copy(l.position).addScaledVector(f, 22); l.target.position.y -= 1.5; l.target.updateMatrixWorld();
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
    this.over = true;
    this.world.headlight.intensity = 0;
    for (const c of [...this.cars]) c.dispose(this.world.scene);
    this.cars = [];
    this.world.scene.remove(this.effects.group);
    this.sim.free();
  }
}
const F = new THREE.Vector3();
export type { Block };
