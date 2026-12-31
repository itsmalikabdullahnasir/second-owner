"""Vesper Kestrel: low sports car with the engine behind the seats, 1988."""
from common import *

SPEC = {
    "box": ((-2.10, -1.02, 0.09), (2.14, 1.02, 1.18)),
    "width": [(-2.05, 0.835), (-1.2, 0.895), (-0.3, 0.845), (0.5, 0.825), (1.2, 0.845), (1.8, 0.79), (2.1, 0.74)],
    "top": [(-2.05, 0.845), (-1.5, 0.862), (-0.9, 0.845), (0.0, 0.785), (0.8, 0.752), (1.25, 0.735), (1.7, 0.625), (2.1, 0.485)],
    "crease": [(-2.05, 0.66), (-1.2, 0.655), (0, 0.56), (1.2, 0.53), (2.1, 0.43)],
    "nose": {"x": 2.04, "z": 0.34, "slant": 0.45, "curve": 0.5, "bow": 0.26},
    "tail": {"x": 1.975, "z": 0.45, "slant": -0.10, "curve": 0.0, "bow": 0.12},
    "round": {"crease": 0.055, "top_side": 0.085, "ends": 0.055, "join": 0.05, "join_rear": 0.07, "join_from": -0.7},
    "arches": [(1.21, 0.31, 0.345), (-1.21, 0.31, 0.352)],
    "flare": 0.018, "flare_soft": 0.05, "tilt": 0.20, "belly": 0.55, "under": 0.09, "tuck_from": 0.36, "tuck": 1.6,
    "crown": 0.10, "floor": 0.125, "track": 0.74,
    "hump": lambda x, a: 0.045 * np.exp(-(a / 0.42) ** 4) * np.clip((x - 0.9) / 0.3, 0, 1) * np.clip((2.0 - x) / 0.5, 0, 1) - 0.062 * np.exp(-((a - 0.70) / 0.19) ** 2) * np.exp(-((x - 1.21) / 0.42) ** 2),
    "green": {
        "belt": 0.735, "width": [(-1.7, 0.56), (-0.9, 0.655), (-0.1, 0.705), (0.9, 0.66)], "lean": 0.50, "barrel": 0.25,
        "roof": [(-1.6, 0.98), (-0.8, 1.075), (-0.25, 1.108), (0.2, 1.095), (0.6, 1.04)], "crown": 0.085,
        "screen": ((1.06, 0.735), (0.20, 1.09)), "screen_bow": 0.24, "rear": ((-1.68, 0.83), (-0.62, 1.085)), "rear_bow": 0.04,
        "round_side": 0.07, "round_screen": 0.06, "round_rear": 0.05,
    },
}
WHEELS = {"front": 1.21, "rear": -1.21, "track": 0.74, "radius": 0.31, "rim": 0.200, "width": 0.225}


