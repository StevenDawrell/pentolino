"""Animationen: Posen in mm/Grad, weich ueberblendet, mit 30 Bildern/s abgetastet und ausgeduennt.

Jeder Clip schreibt alle Teile, die von der Ruhelage abweichen, und ist damit fuer sich allein abspielbar.
Position = Versatz zur Einbaulage, Drehung = (Achse, Grad)-Folge, s = Sichtbarkeit (Skalierung).
"""
import numpy as np
import masse as M
from geo import rotmat

FPS = 30
W = M.DECKEL_WINKEL
PARK_DECKEL = (-272, 6, -213.6)          # Deckel liegt links auf der Arbeitsflaeche (Becherrand unten)
PARK_BECHER = (196, -70, -213.8)
PARK_TOPF = (262, 0, -71.9)              # Topf steht rechts neben dem Geraet


def quat(folge):
    q = np.array([0, 0, 0, 1.])
    for ax, g in folge:
        a = np.asarray({"x": (1, 0, 0), "y": (0, 1, 0), "z": (0, 0, 1)}.get(ax, ax), float); a = a / np.linalg.norm(a); h = np.radians(g) / 2; p = np.r_[a * np.sin(h), np.cos(h)]
        x1, y1, z1, w1 = p; x2, y2, z2, w2 = q; q = np.array([w1 * x2 + x1 * w2 + y1 * z2 - z1 * y2, w1 * y2 - x1 * z2 + y1 * w2 + z1 * x2, w1 * z2 + x1 * y2 - y1 * x2 + z1 * w2, w1 * w2 - x1 * x2 - y1 * y2 - z1 * z2])
    return q


def weich(t): t = np.clip(t, 0, 1); return t * t * t * (t * (6 * t - 15) + 10)


class Clip:
    """Spuren mit Stuetzstellen; dazwischen sanftes Ein- und Ausschwingen je Abschnitt."""
    def __init__(s, name, dauer, grund=None, schleife=False, info=""): s.name, s.d, s.schleife, s.info = name, dauer, schleife, info; s.sp = {}; s.grund = dict(grund or {}); s.lin = set()
    def pos(s, n, *k, linear=False): s.sp[(n, "p")] = [(t, np.array(v, float)) for t, v in k]; linear and s.lin.add((n, "p")); return s
    def rot(s, n, *k, linear=False): s.sp[(n, "r")] = [(t, v if isinstance(v, list) else [v]) for t, v in k]; linear and s.lin.add((n, "r")); return s
    def gr(s, n, *k, linear=False): s.sp[(n, "s")] = [(t, float(v)) for t, v in k]; linear and s.lin.add((n, "s")); return s
    def voll(s, *k, linear=False): s.sp[("fluessigkeit", "w")] = [(t, float(v)) for t, v in k]; linear and s.lin.add(("fluessigkeit", "w")); return s
    def umkehr(s, name, info=""):
        c = Clip(name, s.d, s.grund, s.schleife, info); c.lin = set(s.lin); c.sp = {k: [(round(s.d - t, 4), v) for t, v in reversed(sp)] for k, sp in s.sp.items()}; return c
    def wert(s, k, t):
        sp = s.sp[k]
        if t <= sp[0][0]: return _w(k, sp[0][1])
        if t >= sp[-1][0]: return _w(k, sp[-1][1])
        for (a, va), (b, vb) in zip(sp[:-1], sp[1:]):
            if a <= t <= b:
                u = (t - a) / (b - a); u = u if k in s.lin else weich(u)
                if k[1] == "r":
                    if len(va) == len(vb) and all(x[0] == y[0] for x, y in zip(va, vb)): return quat([(x[0], x[1] + (y[1] - x[1]) * u) for x, y in zip(va, vb)])
                    return _slerp(quat(va), quat(vb), u)
                return va + (vb - va) * u


def _w(k, v): return quat(v) if k[1] == "r" else v
def _slerp(a, b, u):
    d = a @ b; b = b if d > 0 else -b; d = min(abs(d), 1); th = np.arccos(d)
    if th < 1e-5: return a
    return (np.sin((1 - u) * th) * a + np.sin(u * th) * b) / np.sin(th)


