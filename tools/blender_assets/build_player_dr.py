r"""
build_player_dr.py — High-Detail Rigged & Animated Dominican Hero Player GLB + Studio Render.

Run via:
  blender --background --python tools/blender_assets/build_player_dr.py

Outputs:
- assets/characters/player_dr.glb (~1.78m Dominican man: RD Flag shirt, long bermuda shorts, socks, sneakers; Idle/Walk/Run)
- $REPDOM_RENDER_DIR/player_dr_blender_render.png (optional preview)
"""
import math
import os
import struct
import sys
import tempfile
import zlib
import bpy
import numpy as np
from mathutils import Vector, Matrix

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

OUT_GLB = os.path.join(ASSETS_DIR, "characters", "player_dr.glb")
RENDER_DIR = os.environ.get("REPDOM_RENDER_DIR", tempfile.gettempdir())
SCRATCH_DIR = os.path.join(RENDER_DIR, "scratch")


def create_rd_flag_shirt_texture():
    """
    Create a crisp 1024x1024 woven cotton texture featuring:
    - Left UV half (u 0.0..0.5): Shirt FRONT with RD Flag quarters (Ultramarine #002D62, Vermilion #CE1126, crisp White cross)
      and a stylized gold/tricolor Escudo crest on the chest intersection.
    - Right UV half (u 0.5..1.0): Shirt BACK with matching RD Flag quarters + "RD" athletic back emblem.
    """
    W, H = 1024, 1024
    # Blender image buffer row 0 = v=0 (bottom), row H-1 = v=1 (top)
    arr = np.zeros((H, W, 4), dtype=np.float32)
    arr[:, :, 3] = 1.0

    yy, xx = np.mgrid[0:H, 0:W]
    u = (xx + 0.5) / W
    v = (yy + 0.5) / H

    blue = np.array([0.0, 0.176, 0.384], dtype=np.float32)   # #002D62
    red = np.array([0.808, 0.067, 0.149], dtype=np.float32)   # #CE1126
    white = np.array([0.96, 0.96, 0.95], dtype=np.float32)
    gold = np.array([0.88, 0.72, 0.22], dtype=np.float32)
    green = np.array([0.10, 0.48, 0.20], dtype=np.float32)

    # Local panel coordinates lu in [0..1] for front (u<0.5) and back (u>=0.5)
    is_front = u < 0.5
    lu = np.where(is_front, u * 2.0, (u - 0.5) * 2.0)

    # Dominican Flag cross center at (lu=0.5, v=0.54)
    cross_v = 0.54
    cross_hw = 0.085
    cross_hv = 0.082

    left_side = lu < 0.5
    top_side = v >= cross_v

    # Front viewer left (-X, lu<0.5): Blue top / Red bottom. Back viewer left (+X, lu<0.5): Red top / Blue bottom (matches sleeves!)
    q_blue = np.where(is_front, (top_side & left_side) | ((~top_side) & (~left_side)), (top_side & (~left_side)) | ((~top_side) & left_side))
    arr[:, :, :3] = np.where(q_blue[:, :, None], blue, red)

    # Crisp white cross bars
    in_cross = (np.abs(lu - 0.5) <= cross_hw) | (np.abs(v - cross_v) <= cross_hv)
    arr[in_cross, :3] = white

    # Subtle fabric cotton weave & vertical shading gradient
    weave = 0.97 + 0.03 * (np.sin(xx * 1.4) * np.cos(yy * 1.4))
    hem_shade = np.clip(0.92 + 0.10 * v, 0.88, 1.02)[:, :, None]
    arr[:, :, :3] = np.clip(arr[:, :, :3] * weave[:, :, None] * hem_shade, 0.0, 1.0)

    # Subtle hem & collar border lines
    arr[v < 0.05, :3] *= 0.85

    # Front Crest (Escudo Dominicano stylized emblem) at lu=0.5, v=0.54
    du = (lu - 0.5) * 1.0
    dv = (v - cross_v) * 1.0
    dist_c = np.hypot(du, dv)
    in_front_crest = is_front & (dist_c < 0.068)

    # Outer laurel/palm wreath ring
    in_wreath = is_front & (dist_c >= 0.044) & (dist_c <= 0.064) & (dv < 0.045)
    arr[in_wreath, :3] = green
    in_ribbon_top = is_front & (np.abs(du) < 0.045) & (dv >= 0.046) & (dv <= 0.062)
    arr[in_ribbon_top, :3] = blue
    in_ribbon_bot = is_front & (np.abs(du) < 0.045) & (dv <= -0.046) & (dv >= -0.062)
    arr[in_ribbon_bot, :3] = red

    # Inner quartered shield with gold frame
    in_shield_gold = is_front & (np.abs(du) <= 0.040) & (np.abs(dv) <= 0.042)
    arr[in_shield_gold, :3] = gold
    in_shield = is_front & (np.abs(du) <= 0.032) & (np.abs(dv) <= 0.034)
    sh_blue = ((du < 0) & (dv >= 0)) | ((du >= 0) & (dv < 0))
    arr[in_shield & sh_blue, :3] = blue
    arr[in_shield & (~sh_blue), :3] = red
    in_sh_cross = is_front & in_shield & ((np.abs(du) <= 0.007) | (np.abs(dv) <= 0.007))
    arr[in_sh_cross, :3] = white
    in_bible = is_front & (np.hypot(du, dv) <= 0.011)
    arr[in_bible, :3] = gold

    # Back center bold "RD" badge stripes at lu=0.5, v=0.69
    is_back = ~is_front
    bdu = lu - 0.5
    bdv = v - 0.72
    badge_bg = is_back & (np.abs(bdu) <= 0.14) & (np.abs(bdv) <= 0.065)
    arr[badge_bg, :3] = np.array([0.04, 0.12, 0.28], dtype=np.float32)
    badge_border = badge_bg & ((np.abs(bdu) >= 0.128) | (np.abs(bdv) >= 0.055))
    arr[badge_border, :3] = gold

    # Bold pixel "R D" strokes inside back badge
    # "R" centered at bdu in [-0.095..-0.015], "D" at bdu in [0.015..0.095]
    in_y = np.abs(bdv) <= 0.040
    in_R = is_back & in_y & (
        ((bdu >= -0.095) & (bdu <= -0.072)) |
        ((bdu >= -0.072) & (bdu <= -0.020) & ((bdv >= 0.022) | ((bdv >= -0.008) & (bdv <= 0.012)))) |
        ((bdu >= -0.038) & (bdu <= -0.015) & (bdv >= 0.0)) |
        ((bdu >= -0.062) & (bdu <= -0.015) & (bdv < 0.0) & (np.abs((bdv + 0.040) - (-0.040 / 0.045) * (bdu + 0.015)) < 0.015))
    )
    in_D = is_back & in_y & (
        ((bdu >= 0.015) & (bdu <= 0.038)) |
        ((bdu >= 0.038) & (bdu <= 0.088) & (np.abs(bdv) >= 0.022)) |
        ((bdu >= 0.072) & (bdu <= 0.095) & (np.abs(bdv) <= 0.028))
    )
    arr[in_R | in_D, :3] = white

    os.makedirs(SCRATCH_DIR, exist_ok=True)
    tex_path = os.path.join(SCRATCH_DIR, "rd_flag_jersey_tex.png")

    # Encode genuine RGBA PNG directly from top-to-bottom uint8 pixels so Blender & glTF embed crystal-clear pixels
    rgb_u8 = np.clip(arr[::-1, :, :] * 255.0 + 0.5, 0, 255).astype(np.uint8)
    raw_rows = b"".join(b"\x00" + rgb_u8[y].tobytes() for y in range(H))

    def png_chunk(ctype, data):
        return struct.pack(">I", len(data)) + ctype + data + struct.pack(">I", zlib.crc32(ctype + data) & 0xFFFFFFFF)

    png_bytes = (
        b"\x89PNG\r\n\x1a\n"
        + png_chunk(b"IHDR", struct.pack(">IIBBBBB", W, H, 8, 6, 0, 0, 0))
        + png_chunk(b"IDAT", zlib.compress(raw_rows, 6))
        + png_chunk(b"IEND", b"")
    )
    with open(tex_path, "wb") as f:
        f.write(png_bytes)

    img = bpy.data.images.load(tex_path)
    img.name = "RDFlagJerseyTex"
    img.colorspace_settings.name = "sRGB"
    img.pack()

    mat = make_pbr_mat("RDFlagJerseyMat", (1.0, 1.0, 1.0), roughness=0.72)
    nt = mat.node_tree
    bsdf = nt.nodes.get("Principled BSDF")
    tex_node = nt.nodes.new("ShaderNodeTexImage")
    tex_node.image = img
    nt.links.new(tex_node.outputs["Color"], bsdf.inputs["Base Color"])
    return mat


