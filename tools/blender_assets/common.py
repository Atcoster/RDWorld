"""
common.py — Shared Blender 5.2 utilities for RepDomWorld 3D asset generation.

Conventions:
- 1 Blender unit = 1 meter.
- Blender Z-up -> glTF Y-up (`export_yup=True`).
- Blender -Y forward -> glTF +Z forward (so vehicles & characters face -Y in Blender).
- Ground plane is Z = 0 in Blender (exports as Y = 0 in glTF).
"""
import os
import math
import bpy
import bmesh
from mathutils import Vector, Matrix, Euler

REPO_ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
ASSETS_DIR = os.path.join(REPO_ROOT, "assets")


def reset_scene(fps=24):
    """Clear the scene to a clean metric environment."""
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.unit_settings.system = "METRIC"
    scene.unit_settings.scale_length = 1.0
    scene.render.fps = fps
    return scene


def ensure_dir(path):
    os.makedirs(path, exist_ok=True)
    return path


def make_pbr_mat(
    name,
    color=(0.8, 0.8, 0.8),
    roughness=0.75,
    metallic=0.0,
    emission=None,
    emission_strength=0.0,
    alpha=1.0,
    coat=0.0,
    coat_roughness=0.1,
    double_sided=True,
):
    """Create a Principled BSDF PBR material compatible with Blender 5.2 and glTF 2.0."""
    mat = bpy.data.materials.get(name)
    if mat is None:
        mat = bpy.data.materials.new(name=name)
    if not getattr(mat, "use_nodes", True):
        mat.use_nodes = True
    nt = mat.node_tree
    bsdf = nt.nodes.get("Principled BSDF")
    if bsdf is None:
        bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.inputs["Base Color"].default_value = (color[0], color[1], color[2], 1.0)
    bsdf.inputs["Roughness"].default_value = float(roughness)
    bsdf.inputs["Metallic"].default_value = float(metallic)
    if "Alpha" in bsdf.inputs:
        bsdf.inputs["Alpha"].default_value = float(alpha)
    if alpha < 0.999:
        if hasattr(mat, "blend_method"):
            mat.blend_method = "BLEND"
        elif hasattr(mat, "surface_render_method"):
            mat.surface_render_method = "BLENDED"
    if hasattr(mat, "use_backface_culling"):
        mat.use_backface_culling = not double_sided
    if emission is not None and emission_strength > 0.0:
        if "Emission Color" in bsdf.inputs:
            bsdf.inputs["Emission Color"].default_value = (
                emission[0],
                emission[1],
                emission[2],
                1.0,
            )
        if "Emission Strength" in bsdf.inputs:
            bsdf.inputs["Emission Strength"].default_value = float(emission_strength)
    if coat > 0.0 and "Coat Weight" in bsdf.inputs:
        bsdf.inputs["Coat Weight"].default_value = float(coat)
        if "Coat Roughness" in bsdf.inputs:
            bsdf.inputs["Coat Roughness"].default_value = float(coat_roughness)
    return mat


def box_project_uvs(bm, scale=0.25, skip_mat_indices=None):
    """Assign clean cubic/box-projected UV coordinates directly in bmesh."""
    uv_layer = bm.loops.layers.uv.verify()
    bm.faces.ensure_lookup_table()
    for face in bm.faces:
        if skip_mat_indices and face.material_index in skip_mat_indices:
            continue
        n = face.normal
        ax, ay, az = abs(n.x), abs(n.y), abs(n.z)
        for loop in face.loops:
            co = loop.vert.co
            if az >= ax and az >= ay:
                u, v = co.x * scale, co.y * scale
            elif ax >= ay:
                u, v = co.y * scale, co.z * scale
            else:
                u, v = co.x * scale, co.z * scale
            loop[uv_layer].uv = (u, v)


