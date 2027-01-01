import { freePoints, perk, starsOf, HIDEOUTS, type State } from "../../shared/game/career.ts";
import { FEATS, KIND, PERKS, pointsFor, skillsFrom, starsFor, TOP_STARS, UNIT, type Feat } from "../../shared/game/feats.ts";
import type { Store } from "../app/store.ts";
import { sound } from "../audio/sound.ts";
import { add, h, sheet, type Sheet } from "./dom.ts";

export const stars = (n: number) => h("span", { class: "stars", "aria-label": `${n} of 3 stars` }, h("b", null, "★".repeat(n)), "★".repeat(3 - n));
const num = (v: number) => Math.round(v).toLocaleString("en-GB");
export const askOf = (s: State, f: Feat) => { const best = s.feats?.[f.id] ?? 0, got = starsFor(f, best); return got < 3 ? `${best ? `best ${num(best)}, ` : ""}next star at ${num(f.stars[got])} ${UNIT[f.kind]}` : `best ${num(best)} ${UNIT[f.kind]}`; };

/** Stars from the road, skill points and what they buy. */
export function featSheet(store: Store, go?: (f: Feat) => void): Sheet {
  const s = sheet("Stars and talents", (body) => {
    const st = store.state, free = freePoints(st), xp = st.xp ?? 0, n = skillsFrom(xp), have = starsOf(st), box = HIDEOUTS.find((x) => x.stars)!, got = st.spots.includes(box.id), bar = (v: number) => h("div", { class: "bar" }, h("i", { style: `width:${Math.round(Math.max(0, Math.min(1, v)) * 100)}%` }));
    add(body, h("div", { class: "cards" },
      h("div", { class: "slip" }, h("h4", null, "Stars"), h("p", null, `${have} of ${TOP_STARS}. They wait on the open road: cameras, drift bends, jumps and fast stretches.`), bar(have / TOP_STARS), h("p", { class: "quiet" }, got ? "The last container is empty. It was worth it." : have >= box.stars! ? "You have the key to the last container on the quay." : `${box.stars! - have} more, and somebody gives you the key to the last container on the quay.`)),
      h("div", { class: "slip" }, h("h4", null, "Skill points"), h("p", null, free ? `${free} to spend.` : "None to spend."), bar((xp - pointsFor(n)) / (pointsFor(n + 1) - pointsFor(n))), h("p", { class: "quiet" }, `${num(pointsFor(n + 1) - xp)} more for the next. Slide, fly, pass close, go fast, and do not hit anything: tricks in a row multiply each other.`))),
    h("h3", null, "Talents"), h("div", { class: "cards" }, PERKS.map((p) => { const own = perk(st, p.id); return h("div", { class: `slip ${own ? "shade" : ""}` }, h("div", { class: "row" }, h("h4", null, p.name), h("span", { class: "num right" }, own ? "" : `${p.cost} ${p.cost === 1 ? "point" : "points"}`)), h("p", null, p.line), own ? h("span", { class: "stamp", style: "font-size:20px;border-width:2px;justify-self:start" }, "Learnt") : h("button", { class: "enamel small", "data-key": p.id, style: "justify-self:start", disabled: free < p.cost, onclick: () => { const r = store.do({ t: "perk", id: p.id }); sound.play(r.ok ? "stamp" : "bad"); s.draw(); } }, "Learn it")); })),
    h("h3", null, "On the road"), h("table", { class: "feats" }, FEATS.map((f) => h("tr", null, h("td", null, stars(starsFor(f, st.feats?.[f.id] ?? 0))), h("td", null, h("b", null, f.name), h("br"), h("span", { class: "quiet" }, `${KIND[f.kind]}, ${askOf(st, f)}`)), go && h("td", null, h("button", { class: "tape", "data-key": f.id, onclick: () => { s.close(); go(f); } }, "Show me"))))));
  }, { kind: "wide" });
  return s;
}
