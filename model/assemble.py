"""Put all parts together in body units. Returns list of dict(name,V,F,...)"""

import numpy as np
from geom import *
from geom import load_sdf
from body_parts import *
from face_parts import Face, eye_parts, nose_part
from head import eye_outer

K = 1.67
OFF = np.array([0, 0.953, 0.05])  # body units -> model units (metres-like, 3.2 high)


def to_model(V):
    return (V + OFF) * K


def h2b(V):
    return V * HS + HT


def grad_normals(g, D, V, s=1.0):
    from scipy import ndimage as ndi

    E = ndi.gaussian_filter(D, s) if s > 0 else D
    G = np.gradient(E, g.h)
    n = np.stack([g.sample(a.astype(np.float32), V) for a in G], -1)
    return n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-9)


SHOE_YAW = np.radians(15)


def shoe_flat(V):
    """take the strong toe spring out of the sculpt: the sole stands flat on the ground"""
    z = V[:, 2]
    b = np.interp(
        z,
        [-0.95, -0.85, -0.6, -0.3, 0, 0.2, 0.4, 0.6, 0.75, 0.88, 0.95],
        [-0.56, -0.59, -0.585, -0.545, -0.525, -0.505, -0.47, -0.43, -0.39, -0.34, -0.28],
    )
    t = np.interp(z, [-0.95, -0.85, 0.5, 0.75, 0.88, 0.95], [-0.56, -0.59, -0.59, -0.572, -0.535, -0.485])
    return np.c_[V[:, 0], V[:, 1] + t - b, z]


def shoe_place(V, s):
    q = shoe_flat(V) * SH
    q = q - [0, -0.6 * SH, -0.5 * SH]
    c, sn = np.cos(SHOE_YAW), np.sin(SHOE_YAW)
    x = q[:, 0] * c + q[:, 2] * sn
    z = -q[:, 0] * sn + q[:, 2] * c
    return np.c_[(x + 0.183) * s, q[:, 1] - 0.953, z - 0.082]


