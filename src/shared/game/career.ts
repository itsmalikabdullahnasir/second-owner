import { BODIES, type BodyId } from "../bodies.ts";
import { fits, isPart, part, SLOTS, STANDARD, type Slot } from "../parts.ts";
import { bodyScore, blockers, clamp, FACTORY, FAULTS, gradeOf, nameOf, PANELS, partPrice, runs, SPOTS, worth, yardPrice, type Car, type Coat, type Dent, type Entry, type FaultKind, type Setup, type Spot } from "./cars.ts";
import { copy } from "./copy.ts";
import { eventOf, LIMIT, weatherAt, type Letter } from "./events.ts";
import { colourName, makeCar } from "./make.ts";
import { BIDDERS, likes, newCustomer, REPLY, type Customer, type Talk } from "./people.ts";
import { CHAIN_TOP, featOf, FEATS, PERKS, skillsFrom, STAR_PAY, starsFor, UNIT } from "./feats.ts";
import { Dice, hash } from "./random.ts";
import { FINDS, rivalOf, RIVALS } from "./story.ts";

export const STEPS = ["wash", "strip", "sand", "weld", "fill", "prime", "paint", "polish", "refit"] as const;
export type Step = (typeof STEPS)[number];
export const STEP_NAMES: Record<Step, string> = { wash: "Wash", strip: "Take apart", sand: "Sand", weld: "Weld", fill: "Fill dents", prime: "Prime", paint: "Paint", polish: "Polish", refit: "Put together" };
export const COST: Record<Step, number> = { wash: 0, strip: 0, sand: 12, weld: 30, fill: 18, prime: 35, paint: 90, polish: 10, refit: 0 };

export interface Tool { id: string; name: string; price: number; line: string; needs?: string; rep?: number; kind: "tool" | "building" | "helper" }
export const TOOLS: Tool[] = [
  { id: "washer", name: "Pressure washer", price: 320, kind: "tool", line: "Washes in half the time, and more than half the yard with it." },
  { id: "grinder", name: "Angle grinder", price: 420, kind: "tool", line: "Eats rust faster. Mind your sleeves." },
  { id: "mig", name: "Good welder", price: 690, kind: "tool", line: "A steady arc. Your seams look like coins laid in a row." },
  { id: "puller", name: "Dent puller", price: 380, kind: "tool", line: "Less filler, more metal." },
  { id: "gun", name: "Spray gun", price: 780, kind: "tool", line: "An even coat. No more tins that spit." },
  { id: "buffer", name: "Polishing machine", price: 360, kind: "tool", line: "Shines until the neighbours close their curtains." },
  { id: "hoist", name: "Engine hoist", price: 950, kind: "tool", line: "Lets you swap engines and rebuild parts almost to new." },
  { id: "roof", name: "Mend the roof", price: 900, kind: "building", line: "No more bucket. Cars stop rusting overnight." },
  { id: "yard", name: "Rent the yard behind", price: 1400, kind: "building", line: "Room for two more cars." },
  { id: "room", name: "Paint room", price: 2600, kind: "building", needs: "gun", line: "Clean air and good light. The best paint on the island." },
  { id: "lift", name: "Second lift", price: 3400, kind: "building", rep: 12, line: "Room for one more car, and nobody waits." },
  { id: "show", name: "Showroom", price: 5600, kind: "building", rep: 25, line: "A window to the street. More people, better people." },
  { id: "pia", name: "Hire Pia", price: 200, kind: "helper", rep: 8, line: "Seventeen, patient, 40 a day. Does any one step for you, decently." },
];
export const has = (s: State, id: string) => s.tools.includes(id);
export const room = (s: State) => 2 + (has(s, "yard") ? 2 : 0) + (has(s, "lift") ? 1 : 0) + (has(s, "show") ? 2 : 0);
/** The best a step can become with the tools at hand. */
export function ceiling(s: State, step: Step): number {
  if (step === "paint" || step === "prime") return has(s, "room") ? 1 : has(s, "gun") ? 0.92 : 0.8;
  if (step === "weld") return has(s, "mig") ? 1 : 0.88;
  if (step === "polish") return has(s, "buffer") ? 1 : 0.92;
  return 1;
}

export interface Lot { id: string; car: Car; start: number; bidders: { id: string; limit: number }[]; seen: Spot[] }
export interface Job { id: string; kind: "tow" | "deliver"; from: number; to: number; pay: number; seconds: number; line: string; body: BodyId }
export interface Spare { uid: string; id: string; c: number }
export interface Secret { day: number; name: string; fault: FaultKind; car: string }

export interface State {
  v: 1;
  seed: number;
  rolls: number;
  next: number;
  name: string;
  day: number;
  hour: number;
  money: number;
  rep: number;
  cars: Car[];
  shelf: Spare[];
  tools: string[];
  people: Customer[];
  talk: Talk | null;
  lots: Lot[];
  yard: { car: Car; price: number } | null;
  jobs: Job[];
  secrets: Secret[];
  /** Cars that went out into the world. Some come back. */
  gone: Car[];
  entered: { event: string; car: string } | null;
  best: Record<string, { time: number; place: number; wins: number; points: number }>;
  pages: string[];
  finds: string[];
  heard: string[];
  waiting: string[];
  spots: string[];
  jobsDone: number;
  clean: number;
  ending: string;
  count: { sold: number; restored: number; races: number; wins: number; km: number; earned: number; honest: number };
  steps: Record<string, Partial<Record<Step, number>>>;
  /** Best value at each challenge of the open road. Lives from before there were any do not have this. */
  feats?: Record<string, number>;
  /** All skill points ever banked, and what was bought with them. */
  xp?: number;
  perks?: string[];
}
export const starsOf = (s: State) => FEATS.reduce((n, f) => n + starsFor(f, s.feats?.[f.id] ?? 0), 0);
export const perk = (s: State, id: string) => !!s.perks?.includes(id);
/** Skill points that are not spent yet. */
export const freePoints = (s: State) => skillsFrom(s.xp ?? 0) - (s.perks ?? []).reduce((n, id) => n + (PERKS.find((p) => p.id === id)?.cost ?? 0), 0);
export const stepCost = (s: State, step: Step) => Math.round(COST[step] * (perk(s, "hands") ? 0.75 : 1));

export type Harmed = { dents: Dent[]; radiator?: number; springs?: number; lamps?: number; glass?: number; tyres?: number; km: number };
export type Action =
  | { t: "name"; name: string }
  | { t: "heard"; id: string }
  | { t: "work"; car: string; step: Step; q: number; coat?: Pick<Coat, "colour" | "finish">; by?: "pia" }
  | { t: "start"; car: string }
  | { t: "overhaul"; car: string; slot: Slot }
  | { t: "buyPart"; id: string }
  | { t: "sellPart"; uid: string }
  | { t: "fit"; car: string; uid: string }
  | { t: "dress"; car: string; coat: Omit<Coat, "colour" | "finish">; plate: string }
  | { t: "tune"; car: string; setup: Setup }
  | { t: "tool"; id: string }
  | { t: "protect"; car: string; on: boolean }
  | { t: "show"; who: string; car: string; tell: boolean }
  | { t: "ask"; price: number }
  | { t: "take" }
  | { t: "bye" }
  | { t: "scrap"; car: string }
  | { t: "yard" }
  | { t: "look"; lot: string; spot: Spot }
  | { t: "bid"; lot: string; price: number }
  | { t: "enter"; event: string; car: string }
  | { t: "race"; place: number; time: number; points: number; touches: number; helps: number; harm: Harmed }
  | { t: "duel"; rival: string; car: string; stake: "money" | "car"; won: boolean; time: number; touches: number; harm: Harmed }
  | { t: "want"; rival: string; uid?: string }
  | { t: "job"; id: string; ok: boolean }
  | { t: "drive"; car: string; harm: Harmed }
  | { t: "find"; spot: string }
  | { t: "gull"; id: string }
  | { t: "feat"; id: string; value: number }
  | { t: "chain"; points: number }
  | { t: "perk"; id: string }
  | { t: "sleep" }
  | { t: "choose"; end: "finish" | "give" | "sell" };

