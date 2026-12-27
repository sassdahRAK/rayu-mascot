"""Paint for jacket, legs, tail, hands, neck and sneakers. Front shapes are traced in pixels of the A-pose picture."""

import numpy as np
from PIL import Image
from scipy import ndimage as ndi
from common import data
from paintlib import *
from body_parts import *
from jacket import HEM_TH, HEM_T, arm_axis, CUFF_S

NV = hexc('#3b4671')
NVD = hexc('#2b335b')
NVL = hexc('#4d5b8c')
RIB = hexc('#3f86cc')


def nearest(P, C):
    """index (float) of the nearest point on polyline C"""
    from scipy.spatial import cKDTree

    _, i = cKDTree(C).query(P, workers=-1)
    i0 = np.clip(i, 1, len(C) - 2)
    a, b = C[i0 - 1], C[i0 + 1]
    d = b - a
    t = np.clip(((P - a) * d).sum(1) / np.maximum((d * d).sum(1), 1e-12), 0, 1)
    return i0 - 1 + 2 * t


def lerpc(C, i):
    j = np.clip(np.floor(i).astype(int), 0, len(C) - 2)
    f = (i - j)[:, None]
    return C[j] * (1 - f) + C[j + 1] * f


_badge = None


def badge():
    """logo with transparent outside, premultiplied sampling"""
    global _badge
    if _badge is None:
        im = np.asarray(Image.open(data('badge.png'))).astype(float) / 255
        ys, xs = np.where(im[..., 3] > 0.5)
        _badge = (im[..., :3], ndi.gaussian_filter(im[..., 3], 0.5), (xs.min(), ys.min(), xs.max(), ys.max()))
    return _badge


def stamp(c, u, v, op=1.0):
    """u,v in 0..1 inside the badge box (v down)"""
    im, a, (x0, y0, x1, y1) = badge()
    X = x0 + u * (x1 - x0)
    Y = y0 + v * (y1 - y0)
    ok = (u > -0.04) & (u < 1.04) & (v > -0.04) & (v < 1.04)
    s = lambda A: ndi.map_coordinates(ndi.gaussian_filter(A, 0.8), [Y[ok], X[ok]], order=1, mode='nearest')
    al = s(a) * op if np.ndim(op) == 0 else s(a) * op[ok]
    col = np.stack([s(im[..., k]) for k in range(3)], -1)
    c.C[ok] = mix(c.C[ok], col, al)


