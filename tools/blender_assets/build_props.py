r"""
build_props.py — Generates 10 Caribbean vegetation & Dominican street/colonial prop GLBs.
Run via:
  blender --background --python tools/blender_assets/build_props.py
"""
import math
import os
import sys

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

OUT_DIR = os.path.join(ASSETS_DIR, "props")


def add_palm_frond(mb, origin, yaw, pitch_start, length, droop, width, mat, segs=5, roll=0.0):
    """Build a graceful arched, V-creased pinnate palm frond from `origin` with [0..1] UVs."""
    ox, oy, oz = origin
    cy, sy = math.cos(yaw), math.sin(yaw)
    cr, sr = math.cos(roll), math.sin(roll)

    def local_to_world(fwd, side, up):
        s_r = side * cr - up * sr
        u_r = side * sr + up * cr
        return (
            ox + fwd * cy - s_r * sy,
            oy + fwd * sy + s_r * cy,
            oz + u_r,
        )

    rows = []
    for i in range(segs + 1):
        t = i / segs
        fwd = length * t
        up = math.tan(pitch_start) * fwd * (1.0 - 0.55 * t) - droop * (t ** 2.15)
        w = width * math.sin(math.pi * (t ** 0.78))
        v_drop = w * 0.28
        c_pt = (ox + fwd * cy, oy + fwd * sy, oz + up)
        l_pt = local_to_world(fwd, -w, -v_drop)
        l_pt = (l_pt[0], l_pt[1], oz + up + (l_pt[2] - oz))
        r_pt = local_to_world(fwd, w, -v_drop)
        r_pt = (r_pt[0], r_pt[1], oz + up + (r_pt[2] - oz))
        v_uv = 0.08 + 0.84 * t
        if i == 0 or i == segs:
            v_c = mb.bm.verts.new(c_pt)
            rows.append((v_c, v_c, v_c, v_uv))
        else:
            rows.append((
                mb.bm.verts.new(l_pt),
                mb.bm.verts.new(c_pt),
                mb.bm.verts.new(r_pt),
                v_uv,
            ))

    idx = mb.mat_idx(mat)
    uv_layer = mb.bm.loops.layers.uv.verify()

    def make_face(verts, uvs):
        f = mb.bm.faces.new(verts)
        f.material_index = idx
        f.smooth = True
        for loop, uv in zip(f.loops, uvs):
            loop[uv_layer].uv = uv
        return f

    for i in range(segs):
        l0, c0, r0, v0 = rows[i]
        l1, c1, r1, v1 = rows[i + 1]
        if i == 0:
            make_face((c0, l1, c1), ((0.50, v0), (0.08, v1), (0.50, v1)))
            make_face((c0, c1, r1), ((0.50, v0), (0.50, v1), (0.92, v1)))
        elif i == segs - 1:
            make_face((l0, c1, c0), ((0.08, v0), (0.50, v1), (0.50, v0)))
            make_face((c0, c1, r0), ((0.50, v0), (0.50, v1), (0.92, v0)))
        else:
            make_face((l0, l1, c1, c0), ((0.08, v0), (0.08, v1), (0.50, v1), (0.50, v0)))
            make_face((c0, c1, r1, r0), ((0.50, v0), (0.50, v1), (0.92, v1), (0.92, v0)))


def add_leaf_cluster(mb, center, radius_xy, radius_z, mat, seed=0.0, num_cards=5):
    """Add intersecting angled foliage leaf-cluster cards with clean [0..1] UVs."""
    cx, cy, cz = center
    uv_rect = ((0.0, 0.0), (1.0, 0.0), (1.0, 1.0), (0.0, 1.0))

    for k in range(num_cards):
        yaw = seed * 1.37 + (math.pi * k) / num_cards
        # Mix near-horizontal umbrella crown cards and pitched cross-cards for rich 3D volume
        tilt = (0.20 + 0.14 * math.sin(seed + k * 2.1)) if k == 0 else (0.72 + 0.28 * math.cos(seed * 0.9 + k * 1.4))
        ca, sa = math.cos(yaw), math.sin(yaw)
        ct, st = math.cos(tilt), math.sin(tilt)

        jx = math.cos(seed + k * 2.3) * radius_xy * 0.14
        jy = math.sin(seed + k * 2.3) * radius_xy * 0.14
        jz = (k - (num_cards - 1) * 0.5) * radius_z * 0.20

        hw = radius_xy * (0.94 + 0.16 * math.sin(seed * 1.7 + k))
        hh = radius_xy * 0.74 + radius_z * 0.36

        local_corners = [(-hw, -hh), (hw, -hh), (hw, hh), (-hw, hh)]
        pts = []
        for lx, ly in local_corners:
            py_t = ly * ct
            pz_t = ly * st
            wx = cx + jx + lx * ca - py_t * sa
            wy = cy + jy + lx * sa + py_t * ca
            wz = cz + jz + pz_t
            pts.append((wx, wy, wz))

        mb.add_uv_quad(pts, uvs=uv_rect, mat=mat, smooth=False)


def add_curved_trunk(mb, pts_radii, segs=10, mat=None, smooth=True):
    """Loft a smooth organic trunk from a list of `(x, y, z, radius)` tuples."""
    rings = []
    for cx, cy, cz, rad in pts_radii:
        ring = []
        for s in range(segs):
            ang = (2.0 * math.pi * s) / segs
            ring.append((cx + rad * math.cos(ang), cy + rad * math.sin(ang), cz))
        rings.append(ring)
    mb.add_loft(rings, mat=mat, smooth=smooth, cap_start=True, cap_end=True)


