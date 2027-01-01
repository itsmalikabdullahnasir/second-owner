"""Varga Rook R: a boxy coupe built for racing first and for the road because the rules said so, 1990."""
from common import *


def boxed(x, a, z=None):
    return 0


SPEC = {
    "box": ((-2.26, -1.04, 0.07), (2.30, 1.04, 1.40)),
    "width": [(-2.15, 0.815), (-1.75, 0.865), (-1.28, 0.885), (-0.80, 0.835), (-0.3, 0.792), (0.5, 0.790), (0.85, 0.815), (1.29, 0.868), (1.75, 0.835), (2.2, 0.775)],
    "top": [(-2.2, 0.945), (-1.6, 0.955), (-0.9, 0.925), (0.2, 0.895), (0.8, 0.875), (1.3, 0.835), (1.8, 0.775), (2.2, 0.715)],
    "crease": [(-2.2, 0.775), (-1.2, 0.765), (0, 0.715), (1.2, 0.695), (2.2, 0.625)],
    "nose": {"x": 2.155, "z": 0.45, "slant": 0.14, "curve": 0.06, "bow": 0.20},
    "tail": {"x": 2.105, "z": 0.45, "slant": 0.02, "curve": 0.10, "bow": 0.11},
    "round": {"crease": 0.030, "top_side": 0.055, "ends": 0.060, "join": 0.030, "join_rear": 0.03, "join_from": -1.0},
    "arches": [(1.285, 0.315, 0.358), (-1.285, 0.315, 0.366)],
    "flare": 0.050, "flare_soft": 0.095, "tilt": 0.13, "belly": 0.35, "under": 0.03, "tuck_from": 0.34, "tuck": 1.2,
    "crown": 0.060, "floor": 0.115, "track": 0.765,
    # A raised middle in the bonnet, with a sharp fold on each side.
    "hump": lambda x, a: -0.030 * np.clip((0.43 - a) / 0.045, 0, 1) * np.clip((x - 0.75) / 0.15, 0, 1) * np.clip((2.12 - x) / 0.25, 0, 1),
    "green": {
        "belt": 0.875, "width": [(-1.7, 0.60), (-1.0, 0.675), (-0.2, 0.705), (0.8, 0.675)], "lean": 0.30, "barrel": 0.15,
        "roof": [(-1.3, 1.255), (-0.8, 1.318), (-0.25, 1.340), (0.2, 1.322), (0.6, 1.27)], "crown": 0.080,
        "screen": ((0.80, 0.875), (0.145, 1.305)), "screen_bow": 0.17, "rear": ((-1.60, 0.925), (-1.02, 1.290)), "rear_bow": 0.09,
        "round_side": 0.060, "round_screen": 0.050, "round_rear": 0.045,
    },
}
WHEELS = {"front": 1.285, "rear": -1.285, "track": 0.765, "radius": 0.318, "rim": 0.222, "width": 0.245}


