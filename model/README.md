# Sources of the 3D model

`build.py` makes `../assets/rayu.glb` out of these scripts and the files in `data/`.
How to run it and where to change what: see "The model" in the main README.

| File | What it does |
| --- | --- |
| `build.py` | puts everything together and writes the glTF file |
| `head.py`, `jacket.py` | the two big shapes as distance fields (cached in `cache/`) |
| `body_parts.py`, `face_parts.py`, `mouth.py` | legs, tail, hands, neck fur · eyes, lids, brows, nose · mouth |
| `assemble.py` | parts in place, clean triangles, contact shadows |
| `rig.py` | joints and skin weights |
| `paint_head.py`, `paint_body.py`, `paintlib.py`, `textures.py`, `atlas.py` | the paint and where it lies on the texture |
| `geom.py`, `curves.py`, `traced.py`, `glb.py`, `common.py` | tools, curves traced from the picture, glTF writer, paths |
| `to_blend.py` | makes `rayu.blend` |
| `data/head.npz`, `body.npz`, `shoe.npz` | the three rough sculpts |
| `data/badge.png` | the fox shield on the chest |

Units: the scripts work in "body units" and "head units"; `assemble.to_model()` turns them into
the size of the finished model (3.2 units high, +Z is the front, +X is the character's left).
