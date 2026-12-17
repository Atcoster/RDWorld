r"""
build_vehicles.py — Generates 9 authentic Dominican vehicle GLBs (+Z forward, bottom tires at y=0).
Run via:
  blender --background --python tools/blender_assets/build_vehicles.py

Coordinate convention:
- Built in Blender facing -Y (front = -Y, rear = +Y, up = +Z, ground = Z=0).
- Exported with glTF Y-up (`export_yup=True`), which maps:
    Blender +X -> glTF +X (Driver LEFT, Dominican LHD)
    Blender -X -> glTF -X (Curb/Passenger RIGHT)
    Blender +Z -> glTF +Y (UP)
    Blender -Y -> glTF +Z (FORWARD)
- Each wheel is a separate object centered at its axle `(x, y, radius)` and named
  `Wheel_Front_L`, `Wheel_Front_R`, `Wheel_Rear_L`, `Wheel_Rear_R` (or `Wheel_Front`, `Wheel_Rear` for motoconcho)
  so Three.js can directly spin (`rotation.x`) and steer (`rotation.y`) front wheels!
"""
import math
import os
import sys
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

OUT_DIR = os.path.join(ASSETS_DIR, "vehicles")


def common_vehicle_mats():
    return {
        "tire": make_pbr_mat("TireRubber", (0.07, 0.07, 0.08), roughness=0.88),
        "rim": make_pbr_mat("AlloyRim", (0.76, 0.78, 0.82), roughness=0.26, metallic=0.88),
        "glass": make_pbr_mat(
            "CarGlass",
            (0.11, 0.19, 0.25),
            roughness=0.08,
            metallic=0.28,
            alpha=0.38,
            coat=0.6,
            double_sided=False,
        ),
        "bumper": make_pbr_mat("BumperTrim", (0.12, 0.12, 0.14), roughness=0.62),
        "chrome": make_pbr_mat("ChromeTrim", (0.86, 0.88, 0.90), roughness=0.18, metallic=0.95),
        "grille": make_pbr_mat("GrilleDark", (0.08, 0.08, 0.09), roughness=0.55, metallic=0.35),
        "headlight": make_pbr_mat(
            "Headlight",
            (0.98, 0.98, 0.90),
            roughness=0.12,
            emission=(1.0, 0.97, 0.84),
            emission_strength=1.2,
        ),
        "taillight": make_pbr_mat(
            "Taillight",
            (0.85, 0.08, 0.06),
            roughness=0.18,
            emission=(0.95, 0.08, 0.05),
            emission_strength=1.1,
        ),
        "amber": make_pbr_mat(
            "TurnSignal",
            (0.95, 0.58, 0.06),
            roughness=0.22,
            emission=(0.95, 0.55, 0.05),
            emission_strength=0.6,
        ),
        # Interior materials (prefix "Interior_" required by src/traffic.js)
        "int_floor": make_pbr_mat("Interior_Floor", (0.10, 0.10, 0.11), roughness=0.92),
        "int_dash": make_pbr_mat("Interior_Dash", (0.15, 0.16, 0.18), roughness=0.78),
        "int_seat": make_pbr_mat("Interior_Seat", (0.22, 0.21, 0.23), roughness=0.84),
        "int_wheel": make_pbr_mat("Interior_Wheel", (0.09, 0.09, 0.10), roughness=0.62),
        "int_headliner": make_pbr_mat("Interior_Headliner", (0.48, 0.47, 0.44), roughness=0.88),
    }


def add_wheel_object(name, x, y, radius, width, mats, segs=20):
    """Create a detailed wheel mesh object centered at its axle (x, y, radius) so bottom touches z=0."""
    wb = MeshBuilder(name)
    # Beveled tire carcass + sidewall shoulder
    wb.add_frustum(radius, radius, width * 0.84, segments=segs, center=(0, 0, 0), rot=(0, math.pi / 2, 0), mat=mats["tire"], smooth=True)
    for sx in (-1, 1):
        wb.add_frustum(radius * 0.94, radius, width * 0.08, segments=segs, center=(sx * width * 0.46, 0, 0), rot=(0, sx * math.pi / 2, 0), mat=mats["tire"], smooth=True)
    rim_r = radius * 0.62
    wb.add_frustum(rim_r, rim_r, width + 0.012, segments=segs, center=(0, 0, 0), rot=(0, math.pi / 2, 0), mat=mats["rim"], smooth=True)
    # Inner brake rotor disc & hub cap
    wb.add_frustum(rim_r * 0.72, rim_r * 0.72, width * 0.45, segments=12, center=(0, 0, 0), rot=(0, math.pi / 2, 0), mat=mats["grille"], smooth=True)
    wb.add_frustum(rim_r * 0.34, rim_r * 0.28, width + 0.032, segments=10, center=(0, 0, 0), rot=(0, math.pi / 2, 0), mat=mats["chrome"], smooth=True)
    for i in range(5):
        ang = (2.0 * math.pi * i) / 5.0
        wb.add_box(
            (width + 0.025, rim_r * 1.76, radius * 0.10),
            center=(0, 0, 0),
            rot=(ang, 0, 0),
            mat=mats["chrome"],
        )
    return wb.build_object(uv_scale=1.0, location=(x, y, radius))


def add_sculpted_profile(mb, half_w, profile_yz, mat, smooth=False):
    """Extrude a 2D (y, z) side profile loop symmetrically across X = [-half_w, +half_w]."""
    idx = mb.mat_idx(mat)
    n = len(profile_yz)
    left = [mb.bm.verts.new((-half_w, y, z)) for y, z in profile_yz]
    right = [mb.bm.verts.new((half_w, y, z)) for y, z in profile_yz]
    area = sum(
        profile_yz[i][0] * profile_yz[(i + 1) % n][1]
        - profile_yz[(i + 1) % n][0] * profile_yz[i][1]
        for i in range(n)
    )
    if area < 0:
        left.reverse()
        right.reverse()
    faces = []
    try:
        faces.append(mb.bm.faces.new(list(reversed(left))))
        faces.append(mb.bm.faces.new(right))
    except ValueError:
        pass
    for i in range(n):
        ni = (i + 1) % n
        try:
            faces.append(mb.bm.faces.new((left[i], left[ni], right[ni], right[i])))
        except ValueError:
            pass
    for f in faces:
        f.material_index = idx
        f.smooth = smooth
    return faces


def add_outward_quad(mb, pts, mat, expected_normal):
    """Create a single-sided quad whose winding guarantees its face normal aligns with `expected_normal`."""
    p0, p1, p2, p3 = [Vector(p) for p in pts]
    nrm = (p1 - p0).cross(p2 - p0)
    exp = Vector(expected_normal)
    ordered = [p0, p1, p2, p3] if nrm.dot(exp) >= 0.0 else [p0, p3, p2, p1]
    verts = [mb.bm.verts.new(tuple(p)) for p in ordered]
    f = mb.bm.faces.new(verts)
    f.material_index = mb.mat_idx(mat)
    f.smooth = False
    return f


def add_pillar_beam(mb, p0, p1, wx, wy, mat):
    """Add a lofted 4-sided pillar beam connecting bottom point p0 to top point p1."""
    hx, hy = wx * 0.5, wy * 0.5
    r0 = [
        (p0[0] - hx, p0[1] - hy, p0[2]),
        (p0[0] + hx, p0[1] - hy, p0[2]),
        (p0[0] + hx, p0[1] + hy, p0[2]),
        (p0[0] - hx, p0[1] + hy, p0[2]),
    ]
    r1 = [
        (p1[0] - hx, p1[1] - hy, p1[2]),
        (p1[0] + hx, p1[1] - hy, p1[2]),
        (p1[0] + hx, p1[1] + hy, p1[2]),
        (p1[0] - hx, p1[1] + hy, p1[2]),
    ]
    mb.add_loft([r0, r1], mat=mat, smooth=False, cap_start=True, cap_end=True)


def add_hollow_tub(
    mb,
    half_w,
    y_front,
    y_rear,
    z_bot,
    z_top,
    wall_t,
    floor_t,
    mat_outer,
    mat_floor,
    mat_under=None,
    front_wall=True,
    rear_wall=True,
):
    """Build a hollow lower cabin tub (floor pan + left/right door walls + front/rear bulkheads)."""
    len_y = y_rear - y_front
    cy = (y_front + y_rear) * 0.5
    wall_h = z_top - z_bot

    # Underbody pan & interior carpet floor
    if mat_under is not None:
        mb.add_box_z0((half_w * 2.0 - 0.14, len_y, floor_t * 0.45), (0.0, cy), z_bot - floor_t * 0.35, mat=mat_under)
    mb.add_box_z0((half_w * 2.0 - wall_t * 1.4, len_y, floor_t), (0.0, cy), z_bot, mat=mat_floor)

    # Left (+X) & Right (-X) door/quarter lower walls
    for sx in (-1, 1):
        mb.add_box_z0((wall_t, len_y, wall_h), (sx * (half_w - wall_t * 0.5), cy), z_bot, mat=mat_outer)

    # Front firewall & rear bulkhead
    if front_wall:
        mb.add_box_z0((half_w * 2.0, wall_t, wall_h), (0.0, y_front + wall_t * 0.5), z_bot, mat=mat_outer)
    if rear_wall:
        mb.add_box_z0((half_w * 2.0, wall_t, wall_h), (0.0, y_rear - wall_t * 0.5), z_bot, mat=mat_outer)


