"""Alle Teile ausser dem Gehaeuse. Jede Funktion liefert {knoten: [(Netz, Material), ...]} in Einbaulage (mm)."""
import inspect, sys, hashlib
import numpy as np
from geo import *
import masse as M
from gehaeuse import glas_z, aussen, HOEHLE

LITE = False
Y0 = M.TOPF_Y
N = lambda a, b: b if LITE else a          # Aufloesung Standard / Lite
SRC = lambda: open(M.__file__).read()
AX = lambda m: m.move((0, Y0, 0))          # Topfachse


# ---------- Topf ----------
def r_topf(z):
    return np.interp(z, [106, 107.5, 117, 132, 160, 188, 202, 230, 240, 244], [70.4, 70.7, 73.0, 75.4, 79.2, 82.3, 83.5, 84.7, 85.2, 86.2])


def r_innen(z): return r_topf(z) - M.WAND


def sicke(th, z):
    """Nach innen gepraegte Rippe: oben breit, unten spitz."""
    zu, zo = M.SICKE_Z; t = np.clip((z - zu) / (zo - zu), 0, 1); halb = 1.6 + 6.4 * t ** .8; tief = 1.4 + 3.8 * t ** .6
    ende = np.clip((z - zu + 5) / 9, 0, 1) * np.clip((zo + 7 - z) / 13, 0, 1); ende = ende * ende * (3 - 2 * ende); out = 0
    for a in M.SICKEN:
        d = np.abs((np.degrees(th) - a + 180) % 360 - 180) * np.pi / 180 * r_topf(z)
        q = np.clip(1 - np.maximum(d - halb * .35, 0) / (halb * .8), 0, 1); out = out + tief * ende * q * q * (3 - 2 * q)
    return out


def _winkel():
    d = np.array([0, 1.6, 3, 4.4, 5.8, 7.2, 9] if not LITE else [0, 3.4, 7.6]); a = []
    for s in M.SICKEN: a += list(s + d) + list(s - d[1:])
    for s in (0, 90, 180, 270): a += list(s + np.linspace(-29, 29, N(13, 4)))
    return np.radians(np.array(sorted({round(v % 360, 3) for v in a})))


def topf():
    th = _winkel(); zu, zo = M.SICKE_Z
    z = np.array([107.5, 120, 134, 143, 147, 152, 160, 172, 186, 200, 207, 211, 214.5, 218, 221.5, 225, 231, 241] if not LITE else [107.5, 144, 152, 190, 214, 222, 241])
    nase = lambda t: sum(h * np.exp(-((((np.degrees(t) - a + 180) % 360) - 180) / b) ** 4) for a, b, h in ((90, 14, 5), (0, 10, 2), (180, 10, 2)))
    def wand(off):
        rows = [np.stack([(r_topf(q) + off - sicke(th, q)) * np.cos(th), (r_topf(q) + off - sicke(th, q)) * np.sin(th), np.full(len(th), q)], -1) for q in z]
        return rows
    aus = wand(0)
    for r, q in ((86.5, 244.5), (89.0, 247.2), (91.6, 248.6)): rr = r + nase(th) * (r - 84) / 9; aus.append(np.stack([rr * np.cos(th), rr * np.sin(th), np.full(len(th), q)], -1))
    bord = N([(92.9, 249.2), (93.2, 250.0), (92.7, 250.7), (91.3, 250.5), (88.6, 249.2), (86.0, 246.9), (84.4, 243.8)], [(93.2, 249.8), (91.6, 250.6), (87.4, 248.4), (84.4, 243.8)])
    lip = [np.stack([(r + nase(th) * np.clip((r - 84) / 9, 0, 1)) * np.cos(th), (r + nase(th) * np.clip((r - 84) / 9, 0, 1)) * np.sin(th), np.full(len(th), q)], -1) for r, q in bord]
    inn = wand(-M.WAND)[::-1]
    unten = [np.stack([r * np.cos(th), r * np.sin(th), np.full(len(th), q)], -1) for r, q in ((68.4, 105.2), (64.5, 103.8), (40, 103.2), (21, 103.0), (19.6, 101.0), (19.6, 97.5))]
    P = np.stack(aus + lip + inn + unten, 1); nv = P.shape[1]; L = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P[0], axis=0), axis=1))]
    ths = np.r_[th, th[0] + 2 * np.pi]; u, v = np.meshgrid(ths / (2 * np.pi) * 3, L / 120, indexing="ij")
    stahl = grid(P, closed_u=True, uv=np.stack([u, v], -1), angle=40)
    # Kunststofffuss mit offener Unterseite, damit Hebel und Kupplung sichtbar bleiben
    fuss = lathe(fillet([(56.5, 79.5), (57.5, 72), (61.2, 72), (65.5, 78.5), (69.2, 90), (71.2, 107.5), (69.5, 108.4)], [0, 1, 2.5, 4, 9, .6, 0], N(4, 1)), N(72, 36))
    platte = lathe([(21.5, 101), (21.5, 80.5), (22.5, 79.5), (56.5, 79.5)], N(48, 28))
    if platte.nor[np.abs(platte.pos[:, 2] - 79.5) < .1, 2].mean() > 0: platte = platte.flip()
    nullen = []
    for a in (-62, -48, -34, -20):  # Kontaktstifte neben dem Griff
        nullen.append(lathe(fillet([(3.0, 79.6), (3.0, 76.2), (0, 76.2)][::-1], [0, .6, 0], 2), N(12, 8)).move((46 * np.cos(np.radians(a)), 46 * np.sin(np.radians(a)), 0)))
    griff = griffnetz()
    n = {"mixbehaelter": [(AX(stahl), "edelstahl"), (AX(join(fuss, platte)), "kunststoff_matt"), (griff, "griff"), (AX(join(*nullen)), "stahl_hell")]}
    n["mixbehaelter"].append((AX(symbolflaeche("schloss_zu", 8, (-39, 22)).rot("x", 180, (0, 0, 0)).move((0, 0, 79.35))), "beschriftung"))
    n["mixbehaelter"].append((AX(symbolflaeche("schloss_auf", 8, (-29, 35)).rot("x", 180, (0, 0, 0)).move((0, 0, 79.35))), "beschriftung"))
    n["mixbehaelter"].append((AX(markierungen()), "beschriftung_dunkel"))
    n["entriegelungshebel"] = [(AX(hebel()), "hebel")]
    return n


