import * as THREE from "three";
import { dentCar } from "../car.ts";
import { sound, planOf, type EngineSound, type ToolSound } from "../audio/sound.ts";
import { h, note, stamp } from "../ui/dom.ts";
import type { Store } from "../app/store.ts";
import { has, STEP_NAMES, type Step } from "../../shared/game/career.ts";
import type { Finish } from "../../shared/game/cars.ts";
import { specOf } from "../../shared/game/cars.ts";
import { Bits, toolModel } from "./bits.ts";
import { dentsOf, OFF_NAMES, offParts, type Garage, type OffPart, type Standing } from "./garage.ts";
import type { Brush } from "./skin.ts";
import { setCoat } from "../paint.ts";

const SAY: Record<Step, [string, string]> = {
  wash: ["Hold the water on the dirt.", "Drag beside the car to walk around it."], strip: ["Hold on a part until its bolts are out.", "Seven parts. Nothing gets lost, probably."],
  sand: ["Rub the rust away, down to bare metal.", "What you leave comes back one day, under the new paint."], weld: ["Draw a slow, even line along the crack.", "Too fast leaves gaps. Too slow burns holes."],
  fill: ["Tap when the closing ring meets the circle.", "Three good blows, and the dent is gone."], prime: ["Grey primer on all the bare metal.", "Paint does not hold on naked steel."],
  paint: ["Spray evenly. Keep the can moving.", "Too long on one spot, and it runs."], polish: ["Rub until it shines.", "Small circles. Everybody says small circles."], refit: ["Pick a part, hold, and let go in the green.", "Tight enough to stay, loose enough to come off again."],
};
interface Rub { brush: Brush; radius: number; rate: number; tool: string; sound: ToolSound; away: number }

export interface Outcome { q: number }
/** One step of the work, done by hand: from picking up the tool to putting it down. */
export class Work {
  g: Garage; store: Store; step: Step; s: Standing;
  private bits = new Bits();
  private tool: THREE.Group;
  private mark: THREE.Mesh;
  private lamp = new THREE.PointLight(0xbfd8ff, 0, 5, 1.8);
  private ui: HTMLElement;
  private fillBar: HTMLElement; private extra: HTMLElement; private ring: HTMLElement; private enough: HTMLButtonElement;
  private down = false; private space = false;
  private point: THREE.Intersection | null = null; private last: THREE.Vector3 | null = null;
  private rub: Rub | null = null;
  private done!: (o: Outcome | null) => void;
  private over = false;
  private pinsWere: Garage["pins"];
  private targets: THREE.Object3D[] = [];
  private time = 0;
  private idle = 0;
  progress = 0;
  colour: string; finish: Finish;
  // for single tasks such as parts, dents and seams
  private jobs: { name: OffPart | string; held: number; score: number; done: boolean }[] = [];
  private current = -1; private gauge = 0;
  private dents: ReturnType<typeof dentsOf> = []; private closing = 0; private taps = 0; private first: number[] = [];
  private seams: { points: THREE.Vector3[]; normal: THREE.Vector3; fill: number[]; burn: number; beads: THREE.InstancedMesh; gap: THREE.Mesh }[] = [];