def add_open_greenhouse(
    mb,
    w_bot,
    w_top,
    y_f_bot,
    y_f_top,
    y_r_top,
    y_r_bot,
    z_bot,
    z_top,
    mat_body,
    mat_headliner,
    mat_glass,
    b_pillar_y=None,
    d_pillar_y=None,
):
    """Build a hollow open cabin greenhouse with A/B/C(/D) pillars, roof cap, headliner, and single-sided CarGlass."""
    roof_t = 0.055
    roof_len = y_r_top - y_f_top
    roof_cy = (y_f_top + y_r_top) * 0.5

    # Roof cap (outer body paint + interior headliner)
    mb.add_box_z0((w_top * 2.0, roof_len, roof_t * 0.72), (0.0, roof_cy), z_top - roof_t * 0.72, mat=mat_body)
    mb.add_box_z0((w_top * 2.0 - 0.12, roof_len - 0.08, roof_t * 0.45), (0.0, roof_cy), z_top - roof_t * 1.05, mat=mat_headliner)

    # Side roof rails
    for sx in (-1, 1):
        mb.add_box_z0((0.08, roof_len, 0.06), (sx * (w_top - 0.04), roof_cy), z_top - 0.06, mat=mat_body)

    # Front & rear A/C pillars
    pw = 0.075
    for sx in (-1, 1):
        add_pillar_beam(
            mb,
            (sx * (w_bot - 0.045), y_f_bot + 0.04, z_bot - 0.01),
            (sx * (w_top - 0.045), y_f_top + 0.04, z_top - 0.02),
            pw,
            0.085,
            mat_body,
        )
        add_pillar_beam(
            mb,
            (sx * (w_bot - 0.045), y_r_bot - 0.04, z_bot - 0.01),
            (sx * (w_top - 0.045), y_r_top - 0.04, z_top - 0.02),
            pw,
            0.11,
            mat_body,
        )

    # Optional B-pillars and D-pillars
    side_splits_y = []
    if b_pillar_y is not None:
        side_splits_y.append(b_pillar_y)
        for sx in (-1, 1):
            add_pillar_beam(
                mb,
                (sx * (w_bot - 0.045), b_pillar_y, z_bot - 0.01),
                (sx * (w_top - 0.045), b_pillar_y, z_top - 0.02),
                0.065,
                0.09,
                mat_body,
            )
    if d_pillar_y is not None:
        side_splits_y.append(d_pillar_y)
        for sx in (-1, 1):
            add_pillar_beam(
                mb,
                (sx * (w_bot - 0.045), d_pillar_y, z_bot - 0.01),
                (sx * (w_top - 0.045), d_pillar_y, z_top - 0.02),
                0.065,
                0.09,
                mat_body,
            )

    # Single-sided outward-facing windshield (-Y / +Z)
    ws_w_b = w_bot - 0.08
    ws_w_t = w_top - 0.08
    add_outward_quad(
        mb,
        [
            (-ws_w_b, y_f_bot + 0.02, z_bot + 0.01),
            (ws_w_b, y_f_bot + 0.02, z_bot + 0.01),
            (ws_w_t, y_f_top + 0.02, z_top - 0.04),
            (-ws_w_t, y_f_top + 0.02, z_top - 0.04),
        ],
        mat_glass,
        expected_normal=(0.0, -1.0, 0.5),
    )

    # Single-sided outward-facing rear window (+Y / +Z)
    add_outward_quad(
        mb,
        [
            (ws_w_b, y_r_bot - 0.02, z_bot + 0.01),
            (-ws_w_b, y_r_bot - 0.02, z_bot + 0.01),
            (-ws_w_t, y_r_top - 0.02, z_top - 0.04),
            (ws_w_t, y_r_top - 0.02, z_top - 0.04),
        ],
        mat_glass,
        expected_normal=(0.0, 1.0, 0.5),
    )

    # Side window bays split cleanly between A, B, (D), C pillars
    bay_edges = [
        (y_f_bot + 0.08, y_f_top + 0.08),
        *[(sy - 0.045, sy - 0.045) for sy in side_splits_y],
        (y_r_bot - 0.08, y_r_top - 0.08),
    ]
    # Build contiguous bay pairs: (A -> B), (B -> C or D), etc.
    bays = []
    anchors_bot = [y_f_bot + 0.08]
    anchors_top = [y_f_top + 0.08]
    for sy in side_splits_y:
        anchors_bot.append(sy - 0.04)
        anchors_top.append(sy - 0.04)
        bays.append(((anchors_bot[-2], anchors_top[-2]), (anchors_bot[-1], anchors_top[-1])))
        anchors_bot[-1] = sy + 0.04
        anchors_top[-1] = sy + 0.04
    bays.append(((anchors_bot[-1], anchors_top[-1]), (y_r_bot - 0.08, y_r_top - 0.08)))

    for sx in (-1, 1):
        xb = sx * (w_bot - 0.03)
        xt = sx * (w_top - 0.03)
        for (yb0, yt0), (yb1, yt1) in bays:
            if yb1 - yb0 < 0.08:
                continue
            add_outward_quad(
                mb,
                [
                    (xb, yb0, z_bot + 0.01),
                    (xb, yb1, z_bot + 0.01),
                    (xt, yt1, z_top - 0.04),
                    (xt, yt0, z_top - 0.04),
                ],
                mat_glass,
                expected_normal=(float(sx), 0.0, 0.2),
            )


def add_seat(mb, x, y, z_cushion_top, mats, width=0.46, depth=0.44, back_h=0.38, lean=0.18):
    """Build a sculpted interior seat whose cushion top sits at `z_cushion_top` (low headrest so driver head/shoulders stay visible)."""
    # Pedestal & seat cushion
    mb.add_box_z0((width * 0.72, depth * 0.72, 0.14), (x, y), z_cushion_top - 0.20, mat=mats["int_floor"])
    mb.add_box_z0((width, depth, 0.10), (x, y - 0.02), z_cushion_top - 0.10, mat=mats["int_seat"])
    # Reclined backrest (+Y is toward rear of vehicle)
    mb.add_box(
        (width * 0.92, 0.09, back_h),
        center=(x, y + depth * 0.42 + lean * 0.20, z_cushion_top + back_h * 0.45),
        rot=(-lean, 0.0, 0.0),
        mat=mats["int_seat"],
    )
    # Compact headrest (~0.475m max above cushion so driver head/shoulders remain clearly visible)
    mb.add_box(
        (width * 0.42, 0.07, 0.11),
        center=(x, y + depth * 0.47 + lean * 0.42, z_cushion_top + back_h + 0.04),
        rot=(-lean * 0.5, 0.0, 0.0),
        mat=mats["int_seat"],
    )


def add_steering_wheel(mb, x, y, z, mats, radius=0.17, tilt=0.48):
    """Build an interior steering wheel and steering column facing the driver at +X."""
    # Steering column reaching forward (-Y) into dashboard
    mb.add_frustum(
        0.032,
        0.038,
        0.34,
        segments=8,
        center=(x, y - 0.15, z - 0.07),
        rot=(math.pi / 2 + tilt * 0.65, 0.0, 0.0),
        mat=mats["int_dash"],
        smooth=True,
    )
    # Center horn hub
    mb.add_frustum(
        radius * 0.34,
        radius * 0.30,
        0.045,
        segments=10,
        center=(x, y, z),
        rot=(math.pi / 2 - tilt, 0.0, 0.0),
        mat=mats["int_wheel"],
        smooth=True,
    )
    # Segmented wheel rim + 3 spokes
    segs = 12
    cos_t = math.cos(tilt)
    sin_t = math.sin(tilt)
    for i in range(segs):
        a0 = (2.0 * math.pi * i) / segs
        a1 = (2.0 * math.pi * (i + 1)) / segs
        am = 0.5 * (a0 + a1)
        seg_len = 2.0 * radius * math.sin(math.pi / segs) + 0.01
        lx = radius * math.cos(am)
        lz_local = radius * math.sin(am)
        wx = x + lx
        wy = y + lz_local * sin_t
        wz = z + lz_local * cos_t
        mb.add_box(
            (seg_len, 0.032, 0.032),
            center=(wx, wy, wz),
            rot=(-tilt, am + math.pi * 0.5, 0.0),
            mat=mats["int_wheel"],
        )
    for ang in (0.0, math.pi, -math.pi * 0.5):
        lx = radius * 0.5 * math.cos(ang)
        lz_local = radius * 0.5 * math.sin(ang)
        mb.add_box(
            (radius * 0.92, 0.025, 0.025),
            center=(x + lx, y + lz_local * sin_t, z + lz_local * cos_t),
            rot=(-tilt, ang, 0.0),
            mat=mats["int_wheel"],
        )


