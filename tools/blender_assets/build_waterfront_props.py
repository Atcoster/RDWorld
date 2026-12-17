r"""
build_waterfront_props.py — Generates 4 waterfront & port infrastructure prop GLBs.
Run via:
  blender --background --python tools/blender_assets/build_waterfront_props.py

Exports to assets/props/:
  - dock_pier.glb
  - cleat_bollard.glb
  - port_crane.glb
  - terminal_canopy.glb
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


# ---------------------------------------------------------------------------
# 1. Modular Port Pier / Finger Dock (~10m x 24m x 2.4m, minY = 0)
# ---------------------------------------------------------------------------
def build_dock_pier():
    reset_scene()
    concrete = make_pbr_mat("PierConcrete", (0.68, 0.67, 0.64), roughness=0.86)
    timber = make_pbr_mat("PierTimber", (0.42, 0.29, 0.18), roughness=0.82)
    piling = make_pbr_mat("PierPiling", (0.28, 0.23, 0.18), roughness=0.90)
    rubber = make_pbr_mat("PierFender", (0.10, 0.10, 0.11), roughness=0.84)
    yellow = make_pbr_mat("PierSafetyYellow", (0.90, 0.72, 0.12), roughness=0.48)
    steel = make_pbr_mat("PierSteel", (0.34, 0.36, 0.39), roughness=0.45, metallic=0.72)

    mb = MeshBuilder("DockPier")

    # Cylindrical pilings resting cleanly at z = 0.0 up to deck/post height
    for px in (-4.4, 0.0, 4.4):
        for py in (-10.5, -5.25, 0.0, 5.25, 10.5):
            mb.add_cylinder_z0(0.24, 0.22, 1.55, xy=(px, py), z0=0.0, segments=8, mat=piling, smooth=True)

    # Transverse pile caps & longitudinal stringer beams
    for py in (-10.5, -5.25, 0.0, 5.25, 10.5):
        mb.add_box_z0((9.4, 0.42, 0.30), (0.0, py), 1.32, mat=concrete)
    for px in (-4.2, 4.2):
        mb.add_box_z0((0.36, 24.0, 0.26), (px, 0.0), 1.46, mat=timber)

    # Main concrete/hardwood pier deck slab (10.0m x 24.0m, top at z = 1.78m)
    mb.add_box_z0((10.0, 24.0, 0.26), (0.0, 0.0), 1.52, mat=concrete)
    # Recessed timber boardwalk center strip
    mb.add_box_z0((7.6, 23.6, 0.06), (0.0, 0.0), 1.76, mat=timber)

    # Yellow safety edge bull-rails along port & starboard edges
    for sx in (-1, 1):
        mb.add_box_z0((0.28, 24.0, 0.14), (sx * 4.86, 0.0), 1.78, mat=yellow)
        # Cylindrical rubber fenders along pier sides
        for fy in (-9.0, -3.0, 3.0, 9.0):
            mb.add_frustum(0.22, 0.22, 1.4, segments=8, center=(sx * 5.08, fy, 1.25), rot=(math.pi / 2, 0, 0), mat=rubber)
        # Mooring cleats & low pier safety bollards
        for cy in (-8.0, 0.0, 8.0):
            mb.add_cylinder_z0(0.14, 0.12, 0.46, xy=(sx * 4.55, cy), z0=1.82, segments=8, mat=steel)
            mb.add_box_z0((0.18, 0.44, 0.10), (sx * 4.55, cy), 2.26, mat=yellow)

    mb.build_object(uv_scale=0.35)
    export_glb(os.path.join(OUT_DIR, "dock_pier.glb"))


# ---------------------------------------------------------------------------
# 2. Marine Cleat / Mooring Bollard (~0.56m x 0.38m x 0.52m, minY = 0)
# ---------------------------------------------------------------------------
def build_cleat_bollard():
    reset_scene()
    iron = make_pbr_mat("MarineCastIron", (0.14, 0.15, 0.16), roughness=0.50, metallic=0.76)
    yellow = make_pbr_mat("BollardYellow", (0.90, 0.72, 0.10), roughness=0.44)

    mb = MeshBuilder("CleatBollard")

    # Bolted steel baseplate at z = 0.0
    mb.add_box_z0((0.54, 0.36, 0.05), (0.0, 0.0), 0.0, mat=iron)
    for sx in (-0.20, 0.20):
        for sy in (-0.11, 0.11):
            mb.add_cylinder_z0(0.025, 0.025, 0.03, xy=(sx, sy), z0=0.05, segments=6, mat=iron)

    # Heavy mooring pillar + mushroom/T-horn cap
    mb.add_cylinder_z0(0.14, 0.12, 0.34, xy=(0.0, 0.0), z0=0.05, segments=10, mat=iron, smooth=True)
    mb.add_cylinder_z0(0.15, 0.15, 0.06, xy=(0.0, 0.0), z0=0.35, segments=10, mat=yellow, smooth=True)
    mb.add_frustum(0.065, 0.055, 0.56, segments=8, center=(0.0, 0.0, 0.44), rot=(0, math.pi / 2, 0), mat=iron, smooth=True)
    mb.add_cylinder_z0(0.16, 0.12, 0.08, xy=(0.0, 0.0), z0=0.44, segments=10, mat=yellow, smooth=True)

    mb.build_object(uv_scale=1.0)
    export_glb(os.path.join(OUT_DIR, "cleat_bollard.glb"))


# ---------------------------------------------------------------------------
# 3. Harbor Slewing Port Crane (~10.5m x 22m x 26m, minY = 0)
# ---------------------------------------------------------------------------
def build_port_crane():
    reset_scene()
    crane_red = make_pbr_mat("PortCraneRed", (0.80, 0.20, 0.12), roughness=0.45)
    crane_white = make_pbr_mat("PortCraneWhite", (0.92, 0.91, 0.88), roughness=0.48)
    steel_dark = make_pbr_mat("PortCraneSteel", (0.18, 0.19, 0.21), roughness=0.52, metallic=0.78)
    yellow = make_pbr_mat("PortCraneYellow", (0.92, 0.72, 0.12), roughness=0.42)
    glass = make_pbr_mat("CraneCabGlass", (0.12, 0.22, 0.30), roughness=0.12, metallic=0.45)

    mb = MeshBuilder("PortCrane")

    # 4-legged steel portal rail base (z = 0.0 to 6.5m)
    for sx in (-1, 1):
        for sy in (-1, 1):
            bx, by = sx * 3.8, sy * 3.8
            tx, ty = sx * 2.1, sy * 2.1
            mb.add_box_z0((1.1, 1.5, 0.7), (bx, by), 0.0, mat=steel_dark)
            mb.add_loft(
                [
                    [(bx - 0.35, by - 0.35, 0.7), (bx + 0.35, by - 0.35, 0.7), (bx + 0.35, by + 0.35, 0.7), (bx - 0.35, by + 0.35, 0.7)],
                    [(tx - 0.30, ty - 0.30, 6.2), (tx + 0.30, ty - 0.30, 6.2), (tx + 0.30, ty + 0.30, 6.2), (tx - 0.30, ty + 0.30, 6.2)],
                ],
                mat=crane_red,
                smooth=False,
            )

    # Portal ring platform & slewing turret
    mb.add_box_z0((5.2, 5.2, 0.8), (0.0, 0.0), 6.2, mat=crane_red)
    mb.add_cylinder_z0(1.8, 1.8, 1.0, xy=(0.0, 0.0), z0=7.0, segments=12, mat=steel_dark)

    # Machinery house & counterweight (aft +Y) + glass operator cab (front -Y)
    mb.add_box_z0((3.8, 5.8, 3.4), (0.0, 1.2), 8.0, mat=crane_white)
    mb.add_box_z0((4.0, 1.6, 2.2), (0.0, 4.4), 8.0, mat=steel_dark)
    mb.add_box_z0((1.8, 2.2, 2.4), (1.8, -2.0), 8.4, mat=crane_white)
    mb.add_box_z0((1.85, 1.6, 1.4), (1.8, -2.4), 9.0, mat=glass)

    # Tall A-frame gantry mast (z = 11.4 to 18.8m)
    for sx in (-1, 1):
        mb.add_box((0.36, 0.36, 7.6), center=(sx * 1.1, 0.4, 15.0), rot=(0.12, 0.0, 0.0), mat=crane_red)
    mb.add_box_z0((2.5, 0.5, 0.5), (0.0, 0.85), 18.5, mat=crane_red)

    # Angled jib boom reaching out toward -Y (glTF +Z, up to z = 25.8m, y = -14.5m)
    mb.add_box((0.9, 19.5, 1.0), center=(0.0, -7.2, 18.2), rot=(0.68, 0.0, 0.0), mat=crane_red)
    # Guy cable stays from A-frame apex to boom tip and counterweight
    mb.add_box((0.08, 14.8, 0.08), center=(0.0, -6.2, 22.0), rot=(0.45, 0.0, 0.0), mat=steel_dark)
    mb.add_box((0.08, 6.2, 0.08), center=(0.0, 2.8, 14.8), rot=(-0.95, 0.0, 0.0), mat=steel_dark)

    # Hoist cable & yellow cargo spreader hook hanging from boom tip
    mb.add_cylinder_z0(0.06, 0.06, 11.5, xy=(0.0, -14.2), z0=13.5, segments=6, mat=steel_dark)
    mb.add_box_z0((2.4, 4.8, 0.65), (0.0, -14.2), 12.8, mat=yellow)

    mb.build_object(uv_scale=0.22)
    export_glb(os.path.join(OUT_DIR, "port_crane.glb"))


# ---------------------------------------------------------------------------
# 4. Passenger Terminal Shade Canopy (~14m x 8m x 5.2m, minY = 0)
# ---------------------------------------------------------------------------
def build_terminal_canopy():
    reset_scene()
    steel_white = make_pbr_mat("CanopySteelWhite", (0.93, 0.93, 0.91), roughness=0.35, metallic=0.35)
    steel_dark = make_pbr_mat("CanopySteelDark", (0.22, 0.24, 0.27), roughness=0.45, metallic=0.75)
    membrane = make_pbr_mat("CanopyMembrane", (0.96, 0.96, 0.94), roughness=0.58, double_sided=True)
    glass = make_pbr_mat("CanopyWindbreak", (0.14, 0.26, 0.34), roughness=0.14, metallic=0.35, alpha=0.48)
    led_warm = make_pbr_mat(
        "CanopyLED",
        (1.0, 0.94, 0.80),
        roughness=0.2,
        emission=(1.0, 0.92, 0.74),
        emission_strength=1.4,
    )

    mb = MeshBuilder("TerminalCanopy")

    # 3 Pairs of tubular V-columns on concrete footings at z = 0.0
    for cx in (-5.6, 0.0, 5.6):
        mb.add_cylinder_z0(0.28, 0.26, 0.35, xy=(cx, 0.0), z0=0.0, segments=10, mat=steel_dark)
        for sy in (-1, 1):
            mb.add_box((0.18, 0.18, 4.35), center=(cx, sy * 1.15, 2.35), rot=(sy * 0.48, 0.0, 0.0), mat=steel_white)

    # Transverse arched canopy ribs & longitudinal purlins (z = 4.2 to 5.2m)
    for cx in (-5.6, 0.0, 5.6):
        mb.add_box_z0((0.26, 7.8, 0.26), (cx, 0.0), 4.25, mat=steel_white)
    for py in (-3.6, 0.0, 3.6):
        mb.add_box_z0((13.6, 0.20, 0.20), (0.0, py), 4.40, mat=steel_white)

    # Vaulted tensile white roof membrane (gentle center crown at z = 5.15m)
    mb.add_box((14.0, 4.1, 0.14), center=(0.0, -1.95, 4.82), rot=(-0.18, 0.0, 0.0), mat=membrane)
    mb.add_box((14.0, 4.1, 0.14), center=(0.0, 1.95, 4.82), rot=(0.18, 0.0, 0.0), mat=membrane)
    mb.add_box_z0((14.0, 0.4, 0.18), (0.0, 0.0), 5.05, mat=steel_white)

    # Recessed LED ceiling light strip & passenger glass windbreak / queue rail
    mb.add_box_z0((12.4, 0.22, 0.08), (0.0, 0.0), 4.30, mat=led_warm)
    mb.add_box_z0((10.8, 0.08, 1.85), (0.0, 0.0), 0.35, mat=glass)
    for qx in (-5.0, -2.5, 0.0, 2.5, 5.0):
        mb.add_cylinder_z0(0.04, 0.04, 0.95, xy=(qx, -2.4), z0=0.0, segments=8, mat=steel_dark)
    mb.add_box_z0((10.0, 0.05, 0.05), (0.0, -2.4), 0.90, mat=steel_white)

    mb.build_object(uv_scale=0.35)
    export_glb(os.path.join(OUT_DIR, "terminal_canopy.glb"))


def build_all():
    builders = [
        build_dock_pier,
        build_cleat_bollard,
        build_port_crane,
        build_terminal_canopy,
    ]
    for fn in builders:
        print(f"Building {fn.__name__}...")
        fn()


if __name__ == "__main__":
    build_all()