def duenn(t, v, tol):
    """Ueberfluessige Stuetzstellen entfernen (Douglas-Peucker ueber der Zeit)."""
    keep = {0, len(t) - 1}; st = [(0, len(t) - 1)]
    while st:
        a, b = st.pop()
        if b - a < 2: continue
        u = ((t[a + 1:b] - t[a]) / (t[b] - t[a]))[:, None]; e = np.abs(v[a + 1:b] - (v[a] + (v[b] - v[a]) * u)).max(1); i = int(e.argmax())
        if e[i] > tol: keep.add(a + 1 + i); st += [(a, a + 1 + i), (a + 1 + i, b)]
    k = sorted(keep); return t[k], v[k]


# ---------- Zustaende ----------
AUS = {"fluessigkeit": 0, "schuessel": 0, "schuessel_inhalt": 0, "kocheinsatz": 0, "ruehraufsatz": 0, "spatel": 0, "dampfgarer_tief": 0, "dampfgarer_flach": 0, "dampfgarer_deckel": 0, "handyhalter": 0, "wasserstrahl": 0, "mehl": 0, "zwiebel": 0, "dampf_1": 0, "dampf_2": 0, "dampf_3": 0, **{f"kuerbis_{i}": 0 for i in range(1, 7)}, **{f"kartoffel_{i}": 0 for i in range(1, 5)}}
ZU = {}                                                       # fertig zusammengebaut
OFFEN = {("deckel", "p"): PARK_DECKEL}                          # Deckel liegt links
TOPF_AB = {**OFFEN, ("mixbehaelter", "p"): PARK_TOPF}


def alle():
    C = _alle()
    for c in C:  # Fluessigkeit nur zeigen, wenn etwas im Topf ist
        w = [v for _, v in c.sp.get(("fluessigkeit", "w"), [])] + [c.grund.get(("fluessigkeit", "w"), 0)]
        if max(w) > 0 and ("fluessigkeit", "s") not in c.sp: c.grund[("fluessigkeit", "s")] = 1
    return C