def add_car_interior(
    mb,
    mats,
    seat_x,
    seat_y,
    seat_z,
    w_inner,
    y_dash,
    z_floor,
    z_belt,
    has_rear_bench=True,
    y_rear_bench=0.80,
    wheel_r=0.17,
):
    """Populate dashboard, center console, steering wheel at +X, front seats, and optional rear bench."""
    # Dashboard spanning inner cabin width
    dash_h = max(0.24, z_belt - z_floor - 0.16)
    mb.add_box_z0((w_inner * 1.94, 0.30, dash_h), (0.0, y_dash), z_belt - dash_h, mat=mats["int_dash"])
    # Instrument gauge hood on driver (+X) side
    mb.add_box_z0((0.42, 0.24, 0.10), (seat_x, y_dash + 0.02), z_belt - 0.02, mat=mats["int_dash"])
    # Center console tunnel between front seats
    mb.add_box_z0((0.22, 0.90, 0.22), (0.0, seat_y - 0.22), z_floor, mat=mats["int_dash"])

    # Driver (+X) and front passenger (-X) seats
    add_seat(mb, seat_x, seat_y, seat_z, mats)
    add_seat(mb, -seat_x, seat_y, seat_z, mats)

    # Steering wheel on driver (+X) side
    add_steering_wheel(mb, seat_x, seat_y - 0.40, seat_z + 0.25, mats, radius=wheel_r)

    # Rear bench seat (low backrest kept near beltline so rear window sightline stays open)
    if has_rear_bench:
        mb.add_box_z0((w_inner * 1.78, 0.48, 0.14), (0.0, y_rear_bench), seat_z - 0.14, mat=mats["int_seat"])
        mb.add_box(
            (w_inner * 1.76, 0.11, 0.36),
            center=(0.0, y_rear_bench + 0.24, seat_z + 0.15),
            rot=(-0.18, 0.0, 0.0),
            mat=mats["int_seat"],
        )


def add_common_details(mb, half_w, y_front, y_rear, z_bumper, z_light, z_mirror, y_mirror, mats):
    """Add crisp bumpers, slatted grille, framed headlights/taillights, plates, and mirror stalks."""
    mb.add_beveled_box_z0((half_w * 2.04, 0.20, 0.24), (0, y_front - 0.04), z_bumper, bevel=0.03, mat=mats["bumper"])
    mb.add_beveled_box_z0((half_w * 2.04, 0.20, 0.24), (0, y_rear + 0.04), z_bumper, bevel=0.03, mat=mats["bumper"])
    # Slatted front grille + chrome surround bar
    mb.add_box_z0((half_w * 1.08, 0.08, 0.23), (0, y_front - 0.04), z_light - 0.03, mat=mats["grille"])
    mb.add_box_z0((half_w * 1.12, 0.04, 0.035), (0, y_front - 0.075), z_light + 0.18, mat=mats["chrome"])
    mb.add_box_z0((half_w * 1.06, 0.04, 0.025), (0, y_front - 0.075), z_light + 0.07, mat=mats["chrome"])
    # Front & rear license plates
    mb.add_box_z0((0.36, 0.03, 0.15), (0, y_front - 0.145), z_bumper + 0.05, mat=mats["chrome"])
    mb.add_box_z0((0.36, 0.03, 0.15), (0, y_rear + 0.145), z_bumper + 0.14, mat=mats["chrome"])
    for sx in (-1, 1):
        # Headlight housing + amber indicator
        mb.add_box_z0((0.34, 0.10, 0.16), (sx * (half_w - 0.26), y_front - 0.04), z_light, mat=mats["headlight"])
        mb.add_box_z0((0.08, 0.105, 0.14), (sx * (half_w - 0.08), y_front - 0.035), z_light + 0.01, mat=mats["amber"])
        # Taillight housing + amber rear turn signal
        mb.add_box_z0((0.36, 0.10, 0.16), (sx * (half_w - 0.26), y_rear + 0.04), z_light + 0.03, mat=mats["taillight"])
        mb.add_box_z0((0.10, 0.105, 0.07), (sx * (half_w - 0.16), y_rear + 0.045), z_light + 0.12, mat=mats["amber"])
        # Side mirror stalk & aerodynamic housing
        mb.add_box_z0((0.08, 0.05, 0.04), (sx * (half_w + 0.02), y_mirror), z_mirror - 0.01, mat=mats["bumper"])
        mb.add_beveled_box_z0((0.17, 0.12, 0.10), (sx * (half_w + 0.11), y_mirror + 0.02), z_mirror, bevel=0.02, mat=mats["bumper"])


# ---------------------------------------------------------------------------
# 1. Sedan & 4. Taxi (~4.42m long, 1.80m wide, 1.44m high)
# Seat in Three.js: (0.36, 0.56, 0.08) -> Blender: (0.36, -0.08, 0.56)
# ---------------------------------------------------------------------------
def build_sedan(out_name="sedan.glb", body_color=(0.76, 0.78, 0.80), is_taxi=False):
    reset_scene()
    mats = common_vehicle_mats()
    paint = make_pbr_mat("CarPaint", body_color, roughness=0.22, metallic=0.38, coat=0.80)

    mb = MeshBuilder("TaxiBody" if is_taxi else "SedanBody")

    # Sculpted front hood (y=-2.20 to -1.00) and rear trunk deck (y=1.36 to 2.20)
    hood_profile = [
        (-2.18, 0.28),
        (-2.22, 0.56),
        (-2.16, 0.72),
        (-1.82, 0.84),
        (-1.00, 0.91),
        (-1.00, 0.28),
    ]
    trunk_profile = [
        (1.36, 0.28),
        (1.36, 0.92),
        (2.12, 0.87),
        (2.22, 0.62),
        (2.15, 0.28),
    ]
    add_sculpted_profile(mb, 0.87, hood_profile, paint)
    add_sculpted_profile(mb, 0.87, trunk_profile, paint)

    # Hollow cabin tub (y=-1.02 to 1.38, z=0.28 to 0.90)
    add_hollow_tub(
        mb,
        half_w=0.87,
        y_front=-1.02,
        y_rear=1.38,
        z_bot=0.28,
        z_top=0.90,
        wall_t=0.11,
        floor_t=0.08,
        mat_outer=paint,
        mat_floor=mats["int_floor"],
        mat_under=mats["bumper"],
        front_wall=False,
        rear_wall=False,
    )

    # Side rocker skirts, flared wheel-arch eyebrows, door handles & dual chrome exhaust tips
    for sx in (-1, 1):
        mb.add_box_z0((0.06, 2.04, 0.12), (sx * 0.88, -0.01), 0.27, mat=mats["bumper"])
        for wy in (-1.36, 1.34):
            mb.add_box_z0((0.05, 0.72, 0.08), (sx * 0.88, wy), 0.66, mat=paint)
        for hy in (-0.18, 0.74):
            mb.add_box_z0((0.04, 0.16, 0.04), (sx * 0.88, hy), 0.76, mat=mats["chrome"])
        mb.add_frustum(0.04, 0.04, 0.16, segments=8, center=(sx * 0.56, 2.22, 0.26), rot=(math.pi / 2, 0, 0), mat=mats["chrome"], smooth=True)
    # Subtle rear trunk lip spoiler
    mb.add_box_z0((1.62, 0.12, 0.05), (0.0, 2.10), 0.88, mat=paint)

    # Open hollow greenhouse frame + single-sided CarGlass
    add_open_greenhouse(
        mb,
        w_bot=0.83,
        w_top=0.66,
        y_f_bot=-1.00,
        y_f_top=-0.42,
        y_r_top=0.86,
        y_r_bot=1.38,
        z_bot=0.89,
        z_top=1.44,
        mat_body=paint,
        mat_headliner=mats["int_headliner"],
        mat_glass=mats["glass"],
        b_pillar_y=0.24,
    )

    add_car_interior(
        mb,
        mats,
        seat_x=0.36,
        seat_y=-0.08,
        seat_z=0.56,
        w_inner=0.74,
        y_dash=-0.84,
        z_floor=0.36,
        z_belt=0.88,
        has_rear_bench=True,
        y_rear_bench=0.80,
    )

    add_common_details(mb, 0.87, -2.18, 2.18, z_bumper=0.28, z_light=0.60, z_mirror=0.90, y_mirror=-0.78, mats=mats)

    if is_taxi:
        stripe_mat = make_pbr_mat("TaxiStripe", (0.12, 0.12, 0.14), roughness=0.5)
        sign_mat = make_pbr_mat(
            "TaxiSign",
            (1.0, 0.82, 0.12),
            roughness=0.22,
            emission=(1.0, 0.80, 0.15),
            emission_strength=1.5,
        )
        for sx in (-1, 1):
            mb.add_box_z0((0.03, 3.4, 0.10), (sx * 0.88, 0.0), 0.62, mat=stripe_mat)
            # Checker blocks along taxi side beltline
            for ci in range(-5, 6, 2):
                mb.add_box_z0((0.035, 0.16, 0.06), (sx * 0.885, ci * 0.24), 0.64, mat=sign_mat)
        mb.add_box_z0((0.58, 0.26, 0.05), (0, 0.05), 1.44, mat=mats["bumper"])
        mb.add_beveled_box_z0((0.52, 0.20, 0.16), (0, 0.05), 1.49, bevel=0.025, mat=sign_mat)

    mb.build_object(
        uv_scale=0.6,
        preserve_winding_mats=("CarGlass",),
        bake_ao=True,
        ao_skip_mats=("CarGlass", "Headlight", "Taillight", "TurnSignal", "TaxiSign"),
        ao_ground_height=0.8,
        ao_min=0.84,
    )

    r = 0.32
    add_wheel_object("Wheel_Front_L",  0.84, -1.36, r, 0.21, mats)
    add_wheel_object("Wheel_Front_R", -0.84, -1.36, r, 0.21, mats)
    add_wheel_object("Wheel_Rear_L",   0.84,  1.34, r, 0.21, mats)
    add_wheel_object("Wheel_Rear_R",  -0.84,  1.34, r, 0.21, mats)

    export_glb(os.path.join(OUT_DIR, out_name), vertex_colors=True)


