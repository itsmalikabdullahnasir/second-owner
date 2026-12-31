"""Pell Minnow: small two-door hatchback, 1984."""
from body import *

SPEC = {
    "box": ((-1.86, -0.92, 0.12), (1.96, 0.92, 1.44)),
    "width": [(-1.80, 0.742), (-1.2, 0.782), (0, 0.795), (1.1, 0.782), (1.75, 0.735), (1.95, 0.72)],
    "top": [(-1.85, 0.865), (-1.0, 0.875), (0.2, 0.90), (0.8, 0.882), (1.3, 0.823), (1.72, 0.742), (1.9, 0.70)],
    "crease": [(-1.85, 0.735), (0, 0.715), (1.9, 0.665)],
    "nose": {"x": 1.835, "z": 0.45, "slant": 0.17, "curve": 0.05, "bow": 0.19},
    "tail": {"x": 1.755, "z": 0.45, "slant": 0.10, "curve": 0.05, "bow": 0.12},
    "round": {"crease": 0.022, "top_side": 0.075, "ends": 0.135, "join": 0.035, "join_rear": 0.10, "join_from": -1.38},
    "arches": [(1.15, 0.285, 0.335), (-1.15, 0.285, 0.335)],
    "flare": 0.016, "flare_soft": 0.045, "tilt": 0.10, "belly": 0.3, "under": 0.035, "tuck_from": 0.46, "tuck": 1.0,
    "crown": 0.075, "floor": 0.165, "track": 0.695,
    "green": {
        "belt": 0.88, "width": [(-1.8, 0.60), (-1.0, 0.695), (0.2, 0.71), (0.9, 0.665)], "lean": 0.27, "barrel": 0.16,
        "roof": [(-1.6, 1.325), (-0.8, 1.385), (-0.1, 1.39), (0.5, 1.33)], "crown": 0.085,
        "screen": ((0.86, 0.87), (0.27, 1.345)), "screen_bow": 0.17, "rear": ((-1.71, 0.88), (-1.42, 1.32)), "rear_bow": 0.09,
        "round_side": 0.085, "round_screen": 0.075, "round_rear": 0.07,
    },
}
WHEELS = {"front": 1.15, "rear": -1.15, "track": 0.695, "radius": 0.285, "rim": 0.165, "width": 0.165}


