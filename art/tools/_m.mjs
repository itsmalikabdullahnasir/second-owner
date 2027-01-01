import { chromium } from "@playwright/test"; import f from "../out/snd.mjs";
const b = await chromium.launch({ channel: "msedge" }), p = await b.newPage(); await p.goto("http://localhost:5180/DESIGN.md"); p.on("console", (m) => console.log(m.text())); try { await f(p); } catch (e) { console.log(e.message.slice(0, 500)); } await b.close();