def add_elliptical_limb(mb, z_rings, segs=18, mat=None, smooth=True, cap_start=True, cap_end=True):
    rings = []
    for cx, cy, cz, rx, ry in z_rings:
        ring = []
        for s in range(segs):
            ang = (2.0 * math.pi * s) / segs
            ring.append((cx + rx * math.cos(ang), cy + ry * math.sin(ang), cz))
        rings.append(ring)
    return mb.add_loft(rings, mat=mat, smooth=smooth, cap_start=cap_start, cap_end=cap_end)


def add_flag_shirt_torso(mb, shirt_mat, h_scale=1.0):
    """
    Build the Dominican Flag Jersey torso using explicit seam-split front/back UV quads
    so the RD flag cross, Escudo crest, and back RD emblem map crisply with ZERO seam smear.
    Returns set of bmesh verts belonging to the torso.
    """
    def sc(v):
        return v * h_scale

    # Elliptical torso cross-sections from belt waist to base of neck
    # (z, cy, rx, ry_front, ry_back)
    profile = [
        (0.986, -0.002, 0.171, 0.115, 0.111),  # clean jersey hem just overlapping waistband
        (1.045, -0.002, 0.165, 0.111, 0.107),  # lower waist
        (1.130, -0.003, 0.168, 0.114, 0.109),  # abdomen
        (1.235, -0.006, 0.186, 0.122, 0.115),  # mid ribs
        (1.340, -0.010, 0.200, 0.124, 0.115),  # athletic chest / pecs
        (1.418, -0.004, 0.180, 0.104, 0.102),  # shoulder line
        (1.464,  0.002, 0.088, 0.072, 0.078),  # collar neckline
    ]

    uv_layer = mb.bm.loops.layers.uv.verify()
    idx = mb.mat_idx(shirt_mat)
    cols = 12
    all_verts = set()

    def build_half(is_front):
        # Front sweeps from Left side (+X, t=0) -> Front (-Y, t=0.5) -> Right side (-X, t=1.0)
        # Back sweeps from Right side (-X, t=0) -> Back (+Y, t=0.5) -> Left side (+X, t=1.0)
        grid = []
        n_rows = len(profile)
        for ri, (zn, cy, rx, ry_f, ry_b) in enumerate(profile):
            row_v = []
            v_tex = 0.04 + 0.90 * (ri / (n_rows - 1))
            for ci in range(cols + 1):
                t = ci / cols
                ang = -t * math.pi if is_front else math.pi - t * math.pi
                ca, sa = math.cos(ang), math.sin(ang)
                ry = ry_f if sa <= 0 else ry_b
                x = sc(rx) * ca
                y = sc(cy) + sc(ry) * sa
                z = sc(zn)
                if is_front and ri == n_rows - 1 and 0.25 <= t <= 0.75:
                    # Slight clean crew/V neckline dip at front center
                    dip = 0.036 * (1.0 - ((t - 0.5) / 0.25) ** 2)
                    z -= sc(dip)
                v = mb.bm.verts.new((x, y, z))
                all_verts.add(v)
                u_tex = (0.485 - 0.47 * t) if is_front else (0.985 - 0.47 * t)
                row_v.append((v, (u_tex, v_tex)))
            grid.append(row_v)

        for r in range(n_rows - 1):
            for c in range(cols):
                v00, uv00 = grid[r][c]
                v01, uv01 = grid[r][c + 1]
                v11, uv11 = grid[r + 1][c + 1]
                v10, uv10 = grid[r + 1][c]
                f = mb.bm.faces.new((v00, v01, v11, v10))
                f.material_index = idx
                f.smooth = True
                for lp, uv_val in zip(f.loops, (uv00, uv01, uv11, uv10)):
                    lp[uv_layer].uv = uv_val

        # Cap bottom hem
        bot_pts = [p[0] for p in grid[0]]
        if len(bot_pts) >= 3:
            # close bottom semi-circle edge subtly
            pass

    build_half(True)
    build_half(False)
    return all_verts


def _head_ring_point(zn, cy, rx, ry_f, ry_b, ang, h_scale, outset=0.0):
    ca, sa = math.cos(ang), math.sin(ang)
    ry = (ry_f if sa < 0 else ry_b) + outset
    rx_o = rx + outset
    return (rx_o * h_scale * ca, cy * h_scale + ry * h_scale * sa, zn * h_scale)


HEAD_PROFILE = [
    (1.538, -0.020, 0.044, 0.056, 0.032),
    (1.560, -0.015, 0.064, 0.078, 0.056),
    (1.592, -0.008, 0.080, 0.094, 0.082),
    (1.628, -0.005, 0.090, 0.102, 0.096),
    (1.662, -0.004, 0.092, 0.100, 0.104),
    (1.696,  0.000, 0.093, 0.102, 0.110),
    (1.730,  0.004, 0.084, 0.090, 0.102),
    (1.756,  0.006, 0.060, 0.064, 0.076),
    (1.768,  0.006, 0.020, 0.022, 0.026),
]


