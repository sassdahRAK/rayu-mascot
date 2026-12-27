"""Step 2: the jacket (body units): torso and sleeves of the body sculpt, smoothed, with an open hood, cuffs and a hem."""

import numpy as np
from scipy import ndimage as ndi
from common import sculpt
from geom import *
from curves import poly_sd, catmull

ARM = np.array(
    [
        (-0.205, 0.215, -0.062),
        (-0.28, 0.10, -0.053),
        (-0.34, 0, -0.053),
        (-0.395, -0.045, -0.04),
        (-0.437, -0.085, -0.012),
        (-0.47, -0.14, 0.008),
        (-0.500, -0.195, 0.024),
        (-0.535, -0.265, 0.042),
    ]
)  # right arm axis (character right = -x)
CUFF_S = 0.406


def squash(P):
    """the picture has a shorter jacket than the sculpt: compress everything below the chest"""
    P = np.array(P, float)
    y = P[..., 1]
    P[..., 1] = np.where(y < 0.10, 0.10 + (y - 0.10) * 0.922, y)
    return P


def squash_inv(P):
    P = np.array(P, float)
    y = P[..., 1]
    P[..., 1] = np.where(y < 0.10, 0.10 + (y - 0.10) / 0.922, y)
    return P


HEM_TH = np.radians([0, 20, 40, 60, 80, 100, 120, 140, 160, 180])
HEM_B = np.array([-0.361, -0.360, -0.356, -0.344, -0.330, -0.321, -0.319, -0.319, -0.319, -0.319])
HEM_T = np.array([-0.283, -0.283, -0.281, -0.272, -0.262, -0.252, -0.250, -0.249, -0.249, -0.249])


def arm_axis(n=16):
    C = catmull(ARM, n, closed=False)
    return C, np.r_[0, np.cumsum(np.linalg.norm(np.diff(C, axis=0), axis=1))]


def mirror(D):
    """mirror one half of the grid onto the other (grid symmetric in x)"""
    n = D.shape[0]
    m = n // 2
    E = D.copy()
    E[m:] = D[: n - m][::-1] if n % 2 == 0 else D[: m + 1][::-1]
    return E


def body_field(h=0.003):
    V, F = sculpt('body')
    V[:, 0] += 0.00195
    g = Grid((-0.57, -0.41, -0.40), (0.57, 0.42, 0.22), h)
    return g, mirror(mesh_sdf(V, F, g))


def build():
    g, D = body_field()
    h = g.h
    ax = g.axes()
    X, Y, Z = np.meshgrid(*[a.astype(np.float32) for a in ax], indexing='ij')
    aX = np.abs(X)
    # flatten the pocket ridge, badge and centre seam: heavy smoothing of the front depth map below the chest
    Zf = depth(g, D, 'z', 1)
    xx, yy = np.meshgrid(ax[0], ax[1], indexing='ij')
    val = np.nan_to_num(Zf, nan=0.0)
    PK = poly_sd(
        np.abs(xx),
        yy,
        catmull(
            [
                (-0.02, 0.085),
                (0.10, 0.085),
                (0.165, 0.06),
                (0.19, 0),
                (0.195, -0.10),
                (0.19, -0.20),
                (0.17, -0.245),
                (0.10, -0.262),
                (-0.02, -0.265),
                (-0.03, -0.1),
            ],
            6,
        ),
    )
    Zs = ndi.gaussian_filter(val, (0.030 / h, 0.022 / h))
    w = np.clip(-PK / 0.03, 0, 1)
    w = w * w * (3 - 2 * w)
    Zn = val * (1 - w) + Zs * w
    gy = np.gradient(Zn, h)
    cs = 1 / np.sqrt(1 + gy[0] ** 2 + gy[1] ** 2)
    F = (Z - Zn[..., None]) * cs[..., None]
    W = (w[..., None] > 0) & (Z > (Zn[..., None] - 0.08))
    D = np.where(W, F * np.minimum(1, w[..., None] * 4) + D * (1 - np.minimum(1, w[..., None] * 4)), D).astype(
        np.float32
    )
    # head off along the hood rim, hollow hood
    ycut = 0.352 - 0.13 * (Z + 0.25)
    top = Y - ycut
    D1 = smax(D, top, 0.012)
    q = np.sqrt((aX / 0.208) ** 2 + ((Y - 0.372) / 0.140) ** 2 + ((Z + 0.150) / 0.166) ** 2)
    C = (q - 1) * 0.15
    D2 = smax(D1, -C, 0.014)
    # sleeves end at the cuff
    A, L = arm_axis()
    i = np.searchsorted(L, CUFF_S)
    c = A[i]
    t = A[min(i + 4, len(A) - 1)] - A[i - 4]
    t /= np.linalg.norm(t)
    cut = -(-((-aX - c[0]) * t[0] + (Y - c[1]) * t[1] + (Z - c[2]) * t[2]))
    side = (aX > 0.30) & (Y < 0.02)
    D2 = np.where(side, smax(D2, cut.astype(np.float32), 0.004), D2)
    # hem
    hb = np.interp(np.arctan2(aX, Z + 0.06), HEM_TH, HEM_B)
    D2 = np.where(aX < 0.31, smax(D2, hb - Y, 0.006), D2)
    D3 = ndi.gaussian_filter(D2, 1.1)
    s2 = ndi.gaussian_filter(D2, 2.6)
    wt = np.clip((Y - (ycut - 0.05)) / 0.03, 0, 1)
    D3 = D3 * (1 - wt) + s2 * wt
    D3[0] = D3[-1] = 0.1
    D3[:, 0] = D3[:, -1] = 0.1
    D3[:, :, 0] = D3[:, :, -1] = 0.1
    return g, 0.5 * (D3 + D3[::-1])


def run():
    save_sdf('jacket_final', *build())
