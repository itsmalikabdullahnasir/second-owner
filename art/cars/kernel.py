"""Shapes for the cars: smooth solids given by a distance function, turned into meshes and cut into panels.

Axes: x forward, y left, z up, in metres. A field is negative inside.
"""
import json
import struct
from dataclasses import dataclass, field as dfield

import numpy as np
from scipy.interpolate import CubicSpline, PchipInterpolator
from skimage.measure import marching_cubes

EPS = 5e-4


# ---------- fields ----------
def smax(a, b, r):
    """Intersection with a soft edge. Cubic, so that reflections run over it without a kink."""
    if np.ndim(r) == 0 and r <= 0:
        return np.maximum(a, b)
    h = np.maximum(r - np.abs(a - b), 0) / r
    return np.maximum(a, b) + h * h * h * r / 6


def smin(a, b, r):
    return -smax(-a, -b, r)


def curve(points, smooth=True):
    """A line through points (x, value), flat outside of them."""
    p = np.array(sorted(points), float)
    f = CubicSpline(p[:, 0], p[:, 1], bc_type="natural") if smooth else PchipInterpolator(p[:, 0], p[:, 1])
    xs = np.linspace(p[0, 0], p[-1, 0], 1200)
    ys = f(xs)
    return lambda x: np.interp(x, xs, ys)


def box(x, y, z, c, h, r=0.0):
    q = [np.abs(x - c[0]) - (h[0] - r), np.abs(y - c[1]) - (h[1] - r), np.abs(z - c[2]) - (h[2] - r)]
    out = np.sqrt(sum(np.maximum(i, 0) ** 2 for i in q))
    return out + np.minimum(np.maximum(np.maximum(q[0], q[1]), q[2]), 0) - r


def capsule(x, y, z, a, b, r):
    a, b = np.array(a, float), np.array(b, float)
    d = b - a
    t = np.clip(((x - a[0]) * d[0] + (y - a[1]) * d[1] + (z - a[2]) * d[2]) / (d @ d), 0, 1)
    return np.sqrt((x - a[0] - t * d[0]) ** 2 + (y - a[1] - t * d[1]) ** 2 + (z - a[2] - t * d[2]) ** 2) - r


def cylinder(x, y, z, c, axis, radius, half, r=0.0):
    p = [x - c[0], y - c[1], z - c[2]]
    along = p.pop(axis)
    a, b = np.sqrt(p[0] ** 2 + p[1] ** 2) - radius + r, np.abs(along) - half + r
    return np.minimum(np.maximum(a, b), 0) + np.sqrt(np.maximum(a, 0) ** 2 + np.maximum(b, 0) ** 2) - r


# ---------- meshes ----------
@dataclass
class Mesh:
    v: np.ndarray
    n: np.ndarray
    t: np.ndarray
    uv: np.ndarray | None = None

    def used(self):
        keep, inverse = np.unique(self.t, return_inverse=True)
        return Mesh(self.v[keep], self.n[keep], inverse.reshape(-1, 3), None if self.uv is None else self.uv[keep])

    def moved(self, d):
        return Mesh(self.v + np.array(d), self.n, self.t, self.uv)

    def mirrored(self):
        s = np.array([1, -1, 1])
        return Mesh(self.v * s, self.n * s, self.t[:, ::-1], self.uv)

    def flipped(self, depth=0.0):
        return Mesh(self.v - self.n * depth, -self.n, self.t[:, ::-1], self.uv)


def join(*meshes):
    meshes = [m for m in meshes if m is not None and len(m.t)]
    if not meshes:
        return Mesh(np.zeros((0, 3)), np.zeros((0, 3)), np.zeros((0, 3), int))
    at = np.cumsum([0] + [len(m.v) for m in meshes[:-1]])
    uv = np.concatenate([m.uv if m.uv is not None else np.zeros((len(m.v), 2)) for m in meshes]) if any(m.uv is not None for m in meshes) else None
    return Mesh(np.concatenate([m.v for m in meshes]), np.concatenate([m.n for m in meshes]), np.concatenate([m.t + o for m, o in zip(meshes, at)]), uv)


def gradient(f, v):
    g = np.empty_like(v)
    for i in range(3):
        a, b = v.copy(), v.copy()
        a[:, i] += EPS
        b[:, i] -= EPS
        g[:, i] = (f(*a.T) - f(*b.T)) / (2 * EPS)
    return g