GRIFF_AUSSEN = catmull([(-95, 244), (-111.5, 243.2), (-121, 249), (-130, 255.5), (-140, 255.6), (-150.5, 249), (-160, 236), (-165.6, 217), (-167, 192), (-166.6, 160), (-162.5, 142), (-150, 130), (-131, 121.5), (-114.5, 114), (-106.5, 106), (-104, 98), (-103.2, 88), (-97, 85.5), (-84, 85.5), (-79, 90), (-78, 110), (-76, 150), (-80, 200), (-88, 240)], 5, True)
GRIFF_LOCH = catmull([(-143.5, 200), (-141, 213), (-133, 221), (-123, 218.5), (-117, 205), (-111, 162), (-107.5, 143), (-109, 131.5), (-118, 128.8), (-132, 134), (-142, 145), (-144, 162)], 5, True)


def griff_feld(x, y, z):
    d2 = np.maximum(k2(GRIFF_AUSSEN, y, z, True), -k2(GRIFF_LOCH, y, z, True)); hb = np.interp(y, [-125, -112, -100], [17.0, 17.6, 17.2]) + np.interp(z, [84, 112, 125], [1.2, 1, 0])
    d = round_ext(d2, x, hb, np.interp(z, [100, 125], [5.0, 10.5]))
    rr = np.hypot(x, y - Y0); wand = np.where(z > 107.5, r_topf(z) + .15, 70.9 - (107.5 - z) * .2)
    return smax(d, wand - rr, .8)


def griffnetz(): return from_sdf(griff_feld, (-20, -170, 83), (20, -78, 259), .9, N(7000, 1350), "griff", half=True, key=SRC() + str(GRIFF_AUSSEN.sum() + GRIFF_LOCH.sum()))


def hebel():
    ring = lathe(fillet([(17.4, 79.0), (17.4, 76.2), (24.6, 76.2), (24.6, 79.0)], [0, .6, .6, 0], 2), N(28, 18))
    arm = plate(fillet([(-24, 3.6), (-46, 4.6), (-49, 0), (-46, -4.6), (-24, -3.6), (-22, 0)], [0, 1.5, 3, 1.5, 0, 0], 3, True), z0=74.6, z1=78.6, bevel=.6)
    return join(ring, arm).rot("z", -30)


def markierungen():
    """Fuellstandsmarken innen: MAX 1,5 l und 1,0 l (eigene, schlichte Marken)."""
    out = []
    for liter, name, w in ((1.5, "marke_max", 38), (1.0, "marke_1l", 38)):
        z = hoehe(liter); u0, v0, u1, v1 = ATLAS[name]; h = w * (v1 - v0) / (u1 - u0) * ATLAS_ASPEKT; n = 7; ps, us = [], []
        for i in range(n):
            t = i / (n - 1); a = np.radians(158 - (t - .5) * np.degrees(w / 78))
            for j in (0, 1):
                zz = z + (j - .5) * h; r = r_innen(zz) - N(.25, 1.1); ps.append((r * np.cos(a), r * np.sin(a), zz)); us.append((u0 + (u1 - u0) * t, v0 + (v1 - v0) * (1 - j)))
        P = np.array(ps).reshape(n, 2, 3); out.append(grid(P, uv=np.array(us).reshape(n, 2, 2)).flip())
    m = join(*out); c = m.nor[:, :2] * m.pos[:, :2]
    return m if c.sum() < 0 else m.flip()


# ---------- Fuellstand ----------
_z = np.linspace(103.4, 246, 600); _r = np.where(_z < 107.5, np.interp(_z, [103.4, 107.5], [64, 69.5]), r_innen(_z)); _v = np.r_[0, np.cumsum(np.pi * (_r[1:] ** 2 + _r[:-1] ** 2) / 2 * np.diff(_z))] / 1e6
def hoehe(liter): return float(np.interp(liter, _v, _z))
Z_LEER = 102.6   # leere Scheibe liegt verdeckt unter dem Topfboden
def fuellgewicht(liter): return 0.0 if liter <= 0 else (hoehe(liter) - Z_LEER) / (hoehe(M.LITER_MAX) - Z_LEER)


def fluessigkeit():
    """Morph-Ziel 'voll': leer (0 l) -> 1,5 l. Die Wandringe wandern auf der Topfkontur."""
    n = N(56, 32); k = 9; th = np.linspace(0, 2 * np.pi, n + 1)
    def rows(ztop, leer=False):
        zs = np.linspace(102.2 if leer else 103.6, ztop, k); R = np.full(k, 68.5) if leer else np.where(zs < 107.5, np.interp(zs, [103.4, 107.5], [64, 69.5]), r_innen(np.maximum(zs, 107.5))) - .55
        P = [np.stack([r * np.cos(th), r * np.sin(th), np.full(n + 1, z)], -1) for r, z in zip(R, zs)]; e = R[-1]
        top = [np.stack([r * np.cos(th), r * np.sin(th), np.full(n + 1, z)], -1) for r, z in ((e, ztop), (e - 1.6, ztop - (.1 if leer else .8)), (e * .6, ztop - (.1 if leer else 1)), (0, ztop - (.1 if leer else 1)))]
        return np.stack(P, 1), np.stack(top, 1)
    def bau(z, leer=False): a, b = rows(z, leer); return grid(a, angle=180), grid(b, angle=180)
    a0, b0 = bau(Z_LEER, True); a1, b1 = bau(hoehe(M.LITER_MAX))
    i0 = join(a0, b0); i1 = join(a1, b1)
    if len(i0.pos) != len(i1.pos): raise RuntimeError("Morph-Topologie")
    i0.targets = [(i1.pos - i0.pos, i1.nor - i0.nor)]; m = AX(i0); return {"fluessigkeit": [(m, "fluessigkeit")]}


# ---------- Deckel ----------
def _bogen(x, y, r, halb):  # Sektor nach hinten
    rr = np.hypot(x, y); a = np.abs(np.arctan2(x, y)); return np.maximum(rr - r, (a - halb) * rr * .9)


def deckel_feld(x, y, z):
    ax = np.abs(x); yy = y - Y0; rr = np.hypot(x, yy)
    flg = sd_rbox2(ax - 98, yy, 20.5, 19, 6)
    plan = smin(rr - M.R_DECKEL, _bogen(x, yy, M.R_ZUNGE - .4, np.radians(41)), 9); plan = smin(plan, flg, 16)
    nase = sd_rbox2(x, yy + 100, 16.5, 13.5, 6); planN = np.minimum(plan, nase)
    oben = np.interp(rr, [0, 41, 41.6, 53, 55, 73, 75.5, 90, 98, 112], [256.2, 256.2, 259.0, 259.0, 260.0, 260.0, 259.4, 258.6, 257.0, 255.8]); oben = np.where(rr > 98, np.interp(ax * (np.abs(yy) < 40), [98, 108, 122], [257, 254.5, 252.5]) * (np.abs(yy) < 40) + (np.abs(yy) >= 40) * oben, oben)
    koerper = smax(plan, np.maximum(z - oben, M.Z_DECKEL_U - z), 2.2)
    # Nase ueber dem Griff: folgt der Griffoberseite mit Spalt
    sp = np.interp(yy, [-113.5, -108, -103, -96, -88], [257.2, 251.8, 247.6, 245.2, 245]); n = smax(nase, np.maximum(z - np.interp(yy, [-114, -98], [259.4, 258.4]), sp - z), 1.6); koerper = np.minimum(koerper, n)
    hohl = np.maximum(np.minimum(rr - 95.7, _bogen(x, yy, 99.6, np.radians(43))), z - 252.2); hohl = np.minimum(hohl, np.maximum(np.maximum(flg + 3, rr - 119), z - 249.5) * 1.0)
    d = smax(koerper, -hohl, 1)
    # Griffnasen links/rechts
    fin = sd_rbox3(ax - 92.5, yy + 1, z - 258, 23, np.interp(z, [250, 272], [6.5, 3.6]), 14, 3); fin = smax(fin, z - np.interp(ax, [68, 85, 116], [257, 271.8, 270.4]), 2.5); fin = np.maximum(fin, np.where(rr < 95.7, 252.6, 249.6) - z)
    d = smin(d, fin, 3.5)
    return smax(d, M.R_LOCH - rr, 1.6)


