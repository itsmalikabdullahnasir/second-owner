import * as THREE from "three";
import { PANELS, type Car, type Coat as Design, type Panel, type Skin } from "../../shared/game/cars.ts";
import { hash } from "../../shared/game/random.ts";
import type { CarModel } from "../car.ts";
import { setCoat } from "../paint.ts";

const VERTEX = `varying vec3 vP; varying vec3 vN; varying vec2 vU; uniform mat4 place; uniform vec2 shift;
  void main() { vec4 p = place * vec4( position, 1.0 ); vP = p.xyz; vN = normalize( ( place * vec4( normal, 0.0 ) ).xyz ); vU = uv; gl_Position = vec4( uv * 2.0 - 1.0 + shift, 0.0, 1.0 ); }`;
const NOISE = `float h3( vec3 p ) { p = fract( p * 0.3183099 + 0.1 ); p *= 17.0; return fract( p.x * p.y * p.z * ( p.x + p.y + p.z ) ); }
  float n3( vec3 x ) { vec3 i = floor( x ), f = fract( x ); f = f * f * ( 3.0 - 2.0 * f );
    return mix( mix( mix( h3( i ), h3( i + vec3( 1, 0, 0 ) ), f.x ), mix( h3( i + vec3( 0, 1, 0 ) ), h3( i + vec3( 1, 1, 0 ) ), f.x ), f.y ), mix( mix( h3( i + vec3( 0, 0, 1 ) ), h3( i + vec3( 1, 0, 1 ) ), f.x ), mix( h3( i + vec3( 0, 1, 1 ) ), h3( i + vec3( 1, 1, 1 ) ), f.x ), f.y ), f.z ); }
  float cloud( vec3 p ) { return n3( p ) * 0.5 + n3( p * 2.1 + 3.7 ) * 0.3 + n3( p * 4.3 + 9.1 ) * 0.2; }`;
/** The same spots on the card and in the measuring points: how rusty a place is, 0 to 1. */
const SPOTS = `float spots( vec3 p, vec3 seed, float amount ) {
    float low = 1.0 - smoothstep( 0.15, 0.75, p.y );
    float v = cloud( p * 3.1 + seed ) + low * 0.12;
    return smoothstep( 0.80 - amount * 0.50, 0.90 - amount * 0.50, v ) * step( 0.02, amount ); }`;
const n3 = (() => {
  const fr = (v: number) => v - Math.floor(v), h = (x: number, y: number, z: number) => { x = fr(x * 0.3183099 + 0.1) * 17; y = fr(y * 0.3183099 + 0.1) * 17; z = fr(z * 0.3183099 + 0.1) * 17; return fr(x * y * z * (x + y + z)); };
  return (x: number, y: number, z: number) => { const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z), s = (f: number) => f * f * (3 - 2 * f), a = s(x - i), b = s(y - j), c = s(z - k), m = (p: number, q: number, t: number) => p + (q - p) * t; return m(m(m(h(i, j, k), h(i + 1, j, k), a), m(h(i, j + 1, k), h(i + 1, j + 1, k), a), b), m(m(h(i, j, k + 1), h(i + 1, j, k + 1), a), m(h(i, j + 1, k + 1), h(i + 1, j + 1, k + 1), a), b), c); };
})();
const smooth = (a: number, b: number, v: number) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
/** At least as many places to work on. */
const FEW = 26;
const spots = (x: number, y: number, z: number, seed: number[], amount: number) => {
  if (amount < 0.02) return 0;
  const c = (k: number, o: number) => n3((x * 3.1 + seed[0]) * k + o, (y * 3.1 + seed[1]) * k + o, (z * 3.1 + seed[2]) * k + o);
  return smooth(0.80 - amount * 0.5, 0.90 - amount * 0.5, c(1, 0) * 0.5 + c(2.1, 3.7) * 0.3 + c(4.3, 9.1) * 0.2 + (1 - smooth(0.15, 0.75, y)) * 0.12);
};

