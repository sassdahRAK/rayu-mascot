"""Skeleton (body units, bind pose = neutral A-pose) and skin weights."""

import numpy as np
from scipy import sparse
from paintlib import ss
from body_parts import *
from assemble import h2b, shoe_place
import mouth


def Rfrom(d, front=(0, 0, 1)):
    """frame whose -y axis points along d (arm hanging down = identity), z as close to front as possible"""
    y = -np.asarray(d, float) / np.linalg.norm(d)
    z = np.asarray(front, float)
    z = z - (z @ y) * y
    z /= np.linalg.norm(z)
    x = np.cross(y, z)
    return np.stack([x, y, z], 1)


def joints():
    J = []
    I = np.eye(3)

    def add(n, p, parent, R=I):
        J.append(dict(name=n, p=np.asarray(p, float), parent=parent, R=np.asarray(R, float)))

    add('root', (0, -0.953, -0.05), None)
    add('hips', (0, -0.330, -0.055), 'root')
    add('spine', (0, -0.200, -0.055), 'hips')
    add('chest', (0, 0.010, -0.060), 'spine')
    add('torso', (0, 0.010, -0.040), 'chest')
    add('neck', (0, 0.250, -0.075), 'chest')
    add('head', (0, 0.318, -0.080), 'neck')
    add('jaw', h2b(np.array([0, -0.045, 0.315])), 'head')
    add('hair', h2b(np.array([0.03, 0.57, 0.20])), 'head')
    A, L = arm_axis()
    A = squash(A) * [-1, 1, 1]
    at = lambda s: np.array([np.interp(s, L, A[:, k]) for k in range(3)])
    hp, HR = hand_frame()
    for s, S in ((1, 'L'), (-1, 'R')):
        m = np.array([s, 1, 1])
        M = np.diag(m)
        mir = lambda R: M @ R @ M
        add('ear' + S, h2b(np.array([0.330, 0.500, 0.010])) * m, 'head')
        add('ear2' + S, h2b(np.array([0.440, 0.710, 0.000])) * m, 'ear' + S)
        add('eye' + S, h2b(EYE['C']) * m, 'head')
        sh, el = at(0.012), at(0.250)
        wr = hp + HR @ np.array([0, 0.010, 0])
        add('clav' + S, np.array([0.070, 0.185, -0.070]) * m, 'chest')
        R1 = Rfrom(el - sh)
        R2 = Rfrom(wr - el)
        add('shoulder' + S, sh * m, 'clav' + S, mir(R1))
        add('twist' + S, (sh + (el - sh) * 0.5) * m, 'shoulder' + S, mir(R1))
        add('elbow' + S, el * m, 'twist' + S, mir(R2))
        add('fore' + S, (el + (wr - el) * 0.55) * m, 'elbow' + S, mir(R2))
        add('wrist' + S, wr * m, 'fore' + S, mir(HR))
        for i, f in enumerate(FING):
            d = fdir(f)
            b = np.array([0, f['y'] + 0.006, f['z']])
            Rf = HR @ Rfrom(d)
            add(f'f{i}a' + S, (hp + HR @ b) * m, 'wrist' + S, mir(Rf))
            add(f'f{i}b' + S, (hp + HR @ (b + d * (f['l'] * 0.50))) * m, f'f{i}a' + S, mir(Rf))
        Rt = HR @ Rfrom(THD, (0.3, 0, 1))
        add('tha' + S, (hp + HR @ TH0) * m, 'wrist' + S, mir(Rt))
        add('thb' + S, (hp + HR @ (TH0 + THD * THL * 0.52)) * m, 'tha' + S, mir(Rt))
        cx = lambda y: np.array([leg_at(y)[0], y, leg_at(y)[2]])
        add('hip' + S, np.array([0.128, -0.385, -0.058]) * m, 'hips')
        add('knee' + S, cx(-0.605) * m, 'hip' + S)
        add('ankle' + S, np.array([0.183, -0.795, -0.082]) * m, 'knee' + S)
        t = shoe_place(np.array([[0, -0.42, 0.34]]), 1)[0]
        add('toe' + S, t * m, 'ankle' + S)
    p, r, T, Sx, Nn, Lt = tail_frame()
    q = lambda A, s: np.array([np.interp(s * Lt[-1], Lt, A[:, k]) for k in range(3)])
    for i, t in enumerate(TAILT):
        d = q(T, t)
        d /= np.linalg.norm(d)
        z = -d
        x = np.cross([0, 1, 0], z)
        x /= np.linalg.norm(x)
        y = np.cross(z, x)
        add(f'tail{i+1}', q(p, t), 'hips' if i == 0 else f'tail{i}', np.stack([x, y, z], 1))
    return J


TAILT = [0, 0.15, 0.30, 0.46, 0.62, 0.78]
EYE = None


