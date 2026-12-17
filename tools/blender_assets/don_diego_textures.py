"""Procedural embedded PNG textures for Terminal Don Diego (banners, mosaic, port sign)."""
from __future__ import annotations

import os
import struct
import tempfile
import zlib
import bpy
import numpy as np

SCRATCH_DIR = os.environ.get("REPDOM_SCRATCH_DIR", os.path.join(tempfile.gettempdir(), "repdomworld_scratch"))

# Compact 5x7 pixel bitmap font for signage without external font files
FONT_5X7 = {
    "A": [0x0E, 0x11, 0x11, 0x1F, 0x11, 0x11, 0x11],
    "C": [0x0E, 0x11, 0x10, 0x10, 0x10, 0x11, 0x0E],
    "D": [0x1E, 0x11, 0x11, 0x11, 0x11, 0x11, 0x1E],
    "E": [0x1F, 0x10, 0x10, 0x1E, 0x10, 0x10, 0x1F],
    "G": [0x0E, 0x11, 0x10, 0x17, 0x11, 0x11, 0x0F],
    "H": [0x11, 0x11, 0x11, 0x1F, 0x11, 0x11, 0x11],
    "I": [0x0E, 0x04, 0x04, 0x04, 0x04, 0x04, 0x0E],
    "L": [0x10, 0x10, 0x10, 0x10, 0x10, 0x10, 0x1F],
    "M": [0x11, 0x1B, 0x15, 0x15, 0x11, 0x11, 0x11],
    "N": [0x11, 0x19, 0x15, 0x13, 0x11, 0x11, 0x11],
    "O": [0x0E, 0x11, 0x11, 0x11, 0x11, 0x11, 0x0E],
    "R": [0x1E, 0x11, 0x11, 0x1E, 0x14, 0x12, 0x11],
    "S": [0x0F, 0x10, 0x10, 0x0E, 0x01, 0x01, 0x1E],
    "T": [0x1F, 0x04, 0x04, 0x04, 0x04, 0x04, 0x04],
    "U": [0x11, 0x11, 0x11, 0x11, 0x11, 0x11, 0x0E],
    "V": [0x11, 0x11, 0x11, 0x11, 0x11, 0x0A, 0x04],
    "/": [0x01, 0x02, 0x02, 0x04, 0x08, 0x08, 0x10],
    " ": [0, 0, 0, 0, 0, 0, 0],
}


def _save_packed_image(name: str, rgba: np.ndarray):
    h, w, _ = rgba.shape
    raw_rows = b"".join(b"\x00" + rgba[y].tobytes() for y in range(h))

    def chunk(ct: bytes, d: bytes) -> bytes:
        return struct.pack(">I", len(d)) + ct + d + struct.pack(">I", zlib.crc32(ct + d) & 0xFFFFFFFF)

    png = (
        b"\x89PNG\r\n\x1a\n"
        + chunk(b"IHDR", struct.pack(">IIBBBBB", w, h, 8, 6, 0, 0, 0))
        + chunk(b"IDAT", zlib.compress(raw_rows, 6))
        + chunk(b"IEND", b"")
    )
    os.makedirs(SCRATCH_DIR, exist_ok=True)
    path = os.path.join(SCRATCH_DIR, f"{name}.png")
    with open(path, "wb") as f:
        f.write(png)
    img = bpy.data.images.load(path)
    img.name = name
    img.colorspace_settings.name = "sRGB"
    img.pack()
    return img


def _draw_text(buf: np.ndarray, text: str, x0: int, y0: int, scale: int, col: tuple[int, int, int]):
    cx = x0
    for ch in text:
        glyph = FONT_5X7.get(ch, FONT_5X7[" "])
        for r, bits in enumerate(glyph):
            for c in range(5):
                if (bits >> (4 - c)) & 1:
                    buf[y0 + r * scale : y0 + (r + 1) * scale, cx + c * scale : cx + (c + 1) * scale, :3] = col
        cx += 6 * scale


