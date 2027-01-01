import type { Car } from "../game/cars.ts";
import type { Harmed, Spare } from "../game/career.ts";
import type { Offer } from "./deal.ts";

/** Everything that is said between a browser and a room. The binary messages are positions, see motion.ts. */
export const PHRASES = ["Hello!", "Nice car.", "Race?", "Trade?", "Come and look at this.", "Again!", "Good race.", "One minute, please.", "Ha!", "Sorry about that."] as const;
export const SEATS = ["#a3271f", "#2f5d8a", "#e0b021", "#1f6b6b"] as const;
export const CIRCUIT_IDS = ["harbour", "quarry", "fenwick", "beacon", "tour"] as const;

/** A friend without a car that runs may take this one: an honest Minnow that belongs to nobody. */
export const LOAN = "loan";
export type Ask =
  | { t: "ping"; c: number }
  | { t: "say"; k: number }
  | { t: "card"; who: string }
  | { t: "out"; car: string }
  | { t: "home" }
  | { t: "sit"; who: string }
  | { t: "rise" }
  | { t: "offer"; offer: Offer }
  | { t: "nod"; rev: number }
  | { t: "race"; circuit: string; laps: number; night: boolean; bet: boolean }
  | { t: "unrace" }
  | { t: "join"; car: string; stake: Offer }
  | { t: "sure"; rev: number; step: 1 | 2 }
  | { t: "loaded" }
  | { t: "give" }
  | { t: "done"; time: number; harm: Harmed }
  | { t: "sale" }
  | { t: "look"; spot: string }
  | { t: "bid"; price: number }
  | { t: "bye" };

export interface Member { id: string; name: string; seat: number; here: boolean; where: "garage" | "free" | "race"; car: Car | null }
export interface Goods { money: number; cars: Car[]; parts: Spare[]; worth: number }
export interface TableView { a: string; b: string; offers: Record<string, Goods>; nods: string[]; rev: number; why: string }
export interface Runner { id: string; car: Car | null; stake: Goods; sure: 0 | 1 | 2; loaded: boolean; gate: number; time: number; out: string }
export interface RaceView { no: number; by: string; circuit: string; laps: number; bet: boolean; sky: { sky: "clear" | "cloud" | "rain" | "fog" | "dust"; wet: number; night: boolean; words: string }; phase: "gather" | "load" | "go" | "over"; rev: number; startAt: number; until: number; runners: Runner[]; winner: string; why: string }
export interface LotView { car: Car; start: number; bidders: string[] }
export interface SaleView { phase: "look" | "bid" | "sold" | "over"; k: number; of: number; lot: LotView; seen: string[]; price: number; top: string; until: number; said: string[] }
export interface View { code: string; me: string; now: number; members: Member[]; table: TableView | null; race: RaceView | null; sale: SaleView | null }
export type Tell =
  | { t: "view"; v: View }
  | { t: "pong"; c: number; s: number }
  | { t: "say"; who: string; k: number }
  | { t: "card"; who: string; name: string; cars: Car[]; tools: string[]; day: number; money: number }
  | { t: "state" }
  | { t: "no"; why: string }
  | { t: "full"; why: string };
