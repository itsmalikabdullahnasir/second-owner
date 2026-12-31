"""Tyres and rims. A rim is made for radius 0.165 m (13 inch) and width 0.15, and scaled in the game."""
import numpy as np

from kernel import *


def tyre(outer=0.285, inner=0.168, width=0.165):
    """Outer side towards +y. u runs around, v from the inner bead over the tread to the outer bead."""
    h = width / 2
    sh = 0.020
    p, n = [], []
    # Sidewall as a soft bulge, shoulder as an arc, nearly flat tread.
    bead = inner + 0.004
    side_h = outer - sh - bead
    for s in np.linspace(0, 1, 9):
        r = bead + side_h * s
        y = h - 0.017 * (1 - s) ** 2 * 1.0 + 0.010 * np.sin(np.pi * min(s * 1.05, 1)) - 0.004 * s
        p.append((r, y))
    y0, r0 = p[-1][1], p[-1][0]
    for a in np.linspace(0, np.pi / 2, 6)[1:]:
        p.append((r0 + sh * np.sin(a), y0 - sh * (1 - np.cos(a))))
    y1 = p[-1][1]
    for s in np.linspace(0, 1, 5)[1:]:
        y = y1 * (1 - s)
        p.append((outer + 0.0025 * (1 - (y / y1) ** 2), y))
    p = np.array(p)
    full = np.concatenate([p, (p * [1, -1])[-2::-1]])
    m = lathe(full, 72)
    return m


def rim(style, radius=0.165, width=0.15):
    """Face towards +y."""
    h = width / 2

    def f(x, y, z):
        r = np.sqrt(x * x + z * z)
        a = np.arctan2(z, x)
        barrel_r = radius - 0.020 + 0.020 * np.clip((np.abs(y) - h + 0.035) / 0.03, 0, 1) ** 2
        barrel = np.maximum(np.abs(r - barrel_r) - 0.0045, np.abs(y) - h)
        lip = np.sqrt((r - radius) ** 2 + (np.abs(y) - h) ** 2) - 0.0065
        out = smin(barrel, lip, 0.008)
        if style == "steel":
            dish = 0.030 - 0.045 * np.exp(-((r - 0.098) / 0.026) ** 2) - 0.02 * np.clip((0.06 - r) / 0.03, 0, 1)
            face = np.maximum(np.abs(y - h + dish + 0.012) - 0.004, r - barrel_r)
            k = (a / (2 * np.pi) * 10) % 1 - 0.5
            hole = np.sqrt((k * 2 * np.pi / 10 * r) ** 2 + (r - 0.121) ** 2) - 0.0125
            face = smax(face, -hole, 0.006)
            cap = np.maximum(r - 0.034 + np.clip(y - h + 0.03, 0, 1) * 0.25, np.abs(y - h + 0.035) - 0.022)
            return smin(smin(out, face, 0.01), cap, 0.006)
        if style == "slot":
            dish = 0.018 + 0.030 * np.clip((radius - 0.02 - r) / 0.03, 0, 1) - 0.012 * np.clip((0.07 - r) / 0.03, 0, 1)
            face = np.maximum(np.abs(y - h + dish + 0.008) - 0.006, r - barrel_r)
            k = ((a / (2 * np.pi) * 8) % 1 - 0.5) * 2 * np.pi / 8 * r
            hole = np.sqrt((k / 1.25) ** 2 + ((r - 0.105) / 1.7) ** 2) - 0.0155
            face = smax(face, -hole, 0.008)
            cap = np.maximum(r - 0.028, np.abs(y - h + 0.026) - 0.016)
            return smin(smin(out, face, 0.012), cap, 0.006)
        count, half, deep, split = {"five": (5, 0.021, 0.02, 0), "star": (5, 0.030, 0.045, 0.010), "mesh": (16, 0.0065, 0.022, 0), "deep": (8, 0.0135, 0.055, 0), "blade": (10, 0.0095, 0.016, 0)}[style]
        k = ((a / (2 * np.pi) * count) % 1 - 0.5) * 2 * np.pi / count
        sag = deep + 0.012 * (1 - (r / radius) ** 2) if style != "deep" else deep - 0.008 * (r / radius)
        if style == "mesh":
            twist = 0.55 * (r / radius)
            k1 = (((a + twist) / (2 * np.pi) * count) % 1 - 0.5) * 2 * np.pi / count * r
            k2 = (((a - twist) / (2 * np.pi) * count) % 1 - 0.5) * 2 * np.pi / count * r
            across = np.minimum(np.abs(k1), np.abs(k2)) - half
        else:
            across = np.abs(k * r) - half * (0.75 + 0.45 * (r / radius) ** 2)
            if split:
                across = smax(across, split * np.clip((r - 0.06) / 0.05, 0, 1) - np.abs(k * r), 0.004)
        spoke = smax(across, np.abs(y - h + sag + 0.012) - 0.012, 0.007)
        spoke = np.maximum(spoke, r - barrel_r)
        hub = smax(r - 0.042, np.abs(y - h + sag + 0.02) - 0.022, 0.008)
        b = np.arctan2(z, x)
        q = ((b / (2 * np.pi) * 5) % 1 - 0.5) * 2 * np.pi / 5
        bolt = np.sqrt((q * r) ** 2 + (r - 0.029) ** 2) - 0.0055
        hub = smax(hub, -np.maximum(bolt, -(y - h + sag + 0.004)), 0.002)
        out = smin(out, spoke, 0.010)
        out = smin(out, hub, 0.012)
        if style == "deep":
            step = np.maximum(np.abs(r - (radius - 0.026)) - 0.006, np.abs(y - h + deep + 0.01) - 0.014)
            out = smin(out, step, 0.006)
        return out

    k = radius + 0.012
    return solid(f, (-k, -h - 0.012, -k), (k, h + 0.012, k), 0.0042)


def brake(kind="disc"):
    if kind == "drum":
        return {"iron": lathe([(0.0, 0.045), (0.09, 0.045), (0.09, 0.045), (0.105, 0.035), (0.105, -0.02), (0.105, -0.02), (0.12, -0.02), (0.12, -0.03)], 40)}
    disc = lathe([(0.05, 0.010), (0.12, 0.010), (0.12, 0.010), (0.12, -0.010), (0.12, -0.010), (0.05, -0.010)], 48, normals=[(0, 1), (0, 1), (1, 0), (1, 0), (0, -1), (0, -1)])
    hat = lathe([(0.0, 0.028), (0.058, 0.028), (0.058, 0.028), (0.062, 0.0)], 36, normals=[(0, 1), (0, 1), (1, 0), (1, 0)])
    cal = solid(lambda x, y, z: smax(box(x, y, z, (0, 0, 0.10), (0.075, 0.036, 0.034), 0.012), 0.078 - np.sqrt(x * x + z * z), 0.006), (-0.09, -0.05, 0.05), (0.09, 0.05, 0.15), 0.006)
    return {"steel": join(disc, hat), "caliper": cal}