export interface News { kind: "money" | "stamp" | "note" | "find" | "talk"; text: string; amount?: number }
export type Result = { ok: true; state: State; news: News[] } | { ok: false; why: string };

class No extends Error {}
const no = (why: string): never => { throw new No(why); };
const need = <T>(v: T | undefined | null, why: string): T => v ?? no(why);

/** Places along the roads where jobs begin and end. */
export const STOPS: { name: string; at: [number, number] }[] = [
  { name: "the ferry quay", at: [300, -540] }, { name: "the market square", at: [60, -330] }, { name: "the lighthouse road", at: [765, -120] }, { name: "the hill farm", at: [470, 640] }, { name: "the quarry gate", at: [-540, 360] }, { name: "the airfield gate", at: [-520, 60] }, { name: "the west beach", at: [-760, -480] }, { name: "the north shore", at: [-60, 760] }, { name: "the net store", at: [-130, -500] },
];
/** Barns, yards and sheds where something stands under a sheet. */
export const HIDEOUTS: { id: string; name: string; at: [number, number]; body: BodyId; state: number; price: number; line: string; /** Stars from the road that open the lock. */ stars?: number }[] = [
  { id: "barn", name: "Hill farm barn", at: [500, 610], body: "drover", state: 0.22, price: 350, line: "Behind the hay: four flat tyres and a bird's nest." },
  { id: "hangar", name: "Airfield hangar", at: [-560, 110], body: "corrin", state: 0.18, price: 1500, line: "Under a parachute, somebody's long bonnet." },
  { id: "nets", name: "Behind the net store", at: [-150, -470], body: "minnow", state: 0.3, price: 180, line: "Used to dry nets on. The roof has a pattern." },
  { id: "crane", name: "Under the quarry crane", at: [-610, 470], body: "drover", state: 0.15, price: 0, line: "Take it, says the foreman. Please." },
  { id: "beach", name: "Boat shed, west beach", at: [-790, -440], body: "minnow", state: 0.12, price: 0, line: "The tide has been inside. More than once." },
  { id: "manor", name: "Coach house on the north road", at: [120, 800], body: "kestrel", state: 0.14, price: 5200, line: "Low, black with dust, and very quiet." },
  { id: "hairpin", name: "Hut by the third hairpin", at: [694, 358], body: "stoat", state: 0.2, price: 2400, line: "It won the hill climb once. Then the hill won." },
  { id: "lifeboat", name: "Old lifeboat house", at: [760, -190], body: "brawler", state: 0.16, price: 3600, line: "Came off a ship in 1971 and never fitted down the High Street." },
  { id: "box", name: "The last container", at: [390, -514], body: "rook", state: 0.34, price: 0, stars: 20, line: "Number 46 on the door. Nobody collected it. Two seats, one wing, and eight thousand turns a minute." },
];

/** Twelve tin gulls that somebody hid all over the island. */
export const GULLS: { id: string; at: [number, number] }[] = [
  { id: "g1", at: [-199, -600] }, { id: "g2", at: [470, -560] }, { id: "g3", at: [182, -384] }, { id: "g4", at: [-400, -180] }, { id: "g5", at: [-836, -330] }, { id: "g6", at: [-648, 590] },
  { id: "g7", at: [-222, 330] }, { id: "g8", at: [420, 50] }, { id: "g9", at: [560, 272] }, { id: "g10", at: [745, 520] }, { id: "g11", at: [795, -380] }, { id: "g12", at: [40, 292] },
];

export function newCareer(seed: number, name = "You"): State {
  const d = new Dice(hash("life", seed));
  const s: State = { v: 1, seed, rolls: 0, next: 1, name, day: 1, hour: 8, money: 260, rep: 0, cars: [], shelf: [], tools: [], people: [], talk: null, lots: [], yard: null, jobs: [], secrets: [], gone: [], entered: null, best: {}, pages: [], finds: [], heard: [], waiting: ["welcome"], spots: [], jobsDone: 0, clean: 0, ending: "", count: { sold: 0, restored: 0, races: 0, wins: 0, km: 0, earned: 0, honest: 0 }, steps: {} };
  // The first car is always the same kind of friend: rough skin, sound heart, nothing hidden.
  const first = makeCar(d, "c0", "minnow", 0.42, 1, false);
  first.coat = { ...first.coat, colour: "#86a9b8", finish: "gloss" };
  for (const p of PANELS) { const k = first.skin[p]; k.dirt = 82; k.rust = p.startsWith("bumper") ? 0 : p === "wingL" || p === "doorL" || p === "shell" ? 46 : 14; k.hole = 0; k.dent = p === "bonnet" ? 35 : 0; k.under = 0; k.paint = 58; k.shine = 18; }
  for (const slot of SLOTS) first.parts[slot].c = 62;
  first.parts.battery.c = 5; first.parts.tyres = { id: "tyres-std", c: 55 }; first.alive = false; first.km = 78200; first.plate = "SM 0417"; first.year = 1986;
  first.log = [{ day: -1, year: 1986, kind: "built", by: "Pell", text: "Left the works in spring, gull blue." }, { day: -1, year: 1986, kind: "sold", by: "Agnes Marsh", text: "Bought new. Paid in small notes that smelled of fish.", price: 2950 }, { day: -1, year: 1989, kind: "repair", by: "T. Wren", text: "Clutch. Told her not to rest her foot on it. She will." }, { day: -1, year: 1991, kind: "sold", by: "Hob Fenn", text: "Used for driving lessons. See clutch.", price: 1400 }, { day: -1, year: 1993, kind: "note", by: "T. Wren", text: "Took it back for a bottle and a handshake. Will do it up in spring." }];
  s.cars.push(first);
  s.shelf.push({ uid: "u0", id: "battery-std", c: 88 });
  morning(s, d);
  s.people = [{ id: "p0", name: "Rosa Keel", kind: "student", wish: "Cheap. It may be ugly. It may not be dead.", budget: 2600, until: 4, patience: 5, eye: 0.1, seed: 4711 }, { id: "p1", name: "Bram Alder", kind: "parent", wish: "Something red for my daughter's first year. Safe.", budget: 3900, until: 5, patience: 4, eye: 0.3, seed: 1212 }];
  return s;
}

