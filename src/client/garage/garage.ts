import { weld } from "../weld.ts";
import * as THREE from "three";
import { dentCar, buildCar, type CarModel } from "../car.ts";
import { contactPicture } from "../drive/carview.ts";
import { PANELS, lookOf, type Car, type Dent } from "../../shared/game/cars.ts";
import { hash } from "../../shared/game/random.ts";
import { BODIES } from "../../shared/bodies.ts";
import { has, type State } from "../../shared/game/career.ts";
import type { Stage } from "../stage.ts";
import { h } from "../ui/dom.ts";
import { BAYS, CLEAR, Hall, PAINT_SPOT, SHOW_SPOTS } from "./hall.ts";
import { drawDecals, SkinView } from "./skin.ts";

export interface Standing { id: string; model: CarModel; skin: SkinView; shade: THREE.Mesh; key: string; skinKey: string; off: Map<string, { away: number; to: number; from: THREE.Vector3; at: THREE.Vector3; turn: THREE.Quaternion }> ; lift: number; liftTo: number; bay: number }
export interface Pin { id: string; at: () => THREE.Vector3 | null; label: () => string; small?: () => string; isNew?: () => boolean; when?: () => boolean; go: () => void }

const OFF = ["doorL", "doorR", "bonnet", "boot", "bumperF", "bumperR", "seats"] as const;
export type OffPart = (typeof OFF)[number];
export const OFF_NAMES: Record<OffPart, string> = { doorL: "Left door", doorR: "Right door", bonnet: "Bonnet", boot: "Boot lid", bumperF: "Front bumper", bumperR: "Rear bumper", seats: "Seats" };
/** Where each part lies while the car is apart, seen from the middle of the bay: outside up, so that it can be worked on. */
const LIE: Record<OffPart, { at: [number, number, number]; tilt: [number, number, number] }> = {
  doorL: { at: [1.62, 0.18, 3.45], tilt: [0, Math.PI / 2, Math.PI / 2] }, doorR: { at: [-1.42, 0.18, 3.45], tilt: [0, -Math.PI / 2, -Math.PI / 2] },
  bonnet: { at: [0.1, 0.16, 3.65], tilt: [0, 0, 0] }, boot: { at: [0.35, 0.2, 5.0], tilt: [0, 0, 0] },
  bumperF: { at: [-1.35, 0.14, 4.55], tilt: [0, 0.12, 0] }, bumperR: { at: [1.55, 0.14, 4.6], tilt: [0, Math.PI - 0.1, 0] }, seats: { at: [0.2, 0.42, -3.6], tilt: [0, 0.35, 0] },
};
export const offParts = (m: CarModel) => OFF.filter((p) => m.parts.has(p));

/** Dents in the log that have no place of their own get one, always the same. */
export function dentsOf(car: Car): Dent[] {
  const out = [...car.dents], [hx, , hz] = BODIES[car.body].hull, w = hx * 100, l = hz * 100;
  if (car.dents.length) return out;
  for (const p of PANELS) {
    const d = car.skin[p].dent; if (d < 12 || p === "shell") continue;
    const q = (hash(car.year, car.km > 0 ? 1 : 0, p) % 100) / 100 - 0.5, side = p.endsWith("L") ? 1 : -1, deep = d * 0.10;
    if (p === "bonnet") out.push({ x: q * w, y: 82, z: l * 0.72, nx: 0, nz: -0.6, r: 38, d: deep }); else if (p === "boot") out.push({ x: q * w, y: 80, z: -l * 0.9, nx: 0, nz: 0.8, r: 34, d: deep });
    else if (p === "bumperF") out.push({ x: q * w * 1.4, y: 45, z: l, nx: 0, nz: -1, r: 34, d: deep }); else if (p === "bumperR") out.push({ x: q * w * 1.4, y: 45, z: -l, nx: 0, nz: 1, r: 34, d: deep });
    else out.push({ x: side * w, y: 58, z: p.startsWith("door") ? l * (0.02 + q * 0.3) : l * (0.62 + q * 0.12), nx: -side, nz: 0, r: 26, d: deep });
  }
  return out;
}

