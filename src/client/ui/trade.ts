import type { Store } from "../app/store.ts";
import { sound } from "../audio/sound.ts";
import { room, STOPS, type Lot } from "../../shared/game/career.ts";
import { FAULTS, gradeOf, nameOf, SPOTS, worth, type Car, type Spot } from "../../shared/game/cars.ts";
import { EVENTS, fieldOf, LIMIT, weatherAt, type EventPlan } from "../../shared/game/events.ts";
import { BIDDERS, likes } from "../../shared/game/people.ts";
import { colourName } from "../../shared/game/make.ts";
import { FINDS, RIVALS, rivalOf, type Rival } from "../../shared/game/story.ts";
import { bodyScore, machineScore, runs } from "../../shared/game/cars.ts";
import { logPages } from "./book.ts";
import { add, h, note, pounds, sheet, stamp, type Sheet } from "./dom.ts";

const word = (v: number) => (v > 0.9 ? "like new" : v > 0.75 ? "good" : v > 0.55 ? "fair" : v > 0.35 ? "tired" : v > 0.15 ? "poor" : "ruined");
const line = (c: Car) => `${c.year}, ${colourName(c.coat.colour).toLowerCase()}, body ${word(bodyScore(c))}, engine side ${word(machineScore(c))}`;

/** People with wishes, and the talk about money. */
export function peopleSheet(store: Store): Sheet {
  let who: string | null = null, tell = true, ask = 0, buyer = "The customer";
  const s = sheet("Somebody is asking for a car", (body) => {
    const st = store.state, t = st.talk;
    if (t) {
      const c = st.cars.find((x) => x.id === t.car) ?? st.gone.find((x) => x.id === t.car), p = st.people.find((x) => x.id === t.who);
      if (!ask) ask = Math.round((t.offer * 1.25) / 10) * 10;
      add(body, h("div", { class: "row" }, h("h3", { style: "margin:0" }, `${(buyer = p?.name ?? buyer)} and the ${c ? nameOf(c) : "car"}`), c && h("span", { class: "quiet right" }, `Worth about ${pounds(worth(c, st.day))} on paper`)), h("div", { class: "stack", style: "margin:14px 0" }, t.lines.map((l) => h("p", { class: `bubble ${l.me ? "me" : ""}` }, l.text))));
      if (!t.over) {
        const field = h("input", { type: "number", value: String(ask), min: "0", step: "10", "aria-label": "Your price", style: "width:7.5em;font-weight:700", oninput: (e: Event) => { ask = Number((e.target as HTMLInputElement).value); } });
        add(body, h("p", { class: "quiet" }, `Patience: ${t.patience > 3 ? "plenty" : t.patience > 1 ? "some" : "almost gone"}. ${t.mood === "cross" ? "They look at the door." : t.mood === "keen" ? "They keep looking at the car." : ""}`), c && t.offer < worth(c, st.day) * 0.6 && h("p", { class: "bad" }, `That is far below what it is worth. This customer may simply not have the money.`), h("div", { class: "row", style: "margin-top:10px" }, h("button", { class: "enamel", onclick: () => { store.do({ t: "take" }); sound.play("coin"); s.draw(); } }, `Take ${pounds(t.offer)}`), h("div", { class: "row field", style: "display:flex" }, field, h("button", { class: "tape", onclick: () => { ask -= Math.max(10, Math.round(ask * 0.003) * 10); field.value = String(ask); } }, "−"), h("button", { class: "tape", onclick: () => { ask += Math.max(10, Math.round(ask * 0.003) * 10); field.value = String(ask); } }, "+"), h("button", { class: "enamel white", onclick: () => { const r = store.do({ t: "ask", price: ask }); sound.play(r.ok ? "paper" : "bad"); if (!r.ok) note(r.why, "bad"); ask = store.state.talk ? Math.max(store.state.talk.offer + 10, Math.round((ask * 0.95) / 10) * 10) : 0; s.draw(); } }, "Ask for it")), h("button", { class: "tape right", onclick: () => { store.do({ t: "bye" }); ask = 0; s.draw(); } }, "Not today")));
      } else { if (t.over === "sold") add(body, h("div", { class: "stamp", style: "margin:6px 0 16px" }, "Sold"), h("p", null, `${pounds(t.offer)} in your hand. The log book goes with the car.`)); add(body, h("button", { class: "enamel", style: "margin-top:12px", onclick: () => { store.do({ t: "bye" }); ask = 0; who = null; s.draw(); } }, "Next")); }
      return;
    }
    const p = st.people.find((x) => x.id === who);
    if (p) {
      const cars = st.cars.filter((c) => !c.safe && !c.apart);
      add(body, h("div", { class: "slip" }, h("p", { class: "hand", style: "font-size:1.8em" }, `“${p.wish}”`), h("p", { class: "quiet" }, `${p.name}. Has about ${pounds(p.budget)}, or says so. Here ${p.until - st.day <= 0 ? "until tonight" : `for ${p.until - st.day} more ${p.until - st.day === 1 ? "day" : "days"}`}.`)), h("h3", null, "Show them"));
      if (!cars.length) add(body, h("p", null, "Nothing you could show. A car must be in one piece and not marked as protected."));
      add(body, h("div", { class: "cards" }, cars.map((c) => { const bad = c.faults.filter((f) => f.known && !FAULTS[f.kind].good), l = likes(p, c); return h("div", { class: "slip" }, h("h4", null, nameOf(c)), h("p", null, line(c)), h("p", { class: "quiet" }, !runs(c) ? "It does not start." : l > 1 ? "This could be the one." : l > 0.75 ? "They might like it." : l > 0.45 ? "Not quite what they asked for." : "Not what they asked for at all."), h("p", null, `On paper: ${pounds(worth(c, st.day))}`), bad.length > 0 && h("label", { class: "row", style: "align-items:flex-start;flex-wrap:nowrap" }, h("input", { type: "checkbox", checked: tell, onchange: (e: Event) => { tell = (e.target as HTMLInputElement).checked; } }), h("span", null, h("b", null, "Tell them: "), bad.map((f) => FAULTS[f.kind].told).join(" "), h("span", { class: "quiet" }, " Silence may earn more today."))), h("button", { class: "enamel small", onclick: () => { const r = store.do({ t: "show", who: p.id, car: c.id, tell }); if (!r.ok) note(r.why, "bad"); sound.play(r.ok ? "door" : "bad"); s.draw(); } }, "Show it")); })), h("button", { class: "tape", style: "margin-top:16px", onclick: () => { who = null; s.draw(); } }, "Back to the notes"));
      return;
    }
    add(body, st.people.length ? h("div", { class: "cards" }, st.people.map((x) => h("button", { class: "slip", onclick: () => { who = x.id; sound.play("paper"); s.draw(); } }, h("p", { class: "hand" }, `“${x.wish}”`), h("div", null, x.name, h("span", { class: "quiet" }, ` · about ${pounds(x.budget)}`)), h("span", { class: "quiet" }, x.until - st.day <= 0 ? "Leaves tonight" : `Stays ${x.until - st.day} more ${x.until - st.day === 1 ? "day" : "days"}`)))) : h("p", { class: "hand" }, "Nobody today. Tomorrow is another day."));
  });
  return s;
}

