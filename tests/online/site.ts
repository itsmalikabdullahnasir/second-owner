import { spawn, type ChildProcess } from "node:child_process";
import { rmSync } from "node:fs";
import { free } from "../../art/tools/port.mjs";
import { Friend, wait } from "../friend.ts";

/** Everything here runs against a real server: a local one, or the public one with SITE=https://… */
export const SITE = process.env.SITE;
/** One server of its own for every test file, so that the files can run side by side. */
export class Site {
  base: string; all: Friend[] = []; private server: ChildProcess | null = null; private port: number;
  constructor(port: number) { this.port = port; this.base = SITE ?? `http://127.0.0.1:${port}`; }
  async open() { if (!SITE) { rmSync(`.wrangler/test-${this.port}`, { recursive: true, force: true }); await this.start(); } }
  async start() {
    await free(this.port); await free(this.port + 100);
    this.server = spawn(process.execPath, ["node_modules/wrangler/bin/wrangler.js", "dev", "--port", String(this.port), "--inspector-port", String(this.port + 100), "--persist-to", `.wrangler/test-${this.port}`, "--var", "SEAT_MS:3000", "--log-level", "error"], { stdio: ["ignore", "ignore", "inherit"], detached: process.platform !== "win32" });
    for (let k = 0; k < 150; k++) { try { if ((await fetch(`${this.base}/api/health`)).ok) return; } catch { /* not yet */ } await wait(300); } throw new Error("The server did not start.");
  }
  async stop() { const s = this.server; this.server = null; if (!s?.pid) return; if (process.platform === "win32") await new Promise((r) => spawn("taskkill", ["/pid", String(s.pid), "/t", "/f"], { stdio: "ignore" }).on("exit", r)); else { try { process.kill(-s.pid, "SIGKILL"); } catch { s.kill("SIGKILL"); } } await wait(600); }
  /** Takes the test garages out of the book again. */
  async close() { const key = process.env.TEST_KEY ?? "local-tests-only"; if (this.all.length) { const r = await this.all[0].post("/api/forget", { ids: this.all.map((f) => f.id) }, { "x-test": key }); if (r.status !== 200) console.log("Test garages could not be removed:", r.status); } for (const f of this.all) f.cut(); await this.stop(); }
  person = async (name: string, cars = 3, days = 16) => { const f = new Friend(this.base, name); f.work(cars, days); await f.join(); this.all.push(f); return f; };
  pair = async () => { const [a, b] = await Promise.all([this.person("Anna", 2), this.person("Ben", 2)]), code = await a.room(); await a.enter(code); await b.enter(code); await a.till(() => a.view!.members.length === 2); return { a, b, code }; };
}
/** Plates are never changed by a deal, so they show whether a car was copied or lost. */
export const plates = (...f: Friend[]) => f.flatMap((x) => x.s.cars.map((c) => `${c.plate}/${c.year}/${c.log[0].text}`)).sort();
export const gold = (...f: Friend[]) => f.reduce((t, x) => t + x.s.money, 0);
export const look = (...f: Friend[]) => Promise.all(f.map((x) => x.sync(true)));
