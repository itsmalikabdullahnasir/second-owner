import type { Land } from "../../shared/world/land.ts";
import type { P } from "../../shared/world/layout.ts";
import { AREAS, SIZE } from "../../shared/world/layout.ts";

const PX = 0.5;
let sheet: HTMLCanvasElement | null = null;
/** The whole island as a printed map. North is up, west is left. */
export function island(land: Land): HTMLCanvasElement {
  if (sheet) return sheet;
  const c = document.createElement("canvas"), n = SIZE * PX; c.width = c.height = n; const x = c.getContext("2d")!, img = x.createImageData(n, n), N = Math.round(Math.sqrt(land.height.length)), cell = SIZE / (N - 1);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const wx = SIZE / 2 - i / PX, wz = SIZE / 2 - j / PX, a = Math.min(N - 2, Math.floor((wx + SIZE / 2) / cell)), b = Math.min(N - 2, Math.floor((wz + SIZE / 2) / cell)), h = land.height[b * N + a], e = land.height[b * N + a + 1] - h, k = (j * n + i) * 4;
    // Land in paper tones, a line every eight metres of height, the sea in rule blue.
    let r = 224, g = 213, bl = 184; if (h < 0.35) { r = 157; g = 180; bl = 196; } else { const line = Math.abs(((h / 8) % 1) - 0.5) > 0.47 ? 18 : 0, light = Math.max(-14, Math.min(14, e * 16)); r += light - line; g += light - line; bl += light - line; }
    img.data[k] = r; img.data[k + 1] = g; img.data[k + 2] = bl; img.data[k + 3] = 255;
  }
  x.putImageData(img, 0, 0);
  const at = (px: number, pz: number): P => [(SIZE / 2 - px) * PX, (SIZE / 2 - pz) * PX], path = (f: (k: number) => P, count: number, closed = false) => { x.beginPath(); for (let k = 0; k < count; k++) x.lineTo(...f(k)); if (closed) x.closePath(); };
  x.fillStyle = "#c9bd9d"; for (const a of AREAS) { path((k) => at(...a.outline[k]), a.outline.length, true); x.fill(); }
  x.lineJoin = x.lineCap = "round";
  for (const [w, colour] of [[3.4, "#5d5a50"], [0, ""]] as const) for (const r of land.roads) { path((k) => at(r.x[k], r.z[k]), r.count, r.closed); x.lineWidth = Math.max(2, r.plan.half * 2 * PX) + (w ? w - 1 : -0.4); x.strokeStyle = colour || (r.plan.surface === "gravel" || r.plan.surface === "sand" ? "#d6c08c" : "#fbf6e9"); x.stroke(); }
  return (sheet = c);
}
export interface Mark { x: number; z: number; kind: "me" | "car" | "goal" | "home" | "find" | "rival" | "job" | "feat" | "gull"; stars?: number; heading?: number; colour?: string }
export function drawMark(x: CanvasRenderingContext2D, m: Mark, s: number) {
  x.save(); x.lineWidth = 2; x.strokeStyle = "#22262b";
  if (m.kind === "me" || m.kind === "car") { x.rotate(-(m.heading ?? 0)); x.fillStyle = m.kind === "me" ? "#a3271f" : m.colour ?? "#f4ecd8"; x.beginPath(); x.moveTo(0, -s); x.lineTo(s * 0.7, s * 0.8); x.lineTo(0, s * 0.4); x.lineTo(-s * 0.7, s * 0.8); x.closePath(); }
  else if (m.kind === "goal") { x.fillStyle = "#a3271f"; x.beginPath(); x.moveTo(0, s * 0.9); x.lineTo(0, -s); x.lineTo(s, -s * 0.5); x.lineTo(0, 0); x.closePath(); }
  else if (m.kind === "home") { x.fillStyle = "#1f4d3f"; x.beginPath(); x.moveTo(-s * 0.8, s * 0.8); x.lineTo(-s * 0.8, -s * 0.1); x.lineTo(0, -s); x.lineTo(s * 0.8, -s * 0.1); x.lineTo(s * 0.8, s * 0.8); x.closePath(); }
  else if (m.kind === "gull") { x.strokeStyle = "#22262b"; x.lineWidth = s * 0.62; x.lineCap = x.lineJoin = "round"; const wing = () => { x.beginPath(); x.moveTo(-s, -s * 0.1); x.quadraticCurveTo(-s * 0.5, -s * 0.8, 0, s * 0.25); x.quadraticCurveTo(s * 0.5, -s * 0.8, s, -s * 0.1); x.stroke(); }; wing(); x.strokeStyle = "#fff"; x.lineWidth = s * 0.3; wing(); x.restore(); return; }
  else if (m.kind === "feat") { x.fillStyle = m.colour ?? "#a3271f"; x.beginPath(); x.arc(0, 0, s * 0.86, 0, 7); x.fill(); x.stroke(); x.fillStyle = (m.stars ?? 0) >= 3 ? "#ffd75e" : "#f4ecd8"; x.beginPath(); for (let k = 0; k < 10; k++) { const a = -Math.PI / 2 + (k * Math.PI) / 5, q = s * (k % 2 ? 0.27 : 0.62); x.lineTo(Math.cos(a) * q, Math.sin(a) * q); } x.closePath(); x.fill(); x.restore(); return; }
  else { x.fillStyle = m.kind === "find" ? "#e2cf9c" : m.kind === "job" ? "#9db4c4" : m.colour ?? "#fff"; x.beginPath(); if (m.kind === "rival") x.arc(0, 0, s * 0.8, 0, 7); else if (m.kind === "job") x.rect(-s * 0.7, -s * 0.7, s * 1.4, s * 1.4); else { x.moveTo(0, -s); x.lineTo(s, 0); x.lineTo(0, s); x.lineTo(-s, 0); x.closePath(); } }
  x.fill(); x.stroke(); if (m.kind === "find") { x.fillStyle = "#22262b"; x.font = `700 ${s * 1.5}px "Courier Prime", monospace`; x.textAlign = "center"; x.textBaseline = "middle"; x.fillText("?", 0, 1); } x.restore();
}
/** The round map beside the wheel: turns with the car. */
export class Mini {
  canvas = document.createElement("canvas"); way: P[] | null = null; private x = this.canvas.getContext("2d")!; private land: Land; zoom = 0.75;
  constructor(land: Land) { this.land = land; this.canvas.className = "mini"; this.canvas.width = this.canvas.height = 300; this.canvas.setAttribute("aria-hidden", "true"); }
  draw(px: number, pz: number, heading: number, marks: Mark[]) {
    const x = this.x, R = 150, z = this.zoom; x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, 300, 300); x.save(); x.beginPath(); x.arc(R, R, R, 0, 7); x.clip(); x.fillStyle = "#9db4c4"; x.fillRect(0, 0, 300, 300); x.translate(R, R * 1.25); x.rotate(heading); const k = z / PX;
    x.drawImage(island(this.land), -(SIZE / 2 - px) * PX * k, -(SIZE / 2 - pz) * PX * k, SIZE * PX * k, SIZE * PX * k);
    if (this.way) { x.beginPath(); for (const p of this.way) x.lineTo((px - p[0]) * z, (pz - p[1]) * z); x.lineWidth = 7; x.lineJoin = "round"; x.strokeStyle = "#a3271fcc"; x.stroke(); }
    x.restore();
    for (const m of marks) { const dx = (px - m.x) * z, dz = (pz - m.z) * z, c = Math.cos(heading), s = Math.sin(heading); let a = dx * c - dz * s, b = dx * s + dz * c + R * 0.25; const l = Math.hypot(a, b); if (l > R - 16) { if (m.kind === "car") continue; a *= (R - 16) / l; b *= (R - 16) / l; } x.save(); x.translate(R + a, R + b); drawMark(x, { ...m, heading: (m.heading ?? 0) - heading }, m.kind === "me" ? 15 : 12); x.restore(); }
  }
}