  constructor(g: Garage, store: Store, step: Step, paint?: { colour: string; finish: Finish }, quick = false) {
    this.g = g; this.store = store; this.step = step; this.s = g.main!; this.s.model.settle?.();
    const car = store.car(g.active)!; this.colour = paint?.colour ?? car.coat.colour; this.finish = paint?.finish ?? car.coat.finish;
    const own = (id: string) => has(store.state, id), gun = own("gun");
    const rubs: Partial<Record<Step, Rub>> = {
      wash: { brush: "wash", radius: own("washer") ? 0.42 : 0.3, rate: own("washer") ? 14 : 9, tool: own("washer") ? "lance" : "hose", sound: "wash", away: 0 },
      sand: { brush: "sand", radius: own("grinder") ? 0.26 : 0.18, rate: own("grinder") ? 15 : 9, tool: own("grinder") ? "grinder" : "block", sound: own("grinder") ? "grind" : "sand", away: 0 },
      prime: { brush: "prime", radius: gun ? 0.32 : 0.25, rate: gun ? 10 : 7.5, tool: gun ? "gun" : "primer", sound: "spray", away: 0.02 },
      paint: { brush: "paint", radius: gun ? 0.46 : 0.38, rate: gun ? 13 : 10, tool: gun ? "gun" : "can", sound: "spray", away: 0.02 },
      polish: { brush: "polish", radius: own("buffer") ? 0.4 : 0.3, rate: own("buffer") ? 12 : 8, tool: own("buffer") ? "buffer" : "cloth", sound: own("buffer") ? "polish" : "sand", away: 0 },
    };
    this.rub = rubs[step] ?? null;
    this.tool = toolModel(this.rub?.tool ?? (step === "weld" ? "torch" : step === "fill" ? "hammer" : "none"), step === "prime" ? "#8d8880" : this.colour); this.tool.visible = false;
    this.mark = new THREE.Mesh(new THREE.RingGeometry(0.93, 1, 48), new THREE.MeshBasicMaterial({ color: 0xf4ecd8, transparent: true, opacity: 0.75, depthTest: false, side: THREE.DoubleSide })); this.mark.renderOrder = 9; this.mark.visible = false;
    g.hall.scene.add(this.bits.points, this.tool, this.mark, this.lamp);
    this.s.model.root.traverse((o) => { if (o instanceof THREE.Mesh) this.targets.push(o); });
    this.fillBar = h("i"); this.extra = h("span"); this.ring = h("div", { class: "ring off" });
    this.enough = h("button", { class: "enamel small slow", onclick: () => this.finishUp(), disabled: true }, "Good enough");
    const auto = h("button", { class: "tape slow", onpointerdown: () => (this.space = true), onpointerup: () => (this.space = false), onpointerleave: () => (this.space = false), onkeydown: (e: KeyboardEvent) => { if (e.code === "Enter") this.space = true; }, onkeyup: () => (this.space = false) }, "Hold: steady hand");
    this.fast = h("button", { class: "tape", title: "F", "aria-pressed": "false", onclick: () => this.hurry(!this.quick) }, "Do it fast");
    this.ui = h("section", { class: "task", "aria-label": STEP_NAMES[step] }, h("div", null, h("p", { class: "hand" }, SAY[step][0]), h("p", { class: "quiet" }, SAY[step][1])), h("div", { class: "meter", role: "progressbar", "aria-label": "Progress" }, this.fillBar, this.extra), h("div", { class: "row" }, auto, this.fast, h("span", { class: "grow" }), h("button", { class: "tape", onclick: () => this.end(null) }, "Put it down"), this.enough));
    document.querySelector("#ui")!.append(this.ui, this.ring);
    this.pinsWere = g.pins; g.pins = []; g.hideTags();
    g.grab = this.grab;
    addEventListener("keydown", this.key, true); addEventListener("keyup", this.unkey, true);
    this.setUp(car); if (quick) this.hurry(true);
  }

  private setUp(car: NonNullable<ReturnType<Store["car"]>>) {
    const g = this.g, s = this.s;
    if (car.apart) g.around(4.7, 0.55, 2.1, new THREE.Vector3(g.mainAt.x, 0.55, g.mainAt.z + 1.1), 2, 6.4); else g.around(3.5, 0.85, 1.4);
    if (this.rub) {
      s.skin.measure(this.rub.brush, car.skin);
      if (this.step === "paint") { const p = s.model.paint; p.paint.before.value.set(car.coat.colour); p.paint.fresh.value = 1; p.paint.decalOn.value = 0; setCoat(p, { colour: this.colour, finish: this.finish }); }
    }
    if (this.step === "strip" || this.step === "refit") {
      this.jobs = offParts(s.model).map((name) => ({ name, held: 0, score: 0, done: false }));
      if (this.step === "refit") g.around(5.4, 0.45, 2.2, new THREE.Vector3(g.mainAt.x, 0.5, g.mainAt.z + 1.4), 2, 6.4);
    }
    if (this.step === "fill") { this.dents = dentsOf(car).slice(0, 5); if (!this.dents.length) this.dents = [{ x: 78, y: 58, z: 5, nx: -1, nz: 0, r: 24, d: 4 }]; this.jobs = this.dents.map(() => ({ name: "dent", held: 0, score: 0, done: false })); this.first = this.dents.map((d) => d.d); this.nextDent(); }
    if (this.step === "weld") this.makeSeams(car);
    this.enough.hidden = !this.rub;
  }

  /** How much of the time the steady hand did the work: it is fine work, never the best. */
  private helped = 0; private worked = 0;
  finished() { return new Promise<Outcome | null>((f) => (this.done = f)); }

  /** The steady hand, seven times as fast: one touch, and the step does itself. Another touch gives the tool back. */
  private quick = false; private fast: HTMLButtonElement;
  hurry(on: boolean) {
    this.quick = on; this.space = false; this.auto = null; this.fast.classList.toggle("on", on); this.ui.classList.toggle("fast", on); this.fast.setAttribute("aria-pressed", String(on)); this.fast.textContent = on ? "Slow down" : "Do it fast";
    // All the parts come in together, and only the bolts are left.
    if (on && this.step === "refit") for (const j of this.jobs) if (!j.done) this.s.off.get(j.name)!.to = 0;
  }