# ---------------------------------------------------------------------------
# 1. Palma Real Dominicana (~12.2m tall, multi-tiered natural fronds, min_y == 0)
# ---------------------------------------------------------------------------
def build_palm_royal():
    reset_scene()
    trunk_mat = make_pbr_mat("RoyalPalmTrunk", (0.76, 0.74, 0.69), roughness=0.86)
    crownshaft = make_pbr_mat("RoyalCrownshaft", (0.18, 0.52, 0.16), roughness=0.46)
    frond_mat = make_pbr_mat("RoyalFronds", (0.24, 0.58, 0.17), roughness=0.56, double_sided=True)

    mb = MeshBuilder("PalmRoyal")

    # Iconic Roystonea hispaniolana swollen-belly pale grey trunk with root flare & growth rings
    trunk_pts = [
        (0.00, 0.00, 0.00, 0.48),
        (0.00, 0.00, 0.55, 0.34),
        (0.01, 0.00, 1.40, 0.35),
        (0.02, 0.01, 2.35, 0.33),
        (0.03, 0.01, 3.30, 0.37),
        (0.04, 0.01, 4.20, 0.42),
        (0.05, 0.01, 5.10, 0.41),
        (0.04, 0.02, 6.00, 0.36),
        (0.03, 0.02, 6.95, 0.31),
        (0.02, 0.02, 7.85, 0.27),
        (0.02, 0.02, 8.65, 0.24),
    ]
    add_curved_trunk(mb, trunk_pts, segs=12, mat=trunk_mat, smooth=True)

    # Smooth glossy emerald crownshaft + petiole collar + fruiting/flower spathe cluster
    cs_pts = [
        (0.02, 0.02, 8.60, 0.28),
        (0.02, 0.02, 9.05, 0.26),
        (0.02, 0.02, 9.60, 0.25),
        (0.02, 0.02, 10.30, 0.21),
    ]
    add_curved_trunk(mb, cs_pts, segs=12, mat=crownshaft, smooth=True)
    for fi in range(3):
        ang = (2.0 * math.pi * fi) / 3.0 + 0.4
        mb.add_frustum(0.09, 0.02, 0.55, segments=6, center=(0.02 + 0.28 * math.cos(ang), 0.02 + 0.28 * math.sin(ang), 8.45), rot=(0.35 * math.sin(ang), -0.35 * math.cos(ang), 0), mat=trunk_mat, smooth=True)

    # 24 Multi-tiered arching pinnate fronds across 4 tiers
    crown_origin = (0.02, 0.02, 10.12)
    for i in range(7):
        yaw = (2.0 * math.pi * i) / 7.0
        add_palm_frond(mb, crown_origin, yaw, pitch_start=0.14, length=3.55, droop=2.35, width=0.76, mat=frond_mat, segs=7, roll=0.16 if i % 2 == 0 else -0.14)
    for i in range(7):
        yaw = (2.0 * math.pi * (i + 0.5)) / 7.0
        add_palm_frond(mb, (0.02, 0.02, 10.26), yaw, pitch_start=0.48, length=3.30, droop=1.60, width=0.68, mat=frond_mat, segs=7, roll=-0.14 if i % 2 == 0 else 0.14)
    for i in range(6):
        yaw = (2.0 * math.pi * i) / 6.0 + 0.26
        add_palm_frond(mb, (0.02, 0.02, 10.38), yaw, pitch_start=0.84, length=2.75, droop=0.98, width=0.58, mat=frond_mat, segs=7, roll=0.10 if i % 2 == 0 else -0.10)
    for i in range(4):
        yaw = (2.0 * math.pi * i) / 4.0 + 0.52
        add_palm_frond(mb, (0.02, 0.02, 10.48), yaw, pitch_start=1.18, length=2.05, droop=0.42, width=0.40, mat=frond_mat, segs=6, roll=0.06)

    mb.build_object(
        uv_scale=0.5,
        preserve_winding_mats=("RoyalFronds",),
        preserve_uv_mats=("RoyalFronds",),
        bake_ao=True,
        ao_ground_height=2.2,
        ao_min=0.76,
    )
    export_glb(os.path.join(OUT_DIR, "palm_royal.glb"), vertex_colors=True)


