"""Eyes, lids, lashes, brows and nose as parametric geometry with expression shapes (head units).
Every curve is drawn in the front view (pixels of the model sheet) and laid onto the face surface."""

import numpy as np
from scipy import ndimage as ndi
from common import cache
from geom import *
from traced import *
from head import eye_outer, ellip


def resample(P, n, closed=False):
    P = np.asarray(P, float)
    d = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]
    t = np.linspace(0, d[-1], n)
    return np.c_[[np.interp(t, d, P[:, k]) for k in range(P.shape[1])]].T


def smooth_curve(P, n):
    """dense Catmull-Rom through P, then n equal arc steps"""
    from curves import catmull

    return resample(catmull(P, 10, closed=False), n)


class Face:
    """front-view height field of the closed face"""

    def __init__(s, f='face_depth'):
        z = np.load(cache(f))
        s.x0, s.y0 = z['x'][0], z['y'][0]
        s.h = z['x'][1] - z['x'][0]
        Z = z['Z'].copy()
        bad = ~np.isfinite(Z)
        i = ndi.distance_transform_edt(bad, return_distances=False, return_indices=True)
        s.Z = ndi.gaussian_filter(Z[tuple(i)], 1.0)
        s.gx, s.gy = np.gradient(s.Z, s.h)

    def _s(s, A, P):
        return ndi.map_coordinates(
            A, [(P[..., 0].ravel() - s.x0) / s.h, (P[..., 1].ravel() - s.y0) / s.h], order=1
        ).reshape(P.shape[:-1])

    def z(s, P):
        return s._s(s.Z, P)

    def n(s, P):
        n = np.stack([-s._s(s.gx, P), -s._s(s.gy, P), np.ones(P.shape[:-1])], -1)
        return n / np.linalg.norm(n, axis=-1, keepdims=True)

    def lift(s, P, o):
        """3d point on the face at front position P, moved out along the normal by o"""
        p = np.concatenate([P, s.z(P)[..., None]], -1)
        return p + s.n(P) * np.asarray(o)[..., None]


RINGS = [-0.20, 0, 0.12, 0.3, 0.5, 0.7, 0.86, 1.0]
NT = 34  # samples along the upper / lower half of the loop


def q2p(P):
    return px(P)


c2 = lambda P: smooth_curve(q2p(P), NT)
# --- open eye
KT, KB = smooth_curve(LASH_TOP, NT), smooth_curve(
    WING_OUT[::-1], NT
)  # outer edge of the lash band (top / bottom), inner corner -> wing tip
IT, IB = smooth_curve(LASH_IN, NT), smooth_curve(WING_IN[::-1], NT)  # inner edge = visible opening
s_ = np.linspace(0, 1, NT)
PX = S  # one picture pixel in head units


def band(center, up, down):
    c = c2(center)
    t = np.gradient(c, axis=0)
    t /= np.linalg.norm(t, axis=1, keepdims=True)
    n = np.c_[-t[:, 1], t[:, 0]]
    u = np.interp(s_, *np.array(up).T) * PX
    d = np.interp(s_, *np.array(down).T) * PX
    return c + n * u[:, None], c - n * d[:, None]


def st_blink():
    a, b = band(
        [
            (572.5, 500),
            (585, 502.5),
            (600, 503.5),
            (615, 503),
            (630, 501),
            (645, 497),
            (658, 490.5),
            (669, 482.5),
            (679, 473),
            (687, 462),
        ],
        [(0, 2), (0.15, 4.5), (0.5, 6.5), (0.8, 5.5), (1, 0.4)],
        [(0, 1.5), (0.15, 2.5), (0.5, 3.5), (0.8, 3), (1, 0.4)],
    )
    m = (a + b) / 2
    return a, m, b, m


def st_happy():
    a, b = band(
        [
            (573, 488),
            (581, 473),
            (592, 459.5),
            (606, 449),
            (622, 443.5),
            (638, 443),
            (652, 446.5),
            (664, 453),
            (674, 461.5),
            (682, 471),
        ],
        [(0, 1), (0.15, 5), (0.5, 7), (0.8, 5.5), (1, 0.6)],
        [(0, 1), (0.15, 2.5), (0.5, 3.5), (0.8, 3), (1, 0.6)],
    )
    m = (a + b) / 2
    return a, m, b, m


def st_wide():
    w = np.sin(np.pi * np.clip(s_ * 1.02, 0, 1)) ** 0.8
    return (
        KT + np.c_[0 * w, 10 * w * PX],
        KB - np.c_[0 * w, 5 * w * PX],
        IT + np.c_[0 * w, 10 * w * PX],
        IB - np.c_[0 * w, 5 * w * PX],
    )


