"""Render garage previews from the editable cars without changing the source files."""
import bpy
import os
import sys
from mathutils import Vector

root = os.path.abspath(sys.argv[sys.argv.index("--")+1])
out = os.path.join(root, "public", "thumbnails")
os.makedirs(out, exist_ok=True)
for code in ("SL-03", "SL-01", "SL-02"):
    bpy.ops.wm.open_mainfile(filepath=os.path.join(root, "blender", "cars", code+".blend"))
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.samples = 24
    scene.cycles.use_denoising = True
    scene.render.threads_mode = "FIXED"; scene.render.threads = 8
    scene.render.resolution_x = 640; scene.render.resolution_y = 320
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = "PNG"
    scene.view_settings.view_transform = "AgX"
    world = scene.world
    if not world:
        world = bpy.data.worlds.new("Studio world"); scene.world = world
    world.use_nodes = True
    world.node_tree.nodes.get("Background").inputs[0].default_value = (.38,.47,.57,1)
    world.node_tree.nodes.get("Background").inputs[1].default_value = .55
    bpy.ops.mesh.primitive_plane_add(size=200, location=(0,0,-.025))
    floor = bpy.context.object
    mat = bpy.data.materials.new("Studio floor"); mat.diffuse_color = (.035,.055,.073,1)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = (.035,.055,.073,1)
    bsdf.inputs["Roughness"].default_value = .32
    floor.data.materials.append(mat)
    def aim(obj, target):
        obj.rotation_euler = (Vector(target)-obj.location).to_track_quat("-Z","Y").to_euler()
    for name, loc, power, color, size in [
        ("Key", (2,-4,7), 1300, (1,.87,.70), 5),
        ("Fill", (-3,-2,5), 900, (.60,.78,1), 4),
        ("Rim", (-1,5,6), 1700, (1,1,1), 4)
    ]:
        bpy.ops.object.light_add(type="AREA", location=loc)
        light = bpy.context.object; light.name = name; light.data.energy = power
        light.data.color = color; light.data.shape = "DISK"; light.data.size = size
        aim(light, (0,0,.4))
    bpy.ops.object.camera_add(location=(6.8,-8.5,4.1))
    camera = bpy.context.object; aim(camera, (0,0,.65))
    camera.data.type = "ORTHO"; camera.data.ortho_scale = 7.4; scene.camera = camera
    scene.render.filepath = os.path.join(out, code+".png")
    bpy.ops.render.render(write_still=True)
