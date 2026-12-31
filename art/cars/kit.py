"""Things that are bolted to any car: engines, spoilers, bucket seats, cages, lamps."""
from common import *


def tube(points, r, h=0.008):
    pts = [np.array(p, float) for p in points]
    lo, hi = np.min(pts, 0) - r - 0.01, np.max(pts, 0) + r + 0.01

    def f(x, y, z):
        d = 9.0
        for a, c in zip(pts, pts[1:]):
            d = smin(d, capsule(x, y, z, a, c, r), r * 0.4) if not np.isscalar(d) else capsule(x, y, z, a, c, r)
        return d

    return solid(f, lo, hi, h)


def cyl(c, axis, r, half, e=0.004, turns=32):
    """A turned part along an axis (0 x, 1 y, 2 z)."""
    p = [(0, half), (r - e, half), (r, half - e), (r, half - e), (r, -half + e), (r - e, -half), (r - e, -half), (0, -half)]
    m = lathe(p, turns)
    if axis == 1:
        v, n = m.v, m.n
        t = m.t
    elif axis == 0:
        v, n, t = m.v[:, [1, 0, 2]], m.n[:, [1, 0, 2]], m.t[:, ::-1]
    else:
        v, n, t = m.v[:, [0, 2, 1]], m.n[:, [0, 2, 1]], m.t[:, ::-1]
    return Mesh(v + np.array(c), n, t)


def straight(count):
    """An upright engine, front at +x, made of real shapes: sump, block, head, cover, belt, exhaust, carburettor."""
    pitch = 0.093
    L = pitch * count / 2 + 0.035
    out = {}

    def put(m, *meshes):
        out[m] = join(out.get(m), *meshes)

    block = solid(lambda x, y, z: smin(box(x, y, z, (0, 0, 0.20), (L, 0.115, 0.13), 0.02), box(x, y, z, (-L + 0.03, 0, 0.17), (0.05, 0.17, 0.16), 0.05), 0.03) - 0.006 * np.cos(np.clip(np.abs(((x + 9) / pitch) % 1 - 0.5), 0, 0.5) * 6.28) * (z > 0.12) * (z < 0.30), (-L - 0.04, -0.2, 0), (L + 0.03, 0.2, 0.36), 0.010)
    put("iron", block)
    put("steel", rounded_block((0.02, 0, 0.035), (L - 0.04, 0.10, 0.045), 0.025, 0.012))
    put("alloy", rounded_block((0, 0, 0.375), (L, 0.105, 0.05), 0.012, 0.010))
    cover = solid(lambda x, y, z: box(x, y, z, (0, 0, 0.455), (L - 0.012, 0.078, 0.045), 0.028) - 0.003 * (np.cos(np.clip(y / 0.06, -1, 1) * 3.1416 * 4) > 0.3) * (z > 0.485), (-L, -0.10, 0.40), (L, 0.10, 0.52), 0.007)
    put("caliper", cover)
    put("chrome", cyl((L - 0.075, 0, 0.51), 2, 0.024, 0.014))
    for k in range(count):
        x = (k - (count - 1) / 2) * pitch
        put("blackTrim", cyl((x, -0.105, 0.40), 1, 0.012, 0.035, turns=12))
        put("rubber", tube([(x, -0.14, 0.40), (x + 0.02, -0.165, 0.43), (0.0 + x * 0.35, -0.175, 0.44)], 0.0045, 0.006))
        put("iron", tube([(x, 0.10, 0.385), (x, 0.165, 0.375), (x * 0.75, 0.185, 0.31), (-L * 0.45, 0.185, 0.20), (-L * 0.75, 0.16, 0.05)], 0.019, 0.010))
        put("alloy", tube([(x, -0.10, 0.36), (x, -0.17, 0.355)], 0.019, 0.010))
    put("alloy", rounded_block((0, -0.185, 0.355), (L - 0.05, 0.028, 0.028), 0.02, 0.009))
    put("blackTrim", cyl((0.0, -0.17, 0.445), 2, 0.027, 0.032, turns=20))
    # belt, pulleys, fan
    f = L + 0.03
    for y, z, r in ((0, 0.10, 0.062), (0, 0.30, 0.052), (0.14, 0.33, 0.034)):
        put("steel", cyl((f, y, z), 0, r, 0.012, turns=28))
    belt = solid(lambda x, y, z: smax(np.abs(np.minimum(np.minimum(capsule(x * 0 + 0, y, z, (0, 0, 0.10), (0, 0, 0.30), 0.058), capsule(x * 0, y, z, (0, 0, 0.30), (0, 0.14, 0.33), 0.036)), capsule(x * 0, y, z, (0, 0, 0.10), (0, 0.13, 0.32), 0.036))) - 0.004, np.abs(x - f) - 0.008, 0.002), (f - 0.02, -0.09, 0.02), (f + 0.02, 0.20, 0.40), 0.006)
    put("rubber", belt)
    put("alloy", cyl((L - 0.03, 0.14, 0.33), 0, 0.052, 0.045))
    a = np.linspace(0, 2 * np.pi, 6, endpoint=False)
    for t in a:
        put("plastic", rounded_block((f + 0.035, 0.075 * np.cos(t), 0.30 + 0.075 * np.sin(t)), (0.004, 0.018 + 0.05 * abs(np.cos(t)), 0.018 + 0.05 * abs(np.sin(t))), 0.003, 0.0075))
    put("rubber", tube([(L - 0.02, 0.0, 0.42), (L + 0.05, 0.04, 0.45), (L + 0.12, 0.05, 0.40)], 0.018, 0.009))
    return out


