import "../ui/style.css";
import * as THREE from "three";
import { Pace, QUALITY, Stage, type Level } from "../stage.ts";
import { sound } from "../audio/sound.ts";
import { Garage } from "../garage/garage.ts";
import { ignite, Work } from "../garage/work.ts";
import { BAYS } from "../garage/hall.ts";
import { Store, type Settings } from "./store.ts";
import { carBook, dayOf, logPages, shopSheet } from "../ui/book.ts";
import { auctionSheet, jobSheet, peopleSheet, raceSheet, uncleSheet } from "../ui/trade.ts";
import { settingsSheet } from "../ui/settings.ts";
import { $, closeAll, sheet, h, note, padMenus, pounds, sheetOpen, stamp } from "../ui/dom.ts";
import { icon } from "../ui/icons.ts";
import { featSheet } from "../ui/feats.ts";
import { apply, ceiling, freePoints, has, HIDEOUTS, nextStep, room, STEP_NAMES, stepCost, STEPS, todo, type News, type Step } from "../../shared/game/career.ts";
import { colourName, COLOURS } from "../../shared/game/make.ts";
import { blockers, nameOf, type Coat } from "../../shared/game/cars.ts";
import { eventOf, weatherAt } from "../../shared/game/events.ts";
import { TALKS, type Rival } from "../../shared/game/story.ts";
import { part } from "../../shared/parts.ts";
import { setCoat } from "../paint.ts";
import { drawDecals } from "../garage/skin.ts";
import type { Trip } from "./road.ts";
import { Line } from "../net/line.ts";
import { Post } from "../net/post.ts";
import type { Letters } from "../ui/friends.ts";
import type { Car } from "../../shared/game/cars.ts";

const store = new Store(), post = new Post(store), line = new Line(post), ui = $("#ui"), bar = $("#bar"), what = $("#what");
const load = (v: number, text: string) => { bar.style.width = `${v * 100}%`; what.textContent = text; };
document.documentElement.dataset.calm = store.settings.calm ? "1" : "0";

/** Without a wish from the player the machine decides: a phone starts low, a weak graphics chip in the middle. */
function guess(): Level {
  const s = store.settings.quality; if (s !== "auto") return s;
  const kept = localStorage.getItem("second-owner/pace") as Level | null; if (kept) return kept;
  if (matchMedia("(pointer: coarse)").matches || innerWidth < 700) return "low";
  const c = document.createElement("canvas").getContext("webgl2"), e = c?.getExtension("WEBGL_debug_renderer_info"), n = String(e ? c!.getParameter(e.UNMASKED_RENDERER_WEBGL) : "");
  return /RTX|Radeon RX|GTX 1[06]|Apple M/i.test(n) ? "high" : "medium";
}
let stage: Stage, garage: Garage, pace: Pace, trip: Trip | null = null, where: "title" | "garage" | "work" | "road" = "title", work: Work | null = null;

for (const g of ["all", "engine", "world", "tools", "music", "ui"] as const) sound.volume(g, store.settings[g]);
sound.listen();

async function begin() {
  // Whoever closes the page on the grid has left the race.
  if (store.state.entered) store.do({ t: "race", place: 99, time: 0, points: 0, touches: 0, helps: 0, harm: { dents: [], km: 0 } });
  const duel = localStorage.getItem("second-owner/duel"); localStorage.removeItem("second-owner/duel");
  if (duel) try { const d = JSON.parse(duel); store.do({ t: "duel", rival: d.rival, car: d.car, stake: d.stake, won: false, time: 0, touches: 1, harm: { dents: [], km: 0 } }); } catch { /* unreadable: forget it */ }
  load(0.1, "Looking for the key");
  try { stage = new Stage($<HTMLCanvasElement>("canvas#view") as unknown as HTMLCanvasElement, { ...QUALITY[guess()] }); }
  catch { what.textContent = "This browser can not show 3D pictures (WebGL2). Try a newer browser, or switch on graphics acceleration in its settings."; return; }
  pace = new Pace(stage, () => store.settings.quality === "auto");
  garage = new Garage(stage);
  load(0.3, "Sweeping the floor");
  await garage.load(store.state);
  load(1, "There it is");
  garage.onTap = tap; pins(); addEventListener("resize", () => { stage.resize(); });
  let last = performance.now(), frames = 0;
  const loop = (now: number) => {
    requestAnimationFrame(loop); tunes();
    const ms = Math.max(0, now - last); last = now;
    if (where === "road" && trip) { pace.tick(ms); trip.frame(ms / 1000); if (sheetOpen()) padMenus(); return; }
    if (document.hidden) return;
    if (carrying && where === "work" && !work && ++still % 6) return; // The road is loading: leave it the time.
    pace.tick(ms); garage.live = !sheetOpen(); work?.frame(Math.min(0.05, ms / 1000)); garage.frame(ms / 1000); padMenus();
    if (++frames === 3) { $("#view").classList.add("on"); $("#load").remove(); document.title = "Second Owner"; Object.assign(window, { ready: performance.now() }); setTimeout(island, 1500); }
  };
  requestAnimationFrame(loop);
  Object.assign(window, { game: { store, post, line, garage, stage, sound, pace, get trip() { return trip; }, get work() { return work; }, get where() { return where; } } });
  title();
}

