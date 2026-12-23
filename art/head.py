"""One classical head, and what can be changed about it. Chin at y = -0.5, crown at 0.5, looking along z."""
from shapes import *


def face(p, eyes="open", age=0.0, jaw=1.0):
    q = mirror(p)
    # Skull, then the wedge of the face in front of it.
    d = ellipsoid(p, (0, 0.145, -0.075), (0.312, 0.345, 0.385))
    d = union(d, ellipsoid(p, (0, 0.05, 0.10), (0.270, 0.34, 0.255)), 0.10)
    d = union(d, ellipsoid(p, (0, -0.15, 0.085), (0.246 * jaw, 0.30, 0.235)), 0.12)
    d = union(d, capsule(q, (0.196 * jaw, -0.19, -0.02), (0.078 * jaw, -0.392, 0.165), 0.072, 0.074), 0.14)
    d = union(d, ellipsoid(p, (0, -0.412, 0.212), (0.084 * jaw, 0.070, 0.080)), 0.09)
    # Cheeks: full rather than bony
    d = union(d, ellipsoid(q, (0.150, -0.105, 0.205), (0.095, 0.095, 0.085)), 0.12)
    # Brow: one clean line that runs into the nose, as Greek sculptors liked it.
    brow = path(q, [(0.022, 0.066, 0.338), (0.11, 0.092, 0.312), (0.215, 0.062, 0.215)], [0.026, 0.024, 0.02], 0.03)
    d = union(d, brow, 0.06)
    # Sockets
    d = cut(d, ellipsoid(q, (0.120, 0.010, 0.365), (0.084, 0.044, 0.078)), 0.06)
    # Nose
    nose = capsule(p, (0, 0.085, 0.330), (0, -0.112, 0.418), 0.030, 0.031)
    nose = union(nose, ellipsoid(p, (0, -0.124, 0.418), (0.035, 0.030, 0.036)), 0.03)
    nose = union(nose, ellipsoid(q, (0.041, -0.137, 0.374), (0.026, 0.026, 0.034)), 0.026)
    nose = union(nose, capsule(p, (0, 0.03, 0.295), (0, -0.12, 0.335), 0.044, 0.056), 0.06)
    d = union(d, nose, 0.040)
    d = cut(d, ellipsoid(q, (0.021, -0.163, 0.388), (0.011, 0.012, 0.019)), 0.014)
    if age:
        fold = capsule(q, (0.068, -0.125, 0.352), (0.118, -0.262, 0.292), 0.0)
        d = d + 0.015 * age * np.exp(-((fold / 0.017) ** 2))
        for k, y in enumerate((0.165, 0.205, 0.243)):
            d = d + 0.0065 * age * np.exp(-(((p[:, 1] - y - 0.012 * np.cos(p[:, 0] * 16 + k)) / 0.0075) ** 2)) * step(0.2, 0.08, q[:, 0]) * (p[:, 2] > 0)
        d = cut(d, ellipsoid(q, (0.185, -0.205, 0.305), (0.045, 0.075, 0.045)), 0.07 * age)
    # Mouth: a small muzzle, two full lips, and the shadow between them.
    d = union(d, ellipsoid(p, (0, -0.250, 0.272), (0.112, 0.090, 0.078)), 0.08)
    d = cut(d, capsule(p, (0, -0.170, 0.392), (0, -0.208, 0.380), 0.008, 0.010), 0.026)
    up = union(ellipsoid(q, (0.022, -0.2315, 0.3475), (0.032, 0.0185, 0.026)), ellipsoid(q, (0.055, -0.2385, 0.333), (0.036, 0.0125, 0.021)), 0.024)
    lo = union(ellipsoid(q, (0.020, -0.2735, 0.3435), (0.034, 0.0215, 0.028)), ellipsoid(q, (0.046, -0.268, 0.333), (0.034, 0.014, 0.022)), 0.03)
    d = union(d, up, 0.016)
    d = union(d, lo, 0.016)
    line = path(q, [(0, -0.2510, 0.379), (0.028, -0.2480, 0.372), (0.060, -0.2520, 0.350), (0.080, -0.2530, 0.330)], [0.0046, 0.0044, 0.004, 0.003], 0.004)
    d = cut(d, line, 0.016)
    d = cut(d, ellipsoid(p, (0, -0.330, 0.366), (0.066, 0.020, 0.048)), 0.05)
    # Eyes: a ball, and two lids that are the same ball a little larger with an almond cut out.
    c = V(0.117, 0.006, 0.243)
    ball = sphere(q, c, 0.072)
    e = q - c
    a = np.deg2rad(-4); ex = e[:, 0] * np.cos(a) - e[:, 1] * np.sin(a); ey = e[:, 0] * np.sin(a) + e[:, 1] * np.cos(a)
    if eyes == "open":
        top, low = 0.080, 0.120
        almond = np.maximum(np.hypot(ex, ey + top - 0.0270) - top, np.hypot(ex, ey - low + 0.0215) - low)
        lids = sphere(q, c, 0.0835)
        lids = cut(lids, np.maximum(almond, -e[:, 2]), 0.010)
        d = union(d, lids, 0.022)
        d = union(d, ball, 0.003)
    else:
        lids = sphere(q, c, 0.0815)
        seam = np.abs(ey + 0.016 - ex * ex * 2.6)
        lids = lids + 0.0065 * np.exp(-((seam / 0.0065) ** 2)) * (e[:, 2] > 0) * step(0.068, 0.05, np.abs(ex))
        d = union(d, lids, 0.022)
    d = d + 0.0065 * np.exp(-(((ey - 0.0475 + ex * ex * 3.2) / 0.008) ** 2)) * step(0.082, 0.05, np.abs(ex)) * (e[:, 2] > 0)
    # Ears
    r = turn(turn(q, "y", 24, (0.31, -0.02, -0.05)), "z", -8, (0.31, -0.02, -0.05))
    ear = ellipsoid(r, (0.312, -0.010, -0.060), (0.026, 0.086, 0.054))
    ear = cut(ear, ellipsoid(r, (0.338, 0.004, -0.050), (0.024, 0.054, 0.030)), 0.014)
    ear = union(ear, ellipsoid(r, (0.308, -0.080, -0.036), (0.020, 0.024, 0.022)), 0.02)
    ear = union(ear, ellipsoid(r, (0.318, -0.014, -0.016), (0.012, 0.018, 0.010)), 0.014)
    return union(d, ear, 0.022)


