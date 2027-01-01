import * as THREE from "three";

export type Level = "low" | "medium" | "high";
export interface Quality { level: Level; scale: number; samples: number; shadow: number; bloom: boolean; carLevel: number; reach: number; anisotropy: number; probe: number; grass: number }
export const QUALITY: Record<Level, Quality> = {
  low: { level: "low", scale: 0.66, samples: 2, shadow: 1024, bloom: false, carLevel: 1, reach: 0.55, anisotropy: 2, probe: 0, grass: 0 },
  medium: { level: "medium", scale: 0.8, samples: 2, shadow: 2048, bloom: true, carLevel: 0, reach: 0.8, anisotropy: 4, probe: 64, grass: 6000 },
  high: { level: "high", scale: 1, samples: 4, shadow: 4096, bloom: true, carLevel: 0, reach: 1.2, anisotropy: 8, probe: 128, grass: 16000 },
};

const pass = (fragmentShader: string, uniforms: Record<string, THREE.IUniform>) =>
  new THREE.ShaderMaterial({ uniforms, depthTest: false, depthWrite: false, vertexShader: "varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4( position.xy, 0., 1. ); }", fragmentShader });

/** The picture: draws a scene in high range, adds glare, and develops it like a photograph. */
export class Stage {
  renderer: THREE.WebGLRenderer;
  quality: Quality;
  /** How much the automatic mode has given up, a place in EASE. */
  ease = 0;
  /** How much is spared the processor, a place in LIGHT. */
  light = 0;
  private target!: THREE.WebGLRenderTarget;
  private glare: THREE.WebGLRenderTarget[] = [];
  private quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2));
  private flat = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private down = pass(`varying vec2 vUv; uniform sampler2D map; uniform vec2 texel; uniform float first;
    void main() { vec3 c = vec3( 0. ); float w = 0.;
      for ( int i = 0; i < 4; i ++ ) { vec2 o = vec2( i % 2 == 0 ? -1. : 1., i < 2 ? -1. : 1. ); vec3 t = min( texture2D( map, vUv + o * texel ).rgb, vec3( 40. ) ); float k = first > .5 ? 1. / ( 1. + max( t.r, max( t.g, t.b ) ) ) : 1.; c += t * k; w += k; }
      c /= w; if ( first > .5 ) c = max( vec3( 0. ), c - 1.1 ) * .8; gl_FragColor = vec4( c, 1. ); }`, { map: { value: null }, texel: { value: new THREE.Vector2() }, first: { value: 0 } });
  private up = pass(`varying vec2 vUv; uniform sampler2D map; uniform vec2 texel; void main() { vec3 c = texture2D( map, vUv ).rgb * 4.; for ( int i = 0; i < 4; i ++ ) c += texture2D( map, vUv + vec2( i % 2 == 0 ? -1. : 1., i < 2 ? -1. : 1. ) * texel ).rgb; gl_FragColor = vec4( c / 8., 1. ); }`, { map: { value: null }, texel: { value: new THREE.Vector2() } });
  grade = pass(`varying vec2 vUv; uniform sampler2D map, glare; uniform float bloom, exposure, speed, seed, warm, fade, sharp, smooth1; uniform vec2 centre, dot1;
    float luma( vec2 at ) { vec3 c = texture2D( map, at ).rgb; float l = dot( c, vec3( .299, .587, .114 ) ) * 1.6; return sqrt( l / ( 1. + l ) ); }
    vec3 film( vec3 v ) { v *= .6; vec3 a = v * ( v + .0245786 ) - .000090537, b = v * ( .983729 * v + .4329510 ) + .238081; return a / b; }
    vec3 develop( vec3 c ) {
      const mat3 I = mat3( .59719, .07600, .02840, .35458, .90834, .13383, .04823, .01566, .83777 );
      const mat3 O = mat3( 1.60475, -.10208, -.00327, -.53108, 1.10813, -.07276, -.07367, -.00605, 1.07602 );
      return clamp( O * film( I * c ), 0., 1. ); }
    void main() {
      vec2 from = vUv - centre; vec3 c = texture2D( map, vUv ).rgb;
      // Edges without help from the chip: where light and dark meet, mix along the edge.
      if ( smooth1 > .5 ) { float a = luma( vUv + dot1 * vec2( -1., -1. ) ), b = luma( vUv + dot1 * vec2( 1., -1. ) ), d = luma( vUv + dot1 * vec2( -1., 1. ) ), e = luma( vUv + dot1 ), m = luma( vUv );
        float lo = min( m, min( min( a, b ), min( d, e ) ) ), hi = max( m, max( max( a, b ), max( d, e ) ) );
        if ( hi - lo > max( .035, hi * .11 ) ) { vec2 way = vec2( d + e - a - b, a + d - b - e ); way = clamp( way / ( min( abs( way.x ), abs( way.y ) ) + max( ( a + b + d + e ) * .03, .008 ) ), -8., 8. ) * dot1;
          vec3 near = .5 * ( texture2D( map, vUv - way / 6. ).rgb + texture2D( map, vUv + way / 6. ).rgb ), wide = near * .5 + .25 * ( texture2D( map, vUv - way * .5 ).rgb + texture2D( map, vUv + way * .5 ).rgb );
          float l = dot( wide, vec3( .299, .587, .114 ) ) * 1.6; l = sqrt( l / ( 1. + l ) ); c = l < lo || l > hi ? near : wide; } }
      // Drawn smaller than the screen: bring the edges back, but never beyond what stands next to them.
      else if ( sharp > 0. ) { vec3 n = texture2D( map, vUv + vec2( 0., dot1.y ) ).rgb, s = texture2D( map, vUv - vec2( 0., dot1.y ) ).rgb, e = texture2D( map, vUv + vec2( dot1.x, 0. ) ).rgb, o = texture2D( map, vUv - vec2( dot1.x, 0. ) ).rgb;
        vec3 lo = min( c, min( min( n, s ), min( e, o ) ) ), hi = max( c, max( max( n, s ), max( e, o ) ) ); c = clamp( c + ( c * 4. - n - s - e - o ) * sharp, lo, hi ); }
      if ( speed > .001 ) { float edge = smoothstep( .12, .75, length( from ) ); for ( int i = 1; i < 6; i ++ ) c += texture2D( map, vUv - from * speed * edge * float( i ) / 6. ).rgb; c /= 6.; }
      c += texture2D( glare, vUv ).rgb * bloom;
      c *= exposure * ( 1. - .32 * smoothstep( .35, 1.05, length( ( vUv - .5 ) * vec2( 1.25, 1.1 ) ) ) );
      c *= mix( vec3( .97, 1., 1.045 ), vec3( 1.045, 1., .93 ), warm );
      c = develop( c );
      c = mix( vec3( dot( c, vec3( .2126, .7152, .0722 ) ) ), c, 1.04 );
      c = pow( c, vec3( 1. / 2.2 ) );
      c += ( fract( sin( dot( gl_FragCoord.xy + seed, vec2( 12.9898, 78.233 ) ) ) * 43758.5453 ) - .5 ) * .022;
      gl_FragColor = vec4( c * fade, 1. ); }`, { map: { value: null }, glare: { value: null }, bloom: { value: 0.12 }, exposure: { value: 1 }, speed: { value: 0 }, seed: { value: 0 }, warm: { value: 0.5 }, fade: { value: 1 }, centre: { value: new THREE.Vector2(0.5, 0.45) }, sharp: { value: 0 }, smooth1: { value: 0 }, dot1: { value: new THREE.Vector2() } });

  constructor(canvas: HTMLCanvasElement, quality: Quality) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: "high-performance" });
    this.renderer.toneMapping = THREE.NoToneMapping;
    this.renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.info.autoReset = false;
    this.quality = quality;
    this.quad.frustumCulled = false;
    this.resize();
  }

  width = 1;
  height = 1;
  resize() {
    const canvas = this.renderer.domElement, box = canvas.getBoundingClientRect();
    this.width = Math.max(1, Math.round(box.width || innerWidth));
    this.height = Math.max(1, Math.round(box.height || innerHeight));
    const ratio = Math.min(devicePixelRatio, 1.5) * this.quality.scale * EASE[this.ease].size, samples = Math.min(this.quality.samples, EASE[this.ease].samples), small = (n: number) => Math.max(2, Math.round(n * ratio));
    this.renderer.setPixelRatio(1);
    const full = Math.min(devicePixelRatio, this.quality.level === "high" ? 1.5 : 1) * EASE[this.ease].last;
    // The last step is drawn in the size of the screen as long as that can be afforded. The 3D picture before it gets smaller first.
    this.renderer.setSize(Math.max(2, Math.round(this.width * full)), Math.max(2, Math.round(this.height * full)), false);
    this.target?.dispose();
    this.glare.forEach((g) => g.dispose());
    const w = small(this.width), h = small(this.height);
    this.target = new THREE.WebGLRenderTarget(w, h, { type: THREE.UnsignedInt101111Type, format: THREE.RGBFormat, samples, resolveDepthBuffer: false });
    this.glare = [];
    if (this.quality.bloom && EASE[this.ease].glare) for (let k = 1; k < 6; k++) this.glare.push(new THREE.WebGLRenderTarget(Math.max(2, w >> (k + 1)), Math.max(2, h >> (k + 1)), { type: THREE.UnsignedInt101111Type, format: THREE.RGBFormat, depthBuffer: false }));
    this.grade.uniforms.dot1.value.set(1 / w, 1 / h); this.grade.uniforms.sharp.value = w < canvas.width ? 0.05 : 0; this.grade.uniforms.smooth1.value = samples ? 0 : 1;
  }

  private blit(m: THREE.ShaderMaterial, to: THREE.WebGLRenderTarget | null) {
    this.quad.material = m;
    this.renderer.setRenderTarget(to);
    this.renderer.render(this.quad, this.flat);
  }

  render(scene: THREE.Scene, camera: THREE.Camera) {
    const r = this.renderer;
    r.info.reset();
    r.setRenderTarget(this.target);
    r.render(scene, camera);
    const g = this.grade.uniforms;
    if (this.glare.length) {
      const auto = r.autoClear;
      this.down.uniforms.first.value = 1;
      let source = this.target;
      for (const t of this.glare) {
        this.down.uniforms.map.value = source.texture;
        this.down.uniforms.texel.value.set(0.5 / source.width, 0.5 / source.height).multiplyScalar(2);
        this.blit(this.down, t);
        this.down.uniforms.first.value = 0;
        source = t;
      }
      r.autoClear = false;
      this.up.blending = THREE.AdditiveBlending;
      this.up.transparent = true;
      for (let k = this.glare.length - 1; k > 0; k--) {
        this.up.uniforms.map.value = this.glare[k].texture;
        this.up.uniforms.texel.value.set(1 / this.glare[k].width, 1 / this.glare[k].height);
        this.blit(this.up, this.glare[k - 1]);
      }
      r.autoClear = auto;
      g.glare.value = this.glare[0].texture;
    }
    g.bloom.value = this.glare.length ? 0.1 : 0;
    g.map.value = this.target.texture;
    g.seed.value = (g.seed.value + 1.37) % 100;
    this.blit(this.grade, null);
  }
}

