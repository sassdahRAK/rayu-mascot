"""Paint for the head, eyes, brows and nose. Shapes are traced from the model sheet (front view pixels)."""

import numpy as np
from paintlib import *
from traced import *

MOUTH = np.array(
    [
        (0, -0.148, 0.735),
        (0.02, -0.163, 0.72),
        (0.04, -0.174, 0.695),
        (0.06, -0.180, 0.66),
        (0.08, -0.179, 0.625),
        (0.10, -0.174, 0.585),
        (0.12, -0.167, 0.55),
        (0.14, -0.153, 0.50),
        (0.158, -0.138, 0.46),
        (0.173, -0.123, 0.44),
        (0.199, -0.093, 0.42),
        (0.217, -0.068, 0.408),
        (0.239, -0.038, 0.40),
    ]
)


def fpx(a, y):
    return 512 + a / S, 683 - (y + 0.28) / S


def aff(src, dst):
    A = np.c_[np.asarray(src, float), np.ones(3)]
    M = np.linalg.solve(A, np.asarray(dst, float))
    return lambda x, y: (np.c_[x, y, np.ones(len(x))] @ M).T


EARMAP = aff([(0.53, 0.94), (0.15, 0.645), (0.51, 0.30)], [(760, 65), (583, 230), (755, 385)])
WCHEEK = [
    (380, 300),
    (600, 300),
    (622, 440),
    (645, 494),
    (657, 487),
    (680, 478),
    (700, 470),
    (720, 467),
    (742, 469.5),
    (730, 472),
    (719, 478),
    (735, 479),
    (760, 487),
    (780, 494),
    (804, 504),
    (790, 516),
    (775, 529),
    (760, 538),
    (744, 546),
    (760, 546.5),
    (775, 545),
    (765, 556),
    (750, 570),
    (735, 579),
    (720, 587),
    (732, 590),
    (744, 594),
    (730, 603),
    (710, 615),
    (685, 628),
    (640, 650),
    (600, 690),
    (560, 760),
    (380, 760),
]
WPURE = [
    (380, 300),
    (600, 300),
    (622, 440),
    (645, 494),
    (657, 487),
    (680, 478),
    (700, 470),
    (720, 467),
    (742, 469.5),
    (730, 472),
    (719, 478),
    (735, 479),
    (760, 487),
    (780, 494),
    (804, 504),
    (780, 513),
    (755, 527),
    (735, 535),
    (715, 541),
    (731, 548),
    (744, 560),
    (735, 570),
    (715, 580),
    (691, 592),
    (702, 595.5),
    (712, 598),
    (690, 608),
    (660, 620),
    (625, 634),
    (590, 645),
    (540, 650),
    (500, 652),
    (380, 652),
]
ESHADOW = [
    (577, 392),
    (567, 408),
    (560, 428),
    (557, 450),
    (556, 474),
    (551, 500),
    (566, 512),
    (580, 508),
    (640, 505),
    (668, 488),
    (692, 468),
    (712, 440),
    (720, 414),
    (712, 392),
    (698, 377),
    (676, 366),
    (652, 361),
    (625, 366),
    (600, 379),
]
EAR_IN = [
    (657, 281),
    (667, 250),
    (680, 222),
    (695, 190),
    (715, 155),
    (735, 130),
    (750, 113),
    (758, 106),
    (765, 115),
    (772, 140),
    (776, 170),
    (777, 205),
    (774, 240),
    (765, 280),
    (752, 312),
    (733, 346),
    (715, 322),
    (690, 299),
    (668, 287),
]
EAR_GRAY = [
    (657, 281),
    (667, 250),
    (680, 222),
    (695, 190),
    (715, 155),
    (735, 130),
    (750, 113),
    (758, 106),
    (761, 122),
    (748, 146),
    (738, 170),
    (736, 200),
    (739, 218),
    (742, 204),
    (745, 228),
    (740, 284),
    (750, 270),
    (744, 298),
    (735, 320),
    (733, 346),
    (715, 322),
    (690, 299),
    (668, 287),
]


