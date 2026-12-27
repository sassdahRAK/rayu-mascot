"""Textures: every texel of the atlas knows its place on the body and gets its paint from there."""

import numpy as np
from geom import *
import atlas
import paint_head as ph
import paint_body as pb
import paintlib as pl
from scipy import ndimage as ndi
from common import cache, sculpt
from assemble import *

HEADP = (
    'head',
    'lid',
    'lash',
    'sclera',
    'iris',
    'brow',
    'nose',
    'cavity',
    'tongue',
    'teeth',
)  # painted in the head texture
DENS = dict(
    cavity=1.2,
    tongue=1.0,
    teeth=1.2,
    pull=1.6,
    head=1.0,
    lid=1.35,
    lash=0.8,
    sclera=1.3,
    iris=3.0,
    brow=1.2,
    nose=1.0,
    neck=0.7,
    jacket=1.0,
    pants=0.72,
    tail=0.8,
    shoe=1.15,
    glove=1.1,
    band=1.15,
    forearm=0.7,
    f0=0.7,
    f1=0.7,
    f2=0.7,
    thumb=0.7,
)


def paint_cavity(row, lat, fr):
    n = len(row)
    c = pl.Canvas(n, pl.hexc('#3a1c46'))
    c.blend(pl.ss(0.30, 0.95, fr), pl.hexc('#170f35'))
    c.blend(pl.ss(0.055, 0.035, fr), pl.hexc('#13214a'))
    return c.C


def paint_teeth(arc, row):
    c = pl.Canvas(len(arc), pl.hexc('#fbfdff'))
    j = np.abs(((arc / 0.052 + 0.5) % 1) - 0.5) * 2
    c.blend(pl.ss(0.90, 0.97, j) * 0.45, pl.hexc('#a9b8d2'))
    c.blend(pl.ss(1.78, 1.97, row), pl.hexc('#8c9bbd'))
    return c.C


def paint_tongue(P):
    x, y, z = P.T
    c = pl.Canvas(len(P), pl.hexc('#f58ea4'))
    c.blend(pl.ss(0.013, 0.003, np.abs(x)) * pl.ss(0.66, 0.60, z) * 0.65, pl.hexc('#d4607e'))
    c.blend(pl.ss(0.52, 0.40, z) * 0.6, pl.hexc('#b84a72'))
    return c.C


def paint(p, ij, tid, bary, fld):
    k = p['name']
    g = lambda *a: atlas.texels(p, tid, bary, *a)[1]
    if k == 'head':
        H, N = g(p['hu'], p['N'])
        fg, bare, noh, nt = fld
        return ph.head(H, N, fg.sample(bare, H), fg.sample(noh, H), fg.sample(nt, H))
    if k == 'lid':
        H, r, l = g(p['hu'], p['ring'], p['lower'])
        return ph.lid(H, r, l)
    if k == 'lash':
        return np.tile(pl.hexc('#0f1b42'), (len(ij[0]), 1))
    if k == 'sclera':
        (H,) = g(p['hu'])
        return ph.sclera(H)
    if k == 'iris':
        (H,) = g(p['hu'])
        return ph.iris(H, p['side'])
    if k == 'brow':
        t, v = g(p['tt'], p['vv'])
        return ph.brow(t, v)
    if k == 'cavity':
        r, l, q = g(p['row'], p['lat'], p['fr'])
        return paint_cavity(r, l, q)
    if k == 'teeth':
        return paint_teeth(*g(p['arc'], p['row']))
    if k == 'tongue':
        return paint_tongue(g(p['hu'])[0])
    if k == 'nose':
        H, N = g(p['hu'], p['N'])
        return ph.nose(H, N)
    if k == 'neck':
        H, N = g(p['hu'], p['N'])
        return pb.neck(H, N)
    if k == 'jacket':
        R, N = g(p['raw'], p['N'])
        return pb.jacket(R, N)
    if k == 'pants':
        V, N = g(p['V'], p['N'])
        return pb.pants(V, N)
    if k == 'tail':
        V, N = g(p['V'], p['N'])
        return pb.tail(V, N)
    if k == 'shoe':
        Q, N = g(p['loc'], p['Nl'])
        return pb.shoe(Q, N, p['side'], lace_field(Q))
    if k == 'pull':
        (Q,) = g(p['loc'])
        return pb.pull(Q)
    if k in ('glove', 'band'):
        Q, N = g(p['loc'], p['Nl'])
        return getattr(pb, k)(Q, N)
    if k == 'forearm':
        (Q,) = g(p['loc'])
        return pb.forearm(Q)
    t, Q = g(p['t'], p['loc'])
    return pb.finger(t, Q)


_lf = None


def lace_field(Q):
    global _lf
    if _lf is None:
        V, F = sculpt('shoe')
        G = Grid(V.min(0) - 0.04, V.max(0) + 0.04, 0.008)
        D = mesh_sdf(V, F, G)
        h = G.h
        er = ndi.distance_transform_edt(D < 0) * h > 0.075
        op = ndi.gaussian_filter((ndi.distance_transform_edt(~er) * h - 0.075).astype(np.float32), 1.0)
        _lf = (G, op)
    return _lf[0].sample(_lf[1], Q)


def texture(parts, res, out, ss=1):
    atlas.pack(parts, res, 12)
    R = out * ss
    tid, bary = atlas.raster(parts, R)
    img = np.zeros((R, R, 3))
    mask = np.zeros((R, R), bool)
    fz = np.load(cache('head_fields'))
    fg = Grid(fz['lo'], fz['lo'], float(fz['h']))
    fg.n = np.array(fz['bare'].shape)
    fld = (fg, fz['bare'].astype(np.float32), fz['nohair'].astype(np.float32), fz['notuft'].astype(np.float32))
    for p in parts:
        ij, _ = atlas.texels(p, tid, bary)
        if len(ij[0]):
            C = paint(p, ij, tid, bary, fld)
            (ao,) = atlas.texels(p, tid, bary, p['ao'])[1]
            k = pl.ss(
                0.93,
                0.30,
                (
                    np.maximum(ao, 0.72)
                    if p['name'] == 'forearm'
                    else np.maximum(ao, 0.66) if p['name'] == 'neck' else ao
                ),
            )[:, None]
            C = C * (1 - k * (1 - np.array([0.60, 0.70, 0.86])))
            img[ij] = C
            mask[ij] = True
    if ss > 1:
        w = mask.reshape(out, ss, out, ss).sum((1, 3))
        im = (img * mask[..., None]).reshape(out, ss, out, ss, 3).sum((1, 3))
        img = im / np.maximum(w, 1)[..., None]
        mask = w > 0
    return atlas.dilate(img, mask).clip(0, 1)
