"""Colter Brawler: a big fastback with a lorry-sized engine and a narrow waist, 1969."""
from common import *

SPEC = {
    "box": ((-2.48, -1.08, 0.12), (2.50, 1.08, 1.42)),
    "width": [(-2.4, 0.865), (-1.9, 0.915), (-1.35, 0.935), (-0.75, 0.905), (-0.1, 0.868), (0.6, 0.878), (1.38, 0.920), (1.95, 0.905), (2.4, 0.875)],
    "top": [(-2.45, 0.900), (-1.8, 0.985), (-1.25, 0.990), (-0.6, 0.930), (0.1, 0.905), (0.8, 0.920), (1.4, 0.915), (2.0, 0.880), (2.45, 0.835)],
    "crease": [(-2.4, 0.775), (-1.3, 0.790), (-0.1, 0.700), (1.3, 0.755), (2.4, 0.720)],
    "nose": {"x": 2.330, "z": 0.45, "slant": -0.16, "curve": 0.10, "bow": 0.07},
    "tail": {"x": 2.330, "z": 0.45, "slant": -0.14, "curve": 0.30, "bow": 0.07},
    "round": {"crease": 0.055, "top_side": 0.075, "ends": 0.055, "join": 0.045, "join_rear": 0.14, "join_from": -0.9},
    "arches": [(1.375, 0.34, 0.385), (-1.375, 0.34, 0.385)],
    "flare": 0.020, "flare_soft": 0.055, "tilt": 0.15, "belly": 0.45, "under": 0.055, "tuck_from": 0.45, "tuck": 1.3,
    "crown": 0.070, "floor": 0.185, "track": 0.775, "h": 0.0135,
    # A long bulge that says what sits under it.
    "hump": lambda x, a: -0.048 * np.clip((0.30 - a) / 0.09, 0, 1) * np.clip((x - 0.72) / 0.5, 0, 1) * np.clip((2.10 - x) / 0.22, 0, 1),
    "green": {
        "belt": 0.905, "width": [(-2.1, 0.58), (-1.2, 0.715), (-0.2, 0.765), (0.8, 0.735)], "lean": 0.38, "barrel": 0.2,
        "roof": [(-1.9, 1.05), (-1.1, 1.230), (-0.45, 1.318), (0.1, 1.315), (0.5, 1.26)], "crown": 0.085,
        "screen": ((0.74, 0.905), (0.10, 1.285)), "screen_bow": 0.19, "rear": ((-2.12, 0.920), (-0.72, 1.290)), "rear_bow": 0.06,
        "round_side": 0.070, "round_screen": 0.055, "round_rear": 0.06,
    },
}
WHEELS = {"front": 1.375, "rear": -1.375, "track": 0.775, "radius": 0.342, "rim": 0.195, "width": 0.235}