/** Calm at home, easy on the road, pushing in a race, and one layer more on the last lap. */
function tunes() { const m = !store.settings.radio || where === "title" ? "off" : where !== "road" ? (trip || carrying ? "off" : "garage") : trip?.racing ? (trip.lastLap ? "last" : "race") : "drive"; if (m !== tuned) { tuned = m; sound.radio(m); } }
let tuned = "", carrying = false, still = 0;
/** The island is built in the background as soon as the first picture stands, so that "Drive now" opens the gate quickly. */
const island = () => void import("./road.ts").then((m) => m.prepare(stage)).catch(() => undefined);
// ---- first page ----
const invited = () => !!new URLSearchParams(location.search).get("room") || !!Line.last();
function title() {
  where = "title"; garage.tagsOn = false; const wide = innerWidth > innerHeight * 1.2, c = garage.mainAt;
  // On a wide screen the name board hangs on the left and the car stands beside it.
  garage.around(wide ? 4.5 : 3.9, 0.62, 0.95, wide ? new THREE.Vector3(c.x - 1.35 * Math.cos(0.62), 0.62, c.z + 1.35 * Math.sin(0.62)) : undefined, 2.2, 6);
  const known = !store.fresh || store.n > 0;
  const go = () => { t.remove(); sound.play("door"); enter(); if (!known) garage.walkTo([4.6, 1.68, 5.0], [1.2, 0.8, -0.6], 1.6); };
  const t = h("div", { class: "title" }, h("div", { class: "nameboard" }, h("h1", null, "Second", h("br"), "Owner"), h("p", null, known ? `${dayOf(store.state.day)}. The kettle is still warm.` : "Your uncle left you a garage, a wreck, and a log book with five pages missing."), h("div", { class: "row" }, h("button", { class: "enamel", style: "font-size:32px;padding:16px 28px 14px", onclick: go }, known ? "Open the garage" : "Take the key"), store.state.cars[0] && canGo(store.state.cars[0]) && !invited() ? h("button", { class: "enamel red", style: "font-size:32px;padding:16px 28px 14px", onclick: () => { t.remove(); sound.play("door"); enter(); freeDrive(); } }, "Drive now") : null, h("button", { class: "tape", onclick: () => settings() }, "Settings"))));
  ui.append(t); t.querySelector("button")!.focus({ preventScroll: true });
}

// ---- the garage ----
let top: HTMLElement | null = null, drawer: HTMLElement | null = null, goal: HTMLElement | null = null;
function enter() {
  where = "garage"; garage.tagsOn = true; garage.home(); frameUi(); sound.inside(0.22); if (invited()) void letters(); else talks();
}

