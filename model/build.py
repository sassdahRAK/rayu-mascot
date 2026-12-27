"""Builds assets/rayu.glb: python model/build.py [texture size] [paint samples per texel side]

Steps: head field -> jacket field -> parts -> mouth -> skeleton and weights -> atlas and paint -> glb.
The two fields are kept in model/cache/; delete that folder after a change in head.py or jacket.py."""

import io
import json
import os
import sys
import time
import numpy as np
from PIL import Image
from common import OUT, cache
from geom import *
import head
import jacket
import mouth
import paintlib as pl
import rig
from textures import texture, HEADP, DENS
from assemble import *
from glb import *
from body_parts import *

EYE_NAMES = dict(blink='blink', happy='eyeHappy', wide='eyeWide', squint='eyeSquint', sad='eyeSad', stern='eyeStern')


def quat(R):
    from scipy.spatial.transform import Rotation as Ro

    return Ro.from_matrix(R).as_quat()


def calm(p, l, w=0.0225 * 1.5, rounds=16):
    """where neighbouring points cross each other when the ink hull is pushed outwards (folds), the ink gets thinner: no dark specks"""
    V, N, F = to_model(p['V']), p['N'], p['F']
    cr = lambda P: np.cross(P[F[:, 1]] - P[F[:, 0]], P[F[:, 2]] - P[F[:, 0]])
    a = cr(V)
    n = a / np.maximum(np.linalg.norm(a, axis=1, keepdims=True), 1e-12)
    flat = np.min([(n * N[F[:, i]]).sum(1) for i in range(3)], 0) > 0.30
    if p['name'] == 'head':  # hair and ears keep their full lines
        flat &= p['hu'][F, 1].max(1) < 0.30
    l = l.copy()
    n0 = None
    for _ in range(rounds):
        f = (
            (
                (cr(V + N * (w * l)[:, None]) * a).sum(1)
                < (0.35 if p['name'] in ('tail', 'jacket', 'pants') else 0.05) * (a * a).sum(1)
            )
            & flat
            & (l[F].max(1) > 0.02)
        )
        n0 = f.sum() if n0 is None else n0
        if not f.any():
            break
        l[np.unique(F[f])] *= 0.72
    if n0:
        print('  ink folds', p['name'], n0, '->', f.sum())
    return l