  private key = (e: KeyboardEvent) => { if (e.code === "KeyF" && !e.repeat) this.hurry(!this.quick); if (e.code === "Space" && !(e.target as HTMLElement).closest?.("button")) { e.preventDefault(); if (!e.repeat) this.space = true; } if (e.code === "Escape") { e.stopImmediatePropagation(); this.end(null); } };
  private unkey = (e: KeyboardEvent) => { if (e.code === "Space") this.space = false; };
  private grab = (e: "down" | "move" | "up", x: number, y: number) => {
    if (e === "up") { this.down = false; this.last = null; return true; }
    this.point = this.g.hit(x, y, this.targets);
    if (e === "down") { if (!this.point && this.step !== "fill") return false; this.down = true; this.last = null; return true; }
    return true;
  };

  private partAt(): number { let o: THREE.Object3D | null = this.point?.object ?? null; while (o) { const k = this.jobs.findIndex((j) => j.name === o!.name && !j.done); if (k >= 0) return k; o = o.parent; } return -1; }

  frame(dt: number) {
    if (!this.quick) { this.tick(dt); return; }
    // Strokes can be long, so two big ones do. Bolts, hammer and welder need their small steps.
    const n = this.rub ? 2 : 7; for (let k = 0; k < n && !this.over && this.quick; k++) { this.space = true; this.tick(this.rub ? dt * 3.5 : dt); }
    if (this.rub && this.g.orbit) this.g.orbit.a += dt * 0.8;
  }
  private tick(dt: number) {
    if (this.over) return;
    this.time += dt; if (this.space) this.helped += dt; if (this.down || this.space) this.worked += dt;
    this.bits.update(dt, this.g.stage.renderer.domElement.height);
    this.lamp.intensity *= Math.exp(-dt * 30);
    if (this.rub) this.rubbing(dt, this.rub); else if (this.step === "strip" || this.step === "refit") this.bolting(dt); else if (this.step === "fill") this.hammering(dt); else this.welding(dt);
    if (this.over) return;
    this.fillBar.style.width = `${Math.min(100, this.progress * 100)}%`;
    this.fillBar.parentElement!.setAttribute("aria-valuenow", String(Math.round(this.progress * 100)));
  }

  // ---- strokes over the bodywork ----
  private auto: { at: THREE.Vector3; normal: THREE.Vector3 } | null = null;
  private rubbing(dt: number, r: Rub) {
    const skin = this.s.skin, C = this.g;
    let at: THREE.Vector3 | null = null, n = N, on = this.down;
    if (this.space) {
      const open = skin.probes.filter((p) => p.done < 0.8); on = true;
      if (open.length) {
        const from = this.auto?.at ?? null, w = new THREE.Vector3(); let best = Infinity, pick = open[0];
        for (const p of open) { w.copy(p.at).applyMatrix4(p.mesh.matrixWorld); const d = from ? w.distanceTo(from) : -w.y; if (d < best) { best = d; pick = p; } }
        const goal = pick.at.clone().applyMatrix4(pick.mesh.matrixWorld), gn = pick.normal.clone().transformDirection(pick.mesh.matrixWorld);
        if (!this.auto) this.auto = { at: goal, normal: gn }; else { const step = Math.min(1, (dt * (r.brush === "paint" ? 3.5 : 2.8)) / Math.max(0.001, this.auto.at.distanceTo(goal))); this.auto.at.lerp(goal, step); if (step >= 1 || this.auto.normal.dot(gn) < 0) this.auto.normal.copy(gn); else this.auto.normal.lerp(gn, Math.min(1, dt * 8)).normalize(); }
        if (C.orbit && !this.quick) { const want = Math.atan2(this.auto.at.x - C.orbit.at.x + this.auto.normal.x * 0.8, this.auto.at.z - C.orbit.at.z + this.auto.normal.z * 0.8), d = want - C.orbit.a; C.orbit.a += (d - Math.PI * 2 * Math.round(d / (Math.PI * 2))) * Math.min(1, dt * 1.1); }
      }
      if (this.auto) { at = this.auto.at; n = this.auto.normal; }
    } else {
      this.auto = null;
      if (this.down && !this.point) at = null; else if (this.point) { at = this.point.point; n = N.copy(this.point.face!.normal).transformDirection(this.point.object.matrixWorld); if (n.dot(V.copy(C.eye).sub(at)) < 0) n.negate(); }
    }
    this.tool.visible = this.mark.visible = !!at;
    const speed = at && this.last ? at.distanceTo(this.last) / Math.max(dt, 0.001) : 0;
    if (at) {
      this.mark.position.copy(at).addScaledVector(n, 0.01); this.mark.quaternion.setFromUnitVectors(Z, n); this.mark.scale.setScalar(r.radius);
      // The hand comes from the side of the eye.
      const back = V.copy(C.eye).sub(at).normalize(), dir = r.brush === "sand" || r.brush === "polish" ? D.copy(n) : D.copy(n).lerp(back, 0.55).normalize();
      this.tool.position.copy(at).addScaledVector(n, r.away); this.tool.up.set(0, 1, 0); this.tool.lookAt(V.copy(at).add(dir)); if (on && (r.brush === "sand" || r.brush === "polish")) this.tool.position.x += Math.sin(this.time * 34) * 0.006;
    }
    if (on && at) {
      if (r.brush === "wash" || r.brush === "prime" || r.brush === "paint") for (let k = 0; k < 7; k++) { const from = V.copy(at).addScaledVector(D, 0.28), v = P.copy(at).sub(from).multiplyScalar(r.brush === "wash" ? 9 : 5); if (r.brush === "wash") this.bits.add(k < 4 ? from : at, k < 4 ? v : P.copy(n).multiplyScalar(1.1), k < 4 ? 0.7 : 1.0, WATER, 0.42, 0.012 + Math.random() * 0.014, k < 4 ? 0.05 : 0.45, 7); else this.bits.add(from, v, 0.5, r.brush === "prime" ? GREY : TINT.set(this.colour), 0.10, 0.05, 0.09, 0, 0.5); }
      if (r.brush === "sand") for (let k = 0; k < (r.tool === "grinder" ? 6 : 2); k++) { if (r.tool === "grinder") this.bits.add(at, P.copy(n).multiplyScalar(0.7).add(V.set(0, -1.5, 0)), 1.4, SPARK, 1, 0.007, 0.4); this.bits.add(at, P.copy(n).multiplyScalar(0.12), 0.12, RUST, 0.22, 0.03, 0.8, 0.7, 0.05); }
      const strength = 1 - Math.exp(-r.rate * dt), gain = skin.stroke(r.brush, this.last ?? at, at, n, this.quick ? r.radius * 1.6 : r.radius, strength, r.brush === "paint" || r.brush === "prime" ? 0.85 : 0.6);
      this.last = at.clone(); this.idle = gain > 0.02 ? 0 : this.idle + dt;
      sound.hold(r.sound, r.sound === "grind" ? 0.32 : 0.5, Math.min(1, speed / 1.6));
    } else { sound.hush(r.sound); this.last = null; }
    this.progress = skin.progress;
    const least = this.step === "paint" ? 0.35 : 0.3; this.enough.disabled = this.progress < least;
    if (this.progress > 0.965) { this.finishUp(); return; }
    // Show where something is left, once most of it is done.
    const left = (this.progress > 0.7 || skin.few) && !on ? skin.left() : null, p = left ? C.screen(left) : null;
    this.ring.classList.toggle("off", !p?.ahead); if (p) this.ring.style.transform = `translate(${p.x}px,${p.y}px)`;
  }

