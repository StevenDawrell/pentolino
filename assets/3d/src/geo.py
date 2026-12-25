"""Geometrie-Werkzeuge: Distanzfelder (Freiform), Drehkoerper, Bahnen, Platten.

Arbeitskoordinaten in mm: X rechts (vom Betrachter), Y nach hinten, Z oben.
Jede Funktion liefert ein Netz als Mesh(pos, nor, uv, tri).
"""
from __future__ import annotations
import hashlib, os
from dataclasses import dataclass, field
import numpy as np

CACHE = os.environ.get("BAU_CACHE", "/tmp/pentolino-3d-cache")


@dataclass
class Mesh:
    pos: np.ndarray
    nor: np.ndarray
    uv: np.ndarray
    tri: np.ndarray
    targets: list = field(default_factory=list)  # Morph-Ziele: [(dpos, dnor)]

    def copy(self):
        return Mesh(self.pos.copy(), self.nor.copy(), self.uv.copy(), self.tri.copy(), [(a.copy(), b.copy()) for a, b in self.targets])

    def move(self, d):
        m = self.copy(); m.pos = m.pos + np.asarray(d, float); return m

    def scale(self, s):
        m = self.copy(); m.pos = m.pos * np.asarray(s, float)
        n = m.nor / np.asarray(s, float); m.nor = n / np.linalg.norm(n, axis=1, keepdims=True); return m

    def rot(self, axis, deg, center=(0, 0, 0)):
        R = rotmat(axis, deg); c = np.asarray(center, float); m = self.copy()
        m.pos = (m.pos - c) @ R.T + c; m.nor = m.nor @ R.T; return m

    def mirror_x(self):
        m = self.copy(); m.pos[:, 0] *= -1; m.nor[:, 0] *= -1; m.tri = m.tri[:, ::-1].copy(); return m

    def flip(self):
        m = self.copy(); m.nor = -m.nor; m.tri = m.tri[:, ::-1].copy(); return m


def rotmat(axis, deg):
    a = {"x": (1, 0, 0), "y": (0, 1, 0), "z": (0, 0, 1)}.get(axis, axis)
    a = np.asarray(a, float); a = a / np.linalg.norm(a); t = np.radians(deg)
    K = np.array([[0, -a[2], a[1]], [a[2], 0, -a[0]], [-a[1], a[0], 0]])
    return np.eye(3) + np.sin(t) * K + (1 - np.cos(t)) * K @ K


def join(*ms):
    ms = [m for m in ms if m is not None and len(m.tri)]
    off = np.cumsum([0] + [len(m.pos) for m in ms[:-1]])
    return Mesh(np.vstack([m.pos for m in ms]), np.vstack([m.nor for m in ms]), np.vstack([m.uv for m in ms]),
                np.vstack([m.tri + o for m, o in zip(ms, off)]))


def split_normals(pos, tri, uv=None, angle=32):
    """Normalen aus Flaechen, an Kanten ueber `angle` Grad hart getrennt."""
    pos = np.asarray(pos, float); tri = np.asarray(tri, int)
    uv = np.zeros((len(pos), 2)) if uv is None else np.asarray(uv, float)
    key = np.unique(np.round(pos, 4), axis=0, return_inverse=True)[1].reshape(-1)
    a, b, c = (pos[tri[:, i]] for i in range(3))
    fn = np.cross(b - a, c - a); ar = np.linalg.norm(fn, axis=1); ok = ar > 1e-9
    tri, fn, ar = tri[ok], fn[ok], ar[ok]; fu = fn / ar[:, None]
    P = pos[tri]
    ang = np.empty((len(tri), 3))
    for i in range(3):
        u = P[:, (i + 1) % 3] - P[:, i]; v = P[:, (i + 2) % 3] - P[:, i]
        ang[:, i] = np.arccos(np.clip((u * v).sum(1) / (np.linalg.norm(u, axis=1) * np.linalg.norm(v, axis=1) + 1e-12), -1, 1))
    by = {}
    for f, t in enumerate(tri):
        for i in range(3): by.setdefault(key[t[i]], []).append((f, i))
    cos = np.cos(np.radians(angle)); out = {}; VP, VN, VU, T = [], [], [], np.empty_like(tri)
    for k, fl in by.items():
        fs = np.array([f for f, _ in fl]); w = np.array([ang[f, i] for f, i in fl]) * np.minimum(ar[fs], 1e9)
        S = fu[fs] @ fu[fs].T > cos
        for j, (f, i) in enumerate(fl):
            n = (fu[fs] * (w * S[j])[:, None]).sum(0); n = n / (np.linalg.norm(n) + 1e-12)
            vi = tri[f, i]; h = (k, *np.round(n, 3), *np.round(uv[vi], 5))
            if h not in out:
                out[h] = len(VP); VP.append(pos[vi]); VN.append(n); VU.append(uv[vi])
            T[f, i] = out[h]
    return Mesh(np.array(VP), np.array(VN), np.array(VU), T)


