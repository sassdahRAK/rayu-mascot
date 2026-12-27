"""Legs, tail, hands, neck fur and sneakers (body units). Lofts and distance fields; dimensions measured on the pictures."""

import numpy as np
from scipy import ndimage as ndi
from common import sculpt
from geom import *
from geom import load_sdf
from curves import catmull
from head import ellip, strand, Box
from jacket import arm_axis, squash, squash_inv

PX = 1 / 536.0  # one pixel of the front A-pose picture
bx = lambda p: (p - 512) * PX
by = lambda p: 0.952 - (p - 73) * PX
HS, HT = 0.56, np.array([0, 0.432, -0.062])  # head units -> body units
NT = np.array([0, 0.470, -0.045])  # the neck keeps its own place in the collar


def rbox(P, c, hs, r, R=None):
    q = P - np.asarray(c)
    q = q @ np.asarray(R).T if R is not None else q
    q = np.abs(q) - (np.asarray(hs) - r)
    return np.linalg.norm(np.maximum(q, 0), axis=-1) + np.minimum(q.max(-1), 0) - r


def capsule(P, a, b, ra, rb):
    a, b = np.asarray(a, float), np.asarray(b, float)
    d = b - a
    t = np.clip(((P - a) @ d) / (d @ d), 0, 1)
    return np.linalg.norm(P - a - t[..., None] * d, axis=-1) - (ra + (rb - ra) * t)


# ---------------------------------------------------------------- legs
LY = np.array([-0.26, -0.33, -0.42, -0.50, -0.56, -0.62, -0.68, -0.73, -0.80, -0.86])
LCX = np.array([0.112, 0.122, 0.142, 0.163, 0.1725, 0.1755, 0.179, 0.182, 0.183, 0.183])
LRX = np.array([0.100, 0.103, 0.100, 0.0865, 0.0785, 0.0675, 0.054, 0.047, 0.046, 0.046])
LZB = np.array([-0.182, -0.184, -0.186, -0.177, -0.163, -0.158, -0.150, -0.140, -0.136, -0.136])
LZF = np.array([0.055, 0.066, 0.072, 0.068, 0.056, 0.034, 0.002, -0.020, -0.028, -0.028])


def leg_at(y):
    from scipy.interpolate import PchipInterpolator as I

    o = np.argsort(LY)
    f = lambda A: I(LY[o], A[o])(np.clip(y, LY.min(), LY.max()))
    return f(LCX), f(LRX), (f(LZB) + f(LZF)) / 2, (f(LZF) - f(LZB)) / 2


def pants():
    h = 0.004
    g = Grid((-0.30, -0.86, -0.24), (0.30, -0.23, 0.14), h)
    P = g.pts().reshape(*g.n, 3).astype(np.float32)
    y = P[0, :, 0, 1]
    cx, rx, cz, rz = [a[None, :, None] for a in leg_at(y)]
    a = np.abs(P[..., 0])
    p = 2.25
    q = ((np.abs(a - cx) / rx) ** p + (np.abs(P[..., 2] - cz) / rz) ** p) ** (1 / p)
    d1 = (q - 1) * np.minimum(rx, rz) * 0.9
    q = ((np.abs(-a - cx) / rx) ** p + (np.abs(P[..., 2] - cz) / rz) ** p) ** (1 / p)
    d2 = (q - 1) * np.minimum(rx, rz) * 0.9
    pel = rbox(P, (0, -0.29, -0.058), (0.186, 0.095, 0.105), 0.075)
    d = smin(smin(d1, d2, 0.018), pel, 0.05)
    d = smax(d, P[..., 1] - (-0.250), 0.02)
    d = smax(d, -0.855 - P[..., 1], 0.01)
    D = ndi.gaussian_filter(d.astype(np.float32), 1.2)
    # one pair of fur points on the outside of each knee, as in the picture
    for s in (1, -1):
        for y0, l, w in ((-0.545, 0.050, 0.030), (-0.592, 0.062, 0.034)):
            cx, rx, cz, rz = [float(v) for v in leg_at(y0)]
            x = cx + rx
            D = strand(
                g,
                D,
                [
                    [s * (x - 0.030), y0 + 0.050, cz + 0.015, s, 0.1, 0.1, w, 0.022],
                    [s * (x - 0.010), y0 + 0.018, cz + 0.015, s, 0.2, 0.1, w * 0.8, 0.018],
                    [s * (x + 0.006), y0 - l * 0.35, cz + 0.017, s, 0.4, 0.1, w * 0.42, 0.010],
                    [s * (x + 0.013), y0 - l * 0.95, cz + 0.018, s, 0.5, 0.1, 0.002, 0.002],
                ],
                0.010,
                n=10,
            )
    D[0] = D[-1] = 0.05
    D[:, 0] = D[:, -1] = 0.05
    D[:, :, 0] = D[:, :, -1] = 0.05
    return g, D


