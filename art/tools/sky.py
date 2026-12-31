"""python art/tools/sky.py name file.hdr [turn] → public/env/name.hdr (512 wide, for the light) and name-sky.webp (4096, for the eye). Prints where the sun stands."""
import sys, numpy as np
from PIL import Image
def read(path):
    b = open(path, "rb").read(); at = b.index(b"\n\n") + 2; end = b.index(b"\n", at); _, h, _, w = b[at:end].split(); h, w = int(h), int(w); at = end + 1
    d = np.frombuffer(b, np.uint8); out = np.empty((h, w, 4), np.uint8)
    for y in range(h):
        at += 4
        for c in range(4):
            x = 0
            while x < w:
                n = int(d[at]); at += 1
                if n > 128: out[y, x:x + n - 128, c] = d[at]; at += 1; x += n - 128
                else: out[y, x:x + n, c] = d[at:at + n]; at += n; x += n
    return out[..., :3].astype(np.float32) * np.exp2(out[..., 3:].astype(np.float32) - 136)
def write(path, a):
    m = a.max(-1); e = np.ceil(np.log2(np.maximum(m, 1e-9))); f = np.where(m > 1e-9, 256 / np.exp2(e), 0)
    rgbe = np.concatenate([np.clip(a * f[..., None], 0, 255), (np.where(m > 1e-9, e + 128, 0))[..., None]], -1).astype(np.uint8); h, w, _ = rgbe.shape
    out = bytearray(b"#?RADIANCE\nFORMAT=32-bit_rle_rgbe\n\n" + f"-Y {h} +X {w}\n".encode())
    for row in rgbe:
        out += bytes([2, 2, w >> 8, w & 255])
        for c in range(4):
            v = row[:, c]; x = 0
            while x < w:
                n = 1
                while x + n < w and n < 127 and v[x + n] == v[x]: n += 1
                if n > 3: out += bytes([128 + n, int(v[x])]); x += n
                else:
                    s = x; x += n
                    while x < w and x - s < 125 and not (x + 3 < w and v[x] == v[x + 1] == v[x + 2] == v[x + 3]): x += 1
                    out.append(x - s); out += v[s:x].tobytes()
    open(path, "wb").write(out)
if __name__ == "__main__":
    name, path = sys.argv[1:3]; a = read(path); h, w, _ = a.shape
    # the sun itself comes from a lamp in the game; its disc would only make bright dots in the reflections
    l = a.max(-1); y, x = np.unravel_index(l.argmax(), l.shape); th = np.pi * (y + .5) / h; ph = 2 * np.pi * (x + .5) / w
    # three.js: u = atan2(z, x) / 2pi + .5
    p = ph - np.pi; print(name, "sun", [round(float(v), 2) for v in (np.sin(th) * np.cos(p), np.cos(th), np.sin(th) * np.sin(p))], "peak", float(l.max()), "mean", a.mean((0, 1)).round(2))
    k = w // 512; small = np.minimum(a, 60).reshape(h // k, k, 512, k, 3).mean((1, 3)); write(f"public/env/{name}.hdr", small)
    t = np.clip(a / 4, 0, 1); t = np.where(t < .0031308, t * 12.92, 1.055 * t ** (1 / 2.4) - .055)
    im = Image.fromarray((t * 255 + .5).astype(np.uint8)); im = im.crop((0, 0, w, h)); im.save(f"public/env/{name}-sky.webp", quality=94, method=6)