def head(P, N, ear, hair, tuft=None):
    """P,N in head units. ear: >0 on the ears (distance from the bare skull), hair: >0 on the strands"""
    x, y, z = P.T
    a = np.abs(x)
    X, Y = fpx(a, y)
    n = len(P)
    k = ss(690, 800, X)
    Yd = Y + k * np.interp(Y, [380, 470, 506, 560, 620], [-26, -26, -19, 7, 7])
    c = Canvas(n, WHITE)
    # soft fade of the temples into blue / cyan
    u = X + 0.85 * (Yd - 400)
    fade = ss(712, 772, u)
    fld = ss(0.33, 0.05, z - 0.25 * np.clip(-y - 0.02, 0, 0.3))
    side = mix(
        mix(np.tile(hexc('#45bccd'), (n, 1)), hexc('#3f97d4'), ss(0.0, 0.55, fld)),
        hexc('#3c7cc9'),
        ss(0.45, 1.0, fld),
    )
    side = mix(side, hexc('#3f9dd6'), ss(0.02, -0.16, y) * ss(0.9, 0.3, fld) * 0.55)
    side = mix(side, hexc('#4a90da'), ss(0.18, 0.34, y) * 0.6)
    low = ss(462, 476, Yd)
    c.blend(1 - (1 - fade) * (1 - low * ss(636, 664, X)), side)
    c.fill(sd(X, Yd, [(738, 450), (750, 456), (764, 465), (752, 461)]), LCY, 1.5)
    c.fill(sd(X, Yd, WCHEEK), mix(WHITE, SHADE, 0.95), 1.2)
    c.fill(sd(X, Yd, WPURE), WHITE, 1.2)
    up = ss(463, 455, Yd)
    c.blend(up * (1 - fade), WHITE)
    # the grey-blue hollow around the eye, darker towards the nose bridge
    e = sd(X, Y, curve(ESHADOW, 5, True))
    c.blend(
        ss(7, -9, e)
        * (0.55 + 0.35 * ss(640, 560, X))
        * (z > 0.1)
        * (1 - ss(438, 466, Y) * ss(572, 592, X) * ss(716, 696, X)),
        hexc('#c6d5e6'),
    )
    # back of the head
    Sb = 0.00412
    Xb, Yb = a / Sb, 312 - (y - 0.11) / Sb
    CAP = [
        (-40, -60),
        (0, -60),
        (200, -60),
        (200, 150),
        (110, 206),
        (121, 222),
        (108, 226),
        (123, 244),
        (111, 249),
        (127, 268),
        (114, 272),
        (131, 292),
        (117, 295),
        (137, 313),
        (114, 314),
        (127, 328),
        (100, 327),
        (108, 341),
        (80, 338),
        (84, 350),
        (56, 345),
        (52, 356),
        (28, 349),
        (20, 360),
        (0, 351),
        (-40, 351),
    ]
    g = Canvas(n, hexc('#3f80cc'))
    g.C = side.copy()
    g.blend(ss(-0.05, -0.30, z) * 0.85, hexc('#4487d0'))
    g.blend(ss(335, 375, Yb) * 0.6, hexc('#3a72c0'))
    d = sd(Xb, Yb, CAP)
    g.fill(d, mix(WHITE, hexc('#cfe2f6'), ss(262, 345, Yb)[:, None]) if False else WHITE, 1.2)
    g.fill(sline(Xb, Yb, curve([(98, 352), (118, 341), (136, 338)], 6), [0.3, 1.6, 0.2]), SKY, 1.0)
    g.fill(sline(Xb, Yb, curve([(128, 322), (142, 319), (158, 322)], 6), [0.3, 1.6, 0.2]), SKY, 1.0)
    wb = ss(0.10, -0.06, z)
    c.C = mix(c.C, g.C, wb)
    # ears
    ex, ey = EARMAP(a, y)
    E = Canvas(n, hexc('#2b4c9b'))
    fr = ss(-0.15, 0.25, N[:, 2])
    jag = 175 + 9 * np.abs(((ex / 11.0) % 2) - 1) * 2 - 9
    Lp = ss(772, 752, ex)
    cy = ss(jag - 3, jag + 3, ey) * Lp
    E.blend(ss(95, 165, ey) * Lp * 0.8, hexc('#3260b2'))
    E.blend(cy, hexc('#3fbcc9'))
    E.blend(cy * ss(655, 600, ex) * 0.75, hexc('#4cb0dd'))
    rr = 1 - Lp
    j2 = 218 - 10 * ((ex - 775) / 12.0)
    E.blend(rr * ss(j2 - 3, j2 + 3, ey), hexc('#36a3c4'))
    E.blend(ss(302, 326, ey) * ss(700, 730, ex), hexc('#3a6fc2'))
    edge = sline(
        ex,
        ey,
        curve([(564, 240), (577, 219), (594, 196), (619, 166), (654, 132), (694, 101), (724, 80)], 6),
        [12, 12, 11, 8, 4],
    )
    E.blend(ss(2.0, -2.0, edge) * 0.85 * fr, hexc('#58a6e4'))
    B = Canvas(n, hexc('#3c66bd'))
    r = np.sqrt(((ex - 668) / 62) ** 2 + ((ey - 205) / 78) ** 2)
    B.blend(ss(1.35, 0.15, r), hexc('#4cc4d2'))
    B.blend(ss(150, 70, ey) * 0.8, hexc('#2f4fa6'))
    B.blend(
        ss(3, -3, sline(ex, ey, curve([(780, 120), (792, 200), (786, 290), (764, 350)], 6), 9.0)), hexc('#55b0e8')
    )
    E.C = mix(B.C, E.C, fr)
    ei = sd(ex, ey, curve(EAR_IN, 5, True))
    inn = ss(1.5, -1.5, ei) * fr
    I = mix(np.tile(hexc('#f3f8fc'), (n, 1)), hexc('#b7c4dc'), ss(1.5, -1.5, sd(ex, ey, EAR_GRAY)))
    E.C = mix(E.C, I, inn)
    E.blend(ss(3.6, 2.2, np.abs(ei + 0.5)) * fr, INK)
    base = np.interp(
        a,
        [0.10, 0.15, 0.173, 0.235, 0.317, 0.358, 0.42, 0.47, 0.53],
        [0.70, 0.672, 0.650, 0.585, 0.515, 0.462, 0.370, 0.300, 0.262],
    )
    bk = ss(0.004, -0.004, base - y) * ss(0.13, 0.15, a)
    fb = np.where(
        ex < 662,
        ss(1.6, -1.6, ey - (231 + (ex - 583) * 0.66 + 7 * np.sin(np.clip((ex - 583) / 75, 0, 1) * np.pi))),
        ss(0.004, 0.009, ear),
    )
    we = np.where(z < 0.02, bk, fb) * (1 - ss(0.007, 0.013, hair)) * ss(0.262, 0.274, y) * ss(0.09, 0.11, a)
    c.C = mix(c.C, E.C, we)
    c.blend(ss(0.007, 0.013, hair), WHITE)
    if tuft is not None:
        tw = ss(0.003, 0.008, tuft) * ss(0.40, 0.42, y) * ss(0.26, 0.28, a) * (z > -0.05)
        c.blend(tw, WHITE)
        c.blend(tw * ss(0.40, 0.33, a) * 0.5, SHADE)
    # soft modelling of the face: nose bridge sides, brow hollow
    c.blend(np.exp(-(((X - 566) / 20) ** 2 + ((Y - 512) / 46) ** 2)) * (z > 0.2) * 0.62, hexc('#cbd8e8'))
    c.blend(np.exp(-(((X - 530) / 34) ** 2 + ((Y - 462) / 34) ** 2)) * (z > 0.3) * 0.28, hexc('#d3deec'))
    c.blend(np.exp(-(((X - 600) / 60) ** 2 + ((Y - 655) / 16) ** 2)) * (z > 0.2) * 0.5, hexc('#cbd8e8'))
    # mouth, dimple, philtrum
    m = np.r_[MOUTH[:0:-1] * [-1, 1, 1], MOUTH]
    lw = np.interp(np.abs(np.linspace(-1, 1, len(m))), [0, 0.8, 1], [0.0072, 0.0072, 0.0085])
    c.fill(sline3(P, curve(m, 5), lw), INK, 0.0016)
    f = (z > 0.25) & (N[:, 2] > -0.2)
    dm = sline(
        X, Y, curve([(611, 578), (619, 571.5), (628, 570.5), (637, 574), (645, 581)], 6), [0.2, 2.4, 3.1, 2.0, 0.2]
    )
    c.blend(ss(0.8, -0.8, dm) * f, INK)
    ph = sline(X, Y, [(512, 600), (512, 627)], 2.7)
    c.blend(ss(0.8, -0.8, ph) * (z > 0.6), INK)
    return c.C


