// node art/tools/map.ts → shots/map.png: the land from above
import sharp from "sharp"; import { buildLand, N } from "../../src/shared/world/land.ts";
const l = buildLand(), S = 1024, out = Buffer.alloc(S * S * 3); const c = [[96, 122, 70], [70, 72, 76], [170, 168, 160], [150, 120, 100], [190, 170, 130], [225, 205, 150], [60, 100, 140]];
for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) { const at = (N - 2 - j) * N + (N - 2 - i); const h = l.height[at]; const sun = 1 + (l.height[at + 1] - l.height[at] + l.height[at + N] - h) * 0.35; const k = h < 0 ? c[6] : l.edge[at] < 0 ? c[l.kind[at]] : h < 3 ? c[5] : c[0].map((v) => v + h * 0.9); for (let b = 0; b < 3; b++) out[(j * S + i) * 3 + b] = Math.max(0, Math.min(255, k[b] * Math.max(0.35, Math.min(1.5, sun)))); }
await sharp(out, { raw: { width: S, height: S, channels: 3 } }).png().toFile("shots/map.png");
