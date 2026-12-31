"""Harrow Drover: pickup with a bench seat, 1978."""
from common import *

BED = (-1.475, 0, 1.36), (0.735, 0.665, 0.56)
SPEC = {
    "box": ((-2.42, -1.02, 0.20), (2.40, 1.02, 1.80)),
    "width": [(-2.35, 0.835), (-1.4, 0.850), (0, 0.850), (1.3, 0.845), (2.0, 0.825), (2.3, 0.80)],
    "top": [(-2.4, 1.075), (-0.8, 1.075), (0.4, 1.085), (1.0, 1.078), (1.8, 1.045), (2.3, 1.01)],
    "crease": [(-2.35, 0.905), (0, 0.905), (2.3, 0.885)],
    "nose": {"x": 2.245, "z": 0.65, "slant": 0.02, "curve": 0.12, "bow": 0.08},
    "tail": {"x": 2.27, "z": 0.65, "slant": 0.0, "curve": 0.0, "bow": 0.015},
    "round": {"crease": 0.02, "top_side": 0.055, "ends": 0.05, "join": 0.03},
    "arches": [(1.475, 0.36, 0.43), (-1.475, 0.36, 0.43)],
    "flare": 0.030, "flare_soft": 0.06, "tilt": 0.07, "belly": 0.2, "under": 0.02, "tuck_from": 0.55, "tuck": 0.8,
    "crown": 0.045, "floor": 0.32, "track": 0.76, "h": 0.0145,
    "cut": lambda x, y, z: box(x, np.abs(y), z, *BED, 0.05),
    "green": {
        "belt": 1.08, "width": [(-0.7, 0.755), (0.2, 0.765), (0.9, 0.735)], "lean": 0.19, "barrel": 0.10,
        "roof": [(-0.75, 1.695), (-0.2, 1.735), (0.3, 1.725), (0.6, 1.68)], "crown": 0.07,
        "screen": ((0.86, 1.08), (0.40, 1.69)), "screen_bow": 0.13, "rear": ((-0.700, 1.08), (-0.625, 1.70)), "rear_bow": 0.02,
        "round_side": 0.085, "round_screen": 0.06, "round_rear": 0.05,
    },
}
WHEELS = {"front": 1.475, "rear": -1.475, "track": 0.76, "radius": 0.36, "rim": 0.205, "width": 0.205}


