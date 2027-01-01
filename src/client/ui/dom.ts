type Kid = Node | string | number | false | null | undefined | Kid[];
type Props = Record<string, unknown> & { class?: string; style?: string };

/** A small helper instead of a framework: h("button", { onclick }, "Sell"). */
export function h<K extends keyof HTMLElementTagNameMap>(tag: K, props?: Props | null, ...kids: Kid[]): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props ?? {})) {
    if (v === undefined || v === null || v === false) continue;
    if (k === "class") e.className = String(v);
    else if (k.startsWith("on") || ["value", "checked", "disabled", "selected"].includes(k)) (e as never as Record<string, unknown>)[k] = v;
    else e.setAttribute(k, v === true ? "" : String(v));
  }
  put(e, kids);
  return e;
}
export const add = <T extends Element>(e: T, ...kids: Kid[]): T => { put(e, kids); return e; };
const put = (e: Element, kids: Kid[]) => { for (const k of kids) { if (k === false || k === null || k === undefined) continue; if (Array.isArray(k)) put(e, k); else e.append(k instanceof Node ? k : String(k)); } };
export const fill = (e: Element, ...kids: Kid[]) => { e.replaceChildren(); put(e, kids); return e; };
export const $ = <T extends HTMLElement>(q: string) => document.querySelector<T>(q)!;
export const pounds = (n: number) => Math.round(n).toLocaleString("en-GB");
export const calm = () => document.documentElement.dataset.calm === "1";

/** Opens a sheet of paper over the scene. Escape, the cross and a click beside it close it again. */
export interface Sheet { root: HTMLElement; body: HTMLElement; close: () => void; draw: () => void }
const open: { sheet: Sheet; back: HTMLElement | null; locked: boolean }[] = [];
let pressed: HTMLElement | null = null;
addEventListener("click", (e) => { pressed = (e.target as HTMLElement).closest?.("button") ?? null; }, true);
export const sheetOpen = () => open.length > 0;
export const topSheet = () => open[open.length - 1]?.sheet ?? null;
export function sheet(title: string, draw: (body: HTMLElement, s: Sheet) => void, o: { kind?: string; onclose?: () => void; locked?: boolean; label?: string } = {}): Sheet {
  const body = h("div", { class: "body" }), head = h("h2", { tabindex: "-1" }, title);
  const page = h("section", { class: `sheet ${o.kind ?? "paper"}`, role: "dialog", "aria-modal": "true", "aria-label": o.label ?? title }, h("header", null, head, !o.locked && h("button", { class: "cross", "aria-label": "Close", onclick: () => s.close() }, "×")), body);
  const root = h("div", { class: "veil", onpointerdown: (e: PointerEvent) => { if (e.target === root && !o.locked) s.close(); } }, page);
  const s: Sheet = {
    root, body,
    draw: () => { const y = page.scrollTop, a = document.activeElement as HTMLElement | null, key = a && body.contains(a) ? a.dataset.key ?? a.textContent : null; body.replaceChildren(); draw(body, s); page.scrollTop = y; if (key) [...body.querySelectorAll<HTMLElement>("button,input,select,[tabindex]")].find((x) => (x.dataset.key ?? x.textContent) === key)?.focus({ preventScroll: true }); },
    close: () => { const k = open.findIndex((x) => x.sheet === s); if (k < 0) return; const [was] = open.splice(k, 1); root.classList.add("going"); setTimeout(() => root.remove(), calm() ? 0 : 160); (was.back?.isConnected ? was.back : null)?.focus({ preventScroll: true }); o.onclose?.(); document.dispatchEvent(new Event("sheets"));
      // The button that opened this may have been drawn anew: then its twin gets the focus.
      const name = was.back?.textContent?.replace(/\d+/g, ""); if (!open.length && name && was.back !== document.body && !was.back?.isConnected) [...document.querySelectorAll<HTMLElement>("#ui button:not(.veil *)")].find((x) => x.textContent?.replace(/\d+/g, "") === name)?.focus({ preventScroll: true }); },
  };
  open.push({ sheet: s, back: document.activeElement === document.body ? pressed : (document.activeElement as HTMLElement | null), locked: !!o.locked });
  $("#ui").append(root);
  s.draw();
  head.focus({ preventScroll: true });
  document.dispatchEvent(new Event("sheets"));
  return s;
}
export const closeAll = () => { for (const o of [...open]) o.sheet.close(); };

