"""2D/3D paint helpers: colours are sRGB floats, shapes are signed distances (negative inside)."""

import numpy as np
import numba as nb


def hexc(h):
    h = h.lstrip('#')
    return np.array([int(h[i : i + 2], 16) for i in (0, 2, 4)]) / 255.0


def ss(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def mix(a, b, w):
    w = np.asarray(w, float)
    if w.ndim == 1:
        w = w[:, None]
    return a * (1 - w) + b * w


@nb.njit(parallel=True, cache=True, fastmath=True)
def _sd(X, Y, P):
    n = len(P)
    o = np.empty(len(X), np.float32)
    for i in nb.prange(len(X)):
        x = X[i]
        y = Y[i]
        d = 1e18
        s = 1.0
        for k in range(n):
            ax = P[k, 0]
            ay = P[k, 1]
            bx = P[(k + 1) % n, 0]
            by = P[(k + 1) % n, 1]
            ex = bx - ax
            ey = by - ay
            wx = x - ax
            wy = y - ay
            L = ex * ex + ey * ey + 1e-12
            t = min(1.0, max(0.0, (wx * ex + wy * ey) / L))
            q = (wx - t * ex) ** 2 + (wy - t * ey) ** 2
            if q < d:
                d = q
            c1 = y >= ay
            c2 = y < by
            c3 = ex * wy > ey * wx
            if (c1 and c2 and c3) or ((not c1) and (not c2) and (not c3)):
                s = -s
        o[i] = s * np.sqrt(d)
    return o


def sd(X, Y, P):
    return _sd(np.asarray(X, np.float64), np.asarray(Y, np.float64), np.asarray(P, np.float64))


@nb.njit(parallel=True, cache=True, fastmath=True)
def _sl(X, Y, P, W):
    n = len(P) - 1
    o = np.empty(len(X), np.float32)
    for i in nb.prange(len(X)):
        d = 1e18
        for k in range(n):
            ex = P[k + 1, 0] - P[k, 0]
            ey = P[k + 1, 1] - P[k, 1]
            wx = X[i] - P[k, 0]
            wy = Y[i] - P[k, 1]
            L = ex * ex + ey * ey + 1e-12
            t = min(1.0, max(0.0, (wx * ex + wy * ey) / L))
            q = np.sqrt((wx - t * ex) ** 2 + (wy - t * ey) ** 2) - (W[k] * (1 - t) + W[k + 1] * t)
            if q < d:
                d = q
        o[i] = d
    return o


def sline(X, Y, P, w):
    P = np.asarray(P, np.float64)
    w = (
        np.full(len(P), float(w))
        if np.ndim(w) == 0
        else np.interp(np.linspace(0, 1, len(P)), np.linspace(0, 1, len(w)), w)
    )
    return _sl(np.asarray(X, np.float64), np.asarray(Y, np.float64), P, w)


@nb.njit(parallel=True, cache=True, fastmath=True)
def _sl3(Q, P, W):
    n = len(P) - 1
    o = np.empty(len(Q), np.float32)
    for i in nb.prange(len(Q)):
        d = 1e18
        for k in range(n):
            L = 1e-12
            dot = 0.0
            for c in range(3):
                e = P[k + 1, c] - P[k, c]
                L += e * e
                dot += (Q[i, c] - P[k, c]) * e
            t = min(1.0, max(0.0, dot / L))
            q = 0.0
            for c in range(3):
                q += (Q[i, c] - P[k, c] - t * (P[k + 1, c] - P[k, c])) ** 2
            q = np.sqrt(q) - (W[k] * (1 - t) + W[k + 1] * t)
            if q < d:
                d = q
        o[i] = d
    return o


def sline3(Q, P, w):
    P = np.asarray(P, np.float64)
    w = (
        np.full(len(P), float(w))
        if np.ndim(w) == 0
        else np.interp(np.linspace(0, 1, len(P)), np.linspace(0, 1, len(w)), w)
    )
    return _sl3(np.asarray(Q, np.float64), P, w)


def curve(P, n=8, closed=False):
    from curves import catmull

    return catmull(P, n, closed=closed)


class Canvas:
    """paint layer over n points"""

    def __init__(s, n, c):
        s.C = np.tile(np.asarray(c, float), (n, 1))

    def fill(s, d, c, aa=1.0, op=1.0):
        w = ss(aa, -aa, d) * op
        s.C = mix(s.C, c, w)
        return s

    def blend(s, w, c):
        s.C = mix(s.C, c, np.clip(w, 0, 1))
        return s

    def mul(s, w, c):
        s.C = s.C * (1 - np.clip(w, 0, 1)[:, None] * (1 - np.asarray(c)))
        return s


INK = hexc('#14224a')
WHITE = hexc('#fbfdff')
SHADE = hexc('#c9d6e8')
SHADE2 = hexc('#aebfd8')
DEEP = hexc('#24418a')
BLUE = hexc('#3566b4')
MID = hexc('#3b87d0')
SKY = hexc('#5cb2e6')
CYAN = hexc('#3fc3cc')
TEAL = hexc('#46cfcf')
LCY = hexc('#7fe6ea')
NAVY = hexc('#3a466f')
NAVYD = hexc('#2a3259')
NAVYL = hexc('#4c5a8a')
