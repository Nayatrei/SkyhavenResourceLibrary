"""Blender worker: preserve the selected FBX skin/actions in a self-contained web copy."""
import json
import sys
from pathlib import Path
import bpy

request=json.loads(Path(sys.argv[sys.argv.index('--')+1]).read_text(encoding='utf-8'))
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.fbx(filepath=request['fbx'],use_image_search=False)
meshes=[o for o in bpy.context.scene.objects if o.type=='MESH']
rigs=[o for o in bpy.context.scene.objects if o.type=='ARMATURE']
if not meshes or not rigs or not bpy.data.actions:
    raise ValueError('Expected the selected skinned motion FBX')
for i,o in enumerate(bpy.data.objects):o.name=f'{o.type}_{i}'
for i,mesh in enumerate(bpy.data.meshes):mesh.name=f'Mesh_{i}'
for action in bpy.data.actions:
    action.name=action.name.replace('\\','/').rsplit('/',1)[-1].split('|')[-1]
material=bpy.data.materials.new('Pet_PBR');material.use_nodes=True
nodes=material.node_tree.nodes;links=material.node_tree.links
bsdf=next(n for n in nodes if n.type=='BSDF_PRINCIPLED')
for kind,path in request['maps'].items():
    image=bpy.data.images.load(path,check_existing=True);image.name=kind
    image.colorspace_settings.name='sRGB' if kind=='BaseColor' else 'Non-Color'
    tex=nodes.new('ShaderNodeTexImage');tex.image=image
    if kind=='Normal':
        normal=nodes.new('ShaderNodeNormalMap');links.new(tex.outputs['Color'],normal.inputs['Color']);links.new(normal.outputs['Normal'],bsdf.inputs['Normal'])
    else:links.new(tex.outputs['Color'],bsdf.inputs[{'BaseColor':'Base Color','Metallic':'Metallic','Roughness':'Roughness'}[kind]])
for mesh in meshes:
    if not mesh.data.uv_layers or not mesh.vertex_groups:raise ValueError('Missing UV or skin weights')
    mesh.data.materials.clear();mesh.data.materials.append(material)
    for face in mesh.data.polygons:face.material_index=0
for image in list(bpy.data.images):
    if image.name not in request['maps']:bpy.data.images.remove(image)
bpy.ops.export_scene.gltf(filepath=request['output'],export_format='GLB',export_extras=False,
    export_animations=True,export_animation_mode='ACTIONS',export_skins=True,
    export_image_format='AUTO',export_cameras=False,export_lights=False)
