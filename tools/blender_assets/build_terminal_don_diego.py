"""1:1 Sansouci Puerto Santo Domingo — Terminal Don Diego Blender 5.2 Generator."""
from __future__ import annotations

import math
import os
import sys
import bpy

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
if SCRIPT_DIR not in sys.path:
    sys.path.insert(0, SCRIPT_DIR)

from common import ASSETS_DIR, MeshBuilder, export_glb, make_pbr_mat, reset_scene
from don_diego_textures import create_don_diego_materials


def srgb(r: float, g: float, b: float) -> tuple[float, float, float]:
    def c(v: float) -> float:
        return v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4
    return (c(r), c(g), c(b))


def add_uv_panel(mb: MeshBuilder, corners, mat, u0=0.0, v0=0.0, u1=1.0, v1=1.0):
    uv_layer = mb.bm.loops.layers.uv.verify()
    mi = mb.mat_idx(mat)
    verts = [mb.bm.verts.new(p) for p in corners]
    face = mb.bm.faces.new(verts)
    face.material_index = mi
    uvs = [(u0, v0), (u1, v0), (u1, v1), (u0, v1)]
    for loop, uv in zip(face.loops, uvs):
        loop[uv_layer].uv = uv


def add_barrel_vault_roof(mb: MeshBuilder, cream_mat, metal_mat, half_len=50.0, half_w=12.4):
    segs = 18
    for i in range(segs):
        t0, t1 = (i / segs) * 2.0 - 1.0, ((i + 1) / segs) * 2.0 - 1.0
        y0, y1 = t0 * half_w, t1 * half_w
        z0 = 6.3 + 4.9 * (1.0 - t0 * t0)
        z1 = 6.3 + 4.9 * (1.0 - t1 * t1)
        cy, cz = 0.5 * (y0 + y1), 0.5 * (z0 + z1)
        span = math.hypot(y1 - y0, z1 - z0) + 0.14
        ang = math.atan2(z1 - z0, y1 - y0)
        mb.add_box((half_len * 2.0 + 1.8, span, 0.34), center=(0.0, cy, cz + 0.14), rot=(ang, 0.0, 0.0), mat=metal_mat)
        for sx in (-half_len - 0.15, half_len + 0.15):
            mb.add_box((0.55, span + 0.08, 0.48), center=(sx, cy, cz + 0.06), rot=(ang, 0.0, 0.0), mat=cream_mat)


def add_gable_end(mb: MeshBuilder, x_pos: float, sign_dir: float, mats: dict):
    cream, dark, glass, trim = mats["cream"], mats["dark"], mats["glass"], mats["trim"]
    # Lower arched gable backing wall (y=-11.8..+11.8, z=5.2..11.1)
    for y_step in range(-11, 12, 2):
        yf = float(y_step)
        t = yf / 12.2
        z_top = 6.2 + 4.8 * max(0.0, 1.0 - t * t)
        mb.add_box_z0((0.45, 2.05, max(0.6, z_top - 5.2)), (x_pos - sign_dir * 0.2, yf), 5.2, mat=cream)
    # 11 arched stained-glass gable windows matching the photo
    for i in range(11):
        wy = -9.6 + i * 1.92
        t = wy / 12.2
        wh = 1.3 + 1.75 * max(0.0, 1.0 - t * t)
        wz = 6.6
        mb.add_box_z0((0.26, 1.05, wh), (x_pos + sign_dir * 0.05, wy), wz, mat=glass)
        mb.add_box_z0((0.32, 1.24, 0.16), (x_pos + sign_dir * 0.06, wy), wz - 0.08, mat=dark)
    # Front horizontal cream beam & 3 stained-glass transom panels + 2 square columns
    mb.add_box_z0((0.9, 23.8, 0.85), (x_pos, 0.0), 5.45, mat=cream)
    for ty in (-6.5, 0.0, 6.5):
        mb.add_box_z0((0.55, 5.2, 0.92), (x_pos - sign_dir * 0.08, ty), 4.35, mat=glass)
        mb.add_box_z0((0.62, 5.36, 0.14), (x_pos - sign_dir * 0.05, ty), 4.35, mat=trim)
    for cy in (-11.2, -3.6, 3.6, 11.2):
        mb.add_box_z0((1.05, 1.05, 5.5), (x_pos, cy), 0.24, mat=cream)


