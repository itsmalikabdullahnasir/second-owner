import * as THREE from "three";
import { CELL, groundOf, N, noise, puddle, type Land } from "../../shared/world/land.ts";
import { SIZE } from "../../shared/world/layout.ts";
import type { GroundPoint } from "../../shared/vehicle.ts";

const CHUNK = 64; // cells
export interface Weather { wet: { value: number }; time: { value: number }; night: { value: number }; /** Daylight that comes back from the ground, for walls. */ bounce: { value: number } }

/** What the GPU knows about the land: height; slope, distance to the road and puddles; surface. Pure data, made in a worker. */
export function landTextures(land: Land) {
  const height = new Float32Array(N * N), shape = new Uint16Array(N * N * 4), kind = new Uint8Array(N * N * 4), soft = new Uint8Array(N * N * 4);
  const ground = groundOf(land), p: GroundPoint = { y: 0, nx: 0, ny: 1, nz: 0, surface: "grass", water: 0 };
  const half = THREE.DataUtils.toHalfFloat, near = (v: number) => half(Math.max(-20, Math.min(20, v)));
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const at = j * N + i, x = i * CELL - SIZE / 2, z = j * CELL - SIZE / 2;
    ground(x, z, p);
    height[at] = p.y;
    shape[at * 4] = half(p.nx);
    shape[at * 4 + 1] = half(p.nz);
    shape[at * 4 + 2] = near(land.roadEdge[at]);
    shape[at * 4 + 3] = near(land.areaEdge[at]);
    kind[at * 4] = land.roadKind[at];
    kind[at * 4 + 1] = land.areaKind[at];
    soft[at * 4] = puddle(x, z) * 255;
    soft[at * 4 + 1] = Math.max(0, Math.min(255, (noise(x * 0.012, z * 0.012) * 0.6 + noise(x * 0.05, z * 0.05) * 0.4) * 160 + 128));
  }
  return { height, shape, kind, soft };
}
export type LandData = ReturnType<typeof landTextures>;

export const NOISE_GLSL = `
  float hash12( vec2 p ) { vec3 q = fract( vec3( p.xyx ) * .1031 ); q += dot( q, q.yzx + 33.33 ); return fract( ( q.x + q.y ) * q.z ); }
  float soft( vec2 p ) { vec2 i = floor( p ), f = fract( p ); f = f * f * ( 3. - 2. * f ); return mix( mix( hash12( i ), hash12( i + vec2( 1, 0 ) ), f.x ), mix( hash12( i + vec2( 0, 1 ) ), hash12( i + 1. ), f.x ), f.y ); }`;

export class GroundView {
  group = new THREE.Group();
  material: THREE.MeshStandardMaterial;
  uniforms: Record<string, THREE.IUniform>;
  private levels: { mesh: THREE.InstancedMesh; stride: number }[] = [];
  private frustum = new THREE.Frustum();
  private box = new THREE.Box3();
  private tops: Float32Array;