def filter_round(out, c, r=0.105, h=0.026):
    out["chrome"] = join(out.get("chrome"), cyl((c[0], c[1], c[2] + h), 2, r, 0.007, turns=48), cyl((c[0], c[1], c[2] + h + 0.012), 2, 0.012, 0.010, turns=12))
    out["cloth"] = join(out.get("cloth"), cyl(c, 2, r - 0.012, h, turns=48))
    out["blackTrim"] = join(out.get("blackTrim"), cyl((c[0], c[1], c[2] - h), 2, r, 0.007, turns=48))


def eight():
    out = {}
    L = 0.27

    def put(m, *meshes):
        out[m] = join(out.get(m), *meshes)

    put("iron", solid(lambda x, y, z: smin(box(x, y, z, (0, 0, 0.16), (L, 0.12, 0.10), 0.03), smax(np.abs(np.abs(y) * 0.707 - (z - 0.13) * 0.707) - 0.085, np.maximum(np.abs(x) - L, np.abs(y) * 0.707 + (z - 0.13) * 0.707 - 0.24), 0.02), 0.02), (-L - 0.03, -0.30, 0.02), (L + 0.03, 0.30, 0.42), 0.011))
    for s in (1, -1):
        def turned(x, y, z, c, h, r):
            u, w = (s * y + z - 0.13) * 0.7071, (-s * y + z - 0.13) * 0.7071
            return box(x, w, u, c, h, r)
        put("alloy", solid(lambda x, y, z: turned(x, y, z, (0, 0, 0.255), (L, 0.082, 0.032), 0.01), (-L - 0.02, -0.34, 0.15), (L + 0.02, 0.34, 0.45), 0.010))
        put("caliper", solid(lambda x, y, z: turned(x, y, z, (0, 0, 0.315), (L - 0.015, 0.062, 0.038), 0.026), (-L - 0.02, -0.38, 0.18), (L + 0.02, 0.38, 0.50), 0.009))
        for k in range(4):
            x = (k - 1.5) * 0.125
            put("iron", tube([(x, 0.225 * s, 0.26), (x, 0.30 * s, 0.22), (x * 0.6 - 0.05, 0.31 * s, 0.12), (-0.24, 0.27 * s, 0.03)], 0.019, 0.011))
            put("rubber", tube([(x, 0.255 * s, 0.30), (x + 0.03, 0.22 * s, 0.42), (-0.17, 0.05 * s, 0.44)], 0.0045, 0.0065))
    put("alloy", rounded_block((0, 0, 0.335), (L - 0.04, 0.10, 0.04), 0.03, 0.011), rounded_block((0.02, 0, 0.39), (0.085, 0.075, 0.035), 0.02, 0.010))
    put("steel", rounded_block((0.02, 0, 0.035), (L - 0.05, 0.11, 0.045), 0.03, 0.012))
    put("blackTrim", cyl((-0.21, 0, 0.42), 2, 0.05, 0.045))
    filter_round(out, (0.02, 0, 0.455), 0.155, 0.028)
    f = L + 0.03
    for y, z, r in ((0, 0.10, 0.075), (0, 0.30, 0.06), (0.17, 0.34, 0.036)):
        put("steel", cyl((f, y, z), 0, r, 0.014))
    put("rubber", solid(lambda x, y, z: smax(np.abs(np.minimum(capsule(x * 0, y, z, (0, 0, 0.10), (0, 0, 0.30), 0.066), capsule(x * 0, y, z, (0, 0, 0.20), (0, 0.17, 0.34), 0.038))) - 0.004, np.abs(x - f) - 0.009, 0.002), (f - 0.02, -0.1, 0.01), (f + 0.02, 0.24, 0.42), 0.0065))
    put("alloy", cyl((L - 0.03, 0.17, 0.34), 0, 0.055, 0.05))
    return out


