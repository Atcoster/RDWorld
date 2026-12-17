import * as THREE from "three";
import { getNeighborhoodAt } from "../geo/index.ts";
import { getStyleFacadeMaterials } from "../textures/index.ts";
import { getLandSurfaceY, isWaterSurfaceAt } from "../terrain/index.ts";
import {
  SUPPRESSED_BUILDING_IDS,
  HERO_BUILDING_OVERRIDES,
  isPointInZonaColonial,
} from "../geo/index.ts";
import type { ParsedTile, TileRoad } from "./tileBinaryParser.ts";
import { extractCleanRing, isInsideLandmarkExclusion } from "./polygonUtils.ts";
import { isBuildingBlockedByMajorRoad } from "./roadClearance.ts";
import { resolveBuildingStyleAndHeight } from "./buildingHeightStyle.ts";
import {
  emitBuildingBalconiesAndFlags,
  extrudeBuildingWallsAndTrim,
} from "./buildingExtrude.ts";
import { emitBuildingRoofAndProps } from "./buildingRoofProps.ts";
import {
  collectCandidateBusinesses,
  emitStorefrontSignAndAwning,
  finalizeBuildingGroups,
  type FacadeBatch,
  type SignEntry,
} from "./buildingStorefronts.ts";
import {
  hash01,
  PARQUE_COLON_LM,
  type GeomBuf,
  type ParsedPoiItem,
  type Ring2D,
  type RoofProps,
  type StrLookupFn,
} from "./worldTypes.ts";

export interface BuildBuildingsResult {
  baseGroup: THREE.Group;
  detailGroup: THREE.Group;
  microGroup: THREE.Group;
  footprints: Ring2D[];
  roofProps: RoofProps;
}