const SPOT: Record<Spot, string> = { papers: "Read the papers", engine: "Under the bonnet", under: "Magnet on the sills", doors: "Gaps and doors", cabin: "Seat and pedals", carpet: "Lift the carpet", boot: "Open the boot", tyres: "Kick the tyres" };
/** Crane & Co: a short look, then a raised hand. */
export function auctionSheet(store: Store): Sheet {
  let lot: string | null = null; const dull: Record<string, string> = {};
  const s = sheet("Crane & Co, Auctioneers", (body) => {
    const st = store.state, l = st.lots.find((x) => x.id === lot);
    if (!l) {
      add(body, h("p", { class: "hand" }, "“Everything as seen, my friends. What you did not see is also yours.”"), h("div", { class: "cards", style: "margin-top:14px" }, st.lots.map((x, k) => h("button", { class: "slip", onclick: () => { lot = x.id; sound.play("paper"); s.draw(); } }, h("h4", null, `Lot ${k + 1}: ${nameOf(x.car)}`), h("p", null, line(x.car)), h("p", null, "Starts at ", h("span", { class: "num" }, pounds(x.start)))))));
      if (!st.lots.length) add(body, h("p", null, "Everything is sold. Come back tomorrow."));
      if (st.yard) add(body, h("h3", null, "The yard behind it"), h("div", { class: "slip" }, h("h4", null, `${nameOf(st.yard.car)}, by weight`), h("p", null, `${line(st.yard.car)}. No auction, no questions.`), h("div", { class: "row" }, h("span", { class: "num" }, st.cars.length === 0 && st.money < st.yard.price ? "You have nothing. Take it, pay me in stories." : pounds(st.yard.price)), h("button", { class: "enamel small right", onclick: () => { const r = store.do({ t: "yard" }); sound.play(r.ok ? "stamp" : "bad"); if (!r.ok) note(r.why, "bad"); else stamp("Yours", "It stands in your garage"); s.draw(); } }, "Take it"))));
      return;
    }
    const c = l.car, left = 5 - l.seen.length, seen = c.faults.filter((f) => f.known);
    add(body, h("div", { class: "cards", style: "grid-template-columns:repeat(auto-fit,minmax(min(330px,100%),1fr))" }, h("div", { class: "slip" }, h("h4", null, nameOf(c)), h("p", null, line(c)), h("p", null, `${pounds(c.km)} km on the clock. ${runs(c) ? "It starts." : "It does not start."}`), h("p", null, "By your own sums it is worth ", h("span", { class: "num" }, pounds(worth(c, st.day))), " as it stands."), h("h4", { style: "margin-top:10px" }, `A careful look: ${left > 0 ? `time for ${left} more` : "time is up"}`), h("div", { class: "row", style: "gap:7px" }, SPOTS.map((x) => h("button", { class: "tape", disabled: l.seen.includes(x) || left <= 0, onclick: () => { const r = store.do({ t: "look", lot: l.id, spot: x }); if (r.ok) { sound.play("paper"); const f = store.state.lots.find((q) => q.id === l.id)!.car.faults.find((q) => FAULTS[q.kind].spot === x); if (!f) dull[l.id] = x === "papers" ? `${c.log.length} entries. ${c.log[c.log.length - 1].text}` : x === "tyres" ? `Condition ${Math.round(c.parts.tyres.c)} of 100.` : { engine: `Oil like honey${c.parts.engine.c < 40 ? ", with something shiny in it" : ""}.`, under: "The magnet sticks. Honest metal.", doors: "The gaps are even.", cabin: "The wear fits the clock.", carpet: "Dry. A toffee, very old.", boot: "Empty. A spare wheel, flat." }[x as "engine"]; else dull[l.id] = FAULTS[f.kind].clue; } else note(r.why, "bad"); s.draw(); } }, SPOT[x]))), dull[l.id] && h("p", { class: "hand", role: "status" }, dull[l.id]), seen.map((f) => h("p", { class: FAULTS[f.kind].good ? "" : "bad" }, `${FAULTS[f.kind].good ? "+" : "−"} ${FAULTS[f.kind].name}`))), h("div", { class: "slip" }, h("h4", null, "The log book"), h("div", { style: "max-height:330px;overflow:auto" }, logPages(c)))), h("div", { class: "row", style: "margin-top:16px" }, h("button", { class: "enamel", onclick: () => { if (st.cars.length >= room(st)) { note("There is no room in your garage.", "bad"); return; } bidding(store, l, () => { lot = null; s.draw(); }); } }, "Take a seat and bid"), h("button", { class: "tape", onclick: () => { lot = null; s.draw(); } }, "Look at another one")));
  }, { kind: "wide" });
  return s;
}

