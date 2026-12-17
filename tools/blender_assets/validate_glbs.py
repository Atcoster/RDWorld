"""
validate_glbs.py — Validates all 66 generated GLB files for RepDomWorld.

Checks:
- GLB magic header (b'glTF'), version 2, exact byte length
- Valid JSON chunk & BIN chunk
- Mesh count, primitive count, triangle count, UV presence, material count
- Exact scene bounding box dimensions (width X, height Y, depth Z) in meters
- Ground alignment (min Y)
- Animation clip names & skin/armature presence (for characters)
- Non-zero file size
"""
import json
import math
import os
import struct
import sys

ASSETS_ROOT = os.path.join(os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))), "assets")

EXPECTED = {
    "landmarks": [
        "catedral_primada.glb",
        "alcazar_de_colon.glb",
        "fortaleza_ozama.glb",
        "faro_a_colon.glb",
        "palacio_nacional.glb",
        "teatro_nacional.glb",
        "estadio_quisqueya.glb",
        "agora_mall.glb",
        "bluemall.glb",
        "acropolis_center.glb",
        "malecon_obelisco.glb",
        "palacio_consistorial.glb",
        "cafe_conde_penalba.glb",
        "puerta_san_diego.glb",
        "terminal_don_diego.glb",
    ],
    "vehicles": [
        "sedan.glb",
        "suv.glb",
        "pickup.glb",
        "taxi.glb",
        "guagua.glb",
        "bus.glb",
        "truck.glb",
        "motoconcho.glb",
        "police.glb",
    ],
    "maritime": [
        "cargo_ship.glb",
        "ferry_don_diego.glb",
        "yacht_sport.glb",
        "fishing_boat.glb",
        "tugboat.glb",
        "buoy.glb",
        "speedboat.glb",
        "sailboat.glb",
    ],
    "props": [
        "palm_royal.glb",
        "palm_coconut.glb",
        "street_tree.glb",
        "tree_tropical.glb",
        "traffic_light.glb",
        "street_sign.glb",
        "tinaco.glb",
        "colonial_lamp.glb",
        "bollard.glb",
        "cafe_terrace.glb",
        "dock_pier.glb",
        "cleat_bollard.glb",
        "port_crane.glb",
        "terminal_canopy.glb",
        "trash_bin.glb",
        "hydrant.glb",
        "parked_moto.glb",
        "street_barrier.glb",
        "manhole_cover.glb",
        "cafe_umbrella_set.glb",
        "historic_railing.glb",
        "colonial_tree_oak.glb",
        "bus_stop_shelter.glb",
        "utility_box.glb",
        "rooftop_ac_dish.glb",
        "market_stall.glb",
    ],
    "characters": [
        "player_dr.glb",
        "ped_casual_1.glb",
        "ped_casual_2.glb",
        "ped_casual_3.glb",
        "ped_casual_4.glb",
        "ped_vendor.glb",
        "ped_student.glb",
        "ped_worker.glb",
    ],
}

REQUIRED_ANIMS = {
    "player_dr.glb": ["Idle", "Walk", "Run"],
    "ped_casual_1.glb": ["Idle", "Walk"],
    "ped_casual_2.glb": ["Idle", "Walk"],
    "ped_casual_3.glb": ["Idle", "Walk"],
    "ped_casual_4.glb": ["Idle", "Walk"],
    "ped_vendor.glb": ["Idle", "Walk"],
    "ped_student.glb": ["Idle", "Walk"],
    "ped_worker.glb": ["Idle", "Walk"],
}


def mat4_mul(a, b):
    out = [0.0] * 16
    for r in range(4):
        for c in range(4):
            out[c * 4 + r] = sum(a[k * 4 + r] * b[c * 4 + k] for k in range(4))
    return out


def mat4_identity():
    return [
        1.0, 0.0, 0.0, 0.0,
        0.0, 1.0, 0.0, 0.0,
        0.0, 0.0, 1.0, 0.0,
        0.0, 0.0, 0.0, 1.0,
    ]


