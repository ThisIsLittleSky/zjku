"""模型四视图：用来判断朝向（正/背/侧/俯），好决定往哪一侧拆网格。

用法：
  blender --background --factory-startup --python render_views.py -- <模型.glb> <输出目录> [尺寸]

输出 front.png / back.png / left.png / top.png。Cycles CPU，24 采样，纯灰背景。
"""
import math
import os
import sys
import bpy
from mathutils import Vector

argv = sys.argv[sys.argv.index('--') + 1:]
src, outdir = argv[0], argv[1]
size = int(argv[2]) if len(argv) > 2 else 640

os.makedirs(outdir, exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=src)

meshes = [o for o in bpy.data.objects if o.type == 'MESH']
if not meshes:
    raise SystemExit('没有网格')

# 计算包围盒中心与尺寸
lo = Vector((1e9, 1e9, 1e9))
hi = Vector((-1e9, -1e9, -1e9))
for o in meshes:
    for corner in o.bound_box:
        world = o.matrix_world @ Vector(corner)
        lo = Vector((min(lo.x, world.x), min(lo.y, world.y), min(lo.z, world.z)))
        hi = Vector((max(hi.x, world.x), max(hi.y, world.y), max(hi.z, world.z)))
center = (lo + hi) / 2
extent = max((hi - lo).x, (hi - lo).y, (hi - lo).z)
radius = extent * 1.6
print('BBOX_LO', tuple(round(v, 3) for v in lo))
print('BBOX_HI', tuple(round(v, 3) for v in hi))
print('CENTER', tuple(round(v, 3) for v in center))

scene = bpy.context.scene
scene.render.engine = 'CYCLES'
scene.cycles.device = 'CPU'
scene.cycles.samples = 24
scene.render.resolution_x = size
scene.render.resolution_y = size
scene.render.film_transparent = False

world = bpy.data.worlds.new('w')
world.use_nodes = True
world.node_tree.nodes['Background'].inputs[0].default_value = (0.32, 0.34, 0.36, 1)
world.node_tree.nodes['Background'].inputs[1].default_value = 1.1
scene.world = world

cam_data = bpy.data.cameras.new('cam')
cam_data.lens = 50
cam = bpy.data.objects.new('cam', cam_data)
scene.collection.objects.link(cam)
scene.camera = cam

light_data = bpy.data.lights.new('sun', type='SUN')
light_data.energy = 3.2
light = bpy.data.objects.new('sun', light_data)
light.rotation_euler = (math.radians(52), 0, math.radians(35))
scene.collection.objects.link(light)

views = {
    'front': (math.radians(14), 0, math.radians(0)),
    'back': (math.radians(14), 0, math.radians(180)),
    'left': (math.radians(14), 0, math.radians(90)),
    'top': (math.radians(82), 0, math.radians(0)),
}

for name, (pitch, _roll, yaw) in views.items():
    dist = radius * 1.9
    x = center.x + math.sin(yaw) * math.cos(pitch) * 0 + math.cos(pitch) * 0
    # 用球坐标摆相机：先抬高俯仰，再按 yaw 绕 Z 转
    horiz = math.cos(pitch) * dist
    cam.location = (
        center.x + math.sin(yaw) * horiz,
        center.y - math.cos(yaw) * horiz,
        center.z + math.sin(pitch) * dist,
    )
    direction = center - cam.location
    cam.rotation_euler = direction.to_track_quat('-Z', 'Y').to_euler()
    scene.render.filepath = os.path.join(outdir, name + '.png')
    bpy.ops.render.render(write_still=True)
    print('RENDERED', scene.render.filepath)