/** The auction itself: hands go up, one after another, until nobody wants to pay more. */
function bidding(store: Store, l: Lot, after: () => void) {
  let price = 0, top = "", mine = false, over = "", wait = 0; const said: string[] = [], step = () => Math.max(10, Math.round((price || l.start) * 0.06 / 10) * 10), next = () => (price ? price + step() : l.start);
  const who = (id: string) => BIDDERS.find((b) => b.id === id)!;
  const say = (t: string) => { said.push(t); if (said.length > 6) said.shift(); };
  say(`“${nameOf(l.car)}. Who gives me ${pounds(l.start)}?”`);
  const others = () => l.bidders.filter((b) => b.limit >= next() && b.id !== top);
  const s = sheet("Lot: " + nameOf(l.car), (body) => {
    add(body, h("div", { class: "slip", style: "text-align:center" }, h("div", { class: "quiet" }, over ? "Sold at" : price ? (mine ? "Your bid" : `${who(top).name} bids`) : "Starts at"), h("div", { style: "font:clamp(60px,12vw,104px)/1 var(--sign)", "aria-live": "polite" }, pounds(price || l.start))), h("div", { class: "row", style: "margin:12px 0" }, l.bidders.map((b) => h("div", { class: `slip grow ${top === b.id ? "on" : ""}` }, h("b", null, who(b.id).name), h("div", { class: "quiet" }, who(b.id).tell), h("div", null, over || b.limit >= next() ? "" : "has put the hand down")))), h("div", { class: "stack hand", style: "min-height:5.2em;gap:3px;align-content:end" }, said.slice(-4).map((t) => h("div", null, t))));
    if (over) add(body, h("button", { class: "enamel", onclick: () => { s.close(); after(); } }, over === "me" ? "Take it home" : "Never mind")); else add(body, h("div", { class: "row" }, h("button", { class: "enamel", disabled: mine || store.state.money < next(), onclick: () => { price = next(); mine = true; top = ""; wait = 0; sound.play("clunk", 0.6); say(`You: ${pounds(price)}.`); s.draw(); } }, store.state.money < next() ? "Not enough money" : `Bid ${pounds(next())}`), h("button", { class: "tape", onclick: () => { over = "no"; say("You keep your hand in your pocket."); s.draw(); } }, "Let it go"), h("span", { class: "right quiet" }, `You have ${pounds(store.state.money)}`)));
  }, { locked: true, onclose: () => clearInterval(timer) });
  const timer = window.setInterval(() => {
    if (over) return; wait++;
    if (document.hidden) return;
    const o = others();
    if (wait >= (mine ? 2 : 3) && o.length && (mine || !price || Math.random() < 0.5)) { const b = o[Math.floor(Math.random() * o.length)]; price = next(); top = b.id; mine = false; wait = 0; sound.play("tape"); say(`${who(b.id).name}: ${pounds(price)}.`); s.draw(); return; }
    if (wait === 3) { say(`“${pounds(price || l.start)} once…”`); s.draw(); } else if (wait === 4) { say("“…twice…”"); s.draw(); } else if (wait === 6) {
      if (mine) { const r = store.do({ t: "bid", lot: l.id, price }); if (r.ok) { over = "me"; say("“Sold, to the garage on Quay Road.”"); sound.play("stamp"); stamp("Yours", pounds(price)); } else { over = "no"; say(r.why); } } else { over = "no"; say(price ? `“Sold to ${who(top).name}.”` : "“Nobody? A shame.”"); sound.play("stamp"); }
      s.draw();
    }
  }, 700);
}

