import { fits, PARTS, worksPart, type Slot } from "../parts.ts";
import { gradeOf, lookOf, specOf, type Car } from "./cars.ts";
import { LIMIT, type Letter, type Opponent } from "./events.ts";
import { makeCar } from "./make.ts";
import { Dice, hash } from "./random.ts";

/** Builds the car of somebody on the grid out of the same parts that the player buys. Nobody has secret help. */
export function rivalCar(o: Pick<Opponent, "name" | "body" | "tune" | "colour">, grade: Letter, day = 1, tyres = ""): Car {
  const d = new Dice(hash("rival", o.name, o.body)), car = makeCar(d, `r-${o.name}`, o.body, 0.97, day, false);
  car.faults = []; car.dents = []; car.alive = true; car.coat = { ...car.coat, colour: o.colour, finish: d.chance(0.3) ? "metallic" : "gloss", stripe: d.pick(["none", "none", "twin", "side", "band"] as const), stripeColour: d.pick(["#f4ecd8", "#16181a", "#c99b3f"]), stickers: [] };
  for (const k of Object.values(car.skin)) Object.assign(k, { dirt: d.int(0, 25), rust: 0, hole: 0, dent: 0, bare: 0, prime: 0, paint: 100, shine: 80, under: 0 });
  for (const f of Object.values(car.parts)) f.c = 92;
  const slots: Slot[] = ["tyres", "engine", "exhaust", "brakes", "springs", "dampers", "camshaft", "carb", "bars", "gearbox", "turbo", "spoiler", "head", "flywheel", "diff", "seats", "bonnet"];
  let tune = o.tune;
  for (let round = 0; round < 8; round++) {
    slots.forEach((slot, k) => {
      const list = PARTS.filter((p) => p.slot === slot && fits(p, car.body)).filter((p) => !["tyres-old", "tyres-rain", "tyres-gravel", "tyres-drift"].includes(p.id)).sort((a, b) => a.price - b.price), at = Math.max(0, Math.min(list.length - 1, Math.round((tune - k * 0.025) * (list.length - 1))));
      car.parts[slot] = { id: tune > 0.02 && at > 0 ? list[at].id : worksPart(slot, car.body), c: 92 };
    });
    if (tyres) car.parts.tyres = { id: tyres, c: 92 };
    if (gradeOf(car).score <= LIMIT[grade]) break;
    tune *= 0.7;
  }
  return car;
}
export const rideOf = (car: Car) => ({ spec: specOf(car), look: lookOf(car) });