/**
 * What the automatic mode gives up, in this order: size, which the last step sharpens again, then the size of that last step and
 * how far away small things are drawn (`far`). The chip's own edge smoothing always stays: measured, it costs next to nothing, and
 * without it thin chrome lines break into dashes.
 */
export const EASE = [
  { size: 1, samples: 4, glare: true, last: 1, far: 1 }, { size: 1, samples: 2, glare: true, last: 1, far: 1 }, { size: 0.88, samples: 2, glare: true, last: 1, far: 1 }, { size: 0.78, samples: 2, glare: true, last: 0.9, far: 0.85 },
  { size: 0.7, samples: 2, glare: false, last: 0.8, far: 0.7 }, { size: 0.6, samples: 2, glare: false, last: 0.7, far: 0.55 }, { size: 0.5, samples: 2, glare: false, last: 0.6, far: 0.4 },
] as const;

/**
 * What is given up when a smaller picture does not help, because the processor is the slow part, as in the silent mode of a laptop on battery:
 * how far small things and people are drawn, up to which distance other cars throw a shadow and show their cabin, and every how many pictures the small map moves.
 */
export const LIGHT = [{ far: 1, sun: 20, cabin: 22, map: 1 }, { far: 0.7, sun: 11, cabin: 9, map: 3 }, { far: 0.45, sun: 0, cabin: 0, map: 4 }] as const;

