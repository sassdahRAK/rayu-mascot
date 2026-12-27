"""Where things are: inputs in data/, intermediate fields in cache/, the finished model in ../assets/."""

import os
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
DATA = os.path.join(HERE, 'data')
CACHE = os.path.join(HERE, 'cache')
OUT = os.path.join(HERE, '..', 'assets', 'rayu.glb')
os.makedirs(CACHE, exist_ok=True)


def data(name):
    return os.path.join(DATA, name)


def cache(name):
    return os.path.join(CACHE, name + '.npz')


def sculpt(name):
    """A sculpt from data/: vertices are stored as 16 bit steps, faces as differences (small files)."""
    z = np.load(data(name + '.npz'))
    q = np.cumsum(z['q'], axis=0)
    return z['lo'] + q / 65535 * (z['hi'] - z['lo']), np.cumsum(z['f'].astype(np.int64)).reshape(-1, 3)
