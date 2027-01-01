import * as THREE from "three";
import type { Weather } from "./ground.ts";

/** Layers of the wall texture. -1 is plain colour. */
export const WALL = { plaster: 0, brick: 1, redbrick: 2, tile: 3, slate: 4, tin: 5, concrete: 6, wood: 7, plain: -1 } as const;
export interface Mat { layer: number; tint: number; rough?: number; metal?: number; glow?: number; size?: number }

/** Collects walls, roofs, windows and posts into one mesh with one material. */
export class Kit {
  private pos = new Float32Array(3072); private nor = new Int8Array(4096); private uv = new Float32Array(2048); private col = new Uint8Array(4096); private data = new Uint8Array(4096); private index = new Uint32Array(6144);
  private n = 0; private i = 0;
  /** Twice as much room when it runs out. */
  private grow(points: number) {
    const more = <T extends Float32Array | Int8Array | Uint8Array | Uint32Array>(a: T, need: number): T => { if (need <= a.length) return a; const b = new (a.constructor as new (n: number) => T)(Math.max(need, a.length * 2)); b.set(a as never); return b; };
    const v = this.n + points; this.pos = more(this.pos, v * 3); this.nor = more(this.nor, v * 4); this.uv = more(this.uv, v * 2); this.col = more(this.col, v * 4); this.data = more(this.data, v * 4); this.index = more(this.index, this.i + points * 3);
  }
  private m = [1, 0, 0, 0];
  private c = new THREE.Color();

  at(x: number, y: number, z: number, turn: number) {
    this.m = [x, y, z, turn];
    this.cos = Math.cos(turn);
    this.sin = Math.sin(turn);
    return this;
  }
  private cos = 1;
  private sin = 0;

  /** A flat face through corners in order, seen from outside anticlockwise. */
  face(points: [number, number, number][], mat: Mat, uv?: [number, number][], shade?: number[]) {
    const [a, b, d] = [points[0], points[1], points[points.length - 1]];
    const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [d[0] - a[0], d[1] - a[1], d[2] - a[2]];
    let nx = u[1] * v[2] - u[2] * v[1], ny = u[2] * v[0] - u[0] * v[2], nz = u[0] * v[1] - u[1] * v[0];
    const l = Math.hypot(nx, ny, nz) || 1;
    nx /= l; ny /= l; nz /= l;
    const ul = Math.hypot(u[0], u[1], u[2]) || 1, base = this.n, size = mat.size ?? 2.4;
    this.c.set(mat.tint);
    this.grow(points.length); const byte = (v: number) => Math.max(0, Math.min(255, Math.round(v * 255)));
    points.forEach((p, k) => {
      const v = this.n++, q = [p[0] - a[0], p[1] - a[1], p[2] - a[2]], along = (q[0] * u[0] + q[1] * u[1] + q[2] * u[2]) / ul, up = Math.sqrt(Math.max(0, q[0] ** 2 + q[1] ** 2 + q[2] ** 2 - along * along)), s = shade ? shade[k] : 1;
      this.pos.set([this.m[0] + p[0] * this.cos + p[2] * this.sin, this.m[1] + p[1], this.m[2] - p[0] * this.sin + p[2] * this.cos], v * 3);
      this.nor.set([(nx * this.cos + nz * this.sin) * 127, ny * 127, (-nx * this.sin + nz * this.cos) * 127], v * 4);
      this.uv.set(uv ? uv[k] : [along / size, up / size], v * 2);
      // Square roots, so that a byte is enough for dark paint too; the shader squares them again.
      this.col.set([byte(Math.sqrt(this.c.r * s)), byte(Math.sqrt(this.c.g * s)), byte(Math.sqrt(this.c.b * s)), 255], v * 4);
      this.data.set([mat.layer + 1, byte(mat.rough ?? 0.9), byte(mat.metal ?? 0), byte((mat.glow ?? 0) / 6)], v * 4);
    });
    for (let k = 1; k < points.length - 1; k++) { this.index.set([base, base + k, base + k + 1], this.i); this.i += 3; }
  }