def deckel():
    k = SRC(); m = from_sdf(deckel_feld, (-124, Y0 - 117, 243), (124, Y0 + 114, 275), .95, N(15000, 2350), "deckel", key=k)
    dich = lathe(fillet([(83.0, 251.6), (83.6, 249.9), (81.6, 246.4), (84.2, 243.9), (86.6, 246.6), (93.6, 250.95), (93.9, 252.0), (83.0, 252.0)], N([0, .6, .8, 1, 1.5, .4, .3, 0], 0), 2), N(72, 30), angle=40)
    sym = [symbolflaeche("schloss_zu", 9, (0, 100)), symbolflaeche("schloss_auf", 9, (100 * np.sin(np.radians(M.DECKEL_WINKEL)), 100 * np.cos(np.radians(M.DECKEL_WINKEL))), -M.DECKEL_WINKEL)]
    for s in sym: r = np.hypot(s.pos[:, 0], s.pos[:, 1]); s.pos[:, 2] = np.interp(r, [90, 98, 112], [258.6, 257.0, 255.8]) + .45
    warn = symbolflaeche("heiss", 9, (3, -63)); warn.pos[:, 2] = 260.3
    return {"deckel": [(boxuv(m), "deckel"), (AX(join(*sym, warn)), "beschriftung")], "deckeldichtung": [(AX(dich), "silikon_hell")]}


def messbecher():
    prof = [(24.6, 214), (25.0, 214), (25.6, 252), (35.5, 257.4), (36.4, 258.2), (36.2, 259.6), (28.9, 259.8), (28.6, 264), (28.2, 290.2), (26.6, 292.7), (24.5, 293), (4.4, 292.6), (3.4, 291.2), (0, 291.0)]
    aus = lathe(fillet(prof, [0, .3, 3, .6, .5, .5, 1, 0, 1.4, 1, 0, 0, 0, 0], N(3, 1)), N(56, 26))
    inn = lathe([(24.6, 214), (24.2, 252), (27.0, 262), (26.8, 289.5), (25.4, 291), (0, 290)], N(56, 26)).flip()
    sk = AX(skala()); return {"messbecher": [(AX(join(aus, inn)), "klarkunststoff"), (sk, "beschriftung")]}


def skala():
    u0, v0, u1, v1 = ATLAS["skala"]; n = 6; P = np.zeros((n, 2, 3)); U = np.zeros((n, 2, 2))
    for i in range(n):
        a = np.radians(-118 + 38 * i / (n - 1))
        for j in (0, 1): P[i, j] = (28.75 * np.cos(a), 28.75 * np.sin(a), 264 + 22 * j); U[i, j] = (u0 + (u1 - u0) * i / (n - 1), v0 + (v1 - v0) * (1 - j))
    return grid(P, uv=U)


# ---------- Messer ----------
def _klinge(pfad, breiten, dreh, dicke=1.6):
    P = catmull(pfad, N(6, 2)); t = np.linspace(0, 1, len(P)); b = np.interp(t, np.linspace(0, 1, len(breiten)), breiten); T = np.gradient(P, axis=0); T /= np.linalg.norm(T, axis=1, keepdims=True)
    s = np.array([0, 1., 0]); q = np.cross(T, s); q /= np.linalg.norm(q, axis=1, keepdims=True); bow = np.sin(t * np.pi * .9) * 1.5
    sec = np.array([(-1, 0), (-.72, .5), (.72, .5), (1, 0), (.72, -.5), (-.72, -.5)]); rows = []
    for a, c in sec: rows.append(P + s * (a * b[:, None] / 2 + bow[:, None] * 0) + q * c * dicke)
    m = grid(np.stack(rows, 0), closed_u=True, angle=30); a = 0
    c0 = disc(np.array([r[0] for r in rows]), -T[0]); c1 = disc(np.array([r[-1] for r in rows]), T[-1])
    f = np.cross(m.pos[m.tri[:, 1]] - m.pos[m.tri[:, 0]], m.pos[m.tri[:, 2]] - m.pos[m.tri[:, 0]]); c = m.pos.mean(0)
    vol = np.einsum("ij,ij->i", m.pos[m.tri[:, 0]] - c, f).sum(); m = m if vol > 0 else m.flip()
    return join(m, c0, c1).rot("z", dreh)


