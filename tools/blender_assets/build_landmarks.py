r"""
build_landmarks.py — Generates all 11 hero Santo Domingo landmarks as game-optimized GLB files.
Run via:
  blender --background --python tools/blender_assets/build_landmarks.py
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

OUT_DIR = os.path.join(ASSETS_DIR, "landmarks")


# ---------------------------------------------------------------------------
# 1. Catedral Primada de América (~54m x 23m x 17m)
# ---------------------------------------------------------------------------
def build_catedral_primada():
    reset_scene()
    coral = make_pbr_mat("CoralLimestone", (0.78, 0.69, 0.54), roughness=0.88)
    coral_dark = make_pbr_mat("CoralWeathered", (0.60, 0.52, 0.40), roughness=0.92)
    coral_trim = make_pbr_mat("CoralCarved", (0.85, 0.77, 0.63), roughness=0.78)
    terracotta = make_pbr_mat("TerracottaRoof", (0.64, 0.24, 0.13), roughness=0.80)
    wood_dark = make_pbr_mat("MahoganyDoor", (0.20, 0.11, 0.06), roughness=0.66)
    stained = make_pbr_mat("StainedGlass", (0.14, 0.24, 0.38), roughness=0.22, metallic=0.18)
    bronze = make_pbr_mat("BellBronze", (0.44, 0.35, 0.18), roughness=0.40, metallic=0.80)

    mb = MeshBuilder("CatedralPrimada")

    # Stepped stone plinth (54m along X, 23m along Y)
    mb.add_box_z0((54.0, 23.0, 0.8), (0, 0), 0.0, mat=coral_dark)
    mb.add_box_z0((52.6, 21.8, 0.25), (0, 0), 0.8, mat=coral_trim)

    # Central vaulted nave body + side aisles
    mb.add_box_z0((43.0, 12.6, 11.6), (-1.0, 0), 0.8, mat=coral)
    for sy in (-1, 1):
        mb.add_box_z0((40.0, 4.4, 8.4), (-1.0, sy * 8.4), 0.8, mat=coral)
        # Sloped terracotta aisle roofs
        mb.add_box((40.4, 4.9, 0.48), center=(-1.0, sy * 8.5, 9.3), rot=(sy * 0.16, 0, 0), mat=terracotta)
        # Nave wall cornice & clerestory arcades
        mb.add_box_z0((43.4, 0.45, 0.45), (-1.0, sy * 6.35), 12.15, mat=coral_trim)

    # Pitched terracotta nave roof + clay ridge crest
    mb.add_gable_roof(43.6, 13.4, 12.3, 3.3, center_xy=(-1.0, 0), axis="X", mat=terracotta)
    mb.add_box_z0((43.8, 0.55, 0.35), (-1.0, 0), 15.45, mat=coral_trim)

    # Polygonal eastern apse (+X end) with buttress ribs & lancet windows
    mb.add_cylinder_z0(6.2, 6.0, 11.4, xy=(20.6, 0), z0=0.8, segments=8, mat=coral, smooth=False)
    mb.add_cylinder_z0(6.6, 6.4, 0.45, xy=(20.6, 0), z0=12.0, segments=8, mat=coral_trim, smooth=False)
    mb.add_cylinder_z0(6.5, 0.4, 3.1, xy=(20.6, 0), z0=12.4, segments=8, mat=terracotta, smooth=False)
    for ai in range(-2, 3):
        ang = ai * (math.pi / 4.0)
        rx, ry = 20.6 + 6.1 * math.cos(ang), 6.1 * math.sin(ang)
        mb.add_box_z0((0.9, 0.9, 10.6), (rx, ry), 0.8, rot_z=ang, mat=coral_dark)
        if ai in (-1, 0, 1):
            wx, wy = 20.6 + 5.95 * math.cos(ang + math.pi / 8), 5.95 * math.sin(ang + math.pi / 8)
            mb.add_box_z0((0.35, 1.1, 3.4), (wx, wy), 5.4, rot_z=ang + math.pi / 8, mat=stained)

    # Stepped Gothic coral-limestone buttresses, flying struts, pinnacles & clerestory windows
    bay_xs = (-17.0, -10.5, -4.0, 2.5, 9.0, 15.5)
    for bx in bay_xs:
        for sy in (-1, 1):
            mb.add_box_z0((1.55, 1.85, 5.2), (bx, sy * 11.0), 0.8, mat=coral_dark)
            mb.add_box_z0((1.35, 1.35, 3.8), (bx, sy * 10.6), 6.0, mat=coral_dark)
            mb.add_box_z0((1.15, 0.95, 2.4), (bx, sy * 10.3), 9.8, mat=coral_trim)
            mb.add_cylinder_z0(0.46, 0.08, 1.35, xy=(bx, sy * 10.3), z0=12.2, segments=6, mat=coral_trim, smooth=False)
            # Flying buttress arch strut bridging aisle to clerestory
            mb.add_box((0.65, 3.8, 0.65), center=(bx, sy * 8.1, 10.6), rot=(sy * 0.36, 0, 0), mat=coral_trim)
            # Exterior nave vault rib bands & clerestory lancet windows between bays
            if bx < 14.0:
                wx = bx + 3.25
                mb.add_box_z0((1.9, 0.35, 2.6), (wx, sy * 6.32), 9.4, mat=stained)
                mb.add_box_z0((2.2, 0.45, 0.25), (wx, sy * 6.38), 12.0, mat=coral_trim)
                mb.add_box_z0((0.22, 0.42, 2.6), (wx, sy * 6.38), 9.4, mat=coral_trim)
                # Lower side aisle chapel lancet windows
                if abs(wx + 1.5) > 2.5 or sy > 0:
                    mb.add_box_z0((1.4, 0.35, 2.8), (wx, sy * 10.62), 3.6, mat=stained)
                    mb.add_box_z0((1.7, 0.45, 0.24), (wx, sy * 10.68), 6.4, mat=coral_trim)

    # Grand West Plateresque Facade (-X end at x = -23.0)
    mb.add_box_z0((2.4, 21.8, 13.0), (-23.2, 0), 0.8, mat=coral_trim)
    mb.add_box_z0((2.2, 13.4, 2.4), (-23.2, 0), 13.8, mat=coral_trim)
    mb.add_gable_roof(2.4, 13.6, 13.8, 2.4, center_xy=(-23.2, 0), axis="X", mat=coral_trim)
    # Plateresque pilasters, niches & carved cornices on West front
    for py in (-9.6, -5.8, 0.0, 5.8, 9.6):
        mb.add_box_z0((0.55, 0.85, 11.4), (-24.5, py), 0.8, mat=coral_trim)
    for py in (-10.0, -6.5, 6.5, 10.0):
        mb.add_cylinder_z0(0.45, 0.10, 1.9, xy=(-23.2, py), z0=13.7, segments=6, mat=coral_trim, smooth=False)
    # Stone cross on apex
    mb.add_box_z0((0.35, 0.35, 1.9), (-23.2, 0), 15.8, mat=coral_trim)
    mb.add_box_z0((0.35, 1.25, 0.3), (-23.2, 0), 16.9, mat=coral_trim)

    # Double-arched Plateresque main portal on west front (rotated 90 deg around Z)
    mb.add_arch_opening((-24.4, -2.2), 0.8, span=3.0, pier_w=0.85, arch_h=5.4, depth=1.3, rot_z=math.pi / 2, mat=coral_trim, arch_segs=8)
    mb.add_arch_opening((-24.4, 2.2), 0.8, span=3.0, pier_w=0.85, arch_h=5.4, depth=1.3, rot_z=math.pi / 2, mat=coral_trim, arch_segs=8)
    # Central trumeau column & studded mahogany double doors
    mb.add_fluted_column((-24.6, 0.0), 0.8, 4.4, 0.28, 0.24, coral_trim, coral_dark, segs=8)
    mb.add_box_z0((0.4, 7.2, 4.6), (-24.1, 0), 0.8, mat=wood_dark)
    # Carved tympanum & Plateresque frieze band
    mb.add_box_z0((1.5, 11.4, 0.9), (-24.5, 0), 6.6, mat=coral_dark)
    mb.add_box_z0((1.7, 11.8, 0.35), (-24.5, 0), 7.5, mat=coral_trim)
    # Rose / Oculus window with stone radial tracery mullions
    mb.add_frustum(2.25, 2.25, 0.75, segments=16, center=(-24.45, 0, 10.4), rot=(0, math.pi / 2, 0), mat=coral_trim, smooth=False)
    mb.add_frustum(1.68, 1.68, 0.82, segments=16, center=(-24.50, 0, 10.4), rot=(0, math.pi / 2, 0), mat=stained, smooth=False)
    for ri in range(4):
        mb.add_box((0.88, 3.25, 0.14), center=(-24.54, 0, 10.4), rot=(ri * math.pi / 4.0, 0, 0), mat=coral_trim)
    # West entry steps
    for s in range(3):
        mb.add_box_z0((0.65, 10.0 + s * 0.6, 0.28), (-25.2 - s * 0.55, 0), 0.56 - s * 0.28, mat=coral_dark)

    # North Portal facing Parque Colón (on -Y side -> glTF +Z front!)
    mb.add_arch_opening((-1.5, -11.0), 0.8, span=3.6, pier_w=1.0, arch_h=5.4, depth=1.4, rot_z=0.0, mat=coral_trim, arch_segs=8)
    mb.add_box_z0((3.4, 0.4, 4.6), (-1.5, -10.8), 0.8, mat=wood_dark)
    for sx in (-1, 1):
        mb.add_fluted_column((-1.5 + sx * 2.55, -11.65), 0.8, 5.6, 0.28, 0.23, coral_trim, coral_dark, segs=8)
    mb.add_box_z0((6.8, 1.5, 1.0), (-1.5, -11.2), 6.5, mat=coral_trim)
    mb.add_gable_roof(6.6, 1.5, 7.5, 1.5, center_xy=(-1.5, -11.2), axis="Y", mat=coral_trim)
    for s in range(3):
        mb.add_box_z0((7.6 + s * 0.6, 0.7, 0.28), (-1.5, -11.9 - s * 0.55), 0.56 - s * 0.28, mat=coral_dark)

    # Iconic Bell Tower (Campanario) on the southwest corner with 4 true arched belfry openings
    tx, ty = -22.5, 8.8
    mb.add_box_z0((6.4, 6.4, 10.8), (tx, ty), 0.8, mat=coral)
    mb.add_box_z0((6.9, 6.9, 0.55), (tx, ty), 11.4, mat=coral_trim)
    # 4 arched belfry walls
    mb.add_arch_opening((tx, ty - 2.65), 11.95, span=2.8, pier_w=1.1, arch_h=3.6, depth=1.1, rot_z=0.0, mat=coral_trim, arch_segs=6)
    mb.add_arch_opening((tx, ty + 2.65), 11.95, span=2.8, pier_w=1.1, arch_h=3.6, depth=1.1, rot_z=0.0, mat=coral_trim, arch_segs=6)
    mb.add_arch_opening((tx - 2.65, ty), 11.95, span=2.8, pier_w=1.1, arch_h=3.6, depth=1.1, rot_z=math.pi / 2, mat=coral_trim, arch_segs=6)
    mb.add_arch_opening((tx + 2.65, ty), 11.95, span=2.8, pier_w=1.1, arch_h=3.6, depth=1.1, rot_z=math.pi / 2, mat=coral_trim, arch_segs=6)
    mb.add_box_z0((6.4, 6.4, 0.75), (tx, ty), 15.85, mat=coral_trim)
    # Twin bronze bells on timber yoke inside belfry
    mb.add_box_z0((4.2, 0.35, 0.35), (tx, ty), 14.7, mat=wood_dark)
    for bx_off in (-0.85, 0.85):
        mb.add_cylinder_z0(0.62, 0.34, 1.05, xy=(tx + bx_off, ty), z0=13.5, segments=12, mat=bronze, smooth=True)
    # Pyramidal bell tower cap & bronze cross
    mb.add_cylinder_z0(4.2, 0.35, 1.65, xy=(tx, ty), z0=16.6, segments=4, rot_z=math.pi / 4, mat=terracotta, smooth=False)
    mb.add_cylinder_z0(0.08, 0.05, 0.95, xy=(tx, ty), z0=18.2, segments=6, mat=bronze)

    mb.build_object(uv_scale=0.2, bake_ao=True, ao_skip_mats=("StainedGlass", "BellBronze"), ao_ground_height=2.2)
    export_glb(os.path.join(OUT_DIR, "catedral_primada.glb"), vertex_colors=True)


# ---------------------------------------------------------------------------
# 2. Alcázar de Colón (~42m x 20m x 13.4m)
# ---------------------------------------------------------------------------
def build_alcazar_de_colon():
    reset_scene()
    coral = make_pbr_mat("AlcazarCoral", (0.77, 0.69, 0.55), roughness=0.90)
    coral_light = make_pbr_mat("AlcazarTrim", (0.85, 0.78, 0.65), roughness=0.82)
    coral_shadow = make_pbr_mat("AlcazarShadow", (0.43, 0.37, 0.29), roughness=0.94)
    wood = make_pbr_mat("ColonialWood", (0.24, 0.14, 0.08), roughness=0.70)
    glass = make_pbr_mat("AlcazarWindowGlass", (0.12, 0.16, 0.20), roughness=0.20, metallic=0.22)
    roof_clay = make_pbr_mat("AlcazarRoof", (0.62, 0.25, 0.14), roughness=0.82)

    mb = MeshBuilder("AlcazarDeColon")

    # Elevated stone terrace plinth (42m x 20m)
    mb.add_box_z0((42.0, 20.0, 1.0), (0, 0), 0.0, mat=coral_light)
    mb.add_box_z0((42.4, 20.4, 0.25), (0, 0), 0.75, mat=coral_shadow)

    # Two flanking palace wings (West and East, each 11.2m wide x 18.4m deep)
    for sx in (-1, 1):
        wx = sx * 15.2
        mb.add_box_z0((11.2, 18.4, 10.6), (wx, 0), 1.0, mat=coral)
        # Corner limestone quoins on wing edges
        for qx in (-5.45, 5.45):
            for qy in (-9.05, 9.05):
                for qz in range(1, 11, 2):
                    mb.add_box_z0((0.55, 0.55, 0.95), (wx + qx, qy), qz + 0.1, mat=coral_light)
        # Molded Renaissance windows with carved stone frames & mahogany shutters
        for sy in (-1, 1):
            for ox in (-2.8, 2.8):
                mb.add_window_bay(
                    (wx + ox, sy * 9.24), 2.3, width=1.4, height=2.4, depth=0.32,
                    rot_z=0.0 if sy < 0 else math.pi,
                    mat_frame=coral_light, mat_glass=glass, mat_shutter=wood, has_pediment=True,
                )
                mb.add_window_bay(
                    (wx + ox, sy * 9.24), 6.9, width=1.4, height=2.5, depth=0.32,
                    rot_z=0.0 if sy < 0 else math.pi,
                    mat_frame=coral_light, mat_glass=glass, mat_shutter=wood, has_pediment=True,
                )
        for oy in (-4.8, 0.0, 4.8):
            mb.add_window_bay(
                (wx + sx * 5.64, oy), 2.3, width=1.4, height=2.4, depth=0.32,
                rot_z=sx * math.pi / 2,
                mat_frame=coral_light, mat_glass=glass, mat_shutter=wood, has_pediment=True,
            )
            mb.add_window_bay(
                (wx + sx * 5.64, oy), 6.9, width=1.4, height=2.5, depth=0.32,
                rot_z=sx * math.pi / 2,
                mat_frame=coral_light, mat_glass=glass, mat_shutter=wood, has_pediment=True,
            )

    # Central recessed core behind the double Renaissance loggias
    mb.add_box_z0((19.6, 10.6, 10.6), (0, 0), 1.0, mat=coral_shadow)
    # Recessed grand portal & gallery windows inside the shaded loggias
    for sy in (-1, 1):
        mb.add_box_z0((2.6, 0.4, 3.8), (0.0, sy * 5.35), 1.0, mat=wood)
        for gx in (-6.8, -3.4, 3.4, 6.8):
            mb.add_box_z0((1.3, 0.35, 2.5), (gx, sy * 5.35), 1.9, mat=wood)
        for gx in (-6.8, -3.4, 0.0, 3.4, 6.8):
            mb.add_box_z0((1.4, 0.35, 2.6), (gx, sy * 5.35), 6.9, mat=wood)

    # Central terrace floor slabs & molded loggia soffit ribs
    mb.add_box_z0((19.6, 18.2, 0.55), (0, 0), 5.8, mat=coral_light)
    mb.add_box_z0((19.6, 18.2, 0.65), (0, 0), 10.95, mat=coral_light)

    # Iconic 5-bay Double-Story Renaissance Arched Loggia on BOTH front (-Y) and back (+Y)
    bay_span = 2.95
    pier_w = 0.80
    pitch = bay_span + pier_w
    for sy in (-1, 1):
        ay = sy * 8.45
        # Continuous impost molding band at arch spring lines
        mb.add_box_z0((19.6, 1.35, 0.24), (0.0, ay), 3.7, mat=coral_light)
        mb.add_box_z0((19.6, 1.25, 0.24), (0.0, ay), 8.75, mat=coral_light)
        for i in range(5):
            ax = (i - 2) * pitch
            mb.add_arch_opening((ax, ay), 1.0, span=bay_span, pier_w=pier_w, arch_h=4.3, depth=1.15, mat=coral_light, arch_segs=8)
            mb.add_arch_opening((ax, ay), 6.35, span=bay_span, pier_w=pier_w, arch_h=4.0, depth=1.05, mat=coral_light, arch_segs=8)
            # Upper loggia carved wood & stone balustrade with balusters
            mb.add_box_z0((bay_span, 0.24, 0.14), (ax, ay + sy * 0.2), 7.25, mat=wood)
            for bi in range(-2, 3):
                mb.add_box_z0((0.12, 0.14, 0.90), (ax + bi * 0.52, ay + sy * 0.2), 6.35, mat=wood)

    # Continuous molded stone cornice wrapping entire palace
    mb.add_box_z0((42.4, 19.2, 0.50), (0, 0), 11.55, mat=coral_light)
    mb.add_box_z0((42.8, 19.6, 0.28), (0, 0), 11.95, mat=coral_light)
    # Crenelated parapet & carved merlons around roofline (reaching ~13.4m)
    mb.add_box_z0((41.8, 0.6, 0.90), (0, -9.2), 12.15, mat=coral)
    mb.add_box_z0((41.8, 0.6, 0.90), (0, 9.2), 12.15, mat=coral)
    mb.add_box_z0((0.6, 18.8, 0.90), (-20.6, 0), 12.15, mat=coral)
    mb.add_box_z0((0.6, 18.8, 0.90), (20.6, 0), 12.15, mat=coral)
    for mx in range(-19, 20, 3):
        for sy in (-1, 1):
            mb.add_box_z0((1.2, 0.68, 0.55), (mx, sy * 9.2), 12.90, mat=coral_light)
            mb.add_box_z0((1.35, 0.78, 0.16), (mx, sy * 9.2), 13.40, mat=coral_light)
    # Terracotta interior tiled roofs behind parapet
    mb.add_gable_roof(40.0, 16.8, 11.6, 1.45, center_xy=(0, 0), axis="X", mat=roof_clay)

    # Grand entry staircase at front (-Y -> glTF +Z) with cheek walls
    for s in range(4):
        mb.add_box_z0((14.4 + s * 0.8, 0.72, 0.25), (0, -10.3 - s * 0.55), 0.75 - s * 0.25, mat=coral_light)
    for sx in (-1, 1):
        mb.add_box_z0((0.75, 2.5, 1.0), (sx * 8.0, -11.1), 0.0, mat=coral_light)

    mb.build_object(uv_scale=0.2, bake_ao=True, ao_skip_mats=("AlcazarWindowGlass",), ao_ground_height=2.0)
    export_glb(os.path.join(OUT_DIR, "alcazar_de_colon.glb"), vertex_colors=True)


# ---------------------------------------------------------------------------
# 3. Fortaleza Ozama & Torre del Homenaje (~40m x 32m x 18.8m)
# ---------------------------------------------------------------------------
def build_fortaleza_ozama():
    reset_scene()
    stone = make_pbr_mat("FortressStone", (0.64, 0.58, 0.47), roughness=0.92)
    stone_dark = make_pbr_mat("FortressDark", (0.47, 0.42, 0.34), roughness=0.95)
    stone_trim = make_pbr_mat("FortressTrim", (0.76, 0.70, 0.58), roughness=0.85)
    iron = make_pbr_mat("CannonIron", (0.14, 0.15, 0.16), roughness=0.44, metallic=0.84)
    wood = make_pbr_mat("GateWood", (0.22, 0.13, 0.07), roughness=0.76)
    grass = make_pbr_mat("CourtyardGrass", (0.24, 0.40, 0.18), roughness=0.92)

    mb = MeshBuilder("FortalezaOzama")

    # Courtyard base
    mb.add_box_z0((35.0, 27.0, 0.5), (0, 0), 0.0, mat=grass)

    # Outer curtain walls with battered lower escarpment talus (36m x 28m, 6.8m high)
    wall_h = 6.8
    # South / Front wall (-Y) with arched Puerta de Carlos III gatehouse
    for sx in (-1, 1):
        mb.add_box_z0((14.5, 2.5, 2.2), (sx * 10.75, -13.0), 0.0, mat=stone_dark)
        mb.add_box_z0((14.5, 2.1, wall_h - 2.2), (sx * 10.75, -13.0), 2.2, mat=stone)
    mb.add_arch_opening((0.0, -13.0), 0.0, span=4.2, pier_w=1.4, arch_h=4.6, depth=2.4, mat=stone_trim, arch_segs=8)
    mb.add_box_z0((7.2, 2.5, 2.3), (0.0, -13.0), 5.3, mat=stone_trim)
    mb.add_box_z0((2.0, 0.4, 1.4), (0.0, -14.25), 5.7, mat=stone_trim)  # Heraldic coat of arms
    mb.add_box_z0((3.8, 0.4, 4.0), (0.0, -12.6), 0.0, mat=wood)

    # North, West, East curtain walls with cordon stone molding
    mb.add_box_z0((36.0, 2.4, 2.2), (0.0, 13.0), 0.0, mat=stone_dark)
    mb.add_box_z0((36.0, 2.0, wall_h - 2.2), (0.0, 13.0), 2.2, mat=stone)
    for sx in (-1, 1):
        mb.add_box_z0((2.4, 26.0, 2.2), (sx * 17.0, 0.0), 0.0, mat=stone_dark)
        mb.add_box_z0((2.0, 26.0, wall_h - 2.2), (sx * 17.0, 0.0), 2.2, mat=stone)
    # Continuous cordon stone band at parapet deck level
    mb.add_box_z0((36.6, 0.4, 0.35), (0.0, -14.1), 6.55, mat=stone_trim)
    mb.add_box_z0((36.6, 0.4, 0.35), (0.0, 14.1), 6.55, mat=stone_trim)

    # Corner bastions & cantilevered domed colonial sentry garitas
    for sx in (-1, 1):
        for sy in (-1, 1):
            bx, by = sx * 17.0, sy * 13.0
            mb.add_cylinder_z0(3.4, 2.9, wall_h + 0.8, xy=(bx, by), z0=0.0, segments=12, mat=stone_dark, smooth=False)
            mb.add_cylinder_z0(3.15, 3.15, 0.35, xy=(bx, by), z0=wall_h + 0.45, segments=12, mat=stone_trim, smooth=False)
            if sy == -1:
                gx, gy = bx + sx * 1.4, by - 1.4
                mb.add_cylinder_z0(0.45, 1.25, 1.0, xy=(gx, gy), z0=wall_h - 0.3, segments=10, mat=stone_trim, smooth=True)
                mb.add_cylinder_z0(1.22, 1.18, 2.3, xy=(gx, gy), z0=wall_h + 0.7, segments=10, mat=stone_trim, smooth=True)
                mb.add_dome(1.28, 1.15, (gx, gy, wall_h + 3.0), u_seg=10, rings=5, mat=stone_trim, smooth=True)
                mb.add_sphere(0.22, center=(gx, gy, wall_h + 4.25), u_seg=6, v_seg=4, mat=stone_trim)

    # Battlements & recessed stone cannon embrasure merlons
    for mx in range(-14, 15, 3):
        if abs(mx) > 3:
            mb.add_box_z0((1.6, 0.85, 1.25), (mx, -13.7), wall_h, mat=stone_trim)
        mb.add_box_z0((1.6, 0.85, 1.25), (mx, 13.7), wall_h, mat=stone_trim)
    for my in range(-10, 11, 3):
        for sx in (-1, 1):
            mb.add_box_z0((0.85, 1.6, 1.25), (sx * 17.7, my), wall_h, mat=stone_trim)

    # 4 Detailed Colonial Cannons with gun carriages & spoked wooden wheels
    for cx in (-11.5, -5.5, 5.5, 11.5):
        mb.add_box_z0((0.82, 1.45, 0.56), (cx, -12.7), wall_h + 0.14, mat=wood)
        for wx in (-0.48, 0.48):
            mb.add_frustum(0.30, 0.30, 0.12, segments=10, center=(cx + wx, -13.1, wall_h + 0.30), rot=(0, math.pi / 2, 0), mat=wood)
        mb.add_frustum(0.25, 0.15, 2.35, segments=12, center=(cx, -13.45, wall_h + 0.74), rot=(math.pi / 2, 0, 0), mat=iron, smooth=True)
        mb.add_sphere(0.18, center=(cx, -12.25, wall_h + 0.74), u_seg=6, v_seg=4, mat=iron)

    # Iconic TORRE DEL HOMENAJE (Central medieval stone keep, ~18.75m tall)
    kx, ky = 2.0, 1.5
    # Battered lower talus plinth
    mb.add_cylinder_z0(9.2, 8.2, 3.4, xy=(kx, ky), z0=0.0, segments=4, rot_z=math.pi / 4, mat=stone_dark, smooth=False)
    # Main tower shaft up to 15.0m with corner quoins
    mb.add_box_z0((11.6, 11.6, 11.8), (kx, ky), 3.2, mat=stone)
    for sx in (-1, 1):
        for sy in (-1, 1):
            for qz in range(4, 15, 2):
                mb.add_box_z0((0.75, 0.75, 0.95), (kx + sx * 5.65, ky + sy * 5.65), qz, mat=stone_trim)
    # Corbelled machicolation cornice
    for c_off in (-4.5, -2.25, 0.0, 2.25, 4.5):
        for s in (-1, 1):
            mb.add_box_z0((0.6, 0.5, 0.7), (kx + c_off, ky + s * 5.95), 14.1, mat=stone_dark)
            mb.add_box_z0((0.5, 0.6, 0.7), (kx + s * 5.95, ky + c_off), 14.1, mat=stone_dark)
    mb.add_box_z0((12.4, 12.4, 0.65), (kx, ky), 14.7, mat=stone_trim)
    # Keep parapet & battlements (up to 16.7m)
    for s in (-1, 1):
        mb.add_box_z0((11.8, 0.85, 0.8), (kx, ky + s * 5.5), 15.35, mat=stone)
        mb.add_box_z0((0.85, 11.8, 0.8), (kx + s * 5.5, ky), 15.35, mat=stone)
        for m in (-4.4, -2.2, 0.0, 2.2, 4.4):
            mb.add_box_z0((1.1, 0.92, 0.75), (kx + m, ky + s * 5.5), 16.15, mat=stone_trim)
            mb.add_box_z0((0.92, 1.1, 0.75), (kx + s * 5.5, ky + m), 16.15, mat=stone_trim)
    # Splayed arrow-slit embrasures on keep
    for sz in (6.5, 10.5):
        for offset in (-2.6, 2.6):
            mb.add_box_z0((0.42, 0.35, 1.9), (kx + offset, ky - 5.85), sz, mat=stone_dark)
            mb.add_box_z0((0.42, 0.35, 1.9), (kx + offset, ky + 5.85), sz, mat=stone_dark)
            mb.add_box_z0((0.35, 0.42, 1.9), (kx - 5.85, ky + offset), sz, mat=stone_dark)
            mb.add_box_z0((0.35, 0.42, 1.9), (kx + 5.85, ky + offset), sz, mat=stone_dark)
    # Central upper watch turret rising to 18.75m
    mb.add_box_z0((5.2, 5.2, 3.0), (kx, ky), 15.3, mat=stone_trim)
    mb.add_box_z0((1.4, 0.3, 1.8), (kx, ky - 2.62), 15.9, mat=stone_dark)
    for m in (-1.8, 0.0, 1.8):
        for s in (-1, 1):
            mb.add_box_z0((0.75, 0.55, 0.55), (kx + m, ky + s * 2.4), 18.2, mat=stone_trim)
            mb.add_box_z0((0.55, 0.75, 0.55), (kx + s * 2.4, ky + m), 18.2, mat=stone_trim)

    mb.build_object(uv_scale=0.18, bake_ao=True, ao_skip_mats=("CannonIron",), ao_ground_height=2.4)
    export_glb(os.path.join(OUT_DIR, "fortaleza_ozama.glb"), vertex_colors=True)


# ---------------------------------------------------------------------------
# 4. Faro a Colón (~210m long x 44m wide x 34m high)
# ---------------------------------------------------------------------------
def build_faro_a_colon():
    reset_scene()
    concrete = make_pbr_mat("BrutalistConcrete", (0.72, 0.71, 0.68), roughness=0.88)
    concrete_dark = make_pbr_mat("ConcreteWeathered", (0.52, 0.51, 0.49), roughness=0.92)
    concrete_light = make_pbr_mat("ConcreteRib", (0.83, 0.81, 0.78), roughness=0.80)
    beam_glass = make_pbr_mat(
        "FaroSkyBeam",
        (0.75, 0.88, 1.0),
        roughness=0.18,
        metallic=0.2,
        emission=(0.65, 0.85, 1.0),
        emission_strength=1.4,
    )

    mb = MeshBuilder("FaroAColon")

    # Monumental stepped entry terraces extending 210m along X
    mb.add_box_z0((210.0, 32.0, 1.4), (0.0, 0.0), 0.0, mat=concrete_dark)
    mb.add_box_z0((204.0, 29.0, 1.0), (0.0, 0.0), 1.4, mat=concrete)
    mb.add_box_z0((34.0, 44.0, 1.4), (48.0, 0.0), 0.0, mat=concrete_dark)
    mb.add_box_z0((30.0, 41.0, 1.0), (48.0, 0.0), 1.4, mat=concrete)

    # Ceremonial prow steps at +X end
    for s in range(5):
        mb.add_box_z0((1.4, 24.0 + s * 1.2, 0.42), (102.5 + s * 1.2, 0.0), 2.0 - s * 0.42, mat=concrete_light)

    # Smoothly sloped, battered Mayan-Brutalist cruciform flank walls via lofted stations
    num_st = 14
    x_start, x_end = -100.0, 96.0
    for sy in (-1, 1):
        rings = []
        for i in range(num_st + 1):
            t = i / num_st
            x = x_start + (x_end - x_start) * t
            h = 7.0 + 26.8 * (t ** 1.18)
            inner_y = sy * 2.4
            outer_bot = sy * (13.6 + 1.2 * t)
            outer_mid = sy * (11.6 + 1.0 * t)
            outer_top = sy * (9.2 + 0.8 * t)
            pts = [
                (x, inner_y, 2.4),
                (x, outer_bot, 2.4),
                (x, outer_mid, 2.4 + h * 0.55),
                (x, outer_top, 2.4 + h),
                (x, inner_y, 2.4 + h),
            ]
            if sy < 0:
                pts.reverse()
            rings.append(pts)
        mb.add_loft(rings, mat=concrete, smooth=False, cap_start=True, cap_end=True)

        # Sloped architectural rib fins along the outer flank faces
        for ri in range(16):
            rt = ri / 15.0
            rx = -94.0 + rt * 184.0
            rh = 7.2 + 26.2 * (rt ** 1.18)
            ry_bot = sy * (13.8 + 1.2 * rt)
            ry_top = sy * (9.4 + 0.8 * rt)
            mb.add_loft(
                [
                    [(rx - 0.7, ry_bot, 2.4), (rx + 0.7, ry_bot, 2.4), (rx + 0.7, ry_bot - sy * 1.4, 2.4), (rx - 0.7, ry_bot - sy * 1.4, 2.4)],
                    [(rx - 0.6, ry_top, 2.4 + rh), (rx + 0.6, ry_top, 2.4 + rh), (rx + 0.6, ry_top - sy * 1.2, 2.4 + rh), (rx - 0.6, ry_top - sy * 1.2, 2.4 + rh)],
                ],
                mat=concrete_light,
                smooth=False,
            )

    # Slanted monumental prow monolith closing the +X front face (up to 34.0m)
    prow_pts = [
        (92.0, -11.4),
        (103.0, -7.2),
        (103.0, 7.2),
        (92.0, 11.4),
    ]
    mb.add_prism(prow_pts, 2.4, 22.5, mat=concrete_dark)
    mb.add_box_z0((8.5, 16.5, 11.2), (94.0, 0.0), 22.5, mat=concrete)

    # Transverse sloped cross-arms at x = 48m reaching Y = +/- 22m
    for sy in (-1, 1):
        for sx in (-1, 1):
            ax = 48.0 + sx * 6.2
            mb.add_loft(
                [
                    [(ax - 3.8, sy * 12.0, 2.4), (ax + 3.8, sy * 12.0, 2.4), (ax + 3.4, sy * 22.0, 2.4), (ax - 3.4, sy * 22.0, 2.4)],
                    [(ax - 3.2, sy * 12.0, 24.5), (ax + 3.2, sy * 12.0, 24.5), (ax + 2.6, sy * 20.4, 17.5), (ax - 2.6, sy * 20.4, 17.5)],
                ],
                mat=concrete_light,
                smooth=False,
            )

    # Cross-beams bridging the sky-beam canyon & luminous projector strips
    for bx in range(-70, 90, 24):
        mb.add_box_z0((1.4, 5.2, 1.2), (float(bx), 0.0), 7.5 + (bx + 100.0) * 0.08, mat=concrete_dark)
    mb.add_box_z0((186.0, 3.8, 1.2), (-2.0, 0.0), 2.4, mat=beam_glass)
    mb.add_box_z0((3.8, 40.0, 1.2), (48.0, 0.0), 2.4, mat=beam_glass)

    mb.build_object(uv_scale=0.06, bake_ao=True, ao_skip_mats=("FaroSkyBeam",), ao_ground_height=3.0)
    export_glb(os.path.join(OUT_DIR, "faro_a_colon.glb"), vertex_colors=True)


# ---------------------------------------------------------------------------
# 5. Palacio Nacional (~90m wide x 46m deep x 34.8m high)
# ---------------------------------------------------------------------------
def build_palacio_nacional():
    reset_scene()
    travertine = make_pbr_mat("PalacioTravertine", (0.91, 0.83, 0.77), roughness=0.72)
    travertine_trim = make_pbr_mat("PalacioTrim", (0.96, 0.92, 0.87), roughness=0.62)
    travertine_base = make_pbr_mat("PalacioBase", (0.78, 0.70, 0.64), roughness=0.82)
    glass = make_pbr_mat("PalacioGlass", (0.14, 0.22, 0.29), roughness=0.14, metallic=0.38)
    copper_gold = make_pbr_mat("DomeLanternGold", (0.76, 0.64, 0.38), roughness=0.36, metallic=0.68)

    mb = MeshBuilder("PalacioNacional")

    # Raised neoclassical podium plinth (90m wide x 40m deep)
    mb.add_box_z0((90.0, 40.0, 2.4), (0, 2.0), 0.0, mat=travertine_base)
    mb.add_box_z0((90.6, 40.6, 0.30), (0, 2.0), 2.15, mat=travertine_trim)

    # Main symmetrical 3-story palace body (86m x 32m)
    mb.add_box_z0((86.0, 32.0, 13.4), (0, 2.0), 2.4, mat=travertine)
    # Corner projecting pavilions (East & West ends)
    for sx in (-1, 1):
        mb.add_box_z0((16.0, 38.0, 14.4), (sx * 36.5, 2.0), 2.4, mat=travertine)
        mb.add_box_z0((16.8, 38.8, 0.85), (sx * 36.5, 2.0), 16.8, mat=travertine_trim)
        # Rusticated corner quoins on pavilions
        for px in (-7.8, 7.8):
            for py in (-18.8, 18.8):
                mb.add_box_z0((0.7, 0.7, 14.0), (sx * 36.5 + px, 2.0 + py), 2.4, mat=travertine_trim)

    # Continuous entablature cornice & classical roof balustrade
    mb.add_box_z0((87.6, 33.6, 0.95), (0, 2.0), 15.8, mat=travertine_trim)
    mb.add_box_z0((86.2, 32.2, 0.95), (0, 2.0), 16.75, mat=travertine)
    for bx in range(-42, 43, 4):
        for sy in (-1, 1):
            mb.add_box_z0((0.55, 0.55, 1.05), (float(bx), 2.0 + sy * 15.9), 16.8, mat=travertine_trim)

    # Rhythmic neoclassical window bays with frames & pediments along wings
    for sx in (-1, 1):
        for wx in (16.5, 21.0, 25.5, 32.5, 36.5, 40.5):
            x = sx * wx
            for sy in (-1, 1):
                y = 2.0 + sy * (19.05 if wx > 29 else 16.05)
                rot = 0.0 if sy < 0 else math.pi
                mb.add_window_bay((x, y), 4.6, width=1.8, height=3.0, depth=0.34, rot_z=rot, mat_frame=travertine_trim, mat_glass=glass)
                mb.add_window_bay((x, y), 10.2, width=1.8, height=3.2, depth=0.34, rot_z=rot, mat_frame=travertine_trim, mat_glass=glass, has_pediment=True)

    # Central projecting portico block & recessed entrance loggia (-Y front -> glTF +Z)
    mb.add_box_z0((26.0, 8.0, 14.4), (0, -14.5), 2.4, mat=travertine)
    for dx in (-5.5, 0.0, 5.5):
        mb.add_arch_opening((dx, -18.45), 2.4, span=2.8, pier_w=1.0, arch_h=4.6, depth=0.8, mat=travertine_trim, arch_segs=6)
        mb.add_box_z0((2.4, 0.35, 3.8), (dx, -18.3), 2.4, mat=glass)

    # Grand sweeping front marble staircase with landing & cheek walls
    for s in range(7):
        step_y = -18.9 - s * 0.65
        step_z = 2.1 - s * 0.34
        mb.add_box_z0((24.0 + s * 0.6, 0.72, 0.36), (0, step_y), max(0.0, step_z), mat=travertine_trim)
    for sx in (-1, 1):
        mb.add_box_z0((1.3, 5.4, 2.7), (sx * 13.0, -20.8), 0.0, mat=travertine_base)
        mb.add_box_z0((1.5, 1.5, 0.8), (sx * 13.0, -23.1), 0.0, mat=travertine_trim)

    # 6 Iconic Fluted Corinthian Columns supporting the central pediment
    for i in range(6):
        cx = -10.0 + i * 4.0
        mb.add_fluted_column((cx, -18.0), 2.4, 13.0, 0.56, 0.48, travertine_trim, travertine_trim, segs=12)

    # Classical entablature & triangular pediment crowning the portico
    mb.add_box_z0((25.2, 5.6, 1.55), (0, -16.6), 15.4, mat=travertine_trim)
    mb.add_gable_roof(25.6, 5.8, 16.95, 4.2, center_xy=(0, -16.6), axis="Y", mat=travertine_trim)

    # Iconic Tall Neoclassical Drum + Ribbed Dome + Lantern (reaching ~34.8m)
    mb.add_box_z0((19.0, 19.0, 2.6), (0, 0.0), 16.2, mat=travertine)
    mb.add_cylinder_z0(8.4, 8.2, 5.8, xy=(0, 0.0), z0=18.8, segments=24, mat=travertine_trim, smooth=True)
    # 12 Fluted drum colonnade columns & recessed arched drum windows
    for a_i in range(12):
        ang = (2.0 * math.pi * a_i) / 12.0
        px, py = 8.65 * math.cos(ang), 8.65 * math.sin(ang)
        mb.add_fluted_column((px, py), 18.8, 5.6, 0.30, 0.26, travertine_trim, travertine_trim, segs=8)
        mid_ang = ang + math.pi / 12.0
        wx, wy = 8.30 * math.cos(mid_ang), 8.30 * math.sin(mid_ang)
        mb.add_box_z0((1.1, 0.35, 3.2), (wx, wy), 19.8, rot_z=mid_ang + math.pi / 2, mat=glass)
    # Drum dentilled cornice ring
    mb.add_cylinder_z0(9.0, 9.0, 0.65, xy=(0, 0.0), z0=24.4, segments=24, mat=travertine_trim, smooth=True)
    # Smooth 24-seg hemispherical dome (z=25.0 to 31.2)
    mb.add_dome(8.0, 6.2, (0, 0.0, 25.0), u_seg=24, rings=8, mat=travertine, smooth=True)
    # 16 True curved meridional dome ribs lofted cleanly along the dome surface!
    for r_i in range(16):
        ang = (2.0 * math.pi * r_i) / 16.0
        ca, sa = math.cos(ang), math.sin(ang)
        tx, ty = -sa, ca
        rib_rings = []
        for s_i in range(7):
            phi = (math.pi * 0.46) * (s_i / 6.0)
            rad = 8.05 * math.cos(phi)
            rz = 25.0 + 6.2 * math.sin(phi)
            cx_r, cy_r = rad * ca, rad * sa
            hw, hd = 0.16, 0.22
            rib_rings.append([
                (cx_r - hw * tx, cy_r - hw * ty, rz),
                (cx_r + hw * tx, cy_r + hw * ty, rz),
                (cx_r + hw * tx + hd * ca, cy_r + hw * ty + hd * sa, rz + 0.06),
                (cx_r - hw * tx + hd * ca, cy_r - hw * ty + hd * sa, rz + 0.06),
            ])
        mb.add_loft(rib_rings, mat=travertine_trim, smooth=False)
    # Octagonal glazed cupola lantern + gold dome + spire (up to 34.8m)
    mb.add_cylinder_z0(2.2, 2.0, 2.1, xy=(0, 0.0), z0=30.8, segments=12, mat=travertine_trim, smooth=True)
    mb.add_cylinder_z0(2.25, 2.05, 1.3, xy=(0, 0.0), z0=31.2, segments=8, mat=glass, smooth=False)
    mb.add_dome(2.05, 1.25, (0, 0.0, 32.8), u_seg=12, rings=5, mat=copper_gold, smooth=True)
    mb.add_cylinder_z0(0.16, 0.04, 1.15, xy=(0, 0.0), z0=33.8, segments=6, mat=copper_gold, smooth=True)

    mb.build_object(uv_scale=0.14, bake_ao=True, ao_skip_mats=("PalacioGlass", "DomeLanternGold"), ao_ground_height=2.6)
    export_glb(os.path.join(OUT_DIR, "palacio_nacional.glb"), vertex_colors=True)


# ---------------------------------------------------------------------------
# 6. Teatro Nacional Eduardo Brito (~62m x 46m x 22.4m)
# ---------------------------------------------------------------------------
def build_teatro_nacional():
    reset_scene()
    marble = make_pbr_mat("TeatroMarble", (0.92, 0.90, 0.86), roughness=0.56)
    marble_warm = make_pbr_mat("TeatroTravertine", (0.84, 0.80, 0.73), roughness=0.70)
    glass = make_pbr_mat("TeatroLobbyGlass", (0.12, 0.20, 0.26), roughness=0.12, metallic=0.48)
    foyer_glow = make_pbr_mat(
        "TeatroFoyerWarm",
        (0.95, 0.82, 0.56),
        roughness=0.35,
        emission=(0.95, 0.76, 0.42),
        emission_strength=0.45,
    )
    bronze = make_pbr_mat("TeatroBronze", (0.36, 0.28, 0.18), roughness=0.38, metallic=0.80)
    dark_slab = make_pbr_mat("TeatroDark", (0.28, 0.28, 0.29), roughness=0.82)

    mb = MeshBuilder("TeatroNacional")

    # Elevated marble ceremonial podium (62m wide x 40m deep x 2.2m high)
    mb.add_box_z0((62.0, 40.0, 2.2), (0, 3.0), 0.0, mat=marble_warm)
    mb.add_box_z0((62.6, 40.6, 0.28), (0, 3.0), 1.95, mat=marble)

    # Sweeping wide ceremonial front staircase with mid landing & cheek walls (-Y -> glTF +Z)
    for s in range(7):
        sy = -17.3 - s * 0.85
        sz = 1.9 - s * 0.30
        mb.add_box_z0((54.0 + s * 0.8, 0.92, 0.32), (0, sy), max(0.0, sz), mat=marble)
    for sx in (-1, 1):
        mb.add_box_z0((1.4, 6.2, 2.3), (sx * 29.8, -19.8), 0.0, mat=marble_warm)

    # Recessed grand auditorium hall & illuminated bronze-mullioned glass foyer
    mb.add_box_z0((46.0, 26.0, 12.2), (0, 1.5), 2.2, mat=marble_warm)
    mb.add_box_z0((42.0, 0.5, 9.6), (0, -10.8), 2.4, mat=foyer_glow)
    mb.add_box_z0((44.0, 0.8, 11.4), (0, -11.8), 2.2, mat=glass)
    # Bronze curtain-wall vertical & horizontal mullions
    for mx in range(-20, 21, 4):
        mb.add_box_z0((0.24, 1.15, 11.4), (mx, -11.9), 2.2, mat=bronze)
    for hz in (5.6, 9.2, 12.8):
        mb.add_box_z0((44.2, 1.1, 0.22), (0, -11.9), hz, mat=bronze)
    # 3 Grand bronze entrance portal frames
    for dx in (-8.0, 0.0, 8.0):
        mb.add_box_z0((3.2, 1.3, 3.6), (dx, -12.0), 2.2, mat=bronze)

    # Iconic Modernist Tropical Travertine Colonnade (tapered fluted pillars wrapping front & sides)
    for cx in range(-27, 28, 5):
        mb.add_loft(
            [
                [(cx - 0.48, -16.1, 2.2), (cx + 0.48, -16.1, 2.2), (cx + 0.48, -15.0, 2.2), (cx - 0.48, -15.0, 2.2)],
                [(cx - 0.34, -16.0, 14.9), (cx + 0.34, -16.0, 14.9), (cx + 0.34, -15.2, 14.9), (cx - 0.34, -15.2, 14.9)],
            ],
            mat=marble,
            smooth=False,
        )
        mb.add_box_z0((1.15, 1.3, 0.35), (cx, -15.55), 2.2, mat=marble_warm)
    for sx in (-1, 1):
        for cy in (-11.0, -6.0, -1.0, 4.0, 9.0, 14.0):
            mb.add_loft(
                [
                    [(sx * 27.0 - 0.55, cy - 0.45, 2.2), (sx * 27.0 + 0.55, cy - 0.45, 2.2), (sx * 27.0 + 0.55, cy + 0.45, 2.2), (sx * 27.0 - 0.55, cy + 0.45, 2.2)],
                    [(sx * 27.0 - 0.40, cy - 0.34, 14.9), (sx * 27.0 + 0.40, cy - 0.34, 14.9), (sx * 27.0 + 0.40, cy + 0.34, 14.9), (sx * 27.0 - 0.40, cy + 0.34, 14.9)],
                ],
                mat=marble,
                smooth=False,
            )

    # Crisp cantilevered horizontal modernist roof slab with coffered soffit ribs & bronze fascia
    mb.add_box_z0((60.0, 38.0, 1.7), (0, 1.5), 14.8, mat=marble)
    mb.add_box_z0((61.2, 39.2, 0.5), (0, 1.5), 16.5, mat=marble_warm)
    mb.add_box_z0((56.0, 34.0, 0.6), (0, 1.5), 14.2, mat=bronze)
    for cx in range(-25, 26, 5):
        mb.add_box_z0((0.35, 36.0, 0.45), (cx, 1.5), 14.4, mat=marble_warm)

    # Sculpted rear stage fly tower rising to 22.4m with vertical travertine fins
    mb.add_box_z0((28.0, 16.0, 7.2), (0, 11.5), 14.8, mat=marble_warm)
    for rx in range(-12, 13, 3):
        mb.add_box_z0((0.48, 16.8, 7.0), (rx, 11.5), 15.0, mat=marble)
    mb.add_box_z0((29.2, 17.2, 0.65), (0, 11.5), 21.8, mat=dark_slab)

    mb.build_object(uv_scale=0.14, bake_ao=True, ao_skip_mats=("TeatroLobbyGlass", "TeatroFoyerWarm"), ao_ground_height=2.4)
    export_glb(os.path.join(OUT_DIR, "teatro_nacional.glb"), vertex_colors=True)


# ---------------------------------------------------------------------------
# 7. Estadio Quisqueya Juan Marichal (~134m x 134m x 32m)
# ---------------------------------------------------------------------------
def build_estadio_quisqueya():
    reset_scene()
    concrete = make_pbr_mat("StadiumConcrete", (0.76, 0.75, 0.72), roughness=0.86)
    concrete_dark = make_pbr_mat("StadiumBase", (0.56, 0.55, 0.53), roughness=0.90)
    roof_white = make_pbr_mat("StadiumCanopy", (0.90, 0.90, 0.88), roughness=0.68)
    seats_blue = make_pbr_mat("StadiumSeats", (0.14, 0.34, 0.62), roughness=0.72)
    grass = make_pbr_mat("OutfieldGrass", (0.16, 0.44, 0.16), roughness=0.90)
    dirt = make_pbr_mat("InfieldClay", (0.64, 0.42, 0.26), roughness=0.94)
    wall_green = make_pbr_mat("OutfieldWall", (0.09, 0.30, 0.17), roughness=0.76)
    steel = make_pbr_mat("TowerSteel", (0.48, 0.50, 0.54), roughness=0.45, metallic=0.75)
    press_glass = make_pbr_mat("PressGlass", (0.12, 0.22, 0.32), roughness=0.15, metallic=0.45)
    flood_light = make_pbr_mat(
        "FloodLights",
        (1.0, 0.98, 0.92),
        roughness=0.2,
        emission=(1.0, 0.96, 0.86),
        emission_strength=1.8,
    )

    mb = MeshBuilder("EstadioQuisqueya")

    # Stadium base apron & lush baseball outfield grass disc (radius 63m -> 126m bowl)
    mb.add_cylinder_z0(66.0, 66.0, 0.4, xy=(0, 0), z0=0.0, segments=24, mat=concrete_dark, smooth=False)
    mb.add_cylinder_z0(55.0, 55.0, 0.25, xy=(0, 4.0), z0=0.35, segments=24, mat=grass, smooth=False)

    # Reddish-brown baseball infield diamond & home plate area (home plate toward -Y)
    diamond_pts = [
        (0.0, -34.0),
        (22.0, -12.0),
        (0.0, 10.0),
        (-22.0, -12.0),
    ]
    mb.add_prism(diamond_pts, 0.55, 0.68, mat=dirt)
    inner_pts = [(0.0, -28.0), (15.5, -12.5), (0.0, 3.0), (-15.5, -12.5)]
    mb.add_prism(inner_pts, 0.62, 0.74, mat=grass)
    mb.add_cylinder_z0(2.8, 1.8, 0.35, xy=(0.0, -14.5), z0=0.68, segments=10, mat=dirt, smooth=True)

    # Curved horseshoe grandstand bowl
    segs = 14
    ang_start = -math.pi * 0.92
    ang_end = -math.pi * 0.08
    for i in range(segs):
        a0 = ang_start + (ang_end - ang_start) * (i / segs)
        a1 = ang_start + (ang_end - ang_start) * ((i + 1) / segs)
        amid = 0.5 * (a0 + a1)
        chord = 2.0 * 56.0 * math.sin((a1 - a0) * 0.5)
        for tier, (rad, h_base, h_top, mat_t) in enumerate(
            [
                (48.0, 0.6, 4.0, seats_blue),
                (53.0, 3.5, 8.2, seats_blue),
                (58.5, 7.5, 13.0, seats_blue),
                (63.2, 0.4, 15.2, concrete),
            ]
        ):
            cx = rad * math.cos(amid)
            cy = 4.0 + rad * math.sin(amid)
            w_seg = chord * (rad / 56.0) + 0.8
            mb.add_box_z0((w_seg, 5.6 if tier < 3 else 3.2, h_top - h_base), (cx, cy), h_base, rot_z=amid + math.pi / 2, mat=mat_t)

        if 2 <= i <= segs - 3:
            cx_r = 55.0 * math.cos(amid)
            cy_r = 4.0 + 55.0 * math.sin(amid)
            mb.add_box_z0((chord * 1.04, 17.5, 1.1), (cx_r, cy_r), 16.4, rot_z=amid + math.pi / 2, mat=roof_white)
            cx_c = 62.0 * math.cos(amid)
            cy_c = 4.0 + 62.0 * math.sin(amid)
            mb.add_box_z0((1.0, 1.2, 16.6), (cx_c, cy_c), 0.4, rot_z=amid + math.pi / 2, mat=concrete_dark)

    out_segs = 10
    for i in range(out_segs):
        a0 = math.pi * 0.08 + (math.pi * 0.84) * (i / out_segs)
        a1 = math.pi * 0.08 + (math.pi * 0.84) * ((i + 1) / out_segs)
        amid = 0.5 * (a0 + a1)
        chord = 2.0 * 55.5 * math.sin((a1 - a0) * 0.5)
        cx = 55.5 * math.cos(amid)
        cy = 4.0 + 55.5 * math.sin(amid)
        mb.add_box_z0((chord + 0.6, 1.8, 4.4), (cx, cy), 0.4, rot_z=amid + math.pi / 2, mat=wall_green)

    mb.add_box_z0((24.0, 2.2, 11.0), (0.0, 61.0), 4.0, mat=concrete_dark)
    mb.add_box_z0((21.0, 0.5, 8.2), (0.0, 59.7), 5.6, mat=press_glass)
    mb.add_box_z0((24.0, 6.5, 4.0), (0.0, -54.5), 17.5, mat=concrete)
    mb.add_box_z0((21.0, 0.6, 2.4), (0.0, -51.1), 18.2, mat=press_glass)

    tower_coords = [
        (-46.0, -40.0, -0.7),
        (46.0, -40.0, 0.7),
        (-48.0, 38.0, -2.4),
        (48.0, 38.0, 2.4),
    ]
    for tx, ty, trot in tower_coords:
        mb.add_cylinder_z0(1.3, 0.65, 28.0, xy=(tx, ty), z0=0.4, segments=6, mat=steel, smooth=False)
        mb.add_box_z0((9.5, 1.4, 4.6), (tx, ty), 27.6, rot_z=trot, mat=steel)
        mb.add_box_z0((8.6, 0.5, 3.8), (tx - math.sin(trot) * 0.7, ty + math.cos(trot) * 0.7), 28.0, rot_z=trot, mat=flood_light)

    mb.build_object(uv_scale=0.08, bake_ao=True, ao_skip_mats=("FloodLights", "PressGlass"), ao_ground_height=2.2)
    export_glb(os.path.join(OUT_DIR, "estadio_quisqueya.glb"), vertex_colors=True)


# ---------------------------------------------------------------------------
# 8. Ágora Mall (~74m x 52m x 22m)
# ---------------------------------------------------------------------------
def build_agora_mall():
    reset_scene()
    stone = make_pbr_mat("AgoraStone", (0.88, 0.85, 0.79), roughness=0.70)
    green_accent = make_pbr_mat("AgoraGreen", (0.15, 0.56, 0.28), roughness=0.42, metallic=0.15)
    glass = make_pbr_mat("AgoraGlass", (0.16, 0.34, 0.38), roughness=0.12, metallic=0.55)
    alum = make_pbr_mat("AgoraAlum", (0.76, 0.78, 0.80), roughness=0.32, metallic=0.80)
    roof = make_pbr_mat("AgoraRoof", (0.64, 0.65, 0.64), roughness=0.84)

    mb = MeshBuilder("AgoraMall")

    mb.add_box_z0((72.0, 44.0, 18.5), (0, 3.0), 0.0, mat=stone)
    mb.add_box_z0((73.0, 45.0, 0.8), (0, 3.0), 18.5, mat=roof)

    curve_segs = 10
    for i in range(curve_segs):
        t0 = -1.0 + 2.0 * (i / curve_segs)
        t1 = -1.0 + 2.0 * ((i + 1) / curve_segs)
        x0, x1 = t0 * 28.0, t1 * 28.0
        y0 = -19.0 - 5.2 * (1.0 - t0 * t0)
        y1 = -19.0 - 5.2 * (1.0 - t1 * t1)
        cx, cy = 0.5 * (x0 + x1), 0.5 * (y0 + y1)
        seg_len = math.hypot(x1 - x0, y1 - y0)
        ang = math.atan2(y1 - y0, x1 - x0)
        mb.add_box_z0((seg_len + 0.3, 1.2, 17.5), (cx, cy), 0.5, rot_z=ang, mat=glass)
        for hz in (5.0, 9.6, 14.2, 18.0):
            mb.add_box_z0((seg_len + 0.5, 1.6, 0.65), (cx, cy), hz, rot_z=ang, mat=alum)
        mb.add_box_z0((0.45, 2.2, 18.4), (x0, y0), 0.2, rot_z=ang, mat=green_accent)

    mb.add_box_z0((30.0, 2.0, 2.4), (0, -23.6), 17.2, mat=green_accent)
    mb.add_box_z0((26.0, 7.5, 0.6), (0, -25.6), 5.6, mat=alum)
    mb.add_box_z0((23.0, 6.0, 0.35), (0, -25.6), 6.1, mat=glass)
    for sx in (-10.5, 10.5):
        mb.add_cylinder_z0(0.38, 0.38, 5.6, xy=(sx, -28.0), z0=0.0, segments=8, mat=alum, smooth=True)

    mb.add_cylinder_z0(14.5, 12.0, 3.2, xy=(0, -3.0), z0=18.8, segments=14, mat=glass, smooth=False)
    mb.add_cylinder_z0(15.0, 15.0, 0.5, xy=(0, -3.0), z0=18.6, segments=14, mat=green_accent, smooth=False)

    for sx in (-1, 1):
        for hz in (4.5, 10.5):
            mb.add_box_z0((0.6, 32.0, 3.6), (sx * 36.2, 3.0), hz, mat=glass)
        mb.add_box_z0((0.9, 36.0, 1.2), (sx * 36.3, 3.0), 17.0, mat=green_accent)

    mb.build_object(uv_scale=0.14, bake_ao=True, ao_skip_mats=("AgoraGlass",), ao_ground_height=2.0)
    export_glb(os.path.join(OUT_DIR, "agora_mall.glb"), vertex_colors=True)


# ---------------------------------------------------------------------------
# 9. BlueMall Santo Domingo (~56m x 49m x 86.5m)
# ---------------------------------------------------------------------------
def build_bluemall():
    reset_scene()
    blue_glass = make_pbr_mat("BlueMallGlass", (0.10, 0.32, 0.62), roughness=0.09, metallic=0.72)
    blue_dark = make_pbr_mat("BlueMallGlassDark", (0.06, 0.19, 0.40), roughness=0.12, metallic=0.76)
    stone_lux = make_pbr_mat("BlueMallLimestone", (0.87, 0.85, 0.81), roughness=0.52)
    steel = make_pbr_mat("BlueMallSteel", (0.75, 0.79, 0.85), roughness=0.26, metallic=0.86)
    crown_glow = make_pbr_mat(
        "BlueMallCrownGlow",
        (0.25, 0.62, 1.0),
        roughness=0.2,
        emission=(0.20, 0.58, 1.0),
        emission_strength=1.2,
    )

    mb = MeshBuilder("BlueMall")

    # Luxury 5-story retail podium (55m wide x 42m deep x 21m high)
    mb.add_box_z0((55.0, 42.0, 21.0), (0, 1.0), 0.0, mat=stone_lux)
    # Full curtain-wall storefront glazing on front & sides
    mb.add_box_z0((46.0, 1.0, 18.8), (0, -20.1), 0.5, mat=blue_dark)
    for sx in (-1, 1):
        mb.add_box_z0((1.0, 34.0, 17.8), (sx * 27.55, 1.0), 1.2, mat=blue_glass)
    # Vertical aluminum mullions across front & side podium curtain walls
    for mx in range(-22, 23, 4):
        mb.add_box_z0((0.28, 0.55, 19.6), (float(mx), -20.45), 0.5, mat=steel)
    for sx in (-1, 1):
        for my in range(-15, 18, 4):
            mb.add_box_z0((0.55, 0.28, 18.6), (sx * 27.75, float(my) + 1.0), 1.0, mat=steel)
    # Horizontal metallic podium spandrel ribbons
    for hz in (5.5, 10.5, 15.5, 20.8):
        mb.add_box_z0((55.9, 42.9, 0.55), (0, 1.0), hz, mat=steel)

    # Sculpted cantilevered luxury porte-cochère podium canopy (-Y front -> glTF +Z)
    mb.add_box_z0((24.8, 7.6, 0.95), (0, -23.6), 6.2, mat=steel)
    mb.add_box_z0((21.6, 5.4, 0.35), (0, -23.6), 6.85, mat=blue_glass)
    mb.add_box_z0((22.0, 0.45, 0.45), (0, -27.2), 6.5, mat=crown_glow)
    for sx in (-9.0, 9.0):
        mb.add_cylinder_z0(0.32, 0.28, 6.2, xy=(sx, -25.8), z0=0.0, segments=10, mat=steel, smooth=True)
        mb.add_box((0.22, 4.8, 0.22), center=(sx, -23.0, 8.1), rot=(0.48, 0, 0), mat=steel)

    # Stepped High-Rise Blue-Glass Tower rising from podium (z=21m to 86.5m)
    # Lower tower shaft (30m x 24m, z=21..68m)
    mb.add_box_z0((30.0, 24.0, 47.0), (4.0, 2.0), 21.0, mat=blue_glass)
    # Projecting chamfered/stepped corner glass blade (-X, -Y)
    mb.add_box_z0((18.0, 18.0, 62.0), (-7.0, -2.0), 21.0, mat=blue_dark)
    # Upper stepped luxury hotel/office setback (22m x 20m, z=68..84m)
    mb.add_box_z0((22.0, 20.0, 16.0), (2.0, 1.0), 68.0, mat=blue_glass)

    # Crisp horizontal curtain-wall spandrel bands up the tower (every 3.5m floor-to-floor)
    for hz in range(24, 84, 4):
        if hz < 68:
            mb.add_box_z0((30.6, 24.6, 0.34), (4.0, 2.0), hz, mat=steel)
        else:
            mb.add_box_z0((22.6, 20.6, 0.34), (2.0, 1.0), hz, mat=steel)
        if hz < 83:
            mb.add_box_z0((18.6, 18.6, 0.34), (-7.0, -2.0), hz, mat=steel)

    # Dense vertical metallic curtain-wall mullions on all 4 faces of tower & corner blade
    for mx in (-9.0, -5.5, -2.0, 1.5, 5.0, 8.5, 12.0, 15.5):
        for sy in (-1, 1):
            mb.add_box_z0((0.26, 0.36, 47.0), (mx, 2.0 + sy * 12.1), 21.0, mat=steel)
    for my in (-8.5, -5.0, -1.5, 2.0, 5.5, 9.0, 12.5):
        for sx in (-1, 1):
            mb.add_box_z0((0.36, 0.26, 47.0), (4.0 + sx * 15.1, my), 21.0, mat=steel)
    for mx in (-14.0, -10.5, -7.0, -3.5, 0.0):
        for sy in (-1, 1):
            mb.add_box_z0((0.26, 0.36, 62.0), (mx, -2.0 + sy * 9.1), 21.0, mat=steel)
    for my in (-9.0, -5.5, -2.0, 1.5, 5.0):
        for sx in (-1, 1):
            mb.add_box_z0((0.36, 0.26, 62.0), (-7.0 + sx * 9.1, my), 21.0, mat=steel)

    # Illuminated BlueMall crown parapet, fin ribs & penthouse (up to 86.5m)
    mb.add_box_z0((23.0, 21.0, 1.4), (2.0, 1.0), 84.0, mat=steel)
    mb.add_box_z0((23.4, 21.4, 0.7), (2.0, 1.0), 85.4, mat=crown_glow)
    mb.add_box_z0((14.0, 12.0, 1.2), (2.0, 1.0), 85.4, mat=steel)

    mb.build_object(uv_scale=0.10, bake_ao=True, ao_skip_mats=("BlueMallGlass", "BlueMallGlassDark", "BlueMallCrownGlow"), ao_ground_height=2.2)
    export_glb(os.path.join(OUT_DIR, "bluemall.glb"), vertex_colors=True)


# ---------------------------------------------------------------------------
# 10. Acrópolis Business Mall / Citi Tower (~54m x 42m x 80m)
# ---------------------------------------------------------------------------
def build_acropolis_center():
    reset_scene()
    cream_stone = make_pbr_mat("AcropolisCream", (0.90, 0.85, 0.74), roughness=0.66)
    cream_dark = make_pbr_mat("AcropolisSand", (0.76, 0.70, 0.59), roughness=0.76)
    teal_glass = make_pbr_mat("AcropolisGlass", (0.12, 0.34, 0.36), roughness=0.12, metallic=0.62)
    steel = make_pbr_mat("AcropolisMetal", (0.68, 0.70, 0.72), roughness=0.34, metallic=0.80)

    mb = MeshBuilder("AcropolisCenter")

    mb.add_box_z0((54.0, 42.0, 16.5), (0, 0), 0.0, mat=cream_stone)
    mb.add_box_z0((44.0, 1.0, 12.5), (0, -20.8), 1.0, mat=teal_glass)
    for cx in range(-20, 21, 5):
        mb.add_box_z0((0.9, 1.5, 15.5), (cx, -21.0), 0.0, mat=cream_dark)
    mb.add_box_z0((18.0, 5.0, 0.7), (0, -23.0), 5.2, mat=steel)
    mb.add_box_z0((54.8, 42.8, 0.9), (0, 0), 16.5, mat=cream_dark)

    mb.add_box_z0((38.0, 22.0, 34.6), (0, 2.0), 17.4, mat=cream_stone)
    mb.add_box_z0((12.0, 23.2, 60.0), (0, 2.0), 17.4, mat=teal_glass)
    mb.add_box_z0((30.0, 20.0, 16.0), (0, 2.0), 52.0, mat=cream_stone)
    mb.add_box_z0((22.0, 18.0, 10.0), (0, 2.0), 68.0, mat=cream_dark)
    mb.add_box_z0((12.8, 18.8, 3.2), (0, 2.0), 77.4, mat=steel)

    for hz in range(21, 76, 4):
        w_cur = 38.5 if hz < 52 else (30.5 if hz < 68 else 22.5)
        d_cur = 22.5 if hz < 52 else (20.5 if hz < 68 else 18.5)
        mb.add_box_z0((w_cur, d_cur, 1.8), (0, 2.0), hz, mat=teal_glass)
        mb.add_box_z0((w_cur + 0.4, d_cur + 0.4, 0.35), (0, 2.0), hz + 1.85, mat=cream_dark)

    mb.build_object(uv_scale=0.10, bake_ao=True, ao_skip_mats=("AcropolisGlass",), ao_ground_height=2.2)
    export_glb(os.path.join(OUT_DIR, "acropolis_center.glb"), vertex_colors=True)


# ---------------------------------------------------------------------------
# 11. Malecón Obelisco Macho (~16m x 16m plaza base x 40m high)
# ---------------------------------------------------------------------------
def build_malecon_obelisco():
    reset_scene()
    obelisk_white = make_pbr_mat("ObeliscoWhite", (0.94, 0.93, 0.90), roughness=0.56)
    marble_cream = make_pbr_mat("ObeliscoMarble", (0.86, 0.83, 0.77), roughness=0.66)
    granite = make_pbr_mat("PlazaGranite", (0.58, 0.56, 0.53), roughness=0.80)
    bronze = make_pbr_mat("PlaqueBronze", (0.44, 0.34, 0.20), roughness=0.38, metallic=0.80)
    planter_green = make_pbr_mat("PlanterHedge", (0.16, 0.42, 0.18), roughness=0.86)

    mb = MeshBuilder("MaleconObelisco")

    # Stepped octagonal Malecón seafront plaza base (16m diameter) with 4-way approach steps
    mb.add_cylinder_z0(8.2, 8.0, 0.45, xy=(0, 0), z0=0.0, segments=8, rot_z=math.pi / 8, mat=granite, smooth=False)
    mb.add_cylinder_z0(6.8, 6.6, 0.45, xy=(0, 0), z0=0.45, segments=8, rot_z=math.pi / 8, mat=marble_cream, smooth=False)
    mb.add_cylinder_z0(5.4, 5.2, 0.50, xy=(0, 0), z0=0.90, segments=8, rot_z=math.pi / 8, mat=marble_cream, smooth=False)
    for ang_i in range(4):
        ang = ang_i * (math.pi * 0.5)
        ca, sa = math.cos(ang), math.sin(ang)
        for s in range(3):
            dist = 5.6 + s * 0.75
            mb.add_box_z0((3.2, 0.75, 0.35), (dist * ca, dist * sa), 0.90 - s * 0.35, rot_z=ang + math.pi * 0.5, mat=marble_cream)

    # Corner stone planters, sculpted hedge shrubs & perimeter bronze bollards
    for i in range(4):
        ang = math.pi * 0.25 + i * math.pi * 0.5
        px, py = 6.2 * math.cos(ang), 6.2 * math.sin(ang)
        mb.add_box_z0((2.0, 2.0, 0.65), (px, py), 0.45, rot_z=ang, mat=marble_cream)
        mb.add_box_z0((1.6, 1.6, 0.38), (px, py), 1.05, rot_z=ang, mat=planter_green)
        bx, by = 7.4 * math.cos(ang), 7.4 * math.sin(ang)
        mb.add_cylinder_z0(0.16, 0.12, 0.85, xy=(bx, by), z0=0.45, segments=8, mat=bronze, smooth=True)

    # Classical tiered pedestal with recessed sculpted bas-relief panels on all 4 faces
    mb.add_box_z0((5.2, 5.2, 1.4), (0, 0), 1.4, mat=marble_cream)
    mb.add_box_z0((4.6, 4.6, 0.35), (0, 0), 2.8, mat=granite)
    mb.add_box_z0((4.2, 4.2, 2.3), (0, 0), 3.15, mat=obelisk_white)
    for s in (-1, 1):
        # Bronze bas-relief plaques + flanking classical pilasters
        mb.add_box_z0((2.2, 0.16, 1.35), (0, s * 2.14), 3.65, mat=bronze)
        mb.add_box_z0((0.16, 2.2, 1.35), (s * 2.14, 0), 3.65, mat=bronze)
        for p_off in (-1.45, 1.45):
            mb.add_box_z0((0.36, 0.22, 1.9), (p_off, s * 2.15), 3.35, mat=marble_cream)
            mb.add_box_z0((0.22, 0.36, 1.9), (s * 2.15, p_off), 3.35, mat=marble_cream)
        # Relief horizontal ribs inside plaques
        for rz in (3.95, 4.35, 4.70):
            mb.add_box_z0((1.6, 0.22, 0.08), (0, s * 2.16), rz, mat=marble_cream)
            mb.add_box_z0((0.22, 1.6, 0.08), (s * 2.16, 0), rz, mat=marble_cream)
    # Molded pedestal cornice collar
    mb.add_box_z0((4.8, 4.8, 0.42), (0, 0), 5.45, mat=marble_cream)

    # Tall tapered white obelisk shaft with chamfered base & seam courses (z=5.85m to 35.8m)
    mb.add_cylinder_z0(2.35, 1.08, 29.95, xy=(0, 0), z0=5.85, segments=4, rot_z=math.pi / 4, mat=obelisk_white, smooth=False)
    for hz in (10.5, 16.5, 22.5, 28.5, 35.5):
        t = (hz - 5.85) / 29.95
        r_band = 2.35 + (1.08 - 2.35) * t + 0.04
        mb.add_cylinder_z0(r_band, r_band, 0.22, xy=(0, 0), z0=hz, segments=4, rot_z=math.pi / 4, mat=marble_cream, smooth=False)
    # Sharp Pyramidion apex (z=35.8m to 40.0m)
    mb.add_cylinder_z0(1.08, 0.02, 4.20, xy=(0, 0), z0=35.80, segments=4, rot_z=math.pi / 4, mat=obelisk_white, smooth=False)

    mb.build_object(uv_scale=0.16, bake_ao=True, ao_skip_mats=("PlaqueBronze",), ao_ground_height=2.2)
    export_glb(os.path.join(OUT_DIR, "malecon_obelisco.glb"), vertex_colors=True)


def build_all():
    builders = [
        build_catedral_primada,
        build_alcazar_de_colon,
        build_fortaleza_ozama,
        build_faro_a_colon,
        build_palacio_nacional,
        build_teatro_nacional,
        build_estadio_quisqueya,
        build_agora_mall,
        build_bluemall,
        build_acropolis_center,
        build_malecon_obelisco,
    ]
    for fn in builders:
        print(f"Building {fn.__name__}...")
        fn()


if __name__ == "__main__":
    build_all()
