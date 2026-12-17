#!/usr/bin/env python3
"""
tools/audit/fetch_osm_overlays.py
Queries read-only OpenStreetMap APIs:
  1. Official OSM API v0.6 (/api/0.6/map?bbox=...) for authoritative nodes/ways/tags
     across P0/P1/P2 Santo Domingo sectors & Río Ozama/Isabela/Haina waterfronts.
  2. Nominatim (/search) for landmark/street cross-verification.
  3. Overpass (overpass.kumi.systems) probe with clean fallback when upstream DB is offline.
Caches verified ODbL 1.0 results into tools/audit/verified_osm_overlays.json.
"""

from __future__ import annotations

import json
import time
import urllib.error
import urllib.parse
import urllib.request
from datetime import datetime, timezone
from pathlib import Path

OUT_PATH = Path(__file__).resolve().parent / "verified_osm_overlays.json"
OSM_MAP_URL = "https://api.openstreetmap.org/api/0.6/map"
OVERPASS_URL = "https://overpass.kumi.systems/api/interpreter"
NOMINATIM_URL = "https://nominatim.openstreetmap.org/search"
USER_AGENT = "RepDomWorld-Audit/1.0 (SantoDomingo-3D-GIS-Audit; read-only ODbL verification)"

# Focused Santo Domingo P0/P1/P2 & waterfront bounding boxes: (min_lon, min_lat, max_lon, max_lat)
OSM_MAP_BBOXES = [
    ("zona_colonial_and_don_diego", (-69.891, 18.468, -69.878, 18.481)),
    ("ozama_east_sans_souci_villa_duarte", (-69.882, 18.463, -69.865, 18.482)),
    ("ozama_bridges_north", (-69.886, 18.482, -69.872, 18.514)),
    ("ciudad_nueva_malecon_gazcue", (-69.904, 18.461, -69.891, 18.477)),
    ("gazcue_plaza_cultura", (-69.915, 18.460, -69.904, 18.476)),
    ("piantini_bluemall_acropolis", (-69.944, 18.468, -69.931, 18.484)),
    ("naco_quisqueya", (-69.932, 18.470, -69.920, 18.490)),
    ("bella_vista_mirador_sur", (-69.962, 18.440, -69.938, 18.460)),
    ("ensanche_ozama_alma_rosa", (-69.876, 18.482, -69.852, 18.500)),
    ("los_mina_san_vicente", (-69.875, 18.502, -69.855, 18.518)),
    ("villa_juana_villa_consuelo", (-69.914, 18.482, -69.894, 18.494)),
    ("arroyo_hondo_jardin_botanico", (-69.965, 18.490, -69.935, 18.510)),
    ("herrera_isabel_aguiar", (-69.985, 18.460, -69.963, 18.480)),
    ("rio_isabela_corridor", (-69.932, 18.505, -69.910, 18.536)),
    ("rio_haina_port_west", (-70.052, 18.462, -70.000, 18.478)),
]

NOMINATIM_LOOKUPS = [
    "Palacio Consistorial, Ciudad Colonial, Santo Domingo",
    "Catedral Primada de America, Santo Domingo",
    "Alcazar de Colon, Santo Domingo",
    "Puerta de San Diego, Santo Domingo",
    "Terminal Don Diego, Santo Domingo",
    "Puerto Sans Souci, Santo Domingo",
    "Parque Colon, Santo Domingo",
    "Calle Arzobispo Merino, Santo Domingo",
    "Calle El Conde, Santo Domingo",
    "Plaza de la Cultura, Santo Domingo",
    "Parque Mirador Sur, Santo Domingo",
]


def http_get_json(url: str, timeout: int = 30, retries: int = 3) -> tuple[dict | list | None, str]:
    last_err = ""
    for attempt in range(1, retries + 1):
        req = urllib.request.Request(
            url,
            headers={"User-Agent": USER_AGENT, "Accept": "application/json"},
            method="GET",
        )
        try:
            with urllib.request.urlopen(req, timeout=timeout) as resp:
                raw = resp.read().decode("utf-8", errors="replace")
                return json.loads(raw), "ok"
        except (urllib.error.HTTPError, urllib.error.URLError, TimeoutError, json.JSONDecodeError) as e:
            last_err = f"attempt {attempt}: {e}"
            if attempt < retries:
                time.sleep(2.0 * attempt)
    return None, last_err


def probe_overpass() -> dict:
    q = "[out:json][timeout:10];node(18.472,-69.886,18.474,-69.882)[name];out;"
    data = urllib.parse.urlencode({"data": q}).encode("utf-8")
    req = urllib.request.Request(
        OVERPASS_URL,
        data=data,
        headers={
            "User-Agent": USER_AGENT,
            "Accept": "application/json",
            "Content-Type": "application/x-www-form-urlencoded; charset=UTF-8",
        },
        method="POST",
    )
    try:
        with urllib.request.urlopen(req, timeout=15) as resp:
            raw = resp.read().decode("utf-8", errors="replace")
            if raw.lstrip().startswith("{"):
                return {"status": "verified", "endpoint": OVERPASS_URL}
            return {"status": "blocked", "endpoint": OVERPASS_URL, "reason": "Upstream Overpass returned XML/error instead of JSON"}
    except Exception as e:
        return {"status": "blocked", "endpoint": OVERPASS_URL, "reason": str(e)}