def make_image_mat(mat_name: str, img, roughness: float = 0.45):
    mat = bpy.data.materials.new(name=mat_name)
    mat.use_nodes = True
    nt = mat.node_tree
    bsdf = nt.nodes.get("Principled BSDF")
    bsdf.inputs["Roughness"].default_value = roughness
    tex = nt.nodes.new("ShaderNodeTexImage")
    tex.image = img
    nt.links.new(tex.outputs["Color"], bsdf.inputs["Base Color"])
    if hasattr(mat, "use_backface_culling"):
        mat.use_backface_culling = False
    return mat


def create_don_diego_materials():
    # 1. SANSOUCI / TERMINAL DON DIEGO front gable banner (1024x192)
    bw, bh = 1024, 192
    ban = np.full((bh, bw, 4), (242, 239, 230, 255), dtype=np.uint8)
    ban[0:10, :, :3] = (212, 145, 58)
    ban[bh - 8 : bh, :, :3] = (28, 92, 138)
    # Colorful circular wave emblem on left
    yy, xx = np.ogrid[:bh, :bw]
    dist = np.hypot(xx - 92, yy - 96)
    ban[(dist < 56) & (yy < 96), :3] = (224, 118, 42)
    ban[(dist < 56) & (yy >= 96), :3] = (24, 128, 165)
    ban[(dist < 28), :3] = (242, 239, 230)
    _draw_text(ban, "SANSOUCI", 175, 42, 9, (218, 98, 48))
    _draw_text(ban, "TERMINAL DON DIEGO", 175, 118, 6, (44, 72, 98))
    ban_mat = make_image_mat("DD_Banner", _save_packed_image("dd_banner", ban), roughness=0.40)

    # 2. Ocean-wave tiled mosaic wall mural (512x256)
    mw, mh = 512, 256
    mos = np.full((mh, mw, 4), (20, 62, 108, 255), dtype=np.uint8)
    for y in range(0, mh, 8):
        for x in range(0, mw, 8):
            wave = math.sin(x * 0.045) * 18.0 + math.cos(x * 0.021) * 10.0
            dy = y - (mh * 0.48 + wave)
            if dy < -32:
                c = (218, 148, 56) if (x + y) % 16 == 0 else (46, 138, 178)
            elif dy < 12:
                c = (232, 224, 198) if abs(dy) < 6 else (38, 166, 182)
            elif dy < 54:
                c = (22, 96, 152) if (x // 8 + y // 8) % 2 == 0 else (18, 74, 128)
            else:
                c = (28, 44, 78)
            mos[y : y + 7, x : x + 7, :3] = c
    mos_mat = make_image_mat("DD_Mosaic", _save_packed_image("dd_mosaic", mos), roughness=0.32)

    # 3. Curbside green entrance sign (512x256)
    sw, sh = 512, 256
    sgn = np.full((sh, sw, 4), (16, 112, 58, 255), dtype=np.uint8)
    sgn[10:20, 10 : sw - 10, :3] = (244, 244, 242)
    sgn[sh - 20 : sh - 10, 10 : sw - 10, :3] = (244, 244, 242)
    sgn[10 : sh - 10, 10:20, :3] = (244, 244, 242)
    sgn[10 : sh - 10, sw - 20 : sw - 10, :3] = (244, 244, 242)
    _draw_text(sgn, "ENTRADA", 98, 44, 8, (250, 250, 248))
    _draw_text(sgn, "VEHICULOS", 68, 114, 7, (250, 250, 248))
    _draw_text(sgn, "TERMINAL", 110, 178, 6, (250, 250, 248))
    sign_mat = make_image_mat("DD_EntrySign", _save_packed_image("dd_entry_sign", sgn), roughness=0.45)

    return ban_mat, mos_mat, sign_mat


import math  # noqa: E402