const clock = (n: number) => `${String(n).padStart(2, "0")}:00`;
/** The notice board: what is on tonight, and what the sky will do. */
export function raceSheet(store: Store, go: (e: EventPlan, car: string) => void, duel: (r: Rival, car: string, stake: "money" | "car") => void): Sheet {
  let car = store.state.cars.find((c) => runs(c) && !c.apart)?.id ?? "", tab: "race" | "drift" | "rival" = "race", stake: "money" | "car" = "money", sure = "";
  const s = sheet("The notice board", (body) => {
    const st = store.state, c = st.cars.find((x) => x.id === car), g = c ? gradeOf(c) : null, w = weatherAt(st.day, st.hour), late = weatherAt(st.day, 21), ready = st.cars.filter((x) => runs(x) && !x.apart);
    add(body, h("div", { class: "row slip shade" }, h("div", { class: "grow" }, h("b", null, "Now, "), clock(st.hour), `: ${w.words}`, h("div", { class: "quiet" }, `Tonight: ${late.words.toLowerCase()}`)), h("label", { class: "field" }, "You take", h("select", { value: car, onchange: (e: Event) => { car = (e.target as HTMLSelectElement).value; s.draw(); } }, ready.length ? ready.map((x) => h("option", { value: x.id, selected: x.id === car }, `${nameOf(x)}, class ${gradeOf(x).letter}`)) : h("option", { value: "" }, "no car that runs")))), h("div", { class: "tabs", role: "tablist", style: "margin-top:12px" }, ([["race", "Races"], ["drift", "Drift and drag"], ["rival", "Five people"]] as const).map(([k, n]) => h("button", { role: "tab", "aria-selected": String(tab === k), onclick: () => { tab = k; sure = ""; sound.play("paper"); s.draw(); } }, n))));
    if (!ready.length) add(body, h("p", { class: "bad" }, "You need a car that is in one piece and starts."));
    if (tab !== "rival") add(body, h("div", { class: "cards" }, EVENTS.filter((e) => (e.kind === "lap") === (tab === "race")).map((e) => {
      const b = st.best[e.id], why = !g ? "No car" : st.rep < e.rep ? `Needs a good name of ${e.rep}` : g.score > LIMIT[e.grade] ? `Your car is too fast for class ${e.grade}` : st.money < e.fee ? "Not enough money for the fee" : "", wn = e.night ? late : w;
      return h("div", { class: "slip" }, h("div", { class: "row" }, h("h4", null, e.name), h("span", { class: "stamp right", style: "font-size:19px;border-width:2px;padding:3px 7px 1px" }, e.kind === "lap" ? `Class ${e.grade}` : e.kind === "drift" ? "Drift" : `Drag ${e.grade}`)), h("p", { class: "quiet" }, e.line), h("p", null, e.kind === "lap" ? `${e.laps} ${e.laps === 1 ? "lap" : "laps"} against ${e.field}: ${fieldOf(e, st.day).slice(0, 3).map((x) => x.name.split(" ")[0]).join(", ")}${e.field > 3 ? "…" : ""}` : e.kind === "drift" ? `Gold from ${pounds(e.marks![0])} points` : "One rival, 400 metres"), h("p", null, wn.words, wn.wet > 0.4 ? ". Rain tyres help." : wn.sky === "fog" ? ". You will not see far." : "."), h("p", null, "Prizes ", h("span", { class: "num" }, e.prize.filter(Boolean).map(pounds).join(" / ")), h("br"), `Fee ${e.fee}`), b && h("p", { class: "quiet" }, b.wins ? `Won ${b.wins} times. ` : "", b.time ? `Best ${b.time.toFixed(1)} s` : b.points ? `Best ${pounds(b.points)}` : ""), h("div", { class: "row" }, h("span", { class: "quiet grow" }, why), h("button", { class: "enamel small", disabled: !!why, onclick: () => { s.close(); go(e, car); } }, "Go")));
    }))); else add(body, h("p", null, "Your uncle's log book has five pages torn out. These five each kept one."), h("div", { class: "cards", style: "margin-top:12px;grid-template-columns:repeat(auto-fill,minmax(min(330px,100%),1fr))" }, RIVALS.map((r) => {
      const know = st.rep >= r.rep, got = st.pages.includes(r.id), wt = r.want, have = wt.kind === "jobs" ? `${Math.min(st.jobsDone, wt.count)} of ${wt.count}` : wt.kind === "clean" ? `${Math.min(st.clean, wt.count)} of ${wt.count}` : wt.kind === "money" ? pounds(wt.sum) : "";
      if (!know) return h("div", { class: "slip shade" }, h("h4", null, "A name you have not heard yet"), h("p", { class: "quiet" }, `They will notice you at a good name of ${r.rep}.`));
      const safe = c && (c.safe || c.special || st.cars.length < 2), key = `${r.id}${stake}`;
      return h("div", { class: "slip" }, h("div", { class: "row" }, h("h4", null, r.name), h("span", { class: "swatch right", style: `background:${r.colour};width:26px;height:26px` })), h("p", { class: "quiet" }, r.who), h("p", { class: "hand" }, `“${got ? r.thanks : r.hello}”`), got ? h("span", { class: "stamp", style: "font-size:20px;border-width:2px;justify-self:start" }, "Page found") : [h("p", null, h("b", null, "Or: "), wt.text, have && ` (${have})`), h("button", { class: "tape", onclick: () => { const uid = wt.kind === "body" ? st.cars.find((x) => x.body === wt.body && runs(x) && !x.apart && !x.safe)?.id : undefined, q = store.do({ t: "want", rival: r.id, uid }); if (q.ok) { sound.play("good"); stamp("Page found"); } else { sound.play("bad"); note(q.why, "bad"); } s.draw(); } }, "I have done that")], h("div", { class: "row" }, h("select", { "aria-label": "What you bet", onchange: (e: Event) => { stake = (e.target as HTMLSelectElement).value as "car"; sure = ""; s.draw(); } }, h("option", { value: "money", selected: stake === "money" }, `Bet ${pounds(r.stake)}`), h("option", { value: "car", selected: stake === "car", disabled: !!safe }, "Bet this car")), h("button", { class: `enamel small ${sure === key ? "red" : ""}`, disabled: !c || (stake === "money" && st.money < r.stake) || (stake === "car" && !!safe), onclick: () => { if (stake === "car" && sure !== key) { sure = key; s.draw(); return; } s.close(); duel(r, car, stake); } }, stake === "car" && sure === key ? `Really the ${c ? nameOf(c) : ""}, worth ${c ? pounds(worth(c, st.day)) : ""}?` : got ? "Race again" : "Race")));
    })));
  }, { kind: "wide" });
  return s;
}