def turbo():
    spiral = lathe([(0.03, 0.05), (0.05, 0.05), (0.05, 0.05), (0.09, 0.03), (0.098, 0.0), (0.09, -0.03), (0.05, -0.045), (0.03, -0.045)], 40)
    return {"alloy": join(spiral, tube([(0.0, 0.0, 0.085), (0.10, 0.0, 0.085), (0.17, 0, 0.06)], 0.026, 0.009)), "iron": join(Mesh(spiral.v * 0.9 + [0, 0.105, 0], spiral.n, spiral.t), cyl((0, 0.055, 0), 1, 0.04, 0.05))}


def wing(width=1.0):
    def foil(x, y, z):
        c = 0.13
        t = np.clip((0.13 - x) / 0.26, 0, 1)
        camber = 0.10 * t * t - 0.01
        return smax(np.abs(z - 0.235 - camber) - 0.013 * np.sqrt(np.clip(1 - t, 0.04, 1)) - 0.002, np.maximum(np.abs(x) - c, np.abs(y) - width), 0.004)
    out = {"blackTrim": solid(foil, (-0.15, -width - 0.02, 0.20), (0.15, width + 0.02, 0.36), 0.0095)}
    for s in (1, -1):
        out["blackTrim"] = join(out["blackTrim"], solid(lambda x, y, z: smax(box(x, y, z, (-0.01, s * width, 0.265), (0.155, 0.006, 0.075), 0.004), -9 + x * 0, 0.001), (-0.18, s * width - 0.02, 0.18), (0.16, s * width + 0.02, 0.36), 0.007))
        out["alloy"] = join(out.get("alloy"), solid(lambda x, y, z: smax(np.abs(y - s * width * 0.62) - 0.006, np.maximum(np.abs(x + 0.02 + (z - 0.12) * 0.15) - 0.05, np.abs(z - 0.12) - 0.13), 0.004), (-0.12, s * width * 0.62 - 0.02, -0.02), (0.08, s * width * 0.62 + 0.02, 0.27), 0.007))
    return out


def lip(width=1.0, up=0.022, long=0.05):
    return {"blackTrim": solid(lambda x, y, z: smax(np.abs(z - up * np.clip((0.04 - x) / long, 0, 1) ** 1.5) - 0.007, np.maximum(np.abs(x) - long, np.abs(y) - width - 0.02 + 0.2 * np.clip(-x, 0, 1)), 0.006), (-long - 0.02, -width - 0.04, -0.02), (long + 0.02, width + 0.04, up + 0.04), 0.0085)}


def duck(width=1.0):
    def f(x, y, z):
        t = np.clip((0.16 - x) / 0.26, 0, 1)
        top = 0.075 * t ** 1.8 * np.clip((width - np.abs(y)) / 0.12, 0, 1) ** 0.6
        return smax(z - top - 0.004, np.maximum(np.maximum(-z - 0.03, np.abs(x - 0.03) - 0.13), np.abs(y) - width), 0.012)
    return {"paint": solid(f, (-0.13, -width - 0.02, -0.05), (0.19, width + 0.02, 0.10), 0.0095)}


def bucket():
    def f(x, y, z):
        a = np.abs(y)
        lean = 0.30
        X, Z = x, z
        c, s = np.cos(lean), np.sin(lean)
        tray = smax(box(X, a, Z, (0.03, 0, 0.0), (0.25, 0.235, 0.085), 0.06), -box(X, a, Z, (0.06, 0, 0.055), (0.25, 0.185, 0.085), 0.05), 0.02)
        u, w = (X + 0.17) * c + (Z - 0.02) * s, -(X + 0.17) * s + (Z - 0.02) * c
        wide = 0.245 - 0.07 * np.clip((w - 0.38) / 0.3, 0, 1) + 0.02 * np.exp(-((w - 0.36) / 0.09) ** 2)
        back = smax(box(u, a, w, (0.02, 0, 0.36), (0.085, 0.27, 0.40), 0.06), a - wide, 0.03)
        back = smax(back, -box(u, a, w, (0.085, 0, 0.36), (0.085, 0.185, 0.36), 0.06), 0.02)
        for zz in (0.60,):
            back = smax(back, -(np.sqrt(((a - 0.085) / 1.5) ** 2 + (w - zz) ** 2) - 0.022), 0.01)
        return smin(tray, back, 0.03)
    shell = solid(f, (-0.50, -0.30, -0.12), (0.32, 0.30, 0.86), 0.0115)
    belts = join(*[tube([(-0.235, s * 0.085, 0.60), (-0.10, s * 0.075, 0.42), (-0.02, s * 0.06, 0.20), (0.06, s * 0.04, 0.09)], 0.011, 0.008) for s in (1, -1)])
    return {"cloth": shell, "caliper": belts}