def grid(P, closed_u=False, closed_v=False, uv=None, angle=32, flip=False):
    """P[nu, nv, 3] -> Netz. u = umlaufend, v = laengs."""
    P = np.asarray(P, float)
    if closed_u: P = np.concatenate([P, P[:1]], 0)
    if closed_v: P = np.concatenate([P, P[:, :1]], 1)
    nu, nv = P.shape[:2]
    if uv is None:
        u, v = np.meshgrid(np.linspace(0, 1, nu), np.linspace(0, 1, nv), indexing="ij"); uv = np.stack([u, v], -1)
    i = np.arange(nu * nv).reshape(nu, nv)
    a, b, c, d = i[:-1, :-1].ravel(), i[1:, :-1].ravel(), i[1:, 1:].ravel(), i[:-1, 1:].ravel()
    t = np.r_[np.c_[a, b, c], np.c_[a, c, d]]
    if flip: t = t[:, ::-1]
    return split_normals(P.reshape(-1, 3), t, np.asarray(uv).reshape(-1, 2), angle)


def lathe(prof, n=64, angle=32, a0=0, a1=360, uvscale=(1, 1)):
    """Drehkoerper um Z. prof = [(r, z), ...] aussen von unten nach oben -> Normalen nach aussen."""
    prof = np.asarray(prof, float); full = abs(a1 - a0) >= 360
    t = np.radians(np.linspace(a0, a1, n + 1))
    P = np.stack([np.outer(np.cos(t), prof[:, 0]), np.outer(np.sin(t), prof[:, 0]), np.tile(prof[:, 1], (n + 1, 1))], -1)
    L = np.r_[0, np.cumsum(np.linalg.norm(np.diff(prof, axis=0), axis=1))]
    u, v = np.meshgrid(np.linspace(0, uvscale[0], n + 1), L / max(L[-1], 1e-6) * uvscale[1], indexing="ij")
    return grid(P, uv=np.stack([u, v], -1), angle=angle)


def fillet(poly, r, n=4, closed=False):
    """Polygonzug mit Verrundung r (Skalar oder je Punkt)."""
    P = np.asarray(poly, float); m = len(P); r = np.broadcast_to(r, (m,)); out = []
    for i in range(m):
        if not closed and i in (0, m - 1): out.append(P[i]); continue
        a, b, c = P[i - 1], P[i], P[(i + 1) % m]; u = a - b; v = c - b; lu, lv = np.linalg.norm(u), np.linalg.norm(v)
        u, v = u / lu, v / lv; co = np.clip(u @ v, -1, 1); th = np.arccos(co)
        if r[i] <= 0 or th > np.pi - .02: out.append(b); continue
        d = min(r[i] / np.tan(th / 2), lu * .49, lv * .49); p0, p1 = b + u * d, b + v * d
        for s in np.linspace(0, 1, n + 1): out.append((1 - s) ** 2 * p0 + 2 * s * (1 - s) * b + s * s * p1)
    return np.array(out)