// ---- friends ----
let mail: Letters | null = null, visiting = "", starting = 0;
/** The sheet for friends is fetched when somebody wants to write a letter. */
async function letters() {
  if (!mail) {
    const { Letters } = await import("../ui/friends.ts"); mail ??= new Letters(store, post, line, { visit: (who) => line.say({ t: "card", who }), drive: (car) => void out({ kind: "free", car }) });
    mail.onnews = (t, open) => { if (where === "road") trip?.hud.call(t, open ? "Go home to answer" : "", 3); else if (open && where === "garage" && !sheetOpen()) { stepHome(); void letters(); } else if (!open || !mail?.sheet) note(t); };
    mail.onstart = (no) => { starting = no; go(); };
    line.on((m) => { if (m.t === "card") void visit(m.name, m.cars, m.tools); if (m.t === "view" || m.t === "full") drawer?.querySelector("[data-tool=friends]")?.classList.toggle("now", !!line.view); });
  }
  closeAll(); mail.open();
}
/** The room has begun a race: leave everything and go. */
function go() {
  if (!starting) return; const c = line.view?.race, me = c?.runners.find((x) => x.id === line.view!.me); if (!c || c.no !== starting || !me || me.time || me.out || (c.phase !== "load" && c.phase !== "go")) { starting = 0; return; }
  const plan = { kind: "room" as const, no: starting }; if (where === "garage" && !carrying) { starting = 0; stepHome(); void out(plan); } else if (where === "road" && trip?.plan.kind === "free") { starting = 0; trip.jump(plan); } else if (where !== "road" || trip?.plan.kind !== "room") { if (where === "work" && work) note("The race begins. Put the tool down.", "bad"); setTimeout(go, 1200); }
}
async function visit(name: string, cars: Car[], tools: string[]) {
  if (where !== "garage") return; hushTalk(); visiting = name; near = false; garage.tagsOn = false; garage.active = cars[0]?.id ?? ""; stage.grade.uniforms.fade.value = 0.02; sound.play("door"); garage.home(); frameUi(); await garage.sync({ ...store.state, cars, tools }); frameUi(); note(cars.length ? `${name}'s garage. Look, but do not touch.` : `${name}'s garage is empty.`, "hand", 6000);
}
function stepHome() { if (!visiting) return; visiting = ""; garage.tagsOn = true; garage.active = ""; stage.grade.uniforms.fade.value = 0.02; garage.home(); void garage.sync(store.state).then(frameUi); frameUi(); }

function frameUi() {
  const plain = (x: Element | null) => x?.textContent?.replace(/\d+/g, "") ?? "", at = document.activeElement, was = at && (drawer?.contains(at) || top?.contains(at) || goal?.contains(at)) ? plain(at) : "";
  if (was) queueMicrotask(() => { if (document.activeElement === document.body) [...document.querySelectorAll<HTMLElement>("#ui button:not(.veil *)")].find((x) => plain(x) === was)?.focus({ preventScroll: true }); });
  top?.remove(); drawer?.remove(); goal?.remove(); top = drawer = goal = null;
  if (where !== "garage" || rushing) return;
  const s = store.state, w = weatherAt(s.day, s.hour), car = store.car(garage.active);
  top = h("div", { class: "top" }, h("div", { class: "docket" }, dayOf(s.day), h("br"), `${String(s.hour).padStart(2, "0")}:00 · ${w.words}`), h("div", { class: "docket", id: "purse" }, "Purse", h("b", null, pounds(s.money))), h("span", { class: "grow" }), h("button", { class: "icon", "aria-label": "Radio", title: "Radio", onclick: () => { store.keep({ radio: !store.settings.radio }); set("radio"); note(store.settings.radio ? "Radio on." : "Radio off."); } }, icon("radio")), h("button", { class: "icon", "aria-label": "Settings", title: "Settings", onclick: () => settings() }, icon("gear")));
  const b = (id: string, name: string, go: () => void, o: { on?: boolean; done?: boolean; n?: number; off?: boolean } = {}) => h("button", { "data-tool": id, class: `tool ${o.on ? "now" : ""} ${o.done ? "done" : ""}`, onclick: go, disabled: o.off }, icon(id), name, o.n ? h("span", { class: "new" }, String(o.n)) : null);
  if (near && car) {
    const nx = nextStep(car);
    drawer = h("nav", { class: "drawer", "aria-label": "Tools" }, b("back", "Step back", () => stepBack()), STEPS.map((x) => { const left = todo(car, x), off = left < 3 || (["sand", "weld", "fill", "prime", "paint"].includes(x) && !car.apart && x !== nx); return b(x, STEP_NAMES[x], () => startWork(x), { on: x === nx, off: off && x !== nx && !(x === "paint" && car.apart) }); }), b("key", car.alive ? "Start it" : "The key", () => void turnKey(), { on: !nx && !car.alive, off: car.apart }), b("book", "Log book", () => book("work")));
  } else {
    const busy = s.people.length;
    drawer = h("nav", { class: "drawer", "aria-label": "Garage" }, b("hammer", "Work", () => { if (car) approach(); else note("No car. The auction house and the yard have some."); }, { on: !!car && !!nextStep(car) }), b("book", "Log book", () => book("work"), { off: !car }), b("phone", "Customers", () => people(), { n: busy }), b("flag", "Races", () => races()), b("road", "Drive out", () => freeDrive()), b("star", "Stars", () => { sound.play("paper"); featSheet(store); }, { n: freePoints(s) || undefined }), b("truck", "Jobs", () => jobs()), b("shop", "Auction", () => auctions()), b("gear", "Business", () => shopSheet(store)), b("friends", "Letters", () => void letters(), { on: !!line.view }), b("bed", "Sleep", () => sleep()));
  }
  if (visiting) { drawer = h("nav", { class: "drawer", "aria-label": "A friend's garage" }, b("back", "Go home", () => { stepHome(); void letters(); }), garage.state.cars.map((c) => b("book", nameOf(c), () => { sound.play("paper"); void garage.choose(c.id); garage.around(4.4, 0.8, 1.5); sheet(nameOf(c), (x) => { x.append(logPages(c)); }); }))); drawer.querySelectorAll<HTMLElement>(".tool").forEach((x) => { x.style.width = "auto"; x.style.paddingInline = "14px"; }); ui.append(top, drawer); return; }
  const g = aim();
  if (g) { goal = h("div", { class: "goal" }, h("p", null, g[0]), h("small", null, g[1]), g[2] && h("div", { class: "row", style: "margin-top:9px;gap:9px" }, h("button", { class: "enamel small", onclick: g[2][1] }, g[2][0]), g[3]?.map(([name, go]) => h("button", { class: "tape", onclick: go }, name)))); ui.append(goal); }
  ui.append(top, drawer);
}

