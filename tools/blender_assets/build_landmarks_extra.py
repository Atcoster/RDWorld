r"""
build_landmarks_extra.py — Generates 4 Santo Domingo waterfront & Zona Colonial landmark GLBs.
Run via:
  blender --background --python tools/blender_assets/build_landmarks_extra.py

Exports to assets/landmarks/:
  - palacio_consistorial.glb  (~42m x 38m x 22m)
  - cafe_conde_penalba.glb    (~17m x 14m x 9.5m)
  - puerta_san_diego.glb      (~20m x 6.5m x 8.8m)
  - terminal_don_diego.glb    (~105m x 32m x 12m)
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
# 1. Palacio Consistorial (~42m x 38m x 22m) — Matches Reference 3
# ---------------------------------------------------------------------------
def build_palacio_consistorial():
    reset_scene()
    stucco_white = make_pbr_mat("ConsistorialWhite", (0.93, 0.91, 0.86), roughness=0.72)
    limestone = make_pbr_mat("ConsistorialLimestone", (0.85, 0.80, 0.70), roughness=0.80)
    plinth_stone = make_pbr_mat("ConsistorialPlinth", (0.68, 0.64, 0.56), roughness=0.88)
    gallery_ochre = make_pbr_mat("ConsistorialOchre", (0.76, 0.66, 0.45), roughness=0.82)
    mahogany = make_pbr_mat("ConsistorialMahogany", (0.20, 0.12, 0.07), roughness=0.66)
    iron = make_pbr_mat("ConsistorialIron", (0.11, 0.12, 0.13), roughness=0.45, metallic=0.78)
    copper_patina = make_pbr_mat("ConsistorialPatina", (0.28, 0.48, 0.42), roughness=0.52, metallic=0.35)
    terracotta = make_pbr_mat("ConsistorialRoof", (0.58, 0.29, 0.18), roughness=0.84)
    clock_face = make_pbr_mat("ConsistorialClock", (0.96, 0.95, 0.90), roughness=0.35)
    glass = make_pbr_mat("ConsistorialGlass", (0.14, 0.22, 0.28), roughness=0.16, metallic=0.32)
    lantern = make_pbr_mat(
        "ConsistorialLantern",
        (1.0, 0.88, 0.62),
        roughness=0.22,
        emission=(1.0, 0.82, 0.44),
        emission_strength=1.4,
    )

    mb = MeshBuilder("PalacioConsistorial")

    # Stepped granite/limestone corner plinth (42m x 38m x 0.45m)
    mb.add_box_z0((42.0, 38.0, 0.45), (0.0, 0.0), 0.0, mat=plinth_stone)

    # Recessed inner courtyard/gallery core so front & side colonnades have true walk-under depth!
    mb.add_box_z0((35.6, 31.6, 12.6), (0.0, 1.2), 0.45, mat=gallery_ochre)
    # 2nd floor slab & roof slab bridging out to the colonnade perimeter
    mb.add_box_z0((41.2, 37.2, 0.55), (0.0, 0.0), 6.25, mat=limestone)
    mb.add_box_z0((41.4, 37.4, 0.70), (0.0, 0.0), 12.65, mat=limestone)
    # Pitched low terracotta roof behind parapet
    mb.add_gable_roof(38.0, 32.0, 13.3, 1.8, center_xy=(0.0, 0.5), axis="X", mat=terracotta)

    # Front (-Y -> glTF +Z) & Rear (+Y) Arched Portico Colonnades (7 bays across 41m)
    bay_span = 4.0
    pier_w = 1.25
    pitch = bay_span + pier_w
    for sy in (-1, 1):
        fy = sy * 17.8
        for i in range(7):
            bx = (i - 3) * pitch
            # Ground-floor semicircular arch arcade
            mb.add_arch_opening((bx, fy), 0.45, span=bay_span, pier_w=pier_w, arch_h=5.2, depth=1.25, mat=stucco_white, arch_segs=6)
            # Upper-floor arched colonnade bay
            mb.add_arch_opening((bx, fy), 6.80, span=bay_span, pier_w=pier_w, arch_h=5.0, depth=1.15, mat=stucco_white, arch_segs=6)
            # Recessed mahogany French doors + glass fanlight on inner gallery wall
            mb.add_box_z0((2.0, 0.30, 3.8), (bx, sy * 16.5), 0.55, mat=mahogany)
            mb.add_box_z0((2.0, 0.30, 3.6), (bx, sy * 16.5), 6.95, mat=glass)
            # Wrought-iron upper balcony railing
            mb.add_box_z0((bay_span + 0.2, 0.14, 1.05), (bx, fy + sy * 0.62), 6.80, mat=iron)
            # Fluted neoclassical pilasters between bays with molded capitals
            px = bx + pitch * 0.5
            if i < 6:
                mb.add_box_z0((0.68, 0.45, 5.4), (px, fy + sy * 0.68), 0.55, mat=limestone)
                mb.add_box_z0((0.92, 0.62, 0.38), (px, fy + sy * 0.72), 5.85, mat=limestone)
                mb.add_box_z0((0.62, 0.45, 5.2), (px, fy + sy * 0.68), 6.90, mat=limestone)
                mb.add_box_z0((0.88, 0.62, 0.38), (px, fy + sy * 0.72), 12.00, mat=limestone)
            # Warm hanging carriage lantern under front arcade arches
            if sy == -1 and i % 2 == 1:
                mb.add_cylinder_z0(0.18, 0.14, 0.38, xy=(bx, fy + 1.1), z0=4.5, segments=6, mat=lantern)

    # Left (-X) & Right (+X) Side Arched Colonnades (6 bays across 35m)
    for sx in (-1, 1):
        fx = sx * 20.1
        for j in range(6):
            by = (j - 2.5) * pitch
            mb.add_arch_opening((fx, by), 0.45, span=bay_span, pier_w=pier_w, arch_h=5.2, depth=1.25, rot_z=math.pi / 2, mat=stucco_white, arch_segs=6)
            mb.add_arch_opening((fx, by), 6.80, span=bay_span, pier_w=pier_w, arch_h=5.0, depth=1.15, rot_z=math.pi / 2, mat=stucco_white, arch_segs=6)
            mb.add_box_z0((0.30, 2.0, 3.8), (sx * 17.9, by), 0.55, mat=mahogany)
            mb.add_box_z0((0.30, 2.0, 3.6), (sx * 17.9, by), 6.95, mat=glass)
            mb.add_box_z0((0.14, bay_span + 0.2, 1.05), (fx + sx * 0.62, by), 6.80, mat=iron)

    # Bold corner neoclassical quoins & bracketed corner cornice piers (prominent in Ref 3!)
    for sx in (-1, 1):
        for sy in (-1, 1):
            cx, cy = sx * 20.0, sy * 17.8
            mb.add_box_z0((2.1, 2.1, 12.5), (cx, cy), 0.45, mat=limestone)
            mb.add_box_z0((2.5, 2.5, 0.7), (cx, cy), 6.15, mat=limestone)
            mb.add_box_z0((2.6, 2.6, 0.9), (cx, cy), 12.45, mat=limestone)

    # Projecting neoclassical entablature & roof balustrade parapet (z = 13.3 to 14.6m)
    mb.add_box_z0((42.2, 38.2, 0.55), (0.0, 0.0), 12.95, mat=limestone)
    for sy in (-1, 1):
        mb.add_box_z0((41.4, 0.55, 1.05), (0.0, sy * 18.2), 13.50, mat=stucco_white)
    for sx in (-1, 1):
        mb.add_box_z0((0.55, 36.8, 1.05), (sx * 20.4, 0.0), 13.50, mat=stucco_white)

    # Central neoclassical triangular pediment on front (-Y) facade
    mb.add_box_z0((16.5, 2.4, 1.2), (0.0, -17.6), 13.4, mat=limestone)
    mb.add_gable_roof(16.8, 2.6, 14.5, 2.6, center_xy=(0.0, -17.6), axis="Y", mat=limestone)

    # Iconic Octagonal Clock & Bell Cupola Tower (z = 13.4 to 22.0m!)
    tx, ty = 0.0, -11.5
    # Square clock-stage tower base (5.6m x 5.6m, z = 13.4 to 17.2m)
    mb.add_box_z0((5.6, 5.6, 3.8), (tx, ty), 13.4, mat=stucco_white)
    mb.add_box_z0((6.1, 6.1, 0.45), (tx, ty), 17.0, mat=limestone)
    # Circular clock faces on front & sides
    for rot_c, ox, oy in (
        ((math.pi / 2, 0, 0), 0.0, -2.86),
        ((math.pi / 2, 0, 0), 0.0, 2.86),
        ((0, math.pi / 2, 0), -2.86, 0.0),
        ((0, math.pi / 2, 0), 2.86, 0.0),
    ):
        mb.add_frustum(1.05, 1.05, 0.18, segments=12, center=(tx + ox, ty + oy, 15.4), rot=rot_c, mat=iron)
        mb.add_frustum(0.88, 0.88, 0.22, segments=12, center=(tx + ox, ty + oy, 15.4), rot=rot_c, mat=clock_face)

    # Octagonal louvered belfry stage (z = 17.4 to 19.8m)
    mb.add_cylinder_z0(2.35, 2.25, 2.35, xy=(tx, ty), z0=17.45, segments=8, mat=stucco_white, smooth=False)
    for i in range(8):
        ang = (2.0 * math.pi * i) / 8.0
        px, py = tx + 2.20 * math.cos(ang), ty + 2.20 * math.sin(ang)
        mb.add_cylinder_z0(0.16, 0.14, 2.2, xy=(px, py), z0=17.45, segments=6, mat=limestone)
        mid_ang = ang + math.pi / 8.0
        lx, ly = tx + 2.15 * math.cos(mid_ang), ty + 2.15 * math.sin(mid_ang)
        mb.add_box_z0((0.75, 0.22, 1.4), (lx, ly), 17.9, rot_z=mid_ang + math.pi / 2, mat=mahogany)

    # Molded cupola cornice, copper-patina dome & brass finial (up to 22.0m)
    mb.add_cylinder_z0(2.65, 2.55, 0.35, xy=(tx, ty), z0=19.75, segments=8, mat=limestone, smooth=False)
    mb.add_dome(2.15, 1.45, (tx, ty, 20.1), u_seg=8, rings=4, mat=copper_patina, smooth=False)
    mb.add_cylinder_z0(0.10, 0.03, 0.75, xy=(tx, ty), z0=21.45, segments=6, mat=iron)

    mb.build_object(uv_scale=0.18)
    export_glb(os.path.join(OUT_DIR, "palacio_consistorial.glb"))


# ---------------------------------------------------------------------------
# 2. Hotel Conde / Café Conde de Peñalba (~17m x 14m x 9.5m) — Matches Ref 3
# ---------------------------------------------------------------------------
def build_cafe_conde_penalba():
    reset_scene()
    stucco_cream = make_pbr_mat("CondeCream", (0.92, 0.87, 0.76), roughness=0.74)
    ochre_trim = make_pbr_mat("CondeOchre", (0.76, 0.56, 0.28), roughness=0.76)
    mahogany = make_pbr_mat("CondeWood", (0.20, 0.11, 0.06), roughness=0.68)
    iron = make_pbr_mat("CondeIron", (0.10, 0.11, 0.12), roughness=0.45, metallic=0.80)
    terracotta = make_pbr_mat("CondeRoof", (0.60, 0.28, 0.16), roughness=0.84)
    awning_red = make_pbr_mat("CondeAwningRed", (0.74, 0.14, 0.14), roughness=0.72, double_sided=True)
    awning_cream = make_pbr_mat("CondeAwningCream", (0.95, 0.91, 0.82), roughness=0.74, double_sided=True)
    cafe_glass = make_pbr_mat(
        "CondeCafeGlass",
        (0.18, 0.15, 0.12),
        roughness=0.18,
        emission=(0.95, 0.74, 0.42),
        emission_strength=0.45,
    )

    mb = MeshBuilder("CafeCondePenalba")

    # Curved-corner colonial building footprint (~17m X x 14m Y, rounded at front-left (-X, -Y) corner!)
    # Build polygon with 4-segment chamfered/curved corner at (-8.5, -7.0)
    r_corner = 3.8
    cx_c, cy_c = -8.5 + r_corner, -7.0 + r_corner  # (-4.7, -3.2)
    fp_pts = [
        (8.5, -7.0),
        (8.5, 7.0),
        (-8.5, 7.0),
    ]
    for k in range(5):
        ang = math.pi - (math.pi * 0.5) * (k / 4.0)
        fp_pts.append((cx_c + r_corner * math.cos(ang), cy_c - r_corner * math.sin(ang)))

    # Stone sidewalk plinth (z=0.0 to 0.25m)
    mb.add_prism(fp_pts, 0.0, 0.25, mat=ochre_trim)
    # Recessed ground floor café core behind arched gallery (inset ~1.6m on front/left)
    inner_pts = [
        (8.2, -5.4),
        (8.2, 6.7),
        (-6.9, 6.7),
        (-6.9, -3.0),
        (-4.5, -5.4),
    ]
    mb.add_prism(inner_pts, 0.25, 3.60, mat=cafe_glass)
    # Main 2nd & 3rd floor curved-corner building volume (z=3.60 to 9.15m)
    mb.add_prism(fp_pts, 3.60, 9.15, mat=stucco_cream)

    # Golden-ochre horizontal stringcourses & roof parapet cornice (up to 9.50m)
    for hz, h_t in ((3.45, 0.30), (6.30, 0.26), (9.00, 0.32)):
        band_pts = [(x * 1.025, y * 1.025) for x, y in fp_pts]
        mb.add_prism(band_pts, hz, hz + h_t, mat=ochre_trim)
    mb.add_prism(fp_pts, 9.15, 9.50, mat=terracotta)

    # Ground-floor arched sidewalk gallery along front (-Y = -6.7m) & curved corner
    for ax in (-1.8, 1.8, 5.4):
        mb.add_arch_opening((ax, -6.55), 0.25, span=2.55, pier_w=0.72, arch_h=3.05, depth=0.85, mat=ochre_trim, arch_segs=6)
    for ay in (-0.2, 3.4):
        mb.add_arch_opening((-8.05, ay), 0.25, span=2.55, pier_w=0.72, arch_h=3.05, depth=0.85, rot_z=math.pi / 2, mat=ochre_trim, arch_segs=6)
    # Corner curved arcade piers & arch header
    for k in range(4):
        a0 = math.pi - (math.pi * 0.5) * (k / 4.0)
        a1 = math.pi - (math.pi * 0.5) * ((k + 1) / 4.0)
        am = 0.5 * (a0 + a1)
        px = cx_c + (r_corner - 0.35) * math.cos(am)
        py = cy_c - (r_corner - 0.35) * math.sin(am)
        mb.add_box_z0((0.68, 0.68, 3.30), (px, py), 0.25, rot_z=-am, mat=ochre_trim)

    # Striped red & cream café awnings projecting over sidewalk gallery (-Y & -X)
    stripe_w = 0.85
    for i in range(12):
        sx = -4.2 + i * stripe_w
        s_mat = awning_red if i % 2 == 0 else awning_cream
        mb.add_box((stripe_w + 0.02, 1.95, 0.08), center=(sx, -7.85, 2.85), rot=(-0.36, 0.0, 0.0), mat=s_mat)
        # Scalloped valance edge
        mb.add_box_z0((stripe_w + 0.02, 0.06, 0.24), (sx, -8.75), 2.35, mat=s_mat)
    for j in range(9):
        sy = -2.2 + j * stripe_w
        s_mat = awning_red if j % 2 == 0 else awning_cream
        mb.add_box((1.95, stripe_w + 0.02, 0.08), center=(-9.35, sy, 2.85), rot=(0.0, 0.36, 0.0), mat=s_mat)
        mb.add_box_z0((0.06, stripe_w + 0.02, 0.24), (-10.25, sy), 2.35, mat=s_mat)

    # 2nd & 3rd floor dark mahogany louvered French doors, shutters, and projecting wrought-iron balconies!
    for fz in (3.85, 6.65):
        # Front (-Y) bays
        for wx in (-1.8, 1.8, 5.4):
            mb.add_box_z0((1.35, 0.30, 2.15), (wx, -6.98), fz, mat=mahogany)
            # Balcony slab & iron railing
            mb.add_box_z0((2.45, 0.78, 0.16), (wx, -7.32), fz - 0.16, mat=ochre_trim)
            mb.add_box_z0((2.45, 0.08, 0.90), (wx, -7.68), fz, mat=iron)
        # Side (-X) bays
        for wy in (-0.2, 3.4):
            mb.add_box_z0((0.30, 1.35, 2.15), (-8.48, wy), fz, mat=mahogany)
            mb.add_box_z0((0.78, 2.45, 0.16), (-8.82, wy), fz - 0.16, mat=ochre_trim)
            mb.add_box_z0((0.08, 2.45, 0.90), (-9.18, wy), fz, mat=iron)
        # Curved corner balcony & radial wrought-iron railing (signature feature in Ref 3!)
        for k in range(4):
            am = math.pi - (math.pi * 0.5) * ((k + 0.5) / 4.0)
            bx = cx_c + (r_corner + 0.32) * math.cos(am)
            by = cy_c - (r_corner + 0.32) * math.sin(am)
            mb.add_box_z0((1.55, 0.72, 0.16), (bx, by), fz - 0.16, rot_z=am + math.pi * 0.5, mat=ochre_trim)
            rx = cx_c + (r_corner + 0.65) * math.cos(am)
            ry = cy_c - (r_corner + 0.65) * math.sin(am)
            mb.add_box_z0((1.55, 0.08, 0.90), (rx, ry), fz, rot_z=am + math.pi * 0.5, mat=iron)

    mb.build_object(uv_scale=0.25)
    export_glb(os.path.join(OUT_DIR, "cafe_conde_penalba.glb"))


# ---------------------------------------------------------------------------
# 3. Puerta de San Diego / Puerta de la Mar (~20m x 6.5m x 8.8m) — Matches Ref 2
# ---------------------------------------------------------------------------
def build_puerta_san_diego():
    reset_scene()
    coral = make_pbr_mat("SanDiegoCoral", (0.76, 0.68, 0.54), roughness=0.90)
    coral_dark = make_pbr_mat("SanDiegoBase", (0.56, 0.49, 0.39), roughness=0.94)
    coral_trim = make_pbr_mat("SanDiegoTrim", (0.85, 0.78, 0.64), roughness=0.82)
    mahogany = make_pbr_mat("SanDiegoGateWood", (0.22, 0.13, 0.07), roughness=0.74)
    iron = make_pbr_mat("SanDiegoGateIron", (0.14, 0.15, 0.16), roughness=0.48, metallic=0.80)

    mb = MeshBuilder("PuertaSanDiego")

    # Stone threshold plinth (20m x 6.5m x 0.35m)
    mb.add_box_z0((20.0, 6.5, 0.35), (0.0, 0.0), 0.0, mat=coral_dark)

    # Central monumental colonial gateway block & semicircular carriage arch
    mb.add_arch_opening((0.0, 0.0), 0.35, span=3.8, pier_w=1.8, arch_h=4.9, depth=3.2, mat=coral_trim, arch_segs=8)
    # Recessed open heavy mahogany double gate leaves inside archway
    for sx in (-1, 1):
        mb.add_box_z0((0.26, 1.55, 4.1), (sx * 1.65, 0.8), 0.35, mat=mahogany)
        mb.add_box_z0((0.28, 1.55, 0.14), (sx * 1.65, 0.8), 1.4, mat=iron)
        mb.add_box_z0((0.28, 1.55, 0.14), (sx * 1.65, 0.8), 3.1, mat=iron)

    # Flanking classical Doric pilasters, entablature & carved heraldic pediment (z = 5.2 to 8.8m)
    for sx in (-1, 1):
        mb.add_box_z0((1.1, 0.55, 5.4), (sx * 3.15, -1.72), 0.35, mat=coral_trim)
        mb.add_box_z0((1.35, 0.72, 0.45), (sx * 3.15, -1.75), 5.65, mat=coral_trim)
    mb.add_box_z0((8.6, 3.6, 1.15), (0.0, 0.0), 5.85, mat=coral)
    mb.add_box_z0((9.0, 3.9, 0.45), (0.0, 0.0), 6.95, mat=coral_trim)
    mb.add_gable_roof(8.8, 3.8, 7.35, 1.45, center_xy=(0.0, 0.0), axis="Y", mat=coral_trim)
    # Carved stone escutcheon plaque on tympanum
    mb.add_cylinder_z0(0.68, 0.68, 0.45, xy=(0.0, -1.92), z0=6.1, segments=8, rot_z=0.0, mat=coral_trim)

    # Flanking battered colonial batería defensive wall wings (extending to +/- 9.8m)
    for sx in (-1, 1):
        wx = sx * 6.8
        mb.add_box_z0((6.0, 2.8, 4.6), (wx, 0.4), 0.35, mat=coral)
        mb.add_box_z0((6.2, 3.1, 0.40), (wx, 0.4), 4.95, mat=coral_trim)
        # Rampart merlons along wall top
        for mx in (-1.8, 0.6):
            mb.add_box_z0((1.35, 0.75, 0.95), (wx + mx, -0.75), 5.35, mat=coral_trim)

    # Corner colonial watch garita turret on the river-facing end (+X)
    mb.add_cylinder_z0(1.25, 1.15, 2.4, xy=(9.4, -0.6), z0=5.15, segments=10, mat=coral_trim, smooth=True)
    mb.add_dome(1.25, 1.05, (9.4, -0.6, 7.55), u_seg=10, rings=4, mat=coral_trim, smooth=True)

    mb.build_object(uv_scale=0.22)
    export_glb(os.path.join(OUT_DIR, "puerta_san_diego.glb"))


from build_terminal_don_diego import build_terminal_don_diego  # noqa: E402


def build_all():
    builders = [
        build_palacio_consistorial,
        build_cafe_conde_penalba,
        build_puerta_san_diego,
        build_terminal_don_diego,
    ]
    for fn in builders:
        print(f"Building {fn.__name__}...")
        fn()


if __name__ == "__main__":
    build_all()
