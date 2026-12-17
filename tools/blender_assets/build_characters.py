r"""
build_characters.py — Generates 3 rigged, smooth-skinned, animated CC0 Dominican character GLBs.
Run via:
  blender --background --python tools/blender_assets/build_characters.py

Outputs:
- assets/characters/player_dr.glb    (~1.78m sculpted modern Dominican man; Animations: Idle, Walk, Run)
- assets/characters/ped_casual_1.glb (~1.68m Dominican civilian female; Animations: Idle, Walk)
- assets/characters/ped_casual_2.glb (~1.76m Dominican civilian male guayabera; Animations: Idle, Walk)

Coordinate convention:
- Built in Blender facing -Y (front = -Y, up = +Z, feet at Z=0).
- Exported Y-up (`export_yup=True`), so characters face glTF +Z with feet at Y=0.
"""
import math
import os
import sys
import bpy
from mathutils import Vector

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
if SCRIPT_DIR not in sys.path:
    sys.path.insert(0, SCRIPT_DIR)

from common import (
    ASSETS_DIR,
    MeshBuilder,
    export_glb,
    make_pbr_mat,
    reset_scene,
)

OUT_DIR = os.path.join(ASSETS_DIR, "characters")


def add_elliptical_limb(mb, z_rings, segs=12, mat=None, smooth=True, cap_start=True, cap_end=True):
    """
    Loft a smooth organic humanoid limb/torso from rings:
    `z_rings` = list of `(cx, cy, cz, rx, ry)` tuples.
    """
    rings = []
    for cx, cy, cz, rx, ry in z_rings:
        ring = []
        for s in range(segs):
            ang = (2.0 * math.pi * s) / segs
            ring.append((cx + rx * math.cos(ang), cy + ry * math.sin(ang), cz))
        rings.append(ring)
    mb.add_loft(rings, mat=mat, smooth=smooth, cap_start=cap_start, cap_end=cap_end)


def _head_ring_point(zn, cy, rx, ry_f, ry_b, ang, h_scale, outset=0.0):
    ca, sa = math.cos(ang), math.sin(ang)
    ry = (ry_f if sa < 0 else ry_b) + outset
    rx_o = rx + outset
    x = rx_o * h_scale * ca
    y = cy * h_scale + ry * h_scale * sa
    return (x, y, zn * h_scale)


HEAD_PROFILE = [
    (1.538, -0.020, 0.044, 0.056, 0.032),  # 0: chin base
    (1.560, -0.015, 0.064, 0.078, 0.056),  # 1: chin / lower jaw
    (1.592, -0.008, 0.080, 0.094, 0.082),  # 2: mouth / jaw angle
    (1.628, -0.005, 0.090, 0.102, 0.096),  # 3: cheekbones / mid-face
    (1.662, -0.004, 0.092, 0.100, 0.104),  # 4: eye / brow line
    (1.696,  0.000, 0.093, 0.102, 0.110),  # 5: forehead / temples
    (1.730,  0.004, 0.084, 0.090, 0.102),  # 6: upper forehead
    (1.756,  0.006, 0.060, 0.064, 0.076),  # 7: crown curve
    (1.768,  0.006, 0.020, 0.022, 0.026),  # 8: crown apex
]


def add_contoured_head(mb, h_scale, mat_skin, segs=16):
    """Build a sculpted anatomical head (jaw, chin, cheekbones, cranium) facing -Y."""
    rings = []
    for zn, cy, rx, ry_f, ry_b in HEAD_PROFILE:
        row = [
            _head_ring_point(zn, cy, rx, ry_f, ry_b, (2.0 * math.pi * s) / segs, h_scale)
            for s in range(segs)
        ]
        rings.append(row)
    mb.add_loft(rings, mat=mat_skin, smooth=True, cap_start=True, cap_end=True)


def add_fitted_beard_shell(mb, h_scale, mat_beard):
    """Sculpt a sleek, continuous trimmed Dominican beard/goatee hugging the jawline & chin."""
    idx = mb.mat_idx(mat_beard)
    # Angular sweep across front jaw from right sideburn (-1.52 rad from -Y) to left (+1.52 rad)
    # Note: in our ring parameterization, -Y is ang = -pi/2!
    u_steps = 12
    v_rows = []
    # 3 vertical bands following the exact jawline contour (outset 3.5mm proud of skin)
    band_defs = [
        (1.536, -0.020, 0.046, 0.059, 0.034, 0.0030),  # under-chin edge
        (1.560, -0.015, 0.066, 0.081, 0.058, 0.0038),  # chin & lower jaw
        (1.584, -0.010, 0.079, 0.093, 0.078, 0.0028),  # cheek-line edge (dips under mouth)
    ]
    for b_idx, (zn, cy, rx, ry_f, ry_b, outset) in enumerate(band_defs):
        row = []
        for i in range(u_steps + 1):
            t = -1.0 + 2.0 * (i / u_steps)
            ang = -math.pi * 0.5 + t * 1.48
            # Taper cheek height upward gently toward sideburns, dip cleanly under lower lip at center
            z_mod = zn
            if b_idx == 2:
                z_mod += 0.024 * (t * t) - 0.005 * (1.0 - t * t)
            elif b_idx == 0:
                z_mod += 0.028 * (t * t)
            p = _head_ring_point(z_mod, cy, rx, ry_f, ry_b, ang, h_scale, outset=outset)
            row.append(mb.bm.verts.new(p))
        v_rows.append(row)
    for r in range(len(v_rows) - 1):
        for i in range(u_steps):
            f = mb.bm.faces.new((v_rows[r][i], v_rows[r][i + 1], v_rows[r + 1][i + 1], v_rows[r + 1][i]))
            f.material_index = idx
            f.smooth = True

    # Sleek continuous trimmed mustache ribbon above upper lip
    m_steps = 8
    m_rows = []
    for z_m, out_m in ((1.600, 0.0032), (1.609, 0.0038)):
        row = []
        for i in range(m_steps + 1):
            t = -1.0 + 2.0 * (i / m_steps)
            ang = -math.pi * 0.5 + t * 0.36
            zm = z_m - 0.004 * (t * t)
            p = _head_ring_point(zm, -0.008, 0.080, 0.094, 0.082, ang, h_scale, outset=out_m)
            row.append(mb.bm.verts.new(p))
        m_rows.append(row)
    for i in range(m_steps):
        f = mb.bm.faces.new((m_rows[0][i], m_rows[0][i + 1], m_rows[1][i + 1], m_rows[1][i]))
        f.material_index = idx
        f.smooth = True