def tie(a, b, c, d):
    """upper and lower lid end in the same point at both corners"""
    e = s_[:, None] ** 5
    return a, b + (a[-1] - b[-1]) * e, c, d + (c[-1] - d[-1]) * e


def st_squint():
    b = st_blink()
    L = lambda A, B, k: A + (B - A) * k
    up = np.c_[0 * s_, 7 * np.sin(np.pi * s_) ** 0.7 * PX]
    return tie(L(KT, b[0], 0.42), KB + up, L(IT, b[2], 0.42), IB + up)


def st_sad():
    dt = np.c_[0 * s_, (5 * (1 - s_) ** 1.5 - 19 * s_**1.3) * PX]
    db = np.c_[0 * s_, (-17 * s_**3) * PX]
    return tie(KT + dt, KB + db, IT + dt, IB + db)


def st_stern():
    dt = np.c_[0 * s_, (-17 * np.sin(np.pi * np.clip(s_ * 0.9 + 0.1, 0, 1)) ** 0.8 * (1 - s_) ** 0.6) * PX]
    return KT + dt, KB + 0, IT + dt, IB + 0


STATES = dict(blink=st_blink, happy=st_happy, wide=st_wide, squint=st_squint, sad=st_sad, stern=st_stern)


def loop(T, B):
    return np.vstack([T, B[-2:0:-1]])  # inner corner -> top -> wing tip -> bottom -> back


