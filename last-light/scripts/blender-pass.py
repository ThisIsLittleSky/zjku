"""在 Blender 无头模式里做素材转换，供 last-light 的素材流程调用。

用法（Windows）：
    "D:\\blender\\blender.exe" -b -P scripts/blender-pass.py -- <输入文件或目录> <输出目录> [--height 1.75] [--keep-scale]

做的事：
  1. 支持 .fbx / .glb / .gltf 三种输入，逐个清空场景后导入；
  2. `--height` 给定时，按 Z 轴包围盒把角色归一到指定身高（米），并把最低点落到 z=0、水平居中；
     不给就保留原始尺寸（Quaternius / Sketchfab 的件常带 100× 缩放，交给运行时归一也行）；
  3. 重新导出 GLB —— 顺带把 KHR_materials_pbrSpecularGlossiness 这类 three.js r181 已不再支持的
     旧材质扩展，经 Blender 的 Principled BSDF 中转成标准 metallicRoughness。

为什么不用 FBX2glTF 覆盖全部：FBX2glTF 只管 FBX，且会把 specular 工作流原样带过去；
有 Blender 之后统一走这一条，材质和缩放都好控制。
"""
import os
import sys

import bpy

argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
if len(argv) < 2:
    print('usage: blender-pass.py -- <input file|dir> <out dir> [--height 1.75] [--keep-scale]')
    sys.exit(2)

src, out_dir = argv[0], argv[1]
target_height = None
if '--height' in argv:
    target_height = float(argv[argv.index('--height') + 1])
keep_scale = '--keep-scale' in argv
# --def-bones：只导出形变骨。Rigify 这类绑定带几百根控件骨（MCH- / ORG- / CTRL），
# 蒙皮根本不用它们，却会让每个动画轨道都多几百条 —— 1 万面的手能因此变成 17 MB。
def_bones = '--def-bones' in argv

os.makedirs(out_dir, exist_ok=True)
INPUT_EXT = ('.fbx', '.glb', '.gltf')


def collect(path):
    if os.path.isdir(path):
        found = []
        for name in sorted(os.listdir(path)):
            found.extend(collect(os.path.join(path, name)))
        return found
    return [path] if path.lower().endswith(INPUT_EXT) else []


def import_any(path):
    low = path.lower()
    if low.endswith('.fbx'):
        # bake_anim_use_all_actions：FBX 里每个 Take 是一段独立动画，默认只吃第一个 Take，
        # 打开这个选项才会把 Idle / Walk / Run / Sit 全导入成各自的 action。
        bpy.ops.import_scene.fbx(filepath=path, bake_anim_use_all_actions=True)
    else:
        bpy.ops.import_scene.gltf(filepath=path)


def world_bounds():
    lo = [1e9, 1e9, 1e9]
    hi = [-1e9, -1e9, -1e9]
    found = False
    deps = bpy.context.evaluated_depsgraph_get()
    for obj in bpy.context.scene.objects:
        if obj.type != 'MESH':
            continue
        ev = obj.evaluated_get(deps)
        for corner in ev.bound_box:
            world = ev.matrix_world @ __import__('mathutils').Vector(corner)
            for i in range(3):
                lo[i] = min(lo[i], world[i])
                hi[i] = max(hi[i], world[i])
            found = True
    return (lo, hi) if found else (None, None)


