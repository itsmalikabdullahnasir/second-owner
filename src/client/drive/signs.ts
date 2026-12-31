import * as THREE from "three";
import { heightAt, type Land } from "../../shared/world/land.ts";
import type { Track } from "../../shared/race/track.ts";

const paint = (w: number, h: number, f: (x: CanvasRenderingContext2D) => void) => { const c = document.createElement("canvas"); c.width = w; c.height = h; f(c.getContext("2d")!); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };
const flatMat = (map: THREE.Texture) => new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -7, polygonOffsetUnits: -7, fog: true });

/** Things that show the way: arrow boards at the bends, the line across the road, and paint marks that say when to brake. */
export class Signs {
  group = new THREE.Group();
  private line: THREE.InstancedMesh | null = null; private last = -1;
  land: Land; track: Track;
  constructor(land: Land, track: Track, helper: boolean) {
    this.land = land; this.track = track; const t = track;
    const spots: { k: number; left: boolean; b: number }[] = [];
    for (let k = 0; k < t.count; k++) { const b = Math.abs(t.bend[k]); if (b < 0.017) continue; let best = true; for (let q = -5; q <= 5; q++) if (Math.abs(t.bend[(k + q + t.count) % t.count]) > b) best = false; const l = spots[spots.length - 1]; if (best && (!l || k - l.k > 6)) spots.push({ k, left: t.bend[k] > 0, b }); }
    const board = paint(384, 96, (x) => { x.fillStyle = "#f4ecd8"; x.fillRect(0, 0, 384, 96); x.fillStyle = "#a3271f"; for (let q = 0; q < 4; q++) { const a = 10 + q * 94; x.beginPath(); x.moveTo(a + 40, 8); x.lineTo(a + 80, 8); x.lineTo(a + 40, 48); x.lineTo(a + 80, 88); x.lineTo(a + 40, 88); x.lineTo(a, 48); x.fill(); } });
    const g = new THREE.PlaneGeometry(2.5, 0.62), mat = new THREE.MeshStandardMaterial({ map: board, roughness: 0.6, side: THREE.FrontSide, emissive: 0xffffff, emissiveMap: board, emissiveIntensity: 0.10 }), back = new THREE.MeshStandardMaterial({ color: 0x5a5247, roughness: 0.9, side: THREE.BackSide }), faces = new THREE.InstancedMesh(g, mat, spots.length * 2), backs = new THREE.InstancedMesh(g, back, spots.length * 2), legs = new THREE.InstancedMesh(new THREE.BoxGeometry(0.07, 0.8, 0.07), new THREE.MeshStandardMaterial({ color: 0x4a4238, roughness: 0.9 }), spots.length * 4);
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0); let n = 0, l = 0;
    for (const s of spots) for (const ahead of [2, 5]) {
      // On the outside of the bend, turned towards those who arrive.
      const k = (s.k + ahead) % t.count, side = s.left ? -(t.right[k] + 2.1) : t.left[k] + 2.1, x = t.x[k] + t.dz[k] * side, z = t.z[k] - t.dx[k] * side, from = (s.k - 7 + t.count) % t.count, y = heightAt(land, x, z), a = Math.atan2(t.x[from] - x, t.z[from] - z);
      q.setFromAxisAngle(up, a); m.compose(new THREE.Vector3(x, y + 0.92, z), q, new THREE.Vector3(s.left ? 1 : -1, 1, 1)); if (!s.left) { q.setFromAxisAngle(up, a); const r = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), Math.PI); m.compose(new THREE.Vector3(x, y + 0.92, z), q.multiply(r), new THREE.Vector3(1, 1, 1)); }
      faces.setMatrixAt(n, m); backs.setMatrixAt(n++, m); for (const o of [-1, 1]) legs.setMatrixAt(l++, m.makeTranslation(x + Math.cos(a) * o, y + 0.35, z - Math.sin(a) * o));
    }
    faces.castShadow = legs.castShadow = true; for (const x of [faces, backs, legs]) { x.frustumCulled = false; this.group.add(x); }
    this.group.add(this.across(0));
    if (!t.closed) this.group.add(this.across(t.count - 1));
    if (helper) {
      const tex = paint(64, 64, (x) => { x.fillStyle = "#fff"; x.beginPath(); x.moveTo(6, 40); x.lineTo(32, 10); x.lineTo(58, 40); x.lineTo(58, 56); x.lineTo(32, 26); x.lineTo(6, 56); x.fill(); });
      this.line = new THREE.InstancedMesh(new THREE.PlaneGeometry(1.15, 1.15).rotateX(-Math.PI / 2).rotateY(Math.PI), flatMat(tex), 60); this.line.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(180), 3); this.line.frustumCulled = false; this.line.renderOrder = 2; this.group.add(this.line);
    }
  }
  /** Black and white squares over the whole road. */
  private across(k: number) {
    const t = this.track, w = Math.min(24, t.left[k] + t.right[k] + 1.6), tex = paint(256, 32, (x) => { x.fillStyle = "#eee7d6"; x.fillRect(0, 0, 256, 32); x.fillStyle = "#1b1d20"; for (let i = 0; i < 16; i++) for (let j = 0; j < 2; j++) if ((i + j) % 2) x.fillRect(i * 16, j * 16, 16, 16); });
    const g = new THREE.PlaneGeometry(w, 1.6, 12, 2).rotateX(-Math.PI / 2), p = g.getAttribute("position"), mid = (t.left[k] - t.right[k]) / 2, h = Math.atan2(t.dx[k], t.dz[k]), c = Math.cos(h), s = Math.sin(h);
    for (let i = 0; i < p.count; i++) { const a = p.getX(i) + mid, b = p.getZ(i), x = t.x[k] + a * c + b * s, z = t.z[k] - a * s + b * c; p.setXYZ(i, x, heightAt(this.land, x, z) + 0.035, z); }
    const m = new THREE.Mesh(g, flatMat(tex)); m.frustumCulled = false; m.renderOrder = 1; return m;
  }
  /** Shows the line ahead: open marks while the speed fits, tight red ones where it does not. */
  update(k: number, speed: number, limit: Float32Array) {
    const l = this.line, t = this.track; if (!l || k < 0) return; const at = Math.floor(k); if (at === this.last && Math.random() < 0.7) return; this.last = at;
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), red = new THREE.Color(1.5, 0.12, 0.06), pale = new THREE.Color(1.15, 1.02, 0.72); let n = 0;
    for (let i = 2; i < 32 && n < 58; i++) {
      const j = t.closed ? (at + i) % t.count : at + i; if (j >= t.count - 1) break; const d = i * 4, reach = Math.sqrt(Math.max(0, speed * speed - 2 * 1.5 * d)), hot = reach > limit[j] * 1.04, next = (j + 1) % t.count;
      for (const f of hot ? [0, 0.5] : i % 2 === 0 ? [0] : []) { const x = t.x[j] + (t.x[next] - t.x[j]) * f, z = t.z[j] + (t.z[next] - t.z[j]) * f, a = Math.atan2(t.dx[j], t.dz[j]), pitch = -Math.atan2(heightAt(this.land, x + t.dx[j], z + t.dz[j]) - heightAt(this.land, x - t.dx[j], z - t.dz[j]), 2); q.setFromEuler(e.set(pitch, a, 0, "YXZ")); m.compose(new THREE.Vector3(x, heightAt(this.land, x, z) + 0.06, z), q, new THREE.Vector3(hot ? 1.7 : 1.05, 1, hot ? 1.15 : 1.05)); l.setMatrixAt(n, m); l.setColorAt(n++, hot ? red : pale); }
    }
    l.count = n; l.instanceMatrix.needsUpdate = true; if (l.instanceColor) l.instanceColor.needsUpdate = true;
  }
  dispose() { this.group.traverse((o) => { if (o instanceof THREE.Mesh) { o.geometry.dispose(); (o.material as THREE.Material).dispose(); } }); }
}
/** A tall soft light over a place that matters. */
export function beacon(land: Land, x: number, z: number, colour = 0xa3271f): THREE.Group {
  const g = new THREE.Group(), y = heightAt(land, x, z), pole = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 3.4, 10), new THREE.MeshStandardMaterial({ color: 0xe8e0cc, roughness: 0.5 })), cloth = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 0.9, 10, 1), new THREE.MeshStandardMaterial({ color: colour, side: THREE.DoubleSide, roughness: 0.9, emissive: colour, emissiveIntensity: 0.25 })), ring = new THREE.Mesh(new THREE.RingGeometry(6.6, 7, 56).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xf4ecd8, transparent: true, opacity: 0.75, depthWrite: false, depthTest: true, polygonOffset: true, polygonOffsetFactor: -8 }));
  pole.position.y = 1.7; cloth.position.set(0.75, 2.9, 0); ring.position.y = 0.12; pole.castShadow = cloth.castShadow = true; g.add(pole, cloth, ring); g.position.set(x, y, z);
  const p = ring.geometry.getAttribute("position"); for (let k = 0; k < p.count; k++) p.setY(k, heightAt(land, x + p.getX(k), z + p.getZ(k)) - y);
  const c = cloth.geometry.getAttribute("position"); g.userData.wave = (t: number) => { for (let k = 0; k < c.count; k++) c.setZ(k, Math.sin(t * 5 - (c.getX(k) + 0.75) * 4) * 0.12 * (c.getX(k) + 0.75)); c.needsUpdate = true; }; return g;
}
