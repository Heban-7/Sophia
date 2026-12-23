"""The eleven figures. Each returns a distance function and the box that holds it."""
from head import *

BOX = (-0.62, -1.24, -0.60), (0.62, 0.62, 0.56)
stand = lambda p: union(bust(p), foot(p), 0.02)


def drape(p, d, side=1.0, thick=0.035):
    """A cloak over one shoulder, gathered across the chest."""
    q = p.copy(); q[:, 0] *= side
    c = bust(p, 1.02) - thick
    edge = (q[:, 1] + 0.93) - 0.95 * (q[:, 0] + 0.10)
    c = np.maximum(c, edge * 0.7)
    c = folds(p, c, q[:, 1] * 0.75 - q[:, 0] * 0.72 + 0.25 * q[:, 2], 7.0, 0.050, 0.50, 3.0 * side)
    c = both(c, np.hypot(p[:, 0] * 0.92, p[:, 1] + 0.48) - 0.605, 0.015)
    return union(d, c, 0.008)


def apollo():
    hair = curly(0.040, 0.094, 0.060, 0.046, 11, 1.5, front=0.27, side=-0.01, back=-0.36)
    def f(p):
        d = union(face(p), neck(p), 0.06)
        d = union(d, hair(p), 0.012)
        d = union(d, laurel(p), 0.004)
        return drape(p, union(d, stand(p), 0.08), -1)
    return f, *BOX


def philosopher():
    hair = curly(0.024, 0.074, 0.046, 0.036, 4, 1.2, front=0.46, side=-0.05, back=-0.34)
    chin = beard(0.10)
    def f(p):
        d = union(face(p, age=1.0), neck(p), 0.06)
        d = union(d, hair(p), 0.012)
        d = union(d, stand(p), 0.08)
        d = drape(p, d, 1)
        return union(d, chin(p), 0.010)
    return f, *BOX


def caesar():
    hair = locks(front=0.262, side=-0.02, back=-0.30)
    def f(p):
        d = union(face(p, age=0.55, jaw=0.96), neck(p), 0.06)
        d = union(d, hair(p), 0.012)
        d = drape(p, union(d, stand(p), 0.08), 1, 0.045)
        # What time has taken.
        rough = 0.050 * fbm(p, 4.2, 4) + 0.014 * noise(p, 26)
        a = plane(p, (0.80, 0.42, 0.28), 0.335) + rough
        b = plane(p, (0.86, -0.30, 0.10), 0.545) + rough
        chip = sphere(p, (0.0, -0.150, 0.468), 0.062) + 0.4 * rough
        d = cut(d, -a, 0.006); d = cut(d, -b, 0.006)
        return cut(d, chip, 0.006)
    return f, *BOX


def janus():
    """Two faces on one head: one young, one old."""
    hair = curly(0.030, 0.078, 0.048, 0.036, 8, 1.3, front=0.29, side=-0.10, back=0.29)
    chin = beard(0.06)
    half = lambda p: union(face(p), capsule(p, (0, -0.20, -0.10), (0, -0.66, -0.15), 0.19, 0.215), 0.06)
    def f(p):
        a = p + V(0, 0, -0.16); b = turn(p, "y", 180) + V(0, 0, -0.16)
        d = union(half(a), union(face(b, age=0.9), capsule(b, (0, -0.20, -0.10), (0, -0.66, -0.15), 0.19, 0.215), 0.06), 0.05)
        crown = ellipsoid(p, (0, 0.150, 0), (0.348, 0.372, 0.560))
        z = np.abs(p[:, 2]); line = np.where(z > 0.10, 0.27 * step(0.12, 0.36, z), -0.34 + 0.34 * step(0.0, 0.12, z))
        h = both(crown, (line - p[:, 1]) * 0.8, 0.05)
        h = h - around(p, h, 0.07, lambda q: curls(q, seeds, normals, 0.050, 0.038, 1.4))
        d = union(d, h, 0.012)
        d = union(d, chin(b), 0.010)
        d = union(d, torus(p * V(1, 1, 0.655), (0, 0.300, 0), 0.352, 0.018), 0.006)
        # A herm: the shoulders are only a block.
        block = box(p, (0, -0.88, 0), (0.34, 0.23, 0.29), 0.03)
        d = union(d, block, 0.07)
        return union(d, box(p, (0, -1.15, 0), (0.38, 0.045, 0.33), 0.012), 0.0)
    crown0 = lambda p: ellipsoid(p, (0, 0.150, 0), (0.348, 0.372, 0.560))
    seeds, normals = scatter(crown0, 5000, ((-0.42, -0.2, -0.6), (0.42, 0.56, 0.6)), 0.080, 8)
    return f, (-0.45, -1.24, -0.68), (0.45, 0.58, 0.68)


