# blender -b --factory-startup -P art/garage/build.py -- [quick] → art/out/garage.glb, garage-light.png, garage-env.hdr
import bpy, bmesh, math, os, sys, json, random
from mathutils import Vector, Matrix
ROOT = os.path.abspath("."); OUT = f"{ROOT}/art/out"; CACHE = f"{ROOT}/art/cache"; QUICK = "quick" in sys.argv
bpy.ops.wm.read_factory_settings(use_empty=True); scene = bpy.context.scene; R = random.Random(5)
# Blender: x right, y back→ we use game x = x, game z = -y, game y = z.  All helpers take game coordinates.
def B(x, y, z): return Vector((x, -z, y))
mats = {}
def mat(name, colour=(1, 1, 1), tex=None, rough=.7, metal=0., emit=0., alpha=1.):
    if name in mats: return mats[name]
    m = bpy.data.materials.new(name); m.use_nodes = True; b = m.node_tree.nodes["Principled BSDF"]; b.inputs["Roughness"].default_value = rough; b.inputs["Metallic"].default_value = metal; b.inputs["Base Color"].default_value = (*colour, 1)
    if tex:
        t = m.node_tree.nodes.new("ShaderNodeTexImage"); t.image = bpy.data.images.load(f"{CACHE}/tex/{tex}/Diffuse.jpg", check_existing=True)
        x = m.node_tree.nodes.new("ShaderNodeMix"); x.data_type = "RGBA"; x.blend_type = "MULTIPLY"; x.inputs[0].default_value = 1; x.inputs[7].default_value = (*colour, 1); m.node_tree.links.new(t.outputs[0], x.inputs[6]); m.node_tree.links.new(x.outputs[2], b.inputs["Base Color"])
    if emit: b.inputs["Emission Color"].default_value = (*colour, 1); b.inputs["Emission Strength"].default_value = emit
    m["tex"] = tex or ""; m["colour"] = list(colour); m["rough"] = rough; m["metal"] = metal; m["emit"] = emit; mats[name] = m; return m
FLOOR = mat("floor", (1.0, 1.0, 1.02), "concrete_floor_worn_001", .55); GREEN = mat("wallGreen", (.14, .33, .26), "painted_grey", .5); CREAM = mat("wallCream", (1.15, 1.02, .78), "painted_grey", .7); BRICK = mat("brick", (1, .95, .9), "red_brick_03", .9)
TIN = mat("tin", (.9, .92, .9), "corrugated_iron_02", .6, .3); WOOD = mat("wood", (1.7, 1.45, 1.15), "wood_planks_grey", .7); STEEL = mat("steel", (.13, .22, .21), None, .45, .2); IRON = mat("iron", (.045, .05, .055), None, .5, .5); LIFT = mat("liftBlue", (.05, .16, .30), None, .38, .1); YELLOW = mat("yellow", (.75, .47, .06), None, .45)
WHITE = mat("white", (.82, .80, .74), None, .5); DOOR = mat("door", (.12, .30, .24), "wood_planks_grey", .5); mats["door"]["boost"] = 2.4; RED = mat("red", (.42, .06, .035), None, .4); PAPER = mat("paper", (.86, .78, .62), None, .9); TUBE = mat("tube", (1, .97, .9), None, .5, 0, 22); BULB = mat("bulb", (1, .74, .42), None, .5, 0, 60); CORK = mat("cork", (.46, .30, .17), None, .95); RUBBER = mat("rubberMat", (.03, .03, .032), None, .9); CHROME = mat("chromeBar", (.7, .7, .7), None, .2, 1.); TILE = mat("tile", (.78, .80, .78), None, .25); OUTSIDE = mat("outside", (.75, .76, .78), "concrete_floor_worn_001", .9); LINO = mat("lino", (.62, .50, .36), "plywood", .4)
bpy.data.materials["door"].node_tree.nodes  # keep
groups = {}
def new(name, group="hall"):
    me = bpy.data.meshes.new(name); o = bpy.data.objects.new(name, me); scene.collection.objects.link(o); groups.setdefault(group, []).append(o); return o
def poly(name, faces, m, scale=2.0, group="hall"):
    """faces: lists of game points, outside anticlockwise"""
    o = new(name, group); bm = bmesh.new(); uv = bm.loops.layers.uv.new("UVMap")
    for f in faces:
        vs = [bm.verts.new(B(*p)) for p in f]; q = bm.faces.new(vs); q.normal_update(); n = q.normal; a = max(range(3), key=lambda i: abs(n[i]))
        for l in q.loops:
            c = l.vert.co; l[uv].uv = ((c.y, c.z) if a == 0 else (c.x, c.z) if a == 1 else (c.x, c.y)) if False else tuple(v / scale for v in ((c.y, c.z) if a == 0 else (c.x, c.z) if a == 1 else (c.x, c.y)))
    bm.to_mesh(o.data); bm.free(); o.data.materials.append(m); return o
