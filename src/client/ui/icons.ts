/** Stencil drawings of the things on the workbench. */
const D: Record<string, string> = {
  wash: "M5 30h12l3-14H2zM11 16V9h9M20 9h5M29 5v2M29 11v2M33 8v2M34 14v2M29 17v2",
  strip: "M8 30 22 16M22 16a7 7 0 0 1 9-9l-5 5 1 3 3 1 5-5a7 7 0 0 1-9 9L12 34a3 3 0 0 1-4-4z",
  sand: "M6 14h22v7H6zM10 14V9h13v5M6 25h22M9 29h2M15 29h2M21 29h2M28 17h6v9",
  weld: "M4 28 17 15l4 4L8 32zM19 17l7-7M29 5v3M34 10h-3M32 6l-2 2M34 15l-3-1M24 4l1 3",
  fill: "M7 31 22 16M18 7l12 12M16 9l5-5 13 13-5 5zM21 4l-3-1",
  prime: "M11 14h12v19H11zM13 14V9h8v5M15 9V6h4v3M24 7h3M29 5v0M29 9v0M32 7v0M33 3v0M33 11v0M11 21h12",
  paint: "M6 12h17v6H13l-2 15H6l2-15H6zM23 13h4l3-2v8l-3-2h-4M15 12V5h6v7M33 9v0M34 15v0M33 21v0",
  polish: "M19 19m-13 0a13 13 0 1 0 26 0a13 13 0 1 0-26 0M19 19m-5 0a5 5 0 1 0 10 0a5 5 0 1 0-10 0M29 5l1 3 3 1-3 1-1 3-1-3-3-1 3-1z",
  refit: "M7 8h9v9H7zM22 8h9v9h-9zM7 21h9v9H7zM22 21h9v9h-9zM16 12h6M16 26h6M12 17v4M26 17v4",
  key: "M12 19m-7 0a7 7 0 1 0 14 0a7 7 0 1 0-14 0M19 19h15M29 19v6M34 19v4M10 19h1",
  book: "M6 6h22a4 4 0 0 1 4 4v21H10a4 4 0 0 1-4-4zM6 27a4 4 0 0 1 4-4h22M12 11h13M12 16h9",
  phone: "M7 8c0 14 9 24 24 24v-7l-8-3-3 4c-4-2-7-5-9-9l4-3-3-8z",
  flag: "M9 34V5M9 6c8-4 12 4 22 0v14c-10 4-14-4-22 0M16 5v14M23 8v13M9 13h22",
  hammer: "M6 32 20 18M14 8l8-3 11 11-3 3-3-1-6 6-8-8 5-5z",
  truck: "M3 25V12h15v13M18 16h8l7 5v4H3M10 27m-3 0a3 3 0 1 0 6 0a3 3 0 1 0-6 0M27 27m-3 0a3 3 0 1 0 6 0a3 3 0 1 0-6 0M18 12 30 6",
  shop: "M6 14h26v19H6zM6 14l3-8h20l3 8M14 14a4 4 0 0 1-8 0M24 14a5 5 0 0 1-10 0M32 14a4 4 0 0 1-8 0M12 33V22h7v11",
  bed: "M4 30V10M4 24h30v6M34 24v-3a5 5 0 0 0-5-5H15v8M9 19m-3 0a3 3 0 1 0 6 0a3 3 0 1 0-6 0",
  road: "M14 5 6 33M24 5l8 28M19 6v4M19 15v5M19 25v7",
  friends: "M4 10h30v19H4zM4 11l15 11 15-11",
  gear: "M19 19m-6 0a6 6 0 1 0 12 0a6 6 0 1 0-12 0M19 5v5M19 28v5M5 19h5M28 19h5M9 9l4 4M25 25l4 4M29 9l-4 4M13 25l-4 4",
  back: "M22 7 10 19l12 12M10 19h22",
  camera: "M4 12h7l3-5h10l3 5h7v18H4zM19 20m-6 0a6 6 0 1 0 12 0a6 6 0 1 0-12 0",
  reset: "M31 19a12 12 0 1 1-4-9l4 3M31 5v8h-8",
  rewind: "M19 9 8 19l11 10zM32 9 21 19l11 10z",
  star: "M19 4l4.6 9.6 10.4 1.4-7.6 7.2 1.9 10.3L19 27.4l-9.3 5.1 1.9-10.3L4 15l10.4-1.4z",
  pause: "M13 7v24M25 7v24",
  radio: "M4 13h30v18H4zM10 13 28 5M12 22m-4 0a4 4 0 1 0 8 0a4 4 0 1 0-8 0M21 19h9M21 24h9",
  map: "M4 9l10-4 10 4 10-4v24l-10 4-10-4-10 4zM14 5v24M24 9v24",
};
export function icon(name: string): SVGSVGElement {
  const s = document.createElementNS("http://www.w3.org/2000/svg", "svg"), p = document.createElementNS("http://www.w3.org/2000/svg", "path");
  s.setAttribute("viewBox", "0 0 38 38"); s.setAttribute("aria-hidden", "true"); p.setAttribute("d", D[name] ?? D.gear); s.append(p);
  return s;
}