# ---------------------------------------------------------------- tail
TAZ = np.radians(52)
TE = np.array([np.sin(TAZ), 0, -np.cos(TAZ)])
TB = np.array([0.02, -0.340, -0.150])  # direction of the tail plane, base point
TUV = np.array(
    [
        (0, 0),
        (0.065, -0.058),
        (0.160, -0.128),
        (0.290, -0.166),
        (0.410, -0.138),
        (0.494, -0.050),
        (0.532, 0.062),
        (0.552, 0.165),
        (0.582, 0.258),
        (0.640, 0.334),
        (0.728, 0.380),
        (0.842, 0.392),
    ]
)
TR = np.array([0.048, 0.068, 0.106, 0.150, 0.174, 0.176, 0.163, 0.143, 0.116, 0.082, 0.040, 0.002])


def tail_curve(n=14):
    C = catmull(np.c_[TUV, TR], n, closed=False)
    p = TB + C[:, :1] * TE + C[:, 1:2] * np.array([0, 1, 0])
    return p, np.maximum(C[:, 2], 0.004)


def tail_frame():
    p, r = tail_curve()
    T = np.gradient(p, axis=0)
    T /= np.linalg.norm(T, axis=1, keepdims=True)
    S = np.cross(TE, [0, 1, 0])
    N = np.cross(S, T)
    L = np.r_[0, np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))]
    return p, r, T, np.tile(S, (len(p), 1)), N, L


TUFTS = [
    (0.330, 184, 0.230, 0.125),
    (0.520, 182, 0.190, 0.105),
    (0.665, 180, 0.140, 0.080),
    (0.535, 3, 0.190, 0.110),
    (0.700, -2, 0.170, 0.095),
]
TUFT = (
    (-0.60, -0.050, 1.0, 0.78),
    (-0.20, -0.026, 1.0, 0.70),
    (0.22, 0.004, 0.80, 0.54),
    (0.58, 0.030, 0.50, 0.34),
    (0.82, 0.050, 0.24, 0.17),
    (1.0, 0.068, 0.008, 0.008),
)  # along, lift, width, thickness


def tuft(p, r, S, N, L, t, ang, l, w):
    s = t * L[-1]
    a = np.radians(ang)
    ct = []
    for f, up, ww, th in TUFT:
        q = np.clip(s + f * l, 0, L[-1])
        I = lambda A: np.array([np.interp(q, L, A[:, k]) for k in range(3)])
        rr = np.interp(q, L, r)
        n = np.cos(a) * I(N) + np.sin(a) * I(S)
        n /= np.linalg.norm(n)
        c = I(p) + n * (rr + up)
        ct.append([*c, *n, max(w * ww * 0.5, 0.002), max(w * th * 0.5, 0.002)])
    return ct


def tail_tips():
    p, r, T, S, N, L = tail_frame()
    out = []
    for q in TUFTS:
        c = np.array(tuft(p, r, S, N, L, *q))
        d = c[-1, :3] - c[-2, :3]
        out.append((c[-1, :3] + 0.12 * d, d / np.linalg.norm(d)))
    return out


