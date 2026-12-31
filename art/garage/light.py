"""python art/garage/light.py → public/garage/light.webp (baked light, square root of light/6) and the small HDR pictures for reflections"""
import numpy as np, os, sys
from PIL import Image
from scipy.ndimage import gaussian_filter, distance_transform_edt
sys.path.insert(0, "art/tools"); from sky import read, write
os.makedirs("public/garage", exist_ok=True)
a = np.load("art/out/garage-light.npy"); ok = a[..., 3] > .5; c = a[..., :3]
# fill the gaps between the islands with their nearest colour, then a careful blur that keeps the edges of the sun
i = distance_transform_edt(~ok, return_distances=False, return_indices=True); c = c[i[0], i[1]]
b = np.stack([gaussian_filter(c[..., k], 1.1) for k in range(3)], -1); d = np.abs(b - c).max(-1, keepdims=True) / (b.max(-1, keepdims=True) + .02); k = np.clip(1.6 - d * 4, 0, 1); c = b * k + c * (1 - k)
print("light mean", c[ok].mean(), "99%", np.quantile(c[ok], .99), "max", c.max(), "island share", ok.mean())
t = np.clip(c / 6, 0, 1); t = np.where(t < .0031308, t * 12.92, 1.055 * t ** (1 / 2.4) - .055)
Image.fromarray((t * 255 + .5).astype(np.uint8)).save("public/garage/light.webp", quality=88, method=6)
for n, w in (("garage", 512), ("paintroom", 256)):
    e = read(f"art/out/{n}-env.hdr"); h, W, _ = e.shape; q = W // w; e = np.minimum(e, 40).reshape(h // q, q, w, q, 3).mean((1, 3)); write(f"public/env/{n}.hdr", e); print(n, e.mean((0, 1)))
print(os.path.getsize("public/garage/light.webp") // 1024, "KB")