def settle(f, v, rounds=4):
    """Puts points exactly onto the surface and returns them with their normals."""
    for _ in range(rounds):
        g = gradient(f, v)
        step = f(*v.T) / np.maximum((g * g).sum(1), 1e-3)
        v = v - g * np.clip(step, -0.01, 0.01)[:, None]
    g = gradient(f, v)
    return v, g / np.maximum(np.linalg.norm(g, axis=1, keepdims=True), 1e-9)


def solid(f, low, high, h):
    """The surface of a field inside a box."""
    axes = [np.arange(a - h, b + h * 1.5, h) for a, b in zip(low, high)]
    y, z = np.meshgrid(axes[1], axes[2], indexing="ij")
    grid = np.stack([f(np.full_like(y, x), y, z) for x in axes[0]]).astype(np.float32)
    v, t, _, _ = marching_cubes(grid, 0, spacing=(h, h, h), gradient_direction="ascent")
    v = v.astype(float) + [a[0] for a in axes]
    v, n = settle(f, v)
    face = np.cross(v[t[:, 1]] - v[t[:, 0]], v[t[:, 2]] - v[t[:, 0]])
    if (face * n[t[:, 0]]).sum() < 0:
        t = t[:, ::-1]
    return weld(Mesh(v, n, t))


def weld(m, size=2e-5):
    """Joins points that lie on each other, so that a closed surface has no cracks."""
    _, first, back = np.unique(np.round(m.v / size).astype(np.int64), axis=0, return_index=True, return_inverse=True)
    t = back.reshape(-1)[m.t]
    t = t[(t[:, 0] != t[:, 1]) & (t[:, 1] != t[:, 2]) & (t[:, 2] != t[:, 0])]
    return Mesh(m.v[first], m.n[first], t).used()


def clip(m, s, f=None, snap=0.004):
    """Cuts a mesh where s (a function of points and normals) is 0. Returns (inside, outside)."""
    v, n = m.v.copy(), m.n.copy()
    d = s(v, n)
    near = (np.abs(d) < snap) & (d != 0)
    if near.any():
        p, q = v[near], n[near]
        g = np.stack([(s(p + e, q) - s(p - e, q)) / (2 * EPS) for e in np.eye(3) * EPS], 1)
        g -= (g * q).sum(1, keepdims=True) * q
        size = (g * g).sum(1)
        good = size > 0.2
        p[good] -= g[good] * (d[near][good] / size[good])[:, None]
        if f is not None:
            p, q = settle(f, p, 2)
        v[near], n[near] = p, q
        d[near] = np.where(good, 0, d[near])
    t = m.t
    sign = np.sign(d[t]).astype(int)
    neg, pos = (sign <= 0).all(1), (sign >= 0).all(1) & ~(sign == 0).all(1)
    mixed = t[~neg & ~pos]
    inside, outside = [t[neg]], [t[pos]]
    if len(mixed):
        # Turn each triangle so that its lonely corner, or its corner on the line, comes first.
        sg = np.sign(d[mixed]).astype(int)
        zero = (sg == 0).any(1)
        first = np.where(zero, np.argmax(sg == 0, 1), np.argmax(sg == -np.sign(sg.sum(1))[:, None], 1))
        order = (first[:, None] + np.arange(3)) % 3
        mixed = np.take_along_axis(mixed, order, 1)
        sg = np.take_along_axis(sg, order, 1)
        a, b, c = mixed.T
        cut = np.concatenate([np.stack([b[zero], c[zero]], 1), np.stack([a[~zero], b[~zero]], 1), np.stack([a[~zero], c[~zero]], 1)])
        keys, back = np.unique(np.sort(cut, 1), axis=0, return_inverse=True)
        back = back.reshape(-1)
        w = d[keys[:, 0]] / (d[keys[:, 0]] - d[keys[:, 1]])
        p = v[keys[:, 0]] + (v[keys[:, 1]] - v[keys[:, 0]]) * w[:, None]
        q = n[keys[:, 0]] + (n[keys[:, 1]] - n[keys[:, 0]]) * w[:, None]
        q /= np.linalg.norm(q, axis=1, keepdims=True)
        if f is not None:
            p, q = settle(f, p, 2)
        new = back + len(v)
        v, n = np.concatenate([v, p]), np.concatenate([n, q])
        k, m2 = zero.sum(), (~zero).sum()
        e = new[:k]
        parts = [(np.stack([a[zero], b[zero], e], 1), sg[zero, 1]), (np.stack([a[zero], e, c[zero]], 1), sg[zero, 2])]
        ab, ac = new[k:k + m2], new[k + m2:]
        A, B, C, one = a[~zero], b[~zero], c[~zero], sg[~zero, 0]
        parts += [(np.stack([A, ab, ac], 1), one), (np.stack([ab, B, C], 1), -one), (np.stack([ab, C, ac], 1), -one)]
        for tri, side in parts:
            inside.append(tri[side < 0])
            outside.append(tri[side > 0])
    return Mesh(v, n, np.concatenate(inside)).used(), Mesh(v, n, np.concatenate(outside)).used()