const dice = (s: State) => new Dice(hash(s.seed, s.rolls++));
/** The car itself is copied when it is touched; everything else in the old state stays as it was. */
const carOf = (s: State, id: string): Car => {
  const k = s.cars.findIndex((c) => c.id === id);
  if (k < 0) no("That car is not in your garage.");
  s.cars = [...s.cars];
  return (s.cars[k] = copy(s.cars[k]));
};
const fresh = (s: State): State => ({ ...s, shelf: copy(s.shelf), tools: [...s.tools], people: copy(s.people), talk: copy(s.talk), secrets: [...s.secrets], count: { ...s.count }, best: copy(s.best), steps: { ...s.steps }, feats: { ...s.feats }, perks: [...(s.perks ?? [])], pages: [...s.pages], finds: [...s.finds], heard: [...s.heard], waiting: [...s.waiting], spots: [...s.spots], entered: s.entered && { ...s.entered }, lots: [...s.lots], jobs: [...s.jobs], gone: [...s.gone] });
const pay = (s: State, sum: number, why = "You can not afford that.") => { if (s.money < sum) no(why); s.money -= sum; };
export const write = (car: Car, e: Entry) => { car.log.push(e); if (car.log.length > 70) { const k = car.log.findIndex((x) => x.day >= 0 && (x.kind === "race" || x.kind === "repair")); car.log.splice(k < 0 ? 1 : k, 1); } };
const say = (list: readonly string[], d: Dice, p = 0) => d.pick(list).replace("{p}", p.toLocaleString("en-GB"));
const spend = (s: State, hours: number) => { s.hour = Math.min(23, s.hour + hours); };

/** What waits outside in the morning. */
function morning(s: State, d: Dice) {
  const market = (k: number): Car => {
    const old = s.gone.length && d.chance(0.18) ? copy(s.gone.splice(d.int(0, s.gone.length - 1), 1)[0]) : null;
    const id = `c${s.next++}`;
    if (old) {
      // A car you sold has had a life since then.
      old.id = id; old.safe = false; old.apart = false;
      for (const p of PANELS) { const q = old.skin[p]; q.dirt = clamp(q.dirt + d.int(20, 60)); q.shine = clamp(q.shine - d.int(10, 40)); q.rust = clamp(q.rust + q.under * 0.6 + d.int(0, 12)); if (d.chance(0.2)) q.dent = d.int(15, 60); }
      for (const slot of SLOTS) old.parts[slot].c = clamp(old.parts[slot].c - d.int(4, 34), 3);
      old.km += d.int(2000, 24000);
      write(old, { day: s.day, kind: "note", by: "Crane & Co", text: "Handed in by its owner. 'It was lovely, but.'" });
      return old;
    }
    const r = d.next() + s.rep / 200, body: BodyId = r < 0.43 ? "minnow" : r < 0.68 ? "drover" : r < 0.88 ? "corrin" : r < 0.97 ? "stoat" : r < 1.06 ? "brawler" : r < 1.28 ? "kestrel" : "rook";
    return makeCar(d, id, body, k === 0 ? d.between(0.05, 0.3) : d.between(0.08, 0.72), s.day);
  };
  s.lots = [0, 1, 2, 3].map((k) => {
    const car = market(k), value = worth(car, s.day), pick = d.shuffle(BIDDERS).slice(0, 3);
    return { id: `l${s.next++}`, car, start: Math.max(40, Math.round((value * 0.35) / 10) * 10), seen: [], bidders: pick.map((b) => ({ id: b.id, limit: Math.max(50, Math.round((value * (b.habit + d.between(-b.spread, b.spread) + ((b.loves as readonly string[]).includes(car.body) ? 0.06 : 0))) / 10) * 10) })) };
  });
  const wreck = makeCar(d, `c${s.next++}`, d.pick(s.rep > 25 ? ["minnow", "drover", "corrin"] as const : ["minnow", "minnow", "drover"] as const), d.between(0.05, 0.28), s.day);
  s.yard = { car: wreck, price: Math.round((worth(wreck, s.day) * 1.02) / 10) * 10 };
  s.jobs = [0, 1, 2].map((k) => {
    const from = d.int(0, STOPS.length - 1); let to = d.int(0, STOPS.length - 2); if (to >= from) to++;
    const far = Math.hypot(STOPS[from].at[0] - STOPS[to].at[0], STOPS[from].at[1] - STOPS[to].at[1]), kind = k === 0 ? "tow" as const : "deliver" as const;
    return { id: `j${s.next++}`, kind, from, to, body: kind === "tow" ? "drover" as const : d.pick(["minnow", "corrin", "drover"] as const), seconds: Math.round(55 + far * 0.115), pay: Math.round((70 + far * 0.075 + s.rep * 0.9) / 5) * 5, line: kind === "tow" ? d.pick(["Broken down, owner crying. Bring both back.", "It rolled into a ditch. Very slowly."]) : d.pick(["Bring it back in one piece. That is all.", "She needs it before the ferry leaves.", "Eggs on the back seat. Think about eggs."]) };
  });
  s.people = s.people.filter((p) => p.until >= s.day);
  const want = Math.min(5, 1 + Math.floor(s.rep / 22) + (has(s, "show") ? 1 : 0) + (d.chance(0.6) ? 1 : 0));
  while (s.people.length < want) s.people.push(newCustomer(d, `p${s.next++}`, s.day, s.rep, s.cars));
}

export function hurt(car: Car, h: Harmed) {
  car.km = Math.round((car.km + clamp(h.km, 0, 400)) * 10) / 10;
  const wearBy = (slot: Slot, k: number) => { const f = car.parts[slot]; f.c = Math.round(clamp(f.c - k * part(f.id).wear, 3) * 10) / 10; };
  const km = clamp(h.km, 0, 400);
  wearBy("tyres", km * 0.35); wearBy("brakes", km * 0.12); wearBy("engine", km * 0.05); wearBy("gearbox", km * 0.05); if (car.parts.turbo.id !== "turbo-none") wearBy("turbo", km * 0.08);
  for (const [slot, v] of [["radiator", h.radiator], ["springs", h.springs], ["lamps", h.lamps], ["glass", h.glass], ["tyres", h.tyres]] as const) if (v) wearBy(slot, clamp(v, 0, 90) / part(car.parts[slot].id).wear);
  for (const p of PANELS) car.skin[p].dirt = Math.round(clamp(car.skin[p].dirt + Math.min(25, km * 1.6)));
  for (const d of h.dents.slice(0, 12)) {
    const dent: Dent = { x: Math.round(clamp(d.x, -110, 110)), y: Math.round(clamp(d.y, 0, 180)), z: Math.round(clamp(d.z, -260, 260)), nx: Math.round(clamp(d.nx, -1, 1) * 100) / 100, nz: Math.round(clamp(d.nz, -1, 1) * 100) / 100, r: Math.round(clamp(d.r, 5, 80)), d: Math.round(clamp(d.d, 1, 30)) };
    car.dents.push(dent);
    const at = panelAt(car.body, dent);
    car.skin[at].dent = Math.round(clamp(car.skin[at].dent + dent.d * 3.2));
    car.skin[at].bare = Math.round(clamp(car.skin[at].bare + dent.d * 0.7));
    car.skin[at].shine = Math.round(clamp(car.skin[at].shine - dent.d));
  }
  while (car.dents.length > 14) car.dents.splice(car.dents.reduce((k, d, i, l) => (d.d < l[k].d ? i : k), 0), 1);
  return h.dents.reduce((t, d) => t + d.d, 0);
}
export function panelAt(body: BodyId, d: Pick<Dent, "x" | "z">): (typeof PANELS)[number] {
  const [w, , l] = BODIES[body].hull, x = d.x / 100 / w, z = d.z / 100 / l, left = x > 0;
  if (z > 0.9) return "bumperF";
  if (z < -0.9) return "bumperR";
  if (Math.abs(x) < 0.6) return z > 0.35 ? "bonnet" : z < -0.5 ? "boot" : "shell";
  return z > 0.38 ? (left ? "wingL" : "wingR") : z > -0.25 ? (left ? "doorL" : "doorR") : "shell";
}