def add_sculpted_head_and_hair(mb, h_scale, skin, lip_mat, beard_mat, hair_fade, hair_curl, eye_white, eye_iris):
    segs = 20
    rings = [
        [
            _head_ring_point(zn, cy, rx, ry_f, ry_b, (2.0 * math.pi * s) / segs, h_scale)
            for s in range(segs)
        ]
        for zn, cy, rx, ry_f, ry_b in HEAD_PROFILE
    ]
    mb.add_loft(rings, mat=skin, smooth=True, cap_start=True, cap_end=True)

    # Neck
    add_elliptical_limb(
        mb,
        [
            (0, 0.002 * h_scale, 1.44 * h_scale, 0.062 * h_scale, 0.060 * h_scale),
            (0, 0.000,           1.50 * h_scale, 0.056 * h_scale, 0.056 * h_scale),
            (0, -0.002 * h_scale, 1.56 * h_scale, 0.053 * h_scale, 0.054 * h_scale),
        ],
        segs=16,
        mat=skin,
    )

    # Nose bridge + tip + nostrils + ears + brows + eyes + natural lips
    mb.add_box(
        (0.020 * h_scale, 0.024 * h_scale, 0.044 * h_scale),
        center=(0, -0.106 * h_scale, 1.652 * h_scale),
        rot=(-0.18, 0, 0),
        mat=skin,
        smooth=True,
    )
    mb.add_sphere(0.014 * h_scale, center=(0, -0.116 * h_scale, 1.635 * h_scale), scale=(1.1, 0.9, 0.85), u_seg=10, v_seg=8, mat=skin)
    for sx in (-1, 1):
        mb.add_sphere(0.020 * h_scale, center=(sx * 0.094 * h_scale, 0.006 * h_scale, 1.654 * h_scale), scale=(0.45, 0.85, 1.35), u_seg=10, v_seg=8, mat=skin)
        mb.add_sphere(0.012 * h_scale, center=(sx * 0.033 * h_scale, -0.096 * h_scale, 1.668 * h_scale), scale=(1.15, 0.65, 0.72), u_seg=10, v_seg=8, mat=eye_white)
        mb.add_sphere(0.0065 * h_scale, center=(sx * 0.033 * h_scale, -0.103 * h_scale, 1.668 * h_scale), scale=(1.0, 0.55, 1.0), u_seg=8, v_seg=6, mat=eye_iris)
        mb.add_box(
            (0.028 * h_scale, 0.008 * h_scale, 0.006 * h_scale),
            center=(sx * 0.034 * h_scale, -0.102 * h_scale, 1.682 * h_scale),
            rot=(0.0, sx * -0.08, sx * -0.06),
            mat=hair_curl,
        )
    mb.add_sphere(0.016 * h_scale, center=(0, -0.095 * h_scale, 1.602 * h_scale), scale=(1.35, 0.62, 0.44), u_seg=10, v_seg=6, mat=lip_mat)

    # Trimmed Dominican beard & mustache ribbon
    idx_b = mb.mat_idx(beard_mat)
    u_steps = 14
    v_rows = []
    for b_idx, (zn, cy, rx, ry_f, ry_b, outset) in enumerate((
        (1.536, -0.020, 0.046, 0.059, 0.034, 0.0030),
        (1.560, -0.015, 0.066, 0.081, 0.058, 0.0038),
        (1.584, -0.010, 0.079, 0.093, 0.078, 0.0028),
    )):
        row = []
        for i in range(u_steps + 1):
            t = -1.0 + 2.0 * (i / u_steps)
            ang = -math.pi * 0.5 + t * 1.48
            z_mod = zn + (0.024 * (t * t) - 0.005 * (1.0 - t * t) if b_idx == 2 else (0.028 * (t * t) if b_idx == 0 else 0.0))
            p = _head_ring_point(z_mod, cy, rx, ry_f, ry_b, ang, h_scale, outset=outset)
            row.append(mb.bm.verts.new(p))
        v_rows.append(row)
    for r in range(len(v_rows) - 1):
        for i in range(u_steps):
            f = mb.bm.faces.new((v_rows[r][i], v_rows[r][i + 1], v_rows[r + 1][i + 1], v_rows[r + 1][i]))
            f.material_index = idx_b
            f.smooth = True

    m_steps = 8
    m_rows = []
    for z_m, out_m in ((1.608, 0.0032), (1.616, 0.0038)):
        row = []
        for i in range(m_steps + 1):
            t = -1.0 + 2.0 * (i / m_steps)
            ang = -math.pi * 0.5 + t * 0.36
            zm = z_m - 0.004 * (t * t)
            row.append(mb.bm.verts.new(_head_ring_point(zm, -0.008, 0.080, 0.094, 0.082, ang, h_scale, outset=out_m)))
        m_rows.append(row)
    for i in range(m_steps):
        f = mb.bm.faces.new((m_rows[0][i], m_rows[0][i + 1], m_rows[1][i + 1], m_rows[1][i]))
        f.material_index = idx_b
        f.smooth = True

    # Modern Dominican taper fade + curly crown
    f_rings = [
        [_head_ring_point(zn, cy, rx, ry_f, ry_b, (2.0 * math.pi * s) / segs, h_scale, outset=0.0025) for s in range(segs)]
        for zn, cy, rx, ry_f, ry_b in (
            (1.652, 0.016, 0.092, 0.086, 0.101),
            (1.692, 0.012, 0.095, 0.094, 0.109),
            (1.728, 0.008, 0.088, 0.092, 0.104),
        )
    ]
    mb.add_loft(f_rings, mat=hair_fade, smooth=True, cap_start=False, cap_end=True)

    top_bands = [
        (1.706, 0.000, 0.095, 0.104, 0.108, 0.000),
        (1.728, 0.000, 0.097, 0.107, 0.111, 0.003),
        (1.754, 0.002, 0.091, 0.100, 0.104, 0.005),
        (1.776, 0.004, 0.068, 0.076, 0.080, 0.004),
        (1.788, 0.004, 0.026, 0.030, 0.032, 0.002),
    ]
    t_rings = []
    for b_idx, (zn, cy, rx, ry_f, ry_b, amp) in enumerate(top_bands):
        row = []
        for s in range(segs):
            ang = (2.0 * math.pi * s) / segs
            ripple = amp * math.sin(ang * 5.0 + b_idx * 1.4) * (0.4 if math.sin(ang) < -0.5 and b_idx <= 1 else 1.0)
            row.append(_head_ring_point(zn + ripple * 0.45, cy, rx + ripple, ry_f + ripple, ry_b + ripple, ang, h_scale))
        t_rings.append(row)
    mb.add_loft(t_rings, mat=hair_curl, smooth=True, cap_start=True, cap_end=True)