# ---------------------------------------------------------------------------
# 2. SUV / Yipeta (~4.72m long, 1.92m wide, 1.76m high)
# Seat in Three.js: (0.42, 0.74, 0.16) -> Blender: (0.42, -0.16, 0.74)
# ---------------------------------------------------------------------------
def build_suv():
    reset_scene()
    mats = common_vehicle_mats()
    paint = make_pbr_mat("SUVPaint", (0.18, 0.22, 0.28), roughness=0.22, metallic=0.42, coat=0.8)

    mb = MeshBuilder("SUVBody")

    hood_profile = [
        (-2.34, 0.36),
        (-2.36, 0.78),
        (-2.18, 1.04),
        (-1.02, 1.12),
        (-1.02, 0.36),
    ]
    tail_profile = [
        (2.18, 0.36),
        (2.18, 1.12),
        (2.34, 0.96),
        (2.36, 0.48),
        (2.24, 0.36),
    ]
    add_sculpted_profile(mb, 0.94, hood_profile, paint)
    add_sculpted_profile(mb, 0.94, tail_profile, paint)

    for sx in (-1, 1):
        mb.add_box_z0((0.12, 2.30, 0.10), (sx * 0.95, 0.0), 0.34, mat=mats["bumper"])

    add_hollow_tub(
        mb,
        half_w=0.94,
        y_front=-1.04,
        y_rear=2.20,
        z_bot=0.38,
        z_top=1.11,
        wall_t=0.12,
        floor_t=0.10,
        mat_outer=paint,
        mat_floor=mats["int_floor"],
        mat_under=mats["bumper"],
        front_wall=False,
        rear_wall=False,
    )

    add_open_greenhouse(
        mb,
        w_bot=0.90,
        w_top=0.74,
        y_f_bot=-1.04,
        y_f_top=-0.46,
        y_r_top=1.84,
        y_r_bot=2.22,
        z_bot=1.10,
        z_top=1.74,
        mat_body=paint,
        mat_headliner=mats["int_headliner"],
        mat_glass=mats["glass"],
        b_pillar_y=0.26,
        d_pillar_y=1.18,
    )

    for sx in (-1, 1):
        mb.add_box_z0((0.06, 2.15, 0.06), (sx * 0.62, 0.68), 1.74, mat=mats["chrome"])

    add_car_interior(
        mb,
        mats,
        seat_x=0.42,
        seat_y=-0.16,
        seat_z=0.74,
        w_inner=0.80,
        y_dash=-0.86,
        z_floor=0.48,
        z_belt=1.08,
        has_rear_bench=True,
        y_rear_bench=0.82,
    )

    add_common_details(mb, 0.94, -2.35, 2.35, z_bumper=0.36, z_light=0.80, z_mirror=1.14, y_mirror=-0.82, mats=mats)

    mb.build_object(uv_scale=0.6, preserve_winding_mats=("CarGlass",))

    r = 0.39
    add_wheel_object("Wheel_Front_L",  0.92, -1.48, r, 0.25, mats)
    add_wheel_object("Wheel_Front_R", -0.92, -1.48, r, 0.25, mats)
    add_wheel_object("Wheel_Rear_L",   0.92,  1.44, r, 0.25, mats)
    add_wheel_object("Wheel_Rear_R",  -0.92,  1.44, r, 0.25, mats)

    export_glb(os.path.join(OUT_DIR, "suv.glb"))


# ---------------------------------------------------------------------------
# 3. Double-Cab Pickup Truck (~5.12m long, 1.88m wide, 1.76m high)
# Seat in Three.js: (0.42, 0.76, 0.34) -> Blender: (0.42, -0.34, 0.76)
# ---------------------------------------------------------------------------
def build_pickup():
    reset_scene()
    mats = common_vehicle_mats()
    paint = make_pbr_mat("PickupPaint", (0.72, 0.16, 0.14), roughness=0.26, metallic=0.32, coat=0.7)
    liner = make_pbr_mat("BedLiner", (0.10, 0.10, 0.11), roughness=0.85)

    mb = MeshBuilder("PickupBody")

    hood_profile = [
        (-2.54, 0.38),
        (-2.56, 0.84),
        (-2.36, 1.08),
        (-1.20, 1.14),
        (-1.20, 0.38),
    ]
    add_sculpted_profile(mb, 0.92, hood_profile, paint)

    # Hollow double-cab tub (y=-1.22 to 0.76, z=0.38 to 1.13)
    add_hollow_tub(
        mb,
        half_w=0.92,
        y_front=-1.22,
        y_rear=0.76,
        z_bot=0.38,
        z_top=1.13,
        wall_t=0.12,
        floor_t=0.10,
        mat_outer=paint,
        mat_floor=mats["int_floor"],
        mat_under=mats["bumper"],
        front_wall=False,
        rear_wall=True,
    )

    # Rear cargo bed walls (open top bed from y=0.78 to 2.54)
    mb.add_box_z0((1.84, 1.76, 0.28), (0, 1.66), 0.38, mat=paint)
    mb.add_box_z0((1.62, 1.60, 0.08), (0, 1.66), 0.64, mat=liner)
    for sx in (-1, 1):
        mb.add_box_z0((0.14, 1.76, 0.50), (sx * 0.85, 1.66), 0.64, mat=paint)
    mb.add_box_z0((1.84, 0.14, 0.50), (0, 2.48), 0.64, mat=paint)
    mb.add_box_z0((1.84, 0.10, 0.48), (0, 0.82), 0.64, mat=liner)

    add_open_greenhouse(
        mb,
        w_bot=0.88,
        w_top=0.74,
        y_f_bot=-1.22,
        y_f_top=-0.68,
        y_r_top=0.66,
        y_r_bot=0.74,
        z_bot=1.12,
        z_top=1.76,
        mat_body=paint,
        mat_headliner=mats["int_headliner"],
        mat_glass=mats["glass"],
        b_pillar_y=-0.04,
    )

    for sx in (-1, 1):
        mb.add_cylinder_z0(0.04, 0.04, 0.62, xy=(sx * 0.72, 0.92), z0=1.12, segments=8, mat=mats["chrome"])
    mb.add_box_z0((1.48, 0.08, 0.08), (0, 0.92), 1.68, mat=mats["chrome"])

    add_car_interior(
        mb,
        mats,
        seat_x=0.42,
        seat_y=-0.34,
        seat_z=0.76,
        w_inner=0.78,
        y_dash=-1.04,
        z_floor=0.48,
        z_belt=1.10,
        has_rear_bench=True,
        y_rear_bench=0.34,
    )

    add_common_details(mb, 0.92, -2.55, 2.55, z_bumper=0.38, z_light=0.82, z_mirror=1.16, y_mirror=-0.98, mats=mats)

    mb.build_object(uv_scale=0.6, preserve_winding_mats=("CarGlass",))

    r = 0.40
    add_wheel_object("Wheel_Front_L",  0.90, -1.66, r, 0.25, mats)
    add_wheel_object("Wheel_Front_R", -0.90, -1.66, r, 0.25, mats)
    add_wheel_object("Wheel_Rear_L",   0.90,  1.56, r, 0.25, mats)
    add_wheel_object("Wheel_Rear_R",  -0.90,  1.56, r, 0.25, mats)

    export_glb(os.path.join(OUT_DIR, "pickup.glb"))