def veiled():
    """A face bowed under a veil, as Romans covered the head to pray."""
    tilt = lambda p: turn(p, "x", 13, (0, -0.35, -0.1))
    hair = waves(0.026, 0.016, 13, front=0.275, side=-0.05, back=-0.2)
    def f(p):
        h = tilt(p)
        d = union(face(h, eyes="closed", jaw=0.92), neck(p), 0.06)
        d = union(d, hair(h), 0.012)
        d = union(d, stand(p), 0.08)
        # The cloth: over the crown, past the cheeks, down over the shoulders.
        v = ellipsoid(h, (0, 0.13, -0.10), (0.395, 0.425, 0.460))
        q = mirror(p)
        fall = capsule(q, (0.17, -0.10, -0.16), (0.33, -0.86, -0.08), 0.235, 0.235)
        fall = union(fall, ellipsoid(p, (0, -0.86, -0.14), (0.55, 0.32, 0.30)), 0.20)
        v = union(v, fall, 0.22)
        ang = np.arctan2(p[:, 0], p[:, 2] + 0.16)
        low = step(0.25, -0.55, p[:, 1])
        v = folds(p, v, ang * 1.15 + p[:, 1] * 0.22 * np.sign(p[:, 0]), 3.1, 0.026 + 0.050 * low, 0.32, 9.0)
        opening = ellipsoid(h, (0, -0.10, 0.47), (0.236, 0.43, 0.46))
        opening = union(opening, capsule(p, (0, -0.40, 0.42), (0, -1.0, 0.44), 0.17, 0.10), 0.12)
        v = cut(v, opening, 0.03)
        v = both(v, np.hypot(p[:, 0] * 0.90, np.minimum(p[:, 1] + 0.46, 0)) - 0.625, 0.015)
        return union(d, v, 0.006)
    return f, (-0.66, -1.24, -0.68), (0.66, 0.66, 0.56)


def lamb(p):
    """Lying across the shoulders, its head turned to the shepherd's cheek."""
    d = path(p, [(-0.40, -0.47, -0.22), (0.0, -0.36, -0.36), (0.40, -0.44, -0.20)], [0.175, 0.165, 0.170], 0.06)
    return union(d, capsule(p, (0.42, -0.40, -0.16), (0.53, -0.20, 0.02), 0.120, 0.095), 0.08)


def shepherd():
    hair = curly(0.036, 0.086, 0.054, 0.042, 21, 1.2, front=0.262, side=-0.03, back=-0.30)
    seeds, normals = scatter(lamb, 7000, ((-0.68, -0.72, -0.62), (0.72, 0.0, 0.2)), 0.056, 2)
    def f(p):
        q = mirror(p)
        d = union(face(p, jaw=0.93), neck(p), 0.06)
        d = union(d, hair(p), 0.012)
        body = bust(p, 1.06) - 0.030
        body = folds(p, body, p[:, 0] * 1.0 + 0.12 * np.sin(p[:, 1] * 5), 8.0, 0.040, 0.45, 5.0)
        body = both(body, np.hypot(p[:, 0] * 0.90, p[:, 1] + 0.48) - 0.615, 0.015)
        collar = torus(turn(p, "x", 20, (0, -0.60, 0)), (0, -0.615, -0.055), 0.235, 0.030)
        d = union(d, union(union(body, foot(p), 0.02), collar, 0.03), 0.05)
        w = lamb(p)
        w = w - around(p, w, 0.05, lambda x: curls(x, seeds, normals, 0.036, 0.024, 0.9))
        # Head, ears, eyes
        c = V(0.545, -0.135, 0.095)
        r = turn(turn(p, "y", 28, c), "x", 18, c)
        head = union(ellipsoid(r, c, (0.074, 0.080, 0.100)), ellipsoid(r, c + V(0, -0.026, 0.105), (0.046, 0.046, 0.070)), 0.05)
        m = r.copy(); m[:, 0] = np.abs(r[:, 0] - c[0]) + c[0]
        head = cut(head, sphere(m, c + V(0.058, 0.012, 0.062), 0.016), 0.012)
        head = union(head, sphere(m, c + V(0.052, 0.012, 0.058), 0.014), 0.002)
        head = cut(head, capsule(r, c + V(-0.03, -0.045, 0.165), c + V(0.03, -0.045, 0.165), 0.005), 0.01)
        ear = ellipsoid(turn(m, "z", -28, c), c + V(0.105, 0.022, -0.015), (0.060, 0.021, 0.030))
        head = union(head, ear, 0.02)
        w = union(w, head, 0.03)
        # The four legs, held together in front.
        legs = path(q, [(0.40, -0.55, -0.10), (0.33, -0.66, 0.17), (0.060, -0.80, 0.275), (0.030, -0.93, 0.275)], [0.062, 0.030, 0.020, 0.024], 0.03)
        legs = union(legs, path(q, [(0.47, -0.52, -0.08), (0.41, -0.71, 0.13), (0.080, -0.85, 0.262), (0.062, -0.95, 0.262)], [0.058, 0.028, 0.019, 0.023], 0.03), 0.01)
        w = union(w, legs, 0.02)
        d = union(d, w, 0.008)
        # The hand that holds them
        c = V(0.0, -0.835, 0.285)
        hand = box(p, c, (0.058, 0.075, 0.030), 0.028)
        for i in range(4): hand = union(hand, path(p, [c + V(0.045, 0.052 - i * 0.034, 0.018), c + V(0.012, 0.054 - i * 0.034, 0.052), c + V(-0.042, 0.050 - i * 0.034, 0.034)], [0.019, 0.019, 0.015], 0.01), 0.008)
        hand = union(hand, path(p, [(0.05, -0.85, 0.27), (0.24, -0.98, 0.16), (0.40, -0.92, -0.02)], [0.052, 0.068, 0.080], 0.05), 0.05)
        return union(d, hand, 0.012)
    return f, (-0.70, -1.24, -0.66), (0.80, 0.60, 0.56)


