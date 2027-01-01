// node art/tools/play.mjs out-prefix WxH script.mjs → plays the real page and takes photographs. script: export default async (p, shot) => {}
import { chromium } from "@playwright/test"; import { pathToFileURL } from "node:url";
const [out, size, script, url = "http://localhost:5180/"] = process.argv.slice(2), [w, h] = size.split("x").map(Number);
const b = await chromium.launch({ channel: "msedge", args: [...(process.env.WEAK ? ["--force_low_power_gpu"] : []), "--use-angle=d3d11", "--enable-gpu", "--ignore-gpu-blocklist", "--autoplay-policy=no-user-gesture-required"] }), c = await b.newContext({ viewport: { width: w, height: h }, hasTouch: w < 700, isMobile: w < 700 }), p = await c.newPage();
p.on("pageerror", (e) => console.log("ERR", e.stack?.slice(0, 700))); p.on("console", (m) => { if (["error", "warning"].includes(m.type()) && !/404|GPU stall/.test(m.text())) console.log(m.type(), m.text().slice(0, 900)); });
let n = 0; const shot = async (name = String(n++)) => { await p.screenshot({ path: `${out}-${name}.jpg`, type: "jpeg", quality: 84 }); };
if (process.env.LIFE) { const { readFileSync } = await import("node:fs"); const t = readFileSync(process.env.LIFE, "utf8"); await p.addInitScript((t) => { if (!sessionStorage.life) { sessionStorage.life = "1"; localStorage.setItem("second-owner/life", t); } }, t); }
await p.goto(url); await p.waitForFunction(() => window.ready, null, { timeout: 60000 }); console.log("ready after", await p.evaluate(() => Math.round(window.ready)), "ms");
try { await (await import(pathToFileURL(script))).default(p, shot, b); } catch (e) { console.log("FAILED", e.stack?.slice(0, 900)); await shot("fail"); }
await b.close();