# ---------------------------------------------------------------------------
# 4. Taxi (Dominican Yellow/Cream Sedan + Roof TAXI Light)
# ---------------------------------------------------------------------------
def build_taxi():
    build_sedan(out_name="taxi.glb", body_color=(0.94, 0.78, 0.16), is_taxi=True)


# ---------------------------------------------------------------------------
# 5. Guagua (Dominican Public Minibus/Van ~5.50m x 1.94m x 2.38m)
# Seat in Three.js: (0.44, 0.84, 1.55) -> Blender: (0.44, -1.55, 0.84)
# Curb sliding door seam on -X (passenger/curb RIGHT side).
# ---------------------------------------------------------------------------
def build_guagua():
    reset_scene()
    mats = common_vehicle_mats()
    white = make_pbr_mat("GuaguaWhite", (0.93, 0.92, 0.89), roughness=0.32, coat=0.5)
    stripe_blue = make_pbr_mat("GuaguaBlue", (0.08, 0.28, 0.66), roughness=0.36)
    stripe_red = make_pbr_mat("GuaguaRed", (0.78, 0.12, 0.16), roughness=0.36)
    rack = make_pbr_mat("RoofRack", (0.28, 0.30, 0.32), roughness=0.5, metallic=0.75)

    mb = MeshBuilder("GuaguaBody")

    # Lower hollow van body tub (y=-2.74 to +2.74, z=0.36 to 1.24)
    add_hollow_tub(
        mb,
        half_w=0.95,
        y_front=-2.72,
        y_rear=2.74,
        z_bot=0.36,
        z_top=1.24,
        wall_t=0.11,
        floor_t=0.14,
        mat_outer=white,
        mat_floor=mats["int_floor"],
        mat_under=mats["bumper"],
        front_wall=True,
        rear_wall=True,
    )
    # Slightly sloped cab-over nose cap (z=0.80 to 1.24)
    nose_profile = [
        (-2.72, 0.36),
        (-2.75, 1.05),
        (-2.64, 1.24),
        (-2.50, 1.24),
        (-2.50, 0.36),
    ]
    add_sculpted_profile(mb, 0.95, nose_profile, white)

    # Authentic Dominican blue & red livery stripes along both sides
    for sx in (-1, 1):
        mb.add_box_z0((0.03, 5.15, 0.22), (sx * 0.96, 0.05), 0.78, mat=stripe_blue)
        mb.add_box_z0((0.03, 5.15, 0.10), (sx * 0.96, 0.05), 1.02, mat=stripe_red)

    # Sliding door track & vertical seam on curb (-X) RIGHT side
    mb.add_box_z0((0.04, 1.48, 0.05), (-0.97, -0.35), 1.18, mat=mats["bumper"])
    mb.add_box_z0((0.03, 0.04, 0.78), (-0.97, -1.06), 0.44, mat=mats["bumper"])
    mb.add_box_z0((0.03, 0.04, 0.78), (-0.97,  0.36), 0.44, mat=mats["bumper"])

    # Hollow upper roof & pillar frame (z=1.24 to 2.24)
    mb.add_box_z0((1.72, 4.78, 0.10), (0.0, 0.24), 2.14, mat=white)
    mb.add_box_z0((1.58, 4.62, 0.04), (0.0, 0.24), 2.10, mat=mats["int_headliner"])

    # Sloped front A-pillars, side B/C/D pillars, and rear corner pillars
    for sx in (-1, 1):
        add_pillar_beam(mb, (sx * 0.89, -2.62, 1.22), (sx * 0.81, -2.14, 2.14), 0.09, 0.11, white)
        for py in (-1.08, 0.28, 1.56, 2.66):
            add_pillar_beam(mb, (sx * 0.89, py, 1.22), (sx * 0.82, py, 2.14), 0.09, 0.10, white)

    # Single-sided outward-facing CarGlass: sloped front windshield, 3 side bays, rear window
    add_outward_quad(
        mb,
        [(-0.82, -2.62, 1.24), (0.82, -2.62, 1.24), (0.76, -2.15, 2.10), (-0.76, -2.15, 2.10)],
        mats["glass"],
        expected_normal=(0.0, -1.0, 0.45),
    )
    add_outward_quad(
        mb,
        [(0.78, 2.71, 1.26), (-0.78, 2.71, 1.26), (-0.74, 2.66, 2.08), (0.74, 2.66, 2.08)],
        mats["glass"],
        expected_normal=(0.0, 1.0, 0.1),
    )
    side_bays = [(-2.06, -1.14), (-1.02, 0.22), (0.34, 1.50), (1.62, 2.60)]
    for sx in (-1, 1):
        for y0, y1 in side_bays:
            add_outward_quad(
                mb,
                [(sx * 0.90, y0, 1.25), (sx * 0.90, y1, 1.25), (sx * 0.83, y1, 2.09), (sx * 0.83, y0, 2.09)],
                mats["glass"],
                expected_normal=(float(sx), 0.0, 0.1),
            )

    # Roof luggage rack with crossbars + AC pod + rear ladder/step bumper
    for sx in (-1, 1):
        mb.add_box_z0((0.05, 2.42, 0.12), (sx * 0.66, 0.75), 2.24, mat=rack)
    for ry in (-0.35, 0.20, 0.75, 1.30, 1.85):
        mb.add_box_z0((1.36, 0.05, 0.06), (0.0, ry), 2.28, mat=rack)
    mb.add_beveled_box_z0((1.05, 1.10, 0.22), (0, -0.95), 2.24, bevel=0.04, mat=white)
    # Flared wheel-arch eyebrows & windshield wipers
    for sx in (-1, 1):
        for wy in (-1.78, 1.65):
            mb.add_box_z0((0.05, 0.80, 0.09), (sx * 0.96, wy), 0.74, mat=mats["bumper"])
        mb.add_box((0.46, 0.03, 0.03), center=(sx * 0.36, -2.62, 1.28), rot=(0, sx * 0.12, 0), mat=mats["bumper"])

    # Interior: dash, steering wheel at (+0.44, -1.96, 1.12), driver & passenger seats at (±0.44, -1.55, 0.84), 2 passenger rows
    add_car_interior(
        mb,
        mats,
        seat_x=0.44,
        seat_y=-1.55,
        seat_z=0.84,
        w_inner=0.80,
        y_dash=-2.36,
        z_floor=0.50,
        z_belt=1.20,
        has_rear_bench=False,
        wheel_r=0.18,
    )
    for row_y in (-0.30, 0.95, 2.05):
        mb.add_box_z0((1.48, 0.44, 0.12), (0.0, row_y), 0.72, mat=mats["int_seat"])
        mb.add_box((1.46, 0.10, 0.42), center=(0.0, row_y + 0.20, 0.98), rot=(-0.15, 0.0, 0.0), mat=mats["int_seat"])

    add_common_details(mb, 0.95, -2.74, 2.74, z_bumper=0.34, z_light=0.76, z_mirror=1.32, y_mirror=-2.35, mats=mats)

    mb.build_object(
        uv_scale=0.5,
        preserve_winding_mats=("CarGlass",),
        bake_ao=True,
        ao_skip_mats=("CarGlass", "Headlight", "Taillight", "TurnSignal"),
        ao_ground_height=0.9,
        ao_min=0.84,
    )

    r = 0.38
    add_wheel_object("Wheel_Front_L",  0.92, -1.78, r, 0.23, mats)
    add_wheel_object("Wheel_Front_R", -0.92, -1.78, r, 0.23, mats)
    add_wheel_object("Wheel_Rear_L",   0.92,  1.65, r, 0.23, mats)
    add_wheel_object("Wheel_Rear_R",  -0.92,  1.65, r, 0.23, mats)

    export_glb(os.path.join(OUT_DIR, "guagua.glb"), vertex_colors=True)


