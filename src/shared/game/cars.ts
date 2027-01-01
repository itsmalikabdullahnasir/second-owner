import { BODIES, type BodyId } from "../bodies.ts";
import { addWeight, part, placeOf, SLOTS, STANDARD, type Slot } from "../parts.ts";
import { copy } from "./copy.ts";
import type { Harm, Spec } from "../vehicle.ts";

/** The pieces of bodywork that are worked on by hand. All numbers in this file run from 0 to 100. */
export const PANELS = ["shell", "bonnet", "boot", "doorL", "doorR", "wingL", "wingR", "bumperF", "bumperR"] as const;
export type Panel = (typeof PANELS)[number];
export const PANEL_NAMES: Record<Panel, string> = { shell: "Roof and sides", bonnet: "Bonnet", boot: "Boot lid", doorL: "Left door", doorR: "Right door", wingL: "Left wing", wingR: "Right wing", bumperF: "Front bumper", bumperR: "Rear bumper" };

export interface Skin {
  dirt: number;
  rust: number;
  /** Rusted through: needs the welder. */
  hole: number;
  dent: number;
  /** Bare metal without a coat. */
  bare: number;
  /** Primer on that metal. */
  prime: number;
  /** How good the coat of paint is; 0 means there is none. */
  paint: number;
  shine: number;
  /** Rust somebody painted over. It comes back. */
  under: number;
}

export interface Fitted { id: string; c: number }
export interface Setup {
  /** Final gear, -10 long to 10 short. */
  final: number;
  /** Ride height in millimetres, -40 to 40. */
  height: number;
  /** Spring and bar stiffness front and rear, -10 to 10. */
  front: number;
  rear: number;
  /** Share of the brakes at the front, -10 to 10 around the factory setting. */
  bias: number;
  /** Tyre pressure, -10 soft to 10 hard. */
  tyres: number;
  /** Wing angle 0 to 10. */
  wing: number;
}
export const FACTORY = (): Setup => ({ final: 0, height: 0, front: 0, rear: 0, bias: 0, tyres: 0, wing: 5 });

export type Finish = "gloss" | "matt" | "metallic";
export interface Sticker { kind: string; colour: string; side: "L" | "R" | "T"; x: number; y: number; size: number; turn: number; text?: string }
export interface Coat { colour: string; finish: Finish; stripe: "none" | "twin" | "single" | "side" | "band" | "claw"; stripeColour: string; rim: string; stickers: Sticker[]; name: string }

export type EntryKind = "built" | "sold" | "repair" | "crash" | "win" | "lost" | "race" | "trade" | "note" | "start" | "story" | "bet" | "paint";
export interface Entry { day: number; year?: number; kind: EntryKind; by: string; text: string; price?: number }

/** Something the seller did not mention. `known` once somebody has seen it. */
export interface Fault { kind: FaultKind; known: boolean }
export type FaultKind = "bent" | "clock" | "flood" | "crack" | "sill" | "matching" | "envelope" | "racer" | "engine";
export const FAULTS: Record<FaultKind, { good: boolean; name: string; clue: string; spot: Spot; value: number; told: string }> = {
  bent: { good: false, name: "Bent chassis", clue: "The gaps on one side are wider than on the other.", spot: "doors", value: 0.72, told: "It has been hit hard, and straightened." },
  clock: { good: false, name: "Wound-back clock", clue: "Pedals worn to the metal, yet the clock says very little.", spot: "cabin", value: 0.86, told: "The clock has been round more than once." },
  flood: { good: false, name: "Flood car", clue: "Silt under the carpet, and it smells of low tide.", spot: "carpet", value: 0.70, told: "It has been under water." },
  crack: { good: false, name: "Cracked block", clue: "A white line of old coolant down the engine.", spot: "engine", value: 0.80, told: "The block has a crack in it." },
  sill: { good: false, name: "Rotten sills", clue: "A magnet does not stick below the doors. That is filler.", spot: "under", value: 0.78, told: "The sills are mostly filler." },
  matching: { good: true, name: "Matching numbers", clue: "Engine number and body number are the same. It never lost its heart.", spot: "engine", value: 1.22, told: "The engine is the one it was born with." },
  envelope: { good: true, name: "Money in the seat", clue: "Something crackles inside the back seat.", spot: "carpet", value: 1, told: "" },
  racer: { good: true, name: "Forgotten racer", clue: "Under the paint of the door there is an old start number.", spot: "doors", value: 1.35, told: "It raced here once, under number 17." },
  engine: { good: true, name: "Parts in the boot", clue: "The boot is heavy. Boxes in oiled paper.", spot: "boot", value: 1, told: "" },
};
/** Where a careful buyer looks. */
export const SPOTS = ["papers", "engine", "under", "doors", "cabin", "carpet", "boot", "tyres"] as const;
export type Spot = (typeof SPOTS)[number];

