r"""
build_maritime.py — Generates 8 authentic Dominican maritime vessel & buoy GLBs.
Run via:
  blender --background --python tools/blender_assets/build_maritime.py

Conventions:
- Built in Blender facing -Y (bow = -Y, stern = +Y, up = +Z, bottom/waterline = Z=0).
- Exported with glTF Y-up (`export_yup=True`), which maps:
    Blender +X -> glTF +X (Port / LEFT when facing +Z)
    Blender -X -> glTF -X (Starboard / RIGHT when facing +Z)
    Blender +Z -> glTF +Y (UP)
    Blender -Y -> glTF +Z (FORWARD / Bow)
- All assets are 100% original procedural CC0 geometry with minY = 0.000 and valid UV0.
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

OUT_DIR = os.path.join(ASSETS_DIR, "maritime")


def common_maritime_mats():
    return {
        "anti_foul": make_pbr_mat("HullAntiFouling", (0.48, 0.11, 0.09), roughness=0.68),
        "boot_black": make_pbr_mat("HullBootBlack", (0.09, 0.10, 0.12), roughness=0.62),
        "hull_white": make_pbr_mat("HullWhite", (0.93, 0.93, 0.91), roughness=0.32, coat=0.45),
        "hull_navy": make_pbr_mat("HullNavy", (0.09, 0.18, 0.34), roughness=0.35, coat=0.45),
        "deck_grey": make_pbr_mat("DeckSteelGrey", (0.36, 0.38, 0.41), roughness=0.78),
        "deck_teak": make_pbr_mat("DeckTeak", (0.55, 0.38, 0.22), roughness=0.72),
        "super_white": make_pbr_mat("SuperstructureWhite", (0.94, 0.94, 0.92), roughness=0.42),
        "glass": make_pbr_mat("MarineGlass", (0.10, 0.20, 0.28), roughness=0.10, metallic=0.48),
        "chrome": make_pbr_mat("MarineStainless", (0.82, 0.85, 0.88), roughness=0.22, metallic=0.90),
        "steel_dark": make_pbr_mat("MarineSteelDark", (0.18, 0.19, 0.21), roughness=0.52, metallic=0.72),
        "orange": make_pbr_mat("MarineSafetyOrange", (0.90, 0.34, 0.08), roughness=0.42),
        "yellow": make_pbr_mat("MarineYellow", (0.92, 0.72, 0.12), roughness=0.42),
        "nav_port": make_pbr_mat(
            "NavLightPort",
            (0.95, 0.12, 0.10),
            roughness=0.2,
            emission=(0.95, 0.12, 0.10),
            emission_strength=1.5,
        ),
        "nav_stbd": make_pbr_mat(
            "NavLightStarboard",
            (0.10, 0.92, 0.32),
            roughness=0.2,
            emission=(0.10, 0.92, 0.32),
            emission_strength=1.5,
        ),
        "nav_mast": make_pbr_mat(
            "NavLightMast",
            (1.00, 0.96, 0.84),
            roughness=0.2,
            emission=(1.00, 0.95, 0.80),
            emission_strength=1.6,
        ),
    }


def add_lofted_hull(mb, stations, mat, smooth=True):
    """
    Build a symmetric boat/ship hull from longitudinal stations:
      [(y, half_beam_bot, half_beam_mid, half_beam_top, z_bot, z_mid, z_top), ...]
    ordered from bow (-Y) to stern (+Y).
    Each station generates an 8-point ring with flat bottom at z_bot (0.0 at keel/waterline).
    """
    rings = []
    for y, hb_b, hb_m, hb_t, zb, zm, zt in stations:
        hb_b = max(0.03, hb_b)
        hb_m = max(0.05, hb_m)
        hb_t = max(0.05, hb_t)
        ring = [
            (-hb_b, y, zb),
            (hb_b, y, zb),
            (hb_m, y, zm),
            (hb_t, y, zt),
            (0.0, y, zt + 0.02),
            (-hb_t, y, zt),
            (-hb_m, y, zm),
        ]
        rings.append(ring)
    mb.add_loft(rings, mat=mat, smooth=smooth, cap_start=True, cap_end=True)


def add_nav_lights(mb, port_pos, stbd_pos, mast_pos, mats, r=0.14):
    """Add port (red, +X), starboard (green, -X), and masthead (white) nav light housings."""
    mb.add_sphere(r, center=port_pos, u_seg=6, v_seg=4, mat=mats["nav_port"], smooth=True)
    mb.add_sphere(r, center=stbd_pos, u_seg=6, v_seg=4, mat=mats["nav_stbd"], smooth=True)
    if mast_pos is not None:
        mb.add_sphere(r * 1.15, center=mast_pos, u_seg=6, v_seg=4, mat=mats["nav_mast"], smooth=True)


# ---------------------------------------------------------------------------
# 1. Cargo / Container Ship (~96m x 16.5m x 22m)
# ---------------------------------------------------------------------------
def build_cargo_ship():
    reset_scene()
    mats = common_maritime_mats()
    hull_rust = make_pbr_mat("CargoHullRust", (0.58, 0.21, 0.14), roughness=0.66)
    c_blue = make_pbr_mat("ContainerBlue", (0.12, 0.34, 0.62), roughness=0.62)
    c_red = make_pbr_mat("ContainerRed", (0.68, 0.18, 0.15), roughness=0.62)
    c_teal = make_pbr_mat("ContainerTeal", (0.14, 0.46, 0.44), roughness=0.62)
    c_ochre = make_pbr_mat("ContainerOchre", (0.76, 0.54, 0.16), roughness=0.62)

    mb = MeshBuilder("CargoShip")

    # Lower anti-fouling hull with bulbous bow (z=0.0 to 1.6m)
    lower_stations = [
        (-48.6, 0.14, 0.48, 0.35, 0.0, 0.85, 1.5),
        (-46.5, 0.22, 0.72, 0.85, 0.0, 0.8, 1.6),
        (-41.0, 1.3, 2.9, 3.9, 0.0, 0.8, 1.6),
        (-30.0, 4.9, 6.9, 7.7, 0.0, 0.8, 1.6),
        (26.0, 5.4, 7.4, 8.1, 0.0, 0.8, 1.6),
        (40.0, 3.8, 6.2, 7.4, 0.0, 0.8, 1.6),
        (47.0, 1.4, 3.8, 5.6, 0.0, 0.8, 1.6),
    ]
    add_lofted_hull(mb, lower_stations, mats["anti_foul"], smooth=True)

    # Upper main freeboard hull with flared bow & transom stern (z=1.55 to 6.8/8.4m)
    upper_stations = [
        (-48.2, 0.22, 0.72, 1.45, 1.55, 5.4, 8.5),
        (-42.0, 3.5, 4.9, 5.9, 1.55, 4.8, 8.0),
        (-32.0, 7.4, 8.0, 8.2, 1.55, 4.2, 6.8),
        (28.0, 8.0, 8.25, 8.25, 1.55, 4.2, 6.8),
        (41.0, 7.2, 7.8, 8.0, 1.55, 4.4, 7.2),
        (47.8, 5.2, 6.4, 7.0, 2.40, 4.8, 7.2),
    ]
    add_lofted_hull(mb, upper_stations, hull_rust, smooth=True)

    # Boot stripe along waterline & hawsepipe anchor pockets
    mb.add_box_z0((16.5, 72.0, 0.35), (0.0, -2.0), 1.45, mat=mats["boot_black"])
    for sx in (-1, 1):
        mb.add_cylinder_z0(0.42, 0.42, 0.35, xy=(sx * 2.2, -45.6), z0=6.1, segments=8, rot_z=0.3, mat=mats["steel_dark"])

    # Main steel cargo deck, raised forecastle deck & mooring bollards
    mb.add_box_z0((15.4, 62.0, 0.35), (0.0, -3.0), 6.65, mat=mats["deck_grey"])
    mb.add_box_z0((11.6, 10.5, 0.45), (0.0, -38.5), 7.75, mat=mats["deck_grey"])
    mb.add_box_z0((0.4, 7.5, 1.1), (-5.2, -39.0), 8.0, mat=hull_rust)
    mb.add_box_z0((0.4, 7.5, 1.1), (5.2, -39.0), 8.0, mat=hull_rust)
    mb.add_cylinder_z0(0.8, 0.8, 1.4, xy=(0.0, -41.0), z0=8.2, segments=8, mat=mats["steel_dark"])
    for bx in (-3.6, 3.6):
        for by in (-42.0, -35.5):
            mb.add_cylinder_z0(0.24, 0.24, 0.65, xy=(bx, by), z0=8.1, segments=6, mat=mats["boot_black"])

    # Cargo hatch coamings & detailed 40ft container blocks with corner ribs
    container_mats = [c_blue, c_red, c_teal, c_ochre]
    bay_ys = [-24.0, -10.5, 3.0, 16.5]
    for b_idx, by in enumerate(bay_ys):
        mb.add_box_z0((13.6, 12.6, 1.0), (0.0, by), 6.95, mat=mats["deck_grey"])
        for col in range(-2, 3):
            tiers = 3 if (b_idx in (1, 2) and abs(col) <= 1) else 2
            for t in range(tiers):
                c_mat = container_mats[(b_idx * 3 + col + t) % len(container_mats)]
                cz = 7.95 + t * 2.60
                mb.add_box_z0((2.42, 11.8, 2.55), (col * 2.58, by), cz, mat=c_mat)
                # Container end corner frames
                mb.add_box_z0((2.46, 0.20, 2.58), (col * 2.58, by - 5.82), cz, mat=mats["steel_dark"])

    # Twin detailed deck cargo cranes with operator cabs, boom stays & hook blocks
    for cy in (-17.2, 9.8):
        mb.add_cylinder_z0(0.88, 0.74, 6.5, xy=(0.0, cy), z0=6.95, segments=12, mat=mats["yellow"], smooth=True)
        mb.add_box_z0((2.0, 2.4, 2.1), (0.0, cy), 13.4, mat=mats["yellow"])
        mb.add_box_z0((1.1, 1.2, 1.3), (-1.2, cy - 0.6), 13.8, mat=mats["glass"])
        mb.add_box((0.58, 13.8, 0.68), center=(0.0, cy - 5.6, 16.9), rot=(0.45, 0.0, 0.0), mat=mats["yellow"])
        mb.add_box((0.08, 11.5, 0.08), center=(0.0, cy - 4.8, 19.6), rot=(0.15, 0.0, 0.0), mat=mats["steel_dark"])
        mb.add_cylinder_z0(0.06, 0.06, 4.2, xy=(0.0, cy - 11.2), z0=15.6, segments=6, mat=mats["steel_dark"])

    # Aft bridge accommodation superstructure (y = +27..+43m) with deck portholes & railings
    mb.add_box_z0((14.6, 14.0, 4.2), (0.0, 35.0), 6.95, mat=mats["super_white"])
    mb.add_box_z0((13.8, 11.5, 3.0), (0.0, 35.5), 11.15, mat=mats["super_white"])
    mb.add_box_z0((12.8, 9.5, 2.8), (0.0, 35.5), 14.15, mat=mats["super_white"])
    for wz in (9.2, 12.6, 15.3):
        mb.add_box_z0((12.2, 0.25, 0.9), (0.0, 28.0 if wz < 11 else (29.7 if wz < 14 else 30.7)), wz, mat=mats["glass"])
    # Free-fall / side lifeboats on davits
    for sx in (-1, 1):
        mb.add_box_z0((1.4, 4.2, 1.4), (sx * 7.6, 35.0), 11.4, mat=mats["orange"])
    # Wheelhouse bridge + wide bridge wings + recessed bridge windows
    mb.add_box_z0((17.0, 4.8, 2.5), (0.0, 32.8), 16.95, mat=mats["super_white"])
    mb.add_box_z0((12.6, 5.0, 1.3), (0.0, 32.6), 17.65, mat=mats["glass"])
    mb.add_box_z0((17.2, 5.2, 0.4), (0.0, 32.8), 19.45, mat=mats["deck_grey"])
    mb.add_cylinder_z0(0.32, 0.14, 3.2, xy=(0.0, 33.2), z0=19.8, segments=10, mat=mats["super_white"], smooth=True)
    mb.add_box_z0((2.6, 0.26, 0.22), (0.0, 33.2), 21.8, mat=mats["chrome"])

    # Funnel stack aft of bridge with exhaust pipes
    mb.add_box_z0((2.6, 3.8, 5.6), (0.0, 39.2), 14.15, mat=c_red)
    mb.add_box_z0((2.7, 3.9, 1.1), (0.0, 39.2), 18.8, mat=mats["boot_black"])
    for ex in (-0.5, 0.5):
        mb.add_cylinder_z0(0.36, 0.32, 1.1, xy=(ex, 39.4), z0=19.8, segments=8, mat=mats["steel_dark"], smooth=True)

    add_nav_lights(mb, (8.4, 32.6, 18.6), (-8.4, 32.6, 18.6), (0.0, 33.2, 22.9), mats, r=0.22)

    mb.build_object(
        uv_scale=0.14,
        bake_ao=True,
        ao_skip_mats=("MarineGlass", "NavLightPort", "NavLightStarboard", "NavLightMast"),
        ao_ground_height=2.2,
    )
    export_glb(os.path.join(OUT_DIR, "cargo_ship.glb"), vertex_colors=True)


# ---------------------------------------------------------------------------
# 2. Ferry Don Diego (~78m x 16m x 19m)
# ---------------------------------------------------------------------------
def build_ferry_don_diego():
    reset_scene()
    mats = common_maritime_mats()
    ferry_blue = make_pbr_mat("FerryCaribbeanBlue", (0.08, 0.28, 0.56), roughness=0.34, coat=0.55)
    ferry_red = make_pbr_mat("FerryDominicanRed", (0.76, 0.14, 0.16), roughness=0.36)

    mb = MeshBuilder("FerryDonDiego")

    # Lower boot & marine hull with sleek bulbous bow
    lower_stations = [
        (-39.4, 0.12, 0.42, 0.30, 0.0, 0.72, 1.35),
        (-37.8, 0.20, 0.65, 0.85, 0.0, 0.7, 1.4),
        (-31.0, 1.6, 3.6, 4.8, 0.0, 0.7, 1.4),
        (-20.0, 5.2, 6.9, 7.5, 0.0, 0.7, 1.4),
        (24.0, 5.8, 7.3, 7.8, 0.0, 0.7, 1.4),
        (36.5, 4.2, 6.2, 7.2, 0.0, 0.7, 1.4),
    ]
    add_lofted_hull(mb, lower_stations, mats["anti_foul"], smooth=True)

    upper_stations = [
        (-39.0, 0.4, 1.0, 1.8, 1.35, 3.8, 6.2),
        (-30.0, 4.6, 6.2, 6.9, 1.35, 3.6, 6.0),
        (-18.0, 7.4, 7.9, 8.0, 1.35, 3.6, 5.8),
        (26.0, 7.8, 8.0, 8.0, 1.35, 3.6, 5.8),
        (37.5, 7.0, 7.6, 7.6, 1.35, 3.6, 5.8),
    ]
    add_lofted_hull(mb, upper_stations, mats["hull_white"], smooth=True)

    # Signature blue hull sheer stripe & stern Ro-Ro vehicle ramp with hydraulic ribs
    mb.add_box_z0((16.1, 61.0, 0.75), (0.0, 4.5), 4.6, mat=ferry_blue)
    mb.add_box_z0((10.6, 1.2, 4.2), (0.0, 37.5), 1.8, mat=mats["deck_grey"])
    for sx in (-4.4, 4.4):
        mb.add_box_z0((0.45, 1.4, 4.4), (sx, 37.6), 1.8, mat=ferry_blue)

    # Enclosed vehicle/car deck box (z=5.8 to 9.2m)
    mb.add_box_z0((15.4, 58.0, 3.4), (0.0, 3.0), 5.8, mat=mats["super_white"])
    for sx in (-1, 1):
        for py in range(-18, 25, 7):
            mb.add_box_z0((0.25, 4.6, 1.4), (sx * 7.72, py), 6.8, mat=mats["glass"])

    # Main passenger salon deck (z=9.2 to 12.4m) with forward rounded observation bay & mullions
    mb.add_box_z0((14.6, 52.0, 3.0), (0.0, 3.5), 9.2, mat=mats["super_white"])
    mb.add_cylinder_z0(7.2, 6.9, 3.0, xy=(0.0, -22.0), z0=9.2, segments=18, mat=mats["super_white"], smooth=True)
    mb.add_cylinder_z0(7.3, 7.0, 1.4, xy=(0.0, -22.0), z0=10.1, segments=18, mat=mats["glass"], smooth=True)
    for sx in (-1, 1):
        mb.add_box_z0((0.25, 46.0, 1.35), (sx * 7.32, 4.0), 10.1, mat=mats["glass"])
        for my in range(-16, 26, 4):
            mb.add_box_z0((0.32, 0.22, 1.5), (sx * 7.34, float(my)), 10.0, mat=mats["super_white"])
        # Promenade safety handrail & red lifeboats on davits
        mb.add_box_z0((0.10, 50.0, 0.10), (sx * 7.45, 3.0), 13.1, mat=mats["chrome"])
        for ly in (-4.0, 6.0, 16.0):
            mb.add_box_z0((1.3, 4.2, 1.4), (sx * 7.8, ly), 9.3, mat=mats["orange"])

    # Upper sun deck & bridge wheelhouse (z=12.2 to 16.2m)
    mb.add_box_z0((14.8, 54.0, 0.4), (0.0, 3.5), 12.2, mat=mats["deck_teak"])
    mb.add_box_z0((12.4, 34.0, 2.8), (0.0, 4.0), 12.6, mat=mats["super_white"])
    mb.add_box_z0((12.6, 31.0, 1.2), (0.0, 3.5), 13.5, mat=mats["glass"])
    # Forward bridge wing & helm with side support struts
    mb.add_box_z0((16.0, 5.2, 2.5), (0.0, -14.5), 12.8, mat=mats["super_white"])
    mb.add_box_z0((16.1, 5.4, 1.25), (0.0, -14.5), 13.5, mat=mats["glass"])
    for sx in (-1, 1):
        mb.add_box((0.28, 0.4, 1.5), center=(sx * 7.4, -14.5, 12.2), rot=(0, sx * 0.45, 0), mat=mats["super_white"])
    mb.add_box_z0((12.8, 36.0, 0.45), (0.0, 3.0), 15.35, mat=ferry_blue)

    # Twin swept funnel stacks with exhaust caps & radar mast (up to 19.0m)
    for sx in (-1, 1):
        mb.add_box((1.8, 4.2, 3.4), center=(sx * 3.4, 14.0, 16.8), rot=(-0.22, 0.0, 0.0), mat=ferry_blue)
        mb.add_box((1.85, 4.25, 0.8), center=(sx * 3.4, 14.3, 18.2), rot=(-0.22, 0.0, 0.0), mat=ferry_red)
        mb.add_cylinder_z0(0.32, 0.28, 0.5, xy=(sx * 3.4, 14.5), z0=18.5, segments=8, mat=mats["steel_dark"], smooth=True)
    mb.add_cylinder_z0(0.35, 0.16, 3.4, xy=(0.0, -14.0), z0=15.6, segments=10, mat=mats["super_white"], smooth=True)
    mb.add_box_z0((2.4, 0.25, 0.22), (0.0, -14.0), 17.8, mat=mats["chrome"])
    mb.add_sphere(0.45, center=(0.0, -12.0, 16.2), u_seg=10, v_seg=6, mat=mats["super_white"], smooth=True)

    add_nav_lights(mb, (7.95, -14.5, 14.6), (-7.95, -14.5, 14.6), (0.0, -14.0, 19.0), mats, r=0.18)

    mb.build_object(
        uv_scale=0.16,
        bake_ao=True,
        ao_skip_mats=("MarineGlass", "NavLightPort", "NavLightStarboard", "NavLightMast"),
        ao_ground_height=2.0,
    )
    export_glb(os.path.join(OUT_DIR, "ferry_don_diego.glb"), vertex_colors=True)


# ---------------------------------------------------------------------------
# 3. Sport Yacht (~18.5m x 5.2m x 6.2m)
# ---------------------------------------------------------------------------
def build_yacht_sport():
    reset_scene()
    mats = common_maritime_mats()
    mb = MeshBuilder("YachtSport")

    # Sleek multi-station deep-V planing hull with flared bow
    stations = [
        (-9.3, 0.04, 0.15, 0.34, 0.0, 0.95, 2.18),
        (-7.5, 0.42, 0.95, 1.24, 0.0, 0.90, 2.06),
        (-5.2, 1.15, 1.85, 2.10, 0.0, 0.85, 1.92),
        (-2.0, 1.95, 2.45, 2.55, 0.0, 0.80, 1.82),
        (2.0, 2.12, 2.52, 2.56, 0.0, 0.78, 1.76),
        (5.5, 2.14, 2.50, 2.52, 0.0, 0.76, 1.70),
        (8.6, 2.05, 2.35, 2.40, 0.0, 0.75, 1.65),
    ]
    add_lofted_hull(mb, stations, mats["hull_white"], smooth=True)
    # Navy boot stripe, hull porthole glass strip & teak swim platform
    mb.add_box_z0((4.98, 14.2, 0.22), (0.0, 1.4), 0.18, mat=mats["hull_navy"])
    for sx in (-1, 1):
        mb.add_box_z0((0.08, 6.4, 0.32), (sx * 2.42, 0.8), 1.18, mat=mats["glass"])
    mb.add_box_z0((4.4, 1.4, 0.26), (0.0, 9.0), 0.25, mat=mats["deck_teak"])
    mb.add_box_z0((3.8, 6.4, 0.15), (0.0, -4.2), 1.75, mat=mats["deck_teak"])
    mb.add_box_z0((2.4, 2.2, 0.14), (0.0, -4.8), 1.88, mat=mats["super_white"])  # Foredeck sunpad
    mb.add_box_z0((4.3, 4.2, 0.15), (0.0, 6.4), 1.45, mat=mats["deck_teak"])

    # Sculpted swept cabin deckhouse profile + wraparound dark windshield & mullions
    deckhouse_stations = [
        (-2.6, 1.72, 1.76),
        (-1.4, 2.02, 3.15),
        (1.8, 2.05, 3.15),
        (4.3, 1.98, 3.15),
    ]
    dh_rings = []
    for dy, hw, zt in deckhouse_stations:
        dh_rings.append([(-hw, dy, 1.75), (hw, dy, 1.75), (hw * 0.90, dy, zt), (-hw * 0.90, dy, zt)])
    mb.add_loft(dh_rings, mat=mats["super_white"], smooth=False, cap_start=True, cap_end=True)
    mb.add_box_z0((4.16, 5.6, 0.78), (0.0, 1.2), 2.15, mat=mats["glass"])
    mb.add_box((3.7, 1.45, 1.05), center=(0.0, -2.05, 2.60), rot=(0.68, 0.0, 0.0), mat=mats["glass"])

    # Flybridge upper deck, helm console, twin captain seats, radar arch & sun bimini
    mb.add_box_z0((3.8, 5.6, 0.42), (0.0, 1.4), 3.15, mat=mats["super_white"])
    mb.add_box_z0((3.4, 1.1, 0.78), (0.0, -0.6), 3.55, mat=mats["super_white"])
    mb.add_box((3.2, 0.35, 0.55), center=(0.0, -1.05, 4.42), rot=(0.45, 0.0, 0.0), mat=mats["glass"])
    for sx in (-0.65, 0.65):
        mb.add_box_z0((0.55, 0.52, 0.65), (sx, 0.6), 3.58, mat=mats["hull_navy"])
    mb.add_box_z0((1.6, 0.7, 0.45), (0.0, 1.8), 3.55, mat=mats["hull_navy"])
    for sx in (-1, 1):
        mb.add_box((0.28, 1.2, 1.85), center=(sx * 1.75, 2.8, 4.25), rot=(-0.25, 0.0, 0.0), mat=mats["super_white"])
    mb.add_box_z0((3.8, 0.90, 0.28), (0.0, 3.0), 5.05, mat=mats["super_white"])
    mb.add_cylinder_z0(0.32, 0.28, 0.36, xy=(0.0, 3.0), z0=5.32, segments=12, mat=mats["super_white"], smooth=True)
    mb.add_cylinder_z0(0.05, 0.03, 0.9, xy=(0.0, 3.0), z0=5.32, segments=6, mat=mats["chrome"])

    # Stainless bow pulpit rails (stanchions + top rail)
    for sx in (-1, 1):
        mb.add_cylinder_z0(0.03, 0.03, 0.65, xy=(sx * 1.3, -4.8), z0=1.85, segments=6, mat=mats["chrome"])
        mb.add_cylinder_z0(0.03, 0.03, 0.65, xy=(sx * 0.45, -8.2), z0=2.0, segments=6, mat=mats["chrome"])
        mb.add_box((0.04, 3.6, 0.04), center=(sx * 0.88, -6.5, 2.55), rot=(-0.04, 0, sx * 0.24), mat=mats["chrome"])

    add_nav_lights(mb, (1.95, 2.8, 4.9), (-1.95, 2.8, 4.9), (0.0, 3.0, 6.2), mats, r=0.08)

    mb.build_object(
        uv_scale=0.35,
        bake_ao=True,
        ao_skip_mats=("MarineGlass", "NavLightPort", "NavLightStarboard", "NavLightMast"),
        ao_ground_height=1.2,
    )
    export_glb(os.path.join(OUT_DIR, "yacht_sport.glb"), vertex_colors=True)


# ---------------------------------------------------------------------------
# 4. Dominican Fishing Boat / Yola (~9.5m x 3.1m x 3.8m)
# ---------------------------------------------------------------------------
def build_fishing_boat():
    reset_scene()
    mats = common_maritime_mats()
    teal_hull = make_pbr_mat("YolaTeal", (0.14, 0.50, 0.56), roughness=0.68)
    ochre_trim = make_pbr_mat("YolaOchre", (0.84, 0.58, 0.18), roughness=0.72)
    canopy_blue = make_pbr_mat("YolaCanopy", (0.16, 0.38, 0.68), roughness=0.78, double_sided=True)

    mb = MeshBuilder("FishingBoat")

    stations = [
        (-4.75, 0.04, 0.14, 0.26, 0.0, 0.55, 1.32),
        (-3.00, 0.65, 1.05, 1.22, 0.0, 0.50, 1.15),
        (-0.50, 1.05, 1.44, 1.54, 0.0, 0.48, 1.04),
        (2.40, 1.00, 1.40, 1.48, 0.0, 0.48, 1.00),
        (4.55, 0.85, 1.18, 1.28, 0.0, 0.46, 0.96),
    ]
    add_lofted_hull(mb, stations, teal_hull, smooth=True)

    # White sheer stripe & wooden deck benches
    mb.add_box_z0((2.8, 6.5, 0.14), (0.0, 0.8), 0.38, mat=mats["deck_teak"])
    for by in (-1.4, 0.4, 2.2):
        mb.add_box_z0((2.5, 0.34, 0.08), (0.0, by), 0.72, mat=mats["deck_teak"])

    # Small forward wheelhouse/cuddy + canvas sun awning
    mb.add_box_z0((1.75, 2.1, 1.25), (0.0, -1.6), 0.95, mat=mats["hull_white"])
    mb.add_box_z0((1.80, 0.8, 0.55), (0.0, -2.3), 1.45, mat=mats["glass"])
    # Awning frame & canvas over cockpit
    for sx in (-1, 1):
        for py in (-0.2, 2.6):
            mb.add_cylinder_z0(0.03, 0.03, 1.35, xy=(sx * 0.95, py), z0=0.95, segments=6, mat=mats["chrome"])
    mb.add_box_z0((2.15, 3.1, 0.08), (0.0, 1.2), 2.30, mat=canopy_blue)

    # Fish cooler box & outboard motor on stern
    mb.add_box_z0((0.85, 0.55, 0.50), (-0.45, 2.8), 0.52, mat=ochre_trim)
    mb.add_box_z0((0.36, 0.48, 0.78), (0.0, 4.75), 0.65, mat=mats["steel_dark"])
    # Mast pole with deck worklight
    mb.add_cylinder_z0(0.04, 0.028, 1.45, xy=(0.0, -1.6), z0=2.20, segments=6, mat=mats["chrome"])

    add_nav_lights(mb, (0.92, -1.5, 2.2), (-0.92, -1.5, 2.2), (0.0, -1.6, 3.68), mats, r=0.06)

    mb.build_object(uv_scale=0.45)
    export_glb(os.path.join(OUT_DIR, "fishing_boat.glb"))


# ---------------------------------------------------------------------------
# 5. Harbor Tugboat (~24m x 8.2m x 11.5m)
# ---------------------------------------------------------------------------
def build_tugboat():
    reset_scene()
    mats = common_maritime_mats()
    tug_red = make_pbr_mat("TugRed", (0.76, 0.14, 0.12), roughness=0.44)

    mb = MeshBuilder("Tugboat")

    stations = [
        (-11.8, 0.35, 0.85, 1.45, 0.0, 1.1, 2.9),
        (-8.2, 2.1, 3.3, 3.85, 0.0, 1.0, 2.7),
        (-2.0, 3.2, 4.0, 4.10, 0.0, 1.0, 2.5),
        (5.5, 3.1, 3.9, 4.05, 0.0, 1.0, 2.4),
        (11.4, 2.2, 3.2, 3.55, 0.0, 1.0, 2.4),
    ]
    add_lofted_hull(mb, stations, tug_red, smooth=True)

    # Heavy black rubber bow push-knees & side fendering
    mb.add_box_z0((8.35, 16.5, 0.55), (0.0, 0.5), 1.85, mat=mats["boot_black"])
    mb.add_box_z0((1.9, 1.1, 2.2), (0.0, -11.7), 0.9, mat=mats["boot_black"])

    # Main working deck & aft towing winch/bitt
    mb.add_box_z0((7.4, 20.5, 0.25), (0.0, 0.5), 2.45, mat=mats["deck_grey"])
    mb.add_cylinder_z0(0.55, 0.55, 1.2, xy=(0.0, 6.2), z0=2.65, segments=10, mat=mats["steel_dark"])
    mb.add_box_z0((2.4, 0.45, 1.3), (0.0, 8.2), 2.65, mat=mats["steel_dark"])

    # 2-tier deckhouse & 360-degree glass wheelhouse
    mb.add_box_z0((5.6, 9.2, 2.6), (0.0, -2.0), 2.65, mat=mats["super_white"])
    mb.add_box_z0((4.6, 5.2, 2.4), (0.0, -2.8), 5.25, mat=mats["super_white"])
    mb.add_box_z0((4.7, 5.3, 1.15), (0.0, -2.8), 5.95, mat=mats["glass"])
    mb.add_box_z0((5.0, 5.6, 0.35), (0.0, -2.8), 7.65, mat=mats["deck_grey"])

    # Twin tall exhaust funnels & radar mast (reaching 11.4m)
    for sx in (-1, 1):
        mb.add_cylinder_z0(0.45, 0.40, 3.6, xy=(sx * 1.45, 1.6), z0=5.25, segments=10, mat=mats["boot_black"])
        mb.add_sphere(0.38, center=(sx * 2.85, -1.5, 3.8), u_seg=8, v_seg=5, mat=mats["orange"], smooth=True)
    mb.add_cylinder_z0(0.22, 0.12, 3.4, xy=(0.0, -2.5), z0=8.0, segments=8, mat=mats["chrome"])
    mb.add_box_z0((1.6, 0.20, 0.18), (0.0, -2.5), 10.6, mat=mats["chrome"])

    add_nav_lights(mb, (2.5, -2.8, 7.2), (-2.5, -2.8, 7.2), (0.0, -2.5, 11.45), mats, r=0.14)

    mb.build_object(uv_scale=0.25)
    export_glb(os.path.join(OUT_DIR, "tugboat.glb"))


# ---------------------------------------------------------------------------
# 6. Navigation Channel Buoy (~2.2m dia x 4.2m high)
# ---------------------------------------------------------------------------
def build_buoy():
    reset_scene()
    mats = common_maritime_mats()
    buoy_red = make_pbr_mat("BuoyBeaconRed", (0.86, 0.16, 0.14), roughness=0.45)

    mb = MeshBuilder("ChannelBuoy")

    # Floating steel drum base sitting cleanly at z = 0.0
    mb.add_cylinder_z0(1.10, 1.10, 0.72, xy=(0.0, 0.0), z0=0.0, segments=14, mat=buoy_red, smooth=True)
    mb.add_cylinder_z0(1.12, 0.85, 0.35, xy=(0.0, 0.0), z0=0.72, segments=14, mat=mats["boot_black"], smooth=True)
    mb.add_cylinder_z0(0.85, 0.85, 0.12, xy=(0.0, 0.0), z0=1.07, segments=14, mat=mats["yellow"], smooth=True)

    # 4-legged tapered lattice tower
    for i in range(4):
        ang = math.pi * 0.25 + i * math.pi * 0.5
        bx, by = 0.58 * math.cos(ang), 0.58 * math.sin(ang)
        tx, ty = 0.22 * math.cos(ang), 0.22 * math.sin(ang)
        mb.add_loft(
            [
                [(bx - 0.04, by - 0.04, 1.15), (bx + 0.04, by - 0.04, 1.15), (bx + 0.04, by + 0.04, 1.15), (bx - 0.04, by + 0.04, 1.15)],
                [(tx - 0.03, ty - 0.03, 3.45), (tx + 0.03, ty - 0.03, 3.45), (tx + 0.03, ty + 0.03, 3.45), (tx - 0.03, ty + 0.03, 3.45)],
            ],
            mat=buoy_red,
            smooth=False,
        )

    # Radar reflector plates & top beacon platform + lantern
    mb.add_box_z0((0.72, 0.04, 0.65), (0.0, 0.0), 2.35, mat=mats["chrome"])
    mb.add_box_z0((0.04, 0.72, 0.65), (0.0, 0.0), 2.35, mat=mats["chrome"])
    mb.add_cylinder_z0(0.32, 0.32, 0.14, xy=(0.0, 0.0), z0=3.45, segments=10, mat=mats["yellow"], smooth=True)
    mb.add_cylinder_z0(0.16, 0.14, 0.38, xy=(0.0, 0.0), z0=3.59, segments=10, mat=mats["nav_mast"], smooth=True)
    mb.add_cylinder_z0(0.18, 0.04, 0.20, xy=(0.0, 0.0), z0=3.97, segments=10, mat=buoy_red, smooth=True)

    mb.build_object(uv_scale=0.6)
    export_glb(os.path.join(OUT_DIR, "buoy.glb"))


# ---------------------------------------------------------------------------
# 7. Speedboat (~7.2m x 2.5m x 2.0m)
# ---------------------------------------------------------------------------
def build_speedboat():
    reset_scene()
    mats = common_maritime_mats()
    accent_teal = make_pbr_mat("SpeedboatTeal", (0.08, 0.56, 0.62), roughness=0.24, coat=0.7)

    mb = MeshBuilder("Speedboat")

    stations = [
        (-3.60, 0.03, 0.10, 0.20, 0.0, 0.42, 0.92),
        (-2.10, 0.45, 0.85, 1.00, 0.0, 0.38, 0.88),
        (0.20, 0.88, 1.18, 1.24, 0.0, 0.36, 0.84),
        (2.40, 0.95, 1.18, 1.22, 0.0, 0.35, 0.80),
        (3.40, 0.90, 1.10, 1.15, 0.0, 0.34, 0.76),
    ]
    add_lofted_hull(mb, stations, mats["hull_white"], smooth=True)

    # Racing teal side accent & open cockpit floor
    mb.add_box_z0((2.48, 4.6, 0.16), (0.0, 0.6), 0.54, mat=accent_teal)
    mb.add_box_z0((1.85, 3.2, 0.12), (0.0, 1.2), 0.35, mat=mats["deck_teak"])

    # Wraparound tinted windshield + helm console + seats
    mb.add_box((1.95, 0.75, 0.52), center=(0.0, -0.35, 1.05), rot=(0.55, 0.0, 0.0), mat=mats["glass"])
    mb.add_box_z0((0.72, 0.48, 0.68), (0.35, -0.15), 0.46, mat=mats["super_white"])
    for sx in (-0.42, 0.42):
        mb.add_box_z0((0.48, 0.46, 0.56), (sx, 0.65), 0.46, mat=accent_teal)
    mb.add_box_z0((1.75, 0.65, 0.42), (0.0, 2.2), 0.48, mat=mats["super_white"])

    # Wake tower arch + twin outboard motors
    for sx in (-1, 1):
        mb.add_cylinder_z0(0.035, 0.035, 1.15, xy=(sx * 0.98, 0.55), z0=0.82, segments=6, mat=mats["chrome"])
        mb.add_box_z0((0.32, 0.44, 0.82), (sx * 0.42, 3.55), 0.32, mat=mats["boot_black"])
    mb.add_box_z0((2.05, 0.08, 0.08), (0.0, 0.55), 1.92, mat=mats["chrome"])

    add_nav_lights(mb, (1.02, 0.55, 1.94), (-1.02, 0.55, 1.94), (0.0, 0.55, 2.02), mats, r=0.05)

    mb.build_object(uv_scale=0.5)
    export_glb(os.path.join(OUT_DIR, "speedboat.glb"))


# ---------------------------------------------------------------------------
# 8. Caribbean Cruising Sailboat (~13.5m x 4.1m x 16.5m mast)
# ---------------------------------------------------------------------------
def build_sailboat():
    reset_scene()
    mats = common_maritime_mats()
    sail_cloth = make_pbr_mat("SailCanvas", (0.96, 0.94, 0.88), roughness=0.66, double_sided=True)

    mb = MeshBuilder("Sailboat")

    stations = [
        (-6.85, 0.04, 0.14, 0.26, 0.0, 0.68, 1.52),
        (-5.20, 0.28, 0.72, 0.98, 0.0, 0.60, 1.36),
        (-3.20, 0.68, 1.42, 1.66, 0.0, 0.56, 1.24),
        (-1.00, 0.96, 1.88, 2.04, 0.0, 0.55, 1.18),
        (2.60, 0.92, 1.82, 1.95, 0.0, 0.55, 1.15),
        (6.40, 0.65, 1.35, 1.52, 0.0, 0.55, 1.12),
    ]
    add_lofted_hull(mb, stations, mats["hull_white"], smooth=True)

    # Navy hull shear band, teak cockpit, sculpted coachroof with portlights & helm pedestal
    mb.add_box_z0((3.92, 9.6, 0.20), (0.0, 0.6), 0.72, mat=mats["hull_navy"])
    mb.add_box_z0((2.4, 6.2, 0.52), (0.0, -0.4), 1.15, mat=mats["super_white"])
    mb.add_box_z0((2.48, 3.8, 0.22), (0.0, -0.2), 1.36, mat=mats["glass"])
    mb.add_box_z0((2.6, 3.2, 0.18), (0.0, 4.1), 1.08, mat=mats["deck_teak"])
    mb.add_cylinder_z0(0.12, 0.10, 0.95, xy=(0.0, 5.1), z0=1.20, segments=8, mat=mats["super_white"])
    mb.add_frustum(0.42, 0.42, 0.06, segments=12, center=(0.0, 4.95, 1.95), rot=(math.pi / 2, 0, 0), mat=mats["chrome"])

    # Tall tapered aluminum mast (z=1.6 to 16.5m) + boom + twin spreaders + standing rigging stays
    mb.add_cylinder_z0(0.11, 0.065, 14.9, xy=(0.0, -0.6), z0=1.6, segments=10, mat=mats["chrome"], smooth=True)
    mb.add_frustum(0.07, 0.055, 4.8, segments=8, center=(0.0, 1.8, 2.55), rot=(math.pi / 2, 0, 0), mat=mats["chrome"], smooth=True)
    mb.add_box_z0((2.4, 0.06, 0.06), (0.0, -0.6), 7.8, mat=mats["chrome"])
    mb.add_box_z0((1.7, 0.05, 0.05), (0.0, -0.6), 12.0, mat=mats["chrome"])
    # Forestay, backstay & side shrouds
    mb.add_box((0.025, 0.025, 15.0), center=(0.0, -3.5, 8.9), rot=(-0.38, 0.0, 0.0), mat=mats["chrome"])
    mb.add_box((0.025, 0.025, 16.4), center=(0.0, 2.8, 8.8), rot=(0.42, 0.0, 0.0), mat=mats["chrome"])
    for sx in (-1, 1):
        mb.add_box((0.025, 0.025, 14.8), center=(sx * 0.92, -0.6, 8.8), rot=(0.0, -sx * 0.12, 0.0), mat=mats["chrome"])

    # Multi-segment cambered billowing mainsail & headsail jib (curved lofted strips)
    idx_sail = mb.mat_idx(sail_cloth)
    uv_layer = mb.bm.loops.layers.uv.verify()

    def add_cambered_sail(luff_bot, clew, luff_top, camber_x, rows=5):
        pts_grid = []
        for r in range(rows + 1):
            vt = r / rows
            lx = luff_bot[0] + (luff_top[0] - luff_bot[0]) * vt
            ly = luff_bot[1] + (luff_top[1] - luff_bot[1]) * vt
            lz = luff_bot[2] + (luff_top[2] - luff_bot[2]) * vt
            # Leech tapers cleanly from clew up to head
            rx = clew[0] + (luff_top[0] - clew[0]) * vt
            ry = clew[1] + (luff_top[1] - clew[1]) * vt
            rz = clew[2] + (luff_top[2] - clew[2]) * vt
            row_verts = []
            cols = 4
            for c in range(cols + 1):
                ut = c / cols
                belly = camber_x * math.sin(math.pi * ut) * math.sin(math.pi * (0.15 + 0.78 * (1.0 - vt * 0.75)))
                px = lx + (rx - lx) * ut + belly
                py = ly + (ry - ly) * ut
                pz = lz + (rz - lz) * ut
                row_verts.append((mb.bm.verts.new((px, py, pz)), (ut, vt)))
            pts_grid.append(row_verts)
        for r in range(rows):
            for c in range(4):
                v00, uv00 = pts_grid[r][c]
                v10, uv10 = pts_grid[r][c + 1]
                v11, uv11 = pts_grid[r + 1][c + 1]
                v01, uv01 = pts_grid[r + 1][c]
                f = mb.bm.faces.new((v00, v10, v11, v01))
                f.material_index = idx_sail
                f.smooth = True
                for lp, uv in zip(f.loops, (uv00, uv10, uv11, uv01)):
                    lp[uv_layer].uv = uv

    add_cambered_sail((0.0, -0.48, 2.7), (0.0, 4.15, 2.7), (0.0, -0.48, 16.1), camber_x=0.44, rows=5)
    add_cambered_sail((0.0, -6.2, 1.65), (0.0, -1.0, 2.15), (0.0, -0.68, 15.2), camber_x=-0.30, rows=5)

    add_nav_lights(mb, (0.45, -6.1, 1.55), (-0.45, -6.1, 1.55), (0.0, -0.6, 16.55), mats, r=0.06)

    mb.build_object(
        uv_scale=0.35,
        preserve_winding_mats=("SailCanvas",),
        preserve_uv_mats=("SailCanvas",),
        bake_ao=True,
        ao_skip_mats=("MarineGlass", "SailCanvas", "NavLightPort", "NavLightStarboard", "NavLightMast"),
        ao_ground_height=1.2,
    )
    export_glb(os.path.join(OUT_DIR, "sailboat.glb"), vertex_colors=True)


def build_all():
    builders = [
        build_cargo_ship,
        build_ferry_don_diego,
        build_yacht_sport,
        build_fishing_boat,
        build_tugboat,
        build_buoy,
        build_speedboat,
        build_sailboat,
    ]
    for fn in builders:
        print(f"Building {fn.__name__}...")
        fn()


if __name__ == "__main__":
    build_all()
