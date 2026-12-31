import * as THREE from "three";
import { detailNoise, shadeByVertex } from "./paint.ts";

type Std = THREE.MeshStandardMaterialParameters & Partial<THREE.MeshPhysicalMaterialParameters>;

function make(p: Std, physical = false): THREE.MeshStandardMaterial {
  const m = physical ? new THREE.MeshPhysicalMaterial({ vertexColors: true, ...p }) : new THREE.MeshStandardMaterial({ vertexColors: true, ...p });
  m.onBeforeCompile = shadeByVertex;
  m.customProgramCacheKey = () => "baked";
  return m;
}

function drawn(w: number, h: number, draw: (c: CanvasRenderingContext2D) => void): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  draw(canvas.getContext("2d")!);
  const t = new THREE.CanvasTexture(canvas);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

/** Tyre: blocks on the tread, letters and ribs on the wall. v runs from the inner bead to the outer bead. */
function tyreRelief(): THREE.CanvasTexture {
  const t = drawn(2048, 512, (c) => {
    c.fillStyle = "#808080";
    c.fillRect(0, 0, 2048, 512);
    const top = 150, bottom = 362;
    c.fillStyle = "#c8c8c8";
    c.fillRect(0, top, 2048, bottom - top);
    c.strokeStyle = "#101010";
    c.lineWidth = 9;
    for (const y of [195, 236, 276, 317]) c.strokeRect(-20, y, 2090, 0.1);
    c.lineWidth = 6;
    for (let x = 0; x < 2048; x += 32) {
      c.beginPath();
      c.moveTo(x, top - 8);
      c.lineTo(x + 12, 195);
      c.moveTo(x + 6, 317);
      c.lineTo(x + 18, bottom + 8);
      c.stroke();
      c.lineWidth = 4;
      c.beginPath();
      c.moveTo(x + 16, 200);
      c.lineTo(x + 26, 232);
      c.moveTo(x + 4, 280);
      c.lineTo(x + 14, 312);
      c.stroke();
      c.lineWidth = 6;
    }
    c.fillStyle = "#a8a8a8";
    for (const y of [28, 118, 390, 480]) c.fillRect(0, y, 2048, 3);
    c.font = "800 40px Arial";
    c.fillStyle = "#d0d0d0";
    c.textBaseline = "middle";
    for (let k = 0; k < 4; k++) {
      c.save();
      c.translate(k * 512 + 40, 434);
      c.scale(1.25, 1);
      c.fillText(k % 2 ? "165/70 R13  79T" : "HALLARD  Tidewater", 0, 0);
      c.restore();
    }
  });
  t.colorSpace = THREE.NoColorSpace;
  t.wrapS = THREE.RepeatWrapping;
  return t;
}

function plateTexture(text: string) {
  return drawn(512, 112, (c) => {
    c.fillStyle = "#e9e6da";
    c.fillRect(0, 0, 512, 112);
    c.strokeStyle = "#17181a";
    c.lineWidth = 5;
    c.strokeRect(6, 6, 500, 100);
    c.fillStyle = "#17181a";
    c.font = "700 84px 'Arial Narrow', Arial";
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.fillText(text, 256, 61, 460);
  });
}

function gauges() {
  return drawn(512, 116, (c) => {
    c.fillStyle = "#0a0a0b";
    c.fillRect(0, 0, 512, 116);
    const dial = (x: number, r: number, top: number, every: number, at: number) => {
      c.strokeStyle = c.fillStyle = "#e8e4d4";
      c.lineWidth = 1.5;
      c.font = "600 10px Arial";
      c.textAlign = "center";
      c.textBaseline = "middle";
      for (let k = 0; k <= top; k++) {
        const a = Math.PI * (0.8 + (1.4 * k) / top), long = k % every === 0;
        c.beginPath();
        c.moveTo(x + Math.cos(a) * r, 60 + Math.sin(a) * r);
        c.lineTo(x + Math.cos(a) * (r - (long ? 8 : 4)), 60 + Math.sin(a) * (r - (long ? 8 : 4)));
        c.stroke();
        if (long) c.fillText(String(k * (top > 12 ? 10 : 1)), x + Math.cos(a) * (r - 15), 60 + Math.sin(a) * (r - 15));
      }
      c.strokeStyle = "#e0532a";
      c.lineWidth = 3;
      const a = Math.PI * (0.8 + 1.4 * at);
      c.beginPath();
      c.moveTo(x, 60);
      c.lineTo(x + Math.cos(a) * (r - 8), 60 + Math.sin(a) * (r - 8));
      c.stroke();
    };
    dial(150, 52, 18, 2, 0);
    dial(362, 52, 7, 1, 0.02);
    dial(256, 26, 4, 2, 0.6);
  });
}