const DOORS = [{ x: -7, z: -2.0, a: -3.4, b: -0.7 }, { x: 5.2, z: 4.1, a: 2.8, b: 5.4 }];
const roomOf = (x: number) => (x < -7 ? 0 : x < 5.2 ? 1 : 2);

/** The garage with everything in it: the hall, the cars, and the person who walks around between them. */
export class Garage {
  stage: Stage;
  hall!: Hall;
  camera = new THREE.PerspectiveCamera(58, 1, 0.05, 300);
  cars = new Map<string, Standing>();
  active = "";
  /** Where the eye is and what it looks at. */
  eye = new THREE.Vector3(4.4, 1.7, 4.6);
  look = new THREE.Vector3(0.9, 0.75, -1.2);
  private path: { eye: THREE.Vector3; look: THREE.Vector3 }[] = [];
  private speed = 3.2;
  /** While set, the eye circles around this point. */
  orbit: { at: THREE.Vector3; r: number; a: number; h: number; r0: number; r1: number } | null = null;
  pins: Pin[] = [];
  private tags = new Map<string, HTMLButtonElement>();
  tagsOn = true;
  busy = 0;
  painting = false;
  state!: State;
  keys = new Set<string>();
  onTap: ((x: number, y: number) => void) | null = null;
  /** Work takes over the pointer when it lies on the car. */
  grab: ((e: "down" | "move" | "up", x: number, y: number) => boolean) | null = null;
  shaking = 0;
  private shift = 0;
  private lit = 0;
  private moved = NaN;
  private still = 0;
  private time = 0;

  constructor(stage: Stage) { this.stage = stage; this.listen(); }

  async load(state: State) {
    this.hall = await Hall.load(this.stage.quality);
    this.state = state;
    this.active = state.cars[0]?.id ?? "";
    await this.sync(state);
  }

  /** Makes the hall look like the state says. */
  private again: State | null = null;
  get working() { return this.busy > 0; }
  async sync(state: State) {
    this.state = state;
    if (this.busy) { this.again = state; return; }
    this.busy++;
    try {
      const h = this.hall, own = state.cars;
      h.leaking = !has(state, "roof");
      h.show("lift1", true); h.show("lift2", has(state, "lift")); h.show("cart", has(state, "grinder") || has(state, "mig"));
      if (!own.some((c) => c.id === this.active)) this.active = own[0]?.id ?? "";
      const spots: { x: number; z: number; turn: number; bay: number }[] = [];
      const first = own.find((c) => c.id === this.active), rest = own.filter((c) => c !== first);
      const list = [...(first ? [first] : []), ...rest].slice(0, this.stage.quality.level === "low" ? 2 : has(state, "show") ? 4 : 2);
      spots.push(this.painting ? { ...PAINT_SPOT, turn: 0, bay: -1 } : { ...BAYS[0], turn: 0, bay: 0 }, { ...BAYS[1], turn: 0, bay: 1 }, ...SHOW_SPOTS.map((s) => ({ ...s, bay: -1 })));
      for (const [id] of this.cars) if (!list.some((c) => c.id === id)) this.drop(id);
      for (const [k, c] of list.entries()) await this.stand(c, spots[k], k === 0);
    } finally { this.busy--; }
    if (this.again) { const s = this.again; this.again = null; await this.sync(s); }
  }

  private drop(id: string) { const s = this.cars.get(id); if (!s) return; this.hall.scene.remove(s.model.root, s.shade); s.skin.dispose(); s.model.scrap?.(); this.cars.delete(id); }

