// node art/tools/squeeze.mjs → packs models and sky light in dist once more. src/client/scene/fetch.ts opens them again.
import { readdirSync, readFileSync, writeFileSync } from "node:fs"; import { gzipSync } from "node:zlib";
let was = 0, is = 0; for (const d of ["cars", "env", "garage"]) for (const f of readdirSync(`dist/${d}`)) if (/\.(glb|hdr)$/.test(f)) { const p = `dist/${d}/${f}`, a = readFileSync(p); if (a[0] === 0x1f && a[1] === 0x8b) continue; const b = gzipSync(a, { level: 9 }); was += a.length; is += b.length; writeFileSync(p, b); }
console.log(`models and light: ${(was / 1e6).toFixed(1)} MB packed to ${(is / 1e6).toFixed(1)} MB`);