  private finishUp() {
    const s = this.s.skin; let q = Math.min(1, s.progress / 0.95);
    if (this.step === "paint") q -= Math.min(0.25, Math.max(0, s.runs - 0.02) * 2);
    this.end({ q });
  }

  // ---- parts and bolts ----
  private bolting(dt: number) {
    const off = this.step === "strip", open = this.jobs.filter((j) => !j.done);
    this.progress = 1 - open.length / this.jobs.length;
    if (!open.length) { this.end({ q: this.jobs.reduce((t, j) => t + j.score, 0) / this.jobs.length }); return; }
    const hold = this.down || this.space;
    if (hold && this.current < 0) { this.current = this.space ? this.jobs.findIndex((j) => !j.done) : this.partAt(); this.gauge = 0; if (this.current >= 0 && !off) { this.s.off.get(this.jobs[this.current].name)!.to = 0; sound.play("clunk", 0.4); } }
    const j = this.jobs[this.current], ringAt = (name: string) => { const o = this.s.model.parts.get(name)!; return C3.setFromObject(o).getCenter(P); };
    if (!j) { const p = this.partAt(), n = p >= 0 ? this.jobs[p].name : ""; this.show(n ? ringAt(n) : ringAt(open[0].name), OFF_NAMES[(n || open[0].name) as OffPart], 0, null); sound.hush("ratchet"); if (!hold) this.current = -1; return; }
    if (off) {
      if (!hold) { this.current = -1; j.held = 0; sound.hush("ratchet"); return; }
      j.held += dt; sound.hold("ratchet", 0.4); if (Math.floor(j.held * 5) !== Math.floor((j.held - dt) * 5)) { this.bits.add(ringAt(j.name), V.set(0, 0.6, 0), 0.8, STEEL, 1, 0.012, 0.6); }
      this.show(ringAt(j.name), OFF_NAMES[j.name as OffPart], j.held / 0.85, null);
      if (j.held > 0.85) { j.done = true; j.score = 1; this.s.off.get(j.name)!.to = 1; sound.play("clunk", 0.8); this.current = -1; this.down = false; if (!this.space) sound.hush("ratchet"); }
      return;
    }
    const part = this.s.off.get(j.name)!;
    if (part.away > 0.02) { this.show(ringAt(j.name), OFF_NAMES[j.name as OffPart], 0, null); return; }
    if (hold) {
      this.gauge += dt * (0.62 + this.gauge * 0.35); sound.hold("ratchet", 0.35);
      this.show(ringAt(j.name), "Tighten", this.gauge, [0.70, 0.90]);
      if (this.space && this.gauge > 0.76) { this.settle(j, 0.93); return; }
      if (this.gauge > 1.08) { sound.play("bad", 0.6); note("Too tight. Something creaked.", "bad", 1600); this.settle(j, 0.45); }
    } else if (this.gauge > 0.02) this.settle(j, this.gauge >= 0.70 && this.gauge <= 0.90 ? 1 : this.gauge < 0.70 ? 0.35 + this.gauge * 0.6 : 0.75); else this.show(ringAt(j.name), "Hold to tighten", 0, [0.70, 0.90]);
  }
  private settle(j: Work["jobs"][number], score: number) { j.done = true; j.score = score; sound.hush("ratchet"); sound.play(score > 0.9 ? "bolt" : "clunk", 0.9); this.current = -1; this.gauge = 0; this.down = false; }
  private show(at: THREE.Vector3, text: string, v: number, zone: [number, number] | null) {
    const p = this.g.screen(at); this.ring.classList.toggle("off", !p.ahead); this.ring.style.transform = `translate(${p.x}px,${p.y}px)`;
    this.ring.style.background = v > 0 ? `conic-gradient(${zone && v >= zone[0] && v <= zone[1] ? "#4fae5b" : "#a3271f"} ${v * 360}deg, #22262b80 0)` : "#22262b50";
    this.extra.replaceChildren(h("b", { style: `left:${(zone?.[0] ?? 0) * 100}%;width:${zone ? (zone[1] - zone[0]) * 100 : 0}%` }), ...(zone ? [h("u", { style: `left:${Math.min(100, v * 100)}%` })] : []));
    const l = this.ui.querySelector(".hand")!; const say = `${text}${zone && v > 0 ? ": let go in the green." : zone ? "" : v ? "…" : ": hold to undo the bolts."}`; if (l.textContent !== say) l.textContent = say;
  }

