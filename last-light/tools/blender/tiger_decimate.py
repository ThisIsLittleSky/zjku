"""石虎减面 + 贴图压缩：200 万面扫描件 → 3 万面 + 512 贴图，塞进 2 MB。

用法：
  blender --background --factory-startup --python tiger_decimate.py -- <输入.glb> <输出.glb> [目标面数] [贴图边长]

做的事：
  1. 导入 → 合并成一个网格 → 记录原始面数/包围盒/材质
  2. Decimate(COLLAPSE) 压到目标面数（保留 UV）
  3. 贴图缩到指定边长（默认 512），导出时转 JPEG q=85
  4. 导出 glb（Y-up、应用修改器），打印体积
"""
import os
import sys
import bpy

argv = sys.argv[sys.argv.index('--') + 1:]
src, dst = argv[0], argv[1]
target = int(argv[2]) if len(argv) > 2 else 30000
tex = int(argv[3]) if len(argv) > 3 else 512

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=src)

meshes = [o for o in bpy.data.objects if o.type == 'MESH']
if not meshes:
    raise SystemExit('没有网格')

bpy.ops.object.select_all(action='DESELECT')
for o in meshes:
    o.select_set(True)
bpy.context.view_layer.objects.active = meshes[0]
if len(meshes) > 1:
    bpy.ops.object.join()

obj = bpy.context.view_layer.objects.active
me = obj.data
me.calc_loop_triangles()

before_tris = len(me.loop_triangles)
print('BEFORE_TRIS', before_tris)
print('DIMS', tuple(round(v, 3) for v in obj.dimensions))
print('MATERIALS', len(me.materials))

ratio = min(1.0, target / max(1, before_tris))
mod = obj.modifiers.new('decimate', 'DECIMATE')
mod.decimate_type = 'COLLAPSE'
mod.ratio = ratio
mod.use_collapse_triangulate = True
bpy.ops.object.modifier_apply(modifier=mod.name)

me.calc_loop_triangles()
print('AFTER_TRIS', len(me.loop_triangles))
print('AFTER_VERTS', len(me.vertices))

for img in bpy.data.images:
    if img.size[0] and max(img.size) > tex:
        img.scale(tex, tex)
        print('TEX_RESIZED', img.name, '->', tex)

bpy.ops.object.shade_smooth()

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
size = os.path.getsize(dst)
print('WROTE', dst, round(size / 1048576, 2), 'MB')
