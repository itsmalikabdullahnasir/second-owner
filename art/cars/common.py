"""What every car has: arches, doors with glass, mirrors, bumpers, plates, wipers, a cabin."""
from body import *

FRONT = dict(u=(0, 1, 0), w=(0, 0, 1), look=(1, 0, 0))
BACK = dict(u=(0, 1, 0), w=(0, 0, 1), look=(-1, 0, 0))
UP = dict(u=(1, 0, 0), w=(0, 1, 0), look=(0, 0, 1))


def ring(cx, cy, rx, ry=None, n=48):
    t = np.linspace(0, 2 * np.pi, n, endpoint=False)
    return np.stack([cx + rx * np.cos(t), cy + (ry or rx) * np.sin(t)], 1)


def slab(x0, x1, z0, z1, r=0.012):
    return rounded([(x0, z0), (x1, z0), (x1, z1), (x0, z1)], r)


def mirrored_outline(half, r):
    """Half an outline over the bonnet (x, y ≥ 0), closed on the other side."""
    return rounded([*half, *[(x, -y) for x, y in half[-2:0:-1]]], r)


def arches(b, deep=0.42, well=None, inner=0.40):
    for ax, az, r in b.c["arches"]:
        _, b.shell = b.take(both(side(ring(ax, az, r, n=96), 1, least=-9), lambda x, a, z: deep - a), 0, b.shell)
    b.well = (well or b.c["arches"][0][2] + 0.013, inner)


def mirror(b, name, x, z, s, chrome=False, size=1.0, lift=0.045, out=0.105):
    p, n = b.on_side(x, z, s)
    body = "chrome" if chrome else "blackTrim"
    shell, face = clip(rounded_block(p + np.array([0, s * out, lift]), (0.045 * size, 0.088 * size, 0.058 * size), 0.028 * size, 0.008), lambda v, n: -0.02 * size - v[:, 0] + p[0] - 0.02 * size)
    b.put(name, body, shell, rounded_block(p + np.array([0, s * 0.01, lift * 0.3]), (0.035, 0.03, 0.022), 0.012, 0.007))
    if out > 0.12:
        a, c = p + np.array([0, 0, lift * 0.3]), p + np.array([0, s * out, lift])
        lo, hi = np.minimum(a, c) - 0.02, np.maximum(a, c) + 0.02
        b.put(name, body, solid(lambda x, y, z: capsule(x, y, z, a, c, 0.009), lo, hi, 0.005))
    b.put(name, "mirror", face)


def doors(b, door, pane, handle, mirror_at, quarter=None, band=None, seal="rubber", chrome=False, card=None, mirror_kind=None, quarter_out=0.002):
    """door, pane, quarter: outlines on the side (x, z); handle: (x, z); band: list of (x0, x1, z0, z1, node)."""
    for s in (1, -1):
        name = "doorL" if s > 0 else "doorR"
        d = b.take(side(door, s, least=0.12))
        d = b.glass(d, side(pane, s, least=0.12), name, seal_material=seal)
        for x0, x1, z0, z1, node in band or []:
            if node == "door":
                b.strip(d, side([(x0, z0), (x1, z0), (x1, z1), (x0, z1)], s, least=0.3), name, "blackTrim" if not chrome else "chrome")
        b.put(name, "paint", hem(d))
        xs, zs = [p[0] for p in door], [p[1] for p in door]
        belt = min(p[1] for p in pane)
        inner, _ = clip(d, side([(min(xs) + 0.01, min(zs) + 0.02), (max(xs) - 0.02, min(zs) + 0.02), (max(xs) - 0.02, belt - 0.01), (min(xs) + 0.01, belt - 0.01)], s, least=0.2))
        b.put(name, "trim", inner.flipped(0.055))
        b.put(name, "paint", d.flipped(0.016))
        p, n = b.on_side(*handle, s)
        b.put(name, "chrome" if chrome else "blackTrim", rounded_block(p + n * 0.012, (0.075, 0.013, 0.013) if chrome else (0.085, 0.014, 0.017), 0.010, 0.006))
        mirror(b, name, *mirror_at, s, chrome=chrome, **(mirror_kind or {}))
        if quarter is not None:
            b.shell = b.glass(b.shell, side(quarter, s, least=0.12), "shell", seal_material=seal, out=quarter_out)
        for x0, x1, z0, z1, node in band or []:
            if node == "shell":
                b.strip(b.shell, side([(x0, z0), (x1, z0), (x1, z1), (x0, z1)], s, least=0.75), "shell", "blackTrim" if not chrome else "chrome")