export function buildBuildings(
  tile: ParsedTile,
  ox: number,
  oz: number,
  strFn: StrLookupFn,
  overlays: any = null,
  suppressedIds: Set<number> = SUPPRESSED_BUILDING_IDS,
  pois: ParsedPoiItem[] = [],
  tileRoads: readonly TileRoad[] = tile.roads
): BuildBuildingsResult {
  const facadeBatches = new Map<string, FacadeBatch>();
  const roofBuf: GeomBuf = { pos: [], col: [], uv: [] };
  const trimBuf: GeomBuf = { pos: [], col: [], uv: [] };
  const shopBuf: GeomBuf = { pos: [], col: [], uv: [] };
  const colonialGroundBuf: GeomBuf = { pos: [], col: [], uv: [] };
  const flagBuf: GeomBuf = { pos: [], col: null, uv: [] };
  const railBuf: GeomBuf = { pos: [], col: null, uv: null };
  const awningBuf: GeomBuf = { pos: [], col: [], uv: [] };
  const signEntries: SignEntry[] = [];
  const signBuf: GeomBuf = { pos: [], col: null, uv: [] };

  const tileKeyOverlay = `${tile.tx}_${tile.tz}`;
  const heightOverrides = overlays?.buildingHeightOverrides || null;
  const verifiedRoadOv = overlays?.roadOverrides || null;
  const cleanedTileBldgs = overlays?.cleanedByTile?.[tileKeyOverlay] || null;
  const verifiedBizList = overlays?.verifiedBusinessesByTile?.[tileKeyOverlay] || [];
  const candidateBiz = collectCandidateBusinesses(verifiedBizList, pois);

  const footprints: Ring2D[] = [];
  const roofProps: RoofProps = { tinacos: [], acs: [], bulkheads: [], antennas: [] };
  const awningCountRef = { count: 0 };

  const getFacadeBatch = (style: string, variant: number): FacadeBatch => {
    const key = style + ":" + variant;
    let b = facadeBatches.get(key);
    if (!b) {
      b = { style, variant, pos: [], col: [], uv: [] };
      facadeBatches.set(key, b);
    }
    return b;
  };

  for (let bi = 0; bi < tile.bldgs.length; bi++) {
    const b = tile.bldgs[bi];
    if (suppressedIds && suppressedIds.has(b.id)) continue;
    const clippedPts = cleanedTileBldgs?.[String(b.id)];
    const ring = clippedPts ? extractCleanRing(clippedPts, 0, 0) : extractCleanRing(b.pts, ox, oz);
    if (!ring || isWaterSurfaceAt(ring.cx, ring.cz, -0.5)) continue;
    if (HERO_BUILDING_OVERRIDES.has(b.id)) {
      ring.nonSolid = true;
      ring.isHero = true;
      footprints.push(ring);
      continue;
    }
    if (isInsideLandmarkExclusion(ring.cx, ring.cz)) continue;
    if (!clippedPts && isBuildingBlockedByMajorRoad(ring, tileRoads, ox, oz, strFn, verifiedRoadOv)) continue;

    const nb = getNeighborhoodAt(ring.cx, ring.cz);
    const isZonaColonial = isPointInZonaColonial(ring.cx, ring.cz);
    const bType = strFn(b.typeIdx);
    const bName = b.nameIdx ? strFn(b.nameIdx) : "";
    if (/roof|canopy|carport|bridge/i.test(bType)) ring.nonSolid = true;

    const hOv = heightOverrides ? heightOverrides[String(b.id)] : null;
    const { style, h } = resolveBuildingStyleAndHeight(b, ring, nb, bType, hOv);
    const baseY = getLandSurfaceY(ring.cx, ring.cz);
    const { pts, n } = ring;
    let minCornerY = baseY, maxCornerY = baseY;
    for (let i = 0; i < n; i++) {
      const cy = getLandSurfaceY(pts[i * 2], pts[i * 2 + 1]);
      if (cy < minCornerY) minCornerY = cy;
      if (cy > maxCornerY) maxCornerY = cy;
    }
    const gradeY = maxCornerY - minCornerY > 0.45 ? maxCornerY + 0.12 : baseY;
    const wallBot = minCornerY - 3.5;
    const wallTop = gradeY + h;

    const styleMats = getStyleFacadeMaterials(style);
    const variant = Math.floor(hash01(b.id + 13) * styleMats.length) % styleMats.length;
    const batch = getFacadeBatch(style, variant);

    const shade = 0.86 + 0.22 * hash01(b.id + 7919);
    const tr = Math.min(1, shade * (0.98 + 0.04 * hash01(b.id + 101)));
    const tg = Math.min(1, shade * (0.98 + 0.03 * hash01(b.id + 202)));
    const tb = Math.min(1, shade * (0.96 + 0.05 * hash01(b.id + 303)));
    const trimShade = style === "colonial" ? 0.94 : style === "modern" ? 0.96 : 0.86;
    const wantsColonialArcade = isZonaColonial && !ring.nonSolid && h >= 3.55 && ring.area >= 26;
    const wantsShopfront =
      !isZonaColonial && !ring.nonSolid &&
      (style === "urban_dr" || style === "commercial") &&
      h >= 3.5 && ring.area >= 26 &&
      (style === "commercial" || hash01(b.id + 503) < 0.72);
    const nearParqueColon =
      isZonaColonial && Math.hypot(ring.cx - PARQUE_COLON_LM.x, ring.cz - PARQUE_COLON_LM.z) < 95;
    const wantsBalconies =
      (style === "colonial" || style === "gazcue" || style === "urban_dr" || bType === "apartments") &&
      h >= 6.5 && ring.area >= 45 &&
      hash01(b.id + 409) < (nearParqueColon ? 0.78 : 0.58);

    const extParams = {
      bId: b.id, ring, style, h, baseY, gradeY, wallBot, wallTop, tr, tg, tb,
      trimR: trimShade * 1.01, trimG: trimShade * 0.99, trimB: trimShade * 0.94,
      shopR: Math.min(1, 0.93 + 0.07 * hash01(b.id + 601)),
      shopG: Math.min(1, 0.93 + 0.07 * hash01(b.id + 607)),
      shopB: Math.min(1, 0.92 + 0.08 * hash01(b.id + 613)),
      hasParapet: ring.area >= 26 && h >= 4.2,
      parapetH: style === "modern" ? 0.95 : 0.62,
      parapetThick: 0.26,
      hasPlinth: h >= 6.0 && ring.area >= 32,
      hasCornice: h >= 9.0 && ring.area >= 40,
      wantsColonialArcade, wantsShopfront, isZonaColonial, nearParqueColon,
    };

    const { longestEdgeLen, longestEdgeIdx } = extrudeBuildingWallsAndTrim(
      extParams, batch, colonialGroundBuf, shopBuf, trimBuf
    );
    if (wantsBalconies) {
      emitBuildingBalconiesAndFlags(extParams, longestEdgeIdx, longestEdgeLen, trimBuf, railBuf, flagBuf);
    }
    if (!ring.nonSolid && longestEdgeIdx >= 0 && longestEdgeLen >= 4.2 && h >= 3.4 &&
      (isZonaColonial || wantsShopfront || style === "commercial")) {
      emitStorefrontSignAndAwning(
        b.id, bName, bType, ring, longestEdgeIdx, longestEdgeLen,
        isZonaColonial, wantsShopfront, candidateBiz, signEntries, signBuf, awningBuf, awningCountRef
      );
    }
    emitBuildingRoofAndProps(b.id, ring, style, h, wallTop, roofBuf, roofProps);
    footprints.push(ring);
  }

  const groups = finalizeBuildingGroups(
    facadeBatches, roofBuf, colonialGroundBuf, flagBuf, shopBuf, trimBuf, railBuf, awningBuf, signBuf, signEntries
  );
  return { ...groups, footprints, roofProps };
}
