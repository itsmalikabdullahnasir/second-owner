import { LIGHT } from "../stage.ts";
import type { Land } from "../../shared/world/land.ts";
import type { P } from "../../shared/world/layout.ts";
import { SIZE } from "../../shared/world/layout.ts";
import { rpmOf } from "../../shared/vehicle.ts";
import { speedOf } from "../../shared/sim.ts";
import type { Settings } from "../app/store.ts";
import { fill, h, sheet, type Sheet } from "../ui/dom.ts";
import { icon } from "../ui/icons.ts";
import { Dial } from "./dial.ts";
import type { Drive } from "./drive.ts";
import { drawMark, island, Mini, type Mark } from "./map.ts";
import { Pads } from "./pads.ts";

export const clock = (t: number) => `${Math.floor(t / 60)}:${(t % 60).toFixed(2).padStart(5, "0")}`;

/** Everything that lies over the road: a dial, a slip of paper, a map, and big words when they matter. */
export class Hud {
  root = h("div", { class: "hud" }); dial = new Dial(); mini: Mini; board = h("div", { class: "board", role: "status" }); lamps = h("div", { class: "lamps", hidden: true }); word = h("div", { class: "call", "aria-live": "assertive" }); corner: HTMLElement; ask = h("div", { class: "ask" }); meter = h("div", { class: "gauge", hidden: true });
  /** Turns back time. Hidden where that is not possible. */
  undo!: HTMLButtonElement; skill = h("div", { class: "skill", hidden: true, "aria-hidden": "true" }); private skillFor = 0; private skillAt = "";
  pads: Pads; private until = 0; private time = 0; private boardText = "";
  constructor(land: Land, drive: Drive, settings: Settings, o: { pause: () => void; camera: () => void; reset: () => void; map: () => void; rewind: () => void }) {
    this.mini = new Mini(land); this.pads = new Pads(drive.input);
    const b = (id: string, name: string, go: () => void) => h("button", { class: "icon", "aria-label": name, title: name, onclick: (e: Event) => { (e.currentTarget as HTMLElement).blur(); go(); } }, icon(id));
    this.corner = h("div", { class: "corner" }, b("map", "Map", o.map), b("camera", "Camera", o.camera), b("reset", "Back on the road", o.reset), (this.undo = b("rewind", "Turn back time", o.rewind)), b("pause", "Pause", o.pause));
    this.root.append(this.pads.root, this.dial.canvas, this.mini.canvas, this.board, this.lamps, this.meter, this.skill, this.word, this.ask, this.corner);
    this.undo.addEventListener("pointerdown", () => { drive.input.backTouch = true; }); for (const e of ["pointerup", "pointercancel", "pointerleave"]) this.undo.addEventListener(e, () => { drive.input.backTouch = false; });
    this.undo.hidden = true; this.setup(drive, settings);
  }
  /** How often time can still be turned back: null hides the button, Infinity shows no number. */
  turns(n: number | null) { this.undo.hidden = n === null; this.undo.disabled = n === 0; this.undo.dataset.n = n !== null && Number.isFinite(n) ? String(n) : ""; }
  /** The chain of tricks: what was done last, the points, and how long it still waits. */
  chain(c: { on: boolean; now: number; points: number; times: number; last: string; rest: number; wait: number }) {
    if (!c.on && c.now < 30) { if (this.skillFor <= this.time && !this.skill.hidden) { this.skill.hidden = true; this.skillAt = ""; } return; }
    this.skillFor = 0; this.skill.hidden = false; const sum = Math.round((c.points + c.now) / 10) * 10, key = `${sum}|${c.times}|${c.last}|${c.now > 30}`; if (key !== this.skillAt) { this.skillAt = key; this.skill.className = `skill x${Math.min(7, c.times)}`; fill(this.skill, h("span", null, c.now > 30 ? "Sideways" : c.last), h("b", null, sum.toLocaleString("en-GB"), c.times > 1 && h("em", null, `×${c.times}`)), h("i", null, h("u"))); }
    (this.skill.lastElementChild!.firstElementChild as HTMLElement).style.transform = `scaleX(${c.now > 30 ? 1 : Math.max(0, 1 - c.rest / c.wait).toFixed(3)})`;
  }
  /** The end of a chain, good or bad. */
  ended(text: string, points: number, good: boolean) { this.skill.hidden = false; this.skill.className = `skill ${good ? "bank" : "lost"}`; this.skillAt = ""; fill(this.skill, h("span", null, text), h("b", null, `${good ? "+" : ""}${points.toLocaleString("en-GB")}`)); this.skillFor = this.time + 1.5; }
  setup(drive: Drive, s: Settings) {
    this.dial.setup(200, s.unit === "kmh" ? (drive.me.sim.car.spec.drag < 0.62 ? 260 : 220) : 140, drive.me.sim.car.spec.redline, s.unit);
    const touch = s.touch === "on" || (s.touch === "auto" && (matchMedia("(pointer: coarse)").matches || drive.input.device === "touch"));
    this.root.classList.toggle("touch", touch); this.pads.root.hidden = !touch; if (!touch) drive.input.touch.active = false;
  }
  call(text: string, small = "", hold = 1.6) { fill(this.word, text, small && h("small", null, small)); this.word.classList.remove("on"); void this.word.offsetWidth; this.word.classList.add("on"); this.until = this.time + hold; }
  hush() { this.until = 0; fill(this.word); }
  slip(html: string) { if (html === this.boardText) return; this.boardText = html; this.board.innerHTML = html; this.board.hidden = !html; }
  question(text: string, button: string, go: () => void) { if (this.ask.dataset.q === text) return; this.ask.dataset.q = text; fill(this.ask, h("p", null, text), h("button", { class: "enamel small", onclick: go }, button, h("kbd", null, "Enter"))); }
  noQuestion() { if (this.ask.dataset.q) { delete this.ask.dataset.q; fill(this.ask); } }
  /** A bar of tape that fills: tyre heat, a combo, the time that is left. */
  gauge(name: string, v: number, good: [number, number] | null = null) { this.meter.hidden = false; fill(this.meter, h("span", null, name), h("i", null, good && h("u", { style: `left:${good[0] * 100}%;width:${(good[1] - good[0]) * 100}%` }), h("b", { style: `left:${Math.max(0, Math.min(1, v)) * 100}%` }))); }
  private beat = 0;
  update(drive: Drive, dt: number, marks: Mark[]) {
    this.time += dt; const s = drive.me.sim, [x, , z] = drive.me.position.toArray(), f = drive.me.rotation, heading = Math.atan2(2 * (f.x * f.z + f.y * f.w), 1 - 2 * (f.x ** 2 + f.y ** 2));
    if (this.until && this.time > this.until) { this.until = 0; fill(this.word); }
    this.dial.draw(speedOf(s.body), rpmOf(s.car), s.car.gear, dt, s.car.harm.steering > 0.25 || s.car.harm.cooling > 0.45 || Math.max(...s.car.harm.suspension) > 0.35);
    if (this.beat++ % LIGHT[drive.stage.light].map === 0) this.mini.draw(x, z, heading, [...marks, { x, z, heading, kind: "me" }]);
  }
}

