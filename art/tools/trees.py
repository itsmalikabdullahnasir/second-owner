# blender -b --factory-startup -P art/tools/trees.py -- out.png model.gltf node turn  → one tree under an even sky, seen from the side
import bpy, json, sys, os, math
from mathutils import Vector
out, path, node, turn = sys.argv[sys.argv.index("--") + 1:]
d = json.load(open(path)); k = [i for i, n in enumerate(d["nodes"]) if n["name"] == node][0]
d["nodes"][k].pop("translation", None); d["scenes"][0]["nodes"] = [k]
for i, n in enumerate(d["nodes"]):
    if i != k: n.pop("mesh", None)
used = d["nodes"][k]["mesh"]; d["meshes"] = [d["meshes"][used]]; d["nodes"] = [{"name": node, "mesh": 0}]; d["scenes"][0]["nodes"] = [0]
tmp = path.replace(".gltf", f".{node}.gltf"); json.dump(d, open(tmp, "w"))
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=os.path.abspath(tmp)); os.remove(tmp)
o = [x for x in bpy.data.objects if x.type == "MESH"][0]; o.rotation_mode = "XYZ"; o.rotation_euler.z += math.radians(float(turn)); bpy.context.view_layer.update()
vs = o.data.vertices; import numpy as np
a = np.empty(len(vs) * 3, np.float32); vs.foreach_get("co", a); a = a.reshape(-1, 3); M = np.array(o.matrix_world); a = a @ M[:3, :3].T + M[:3, 3]
lo, hi = a.min(0), a.max(0); w, h = hi[0] - lo[0], hi[2]
s = bpy.context.scene; s.render.engine = "CYCLES"; s.cycles.samples = 48; s.cycles.use_denoising = False; s.cycles.max_bounces = 4
p = bpy.context.preferences.addons["cycles"].preferences; p.compute_device_type = "OPTIX"; p.get_devices()
for x in p.devices: x.use = x.type == "OPTIX"
s.cycles.device = "GPU"; s.render.film_transparent = True; s.view_settings.view_transform = "Standard"
s.world = bpy.data.worlds.new("w"); s.world.use_nodes = True; s.world.node_tree.nodes["Background"].inputs[0].default_value = (1, 1, 1, 1); s.world.node_tree.nodes["Background"].inputs[1].default_value = 1.35
c = bpy.data.cameras.new("c"); c.type = "ORTHO"; cam = bpy.data.objects.new("c", c); s.collection.objects.link(cam); s.camera = cam
cam.location = ((lo[0] + hi[0]) / 2, lo[1] - 20, h / 2); cam.rotation_euler = (math.pi / 2, 0, 0); c.clip_end = 100
size = 640; c.ortho_scale = max(w, h) ; s.render.resolution_x = round(size * w / max(w, h)); s.render.resolution_y = round(size * h / max(w, h)); s.render.image_settings.color_mode = "RGBA"
s.render.filepath = os.path.abspath(out); bpy.ops.render.render(write_still=True); print("TREE", node, "wide", round(w, 2), "high", round(h, 2))