def smooth(F, n, W, it, keep=None):
    e = np.vstack([F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]])
    A = sparse.coo_matrix(
        (np.ones(len(e) * 2), (np.r_[e[:, 0], e[:, 1]], np.r_[e[:, 1], e[:, 0]])), shape=(n, n)
    ).tocsr()
    A.data[:] = 1
    d = np.maximum(np.asarray(A.sum(1)).ravel(), 1)
    A = sparse.diags(1 / d) @ A
    for _ in range(it):
        W2 = 0.5 * W + 0.5 * (A @ W)
        W = W2 if keep is None else np.where(keep[:, None], W, W2)
    return W


XS = lambda y: np.interp(
    y, [-0.1, 0.03, 0.0621, 0.118, 0.193, 0.249, 0.30], [0.268, 0.262, 0.2175, 0.226, 0.240, 0.262, 0.275]
)


def jacket_w(R, F, B, smoothit=12):
    """R: raw jacket coordinates"""
    x, y, z = R.T
    a = np.abs(x)
    n = len(R)
    W = np.zeros((n, len(B)))
    A, L = arm_axis()
    from paint_body import nearest

    s = np.interp(nearest(np.c_[-a, y, z], A), np.arange(len(L)), L)
    arm = ss(-0.055, 0.060, a - XS(y)) * np.where((y < 0.0) & (a < 0.262), 0, 1.0)
    arm = np.where((y > 0.262), arm * ss(0.30, 0.26, y), arm)
    hip, ch = ss(-0.10, -0.27, y), ss(-0.14, 0.05, y)
    sp = np.clip(1 - hip - ch, 0, 1)
    t = hip + ch + sp
    hip, ch, sp = hip / t, ch / t, sp / t
    tc = np.degrees(np.arctan2(a, z + 0.10))
    yc = np.interp(
        tc,
        [0, 10, 20, 30, 40, 50, 60, 80, 90, 100, 110, 120, 130, 140, 150, 180],
        [
            0.128,
            0.141,
            0.178,
            0.201,
            0.217,
            0.234,
            0.244,
            0.255,
            0.244,
            0.220,
            0.181,
            0.145,
            0.118,
            0.097,
            0.085,
            0.075,
        ],
    )
    hood = ss(-0.01, 0.03, y - yc) * (a < 0.30)
    nk = 0.42 * ss(0.25, 0.36, y) * hood
    cl = 0.62 * ss(0.09, 0.21, a) * ss(0.05, 0.17, y) * (1 - hood * 0.55)
    tor = ss(-0.27, -0.12, y) * ss(0.17, 0.05, y) * ss(0.24, 0.16, a)
    b = 1 - arm
    W[:, B['hips']] = b * hip
    W[:, B['spine']] = b * sp
    c = b * ch * (1 - nk) * (1 - cl)
    W[:, B['neck']] = b * ch * nk
    W[:, B['torso']] = c * tor + W[:, B['spine']] * tor * 0.5
    W[:, B['spine']] *= 1 - tor * 0.5
    W[:, B['chest']] = c * (1 - tor)
    e = ss(0.250 - 0.058, 0.250 + 0.050, s)
    for S, m in (('L', x >= 0), ('R', x < 0)):
        W[:, B['clav' + S]] = b * ch * (1 - nk) * cl * m
        tw = ss(0.035, 0.215, s)
        W[:, B['shoulder' + S]] = arm * (1 - e) * (1 - tw) * m
        W[:, B['twist' + S]] = arm * (1 - e) * tw * m
        W[:, B['elbow' + S]] = arm * e * m
    return smooth(F, n, W, smoothit) if smoothit else W


