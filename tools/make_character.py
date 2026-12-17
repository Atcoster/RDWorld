# make_character.py — genera un varón low-poly con rig y animación de caminar.
# Uso: blender --background --python make_character.py
import bpy, math, os, sys
from mathutils import Vector

PROJ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DESK = os.environ.get("REPDOM_CHAR_OUT", os.path.join(PROJ, "gentleman"))
def ensure_dir(path):
    try:
        os.makedirs(path, exist_ok=True)
        if os.path.isdir(path):
            return path
    except Exception as e:
        print("makedirs fail:", path, e)
    return None

DESK_OK = ensure_dir(DESK) or ensure_dir(os.path.join(PROJ, "gentleman"))
print("DESKTOP DIR:", DESK_OK)

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.fps = 24
scene.frame_start = 1
scene.frame_end = 24

# ---------- materiales ----------
def mat(name, color, rough=0.85):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = (*color, 1.0)
    b.inputs["Roughness"].default_value = rough
    return m

M = {
    "skin":  mat("Skin",  (0.72, 0.50, 0.36)),
    "shirt": mat("Shirt", (0.16, 0.30, 0.50)),
    "pants": mat("Pants", (0.14, 0.15, 0.19)),
    "shoe":  mat("Shoe",  (0.07, 0.07, 0.08), 0.5),
    "hair":  mat("Hair",  (0.10, 0.07, 0.05)),
}

# ---------- armadura ----------
bpy.ops.object.armature_add(enter_editmode=True, location=(0, 0, 0))
arm = bpy.context.active_object
arm.name = "CasualMale"
arm.data.name = "CasualMale"
eb = arm.data.edit_bones
root = eb[0]
root.name = "Hips"; root.head = (0, 0, 0.95); root.tail = (0, 0, 1.08)

def bone(name, head, tail, parent=None, connect=False):
    b = eb.new(name)
    b.head = head; b.tail = tail
    if parent:
        b.parent = eb[parent]; b.use_connect = connect
    return b

bone("Spine", (0,0,0.95), (0,0,1.18), "Hips", True)
bone("Chest", (0,0,1.18), (0,0,1.46), "Spine", True)
bone("Neck",  (0,0,1.46), (0,0,1.56), "Chest", True)
bone("Head",  (0,0,1.56), (0,0,1.82), "Neck", True)
for S, sx in (("L", 1), ("R", -1)):
    bone(f"Upper_Arm.{S}", (sx*0.24, 0, 1.42), (sx*0.26, 0, 1.12), "Chest")
    bone(f"Forearm.{S}",   (sx*0.26, 0, 1.12), (sx*0.27, 0, 0.86), f"Upper_Arm.{S}", True)
    bone(f"Thigh.{S}",     (sx*0.105, 0, 0.95), (sx*0.105, 0, 0.52), "Hips")
    bone(f"Shin.{S}",      (sx*0.105, 0, 0.52), (sx*0.105, 0, 0.10), f"Thigh.{S}", True)
    bone(f"Foot.{S}",      (sx*0.105, 0, 0.10), (sx*0.105, -0.24, 0.03), f"Shin.{S}", True)
bpy.ops.object.mode_set(mode="OBJECT")

# ---------- piezas del cuerpo (rigid skinning a un hueso) ----------
parts = []  # (objeto, nombre_hueso)
def box(name, size, loc, material, bone_name):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc)
    o = bpy.context.active_object
    o.name = name; o.scale = size
    bpy.ops.object.transform_apply(scale=True)
    o.data.materials.append(material)
    parts.append((o, bone_name))
    return o
def ball(name, radius, loc, material, bone_name, seg=10, ring=8):
    bpy.ops.mesh.primitive_uv_sphere_add(radius=radius, location=loc, segments=seg, ring_count=ring)
    o = bpy.context.active_object
    o.name = name
    o.data.materials.append(material)
    parts.append((o, bone_name))
    return o

# torso / cabeza
box("Pelvis",  (0.30, 0.21, 0.18), (0, 0, 1.00), M["pants"], "Hips")
box("Torso",   (0.38, 0.23, 0.34), (0, 0, 1.30), M["shirt"], "Chest")
box("Collar",  (0.16, 0.16, 0.06), (0, 0, 1.49), M["shirt"], "Neck")
ball("Head",   0.135, (0, 0, 1.68), M["skin"], "Head", 12, 10)
box("Hair",    (0.26, 0.27, 0.09), (0, 0.01, 1.77), M["hair"], "Head")
box("Nose",    (0.05, 0.06, 0.05), (0, -0.13, 1.66), M["skin"], "Head")
# brazos
for S, sx in (("L", 1), ("R", -1)):
    box(f"Shoulder.{S}", (0.12, 0.14, 0.10), (sx*0.24, 0, 1.42), M["shirt"], f"Upper_Arm.{S}")
    box(f"UpperArm.{S}", (0.09, 0.09, 0.30), (sx*0.25, 0, 1.27), M["shirt"], f"Upper_Arm.{S}")
    box(f"Forearm.{S}",  (0.075, 0.075, 0.26), (sx*0.265, 0, 0.99), M["skin"], f"Forearm.{S}")
    box(f"Hand.{S}",      (0.07, 0.05, 0.11), (sx*0.27, 0, 0.80), M["skin"], f"Forearm.{S}")
    # piernas
    box(f"Thigh.{S}", (0.135, 0.14, 0.43), (sx*0.105, 0, 0.735), M["pants"], f"Thigh.{S}")
    box(f"Shin.{S}",  (0.105, 0.11, 0.42), (sx*0.105, 0, 0.31),  M["pants"], f"Shin.{S}")
    box(f"Shoe.{S}",  (0.115, 0.27, 0.09), (sx*0.105, -0.06, 0.045), M["shoe"], f"Foot.{S}")

