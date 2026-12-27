"""Cut the closed mouth open along the painted lip line and put a cavity with a tongue behind it (head units)."""

import numpy as np
from paint_head import MOUTH

ANG = np.degrees(np.arctan2(MOUTH[:, 0], MOUTH[:, 2] - 0.45))
ANG_C = ANG[-1]


def ang(P):
    return np.degrees(np.arctan2(np.abs(P[:, 0]), P[:, 2] - 0.45))


def ylip(a):
    return np.interp(a, ANG, MOUTH[:, 1])


def phi(P):
    return P[:, 1] - ylip(ang(P))


def cut(p):
    """split triangles along the lip line; vertices on the line get a twin for the lower jaw. p: head part with per-vertex arrays"""
    keys = [k for k in ('V', 'N', 'hu', 'ao', 'tip') if k in p]
    A = {k: list(p[k]) for k in keys}
    F = [list(f) for f in p['F']]
    H = p['hu']
    f = phi(H)
    near = (H[:, 2] > 0.34) & (H[:, 1] < 0.03) & (H[:, 1] > -0.27) & (ang(H) < ANG_C + 6)
    f = np.where(np.abs(f) < 0.0012, np.sign(f + 1e-12) * 1e-7, f)
    fl = list(f)
    edge = {}
    out = []

    def mid(a, b):
        k = (min(a, b), max(a, b))
        if k not in edge:
            t = fl[a] / (fl[a] - fl[b])
            for q in keys:
                v = np.asarray(A[q][a]) * (1 - t) + np.asarray(A[q][b]) * t
                A[q].append(v / np.linalg.norm(v) if q == 'N' else v)
            fl.append(0.0)
            edge[k] = len(fl) - 1
        return edge[k]

    for tri in F:
        if not (near[tri[0]] and near[tri[1]] and near[tri[2]]):
            out.append(tri)
            continue
        s = [0 if abs(fl[i]) < 1e-6 else np.sign(fl[i]) for i in tri]
        if max(s) <= 0 or min(s) >= 0:
            out.append(tri)
            continue
        for r in range(3):  # rotate so that vertex 0 is alone on its side, or on the line
            a, b, c = tri[r], tri[(r + 1) % 3], tri[(r + 2) % 3]
            sa, sb, sc = [0 if abs(fl[i]) < 1e-6 else np.sign(fl[i]) for i in (a, b, c)]
            if sa == 0 and sb * sc < 0:
                m = mid(b, c)
                out += [[a, b, m], [a, m, c]]
                break
            if sa * sb < 0 and sa * sc < 0:
                m, n = mid(a, b), mid(a, c)
                out += [[a, m, n], [m, b, c], [m, c, n]]
                break
    A = {k: np.array(v) for k, v in A.items()}
    F = np.array(out)
    H = A['hu']
    f = np.array(fl)
    # every triangle is clearly above or below the line; a vertex used by both sides gets a twin that goes with the jaw
    c = f[F]
    low = np.take_along_axis(c, np.abs(c).argmax(1)[:, None], 1)[:, 0] < 0
    zone = (H[:, 2] > 0.34) & (ang(H) < ANG_C - 0.8) & (H[:, 1] < 0.03) & (H[:, 1] > -0.27)
    n = len(H)
    inlow = np.zeros(n, bool)
    inup = np.zeros(n, bool)
    for i in range(3):
        inlow[F[low, i]] = True
        inup[F[~low, i]] = True
    idx = np.where(inlow & inup & zone)[0]
    twin = np.arange(n)
    twin[idx] = n + np.arange(len(idx))
    for k in keys:
        A[k] = np.concatenate([A[k], A[k][idx]])
    F[low] = twin[F[low]]
    g = np.where(inlow & ~inup, -np.maximum(np.abs(f), 1e-6), np.maximum(np.abs(f), 1e-6))
    p.update(A)
    p['F'] = F
    p['phi'] = np.concatenate([g, np.full(len(idx), -1e-6)])
    p['lowlip'] = np.r_[np.zeros(n, bool), np.ones(len(idx), bool)]
    order = np.argsort(ang(H[idx]) * np.where(H[idx, 0] < 0, -1, 1))
    p['lip'] = (idx[order], twin[idx[order]])
    return even_lip(p)


