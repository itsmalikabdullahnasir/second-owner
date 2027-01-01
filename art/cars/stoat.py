"""Tarn Stoat Turbo: a small hatchback with swollen arches, four driven wheels and bad manners, 1985."""
from common import *

SPEC = {
    "box": ((-1.98, -1.02, 0.12), (2.04, 1.02, 1.46)),
    "width": [(-1.92, 0.790), (-1.55, 0.850), (-1.20, 0.880), (-0.72, 0.835), (-0.25, 0.785), (0.45, 0.785), (0.80, 0.830), (1.21, 0.868), (1.60, 0.835), (1.98, 0.770)],
    "top": [(-1.95, 0.905), (-1.0, 0.905), (0.2, 0.905), (0.8, 0.890), (1.3, 0.845), (1.75, 0.785), (1.98, 0.745)],
    "crease": [(-1.9, 0.760), (0, 0.735), (1.95, 0.680)],
    "nose": {"x": 1.930, "z": 0.45, "slant": 0.10, "curve": 0.0, "bow": 0.13},
    "tail": {"x": 1.860, "z": 0.45, "slant": 0.05, "curve": 0.05, "bow": 0.08},
    "round": {"crease": 0.018, "top_side": 0.045, "ends": 0.055, "join": 0.025, "join_rear": 0.05, "join_from": -1.4},
    "arches": [(1.205, 0.315, 0.362), (-1.205, 0.315, 0.362)],
    "flare": 0.038, "flare_soft": 0.075, "tilt": 0.09, "belly": 0.25, "under": 0.02, "tuck_from": 0.40, "tuck": 1.0,
    "crown": 0.050, "floor": 0.165, "track": 0.755,
    "hump": lambda x, a: -0.022 * np.clip((0.36 - a) / 0.04, 0, 1) * np.clip((x - 0.90) / 0.10, 0, 1) * np.clip((1.78 - x) / 0.10, 0, 1),
    "green": {
        "belt": 0.890, "width": [(-1.9, 0.625), (-1.0, 0.690), (0.2, 0.705), (0.9, 0.670)], "lean": 0.24, "barrel": 0.10,
        "roof": [(-1.7, 1.345), (-0.9, 1.380), (-0.1, 1.385), (0.5, 1.33)], "crown": 0.060,
        "screen": ((0.88, 0.890), (0.33, 1.350)), "screen_bow": 0.13, "rear": ((-1.86, 0.900), (-1.50, 1.335)), "rear_bow": 0.07,
        "round_side": 0.050, "round_screen": 0.045, "round_rear": 0.045,
    },
}
WHEELS = {"front": 1.205, "rear": -1.205, "track": 0.755, "radius": 0.315, "rim": 0.200, "width": 0.215}


