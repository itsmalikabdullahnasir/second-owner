import type { Car, Controls } from "../../shared/vehicle.ts";

export const ACTIONS = ["throttle", "brake", "left", "right", "handbrake", "up", "down", "camera", "reset", "lights", "horn", "look", "pause", "map", "rewind"] as const;
export type Action = (typeof ACTIONS)[number];
export const KEYS: Record<Action, string[]> = {
  throttle: ["KeyW", "ArrowUp"], brake: ["KeyS", "ArrowDown"], left: ["KeyA", "ArrowLeft"], right: ["KeyD", "ArrowRight"], handbrake: ["Space"],
  up: ["KeyE", "ShiftLeft"], down: ["KeyQ", "ControlLeft"], camera: ["KeyC"], reset: ["KeyR"], lights: ["KeyL"], horn: ["KeyH"], look: ["KeyB"], pause: ["Escape", "KeyP"], map: ["KeyM"], rewind: ["KeyZ", "Backspace"],
};
export interface Touch { steer: number; throttle: number; brake: number; handbrake: number; active: boolean }

/** Keyboard, gamepad and touch become the same six numbers. */
export class Input {
  keys = KEYS;
  touch: Touch = { steer: 0, throttle: 0, brake: 0, handbrake: 0, active: false };
  private held = new Set<string>();
  private pressed = new Set<Action>();
  private buttons: boolean[] = [];
  private padBack = false;
  /** The round arrow on the glass, held down. */
  backTouch = false;
  get rewinding() { return this.down("rewind") || this.padBack || this.backTouch; }
  private steer = 0;
  private pedal = 0;
  device: "keys" | "pad" | "touch" = "keys";
  enabled = true;

  constructor(target: Window = window) {
    target.addEventListener("keydown", (e) => {
      if (!this.enabled || (e.target as HTMLElement)?.matches?.("input, textarea, select")) return;
      if (e.repeat) { if (this.owns(e.code)) e.preventDefault(); return; }
      this.held.add(e.code);
      this.device = "keys";
      for (const a of ACTIONS) if (this.keys[a].includes(e.code)) { this.pressed.add(a); if (e.code.startsWith("Arrow") || e.code === "Space" || e.code === "Backspace") e.preventDefault(); }
    });
    target.addEventListener("keyup", (e) => this.held.delete(e.code));
    target.addEventListener("blur", () => this.held.clear());
  }
  private owns = (code: string) => ACTIONS.some((a) => this.keys[a].includes(code));
  down(a: Action) { return this.keys[a].some((k) => this.held.has(k)); }
  /** True once for each press. */
  hit(a: Action) { return this.pressed.delete(a); }
  clear() { this.held.clear(); this.pressed.clear(); this.steer = this.pedal = 0; }

  private pad() {
    for (const p of navigator.getGamepads?.() ?? []) if (p && p.connected && p.axes.length >= 2) return p;
    return null;
  }

  read(out: Controls, car: Car, speed: number, slide: number, dt: number): Controls {
    const s = car.spec, v = Math.max(0, Math.abs(speed));
    // As much lock as the front tyres can use at this speed, so that a full press is never a mistake by itself.
    const useful = Math.min(s.steer, Math.atan(((s.a + s.b) * 9.2) / Math.max(1, v * v)) + s.peak[1] * 0.95) / s.steer;
    const p = this.pad();
    let want = 0, throttle = 0, brake = 0, handbrake = 0, up = false, down = false, direct = false;
    if (p) {
      const dead = (x: number) => (Math.abs(x) < 0.09 ? 0 : (x - Math.sign(x) * 0.09) / 0.91), x = dead(p.axes[0]), b = (i: number) => p.buttons[i]?.value ?? 0;
      if (Math.abs(x) > 0 || b(6) > 0.03 || b(7) > 0.03 || p.buttons.some((q) => q.pressed)) this.device = "pad";
      if (this.device === "pad") {
        want = -Math.sign(x) * Math.abs(x) ** 1.5; throttle = b(7); brake = b(6); handbrake = b(0); up = b(5) > 0.5; down = b(4) > 0.5; direct = true;
        const once = (i: number, a: Action) => { const now = b(i) > 0.5; if (now && !this.buttons[i]) this.pressed.add(a); this.buttons[i] = now; };
        once(3, "camera"); once(8, "reset"); once(9, "pause"); once(12, "lights"); once(2, "horn"); once(1, "rewind"); this.padBack = b(1) > 0.5;
      }
    }
    if (this.touch.active) { this.device = "touch"; want = this.touch.steer; throttle = this.touch.throttle; brake = this.touch.brake; handbrake = this.touch.handbrake; direct = true; }
    if (this.device === "keys") {
      want = (this.down("left") ? 1 : 0) - (this.down("right") ? 1 : 0);
      throttle = this.down("throttle") ? 1 : 0; brake = this.down("brake") ? 1 : 0; handbrake = this.down("handbrake") ? 1 : 0; up = this.down("up"); down = this.down("down");
    }
    // Steering into a slide may use the whole lock.
    const into = Math.sign(want) === Math.sign(slide) && Math.abs(slide) > 0.12;
    const target = want * (into ? Math.min(1, useful + Math.abs(slide) * 1.4) : useful);
    const back = Math.abs(target) < Math.abs(this.steer) || Math.sign(target) !== Math.sign(this.steer);
    const rate = direct ? 7 : back ? 3.6 / (1 + v * 0.012) : (1.1 + 1.9 * useful) / (1 + v * 0.006);
    this.steer += Math.max(-rate * dt, Math.min(rate * dt, target - this.steer));
    // A key is a foot that presses quickly, not a switch.
    this.pedal += Math.max(-dt * 9, Math.min(dt * 5, throttle - this.pedal));
    out.steer = this.steer; out.throttle = direct ? throttle : this.pedal; out.brake = brake; out.handbrake = handbrake; out.shift = up ? 1 : down ? -1 : 0;
    return out;
  }
}
