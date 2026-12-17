"""
verify_audit.py — Automated Milestone M7 Audit, Dataset, GLB & License Verification.

Checks (strictly read-only on docs/NEIGHBORHOOD_AUDIT.md, world/, src/, LICENSES.md):
1. Parses docs/NEIGHBORHOOD_AUDIT.md:
   - Verifies all 16 expected neighborhoods are present in the coverage table.
   - Verifies sum of audited tiles across the 16 neighborhoods === 2931.
   - Verifies every issue log row (AUD-xxx) has valid world (x, z) and WGS84 (lat, lon)
     coordinates within Santo Domingo bounds, valid severity, screenshot path, and closed
     status enum (completed | incomplete | estimated | blocked).
2. Verifies world/santo_domingo/manifest.json:
   - existingTiles is a list of 2931 unique "tx_tz" keys matching existing .bin files.
   - verified_overlays.json parses cleanly as JSON.
3. Runs python tools/blender_assets/validate_glbs.py and verifies exit 0
   across all 66 GLB files.
4. Verifies zero references to Soldier.glb in src/ and index.html.
5. Verifies LICENSES.md documents all required asset, data, and library licenses.
"""
import json
import os
import re
import subprocess
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
AUDIT_MD = os.path.join(ROOT, "docs", "NEIGHBORHOOD_AUDIT.md")
MANIFEST_JSON = os.path.join(ROOT, "world", "santo_domingo", "manifest.json")
OVERLAYS_JSON = os.path.join(ROOT, "world", "santo_domingo", "verified_overlays.json")
LICENSES_MD = os.path.join(ROOT, "LICENSES.md")
VALIDATE_GLBS = os.path.join(ROOT, "tools", "blender_assets", "validate_glbs.py")
PYTHON_EXE = sys.executable or "python"

EXPECTED_NEIGHBORHOODS = {
    "zona_colonial",
    "ciudad_nueva",
    "san_carlos",
    "gazcue",
    "piantini",
    "naco",
    "evaristo_morales",
    "bella_vista",
    "mirador_sur",
    "villa_juana",
    "villa_consuelo",
    "ensanche_ozama",
    "alma_rosa",
    "los_mina",
    "arroyo_hondo",
    "herrera",
}

VALID_STATUSES = {"completed", "incomplete", "estimated", "blocked"}
VALID_SEVERITIES = {"critical", "high", "medium", "low"}


def check_neighborhood_audit():
    if not os.path.isfile(AUDIT_MD):
        raise AssertionError(f"Missing {AUDIT_MD}")
    with open(AUDIT_MD, "r", encoding="utf-8") as f:
        lines = f.read().splitlines()

    nb_counts = {}
    issues = []

    nb_row_re = re.compile(
        r"^\|\s*P[0-2]\s*\|\s*`([a-z_]+)`\s*\|\s*([^|]+)\|\s*([\d,]+)\s*\|"
    )
    issue_row_re = re.compile(r"^\|\s*(AUD-\d+)\s*\|(.+)\|$")
    coord_re = re.compile(r"\(\s*(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)\s*\)")

    for line in lines:
        m_nb = nb_row_re.match(line)
        if m_nb:
            nb_id = m_nb.group(1)
            tiles = int(m_nb.group(3).replace(",", ""))
            nb_counts[nb_id] = tiles
            continue

        m_iss = issue_row_re.match(line)
        if m_iss:
            parts = [p.strip() for p in line.strip("|").split("|")]
            if len(parts) < 10:
                raise AssertionError(f"Malformed issue row ({len(parts)} cols): {line}")
            iss_id, nb_col, tile_col, world_col, latlon_col, feat_col, cat_sev_col, shot_col, status_col, notes_col = parts[:10]

            nb_clean = nb_col.strip("` ")
            if nb_clean not in EXPECTED_NEIGHBORHOODS:
                raise AssertionError(f"{iss_id}: unknown neighborhood '{nb_clean}'")

            if not re.match(r"^`?tile_-?\d+_-?\d+\.bin`?$", tile_col):
                raise AssertionError(f"{iss_id}: invalid tile format '{tile_col}'")

            m_w = coord_re.search(world_col)
            if not m_w:
                raise AssertionError(f"{iss_id}: missing/invalid world (x, z) '{world_col}'")
            wx, wz = float(m_w.group(1)), float(m_w.group(2))
            if not (-25000 <= wx <= 25000 and -25000 <= wz <= 25000):
                raise AssertionError(f"{iss_id}: out-of-bounds world coords ({wx}, {wz})")

            m_ll = coord_re.search(latlon_col)
            if not m_ll:
                raise AssertionError(f"{iss_id}: missing/invalid lat/lon '{latlon_col}'")
            lat, lon = float(m_ll.group(1)), float(m_ll.group(2))
            if not (18.35 <= lat <= 18.65 and -70.10 <= lon <= -69.70):
                raise AssertionError(f"{iss_id}: out-of-bounds WGS84 ({lat}, {lon})")

            sev_found = None
            for s in VALID_SEVERITIES:
                if s in cat_sev_col.lower():
                    sev_found = s
                    break
            if not sev_found:
                raise AssertionError(f"{iss_id}: invalid severity in '{cat_sev_col}'")

            status_clean = status_col.strip("` ").lower()
            if status_clean not in VALID_STATUSES:
                raise AssertionError(
                    f"{iss_id}: status '{status_clean}' not in {sorted(VALID_STATUSES)}"
                )

            if "docs/AUDIT_SCREENSHOTS/" not in shot_col:
                raise AssertionError(f"{iss_id}: missing screenshot ref '{shot_col}'")

            issues.append({
                "id": iss_id,
                "neighborhood": nb_clean,
                "severity": sev_found,
                "status": status_clean,
            })

    missing_nb = EXPECTED_NEIGHBORHOODS - set(nb_counts.keys())
    extra_nb = set(nb_counts.keys()) - EXPECTED_NEIGHBORHOODS
    if missing_nb:
        raise AssertionError(f"Missing neighborhoods in audit table: {sorted(missing_nb)}")
    if extra_nb:
        raise AssertionError(f"Unexpected neighborhoods in audit table: {sorted(extra_nb)}")

    total_tiles = sum(nb_counts.values())
    if total_tiles != 2931:
        raise AssertionError(f"Audited tile sum={total_tiles}, expected 2931")

    if len(issues) < 16:
        raise AssertionError(f"Too few structured issue log rows: {len(issues)}")

    status_summary = {s: 0 for s in VALID_STATUSES}
    for it in issues:
        status_summary[it["status"]] += 1

    print(
        f"[OK] NEIGHBORHOOD_AUDIT.md: 16 neighborhoods, {total_tiles} tiles, "
        f"{len(issues)} issues {status_summary}"
    )
    return {"totalTiles": total_tiles, "neighborhoods": len(nb_counts), "issues": len(issues), "statusCounts": status_summary}