addEventListener("keydown", (e) => {
  const top = open[open.length - 1];
  if (!top) return;
  if (e.key === "Escape" && !top.locked) { e.preventDefault(); e.stopImmediatePropagation(); top.sheet.close(); return; }
  const list = [...top.sheet.root.querySelectorAll<HTMLElement>("button:not(:disabled),input,select,textarea,a[href],[tabindex='0']")].filter((x) => x.offsetParent !== null);
  if (!list.length) return;
  const at = list.indexOf(document.activeElement as HTMLElement);
  if (e.key === "Tab") { if (e.shiftKey ? at <= 0 : at === list.length - 1) { e.preventDefault(); list[e.shiftKey ? list.length - 1 : 0].focus(); } return; }
  if ((e.key === "ArrowDown" || e.key === "ArrowUp") && !(e.target as HTMLElement).matches("input,select,textarea")) { e.preventDefault(); list[(at + (e.key === "ArrowDown" ? 1 : -1) + list.length) % list.length].focus(); }
}, true);

/** A gamepad moves through the menus as well. */
let padWas: boolean[] = [];
let padHold: HTMLElement | null = null;
export function padMenus() {
  const p = [...(navigator.getGamepads?.() ?? [])].find((x) => x?.connected);
  if (!p) return;
  const now = p.buttons.map((b) => b.pressed), y = p.axes[1] ?? 0; now[12] ||= y < -0.6; now[13] ||= y > 0.6; now[14] ||= (p.axes[0] ?? 0) < -0.6; now[15] ||= (p.axes[0] ?? 0) > 0.6;
  const hit = (k: number) => now[k] && !padWas[k], press = (key: string) => { const a = document.activeElement ?? document.body; a.dispatchEvent(new KeyboardEvent("keydown", { key, code: key, bubbles: true, cancelable: true })); };
  if (hit(1)) press("Escape");
  const top = topSheet(), where = top?.root ?? $("#ui");
  const list = [...where.querySelectorAll<HTMLElement>("button:not(:disabled),select,input")].filter((x) => x.offsetParent !== null), at = list.indexOf(document.activeElement as HTMLElement);
  // Left and right turn a slider or a choice; everywhere else they walk like up and down.
  const a = document.activeElement, dial = a instanceof HTMLSelectElement || (a instanceof HTMLInputElement && a.type === "range") ? a : null;
  if (dial && (hit(14) || hit(15))) { const way = hit(15) ? 1 : -1; if (dial instanceof HTMLSelectElement) dial.selectedIndex = Math.max(0, Math.min(dial.options.length - 1, dial.selectedIndex + way)); else if (way > 0) dial.stepUp(); else dial.stepDown(); for (const t of ["input", "change"]) dial.dispatchEvent(new Event(t, { bubbles: true })); padWas = now; return; }
  if (hit(12) || hit(14)) list[(at - 1 + list.length) % list.length]?.focus();
  if (hit(13) || hit(15)) list[(at + 1) % list.length]?.focus();
  // A button that wants to be held gets a finger that stays down.
  if (hit(0) && a instanceof HTMLElement) { padHold = a; a.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, pointerId: 99 })); }
  if (!now[0] && padHold) { const was = padHold; padHold = null; was.dispatchEvent(new PointerEvent("pointerup", { bubbles: true, pointerId: 99 })); was.click(); }
  padWas = now;
}

/** A rubber stamp comes down on the scene. */
export function stamp(text: string, small = "", hold = 1500) {
  const s = h("div", { class: "stamp big", role: "status" }, text, small && h("small", null, small));
  $("#ui").append(s);
  setTimeout(() => { s.classList.add("going"); setTimeout(() => s.remove(), 400); }, hold);
}
/** A note slides in at the side and leaves by itself. */
export function note(text: string, kind = "", hold = 4200) {
  const box = $("#notes"), n = h("div", { class: `note ${kind}`, role: "status" }, text);
  box.append(n);
  while (box.children.length > 4) box.firstChild!.remove();
  setTimeout(() => { n.classList.add("going"); setTimeout(() => n.remove(), 300); }, hold + text.length * 28);
}