def box(name, m, x, y, z, w, h, d, scale=2.0, group="hall", turn=0, tilt=0, bevel=0):
    """centre x, bottom y, centre z, width x, height y, depth z"""
    X, Z = w / 2, d / 2; P = lambda a, b, c: (a, b, c)
    f = [[(-X, 0, Z), (X, 0, Z), (X, h, Z), (-X, h, Z)], [(X, 0, -Z), (-X, 0, -Z), (-X, h, -Z), (X, h, -Z)], [(X, 0, Z), (X, 0, -Z), (X, h, -Z), (X, h, Z)], [(-X, 0, -Z), (-X, 0, Z), (-X, h, Z), (-X, h, -Z)], [(-X, h, Z), (X, h, Z), (X, h, -Z), (-X, h, -Z)], [(-X, 0, -Z), (X, 0, -Z), (X, 0, Z), (-X, 0, Z)]]
    o = poly(name, [[p for p in q] for q in f], m, scale, group)
    if bevel:
        bm = bmesh.new(); bm.from_mesh(o.data); bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5); bmesh.ops.bevel(bm, geom=bm.edges[:], offset=bevel, segments=2, affect="EDGES", profile=.6); bm.to_mesh(o.data); bm.free()
        for p in o.data.polygons: p.use_smooth = True
    o.matrix_world = Matrix.Translation(B(x, y, z)) @ Matrix.Rotation(turn, 4, "Z") @ Matrix.Rotation(tilt, 4, "Y"); return o
def pipe(name, m, a, b, r, n=10, group="hall"):
    a, b = B(*a), B(*b); d = b - a; o = new(name, group); bm = bmesh.new(); bmesh.ops.create_cone(bm, cap_ends=True, segments=n, radius1=r, radius2=r, depth=d.length)
    bm.to_mesh(o.data); bm.free(); o.data.materials.append(m); o.data.uv_layers.new(name="UVMap")
    for p in o.data.polygons: p.use_smooth = len(p.vertices) == 4
    o.matrix_world = Matrix.Translation((a + b) / 2) @ d.to_track_quat("Z", "Y").to_matrix().to_4x4(); return o
models = {}
def prop(name, x, y, z, turn=0, scale=1., only=None, tris=None, group="hall", flat=None):
    """A Poly Haven model, standing on height y."""
    if name not in models:
        before = set(bpy.data.objects); bpy.ops.import_scene.gltf(filepath=f"{CACHE}/model/{name}/{name}.gltf"); add = [o for o in bpy.data.objects if o not in before]; ms = [o for o in add if o.type == "MESH" and "Icosphere" not in o.name and len(o.data.materials)]
        parts = []
        for o in ms:
            mw = o.matrix_world.copy(); o.parent = None; o.matrix_world = mw; parts.append(o)
        for o in add:
            if o not in ms: bpy.data.objects.remove(o)
        for o in parts: scene.collection.objects.unlink(o) if o.name in scene.collection.objects else None
        models[name] = parts
    src = [o for o in models[name] if not only or any(w in o.name for w in only)]
    lo = Vector((1e9,) * 3); hi = -lo; F = flat or Matrix.Identity(4)
    if flat == "hang":
        for o in src:
            for c in o.bound_box: v = o.matrix_world @ Vector(c); lo = Vector(map(min, lo, v)); hi = Vector(map(max, hi, v))
        order = sorted(range(3), key=lambda i: (hi - lo)[i]); F = Matrix.Identity(4); F.zero()
        for row, axis in ((1, order[0]), (0, order[1]), (2, order[2])): F[row][axis] = 1
        F[3][3] = 1
        if F.to_3x3().determinant() < 0: F = Matrix.Scale(-1, 4, Vector((1, 0, 0))) @ F
        lo = Vector((1e9,) * 3); hi = -lo
    for o in src:
        for c in o.bound_box: v = F @ o.matrix_world @ Vector(c); lo = Vector(map(min, lo, v)); hi = Vector(map(max, hi, v))
    base = Vector(((lo.x + hi.x) / 2, (lo.y + hi.y) / 2, lo.z)); total = sum(len(o.data.loop_triangles) or sum(len(p.vertices) - 2 for p in o.data.polygons) for o in src); made = []
    for o in src:
        c = o.copy(); c.data = o.data.copy(); scene.collection.objects.link(c); T = Matrix.Translation(B(x, y, z)) @ Matrix.Rotation(turn, 4, "Z") @ Matrix.Scale(scale, 4) @ Matrix.Translation(-base) @ F; c.matrix_world = T @ o.matrix_world
        if tris and total > tris: d = c.modifiers.new("d", "DECIMATE"); d.ratio = tris / total
        groups.setdefault(group, []).append(c); made.append(c)
        for m in c.data.materials: m["prop"] = name
    return made, hi - lo

