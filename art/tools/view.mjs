// node art/tools/view.mjs "x,y,z,tx,ty,tz" out.webp → a photograph of the island, to hang outside the gates of the garage
import { chromium } from "@playwright/test"; import sharp from "sharp";
const [fly, out] = process.argv.slice(2), W = 2048, H = 704;
const b = await chromium.launch({ channel: "msedge", args: ["--use-angle=d3d11", "--enable-gpu", "--ignore-gpu-blocklist"] }), p = await b.newPage({ viewport: { width: W, height: H } });
await p.goto("http://localhost:5180/drive.html?hud=0&sky=clear&q=high&road=market&at=200"); await p.waitForFunction(() => document.title === "ready", null, { timeout: 60000 });
await p.addStyleTag({ content: ".dial,#info{display:none}" }); await p.evaluate((fly) => window.go({ fly, fov: "57.6" }), fly); const s = await p.screenshot(); await b.close();
// Keep what stands on the ground and a strip of sky, which fades into the sky of the garage.
const top = Math.round(H * 0.1), h = Math.round(H * 0.5) - top + Math.round(H * 0.075), fade = Buffer.from(`<svg width="${W}" height="${h}"><defs><linearGradient id="g" x2="0" y2="1"><stop offset="0" stop-opacity="0"/><stop offset=".3" stop-opacity="1"/></linearGradient></defs><rect width="${W}" height="${h}" fill="url(#g)"/></svg>`);
const cut = await sharp(s).extract({ left: 0, top, width: W, height: h }).ensureAlpha().toBuffer(); await sharp(cut).composite([{ input: fade, blend: "dest-in" }]).webp({ quality: 80, alphaQuality: 70 }).toFile(out); console.log(W, h);