def build(glb):
    b = Body(SPEC)
    arches(b, deep=0.46, inner=0.45)
    z = 0.845
    # Upright face: wide grille with a chrome frame, round lamps in square plates
    face = solid(b.f, (2.0, -0.95, 0.5), (2.40, 0.95, 1.12), 0.014)
    b.recess(stencil(slab(-0.72, 0.72, z - 0.115, z + 0.115, 0.025), **FRONT, least=0.0), "grille", "blackTrim", deep=0.045)
    frame, _ = clip(clip(face, stencil(slab(-0.745, 0.745, z - 0.140, z + 0.140, 0.035), **FRONT, least=0.0))[0], lambda v, n: -stencil(slab(-0.72, 0.72, z - 0.115, z + 0.115, 0.025), **FRONT, least=-9)(v, n))
    b.put("grille", "chrome", hem(Mesh(frame.v + frame.n * 0.006, frame.n, frame.t), 0.005, 0.02))
    for k in range(4):
        zz = z - 0.078 + k * 0.052
        bar, _ = clip(face, stencil([(-0.44, zz - 0.009), (0.44, zz - 0.009), (0.44, zz + 0.009), (-0.44, zz + 0.009)], **FRONT, least=0.0))
        b.put("grille", "alloy", hem(Mesh(bar.v - bar.n * 0.012, bar.n, bar.t), 0.004, 0.02))
    badge, _ = clip(face, stencil(slab(-0.13, 0.13, z - 0.03, z + 0.03, 0.01), **FRONT, least=0.0))
    b.put("grille", "blackTrim", hem(Mesh(badge.v + badge.n * 0.002, badge.n, badge.t), 0.004, 0.02))
    for s in (1, -1):
        name = "lampL" if s > 0 else "lampR"
        look = dict(u=(0, s, 0), w=(0, 0, 1), look=(1, 0, 0))
        back_plate, _ = clip(clip(face, stencil(slab(0.47, 0.70, z - 0.10, z + 0.10, 0.02), **look, least=0.0))[0], lambda v, n: 0.0885 - np.hypot(v[:, 1] * s - 0.585, v[:, 2] - z))
        b.put(name, "alloy", hem(Mesh(back_plate.v - back_plate.n * 0.008, back_plate.n, back_plate.t), 0.004, 0.02))
        pane, _ = clip(face, stencil(ring(0.585, z, 0.088), **look, least=0.0))
        b.put(name, "lensClear", hem(Mesh(pane.v + pane.n * 0.004, pane.n, pane.t), 0.004, 0.016))
        depth = np.clip(0.088 - np.hypot(pane.v[:, 1] * s - 0.585, pane.v[:, 2] - z), 0, 0.075) + 0.008
        b.put(name, "reflector", Mesh(pane.v - pane.n * depth[:, None], pane.n, pane.t))
        b.lamp(both(stencil(slab(0.752, 0.90, z - 0.095, z + 0.095, 0.012), **look, least=-0.35), lambda x, a, zz: 2.05 - x), name, "lensAmber", deep=0.02)
    b.recess(stencil(slab(-0.50, 0.50, 0.415, 0.515, 0.02), **FRONT, least=0.0), "shell", "blackTrim", deep=0.03)
    # Tail lamps on the corners, tailgate between them
    for s in (1, -1):
        name = "tailL" if s > 0 else "tailR"
        look = dict(u=(0, s, 0), w=(0, 0, 1), look=(-1, 0, 0))
        b.lamp(both(stencil(slab(0.700, 0.90, 0.79, 0.985, 0.014), **look, least=-0.25), lambda x, a, zz: x + 2.16), name, "lensRed", deep=0.025)
        b.lamp(both(stencil(slab(0.700, 0.90, 0.70, 0.785, 0.014), **look, least=-0.25), lambda x, a, zz: x + 2.16), name, "lensAmber", deep=0.025)
    gate = b.take(both(stencil(slab(-0.655, 0.655, 0.615, 1.3, 0.02), **BACK, least=-1.5), lambda x, a, zz: x + 2.19))
    b.put("boot", "paint", hem(gate))
    letters, _ = clip(gate, stencil(slab(-0.34, 0.34, 0.80, 0.90, 0.015), **BACK, least=0.5))
    b.put("boot", "blackTrim", hem(Mesh(letters.v + letters.n * 0.002, letters.n, letters.t), 0.002, 0.006))
    half = [(0.955, 0), (0.94, 0.40), (0.90, 0.715), (1.5, 0.715), (2.165, 0.70), (2.185, 0.40), (2.19, 0)]
    b.put("bonnet", "paint", hem(b.take(stencil(mirrored_outline(half, 0.03), **UP, least=0.3))))
    l = np.hypot(0.46, 0.61)
    screen = stencil(rounded([(-0.665, 0.055), (0.665, 0.055), (0.570, 0.70), (-0.570, 0.70)], 0.06), (0, 1, 0), (-0.46 / l, 0, 0.61 / l), (0.61 / l, 0, 0.46 / l), (0.86, 0, 1.08), least=0.4)
    b.shell = b.glass(b.shell, screen, "shell", material="glassFront")
    b.shell = b.glass(b.shell, stencil(slab(-0.535, 0.535, 1.16, 1.60, 0.05), **BACK, least=0.4), "shell")
    doors(b, rounded([(0.775, 0.42, 0.05), (0.80, 0.85, 0.3), (0.775, 1.095, 0.03), (0.40, 1.625, 0.06), (-0.49, 1.665, 0.05), (-0.545, 1.09, 0.3), (-0.54, 0.42, 0.05)], 0.04),
          rounded([(0.665, 1.145, 0.03), (0.345, 1.585, 0.05), (-0.440, 1.615, 0.04), (-0.480, 1.145, 0.03)], 0.03), (-0.40, 0.985), (0.62, 1.17), band=[(-1.0, 1.0, 0.655, 0.690, "door"), (-2.18, -0.5435, 0.655, 0.690, "shell"), (0.803, 2.1, 0.655, 0.690, "shell")], mirror_kind=dict(size=1.25, lift=0.10, out=0.15))
    wings(b, [(0.83, 0.30), (0.83, 1.02), (0.875, 1.4), (2.4, 1.4), (2.4, 0.30)], lambda x, a, z: 0.720 - a)
    flap(b, -0.86, 0.90, 1, 0.065)
    close(b, 0.46)
    b.bumper("bumperF", "chrome", 0.605, 0.062, 1.95, out=0.075, front=True, r=0.025)
    b.bumper("bumperR", "chrome", 0.535, 0.055, 2.02, out=0.075, front=False, r=0.025)
    plate(b, "bumperF", 2.325, 0.605, True)
    plate(b, "bumperR", -2.350, 0.535, False)
    wipers(b, (0.86, 1.08), (0.40, 1.69), ((0.10, 0.56), (-0.46, 0.02)))
    pipe(b, -2.05, -0.52, 0.36, 0.027, 0.24)
    # Ladder frame under the bed, ribs on its floor, a hoop behind the cab
    for s in (1, -1):
        b.put("shell", "under", rounded_block((-0.1, 0.40 * s, 0.375), (2.15, 0.045, 0.055), 0.01, 0.03))
    for k in range(7):
        b.put("shell", "under", rounded_block((-1.475, -0.54 + k * 0.18, 0.806), (0.70, 0.022, 0.016), 0.006, 0.011))
    a = 0.60
    hoop = lambda x, y, z: np.minimum(np.minimum(capsule(x, np.abs(y), z, (-0.80, a, 0.85), (-0.80, a - 0.03, 1.60), 0.026), capsule(x, np.abs(y), z, (-0.80, a - 0.03, 1.60), (-0.80, a - 0.10, 1.68), 0.026)), capsule(x, np.abs(y), z, (-0.80, a - 0.10, 1.68), (-0.80, 0, 1.68), 0.026))
    b.put("hoop", "blackTrim", solid(hoop, (-0.84, -0.66, 0.80), (-0.76, 0.66, 1.73), 0.011))
    cabin(b, dx=0.13, dz=0.27, half=0.725, bench=True, seat_x=-0.28, rear=False, floor_z=0.47, wheel_r=0.205, wheel_z=0.84, y=0.38)
    order = {"doorL": (0.78, 0.80, 0.8), "doorR": (0.78, -0.80, 0.8), "bonnet": (0.95, 0, 1.08), "boot": (-2.25, 0, 0.62), "bumperF": (2.25, 0, 0.6), "bumperR": (-2.25, 0, 0.53), "wingL": (1.5, 0.78, 0.8), "wingR": (1.5, -0.78, 0.8), "lampL": (2.2, 0.6, 0.85), "lampR": (2.2, -0.6, 0.85), "tailL": (-2.2, 0.8, 0.85), "tailR": (-2.2, -0.8, 0.85), "grille": (2.2, 0, 0.85), "steering": tuple(b.hub)}
    finish(glb, b, order, WHEELS, [-0.14, 0.38, 1.445], {"engine": [1.42, 0, 0.52], "spoiler": [-2.24, 0, 1.082, 0.72], "seats": [[-0.15, 0.36, 0.69], [-0.15, -0.36, 0.69]], "cage": [-0.52, 0.62, 1.62, 0.47], "exhaust": [-2.28, -0.52, 0.36]})
