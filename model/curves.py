"""Curves and flat shapes: splines, signed distance to polygons, thin-plate fill of holes in a height map."""

import numpy as np
from scipy import sparse
from scipy.sparse.linalg import spsolve


def inpaint(Z, M):
    """thin-plate fill of Z where M is True"""
    r0, r1 = np.where(M.any(1))[0][[0, -1]]
    c0, c1 = np.where(M.any(0))[0][[0, -1]]
    p = 4
    sl = np.s_[max(r0 - p, 0) : r1 + p + 1, max(c0 - p, 0) : c1 + p + 1]
    z = Z[sl].copy()
    m = M[sl]
    H, W = z.shape
    idx = np.arange(H * W).reshape(H, W)
    I = idx[1:-1, 1:-1].ravel()
    n = len(I)
    r = np.arange(n)
    L = sparse.coo_matrix(
        (np.r_[-4 * np.ones(n), np.ones(4 * n)], (np.r_[r, r, r, r, r], np.r_[I, I - 1, I + 1, I - W, I + W])),
        shape=(n, H * W),
    ).tocsc()
    mk = m.ravel()
    A = L[:, mk]
    b = -L[:, ~mk] @ np.nan_to_num(z.ravel()[~mk])
    x = spsolve((A.T @ A).tocsc(), A.T @ b)
    zz = z.ravel()
    zz[mk] = x
    out = Z.copy()
    out[sl] = zz.reshape(H, W)
    return out


def poly_sd(X, Y, P):
    """signed distance to polygon, negative inside"""
    P = np.asarray(P, float)
    Q = np.c_[X.ravel(), Y.ravel()]
    d = np.full(len(Q), 1e9)
    ins = np.zeros(len(Q), bool)
    for a, b in zip(P, np.roll(P, -1, 0)):
        e = b - a
        w = Q - a
        t = np.clip((w @ e) / (e @ e), 0, 1)
        d = np.minimum(d, ((w - t[:, None] * e) ** 2).sum(1))
        c = (a[1] <= Q[:, 1]) != (b[1] <= Q[:, 1])
        xx = a[0] + (Q[:, 1] - a[1]) / (e[1] if e[1] != 0 else 1e-12) * e[0]
        ins ^= c & (Q[:, 0] < xx)
    return (np.sqrt(d) * np.where(ins, -1, 1)).reshape(X.shape)


def catmull(P, n=12, closed=True):
    P = np.asarray(P, float)
    N = len(P)
    out = []
    rng = range(N) if closed else range(N - 1)
    for i in rng:
        p = [P[(i + k) % N] if closed else P[min(max(i + k, 0), N - 1)] for k in (-1, 0, 1, 2)]
        for t in np.arange(n) / n:
            out.append(
                0.5
                * (
                    (2 * p[1])
                    + (-p[0] + p[2]) * t
                    + (2 * p[0] - 5 * p[1] + 4 * p[2] - p[3]) * t * t
                    + (-p[0] + 3 * p[1] - 3 * p[2] + p[3]) * t**3
                )
            )
    if not closed:
        out.append(P[-1])
    return np.array(out)
