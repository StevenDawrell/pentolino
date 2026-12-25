"""Kleiner GLB-Schreiber: Netze (mm, Z oben) -> glTF 2.0 (m, Y oben, Vorderseite +Z)."""
import json, struct
import numpy as np

K = 0.001
def g3(p): p = np.asarray(p, float); return np.stack([p[..., 0], p[..., 2], -p[..., 1]], -1)
def gq(q): return [q[0], q[2], -q[1], q[3]]      # Quaternion (x,y,z,w)


class Glb:
    def __init__(s): s.bin = bytearray(); s.j = dict(asset=dict(version="2.0", generator="Pentolino assets/3d/src/build.py"), scene=0, scenes=[dict(nodes=[])], nodes=[], meshes=[], materials=[], accessors=[], bufferViews=[], buffers=[], animations=[], textures=[], images=[], samplers=[dict(magFilter=9729, minFilter=9987, wrapS=10497, wrapT=10497), dict(magFilter=9729, minFilter=9987, wrapS=33071, wrapT=33071)]); s.nix = {}; s.mix = {}; s.tix = {}
    def view(s, data, target=None):
        while len(s.bin) % 4: s.bin.append(0)
        v = dict(buffer=0, byteOffset=len(s.bin), byteLength=len(data)); s.bin += data
        if target: v["target"] = target
        s.j["bufferViews"].append(v); return len(s.j["bufferViews"]) - 1
    def acc(s, a, typ, ct=5126, target=None, mm=False):
        a = np.asarray(a); a = a.astype({5126: "<f4", 5125: "<u4", 5123: "<u2"}[ct]); d = dict(bufferView=s.view(a.tobytes(), target), componentType=ct, count=len(a), type=typ)
        if mm: d["min"], d["max"] = np.atleast_1d(a.min(0)).tolist(), np.atleast_1d(a.max(0)).tolist()
        s.j["accessors"].append(d); return len(s.j["accessors"]) - 1
    def image(s, path, klemmen=False):
        if path not in s.tix:
            s.j["images"].append(dict(name=path.rsplit("/", 1)[-1].rsplit(".", 1)[0], mimeType="image/webp", bufferView=s.view(open(path, "rb").read()))); i = len(s.j["images"]) - 1
            s.j["textures"].append(dict(sampler=1 if klemmen else 0, extensions=dict(EXT_texture_webp=dict(source=i)))); s.tix[path] = len(s.j["textures"]) - 1; s.ext("EXT_texture_webp", True)
        return dict(index=s.tix[path])
    def ext(s, n, req=False):
        for k in ["extensionsUsed"] + (["extensionsRequired"] if req else []): s.j.setdefault(k, []); n in s.j[k] or s.j[k].append(n)
    def material(s, name, d):
        if name not in s.mix: s.j["materials"].append(dict(name=name, **d)); s.mix[name] = len(s.j["materials"]) - 1; [s.ext(e) for e in d.get("extensions", {})]
        return s.mix[name]
    def node(s, name, prims, pivot, parent=None, eltern_pivot=(0, 0, 0), scale=None, rot=None, extras=None, uvmat=()):
        nd = dict(name=name, translation=(g3(np.subtract(pivot, eltern_pivot)) * K).tolist())
        if scale is not None: nd["scale"] = [scale] * 3
        if rot is not None: nd["rotation"] = gq(rot)
        if extras: nd["extras"] = extras
        if prims:
            P = []; tn = None
            for m, mat in prims:
                at = dict(POSITION=s.acc(g3(m.pos - np.asarray(pivot)) * K, "VEC3", target=34962, mm=True), NORMAL=s.acc(_norm(g3(m.nor)), "VEC3", target=34962))
                if mat in uvmat: at["TEXCOORD_0"] = s.acc(m.uv, "VEC2", target=34962)
                ix = m.tri.reshape(-1); p = dict(attributes=at, indices=s.acc(ix, "SCALAR", 5123 if len(m.pos) < 65535 else 5125, 34963), material=s.mix[mat])
                if m.targets: p["targets"] = [dict(POSITION=s.acc(g3(a) * K, "VEC3", target=34962, mm=True), NORMAL=s.acc(g3(b), "VEC3", target=34962)) for a, b in m.targets]; tn = ["voll"]
                P.append(p)
            me = dict(name=name, primitives=P)
            if tn: me["weights"] = [0.0]; me["extras"] = dict(targetNames=tn)
            s.j["meshes"].append(me); nd["mesh"] = len(s.j["meshes"]) - 1
        s.j["nodes"].append(nd); i = len(s.j["nodes"]) - 1; s.nix[name] = i
        (s.j["nodes"][s.nix[parent]].setdefault("children", []) if parent else s.j["scenes"][0]["nodes"]).append(i); return i
    def clip(s, name, kan, extras=None):
        """kan: [(knoten, pfad, zeiten, werte)]"""
        a = dict(name=name, samplers=[], channels=[]); tc = {}
        for n, p, t, v in kan:
            tk = tuple(np.round(t, 5)); tc.setdefault(tk, None)
            if tc[tk] is None: tc[tk] = s.acc(np.array(t, float), "SCALAR", mm=True)
            a["samplers"].append(dict(input=tc[tk], output=s.acc(np.asarray(v, float), {"translation": "VEC3", "scale": "VEC3", "rotation": "VEC4", "weights": "SCALAR"}[p]), interpolation="LINEAR")); a["channels"].append(dict(sampler=len(a["samplers"]) - 1, target=dict(node=s.nix[n], path=p)))
        if extras: a["extras"] = extras
        s.j["animations"].append(a)
    def save(s, path):
        while len(s.bin) % 4: s.bin.append(0)
        s.j["buffers"] = [dict(byteLength=len(s.bin))]; j = {k: v for k, v in s.j.items() if v not in ([], {})}; t = json.dumps(j, separators=(",", ":")).encode(); t += b" " * (-len(t) % 4)
        with open(path, "wb") as f: f.write(struct.pack("<III", 0x46546C67, 2, 12 + 8 + len(t) + 8 + len(s.bin)) + struct.pack("<II", len(t), 0x4E4F534A) + t + struct.pack("<II", len(s.bin), 0x004E4942) + bytes(s.bin))


def _norm(n): return n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-9)