def jacket(R, N):
    """R: raw body units (before squash)"""
    x, y, z = R.T
    n = len(R)
    a = np.abs(x)
    X = 508.5 - a * 536
    Y = 73 + (0.952 - y) * 536
    th = np.degrees(np.arctan2(a, z + 0.06))
    c = Canvas(n, NV)
    fw = ss(-0.10, -0.05, z)
    # ---- torso front
    TC = [0, 6, 10, 20, 30, 40, 50, 60, 70, 80, 90, 100, 110, 120, 130, 140, 150, 160, 180]
    YC = [
        0.128,
        0.131,
        0.141,
        0.178,
        0.201,
        0.217,
        0.234,
        0.244,
        0.252,
        0.255,
        0.244,
        0.220,
        0.181,
        0.145,
        0.118,
        0.097,
        0.085,
        0.078,
        0.075,
    ]
    tc_ = np.degrees(np.arctan2(a, z + 0.10))
    bl = mix(
        np.tile(hexc('#3c7fd2'), (n, 1)),
        hexc('#46bccb'),
        np.exp(-(((X - 497) / 52) ** 2 + ((Y - 540) / 50) ** 2))[:, None] * 0.98,
    )
    bl = mix(bl, hexc('#2f66b8'), ss(560, 625, Y) * ss(400, 470, X) * 0.35)
    bl = mix(bl, hexc('#3569bd'), ss(425, 392, X) * 0.6)
    CH = [(340, 430), (560, 430), (560, 590), (512, 625), (502, 620.5), (397, 548), (340, 510)]
    dch = sd(X, Y, CH)
    c.blend(ss(0.8, -0.8, dch) * fw, bl)
    # navy body: soft lighter middle, darker flanks and bottom
    nb = ss(-0.8, 0.8, dch) * fw
    c.blend(nb * np.exp(-(((X - 455) / 42) ** 2 + ((Y - 630) / 60) ** 2)) * 0.55, NVL)
    c.blend(nb * ss(660, 720, Y) * 0.55, NVD)
    c.fill(np.where(z > -0.08, sline(X, Y, [(397, 548), (502, 620.5), (512, 626)], 1.1), 99), INK, 0.8)
    YK = [(330, 440), (372, 449), (392, 443), (440, 469), (391, 497), (384, 499), (330, 520)]
    dy = sd(X, Y, YK)
    yo = ss(0.8, -0.8, dy) * fw
    xb, yb = 512 - a * 530, 360 + (0.353 - y) * 583
    YB = [(376, 449), (391, 438), (430, 476), (401, 498), (330, 512), (330, 440)]
    dyb = sd(xb, yb, YB)
    yo = np.maximum(yo, ss(0.8, -0.8, dyb) * (1 - fw))
    fl = 0.161 + (0.219 - a) * 0.577
    bl_ = 0.118 + (0.209 - a) * 0.70
    lo = np.where(z > -0.045, fl, np.where(z < -0.085, bl_, fl + (bl_ - fl) * (-0.045 - z) / 0.04))
    yo = ss(-0.0010, 0.0010, y - lo) * (a > 0.10)
    c.blend(yo, mix(np.tile(WHITE, (n, 1)), SHADE, ss(0.030, 0.004, np.abs(y - np.interp(tc_, TC, YC))) * 0.8))
    c.fill(np.where(a > 0.10, np.abs(y - lo) - 0.0019, 9), INK, 0.0010)
    c.fill(np.where(a > 0.10, np.abs(y - lo - 0.019) - 0.0012, 9), hexc('#5b6b92'), 0.0009)
    c.blend(
        ss(26, 4, sline(X, Y, curve([(372, 440), (400, 447), (437, 467), (470, 487), (500, 520)], 6), 0.0))
        * fw
        * (1 - yo)
        * 0.55,
        hexc('#27427f'),
    )
    # piping next to the zip
    c.fill(
        np.where(
            z > 0,
            sline(X, Y, curve([(497.5, 760), (497.5, 600), (496, 560), (487, 528), (470, 503), (455, 488)], 6), 0.8),
            99,
        ),
        INK,
        0.8,
        0.8,
    )
    c.fill(
        np.where(z > 0, sline(X, Y, curve([(492.5, 760), (492.5, 600), (490, 560), (480, 530)], 6), 0.45), 99),
        INK,
        0.8,
        0.55,
    )
    # pockets
    for P_ in ([(433.5, 619.5), (445, 627), (407.5, 688), (396.5, 680.5)],):
        d = sd(X, Y, P_)
        w = (z > 0) * 1.0
        c.blend(ss(2.9, 1.5, d) * w, INK)
        c.blend(
            ss(0.6, -0.6, d) * w, mix(np.tile(hexc('#f3f7fb'), (n, 1)), hexc('#b9c6dc'), ss(655, 675, Y)[:, None])
        )
    # ---- sleeves
    A, L = arm_axis()
    Q = np.c_[-a, y, z]
    i = nearest(Q, A)
    s = np.interp(i, np.arange(len(L)), L)
    C = lerpc(A, i)
    T = lerpc(np.gradient(A, axis=0), i)
    T /= np.linalg.norm(T, axis=1, keepdims=True)
    O = np.array([-0.78, 0.60, -0.05]) - 0 * T
    O = O - (O * T).sum(1, keepdims=True) * T
    O /= np.linalg.norm(O, axis=1, keepdims=True)
    FR = np.cross(O, T)
    FR *= np.sign((FR * [0, 0, 1]).sum(1, keepdims=True))
    q = Q - C
    ph = np.degrees(np.arctan2((q * FR).sum(1), (q * O).sum(1)))
    xs = np.interp(
        y, [-0.1, 0.03, 0.0621, 0.118, 0.193, 0.249, 0.30], [0.268, 0.262, 0.2175, 0.226, 0.240, 0.262, 0.275]
    )
    sl = ss(-0.0012, 0.0012, a - xs) * (y < 0.27)
    S = Canvas(n, NV)
    S.blend(ss(0.0, 0.08, np.sin(s * 55 + ph * 0.02)) * 0.18, NVL)
    S.blend(ss(120, 175, np.abs(ph)) * 0.5, NVD)
    u = np.radians(ph - 8) * 0.092
    SHD = [(-0.040, 0.050), (0.040, 0.050), (0.043, 0.103), (0.004, 0.137), (-0.040, 0.108)]
    ds = sd(u, s, SHD)
    S.blend(ss(0.0042, 0.0022, ds), INK)
    S.blend(
        ss(0.0010, -0.0010, ds), mix(np.tile(hexc('#f6f9fc'), (n, 1)), hexc('#b7c5dc'), ss(0.004, 0.012, u)[:, None])
    )
    sb = 0.166 - 0.112 * ss(16, 100, np.abs(ph - 4))
    db = np.abs(s - sb) - 0.0100
    S.blend(ss(0.0042, 0.0022, db) * (np.abs(ph) < 128), INK)
    S.blend(
        ss(0.0010, -0.0010, db) * (np.abs(ph) < 126),
        mix(np.tile(hexc('#3b7ccb'), (n, 1)), hexc('#5aa9e2'), ss(20, -10, ph)[:, None]),
    )
    wv = 6 * np.sin((s - 0.17) * 75)
    dt = np.maximum(np.maximum(-30 - wv * 0.6 - ph, ph - 26 - wv) * 0.0016, np.maximum(sb + 0.010 - s, s - 0.36))
    S.blend(ss(0.0030, 0.0012, dt), INK)
    tcol = mix(
        np.tile(hexc('#3ba9bd'), (n, 1)),
        hexc('#52d2d2'),
        (ss(0.3, 0.75, 0.5 + 0.5 * np.sin((s - 0.2) * 62)) * ss(24, 6, ph))[:, None],
    )
    tcol = mix(tcol, hexc('#2f7fb0'), ss(-8, -26, ph)[:, None] * 0.8)
    S.blend(ss(0.0008, -0.0010, dt), tcol)
    # folds at the elbow
    for F_ in ([(299, 556), (309, 560), (322, 567), (330, 577), (335, 590)], [(318, 598), (330, 606), (345, 607)]):
        S.fill(np.where(z > -0.045, sline(X, Y, curve(F_, 6), [0.2, 1.6, 1.9, 1.3, 0.2]), 99), INK, 0.8, 0.8)
    for F_ in ([(306, 554), (320, 561), (334, 572), (343, 588)], [(300, 585), (311, 601), (327, 613)]):
        S.fill(np.where(z > -0.045, sline(X, Y, curve(F_, 6), [0.5, 4, 5, 3, 0.5]), 99), NVL, 2.0, 0.55)
    # cuffs
    cu = ss(-0.0008, 0.0008, s - 0.3545)
    rib = np.abs(((ph / 17.0) % 1) - 0.5)
    cc = mix(np.tile(hexc('#3a78c6'), (n, 1)), hexc('#48c3cf'), ss(-70, 10, ph)[:, None] * ss(120, 40, ph)[:, None])
    cc = mix(cc, hexc('#2c5fae'), ss(0.42, 0.49, rib)[:, None] * 0.55)
    cc = mix(cc, hexc('#7fdbe6'), ss(0.05, 0.0, np.abs(rib - 0.2))[:, None] * 0.25)
    S.blend(cu, cc)
    S.fill(np.abs(s - 0.3545) - 0.0022, INK, 0.0010)
    S.blend(ss(CUFF_S - 0.006, CUFF_S - 0.002, s), NVD)
    c.C = mix(c.C, S.C, sl)
    c.fill(np.where((y < 0.262) & (y > 0.068), np.abs(a - xs) - 0.0020 * ss(0.066, 0.085, y), 9), INK, 0.0010)
    # ---- hem band
    t_ = np.arctan2(a, z + 0.06)
    ht = np.interp(t_, HEM_TH, HEM_T)
    he = ss(-0.0008, 0.0008, ht - y) * (a < 0.29) * (y < -0.2)
    H = Canvas(n, hexc('#3a78c4'))
    H.blend(
        ss(43.5, 45, th) * 0 + ss(46.5, 45.5, th) + ss(96, 100, th) * ss(122, 118, th) + ss(150, 153, th),
        hexc('#43c0ca'),
    )
    H.blend(ss(60, 75, th) * ss(98, 80, th) * 0.5, hexc('#4fa8de'))
    r = np.abs(((th / 5.6) % 1) - 0.5)
    H.blend(ss(0.42, 0.49, r) * 0.5, hexc('#24508f'))
    H.blend(ss(32, 31.4, th), NV)
    H.fill(np.abs(th - 31.7) * 0.0035 - 0.0018, INK, 0.0012)
    c.C = mix(c.C, H.C, he)
    c.fill(np.where(a < 0.29, np.abs(y - ht) - 0.0024, 9), INK, 0.0010)
    # ---- zip
    zf = (z > 0.0) * (y < 0.125)
    dz = np.abs(x) * 536
    c.blend(ss(6.6, 5.6, dz) * zf, INK)
    c.blend(ss(4.2, 3.4, dz) * zf, mix(np.tile(hexc('#eef3f8'), (n, 1)), hexc('#a9b7d0'), (x > 0.002)[:, None] * 0.8))
    # ---- hood and collar
    tc = np.degrees(np.arctan2(a, z + 0.10))
    yc = np.interp(
        tc,
        [0, 6, 10, 20, 30, 40, 50, 60, 70, 80, 90, 100, 110, 120, 130, 140, 150, 160, 180],
        [
            0.128,
            0.131,
            0.141,
            0.178,
            0.201,
            0.217,
            0.234,
            0.244,
            0.252,
            0.255,
            0.244,
            0.220,
            0.181,
            0.145,
            0.118,
            0.097,
            0.085,
            0.078,
            0.075,
        ],
    )
    dh = yc - y
    ho = ss(0.0010, -0.0010, dh) * (a < 0.30)
    G = Canvas(n, hexc('#414e7d'))
    G.blend(ss(0.2, 0.9, N[:, 1]) * 0.35, NVL)
    G.blend(ss(-0.1, -0.7, N[:, 1]) * 0.7, NVD)
    G.fill(np.where(z < -0.1, sline(xb, yb, curve([(396, 398), (430, 382), (512, 374)], 6), 1.0), 99), INK, 0.8, 0.8)
    G.fill(
        np.where(z < -0.1, sline(xb, yb, curve([(466, 437), (485, 446), (512, 448)], 6), [0.3, 2.5, 3.5]), 99),
        NVD,
        1.0,
        0.9,
    )
    qb = np.sqrt((a / 0.208) ** 2 + ((y - 0.372) / 0.140) ** 2 + ((z + 0.150) / 0.166) ** 2)
    lin = ss(1.045, 1.02, qb)
    G.blend(lin, mix(np.tile(hexc('#2f7ea0'), (n, 1)), hexc('#1f5377'), ss(0.32, 0.25, y)[:, None]))
    inner = (-np.sign(x) * N[:, 0] > 0.12) & (a < 0.125) & (z > -0.02) & (y > 0.12)
    G.blend(inner * 1.0, mix(np.tile(hexc('#2c7ea3'), (n, 1)), hexc('#1f5377'), ss(0.30, 0.18, y)))
    c.C = mix(c.C, G.C, ho)
    c.fill(np.where((a < 0.285) & (tc > 7), np.abs(dh) - 0.0020, 9), INK, 0.0010)
    # collar lining and zip tape along the V
    LI = [
        (398, 398),
        (412, 389),
        (452, 391),
        (456, 415),
        (452, 432),
        (470, 458),
        (486, 484),
        (500, 510),
        (507, 522),
        (502, 522),
        (484, 494),
        (466, 472),
        (442, 451),
        (420, 431),
    ]
    w = (z > -0.02) * 1.0
    dl = sd(X, Y, curve(LI, 3, True))
    c.blend(ss(0.8, -0.8, dl) * w, mix(np.tile(hexc('#46c3c8'), (n, 1)), hexc('#2c7ea3'), ss(425, 398, Y)[:, None]))
    c.fill(np.where(z > -0.02, np.abs(dl) - 0.9, 99), INK, 0.8)
    c.fill(np.where(z > 0.0, sline(X, Y, [(473, 476), (505, 521)], 3.4), 99), INK, 0.8)
    c.fill(np.where(z > 0.0, sline(X, Y, [(474, 477), (504.5, 520)], 1.9), 99), hexc('#eef3f8'), 0.8)
    # ---- badge on the character-left chest
    XL = 508.5 + x * 536
    bw, bh = 66.0, 78.0
    ub, vb = (XL - (577.5 - bw / 2)) / bw, (Y - (524.5 - bh / 2)) / bh
    stamp(c, ub, vb, (z > 0) * 1.0)
    return c.C