  constructor(data: LandData, colour: THREE.DataArrayTexture, shape: THREE.DataArrayTexture, weather: Weather, private reach = 1) {
    const tex = (a: Float32Array | Uint16Array | Uint8Array, type: THREE.TextureDataType, format: THREE.PixelFormat, filter: THREE.MagnificationTextureFilter) => {
      const t = new THREE.DataTexture(a as Uint8Array<ArrayBuffer>, N, N, format, type);
      t.magFilter = filter;
      t.minFilter = filter;
      t.needsUpdate = true;
      return t;
    };
    const uniforms = this.uniforms = {
      heights: { value: tex(data.height, THREE.FloatType, THREE.RedFormat, THREE.NearestFilter) },
      shapes: { value: tex(data.shape, THREE.HalfFloatType, THREE.RGBAFormat, THREE.LinearFilter) },
      kinds: { value: tex(data.kind, THREE.UnsignedByteType, THREE.RGBAFormat, THREE.NearestFilter) },
      softs: { value: tex(data.soft, THREE.UnsignedByteType, THREE.RGBAFormat, THREE.LinearFilter) },
      tileColour: { value: colour }, tileShape: { value: shape }, wet: weather.wet, time: weather.time,
    };
    const m = (this.material = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0 }));
    m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, uniforms);
      s.vertexShader = s.vertexShader
        .replace("#include <common>", `#include <common>
          uniform sampler2D heights; varying vec3 vWorld;`)
        .replace("#include <begin_vertex>", `
          vec2 land = ( instanceMatrix * vec4( position.x, 0., position.z, 1. ) ).xz;
          ivec2 at = ivec2( clamp( ( land + ${SIZE / 2}. ) / ${CELL}. + .5, 0., ${N - 1}. ) );
          float high = texelFetch( heights, at, 0 ).r;
          vec3 transformed = vec3( position.x, high + position.y, position.z );
          vWorld = vec3( land.x, transformed.y, land.y );`)
        .replace("#include <beginnormal_vertex>", "vec3 objectNormal = vec3( 0., 1., 0. );");
      s.fragmentShader = s.fragmentShader
        .replace("#include <common>", `#include <common>
          precision highp sampler2DArray;
          varying vec3 vWorld;
          uniform sampler2D shapes, kinds, softs; uniform sampler2DArray tileColour, tileShape; uniform float wet, time;
          ${NOISE_GLSL}
          vec3 landNormal; float puddles; float landRough;
          // One tile at two scales, so that the eye finds no pattern.
          void tile( float layer, float size, float weight, float far, inout vec3 c, inout vec3 n ) {
            if ( weight < .004 ) return;
            vec2 p = vWorld.xz / size;
            vec2 q = mat2( .83, .56, -.56, .83 ) * vWorld.xz / ( size * 3.7 );
            c += mix( texture( tileColour, vec3( p, layer ) ).rgb, texture( tileColour, vec3( q, layer ) ).rgb, far ) * weight;
            n += mix( texture( tileShape, vec3( p, layer ) ).rgb, texture( tileShape, vec3( q, layer ) ).rgb, far * .8 ) * weight;
          }`)
        .replace("#include <map_fragment>", `
          vec2 cell = ( vWorld.xz + ${SIZE / 2}. ) / ${CELL}. + .5;
          vec4 S = texture2D( shapes, cell / ${N}. );
          vec4 K = texelFetch( kinds, ivec2( cell ), 0 );
          vec4 O = texture2D( softs, cell / ${N}. );
          landNormal = normalize( vec3( S.x, sqrt( max( .05, 1. - dot( S.xy, S.xy ) ) ), S.y ) );
          float dist = length( cameraPosition - vWorld );
          float far = clamp( .3 + smoothstep( 12., 90., dist ) * .5, 0., 1. );
          float grain = soft( vWorld.xz * 1.7 ) * .6 + soft( vWorld.xz * 6.3 ) * .4;
          float broad = O.g, line = .02 + dist * .0012;
          int road = int( K.r * 255. + .5 ), area = int( K.g * 255. + .5 );
          float ragged = road == 4 || road == 5 ? 1.2 : 0.;
          float inArea = 1. - smoothstep( - line, line, S.w + ( grain - .5 ) * .1 );
          if ( road == 1 ) ragged = .3 * ( 1. - inArea );
          float edge = S.z + ( grain - .5 ) * ragged;
          float onRoad = 1. - smoothstep( - line, line, edge );
          float paved = inArea * ( 1. - onRoad );
          float wild = ( 1. - onRoad ) * ( 1. - inArea );
          float verge = wild * ( 1. - smoothstep( .3, 1.6, min( edge, S.w ) + ( grain - .5 ) * 1.4 ) );
          float steep = 1. - landNormal.y;
          float rock = smoothstep( .13, .26, steep + ( grain - .5 ) * .1 ) * wild;
          float beach = ( 1. - smoothstep( 2.6, 3.6, vWorld.y + ( broad - .5 ) * 1.2 + ( grain - .5 ) * .4 ) ) * ( 1. - step( -430., vWorld.z ) ) * wild * ( 1. - rock );
          float dry = smoothstep( .45, .75, broad + ( grain - .5 ) * .5 );
          float open = max( 0., wild - max( verge, max( rock, beach ) ) );
          vec3 c = vec3( 0. ), n = vec3( 0. );
          float asphalt = road == 1 ? onRoad : 0.;
          float concrete = ( road == 2 ? onRoad : 0. ) + ( area == 2 ? paved : 0. );
          float cobbles = ( road == 3 ? onRoad : 0. ) + ( area == 3 ? paved : 0. );
          float gravel = max( 0., verge - max( rock, beach ) ) + ( road == 4 ? onRoad : 0. ) + ( area == 4 ? paved : 0. );
          tile( 5., 3., beach + ( road == 5 ? onRoad : 0. ), far, c, n );
          tile( 6., 7., rock, far, c, n );
          tile( 0., 2.6, open * ( 1. - dry ), far, c, n );
          tile( 7., 3., open * dry, far, c, n );
          tile( 4., 3.2, gravel, far, c, n );
          tile( 1., 3.4, asphalt, far, c, n );
          tile( 2., 3.2, concrete, far * .5, c, n );
          tile( 3., 2.6, cobbles, far * .5, c, n );
          // Grass is never one green, asphalt is patched and polished by tyres.
          c = mix( c, c * mix( vec3( .50, .78, .30 ), vec3( .62, .72, .38 ), clamp( broad * .8 + grain * .35, 0., 1. ) ), open );
          c = mix( c, c * vec3( .92, 1.28, 1.62 ), gravel );
          c = mix( c, c * vec3( .8, .85, .86 ), rock );
          float patchy = soft( vWorld.xz * .13 ) * .5 + soft( vWorld.xz * .5 ) * .3 + grain * .2;
          c = mix( c, c * ( .85 + patchy * .7 ), asphalt );
          c = mix( c, c * mix( vec3( .58, .63, .67 ), vec3( .92, .97, 1. ), patchy ), concrete );
          c = mix( c, c * ( .7 + patchy * .5 ), cobbles );
          // Oil in the middle of the lanes, dirt in the gutter, kerb stones where the road meets the paving.
          float inner = - S.z;
          c *= 1. - onRoad * .16 * smoothstep( .5, .8, soft( vWorld.xz * .35 + 9. ) );
          c *= 1. - .35 * onRoad * inArea * ( 1. - smoothstep( .0, .5, inner ) );
          float kerb = inArea * smoothstep( - line, line, S.z ) * ( 1. - smoothstep( .2, .2 + line, S.z ) ) * ( road == 1 || road == 3 ? 1. : 0. );
          c = mix( c, vec3( .36, .35, .33 ) * ( .8 + grain * .4 ), kerb * .85 );
          c *= 1. - .5 * inArea * ( 1. - smoothstep( .0, .06 + line, abs( S.z ) ) ) * ( road == 1 || road == 3 ? 1. : 0. );
          float paintWear = smoothstep( .2, .55, grain + .15 );
          c = mix( c, vec3( .6, .58, .53 ), asphalt * ( 1. - smoothstep( .05, .05 + line, abs( inner - .32 ) ) ) * paintWear * .75 );
          puddles = clamp( O.r + ( soft( vWorld.xz * .9 ) - .5 ) * .5, 0., 1. );
          float hard = clamp( asphalt + concrete + cobbles, 0., 1. );
          float water = clamp( wet * 1.4 - .4 + puddles * wet * 1.2, 0., 1. ) * hard;
          float standing = smoothstep( .55, .8, puddles * wet * 1.35 ) * hard * step( .97, landNormal.y );
          float damp = wet * mix( .75, 1., hard );
          c *= mix( 1., .52, damp );
          diffuseColor.rgb *= c;
          landRough = mix( n.b, .93, open );
          landRough = mix( landRough, landRough * .42, damp * hard );
          landRough = mix( landRough, .16, water * .75 );
          landRough = mix( landRough, .035, standing );
          vec2 bump = ( n.rg * 2. - 1. ) * mix( 1.1, .0, standing ) * ( 1. - water * .55 );
          if ( standing > 0. && wet > .3 ) bump += ( vec2( soft( vWorld.xz * 14. + time * 9. ), soft( vWorld.zx * 14. - time * 8. ) ) - .5 ) * .10 * standing;
          landNormal = normalize( landNormal + vec3( bump.x, 0., - bump.y ) * ( 1. - smoothstep( 40., 160., dist ) * .7 ) );`)
        .replace("#include <roughnessmap_fragment>", "float roughnessFactor = landRough;")
        .replace("#include <normal_fragment_maps>", "normal = normalize( ( viewMatrix * vec4( landNormal, 0. ) ).xyz );");
    };
    const count = Math.ceil((N - 1) / CHUNK);
    this.tops = new Float32Array(count * count * 2);
    for (let cj = 0; cj < count; cj++) for (let ci = 0; ci < count; ci++) {
      let low = 1e9, high = -1e9;
      for (let j = cj * CHUNK; j <= Math.min(N - 1, (cj + 1) * CHUNK); j += 4) for (let i = ci * CHUNK; i <= Math.min(N - 1, (ci + 1) * CHUNK); i += 4) { const h = data.height[j * N + i]; low = Math.min(low, h); high = Math.max(high, h); }
      this.tops[(cj * count + ci) * 2] = low - 2;
      this.tops[(cj * count + ci) * 2 + 1] = high + 1;
    }
    for (const stride of [1, 2, 4, 8]) {
      const mesh = new THREE.InstancedMesh(patch(stride), m, count * count);
      mesh.frustumCulled = false;
      mesh.receiveShadow = true;
      mesh.count = 0;
      this.levels.push({ mesh, stride });
      this.group.add(mesh);
    }
  }

  private matrix = new THREE.Matrix4();
  private view = new THREE.Matrix4();
  update(camera: THREE.Camera) {
    const count = Math.ceil((N - 1) / CHUNK), size = CHUNK * CELL;
    this.frustum.setFromProjectionMatrix(this.view.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    for (const l of this.levels) l.mesh.count = 0;
    const p = camera.position;
    for (let j = 0; j < count; j++) for (let i = 0; i < count; i++) {
      const x = i * size - SIZE / 2, z = j * size - SIZE / 2, k = (j * count + i) * 2;
      this.box.min.set(x, this.tops[k], z);
      this.box.max.set(x + size, this.tops[k + 1], z + size);
      if (!this.frustum.intersectsBox(this.box)) continue;
      const d = this.box.distanceToPoint(p) / this.reach;
      const l = this.levels[d < 70 ? 0 : d < 210 ? 1 : d < 480 ? 2 : 3].mesh;
      l.setMatrixAt(l.count++, this.matrix.makeTranslation(x, 0, z));
    }
    for (const l of this.levels) l.mesh.instanceMatrix.needsUpdate = true;
  }
}

/** A square of land with a skirt that hides the cracks to its neighbours. */
function patch(stride: number): THREE.BufferGeometry {
  const n = CHUNK / stride, pos: number[] = [], index: number[] = [];
  for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) pos.push(i * stride * CELL, 0, j * stride * CELL);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const a = j * (n + 1) + i; index.push(a, a + n + 1, a + 1, a + 1, a + n + 1, a + n + 2); }
  const skirt = (list: number[]) => {
    const base = pos.length / 3;
    for (const a of list) pos.push(pos[a * 3], -1.2 * stride, pos[a * 3 + 2]);
    for (let k = 0; k < list.length - 1; k++) index.push(list[k], list[k + 1], base + k, base + k, list[k + 1], base + k + 1);
  };
  const row = Array.from({ length: n + 1 }, (_, k) => k);
  skirt(row);
  skirt(row.map((k) => n * (n + 1) + k).reverse());
  skirt(row.map((k) => k * (n + 1)).reverse());
  skirt(row.map((k) => k * (n + 1) + n));
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("normal", new THREE.Float32BufferAttribute(new Float32Array(pos.length).map((_, k) => (k % 3 === 1 ? 1 : 0)), 3));
  g.setIndex(index);
  return g;
}
