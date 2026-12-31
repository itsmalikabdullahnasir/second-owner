import * as THREE from "three";

/** What the masks hold. One texel is about 6 mm of bodywork. */
export interface Coat {
  colour: THREE.ColorRepresentation;
  finish: "gloss" | "matt" | "metallic";
}

/** Noise shared by all bodywork: r cloudy, g blotches, b fine scratches, a grain. */
let noise: THREE.DataTexture | null = null;
export function detailNoise(): THREE.DataTexture {
  if (noise) return noise;
  const S = 512;
  const data = new Uint8Array(S * S * 4);
  let seed = 7;
  const random = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
  const octave = (cells: number) => {
    const g = Float32Array.from({ length: cells * cells }, random);
    return (x: number, y: number) => {
      const u = (x / S) * cells, v = (y / S) * cells;
      const i = Math.floor(u), j = Math.floor(v);
      const f = u - i, h = v - j;
      const s = f * f * (3 - 2 * f), t = h * h * (3 - 2 * h);
      const at = (a: number, b: number) => g[((b + cells) % cells) * cells + ((a + cells) % cells)];
      return (at(i, j) * (1 - s) + at(i + 1, j) * s) * (1 - t) + (at(i, j + 1) * (1 - s) + at(i + 1, j + 1) * s) * t;
    };
  };
  const cloud = [4, 8, 16, 32, 64, 128].map(octave);
  const blotch = [16, 32, 64, 128, 256].map(octave);
  const lines = new Float32Array(S * S);
  for (let k = 0; k < 900; k++) {
    let x = random() * S, y = random() * S;
    const a = random() * Math.PI * 2, bend = (random() - 0.5) * 0.01, long = 20 + random() * 120, deep = 0.3 + random() * 0.7;
    for (let q = 0, d = a; q < long; q += 0.7, d += bend) {
      x += Math.cos(d) * 0.7;
      y += Math.sin(d) * 0.7;
      const at = ((Math.floor(y) + S * 4) % S) * S + ((Math.floor(x) + S * 4) % S);
      lines[at] = Math.max(lines[at], deep * Math.sin((q / long) * Math.PI));
    }
  }
  for (let y = 0; y < S; y++)
    for (let x = 0; x < S; x++) {
      const at = y * S + x;
      let c = 0, b = 0;
      cloud.forEach((f, i) => (c += f(x, y) * 0.5 ** (i + 1)));
      blotch.forEach((f, i) => (b += f(x, y) * [0.34, 0.26, 0.18, 0.13, 0.09][i]));
      data[at * 4] = c * 259;
      data[at * 4 + 1] = Math.min(255, Math.max(0, (b - 0.5) * 2.4 + 0.5) * 255);
      data[at * 4 + 2] = lines[at] * 255;
      data[at * 4 + 3] = random() * 255;
    }
  noise = new THREE.DataTexture(data, S, S);
  noise.wrapS = noise.wrapT = THREE.RepeatWrapping;
  noise.magFilter = THREE.LinearFilter;
  noise.minFilter = THREE.LinearMipmapLinearFilter;
  noise.generateMipmaps = true;
  noise.anisotropy = 8;
  noise.needsUpdate = true;
  return noise;
}

const plain = (r: number, g: number, b: number, a: number) => {
  const t = new THREE.DataTexture(new Uint8Array([r, g, b, a]), 1, 1);
  t.needsUpdate = true;
  return t;
};

/** Baked shading in the vertex colour darkens the light from the sky and its reflections, not the lamps and the sun. */
export function shadeByVertex(shader: { fragmentShader: string }) {
  shader.fragmentShader = shader.fragmentShader
    .replace("#include <color_fragment>", "float baked = vColor.r;")
    .replace(
      "#include <aomap_fragment>",
      `float open = baked * baked * 0.6 + baked * 0.4;
       reflectedLight.indirectDiffuse *= open;
       #if defined( USE_ENVMAP )
         float shine = clamp( pow( saturate( dot( geometryNormal, geometryViewDir ) ) + open, exp2( - 16.0 * material.roughness - 1.0 ) ) - 1.0 + open, 0.0, 1.0 ) * smoothstep( 0.0, 0.5, open );
         reflectedLight.indirectSpecular *= shine;
         #ifdef USE_CLEARCOAT
           clearcoatSpecularIndirect *= shine;
         #endif
       #endif`,
    );
}

export interface PaintUniforms {
  /** r dirt, g rust, b paint, a primer */
  layers: { value: THREE.Texture };
  /** r scratches, g polish, b filler, a wetness of the surface */
  finish: { value: THREE.Texture };
  detail: { value: THREE.Texture };
  flakes: { value: number };
  rain: { value: number };
  under: { value: THREE.Color };
  /** While a car is being painted: the colour that is still on the rest of it. finish.a says where the new coat is. */
  before: { value: THREE.Color };
  fresh: { value: number };
  /** Stripes and stickers, drawn on the body from the side and from above. */
  decals: { value: THREE.Texture | null };
  decalOn: { value: number };
}