  private async stand(c: Car, spot: { x: number; z: number; turn: number; bay: number }, main: boolean) {
    const key = JSON.stringify([c.body, lookOf(c), main]), skinKey = JSON.stringify([c.skin, c.coat, c.dents]);
    let s = this.cars.get(c.id);
    if (!s || s.key !== key) {
      const level = main && this.stage.quality.level !== "low" ? 0 : 1, model = await buildCar(c.body, { colour: c.coat.colour, finish: c.coat.finish }, lookOf(c), level);
      dentCar(model, dentsOf(c));
      const skin = new SkinView(this.stage.renderer, model, c, main ? 1024 : 512);
      const shade = new THREE.Mesh(new THREE.PlaneGeometry(BODIES[c.body].hull[0] * 3.36, BODIES[c.body].hull[2] * 2.62).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: contactPicture(), blending: THREE.MultiplyBlending, premultipliedAlpha: true, transparent: true, depthWrite: false, toneMapped: false }));
      const old = s; if (old) this.drop(c.id);
      weld(model, main ? offParts(model) : []);
      s = { id: c.id, model, skin, shade, key, skinKey: "", off: new Map(), lift: old?.lift ?? 0, liftTo: old?.liftTo ?? 0, bay: spot.bay };
      for (const p of offParts(model)) {
        const holder = model.parts.get(p)!, mid = new THREE.Box3().setFromObject(holder).getCenter(new THREE.Vector3()), l = LIE[p];
        s.off.set(p, { away: c.apart ? 1 : 0, to: c.apart ? 1 : 0, from: mid, at: new THREE.Vector3(...l.at), turn: new THREE.Quaternion().setFromEuler(new THREE.Euler(...l.tilt, "ZYX")) });
      }
      this.cars.set(c.id, s);
      this.hall.scene.add(model.root, shade);
    }
    s.bay = spot.bay;
    s.model.root.position.set(spot.x, 0, spot.z); s.model.root.rotation.y = spot.turn; s.shade.position.set(spot.x, 0.008, spot.z); s.shade.rotation.y = spot.turn;
    for (const o of s.off.values()) o.to = c.apart ? 1 : 0;
    if (s.skinKey !== skinKey) { this.wear(s, c); s.skinKey = skinKey; }
  }

  /** Puts the numbers of the log onto the metal. */
  wear(s: Standing, c: Car) {
    s.model.paint.paint.fresh.value = 0;
    drawDecals(s.model, c.coat);
    dentCar(s.model, dentsOf(c));
    s.model.settle?.();
    s.skin.draw(c.skin);
  }

  get main() { return this.cars.get(this.active) ?? null; }
  get mainAt() { return this.painting ? PAINT_SPOT : BAYS[0]; }

  async choose(id: string) { this.active = id; await this.sync(this.state); }
  async toPaintRoom(on: boolean) { if (this.painting === on) return; this.painting = on; this.hall.setRoom(on ? "paint" : "work"); await this.sync(this.state); }

  // ---- the eye ----
  walkTo(eye: [number, number, number], look: [number, number, number], speed = 3.2) {
    this.orbit = null; this.speed = speed;
    const e = new THREE.Vector3(...eye), l = new THREE.Vector3(...look), a = roomOf(this.eye.x), b = roomOf(e.x);
    this.path = [];
    // Through the doors, not through the walls.
    if (a !== b) for (const d of a < b ? DOORS.slice(a, b) : DOORS.slice(b, a).reverse()) this.path.push({ eye: new THREE.Vector3(d.x + (a < b ? 0.3 : -0.3), 1.65, d.z), look: new THREE.Vector3(d.x + (a < b ? 4 : -4), 1.2, d.z * 0.6) });
    this.path.push({ eye: e, look: l });
    if (document.documentElement.dataset.calm === "1") { this.eye.copy(e); this.look.copy(l); this.path = []; }
  }
  home() { const tall = this.stage.width < this.stage.height; this.walkTo(tall ? [4.3, 1.75, 5.2] : [4.4, 1.7, 4.6], tall ? [1.4, 0.9, -1.2] : [0.6, 0.72, -1.4]); }
  around(r = 4.1, a = 0.85, height = 1.45, at?: THREE.Vector3, r0 = 2.2, r1 = 5.4) { const m = this.mainAt; this.path = []; const wide = this.stage.width < this.stage.height ? 1.35 : 1; this.orbit = { at: at ?? new THREE.Vector3(m.x, 0.62, m.z), r: r * wide, a, h: height, r0, r1: r1 * wide }; }

  private walk(dt: number) {
    const k = this.keys, f = (k.has("KeyW") || k.has("ArrowUp") ? 1 : 0) - (k.has("KeyS") || k.has("ArrowDown") ? 1 : 0), s = (k.has("KeyD") ? 1 : 0) - (k.has("KeyA") ? 1 : 0), turn = (k.has("ArrowLeft") ? 1 : 0) - (k.has("ArrowRight") ? 1 : 0);
    if (!f && !s && !turn) return;
    this.path = [];
    const d = this.look.clone().sub(this.eye); d.y = 0; d.normalize(); d.applyAxisAngle(UP, turn * dt * 1.6);
    const side = new THREE.Vector3(-d.z, 0, d.x), next = this.eye.clone().addScaledVector(d, f * dt * 2.1).addScaledVector(side, s * dt * 1.8);
    next.y += (1.65 - next.y) * Math.min(1, dt * 4);
    if (this.free(next)) this.eye.copy(next); else if (this.free(V.set(next.x, next.y, this.eye.z))) this.eye.x = next.x; else if (this.free(V.set(this.eye.x, next.y, next.z))) this.eye.z = next.z;
    this.look.copy(this.eye).addScaledVector(d, 4); this.look.y = this.eye.y - 0.55;
  }
  private free(p: THREE.Vector3) {
    if (p.x < -11.4 || p.x > 11.4 || p.z < -4.9 || p.z > 5.5) return false;
    for (const d of DOORS) if ((p.x - d.x) * (this.eye.x - d.x) <= 0 || Math.abs(p.x - d.x) < 0.28) if (p.z < d.a || p.z > d.b) return false;
    for (const s of this.cars.values()) { const q = s.model.root.position; if (Math.abs(p.x - q.x) < 1.15 && Math.abs(p.z - q.z) < 2.3) return false; }
    return true;
  }
  /** Turns the head. */
  turn(dx: number, dy: number) {
    if (this.orbit) { this.orbit.a -= dx * 0.006; this.orbit.h = Math.max(0.35, Math.min(3.1, this.orbit.h + dy * 0.009)); return; }
    this.path = [];
    const d = this.look.clone().sub(this.eye), r = d.length(), yaw = Math.atan2(d.x, d.z) + dx * 0.0042, p = Math.max(-0.9, Math.min(0.7, Math.asin(d.y / r) + dy * 0.0036));
    this.look.set(Math.sin(yaw) * Math.cos(p), Math.sin(p), Math.cos(yaw) * Math.cos(p)).multiplyScalar(r).add(this.eye);
  }
  zoom(k: number) { if (this.orbit) this.orbit.r = Math.max(this.orbit.r0, Math.min(this.orbit.r1, this.orbit.r * k)); }

  private listen() {
    const c = this.stage.renderer.domElement; const down = new Map<number, { x: number; y: number; x0: number; y0: number; mine: boolean; moved: boolean }>(); let pinch = 0;
    c.addEventListener("pointerdown", (e) => { if (!this.live) return; try { c.setPointerCapture(e.pointerId); } catch { /* the pointer may be gone already */ } const mine = down.size === 0 && e.button === 0 && !!this.grab?.("down", e.clientX, e.clientY); down.set(e.pointerId, { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, mine, moved: false }); (document.activeElement as HTMLElement)?.blur?.(); });
    c.addEventListener("pointermove", (e) => {
      if (!this.live) return;
      const p = down.get(e.pointerId);
      if (!p) { this.grab?.("move", e.clientX, e.clientY); return; }
      const dx = e.clientX - p.x, dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY;
      if (Math.hypot(p.x - p.x0, p.y - p.y0) > 6) p.moved = true;
      if (down.size === 2) { const [a, b] = [...down.values()], d = Math.hypot(a.x - b.x, a.y - b.y); if (pinch) this.zoom(pinch / d); pinch = d; this.turn(dx * 0.5, dy * 0.5); return; }
      if (p.mine) this.grab?.("move", e.clientX, e.clientY); else if (p.moved) this.turn(dx, dy);
    });
    const up = (e: PointerEvent) => { const p = down.get(e.pointerId); if (!p) return; down.delete(e.pointerId); pinch = 0; if (p.mine) this.grab?.("up", e.clientX, e.clientY); else if (!p.moved && this.live) this.onTap?.(e.clientX, e.clientY); };
    c.addEventListener("pointerup", up); c.addEventListener("pointercancel", up);
    c.addEventListener("wheel", (e) => { if (this.live) { e.preventDefault(); this.zoom(e.deltaY > 0 ? 1.08 : 0.93); } }, { passive: false });
    addEventListener("keydown", (e) => { if (this.live && !(e.target as HTMLElement).closest?.(".sheet,input,select,textarea,.talk")) this.keys.add(e.code); });
    addEventListener("keyup", (e) => this.keys.delete(e.code)); addEventListener("blur", () => this.keys.clear());
  }
  live = true;

  /** What lies under a point of the screen. */
  private caster = new THREE.Raycaster();
  hit(x: number, y: number, of: THREE.Object3D[]): THREE.Intersection | null {
    const c = this.stage.renderer.domElement.getBoundingClientRect();
    this.caster.setFromCamera(new THREE.Vector2(((x - c.left) / c.width) * 2 - 1, 1 - ((y - c.top) / c.height) * 2), this.camera);
    return this.caster.intersectObjects(of, true).find((i) => i.object.visible) ?? null;
  }
  /** Where a place of the hall is on the screen. */
  screen(p: THREE.Vector3): { x: number; y: number; ahead: boolean } { V.copy(p).project(this.camera); return { x: ((V.x + 1) / 2) * this.stage.width, y: ((1 - V.y) / 2) * this.stage.height, ahead: V.z < 1 && Math.abs(V.x) < 1.05 && Math.abs(V.y) < 1.05 }; }

  // ---- every picture ----
  frame(dt: number) {
    dt = Math.min(dt, 0.1); this.time += dt;
    const c = this.camera, w = this.stage.width / this.stage.height;
    if (c.aspect !== w || c.userData.v !== w) { c.aspect = w; c.userData.v = w; c.fov = w < 1 ? 70 : 58; c.updateProjectionMatrix(); }
    if (this.orbit) {
      const o = this.orbit, k = 1 - Math.exp(-dt * 7), left = (this.keys.has("ArrowLeft") ? 1 : 0) - (this.keys.has("ArrowRight") ? 1 : 0); o.a -= left * dt * 1.4;
      V.set(o.at.x + Math.sin(o.a) * o.r, o.h, o.at.z + Math.cos(o.a) * o.r);
      // The walls of the room push the eye closer.
      const room = roomOf(o.at.x); V.x = Math.max(room === 0 ? -11.6 : -6.7, Math.min(room === 0 ? -7.4 : 4.9, V.x)); V.z = Math.max(-5.0, Math.min(5.8, V.z));
      this.eye.lerp(V, k); this.look.lerp(o.at, k);
    } else if (this.path.length) {
      const p = this.path[0], last = this.path.length === 1, k = 1 - Math.exp(-dt * (last ? this.speed : this.speed * 1.8));
      this.eye.lerp(p.eye, k); this.look.lerp(p.look, k);
      if (this.eye.distanceTo(p.eye) < (last ? 0.004 : 0.6)) this.path.shift();
    } else this.walk(dt);
    const low = this.orbit ? (this.stage.width < 700 ? 0.16 : 0.11) : 0; this.shift += (low - this.shift) * Math.min(1, dt * 5); CLEAR.value = this.orbit ? Math.max(0.9, this.eye.distanceTo(this.orbit.at) * 0.94 - 0.4) : 0.001;
    // The work card covers the lower edge: hold the car a little higher.
    c.setViewOffset(this.stage.width, this.stage.height, 0, this.shift * this.stage.height, this.stage.width, this.stage.height);
    c.position.copy(this.eye);
    if (this.shaking) { const q = this.shaking * 0.006; c.position.x += Math.sin(this.time * 61) * q; c.position.y += Math.sin(this.time * 73) * q; }
    c.lookAt(this.look); c.updateMatrixWorld();
    for (const s of this.cars.values()) this.place(s, dt);
    this.lit += ((this.orbit ? 1 : 0) - this.lit) * Math.min(1, dt * 3); const torch = this.hall.torch;
    torch.intensity = 11 * this.lit; if (this.orbit) { torch.position.copy(this.eye).add(T.set(0, 1.3, 0)); torch.target.position.copy(this.orbit.at); }
    this.hall.update(dt);
    // The sun stands still, so its shadow is drawn again only when something has moved.
    let now = this.shaking ? this.time : 0; for (const s of this.cars.values()) { now += s.lift * 31 + s.model.root.position.x * 7 + s.model.root.id; for (const o of s.off.values()) now += o.away; }
    const map = this.stage.renderer.shadowMap; map.autoUpdate = false; if (now !== this.moved) { this.moved = now; this.still = 0; } if (this.still++ < 4 || this.still % 90 === 0) map.needsUpdate = true;
    const g = this.stage.grade.uniforms; g.exposure.value = 1.5 + 0.22 * this.lit; g.warm.value = this.painting ? 0.42 : 0.55; g.speed.value = 0; g.fade.value += (1 - g.fade.value) * Math.min(1, dt * 6);
    this.stage.render(this.hall.scene, c);
    this.tag();
  }

  private place(s: Standing, dt: number) {
    s.lift += Math.max(-dt * 0.55, Math.min(dt * 0.55, s.liftTo - s.lift));
    const root = s.model.root; root.position.y = s.lift + (s.id === this.active && this.shaking ? Math.sin(this.time * 88) * 0.0016 * this.shaking : 0);
    if (s.bay >= 0) this.hall.raise(s.bay, s.lift);
    s.shade.visible = s.lift < 0.6;
    for (const [name, o] of s.off) {
      const holder = s.model.parts.get(name); if (!holder) continue;
      o.away += Math.max(-dt * 1.5, Math.min(dt * 1.5, o.to - o.away));
      if (o.away <= 0) { holder.position.set(0, 0, 0); holder.quaternion.identity(); continue; }
      const t = o.away * o.away * (3 - 2 * o.away);
      holder.quaternion.identity().slerp(o.turn, t);
      const goal = P.copy(o.at); goal.y -= s.lift;
      const mid = Q.copy(o.from).lerp(goal, t); mid.y += Math.sin(t * Math.PI) * 0.45;
      holder.position.copy(mid).sub(V.copy(o.from).applyQuaternion(holder.quaternion));
    }
  }

  private tag() {
    const taken: number[][] = [];
    for (const p of this.pins) {
      let b = this.tags.get(p.id);
      const at = this.tagsOn && (p.when?.() ?? true) ? p.at() : null, s = at ? this.screen(at) : null, far = at ? at.distanceTo(this.eye) : 99;
      if (!s || !s.ahead || far > 13) { b?.classList.add("off"); continue; }
      if (!b) { b = h("button", { class: "tape pin", onclick: () => p.go(), "data-pin": p.id }); this.tags.set(p.id, b); document.querySelector("#ui")!.append(b); }
      const text = p.label(), small = p.small?.() ?? "", key = `${text}|${small}`;
      if (b.dataset.t !== key) { b.dataset.t = key; b.replaceChildren(text); if (small) b.append(h("small", null, small)); }
      b.classList.remove("off"); b.classList.toggle("new", !!p.isNew?.());
      const w = b.offsetWidth, x = Math.max(6, Math.min(this.stage.width - w - 6, s.x - w / 2)), hi = b.offsetHeight; let y = Math.max(74, Math.min(this.stage.height - 150, s.y - 20));
      // Two labels never lie on top of each other.
      for (let k = 0; k < 6; k++) { const o = taken.find((t) => x < t[0] + t[2] + 4 && t[0] < x + w + 4 && y < t[1] + t[3] + 3 && t[1] < y + hi + 3); if (!o) break; y = o[1] - hi - 4 > 70 ? o[1] - hi - 4 : o[1] + o[3] + 4; }
      taken.push([x, y, w, hi]);
      b.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) rotate(${((p.id.length * 7) % 5) - 2}deg)`;
    }
  }
  hideTags() { this.tagsOn = false; for (const t of this.tags.values()) t.classList.add("off"); }
}
const V = new THREE.Vector3(), P = new THREE.Vector3(), Q = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
const T = new THREE.Vector3();