/** One line that says what makes sense now. Nobody has to read a manual. */
type Way = [string, () => void];
function aim(): [string, string, Way?, Way[]?] | null {
  const s = store.state, c = store.car(garage.active);
  if (!c) return s.money < 200 ? ["Take the wreck from the yard.", "If you have nothing, it is free.", ["To the yard", auctions]] : ["You need a car. Any car.", "The auction house has four today.", ["To the auction", auctions]];
  const nx = nextStep(c), why = blockers(c).filter((x) => !x.startsWith("Its parts"));
  if (nx && c.apart === false && nx !== "wash" && nx !== "strip" && nx !== "polish") return [`Next: ${STEP_NAMES[nx].toLowerCase()}.`, "Open the work drawer.", ["Do it all fast", allSheet]];
  if (nx) return [{ wash: "Wash it first. Then you can see what you have.", strip: "Take it apart, so you can reach the bad places.", sand: "Sand the rust away.", weld: "There are holes. Weld them.", fill: "Knock the dents out.", prime: "Prime the bare metal.", paint: "Now paint. Any colour you like.", polish: "Polish it until it shines.", refit: "Put it back together." }[nx], near ? "It is the bright tool in the drawer." : "Touch the car to walk up to it.", [STEP_NAMES[nx], () => void startWork(nx)], [["Do it all fast", allSheet], ...(s.count.km < 1 && canGo(c) ? [["Drive it now", () => freeDrive()] as Way] : [])]];
  if (why.length) { const b = cell(c); return b ? [`${why[0]}.`, "Your uncle left a good one on the shelf.", ["Fit the battery", () => { if (act({ t: "fit", car: c.id, uid: b.uid })) sound.play("bolt"); }]] : [`${why[0]}.`, "New parts, or a rebuild of the old one.", ["To the parts", () => book("parts")]]; }
  if (!c.alive) return ["Everything is in place.", "The moment you worked for.", ["Turn the key", () => void turnKey()]];
  if (s.count.km < 1) return ["Drive it. You have earned it.", "The gate is open.", ["Drive out", () => freeDrive()]];
  if (s.count.sold === 0 && s.people.length) return ["Somebody is asking for a car.", "Sell this one, or keep it and race it.", ["Listen to them", () => people()]];
  if (s.count.races === 0) return ["Your first race.", "Class D. Nobody there is fast.", ["To the races", () => races()]];
  if (s.cars.length < room(s) && s.money >= 400 && s.cars.length < 2) return ["There is room for a second car.", "Four wrecks are waiting at the auction house.", ["To the auction", auctions]];
  return null;
}