# ---- the hall: paint room x -12…-7, workshop -7…5, showroom 5…12; back wall z -6, street z +6 ----
W0, W1, Z0, Z1, H, TOP = -12, 12, -6, 6, 4.4, 6.6; BAND = 1.5
def wall(name, a, b, holes=(), inward=1, y0=0, y1=H, low=GREEN, up=CREAM, t=.25, group="hall"):
    """A wall between two points (game x,z), painted in two colours; holes are (from, to, bottom, top) along it."""
    (ax, az), (bx, bz) = a, b; L = math.hypot(bx - ax, bz - az); ux, uz = (bx - ax) / L, (bz - az) / L; nx, nz = -uz * inward, ux * inward
    us = sorted({0, L, *[h[0] for h in holes], *[h[1] for h in holes]}); ys = sorted({y0, y1, *([BAND] if y0 < BAND < y1 and low is not up else []), *[v for h in holes for v in h[2:4]]}); fl, fu, back, rim = [], [], [], []
    P = lambda u, y, o: (ax + ux * u + nx * o, y, az + uz * u + nz * o)
    for u0, u1 in zip(us, us[1:]):
        for v0, v1 in zip(ys, ys[1:]):
            um, vm = (u0 + u1) / 2, (v0 + v1) / 2
            if any(h[0] < um < h[1] and h[2] < vm < h[3] for h in holes): continue
            f = [P(u0, v0, 0), P(u1, v0, 0), P(u1, v1, 0), P(u0, v1, 0)]; g = [P(u1, v0, -t), P(u0, v0, -t), P(u0, v1, -t), P(u1, v1, -t)]
            if inward < 0: f.reverse(); g.reverse()
            (fl if vm < BAND else fu).append(f); back.append(g)
    for h in holes:
        for p, q in (((h[0], h[2]), (h[0], h[3])), ((h[0], h[3]), (h[1], h[3])), ((h[1], h[3]), (h[1], h[2])), ((h[1], h[2]), (h[0], h[2]))):
            f = [P(p[0], p[1], 0), P(q[0], q[1], 0), P(q[0], q[1], -t), P(p[0], p[1], -t)]; rim.append(f if inward > 0 else f[::-1])
    if fl: poly(name + "L", fl, low, 2, group)
    if fu: poly(name + "U", fu, up, 2, group)
    poly(name + "B", back, BRICK, 2, group)
    if rim: poly(name + "R", rim, WHITE, 2, group)
DOORS = [(-1.4 - 1.9 + 12, -1.4 + 1.9 + 12), (3.0 - 1.9 + 12 - .2, 3.0 + 1.9 + 12 - .2)]  # two gates in the street wall, measured from x=-12
wall("back", (W0, Z0), (W1, Z0), [(2.9 + 12, 3.85 + 12, 0, 2.1)] + [(x + 12, x + 13.6, 2.6, 3.7) for x in (-10.4, -5.6, -3.0, -.4)])
gate = [(12 - 4.75, 12 - 1.05, 0, 3.1), (12 + .15, 12 + 3.85, 0, 3.1)]
front = [(24 - b, 24 - a, c, d) for a, b, c, d in gate + [(12 + 5.6, 12 + 11.4, .55, 3.2), (1.1, 3.9, 1.7, 3.1)]]
wall("front", (W1, Z1), (W0, Z1), front)
wall("left", (W0, Z1), (W0, Z0), [(3, 5.4, 2.2, 3.6)]); wall("right", (W1, Z0), (W1, Z1), [(3.0, 9.5, .9, 3.2)])
for s in (1, -1):  # partitions: paint room and showroom
    wall(f"paint{s}", (-7 + (.06 * s), Z0), (-7 + (.06 * s), Z1), [(2.4, 5.6, 0, 3.0), (7.0, 10.4, 1.2, 2.7)], -s, t=.01); wall(f"show{s}", (5.2 + (.06 * s), Z0), (5.2 + (.06 * s), Z1), [(3.4, 7.8, .95, 3.0), (8.6, 11.6, 0, 3.0)], -s, t=.01)