/** Uncle Tobias's own book, page by page. */
export function uncleSheet(store: Store, choose: (e: "finish" | "give" | "sell") => void): Sheet {
  return sheet("Tobias Wren, his own log book", (body, s) => {
    const st = store.state, wren = st.cars.find((c) => c.special === "wren");
    add(body, h("p", null, `${st.pages.length} of 5 torn pages found.`), h("div", { class: "lines" }, RIVALS.map((r, k) => st.pages.includes(r.id) ? h("div", null, h("p", { class: "hand" }, r.page), h("div", { class: "quiet" }, `Kept by ${r.name}`)) : h("div", { class: "quiet" }, `Page ${k + 1}: torn out. ${st.rep >= r.rep ? `${rivalOf(r.id)!.name} has it.` : "Somebody has it."}`))), st.finds.length > 0 && h("h3", null, "Found inside cars"), h("div", { class: "cards" }, st.finds.map((id) => { const f = FINDS.find((x) => x.id === id)!; return h("div", { class: "slip" }, h("h4", null, f.name), h("p", { class: "hand" }, f.text)); })));
    if (wren?.alive && !st.ending) add(body, h("h3", null, "The Wren runs. What now?"), h("div", { class: "cards" }, ([["finish", "Finish his race", "The coast road, by night, against Silas. Then put the receipts on the bar."], ["give", "Give it to Rafe", "With the whole story, kettle on. You keep nothing but the empty place."], ["sell", "Sell it to Silas", "40,000, and nobody ever speaks about it."]] as const).map(([id, n, t]) => h("div", { class: "slip" }, h("h4", null, n), h("p", null, t), h("button", { class: "enamel small", onclick: (e: Event) => { const b = e.currentTarget as HTMLButtonElement; if (!b.dataset.sure) { b.dataset.sure = "1"; b.textContent = "This can not be undone. Sure?"; b.classList.add("red"); return; } s.close(); choose(id); } }, "Do this")))));
  });
}

export function jobSheet(store: Store, go: (id: string) => void): Sheet {
  return sheet("Driving for other people", (body, s) => add(body, h("p", null, "They give you the car, or the tow truck. Your own cars stay at home, so nothing of yours can break."), h("div", { class: "cards", style: "margin-top:12px" }, store.state.jobs.map((j) => h("div", { class: "slip" }, h("h4", null, j.kind === "tow" ? "Tow-truck job" : "Delivery"), h("p", null, `From ${STOPS[j.from].name} to ${STOPS[j.to].name}.`), h("p", { class: "hand" }, j.line), h("div", { class: "row" }, h("span", { class: "num" }, pounds(j.pay)), h("span", { class: "quiet" }, `${j.seconds} seconds`), h("button", { class: "enamel small right", onclick: () => { s.close(); go(j.id); } }, "Take the job")))), !store.state.jobs.length && h("p", { class: "hand" }, "Nothing left today. New ones come in the morning."))), {});
}
