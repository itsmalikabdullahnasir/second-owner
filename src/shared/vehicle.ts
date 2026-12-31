/**
 * The driving model. One car: four wheels with suspension, load, grip and slip, an engine with clutch and gears, brakes
 * and air. The rigid body itself belongs to Rapier; this file decides which forces act on it.
 *
 * Axes: x left, y up, z forward. Units: metres, kilograms, seconds, newtons, radians.
 */

export type Vec = [number, number, number];

export interface Spec {
  mass: number;
  /** Turning resistance around x (pitch), y (yaw), z (roll). */
  inertia: Vec;
  /** Height of the centre of mass above the ground at rest. */
  cg: number;
  /** Distance from the centre of mass to the front and to the rear axle. */
  a: number;
  b: number;
  track: number;
  radius: number;
  drive: "front" | "rear" | "all";
  /** Points of [rpm, newton metres] at full throttle without turbo. */
  torque: [number, number][];
  idle: number;
  redline: number;
  engineInertia: number;
  engineDrag: number;
  /** Most extra torque from the turbo as a share, and seconds to build it up. */
  boost: number;
  lag: number;
  gears: number[];
  reverse: number;
  final: number;
  shiftTime: number;
  clutch: number;
  /** 0 open, 1 locked. */
  diff: number;
  brake: number;
  /** Share of the brakes at the front. */
  bias: number;
  spring: [number, number];
  bump: [number, number];
  rebound: [number, number];
  bar: [number, number];
  travel: number;
  /** Free length from the mount to the wheel centre. */
  rest: [number, number];
  /** Grip on dry asphalt at the design load, front and rear. */
  grip: [number, number];
  /** Slip at which the tyre holds best: forwards as a ratio, sideways as a tangent. */
  peak: [number, number];
  /** Share of the grip left when the tyre slides completely. */
  slide: number;
  /** How well the tread clears water, 0 slick to 1 rain tyre. */
  tread: number;
  loose: number;
  designLoad: number;
  steer: number;
  drag: number;
  lift: [number, number];
  roll: number;
}

export interface Controls {
  throttle: number;
  brake: number;
  /** -1 right to 1 left, as a share of the largest steering angle. */
  steer: number;
  handbrake: number;
  /** 1 up, -1 down, 0 none. Only the change matters. */
  shift: number;
  clutch: number;
}

export interface Helpers {
  abs: boolean;
  traction: boolean;
  stability: boolean;
  autoGears: boolean;
}

/** What hurts after a crash, 0 whole to 1 broken. */
export interface Harm {
  steering: number;
  cooling: number;
  suspension: [number, number, number, number];
  body: number;
}

export const NO_HARM = (): Harm => ({ steering: 0, cooling: 0, suspension: [0, 0, 0, 0], body: 0 });

export type Surface = "asphalt" | "gravel" | "grass" | "sand" | "concrete" | "cobbles" | "water";

/** grip on it, resistance to rolling, roughness in metres, how much the tread matters. */
export const SURFACES: Record<Surface, { grip: number; roll: number; rough: number; loose: number }> = {
  asphalt: { grip: 1, roll: 0.012, rough: 0.0015, loose: 0 },
  concrete: { grip: 0.96, roll: 0.012, rough: 0.002, loose: 0 },
  cobbles: { grip: 0.86, roll: 0.018, rough: 0.007, loose: 0 },
  gravel: { grip: 0.62, roll: 0.035, rough: 0.010, loose: 1 },
  grass: { grip: 0.5, roll: 0.06, rough: 0.016, loose: 0.8 },
  sand: { grip: 0.46, roll: 0.14, rough: 0.012, loose: 1 },
  water: { grip: 0.35, roll: 0.3, rough: 0, loose: 0 },
};

export interface GroundPoint {
  y: number;
  nx: number;
  ny: number;
  nz: number;
  surface: Surface;
  /** Depth of water on it in metres. */
  water: number;
}

export type Ground = (x: number, z: number, out: GroundPoint) => GroundPoint;

export interface Wheel {
  spin: number;
  angle: number;
  steer: number;
  /** Spring compression in metres. */
  squeeze: number;
  load: number;
  slip: number;
  slide: number;
  /** 0 nothing, 1 at the limit, above that sliding. */
  strain: number;
  onGround: boolean;
  surface: Surface;
  heat: number;
  x: number;
  y: number;
  z: number;
  fx: number;
  fy: number;
  /** Where it touches the ground, in the world. */
  at: Vec;
}