def even_lip(p, r=0.016):
    """below the muzzle the skin is nearly level, so the cut zigzags sideways there: smooth the lip curve on the skin and let the skin around it follow"""
    from geom import onto
    from scipy import sparse

    g, D, _ = skin()
    pj = onto(g, D)
    U, L = p['lip']
    H = p['hu'].copy()
    q = H[U]
    for _ in range(4):
        s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(q, axis=0), axis=1))]
        W = np.exp(-0.5 * ((s[:, None] - s[None]) / r) ** 2)
        t = W @ q / W.sum(1, keepdims=True)
        k = np.clip(np.minimum(s, s[-1] - s) / 0.05, 0, 1)[:, None]
        q = pj(q * (1 - k) + t * k)
    H[U] = H[L] = q
    F = p['F']
    n = len(H)
    e = np.vstack([F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]])
    e = np.vstack([e, e[:, ::-1]])
    A = sparse.coo_matrix((np.ones(len(e)), (e[:, 0], e[:, 1])), shape=(n, n)).tocsr()
    A.data[:] = 1
    dg = np.maximum(np.asarray(A.sum(1)).ravel(), 1)[:, None]
    m = np.zeros(n)
    m[U] = m[L] = 1
    for _ in range(4):
        m = np.maximum(m, 0.72 * np.asarray((A.multiply(m[None, :])).max(1).todense()).ravel())
    fixed = np.zeros(n, bool)
    fixed[U] = fixed[L] = True
    free = (m > 0.25) & ~fixed
    for _ in range(12):
        H[free] = (H + 0.6 * m[:, None] * ((A @ H) / dg - H))[free]
        H[free] = pj(H[free])
    moved = np.linalg.norm(H - p['hu'], axis=1)
    p['V'] = p['V'] + (H - p['hu']) * 0.56
    p['hu'] = H
    f = np.maximum(np.abs(phi(H)), 1e-6)
    f[U] = f[L] = 1e-6
    p['phi'] = np.where(p['phi'] < 0, -f, f)
    print('lip evened, moved up to', moved.max().round(4))
    return p


def wjaw(P, f):
    """share of the jaw bone below the lip line"""
    from paintlib import ss

    a = ang(P)
    return np.where(f < 0, 1.0, 0.0) * ss(ANG_C - 1, 58, a) * ss(0.24, 0.44, P[:, 2]) * ss(-0.36, -0.27, P[:, 1])


def skin():
    from geom import load_sdf
    from scipy import ndimage as ndi

    g, D = load_sdf('head_final')
    return g, D, [a.astype(np.float32) for a in np.gradient(ndi.gaussian_filter(D, 1.0), g.h)]


ROWS = [
    (0.0, None, 0.0),
    (0.06, -0.136, 0.10),
    (0.17, -0.134, 0.60),
    (0.45, -0.128, 1.0),
    (0.80, -0.132, 1.0),
    (1.0, -0.166, 1.0),
    (0.80, -0.196, 1.0),
    (0.45, -0.202, 0.92),
    (0.17, -0.202, 0.38),
    (0.06, -0.202, 0.10),
    (0.0, None, 0.0),
]  # share of the way inwards, height it settles at, how much


