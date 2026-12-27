"""Step 1: the head. Sculpt -> distance field -> symmetric, bald, eyes closed -> modelled ears, fur, hair and sockets."""

import numpy as np
from scipy import ndimage as ndi
from common import cache, sculpt
from geom import *
from curves import *
from traced import *


def ellip(P, c, r, R=None):
    q = P - c
    if R is not None:
        q = q @ np.asarray(R).T  # rows of R = local axes
    r = np.asarray(r, float)
    k0 = np.linalg.norm(q / r, axis=-1)
    k1 = np.linalg.norm(q / r**2, axis=-1)
    return k0 * (k0 - 1) / np.maximum(k1, 1e-9)


class Box:
    """sub-block of a grid, so that local operations stay cheap"""

    def __init__(s, g, lo, hi):
        i0 = np.maximum(np.floor((np.asarray(lo) - g.lo) / g.h).astype(int), 0)
        i1 = np.minimum(np.ceil((np.asarray(hi) - g.lo) / g.h).astype(int) + 1, g.n)
        s.sl = tuple(np.s_[a:b] for a, b in zip(i0, i1))
        X = np.meshgrid(*[g.lo[k] + g.h * np.arange(i0[k], i1[k]) for k in range(3)], indexing='ij')
        s.P = np.stack(X, -1).astype(np.float32)


def spline(P, n):
    P = np.asarray(P, float)
    c = catmull(P, n, closed=False)
    return c


def strand(g, D, ctrl, k, n=14, pad=0.03):
    """ctrl rows: x y z  nx ny nz  half-width half-thickness ; smooth union (k) into D"""
    c = spline(ctrl, n)
    p = c[:, :3]
    N = c[:, 3:6] / np.linalg.norm(c[:, 3:6], axis=1, keepdims=True)
    T = np.gradient(p, axis=0)
    T /= np.linalg.norm(T, axis=1, keepdims=True)
    W = np.cross(T, N)
    W /= np.linalg.norm(W, axis=1, keepdims=True)
    N = np.cross(W, T)
    w = np.maximum(c[:, 6], 0.004)
    t = np.maximum(c[:, 7], 0.004)
    m = max(w.max(), t.max()) + pad
    b = Box(g, p.min(0) - m, p.max(0) + m)
    d = np.full(b.P.shape[:3], 1e3, np.float32)
    for i in range(len(p)):
        d = np.minimum(d, ellip(b.P, p[i], (max(w[i], t[i]) * 0.9, w[i], t[i]), np.stack([T[i], W[i], N[i]])))
    D[b.sl] = smin(D[b.sl], d, k)
    return D


def field(h=0.005):
    """signed distance field of the raw head sculpt, on a grid that is symmetric in x"""
    V, F = sculpt('head')
    V[:, 0] += 7.6e-4
    lo = V.min(0) - 0.06
    hi = V.max(0) + 0.06
    X = np.ceil(max(-lo[0], hi[0]) / h) * h
    lo[0] = -X
    hi[0] = X
    g = Grid(lo, hi, h)
    return g, mesh_sdf(V, F, g)


EYE_FILL = catmull(
    [
        (0.112, 0.065),
        (0.083, 0.15),
        (0.10, 0.27),
        (0.155, 0.365),
        (0.25, 0.45),
        (0.35, 0.435),
        (0.425, 0.345),
        (0.435, 0.24),
        (0.39, 0.165),
        (0.30, 0.105),
        (0.20, 0.072),
    ]
)


