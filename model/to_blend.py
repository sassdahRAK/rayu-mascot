"""Makes model/rayu.blend from the finished model, for looking at it or posing it in Blender.

blender -b --factory-startup -P model/to_blend.py
"""

import os
import bpy

HERE = os.path.dirname(os.path.abspath(__file__))
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=os.path.join(HERE, '..', 'assets', 'rayu.glb'), bone_heuristic='BLENDER', merge_vertices=True)
rig = next(o for o in bpy.data.objects if o.type == 'ARMATURE')
rig.name = 'rayu_rig'
rig.show_in_front = True

# flat drawn look: the painted texture without light, plus an ink outline from a flipped, thicker copy
ink = bpy.data.materials.new('rayu_ink')
ink.use_nodes = True
ink.use_backface_culling = True
nodes = ink.node_tree.nodes
nodes.clear()
glow, out = nodes.new('ShaderNodeEmission'), nodes.new('ShaderNodeOutputMaterial')
glow.inputs['Color'].default_value = (0.006, 0.015, 0.068, 1)
ink.node_tree.links.new(glow.outputs[0], out.inputs[0])
for o in [o for o in bpy.data.objects if o.type == 'MESH' and o.name.startswith('rayu_')]:
    for slot in o.material_slots:
        t = slot.material.node_tree
        tex = next(n for n in t.nodes if n.type == 'TEX_IMAGE')
        e = t.nodes.new('ShaderNodeEmission')
        t.links.new(tex.outputs[0], e.inputs[0])
        t.links.new(e.outputs[0], next(n for n in t.nodes if n.type == 'OUTPUT_MATERIAL').inputs[0])
        slot.material.use_backface_culling = True
    o.data.materials.append(ink)
    m = o.modifiers.new('ink outline', 'SOLIDIFY')
    m.thickness, m.offset, m.use_flip_normals, m.material_offset = 0.013, 1, True, 1

cam = bpy.data.objects.new('camera', bpy.data.cameras.new('camera'))
cam.location, cam.rotation_euler, cam.data.lens = (2.7, -6.95, 2.05), (1.52, 0, 0.36), 62
bpy.context.scene.collection.objects.link(cam)
bpy.context.scene.camera = cam
world = bpy.data.worlds.new('world')
world.use_nodes = True
world.node_tree.nodes['Background'].inputs[0].default_value = (0.86, 0.92, 0.95, 1)
bpy.context.scene.world = world
bpy.context.scene.view_settings.view_transform = 'Standard'
bpy.ops.file.pack_all()
bpy.context.preferences.filepaths.save_version = 0  # no rayu.blend1 next to it
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(HERE, 'rayu.blend'), compress=True)
print('saved rayu.blend', round(os.path.getsize(os.path.join(HERE, 'rayu.blend')) / 1e6, 2), 'MB', len(rig.data.bones), 'bones')