def mercury():
    hair = curly(0.026, 0.078, 0.050, 0.040, 31, 1.2, front=0.235, side=-0.05, back=-0.34)
    def wing(p):
        d = np.full(len(p), 1.0, F)
        for side in (-1, 1):
            root = V(side * 0.325, 0.25, -0.07)
            for i in range(7):
                a = np.deg2rad(16 + i * 13.5); l = 0.50 - 0.034 * i - 0.07 * (i == 0)
                k = V(side * np.cos(a) * 0.42, np.sin(a), -np.cos(a) * 0.88); k = k / np.sqrt(k @ k)
                n = V(side, 0.12, 0.42); n = n - k * (n @ k); n = n / np.sqrt(n @ n); w = np.cross(k, n)
                r = p - root; x, y, z = r @ k, r @ w, r @ n - 0.006 * (6 - i) + 0.05 * (r @ k) ** 2
                t = np.clip(x / l, 0, 1); half = 0.066 * np.sqrt(np.clip(1 - np.clip((t - 0.72) / 0.28, 0, 1) ** 2, 0, 1)) * (0.55 + 0.45 * step(0, 0.3, t))
                b = np.maximum(np.maximum(np.abs(y) - half, np.abs(x - l / 2) - l / 2), np.abs(z) - 0.013 + 0.10 * np.abs(y) - 0.006 * np.exp(-((y / 0.006) ** 2)))
                d = np.minimum(d, b * 0.75)
            d = union(d, ellipsoid(p, root + V(side * 0.004, 0.035, -0.03), (0.045, 0.075, 0.085)), 0.03)
        return d
    def f(p):
        d = union(face(p, jaw=0.94), neck(p), 0.06)
        d = union(d, hair(p), 0.012)
        t = turn(p, "x", -9, (0, 0.2, 0))
        dome = both(ellipsoid(t, (0, 0.225, -0.075), (0.365, 0.315, 0.435)), 0.232 - t[:, 1], 0.02)
        r = np.hypot(t[:, 0] / 0.47, (t[:, 2] + 0.075) / 0.555)
        brim = np.maximum((r - 1) * 0.42, np.abs(t[:, 1] - 0.232 + 0.055 * r ** 3 - 0.02) - 0.014)
        d = union(d, union(dome, brim * 0.8, 0.045), 0.008)
        d = union(d, wing(p), 0.008)
        return drape(p, union(d, stand(p), 0.08), 1)
    return f, (-0.72, -1.24, -0.74), (0.72, 0.86, 0.60)


