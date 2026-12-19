"""Assemble screencast frames (NNNN_<seconds>.jpg) into a looping GIF on an even 20 fps timeline: python frames-to-gif.py <dir> <out.gif>"""
import sys, glob, os
from PIL import Image

src, out = sys.argv[1], sys.argv[2]
files = sorted(glob.glob(os.path.join(src, "*.jpg")))
stamps = [float(os.path.basename(f).split("_")[1][:-4]) for f in files]
FPS, WIDTH = 20, 300
t0, t1 = stamps[0], stamps[-1]
out_frames, i = [], 0
for k in range(int((t1 - t0) * FPS) + 1):
    t = t0 + k / FPS
    while i + 1 < len(files) and stamps[i + 1] <= t:
        i += 1
    im = Image.open(files[i]).convert("RGB")
    im = im.resize((WIDTH, round(im.height * WIDTH / im.width)), Image.LANCZOS)
    out_frames.append(im)
pal = out_frames[len(out_frames) // 2].quantize(colors=128, method=Image.Quantize.MEDIANCUT)
q = [f.quantize(palette=pal, dither=Image.Dither.NONE) for f in out_frames]
q[0].save(out, save_all=True, append_images=q[1:], duration=1000 // FPS, loop=0, optimize=True)