let near = false;
function approach() { near = true; garage.around(3.5, 0.85, 1.4); garage.tagsOn = false; frameUi(); }
function stepBack() { near = false; garage.tagsOn = true; garage.home(); frameUi(); }
function tap(x: number, y: number) {
  if (where !== "garage" || visiting) return;
  for (const s of garage.cars.values()) if (garage.hit(x, y, [s.model.root])) { if (s.id !== garage.active) { void garage.choose(s.id).then(frameUi); return; } if (!near) approach(); return; }
  if (near) return;
  // A step across the floor.
  const c = garage.camera, r = new THREE.Raycaster(), box = stage.renderer.domElement; r.setFromCamera(new THREE.Vector2((x / box.clientWidth) * 2 - 1, 1 - (y / box.clientHeight) * 2), c);
  const p = r.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), new THREE.Vector3());
  if (p && p.x > -11.2 && p.x < 11.2 && p.z > -4.8 && p.z < 5.4 && p.distanceTo(garage.eye) < 9) { const d = p.clone().sub(garage.eye).setY(0).normalize(); for (const s of garage.cars.values()) { const q = s.model.root.position; if (Math.abs(p.x - q.x) < 1.3 && Math.abs(p.z - q.z) < 2.4) return; } garage.walkTo([p.x, 1.65, p.z], [p.x + d.x * 4, 1.05, p.z + d.z * 4]); }
}

function pins() {
  const at = (x: number, y: number, z: number) => { const v = new THREE.Vector3(x, y, z); return () => v; }, s = () => store.state;
  garage.pins = [
    { id: "car", at: () => (garage.main ? CAR.set(BAYS[0].x, 1.62, BAYS[0].z) : null), label: () => { const c = store.car(garage.active); return c ? nameOf(c) : ""; }, small: () => { const c = store.car(garage.active); if (!c) return ""; const n = nextStep(c); return n ? `next: ${STEP_NAMES[n].toLowerCase()}` : c.alive ? "ready to go" : "ready to start"; }, go: () => approach() },
    { id: "other", at: () => { const o = [...garage.cars.values()].find((x) => x.id !== garage.active); return o ? OTHER.copy(o.model.root.position).setY(1.6) : null; }, label: () => { const o = [...garage.cars.values()].find((x) => x.id !== garage.active), c = o && store.car(o.id); return c ? nameOf(c) : ""; }, small: () => "bring to the lift", go: () => { const o = [...garage.cars.values()].find((x) => x.id !== garage.active); if (o) { sound.play("door"); void garage.choose(o.id).then(frameUi); } } },
    { id: "phone", at: at(5.4, 1.75, -4.6), label: () => "Telephone", small: () => `${s().people.length} waiting`, isNew: () => s().people.length > 0 && s().count.restored > 0, go: () => people() },
    { id: "chest", at: at(1.45, 1.3, -5.3), label: () => "Parts", small: () => `${s().shelf.length} on the shelf`, go: () => book("parts") },
    { id: "auction", at: at(4.4, 2.3, -5.9), label: () => "Auction today", go: () => auctions() },
    { id: "board", at: at(7.6, 2.3, -5.9), label: () => "Races", go: () => races() },
    { id: "desk", at: at(8.5, 1.1, -4.8), label: () => "The books", go: () => shopSheet(store) },
    { id: "uncle", at: at(-4.35, 1.35, -5.6), label: () => "Uncle's log book", small: () => `${s().pages.length} of 5 pages`, isNew: () => !!s().cars.find((c) => c.special && c.alive) && !s().ending, go: () => uncle() },
    { id: "sofa", at: at(11.1, 1.0, -1.8), label: () => "Sleep", go: () => sleep() },
    { id: "gate", at: at(3.7, 1.9, 5.7), label: () => "Drive out", go: () => freeDrive() },
    { id: "back", at: at(3.37, 1.5, -5.9), label: () => (s().heard.includes("door") ? "The back room" : "Locked"), go: () => note(s().heard.includes("door") ? "Empty now. It smells of him." : "The door does not move. There is light under it when the sun is low.", "hand") },
    { id: "pot", at: at(-9.6, 1.6, 0.4), label: () => "Paint room", small: () => (has(s(), "room") ? "" : "full of old boxes"), when: () => !garage.painting, go: () => (has(s(), "room") ? note("Prime and paint happen here now.") : shopSheet(store)) },
  ];
}
const CAR = new THREE.Vector3(), OTHER = new THREE.Vector3();

