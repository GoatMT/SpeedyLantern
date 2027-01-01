"""Export a conservative collision proxy as a separate, render-free GLB."""
import os
import sys
import bpy
from mathutils import Vector


def arguments():
    values = sys.argv[sys.argv.index("--") + 1:]
    if len(values) != 1:
        raise SystemExit("Usage: blender --background input.blend --python export-collision.py -- collision.glb")
    return os.path.abspath(values[0])


output = arguments()
os.makedirs(os.path.dirname(output), exist_ok=True)
authored = [
    obj for obj in bpy.context.scene.objects
    if obj.type == "MESH" and obj.name.startswith("COLLISION_") and obj.visible_get()
]
if authored:
    bpy.ops.object.select_all(action="DESELECT")
    for obj in authored:
        obj.select_set(True)
    bpy.ops.export_scene.gltf(
        filepath=output,
        export_format="GLB",
        use_selection=True,
        export_apply=True,
        export_animations=False,
    )
    print(f"Authored collision meshes exported: {output}")
    raise SystemExit(0)

depsgraph = bpy.context.evaluated_depsgraph_get()
points = []
for obj in bpy.context.scene.objects:
    if obj.type != "MESH" or obj.name.startswith("COLLISION_") or not obj.visible_get():
        continue
    evaluated = obj.evaluated_get(depsgraph)
    mesh = evaluated.to_mesh()
    try:
        points.extend(evaluated.matrix_world @ vertex.co for vertex in mesh.vertices)
    finally:
        evaluated.to_mesh_clear()

if not points:
    raise SystemExit("The Blender file contains no visible render geometry to bound.")

minimum = Vector(tuple(min(point[axis] for point in points) for axis in range(3)))
maximum = Vector(tuple(max(point[axis] for point in points) for axis in range(3)))
size = maximum - minimum
center = (minimum + maximum) * 0.5
bpy.ops.object.select_all(action="SELECT")
bpy.ops.object.delete(use_global=False)
bpy.ops.mesh.primitive_cube_add(size=1, location=center)
proxy = bpy.context.object
proxy.name = "COLLISION_vehicle"
proxy.dimensions = size
bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
bpy.ops.export_scene.gltf(
    filepath=output,
    export_format="GLB",
    use_selection=True,
    export_apply=True,
    export_animations=False,
)
print(f"Separate collision proxy exported: {output}")