def pants(P, N):
    x, y, z = P.T
    n = len(P)
    a = np.abs(x)
    cx, rx, cz, rz = leg_at(np.clip(y, -0.86, -0.26))
    ph = np.degrees(np.arctan2((z - cz) / rz, (a - cx) / rx))
    c = Canvas(n, WHITE)
    c.blend(ss(-0.315, -0.355, -(-y)) * 0 + ss(-0.365, -0.335, y) * 0.75, hexc('#c3d1e4'))
    c.blend(ss(135, 175, np.abs(ph)) * ss(-0.40, -0.46, y) * 0.55, hexc('#cbd8e8'))
    zz = lambda f, p: np.abs(((f / p) % 1) - 0.5) * 2
    # flank panel: phmax falls with height, flame points towards the knee
    j = zz(ph + 8, 30.0)
    yb = np.interp(np.abs(ph - 2), [0, 30, 55, 70, 85], [-0.515, -0.485, -0.430, -0.375, -0.30]) - 0.045 * (
        1 - j
    ) * ss(90, 20, np.abs(ph))
    back = np.interp(-ph, [60, 110, 150], [-0.47, -0.42, -0.34]) - 0.04 * (1 - zz(ph, 26.0))
    yb = np.where(ph < -55, back, yb)
    w = ss(-0.002, 0.002, y - yb) * (np.abs(ph) < 152)
    col = mix(
        np.tile(hexc('#3b7dcb'), (n, 1)), hexc('#40bccb'), (ss(18, 52, ph) * 0.95 + ss(-70, -120, ph) * 0.5)[:, None]
    )
    col = mix(col, hexc('#2f63b6'), ss(20, -25, ph)[:, None] * ss(-75, -40, ph)[:, None] * 0.8)
    col = mix(
        col,
        hexc('#7fe3e8'),
        (
            ss(0.010, 0.004, np.abs(zz(ph + 20, 23.0) * 0.05 - (y + 0.44) * 0.5))
            * ss(20, 34, ph)
            * ss(-0.47, -0.45, y)
            * ss(-0.38, -0.40, y)
        )[:, None]
        * 0.6,
    )
    c.blend(w, col)
    # shaded fur edge at the knee, blue lower leg
    k = zz(ph + 5, 40.0)
    ys = -0.603 - 0.030 * k
    c.blend(ss(-0.002, 0.002, ys - y) * 0.85, hexc('#c9d6e7'))
    k = zz(ph - 6, 31.0)
    yk = -0.662 + 0.040 * (1 - k) - 0.012
    so = ss(-0.0012, 0.0012, yk - y)
    bc = mix(np.tile(hexc('#3a77c8'), (n, 1)), hexc('#2c5cab'), ss(-20, -60, ph)[:, None] * 0.8)
    bc = mix(bc, hexc('#4f9ade'), (ss(60, 75, ph) * ss(110, 95, ph))[:, None] * 0.6)
    bc = mix(bc, hexc('#264f97'), ss(-0.71, -0.76, y)[:, None] * 0.6)
    c.blend(so, bc)
    return c.C


