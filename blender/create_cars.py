"""Generate the original SL-01 and SL-02 Formula cars in Blender 4.5+.

Run with Blender in background mode and pass the project directory after --.
"""
import bpy
import math
import os
import sys
from mathutils import Vector

ROOT = os.path.abspath(sys.argv[sys.argv.index("--") + 1])
MODEL_DIR = os.path.join(ROOT, "public", "models")
SOURCE_DIR = os.path.join(ROOT, "blender", "cars")
os.makedirs(MODEL_DIR, exist_ok=True)
os.makedirs(SOURCE_DIR, exist_ok=True)
bpy.context.preferences.filepaths.save_version = 0


def material(name, color, metallic=0, roughness=0.4, emission=0):
    mat = bpy.data.materials.new(name)
    mat.diffuse_color = (*color, 1)
    mat.use_nodes = True
    p = mat.node_tree.nodes.get("Principled BSDF")
    p.inputs["Base Color"].default_value = (*color, 1)
    p.inputs["Metallic"].default_value = metallic
    p.inputs["Roughness"].default_value = roughness
    if emission:
        p.inputs["Emission Color"].default_value = (*color, 1)
        p.inputs["Emission Strength"].default_value = emission
    return mat


def finish(obj, name, mat, parent=None, smooth=False):
    obj.name = name
    if mat:
        obj.data.materials.append(mat)
    if smooth and obj.type == "MESH":
        for poly in obj.data.polygons:
            poly.use_smooth = True
    if parent:
        obj.parent = parent
    return obj


def box(name, loc, scale, mat, bevel=0.025, parent=None):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc)
    obj = bpy.context.object
    obj.scale = scale
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    finish(obj, name, mat, parent)
    if bevel:
        mod = obj.modifiers.new("Machined edges", "BEVEL")
        mod.width = bevel
        mod.segments = 3
        obj.modifiers.new("Corner normals", "WEIGHTED_NORMAL")
    return obj


def sphere(name, loc, scale, mat, parent=None):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=24, ring_count=12, location=loc)
    obj = bpy.context.object
    obj.scale = scale
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    return finish(obj, name, mat, parent, True)


def rod(name, a, b, radius, mat, parent=None):
    a, b = Vector(a), Vector(b)
    bpy.ops.mesh.primitive_cylinder_add(vertices=12, radius=radius, depth=(b-a).length, location=(a+b)/2)
    obj = bpy.context.object
    obj.rotation_euler = (b-a).to_track_quat("Z", "Y").to_euler()
    return finish(obj, name, mat, parent, True)


def empty(name, loc, parent=None):
    obj = bpy.data.objects.new(name, None)
    bpy.context.collection.objects.link(obj)
    obj.location = loc
    if parent:
        obj.parent = parent
    return obj


def loft(name, sections, mat):
    # Each section is x, center-y, half-width, bottom-z, top-z.
    vertices, faces = [], []
    for x, y, w, low, high in sections:
        h = high-low
        for dy, dz in [(-.72,0),(-1,.35),(-.85,.75),(-.42,1),(.42,1),(.85,.75),(1,.35),(.72,0)]:
            vertices.append((x,y+dy*w,low+dz*h))
    for i in range(len(sections)-1):
        for j in range(8):
            a, b = i*8+j, i*8+(j+1)%8
            faces.append((a,a+8,b+8,b))
    faces += [tuple(reversed(range(8))), tuple((len(sections)-1)*8+j for j in range(8))]
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(vertices, [], faces)
    mesh.update()
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    finish(obj, name, mat, smooth=True)
    sub = obj.modifiers.new("Surface refinement", "SUBSURF")
    sub.levels = 2
    sub.render_levels = 2
    return obj


def tire_mesh(name, width, radius, mat, parent):
    # Rounded slick tire, centered on its local Y axle.
    profile = [(-width*.50,radius*.56),(-width*.51,radius*.78),
               (-width*.46,radius*.94),(-width*.32,radius),
               (width*.32,radius),(width*.46,radius*.94),
               (width*.51,radius*.78),(width*.50,radius*.56)]
    vertices, faces = [], []
    n = 48
    for y, r in profile:
        for i in range(n):
            t = 2*math.pi*i/n
            vertices.append((r*math.cos(t),y,r*math.sin(t)))
    for j in range(len(profile)-1):
        for i in range(n):
            a=j*n+i
            faces.append((a,a+n,(j+1)*n+(i+1)%n,j*n+(i+1)%n))
    mesh=bpy.data.meshes.new(name)
    mesh.from_pydata(vertices, [], faces)
    mesh.update()
    obj=bpy.data.objects.new(name,mesh)
    bpy.context.collection.objects.link(obj)
    finish(obj,name,mat,parent,True)


