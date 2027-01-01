import { BODIES, type BodyId } from "./bodies.ts";
import { torqueAt, type Spec } from "./vehicle.ts";

export const SLOTS = ["engine", "head", "camshaft", "carb", "turbo", "exhaust", "radiator", "flywheel", "gearbox", "diff", "brakes", "bias", "springs", "dampers", "bars", "tyres", "wheels", "bonnet", "bumpers", "glass", "spoiler", "seats", "cage", "wheel", "battery", "lamps"] as const;
export type Slot = (typeof SLOTS)[number];
export type Shelf = "Engine" | "Breathing" | "Gearbox" | "Brakes" | "Suspension" | "Wheels" | "Body" | "Cabin";
export const SHELF: Record<Slot, Shelf> = { engine: "Engine", head: "Engine", camshaft: "Engine", carb: "Breathing", turbo: "Breathing", exhaust: "Breathing", radiator: "Engine", flywheel: "Engine", gearbox: "Gearbox", diff: "Gearbox", brakes: "Brakes", bias: "Brakes", springs: "Suspension", dampers: "Suspension", bars: "Suspension", tyres: "Wheels", wheels: "Wheels", bonnet: "Body", bumpers: "Body", glass: "Body", spoiler: "Body", seats: "Cabin", cage: "Cabin", wheel: "Cabin", battery: "Engine", lamps: "Body" };

export interface Part {
  id: string;
  slot: Slot;
  name: string;
  maker: string;
  price: number;
  /** Kilograms more or less than the standard part. */
  weight: number;
  /** What the shopkeeper says about it. */
  note: string;
  /** How fast it wears: 1 is normal. */
  wear: number;
  fits?: BodyId[];
  /** Changes real numbers of the driving model. `c` is the condition, 0 to 1. */
  apply?: (s: Spec, c: number) => void;
  /** For the ear: loudness and roughness of the exhaust note. */
  sound?: { loud?: number; rough?: number; whistle?: number };
  /** For the eye. */
  look?: { rim?: string; bonnet?: string; spoiler?: string; bumpers?: string; seats?: string; wheel?: string; cage?: boolean; pipe?: string };
}

const power = (f: number, high = f) => (s: Spec, c: number) => { const top = s.torque[s.torque.length - 1][0]; s.torque = s.torque.map(([r, t]) => [r, t * (1 + ((f - 1) * (1 - r / top) + (high - 1) * (r / top)) * (0.4 + 0.6 * c))]); };
const revs = (n: number) => (s: Spec, _c?: number) => { const k = (s.redline + n) / s.redline; s.redline += n; s.torque = s.torque.map(([r, t]) => [r * k, t]); };
/** Adds weight at a place: metres in front of the middle between the axles, and above the ground. */
export function addWeight(s: Spec, kg: number, z: number, y: number) {
  const base = s.a + s.b, m = s.mass + kg, was = base / 2 - s.a, now = (was * s.mass + z * kg) / m;
  s.cg = (s.cg * s.mass + y * kg) / m;
  s.a = Math.max(0.25 * base, Math.min(0.75 * base, base / 2 - now));
  s.b = base - s.a;
  const k = m / s.mass;
  s.inertia = [s.inertia[0] * k + kg * z * z * 0.7, s.inertia[1] * k + kg * z * z * 0.7, s.inertia[2] * k];
  s.mass = m;
}
/** Where the weight of each slot sits: metres in front of the middle between the axles, and above the ground. */
const PLACE: Record<Slot, [number, number]> = { engine: [1.05, 0.55], head: [1.05, 0.75], camshaft: [1.05, 0.7], carb: [1, 0.8], turbo: [0.9, 0.6], exhaust: [-0.6, 0.3], radiator: [1.5, 0.5], flywheel: [0.7, 0.45], gearbox: [0.4, 0.4], diff: [-1.1, 0.3], brakes: [0.4, 0.3], bias: [0.3, 0.6], springs: [0, 0.4], dampers: [0, 0.4], bars: [0, 0.3], tyres: [0, 0.3], wheels: [0, 0.3], bonnet: [1.1, 0.9], bumpers: [0, 0.5], glass: [-0.2, 1.1], spoiler: [-1.7, 1], seats: [-0.2, 0.6], cage: [-0.2, 0.9], wheel: [0.3, 0.9], battery: [1.2, 0.6], lamps: [1.6, 0.6] };

