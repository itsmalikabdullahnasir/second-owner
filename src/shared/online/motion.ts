/** One car, ten times a second, in 44 bytes. */
export interface Motion { seat: number; t: number; p: [number, number, number]; q: [number, number, number, number]; v: [number, number, number]; steer: number; rpm: number; gear: number; throttle: number; brake: boolean; lights: boolean; horn: boolean }
export const SIZE = 44;
export const RATE = 10;
export function pack(m: Motion): ArrayBuffer {
  const b = new ArrayBuffer(SIZE), d = new DataView(b), i16 = (at: number, v: number) => d.setInt16(at, Math.max(-32767, Math.min(32767, Math.round(v))), true);
  d.setUint8(0, 1); d.setUint8(1, m.seat); d.setFloat64(4, m.t, true); m.p.forEach((v, k) => d.setFloat32(12 + k * 4, v, true)); m.q.forEach((v, k) => i16(24 + k * 2, v * 32767)); m.v.forEach((v, k) => i16(32 + k * 2, v * 200)); i16(38, m.steer * 20000); d.setUint16(40, Math.max(0, Math.min(65535, Math.round(m.rpm))), true); d.setUint8(42, (m.gear + 1) | (m.brake ? 16 : 0) | (m.lights ? 32 : 0) | (m.horn ? 64 : 0)); d.setUint8(43, Math.round(Math.max(0, Math.min(1, m.throttle)) * 255)); return b;
}
export function unpack(b: ArrayBuffer): Motion | null {
  if (b.byteLength !== SIZE) return null; const d = new DataView(b); if (d.getUint8(0) !== 1) return null; const f = d.getUint8(42);
  const m: Motion = { seat: d.getUint8(1), t: d.getFloat64(4, true), p: [d.getFloat32(12, true), d.getFloat32(16, true), d.getFloat32(20, true)], q: [0, 1, 2, 3].map((k) => d.getInt16(24 + k * 2, true) / 32767) as Motion["q"], v: [0, 1, 2].map((k) => d.getInt16(32 + k * 2, true) / 200) as Motion["v"], steer: d.getInt16(38, true) / 20000, rpm: d.getUint16(40, true), gear: (f & 15) - 1, brake: !!(f & 16), lights: !!(f & 32), horn: !!(f & 64), throttle: d.getUint8(43) / 255 };
  return [m.t, ...m.p].every(Number.isFinite) && Math.abs(m.p[0]) < 1200 && Math.abs(m.p[2]) < 1200 ? m : null;
}
