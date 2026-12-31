import * as THREE from "three";

/** Drops, dust, sparks and spray mist: small things that fly for a moment. */
export class Bits {
  points: THREE.Points;
  private n = 900;
  private at = 0;
  private p = new Float32Array(this.n * 3);
  private v = new Float32Array(this.n * 3);
  private c = new Float32Array(this.n * 4);
  private s = new Float32Array(this.n);
  private life = new Float32Array(this.n);
  private all = new Float32Array(this.n).fill(1);
  private fall = new Float32Array(this.n);
  private grow = new Float32Array(this.n);
  constructor() {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(this.p, 3)); g.setAttribute("tint", new THREE.BufferAttribute(this.c, 4)); g.setAttribute("size", new THREE.BufferAttribute(this.s, 1));
    const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { high: { value: 900 } }, vertexShader: "attribute vec4 tint; attribute float size; varying vec4 vT; uniform float high; void main() { vT = tint; vec4 q = modelViewMatrix * vec4( position, 1. ); gl_Position = projectionMatrix * q; gl_PointSize = size * high / max( .2, -q.z ); }", fragmentShader: "varying vec4 vT; void main() { float d = length( gl_PointCoord - .5 ) * 2.; if ( d > 1. ) discard; gl_FragColor = vec4( vT.rgb, vT.a * ( 1. - d * d ) ); }" });
    this.points = new THREE.Points(g, m); this.points.frustumCulled = false; this.points.renderOrder = 6;
  }
  add(at: THREE.Vector3, v: THREE.Vector3, spread: number, colour: THREE.Color, alpha: number, size: number, life: number, fall = 9.8, grow = 0) {
    const k = this.at = (this.at + 1) % this.n, r = () => (Math.random() - 0.5) * 2 * spread;
    this.p.set([at.x, at.y, at.z], k * 3); this.v.set([v.x + r(), v.y + r(), v.z + r()], k * 3); this.c.set([colour.r, colour.g, colour.b, alpha], k * 4); this.s[k] = size; this.life[k] = this.all[k] = life * (0.6 + Math.random() * 0.7); this.fall[k] = fall; this.grow[k] = grow;
  }
  update(dt: number, high: number) {
    (this.points.material as THREE.ShaderMaterial).uniforms.high.value = high;
    for (let k = 0; k < this.n; k++) {
      if (this.life[k] <= 0) { this.s[k] = 0; continue; }
      this.life[k] -= dt; this.v[k * 3 + 1] -= this.fall[k] * dt; const drag = this.fall[k] < 1 ? Math.exp(-dt * 3) : 1;
      for (let j = 0; j < 3; j++) { this.v[k * 3 + j] *= drag; this.p[k * 3 + j] += this.v[k * 3 + j] * dt; }
      if (this.p[k * 3 + 1] < 0.01) { this.p[k * 3 + 1] = 0.01; this.v[k * 3 + 1] *= -0.25; }
      this.s[k] += this.grow[k] * dt; if (this.life[k] < this.all[k] * 0.5) this.c[k * 4 + 3] *= Math.exp(-dt * 5 / this.all[k]);
    }
    for (const a of ["position", "tint", "size"]) (this.points.geometry.getAttribute(a) as THREE.BufferAttribute).needsUpdate = true;
  }
}

