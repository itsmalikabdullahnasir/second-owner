import { Cache } from "three";
/**
 * Models and sky light are packed once more when the game is built, because not every host does that for these kinds of file.
 * A packed file is known by its first two bytes, so the same address works with and without.
 */
export async function unpacked<T>(url: string, read: (url: string) => Promise<T>): Promise<T> {
  const r = await fetch(url); if (!r.ok) throw new Error(`${url}: ${r.status}`);
  let b = await r.blob(); const head = new Uint8Array(await b.slice(0, 2).arrayBuffer());
  if (head[0] === 0x1f && head[1] === 0x8b) b = await new Response(b.stream().pipeThrough(new DecompressionStream("gzip"))).blob();
  const at = URL.createObjectURL(b); try { return await read(at); } finally { URL.revokeObjectURL(at); Cache.remove(`file:${at}`); }
}