def build_terminal_don_diego():
    reset_scene()
    cream = make_pbr_mat("DD_CreamStucco", srgb(0.84, 0.75, 0.54), roughness=0.72)
    concrete = make_pbr_mat("DD_PlazaSlab", srgb(0.73, 0.72, 0.68), roughness=0.86)
    yellow_curb = make_pbr_mat("DD_YellowCurb", srgb(0.82, 0.66, 0.22), roughness=0.78)
    shutter = make_pbr_mat("DD_Shutters", srgb(0.68, 0.70, 0.72), roughness=0.52, metallic=0.45)
    metal_roof = make_pbr_mat("DD_RoofMetal", srgb(0.36, 0.39, 0.43), roughness=0.45, metallic=0.55)
    dark_trim = make_pbr_mat("DD_DarkTrim", srgb(0.14, 0.17, 0.20), roughness=0.48, metallic=0.60)
    stained_glass = make_pbr_mat("DD_StainedGlass", srgb(0.12, 0.34, 0.46), roughness=0.18, metallic=0.35)
    perim_wall = make_pbr_mat("DD_PerimWall", srgb(0.77, 0.69, 0.48), roughness=0.78)
    wood_post = make_pbr_mat("DD_WoodPost", srgb(0.42, 0.32, 0.20), roughness=0.85)
    ban_mat, mos_mat, sign_mat = create_don_diego_materials()

    mb = MeshBuilder("TerminalDonDiego")
    # Plaza slab & yellow curb facing Av. Caamano Deno (-Y side)
    mb.add_box_z0((104.0, 27.6, 0.24), (0.0, 0.0), 0.0, mat=concrete)
    mb.add_box_z0((104.0, 0.42, 0.28), (0.0, -13.6), 0.0, mat=yellow_curb)

    # Inner terminal core walls & recessed mosaic south lobby
    mb.add_box_z0((94.0, 17.6, 6.2), (-2.0, 0.0), 0.24, mat=cream)
    add_uv_panel(mb, [(45.15, -10.5, 0.3), (45.15, 10.5, 0.3), (45.15, 10.5, 3.6), (45.15, -10.5, 3.6)], mos_mat)

    # Barrel vault roof & both gable ends (+50m South main entrance, -50m North)
    add_barrel_vault_roof(mb, cream, metal_roof, half_len=50.0, half_w=12.4)
    mats = {"cream": cream, "dark": dark_trim, "glass": stained_glass, "trim": cream}
    add_gable_end(mb, 50.0, 1.0, mats)
    add_gable_end(mb, -50.0, -1.0, mats)

    # SANSOUCI / TERMINAL DON DIEGO front banner on +50m gable (inverted UVs corrected for +X view)
    add_uv_panel(
        mb,
        [(50.52, -10.8, 5.48), (50.52, 10.8, 5.48), (50.52, 10.8, 6.32), (50.52, -10.8, 6.32)],
        ban_mat, 0.0, 0.0, 1.0, 1.0,
    )

    # Full-length West colonnade arcade (-Y=-11.2m) & rolled shutters along hallway
    for ci in range(13):
        cx = -46.0 + ci * 7.7
        mb.add_box_z0((0.95, 0.95, 5.4), (cx, -11.3), 0.24, mat=cream)
        if ci < 12:
            mb.add_box_z0((6.7, 0.35, 3.6), (cx + 3.85, -8.8), 1.8, mat=shutter)
        # Hanging wrought-iron carriage lanterns on colonnade pillars
        if ci % 2 == 0:
            mb.add_box_z0((0.36, 0.36, 0.56), (cx, -12.0), 3.3, mat=dark_trim)
    mb.add_box((98.0, 3.6, 0.38), center=(0.0, -10.4, 5.84), rot=(0.14, 0.0, 0.0), mat=metal_roof)

    # Right/East tall solid port perimeter wall + razor wire coil top (extending South past lobby)
    mb.add_box_z0((24.0, 0.55, 3.7), (60.0, 6.8), 0.0, mat=perim_wall)
    mb.add_box_z0((24.0, 0.35, 0.38), (60.0, 6.8), 3.75, mat=dark_trim)

    # Roadside green "ENTRADA VEHICULOS" sign on twin posts near +46m, -13.1m
    for py in (-12.5, -13.3):
        mb.add_box_z0((0.14, 0.14, 2.7), (46.5, py), 0.0, mat=wood_post)
    mb.add_box_z0((0.12, 1.85, 1.15), (46.5, -12.9), 1.75, mat=dark_trim)
    add_uv_panel(
        mb,
        [(46.58, -13.8, 1.78), (46.58, -12.0, 1.78), (46.58, -12.0, 2.88), (46.58, -13.8, 2.88)],
        sign_mat, 0.0, 0.0, 1.0, 1.0,
    )

    mb.build_object(uv_scale=0.14, preserve_uv_mats=("DD_Banner", "DD_Mosaic", "DD_EntrySign"))
    export_glb(os.path.join(ASSETS_DIR, "landmarks", "terminal_don_diego.glb"))


if __name__ == "__main__":
    build_terminal_don_diego()