def cage(half=0.5, high=0.95):
    pts = lambda s: [(0, s * half, 0), (0, s * half, high * 0.55), (0, s * half * 0.90, high * 0.93), (0, s * half * 0.72, high), (0, 0, high)]
    parts = [tube(pts(s), 0.021, 0.0095) for s in (1, -1)]
    parts += [tube([(0, s * half * 0.8, high * 0.95), (-0.62, s * half * 0.8, 0.30)], 0.019, 0.0095) for s in (1, -1)]
    parts += [tube([(0, half * 0.99, high * 0.5), (0, -half * 0.99, high * 0.5)], 0.018, 0.0095), tube([(0, half * 0.95, 0.06), (0, -half * 0.75, high * 0.95)], 0.018, 0.0095)]
    return {"caliper": join(*parts)}


def lamps():
    out = {}
    for y in (-0.30, -0.10, 0.10, 0.30):
        shell = lathe([(0.0, -0.075), (0.05, -0.065), (0.075, -0.03), (0.082, 0.0), (0.082, 0.012), (0.076, 0.012), (0.076, 0.004)], 32)
        out["blackTrim"] = join(out.get("blackTrim"), Mesh(np.stack([shell.v[:, 1], shell.v[:, 0] + y, shell.v[:, 2] + 0.09], 1), shell.n[:, [1, 0, 2]], shell.t[:, ::-1]))
        out["lensClear"] = join(out.get("lensClear"), cyl((0.006, y, 0.09), 0, 0.077, 0.004))
        bowl = lathe([(0.0, -0.05), (0.04, -0.045), (0.074, 0.0)], 32)
        out["reflector"] = join(out.get("reflector"), Mesh(np.stack([bowl.v[:, 1], bowl.v[:, 0] + y, bowl.v[:, 2] + 0.09], 1), -bowl.n[:, [1, 0, 2]], bowl.t))
    out["blackTrim"] = join(out["blackTrim"], tube([(-0.02, -0.42, 0.0), (-0.02, 0.42, 0.0)], 0.014), tube([(-0.02, 0.42, 0.0), (-0.02, 0.42, -0.06)], 0.012), tube([(-0.02, -0.42, 0.0), (-0.02, -0.42, -0.06)], 0.012))
    return out


def build(g):
    four, six = straight(4), straight(6)
    filter_round(four, (0.0, -0.17, 0.505), 0.105)
    filter_round(six, (0.08, -0.17, 0.505), 0.085); filter_round(six, (-0.10, -0.17, 0.505), 0.085)
    g.add("engine-four", four); g.add("engine-six", six); g.add("engine-eight", eight())
    g.add("turbo", turbo()); g.add("spoiler-wing", wing()); g.add("spoiler-lip", lip()); g.add("spoiler-duck", duck())
    g.add("seat-bucket", bucket()); g.add("cage", cage()); g.add("lamps-rally", lamps())
    w, _ = steering_wheel((0, 0, 0), radius=0.158)
    g.add("wheel-sport", {"leather": w})
    for name, r, twin in (("pipe-twin", 0.026, True), ("pipe-wide", 0.045, False)):
        out = {}
        for y in ((-0.035, 0.035) if twin else (0,)):
            m = lathe([(r - 0.004, -0.10), (r - 0.004, 0.03), (r, 0.032), (r + 0.002, 0.028), (r, -0.10)], 32)
            out["chrome"] = join(out.get("chrome"), Mesh(np.stack([-m.v[:, 1], m.v[:, 0] + y, m.v[:, 2]], 1), np.stack([-m.n[:, 1], m.n[:, 0], m.n[:, 2]], 1), m.t))
        g.add(name, out)