# skinning rígido: cada pieza -> 1 hueso (grupo de vértices + modificador)
for o, bname in parts:
    vg = o.vertex_groups.new(name=bname)
    vg.add(list(range(len(o.data.vertices))), 1.0, "REPLACE")
    mod = o.modifiers.new("Armature", "ARMATURE")
    mod.object = arm
    o.parent = arm

# ---------- animación: ciclo de caminar, 24 frames, en bucle ----------
def cycle(fn, n=8, period=24, start=1):
    return [(start + period * i / n, fn(2 * math.pi * i / n)) for i in range(n + 1)]

bpy.context.view_layer.objects.active = arm
bpy.ops.object.mode_set(mode="POSE")
pb = arm.pose.bones

def key_rot(name, fn):
    b = pb[name]
    b.rotation_mode = "XYZ"
    for f, t in cycle(fn):
        b.rotation_euler = (t, 0, 0)
        b.keyframe_insert("rotation_euler", frame=f)

A_LEG = 0.52; A_ARM = 0.42; A_SHIN = 0.45; A_FOOT = 0.18
key_rot("Thigh.L", lambda t:  A_LEG * math.sin(t))
key_rot("Thigh.R", lambda t: -A_LEG * math.sin(t))
key_rot("Shin.L",  lambda t:  A_SHIN * max(0.0, -math.cos(t)))
key_rot("Shin.R",  lambda t:  A_SHIN * max(0.0,  math.cos(t)))
key_rot("Foot.L",  lambda t:  A_FOOT * math.sin(t + 0.6))
key_rot("Foot.R",  lambda t:  A_FOOT * math.sin(t - 0.6) * -1)
key_rot("Upper_Arm.L", lambda t: -A_ARM * math.sin(t))
key_rot("Upper_Arm.R", lambda t:  A_ARM * math.sin(t))
# balanceo leve de torso
key_rot("Chest", lambda t: 0.05 * math.sin(t))
key_rot("Head",  lambda t: -0.04 * math.sin(t))
bpy.ops.object.mode_set(mode="OBJECT")

act = arm.animation_data.action
act.name = "Walk"
def all_fcurves(action):
    try:
        return list(action.fcurves)
    except AttributeError:
        pass
    out = []
    for layer in action.layers:
        for strip in layer.strips:
            try:
                for bag in strip.channelbags:
                    out.extend(bag.fcurves)
            except Exception:
                pass
    return out
for fc in all_fcurves(act):
    fc.modifiers.new("CYCLES")

# ---------- export ----------
fbx_path = os.path.join(DESK_OK, "casual_male.fbx")
glb_path = os.path.join(PROJ, "assets", "casual_male.glb")

bpy.ops.object.select_all(action="SELECT")
bpy.ops.export_scene.fbx(filepath=fbx_path, use_selection=True, add_leaf_bones=False,
                          bake_anim=True, path_mode="AUTO")
print("FBX OK:", fbx_path, os.path.getsize(fbx_path))

bpy.ops.object.select_all(action="SELECT")
bpy.ops.export_scene.gltf(filepath=glb_path, export_format="GLB", export_animations=True,
                           export_skins=True, export_yup=True)
print("GLB OK:", glb_path, os.path.getsize(glb_path))

# ---------- render de preview ----------
try:
    cam_data = bpy.data.cameras.new("cam"); cam = bpy.data.objects.new("cam", cam_data)
    scene.collection.objects.link(cam)
    cam.location = (2.6, -3.4, 1.7)
    scene.camera = cam
    # mirar al torso
    tgt = bpy.data.objects.new("tgt", None); scene.collection.objects.link(tgt)
    tgt.location = (0, 0, 1.0)
    con = cam.constraints.new("TRACK_TO"); con.target = tgt
    con.track_axis = "TRACK_NEGATIVE_Z"; con.up_axis = "UP_Y"
    ld = bpy.data.lights.new("sun", "SUN"); lo = bpy.data.objects.new("sun", ld)
    scene.collection.objects.link(lo); ld.energy = 3.0; lo.rotation_euler = (0.9, 0.3, 0.6)
    w = bpy.data.worlds.new("w"); scene.world = w
    w.use_nodes = True
    w.node_tree.nodes["Background"].inputs[0].default_value = (0.35, 0.42, 0.5, 1)
    scene.render.engine = "BLENDER_WORKBENCH"
    scene.display.shading.light = "STUDIO"
    scene.display.shading.color_type = "MATERIAL"
    scene.display.shading.show_cavity = True
    scene.render.resolution_x = 640; scene.render.resolution_y = 640
    scene.frame_set(7)   # pierna izquierda al máximo
    scene.render.filepath = os.path.join(PROJ, "assets", "preview_walk.png")
    bpy.ops.render.render(write_still=True)
    print("PREVIEW OK")
except Exception as e:
    print("PREVIEW FAIL:", e)

print("BONES:", len(arm.data.bones), "| PARTS:", len(parts))
