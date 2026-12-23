"""Shapes described by distance, and the way they become a mesh.

Every figure in Sophia is built from these: a function says how far a point is from the stone, negative inside it.
Smooth unions and cuts work like clay. The surface is then read off a grid.
"""
import numpy as np
from scipy.spatial import cKDTree

F = np.float32
V = lambda *a: np.array(a, F)


def length(p): return np.sqrt(np.einsum("ij,ij->i", p, p))
def sphere(p, c, r): return length(p - V(*c)) - r
def ellipsoid(p, c, r):
    q, r = p - V(*c), V(*r)
    k0, k1 = length(q / r), length(q / (r * r))
    return np.where(k1 > 1e-6, k0 * (k0 - 1) / np.maximum(k1, 1e-6), -r.min())
def capsule(p, a, b, ra, rb=None):
    a, b = V(*a), V(*b)
    rb = ra if rb is None else rb
    pa, ba = p - a, b - a
    h = np.clip(pa @ ba / (ba @ ba), 0, 1)
    return length(pa - h[:, None] * ba) - (ra + (rb - ra) * h)
def path(p, points, radii, k=0.02):
    d = None
    for i in range(len(points) - 1):
        s = capsule(p, points[i], points[i + 1], radii[i], radii[i + 1])
        d = s if d is None else union(d, s, k)
    return d
def box(p, c, half, r=0.0):
    q = np.abs(p - V(*c)) - V(*half) + r
    return length(np.maximum(q, 0)) + np.minimum(q.max(1), 0) - r
def cylinder(p, c, r, half, round=0.0):
    q = p - V(*c)
    d = np.stack([np.hypot(q[:, 0], q[:, 2]) - r + round, np.abs(q[:, 1]) - half + round], 1)
    return np.minimum(d.max(1), 0) + length(np.maximum(d, 0)) - round
def torus(p, c, R, r, axis=1):
    q = p - V(*c)
    o = [i for i in range(3) if i != axis]
    return np.hypot(np.hypot(q[:, o[0]], q[:, o[1]]) - R, q[:, axis]) - r
def plane(p, n, d):
    n = V(*n); n = n / np.sqrt(n @ n)
    return p @ n - d

def union(a, b, k=0.0):
    if k <= 0: return np.minimum(a, b)
    h = np.maximum(k - np.abs(a - b), 0) / k
    return np.minimum(a, b) - h * h * k * 0.25
def cut(a, b, k=0.0): return -union(-a, b, k)
def both(a, b, k=0.0): return -union(-a, -b, k)

def turn(p, axis, deg, about=(0, 0, 0)):
    """The point as seen by a shape that has been turned."""
    a, c = np.deg2rad(-deg), V(*about)
    s, k = np.sin(a), np.cos(a)
    m = {"x": [[1, 0, 0], [0, k, -s], [0, s, k]], "y": [[k, 0, s], [0, 1, 0], [-s, 0, k]], "z": [[k, -s, 0], [s, k, 0], [0, 0, 1]]}[axis]
    return ((p - c) @ np.array(m, F).T + c).astype(F)
def mirror(p):
    """Both sides at once. Slightly rounded at the middle, so no seam runs down a face."""
    q = p.copy(); q[:, 0] = np.sqrt(q[:, 0] ** 2 + 1.0e-4) - 0.004; return q
def step(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)

_rng = np.random.default_rng(7)
_grid = _rng.random((32, 32, 32)).astype(F)
def noise(p, f=1.0):
    """Smooth random value between -1 and 1."""
    q = p * f + 100.0
    i = np.floor(q).astype(int); t = (q - i).astype(F); t = t * t * (3 - 2 * t)
    g = lambda x, y, z: _grid[(i[:, 0] + x) & 31, (i[:, 1] + y) & 31, (i[:, 2] + z) & 31]
    mix = lambda a, b, w: a + (b - a) * w
    v = mix(mix(mix(g(0, 0, 0), g(1, 0, 0), t[:, 0]), mix(g(0, 1, 0), g(1, 1, 0), t[:, 0]), t[:, 1]),
            mix(mix(g(0, 0, 1), g(1, 0, 1), t[:, 0]), mix(g(0, 1, 1), g(1, 1, 1), t[:, 0]), t[:, 1]), t[:, 2])
    return v * 2 - 1
