import * as THREE from "three";
import type { Weather } from "./ground.ts";

/** Layers of the wall texture. -1 is plain colour. */
export const WALL = { plaster: 0, brick: 1, redbrick: 2, tile: 3, slate: 4, tin: 5, concrete: 6, wood: 7, plain: -1 } as const;
export interface Mat { layer: number; tint: number; rough?: number; metal?: number; glow?: number; size?: number }

/** Collects walls, roofs, windows and posts into one mesh with one material. */
export class Kit {
  pos: number[] = []; nor: number[] = []; uv: number[] = []; col: number[] = []; data: number[] = []; index: number[] = [];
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
    const ul = Math.hypot(u[0], u[1], u[2]) || 1, base = this.pos.length / 3, size = mat.size ?? 2.4;
    this.c.set(mat.tint);
    points.forEach((p, k) => {
      this.pos.push(this.m[0] + p[0] * this.cos + p[2] * this.sin, this.m[1] + p[1], this.m[2] - p[0] * this.sin + p[2] * this.cos);
      this.nor.push(nx * this.cos + nz * this.sin, ny, -nx * this.sin + nz * this.cos);
      const q = [p[0] - a[0], p[1] - a[1], p[2] - a[2]];
      const along = (q[0] * u[0] + q[1] * u[1] + q[2] * u[2]) / ul;
      const up = Math.sqrt(Math.max(0, q[0] ** 2 + q[1] ** 2 + q[2] ** 2 - along * along));
      this.uv.push(...(uv ? uv[k] : [along / size, up / size]));
      const s = shade ? shade[k] : 1;
      this.col.push(this.c.r * s, this.c.g * s, this.c.b * s);
      this.data.push(mat.layer, mat.rough ?? 0.9, mat.metal ?? 0, mat.glow ?? 0);
    });
    for (let k = 1; k < points.length - 1; k++) this.index.push(base, base + k, base + k + 1);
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

  /** An upright pipe with n sides. */
  pipe(x: number, y0: number, y1: number, z: number, r: number, mat: Mat, n = 6, r1 = r) {
    for (let k = 0; k < n; k++) {
      const a = (k / n) * Math.PI * 2, b = ((k + 1) / n) * Math.PI * 2;
      this.face([[x + Math.sin(a) * r, y0, z + Math.cos(a) * r], [x + Math.sin(b) * r, y0, z + Math.cos(b) * r], [x + Math.sin(b) * r1, y1, z + Math.cos(b) * r1], [x + Math.sin(a) * r1, y1, z + Math.cos(a) * r1]], mat);
    }
  }

  geometry(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute("normal", new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute("uv", new THREE.Float32BufferAttribute(this.uv, 2));
    g.setAttribute("color", new THREE.Float32BufferAttribute(this.col, 3));
    g.setAttribute("kit", new THREE.Float32BufferAttribute(this.data, 4));
    g.setIndex(this.index);
    g.computeBoundingSphere();
    return g;
  }
}

export function kitMaterial(colour: THREE.DataArrayTexture, shape: THREE.DataArrayTexture, weather: Weather): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { tileColour: { value: colour }, tileShape: { value: shape }, wet: weather.wet, night: weather.night });
    s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nattribute vec4 kit; varying vec4 vKit; varying vec2 vTile; varying vec3 vPlace;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvKit = kit; vTile = uv; vPlace = position;");
    s.fragmentShader = s.fragmentShader
      .replace("#include <common>", `#include <common>
        precision highp sampler2DArray;
        varying vec4 vKit; varying vec2 vTile; varying vec3 vPlace;
        uniform sampler2DArray tileColour, tileShape; uniform float wet, night; vec3 tileN; float tileR;`)
      .replace("#include <map_fragment>", `
        tileN = vec3( .5, .5, 1. ); tileR = vKit.y;
        if ( vKit.x > -.5 ) {
          vec3 at = vec3( vTile, floor( vKit.x + .5 ) );
          vec3 t = texture( tileColour, at ).rgb;
          tileN = texture( tileShape, at ).rgb; tileR = clamp( tileN.b * vKit.y * 1.1, 0., 1. );
          // Painted plaster and tin take the colour of the paint, not of the photograph.
          float grey = dot( t, vec3( .3, .59, .11 ) );
          diffuseColor.rgb *= vKit.x < .5 || vKit.x > 4.5 ? mix( vec3( grey * 1.9 ), t * 1.5, .25 ) : vKit.x > 6.5 ? t * 2.2 : t * 1.25;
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
        totalEmissiveRadiance += diffuseColor.rgb * vKit.w * ( vKit.w > 1.5 ? .4 + night * 2. : night );`);
  };
  return m;
}