def neck(p):
    q = mirror(p)
    d = capsule(p, (0, -0.20, -0.10), (0, -0.72, -0.13), 0.182, 0.200)
    d = union(d, capsule(q, (0.215, -0.20, -0.13), (0.035, -0.655, 0.075), 0.038, 0.028), 0.10)
    return union(d, ellipsoid(p, (0, -0.505, 0.062), (0.03, 0.04, 0.026)), 0.08)


def bust(p, wide=1.0):
    """Shoulders cut off the way Roman portraits are, on a small round foot."""
    q = mirror(p)
    d = ellipsoid(p, (0, -0.87, -0.10), (0.52 * wide, 0.26, 0.26))
    d = union(d, capsule(q, (0.10, -0.66, -0.13), (0.46 * wide, -0.81, -0.12), 0.12, 0.13), 0.18)
    d = union(d, ellipsoid(q, (0.165, -0.89, 0.065), (0.185, 0.15, 0.125)), 0.12)
    d = union(d, capsule(q, (0.032, -0.700, 0.080), (0.35, -0.690, 0.02), 0.018, 0.022), 0.07)
    d = cut(d, ellipsoid(p, (0, -0.668, 0.135), (0.028, 0.035, 0.05)), 0.06)
    # The cut: a wide curve below, clean at the arms.
    d = both(d, np.hypot(p[:, 0] * 0.92, p[:, 1] + 0.48) - 0.60, 0.02)
    return cut(d, ellipsoid(p, (0, -0.98, -0.36), (0.36, 0.42, 0.22)), 0.03)


def foot(p, y=-1.07):
    d = cylinder(p, (0, y - 0.115, -0.08), 0.212, 0.030, 0.010)
    r = np.hypot(p[:, 0], p[:, 2] + 0.08)
    stem = np.maximum(r - (0.098 + 3.2 * (p[:, 1] - y + 0.01) ** 2), np.abs(p[:, 1] - y) - 0.10)
    d = union(d, stem * 0.8, 0.02)
    return union(d, torus(p, (0, y - 0.074, -0.08), 0.158, 0.020), 0.012)


def hairline(p, front=0.285, side=0.03, back=-0.30):
    """Above zero where hair grows: high over the forehead, down past the ears, low at the neck."""
    z = p[:, 2]
    y = np.where(z > 0.02, side + (front - side) * step(0.02, 0.20, z), side + (back - side) * step(0.02, -0.30, z))
    return p[:, 1] - y


def cap(p, thick=0.03, **line):
    d = ellipsoid(p, (0, 0.150, -0.080), (0.312 + thick, 0.345 + thick, 0.385 + thick))
    return both(d, -hairline(p, **line) * 0.8, 0.05)


def curly(thick=0.034, spacing=0.082, size=0.052, depth=0.040, seed=3, turns=1.5, **line):
    """A head of curls, each its own small shell."""
    base = lambda p: cap(p, thick, **line)
    seeds, normals = scatter(base, 5000, ((-0.42, -0.35, -0.52), (0.42, 0.56, 0.40)), spacing, seed)
    return lambda p: (lambda d: d - around(p, d, 0.07, lambda q: curls(q, seeds, normals, size, depth, turns)))(base(p))