def parts(budget=dict(head=15200, jacket=10400, pants=2500, tail=4300, neck=2000, shoe=3450)):
    P = []
    g, D = load_sdf('head_final')
    v, f = g.mesh(D)
    v, f = keep_largest(v, f)
    m = v[f].mean(1)[:, 1] > -2
    v, f = decimate(v, f[m], budget['head'], 3)
    fc = Face()
    from curves import poly_sd

    N = grad_normals(g, D, v)
    sd = np.minimum(poly_sd(v[:, 0], v[:, 1], eye_outer()), poly_sd(-v[:, 0], v[:, 1], eye_outer()))
    k = (sd < -0.003) & (v[:, 2] > 0.05)
    v[k, 2] = np.minimum(
        v[k, 2], fc.z(v[k, :2]) - 0.012 * np.clip(-sd[k] / 0.012, 0, 1)
    )  # nothing of it may show through a shut eye
    P.append(dict(name='head', V=h2b(v), F=f, N=N, hu=v))
    ep, eye = eye_parts(fc)
    for s in (1, -1):
        for p in ep:
            V = p['V'] * [s, 1, 1]
            F = p['F'] if s > 0 else p['F'][:, ::-1]
            N = vnormals(V, F) if p['name'] != 'lid' else fc.n(p['V'][:, :2]) * [s, 1, 1]
            P.append(
                dict(
                    p, V=h2b(V), F=F, N=N, hu=V, side=s, morph={k: d * [s, 1, 1] * HS for k, d in p['morph'].items()}
                )
            )
    v, f = nose_part()
    P.append(dict(name='nose', V=h2b(v), F=f, N=vnormals(v, f), hu=v))
    for n, fn in (('neck', neck), ('pants', pants), ('tail', tail)):
        g, D = fn()
        v, f = g.mesh(D)
        v, f = keep_largest(v, f)
        v, f = decimate(v, f, budget[n])
        if n == 'pants':
            v, f = refine(
                v, f, lambda q: np.where((np.abs(q[:, 1] + 0.60) < 0.085) | (q[:, 1] > -0.47), 0.036, 9.0), onto(g, D)
            )
        if n == 'tail':
            d = np.min(
                [np.linalg.norm(v - q, axis=1) for q, _ in tail_tips()]
                + [np.linalg.norm(v - tail_curve()[0][-1], axis=1)],
                0,
            )
            v = relax(v, f, np.clip((d - 0.05) / 0.05, 0, 1), onto(g, D), 8)
        N = grad_normals(g, D, v, 2.0 if n == 'tail' else 1.0)
        tips = []
        if n == 'tail':
            for q, d in tail_tips():
                i = np.argmin(((v - q) ** 2).sum(1))
                v[i], N[i] = q, d
                tips.append(i)
        P.append(dict(name=n, V=v * HS + NT if n == 'neck' else v, F=f, N=N, hu=v, tips=tips))
        if n == 'tail':  # fur points remember where they point: angle in the plane of the tail, 1-127 below, 128-254 above
            from paint_body import nearest

            c, _, _, _, up, _ = tail_frame()
            i = nearest(v, c)
            out = np.c_[[np.interp(i, np.arange(len(c)), up[:, k]) for k in range(3)]].T
            above = ((v - c[np.round(i).astype(int)]) * out).sum(1) > 0
            out[~above] *= -1
            angle = np.arctan2(out[:, 1], out @ TE) % (2 * np.pi)
            on = g.sample(tail(points=False)[1], v) > 0.006
            P[-1]['rim'] = np.where(on, (1 + 127 * above + 126 * angle / (2 * np.pi)) / 255, 0)
    g, D = load_sdf('jacket_final')
    v, f = g.mesh(D)
    v, f = keep_largest(v, f)
    v, f = decimate(v, f, budget['jacket'])
    from rig import XS
    from paint_body import nearest

    A, L = arm_axis()
    arcs = lambda q: np.interp(nearest(np.c_[-np.abs(q[:, 0]), q[:, 1:]], A), np.arange(len(L)), L)

    def ml(q):
        a = np.abs(q[:, 0])
        s_ = arcs(q)
        near = (np.abs(a - XS(q[:, 1])) < 0.075) & (q[:, 1] > -0.05) & (q[:, 1] < 0.27)
        el = (a > 0.27) & (np.abs(s_ - 0.25) < 0.09)
        return np.where(near, 0.0225, np.where(el, 0.031, 9.0))

    pj = onto(g, D)
    v, f = refine(v, f, ml, pj)
    v = relax(
        v,
        f,
        np.clip((0.085 - np.abs(np.abs(v[:, 0]) - XS(v[:, 1]))) / 0.02, 0, 1) * (v[:, 1] > -0.05) * (v[:, 1] < 0.25),
        pj,
    )
    P.append(dict(name='jacket', V=squash(v), raw=v, F=f, N=grad_normals(g, D, v)))
    v, f = zip_pull()
    P.append(dict(name='pull', V=squash(v), F=f, N=vnormals(v, f), loc=v))
    v, f = shoe()
    v0, f0 = v, f
    v, f = decimate(v, f, budget['shoe'])
    from scipy.spatial import cKDTree

    N0 = vnormals(v0, f0)
    N = N0[cKDTree(v0).query(v)[1]]
    for s in (1, -1):
        V = shoe_place(v, s)
        q = np.c_[v, np.zeros(len(v))]
        nn = shoe_place(v + N * 1e-3, s) - V
        nn /= np.linalg.norm(nn, axis=1, keepdims=True)
        P.append(dict(name='shoe', side=s, V=V, F=f if s > 0 else f[:, ::-1], N=nn, loc=v))
    p, R = hand_frame()
    hp = [('glove', *glove(), None), ('band', *wristband(), None), ('forearm', *forearm(), None)] + [
        (n, v, f, t) for n, v, f, t in fingers()
    ]
    for s in (1, -1):
        for n, v, f, t in hp:
            V = (p + v @ R.T) * [s, 1, 1]
            F = f if s > 0 else f[:, ::-1]
            P.append(dict(name=n, side=s, V=V, F=F, N=vnormals(V, F), loc=v, t=t))
    for p in P:
        if p['name'] in ('head', 'neck', 'pants', 'tail', 'jacket', 'shoe'):
            p['V'] = unfold(p['V'], p['F'], p['N'], p.get('tips', []))
    for p in P:  # normals that disagree with the faces around them are replaced
        if p['name'] == 'lid':
            continue  # the lids keep the smooth normals of the face, open or shut
        f = vnormals(p['V'], p['F'])
        n = p['N'] / np.maximum(np.linalg.norm(p['N'], axis=1, keepdims=True), 1e-9)
        bad = ~((n * f).sum(1) > 0.35)
        bad[p.get('tips', [])] = False
        n[bad] = f[bad]
        p['N'] = n
    for p in P:
        p['tip'] = tipness(p['V'], p['F'])
    return P, eye


def unfold(V, F, N, keep=(), rounds=40):
    """triangles that decimation left folded over are pulled flat again: moved towards the middle of their neighbours"""
    from scipy import sparse

    e = np.vstack([F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]])
    e = np.vstack([e, e[:, ::-1]])
    A = sparse.coo_matrix((np.ones(len(e)), (e[:, 0], e[:, 1])), shape=(len(V), len(V))).tocsr()
    g = np.maximum(np.asarray(A.sum(1)).ravel(), 1)[:, None]
    V = V.copy()
    m = N[F].mean(1)
    free = ~np.isin(F, list(keep)).any(1)
    for _ in range(rounds):
        f = ((np.cross(V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]]) * m).sum(1) < 0) & free
        if not f.any():
            break
        i = np.unique(F[f])
        V[i] = (0.4 * V + 0.6 * (A @ V) / g)[i]
    return V