export type Brush = "wash" | "sand" | "fill" | "prime" | "paint" | "polish";
/** What one stroke takes away and what it leaves, per channel of the two pictures. */
const STROKES: Record<Brush, { off: [number[], number[]]; on: [number[], number[]] }> = {
  wash: { off: [[1, 0, 0, 0], [0, 0, 0, 0]], on: [[0, 0, 0, 0], [0, 0, 0, 0]] },
  sand: { off: [[1, 1, 0.5, 1], [1, 0.4, 0, 0]], on: [[0, 0, 0, 0], [0.12, 0, 0, 0]] },
  fill: { off: [[1, 1, 1, 1], [1, 0, 0, 0]], on: [[0, 0, 0, 0], [0, 0, 1, 0]] },
  prime: { off: [[0, 0, 0, 0], [1, 0, 0, 0]], on: [[0, 0, 0, 1], [0, 0, 0, 0]] },
  paint: { off: [[1, 1, 0, 0], [1, 0, 1, 0]], on: [[0, 0, 1, 0], [0, 0, 0, 1]] },
  polish: { off: [[1, 0, 0, 0], [1, 0, 0, 0]], on: [[0, 0, 0, 0], [0, 1, 0, 0]] },
};

/** A place on the body where the work is measured. */
export interface Probe { mesh: THREE.Mesh; at: THREE.Vector3; normal: THREE.Vector3; panel: Panel; need: number; done: number; thick: number }

interface Piece { mesh: THREE.Mesh; panel: Panel; base: THREE.Matrix4 }

/** The skin of one car: two pictures on the graphics card that the tools change. */
export class SkinView {
  layers: THREE.WebGLRenderTarget;
  finish: THREE.WebGLRenderTarget;
  pieces: Piece[] = [];
  probes: Probe[] = [];
  /** There was hardly anything to do, so the places are shown from the start. */
  few = false;
  private camera = new THREE.Camera();
  private scene = new THREE.Scene();
  private compose: THREE.ShaderMaterial[];
  private brush: THREE.ShaderMaterial;
  private seed: number[];
  model: CarModel;
  private renderer: THREE.WebGLRenderer;