def check_manifest_and_overlays():
    with open(MANIFEST_JSON, "r", encoding="utf-8") as f:
        manifest = json.load(f)

    existing = manifest.get("existingTiles")
    if not isinstance(existing, list):
        raise AssertionError("manifest.json missing existingTiles list")
    if len(existing) != 2931:
        raise AssertionError(f"manifest.json existingTiles length={len(existing)}, expected 2931")
    if len(set(existing)) != 2931:
        raise AssertionError("manifest.json existingTiles contains duplicates")

    tiles_dir = os.path.join(ROOT, "world", "santo_domingo")
    missing_files = [
        k for k in existing if not os.path.isfile(os.path.join(tiles_dir, f"tile_{k}.bin"))
    ]
    if missing_files:
        raise AssertionError(f"manifest.json lists missing .bin files: {missing_files[:5]}")

    if not os.path.isfile(OVERLAYS_JSON):
        raise AssertionError("Missing world/santo_domingo/verified_overlays.json")
    with open(OVERLAYS_JSON, "r", encoding="utf-8") as f:
        overlays = json.load(f)
    if not isinstance(overlays, dict) or not overlays:
        raise AssertionError("verified_overlays.json is empty or invalid")

    print(
        f"[OK] manifest.json existingTiles={len(existing)} (all .bin verified), "
        f"verified_overlays.json keys={list(overlays.keys())}"
    )
    return {"existingTiles": len(existing), "overlayKeys": list(overlays.keys())}


def check_glbs():
    proc = subprocess.run(
        [PYTHON_EXE, VALIDATE_GLBS],
        cwd=ROOT,
        capture_output=True,
        text=True,
        check=False,
    )
    if proc.returncode != 0:
        raise AssertionError(
            f"validate_glbs.py exited {proc.returncode}:\n{proc.stdout}\n{proc.stderr}"
        )
    m = re.search(r"ALL\s+(\d+)\s+GLB FILES PASSED VALIDATION!", proc.stdout)
    count = int(m.group(1)) if m else 0
    if count != 66:
        raise AssertionError(f"Expected 66 validated GLBs, saw {count}\n{proc.stdout}")
    print(f"[OK] validate_glbs.py: {count}/66 GLBs passed")
    return {"glbCount": count}


def check_no_soldier_and_licenses():
    src_dir = os.path.join(ROOT, "src")
    targets = [os.path.join(ROOT, "index.html")]
    for dirpath, _, filenames in os.walk(src_dir):
        for fn in filenames:
            if fn.endswith(".js"):
                targets.append(os.path.join(dirpath, fn))

    hits = []
    for path in targets:
        with open(path, "r", encoding="utf-8", errors="ignore") as f:
            txt = f.read()
        if "Soldier.glb" in txt:
            hits.append(os.path.relpath(path, ROOT))
    if hits:
        raise AssertionError(f"Soldier.glb still referenced in runtime files: {hits}")

    if not os.path.isfile(LICENSES_MD):
        raise AssertionError("Missing LICENSES.md")
    with open(LICENSES_MD, "r", encoding="utf-8") as f:
        lic = f.read()

    required_terms = [
        "ODbL 1.0",
        "MIT",
        "CC0 1.0",
        "three.module.js",
        "GLTFLoader.js",
        "BufferGeometryUtils.js",
        "Soldier.glb",
        "cargo_ship",
        "palacio_consistorial",
        "cafe_conde_penalba",
        "ped_worker",
    ]
    missing_terms = [t for t in required_terms if t not in lic]
    if missing_terms:
        raise AssertionError(f"LICENSES.md missing required entries: {missing_terms}")

    print("[OK] Zero Soldier.glb runtime references; LICENSES.md verified")
    return {"soldierRefs": 0, "licensesVerified": True}


def main():
    summary = {
        "audit": check_neighborhood_audit(),
        "manifest": check_manifest_and_overlays(),
        "glbs": check_glbs(),
        "licensing": check_no_soldier_and_licenses(),
    }
    print("\nVERIFY_AUDIT PASS:", json.dumps(summary))


if __name__ == "__main__":
    main()
