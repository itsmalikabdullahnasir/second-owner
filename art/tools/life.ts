// node art/tools/life.ts → one ordinary life, step by step, to see where it hangs
import { newCareer, apply, nextStep, todo, STEPS } from "../../src/shared/game/career.ts";
import { runs, worth, blockers } from "../../src/shared/game/cars.ts";
let s = newCareer(1); const go = (a: any) => { const r = apply(s, a); if (r.ok) { s = r.state; if (r.news.length) console.log("  ", JSON.stringify(r.news)); } else console.log("  no:", r.why); };
console.log("start", s.money, worth(s.cars[0], 1), blockers(s.cars[0]));
for (let k = 0; k < 12; k++) { const c = s.cars[0], st = nextStep(c); console.log(st, STEPS.map((x) => `${x}:${Math.round(todo(c, x))}`).join(" "), "worth", worth(c, s.day), "money", s.money); if (!st) break; go({ t: "work", car: c.id, step: st, q: 0.8, coat: { colour: "#a3271f", finish: "gloss" } }); if (s.hour > 19) go({ t: "sleep" }); }
go({ t: "fit", car: "c0", uid: "u0" }); go({ t: "start", car: "c0" }); console.log(runs(s.cars[0]), worth(s.cars[0], s.day)); for (const p of s.people) { console.log(p.name, p.wish, p.budget); go({ t: "show", who: p.id, car: "c0", tell: true }); console.log(JSON.stringify(s.talk)); go({ t: "bye" }); }