  constructor(renderer: THREE.WebGLRenderer, model: CarModel, car: Pick<Car, "skin" | "year" | "log">, size = 1024) {
    this.renderer = renderer;
    this.model = model;
    const make = () => new THREE.WebGLRenderTarget(size, size, { depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, anisotropy: 4 });
    this.layers = make();
    this.finish = make();
    const h = hash(car.year, car.log[0]?.text ?? "");
    this.seed = [(h % 97) / 3, ((h >> 8) % 89) / 3, ((h >> 16) % 83) / 3];
    const place = { value: new THREE.Matrix4() }, shift = { value: new THREE.Vector2() }, u = { place, shift, seed: { value: new THREE.Vector3(...this.seed) }, a: { value: new THREE.Vector4() }, b: { value: new THREE.Vector4() }, bump: { value: 0 } };
    const common = { vertexShader: VERTEX, depthTest: false, depthWrite: false, side: THREE.DoubleSide, blending: THREE.NoBlending } as const;
    // a: dirt, rust, bare, primer. b: paint quality, shine, scratches, hole.
    const head = `precision highp float; varying vec3 vP; varying vec3 vN; varying vec2 vU; uniform vec3 seed; uniform vec4 a, b; ${NOISE} ${SPOTS}`;
    this.compose = [
      new THREE.ShaderMaterial({ ...common, uniforms: u, fragmentShader: `${head} void main() {
        float low = 1.0 - smoothstep( 0.1, 1.0, vP.y );
        float dirt = clamp( a.x * ( 0.75 + 0.5 * low + 0.7 * ( cloud( vP * 2.3 + seed ) - 0.5 ) ) * smoothstep( 0.0, 0.25, a.x ), 0.0, 1.0 );
        float rust = spots( vP, seed, a.y ), bare = spots( vP, seed, max( a.z, 0.0 ) );
        rust = max( rust, smoothstep( 0.66, 0.74, cloud( vP * 4.0 + seed.zxy ) ) * b.w );
        float coat = 1.0 - bare * ( 1.0 - smoothstep( 0.0, 0.2, a.y ) * rust );
        gl_FragColor = vec4( dirt, rust, coat, bare * a.w ); }` }),
      new THREE.ShaderMaterial({ ...common, uniforms: u, fragmentShader: `${head} void main() {
        float worn = cloud( vP * 1.7 + seed.yzx );
        gl_FragColor = vec4( clamp( b.z * ( 0.5 + worn ), 0.0, 1.0 ), clamp( b.y * ( 0.86 + 0.28 * worn ), 0.0, 1.0 ), 0.0, 0.0 ); }` }),
    ];
    this.brush = new THREE.ShaderMaterial({ ...common, transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.ZeroFactor, blendDst: THREE.OneMinusSrcColorFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor, uniforms: { place, shift, at: { value: new THREE.Vector3() }, from: { value: new THREE.Vector3() }, to: { value: new THREE.Vector3() }, radius: { value: 0.1 }, much: { value: new THREE.Vector4() }, soft: { value: 0.5 } }, fragmentShader: `precision highp float; varying vec3 vP; varying vec3 vN; uniform vec3 at, from, to; uniform float radius, soft; uniform vec4 much;
      void main() { vec3 ab = at - from; float t = clamp( dot( vP - from, ab ) / max( dot( ab, ab ), 1e-6 ), 0.0, 1.0 ); vec3 d = vP - ( from + ab * t ); float r = length( d ) / radius; if ( r > 1.0 || dot( vN, to ) < 0.05 ) discard;
        gl_FragColor = much * ( 1.0 - smoothstep( 1.0 - soft, 1.0, r ) ); }` });
    model.root.updateMatrixWorld(true);
    const back = model.root.matrixWorld.clone().invert();
    for (const [name, holder] of model.parts) holder.traverse((o) => { if (o instanceof THREE.Mesh && o.material === model.paint) this.pieces.push({ mesh: o, panel: (PANELS as readonly string[]).includes(name) ? (name as Panel) : "shell", base: back.clone().multiply(o.matrixWorld) }); });
    model.paint.paint.layers.value = this.layers.texture;
    model.paint.paint.finish.value = this.finish.texture;
    this.draw(car.skin);
  }

  private render(target: THREE.WebGLRenderTarget, material: THREE.ShaderMaterial, clear: boolean, place: (p: Piece) => THREE.Matrix4, wide = true, only?: (p: Piece) => boolean, before?: (p: Piece) => void) {
    const r = this.renderer, was = r.getRenderTarget(), auto = r.autoClear, shadow = r.shadowMap.autoUpdate, px = 2 / target.width;
    r.autoClear = false; r.shadowMap.autoUpdate = false;
    r.setRenderTarget(target);
    if (clear) { r.setClearColor(0x000000, 0); r.clearColor(); }
    // Drawn a pixel wider in each direction first, so that no old colour shows at the seams.
    const steps = wide ? [[px, 0], [-px, 0], [0, px], [0, -px], [0, 0]] : [[0, 0]];
    const list = only ? this.pieces.filter(only) : this.pieces;
    // The smaller copies of the picture are only made after the last stroke.
    target.texture.generateMipmaps = false;
    for (const [i, p] of list.entries()) {
      before?.(p);
      const m = new THREE.Mesh(p.mesh.geometry, material);
      m.frustumCulled = false;
      this.scene.add(m);
      material.uniforms.place.value.copy(place(p));
      for (const [q, [x, y]] of steps.entries()) { if (i === list.length - 1 && q === steps.length - 1) target.texture.generateMipmaps = true; material.uniforms.shift.value.set(x, y); material.uniformsNeedUpdate = true; r.render(this.scene, this.camera); }
      this.scene.remove(m);
    }
    r.setRenderTarget(was); r.autoClear = auto; r.shadowMap.autoUpdate = shadow;
  }