def tail(points=True):
    """the smooth tail, with its fur points or without"""
    p, r, T, S, N, L = tail_frame()
    h = 0.0045
    lo = p.min(0) - r.max() - 0.06
    hi = p.max(0) + r.max() + 0.03
    g = Grid(lo, hi, h)
    D = np.full(g.n, 1e3, np.float32)
    for i in range(0, len(p)):
        b = Box(g, p[i] - r[i] * 1.1 - 0.03, p[i] + r[i] * 1.1 + 0.03)
        D[b.sl] = np.minimum(
            D[b.sl], ellip(b.P, p[i], (r[i] * 0.98, r[i] * 0.90, r[i]), np.stack([T[i], S[i], N[i]]))
        )
    D = ndi.gaussian_filter(D, 1.6) - 0.002
    for q in TUFTS if points else ():  # they grow along the tail and lift off towards the tip
        D = strand(g, D, tuft(p, r, S, N, L, *q), 0.014, n=9)
    return g, D


# ---------------------------------------------------------------- hands (local frame of the character-left hand: fingers -y, thumb +z, back of the hand +x)
FING = [
    dict(z=0.047, y=-0.128, l=0.126, r=0.0262, tz=0.10),
    dict(z=0.000, y=-0.134, l=0.138, r=0.0268, tz=0.0),
    dict(z=-0.046, y=-0.125, l=0.114, r=0.0252, tz=-0.13),
]


def fdir(f):
    d = np.array([-0.03, -1.0, f['tz']])
    return d / np.linalg.norm(d)


TH0, THD, THL, THR = (
    np.array([-0.006, -0.050, 0.046]),
    np.array([-0.10, -0.72, 0.68]) / np.linalg.norm([-0.10, -0.72, 0.68]),
    0.128,
    0.0275,
)
STUB = 0.024


def glove():
    g = Grid((-0.075, -0.185, -0.095), (0.075, 0.035, 0.135), 0.0026)
    P = g.pts().reshape(*g.n, 3).astype(np.float32)
    d = smin(
        ellip(P, np.array([0, -0.075, 0.0]), (0.043, 0.082, 0.078)),
        rbox(P, (0, -0.092, 0), (0.034, 0.052, 0.072), 0.032),
        0.03,
    )
    d = smin(d, capsule(P, (0, 0.02, 0), (0, -0.05, 0), 0.046, 0.044), 0.03)
    for f in FING:
        a = np.array([0, f['y'] + 0.03, f['z'] * 0.95])
        b = np.array([0, f['y'], f['z']]) + fdir(f) * STUB
        c = smax(capsule(P, a, b + fdir(f) * 0.05, f['r'] + 0.0055, f['r'] + 0.0045), (P - b) @ fdir(f), 0.004)
        d = smin(d, c, 0.010)
    b = TH0 + THD * 0.060
    d = smin(
        d, smax(capsule(P, TH0 - THD * 0.02, b + THD * 0.05, THR + 0.010, THR + 0.005), (P - b) @ THD, 0.004), 0.022
    )
    panel = rbox(P, (0.036, -0.066, -0.004), (0.010, 0.036, 0.034), 0.007)
    d = smin(d, panel, 0.003)
    d = smax(d, P[..., 1] - 0.022, 0.006)
    return decimate(*g.mesh(ndi.gaussian_filter(d.astype(np.float32), 0.8)), 1700)


def loft_finger(base, d, l, r, n=14, k=9, side=np.array([1.0, 0, 0])):
    """capped tube along d; returns verts, faces, ring parameter"""
    u = side - (side @ d) * d
    u /= np.linalg.norm(u)
    w = np.cross(d, u)
    V = []
    T = []
    ts = np.r_[np.linspace(0, 0.80, k), 0.90, 0.965, 0.995]
    for t in ts:
        rr = r * (1 - 0.10 * t) if t <= 0.80 else r * 0.92 * np.sqrt(max(1 - ((t - 0.80) / 0.2) ** 2, 0.012))
        a = np.arange(n) / n * 2 * np.pi
        V += list(base + d * (t * l) + rr * (np.cos(a)[:, None] * u + np.sin(a)[:, None] * w))
        T += [t] * n
    V.append(base + d * l * 1.0)
    T.append(1.0)
    m = len(ts)
    F = []
    for i in range(m - 1):
        for j in range(n):
            a, b, c, e = i * n + j, i * n + (j + 1) % n, (i + 1) * n + (j + 1) % n, (i + 1) * n + j
            F += [[a, b, c], [a, c, e]]
    F += [[(m - 1) * n + j, (m - 1) * n + (j + 1) % n, m * n] for j in range(n)]
    V = np.array(V)
    F = np.array(F)
    if np.einsum('ij,ij->', V[F[:, 0]], np.cross(V[F[:, 1]], V[F[:, 2]])) < np.einsum(
        'ij,ij->', V[F[:, 0]], np.cross(V[F[:, 2]], V[F[:, 1]])
    ):
        pass
    c = V.mean(0)
    nrm = np.cross(V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]])
    if ((V[F].mean(1) - c) * nrm).sum() < 0:
        F = F[:, ::-1]
    return V, F, np.array(T)


