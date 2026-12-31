import type { Stage } from "../stage.ts";
import type { Settings, Store } from "./store.ts";
import type { News } from "../../shared/game/career.ts";
import type { EventPlan } from "../../shared/game/events.ts";
import type { Rival } from "../../shared/game/story.ts";
export type Plan = { kind: "free" | "test"; car: string } | { kind: "race"; event: EventPlan; car: string } | { kind: "duel"; rival: Rival; car: string; stake: "money" | "car" } | { kind: "job"; id: string } | { kind: "finale" };
export class Trip {
  static async start(_p: Plan, _o: { stage: Stage; store: Store; say: (t: string) => void }): Promise<Trip> { throw new Error("not yet"); }
  frame(_dt: number) {} settings(_k: keyof Settings) {} dispose() {} finished(): Promise<{ news: News[] }> { return Promise.reject(); }
}