def build(glb):
    b = Body(SPEC)
    arches(b)
    # Slim lamps under clear covers, dark mouth below
    for s in (1, -1):
        name = "lampL" if s > 0 else "lampR"
        look = dict(u=(0, s, 0), w=(0, 0, 1), look=(1, 0, 0.6))
        b.lamp(stencil(rounded([(0.335, 0.425), (0.70, 0.445), (0.755, 0.495), (0.70, 0.525), (0.345, 0.488)], 0.012), u=(0, s, 0), w=(0, 0, 1), look=(1, 0, 0.6), least=0.0), name, "lensClear", deep=0.055)
        b.lamp(both(stencil(slab(0.765, 0.90, 0.425, 0.462, 0.010), u=(0, s, 0), w=(0, 0, 1), look=(1, 0, 0), least=-0.4), lambda x, a, z: 1.45 - x), name, "lensAmber", deep=0.015)
    mouth = b.recess(stencil(rounded([(-0.52, 0.215), (0.52, 0.215), (0.46, 0.335), (-0.46, 0.335)], 0.03), **FRONT, least=0.0), "grille", "blackTrim", deep=0.05)
    for k in range(3):
        zz = 0.245 + k * 0.032
        b.strip(mouth, stencil([(-0.5, zz), (0.5, zz), (0.5, zz + 0.006), (-0.5, zz + 0.006)], **FRONT, least=0.0), "grille", "blackTrim", out=-0.012, r=0.002)
    badge, _ = clip(b.shell, stencil(rounded([(-0.035, 0.405), (0, 0.385), (0.035, 0.405), (0.030, 0.445), (-0.030, 0.445)], 0.008), u=(0, 1, 0), w=(0, 0, 1), look=(1, 0, 0.6), least=0.0), b.f)
    b.put("shell", "chrome", hem(Mesh(badge.v + badge.n * 0.002, badge.n, badge.t), 0.003, 0.008))
    # Tail: a dark band with long lamps
    zt = 0.655
    band = b.take(both(stencil(slab(-0.80, 0.80, zt - 0.072, zt + 0.072, 0.03), **BACK, least=-0.05), lambda x, a, z: x + 1.72), 0.003)
    for s in (1, -1):
        name = "tailL" if s > 0 else "tailR"
        look = dict(u=(0, s, 0), w=(0, 0, 1), look=(-1, 0, 0))
        red = stencil(slab(0.33, 0.745, zt - 0.050, zt + 0.050, 0.02), **look, least=-0.05)
        band = b.lamp(both(red, lambda x, a, z: a - 0.60), name, "lensRed", deep=0.03, mesh=band)
        band = b.lamp(both(red, lambda x, a, z: 0.606 - a), name, "lensAmber", deep=0.03, mesh=band)
    b.put("shell", "blackTrim", hem(band, 0.002, 0.012))
    b.recess(stencil(slab(-0.62, 0.62, 0.215, 0.315, 0.03), **BACK, least=0.0), "shell", "blackTrim", deep=0.04)
    # Engine cover with louvres, front lid
    lid = [(-1.90, 0), (-1.895, 0.45), (-1.86, 0.605), (-1.10, 0.60), (-0.93, 0.56), (-0.92, 0)]
    cover = b.take(stencil(mirrored_outline(lid, 0.03), **UP, least=0.25))
    for k in range(6):
        x = -1.13 - k * 0.088
        slot, cover = b.take(stencil(slab(x - 0.056, x, -0.375, 0.375, 0.012), **UP, least=0.2), 0, cover)
        b.put("boot", "blackTrim", Mesh(slot.v - slot.n * 0.022, slot.n, slot.t))
        blade = Mesh(slot.v + slot.n * ((slot.v[:, 0:1] - (x - 0.056)) / 0.056 * -0.018 + 0.016), slot.n, slot.t)
        part, _ = clip(blade, lambda v, n: x - 0.034 - v[:, 0])
        b.put("boot", "paint", hem(part, 0.002, 0.006))
    b.put("boot", "paint", hem(cover))
    half = [(1.13, 0), (1.115, 0.36), (1.06, 0.60), (1.35, 0.615), (1.70, 0.575), (1.83, 0.32), (1.86, 0)]
    b.put("bonnet", "paint", hem(b.take(stencil(mirrored_outline(half, 0.03), **UP, least=0.3))))
    l = np.hypot(0.86, 0.355)
    screen = stencil(rounded([(-0.625, 0.075), (0.625, 0.075), (0.485, 0.885), (-0.485, 0.885)], 0.07), (0, 1, 0), (-0.86 / l, 0, 0.355 / l), (0.355 / l, 0, 0.86 / l), (1.06, 0, 0.735), least=0.45)
    b.shell = b.glass(b.shell, screen, "shell", material="glassFront")
    l = np.hypot(1.06, 0.255)
    b.shell = b.glass(b.shell, stencil(rounded([(-0.45, 0.835), (0.45, 0.835), (0.41, 1.045), (-0.41, 1.045)], 0.03), (0, -1, 0), (1.06 / l, 0, 0.255 / l), (-0.255 / l, 0, 1.06 / l), (-1.68, 0, 0.83), least=0.3), "shell")
    doors(b, rounded([(0.80, 0.215, 0.05), (0.845, 0.50, 0.3), (0.79, 0.775, 0.03), (0.13, 1.045, 0.06), (-0.40, 1.055, 0.05), (-0.545, 0.775, 0.2), (-0.50, 0.215, 0.05)], 0.04),
          rounded([(0.625, 0.800, 0.03), (0.10, 1.018, 0.05), (-0.365, 1.026, 0.035), (-0.475, 0.800, 0.03)], 0.025), (-0.40, 0.70), (0.50, 0.815), mirror_kind=dict(size=0.92, lift=0.06, out=0.125))
    # Air for the engine behind the door
    for s in (1, -1):
        intake = b.take(side(rounded([(-0.575, 0.40), (-0.60, 0.68), (-0.865, 0.735), (-0.80, 0.42)], 0.03), s, least=0.1), 0)
        b.put("shell", "blackTrim", Mesh(intake.v - intake.n * 0.055, intake.n, intake.t))
        for k in range(3):
            fin, _ = clip(intake, side([(-0.90, 0.475 + k * 0.075), (-0.56, 0.455 + k * 0.075), (-0.56, 0.467 + k * 0.075), (-0.90, 0.487 + k * 0.075)], s, least=0.1))
            b.put("shell", "blackTrim", hem(Mesh(fin.v - fin.n * 0.012, fin.n, fin.t), 0.003, 0.03))
        b.strip(b.shell, side([(-0.84, 0.155), (0.84, 0.155), (0.84, 0.235), (-0.84, 0.235)], s, least=-0.2), "shell", "blackTrim", out=0.010)
    wings(b, [(0.86, 0.18), (0.88, 0.70), (0.93, 1.0), (2.2, 1.0), (2.2, 0.40), (1.66, 0.36), (1.66, 0.18)], lambda x, a, z: 0.620 - a)
    flap(b, -0.98, 0.79, 1, 0.055)
    close(b, 0.24)
    b.bumper("bumperF", "plastic", 0.290, 0.105, 1.66, out=0.012, front=True, r=0.03)
    b.bumper("bumperR", "plastic", 0.440, 0.115, 1.66, out=0.014, front=False, r=0.03)
    plate(b, "bumperF", 2.055, 0.375, True, lean=0.35)
    plate(b, "bumperR", -1.990, 0.440, False)
    wipers(b, (1.06, 0.735), (0.20, 1.09), ((0.02, 0.50), (-0.34, 0.06)), up=0.09)
    for y in (0.13, -0.13):
        pipe(b, -1.86, y, 0.255, 0.034, 0.17)
    cabin(b, dx=0.03, dz=-0.185, half=0.66, seat_x=-0.13, seat_back=0.47, seat_width=0.235, rear=False, floor_z=0.175, wheel_r=0.175, wheel_z=0.815, y=0.35)
    order = {"doorL": (0.80, 0.78, 0.5), "doorR": (0.80, -0.78, 0.5), "bonnet": (1.12, 0, 0.74), "boot": (-0.90, 0, 1.0), "bumperF": (1.95, 0, 0.3), "bumperR": (-1.95, 0, 0.44), "wingL": (1.2, 0.78, 0.5), "wingR": (1.2, -0.78, 0.5), "lampL": (1.8, 0.5, 0.47), "lampR": (1.8, -0.5, 0.47), "tailL": (-1.95, 0.55, 0.65), "tailR": (-1.95, -0.55, 0.65), "grille": (1.98, 0, 0.27), "steering": tuple(b.hub)}
    finish(glb, b, order, WHEELS, [-0.17, 0.35, 0.90], {"engine": [-1.05, 0, 0.32], "spoiler": [-1.90, 0, 0.848, 0.70], "seats": [[-0.10, 0.35, 0.235], [-0.10, -0.35, 0.235]], "cage": [-0.50, 0.55, 1.02, 0.18], "exhaust": [-2.03, 0.13, 0.255]})
