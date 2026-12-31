import sys; from PIL import Image
out, w, cols, *f = sys.argv[1:]; w = int(w); cols = int(cols); im = [Image.open(x) for x in f]; h = round(w * im[0].height / im[0].width)
s = Image.new("RGB", (w * cols, h * -(-len(im) // cols)))
for i, a in enumerate(im): s.paste(a.resize((w, h)), ((i % cols) * w, (i // cols) * h))
s.save(out, quality=88)
