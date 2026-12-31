import { newCareer, apply, nextStep, todo, STEPS } from "../../src/shared/game/career.ts";
import { runs, worth } from "../../src/shared/game/cars.ts";
let s = newCareer(2); const go = (a: any) => { const r = apply(s, a); if (r.ok) s = r.state; else console.log("no:", r.why); return r.ok; }; s.money = 3000;
let k = 0; for (; k < 40; k++) { const c = s.cars[0], st = nextStep(c); if (!st) break; if (k > 12) console.log(st, STEPS.map((x) => `${x}:${Math.round(todo(c, x))}`).join(" ")); go({ t: "work", car: c.id, step: st, q: 0.45, coat: { colour: "#a3271f", finish: "gloss" } }); if (s.hour > 15) go({ t: "sleep" }); }
console.log("steps", k, "money", s.money, worth(s.cars[0], s.day)); go({ t: "fit", car: "c0", uid: "u0" }); go({ t: "start", car: "c0" });
for (const p of s.people) { go({ t: "show", who: p.id, car: "c0", tell: true }); console.log(p.wish, JSON.stringify(s.talk?.lines), s.talk?.limit); go({ t: "bye" }); }