def wings(b, outline, limit):
    for s in (1, -1):
        cut = both(side(outline, s, least=-0.4), limit)
        w = b.take(lambda v, n, cut=cut, s=s: np.maximum(cut(v, n), 0.1 - s * v[:, 1]), 0.0035)
        b.put("wingL" if s > 0 else "wingR", "paint", hem(w, depth=0.02))


def flap(b, x, z, s=-1, r=0.06):
    b.put("shell", "paint", hem(b.take(side(ring(x, z, r, r * 0.9, 40), s), 0.004)))


def close(b, floor_at=0.30):
    b.put("shell", "paint", hem(b.shell, depth=0.025))
    inner, _ = clip(b.shell, lambda v, n: floor_at - v[:, 2])
    b.put("shell", "liner", inner.flipped(0.028))
    b.wells(*b.well)


def plate(b, name, x, z, front, lean=0.0, r=0.006):
    s = 1 if front else -1
    b.put(name, "plate", quad((x + s * 0.014, 0, z), (0, s * 0.26, 0), (-s * lean * 0.056, 0, 0.056)))
    b.put(name, "blackTrim", rounded_block((x + s * 0.002, 0, z), (0.009, 0.268, 0.063), r, 0.008))


def wipers(b, base, top, spans, up=0.06):
    d = np.array([top[0] - base[0], 0, top[1] - base[1]]); d = d / np.linalg.norm(d); n = np.array([-d[2] * -1, 0, d[0] * -1])
    for y0, y1 in spans:
        pts = []
        for y in (y0, y1):
            v, m = settle(b.f, np.array([[base[0] + d[0] * up, y, base[1] + d[2] * up]]), 12)
            pts.append(v[0] + m[0] * 0.014)
        a, c = pts
        lo, hi = np.minimum(a, c) - 0.02, np.maximum(a, c) + 0.02
        b.put("shell", "blackTrim", solid(lambda x, y, z: capsule(x, y, z, a, c, 0.006), lo, hi, 0.005))


def pipe(b, x, y, z, r=0.022, long=0.22, name="exhaust", material="steel"):
    m = lathe([(r - 0.005, -0.07), (r - 0.005, long), (r - 0.005, long), (r, long), (r, long), (r, -0.07)], 24)
    b.put(name, material, Mesh(np.stack([-m.v[:, 1] + x + 0.0, m.v[:, 0] + y, m.v[:, 2] + z], 1), np.stack([-m.n[:, 1], m.n[:, 0], m.n[:, 2]], 1), m.t))


def round_lamp(b, name, x, y, z, r, s, ring_material="chrome", lens="lensClear", deep=0.07, bezel=0.012, out=0.004):
    """A round lamp in the bodywork with a ring around it."""
    look = dict(u=(0, s, 0), w=(0, 0, 1), look=(1, 0, 0) if x > 0 else (-1, 0, 0))
    around, _ = clip(b.shell, stencil(ring(y, z, r + bezel), **look, least=0.0), b.f)
    b.lamp(stencil(ring(y, z, r), **look, least=0.0), name, lens, deep=deep)
    ring_, _ = clip(around, lambda v, n: r - np.hypot(v[:, 1] * s - y, v[:, 2] - z))
    b.put(name, ring_material, hem(Mesh(ring_.v + ring_.n * out, ring_.n, ring_.t), 0.004, 0.012))