/** A blow, in the axes of the car: x left, y up from the ground, z forward. Centimetres. */
export interface Dent { x: number; y: number; z: number; nx: number; nz: number; r: number; d: number }

export interface Car {
  id: string;
  body: BodyId;
  year: number;
  plate: string;
  coat: Coat;
  skin: Record<Panel, Skin>;
  parts: Record<Slot, Fitted>;
  setup: Setup;
  dents: Dent[];
  km: number;
  log: Entry[];
  faults: Fault[];
  /** The parts are off and lie on the floor. */
  apart: boolean;
  /** Has been brought back and started since. */
  alive: boolean;
  /** Cannot be sold, traded or bet by mistake. */
  safe: boolean;
  wins: number;
  /** Set for cars with a part in the story. */
  special?: string;
  paid: number;
}

export const clamp = (v: number, a = 0, b = 100) => Math.max(a, Math.min(b, v));
export const mean = (f: (s: Skin) => number, car: Car) => PANELS.reduce((t, p) => t + f(car.skin[p]) * WEIGHT[p], 0);
const WEIGHT: Record<Panel, number> = { shell: 0.32, bonnet: 0.13, boot: 0.10, doorL: 0.11, doorR: 0.11, wingL: 0.07, wingR: 0.07, bumperF: 0.05, bumperR: 0.04 };

export const newSkin = (): Skin => ({ dirt: 0, rust: 0, hole: 0, dent: 0, bare: 0, prime: 0, paint: 100, shine: 95, under: 0 });

/** How good the bodywork looks and is, 0 to 1. */
export function bodyScore(car: Car): number {
  return clamp(mean((s) => {
    const metal = clamp(100 - s.rust * 1.1 - s.hole * 1.2 - s.dent * 0.8);
    const coat = s.paint * (0.55 + 0.45 * s.shine / 100) * (1 - (s.bare / 100) * 0.7);
    return clamp(metal * 0.55 + coat * 0.45 - s.dirt * 0.12);
  }, car)) / 100;
}

const RUNNING: Partial<Record<Slot, number>> = { engine: 5, head: 2, carb: 1, battery: 0.5, radiator: 1, gearbox: 2.5, diff: 1, brakes: 1.6, springs: 0.8, dampers: 0.8, tyres: 0.9, exhaust: 0.5, lamps: 0.3, camshaft: 0.6, flywheel: 0.3 };
/** How healthy the machine is, 0 to 1. */
export function machineScore(car: Car): number {
  let t = 0, w = 0;
  for (const [slot, k] of Object.entries(RUNNING) as [Slot, number][]) { t += car.parts[slot].c * k; w += k; }
  return t / w / 100;
}
export function cabinScore(car: Car): number {
  return (car.parts.seats.c * 0.6 + car.parts.wheel.c * 0.15 + car.parts.glass.c * 0.25) / 100;
}

/** What still stops this car from starting, in plain words. */
export function blockers(car: Car): string[] {
  const out: string[] = [];
  if (car.apart) out.push("Its parts lie on the floor");
  const need: [Slot, number, string][] = [["battery", 15, "The battery is dead"], ["engine", 15, "The engine is seized"], ["carb", 12, "No fuel gets through"], ["gearbox", 10, "The gearbox is stuck"], ["tyres", 8, "The tyres do not hold air"], ["brakes", 8, "There are no brakes"]];
  for (const [slot, least, text] of need) if (car.parts[slot].c < least) out.push(text);
  return out;
}
export const runs = (car: Car) => blockers(car).length === 0;

