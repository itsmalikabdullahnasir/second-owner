import type { BodyId } from "../bodies.ts";
import { bodyScore, gradeOf, machineScore, mean, type Car, type FaultKind } from "./cars.ts";
import { person, redness } from "./make.ts";
import type { Dice } from "./random.ts";

/** Somebody who walks in with a wish. What is on the note, the player sees; `limit` and `eye` stay hidden. */
export interface Customer {
  id: string;
  name: string;
  kind: string;
  wish: string;
  budget: number;
  until: number;
  patience: number;
  /** How likely this person is to notice what you do not say, 0 to 1. */
  eye: number;
  seed: number;
  for?: string;
}

interface Kind {
  id: string;
  wish: string[];
  /** 0 not at all, 1 good, above 1 exactly this. */
  like: (c: Car) => number;
  budget: [number, number];
  patience: [number, number];
  eye: number;
  rep: number;
}
const by = (c: Car, w: Partial<Record<BodyId, number>>) => w[c.body] ?? 0.25;
const safe = (c: Car) => Math.min(1.1, (c.parts.brakes.c + c.parts.tyres.c + c.parts.springs.c) / 270) * (machineScore(c) > 0.6 ? 1 : 0.6);
const pretty = (c: Car) => 0.4 + 0.7 * bodyScore(c);
const quick = (c: Car) => Math.min(1.25, gradeOf(c).score / 190);
const tint = (c: Car) => redness(c.coat.colour);

export const KINDS: Kind[] = [
  { id: "parent", wish: ["Something red for my daughter's first year. Safe.", "My son has passed his test. Red, he says. Safe, say I."], like: (c) => by(c, { minnow: 1.1, corrin: 0.5, drover: 0.55, stoat: 0.5 }) * safe(c) * (tint(c).red ? 1.15 : 0.86), budget: [2200, 5200], patience: [3, 5], eye: 0.35, rep: 0 },
  { id: "baker", wish: ["I carry bread at five in the morning. It must start. Always.", "Four hundred loaves a day and no excuses."], like: (c) => by(c, { drover: 1.1, minnow: 0.85 }) * (0.4 + 0.75 * machineScore(c)), budget: [2400, 7200], patience: [3, 4], eye: 0.3, rep: 0 },
  { id: "student", wish: ["Cheap. It may be ugly. It may not be dead.", "I have exactly this much, it is in this sock."], like: (c) => by(c, { minnow: 1.1, drover: 0.7, corrin: 0.7, stoat: 0.9 }) * (0.85 + 0.2 * machineScore(c)), budget: [900, 2600], patience: [2, 5], eye: 0.15, rep: 0 },
  { id: "farmer", wish: ["Pulls, carries, does not whine.", "Mud up to the doors every day. What have you got?"], like: (c) => by(c, { drover: 1.2, minnow: 0.35 }) * (0.5 + 0.6 * machineScore(c)), budget: [3000, 8500], patience: [3, 6], eye: 0.45, rep: 0 },
  { id: "widow", wish: ["My husband had a green one. I would like to hear it once more.", "Something green. It should shine on Sundays."], like: (c) => by(c, { corrin: 1.15, minnow: 0.9, drover: 0.6, brawler: 0.95 }) * pretty(c) * (tint(c).green ? 1.2 : 0.75), budget: [3500, 17000], patience: [4, 6], eye: 0.2, rep: 6 },
  { id: "racer", wish: ["Fast. I will find the brakes myself.", "I lost on Sunday by a bonnet. Never again."], like: (c) => by(c, { minnow: 0.8, corrin: 1.05, kestrel: 1.2, drover: 0.3, stoat: 1.15, brawler: 0.95, rook: 1.3 }) * quick(c), budget: [4500, 30000], patience: [2, 4], eye: 0.4, rep: 10 },
  { id: "teacher", wish: ["Blue, quiet, and nothing the pupils could laugh about.", "A sensible car in blue, please."], like: (c) => by(c, { minnow: 1.05, corrin: 0.85, drover: 0.4 }) * (tint(c).blue ? 1.15 : 0.82) * (c.parts.exhaust.id === "exhaust-race" ? 0.6 : 1) * pretty(c), budget: [2600, 9000], patience: [3, 5], eye: 0.4, rep: 4 },
  { id: "collector", wish: ["It must be original. Do not tell me about improvements.", "Factory parts, honest paint, the whole log book."], like: (c) => by(c, { corrin: 1.2, kestrel: 1.1, minnow: 0.8, drover: 0.8, stoat: 1.05, brawler: 1.15, rook: 1.25 }) * pretty(c) * (Object.values(c.parts).filter((p) => !/-(std|none|steel)$/.test(p.id)).length > 3 ? 0.65 : 1.12), budget: [9000, 38000], patience: [3, 5], eye: 0.75, rep: 20 },
  { id: "band", wish: ["We need room for drums, and it has to look like trouble.", "Black. Or orange. Loud, anyway."], like: (c) => by(c, { drover: 1.15, corrin: 0.9, kestrel: 0.7, minnow: 0.6, brawler: 1.2, stoat: 0.7, rook: 0.7 }) * (tint(c).dark || tint(c).red ? 1.12 : 0.9) * (c.parts.exhaust.id !== "exhaust-std" ? 1.1 : 0.95), budget: [1800, 8000], patience: [2, 4], eye: 0.1, rep: 5 },
  { id: "doctor", wish: ["It must reach every farm on the island, in any weather.", "Roads, mud, snow, three in the morning. And seats that forgive."], like: (c) => by(c, { minnow: 0.95, corrin: 0.9, drover: 1.05, stoat: 1.0 }) * safe(c) * (c.parts.seats.c > 60 ? 1.08 : 0.85), budget: [3500, 12000], patience: [3, 5], eye: 0.5, rep: 12 },
  { id: "couple", wish: ["For driving along the coast with nothing planned.", "Something with a long bonnet. We are only sixty once."], like: (c) => by(c, { corrin: 1.2, kestrel: 1.05, minnow: 0.55, brawler: 1.1 }) * pretty(c), budget: [7000, 22000], patience: [4, 6], eye: 0.3, rep: 15 },
  { id: "agent", wish: ["My client wants to be looked at. Money is not the question.", "Low, bright, polished. By Friday."], like: (c) => by(c, { kestrel: 1.25, corrin: 0.85, brawler: 1.05, rook: 1.3 }) * (0.2 + 0.95 * mean((s) => s.shine, c) / 100) * (tint(c).bright || tint(c).red ? 1.1 : 0.95), budget: [22000, 52000], patience: [2, 3], eye: 0.6, rep: 35 },
];
const kindOf = (id: string) => KINDS.find((k) => k.id === id)!;
export const likes = (c: Customer, car: Car) => kindOf(c.kind).like(car);