def cavity(p):
    """a sheet from the upper lip over the palate to the back and along the jaw floor to the lower lip"""
    U, L = p['lip']
    H = p['hu'][U]
    n = len(U)
    a = ang(H)
    rows = []
    fade = np.clip((ANG_C - a) / 32, 0, 1)
    A = np.c_[np.zeros(n), np.full(n, -0.150), np.full(n, 0.40)]
    for fr, lv, k in ROWS:
        q = H + (A - H) * fr
        q[:, 1] = H[:, 1] if lv is None else H[:, 1] + (lv - H[:, 1]) * k * fade
        rows.append(q)
    V = np.vstack(rows)
    m = len(rows)
    F = []
    g, D, G = skin()
    inner = np.repeat([(0 < r < m - 1) for r in range(m)], n)
    for _ in range(12):  # the sheet never comes through the skin below or above the lips
        d = g.sample(D, V)
        k = inner & (d > -0.010)
        nr = np.stack([g.sample(a_, V[k]) for a_ in G], -1)
        V[k] -= nr / np.maximum(np.linalg.norm(nr, axis=1, keepdims=True), 1e-6) * (d[k] + 0.0105)[:, None]
    from scipy.ndimage import gaussian_filter1d

    V = V.reshape(m, n, 3)
    V[1:-1] = gaussian_filter1d(V[1:-1], 2.0, axis=1, mode='nearest')
    V = V.reshape(-1, 3)
    for r in range(m - 1):
        for i in range(n - 1):
            q = [r * n + i, r * n + i + 1, (r + 1) * n + i + 1, (r + 1) * n + i]
            F += [[q[0], q[1], q[2]], [q[0], q[2], q[3]]]
    F = np.array(F)
    nr = np.cross(V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]])
    r = F[:, 0] // n
    up = r < (m - 1) / 2
    w = np.linalg.norm(nr, axis=1)
    if (nr[up, 1] * w[up]).sum() > 0:
        F = F[:, ::-1]  # palate looks down, floor looks up
    arc = np.r_[0, np.cumsum(np.linalg.norm(np.diff(H, axis=0), axis=1))]
    row = np.repeat(np.arange(m), n).astype(float)
    lat = np.tile(np.sign(H[:, 0]) * a / ANG_C, m)
    fr = np.repeat([q[0] for q in ROWS], n)
    flat = np.c_[np.tile(arc, m), row * 0.045, np.zeros(n * m)]
    wl = wjaw(H, np.full(n, -1.0))
    w = np.where(row > 5.5, np.tile(wl, m), np.where(row > 4.5, 0.35 * np.tile(wl, m), 0.0))
    return dict(name='cavity', V=V, F=F, hu=V, row=row, lat=lat, fr=fr, wj=w, Vuv=flat)


def tongue():
    """a soft flat tongue on the jaw floor (the jaw is only 0.07 thick)"""
    from geom import Grid, decimate
    from head import ellip

    g = Grid((-0.10, -0.225, 0.36), (0.10, -0.172, 0.73), 0.0045)
    P = g.pts().reshape(*g.n, 3)
    d = ellip(P, np.array([0, -0.199, 0.545]), (0.070, 0.0165, 0.150))
    d = d + 0.0055 * np.exp(-((P[..., 0] / 0.010) ** 2)) * (P[..., 1] > -0.197)
    v, f = g.mesh(d.astype(np.float32))
    v, f = decimate(v, f, 300)
    nr = np.cross(v[f[:, 1]] - v[f[:, 0]], v[f[:, 2]] - v[f[:, 0]])
    f = f[nr[:, 1] > 0.05 * np.linalg.norm(nr, axis=1)]
    from geom import compact

    v, f = compact(v, f)
    return dict(name='tongue', V=v, F=f, hu=v, Vuv=np.c_[v[:, 0], v[:, 2], 0 * v[:, 0]])