// ---- doing things ----
const tell = (news: News[]) => { for (const n of news) { if (n.kind === "stamp") { sound.play("stamp"); stamp(n.text, n.amount ? pounds(n.amount) : ""); } else if (n.kind === "money") { sound.play("coin"); note(`${n.text}: ${(n.amount ?? 0) >= 0 ? "+" : "−"}${pounds(Math.abs(n.amount ?? 0))}`); } else if (n.kind === "find") { sound.play("bell"); note(n.text, "hand", 9000); } else note(n.text, "hand", 7000); } };
const act = (a: Parameters<Store["do"]>[0]) => { const r = store.do(a); if (r.ok) tell(r.news); else { sound.play("bad"); note(r.why, "bad"); } return r.ok; };
const doings = { store, work: (x: Step, coat?: { colour: string; finish: Coat["finish"] }) => void startWork(x, coat), start: () => void turnKey(), test: () => void out({ kind: "test", car: garage.active }), preview: (coat: Coat | null) => { const c = store.car(garage.active), m = garage.main; if (!c || !m) return; if (coat && !near) { approach(); garage.around(4.6, 0.75, 1.5); } drawDecals(m.model, coat ?? c.coat); setCoat(m.model.paint, coat ?? c.coat); (m.model.materials.rim as THREE.MeshStandardMaterial).color.set((coat ?? c.coat).rim); } };
const book = (tab: "work" | "parts") => { const c = store.car(garage.active); if (!c) { note("There is no car to write about."); return; } sound.play("paper"); carBook(doings, c.id, tab); };
const people = () => { sound.play("bell"); garage.walkTo([6.9, 1.65, -3.2], [5.3, 1.4, -4.8]); peopleSheet(store); };
const races = () => { sound.play("paper"); garage.walkTo([7.6, 1.65, -3.4], [7.6, 1.75, -6]); raceSheet(store, (e, car) => void out({ kind: "race", event: e, car }), (r, car, stake) => void out({ kind: "duel", rival: r, car, stake })); };
const auctions = () => { sound.play("paper"); garage.walkTo([4.2, 1.65, -3.4], [4.4, 1.7, -6]); auctionSheet(store); };
const jobs = () => { sound.play("paper"); jobSheet(store, (id) => void out({ kind: "job", id })); };
const uncle = () => { sound.play("paper"); uncleSheet(store, (e) => { if (e === "finish") void out({ kind: "finale" }); else if (act({ t: "choose", end: e })) { frameUi(); talks(); } }); };
const settings = () => { settingsSheet(store, set); };
/** A good battery on the shelf, for a car that has a flat one. */
const cell = (c: Car) => (c.parts.battery.c < 15 ? store.state.shelf.find((x) => part(x.id).slot === "battery" && x.c > 40) : undefined);
/** It drives, or would with what lies here: a battery from the shelf, and its own doors back on. Rust stops nobody. */
const canGo = (c: Car) => blockers(c).every((x) => x.startsWith("Its parts") || (x === "The battery is dead" && !!cell(c)));
const freeDrive = () => void setOff();
async function setOff() {
  const id = garage.active || store.state.cars[0]?.id, c = id ? store.car(id) : undefined; if (!c) { note("You have no car.", "bad"); return; }
  if (!canGo(c)) { note(`It does not drive yet. ${blockers(c).find((x) => !x.startsWith("Its parts") && !(x === "The battery is dead" && cell(c)))}.`, "bad"); return; }
  const b = cell(c); if (b && !act({ t: "fit", car: c.id, uid: b.uid })) return; if (b) sound.play("bolt");
  if (c.apart && !(await startWork("refit", undefined, true))) return;
  // The uncle's own car deserves its moment.
  if (!c.alive) { if (c.special) { void turnKey(); return; } if (!act({ t: "start", car: c.id })) return; }
  if (line.view) void post.sync().then(() => line.say({ t: "out", car: c.id })).catch(() => undefined); void out({ kind: "free", car: c.id }); };
const sleep = () => { garage.walkTo([9.4, 1.6, -1.6], [11.3, 0.7, -1.9]); stage.grade.uniforms.fade.value = 0.02; if (act({ t: "sleep" })) { near = false; garage.tagsOn = true; setTimeout(() => { garage.home(); note(`${dayOf(store.state.day)}. ${weatherAt(store.state.day, 8).words}.`); frameUi(); talks(); }, 700); } };