def rim(m):
    """The open edges of a mesh as directed pairs."""
    e = np.concatenate([m.t[:, [0, 1]], m.t[:, [1, 2]], m.t[:, [2, 0]]])
    key = np.sort(e, 1)
    _, first, count = np.unique(key[:, 0] * (len(m.v) + 1) + key[:, 1], return_index=True, return_counts=True)
    return e[first[count == 1]]


def hem(m, r=0.003, depth=0.014, steps=3, where=None):
    """Rolls the open edges inwards, as on pressed steel. This is what makes a shut line look real."""
    e = rim(m)
    if where is not None:
        e = e[where(m.v[e].mean(1))]
    if not len(e):
        return m
    ids, back = np.unique(e, return_inverse=True)
    back = back.reshape(-1, 2)
    out = np.zeros((len(ids), 3))
    line = m.v[e[:, 1]] - m.v[e[:, 0]]
    side = np.cross(line, m.n[e[:, 0]] + m.n[e[:, 1]])
    for i in (0, 1):
        np.add.at(out, back[:, i], side)
    n = m.n[ids]
    out -= (out * n).sum(1, keepdims=True) * n
    out /= np.maximum(np.linalg.norm(out, axis=1, keepdims=True), 1e-9)
    p = m.v[ids]
    rings_v, rings_n = [p], [n]
    for i in range(1, steps + 1):
        a = np.pi / 2 * i / steps
        rings_v.append(p + out * r * np.sin(a) - n * r * (1 - np.cos(a)))
        rings_n.append(n * np.cos(a) + out * np.sin(a))
    rings_v.append(p + out * r - n * depth)
    rings_n.append(out)
    k, base = len(ids), len(m.v)
    tris = []
    for i in range(len(rings_v) - 1):
        a, b = back[:, 0] + i * k, back[:, 1] + i * k
        tris += [np.stack([b, a, a + k], 1), np.stack([b, a + k, b + k], 1)]
    strip = Mesh(np.concatenate(rings_v), np.concatenate(rings_n), np.concatenate(tris))
    joined = join(Mesh(m.v, m.n, m.t), strip)
    joined.strip = base  # type: ignore[attr-defined]
    return joined


# ---------- outlines ----------
def rounded(points, radius=0.03, steps=7):
    """A closed outline with round corners. A point may bring its own radius as third number."""
    p = np.array([q[:2] for q in points], float)
    rs = [q[2] if len(q) > 2 else radius for q in points]
    out = []
    for i in range(len(p)):
        a, b, c = p[i - 1], p[i], p[(i + 1) % len(p)]
        u, w = a - b, c - b
        lu, lw = np.linalg.norm(u), np.linalg.norm(w)
        u, w = u / lu, w / lw
        half = np.arccos(np.clip(u @ w, -1, 1)) / 2
        cut = min(rs[i] / max(np.tan(half), 1e-3), 0.49 * lu, 0.49 * lw)
        if cut < 1e-4 or half > 1.55:
            out.append(b)
            continue
        s = np.linspace(0, 1, steps)[:, None]
        out.extend((1 - s) ** 2 * (b + u * cut) + 2 * s * (1 - s) * b + s ** 2 * (b + w * cut))
    return np.array(out)


def inside_of(outline):
    """Signed distance to a closed outline in the plane, negative inside."""
    a = np.asarray(outline, float)
    b = np.roll(a, -1, 0)

    def f(p):
        best = np.full(len(p), 1e9)
        odd = np.zeros(len(p), bool)
        for (ax, ay), (bx, by) in zip(a, b):
            ex, ey = bx - ax, by - ay
            wx, wy = p[:, 0] - ax, p[:, 1] - ay
            t = np.clip((wx * ex + wy * ey) / max(ex * ex + ey * ey, 1e-12), 0, 1)
            best = np.minimum(best, (wx - t * ex) ** 2 + (wy - t * ey) ** 2)
            if ay != by:
                cross = ((ay > p[:, 1]) != (by > p[:, 1])) & (p[:, 0] < ex * (p[:, 1] - ay) / ey + ax)
                odd ^= cross
        return np.sqrt(best) * np.where(odd, -1, 1)

    return f