def add_dominican_fade_hair(mb, h_scale, mat_fade, mat_top):
    """
    Sculpt an authentic modern Dominican fade haircut (cerquillo / degrade):
    - Smooth shaved fade layer wrapping sides & back above ears
    - Crisp lined-up front hairline (cerquillo) & full sculpted textured dark curly crown
    """
    segs = 16
    # 1) Soft shaved taper fade (sides & back, tucked slightly behind forehead line)
    fade_bands = [
        (1.652, 0.016, 0.092, 0.086, 0.101),
        (1.692, 0.012, 0.095, 0.094, 0.109),
        (1.728, 0.008, 0.088, 0.092, 0.104),
    ]
    f_rings = []
    for zn, cy, rx, ry_f, ry_b in fade_bands:
        f_rings.append([
            _head_ring_point(zn, cy, rx, ry_f, ry_b, (2.0 * math.pi * s) / segs, h_scale, outset=0.0025)
            for s in range(segs)
        ])
    mb.add_loft(f_rings, mat=mat_fade, smooth=True, cap_start=False, cap_end=True)

    # 2) Crisp lined-up Dominican curly hair top (cerquillo hairline + organic subtle wave crown)
    top_bands = [
        (1.706, 0.000, 0.095, 0.104, 0.108, 0.000),  # sharp cerquillo base line
        (1.728, 0.000, 0.097, 0.107, 0.111, 0.003),  # crisp vertical side wall
        (1.754, 0.002, 0.091, 0.100, 0.104, 0.005),  # rounded crown shoulder
        (1.776, 0.004, 0.068, 0.076, 0.080, 0.004),  # top curly dome
        (1.788, 0.004, 0.026, 0.030, 0.032, 0.002),  # apex
    ]
    t_rings = []
    for b_idx, (zn, cy, rx, ry_f, ry_b, amp) in enumerate(top_bands):
        row = []
        for s in range(segs):
            ang = (2.0 * math.pi * s) / segs
            # Gentle organic curl ripple on top crown only (keep front hairline crisp!)
            ripple = amp * math.sin(ang * 5.0 + b_idx * 1.4) * (0.4 if math.sin(ang) < -0.5 and b_idx <= 1 else 1.0)
            p = _head_ring_point(zn + ripple * 0.45, cy, rx + ripple, ry_f + ripple, ry_b + ripple, ang, h_scale)
            row.append(p)
        t_rings.append(row)
    mb.add_loft(t_rings, mat=mat_top, smooth=True, cap_start=True, cap_end=True)


def add_tube_arc(mb, points, radius, segs=6, mat=None):
    """Loft a sleek continuous thin tube (e.g., gold neck chain) along 3D `points`."""
    rings = []
    n = len(points)
    for i, pt in enumerate(points):
        p = Vector(pt)
        if i == 0:
            tang = (Vector(points[1]) - p).normalized()
        elif i == n - 1:
            tang = (p - Vector(points[i - 1])).normalized()
        else:
            tang = (Vector(points[i + 1]) - Vector(points[i - 1])).normalized()
        up = Vector((0, 0, 1)) if abs(tang.z) < 0.9 else Vector((1, 0, 0))
        side = tang.cross(up).normalized()
        norm = side.cross(tang).normalized()
        ring = []
        for s in range(segs):
            ang = (2.0 * math.pi * s) / segs
            off = (side * math.cos(ang) + norm * math.sin(ang)) * radius
            ring.append((p.x + off.x, p.y + off.y, p.z + off.z))
        rings.append(ring)
    mb.add_loft(rings, mat=mat, smooth=True, cap_start=True, cap_end=True)


def add_sculpted_sneaker(mb, cx, h_scale, mat_white, mat_navy, mat_sole):
    """Build a crisp, modern low-top white-and-navy urban sneaker (tenis) flush at z=0.000."""
    def sc(v):
        return v * h_scale

    # Classic clean low-top sneaker silhouette (rounded heel +Y to sleek toe -Y)
    segs = 14
    # 1) Crisp flat white rubber cup-sole (Z = 0.000 to Z = 0.030)
    sole_rings = []
    for z_s, rad_mul in ((0.000, 0.98), (0.028, 1.00)):
        row = []
        for s in range(segs):
            ang = (2.0 * math.pi * s) / segs
            ca, sa = math.cos(ang), math.sin(ang)
            rx = sc(0.048 * rad_mul * (0.86 if sa < -0.35 else 1.0))
            ry = sc(0.125 * rad_mul)
            row.append((cx + rx * ca, sc(-0.048) + ry * sa, sc(z_s)))
        sole_rings.append(row)
    mb.add_loft(sole_rings, mat=mat_sole, smooth=True, cap_start=True, cap_end=True)

    # 2) Clean sculpted white leather sneaker upper (Z = 0.026 to Z = 0.098)
    upper_specs = [
        (0.026, -0.048, 0.047, 0.123),
        (0.052, -0.045, 0.046, 0.118),
        (0.072, -0.024, 0.045, 0.092),
        (0.095, -0.004, 0.043, 0.064),
        (0.106,  0.002, 0.041, 0.052),
    ]
    u_rings = []
    for zs, cy_s, rx_s, ry_s in upper_specs:
        row = []
        for s in range(segs):
            ang = (2.0 * math.pi * s) / segs
            ca, sa = math.cos(ang), math.sin(ang)
            taper = 0.86 if sa < -0.35 else 1.0
            row.append((cx + sc(rx_s * taper) * ca, sc(cy_s) + sc(ry_s) * sa, sc(zs)))
        u_rings.append(row)
    mb.add_loft(u_rings, mat=mat_white, smooth=True, cap_start=False, cap_end=True)

    # 3) Sleek navy heel tab & clean side athletic stripe flush with upper
    mb.add_box(
        (sc(0.050), sc(0.014), sc(0.038)),
        center=(cx, sc(0.046), sc(0.072)),
        rot=(-0.14, 0, 0),
        mat=mat_navy,
    )
    for sx in (-1, 1):
        mb.add_box(
            (sc(0.007), sc(0.088), sc(0.016)),
            center=(cx + sx * sc(0.044), sc(-0.032), sc(0.050)),
            rot=(0.12, 0, sx * 0.06),
            mat=mat_navy,
        )
    # Crisp navy tongue top & lace strip
    mb.add_box(
        (sc(0.038), sc(0.048), sc(0.012)),
        center=(cx, sc(-0.068), sc(0.076)),
        rot=(0.48, 0, 0),
        mat=mat_navy,
    )


