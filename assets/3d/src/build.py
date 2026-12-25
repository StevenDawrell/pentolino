"""Baut models/compact.glb und models/compact-lite.glb (unkomprimiert nach $BAU_CACHE, danach optimize.mjs).

Aufruf:  python build.py [std|lite|beide]
"""
import json, os, subprocess, sys
import numpy as np
HIER = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HIER)
import masse as M, geo, gehaeuse, teile, clips
from glb import Glb, g3, gq, K

TEX = os.path.join(HIER, "..", "textures")
A = json.load(open(f"{TEX}/symbole_atlas.json")); teile.ATLAS.update({k: tuple(v) for k, v in A["felder"].items()}); teile.ATLAS_ASPEKT = A["hoehe"] / A["breite"]
Y0 = M.TOPF_Y


def materialien(g, lite):
    F = lambda c, m=0., r=.5, **k: dict(pbrMetallicRoughness=dict(baseColorFactor=[*c, k.pop("a", 1.0)], metallicFactor=m, roughnessFactor=r), **k)
    atlas = f"{TEX}/symbole_atlas{'_lite' if lite else ''}.webp"; narb = {} if lite else dict(normalTexture=dict(**g.image(f"{TEX}/kunststoff_normal.webp"), scale=.22)); uv = set()
    g.material("gehaeuse_glanz", F((.0105, .0105, .0115), 0, .13)); g.material("gehaeuse_matt", F((.0165, .0165, .0175), 0, .52, **narb)); g.material("kunststoff_matt", F((.0165, .0165, .0175), 0, .55)); g.material("kunststoff_teil", F((.0135, .0135, .0145), 0, .42, doubleSided=True)); g.material("griff", F((.0165, .0165, .0175), 0, .5)); g.material("deckel", F((.021, .021, .0222), 0, .5, **narb)); g.material("hebel", F((.07, .07, .075), 0, .45)); g.material("schalter", F((.02, .02, .021), 0, .35)); g.material("schwarz", F((.002, .002, .002), 0, .8)); g.material("gummi", F((.012, .012, .0125), 0, .78)); g.material("silikon_dunkel", F((.022, .022, .024), 0, .68)); g.material("silikon_hell", F((.34, .35, .37), 0, .62))
    st = F((.74, .735, .725), 1, 1.); 
    if not lite: st["pbrMetallicRoughness"].update(baseColorTexture=g.image(f"{TEX}/edelstahl_farbe.webp"), metallicRoughnessTexture=g.image(f"{TEX}/edelstahl_orm.webp"), baseColorFactor=[.98, .985, 1, 1])
    else: st["pbrMetallicRoughness"].update(roughnessFactor=.3)
    g.material("edelstahl", st); g.material("klinge", F((.74, .735, .72), 1, .24)); g.material("stahl_hell", F((.8, .8, .79), 1, .16)); g.material("glas", F((.0045, .0045, .0055), 0, .045))
    g.material("klarkunststoff", F((.86, .88, .9), 0, .06, a=.17, alphaMode="BLEND", doubleSided=True)); g.material("wasser", F((.62, .82, .95), 0, .05, a=.5, alphaMode="BLEND")); g.material("fluessigkeit", F((.45, .7, .86), 0, .06, a=.72, alphaMode="BLEND", doubleSided=True))
    sy = lambda c, em=None, **k: dict(pbrMetallicRoughness=dict(baseColorFactor=[*c, 1], baseColorTexture=g.image(atlas, True), metallicFactor=0, roughnessFactor=.6), alphaMode="BLEND", **k)
    for n, c in (("beschriftung", (.62, .62, .62)), ("beschriftung_dunkel", (.05, .05, .05))): g.material(n, sy(c))
    g.material("beschriftung_hell", F((.62, .62, .62), 0, .6))
    for t in ("menue", "turbo", "waage", "linkslauf", "temperatur", "zeit", "geschwindigkeit", "auf", "ab", "start_stop", "kochmuetze"):
        g.material(f"taste_{t}", sy((.85, .88, .92), emissiveFactor=[.55, .6, .68])); uv.add(f"taste_{t}")
    g.material("keramik", F((.78, .76, .71), 0, .32)); g.material("schalter_licht", sy((.62, .62, .62))); uv.add("schalter_licht")
    d = g.image(f"{TEX}/display_bereit.webp", True); g.material("display", dict(pbrMetallicRoughness=dict(baseColorFactor=[.02, .02, .02, 1], metallicFactor=0, roughnessFactor=.12), emissiveTexture=d, emissiveFactor=[1, 1, 1]))
    for n, c, r in (("kuerbis", (.87, .28, .03), .55), ("kartoffel", (.86, .66, .27), .6), ("zwiebel", (.86, .84, .72), .4), ("zwiebelschale", (.5, .21, .055), .42), ("zwiebelring", (.62, .66, .42), .5), ("mehl", (.92, .9, .84), .95)): g.material(n, F(c, 0, r))
    g.material("dampf", dict(pbrMetallicRoughness=dict(baseColorFactor=[1, 1, 1, .85], baseColorTexture=g.image(f"{TEX}/dampf.webp", True), metallicFactor=0, roughnessFactor=1), alphaMode="BLEND", doubleSided=True, extensions=dict(KHR_materials_unlit={})))
    return uv | {"beschriftung", "beschriftung_dunkel", "display", "dampf"} | (set() if lite else {"edelstahl", "gehaeuse_matt", "deckel"})