def pair():
    """Two people, forehead to forehead."""
    his = curly(0.030, 0.082, 0.050, 0.040, 41, 1.2, front=0.262, side=-0.03, back=-0.33)
    hers = waves(0.036, 0.020, 15, front=0.255, side=-0.12, back=-0.18)
    def person(p, side, hair, bun):
        q = p - V(side * 0.455, 0.055 if side > 0 else -0.02, -0.02)
        q = turn(q, "z", side * 7, (0, -0.6, 0)); q = turn(q, "y", -side * 66)
        d = union(face(q, eyes="closed", jaw=1.0 if side > 0 else 0.90), neck(q), 0.06)
        d = union(d, hair(q), 0.012)
        if bun:
            b = ellipsoid(q, (0, 0.05, -0.515), (0.125, 0.115, 0.105))
            b = b - 0.012 * np.sin(np.arctan2(q[:, 1] - 0.05, q[:, 0]) * 5 + length(q - V(0, 0.05, -0.515)) * 60) * step(0.05, 0, np.abs(b))
            d = union(d, b, 0.03)
        return d
    def f(p):
        a, b = person(p, 1, his, False), person(p, -1, hers, True)
        d = np.minimum(a, b)
        s = p * V(0.80, 1, 1)
        body = folds(p, bust(s, 1.16) - 0.02, p[:, 0] * 0.55 + p[:, 1] * 0.5, 8.0, 0.044, 0.5, 2.0)
        body = both(body, np.hypot(p[:, 0] * 0.74, p[:, 1] + 0.48) - 0.605, 0.015)
        return union(d, union(body, foot(p), 0.02), 0.05)
    return f, (-1.0, -1.24, -0.62), (1.0, 0.68, 0.60)


def torso():
    """What is left of an athlete."""
    def f(p):
        w = p + V(0.05, 0, 0) * np.sin(p[:, 1:2] * 2.2)
        q = mirror(w)
        d = ellipsoid(w, (0, 0.20, -0.02), (0.36, 0.36, 0.215))
        d = union(d, ellipsoid(w, (0, -0.30, -0.01), (0.265, 0.34, 0.185)), 0.16)
        d = union(d, ellipsoid(w, (0, -0.62, -0.02), (0.305, 0.22, 0.215)), 0.14)
        d = union(d, ellipsoid(q, (0.170, 0.262, 0.100), (0.185, 0.128, 0.105)), 0.09)              # chest
        d = union(d, ellipsoid(q, (0.35, 0.36, -0.02), (0.125, 0.145, 0.130)), 0.07)               # shoulder
        d = union(d, capsule(q, (0.05, 0.50, -0.07), (0.33, 0.42, -0.05), 0.070, 0.080), 0.09)     # neck to shoulder
        d = union(d, capsule(q, (0.03, 0.435, 0.115), (0.31, 0.445, 0.045), 0.017, 0.020), 0.05)   # collar bone
        d = union(d, ellipsoid(q, (0.265, 0.08, -0.07), (0.095, 0.24, 0.13)), 0.08)                # back muscle
        for i, (y, h) in enumerate(((0.045, 0.062), (-0.085, 0.060), (-0.220, 0.066))):
            d = union(d, ellipsoid(q, (0.062, y, 0.146 - 0.004 * i), (0.066, h * 1.06, 0.044)), 0.040)
        d = union(d, ellipsoid(w, (0, -0.425, 0.125), (0.125, 0.15, 0.065)), 0.07)
        for i in range(4): d = union(d, ellipsoid(turn(q, "z", -28, (0.225, 0.04 - i * 0.082, 0.10)), (0.215, 0.04 - i * 0.082, 0.078 - 0.012 * i), (0.080, 0.032, 0.050)), 0.060)
        d = union(d, ellipsoid(q, (0.215, -0.435, 0.045), (0.085, 0.125, 0.115)), 0.06)            # flank
        d = cut(d, capsule(q, (0.235, -0.545, 0.150), (0.055, -0.735, 0.185), 0.012, 0.016), 0.05)
        d = cut(d, sphere(w, (0, -0.315, 0.188), 0.016), 0.022)
        d = cut(d, capsule(w, (0, 0.38, 0.215), (0, -0.28, 0.200), 0.006, 0.005), 0.040)
        d = cut(d, capsule(w, (0, 0.38, -0.250), (0, -0.50, -0.205), 0.014, 0.012), 0.07)
        d = union(d, capsule(w, (0, 0.40, -0.05), (0.02, 0.66, -0.04), 0.125, 0.118), 0.09)
        # A cloth around the hips, and the old breaks at neck and arms.
        hip = np.maximum(ellipsoid(w, (0, -0.70, -0.02), (0.345, 0.27, 0.255)), (w[:, 1] + 0.60 + 0.16 * w[:, 0]) * 0.9)
        hip = folds(p, hip, w[:, 1] * 0.8 + w[:, 0] * 0.35 + 0.2 * w[:, 2], 8.0, 0.044, 0.5, 6.0)
        d = union(d, hip, 0.006)
        rough = 0.030 * fbm(p, 5.0, 3) + 0.008 * noise(p, 28)
        d = cut(d, -(plane(p, (0.14, 1, 0.05), 0.600) + rough), 0.006)
        d = cut(d, -(plane(p, (1, 0.10, 0), 0.440) + rough), 0.006)
        d = cut(d, -(plane(p, (-1, 0.28, 0), 0.470) + rough), 0.006)
        d = both(d, -(p[:, 1] + 0.86) + 0.3 * rough, 0.006)
        return union(d, union(box(p, (0, -0.93, -0.01), (0.36, 0.075, 0.27), 0.012), box(p, (0, -1.03, -0.01), (0.40, 0.045, 0.31), 0.012)), 0.01)
    return f, (-0.62, -1.12, -0.46), (0.62, 0.70, 0.46)