  /** Paints the whole skin from the numbers in the log. */
  draw(skin: Car["skin"]) {
    const set = (k: Skin) => {
      const u = this.compose[0].uniforms;
      u.a.value.set(k.dirt / 100, k.rust / 100, k.bare / 100, k.prime / 100);
      u.b.value.set(k.paint / 100, k.shine / 100, Math.min(1, (100 - k.paint) / 130 + k.dent / 250), k.hole / 100);
    };
    this.render(this.layers, this.compose[0], true, (p) => p.base, true, undefined, (p) => set(skin[p.panel]));
    this.render(this.finish, this.compose[1], true, (p) => p.base, true, undefined, (p) => set(skin[p.panel]));
    const dirty = skin.shell.dirt / 100;
    for (const g of ["glass", "glassFront"]) { const m = this.model.materials[g] as THREE.MeshPhysicalMaterial; m.color.set(0x1b2422).lerp(new THREE.Color(0x8b7d66), dirty * 0.8); m.opacity = (g === "glass" ? 0.42 : 0.3) + dirty * 0.38; m.roughness = 0.03 + dirty * 0.6; }
  }

  /** Points spread evenly over the bodywork, each with what is still to do there. */
  measure(kind: Brush, skin: Car["skin"], count = 1500): Probe[] {
    const random = (() => { let s = 12345; return () => ((s = (s * 1103515245 + 12345) >>> 0) / 4294967296); })();
    const list: { p: Piece; area: number[]; total: number }[] = [], a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), n = new THREE.Vector3();
    for (const p of this.pieces) {
      const g = p.mesh.geometry, pos = g.getAttribute("position"), ix = g.index!, area: number[] = []; let total = 0;
      for (let t = 0; t < ix.count; t += 3) { a.fromBufferAttribute(pos, ix.getX(t)).applyMatrix4(p.base); b.fromBufferAttribute(pos, ix.getX(t + 1)).applyMatrix4(p.base); c.fromBufferAttribute(pos, ix.getX(t + 2)).applyMatrix4(p.base); total += b.clone().sub(a).cross(c.clone().sub(a)).length() / 2; area.push(total); }
      list.push({ p, area, total });
    }
    const all = list.reduce((t, l) => t + l.total, 0);
    this.probes = []; const faint: typeof this.probes = [];
    for (const { p, area, total } of list) {
      const g = p.mesh.geometry, pos = g.getAttribute("position"), nor = g.getAttribute("normal"), ix = g.index!, much = Math.round((count * total) / all), k = skin[p.panel];
      for (let q = 0; q < much; q++) {
        const want = random() * total; let lo = 0, hi = area.length - 1; while (lo < hi) { const m = (lo + hi) >> 1; if (area[m] < want) lo = m + 1; else hi = m; }
        let u = random(), v = random(); if (u + v > 1) { u = 1 - u; v = 1 - v; }
        const [i, j, l] = [ix.getX(lo * 3), ix.getX(lo * 3 + 1), ix.getX(lo * 3 + 2)];
        a.fromBufferAttribute(pos, i); b.fromBufferAttribute(pos, j); c.fromBufferAttribute(pos, l);
        const at = a.clone().multiplyScalar(1 - u - v).addScaledVector(b, u).addScaledVector(c, v); n.fromBufferAttribute(nor, i);
        const w = at.clone().applyMatrix4(p.base), wn = n.clone().transformDirection(p.base);
        // Out of reach: inside faces, the underside, the back of the door skins.
        if (wn.y < -0.35 || w.y < 0.2 || wn.x * w.x < -0.12 * Math.abs(w.x) || (wn.z * w.z < -0.8 && Math.abs(w.z) > 1.2)) continue;
        const need = kind === "wash" ? k.dirt / 100 : kind === "sand" ? spots(w.x, w.y, w.z, this.seed, k.rust / 100) : kind === "prime" ? spots(w.x, w.y, w.z, this.seed, k.bare / 100) * (1 - k.prime / 140) : 1;
        const probe = { mesh: p.mesh, at, normal: n.clone(), panel: p.panel, need, done: 0, thick: 0 };
        if (need > 0.12) this.probes.push(probe); else if (kind === "sand" ? k.rust > 8 : kind === "prime" ? k.bare > 4 && k.prime < 45 : false) faint.push({ ...probe, need: need + (kind === "sand" ? k.rust : k.bare) / 1000 });
      }
    }
    // So little rust or bare metal that nothing counts: then the worst panel does. Nobody pays for work that is over before it begins.
    this.few = this.probes.length < FEW; if (this.few) for (const q of faint.sort((x, y) => y.need - x.need).slice(0, FEW - this.probes.length)) this.probes.push({ ...q, need: 0.15 });
    return this.probes;
  }

  /** One stroke from one place to the next, in the world. Returns how much was new. */
  stroke(kind: Brush, from: THREE.Vector3, at: THREE.Vector3, normal: THREE.Vector3, radius: number, strength: number, soft = 0.6): number {
    const u = this.brush.uniforms, plan = STROKES[kind];
    u.at.value.copy(at); u.from.value.copy(from); u.to.value.copy(normal); u.radius.value = radius; u.soft.value = soft;
    const near = (p: Piece) => { const s = p.mesh.geometry.boundingSphere ?? (p.mesh.geometry.computeBoundingSphere(), p.mesh.geometry.boundingSphere!); return s.center.clone().applyMatrix4(p.mesh.matrixWorld).distanceTo(at) < s.radius * p.mesh.matrixWorld.getMaxScaleOnAxis() + radius + 0.1; };
    [this.layers, this.finish].forEach((target, k) => {
      for (const [list, add] of [[plan.off[k], false], [plan.on[k], true]] as const) {
        if (!list.some((v) => v)) continue;
        u.much.value.fromArray(list).multiplyScalar(strength);
        this.brush.blendSrc = this.brush.blendSrcAlpha = add ? THREE.OneFactor : THREE.ZeroFactor;
        this.render(target, this.brush, false, (p) => p.mesh.matrixWorld, false, near);
      }
    });
    // The same stroke on the measuring points.
    let gain = 0; const w = new THREE.Vector3(), n = new THREE.Vector3(), line = new THREE.Line3(from, at), c = new THREE.Vector3(), still = from.distanceToSquared(at) < 1e-8;
    for (const p of this.probes) {
      w.copy(p.at).applyMatrix4(p.mesh.matrixWorld);
      if (still) c.copy(at); else line.closestPointToPoint(w, true, c);
      const r = c.distanceTo(w) / radius;
      if (r > 1) continue;
      n.copy(p.normal).transformDirection(p.mesh.matrixWorld);
      if (n.dot(normal) < 0.05) continue;
      const k = strength * (1 - smooth(1 - soft, 1, r)), was = p.done;
      p.thick += k; p.done += (1 - p.done) * k; gain += (p.done - was) * p.need;
    }
    return gain;
  }

  /** Share of the work that is done, 0 to 1. A place counts as done when little is left. */
  get progress() { let t = 0, d = 0; for (const p of this.probes) { t += p.need; d += p.need * Math.min(1, p.done / 0.86); } return t ? d / t : 1; }
  /** Share of the surface where too much was sprayed. */
  get runs() { return this.probes.length ? this.probes.filter((p) => p.thick > 5.5).length / this.probes.length : 0; }
  /** The middle of the biggest patch that still needs work, in the world. */
  left(): THREE.Vector3 | null {
    const open = this.probes.filter((p) => p.done < 0.6);
    if (!open.length) return null;
    const w = open.map((p) => p.at.clone().applyMatrix4(p.mesh.matrixWorld));
    let best = 0, at = w[0];
    for (let k = 0; k < w.length; k += Math.max(1, Math.floor(w.length / 60))) { let m = 0; for (let j = 0; j < w.length; j++) if (w[j].distanceToSquared(w[k]) < 0.16) m += open[j].need; if (m > best) { best = m; at = w[k]; } }
    return at;
  }

  dispose() { this.layers.dispose(); this.finish.dispose(); for (const m of this.compose) m.dispose(); this.brush.dispose(); }
}

