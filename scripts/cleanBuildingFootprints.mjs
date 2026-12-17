import fs from "fs";
import path from "path";
import polygonClipping from "polygon-clipping";
import { BRIDGE_EXCLUSIONS } from "../src/geo/bridgeExclusions.ts";
import { isPointInZonaColonial, resolveRoadOverride } from "../src/geo/zonaColonialOverrides.ts";
import { HERO_BUILDING_OVERRIDES } from "../src/geo/zonaColonialSpecs.ts";
import { extractCleanRing } from "../src/world/polygonUtils.ts";
import {
  WORLD_DIR,
  isOpenWaterChannel,
  listTileFiles,
  loadJsonIfExists,
  loadStrings,
  readTileFile,
} from "./lib/worldData.mjs";

const t0 = Date.now();
const strings = loadStrings();
const strFn = (i) => (i > 0 ? strings[i] || "" : "");
const overlays = loadJsonIfExists(path.join(WORLD_DIR, "verified_overlays.json"));
const egm = loadJsonIfExists(path.join(WORLD_DIR, "egm_features.json"));
const verifiedRoadOv = overlays?.roadOverrides || null;
const verifiedBridgeSet = new Set((egm?.verifiedBridgeWayIds || []).map(Number));
const existingSuppressed = new Set((overlays?.suppressedBuildingIds || []).map(Number));
const tileFiles = listTileFiles();

function makeSegRectPoly(ax, az, bx, bz, halfWid, capPad = 0.3) {
  const dx = bx - ax, dz = bz - az, len = Math.hypot(dx, dz);
  if (len < 0.05) return null;
  const ux = dx / len, uz = dz / len, lx = -uz, lz = ux;
  const eAx = ax - ux * capPad, eAz = az - uz * capPad;
  const eBx = bx + ux * capPad, eBz = bz + uz * capPad;
  const pts = [
    [+(eAx + lx * halfWid).toFixed(2), +(eAz + lz * halfWid).toFixed(2)],
    [+(eAx - lx * halfWid).toFixed(2), +(eAz - lz * halfWid).toFixed(2)],
    [+(eBx - lx * halfWid).toFixed(2), +(eBz - lz * halfWid).toFixed(2)],
    [+(eBx + lx * halfWid).toFixed(2), +(eBz + lz * halfWid).toFixed(2)],
  ];
  pts.push(pts[0]);
  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
  for (let i = 0; i < 4; i++) {
    const [px, pz] = pts[i];
    if (px < minX) minX = px; if (px > maxX) maxX = px;
    if (pz < minZ) minZ = pz; if (pz > maxZ) maxZ = pz;
  }
  return { poly: [pts], minX, maxX, minZ, maxZ };
}

function ringAreaAbs(ring) {
  let a2 = 0;
  for (let i = 0; i < ring.length - 1; i++) {
    a2 += ring[i][0] * ring[i + 1][1] - ring[i + 1][0] * ring[i][1];
  }
  return Math.abs(a2) * 0.5;
}

const exclByTile = new Map();
const addExcl = (tx, tz, item) => {
  if (!item) return;
  const k = `${tx}_${tz}`;
  let arr = exclByTile.get(k);
  if (!arr) { arr = []; exclByTile.set(k, arr); }
  arr.push(item);
};

// 1. Add Ozama custom bridge OBBs
for (const b of BRIDGE_EXCLUSIONS) {
  const fx = Math.sin(b.yaw), fz = Math.cos(b.yaw);
  const item = makeSegRectPoly(
    b.cx - fx * b.halfLen, b.cz - fz * b.halfLen,
    b.cx + fx * b.halfLen, b.cz + fz * b.halfLen,
    b.halfWid + 1.5, 1.5
  );
  if (!item) continue;
  const tx0 = Math.floor(item.minX / 400), tx1 = Math.floor(item.maxX / 400);
  const tz0 = Math.floor(item.minZ / 400), tz1 = Math.floor(item.maxZ / 400);
  for (let tx = tx0; tx <= tx1; tx++) for (let tz = tz0; tz <= tz1; tz++) addExcl(tx, tz, item);
}

// 2. Add curved overpass corridors (+1.5m lateral clearance)
for (const o of egm?.overpasses || []) {
  const pts = Array.isArray(o.pts) && o.pts.length >= 2 ? o.pts : [[o.ax, o.az], [o.bx, o.bz]];
  const hw = (Number(o.halfWid) || 7.4) + 1.5;
  for (let i = 0; i + 1 < pts.length; i++) {
    const item = makeSegRectPoly(pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1], hw, 1.2);
    if (!item) continue;
    const tx0 = Math.floor(item.minX / 400), tx1 = Math.floor(item.maxX / 400);
    const tz0 = Math.floor(item.minZ / 400), tz1 = Math.floor(item.maxZ / 400);
    for (let tx = tx0; tx <= tx1; tx++) for (let tz = tz0; tz <= tz1; tz++) addExcl(tx, tz, item);
  }
}