def cabin(b, dx=0.0, dz=0.0, half=0.655, rear=True, seat_x=-0.10, wood=False, seat_back=0.56, seat_width=0.25, rest=True, floor_z=0.255, wheel_z=0.80, bench=None, wheel_r=0.185, y=0.345):
    T = np.array([dx, 0, dz])
    if bench:
        b.put("seats", "cloth", rounded_block((seat_x + dx, 0, 0.42 + dz), (0.25, half - 0.03, 0.085), 0.05, 0.02), rounded_block((seat_x + dx - 0.27, 0, 0.74 + dz), (0.07, half - 0.03, 0.30), 0.05, 0.02))
    else:
        for s in (1, -1):
            b.put("seats", "cloth", seat(seat_x + dx, y * s, 0.42 + dz, back=seat_back, width=seat_width, rest=rest))
    if rear:
        b.put("seats", "cloth", rounded_block((seat_x + dx - 0.72, 0, 0.45 + dz), (0.22, half - 0.12, 0.075), 0.05, 0.02), rounded_block((seat_x + dx - 0.97, 0, 0.66 + dz), (0.07, half - 0.12, 0.19), 0.05, 0.02))

    def dash(x, y_, z):
        x, z = x - dx, z - dz
        top = box(x, y_, z, (0.66, 0, 0.80), (0.20, half, 0.075), 0.045)
        low = box(x, y_, z, (0.62, 0, 0.66), (0.12, half - 0.035, 0.10), 0.04)
        pod = box(x, y_, z, (0.50, y, 0.865), (0.10, 0.19, 0.055), 0.035)
        d = smin(smin(top, low, 0.05), pod, 0.03)
        d = smax(d, -box(x, y_, z, (0.40, y, 0.862), (0.05, 0.165, 0.038), 0.02), 0.01)
        return smax(d, -box(x, y_, z, (0.47, -0.02, 0.70), (0.05, 0.085, 0.055), 0.015), 0.01)

    m = solid(dash, (0.36 + dx, -half - 0.015, 0.52 + dz), (0.88 + dx, half + 0.015, 0.94 + dz), 0.014)
    if wood:
        front, rest_ = clip(m, both(lambda v, n: np.maximum(n[:, 0] + 0.6, np.abs(v[:, 2] - dz - 0.80) - 0.055), lambda x, a, z: a * 0 - 1))
        b.put("cabin", "wood", front)
        m = rest_
    b.put("cabin", "dash", m)
    b.put("cabin", "gauges", quad((0.448 + dx, y, 0.862 + dz), (0, -0.16, 0), (0, 0, 0.036)))
    b.put("cabin", "radio", quad((0.518 + dx, -0.02, 0.70 + dz), (0, -0.082, 0), (0, 0, 0.052)))
    c = (0.33 + dx, y, wheel_z + dz)
    w, col = steering_wheel(c, radius=wheel_r)
    b.put("steering", "dash", w)
    b.put("cabin", "dash", col)
    b.put("cabin", "carpet", quad((-0.35 + dx, 0, floor_z), (1.12, 0, 0), (0, half, 0)), quad((0.80 + dx, 0, floor_z + 0.3), (0, -half, 0), (0, 0, 0.32)), quad((seat_x + dx - 0.95, 0, floor_z + 0.24), (0, half - 0.05, 0), (0, 0, 0.24)) if not rear else quad((-1.15 + dx, 0, 0.47 + dz), (0.42, 0, 0), (0, half - 0.15, 0)))
    b.put("cabin", "carpet", solid(lambda x, y_, z: box(x, y_, z, (-0.1 + dx, 0, floor_z + 0.035), (0.9, 0.085, 0.075), 0.05), (-1.0 + dx, -0.09, floor_z - 0.05), (0.8 + dx, 0.09, floor_z + 0.115), 0.02))
    k = np.array([0.16 + dx, 0, floor_z + 0.085]); e = np.array([0.12 + dx, 0, floor_z + 0.295])
    b.put("cabin", "dash", solid(lambda x, y_, z: smin(capsule(x, y_, z, k, e, 0.010), np.sqrt((x - e[0]) ** 2 + y_ * y_ + (z - e[2] - 0.015) ** 2) - 0.026, 0.01), (e[0] - 0.04, -0.04, k[2] - 0.02), (k[0] + 0.04, 0.04, e[2] + 0.05), 0.006))
    b.hub = [float(v) for v in c]


def finish(glb, b, order, wheels, driver, mounts):
    for name, mats in b.parts.items():
        for k in ("paint", "plastic"):
            if k in mats:
                mats[k] = unwrap(mats[k])
        glb.add(name, mats, order.get(name, (0, 0, 0)))
    glb.save_info = {"wheels": wheels, "driver": driver, "mounts": mounts}
