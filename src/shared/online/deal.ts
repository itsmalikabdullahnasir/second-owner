import { part } from "../parts.ts";
import { apply, clean, hurt, room, write, type Harmed, type Spare, type State } from "../game/career.ts";
import { nameOf, worth, type Car } from "../game/cars.ts";
import { copy } from "../game/copy.ts";
import { hash } from "../game/random.ts";

/** What one person puts on the table. */
export interface Offer { money: number; cars: string[]; parts: string[] }
/** The same, taken out of a garage and waiting for an end. */
export interface Pot { money: number; cars: Car[]; parts: Spare[] }
export const NOTHING = (): Offer => ({ money: 0, cars: [], parts: [] });
export const empty = (o: Offer) => !o.money && !o.cars.length && !o.parts.length;

/** A short sum of a life or a car: two sides with the same sum are talking about the same thing. */
export const sumOf = (v: unknown) => hash(JSON.stringify(v));

export function checkOffer(s: State, o: Offer, bet = false): string | null {
  if (!Number.isSafeInteger(o.money) || o.money < 0) return "That is not a sum of money.";
  if (o.money > s.money) return `${s.name} does not have that much money.`;
  if (new Set(o.cars).size !== o.cars.length || new Set(o.parts).size !== o.parts.length) return "Nothing can be offered twice.";
  for (const id of o.cars) {
    const c = s.cars.find((x) => x.id === id);
    if (!c) return `${s.name} does not have that car any more.`;
    if (c.safe) return `${nameOf(c)} is protected.`;
    if (c.special) return `${nameOf(c)} stays in the family.`;
    if (s.entered?.car === id) return `${nameOf(c)} is in a race.`;
  }
  for (const id of o.parts) if (!s.shelf.some((x) => x.uid === id)) return `${s.name} does not have that part any more.`;
  if (bet && o.cars.length && s.cars.length - o.cars.length < 1) return "The last car can not be bet.";
  if (o.cars.length > 4 || o.parts.length > 12) return "That is too much for one table.";
  return null;
}

/** Takes things out of a garage. */
export function take(state: State, o: Offer, bet = false): { state: State; pot: Pot } | string {
  const why = checkOffer(state, o, bet); if (why) return why;
  const pot: Pot = { money: o.money, cars: state.cars.filter((c) => o.cars.includes(c.id)).map(copy), parts: state.shelf.filter((p) => o.parts.includes(p.uid)).map(copy) };
  return { pot, state: { ...state, money: state.money - o.money, cars: state.cars.filter((c) => !o.cars.includes(c.id)), shelf: state.shelf.filter((p) => !o.parts.includes(p.uid)), talk: state.talk && o.cars.includes(state.talk.car) ? null : state.talk } };
}
/** Puts things into a garage. They get new numbers there, and every car a new line in its book. */
export function give(state: State, pot: Pot, line: ((c: Car) => { kind: "trade" | "bet" | "sold"; text: string; price?: number }) | null): State {
  const s: State = { ...state, cars: [...state.cars], shelf: [...state.shelf], money: state.money + pot.money };
  for (const car of pot.cars) { const c = copy(car); if (line) { c.id = `c${s.next++}`; c.safe = false; const l = line(c); c.paid = l.price ?? worth(c, s.day); write(c, { day: s.day, by: s.name, ...l }); } s.cars.push(c); }
  for (const p of pot.parts) s.shelf.push(line ? { ...p, uid: `u${s.next++}` } : { ...p });
  return s;
}

/** Both hands at once, or nothing at all. */
export function swap(a: State, b: State, oa: Offer, ob: Offer): { a: State; b: State } | string {
  if (empty(oa) && empty(ob)) return "There is nothing on the table.";
  const x = take(a, oa); if (typeof x === "string") return x;
  const y = take(b, ob); if (typeof y === "string") return y;
  if (ob.cars.length && x.state.cars.length + ob.cars.length > room(a)) return `${a.name} has no room for that.`;
  if (oa.cars.length && y.state.cars.length + oa.cars.length > room(b)) return `${b.name} has no room for that.`;
  if (x.state.shelf.length + ob.parts.length > 60 || y.state.shelf.length + oa.parts.length > 60) return "The shelf is full.";
  const words = (from: string, mine: Offer, his: Offer) => (c: Car) => { const sale = his.cars.length === 1 && !his.parts.length && !his.money && mine.money > 0 && !mine.cars.length && !mine.parts.length; void c; return sale ? { kind: "sold" as const, text: `Bought from ${from}, a friend.`, price: mine.money } : { kind: "trade" as const, text: mine.cars.length || mine.parts.length || mine.money ? `Traded with ${from}, a friend.` : `A present from ${from}.` }; };
  return { a: give(x.state, y.pot, words(b.name, oa, ob)), b: give(y.state, x.pot, words(a.name, ob, oa)) };
}

/** What a bet looks like for the log book of a car that changes hands. */
export const wonLine = (from: string) => () => ({ kind: "bet" as const, text: `Won from ${from} in a race between friends.` });
export function bruise(c: Car, h: Harmed | undefined) { if (h) hurt(c, h); return c; }

/** Only what has been seen may be told: hidden faults leave the server as a question mark. */
export function shown(c: Car): Car & { dark: boolean } { const d = copy(c) as Car & { dark: boolean }; d.dark = d.faults.some((f) => !f.known); d.faults = d.faults.filter((f) => f.known); return d; }
export const partName = (p: Spare) => `${part(p.id).name}, ${Math.round(p.c)} of 100`;
export { apply, clean };
