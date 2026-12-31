import * as THREE from "three";
import type { Weather as Sky } from "../../shared/game/events.ts";
import { rng } from "../../shared/world/town.ts";
import type { SkyPlan, WorldView } from "./world.ts";

/** Skies that no photograph gives us: painted for the evening and for the night. */
export function paintSky(kind: "night" | "dusk"): THREE.Texture {
  const W = 2048, H = 1024, c = document.createElement("canvas"); c.width = W; c.height = H; const x = c.getContext("2d")!, r = rng(kind === "night" ? 5 : 9), g = x.createLinearGradient(0, 0, 0, H * 0.53);
  if (kind === "night") { g.addColorStop(0, "#0a1020"); g.addColorStop(0.55, "#131d33"); g.addColorStop(0.9, "#26324a"); g.addColorStop(1, "#3a4358"); } else { g.addColorStop(0, "#34507c"); g.addColorStop(0.45, "#7b86a4"); g.addColorStop(0.75, "#d19a84"); g.addColorStop(0.93, "#f3a65e"); g.addColorStop(1, "#f7c98a"); }
  x.fillStyle = g; x.fillRect(0, 0, W, H); x.fillStyle = kind === "night" ? "#0c1018" : "#3b3836"; x.fillRect(0, H * 0.515, W, H);
  if (kind === "night") for (let k = 0; k < 1500; k++) { const y = r() ** 1.2 * H * 0.47, s = r() ** 5 * 1.7 + 0.45; x.globalAlpha = 0.25 + r() * 0.75 * (1 - y / (H * 0.6)); x.fillStyle = r() < 0.2 ? "#ffe0bd" : "#dfe9ff"; x.beginPath(); x.arc(r() * W, y, s, 0, 7); x.fill(); }
  x.globalAlpha = 1;
  // Long, torn clouds near the horizon.
  x.filter = "blur(9px)";
  for (let k = 0; k < (kind === "night" ? 34 : 60); k++) { const y = H * (0.28 + 0.2 * r()), w = 90 + r() * 330, a = r() * W; x.globalAlpha = 0.10 + r() * 0.18; x.fillStyle = kind === "night" ? "#4a5670" : y > H * 0.4 ? "#7c4a52" : "#c99a94"; for (let q = 0; q < 6; q++) { x.beginPath(); x.ellipse(a + (r() - 0.5) * w, y + (r() - 0.5) * 16, w * 0.3 * (0.4 + r()), 4 + r() * 9, 0, 0, 7); x.fill(); } }
  x.filter = "none"; x.globalAlpha = 1;
  const mx = W * (kind === "night" ? 0.30 : 0.62), my = H * (kind === "night" ? 0.27 : 0.492), glow = x.createRadialGradient(mx, my, 2, mx, my, kind === "night" ? 120 : 420); glow.addColorStop(0, kind === "night" ? "#cfdcf580" : "#fff0c8"); glow.addColorStop(0.12, kind === "night" ? "#9fb4da38" : "#ffd08ab0"); glow.addColorStop(1, "#0000"); x.fillStyle = glow; x.fillRect(0, 0, W, H * 0.516);
  if (kind === "night") { x.fillStyle = "#f3f0e2"; x.beginPath(); x.arc(mx, my, 11, 0, 7); x.fill(); x.fillStyle = "#1a2438"; x.beginPath(); x.arc(mx + 6, my - 3, 10, 0, 7); x.fill(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.mapping = THREE.EquirectangularReflectionMapping; t.minFilter = THREE.LinearFilter; t.generateMipmaps = false; return t;
}
const at = (u: number, v: number): [number, number, number] => { const a = (u - 0.5) * Math.PI * 2, e = (0.5 - v) * Math.PI; return [Math.cos(a) * Math.cos(e), Math.sin(e), Math.sin(a) * Math.cos(e)]; };
const base = { turn: 0, background: 0.25 };
export const PLANS: Record<string, SkyPlan> = {
  night: { ...base, file: "night", sun: at(0.30, 0.27), colour: 0x9fb8ec, power: 0.75, ambient: 0.9, fog: 0.0011, fogColour: 0x18202f, exposure: 1.55, warm: 0.15 },
  dusk: { ...base, file: "dusk", sun: at(0.62, 0.44), colour: 0xffa45c, power: 4.2, ambient: 1.25, fog: 0.0008, fogColour: 0xb58f80, exposure: 1.3, warm: 0.85 },
  rain: { ...base, background: 0.8, file: "overcast", sun: [0.8, 0.5, 0.45], colour: 0xdfe8ee, power: 0.5, ambient: 1.35, fog: 0.0024, fogColour: 0x8f9aa2, exposure: 1.25, warm: 0.1 },
  fog: { ...base, background: 0.9, file: "overcast", sun: [0.8, 0.5, 0.45], colour: 0xe6edf2, power: 0.5, ambient: 1.6, fog: 0.0125, fogColour: 0xa9b3b8, exposure: 1.25, warm: 0.15 },
  dust: { ...base, background: 0.8, file: "overcast", sun: [0.6, 0.6, 0.45], colour: 0xffd49a, power: 2.6, ambient: 1.4, fog: 0.0058, fogColour: 0xb59b72, exposure: 1.25, warm: 1 },
};

/** Rain that always falls around the eye. */
export class Rain {
  mesh: THREE.LineSegments; amount = 0;
  private u = { eye: { value: new THREE.Vector3() }, time: { value: 0 }, push: { value: new THREE.Vector3() }, alpha: { value: 0 } };
  constructor(n: number) {
    const p = new Float32Array(n * 6), end = new Float32Array(n * 2), r = rng(3); for (let k = 0; k < n; k++) { const a = [r(), r(), r()]; p.set([...a, ...a], k * 6); end[k * 2 + 1] = 1; }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(p, 3)); g.setAttribute("end", new THREE.BufferAttribute(end, 1));
    this.mesh = new THREE.LineSegments(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: this.u,
      vertexShader: "attribute float end; uniform vec3 eye, push; uniform float time; varying float a; void main() { vec3 box = vec3( 26., 15., 26. ); vec3 fall = vec3( 1.5, -13. - 5. * position.x, .8 ); vec3 p = position * box + fall * time; p = mod( p - eye + box * .5, box ) - box * .5 + eye; p -= ( fall - push ) * .022 * end; a = ( 1. - end * .8 ) * smoothstep( 13., 4., distance( p, eye ) ) * smoothstep( .35, 1.4, distance( p, eye ) ); gl_Position = projectionMatrix * viewMatrix * vec4( p, 1. ); }",
      fragmentShader: "varying float a; uniform float alpha; void main() { gl_FragColor = vec4( .74, .80, .85, a * alpha ); }" }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 7; this.mesh.visible = false;
  }
  update(eye: THREE.Vector3, v: number[], dt: number) { this.mesh.visible = this.amount > 0.05; this.u.eye.value.copy(eye); this.u.push.value.set(v[0], v[1], v[2]); this.u.time.value += dt; this.u.alpha.value = 0.42 * this.amount; }
}

export async function setWeather(w: WorldView, s: Sky, hour: number): Promise<number> {
  const dusk = !s.night && hour >= 18 && (s.sky === "clear" || s.sky === "cloud"), name = s.night ? "night" : dusk ? "dusk" : s.sky;
  let p = PLANS[name] ?? (await import("./world.ts")).SKIES[s.sky === "cloud" ? "overcast" : "clear"];
  if (s.night && s.sky !== "clear") p = { ...p, power: 0.25, fog: s.sky === "fog" ? 0.013 : s.sky === "dust" ? 0.006 : 0.0026, fogColour: s.sky === "dust" ? 0x2a241c : 0x1c232c };
  await w.setSky(p);
  w.weather.wet.value = s.wet; w.weather.night.value = s.night ? 1 : dusk ? 0.55 : s.sky === "fog" || s.sky === "rain" ? 0.25 : 0;
  return s.night ? 1 : dusk ? 0.7 : s.sky === "fog" ? 0.7 : s.sky === "rain" || s.sky === "dust" ? 0.45 : 0;
}