def clean(g, D):
    """symmetrise, take off the sculpted hair, close the eye sockets"""
    S = 0.5 * (D + D[::-1])
    h = g.h
    ax = g.axes()
    # --- 1. hair off: radial map around the skull centre
    C = np.array([0, 0.2, 0.05])
    th = np.radians(np.arange(0, 150, 0.5))
    ph = np.radians(np.arange(-45, 45.1, 0.5))
    TH, PH = np.meshgrid(th, ph, indexing='ij')
    d = np.stack([np.sin(PH), np.cos(PH) * np.sin(TH), np.cos(PH) * np.cos(TH)], -1)
    rr = np.arange(0.2, 0.75, 0.0025)
    samp = g.sample(S, (C + rr[:, None, None, None] * d).reshape(-1, 3)).reshape(len(rr), *TH.shape)
    # innermost surface crossing = skull below the hair
    out = samp > 0
    k = out.argmax(0)
    k = np.maximum(k, 1)
    I, J = np.indices(k.shape)
    a, b = samp[k - 1, I, J], samp[k, I, J]
    R = rr[k - 1] + (rr[1] - rr[0]) * (-a) / np.maximum(b - a, 1e-9)
    lat = np.abs(R * np.sin(PH))
    M = (lat < 0.185) & (TH > np.radians(36)) & (TH < np.radians(112))
    Rf = inpaint(R, M)
    sd = np.minimum(np.minimum(0.185 - lat, (TH - np.radians(36)) * 0.5), (np.radians(112) - TH) * 0.5)
    w = np.clip(sd / 0.03, 0, 1)
    w = w * w * (3 - 2 * w)
    X, Y, Z = np.meshgrid(*ax, indexing='ij')
    P = np.stack([X - C[0], Y - C[1], Z - C[2]], -1).astype(np.float32)
    r = np.linalg.norm(P, axis=-1)
    pp = np.arcsin(np.clip(P[..., 0] / np.maximum(r, 1e-6), -1, 1))
    tt = np.arctan2(P[..., 1], P[..., 2])
    ci = [(tt - th[0]) / (th[1] - th[0]), (pp - ph[0]) / (ph[1] - ph[0])]
    inb = (tt > th[0]) & (tt < th[-1]) & (np.abs(pp) < ph[-1]) & (r > 0.25)
    RF = ndi.map_coordinates(Rf, [c[inb] for c in ci], order=1)
    WW = ndi.map_coordinates(w, [c[inb] for c in ci], order=1)
    S2 = S.copy()
    S2[inb] = S[inb] * (1 - WW) + (r[inb] - RF) * WW
    # --- 2. eye sockets closed: thin-plate fill of the front depth map
    Zf = depth(g, S2, 'z', 1)
    XX, YY = np.meshgrid(ax[0], ax[1], indexing='ij')
    sd = np.minimum(poly_sd(XX, YY, EYE_FILL), poly_sd(-XX, YY, EYE_FILL))
    M = sd < 0
    Zi = inpaint(Zf, M)
    np.savez_compressed(cache('face_depth'), Z=Zi, Z0=Zf, x=ax[0], y=ax[1])
    w = np.clip(-sd / 0.02, 0, 1)
    w = w * w * (3 - 2 * w)
    gy = np.gradient(Zi, h)
    cs = 1 / np.sqrt(1 + gy[0] ** 2 + gy[1] ** 2)
    F = (Z - Zi[..., None]) * cs[..., None]
    W = w[..., None] * np.clip((Z - (Zi[..., None] - 0.25)) / 0.05, 0, 1)
    W = np.nan_to_num(W)
    F = np.nan_to_num(F)
    S3 = (S2 * (1 - W) + F * W).astype(np.float32)
    S3 = 0.5 * (S3 + S3[::-1])
    save_sdf('head_clean', g, S3)