def catmull(P, n=8, closed=False):
    P = np.asarray(P, float); m = len(P); out = []
    idx = range(m if closed else m - 1)
    for i in idx:
        g = lambda k: P[k % m] if closed else P[min(max(k, 0), m - 1)]
        p0, p1, p2, p3 = g(i - 1), g(i), g(i + 1), g(i + 2)
        for s in np.linspace(0, 1, n, endpoint=False):
            out.append(.5 * ((2 * p1) + (-p0 + p2) * s + (2 * p0 - 5 * p1 + 4 * p2 - p3) * s ** 2 + (-p0 + 3 * p1 - 3 * p2 + p3) * s ** 3))
    if not closed: out.append(P[-1])
    return np.array(out)


def sweep(path, sec, up=(0, 0, 1), cap=True, angle=32, scales=None, closed=False):
    """Querschnitt sec[(a,b)] entlang path; a = seitlich, b = 'oben'."""
    path = np.asarray(path, float); sec = np.asarray(sec, float); n = len(path); up = np.asarray(up, float)
    T = np.gradient(path, axis=0) if not closed else np.roll(path, -1, 0) - np.roll(path, 1, 0)
    T /= np.linalg.norm(T, axis=1, keepdims=True); rows = []
    side0 = None
    for i in range(n):
        s = np.cross(T[i], up)
        if np.linalg.norm(s) < 1e-3: s = side0 if side0 is not None else np.array([1., 0, 0])
        s = s - T[i] * (s @ T[i]); s /= np.linalg.norm(s)
        if side0 is not None and s @ side0 < 0 and up is None: s = -s
        side0 = s; b = np.cross(s, T[i]); k = 1 if scales is None else scales[i]
        k = np.broadcast_to(k, (2,))
        rows.append(path[i] + np.outer(sec[:, 0] * k[0], s) + np.outer(sec[:, 1] * k[1], b))
    P = np.stack(rows, 1)  # [nsec, n, 3]
    m = grid(P, closed_u=True, closed_v=closed, angle=angle)
    area = 0.5 * np.sum(sec[:, 0] * np.roll(sec[:, 1], -1) - np.roll(sec[:, 0], -1) * sec[:, 1])
    if area < 0: m = m.flip()
    if cap and not closed:
        for ring, t in ((P[:, 0], -T[0]), (P[:, -1], T[-1])):
            m = join(m, disc(ring, t))
    return m


def disc(ring, nor):
    ring = np.asarray(ring, float); nor = np.asarray(nor, float) / np.linalg.norm(nor); c = ring.mean(0); n = len(ring)
    pos = np.vstack([ring, c]); tri = np.array([(i, (i + 1) % n, n) for i in range(n)])
    f = np.cross(pos[tri[:, 1]] - pos[tri[:, 0]], pos[tri[:, 2]] - pos[tri[:, 0]]).sum(0)
    if f @ nor < 0: tri = tri[:, ::-1]
    return Mesh(pos, np.tile(nor, (n + 1, 1)), np.zeros((n + 1, 2)), tri)


def circle(r, n=12, ry=None): t = np.linspace(0, 2 * np.pi, n, endpoint=False); return np.c_[r * np.cos(t), (ry or r) * np.sin(t)]


def triangulate(outer, holes=()):
    """Ebenes Polygon mit Loechern -> (punkte2d, dreiecke), Umlauf gegen Uhrzeigersinn."""
    import shapely, shapely.geometry as sg
    from shapely import constrained_delaunay_triangles
    pg = sg.Polygon(outer, holes); G = constrained_delaunay_triangles(pg); pts, idx, tri = [], {}, []
    for t in G.geoms:
        q = np.array(t.exterior.coords)[:3]
        if np.cross(np.r_[q[1] - q[0], 0], np.r_[q[2] - q[0], 0])[2] < 0: q = q[::-1]
        row = []
        for p in q:
            k = (round(p[0], 5), round(p[1], 5))
            if k not in idx: idx[k] = len(pts); pts.append(k)
            row.append(idx[k])
        tri.append(row)
    return np.array(pts, float), np.array(tri, int)


