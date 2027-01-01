import type { BodyId } from "../bodies.ts";
import { Dice, hash } from "./random.ts";

export type Letter = "D" | "C" | "B" | "A";
export interface Opponent { name: string; body: BodyId; nature: string; tune: number; colour: string }
export interface EventPlan {
  id: string;
  name: string;
  kind: "lap" | "drift" | "drag";
  /** Circuit, drift ground, or the strip. */
  place: string;
  grade: Letter;
  laps: number;
  fee: number;
  prize: [number, number, number];
  field: number;
  rep: number;
  /** One dry sentence on the race slip. */
  line: string;
  /** Points for gold, silver, bronze on drift grounds. */
  marks?: [number, number, number];
  night?: boolean;
}

export const EVENTS: EventPlan[] = [
  { id: "harbour-d", name: "Fishmarket Dash", kind: "lap", place: "harbour", grade: "D", laps: 2, fee: 30, prize: [340, 190, 90], field: 4, rep: 0, line: "First past the ice house buys breakfast." },
  { id: "quarry-d", name: "Loose Stones", kind: "lap", place: "quarry", grade: "D", laps: 2, fee: 40, prize: [420, 230, 110], field: 4, rep: 4, line: "Bring a car you do not love." },
  { id: "fenwick-c", name: "Fenwick Cup", kind: "lap", place: "fenwick", grade: "C", laps: 3, fee: 80, prize: [760, 420, 200], field: 5, rep: 8, line: "Three laps where bombers used to land." },
  { id: "beacon-c", name: "Up the Beacon", kind: "lap", place: "beacon", grade: "C", laps: 1, fee: 90, prize: [840, 460, 220], field: 5, rep: 14, line: "The hill remembers every mistake." },
  { id: "harbour-b", name: "Harbour Night", kind: "lap", place: "harbour", grade: "B", laps: 3, fee: 180, prize: [1500, 800, 380], field: 6, rep: 24, line: "Lamps on. Neighbours asleep. Not for long.", night: true },
  { id: "tour-b", name: "Saltmarrow Tour", kind: "lap", place: "tour", grade: "B", laps: 1, fee: 220, prize: [1800, 950, 450], field: 6, rep: 32, line: "Once round everything you know." },
  { id: "fenwick-a", name: "The Long Runway", kind: "lap", place: "fenwick", grade: "A", laps: 4, fee: 420, prize: [3300, 1700, 800], field: 7, rep: 45, line: "Speed first. Courage after that." },
  { id: "beacon-a", name: "Beacon Grand Prize", kind: "lap", place: "beacon", grade: "A", laps: 2, fee: 500, prize: [3900, 2000, 950], field: 7, rep: 58, line: "The one they talk about in the pub." },
  { id: "drift-docks", name: "Container Waltz", kind: "drift", place: "docks", grade: "A", laps: 1, fee: 40, prize: [520, 300, 140], field: 0, rep: 0, line: "Sideways, but politely. Points for angle, speed and nerve.", marks: [4500, 2500, 1100] },
  { id: "drift-pit", name: "Dust Ballet", kind: "drift", place: "pit", grade: "A", laps: 1, fee: 90, prize: [980, 560, 260], field: 0, rep: 18, line: "The pit forgives. The wall does not.", marks: [7000, 4000, 1800] },
  { id: "drag-d", name: "Quarter Mile", kind: "drag", place: "strip", grade: "D", laps: 1, fee: 30, prize: [300, 0, 0], field: 1, rep: 0, line: "Warm the tyres, watch the lamps, change up in time." },
  { id: "drag-b", name: "Quarter Mile, Serious", kind: "drag", place: "strip", grade: "B", laps: 1, fee: 150, prize: [1250, 0, 0], field: 1, rep: 20, line: "No corners to hide behind." },
];
export const eventOf = (id: string) => EVENTS.find((e) => e.id === id);
export const LIMIT: Record<Letter, number> = { D: 184, C: 244, B: 324, A: 9999 };

const NAMES = ["Hob Fenn", "Greta Lunt", "Wilf Garrow", "Una Keel", "Sten Orme", "Mabel Pike", "Jory Whelk", "Ines Salter", "Kit Rudd", "Viggo Hale", "Petra Quist", "Osric Dray", "Bea Marsh", "Amir Cobb"];
/** From cars that have just entered a class up to cars that will soon leave it. A Kestrel is over the limit of class B even when it is standard. */
const FIELD: Record<Letter, { bodies: BodyId[]; strong: BodyId; tune: [number, number] }> = { D: { bodies: ["minnow", "minnow", "drover"], strong: "minnow", tune: [0.0, 0.25] }, C: { bodies: ["minnow", "minnow", "corrin", "drover"], strong: "corrin", tune: [0.06, 0.5] }, B: { bodies: ["corrin", "stoat", "minnow", "corrin", "brawler"], strong: "corrin", tune: [0.2, 0.85] }, A: { bodies: ["kestrel", "brawler", "corrin", "kestrel", "stoat"], strong: "rook", tune: [0.1, 0.8] } };
/** Who stands on the grid today. */
export function fieldOf(e: EventPlan, day: number): Opponent[] {
  const d = new Dice(hash("field", e.id, day)), names = d.shuffle(NAMES), f = FIELD[e.grade];
  const natures = ["careful", "steady", "dirty", "nervous", "steady", "careful", "master"];
  return Array.from({ length: e.field }, (_, k) => { const seat = (k * (e.field % 5 ? 5 : 2) + day) % e.field, any = d.pick(f.bodies); return { name: names[k], body: seat === e.field - 1 ? f.strong : any, nature: e.grade === "D" ? natures[k % 4] : natures[(k + (day % 3)) % 7], tune: f.tune[0] + ((f.tune[1] - f.tune[0]) * (seat + d.between(0, 1))) / e.field, colour: d.pick(["#a3271f", "#2f5d8a", "#1f4a3a", "#d9c27a", "#c99b3f", "#e6dcc2", "#4b5358", "#86a9b8", "#b3541e", "#e0b021", "#1f6b6b"]) }; });
}

export interface Weather { sky: "clear" | "cloud" | "rain" | "fog" | "dust"; wet: number; night: boolean; words: string }
/** The weather of an hour. The forecast is right, because on an island everybody looks at the same sky. */
export function weatherAt(day: number, hour: number): Weather {
  const d = new Dice(hash("sky", day, Math.floor(hour / 4))), r = d.next(), night = hour >= 20 || hour < 6;
  const sky = day <= 1 ? "clear" : r < 0.40 ? "clear" : r < 0.64 ? "cloud" : r < 0.84 ? "rain" : r < 0.94 ? "fog" : "dust";
  const wet = sky === "rain" ? d.between(0.55, 1) : sky === "fog" ? 0.25 : sky === "cloud" && d.chance(0.35) ? 0.3 : 0;
  const words = { clear: night ? "Clear night" : "Dry and clear", cloud: wet ? "Grey, damp road" : "Grey, dry road", rain: wet > 0.8 ? "Heavy rain, standing water" : "Rain", fog: "Fog from the sea", dust: "Wind and dust from the quarry" }[sky];
  return { sky, wet, night, words };
}
