"""python make.py minnow|wheels ... → art/out/*.glb"""
import importlib
import pathlib
import sys
import time

from kernel import Glb, unwrap

OUT = pathlib.Path(__file__).parent.parent / "out"
OUT.mkdir(exist_ok=True)
for name in sys.argv[1:]:
    t = time.time()
    g = Glb()
    if name == "wheels":
        import wheels
        g.add("tyre", {"tyre": wheels.tyre()})
        for s in ("steel", "slot", "five", "star", "mesh", "deep", "blade"):
            g.add(f"rim-{s}", {"rim": wheels.rim(s)})
        for k in ("disc", "drum"):
            g.add(f"brake-{k}", wheels.brake(k))
        g.save(OUT / "wheels.glb")
    else:
        importlib.import_module(name).build(g)
        g.save(OUT / f"{name}.glb", getattr(g, "save_info", None))
    print(name, g.count, "triangles", round(time.time() - t, 1), "s", [n["name"] for n in g.doc["nodes"]])