def owl():
    """Minerva's owl, on a closed book."""
    body = lambda p: union(ellipsoid(p, (0, -0.20, -0.03), (0.345, 0.50, 0.32)), ellipsoid(p, (0, 0.325, 0.02), (0.325, 0.255, 0.285)), 0.16)
    seeds, normals = scatter(body, 9000, ((-0.45, -0.75, -0.45), (0.45, 0.62, 0.45)), 0.074, 4, keep=lambda p: ~((p[:, 2] > 0.14) & (p[:, 1] > 0.18)))
    def f(p):
        q = mirror(p)
        d = body(p)
        front = step(0.02, 0.16, p[:, 2]) * step(0.10, 0.24, p[:, 1])
        d = d - around(p, d, 0.06, lambda x: scales(x, seeds, normals, 0.072, 0.030)) * (1 - front)
        w = ellipsoid(turn(q, "z", -7, (0.33, 0, 0)), (0.330, -0.24, -0.07), (0.095, 0.42, 0.235))    # wings
        w = w - 0.013 * np.abs(np.sin((q[:, 2] * 0.9 - q[:, 1] * 0.35) * 30)) * step(0.05, -0.15, p[:, 1])
        d = union(d, w, 0.025)
        # Two round faces that meet at the beak.
        c = V(0.138, 0.345, 0.205); n = V(0.26, 0.04, 1); n = n / np.sqrt(n @ n)
        r = q - c; z = r @ n; rad = length(r - z[:, None] * n)
        disc = np.maximum(rad - 0.168, np.abs(z - 0.016) - 0.034) - 0.012
        d = union(d, disc, 0.03)
        ang = np.arctan2(r[:, 1], r[:, 0])
        d = cut(d, ellipsoid(q, c + n * 0.105, (0.142, 0.142, 0.070)), 0.03)
        d = d - 0.007 * np.cos(ang * 22) * step(0.075, 0.10, rad) * step(0.175, 0.15, rad) * (z > -0.02)
        d = union(d, sphere(q, c + n * 0.008, 0.074), 0.008)
        d = union(d, torus(np.stack([r @ np.cross(V(0, 1, 0), n), z, r[:, 1]], 1), (0, 0.050, 0), 0.062, 0.013), 0.008)
        d = cut(d, sphere(q, c + n * 0.092, 0.026), 0.008)
        d = union(d, capsule(q, (0.012, 0.44, 0.255), (0.235, 0.545, 0.170), 0.026, 0.030), 0.04)
        beak = path(p, [(0, 0.330, 0.270), (0, 0.262, 0.318), (0, 0.205, 0.292)], [0.036, 0.029, 0.007], 0.02)
        d = union(d, beak, 0.012)
        for i in (-1, 0, 1): d = union(d, path(q, [(0.135 + i * 0.045, -0.655, 0.20), (0.140 + i * 0.055, -0.665, 0.285), (0.142 + i * 0.058, -0.715, 0.312)], [0.030, 0.026, 0.012], 0.02), 0.015)
        d = union(d, ellipsoid(p, (0, -0.70, -0.27), (0.16, 0.10, 0.22)), 0.06)
        # The book
        book = np.minimum(box(p, (0, -0.735, 0), (0.50, 0.020, 0.375), 0.012), box(p, (0, -0.955, 0), (0.50, 0.020, 0.375), 0.012))
        leaves = box(p, (0.012, -0.845, 0), (0.470, 0.098, 0.345), 0.01) + 0.0035 * np.sin(p[:, 1] * 260)
        spine = both(np.hypot((p[:, 0] + 0.44) * 1.2, (p[:, 1] + 0.845)) - 0.128, np.abs(p[:, 2]) - 0.375, 0.01)
        book = np.minimum(book, np.minimum(leaves, np.maximum(spine, p[:, 0] + 0.42)))
        for z0 in (-0.22, 0.0, 0.22): book = union(book, np.maximum(np.hypot((p[:, 0] + 0.44) * 1.2, p[:, 1] + 0.845) - 0.142, np.maximum(np.abs(p[:, 2] - z0) - 0.016, p[:, 0] + 0.42)), 0.01)
        return np.minimum(d, book)
    return f, (-0.66, -1.02, -0.62), (0.60, 0.66, 0.46)


