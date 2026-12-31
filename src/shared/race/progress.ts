import { locate, type Track } from "./track.ts";

/** Counts how far somebody has come along a track. Cutting a corner by more than the road allows does not count. */
export class Progress {
  k = -1; distance = 0; off = 0; lost = false;
  private s = -1;
  track: Track; private reach: number;
  constructor(track: Track, reach = 9) { this.track = track; this.reach = reach; }
  start(x: number, z: number, distance: number) { const l = locate(this.track, x, z); this.k = l.k; this.s = l.s; this.off = l.off; this.distance = distance; this.lost = false; }
  update(x: number, z: number) {
    const t = this.track, l = locate(t, x, z, this.k), far = Math.hypot(x - t.x[l.k], z - t.z[l.k]);
    const room = l.off > 0 ? t.left[l.k] : t.right[l.k];
    if (far > room + this.reach) { this.lost = true; return; }
    let d = l.s - this.s;
    if (t.closed) { if (d < -t.length / 2) d += t.length; else if (d > t.length / 2) d -= t.length; }
    if (this.lost && Math.abs(d) > 45) return;
    if (Math.abs(d) > 60) { this.lost = true; return; }
    this.lost = false; this.k = l.k; this.s = l.s; this.off = l.off; this.distance += d;
  }
}
/** Place on the grid: the first slot is closest to the line. */
export function gridSlot(t: Track, n: number) {
  const back = 9 + n * 7.5, k = t.closed ? (((-Math.round(back / 4)) % t.count) + t.count) % t.count : 0, side = (n % 2 ? -1 : 1) * Math.min(2.1, (n % 2 ? t.right[k] : t.left[k]) - 0.6);
  return { x: t.x[k] + t.dz[k] * side, z: t.z[k] - t.dx[k] * side, heading: Math.atan2(t.dx[k], t.dz[k]), distance: -Math.round(back / 4) * (t.length / t.count) };
}