def plate(outer, holes=(), z0=0., z1=1., bevel=0., angle=32, warp=None):
    """Platte (extrudiertes Polygon) mit optionaler Fase oben/unten. warp(pos)->pos."""
    import shapely.geometry as sg
    outer = np.asarray(outer, float)
    def ring_ccw(r, ccw=True):
        r = np.asarray(r, float); s = np.sum(r[:, 0] * np.roll(r[:, 1], -1) - np.roll(r[:, 0], -1) * r[:, 1]); return r if (s > 0) == ccw else r[::-1]
    def inset(r, d, hole):
        r = ring_ccw(r, not hole); a = np.roll(r, 1, 0); c = np.roll(r, -1, 0)
        e0 = r - a; e1 = c - r; e0 /= np.linalg.norm(e0, axis=1, keepdims=True) + 1e-9; e1 /= np.linalg.norm(e1, axis=1, keepdims=True) + 1e-9
        n0 = np.c_[-e0[:, 1], e0[:, 0]]; n1 = np.c_[-e1[:, 1], e1[:, 0]]; m = n0 + n1; m /= (m * n0).sum(1, keepdims=True).clip(.35) ; return r + m * d
    O = ring_ccw(outer); H = [ring_ccw(h, False) for h in holes]; pos, tri, off = [], [], 0
    Oi = inset(O, bevel, False) if bevel else O; Hi = [inset(h, bevel, True) if bevel else h for h in H]
    p2, t2 = triangulate(Oi, Hi)
    for z, fl in ((z1, False), (z0, True)):
        pos.append(np.c_[p2, np.full(len(p2), z)]); tri.append((t2[:, ::-1] if fl else t2) + off); off += len(p2)
    lev = [(0, z0)] + ([(bevel, z0 + bevel), (bevel, z1 - bevel)] if bevel else []) + [(0, z1)]
    for r, ri in [(O, Oi)] + list(zip(H, Hi)):
        n = len(r); rows = [np.c_[(ri if d == 0 else r), np.full(n, z)] for d, z in lev]
        for a, b in zip(rows[:-1], rows[1:]):
            pos += [a, b]; i = np.arange(n); j = (i + 1) % n
            tri.append(np.r_[np.c_[i, j, j + n], np.c_[i, j + n, i + n]] + off); off += 2 * n
    P = np.vstack(pos)
    if warp is not None: P = warp(P)
    return split_normals(P, np.vstack(tri), np.vstack(pos)[:, :2] / 100., angle)


# ---------- Distanzfelder ----------
def smin(a, b, k): h = np.clip(.5 + .5 * (b - a) / k, 0, 1); return b + (a - b) * h - k * h * (1 - h)
def smax(a, b, k): return -smin(-a, -b, k)
def sd_rbox2(x, y, hx, hy, r): qx = np.abs(x) - hx + r; qy = np.abs(y) - hy + r; return np.hypot(np.maximum(qx, 0), np.maximum(qy, 0)) + np.minimum(np.maximum(qx, qy), 0) - r
def sd_rbox3(x, y, z, hx, hy, hz, r):
    q = [np.abs(v) - h + r for v, h in ((x, hx), (y, hy), (z, hz))]
    return np.sqrt(sum(np.maximum(v, 0) ** 2 for v in q)) + np.minimum(np.maximum(np.maximum(q[0], q[1]), q[2]), 0) - r
def round_ext(d2, a, h, r): qx = d2 + r; qz = np.abs(a) - h + r; return np.hypot(np.maximum(qx, 0), np.maximum(qz, 0)) + np.minimum(np.maximum(qx, qz), 0) - r