# ---------------------------------------------------------------------------
# 6. Bus (OMSA City Transit Bus ~10.5m x 2.50m x 3.15m)
# Seat in Three.js: (0.62, 1.02, 4.15) -> Blender: (0.62, -4.15, 1.02)
# ---------------------------------------------------------------------------
def build_bus():
    reset_scene()
    mats = common_vehicle_mats()
    white = make_pbr_mat("OmsaWhite", (0.94, 0.95, 0.95), roughness=0.30, coat=0.5)
    omsa_green = make_pbr_mat("OmsaGreen", (0.10, 0.56, 0.26), roughness=0.36)
    omsa_blue = make_pbr_mat("OmsaBlue", (0.08, 0.32, 0.64), roughness=0.36)
    dest_led = make_pbr_mat(
        "BusDestination",
        (0.95, 0.72, 0.12),
        roughness=0.2,
        emission=(0.98, 0.68, 0.10),
        emission_strength=1.4,
    )

    mb = MeshBuilder("BusBody")

    # Lower hollow transit bus body tub (y=-5.24 to +5.24, z=0.42 to 1.40)
    add_hollow_tub(
        mb,
        half_w=1.24,
        y_front=-5.22,
        y_rear=5.24,
        z_bot=0.42,
        z_top=1.40,
        wall_t=0.12,
        floor_t=0.20,
        mat_outer=white,
        mat_floor=mats["int_floor"],
        mat_under=mats["bumper"],
        front_wall=True,
        rear_wall=True,
    )

    # OMSA green & blue lower livery bands
    for sx in (-1, 1):
        mb.add_box_z0((0.04, 10.1, 0.50), (sx * 1.25, 0.0), 0.52, mat=omsa_green)
        mb.add_box_z0((0.04, 10.1, 0.20), (sx * 1.25, 0.0), 1.04, mat=omsa_blue)

    # Sloped aerodynamic cab nose cap & chamfered roof edge + wheel arches
    bus_nose = [
        (-5.22, 0.42),
        (-5.26, 1.24),
        (-5.16, 1.40),
        (-4.92, 1.40),
        (-4.92, 0.42),
    ]
    add_sculpted_profile(mb, 1.24, bus_nose, white)
    mb.add_beveled_box_z0((2.44, 10.28, 0.24), (0.0, 0.04), 2.78, bevel=0.05, mat=white)
    mb.add_box_z0((2.24, 10.00, 0.05), (0.0, 0.04), 2.73, mat=mats["int_headliner"])
    for sx in (-1, 1):
        for wy in (-3.25, 2.85):
            mb.add_box_z0((0.06, 1.08, 0.12), (sx * 1.25, wy), 0.90, mat=mats["bumper"])
        # Windshield wiper blades
        mb.add_box((0.62, 0.03, 0.03), center=(sx * 0.48, -5.18, 1.46), rot=(0, sx * 0.08, 0), mat=mats["bumper"])
    # Curbside (-X) front & center folding passenger door frames
    for dy in (-4.40, -0.35):
        mb.add_box_z0((0.04, 1.15, 2.08), (-1.25, dy), 0.50, mat=mats["bumper"])
        mb.add_box_z0((0.05, 0.04, 2.08), (-1.25, dy), 0.50, mat=mats["chrome"])

    # Corner A-pillars, side window pillars, and rear pillars
    for sx in (-1, 1):
        add_pillar_beam(mb, (sx * 1.18, -5.16, 1.38), (sx * 1.14, -5.06, 2.80), 0.10, 0.12, white)
        for py in (-3.60, -1.80, 0.0, 1.80, 3.60, 5.14):
            add_pillar_beam(mb, (sx * 1.18, py, 1.38), (sx * 1.16, py, 2.80), 0.10, 0.12, white)

    # Single-sided outward-facing CarGlass: panoramic front windshield, 6 side bays, rear window
    add_outward_quad(
        mb,
        [(-1.12, -5.18, 1.40), (1.12, -5.18, 1.40), (1.08, -5.08, 2.66), (-1.08, -5.08, 2.66)],
        mats["glass"],
        expected_normal=(0.0, -1.0, 0.1),
    )
    add_outward_quad(
        mb,
        [(1.05, 5.22, 1.56), (-1.05, 5.22, 1.56), (-1.05, 5.20, 2.60), (1.05, 5.20, 2.60)],
        mats["glass"],
        expected_normal=(0.0, 1.0, 0.0),
    )
    bus_bays = [(-5.04, -3.68), (-3.52, -1.88), (-1.72, -0.08), (0.08, 1.72), (1.88, 3.52), (3.68, 5.06)]
    for sx in (-1, 1):
        for y0, y1 in bus_bays:
            add_outward_quad(
                mb,
                [(sx * 1.21, y0, 1.44), (sx * 1.21, y1, 1.44), (sx * 1.19, y1, 2.68), (sx * 1.19, y0, 2.68)],
                mats["glass"],
                expected_normal=(float(sx), 0.0, 0.0),
            )

    # Glowing amber LED destination sign & rooftop AC condenser units
    mb.add_box_z0((1.55, 0.08, 0.28), (0, -5.12), 2.66, mat=dest_led)
    mb.add_box_z0((1.65, 3.60, 0.26), (0, -0.4), 3.00, mat=white)
    mb.add_box_z0((1.40, 1.40, 0.22), (0, 3.2), 3.00, mat=mats["bumper"])

    # Interior: cockpit dash, large flat bus steering wheel at (+0.62, -4.55, 1.34), driver seat at (+0.62, -4.15, 1.02)
    mb.add_box_z0((2.16, 0.36, 0.62), (0.0, -4.88), 0.64, mat=mats["int_dash"])
    add_seat(mb, 0.62, -4.15, 1.02, mats, width=0.50, depth=0.46, back_h=0.40)
    add_steering_wheel(mb, 0.62, -4.54, 1.34, mats, radius=0.22, tilt=0.85)

    # Double-row transit passenger seats along left & right aisles
    for sy in (-2.75, -1.55, -0.35, 0.85, 2.05, 3.25, 4.35):
        for sx in (-0.82, 0.82):
            mb.add_box_z0((0.46, 0.42, 0.10), (sx, sy), 0.90, mat=mats["int_seat"])
            mb.add_box((0.44, 0.08, 0.44), center=(sx, sy + 0.19, 1.18), rot=(-0.12, 0.0, 0.0), mat=mats["int_seat"])

    add_common_details(mb, 1.24, -5.24, 5.25, z_bumper=0.40, z_light=0.78, z_mirror=2.10, y_mirror=-5.15, mats=mats)

    mb.build_object(
        uv_scale=0.4,
        preserve_winding_mats=("CarGlass",),
        bake_ao=True,
        ao_skip_mats=("CarGlass", "Headlight", "Taillight", "TurnSignal", "BusDestination"),
        ao_ground_height=1.0,
        ao_min=0.84,
    )

    r = 0.50
    add_wheel_object("Wheel_Front_L",  1.16, -3.25, r, 0.28, mats)
    add_wheel_object("Wheel_Front_R", -1.16, -3.25, r, 0.28, mats)
    add_wheel_object("Wheel_Rear_L",   1.16,  2.85, r, 0.34, mats)
    add_wheel_object("Wheel_Rear_R",  -1.16,  2.85, r, 0.34, mats)

    export_glb(os.path.join(OUT_DIR, "bus.glb"), vertex_colors=True)


