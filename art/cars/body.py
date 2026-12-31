"""Builds a car from a sheet of numbers: shell, doors, bonnet, boot, glass, lamps, bumpers, cabin."""
import numpy as np

from kernel import *


class Body:
    def __init__(self, c):
        self.c = c
        g = c["green"]
        W, T, Zc = curve(c["width"]), curve(c["top"]), curve(c["crease"])
        N, R = c["nose"], c["tail"]
        rad = c["round"]
        arches = c["arches"]

        def lower(x, y, z):
            a = np.abs(y)
            w = W(x)
            for ax, az, ar in arches:
                d = np.sqrt((x - ax) ** 2 + (z - az) ** 2) - ar
                w = w + c["flare"] * np.exp(-((d - 0.01) / c.get("flare_soft", 0.05)) ** 2) * (z > 0.1)
            up = a - (w - c["tilt"] * (z - Zc(x)) - c.get("belly", 0.2) * np.maximum(z - Zc(x), 0) ** 2)
            tuck = np.maximum(c["tuck_from"] - z, 0)
            down = a - (w + c["under"] * (z - Zc(x)) - c["tuck"] * tuck * tuck)
            s = smax(up, down, rad["crease"])
            top = z - T(x) + c["crown"] * a * a
            if "hump" in c:
                top = top + c["hump"](x, a)
            nose = x - (N["x"] - N["slant"] * (z - N["z"]) - N["curve"] * (z - N["z"]) ** 2) + N["bow"] * a ** 2.4
            tail = -x - (R["x"] - R["slant"] * (z - R["z"]) - R["curve"] * (z - R["z"]) ** 2) + R["bow"] * a ** 2.4
            f = smax(top, s, rad["top_side"])
            f = smax(f, smax(nose, tail, 0), rad["ends"])
            return smax(f, c["floor"] - z, 0.04)

        Zr, Gw = curve(g["roof"]), curve(g["width"])

        def slope(x, z, base, top, bow, a, front):
            (x0, z0), (x1, z1) = base, top
            l = np.hypot(x1 - x0, z1 - z0)
            nx, nz = abs(z1 - z0) / l * front, abs(x1 - x0) / l
            return (x - x0) * nx + (z - z0) * nz + bow * a * a

        def green(x, y, z):
            a = np.abs(y)
            k = z - g["belt"]
            s = a - (Gw(x) - g["lean"] * k - g["barrel"] * k * k)
            roof = z - Zr(x) + g["crown"] * a * a
            ws = slope(x, z, *g["screen"], g["screen_bow"], a, 1)
            rs = slope(x, z, *g["rear"], g["rear_bow"], a, -1)
            f = smax(roof, s, g["round_side"])
            f = smax(f, ws, g["round_screen"])
            f = smax(f, rs, g["round_rear"])
            a24 = R["bow"] * a ** 2.4
            f = smax(f, -x - (R["x"] - R["slant"] * (z - R["z"]) - R["curve"] * (z - R["z"]) ** 2) + a24, 0.03)
            return smax(f, g["belt"] - 0.12 - z, 0)

        cut = c.get("cut")
        self.lower, self.green = (lambda x, y, z: smax(lower(x, y, z), -cut(x, y, z), 0.02)) if cut else lower, green
        whole = lambda x, y, z: smin(lower(x, y, z), green(x, y, z), rad["join"] + rad.get("join_rear", 0) * np.clip((rad.get("join_from", -9) - x) / 0.25, 0, 1))
        self.f = (lambda x, y, z: smax(whole(x, y, z), -cut(x, y, z), 0.02)) if cut else whole
        low, high = c["box"]
        self.shell = solid(self.f, low, high, c.get("h", 0.0125))
        self.parts = {}
        self.pivot = {}

    # -- cutting --
    def take(self, s, gap=0.0045, mesh=None, seal=True):
        m = self.shell if mesh is None else mesh
        if gap and seal:
            ring, _ = clip(m, lambda v, n: np.abs(s(v, n)) - 0.02, self.f)
            self.put("shell", "under", Mesh(ring.v - ring.n * 0.013, ring.n, ring.t))
        panel, rest = clip(m, shifted(s, -gap / 2), self.f)
        if gap:
            _, rest = clip(rest, shifted(s, gap / 2), self.f)
        if mesh is None:
            self.shell = rest
            return panel
        return panel, rest

    def put(self, name, material, *meshes):
        d = self.parts.setdefault(name, {})
        for m in meshes:
            if m is not None and len(m.t):
                d[material] = join(d.get(material), m)

    def glass(self, panel, s, name, seal=0.014, seal_material="rubber", material="glass", out=0.002):
        """A pane with a rubber or chrome frame, set into a panel. Returns the panel with its hole."""
        pane, panel = self.take(s, 0, panel)
        inner, ring = clip(pane, shifted(s, -seal), self.f)
        self.put(name, material, Mesh(inner.v - inner.n * 0.003, inner.n, inner.t))
        self.put(name, seal_material, hem(Mesh(ring.v + ring.n * out, ring.n, ring.t), 0.003, 0.012))
        return panel

    def strip(self, mesh, s, name, material, out=0.008, r=0.004, base=None):
        band, _ = clip(mesh, s, base or self.f)
        self.put(name, material, hem(Mesh(band.v + band.n * out, band.n, band.t), r, out + 0.004))

    def lamp(self, s, name, material, bowl="reflector", deep=0.05, gap=0.004, mesh=None):
        """The lens is the bodywork itself in another material, with a reflector behind it."""
        if mesh is None:
            lens = self.take(s, gap)
            rest = None
        else:
            lens, rest = self.take(s, gap, mesh)
        self.put(name, material, hem(lens, 0.003, 0.01))
        if bowl:
            depth = np.clip(-s(lens.v, lens.n), 0, deep * 0.8) + 0.012
            self.put(name, bowl, Mesh(lens.v - lens.n * depth[:, None], lens.n, lens.t))
        return rest

    def recess(self, s, name, material, deep=0.03, gap=0.0):
        hole = self.take(s, gap)
        self.put(name, material, Mesh(hole.v - hole.n * deep, hole.n, hole.t))
        return hole

    def on_side(self, x, z, sign=1, f=None):
        """The point of the bodywork at the side, with its normal."""
        f = f or self.f
        y = np.linspace(0.2, 1.2, 4000)
        d = f(np.full_like(y, x), y, np.full_like(y, z))
        v = np.array([[x, y[np.argmax(d > 0)], z]])
        v, n = settle(f, v)
        return v[0] * [1, sign, 1], n[0] * [1, sign, 1]

    def bumper(self, name, material, z, half, reach, out=0.045, front=True, r=0.03, stop=0.6, f=None):
        base = f or self.lower
        sgn = 1 if front else -1
        lim = reach

        def fb(x, y, zz):
            a = smax(base(x, y, zz) - out, np.abs(zz - z) - half, r)
            return smax(a, lim - sgn * x, 0.03)

        low, high = self.c["box"]
        lo = [reach - 0.02, low[1] - out, z - half - 0.01] if front else [low[0] - out - 0.02, low[1] - out, z - half - 0.01]
        hi = [high[0] + out + 0.02, high[1] + out, z + half + 0.01] if front else [-reach + 0.02, high[1] + out, z + half + 0.01]
        m = solid(fb, lo, hi, 0.0125)
        keep = base(*m.v.T) > -0.012
        m = Mesh(m.v, m.n, m.t[keep[m.t].any(1)]).used()
        self.put(name, material, m)
        return fb

    def wells(self, radius, inner):
        for ax, az, _ in self.c["arches"]:
            for sign in (1, -1):
                y0 = self.c["track"] + 0.115
                m = lathe([(radius, y) for y in np.linspace(y0, inner, 26)] + [(radius, inner), (0.05, inner)], 64, normals=[(-1, 0)] * 26 + [(0, 1), (0, 1)])
                m = Mesh(m.v + [ax, 0, az], m.n, m.t)
                if sign < 0:
                    m = m.mirrored()
                hidden = (self.f(*m.v.T) < -0.003) & (m.v[:, 2] > self.c["floor"] - 0.01)
                keep = hidden[m.t].all(1)
                self.put("shell", "under", Mesh(m.v, m.n, m.t[keep]).used())