poly("floor", [[(x, 0, z + 3), (x + 3, 0, z + 3), (x + 3, 0, z), (x, 0, z)] for x in range(-12, 5, 3) for z in range(-6, 6, 3)], FLOOR, 3.2)
poly("lino", [[(x, .004, z + 3), (x + 3.4, .004, z + 3), (x + 3.4, .004, z), (x, .004, z)] for x in (5.2, 8.6) for z in range(-6, 6, 3)], LINO, 1.6)
poly("apron", [[(-30, -.02, 40), (30, -.02, 40), (30, -.02, 5.8), (-30, -.02, 5.8)]], OUTSIDE, 4, "outside")
# roof with skylights, open trusses
gap = [(-10.4, -8.4), (-5.2, -2.6), (.2, 2.8), (7.4, 9.8)]; xs = sorted({W0 - .3, W1 + .3, *[v for g in gap for v in g]}); SL = (TOP - H) / 6
for s in (1, -1):
    fs = []
    for a, b in zip(xs, xs[1:]):
        for za, zb, sky in ((0, 1.6, 0), (1.6, 4.2, 1), (4.2, 6.3, 0)):
            if sky and any(g[0] <= a and b <= g[1] for g in gap): continue
            f = [(a, TOP - za * SL, za * s), (b, TOP - za * SL, za * s), (b, TOP - zb * SL, zb * s), (a, TOP - zb * SL, zb * s)]; fs.append(f if s < 0 else f[::-1])
    fs = [f[::-1] for f in fs]; poly(f"roof{s}", fs, TIN, 2.2); poly(f"roofTop{s}", [[(x, y + .05, z) for x, y, z in f[::-1]] for f in fs], TIN, 2.2)
    for g in gap:
        for k in range(5): x = g[0] + (g[1] - g[0]) * k / 4; pipe("bar", STEEL, (x, TOP - 1.6 * SL, 1.6 * s), (x, TOP - 4.2 * SL, 4.2 * s), .022, 6)
for x in (W0 + .12, W1 - .12):
    poly("gable", [[(x, H, 6), (x, H, -6), (x, TOP, 0)][:: (1 if x < 0 else -1)]], CREAM, 2)
for x in (-9.6, -4.8, 0, 4.8, 9.6):
    box("tie", STEEL, x, H - .12, 0, .09, .14, 12); pipe("king", STEEL, (x, H, 0), (x, TOP - .05, 0), .04, 8)
    for s in (1, -1):
        pipe("raft", STEEL, (x, H, 5.95 * s), (x, TOP - .06, 0), .055, 8); pipe("web", STEEL, (x, H, 0), (x, H + 1.06, 3 * s), .035, 8); pipe("web", STEEL, (x, H, 3 * s), (x, H + 1.06, 3 * s), .035, 8)
for z in (-4, -2, 2, 4): box("purlin", WOOD, 0, TOP - abs(z) * SL - .12, z, 24, .1, .07)
# windows: frames; the panes are added in the game
def window(x0, x1, y0, y1, z, nx, ny, m=STEEL, axis="x"):
    for k in range(nx + 1): u = x0 + (x1 - x0) * k / nx; box("win", m, *((u, y0, z) if axis == "x" else (z, y0, u)), .045 if axis == "x" else .06, y1 - y0, .06 if axis == "x" else .045)
    for k in range(ny + 1): v = y0 + (y1 - y0) * k / ny; box("win", m, *(((x0 + x1) / 2, v - .02, z) if axis == "x" else (z, v - .02, (x0 + x1) / 2)), x1 - x0 if axis == "x" else .06, .04, .06 if axis == "x" else x1 - x0)
for x in (-10.4, -5.6, -3.0, -.4): window(x, x + 1.6, 2.6, 3.7, -6.1, 4, 2)
window(5.6, 11.4, .55, 3.2, 6.1, 4, 2, DOOR); window(-10.9, -8.1, 1.7, 3.1, 6.1, 4, 2); window(-3, 3.5, .9, 3.2, 12.1, 4, 2, DOOR, "z"); window(.6, 3.0, 2.2, 3.6, -12.1, 3, 2, STEEL, "z")
window(1.0, 4.4, 1.2, 2.7, -7, 4, 1, STEEL, "z"); window(-2.6, 1.8, .95, 3.0, 5.2, 4, 1, DOOR, "z")
# gates: the left one closed, the right one rolled up
def leaf(x, w, y, group="hall"):
    box("leaf", DOOR, x, y, 6.1, w, 3.1, .07, 1.6, group)
    for v in (.25, 1.5, 2.75): box("rail", DOOR, x, y + v, 6.04, w, .16, .05, 1.6, group)
    for u in (-1, 0, 1): box("stile", DOOR, x + u * (w / 2 - .08), y, 6.04, .14, 3.1, .05, 1.6, group)