def messer():
    """Zwei gekreuzte Doppelklingen (vier Fluegel), Welle mit Kopf, Edelstahlteller, Dichtungssitz, Rippenkupplung."""
    zk = 137.0
    kl = join(
        _klinge([(0, 0, zk), (9, 0, zk), (17, 0, zk - 5), (24, 0, zk - 6), (33, 0, zk + 3), (52, 0, zk + 13)], [15, 14.5, 13, 12, 9.5, 2.5], 12),
        _klinge([(0, 0, zk), (9, 0, zk), (17, 0, zk + 7), (25, 0, zk + 7), (36, 0, zk - 2), (54, 0, zk - 9)], [15, 14.5, 13, 12, 9.5, 2.5], 192),
        _klinge([(0, 0, zk - 1.8), (9, 0, zk - 1.8), (17, 0, zk - 8), (21, 0, zk - 16), (31, 0, zk - 20), (50, 0, zk - 23)], [15, 14, 12.5, 12, 9.5, 2.5], 108),
        _klinge([(0, 0, zk - 1.8), (9, 0, zk - 1.8), (15, 0, zk - 9), (19, 0, zk - 17), (28, 0, zk - 20.5), (49, 0, zk - 19)], [15, 14, 12.5, 12, 9.5, 2.5], 288))
    welle = lathe(fillet([(4.2, 80), (4.2, 138.6), (7.2, 138.8), (7.2, 147), (4.6, 150), (4.4, 153), (5.6, 154.4), (5.6, 157), (4.2, 158.6), (0, 158.8)], [0, 0, 0, .8, .8, .6, .8, .8, 1, 0], 2), N(20, 12))
    sechs = plate(circle(8.6, 6), z0=138.4, z1=147.4, bevel=.8)
    teller = lathe(fillet([(13.5, 104.4), (18.6, 105.0), (19.4, 107.5), (15.5, 113.5), (8, 115.2), (4, 115.4)], [0, 1, 1.5, 3, 2, 0], N(4, 2)), N(36, 22))
    sitz = lathe(fillet([(10, 88), (13.2, 88), (13.6, 104.6), (10, 104.6)], [0, 1, .5, 0], 2), N(28, 16))
    nocken = join(plate([(12.5, -3), (17.4, -3), (17.4, 3), (12.5, 3)], z0=90, z1=94, bevel=.5), plate([(-17.4, -3), (-12.5, -3), (-12.5, 3), (-17.4, 3)], z0=90, z1=94, bevel=.5))
    st = []
    for i in range(6 * N(8, 4)): a = 2 * np.pi * i / (6 * N(8, 4)); st.append(((9.0 + 2.0 * np.sign(np.cos(6 * a)) * abs(np.cos(6 * a)) ** .6) * np.cos(a), (9.0 + 2.0 * np.sign(np.cos(6 * a)) * abs(np.cos(6 * a)) ** .6) * np.sin(a)))
    kup = plate(st, z0=72.5, z1=85.5, bevel=.7)
    di = lathe(fillet([(13.7, 99.8), (13.7, 95.8), (18.9, 95.8), (19.3, 99.8), (17, 101), (13.7, 101)], N([0, .4, .8, .8, .4, 0], 0), 2), N(36, 20))
    return {"messereinsatz": [(AX(join(kl, )), "klinge"), (AX(join(welle, sechs, teller, kup)), "stahl_hell"), (AX(join(sitz, nocken)), "kunststoff_matt")], "messerdichtung": [(AX(di), "gummi")]}


# ---------- Kocheinsatz ----------
def _schlitzband(r, z0, z1, n, sl_b, reihen, innen=False):
    """Zylinderband mit echten Langloechern. r(z) Radius; reihen=[(zu, zo, versatz)]."""
    dw = 2 * np.pi / n; k = N(3, 1); pos, tri = [], []
    zz = [z0] + [x for a, b, _ in reihen for x in (a - 2.2, b + 2.2)] + [z1]
    def add(P): i = len(pos); pos.extend(P); return i
    pt = lambda a, z: (r(z) * np.cos(a), r(z) * np.sin(a), z)
    for lo, hi, vs in reihen:
        for s in range(n):
            c = (s + vs) * dw; a0, a1 = c - dw / 2, c + dw / 2; hb = sl_b / 2 / r((lo + hi) / 2); ru, ro = lo + sl_b / 2, hi - sl_b / 2
            lr = sl_b / 2; H = [(c + hb * np.cos(t), ro + lr * np.sin(t)) for t in np.linspace(0, np.pi, k + 1)] + [(c + hb * np.cos(t), ru + lr * np.sin(t)) for t in np.linspace(np.pi, 2 * np.pi, k + 1)]
            zl, zh = lo - 2.2, hi + 2.2
            O = [(a1, ro)] + [(a1 + (a0 - a1) * i / k, zh) for i in range(1, k)] + [(a0, ro)] + [(a0, ru)] + [(a0 + (a1 - a0) * i / k, zl) for i in range(1, k)] + [(a1, ru)]
            m = len(H); h = add([pt(*q) for q in H]); o = add([pt(*q) for q in O]); eck = add([pt(a1, zh), pt(a0, zh), pt(a0, zl), pt(a1, zl)])
            for i in range(m):
                j = (i + 1) % m
                tri.extend([(h + i, o + i, o + j), (h + i, o + j, h + j)])
            tri.extend([(o + 0, eck + 0, o + 1), (o + k - 1, eck + 1, o + k), (o + k + 1, eck + 2, o + k + 2), (o + 2 * k, eck + 3, o + 2 * k + 1)])
    kanten = sorted({round(v, 4) for v in zz}); belegt = [(a - 2.2, b + 2.2) for a, b, _ in reihen]
    for a, b in zip(kanten[:-1], kanten[1:]):
        if b - a < .05 or any(a >= p - 1e-3 and b <= q + 1e-3 for p, q in belegt): continue
        for s in range(n):
            i = add([pt(s * dw, a), pt((s + 1) * dw, a), pt((s + 1) * dw, b), pt(s * dw, b)]); tri.extend([(i, i + 1, i + 2), (i, i + 2, i + 3)])
    P = np.array(pos); T = np.array(tri); f = np.cross(P[T[:, 1]] - P[T[:, 0]], P[T[:, 2]] - P[T[:, 0]]); c = P[T].mean(1) * [1, 1, 0]; T[(f * c).sum(1) < 0] = T[(f * c).sum(1) < 0][:, ::-1]
    nn = P * [1, 1, 0]; nn = nn / np.linalg.norm(nn, axis=1, keepdims=True); return weld(Mesh(P, nn, np.zeros((len(P), 2)), T), 3)