def build(glb):
    b = Body(SPEC)
    arches(b, deep=0.44)
    # A mouth as wide as the car, with one round lamp at each end and a split bar between them
    z = 0.680
    hole = rounded([(-0.775, z - 0.090), (0.775, z - 0.090), (0.800, z + 0.085), (-0.800, z + 0.085)], 0.03)
    face = solid(b.f, (1.9, -0.95, 0.45), (2.50, 0.95, 0.95), 0.014)
    b.recess(stencil(hole, **FRONT, least=0.0), "grille", "blackTrim", deep=0.075)
    frame, _ = clip(clip(face, stencil(rounded([(-0.790, z - 0.105), (0.790, z - 0.105), (0.816, z + 0.100), (-0.816, z + 0.100)], 0.04), **FRONT, least=0.0))[0], lambda v, n: -stencil(hole, **FRONT, least=-9)(v, n))
    b.put("grille", "chrome", hem(Mesh(frame.v + frame.n * 0.004, frame.n, frame.t), 0.004, 0.02))
    for k in range(13):
        y = -0.48 + k * 0.08
        bar, _ = clip(face, stencil([(y - 0.006, z - 0.080), (y + 0.006, z - 0.080), (y + 0.006, z + 0.075), (y - 0.006, z + 0.075)], **FRONT, least=0.0))
        b.put("grille", "blackTrim", hem(Mesh(bar.v - bar.n * 0.045, bar.n, bar.t), 0.003, 0.02))
    bar, _ = clip(face, stencil([(-0.52, z - 0.009), (0.52, z - 0.009), (0.52, z + 0.009), (-0.52, z + 0.009)], **FRONT, least=0.0))
    b.put("grille", "chrome", hem(Mesh(bar.v - bar.n * 0.028, bar.n, bar.t), 0.004, 0.02))
    # Badge: two fists, seen from very far: a broad V with a bar
    for q in ([(-0.075, z + 0.045), (-0.045, z + 0.045), (0.0, z - 0.028), (0.045, z + 0.045), (0.075, z + 0.045), (0.018, z - 0.050), (-0.018, z - 0.050)],):
        v, _ = clip(face, stencil(q, **FRONT, least=0.0))
        b.put("grille", "chrome", hem(Mesh(v.v - v.n * 0.016, v.n, v.t), 0.003, 0.02))
    for s in (1, -1):
        name = "lampL" if s > 0 else "lampR"
        look = dict(u=(0, s, 0), w=(0, 0, 1), look=(1, 0, 0))
        pane, _ = clip(face, stencil(ring(0.655, z, 0.072), **look, least=0.0))
        rim_, _ = clip(clip(face, stencil(ring(0.655, z, 0.083), **look, least=0.0))[0], lambda v, n: 0.0725 - np.hypot(v[:, 1] * s - 0.655, v[:, 2] - z))
        lens = Mesh(pane.v - pane.n * 0.030, pane.n, pane.t)
        b.put(name, "lensClear", hem(lens, 0.003, 0.01))
        depth = np.clip(0.072 - np.hypot(pane.v[:, 1] * s - 0.655, pane.v[:, 2] - z), 0, 0.06) + 0.008
        b.put(name, "reflector", Mesh(lens.v - lens.n * depth[:, None], lens.n, lens.t))
        b.put(name, "chrome", hem(Mesh(rim_.v - rim_.n * 0.022, rim_.n, rim_.t), 0.004, 0.03))
        b.lamp(both(stencil(slab(0.52, 0.66, 0.350, 0.392, 0.012), **look, least=0.0), lambda x, a, zz: 1.9 - x), name, "lensAmber", deep=0.02)
    b.recess(stencil(slab(-0.42, 0.42, 0.260, 0.350, 0.02), **FRONT, least=0.0), "shell", "blackTrim", deep=0.03)
    # Tail: a dark panel with two wide red blocks, each cut in four
    zt = 0.700
    band = b.take(both(stencil(slab(-0.83, 0.83, zt - 0.080, zt + 0.080, 0.02), **BACK, least=-0.05), lambda x, a, zz: x + 2.05), 0.003)
    for s in (1, -1):
        name = "tailL" if s > 0 else "tailR"
        look = dict(u=(0, s, 0), w=(0, 0, 1), look=(-1, 0, 0))
        for k in range(4):
            y = 0.345 + k * 0.118
            band = b.lamp(stencil(slab(y - 0.052, y + 0.052, zt - 0.056, zt + 0.056, 0.012), **look, least=-0.05), name, "lensAmber" if k == 0 else "lensRed", deep=0.03, mesh=band)
    b.put("shell", "blackTrim", hem(band, 0.002, 0.012))
    lid = [(-2.335, 0), (-2.33, 0.40), (-2.29, 0.690), (-2.20, 0.700), (-2.145, 0.560), (-2.135, 0)]
    b.put("boot", "paint", hem(b.take(stencil(mirrored_outline(lid, 0.02), **UP, least=0.3))))
    half = [(0.830, 0), (0.812, 0.36), (0.750, 0.730), (1.38, 0.765), (2.18, 0.740), (2.290, 0.40), (2.300, 0)]
    bonnet = b.take(stencil(mirrored_outline(half, 0.03), **UP, least=0.3))
    for s in (1, -1):
        slot, bonnet = b.take(stencil(rounded([(1.02, s * 0.11), (1.44, s * 0.11), (1.40, s * 0.20), (1.06, s * 0.20)][::s], 0.012), **UP, least=0.2), 0, bonnet)
        b.put("bonnet", "blackTrim", Mesh(slot.v - slot.n * 0.022, slot.n, slot.t))
    b.put("bonnet", "paint", hem(bonnet))
    l = np.hypot(0.64, 0.38)
    screen = stencil(rounded([(-0.675, 0.050), (0.675, 0.050), (0.545, 0.690), (-0.545, 0.690)], 0.06), (0, 1, 0), (-0.64 / l, 0, 0.38 / l), (0.38 / l, 0, 0.64 / l), (0.74, 0, 0.905), least=0.45)
    b.shell = b.glass(b.shell, screen, "shell", material="glassFront", seal_material="chrome", seal=0.012)
    l = np.hypot(1.40, 0.37)
    rear = stencil(rounded([(-0.500, 0.330), (0.500, 0.330), (0.500, 1.300), (-0.500, 1.300)], 0.08), (0, -1, 0), (1.40 / l, 0, 0.37 / l), (-0.37 / l, 0, 1.40 / l), (-2.12, 0, 0.92), least=0.45)
    b.shell = b.glass(b.shell, rear, "shell", seal_material="chrome", seal=0.012)
    doors(b, rounded([(0.640, 0.275, 0.05), (0.670, 0.62, 0.3), (0.640, 0.912, 0.03), (0.070, 1.245, 0.06), (-0.560, 1.262, 0.05), (-0.700, 0.912, 0.2), (-0.680, 0.275, 0.05)], 0.04),
          rounded([(0.520, 0.950, 0.03), (0.030, 1.212, 0.05), (-0.520, 1.226, 0.035), (-0.640, 0.950, 0.03)], 0.03), (-0.56, 0.815), (0.475, 0.965),
          quarter=rounded([(-0.745, 0.955, 0.03), (-0.630, 1.222, 0.04), (-0.960, 1.180, 0.05), (-1.160, 1.000, 0.04)], 0.03), seal="chrome", chrome=True, mirror_kind=dict(size=0.78, lift=0.08, out=0.11))
    for s in (1, -1):
        # Two stacked gills in front of the rear wheel
        for k in range(2):
            x = -0.800 - k * 0.075
            g = b.take(side(rounded([(x, 0.610), (x + 0.045, 0.610), (x + 0.020, 0.800), (x - 0.025, 0.800)], 0.008), s, least=0.05), 0)
            b.put("shell", "blackTrim", Mesh(g.v - g.n * 0.03, g.n, g.t))
        b.strip(b.shell, side([(-0.97, 0.225), (0.97, 0.225), (0.97, 0.260), (-0.97, 0.260)], s, least=0.1), "shell", "chrome", out=0.004)
    wings(b, [(0.690, 0.20), (0.690, 0.905), (0.73, 1.2), (2.5, 1.2), (2.5, 0.20)], lambda x, a, z: 0.768 - a)
    flap(b, -1.72, 0.870, 1, 0.058)
    close(b)
    b.bumper("bumperF", "chrome", 0.495, 0.050, 2.02, out=0.045, front=True, r=0.030)
    b.bumper("bumperR", "chrome", 0.520, 0.052, 2.00, out=0.045, front=False, r=0.030)
    plate(b, "bumperF", 2.325, 0.400, True)
    plate(b, "bumperR", -2.325, 0.395, False)
    wipers(b, (0.74, 0.905), (0.10, 1.285), ((0.08, 0.54), (-0.44, 0.0)))
    for y in (0.56, -0.56):
        pipe(b, -2.18, y, 0.235, 0.030, 0.24)
    cabin(b, dx=-0.12, dz=-0.055, half=0.70, wood=True, seat_x=-0.14, seat_back=0.50, seat_width=0.27, rest=False, floor_z=0.265, rear=True, wheel_r=0.198, wheel_z=0.80, y=0.38)
    order = {"doorL": (0.65, 0.84, 0.6), "doorR": (0.65, -0.84, 0.6), "bonnet": (0.83, 0, 0.92), "boot": (-2.14, 0, 0.94), "bumperF": (2.3, 0, 0.5), "bumperR": (-2.3, 0, 0.52), "wingL": (1.4, 0.8, 0.6), "wingR": (1.4, -0.8, 0.6), "lampL": (2.3, 0.65, 0.68), "lampR": (2.3, -0.65, 0.68), "tailL": (-2.3, 0.55, 0.70), "tailR": (-2.3, -0.55, 0.70), "grille": (2.3, 0, 0.68), "steering": tuple(b.hub)}
    finish(glb, b, order, WHEELS, [-0.30, 0.38, 1.085], {"engine": [1.25, 0, 0.36], "spoiler": [-2.24, 0, 0.930, 0.78], "seats": [[-0.26, 0.38, 0.365], [-0.26, -0.38, 0.365]], "cage": [-0.72, 0.585, 1.20, 0.265], "exhaust": [-2.42, 0.56, 0.235]})
