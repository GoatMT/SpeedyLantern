"""Export the active Blender car project as a clean glTF render model."""
import os
import sys
import bpy


def arguments():
    values = sys.argv[sys.argv.index("--") + 1:]
    if len(values) != 1:
        raise SystemExit("Usage: blender --background input.blend --python export-render.py -- output.glb")
    return os.path.abspath(values[0])


output = arguments()
os.makedirs(os.path.dirname(output), exist_ok=True)
bpy.ops.object.select_all(action="DESELECT")
for obj in bpy.context.scene.objects:
    if obj.type in {"MESH", "EMPTY"} and not obj.name.startswith("COLLISION_") and obj.visible_get():
        obj.select_set(True)

selected = bpy.context.selected_objects
if not any(obj.type == "MESH" for obj in selected):
    raise SystemExit("The Blender file contains no visible render meshes.")

bpy.ops.export_scene.gltf(
    filepath=output,
    export_format="GLB",
    use_selection=True,
    export_apply=True,
    export_animations=False,
)
print(f"Rendered car model exported: {output}")
