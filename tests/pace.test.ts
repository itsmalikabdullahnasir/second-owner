import { beforeEach, expect, test, vi } from "vitest";
import { EASE, LIGHT, Pace, type Stage } from "../src/client/stage.ts";

const kept = new Map<string, string>();
beforeEach(() => { kept.clear(); vi.stubGlobal("localStorage", { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v) }); });
/** Runs a minute and a half of play on a device that needs `time` for each picture. */
function play(time: (s: { ease: number; light: number }) => number, seconds = 90) {
  const stage = { ease: 0, light: 0, resize() {} }, pace = new Pace(stage as unknown as Stage, () => true); for (let t = 0; t < seconds * 1000;) { const ms = Math.max(16.7, time(stage)); pace.tick(ms); t += ms; } return stage;
}
test("a quick device keeps everything", () => { const s = play(() => 9); expect(s.ease).toBe(0); expect(s.light).toBe(0); });
test("a slow graphics chip gets a smaller picture, and the far town stays", () => { const s = play((x) => 26 * EASE[x.ease].size ** 2); expect(s.ease).toBeGreaterThan(0); expect(s.light).toBe(0); });
test("a slow processor is spared instead, and the picture stays sharp", () => { const s = play((x) => [38, 31, 25][x.light]); expect(s.light).toBe(LIGHT.length - 1); expect(s.ease).toBe(0); });
test("switched off, nothing is given up", () => { const stage = { ease: 0, light: 2, resize() {} }, pace = new Pace(stage as unknown as Stage, () => false); for (let k = 0; k < 900; k++) pace.tick(40); expect(stage.light).toBe(0); expect(stage.ease).toBe(0); });