def kocheinsatz():
    ZO, ZU = 246.0, 176.0; ra = lambda z: 74.0 + (z - ZU) / (ZO - ZU) * 5.6; n = N(40, 18)
    reihen = [(187, 201, 0), (204.5, 220.5, .5), (224, 238.5, 0)]
    w1 = _schlitzband(ra, 181.5, 241, n, 3.1, reihen); w2 = None if LITE else _schlitzband(lambda z: ra(z) - 1.9, 181.5, 241, n, 3.1, reihen).flip()
    rand = lathe(fillet([(ra(241), 241), (80.4, 245.2), (87.6, 246.9), (88.0, 248.3), (86.8, 248.5), (79.8, 247.2), (77.6, 244.6), (ra(241) - 1.9, 241)], N([0, 1.5, .5, .4, .4, 1.5, 1, 0], 0), N(3, 1)), N(64, 30))
    ecke = lathe(fillet([(66, 176), (72.2, 176), (ra(181.5), 181.5)], [0, 5, 0], 3), N(64, 36)); ecki = lathe(fillet([(66, 178), (71, 178), (ra(181.5) - 1.9, 181.5)], [0, 4, 0], 3), N(64, 36)).flip()
    # Boden mit Schlitzkranz
    loch = []
    for r0, r1, m in ((14, 26, 12), (31, 44, 24), (49, 61, 36)) if not LITE else ((16, 32, 10), (38, 60, 18)):
        for i in range(m):
            a = 2 * np.pi * i / m; hb = 1.5; q = [(r0, -hb), (r1, -hb), (r1, hb), (r0, hb)] if LITE else [(r0, -hb), (r1, -hb), (r1 + 1.2, 0), (r1, hb), (r0, hb), (r0 - 1.2, 0)]; loch.append([(x * np.cos(a) - y * np.sin(a), x * np.sin(a) + y * np.cos(a)) for x, y in q])
    boden = plate(circle(66, N(64, 36)), loch, 176, 178)
    dorn = lathe([(0, 165.5), (4.2, 176.2)], 10); fuesse = [plate([(-4, 0), (4, 0), (2, 5), (-2, 5)], z0=0, z1=9, bevel=.8).move((0, 70.5, 174.5)).rot("z", a) for a in (45, 135, 225, 315)]
    # Metallbuegel: Ruhelage flach eingeklappt am Innenrand, Drehachse durch die beiden Enden (x-Achse)
    b = []; R = 73.0
    for t in np.linspace(0, 180, N(41, 21)):
        a = np.radians(t); rr = R; x, h = rr * np.cos(a), 69 * np.sin(a) ** .8; k = np.exp(-((t - 90) / 7.5) ** 2); b.append((x, h + 5.5 * k, 0))
    b = np.array(b); b = np.vstack([[(R + 4.0, 0, 0)], b, [(-R - 4.0, 0, 0)]]); bu = sweep(b, circle(1.05, N(8, 5)), up=(0, 0, 1)).move((0, 0, 239.6))
    return {"kocheinsatz": [(AX(join(w1, w2, rand, ecke, ecki, boden, dorn, *fuesse)), "kunststoff_teil")], "kocheinsatz_buegel": [(AX(bu), "stahl_hell")]}


# ---------- Ruehraufsatz ----------
RUEHR_WINKEL = 63    # Fluegel stehen in den Messerzwischenraeumen (Anleitung 7.4)


def ruehraufsatz():
    """Aufgesteckt auf den Wellenkopf."""
    g = lathe(fillet([(9.2, 139.6), (10.5, 139.6), (10.5, 169), (4.0, 205), (3.4, 214)], [0, .6, 5, 14, 0], N(4, 2)), N(28, 16)); kug = lathe([(4.4 * np.cos(a), 216.5 + 4.4 * np.sin(a)) for a in np.linspace(-1.0, np.pi / 2, N(8, 5))], N(20, 12))
    innen = lathe([(9.2, 139.6), (9.2, 148.4), (6.6, 149.2), (6.0, 160), (0, 162)], N(20, 12)).flip()
    B = lambda pts, d=3.6: plate(pts, z0=-d / 2, z1=d / 2, bevel=.5)
    arm = [B([(8.5, 165), (52, 184.5), (53.5, 180.8), (9.5, 160.5)]), B([(40.5, 176), (44, 178), (44, 122), (40.5, 122)]), B([(24, 121.6), (53, 121.6), (53, 125.2), (24, 125.2)]),
           B([(9, 145), (27, 145), (27, 121.6), (23.5, 121.6), (23.5, 141.6), (9, 141.6)]), B([(23.6, 121.6), (17.5, 133), (20.2, 134), (27, 125)])]
    for i in range(6): z = 131 + i * 7.6; arm.append(B([(43.5, z), (52.5, z + .4), (52.5, z + 2.9), (43.5, z + 3.0)], 3.2))
    a = join(*arm); a.pos = a.pos[:, [0, 2, 1]]; a.nor = a.nor[:, [0, 2, 1]]; a.tri = a.tri[:, ::-1]
    return {"ruehraufsatz": [(AX(join(g, kug, innen, a, a.rot("z", 180)).rot("z", RUEHR_WINKEL)), "kunststoff_teil")]}


# ---------- Spatel ----------
def spatel():
    """Neben dem Geraet liegend modelliert, Achse entlang +z; Ursprung an der Schutzscheibe."""
    stiel = sweep([(0, 0, z) for z in (2, 40, 80, 118, 136, 141, 143)], circle(1, N(20, 12)), up=(0, 1, 0), scales=[(9.4, 7.6), (9.6, 7.8), (10, 8), (10, 8), (9.8, 7.8), (8.6, 6.6), (6, 4.6)])
    sch = [(34 * np.cos(a), 34 * np.sin(a)) for a in np.linspace(np.radians(-62), np.radians(242), N(34, 20))]
    sch += [(-13, -33.5), (-5, -39.5), (6, -40), (13, -34)]; scheibe = plate(sch, z0=0, z1=3, bevel=.8)
    hals = sweep([(0, 0, 2), (0, 0, -20), (0, -1, -44), (0, -2, -56)], circle(1, N(16, 10)), up=(0, 1, 0), scales=[(7, 6), (6.4, 5.6), (7.5, 4.6), (12, 2.6)])
    bl = plate(fillet([(-13, -52), (13, -47), (17.5, -66), (15, -104), (-9, -118), (-15.5, -104)], [3, 3, 8, 6, 5, 6], 3, True), z0=-1.7, z1=1.7, bevel=.8); bl.pos = bl.pos[:, [0, 2, 1]]; bl.nor = bl.nor[:, [0, 2, 1]]; bl.tri = bl.tri[:, ::-1]; bl = bl.move((0, -2, 0))
    haken = sweep(catmull([(0, 3, -34), (0, 9, -35), (0, 13.5, -39), (0, 14, -46)], 4), circle(2.1, 8), up=(1, 0, 0))
    return {"spatel": [(join(stiel, scheibe, hals), "kunststoff_teil"), (join(bl, haken), "silikon_dunkel")]}


# ---------- Aufnahme, Kleinteile am Geraet ----------
def aufnahme():
    sterne = [];
    for i in range(N(48, 24)): a = 2 * np.pi * i / N(48, 24); sterne.append(((14.2 + 1.5 * np.cos(6 * a)) * np.cos(a), (14.2 + 1.5 * np.cos(6 * a)) * np.sin(a)))
    st = np.array(sterne); inn = st * .845
    bl = plate(st, [inn], 71, 80.5, .8); fl = plate(circle(19.5, N(32, 20)), [circle(10.5, N(20, 14))], 70, 72.5, .8)
    kap = plate(inn * .97, z0=70.2, z1=71.6, bevel=0)
    return {"messeraufnahme": [(AX(join(bl, fl)), "kunststoff_teil")], "silikonabdeckung": [(AX(kap), "silikon_hell")]}