def _alle():
    C = []
    c = Clip("geraet_einschalten", 2.4, ZU, info="Wippe rechts hinten auf I").rot("schalter", (0, ("y", 7)), (.9, ("y", 7)), (1.15, ("y", -8.5)), (1.45, ("y", -7)), (2.4, ("y", -7))); C += [c]
    c = Clip("deckel_abnehmen", 4.0, ZU, info="gegen den Uhrzeigersinn drehen, abheben, links ablegen")
    c.rot("deckel", (.2, ("z", 0)), (1.3, ("z", W)), (2.6, ("z", W)), (3.8, ("z", 0))); c.pos("deckel", (1.25, (0, 0, 0)), (2.35, (0, 0, 84)), (3.1, (-230, 6, 60)), (4.0, PARK_DECKEL)); C += [c]
    c = Clip("deckel_aufsetzen", 4.0, OFFEN, info="aufsetzen, im Uhrzeigersinn bis zum Anschlag drehen")
    c.pos("deckel", (0, PARK_DECKEL), (.9, (-230, 6, 60)), (1.65, (0, 0, 84)), (2.7, (0, 0, 0))); c.rot("deckel", (.2, ("z", 0)), (1.4, ("z", W)), (2.75, ("z", W)), (3.8, ("z", 0))); C += [c]
    c = Clip("messbecher_abnehmen", 2.6, ZU, info="gegen den Uhrzeigersinn entriegeln, abheben").rot("messbecher", (.1, ("z", 0)), (.6, ("z", 32)), (2.6, ("z", 32))).pos("messbecher", (.6, (0, 0, 0)), (1.25, (0, 0, 62)), (1.8, (190, -64, 40)), (2.6, PARK_BECHER)); C += [c, c.umkehr("messbecher_aufsetzen", "Öffnung nach unten einsetzen, im Uhrzeigersinn einrasten")]
    c = Clip("topf_herausnehmen", 3.4, OFFEN, info="erst Deckel ab, dann Topf gerade nach oben")
    c.pos("mixbehaelter", (.2, (0, 0, 0)), (1.45, (0, 0, 84)), (1.95, (34, -62, 88)), (2.7, (262, -30, 50)), (3.4, PARK_TOPF)); C += [c, c.umkehr("topf_einsetzen", "Topf gerade von oben einsetzen, danach Deckel")]
    # Messer: Topf neben dem Geraet hinlegen, Hebel auf offen, Messer aus der Oeffnung ziehen
    LAGE = (300, -10, 26); c = Clip("messer_entnehmen", 7.4, TOPF_AB, info="Topf hinlegen, Hebel zum offenen Schloss, Messer herausziehen")
    c.pos("mixbehaelter", (0, PARK_TOPF), (.9, (292, -10, 60)), (1.6, LAGE), (3.4, LAGE), (4.4, (268, -10, 26)), (7.4, (268, -10, 26)))
    c.rot("mixbehaelter", (.5, [("x", 0), ("z", 0)]), (1.5, [("x", -90), ("z", -28)]), (3.3, [("x", -90), ("z", -28)]), (4.4, [("x", -90), ("z", -152)]), (7.4, [("x", -90), ("z", -152)]))
    c.rot("entriegelungshebel", (2.0, ("z", 0)), (3.0, ("z", 27)), (7.4, ("z", 27))); c.pos("messereinsatz", (4.7, (0, 0, 0)), (6.8, (0, 0, 188)), (7.4, (0, 0, 188))); C += [c, c.umkehr("messer_einsetzen", "Messer von oben einsetzen, Hebel zum geschlossenen Schloss")]
    # Kocheinsatz
    K_AB = (268, -20, -164.5); c = Clip("kocheinsatz_einsetzen", 3.6, {**OFFEN, ("kocheinsatz", "s"): 1})
    c.pos("kocheinsatz", (0, K_AB), (1.0, (240, -10, 100)), (1.9, (0, 0, 100)), (3.0, (0, 0, 0))); c.rot("kocheinsatz_buegel", (0, ("x", 90)), (2.9, ("x", 90)), (3.55, ("x", 0))); C += [c]
    SO = (0, 14.0, 74.2 + 239.6 + 41.5); lift = np.array([0, 0, 112.]); weg = np.array([255, -10, 112.]); ab = np.array([268, -20, -164.5]); sp0 = np.array(SO)
    c = Clip("kocheinsatz_herausheben", 5.6, {**OFFEN, ("kocheinsatz", "s"): 1}, info="Spatelhaken unter den Bügel, senkrecht herausheben")
    c.rot("kocheinsatz_buegel", (0, ("x", 0)), (.8, ("x", 90)), (5.6, ("x", 90))); c.gr("spatel", (.55, 0), (.75, 1)); hk = ("z", 180)
    c.pos("spatel", (.6, sp0 + (0, 26, 90)), (1.35, sp0 + (0, 16, -8)), (1.75, sp0 + (0, 0, -8)), (2.0, sp0), (3.35, sp0 + lift), (4.25, sp0 + weg), (5.0, sp0 + ab), (5.2, sp0 + ab + (0, 0, -8)), (5.6, sp0 + ab + (0, 20, 30)))
    c.rot("spatel", (0, hk)); c.pos("kocheinsatz", (2.0, (0, 0, 0)), (3.35, lift), (4.25, weg), (5.0, ab)); C += [c]
    # Ruehraufsatz
    c = Clip("ruehraufsatz_aufstecken", 3.2, {**OFFEN, ("ruehraufsatz", "s"): 1}, info="auf den Kopf der Messerwelle stecken; nur Stufe 1 bis 4"); c.pos("ruehraufsatz", (0, (225, -60, 120)), (1.2, (0, 0, 120)), (2.7, (0, 0, 0))).rot("ruehraufsatz", (0, ("z", -100)), (1.2, ("z", 0))); C += [c, c.umkehr("ruehraufsatz_abnehmen")]
    C += einfuellen(); C += [umfuellen()]; C += laufen(); C += [dampf(), dampf("dampfgaren")]; C += explosion(); C += dampfgaren(); C += [zubehoer()]
    return C


