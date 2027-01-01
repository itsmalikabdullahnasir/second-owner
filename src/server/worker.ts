import { Ledger, letters } from "./ledger.ts";
import { Room } from "./room.ts";

/** The address most people use. Its relay (api/relay.ts) tells us with a key for whom it speaks. */
const FRONT = "https://second-owner.vercel.app";
export interface Env { LEDGER: DurableObjectNamespace<Ledger>; ROOM: DurableObjectNamespace<Room>; ASSETS: Fetcher; TEST_KEY?: string; RELAY_KEY?: string; SEAT_MS?: string }
export { Ledger, Room };

const json = (v: unknown, status = 200) => new Response(JSON.stringify(v), { status, headers: { "content-type": "application/json", "cache-control": "no-store" } });
const CODE = /^[A-Z2-9]{5}$/;

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    const url = new URL(req.url), path = url.pathname;
    if (!path.startsWith("/api/")) return env.ASSETS.fetch(req);
    // Only this site's own pages may talk to the book.
    const origin = req.headers.get("origin"); if (origin && origin !== url.origin && origin !== FRONT && !/^http:\/\/(localhost|127\.0\.0\.1):/.test(origin)) return json({ why: "Not from here." }, 403);
    const ledger = env.LEDGER.get(env.LEDGER.idFromName("book")), relay = !!env.RELAY_KEY && req.headers.get("x-relay") === env.RELAY_KEY, from = (relay && req.headers.get("x-from")) || (req.headers.get("cf-connecting-ip") ?? "local");
    try {
      if (path === "/api/health") return json({ ok: true, now: Date.now() });
      if (path.startsWith("/api/room/") && req.headers.get("upgrade") === "websocket") {
        const code = path.slice(10).toUpperCase(); if (!CODE.test(code)) return json({ why: "No such room." }, 404);
        return env.ROOM.get(env.ROOM.idFromName(code)).fetch(req);
      }
      if (req.method !== "POST") return json({ why: "Nothing here." }, 404);
      if (Number(req.headers.get("content-length") ?? 0) > 900_000) return json({ why: "Too much at once." }, 413);
      const [id, key] = (req.headers.get("authorization") ?? "").replace("Owner ", "").split(".");
      if (path === "/api/join") { const r = await ledger.join(env.TEST_KEY && req.headers.get("x-test") === env.TEST_KEY ? "" : from); return r ? json(r) : json({ why: "Too many new garages from one place. Try again in an hour." }, 429); }
      if (path === "/api/recover") { const b = (await req.json().catch(() => ({}))) as { code?: unknown }, r = await ledger.recover(String(b.code ?? "").slice(0, 40), from); return "id" in r ? json(r) : json({ why: r.why === "often" ? "Too many tries. Wait an hour." : "No garage has this code. Look at the letters again." }, r.why === "often" ? 429 : 404); }
      if (path === "/api/sync" && id && key) { const r = await ledger.sync(id, key, await req.json().catch(() => null)); return r.ok ? json(r) : json({ why: r.why }, r.why === "who" ? 401 : 400); }
      if (path === "/api/room" && id && key) {
        if (!(await ledger.who(id, key))) return json({ why: "who" }, 401);
        for (let k = 0; k < 6; k++) { const code = letters(5); if (await env.ROOM.get(env.ROOM.idFromName(code)).open(code)) return json({ code }); }
        return json({ why: "No free room. Try again." }, 503);
      }
      if (path === "/api/forget" && env.TEST_KEY && req.headers.get("x-test") === env.TEST_KEY) { const b = (await req.json()) as { ids: string[] }; return json({ gone: await ledger.forget(b.ids.slice(0, 500)), left: await ledger.count() }); }
      return json({ why: "Nothing here." }, 404);
    } catch (e) { console.error(path, e); return json({ why: "The post office has a problem. Try again in a minute." }, 500); }
  },
} satisfies ExportedHandler<Env>;
