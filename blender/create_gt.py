"""Build the original Solstice GT3. Run with Blender in background mode."""
import os
import sys
import math
import bpy
from mathutils import Vector

# Reuse the editable modelling and export helpers used by the Formula cars.
helpers = os.path.join(os.path.dirname(__file__), "create_cars.py") if "__file__" in globals() else None
if not helpers or not os.path.exists(helpers):
    root_path = os.path.abspath(sys.argv[sys.argv.index("--") + 1])
    helpers = os.path.join(root_path, "blender", "create_cars.py")
with open(helpers, encoding="utf-8") as source:
    exec(compile(source.read().split("def build(")[0], helpers, "exec"))

bpy.ops.object.select_all(action="SELECT")
bpy.ops.object.delete(use_global=False)
for block in bpy.data.materials:
    bpy.data.materials.remove(block)
paint = material("Solstice red metallic paint", (.58,.018,.028), .72, .22)
carbon = material("Carbon composite", (.022,.029,.036), .42, .36)
glass = material("Smoked racing glass", (.035,.075,.105), .62, .13)
rubber = material("Slick rubber", (.015,.018,.021), .03, .76)
alloy = material("Forged alloy", (.42,.47,.50), .84, .24)
white = material("Ivory livery", (.89,.88,.78), .25, .28)
lamp = material("LED headlight", (.72,.86,1), .20, .22, 2)
tail = material("Rear LED", (.9,.012,.006), .2, .25, 2)
root = empty("CAR_SL-03", (0,0,0))
body = loft("Sculpted GT body", [
    (-2.38,0,.68,.28,.68),(-2.24,0,.92,.25,.83),
    (-1.75,0,.91,.26,.92),(-1.25,0,.87,.27,.92),
    (-.60,0,.88,.27,.87),(.30,0,.86,.26,.82),
    (1.00,0,.89,.24,.79),(1.70,0,.91,.23,.75),
    (2.18,0,.83,.23,.62),(2.36,0,.60,.26,.52)
], paint)
body.parent = root
box("Carbon undertray", (0,0,.22), (4.55,1.95,.09), carbon, .04, root)
canopy = loft("Panoramic greenhouse", [
    (-1.52,0,.50,.78,.88),(-1.14,0,.65,.79,1.19),
    (-.72,0,.66,.80,1.37),(-.20,0,.64,.80,1.39),
    (.22,0,.58,.78,1.20),(.66,0,.47,.77,.84)
], glass)
canopy.parent = root
roof = loft("Roof panel", [
    (-.96,0,.38,1.28,1.33),(-.70,0,.48,1.34,1.42),
    (-.28,0,.46,1.35,1.44),(-.05,0,.36,1.30,1.38)
], paint)
roof.parent = root

def arch_panel(x, side):
    vertices, faces = [], []
    for j in range(25):
        a = math.pi*j/24
        px = x + .46*math.cos(a)
        z = .39 + .46*math.sin(a)
        vertices.extend([(px,side*1.065,z),(px,side*.80,z+.09),
                         (px,side*.78,z+.12)])
    for j in range(24):
        for k in range(2):
            i = j*3+k
            faces.append((i,i+3,i+4,i+1))
    mesh = bpy.data.meshes.new("Wheel arch")
    mesh.from_pydata(vertices, [], faces); mesh.update()
    obj = bpy.data.objects.new("Flared wheel arch", mesh)
    bpy.context.collection.objects.link(obj)
    finish(obj, "Flared wheel arch", paint, root, True)

def panel(name, points, mat):
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(points, [], [tuple(range(len(points)))]); mesh.update()
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    finish(obj, name, mat, root)
    return obj