def poly_sdf(poly, u, v):
    """Vorzeichenbehafteter Abstand zu geschlossenem Polygon auf Gitter u x v."""
    P = np.asarray(poly, float); U, V = np.meshgrid(u, v, indexing="ij"); d = np.full(U.shape, 1e18); ins = np.zeros(U.shape, bool)
    for a, b in zip(P, np.roll(P, -1, 0)):
        e = b - a; w0, w1 = U - a[0], V - a[1]; t = np.clip((w0 * e[0] + w1 * e[1]) / (e @ e + 1e-12), 0, 1)
        d = np.minimum(d, (w0 - e[0] * t) ** 2 + (w1 - e[1] * t) ** 2)
        c = (a[1] <= V) != (b[1] <= V)
        if abs(e[1]) > 1e-12: ins ^= c & (U < a[0] + (V - a[1]) * e[0] / e[1])
    return np.where(ins, -1, 1) * np.sqrt(d)


def curve_sdf(curve, u, v, far=400):
    """Abstand zu offener Kurve; positiv auf der linken Seite in Laufrichtung."""
    P = np.asarray(curve, float); a = P[0] - (P[1] - P[0]) / np.linalg.norm(P[1] - P[0]) * far; b = P[-1] + (P[-1] - P[-2]) / np.linalg.norm(P[-1] - P[-2]) * far
    P = np.vstack([a, P, b]); U, V = np.meshgrid(u, v, indexing="ij"); d = np.full(U.shape, 1e18); s = np.zeros(U.shape)
    for p, q in zip(P[:-1], P[1:]):
        e = q - p; w0, w1 = U - p[0], V - p[1]; t = np.clip((w0 * e[0] + w1 * e[1]) / (e @ e), 0, 1)
        r0, r1 = w0 - e[0] * t, w1 - e[1] * t; dd = r0 ** 2 + r1 ** 2; m = dd < d - 1e-9
        d = np.where(m, dd, d); s = np.where(m, np.sign(e[0] * w1 - e[1] * w0), s)
    return np.where(s >= 0, 1, -1) * np.sqrt(d)


def k2(curve, y, z, closed=False):
    """Abstand zu Kurve/Polygon in der y-z-Ebene; Gitter oder Punktliste."""
    f = poly_sdf if closed else curve_sdf
    if y.ndim == 3: return f(curve, y.ravel(), z.ravel())[None].astype(np.float32)
    return _pts(curve, y, z, closed)


def _pts(curve, U, V, closed, far=400):
    P = np.asarray(curve, float)
    if closed: A, B = P, np.roll(P, -1, 0)
    else:
        a = P[0] - (P[1] - P[0]) / np.linalg.norm(P[1] - P[0]) * far; b = P[-1] + (P[-1] - P[-2]) / np.linalg.norm(P[-1] - P[-2]) * far
        Q = np.vstack([a, P, b]); A, B = Q[:-1], Q[1:]
    U = np.asarray(U, float); V = np.asarray(V, float); d = np.full(U.shape, 1e18); s = np.zeros(U.shape); ins = np.zeros(U.shape, bool)
    for p, q in zip(A, B):
        e = q - p; w0, w1 = U - p[0], V - p[1]; t = np.clip((w0 * e[0] + w1 * e[1]) / (e @ e + 1e-12), 0, 1); dd = (w0 - e[0] * t) ** 2 + (w1 - e[1] * t) ** 2
        m = dd < d - 1e-9; d = np.where(m, dd, d)
        if closed:
            if abs(e[1]) > 1e-12: ins ^= ((p[1] <= V) != (q[1] <= V)) & (U < p[0] + (V - p[1]) * e[0] / e[1])
        else: s = np.where(m, np.sign(e[0] * w1 - e[1] * w0), s)
    return np.where(ins, -1, 1) * np.sqrt(d) if closed else np.where(s >= 0, 1, -1) * np.sqrt(d)