def fbm(p, f, n=4):
    return sum(noise(p + 7.3 * i, f * 2 ** i) * 0.5 ** i for i in range(n))

def around(p, d, reach, fn, fill=None):
    """Works out something costly only close to a surface."""
    near = np.abs(d) < reach
    out = np.zeros_like(d) if fill is None else np.full_like(d, fill)
    if near.any(): out[near] = fn(p[near])
    return out

def curls(p, seeds, normals, size, depth, turns=1.6, tight=2.2):
    """Rows of snail-shell curls: how far each point is lifted by the curl it belongs to."""
    tree = cKDTree(seeds)
    dist, i = tree.query(p, k=1, workers=-1)
    n = normals[i]
    ref = np.where(np.abs(n[:, 1:2]) < 0.9, V(0, 1, 0), V(1, 0, 0))
    u = np.cross(ref, n); u /= np.maximum(length(u), 1e-6)[:, None]
    v = np.cross(n, u)
    q = p - seeds[i]
    x, y = np.einsum("ij,ij->i", q, u), np.einsum("ij,ij->i", q, v)
    r = np.hypot(x, y) / size
    hand = np.where(i % 2 == 0, 1.0, -1.0)
    spiral = np.cos(np.arctan2(y, x) * hand + r * 2 * np.pi * turns)
    dome = np.sqrt(np.clip(1 - (r * 0.86) ** 2, 0, 1))
    return (dome * (1 + 0.30 * spiral * step(0.08, 0.3, r)) * depth).astype(F)

def scales(p, seeds, normals, size, depth, down=(0, -1, 0)):
    """Feathers: each one lies over the next and lifts at its lower edge."""
    tree = cKDTree(seeds)
    dist, i = tree.query(p, k=3, workers=-1)
    best = np.full(len(p), -1.0, F)
    for k in range(3):
        n = normals[i[:, k]]; t = V(*down) - n * (n @ V(*down))[:, None]; t /= np.maximum(length(t), 1e-6)[:, None]
        q = p - seeds[i[:, k]]
        y = np.einsum("ij,ij->i", q, t) / size; x = np.einsum("ij,ij->i", q, np.cross(n, t)) / size
        inside = 1 - np.sqrt(x * x * 1.5 + np.maximum(y, 0) ** 2 * 0.8 + np.minimum(y, 0) ** 2 * 0.25)
        h = np.where(inside > 0, 0.35 + 0.5 * np.clip(y + 0.6, 0, 1.4) - 0.16 * np.exp(-((x / 0.09) ** 2)), 0) * step(0, 0.16, inside)
        best = np.maximum(best, h)
    return (np.maximum(best, 0) * depth).astype(F)

def scatter(fn, n, box, spacing, seed=1, keep=None):
    """Points spread evenly over a surface, with the direction it faces."""
    rng = np.random.default_rng(seed)
    lo, hi = V(*box[0]), V(*box[1])
    p = (lo + rng.random((n, 3)) * (hi - lo)).astype(F)
    for _ in range(8): p = p - gradient(fn, p) * fn(p)[:, None] * 0.9
    p = p[np.abs(fn(p)) < 0.01].astype(F)
    if keep is not None: p = p[keep(p)]
    out = []
    left = np.ones(len(p), bool); tree = cKDTree(p)
    for i in range(len(p)):
        if left[i]: out.append(i); left[tree.query_ball_point(p[i], spacing)] = False
    p = p[out]
    return p, gradient(fn, p)

def gradient(fn, p, e=0.002):
    g = np.stack([fn(p + V(*(e if j == i else 0 for j in range(3)))) - fn(p - V(*(e if j == i else 0 for j in range(3)))) for i in range(3)], 1)
    return (g / np.maximum(length(g), 1e-9)[:, None]).astype(F)

