import * as THREE from "three";
import { FEATS, KIND, starsFor, UNIT, type Feat } from "../../shared/game/feats.ts";
import type { State } from "../../shared/game/career.ts";
import { FeatWatch } from "../../shared/game/watchfeats.ts";
import { heightAt, type Land } from "../../shared/world/land.ts";
import { RAMP, rise, type Ramp } from "../../shared/world/ramps.ts";
import type { Mark } from "./map.ts";

const paint = (w: number, h: number, f: (x: CanvasRenderingContext2D) => void) => { const c = document.createElement("canvas"); c.width = w; c.height = h; f(c.getContext("2d")!); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };
export const starPath = (x: CanvasRenderingContext2D, cx: number, cy: number, r: number) => { x.beginPath(); for (let k = 0; k < 10; k++) { const a = -Math.PI / 2 + (k * Math.PI) / 5, q = k % 2 ? r * 0.45 : r; x.lineTo(cx + Math.cos(a) * q, cy + Math.sin(a) * q); } x.closePath(); };
const INK = "#22262b", CREAM = "#f4ecd8", COLOUR: Record<Feat["kind"], string> = { trap: "#a3271f", drift: "#2f5d8a", jump: "#c9781c", run: "#1f6a4a" };
export const say = (f: Feat, v: number) => `${Math.round(v).toLocaleString("en-GB")} ${UNIT[f.kind]}`;