export type CarPaint = THREE.MeshPhysicalMaterial & { paint: PaintUniforms };

export function carPaint(coat: Coat): CarPaint {
  const m = new THREE.MeshPhysicalMaterial({ color: coat.colour, vertexColors: true, clearcoat: 1, clearcoatRoughness: 0.03, roughness: 0.42, metalness: 0 });
  const paint: PaintUniforms = { layers: { value: plain(0, 0, 255, 0) }, finish: { value: plain(0, 255, 0, 0) }, detail: { value: detailNoise() }, flakes: { value: 0 }, rain: { value: 0 }, under: { value: new THREE.Color(0xb9b7b0) }, before: { value: new THREE.Color() }, fresh: { value: 0 }, decals: { value: null }, decalOn: { value: 0 } };
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, paint);
    shader.vertexShader = shader.vertexShader.replace("#include <common>", "#include <common>\nvarying vec2 vBody; varying vec3 vCar; varying vec3 vCarN; attribute vec3 rest;").replace("#include <uv_vertex>", "#include <uv_vertex>\nvBody = uv; vCar = rest; vCarN = normal;");
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", `#include <common>
        varying vec2 vBody;
        uniform sampler2D layers, finish, detail;
        uniform float flakes, rain;
        uniform vec3 under, before;
        uniform float fresh, decalOn;
        uniform sampler2D decals;
        varying vec3 vCar, vCarN;
        vec3 lean( float h, vec3 n ) {
          vec3 dx = dFdx( vViewPosition ), dy = dFdy( vViewPosition );
          vec3 a = cross( dy, n ), b = cross( n, dx );
          float det = dot( dx, a );
          return normalize( abs( det ) * n + sign( det ) * ( dFdx( h ) * a + dFdy( h ) * b ) );
        }
        vec3 cell( vec2 p ) { vec3 q = vec3( dot( p, vec2( 127.1, 311.7 ) ), dot( p, vec2( 269.5, 183.3 ) ), dot( p, vec2( 419.2, 371.9 ) ) ); return fract( sin( q ) * 43758.5453 ); }`)
      .replace("#include <color_fragment>", `
        float baked = vColor.r;
        vec2 metre = vBody * 6.2;
        vec4 L = texture2D( layers, vBody ), F = texture2D( finish, vBody );
        vec4 wide = texture2D( detail, metre * 0.9 ), fine = texture2D( detail, metre * 5.0 + wide.rg );
        // Rust eats its way out of the middle of a spot and lifts the paint at its edge.
        float eat = L.g * 1.5 - 0.25 + ( wide.g - 0.5 ) * 0.7 + ( fine.g - 0.5 ) * 0.3;
        float rust = smoothstep( 0.42, 0.58, eat ) * step( 0.01, L.g );
        float blister = smoothstep( 0.18, 0.46, eat ) * step( 0.01, L.g ) * ( 1.0 - rust );
        float chip = ( fine.r - 0.5 ) * 0.25;
        float coated = smoothstep( 0.42, 0.58, L.b + chip * step( L.b, 0.985 ) );
        float primed = smoothstep( 0.42, 0.58, L.a + chip * step( L.a, 0.985 ) );
        float filler = F.b;
        float scratch = F.r * smoothstep( 0.25, 0.7, fine.b + texture2D( detail, metre * 2.3 ).b );
        float dull = ( 1.0 - F.g );
        float dust = clamp( L.r * ( 0.75 + 0.6 * ( wide.r - 0.5 ) ) , 0.0, 1.0 );
        vec3 steelTone = under * ( 0.8 + 0.3 * fine.r );
        vec3 rustTone = mix( vec3( 0.16, 0.055, 0.022 ), vec3( 0.42, 0.17, 0.055 ), fine.g ) * ( 0.65 + 0.7 * wide.r );
        vec3 primerTone = vec3( 0.36, 0.335, 0.32 );
        vec3 fillerTone = vec3( 0.52, 0.42, 0.33 );
        vec3 base = mix( steelTone, fillerTone, filler );
        base = mix( base, primerTone, primed );
        vec3 coatColour = mix( diffuseColor.rgb, before, fresh * ( 1.0 - F.a ) );
        if ( decalOn > 0.5 ) {
          // One picture holds three views: left side, right side, from above. Each 2.6 by 1 units of car length.
          float top = smoothstep( 0.72, 0.82, abs( normalize( vCarN ).y ) );
          vec2 sideAt = vec2( ( vCar.x > 0.0 ? - vCar.z : vCar.z ) / 5.2 + 0.5, ( vCar.x > 0.0 ? 2.0 : 1.0 ) / 3.0 + clamp( vCar.y / 1.8, 0.0, 1.0 ) / 3.0 );
          vec2 topAt = vec2( vCar.z / 5.2 + 0.5, clamp( vCar.x / 2.0 + 0.5, 0.0, 1.0 ) / 3.0 );
          vec4 dl = mix( texture2D( decals, sideAt ), texture2D( decals, topAt ), top );
          coatColour = mix( coatColour, dl.rgb, dl.a * ( abs( normalize( vCarN ).z ) > 0.86 ? 0.0 : 1.0 ) );
        }
        vec3 colour = mix( coatColour, coatColour * 0.82 + 0.06, dull * 0.75 );
        colour = mix( colour, colour * 0.55 + rustTone * 0.35, blister * 0.8 );
        base = mix( base, colour, coated );
        base = mix( base, mix( primerTone * 1.2, steelTone, 0.4 ), scratch * coated * 0.55 );
        base = mix( base, rustTone, rust );
        vec3 dustTone = vec3( 0.30, 0.255, 0.20 );
        base = mix( base, dustTone * ( 0.8 + 0.4 * wide.r ), dust * 0.88 );
        diffuseColor.rgb = base;
        float cover = coated * ( 1.0 - rust ) * ( 1.0 - dust );`)
      .replace("#include <roughnessmap_fragment>", `
        float roughnessFactor = roughness;
        roughnessFactor = mix( 0.48, roughnessFactor, coated );
        roughnessFactor = mix( roughnessFactor, 0.72, primed * ( 1.0 - coated ) );
        roughnessFactor = mix( roughnessFactor, 0.93, max( rust, dust ) );
        roughnessFactor = mix( roughnessFactor, 0.6, scratch * 0.6 );`)
      .replace("#include <metalnessmap_fragment>", `
        float metalnessFactor = metalness * coated;
        metalnessFactor = mix( metalnessFactor, 0.85, ( 1.0 - coated ) * ( 1.0 - primed ) * ( 1.0 - filler ) );
        metalnessFactor *= ( 1.0 - rust ) * ( 1.0 - dust );`)
      .replace("#include <normal_fragment_maps>", `
        vec3 smoothNormal = normal;
        float closeUp = 1.0 - smoothstep( 1.0, 9.0, length( vViewPosition ) );
        float relief = ( rust * ( fine.g + wide.g ) * 0.0016 + blister * wide.g * 0.0014 - scratch * 0.0003 ) * closeUp;
        normal = lean( relief, normal );
        if ( flakes > 0.0 ) {
          vec2 g = metre * 900.0;
          float seen = 1.0 - smoothstep( 0.25, 1.4, max( length( dFdx( g ) ), length( dFdy( g ) ) ) );
          vec3 r = cell( floor( g ) ) - 0.5;
          normal = normalize( normal + r * flakes * 0.55 * seen * cover );
        }`)
      .replace("#include <clearcoat_normal_fragment_begin>", `
        // Sprayed paint is never quite flat: a faint orange peel in the reflections.
        vec3 clearcoatNormal = lean( ( texture2D( detail, metre * 7.0 ).r * 0.00010 + relief * 0.8 ) * closeUp, smoothNormal );`)
      .replace("#include <lights_physical_fragment>", `#include <lights_physical_fragment>
        material.clearcoat *= cover * ( 1.0 - 0.75 * dull ) * ( 1.0 - blister * 0.6 ) * ( 1.0 - scratch * 0.5 );
        material.clearcoatRoughness = min( 1.0, material.clearcoatRoughness + dull * 0.32 + scratch * 0.25 + dust * 0.5 );`);
    shadeByVertexKeep(shader);
  };
  m.customProgramCacheKey = () => "car-paint";
  const made = Object.assign(m, { paint });
  setCoat(made, coat);
  return made;
}

function shadeByVertexKeep(shader: { fragmentShader: string }) {
  const kept = shader.fragmentShader;
  shader.fragmentShader = kept.replace("#include <color_fragment>", "");
  shadeByVertex(shader);
}

export function setCoat(m: CarPaint, coat: Coat) {
  m.color.set(coat.colour);
  m.metalness = coat.finish === "metallic" ? 0.72 : 0;
  m.roughness = coat.finish === "matt" ? 0.62 : coat.finish === "metallic" ? 0.38 : 0.45;
  m.clearcoat = coat.finish === "matt" ? 0.05 : 1;
  m.clearcoatRoughness = coat.finish === "matt" ? 0.6 : 0.025;
  m.paint.flakes.value = coat.finish === "metallic" ? 1 : 0;
}
