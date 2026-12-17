r"""
build_all.py — Master Blender 5.2 generator for all 66 RepDomWorld CC0 GLB assets.
Run via:
  blender --background --python tools/blender_assets/build_all.py
"""
import importlib
import os
import sys

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
if SCRIPT_DIR not in sys.path:
    sys.path.insert(0, SCRIPT_DIR)


STEPS = [
    ("1/9", "11 Original Santo Domingo Landmarks", "build_landmarks"),
    ("2/9", "4 Zona Colonial & Waterfront Landmarks", "build_landmarks_extra"),
    ("3/9", "9 Dominican Vehicles", "build_vehicles"),
    ("4/9", "8 Rio Ozama & Caribbean Maritime Vessels", "build_maritime"),
    ("5/9", "10 Core Caribbean Props & Vegetation", "build_props"),
    ("6/9", "12 Street, Plaza, Foliage & Rooftop Props", "build_props_extra"),
    ("7/9", "4 Waterfront Dock & Port Props", "build_waterfront_props"),
    ("8/9", "3 Core Rigged Animated Characters", "build_characters"),
    ("9/9", "5 Diverse Dominican NPC Characters", "build_characters_extra"),
]


def main():
    for step_idx, label, mod_name in STEPS:
        print(f"=== [{step_idx}] Building {label} ({mod_name}.py) ===")
        mod = importlib.import_module(mod_name)
        mod.build_all()
    print("=== ALL 66 CC0 ASSETS GENERATED ===")


if __name__ == "__main__":
    main()