def build(glb):
    b = Body(SPEC)
    f = b.f
    # Wheel arches
    for ax, az, r in SPEC["arches"]:
        t = np.linspace(0, 2 * np.pi, 96, endpoint=False)
        hole = np.stack([ax + r * np.cos(t), az + r * np.sin(t)], 1)
        _, b.shell = b.take(both(side(hole, 1, least=-9), lambda x, a, z: 0.42 - a), 0, b.shell)
    # Front end
    lampz = (0.545, 0.672)
    for s in (1, -1):
        name = "lampL" if s > 0 else "lampR"
        look = dict(u=(0, s, 0), w=(0, 0, 1), look=(1, 0, 0))
        lens = stencil(rounded([(0.375, lampz[0]), (0.625, lampz[0]), (0.625, lampz[1]), (0.375, lampz[1])], 0.018), **look, least=0.2)
        b.lamp(lens, name, "lensClear", deep=0.07)
        amber = both(stencil(rounded([(0.634, lampz[0]), (0.80, lampz[0]), (0.80, lampz[1]), (0.634, lampz[1])], 0.012), **look, least=-0.35), lambda x, a, z: 1.60 - x)
        b.lamp(amber, name, "lensAmber", bowl="reflector", deep=0.02)
    look = dict(u=(0, 1, 0), w=(0, 0, 1), look=(1, 0, 0))
    grille = stencil(rounded([(-0.362, lampz[0]), (0.362, lampz[0]), (0.362, lampz[1]), (-0.362, lampz[1])], 0.012), **look, least=0.2)
    hole = b.recess(grille, "grille", "blackTrim", deep=0.05)
    for i in range(5):
        z = lampz[0] + 0.014 + i * 0.0245
        b.strip(hole, stencil([(-0.36, z), (0.36, z), (0.36, z + 0.0085), (-0.36, z + 0.0085)], **look, least=0.1), "grille", "blackTrim", out=-0.006, r=0.002)
    b.strip(hole, stencil(rounded([(-0.055, 0.585), (0.055, 0.585), (0.045, 0.632), (-0.045, 0.632)], 0.012), **look, least=0.1), "grille", "chrome", out=0.004, r=0.004)
    intake = stencil(rounded([(-0.46, 0.225), (0.46, 0.225), (0.46, 0.315), (-0.46, 0.315)], 0.02), **look, least=0.1)
    b.recess(intake, "shell", "blackTrim", deep=0.03)
    # Rear end
    back = dict(u=(0, 1, 0), w=(0, 0, 1), look=(-1, 0, 0.45))
    for s in (1, -1):
        name = "tailL" if s > 0 else "tailR"
        lk = dict(u=(0, s, 0), w=(0, 0, 1), look=(-1, 0, 0))
        b.lamp(both(stencil(rounded([(0.560, 0.675), (0.80, 0.675), (0.80, 0.835), (0.560, 0.835)], 0.014), **lk, least=-0.25), lambda x, a, z: x + 1.615), name, "lensRed", deep=0.025)
        b.lamp(both(stencil(rounded([(0.560, 0.590), (0.80, 0.590), (0.80, 0.670), (0.560, 0.670)], 0.014), **lk, least=-0.25), lambda x, a, z: x + 1.615), name, "lensAmber", deep=0.025)
    gate = stencil(rounded([(-0.545, 0.575), (0.545, 0.575), (0.552, 0.86), (0.468, 1.338), (-0.468, 1.338), (-0.552, 0.86)], 0.035), **back, least=0.12)
    hatch = b.take(lambda v, n: np.maximum(gate(v, n), v[:, 0] + 0.8))
    hatch = b.glass(hatch, stencil(rounded([(-0.492, 0.925), (0.492, 0.925), (0.432, 1.285), (-0.432, 1.285)], 0.05), **back, least=0.12), "boot")
    b.put("boot", "paint", hem(hatch))
    # Bonnet
    up = dict(u=(1, 0, 0), w=(0, 1, 0), look=(0, 0, 1))
    half = [(0.955, 0), (0.93, 0.36), (0.865, 0.668), (1.25, 0.668), (1.765, 0.612), (1.795, 0.30), (1.80, 0)]
    bonnet = b.take(stencil(rounded([*half, *[(x, -y) for x, y in half[-2:0:-1]]], 0.03), **up, least=0.3))
    b.put("bonnet", "paint", hem(bonnet))
    # Screens
    screen = stencil(rounded([(-0.618, 0.045), (0.618, 0.045), (0.525, 0.708), (-0.525, 0.708)], 0.05), (0, 1, 0), (-0.779, 0, 0.627), (0.627, 0, 0.779), (0.86, 0, 0.87), least=0.45)
    b.shell = b.glass(b.shell, screen, "shell", material="glassFront")
    # Doors and side glass
    door = rounded([(0.715, 0.262, 0.05), (0.745, 0.60, 0.3), (0.715, 0.885, 0.03), (0.215, 1.318, 0.06), (-0.40, 1.342, 0.04), (-0.44, 0.88, 0.3), (-0.43, 0.262, 0.05)], 0.04)
    pane = rounded([(0.600, 0.918, 0.03), (0.178, 1.282, 0.05), (-0.352, 1.302, 0.035), (-0.385, 0.918, 0.03)], 0.03)
    quarter = rounded([(-0.485, 0.918, 0.03), (-0.452, 1.302, 0.035), (-1.215, 1.283, 0.07), (-1.455, 0.918, 0.05)], 0.03)
    band = [(-1.9, 0.488), (1.9, 0.488), (1.9, 0.540), (-1.9, 0.540)]
    for s in (1, -1):
        name = "doorL" if s > 0 else "doorR"
        d = b.take(side(door, s, least=0.12))
        d = b.glass(d, side(pane, s, least=0.12), name)
        b.strip(d, side(band, s, least=0.3), name, "blackTrim")
        b.put(name, "paint", hem(d))
        card, _ = clip(d, side([(-0.42, 0.29), (0.70, 0.29), (0.70, 0.90), (-0.42, 0.90)], s, least=0.2))
        b.put(name, "trim", card.flipped(0.055))
        b.put(name, "paint", d.flipped(0.016))
        p, n = b.on_side(-0.30, 0.775, s)
        b.put(name, "blackTrim", rounded_block(p + n * 0.012, (0.085, 0.014, 0.017), 0.010, 0.006))
        p, n = b.on_side(0.565, 0.945, s)
        shell_, face = clip(rounded_block(p + np.array([0, s * 0.105, 0.045]), (0.045, 0.088, 0.058), 0.028, 0.008), lambda v, n: -0.02 - v[:, 0] + p[0] - 0.02)
        b.put(name, "blackTrim", shell_, rounded_block(p + np.array([0, s * 0.01, 0.01]), (0.035, 0.03, 0.022), 0.012, 0.007))
        b.put(name, "mirror", face)
        b.shell = b.glass(b.shell, side(quarter, s, least=0.12), "shell")
        rear_strip = [(-1.9, 0.488), (-0.4345, 0.488), (-0.4345, 0.540), (-1.9, 0.540)]
        front_strip = [(0.745, 0.488), (1.9, 0.488), (1.9, 0.540), (0.745, 0.540)]
        for q in (rear_strip, front_strip):
            b.strip(b.shell, side(q, s, least=0.75), "shell", "blackTrim")
    # Front wings can be taken off
    wing = [(0.765, 0.20), (0.765, 0.80), (0.80, 1.2), (1.95, 1.2), (1.95, 0.20)]
    for s in (1, -1):
        cut = both(side(wing, s, least=-0.4), lambda x, a, z: 0.672 - a)
        w = b.take(lambda v, n, cut=cut, s=s: np.maximum(cut(v, n), 0.1 - s * v[:, 1]), 0.0035)
        b.put("wingL" if s > 0 else "wingR", "paint", hem(w, depth=0.02))
    # Fuel flap
    t = np.linspace(0, 2 * np.pi, 40, endpoint=False)
    flap = b.take(side(np.stack([-1.40 + 0.062 * np.cos(t), 0.80 + 0.055 * np.sin(t)], 1), -1), 0.004)
    b.put("shell", "paint", hem(flap))
    # Shell, seen from both sides
    b.put("shell", "paint", hem(b.shell, depth=0.025))
    inner, _ = clip(b.shell, lambda v, n: 0.30 - v[:, 2])
    b.put("shell", "liner", inner.flipped(0.028))
    b.wells(0.348, 0.40)
    # Bumpers and plates
    for front, name in ((True, "bumperF"), (False, "bumperR")):
        b.bumper(name, "plastic", 0.425, 0.080, 1.50 if front else 1.42, out=0.055, front=front, r=0.035)
        x = SPEC["nose"]["x"] + 0.062 if front else -SPEC["tail"]["x"] - 0.062
        s = 1 if front else -1
        z = 0.425 if front else 0.425
        b.put(name, "plate", quad((x + s * 0.004, 0, z), (0, s * 0.26, 0), (0, 0, 0.056)))
        b.put(name, "blackTrim", rounded_block((x - s * 0.006, 0, z), (0.009, 0.268, 0.063), 0.006, 0.008))
    # Wipers
    for y0, y1 in ((0.10, 0.52), (-0.42, 0.04)):
        pts = []
        for y in (y0, y1):
            q = np.array([[0.86 - 0.627 * 0 - 0.06 * 0.779, y, 0.87 + 0.06 * 0.627]])
            v, n = settle(b.f, q, 12)
            pts.append(v[0] + n[0] * 0.014)
        a, c = pts
        lo, hi = np.minimum(a, c) - 0.02, np.maximum(a, c) + 0.02
        b.put("shell", "blackTrim", solid(lambda x, y, z: capsule(x, y, z, a, c, 0.006), lo, hi, 0.005))
    # Exhaust tip
    b.put("exhaust", "steel", Mesh(*(lambda m: (m.v[:, [1, 0, 2]] + [-1.72, 0.45, 0.20], m.n[:, [1, 0, 2]], m.t[:, ::-1]))(lathe([(0.019, -0.07), (0.019, 0.18), (0.019, 0.18), (0.024, 0.18), (0.024, 0.18), (0.024, -0.07)], 24))))
    cabin(b)
    order = {"shell": (0, 0, 0), "doorL": (0.72, 0.74, 0.6), "doorR": (0.72, -0.74, 0.6), "bonnet": (0.93, 0, 0.88), "boot": (-1.38, 0, 1.33), "bumperF": (1.75, 0, 0.42), "bumperR": (-1.70, 0, 0.42), "wingL": (1.2, 0.7, 0.6), "wingR": (1.2, -0.7, 0.6), "lampL": (1.75, 0.5, 0.6), "lampR": (1.75, -0.5, 0.6), "tailL": (-1.7, 0.65, 0.7), "tailR": (-1.7, -0.65, 0.7), "grille": (1.78, 0, 0.6), "steering": (0.33, 0.345, 0.80)}
    for name, mats in b.parts.items():
        for k in ("paint", "plastic"):
            if k in mats:
                mats[k] = unwrap(mats[k])
        glb.add(name, mats, order.get(name, (0, 0, 0)))
    glb.save_info = {"wheels": WHEELS, "driver": [-0.12, 0.35, 1.12], "mounts": {"engine": [1.22, 0, 0.36], "spoiler": [-1.44, 0, 1.352, 0.47], "seats": [[-0.10, 0.345, 0.42], [-0.10, -0.345, 0.42]], "cage": [-0.50, 0.53, 1.27, 0.255], "exhaust": [-1.90, 0.45, 0.20]}}