export interface Car {
  spec: Spec;
  wheels: [Wheel, Wheel, Wheel, Wheel];
  engine: number;
  gear: number;
  shifting: number;
  wanted: number;
  lastShift: number;
  locked: boolean;
  boost: number;
  temperature: number;
  harm: Harm;
  running: boolean;
  /** Set by the model for sound and display. */
  load: number;
  limiter: boolean;
  time: number;
}

export interface Body {
  position: Vec;
  /** x, y, z, w */
  rotation: [number, number, number, number];
  velocity: Vec;
  spin: Vec;
}

export interface Push {
  force: Vec;
  torque: Vec;
}

const G = 9.81;
const RPM = 60 / (2 * Math.PI);
const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);

const newWheel = (): Wheel => ({ spin: 0, angle: 0, steer: 0, squeeze: 0, load: 0, slip: 0, slide: 0, strain: 0, onGround: false, surface: "asphalt", heat: 45, x: 0, y: 0, z: 0, fx: 0, fy: 0, at: [0, 0, 0] });

export function newCar(spec: Spec, harm: Harm = NO_HARM()): Car {
  return { spec, wheels: [newWheel(), newWheel(), newWheel(), newWheel()], engine: spec.idle / RPM, gear: 1, shifting: 0, wanted: 1, lastShift: 0, locked: false, boost: 0, temperature: 80, harm, running: true, load: 0, limiter: false, time: 0 };
}

export function torqueAt(spec: Spec, rpm: number): number {
  const c = spec.torque;
  if (rpm <= c[0][0]) return c[0][1] * Math.max(0, rpm / c[0][0]);
  for (let i = 1; i < c.length; i++) if (rpm <= c[i][0]) return c[i - 1][1] + ((c[i][1] - c[i - 1][1]) * (rpm - c[i - 1][0])) / (c[i][0] - c[i - 1][0]);
  return Math.max(0, c[c.length - 1][1] * (1 - (rpm - c[c.length - 1][0]) / 900));
}

/** Grip over slip: rises steeply, peaks at 1, then falls to the sliding share. */
export function gripCurve(s: number, slide: number): number {
  if (s < 1) return s * (1.95 - 0.95 * s);
  return slide + (1 - slide) / (1 + 0.88 * (s - 1) * (s - 1) + 0.35 * (s - 1));
}

const point: GroundPoint = { y: 0, nx: 0, ny: 1, nz: 0, surface: "asphalt", water: 0 };

/** Where the mounts of the wheels sit below or above the centre of mass. */
export const mountHeight = (s: Spec, axle: 0 | 1) => s.radius + s.rest[axle] - staticSqueeze(s, axle) - s.cg;
export function staticSqueeze(s: Spec, axle: 0 | 1): number {
  const share = axle === 0 ? s.b / (s.a + s.b) : s.a / (s.a + s.b);
  return (s.mass * G * share) / 2 / s.spring[axle];
}