def add_sculpted_sneaker_tricolor(mb, cx, h_scale, mat_white, mat_blue, mat_red, mat_sole):
    def sc(v):
        return v * h_scale

    segs = 18
    sole_rings = []
    for z_s, rad_mul in ((0.000, 0.98), (0.030, 1.00)):
        row = []
        for s in range(segs):
            ang = (2.0 * math.pi * s) / segs
            ca, sa = math.cos(ang), math.sin(ang)
            rx = sc(0.050 * rad_mul * (0.86 if sa < -0.35 else 1.0))
            ry = sc(0.128 * rad_mul)
            row.append((cx + rx * ca, sc(-0.048) + ry * sa, sc(z_s)))
        sole_rings.append(row)
    mb.add_loft(sole_rings, mat=mat_sole, smooth=True, cap_start=True, cap_end=True)

    u_rings = []
    for zs, cy_s, rx_s, ry_s in (
        (0.028, -0.048, 0.049, 0.125),
        (0.054, -0.045, 0.048, 0.120),
        (0.074, -0.024, 0.046, 0.094),
        (0.098, -0.004, 0.044, 0.066),
        (0.108,  0.002, 0.042, 0.054),
    ):
        row = []
        for s in range(segs):
            ang = (2.0 * math.pi * s) / segs
            ca, sa = math.cos(ang), math.sin(ang)
            taper = 0.86 if sa < -0.35 else 1.0
            row.append((cx + sc(rx_s * taper) * ca, sc(cy_s) + sc(ry_s) * sa, sc(zs)))
        u_rings.append(row)
    mb.add_loft(u_rings, mat=mat_white, smooth=True, cap_start=False, cap_end=True)

    # Royal blue heel collar & red athletic side accent flush on sneaker upper
    mb.add_box((sc(0.052), sc(0.015), sc(0.036)), center=(cx, sc(0.046), sc(0.076)), rot=(-0.14, 0, 0), mat=mat_blue)
    for sx in (-1, 1):
        mb.add_box((sc(0.007), sc(0.090), sc(0.016)), center=(cx + sx * sc(0.045), sc(-0.030), sc(0.052)), rot=(0.12, 0, sx * 0.06), mat=mat_red)
    mb.add_box((sc(0.038), sc(0.050), sc(0.012)), center=(cx, sc(-0.068), sc(0.078)), rot=(0.48, 0, 0), mat=mat_blue)


def build_clean_armature(name="PlayerDR", h_scale=1.0, hip_w=0.10, shoulder_w=0.205):
    """Build 15-bone humanoid armature with exact orthogonal local axes (`align_roll`)."""
    bpy.ops.object.armature_add(enter_editmode=True, location=(0, 0, 0))
    arm = bpy.context.active_object
    arm.name = name
    arm.data.name = name
    eb = arm.data.edit_bones

    def sc(v):
        return v * h_scale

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
        # Natural 10-deg outward A-pose arms cleanly away from torso/shorts
        add_bone(
            f"UpperArm.{side}",
            (sx * sw, 0.0, sc(1.40)),
            (sx * (sw + 0.055 * h_scale), -0.005 * h_scale, sc(1.125)),
            "Chest",
            False,
        )
        add_bone(
            f"Forearm.{side}",
            (sx * (sw + 0.055 * h_scale), -0.005 * h_scale, sc(1.125)),
            (sx * (sw + 0.095 * h_scale), -0.030 * h_scale, sc(0.855)),
            f"UpperArm.{side}",
            True,
        )
        add_bone(f"Thigh.{side}", (sx * hw, 0.0, sc(0.92)), (sx * hw, 0.0, sc(0.49)), "Hips", False)
        add_bone(f"Shin.{side}",  (sx * hw, 0.0, sc(0.49)), (sx * hw, 0.01 * h_scale, sc(0.10)), f"Thigh.{side}", True)
        add_bone(f"Foot.{side}",  (sx * hw, 0.01 * h_scale, sc(0.10)), (sx * hw, -0.18 * h_scale, sc(0.03)), f"Shin.{side}", True)

    # Critical: Force uniform consistent bone rolls so +Z faces Front (-Y) on body/limbs, and UP (+Z) on Foot!
    for b in eb:
        if b.name.startswith("Foot."):
            b.align_roll((0.0, 0.0, 1.0))
        else:
            b.align_roll((0.0, -1.0, 0.0))

    bpy.ops.object.mode_set(mode="OBJECT")

    # Sanity-check bone local axes before keying any animation
    hips_b = arm.data.bones["Hips"]
    thigh_l = arm.data.bones["Thigh.L"]
    foot_l = arm.data.bones["Foot.L"]
    assert (hips_b.matrix_local.to_3x3() @ Vector((0, 1, 0))).z > 0.99, "Hips +Y must point UP (+Z_world)"
    assert (hips_b.matrix_local.to_3x3() @ Vector((0, 0, 1))).y < -0.99, "Hips +Z must point FRONT (-Y_world)"
    assert (thigh_l.matrix_local.to_3x3() @ Vector((0, 1, 0))).z < -0.99, "Thigh +Y must point DOWN"
    assert (thigh_l.matrix_local.to_3x3() @ Vector((1, 0, 0))).x < -0.99, "Thigh +X pitch axis check"
    assert (foot_l.matrix_local.to_3x3() @ Vector((1, 0, 0))).x < -0.90, "Foot +X pitch axis check"
    return arm


def srgb_to_linear(rgb):
    out = []
    for c in rgb:
        out.append(c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.2)
    return tuple(out)


