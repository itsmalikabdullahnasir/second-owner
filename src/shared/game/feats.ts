import type { P } from "../world/layout.ts";

/** Things to do on the open road: cameras, bends, ramps and timed stretches. One to three stars each, kept for good. */
export type FeatKind = "trap" | "drift" | "jump" | "run";
export interface Feat {
  id: string;
  kind: FeatKind;
  name: string;
  line: string;
  /** Where it is, or where it begins. */
  at: P;
  /** Where a stretch ends. */
  to?: P;
  /** The road it lies on. */
  road?: string;
  /** Degrees, for ramps: 0 is north, 90 is west. */
  turn?: number;
  /** Height of a ramp. */
  high?: number;
  /** What one, two and three stars ask for: km/h, points, metres or km/h on average. */
  stars: [number, number, number];
}
export const FEATS: Feat[] = [
  { id: "t-quay", kind: "trap", name: "Quay camera", line: "The fish lorries hate it.", road: "ring", at: [-60, -547], stars: [85, 120, 155] },
  { id: "t-bay", kind: "trap", name: "West Bay camera", line: "Long, lonely, downhill in spirit.", road: "ring", at: [-948, -60], stars: [95, 130, 165] },
  { id: "t-run", kind: "trap", name: "Runway camera", line: "Measured aeroplanes once.", road: "runway", at: [-500, 18], stars: [105, 145, 180] },
  { id: "t-north", kind: "trap", name: "North shore camera", line: "Look at the sea afterwards.", road: "ring", at: [380, 650], stars: [80, 108, 135] },
  { id: "t-fen", kind: "trap", name: "Fenwick Road camera", line: "Put up after the school asked.", road: "north", at: [120, 65], stars: [80, 110, 138] },
  { id: "d-net", kind: "drift", name: "Net Lane corner", line: "Cobbles, two walls and an audience.", road: "net", at: [-122, -380], to: [0, -298], stars: [180, 400, 650] },
  { id: "d-hair", kind: "drift", name: "Beacon hairpins", line: "Three bends, three chances to look clever.", road: "beacon", at: [430, 185], to: [655, 235], stars: [280, 620, 1000] },
  { id: "d-top", kind: "drift", name: "Under the mast", line: "The radio crackles when you pass.", road: "beacon", at: [535, 380], to: [665, 480], stars: [270, 580, 950] },
  { id: "d-pit", kind: "drift", name: "Quarry edge", line: "Loose stones to the left, air to the right.", road: "quarry", at: [-425, 560], to: [-590, 770], stars: [280, 600, 980] },
  { id: "d-taxi", kind: "drift", name: "Taxiway sweep", line: "Wide enough for a bomber and for you.", road: "taxi", at: [-660, -410], to: [-500, -320], stars: [190, 400, 650] },
  { id: "j-fen", kind: "jump", name: "Fenwick Flyer", line: "The last thing here that still takes off.", at: [-610, -102], turn: 47, high: 2.3, stars: [20, 38, 58] },
  { id: "j-dock", kind: "jump", name: "Ferry Leap", line: "Cheaper than the ticket.", at: [400, -560], turn: 68, high: 1.8, stars: [16, 30, 48] },
  { id: "j-quay", kind: "jump", name: "Harbour Hop", line: "Built by children. Checked by nobody.", at: [-440, -560], turn: 90, high: 1.5, stars: [13, 24, 39] },
  { id: "j-sand", kind: "jump", name: "Dune Skip", line: "Sand before, sand after, sand in everything.", at: [720, -480], turn: 270, high: 1.7, stars: [13, 24, 39] },
  { id: "j-farm", kind: "jump", name: "Over the fence", line: "The cows have stopped looking up.", at: [-300, 180], turn: 315, high: 1.8, stars: [15, 28, 46] },
  { id: "r-east", kind: "run", name: "East cliff run", line: "Keep it up all the way to the lighthouse.", road: "ring", at: [900, 440], to: [775, -95], stars: [72, 100, 128] },
  { id: "r-west", kind: "run", name: "Bay to quarry", line: "No braking is also a plan.", road: "ring", at: [-905, 180], to: [-380, 330], stars: [68, 92, 114] },
  { id: "r-town", kind: "run", name: "Market dash", line: "Good morning, excuse me, sorry, good morning.", road: "market", at: [-120, -430], to: [345, -406], stars: [48, 66, 82] },
];
export const featOf = (id: string) => FEATS.find((f) => f.id === id);
export const starsFor = (f: Feat, value: number) => f.stars.filter((s) => value >= s).length;
export const UNIT: Record<FeatKind, string> = { trap: "km/h", drift: "points", jump: "m", run: "km/h on average" };
export const KIND: Record<FeatKind, string> = { trap: "Speed camera", drift: "Drift bend", jump: "Jump", run: "Fast stretch" };
/** Money for the first, second and third star. */
export const STAR_PAY = [60, 140, 320];
export const TOP_STARS = FEATS.length * 3;

/** Small talents that are bought with skill points. */
export interface Perk { id: string; name: string; line: string; cost: number }
export const PERKS: Perk[] = [
  { id: "breath", name: "Long breath", line: "A chain waits two seconds longer for its next trick.", cost: 1 },
  { id: "purse", name: "Open hat", line: "People throw coins: a pound for every 150 points you bank.", cost: 1 },
  { id: "nose", name: "Nose for barns", line: "Tin gulls appear on the map.", cost: 2 },
  { id: "tape", name: "Longer tape", line: "Five rewinds in a race instead of three.", cost: 2 },
  { id: "nerves", name: "Good nerves", line: "The first knock does not break a chain.", cost: 3 },
  { id: "seven", name: "Lucky seven", line: "The chain multiplies up to seven times, not five.", cost: 3 },
  { id: "hands", name: "Kind hands", line: "Filler, paint and welding cost a quarter less.", cost: 4 },
  { id: "poster", name: "Face on a poster", line: "Prize money is a tenth higher.", cost: 5 },
];
/** Points that are worth one skill point. Every one costs a little more than the last. */
export const pointsFor = (n: number) => 4000 * n + 350 * n * (n - 1);
export const skillsFrom = (xp: number) => { let n = 0; while (n < 60 && xp >= pointsFor(n + 1)) n++; return n; };
/** More than this in one chain is not believed. */
export const CHAIN_TOP = 60000;
