import { h } from "../ui/dom.ts";
import type { Input } from "./input.ts";

/** Pedals and a wheel for the thumbs. */
export class Pads {
  root: HTMLElement; private on = new Map<HTMLElement, number>();
  constructor(input: Input) {
    const t = input.touch, knob = h("div", { class: "knob" }), pad = h("div", { class: "wheelpad", "aria-label": "Steering" }, knob);
    let id = -1, x0 = 0; const reach = () => Math.min(95, innerWidth * 0.17);
    const steer = (x: number) => { const v = Math.max(-1, Math.min(1, (x - x0) / reach())); t.steer = -Math.sign(v) * Math.abs(v) ** 1.35; knob.style.transform = `rotate(${v * 100}deg)`; };
    pad.addEventListener("pointerdown", (e) => { if (id >= 0) return; id = e.pointerId; pad.setPointerCapture(id); t.active = true; x0 = e.clientX; knob.style.left = `${Math.max(66, e.clientX)}px`; steer(e.clientX); e.preventDefault(); });
    pad.addEventListener("pointermove", (e) => { if (e.pointerId === id) steer(e.clientX); });
    const off = (e: PointerEvent) => { if (e.pointerId !== id) return; id = -1; t.steer = 0; knob.style.transform = ""; }; pad.addEventListener("pointerup", off); pad.addEventListener("pointercancel", off);
    const pedal = (name: string, cls: string, set: (v: number) => void) => { const b = h("div", { class: `pedal ${cls}`, role: "button", "aria-label": name }, name); const go = (v: boolean) => (e: PointerEvent) => { e.preventDefault(); t.active = true; if (v) { this.on.set(b, e.pointerId); b.setPointerCapture(e.pointerId); } else { if (this.on.get(b) !== e.pointerId) return; this.on.delete(b); } b.classList.toggle("on", v); set(v ? 1 : 0); }; b.addEventListener("pointerdown", go(true)); b.addEventListener("pointerup", go(false)); b.addEventListener("pointercancel", go(false)); return b; };
    this.root = h("div", { class: "pads" }, pad, pedal("Go", "gas", (v) => (t.throttle = v)), pedal("Brake", "brake", (v) => (t.brake = v)), pedal("Handbrake", "hand", (v) => (t.handbrake = v)));
    this.root.addEventListener("contextmenu", (e) => e.preventDefault());
  }
}
