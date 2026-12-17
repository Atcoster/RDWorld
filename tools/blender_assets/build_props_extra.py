r"""
build_props_extra.py — Generates 12 additional Dominican street, plaza, foliage & rooftop prop GLBs.
Run via:
  blender --background --python tools/blender_assets/build_props_extra.py

Outputs (all Y-up, +Z forward, metric 1:1, minY == 0):
- assets/props/trash_bin.glb
- assets/props/hydrant.glb
- assets/props/parked_moto.glb
- assets/props/street_barrier.glb
- assets/props/manhole_cover.glb
- assets/props/cafe_umbrella_set.glb
- assets/props/historic_railing.glb
- assets/props/colonial_tree_oak.glb
- assets/props/bus_stop_shelter.glb
- assets/props/utility_box.glb
- assets/props/rooftop_ac_dish.glb
- assets/props/market_stall.glb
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
from build_props import add_curved_trunk, add_leaf_cluster

OUT_DIR = os.path.join(ASSETS_DIR, "props")


# ---------------------------------------------------------------------------
# 1. Municipal Trash Bin (~1.04m tall, < 400 tris, minY == 0)
# ---------------------------------------------------------------------------
def build_trash_bin():
    reset_scene()
    iron = make_pbr_mat("BinIron", (0.04, 0.045, 0.042), roughness=0.52, metallic=0.68)
    body_green = make_pbr_mat("BinGreen", (0.05, 0.18, 0.09), roughness=0.58, metallic=0.18)
    liner = make_pbr_mat("BinLiner", (0.03, 0.03, 0.035), roughness=0.78)

    mb = MeshBuilder("TrashBin")
    # Anchor base flange & vertical support post
    mb.add_cylinder_z0(0.16, 0.15, 0.04, xy=(0, 0), z0=0.00, segments=8, mat=iron, smooth=False)
    mb.add_cylinder_z0(0.05, 0.05, 0.24, xy=(0, 0), z0=0.04, segments=8, mat=iron, smooth=True)
    # Octagonal ribbed municipal bin drum (z=0.24..0.82)
    mb.add_cylinder_z0(0.20, 0.22, 0.56, xy=(0, 0), z0=0.24, segments=8, mat=body_green, smooth=False)
    mb.add_cylinder_z0(0.23, 0.23, 0.04, xy=(0, 0), z0=0.78, segments=8, mat=iron, smooth=False)
    mb.add_cylinder_z0(0.19, 0.19, 0.03, xy=(0, 0), z0=0.80, segments=8, mat=liner, smooth=False)
    # Two side hood struts & domed rain cap (z=0.82..1.04)
    for sx in (-1, 1):
        mb.add_box_z0((0.03, 0.04, 0.16), (sx * 0.19, 0.0), 0.80, mat=iron)
    mb.add_cylinder_z0(0.24, 0.08, 0.10, xy=(0, 0), z0=0.95, segments=8, mat=iron, smooth=False)

    mb.build_object(uv_scale=1.0)
    export_glb(os.path.join(OUT_DIR, "trash_bin.glb"))


# ---------------------------------------------------------------------------
# 2. Fire Hydrant (~0.82m tall, < 400 tris, minY == 0)
# ---------------------------------------------------------------------------
def build_hydrant():
    reset_scene()
    red_paint = make_pbr_mat("HydrantRed", (0.64, 0.05, 0.04), roughness=0.42, metallic=0.18)
    brass_cap = make_pbr_mat("HydrantBrass", (0.68, 0.52, 0.12), roughness=0.34, metallic=0.78)
    base_iron = make_pbr_mat("HydrantBase", (0.12, 0.12, 0.13), roughness=0.62, metallic=0.65)

    mb = MeshBuilder("Hydrant")
    mb.add_cylinder_z0(0.16, 0.15, 0.06, xy=(0, 0), z0=0.00, segments=8, mat=base_iron, smooth=False)
    mb.add_cylinder_z0(0.115, 0.105, 0.52, xy=(0, 0), z0=0.06, segments=10, mat=red_paint, smooth=True)
    # Shoulder flange & domed bonnet
    mb.add_cylinder_z0(0.135, 0.130, 0.05, xy=(0, 0), z0=0.56, segments=10, mat=red_paint, smooth=False)
    mb.add_cylinder_z0(0.120, 0.045, 0.13, xy=(0, 0), z0=0.61, segments=10, mat=red_paint, smooth=True)
    # Top operating nut
    mb.add_cylinder_z0(0.032, 0.030, 0.08, xy=(0, 0), z0=0.74, segments=6, mat=brass_cap, smooth=False)
    # Side hose nozzles (left/right) + front pumper nozzle (-Y)
    for sx in (-1, 1):
        mb.add_frustum(0.045, 0.045, 0.10, segments=8, center=(sx * 0.13, 0.0, 0.44), rot=(0, math.pi / 2, 0), mat=red_paint)
        mb.add_frustum(0.050, 0.048, 0.04, segments=6, center=(sx * 0.18, 0.0, 0.44), rot=(0, math.pi / 2, 0), mat=brass_cap)
    mb.add_frustum(0.060, 0.060, 0.10, segments=8, center=(0.0, -0.13, 0.40), rot=(math.pi / 2, 0, 0), mat=red_paint)
    mb.add_frustum(0.065, 0.062, 0.04, segments=6, center=(0.0, -0.18, 0.40), rot=(math.pi / 2, 0, 0), mat=brass_cap)

    mb.build_object(uv_scale=1.0)
    export_glb(os.path.join(OUT_DIR, "hydrant.glb"))


# ---------------------------------------------------------------------------
# 3. Parked Dominican Motoconcho / Pasola (~1.76m long, < 400 tris, minY == 0)
# ---------------------------------------------------------------------------
def build_parked_moto():
    reset_scene()
    tire = make_pbr_mat("MotoTire", (0.035, 0.035, 0.038), roughness=0.86)
    steel = make_pbr_mat("MotoSteel", (0.38, 0.40, 0.42), roughness=0.35, metallic=0.82)
    paint = make_pbr_mat("MotoPaintRed", (0.58, 0.06, 0.05), roughness=0.32, coat=0.5)
    seat = make_pbr_mat("MotoSeat", (0.045, 0.045, 0.05), roughness=0.72)
    headlight = make_pbr_mat("MotoHeadlight", (0.95, 0.92, 0.80), roughness=0.18, emission=(1.0, 0.9, 0.7), emission_strength=0.4)

    mb = MeshBuilder("ParkedMoto")
    # Front (-Y = -0.58) & Rear (+Y = +0.58) wheels resting strictly at z=0.0
    for wy in (-0.58, 0.58):
        mb.add_frustum(0.25, 0.25, 0.085, segments=10, center=(0.0, wy, 0.25), rot=(0, math.pi / 2, 0), mat=tire, smooth=True)
        mb.add_frustum(0.15, 0.15, 0.092, segments=8, center=(0.0, wy, 0.25), rot=(0, math.pi / 2, 0), mat=steel, smooth=False)

    # Engine block, exhaust muffler & kickstand touching ground z=0
    mb.add_box_z0((0.22, 0.34, 0.26), (0.0, 0.04), 0.22, mat=steel)
    mb.add_frustum(0.045, 0.035, 0.62, segments=6, center=(0.14, 0.34, 0.28), rot=(math.pi / 2 - 0.12, 0, 0), mat=steel)
    mb.add_box((0.028, 0.028, 0.28), center=(-0.13, 0.08, 0.135), rot=(0.25, 0.38, 0.0), mat=steel)

    # Swingarm, frame backbone, fuel tank & rear mudguard
    mb.add_box_z0((0.16, 0.72, 0.12), (0.0, 0.12), 0.44, mat=steel)
    mb.add_box((0.24, 0.38, 0.18), center=(0.0, -0.18, 0.68), rot=(-0.12, 0, 0), mat=paint)
    mb.add_box((0.20, 0.34, 0.06), center=(0.0, 0.56, 0.54), rot=(0.28, 0, 0), mat=paint)

    # Padded two-up seat
    mb.add_box((0.23, 0.56, 0.10), center=(0.0, 0.24, 0.68), rot=(-0.05, 0, 0), mat=seat)

    # Front fork, handlebars, grips & headlight (-Y forward)
    mb.add_box((0.14, 0.07, 0.64), center=(0.0, -0.45, 0.56), rot=(-0.34, 0, 0), mat=steel)
    mb.add_box((0.64, 0.035, 0.035), center=(0.0, -0.34, 0.90), mat=steel)
    mb.add_frustum(0.075, 0.065, 0.08, segments=8, center=(0.0, -0.44, 0.80), rot=(math.pi / 2, 0, 0), mat=headlight)

    mb.build_object(uv_scale=1.0)
    export_glb(os.path.join(OUT_DIR, "parked_moto.glb"))


# ---------------------------------------------------------------------------
# 4. Street Crowd / Traffic Barrier (~2.0m x 1.05m, < 400 tris, minY == 0)
# ---------------------------------------------------------------------------
def build_street_barrier():
    reset_scene()
    galv = make_pbr_mat("BarrierGalvanized", (0.48, 0.49, 0.47), roughness=0.40, metallic=0.78)
    stripe = make_pbr_mat("BarrierYellow", (0.76, 0.54, 0.04), roughness=0.45, metallic=0.15)

    mb = MeshBuilder("StreetBarrier")
    # 2 bridge feet resting cleanly at z=0.0
    for sx in (-0.82, 0.82):
        mb.add_box_z0((0.05, 0.44, 0.035), (sx, 0.0), 0.00, mat=galv)
        mb.add_cylinder_z0(0.022, 0.022, 1.02, xy=(sx, 0.0), z0=0.035, segments=6, mat=galv)
    # Top & bottom horizontal rails
    mb.add_frustum(0.022, 0.022, 1.96, segments=6, center=(0.0, 0.0, 1.03), rot=(0, math.pi / 2, 0), mat=stripe)
    mb.add_frustum(0.020, 0.020, 1.96, segments=6, center=(0.0, 0.0, 0.24), rot=(0, math.pi / 2, 0), mat=galv)
    # Side vertical frame bars & 5 interior pickets
    for px in (-0.98, -0.56, -0.28, 0.0, 0.28, 0.56, 0.98):
        z_bot = 0.24 if abs(px) < 0.9 else 0.24
        mb.add_cylinder_z0(0.014 if abs(px) < 0.9 else 0.022, 0.014 if abs(px) < 0.9 else 0.022, 0.79, xy=(px, 0.0), z0=z_bot, segments=6, mat=galv)

    mb.build_object(uv_scale=1.0)
    export_glb(os.path.join(OUT_DIR, "street_barrier.glb"))


# ---------------------------------------------------------------------------
# 5. Cast-Iron Street Manhole Cover (~0.84m dia, < 400 tris, minY == 0)
# ---------------------------------------------------------------------------
def build_manhole_cover():
    reset_scene()
    frame_iron = make_pbr_mat("ManholeFrame", (0.06, 0.062, 0.065), roughness=0.68, metallic=0.72)
    lid_iron = make_pbr_mat("ManholeLid", (0.09, 0.092, 0.096), roughness=0.60, metallic=0.76)

    mb = MeshBuilder("ManholeCover")
    mb.add_cylinder_z0(0.42, 0.41, 0.024, xy=(0, 0), z0=0.000, segments=14, mat=frame_iron, smooth=False)
    mb.add_cylinder_z0(0.35, 0.35, 0.030, xy=(0, 0), z0=0.000, segments=14, mat=lid_iron, smooth=False)
    # Raised traction cross ribs
    mb.add_box_z0((0.56, 0.03, 0.006), (0.0, 0.0), 0.030, mat=frame_iron)
    mb.add_box_z0((0.03, 0.56, 0.006), (0.0, 0.0), 0.030, mat=frame_iron)

    mb.build_object(uv_scale=1.2)
    export_glb(os.path.join(OUT_DIR, "manhole_cover.glb"))


# ---------------------------------------------------------------------------
# 6. Café Conde Umbrella & Bistro Set (~2.35m wide, < 400 tris, minY == 0)
# ---------------------------------------------------------------------------
def build_cafe_umbrella_set():
    reset_scene()
    iron = make_pbr_mat("UmbrellaIron", (0.032, 0.032, 0.035), roughness=0.46, metallic=0.75)
    wood = make_pbr_mat("UmbrellaWood", (0.28, 0.16, 0.08), roughness=0.62)
    canvas = make_pbr_mat("UmbrellaCanvas", (0.68, 0.58, 0.44), roughness=0.78, double_sided=True)
    trim = make_pbr_mat("UmbrellaTrim", (0.48, 0.12, 0.08), roughness=0.74, double_sided=True)

    mb = MeshBuilder("CafeUmbrellaSet")
    # Bistro pedestal & tabletop (z=0.74)
    mb.add_cylinder_z0(0.22, 0.16, 0.035, xy=(0, 0), z0=0.00, segments=8, mat=iron, smooth=False)
    mb.add_cylinder_z0(0.030, 0.026, 0.70, xy=(0, 0), z0=0.035, segments=6, mat=iron, smooth=True)
    mb.add_cylinder_z0(0.46, 0.46, 0.035, xy=(0, 0), z0=0.72, segments=12, mat=wood, smooth=False)
    # Center timber pole & octagonal beige/tan canvas patio umbrella (matches Café Conde)
    mb.add_cylinder_z0(0.022, 0.020, 1.66, xy=(0, 0), z0=0.74, segments=6, mat=wood, smooth=True)
    mb.add_cylinder_z0(1.18, 0.10, 0.42, xy=(0, 0), z0=1.98, segments=8, mat=canvas, smooth=False, cap_ends=False)
    mb.add_cylinder_z0(1.18, 1.18, 0.14, xy=(0, 0), z0=1.84, segments=8, mat=trim, smooth=False, cap_ends=False)
    # Two café chairs at (±0.68, 0) facing inward
    for sx in (-1, 1):
        cx = sx * 0.68
        for lx in (-0.16, 0.16):
            for ly in (-0.16, 0.16):
                mb.add_cylinder_z0(0.015, 0.013, 0.43, xy=(cx + lx, ly), z0=0.00, segments=4, mat=iron, smooth=False)
        mb.add_box_z0((0.38, 0.38, 0.03), (cx, 0.0), 0.43, mat=wood)
        bx = cx + sx * 0.18
        for ly in (-0.16, 0.16):
            mb.add_cylinder_z0(0.015, 0.013, 0.40, xy=(bx, ly), z0=0.44, segments=4, mat=iron, smooth=False)
        mb.add_box_z0((0.03, 0.36, 0.08), (bx, 0.0), 0.76, mat=wood)

    mb.build_object(uv_scale=0.8)
    export_glb(os.path.join(OUT_DIR, "cafe_umbrella_set.glb"))


# ---------------------------------------------------------------------------
# 7. Historic Parque Colón Wrought-Iron Railing (2.0m module, < 400 tris, minY == 0)
# ---------------------------------------------------------------------------
def build_historic_railing():
    reset_scene()
    stone = make_pbr_mat("RailingPlinthStone", (0.58, 0.52, 0.42), roughness=0.86)
    iron = make_pbr_mat("RailingIron", (0.026, 0.028, 0.026), roughness=0.48, metallic=0.68)

    mb = MeshBuilder("HistoricRailing")
    # Coral limestone curb plinth (z=0.0..0.34m)
    mb.add_box_z0((2.00, 0.26, 0.34), (0.0, 0.0), 0.00, mat=stone)
    # End stone/iron posts with ball finials
    for sx in (-0.94, 0.94):
        mb.add_box_z0((0.08, 0.08, 0.80), (sx, 0.0), 0.34, mat=iron)
        mb.add_sphere(0.055, center=(sx, 0.0, 1.18), u_seg=6, v_seg=4, mat=iron, smooth=True)
    # Top & bottom wrought-iron horizontal bars
    mb.add_box_z0((1.92, 0.04, 0.035), (0.0, 0.0), 0.42, mat=iron)
    mb.add_box_z0((1.92, 0.04, 0.035), (0.0, 0.0), 1.00, mat=iron)
    # 7 vertical spear pickets
    for i in range(7):
        px = -0.66 + i * 0.22
        mb.add_box_z0((0.022, 0.022, 0.72), (px, 0.0), 0.34, mat=iron)
        mb.add_cylinder_z0(0.022, 0.002, 0.08, xy=(px, 0.0), z0=1.06, segments=4, mat=iron, smooth=False)

    mb.build_object(uv_scale=0.8)
    export_glb(os.path.join(OUT_DIR, "historic_railing.glb"))


# ---------------------------------------------------------------------------
# 8. Colonial Laurel / Oak Shade Tree (~8.4m tall, multi-branch + organic leaf-cluster canopy)
# ---------------------------------------------------------------------------
def build_colonial_tree_oak():
    reset_scene()
    # Material names match `propAssets.ts` regex: /Bark|Trunk/i and /Canopy|Foliage|Bloom/i
    bark = make_pbr_mat("OakBark", (0.24, 0.17, 0.12), roughness=0.92)
    canopy_deep = make_pbr_mat("OakCanopyDeep", (0.10, 0.34, 0.11), roughness=0.76, double_sided=True)
    canopy_light = make_pbr_mat("OakFoliageLight", (0.20, 0.50, 0.16), roughness=0.68, double_sided=True)

    mb = MeshBuilder("ColonialTreeOak")

    # Flared root buttresses & sturdy gnarled colonial laurel trunk (z=0..3.1m)
    trunk_pts = [
        (0.00, 0.00, 0.00, 0.50),
        (-0.03, 0.02, 0.70, 0.33),
        (0.04, 0.03, 1.85, 0.26),
        (0.02, -0.02, 3.05, 0.22),
    ]
    add_curved_trunk(mb, trunk_pts, segs=9, mat=bark, smooth=True)
    for ri in range(4):
        rang = (2.0 * math.pi * ri) / 4.0 + 0.3
        add_curved_trunk(
            mb,
            [(0.38 * math.cos(rang), 0.38 * math.sin(rang), 0.0, 0.15), (0.14 * math.cos(rang), 0.14 * math.sin(rang), 0.90, 0.08)],
            segs=5, mat=bark, smooth=True,
        )

    # Central leader rising into upper laurel dome
    add_curved_trunk(
        mb,
        [(0.02, -0.02, 2.95, 0.17), (0.06, 0.04, 5.10, 0.10), (-0.02, 0.02, 6.85, 0.05)],
        segs=6,
        mat=bark,
        smooth=True,
    )

    # 6 Wide spreading asymmetric primary limbs + forked secondary boughs + multi-tiered leaf-cluster cards
    boughs = [
        (0.18, 2.60, 5.10),
        (1.22, 2.80, 5.35),
        (2.28, 2.45, 4.95),
        (3.32, 2.85, 5.45),
        (4.36, 2.55, 5.15),
        (5.40, 2.65, 5.25),
    ]
    for idx, (ang, reach, top_z) in enumerate(boughs):
        ca, sa = math.cos(ang), math.sin(ang)
        mid_x, mid_y = reach * 0.48 * ca, reach * 0.48 * sa
        end_x, end_y = reach * ca, reach * sa
        add_curved_trunk(
            mb,
            [(0.02, -0.02, 2.85, 0.15), (mid_x, mid_y, 3.95, 0.10), (end_x, end_y, top_z, 0.06)],
            segs=5,
            mat=bark,
            smooth=True,
        )
        sub_ang = ang + (0.54 if idx % 2 == 0 else -0.50)
        sx = mid_x + 1.55 * math.cos(sub_ang)
        sy = mid_y + 1.55 * math.sin(sub_ang)
        sz = top_z + 0.65
        add_curved_trunk(
            mb,
            [(mid_x, mid_y, 3.95, 0.075), (sx, sy, sz, 0.035)],
            segs=4,
            mat=bark,
            smooth=True,
        )

        # Tiered lower shaded & upper sunlit organic intersecting leaf cards
        add_leaf_cluster(mb, (end_x * 1.06, end_y * 1.06, top_z + 0.12), 1.72, 1.12, canopy_deep, seed=idx * 2.3 + 0.4, num_cards=5)
        add_leaf_cluster(mb, (sx, sy, sz + 0.08), 1.54, 1.02, canopy_deep, seed=idx * 2.9 + 1.7, num_cards=5)
        add_leaf_cluster(mb, (end_x * 0.68, end_y * 0.68, top_z + 0.78), 1.60, 1.00, canopy_light, seed=idx * 3.1 + 3.2, num_cards=5)
        add_leaf_cluster(mb, (sx * 0.85, sy * 0.85, sz + 0.92), 1.44, 0.94, canopy_light, seed=idx * 1.7 + 4.8, num_cards=5)

    # Full central rounded colonial canopy tiers (~8.5m top)
    for pos, rxy, rz, mat_c, seed in (
        ((0.05, -0.04, 6.05), 2.02, 1.20, canopy_deep, 12.1),
        ((0.12, 0.08, 7.20), 1.92, 1.18, canopy_light, 15.6),
        ((-0.75, 0.55, 6.90), 1.60, 1.00, canopy_light, 18.4),
        ((0.75, -0.50, 6.80), 1.60, 1.00, canopy_light, 20.9),
        ((0.0, 0.0, 7.80), 1.48, 0.90, canopy_light, 24.7),
    ):
        add_leaf_cluster(mb, pos, rxy, rz, mat_c, seed=seed, num_cards=5)

    mb.build_object(
        uv_scale=0.5,
        preserve_winding_mats=("OakCanopyDeep", "OakFoliageLight"),
        preserve_uv_mats=("OakCanopyDeep", "OakFoliageLight"),
        bake_ao=True,
        ao_ground_height=2.5,
        ao_min=0.75,
    )
    export_glb(os.path.join(OUT_DIR, "colonial_tree_oak.glb"), vertex_colors=True)


# ---------------------------------------------------------------------------
# 9. OMSA Urban Bus Stop Shelter (~3.45m x 1.50m x 2.70m, minY == 0)
# ---------------------------------------------------------------------------
def build_bus_stop_shelter():
    reset_scene()
    steel = make_pbr_mat("ShelterSteel", (0.12, 0.14, 0.16), roughness=0.40, metallic=0.78)
    omsa_blue = make_pbr_mat("ShelterOmsaBlue", (0.04, 0.22, 0.56), roughness=0.36)
    omsa_green = make_pbr_mat("ShelterOmsaGreen", (0.06, 0.44, 0.18), roughness=0.36)
    glass = make_pbr_mat("ShelterGlass", (0.55, 0.72, 0.80), roughness=0.12, alpha=0.42, double_sided=True)
    bench = make_pbr_mat("ShelterBench", (0.34, 0.36, 0.38), roughness=0.48, metallic=0.68)
    lightbox = make_pbr_mat("ShelterLightbox", (0.94, 0.92, 0.84), roughness=0.25, emission=(0.95, 0.90, 0.78), emission_strength=0.6)

    mb = MeshBuilder("BusStopShelter")
    # Bolted steel base plates & 3 vertical structural columns at z=0.0
    for px in (-1.35, 0.0, 1.35):
        mb.add_box_z0((0.20, 0.20, 0.04), (px, 0.55), 0.00, mat=steel)
        mb.add_box_z0((0.08, 0.08, 2.38), (px, 0.55), 0.00, mat=steel)
    # Rear tempered glass windbreak panels with top/bottom clamp rails
    mb.add_box_z0((2.64, 0.025, 1.85), (0.0, 0.55), 0.32, mat=glass)
    mb.add_box_z0((2.70, 0.05, 0.05), (0.0, 0.55), 0.30, mat=steel)
    mb.add_box_z0((2.70, 0.05, 0.05), (0.0, 0.55), 2.15, mat=steel)
    # Side backlit ad/route map lightbox display case (+X side)
    mb.add_box_z0((0.20, 0.20, 0.04), (1.42, -0.45), 0.00, mat=steel)
    mb.add_box_z0((0.12, 1.18, 2.38), (1.42, 0.0), 0.00, mat=steel)
    mb.add_box_z0((0.15, 0.94, 1.66), (1.42, 0.0), 0.38, mat=lightbox)
    # Cantilevered arched roof ribs + sloped canopy + OMSA blue fascia
    for rx in (-1.35, 0.0, 1.35):
        mb.add_box((0.07, 1.44, 0.10), center=(rx, -0.05, 2.36), rot=(-0.05, 0, 0), mat=steel)
    mb.add_box((3.28, 1.48, 0.08), center=(0.0, -0.05, 2.44), rot=(-0.05, 0, 0), mat=steel)
    mb.add_box((3.30, 0.11, 0.13), center=(0.0, -0.76, 2.47), mat=omsa_blue)
    # Slatted perforated metal bench with backrest & 3 armrests (z=0.46)
    for si in range(3):
        mb.add_box_z0((1.92, 0.11, 0.04), (-0.20, 0.14 + si * 0.13), 0.42, mat=bench)
    mb.add_box((1.92, 0.04, 0.30), center=(-0.20, 0.46, 0.62), rot=(0.14, 0, 0), mat=bench)
    for lx in (-0.98, 0.0, 0.58):
        if lx != 0.0:
            mb.add_box_z0((0.06, 0.34, 0.42), (lx, 0.28), 0.00, mat=steel)
        mb.add_box_z0((0.04, 0.36, 0.16), (lx, 0.28), 0.46, mat=steel)
    # Side OMSA bus stop totem post with route header
    mb.add_cylinder_z0(0.08, 0.08, 0.04, xy=(-1.62, -0.35), z0=0.00, segments=8, mat=steel)
    mb.add_cylinder_z0(0.042, 0.040, 2.70, xy=(-1.62, -0.35), z0=0.00, segments=8, mat=steel, smooth=True)
    mb.add_box_z0((0.38, 0.06, 0.54), (-1.62, -0.35), 2.14, mat=omsa_green)
    mb.add_box_z0((0.36, 0.07, 0.14), (-1.62, -0.35), 2.52, mat=omsa_blue)

    mb.build_object(uv_scale=0.8)
    export_glb(os.path.join(OUT_DIR, "bus_stop_shelter.glb"))


# ---------------------------------------------------------------------------
# 10. Sidewalk Electrical / Telecom Utility Box (~0.9m x 0.6m x 1.42m, < 400 tris, minY == 0)
# ---------------------------------------------------------------------------
def build_utility_box():
    reset_scene()
    concrete = make_pbr_mat("UtilityConcrete", (0.50, 0.49, 0.46), roughness=0.88)
    cabinet = make_pbr_mat("UtilitySteel", (0.36, 0.39, 0.35), roughness=0.50, metallic=0.45)
    trim = make_pbr_mat("UtilityTrim", (0.18, 0.20, 0.19), roughness=0.58, metallic=0.60)
    warn = make_pbr_mat("UtilityWarn", (0.85, 0.60, 0.04), roughness=0.40)

    mb = MeshBuilder("UtilityBox")
    # Concrete sidewalk plinth pad
    mb.add_box_z0((0.92, 0.60, 0.14), (0.0, 0.0), 0.00, mat=concrete)
    # Steel cabinet body & sloped rain cap
    mb.add_box_z0((0.80, 0.48, 1.22), (0.0, 0.0), 0.14, mat=cabinet)
    mb.add_box((0.84, 0.52, 0.06), center=(0.0, 0.0, 1.38), rot=(0.04, 0, 0), mat=cabinet)
    # Front double doors, handle & vent louvers (-Y face)
    mb.add_box_z0((0.72, 0.025, 1.08), (0.0, -0.245), 0.20, mat=cabinet)
    mb.add_box_z0((0.02, 0.032, 1.08), (0.0, -0.250), 0.20, mat=trim)
    mb.add_box_z0((0.04, 0.035, 0.12), (-0.06, -0.260), 0.72, mat=trim)
    mb.add_box_z0((0.26, 0.028, 0.16), (0.18, -0.250), 0.30, mat=trim)
    mb.add_box_z0((0.14, 0.028, 0.11), (-0.20, -0.250), 1.02, mat=warn)

    mb.build_object(uv_scale=1.0)
    export_glb(os.path.join(OUT_DIR, "utility_box.glb"))


# ---------------------------------------------------------------------------
# 11. Rooftop Split-AC Condenser + Satellite Dish (~1.45m x 0.85m x 1.15m, < 400 tris, minY == 0)
# ---------------------------------------------------------------------------
def build_rooftop_ac_dish():
    reset_scene()
    ac_body = make_pbr_mat("ACBodyCream", (0.76, 0.74, 0.70), roughness=0.45, metallic=0.15)
    grille = make_pbr_mat("ACGrilleDark", (0.06, 0.06, 0.07), roughness=0.62, metallic=0.55)
    dish_steel = make_pbr_mat("DishSteel", (0.58, 0.60, 0.62), roughness=0.38, metallic=0.72)

    mb = MeshBuilder("RooftopACDish")
    # Split-AC outdoor condenser on mounting feet (left side x=-0.32)
    for fx in (-0.60, -0.04):
        mb.add_box_z0((0.07, 0.38, 0.08), (fx, 0.0), 0.00, mat=grille)
    mb.add_box_z0((0.82, 0.34, 0.62), (-0.32, 0.0), 0.08, mat=ac_body)
    mb.add_frustum(0.22, 0.22, 0.04, segments=12, center=(-0.44, -0.165, 0.39), rot=(math.pi / 2, 0, 0), mat=grille)
    mb.add_box_z0((0.14, 0.04, 0.42), (0.14, 0.04), 0.08, mat=grille)

    # Rooftop satellite dish mast & parabolic reflector (right side x=+0.45)
    mb.add_box_z0((0.36, 0.36, 0.05), (0.45, 0.06), 0.00, mat=grille)
    mb.add_cylinder_z0(0.032, 0.030, 0.68, xy=(0.45, 0.06), z0=0.05, segments=6, mat=dish_steel, smooth=True)
    # Tilted parabolic dish facing -Y/skyward
    mb.add_frustum(
        0.38, 0.08, 0.14, segments=12,
        center=(0.45, -0.02, 0.76),
        rot=(-0.95, 0.0, 0.0),
        mat=dish_steel,
        smooth=True,
    )
    # LNB feed horn arm
    mb.add_box((0.025, 0.34, 0.025), center=(0.45, -0.24, 0.64), rot=(0.25, 0, 0), mat=grille)
    mb.add_cylinder_z0(0.03, 0.025, 0.08, xy=(0.45, -0.38), z0=0.66, segments=6, mat=grille)

    mb.build_object(uv_scale=1.0)
    export_glb(os.path.join(OUT_DIR, "rooftop_ac_dish.glb"))


# ---------------------------------------------------------------------------
# 12. Dominican Street Market Stall (~2.35m x 1.30m x 2.38m, < 400 tris, minY == 0)
# ---------------------------------------------------------------------------
def build_market_stall():
    reset_scene()
    wood = make_pbr_mat("StallWood", (0.34, 0.20, 0.10), roughness=0.80)
    canopy_red = make_pbr_mat("StallCanopyRed", (0.64, 0.10, 0.08), roughness=0.72, double_sided=True)
    canopy_cream = make_pbr_mat("StallCanopyCream", (0.88, 0.83, 0.70), roughness=0.72, double_sided=True)
    produce_green = make_pbr_mat("StallProduceGreen", (0.18, 0.46, 0.12), roughness=0.70)
    produce_gold = make_pbr_mat("StallProduceGold", (0.80, 0.56, 0.08), roughness=0.68)
    produce_red = make_pbr_mat("StallProduceRed", (0.72, 0.18, 0.09), roughness=0.66)

    mb = MeshBuilder("MarketStall")
    # 4 corner timber posts + diagonal corner braces resting at z=0.0
    for px in (-1.08, 1.08):
        for py in (-0.54, 0.54):
            h = 2.08 if py < 0 else 2.28
            mb.add_box_z0((0.065, 0.065, h), (px, py), 0.00, mat=wood)
        # Side roof support beams & diagonal braces
        mb.add_box((0.05, 1.18, 0.06), center=(px, 0.0, 2.18), rot=(-0.16, 0, 0), mat=wood)
        mb.add_box((0.045, 0.045, 0.48), center=(px, -0.38, 1.92), rot=(-0.78, 0, 0), mat=wood)

    # Slatted wooden display counter & framed front apron
    mb.add_box_z0((2.16, 1.08, 0.06), (0.0, 0.0), 0.80, mat=wood)
    mb.add_box_z0((2.10, 0.04, 0.78), (0.0, -0.52), 0.02, mat=wood)
    for rx in (-0.68, 0.0, 0.68):
        mb.add_box_z0((0.05, 0.05, 0.78), (rx, -0.54), 0.02, mat=wood)

    # 3 tilted wooden produce crates filled with sculpted tropical fruits (plantains, mangoes, citrus)
    for idx, (cx, pmat) in enumerate(((-0.68, produce_green), (0.0, produce_gold), (0.68, produce_red))):
        mb.add_box((0.56, 0.44, 0.14), center=(cx, -0.14, 0.93), rot=(-0.18, 0, 0), mat=wood)
        mb.add_box((0.50, 0.38, 0.08), center=(cx, -0.14, 0.98), rot=(-0.18, 0, 0), mat=pmat)
        for fx_off in (-0.13, 0.0, 0.13):
            for fy_off in (-0.08, 0.06):
                mb.add_sphere(0.068, center=(cx + fx_off, -0.14 + fy_off, 1.05), u_seg=6, v_seg=4, mat=pmat, smooth=True)
    # Rear woven display basket & overhead hanging plantain bunch
    mb.add_cylinder_z0(0.18, 0.22, 0.22, xy=(-0.55, 0.28), z0=0.86, segments=8, mat=wood)
    mb.add_sphere(0.17, center=(-0.55, 0.28, 1.08), scale=(1.0, 1.0, 0.65), u_seg=6, v_seg=4, mat=produce_gold)

    # 7-stripe red-and-cream sloped awning canopy with scalloped front valance & side flaps
    for i in range(7):
        sx = -0.99 + i * 0.33
        amat = canopy_red if i % 2 == 0 else canopy_cream
        mb.add_box((0.33, 1.44, 0.04), center=(sx, -0.02, 2.22), rot=(-0.16, 0, 0), mat=amat)
        mb.add_box_z0((0.33, 0.03, 0.20), (sx, -0.71), 1.90, mat=amat)

    mb.build_object(uv_scale=0.8)
    export_glb(os.path.join(OUT_DIR, "market_stall.glb"))


def build_all():
    builders = [
        build_trash_bin,
        build_hydrant,
        build_parked_moto,
        build_street_barrier,
        build_manhole_cover,
        build_cafe_umbrella_set,
        build_historic_railing,
        build_colonial_tree_oak,
        build_bus_stop_shelter,
        build_utility_box,
        build_rooftop_ac_dish,
        build_market_stall,
    ]
    for fn in builders:
        print(f"Building {fn.__name__}...")
        fn()


if __name__ == "__main__":
    build_all()