leaf(-2.9 - .93, 1.84, 0); leaf(-2.9 + .93, 1.84, 0); box("lintel", STEEL, -2.9, 3.1, 5.98, 4.1, .16, .1); box("lintel", STEEL, 2.0, 3.1, 5.98, 4.1, .16, .1)
for u in (-1.98, 1.98): box("jamb", STEEL, 2.0 + u, 0, 5.98, .12, 3.1, .1); box("jamb", STEEL, -2.9 + u, 0, 5.98, .12, 3.1, .1)
box("rollbox", STEEL, 2.0, 3.2, 5.72, 3.9, .5, .5); leaf_open = box("curtain", TIN, 2.0, 2.75, 5.9, 3.66, .5, .05, 1.4)
# back room door, locked
box("bdoor", DOOR, 3.37, 0, -6.08, .93, 2.08, .06, 1.3); box("bframe", WHITE, 2.86, 0, -6.0, .09, 2.16, .12); box("bframe", WHITE, 3.89, 0, -6.0, .09, 2.16, .12); box("bframe", WHITE, 3.37, 2.1, -6.0, 1.12, .09, .12)
for y in (.25, 1.15): box("panel", DOOR, 3.37, y, -6.03, .66, .72, .03, 1.1)
box("lockplate", IRON, 3.72, .98, -6.02, .06, .16, .02); pipe("knob", CHROME, (3.72, 1.09, -6.02), (3.72, 1.09, -5.94), .028, 12); box("hasp", IRON, 3.70, 1.42, -5.99, .22, .05, .03); box("padlock", YELLOW, 3.80, 1.30, -5.96, .075, .09, .04, bevel=.01)
# work bench along the back wall
box("bench", WOOD, -3.6, .84, -5.62, 5.6, .06, .72, 1.4); box("benchlip", WOOD, -3.6, .76, -5.28, 5.6, .1, .04, 1.4); box("shelf", WOOD, -3.6, .22, -5.62, 5.4, .03, .6, 1.4)
for x in (-6.3, -4.5, -2.7, -.9): box("leg", STEEL, x, 0, -5.34, .07, .84, .07); box("leg", STEEL, x, 0, -5.9, .07, .84, .07)
box("pegboard", CORK, -3.9, 1.2, -5.985, 4.2, 1.15, .03); box("pegrim", WOOD, -3.9, 1.16, -5.98, 4.3, .05, .05); box("pegrim", WOOD, -3.9, 2.33, -5.98, 4.3, .05, .05)
Fl = Matrix.Rotation(math.pi / 2, 4, "X")
def hang(name, x, y, size, turn=0):
    _, d = prop(name, 0, -50, 0, tris=50, flat="hang", group="void"); prop(name, x, y - size, -5.93, 0, size / max(d), tris=500, flat="hang")