def einfuellen():
    from teile import fuellgewicht, hoehe
    L = lambda l: fuellgewicht(l); C = []
    def wasser(c, t0, t1, w0, w1):
        c.gr("wasserstrahl", (t0, 0), (t0 + .25, 1), (t1 - .2, 1), (t1, 0)); c.pos("wasserstrahl", (0, (-34, -6, 0))); c.voll((t0 + .2, w0), (t1, w1))
    c = Clip("wasser_einfuellen", 4.0, OFFEN, info="0 auf 1,0 l"); wasser(c, .3, 3.6, L(0), L(1.0)); C += [c]
    def stuecke(c, t0, liter, n0=0):
        rng = np.random.default_rng(3); z = hoehe(liter); o = [f"kuerbis_{i}" for i in range(1, 7)] + [f"kartoffel_{i}" for i in range(1, 5)] + ["zwiebel"]; pl = [(-38, 22), (8, 45), (44, 12), (-14, -30), (30, -38), (-50, -14), (-12, 10), (26, -6), (-34, 50), (48, 40), (2, -56)]
        for i, (n, (x, y)) in enumerate(zip(o, pl)):
            t = t0 + i * .2; k = rng.uniform(-1, 1, 3); st = np.array([x * .55 + 6, y * .5, 330 + 10 * k[0]]); zz = z - 4 + 4 * k[1]; ax = (k[0], k[1], .4)
            c.gr(n, (t, 0), (t + .12, 1)); fall = [(t + f, st + (np.array([x, y, zz]) - st) * np.array([f / .55] * 2 + [(f / .55) ** 2])) for f in np.linspace(0, .55, 7)]
            c.sp[(n, "p")] = fall + [(t + .7, np.array([x, y, zz - 9.])), (t + .95, np.array([x, y, zz + 2.])), (t + 1.25, np.array([x, y, zz]))]; c.lin.add((n, "p")); c.rot(n, (t, (ax, -170 - 60 * k[2])), (t + .55, (ax, 0)))
        return t0 + len(o) * .2 + .8
    c = Clip("gemuese_einfuellen", 4.0, {**OFFEN, ("fluessigkeit", "w"): L(.75)}, info="Kürbis, Kartoffel, Zwiebel; Füllstand steigt"); stuecke(c, .15, 1.05); c.voll((.7, L(.75)), (3.2, L(1.1))); C += [c]
    c = Clip("mehl_einfuellen", 3.0, {**OFFEN, ("fluessigkeit", "w"): L(.5)}); c.gr("mehl", (.2, 0), (.35, 1), (2.5, 1), (2.65, 0)); z = hoehe(.5) + 4; c.sp[("mehl", "p")] = []; 
    for i in range(4): a = .2 + i * .62; c.sp[("mehl", "p")] += [(a, np.array([0, 0, 262.])), (a + .6, np.array([0, 0, z]))]
    c.lin.add(("mehl", "p")); c.voll((.6, L(.5)), (2.6, L(.7))); C += [c]
    c = Clip("zutaten_einfuellen", 8.0, OFFEN, info="Wasser, dann Gemüse: 0 auf 1,1 l"); wasser(c, .3, 3.3, L(0), L(.75)); stuecke(c, 3.6, 1.05); c.voll((.5, L(0)), (3.3, L(.75)), (4.2, L(.75)), (6.6, L(1.1))); C += [c]
    return C


def kreisen(c, stueck, dauer, umdr=1):
    """Stuecke kreisen ohne Eigendrehung um die Topfachse: stueck = {name: (x, y, z, groesse)}"""
    for n, (x, y, z, s) in stueck.items():
        r, a = np.hypot(x, y), np.arctan2(y, x); ts = np.linspace(0, dauer, 12 * umdr + 1); w = 2 * np.pi * umdr * ts / dauer
        c.sp[(n, "p")] = [(t, np.array([r * np.cos(a + q), r * np.sin(a + q), z])) for t, q in zip(ts, w)]; c.lin.add((n, "p"))
        c.grund[(n, "s")] = s