# ---------------------------------------------------------------------------
# 7. Urban Delivery Box Truck (~6.80m x 2.28m x 3.05m)
# Seat in Three.js: (0.46, 1.12, 2.32) -> Blender: (0.46, -2.32, 1.12)
# ---------------------------------------------------------------------------
def build_truck():
    reset_scene()
    mats = common_vehicle_mats()
    cab_paint = make_pbr_mat("TruckCabWhite", (0.90, 0.90, 0.91), roughness=0.30, coat=0.5)
    box_paint = make_pbr_mat("CargoBox", (0.86, 0.87, 0.88), roughness=0.48, metallic=0.15)
    stripe = make_pbr_mat("CargoStripe", (0.14, 0.36, 0.68), roughness=0.42)
    chassis = make_pbr_mat("TruckFrame", (0.16, 0.16, 0.18), roughness=0.70, metallic=0.55)

    mb = MeshBuilder("TruckBody")

    # Steel frame rails
    mb.add_box_z0((1.60, 6.20, 0.28), (0, 0.0), 0.44, mat=chassis)

    # Hollow cab-over-engine lower cab tub (y = -3.38 to -1.58, z = 0.46 to 1.44)
    add_hollow_tub(
        mb,
        half_w=1.02,
        y_front=-3.38,
        y_rear=-1.58,
        z_bot=0.46,
        z_top=1.44,
        wall_t=0.12,
        floor_t=0.20,
        mat_outer=cab_paint,
        mat_floor=mats["int_floor"],
        mat_under=chassis,
        front_wall=True,
        rear_wall=True,
    )
    # Full-height solid cab back wall (behind seats)
    mb.add_box_z0((2.04, 0.12, 1.04), (0.0, -1.64), 1.44, mat=cab_paint)
    # Cab roof cap & headliner (z = 2.36 to 2.48)
    mb.add_box_z0((1.98, 1.62, 0.12), (0.0, -2.38), 2.36, mat=cab_paint)
    mb.add_box_z0((1.82, 1.48, 0.04), (0.0, -2.38), 2.32, mat=mats["int_headliner"])

    # Cab A-pillars & B-pillars
    for sx in (-1, 1):
        add_pillar_beam(mb, (sx * 0.96, -3.32, 1.42), (sx * 0.93, -3.14, 2.38), 0.10, 0.10, cab_paint)
        add_pillar_beam(mb, (sx * 0.96, -1.70, 1.42), (sx * 0.94, -1.68, 2.38), 0.10, 0.12, cab_paint)

    # Single-sided outward CarGlass: cab windshield & left/right door windows
    add_outward_quad(
        mb,
        [(-0.90, -3.32, 1.44), (0.90, -3.32, 1.44), (0.88, -3.15, 2.34), (-0.88, -3.15, 2.34)],
        mats["glass"],
        expected_normal=(0.0, -1.0, 0.22),
    )
    for sx in (-1, 1):
        add_outward_quad(
            mb,
            [(sx * 0.98, -3.20, 1.46), (sx * 0.98, -1.78, 1.46), (sx * 0.96, -1.78, 2.32), (sx * 0.96, -3.06, 2.32)],
            mats["glass"],
            expected_normal=(float(sx), 0.0, 0.0),
        )

    # Cab interior: dash, steering wheel at (+0.46, -2.72, 1.44), driver & passenger seats at (±0.46, -2.32, 1.12)
    mb.add_box_z0((1.78, 0.32, 0.66), (0.0, -3.08), 0.68, mat=mats["int_dash"])
    mb.add_box_z0((0.24, 0.80, 0.24), (0.0, -2.50), 0.66, mat=mats["int_dash"])
    add_seat(mb,  0.46, -2.32, 1.12, mats, width=0.46, depth=0.44, back_h=0.40)
    add_seat(mb, -0.46, -2.32, 1.12, mats, width=0.46, depth=0.44, back_h=0.40)
    add_steering_wheel(mb, 0.46, -2.72, 1.44, mats, radius=0.20, tilt=0.72)

    # Large corrugated aluminum cargo box (y = -1.35 to +3.38 -> 4.73m box!)
    mb.add_box_z0((2.26, 4.72, 2.28), (0, 1.02), 0.74, mat=box_paint)
    for sx in (-1, 1):
        mb.add_box_z0((0.04, 4.66, 0.24), (sx * 1.14, 1.02), 1.65, mat=stripe)
        mb.add_box_z0((0.08, 4.76, 0.08), (sx * 1.12, 1.02), 2.98, mat=mats["chrome"])
    mb.add_box_z0((1.96, 0.06, 2.02), (0, 3.39), 0.84, mat=chassis)
    # Keep rear bumper step symmetric with front bumper (-3.51 .. +3.51) so center.z == 0
    mb.add_box_z0((2.18, 0.18, 0.14), (0, 3.42), 0.44, mat=mats["bumper"])

    add_common_details(mb, 1.02, -3.39, 3.39, z_bumper=0.42, z_light=0.80, z_mirror=1.78, y_mirror=-3.18, mats=mats)

    mb.build_object(uv_scale=0.5, preserve_winding_mats=("CarGlass",))

    r = 0.44
    add_wheel_object("Wheel_Front_L",  0.98, -2.35, r, 0.26, mats)
    add_wheel_object("Wheel_Front_R", -0.98, -2.35, r, 0.26, mats)
    add_wheel_object("Wheel_Rear_L",   1.02,  1.88, r, 0.34, mats)
    add_wheel_object("Wheel_Rear_R",  -1.02,  1.88, r, 0.34, mats)

    export_glb(os.path.join(OUT_DIR, "truck.glb"))


# ---------------------------------------------------------------------------
# 8. Motoconcho (Dominican Motorcycle / Pasola ~2.00m x 0.76m x 1.14m)
# Clean & detailed, NO baked rider mesh (riders are rendered dynamically).
# ---------------------------------------------------------------------------
def build_motoconcho():
    reset_scene()
    mats = common_vehicle_mats()
    tank_red = make_pbr_mat("MotoRed", (0.78, 0.10, 0.12), roughness=0.20, metallic=0.38, coat=0.80)
    seat_black = make_pbr_mat("MotoSeat", (0.10, 0.10, 0.11), roughness=0.76)
    engine_metal = make_pbr_mat("MotoEngine", (0.52, 0.54, 0.58), roughness=0.34, metallic=0.88)

    mb = MeshBuilder("MotoconchoBody")

    # Finned air-cooled CG-125 engine cylinder, crankcase & chrome exhaust pipe + muffler
    mb.add_box_z0((0.26, 0.44, 0.22), (0, 0.02), 0.24, mat=engine_metal)
    mb.add_cylinder_z0(0.10, 0.11, 0.22, xy=(0, -0.08), z0=0.44, segments=10, mat=engine_metal, smooth=True)
    for fz in (0.48, 0.53, 0.58, 0.63):
        mb.add_cylinder_z0(0.125, 0.125, 0.018, xy=(0, -0.08), z0=fz, segments=10, mat=engine_metal)
    mb.add_frustum(0.032, 0.032, 0.46, segments=8, center=(-0.14, -0.18, 0.34), rot=(0.68, 0, 0), mat=mats["chrome"], smooth=True)
    mb.add_frustum(0.058, 0.046, 0.84, segments=12, center=(-0.20, 0.36, 0.30), rot=(math.pi / 2 - 0.08, 0, 0), mat=mats["chrome"], smooth=True)

    # Sculpted teardrop CG-125 fuel tank (lofted profile) & side panels
    tank_stations = [
        (-0.52, 0.09, 0.11, 0.68, 0.84),
        (-0.36, 0.16, 0.18, 0.65, 0.90),
        (-0.16, 0.15, 0.16, 0.66, 0.88),
        (0.02, 0.10, 0.11, 0.67, 0.81),
    ]
    tank_rings = []
    for ty, w_bot, w_top, zb, zt in tank_stations:
        tank_rings.append([
            (-w_bot, ty, zb), (w_bot, ty, zb),
            (w_top, ty, 0.5 * (zb + zt)), (w_top * 0.6, ty, zt),
            (-w_top * 0.6, ty, zt), (-w_top, ty, 0.5 * (zb + zt)),
        ])
    mb.add_loft(tank_rings, mat=tank_red, smooth=True, cap_start=True, cap_end=True)
    mb.add_cylinder_z0(0.04, 0.04, 0.03, xy=(0, -0.30), z0=0.88, segments=10, mat=mats["chrome"], smooth=True)
    mb.add_beveled_box_z0((0.28, 0.44, 0.20), (0, 0.20), 0.50, bevel=0.03, mat=tank_red)

    # Stepped ribbed two-up saddle, chrome rear rack, twin shock springs, rear mudguard & taillight
    mb.add_beveled_box_z0((0.26, 0.42, 0.12), (0, 0.18), 0.70, bevel=0.03, mat=seat_black)
    mb.add_beveled_box_z0((0.27, 0.40, 0.15), (0, 0.54), 0.71, bevel=0.03, mat=seat_black)
    mb.add_box_z0((0.24, 0.30, 0.045), (0, 0.82), 0.72, mat=mats["chrome"])
    mb.add_box((0.18, 0.44, 0.05), center=(0, 0.74, 0.58), rot=(-0.45, 0, 0), mat=tank_red)
    mb.add_box_z0((0.12, 0.06, 0.08), (0, 0.94), 0.62, mat=mats["taillight"])
    for sx in (-1, 1):
        mb.add_frustum(0.032, 0.032, 0.38, segments=8, center=(sx * 0.15, 0.54, 0.52), rot=(-0.30, 0, 0), mat=mats["chrome"], smooth=True)
        mb.add_box_z0((0.05, 0.04, 0.04), (sx * 0.13, 0.92), 0.66, mat=mats["amber"])

    # Front telescopic forks + triple clamp + curved front mudguard
    for sx in (-1, 1):
        mb.add_frustum(0.028, 0.028, 0.76, segments=10, center=(sx * 0.11, -0.56, 0.64), rot=(-0.38, 0, 0), mat=mats["chrome"], smooth=True)
        mb.add_box_z0((0.05, 0.04, 0.04), (sx * 0.16, -0.58), 0.88, mat=mats["amber"])
    mb.add_box_z0((0.28, 0.08, 0.04), (0, -0.50), 0.92, mat=mats["chrome"])
    mb.add_box((0.16, 0.38, 0.04), center=(0, -0.68, 0.63), rot=(0.15, 0, 0), mat=tank_red)

    # Handlebars, grips, twin analog speedo gauges, mirrors & round chrome headlight
    mb.add_box_z0((0.74, 0.045, 0.045), (0, -0.44), 1.00, mat=mats["chrome"])
    for sx in (-1, 1):
        mb.add_box_z0((0.14, 0.06, 0.06), (sx * 0.32, -0.44), 1.00, mat=seat_black)
        mb.add_cylinder_z0(0.012, 0.012, 0.14, xy=(sx * 0.24, -0.44), z0=1.02, segments=6, mat=mats["chrome"])
        mb.add_box_z0((0.11, 0.04, 0.07), (sx * 0.27, -0.44), 1.13, mat=mats["bumper"])
        mb.add_cylinder_z0(0.042, 0.042, 0.06, xy=(sx * 0.05, -0.52), z0=0.98, segments=10, mat=mats["chrome"], smooth=True)
    mb.add_frustum(0.10, 0.08, 0.14, segments=14, center=(0, -0.58, 0.88), rot=(math.pi / 2, 0, 0), mat=mats["chrome"], smooth=True)
    mb.add_frustum(0.09, 0.09, 0.03, segments=14, center=(0, -0.65, 0.88), rot=(math.pi / 2, 0, 0), mat=mats["headlight"], smooth=True)
    mb.add_box_z0((0.52, 0.05, 0.04), (0, -0.05), 0.28, mat=mats["bumper"])

    mb.build_object(
        uv_scale=1.0,
        bake_ao=True,
        ao_skip_mats=("Headlight", "Taillight", "TurnSignal"),
        ao_ground_height=0.6,
        ao_min=0.84,
    )

    r = 0.31
    add_wheel_object("Wheel_Front", 0.0, -0.68, r, 0.10, mats, segs=20)
    add_wheel_object("Wheel_Rear",  0.0,  0.66, r, 0.12, mats, segs=20)

    export_glb(os.path.join(OUT_DIR, "motoconcho.glb"), vertex_colors=True)