def tail(P, N):
    p, r, T, S, Nn, L = tail_frame()
    n = len(P)
    i = nearest(P, p)
    t = np.interp(i, np.arange(len(L)), L) / L[-1]
    q = P - lerpc(p, i)
    nn = lerpc(Nn, i)
    rr = np.interp(i, np.arange(len(r)), r)
    a1 = (q * nn).sum(1)
    a2 = (q * lerpc(S, i)).sum(1)
    ang = np.degrees(np.arctan2(a2, a1))
    c = Canvas(n, hexc('#3570c0'))
    up = a1 / np.maximum(rr, 0.02)
    c.blend(ss(-0.2, -0.9, up) * 0.7, hexc('#2b55a8'))
    c.blend(np.exp(-(((t - 0.56) / 0.17) ** 2)) * ss(-0.55, 0.55, up), hexc('#42c4ce'))
    c.blend(np.exp(-(((t - 0.40) / 0.14) ** 2)) * ss(0.1, 0.9, up) * 0.7, hexc('#3a9ad6'))
    c.blend(ss(0.18, 0.02, t) * 0.6, hexc('#2a50a0'))
    c.blend(ss(-0.80, -0.93, up) * ss(0.1, 0.25, t) * ss(0.66, 0.60, t) * 0.9, hexc('#4a9be0'))
    # streaks
    for t0, u0, l, w, co in (
        (0.47, 0.42, 0.05, 0.05, '#7feaea'),
        (0.53, 0.18, 0.055, 0.05, '#7feaea'),
        (0.56, -0.12, 0.05, 0.05, '#5cc0e6'),
        (0.62, -0.38, 0.05, 0.05, '#3f8fd8'),
        (0.44, -0.30, 0.05, 0.045, '#4aa3e0'),
        (0.50, -0.55, 0.05, 0.04, '#55b5e4'),
        (0.36, 0.05, 0.06, 0.05, '#4aa3e0'),
    ):
        for sg in (1, -1):
            d = np.sqrt(((t - t0) / l) ** 2 + ((up - u0 - (t - t0) * 1.2) / w) ** 2)
            c.blend(ss(1.1, 0.85, d) * (np.sign(a2) == sg) * 0.85, hexc(co))
    # white tip with long fur points: distance along the tail minus a saw pattern around it
    f = (ang / 51.4 + 0.25) % 1
    saw = np.where(f < 0.62, f / 0.62, (1 - f) / 0.38)
    tb = 0.700 - 0.125 * saw**1.15 - 0.03 * np.sin(np.radians(ang * 2 + 40))
    wt = ss(-0.0025, 0.0025, t - tb)
    W = Canvas(n, WHITE)
    g = (ang / 51.4 + 0.62) % 1
    W.blend(
        ss(0.35, 0.42, np.where(g < 0.62, g / 0.62, (1 - g) / 0.38) - (t - 0.70) * 2.2) * ss(-0.15, -0.45, up) * 0.9,
        hexc('#b9c8df'),
    )
    W.blend(ss(0.02, 0.0, t - tb) * 0.5, hexc('#d3deec'))
    c.C = mix(c.C, W.C, wt)
    return c.C