def lid(P, ring, lower):
    x, y = np.abs(P[:, 0]), P[:, 1]
    X, Y = fpx(x, y)
    C = head(
        np.c_[P[:, 0], P[:, 1], np.full(len(P), 0.4)],
        np.tile([0, 0, 1.0], (len(P), 1)),
        np.full(len(P), -1.0),
        np.full(len(P), -1.0),
    )
    c = Canvas(len(P), WHITE)
    c.C = C
    band = np.vstack([px2(CREASE), px2(LASH_TOP)[::-1]])
    c.fill(sd(X, Y, band), hexc('#f7fafd'), 2.2)
    c.fill(sline(X, Y, curve(px2(CREASE), 6), [0.1, 0.9, 1.2, 1.0, 0.1]), SHADE2, 1.0)
    c.blend(ss(0.22, 0.62, ring) * ss(0.55, 0.95, lower), WHITE)
    return c.C


def px2(P):
    X, Y = fpx(P[:, 0], P[:, 1])
    return np.c_[X, Y]


def sclera(P):
    X, Y = fpx(np.abs(P[:, 0]), P[:, 1])
    c = Canvas(len(P), hexc('#fdfeff'))
    li = px2(LASH_IN)
    d = sline(X, Y, curve(li, 6), [6, 13, 17, 17, 15])
    c.fill(d, hexc('#c5cce3'), 1.2)
    return c.C