def extract_sector_features(elements: list[dict]) -> dict:
    nodes: dict[int, tuple[float, float]] = {}
    for el in elements:
        if el.get("type") == "node" and "lat" in el and "lon" in el:
            nodes[el["id"]] = (el["lat"], el["lon"])

    roads = []
    buildings = []
    water_features = []
    waterfront_features = []
    parks = []
    pois = []

    for el in elements:
        tags = el.get("tags") or {}
        if not tags:
            continue
        etype = el.get("type")
        eid = el.get("id")

        if etype == "node":
            lat, lon = el.get("lat"), el.get("lon")
        elif etype == "way":
            nds = el.get("nodes") or []
            coords = [nodes[nid] for nid in nds if nid in nodes]
            if not coords:
                continue
            lat = sum(c[0] for c in coords) / len(coords)
            lon = sum(c[1] for c in coords) / len(coords)
        else:
            continue

        # Classify roads
        if "highway" in tags and etype == "way":
            hw = tags["highway"]
            if hw in (
                "motorway", "trunk", "primary", "secondary", "tertiary",
                "residential", "pedestrian", "living_street", "unclassified", "service",
            ):
                if any(k in tags for k in ("name", "width", "surface", "lanes", "bridge", "oneway")):
                    roads.append(
                        {
                            "osm_id": eid,
                            "highway": hw,
                            "name": tags.get("name", ""),
                            "alt_name": tags.get("alt_name", ""),
                            "width": tags.get("width", ""),
                            "lanes": tags.get("lanes", ""),
                            "surface": tags.get("surface", ""),
                            "oneway": tags.get("oneway", ""),
                            "bridge": tags.get("bridge", ""),
                            "lat": round(lat, 6),
                            "lon": round(lon, 6),
                        }
                    )

        # Classify buildings with name or explicit height/levels
        if "building" in tags and (
            "name" in tags or "building:levels" in tags or "height" in tags or "historic" in tags
        ):
            buildings.append(
                {
                    "osm_type": etype,
                    "osm_id": eid,
                    "name": tags.get("name", ""),
                    "building": tags.get("building", ""),
                    "levels": tags.get("building:levels", ""),
                    "height": tags.get("height", ""),
                    "historic": tags.get("historic", ""),
                    "amenity": tags.get("amenity", ""),
                    "shop": tags.get("shop", ""),
                    "tourism": tags.get("tourism", ""),
                    "addr_street": tags.get("addr:street", ""),
                    "addr_housenumber": tags.get("addr:housenumber", ""),
                    "lat": round(lat, 6),
                    "lon": round(lon, 6),
                }
            )

        # Classify water / riverbank
        if (
            tags.get("natural") == "water"
            or tags.get("waterway") in ("river", "riverbank", "dock", "canal")
            or tags.get("landuse") in ("basin", "reservoir")
        ):
            water_features.append(
                {
                    "osm_type": etype,
                    "osm_id": eid,
                    "name": tags.get("name", ""),
                    "natural": tags.get("natural", ""),
                    "waterway": tags.get("waterway", ""),
                    "water": tags.get("water", ""),
                    "lat": round(lat, 6),
                    "lon": round(lon, 6),
                }
            )

        # Waterfront docks, piers, marinas, ferry terminals
        if (
            tags.get("amenity") == "ferry_terminal"
            or tags.get("man_made") in ("pier", "quay", "lighthouse", "breakwater")
            or tags.get("leisure") == "marina"
            or tags.get("harbour") == "yes"
            or tags.get("waterway") == "dock"
            or tags.get("bridge") == "yes"
        ):
            waterfront_features.append(
                {
                    "osm_type": etype,
                    "osm_id": eid,
                    "name": tags.get("name", ""),
                    "tags": {k: v for k, v in tags.items() if k in ("amenity", "man_made", "leisure", "harbour", "waterway", "bridge", "tourism")},
                    "lat": round(lat, 6),
                    "lon": round(lon, 6),
                }
            )

        # Parks
        if tags.get("leisure") in ("park", "garden") and "name" in tags:
            parks.append(
                {
                    "osm_type": etype,
                    "osm_id": eid,
                    "name": tags["name"],
                    "leisure": tags["leisure"],
                    "lat": round(lat, 6),
                    "lon": round(lon, 6),
                }
            )

        # Named POIs / businesses
        if "name" in tags and any(
            k in tags for k in ("shop", "amenity", "tourism", "office", "historic", "healthcare", "craft")
        ):
            pois.append(
                {
                    "osm_type": etype,
                    "osm_id": eid,
                    "name": tags["name"],
                    "shop": tags.get("shop", ""),
                    "amenity": tags.get("amenity", ""),
                    "tourism": tags.get("tourism", ""),
                    "office": tags.get("office", ""),
                    "historic": tags.get("historic", ""),
                    "healthcare": tags.get("healthcare", ""),
                    "addr_street": tags.get("addr:street", ""),
                    "addr_housenumber": tags.get("addr:housenumber", ""),
                    "lat": round(lat, 6),
                    "lon": round(lon, 6),
                }
            )

    return {
        "total_elements": len(elements),
        "roads": roads,
        "buildings": buildings,
        "water_features": water_features,
        "waterfront_features": waterfront_features,
        "parks": parks,
        "pois": pois,
    }