# ---------------------------------------------------------------------------
# 2. Tropical Coconut Palm (~9.2m tall, multi-tiered sweeping fronds, min_y == 0)
# ---------------------------------------------------------------------------
def build_palm_coconut():
    reset_scene()
    trunk_mat = make_pbr_mat("CoconutTrunk", (0.58, 0.48, 0.37), roughness=0.92)
    coco_mat = make_pbr_mat("CoconutCluster", (0.32, 0.36, 0.13), roughness=0.62)
    frond_mat = make_pbr_mat("CoconutFronds", (0.26, 0.60, 0.17), roughness=0.56, double_sided=True)

    mb = MeshBuilder("PalmCoconut")

    # Sweeping coastal coconut trunk with notched growth-scar rings
    trunk_pts = [
        (0.00, 0.00, 0.00, 0.36),
        (0.06, 0.02, 0.45, 0.27),
        (0.16, 0.05, 1.05, 0.24),
        (0.28, 0.09, 1.75, 0.23),
        (0.45, 0.14, 2.55, 0.21),
        (0.66, 0.20, 3.45, 0.20),
        (0.88, 0.26, 4.40, 0.19),
        (1.08, 0.31, 5.40, 0.17),
        (1.25, 0.36, 6.45, 0.16),
        (1.38, 0.39, 7.55, 0.15),
    ]
    add_curved_trunk(mb, trunk_pts, segs=12, mat=trunk_mat, smooth=True)

    # Rich cluster of 8 coconuts tucked under the crown
    cx, cy, cz = 1.38, 0.39, 7.55
    for i in range(8):
        ang = (2.0 * math.pi * i) / 8.0
        rad_off = 0.20 if i % 2 == 0 else 0.24
        z_off = -0.16 if i % 2 == 0 else -0.26
        mb.add_sphere(
            0.135,
            center=(cx + rad_off * math.cos(ang), cy + rad_off * math.sin(ang), cz + z_off),
            scale=(1.0, 1.0, 1.18),
            u_seg=8,
            v_seg=4,
            mat=coco_mat,
            smooth=True,
        )

    # 22 Multi-tiered windswept pinnate fronds
    for i in range(7):
        yaw = (2.0 * math.pi * i) / 7.0
        add_palm_frond(mb, (cx, cy, cz), yaw, pitch_start=0.18, length=3.35, droop=2.40, width=0.68, mat=frond_mat, segs=7, roll=0.16 if i % 2 == 0 else -0.16)
    for i in range(7):
        yaw = (2.0 * math.pi * (i + 0.45)) / 7.0
        add_palm_frond(mb, (cx, cy, cz + 0.10), yaw, pitch_start=0.58, length=3.05, droop=1.55, width=0.62, mat=frond_mat, segs=7, roll=-0.12 if i % 2 == 0 else 0.12)
    for i in range(5):
        yaw = (2.0 * math.pi * i) / 5.0 + 0.32
        add_palm_frond(mb, (cx, cy, cz + 0.18), yaw, pitch_start=0.92, length=2.45, droop=0.92, width=0.52, mat=frond_mat, segs=6, roll=0.08)
    for i in range(3):
        yaw = (2.0 * math.pi * i) / 3.0 + 0.65
        add_palm_frond(mb, (cx, cy, cz + 0.25), yaw, pitch_start=1.22, length=1.85, droop=0.38, width=0.36, mat=frond_mat, segs=6, roll=-0.06)

    mb.build_object(
        uv_scale=0.5,
        preserve_winding_mats=("CoconutFronds",),
        preserve_uv_mats=("CoconutFronds",),
        bake_ao=True,
        ao_ground_height=2.0,
        ao_min=0.76,
    )
    export_glb(os.path.join(OUT_DIR, "palm_coconut.glb"), vertex_colors=True)


# ---------------------------------------------------------------------------
# 3. Street Tree — Dominican Flamboyán (botanical leaf-cluster cards, <=600 tris, <=3 mats)
# ---------------------------------------------------------------------------
def build_street_tree():
    reset_scene()
    bark = make_pbr_mat("FlamboyanBark", (0.44, 0.35, 0.28), roughness=0.92)
    canopy = make_pbr_mat("FlamboyanCanopy", (0.22, 0.56, 0.18), roughness=0.72, double_sided=True)
    blossom = make_pbr_mat("FlamboyanBloom", (1.00, 0.32, 0.10), roughness=0.66, double_sided=True)

    mb = MeshBuilder("StreetTreeFlamboyan")

    # Flared buttress root base & crooked tropical trunk (z=0 to 2.9m)
    trunk_pts = [
        (0.00, 0.00, 0.00, 0.44),
        (0.02, -0.01, 0.65, 0.27),
        (0.07, 0.02, 1.75, 0.22),
        (0.04, 0.03, 2.85, 0.19),
    ]
    add_curved_trunk(mb, trunk_pts, segs=8, mat=bark, smooth=True)

    # 6 Spreading primary tropical umbrella limbs + dual forked twigs + multi-tiered clusters
    branches = [
        (0.05, 2.50, 5.10),
        (1.10, 2.70, 5.35),
        (2.15, 2.40, 5.05),
        (3.20, 2.75, 5.40),
        (4.25, 2.55, 5.20),
        (5.30, 2.45, 5.15),
    ]
    for idx, (ang, reach, top_z) in enumerate(branches):
        ca, sa = math.cos(ang), math.sin(ang)
        mid_x, mid_y = reach * 0.48 * ca, reach * 0.48 * sa
        end_x, end_y = reach * ca, reach * sa
        b_pts = [
            (0.04, 0.03, 2.65, 0.14),
            (mid_x, mid_y, 3.85, 0.095),
            (end_x, end_y, top_z, 0.055),
        ]
        add_curved_trunk(mb, b_pts, segs=6, mat=bark, smooth=True)

        twig_ang = ang + (0.48 if idx % 2 == 0 else -0.48)
        tx = mid_x + 1.45 * math.cos(twig_ang)
        ty = mid_y + 1.45 * math.sin(twig_ang)
        tz = top_z + 0.35
        add_curved_trunk(
            mb,
            [(mid_x, mid_y, 3.85, 0.07), (tx, ty, tz, 0.035)],
            segs=5,
            mat=bark,
            smooth=True,
        )

        # Wide umbrella leaf-cluster sprays along outer limb & fork
        for c_off, rad_xy, rad_z, s_off in (
            ((end_x * 1.08, end_y * 1.08, top_z + 0.32), 1.48, 0.85, 0.0),
            ((end_x * 0.72, end_y * 0.72, top_z + 0.72), 1.38, 0.80, 1.4),
            ((tx, ty, tz + 0.30), 1.28, 0.78, 2.8),
            ((end_x * 0.92 + 0.35 * (-sa), end_y * 0.92 + 0.35 * ca, top_z + 0.50), 1.18, 0.72, 4.1),
        ):
            add_leaf_cluster(mb, c_off, rad_xy, rad_z, canopy, seed=idx * 2.7 + s_off, num_cards=4)

        # Scarlet-orange Flamboyán blossom sprays crowning the umbrella tier
        add_leaf_cluster(mb, (end_x * 0.96, end_y * 0.96, top_z + 1.08), 1.14, 0.64, blossom, seed=idx * 3.1 + 0.7, num_cards=4)
        add_leaf_cluster(mb, (tx * 0.92, ty * 0.92, tz + 0.88), 0.98, 0.56, blossom, seed=idx * 1.9 + 5.2, num_cards=4)

    for cx, cy, cz, rxy, rz, s in (
        (0.0, 0.0, 5.95, 1.70, 0.95, 11.1),
        (0.65, 0.55, 6.20, 1.38, 0.82, 13.4),
        (-0.65, -0.45, 6.15, 1.38, 0.82, 15.8),
    ):
        add_leaf_cluster(mb, (cx, cy, cz), rxy, rz, canopy, seed=s, num_cards=4)

    for cx, cy, cz, rxy, rz, s in (
        (0.18, -0.10, 6.88, 1.30, 0.70, 19.2),
        (-0.45, 0.40, 6.75, 1.10, 0.62, 21.7),
    ):
        add_leaf_cluster(mb, (cx, cy, cz), rxy, rz, blossom, seed=s, num_cards=4)

    mb.build_object(
        uv_scale=0.5,
        preserve_winding_mats=("FlamboyanCanopy", "FlamboyanBloom"),
        preserve_uv_mats=("FlamboyanCanopy", "FlamboyanBloom"),
        bake_ao=True,
        ao_ground_height=2.4,
        ao_min=0.76,
    )
    export_glb(os.path.join(OUT_DIR, "street_tree.glb"), vertex_colors=True)