def bauen(lite=False):
    teile.LITE = lite; g = Glb(); uv = materialien(g, lite); G = gehaeuse.bauen(7300 if lite else 44000); T = {}
    for f in (teile.topf, teile.fluessigkeit, teile.deckel, teile.messbecher, teile.messer, teile.kocheinsatz, teile.ruehraufsatz, teile.spatel, teile.aufnahme, teile.ueberlauf, teile.schalter, teile.fuesse, teile.kabel, teile.handyhalter, teile.dampfgarer, teile.zutaten, teile.schuessel, teile.dampf, teile.tasten, teile.bedienfeld, teile.kappe_pfeil): T.update(f())
    ach = lambda z: (0, Y0, z); piv = {"compact": (0, 0, 0)}; basis = {}
    def n(name, prims, p, parent="compact", sicht=True, **ex):
        piv[name] = p; e = dict(ex)
        if not sicht: e["startSichtbar"] = False
        g.node(name, prims, p, parent, piv.get(parent, (0, 0, 0)), None if sicht else 1e-4, None, e or None, uv); basis[name] = np.subtract(p, piv.get(parent, (0, 0, 0)))
    g.node("compact", [], (0, 0, 0), extras=dict(einheit="m", hinweis="Eigene Konstruktion fuer die Bedienhilfe; unabhaengig vom Hersteller"))
    dunkel = geo.join(G["fuge"], G["fuge2"])
    n("grundgeraet", [(geo.boxuv(G["matt"]), "gehaeuse_matt"), (G["glanz"], "gehaeuse_glanz"), (geo.boxuv(G["kappe"]), "deckel"), (dunkel, "schwarz")], (0, 0, 0))
    for k in ("bedienfeld", "display", "messeraufnahme", "silikonabdeckung", "ueberlauf", "aufnahme_details", "schalter", "schalter_ring", "kappe_pfeil", "kabelaufwicklung", "netzkabel", "netzstecker", *[f"saugfuss_{i}" for i in range(1, 5)], *[t for t in T if t.startswith("taste_")]):
        c = T[k][0][0].pos; n(k, T[k], {"schalter": (104.2, *M.SCHALTER), "messeraufnahme": ach(70), "silikonabdeckung": ach(70)}.get(k, tuple(((c.min(0) + c.max(0)) / 2).round(3))), "grundgeraet")
    n("schalter_licht", T["schalter_licht"], (104.2, *M.SCHALTER), "schalter")
    n("mixbehaelter", T["mixbehaelter"], ach(M.Z_FUSS)); n("entriegelungshebel", T["entriegelungshebel"], ach(77), "mixbehaelter"); n("messereinsatz", T["messereinsatz"], ach(100), "mixbehaelter"); n("messerdichtung", T["messerdichtung"], ach(98), "messereinsatz")
    voll = [teile.fuellgewicht(q / 10) for q in range(0, 16)]; n("fluessigkeit", T["fluessigkeit"], ach(102), "mixbehaelter", False, literZuGewicht=[round(v, 4) for v in voll])
    n("deckel", T["deckel"], ach(M.Z_DECKEL_U)); n("deckeldichtung", T["deckeldichtung"], ach(249), "deckel"); n("messbecher", T["messbecher"], ach(M.Z_DECKEL_O), "deckel")
    n("kocheinsatz", T["kocheinsatz"], ach(246), sicht=False); n("kocheinsatz_buegel", T["kocheinsatz_buegel"], ach(239.6), "kocheinsatz"); n("ruehraufsatz", T["ruehraufsatz"], ach(139.6), sicht=False)
    n("spatel", T["spatel"], (0, 0, 0), sicht=False); n("handyhalter", T["handyhalter"], (0, 0, 0), sicht=False)
    n("schuessel", T["schuessel"], (*teile.SCHUESSEL, 0), sicht=False); n("schuessel_inhalt", T["schuessel_inhalt"], (*teile.SCHUESSEL, 17), sicht=False)
    for k in ("dampfgarer_tief", "dampfgarer_flach", "dampfgarer_deckel"): n(k, T[k], ach(246), sicht=False)
    for k in [k for k in T if k[:4] in ("kuer", "kart", "zwie")]: T[k] = [(m, a) for m, a in T[k]]; n(k, T[k], (0, 0, 0), sicht=False); setze(g, k, ach(0), basis)
    n("wasserstrahl", [(T["wasserstrahl"][0][0], "wasser")], (0, 0, 0), sicht=False); setze(g, "wasserstrahl", ach(168), basis); n("mehl", T["mehl"], (0, 0, 0), sicht=False); setze(g, "mehl", ach(0), basis)
    for i in range(1, 4): n(f"dampf_{i}", T[f"dampf_{i}"], (0, 0, 0), sicht=False); setze(g, f"dampf_{i}", ach(262), basis)
    info = animieren(g, basis); ziel = os.path.join(geo.CACHE, "lite.glb" if lite else "std.glb"); g.save(ziel)
    print(f"{'Lite' if lite else 'Standard'}: {sum(len(m.tri) for v in list(T.values()) for m, _ in v) + sum(len(m.tri) for m in G.values())} Dreiecke, roh {os.path.getsize(ziel) / 1e6:.2f} MB"); return info