# ---------------------------------------------------------------------------
# 9. Policía Nacional Patrol Car (~4.46m long, 1.78m wide, 1.56m lightbar)
# Seat in Three.js: (0.36, 0.56, 0.08) -> Blender: (0.36, -0.08, 0.56)
# Lightbar pods centered at glTF (x=±0.34, y=1.56, z=-0.10) -> Blender (x=±0.34, y=+0.10, z=1.56)
# ---------------------------------------------------------------------------
def build_police():
    reset_scene()
    mats = common_vehicle_mats()
    paint_white = make_pbr_mat("PoliceWhite", (0.94, 0.95, 0.96), roughness=0.22, metallic=0.20, coat=0.75)
    paint_navy = make_pbr_mat("PoliceNavy", (0.09, 0.16, 0.30), roughness=0.24, metallic=0.32, coat=0.75)
    stripe_gold = make_pbr_mat("PoliceGold", (0.86, 0.68, 0.16), roughness=0.30, metallic=0.45)
    smoked_bar = make_pbr_mat("PoliceLightbarSmoked", (0.06, 0.07, 0.09), roughness=0.14, metallic=0.25, coat=0.6)

    mb = MeshBuilder("PoliceBody")

    # Sculpted front hood & rear trunk deck in crisp Policía Nacional white
    hood_profile = [
        (-2.18, 0.28),
        (-2.20, 0.62),
        (-2.05, 0.82),
        (-1.00, 0.90),
        (-1.00, 0.28),
    ]
    trunk_profile = [
        (1.36, 0.28),
        (1.36, 0.92),
        (2.12, 0.86),
        (2.20, 0.56),
        (2.14, 0.28),
    ]
    add_sculpted_profile(mb, 0.87, hood_profile, paint_white)
    add_sculpted_profile(mb, 0.87, trunk_profile, paint_white)

    # Hollow cabin tub (y=-1.02 to 1.38, z=0.28 to 0.90) in navy-slate lower livery
    add_hollow_tub(
        mb,
        half_w=0.87,
        y_front=-1.02,
        y_rear=1.38,
        z_bot=0.28,
        z_top=0.90,
        wall_t=0.11,
        floor_t=0.08,
        mat_outer=paint_navy,
        mat_floor=mats["int_floor"],
        mat_under=mats["bumper"],
        front_wall=False,
        rear_wall=False,
    )

    # Open hollow greenhouse frame in crisp white + single-sided CarGlass
    add_open_greenhouse(
        mb,
        w_bot=0.83,
        w_top=0.66,
        y_f_bot=-1.00,
        y_f_top=-0.42,
        y_r_top=0.86,
        y_r_bot=1.38,
        z_bot=0.89,
        z_top=1.44,
        mat_body=paint_white,
        mat_headliner=mats["int_headliner"],
        mat_glass=mats["glass"],
        b_pillar_y=0.24,
    )

    # Authentic Policía Nacional side navy/gold livery stripes & hood badge band
    for sx in (-1, 1):
        mb.add_box_z0((0.03, 1.85, 0.36), (sx * 0.875, 0.16), 0.44, mat=paint_white)
        mb.add_box_z0((0.035, 3.85, 0.06), (sx * 0.88, 0.06), 0.78, mat=paint_navy)
        mb.add_box_z0((0.035, 3.85, 0.045), (sx * 0.88, 0.06), 0.73, mat=stripe_gold)
    # Navy hood center stripe & rear trunk band
    mb.add_box_z0((0.68, 0.96, 0.03), (0.0, -1.58), 0.86, mat=paint_navy)
    mb.add_box_z0((1.52, 0.38, 0.03), (0.0, 1.82), 0.89, mat=paint_navy)

    # Front patrol push-bumper guard
    mb.add_box_z0((0.92, 0.09, 0.10), (0.0, -2.27), 0.32, mat=mats["bumper"])
    mb.add_box_z0((0.88, 0.06, 0.07), (0.0, -2.28), 0.56, mat=mats["bumper"])
    for sx in (-1, 1):
        mb.add_box_z0((0.07, 0.14, 0.36), (sx * 0.38, -2.25), 0.30, mat=mats["bumper"])

    # Dark smoked roof lightbar housing centered at glTF x=±0.34, y=1.56, z=-0.10 (Blender y=+0.10, z=1.56)
    for sx in (-1, 1):
        mb.add_box_z0((0.10, 0.16, 0.05), (sx * 0.48, 0.10), 1.44, mat=mats["bumper"])
        # Left/right dark smoked lightbar pods flush below y=1.56 so traffic.js red/blue emitters sit cleanly on top
        mb.add_box_z0((0.38, 0.22, 0.075), (sx * 0.34, 0.10), 1.48, mat=smoked_bar)
    mb.add_box_z0((0.30, 0.20, 0.065), (0.0, 0.10), 1.48, mat=mats["bumper"])

    # Interior: dash, console, steering wheel (+X), front seats at (±0.36, -0.08, 0.56), rear bench
    add_car_interior(
        mb,
        mats,
        seat_x=0.36,
        seat_y=-0.08,
        seat_z=0.56,
        w_inner=0.74,
        y_dash=-0.84,
        z_floor=0.36,
        z_belt=0.88,
        has_rear_bench=True,
        y_rear_bench=0.80,
    )

    add_common_details(mb, 0.87, -2.18, 2.18, z_bumper=0.28, z_light=0.60, z_mirror=0.90, y_mirror=-0.78, mats=mats)

    mb.build_object(uv_scale=0.6, preserve_winding_mats=("CarGlass",))

    r = 0.32
    add_wheel_object("Wheel_Front_L",  0.84, -1.36, r, 0.21, mats)
    add_wheel_object("Wheel_Front_R", -0.84, -1.36, r, 0.21, mats)
    add_wheel_object("Wheel_Rear_L",   0.84,  1.34, r, 0.21, mats)
    add_wheel_object("Wheel_Rear_R",  -0.84,  1.34, r, 0.21, mats)

    export_glb(os.path.join(OUT_DIR, "police.glb"))


def build_all():
    builders = [
        build_sedan,
        build_suv,
        build_pickup,
        build_taxi,
        build_guagua,
        build_bus,
        build_truck,
        build_motoconcho,
        build_police,
    ]
    for fn in builders:
        print(f"Building {fn.__name__}...")
        fn()


if __name__ == "__main__":
    build_all()