# ---------------------------------------------------------------------------
# 3b. Dominican Almendro / Caoba Tropical Shade Tree (8.5m tall, multi-tiered crown)
# ---------------------------------------------------------------------------
def build_tree_tropical():
    reset_scene()
    bark = make_pbr_mat("TropicalBark", (0.42, 0.33, 0.25), roughness=0.92)
    foliage_deep = make_pbr_mat("TropicalFoliageDeep", (0.16, 0.44, 0.15), roughness=0.76, double_sided=True)
    foliage_light = make_pbr_mat("TropicalFoliageLight", (0.28, 0.62, 0.21), roughness=0.68, double_sided=True)

    mb = MeshBuilder("TreeTropical")

    # Fluted Caoba / Almendro root flare & sturdy main trunk (z=0 to 3.2m)
    trunk_pts = [
        (0.00, 0.00, 0.00, 0.46),
        (-0.02, 0.01, 0.75, 0.30),
        (0.04, 0.03, 1.95, 0.25),
        (0.02, 0.02, 3.15, 0.21),
    ]
    add_curved_trunk(mb, trunk_pts, segs=9, mat=bark, smooth=True)
    # 3 Root buttress spurs
    for ri in range(3):
        rang = (2.0 * math.pi * ri) / 3.0 + 0.5
        add_curved_trunk(
            mb,
            [(0.34 * math.cos(rang), 0.34 * math.sin(rang), 0.0, 0.14), (0.12 * math.cos(rang), 0.12 * math.sin(rang), 0.85, 0.08)],
            segs=5, mat=bark, smooth=True,
        )

    # Central leader limb rising into upper crown
    add_curved_trunk(
        mb,
        [(0.02, 0.02, 3.05, 0.17), (0.08, -0.05, 5.20, 0.10), (0.04, -0.02, 6.95, 0.05)],
        segs=6,
        mat=bark,
        smooth=True,
    )

    # 5 Ascending primary boughs + dual secondary forks supporting tiered 8.5m shade crown
    boughs = [
        (0.25, 2.15, 4.95),
        (1.50, 2.25, 5.25),
        (2.75, 2.10, 4.90),
        (4.00, 2.30, 5.20),
        (5.25, 2.15, 5.05),
    ]
    for idx, (ang, reach, top_z) in enumerate(boughs):
        ca, sa = math.cos(ang), math.sin(ang)
        mid_x, mid_y = reach * 0.50 * ca, reach * 0.50 * sa
        end_x, end_y = reach * ca, reach * sa
        b_pts = [
            (0.02, 0.02, 2.85, 0.15),
            (mid_x, mid_y, 3.95, 0.11),
            (end_x, end_y, top_z, 0.065),
        ]
        add_curved_trunk(mb, b_pts, segs=6, mat=bark, smooth=True)

        sub_ang = ang + (0.52 if idx % 2 == 0 else -0.52)
        sx = mid_x + 1.50 * math.cos(sub_ang)
        sy = mid_y + 1.50 * math.sin(sub_ang)
        sz = top_z + 0.90
        add_curved_trunk(
            mb,
            [(mid_x, mid_y, 3.95, 0.08), (sx, sy, sz, 0.04)],
            segs=5,
            mat=bark,
            smooth=True,
        )

        # Tier 1: Lower shaded umbrella skirt
        lx, ly = end_x * 1.08, end_y * 1.08
        for pos, rxy, rz, s in (
            ((lx, ly, top_z + 0.10), 1.52, 1.05, 0.3),
            ((lx * 0.65, ly * 0.65, top_z + 0.45), 1.34, 0.95, 1.8),
            ((sx, sy, top_z + 0.30), 1.32, 0.95, 3.1),
            ((lx * 0.88 - 0.55 * sa, ly * 0.88 + 0.55 * ca, top_z - 0.18), 1.22, 0.88, 4.6),
        ):
            add_leaf_cluster(mb, pos, rxy, rz, foliage_deep, seed=idx * 2.9 + s, num_cards=5)

        # Tier 2 & 3: Mid and upper sunlit layered foliage clusters
        for pos, rxy, rz, s in (
            ((lx * 0.78, ly * 0.78, top_z + 1.48), 1.46, 1.00, 6.2),
            ((sx * 0.85, sy * 0.85, sz + 0.68), 1.34, 0.95, 7.7),
            ((lx * 0.48, ly * 0.48, top_z + 2.10), 1.30, 0.92, 9.1),
        ):
            add_leaf_cluster(mb, pos, rxy, rz, foliage_light, seed=idx * 3.3 + s, num_cards=5)

    # Full central upper shade crown reaching ~8.5m height
    for pos, rxy, rz, mat_c, s in (
        ((0.05, -0.04, 6.20), 1.78, 1.12, foliage_deep, 14.2),
        ((0.05, -0.04, 7.25), 1.85, 1.15, foliage_light, 16.5),
        ((0.55, 0.45, 6.95), 1.42, 0.95, foliage_light, 18.9),
        ((-0.55, -0.45, 6.90), 1.42, 0.95, foliage_light, 21.1),
        ((0.0, 0.0, 7.85), 1.35, 0.88, foliage_light, 24.4),
    ):
        add_leaf_cluster(mb, pos, rxy, rz, mat_c, seed=s, num_cards=5)

    mb.build_object(
        uv_scale=0.5,
        preserve_winding_mats=("TropicalFoliageDeep", "TropicalFoliageLight"),
        preserve_uv_mats=("TropicalFoliageDeep", "TropicalFoliageLight"),
        bake_ao=True,
        ao_ground_height=2.5,
        ao_min=0.75,
    )
    export_glb(os.path.join(OUT_DIR, "tree_tropical.glb"), vertex_colors=True)


