r"""
build_characters_extra.py — Generates 5 diverse animated CC0 Dominican NPC character GLBs.
Run via:
  blender --background --python tools/blender_assets/build_characters_extra.py

Outputs (all Y-up, +Z forward, feet at Y=0, NLA tracks ["Idle", "Walk"]):
- assets/characters/ped_casual_3.glb  (Afro-Caribbean Dominican woman, tropical blouse & shorts)
- assets/characters/ped_casual_4.glb  (Dominican business professional, crisp dress shirt & slacks)
- assets/characters/ped_vendor.glb    (Dominican street vendor, straw sun hat & apron)
- assets/characters/ped_student.glb   (Dominican student, campus polo & sculpted backpack)
- assets/characters/ped_worker.glb    (Dominican construction/utility worker, hard hat & hi-vis vest)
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
from build_characters import (
    add_contoured_head,
    add_dominican_fade_hair,
    add_elliptical_limb,
    add_sculpted_sneaker,
)
from build_player_dr import (
    anim_idle,
    anim_walk,
    apply_region_skinning,
    build_clean_armature,
    create_animation,
)

OUT_DIR = os.path.join(ASSETS_DIR, "characters")


def _add_face_details(mb, h_scale, skin_mat, hair_mat, lip_mat):
    def sc(v):
        return v * h_scale

    eye_white = make_pbr_mat("NpcEyeWhite", (0.92, 0.91, 0.88), roughness=0.22)
    eye_iris = make_pbr_mat("NpcEyeIris", (0.06, 0.035, 0.022), roughness=0.14, coat=0.7)

    # Nose bridge & ears
    add_elliptical_limb(
        mb,
        [
            (0, sc(-0.104), sc(1.622), sc(0.013), sc(0.012)),
            (0, sc(-0.100), sc(1.646), sc(0.008), sc(0.009)),
            (0, sc(-0.095), sc(1.665), sc(0.007), sc(0.006)),
        ],
        segs=8,
        mat=skin_mat,
    )
    for sx in (-1, 1):
        mb.add_sphere(
            sc(0.019),
            center=(sx * sc(0.092), sc(0.002), sc(1.642)),
            scale=(0.45, 0.78, 1.25),
            u_seg=6,
            v_seg=5,
            mat=skin_mat,
        )
        ex = sx * sc(0.034)
        mb.add_sphere(sc(0.011), center=(ex, sc(-0.093), sc(1.654)), scale=(1.10, 0.56, 0.60), u_seg=6, v_seg=5, mat=eye_white)
        mb.add_sphere(sc(0.0065), center=(ex, sc(-0.099), sc(1.654)), scale=(0.95, 0.48, 0.90), u_seg=6, v_seg=5, mat=eye_iris)
        mb.add_sphere(sc(0.014), center=(ex, sc(-0.098), sc(1.672)), scale=(1.10, 0.34, 0.22), u_seg=6, v_seg=4, mat=hair_mat)

    mb.add_sphere(sc(0.021), center=(0, sc(-0.093), sc(1.592)), scale=(1.18, 0.44, 0.34), u_seg=6, v_seg=4, mat=lip_mat)


def _build_diverse_npc(
    out_name,
    arm_name,
    h_scale,
    hip_w,
    shoulder_w,
    torso_rx,
    waist_rx,
    pelvis_rx,
    role,
    palette,
):
    reset_scene(fps=24)
    skin = make_pbr_mat("Skin", palette["skin"], roughness=0.64)
    lip = make_pbr_mat("Lip", palette.get("lip", (0.36, 0.18, 0.14)), roughness=0.54)
    hair = make_pbr_mat("Hair", palette["hair"], roughness=0.88)
    hair_fade = make_pbr_mat("HairFade", palette.get("hair_fade", palette["hair"]), roughness=0.84)
    shirt = make_pbr_mat("Shirt", palette["shirt"], roughness=0.76)
    shirt_accent = make_pbr_mat("ShirtAccent", palette["shirt_accent"], roughness=0.72)
    pants = make_pbr_mat("Pants", palette["pants"], roughness=0.82)
    belt = make_pbr_mat("Belt", palette["belt"], roughness=0.50)
    shoe = make_pbr_mat("Shoe", palette["shoe"], roughness=0.52)
    sole = make_pbr_mat("ShoeSole", (0.90, 0.90, 0.88), roughness=0.72)

    arm = build_clean_armature(arm_name, h_scale=h_scale, hip_w=hip_w, shoulder_w=shoulder_w)
    mb = MeshBuilder(f"{arm_name}_Mesh")
    vert_region = {}

    def record_part(region, fn):
        before = set(mb.bm.verts)
        fn()
        after = set(mb.bm.verts)
        for v in (after - before):
            vert_region[v] = region

    def sc(v):
        return v * h_scale

    sw = shoulder_w * h_scale
    hw = hip_w * h_scale

    # === 1. PELVIS / WAIST / BELT ===
    def build_pelvis():
        add_elliptical_limb(
            mb,
            [
                (0, 0.00, sc(0.86), sc(pelvis_rx * 0.94), sc(0.102)),
                (0, 0.00, sc(0.95), sc(pelvis_rx),        sc(0.112)),
                (0, 0.00, sc(1.03), sc(waist_rx * 1.02),  sc(0.104)),
            ],
            segs=14,
            mat=pants,
        )
        add_elliptical_limb(
            mb,
            [
                (0, 0.00, sc(1.005), sc(waist_rx * 1.05), sc(0.107)),
                (0, 0.00, sc(1.040), sc(waist_rx * 1.05), sc(0.107)),
            ],
            segs=14,
            mat=belt,
        )
        if role == "tropical_female":
            sash = make_pbr_mat("TropSash", palette["accent_prop"], roughness=0.65)
            add_elliptical_limb(
                mb,
                [
                    (0, 0.0, sc(0.99), sc(waist_rx * 1.07), sc(0.110)),
                    (0, 0.0, sc(1.05), sc(waist_rx * 1.07), sc(0.110)),
                ],
                segs=14,
                mat=sash,
            )
            mb.add_box_z0((sc(0.06), sc(0.15), sc(0.18)), (sc(-pelvis_rx - 0.02), sc(0.02)), sc(0.84), mat=belt)

    record_part("pelvis", build_pelvis)

    # === 2 & 3. TORSO & ROLE GEAR ===
    def build_torso():
        add_elliptical_limb(
            mb,
            [
                (0,  0.000, sc(1.035), sc(waist_rx * 1.03),    sc(0.105)),
                (0, -0.002, sc(1.160), sc(waist_rx + 0.018),   sc(0.112)),
                (0, -0.008, sc(1.300), sc(torso_rx),           sc(0.120)),
                (0, -0.002, sc(1.415), sc(torso_rx + 0.010),   sc(0.102)),
                (0,  0.002, sc(1.460), sc(0.076),              sc(0.070)),
            ],
            segs=14,
            mat=shirt,
        )
        add_elliptical_limb(
            mb,
            [
                (0, sc(0.004), sc(1.448), sc(0.078), sc(0.072)),
                (0, sc(0.006), sc(1.484), sc(0.068), sc(0.065)),
            ],
            segs=12,
            mat=shirt_accent,
        )
        if role == "business":
            tie_mat = make_pbr_mat("BizTie", palette["accent_prop"], roughness=0.42)
            mb.add_box((sc(0.034), sc(0.010), sc(0.28)), center=(0.0, sc(-0.120), sc(1.25)), rot=(0.05, 0, 0), mat=tie_mat)
            mb.add_box((sc(0.052), sc(0.006), sc(0.060)), center=(sc(0.068), sc(-0.118), sc(1.28)), rot=(0.02, 0, -0.18), mat=shirt_accent)
        elif role == "vendor":
            apron = make_pbr_mat("VendorApron", palette["accent_prop"], roughness=0.78)
            mb.add_box((sc(0.22), sc(0.014), sc(0.42)), center=(0.0, sc(-0.124), sc(1.11)), rot=(0.02, 0, 0), mat=apron)
            mb.add_box((sc(0.14), sc(0.010), sc(0.10)), center=(0.0, sc(-0.132), sc(1.03)), mat=shirt_accent)
            mb.add_box((sc(0.32), sc(0.22), sc(0.024)), center=(0.0, sc(0.0), sc(1.02)), mat=apron)
        elif role == "student":
            pack = make_pbr_mat("StudentBackpack", palette["accent_prop"], roughness=0.72)
            pack_trim = make_pbr_mat("StudentPackTrim", (0.86, 0.42, 0.08), roughness=0.55)
            mb.add_box((sc(0.26), sc(0.14), sc(0.36)), center=(0.0, sc(0.165), sc(1.22)), rot=(-0.05, 0, 0), mat=pack)
            mb.add_box((sc(0.20), sc(0.05), sc(0.18)), center=(0.0, sc(0.235), sc(1.14)), mat=pack_trim)
            for sx in (-1, 1):
                mb.add_box((sc(0.036), sc(0.016), sc(0.28)), center=(sx * sc(0.088), sc(-0.112), sc(1.26)), rot=(0.06, 0, 0), mat=pack)
                mb.add_box((sc(0.036), sc(0.14), sc(0.022)), center=(sx * sc(0.088), sc(0.02), sc(1.41)), mat=pack)
        elif role == "worker":
            vest = make_pbr_mat("WorkerHiVisVest", (0.94, 0.56, 0.02), roughness=0.58)
            refl = make_pbr_mat("WorkerReflective", (0.85, 0.88, 0.90), roughness=0.28, metallic=0.25)
            add_elliptical_limb(
                mb,
                [
                    (0,  0.000, sc(1.045), sc(waist_rx * 1.07),    sc(0.112)),
                    (0, -0.003, sc(1.180), sc(waist_rx + 0.025),   sc(0.120)),
                    (0, -0.008, sc(1.310), sc(torso_rx + 0.008),   sc(0.128)),
                    (0, -0.002, sc(1.405), sc(torso_rx + 0.012),   sc(0.106)),
                ],
                segs=14,
                mat=vest,
            )
            for rz in (1.10, 1.24):
                add_elliptical_limb(
                    mb,
                    [
                        (0, -0.004, sc(rz),        sc(torso_rx + 0.002), sc(0.127)),
                        (0, -0.004, sc(rz + 0.035), sc(torso_rx + 0.004), sc(0.128)),
                    ],
                    segs=14,
                    mat=refl,
                )

    record_part("torso", build_torso)

    # === 4. NECK, HEAD, FACE & HAIRSTYLE / HAT ===
    def build_head():
        add_elliptical_limb(
            mb,
            [
                (0,  0.002, sc(1.44), sc(0.056), sc(0.054)),
                (0, -0.002, sc(1.55), sc(0.050), sc(0.052)),
            ],
            segs=10,
            mat=skin,
        )
        add_contoured_head(mb, h_scale, skin, segs=14)
        _add_face_details(mb, h_scale, skin, hair, lip)

        if role == "tropical_female":
            mb.add_sphere(sc(0.114), center=(0, sc(0.014), sc(1.688)), scale=(0.98, 1.08, 1.02), u_seg=12, v_seg=8, mat=hair)
            mb.add_sphere(sc(0.072), center=(0, sc(0.055), sc(1.785)), scale=(1.05, 1.02, 0.92), u_seg=10, v_seg=7, mat=hair)
        elif role == "vendor":
            add_dominican_fade_hair(mb, h_scale, hair_fade, hair)
            straw = make_pbr_mat("VendorStrawHat", (0.78, 0.64, 0.36), roughness=0.84, double_sided=True)
            ribbon = make_pbr_mat("VendorHatRibbon", (0.58, 0.08, 0.06), roughness=0.68)
            mb.add_cylinder_z0(sc(0.22), sc(0.20), sc(0.018), xy=(0, sc(0.005)), z0=sc(1.735), segments=14, mat=straw, smooth=True)
            mb.add_cylinder_z0(sc(0.112), sc(0.095), sc(0.095), xy=(0, sc(0.005)), z0=sc(1.745), segments=14, mat=straw, smooth=True)
            mb.add_cylinder_z0(sc(0.115), sc(0.110), sc(0.024), xy=(0, sc(0.005)), z0=sc(1.750), segments=14, mat=ribbon, smooth=True)
        elif role == "worker":
            add_dominican_fade_hair(mb, h_scale, hair_fade, hair)
            hardhat = make_pbr_mat("WorkerHardHat", (0.94, 0.72, 0.04), roughness=0.28, coat=0.4)
            mb.add_cylinder_z0(sc(0.115), sc(0.105), sc(0.085), xy=(0, sc(0.002)), z0=sc(1.725), segments=12, mat=hardhat, smooth=True)
            mb.add_sphere(sc(0.108), center=(0, sc(0.002), sc(1.765)), scale=(0.95, 1.06, 0.62), u_seg=12, v_seg=6, mat=hardhat)
            mb.add_box((sc(0.16), sc(0.08), sc(0.014)), center=(0, sc(-0.112), sc(1.730)), rot=(0.10, 0, 0), mat=hardhat)
        else:
            add_dominican_fade_hair(mb, h_scale, hair_fade, hair)

    record_part("head", build_head)

    # === 5. ARMS & LEGS ===
    long_sleeve = role == "business"
    shorts_legs = role == "tropical_female"

    for side, sx in (("L", 1.0), ("R", -1.0)):
        def build_arm(sx=sx, side=side):
            mb.add_sphere(
                sc(0.058),
                center=(sx * (sw - sc(0.014)), sc(-0.002), sc(1.375)),
                scale=(1.0, 0.96, 1.0),
                u_seg=10,
                v_seg=8,
                mat=shirt,
                smooth=True,
            )
            add_elliptical_limb(
                mb,
                [
                    (sx * (sw - sc(0.006)), sc(-0.002), sc(1.375), sc(0.056), sc(0.058)),
                    (sx * (sw + sc(0.022)), sc(-0.003), sc(1.285), sc(0.052), sc(0.053)),
                    (sx * (sw + sc(0.036)), sc(-0.004), sc(1.205), sc(0.049), sc(0.049)),
                ],
                segs=10,
                mat=shirt,
            )
            forearm_mat = shirt if long_sleeve else skin
            add_elliptical_limb(
                mb,
                [
                    (sx * (sw + sc(0.034)), sc(-0.004), sc(1.220), sc(0.042), sc(0.042)),
                    (sx * (sw + sc(0.055)), sc(-0.005), sc(1.125), sc(0.040), sc(0.041)),
                    (sx * (sw + sc(0.075)), sc(-0.016), sc(0.995), sc(0.036), sc(0.036)),
                    (sx * (sw + sc(0.095)), sc(-0.030), sc(0.855), sc(0.026), sc(0.024)),
                ],
                segs=10,
                mat=forearm_mat,
            )
            if role == "business" and side == "L":
                watch = make_pbr_mat("BizWatch", (0.76, 0.78, 0.80), roughness=0.25, metallic=0.88)
                mb.add_cylinder_z0(sc(0.029), sc(0.029), sc(0.018), xy=(sw + sc(0.090), sc(-0.026)), z0=sc(0.875), segments=8, mat=watch)
            hx = sx * (sw + sc(0.097))
            mb.add_sphere(sc(0.033), center=(hx, sc(-0.032), sc(0.805)), scale=(0.62, 0.94, 1.32), u_seg=8, v_seg=5, mat=skin)

        record_part(f"arm_{side}", build_arm)

        def build_leg(sx=sx):
            if shorts_legs:
                add_elliptical_limb(
                    mb,
                    [
                        (sx * (hw - sc(0.010)), 0.000, sc(0.910), sc(0.076), sc(0.084)),
                        (sx * hw,               0.000, sc(0.750), sc(0.070), sc(0.074)),
                        (sx * hw,               0.002, sc(0.595), sc(0.064), sc(0.066)),
                    ],
                    segs=10,
                    mat=pants,
                )
                add_elliptical_limb(
                    mb,
                    [
                        (sx * hw, 0.002, sc(0.610), sc(0.056), sc(0.058)),
                        (sx * hw, 0.004, sc(0.480), sc(0.052), sc(0.054)),
                        (sx * hw, 0.008, sc(0.320), sc(0.048), sc(0.050)),
                        (sx * hw, 0.005, sc(0.105), sc(0.038), sc(0.040)),
                    ],
                    segs=10,
                    mat=skin,
                )
            else:
                add_elliptical_limb(
                    mb,
                    [
                        (sx * (hw - sc(0.012)), 0.001, sc(0.910), sc(0.076), sc(0.084)),
                        (sx * hw,               0.000, sc(0.700), sc(0.067), sc(0.071)),
                        (sx * hw,               0.002, sc(0.500), sc(0.056), sc(0.058)),
                        (sx * hw,               0.008, sc(0.300), sc(0.052), sc(0.055)),
                        (sx * hw,               0.005, sc(0.104), sc(0.044), sc(0.046)),
                    ],
                    segs=10,
                    mat=pants,
                )
            if role in ("student", "tropical_female"):
                add_sculpted_sneaker(mb, sx * hw, h_scale, shoe, shirt_accent, sole)
            else:
                mb.add_box_z0((sc(0.092), sc(0.240), sc(0.030)), (sx * hw, sc(-0.046)), 0.000, mat=sole)
                mb.add_box_z0((sc(0.088), sc(0.222), sc(0.070)), (sx * hw, sc(-0.040)), sc(0.030), mat=shoe)

        record_part(f"leg_{side}", build_leg)

    mb.bm.verts.ensure_lookup_table()
    mb.bm.verts.index_update()
    region_by_idx = {v.index: vert_region.get(v, "torso") for v in mb.bm.verts}

    obj = mb.build_object(uv_scale=1.2)
    apply_region_skinning(obj, arm, region_by_idx, h_scale, shoulder_w)

    create_animation(arm, "Idle", 48, anim_idle, samples=24)
    create_animation(arm, "Walk", 24, anim_walk, samples=24)

    export_glb(
        os.path.join(OUT_DIR, out_name),
        export_animations=True,
        export_skins=True,
        anim_mode="NLA_TRACKS",
    )


def build_all():
    # 1. ped_casual_3.glb — Afro-Caribbean Dominican woman in tropical coral/teal blouse & linen shorts
    _build_diverse_npc(
        out_name="ped_casual_3.glb",
        arm_name="PedCasual3",
        h_scale=0.948,
        hip_w=0.098,
        shoulder_w=0.182,
        torso_rx=0.162,
        waist_rx=0.128,
        pelvis_rx=0.168,
        role="tropical_female",
        palette={
            "skin": (0.24, 0.13, 0.08),
            "lip": (0.20, 0.09, 0.07),
            "hair": (0.03, 0.025, 0.022),
            "shirt": (0.10, 0.56, 0.54),
            "shirt_accent": (0.94, 0.44, 0.28),
            "pants": (0.90, 0.86, 0.76),
            "belt": (0.42, 0.24, 0.12),
            "accent_prop": (0.92, 0.42, 0.26),
            "shoe": (0.95, 0.94, 0.92),
        },
    )

    # 2. ped_casual_4.glb — Dominican business professional (olive/caramel tone, crisp office shirt & tie)
    _build_diverse_npc(
        out_name="ped_casual_4.glb",
        arm_name="PedCasual4",
        h_scale=1.012,
        hip_w=0.096,
        shoulder_w=0.204,
        torso_rx=0.184,
        waist_rx=0.148,
        pelvis_rx=0.162,
        role="business",
        palette={
            "skin": (0.58, 0.38, 0.25),
            "lip": (0.44, 0.24, 0.18),
            "hair": (0.04, 0.035, 0.030),
            "hair_fade": (0.12, 0.09, 0.065),
            "shirt": (0.74, 0.84, 0.94),
            "shirt_accent": (0.94, 0.95, 0.96),
            "pants": (0.11, 0.13, 0.17),
            "belt": (0.14, 0.08, 0.045),
            "accent_prop": (0.52, 0.10, 0.14),
            "shoe": (0.14, 0.08, 0.045),
        },
    )

    # 3. ped_vendor.glb — Dominican street vendor (warm trigueño, wide straw hat & crisp apron)
    _build_diverse_npc(
        out_name="ped_vendor.glb",
        arm_name="PedVendor",
        h_scale=0.975,
        hip_w=0.102,
        shoulder_w=0.198,
        torso_rx=0.180,
        waist_rx=0.156,
        pelvis_rx=0.168,
        role="vendor",
        palette={
            "skin": (0.46, 0.28, 0.18),
            "lip": (0.35, 0.18, 0.13),
            "hair": (0.05, 0.04, 0.035),
            "hair_fade": (0.14, 0.10, 0.07),
            "shirt": (0.86, 0.64, 0.12),
            "shirt_accent": (0.20, 0.44, 0.18),
            "pants": (0.20, 0.26, 0.36),
            "belt": (0.22, 0.13, 0.07),
            "accent_prop": (0.94, 0.93, 0.88),
            "shoe": (0.20, 0.14, 0.09),
        },
    )

    # 4. ped_student.glb — Dominican student (medium brown skin, campus polo, navy trousers, backpack)
    _build_diverse_npc(
        out_name="ped_student.glb",
        arm_name="PedStudent",
        h_scale=0.932,
        hip_w=0.092,
        shoulder_w=0.184,
        torso_rx=0.164,
        waist_rx=0.132,
        pelvis_rx=0.152,
        role="student",
        palette={
            "skin": (0.38, 0.22, 0.14),
            "lip": (0.30, 0.15, 0.11),
            "hair": (0.035, 0.030, 0.025),
            "hair_fade": (0.10, 0.075, 0.055),
            "shirt": (0.92, 0.93, 0.94),
            "shirt_accent": (0.08, 0.20, 0.46),
            "pants": (0.10, 0.16, 0.32),
            "belt": (0.14, 0.10, 0.08),
            "accent_prop": (0.10, 0.22, 0.44),
            "shoe": (0.95, 0.95, 0.95),
        },
    )

    # 5. ped_worker.glb — Dominican construction/utility worker (deep warm brown, hard hat & hi-vis vest)
    _build_diverse_npc(
        out_name="ped_worker.glb",
        arm_name="PedWorker",
        h_scale=1.005,
        hip_w=0.102,
        shoulder_w=0.208,
        torso_rx=0.190,
        waist_rx=0.154,
        pelvis_rx=0.168,
        role="worker",
        palette={
            "skin": (0.26, 0.15, 0.09),
            "lip": (0.22, 0.10, 0.08),
            "hair": (0.03, 0.025, 0.022),
            "hair_fade": (0.09, 0.065, 0.048),
            "shirt": (0.14, 0.18, 0.24),
            "shirt_accent": (0.20, 0.25, 0.32),
            "pants": (0.34, 0.28, 0.20),
            "belt": (0.16, 0.10, 0.06),
            "accent_prop": (0.94, 0.56, 0.02),
            "shoe": (0.36, 0.22, 0.10),
        },
    )


if __name__ == "__main__":
    build_all()