def build_armature(name, h_scale=1.0, hip_w=0.10, shoulder_w=0.205):
    """Create a clean 15-bone humanoid armature scaled by `h_scale`."""
    bpy.ops.object.armature_add(enter_editmode=True, location=(0, 0, 0))
    arm = bpy.context.active_object
    arm.name = name
    arm.data.name = name
    eb = arm.data.edit_bones

    def sc(z):
        return z * h_scale

    root = eb[0]
    root.name = "Hips"
    root.head = (0, 0, sc(0.92))
    root.tail = (0, 0, sc(1.06))

    def add_bone(bname, head, tail, parent=None, connect=False):
        b = eb.new(bname)
        b.head = head
        b.tail = tail
        if parent:
            b.parent = eb[parent]
            b.use_connect = connect
        return b

    add_bone("Spine", (0, 0, sc(1.06)), (0, 0, sc(1.24)), "Hips", True)
    add_bone("Chest", (0, 0, sc(1.24)), (0, 0, sc(1.44)), "Spine", True)
    add_bone("Neck",  (0, 0, sc(1.44)), (0, 0, sc(1.54)), "Chest", True)
    add_bone("Head",  (0, 0, sc(1.54)), (0, 0, sc(1.78)), "Neck", True)

    sw = shoulder_w * h_scale
    hw = hip_w * h_scale
    for side, sx in (("L", 1.0), ("R", -1.0)):
        add_bone(f"UpperArm.{side}", (sx * sw, 0, sc(1.40)), (sx * (sw + 0.03), 0, sc(1.12)), "Chest", False)
        add_bone(f"Forearm.{side}",  (sx * (sw + 0.03), 0, sc(1.12)), (sx * (sw + 0.04), -0.02, sc(0.84)), f"UpperArm.{side}", True)
        add_bone(f"Thigh.{side}",    (sx * hw, 0, sc(0.92)), (sx * hw, 0, sc(0.50)), "Hips", False)
        add_bone(f"Shin.{side}",     (sx * hw, 0, sc(0.50)), (sx * hw, 0.01, sc(0.10)), f"Thigh.{side}", True)
        add_bone(f"Foot.{side}",     (sx * hw, 0.01, sc(0.10)), (sx * hw, -0.18 * h_scale, sc(0.03)), f"Shin.{side}", True)

    bpy.ops.object.mode_set(mode="OBJECT")
    return arm


def apply_smooth_skinning(obj, arm, h_scale, shoulder_w):
    """Assign smooth distance-blended vertex weights across all 15 armature bones."""
    bones = arm.data.bones
    vgroups = {b.name: obj.vertex_groups.new(name=b.name) for b in bones}

    def add_w(vidx, weights):
        total = sum(weights.values())
        if total <= 0:
            return
        for bname, w in weights.items():
            if w > 0.001:
                vgroups[bname].add([vidx], w / total, "REPLACE")

    def blend(val, a, b):
        if val <= a:
            return 0.0
        if val >= b:
            return 1.0
        return (val - a) / (b - a)

    sw = shoulder_w * h_scale
    arm_x_thresh = sw - 0.042

    for v in obj.data.vertices:
        x, y, z = v.co.x, v.co.y, v.co.z
        zn = z / h_scale

        # Arms & Hands region (including wristwatch on Left forearm)
        if 0.70 < zn < 1.46 and abs(x) > arm_x_thresh:
            side = "L" if x > 0 else "R"
            if zn > 1.35:
                t = blend(abs(x), arm_x_thresh, sw + 0.016)
                add_w(v.index, {"Chest": 1.0 - t, f"UpperArm.{side}": t})
            elif zn > 1.06:
                t = blend(zn, 1.06, 1.18)
                add_w(v.index, {f"Forearm.{side}": 1.0 - t, f"UpperArm.{side}": t})
            else:
                add_w(v.index, {f"Forearm.{side}": 1.0})
            continue

        # Head & Neck
        if zn >= 1.515:
            t = blend(zn, 1.515, 1.565)
            add_w(v.index, {"Neck": 1.0 - t, "Head": t})
        elif zn >= 1.435:
            t = blend(zn, 1.435, 1.485)
            add_w(v.index, {"Chest": 1.0 - t, "Neck": t})
        # Chest -> Spine -> Hips smooth transition
        elif zn >= 1.20:
            t = blend(zn, 1.20, 1.29)
            add_w(v.index, {"Spine": 1.0 - t, "Chest": t})
        elif zn >= 1.00:
            t = blend(zn, 1.00, 1.10)
            add_w(v.index, {"Hips": 1.0 - t, "Spine": t})
        elif zn >= 0.89:
            side = "L" if x >= 0 else "R"
            t = blend(zn, 0.89, 0.96)
            add_w(v.index, {f"Thigh.{side}": 1.0 - t, "Hips": t})
        # Legs (Thigh -> Shin -> Foot)
        else:
            side = "L" if x >= 0 else "R"
            if zn >= 0.45:
                t = blend(zn, 0.45, 0.55)
                add_w(v.index, {f"Shin.{side}": 1.0 - t, f"Thigh.{side}": t})
            elif zn >= 0.088:
                t = blend(zn, 0.088, 0.145)
                add_w(v.index, {f"Foot.{side}": 1.0 - t, f"Shin.{side}": t})
            else:
                add_w(v.index, {f"Foot.{side}": 1.0})

    mod = obj.modifiers.new("Armature", "ARMATURE")
    mod.object = arm
    obj.parent = arm