/** Watches the time of each picture and gives things up or takes them back, so that the game stays smooth. */
export class Pace {
  private slow = 0;
  private quick = 0;
  private patience = 5000;
  private rest = 3000;
  /** The last change was upwards: if that proves too much, wait longer before the next try. */
  private raised = false;
  mean = 16;
  private stage: Stage;
  private on: () => boolean;
  constructor(stage: Stage, on: () => boolean) { this.stage = stage; this.on = on; const was = Number(localStorage.getItem("second-owner/ease") ?? 0); if (on() && was > 0 && was < EASE.length) { stage.ease = was; stage.resize(); } if (on()) stage.light = Math.min(LIGHT.length - 1, Number(localStorage.getItem("second-owner/light") ?? 0) || 0); }
  /** Slower than this is slow. Rises when making less picture turned out to be no help. */
  private limit = 19; private before = 0; private steps = 0;
  tick(ms: number) {
    // Loading and building shaders make single long pauses. They say nothing about the chip, so judging starts anew after them.
    if (ms > 120) { this.rest = 1500; this.slow = this.quick = 0; return; }
    if (this.rest > 0) { this.rest -= ms; this.mean = Math.min(this.mean, 17.5); return; }
    this.mean += (ms - this.mean) * 0.04;
    if (!this.on()) { if (this.stage.ease) this.set(0); this.stage.light = 0; return; }
    this.slow = this.mean > this.limit ? this.slow + ms : 0;
    this.quick = this.mean < 17.3 ? this.quick + ms : 0;
    const now = this.stage.ease, last = EASE.length - 1;
    if (this.mean < 18) { this.limit = 19; this.before = this.steps = 0; }
    if (this.slow > 1200) {
      if (!this.before) { this.before = this.mean; this.steps = 0; }
      // Less picture and still no quicker: the chip is not what is slow, but a cap on battery power or a busy processor. Then the picture may as well be good.
      if ((this.steps >= 2 || now === last) && this.mean > this.before * 0.93) { if (this.stage.light < LIGHT.length - 1) { this.before = this.steps = 0; this.spare(this.stage.light + 1); return; } this.limit = this.mean * 1.14; this.before = this.steps = 0; this.set(0); return; }
      if (now < last) { if (this.raised) this.patience = Math.min(300_000, this.patience * 3); this.raised = false; const to = Math.min(last, now + (this.mean > 32 ? 2 : 1)); this.steps += to - now; this.set(to); }
    } else if (this.quick > this.patience && now > 0) { this.raised = true; this.set(now - 1); } else if (this.quick > this.patience * 2 && this.stage.light > 0) { this.patience = Math.min(300_000, this.patience * 2); this.spare(this.stage.light - 1); }
  }
  private spare(v: number) {
    this.stage.light = v; this.slow = this.quick = 0; this.mean = 17.5;
    try { localStorage.setItem("second-owner/light", String(v)); } catch { /* private window */ }
  }
  private set(v: number) {
    this.stage.ease = v; this.stage.resize(); this.slow = this.quick = 0; this.mean = 17.5;
    try { localStorage.setItem("second-owner/ease", String(v)); } catch { /* private window */ }
  }
}