def stencil(outline, u, w, look, origin=(0, 0, 0), least=0.25, grow=0.0):
    """An outline seen along `look`, laid onto whatever faces the viewer."""
    flat = inside_of(outline)
    u, w, look, origin = (np.array(i, float) for i in (u, w, look, origin))
    look /= np.linalg.norm(look)

    def s(v, n):
        p = v - origin
        d = flat(np.stack([p @ u, p @ w], 1)) - grow
        return np.maximum(d, (least - n @ look) * 0.3)

    return s


def side(outline, sign=1, **k):
    return stencil(outline, (1, 0, 0), (0, 0, 1), (0, sign, 0), **k)


def shifted(s, by):
    return lambda v, n: s(v, n) - by


def both(s, limit):
    """Only the part of a stencil where limit(x, |y|, z) is negative as well."""
    return lambda v, n: np.maximum(s(v, n), limit(v[:, 0], np.abs(v[:, 1]), v[:, 2]))


# ---------- turned parts ----------
def lathe(profile, turns=64, normals=None, axis=1):
    """Turns a profile of (radius, along) around an axis. Hard corners: repeat the point."""
    p = np.array(profile, float)
    k = len(p)
    d = np.gradient(p, axis=0) if normals is None else None
    pn = np.stack([-d[:, 1], d[:, 0]], 1) if normals is None else np.array(normals, float)
    pn /= np.maximum(np.linalg.norm(pn, axis=1, keepdims=True), 1e-9)
    a = np.linspace(0, 2 * np.pi, turns + 1)
    c, s = np.cos(a)[:, None], np.sin(a)[:, None]
    v = np.stack([p[:, 0] * c, np.broadcast_to(p[:, 1], (turns + 1, k)), p[:, 0] * s], -1).reshape(-1, 3)
    n = np.stack([pn[:, 0] * c, np.broadcast_to(pn[:, 1], (turns + 1, k)), pn[:, 0] * s], -1).reshape(-1, 3)
    length = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))])
    uv = np.stack([np.broadcast_to(a[:, None] / (2 * np.pi), (turns + 1, k)), np.broadcast_to(length / max(length[-1], 1e-9), (turns + 1, k))], -1).reshape(-1, 2)
    i, j = np.meshgrid(np.arange(turns), np.arange(k - 1), indexing="ij")
    q = (i * k + j).reshape(-1)
    t = np.concatenate([np.stack([q, q + 1, q + k], 1), np.stack([q + 1, q + k + 1, q + k], 1)])
    face = np.cross(v[t[:, 1]] - v[t[:, 0]], v[t[:, 2]] - v[t[:, 0]])
    good = np.linalg.norm(face, axis=1) > 1e-10
    t, face = t[good], face[good]
    if (face * n[t].mean(1)).sum() < 0:
        t = t[:, ::-1]
    m = Mesh(v, n, t, uv)
    return m if axis == 1 else Mesh(v[:, [1, 0, 2]], n[:, [1, 0, 2]], t[:, ::-1], uv)


def quad(center, u, w, n=None):
    """A flat rectangle with half sides u and w."""
    c, u, w = (np.array(i, float) for i in (center, u, w))
    nn = np.cross(u, w)
    nn /= np.linalg.norm(nn)
    return Mesh(np.array([c - u - w, c + u - w, c + u + w, c - u + w]), np.tile(nn, (4, 1)), np.array([[0, 1, 2], [0, 2, 3]]), np.array([[0, 0], [1, 0], [1, 1], [0, 1]], float))


# ---------- texture places ----------
ATLAS = 6.2  # metres across the mask texture
CHARTS = {"left": (0.05, 0.05), "right": (0.05, 1.60), "top": (0.05, 3.15), "front": (0.05, 5.0), "rear": (2.1, 5.0)}