def number_decal(number, side, mat):
    bpy.ops.object.text_add(location=(-.87, side*.91, .78))
    obj=bpy.context.object
    obj.data.body=str(number)
    obj.data.size=.23
    obj.data.align_x="CENTER"
    obj.rotation_euler=(math.pi/2 if side < 0 else -math.pi/2, 0, 0)
    bpy.ops.object.convert(target="MESH")
    finish(obj, "Race number", mat)


def prepare_source_view():
    area = bpy.context.area
    if area and area.type == "CONSOLE":
        area.type = "VIEW_3D"
    if area and area.type == "VIEW_3D":
        space = area.spaces.active
        space.shading.color_type = "MATERIAL"
        space.region_3d.view_location = (0, 0, .65)
        space.region_3d.view_distance = 7
        space.region_3d.view_rotation = Vector((-7, 9, -5)).to_track_quat("-Z", "Y")


def optimize_export(root):
    # Keep the .blend editable. Combine meshes only in the export scene,
    # preserving the separate steering and wheel pivots.
    groups = {}
    for obj in list(bpy.context.scene.objects):
        if obj.type == "MESH" and obj.data.materials:
            key = (obj.parent.name if obj.parent else "", obj.data.materials[0].name)
            groups.setdefault(key, []).append(obj)
    depsgraph = bpy.context.evaluated_depsgraph_get()
    for objects in groups.values():
        if len(objects) < 2:
            continue
        for obj in objects:
            if obj.modifiers:
                mesh = bpy.data.meshes.new_from_object(obj.evaluated_get(depsgraph))
                obj.modifiers.clear()
                obj.data = mesh
        bpy.ops.object.select_all(action="DESELECT")
        for obj in objects:
            obj.select_set(True)
        bpy.context.view_layer.objects.active = objects[0]
        bpy.ops.object.join()