# ---------------------------------------------------------------------------
# 4. Traffic Light (Cantilevered Street Signal Mast ~6.2m tall, dark unlit lenses, dual-sided)
# ---------------------------------------------------------------------------
def build_traffic_light():
    reset_scene()
    steel = make_pbr_mat("SignalSteel", (0.24, 0.26, 0.28), roughness=0.45, metallic=0.80)
    housing_yellow = make_pbr_mat("SignalHousing", (0.86, 0.64, 0.08), roughness=0.42, metallic=0.15)
    visor_dark = make_pbr_mat("SignalVisor", (0.10, 0.10, 0.11), roughness=0.65)
    # Dark unlit smoked glass lenses (only live active lens glows via traffic.js InstancedMesh)
    red_lens = make_pbr_mat("LensRed", (0.05, 0.05, 0.06), roughness=0.18, emission=None, emission_strength=0.0)
    amber_lens = make_pbr_mat("LensAmber", (0.05, 0.05, 0.06), roughness=0.18, emission=None, emission_strength=0.0)
    green_lens = make_pbr_mat("LensGreen", (0.05, 0.05, 0.06), roughness=0.18, emission=None, emission_strength=0.0)

    mb = MeshBuilder("TrafficLight")

    # Concrete/steel anchor base & tapered vertical mast (6.1m high)
    mb.add_box_z0((0.48, 0.48, 0.22), (0, 0), 0.0, mat=steel)
    mb.add_cylinder_z0(0.14, 0.095, 6.0, xy=(0, 0), z0=0.22, segments=10, mat=steel, smooth=True)
    mb.add_box_z0((0.28, 0.22, 0.48), (-0.18, 0), 1.35, mat=steel)

    # Cantilevered horizontal mast arm extending along +X (4.1m over traffic lane)
    mb.add_frustum(0.08, 0.055, 4.10, segments=10, center=(2.05, 0, 5.75), rot=(0, math.pi / 2, 0), mat=steel, smooth=True)
    mb.add_box((0.95, 0.06, 0.06), center=(0.45, 0, 5.38), rot=(0, -0.62, 0), mat=steel)

    def add_signal_head(cx, cy, cz, dual=True):
        mb.add_box((0.34, 0.28, 0.98), center=(cx, cy, cz), mat=housing_yellow)
        for dz, mat_l in ((0.30, red_lens), (0.0, amber_lens), (-0.30, green_lens)):
            # Front (-Y -> glTF +Z) dark smoked lens + sun visor hood
            mb.add_frustum(0.105, 0.105, 0.04, segments=10, center=(cx, cy - 0.145, cz + dz), rot=(math.pi / 2, 0, 0), mat=mat_l, smooth=True)
            mb.add_box((0.24, 0.16, 0.03), center=(cx, cy - 0.21, cz + dz + 0.11), mat=visor_dark)
            if dual:
                # Back (+Y -> glTF -Z) dark smoked lens + sun visor hood for dual-direction visibility
                mb.add_frustum(0.105, 0.105, 0.04, segments=10, center=(cx, cy + 0.145, cz + dz), rot=(math.pi / 2, 0, 0), mat=mat_l, smooth=True)
                mb.add_box((0.24, 0.16, 0.03), center=(cx, cy + 0.21, cz + dz + 0.11), mat=visor_dark)

    # Overhead cantilevered signal head + secondary mid-arm head (dual-sided) + lower pole head
    add_signal_head(3.75, 0.0, 5.20, dual=True)
    add_signal_head(2.05, 0.0, 5.20, dual=True)
    add_signal_head(0.0, -0.22, 3.25, dual=False)

    mb.build_object(uv_scale=0.8)
    export_glb(os.path.join(OUT_DIR, "traffic_light.glb"))