def laufen():
    from teile import fuellgewicht, hoehe
    C = []; T = [*[f"kuerbis_{i}" for i in range(1, 7)], *[f"kartoffel_{i}" for i in range(1, 5)], "zwiebel"]
    c = Clip("ruehren", 4.0, {("fluessigkeit", "w"): fuellgewicht(1.1)}, True, "Schleife: Linkslauf Stufe 1, 1,1 l Inhalt, Deckel zu")
    pl = [(-38, 22), (8, 45), (44, 12), (-14, -30), (30, -38), (-50, -14), (-12, 10), (26, -6), (-34, 50), (48, 40), (2, -56)]
    kreisen(c, {n: (x, y, hoehe(1.1) - 4 + (i % 3 - 1) * 2.5, 1) for i, (n, (x, y)) in enumerate(zip(T, pl))}, 4.0); c.rot("messereinsatz", *[(i / 2, ("z", 90 * i)) for i in range(9)], linear=True); C += [c]
    c = Clip("anbraten", 4.0, {}, True, "Schleife: Stufe 1, kleine Stücke am Topfboden, Deckel zu"); st = {}
    for i, n in enumerate(T):  # je drei Stuecke in einer Luecke zwischen den Klingen (Klingen bei 12, 108, 192, 288 Grad)
        g, k = divmod(i, 3); a = np.radians((60, 150, 240, 330)[g] + (-14, 14, 0)[k]); q = (54, 54, 34)[k]; st[n] = (q * np.cos(a), q * np.sin(a), 112.5 if n != "zwiebel" else 114, .55)
    kreisen(c, st, 4.0); c.rot("messereinsatz", *[(i, ("z", 90 * i)) for i in range(5)], linear=True); C += [c]
    for n, s in (("messer_rechtslauf", -1), ("messer_linkslauf", 1)):
        c = Clip(n, 1.0, ZU, True, "Schleife, 1 Umdrehung/s bei geschlossenem Deckel; Tempo über timeScale"); r = [(i / 4, ("z", s * 90 * i)) for i in range(5)]; c.rot("messereinsatz", *r, linear=True); c.rot("ruehraufsatz", *r, linear=True); C += [c]
    return C


def umfuellen():
    """Topf aus dem Geraet heben und ueber die Schnaupe in eine Schuessel giessen; die Schnaupe bleibt dabei am selben Fleck."""
    from teile import SCHUESSEL, fuellgewicht
    c = Clip("umfuellen", 6.4, {**OFFEN, ("schuessel", "s"): 1, ("fluessigkeit", "w"): fuellgewicht(.75)}, info="Deckel ab, Topf herausheben, in eine Schüssel gießen")
    L = np.array([SCHUESSEL[0] + 2, SCHUESSEL[1], 206.]); schnaupe = np.array([95., 0, 178]); basis = np.array([0, M.TOPF_Y, M.Z_FUSS]); wi = lambda t: float(np.interp(t, [2.9, 3.4, 4.6, 5.1], [0, 1, 2, 2]))
    win = lambda t: 55 + 27 * weich((t - 2.9) / .7) + 32 * weich((t - 3.5) / 1.4) if t < 5.0 else 114 - 59 * weich((t - 5.0) / .6)
    ts = np.arange(2.9, 5.61, .1); p = [(t, L - rotmat("y", win(t)) @ schnaupe - basis) for t in ts]; H = np.array([165, -20, 215.])
    c.pos("mixbehaelter", (.1, (0, 0, 0)), (1.3, (0, 0, 195)), (2.1, H)); vor = [(t, c.wert(("mixbehaelter", "p"), t)) for t in np.arange(0, 2.11, .1)]
    ein = [(t, H + (p[0][1] - H) * weich((t - 2.1) / .8)) for t in np.arange(2.2, 2.89, .1)]; E = np.array([185, -20, 215.]); aus = [(t, p[-1][1] + (E - p[-1][1]) * weich((t - 5.6) / .8)) for t in np.arange(5.7, 6.41, .1)]
    c.sp[("mixbehaelter", "p")] = vor + ein + p + aus; c.lin.add(("mixbehaelter", "p"))
    c.sp[("mixbehaelter", "r")] = [(0, [("y", 0)]), (2.1, [("y", 0)])] + [(t, [("y", 55 * weich((t - 2.1) / .8))]) for t in np.arange(2.2, 2.89, .1)] + [(t, [("y", win(t))]) for t in ts] + [(t, [("y", 55 * (1 - weich((t - 5.6) / .8)))]) for t in np.arange(5.7, 6.41, .1)]; c.fein = True
    c.gr("wasserstrahl", (3.2, 0), (3.4, 1.14), (4.7, 1.14), (4.9, 0)); c.pos("wasserstrahl", (0, np.array([L[0] + 4, L[1], 34.]) - (0, M.TOPF_Y, 168)))
    c.voll((3.2, fuellgewicht(.75)), (4.8, fuellgewicht(.03))); c.gr("fluessigkeit", (4.75, 1), (4.85, 0)); c.gr("schuessel_inhalt", (3.35, 0), (3.5, .68), (4.9, 1)); c.pos("schuessel_inhalt", (3.4, (0, 0, 0)), (4.9, (0, 0, 33))); return c