// ---- all of it, fast ----
let rushing = false;
/** What is still to do, in order, and what it costs: the same rules, played through on paper. */
function planAll(id: string, colour: string) {
  let s = store.state, why = ""; const steps: Step[] = [];
  for (let k = 0; k < 16; k++) { const c = s.cars.find((x) => x.id === id)!, step = nextStep(c); if (!step || steps.filter((x) => x === step).length > 1) break; const r = apply(s, { t: "work", car: id, step, q: 0.9, coat: step === "paint" ? { colour, finish: c.coat.finish } : undefined }); if (!r.ok) { why = r.why; steps.push(step); break; } s = r.state; steps.push(step); }
  return { steps, cost: steps.reduce((t, x) => t + stepCost(store.state, x) + (x === "paint" && store.car(id)!.coat.finish === "metallic" ? 45 : 0), 0), why };
}
function allSheet() {
  const c = store.car(garage.active); if (!c || where !== "garage") return; let colour = c.coat.colour; sound.play("paper");
  sheet("Do it all fast", (x, s) => {
    const p = planAll(c.id, colour);
    x.append(h("p", { class: "hand" }, [...new Set(p.steps)].map((k) => STEP_NAMES[k]).join(", ") + "."), h("p", { class: "quiet" }, "You only watch. It will be good work. Perfect work, which sells for more, needs your own hand."));
    if (p.steps.includes("paint")) x.append(h("h4", { style: "margin-top:12px" }, `Colour: ${colourName(colour)}`), h("div", { class: "row", style: "gap:8px" }, COLOURS.map(([name, v]) => h("button", { class: `swatch ${v === colour ? "on" : ""}`, style: `background:${v}`, title: name, "aria-label": name, "aria-pressed": String(v === colour), onclick: () => { colour = v; s.draw(); } }))));
    if (p.why) x.append(h("p", { style: "margin-top:12px" }, `You have ${pounds(store.state.money)}. It stops when the money for the material runs out.`));
    x.append(h("div", { class: "row", style: "margin-top:16px" }, h("span", null, `Material: ${pounds(p.cost)}`), h("span", { class: "grow" }), h("button", { class: "enamel", onclick: () => { s.close(); void allWork(colour); } }, "Start")));
  });
}
async function allWork(colour: string) {
  rushing = true; const did: Step[] = [];
  try {
    for (let k = 0; k < 16 && where === "garage" && !carrying; k++) {
      const c = store.car(garage.active), x = c && nextStep(c); if (!c || !x || did.filter((d) => d === x).length > 1) break;
      if (!(await startWork(x, x === "paint" ? { colour, finish: c.coat.finish } : undefined, true))) break; did.push(x);
    }
    const c = store.car(garage.active), b = c && cell(c); if (c && b && !nextStep(c) && act({ t: "fit", car: c.id, uid: b.uid })) { sound.play("bolt"); note("The good battery from the shelf is in."); }
  } finally { rushing = false; frameUi(); }
}

/** One step. True when it was done to the end. */
async function startWork(x: Step, paint?: { colour: string; finish: Coat["finish"] }, quick = false): Promise<boolean> {
  const c = store.car(garage.active); if (!c || where !== "garage") return false;
  const cost = stepCost(store.state, x) + (x === "paint" && (paint?.finish ?? c.coat.finish) === "metallic" ? 45 : 0);
  if (store.state.money < cost) { note(`The material costs ${cost}. Drive a job for somebody, that always pays.`, "bad"); return false; }
  if (x === "paint" && !paint) { carBook(doings, c.id, "paint"); return false; }
  if (x === "strip" && c.apart) return false; if (x === "refit" && !c.apart) return false;
  if (["sand", "weld", "fill", "prime", "paint"].includes(x) && !c.apart) { note("Take it apart first.", "bad"); return false; }
  closeAll(); where = "work"; frameUi(); near = true; garage.tagsOn = false;
  if ((x === "paint" || x === "prime") && has(store.state, "room")) { stage.grade.uniforms.fade.value = 0.02; await garage.toPaintRoom(true); }
  work = new Work(garage, store, x, paint, quick); let ok = false;
  const o = await work.finished(); work = null; where = "garage";
  if (o) {
    const q = o.q * ceiling(store.state, x);
    if (act({ t: "work", car: c.id, step: x, q: o.q, coat: x === "paint" ? paint : undefined })) { ok = true; sound.play("stamp"); stamp(q > 0.93 ? "Perfect" : q > 0.8 ? "Good work" : q > 0.6 ? "It will do" : "In a hurry", x === "refit" ? "In one piece again" : STEP_NAMES[x], quick ? 600 : 1100); }
  }
  if (garage.painting) { await garage.toPaintRoom(false); }
  // The bodywork shows the new state before the next tool touches it.
  if (quick) { await garage.sync(store.state); while (garage.working) await new Promise((f) => setTimeout(f, 30)); }
  garage.around(3.5, 0.85, 1.4); frameUi(); return ok;
}

async function turnKey() {
  const c = store.car(garage.active); if (!c || where !== "garage") return;
  const why = blockers(c); if (why.length) { sound.play("bad"); note(`${why[0]}.`, "bad"); return; }
  closeAll(); where = "work"; frameUi(); near = true; const go = await ignite(garage, store, !c.alive); where = "garage"; garage.around(3.5, 0.85, 1.4); frameUi(); if (go) freeDrive(); else talks();
}