  box(x: number, y: number, z: number, hx: number, hy: number, hz: number, mat: Mat, skip = "") {
    const X = [x - hx, x + hx], Y = [y - hy, y + hy], Z = [z - hz, z + hz];
    const f = (n: string, p: [number, number, number][]) => { if (!skip.includes(n)) this.face(p, mat); };
    f("f", [[X[0], Y[0], Z[1]], [X[1], Y[0], Z[1]], [X[1], Y[1], Z[1]], [X[0], Y[1], Z[1]]]);
    f("b", [[X[1], Y[0], Z[0]], [X[0], Y[0], Z[0]], [X[0], Y[1], Z[0]], [X[1], Y[1], Z[0]]]);
    f("l", [[X[1], Y[0], Z[1]], [X[1], Y[0], Z[0]], [X[1], Y[1], Z[0]], [X[1], Y[1], Z[1]]]);
    f("r", [[X[0], Y[0], Z[0]], [X[0], Y[0], Z[1]], [X[0], Y[1], Z[1]], [X[0], Y[1], Z[0]]]);
    f("t", [[X[0], Y[1], Z[1]], [X[1], Y[1], Z[1]], [X[1], Y[1], Z[0]], [X[0], Y[1], Z[0]]]);
    f("d", [[X[0], Y[0], Z[0]], [X[1], Y[0], Z[0]], [X[1], Y[0], Z[1]], [X[0], Y[0], Z[1]]]);
  }

  /** A square beam from one point to another, in any direction. */
  beam(a: [number, number, number], b: [number, number, number], half: number, mat: Mat) {
    const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = Math.hypot(d[0], d[1], d[2]), flat = Math.hypot(d[0], d[2]), s = flat < 1e-6 ? [1, 0, 0] : [d[2] / flat, 0, -d[0] / flat], u = [(d[1] * s[2] - d[2] * s[1]) / l, (d[2] * s[0] - d[0] * s[2]) / l, (d[0] * s[1] - d[1] * s[0]) / l];
    const c = (p: number[], i: number, j: number) => [0, 1, 2].map((q) => p[q] + (s[q] * i + u[q] * j) * half) as [number, number, number], ring = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
    for (let q = 0; q < 4; q++) { const [i, j] = ring[q], [m, n] = ring[(q + 1) % 4]; this.face([c(a, m, n), c(a, i, j), c(b, i, j), c(b, m, n)], mat); }
  }

  /** A round crown, a knob, a lump: n sides, half as many rows. */
  ball(x: number, y: number, z: number, r: number, mat: Mat, n = 8, tall = 1, rough = 0) {
    const from = this.n, rows = Math.max(3, n >> 1), p = (i: number, j: number): [number, number, number] => { const a = ((i % n) / n) * 6.2832, b = (j / rows) * Math.PI, w = j === 0 || j === rows ? 1 : 1 + Math.sin((i % n) * 12.9 + j * 78.2) * rough; return [x + Math.sin(b) * Math.sin(a) * r * w, y - Math.cos(b) * r * tall * w, z + Math.sin(b) * Math.cos(a) * r * w]; };
    for (let j = 0; j < rows; j++) for (let i = 0; i < n; i++) this.face(j === 0 ? [p(i, 0), p(i + 1, 1), p(i, 1)] : j === rows - 1 ? [p(i, j), p(i + 1, j), p(i, rows)] : [p(i, j), p(i + 1, j), p(i + 1, j + 1), p(i, j + 1)], mat);
    // Round things are lit round: every normal points away from the middle.
    const c = [this.m[0] + x * this.cos + z * this.sin, this.m[1] + y, this.m[2] - x * this.sin + z * this.cos];
    for (let v = from; v < this.n; v++) { const d = [0, 1, 2].map((q) => this.pos[v * 3 + q] - c[q]), l = Math.hypot(...d) || 1; for (let q = 0; q < 3; q++) this.nor[v * 4 + q] = (d[q] / l) * 127; }
  }

  /** An upright pipe with n sides. */
  pipe(x: number, y0: number, y1: number, z: number, r: number, mat: Mat, n = 6, r1 = r) {
    for (let k = 0; k < n; k++) {
      const a = (k / n) * Math.PI * 2, b = ((k + 1) / n) * Math.PI * 2;
      this.face([[x + Math.sin(a) * r, y0, z + Math.cos(a) * r], [x + Math.sin(b) * r, y0, z + Math.cos(b) * r], [x + Math.sin(b) * r1, y1, z + Math.cos(b) * r1], [x + Math.sin(a) * r1, y1, z + Math.cos(a) * r1]], mat);
    }
  }