def dampf(name="dampf_aufsteigen"):
    if name == "dampfgaren":
        from teile import fuellgewicht
        c = Clip(name, 3.0, {**OFFEN, ("fluessigkeit", "w"): fuellgewicht(.5), **{(f"dampfgarer_{k}", "s"): 1 for k in ("tief", "flach", "deckel")}}, True, "Schleife: Dampfgaraufsatz statt Deckel, Dampf steigt auf"); hoch = 120
    else: c = Clip(name, 3.0, {**ZU, ("messbecher", "p"): PARK_BECHER}, True, "Schleife; Messbecher abgenommen"); hoch = 0
    for i, (x, d) in enumerate(((-7, 0), (6, 1.0), (0, 2.0)), 1):
        n = f"dampf_{i}"; f = lambda u: (x + 5 * np.sin(u * 5 + i), 0, 58 * u + hoch); g = lambda u: .02 + .98 * np.sin(np.pi * u) ** .8; ts = np.linspace(0, 3, 25); u = ((ts - d) / 3) % 1
        # Sprungstelle der Schleife liegt bei Groesse ~0
        c.sp[(n, "p")] = [(t, np.array(f(q))) for t, q in zip(ts, u)]; c.sp[(n, "s")] = [(t, float(g(q))) for t, q in zip(ts, u)]; c.lin |= {(n, "p"), (n, "s")}
    return c


def explosion():
    from teile import RUEHR_WINKEL
    E = {"messbecher": (0, 0, 74), "deckel": (0, 0, 420), "deckeldichtung": (0, 0, -52), "mixbehaelter": (0, 0, 92), "kocheinsatz": (112, 0, 288), "ruehraufsatz": (-104, 0, 322), "messereinsatz": (0, 0, 196), "messerdichtung": (0, 0, -34), "spatel": (-262, 0, 250), "handyhalter": (238, -60, 0)}
    c = Clip("explosionsansicht", 4.0, ZU, info="alle Teile auseinandergezogen"); 
    for i, (n, v) in enumerate(E.items()):
        if n in ("kocheinsatz", "ruehraufsatz", "spatel", "handyhalter"): c.gr(n, (1.7, 0), (2.3, 1)); c.pos(n, (1.7, np.array(v) + ((0, 0, -30) if n in ("kocheinsatz", "ruehraufsatz") else (0, 0, 0))), (3.2, v))
        else: c.pos(n, (.2 + .08 * i, (0, 0, 0)), (3.4, v))
    c.rot("spatel", (0, ("z", 0))); c.rot("ruehraufsatz", (0, ("z", -RUEHR_WINKEL))); return [c, c.umkehr("zusammenbau")]


def dampfgaren():
    c = Clip("dampfgarer_aufsetzen", 4.6, OFFEN, info="0,5 l Wasser im Topf; statt des Deckels aufsetzen")
    from teile import fuellgewicht
    c.grund[("fluessigkeit", "w")] = fuellgewicht(.5)
    for i, n in enumerate(("dampfgarer_tief", "dampfgarer_flach", "dampfgarer_deckel")): t = .1 + i * 1.3; c.gr(n, (t, 0), (t + .2, 1)); c.pos(n, (t, (0, 0, 190)), (t + 1.5, (0, 0, 0)))
    return [c, c.umkehr("dampfgarer_abnehmen")]


def zubehoer():
    from teile import RUEHR_WINKEL
    c = Clip("zubehoer_ansicht", 1.0, {}, info="Standbild: Zubehör vor dem Gerät ausgelegt")
    P = {"deckel": (-262, 30, -243.6), "messbecher": (524, -170, 29.6), "mixbehaelter": (262, 40, -71.9), "kocheinsatz": (-90, -300, -165.4), "ruehraufsatz": (72, -300, -121.4), "handyhalter": (-300, -200, 0)}
    for n, v in P.items(): c.pos(n, (0, v), (1, v))
    for n in ("kocheinsatz", "ruehraufsatz", "handyhalter", "spatel"): c.gr(n, (0, 1), (1, 1))
    c.pos("spatel", (0, (318, -300, 42)), (1, (318, -300, 42))); c.rot("spatel", (0, [("x", 71), ("z", -62)]), (1, [("x", 71), ("z", -62)])); c.rot("kocheinsatz_buegel", (0, ("x", 90)), (1, ("x", 90)))
    c.rot("ruehraufsatz", (0, ("z", -RUEHR_WINKEL)), (1, ("z", -RUEHR_WINKEL))); return c