def unwrap(m, mid=(0.0, 0.0)):
    """Gives each triangle a place on the mask texture by the side it faces. Equal scale everywhere."""
    face = np.cross(m.v[m.t[:, 1]] - m.v[m.t[:, 0]], m.v[m.t[:, 2]] - m.v[m.t[:, 0]]) + m.n[m.t].mean(1) * 1e-9
    n = m.n[m.t].mean(1)
    del face
    side_ = np.where(n[:, 1] >= 0, 0, 1)
    end = np.where(n[:, 0] >= 0, 3, 4)
    weight = np.stack([np.abs(n[:, 1]) * 1.05, np.abs(n[:, 2]), np.abs(n[:, 0]) * 0.95], 1)
    which = np.argmax(weight, 1)
    chart = np.where(which == 0, side_, np.where(which == 1, 2, end))
    key = m.t * 5 + chart[:, None]
    ids, back = np.unique(key, return_inverse=True)
    old, c = ids // 5, ids % 5
    v = m.v[old]
    x, y, z = v[:, 0] - mid[0] + 2.4, v[:, 1] + 0.95, v[:, 2]
    place = np.array(list(CHARTS.values()))[c]
    u = np.select([c <= 1, c == 2], [x, x], y)
    w = np.select([c <= 1, c == 2], [z, y], z)
    return Mesh(v, m.n[old], back.reshape(-1, 3), (place + np.stack([u, w], 1)) / ATLAS)


# ---------- file ----------
class Glb:
    """Writes named parts, each with one mesh per material. Turns our axes into those of three.js."""

    def __init__(self):
        self.doc = {"asset": {"version": "2.0", "generator": "second-owner"}, "scene": 0, "scenes": [{"nodes": []}], "nodes": [], "meshes": [], "materials": [], "accessors": [], "bufferViews": [], "buffers": []}
        self.bin = bytearray()
        self.materials = {}
        self.count = 0

    def _put(self, a, kind, target, bounds=False):
        self.bin += b"\0" * (-len(self.bin) % 4)
        self.doc["bufferViews"].append({"buffer": 0, "byteOffset": len(self.bin), "byteLength": a.nbytes, "target": target})
        self.bin += a.tobytes()
        acc = {"bufferView": len(self.doc["bufferViews"]) - 1, "componentType": 5126 if a.dtype == np.float32 else 5125, "count": len(a) if a.ndim > 1 else a.size, "type": kind}
        if bounds:
            acc["min"], acc["max"] = a.min(0).tolist(), a.max(0).tolist()
        self.doc["accessors"].append(acc)
        return len(self.doc["accessors"]) - 1

    def add(self, name, parts, origin=(0, 0, 0), extras=None):
        o = np.array(origin, float)
        prims = []
        for material, m in parts.items():
            if m is None or not len(m.t):
                continue
            if material not in self.materials:
                self.materials[material] = len(self.doc["materials"])
                self.doc["materials"].append({"name": material})
            p = (m.v - o)[:, [1, 2, 0]].astype(np.float32)
            n = m.n[:, [1, 2, 0]].astype(np.float32)
            uv = (m.uv if m.uv is not None else np.zeros((len(m.v), 2))).astype(np.float32)
            prims.append({"attributes": {"POSITION": self._put(p, "VEC3", 34962, True), "NORMAL": self._put(n, "VEC3", 34962), "TEXCOORD_0": self._put(uv, "VEC2", 34962)}, "indices": self._put(m.t.astype(np.uint32).reshape(-1), "SCALAR", 34963), "material": self.materials[material]})
            self.count += len(m.t)
        if not prims:
            return
        self.doc["meshes"].append({"name": name, "primitives": prims})
        node = {"name": name, "mesh": len(self.doc["meshes"]) - 1, "translation": [float(o[1]), float(o[2]), float(o[0])]}
        if extras:
            node["extras"] = extras
        self.doc["scenes"][0]["nodes"].append(len(self.doc["nodes"]))
        self.doc["nodes"].append(node)

    def save(self, path, extras=None):
        if extras:
            self.doc["scenes"][0]["extras"] = extras
        self.doc["buffers"] = [{"byteLength": len(self.bin)}]
        text = json.dumps(self.doc, separators=(",", ":")).encode()
        text += b" " * (-len(text) % 4)
        self.bin += b"\0" * (-len(self.bin) % 4)
        with open(path, "wb") as out:
            out.write(struct.pack("<4sII", b"glTF", 2, 12 + 8 + len(text) + 8 + len(self.bin)))
            out.write(struct.pack("<I4s", len(text), b"JSON") + text)
            out.write(struct.pack("<I4s", len(self.bin), b"BIN\0") + bytes(self.bin))