def weights(p, B, P):
    k = p['name']
    V = p['V']
    n = len(V)
    W = np.zeros((n, len(B)))
    S = 'L' if p.get('side', 1) > 0 else 'R'
    one = lambda b, w=1.0: W.__setitem__((slice(None), B[b]), W[:, B[b]] + w)
    if k == 'head':
        H = p['hu']
        a = np.abs(H[:, 0])
        wj = mouth.wjaw(H, p['phi'])
        e = (a - 0.33) * 0.414 + (H[:, 1] - 0.50) * 0.910
        lat = ss(0.0, 0.05, p['bare']) * ss(0.27, 0.31, H[:, 1]) * ss(0.10, 0.16, a) * (1 - ss(0.0, 0.02, p['hair']))
        w1 = ss(-0.05, 0.20, e) * lat
        w2 = ss(0.16, 0.40, e) * w1
        h = ss(0.004, 0.09, p['hair']) * (H[:, 1] > 0.35) * (a < 0.32) * 0.85
        for q, m in (('L', H[:, 0] >= 0), ('R', H[:, 0] < 0)):
            W[:, B['ear' + q]] = (w1 - w2) * m
            W[:, B['ear2' + q]] = w2 * m
        W[:, B['hair']] = h * (1 - w1)
        W[:, B['jaw']] = wj * (1 - w1)
        W[:, B['head']] = 1 - W.sum(1)
        lip = np.zeros(n, bool)
        lip[p['lip'][0]] = True
        lip[p['lip'][1]] = True
        W = smooth(p['F'], n, W, 5, lip)
        return W
    if k == 'cavity':
        one('jaw', p['wj'])
        one('head', 1 - p['wj'])
        return W
    if k == 'tongue':
        w = ss(0.40, 0.56, p['hu'][:, 2]) * 0.25 + 0.72
        one('jaw', w)
        one('head', 1 - w)
        return W
    if k in ('lid', 'lash', 'sclera', 'brow', 'nose', 'teeth'):
        one('head')
        return W
    if k == 'iris':
        one('eye' + S)
        return W
    if k == 'neck':
        y = V[:, 1]
        h = ss(0.285, 0.365, y) * 0.75
        c = ss(0.275, 0.165, y)
        one('head', h)
        one('chest', c)
        one('neck', 1 - h - c)
        return W
    if k == 'jacket':
        return jacket_w(p['raw'], p['F'], B)
    if k == 'pull':
        c = np.array([[0, 0.095, 0.14]])
        w = jacket_w(c, None, B, 0)
        return np.repeat(w, n, 0)
    if k == 'pants':
        x, y = V[:, 0], V[:, 1]
        hp = ss(-0.335, -0.470, y)
        hp = hp * ss(-0.002, 0.050, np.abs(x)) + hp * (1 - ss(-0.002, 0.050, np.abs(x))) * 0.45
        kn = ss(-0.540, -0.668, y)
        an = ss(-0.745, -0.815, y)
        for q, m in (('L', ss(-0.03, 0.03, x)), ('R', ss(0.03, -0.03, x))):
            W[:, B['hip' + q]] = hp * (1 - kn) * m
            W[:, B['knee' + q]] = hp * kn * (1 - an) * m
            W[:, B['ankle' + q]] = hp * kn * an * m
        W[:, B['hips']] = 1 - hp
        return smooth(p['F'], n, W, 5)
    if k == 'shoe':
        t = ss(0.20, 0.50, p['loc'][:, 2])
        one('toe' + S, t)
        one('ankle' + S, 1 - t)
        return W
    if k == 'tail':
        from paint_body import nearest

        c, r, T, Sx, Nn, L = tail_frame()
        t = np.interp(nearest(V, c), np.arange(len(L)), L) / L[-1]
        J = np.array(TAILT)
        # each joint moves the piece behind it: blend over +-7% of the length around the joint
        cum = np.stack([np.ones(n)] + [ss(j - 0.075, j + 0.075, t) for j in J[1:]], 1)
        for i in range(len(J)):
            W[:, B[f'tail{i+1}']] = cum[:, i] - (cum[:, i + 1] if i + 1 < len(J) else 0)
        root = ss(0.06, 0.0, t) * 0.6
        W *= (1 - root)[:, None]
        W[:, B['hips']] += root
        return smooth(p['F'], n, W, 3)
    if k in ('band', 'forearm'):
        one('fore' + S)
        return W
    if k == 'glove':
        Q = p['loc']
        tot = np.zeros(n)
        for i, f in enumerate(FING):
            d = fdir(f)
            b = np.array([0, f['y'] + 0.006, f['z']])
            q = Q - b
            al = q @ d
            r = np.linalg.norm(q - al[:, None] * d, axis=1)
            w = ss(-0.016, 0.014, al) * ss(f['r'] + 0.020, f['r'] + 0.008, r)
            W[:, B[f'f{i}a' + S]] = w
            tot += w
        q = Q - TH0
        al = q @ THD
        r = np.linalg.norm(q - al[:, None] * THD, axis=1)
        w = ss(-0.012, 0.034, al) * ss(THR + 0.024, THR + 0.010, r) * (1 - np.clip(tot, 0, 1))
        W[:, B['tha' + S]] = w
        tot += w
        W /= np.maximum(tot, 1)[:, None]
        W[:, B['wrist' + S]] = 1 - W.sum(1)
        return smooth(p['F'], n, W, 4)
    if k in ('f0', 'f1', 'f2', 'thumb'):
        base = {'f0': 0, 'f1': 1, 'f2': 2}.get(k)
        a, b = (f'f{base}a', f'f{base}b') if base is not None else ('tha', 'thb')
        jt = [j for j in P if j['name'] == b + S][0]['p']
        j0 = [j for j in P if j['name'] == a + S][0]['p']
        d = jt - j0
        L = np.linalg.norm(d)
        d /= L
        w = ss(L - 0.020, L + 0.020, (V - j0) @ d)
        one(b + S, w)
        one(a + S, 1 - w)
        return W
    raise KeyError(k)