def build_player_mesh_and_regions(arm, h_scale=1.0, hip_w=0.10, shoulder_w=0.205):
    skin = make_pbr_mat("SkinTrigueno", srgb_to_linear((0.68, 0.48, 0.34)), roughness=0.62)
    lip_mat = make_pbr_mat("LipTone", srgb_to_linear((0.55, 0.33, 0.25)), roughness=0.52)
    hair_curl = make_pbr_mat("HairCurly", srgb_to_linear((0.09, 0.075, 0.068)), roughness=0.88)
    hair_fade = make_pbr_mat("HairFade", srgb_to_linear((0.24, 0.18, 0.13)), roughness=0.84)
    beard_mat = make_pbr_mat("BeardTrim", srgb_to_linear((0.11, 0.085, 0.070)), roughness=0.86)
    eye_white = make_pbr_mat("EyeSclera", srgb_to_linear((0.95, 0.94, 0.92)), roughness=0.22)
    eye_iris = make_pbr_mat("EyeIris", srgb_to_linear((0.14, 0.08, 0.05)), roughness=0.12, coat=0.8)

    shirt_mat = create_rd_flag_shirt_texture()
    collar_white = make_pbr_mat("ShirtWhiteTrim", srgb_to_linear((0.96, 0.96, 0.95)), roughness=0.74)
    sleeve_blue = make_pbr_mat("ShirtBlue", srgb_to_linear((0.0, 0.176, 0.384)), roughness=0.76)
    sleeve_red = make_pbr_mat("ShirtRed", srgb_to_linear((0.808, 0.067, 0.149)), roughness=0.76)
    gold = make_pbr_mat("GoldChain", srgb_to_linear((0.92, 0.76, 0.28)), roughness=0.20, metallic=0.92)

    shorts_mat = make_pbr_mat("LongShortsDenim", srgb_to_linear((0.13, 0.20, 0.33)), roughness=0.84)
    shorts_cuff = make_pbr_mat("ShortsHem", srgb_to_linear((0.09, 0.15, 0.26)), roughness=0.86)
    belt_leather = make_pbr_mat("LeatherBelt", srgb_to_linear((0.24, 0.14, 0.08)), roughness=0.45)
    silver = make_pbr_mat("SteelBuckle", srgb_to_linear((0.82, 0.84, 0.87)), roughness=0.22, metallic=0.90)
    watch_face = make_pbr_mat("WatchDial", srgb_to_linear((0.08, 0.20, 0.38)), roughness=0.14, coat=0.7)

    sock_white = make_pbr_mat("CrewSockWhite", srgb_to_linear((0.95, 0.95, 0.94)), roughness=0.80)
    sneaker_white = make_pbr_mat("SneakerWhite", srgb_to_linear((0.97, 0.97, 0.96)), roughness=0.46)
    sneaker_blue = make_pbr_mat("SneakerBlue", srgb_to_linear((0.0, 0.19, 0.42)), roughness=0.48)
    sneaker_red = make_pbr_mat("SneakerRed", srgb_to_linear((0.80, 0.08, 0.15)), roughness=0.48)
    sneaker_sole = make_pbr_mat("SneakerSole", srgb_to_linear((0.93, 0.93, 0.91)), roughness=0.72)

    mb = MeshBuilder("PlayerDR_Mesh")
    vert_region = {}

    def record_part(region, fn):
        before = set(mb.bm.verts)
        fn()
        after = set(mb.bm.verts)
        for v in (after - before):
            vert_region[v] = region

    def sc(v):
        return v * h_scale

    sw = shoulder_w * h_scale
    hw = hip_w * h_scale

    # 1. Pelvis / Bermudas waist (smooth rounded transition into leg thighs, shirt cleanly overlaps waist)
    def build_pelvis():
        add_elliptical_limb(
            mb,
            [
                (0, 0.002, sc(0.835), sc(0.130), sc(0.086)),
                (0, 0.001, sc(0.905), sc(0.158), sc(0.104)),
                (0, 0.000, sc(0.960), sc(0.160), sc(0.106)),
                (0, 0.000, sc(0.992), sc(0.156), sc(0.102)),
            ],
            segs=20,
            mat=shorts_mat,
        )

    record_part("pelvis", build_pelvis)

    # 2. Dominican Flag Shirt Torso + Collar + Subtle Gold Chain
    def build_torso():
        add_flag_shirt_torso(mb, shirt_mat, h_scale=h_scale)
        # Clean ribbed white neck collar ring sitting around neckline
        add_elliptical_limb(
            mb,
            [
                (0, sc(0.004), sc(1.448), sc(0.084), sc(0.074)),
                (0, sc(0.008), sc(1.478), sc(0.074), sc(0.068)),
            ],
            segs=16,
            mat=collar_white,
        )
        # Subtle gold chain resting above neckline
        chain_pts = []
        for i in range(13):
            t = -1.0 + 2.0 * (i / 12.0)
            ang = t * 0.90
            chain_pts.append((
                sc(0.046) * math.sin(ang),
                sc(-0.025) - sc(0.056) * math.cos(ang),
                sc(1.454) - sc(0.022) * (1.0 - t * t),
            ))
        # Thin gold chain rings
        for ci in range(len(chain_pts) - 1):
            p0, p1 = Vector(chain_pts[ci]), Vector(chain_pts[ci + 1])
            mid = (p0 + p1) * 0.5
            mb.add_sphere(sc(0.0032), center=(mid.x, mid.y, mid.z), u_seg=6, v_seg=4, mat=gold)

    record_part("torso", build_torso)

    # 3. Sculpted Head & Dominican Fade Hair
    record_part(
        "head",
        lambda: add_sculpted_head_and_hair(mb, h_scale, skin, lip_mat, beard_mat, hair_fade, hair_curl, eye_white, eye_iris),
    )

    # 4. Left & Right Arms (RD Red L-sleeve / RD Blue R-sleeve matching torso flag quarters!)
    for side, sx, sl_mat in (("L", 1.0, sleeve_red), ("R", -1.0, sleeve_blue)):
        def build_arm(sx=sx, sl_mat=sl_mat, side=side):
            # Spherical deltoid shoulder cap tucked cleanly into chest + tapered short sleeve
            mb.add_sphere(
                sc(0.068),
                center=(sx * (sw - 0.015), -0.003 * h_scale, sc(1.368)),
                scale=(1.02, 0.96, 1.02),
                u_seg=14,
                v_seg=10,
                mat=sl_mat,
                smooth=True,
            )
            p_sh = (sx * (sw - 0.006), -0.003 * h_scale, sc(1.368))
            p_mid = (sx * (sw + 0.022), -0.003 * h_scale, sc(1.270))
            p_cuff0 = (sx * (sw + 0.036), -0.004 * h_scale, sc(1.200))
            p_cuff1 = (sx * (sw + 0.042), -0.004 * h_scale, sc(1.175))
            add_elliptical_limb(
                mb,
                [
                    (*p_sh, sc(0.065), sc(0.064)),
                    (*p_mid, sc(0.058), sc(0.057)),
                    (*p_cuff0, sc(0.055), sc(0.054)),
                ],
                segs=16,
                mat=sl_mat,
            )
            add_elliptical_limb(
                mb,
                [
                    (*p_cuff0, sc(0.057), sc(0.055)),
                    (*p_cuff1, sc(0.056), sc(0.054)),
                ],
                segs=16,
                mat=collar_white,
            )
            # Bicep / Elbow / Forearm / Wrist tapering smoothly along Forearm bone
            add_elliptical_limb(
                mb,
                [
                    (sx * (sw + 0.038), -0.004 * h_scale, sc(1.195), sc(0.046), sc(0.046)),
                    (sx * (sw + 0.055), -0.005 * h_scale, sc(1.120), sc(0.045), sc(0.045)),
                    (sx * (sw + 0.072), -0.014 * h_scale, sc(1.010), sc(0.041), sc(0.040)),
                    (sx * (sw + 0.088), -0.025 * h_scale, sc(0.895), sc(0.031), sc(0.028)),
                    (sx * (sw + 0.095), -0.030 * h_scale, sc(0.848), sc(0.028), sc(0.024)),
                ],
                segs=14,
                mat=skin,
            )
            # Sculpted palm + thumb
            mb.add_sphere(sc(0.036), center=(sx * (sw + 0.097), -0.032 * h_scale, sc(0.805)), scale=(0.66, 0.96, 1.48), u_seg=10, v_seg=8, mat=skin)
            mb.add_sphere(sc(0.015), center=(sx * (sw + 0.082), -0.054 * h_scale, sc(0.816)), scale=(0.75, 0.90, 1.55), u_seg=8, v_seg=6, mat=skin)
            if side == "L":
                # Wristwatch on left forearm
                add_elliptical_limb(
                    mb,
                    [
                        (sx * (sw + 0.086), -0.024 * h_scale, sc(0.896), sc(0.034), sc(0.031)),
                        (sx * (sw + 0.088), -0.025 * h_scale, sc(0.916), sc(0.034), sc(0.031)),
                    ],
                    segs=12,
                    mat=silver,
                )
                mb.add_box((sc(0.012), sc(0.022), sc(0.020)), center=(sx * (sw + 0.118), -0.025 * h_scale, sc(0.906)), mat=watch_face)

        record_part(f"arm_{side}", build_arm)

    # 5. Left & Right Legs: Relaxed Long Dominican Bermuda Shorts (to below knee) + Calf + Crew Socks + Sneakers
    for side, sx in (("L", 1.0), ("R", -1.0)):
        def build_leg(sx=sx, side=side):
            cx = sx * hw
            # Long bermuda shorts leg (smooth hip-to-thigh curve extending below knee to z=0.44)
            add_elliptical_limb(
                mb,
                [
                    (cx, 0.002 * h_scale, sc(0.450), sc(0.078), sc(0.082)),  # relaxed knee hem
                    (cx, 0.002 * h_scale, sc(0.560), sc(0.084), sc(0.088)),
                    (cx, 0.000,           sc(0.730), sc(0.086), sc(0.091)),
                    (sx * (hw * 0.80), 0.000, sc(0.910), sc(0.082), sc(0.090)),
                ],
                segs=16,
                mat=shorts_mat,
            )
            # Cuffed darker bermuda hem + side cargo pocket
            add_elliptical_limb(
                mb,
                [
                    (cx, 0.002 * h_scale, sc(0.435), sc(0.080), sc(0.084)),
                    (cx, 0.002 * h_scale, sc(0.458), sc(0.080), sc(0.084)),
                ],
                segs=16,
                mat=shorts_cuff,
            )
            mb.add_box(
                (sc(0.018), sc(0.092), sc(0.125)),
                center=(cx + sx * sc(0.088), sc(0.004), sc(0.640)),
                mat=shorts_cuff,
                smooth=True,
            )
            # Exposed warm skin lower knee & athletic calf muscle (z = 0.45 -> 0.16)
            add_elliptical_limb(
                mb,
                [
                    (cx, 0.008 * h_scale, sc(0.165), sc(0.044), sc(0.046)),
                    (cx, 0.012 * h_scale, sc(0.285), sc(0.056), sc(0.062)),
                    (cx, 0.006 * h_scale, sc(0.390), sc(0.056), sc(0.058)),
                    (cx, 0.002 * h_scale, sc(0.460), sc(0.058), sc(0.060)),
                ],
                segs=14,
                mat=skin,
            )
            # Crisp white crew socks with subtle blue/red stripes above ankle (z = 0.08..0.175)
            add_elliptical_limb(
                mb,
                [
                    (cx, 0.010 * h_scale, sc(0.080), sc(0.044), sc(0.048)),
                    (cx, 0.008 * h_scale, sc(0.155), sc(0.046), sc(0.049)),
                ],
                segs=14,
                mat=sock_white,
            )
            add_elliptical_limb(
                mb,
                [
                    (cx, 0.008 * h_scale, sc(0.155), sc(0.047), sc(0.050)),
                    (cx, 0.008 * h_scale, sc(0.170), sc(0.047), sc(0.050)),
                ],
                segs=14,
                mat=sleeve_blue if side == "L" else sleeve_red,
            )
            add_elliptical_limb(
                mb,
                [
                    (cx, 0.008 * h_scale, sc(0.170), sc(0.047), sc(0.050)),
                    (cx, 0.008 * h_scale, sc(0.184), sc(0.047), sc(0.050)),
                ],
                segs=14,
                mat=sock_white,
            )
            # Tricolor urban sneaker flush at z = 0.000
            add_sculpted_sneaker_tricolor(mb, cx, h_scale, sneaker_white, sneaker_blue, sneaker_red, sneaker_sole)

        record_part(f"leg_{side}", build_leg)

    # Index vertex positions before building object (bmesh verts preserve creation order once indexed)
    mb.bm.verts.ensure_lookup_table()
    mb.bm.verts.index_update()
    region_by_idx = {v.index: vert_region.get(v, "torso") for v in mb.bm.verts}

    obj = mb.build_object(
        uv_scale=1.2,
        preserve_uv_mats=("RDFlagJerseyMat",),
    )
    apply_region_skinning(obj, arm, region_by_idx, h_scale, shoulder_w)
    return obj