  // ---- dents ----
  private nextDent() {
    const k = this.jobs.findIndex((j) => !j.done); this.current = k; this.taps = 0; this.closing = 0;
    if (k < 0) return;
    const d = this.dents[k], c = this.g.mainAt; let at = new THREE.Vector3(c.x + d.x / 100, d.y / 100, c.z + d.z / 100);
    // Parts that lie on the floor carry their dents with them.
    const name = Math.abs(d.x) > 60 && Math.abs(d.z) < 70 ? (d.x > 0 ? "doorL" : "doorR") : d.nz < 0 && d.nx === 0 ? (d.y < 55 ? "bumperF" : "bonnet") : d.nz > 0 && d.nx === 0 ? (d.y < 55 ? "bumperR" : "boot") : "";
    const o = name ? this.s.off.get(name) : null; if (o && o.to === 1) { at = o.at.clone().add(new THREE.Vector3(c.x, 0, c.z)).add(new THREE.Vector3(d.x / 100, d.y / 100, d.z / 100).sub(o.from).applyQuaternion(o.turn)); }
    this.spot.copy(at); this.g.orbit = { at: at.clone(), r: 1.7, a: Math.atan2(-d.nx || (at.x - c.x) * 0.3, -d.nz || 0.4) + 0.35, h: Math.max(0.9, at.y + 0.55), r0: 1, r1: 3 };
  }
  private spot = new THREE.Vector3(); private wasDown = false;
  private hammering(dt: number) {
    const j = this.jobs[this.current]; this.progress = (this.jobs.filter((x) => x.done).length + (j ? this.taps / 3 : 0)) / this.jobs.length;
    if (!j) { this.end({ q: this.jobs.reduce((t, x) => t + x.score, 0) / this.jobs.length }); return; }
    this.closing += dt * (0.75 + this.taps * 0.12); const size = 1.9 - (this.closing % 1.35) * 1.15, p = this.g.screen(this.spot), good = Math.abs(size - 1);
    this.ring.classList.remove("off"); this.ring.style.background = `radial-gradient(circle, #0000 60%, ${good < 0.14 ? "#4fae5b" : "#f4ecd8"} 61%, ${good < 0.14 ? "#4fae5b" : "#f4ecd8"} 68%, #0000 69%)`; this.ring.style.backgroundSize = `${size * 100}% ${size * 100}%`; this.ring.style.backgroundPosition = "center"; this.ring.style.backgroundRepeat = "no-repeat"; this.ring.style.transform = `translate(${p.x}px,${p.y}px)`; this.ring.style.overflow = "visible"; this.ring.style.outline = `4px solid ${good < 0.14 ? "#4fae5b" : "#f4ecd8"}`; this.ring.style.outlineOffset = `${(size - 1) * 37}px`; this.ring.style.background = "none";
    const now = this.down || (this.space && good < 0.06); this.tool.visible = true; this.tool.position.copy(this.spot).addScaledVector(V.copy(this.g.eye).sub(this.spot).normalize(), 0.05 + Math.max(0, 0.12 - (this.time - this.struck) * 0) * (this.time - this.struck < 0.1 ? 0 : 1)); this.tool.lookAt(this.g.eye);
    if (now && !this.wasDown) {
      const hit = Math.max(0.25, 1 - Math.max(0, good - 0.07) * 1.9), d = this.dents[this.current]; j.score += hit / 3; this.taps++; this.struck = this.time;
      sound.play("hammer", 0.4 + hit * 0.5); if (good < 0.14) sound.play("bolt", 0.5); d.d = Math.max(0, d.d - (this.first[this.current] * hit) / 3); dentCar(this.s.model, this.dents.filter((x) => x.d > 0.3)); this.closing = 0;
      for (let k = 0; k < 8; k++) this.bits.add(this.spot, V.set(0, 0.6, 0), 1.2, STEEL, 0.9, 0.009, 0.4);
      if (this.taps >= 3) { j.done = true; this.nextDent(); }
    }
    this.wasDown = now;
  }
  private struck = -1;

