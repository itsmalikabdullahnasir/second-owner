import { BODIES, type BodyId } from "../bodies.ts";
import { PARTS, SLOTS, STANDARD, type Slot } from "../parts.ts";
import { clamp, FACTORY, newSkin, PANELS, type Car, type Coat, type Entry, type FaultKind, type Skin } from "./cars.ts";
import type { Dice } from "./random.ts";

export const COLOURS: [string, string][] = [["Signal Red", "#a3271f"], ["Harbour Blue", "#2f5d8a"], ["Bottle Green", "#1f4a3a"], ["Butter", "#d9c27a"], ["Ochre", "#c99b3f"], ["Cream", "#e6dcc2"], ["Slate", "#4b5358"], ["Gull Blue", "#86a9b8"], ["Rust Orange", "#b3541e"], ["Plum", "#5a2340"], ["Coal", "#16181a"], ["Chalk", "#e9e8e2"], ["Silver", "#b5b9bd"], ["Mint", "#9cc2a5"], ["Buoy Yellow", "#e0b021"], ["Sand", "#b59f7a"], ["Teal", "#1f6b6b"], ["Rose", "#c98a86"]];
export const colourName = (hex: string) => {
  const n = (h: string) => [1, 3, 5].map((k) => parseInt(h.slice(k, k + 2), 16));
  const a = n(hex);
  return COLOURS.reduce((best, c) => { const b = n(c[1]), d = (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2; return d < best[1] ? [c[0], d] as [string, number] : best; }, ["", 1e9] as [string, number])[0];
};
export const redness = (hex: string) => { const [r, g, b] = [1, 3, 5].map((k) => parseInt(hex.slice(k, k + 2), 16)); return { red: r > 110 && g < r * 0.55 && b < r * 0.55, bright: (r + g + b) / 3 > 125, dark: (r + g + b) / 3 < 70, blue: b > r * 1.15 && b > 70, green: g > r * 1.15 && g >= b * 0.95 }; };

const FIRST = ["Agnes", "Bram", "Clem", "Dora", "Edda", "Fitch", "Greta", "Hob", "Ines", "Jory", "Kit", "Lorne", "Mabel", "Noor", "Osric", "Petra", "Quill", "Rosa", "Sten", "Tilda", "Una", "Viggo", "Wilf", "Yusuf", "Zelda", "Amir", "Bea", "Cato"];
const LAST = ["Alder", "Brine", "Cobb", "Dray", "Eddowes", "Fenn", "Garrow", "Hale", "Ivers", "Jessop", "Keel", "Lunt", "Marsh", "Nettle", "Orme", "Pike", "Quist", "Rudd", "Salter", "Thorne", "Upton", "Vance", "Whelk", "Yarrow"];
export const person = (d: Dice) => `${d.pick(FIRST)} ${d.pick(LAST)}`;
const plate = (d: Dice) => `${d.pick(["SM", "SW", "SR", "HB", "QR"])} ${String(d.int(100, 9999)).padStart(4, "0")}`;

const LIVES: ((d: Dice) => string)[] = [
  () => "Bought new. Paid in small notes that smelled of fish.",
  () => "Wedding present. The car lasted longer.",
  (d) => `Drove to the mainland and back ${d.int(3, 30)} times. Never once complained.`,
  () => "Kept in a barn under a sail for the winter.",
  () => "Used for driving lessons. See clutch.",
  () => "Two children, one dog, no ashtray left.",
  () => "Won in a card game behind the net store.",
  () => "Carried bread every morning at five.",
  () => "Lent to a cousin. Came back with a different mirror.",
  () => "Slept in for one summer. Good summer.",
  () => "Sold because of the back seat and the baby.",
  () => "Painted by its owner, on a windy day.",
  () => "Stood on the quay in the great storm.",
  () => "Took third place in the harvest race. Trophy is in the pub.",
  () => "First car of a girl who now flies aeroplanes.",
  () => "Driven only on Sundays, so they say.",
];
const REPAIRS = ["New clutch", "New exhaust", "Brakes done all round", "Water pump, and a new hose", "Two new tyres, two later", "Left door replaced", "Battery", "Welding under the driver's feet", "Gearbox taken out and put back, better", "New timing belt, just in time"];
const CRASHES = ["Slid into the harbour wall. Slowly.", "Met a cow on the farm road. Cow fine.", "Reversed into a bollard. Bollard fine.", "Went through a hedge near the airfield.", "Hit from behind at the ferry."];

export const LIFE_START = { minnow: 1984, corrin: 1967, drover: 1978, kestrel: 1988 } as const;
export const NOW = 1994;

/** Makes a car with a past. `state` 0 is a wreck, 1 as good as new. */
export function makeCar(d: Dice, id: string, body: BodyId, state: number, day = 0, faults = true): Car {
  const sheet = BODIES[body], year = d.int(sheet.years[0], Math.min(sheet.years[1], NOW - 2)), age = NOW - year;
  const [, colour] = d.pick(COLOURS), bad = 1 - state;
  const coat: Coat = { colour, finish: colour === "#b5b9bd" || d.chance(0.2) ? "metallic" : "gloss", stripe: "none", stripeColour: "#e6dcc2", rim: "#b4b8bb", stickers: [], name: "" };
  const skin = Object.fromEntries(PANELS.map((p) => {
    const r = (a: number, b: number) => clamp(d.between(a, b) * bad), s: Skin = newSkin();
    s.dirt = Math.round(clamp(r(35, 110) + (state < 0.5 ? 15 : 0)));
    s.rust = Math.round(p.startsWith("bumper") ? r(0, 40) : r(10, 95));
    s.hole = Math.round(s.rust > 52 && d.chance(0.45) ? r(25, 80) : 0);
    s.dent = Math.round(d.chance(0.35 + bad * 0.3) ? r(10, 90) : 0);
    s.paint = Math.round(clamp(100 - r(15, 70)));
    s.shine = Math.round(clamp(96 - r(40, 110)));
    s.under = Math.round(r(0, 25));
    return [p, s];
  })) as Car["skin"];
  const parts = Object.fromEntries(SLOTS.map((slot) => {
    let id2 = STANDARD[slot];
    if (state > 0.3 && d.chance(0.05)) { const other = PARTS.filter((p) => p.slot === slot && p.price < sheet.value * 0.22 && (!p.fits || p.fits.includes(body))); if (other.length) id2 = d.pick(other).id; }
    if (slot === "tyres" && state < 0.5) id2 = "tyres-old";
    return [slot, { id: id2, c: Math.round(clamp(100 - bad * d.between(20, 108), 3)) }];
  })) as Car["parts"];
  // A wreck has at least one reason for being one.
  if (state < 0.4) { const slot: Slot = d.pick(["battery", "engine", "carb", "gearbox"] as const); parts[slot].c = d.int(3, 9); parts.battery.c = Math.min(parts.battery.c, d.int(2, 30)); }
  const log: Entry[] = [{ day: -1, year, kind: "built", by: sheet.maker, text: `Left the works in ${d.pick(["spring", "summer", "autumn", "a wet winter"])}, ${colourName(colour).toLowerCase()}.` }];
  const owners = Math.max(1, Math.min(5, Math.round(d.between(0.6, 1 + age / 6)))), lives = d.shuffle(LIVES);
  let at = year;
  for (let k = 0; k < owners; k++) {
    const name = person(d);
    log.push({ day: -1, year: at, kind: "sold", by: name, text: lives[k % lives.length](d), price: Math.round((sheet.value * d.between(0.25, 0.9) * (1 - (at - year) / (age * 1.6 + 1))) / 10) * 10 });
    if (d.chance(0.55)) log.push({ day: -1, year: Math.min(NOW, at + d.int(0, 2)), kind: "repair", by: d.chance(0.35) ? "T. Wren" : name, text: `${d.pick(REPAIRS)}.` });
    if (d.chance(0.22)) log.push({ day: -1, year: Math.min(NOW, at + d.int(0, 3)), kind: "crash", by: name, text: d.pick(CRASHES) });
    at = Math.min(NOW - 1, at + Math.max(1, Math.round((age / owners) * d.between(0.6, 1.2))));
  }
  log.sort((a, b) => (a.year ?? 0) - (b.year ?? 0));
  const list: Car["faults"] = [];
  if (faults) {
    const bads: FaultKind[] = ["bent", "clock", "flood", "crack", "sill"], goods: FaultKind[] = ["matching", "envelope", "engine", "racer"];
    if (d.chance(0.42)) list.push({ kind: d.pick(bads), known: false });
    if (d.chance(0.12)) { const k = d.pick(bads); if (!list.some((f) => f.kind === k)) list.push({ kind: k, known: false }); }
    if (d.chance(0.26)) list.push({ kind: d.pick(goods), known: false });
  }
  const km = Math.round(age * d.between(5000, 14000) * (list.some((f) => f.kind === "clock") ? 0.35 : 1));
  void day;
  return { id, body, year, plate: plate(d), coat, skin, parts, setup: FACTORY(), dents: [], km, log, faults: list, apart: false, alive: state >= 0.4, safe: false, wins: 0, paid: 0 };
}