def rounded_block(c, h, r, res=0.012):
    c, h = np.array(c, float), np.array(h, float)
    return solid(lambda x, y, z: box(x, y, z, c, h, r), c - h, c + h, res)


def seat(x, y, z, width=0.25, back=0.56, rest=True, lean=0.36, res=0.016, bolster=0.03):
    """A bucket seat. Returns the cloth and the piping-free sides as one mesh."""
    c, s = np.cos(lean), np.sin(lean)

    def f(px, py, pz):
        a = np.abs(py - y)
        X, Z = px - x, pz - z
        cushion = box(X, a, Z + 0.10 * X - bolster * np.clip((a - 0.13) / 0.1, 0, 1), (0.02, 0, 0.0), (0.25, width, 0.075), 0.055)
        u, w = (X + 0.20) * c + (Z - 0.02) * s, -(X + 0.20) * s + (Z - 0.02) * c
        thick = 0.055 + bolster * np.clip((a - 0.12) / 0.1, 0, 1)
        taper = width - 0.05 * np.clip(w / back, 0, 1)
        b = box(u, a / taper * width, w, (0, 0, back / 2), (thick, width, back / 2), 0.05)
        out = smin(cushion, b, 0.03)
        if rest:
            out = smin(out, box(u, a, w, (0.0, 0, back + 0.09), (0.045, 0.125, 0.075), 0.04), 0.02)
        return out - 0.004 * np.cos(np.clip(a, 0, 0.12) * 78) * (a < 0.12)

    m = solid(f, (x - 0.62, y - width - 0.02, z - 0.12), (x + 0.32, y + width + 0.02, z + back + 0.24), res)
    return m


def steering_wheel(c, tilt=0.42, radius=0.185):
    cs, sn = np.cos(tilt), np.sin(tilt)

    def f(x, y, z):
        X, Y, Z = x - c[0], y - c[1], z - c[2]
        u, w = X * cs + Z * sn, -X * sn + Z * cs
        r = np.sqrt(Y * Y + w * w)
        ring = np.sqrt((r - radius) ** 2 + u * u) - 0.0145
        hub = box(u, Y, w, (0.012, 0, -0.01), (0.022, 0.058, 0.045), 0.02)
        sp = [capsule(u, Y, w, (0.012, 0, -0.01), (0, radius * np.sin(t), radius * np.cos(t)), 0.012) for t in (1.75, -1.75, np.pi)]
        out = hub
        for q in sp:
            out = smin(out, q, 0.02)
        return smin(ring, out, 0.012)

    k = radius + 0.03
    m = solid(f, (c[0] - 0.12, c[1] - k, c[2] - k), (c[0] + 0.12, c[1] + k, c[2] + k), 0.008)
    m2 = solid(lambda x, y, z: capsule(x, y, z, (c[0] + 0.02, c[1], c[2] - 0.005), (c[0] + 0.42, c[1], c[2] - 0.2), 0.028), (c[0] - 0.02, c[1] - 0.04, c[2] - 0.25), (c[0] + 0.45, c[1] + 0.04, c[2] + 0.04), 0.012)
    return m, m2