def fingers():
    out = []
    for i, f in enumerate(FING):
        d = fdir(f)
        b = np.array([0, f['y'], f['z']]) + d * (STUB - 0.022)
        out.append((f'f{i}', *loft_finger(b, d, f['l'] - STUB + 0.022, f['r'])))
    out.append(('thumb', *loft_finger(TH0 + THD * 0.040, THD, THL - 0.040, THR)))
    return out


def wristband():
    g = Grid((-0.075, -0.008, -0.085), (0.085, 0.070, 0.085), 0.0026)
    P = g.pts().reshape(*g.n, 3).astype(np.float32)
    q = np.sqrt((P[..., 0] / 0.0535) ** 2 + (P[..., 2] / 0.0610) ** 2)
    r = (q - 1) * 0.056
    d = smax(r, np.abs(P[..., 1] - 0.031) - 0.0245, 0.010)
    d = smin(d, rbox(P, (0.052, 0.031, -0.006), (0.012, 0.0165, 0.031), 0.008), 0.004)
    return decimate(*g.mesh(ndi.gaussian_filter(d.astype(np.float32), 0.8)), 760)


def forearm(l=0.140, n=18, k=6):
    V = []
    F = []
    for i in range(k):
        a = np.arange(n) / n * 2 * np.pi
        V += list(np.c_[0.043 * np.cos(a), np.full(n, 0.030 + l * i / (k - 1)), 0.048 * np.sin(a)])
    for i in range(k - 1):
        for j in range(n):
            a, b, c, e = i * n + j, i * n + (j + 1) % n, (i + 1) * n + (j + 1) % n, (i + 1) * n + j
            F += [[a, b, c], [a, c, e]]
    V = np.array(V)
    F = np.array(F)
    nrm = np.cross(V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]])
    if (V[F].mean(1) * [1, 0, 1] * nrm).sum() < 0:
        F = F[:, ::-1]
    return V, F


WRIST_S = 0.500


def hand_frame():
    """position and axes of the character-left hand in the bind pose: columns = local x,y,z in body space"""
    A, L = arm_axis()
    A = squash(A) * [-1, 1, 1]
    I = lambda s: np.array([np.interp(s, L, A[:, k]) for k in range(3)])
    p = I(WRIST_S)
    d = I(WRIST_S + 0.05) - I(WRIST_S - 0.05)
    d /= np.linalg.norm(d)
    y = -d
    out = np.array([0.80, 0.45, 0.40])
    x = out - (out @ y) * y
    x /= np.linalg.norm(x)
    z = np.cross(x, y)
    return p, np.stack([x, y, z], 1)


# ---------------------------------------------------------------- neck with fur bib
VY, VX = [0.125, 0.140, 0.155, 0.18, 0.21, 0.24, 0.27, 0.30, 0.33], [
    -0.004,
    0.004,
    0.012,
    0.028,
    0.048,
    0.072,
    0.098,
    0.118,
    0.135,
]  # half width of the open collar


