// A bench for the outside: drive.html?car=minnow&road=ring&at=20&auto=harbour&t=12&cam=chase&sky=clear&wet=0&hud=1
import * as THREE from "three";
import { BODIES, type BodyId } from "../../shared/bodies.ts";
import { DT, headingOf, speedOf } from "../../shared/sim.ts";
import { rpmOf } from "../../shared/vehicle.ts";
import { buildTrack } from "../../shared/race/track.ts";
import { NATURES, Pilot } from "../../shared/race/pilot.ts";
import { heightAt } from "../../shared/world/land.ts";
import { rng } from "../../shared/world/town.ts";
import { SKIES, WorldView } from "../scene/world.ts";
import { Pace, QUALITY, Stage, type Level } from "../stage.ts";
import type { View } from "./camera.ts";
import { Dial } from "./dial.ts";
import { Drive } from "./drive.ts";
import { Input } from "./input.ts";

const q = new URLSearchParams(location.search), get = (k: string, d: string) => q.get(k) ?? d, num = (k: string, d: number) => Number(q.get(k) ?? d);
const quality = { ...QUALITY[get("q", "high") as Level] };
const stage = new Stage(document.querySelector("canvas#view")!, quality);
const start = performance.now();
const world = await WorldView.load(quality);
await world.setSky(SKIES[get("sky", "clear")]);
world.sky = { ...world.sky, exposure: num("exp", world.sky.exposure) };
if (q.has("sun")) world.sun.intensity = num("sun", 3);
if (q.has("amb")) world.scene.environmentIntensity = num("amb", 1);
if (q.has("bg")) world.scene.backgroundIntensity = num("bg", 1);
world.weather.wet.value = num("wet", 0);
const drive = await Drive.create(stage, world, new Input());
const body = get("car", "minnow") as BodyId, { land } = world.built, r = land.roads.find((x) => x.id === get("road", "ring"))!, k = num("at", 20);
const auto = q.get("auto"), track = auto ? buildTrack(land, auto) : null;
const [x, z, h] = track ? [track.x[k], track.z[k], Math.atan2(track.dx[k], track.dz[k])] : [r.x[k], r.z[k], Math.atan2(r.dx[k], r.dz[k]) + (q.has("turn") ? Math.PI : 0)];
await drive.add({ body, coat: { colour: get("colour", "#a3271f"), finish: get("finish", "gloss") as never }, rim: get("rim", "steel") }, x, z, h, true);
const pilots: Pilot[] = [];
if (track) {
  drive.auto = true;
  pilots.push(new Pilot(drive.me.sim, track, { ...NATURES.master, slips: 0 }, rng(3)));
  for (let n = 1; n <= num("others", 0); n++) { const a = (k - n * 3 + track.count) % track.count, side = n % 2 ? 1.7 : -1.7; const v = await drive.add({ body: "minnow", coat: { colour: ["#1f4d3f", "#efe6d2", "#223a5e", "#e2cf9c"][n % 4], finish: "gloss" }, rim: "slot" }, track.x[a] + track.dz[a] * side, track.z[a] - track.dx[a] * side, Math.atan2(track.dx[a], track.dz[a])); pilots.push(new Pilot(v.sim, track, NATURES.dirty, rng(n))); }
  drive.think.push((dt) => pilots.forEach((p) => p.think(dt, drive.sim.cars)));
}
drive.camera.view = get("cam", "chase") as View;
const dial = new Dial();
if (get("hud", "1") === "1") { document.body.append(dial.canvas); dial.setup(190, 200, BODIES[body].spec.redline, "kmh"); }
for (let t = 0; t < num("t", 0); t += DT * 2) { drive.advance(DT * 2); if (t > num("t", 0) - 3) drive.show(DT * 2 * 0); }
drive.camera.snap();
let from = q.get("from");
const usual = drive.camera.update.bind(drive.camera);
const look = () => { if (!from) return; const [a, b, c] = from.split(",").map(Number); const o = new THREE.Vector3(a, b, c).applyAxisAngle(new THREE.Vector3(0, 1, 0), headingOf(drive.me.sim.body)).add(drive.me.model.root.position); const cam = drive.camera.camera; o.y = Math.max(o.y, heightAt(land, o.x, o.z) + 0.3); cam.position.copy(o); cam.up.set(0, 1, 0); cam.lookAt(drive.me.model.root.position.clone().add(new THREE.Vector3(0, num("up", 0.6), 0))); cam.fov = num("fov", 40); cam.updateProjectionMatrix(); cam.updateMatrixWorld(); };
if (from) drive.camera.update = look;
let fly = q.get("fly");
const flight = () => { if (!fly) return; const [a, b, c, d, e, f] = fly.split(",").map(Number), cam = drive.camera.camera; cam.position.set(a, b, c); cam.up.set(0, 1, 0); cam.lookAt(d, e, f); cam.fov = num("fov", 55); cam.updateProjectionMatrix(); cam.updateMatrixWorld(); };
if (fly) drive.camera.update = flight;
const pace = new Pace(stage, () => get("pace", "0") === "1"), info = document.querySelector("#info")!;
addEventListener("resize", () => stage.resize());
let last = performance.now(), frames = 0;
let still = q.has("still");
/** Moves the car or the camera and stands still: many photographs from one loaded page. */
const go = async (o: Record<string, string>) => {
  still = true;
  for (const [k, v] of Object.entries(o)) q.set(k, v);
  from = o.from ?? null; fly = o.fly ?? null;
  drive.camera.update = (fly ? flight : from ? look : usual) as never;
  if (o.sky) await world.setSky(SKIES[o.sky]);
  if (o.wet) world.weather.wet.value = Number(o.wet);
  if (o.night) world.weather.night.value = Number(o.night);
  if (o.cam) drive.camera.view = o.cam as View;
  if (o.road) { const r = land.roads.find((x) => x.id === o.road)!, k = Number(o.at ?? 20), side = Number(o.side ?? 0); drive.sim.place(drive.me.sim, r.x[k] + r.dz[k] * side, r.z[k] - r.dx[k] * side, Math.atan2(r.dx[k], r.dz[k]) + (o.turn ? Number(o.turn) : 0)); for (let n = 0; n < 60; n++) drive.sim.step(); }
  drive.camera.snap();
  frames = 0;
  for (let n = 0; n < 4; n++) await new Promise((f) => requestAnimationFrame(f));
};
const loop = (now: number) => {
  const ms = Math.max(0, now - last); last = now;
  pace.tick(ms);
  if (drive.input.hit("camera")) drive.camera.next();
  if (drive.input.hit("reset")) drive.reset();
  drive.frame(still ? 0 : ms / 1000);
  const s = drive.me.sim;
  dial.draw(speedOf(s.body), rpmOf(s.car), s.car.gear, ms / 1000);
  if (++frames === 4) { document.title = "ready"; (window as never as { loaded: number }).loaded = performance.now() - start; }
  const i = stage.renderer.info.render;
  if (get("hud", "1") === "1" && frames % 20 === 0) info.textContent = `${(1000 / pace.mean).toFixed(0)} fps  ${i.calls} calls  ${(i.triangles / 1000).toFixed(0)}k tris  ${stage.renderer.domElement.width}x${stage.renderer.domElement.height}`;
  requestAnimationFrame(loop);
};
requestAnimationFrame(loop);
Object.assign(window, { drive, stage, world, pace, THREE, go });