# ---------------------------------------------------------------------------
# 5. Street Sign (Dominican Urban Street Sign Post ~3.15m tall)
# ---------------------------------------------------------------------------
def build_street_sign():
    reset_scene()
    concrete = make_pbr_mat("SignBaseConcrete", (0.64, 0.63, 0.60), roughness=0.88)
    pole = make_pbr_mat("SignPoleSteel", (0.58, 0.60, 0.62), roughness=0.40, metallic=0.82)
    sign_green = make_pbr_mat("SignBladeGreen", (0.07, 0.42, 0.22), roughness=0.38)
    sign_blue = make_pbr_mat("SignBladeBlue", (0.08, 0.26, 0.56), roughness=0.38)
    sign_white = make_pbr_mat("SignBorderWhite", (0.94, 0.94, 0.92), roughness=0.35)

    mb = MeshBuilder("StreetSign")

    mb.add_cylinder_z0(0.14, 0.11, 0.18, xy=(0, 0), z0=0.0, segments=8, mat=concrete, smooth=False)
    mb.add_cylinder_z0(0.045, 0.042, 2.95, xy=(0, 0), z0=0.15, segments=10, mat=pole, smooth=True)
    mb.add_sphere(0.06, center=(0, 0, 3.12), u_seg=8, v_seg=6, mat=pole, smooth=True)

    mb.add_box_z0((0.88, 0.03, 0.20), (0, 0), 2.58, mat=sign_white)
    mb.add_box_z0((0.84, 0.036, 0.16), (0, 0), 2.60, mat=sign_green)
    mb.add_box_z0((0.03, 0.88, 0.20), (0, 0), 2.82, mat=sign_white)
    mb.add_box_z0((0.036, 0.84, 0.16), (0, 0), 2.84, mat=sign_blue)

    mb.build_object(uv_scale=1.0)
    export_glb(os.path.join(OUT_DIR, "street_sign.glb"))


# ---------------------------------------------------------------------------
# 6. Tinaco (Dominican Rooftop Polyethylene Water Tank on Stand ~2.15m tall)
# ---------------------------------------------------------------------------
def build_tinaco():
    reset_scene()
    concrete = make_pbr_mat("TinacoStand", (0.66, 0.65, 0.62), roughness=0.88)
    poly_blue = make_pbr_mat("TinacoBlue", (0.08, 0.34, 0.72), roughness=0.36, metallic=0.05)
    lid_black = make_pbr_mat("TinacoLid", (0.09, 0.09, 0.10), roughness=0.45)
    pvc_white = make_pbr_mat("PipePVC", (0.88, 0.89, 0.90), roughness=0.42)

    mb = MeshBuilder("Tinaco")

    mb.add_box_z0((1.28, 1.28, 0.12), (0, 0), 0.46, mat=concrete)
    for sx in (-0.48, 0.48):
        mb.add_box_z0((0.20, 1.18, 0.46), (sx, 0), 0.0, mat=concrete)

    tank_rings = [
        (0.0, 0.0, 0.58, 0.56),
        (0.0, 0.0, 0.82, 0.58),
        (0.0, 0.0, 0.94, 0.55),
        (0.0, 0.0, 1.06, 0.58),
        (0.0, 0.0, 1.38, 0.58),
        (0.0, 0.0, 1.50, 0.55),
        (0.0, 0.0, 1.62, 0.57),
        (0.0, 0.0, 1.88, 0.48),
        (0.0, 0.0, 2.02, 0.28),
    ]
    add_curved_trunk(mb, tank_rings, segs=16, mat=poly_blue, smooth=True)

    mb.add_cylinder_z0(0.30, 0.28, 0.12, xy=(0, 0), z0=2.02, segments=14, mat=lid_black, smooth=True)

    mb.add_cylinder_z0(0.028, 0.028, 1.65, xy=(0.62, 0.0), z0=0.0, segments=8, mat=pvc_white, smooth=True)
    mb.add_frustum(0.028, 0.028, 0.22, segments=8, center=(0.52, 0, 1.62), rot=(0, math.pi / 2, 0), mat=pvc_white, smooth=True)
    mb.add_frustum(0.028, 0.028, 0.22, segments=8, center=(0.52, 0, 0.68), rot=(0, math.pi / 2, 0), mat=pvc_white, smooth=True)

    mb.build_object(uv_scale=0.8)
    export_glb(os.path.join(OUT_DIR, "tinaco.glb"))