# ---------------------------------------------------------------------------
# HERO PLAYER CHARACTER: Modern Young Dominican Man (player_dr.glb, ~1.78m)
# ---------------------------------------------------------------------------
def build_dominican_hero_mesh(name, arm, h_scale=1.0, hip_w=0.095, shoulder_w=0.198):
    """
    Sculpted modern young Dominican man from Santo Domingo (~3,600 tris):
    - Warm trigueño/canela Dominican skin tone with sculpted face, brows, dark eyes,
      nose bridge, ears, natural lips, and sleek continuous trimmed beard (barbita recortada).
    - Authentic Dominican fade haircut (cerquillo / degrade) with textured curly crown.
    - Crisp white/cream short-sleeve Dominican Guayabera linen shirt with subtle vertical pleats
      (alforzas), 4 tailored patch pockets, open camp collar, tiny buttons, and continuous gold neck chain.
    - Well-fitted dark navy/indigo jeans with brown leather belt + silver buckle.
    - Metallic wristwatch on left wrist & sleek white-and-navy urban sneakers (tenis).
    """
    skin = make_pbr_mat("SkinTrigueno", (0.52, 0.32, 0.20), roughness=0.62)
    skin_lip = make_pbr_mat("LipTone", (0.40, 0.21, 0.15), roughness=0.52)
    hair_curl = make_pbr_mat("HairCurly", (0.04, 0.035, 0.032), roughness=0.88)
    hair_fade = make_pbr_mat("HairFade", (0.14, 0.10, 0.072), roughness=0.84)
    beard_mat = make_pbr_mat("BeardTrim", (0.055, 0.042, 0.035), roughness=0.86)
    eye_white = make_pbr_mat("EyeSclera", (0.92, 0.91, 0.88), roughness=0.22)
    eye_iris = make_pbr_mat("EyeIris", (0.07, 0.04, 0.025), roughness=0.12, coat=0.8)

    guayabera = make_pbr_mat("GuayaberaLinen", (0.94, 0.92, 0.87), roughness=0.76)
    guayabera_pleat = make_pbr_mat("GuayaberaPleat", (0.85, 0.82, 0.75), roughness=0.78)
    button_mat = make_pbr_mat("ShirtButton", (0.76, 0.72, 0.62), roughness=0.36)
    gold = make_pbr_mat("GoldChain", (0.90, 0.72, 0.25), roughness=0.20, metallic=0.92)
    jeans = make_pbr_mat("IndigoJeans", (0.10, 0.15, 0.26), roughness=0.82)
    belt_leather = make_pbr_mat("LeatherBelt", (0.15, 0.088, 0.052), roughness=0.46)
    silver = make_pbr_mat("SteelBuckle", (0.78, 0.80, 0.84), roughness=0.22, metallic=0.90)
    watch_face = make_pbr_mat("WatchDial", (0.07, 0.14, 0.24), roughness=0.14, coat=0.7)
    sneaker_white = make_pbr_mat("SneakerWhite", (0.95, 0.95, 0.94), roughness=0.46)
    sneaker_navy = make_pbr_mat("SneakerNavy", (0.09, 0.17, 0.34), roughness=0.50)
    sneaker_sole = make_pbr_mat("SneakerSole", (0.90, 0.90, 0.88), roughness=0.72)

    mb = MeshBuilder(name)

    def sc(v):
        return v * h_scale

    sw = shoulder_w * h_scale
    hw = hip_w * h_scale

    # === 1. LOWER BODY: SLIM-FITTED INDIGO JEANS + LEATHER BELT & BUCKLE ===
    add_elliptical_limb(
        mb,
        [
            (0, 0.002, sc(0.855), sc(0.146), sc(0.092)),
            (0, 0.001, sc(0.925), sc(0.162), sc(0.105)),
            (0, 0.000, sc(0.988), sc(0.157), sc(0.104)),
            (0, 0.000, sc(1.040), sc(0.152), sc(0.102)),
        ],
        segs=16,
        mat=jeans,
    )
    # Visible brown leather belt + brushed silver buckle at waist (clean modern fit)
    add_elliptical_limb(
        mb,
        [
            (0, 0.000, sc(0.992), sc(0.160), sc(0.107)),
            (0, 0.000, sc(1.030), sc(0.158), sc(0.106)),
        ],
        segs=16,
        mat=belt_leather,
    )
    mb.add_box((sc(0.044), sc(0.012), sc(0.038)), center=(0, sc(-0.108), sc(1.012)), mat=silver)

    # === 2. TORSO: CRISP DOMINICAN WHITE/CREAM GUAYABERA LINEN SHIRT ===
    # Tailored semi-fitted guayabera resting cleanly at belt line with natural athletic V-taper
    add_elliptical_limb(
        mb,
        [
            (0,  0.000, sc(1.026), sc(0.156), sc(0.105)),  # tailored waist hem at belt
            (0, -0.002, sc(1.120), sc(0.164), sc(0.110)),  # mid-torso
            (0, -0.008, sc(1.250), sc(0.186), sc(0.118)),  # lower chest
            (0, -0.010, sc(1.345), sc(0.196), sc(0.116)),  # broad athletic chest
            (0, -0.002, sc(1.415), sc(0.172), sc(0.098)),  # natural sloped shoulders
            (0,  0.002, sc(1.458), sc(0.084), sc(0.074)),  # collar base
        ],
        segs=16,
        mat=guayabera,
    )

    # Flush V-neck upper chest skin triangle cleanly nested inside open camp collar (zero clipping!)
    idx_skin = mb.mat_idx(skin)
    v_top_l = mb.bm.verts.new(( sc(0.050), sc(-0.080), sc(1.456)))
    v_top_r = mb.bm.verts.new((-sc(0.050), sc(-0.080), sc(1.456)))
    v_mid_l = mb.bm.verts.new(( sc(0.032), sc(-0.116), sc(1.398)))
    v_mid_r = mb.bm.verts.new((-sc(0.032), sc(-0.116), sc(1.398)))
    v_tip   = mb.bm.verts.new(( 0.0,       sc(-0.125), sc(1.346)))
    for poly in ((v_top_l, v_top_r, v_mid_r, v_mid_l), (v_mid_l, v_mid_r, v_tip)):
        f = mb.bm.faces.new(poly)
        f.material_index = idx_skin
        f.smooth = True

    # Open Dominican camp collar (back collar band + flat tailored lapels lying cleanly on chest)
    add_elliptical_limb(
        mb,
        [
            (0, sc(0.008), sc(1.448), sc(0.080), sc(0.074)),
            (0, sc(0.012), sc(1.486), sc(0.072), sc(0.068)),
        ],
        segs=12,
        mat=guayabera,
    )
    for sx in (-1, 1):
        mb.add_box(
            (sc(0.048), sc(0.007), sc(0.082)),
            center=(sx * sc(0.048), sc(-0.108), sc(1.402)),
            rot=(0.30, sx * -0.14, sx * -0.32),
            mat=guayabera,
        )

    # Sleek continuous gold neck chain resting cleanly just proud of the open V-neck skin!
    chain_pts = []
    for i in range(11):
        t = -1.0 + 2.0 * (i / 10.0)
        ang = t * 0.92
        cx_c = sc(0.044) * math.sin(ang)
        cy_c = sc(-0.070) - sc(0.054) * math.cos(ang)
        cz_c = sc(1.450) - sc(0.066) * (1.0 - t * t)
        chain_pts.append((cx_c, cy_c, cz_c))
    add_tube_arc(mb, chain_pts, radius=sc(0.0026), segs=6, mat=gold)

    # Slim center button placket & 4 crisp small shirt buttons
    mb.add_box((sc(0.020), sc(0.005), sc(0.315)), center=(0, sc(-0.118), sc(1.185)), mat=guayabera_pleat)
    for bz in (1.08, 1.16, 1.24, 1.32):
        mb.add_frustum(
            sc(0.0045), sc(0.0045), sc(0.003), segments=6,
            center=(0, sc(-0.122), sc(bz)),
            rot=(math.pi / 2, 0, 0),
            mat=button_mat,
        )

    # Refined Dominican Guayabera vertical alforzas (slim pleated panels, flush against fabric!)
    for sx in (-1, 1):
        for ox in (0.052, 0.068):
            mb.add_box(
                (sc(0.006), sc(0.005), sc(0.355)),
                center=(sx * sc(ox), sc(-0.114), sc(1.205)),
                rot=(0.06, 0, sx * -0.18),
                mat=guayabera_pleat,
            )
        # 2 Tailored upper chest guayabera patch pockets + 2 subtle lower hem pockets
        mb.add_box(
            (sc(0.058), sc(0.006), sc(0.066)),
            center=(sx * sc(0.066), sc(-0.118), sc(1.272)),
            rot=(0.02, 0, sx * -0.22),
            mat=guayabera,
        )
        mb.add_box(
            (sc(0.060), sc(0.007), sc(0.013)),
            center=(sx * sc(0.066), sc(-0.119), sc(1.304)),
            rot=(0.02, 0, sx * -0.22),
            mat=guayabera_pleat,
        )
        mb.add_box(
            (sc(0.062), sc(0.006), sc(0.064)),
            center=(sx * sc(0.064), sc(-0.109), sc(1.078)),
            rot=(-0.03, 0, sx * -0.22),
            mat=guayabera,
        )
        mb.add_box(
            (sc(0.064), sc(0.007), sc(0.013)),
            center=(sx * sc(0.064), sc(-0.110), sc(1.109)),
            rot=(-0.03, 0, sx * -0.22),
            mat=guayabera_pleat,
        )

    # === 3. NECK, SCULPTED DOMINICAN FACE, SLEEK BEARD & FADE HAIRCUT ===
    add_elliptical_limb(
        mb,
        [
            (0,  0.002, sc(1.44), sc(0.060), sc(0.058)),
            (0,  0.000, sc(1.50), sc(0.054), sc(0.054)),
            (0, -0.004, sc(1.56), sc(0.052), sc(0.053)),
        ],
        segs=12,
        mat=skin,
    )
    add_contoured_head(mb, h_scale, skin, segs=16)

    # Sculpted nose bridge & rounded tip
    add_elliptical_limb(
        mb,
        [
            (0, sc(-0.105), sc(1.622), sc(0.014), sc(0.013)),
            (0, sc(-0.102), sc(1.644), sc(0.009), sc(0.010)),
            (0, sc(-0.096), sc(1.665), sc(0.008), sc(0.007)),
        ],
        segs=8,
        mat=skin,
    )
    # Sculpted ears
    for sx in (-1, 1):
        mb.add_sphere(
            sc(0.020),
            center=(sx * sc(0.092), sc(0.002), sc(1.642)),
            scale=(0.45, 0.78, 1.30),
            u_seg=8,
            v_seg=6,
            mat=skin,
        )

    # Relaxed confident eyes with smooth rounded upper eyelid + sculpted eyebrows
    for sx in (-1, 1):
        ex = sx * sc(0.035)
        mb.add_sphere(sc(0.0115), center=(ex, sc(-0.094), sc(1.655)), scale=(1.12, 0.58, 0.62), u_seg=8, v_seg=6, mat=eye_white)
        mb.add_sphere(sc(0.0070), center=(ex, sc(-0.100), sc(1.655)), scale=(0.95, 0.48, 0.90), u_seg=8, v_seg=6, mat=eye_iris)
        # Smooth organic upper eyelid crest
        mb.add_sphere(sc(0.0125), center=(ex, sc(-0.096), sc(1.660)), scale=(1.16, 0.54, 0.36), u_seg=8, v_seg=5, mat=skin)
        # Slim sculpted eyebrow arch
        mb.add_sphere(sc(0.0155), center=(ex, sc(-0.099), sc(1.674)), scale=(1.12, 0.36, 0.24), u_seg=8, v_seg=5, mat=beard_mat)

    # Warm sculpted lips
    mb.add_sphere(sc(0.022), center=(0, sc(-0.094), sc(1.593)), scale=(1.22, 0.45, 0.34), u_seg=8, v_seg=5, mat=skin_lip)
    mb.add_sphere(sc(0.020), center=(0, sc(-0.094), sc(1.585)), scale=(1.12, 0.42, 0.32), u_seg=8, v_seg=5, mat=skin_lip)

    # Sleek continuous trimmed Dominican beard + fade haircut (zero balls!)
    add_fitted_beard_shell(mb, h_scale, beard_mat)
    add_dominican_fade_hair(mb, h_scale, hair_fade, hair_curl)

    # === 4. ARMS, SCULPTED HANDS & LEFT WRISTWATCH ===
    for side, sx in (("L", 1.0), ("R", -1.0)):
        # Natural rounded sleeve shoulder flowing organically out of chest slope (zero flat cap!)
        add_elliptical_limb(
            mb,
            [
                (sx * (sw - sc(0.042)), 0.00, sc(1.410), sc(0.036), sc(0.044)),
                (sx * (sw - sc(0.016)), 0.00, sc(1.392), sc(0.056), sc(0.062)),
                (sx * (sw + sc(0.004)), 0.00, sc(1.352), sc(0.063), sc(0.065)),
                (sx * (sw + sc(0.016)), 0.00, sc(1.290), sc(0.059), sc(0.059)),
                (sx * (sw + sc(0.024)), 0.00, sc(1.225), sc(0.056), sc(0.056)),
            ],
            segs=12,
            mat=guayabera,
        )
        # Subtle sleeve hem cuff
        add_elliptical_limb(
            mb,
            [
                (sx * (sw + sc(0.024)), 0.00, sc(1.222), sc(0.059), sc(0.059)),
                (sx * (sw + sc(0.024)), 0.00, sc(1.236), sc(0.059), sc(0.059)),
            ],
            segs=12,
            mat=guayabera_pleat,
        )
        # Sculpted biceps -> elbow -> forearm -> wrist (skin)
        add_elliptical_limb(
            mb,
            [
                (sx * (sw + sc(0.024)),  0.000, sc(1.235), sc(0.045), sc(0.045)),
                (sx * (sw + sc(0.030)),  0.000, sc(1.130), sc(0.042), sc(0.043)),
                (sx * (sw + sc(0.035)), -0.006, sc(1.035), sc(0.042), sc(0.042)),
                (sx * (sw + sc(0.038)), -0.014, sc(0.935), sc(0.034), sc(0.032)),
                (sx * (sw + sc(0.040)), -0.020, sc(0.845), sc(0.027), sc(0.024)),
            ],
            segs=12,
            mat=skin,
        )
        # Sculpted hand (palm + fingers + thumb)
        hx = sx * (sw + sc(0.041))
        mb.add_sphere(sc(0.034), center=(hx, sc(-0.022), sc(0.806)), scale=(0.60, 0.94, 1.24), u_seg=8, v_seg=6, mat=skin)
        mb.add_sphere(sc(0.028), center=(hx - sx * sc(0.004), sc(-0.028), sc(0.764)), scale=(0.54, 0.82, 1.28), u_seg=8, v_seg=5, mat=skin)
        mb.add_sphere(sc(0.014), center=(hx - sx * sc(0.014), sc(-0.046), sc(0.802)), scale=(0.72, 1.10, 1.40), u_seg=6, v_seg=4, mat=skin)

        # Sleek Metallic Wristwatch on Left Wrist!
        if side == "L":
            wx = sx * (sw + sc(0.039))
            add_elliptical_limb(
                mb,
                [
                    (wx, sc(-0.018), sc(0.862), sc(0.031), sc(0.029)),
                    (wx, sc(-0.018), sc(0.884), sc(0.031), sc(0.029)),
                ],
                segs=10,
                mat=silver,
            )
            mb.add_frustum(
                sc(0.016), sc(0.016), sc(0.009), segments=10,
                center=(wx + sc(0.027), sc(-0.020), sc(0.873)),
                rot=(0, math.pi / 2, 0),
                mat=silver,
            )
            mb.add_frustum(
                sc(0.0125), sc(0.0125), sc(0.011), segments=10,
                center=(wx + sc(0.028), sc(-0.020), sc(0.873)),
                rot=(0, math.pi / 2, 0),
                mat=watch_face,
            )

        # === 5. LEGS (SLIM-FITTED DARK INDIGO JEANS + SLEEK WHITE & NAVY TENIS) ===
        add_elliptical_limb(
            mb,
            [
                (sx * (hw - sc(0.014)), 0.001, sc(0.935), sc(0.078), sc(0.088)),
                (sx * (hw - sc(0.008)), 0.001, sc(0.840), sc(0.075), sc(0.082)),
                (sx * hw,               0.000, sc(0.70), sc(0.069), sc(0.073)),
                (sx * hw,               0.002, sc(0.52), sc(0.058), sc(0.061)),
                (sx * hw,               0.010, sc(0.34), sc(0.055), sc(0.059)),
                (sx * hw,               0.008, sc(0.18), sc(0.047), sc(0.050)),
                (sx * hw,               0.005, sc(0.104), sc(0.045), sc(0.048)),
            ],
            segs=12,
            mat=jeans,
        )
        add_sculpted_sneaker(mb, sx * hw, h_scale, sneaker_white, sneaker_navy, sneaker_sole)

    obj = mb.build_object(uv_scale=1.4)
    apply_smooth_skinning(obj, arm, h_scale, shoulder_w)
    return obj