  /** The bare numbers, to be sent from the worker to the page. */
  take() { return { pos: this.pos.slice(0, this.n * 3), nor: this.nor.slice(0, this.n * 4), uv: this.uv.slice(0, this.n * 2), col: this.col.slice(0, this.n * 4), data: this.data.slice(0, this.n * 4), index: this.index.slice(0, this.i) }; }
}
export type Cut = ReturnType<Kit["take"]>;

export function geometryOf(k: Cut): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(k.pos, 3)); g.setAttribute("normal", new THREE.BufferAttribute(k.nor, 4, true)); g.setAttribute("uv", new THREE.BufferAttribute(k.uv, 2)); g.setAttribute("color", new THREE.BufferAttribute(k.col, 4, true)); g.setAttribute("kit", new THREE.BufferAttribute(k.data, 4, true));
  g.setIndex(new THREE.BufferAttribute(k.index, 1)); g.computeBoundingSphere(); return g;
}

export function kitMaterial(colour: THREE.DataArrayTexture, shape: THREE.DataArrayTexture, weather: Weather): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { tileColour: { value: colour }, tileShape: { value: shape }, wet: weather.wet, night: weather.night, bounce: weather.bounce });
    s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nattribute vec4 kit; varying vec4 vKit; varying vec2 vTile; varying vec3 vPlace;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvKit = vec4( kit.x * 255. - 1., kit.yz, kit.w * 6. ); vTile = uv; vPlace = position;").replace("#include <color_vertex>", "vColor = color; vColor.rgb *= vColor.rgb;");
    s.fragmentShader = s.fragmentShader
      .replace("#include <common>", `#include <common>
        precision highp sampler2DArray;
        varying vec4 vKit; varying vec2 vTile; varying vec3 vPlace;
        uniform sampler2DArray tileColour, tileShape; uniform float wet, night, bounce; vec3 tileN; float tileR;`)
      .replace("#include <map_fragment>", `
        tileN = vec3( .5, .5, 1. ); tileR = vKit.y;
        if ( vKit.x > -.5 ) {
          vec3 at = vec3( vTile, floor( vKit.x + .5 ) );
          vec3 t = texture( tileColour, at ).rgb;
          tileN = texture( tileShape, at ).rgb; tileR = clamp( tileN.b * vKit.y * 1.1, 0., 1. );
          // Painted plaster and tin take the colour of the paint, not of the photograph.
          float grey = dot( t, vec3( .3, .59, .11 ) );
          diffuseColor.rgb *= vKit.x < .5 || vKit.x > 4.5 ? mix( vec3( grey * 2.5 ), t * 1.8, .2 ) : vKit.x > 6.5 ? vec3( grey * 3.1 ) + t * .6 : t * 1.5;
        }
        tileR = mix( tileR, tileR * .5, wet * .7 );
        diffuseColor.rgb *= mix( 1., .72, wet );`)
      .replace("#include <roughnessmap_fragment>", "float roughnessFactor = tileR;")
      .replace("#include <metalnessmap_fragment>", "float metalnessFactor = vKit.z;")
      .replace("#include <normal_fragment_maps>", `
        if ( vKit.x > -.5 ) {
          vec3 q0 = dFdx( - vViewPosition ), q1 = dFdy( - vViewPosition ); vec2 s0 = dFdx( vTile ), s1 = dFdy( vTile );
          vec3 T = q0 * s1.y - q1 * s0.y, B = q1 * s0.x - q0 * s1.x; float d = max( dot( T, T ), dot( B, B ) );
          float k = d == 0. ? 0. : inversesqrt( d ); vec2 b = tileN.rg * 2. - 1.;
          float turn = sign( s0.x * s1.y - s1.x * s0.y );
          normal = normalize( normal + ( T * b.x + B * b.y ) * k * turn * .9 );
        }`)
      .replace("#include <emissivemap_fragment>", `
        // Light thrown back by the street and the houses opposite: walls in the shade are never black.
        totalEmissiveRadiance += diffuseColor.rgb * bounce * ( 1. - vKit.z );
        totalEmissiveRadiance += diffuseColor.rgb * vKit.w * ( vKit.w > 1.5 ? .4 + night * 2. : night );`);
  };
  return m;
}