def apply_region_skinning(obj, arm, region_by_idx, h_scale, shoulder_w=0.205):
    """Apply strictly region-isolated smooth skinning (ZERO weight cliffs or cross-limb bleed)."""
    vgroups = {b.name: obj.vertex_groups.new(name=b.name) for b in arm.data.bones}

    def add_w(vidx, weights):
        tot = sum(weights.values())
        if tot <= 0:
            return
        for bname, w in weights.items():
            if w > 0.001:
                vgroups[bname].add([vidx], w / tot, "REPLACE")

    def blend(val, a, b):
        if val <= a:
            return 0.0
        if val >= b:
            return 1.0
        return (val - a) / (b - a)

    for v in obj.data.vertices:
        reg = region_by_idx.get(v.index, "torso")
        zn = v.co.z / h_scale

        if reg == "torso":
            if zn >= 1.435:
                t = blend(zn, 1.435, 1.485)
                add_w(v.index, {"Chest": 1.0 - t, "Neck": t})
            elif zn >= 1.20:
                t = blend(zn, 1.20, 1.29)
                add_w(v.index, {"Spine": 1.0 - t, "Chest": t})
            elif zn >= 0.98:
                t = blend(zn, 0.98, 1.08)
                add_w(v.index, {"Hips": 1.0 - t, "Spine": t})
            else:
                add_w(v.index, {"Hips": 1.0})

        elif reg == "head":
            if zn >= 1.515:
                t = blend(zn, 1.515, 1.565)
                add_w(v.index, {"Neck": 1.0 - t, "Head": t})
            elif zn >= 1.435:
                t = blend(zn, 1.435, 1.485)
                add_w(v.index, {"Chest": 1.0 - t, "Neck": t})
            else:
                add_w(v.index, {"Chest": 1.0})

        elif reg == "pelvis":
            if zn >= 0.96:
                t = blend(zn, 0.96, 1.04)
                add_w(v.index, {"Hips": 1.0 - t * 0.25, "Spine": t * 0.25})
            else:
                add_w(v.index, {"Hips": 1.0})

        elif reg in ("arm_L", "arm_R"):
            side = reg[-1]
            # Rounded deltoid shoulder cap & upper arm stay 100% UpperArm (zero cliff tearing!)
            if zn > 1.06:
                t = blend(zn, 1.06, 1.18)
                add_w(v.index, {f"Forearm.{side}": 1.0 - t, f"UpperArm.{side}": t})
            else:
                add_w(v.index, {f"Forearm.{side}": 1.0})

        elif reg in ("leg_L", "leg_R"):
            side = reg[-1]
            if zn >= 0.87:
                t = blend(zn, 0.87, 0.94)
                add_w(v.index, {f"Thigh.{side}": 1.0 - t * 0.35, "Hips": t * 0.35})
            elif zn >= 0.43:
                t = blend(zn, 0.43, 0.55)
                add_w(v.index, {f"Shin.{side}": 1.0 - t, f"Thigh.{side}": t})
            elif zn >= 0.085:
                t = blend(zn, 0.085, 0.145)
                add_w(v.index, {f"Foot.{side}": 1.0 - t, f"Shin.{side}": t})
            else:
                add_w(v.index, {f"Foot.{side}": 1.0})

    mod = obj.modifiers.new("Armature", "ARMATURE")
    mod.object = arm
    obj.parent = arm
    return obj


