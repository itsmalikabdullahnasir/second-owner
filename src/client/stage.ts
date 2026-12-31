import * as THREE from "three";

export type Level = "low" | "medium" | "high";
export interface Quality { level: Level; scale: number; samples: number; shadow: number; bloom: boolean; carLevel: number; reach: number; anisotropy: number; probe: number; grass: number }
export const QUALITY: Record<Level, Quality> = {
  low: { level: "low", scale: 0.8, samples: 0, shadow: 1024, bloom: false, carLevel: 1, reach: 0.55, anisotropy: 2, probe: 0, grass: 0 },
  medium: { level: "medium", scale: 1, samples: 4, shadow: 2048, bloom: true, carLevel: 0, reach: 0.8, anisotropy: 4, probe: 64, grass: 6000 },
  high: { level: "high", scale: 1, samples: 4, shadow: 4096, bloom: true, carLevel: 0, reach: 1.2, anisotropy: 8, probe: 128, grass: 16000 },
};

const pass = (fragmentShader: string, uniforms: Record<string, THREE.IUniform>) =>
  new THREE.ShaderMaterial({ uniforms, depthTest: false, depthWrite: false, vertexShader: "varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4( position.xy, 0., 1. ); }", fragmentShader });

/** The picture: draws a scene in high range, adds glare, and develops it like a photograph. */
export class Stage {
  renderer: THREE.WebGLRenderer;
  quality: Quality;
  /** Share of the full resolution, changed by the automatic mode. */
  resolution = 1;
  private target!: THREE.WebGLRenderTarget;
  private glare: THREE.WebGLRenderTarget[] = [];
  private quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2));
  private flat = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private down = pass(`varying vec2 vUv; uniform sampler2D map; uniform vec2 texel; uniform float first;
    void main() { vec3 c = vec3( 0. ); float w = 0.;
      for ( int i = 0; i < 4; i ++ ) { vec2 o = vec2( i % 2 == 0 ? -1. : 1., i < 2 ? -1. : 1. ); vec3 t = min( texture2D( map, vUv + o * texel ).rgb, vec3( 40. ) ); float k = first > .5 ? 1. / ( 1. + max( t.r, max( t.g, t.b ) ) ) : 1.; c += t * k; w += k; }
      c /= w; if ( first > .5 ) c = max( vec3( 0. ), c - 1.1 ) * .8; gl_FragColor = vec4( c, 1. ); }`, { map: { value: null }, texel: { value: new THREE.Vector2() }, first: { value: 0 } });
  private up = pass(`varying vec2 vUv; uniform sampler2D map; uniform vec2 texel; void main() { vec3 c = texture2D( map, vUv ).rgb * 4.; for ( int i = 0; i < 4; i ++ ) c += texture2D( map, vUv + vec2( i % 2 == 0 ? -1. : 1., i < 2 ? -1. : 1. ) * texel ).rgb; gl_FragColor = vec4( c / 8., 1. ); }`, { map: { value: null }, texel: { value: new THREE.Vector2() } });
  grade = pass(`varying vec2 vUv; uniform sampler2D map, glare; uniform float bloom, exposure, speed, seed, warm, fade; uniform vec2 centre;
    vec3 film( vec3 v ) { v *= .6; vec3 a = v * ( v + .0245786 ) - .000090537, b = v * ( .983729 * v + .4329510 ) + .238081; return a / b; }
    vec3 develop( vec3 c ) {
      const mat3 I = mat3( .59719, .07600, .02840, .35458, .90834, .13383, .04823, .01566, .83777 );
      const mat3 O = mat3( 1.60475, -.10208, -.00327, -.53108, 1.10813, -.07276, -.07367, -.00605, 1.07602 );
      return clamp( O * film( I * c ), 0., 1. ); }
    void main() {
      vec2 from = vUv - centre; vec3 c = texture2D( map, vUv ).rgb;
      if ( speed > .001 ) { float edge = smoothstep( .12, .75, length( from ) ); for ( int i = 1; i < 6; i ++ ) c += texture2D( map, vUv - from * speed * edge * float( i ) / 6. ).rgb; c /= 6.; }
      c += texture2D( glare, vUv ).rgb * bloom;
      c *= exposure * ( 1. - .32 * smoothstep( .35, 1.05, length( ( vUv - .5 ) * vec2( 1.25, 1.1 ) ) ) );
      c *= mix( vec3( .97, 1., 1.045 ), vec3( 1.045, 1., .93 ), warm );
      c = develop( c );
      c = mix( vec3( dot( c, vec3( .2126, .7152, .0722 ) ) ), c, 1.04 );
      c = pow( c, vec3( 1. / 2.2 ) );
      c += ( fract( sin( dot( gl_FragCoord.xy + seed, vec2( 12.9898, 78.233 ) ) ) * 43758.5453 ) - .5 ) * .022;
      gl_FragColor = vec4( c * fade, 1. ); }`, { map: { value: null }, glare: { value: null }, bloom: { value: 0.12 }, exposure: { value: 1 }, speed: { value: 0 }, seed: { value: 0 }, warm: { value: 0.5 }, fade: { value: 1 }, centre: { value: new THREE.Vector2(0.5, 0.45) } });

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
    const ratio = Math.min(devicePixelRatio, 1.5) * this.quality.scale * this.resolution;
    this.renderer.setPixelRatio(1);
    this.renderer.setSize(Math.max(2, Math.round(this.width * ratio)), Math.max(2, Math.round(this.height * ratio)), false);
    this.target?.dispose();
    this.glare.forEach((g) => g.dispose());
    const w = canvas.width, h = canvas.height;
    this.target = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, samples: this.quality.samples });
    this.glare = [];
    if (this.quality.bloom) for (let k = 0; k < 5; k++) this.glare.push(new THREE.WebGLRenderTarget(Math.max(2, w >> (k + 1)), Math.max(2, h >> (k + 1)), { type: THREE.HalfFloatType, depthBuffer: false }));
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

/** Watches the time of each picture and lowers or raises the resolution, so that the game stays smooth. */
export class Pace {
  private slow = 0;
  private quick = 0;
  mean = 16;
  constructor(private stage: Stage, private on: () => boolean) {}
  tick(ms: number) {
    if (ms > 200) return;
    this.mean += (ms - this.mean) * 0.03;
    if (!this.on()) return;
    this.slow = this.mean > 19.5 ? this.slow + ms : 0;
    this.quick = this.mean < 14 ? this.quick + ms : 0;
    const now = this.stage.resolution;
    if (this.slow > 900 && now > 0.5) this.set(Math.max(0.5, now - 0.1));
    else if (this.quick > 5000 && now < 1) this.set(Math.min(1, now + 0.1));
  }
  private set(v: number) {
    this.stage.resolution = v;
    this.stage.resize();
    this.slow = this.quick = 0;
  }
}