def eye_parts(face):
    """returns list of parts for the character-left eye; mirrored by the caller"""
    OUT = eye_outer()
    i0 = np.argmin(np.linalg.norm(OUT - q2p([(562, 506)])[0], axis=1))
    i1 = np.argmin(np.linalg.norm(OUT - q2p([(712, 410)])[0], axis=1))
    O = np.roll(OUT, -i0, 0)
    j = (i1 - i0) % len(OUT)
    OT = resample(O[: j + 1], NT)
    OB = resample(np.vstack([O[j:], O[:1]])[::-1], NT)
    Ol = loop(OT, OB)
    n = len(Ol)
    pc = q2p([(633, 455)])[0]
    Pc = face.lift(pc[None], np.array([0.006]))[0]
    nn = face.n(np.vstack([KT, KB])).mean(0)
    nn /= np.linalg.norm(nn)
    R = 0.42
    C = Pc - nn * R

    def sph(P, o=0.0):
        d = P - C[:2]
        return C[2] + np.sqrt(np.maximum((R + o) ** 2 - (d**2).sum(-1), 1e-6))

    def rings(T, B, iT, iB, closed):
        K = loop(T, B)
        I = loop(iT, iB)
        out = []
        lift = 0.021 if closed else 0.012
        ins = 0.019 if closed else 0.004  # shut lids ride well above the iris
        for v in RINGS:  # the outermost ring lies on the skin around the socket and never moves
            P = Ol * (1 - v) + (K if v > 0 else loop(KT, KB)) * v
            z0 = face.lift(P, np.full(n, 0.0012 + 0.004 * v if v >= 0 else 0.0006))
            zz = np.maximum(z0[:, 2], np.where(v > 0.05, sph(P, lift * min(1, v * 1.6)), -9))
            out.append(np.c_[z0[:, :2], zz])
        skin = np.array(out)
        base = skin[-1]
        M = K * 0.5 + I * 0.5
        e1 = np.c_[K, base[:, 2] + 0.0005]
        zr = np.maximum(face.z(M), sph(M, lift)) + 0.011
        zi = sph(I, ins)
        bnd = np.array(
            [
                e1,
                np.c_[K * 0.8 + I * 0.2, np.maximum(face.z(K), sph(K, lift)) + 0.009],
                np.c_[M, zr],
                np.c_[I * 0.85 + K * 0.15, (zr * 0.6 + zi * 0.4)],
                np.c_[I, zi],
            ]
        )
        return skin, bnd

    sk, bd = rings(KT, KB, IT, IB, False)
    ms, mb = {}, {}
    for k, f in STATES.items():
        a, b = rings(*f(), k in ('blink', 'happy'))
        ms[k] = a - sk
        mb[k] = b - bd

    def grid(A):
        m, n = A.shape[:2]
        i = np.arange(m - 1)[:, None] * n + np.arange(n)[None]
        r = np.arange(m - 1)[:, None] * n + (np.arange(n)[None] + 1) % n
        f = np.concatenate([np.stack([i, r, r + n], -1), np.stack([i, r + n, i + n], -1)]).reshape(-1, 3)
        return A.reshape(-1, 3), f

    def mk(A, M, name, **kw):
        v, f = grid(A)
        return dict(name=name, V=v, F=f, morph={k: d.reshape(-1, 3) for k, d in M.items()}, **kw)

    half = np.r_[np.zeros(NT), np.ones(n - NT)]
    half[[0, NT - 1]] = 0.5
    parts = [mk(sk, ms, 'lid', ring=np.repeat(RINGS, n), lower=np.tile(half, len(RINGS))), mk(bd, mb, 'lash')]
    # eyeball: rings from the middle to beyond the opening
    big = loop(*[a for a in st_wide()[:2]])
    c = pc
    V = [np.r_[c, sph(c[None])[0]]]
    for v in (0.35, 0.70, 1.04):
        P = c + (big - c) * v
        V += list(np.c_[P, sph(P)])
    V = np.array(V)
    f = [[0, 1 + i, 1 + (i + 1) % n] for i in range(n)]
    for r in range(2):
        a = 1 + r * n
        f += [[a + i, a + n + i, a + n + (i + 1) % n] for i in range(n)] + [
            [a + i, a + n + (i + 1) % n, a + (i + 1) % n] for i in range(n)
        ]
    parts.append(dict(name='sclera', V=V, F=np.array(f), morph={}))
    ni = 36
    th = np.arange(ni) / ni * 2 * np.pi
    V = [np.r_[IRIS_C, sph(IRIS_C[None], 0.004)[0]]]
    for v in (0.5, 1.0):
        P = IRIS_C + np.c_[np.cos(th), np.sin(th)] * IRIS_R * v
        V += list(np.c_[P, sph(P, 0.004)])
    f = [[0, 1 + i, 1 + (i + 1) % ni] for i in range(ni)]
    for r in range(1):
        a = 1 + r * ni
        f += [[a + i, a + ni + i, a + ni + (i + 1) % ni] for i in range(ni)] + [
            [a + i, a + ni + (i + 1) % ni, a + (i + 1) % ni] for i in range(ni)
        ]
    parts.append(dict(name='iris', V=np.array(V), F=np.array(f), morph={}))
    # brow: rounded strip
    nb = 26
    T, B = smooth_curve(BROW_TOP, nb), smooth_curve(BROW_BOT, nb)
    vv = np.array([0, 0.12, 0.35, 0.65, 0.88, 1.0])
    hh = np.sqrt(np.maximum(1 - (2 * vv - 1) ** 2, 0))
    t = np.linspace(0, 1, nb)
    lerp = lambda T, B: np.array(
        [
            face.lift(T * (1 - v) + B * v, 0.0015 + 0.017 * a * np.minimum(1, (1 - t) * 5) ** 0.5)
            for v, a in zip(vv, hh)
        ]
    )
    b0 = lerp(T, B)
    rot = (
        lambda P, ang, dx, dy: (P - q2p([(632, 365)])[0])
        @ np.array([[np.cos(ang), np.sin(ang)], [-np.sin(ang), np.cos(ang)]])
        + q2p([(632, 365)])[0]
        + [dx * PX, dy * PX]
    )
    BS = dict(
        browUp=lambda P: rot(P, 0, 0, 13),
        browDown=lambda P: rot(P, 0, 0, -9),
        browSad=lambda P: rot(P, -0.30, 2, 5),
        browStern=lambda P: rot(P, 0.24, -3, -7),
    )
    i = np.arange(len(vv) - 1)[:, None] * nb + np.arange(nb - 1)[None]
    f = np.concatenate([np.stack([i, i + nb, i + nb + 1], -1), np.stack([i, i + nb + 1, i + 1], -1)]).reshape(-1, 3)
    parts.append(
        dict(
            name='brow',
            V=b0.reshape(-1, 3),
            F=f,
            morph={k: (lerp(g(T), g(B)) - b0).reshape(-1, 3) for k, g in BS.items()},
            vv=np.repeat(vv, nb),
            tt=np.tile(t, len(vv)),
        )
    )
    for p in parts:  # make every face look outwards (+z)
        a, b, c_ = (p['V'][p['F'][:, k]] for k in range(3))
        if np.cross(b - a, c_ - a)[:, 2].sum() < 0:
            p['F'] = p['F'][:, ::-1]
    return parts, dict(C=C, R=R, n=nn)


def nose_part():
    g = Grid((-0.15, -0.17, 0.68), (0.15, 0.06, 0.92), 0.004)
    P = g.pts().reshape(*g.n, 3).astype(np.float32)
    a = ellip(P, np.array([0, -0.026, 0.800]), (0.090, 0.041, 0.055))
    b = ellip(P, np.array([0, -0.070, 0.787]), (0.055, 0.043, 0.048))
    d = smin(a, b, 0.045)
    v, f = g.mesh(d)
    return decimate(v, f, 760)