# ---------------------------------------------------------------------------
# PEDESTRIAN CHARACTERS (ped_casual_1.glb & ped_casual_2.glb)
# ---------------------------------------------------------------------------
def build_pedestrian_mesh(
    name,
    arm,
    h_scale=1.0,
    hip_w=0.10,
    shoulder_w=0.20,
    torso_rx=0.18,
    waist_rx=0.145,
    pelvis_rx=0.165,
    mats=None,
    style="guayabera",
):
    """Build a crisp, lightweight smooth-skinned pedestrian mesh (~1,500 tris)."""
    mb = MeshBuilder(name)
    vert_region = {}

    def record_part(region, fn):
        before = set(mb.bm.verts)
        fn()
        after = set(mb.bm.verts)
        for v in (after - before):
            vert_region[v] = region

    def sc(z):
        return z * h_scale

    sw = shoulder_w * h_scale
    hw = hip_w * h_scale

    # Pelvis / Pants
    def build_pelvis():
        add_elliptical_limb(
            mb,
            [
                (0, 0.00, sc(0.86), pelvis_rx * h_scale * 0.94, 0.105 * h_scale),
                (0, 0.00, sc(0.95), pelvis_rx * h_scale,        0.115 * h_scale),
                (0, 0.00, sc(1.03), waist_rx * h_scale * 1.03,  0.105 * h_scale),
            ],
            segs=12,
            mat=mats["pants"],
        )
        add_elliptical_limb(
            mb,
            [
                (0, 0.00, sc(1.01), waist_rx * h_scale * 1.05, 0.108 * h_scale),
                (0, 0.00, sc(1.05), waist_rx * h_scale * 1.05, 0.108 * h_scale),
            ],
            segs=12,
            mat=mats["belt"],
        )
        if style == "casual_female":
            mb.add_box_z0((0.07, 0.16, 0.20), (-0.19 * h_scale, 0.03), sc(0.84), mat=mats["belt"])

    record_part("pelvis", build_pelvis)

    # Shirt torso
    def build_torso():
        add_elliptical_limb(
            mb,
            [
                (0, 0.00, sc(1.04), waist_rx * h_scale * 1.02,    0.106 * h_scale),
                (0, 0.00, sc(1.16), (waist_rx + 0.018) * h_scale, 0.112 * h_scale),
                (0, -0.01, sc(1.30), torso_rx * h_scale,          0.122 * h_scale),
                (0, 0.00, sc(1.42), (torso_rx + 0.015) * h_scale, 0.105 * h_scale),
                (0, 0.00, sc(1.46), 0.075 * h_scale,              0.070 * h_scale),
            ],
            segs=12,
            mat=mats["shirt"],
        )
        add_elliptical_limb(
            mb,
            [
                (0, 0.00, sc(1.44), 0.078 * h_scale, 0.074 * h_scale),
                (0, 0.00, sc(1.49), 0.068 * h_scale, 0.065 * h_scale),
            ],
            segs=10,
            mat=mats["shirt_accent"],
        )
        if style == "guayabera":
            for sx in (-1, 1):
                mb.add_box_z0((0.032 * h_scale, 0.018, 0.34 * h_scale), (sx * 0.075 * h_scale, -0.118 * h_scale), sc(1.07), mat=mats["shirt_accent"])

    record_part("torso", build_torso)

    # Neck & Head
    def build_head():
        add_elliptical_limb(
            mb,
            [
                (0, 0.00, sc(1.45), 0.056 * h_scale, 0.056 * h_scale),
                (0, 0.00, sc(1.55), 0.052 * h_scale, 0.054 * h_scale),
            ],
            segs=10,
            mat=mats["skin"],
        )
        mb.add_sphere(0.108 * h_scale, center=(0, -0.006 * h_scale, sc(1.655)), scale=(0.92, 1.04, 1.14), u_seg=14, v_seg=10, mat=mats["skin"])
        mb.add_box((0.024 * h_scale, 0.036 * h_scale, 0.038 * h_scale), center=(0, -0.112 * h_scale, sc(1.648)), mat=mats["skin"])
        for sx in (-1, 1):
            mb.add_sphere(0.022 * h_scale, center=(sx * 0.100 * h_scale, 0.0, sc(1.655)), scale=(0.55, 0.85, 1.2), u_seg=6, v_seg=5, mat=mats["skin"])
        if style == "casual_female":
            mb.add_sphere(0.116 * h_scale, center=(0, 0.015 * h_scale, sc(1.685)), scale=(0.98, 1.08, 1.05), u_seg=12, v_seg=8, mat=mats["hair"])
            mb.add_sphere(0.072 * h_scale, center=(0, 0.115 * h_scale, sc(1.61)), scale=(0.95, 0.95, 1.35), u_seg=10, v_seg=7, mat=mats["hair"])
        else:
            mb.add_sphere(0.111 * h_scale, center=(0, 0.008 * h_scale, sc(1.695)), scale=(0.94, 1.04, 0.88), u_seg=12, v_seg=8, mat=mats["hair"])

    record_part("head", build_head)

    for side, sx in (("L", 1.0), ("R", -1.0)):
        def build_arm(sx=sx):
            mb.add_sphere(
                sc(0.056),
                center=(sx * (sw - sc(0.014)), -0.002 * h_scale, sc(1.375)),
                scale=(1.0, 0.96, 1.0),
                u_seg=10,
                v_seg=8,
                mat=mats["shirt"],
                smooth=True,
            )
            add_elliptical_limb(
                mb,
                [
                    (sx * (sw - sc(0.006)), -0.002 * h_scale, sc(1.375), 0.056 * h_scale, 0.056 * h_scale),
                    (sx * (sw + sc(0.022)), -0.003 * h_scale, sc(1.285), 0.052 * h_scale, 0.052 * h_scale),
                    (sx * (sw + sc(0.036)), -0.004 * h_scale, sc(1.205), 0.049 * h_scale, 0.049 * h_scale),
                ],
                segs=10,
                mat=mats["shirt"],
            )
            add_elliptical_limb(
                mb,
                [
                    (sx * (sw + sc(0.034)), -0.004 * h_scale, sc(1.220), 0.042 * h_scale, 0.042 * h_scale),
                    (sx * (sw + sc(0.055)), -0.005 * h_scale, sc(1.125), 0.041 * h_scale, 0.041 * h_scale),
                    (sx * (sw + sc(0.075)), -0.016 * h_scale, sc(0.995), 0.036 * h_scale, 0.036 * h_scale),
                    (sx * (sw + sc(0.095)), -0.030 * h_scale, sc(0.855), 0.027 * h_scale, 0.025 * h_scale),
                ],
                segs=10,
                mat=mats["skin"],
            )
            mb.add_sphere(0.036 * h_scale, center=(sx * (sw + sc(0.097)), -0.032 * h_scale, sc(0.805)), scale=(0.68, 0.95, 1.42), u_seg=8, v_seg=6, mat=mats["skin"])

        record_part(f"arm_{side}", build_arm)

        def build_leg(sx=sx):
            add_elliptical_limb(
                mb,
                [
                    (sx * hw, 0.00, sc(0.90), 0.076 * h_scale, 0.080 * h_scale),
                    (sx * hw, 0.00, sc(0.70), 0.068 * h_scale, 0.072 * h_scale),
                    (sx * hw, 0.00, sc(0.50), 0.056 * h_scale, 0.058 * h_scale),
                    (sx * hw, 0.01, sc(0.30), 0.052 * h_scale, 0.055 * h_scale),
                    (sx * hw, 0.01, sc(0.11), 0.044 * h_scale, 0.046 * h_scale),
                ],
                segs=10,
                mat=mats["pants"],
            )
            mb.add_box_z0((0.095 * h_scale, 0.245 * h_scale, 0.032 * h_scale), (sx * hw, -0.048 * h_scale), 0.0, mat=mats["sole"])
            mb.add_box_z0((0.090 * h_scale, 0.225 * h_scale, 0.068 * h_scale), (sx * hw, -0.042 * h_scale), 0.032 * h_scale, mat=mats["shoe"])

        record_part(f"leg_{side}", build_leg)

    mb.bm.verts.ensure_lookup_table()
    mb.bm.verts.index_update()
    region_by_idx = {v.index: vert_region.get(v, "torso") for v in mb.bm.verts}

    obj = mb.build_object(uv_scale=1.2)
    from build_player_dr import apply_region_skinning
    apply_region_skinning(obj, arm, region_by_idx, h_scale, shoulder_w)
    return obj


