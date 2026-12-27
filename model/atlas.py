"""UV atlas (xatlas) and a small rasteriser: every texel knows its triangle and barycentric position."""

import numpy as np
import xatlas
import numba as nb


def pack(parts, res=2048, pad=12):
    """parts: list of dict(V,F,density). Adds p['uv'], p['Fuv'] (faces into split vertices), p['vmap']"""
    at = xatlas.Atlas()
    co = xatlas.ChartOptions()
    co.max_iterations = 4
    co.normal_deviation_weight = 0.55
    co.max_cost = 9.0
    co.roundness_weight = 0.01
    co.straightness_weight = 3.0
    co.normal_seam_weight = 0.8  # few large islands: the paint is positional, stretch does not matter
    for p in parts:
        at.add_mesh((p.get('Vuv', p['V']) * p.get('density', 1.0)).astype(np.float32), p['F'].astype(np.uint32))
    po = xatlas.PackOptions()
    po.padding = pad
    po.bilinear = True
    po.resolution = res
    po.texels_per_unit = 0
    po.create_image = False
    at.generate(co, po)
    print('atlas', at.width, at.height, 'pages', at.atlas_count, 'charts', at.chart_count, 'util', at.utilization)
    for i, p in enumerate(parts):
        vm, f, uv = at[i]
        p['vmap'] = vm.astype(int)
        p['Fuv'] = f.astype(int)
        p['uv'] = uv.astype(np.float64)
    return parts


@nb.njit(cache=True)
def _raster(uv, F, H, W, tid, bary, base):
    for t in range(len(F)):
        x0, y0 = uv[F[t, 0]]
        x1, y1 = uv[F[t, 1]]
        x2, y2 = uv[F[t, 2]]
        x0 *= W
        x1 *= W
        x2 *= W
        y0 *= H
        y1 *= H
        y2 *= H
        d = (x1 - x0) * (y2 - y0) - (x2 - x0) * (y1 - y0)
        if abs(d) < 1e-12:
            continue
        a0 = max(int(np.floor(min(x0, x1, x2) - 1)), 0)
        a1 = min(int(np.ceil(max(x0, x1, x2) + 1)), W - 1)
        b0 = max(int(np.floor(min(y0, y1, y2) - 1)), 0)
        b1 = min(int(np.ceil(max(y0, y1, y2) + 1)), H - 1)
        for j in range(b0, b1 + 1):
            for i in range(a0, a1 + 1):
                px = i + 0.5
                py = j + 0.5
                w1 = ((px - x0) * (y2 - y0) - (x2 - x0) * (py - y0)) / d
                w2 = ((x1 - x0) * (py - y0) - (px - x0) * (y1 - y0)) / d
                w0 = 1 - w1 - w2
                if w0 >= -1e-9 and w1 >= -1e-9 and w2 >= -1e-9:
                    tid[j, i] = base + t
                    bary[j, i, 0] = w1
                    bary[j, i, 1] = w2
                elif tid[j, i] < 0:  # conservative border: texel touched but centre outside
                    m = min(w0, w1, w2)
                    if m > -0.6 and abs(px - x0) + abs(py - y0) < 1e9:
                        # accept only texels closer than ~0.8 px to the triangle
                        e = 1e9
                        for ax, ay, bx, by in ((x0, y0, x1, y1), (x1, y1, x2, y2), (x2, y2, x0, y0)):
                            vx, vy = bx - ax, by - ay
                            L = vx * vx + vy * vy
                            s = 0.0 if L == 0 else min(1.0, max(0.0, ((px - ax) * vx + (py - ay) * vy) / L))
                            q = (ax + s * vx - px) ** 2 + (ay + s * vy - py) ** 2
                            e = min(e, q)
                        if e < 0.7:
                            tid[j, i] = -2 - (base + t)
                            w1 = min(max(w1, 0), 1)
                            w2 = min(max(w2, 0), 1)
                            s = w0 * 0 + max(1.0, w1 + w2 + max(w0, 0))
                            bary[j, i, 0] = w1 / s
                            bary[j, i, 1] = w2 / s


def raster(parts, res):
    tid = np.full((res, res), -1, np.int32)
    bary = np.zeros((res, res, 2), np.float32)
    base = 0
    for p in parts:
        p['tbase'] = base
        _raster(p['uv'], p['Fuv'], res, res, tid, bary, base)
        base += len(p['Fuv'])
    edge = tid < -1
    tid[edge] = -2 - tid[edge]
    return tid, bary


def texels(p, tid, bary, *attrs):
    """indices (rows,cols) of texels of part p and interpolated per-vertex attributes (attributes are on original vertices)"""
    m = (tid >= p['tbase']) & (tid < p['tbase'] + len(p['Fuv']))
    j, i = np.where(m)
    t = tid[j, i] - p['tbase']
    f = p['vmap'][p['Fuv'][t]]
    b = bary[j, i]
    w = np.c_[1 - b.sum(1), b]
    return (j, i), [np.einsum('nk,nk...->n...', w, A[f]) for A in attrs]


def dilate(img, mask, it=12):
    from scipy import ndimage as ndi

    i = ndi.distance_transform_edt(~mask, return_distances=False, return_indices=True)
    return img[tuple(i)]
