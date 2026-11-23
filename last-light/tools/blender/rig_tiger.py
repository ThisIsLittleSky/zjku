"""Build a reproducible deformation rig and baked action library for the existing tiger.
Run from last-light: D:\\blender\\blender.exe -b -P tools/blender/rig_tiger.py
Original mesh and texture data remain in tiger_parts.glb.
"""
import bpy, math, os
from mathutils import Vector
bpy.ops.wm.read_factory_settings(use_empty=True)
base=os.path.abspath(os.path.join(os.path.dirname(__file__),'../..'))
bpy.ops.import_scene.gltf(filepath=os.path.join(base,'public/models/boss/tiger_parts.glb'))
meshes=[o for o in bpy.data.objects if o.type=='MESH']
for o in meshes:
    bpy.context.view_layer.objects.active=o
    o.select_set(True)
    bpy.ops.object.transform_apply(location=True,rotation=True,scale=True)
    o.select_set(False)
points=[o.matrix_world@v.co for o in meshes for v in o.data.vertices]
lo=Vector(tuple(min(v[i] for v in points) for i in range(3)))
hi=Vector(tuple(max(v[i] for v in points) for i in range(3)))
h=hi.z-lo.z;cx=(hi.x+lo.x)/2;cy=(hi.y+lo.y)/2
def p(x,y,z):return Vector((cx+x*h,cy+y*h,lo.z+z*h))
defs=[('Root',None,p(0,0,0),p(0,0,.15)),('Hips','Root',p(0,0,.48),p(0,0,.57)),('Spine','Hips',p(0,0,.57),p(0,0,.70)),('Chest','Spine',p(0,0,.70),p(0,0,.80)),('Neck','Chest',p(0,0,.80),p(0,0,.85)),('Head','Neck',p(0,0,.85),p(0,0,.98))]
for side,sign in [('L',-1),('R',1)]:
    defs += [(f'Thigh{side}','Hips',p(sign*.10,0,.48),p(sign*.11,0,.27)),(f'Shin{side}',f'Thigh{side}',p(sign*.11,0,.27),p(sign*.11,0,.06)),(f'Foot{side}',f'Shin{side}',p(sign*.11,0,.06),p(sign*.11,-.09,.035)),(f'Arm{side}','Chest',p(sign*.13,0,.77),p(sign*.20,0,.62)),(f'Forearm{side}',f'Arm{side}',p(sign*.20,0,.62),p(sign*.20,-.04,.49)),(f'Hand{side}',f'Forearm{side}',p(sign*.20,-.04,.49),p(sign*.20,-.05,.44))]
arm=bpy.data.armatures.new('TigerSkeleton');rig=bpy.data.objects.new('TigerRig',arm);bpy.context.collection.objects.link(rig);bpy.context.view_layer.objects.active=rig;rig.select_set(True)
bpy.ops.object.mode_set(mode='EDIT')
for name,parent,a,b in defs:
    bone=arm.edit_bones.new(name);bone.head=a;bone.tail=b
    if parent:bone.parent=arm.edit_bones[parent]
bpy.ops.object.mode_set(mode='OBJECT')
def distance(v,a,b):
    d=b-a;t=max(0,min(1,(v-a).dot(d)/d.length_squared));return (v-(a+d*t)).length
for obj in meshes:
    groups={name:obj.vertex_groups.new(name=name) for name,_,_,_ in defs}
    for vertex in obj.data.vertices:
        v=obj.matrix_world@vertex.co
        z=(v.z-lo.z)/h
        candidates=[d for d in defs if d[0]!='Root']
        if obj.name.startswith('TigerLeg'):
            side='L' if v.x<cx else 'R'
            candidates=[d for d in defs if d[0] in ['Hips',f'Thigh{side}',f'Shin{side}',f'Foot{side}']]
        elif z>.83:candidates=[d for d in defs if d[0] in ['Head','Neck','Chest']]
        elif abs(v.x-cx)<h*.12:candidates=[d for d in defs if d[0] in ['Hips','Spine','Chest','Neck']]
        weights=sorted([(1/(distance(v,a,b)+h*.025)**4,name) for name,_,a,b in candidates],reverse=True)[:4]
        total=sum(w for w,_ in weights)
        for w,name in weights:groups[name].add([vertex.index],w/total,'REPLACE')
    modifier=obj.modifiers.new('TigerDeform','ARMATURE');modifier.object=rig;obj.parent=rig
rig.animation_data_create()
for name,duration in [('idle',60),('walk',30),('telegraph',24),('leap',33),('stagger',60),('slam',24),('death',45)]:
    action=bpy.data.actions.new(name);rig.animation_data.action=action
    for frame in range(0,duration+1,3):
        t=frame/duration;wave=math.sin(t*math.pi*2)
        for bone in rig.pose.bones:bone.rotation_mode='XYZ';bone.rotation_euler=(0,0,0);bone.location=(0,0,0)
        rig.pose.bones['Chest'].rotation_euler.x=.025*wave
        if name=='walk':
            for side,sign in [('L',1),('R',-1)]:
                rig.pose.bones['Thigh'+side].rotation_euler.x=wave*.32*sign
                rig.pose.bones['Shin'+side].rotation_euler.x=max(0,-wave*sign)*.45
                rig.pose.bones['Arm'+side].rotation_euler.x=-wave*.18*sign
        if name in ['telegraph','leap','slam','stagger']:
            crouch=math.sin(t*math.pi) if name in ['leap','slam'] else t if name=='telegraph' else .25
            rig.pose.bones['Hips'].location.z=-h*.035*crouch
            rig.pose.bones['Spine'].rotation_euler.x=.18*crouch
            for side in ['L','R']:
                rig.pose.bones['Thigh'+side].rotation_euler.x=-.35*crouch
                rig.pose.bones['Shin'+side].rotation_euler.x=.6*crouch
                rig.pose.bones['Arm'+side].rotation_euler.x=-.6*crouch
        if name=='death':
            rig.pose.bones['Hips'].rotation_euler.x=-min(1,t*1.5)*1.3
            rig.pose.bones['Hips'].location.z=-h*.32*min(1,t*1.5)
        for bone in rig.pose.bones:
            bone.keyframe_insert('rotation_euler',frame=frame);bone.keyframe_insert('location',frame=frame)
    action.use_fake_user=True
rig.animation_data.action=bpy.data.actions['idle'];bpy.context.scene.render.fps=30
os.makedirs(os.path.join(base,'models-src/tiger-rig'),exist_ok=True)
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(base,'models-src/tiger-rig/tiger-rig.blend'))
bpy.ops.export_scene.gltf(filepath=os.path.join(base,'public/models/boss/tiger_rigged.glb'),export_format='GLB',export_animations=True,export_animation_mode='ACTIONS',export_force_sampling=True,export_skins=True,export_def_bones=True)
print('TIGER_RIG_READY',len(arm.bones),len(bpy.data.actions))
