import { createServer } from "node:http";
import { WebSocket, WebSocketServer } from "ws";

/**
 * The side door. The rooms and the book live at Cloudflare, but some networks cut every browser connection to its free
 * addresses (they do not like its encrypted hello). This passes letters and room talk on, unchanged, over an address they let through.
 */
const ROOMS = process.env.ROOMS_URL ?? "https://second-owner.malikabdullahnasir5.workers.dev", KEY = process.env.RELAY_KEY ?? "", MOST = 900_000;
const from = (h: Record<string, string | string[] | undefined>) => String(h["x-real-ip"] ?? h["x-forwarded-for"] ?? "").split(",")[0].trim();
const pathOf = (url = "/") => { const u = new URL(url, "http://x"); return u.pathname.startsWith("/api/relay") ? `/api/${u.searchParams.get("path") ?? ""}` : u.pathname; };

const server = createServer(async (req, res) => {
  const say = (code: number, body: string) => { res.writeHead(code, { "content-type": "application/json", "cache-control": "no-store" }); res.end(body); };
  try {
    const list: Buffer[] = []; let size = 0; for await (const b of req) { size += (b as Buffer).length; if (size > MOST) return say(413, '{"why":"Too much at once."}'); list.push(b as Buffer); }
    const head: Record<string, string> = { "x-relay": KEY, "x-from": from(req.headers) }; for (const k of ["authorization", "content-type", "x-test"]) { const v = req.headers[k]; if (typeof v === "string") head[k] = v; }
    const r = await fetch(ROOMS + pathOf(req.url), { method: req.method, headers: head, body: req.method === "POST" ? Buffer.concat(list) : undefined, signal: AbortSignal.timeout(14_000) }); say(r.status, await r.text());
  } catch { say(502, '{"why":"The post office does not answer. Try again in a minute."}'); }
});

const wss = new WebSocketServer({ server, maxPayload: 65_536, perMessageDeflate: false, handleProtocols: () => "owner" });
wss.on("connection", (near, req) => {
  const names = String(req.headers["sec-websocket-protocol"] ?? "").split(",").map((x) => x.trim()).filter((x) => /^[\w.-]{1,120}$/.test(x)), path = pathOf(req.url), wait: [Buffer, boolean][] = [];
  if (!/^\/api\/room\/[A-Za-z0-9]{5}$/.test(path)) return near.close(4004, "No such room.");
  const far = new WebSocket(ROOMS.replace("http", "ws") + path, names, { headers: { "x-relay": KEY, "x-from": from(req.headers) }, perMessageDeflate: false });
  const end = (to: WebSocket, code: number, why: Buffer | string) => { if (to.readyState <= WebSocket.OPEN) { if (code === 1000 || (code >= 3000 && code < 5000)) to.close(code, String(why)); else to.close(); } };
  near.on("message", (d, bin) => { if (far.readyState === WebSocket.OPEN) far.send(d as Buffer, { binary: bin }); else if (wait.length < 40) wait.push([d as Buffer, bin]); });
  far.on("open", () => { for (const [d, bin] of wait.splice(0)) far.send(d, { binary: bin }); });
  far.on("message", (d, bin) => { if (near.readyState === WebSocket.OPEN) near.send(d as Buffer, { binary: bin }); });
  near.on("close", (c, why) => end(far, c, why)); far.on("close", (c, why) => end(near, c, why)); near.on("error", () => far.terminate()); far.on("error", () => near.close(1011, "The room does not answer."));
});
export default server;
