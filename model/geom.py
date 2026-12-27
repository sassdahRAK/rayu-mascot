"""Geometry toolbox: meshes <-> signed distance fields, smoothing, alignment, decimation.
Coordinates everywhere: x = character left, y = up, z = front (same as three.js / glTF)."""

import numpy as np
import fast_simplification
from scipy import ndimage as ndi, sparse
from scipy.spatial import cKDTree
from skimage import measure
from common import cache


def vnormals(V, F):
    a, b, c = V[F[:, 0]], V[F[:, 1]], V[F[:, 2]]
    n = np.cross(b - a, c - a)
    N = np.zeros_like(V)
    for i in range(3):
        np.add.at(N, F[:, i], n)
    return N / np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-12)


def compact(V, F, *attrs):
    used = np.unique(F)
    mp = -np.ones(len(V), int)
    mp[used] = np.arange(len(used))
    return (V[used], mp[F], *[a[used] for a in attrs])


def components(F, n):
    e = np.vstack([F[:, [0, 1]], F[:, [1, 2]]])
    g = sparse.coo_matrix((np.ones(len(e)), (e[:, 0], e[:, 1])), shape=(n, n))
    return sparse.csgraph.connected_components(g, directed=False)[1]


def keep_largest(V, F, k=1, minfaces=0):
    c = components(F, len(V))
    fc = c[F[:, 0]]
    cnt = np.bincount(fc)
    if minfaces:
        keep = np.where(cnt >= minfaces)[0]
    else:
        keep = np.argsort(-cnt)[:k]
    return compact(V, F[np.isin(fc, keep)])


class Grid:
    """Regular grid with isotropic cell size h. Values: signed distance, negative inside."""

    def __init__(s, lo, hi, h):
        s.lo = np.asarray(lo, float)
        s.h = float(h)
        s.n = np.ceil((np.asarray(hi, float) - s.lo) / h).astype(int) + 1

    def axes(s):
        return [s.lo[i] + s.h * np.arange(s.n[i]) for i in range(3)]

    def pts(s):
        X = np.meshgrid(*s.axes(), indexing='ij')
        return np.stack([x.ravel() for x in X], -1)

    def mesh(s, D, level=0.0):
        V, F, _, _ = measure.marching_cubes(D, level)
        V = V * s.h + s.lo
        F = F.astype(np.int64)
        vol = np.einsum('ij,ij->', V[F[:, 0]], np.cross(V[F[:, 1]], V[F[:, 2]]))
        return V, (F if vol > 0 else F[:, ::-1])

    def sample(s, D, P, order=1):
        return ndi.map_coordinates(D, ((P - s.lo) / s.h).T, order=order, mode='nearest')


def mesh_sdf(V, F, g, band=6):
    """Signed distance of a dense closed mesh on grid g (exact near the surface, EDT further away)."""
    N = vnormals(V, F)
    # densify: vertices + face centres
    C = V[F].mean(1)
    fn = N[F].mean(1)
    P = np.vstack([V, C])
    PN = np.vstack([N, fn])
    PN /= np.maximum(np.linalg.norm(PN, axis=1, keepdims=True), 1e-12)
    idx = np.round((P - g.lo) / g.h).astype(int)
    ok = ((idx >= 0) & (idx < g.n)).all(1)
    near = np.zeros(g.n, bool)
    near[tuple(idx[ok].T)] = True
    near = ndi.binary_dilation(near, iterations=band)
    I = np.argwhere(near)
    Q = I * g.h + g.lo
    d, j = cKDTree(P).query(Q, k=6, workers=-1)
    w = 1 / np.maximum(d, 1e-9) ** 2
    w /= w.sum(1, keepdims=True)
    s = ((Q[:, None] - P[j]) * PN[j]).sum(-1)
    sg = np.sign((s * w).sum(1))
    sg[sg == 0] = 1
    pl = np.abs((s * w).sum(1))
    dd = np.where(d[:, 0] < 1.5 * g.h, np.minimum(pl, d[:, 0]), d[:, 0])
    D = np.full(g.n, np.nan, np.float32)
    D[near] = dd * sg
    # sign further away: every far region takes the sign of the near cells it touches
    lab, k = ndi.label(~near)
    rim = near & ndi.binary_dilation(~near)
    sgn = np.sign(np.nan_to_num(D))
    acc = np.zeros(k + 1)
    for ax in range(3):
        for sh in (1, -1):
            r = np.roll(lab, sh, axis=ax)
            m = rim & (r > 0)
            edge = [slice(None)] * 3
            edge[ax] = 0 if sh == 1 else -1
            m[tuple(edge)] = False
            acc += np.bincount(r[m], weights=sgn[m], minlength=k + 1)
    out = acc > 0
    out[0] = False
    far_out = out[lab]
    far_in = ~near & ~far_out
    e1 = ndi.distance_transform_edt(~near) * g.h + band * g.h
    D[far_out] = e1[far_out]
    D[far_in] = -e1[far_in]
    return D