def neck(P, N):
    """head units: white bib with a zig-zag shadow under the chin, blue and teal at the sides"""
    x, y, z = P.T
    n = len(P)
    a = np.abs(x)
    th = np.degrees(np.arctan2(a, z + 0.03))
    c = Canvas(n, WHITE)
    j = np.abs(((a / 0.062 + 0.5) % 1) - 0.5) * 2
    c.blend(ss(-0.008, 0.008, y + 0.400 + 0.050 * j), hexc('#c3d1e5'))
    c.blend(ss(-0.008, 0.008, y + 0.352 + 0.035 * j), hexc('#a9bbd7'))
    j = np.abs(((y / 0.085) % 1) - 0.5) * 2
    e = th - (50 + 9 * j)
    c.blend(
        ss(-1.0, 1.0, e),
        mix(np.tile(hexc('#3f83cf'), (n, 1)), hexc('#43c0cb'), (ss(68, 60, th) * ss(-0.36, -0.42, y))[:, None]),
    )
    return c.C


def glove(Q, N):
    x, y, z = Q.T
    n = len(Q)
    c = Canvas(n, NV)
    c.blend(ss(0.2, 0.9, N[:, 0]) * 0.35, NVL)
    c.blend(ss(-0.03, 0.01, y) * 0.6, NVD)
    back = x > 0.012
    PN = [(-0.036, -0.032), (0.028, -0.031), (0.031, -0.099), (-0.036, -0.100)]
    d = sd(z, y, np.array(PN))
    c.blend(ss(0.0050, 0.0036, d) * back, INK)
    c.blend(
        ss(0.0008, -0.0010, d) * back,
        mix(np.tile(hexc('#45cbd0'), (n, 1)), hexc('#3a86c2'), ss(0.004, -0.018, z)[:, None]),
    )
    c.blend(
        ss(0.0015, -0.0008, np.abs(z - 0.012 - 0.1 * (y + 0.06)) - 0.004) * ss(0.0, -0.002, d) * back * 0.45,
        hexc('#a5f0f0'),
    )
    for f in FING[:3]:
        e = np.hypot(z - f['z'] * 0.98, y + 0.117) - 0.0065
        c.blend(ss(0.001, -0.001, e) * back, hexc('#5b93cf'))
    # palm: ball of the thumb and life line
    pal = x < -0.006
    c.blend(pal * np.exp(-(((z - 0.028) / 0.022) ** 2 + ((y + 0.062) / 0.026) ** 2)) * 0.7, NVL)
    c.fill(
        np.where(
            pal,
            sline(
                z,
                y,
                curve([(0.052, -0.098), (0.028, -0.093), (0.008, -0.076), (0.002, -0.050)], 6),
                [0.0004, 0.0022, 0.0024, 0.0005],
            ),
            9,
        ),
        INK,
        0.001,
    )
    c.blend(pal * np.exp(-(((z + 0.02) / 0.03) ** 2 + ((y + 0.105) / 0.012) ** 2)) * 0.45, NVL)
    for f in FING:
        b = np.array([0, f['y'], f['z']]) + fdir(f) * STUB
        e = (Q - b) @ fdir(f)
        near = np.linalg.norm(np.cross(Q - b, fdir(f)), axis=1) < f['r'] + 0.012
        c.blend(ss(-0.0052, -0.0036, e) * near * (e < 0.02), INK)
    e = (Q - (TH0 + THD * 0.060)) @ THD
    near = np.linalg.norm(np.cross(Q - TH0, THD), axis=1) < THR + 0.014
    c.blend(ss(-0.0052, -0.0036, e) * near * (e < 0.02), INK)
    return c.C