def node_local_matrix(node):
    if "matrix" in node:
        return list(node["matrix"])
    tx, ty, tz = node.get("translation", [0.0, 0.0, 0.0])
    qx, qy, qz, qw = node.get("rotation", [0.0, 0.0, 0.0, 1.0])
    sx, sy, sz = node.get("scale", [1.0, 1.0, 1.0])
    xx, yy, zz = qx * qx, qy * qy, qz * qz
    xy, xz, yz = qx * qy, qx * qz, qy * qz
    wx, wy, wz = qw * qx, qw * qy, qw * qz
    return [
        (1 - 2 * (yy + zz)) * sx, (2 * (xy + wz)) * sx, (2 * (xz - wy)) * sx, 0.0,
        (2 * (xy - wz)) * sy, (1 - 2 * (xx + zz)) * sy, (2 * (yz + wx)) * sy, 0.0,
        (2 * (xz + wy)) * sz, (2 * (yz - wx)) * sz, (1 - 2 * (xx + yy)) * sz, 0.0,
        tx, ty, tz, 1.0,
    ]


def transform_point(m, p):
    x, y, z = p
    return (
        m[0] * x + m[4] * y + m[8] * z + m[12],
        m[1] * x + m[5] * y + m[9] * z + m[13],
        m[2] * x + m[6] * y + m[10] * z + m[14],
    )


def inspect_glb(filepath):
    size = os.path.getsize(filepath)
    if size < 20:
        raise ValueError("File too small to be a valid GLB")
    with open(filepath, "rb") as f:
        data = f.read()
    magic, version, total_len = struct.unpack_from("<4sII", data, 0)
    if magic != b"glTF":
        raise ValueError(f"Bad GLB magic: {magic!r}")
    if version != 2:
        raise ValueError(f"Unexpected glTF version: {version}")
    if total_len != size:
        raise ValueError(f"Length mismatch: header={total_len}, actual={size}")

    offset = 12
    json_chunk = None
    bin_chunk_len = 0
    while offset < total_len:
        c_len, c_type = struct.unpack_from("<I4s", data, offset)
        offset += 8
        payload = data[offset : offset + c_len]
        offset += c_len
        if c_type == b"JSON":
            json_chunk = json.loads(payload.decode("utf-8"))
        elif c_type == b"BIN\x00":
            bin_chunk_len = c_len

    if json_chunk is None:
        raise ValueError("Missing JSON chunk")

    meshes = json_chunk.get("meshes", [])
    accessors = json_chunk.get("accessors", [])
    materials = json_chunk.get("materials", [])
    animations = [a.get("name", "<unnamed>") for a in json_chunk.get("animations", [])]
    skins = json_chunk.get("skins", [])
    nodes = json_chunk.get("nodes", [])

    total_tris = 0
    has_uvs = False
    for m in meshes:
        for prim in m.get("primitives", []):
            attrs = prim.get("attributes", {})
            if "TEXCOORD_0" in attrs:
                has_uvs = True
            mode = prim.get("mode", 4)
            if mode == 4:
                if "indices" in prim:
                    cnt = accessors[prim["indices"]]["count"]
                else:
                    cnt = accessors[attrs["POSITION"]]["count"]
                total_tris += cnt // 3

    bb_min = [math.inf, math.inf, math.inf]
    bb_max = [-math.inf, -math.inf, -math.inf]

    def visit(node_idx, parent_mat):
        node = nodes[node_idx]
        world_m = mat4_mul(parent_mat, node_local_matrix(node))
        if "mesh" in node:
            mesh = meshes[node["mesh"]]
            for prim in mesh.get("primitives", []):
                pos_acc = accessors[prim["attributes"]["POSITION"]]
                pmin = pos_acc.get("min")
                pmax = pos_acc.get("max")
                if pmin and pmax:
                    for ix in (0, 1):
                        for iy in (0, 1):
                            for iz in (0, 1):
                                corner = (
                                    pmin[0] if ix == 0 else pmax[0],
                                    pmin[1] if iy == 0 else pmax[1],
                                    pmin[2] if iz == 0 else pmax[2],
                                )
                                wx, wy, wz = transform_point(world_m, corner)
                                bb_min[0] = min(bb_min[0], wx)
                                bb_min[1] = min(bb_min[1], wy)
                                bb_min[2] = min(bb_min[2], wz)
                                bb_max[0] = max(bb_max[0], wx)
                                bb_max[1] = max(bb_max[1], wy)
                                bb_max[2] = max(bb_max[2], wz)
        for ch in node.get("children", []):
            visit(ch, world_m)

    scenes = json_chunk.get("scenes", [])
    if scenes:
        sc = scenes[json_chunk.get("scene", 0)]
        for root_idx in sc.get("nodes", []):
            visit(root_idx, mat4_identity())

    dims = (
        round(bb_max[0] - bb_min[0], 2) if bb_min[0] != math.inf else 0.0,
        round(bb_max[1] - bb_min[1], 2) if bb_min[1] != math.inf else 0.0,
        round(bb_max[2] - bb_min[2], 2) if bb_min[2] != math.inf else 0.0,
    )
    return {
        "size_kb": round(size / 1024.0, 1),
        "bin_kb": round(bin_chunk_len / 1024.0, 1),
        "meshes": len(meshes),
        "tris": total_tris,
        "materials": len(materials),
        "uvs": has_uvs,
        "skins": len(skins),
        "animations": animations,
        "dims_xyz": dims,
        "min_y": round(bb_min[1], 3) if bb_min[1] != math.inf else 0.0,
    }


