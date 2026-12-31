"""python -I art/tools/fetch.py: gets the CC0 pictures from Poly Haven into art/cache. Nothing is run, only stored."""
import json, pathlib, sys, urllib.request
CACHE = pathlib.Path(__file__).resolve().parent.parent / "cache"
def get(url):
    return urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": "game-asset-fetch/1.0"}), timeout=90).read()
def files(a):
    p = CACHE / f"{a}.json"
    if not p.exists():
        p.parent.mkdir(exist_ok=True); p.write_bytes(get(f"https://api.polyhaven.com/files/{a}"))
    return json.loads(p.read_text())
def save(url, to):
    if not to.exists():
        to.parent.mkdir(parents=True, exist_ok=True); to.write_bytes(get(url)); print(to.name, to.stat().st_size // 1024, "KB")
for arg in sys.argv[1:]:
    kind, a, *res = arg.split(":")
    res = res[0] if res else "1k"
    f = files(a)
    if kind == "hdri":
        save(f["hdri"][res]["hdr"]["url"], CACHE / "hdri" / f"{a}_{res}.hdr")
    elif kind == "tex":
        for m in ("Diffuse", "nor_gl", "Rough", "arm", "AO", "Displacement"):
            if m in f and res in f[m] and "jpg" in f[m][res]: save(f[m][res]["jpg"]["url"], CACHE / "tex" / a / f"{m}.jpg")
    elif kind == "model":
        g = f["gltf"][res]["gltf"]; d = CACHE / "model" / a
        save(g["url"], d / f"{a}.gltf")
        for n, i in g["include"].items():
            t = (d / n).resolve()
            if d.resolve() in t.parents: save(i["url"], t)