const P = (slot: Slot, id: string, name: string, maker: string, price: number, weight: number, note: string, apply?: Part["apply"], more: Partial<Part> = {}): Part => ({ id, slot, name, maker, price, weight, note, wear: 1, apply, ...more });

export const PARTS: Part[] = [
  // ---- engines: the standard one of each car, and what else fits between the wings ----
  P("engine", "engine-std", "Standard engine", "Works", 420, 0, "What the factory thought was enough."),
  P("engine", "engine-warm", "Rebored engine", "Tamsin Engine Works", 1150, 4, "A little more of everything.", power(1.14)),
  P("engine", "engine-race", "Blueprinted engine", "Tamsin Engine Works", 3400, -3, "Balanced on a kitchen scale by a man who never smiles.", (s, c) => { power(1.2, 1.36)(s, c); revs(700)(s, c); }, { wear: 1.7 }),
  P("engine", "engine-six", "Aldous 2.4 six", "Aldous", 3900, 78, "Six cylinders from a coupe. The nose will know.", (s, c) => { s.torque = [[800, 130], [1800, 178], [3000, 212], [4200, 220], [5400, 204], [6200, 176]].map(([r, t]) => [r, t * (0.75 + 0.25 * c)]); s.redline = 6300; s.idle = 800; s.engineInertia = 0.24; s.engineDrag = 30; s.clutch = Math.max(s.clutch, 400); }, { fits: ["minnow", "drover"] }),
  P("engine", "engine-v8", "Harrow 4.9 eight", "Harrow", 5600, 135, "Out of a lorry that did not need it any more.", (s, c) => { s.torque = [[700, 270], [1500, 345], [2600, 372], [3800, 350], [4700, 300], [5300, 238]].map(([r, t]) => [r, t * (0.75 + 0.25 * c)]); s.redline = 5300; s.idle = 720; s.engineInertia = 0.42; s.engineDrag = 48; s.clutch = Math.max(s.clutch, 620); }, { fits: ["corrin", "drover"], wear: 1.2 }),
  P("head", "head-std", "Standard cylinder head", "Works", 180, 0, "Flat enough."),
  P("head", "head-ported", "Ported head", "Tamsin Engine Works", 640, -1, "Polished with patience. Breathes at high revs.", power(1.02, 1.11)),
  P("head", "head-alloy", "Alloy head", "Corvane", 1350, -9, "Light on the nose, good at both ends.", power(1.06, 1.13)),
  P("camshaft", "cam-std", "Standard camshaft", "Works", 90, 0, "Quiet manners."),
  P("camshaft", "cam-road", "Fast road camshaft", "Corvane", 330, 0, "Gives at the top, takes a little at the bottom.", (s, c) => { power(0.97, 1.1)(s, c); revs(250)(s, c); }, { sound: { rough: 0.15 } }),
  P("camshaft", "cam-race", "Race camshaft", "Corvane", 760, 0, "Will not idle, will not forgive, will not stop pulling.", (s, c) => { power(0.88, 1.2)(s, c); revs(600)(s, c); s.idle += 250; }, { sound: { rough: 0.45 } }),
  P("carb", "carb-std", "Single carburettor", "Works", 110, 0, "One mouth to feed."),
  P("carb", "carb-twin", "Twin carburettors", "Meridian", 480, 3, "Two mouths. Tune them like a violin.", power(1.05, 1.09), { sound: { rough: 0.1 } }),
  P("carb", "carb-inject", "Fuel injection", "Meridian", 1450, 4, "The nineties have arrived.", power(1.09, 1.12)),
  P("turbo", "turbo-none", "No turbo", "Works", 0, 0, "Nothing to break."),
  P("turbo", "turbo-small", "Small turbo", "Sirocco", 1500, 14, "Wakes early, tired early.", (s, c) => { s.boost = Math.max(s.boost * 1.12, 0.28 * c); s.lag = Math.min(s.lag, 0.45); }, { wear: 1.5, sound: { whistle: 0.4 } }),
  P("turbo", "turbo-big", "Large turbo", "Sirocco", 3300, 21, "Nothing, nothing, nothing, everything.", (s, c) => { s.boost = Math.max(s.boost * 1.2, 0.62 * c); s.lag = 1.25; s.clutch *= 1.25; }, { wear: 2.2, sound: { whistle: 0.9 } }),
  P("exhaust", "exhaust-std", "Standard exhaust", "Works", 95, 0, "The neighbours approve."),
  P("exhaust", "exhaust-sport", "Sports exhaust", "Brazen", 290, -4, "Louder than it is fast, but a bit of both.", power(1.02, 1.05), { sound: { loud: 0.35, rough: 0.2 }, look: { pipe: "twin" } }),
  P("exhaust", "exhaust-race", "Straight pipe", "Brazen", 620, -11, "The neighbours have moved.", power(1.02, 1.09), { sound: { loud: 0.8, rough: 0.5 }, look: { pipe: "wide" } }),
  P("radiator", "radiator-std", "Standard radiator", "Works", 85, 0, "Holds water. Mostly."),
  P("radiator", "radiator-big", "Large radiator", "Kelder", 260, 5, "For long hills and hot days.", (s) => { s.drag *= 1.012; }),
  P("flywheel", "flywheel-std", "Standard flywheel", "Works", 70, 0, "Heavy and calm."),
  P("flywheel", "flywheel-light", "Light flywheel", "Corvane", 340, -5, "Revs rise like a startled bird.", (s) => { s.engineInertia *= 0.62; }),
  // ---- gears ----
  P("gearbox", "gearbox-std", "Standard gearbox", "Works", 260, 0, "Four or five gears and a stick."),
  P("gearbox", "gearbox-close", "Close-ratio gearbox", "Pinion & Sons", 980, 1, "The next gear is always near.", (s, c) => { const top = s.gears[s.gears.length - 1]; s.gears = s.gears.map((g) => top + (g - top) * 0.78); s.shiftTime *= 0.8 + 0.2 * (1 - c); }),
  P("gearbox", "gearbox-five", "Five-speed gearbox", "Pinion & Sons", 1250, 6, "One more, for the long road.", (s, c) => { const f = s.gears[0], l = s.gears[s.gears.length - 1] * 0.86; s.gears = [0, 1, 2, 3, 4].map((k) => f * Math.pow(l / f, Math.pow(k / 4, 0.82))); s.shiftTime *= 0.9 + 0.1 * (1 - c); }),
  P("gearbox", "gearbox-race", "Dog-ring gearbox", "Pinion & Sons", 3600, -3, "Changes with a crack. No mercy, no clutch.", (s, c) => { const f = s.gears[0] * 0.86, l = s.gears[s.gears.length - 1] * 0.93, n = Math.max(5, s.gears.length); s.gears = Array.from({ length: n }, (_, k) => f * Math.pow(l / f, Math.pow(k / (n - 1), 0.8))); s.shiftTime = 0.12 + 0.15 * (1 - c); }, { wear: 1.6 }),
  P("diff", "diff-std", "Open differential", "Works", 120, 0, "One wheel does the work, the other the smoking."),
  P("diff", "diff-slip", "Limited-slip differential", "Pinion & Sons", 890, 4, "Both wheels pull out of the corner.", (s, c) => { s.diff = Math.max(s.diff, 0.42 * c + 0.08); }),
  P("diff", "diff-locked", "Welded differential", "A man in Fenwick", 160, 0, "Ugly, cheap, sideways.", (s) => { s.diff = 0.95; }, { wear: 1.8 }),
  // ---- brakes ----
  P("brakes", "brakes-std", "Standard brakes", "Works", 130, 0, "They will do, if you start early."),
  P("brakes", "brakes-vented", "Vented discs", "Halt", 520, 3, "Bite harder, tire later.", (s, c) => { s.brake *= 1 + 0.25 * c; }),
  P("brakes", "brakes-race", "Four-piston brakes", "Halt", 1650, -2, "Take your watch off first.", (s, c) => { s.brake *= 1 + 0.5 * c; }),
  P("bias", "bias-std", "Fixed brake balance", "Works", 40, 0, "Set once, in the factory."),
  P("bias", "bias-valve", "Balance valve", "Halt", 180, 0, "Lets you choose which end stops first."),
  // ---- suspension ----
  P("springs", "springs-std", "Standard springs", "Works", 110, 0, "Soft as a sofa."),
  P("springs", "springs-sport", "Sports springs", "Coil & Leaf", 340, -1, "Lower by three fingers.", (s) => { s.spring = [s.spring[0] * 1.35, s.spring[1] * 1.35]; s.cg -= 0.022; s.rest = [s.rest[0] - 0.012, s.rest[1] - 0.012]; }),
  P("springs", "springs-race", "Adjustable coilovers", "Coil & Leaf", 1500, -5, "Every ring you turn is an opinion.", (s) => { s.spring = [s.spring[0] * 1.8, s.spring[1] * 1.8]; s.cg -= 0.035; s.rest = [s.rest[0] - 0.02, s.rest[1] - 0.02]; }),
  P("springs", "springs-rally", "Long-travel springs", "Coil & Leaf", 620, 2, "For roads that are not.", (s) => { s.spring = [s.spring[0] * 0.95, s.spring[1] * 0.95]; s.travel += 0.05; s.rest = [s.rest[0] + 0.035, s.rest[1] + 0.035]; s.cg += 0.035; }),
  P("dampers", "dampers-std", "Standard dampers", "Works", 100, 0, "Two bounces, then calm."),
  P("dampers", "dampers-sport", "Gas dampers", "Coil & Leaf", 420, -1, "One bounce, then business.", (s, c) => { const k = 1 + 0.35 * c; s.bump = [s.bump[0] * k, s.bump[1] * k]; s.rebound = [s.rebound[0] * k, s.rebound[1] * k]; }),
  P("dampers", "dampers-race", "Race dampers", "Coil & Leaf", 1400, -3, "No bounce at all.", (s, c) => { const k = 1 + 0.75 * c; s.bump = [s.bump[0] * k, s.bump[1] * k]; s.rebound = [s.rebound[0] * k, s.rebound[1] * k]; }),
  P("bars", "bars-std", "Standard anti-roll bars", "Works", 60, 0, "Leans like a ferry."),
  P("bars", "bars-stiff", "Stiff anti-roll bars", "Coil & Leaf", 280, 3, "Stays flat, turns sooner.", (s) => { s.bar = [s.bar[0] * 1.5, s.bar[1] * 1.7]; }),
  // ---- tyres and wheels ----
  P("tyres", "tyres-old", "Hard old tyres", "Unknown", 30, 0, "Older than your licence.", (s) => { grip(s, 0.93); s.tread = 0.5; }),
  P("tyres", "tyres-std", "Hallard Tidewater", "Hallard", 160, 0, "An honest tyre for an honest day."),
  P("tyres", "tyres-rain", "Hallard Downpour", "Hallard", 320, 0, "Deep channels. Laughs at puddles.", (s, c) => { grip(s, 0.98 + 0.01 * c); s.tread = 1; }, { wear: 1.2 }),
  P("tyres", "tyres-sport", "Vantor Sprint", "Vantor", 460, 0, "Sticks to a dry road.", (s, c) => { grip(s, 1 + 0.09 * c); s.tread = 0.6; s.slide -= 0.02; }, { wear: 1.4 }),
  P("tyres", "tyres-semi", "Vantor Circuit", "Vantor", 980, -2, "Legal, just about. Hates rain.", (s, c) => { grip(s, 1 + 0.17 * c); s.tread = 0.3; s.slide -= 0.05; }, { wear: 2.2 }),
  P("tyres", "tyres-gravel", "Hallard Shepherd", "Hallard", 380, 6, "Blocks like a tractor, wonderful on gravel.", (s) => { grip(s, 0.93); s.loose = 1.15; s.tread = 0.85; }),
  P("tyres", "tyres-drift", "Hallard Merry", "Hallard", 240, 0, "Lets go kindly and stays let go.", (s) => { s.grip = [s.grip[0] * 1.03, s.grip[1] * 0.9]; s.slide = Math.min(0.94, s.slide + 0.1); s.peak = [s.peak[0], s.peak[1] * 1.15]; }, { wear: 1.8 }),
  P("wheels", "wheels-steel", "Steel wheels", "Works", 60, 0, "Black, round, dented.", undefined, { look: { rim: "steel" } }),
  P("wheels", "wheels-slot", "Slotted wheels", "Orrery", 260, -4, "Eight windows each.", light(0.95), { look: { rim: "slot" } }),
  P("wheels", "wheels-five", "Five-spoke alloys", "Orrery", 540, -9, "What the poster car had.", light(0.9), { look: { rim: "five" } }),
  P("wheels", "wheels-star", "Star alloys", "Orrery", 620, -8, "Light from a distance too.", light(0.91), { look: { rim: "star" } }),
  P("wheels", "wheels-mesh", "Mesh alloys", "Lattice", 980, -11, "Forty minutes to clean. Worth it.", light(0.88), { look: { rim: "mesh" } }),
  P("wheels", "wheels-deep", "Deep-dish wheels", "Lattice", 860, -5, "All lip, some traction.", (s) => { s.track += 0.03; }, { look: { rim: "deep" } }),
  P("wheels", "wheels-blade", "Forged blades", "Lattice", 2100, -18, "You can lift one with a finger.", light(0.8), { look: { rim: "blade" } }),
  // ---- body ----
  P("bonnet", "bonnet-std", "Standard bonnet", "Works", 140, 0, "Keeps the rain off."),
  P("bonnet", "bonnet-light", "Fibreglass bonnet", "Shoreline Mouldings", 420, -9, "Two hands were too many.", undefined, { look: { bonnet: "scoop" } }),
  P("bumpers", "bumpers-std", "Standard bumpers", "Works", 90, 0, "They bump."),
  P("bumpers", "bumpers-light", "Slim bumpers", "Shoreline Mouldings", 350, -14, "Pretty. Do not lean on them.", undefined, { look: { bumpers: "slim" } }),
  P("glass", "glass-std", "Standard glass", "Works", 120, 0, "You can see through it."),
  P("glass", "glass-light", "Plastic windows", "Shoreline Mouldings", 380, -17, "Scratches if you look at it.", undefined, { wear: 1.5 }),
  P("spoiler", "spoiler-none", "No spoiler", "Works", 0, 0, "Clean lines."),
  P("spoiler", "spoiler-lip", "Lip spoiler", "Gannet", 210, 2, "Keeps the tail on the ground.", (s) => { s.lift = [s.lift[0], s.lift[1] - 0.16]; s.drag *= 1.008; }, { look: { spoiler: "lip" } }),
  P("spoiler", "spoiler-duck", "Ducktail", "Gannet", 480, 4, "A small wave of metal.", (s) => { s.lift = [s.lift[0], s.lift[1] - 0.32]; s.drag *= 1.02; }, { look: { spoiler: "duck" } }),
  P("spoiler", "spoiler-wing", "Adjustable wing", "Gannet", 1200, 7, "Presses the car into the road, for a price.", (s) => { s.lift = [s.lift[0] - 0.1, s.lift[1] - 0.75]; s.drag *= 1.07; }, { look: { spoiler: "wing" } }),
  // ---- cabin ----
  P("seats", "seats-std", "Standard seats", "Works", 110, 0, "Velour. Smells of dog."),
  P("seats", "seats-leather", "Leather seats", "Ostler", 780, 6, "Customers sit down and stay seated.", undefined, { look: { seats: "leather" } }),
  P("seats", "seats-bucket", "Bucket seats", "Ostler", 640, -22, "They hold you. A little too well.", undefined, { look: { seats: "bucket" } }),
  P("cage", "cage-none", "No roll cage", "Works", 0, 0, "Room for shopping."),
  P("cage", "cage-half", "Half cage", "Ironside", 520, 19, "Stiffens the body behind the seats.", (s) => { s.bar = [s.bar[0] * 1.06, s.bar[1] * 1.06]; s.grip = [s.grip[0] * 1.008, s.grip[1] * 1.008]; }, { look: { cage: true } }),
  P("wheel", "wheel-std", "Standard steering wheel", "Works", 35, 0, "Thin and slightly sticky."),
  P("wheel", "wheel-wood", "Wooden steering wheel", "Ostler", 240, 0, "Warm in the hand.", undefined, { look: { wheel: "wood" } }),
  P("wheel", "wheel-small", "Small sports wheel", "Ostler", 160, -1, "Less turning, more doing.", (s) => { s.steer *= 1.04; }, { look: { wheel: "sport" } }),
  P("battery", "battery-std", "Battery", "Volta", 55, 0, "Turns the engine over."),
  P("battery", "battery-light", "Gel battery", "Volta", 190, -8, "Small, light, expensive in winter."),
  P("lamps", "lamps-std", "Standard headlamps", "Works", 70, 0, "Yellow and hopeful."),
  P("lamps", "lamps-rally", "Long-range lamps", "Lucerna", 310, 4, "Turn the night into an opinion.", undefined),
];

