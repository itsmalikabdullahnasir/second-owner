import * as THREE from "three";
import type { Weather } from "./ground.ts";

/** One sheet of painted signs for the whole town: shop boards, hanging signs, adverts on gable walls, shop windows. */
export const SHOPS = ["FISH & ICE", "CHANDLER", "BAKERY", "RADIO & TV", "THE ANCHOR", "ROPE & TAR", "TOBACCO", "SHOES", "PRINTER", "BOOKS", "CYCLES", "LAUNDRY"];
export const SHOP_TINT = [0x1f5d4b, 0x9a2f28, 0x23508a, 0xb9781c, 0x2c3136, 0x6b3f73];
const W = 1024, H = 2048;
export type Rect = [x: number, y: number, w: number, h: number];
export const board = (n: number): Rect => [(n % 2) * 512, Math.floor(n / 2) * 64, 512, 64];
export const GARAGE: Rect = [0, 384, 1024, 96];
export const advert = (n: number): Rect => [(n % 2) * 512, 480 + Math.floor(n / 2) * 384, 512, 384];
export const display = (n: number): Rect => [(n % 2) * 512, 1248 + Math.floor(n / 2) * 256, 512, 256];
export const badge = (n: number): Rect => [(n % 8) * 128, 1760 + Math.floor(n / 8) * 128, 128, 128];
/** Corners of a picture for a face: bottom left, bottom right, top right, top left. */
export const uvOf = ([x, y, w, h]: Rect): [number, number][] => [[x + 1, y + h - 1], [x + w - 1, y + h - 1], [x + w - 1, y + 1], [x + 1, y + 1]].map(([u, v]) => [u / W, 1 - v / H]);

const css = (n: number) => `#${n.toString(16).padStart(6, "0")}`;
const SERIF = "Georgia, 'Times New Roman', serif", SANS = "'League Gothic', 'Arial Narrow', Impact, sans-serif";