# ---------------------------------------------------------------------------
# 7. Zona Colonial Wrought-Iron / Weathered Bronze Lamppost (~4.0m tall, min_y == 0)
# ---------------------------------------------------------------------------
def build_colonial_lamp():
    reset_scene()
    iron = make_pbr_mat("ColonialIron", (0.0242, 0.0262, 0.0232), roughness=0.46, metallic=0.68)
    bronze_trim = make_pbr_mat("ColonialBronzeTrim", (0.048, 0.042, 0.032), roughness=0.38, metallic=0.76)
    lantern_glass = make_pbr_mat(
        "ColonialLampGlass",
        (1.00, 0.78, 0.44),
        roughness=0.18,
        emission=(1.00, 0.68, 0.30),
        emission_strength=1.7,
    )

    mb = MeshBuilder("ColonialLamp")

    # Stepped octagonal cast-iron heritage plinth & fluted pedestal (z=0.0 to 0.84m)
    mb.add_cylinder_z0(0.19, 0.175, 0.08, xy=(0, 0), z0=0.00, segments=8, mat=iron, smooth=False)
    mb.add_cylinder_z0(0.165, 0.148, 0.08, xy=(0, 0), z0=0.08, segments=8, mat=bronze_trim, smooth=False)
    mb.add_cylinder_z0(0.142, 0.102, 0.44, xy=(0, 0), z0=0.16, segments=8, mat=iron, smooth=False)
    # Decorative cast-iron pedestal ribs
    for ri in range(8):
        ang = (2.0 * math.pi * ri) / 8.0
        mb.add_box((0.02, 0.02, 0.40), center=(0.12 * math.cos(ang), 0.12 * math.sin(ang), 0.38), rot=(0, -0.09, ang), mat=bronze_trim)
    mb.add_cylinder_z0(0.118, 0.082, 0.14, xy=(0, 0), z0=0.60, segments=12, mat=bronze_trim, smooth=True)
    mb.add_cylinder_z0(0.092, 0.072, 0.08, xy=(0, 0), z0=0.74, segments=12, mat=iron, smooth=True)

    # Slender tapered heritage shaft + decorative collar rings & scroll brackets (z=0.82 to 3.24m)
    mb.add_cylinder_z0(0.068, 0.044, 2.42, xy=(0, 0), z0=0.82, segments=12, mat=iron, smooth=True)
    for cz in (1.45, 2.15, 2.85):
        mb.add_torus_ring(0.056, 0.014, center=(0, 0, cz), major_segs=12, minor_segs=5, mat=bronze_trim, smooth=True)
    mb.add_cylinder_z0(0.098, 0.066, 0.09, xy=(0, 0), z0=3.15, segments=12, mat=bronze_trim, smooth=True)
    # Heritage ladder-rest crossbar + curved S-scroll brackets beneath lantern
    mb.add_box_z0((0.40, 0.028, 0.028), (0, 0), 3.16, mat=iron)
    for sx in (-1, 1):
        mb.add_sphere(0.026, center=(sx * 0.20, 0, 3.20), u_seg=6, v_seg=4, mat=bronze_trim, smooth=True)
        mb.add_box((0.022, 0.022, 0.22), center=(sx * 0.11, 0, 3.06), rot=(0, sx * 0.65, 0), mat=iron)

    # Hexagonal colonial carriage lantern cage with beveled frame rings (z=3.24 to 3.76m)
    mb.add_cylinder_z0(0.095, 0.150, 0.06, xy=(0, 0), z0=3.24, segments=6, mat=iron, smooth=False)
    mb.add_cylinder_z0(0.098, 0.154, 0.42, xy=(0, 0), z0=3.30, segments=6, mat=lantern_glass, smooth=False)
    mb.add_cylinder_z0(0.160, 0.160, 0.03, xy=(0, 0), z0=3.50, segments=6, mat=bronze_trim, smooth=False)
    for i in range(6):
        ang = (2.0 * math.pi * i) / 6.0
        ca, sa = math.cos(ang), math.sin(ang)
        mb.add_box((0.020, 0.020, 0.45), center=(0.146 * ca, 0.146 * sa, 3.52), rot=(0.0, 0.0, ang), mat=iron)

    # Stepped hexagonal colonial pagoda roof cap & finial reaching 4.00m
    mb.add_cylinder_z0(0.22, 0.168, 0.05, xy=(0, 0), z0=3.72, segments=6, mat=iron, smooth=False)
    mb.add_cylinder_z0(0.168, 0.055, 0.13, xy=(0, 0), z0=3.77, segments=6, mat=iron, smooth=False)
    mb.add_cylinder_z0(0.060, 0.020, 0.06, xy=(0, 0), z0=3.90, segments=6, mat=bronze_trim, smooth=False)
    mb.add_sphere(0.028, center=(0, 0, 3.97), u_seg=8, v_seg=5, mat=bronze_trim, smooth=True)

    mb.build_object(uv_scale=0.8, bake_ao=True, ao_skip_mats=("ColonialLampGlass",), ao_ground_height=0.8)
    export_glb(os.path.join(OUT_DIR, "colonial_lamp.glb"), vertex_colors=True)


# ---------------------------------------------------------------------------
# 8. Zona Colonial Cast-Iron Bollard (~0.85m tall, radius ~0.12m, min_y == 0)
# ---------------------------------------------------------------------------
def build_bollard():
    reset_scene()
    iron = make_pbr_mat("BollardIron", (0.08, 0.085, 0.095), roughness=0.46, metallic=0.76)

    mb = MeshBuilder("ColonialBollard")
    mb.add_cylinder_z0(0.12, 0.115, 0.05, xy=(0, 0), z0=0.00, segments=12, mat=iron, smooth=True)
    mb.add_cylinder_z0(0.10, 0.084, 0.62, xy=(0, 0), z0=0.05, segments=12, mat=iron, smooth=True)
    mb.add_cylinder_z0(0.106, 0.106, 0.04, xy=(0, 0), z0=0.22, segments=12, mat=iron, smooth=True)
    mb.add_cylinder_z0(0.102, 0.095, 0.05, xy=(0, 0), z0=0.63, segments=12, mat=iron, smooth=True)
    mb.add_dome(0.088, 0.10, center_z0=(0, 0, 0.68), u_seg=12, rings=4, mat=iron, smooth=True)
    mb.add_sphere(0.035, center=(0, 0, 0.815), u_seg=8, v_seg=5, mat=iron, smooth=True)

    mb.build_object(uv_scale=1.0)
    export_glb(os.path.join(OUT_DIR, "bollard.glb"))


