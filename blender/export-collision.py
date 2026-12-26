"""Export a low-complexity collision proxy from a Blender asset file.

Objects prefixed COLLISION_ are treated as artist-authored proxies. If none
exist, a single conservative bounds box is generated for the current vehicle.
Visual scans are never included in the collision GLB.
"""
import os
import sys
import bpy
from mathutils import Vector

args = sys.argv[sys.argv.index("--") + 1:]
if len(args) != 1:
    raise SystemExit("Usage: blender -b asset.blend --python export-collision.py -- output.glb")
output_path = os.path.abspath(args[0])
os.makedirs(os.path.dirname(output_path), exist_ok=True)
depsgraph = bpy.context.evaluated_depsgraph_get()
proxies = [obj for obj in bpy.context.scene.objects
           if obj.type == "MESH" and obj.name.startswith("COLLISION_")]
vertices, faces = [], []

def append_mesh(obj):
    evaluated = obj.evaluated_get(depsgraph)
    mesh = evaluated.to_mesh()
    start = len(vertices)
    matrix = evaluated.matrix_world
    vertices.extend(tuple(matrix @ vertex.co) for vertex in mesh.vertices)
    faces.extend(tuple(start + index for index in poly.vertices) for poly in mesh.polygons)
    evaluated.to_mesh_clear()

if proxies:
    for obj in proxies:
        append_mesh(obj)
else:
    points = []
    for obj in bpy.context.scene.objects:
        if obj.type != "MESH" or obj.hide_render or obj.name.startswith("COLLISION_"):
            continue
        points.extend(obj.matrix_world @ Vector(corner) for corner in obj.bound_box)
    if not points:
        raise RuntimeError("No render meshes or COLLISION_ meshes found in source scene.")
    low = [min(point[axis] for point in points) for axis in range(3)]
    high = [max(point[axis] for point in points) for axis in range(3)]
    vertices = [(low[0],low[1],low[2]),(high[0],low[1],low[2]),
                (high[0],high[1],low[2]),(low[0],high[1],low[2]),
                (low[0],low[1],high[2]),(high[0],low[1],high[2]),
                (high[0],high[1],high[2]),(low[0],high[1],high[2])]
    faces = [(0,1,2,3),(4,7,6,5),(0,4,5,1),(1,5,6,2),(2,6,7,3),(4,0,3,7)]

mesh = bpy.data.meshes.new("Collision proxy mesh")
mesh.from_pydata(vertices, [], faces)
mesh.update()
proxy = bpy.data.objects.new("COLLISION_PROXY", mesh)
bpy.context.scene.collection.objects.link(proxy)
bpy.ops.object.select_all(action="DESELECT")
proxy.select_set(True)
bpy.context.view_layer.objects.active = proxy
bpy.ops.export_scene.gltf(filepath=output_path, export_format="GLB",
                          use_selection=True, export_apply=True,
                          export_animations=False, export_yup=True)
print("Collision proxy exported:", output_path, "vertices:", len(vertices), "faces:", len(faces))