def smin(a, b, k):
    return np.minimum(a, b) - np.maximum(k - np.abs(a - b), 0) ** 2 / (4 * k) if k > 0 else np.minimum(a, b)


def smax(a, b, k):
    return -smin(-a, -b, k)


def decimate(V, F, target, agg=5):
    v, f = fast_simplification.simplify(V.astype(np.float32), F.astype(np.int32), target_count=int(target), agg=agg)
    return np.asarray(v, float), np.asarray(f, np.int64)


def refine(V, F, maxlen, project=None, it=3):
    """split every edge longer than maxlen(midpoints) -> array; neighbours stay stitched. New vertices go through project()"""
    for _ in range(it):
        e = np.sort(np.vstack([F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]]), axis=1)
        u, inv = np.unique(e, axis=0, return_inverse=True)
        inv = inv.reshape(-1)
        mid = 0.5 * (V[u[:, 0]] + V[u[:, 1]])
        L = np.linalg.norm(V[u[:, 0]] - V[u[:, 1]], axis=1)
        cut = L > maxlen(mid)
        if not cut.any():
            break
        idx = -np.ones(len(u), int)
        idx[cut] = len(V) + np.arange(cut.sum())
        new = mid[cut]
        new = project(new) if project is not None else new
        n = len(F)
        m = np.stack([idx[inv[:n]], idx[inv[n : 2 * n]], idx[inv[2 * n :]]], 1)
        V = np.vstack([V, new])
        out = []
        for k in range(4):
            t = np.where((m >= 0).sum(1) == k)[0]
            for i in t:
                a, b, c = F[i]
                ab, bc, ca = m[i]
                if k == 0:
                    out.append((a, b, c))
                    continue
                while not (ab >= 0 and (k != 2 or bc >= 0)):
                    a, b, c, ab, bc, ca = b, c, a, bc, ca, ab
                if k == 1:
                    out += [(a, ab, c), (ab, b, c)]
                elif k == 2:
                    if np.linalg.norm(V[a] - V[bc]) < np.linalg.norm(V[ab] - V[c]):
                        out += [(ab, b, bc), (a, ab, bc), (a, bc, c)]
                    else:
                        out += [(ab, b, bc), (a, ab, c), (ab, bc, c)]
                else:
                    out += [(a, ab, ca), (ab, b, bc), (ca, bc, c), (ab, bc, ca)]
        F = np.array(out, np.int64)
    return V, F


def onto(g, D):
    """projector onto the zero level of a distance grid"""
    G = [a.astype(np.float32) for a in np.gradient(ndi.gaussian_filter(D, 0.8), g.h)]

    def f(P):
        for _ in range(3):
            n = np.stack([g.sample(a, P) for a in G], -1)
            P = P - n * (g.sample(D, P) / np.maximum((n * n).sum(1), 0.2))[:, None]
        return P

    return f


def relax(V, F, mask, project, it=4):
    """even out triangle shapes inside mask while staying on the surface"""
    n = len(V)
    e = np.vstack([F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]])
    e = np.vstack([e, e[:, ::-1]])
    A = sparse.coo_matrix((np.ones(len(e)), (e[:, 0], e[:, 1])), shape=(n, n)).tocsr()
    A.data[:] = 1
    d = np.maximum(np.asarray(A.sum(1)).ravel(), 1)
    for _ in range(it):
        V = V + (mask * 0.5)[:, None] * ((A @ V) / d[:, None] - V)
        V[mask > 0.01] = project(V[mask > 0.01])
    return V


# ---- distance fields on disk, depth maps


def load_sdf(name):
    z = np.load(cache(name))
    g = Grid(z['lo'], z['lo'], float(z['h']))
    g.n = np.array(z['D'].shape)
    return g, z['D'].astype(np.float32)


def depth(g, D, axis='z', sign=1, x=None, y=None):
    """first surface seen from +axis (sign=1) or -axis. returns map [row(y desc), col] of coordinate along axis, nan where empty"""
    a = 'xyz'.index(axis)
    D2 = np.moveaxis(D, a, -1)  # (u,v,w)
    if sign > 0:
        D2 = D2[..., ::-1]
    ins = D2 < 0
    hit = ins.any(-1)
    k = ins.argmax(-1)
    k0 = np.clip(k - 1, 0, D2.shape[-1] - 1)
    I, J = np.indices(k.shape)
    d1 = D2[I, J, k]
    d0 = D2[I, J, k0]
    f = np.where(k > 0, d0 / np.maximum(d0 - d1, 1e-9), 0)
    kk = k0 + f
    w = (g.n[a] - 1 - kk) if sign > 0 else kk
    Z = g.lo[a] + w * g.h
    Z[~hit] = np.nan
    return Z


def save_sdf(name, g, D):
    np.savez_compressed(cache(name), D=D.astype(np.float16), lo=g.lo, h=g.h)