def from_sdf(fn, lo, hi, h, tris, name="", half=False, project=2, key=""):
    """Isoflaeche fn(X,Y,Z)=0 -> dezimiertes Netz mit Normalen aus dem Feldgradienten.
    half=True: nur x>=0 rechnen und spiegeln. Ergebnis wird zwischengespeichert."""
    import inspect
    tag = hashlib.sha1(f"{name}{lo}{hi}{h}{tris}{half}{key}{inspect.getsource(fn)}{inspect.getsource(from_sdf)}{inspect.getsource(simplify)}{simplify.__defaults__}{inspect.getsource(weighted)}".encode()).hexdigest()[:14]
    os.makedirs(CACHE, exist_ok=True); f = f"{CACHE}/{name}-{tag}.npz"
    if os.path.exists(f): z = np.load(f); return Mesh(z["p"], z["n"], z["u"], z["t"])
    from skimage.measure import marching_cubes
    lo = np.array(lo, float); hi = np.array(hi, float)
    if half: lo[0] = -2 * h
    ax = [np.arange(lo[i], hi[i] + h, h) for i in range(3)]
    X, Y, Z = (ax[0][:, None, None].astype(np.float32), ax[1][None, :, None].astype(np.float32), ax[2][None, None, :].astype(np.float32))
    F = np.broadcast_to(fn(X, Y, Z), [len(a) for a in ax]).astype(np.float32).copy()
    v, t, _, _ = marching_cubes(F, 0.0); t = t[:, ::-1]
    v = v * h + lo
    if half:  # Schnitt bei x=0, spaeter spiegeln
        import trimesh
        mk = trimesh.Trimesh(v, t, process=False); mk = trimesh.intersections.slice_mesh_plane(mk, [1, 0, 0], [0, 0, 0]); v, t = np.asarray(mk.vertices), np.asarray(mk.faces)
        v = np.array(v); v[np.abs(v[:, 0]) < 1e-4, 0] = 0; _, i, inv = np.unique(np.round(v, 5), axis=0, return_index=True, return_inverse=True); v = v[i]; t = inv.reshape(-1)[t]
        t = t[(t[:, 0] != t[:, 1]) & (t[:, 1] != t[:, 2]) & (t[:, 0] != t[:, 2])]
    n0 = len(t); goal = tris // 2 if half else tris; v = v.astype(float)
    seam = np.abs(v[:, 0]) < 1e-3 if half else np.zeros(len(v), bool)
    ev = lambda p: np.asarray(fn(p[:, 0], p[:, 1], p[:, 2]), float)
    def grad(p, e=.22): return np.stack([ev(p + d) - ev(p - d) for d in np.eye(3) * e], 1) / (2 * e)
    for _ in range(project):  # Punkte zurueck auf die exakte Flaeche
        g = grad(v); st = -g * (ev(v) / np.maximum((g ** 2).sum(1), .3))[:, None]
        l = np.linalg.norm(st, axis=1, keepdims=True); v = v + st * np.minimum(1, .8 * h / np.maximum(l, 1e-9)); v[seam, 0] = 0
    n = grad(v); n[seam, 0] = 0; n /= np.linalg.norm(n, axis=1, keepdims=True) + 1e-9
    if n0 > goal: v, n, t = simplify(v, n, t, goal)
    n = weighted(v, n, t); n[np.abs(v[:, 0]) < 1e-3, 0] *= 0 if half else 1; n /= np.linalg.norm(n, axis=1, keepdims=True) + 1e-9
    if half:
        k = len(v); v = np.vstack([v, v * [-1, 1, 1]]); n = np.vstack([n, n * [-1, 1, 1]]); t = np.vstack([t, t[:, ::-1] + k])
    # Umlaufsinn pruefen
    fnv = np.cross(v[t[:, 1]] - v[t[:, 0]], v[t[:, 2]] - v[t[:, 0]]); sgn = (fnv * n[t].mean(1)).sum()
    if sgn < 0: t = t[:, ::-1]
    m = Mesh(v, n, v[:, :2] / 100., t.astype(int)); m = sharpen(m)
    np.savez_compressed(f, p=m.pos, n=m.nor, u=m.uv, t=m.tri); print(f"  sdf {name}: {n0} -> {len(m.tri)} Dreiecke", flush=True); return m