# ---------------------------------------------------------------------------
# ANIMATIONS (Idle, Walk, Run — Blender 5.2 NLA-backed multi-clip export)
# ---------------------------------------------------------------------------
def create_animation(arm, clip_name, period_frames, key_fn, samples=12):
    """Create a looping Blender 5.2 layered action + push to an NLA track."""
    if arm.animation_data is None:
        arm.animation_data_create()

    act = bpy.data.actions.new(name=clip_name)
    act.use_fake_user = True
    arm.animation_data.action = act
    if hasattr(arm.animation_data, "action_slot"):
        arm.animation_data.action_slot = None

    bpy.context.view_layer.objects.active = arm
    bpy.ops.object.mode_set(mode="POSE")
    pb = arm.pose.bones

    for b in pb:
        b.rotation_mode = "XYZ"
        b.rotation_euler = (0.0, 0.0, 0.0)
        b.location = (0.0, 0.0, 0.0)

    for i in range(samples + 1):
        frame = 1.0 + (period_frames * i) / samples
        phase = (2.0 * math.pi * i) / samples
        key_fn(pb, phase, frame)

    bpy.ops.object.mode_set(mode="OBJECT")

    track = arm.animation_data.nla_tracks.new()
    track.name = clip_name
    strip = track.strips.new(clip_name, 1, act)
    strip.name = clip_name
    arm.animation_data.action = None
    return act