def band(Q, N):
    x, y, z = Q.T
    n = len(Q)
    c = Canvas(n, NV)
    c.blend(ss(0.040, 0.054, y) * 0.5, NVL)
    d = sd(z, y, np.array([(-0.034, 0.018), (0.022, 0.018), (0.022, 0.044), (-0.034, 0.044)]))
    b = x > 0.02
    c.blend(ss(0.0050, 0.0036, d) * b, INK)
    c.blend(
        ss(0.0008, -0.0008, d) * b,
        mix(np.tile(hexc('#45cbd0'), (n, 1)), hexc('#3a86c2'), ss(0.0, -0.016, z)[:, None]),
    )
    d2 = sd(z, y, np.array([(-0.030, 0.020), (0.020, 0.020), (0.020, 0.042), (-0.030, 0.042)]))
    b2 = x < -0.02
    c.blend(ss(0.0045, 0.003, d2) * b2, INK)
    c.blend(ss(0.0008, -0.0008, d2) * b2, hexc('#3b7fc6'))
    c.fill(np.where(x > 0, np.abs(z - 0.036) - 0.0014, 9), INK, 0.0008)
    return c.C


def finger(t, Q):
    n = len(t)
    c = Canvas(n, WHITE)
    c.blend(ss(0.45, 0.05, t) * 0.5, SHADE)
    return c.C