  // ---- seams ----
  private makeSeams(car: NonNullable<ReturnType<Store["car"]>>) {
    this.s.skin.measure("fill", car.skin, 900); this.s.model.root.updateMatrixWorld(true);
    const bad = Object.entries(car.skin).filter(([, k]) => k.hole > 7).sort((a, b) => b[1].hole - a[1].hole).slice(0, 4), ray = new THREE.Raycaster();
    for (const [panel] of bad) {
      const list = this.s.skin.probes.filter((p) => p.panel === panel).map((p) => ({ at: p.at.clone().applyMatrix4(p.mesh.matrixWorld), n: p.normal.clone().transformDirection(p.mesh.matrixWorld) })).filter((p) => p.at.y > 0.12 && p.at.y < 1.15);
      for (let k = 0, made = 0; k < 24 && made < (bad.length < 3 ? 2 : 1); k++) {
        const p = list[(k * 37 + 11) % Math.max(1, list.length)]; if (!p) break;
        const t = new THREE.Vector3(-p.n.z, 0, p.n.x); if (t.length() < 0.3) t.set(1, 0, 0); t.normalize();
        const pts: THREE.Vector3[] = [];
        for (let j = 0; j < 13; j++) { const o = p.at.clone().addScaledVector(t, (j - 6) * 0.021).addScaledVector(p.n, 0.12); o.y += Math.sin(j * 0.9 + k) * 0.008; ray.set(o, p.n.clone().negate()); ray.far = 0.2; const i = ray.intersectObjects(this.targets, true)[0]; if (i) pts.push(i.point.clone().addScaledVector(p.n, 0.002)); }
        if (pts.length < 13 || pts.some((q, i) => i > 0 && q.distanceTo(pts[i - 1]) > 0.04)) continue;
        const beads = new THREE.InstancedMesh(new THREE.SphereGeometry(0.0085, 10, 8), new THREE.MeshStandardMaterial({ color: 0x8f959a, metalness: 0.85, roughness: 0.38 }), 13); beads.count = 0; beads.frustumCulled = false;
        const gap = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 40, 0.0042, 5), new THREE.MeshBasicMaterial({ color: 0x050404 }));
        this.g.hall.scene.add(beads, gap); this.seams.push({ points: pts, normal: p.n, fill: pts.map(() => 0), burn: 0, beads, gap }); made++;
      }
    }
    if (!this.seams.length) { queueMicrotask(() => this.end({ q: 0.85 })); return; }
    this.current = 0; this.toSeam();
  }
  private toSeam() { const s = this.seams[this.current]; if (!s) return; const m = s.points[6]; this.g.orbit = { at: m.clone(), r: 1.05, a: Math.atan2(s.normal.x, s.normal.z) + 0.25, h: m.y + 0.35 + Math.max(0, s.normal.y) * 0.5, r0: 0.7, r1: 2 }; }
  private hot = 0;
  private welding(dt: number) {
    const s = this.seams[this.current]; const mean = (f: number[]) => f.reduce((a, b) => a + Math.min(1, b), 0) / f.length;
    this.progress = this.seams.reduce((t, x) => t + mean(x.fill), 0) / this.seams.length;
    if (!s) { this.end({ q: this.seams.reduce((t, x) => t + Math.max(0.3, mean(x.fill) - x.burn * 0.12), 0) / this.seams.length }); return; }
    let at: THREE.Vector3 | null = this.down && this.point ? this.point.point : null;
    if (this.space) { const k = s.fill.findIndex((f) => f < 1); at = s.points[Math.max(0, k)]; }
    const show = at ?? this.point?.point ?? null; this.tool.visible = !!show; if (show) { this.tool.position.copy(show); this.tool.lookAt(V.copy(this.g.eye).add(P.set(0.4, 0.2, 0))); }
    const open = s.fill.findIndex((f) => f < 0.6), p = open >= 0 ? this.g.screen(s.points[open]) : null; this.ring.classList.toggle("off", !p?.ahead); if (p) this.ring.style.transform = `translate(${p.x}px,${p.y}px)`;
    if (at) {
      let best = -1, near = 0.04; s.points.forEach((q, k) => { const d = q.distanceTo(at!); if (d < near) { near = d; best = k; } });
      sound.hold("weld", 0.55); this.lamp.position.copy(at).addScaledVector(s.normal, 0.08); this.lamp.intensity = 3 + Math.random() * 9; this.lamp.color.set(0xbfd8ff);
      for (let k = 0; k < 5; k++) this.bits.add(at, V.copy(s.normal).multiplyScalar(0.8), 1.3, SPARK, 1, 0.006 + Math.random() * 0.006, 0.45);
      this.bits.add(at, V.set(0, 0.25, 0), 0.05, GREY, 0.12, 0.03, 0.9, -0.4, 0.08);
      if (best >= 0) { const was = s.fill[best]; s.fill[best] += dt * (this.space ? 8 : 7); if (s.fill[best] > 2.6 && was <= 2.6) { s.burn++; sound.play("bad", 0.4); note("Slower is not always better. That one burned through.", "bad", 1500); } }
      this.hot = 1;
    } else { sound.hush("weld"); this.hot *= Math.exp(-dt * 1.5); }
    let n = 0; const m = new THREE.Matrix4(); s.points.forEach((q, k) => { const f = Math.min(1.35, s.fill[k]); if (f < 0.15) return; m.makeScale(f, f * 0.8, f).setPosition(q); s.beads.setMatrixAt(n++, m); }); s.beads.count = n; s.beads.instanceMatrix.needsUpdate = true; (s.beads.material as THREE.MeshStandardMaterial).emissive.setRGB(1.0 * this.hot, 0.25 * this.hot, 0.03 * this.hot);
    if (!s.fill.some((f) => f < 0.85) || (!at && mean(s.fill) > 0.9)) { this.current++; this.down = false; sound.hush("weld"); sound.play("bolt", 0.6); this.toSeam(); }
  }

  end(o: Outcome | null) {
    if (this.over) return;
    this.over = true;
    removeEventListener("keydown", this.key, true); removeEventListener("keyup", this.unkey, true);
    for (const n of ["wash", "sand", "grind", "weld", "spray", "polish", "ratchet"]) sound.hush(n);
    this.g.grab = null; this.g.pins = this.pinsWere; this.ui.remove(); this.ring.remove();
    this.g.hall.scene.remove(this.bits.points, this.tool, this.mark, this.lamp); for (const s of this.seams) { this.g.hall.scene.remove(s.beads, s.gap); s.beads.dispose(); s.gap.geometry.dispose(); }
    if (!o) { const c = this.store.car(this.g.active); if (c) { for (const x of this.s.off.values()) x.to = c.apart ? 1 : 0; this.s.skinKey = ""; this.g.wear(this.s, c); } }
    if (o && this.worked) o.q = Math.max(0.05, Math.min(1, o.q)) * (1 - 0.1 * (this.helped / this.worked));
    this.done(o);
  }
}