def build(res=2048, ss=2, out=OUT, q=93):
    t0 = time.time()
    if not os.path.exists(cache('head_final')):
        head.run()
        print('head', round(time.time() - t0, 1))
    if not os.path.exists(cache('jacket_final')):
        jacket.run()
        print('jacket', round(time.time() - t0, 1))
    P, eye = parts()
    rig.EYE = eye
    fz = np.load(cache('head_fields'))
    fg = Grid(fz['lo'], fz['lo'], float(fz['h']))
    fg.n = np.array(fz['bare'].shape)
    occlusion(P)
    print('parts + ao', round(time.time() - t0, 1))
    hd = mouth.cut(P[0])
    hd['bare'] = fg.sample(fz['bare'].astype(np.float32), hd['hu'])
    hd['hair'] = fg.sample(fz['nohair'].astype(np.float32), hd['hu'])
    hd['tuft'] = fg.sample(fz['notuft'].astype(np.float32), hd['hu'])
    print('mouth cut, lip vertices', len(hd['lip'][0]))
    cv = mouth.cavity(hd)
    tg = mouth.tongue()
    te = mouth.teeth(hd)
    cv['Vuv'] = cv['Vuv'] * HS
    te['Vuv'] = te['Vuv'] * HS
    tg['Vuv'] = tg['Vuv'] * HS
    for m in (cv, tg, te):
        m['V'] = h2b(m['hu'])
        m['N'] = vnormals(m['V'], m['F'])
        m['ao'] = np.ones(len(m['V']))
        m['tip'] = np.ones(len(m['V']))
        P.append(m)
    sh = mouth.mouth_shapes(hd['hu'])
    hd['morph'] = {k: d * HS for k, d in sh.items()}
    cv['morph'] = {
        k: np.tile(d[hd['lip'][0]], (len(mouth.ROWS), 1)) * HS * (1 - cv['fr'][:, None]) for k, d in sh.items()
    }
    te['morph'] = {k: te['along'](d[hd['lip'][0]]) * HS * 0.95 for k, d in sh.items()}
    for p in P:
        if 'morph' in p and p['name'] in ('lid', 'lash'):
            m = {}
            for k, d in p['morph'].items():
                if k == 'blink':
                    m['blinkL' if p['side'] > 0 else 'blinkR'] = d
                else:
                    m[EYE_NAMES[k]] = d
            p['morph'] = m
    from curves import poly_sd

    for p in P:
        p['inkmask'] = (
            pl.ss(0.20, 0.07, hollow(p['V'], p['F'], p['N']))
            if p['name'] in ('head', 'jacket', 'tail', 'pants')
            else np.ones(len(p['V']))
        )
        p['tip'] = np.ones(len(p['V'])) if p['name'] in ('shoe', 'glove', 'band', 'pull', 'jacket') else p['tip']
        p['inkmask'] = spread(p['F'], len(p['V']), p['inkmask'], 4)
        if p['name'] == 'neck':
            x, y = np.abs(p['V'][:, 0]), p['V'][:, 1]
            p['inkmask'] = pl.ss(0.224, 0.208, y) * (1 - pl.ss(0.026, 0.016, x) * pl.ss(0.160, 0.175, y))
        if p['name'] == 'head':
            p['inkmask'] = np.maximum(
                p['inkmask'],
                0.95 * pl.ss(0.006, 0.016, p['hair']) * (p['hu'][:, 1] > 0.38) * (np.abs(p['hu'][:, 0]) < 0.3),
            )
            h = p['hu']
            a = np.abs(h[:, 0])
            sd = np.minimum(poly_sd(h[:, 0], h[:, 1], eye_outer()), poly_sd(-h[:, 0], h[:, 1], eye_outer()))
            p['inkmask'] *= np.where(h[:, 2] > 0.05, pl.ss(0.004, 0.030, sd), 1)
            p['inkmask'] *= np.where(
                (h[:, 2] > 0.30) & (mouth.ang(h) < mouth.ANG_C + 8) & (h[:, 1] < 0.05),
                np.where(p['phi'] < 0, pl.ss(0.024, 0.050, -p['phi']), pl.ss(0.006, 0.022, p['phi'])),
                1,
            )
            p['inkmask'] = np.minimum(p['inkmask'], spread(p['F'], len(a), p['inkmask'], 2) + 0.12)
            tips = np.maximum(pl.ss(0.56, 0.62, a), pl.ss(0.42, 0.48, h[:, 1]))
            p['tip'] = 1 + (p['tip'] - 1) * tips
            p['cheek'] = pl.ss(0.40, 0.47, a) * pl.ss(0.275, 0.24, h[:, 1]) * pl.ss(-0.20, -0.12, h[:, 1])
            p['cheek'] = np.maximum(p['cheek'], pl.ss(0.001, 0.006, p['tuft']) * (h[:, 1] > 0.40) * (a > 0.30))
    J = rig.joints()
    B = {j['name']: i for i, j in enumerate(J)}
    for p in P:
        W = rig.weights(p, B, J)
        W = np.maximum(W, 0)
        W /= np.maximum(W.sum(1, keepdims=True), 1e-9)
        o = np.argsort(-W, axis=1)[:, :4]
        w = np.take_along_axis(W, o, 1)
        w /= w.sum(1, keepdims=True)
        p['jo'], p['we'] = o, w
    print('weights', round(time.time() - t0, 1), 'joints', len(J))
    for p in P:
        p['density'] = DENS[p['name']]
        if p['name'] in ('shoe', 'glove', 'band'):
            p['Nl'] = vnormals(p['loc'], p['F'] if p['side'] > 0 else p['F'][:, ::-1])
    H = [p for p in P if p['name'] in HEADP]
    Bd = [p for p in P if p['name'] not in HEADP]
    G = GLB()
    tr = 0
    info = {}
    for i, (nm, ps) in enumerate((('head', H), ('body', Bd))):
        im = texture(ps, res, res, ss)
        I = Image.fromarray((im * 255 + 0.5).astype(np.uint8))
        b = io.BytesIO()
        I.save(b, 'JPEG', quality=q, subsampling=0, optimize=True)
        tx = G.image(b.getvalue(), 'image/jpeg', 'rayu_' + nm)
        print(nm, 'texture', round(len(b.getvalue()) / 1e3), 'kB', round(time.time() - t0, 1))
        G.j['materials'].append(
            dict(
                name='rayu_' + nm,
                pbrMetallicRoughness=dict(baseColorTexture=dict(index=tx), metallicFactor=0, roughnessFactor=1),
                doubleSided=False,
            )
        )
        cat = lambda f: np.vstack([f(p) for p in ps])
        V = cat(lambda p: to_model(p['V'])[p['vmap']])
        N = cat(lambda p: p['N'][p['vmap']])
        UV = np.vstack([p['uv'] for p in ps])
        o = np.cumsum([0] + [len(p['vmap']) for p in ps])
        F = np.vstack([p['Fuv'] + o[k] for k, p in enumerate(ps)])
        LN = dict(
            neck=0.8,
            shoe=0.72,
            pull=0.7,
            nose=0.6,
            lid=0,
            lash=0,
            sclera=0,
            iris=0,
            brow=0,
            cavity=0,
            tongue=0,
            teeth=0,
            thumb=0.8,
            f0=0.8,
            f1=0.8,
            f2=0.8,
        )
        UN = dict(lash=1, sclera=0.7, iris=0.9, brow=0.6, nose=0.3, cavity=0.85, tongue=0.6, teeth=0.7)
        line = np.concatenate(
            [calm(p, np.clip(p['tip'] * p['inkmask'] * LN.get(p['name'], 1.0) / 1.5, 0, 1))[p['vmap']] for p in ps]
        )
        flag = lambda k: np.concatenate([p.get(k, np.zeros(len(p['V'])))[p['vmap']] for p in ps])
        un = np.concatenate([np.full(len(p['vmap']), UN.get(p['name'], 0.0)) for p in ps])
        jo = cat(lambda p: p['jo'][p['vmap']])
        we = cat(lambda p: p['we'][p['vmap']])
        w8 = np.round(we * 255).astype(int)
        w8[:, 0] += 255 - w8.sum(1)
        jo = np.where(w8 > 0, jo, 0)
        length = np.linalg.norm(N, axis=1, keepdims=True)
        N = np.where(length > 1e-6, N / np.maximum(length, 1e-6), [0, 1.0, 0])
        at = dict(
            POSITION=G.acc(V, 'VEC3', F32, minmax=True),
            NORMAL=G.acc(N, 'VEC3', F32),
            TEXCOORD_0=G.acc(np.round(np.clip(UV, 0, 1) * 65535), 'VEC2', U16, norm=True),
            JOINTS_0=G.acc(jo, 'VEC4', U8),
            WEIGHTS_0=G.acc(w8, 'VEC4', U8, norm=True),
            _FX=G.acc(np.round(np.c_[line, un, flag('cheek'), flag('rim')] * 255), 'VEC4', U8, norm=True),
        )
        pr = dict(
            attributes=at, indices=G.acc(F.reshape(-1), 'SCALAR', U16 if len(V) < 65536 else U32, 34963), material=i
        )
        names = list(dict.fromkeys(k for p in ps for k in p.get('morph', {})))
        side = lambda p: {1: 'L', -1: 'R'}.get(p.get('side'), '')
        m = dict(name='rayu_' + nm, primitives=[pr])
        m['extras'] = dict(parts={p['name'] + side(p): int(o[k]) for k, p in enumerate(ps)})  # first vertex of each part
        if names:
            pr['targets'] = [
                dict(
                    POSITION=G.sparse(
                        cat(
                            lambda p: (
                                K * p['morph'][k][p['vmap']]
                                if k in p.get('morph', {})
                                else np.zeros((len(p['vmap']), 3))
                            )
                        )
                    )
                )
                for k in names
            ]
            m['extras']['targetNames'] = names
            m['weights'] = [0] * len(names)
        G.j['meshes'].append(m)
        tr += len(F)
        info[nm] = dict(vertices=len(V), triangles=len(F), shapes=names)
    M = [to_model(j['p'][None])[0] for j in J]
    nodes = []
    for i, j in enumerate(J):
        par = B[j['parent']] if j['parent'] else None
        R = j['R'] if par is None else J[par]['R'].T @ j['R']
        t = M[i] if par is None else J[par]['R'].T @ (M[i] - M[par])
        n = dict(name=j['name'])
        if np.abs(t).max() > 1e-7:
            n['translation'] = [float(round(v, 6)) for v in t]
        qv = quat(R)
        if abs(abs(qv[3]) - 1) > 1e-7:
            n['rotation'] = [float(v) for v in qv]
        nodes.append(n)
    for i, j in enumerate(J):
        if j['parent']:
            nodes[B[j['parent']]].setdefault('children', []).append(i)
    ib = []
    for i, j in enumerate(J):
        A = np.eye(4)
        A[:3, :3] = j['R'].T
        A[:3, 3] = -j['R'].T @ M[i]
        ib.append(A.T.reshape(-1))
    G.j['skins'].append(
        dict(
            name='rayu_skin',
            joints=list(range(len(J))),
            skeleton=0,
            inverseBindMatrices=G.acc(np.array(ib), 'MAT4', F32, None),
        )
    )
    nj = len(J)
    nodes += [
        dict(name='rayu_head', mesh=0, skin=0),
        dict(name='rayu_body', mesh=1, skin=0),
        dict(name='rayu', children=[0]),
    ]
    G.j['nodes'] = nodes
    G.j['scenes'][0] = dict(name='rayu', nodes=[nj + 2, nj, nj + 1])
    G.save(out)
    info.update(triangles=tr, joints=nj, bytes=os.path.getsize(out))
    print(json.dumps(info)[:700])
    print('saved', out, round(os.path.getsize(out) / 1e6, 2), 'MB', round(time.time() - t0, 1), 's')
    return info


if __name__ == '__main__':
    a = sys.argv[1:]
    build(res=int(a[0]) if a else 2048, ss=int(a[1]) if len(a) > 1 else 2)