/** The big map. A tap puts a flag there and the way is drawn on the small one. */
export function mapSheet(land: Land, marks: () => (Mark & { name?: string })[], way: P[] | null, go: (p: P | null) => void, more: () => HTMLElement | null = () => null): Sheet {
  const s = sheet("Saltmarrow", (body) => {
    const c = document.createElement("canvas"); c.width = c.height = 1000; c.className = "bigmap"; c.setAttribute("role", "img"); c.setAttribute("aria-label", "Map of the island");
    const x = c.getContext("2d")!, k = 1000 / SIZE; x.drawImage(island(land), 0, 0, 1000, 1000);
    const at = (p: P): P => [(SIZE / 2 - p[0]) * k, (SIZE / 2 - p[1]) * k];
    if (way) { x.beginPath(); for (const p of way) x.lineTo(...at(p)); x.lineWidth = 6; x.strokeStyle = "#a3271fcc"; x.lineJoin = "round"; x.stroke(); }
    x.font = '700 21px "Courier Prime", monospace'; x.textAlign = "center";
    for (const m of marks()) { const [a, b] = at([m.x, m.z]); x.save(); x.translate(a, b); drawMark(x, m, m.kind === "me" ? 17 : 13); x.restore(); if (m.name) { const left = a > 860, right = a < 140; x.textAlign = left ? "right" : right ? "left" : "center"; x.lineWidth = 5; x.strokeStyle = "#efe6d2"; x.strokeText(m.name, a, b + 32); x.fillStyle = "#22262b"; x.fillText(m.name, a, b + 32); } }
    c.addEventListener("click", (e) => { const r = c.getBoundingClientRect(); go([SIZE / 2 - ((e.clientX - r.left) / r.width) * SIZE, SIZE / 2 - ((e.clientY - r.top) / r.height) * SIZE]); s.close(); });
    const places = marks().filter((m) => m.name);
    body.append(h("div", { class: "mapbox" }, c, h("div", { class: "stack" }, h("p", { class: "quiet" }, "Touch the map, or choose a place. The way is drawn on the small map."), more(), ...places.map((m) => h("button", { class: "tape", onclick: () => { go([m.x, m.z]); s.close(); } }, m.name!)), way && h("button", { class: "tape", onclick: () => { go(null); s.close(); } }, "Take the flag away"))));
  }, { kind: "wide" });
  return s;
}