/** The first turn of the key. The reward for all of it. Says whether the player wants to drive off at once. */
export async function ignite(g: Garage, store: Store, first: boolean): Promise<boolean> {
  const car = store.car(g.active)!, s = g.main!, spec = specOf(car), idle = spec.idle; let engine: EngineSound | null = null, held = false, t = 0, rpm = 0, on = false, stop = false, off = false, pedal = 0, was = performance.now();
  g.around(3.9, 0.62, 1.05); g.hideTags(); const pins = g.pins; g.pins = [];
  const press = (v: boolean) => (e: Event) => { e.preventDefault(); held = v; };
  const key = h("button", { class: "enamel red", onpointerdown: press(true), onpointerup: press(false), onpointerleave: press(false), onpointercancel: press(false) }, first ? "Hold: turn the key" : "Hold: start it");
  const go = h("button", { class: "enamel red", hidden: true, onclick: () => { stop = off = true; } }, "Drive out");
  const say = h("p", { class: "hand" }, first ? "Well. Let us hear it." : "Listen."), bar = h("i"), ui = h("section", { class: "task" }, say, h("div", { class: "meter" }, bar), h("div", { class: "row" }, h("span", { class: "grow" }), h("button", { class: "tape", onclick: () => (stop = true) }, "Switch off"), key, go));
  document.querySelector("#ui")!.append(ui); key.focus({ preventScroll: true });
  const dn = (e: KeyboardEvent) => { if (e.code === "Space" || e.code === "Enter") { e.preventDefault(); e.stopImmediatePropagation(); held = true; } if (e.code === "Escape") { e.stopImmediatePropagation(); stop = true; } }, up = (e: KeyboardEvent) => { if (e.code === "Space" || e.code === "Enter") held = false; };
  addEventListener("keydown", dn, true); addEventListener("keyup", up, true);
  const lens = s.model.materials.reflector as THREE.MeshStandardMaterial, red = s.model.materials.lensRed as THREE.MeshStandardMaterial, lights = new THREE.PointLight(0xffe2b0, 0, 9, 1.6); lights.position.set(g.mainAt.x, 0.7, g.mainAt.z + 2.9); g.hall.scene.add(lights);
  const need = first ? 2.3 + (1 - car.parts.battery.c / 100) * 0.9 : 0.8, bits = new Bits(); g.hall.scene.add(bits.points); let started = false, since = 0;
  sound.inside(0.5);
  await new Promise<void>((done) => {
    const loop = (now: number) => {
      const dt = Math.min(0.05, (now - was) / 1000); was = now; bits.update(dt, g.stage.renderer.domElement.height);
      if (!on) {
        if (held) { t += dt; sound.hold("crank", 0.55); g.shaking = 0.5 + 0.4 * Math.sin(now / 34); if (Math.random() < dt * 2.2 && t > 0.8) { sound.play("thud", 0.18); bits.add(V.set(g.mainAt.x - 0.4, 0.3, g.mainAt.z - 2), P.set(0, 0.2, -0.8), 0.2, GREY, 0.3, 0.12, 1.4, -0.3, 0.3); } } else { sound.hush("crank"); g.shaking *= 0.8; t = Math.max(0, t - dt * 0.8); }
        bar.style.width = `${Math.min(100, (t / need) * 100)}%`;
        if (t >= need) { on = true; sound.hush("crank"); sound.whenReady(() => { engine = sound.engine(planOf(car)); }); rpm = 300; since = 0; held = false; if (!started) { started = true; if (first) { store.do({ t: "start", car: car.id }); stamp("It runs", car.log[0]?.text ? `After all that time.` : "", 2600); g.around(4.6, 1.15, 1.0); } } say.textContent = first ? "There it is." : "Smooth enough."; key.textContent = "Hold: the pedal"; key.className = "enamel"; go.hidden = false; bar.parentElement!.hidden = true; }
      } else {
        since += dt; pedal += ((held ? 1 : 0) - pedal) * Math.min(1, dt * 9);
        const want = since < 0.7 ? idle * 2.4 : idle + pedal * (spec.redline * 0.86 - idle); rpm += (want - rpm) * Math.min(1, dt * (want > rpm ? 5.5 : 2.6)); const wob = Math.sin(now / 90) * 18 + (Math.random() - 0.5) * 24;
        engine?.set(rpm + wob, Math.max(since < 0.5 ? 0.7 : 0.08, pedal), 0.62); g.shaking = 0.35 + pedal * 0.5 + Math.max(0, 1 - since) * 1.2;
        const l = Math.min(1, since * 2) * (0.93 + 0.07 * Math.sin(now / 70)); lens.emissive?.set(0xfff0d0); if (lens.emissive) lens.emissiveIntensity = l * 7; red.emissive?.set(0xff1a08); if (red.emissive) red.emissiveIntensity = l * 0.6; lights.intensity = l * 7;
        if (since < 2 && Math.random() < 0.5) bits.add(V.set(g.mainAt.x - 0.4, 0.28, g.mainAt.z - 2), P.set(0, 0.1, -1.1), 0.25, GREY, 0.25, 0.16, 1.8, -0.35, 0.4);
        if (since > (first ? 14 : 9) && !held) stop = true;
      }
      if (stop) done(); else requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
  });
  removeEventListener("keydown", dn, true); removeEventListener("keyup", up, true); (engine as EngineSound | null)?.stop(); sound.hush("crank"); sound.inside(0.22); g.shaking = 0; if (lens.emissive) lens.emissiveIntensity = 0; if (red.emissive) red.emissiveIntensity = 0; g.hall.scene.remove(lights, bits.points); lights.dispose(); ui.remove(); g.pins = pins;
  return started && off;
}
const V = new THREE.Vector3(), P = new THREE.Vector3(), N = new THREE.Vector3(), D = new THREE.Vector3(), Z = new THREE.Vector3(0, 0, 1), C3 = new THREE.Box3();
const WATER = new THREE.Color(0.75, 0.86, 0.92), GREY = new THREE.Color(0.55, 0.54, 0.52), SPARK = new THREE.Color(6, 3.2, 0.9), RUST = new THREE.Color(0.42, 0.2, 0.09), STEEL = new THREE.Color(1.6, 1.6, 1.7), TINT = new THREE.Color();