def build():
    g, D = load_sdf('head_clean')
    h = g.h
    ax = g.axes()
    fz = np.load(cache('face_depth'))
    Zi = fz['Z']
    XX, YY = np.meshgrid(ax[0], ax[1], indexing='ij')
    # --- inner ears: take the noisy tuft out, keep the smooth bowl
    Zf = depth(g, D, 'z', 1)
    EAR = catmull(
        [
            (0.285, 0.60),
            (0.315, 0.655),
            (0.40, 0.70),
            (0.49, 0.755),
            (0.535, 0.735),
            (0.53, 0.62),
            (0.52, 0.50),
            (0.485, 0.41),
            (0.445, 0.42),
            (0.395, 0.49),
            (0.33, 0.545),
        ]
    )
    sd = np.minimum(poly_sd(XX, YY, EAR), poly_sd(-XX, YY, EAR))
    M = (sd < 0) & np.isfinite(Zf)
    Ze = inpaint(Zf, M)
    w = np.clip(-sd / 0.012, 0, 1)
    w = w * w * (3 - 2 * w)
    gy = np.gradient(np.nan_to_num(Ze), h)
    cs = 1 / np.sqrt(1 + gy[0] ** 2 + gy[1] ** 2)
    Z = ax[2]
    F = (Z - Ze[..., None]) * cs[..., None]
    W = w[..., None] * (Z > (Ze[..., None] - 0.02))
    W = np.nan_to_num(W)
    D = np.where(W > 0, np.maximum(D, np.nan_to_num(F, nan=1.0)) * W + D * (1 - W), D).astype(np.float32)
    # --- the sculpt's own nose comes off, mine is a separate part
    b = Box(g, (-0.20, -0.20, 0.60), (0.20, 0.10, 0.92))
    d = D[b.sl]
    er = ndi.distance_transform_edt(d < 0) * h > 0.062
    op = ndi.gaussian_filter((ndi.distance_transform_edt(~er) * h - 0.062).astype(np.float32), 1.2)
    q = np.maximum(np.abs(b.P[..., 0]) / 0.135, np.abs(b.P[..., 1] + 0.040) / 0.085)
    w = np.clip((1.12 - q) / 0.24, 0, 1) * np.clip((b.P[..., 2] - 0.66) / 0.05, 0, 1)
    D[b.sl] = np.where(w > 0, np.maximum(d, op) * w + d * (1 - w), d)
    BARE = D.copy()
    # --- the lower end of the ears grows out of the cheek instead of hanging over it
    for sg in (1, -1):
        for c, r in (
            ((0.452, 0.275, -0.012), (0.074, 0.066, 0.105)),
            ((0.440, 0.325, -0.045), (0.060, 0.070, 0.090)),
        ):
            b = Box(g, np.array([sg * c[0], c[1], c[2]]) - 0.2, np.array([sg * c[0], c[1], c[2]]) + 0.2)
            D[b.sl] = smin(D[b.sl], ellip(b.P, np.array([sg * c[0], c[1], c[2]]), r).astype(np.float32), 0.045)
    # --- modelled inner-ear fur: flat leaves growing from the inner edge
    zi = lambda x, y: float(
        ndi.map_coordinates(np.nan_to_num(Ze), [[(x - ax[0][0]) / h], [(y - ax[1][0]) / h]], order=1)[0]
    )
    leaves = [
        [(0.335, 0.545), (0.375, 0.605), (0.43, 0.655), (0.478, 0.705)],
        [(0.365, 0.505), (0.41, 0.55), (0.455, 0.575), (0.503, 0.602)],
        [(0.415, 0.462), (0.445, 0.478), (0.472, 0.486), (0.508, 0.496)],
    ]
    for s in (1, -1):
        for L in leaves:
            n = len(L)
            ct = []
            for i, (x, y) in enumerate(L):
                f = i / (n - 1)
                wd = [0.045, 0.042, 0.027, 0.004][i]
                th = [0.022, 0.020, 0.014, 0.004][i]
                ct.append(
                    [s * x, y, zi(x, y) + 0.012 + 0.03 * np.sin(np.pi * min(f * 1.05, 1)), s * 0.25, 0.1, 1, wd, th]
                )
            D = strand(g, D, ct, 0.012)
    # --- hair: three strands as in the picture
    sk = lambda x, z: (lambda col: ax[1][np.where(col < 0)[0].max()] if (col < 0).any() else 0.0)(
        D[int(round((x - ax[0][0]) / h)), :, int(round((z - ax[2][0]) / h))]
    )

    def on(x, z, up, n, wd, th):
        return [x, sk(x, z) + up, z, *n, wd, th]

    D0 = D.copy()
    r = 0.075
    er = ndi.distance_transform_edt(D0 < 0) * h > r
    op = (ndi.distance_transform_edt(~er) * h - r).astype(np.float32)
    op = ndi.gaussian_filter(op, 1.5)
    np.savez_compressed(
        cache('head_fields'),
        bare=op.astype(np.float16),
        nohair=D0.astype(np.float16),
        notuft=BARE.astype(np.float16),
        lo=g.lo,
        h=h,
    )
    A = [
        on(0.150, 0.13, -0.040, (0.1, 1, 0.1), 0.085, 0.06),
        on(0.105, 0.145, 0.020, (0.35, 1, 0.1), 0.080, 0.055),
        on(0.060, 0.155, 0.075, (0.8, 0.8, 0.1), 0.058, 0.042),
        on(0.020, 0.160, 0.135, (1, 0.3, 0.1), 0.032, 0.026),
        [-0.008, sk(0, 0.160) + 0.198, 0.150, 1, -0.1, 0.1, 0.003, 0.003],
    ]
    B = [
        on(0.14, 0.20, -0.045, (0, 1, 0.1), 0.085, 0.06),
        on(0.045, 0.225, 0.014, (0, 1, 0.15), 0.086, 0.056),
        on(-0.05, 0.255, 0.036, (-0.1, 1, 0.2), 0.072, 0.046),
        on(-0.135, 0.28, 0.040, (-0.3, 1, 0.25), 0.044, 0.032),
        [-0.225, sk(-0.14, 0.28) + 0.022, 0.300, -0.6, 1, 0.25, 0.003, 0.003],
    ]
    f = lambda x, y, o: [
        x,
        y,
        float(ndi.map_coordinates(np.nan_to_num(Zf0), [[(x - ax[0][0]) / h], [(y - ax[1][0]) / h]], order=1)[0]) + o,
    ]
    Zf0 = depth(g, D0, 'z', 1)
    Cc = [
        [0.105, 0.570, 0.26, 0, 0.8, 0.6, 0.07, 0.055],
        [0.045, 0.588, f(0.045, 0.56, 0)[2] + 0.022, 0, 0.75, 0.65, 0.074, 0.050],
        [-0.020, 0.565, f(-0.020, 0.55, 0.044)[2], -0.05, 0.6, 0.8, 0.060, 0.042],
        [-0.080, 0.518, f(-0.08, 0.51, 0.050)[2], -0.1, 0.45, 0.9, 0.036, 0.028],
        [-0.136, 0.448, f(-0.134, 0.445, 0.042)[2], -0.15, 0.3, 1, 0.003, 0.003],
    ]
    for c in (A, B, Cc):
        D = strand(g, D, c, 0.018)
    # --- eye sockets: step back behind the lids
    OUT = eye_outer()
    sd = np.minimum(poly_sd(XX, YY, OUT), poly_sd(-XX, YY, OUT)) + 0.014
    w = np.clip(-sd / 0.012, 0, 1)
    w = w * w * (3 - 2 * w)
    gy = np.gradient(Zi, h)
    cs = 1 / np.sqrt(1 + gy[0] ** 2 + gy[1] ** 2)
    F = (Z - (Zi - 0.06 * w)[..., None]) * np.nan_to_num(cs)[..., None]
    D = np.where(
        (w[..., None] > 0) & (Z > (np.nan_to_num(Zi) - 0.2)[..., None]), np.maximum(D, np.nan_to_num(F)), D
    ).astype(np.float32)
    # --- cut below the jaw: the neck is its own part
    zz = ax[2][None, None, :]
    yy = ax[1][None, :, None]
    D = smax(D, (-0.305 - 0.2 * (zz - 0.25) - yy).astype(np.float32), 0.02)
    return g, D, Zi, ax


def eye_outer():
    """outer border of the lid patch around the eye (closed loop, head units)"""
    return catmull(
        px(
            [
                (562, 506),
                (560, 480),
                (563, 455),
                (570, 434),
                (581, 415),
                (596, 401),
                (614, 392),
                (634, 388),
                (654, 388.5),
                (674, 392.5),
                (692, 398),
                (706, 401),
                (712, 410),
                (708, 425),
                (701, 442),
                (693, 458),
                (684, 473),
                (672, 486),
                (657, 497),
                (640, 505),
                (620, 510),
                (600, 512),
                (580, 512),
            ]
        ),
        6,
    )


def run():
    clean(*field())
    g, D, _, _ = build()
    save_sdf('head_final', g, D)