const mat = (color: number, metalness = 0.1, roughness = 0.5) => new THREE.MeshStandardMaterial({ color, metalness, roughness });
/** The tool in the hand. Its tip is at the origin, the handle points along +z, away from the work. */
export function toolModel(kind: string, colour = "#a3271f"): THREE.Group {
  const g = new THREE.Group(), steel = mat(0xa8adb0, 0.9, 0.32), dark = mat(0x1b1d20, 0.1, 0.6), red = mat(0xa3271f, 0.1, 0.4);
  const add = (geo: THREE.BufferGeometry, m: THREE.Material, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.rotation.set(rx, ry, rz); o.castShadow = true; g.add(o); return o; };
  const rod = (r: number, l: number, r2 = r) => new THREE.CylinderGeometry(r, r2, l, 18).rotateX(Math.PI / 2);
  if (kind === "hose") { add(rod(0.014, 0.10, 0.008), mat(0xc9a227, 0.8, 0.3), 0, 0, 0.34); add(rod(0.02, 0.2), mat(0x2f6b4c), 0, 0, 0.5); }
  if (kind === "lance") { add(rod(0.009, 0.62), steel, 0, 0, 0.6); add(rod(0.016, 0.05, 0.01), dark, 0, 0, 0.28); add(new THREE.BoxGeometry(0.045, 0.06, 0.24), mat(0xe0b021), 0, 0, 1.0); add(new THREE.BoxGeometry(0.035, 0.15, 0.045), dark, 0, -0.09, 1.04, 0.3); }
  if (kind === "block") { add(new THREE.BoxGeometry(0.075, 0.125, 0.012), mat(0x8a5a35, 0, 0.95), 0, 0, 0.008); add(new THREE.BoxGeometry(0.07, 0.12, 0.034), mat(0xc79b62, 0, 0.7), 0, 0, 0.03); }
  if (kind === "grinder") { add(rod(0.062, 0.008), mat(0x6d5a48, 0.2, 0.9), 0, 0, 0.01); add(rod(0.03, 0.05), steel, 0, 0, 0.045); add(new THREE.CapsuleGeometry(0.034, 0.22, 6, 16), red, 0, -0.15, 0.075); add(new THREE.CapsuleGeometry(0.014, 0.09, 4, 12), dark, 0.09, 0, 0.06, 0, 0, Math.PI / 2); }
  if (kind === "can" || kind === "primer") { const c = kind === "primer" ? "#8d8880" : colour; add(new THREE.CylinderGeometry(0.033, 0.033, 0.17, 24), mat(new THREE.Color(c).getHex(), 0.2, 0.35), 0, -0.10, 0.2); add(new THREE.CylinderGeometry(0.02, 0.032, 0.018, 24), steel, 0, -0.006, 0.2); add(new THREE.CylinderGeometry(0.008, 0.008, 0.02, 12), mat(0xf4ecd8), 0, 0.012, 0.2); }
  if (kind === "gun") { add(rod(0.018, 0.13, 0.012), steel, 0, 0, 0.24); add(new THREE.BoxGeometry(0.03, 0.13, 0.04), steel, 0, -0.07, 0.3, 0.25); add(new THREE.CylinderGeometry(0.045, 0.04, 0.09, 24), mat(new THREE.Color(colour).getHex(), 0.3, 0.3), 0, 0.075, 0.24); add(new THREE.CylinderGeometry(0.047, 0.047, 0.012, 24), dark, 0, 0.125, 0.24); }
  if (kind === "cloth") { const c = add(new THREE.SphereGeometry(0.07, 18, 12), mat(0xd9b64a, 0, 0.95), 0, 0, 0.016); c.scale.set(1, 1.2, 0.32); }
  if (kind === "buffer") { add(rod(0.085, 0.03), mat(0xf0e6cc, 0, 1), 0, 0, 0.018); add(rod(0.04, 0.05), steel, 0, 0, 0.055); add(new THREE.CapsuleGeometry(0.038, 0.2, 6, 16), mat(0x2f5d8a), 0, -0.13, 0.095); }
  if (kind === "torch") { add(rod(0.004, 0.05, 0.007), steel, 0, 0, 0.03); add(rod(0.012, 0.09), mat(0xb87333, 0.9, 0.35), 0, 0, 0.09); add(rod(0.016, 0.18), dark, 0, -0.05, 0.21, 0.5); }
  if (kind === "hammer") { add(rod(0.018, 0.10, 0.02), steel, 0, 0, 0.06); add(new THREE.CylinderGeometry(0.011, 0.013, 0.3, 14), mat(0xb98a55, 0, 0.7), 0, -0.15, 0.07); }
  return g;
}