/** One step of the model. Returns the push on the centre of mass. */
export function stepCar(car: Car, body: Body, input: Controls, help: Helpers, ground: Ground, dt: number, push: Push): Push {
  const s = car.spec;
  car.time += dt;
  const [qx, qy, qz, qw] = body.rotation;
  // Columns of the rotation matrix: left, up, forward.
  const lx = 1 - 2 * (qy * qy + qz * qz), ly = 2 * (qx * qy + qz * qw), lz = 2 * (qx * qz - qy * qw);
  const ux = 2 * (qx * qy - qz * qw), uy = 1 - 2 * (qx * qx + qz * qz), uz = 2 * (qy * qz + qx * qw);
  const fx = 2 * (qx * qz + qy * qw), fy = 2 * (qy * qz - qx * qw), fz = 1 - 2 * (qx * qx + qy * qy);
  const [px, py, pz] = body.position;
  const [vx, vy, vz] = body.velocity;
  const [wx, wy, wz] = body.spin;
  const F = push.force, T = push.torque;
  F[0] = F[1] = F[2] = T[0] = T[1] = T[2] = 0;
  const speed = vx * fx + vy * fy + vz * fz;
  const total = Math.hypot(vx, vy, vz);

  // ---- gears and clutch ----
  const driven = s.drive === "front" ? [0, 1] : s.drive === "rear" ? [2, 3] : [0, 1, 2, 3];
  let wheelSpin = 0;
  for (const i of driven) wheelSpin += car.wheels[i].spin / driven.length;
  const ratioOf = (g: number) => (g === 0 ? 0 : g < 0 ? -s.reverse : s.gears[g - 1]) * s.final;
  if (input.shift !== car.lastShift && input.shift !== 0 && !help.autoGears) wantGear(car, car.wanted + input.shift);
  car.lastShift = input.shift;
  let throttle = clamp(input.throttle, 0, 1);
  let brake = clamp(input.brake, 0, 1);
  if (help.autoGears) {
    // The brake becomes reverse when the car stands, as beginners expect.
    if (car.gear > 0 && speed < 0.6 && brake > 0.2 && throttle < 0.05) wantGear(car, -1);
    else if (car.gear < 0 && throttle > 0.05 && speed > -0.8) wantGear(car, 1);
    if (car.gear < 0) [throttle, brake] = [brake, throttle];
    if (car.gear > 0 && car.shifting <= 0) {
      const rpm = wheelSpin * ratioOf(car.gear) * RPM;
      const wheelie = car.wheels[driven[0]].slip > 0.35 || car.wheels[driven[1]].slip > 0.35;
      const up = s.redline * (0.72 + 0.255 * throttle);
      if (rpm > up && car.gear < s.gears.length && !wheelie) wantGear(car, car.gear + 1);
      else if (car.gear > 1) {
        const lower = (Math.abs(speed) / s.radius) * ratioOf(car.gear - 1) * RPM;
        const at = s.redline * (0.36 + 0.36 * throttle + 0.12 * brake);
        if (lower < at) wantGear(car, car.gear - 1);
      }
    }
  }
  if (throttle < 0.02 && Math.abs(speed) < 0.7) brake = Math.max(brake, 0.25);
  if (car.shifting > 0) {
    car.shifting -= dt;
    if (car.shifting <= s.shiftTime * 0.5) car.gear = car.wanted;
    // The driver lifts while changing, or lets the engine up to meet a lower gear.
    if (help.autoGears && car.shifting > 0) throttle = car.engine < wheelSpin * ratioOf(car.wanted) ? 0.6 : 0;
  }
  const ratio = car.shifting > 0 ? 0 : ratioOf(car.gear);

  // ---- helpers ----
  const drivenSlip = Math.max(...driven.map((i) => Math.abs(car.wheels[i].slip)));
  if (help.traction && speed > -1) {
    const limit = s.peak[0] * 1.05;
    const strain = Math.max(...driven.map((i) => car.wheels[i].strain));
    const over = Math.max((drivenSlip - limit) / limit, (strain - 1.12) * 1.6);
    if (over > 0 && ratio !== 0) throttle *= clamp(1 - over * 1.35, 0.08, 1);
  }

  // ---- engine ----
  const engineRpm = car.engine * RPM;
  car.limiter = engineRpm > s.redline;
  const cooked = car.temperature > 112 ? clamp(1 - (car.temperature - 112) / 26, 0.35, 1) : 1;
  const wantBoost = s.boost > 0 ? throttle * clamp((engineRpm - s.redline * 0.3) / (s.redline * 0.25), 0, 1) : 0;
  car.boost += (wantBoost - car.boost) * clamp(dt / (wantBoost > car.boost ? Math.max(s.lag, 0.02) : 0.12), 0, 1);
  let engineTorque = 0;
  if (car.running) {
    const idle = engineRpm < s.idle ? clamp((s.idle - engineRpm) / 180, 0, 1) * 0.55 : 0;
    const pull = car.limiter ? 0 : Math.max(throttle, idle);
    engineTorque = torqueAt(s, Math.max(engineRpm, s.idle * 0.7)) * pull * (1 + s.boost * car.boost) * cooked;
  }
  car.load = engineTorque / Math.max(1, torqueAt(s, Math.max(engineRpm, s.idle)));
  const drag = s.engineDrag * (0.35 + 0.65 * (engineRpm / s.redline)) * (1 - 0.6 * throttle);
  const engineNet = engineTorque - (engineRpm > 20 ? drag : 0);
  const side = wheelSpin * ratio;
  let toWheels = 0;
  // Below idle the clutch slips, so that the engine does not stall.
  const creep = clamp((car.engine * RPM - s.idle * 0.85) / (s.idle * 1.3), 0, 1);
  const engaged = ratio === 0 ? 0 : (1 - clamp(input.clutch, 0, 1)) * (Math.abs(side) * RPM < s.idle * 1.05 ? (throttle > 0.02 ? creep : 0) : 1);
  const cap = s.clutch * engaged;
  if (car.locked && (ratio === 0 || engaged < 0.98 || Math.abs(side) * RPM < s.idle * 0.95)) car.locked = false;
  let reflected = 0;
  if (!car.locked) {
    const gap = car.engine - side;
    const slipTorque = clamp(gap * 60, -cap, cap);
    car.engine = Math.max(0, car.engine + ((engineNet - slipTorque) / s.engineInertia) * dt);
    toWheels = slipTorque * ratio;
    if (engaged >= 0.98 && Math.abs(car.engine - side) < 6) car.locked = true;
  }
  if (car.locked) {
    toWheels = engineNet * ratio;
    reflected = s.engineInertia * ratio * ratio;
    car.engine = Math.max(0, side);
  }
  toWheels *= 0.92;
  const work = (engineTorque * car.engine) / 1000;
  const cooling = (car.temperature - 20) * (0.055 + 0.011 * Math.min(Math.abs(speed), 40)) * (1 - 0.88 * car.harm.cooling);
  car.temperature += (car.running ? 1.4 + work * 0.13 : 0) * dt * 0.8 - (car.temperature > 86 || !car.running ? cooling : cooling * 0.25) * dt * 0.35;

  // ---- steering ----
  const steerAngle = clamp(input.steer * (1 - 0.35 * car.harm.steering) + car.harm.steering * 0.055, -1, 1) * s.steer;

  // ---- wheels: suspension first ----
  const wheelbase = s.a + s.b;
  const gap = [0, 0, 0, 0], normal: GroundPoint[] = scratch;
  const mounts = scratchMounts;
  for (let i = 0; i < 4; i++) {
    const w = car.wheels[i];
    const front = i < 2, axle = front ? 0 : 1, left = i % 2 === 0;
    const ox = (left ? 0.5 : -0.5) * s.track, oy = mountHeight(s, axle), oz = front ? s.a : -s.b;
    const rx = lx * ox + ux * oy + fx * oz, ry = ly * ox + uy * oy + fy * oz, rz = lz * ox + uz * oy + fz * oz;
    const m = mounts[i];
    m[0] = rx; m[1] = ry; m[2] = rz;
    const mx = px + rx, my = py + ry, mz = pz + rz;
    // The ground under the wheel, found along the strut in two rounds.
    const reach = s.rest[axle] + s.radius;
    const g = ground(mx - ux * reach * 0.8, mz - uz * reach * 0.8, normal[i]);
    const slope = Math.max(0.3, ux * g.nx + uy * g.ny + uz * g.nz);
    const cx = mx - ux * reach * 0.8, cz = mz - uz * reach * 0.8;
    const toPlane = ((mx - cx) * g.nx + (my - g.y) * g.ny + (mz - cz) * g.nz) / slope;
    const rough = SURFACES[g.surface].rough;
    const bumpy = rough ? rough * (Math.sin(cx * 7.1 + cz * 2.3) + Math.sin(cz * 9.7 - cx * 3.1) + Math.sin((cx + cz) * 17.3) * 0.5) * clamp(total / 6, 0, 1) : 0;
    const length = toPlane - s.radius - bumpy;
    const squeeze = clamp(s.rest[axle] - length, 0, s.travel + 0.05);
    const rate = clamp((squeeze - w.squeeze) / dt, -4, 4);
    w.onGround = length < s.rest[axle];
    gap[i] = squeeze;
    w.x = ox; w.y = oy - (s.rest[axle] - squeeze); w.z = oz;
    const soft = 1 - 0.45 * car.harm.suspension[i];
    let load = squeeze * s.spring[axle] * soft + rate * (rate > 0 ? s.bump[axle] : s.rebound[axle]) * soft;
    if (squeeze > s.travel) load += (squeeze - s.travel) * s.spring[axle] * 14;
    w.load = w.onGround ? Math.max(0, load) : 0;
    w.squeeze = squeeze;
    w.surface = g.surface;
    w.at[0] = cx; w.at[1] = g.y; w.at[2] = cz;
  }
  for (const [i, j, axle] of [[0, 1, 0], [2, 3, 1]] as const) {
    const roll = (gap[i] - gap[j]) * s.bar[axle];
    if (car.wheels[i].onGround) car.wheels[i].load = Math.max(0, car.wheels[i].load + roll);
    if (car.wheels[j].onGround) car.wheels[j].load = Math.max(0, car.wheels[j].load - roll);
  }

  // Stability help brakes single wheels when the car turns more or less than the driver asks for.
  const yaw = wx * ux + wy * uy + wz * uz;
  let yawBrake = 0;
  if (help.stability && speed > 7) {
    const wantYaw = clamp((speed * Math.tan(steerAngle)) / (wheelbase * (1 + speed * speed * 0.0022)), -(s.grip[0] * G * 0.92) / speed, (s.grip[0] * G * 0.92) / speed);
    const slideAngle = Math.atan2(vx * lx + vy * ly + vz * lz, speed);
    yawBrake = clamp((yaw - wantYaw) * 0.55 + (Math.abs(slideAngle) > 0.1 ? -slideAngle * 0.8 : 0), -0.6, 0.6);
    if (Math.abs(yaw - wantYaw) < 0.12 && Math.abs(slideAngle) < 0.1) yawBrake = 0;
  }

  // ---- tyres ----
  const meanSpin = driven.map((i) => car.wheels[i].spin);
  for (let i = 0; i < 4; i++) {
    const w = car.wheels[i], g = normal[i], m = mounts[i];
    const front = i < 2, axle = front ? 0 : 1, left = i % 2 === 0;
    const bent = car.harm.suspension[i] * 0.045 * (left ? -1 : 1);
    let angle = bent;
    if (front) {
      // The inner wheel turns further, as on a real car.
      const t = Math.tan(steerAngle);
      angle += Math.abs(t) < 1e-5 ? steerAngle : Math.atan(wheelbase / (wheelbase / t - (left ? 0.5 : -0.5) * s.track));
    }
    w.steer = angle;
    const surf = SURFACES[g.surface];
    const isDriven = driven.includes(i);
    // Torques on this wheel
    let turn = isDriven ? toWheels / driven.length : 0;
    if (isDriven) {
      const mate = i % 2 === 0 ? i + 1 : i - 1;
      const lock = s.diff * 260 + 14;
      turn += clamp((meanSpin[driven.indexOf(mate)] - meanSpin[driven.indexOf(i)]) * lock * 0.5, -s.diff * 900 - 25, s.diff * 900 + 25);
    }
    let pedal = brake;
    if (help.abs && speed > 2.5 && w.slip < -s.peak[0] * 1.15) pedal *= clamp(1 - (-w.slip / s.peak[0] - 1.15) * 1.8, 0.05, 1);
    let stop = pedal * s.brake * (front ? s.bias : 1 - s.bias) * 0.5;
    if (!front) stop += input.handbrake * s.brake * 0.42;
    if (yawBrake !== 0) stop += Math.max(0, yawBrake * (left ? -1 : 1)) * s.brake * (front ? 0.3 : 0.16);
    const inertia = 0.55 + s.radius * s.radius * 6 + (isDriven ? reflected / driven.length : 0);
    let force = 0, across = 0;
    if (w.onGround && w.load > 1) {
      // Forward and left directions of the wheel, laid onto the ground.
      const c = Math.cos(angle), sn = Math.sin(angle);
      let ax = fx * c + lx * sn, ay = fy * c + ly * sn, az = fz * c + lz * sn;
      const d = ax * g.nx + ay * g.ny + az * g.nz;
      ax -= d * g.nx; ay -= d * g.ny; az -= d * g.nz;
      const al = 1 / Math.max(1e-6, Math.hypot(ax, ay, az));
      ax *= al; ay *= al; az *= al;
      const bx = g.ny * az - g.nz * ay, by = g.nz * ax - g.nx * az, bz = g.nx * ay - g.ny * ax;
      // Contact point relative to the centre of mass
      const down = s.rest[axle] - w.squeeze + s.radius;
      const kx = m[0] - ux * down, ky = m[1] - uy * down, kz = m[2] - uz * down;
      const cvx = vx + wy * kz - wz * ky, cvy = vy + wz * kx - wx * kz, cvz = vz + wx * ky - wy * kx;
      const along = cvx * ax + cvy * ay + cvz * az;
      const sideways = cvx * bx + cvy * by + cvz * bz;
      const ref = Math.max(Math.abs(along), 3);
      const wetness = clamp(g.water / 0.0025, 0, 1);
      const film = clamp(g.water / 0.006, 0, 1);
      const float = clamp((Math.abs(along) - (17 + 9 * s.tread)) / 22, 0, 1) * film * (1 - 0.45 * s.tread);
      const warm = 1 - 0.13 * clamp(Math.abs(w.heat - 82) / 60, 0, 1) ** 1.5;
      let mu = s.grip[axle] * warm * (1 - 0.13 * (w.load / s.designLoad - 1));
      mu *= surf.grip + (surf.loose ? surf.loose * (s.loose - 0.35) * 0.22 : 0);
      mu *= 1 - wetness * (surf.loose ? 0.08 : 0.34 - 0.16 * s.tread);
      mu = Math.max(0.08, mu * (1 - 0.8 * float));
      const px0 = s.peak[0] * (1 + surf.loose * 1.6), py0 = s.peak[1] * (1 + surf.loose * 1.4);
      const slideShare = s.slide + surf.loose * (0.96 - s.slide);
      const most = mu * w.load;
      const sy = -sideways / ref / py0;
      // The wheel turns against its own grip. Solved half ahead, because this is the stiffest part of the car.
      let spin = w.spin;
      const h = dt / 4;
      let sx = 0;
      for (let k = 0; k < 4; k++) {
        sx = (spin * s.radius - along) / ref / px0;
        const r = Math.hypot(sx, sy) || 1e-6;
        const f = (most * gripCurve(r, slideShare) * sx) / r;
        const stiff = (most * 1.95 * s.radius) / (ref * px0) * (r > 1 ? 0.25 : 1);
        const free = spin + ((turn - f * s.radius) * h) / inertia / (1 + (h / inertia) * s.radius * stiff);
        const hold = (stop * h) / inertia / (1 + (h / inertia) * s.radius * stiff);
        spin = free > hold ? free - hold : free < -hold ? free + hold : 0;
      }
      w.spin = spin;
      sx = (spin * s.radius - along) / ref / px0;
      const r = Math.hypot(sx, sy) || 1e-6;
      const grip = most * gripCurve(r, slideShare);
      force = (grip * sx) / r;
      across = (grip * sy) / r;
      w.slip = sx * px0;
      w.slide = sideways;
      w.strain = r;
      const resist = surf.roll * s.roll * w.load * clamp(along / 1.5, -1, 1) + (g.water > 0.004 ? 2200 * g.water * along : 0);
      const long = force - resist;
      const nx = g.nx * w.load + ax * long + bx * across, ny = g.ny * w.load + ay * long + by * across, nz = g.nz * w.load + az * long + bz * across;
      F[0] += nx; F[1] += ny; F[2] += nz;
      T[0] += ky * nz - kz * ny; T[1] += kz * nx - kx * nz; T[2] += kx * ny - ky * nx;
      const rub = (Math.abs(force * w.slip * ref) + Math.abs(across * sideways)) / 1000;
      w.heat += (rub * 0.75 + Math.abs(along) * 0.045 - (w.heat - 22) * (0.028 + 0.0011 * Math.abs(along) + wetness * 0.05)) * dt;
    } else {
      const free = w.spin + (turn * dt) / inertia;
      const hold = (stop * dt) / inertia;
      w.spin = free > hold ? free - hold : free < -hold ? free + hold : 0;
      w.slip = w.slide = w.strain = 0;
    }
    w.fx = force;
    w.fy = across;
    w.angle = (w.angle + w.spin * dt) % (Math.PI * 2);
  }

  // ---- air ----
  const dragForce = 0.6 * (s.drag * (1 + 0.35 * car.harm.body)) * total;
  F[0] -= dragForce * vx; F[1] -= dragForce * vy * 0.6; F[2] -= dragForce * vz;
  const q = 0.6 * speed * speed;
  for (const [axle, z] of [[0, s.a], [1, -s.b]] as const) {
    const d = -q * s.lift[axle];
    F[0] += ux * d; F[1] += uy * d; F[2] += uz * d;
    // moment of a force along the car's up axis at distance z in front of the centre
    T[0] += fy * z * uz * d - fz * z * uy * d;
    T[1] += fz * z * ux * d - fx * z * uz * d;
    T[2] += fx * z * uy * d - fy * z * ux * d;
  }
  return push;
}

const scratch: GroundPoint[] = [0, 1, 2, 3].map(() => ({ ...point }));
const scratchMounts: Vec[] = [[0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0]];

function wantGear(car: Car, gear: number) {
  if (car.shifting > 0) return;
  let g = Math.max(-1, Math.min(car.spec.gears.length, gear));
  if (gear === car.gear) return;
  if (g < 0 && car.wheels[2].spin * car.spec.radius > 3) g = 0;
  car.wanted = g;
  car.shifting = car.spec.shiftTime;
  car.locked = false;
}

export const rpmOf = (car: Car) => car.engine * RPM;