for k, (n, size) in enumerate((("combination_wrench", .52), ("combination_wrench", .46), ("combination_wrench", .40), ("combination_wrench", .34), ("combination_wrench", .29), ("adjustable_wrench", .42), ("pipe_wrench", .56), ("cross_pein_hammer", .46), ("cross_pein_hammer", .38))): hang(n, -5.7 + k * .42, 2.2, size)
prop("bench_vice_01", -5.6, .9, -5.5, 0, 1.15, tris=1500); prop("metal_toolbox", -4.35, .9, -5.7, .2, tris=1500); prop("oil_tin", -3.4, .9, -5.75, .4, tris=1200); prop("oil_tin", -3.15, .9, -5.8, 1.4, tris=1200); prop("spray_paint_bottles", -2.55, .9, -5.75, 0, tris=1500); prop("boombox", -1.45, .9, -5.72, -.25, 1.0, tris=2200); prop("desk_lamp_arm_01", -.95, .9, -5.8, math.pi, tris=1500)
prop("cardboard_box_01", -5.9, .25, -5.6, .1, tris=700); prop("cardboard_box_01", -4.9, .25, -5.6, 1.4, tris=700); prop("wooden_crate_01", -3.6, .25, -5.6, 0, .72, tris=900); prop("metal_jerrycan", -2.6, .25, -5.6, .3, tris=1300); prop("metal_jerrycan", -2.2, .25, -5.62, .1, tris=1300)
# around the hall
prop("old_drill_press", .25, 0, -5.45, 0, 1.5, tris=3200); prop("metal_tool_chest", 1.45, 0, -5.5, 0, 1.45, tris=3200); prop("tool_cart", -1.0, 0, -3.6, .5, tris=3600, group="cart"); prop("steel_frame_shelves_02", -6.5, 0, -2.4, math.pi / 2, tris=1800); prop("old_military_compressor", -6.25, 0, 4.9, math.pi / 2, .75, tris=3600); prop("portable_welding_cart", 4.75, 0, -4.4, -math.pi / 2, tris=3600); prop("korean_fire_extinguisher_01", 4.8, 0, 2.5, -math.pi / 2, tris=1500); prop("power_box_01", 5.06, 1.4, -.5 + 3.6, -math.pi / 2, tris=1500); prop("metal_trash_can", -.45, 0, 5.5, 0, tris=1500); prop("wall_clock", 2.0, 2.75, -5.93, 0, tris=2000)
prop("wooden_ladder", -6.75, 0, .4, math.pi / 2, tris=1300); prop("Barrel_01", 4.65, 0, -2.9, .3, tris=1800); prop("Barrel_01", 4.55, 0, -2.2, 1.9, tris=1800); prop("metal_stool_01", -2.0, 0, -4.7, .4, tris=1500); prop("wooden_bucket_01", -.9, 0, 1.6, 0, .8, tris=1300, group="leak"); prop("barrel_stove", 4.5, 0, -5.5, -math.pi / 2, tris=2600)
for k in range(4): prop("old_tyre", 4.55, k * .2, .3 + (k % 2) * .05, k * 1.1, .85, tris=900, flat=Fl)
for k in range(3): prop("old_tyre", 4.62, k * .2, 1.15, k * .7, .85, tris=900, flat=Fl)
for i, (x, y, z) in enumerate(((-6.5, 1.0, -2.9), (-6.5, 1.0, -2.2), (-6.5, 1.75, -2.7), (-6.5, .28, -1.9), (-6.5, 1.75, -1.9))): prop("cardboard_box_01" if i % 2 else "wooden_crate_01", x, y, z, R.random() * .5, .62, tris=600)
pipe("stovepipe", IRON, (4.5, 1.05, -5.6), (4.5, 5.2, -5.6), .08, 12)
# paint room: tiles, extractor, spray rack; showroom and office
box("extract", STEEL, -9.6, 0, -5.7, 3.4, 2.6, .5); [box("slat", IRON, -9.6, .3 + k * .3, -5.42, 3.1, .05, .05) for k in range(8)]
prop("spray_paint_bottles", -11.6, 1.02, 1.0, math.pi / 2, tris=1500); box("prack", WOOD, -11.68, 1.0, 1.0, .5, .04, 2.2, 1.4); box("prack", WOOD, -11.68, .5, 1.0, .5, .04, 2.2, 1.4); [box("pleg", STEEL, -11.68, 0, z, .45, 1.04, .05) for z in (0, 2.0)]
for k in range(5): pipe("pot", [RED, YELLOW, LIFT, WHITE, STEEL][k], (-11.68, .54, .15 + k * .42), (-11.68, .74, .15 + k * .42), .1, 14)
prop("metal_office_desk", 8.2, 0, -4.9, math.pi, tris=2600); prop("SchoolChair_01", 8.3, 0, -5.65, 0, tris=1300); prop("painted_wooden_cabinet", 11.4, 0, -5.6, 0, tris=2000); prop("vintage_telephone_wall_clock", 5.31, 1.45, -4.6, math.pi / 2, tris=2600); prop("binder_notebook", 8.55, .77, -4.8, .3, tris=1200); prop("sofa_03", 11.3, 0, -1.8, -math.pi / 2, tris=2600)
box("notice", CORK, 7.6, 1.45, -5.985, 2.0, 1.1, .03)
for k in range(9): box("note", PAPER if k % 3 else WHITE, 6.85 + (k % 5) * .36 + R.random() * .08, 1.6 + (k // 5) * .45 + R.random() * .08, -5.965, .2 + R.random() * .08, .26 + R.random() * .08, .004, tilt=(R.random() - .5) * .25)
box("cal", PAPER, .95, 1.5, -5.98, .36, .5, .01); box("cal", RED, .95, 1.86, -5.975, .36, .14, .01); box("poster", PAPER, 4.4, 1.7, -5.98, .5, .7, .008)
box("rug", RED, 8.6, .012, 1.6, 4.6, .012, 5.0)
# lamps
def tube(x, z, l=1.3, group="hall"): box("fit", WHITE, x, 3.72, z, l, .07, .16, group=group); pipe("tube", TUBE, (x - l / 2 + .05, 3.7, z), (x + l / 2 - .05, 3.7, z), .018, 8, group); pipe("wire", IRON, (x - .5, 3.79, z), (x - .5, H, z), .006, 4, group); pipe("wire", IRON, (x + .5, 3.79, z), (x + .5, H, z), .006, 4, group)
for x in (-4.6, -1.5, 2.2): tube(x, -2.4); 
tube(-3.0, 1.8); tube(1.9, 1.8); tube(-9.5, 0, 1.6); tube(-9.5, 2.6, 1.6)
for x, z in ((8.4, 1.6), (8.4, -3.8)): prop("hanging_industrial_lamp", x, 2.55, z, 0, tris=1300); pipe("bulb", BULB, (x, 2.66, z), (x, 2.72, z), .05, 10)
# two-post lift, one per bay: posts, arms that rise in the game
def lift(name, x, z):
    g = name
    for s in (1, -1):
        box("foot", LIFT, x + s * 1.42, 0, z, .42, .02, .7, group=g); box("post", LIFT, x + s * 1.52, .02, z, .2, 2.75, .32, group=g, bevel=.012); box("slot", IRON, x + s * 1.415, .1, z, .012, 2.55, .09, group=g)
    box("beam", LIFT, x, 2.72, z, 3.3, .09, .2, group=g, bevel=.01); box("motor", IRON, x + 1.72, 1.55, z, .2, .42, .22, group=g, bevel=.02); box("panel", YELLOW, x + 1.52, 1.2, z + .19, .13, .2, .06, group=g)
    a = name + "arms"
    for s in (1, -1):
        box("carriage", LIFT, x + s * 1.36, .09, z, .13, .5, .3, group=a, bevel=.01)
        for f in (1, -1):
            c = Vector((x + s * 1.33, .1, z)); e = Vector((x + s * .55, .1, z + f * 1.0)); d = e - c; o = box("arm", LIFT, (c.x + e.x) / 2, .07, (c.z + e.z) / 2, d.length, .07, .1, group=a, turn=math.atan2(-d.z, d.x)); pipe("pad", RUBBER, (e.x, .12, e.z), (e.x, .19, e.z), .065, 14, a)
lift("lift1", 2.0, .3); lift("lift2", -2.9, .3)

# ---- light: sky through windows and roof, evening sun through the gate, tubes ----
w = bpy.data.worlds.new("w"); scene.world = w; w.use_nodes = True; nt = w.node_tree; bg = nt.nodes["Background"]; env = nt.nodes.new("ShaderNodeTexEnvironment"); env.image = bpy.data.images.load(f"{CACHE}/hdri/kloofendal_48d_partly_cloudy_puresky_1k.hdr"); mp = nt.nodes.new("ShaderNodeMapping"); tc = nt.nodes.new("ShaderNodeTexCoord"); mp.inputs["Rotation"].default_value = (0, 0, 2.2); nt.links.new(tc.outputs["Generated"], mp.inputs[0]); nt.links.new(mp.outputs[0], env.inputs[0]); nt.links.new(env.outputs[0], bg.inputs[0]); bg.inputs[1].default_value = 2
sun = bpy.data.lights.new("sun", "SUN"); sun.energy = 9; sun.color = (1, .80, .56); sun.angle = .012; so = bpy.data.objects.new("sun", sun); so.rotation_euler = Vector(B(-.42, -.52, -.72)).to_track_quat("-Z", "Y").to_euler(); scene.collection.objects.link(so)
for x, z, h, c, p in ((-4.6, -2.4, 3.6, (1, .95, .85), 34), (-1.5, -2.4, 3.6, (1, .95, .85), 34), (2.2, -2.4, 3.6, (1, .95, .85), 34), (-3, 1.8, 3.6, (1, .95, .85), 30), (1.9, 1.8, 3.6, (1, .95, .85), 30), (-9.5, 0, 3.6, (.95, .97, 1), 40), (-9.5, 2.6, 3.6, (.95, .97, 1), 40), (8.4, 1.6, 2.6, (1, .70, .40), 55), (8.4, -3.8, 2.6, (1, .70, .40), 45), (-1.05, -5.55, 1.45, (1, .72, .42), 9)):
    l = bpy.data.lights.new("l", "AREA"); l.shape = "RECTANGLE"; l.size = 1.2 if h > 3 else .2; l.size_y = .1 if h > 3 else .2; l.energy = p; l.color = c; o = bpy.data.objects.new("l", l); o.location = B(x, h, z); scene.collection.objects.link(o)

# ---- join by group and material, second set of UVs, bake ----
bpy.context.view_layer.update()
def join(objs, name):
    bpy.ops.object.select_all(action="DESELECT")
    for o in objs:
        o.select_set(True); bpy.context.view_layer.objects.active = o
    bpy.ops.object.convert(target="MESH"); bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    for o in objs:
        uv = o.data.uv_layers
        if not len(uv): uv.new(name="UVMap")
        while len(uv) > 1: uv.remove(uv[-1])
        uv[0].name = "UVMap"
    if len(objs) > 1: bpy.ops.object.join()
    o = bpy.context.view_layer.objects.active; o.name = name; return o
[bpy.data.objects.remove(o) for o in groups.pop("void", [])]
done = {g: join(objs, g) for g, objs in groups.items()}
hall = done["hall"]
for o in done.values():
    for i, m in enumerate(o.data.materials):
        if m is None: o.data.materials[i] = IRON
tri = lambda o: 0; tri = lambda o: sum(len(p.vertices) - 2 for p in o.data.polygons)
print("TRIS", {g: tri(o) for g, o in done.items()}, "materials", len(hall.data.materials))
s = scene; s.render.engine = "CYCLES"; p = bpy.context.preferences.addons["cycles"].preferences; p.compute_device_type = "OPTIX"; p.get_devices()
for x in p.devices: x.use = x.type == "OPTIX"
s.cycles.device = "GPU"; s.cycles.max_bounces = 8; s.cycles.diffuse_bounces = 6; s.cycles.sample_clamp_indirect = 6; s.cycles.use_denoising = True; s.cycles.denoiser = "OPENIMAGEDENOISE"
# the picture of the surroundings for the shine of the cars: from where the car stands, lifts away
for g in ("lift1", "lift2", "lift1arms", "lift2arms", "leak", "cart"):
    if g in done: done[g].hide_render = True
c = bpy.data.cameras.new("c"); c.type = "PANO"; c.panorama_type = "EQUIRECTANGULAR"; cam = bpy.data.objects.new("c", c); s.collection.objects.link(cam); s.camera = cam; cam.location = B(1.2, 1.15, .4); cam.rotation_euler = (math.pi / 2, 0, -math.pi / 2)
s.render.resolution_x, s.render.resolution_y = 1024, 512; s.cycles.samples = 64 if QUICK else 256; s.render.image_settings.file_format = "HDR"; s.view_settings.view_transform = "Raw" if False else "Standard"; s.render.filepath = f"{OUT}/garage-env.hdr"; bpy.ops.render.render(write_still=True)
cam.location = B(-9.5, 1.3, .8); s.render.filepath = f"{OUT}/paintroom-env.hdr"; s.render.resolution_x, s.render.resolution_y = 512, 256; bpy.ops.render.render(write_still=True)
# a photograph for judging
c2 = bpy.data.cameras.new("p"); c2.lens = 20; cam2 = bpy.data.objects.new("p", c2); s.collection.objects.link(cam2); s.camera = cam2; cam2.location = B(4.2, 1.75, 5.2); cam2.rotation_euler = (B(-2.4, 1.3, -4) - cam2.location).to_track_quat("-Z", "Y").to_euler(); s.render.resolution_x, s.render.resolution_y = 960, 540; s.render.image_settings.file_format = "PNG"; s.view_settings.view_transform = "AgX"; s.render.filepath = f"{OUT}/garage-photo.png"; bpy.ops.render.render(write_still=True)
size = 1024 if QUICK else 2048
bpy.ops.object.select_all(action="DESELECT"); hall.select_set(True); bpy.context.view_layer.objects.active = hall
lm = hall.data.uv_layers.new(name="Light"); hall.data.uv_layers.active = lm; bpy.ops.object.mode_set(mode="EDIT"); bpy.ops.mesh.select_all(action="SELECT"); bpy.ops.uv.smart_project(angle_limit=math.radians(60), island_margin=.0012, area_weight=0, correct_aspect=True, scale_to_bounds=False); bpy.ops.object.mode_set(mode="OBJECT")
im = bpy.data.images.new("light", size, size, float_buffer=True, alpha=True)
for m in hall.data.materials:
    n = m.node_tree.nodes.new("ShaderNodeTexImage"); n.image = im; m.node_tree.nodes.active = n
    for q in m.node_tree.nodes:
        if q.type == "TEX_IMAGE" and q is not n and not q.inputs[0].is_linked:
            u = m.node_tree.nodes.new("ShaderNodeUVMap"); u.uv_map = "UVMap"; m.node_tree.links.new(u.outputs[0], q.inputs[0])
        if q.type == "BSDF_PRINCIPLED": q.inputs["Metallic"].default_value = 0; [m.node_tree.links.remove(k) for k in list(q.inputs["Metallic"].links)]
s.cycles.samples = 48 if QUICK else 900; s.cycles.use_denoising = False
bpy.ops.object.bake(type="DIFFUSE", pass_filter={"DIRECT", "INDIRECT"}, margin=6, use_clear=True)
import numpy as np
a = np.empty(size * size * 4, np.float32); im.pixels.foreach_get(a); np.save(f"{OUT}/garage-light.npy", a.reshape(size, size, 4)[::-1])
# ---- save: hall split by material, groups apart; pictures of props are written small by the packer ----
hall.data.uv_layers.active = hall.data.uv_layers["UVMap"]
for o in scene.objects: o.select_set(o in done.values() )
bpy.ops.export_scene.gltf(filepath=f"{OUT}/garage.glb", use_selection=True, export_apply=True, export_image_format="JPEG", export_extras=True, export_yup=True, export_tangents=False, export_animations=False)
print("DONE")
