import GATES from "./gates.json" with { type: "json" };
import type { Action } from "../game/career.ts";

/** Points along every circuit, made from the real tracks by art/tools/gates.ts. The server follows a race with them without building the island. */
export const gates = GATES as unknown as Record<string, { length: number; at: [number, number][] }>;
export const REACH = 22;
/** Nobody on this island drives a whole lap faster than this, in metres a second. */
export const FASTEST = 62;

/** The seconds an action takes at the very least. The server grants them as real time passes. */
export function secondsOf(a: Action): number {
  switch (a.t) {
    case "race": return a.place > 90 ? 2 : a.time > 0 ? a.time : 8;
    case "duel": return Math.max(8, a.time);
    case "job": return 12;
    case "work": return a.by ? 0.5 : 2.5;
    case "find": case "gull": return 2;
    default: return 0.05;
  }
}
