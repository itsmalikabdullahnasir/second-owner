"""Aldous Corrin 2.4: long-nosed six-cylinder coupe, 1967."""
from common import *

SPEC = {
    "box": ((-2.24, -0.95, 0.10), (2.30, 0.95, 1.34)),
    "width": [(-2.15, 0.735), (-1.3, 0.795), (-0.4, 0.785), (0.6, 0.785), (1.3, 0.79), (1.9, 0.745), (2.25, 0.70)],
    "top": [(-2.2, 0.865), (-1.5, 0.905), (-0.9, 0.915), (0.2, 0.90), (0.8, 0.893), (1.5, 0.862), (2.0, 0.806), (2.25, 0.77)],
    "crease": [(-2.2, 0.72), (-1.2, 0.745), (0, 0.70), (1.2, 0.715), (2.2, 0.68)],
    "nose": {"x": 2.10, "z": 0.45, "slant": -0.13, "curve": 0.25, "bow": 0.16},
    "tail": {"x": 2.05, "z": 0.45, "slant": -0.05, "curve": 0.35, "bow": 0.13},
    "round": {"crease": 0.075, "top_side": 0.10, "ends": 0.075, "join": 0.04, "join_rear": 0.16, "join_from": -0.95},
    "arches": [(1.235, 0.315, 0.355), (-1.235, 0.315, 0.355)],
    "flare": 0.022, "flare_soft": 0.055, "tilt": 0.16, "belly": 0.5, "under": 0.06, "tuck_from": 0.44, "tuck": 1.5,
    "crown": 0.085, "floor": 0.165, "track": 0.70,
    "hump": lambda x, a: -0.022 * np.exp(-((a - 0.0) / 0.20) ** 2) * np.clip((x - 0.55) / 0.3, 0, 1) * np.clip((2.0 - x) / 0.5, 0, 1),
    "green": {
        "belt": 0.89, "width": [(-1.8, 0.50), (-1.0, 0.61), (-0.2, 0.675), (0.7, 0.655)], "lean": 0.42, "barrel": 0.2,
        "roof": [(-1.7, 1.08), (-0.9, 1.215), (-0.35, 1.272), (0.15, 1.262), (0.5, 1.22)], "crown": 0.10,
        "screen": ((0.66, 0.89), (0.10, 1.245)), "screen_bow": 0.20, "rear": ((-1.78, 0.90), (-0.80, 1.235)), "rear_bow": 0.12,
        "round_side": 0.075, "round_screen": 0.06, "round_rear": 0.09,
    },
}
WHEELS = {"front": 1.235, "rear": -1.235, "track": 0.70, "radius": 0.315, "rim": 0.178, "width": 0.185}