def cabin(b):
    for s in (1, -1):
        b.put("seats", "cloth", seat(-0.10, 0.345 * s, 0.42))
    b.put("seats", "cloth", rounded_block((-0.86, 0, 0.45), (0.24, 0.56, 0.085), 0.05, 0.02), rounded_block((-1.12, 0, 0.72), (0.075, 0.56, 0.24), 0.05, 0.02))

    def dash(x, y, z):
        top = box(x, y, z, (0.66, 0, 0.80), (0.20, 0.655, 0.075), 0.045)
        low = box(x, y, z, (0.62, 0, 0.66), (0.12, 0.62, 0.10), 0.04)
        pod = box(x, y, z, (0.50, 0.345, 0.865), (0.10, 0.19, 0.055), 0.035)
        d = smin(smin(top, low, 0.05), pod, 0.03)
        d = smax(d, -box(x, y, z, (0.40, 0.345, 0.862), (0.05, 0.165, 0.038), 0.02), 0.01)
        return smax(d, -box(x, y, z, (0.47, -0.02, 0.70), (0.05, 0.085, 0.055), 0.015), 0.01)

    b.put("cabin", "dash", solid(dash, (0.36, -0.67, 0.52), (0.88, 0.67, 0.94), 0.014))
    b.put("cabin", "gauges", quad((0.448, 0.345, 0.862), (0, -0.16, 0), (0, 0, 0.036)))
    b.put("cabin", "radio", quad((0.518, -0.02, 0.70), (0, -0.082, 0), (0, 0, 0.052)))
    w, col = steering_wheel((0.33, 0.345, 0.80))
    b.put("steering", "dash", w)
    b.put("cabin", "dash", col)
    floor = join(quad((-0.35, 0, 0.255), (1.12, 0, 0), (0, 0.66, 0)), quad((0.80, 0, 0.55), (0, -0.66, 0), (0, 0, 0.32)), quad((-1.15, 0, 0.47), (0.42, 0, 0), (0, 0.50, 0)))
    b.put("cabin", "carpet", floor, solid(lambda x, y, z: box(x, y, z, (-0.1, 0, 0.29), (0.9, 0.085, 0.075), 0.05), (-1.0, -0.09, 0.2), (0.8, 0.09, 0.37), 0.02))
    b.put("cabin", "dash", solid(lambda x, y, z: smin(capsule(x, y, z, (0.16, 0, 0.34), (0.12, 0, 0.55), 0.010), np.sqrt((x - 0.118) ** 2 + y * y + (z - 0.565) ** 2) - 0.026, 0.01), (0.08, -0.04, 0.32), (0.2, 0.04, 0.60), 0.006))
