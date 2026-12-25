"""Prueft alle Clips auf Durchdringung: bewegte Teile gegen Geraet, Topfwand und Deckel. Liest $BAU_CACHE/std.glb (Argument: lite)."""
import json, os, struct, sys
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import geo, gehaeuse, teile, masse as M
TOL = 1.2  # mm; kleiner als die Netzvereinfachung und die Spaltmasse
b = open(os.path.join(geo.CACHE, (sys.argv[1] if len(sys.argv) > 1 else "std") + ".glb"), "rb").read(); n = struct.unpack("<I", b[12:16])[0]; J = json.loads(b[20:20 + n]); B = b[28 + n:]
def acc(i): a = J["accessors"][i]; v = J["bufferViews"][a["bufferView"]]; t = {5126: "<f4", 5125: "<u4", 5123: "<u2"}[a["componentType"]]; k = {"SCALAR": 1, "VEC2": 2, "VEC3": 3, "VEC4": 4}[a["type"]]; return np.frombuffer(B, t, a["count"] * k, v["byteOffset"] + a.get("byteOffset", 0)).reshape(-1, k).astype(float)
N = J["nodes"]; name = {q["name"]: i for i, q in enumerate(N)}; vater = {c: i for i, q in enumerate(N) for c in q.get("children", [])}
def R(q): x, y, z, w = q; return np.array([[1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)], [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)], [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)]])
def welt(i, P):
    M4 = np.eye(4)
    while i is not None: p = {**dict(translation=[0, 0, 0], rotation=[0, 0, 0, 1], scale=[1, 1, 1]), **{k: N[i][k] for k in ("translation", "rotation", "scale") if k in N[i]}, **P.get(i, {})}; A = np.eye(4); A[:3, :3] = R(p["rotation"]) * np.array(p["scale"]); A[:3, 3] = p["translation"]; M4 = A @ M4; i = vater.get(i)
    return M4
def punkte(i, k=1): return np.vstack([acc(p["attributes"]["POSITION"])[::k] for p in J["meshes"][N[i]["mesh"]]["primitives"]])
zurueck = lambda p: np.c_[p[:, 0], -p[:, 2], p[:, 1]] * 1000  # glTF -> mm, Z oben
def topfwand(p):  # Eindringtiefe in die Edelstahlwand (mm), Topf in Einbaulage
    r = np.hypot(p[:, 0], p[:, 1] - M.TOPF_Y); th = np.arctan2(p[:, 1] - M.TOPF_Y, p[:, 0]); z = p[:, 2]; ok = (z > 109) & (z < 243); aus = teile.r_topf(z); inn = teile.r_innen(z) - teile.sicke(th, z); return np.where(ok, np.minimum(aus - r, r - inn), -9)
MOB = ["mixbehaelter", "deckel", "messbecher", "kocheinsatz", "kocheinsatz_buegel", "ruehraufsatz", "spatel", "messereinsatz", "dampfgarer_tief", "dampfgarer_flach", "dampfgarer_deckel", "handyhalter"]
def flaeche(i, n=40000):  # gleichmaessig verteilte Oberflaechenpunkte
    import trimesh
    return trimesh.util.concatenate([trimesh.Trimesh(acc(p["attributes"]["POSITION"]), acc(p["indices"]).reshape(-1, 3).astype(int), process=False) for p in J["meshes"][N[i]["mesh"]]["primitives"]]).sample(n, seed=1)
from scipy.spatial import cKDTree
KL, RU = cKDTree(flaeche(name["messereinsatz"])), flaeche(name["ruehraufsatz"])  # Fluegel gegen Klingen
V = {m: punkte(name[m], 3) for m in MOB}; boese = 0
for a in J["animations"]:
    dauer = max(J["accessors"][s["input"]]["max"][0] for s in a["samplers"]); worst = {}
    for t in np.arange(0, dauer + 1e-6, 1 / 12):
        P = {}
        for c in a["channels"]:
            if c["target"]["path"] == "weights": continue
            s = a["samplers"][c["sampler"]]; ti = acc(s["input"])[:, 0]; v = acc(s["output"]); w = np.array([np.interp(t, ti, v[:, k]) for k in range(v.shape[1])]); w = w / np.linalg.norm(w) if c["target"]["path"] == "rotation" else w; P.setdefault(c["target"]["node"], {})[c["target"]["path"]] = w
        W = {m: welt(name[m], P) for m in MOB}; Tp = np.linalg.inv(W["mixbehaelter"]); Td = np.linalg.inv(W["deckel"]); T0 = welt(name["mixbehaelter"], {}); D0 = welt(name["deckel"], {})
        for m in MOB:
            if np.linalg.norm(W[m][:3, 0]) < .5: continue
            q = V[m] @ W[m][:3, :3].T + W[m][:3, 3]; p = zurueck(q); e = -gehaeuse.feld(p[:, 0], p[:, 1], p[:, 2]); e = float(np.max(e)); worst.setdefault((m, "Geraet"), []).append((e, t)); worst.setdefault((m, "Tisch"), []).append((float(-p[:, 2].min()), t))
            if m not in ("mixbehaelter",) and not m.startswith("dampfg"):
                x = (np.c_[q, np.ones(len(q))] @ (T0 @ Tp).T)[:, :3]; worst.setdefault((m, "Topfwand"), []).append((float(topfwand(zurueck(x)).max()), t))
            if m in ("mixbehaelter", "ruehraufsatz", "messereinsatz", "spatel"):
                x = zurueck((np.c_[q, np.ones(len(q))] @ (D0 @ Td).T)[:, :3]); worst.setdefault((m, "Deckel"), []).append((float(-teile.deckel_feld(x[:, 0], x[:, 1], x[:, 2]).min()), t))
        if np.linalg.norm(welt(name["schuessel"], P)[:3, 0]) > .5:
            x = zurueck(V["mixbehaelter"] @ W["mixbehaelter"][:3, :3].T + W["mixbehaelter"][:3, 3]); im = np.hypot(x[:, 0] - teile.SCHUESSEL[0], x[:, 1] - teile.SCHUESSEL[1]) < 99; worst.setdefault(("mixbehaelter", "Schuessel"), []).append((float(81 - x[im, 2].min()) if im.any() else -9., t))
        if np.linalg.norm(W["ruehraufsatz"][:3, 0]) > .5:
            x = (np.c_[RU, np.ones(len(RU))] @ (np.linalg.inv(W["messereinsatz"]) @ W["ruehraufsatz"]).T)[:, :3]; worst.setdefault(("ruehraufsatz", "Klingen"), []).append((9. if KL.query(x)[0].min() < 2e-4 else 0., t))
    f = {k: max(v) for k, v in worst.items()}; f = {k: v for k, v in f.items() if v[0] > TOL}; boese += len(f)
    print(f"{a['name']:26s}", "ok" if not f else "  ".join(f"{k[0]}/{k[1]} {v[0]:.1f} mm bei {v[1]:.2f} s" for k, v in f.items()))
print("Durchdringungen:", boese); sys.exit(1 if boese else 0)