export function newCustomer(d: Dice, id: string, day: number, rep: number, cars: Car[]): Customer {
  const open = KINDS.filter((k) => k.rep <= rep);
  // Word gets round: half of the people who come have heard what stands in the garage.
  const fitting = cars.length ? open.filter((k) => cars.some((c) => k.like(c) > 0.62)) : [];
  const kind = fitting.length && d.chance(0.6) ? d.pick(fitting) : d.pick(open);
  const budget = Math.round((d.between(...kind.budget) * (0.9 + rep / 260)) / 50) * 50;
  return { id, name: person(d), kind: kind.id, wish: d.pick(kind.wish), budget, until: day + d.int(2, 4), patience: d.int(...kind.patience), eye: kind.eye, seed: d.int(1, 99999) };
}

export type Mood = "calm" | "keen" | "cross" | "gone" | "happy";
export interface Talk {
  who: string;
  car: string;
  offer: number;
  limit: number;
  patience: number;
  told: FaultKind[];
  hidden: FaultKind[];
  mood: Mood;
  lines: { me: boolean; text: string }[];
  over?: "sold" | "left";
}

export const REPLY = {
  no: ["That is not what I came for.", "Nice car. For somebody else.", "Did you read my note at all?"],
  first: ["Hm. I could imagine {p}.", "I would give you {p} for it.", "{p}. And I will not sniff at it any longer."],
  high: ["For that I want the garage as well.", "I nearly laughed. {p}.", "My ears are not good. Did you say {p}?"],
  near: ["We are getting closer. {p}.", "You drive hard. {p}, then.", "{p}, and you fill it up."],
  leave: ["I will think about it. At home. For years.", "No. Good day to you.", "Another time, another garage."],
  yes: ["Done. Give me the key before I think again.", "Good. Shake on it.", "It is mine? It is mine!"],
  honest: ["Thank you for telling me. Not many would.", "Good that you say so. I had my doubts."],
  caught: ["And what is this? You wanted to keep quiet about that?", "You forgot to mention something. Goodbye."],
};

/** Buyers at the auction. Each has a habit that can be learnt. */
export const BIDDERS = [
  { id: "crane", name: "S. Crane", habit: 0.98, spread: 0.10, tell: "Touches his ring when he is close to his limit.", loves: ["kestrel", "corrin", "rook"] },
  { id: "marsh", name: "Mrs Marsh", habit: 0.74, spread: 0.08, tell: "Never pays more than three quarters. Never.", loves: ["minnow"] },
  { id: "yard", name: "The Yard", habit: 0.60, spread: 0.05, tell: "Buys by weight.", loves: [] },
  { id: "gull", name: "Gulliver Pike", habit: 0.88, spread: 0.32, tell: "Has either slept badly or won something.", loves: ["drover", "corrin", "brawler"] },
  { id: "twins", name: "The Orme twins", habit: 0.82, spread: 0.12, tell: "They argue. When they stop arguing, they are serious.", loves: ["corrin", "minnow", "stoat"] },
] as const;
