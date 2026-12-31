import * as THREE from "three";
import type { SimCar } from "../../shared/sim.ts";

const MARKS = 3000, PUFFS = 220;

/** Black lines from the tyres, smoke, dust, spray and stones. */
export class Effects {
  group = new THREE.Group();
  private marks: THREE.BufferGeometry;
  private at = 0;
  private last = new Map<string, { x: number; y: number; z: number; lx: number; lz: number; a: number }>();
  private puffs: { p: THREE.Vector3; v: THREE.Vector3; age: number; life: number; size: number; kind: number; a: number }[] = [];
  private mesh: THREE.InstancedMesh;
  private data: THREE.InstancedBufferAttribute;
  amount = 1;

  constructor() {
    const g = (this.marks = new THREE.BufferGeometry());
    g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(MARKS * 12), 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute("strength", new THREE.BufferAttribute(new Float32Array(MARKS * 4), 1).setUsage(THREE.DynamicDrawUsage));
    const index = new Uint32Array(MARKS * 6);
    for (let k = 0; k < MARKS; k++) index.set([0, 1, 2, 0, 2, 3].map((q) => q + k * 4), k * 6);
    g.setIndex(new THREE.BufferAttribute(index, 1));
    const marks = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -5, polygonOffsetUnits: -5, vertexShader: "attribute float strength; varying float a; void main() { a = strength; gl_Position = projectionMatrix * viewMatrix * vec4( position, 1. ); }", fragmentShader: "varying float a; void main() { gl_FragColor = vec4( .012, .011, .01, a * .62 ); }" }));
    marks.frustumCulled = false;
    marks.renderOrder = 1;
    const quad = new THREE.PlaneGeometry(1, 1);
    this.data = new THREE.InstancedBufferAttribute(new Float32Array(PUFFS * 4), 4).setUsage(THREE.DynamicDrawUsage);
    quad.setAttribute("puff", this.data);
    this.mesh = new THREE.InstancedMesh(quad, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, uniforms: { light: { value: new THREE.Color(0.8, 0.8, 0.8) } },
      vertexShader: "attribute vec4 puff; varying vec2 q; varying vec4 d; void main() { q = uv * 2. - 1.; d = puff; vec4 c = viewMatrix * instanceMatrix * vec4( 0., 0., 0., 1. ); float s = length( instanceMatrix[ 0 ].xyz ); float t = puff.z; c.xy += mat2( cos( t ), - sin( t ), sin( t ), cos( t ) ) * position.xy * s; gl_Position = projectionMatrix * c; }",
      fragmentShader: `varying vec2 q; varying vec4 d; uniform vec3 light;
        float h( vec2 p ) { return fract( sin( dot( p, vec2( 12.9, 78.2 ) ) ) * 43758.5 ); }
        float n( vec2 p ) { vec2 i = floor( p ), f = fract( p ); f = f * f * ( 3. - 2. * f ); return mix( mix( h( i ), h( i + vec2( 1, 0 ) ), f.x ), mix( h( i + vec2( 0, 1 ) ), h( i + 1. ), f.x ), f.y ); }
        void main() { float r = length( q ); float a = smoothstep( 1., .1, r + n( q * 2.4 + d.z * 7. ) * .55 - .2 ) * d.x;
          vec3 c = d.y < .5 ? vec3( .72 ) : d.y < 1.5 ? vec3( .60, .50, .36 ) : d.y < 2.5 ? vec3( .66, .72, .76 ) : d.y < 3.5 ? vec3( .05 ) : vec3( 9., 4.2, 1.2 ) / max( light, .05 );
          gl_FragColor = vec4( c * light * ( .8 + .35 * q.y ), a ); }`,
    }), PUFFS);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 5;
    this.mesh.count = 0;
    this.group.add(marks, this.mesh);
  }

  set light(c: THREE.Color) { (this.mesh.material as THREE.ShaderMaterial).uniforms.light.value.copy(c); }

  puff(x: number, y: number, z: number, vx: number, vy: number, vz: number, size: number, life: number, kind: number, a: number) {
    if (this.puffs.length >= PUFFS) this.puffs.shift();
    this.puffs.push({ p: new THREE.Vector3(x, y, z), v: new THREE.Vector3(vx, vy, vz), age: 0, life, size, kind, a });
  }

  wheels(car: SimCar, dt: number, wet: number) {
    const b = car.body, speed = Math.hypot(b.velocity[0], b.velocity[2]);
    car.car.wheels.forEach((w, i) => {
      const key = `${car.id}/${i}`, loose = w.surface === "gravel" || w.surface === "sand" || w.surface === "grass";
      const slip = Math.max(0, w.strain - 1.05), a = w.onGround && !loose && w.surface !== "water" ? Math.min(1, slip * 0.9) * Math.min(1, w.load / 2500) * (1 - wet * 0.8) : w.onGround && loose && speed > 2 ? 0.22 : 0;
      const [wx, wy, wz] = w.at, y = wy + 0.012, p = this.last.get(key);
      const half = 0.075, h = Math.atan2(b.velocity[0], b.velocity[2]), lx = Math.cos(h) * half, lz = -Math.sin(h) * half;
      if (p && a > 0.03 && p.a > 0.03) {
        const d = Math.hypot(wx - p.x, wz - p.z);
        if (d < 0.25) return void this.smoke(car, w, i, slip, loose, speed, dt, wet);
        if (d < 4) {
          const P = this.marks.getAttribute("position") as THREE.BufferAttribute, S = this.marks.getAttribute("strength") as THREE.BufferAttribute, k = this.at * 4;
          P.setXYZ(k, p.x + p.lx, p.y, p.z + p.lz); P.setXYZ(k + 1, p.x - p.lx, p.y, p.z - p.lz); P.setXYZ(k + 2, wx - lx, y, wz - lz); P.setXYZ(k + 3, wx + lx, y, wz + lz);
          S.setX(k, p.a); S.setX(k + 1, p.a); S.setX(k + 2, a); S.setX(k + 3, a);
          P.addUpdateRange(k * 3, 12); S.addUpdateRange(k, 4);
          P.needsUpdate = S.needsUpdate = true;
          this.at = (this.at + 1) % MARKS;
        }
      }
      this.last.set(key, { x: wx, y, z: wz, lx, lz, a });
      this.smoke(car, w, i, slip, loose, speed, dt, wet);
    });
  }

  private smoke(car: SimCar, w: SimCar["car"]["wheels"][number], i: number, slip: number, loose: boolean, speed: number, dt: number, wet: number) {
    if (!w.onGround || !this.amount) return;
    const [wx, wy, wz] = w.at, b = car.body, r = Math.random, chance = dt * 26 * this.amount;
    if (loose && speed > 4 && i > 1 && r() < chance * Math.min(1, speed / 18) * (w.surface === "grass" ? 0.25 : 1) * (1 - wet * 0.8)) this.puff(wx, wy + 0.1, wz, b.velocity[0] * 0.25 + (r() - 0.5), 0.5 + r() * 0.6, b.velocity[2] * 0.25 + (r() - 0.5), 0.5, 1.5 + r() * 0.8, 1, 0.34);
    else if (!loose && wet > 0.35 && speed > 9 && r() < chance * Math.min(1, speed / 25)) this.puff(wx, wy + 0.15, wz, b.velocity[0] * 0.45 + (r() - 0.5) * 1.5, 0.9 + r(), b.velocity[2] * 0.45 + (r() - 0.5) * 1.5, 0.35, 0.7, 2, 0.2 * wet);
    else if (!loose && wet < 0.4 && slip > 0.55 && r() < chance * Math.min(1.2, slip)) this.puff(wx, wy + 0.08, wz, b.velocity[0] * 0.18 + (r() - 0.5) * 0.7, 0.35 + r() * 0.4, b.velocity[2] * 0.18 + (r() - 0.5) * 0.7, 0.35, 1.7 + r(), 0, Math.min(0.3, 0.1 + slip * 0.1));
  }

  update(dt: number) {
    let k = 0;
    this.puffs = this.puffs.filter((p) => (p.age += dt) < p.life);
    for (const p of this.puffs) {
      const t = p.age / p.life;
      p.v.multiplyScalar(Math.exp(-dt * 1.6));
      p.p.addScaledVector(p.v, dt);
      if (p.kind === 4) p.v.y -= dt * 9;
      const s = p.kind === 4 ? p.size : p.size + t * (p.kind === 2 ? 1.4 : 2.6);
      this.mesh.setMatrixAt(k, M.makeScale(s, s, s).setPosition(p.p));
      this.data.setXYZW(k, p.a * Math.min(1, t * 8) * (1 - t) ** 1.4, p.kind, p.life * 40 + t * 0.6, 0);
      k++;
    }
    this.mesh.count = k;
    this.mesh.instanceMatrix.needsUpdate = this.data.needsUpdate = true;
  }
  clear() { (this.marks.getAttribute("strength") as THREE.BufferAttribute).array.fill(0); this.marks.getAttribute("strength").needsUpdate = true; this.puffs = []; this.last.clear(); }
}
const M = new THREE.Matrix4();