function sell(s: State, car: Car, to: string, price: number, news: News[]) {
  s.cars = s.cars.filter((c) => c !== car);
  s.money += price;
  s.count.sold++;
  s.count.earned += price - car.paid;
  write(car, { day: s.day, kind: "sold", by: to, text: `Bought from ${s.name === "You" ? "Quay Road Motors" : s.name}.`, price });
  s.gone.push(car);
  if (s.gone.length > 10) s.gone.shift();
  news.push({ kind: "stamp", text: "SOLD", amount: price });
  if (s.count.sold === 1) s.waiting.push("sold1");
}

/** From here on a step is worth doing. */
const LEAST: Record<Step, number> = { wash: 25, strip: 50, sand: 12, weld: 8, fill: 12, prime: 8, paint: 22, polish: 38, refit: 50 };
/** Steps that need the car in pieces. */
const INSIDE: Step[] = ["sand", "weld", "fill", "prime", "paint"];
/** What a step would still improve, 0 to 100. The garage shows the next sensible step with it. */
export function todo(car: Car, step: Step): number {
  const top = (f: (k: Car["skin"]["shell"]) => number) => Math.max(...PANELS.map((p) => f(car.skin[p])));
  switch (step) {
    case "wash": return top((k) => k.dirt);
    // Only when a step behind it is really due. Otherwise a car with a little bare metal is taken apart and put together for ever.
    case "strip": return !car.apart && INSIDE.some((x) => todo(car, x) > LEAST[x]) ? 100 : 0;
    case "sand": return top((k) => k.rust);
    case "weld": return top((k) => k.hole);
    case "fill": return Math.max(top((k) => k.dent), car.dents.length ? 30 : 0);
    case "prime": return top((k) => (k.bare > 8 && k.prime < 45 ? k.bare : 0));
    case "paint": return top((k) => (k.bare > 8 && k.prime > 0 ? Math.min(100, k.bare + LEAST.paint) : 0)) || Math.max(0, 70 - Math.min(...PANELS.filter((p) => !p.startsWith("bumper")).map((p) => car.skin[p].paint)));
    case "polish": return top((k) => (k.bare > 25 ? 0 : 92 - k.shine));
    case "refit": return car.apart ? 100 : 0;
  }
}
export function nextStep(car: Car): Step | null {
  for (const st of STEPS) if (todo(car, st) > LEAST[st]) return st;
  return null;
}