def normalize(height):
    lo, hi = world_bounds()
    if lo is None:
        print('  ! 没有网格，跳过归一')
        return
    dims = [hi[i] - lo[i] for i in range(3)]
    print('  原始包围盒 X=%.3f Y=%.3f Z=%.3f (Blender Z 向上)' % tuple(dims))
    # 站立高度取 Z 轴；若 Z 明显不是最长轴，说明模型躺着，退回最大轴
    axis = 2 if dims[2] >= max(dims[0], dims[1]) * 0.6 else max(range(3), key=lambda i: dims[i])
    current = max(dims[axis], 1e-6)
    scale = height / current
    # 用一个空物体当父级做统一缩放，避免破坏逐物体的变换与蒙皮
    pivot = bpy.data.objects.new('norm_pivot', None)
    bpy.context.scene.collection.objects.link(pivot)
    for obj in list(bpy.context.scene.objects):
        if obj is pivot or obj.parent is not None:
            continue
        obj.parent = pivot
    pivot.scale = (scale, scale, scale)
    bpy.context.view_layer.update()
    lo2, hi2 = world_bounds()
    if lo2 is None:
        return
    pivot.location.x -= (lo2[0] + hi2[0]) * 0.5
    pivot.location.y -= (lo2[1] + hi2[1]) * 0.5
    pivot.location.z -= lo2[2]
    bpy.context.view_layer.update()
    print('  归一: %s 轴 %.3f m → %.3f m (scale %.5f)' % ('XYZ'[axis], current, height, scale))


def prune_bones():
    """把没有蒙皮权重的骨骼标成非形变骨。

    glTF 导入器会把每根骨都设成 use_deform=True，所以光加 export_def_bones 不省体积；
    得先按顶点组反查真正被蒙皮用到的骨骼，再把 Rigify 的控件骨（MCH- / ORG- / 各种 end 骨）
    标回非形变，导出器的 def-bones 过滤才会生效。
    """
    used = set()
    for obj in bpy.context.scene.objects:
        if obj.type != 'MESH':
            continue
        # glTF 导入器给每根骨都建了顶点组，所以不能只看组名 —— 得看有没有真实权重
        names = [vg.name for vg in obj.vertex_groups]
        for vert in obj.data.vertices:
            for elem in vert.groups:
                if elem.weight > 1e-4 and elem.group < len(names):
                    used.add(names[elem.group])
    for obj in bpy.context.scene.objects:
        if obj.type != 'ARMATURE':
            continue
        pruned = 0
        for bone in obj.data.bones:
            if bone.use_deform and bone.name not in used:
                bone.use_deform = False
                pruned += 1
        print('  骨骼 %d 根 → 非形变 %d 根' % (len(obj.data.bones), pruned))


files = collect(src)
if not files:
    print('没有可转换的文件：%s' % src)
    sys.exit(1)

print('Blender %s · 输入 %d 个文件' % (bpy.app.version_string, len(files)))
ok = 0
for path in files:
    name = os.path.splitext(os.path.basename(path))[0]
    out = os.path.join(out_dir, name + '.glb')
    print('--- %s' % name)
    bpy.ops.wm.read_factory_settings(use_empty=True)
    try:
        import_any(path)
    except Exception as exc:  # noqa: BLE001  Blender 的导入错误类型不稳定
        print('  ! 导入失败: %s' % exc)
        continue
    if target_height and not keep_scale:
        normalize(target_height)
    if def_bones:
        prune_bones()
    # FBX 里常常带一整套动作（Idle / Walk / Run / Sit…），Blender 导入后都躺在 bpy.data.actions 里，
    # 默认导出只写当前 action —— 加 fake user 并指定 ACTIONS 模式才能全带走。
    for action in bpy.data.actions:
        action.use_fake_user = True
    print('  actions: %d 段 %s' % (len(bpy.data.actions), ', '.join(a.name for a in bpy.data.actions[:12])))
    try:
        bpy.ops.export_scene.gltf(
            filepath=out,
            export_format='GLB',
            export_animations=True,
            export_animation_mode='ACTIONS',
            export_def_bones=def_bones,
        )
        size = os.path.getsize(out) / 1048576.0
        print('  OK → %s (%.2f MB)' % (os.path.basename(out), size))
        ok += 1
    except Exception as exc:  # noqa: BLE001
        print('  ! 导出失败: %s' % exc)

print('完成 %d / %d' % (ok, len(files)))