class MeshBuilder:
    """Fast, deterministic bmesh-backed builder supporting multi-material meshes."""

    def __init__(self, name="Mesh"):
        self.name = name
        self.bm = bmesh.new()
        self.materials = []
        self._mat_map = {}

    def mat_idx(self, material):
        if material.name not in self._mat_map:
            self._mat_map[material.name] = len(self.materials)
            self.materials.append(material)
        return self._mat_map[material.name]

    def _tag_faces(self, faces, mat, smooth=False):
        idx = self.mat_idx(mat)
        for f in faces:
            f.material_index = idx
            f.smooth = smooth

    def add_box(self, size, center=(0, 0, 0), rot=(0, 0, 0), mat=None, smooth=False):
        """Add an oriented box of dimensions (sx, sy, sz) centered at `center`."""
        sx, sy, sz = size
        m = (
            Matrix.Translation(Vector(center))
            @ Euler(rot, "XYZ").to_matrix().to_4x4()
            @ Matrix.Diagonal((sx, sy, sz, 1.0))
        )
        res = bmesh.ops.create_cube(self.bm, size=1.0, matrix=m, calc_uvs=True)
        verts = set(res["verts"])
        faces = [f for f in self.bm.faces if all(v in verts for v in f.verts)]
        if mat is not None:
            self._tag_faces(faces, mat, smooth)
        return res["verts"]

    def add_box_z0(self, size, xy=(0, 0), z0=0.0, rot_z=0.0, mat=None, smooth=False):
        """Add a box resting at base height z0 with center (x, y)."""
        return self.add_box(
            size=size,
            center=(xy[0], xy[1], z0 + size[2] * 0.5),
            rot=(0.0, 0.0, rot_z),
            mat=mat,
            smooth=smooth,
        )

    def add_frustum(
        self,
        r_bottom,
        r_top,
        height,
        segments=12,
        center=(0, 0, 0),
        rot=(0, 0, 0),
        mat=None,
        smooth=True,
        cap_ends=True,
    ):
        """Add a cylinder/cone/tapered shaft centered vertically at `center`."""
        m = Matrix.Translation(Vector(center)) @ Euler(rot, "XYZ").to_matrix().to_4x4()
        res = bmesh.ops.create_cone(
            self.bm,
            cap_ends=cap_ends,
            cap_tris=False,
            segments=segments,
            radius1=max(0.0001, r_bottom),
            radius2=max(0.0001, r_top),
            depth=height,
            matrix=m,
            calc_uvs=True,
        )
        verts = set(res["verts"])
        faces = [f for f in self.bm.faces if all(v in verts for v in f.verts)]
        if mat is not None:
            self._tag_faces(faces, mat, smooth)
        return res["verts"]

    def add_cylinder_z0(
        self,
        r_bottom,
        r_top,
        height,
        xy=(0, 0),
        z0=0.0,
        segments=12,
        rot_z=0.0,
        mat=None,
        smooth=True,
        cap_ends=True,
    ):
        return self.add_frustum(
            r_bottom=r_bottom,
            r_top=r_top,
            height=height,
            segments=segments,
            center=(xy[0], xy[1], z0 + height * 0.5),
            rot=(0.0, 0.0, rot_z),
            mat=mat,
            smooth=smooth,
            cap_ends=cap_ends,
        )

    def add_sphere(
        self,
        radius,
        center=(0, 0, 0),
        scale=(1, 1, 1),
        u_seg=14,
        v_seg=10,
        mat=None,
        smooth=True,
    ):
        m = Matrix.Translation(Vector(center)) @ Matrix.Diagonal(
            (scale[0], scale[1], scale[2], 1.0)
        )
        res = bmesh.ops.create_uvsphere(
            self.bm,
            u_segments=u_seg,
            v_segments=v_seg,
            radius=radius,
            matrix=m,
            calc_uvs=True,
        )
        verts = set(res["verts"])
        faces = [f for f in self.bm.faces if all(v in verts for v in f.verts)]
        if mat is not None:
            self._tag_faces(faces, mat, smooth)
        return res["verts"]

    def add_dome(
        self,
        radius,
        height,
        center_z0=(0, 0, 0),
        u_seg=16,
        rings=6,
        mat=None,
        smooth=True,
    ):
        """Add an architectural half-dome (ellipsoidal) sitting at center_z0."""
        cx, cy, cz = center_z0
        idx = self.mat_idx(mat) if mat is not None else 0
        ring_verts = []
        for r in range(rings):
            phi = (math.pi * 0.5) * (r / rings)
            rad = radius * math.cos(phi)
            z = cz + height * math.sin(phi)
            row = []
            for s in range(u_seg):
                ang = (2.0 * math.pi * s) / u_seg
                v = self.bm.verts.new((cx + rad * math.cos(ang), cy + rad * math.sin(ang), z))
                row.append(v)
            ring_verts.append(row)
        apex = self.bm.verts.new((cx, cy, cz + height))
        faces = []
        for r in range(rings - 1):
            for s in range(u_seg):
                ns = (s + 1) % u_seg
                f = self.bm.faces.new(
                    (ring_verts[r][s], ring_verts[r][ns], ring_verts[r + 1][ns], ring_verts[r + 1][s])
                )
                f.material_index = idx
                f.smooth = smooth
                faces.append(f)
        top_row = ring_verts[-1]
        for s in range(u_seg):
            ns = (s + 1) % u_seg
            f = self.bm.faces.new((top_row[s], top_row[ns], apex))
            f.material_index = idx
            f.smooth = smooth
            faces.append(f)
        return faces

    def add_prism(self, pts_2d, z0, z1, mat=None, smooth=False):
        """Extrude a 2D polygon [(x, y), ...] from z0 to z1."""
        idx = self.mat_idx(mat) if mat is not None else 0
        n = len(pts_2d)
        bot = [self.bm.verts.new((x, y, z0)) for x, y in pts_2d]
        top = [self.bm.verts.new((x, y, z1)) for x, y in pts_2d]
        faces = []
        # Ensure CCW winding
        area = sum(
            pts_2d[i][0] * pts_2d[(i + 1) % n][1] - pts_2d[(i + 1) % n][0] * pts_2d[i][1]
            for i in range(n)
        )
        if area < 0:
            bot.reverse()
            top.reverse()
        try:
            f_bot = self.bm.faces.new(list(reversed(bot)))
            f_top = self.bm.faces.new(top)
            faces.extend([f_bot, f_top])
        except ValueError:
            pass
        for i in range(n):
            ni = (i + 1) % n
            try:
                f = self.bm.faces.new((bot[i], bot[ni], top[ni], top[i]))
                faces.append(f)
            except ValueError:
                pass
        for f in faces:
            f.material_index = idx
            f.smooth = smooth
        return faces

    def add_gable_roof(self, width, length, base_z, ridge_h, center_xy=(0, 0), axis="Y", mat=None):
        """Add a pitched gable roof prism along axis 'X' or 'Y'."""
        cx, cy = center_xy
        idx = self.mat_idx(mat) if mat is not None else 0
        hw, hl = width * 0.5, length * 0.5
        if axis == "Y":
            v0 = self.bm.verts.new((cx - hw, cy - hl, base_z))
            v1 = self.bm.verts.new((cx + hw, cy - hl, base_z))
            v2 = self.bm.verts.new((cx, cy - hl, base_z + ridge_h))
            v3 = self.bm.verts.new((cx - hw, cy + hl, base_z))
            v4 = self.bm.verts.new((cx + hw, cy + hl, base_z))
            v5 = self.bm.verts.new((cx, cy + hl, base_z + ridge_h))
        else:
            v0 = self.bm.verts.new((cx - hw, cy - hl, base_z))
            v1 = self.bm.verts.new((cx - hw, cy + hl, base_z))
            v2 = self.bm.verts.new((cx - hw, cy, base_z + ridge_h))
            v3 = self.bm.verts.new((cx + hw, cy - hl, base_z))
            v4 = self.bm.verts.new((cx + hw, cy + hl, base_z))
            v5 = self.bm.verts.new((cx + hw, cy, base_z + ridge_h))
        tri_quads = [
            (v0, v2, v1),
            (v3, v4, v5),
            (v0, v1, v4, v3),
            (v1, v2, v5, v4),
            (v2, v0, v3, v5),
        ]
        faces = []
        for verts in tri_quads:
            f = self.bm.faces.new(verts)
            f.material_index = idx
            f.smooth = False
            faces.append(f)
        return faces

    def add_loft(self, rings, mat=None, smooth=True, cap_start=True, cap_end=True):
        """Loft a sequence of equal-length 3D point rings into a closed tube/body."""
        idx = self.mat_idx(mat) if mat is not None else 0
        v_rings = [[self.bm.verts.new(p) for p in ring] for ring in rings]
        n = len(v_rings[0])
        faces = []
        for r in range(len(v_rings) - 1):
            r0, r1 = v_rings[r], v_rings[r + 1]
            for i in range(n):
                ni = (i + 1) % n
                f = self.bm.faces.new((r0[i], r0[ni], r1[ni], r1[i]))
                f.material_index = idx
                f.smooth = smooth
                faces.append(f)
        if cap_start and n >= 3:
            f = self.bm.faces.new(list(reversed(v_rings[0])))
            f.material_index = idx
            f.smooth = False
            faces.append(f)
        if cap_end and n >= 3:
            f = self.bm.faces.new(v_rings[-1])
            f.material_index = idx
            f.smooth = False
            faces.append(f)
        return faces

    def add_arch_opening(
        self,
        center_xy,
        z0,
        span,
        pier_w,
        arch_h,
        depth,
        rot_z=0.0,
        mat=None,
        arch_segs=6,
    ):
        """Build two piers and a segmented semicircular arch header spanning `span`."""
        cx, cy = center_xy
        cos_r, sin_r = math.cos(rot_z), math.sin(rot_z)

        def to_world(lx, ly):
            return (cx + lx * cos_r - ly * sin_r, cy + lx * sin_r + ly * cos_r)

        radius = span * 0.5
        spring_z = z0 + max(0.2, arch_h - radius)
        # Left & right piers
        for sx in (-1, 1):
            px, py = to_world(sx * (radius + pier_w * 0.5), 0.0)
            self.add_box_z0((pier_w, depth, arch_h), (px, py), z0, rot_z=rot_z, mat=mat)
        # Arch voussoirs / spandrel wedges
        outer_top = z0 + arch_h + pier_w * 0.55
        idx = self.mat_idx(mat) if mat is not None else 0
        hd = depth * 0.5
        for i in range(arch_segs):
            a0 = math.pi * (i / arch_segs)
            a1 = math.pi * ((i + 1) / arch_segs)
            x0, z_i0 = radius * math.cos(a0), spring_z + radius * math.sin(a0)
            x1, z_i1 = radius * math.cos(a1), spring_z + radius * math.sin(a1)
            ox0, ox1 = (radius + pier_w) * math.cos(a0), (radius + pier_w) * math.cos(a1)
            ox0 = max(-(radius + pier_w), min(radius + pier_w, ox0))
            ox1 = max(-(radius + pier_w), min(radius + pier_w, ox1))
            # Build 8-vert spandrel block
            pts_f = [
                (*to_world(x0, -hd), z_i0),
                (*to_world(x1, -hd), z_i1),
                (*to_world(ox1, -hd), outer_top),
                (*to_world(ox0, -hd), outer_top),
            ]
            pts_b = [
                (*to_world(x0, hd), z_i0),
                (*to_world(x1, hd), z_i1),
                (*to_world(ox1, hd), outer_top),
                (*to_world(ox0, hd), outer_top),
            ]
            vf = [self.bm.verts.new(p) for p in pts_f]
            vb = [self.bm.verts.new(p) for p in pts_b]
            quads = [
                (vf[0], vf[1], vf[2], vf[3]),
                (vb[3], vb[2], vb[1], vb[0]),
                (vf[0], vb[0], vb[1], vf[1]),
                (vf[2], vb[2], vb[3], vf[3]),
                (vf[1], vb[1], vb[2], vf[2]),
                (vf[3], vb[3], vb[0], vf[0]),
            ]
            for q in quads:
                try:
                    f = self.bm.faces.new(q)
                    f.material_index = idx
                    f.smooth = False
                except ValueError:
                    pass

    def add_uv_quad(self, pts, uvs=((0.0, 0.0), (1.0, 0.0), (1.0, 1.0), (0.0, 1.0)), mat=None, smooth=False):
        """Add a quad face with explicit UV coordinates preserved by `preserve_uv_mats`."""
        uv_layer = self.bm.loops.layers.uv.verify()
        verts = [self.bm.verts.new(p) for p in pts]
        f = self.bm.faces.new(verts)
        if mat is not None:
            f.material_index = self.mat_idx(mat)
        f.smooth = smooth
        for loop, uv in zip(f.loops, uvs):
            loop[uv_layer].uv = uv
        return f

    def add_beveled_box(
        self,
        size,
        center=(0, 0, 0),
        rot=(0, 0, 0),
        bevel=0.04,
        segments=1,
        mat=None,
        smooth=False,
    ):
        """Add an oriented box with chamfered/beveled edges for crisp specular catchlights."""
        verts = self.add_box(size=size, center=center, rot=rot, mat=mat, smooth=smooth)
        if bevel > 0.0:
            vset = set(verts)
            edges = [e for e in self.bm.edges if e.verts[0] in vset and e.verts[1] in vset]
            res = bmesh.ops.bevel(
                self.bm,
                geom=edges,
                offset=bevel,
                segments=segments,
                affect="EDGES",
                clamp_overlap=True,
            )
            if mat is not None:
                self._tag_faces(res.get("faces", []), mat, smooth)
        return verts

    def add_beveled_box_z0(
        self,
        size,
        xy=(0, 0),
        z0=0.0,
        rot_z=0.0,
        bevel=0.04,
        segments=1,
        mat=None,
        smooth=False,
    ):
        """Add a beveled box resting at base height z0."""
        return self.add_beveled_box(
            size=size,
            center=(xy[0], xy[1], z0 + size[2] * 0.5),
            rot=(0.0, 0.0, rot_z),
            bevel=bevel,
            segments=segments,
            mat=mat,
            smooth=smooth,
        )

    def add_torus_ring(
        self,
        r_major,
        r_minor,
        center=(0, 0, 0),
        rot=(0, 0, 0),
        major_segs=16,
        minor_segs=6,
        mat=None,
        smooth=True,
    ):
        """Add a clean torus ring via lofted circular cross-sections."""
        rot_m = Euler(rot, "XYZ").to_matrix().to_4x4()
        trans_m = Matrix.Translation(Vector(center)) @ rot_m
        rings = []
        for i in range(major_segs):
            a = (2.0 * math.pi * i) / major_segs
            ca, sa = math.cos(a), math.sin(a)
            ring = []
            for j in range(minor_segs):
                b = (2.0 * math.pi * j) / minor_segs
                rr = r_major + r_minor * math.cos(b)
                zz = r_minor * math.sin(b)
                pt = trans_m @ Vector((rr * ca, rr * sa, zz))
                ring.append(tuple(pt))
            rings.append(ring)
        idx = self.mat_idx(mat) if mat is not None else 0
        v_rings = [[self.bm.verts.new(p) for p in ring] for ring in rings]
        faces = []
        for i in range(major_segs):
            r0 = v_rings[i]
            r1 = v_rings[(i + 1) % major_segs]
            for j in range(minor_segs):
                nj = (j + 1) % minor_segs
                f = self.bm.faces.new((r0[j], r1[j], r1[nj], r0[nj]))
                f.material_index = idx
                f.smooth = smooth
                faces.append(f)
        return faces

    def add_fluted_column(
        self,
        xy,
        z0,
        height,
        r_bot,
        r_top,
        mat_shaft,
        mat_trim=None,
        segs=12,
    ):
        """Add a classical column with stepped base, torus collar, tapered shaft, and capital."""
        trim = mat_trim if mat_trim is not None else mat_shaft
        cx, cy = xy
        base_h = min(0.55, height * 0.08)
        cap_h = min(0.65, height * 0.09)
        shaft_h = max(0.2, height - base_h - cap_h)
        plinth_w = r_bot * 2.55
        self.add_box_z0((plinth_w, plinth_w, base_h * 0.55), (cx, cy), z0, mat=trim)
        self.add_cylinder_z0(
            r_bot * 1.24, r_bot * 1.06, base_h * 0.45,
            xy=(cx, cy), z0=z0 + base_h * 0.55, segments=segs, mat=trim, smooth=True,
        )
        self.add_cylinder_z0(
            r_bot, r_top, shaft_h,
            xy=(cx, cy), z0=z0 + base_h, segments=segs, mat=mat_shaft, smooth=True,
        )
        cap_z = z0 + base_h + shaft_h
        self.add_cylinder_z0(
            r_top * 1.02, r_top * 1.32, cap_h * 0.58,
            xy=(cx, cy), z0=cap_z, segments=segs, mat=trim, smooth=True,
        )
        self.add_box_z0((r_top * 2.7, r_top * 2.7, cap_h * 0.42), (cx, cy), cap_z + cap_h * 0.58, mat=trim)

    def add_window_bay(
        self,
        center_xy,
        z0,
        width,
        height,
        depth=0.28,
        rot_z=0.0,
        mat_frame=None,
        mat_glass=None,
        mat_shutter=None,
        has_pediment=False,
    ):
        """Add a recessed architectural window with sill, frame, optional shutters, and lintel."""
        cx, cy = center_xy
        cos_r, sin_r = math.cos(rot_z), math.sin(rot_z)

        def to_w(lx, ly):
            return (cx + lx * cos_r - ly * sin_r, cy + lx * sin_r + ly * cos_r)

        if mat_glass is not None:
            self.add_box_z0((width, depth * 0.45, height), to_w(0, 0), z0, rot_z=rot_z, mat=mat_glass)
        if mat_frame is not None:
            # Sill & lintel
            self.add_box_z0((width + 0.34, depth + 0.14, 0.18), to_w(0, -depth * 0.15), z0 - 0.10, rot_z=rot_z, mat=mat_frame)
            self.add_box_z0((width + 0.38, depth + 0.16, 0.22), to_w(0, -depth * 0.15), z0 + height, rot_z=rot_z, mat=mat_frame)
            for sx in (-1, 1):
                self.add_box_z0((0.14, depth, height), to_w(sx * (width * 0.5 + 0.06), -depth * 0.1), z0, rot_z=rot_z, mat=mat_frame)
            if has_pediment:
                self.add_box_z0((width + 0.52, depth + 0.24, 0.16), to_w(0, -depth * 0.2), z0 + height + 0.22, rot_z=rot_z, mat=mat_frame)
        if mat_shutter is not None:
            sw = width * 0.38
            for sx in (-1, 1):
                self.add_box_z0((sw, 0.08, height - 0.06), to_w(sx * (width * 0.5 + sw * 0.5 + 0.12), -depth * 0.28), z0 + 0.03, rot_z=rot_z, mat=mat_shutter)

    def bake_vertex_ao(self, skip_mat_names=(), ground_ao_height=1.6, min_ao=0.72):
        """Bake fast ground-contact + normal/overhang + recess AO into active COLOR_0."""
        color_layer = self.bm.loops.layers.color.verify()
        skip_idx = {idx for name, idx in self._mat_map.items() if name in skip_mat_names}
        self.bm.verts.ensure_lookup_table()
        self.bm.faces.ensure_lookup_table()

        min_z = min((v.co.z for v in self.bm.verts), default=0.0)
        # Estimate vertex concavity/crowding via average normal alignment with neighbor faces
        vert_ao = {}
        for v in self.bm.verts:
            dz = max(0.0, v.co.z - min_z)
            t = min(1.0, dz / max(0.15, ground_ao_height))
            smooth_t = t * t * (3.0 - 2.0 * t)
            ground_ao = min_ao + (1.0 - min_ao) * smooth_t

            # Local crowding: vertices shared by many faces or steep inward corners get subtle AO
            n_faces = len(v.link_faces)
            if n_faces >= 3:
                avg_n = Vector((0.0, 0.0, 0.0))
                for f in v.link_faces:
                    avg_n += f.normal
                avg_len = avg_n.length / n_faces
                corner_ao = 0.86 + 0.14 * min(1.0, avg_len * 1.15)
            else:
                corner_ao = 0.94

            vert_ao[v.index] = max(0.62, min(1.0, ground_ao * corner_ao))

        for f in self.bm.faces:
            if f.material_index in skip_idx:
                for loop in f.loops:
                    loop[color_layer] = (1.0, 1.0, 1.0, 1.0)
                continue
            nz = f.normal.z
            # Soffits / downward overhangs get shadowed; upward roofs stay bright
            if nz < -0.2:
                face_ao = 0.78
            elif nz < 0.25:
                face_ao = 0.93 + 0.04 * nz
            else:
                face_ao = 0.96 + 0.04 * nz
            for loop in f.loops:
                ao = max(0.60, min(1.0, vert_ao.get(loop.vert.index, 1.0) * face_ao))
                # Subtle warm sunlit highlight / cool shadow tint
                r = min(1.0, ao * (1.01 if ao > 0.92 else 0.98))
                g = ao
                b = min(1.0, ao * (0.99 if ao > 0.92 else 1.02))
                loop[color_layer] = (r, g, b, 1.0)

    def build_object(
        self,
        uv_scale=0.25,
        location=(0, 0, 0),
        link=True,
        preserve_winding_mats=(),
        preserve_uv_mats=(),
        bake_ao=False,
        ao_skip_mats=(),
        ao_ground_height=1.6,
        ao_min=0.74,
    ):
        """Finalize bmesh -> Blender Mesh Object with UVs, optional baked AO, and outward normals."""
        if preserve_winding_mats:
            skip_winding = {
                idx for name, idx in self._mat_map.items() if name in preserve_winding_mats
            }
            recalc_faces = [f for f in self.bm.faces if f.material_index not in skip_winding]
        else:
            recalc_faces = list(self.bm.faces)
        if recalc_faces:
            bmesh.ops.recalc_face_normals(self.bm, faces=recalc_faces)
        if bake_ao:
            self.bake_vertex_ao(
                skip_mat_names=ao_skip_mats,
                ground_ao_height=ao_ground_height,
                min_ao=ao_min,
            )
        skip_uvs = (
            {idx for name, idx in self._mat_map.items() if name in preserve_uv_mats}
            if preserve_uv_mats
            else None
        )
        box_project_uvs(self.bm, scale=uv_scale, skip_mat_indices=skip_uvs)
        mesh = bpy.data.meshes.new(self.name)
        self.bm.to_mesh(mesh)
        self.bm.free()
        for mat in self.materials:
            mesh.materials.append(mat)
        obj = bpy.data.objects.new(self.name, mesh)
        obj.location = Vector(location)
        if link:
            bpy.context.scene.collection.objects.link(obj)
        return obj


def export_glb(
    filepath,
    export_animations=False,
    export_skins=False,
    anim_mode="ACTIONS",
    vertex_colors=False,
):
    """Export current scene to a game-ready Y-up GLB."""
    ensure_dir(os.path.dirname(filepath))
    bpy.ops.object.select_all(action="SELECT")
    kwargs = dict(
        filepath=filepath,
        export_format="GLB",
        export_yup=True,
        export_texcoords=True,
        export_normals=True,
        export_materials="EXPORT",
        export_apply=not export_skins,
        export_animations=export_animations,
        export_skins=export_skins,
        export_lights=False,
        export_cameras=False,
        export_vertex_color="ACTIVE" if vertex_colors else "MATERIAL",
        export_copyright="RepDomWorld CC0 1.0 Original",
    )
    if export_animations:
        kwargs["export_animation_mode"] = anim_mode
        kwargs["export_force_sampling"] = True
        kwargs["export_anim_slide_to_zero"] = True
        kwargs["export_optimize_animation_size"] = True
    bpy.ops.export_scene.gltf(**kwargs)
    size_kb = os.path.getsize(filepath) / 1024.0
    print(f"[GLB] {filepath} ({size_kb:.1f} KB)")
    return filepath