function work(s: State, a: Extract<Action, { t: "work" }>, d: Dice, news: News[]) {
  const car = carOf(s, a.car), step = a.step;
  if (!STEPS.includes(step)) no("Nobody knows that step.");
  let q = clamp(Number(a.q) || 0, 0, 1);
  if (a.by === "pia") { if (!has(s, "pia")) no("Pia does not work here yet."); q = 0.84; }
  q *= ceiling(s, step);
  if (["sand", "weld", "fill", "prime", "paint"].includes(step) && !car.apart) no("Take it apart first.");
  if (step === "strip" && car.apart) no("It is already in pieces.");
  if (step === "refit" && !car.apart) no("Nothing is off.");
  pay(s, stepCost(s, step) + (step === "paint" && a.coat?.finish === "metallic" ? 45 : 0), "Not enough money for the material.");
  const keep = 1 - q;
  for (const p of PANELS) {
    const k = car.skin[p], bumper = p.startsWith("bumper");
    if (step === "wash") k.dirt = Math.round(k.dirt * keep);
    if (step === "sand") { const off = k.rust * q; k.bare = Math.round(clamp(k.bare + off * 1.1)); k.paint = Math.round(clamp(k.paint - off * 0.3)); k.prime = off > 6 ? 0 : k.prime; k.rust = Math.round(k.rust - off); }
    if (step === "weld") { const off = k.hole * q; k.hole = Math.round(k.hole - off); if (off > 4) k.bare = Math.round(clamp(Math.max(k.bare, 35))); }
    if (step === "fill") { const off = k.dent * q; k.dent = Math.round(k.dent - off); if (off > 4) { k.bare = Math.round(clamp(Math.max(k.bare, 30))); k.prime = 0; } }
    if (step === "prime" && k.bare > 0) k.prime = Math.round(k.prime + (100 - k.prime) * q);
    if (step === "paint" && !bumper) {
      // What was skipped goes under the paint, and waits.
      const sealed = k.bare > 0 ? k.prime / 100 : 1;
      k.under = Math.round(clamp(k.under + k.rust * 0.9 + k.bare * (1 - sealed) * 0.7));
      k.rust = 0;
      k.paint = Math.round(clamp((48 + 52 * q) * (0.85 + 0.15 * sealed) - k.dirt * 0.25 - k.hole * 0.1));
      k.bare = 0; k.prime = 0;
      k.shine = Math.round(clamp(34 + q * 14));
    }
    if (step === "paint" && bumper) { k.bare = 0; k.prime = 0; k.rust = 0; }
    if (step === "polish") k.shine = Math.round(Math.max(k.shine, k.shine + (100 - k.dirt * 0.4 - k.rust * 0.2 - k.shine) * q));
  }
  s.steps[car.id] = { ...s.steps[car.id], [step]: Math.round(q * 100) };
  const how = q > 0.93 ? "Perfect work." : q > 0.8 ? "Careful work." : q > 0.6 ? "It will do." : "In a hurry.", me = a.by === "pia" ? "Pia" : s.name;
  if (step === "strip") {
    car.apart = true;
    for (const f of car.faults) {
      if (!f.known) { f.known = true; news.push({ kind: "note", text: FAULTS[f.kind].clue }); }
      if (f.kind === "envelope") { const sum = d.int(6, 24) * 25; s.money += sum; news.push({ kind: "money", text: "Money, sewn into the back seat", amount: sum }); }
      if (f.kind === "engine") { const id = d.pick(["cam-road", "carb-twin", "exhaust-sport", "dampers-sport", "wheels-five", "brakes-vented"]); s.shelf.push({ uid: `u${s.next++}`, id, c: d.int(70, 95) }); news.push({ kind: "find", text: `In the boot, in oiled paper: ${part(id).name}` }); }
    }
    car.faults = car.faults.filter((f) => f.kind !== "envelope" && f.kind !== "engine");
    const left = FINDS.filter((f) => !s.finds.includes(f.id));
    if (left.length && car.id !== "c0" && d.chance(0.6)) { const f = d.pick(left); s.finds.push(f.id); news.push({ kind: "find", text: `${f.name}. ${f.text}` }); }
  }
  if (step === "fill") { car.dents = q > 0.55 ? [] : car.dents.map((x) => ({ ...x, d: Math.round(x.d * keep) })); if (q > 0.8) car.faults = car.faults.filter((f) => f.kind !== "sill" || !f.known); }
  if (step === "weld" && q > 0.7) { const f = car.faults.find((x) => x.kind === "sill" && x.known); if (f) { car.faults = car.faults.filter((x) => x !== f); news.push({ kind: "note", text: "New sills. Real metal this time." }); } }
  if (step === "refit") car.apart = false;
  if (step === "paint" && a.coat) {
    if (!/^#[0-9a-f]{6}$/i.test(a.coat.colour) || !["gloss", "matt", "metallic"].includes(a.coat.finish)) no("That paint does not exist.");
    car.coat = { ...car.coat, colour: a.coat.colour.toLowerCase(), finish: a.coat.finish };
    write(car, { day: s.day, kind: "paint", by: me, text: `Painted ${colourName(a.coat.colour).toLowerCase()}, ${a.coat.finish}. ${how}` });
  } else if (step === "sand" || step === "weld" || step === "fill") write(car, { day: s.day, kind: "repair", by: me, text: `${{ sand: "Rust taken down to the metal", weld: "Holes welded", fill: "Dents taken out" }[step]}. ${how}` });
  spend(s, a.by === "pia" ? 2 : 1);
}

function act(s: State, a: Action, news: News[]) {
  const d = dice(s);
  switch (a.t) {
    case "name": s.name = clean(a.name, 18).replace(/[^\p{L}\p{N} .'-]/gu, "").trim() || "You"; return;
    case "heard": s.waiting = s.waiting.filter((x) => x !== a.id); if (!s.heard.includes(a.id)) s.heard.push(a.id); return;
    case "work": work(s, a, d, news); return;
    case "start": {
      const car = carOf(s, a.car), why = blockers(car);
      if (why.length) no(why[0] + ".");
      if (!car.alive) {
        car.alive = true;
        s.count.restored++;
        s.rep = clamp(s.rep + 2);
        write(car, { day: s.day, kind: "start", by: s.name, text: "Started again, after all that time." });
        news.push({ kind: "stamp", text: "IT RUNS" });
        if (car.special === "wren") s.waiting.push("wren");
      }
      return;
    }
    case "overhaul": {
      const car = carOf(s, a.car), f = car.parts[a.slot], p = part(f.id), top = has(s, "hoist") ? 96 : 82;
      if (f.c >= top - 1) no(has(s, "hoist") ? "It is as good as it gets." : "Better is only possible with an engine hoist.");
      pay(s, overhaulPrice(f.id, f.c, top));
      f.c = top;
      const crack = car.faults.find((x) => x.kind === "crack" && a.slot === "engine");
      if (crack) car.faults = car.faults.filter((x) => x !== crack);
      write(car, { day: s.day, kind: "repair", by: s.name, text: `${p.name} rebuilt on the bench.` });
      spend(s, 1);
      return;
    }
    case "buyPart": { if (!isPart(a.id)) no("Nobody sells that."); const p = part(a.id); if (!p.price) no("Nothing to buy."); if (s.shelf.length >= 40) no("The shelf is full."); pay(s, p.price); s.shelf.push({ uid: `u${s.next++}`, id: p.id, c: 100 }); return; }
    case "sellPart": { const u = need(s.shelf.find((x) => x.uid === a.uid), "That part is not on your shelf."), v = partPrice(u.id, u.c); s.shelf = s.shelf.filter((x) => x !== u); s.money += v; news.push({ kind: "money", text: part(u.id).name, amount: v }); return; }
    case "fit": {
      const car = carOf(s, a.car), u = need(s.shelf.find((x) => x.uid === a.uid), "That part is not on your shelf."), p = part(u.id), old = car.parts[p.slot];
      if (!fits(p, car.body)) no("It does not fit this car.");
      if (p.slot === "engine" && p.id !== "engine-std" && !has(s, "hoist")) no("An engine needs the hoist.");
      s.shelf = s.shelf.filter((x) => x !== u);
      if (part(old.id).price > 0) s.shelf.push({ uid: `u${s.next++}`, id: old.id, c: old.c });
      car.parts[p.slot] = { id: u.id, c: u.c };
      if (p.slot === "engine") car.faults = car.faults.filter((f) => f.kind !== "matching" && f.kind !== "crack");
      if (p.id !== STANDARD[p.slot] || p.slot === "engine") write(car, { day: s.day, kind: "repair", by: s.name, text: `${p.name} fitted.` });
      return;
    }
    case "dress": {
      const car = carOf(s, a.car), c = a.coat, hex = /^#[0-9a-f]{6}$/i;
      if (![c.stripeColour, c.rim].every((x) => hex.test(x)) || !["none", "twin", "single", "side", "band", "claw"].includes(c.stripe) || c.stickers.length > 12) no("That design does not work.");
      const changed = c.stripe !== car.coat.stripe || c.stripeColour !== car.coat.stripeColour || c.rim !== car.coat.rim || c.stickers.length !== car.coat.stickers.length || a.plate !== car.plate;
      if (changed) pay(s, 15);
      car.coat = { ...car.coat, stripe: c.stripe, stripeColour: c.stripeColour, rim: c.rim, name: c.name.slice(0, 20), stickers: c.stickers.map((k) => ({ kind: String(k.kind).slice(0, 12), colour: hex.test(k.colour) ? k.colour : "#ffffff", side: k.side === "R" ? "R" : k.side === "T" ? "T" : "L", x: clamp(k.x, -1, 1), y: clamp(k.y, -1, 1), size: clamp(k.size, 0.05, 1), turn: Number(k.turn) || 0, text: k.text === undefined ? undefined : clean(k.text, 14) })) };
      car.plate = clean(a.plate.toUpperCase(), 8) || car.plate;
      return;
    }
    case "tune": { const car = carOf(s, a.car), f = FACTORY(), t = a.setup, r = (v: number, x: number) => Math.round(clamp(Number(v) || 0, -x, x)); car.setup = { final: r(t.final, 10), height: r(t.height, 40), front: r(t.front, 10), rear: r(t.rear, 10), bias: r(t.bias, 10), tyres: r(t.tyres, 10), wing: Math.round(clamp(Number(t.wing ?? f.wing) || 0, 0, 10)) }; return; }
    case "tool": {
      const t = need(TOOLS.find((x) => x.id === a.id), "Nobody sells that.");
      if (has(s, t.id)) no("You have it already.");
      if (t.needs && !has(s, t.needs)) no(`First you need: ${TOOLS.find((x) => x.id === t.needs)!.name}.`);
      if ((t.rep ?? 0) > s.rep) no(`People must know you better first (${t.rep}).`);
      pay(s, t.price); s.tools.push(t.id); s.rep = clamp(s.rep + 1); news.push({ kind: "stamp", text: "PAID" });
      return;
    }
    case "protect": carOf(s, a.car).safe = a.on; return;
    case "show": {
      const p = need(s.people.find((x) => x.id === a.who), "They have left."), car = carOf(s, a.car);
      if (s.talk && !s.talk.over) no("One customer at a time.");
      if (car.apart) no("Nobody buys a car in pieces.");
      if (car.safe) no("This car is protected.");
      const bad = car.faults.filter((f) => f.known && !FAULTS[f.kind].good).map((f) => f.kind), like = likes(p, car);
      const t: Talk = { who: p.id, car: car.id, offer: 0, limit: 0, patience: p.patience, told: a.tell ? bad : [], hidden: a.tell ? [] : bad, mood: "calm", lines: [] };
      if (like < 0.45 || !runs(car)) { t.lines.push({ me: false, text: runs(car) ? say(REPLY.no, d) : "It does not even start." }); p.patience--; if (p.patience <= 0) { t.over = "left"; t.mood = "gone"; s.people = s.people.filter((x) => x !== p); } else t.over = "left"; s.talk = t; return; }
      if (bad.length) {
        t.lines.push({ me: true, text: a.tell ? bad.map((k) => FAULTS[k].told).join(" ") : "It drives beautifully." });
        if (a.tell) { t.lines.push({ me: false, text: say(REPLY.honest, d) }); s.count.honest++; s.rep = clamp(s.rep + 1); } else if (d.chance(p.eye)) { t.lines.push({ me: false, text: say(REPLY.caught, d) }); t.over = "left"; t.mood = "gone"; s.rep = clamp(s.rep - 5); s.people = s.people.filter((x) => x !== p); s.talk = t; news.push({ kind: "stamp", text: "CAUGHT" }); return; }
      }
      // They only know what they see and what they are told.
      const shown = { ...car, faults: car.faults.map((f) => ({ ...f, known: f.known && (FAULTS[f.kind].good || a.tell) })) };
      const value = worth(shown, s.day) * (a.tell && bad.length ? 1.06 : 1) * (1 + s.rep / 900);
      t.limit = Math.round(Math.min(p.budget * 1.04, value * clamp(like, 0.45, 1.25) ** 0.7 * d.between(1.0, 1.16)) / 10) * 10;
      t.offer = Math.round((t.limit * d.between(0.70, 0.82)) / 10) * 10;
      t.mood = like > 1 ? "keen" : "calm";
      t.lines.push({ me: false, text: say(REPLY.first, d, t.offer) });
      s.talk = t;
      return;
    }
    case "ask": {
      const t = need(s.talk, "Nobody is here."), price = Math.round(Number(a.price));
      if (t.over) no("They have made up their mind.");
      if (!(price > 0) || price > 1e7) no("That is not a price.");
      const car = carOf(s, t.car), p = need(s.people.find((x) => x.id === t.who), "They have left.");
      t.lines.push({ me: true, text: price.toLocaleString("en-GB") + "." });
      if (price <= t.limit) { finishSale(s, t, p, car, Math.max(price, 0), d, news); return; }
      const over = price / t.limit;
      t.patience -= over > 1.3 ? 2 : 1;
      t.offer = Math.round(Math.min(t.limit, t.offer + (t.limit - t.offer) * (over > 1.3 ? 0.2 : 0.55)) / 10) * 10;
      if (t.patience <= 0) { t.lines.push({ me: false, text: say(REPLY.leave, d) }); t.over = "left"; t.mood = "gone"; s.people = s.people.filter((x) => x !== p); return; }
      t.mood = over > 1.3 ? "cross" : "keen";
      t.lines.push({ me: false, text: say(over > 1.3 ? REPLY.high : REPLY.near, d, t.offer) });
      return;
    }
    case "take": { const t = need(s.talk, "Nobody is here."); if (t.over) no("They have made up their mind."); finishSale(s, t, need(s.people.find((x) => x.id === t.who), "They have left."), carOf(s, t.car), t.offer, d, news); return; }
    case "bye": s.talk = null; return;
    case "scrap": { const car = carOf(s, a.car); if (car.safe) no("This car is protected."); if (car.special) no("Not this one."); const v = yardPrice(car, s.day); sell(s, car, "The Yard", v, news); return; }
    case "yard": {
      const y = copy(need(s.yard, "The yard is empty today."));
      if (s.cars.length >= room(s)) no("There is no room in your garage.");
      const free = s.cars.length === 0 && s.money < y.price;
      if (!free) pay(s, y.price);
      y.car.paid = free ? 0 : y.price; y.car.alive = false;
      write(y.car, { day: s.day, kind: "sold", by: s.name, text: free ? "Taken from the yard for nothing. Somebody has to." : "Bought from the yard, by weight.", price: free ? 0 : y.price });
      s.cars = [...s.cars, y.car]; s.yard = null; spend(s, 1); news.push({ kind: "stamp", text: free ? "TAKE IT" : "PAID" });
      return;
    }
    case "look": {
      const at = s.lots.findIndex((x) => x.id === a.lot);
      if (at < 0) no("That lot is gone.");
      const l = (s.lots[at] = copy(s.lots[at]));
      if (!SPOTS.includes(a.spot)) no("Nothing to see there.");
      if (l.seen.length >= 5 && !l.seen.includes(a.spot)) no("Time is up. The auctioneer coughs.");
      if (!l.seen.includes(a.spot)) l.seen.push(a.spot);
      for (const f of l.car.faults) if (FAULTS[f.kind].spot === a.spot) f.known = true;
      return;
    }
    case "bid": {
      const old = need(s.lots.find((x) => x.id === a.lot), "That lot is gone."), l = copy(old), price = Math.round(a.price), top = Math.max(...l.bidders.map((b) => b.limit));
      if (s.cars.length >= room(s)) no("There is no room in your garage.");
      if (price < l.start || price <= top) no("Somebody bids more.");
      pay(s, price); l.car.paid = price; l.car.alive = l.car.alive && runs(l.car);
      write(l.car, { day: s.day, kind: "sold", by: s.name, text: "Bought at Crane & Co, after a short argument with the room.", price });
      s.cars = [...s.cars, l.car]; s.lots = s.lots.filter((x) => x !== old); spend(s, 1); news.push({ kind: "stamp", text: "YOURS" });
      return;
    }
    case "enter": {
      const e = need(eventOf(a.event), "No such race."), car = carOf(s, a.car);
      if (s.entered) no("You are already on a grid.");
      if (car.apart || !runs(car)) no("This car does not run.");
      if (s.rep < e.rep) no(`They do not know you yet. You need a name of ${e.rep}.`);
      if (gradeOf(car).score > LIMIT[e.grade]) no(`This car is too fast for class ${e.grade}.`);
      pay(s, e.fee); s.entered = { event: e.id, car: car.id };
      return;
    }
    case "race": {
      const en = need(s.entered, "You are not in a race."), e = eventOf(en.event)!, car = carOf(s, en.car), blows = hurt(car, a.harm);
      s.entered = null; s.count.races++; s.count.km += a.harm.km; spend(s, 2);
      const b = s.best[e.id] ?? { time: 0, place: 99, wins: 0, points: 0 };
      let prize = 0, words = "", place = a.place;
      if (e.kind === "drift") { const k = a.points >= e.marks![0] ? 0 : a.points >= e.marks![1] ? 1 : a.points >= e.marks![2] ? 2 : 3; if (k < 3) prize = e.prize[k as 0 | 1 | 2]; b.points = Math.max(b.points, Math.round(a.points)); place = k + 1; words = `${Math.round(a.points).toLocaleString("en-GB")} points at ${e.name}.`; } else {
        if (place >= 1 && place <= 3) prize = e.prize[(place - 1) as 0 | 1 | 2];
        words = place === 1 ? `Won ${e.name}.` : place > 90 ? `Did not finish ${e.name}.` : `Came ${["", "first", "second", "third", "fourth", "fifth", "sixth", "seventh", "eighth"][place] ?? place + "th"} at ${e.name}.`;
      }
      if (place === 1) { b.wins++; car.wins++; s.count.wins++; s.rep = clamp(s.rep + (e.grade === "D" ? 2 : 3)); } else if (place <= 3) s.rep = clamp(s.rep + 1);
      b.place = Math.min(b.place, place); if (a.time > 0 && place < 90) b.time = b.time ? Math.min(b.time, a.time) : a.time;
      s.best[e.id] = b;
      if (prize) { prize = Math.round(prize * (1 + 0.04 * clamp(a.helps, 0, 5)) * (a.touches === 0 && e.field > 1 ? 1.08 : 1) * (perk(s, "poster") ? 1.1 : 1)); s.money += prize; s.count.earned += prize; news.push({ kind: "money", text: e.name, amount: prize }); }
      if (a.touches === 0 && place < 90 && e.field > 1) s.clean++;
      write(car, { day: s.day, kind: place === 1 ? "win" : "race", by: s.name, text: words + (blows > 25 ? " Came home bent." : "") });
      if (blows > 40) write(car, { day: s.day, kind: "crash", by: s.name, text: `Hit something hard at ${e.name}.` });
      if (s.rep >= 6 && !s.heard.includes("nell") && !s.waiting.includes("nell")) s.waiting.push("nell");
      return;
    }
    case "duel": {
      const r = need(rivalOf(a.rival), "Nobody of that name."), car = carOf(s, a.car);
      if (s.rep < r.rep) no(`${r.short} does not know you yet.`);
      if (!runs(car) || car.apart) no("This car does not run.");
      if (a.stake === "car" && (car.safe || s.cars.length < 2 || car.special)) no("This car can not be bet.");
      if (a.stake === "money" && s.money < r.stake) no("You can not cover the bet.");
      const blows = hurt(car, a.harm); s.count.races++; s.count.km += a.harm.km; spend(s, 2);
      if (a.touches === 0) s.clean++;
      if (a.won) {
        s.count.wins++; car.wins++; s.rep = clamp(s.rep + 4);
        write(car, { day: s.day, kind: "win", by: s.name, text: `Beat ${r.name} and ${r.car}.` });
        if (a.stake === "car") { const id = `c${s.next++}`, prize = makeCar(new Dice(hash(s.seed, "prize", id)), id, r.body, 0.7, s.day, false); prize.coat.colour = r.colour; if (s.cars.length < room(s)) { s.cars = [...s.cars, prize]; write(prize, { day: s.day, kind: "bet", by: s.name, text: `Won from ${r.name} on the road.` }); news.push({ kind: "stamp", text: "YOURS" }); } else { const v = yardPrice(prize, s.day); s.money += v; news.push({ kind: "money", text: "No room, so they paid instead", amount: v }); } } else { s.money += r.stake; news.push({ kind: "money", text: `The bet with ${r.short}`, amount: r.stake }); }
        page(s, r.id, news);
      } else {
        write(car, { day: s.day, kind: "race", by: s.name, text: `Lost to ${r.name} by a little.${blows > 25 ? " And by a wall." : ""}` });
        if (a.stake === "car") { s.cars = s.cars.filter((c) => c !== car); write(car, { day: s.day, kind: "bet", by: r.name, text: `Lost by ${s.name} in a bet.` }); s.gone.push(car); news.push({ kind: "stamp", text: "LOST" }); } else { s.money -= r.stake; news.push({ kind: "money", text: `The bet with ${r.short}`, amount: -r.stake }); }
      }
      return;
    }
    case "want": {
      const r = need(rivalOf(a.rival), "Nobody of that name."), w = r.want;
      if (s.rep < r.rep) no(`${r.short} does not know you yet.`);
      if (s.pages.includes(r.id)) no("You have that page.");
      if (w.kind === "jobs" && s.jobsDone < w.count) no(`${s.jobsDone} of ${w.count} jobs done.`);
      if (w.kind === "clean" && s.clean < w.count) no(`${s.clean} of ${w.count} clean races.`);
      if (w.kind === "money") pay(s, w.sum);
      if (w.kind === "part") { const u = need(s.shelf.find((x) => part(x.id).slot === w.slot && x.c >= w.least && part(x.id).price > 0), "You do not have that on the shelf."); s.shelf = s.shelf.filter((x) => x !== u); }
      if (w.kind === "body") { const car = carOf(s, need(s.cars.find((c) => c.id === a.uid && c.body === w.body && !c.apart && runs(c) && bodyScore(c) > 0.55 && !c.safe), "That is not the right car.").id); if (s.cars.length < 2) no("Not your last car."); sell(s, car, `${r.name}'s sister`, Math.round((worth(car, s.day) * 0.9) / 10) * 10, news); }
      s.rep = clamp(s.rep + 3); page(s, r.id, news);
      return;
    }
    case "job": {
      const j = need(s.jobs.find((x) => x.id === a.id), "Somebody else did it.");
      s.jobs = s.jobs.filter((x) => x !== j); spend(s, 2); s.count.km += 2;
      if (a.ok) { s.money += j.pay; s.jobsDone++; s.rep = clamp(s.rep + 0.5); news.push({ kind: "money", text: j.kind === "tow" ? "Tow-truck job" : "Delivery", amount: j.pay }); } else { const v = Math.round((j.pay * 0.35) / 5) * 5; s.money += v; news.push({ kind: "money", text: "Late or bent. They paid a little.", amount: v }); }
      return;
    }
    case "drive": { const car = carOf(s, a.car), blows = hurt(car, a.harm); s.count.km += a.harm.km; if (blows > 40) write(car, { day: s.day, kind: "crash", by: s.name, text: "Came home with somebody else's paint on it." }); return; }
    case "find": {
      const h = need(HIDEOUTS.find((x) => x.id === a.spot), "Nothing is there.");
      if (s.spots.includes(h.id)) no("You have already been here.");
      if (starsOf(s) < (h.stars ?? 0)) no(`The lock wants ${h.stars} stars. You have ${starsOf(s)}.`);
      if (s.cars.length >= room(s)) no("There is no room in your garage.");
      pay(s, h.price); s.spots.push(h.id);
      const car = makeCar(d, `c${s.next++}`, h.body, h.state, s.day); if (BODIES[h.body].coat) car.coat = { ...car.coat, ...BODIES[h.body].coat }; car.paid = h.price; car.alive = false;
      write(car, { day: s.day, kind: "sold", by: s.name, text: `Found: ${h.name}. ${h.line}`, price: h.price });
      s.cars = [...s.cars, car]; news.push({ kind: "stamp", text: "FOUND" });
      return;
    }
    case "gull": {
      const g = need(GULLS.find((x) => x.id === a.id), "Nothing is there."); if (s.spots.includes(g.id)) no("You have that one.");
      s.spots.push(g.id); const n = s.spots.filter((x) => /^g\d+$/.test(x)).length; s.money += 25; news.push({ kind: "money", text: `Tin gull ${n} of ${GULLS.length}`, amount: 25 });
      if (n === GULLS.length) { s.money += 600; s.rep = clamp(s.rep + 4); news.push({ kind: "stamp", text: "ALL TWELVE" }, { kind: "money", text: "Mrs Marsh made them. She pays what she promised", amount: 600 }); }
      return;
    }
    case "feat": {
      const f = need(featOf(a.id), "Nobody measures that."), old = s.feats![f.id] ?? 0, v = Math.round(a.value * 10) / 10, had = starsFor(f, old), now = starsFor(f, v);
      if (v <= old) no("You have done better.");
      s.feats![f.id] = v;
      if (now > had) {
        let sum = 0; for (let k = had; k < now; k++) sum += STAR_PAY[k];
        const before = starsOf(s) - (now - had), box = HIDEOUTS.find((h) => h.stars)!;
        s.money += sum; s.count.earned += sum; s.rep = clamp(s.rep + 0.3 * (now - had));
        news.push({ kind: "stamp", text: "★".repeat(now) }, { kind: "money", text: `${f.name}, ${Math.round(v).toLocaleString("en-GB")} ${UNIT[f.kind]}`, amount: sum });
        if (before < box.stars! && starsOf(s) >= box.stars! && !s.spots.includes(box.id)) news.push({ kind: "find", text: `${box.stars} stars. Somebody has left a key in your letter box. The tag says: ${box.name}.` });
      }
      return;
    }
    case "chain": {
      const v = Math.round(clamp(a.points, 0, CHAIN_TOP)), was = skillsFrom(s.xp ?? 0); if (!v) no("That was nothing.");
      s.xp = (s.xp ?? 0) + v; const more = skillsFrom(s.xp) - was;
      if (perk(s, "purse")) { const sum = Math.floor(v / 150); if (sum) { s.money += sum; s.count.earned += sum; } }
      if (more > 0) news.push({ kind: "note", text: more === 1 ? "A skill point" : `${more} skill points` });
      return;
    }
    case "perk": {
      const p = need(PERKS.find((x) => x.id === a.id), "There is no such talent.");
      if (perk(s, p.id)) no("You have it already.");
      if (freePoints(s) < p.cost) no("Not enough skill points.");
      s.perks!.push(p.id); news.push({ kind: "stamp", text: "LEARNT" });
      return;
    }
    case "sleep": {
      s.entered = null; s.talk = null; s.day++; s.hour = 8; s.cars = s.cars.map(copy);
      for (const car of s.cars) for (const p of PANELS) {
        const k = car.skin[p], back = Math.min(k.under, k.under * 0.14 + (k.under > 3 ? 1 : 0));
        k.under = Math.round((k.under - back) * 10) / 10; k.rust = Math.round(clamp(k.rust + back) * 10) / 10;
        if (!has(s, "roof") && k.bare > 10 && k.prime < 50) k.rust = Math.round(clamp(k.rust + 1.5) * 10) / 10;
      }
      if (has(s, "pia")) { if (s.money >= 40) s.money -= 40; else { s.tools = s.tools.filter((x) => x !== "pia"); news.push({ kind: "note", text: "You could not pay Pia. She helps at the bakery now, and waves." }); } }
      for (const x of s.secrets.filter((q) => q.day <= s.day)) { s.rep = clamp(s.rep - 7); news.push({ kind: "note", text: `${x.name} found out about the ${x.car}: ${FAULTS[x.fault].name.toLowerCase()}. The whole pub knows.` }); }
      s.secrets = s.secrets.filter((q) => q.day > s.day);
      if (s.pages.length === RIVALS.length && !s.cars.some((c) => c.special) && !s.ending && !s.heard.includes("door") && !s.waiting.includes("door")) s.waiting.push("door");
      if (s.heard.includes("door") && !s.ending && !s.cars.some((c) => c.special)) backRoom(s);
      morning(s, d);
      return;
    }
    case "choose": {
      const car = carOf(s, need(s.cars.find((c) => c.special === "wren"), "The Wren is not ready.").id);
      if (!car.alive) no("It has to run first.");
      if (s.ending) no("That is decided.");
      s.ending = a.end; s.waiting.push(a.end);
      if (a.end === "give") { s.cars = s.cars.filter((c) => c !== car); s.rep = 100; write(car, { day: s.day, kind: "note", by: "Rafe Okoro", text: "Given. With everything that belongs to it." }); }
      if (a.end === "sell") { s.cars = s.cars.filter((c) => c !== car); s.money += 40000; news.push({ kind: "money", text: "Crane & Co", amount: 40000 }); }
      if (a.end === "finish") { s.rep = clamp(s.rep + 20); write(car, { day: s.day, kind: "win", by: s.name, text: "Finished the race of 17 November 1987." }); car.wins++; }
      return;
    }
  }
}

function page(s: State, id: string, news: News[]) {
  if (s.pages.includes(id)) return;
  s.pages.push(id);
  news.push({ kind: "find", text: `A torn page from Tobias's log book. ${s.pages.length} of ${RIVALS.length}.` });
  if (s.pages.length === RIVALS.length) s.waiting.push("door");
}
/** The car behind the locked door. There is always room for it. */
function backRoom(s: State) {
  const car = makeCar(new Dice(hash(s.seed, "wren")), `c${s.next++}`, "corrin", 0.3, s.day, false);
  Object.assign(car, { special: "wren", safe: true, plate: "WREN 1", year: 1986, km: 11780, alive: false });
  car.coat = { ...car.coat, colour: "#2f5d8a", finish: "metallic", name: "The Wren" };
  car.parts.engine = { id: "engine-std", c: 9 }; car.parts.brakes = { id: "brakes-std", c: 3 }; car.parts.springs = { id: "springs-sport", c: 40 }; car.parts.radiator.c = 4;
  for (const p of ["bonnet", "wingL", "wingR", "bumperF"] as const) car.skin[p].dent = 90;
  car.dents = [{ x: 20, y: 60, z: 212, nx: 0, nz: -1, r: 70, d: 28 }, { x: -50, y: 65, z: 205, nx: 0, nz: -1, r: 60, d: 24 }];
  car.log = [{ day: -1, year: 1986, kind: "built", by: "T. Wren", text: "Built from three cars and four winters. First car I would not sell." }, { day: -1, year: 1986, kind: "win", by: "T. Wren", text: "Beacon Hill. First place. Used the ribbon to tie up the fuel pipe." }, { day: -1, year: 1987, kind: "crash", by: "Dr M. Ferris, for T. Wren", text: "17 November, 23:40. The sea wall." }];
  s.cars = [...s.cars, car];
}
export const overhaulPrice = (id: string, c: number, top: number) => Math.max(8, Math.round(part(id).price * 0.42 * ((top - c) / 100) + 6));

function finishSale(s: State, t: Talk, p: Customer, car: Car, price: number, d: Dice, news: News[]) {
  t.over = "sold"; t.mood = "happy"; t.offer = price;
  t.lines.push({ me: false, text: say(REPLY.yes, d) });
  for (const f of t.hidden) if (d.chance(0.55)) s.secrets.push({ day: s.day + d.int(2, 5), name: p.name, fault: f, car: nameOf(car) });
  s.people = s.people.filter((x) => x !== p);
  s.rep = clamp(s.rep + 1 + (bodyScore(car) > 0.85 ? 1 : 0));
  spend(s, 1);
  sell(s, car, p.name, price, news);
}

const RUDE = /f+u+c*k|sh[i1]t|c+u+n+t|n[i1]gg|b[i1]tch|wh[o0]re|f[a4]g|r[a4]pe|n[a4]z[i1]|h[i1]tler|c[o0]ck|d[i1]ck|p[o0]rn|sl[u]t|kys|a55|arse?hole/i;
export const clean = (text: string, long: number) => { const t = String(text).replace(/[^\p{L}\p{N} .,!?'&-]/gu, "").slice(0, long); return RUDE.test(t.replace(/[^\p{L}\p{N}]/gu, "")) ? "" : t; };

/** The rule book: what one action does to a life. The same call runs in the browser and on the server. */
export function apply(state: State, action: Action): Result {
  const s = fresh(state), news: News[] = [];
  try { act(s, action, news); } catch (e) { if (e instanceof No) return { ok: false, why: e.message }; throw e; }
  s.money = Math.round(s.money);
  s.rep = Math.round(s.rep * 10) / 10;
  return { ok: true, state: s, news };
}
export type { Letter };
export { weatherAt };