/** The challenges as things that stand beside the road: painted boards, a camera box, gates and ramps of planks. */
export class Challenges {
  group = new THREE.Group(); watch: FeatWatch; private boards = new Map<string, { draw: () => void; map: THREE.CanvasTexture }>(); private land: Land; private state: () => State;
  constructor(land: Land, ramps: Ramp[], state: () => State) {
    this.land = land; this.state = state; this.watch = new FeatWatch(land, ramps); const wood = new THREE.MeshStandardMaterial({ color: 0x6d5a44, roughness: 0.9 }), pole = new THREE.CylinderGeometry(0.045, 0.055, 2.5, 7).translate(0, 1.25, 0), poles: [number, number, number][] = [];
    for (const s of this.watch.list) {
      const n = s.x.length - 1, ends: [number, 1 | -1][] = s.feat.kind === "trap" ? [[1, 1], [1, -1]] : [[0, 1], [n, -1]];
      for (const [k, way] of ends) {
        const a = Math.max(0, Math.min(n - 1, k)), dx = (s.x[a + 1] - s.x[a]) * way, dz = (s.z[a + 1] - s.z[a]) * way, l = Math.hypot(dx, dz), side = -(s.half + 2.2), x = s.x[k] + (dz / l) * side, z = s.z[k] - (dx / l) * side, turn = Math.atan2(-dx, -dz);
        const b = this.board(s.feat); b.position.set(x, heightAt(land, x, z) + 2.3, z); b.rotation.y = turn; this.group.add(b); for (const o of [-0.95, 0.95]) poles.push([x + Math.cos(turn) * o, heightAt(land, x, z) - 0.1, z - Math.sin(turn) * o]);
        if (s.feat.kind === "trap" && way === 1) { const box = this.camera(); const q = s.half + 1.7, bx = s.x[k] + (dz / l) * q + (dx / l) * 5, bz = s.z[k] - (dx / l) * q + (dz / l) * 5; box.position.set(bx, heightAt(land, bx, bz), bz); box.rotation.y = turn; this.group.add(box); }
        if (way === 1 || s.feat.kind !== "trap") this.group.add(this.stripe(s.x[k], s.z[k], Math.atan2(dx, dz), s.half, COLOUR[s.feat.kind]));
      }
    }
    for (const r of ramps) {
      this.group.add(this.ramp(r)); const back = 7, side = RAMP.half + 2.4, x = r.x - r.sin * back + r.cos * side, z = r.z - r.cos * back - r.sin * side, turn = r.turn + Math.PI; const b = this.board(r.feat); b.position.set(x, heightAt(land, x, z) + 2.3, z); b.rotation.y = turn; this.group.add(b);
      for (const o of [-0.95, 0.95]) poles.push([x + Math.cos(turn) * o, heightAt(land, x, z) - 0.1, z - Math.sin(turn) * o]);
    }
    const all = new THREE.InstancedMesh(pole, wood, poles.length), m = new THREE.Matrix4(); poles.forEach((p, k) => all.setMatrixAt(k, m.makeTranslation(...p))); all.castShadow = true; all.computeBoundingSphere(); this.group.add(all);
  }
  /** A painted board: what it is, its name, what it asks for and how many stars it has given. */
  private board(f: Feat) {
    let b = this.boards.get(f.id);
    if (!b) {
      const draw = (x: CanvasRenderingContext2D) => {
        const best = this.state().feats?.[f.id] ?? 0, got = starsFor(f, best); x.fillStyle = CREAM; x.fillRect(0, 0, 512, 256); x.fillStyle = COLOUR[f.kind]; x.fillRect(0, 0, 512, 66); x.fillStyle = CREAM; x.font = "46px 'League Gothic', sans-serif"; x.textBaseline = "middle"; x.textAlign = "left"; x.fillText(KIND[f.kind].toUpperCase(), 20, 36);
        x.fillStyle = INK; x.font = "66px 'League Gothic', sans-serif"; x.fillText(f.name, 20, 112, 470); for (let k = 0; k < 3; k++) { starPath(x, 48 + k * 62, 192, 29); x.fillStyle = k < got ? "#d8a21c" : "#d5c9ab"; x.fill(); x.lineWidth = 3; x.strokeStyle = INK; x.stroke(); }
        x.fillStyle = INK; x.textAlign = "right"; x.font = "46px 'League Gothic', sans-serif"; x.fillText(got < 3 ? `next: ${say(f, f.stars[got]).replace(" on average", "")}` : `best: ${say(f, best).replace(" on average", "")}`, 494, 194, 290); x.strokeStyle = INK; x.lineWidth = 6; x.strokeRect(3, 3, 506, 250);
      };
      const c = document.createElement("canvas"); c.width = 512; c.height = 256; const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8; b = { map, draw: () => { draw(c.getContext("2d")!); map.needsUpdate = true; } }; b.draw(); this.boards.set(f.id, b);
    }
    const g = new THREE.Group(), face = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 1.2), new THREE.MeshStandardMaterial({ map: b.map, roughness: 0.6, emissive: 0xffffff, emissiveMap: b.map, emissiveIntensity: 0.12 })), back = new THREE.Mesh(new THREE.BoxGeometry(2.44, 1.24, 0.04), new THREE.MeshStandardMaterial({ color: 0x5a4c3c, roughness: 0.9 })); back.position.z = -0.03; back.castShadow = true; g.add(back, face); return g;
  }
  private camera() {
    const g = new THREE.Group(), grey = new THREE.MeshStandardMaterial({ color: 0xd9a520, roughness: 0.55 }), dark = new THREE.MeshStandardMaterial({ color: 0x1a1d20, roughness: 0.2, metalness: 0.4 }), foot = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 2.2, 8), dark), box = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.66, 0.42), grey), eye = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.06, 18).rotateX(Math.PI / 2), dark); this.flash = new THREE.Mesh(new THREE.PlaneGeometry(0.3, 0.14), new THREE.MeshBasicMaterial({ color: 0xf6f0dc }));
    foot.position.y = 1.1; box.position.y = 2.4; eye.position.set(0, 2.3, 0.22); this.flash.position.set(0, 2.58, 0.215); foot.castShadow = box.castShadow = true; g.add(foot, box, eye, this.flash); return g;
  }
  private flash!: THREE.Mesh;
  /** A painted band over the road that follows the ground. */
  private stripe(px: number, pz: number, h: number, half: number, colour: string) {
    const g = new THREE.PlaneGeometry(half * 2, 0.8, 8, 1).rotateX(-Math.PI / 2), p = g.getAttribute("position"), c = Math.cos(h), s = Math.sin(h); for (let i = 0; i < p.count; i++) { const a = p.getX(i), b = p.getZ(i), x = px + a * c + b * s, z = pz - a * s + b * c; p.setXYZ(i, x, heightAt(this.land, x, z) + 0.035, z); }
    const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: colour, transparent: true, opacity: 0.8, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -7, polygonOffsetUnits: -7 })); m.renderOrder = 1; return m;
  }
  /** Planks on trestles, with arrows that say how it is meant. */
  private ramp(r: Ramp) {
    const wood = paint(256, 512, (x) => { for (let k = 0; k < 22; k++) { const v = 104 + ((k * 37) % 26); x.fillStyle = `rgb(${v + 34},${v + 8},${v - 22})`; x.fillRect(0, k * 23.3, 256, 22); x.fillStyle = "#2b221a"; x.fillRect(0, k * 23.3 + 21.4, 256, 2); for (const n of [22, 128, 234]) { x.beginPath(); x.arc(n, k * 23.3 + 11, 1.8, 0, 7); x.fill(); } } x.globalAlpha = 0.86; x.fillStyle = CREAM; for (const y of [70, 210, 350]) { x.beginPath(); x.moveTo(128, y); x.lineTo(212, y + 74); x.lineTo(212, y + 110); x.lineTo(128, y + 38); x.lineTo(44, y + 110); x.lineTo(44, y + 74); x.fill(); } x.fillStyle = "#a3271f"; x.fillRect(0, 0, 256, 20); x.globalAlpha = 1; });
    const n = 14, top: number[] = [], uv: number[] = [], index: number[] = [], sides: number[] = [], sideIndex: number[] = [], at = (u: number, v: number, y: number) => [u * RAMP.long * r.sin + v * r.cos, y, u * RAMP.long * r.cos - v * r.sin];
    for (let k = 0; k <= n; k++) { const u = k / n, y = r.high * rise(u) + 0.02; for (const v of [-1, 1]) { top.push(...at(u, v * RAMP.half, y)); uv.push(v > 0 ? 0 : 1, u); sides.push(...at(u, v * RAMP.half, y), ...at(u, v * RAMP.half, Math.max(-0.5, y - 0.34))); } }
    for (let k = 0; k < n; k++) { const a = k * 2; index.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); const b = k * 4; sideIndex.push(b, b + 1, b + 4, b + 4, b + 1, b + 5, b + 2, b + 6, b + 3, b + 3, b + 6, b + 7); } const e = n * 4; sideIndex.push(e, e + 2, e + 1, e + 1, e + 2, e + 3);
    const make = (p: number[], i: number[], t?: number[]) => { const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(p, 3)); if (t) g.setAttribute("uv", new THREE.Float32BufferAttribute(t, 2)); g.setIndex(i); g.computeVertexNormals(); return g; };
    const g = new THREE.Group(), deck = new THREE.Mesh(make(top, index, uv), new THREE.MeshStandardMaterial({ map: wood, roughness: 0.85, side: THREE.DoubleSide })), beam = new THREE.MeshStandardMaterial({ color: 0x6b543c, roughness: 0.9, side: THREE.DoubleSide }), side = new THREE.Mesh(make(sides, sideIndex), beam);
    const legs: THREE.Matrix4[] = []; for (const u of [0.42, 0.62, 0.82, 0.97]) for (const v of [-0.92, 0, 0.92]) { const h = r.high * rise(u), [x, , z] = at(u, v * RAMP.half, 0); legs.push(new THREE.Matrix4().compose(new THREE.Vector3(x, h / 2 - 0.15, z), new THREE.Quaternion(), new THREE.Vector3(1, h + 0.3, 1))); }
    const leg = new THREE.InstancedMesh(new THREE.BoxGeometry(0.16, 1, 0.16), beam, legs.length); legs.forEach((m, k) => leg.setMatrixAt(k, m)); deck.castShadow = side.castShadow = leg.castShadow = deck.receiveShadow = true; g.add(deck, side, leg); g.position.set(r.x, r.foot, r.z); return g;
  }
  /** A board is painted anew when it has given a star. */
  fresh(id: string) { this.boards.get(id)?.draw(); }
  marks(x: number, z: number, far: number): Mark[] { const got = this.state().feats; return FEATS.filter((f) => Math.hypot(f.at[0] - x, f.at[1] - z) < far).map((f) => ({ x: f.at[0], z: f.at[1], kind: "feat" as const, colour: COLOUR[f.kind], stars: starsFor(f, got?.[f.id] ?? 0) })); }
  dispose() { this.group.removeFromParent(); this.group.traverse((o) => { if (o instanceof THREE.Mesh) { o.geometry.dispose(); for (const m of [o.material].flat() as THREE.MeshStandardMaterial[]) { m.map?.dispose(); m.dispose(); } } }); }
}