def armillary():
    """The rings with which people first measured the sky."""
    def ring(p, R, half, thick, tilt, yaw=0.0):
        q = turn(turn(p, "y", yaw), "x", tilt)
        r = np.hypot(q[:, 0], q[:, 2])
        return np.maximum(np.abs(r - R) - thick, np.abs(q[:, 1]) - half), q
    def f(p):
        q = turn(p - V(0, 0.08, 0), "z", 23.4)
        d, _ = ring(q, 0.560, 0.022, 0.013, 90)
        d = np.minimum(d, ring(q, 0.560, 0.022, 0.013, 90, 90)[0])
        e, _ = ring(q, 0.560, 0.030, 0.014, 0); d = np.minimum(d, e)
        for y in (0.225, -0.225): d = np.minimum(d, np.maximum(np.abs(np.hypot(q[:, 0], q[:, 2]) - 0.512) - 0.011, np.abs(q[:, 1] - y) - 0.017))
        z, l = ring(q, 0.575, 0.082, 0.010, 23.4)                                                   # the zodiac
        a = np.arctan2(l[:, 2], l[:, 0]); t = np.abs(((a / (2 * np.pi) * 12) % 1) - 0.5); u = np.abs(((a / (2 * np.pi) * 72) % 1) - 0.5)
        z = z - 0.006 * step(0.47, 0.49, t) - 0.004 * step(0.40, 0.46, u) * (np.abs(l[:, 1]) > 0.056) - 0.006 * step(0.068, 0.074, np.abs(l[:, 1]))
        d = np.minimum(d, z)
        d = np.minimum(d, capsule(q, (0, -0.68, 0), (0, 0.68, 0), 0.0135)); d = np.minimum(d, sphere(q, (0, 0.69, 0), 0.034)); d = np.minimum(d, sphere(q, (0, -0.66, 0), 0.030))
        ball = sphere(q, (0, 0, 0), 0.158) - 0.012 * np.clip(fbm(q + 3, 4.0, 3) * 2.2, -0.3, 0.9)
        d = np.minimum(d, ball)
        h, _ = ring(p - V(0, 0.08, 0), 0.665, 0.018, 0.030, 0); d = np.minimum(d, h)                # horizon
        for a in range(4):
            c, s = np.cos(np.pi / 4 + a * np.pi / 2), np.sin(np.pi / 4 + a * np.pi / 2)
            d = union(d, path(p, [(c * 0.665, 0.06, s * 0.665), (c * 0.60, -0.30, s * 0.60), (c * 0.33, -0.60, s * 0.33), (0, -0.68, 0)], [0.020, 0.024, 0.026, 0.034], 0.03), 0.02)
        r = np.hypot(p[:, 0], p[:, 2])
        prof = 0.050 + 0.045 * np.exp(-(((p[:, 1] + 0.80) / 0.055) ** 2)) + 0.030 * np.exp(-(((p[:, 1] + 0.93) / 0.025) ** 2))
        d = union(d, np.maximum(r - prof, np.abs(p[:, 1] + 0.85) - 0.19) * 0.8, 0.02)
        return union(d, union(cylinder(p, (0, -1.09, 0), 0.30, 0.030, 0.010), cylinder(p, (0, -1.035, 0), 0.22, 0.035, 0.02), 0.03), 0.03)
    return f, (-0.74, -1.14, -0.74), (0.74, 0.82, 0.74)


FIGURES = {
    "owl": owl, "apollo": apollo, "janus": janus, "philosopher": philosopher, "caesar": caesar, "armillary": armillary,
    "veiled": veiled, "shepherd": shepherd, "mercury": mercury, "pair": pair, "torso": torso,
}