def build(glb):
    b = Body(SPEC)
    arches(b)
    # Face: one dark visor from side to side. Behind it two slim bars of light on each side, no ring, no kidney, nothing round.
    z = 0.628
    for s in (1, -1):
        name = "lampL" if s > 0 else "lampR"
        look = dict(u=(0, s, 0), w=(0, 0, 1), look=(1, 0, 0))
        b.lamp(stencil(rounded([(0.395, z - 0.040), (0.690, z - 0.032), (0.720, z + 0.050), (0.395, z + 0.046)], 0.008), **look, least=-0.05), name, "lensClear", deep=0.065)
        b.lamp(both(stencil(rounded([(0.700, z - 0.030), (0.90, z - 0.022), (0.90, z + 0.052), (0.729, z + 0.050)], 0.008), **look, least=-0.45), lambda x, a, zz: 1.66 - x), name, "lensAmber", deep=0.02)
    visor = b.recess(stencil(rounded([(-0.385, z - 0.040), (0.385, z - 0.040), (0.385, z + 0.046), (-0.385, z + 0.046)], 0.008), **FRONT, least=0.0), "grille", "blackTrim", deep=0.035)
    for k in range(9):
        y = -0.32 + k * 0.08
        if abs(y) < 0.05:
            continue
        b.strip(visor, stencil([(y - 0.006, z - 0.036), (y + 0.006, z - 0.036), (y + 0.006, z + 0.042), (y - 0.006, z + 0.042)], **FRONT, least=0.0), "grille", "blackTrim", out=-0.008, r=0.002)
    # Badge: a chess tower
    tower = [(-0.030, z - 0.034), (0.030, z - 0.034), (0.022, z - 0.016), (0.020, z + 0.010), (0.030, z + 0.016), (0.030, z + 0.038), (0.014, z + 0.038), (0.014, z + 0.027), (-0.014, z + 0.027), (-0.014, z + 0.038), (-0.030, z + 0.038), (-0.030, z + 0.016), (-0.020, z + 0.010), (-0.022, z - 0.016)]
    mark, _ = clip(visor, stencil(tower, **FRONT, least=0.0))
    b.put("grille", "chrome", hem(Mesh(mark.v - mark.n * 0.004, mark.n, mark.t), 0.002, 0.014))
    # Boot, cut low; a dark panel holds three upright lamps on each side
    zt = 0.700
    band = b.take(both(stencil(slab(-0.84, 0.84, zt - 0.082, zt + 0.082, 0.014), **BACK, least=-0.05), lambda x, a, zz: x + 1.86), 0.003)
    for s in (1, -1):
        name = "tailL" if s > 0 else "tailR"
        look = dict(u=(0, s, 0), w=(0, 0, 1), look=(-1, 0, 0))
        for y, m in ((0.700, "lensRed"), (0.585, "lensAmber"), (0.470, "lensRed")):
            band = b.lamp(stencil(rounded([(y - 0.050, zt - 0.066), (y + 0.036, zt - 0.066), (y + 0.050, zt + 0.066), (y - 0.036, zt + 0.066)], 0.008), **look, least=-0.05), name, m, deep=0.03, mesh=band)
    b.put("shell", "blackTrim", hem(band, 0.002, 0.012))
    lid = [(-2.085, 0), (-2.08, 0.40), (-2.04, 0.655), (-1.75, 0.690), (-1.60, 0.600), (-1.575, 0)]
    b.put("boot", "paint", hem(b.take(stencil(mirrored_outline(lid, 0.03), **UP, least=0.3))))
    half = [(0.875, 0), (0.855, 0.36), (0.790, 0.665), (1.28, 0.700), (1.95, 0.665), (2.045, 0.35), (2.055, 0)]
    bonnet = b.take(stencil(mirrored_outline(half, 0.03), **UP, least=0.3))
    # Two cuts let the hot air out, leaning like the lamps at the back
    for s in (1, -1):
        for k in range(3):
            x = 1.52 - k * 0.115
            slot, bonnet = b.take(stencil([(x, s * 0.13), (x + 0.055, s * 0.13), (x + 0.005, s * 0.345), (x - 0.050, s * 0.345)][::s], **UP, least=0.2), 0, bonnet)
            b.put("bonnet", "blackTrim", Mesh(slot.v - slot.n * 0.024, slot.n, slot.t))
    b.put("bonnet", "paint", hem(bonnet))
    # Glass
    l = np.hypot(0.655, 0.430)
    screen = stencil(rounded([(-0.625, 0.050), (0.625, 0.050), (0.525, 0.715), (-0.525, 0.715)], 0.05), (0, 1, 0), (-0.655 / l, 0, 0.430 / l), (0.430 / l, 0, 0.655 / l), (0.80, 0, 0.875), least=0.45)
    b.shell = b.glass(b.shell, screen, "shell", material="glassFront")
    l = np.hypot(0.58, 0.365)
    rear = stencil(rounded([(-0.520, 0.075), (0.520, 0.075), (0.470, 0.610), (-0.470, 0.610)], 0.05), (0, -1, 0), (0.58 / l, 0, 0.365 / l), (-0.365 / l, 0, 0.58 / l), (-1.60, 0, 0.925), least=0.40)
    b.shell = b.glass(b.shell, rear, "shell")
    doors(b, rounded([(0.650, 0.215, 0.05), (0.690, 0.58, 0.3), (0.650, 0.882, 0.03), (0.095, 1.262, 0.05), (-0.480, 1.286, 0.04), (-0.560, 0.882, 0.3), (-0.535, 0.215, 0.05)], 0.04),
          rounded([(0.525, 0.920, 0.025), (0.060, 1.228, 0.04), (-0.440, 1.250, 0.03), (-0.505, 0.920, 0.03)], 0.025), (-0.43, 0.785), (0.475, 0.935),
          quarter=rounded([(-0.610, 0.920, 0.025), (-0.535, 1.250, 0.03), (-0.800, 1.236, 0.03), (-1.060, 0.965, 0.03), (-1.010, 0.920, 0.025)], 0.025), mirror_kind=dict(size=0.92, lift=0.055, out=0.115))
    for s in (1, -1):
        # Three slats on the thick pillar, a sill that stands out, and air for the rear brakes
        for k in range(3):
            x = -1.165 - k * 0.075
            b.strip(b.shell, side([(x, 0.965), (x + 0.030, 0.965), (x + 0.115 - k * 0.018, 1.10 - k * 0.022), (x + 0.085 - k * 0.018, 1.10 - k * 0.022)], s, least=0.1), "shell", "blackTrim", out=0.006)
        b.strip(b.shell, side([(-0.90, 0.135), (0.90, 0.135), (0.90, 0.225), (-0.90, 0.225)], s, least=-0.2), "shell", "blackTrim", out=0.020)
        duct = b.take(side(rounded([(-0.700, 0.335), (-0.660, 0.560), (-0.760, 0.560), (-0.800, 0.335)], 0.012), s, least=0.05), 0)
        b.put("shell", "blackTrim", Mesh(duct.v - duct.n * 0.04, duct.n, duct.t))
    wings(b, [(0.705, 0.18), (0.705, 0.875), (0.74, 1.2), (2.3, 1.2), (2.3, 0.42), (1.68, 0.40), (1.68, 0.18)], lambda x, a, z: 0.705 - a)
    flap(b, -1.58, 0.845, 1, 0.055)
    close(b, 0.27)
    b.bumper("bumperF", "paint", 0.345, 0.150, 1.70, out=0.016, front=True, r=0.03)
    b.bumper("bumperR", "paint", 0.400, 0.150, 1.72, out=0.018, front=False, r=0.03)
    face = b.parts["bumperF"]["paint"]
    # A wide mouth in the bumper, a lip that nearly touches the road, and tow eyes
    for x0, x1, zz0, zz1 in ((-0.43, 0.43, 0.255, 0.430), (0.50, 0.70, 0.270, 0.400), (-0.70, -0.50, 0.270, 0.400)):
        m, _ = clip(face, stencil(rounded([(x0, zz0), (x1, zz0), (x1 - 0.03 * np.sign(x1 + x0 + 1e-9) * (abs(x0 + x1) > 0.1), zz1), (x0, zz1)], 0.025), **FRONT, least=0.0))
        b.put("bumperF", "blackTrim", hem(Mesh(m.v + m.n * 0.003, m.n, m.t), 0.002, 0.006))
    for k in range(3):
        zz = 0.282 + k * 0.042
        m, _ = clip(face, stencil([(-0.42, zz), (0.42, zz), (0.42, zz + 0.016), (-0.42, zz + 0.016)], **FRONT, least=0.0))
        b.put("bumperF", "steel", hem(Mesh(m.v + m.n * 0.010, m.n, m.t), 0.003, 0.006))
    for y in (0.600, -0.600):
        m, _ = clip(face, stencil(ring(y, 0.335, 0.052), **FRONT, least=0.0))
        b.put("bumperF", "lensClear", hem(Mesh(m.v + m.n * 0.011, m.n, m.t), 0.003, 0.006))
        b.put("bumperF", "reflector", Mesh(m.v + m.n * 0.007, m.n, m.t))
    b.bumper("bumperF", "blackTrim", 0.150, 0.016, 1.60, out=0.070, front=True, r=0.012)
    b.put("bumperF", "caliper", rounded_block((2.15, -0.56, 0.235), (0.035, 0.012, 0.022), 0.01, 0.007))
    b.put("bumperR", "caliper", rounded_block((-2.14, 0.56, 0.235), (0.035, 0.012, 0.022), 0.01, 0.007))
    b.bumper("bumperR", "blackTrim", 0.215, 0.062, 1.80, out=0.024, front=False, r=0.02)
    plate(b, "bumperF", 2.184, 0.468, True, lean=0.10)
    plate(b, "bumperR", -2.140, 0.455, False)
    wipers(b, (0.80, 0.875), (0.145, 1.305), ((0.08, 0.52), (-0.42, 0.02)))
    for y in (-0.46, -0.56):
        pipe(b, -1.99, y, 0.205, 0.036, 0.19)
    cabin(b, dx=-0.06, dz=-0.045, half=0.645, seat_x=-0.12, seat_back=0.55, seat_width=0.245, rear=False, floor_z=0.205, wheel_r=0.178, wheel_z=0.81, y=0.345)
    order = {"doorL": (0.66, 0.76, 0.55), "doorR": (0.66, -0.76, 0.55), "bonnet": (0.87, 0, 0.88), "boot": (-1.58, 0, 0.95), "bumperF": (2.05, 0, 0.35), "bumperR": (-2.0, 0, 0.4), "wingL": (1.285, 0.78, 0.55), "wingR": (1.285, -0.78, 0.55), "lampL": (2.05, 0.55, 0.63), "lampR": (2.05, -0.55, 0.63), "tailL": (-2.05, 0.6, 0.70), "tailR": (-2.05, -0.6, 0.70), "grille": (2.10, 0, 0.63), "steering": tuple(b.hub)}
    finish(glb, b, order, WHEELS, [-0.215, 0.345, 1.085], {"engine": [1.17, 0, 0.30], "spoiler": [-1.93, 0, 0.935, 0.80], "seats": [[-0.18, 0.345, 0.37], [-0.18, -0.345, 0.37]], "cage": [-0.56, 0.545, 1.245, 0.205], "exhaust": [-2.16, -0.51, 0.205]})