def neck():
    g, D = load_sdf('head_clean')
    h = g.h
    D = 0.5 * (D + D[::-1])
    j0 = int((-0.97 - g.lo[1]) / h)
    j1 = int((-0.02 - g.lo[1]) / h)
    b = np.s_[:, max(j0, 0) : j1, :]
    g2 = Grid(g.lo + [0, max(j0, 0) * h, 0], g.lo, h)
    D = D[b].copy()
    g2.n = np.array(D.shape)
    P = g2.pts().reshape(*g2.n, 3).astype(np.float32)
    front = smax(D, -(P[..., 2] - 0.02), 0.03)
    front = smax(front, P[..., 1] + 0.24, 0.02)
    col = capsule(P, (0, -0.05, -0.03), (0, -0.52, -0.05), 0.215, 0.235)
    col = smax(col, np.abs(P[..., 1] + 0.30) - 0.25, 0.02)
    d = smin(front, col, 0.05)
    d = ndi.gaussian_filter(d.astype(np.float32), 1.0)
    # keep the fur inside the open collar: elsewhere it has to stay under the cloth
    gj, DJ = load_sdf('jacket_final')
    B = P * HS + NT
    dj = gj.sample(DJ, squash_inv(B).reshape(-1, 3)).reshape(P.shape[:3])
    yb = B[..., 1]
    v = np.interp(yb, VY, VX) - 0.006
    out = np.minimum(dj + 0.007, np.abs(B[..., 0]) - v) / HS
    d = smax(d, out.astype(np.float32), 0.012)
    b2h = lambda q: (np.asarray(q) - NT) / HS
    wall = lambda y: np.interp(
        y, [0.12, 0.15, 0.18, 0.21, 0.24, 0.27, 0.30], [0.122, 0.116, 0.095, 0.080, 0.065, 0.052, 0.042]
    )
    for sg in (1, -1):
        for yt, ln, w in ((0.236, 0.072, 0.044), (0.205, 0.068, 0.044), (0.175, 0.060, 0.039), (0.149, 0.051, 0.033)):
            vx = np.interp(yt, VY, VX)
            tipb = np.array([vx + 0.013, yt, wall(yt) + 0.036])
            root = np.array([max(vx - 0.030, 0.006), yt + ln, wall(yt + ln) + 0.020])
            mid = 0.55 * root + 0.45 * tipb + [0.007, 0.004, 0.010]
            ct = []
            for q, ww, th in (
                (root, w, 0.020),
                (mid, w * 0.78, 0.017),
                (0.25 * mid + 0.75 * tipb + [0.002, 0, 0.002], w * 0.36, 0.010),
                (tipb, 0.0015, 0.0015),
            ):
                h_ = b2h(q)
                ct.append([sg * h_[0], h_[1], h_[2], sg * 0.35, 0.05, 1, ww * 0.5 / HS, th * 0.5 / HS])
            d = strand(g2, d.astype(np.float32), ct, 0.010, n=12)
    ct = [
        [0, *b2h([0, q, wall(q) + o])[1:], 0, 0.05, 1, ww / HS, th / HS]
        for q, o, ww, th in (
            (0.215, 0.014, 0.040, 0.015),
            (0.180, 0.018, 0.031, 0.014),
            (0.150, 0.019, 0.018, 0.011),
            (0.120, 0.016, 0.0012, 0.0012),
        )
    ]
    d = strand(g2, d.astype(np.float32), ct, 0.010, n=12)
    d = d.astype(np.float32)
    d[0] = d[-1] = 0.1
    d[:, 0] = d[:, -1] = 0.1
    d[:, :, 0] = d[:, :, -1] = 0.1
    return g2, d


# ---------------------------------------------------------------- zip pull (raw body units, in front of the chest)


def zip_pull():
    zs = 0.146
    g = Grid((-0.03, 0.045, 0.12), (0.03, 0.150, 0.185), 0.0018)
    P = g.pts().reshape(*g.n, 3).astype(np.float32)
    d = rbox(P, (0, 0.117, zs + 0.004), (0.0105, 0.0135, 0.008), 0.004)
    d = smin(d, rbox(P, (0, 0.083, zs + 0.008), (0.0125, 0.0235, 0.0062), 0.005), 0.003)
    return decimate(*g.mesh(ndi.gaussian_filter(d.astype(np.float32), 0.7)), 420)


# ---------------------------------------------------------------- sneakers
SH = 0.207


def shoe():
    return sculpt('shoe')