/** The day's demand for one kind of car, between 0.9 and 1.12. */
export function demand(body: BodyId, day: number): number {
  const k = { minnow: 0.3, corrin: 1.9, drover: 3.4, kestrel: 5.1, stoat: 2.6, brawler: 4.3, rook: 0.9 }[body];
  return 1.01 + 0.07 * Math.sin(day * 0.31 + k) + 0.04 * Math.sin(day * 0.83 + k * 2.3);
}

/**
 * The one price formula. Everybody uses it: customers, the auction house, the yard, the bots in the tests.
 * `honest` counts faults that nobody knows about yet; without it they are left out, because nobody can know.
 */
export function worth(car: Car, day: number, honest = false): number {
  const sheet = BODIES[car.body], b = bodyScore(car), m = machineScore(car), c = cabinScore(car);
  const good = b * 0.42 + m * 0.43 + c * 0.15;
  // A wreck still has scrap value; the last steps to perfection are worth the most.
  let v = sheet.value * (0.13 + 0.50 * good + 0.42 * good ** 3);
  if (!runs(car)) v *= 0.82;
  for (const slot of SLOTS) { const p = car.parts[slot]; if (p.id !== STANDARD[slot]) v += part(p.id).price * 0.5 * (p.c / 100); }
  v *= clamp(1.06 - (car.km / 100000) * 0.045, 0.82, 1.06);
  v *= 1 + Math.min(0.3, car.wins * 0.025);
  const crashes = car.log.filter((e) => e.kind === "crash" && e.day >= 0).length;
  v *= 1 - Math.min(0.15, crashes * 0.012);
  // A well-kept log book is worth something: every repair that was written down.
  v *= 1 + Math.min(0.06, car.log.filter((e) => e.kind === "repair" || e.kind === "paint").length * 0.006);
  for (const f of car.faults) if (f.known || honest) v *= FAULTS[f.kind].value;
  return Math.round((v * demand(car.body, day)) / 10) * 10;
}

/** What the yard pays at once, without questions. Always less than what a car like it costs. */
export const yardPrice = (car: Car, day: number) => Math.round((worth(car, day) * 0.62) / 10) * 10;
export const partPrice = (id: string, c: number) => Math.round(part(id).price * 0.45 * (c / 100));

/** The numbers of the driving model for this very car: parts, wear, settings, damage. */
export function specOf(car: Car): Spec {
  const s = copy(BODIES[car.body].spec), c = (slot: Slot) => car.parts[slot].c / 100;
  for (const slot of SLOTS) {
    const p = part(car.parts[slot].id), at = placeOf(slot, car.body);
    if (p.weight) addWeight(s, p.weight, at[0], at[1]);
    p.apply?.(s, c(slot));
  }
  // Worn parts: every one has its own way to disappoint.
  const breath = (0.62 + 0.38 * c("engine")) * (0.9 + 0.1 * c("head")) * (0.88 + 0.12 * c("carb")) * (0.95 + 0.05 * c("exhaust"));
  s.torque = s.torque.map(([r, t]) => [r, t * breath]);
  s.shiftTime *= 1.6 - 0.6 * c("gearbox");
  s.brake *= 0.55 + 0.45 * c("brakes");
  const rubber = 0.86 + 0.14 * Math.min(1, c("tyres") * 1.25);
  s.grip = [s.grip[0] * rubber, s.grip[1] * rubber];
  const oil = 0.45 + 0.55 * c("dampers");
  s.bump = [s.bump[0] * oil, s.bump[1] * oil];
  s.rebound = [s.rebound[0] * oil, s.rebound[1] * oil];
  s.spring = [s.spring[0] * (0.85 + 0.15 * c("springs")), s.spring[1] * (0.85 + 0.15 * c("springs"))];
  // Settings
  const u = car.setup;
  s.final *= 1 + u.final * 0.016;
  s.spring = [s.spring[0] * (1 + u.front * 0.025), s.spring[1] * (1 + u.rear * 0.025)];
  s.bar = [s.bar[0] * (1 + u.front * 0.04), s.bar[1] * (1 + u.rear * 0.04)];
  s.cg += u.height * 0.0006;
  s.rest = [s.rest[0] + u.height * 0.0008, s.rest[1] + u.height * 0.0008];
  if (car.parts.bias.id === "bias-valve") s.bias = clamp(s.bias + u.bias * 0.012, 0.4, 0.85);
  // Hard tyres roll and turn in better, soft ones hold on better when rough; both ends of the scale cost grip.
  s.grip = [s.grip[0] * (1 - 0.0006 * u.tyres ** 2), s.grip[1] * (1 - 0.0006 * u.tyres ** 2)];
  s.peak = [s.peak[0] * (1 - u.tyres * 0.012), s.peak[1] * (1 - u.tyres * 0.012)];
  s.roll *= 1 - u.tyres * 0.012;
  s.loose *= 1 - u.tyres * 0.015;
  if (car.parts.spoiler.id === "spoiler-wing") { const k = (u.wing - 5) / 5; s.lift = [s.lift[0] - 0.03 * k, s.lift[1] - 0.38 * k]; s.drag *= 1 + 0.03 * k; }
  if (car.faults.some((f) => f.kind === "bent")) s.grip = [s.grip[0] * 0.975, s.grip[1] * 0.985];
  return s;
}