def ueberlauf():
    s = fillet([(-9, -3.2), (9, -3.2), (9, 3.2), (-9, 3.2)], 3.1, 4, True)
    p = plate(s, z0=70.0, z1=70.5); r = plate(fillet([(-10.4, -4.6), (10.4, -4.6), (10.4, 4.6), (-10.4, 4.6)], 4.5, 4, True), [s], 70, 71.0, .3)
    q = lambda m: AX(m.move((0, 52, 0)).rot("z", 12))
    steg = plate(fillet([(-13, -4), (13, -4), (13, 4), (-13, 4)], 2, 3, True), z0=70, z1=77.5, bevel=1.5).move((0, 58, 0)).rot("z", -38)
    kon = [plate(fillet([(-6, 26), (6, 26), (6, 64), (-6, 64)], 5, 4, True), z0=70, z1=76, bevel=1.2).rot("z", -100 + -41)]
    loch = [lathe([(2.6, 76.12), (0, 76.12)], 14).move((0, 32 + 8.6 * i, 0)).rot("z", -141) for i in range(4)]
    return {"ueberlauf": [(q(p), "schwarz"), (q(r), "kunststoff_teil")], "aufnahme_details": [(AX(join(steg, *kon)), "kunststoff_teil"), (AX(join(*loch)), "stahl_hell")]}


def schalter():
    """Runde Wippe in der Mulde rechts hinten; Knoten dreht um die y-Achse des Geraets."""
    y, z = M.SCHALTER; x0 = 104.2
    prof = lathe(fillet([(9.6, -5), (9.6, 1.6), (0, 1.6)], [0, .8, 0], 2), N(28, 18)); p = prof.pos; k = np.interp(np.hypot(p[:, 0], p[:, 1]), [0, 9.6], [0, 1]); oben = p[:, 2] > 0
    p[oben, 2] += -1.5 * (p[oben, 1] / 9.6) ** 2 * -1 - 1.2
    kopf = split_normals(p, prof.tri, prof.uv, 40)
    dr = lambda m: Mesh(np.c_[m.pos[:, 2], m.pos[:, 0], m.pos[:, 1]], np.c_[m.nor[:, 2], m.nor[:, 0], m.nor[:, 1]], m.uv, m.tri).move((x0, y, z))
    s1 = symbolflaeche("ein", 5.2, (0, 4.8)); s0 = symbolflaeche("aus", 5.2, (0, -4.8))
    for s in (s1, s0): s.pos[:, 2] = .4 + 1.5 * (s.pos[:, 1] / 9.6) ** 2 + .25
    ring = lathe(fillet([(9.95, -1), (9.95, 1.9), (10.5, 2.5), (12.1, 2.5), (13.0, 1.2)], [0, .3, .4, .5, 0], 2), N(32, 20))   # Fassung in der Mulde
    ring = ring if (ring.nor[:, 2] * (ring.pos[:, 2] > 2.4)).sum() > 0 else ring.flip()
    return {"schalter": [(dr(kopf), "schalter")], "schalter_licht": [(dr(join(s1, s0)), "schalter_licht")], "schalter_ring": [(dr(ring), "kunststoff_teil")]}


def fuesse():
    o = {}
    for i, (x, y) in enumerate(((-78, -145), (78, -145), (-74, 142), (74, 142)), 1):
        o[f"saugfuss_{i}"] = [(lathe(fillet([(6, 0.9), (13.5, 0), (15.5, 0.2), (15.2, 1.4), (10, 3.2), (9, 5)], N([0, .5, .3, .5, 1, 0], 0), 2), N(28, 12)).move((x, y, 0)), "gummi")]
    return o


def kabel():
    """Aufwicklung (Platte auf Kern), Kabel nach hinten links, Schutzkontaktstecker (generisch, ohne Zeichen)."""
    kern = plate(fillet([(-21, 100), (21, 100), (21, 134), (-21, 134)], 10, 4, True), z0=0, z1=16, bevel=1); pl = plate(fillet([(-31, 89), (31, 89), (31, 145), (-31, 145)], 13, N(6, 3), True), [fillet([(-19, 122), (19, 122), (19, 128), (-19, 128)], 2.5, 2, True)], 9.5, 14, 1.4)
    u = join(kern, pl); u.pos = np.c_[u.pos[:, 0], u.pos[:, 2] + 190.5, u.pos[:, 1]]; u.nor = np.c_[u.nor[:, 0], u.nor[:, 2], u.nor[:, 1]]; u.tri = u.tri[:, ::-1]
    pf = catmull([(-62, 186, 38), (-66, 203, 36), (-74, 230, 20), (-96, 262, 5), (-136, 286, 3.6), (-186, 288, 3.6), (-222, 262, 3.6), (-226, 226, 3.6)], N(7, 3))
    kab = sweep(pf, circle(3.6, N(10, 6))); tu = lathe(fillet([(3.6, 14), (5.6, 13), (6.2, 0), (9, -1)], N([0, 1, 1, 0], 0), 2), N(16, 9)).rot("x", -62).move((-62.5, 188, 38))
    a = np.array([-226, 226, 18.5]); st = lathe(fillet([(4.2, -26), (5.2, -14), (9, -10), (14, 0), (18.4, 6), (18.6, 20), (16.6, 21), (0, 21)], [0, 2, 3, 5, 3, 1.5, .5, 0], N(3, 1)), N(28, 14))
    stifte = join(*[lathe(fillet([(2.4, 21), (2.4, 38.6), (1.4, 40), (0, 40)], N([0, .6, .4, 0], 0), 2), N(10, 7)).move((x, 0, 0)) for x in (-9.5, 9.5)]); erde = join(plate([(-3.5, 16.2), (3.5, 16.2), (3.5, 18.9), (-3.5, 18.9)], z0=7, z1=20.6), plate([(-3.5, -18.9), (3.5, -18.9), (3.5, -16.2), (-3.5, -16.2)], z0=7, z1=20.6))
    dr = lambda m: m.rot("x", 90).rot("z", 14).move(a + np.array([2, -20, 0]))
    kn = sweep(catmull([(-226, 226, 3.6), (-225, 217, 6), (-224, 211, 13), (-223.5, 207, 18.5)] , 4), circle(3.8, N(10, 6)))
    return {"kabelaufwicklung": [(u, "kunststoff_teil")], "netzkabel": [(join(kab, tu, kn), "gummi")], "netzstecker": [(dr(st), "gummi"), (dr(join(stifte, erde)), "stahl_hell")]}


def handyhalter():
    """Ablage fuer ein Telefon, steht frei neben dem Geraet (Ursprung: Mitte unten)."""
    prof = [(-34, 0), (-34, 20), (-31, 20), (-29.5, 8), (-16, 9), (-11, 30), (-6.5, 30), (-7.5, 23.5), (24, 27), (29, 0), (25, 0), (20.5, 21), (-10, 17), (-13, 5), (-16, 0)]
    m = plate(fillet(prof, [1, 1, 1, 1.5, 1.5, 1.5, 1.5, 1.5, 4, 1, 1, 3, 2.5, 2, 1], 2, True), z0=-31, z1=31, bevel=.8); m.pos = m.pos[:, [2, 0, 1]]; m.nor = m.nor[:, [2, 0, 1]]
    return {"handyhalter": [(m, "kunststoff_teil")]}


