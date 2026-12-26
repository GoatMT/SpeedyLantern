"""Export visible render assets from the currently opened Blender file."""
import os
import sys
import bpy

args = sys.argv[sys.argv.index("--") + 1:]
if len(args) != 1:
    raise SystemExit("Usage: blender -b asset.blend --python export-render.py -- output.glb")
output_path = os.path.abspath(args[0])
os.makedirs(os.path.dirname(output_path), exist_ok=True)
bpy.ops.object.select_all(action="DESELECT")
for obj in bpy.context.scene.objects:
    if obj.type not in {"MESH", "EMPTY"} or obj.hide_render or obj.name.startswith("COLLISION_"):
        continue
    obj.select_set(True)
if not bpy.context.selected_objects:
    raise RuntimeError("No visible render objects found in source scene.")
bpy.ops.export_scene.gltf(filepath=output_path, export_format="GLB",
                          use_selection=True, export_apply=True,
                          export_animations=False, export_yup=True)
print("Render source exported:", output_path, "objects:", len(bpy.context.selected_objects))