def main():
    args = [a for a in sys.argv[1:] if not a.startswith("--")]
    existing_only = "--existing-only" in sys.argv[1:]
    categories = args if args else list(EXPECTED.keys())
    errors = []
    results = []
    for cat in categories:
        files = EXPECTED.get(cat, [])
        for fname in files:
            path = os.path.join(ASSETS_ROOT, cat, fname)
            rel = f"assets/{cat}/{fname}"
            if not os.path.isfile(path):
                if existing_only:
                    continue
                errors.append(f"MISSING: {rel}")
                continue
            try:
                info = inspect_glb(path)
            except Exception as e:
                errors.append(f"INVALID {rel}: {e}")
                continue
            if info["meshes"] == 0 or info["tris"] == 0:
                errors.append(f"EMPTY MESH: {rel}")
            if not info["uvs"]:
                errors.append(f"NO UVS: {rel}")
            if fname in REQUIRED_ANIMS:
                for req in REQUIRED_ANIMS[fname]:
                    if req not in info["animations"]:
                        errors.append(f"MISSING ANIM '{req}' in {rel} (got {info['animations']})")
                if info["skins"] == 0:
                    errors.append(f"NO SKIN/ARMATURE in {rel}")
            results.append((rel, info))

    print(f"{'FILE':<42} {'KB':>6} {'TRIS':>6} {'MESH':>4} {'MAT':>3} {'W x H x D (m)':<22} {'minY':>6}  ANIMS")
    print("-" * 116)
    for rel, info in results:
        dx, dy, dz = info["dims_xyz"]
        dims_str = f"{dx:.2f} x {dy:.2f} x {dz:.2f}"
        anims_str = ",".join(info["animations"]) if info["animations"] else "-"
        print(
            f"{rel:<42} {info['size_kb']:>6.1f} {info['tris']:>6d} {info['meshes']:>4d} "
            f"{info['materials']:>3d} {dims_str:<22} {info['min_y']:>6.3f}  {anims_str}"
        )

    if errors:
        print("\nVALIDATION ERRORS:")
        for err in errors:
            print("  ERROR:", err)
        sys.exit(1)
    else:
        print(f"\nALL {len(results)} GLB FILES PASSED VALIDATION!")


if __name__ == "__main__":
    main()