function paint(c: CanvasRenderingContext2D) {
  const text = (t: string, x: number, y: number, size: number, colour: string, font = SERIF, wide = 480, weight = "bold") => {
    c.font = `${weight} ${size}px ${font}`; c.textAlign = "center"; c.textBaseline = "middle"; c.fillStyle = "rgba(0,0,0,.35)"; c.fillText(t, x + size * 0.04, y + size * 0.05, wide); c.fillStyle = colour; c.fillText(t, x, y, wide);
  };
  const gold = "#f4dfa0", cream = "#f7eed8";
  SHOPS.forEach((name, n) => {
    const [x, y, w, h] = board(n); c.fillStyle = css(SHOP_TINT[n % SHOP_TINT.length]); c.fillRect(x, y, w, h); c.strokeStyle = gold; c.lineWidth = 2; c.strokeRect(x + 7, y + 7, w - 14, h - 14);
    c.letterSpacing = "5px"; text(name, x + w / 2, y + h / 2 + 2, 38, n % 3 ? gold : cream, n % 4 === 3 ? SANS : SERIF); c.letterSpacing = "0px";
  });
  { const [x, y, w, h] = GARAGE; c.fillStyle = "#1f4d3f"; c.fillRect(x, y, w, h); c.strokeStyle = gold; c.lineWidth = 3; c.strokeRect(x + 9, y + 9, w - 18, h - 18); c.letterSpacing = "8px"; text("QUAY ROAD MOTORS", x + w / 2, y + h / 2 + 3, 60, cream, SERIF, 940); c.letterSpacing = "0px"; }

  const ads: [string, string, string, string, string, string][] = [
    ["#1e4a63", "#f2c14e", "TERN TEA", "warms the hands", "#f7eed8", "tea"], ["#b5402c", "#f7eed8", "WREN'S OIL", "she starts in any weather", "#f2c14e", "drop"],
    ["#e0a93a", "#1d3b4a", "SALTMARROW", "herring, smoked since 1871", "#8a2f24", "fish"], ["#2f6a55", "#f7eed8", "FENWICK AIR DAY", "bring the children", "#f2c14e", "plane"]];
  ads.forEach(([back, front, head, line, third, sign], n) => {
    const [x, y, w, h] = advert(n); c.save(); c.translate(x, y); c.beginPath(); c.rect(0, 0, w, h); c.clip(); c.clearRect(0, 0, w, h); c.fillStyle = back; c.fillRect(4, 4, w - 8, h - 8); c.strokeStyle = front; c.lineWidth = 7; c.strokeRect(22, 22, w - 44, h - 44);
    c.fillStyle = third; c.strokeStyle = third; c.lineWidth = 9; c.lineCap = "round"; c.beginPath();
    if (sign === "tea") { c.moveTo(196, 120); c.lineTo(316, 120); c.quadraticCurveTo(310, 196, 256, 200); c.quadraticCurveTo(202, 196, 196, 120); c.fill(); c.beginPath(); c.arc(326, 146, 20, -1.4, 1.5); c.stroke(); for (const u of [226, 256, 286]) { c.beginPath(); c.moveTo(u, 102); c.quadraticCurveTo(u + 14, 84, u, 64); c.stroke(); } }
    else if (sign === "drop") { c.moveTo(256, 56); c.bezierCurveTo(290, 116, 312, 136, 312, 164); c.arc(256, 164, 56, 0, Math.PI); c.bezierCurveTo(200, 136, 222, 116, 256, 56); c.fill(); }
    else if (sign === "fish") { c.ellipse(246, 130, 100, 42, 0, 0, 6.3); c.fill(); c.beginPath(); c.moveTo(330, 130); c.lineTo(386, 88); c.lineTo(386, 172); c.fill(); c.fillStyle = back; c.beginPath(); c.arc(180, 120, 8, 0, 6.3); c.fill(); c.strokeStyle = back; c.lineWidth = 4; for (const u of [226, 256, 286]) { c.beginPath(); c.arc(u - 24, 130, 30, -0.8, 0.8); c.stroke(); } }
    else { c.ellipse(256, 136, 100, 18, -0.14, 0, 6.3); c.fill(); c.lineWidth = 16; c.beginPath(); c.moveTo(196, 92); c.lineTo(330, 74); c.moveTo(206, 180); c.lineTo(340, 160); c.stroke(); c.lineWidth = 7; c.beginPath(); c.moveTo(230, 90); c.lineTo(238, 176); c.moveTo(296, 80); c.lineTo(304, 166); c.stroke(); c.beginPath(); c.moveTo(168, 148); c.lineTo(150, 108); c.lineTo(186, 144); c.fill(); }
    text(head, w / 2, 258, 62, front, SERIF, 420); text(line, w / 2, 322, 30, front, SERIF, 420, "italic");
    // Sun and rain have eaten at the paint.
    c.globalCompositeOperation = "destination-out"; for (let k = 0; k < 900; k++) { const a = Math.sin(k * 91.7) * 43758.5, b = Math.sin(k * 17.3) * 23421.6, u = (a - Math.floor(a)) * w, v = (b - Math.floor(b)) * h, e = Math.min(u, v, w - u, h - v); c.globalAlpha = e < 14 ? 0.8 : 0.22; c.beginPath(); c.ellipse(u, v, 2 + (k % 7), 1 + (k % 4), k, 0, 6.3); c.fill(); }
    c.restore();
  });

  for (let n = 0; n < 4; n++) {
    const [x, y, w, h] = display(n); c.save(); c.translate(x, y); c.beginPath(); c.rect(0, 0, w, h); c.clip();
    const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, ["#6b4a24", "#31515a", "#6a3a2c", "#56512e"][n]); g.addColorStop(1, ["#c89a50", "#7ea4a4", "#c98a58", "#b9a560"][n]); c.fillStyle = g; c.fillRect(0, 0, w, h);
    const pick = ["#d9694c", "#f2c14e", "#f7eed8", "#3f7f6b", "#2f5f87", "#a5442f"], on = (k: number) => pick[(k * 7 + n) % 6];
    for (const s of [0.5, 0.78]) { c.fillStyle = "rgba(40,24,12,.75)"; c.fillRect(0, h * s, w, 7); }
    for (let k = 0; k < 15; k++) for (const s of [0.5, 0.78, 1]) {
      const u = 18 + k * 34, v = h * s, i = Math.floor(k * 3 + s * 17); c.fillStyle = on(i);
      if (n === 0) { c.beginPath(); c.ellipse(u, v - 11, 15, 11, 0, 0, 6.3); c.fill(); }
      else if (n === 1) { c.fillRect(u - 9, v - 40, 18, 40); c.fillRect(u - 4, v - 50, 8, 12); }
      else if (n === 2) { const q = 22 + (i % 4) * 7; c.fillRect(u - 13, v - q, 26, q); c.fillStyle = "rgba(255,245,220,.8)"; c.fillRect(u - 8, v - q + 6, 16, 8); }
      else { c.beginPath(); c.arc(u, v - 15, 15, 0, 6.3); c.fill(); c.fillStyle = "rgba(30,20,10,.5)"; c.beginPath(); c.arc(u, v - 15, 6, 0, 6.3); c.fill(); }
    }
    c.fillStyle = "rgba(255,255,255,.1)"; c.beginPath(); c.moveTo(60, 0); c.lineTo(190, 0); c.lineTo(90, h); c.lineTo(-40, h); c.fill(); c.restore();
  }

  SHOPS.forEach((_, n) => {
    const [x, y, w] = badge(n), m = w / 2; c.save(); c.translate(x + m, y + m); c.fillStyle = css(SHOP_TINT[n % SHOP_TINT.length]); c.fillRect(-m, -m, w, w); c.strokeStyle = gold; c.lineWidth = 5; c.strokeRect(-m + 8, -m + 8, w - 16, w - 16); c.fillStyle = gold; c.lineWidth = 7; c.lineCap = "round"; c.beginPath();
    if (n === 0) { c.ellipse(-6, 0, 30, 14, 0, 0, 6.3); c.fill(); c.beginPath(); c.moveTo(18, 0); c.lineTo(38, -16); c.lineTo(38, 16); c.fill(); }
    else if (n === 1 || n === 4) { c.moveTo(0, -30); c.lineTo(0, 32); c.moveTo(-16, -16); c.lineTo(16, -16); c.stroke(); c.beginPath(); c.arc(0, 4, 30, 0.35, Math.PI - 0.35); c.stroke(); c.beginPath(); c.arc(0, -36, 7, 0, 6.3); c.stroke(); }
    else if (n === 2) { c.ellipse(0, 4, 36, 22, 0, 0, 6.3); c.fill(); c.strokeStyle = css(SHOP_TINT[2]); for (const u of [-16, 0, 16]) { c.beginPath(); c.moveTo(u - 5, -10); c.lineTo(u + 5, 12); c.stroke(); } }
    else if (n === 10) { for (const u of [-22, 22]) { c.beginPath(); c.arc(u, 12, 17, 0, 6.3); c.stroke(); } c.beginPath(); c.moveTo(-22, 12); c.lineTo(-6, -14); c.lineTo(14, -14); c.lineTo(22, 12); c.moveTo(-6, -14); c.lineTo(2, 12); c.lineTo(14, -14); c.stroke(); }
    else if (n === 9) { for (const s of [-1, 1]) { c.beginPath(); c.moveTo(0, -16); c.quadraticCurveTo(s * 18, -30, s * 38, -18); c.lineTo(s * 38, 22); c.quadraticCurveTo(s * 18, 12, 0, 26); c.fill(); } }
    else text(SHOPS[n][0], 0, 4, 78, gold);
    c.restore();
  });
}

export function signMaterial(weather: Weather, anisotropy: number): THREE.MeshStandardMaterial {
  const canvas = document.createElement("canvas"); canvas.width = W; canvas.height = H; paint(canvas.getContext("2d")!);
  const map = new THREE.CanvasTexture(canvas); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = anisotropy;
  const m = new THREE.MeshStandardMaterial({ map, roughness: 0.55, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, vertexColors: true });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { night: weather.night, bounce: weather.bounce }); s.fragmentShader = s.fragmentShader.replace("#include <common>", "#include <common>\nuniform float night, bounce;").replace("#include <emissivemap_fragment>", "totalEmissiveRadiance += diffuseColor.rgb * ( bounce * .8 + night * .55 );");
  };
  return m;
}