# ---------- Dampfgaraufsatz ----------
def _oval(a, b, n=64, p=2.25): t = np.linspace(0, 2 * np.pi, n, endpoint=False); c, s = np.cos(t), np.sin(t); return np.c_[a * np.sign(c) * np.abs(c) ** (2 / p), b * np.sign(s) * np.abs(s) ** (2 / p)]
def _schale(ringe, n=64): return grid(np.stack([np.c_[_oval(a, b, n), np.full(n, z)] for a, b, z in ringe], 1), closed_u=True, angle=35)
def _griffe(z, d=4, farbe=None):
    g = plate(fillet([(138, -44), (156, -34), (172, -27), (177.5, -18), (177.5, 18), (172, 27), (156, 34), (138, 44)], [0, 8, 6, 6, 6, 6, 8, 0], 3), z0=z - d, z1=z, bevel=1.2); return join(g, g.rot("z", 180))


def dampfgarer():
    n = N(64, 28); Z = 246.0
    tief = _schale([(90, 90, Z + 6), (98.5, 98.5, Z + 6), (99, 99, Z), (102.5, 102.5, Z - 1), (103.6, 103.6, Z + 16), (106.5, 106, Z + 19), (112, 108, Z + 24), (144, 128, Z + 90), (154, 137.5, Z + 93), (155, 138.5, Z + 96.5), (152, 136, Z + 97), (147, 131, Z + 94.5), (141, 125.5, Z + 90), (109, 105, Z + 27), (103, 100, Z + 23), (34, 34, Z + 21)], n)
    tief = tief if (tief.nor[:, :2] * tief.pos[:, :2]).sum() > 0 else tief.flip(); boden = lathe([(34, Z + 21), (30, Z + 21), (30, Z + 6), (90, Z + 6)], N(40, 24)); tief = join(tief, boden, _griffe(Z + 95))
    zf = Z + 97.2; loch = [];
    for i in range(-5, 6, N(1, 2)):
        for s in (-1, 1): loch.append(fillet([(i * 8 - 1.7, s * 70 - 14), (i * 8 + 1.7, s * 70 - 14), (i * 8 + 1.7, s * 70 + 14), (i * 8 - 1.7, s * 70 + 14)], N(1.6, 0), 2, True))
    for r, m in N(((22, 10), (42, 18)), ((30, 9),)):
        for i in range(m): a = 2 * np.pi * i / m + .2; loch.append(circle(2.6, N(6, 4)) + [r * 1.55 * np.cos(a), r * np.sin(a)])
    wand = _schale([(124, 107, zf - 30), (140, 123.5, zf), (152, 136, zf + 1), (152.5, 136.5, zf + 3.5), (149, 133, zf + 4), (139, 122.5, zf + 2), (122, 105, zf - 28)], n); wand = wand if (wand.nor[:, 2] > 0).sum() else wand
    flach = join(wand if _aussen_ok(wand) else wand.flip(), plate(_oval(124, 107, n), loch, zf - 30, zf - 28), _griffe(zf + 3.4))
    zd = zf + 4.4; sch = [(154, 138, zd), (154, 138, zd + 2.2), (141, 125, zd + 4), (128, 112, zd + 12), (100, 86, zd + 24), (62, 53, zd + 31), (24, 20, zd + 33.5), (.5, .5, zd + 34)]
    d = _schale(sch, n); d = d if d.nor[:, 2].sum() > 0 else d.flip(); de = join(d, _griffe(zd + 2.4, 2.4))
    return {"dampfgarer_tief": [(AX(tief), "deckel")], "dampfgarer_flach": [(AX(flach), "deckel")], "dampfgarer_deckel": [(AX(de), "klarkunststoff")]}


def _aussen_ok(m): f = np.abs(m.pos[:, 2] - m.pos[:, 2].min()) < 1; return (m.nor[f, :2] * m.pos[f, :2]).sum() > 0


# ---------- Zutaten ----------
def _wuerfel(s, seed, n=1):
    rng = np.random.default_rng(seed); g = plate(fillet([(-s / 2, -s / 2), (s / 2, -s / 2), (s / 2, s / 2), (-s / 2, s / 2)], s * .16, 2, True), z0=-s / 2, z1=s / 2, bevel=s * .12); g.pos = g.pos * rng.uniform(.88, 1.1, 3); sh = np.eye(3) + rng.uniform(-.08, .08, (3, 3)); g.pos = g.pos @ sh; return split_normals(g.pos, g.tri, g.uv, 38)


def zutaten():
    o = {}
    for i in range(6): o[f"kuerbis_{i + 1}"] = [(_wuerfel(27, i % N(6, 1)), "kuerbis")]
    for i in range(4): o[f"kartoffel_{i + 1}"] = [(_wuerfel(25, 20 + i % N(4, 1)), "kartoffel")]
    p = [(0, -17), (6, -16.6), (13, -14.5), (19, -8), (20.5, 0)]; hz = lathe(catmull(p, 3), N(24, 14)); sch = lathe([(20.5, 0), (0, 0)], N(24, 14))
    ringe = [lathe([(r + .5, .18), (r - .5, .18)], N(24, 14)) for r in (5, 9.5, 13.5, 17)]
    o["zwiebel"] = [(hz, "zwiebelschale"), (sch, "zwiebel"), (join(*ringe), "zwiebelring")]
    st = [(1.6, 0), (4.6, 12), (5.2, 60), (6.2, 118), (7.0, 150)]; o["wasserstrahl"] = [(lathe(catmull(st, 3), N(18, 10)), "wasser")]
    rng = np.random.default_rng(5); kr = []
    for i in range(N(90, 26)): a, r = rng.uniform(0, 2 * np.pi), 13 * np.sqrt(rng.uniform()); s = rng.uniform(.9, 2.3); q = _okta(s).rot("x", rng.uniform(0, 90)).rot("z", rng.uniform(0, 360)); kr.append(q.move((r * np.cos(a), r * np.sin(a), rng.uniform(0, 90))))
    o["mehl"] = [(join(*kr), "mehl")]
    return o


SCHUESSEL = (385.0, -36.0)   # Platz rechts neben dem Geraet (Umfuellen)


