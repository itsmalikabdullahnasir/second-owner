/** A plain deep copy; several times faster than structuredClone, and lives are only plain data. */
export function copy<T>(v: T): T {
  if (typeof v !== "object" || v === null) return v;
  if (Array.isArray(v)) { const o = new Array(v.length); for (let k = 0; k < v.length; k++) o[k] = copy(v[k]); return o as T; }
  const o = {} as Record<string, unknown>;
  for (const k in v) o[k] = copy((v as Record<string, unknown>)[k]);
  return o as T;
}