def teeth(p, n=72):
    """a thin row of upper teeth behind the lip; hidden behind the lower lip while the mouth is shut"""
    from scipy.ndimage import maximum_filter1d, gaussian_filter1d

    U, _ = p['lip']
    L = p['hu'][U]
    A0 = np.r_[0, np.cumsum(np.linalg.norm(np.diff(L, axis=0), axis=1))]
    k = np.where(ang(L) < ANG_C * 0.76)[0]
    s = np.linspace(A0[k[0]], A0[k[-1]], n)
    H = np.c_[[np.interp(s, A0, L[:, c]) for c in range(3)]].T
    H = np.c_[[gaussian_filter1d(H[:, c], 1.5, mode='nearest') for c in range(3)]].T
    ed = np.sin(np.pi * np.linspace(0, 1, n)) ** 0.45
    low = gaussian_filter1d(H[:, 1], 7.0, mode='nearest')
    bot = np.minimum(low - 0.019 * ed, H[:, 1] - 0.012 * ed)
    Y = [H[:, 1] + 0.008, 0.5 * (H[:, 1] + bot), bot]
    g, D, _ = skin()
    A = np.c_[np.zeros(n), np.zeros(n), np.full(n, 0.40)]
    at = lambda fr, y: np.c_[(H + (A - H) * fr[:, None])[:, 0], y, (H + (A - H) * fr[:, None])[:, 2]]
    fr = np.full(n, 0.075)
    O = (0, 0.008, 0.018)
    for _ in range(80):
        out = np.max([g.sample(D, at(fr + o, y)) for o, y in zip(O, Y)], 0) > -0.0135
        fr = np.where(out, fr + 0.003, fr)
    fr = gaussian_filter1d(maximum_filter1d(fr, 7), 4.0)
    V = np.vstack([at(fr + o, y) for o, y in zip(O, Y)])
    F = []
    for r in range(2):
        for i in range(n - 1):
            q = [r * n + i, r * n + i + 1, (r + 1) * n + i + 1, (r + 1) * n + i]
            F += [[q[0], q[1], q[2]], [q[0], q[2], q[3]]]
    F = np.array(F)
    nr = np.cross(V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]])
    c = V[F].mean(1) - [0, -0.16, 0.45]
    if (nr * c).sum() < 0:
        F = F[:, ::-1]
    s0 = s - 0.5 * (s[0] + s[-1])
    return dict(
        name='teeth',
        V=V,
        F=F,
        hu=V,
        arc=np.tile(s0, 3),
        row=np.repeat([0.0, 1.0, 2.0], n),
        Vuv=np.c_[np.tile(s0 - s0[0], 3), np.repeat([0.0, 0.018, 0.034], n), np.zeros(3 * n)],
        along=lambda d: np.tile(np.c_[[np.interp(s, A0, d[:, c]) for c in range(3)]].T, (3, 1)),
    )


GLAD = np.array([(0, 0), (40, 0), (70, 0.006), (90, 0.022), (101.8, 0.036)])


def mouth_shapes(H, f=None):
    """displacements (head units) for smile and sad: the lip line follows a drawn curve, the skin around it fades out"""
    C = (0.239, -0.038, 0.40)
    s = np.where(H[:, 0] >= 0, 1.0, -1.0)
    a = ang(H)
    q = np.c_[np.abs(H[:, 0]), H[:, 1:]]
    fr = np.clip((H[:, 2] - 0.16) / 0.14, 0, 1)
    aa = np.minimum(a, ANG_C)
    d = H[:, 1] - ylip(aa)
    past = np.exp(-((np.maximum(a - ANG_C, 0) / 13) ** 2))
    near = lambda r: np.exp(-((d / r) ** 2))
    g = lambda c, r: np.exp(-(((q - np.asarray(c)) / np.asarray(r)) ** 2).sum(1))
    k = np.interp(aa, GLAD[:, 0], GLAD[:, 1]) * near(0.095) * past * fr
    ck = g((0.30, 0.055, 0.33), (0.11, 0.09, 0.15)) * fr
    sm = np.c_[s * (0.55 * k + 0.006 * ck), k + 0.020 * ck, 0.012 * ck - 0.10 * k]
    k = g(C, (0.095, 0.115, 0.14)) * fr
    m = g((0.150, -0.142, 0.475), (0.060, 0.050, 0.10)) * fr
    sd = np.c_[-s * 0.012 * k, -0.112 * k + 0.036 * m, 0.010 * k]
    return dict(smile=sm, mouthSad=sd)