# ---------------------------------------------------------------------------
# 9. Zona Colonial Café Terrace (~2.2m x 2.2m, chairs at glTF (±0.68, 0.46, 0) facing inward)
# ---------------------------------------------------------------------------
def build_cafe_terrace():
    reset_scene()
    iron = make_pbr_mat("CafeIron", (0.11, 0.12, 0.13), roughness=0.42, metallic=0.78)
    wood = make_pbr_mat("CafeWood", (0.48, 0.31, 0.18), roughness=0.58)
    umbrella = make_pbr_mat("CafeUmbrella", (0.93, 0.89, 0.80), roughness=0.72, double_sided=True)
    ceramic = make_pbr_mat("CafePorcelain", (0.96, 0.95, 0.92), roughness=0.22)

    mb = MeshBuilder("CafeTerrace")

    # Central round bistro table with cast-iron quad-claw pedestal & brass collar (z=0..0.755)
    for fi in range(4):
        ang = (math.pi * 0.5 * fi) + math.pi * 0.25
        mb.add_box((0.28, 0.045, 0.04), center=(0.14 * math.cos(ang), 0.14 * math.sin(ang), 0.02), rot=(0, 0, ang), mat=iron)
    mb.add_cylinder_z0(0.14, 0.08, 0.08, xy=(0, 0), z0=0.02, segments=10, mat=iron, smooth=True)
    mb.add_cylinder_z0(0.036, 0.030, 0.64, xy=(0, 0), z0=0.08, segments=10, mat=iron, smooth=True)
    mb.add_cylinder_z0(0.46, 0.45, 0.035, xy=(0, 0), z0=0.72, segments=16, mat=wood, smooth=True)
    # Espresso cups & saucers on table
    for sx in (-1, 1):
        mb.add_cylinder_z0(0.065, 0.045, 0.014, xy=(sx * 0.24, 0.05 * sx), z0=0.755, segments=10, mat=ceramic, smooth=True)
        mb.add_cylinder_z0(0.026, 0.032, 0.048, xy=(sx * 0.24, 0.05 * sx), z0=0.768, segments=10, mat=ceramic, smooth=True)

    # Market umbrella pole, wooden underside radial ribs & 10-panel scalloped canopy
    mb.add_cylinder_z0(0.024, 0.022, 1.64, xy=(0, 0), z0=0.74, segments=8, mat=wood, smooth=True)
    mb.add_cylinder_z0(1.12, 0.12, 0.40, xy=(0, 0), z0=1.98, segments=10, mat=umbrella, smooth=False, cap_ends=False)
    mb.add_cylinder_z0(1.12, 1.12, 0.13, xy=(0, 0), z0=1.85, segments=10, mat=umbrella, smooth=False, cap_ends=False)
    for ri in range(5):
        ang = (math.pi * ri) / 5.0
        mb.add_box((2.16, 0.016, 0.018), center=(0, 0, 2.02), rot=(0, 0, ang), mat=wood)
    mb.add_sphere(0.048, center=(0, 0, 2.40), u_seg=8, v_seg=5, mat=wood, smooth=True)

    # Two bistro chairs centered at local Blender (±0.68, 0.0), seat top z=0.46 -> glTF (±0.68, 0.46, 0), facing inward
    for sx in (-1, 1):
        cx = sx * 0.68
        for lx in (-0.16, 0.16):
            for ly in (-0.16, 0.16):
                mb.add_cylinder_z0(0.016, 0.014, 0.43, xy=(cx + lx, ly), z0=0.00, segments=6, mat=iron, smooth=True)
        # Cross stretcher bars under seat
        mb.add_box_z0((0.32, 0.02, 0.02), (cx, 0.0), 0.18, mat=iron)
        mb.add_box_z0((0.02, 0.32, 0.02), (cx, 0.0), 0.18, mat=iron)
        # Slatted wooden bistro seat pad with top at z=0.46m
        mb.add_box_z0((0.38, 0.38, 0.03), (cx, 0.0), 0.43, mat=wood)
        back_x = cx + sx * 0.18
        for ly in (-0.16, 0.16):
            mb.add_cylinder_z0(0.016, 0.014, 0.42, xy=(back_x, ly), z0=0.44, segments=6, mat=iron, smooth=True)
        mb.add_box_z0((0.03, 0.36, 0.085), (back_x, 0.0), 0.77, mat=wood)
        mb.add_box_z0((0.022, 0.34, 0.035), (back_x, 0.0), 0.60, mat=iron)
        mb.add_box_z0((0.018, 0.018, 0.32), (back_x, 0.0), 0.46, mat=iron)

    mb.build_object(uv_scale=0.8)
    export_glb(os.path.join(OUT_DIR, "cafe_terrace.glb"))


def build_all():
    builders = [
        build_palm_royal,
        build_palm_coconut,
        build_street_tree,
        build_tree_tropical,
        build_traffic_light,
        build_street_sign,
        build_tinaco,
        build_colonial_lamp,
        build_bollard,
        build_cafe_terrace,
    ]
    for fn in builders:
        print(f"Building {fn.__name__}...")
        fn()


if __name__ == "__main__":
    build_all()