/** Stripes, numbers and stickers: one picture with three views of the car. */
export function drawDecals(model: CarModel, coat: Design) {
  setCoat(model.paint, { colour: coat.colour, finish: coat.finish });
  const paint = model.paint.paint, on = coat.stripe !== "none" || coat.stickers.length > 0;
  paint.decalOn.value = on ? 1 : 0;
  if (!on) return;
  const W = 1536, H = 591 * 3, L = 591, c = document.createElement("canvas"); c.width = W; c.height = H; const x = c.getContext("2d")!; x.fillStyle = coat.stripeColour;
  // Rows from the top of the picture: left side, right side, from above. Down is towards the ground, or to the right of the car.
  const y0 = { L: 0, R: L, T: 2 * L };
  const rows = (s: "L" | "R" | "T") => y0[s];
  if (coat.stripe === "twin") for (const o of [-0.13, 0.13]) x.fillRect(0, y0.T + L * (0.5 + o / 2) - L * 0.045, W, L * 0.09);
  if (coat.stripe === "single") x.fillRect(0, y0.T + L * 0.40, W, L * 0.20);
  if (coat.stripe === "side") for (const s of ["L", "R"] as const) { x.fillRect(0, rows(s) + L * (1 - 0.40 / 1.8 - 0.05), W, L * 0.055); x.fillRect(0, rows(s) + L * (1 - 0.40 / 1.8 + 0.02), W, L * 0.018); }
  if (coat.stripe === "band") for (const s of ["L", "R", "T"] as const) { x.save(); x.beginPath(); x.rect(0, rows(s), W, L); x.clip(); const z = s === "L" ? 0.60 : 0.40; x.transform(1, 0, s === "T" ? 0 : s === "L" ? 0.35 : -0.35, 1, 0, 0); x.fillRect(W * z - (s === "T" ? 0 : (s === "L" ? 0.35 : -0.35) * (rows(s) + L * 0.4)), rows(s), W * 0.055, L); x.fillRect(W * (z + (s === "L" ? -0.045 : 0.075)) - (s === "T" ? 0 : (s === "L" ? 0.35 : -0.35) * (rows(s) + L * 0.4)), rows(s), W * 0.018, L); x.restore(); }
  // Three torn strokes that run up from the rear wheel and over the roof, each shorter than the last.
  if (coat.stripe === "claw") for (const s of ["L", "R", "T"] as const) {
    x.save(); x.beginPath(); x.rect(0, rows(s), W, L); x.clip(); x.translate(0, rows(s));
    // On the picture of the left side the nose points the other way than on the two others.
    const way = s === "L" ? -1 : 1, mid = s === "L" ? W : 0;
    for (let k = 0; k < 3; k++) {
      const at = 0.225 + k * 0.085, lean = 0.20, wide = 0.040 - k * 0.006, X = (u: number) => mid + way * u * W;
      x.beginPath();
      if (s === "T") { const cut = 0.10 + k * 0.05; for (const e of [0, 1]) { const y = (v: number) => L * (e ? 1 - v : v); x.moveTo(X(at + lean * 0.62), y(0)); x.lineTo(X(at + lean * 0.62 + wide * 1.5), y(0)); x.lineTo(X(at + lean * 1.05 + wide * 0.9), y(0.5 - cut)); x.lineTo(X(at + lean * 1.05 + wide * 0.35), y(0.5 - cut)); x.closePath(); } }
      else { x.moveTo(X(at - 0.02), L * (0.93 - k * 0.06)); x.lineTo(X(at + wide * 0.5), L * (0.97 - k * 0.06)); x.lineTo(X(at + lean * 0.62 + wide * 1.5), 0); x.lineTo(X(at + lean * 0.62), 0); x.closePath(); }
      x.fill();
    }
    x.restore();
  }
  for (const k of coat.stickers) {
    x.save(); x.beginPath(); x.rect(0, rows(k.side), W, L); x.clip();
    x.translate(W * (0.5 + k.x * 0.5), rows(k.side) + L * (0.5 + k.y * 0.5)); x.rotate(k.turn); const r = L * 0.32 * k.size; x.fillStyle = x.strokeStyle = k.colour; sticker(x, k.kind, r, k.text ?? "", k.colour); x.restore();
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; paint.decals.value?.dispose(); paint.decals.value = t;
}
export const STICKERS = ["circle", "star", "fish", "gull", "flame", "check", "wave", "anchor", "text"] as const;
export function sticker(x: CanvasRenderingContext2D, kind: string, r: number, text: string, colour: string) {
  x.lineWidth = r * 0.12; x.lineJoin = "round"; x.beginPath();
  if (kind === "circle") { x.arc(0, 0, r, 0, 7); x.fill(); const d = parseInt(colour.slice(1, 3), 16) + parseInt(colour.slice(3, 5), 16) + parseInt(colour.slice(5, 7), 16) > 380; x.fillStyle = d ? "#16181a" : "#f4ecd8"; x.font = `${r * 1.35}px "League Gothic", sans-serif`; x.textAlign = "center"; x.textBaseline = "middle"; x.fillText(text.slice(0, 3) || "7", 0, r * 0.08); }
  else if (kind === "star") { for (let k = 0; k < 10; k++) { const a = (k / 10) * Math.PI * 2 - Math.PI / 2, q = k % 2 ? r * 0.42 : r; x.lineTo(Math.cos(a) * q, Math.sin(a) * q); } x.fill(); }
  else if (kind === "fish") { x.ellipse(-r * 0.1, 0, r * 0.75, r * 0.36, 0, 0, 7); x.fill(); x.beginPath(); x.moveTo(r * 0.5, 0); x.lineTo(r, -r * 0.4); x.lineTo(r, r * 0.4); x.fill(); x.fillStyle = "#16181a"; x.beginPath(); x.arc(-r * 0.5, -r * 0.08, r * 0.07, 0, 7); x.fill(); }
  else if (kind === "gull") { x.moveTo(-r, -r * 0.1); x.quadraticCurveTo(-r * 0.5, -r * 0.7, 0, 0); x.quadraticCurveTo(r * 0.5, -r * 0.7, r, -r * 0.1); x.quadraticCurveTo(r * 0.45, -r * 0.35, 0, r * 0.28); x.quadraticCurveTo(-r * 0.45, -r * 0.35, -r, -r * 0.1); x.fill(); }
  else if (kind === "flame") { x.moveTo(-r, r * 0.4); x.bezierCurveTo(-r * 0.2, r * 0.5, 0, r * 0.2, r, r * 0.1); x.bezierCurveTo(r * 0.3, 0, r * 0.4, -r * 0.2, r * 0.8, -r * 0.35); x.bezierCurveTo(r * 0.1, -r * 0.25, 0, -r * 0.1, r * 0.2, -r * 0.6); x.bezierCurveTo(-r * 0.4, -r * 0.4, -r * 0.7, 0, -r, r * 0.4); x.fill(); }
  else if (kind === "check") { for (let i = 0; i < 8; i++) for (let j = 0; j < 3; j++) if ((i + j) % 2) x.fillRect(-r + i * r / 4, -r * 0.375 + j * r / 4, r / 4, r / 4); }
  else if (kind === "wave") { for (const o of [-0.2, 0.2]) { x.beginPath(); for (let k = 0; k <= 40; k++) x.lineTo(-r + (k / 20) * r, r * o + Math.sin(k * 0.63) * r * 0.14); x.stroke(); } }
  else if (kind === "anchor") { x.arc(0, -r * 0.72, r * 0.17, 0, 7); x.moveTo(0, -r * 0.55); x.lineTo(0, r * 0.8); x.moveTo(-r * 0.4, -r * 0.3); x.lineTo(r * 0.4, -r * 0.3); x.moveTo(-r * 0.7, r * 0.2); x.quadraticCurveTo(-r * 0.5, r * 0.8, 0, r * 0.8); x.quadraticCurveTo(r * 0.5, r * 0.8, r * 0.7, r * 0.2); x.stroke(); }
  else { x.font = `${r * 1.1}px "League Gothic", sans-serif`; x.textAlign = "center"; x.textBaseline = "middle"; x.fillText(text || "Saltmarrow", 0, 0); }
}