def anim_idle(pb, t, f):
    """Gentle natural breathing & relaxed confident Dominican stance."""
    breath = math.sin(t)
    sway = math.sin(t * 0.5)
    pb["Hips"].location = (0.0, 0.0, 0.007 * breath)
    pb["Hips"].keyframe_insert("location", frame=f)
    pb["Spine"].rotation_euler = (0.022 * breath, 0.012 * sway, 0.0)
    pb["Spine"].keyframe_insert("rotation_euler", frame=f)
    pb["Chest"].rotation_euler = (0.025 * breath, 0.0, 0.015 * breath)
    pb["Chest"].keyframe_insert("rotation_euler", frame=f)
    pb["Head"].rotation_euler = (-0.018 * breath, 0.0, 0.035 * math.sin(t))
    pb["Head"].keyframe_insert("rotation_euler", frame=f)
    for side, sx in (("L", 1.0), ("R", -1.0)):
        pb[f"UpperArm.{side}"].rotation_euler = (0.03 + 0.02 * breath, 0.0, sx * (-0.055 - 0.012 * breath))
        pb[f"UpperArm.{side}"].keyframe_insert("rotation_euler", frame=f)
        # Forward slight elbow relaxation (-X)
        pb[f"Forearm.{side}"].rotation_euler = (-0.12 - 0.02 * breath, 0.0, 0.0)
        pb[f"Forearm.{side}"].keyframe_insert("rotation_euler", frame=f)


def anim_walk(pb, t, f):
    """Natural human walk cycle with counter-swinging arms, backward knee bend, and forward elbow bend."""
    s = math.sin(t)
    c = math.cos(t)
    bob = abs(math.sin(t)) * 0.030 - 0.015

    pb["Hips"].location = (0.0, 0.0, bob)
    pb["Hips"].keyframe_insert("location", frame=f)
    pb["Hips"].rotation_euler = (0.03, 0.0, -0.055 * s)
    pb["Hips"].keyframe_insert("rotation_euler", frame=f)
    pb["Chest"].rotation_euler = (0.035, 0.0, 0.085 * s)
    pb["Chest"].keyframe_insert("rotation_euler", frame=f)
    pb["Head"].rotation_euler = (-0.035, 0.0, -0.028 * s)
    pb["Head"].keyframe_insert("rotation_euler", frame=f)

    # Downward limb bones: -X swings FORWARD (-Y), +X swings BACKWARD (+Y)
    pb["Thigh.L"].rotation_euler = (-0.46 * s, 0.0, 0.0)
    pb["Thigh.R"].rotation_euler = ( 0.46 * s, 0.0, 0.0)
    pb["Shin.L"].rotation_euler = (0.60 * max(0.0,  c), 0.0, 0.0)
    pb["Shin.R"].rotation_euler = (0.60 * max(0.0, -c), 0.0, 0.0)
    pb["Foot.L"].rotation_euler = (-0.18 * s, 0.0, 0.0)
    pb["Foot.R"].rotation_euler = ( 0.18 * s, 0.0, 0.0)

    pb["UpperArm.L"].rotation_euler = ( 0.38 * s, 0.0, -0.05)
    pb["UpperArm.R"].rotation_euler = (-0.38 * s, 0.0,  0.05)
    pb["Forearm.L"].rotation_euler = (-0.22 - 0.18 * max(0.0, -s), 0.0, 0.0)
    pb["Forearm.R"].rotation_euler = (-0.22 - 0.18 * max(0.0,  s), 0.0, 0.0)

    for bname in ("Thigh.L", "Thigh.R", "Shin.L", "Shin.R", "Foot.L", "Foot.R",
                  "UpperArm.L", "UpperArm.R", "Forearm.L", "Forearm.R"):
        pb[bname].keyframe_insert("rotation_euler", frame=f)