/** Damage as the driving model feels it. */
export function harmOf(car: Car): Harm {
  const bad = (v: number) => clamp((55 - v) / 55, 0, 1);
  const front = car.dents.filter((d) => d.z > 80).reduce((t, d) => t + d.d, 0), susp = (left: boolean, ahead: boolean) => Math.min(0.8, car.dents.filter((d) => (d.x > 0) === left && (d.z > 0) === ahead && Math.abs(d.x) > 45).reduce((t, d) => t + d.d, 0) / 60);
  return { steering: Math.min(0.7, front / 90) * bad(car.parts.springs.c) + Math.min(0.35, front / 120), cooling: clamp(bad(car.parts.radiator.c), 0, 1), suspension: [susp(true, true), susp(false, true), susp(true, false), susp(false, false)], body: clamp(1 - bodyScore(car), 0, 1) };
}

/** What a driving result means for this car, in one letter: how it may enter races. */
export function gradeOf(car: Car): { score: number; letter: "D" | "C" | "B" | "A" } {
  const s = specOf(car);
  let top = 0;
  for (let r = 1000; r <= s.redline; r += 100) { let t = 0; for (let k = 1; k < s.torque.length; k++) { const [a, b] = [s.torque[k - 1], s.torque[k]]; if (r >= a[0] && r <= b[0]) t = a[1] + ((b[1] - a[1]) * (r - a[0])) / (b[0] - a[0]); } top = Math.max(top, t * (1 + s.boost * Math.min(1, r / 3500)) * r); }
  const kw = top / 9549, push = (kw / s.mass) * 1000, hold = (s.grip[0] * s.b + s.grip[1] * s.a) / (s.a + s.b);
  const score = Math.round(push * 1.9 + hold * 190 + (s.brake / s.mass) * 9 - 160);
  return { score, letter: score < 185 ? "D" : score < 245 ? "C" : score < 325 ? "B" : "A" };
}

export function nameOf(car: Car) { const b = BODIES[car.body]; return `${b.maker} ${b.name}`; }

/** Everything the eye needs. */
export function lookOf(car: Car) {
  const look: Record<string, unknown> = { rim: "steel", rimColour: car.coat.rim, plate: car.plate };
  for (const slot of SLOTS) Object.assign(look, part(car.parts[slot].id).look);
  const e = car.parts.engine.id;
  look.engine = e === "engine-six" || (car.body === "corrin" && e !== "engine-v8") || (car.body === "kestrel") || (car.body === "rook" && e !== "engine-v8") ? "six" : e === "engine-v8" || car.body === "drover" || car.body === "brawler" ? "eight" : "four";
  look.turbo = car.parts.turbo.id !== "turbo-none" || (car.body === "stoat" && !["engine-six", "engine-v8"].includes(e));
  look.lamps = car.parts.lamps.id === "lamps-rally";
  return look as { rim: string; rimColour: string; plate: string; engine: string; turbo: boolean; lamps: boolean; spoiler?: string; seats?: string; bonnet?: string; bumpers?: string; wheel?: string; cage?: boolean; pipe?: string };
}