def sharpen(m, angle=50):
    """Wo Feldnormale und Flaechennormale stark abweichen (scharfe Kante), Punkt aufteilen."""
    p = m.pos; t = m.tri; fn = np.cross(p[t[:, 1]] - p[t[:, 0]], p[t[:, 2]] - p[t[:, 0]]); a = np.linalg.norm(fn, axis=1); ok = a > 1e-7
    t = t[ok]; fn = fn[ok] / a[ok, None]; c = np.cos(np.radians(angle)); T = t.copy(); P, N, U = [p], [m.nor], [m.uv]; k = len(p); mp = {}
    bad = (m.nor[t] * fn[:, None]).sum(-1) < c
    for f, i in zip(*np.nonzero(bad)):
        h = (t[f, i], *np.round(fn[f] * 3).astype(int))
        if h not in mp: mp[h] = [k + len(mp), np.zeros(3), t[f, i]]
        mp[h][1] += fn[f]; T[f, i] = mp[h][0]
    if mp:
        e = list(mp.values()); P.append(p[[x[2] for x in e]]); N.append(np.array([x[1] / (np.linalg.norm(x[1]) + 1e-9) for x in e])); U.append(m.uv[[x[2] for x in e]])
    return Mesh(np.vstack(P), np.vstack(N), np.vstack(U), T)


def pick(m, mask):
    """Teilnetz aus Dreiecksmaske."""
    t = m.tri[mask]; u, inv = np.unique(t, return_inverse=True); return Mesh(m.pos[u], m.nor[u], m.uv[u], inv.reshape(-1, 3))


def boxuv(m, s=26.):
    """Wuerfelprojektion fuer feine Oberflaechenstruktur (s = mm pro Kachel)."""
    n = np.abs(m.nor); a = n.argmax(1); p = m.pos; uv = np.where((a == 0)[:, None], p[:, [1, 2]], np.where((a == 1)[:, None], p[:, [0, 2]], p[:, [0, 1]])) / s
    m = m.copy(); m.uv = uv; return m


def simplify(v, n, t, goal, weight=float(os.environ.get("BAU_W", ".6")), flags=os.environ.get("BAU_FL", "")):
    """Vereinfachen mit meshoptimizer; Normalenfehler zaehlt mit, damit Rundungen sauber spiegeln."""
    import subprocess, tempfile
    d = tempfile.mkdtemp(dir=CACHE); a, b = d + "/a.bin", d + "/b.bin"; L = np.ptp(v, axis=0).max()
    with open(a, "wb") as f:
        f.write(np.array([len(v), t.size], np.uint32).tobytes() + v.astype(np.float32).tobytes() + n.astype(np.float32).tobytes() + t.astype(np.uint32).tobytes())
    r = subprocess.run(["node", os.path.join(os.path.dirname(os.path.abspath(__file__)), "simplify.mjs"), a, b, str(goal), str(weight), flags], capture_output=True, text=True)
    if r.returncode: raise RuntimeError(r.stderr)
    t = np.fromfile(b, np.uint32).reshape(-1, 3); u, inv = np.unique(t, return_inverse=True)
    for q in (a, b): os.remove(q)
    os.rmdir(d); return v[u], n[u], inv.reshape(-1, 3)