def mesh(fn, lo, hi, h):
    """Surface nets: one corner for each cell that the surface passes through."""
    lo, hi = V(*lo), V(*hi)
    n = np.ceil((hi - lo) / h).astype(int) + 1
    # A coarse look first, so that empty air and solid stone cost nothing.
    c = 6
    m = (n + c - 1) // c + 1
    cx = np.stack(np.meshgrid(*[np.arange(k) for k in m], indexing="ij"), -1).reshape(-1, 3)
    cd = fn((lo + cx * h * c).astype(F)).reshape(m)
    D = np.repeat(np.repeat(np.repeat(cd, c, 0), c, 1), c, 2)
    full = D.shape
    near = np.abs(cd) < h * c * 1.9 + 0.05
    idx = np.argwhere(near)
    off = np.stack(np.meshgrid(*[np.arange(c)] * 3, indexing="ij"), -1).reshape(-1, 3)
    pts = (idx[:, None, :] * c + off[None]).reshape(-1, 3)
    vals = np.concatenate([fn((lo + pts[a:a + 400_000] * h).astype(F)) for a in range(0, len(pts), 400_000)])
    D[pts[:, 0], pts[:, 1], pts[:, 2]] = vals
    s = D < 0
    cube = sum(s[i:full[0] - 1 + i, j:full[1] - 1 + j, k:full[2] - 1 + k].astype(np.int8) for i in (0, 1) for j in (0, 1) for k in (0, 1))
    cells = np.argwhere((cube > 0) & (cube < 8))
    ident = -np.ones(cube.shape, np.int64); ident[tuple(cells.T)] = np.arange(len(cells))
    acc, cnt = np.zeros((len(cells), 3)), np.zeros(len(cells))
    corners = [(i, j, k) for i in (0, 1) for j in (0, 1) for k in (0, 1)]
    for a in corners:
        for ax in range(3):
            if a[ax]: continue
            b = list(a); b[ax] = 1
            da, db = D[tuple((cells + a).T)], D[tuple((cells + b).T)]
            x = (da < 0) != (db < 0)
            t = np.where(x, da / np.where(x, da - db, 1), 0)
            pt = np.array(a, float) + np.eye(3)[ax] * t[:, None]
            acc += pt * x[:, None]; cnt += x
    v = lo + (cells + acc / cnt[:, None]) * h
    faces = []
    for ax in range(3):
        o1, o2 = (ax + 1) % 3, (ax + 2) % 3
        a = s; b = np.roll(s, -1, ax)
        e = np.argwhere(a != b)
        ok = (e[:, ax] < full[ax] - 1) & (e[:, o1] > 0) & (e[:, o2] > 0) & (e[:, o1] < full[o1] - 1) & (e[:, o2] < full[o2] - 1)
        e = e[ok]
        q = []
        for d1, d2 in ((0, 0), (1, 0), (1, 1), (0, 1)):
            c_ = e.copy(); c_[:, o1] -= d1; c_[:, o2] -= d2
            q.append(ident[tuple(c_.T)])
        q = np.stack(q, 1)
        flip = s[tuple(e.T)]
        q = np.where(flip[:, None], q, q[:, ::-1])
        faces += [q[:, [0, 1, 2]], q[:, [0, 2, 3]]]
    f = np.concatenate(faces); f = f[(f >= 0).all(1)]
    v = v.astype(F)
    for _ in range(2): v = (v - gradient(fn, v, h * 0.5) * np.clip(fn(v), -h, h)[:, None] * 0.8).astype(F)
    return v, f.astype(np.uint32)

def shade(fn, v, n):
    """How open to the light each point is: deep folds and eye sockets are darker."""
    a = np.zeros(len(v), F); w = 0.0
    for k, t in enumerate((0.012, 0.03, 0.06, 0.11, 0.19, 0.3)):
        d = np.concatenate([fn((v[i:i + 200_000] + n[i:i + 200_000] * t).astype(F)) for i in range(0, len(v), 200_000)])
        g = 0.82 ** k; a += np.clip(d / t, 0, 1) * g; w += g
    return np.clip(a / w, 0, 1) ** 1.25