def build(code, name, paint_color, accent_color, number, variant):
    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.object.delete(use_global=False)
    for block in bpy.data.materials:
        bpy.data.materials.remove(block)
    paint=material(name+" paint",paint_color,.62,.24)
    accent=material(name+" accent",accent_color,.48,.28)
    carbon=material("Carbon composite",(.025,.034,.047),.35,.33)
    rubber=material("Slick rubber",(.018,.021,.027),.02,.78)
    alloy=material("Forged alloy",(.48,.54,.62),.85,.23)
    dark=material("Cockpit graphite",(.035,.045,.06),.25,.48)
    visor=material("Helmet visor",(.035,.10,.16),.8,.12)
    white=material("Number white",(.92,.94,.98),.15,.35)
    red=material("Rear lamp",(.9,.018,.008),.1,.3,2)
    root=empty("CAR_"+code,(0,0,0))
    hull=loft("Monocoque",[
        (-2.22,0,.24,.36,.65),(-1.72,0,.45,.34,.88),
        (-.95,0,.58,.32,1.02),(-.25,0,.53,.30,.88),
        (.55,0,.38,.27,.66),(1.45,0,.23,.23,.46),(2.28,0,.10,.22,.35)
    ],paint)
    hull.parent=root
    box("Carbon floor",(-.24,0,.27),(4.0,1.58,.08),carbon,parent=root)
    for side in (-1,1):
        pod=loft("Sculpted sidepod",[
            (-1.85,side*.61,.12,.35,.55),(-1.35,side*.70,.25,.34,.84),
            (-.65,side*.70,.27,.35,.88),(-.08,side*.62,.23,.38,.76),
            (.15,side*.56,.15,.40,.67)
        ],paint)
        pod.parent=root
        box("Radiator inlet",(.08,side*.61,.56),(.055,.30,.18),dark,.035,root)
        stripe=box("Sidepod stripe",(-.87,side*.73,.85),(.92,.065,.025),accent,.012,root)
        stripe.rotation_euler.z=side*.05
        number_decal(number,side,white)
        bpy.context.object.parent=root
        for i in range(5):
            box("Cooling louvre",(-1.48+i*.115,side*.71,.79+i*.012),(.036,.25,.025),carbon,.01,root)
    box("Cockpit recess",(-.30,0,.88),(.77,.52,.07),dark,.06,root)
    sphere("Driver helmet",(-.42,0,1.06),(.19,.17,.20),accent,root)
    sphere("Visor",(-.28,0,1.10),(.09,.155,.105),visor,root)
    for side in (-1,1):
        rod("Halo support",(-.70,side*.26,.91),(-.12,side*.23,1.24),.038,carbon,root)
    rod("Halo crossbar",(-.12,-.23,1.24),(-.12,.23,1.24),.038,carbon,root)
    rod("Halo pillar",(-.12,0,1.24),(.14,0,.76),.032,carbon,root)
    sphere("Airbox",(-.94,0,1.03),(.34,.23,.23),paint,root)
    box("Airbox inlet",(-.65,0,1.09),(.055,.25,.14),dark,.035,root)
    box("Front wing mainplane",(2.13,0,.19),(.53,2.60,.065),carbon,.025,root)
    for side in (-1,1):
        for i in range(2 if variant == 1 else 3):
            wing=box("Front wing flap",(2.00-i*.12,side*.83,.24+i*.052),
                     (.19,.82,.044),accent if i == 0 else carbon,.018,root)
            wing.rotation_euler.y=-.12
        box("Front endplate",(2.10,side*1.28,.30),(.60,.045,.26),paint,.02,root)
        box("Rear endplate",(-2.12,side*1.05,1.05),(.53,.055,.43),paint,.025,root)
        rod("Rear wing strut",(-1.91,side*.30,.52),(-2.07,side*.30,1.04),.055,carbon,root)
    box("Rear wing",(-2.12,0,1.06),(.48,2.12,.095),carbon,.035,root)
    box("Rear wing flap",(-2.30,0,1.18),(.20,2.06,.065),accent,.025,root)
    box("Rear safety lamp",(-2.26,0,.49),(.07,.16,.14),red,.025,root)
    for j in range(7):
        box("Diffuser fin",(-1.97,(j-3)*.15,.29),(.55,.025,.19),carbon,.008,root)
    for axle, x, radius, width in [("F",1.42,.39,.33),("R",-1.60,.43,.44)]:
        for side, label in [(-1,"L"),(1,"R")]:
            y=side*1.02
            for offset in (-.34,.30):
                rod("Suspension wishbone",(x+offset,side*.35,.43),(x,y,.40),.027,alloy,root)
            steer=empty("STEER_"+axle+label,(x,y,radius),root)
            wheel=empty("WHEEL_"+axle+label,(0,0,0),steer)
            tire_mesh("Slick tire",width,radius,rubber,wheel)
            rod("Wheel barrel",(0,-width*.49,0),(0,width*.49,0),radius*.56,alloy,wheel)
            for k in range(8):
                t=2*math.pi*k/8
                outer=radius*.50
                rod("Wheel spoke",(0,side*width*.51,0),
                    (outer*math.cos(t),side*width*.51,outer*math.sin(t)),.022,dark,wheel)
            rod("Center lock",(0,side*width*.48,0),(0,side*width*.57,0),.065,accent,wheel)
    # Keep source files easy to inspect in the viewport.
    bpy.ops.object.select_all(action="DESELECT")
    root.select_set(True)
    bpy.context.view_layer.objects.active=root
    prepare_source_view()
    bpy.ops.wm.save_as_mainfile(filepath=os.path.join(SOURCE_DIR,code+".blend"))
    optimize_export(root)
    bpy.ops.export_scene.gltf(filepath=os.path.join(MODEL_DIR,code+".glb"),
                              export_format="GLB", export_apply=True,
                              export_animations=False, export_yup=True)


build("SL-01","Aurora GP",(.92,.43,.055),(.055,.10,.17), 11, 1)
build("SL-02","Vesper F1",(.055,.19,.43),(.88,.68,.24), 27, 2)
