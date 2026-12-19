"""Debug helper: lay out every Nth frame of a GIF in one PNG: python contact-sheet.py <gif> <out.png> [step] [cols]"""
import sys
from PIL import Image, ImageSequence
g = Image.open(sys.argv[1]); step = int(sys.argv[3]) if len(sys.argv) > 3 else 4; cols = int(sys.argv[4]) if len(sys.argv) > 4 else 8
fr = [f.convert("RGB").copy() for f in ImageSequence.Iterator(g)][::step]
w, h = fr[0].size; rows = (len(fr) + cols - 1) // cols
sheet = Image.new("RGB", (w * cols, h * rows), "white")
for i, f in enumerate(fr): sheet.paste(f, ((i % cols) * w, (i // cols) * h))
sheet.save(sys.argv[2])
print(len(fr), "frames", sheet.size)