def setze(g, name, p, basis): g.j["nodes"][g.nix[name]]["translation"] = (g3(np.array(p, float)) * K).tolist(); basis[name] = np.array(p, float)


def animieren(g, basis):
    A = clips.alle(); alle = sorted({n for c in A for n, _ in c.sp} | set(clips.AUS)); info = []
    dreh = {n for c in A for n, k in c.sp if k == "r"}; wandert = {n for c in A for n, k in c.sp if k == "p"} | {k[0] for c in A for k in c.grund if k[1] == "p"}; sicht = set(clips.AUS)
    for c in A:
        ts = np.arange(0, round(c.d * clips.FPS) + 1) / clips.FPS; kan = []
        def spur(n, k, ruhe):
            if (n, k) in c.sp: return np.array([np.atleast_1d(c.wert((n, k), t)) for t in ts])
            return np.array([np.atleast_1d(c.grund.get((n, k), ruhe))] * 2, float)
        for n in alle:
            if n in wandert:
                v = spur(n, "p", (0, 0, 0)); v = g3(v + basis[n]) * K; t = ts if len(v) > 2 else ts[[0, -1]]; t, v = clips.duenn(t, v, 2e-3 if teile.LITE else 2.5e-4); kan.append((n, "translation", t, v))
            if n in dreh:
                v = spur(n, "r", np.array([0, 0, 0, 1.])); v = np.array([gq(q) for q in v]); t = ts if len(v) > 2 else ts[[0, -1]]
                for i in range(1, len(v)): v[i] *= 1 if v[i] @ v[i - 1] >= 0 else -1
                if (n, "r") in c.lin and not getattr(c, "fein", False): i = [int(round(a * clips.FPS)) for a, _ in c.sp[(n, "r")]]; t, v = ts[i], v[i]
                else: t, v = clips.duenn(t, v, 7e-3 if teile.LITE else 1.2e-3)
                kan.append((n, "rotation", t, v))
            if n in sicht: v = np.maximum(spur(n, "s", clips.AUS[n]), 1e-4) * np.ones(3); t = ts if len(v) > 2 else ts[[0, -1]]; t, v = clips.duenn(t, v, 2e-2 if teile.LITE else 4e-3); kan.append((n, "scale", t, v))
        v = spur("fluessigkeit", "w", 0.0); t = ts if len(v) > 2 else ts[[0, -1]]; t, v = clips.duenn(t, v, 1e-3); kan.append(("fluessigkeit", "weights", t, v[:, 0]))
        # Unveraenderte Spuren weglassen, wenn sie der Ruhelage des Knotens entsprechen (three.js stellt sie beim Stoppen selbst wieder her)
        def ruht(n, p, v):
            nd = g.j["nodes"][g.nix[n]]; r = dict(translation=nd["translation"], rotation=[0, 0, 0, 1], scale=nd.get("scale", [1, 1, 1]), weights=0.0)[p]; return np.abs(np.asarray(v) - np.asarray(r)).max() < 1.5e-4
        kan = [q for q in kan if not ruht(q[0], q[1], q[3])]; g.clip(c.name, kan, dict(schleife=c.schleife, info=c.info)); info.append(dict(name=c.name, dauer=c.d, schleife=c.schleife, info=c.info))
    return info


if __name__ == "__main__":
    was = sys.argv[1] if len(sys.argv) > 1 else "beide"; os.makedirs(geo.CACHE, exist_ok=True)
    for w in (("std", "lite") if was == "beide" else (was,)): info = bauen(w == "lite")
    json.dump(info, open(os.path.join(geo.CACHE, "clips.json"), "w"), ensure_ascii=False, indent=1)
