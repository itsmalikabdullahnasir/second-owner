import type { Spec } from "./vehicle.ts";

export type BodyId = "minnow" | "corrin" | "drover" | "kestrel";

export interface BodySheet {
  id: BodyId;
  maker: string;
  name: string;
  years: [number, number];
  /** One sentence a dealer would say. */
  line: string;
  /** Half width, half height, half length of the hard body, and the height of its middle above the ground. */
  hull: [number, number, number, number];
  spec: Spec;
  /** What a good one costs. */
  value: number;
  taste: string[];
}

const sheet = (mass: number, size: [number, number, number]) =>
  [(mass * (size[1] ** 2 + size[2] ** 2)) / 12.5, (mass * (size[0] ** 2 + size[2] ** 2)) / 12, (mass * (size[0] ** 2 + size[1] ** 2)) / 11] as [number, number, number];

export const BODIES: Record<BodyId, BodySheet> = {
  minnow: {
    id: "minnow", maker: "Pell", name: "Minnow", years: [1984, 1992], line: "Light, honest and cheap to feed.", hull: [0.76, 0.42, 1.76, 0.72], value: 3200, taste: ["small", "safe", "city"],
    spec: {
      mass: 790, inertia: sheet(790, [1.58, 1.25, 3.55]), cg: 0.50, a: 0.90, b: 1.40, track: 1.39, radius: 0.285, drive: "front",
      torque: [[800, 62], [1800, 86], [3200, 102], [4400, 98], [5600, 86], [6200, 72]], idle: 850, redline: 6200, engineInertia: 0.13, engineDrag: 17, boost: 0, lag: 0.6,
      gears: [3.45, 1.95, 1.28, 0.95], reverse: 3.4, final: 4.06, shiftTime: 0.42, clutch: 190, diff: 0.02,
      brake: 3100, bias: 0.72, spring: [21000, 19000], bump: [1300, 1150], rebound: [2300, 2000], bar: [6000, 9500], travel: 0.17, rest: [0.33, 0.33],
      grip: [0.93, 0.95], peak: [0.11, 0.15], slide: 0.80, tread: 0.75, loose: 0.4, designLoad: 2000, steer: 0.60, drag: 0.66, lift: [0.06, 0.08], roll: 1,
    },
  },
  corrin: {
    id: "corrin", maker: "Aldous", name: "Corrin 2.4", years: [1967, 1974], line: "Six cylinders, long bonnet, bad intentions.", hull: [0.80, 0.38, 2.12, 0.68], value: 14500, taste: ["classic", "style", "fast"],
    spec: {
      mass: 1160, inertia: sheet(1160, [1.65, 1.15, 4.2]), cg: 0.48, a: 1.19, b: 1.28, track: 1.40, radius: 0.315, drive: "rear",
      torque: [[800, 125], [1800, 172], [3000, 205], [4200, 212], [5400, 196], [6200, 168]], idle: 800, redline: 6300, engineInertia: 0.24, engineDrag: 30, boost: 0, lag: 0.7,
      gears: [3.1, 1.95, 1.38, 1.0], reverse: 3.2, final: 3.70, shiftTime: 0.45, clutch: 380, diff: 0.18,
      brake: 4700, bias: 0.64, spring: [27000, 25000], bump: [1700, 1600], rebound: [3000, 2800], bar: [9000, 4500], travel: 0.15, rest: [0.31, 0.31],
      grip: [0.93, 0.96], peak: [0.12, 0.17], slide: 0.84, tread: 0.7, loose: 0.35, designLoad: 2850, steer: 0.62, drag: 0.74, lift: [0.12, 0.10], roll: 1,
    },
  },
  drover: {
    id: "drover", maker: "Harrow", name: "Drover", years: [1978, 1989], line: "Will start in a flood and carry the boat home.", hull: [0.86, 0.50, 2.32, 0.90], value: 6400, taste: ["work", "tough", "load"],
    spec: {
      mass: 1580, inertia: sheet(1580, [1.75, 1.6, 4.7]), cg: 0.69, a: 1.27, b: 1.68, track: 1.52, radius: 0.36, drive: "rear",
      torque: [[700, 205], [1400, 268], [2400, 292], [3400, 270], [4200, 232], [4800, 190]], idle: 720, redline: 4800, engineInertia: 0.36, engineDrag: 42, boost: 0, lag: 0.8,
      gears: [3.9, 2.25, 1.42, 1.0], reverse: 3.9, final: 3.73, shiftTime: 0.55, clutch: 480, diff: 0.25,
      brake: 6100, bias: 0.68, spring: [33000, 34000], bump: [2300, 2300], rebound: [4100, 3900], bar: [15000, 5000], travel: 0.21, rest: [0.40, 0.40],
      grip: [0.84, 0.86], peak: [0.14, 0.19], slide: 0.86, tread: 0.9, loose: 0.8, designLoad: 3900, steer: 0.60, drag: 1.05, lift: [0.10, 0.10], roll: 1.15,
    },
  },
  kestrel: {
    id: "kestrel", maker: "Vesper", name: "Kestrel", years: [1988, 1995], line: "Lift in a corner and it bites.", hull: [0.86, 0.33, 2.02, 0.58], value: 31000, taste: ["fast", "style", "rare"],
    spec: {
      mass: 1120, inertia: sheet(1120, [1.72, 1.0, 3.9]), cg: 0.42, a: 1.40, b: 1.02, track: 1.48, radius: 0.31, drive: "rear",
      torque: [[900, 145], [2200, 196], [3800, 236], [5400, 244], [6800, 226], [7600, 192]], idle: 950, redline: 7600, engineInertia: 0.16, engineDrag: 30, boost: 0, lag: 0.5,
      gears: [3.15, 2.05, 1.48, 1.14, 0.92], reverse: 3.1, final: 3.94, shiftTime: 0.30, clutch: 420, diff: 0.35,
      brake: 6700, bias: 0.58, spring: [31000, 42000], bump: [2100, 2700], rebound: [3700, 4700], bar: [14000, 10000], travel: 0.12, rest: [0.27, 0.27],
      grip: [1.06, 1.12], peak: [0.10, 0.13], slide: 0.76, tread: 0.55, loose: 0.1, designLoad: 2750, steer: 0.55, drag: 0.60, lift: [-0.08, -0.16], roll: 1,
    },
  },
};