def create_animation(arm, clip_name, period_frames, key_fn, samples=24):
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


# Note: Every bone uses align_roll((0, -1, 0)) (or (0,0,1) for Foot):
# - Spine/Chest/Hips: local +Y = UP (+Z_world), local +X = Left.
#   +rot.x = lean FORWARD, +rot.y = twist LEFT, loc = (0, vertical_bob, 0).
# - Thigh/Shin/UpperArm/Forearm: local +Y = DOWN, local +Z = FRONT (-Y_world), local +X = Right.
#   +rot.x = swing/bend FORWARD, -rot.x = swing/bend BACKWARD!
#   Knees bend BACKWARD ONLY (<= 0.0). Elbows bend FORWARD ONLY (>= 0.0).

def anim_idle(pb, t, f):
    breath = math.sin(t)
    sway = math.sin(t * 0.5)
    pb["Hips"].location = (0.0, 0.006 * breath, 0.0)
    pb["Hips"].keyframe_insert("location", frame=f)
    pb["Spine"].rotation_euler = (0.015 * breath, 0.012 * sway, 0.0)
    pb["Spine"].keyframe_insert("rotation_euler", frame=f)
    pb["Chest"].rotation_euler = (0.020 * breath, 0.0, 0.010 * breath)
    pb["Chest"].keyframe_insert("rotation_euler", frame=f)
    pb["Head"].rotation_euler = (-0.015 * breath, 0.032 * math.sin(t), 0.0)
    pb["Head"].keyframe_insert("rotation_euler", frame=f)
    for side, sx in (("L", 1.0), ("R", -1.0)):
        pb[f"UpperArm.{side}"].rotation_euler = (0.03 + 0.02 * breath, 0.0, sx * (-0.035 - 0.010 * breath))
        pb[f"UpperArm.{side}"].keyframe_insert("rotation_euler", frame=f)
        pb[f"Forearm.{side}"].rotation_euler = (0.14 + 0.02 * breath, 0.0, 0.0)
        pb[f"Forearm.{side}"].keyframe_insert("rotation_euler", frame=f)


def anim_walk(pb, t, f):
    s = math.sin(t)
    c = math.cos(t)
    # Double-frequency vertical stride bob in local Y (UP)
    bob = abs(math.cos(t)) * 0.028 - 0.014

    pb["Hips"].location = (0.0, bob, 0.0)
    pb["Hips"].keyframe_insert("location", frame=f)
    pb["Hips"].rotation_euler = (0.03, -0.055 * s, 0.018 * c)
    pb["Hips"].keyframe_insert("rotation_euler", frame=f)
    pb["Spine"].rotation_euler = (0.02, 0.035 * s, 0.0)
    pb["Spine"].keyframe_insert("rotation_euler", frame=f)
    pb["Chest"].rotation_euler = (0.025, 0.065 * s, -0.014 * c)
    pb["Chest"].keyframe_insert("rotation_euler", frame=f)
    pb["Head"].rotation_euler = (-0.030, -0.035 * s, 0.0)
    pb["Head"].keyframe_insert("rotation_euler", frame=f)

    # Legs: Thigh +x = forward, Shin -x = backward knee bend
    pb["Thigh.L"].rotation_euler = ( 0.44 * s, 0.0, 0.0)
    pb["Thigh.R"].rotation_euler = (-0.44 * s, 0.0, 0.0)
    pb["Shin.L"].rotation_euler  = (-0.56 * max(0.0, -c) - 0.05, 0.0, 0.0)
    pb["Shin.R"].rotation_euler  = (-0.56 * max(0.0,  c) - 0.05, 0.0, 0.0)
    pb["Foot.L"].rotation_euler  = ( 0.16 * s, 0.0, 0.0)
    pb["Foot.R"].rotation_euler  = (-0.16 * s, 0.0, 0.0)

    # Arms counter-swing cleanly away from shorts/hips; Forearm bends ONLY forward (+x >= 0.14)
    pb["UpperArm.L"].rotation_euler = (-0.36 * s, 0.0, -0.04)
    pb["UpperArm.R"].rotation_euler = ( 0.36 * s, 0.0,  0.04)
    pb["Forearm.L"].rotation_euler  = (0.20 + 0.18 * max(0.0, -s), 0.0, 0.0)
    pb["Forearm.R"].rotation_euler  = (0.20 + 0.18 * max(0.0,  s), 0.0, 0.0)

    for bname in ("Thigh.L", "Thigh.R", "Shin.L", "Shin.R", "Foot.L", "Foot.R",
                  "UpperArm.L", "UpperArm.R", "Forearm.L", "Forearm.R"):
        pb[bname].keyframe_insert("rotation_euler", frame=f)