def weighted(v, n, t):
    """Flaechengewichtete Normalen: grosse Flaechen bleiben eben, der Verlauf liegt in den Rundungen."""
    f = np.cross(v[t[:, 1]] - v[t[:, 0]], v[t[:, 2]] - v[t[:, 0]]); f *= np.sign((f * n[t].mean(1)).sum()) or 1; ar = np.linalg.norm(f, axis=1, keepdims=True)
    q = np.divide(f, ar, out=np.zeros_like(f), where=ar > 1e-9); out = np.zeros_like(v)
    for i in range(3): np.add.at(out, t[:, i], q * np.minimum(ar, 60) ** 1.0)
    l = np.linalg.norm(out, axis=1, keepdims=True); out = np.where(l > 1e-9, out / np.maximum(l, 1e-9), n); ok = (out * n).sum(1, keepdims=True) > .5; return np.where(ok, out, n)


def split_iso(m, s):
    """Netz exakt entlang s=0 (Wert je Punkt) teilen -> (s<0, s>0, Schnittstrecken)."""
    s = np.where(np.abs(s) < 1e-6, 1e-6, s); pos, nor, uv = [m.pos], [m.nor], [m.uv]; k = len(m.pos); mp = {}; lo, hi, seg = [], [], []; ex = []
    S = s[m.tri] > 0; c = S.sum(1); lo += m.tri[c == 0].tolist(); hi += m.tri[c == 3].tolist()
    def cut(a, b):
        h = (min(a, b), max(a, b))
        if h not in mp:
            t = s[a] / (s[a] - s[b]); mp[h] = k + len(ex); n = m.nor[a] * (1 - t) + m.nor[b] * t
            ex.append((m.pos[a] * (1 - t) + m.pos[b] * t, n / (np.linalg.norm(n) + 1e-9), m.uv[a] * (1 - t) + m.uv[b] * t))
        return mp[h]
    for t, f, q in zip(m.tri[(c == 1) | (c == 2)], S[(c == 1) | (c == 2)], c[(c == 1) | (c == 2)]):
        i = int(np.argmax(f if q == 1 else ~f)); a, b, d = t[i], t[(i + 1) % 3], t[(i + 2) % 3]; p, r = cut(a, b), cut(a, d); one, two = (hi, lo) if q == 1 else (lo, hi)
        one.append([a, p, r]); two += [[p, b, d], [p, d, r]]; seg.append((p, r))
    if ex: pos.append(np.array([e[0] for e in ex])); nor.append(np.array([e[1] for e in ex])); uv.append(np.array([e[2] for e in ex]))
    P, N, U = np.vstack(pos), np.vstack(nor), np.vstack(uv); full = lambda t: pick(Mesh(P, N, U, np.array(t, int).reshape(-1, 3)), slice(None))
    return full(lo), full(hi), [(P[a], P[b], N[a], N[b]) for a, b in seg]


def fuge(seg, breite=.9, hoch=.12):
    """Schmaler dunkler Streifen auf den Schnittstrecken (sichtbare Trennfuge)."""
    pos, nor, tri = [], [], []
    for a, b, na, nb in seg:
        t = b - a; l = np.linalg.norm(t)
        if l < 1e-4: continue
        t /= l; k = len(pos)
        for p, n in ((a, na), (b, nb)):
            w = np.cross(t, n); w /= np.linalg.norm(w) + 1e-9; pos += [p - w * breite / 2 + n * hoch, p + w * breite / 2 + n * hoch]; nor += [n, n]
        q = [(k, k + 2, k + 3), (k, k + 3, k + 1)]; f = np.cross(pos[q[0][1]] - pos[k], pos[q[0][2]] - pos[k])
        tri += q if f @ na > 0 else [x[::-1] for x in q]
    P = np.array(pos); return weld(Mesh(P, np.array(nor), np.zeros((len(P), 2)), np.array(tri)))


def weld(m, d=2):
    k, i, inv = np.unique(np.round(np.c_[m.pos, m.nor], d), axis=0, return_index=True, return_inverse=True); t = inv.reshape(-1)[m.tri]
    t = t[(t[:, 0] != t[:, 1]) & (t[:, 1] != t[:, 2]) & (t[:, 0] != t[:, 2])]; return Mesh(m.pos[i], m.nor[i], m.uv[i], t)
