import * as THREE from "three";
import type { SimCar } from "../../shared/sim.ts";
import { heightAt, type Land } from "../../shared/world/land.ts";
import { solids, strollsOf, type Stroll } from "../../shared/world/strolls.ts";
import { rng, type Town } from "../../shared/world/town.ts";

/** Which piece of a person a corner belongs to. Legs and arms swing, hats and skirts are only worn by some. */
const BODY = 0, LEG_L = 1, LEG_R = 2, ARM_L = 3, ARM_R = 4, HAT = 5, SKIRT = 6, HAIR = 7;
const SKIN = 0, TOP = 1, BOTTOM = 2, SHOE = 3, CROWN = 4;
function person(): THREE.BufferGeometry {
  const pos: number[] = [], nor: number[] = [], kind: number[] = [], v = new THREE.Vector3();
  const put = (g: THREE.BufferGeometry, part: number, colour: number) => { const f = g.index ? g.toNonIndexed() : g, p = f.getAttribute("position"), n = f.getAttribute("normal"); for (let k = 0; k < p.count; k++) { pos.push(p.getX(k), p.getY(k), p.getZ(k)); v.set(n.getX(k), n.getY(k), n.getZ(k)).normalize(); nor.push(v.x, v.y, v.z); kind.push(part, colour); } };
  const tube = (a: number, b: number, h: number, n = 8, flat = 1) => { const g = new THREE.CylinderGeometry(a, b, h, n, 1); g.scale(1, 1, flat); return g; };
  put(new THREE.SphereGeometry(0.115, 10, 8).scale(0.9, 1.12, 1).translate(0, 1.62, 0.005), BODY, SKIN); put(tube(0.05, 0.055, 0.1, 7).translate(0, 1.49, 0), BODY, SKIN); put(new THREE.BoxGeometry(0.028, 0.04, 0.04).translate(0, 1.61, 0.115), BODY, SKIN);
  put(tube(0.1, 0.198, 0.11, 9, 0.62).translate(0, 1.44, 0), BODY, TOP); put(tube(0.198, 0.195, 0.08, 9, 0.62).translate(0, 1.35, 0), BODY, TOP); put(tube(0.195, 0.165, 0.34, 9, 0.62).translate(0, 1.15, 0), BODY, TOP); put(tube(0.165, 0.175, 0.14, 9, 0.66).translate(0, 0.93, 0), BODY, BOTTOM);
  for (const [s, leg, arm] of [[1, LEG_L, ARM_L], [-1, LEG_R, ARM_R]] as const) {
    put(tube(0.085, 0.062, 0.46, 7).translate(s * 0.085, 0.68, 0), leg, BOTTOM); put(tube(0.062, 0.05, 0.42, 7).translate(s * 0.085, 0.27, 0), leg, BOTTOM); put(new THREE.SphereGeometry(0.07, 7, 5).scale(0.72, 0.62, 1.75).translate(s * 0.085, 0.045, 0.05), leg, SHOE);
    put(new THREE.SphereGeometry(0.066, 7, 5).translate(s * 0.196, 1.43, 0), arm, TOP); put(tube(0.058, 0.046, 0.32, 7).rotateZ(s * 0.06).translate(s * 0.208, 1.28, 0), arm, TOP); put(tube(0.044, 0.036, 0.27, 7).translate(s * 0.22, 1.0, 0.012), arm, TOP); put(new THREE.SphereGeometry(0.043, 6, 5).translate(s * 0.222, 0.85, 0.02), arm, SKIN);
  }
  put(new THREE.SphereGeometry(0.125, 10, 6, 0, 6.3, 0, 1.75).scale(0.95, 1.1, 1.05).rotateX(-0.28).translate(0, 1.635, -0.012), HAIR, CROWN);
  put(tube(0.1, 0.122, 0.1, 10).translate(0, 1.745, 0), HAT, CROWN); put(tube(0.17, 0.17, 0.014, 12).translate(0, 1.7, 0.02), HAT, CROWN); put(tube(0.17, 0.27, 0.5, 10, 0.85).translate(0, 0.72, 0), SKIRT, BOTTOM);
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute("kind", new THREE.Float32BufferAttribute(kind, 2)); return g;
}
const TOPS = [0xa3271f, 0x2f5d8a, 0xd9a520, 0x1f6a4a, 0xe6dcc2, 0x5a2340, 0x3b4b7a, 0xc9781c, 0x8fbfc9, 0x4b5358, 0xe2957c], BOTTOMS = [0x2b3550, 0x3a3f45, 0x5c5140, 0x22262b, 0x7a6a50, 0x3f4f3a], SKINS = [0xf0c9a8, 0xd9a37c, 0xb97f56, 0x8a5a3a, 0x5d3b27, 0xe6b894], CROWNS = [0x2a1c14, 0x5b3a20, 0x8f6a3a, 0x17130f, 0xa9a39a, 0x6e2f1a];