def build(glb):
    b = Body(SPEC)
    arches(b)
    # Two square lamps on each side, a small one inside a large one, and a grille like a letterbox
    z0, z1 = 0.575, 0.700
    for s in (1, -1):
        name = "lampL" if s > 0 else "lampR"
        look = dict(u=(0, s, 0), w=(0, 0, 1), look=(1, 0, 0))
        b.lamp(stencil(slab(0.520, 0.690, z0, z1, 0.012), **look, least=0.0), name, "lensClear", deep=0.07)
        b.lamp(stencil(slab(0.395, 0.510, z0, z1, 0.012), **look, least=0.0), name, "lensClear", deep=0.05)
        b.lamp(both(stencil(slab(0.700, 0.90, z0, z1, 0.010), **look, least=-0.45), lambda x, a, zz: 1.60 - x), name, "lensAmber", deep=0.02)
    hole = b.recess(stencil(slab(-0.385, 0.385, z0, z1, 0.010), **FRONT, least=0.0), "grille", "blackTrim", deep=0.045)
    for k in range(3):
        zz = z0 + 0.022 + k * 0.036
        b.strip(hole, stencil([(-0.38, zz), (0.38, zz), (0.38, zz + 0.010), (-0.38, zz + 0.010)], **FRONT, least=0.0), "grille", "blackTrim", out=-0.006, r=0.002)
    b.strip(hole, stencil([(-0.385, z1 - 0.014), (0.385, z1 - 0.014), (0.385, z1 - 0.004), (-0.385, z1 - 0.004)], **FRONT, least=0.0), "grille", "caliper", out=-0.002, r=0.002)
    b.strip(hole, stencil([(0.215, 0.612), (0.262, 0.612), (0.305, 0.640), (0.345, 0.628), (0.355, 0.645), (0.300, 0.662), (0.240, 0.650), (0.205, 0.668)], **FRONT, least=0.0), "grille", "chrome", out=0.0, r=0.002)
    # Tail
    for s in (1, -1):
        name = "tailL" if s > 0 else "tailR"
        look = dict(u=(0, s, 0), w=(0, 0, 1), look=(-1, 0, 0))
        b.lamp(both(stencil(slab(0.585, 0.90, 0.740, 0.850, 0.012), **look, least=-0.25), lambda x, a, zz: x + 1.700), name, "lensRed", deep=0.025)
        b.lamp(both(stencil(slab(0.585, 0.90, 0.640, 0.735, 0.012), **look, least=-0.25), lambda x, a, zz: x + 1.700), name, "lensAmber", deep=0.025)
    back = dict(u=(0, 1, 0), w=(0, 0, 1), look=(-1, 0, 0.45))
    gate = stencil(rounded([(-0.565, 0.580), (0.565, 0.580), (0.572, 0.89), (0.500, 1.338), (-0.500, 1.338), (-0.572, 0.89)], 0.030), **back, least=0.10)
    hatch = b.take(lambda v, n: np.maximum(gate(v, n), v[:, 0] + 0.9))
    hatch = b.glass(hatch, stencil(rounded([(-0.505, 0.950), (0.505, 0.950), (0.455, 1.290), (-0.455, 1.290)], 0.04), **back, least=0.10), "boot")
    hatch = b.glass(hatch, stencil(slab(-0.545, 0.545, 0.690, 0.800, 0.010), **BACK, least=0.0), "boot", seal=0.006, seal_material="blackTrim", material="blackTrim")
    b.put("boot", "paint", hem(hatch))
    # A little roof over the rear window
    b.put("boot", "blackTrim", solid(lambda x, y, zz: smax(np.abs(zz - 1.352 - 0.10 * np.clip(-1.42 - x, 0, 1) + 0.05 * y * y) - 0.011, np.maximum(np.abs(x + 1.545) - 0.125, np.abs(y) - 0.545), 0.008), (-1.69, -0.57, 1.30), (-1.40, 0.57, 1.42), 0.0095))
    half = [(0.965, 0), (0.945, 0.36), (0.875, 0.685), (1.25, 0.705), (1.800, 0.665), (1.840, 0.32), (1.845, 0)]
    bonnet = b.take(stencil(mirrored_outline(half, 0.03), **UP, least=0.3))
    # Three slots on each side and a square mouth in the middle feed the turbo
    mouth, bonnet = b.take(stencil(rounded([(1.05, -0.16), (1.17, -0.16), (1.17, 0.16), (1.05, 0.16)], 0.014), **UP, least=0.2), 0, bonnet)
    b.put("bonnet", "blackTrim", Mesh(mouth.v - mouth.n * 0.026, mouth.n, mouth.t))
    b.put("bonnet", "paint", rounded_block((1.095, 0, 0.930), (0.085, 0.185, 0.022), 0.016, 0.009))
    for s in (1, -1):
        for k in range(3):
            x = 1.58 - k * 0.085
            slot, bonnet = b.take(stencil(rounded([(x, s * 0.10), (x + 0.040, s * 0.10), (x + 0.040, s * 0.31), (x, s * 0.31)][::s], 0.008), **UP, least=0.2), 0, bonnet)
            b.put("bonnet", "blackTrim", Mesh(slot.v - slot.n * 0.022, slot.n, slot.t))
    b.put("bonnet", "paint", hem(bonnet))
    l = np.hypot(0.55, 0.46)
    screen = stencil(rounded([(-0.625, 0.045), (0.625, 0.045), (0.560, 0.655), (-0.560, 0.655)], 0.045), (0, 1, 0), (-0.55 / l, 0, 0.46 / l), (0.46 / l, 0, 0.55 / l), (0.88, 0, 0.890), least=0.45)
    b.shell = b.glass(b.shell, screen, "shell", material="glassFront")
    doors(b, rounded([(0.680, 0.250, 0.05), (0.700, 0.60, 0.3), (0.680, 0.895, 0.03), (0.265, 1.305, 0.05), (-0.360, 1.325, 0.04), (-0.420, 0.895, 0.3), (-0.400, 0.250, 0.05)], 0.035),
          rounded([(0.580, 0.930, 0.025), (0.235, 1.270, 0.04), (-0.325, 1.288, 0.03), (-0.370, 0.930, 0.03)], 0.025), (-0.30, 0.785), (0.540, 0.945),
          quarter=rounded([(-0.475, 0.930, 0.025), (-0.435, 1.288, 0.03), (-1.180, 1.272, 0.04), (-1.330, 0.930, 0.035)], 0.025), mirror_kind=dict(size=0.95, lift=0.05, out=0.11))
    for s in (1, -1):
        b.strip(b.shell, side([(-0.82, 0.175), (0.82, 0.175), (0.82, 0.265), (-0.82, 0.265)], s, least=-0.2), "shell", "blackTrim", out=0.014)
        # The pillar behind the rear window breathes too
        for k in range(4):
            zz = 1.00 + k * 0.055
            b.strip(b.shell, side([(-1.56 + k * 0.016, zz), (-1.43 + k * 0.016, zz), (-1.43 + k * 0.016, zz + 0.022), (-1.56 + k * 0.016, zz + 0.022)], s, least=0.1), "shell", "blackTrim", out=0.005)
    wings(b, [(0.720, 0.20), (0.720, 0.80), (0.755, 1.2), (2.05, 1.2), (2.05, 0.20)], lambda x, a, z: 0.712 - a)
    flap(b, -1.52, 0.835, 1, 0.055)
    close(b)
    b.bumper("bumperF", "plastic", 0.395, 0.125, 1.57, out=0.030, front=True, r=0.028)
    b.bumper("bumperR", "plastic", 0.420, 0.115, 1.54, out=0.030, front=False, r=0.028)
    for y in (0.48, -0.48):
        # Driving lamps sunk into the bumper
        m, _ = clip(b.parts["bumperF"]["plastic"], stencil(ring(y, 0.395, 0.080), **FRONT, least=0.0))
        b.put("bumperF", "blackTrim", hem(Mesh(m.v + m.n * 0.003, m.n, m.t), 0.002, 0.006))
        m, _ = clip(b.parts["bumperF"]["plastic"], stencil(ring(y, 0.395, 0.066), **FRONT, least=0.0))
        b.put("bumperF", "lensClear", hem(Mesh(m.v + m.n * 0.010, m.n, m.t), 0.003, 0.006))
        b.put("bumperF", "reflector", Mesh(m.v + m.n * 0.005, m.n, m.t))
    m, _ = clip(b.parts["bumperF"]["plastic"], stencil(slab(-0.33, 0.33, 0.295, 0.335, 0.012), **FRONT, least=0.0))
    b.put("bumperF", "blackTrim", hem(Mesh(m.v + m.n * 0.003, m.n, m.t), 0.002, 0.006))
    plate(b, "bumperF", 1.965, 0.425, True)
    plate(b, "bumperR", -1.900, 0.430, False)
    wipers(b, (0.88, 0.890), (0.33, 1.350), ((0.08, 0.50), (-0.42, 0.02)))
    pipe(b, -1.80, -0.47, 0.225, 0.040, 0.17)
    cabin(b, dx=0.0, dz=0.0, half=0.645, seat_x=-0.10, seat_back=0.56, seat_width=0.25, rear=True, floor_z=0.245)
    order = {"doorL": (0.69, 0.76, 0.6), "doorR": (0.69, -0.76, 0.6), "bonnet": (0.96, 0, 0.89), "boot": (-1.50, 0, 1.34), "bumperF": (1.85, 0, 0.4), "bumperR": (-1.80, 0, 0.42), "wingL": (1.2, 0.75, 0.6), "wingR": (1.2, -0.75, 0.6), "lampL": (1.85, 0.5, 0.64), "lampR": (1.85, -0.5, 0.64), "tailL": (-1.8, 0.7, 0.75), "tailR": (-1.8, -0.7, 0.75), "grille": (1.88, 0, 0.64), "steering": tuple(b.hub)}
    finish(glb, b, order, WHEELS, [-0.12, 0.35, 1.115], {"engine": [1.20, 0, 0.36], "spoiler": [-1.56, 0, 1.372, 0.50], "seats": [[-0.10, 0.345, 0.42], [-0.10, -0.345, 0.42]], "cage": [-0.50, 0.53, 1.27, 0.245], "exhaust": [-1.97, -0.47, 0.225]})