def main() -> int:
    existing_cache = {}
    if OUT_PATH.exists():
        try:
            existing_cache = json.loads(OUT_PATH.read_text(encoding="utf-8"))
        except Exception:
            existing_cache = {}

    print("[Overpass] Probing overpass.kumi.systems health...")
    overpass_probe = probe_overpass()
    print(f"  -> {overpass_probe}")

    sectors_out = {}
    ok_sectors = 0
    blocked_sectors = 0

    for sector_name, bbox in OSM_MAP_BBOXES:
        bbox_str = f"{bbox[0]},{bbox[1]},{bbox[2]},{bbox[3]}"
        url = f"{OSM_MAP_URL}?bbox={bbox_str}"
        print(f"[OSM 0.6 API] Fetching {sector_name} ({bbox_str})...")
        data, status = http_get_json(url, timeout=35, retries=3)
        if isinstance(data, dict) and "elements" in data:
            extracted = extract_sector_features(data["elements"])
            sectors_out[sector_name] = {
                "status": "verified",
                "source": "api.openstreetmap.org/api/0.6/map",
                "bbox": bbox,
                "fetched_utc": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
                **extracted,
            }
            ok_sectors += 1
            print(
                f"  -> OK ({extracted['total_elements']} elems: "
                f"{len(extracted['roads'])} roads, {len(extracted['buildings'])} bldgs, "
                f"{len(extracted['pois'])} pois, {len(extracted['waterfront_features'])} waterfront)"
            )
        else:
            prev = existing_cache.get("osm_sectors", {}).get(sector_name)
            if prev and prev.get("status") == "verified":
                sectors_out[sector_name] = prev
                ok_sectors += 1
                print(f"  -> Kept cached verified sector ({status})")
            else:
                sectors_out[sector_name] = {
                    "status": "blocked",
                    "source": "api.openstreetmap.org/api/0.6/map",
                    "bbox": bbox,
                    "error": status,
                }
                blocked_sectors += 1
                print(f"  -> BLOCKED ({status})")
        time.sleep(0.8)

    nominatim_out = {}
    nom_ok = 0
    nom_fail = 0
    for term in NOMINATIM_LOOKUPS:
        print(f"[Nominatim] Looking up '{term}'...")
        params = urllib.parse.urlencode(
            {"q": term, "format": "jsonv2", "limit": 3, "countrycodes": "do", "addressdetails": 1}
        )
        res, status = http_get_json(f"{NOMINATIM_URL}?{params}", timeout=15, retries=2)
        if isinstance(res, list):
            nominatim_out[term] = {
                "status": "verified" if res else "empty",
                "results": [
                    {
                        "osm_type": r.get("osm_type"),
                        "osm_id": r.get("osm_id"),
                        "display_name": r.get("display_name"),
                        "lat": float(r["lat"]),
                        "lon": float(r["lon"]),
                        "class": r.get("class"),
                        "type": r.get("type"),
                        "boundingbox": r.get("boundingbox"),
                    }
                    for r in res
                ],
            }
            nom_ok += 1
            print(f"  -> OK ({len(res)} hits)")
        else:
            prev = existing_cache.get("nominatim_lookups", {}).get(term)
            if prev and prev.get("results"):
                nominatim_out[term] = prev
                nom_ok += 1
            else:
                nominatim_out[term] = {"status": "blocked", "error": status, "results": []}
                nom_fail += 1
                print(f"  -> BLOCKED ({status})")
        time.sleep(1.05)

    payload = {
        "schema_version": 2,
        "generated_utc": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "license": "ODbL 1.0 - OpenStreetMap contributors",
        "endpoints": {
            "osm_map_06": OSM_MAP_URL,
            "nominatim": NOMINATIM_URL,
            "overpass": OVERPASS_URL,
        },
        "overpass_probe": overpass_probe,
        "summary": {
            "osm_sectors_succeeded": ok_sectors,
            "osm_sectors_failed": blocked_sectors,
            "nominatim_succeeded": nom_ok,
            "nominatim_failed": nom_fail,
        },
        "osm_sectors": sectors_out,
        "nominatim_lookups": nominatim_out,
    }

    OUT_PATH.write_text(json.dumps(payload, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"\nSaved verified OSM overlays to {OUT_PATH}")
    print(f"OSM sectors: {ok_sectors} ok / {blocked_sectors} failed | Nominatim: {nom_ok} ok / {nom_fail} failed")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