function radio() {
  return drawn(320, 200, (c) => {
    c.fillStyle = "#131415";
    c.fillRect(0, 0, 320, 200);
    c.fillStyle = "#25282a";
    c.fillRect(20, 30, 280, 80);
    c.fillStyle = "#9fc27a";
    c.fillRect(110, 42, 120, 26);
    c.fillStyle = "#1b1d1f";
    for (let k = 0; k < 6; k++) c.fillRect(110 + k * 20, 78, 16, 14);
    for (const x of [62, 262]) {
      c.beginPath();
      c.arc(x, 70, 18, 0, 7);
      c.fill();
    }
    for (const x of [70, 160, 250]) {
      c.fillStyle = "#1d2021";
      c.beginPath();
      c.arc(x, 156, 24, 0, 7);
      c.fill();
      c.fillStyle = "#d8d4c6";
      c.fillRect(x - 1.5, 134, 3, 16);
    }
  });
}

/** Everything on a car that is not painted. */
export function carMaterials(plate = "SM 0417"): Record<string, THREE.Material> {
  const grain = detailNoise();
  const relief = tyreRelief();
  const soft = (p: Std) => make({ bumpMap: grain, bumpScale: 0.4, ...p });
  const ribs = drawn(256, 256, (c) => {
    for (let x = 0; x < 256; x++) {
      const v = 128 + 110 * Math.sin((x / 256) * Math.PI * 2 * 10);
      c.fillStyle = `rgb(${v},${v},${v})`;
      c.fillRect(x, 0, 1, 256);
    }
  });
  ribs.colorSpace = THREE.NoColorSpace;
  ribs.wrapS = ribs.wrapT = THREE.RepeatWrapping;
  const lens = (color: number, opacity: number) => make({ color, roughness: 0.08, metalness: 0, transparent: true, opacity, envMapIntensity: 1.2, clearcoat: 1, clearcoatRoughness: 0.03 }, true);
  // Pressed flutes in the lamp glass bend the light: upright bars, a few cross bars.
  const fluted = (color: number, opacity: number, fine: number) => {
    const m = lens(color, opacity);
    m.onBeforeCompile = (shader) => {
      shadeByVertex(shader);
      shader.vertexShader = shader.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vSpot;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvSpot = position;");
      shader.fragmentShader = shader.fragmentShader.replace("#include <common>", "#include <common>\nvarying vec3 vSpot;").replace("#include <normal_fragment_maps>", `float wave = cos( vSpot.x * ${fine.toFixed(1)} ), bars = step( 0.86, cos( vSpot.y * 210.0 ) );
        normal = normalize( normal + ( viewMatrix * vec4( wave * 0.34, bars * 0.3, 0.0, 0.0 ) ).xyz );
        diffuseColor.rgb *= 0.86 + 0.24 * wave; diffuseColor.a = min( 1.0, diffuseColor.a * ( 0.75 + 0.45 * abs( wave ) + 0.3 * bars ) );`);
    };
    m.customProgramCacheKey = () => "flutes" + fine;
    return m;
  };
  const glass = (opacity: number) => make({ color: 0x1b2422, roughness: 0.03, metalness: 0, transparent: true, opacity, side: THREE.FrontSide, depthWrite: false }, true);
  return {
    glass: glass(0.42),
    glassFront: glass(0.3),
    lensClear: fluted(0xe8eef0, 0.26, 520),
    lensRed: fluted(0x9a0c08, 0.9, 800),
    lensAmber: fluted(0xd06410, 0.88, 800),
    reflector: make({ color: 0xf2f4f6, metalness: 1, roughness: 0.16, envMapIntensity: 1.9 }),
    chrome: make({ color: 0xe4e6e8, metalness: 1, roughness: 0.07 }),
    mirror: make({ color: 0xdfe4e8, metalness: 1, roughness: 0.02 }),
    rim: make({ color: 0xb4b8bb, metalness: 0.9, roughness: 0.32 }),
    steel: make({ color: 0x9b9d9e, metalness: 1, roughness: 0.38 }),
    iron: make({ color: 0x4b4340, metalness: 0.7, roughness: 0.7 }),
    caliper: make({ color: 0x6d6c69, metalness: 0.6, roughness: 0.5 }),
    alloy: make({ color: 0xa9abab, metalness: 0.95, roughness: 0.45 }),
    tyre: make({ color: 0x1d1d1e, roughness: 0.86, metalness: 0, bumpMap: relief, bumpScale: 3 }),
    rubber: make({ color: 0x121213, roughness: 0.7 }),
    plastic: soft({ color: 0x232527, roughness: 0.62 }),
    blackTrim: soft({ color: 0x131415, roughness: 0.55 }),
    under: make({ color: 0x0f0f10, roughness: 0.95, side: THREE.DoubleSide }),
    liner: make({ color: 0x35332f, roughness: 0.95 }),
    trim: make({ color: 0x3f3a34, roughness: 0.85 }),
    dash: soft({ color: 0x1e1d1c, roughness: 0.7 }),
    carpet: make({ color: 0x24221f, roughness: 1, side: THREE.DoubleSide }),
    cloth: make({ color: 0x5b5347, roughness: 0.95 }),
    leather: make({ color: 0x4a2a1c, roughness: 0.55 }),
    wood: make({ color: 0x5a3018, roughness: 0.35 }),
    plate: make({ map: plateTexture(plate), roughness: 0.4 }),
    gauges: make({ map: gauges(), roughness: 0.3 }),
    radio: make({ map: radio(), roughness: 0.5 }),
  };
}