interface Walker { walk: Stroll | null; s: number; dir: 1 | -1; pace: number; x: number; z: number; turn: number; home: [number, number, number]; size: number; step: number; swing: number; fear: number; vx: number; vz: number; wait: number }
/** The people of Saltmarrow. They walk, they stand and talk, and they always get out of the way. */
export class Walkers {
  mesh: THREE.InstancedMesh; list: Walker[] = []; private land: Land; private gait: THREE.InstancedBufferAttribute; private solid: ReturnType<typeof solids>; private m = new THREE.Matrix4(); private q = new THREE.Quaternion(); private p = new THREE.Vector3(); private k = new THREE.Vector3(); private looks: Float32Array[]; private order: number[] = []; private time = 0;
  /** How many are out today. Bad weather and the night keep people at home. */
  out = 1;
  constructor(land: Land, town: Town, many: number, shadows: boolean) {
    this.land = land; this.solid = solids(town.blocks); const r = rng(5), { walks, spots } = strollsOf(land, town), total = walks.reduce((n, w) => n + w.length, 0), standing = Math.min(spots.length, Math.round(many * 0.4)), pick = <T,>(a: T[]) => a[Math.floor(r() * a.length)];
    for (let k = 0; k < many; k++) {
      const size = 0.92 + r() * 0.16, base = { dir: (r() < 0.5 ? 1 : -1) as 1 | -1, pace: 1.0 + r() * 0.55, size, step: r() * 6, swing: 0, fear: 0, vx: 0, vz: 0, wait: 0 };
      if (k < standing) { const s = spots[k]; this.list.push({ ...base, walk: null, s: 0, x: s.x, z: s.z, turn: s.turn, home: [s.x, s.z, s.turn] }); continue; }
      let at = r() * total, w = walks[0]; for (w of walks) { if (at < w.length) break; at -= w.length; } const s = r() * w.length, [x, z] = this.along(w, s); this.list.push({ ...base, walk: w, s, x, z, turn: 0, home: [x, z, 0] });
    }
    const g = person(), c = new THREE.Color(), paint = (n: string, from: () => number) => { const a = new Float32Array(many * 3); for (let k = 0; k < many; k++) c.setHex(from()).toArray(a, k * 3); g.setAttribute(n, new THREE.InstancedBufferAttribute(new Float32Array(many * 3), 3)); return a; };
    this.looks = [paint("iSkin", () => pick(SKINS)), paint("iTop", () => pick(TOPS)), paint("iBottom", () => pick(BOTTOMS)), paint("iCrown", () => pick(CROWNS))];
    // x: where in the step, y: how far legs and arms swing, z: hat or skirt, w: arms up
    this.gait = new THREE.InstancedBufferAttribute(new Float32Array(many * 4), 4); g.setAttribute("iGait", this.gait); this.wear = Float32Array.from({ length: many }, () => (r() < 0.24 ? 1 : 0) + (r() < 0.3 ? 2 : 0));
    const mat = new THREE.MeshStandardMaterial({ roughness: 0.85 }), head = /* glsl */ `
      attribute vec2 kind; attribute vec3 iSkin, iTop, iBottom, iCrown; attribute vec4 iGait; varying vec3 vWear;
      vec3 swung( vec3 p, out float a ) { float part = kind.x, s = sin( iGait.x ) * iGait.y; a = 0.; vec3 pivot = vec3( 0., .9, 0. );
        if ( part > .5 && part < 1.5 ) a = s; else if ( part > 1.5 && part < 2.5 ) a = - s; else if ( part > 2.5 && part < 4.5 ) { pivot.y = 1.42; a = ( part < 3.5 ? - s : s ) * .8 - iGait.w * 2.7; }
        if ( abs( part - 5. ) < .5 && mod( iGait.z, 2. ) < .5 ) return vec3( 0., 1.6, 0. ); if ( abs( part - 6. ) < .5 && iGait.z < 1.5 ) return vec3( 0., .8, 0. );
        p -= pivot; float c = cos( a ), n = sin( a ); p = vec3( p.x, c * p.y - n * p.z, n * p.y + c * p.z ); return p + pivot + vec3( 0., abs( cos( iGait.x ) ) * iGait.y * .035, 0. ); }`;
    const bend = (s: { vertexShader: string }, colour: boolean) => { s.vertexShader = s.vertexShader.replace("#include <common>", `#include <common>\n${head}`).replace("#include <begin_vertex>", `float aW; vec3 transformed = swung( position, aW );${colour ? " vWear = kind.y < .5 ? iSkin : kind.y < 1.5 ? iTop : kind.y < 2.5 ? iBottom : kind.y < 3.5 ? iBottom * .35 : iCrown;" : ""}`); };
    mat.onBeforeCompile = (s) => { bend(s, true); s.vertexShader = s.vertexShader.replace("#include <beginnormal_vertex>", "#include <beginnormal_vertex>\n{ float a; swung( position, a ); float c = cos( a ), n = sin( a ); objectNormal = vec3( objectNormal.x, c * objectNormal.y - n * objectNormal.z, n * objectNormal.y + c * objectNormal.z ); }"); s.fragmentShader = s.fragmentShader.replace("#include <common>", "#include <common>\nvarying vec3 vWear;").replace("#include <color_fragment>", "diffuseColor.rgb = vWear;"); };
    mat.customProgramCacheKey = () => "walker"; this.mesh = new THREE.InstancedMesh(g, mat, many); this.mesh.frustumCulled = false; this.mesh.castShadow = shadows; this.mesh.count = 0;
    if (shadows) { const d = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }); d.onBeforeCompile = (s) => bend(s, false); d.customProgramCacheKey = () => "walker-shade"; this.mesh.customDepthMaterial = d; }
  }
  private wear: Float32Array;
  private along(w: Stroll, s: number): [number, number, number] { let left = Math.max(0, Math.min(w.length - 0.01, s)); for (let k = 1; k < w.points.length; k++) { const [ax, az] = w.points[k - 1], [bx, bz] = w.points[k], l = Math.hypot(bx - ax, bz - az); if (left <= l) { const f = left / l; return [ax + (bx - ax) * f, az + (bz - az) * f, Math.atan2(bx - ax, bz - az)]; } left -= l; } const e = w.points[w.points.length - 1]; return [e[0], e[1], 0]; }

  update(camera: THREE.Camera, dt: number, cars: SimCar[], reach: number) {
    this.time += dt; const eye = camera.position, e = camera.matrixWorld.elements, fx = -e[8], fz = -e[10], many = Math.round(this.list.length * this.out); this.order.length = 0;
    for (let k = 0; k < many; k++) {
      const w = this.list[k], dx = w.x - eye.x, dz = w.z - eye.z, d = Math.hypot(dx, dz); if (d > reach) { if (w.walk && dt) { w.s += w.dir * w.pace * dt; if (w.s < 0 || w.s > w.walk.length) { w.dir = -w.dir as 1 | -1; w.s = Math.max(0, Math.min(w.walk.length, w.s)); } const [x, z] = this.along(w.walk, w.s); w.x = x; w.z = z; w.fear = 0; } continue; }
      if (dt) this.live(w, dt, cars); if (d < 4 || (dx * fx + dz * fz) / d > 0.2) this.order.push(k);
    }
    const g = this.mesh.geometry, at = ["iSkin", "iTop", "iBottom", "iCrown"].map((n) => g.getAttribute(n) as THREE.InstancedBufferAttribute);
    this.order.forEach((k, i) => {
      const w = this.list[k]; this.m.compose(this.p.set(w.x, heightAt(this.land, w.x, w.z), w.z), this.q.setFromAxisAngle(UP, w.turn), this.k.setScalar(w.size)); this.mesh.setMatrixAt(i, this.m); this.gait.setXYZW(i, w.step, w.swing, this.wear[k], Math.min(1, w.fear * 2));
      at.forEach((a, n) => { const s = this.looks[n]; a.setXYZ(i, s[k * 3], s[k * 3 + 1], s[k * 3 + 2]); });
    });
    this.mesh.count = this.order.length; this.mesh.visible = this.mesh.count > 0; this.mesh.instanceMatrix.needsUpdate = this.gait.needsUpdate = true; for (const a of at) a.needsUpdate = true;
  }
  private live(w: Walker, dt: number, cars: SimCar[]) {
    w.fear = Math.max(0, w.fear - dt * 0.7);
    for (const c of cars) {
      const b = c.body, x = w.x - b.position[0], z = w.z - b.position[2]; if (x * x + z * z > 900) continue; const vx = b.velocity[0], vz = b.velocity[2], v = Math.hypot(vx, vz), q = b.rotation, h = Math.atan2(2 * (q[0] * q[2] + q[1] * q[3]), 1 - 2 * (q[0] ** 2 + q[1] ** 2));
      // Who sees a car come straight at them jumps to the side on which they already are.
      if (v > 3) { const nx = vx / v, nz = vz / v, ahead = x * nx + z * nz, side = x * nz - z * nx, room = c.sheet.hull[0] + 1.3; if (ahead > -1 && ahead < 3 + v * 0.95 && Math.abs(side) < room) { const s = side >= 0 ? 1 : -1, blocked = this.solid(w.x + nz * s * 1.2, w.z - nx * s * 1.2, 0.3) ? -s : s, fast = Math.max(4.2, ((room - Math.abs(side)) / Math.max(0.12, ahead / v)) * 1.1); w.vx = nz * blocked * Math.min(9, fast); w.vz = -nx * blocked * Math.min(9, fast); w.fear = 1.6; w.turn = Math.atan2(-x, -z); } }
      // And nobody is ever inside a car, whatever happens.
      const sin = Math.sin(h), cos = Math.cos(h), u = x * cos - z * sin, f = x * sin + z * cos, hx = c.sheet.hull[0] + 0.32, hz = c.sheet.hull[2] + 0.32; if (Math.abs(u) < hx && Math.abs(f) < hz) { const to = (u >= 0 ? hx : -hx) - u; w.x += to * cos; w.z -= to * sin; w.fear = 1.6; }
    }
    const v = Math.hypot(w.vx, w.vz); if (v > 0.05) { const nx = w.x + w.vx * dt, nz = w.z + w.vz * dt; if (!this.solid(nx, nz, 0.25)) { w.x = nx; w.z = nz; } const k = Math.exp(-dt * 5); w.vx *= k; w.vz *= k; }
    if (w.fear > 0.15) { w.swing = Math.min(0.9, v * 0.2); w.step += dt * 13; return; }
    const [tx, tz, turn] = w.walk ? this.along(w.walk, w.s) : w.home, gx = tx - w.x, gz = tz - w.z, far = Math.hypot(gx, gz);
    if (w.wait > 0) { w.wait -= dt; w.swing *= 1 - Math.min(1, dt * 6); return; }
    if (far > 0.5) { const s = Math.min(far, 1.3 * dt); w.x += (gx / far) * s; w.z += (gz / far) * s; this.face(w, Math.atan2(gx, gz), dt); w.swing += (0.55 - w.swing) * Math.min(1, dt * 6); w.step += dt * 7; return; }
    if (!w.walk) { this.face(w, turn, dt); w.swing = 0.05 + 0.04 * Math.sin(this.time * 1.7 + w.step); return; }
    w.s += w.dir * w.pace * dt; if (w.s <= 0 || w.s >= w.walk.length) { w.s = Math.max(0, Math.min(w.walk.length, w.s)); w.dir = -w.dir as 1 | -1; w.wait = 1 + Math.random() * 4; } w.x = tx; w.z = tz; this.face(w, w.dir > 0 ? turn : turn + Math.PI, dt); w.swing += (0.52 - w.swing) * Math.min(1, dt * 6); w.step += w.pace * dt * 4.6;
  }
  private face(w: Walker, to: number, dt: number) { const d = Math.atan2(Math.sin(to - w.turn), Math.cos(to - w.turn)); w.turn += d * Math.min(1, dt * 7); }
}
const UP = new THREE.Vector3(0, 1, 0);
