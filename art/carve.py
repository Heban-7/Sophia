"""Carves figures into raw meshes: python art/carve.py name step out.raw. Then node art/pack.mjs makes them small enough for the app."""
import sys, time, numpy as np
sys.path.insert(0, "art")
from shapes import *; from head import *
name = sys.argv[1]; h = float(sys.argv[2]) if len(sys.argv) > 2 else 0.012
import importlib; figures = importlib.import_module("figures")
fn, lo, hi = figures.FIGURES[name]()
t = time.time(); v, f = mesh(fn, lo, hi, h); n = gradient(fn, v, h * 0.35); a = shade(fn, v, n)
out = sys.argv[3]; np.array([len(v), len(f)], np.uint32).tofile(out)
with open(out, "ab") as o: o.write(v.astype("<f4").tobytes()); o.write(n.astype("<f4").tobytes()); o.write(a.astype("<f4").tobytes()); o.write(f.astype("<u4").tobytes())
print(name, len(v), "corners", len(f), "faces", round(time.time() - t, 1), "s")
