import * as THREE from "three";
import { CELL, N } from "../../shared/world/land.ts";
import { SIZE } from "../../shared/world/layout.ts";
import { rng } from "../../shared/world/town.ts";
import { NOISE_GLSL } from "./ground.ts";

/** Tufts of grass around the camera. They sit on a grid that wraps round, and the graphics card finds their height. */
export function grassMesh(uniforms: Record<string, THREE.IUniform>, count: number, reach: number): THREE.InstancedMesh {
  const r = rng(77), pos: number[] = [], nor: number[] = [], tip: number[] = [];
  for (let k = 0; k < 11; k++) {
    const a = r() * 6.283, d = r() * 0.2, x = Math.cos(a) * d, z = Math.sin(a) * d, t = r() * 6.283, w = 0.011 + r() * 0.013, h = 0.14 + r() * 0.24, lean = 0.05 + r() * 0.13, b = r() * 6.283;
    const c = Math.cos(t) * w, s = Math.sin(t) * w, mx = x + Math.cos(b) * lean * 0.35, mz = z + Math.sin(b) * lean * 0.35, ex = x + Math.cos(b) * lean, ez = z + Math.sin(b) * lean;
    const A = [x - c, 0, z - s], B = [x + c, 0, z + s], C = [mx + c * 0.7, h * 0.6, mz + s * 0.7], D = [mx - c * 0.7, h * 0.6, mz - s * 0.7], E = [ex, h, ez];
    for (const [p, q] of [[A, 0], [B, 0], [C, 0.6], [A, 0], [C, 0.6], [D, 0.6], [D, 0.6], [C, 0.6], [E, 1]] as const) { pos.push(...p); tip.push(q); nor.push(Math.cos(b) * 0.35, 1, Math.sin(b) * 0.35); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute("tip", new THREE.Float32BufferAttribute(tip, 1));
  const m = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.85 });
  const at = { value: new THREE.Vector2() };
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, uniforms, { eye: at });
    s.vertexShader = s.vertexShader
      .replace("#include <common>", `#include <common>
        attribute float tip; uniform sampler2D heights, shapes, softs; uniform vec2 eye; uniform float time; varying vec3 vBlade; ${NOISE_GLSL}
        float groundAt( vec2 p ) { vec2 u = ( p + ${SIZE / 2}. ) / ${CELL}.; ivec2 i = ivec2( floor( u ) ); vec2 f = fract( u );
          return mix( mix( texelFetch( heights, i, 0 ).r, texelFetch( heights, i + ivec2( 1, 0 ), 0 ).r, f.x ), mix( texelFetch( heights, i + ivec2( 0, 1 ), 0 ).r, texelFetch( heights, i + 1, 0 ).r, f.x ), f.y ); }`)
      .replace("#include <beginnormal_vertex>", "vec3 objectNormal = normalize( normal );")
      .replace("#include <begin_vertex>", `
        vec4 I = instanceMatrix[ 3 ]; float size = instanceMatrix[ 0 ].x, turn = instanceMatrix[ 1 ].x;
        vec2 p = I.xz + ${(reach * 2).toFixed(1)} * floor( ( eye - I.xz ) / ${(reach * 2).toFixed(1)} + .5 );
        vec4 S = texture2D( shapes, ( p + ${SIZE / 2}. ) / ${CELL * N}. + ${0.5 / N} );
        float broad = texture2D( softs, ( p + ${SIZE / 2}. ) / ${CELL * N}. + ${0.5 / N} ).g;
        float y = groundAt( p ), patchy = soft( p * .35 );
        float edge = min( S.z, S.w );
        float ok = step( .55 + patchy * .9, edge ) * step( 3.7, y ) * step( length( S.xy ), .42 ) * smoothstep( .22, .4, patchy + ( 1. - smoothstep( 1., 5., edge ) ) * .5 );
        float away = 1. - smoothstep( ${(reach * 0.55).toFixed(1)}, ${reach.toFixed(1)}, distance( p, eye ) );
        float big = size * ok * away * ( .65 + .9 * ( 1. - broad ) );
        vec3 transformed = position; float cs = cos( turn ), sn = sin( turn );
        transformed.xz = mat2( cs, sn, - sn, cs ) * transformed.xz * ( .5 + .5 * big ); transformed.y *= big;
        float wind = soft( p * .12 + time * .7 ) - .5;
        transformed.xz += vec2( wind * .22 + sin( time * 2.3 + p.x * 3. ) * .02 ) * tip * tip * big;
        if ( big < .06 ) transformed *= 0.;
        transformed += vec3( p.x, y - .02, p.y );
        vBlade = mix( vec3( .055, .075, .022 ), mix( vec3( .20, .26, .075 ), vec3( .36, .31, .15 ), clamp( broad * .9 + patchy * .3 - .15, 0., 1. ) ), tip );`)
      .replace("#include <defaultnormal_vertex>", "vec3 transformedNormal = normalMatrix * objectNormal;")
      .replace("#include <project_vertex>", "vec4 mvPosition = viewMatrix * vec4( transformed, 1. ); gl_Position = projectionMatrix * mvPosition;")
      .replace("#include <worldpos_vertex>", "vec4 worldPosition = vec4( transformed, 1. );");
    s.fragmentShader = s.fragmentShader.replace("#include <common>", "#include <common>\nvarying vec3 vBlade;").replace("#include <map_fragment>", "diffuseColor.rgb = vBlade;").replace("#include <normal_fragment_begin>", "#include <normal_fragment_begin>\nnormal = normalize( vNormal );");
  };
  const mesh = new THREE.InstancedMesh(g, m, count), M = new THREE.Matrix4();
  for (let k = 0; k < count; k++) { M.identity(); M.elements[0] = 0.75 + r() * 0.8; M.elements[4] = r() * 6.283; M.elements[12] = (r() - 0.5) * 2 * reach; M.elements[14] = (r() - 0.5) * 2 * reach; mesh.setMatrixAt(k, M); }
  mesh.frustumCulled = false;
  mesh.receiveShadow = true;
  mesh.onBeforeRender = (_r, _s, camera) => { at.value.set(camera.matrixWorld.elements[12], camera.matrixWorld.elements[14]); };
  return mesh;
}