def hollow(V, F, N):
    """how concave the surface is around each vertex (0 flat or bulging, 1 deep crease)"""
    from scipy import sparse

    e = np.vstack([F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]])
    e = np.vstack([e, e[:, ::-1]])
    d = V[e[:, 1]] - V[e[:, 0]]
    l = np.maximum(np.linalg.norm(d, axis=1), 1e-9)
    c = (N[e[:, 0]] * d).sum(1) / l
    n = len(V)
    s = np.bincount(e[:, 0], c, n) / np.maximum(np.bincount(e[:, 0], minlength=n), 1)
    A = sparse.coo_matrix((np.ones(len(e)), (e[:, 0], e[:, 1])), shape=(n, n)).tocsr()
    g = np.maximum(np.asarray(A.sum(1)).ravel(), 1)
    for _ in range(2):
        s = 0.5 * s + 0.5 * (A @ s) / g
    return s


def spread(F, n, w, it=3):
    from scipy import sparse

    e = np.vstack([F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]])
    e = np.vstack([e, e[:, ::-1]])
    A = sparse.coo_matrix((np.ones(len(e)), (e[:, 0], e[:, 1])), shape=(n, n)).tocsr()
    g = np.maximum(np.asarray(A.sum(1)).ravel(), 1)
    for _ in range(it):
        w = 0.5 * w + 0.5 * (A @ w) / g
    return w


def tipness(V, F):
    """1 on flat ground, larger where the faces around a vertex point apart (fur tips): the ink line needs a longer reach there"""
    fn = np.cross(V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]])
    fn /= np.maximum(np.linalg.norm(fn, axis=1, keepdims=True), 1e-12)
    A = np.zeros_like(V)
    c = np.zeros(len(V))
    for i in range(3):
        np.add.at(A, F[:, i], fn)
        np.add.at(c, F[:, i], 1)
    k = np.linalg.norm(A, axis=1) / np.maximum(c, 1)
    return np.clip(1 / np.maximum(k, 0.4), 1, 1.45)


def occlusion(P, rays=96, reach=0.30, skip=('lid', 'lash', 'sclera', 'iris', 'brow')):
    """soft contact shadow per vertex (embree), bind pose"""
    import trimesh
    from trimesh.ray.ray_pyembree import RayMeshIntersector

    use = [p for p in P if p['name'] not in ('iris', 'lash')]
    o = np.cumsum([0] + [len(p['V']) for p in use])
    m = trimesh.Trimesh(
        np.vstack([p['V'] for p in use]), np.vstack([p['F'] + o[i] for i, p in enumerate(use)]), process=False
    )
    R = RayMeshIntersector(m)
    u = (np.arange(rays) + 0.5) / rays
    f = np.arange(rays) * 2.399963
    loc = np.c_[np.sqrt(u) * np.cos(f), np.sqrt(u) * np.sin(f), np.sqrt(1 - u)]
    for p in P:
        if p['name'] in skip:
            p['ao'] = np.ones(len(p['V']))
            continue
        N = p['N']
        h = np.where(np.abs(N[:, :1]) < 0.8, [[1.0, 0, 0]], [[0, 1.0, 0]])
        t = np.cross(N, h)
        t /= np.linalg.norm(t, axis=1, keepdims=True)
        b = np.cross(N, t)
        D = (
            loc[None, :, 0, None] * t[:, None]
            + loc[None, :, 1, None] * b[:, None]
            + loc[None, :, 2, None] * N[:, None]
        ).reshape(-1, 3)
        O = np.repeat(p['V'] + N * 0.004, rays, 0)
        q, ri, _ = R.intersects_location(O, D, multiple_hits=False)
        d = np.linalg.norm(q - O[ri], axis=1)
        w = np.zeros(len(O))
        w[ri] = np.clip(1 - d / reach, 0, 1)
        a = 1 - w.reshape(-1, rays).mean(1)
        n = len(a)
        e = np.vstack([p['F'][:, [0, 1]], p['F'][:, [1, 2]], p['F'][:, [2, 0]]])
        from scipy import sparse

        A = sparse.coo_matrix(
            (np.ones(len(e) * 2), (np.r_[e[:, 0], e[:, 1]], np.r_[e[:, 1], e[:, 0]])), shape=(n, n)
        ).tocsr()
        dg = np.maximum(np.asarray(A.sum(1)).ravel(), 1)
        for _ in range(3):
            a = 0.5 * a + 0.5 * (A @ a) / dg
        if p['name'] == 'head':  # the recess behind the lids must not darken the skin around the eyes
            from curves import poly_sd

            h = p['hu']
            sd = np.minimum(poly_sd(h[:, 0], h[:, 1], eye_outer()), poly_sd(-h[:, 0], h[:, 1], eye_outer()))
            w = np.clip((0.075 - sd) / 0.05, 0, 1) * (h[:, 2] > 0.05)
            a = a * (1 - w) + w
        p['ao'] = a
