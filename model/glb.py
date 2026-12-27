"""Minimal glTF 2.0 binary writer: skinned mesh, morph targets, textures. Numpy only."""

import json
import struct
import numpy as np

F32, U16, U32, U8 = 5126, 5123, 5125, 5121


class GLB:
    def __init__(s):
        s.b = bytearray()
        s.j = dict(
            asset=dict(version='2.0', generator='rayu-mascot model builder'),
            scene=0,
            scenes=[dict(nodes=[])],
            nodes=[],
            meshes=[],
            accessors=[],
            bufferViews=[],
            materials=[],
            textures=[],
            images=[],
            samplers=[],
            skins=[],
        )

    def view(s, data, target=None, stride=None):
        while len(s.b) % 4:
            s.b.append(0)
        v = dict(buffer=0, byteOffset=len(s.b), byteLength=len(data))
        if target:
            v['target'] = target
        if stride:
            v['byteStride'] = stride
        s.b += data
        s.j['bufferViews'].append(v)
        return len(s.j['bufferViews']) - 1

    def acc(s, A, typ, ct, target=34962, minmax=False, norm=False):
        dt = {F32: np.float32, U16: np.uint16, U32: np.uint32, U8: np.uint8}[ct]
        A = np.ascontiguousarray(A, dt)
        a = dict(bufferView=s.view(A.tobytes(), target), componentType=ct, count=len(A), type=typ)
        if norm:
            a['normalized'] = True
        if minmax:
            a['min'] = [float(x) for x in A.reshape(len(A), -1).min(0)]
            a['max'] = [float(x) for x in A.reshape(len(A), -1).max(0)]
        s.j['accessors'].append(a)
        return len(s.j['accessors']) - 1

    def sparse(s, D, minmax=True):
        """vec3 delta accessor that stores only the moved vertices"""
        D = np.asarray(D, np.float32)
        I = np.where(np.abs(D).max(1) > 1e-7)[0]
        if len(I) == 0:
            I = np.array([0])
        ct, dt = (U16, np.uint16) if len(D) < 65536 else (U32, np.uint32)
        a = dict(
            componentType=F32,
            count=len(D),
            type='VEC3',
            sparse=dict(
                count=len(I),
                indices=dict(bufferView=s.view(I.astype(dt).tobytes()), componentType=ct),
                values=dict(bufferView=s.view(D[I].tobytes())),
            ),
        )
        if minmax:
            a['min'] = [float(min(x, 0)) for x in D.min(0)]
            a['max'] = [float(max(x, 0)) for x in D.max(0)]
        s.j['accessors'].append(a)
        return len(s.j['accessors']) - 1

    def image(s, data, mime, name):
        s.j['images'].append(dict(bufferView=s.view(data), mimeType=mime, name=name))
        if not s.j['samplers']:
            s.j['samplers'].append(dict(magFilter=9729, minFilter=9987, wrapS=33071, wrapT=33071))
        s.j['textures'].append(dict(source=len(s.j['images']) - 1, sampler=0))
        return len(s.j['textures']) - 1

    def save(s, p):
        while len(s.b) % 4:
            s.b.append(0)
        s.j['buffers'] = [dict(byteLength=len(s.b))]
        j = {k: v for k, v in s.j.items() if v != []}
        t = json.dumps(j, separators=(',', ':')).encode()
        t += b' ' * (-len(t) % 4)
        open(p, 'wb').write(
            struct.pack('<4sII', b'glTF', 2, 12 + 8 + len(t) + 8 + len(s.b))
            + struct.pack('<I4s', len(t), b'JSON')
            + t
            + struct.pack('<I4s', len(s.b), b'BIN\0')
            + bytes(s.b)
        )