def iris(P, side):
    X, Y = fpx(np.abs(P[:, 0]), P[:, 1])
    ic = px2(IRIS_C[None])[0]
    dx, dy = (X - ic[0]), (Y - ic[1])
    n = len(P)
    c = Canvas(n, hexc('#13245a'))
    r2 = np.sqrt((dx / 26.3) ** 2 + (dy / 39.3) ** 2)
    t = (dy + 40) / 80
    g = mix(
        mix(np.tile(hexc('#223a80'), (n, 1)), hexc('#3a72b6'), ss(0.35, 0.60, t)), hexc('#62e4e8'), ss(0.56, 0.82, t)
    )
    g = mix(g, hexc('#4fb8dd'), ss(0.52, 0.6, t) * ss(0.72, 0.6, t) * 0.8)
    c.C = mix(c.C, g, ss(1.02, 0.97, r2))
    pc = px2(PUP_C[None])[0]
    rp = np.sqrt(((X - pc[0]) / 17.4) ** 2 + ((Y - pc[1]) / 27.0) ** 2)
    c.C = mix(c.C, hexc('#101c49'), ss(1.04, 0.97, rp))
    hx, hy = px2(HI_C[None])[0] - ic
    hx = hx if side > 0 else -hx
    rh = np.sqrt(((dx - hx) / 8.6) ** 2 + ((dy - hy) / 9.4) ** 2)
    c.C = mix(c.C, hexc('#0f1a42'), ss(1.32, 1.2, rh))
    c.C = mix(c.C, hexc('#ffffff'), ss(1.04, 0.95, rh))
    rl = np.sqrt(((dx - (11 if side > 0 else -11)) / 4.2) ** 2 + ((dy - 22) / 4.2) ** 2)
    c.C = mix(c.C, hexc('#d9fbff'), ss(1.1, 0.8, rl) * 0.85)
    return c.C


def brow(tt, vv):
    n = len(tt)
    c = Canvas(n, hexc('#0f1b42'))
    f = mix(np.tile(hexc('#2c509a'), (n, 1)), hexc('#15275f'), ss(0.35, 0.8, tt))
    w = ss(0.12, 0.2, vv) * ss(0.76, 0.66, vv) * ss(0.02, 0.06, tt) * ss(0.93, 0.8, tt)
    c.C = mix(c.C, f, w)
    return c.C


def nose(P, N):
    x, y, z = P.T
    n = len(P)
    c = Canvas(n, hexc('#1b2e68'))
    c.blend(ss(-0.03, -0.10, y), hexc('#142353'))
    q = np.sqrt((x / 0.066) ** 2 + ((y - 0.002) / 0.016) ** 2)
    c.blend(ss(1.1, 0.75, q) * (N[:, 1] > 0.1), hexc('#6d8fc9'))
    c.blend(ss(1.6, 1.0, q) * 0.35, hexc('#3f62a8'))
    nn = np.sqrt(((np.abs(x) - 0.052 + 0.25 * (y + 0.06)) / 0.017) ** 2 + ((y + 0.062) / 0.020) ** 2)
    c.blend(ss(1.15, 0.8, nn) * (z > 0.74), hexc('#0a1230'))
    return c.C