def anim_run(pb, t, f):
    """Energetic athletic run cycle with forward lean, bent elbows, and high stride."""
    s = math.sin(t)
    c = math.cos(t)
    bob = abs(math.sin(t)) * 0.064 - 0.028

    pb["Hips"].location = (0.0, 0.0, bob)
    pb["Hips"].keyframe_insert("location", frame=f)
    pb["Hips"].rotation_euler = (0.10, 0.0, -0.10 * s)
    pb["Hips"].keyframe_insert("rotation_euler", frame=f)
    pb["Spine"].rotation_euler = (0.10, 0.0, 0.0)
    pb["Spine"].keyframe_insert("rotation_euler", frame=f)
    pb["Chest"].rotation_euler = (0.08, 0.0, 0.14 * s)
    pb["Chest"].keyframe_insert("rotation_euler", frame=f)
    pb["Head"].rotation_euler = (-0.22, 0.0, -0.04 * s)
    pb["Head"].keyframe_insert("rotation_euler", frame=f)

    pb["Thigh.L"].rotation_euler = (-0.80 * s - 0.10, 0.0, 0.0)
    pb["Thigh.R"].rotation_euler = ( 0.80 * s - 0.10, 0.0, 0.0)
    pb["Shin.L"].rotation_euler = (1.10 * max(0.0,  c) + 0.16, 0.0, 0.0)
    pb["Shin.R"].rotation_euler = (1.10 * max(0.0, -c) + 0.16, 0.0, 0.0)
    pb["Foot.L"].rotation_euler = (-0.24 * s, 0.0, 0.0)
    pb["Foot.R"].rotation_euler = ( 0.24 * s, 0.0, 0.0)

    pb["UpperArm.L"].rotation_euler = ( 0.70 * s + 0.08, 0.0, -0.08)
    pb["UpperArm.R"].rotation_euler = (-0.70 * s + 0.08, 0.0,  0.08)
    pb["Forearm.L"].rotation_euler = (-0.98 - 0.24 * max(0.0, -s), 0.0, 0.0)
    pb["Forearm.R"].rotation_euler = (-0.98 - 0.24 * max(0.0,  s), 0.0, 0.0)

    for bname in ("Thigh.L", "Thigh.R", "Shin.L", "Shin.R", "Foot.L", "Foot.R",
                  "UpperArm.L", "UpperArm.R", "Forearm.L", "Forearm.R"):
        pb[bname].keyframe_insert("rotation_euler", frame=f)


def build_player_dr():
    from build_player_dr import build_player_dr as build_hero_dr
    build_hero_dr(render_preview=False)


def build_pedestrian(out_name, arm_name, h_scale, hip_w, shoulder_w, torso_rx, waist_rx, pelvis_rx, palette, style):
    from build_player_dr import anim_idle as dr_idle, anim_walk as dr_walk, build_clean_armature, create_animation as dr_create_anim

    reset_scene(fps=24)
    mats = {
        "skin": make_pbr_mat("Skin", palette["skin"], roughness=0.68),
        "hair": make_pbr_mat("Hair", palette["hair"], roughness=0.82),
        "shirt": make_pbr_mat("Shirt", palette["shirt"], roughness=0.78),
        "shirt_accent": make_pbr_mat("ShirtAccent", palette["shirt_accent"], roughness=0.75),
        "pants": make_pbr_mat("Pants", palette["pants"], roughness=0.84),
        "belt": make_pbr_mat("Belt", palette["belt"], roughness=0.52),
        "shoe": make_pbr_mat("Shoe", palette["shoe"], roughness=0.55),
        "sole": make_pbr_mat("ShoeSole", (0.92, 0.92, 0.90), roughness=0.72),
    }

    arm = build_clean_armature(arm_name, h_scale=h_scale, hip_w=hip_w, shoulder_w=shoulder_w)
    build_pedestrian_mesh(
        f"{arm_name}_Mesh",
        arm,
        h_scale=h_scale,
        hip_w=hip_w,
        shoulder_w=shoulder_w,
        torso_rx=torso_rx,
        waist_rx=waist_rx,
        pelvis_rx=pelvis_rx,
        mats=mats,
        style=style,
    )

    dr_create_anim(arm, "Idle", 48, dr_idle, samples=24)
    dr_create_anim(arm, "Walk", 24, dr_walk, samples=24)

    export_glb(
        os.path.join(OUT_DIR, out_name),
        export_animations=True,
        export_skins=True,
        anim_mode="NLA_TRACKS",
    )


def build_all():
    build_player_dr()

    build_pedestrian(
        out_name="ped_casual_1.glb",
        arm_name="PedCasual1",
        h_scale=0.944,
        hip_w=0.098,
        shoulder_w=0.182,
        torso_rx=0.162,
        waist_rx=0.128,
        pelvis_rx=0.168,
        palette={
            "skin": (0.64, 0.44, 0.30),
            "hair": (0.08, 0.05, 0.04),
            "shirt": (0.82, 0.32, 0.22),
            "shirt_accent": (0.92, 0.78, 0.62),
            "pants": (0.16, 0.24, 0.38),
            "belt": (0.34, 0.20, 0.12),
            "shoe": (0.86, 0.84, 0.80),
        },
        style="casual_female",
    )

    build_pedestrian(
        out_name="ped_casual_2.glb",
        arm_name="PedCasual2",
        h_scale=0.988,
        hip_w=0.102,
        shoulder_w=0.202,
        torso_rx=0.182,
        waist_rx=0.152,
        pelvis_rx=0.166,
        palette={
            "skin": (0.42, 0.26, 0.17),
            "hair": (0.06, 0.05, 0.04),
            "shirt": (0.93, 0.91, 0.84),
            "shirt_accent": (0.84, 0.80, 0.70),
            "pants": (0.62, 0.54, 0.41),
            "belt": (0.24, 0.15, 0.09),
            "shoe": (0.28, 0.17, 0.10),
        },
        style="guayabera",
    )


if __name__ == "__main__":
    build_all()
