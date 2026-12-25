"""Grundgeraet: aeussere Huelle als Distanzfeld (nur was man sieht, kein Innenleben)."""
import numpy as np
from geo import *
import masse as M

# Seitenansicht (y, z): Fuge matt/glanz, Aussen- und Innenkante des Seitengrats
FUGE = np.array([(-215, 43), (-197, 43.5), (-186, 48), (-172, 56.5), (-150, 65.5), (-128, 71), (-104, 75.5), (-86, 79), (-50, 83), (12, 86), (75, 88), (130, 92), (215, 98)])
KANTE_A = catmull([(-230, 47), (-197, 53), (-182, 60), (-160, 69), (-131, 79.5), (-100, 89.5), (-72, 98.5), (-34, 103.5), (15, 107), (48, 111), (74, 118), (90, 131), (94, 148), (90, 172), (81, 207), (70, 247), (62, 275)], 6)
KANTE_I = catmull([(-230, 50), (-197, 58.5), (-181, 62), (-160, 69.5), (-131, 81.5), (-112, 89.8), (-90, 98.5), (-68, 106), (-38, 110), (0, 113), (38, 116.5), (59, 122), (70, 134), (70, 158), (65, 185), (57, 215), (48, 247), (41, 275)], 6)
# Grundriss je Hoehe: z, halbe Breite vorn, hinten, y vorn, y hinten, Eckradius vorn, hinten
GRUNDRISS = np.array([
    (0, 106, 96, -183, 191, 52, 44), (8, 111, 99, -188, 194.5, 53, 45), (28, 118, 103, -194, 196.3, 52, 45), (48, 123.25, 106, -196.5, 196.5, 53, 45),
    (68, 122, 107.5, -193, 196.5, 54, 46), (88, 120, 108, -190, 196, 54, 47), (108, 118.7, 106.5, -189.6, 195, 52, 47), (125, 117.5, 104.3, -189.5, 193.5, 50, 47),
    (150, 113.5, 100, -189.5, 191, 50, 46), (180, 106.2, 94, -189.7, 187, 50, 45), (210, 97.8, 88, -190, 182, 50, 43), (240, 88.5, 82.5, -190, 175, 50, 42), (262, 82, 79, -190, 167, 50, 42)], float)
HOEHLE = ([120, 134, 172, 209, 247, 270], [119, 119, 119, 117, 113.6, 112.5])
KAPPE_Z, KAPPE_O = 246.4, 262.0


def aussen(x, y, z):
    g = [np.interp(z, GRUNDRISS[:, 0], GRUNDRISS[:, i]) for i in range(1, 7)]; hf, hr, yf, yr, rf, rr = g
    ax = np.abs(x); hw = hf + (hr - hf) * np.clip((y + 110) / (yr + 110), 0, 1); bf = 7 * np.clip(ax / 110, 0, 1.2) ** 2; br = 9 * np.clip(ax / 90, 0, 1.3) ** 2
    v = y < 0; r = np.where(v, rf, rr); qx = ax - hw + r; qy = np.where(v, yf + bf - y, y - yr + br) + r
    return (np.hypot(np.maximum(qx, 0), np.maximum(qy, 0)) + np.minimum(np.maximum(qx, qy), 0) - r) * .97


def glas_z(y): return M.GLAS_Z + M.GLAS_K * (y - M.GLAS_Y)
def deck_z(y): return smin(glas_z(y), M.Z_DECK, 6)


def feld(x, y, z):
    ax = np.abs(x); A = aussen(x, y, z)
    fuss = np.exp(-((ax - 78) / 32) ** 4) * np.maximum(np.exp(-((y + 142) / 36) ** 4), np.exp(-((y - 140) / 36) ** 4))
    d = smax(A, 2.2 + 9.5 * (1 - fuss) - z, 14)
    d = smax(d, z - KAPPE_O + .0016 * np.maximum(y - 100, 0) ** 2, 7)
    tief = np.maximum(-A, 0); breit = np.interp(y, [-196, -150, -60, 40, 90], [15, 15, 19, 21, 19])
    w = np.clip(tief / breit, 0, 1); g = (1 - w) * k2(KANTE_A, y, z) + w * k2(KANTE_I, y, z)
    rr = np.hypot(x, y - M.TOPF_Y); hohl = np.hypot(x, np.maximum(y - M.TOPF_Y, 0)) - np.interp(z, *HOEHLE)
    innen = smax(smax(breit - tief, deck_z(y) - z, 3), hohl, 9)
    d = smax(d, -smin(-g, innen, 5), 6.5)
    d = smax(d, -np.maximum(rr - 113.2, 246.0 - z), .9)                 # Kappe: Bogen fuer die Deckelzunge
    mul = smax(rr - M.R_MULDE, M.Z_BODEN - z, 4); rand = smax(rr - M.R_MULDE - 3.4, M.Z_DECK - 3.4 - z, 1.5)
    tasche = smax(np.maximum(ax - 20.5, np.maximum(-109 - y, y - M.TOPF_Y)), 80 - z, 4)
    d = smax(d, -smin(np.minimum(mul, rand), tasche, 4), 2.6)
    rs = np.hypot(y - M.SCHALTER[0], z - M.SCHALTER[1]); kug = np.where(x > 0, np.sqrt(rs ** 2 + (x - 131.5) ** 2) - 28.5, 60)
    return smax(d, -np.where(x > 0, np.minimum(kug, np.maximum(rs - 10.6, 98 - x)), 60), 1.6)


def bauen(tris):
    import inspect, hashlib, sys
    key = hashlib.sha1((inspect.getsource(sys.modules[__name__]) + open(M.__file__).read()).encode()).hexdigest()
    m = from_sdf(feld, (-127, -201, -1), (127, 201, 266), .95, tris, "gehaeuse", key=key); return teilen(m)


def teilen(m):
    """Exakt an der Fuge und an der Kappenkante nach Material trennen."""
    a = aussen(*m.pos.T); wand = lambda q: (aussen(*q.pos[q.tri].mean(1).T) > -9) | (q.pos[q.tri].mean(1)[:, 2] < 22)
    lo, hi, seg = split_iso(m, m.pos[:, 2] - np.interp(m.pos[:, 1], FUGE[:, 0], FUGE[:, 1])); w = wand(lo)
    matt = pick(lo, w); glanz, kappe, seg2 = split_iso(join(hi, pick(lo, ~w)), join(hi, pick(lo, ~w)).pos[:, 2] - KAPPE_Z)
    ausw = lambda S, t: [s for s in S if aussen(*((s[0] + s[1]) / 2)) > t]
    return dict(matt=matt, glanz=glanz, kappe=kappe, fuge=fuge(ausw(seg, -9)), fuge2=fuge(seg2, .8))