def pull(Q):
    x, y, z = Q.T
    n = len(Q)
    c = Canvas(n, hexc('#e9eff6'))
    c.blend(ss(0.002, 0.008, x) * 0.8, hexc('#aab8d0'))
    c.blend(
        ss(0.0010, -0.0010, np.maximum(np.abs(x) - 0.0055, np.abs(y - 0.071) - 0.0062)) * (z > 0.150), hexc('#2b3a66')
    )
    c.blend(ss(0.0008, -0.0008, np.abs(y - 0.1055) - 0.0014), hexc('#55658f'))
    return c.C


def forearm(Q):
    y = Q[:, 1]
    c = Canvas(len(y), WHITE)
    c.blend(ss(0.085, 0.100, y) * 0.6, SHADE)
    c.blend(ss(0.066, 0.058, y) * 0.5, SHADE)
    return c.C


LACES = [(-0.105, 0.262, 0.125), (0.040, 0.175, 0.100), (0.193, 0.122, 0.050), (0.312, 0.092, 0.045)]


def shoe(Q, N, side, lace):
    """Q in the sculpt's own units: z towards the toe"""
    x, y, z = Q.T
    n = len(Q)
    a = np.abs(x)
    c = Canvas(n, hexc('#fafcfe'))
    L = 0.0125
    ln = lambda d, w=L, op=1.0: c.fill(np.abs(d) - w, INK, 0.006, op)
    # quarter, heel counter, eyestay
    c.blend(ss(0.02, -0.08, y) * ss(-0.42, -0.30, z) * ss(0.1, -0.05, z) * 0.35, SHADE)
    d = sd(
        z,
        y,
        np.array(
            [
                (-1.1, 0.14),
                (-0.80, 0.105),
                (-0.60, 0.105),
                (-0.50, -0.02),
                (-0.43, -0.14),
                (-0.375, -0.285),
                (-1.1, -0.285),
            ]
        ),
    )
    c.fill(d, hexc('#3a7ec8'), 0.006)
    c.blend(ss(0.006, -0.006, d) * ss(-0.60, -0.80, z) * 0.8, hexc('#43b4d2'))
    ln(d)
    ES = [
        (-0.36, 0.135),
        (-0.22, 0.255),
        (-0.10, 0.40),
        (0.36, 0.40),
        (0.385, -0.02),
        (0.345, -0.10),
        (0.285, -0.262),
        (0.075, -0.292),
        (0.045, -0.13),
        (-0.05, -0.045),
        (-0.20, 0.03),
        (-0.42, 0.085),
    ]
    d = sd(z, y, np.array(ES))
    c.fill(d, hexc('#3a7ec8'), 0.006)
    c.blend(ss(0.006, -0.006, d) * ss(-0.125, -0.150, y), hexc('#36426e'))
    ln(d)
    ln(np.where(d < 0.004, y + 0.138, 9), 0.009)
    ln(np.where((z > -0.47) & (z < -0.17) & (d > 0), y - np.interp(z, [-0.47, -0.17], [0.005, 0.075]), 9), 0.006, 0.8)
    # toe box with the line across
    TB = [(0.375, -0.01), (0.41, -0.085), (0.55, -0.078), (0.70, -0.055), (0.86, -0.030), (1.1, -0.02)]
    ln(np.where(z > 0.375, sline(z, y, np.array(TB), 0.0), 9), 0.0065, 0.85)
    c.blend(ss(-0.085, -0.18, y) * ss(0.36, 0.42, z) * 0.45, SHADE)
    fl = (a < 0.215) & (z > 0.355) & (z < 0.462) & (y > -0.02)
    c.blend(fl * ss(0.462, 0.452, z) * ss(0.215, 0.205, a), hexc('#43c4ca'))
    ln(np.where((a < 0.225) & (y > -0.02) & (z > 0.36), z - 0.458, 9), 0.009)
    ln(np.where((z > 0.36) & (z < 0.458) & (y > -0.02), a - 0.212, 9), 0.009)
    # sole
    so = y - np.interp(
        z, [-1.0, 0, 0.2, 0.42, 0.62, 0.86, 1.0], [-0.283, -0.292, -0.278, -0.243, -0.225, -0.205, -0.19]
    )
    c.fill(so, hexc('#f3f7fb'), 0.006)
    c.blend(ss(0, -0.02, so) * ss(-0.10, -0.20, so) * 0.5, SHADE)
    ln(so)
    # toe bumper, sweeping back under the toe
    e = np.interp(a, [0, 0.10, 0.16, 0.22, 0.30, 0.38], [-0.055, -0.062, -0.090, -0.150, -0.250, -0.330])
    back = np.interp(y, [-0.60, -0.50, -0.42, -0.33, -0.25, -0.15, -0.05], [0.15, 0.25, 0.42, 0.64, 0.76, 0.83, 0.86])
    d = np.maximum(y - np.where(z > 0.8, e, e), back - z)
    d = np.maximum(d, -(z - 0.1))
    c.fill(d, mix(np.tile(hexc('#44c5cb'), (n, 1)), hexc('#2f6dbb'), ss(-0.17, -0.36, y)[:, None]), 0.006)
    ln(np.where((z > 0.1), d, 9), 0.0105)
    # outsole: light rubber with teal and blue treads
    un = ss(-0.55, -0.80, N[:, 1]) * (y < -0.30)
    O = Canvas(n, hexc('#dfe8f2'))
    r = np.sqrt((x / 0.30) ** 2 + ((z - 0.44) / 0.40) ** 2)
    O.blend(ss(1.02, 0.98, r), hexc('#43bfca'))
    O.blend(ss(0.90, 0.86, r), hexc('#dfe8f2'))
    O.blend(ss(0.62, 0.58, r), hexc('#3a7ec8'))
    r = np.sqrt((x / 0.25) ** 2 + ((z + 0.62) / 0.24) ** 2)
    O.blend(ss(1.03, 0.97, r), hexc('#43bfca'))
    O.blend(ss(0.86, 0.80, r), hexc('#dfe8f2'))
    for z0 in (-0.22, -0.12, -0.02):
        O.blend(ss(0.030, 0.022, np.abs(z - z0 - 0.25 * x**2)) * ss(0.24, 0.22, a), hexc('#b9c8dd'))
    c.C = mix(c.C, O.C, un)
    # collar, tongue, laces
    cl = np.array(
        [
            (-1.1, 0.23),
            (-0.90, 0.20),
            (-0.80, 0.105),
            (-0.70, 0.128),
            (-0.55, 0.098),
            (-0.42, 0.112),
            (-0.32, 0.165),
            (-0.215, 0.252),
            (-0.150, 0.250),
            (-0.135, 0.35),
            (-0.20, 0.52),
            (-0.30, 0.52),
            (-0.45, 0.40),
            (-1.1, 0.45),
        ]
    )
    d = sd(z, y, cl)
    tg = (a < 0.232) & (z > -0.36) & (y > 0.14) & ~((a > 0.185) & (z > -0.245) & (y < 0.47))
    d = np.where(tg, 9, d)
    c.fill(d, hexc('#36426e'), 0.006)
    c.blend(ss(0.0, -0.02, d) * ss(0.2, 0.9, N[:, 1]) * 0.5, NVL)
    ln(d)
    ln(np.where((d < 0) & (a > 0.2), z + 0.262 + 0.18 * (y - 0.35), 9), 0.008)
    t_ = tg & (z < -0.02)
    c.blend(t_ * 1.0, hexc('#f8fbfd'))
    c.blend(t_ * ss(-0.29, -0.315, z) * 0.8, SHADE2)
    c.blend(t_ * ss(0.33, 0.27, y) * 0.6, SHADE)
    gap = (a < 0.262) & (z > -0.165) & (z < 0.372) & (y > -0.02) & (N[:, 1] > -0.8)
    c.blend(gap * 1.0, hexc('#2f5ba6'))
    lw = ss(0.006, 0.014, lace) * (a < 0.29) * (z > -0.175) * (z < 0.385) * (y > 0.0)
    c.blend(lw, WHITE)
    c.blend(lw * ss(0.13, 0.24, a) * 0.55, SHADE)
    c.blend(lw * ss(0.1, -0.5, N[:, 1]) * 0.5, SHADE2)
    ins = (
        (y < 0.42)
        & (z < -0.33)
        & (z > -0.90)
        & (((N * np.c_[x, 0 * x, z + 0.58]).sum(1) < -0.02) | ((a < 0.24) & (y < 0.10) & (N[:, 1] > 0.5)))
        & (np.hypot(x / 0.33, (z + 0.57) / 0.30) < 1.0)
    )
    c.blend(ins * 1.0, hexc('#26305a'))
    return c.C