/** Out through the gate, and back again with whatever happened. */
async function out(plan: import("./road.ts").Plan | undefined) {
  closeAll(); hushTalk(); carrying = true; where = "work"; frameUi(); garage.hideTags(); stage.grade.uniforms.fade.value = 0.3;
  const wait = h("div", { class: "call on", style: "top:44%" }), say = (t: string) => { wait.textContent = t; };
  const back = async () => { carrying = false; trip?.dispose(); trip = null; await garage.sync(store.state); where = "garage"; near = false; garage.tagsOn = true; garage.home(); frameUi(); sound.inside(0.22); };
  try {
    const { Trip } = await import("./road.ts");
    while (plan) {
      say("Opening the gate"); ui.append(wait); where = "work"; stage.grade.uniforms.fade.value = 0.15;
      const now = await Trip.start(plan, { stage, store, line, say }); now.onchange = set; trip = now; wait.remove(); where = "road"; near = false; garage.tagsOn = false;
      const done = await now.finished(); where = "work"; now.dispose(); trip = null; plan = done.next;
      if (!plan) { const was = now.plan.kind; await back(); tell(done.news); if (line.view && (was === "room" || was === "free")) void letters(); else talks(); go(); } else tell(done.news);
    }
  } catch (e) {
    wait.remove(); await back(); const why = (e as Error).message;
    if ((e as Error).constructor.name === "Refused" || (e as { refused?: boolean }).refused) note(why, "bad"); else { console.error(e); note("The road did not load. Check the connection and try again.", "bad"); }
  }
}

// ---- short talks ----
let talking = false, talkBox: HTMLElement | null = null;
/** Whoever walks away in the middle of a talk hears it again later. */
function hushTalk() { talkBox?.remove(); talkBox = null; talking = false; }
function talks() {
  if (talking || visiting || where !== "garage") return;
  const id = store.state.waiting[0]; if (!id) return;
  const t = TALKS[id]; if (!t) { store.do({ t: "heard", id }); return; }
  talking = true; let k = 0; const p = h("p", null, t.text[0]), next = () => { sound.play("paper"); if (++k < t.text.length) { p.textContent = t.text[k]; if (k === t.text.length - 1) b.textContent = "All right"; } else end(); };
  const end = () => { box.remove(); talking = false; store.do({ t: "heard", id }); if (id === "door") act({ t: "sleep" }); frameUi(); setTimeout(talks, 500); };
  const b = h("button", { class: "enamel small", onclick: next }, t.text.length > 1 ? "Go on" : "All right"), box = h("section", { class: "talk", role: "dialog", "aria-label": t.by }, h("b", null, t.by), p, h("div", { class: "row" }, h("button", { class: "tape", onclick: end }, "Skip"), h("span", { class: "grow" }), b));
  talkBox = box; ui.append(box); b.focus({ preventScroll: true });
}

function set(k: keyof Settings) {
  const s = store.settings;
  if (k === "all" || k === "engine" || k === "world" || k === "tools" || k === "music" || k === "ui") sound.volume(k, s[k]);
  if (k === "calm") document.documentElement.dataset.calm = s.calm ? "1" : "0";
  if (k === "quality") { localStorage.removeItem("second-owner/pace"); localStorage.removeItem("second-owner/ease"); note("The new picture quality is used after you load the page again."); }
  trip?.settings();
}

store.on((s, a) => {
  if (!visiting && (where === "garage" || where === "work")) { void garage.sync(s); }
  const purse = $("#purse b"); if (purse && purse.textContent !== pounds(s.money)) { frameUi(); $("#purse")?.classList.add("live"); } else if (a && where === "garage") frameUi();
  if (store.broken) note("This browser does not let the game save. Your progress ends with this page.", "bad", 9000);
});
document.addEventListener("sheets", () => { if (!sheetOpen() && where === "garage" && garage) { if (!near) garage.home(); frameUi(); if (!visiting) talks(); } });
addEventListener("error", (e) => { if (/WebGL|context/i.test(e.message)) note("The picture had to restart. Load the page again if it stays dark.", "bad"); });
void HIDEOUTS; void part; void eventOf; void (null as Rival | null);
begin().catch((e) => { console.error(e); what.textContent = "Something did not load. Check the connection and load the page again."; });
export { act, tell, store };