for side, label in [(-1,"L"),(1,"R")]:
    for axle, x in [("F",1.48),("R",-1.53)]:
        arch_panel(x, side)
        steer = empty("STEER_"+axle+label, (x,side*.94,.39), root)
        wheel = empty("WHEEL_"+axle+label, (0,0,0), steer)
        tire_mesh("Slick tire", .30, .39, rubber, wheel)
        rod("Rim barrel", (0,-.14,0),(0,.14,0), .245, alloy, wheel)
        rod("Brake disc", (0,side*.145,0),(0,side*.15,0), .195, carbon, wheel)
        for i in range(10):
            a = i*math.tau/10
            rod("Forged spoke", (.055*math.cos(a),side*.157,.055*math.sin(a)),
                (.218*math.cos(a+.12),side*.157,.218*math.sin(a+.12)), .018, alloy, wheel)
        rod("Center lock", (0,side*.15,0),(0,side*.185,0), .06, white, wheel)
    box("Side skirt", (0,side*.98,.28), (2.05,.16,.12), carbon, .035, root)
    box("Side intake", (-.88,side*.91,.65), (.53,.08,.19), carbon, .05, root)
    box("Door stripe", (.05,side*.893,.61), (1.22,.025,.055), white, .01, root)
    sphere("Mirror", (.43,side*.85,1.02), (.16,.12,.065), paint, root)
    rod("Mirror arm", (.42,side*.64,.94),(.43,side*.83,1.0), .025, carbon, root)
    rod("A pillar", (.55,side*.48,.84),(.13,side*.56,1.22), .033, paint, root)
    rod("B pillar", (-.83,side*.64,.87),(-.79,side*.53,1.33), .037, paint, root)
    panel("Swept headlight housing", [
        (1.78,side*.82,.755),(1.94,side*.87,.72),
        (2.28,side*.72,.57),(2.20,side*.51,.63),(1.88,side*.61,.76)
    ], carbon)
    panel("LED headlight blade", [
        (1.87,side*.81,.765),(2.19,side*.70,.625),
        (2.20,side*.66,.628),(1.88,side*.77,.768)
    ], lamp)
    box("Tail light surround", (-2.43,side*.62,.69), (.10,.48,.15), carbon, .045, root)
    box("Tail LED blade", (-2.49,side*.62,.70), (.035,.39,.045), tail, .018, root)
    rod("Wing support", (-2.0,side*.42,.74),(-2.12,side*.42,1.23), .045, carbon, root)
    box("Wing endplate", (-2.13,side*1.03,1.22), (.45,.045,.25), carbon, .025, root)
    for i in range(5):
        vent = box("Hood louvre", (1.03+i*.13,side*.45,.79-i*.012),
                   (.065,.24,.035), carbon, .012, root)
        vent.rotation_euler.z = side*.14
    number_decal(33, side, white)
    bpy.context.object.location = (-.12, side*.915, .68)
    bpy.context.object.parent = root
box("Front grille", (2.36,0,.43), (.13,1.14,.24), carbon, .055, root)
for i in range(12):
    box("Grille slat", (2.43,(i-5.5)*.082,.43), (.015,.016,.16), alloy, .005, root)
box("Front splitter", (2.20,0,.22), (.50,2.08,.065), carbon, .035, root)
box("Rear carbon fascia", (-2.38,0,.53), (.16,1.65,.32), carbon, .065, root)
for i in range(4):
    box("Rear grille slat", (-2.475,0,.43+i*.047), (.025,.91,.015), alloy, .006, root)
for side in (-1,1):
    rod("Exhaust rim", (-2.40,side*.68,.36),(-2.52,side*.68,.36), .082, alloy, root)
    rod("Exhaust opening", (-2.515,side*.68,.36),(-2.53,side*.68,.36), .058, carbon, root)
box("Rear wing", (-2.13,0,1.23), (.42,2.04,.085), carbon, .035, root)
for i in range(7):
    box("Diffuser fin", (-2.13,(i-3)*.19,.25), (.43,.025,.18), carbon, .008, root)
bpy.ops.object.select_all(action="DESELECT")
root.select_set(True); bpy.context.view_layer.objects.active = root
prepare_source_view()
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(SOURCE_DIR, "SL-03.blend"))
optimize_export(root)
bpy.ops.export_scene.gltf(filepath=os.path.join(MODEL_DIR, "SL-03.glb"),
                         export_format="GLB", export_apply=True,
                         export_animations=False, export_yup=True)
