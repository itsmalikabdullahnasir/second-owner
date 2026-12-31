// node art/tools/tour.mjs out.jpg WxH "page query" "k=v&k=v" … → loads one page and photographs many places
import { chromium } from "@playwright/test"; import sharp from "sharp";
const [out, size, base, ...rest] = process.argv.slice(2); const [w, h] = size.split("x").map(Number); const cols = Number(process.env.COLS ?? 2), t0 = Date.now();
const b = await chromium.launch({ channel: "msedge", args: ["--use-angle=d3d11", "--enable-gpu", "--ignore-gpu-blocklist"] }); const p = await b.newPage({ viewport: { width: w, height: h } });
p.on("pageerror", (e) => console.log(e.message.slice(0, 600))); p.on("console", (m) => { if (m.type() === "error" && !m.text().includes("404")) console.log(m.text().slice(0, 1200)); });
await p.goto(`http://localhost:5180/${base}`); await p.waitForFunction(() => document.title === "ready", null, { timeout: 60000 }).catch(() => console.log("not ready"));
const shots = []; for (const q of rest) { const e = await p.evaluate((o) => window.go(o).then(() => null, (x) => String(x)), Object.fromEntries(new URLSearchParams(q))); if (e) console.log(q, e); shots.push(await p.screenshot()); }
console.log("load", await p.evaluate(() => Math.round(window.loaded)), "ms", await p.evaluate(() => document.querySelector("#info")?.textContent)); await b.close();
const rows = Math.ceil(shots.length / cols); await sharp({ create: { width: w * Math.min(cols, shots.length), height: h * rows, channels: 3, background: "#000" } }).composite(shots.map((input, i) => ({ input, left: (i % cols) * w, top: Math.floor(i / cols) * h }))).jpeg({ quality: 86 }).toFile(out); console.log(Date.now() - t0, "ms all");