function grip(s: Spec, k: number) { s.grip = [s.grip[0] * k, s.grip[1] * k]; }
function light(k: number) { return (s: Spec) => { s.engineInertia *= 0.5 + 0.5 * k; s.inertia = [s.inertia[0], s.inertia[1] * (0.9 + 0.1 * k), s.inertia[2]]; }; }

const byId = new Map(PARTS.map((p) => [p.id, p]));
export const part = (id: string): Part => { const p = byId.get(id); if (!p) throw new Error(`unknown part ${id}`); return p; };
export const isPart = (id: string) => byId.has(id);
export const fits = (p: Part, body: BodyId) => !p.fits || p.fits.includes(body);
/** The part a car leaves the factory with. */
export const STANDARD: Record<Slot, string> = Object.fromEntries(SLOTS.map((s) => [s, s === "tyres" ? "tyres-std" : PARTS.find((p) => p.slot === s)!.id])) as Record<Slot, string>;

/** The part this very car leaves the factory with. */
export const worksPart = (slot: Slot, body: BodyId): string => BODIES[body].works?.[slot] ?? STANDARD[slot];

/** Standard weights that a mid-engined car puts elsewhere. */
export const placeOf = (slot: Slot, body: BodyId): [number, number] => (body === "kestrel" && (slot === "engine" || slot === "head" || slot === "camshaft" || slot === "carb" || slot === "turbo") ? [-0.75, 0.5] : PLACE[slot]);

/** Highest power in kilowatts with the engine speed it needs. */
export function peakPower(s: Spec): { kw: number; hp: number; rpm: number; nm: number } {
  let kw = 0, rpm = 0, nm = 0;
  for (let r = 800; r <= s.redline; r += 50) { const t = torqueAt(s, r) * (1 + s.boost * Math.min(1, r / 3500)), p = (t * r) / 9549; nm = Math.max(nm, t); if (p > kw) { kw = p; rpm = r; } }
  return { kw, hp: kw * 1.341, rpm, nm };
}