def schuessel():
    """Schlichte, selbst entworfene Schuessel samt Inhalt fuer das Umfuellen."""
    m = lathe(fillet([(0, 3), (36, 3), (38, 0), (44, 0), (66, 14), (87, 40), (97, 78), (94, 79.5), (84, 42), (62, 18), (0, 12)], [0, 1, 1, 3, 12, 14, 1, 1, 14, 14, 0], N(4, 1)), N(64, 26)); m = m if (m.nor[:, 2] * (m.pos[:, 2] < 1)).sum() < 0 else m.flip()
    i = lathe([(83.5, 0), (0, 0)], N(64, 26)); i = i if i.nor[:, 2].sum() > 0 else i.flip()
    return {"schuessel": [(m.move((*SCHUESSEL, 0)), "keramik")], "schuessel_inhalt": [(i.move((*SCHUESSEL, 17)), "fluessigkeit")]}


def _okta(s):
    P = np.array([(1, 0, 0), (-1, 0, 0), (0, 1, 0), (0, -1, 0), (0, 0, 1), (0, 0, -1)], float) * s; T = np.array([(0, 2, 4), (2, 1, 4), (1, 3, 4), (3, 0, 4), (2, 0, 5), (1, 2, 5), (3, 1, 5), (0, 3, 5)]); return Mesh(P, P / s, np.zeros((6, 2)), T)


def dampf():
    """Drei Bildtafeln mit eigener Dampftextur, ueber dem Deckelloch."""
    o = {}
    for i, (w, h) in enumerate(((60, 90), (52, 80), (66, 100)), 1):
        P = np.array([[(-w / 2, 0, 0), (-w / 2, 0, h)], [(w / 2, 0, 0), (w / 2, 0, h)]], float); m = grid(P, uv=np.array([[(0, 1), (0, 0)], [(1, 1), (1, 0)]], float)); m = m if m.nor[0, 1] < 0 else m.flip(); o[f"dampf_{i}"] = [(m, f"dampf")]
    return o


# ---------- Bedienfeld ----------
ATLAS, ATLAS_ASPEKT = {}, 1.0   # wird von texturen.py gefuellt: name -> (u0, v0, u1, v1)


def feld_ebene(x, y, hoch=0.0):
    n = np.array([0, -M.GLAS_K, 1.]) / np.hypot(1, M.GLAS_K); return np.stack([x + 0 * y, y, glas_z(y)], -1) + n * np.asarray(hoch, float)[..., None]


def symbolflaeche(name, groesse, mitte, dreh=0.0):
    """Ebenes Viereck (xy) mit Atlasausschnitt; groesse = Hoehe in mm."""
    u0, v0, u1, v1 = ATLAS[name]; w = groesse * (u1 - u0) / (v1 - v0) / ATLAS_ASPEKT; P = np.array([(-w / 2, -groesse / 2, 0), (w / 2, -groesse / 2, 0), (w / 2, groesse / 2, 0), (-w / 2, groesse / 2, 0)], float)
    m = Mesh(P, np.tile([0, 0, 1.], (4, 1)), np.array([(u0, v1), (u1, v1), (u1, v0), (u0, v0)]), np.array([(0, 1, 2), (0, 2, 3)])); return m.rot("z", dreh).move((mitte[0], mitte[1], 0))


def tasten():
    S, Z = M.SPALTEN, M.ZEILEN; t = dict(menue=("menue", S["menue"], Z[0], 11), turbo=("turbo", S["turbo"], Z[0], 11), waage=("waage", S["menue"], Z[1], 11), linkslauf=("linkslauf", S["turbo"], Z[1], 11), temperatur=("temperatur", S["temp"], Z[2], 11), zeit=("zeit", S["zeit"], Z[2], 11), geschwindigkeit=("geschwindigkeit", S["tempo"], Z[2], 11), auf=("auf", S["pfeil"], Z[0], 11), ab=("ab", S["pfeil"], Z[1], 11), start_stop=("start_stop", S["start"], Z[0], 12), kochmuetze=("kochmuetze", S["start"], Z[1], 11))
    o = {}; k = 1 / np.cos(np.arctan(M.GLAS_K))
    for n, (sym, x, y, g) in t.items():
        m = symbolflaeche(sym, g, (0, 0)); m.pos = feld_ebene(m.pos[:, 0] + x, m.pos[:, 1] / k + y, 1.25); m.nor[:] = np.array([0, -M.GLAS_K, 1.]) / np.hypot(1, M.GLAS_K); o[f"taste_{n}"] = [(m, f"taste_{n}")]
    return o


def glas_kontur(rand=15.6, n=14):
    """Glasflaeche: folgt vorn dem Gehaeuserand, hinten gerade."""
    ys = np.r_[np.linspace(M.GLAS_OBEN, -150, N(8, 5)), -150 - 34 * np.sin(np.linspace(0, np.pi / 2, N(14, 8))[1:])]; out = []
    for y in ys:
        x = np.linspace(0, 125, 1500); a = aussen(x, np.full_like(x, y), glas_z(np.full_like(x, y))) + rand; i = np.nonzero(a > 0)[0]; out.append((x[i[0]] if len(i) else 125, y))
    out = [p for p in out if p[0] > 1]; mx = min(y for _, y in out)
    x = np.linspace(out[-1][0], 0, N(10, 6)); yf = []
    for v in x:
        yy = np.linspace(-196, -150, 900); a = aussen(np.full_like(yy, v), yy, glas_z(yy)) + rand; yf.append(yy[np.nonzero(a < 0)[0][0]])
    r = np.array(out[:-1] + list(zip(x, yf))); l = r[:-1][::-1] * [-1, 1]; return np.vstack([r, l])


def bedienfeld():
    k = glas_kontur(); k = fillet(k[::-1], [3 if i in (0, len(k) - 1) else 0 for i in range(len(k))], 3, True); eb = lambda P: feld_ebene(P[:, 0], P[:, 1], P[:, 2])
    glas = plate(k, z0=-1.2, z1=.9, bevel=.35, warp=eb); g2 = plate(np.asarray(k) * [1.006, 1] + [0, 0], z0=-1.0, z1=.45, warp=eb)
    w, h = 62.0, 15.5; y = -148.6; c = 1 / np.cos(np.arctan(M.GLAS_K)); P = np.array([(-w / 2, y - h / 2 / c), (w / 2, y - h / 2 / c), (w / 2, y + h / 2 / c), (-w / 2, y + h / 2 / c)])
    nn = np.array([0, -M.GLAS_K, 1.]) / np.hypot(1, M.GLAS_K); d = Mesh(feld_ebene(P[:, 0], P[:, 1], 1.15), np.tile(nn, (4, 1)), np.array([(0, 1), (1, 1), (1, 0), (0, 0)], float), np.array([(0, 1, 2), (0, 2, 3)]))
    return {"bedienfeld": [(glas, "glas"), (g2, "schwarz")], "display": [(d, "display")]}


def kappe_pfeil():
    m = plate([(-3.6, 5.6), (0, 0), (3.6, 5.6)], z0=0, z1=.25).move((0, 113.5 + Y0 + 5, 262.05)); return {"kappe_pfeil": [(m, "beschriftung_hell")]}
