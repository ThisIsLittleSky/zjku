"""把虎先锋（人形虎将，无骨骼）按身体部件拆成多个网格，好让运行期单独隐藏。

拆法：按面中心切——先切出「腰线以下」，再按 X 正负分左右腿。
按面中心而不是按顶点，是因为跨切面的三角面若按顶点判会整块留在身体上，
切口会拖出一片锯齿；按面中心切，接缝是一条干净的折线。

用法：
  blender --background --factory-startup --python tiger_split.py -- <输入.glb> <输出.glb> [Z切线] [X切线]
"""
import os
import sys
import bpy
import bmesh

argv = sys.argv[sys.argv.index('--') + 1:]
src, dst = argv[0], argv[1]
z_cut = float(argv[2]) if len(argv) > 2 else -0.05
x_cut = float(argv[3]) if len(argv) > 3 else 0.0

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=src)

meshes = [o for o in bpy.data.objects if o.type == 'MESH']
bpy.ops.object.select_all(action='DESELECT')
for o in meshes:
    o.select_set(True)
bpy.context.view_layer.objects.active = meshes[0]
if len(meshes) > 1:
    bpy.ops.object.join()
body = bpy.context.view_layer.objects.active
body.name = 'TigerBody'


def separate_faces(predicate, new_name):
    bpy.ops.object.select_all(action='DESELECT')
    body.select_set(True)
    bpy.context.view_layer.objects.active = body
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='DESELECT')
    bpy.ops.object.mode_set(mode='OBJECT')
    for f in body.data.polygons:
        f.select = predicate(f.center)
    bpy.ops.object.mode_set(mode='EDIT')
    before = set(bpy.data.objects)
    bpy.ops.mesh.separate(type='SELECTED')
    bpy.ops.object.mode_set(mode='OBJECT')
    created = [o for o in bpy.data.objects if o not in before and o.type == 'MESH']
    for o in created:
        o.name = new_name
    return created


legs = separate_faces(lambda c: c.z < z_cut, 'TigerLegs')
print('SPLIT_LEGS', [o.name for o in legs])

if legs:
    leg = max(legs, key=lambda o: len(o.data.vertices))
    body = leg
    right = separate_faces(lambda c: c.x > x_cut, 'TigerLegR')
    leg.name = 'TigerLegL'
    print('SPLIT_SIDES', [o.name for o in right])

for o in bpy.data.objects:
    if o.type != 'MESH':
        continue
    o.data.calc_loop_triangles()
    xs = [(o.matrix_world @ v.co) for v in o.data.vertices]
    lo = tuple(round(min(p[i] for p in xs), 2) for i in range(3))
    hi = tuple(round(max(p[i] for p in xs), 2) for i in range(3))
    print('PART', o.name, 'tris', len(o.data.loop_triangles), 'bbox', lo, hi)

bpy.ops.object.select_all(action='SELECT')
bpy.ops.export_scene.gltf(
    filepath=dst,
    export_format='GLB',
    export_apply=True,
    export_yup=True,
    export_texcoords=True,
    export_normals=True,
    export_materials='EXPORT',
    export_image_format='JPEG',
    export_jpeg_quality=85,
)
print('WROTE', dst, round(os.path.getsize(dst) / 1048576, 2), 'MB')
