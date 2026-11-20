"""渲染一张「隐藏了某个部件」的检查图，用来确认断腿/拆件是否割在该割的地方。

用法：
  blender --background --factory-startup --python render_hidden.py -- <模型.glb> <输出.png> <隐藏对象名> [偏航角]
"""
import math
import sys
import bpy
from mathutils import Vector

argv = sys.argv[sys.argv.index('--') + 1:]
src, out, hide = argv[0], argv[1], argv[2]
yaw_deg = float(argv[3]) if len(argv) > 3 else 25.0

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=src)

for o in bpy.data.objects:
    if o.type == 'MESH' and o.name.startswith(hide):
        o.hide_render = True
        print('HIDDEN', o.name)

meshes = [o for o in bpy.data.objects if o.type == 'MESH' and not o.hide_render]
lo = Vector((1e9, 1e9, 1e9))
hi = Vector((-1e9, -1e9, -1e9))
for o in meshes:
    for corner in o.bound_box:
        w = o.matrix_world @ Vector(corner)
        lo = Vector((min(lo.x, w.x), min(lo.y, w.y), min(lo.z, w.z)))
        hi = Vector((max(hi.x, w.x), max(hi.y, w.y), max(hi.z, w.z)))
center = (lo + hi) / 2
extent = max((hi - lo).x, (hi - lo).y, (hi - lo).z)
radius = extent * 1.7

scene = bpy.context.scene
scene.render.engine = 'CYCLES'
scene.cycles.device = 'CPU'
scene.cycles.samples = 32
scene.render.resolution_x = 720
scene.render.resolution_y = 720

world = bpy.data.worlds.new('w')
world.use_nodes = True
world.node_tree.nodes['Background'].inputs[0].default_value = (0.3, 0.32, 0.34, 1)
world.node_tree.nodes['Background'].inputs[1].default_value = 1.2
scene.world = world

cam_data = bpy.data.cameras.new('cam')
cam_data.lens = 55
cam = bpy.data.objects.new('cam', cam_data)
scene.collection.objects.link(cam)
scene.camera = cam

pitch = math.radians(10)
yaw = math.radians(yaw_deg)
horiz = math.cos(pitch) * radius * 2.1
cam.location = (
    center.x + math.sin(yaw) * horiz,
    center.y - math.cos(yaw) * horiz,
    center.z + math.sin(pitch) * radius * 2.1,
)
cam.rotation_euler = (center - cam.location).to_track_quat('-Z', 'Y').to_euler()

light_data = bpy.data.lights.new('sun', type='SUN')
light_data.energy = 3.4
light = bpy.data.objects.new('sun', light_data)
light.rotation_euler = (math.radians(55), 0, math.radians(40))
scene.collection.objects.link(light)

scene.render.filepath = out
bpy.ops.render.render(write_still=True)
print('RENDERED', out)