def locks(thick=0.022, depth=0.020, count=34, **line):
    """Short straight locks combed forward from the crown, as Romans of the late Republic wore them."""
    def f(p):
        d = cap(p, thick, **line)
        q = p - V(0, 0.36, -0.20)
        ang = np.arctan2(q[:, 0], q[:, 2] + 1e-6); r = length(q)
        w = ang * count / 2 + 1.3 * np.sin(r * 19 + 3 * ang) + 0.8 * noise(p, 5)
        rows = np.abs(((r * 5.2 + 0.35 * np.sin(ang * 5)) % 1) - 0.5)
        return d - (np.abs(np.sin(w)) ** 0.7 * depth * (0.55 + 0.9 * rows)) * step(0.06, 0.0, np.abs(d))
    return f


def waves(thick=0.036, depth=0.018, n=15, **line):
    """Long hair drawn back in waves from a middle parting."""
    def f(p):
        d = cap(p, thick, **line)
        x = np.abs(p[:, 0])
        s = np.arctan2(p[:, 1] - 0.05, x + 0.02) * n / 2 + 1.1 * np.sin(p[:, 2] * 16 + x * 5)
        d = d - np.abs(np.sin(s)) ** 0.8 * depth
        part = np.exp(-((p[:, 0] / 0.012) ** 2)) * (p[:, 2] > -0.1)
        return d + 0.016 * part
    return f


def beard(long=0.0, size=0.046, depth=0.036, spacing=0.070, seed=5):
    def base(p):
        q = mirror(p)
        d = ellipsoid(p, (0, -0.385 - long * 0.5, 0.150), (0.205, 0.175 + long * 0.5, 0.165))
        d = union(d, capsule(q, (0.262, -0.09, -0.01), (0.175, -0.345, 0.115), 0.040, 0.085), 0.08)
        d = cut(d, ellipsoid(p, (0, -0.205, 0.33), (0.118, 0.105, 0.13)), 0.03)
        return d
    seeds, normals = scatter(base, 6000, ((-0.36, -0.95, -0.12), (0.36, 0.0, 0.42)), spacing, seed)
    def f(p):
        d = base(p)
        d = d - around(p, d, 0.06, lambda q: curls(q, seeds, normals, size, depth, 1.3))
        q = mirror(p)
        m = path(q, [(0.008, -0.192, 0.378), (0.062, -0.212, 0.352), (0.122, -0.268, 0.292), (0.148, -0.325, 0.255)], [0.021, 0.028, 0.027, 0.012], 0.02)
        m = m - 0.007 * np.sin((q[:, 1] * 1.4 + q[:, 0] * 0.6) * 150)* step(0.05, 0, np.abs(m))
        tuft = ellipsoid(p, (0, -0.325, 0.345), (0.030, 0.034, 0.024))
        return union(union(d, m, 0.012), tuft, 0.02)
    return f


def folds(p, d, along, n=9.0, depth=0.03, sway=0.6, seed=0.0):
    """Cloth: ridges that run one way, wander a little, and are sharper at the top than in the valley."""
    w = along * n + sway * noise(p + seed, 2.6) * 2 + sway * noise(p + seed, 6.0) * 0.5
    s = np.sin(w * np.pi)
    ridge = 1 - np.sqrt(s * s + 0.035)
    return (d - (ridge - 0.3) * depth) * 0.8


def laurel(p, y=0.215, tilt=14, rows=17):
    """A wreath: pairs of leaves that meet over the forehead."""
    q = turn(p, "x", tilt, (0, y, -0.06))
    d = np.full(len(p), 1.0, F)
    for side in (-1, 1):
        for i in range(rows):
            a = np.pi / 2 - side * (0.07 + i * 0.172)
            c = V(np.cos(a) * 0.372, y, -0.075 + np.sin(a) * 0.446)
            t = V(np.sin(a) * side * 0.352, 0, -np.cos(a) * side * 0.425); t = t / np.sqrt(t @ t)
            out = V(np.cos(a), 0, np.sin(a))
            for up in (-1, 1):
                k = t * 0.80 + V(0, 1, 0) * up * 0.42 + out * 0.24; k = -k / np.sqrt(k @ k)
                w = np.cross(k, out); w = w / np.sqrt(w @ w); m = np.cross(w, k)
                r = q - (c + out * 0.016 + V(0, 1, 0) * up * 0.020 + k * 0.03)
                l = np.stack([r @ k, r @ w, r @ m], 1)
                half = 0.036 * np.clip(1 - (l[:, 0] / 0.076) ** 2, 0.0, 1) ** 0.8
                leaf = np.maximum(np.abs(l[:, 1]) - half, np.abs(l[:, 0]) - 0.076)
                leaf = np.maximum(leaf, np.abs(l[:, 2] + 0.5 * np.abs(l[:, 1])) - 0.011) * 0.75
                d = np.minimum(d, leaf)
    return d