// 3. Index ground roads across tiles (+0.55m curb margin)
const tilesCache = [];
for (const file of tileFiles) {
  const tile = readTileFile(file);
  tilesCache.push(tile);
  const ox = tile.tx * tile.ts, oz = tile.tz * tile.ts;
  for (let ri = 0; ri < tile.roads.length; ri++) {
    const rd = tile.roads[ri];
    if (rd.cls > 5 || verifiedBridgeSet.has(Number(rd.id))) continue;
    const n = rd.pts.length >> 1;
    if (n < 2) continue;
    const roadName = rd.nameIdx ? strFn(rd.nameIdx) : "";
    const midIdx = (n >> 1) * 2;
    const isBridgeOrArterial =
      rd.cls <= 1 || /puente|avenida|\bav\.|autopista|elevado|t[uú]nel|tunel|malec[oó]n|malecon|caama[nñ]o|puerto/i.test(roadName);
    const isZc = !isBridgeOrArterial && isPointInZonaColonial(rd.pts[midIdx] + ox, rd.pts[midIdx + 1] + oz);
    const ov = resolveRoadOverride(rd.id, roadName, rd.cls, rd.width, isZc, verifiedRoadOv, Boolean(rd.flags & 1), rd.lanes || 0);
    const hw = Math.max(1.6, ov.width) * 0.5 + 0.55;
    for (let i = 0; i + 1 < n; i++) {
      const ax = rd.pts[i * 2] + ox, az = rd.pts[i * 2 + 1] + oz;
      const bx = rd.pts[(i + 1) * 2] + ox, bz = rd.pts[(i + 1) * 2 + 1] + oz;
      if (isOpenWaterChannel((ax + bx) * 0.5, (az + bz) * 0.5, 0.0)) continue;
      const item = makeSegRectPoly(ax, az, bx, bz, hw, hw * 0.55);
      if (item) addExcl(tile.tx, tile.tz, item);
    }
  }
}

const suppressedIds = [];
const clippedByTile = {};
let clippedCount = 0;
let checkedCount = 0;
let clipErrs = 0;

for (const tile of tilesCache) {
  if (!tile.bldgs.length) continue;
  const ox = tile.tx * tile.ts, oz = tile.tz * tile.ts;
  const tileKey = `${tile.tx}_${tile.tz}`;
  const localExcls = [];
  for (let dx = -1; dx <= 1; dx++) {
    for (let dz = -1; dz <= 1; dz++) {
      const arr = exclByTile.get(`${tile.tx + dx}_${tile.tz + dz}`);
      if (arr) for (const it of arr) localExcls.push(it);
    }
  }
  if (!localExcls.length) continue;

  for (let bi = 0; bi < tile.bldgs.length; bi++) {
    const b = tile.bldgs[bi];
    const bid = Number(b.id);
    if (HERO_BUILDING_OVERRIDES.has(bid) || existingSuppressed.has(bid)) continue;
    const ring = extractCleanRing(b.pts, ox, oz);
    if (!ring) continue;
    checkedCount++;

    const hits = [];
    for (let i = 0; i < localExcls.length; i++) {
      const ex = localExcls[i];
      if (ex.maxX < ring.x0 || ex.minX > ring.x1 || ex.maxZ < ring.z0 || ex.minZ > ring.z1) continue;
      hits.push(ex.poly);
    }
    if (!hits.length) continue;

    const bPoly = [];
    for (let i = 0; i < ring.n; i++) bPoly.push([ring.pts[i * 2], ring.pts[i * 2 + 1]]);
    bPoly.push(bPoly[0]);

    let diff;
    try {
      diff = polygonClipping.difference([[bPoly]], hits);
    } catch {
      clipErrs++;
      continue;
    }

    let bestRing = null;
    let bestArea = 0;
    for (const poly of diff) {
      if (!poly.length || poly[0].length < 4) continue;
      const a = ringAreaAbs(poly[0]);
      if (a > bestArea) { bestArea = a; bestRing = poly[0]; }
    }

    if (!bestRing || bestArea < 14.0 || bestArea < ring.area * 0.25) {
      suppressedIds.push(bid);
      continue;
    }

    if (bestArea < ring.area * 0.992) {
      const flat = [];
      for (let i = 0; i < bestRing.length - 1; i++) {
        flat.push(+bestRing[i][0].toFixed(2), +bestRing[i][1].toFixed(2));
      }
      if (flat.length >= 6) {
        if (!clippedByTile[tileKey]) clippedByTile[tileKey] = {};
        clippedByTile[tileKey][String(bid)] = flat;
        clippedCount++;
      }
    }
  }
}

const outPath = path.join(WORLD_DIR, "cleaned_buildings.json");
const payload = { version: 1, suppressedIds, clippedByTile };
fs.writeFileSync(outPath, JSON.stringify(payload));
const sizeMb = (fs.statSync(outPath).size / (1024 * 1024)).toFixed(2);
console.log(
  `[Step 3] Checked ${checkedCount} buildings -> suppressed ${suppressedIds.length}, clipped ${clippedCount}, errs ${clipErrs} ` +
  `into ${outPath} (${sizeMb} MB) in ${((Date.now() - t0) / 1000).toFixed(1)} s`
);