def anim_run(pb, t, f):
    s = math.sin(t)
    c = math.cos(t)
    bob = abs(math.cos(t)) * 0.058 - 0.024

    pb["Hips"].location = (0.0, bob, 0.0)
    pb["Hips"].keyframe_insert("location", frame=f)
    pb["Hips"].rotation_euler = (0.09, -0.095 * s, 0.024 * c)
    pb["Hips"].keyframe_insert("rotation_euler", frame=f)
    pb["Spine"].rotation_euler = (0.09, 0.060 * s, 0.0)
    pb["Spine"].keyframe_insert("rotation_euler", frame=f)
    pb["Chest"].rotation_euler = (0.07, 0.110 * s, -0.020 * c)
    pb["Chest"].keyframe_insert("rotation_euler", frame=f)
    pb["Head"].rotation_euler = (-0.18, -0.050 * s, 0.0)
    pb["Head"].keyframe_insert("rotation_euler", frame=f)

    pb["Thigh.L"].rotation_euler = ( 0.76 * s + 0.10, 0.0, 0.0)
    pb["Thigh.R"].rotation_euler = (-0.76 * s + 0.10, 0.0, 0.0)
    pb["Shin.L"].rotation_euler  = (-1.04 * max(0.0, -c) - 0.16, 0.0, 0.0)
    pb["Shin.R"].rotation_euler  = (-1.04 * max(0.0,  c) - 0.16, 0.0, 0.0)
    pb["Foot.L"].rotation_euler  = ( 0.22 * s, 0.0, 0.0)
    pb["Foot.R"].rotation_euler  = (-0.22 * s, 0.0, 0.0)

    pb["UpperArm.L"].rotation_euler = (-0.64 * s - 0.06, 0.0, -0.06)
    pb["UpperArm.R"].rotation_euler = ( 0.64 * s - 0.06, 0.0,  0.06)
    pb["Forearm.L"].rotation_euler  = (0.94 + 0.22 * max(0.0, -s), 0.0, 0.0)
    pb["Forearm.R"].rotation_euler  = (0.94 + 0.22 * max(0.0,  s), 0.0, 0.0)

    for bname in ("Thigh.L", "Thigh.R", "Shin.L", "Shin.R", "Foot.L", "Foot.R",
                  "UpperArm.L", "UpperArm.R", "Forearm.L", "Forearm.R"):
        pb[bname].keyframe_insert("rotation_euler", frame=f)


def render_studio_preview(arm):
    """Render 3 studio poses (Front, Back, Side-3/4 Walk) and composite into player_dr_blender_render.png."""
    os.makedirs(SCRATCH_DIR, exist_ok=True)
    scene = bpy.context.scene

    # Pick available EEVEE or Workbench engine in Blender 5.2
    avail_engines = [e.identifier for e in scene.render.bl_rna.properties["engine"].enum_items]
    for eng in ("BLENDER_EEVEE_NEXT", "BLENDER_EEVEE", "CYCLES", "BLENDER_WORKBENCH"):
        if eng in avail_engines:
            scene.render.engine = eng
            break

    scene.render.resolution_x = 540
    scene.render.resolution_y = 760
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = "PNG"
    if scene.world is None:
        scene.world = bpy.data.worlds.new("StudioWorld")
    scene.world.use_nodes = True
    bg = scene.world.node_tree.nodes.get("Background")
    if bg:
        bg.inputs[0].default_value = (0.06, 0.08, 0.11, 1.0)
        bg.inputs[1].default_value = 0.8

    # Studio 3-point lighting
    def add_light(name, ltype, loc, rot_deg, energy, size=2.0):
        ldata = bpy.data.lights.new(name=name, type=ltype)
        ldata.energy = energy
        if ltype == "AREA":
            ldata.size = size
        lobj = bpy.data.objects.new(name, ldata)
        lobj.location = loc
        lobj.rotation_euler = [math.radians(a) for a in rot_deg]
        scene.collection.objects.link(lobj)

    add_light("KeyLight", "AREA", (1.6, -2.6, 2.5), (58, 0, 32), 180.0, size=1.8)
    add_light("FillLight", "AREA", (-2.0, -2.0, 1.6), (72, 0, -42), 85.0, size=2.2)
    add_light("RimLight", "AREA", (-0.5, 2.4, 2.4), (118, 0, 180), 160.0, size=1.6)

    # Matte studio floor disc
    bpy.ops.mesh.primitive_cylinder_add(vertices=48, radius=1.6, depth=0.04, location=(0, 0, -0.02))
    floor_obj = bpy.context.active_object
    floor_obj.data.materials.append(make_pbr_mat("StudioFloor", (0.14, 0.16, 0.20), roughness=0.78))

    # Camera pointed at player chest height (0, 0, 0.90)
    cam_data = bpy.data.cameras.new("StudioCam")
    cam_data.lens = 52.0
    cam_obj = bpy.data.objects.new("StudioCam", cam_data)
    scene.collection.objects.link(cam_obj)
    scene.camera = cam_obj

    def look_at(cam_pos, target=(0, 0, 0.92)):
        cam_obj.location = Vector(cam_pos)
        direction = Vector(target) - cam_obj.location
        cam_obj.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()

    # 1. Front Idle
    arm.animation_data.action = bpy.data.actions["Idle"]
    scene.frame_set(1)
    look_at((0.0, -3.15, 1.02))
    p_front = os.path.join(SCRATCH_DIR, "pr_front.png")
    scene.render.filepath = p_front
    bpy.ops.render.render(write_still=True)

    # 2. Back Idle
    look_at((0.0, 3.15, 1.02))
    p_back = os.path.join(SCRATCH_DIR, "pr_back.png")
    scene.render.filepath = p_back
    bpy.ops.render.render(write_still=True)

    # 3. Side-3/4 Mid-Walk (frame 7 = peak stride)
    arm.animation_data.action = bpy.data.actions["Walk"]
    scene.frame_set(7)
    look_at((2.35, -2.15, 1.00))
    p_walk = os.path.join(SCRATCH_DIR, "pr_walk.png")
    scene.render.filepath = p_walk
    bpy.ops.render.render(write_still=True)

    # Composite side-by-side into player_dr_blender_render.png using bpy images + numpy
    imgs = []
    for p in (p_front, p_back, p_walk):
        im = bpy.data.images.load(p)
        arr = np.array(im.pixels[:], dtype=np.float32).reshape((im.size[1], im.size[0], 4))
        imgs.append(arr)
    combined = np.concatenate(imgs, axis=1)
    out_im = bpy.data.images.new("CombinedRender", width=combined.shape[1], height=combined.shape[0], alpha=True)
    out_im.pixels.foreach_set(combined.ravel())
    out_path = os.path.join(RENDER_DIR, "player_dr_blender_render.png")
    out_im.filepath_raw = out_path
    out_im.file_format = "PNG"
    out_im.save()
    print(f"[RENDER] {out_path} ({combined.shape[1]}x{combined.shape[0]})")


def build_player_dr(render_preview=False):
    reset_scene(fps=24)
    arm = build_clean_armature("PlayerDR", h_scale=1.00, hip_w=0.10, shoulder_w=0.205)
    build_player_mesh_and_regions(arm, h_scale=1.00, hip_w=0.10, shoulder_w=0.205)

    create_animation(arm, "Idle", 48, anim_idle, samples=24)
    create_animation(arm, "Walk", 24, anim_walk, samples=24)
    create_animation(arm, "Run", 16, anim_run, samples=24)

    # Export clean GLB BEFORE adding any studio floor/lights/cameras!
    export_glb(
        OUT_GLB,
        export_animations=True,
        export_skins=True,
        anim_mode="NLA_TRACKS",
    )

    if render_preview:
        render_studio_preview(arm)


if __name__ == "__main__":
    build_player_dr(render_preview=False)