def build(glb):
    b = Body(SPEC)
    arches(b)
    # A full-width dark grille with four round lamps set into it
    z = 0.635
    b.recess(stencil(slab(-0.655, 0.655, z - 0.078, z + 0.078, 0.07), **FRONT, least=0.0), "grille", "blackTrim", deep=0.035, gap=0.0)
    mouth, _ = clip(solid(b.f, (1.7, -0.8, 0.5), (2.3, 0.8, 0.8), 0.014), stencil(slab(-0.675, 0.675, z - 0.094, z + 0.094, 0.08), **FRONT, least=0.0), b.f)
    frame, inside = clip(mouth, lambda v, n: -stencil(slab(-0.655, 0.655, z - 0.076, z + 0.076, 0.07), **FRONT, least=-9)(v, n))
    b.put("grille", "chrome", hem(Mesh(frame.v + frame.n * 0.004, frame.n, frame.t), 0.004, 0.014))
    for k in range(-1, 2):
        bar, _ = clip(inside, stencil([(-0.32, z + k * 0.036 - 0.004), (0.32, z + k * 0.036 - 0.004), (0.32, z + k * 0.036 + 0.004), (-0.32, z + k * 0.036 + 0.004)], **FRONT, least=0.0))
        b.put("grille", "chrome", hem(Mesh(bar.v - bar.n * 0.010, bar.n, bar.t), 0.002, 0.01))
    badge, _ = clip(inside, stencil(ring(0, z, 0.042), **FRONT, least=0.0))
    b.put("grille", "chrome", hem(Mesh(badge.v + badge.n * 0.002, badge.n, badge.t), 0.004, 0.014))
    for s in (1, -1):
        name = "lampL" if s > 0 else "lampR"
        look = dict(u=(0, s, 0), w=(0, 0, 1), look=(1, 0, 0))
        for y in (0.565, 0.415):
            pane, _ = clip(inside, stencil(ring(y, z, 0.066), **look, least=0.0))
            rim_, _ = clip(clip(inside, stencil(ring(y, z, 0.0735), **look, least=0.0))[0], lambda v, n: 0.0665 - np.hypot(v[:, 1] * s - y, v[:, 2] - z))
            lens = Mesh(pane.v + pane.n * 0.002, pane.n, pane.t)
            b.put(name, "lensClear", hem(lens, 0.003, 0.01))
            depth = np.clip(0.066 - np.hypot(pane.v[:, 1] * s - y, pane.v[:, 2] - z), 0, 0.06) + 0.008
            b.put(name, "reflector", Mesh(pane.v - pane.n * depth[:, None], pane.n, pane.t))
            b.put(name, "chrome", hem(Mesh(rim_.v + rim_.n * 0.008, rim_.n, rim_.t), 0.004, 0.02))
        b.lamp(both(stencil(slab(0.50, 0.66, 0.405, 0.445, 0.018), **look, least=0.0), lambda x, a, zz: 1.6 - x), name, "lensAmber", deep=0.02)
    b.recess(stencil(slab(-0.38, 0.38, 0.235, 0.335, 0.03), **FRONT, least=0.0), "shell", "blackTrim", deep=0.03)
    # Tail: two round lamps on each side in a dark panel
    zt = 0.655
    back_ = solid(b.f, (-2.3, -0.8, 0.45), (-1.75, 0.8, 0.85), 0.014)
    for s in (1, -1):
        name = "tailL" if s > 0 else "tailR"
        look = dict(u=(0, s, 0), w=(0, 0, 1), look=(-1, 0, 0))
        for y, m in ((0.60, "lensRed"), (0.465, "lensRed"), (0.348, "lensAmber")):
            r = 0.056 if m == "lensRed" else 0.044
            b.lamp(stencil(ring(y, zt, r), **look, least=-0.1), name, m, deep=0.04)
            rim_, _ = clip(clip(back_, stencil(ring(y, zt, r + 0.010), **look, least=-0.1))[0], lambda v, n, r=r, y=y: r + 0.001 - np.hypot(v[:, 1] * s - y, v[:, 2] - zt))
            b.put(name, "chrome", hem(Mesh(rim_.v + rim_.n * 0.006, rim_.n, rim_.t), 0.003, 0.014))
    # Boot lid, bonnet
    lid = [(-2.055, 0), (-2.05, 0.35), (-2.0, 0.55), (-1.80, 0.585), (-1.735, 0.50), (-1.70, 0)]
    b.put("boot", "paint", hem(b.take(stencil(mirrored_outline(lid, 0.03), **UP, least=0.3))))
    half = [(0.735, 0), (0.72, 0.36), (0.66, 0.625), (1.2, 0.635), (1.95, 0.575), (2.06, 0.30), (2.075, 0)]
    b.put("bonnet", "paint", hem(b.take(stencil(mirrored_outline(half, 0.03), **UP, least=0.3))))
    # Glass
    l = np.hypot(0.56, 0.355)
    screen = stencil(rounded([(-0.60, 0.05), (0.60, 0.05), (0.475, 0.625), (-0.475, 0.625)], 0.06), (0, 1, 0), (-0.56 / l, 0, 0.355 / l), (0.355 / l, 0, 0.56 / l), (0.66, 0, 0.89), least=0.45)
    b.shell = b.glass(b.shell, screen, "shell", material="glassFront", seal_material="chrome", seal=0.012)
    l = np.hypot(0.98, 0.335)
    rear = stencil(rounded([(-0.455, 0.13), (0.455, 0.13), (0.43, 0.94), (-0.43, 0.94)], 0.08), (0, -1, 0), (0.98 / l, 0, 0.335 / l), (-0.335 / l, 0, 0.98 / l), (-1.78, 0, 0.90), least=0.45)
    b.shell = b.glass(b.shell, rear, "shell", seal_material="chrome", seal=0.012)
    doors(b, rounded([(0.545, 0.265, 0.05), (0.575, 0.62, 0.3), (0.545, 0.895, 0.03), (0.07, 1.205, 0.06), (-0.55, 1.225, 0.05), (-0.605, 0.90, 0.3), (-0.59, 0.265, 0.05)], 0.04),
          rounded([(0.430, 0.930, 0.03), (0.035, 1.172, 0.05), (-0.505, 1.190, 0.035), (-0.545, 0.930, 0.03)], 0.03), (-0.48, 0.80), (0.405, 0.945),
          quarter=rounded([(-0.640, 0.935, 0.03), (-0.605, 1.185, 0.04), (-0.90, 1.150, 0.08), (-1.235, 0.965, 0.05)], 0.03), seal="chrome", chrome=True, mirror_kind=dict(size=0.72, lift=0.075, out=0.10))
    for s in (1, -1):
        for x0, x1 in ((-0.592, 0.55),):
            b.strip(b.shell, side([(-0.86, 0.225), (0.86, 0.225), (0.86, 0.246), (-0.86, 0.246)], s, least=0.2), "shell", "chrome", out=0.004)
    wings(b, [(0.60, 0.20), (0.60, 0.885), (0.64, 1.2), (2.3, 1.2), (2.3, 0.20)], lambda x, a, z: 0.638 - a)
    flap(b, -1.50, 0.845, 1, 0.055)
    close(b)
    # Slim chrome bumpers
    b.bumper("bumperF", "chrome", 0.462, 0.034, 1.78, out=0.050, front=True, r=0.030)
    b.bumper("bumperR", "chrome", 0.472, 0.036, 1.72, out=0.050, front=False, r=0.030)
    for s in (1, -1):
        b.put("bumperF", "blackTrim", rounded_block((2.12, 0.36 * s, 0.462), (0.028, 0.020, 0.058), 0.016, 0.008))
        b.put("bumperR", "blackTrim", rounded_block((-2.10, 0.40 * s, 0.472), (0.028, 0.020, 0.058), 0.016, 0.008))
    plate(b, "bumperF", 2.092, 0.372, True)
    plate(b, "bumperR", -2.045, 0.575, False)
    wipers(b, (0.66, 0.89), (0.10, 1.245), ((0.08, 0.46), (-0.38, 0.0)))
    pipe(b, -1.93, 0.36, 0.215, 0.021, 0.22)
    pipe(b, -1.93, 0.42, 0.215, 0.021, 0.22)
    cabin(b, dx=-0.34, dz=-0.055, half=0.62, wood=True, seat_x=-0.13, seat_back=0.50, seat_width=0.235, rest=False, floor_z=0.235, rear=True, wheel_r=0.195, wheel_z=0.79, y=0.335)
    order = {"doorL": (0.55, 0.74, 0.6), "doorR": (0.55, -0.74, 0.6), "bonnet": (0.74, 0, 0.90), "boot": (-1.70, 0, 0.92), "bumperF": (2.05, 0, 0.46), "bumperR": (-2.0, 0, 0.47), "wingL": (1.3, 0.7, 0.6), "wingR": (1.3, -0.7, 0.6), "lampL": (2.05, 0.5, 0.63), "lampR": (2.05, -0.5, 0.63), "tailL": (-2.0, 0.5, 0.65), "tailR": (-2.0, -0.5, 0.65), "grille": (2.05, 0, 0.63), "steering": tuple(b.hub)}
    finish(glb, b, order, WHEELS, [-0.52, 0.335, 1.035], {"engine": [1.12, 0, 0.36], "spoiler": [-2.00, 0, 0.862, 0.60], "seats": [[-0.47, 0.335, 0.365], [-0.47, -0.335, 0.365]], "cage": [-0.72, 0.52, 1.17, 0.235], "exhaust": [-2.14, 0.39, 0.215]})
