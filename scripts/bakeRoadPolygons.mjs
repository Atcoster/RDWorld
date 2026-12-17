import fs from "fs";
import path from "path";
import earcut from "earcut";
import polygonClipping from "polygon-clipping";
import { isPointInPolygon } from "../src/geo/waterfrontQueries.ts";
import { isPointInZonaColonial, resolveRoadOverride } from "../src/geo/zonaColonialOverrides.ts";
import { BRIDGE_EXCLUSIONS } from "../src/geo/bridgeExclusions.ts";
import { extractCleanRing } from "../src/world/polygonUtils.ts";
import { clampHalfWidthAgainstBuildings, isSegmentInsideBuilding } from "../src/world/roadClearance.ts";
import {
  WORLD_DIR,
  isOpenWaterChannel,
  listTileFiles,
  loadJsonIfExists,
  loadStrings,
  readTileFile,
} from "./lib/worldData.mjs";

const OUT_DIR = path.join(WORLD_DIR, "road_unions");
fs.mkdirSync(OUT_DIR, { recursive: true });

const t0 = Date.now();
const strings = loadStrings();
const strFn = (i) => (i > 0 ? strings[i] || "" : "");
const overlays = loadJsonIfExists(path.join(WORLD_DIR, "verified_overlays.json"));
const egm = loadJsonIfExists(path.join(WORLD_DIR, "egm_features.json"));
const verifiedBridgeSet = new Set((egm?.verifiedBridgeWayIds || []).map(Number));
const verifiedRoadOv = overlays?.roadOverrides || null;
const suppressedIds = new Set((overlays?.suppressedBuildingIds || []).map(Number));

const tileFiles = listTileFiles();
const tileInfos = new Map();
const tilePolys = new Map();

function isOnBridgeDeckArea(x, z) {
  for (let i = 0; i < BRIDGE_EXCLUSIONS.length; i++) {
    const b = BRIDGE_EXCLUSIONS[i];
    if (x < b.minX || x > b.maxX || z < b.minZ || z > b.maxZ) continue;
    const dx = x - b.cx, dz = z - b.cz;
    const fx = Math.sin(b.yaw), fz = Math.cos(b.yaw);
    const rx = Math.cos(b.yaw), rz = -Math.sin(b.yaw);
    if (Math.abs(dx * fx + dz * fz) <= b.halfLen - 4 && Math.abs(dx * rx + dz * rz) <= b.halfWid) return true;
  }
  return false;
}

// Clean octagon-capped capsule polygon around segment (ax,az)->(bx,bz)
function makeSegmentCapsule(ax, az, bx, bz, wLA, wRA, wLB, wRB) {
  const dx = bx - ax, dz = bz - az;
  const len = Math.hypot(dx, dz);
  if (len < 0.05) return null;
  const ux = dx / len, uz = dz / len;
  const lx = -uz, lz = ux;
  const capA = Math.min(wLA, wRA) * 0.88;
  const capB = Math.min(wLB, wRB) * 0.88;
  const pts = [
    [+(ax + lx * wLA).toFixed(3), +(az + lz * wLA).toFixed(3)],
    [+(ax - ux * capA + lx * (wLA * 0.52)).toFixed(3), +(az - uz * capA + lz * (wLA * 0.52)).toFixed(3)],
    [+(ax - ux * capA - lx * (wRA * 0.52)).toFixed(3), +(az - uz * capA - lz * (wRA * 0.52)).toFixed(3)],
    [+(ax - lx * wRA).toFixed(3), +(az - lz * wRA).toFixed(3)],
    [+(bx - lx * wRB).toFixed(3), +(bz - lz * wRB).toFixed(3)],
    [+(bx + ux * capB - lx * (wRB * 0.52)).toFixed(3), +(bz + uz * capB - lz * (wRB * 0.52)).toFixed(3)],
    [+(bx + ux * capB + lx * (wLB * 0.52)).toFixed(3), +(bz + uz * capB + lz * (wLB * 0.52)).toFixed(3)],
    [+(bx + lx * wLB).toFixed(3), +(bz + lz * wLB).toFixed(3)],
  ];
  pts.push(pts[0]);
  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
  for (let i = 0; i < pts.length - 1; i++) {
    const [px, pz] = pts[i];
    if (px < minX) minX = px; if (px > maxX) maxX = px;
    if (pz < minZ) minZ = pz; if (pz > maxZ) maxZ = pz;
  }
  return { ring: [pts], minX, maxX, minZ, maxZ };
}

for (const file of tileFiles) {
  const tile = readTileFile(file);
  const ox = tile.tx * tile.ts, oz = tile.tz * tile.ts;
  const key = `${tile.tx}_${tile.tz}`;
  const fps = [];
  for (let i = 0; i < tile.bldgs.length; i++) {
    const b = tile.bldgs[i];
    if (suppressedIds.has(Number(b.id))) continue;
    const ring = extractCleanRing(b.pts, ox, oz);
    if (ring) fps.push(ring);
  }
  tileInfos.set(key, { tile, ox, oz, fps });
}

for (const [key, info] of tileInfos) {
  const { tile, ox, oz } = info;
  const nearbyFps = [];
  for (let dx = -1; dx <= 1; dx++) {
    for (let dz = -1; dz <= 1; dz++) {
      const nb = tileInfos.get(`${tile.tx + dx}_${tile.tz + dz}`);
      if (nb) for (let k = 0; k < nb.fps.length; k++) nearbyFps.push(nb.fps[k]);
    }
  }

  const aspItems = [];
  const cobItems = [];

  for (let ri = 0; ri < tile.roads.length; ri++) {
    const rd = tile.roads[ri];
    if (rd.cls > 5 || verifiedBridgeSet.has(Number(rd.id))) continue;
    const n = rd.pts.length >> 1;
    if (n < 2) continue;

    const roadName = rd.nameIdx ? strFn(rd.nameIdx) : "";
    const midPtIdx = (n >> 1) * 2;
    const isBridgeOrArterial =
      rd.cls <= 1 || /puente|avenida|\bav\.|autopista|elevado|t[uú]nel|tunel|malec[oó]n|malecon|caama[nñ]o|puerto|m[eé]xico|george washington/i.test(roadName);
    const isZcRoad = !isBridgeOrArterial && (isPointInZonaColonial(rd.pts[midPtIdx] + ox, rd.pts[midPtIdx + 1] + oz) || isPointInZonaColonial(rd.pts[0] + ox, rd.pts[1] + oz));
    const isOneWay = Boolean(rd.flags & 1);
    const ov = resolveRoadOverride(rd.id, roadName, rd.cls, rd.width, isZcRoad, verifiedRoadOv, isOneWay, rd.lanes || 0);
    const baseW = Math.max(1.6, ov.width) * 0.5;
    const clampFloor = rd.cls <= 2 ? Math.min(2.6, baseW) : Math.min(1.6, baseW);

    const wL = new Float32Array(n).fill(baseW);
    const wR = new Float32Array(n).fill(baseW);
    for (let i = 0; i + 1 < n; i++) {
      const ax = rd.pts[i * 2] + ox, az = rd.pts[i * 2 + 1] + oz;
      const bx = rd.pts[(i + 1) * 2] + ox, bz = rd.pts[(i + 1) * 2 + 1] + oz;
      const len = Math.hypot(bx - ax, bz - az);
      if (len < 0.05 || !nearbyFps.length) continue;
      const c = clampHalfWidthAgainstBuildings(ax, az, bx, bz, (bx - ax) / len, (bz - az) / len, baseW, nearbyFps, clampFloor);
      if (c.wLeft < wL[i]) wL[i] = c.wLeft;
      if (c.wLeft < wL[i + 1]) wL[i + 1] = c.wLeft;
      if (c.wRight < wR[i]) wR[i] = c.wRight;
      if (c.wRight < wR[i + 1]) wR[i + 1] = c.wRight;
    }
    const maxStep = 0.65;
    for (let i = 0; i + 1 < n; i++) {
      if (wL[i + 1] > wL[i] + maxStep) wL[i + 1] = wL[i] + maxStep;
      if (wR[i + 1] > wR[i] + maxStep) wR[i + 1] = wR[i] + maxStep;
    }
    for (let i = n - 2; i >= 0; i--) {
      if (wL[i] > wL[i + 1] + maxStep) wL[i] = wL[i + 1] + maxStep;
      if (wR[i] > wR[i + 1] + maxStep) wR[i] = wR[i + 1] + maxStep;
    }

    for (let i = 0; i + 1 < n; i++) {
      const ax = rd.pts[i * 2] + ox, az = rd.pts[i * 2 + 1] + oz;
      const bx = rd.pts[(i + 1) * 2] + ox, bz = rd.pts[(i + 1) * 2 + 1] + oz;
      if (rd.cls >= 5 && isSegmentInsideBuilding(ax, az, bx, bz, nearbyFps)) continue;
      const mx = (ax + bx) * 0.5, mz = (az + bz) * 0.5;
      if (isOpenWaterChannel(mx, mz, 0.0) || isOnBridgeDeckArea(mx, mz)) continue;

      const cap = makeSegmentCapsule(ax, az, bx, bz, wL[i], wR[i], wL[i + 1], wR[i + 1]);
      if (!cap) continue;

      const isZcSeg = isPointInZonaColonial(mx, mz);
      const isCobble = !isBridgeOrArterial && isZcSeg && (ov.isCobble || (rd.cls >= 2 && rd.cls <= 5 && baseW <= 3.4));
      if (isCobble) cobItems.push(cap);
      else aspItems.push(cap);
    }
  }
  tilePolys.set(key, { aspItems, cobItems });
}

function unionBalanced(rings) {
  if (!rings.length) return [];
  if (rings.length === 1) return [rings[0]];
  let cur = rings.map((r) => [r]);
  while (cur.length > 1) {
    const next = [];
    for (let i = 0; i < cur.length; i += 2) {
      if (i + 1 >= cur.length) {
        next.push(cur[i]);
      } else {
        try {
          next.push(polygonClipping.union(cur[i], cur[i + 1]));
        } catch {
          next.push(cur[i]);
        }
      }
    }
    cur = next;
  }
  return cur[0];
}

// Triangulate MultiPolygon + Rivara longest-edge bisection so triangles conform smoothly to terrain
function triangulateMultiPoly(mp, maxEdge = 12.0, maxDepth = 3) {
  const verts = [];
  const tris = [];
  const edgeMidCache = new Map();

  const getMid = (ia, ib) => {
    const lo = Math.min(ia, ib), hi = Math.max(ia, ib);
    const k = `${lo}_${hi}`;
    const hit = edgeMidCache.get(k);
    if (hit !== undefined) return hit;
    const mx = +(0.5 * (verts[lo * 2] + verts[hi * 2])).toFixed(3);
    const mz = +(0.5 * (verts[lo * 2 + 1] + verts[hi * 2 + 1])).toFixed(3);
    const idx = verts.length >> 1;
    verts.push(mx, mz);
    edgeMidCache.set(k, idx);
    return idx;
  };

  for (let pi = 0; pi < mp.length; pi++) {
    const poly = mp[pi];
    if (!poly.length || poly[0].length < 4) continue;
    const flat = [];
    const holes = [];
    for (let ri = 0; ri < poly.length; ri++) {
      const ring = poly[ri];
      const m = ring.length - 1;
      if (m < 3) continue;
      if (ri > 0) holes.push(flat.length >> 1);
      for (let k = 0; k < m; k++) flat.push(ring[k][0], ring[k][1]);
    }
    const baseIdx = verts.length >> 1;
    for (let i = 0; i < flat.length; i++) verts.push(flat[i]);
    const idx = earcut(flat, holes.length ? holes : undefined, 2);
    const queue = [];
    for (let k = 0; k + 2 < idx.length; k += 3) {
      let ia = baseIdx + idx[k], ib = baseIdx + idx[k + 1], ic = baseIdx + idx[k + 2];
      const px = verts[ia * 2], pz = verts[ia * 2 + 1];
      const qx = verts[ib * 2], qz = verts[ib * 2 + 1];
      const rx = verts[ic * 2], rz = verts[ic * 2 + 1];
      const area2 = (qz - pz) * (rx - px) - (qx - px) * (rz - pz);
      if (Math.abs(area2) < 1e-4) continue;
      if (area2 < 0) { const tmp = ib; ib = ic; ic = tmp; }
      queue.push([ia, ib, ic, 0]);
    }
    const maxEdgeSq = maxEdge * maxEdge;
    while (queue.length) {
      const [a, b, c, depth] = queue.pop();
      const ax = verts[a * 2], az = verts[a * 2 + 1];
      const bx = verts[b * 2], bz = verts[b * 2 + 1];
      const cx = verts[c * 2], cz = verts[c * 2 + 1];
      const dAB = (bx - ax) * (bx - ax) + (bz - az) * (bz - az);
      const dBC = (cx - bx) * (cx - bx) + (cz - bz) * (cz - bz);
      const dCA = (ax - cx) * (ax - cx) + (az - cz) * (az - cz);
      const maxD = Math.max(dAB, dBC, dCA);
      if (maxD > maxEdgeSq && depth < maxDepth) {
        if (maxD === dAB) {
          const m = getMid(a, b);
          queue.push([a, m, c, depth + 1], [m, b, c, depth + 1]);
        } else if (maxD === dBC) {
          const m = getMid(b, c);
          queue.push([a, b, m, depth + 1], [a, m, c, depth + 1]);
        } else {
          const m = getMid(c, a);
          queue.push([a, b, m, depth + 1], [m, b, c, depth + 1]);
        }
      } else {
        tris.push(a, b, c);
      }
    }
  }
  return {
    verts: new Float32Array(verts),
    tris: new Uint32Array(tris),
  };
}

function extractExteriorEdges(mp, ox, oz, ts) {
  const segs = [];
  const eps = 0.08;
  for (let pi = 0; pi < mp.length; pi++) {
    const poly = mp[pi];
    for (let ri = 0; ri < poly.length; ri++) {
      const ring = poly[ri];
      let area2 = 0;
      for (let i = 0; i + 1 < ring.length; i++) {
        area2 += ring[i][0] * ring[i + 1][1] - ring[i + 1][0] * ring[i][1];
      }
      const wantPos = ri === 0;
      const rev = wantPos ? area2 < 0 : area2 > 0;
      const ordered = rev ? [...ring].reverse() : ring;
      for (let i = 0; i + 1 < ordered.length; i++) {
        const ax = ordered[i][0], az = ordered[i][1];
        const bx = ordered[i + 1][0], bz = ordered[i + 1][1];
        if (Math.hypot(bx - ax, bz - az) < 0.9) continue;
        if (
          (Math.abs(ax - ox) < eps && Math.abs(bx - ox) < eps) ||
          (Math.abs(ax - (ox + ts)) < eps && Math.abs(bx - (ox + ts)) < eps) ||
          (Math.abs(az - oz) < eps && Math.abs(bz - oz) < eps) ||
          (Math.abs(az - (oz + ts)) < eps && Math.abs(bz - (oz + ts)) < eps)
        ) {
          continue;
        }
        if (isOpenWaterChannel((ax + bx) * 0.5, (az + bz) * 0.5, 0.0)) continue;
        segs.push(ax, az, bx, bz);
      }
    }
  }
  return new Float32Array(segs);
}

const bakedIndex = [];
let totalTris = 0;
let totalBytes = 0;

for (const [key, info] of tileInfos) {
  const { tile, ox, oz } = info;
  const ts = tile.ts || 400;
  const pad = 16;
  const aspLocal = [];
  const cobLocal = [];
  for (let dx = -1; dx <= 1; dx++) {
    for (let dz = -1; dz <= 1; dz++) {
      const nb = tilePolys.get(`${tile.tx + dx}_${tile.tz + dz}`);
      if (!nb) continue;
      for (const it of nb.aspItems) {
        if (it.maxX >= ox - pad && it.minX <= ox + ts + pad && it.maxZ >= oz - pad && it.minZ <= oz + ts + pad) {
          aspLocal.push(it.ring);
        }
      }
      for (const it of nb.cobItems) {
        if (it.maxX >= ox - pad && it.minX <= ox + ts + pad && it.maxZ >= oz - pad && it.minZ <= oz + ts + pad) {
          cobLocal.push(it.ring);
        }
      }
    }
  }
  if (!aspLocal.length && !cobLocal.length) continue;

  const clipBox = [[[[ox, oz], [ox + ts, oz], [ox + ts, oz + ts], [ox, oz + ts], [ox, oz]]]];
  let aspMp = unionBalanced(aspLocal);
  let cobMp = unionBalanced(cobLocal);
  try {
    if (aspMp.length && cobMp.length) aspMp = polygonClipping.difference(aspMp, cobMp);
  } catch { /* keep unsubtracted if degenerate */ }
  try {
    aspMp = aspMp.length ? polygonClipping.intersection(aspMp, clipBox) : [];
  } catch { aspMp = []; }
  try {
    cobMp = cobMp.length ? polygonClipping.intersection(cobMp, clipBox) : [];
  } catch { cobMp = []; }

  if (!aspMp.length && !cobMp.length) continue;

  const isUrbanCore = ox >= -3600 && ox <= 3600 && oz >= -3600 && oz <= 1200;
  const aspMesh = triangulateMultiPoly(aspMp, isUrbanCore ? 12.0 : 24.0, 3);
  const cobMesh = triangulateMultiPoly(cobMp, 8.0, 3);
  let mergedMp = [];
  try {
    mergedMp = aspMp.length && cobMp.length ? polygonClipping.union(aspMp, cobMp) : (aspMp.length ? aspMp : cobMp);
  } catch {
    mergedMp = aspMp.length ? aspMp : cobMp;
  }
  const edgeSegs = extractExteriorEdges(mergedMp, ox, oz, ts);

  const aspVertCount = aspMesh.verts.length >> 1;
  const aspTriCount = Math.floor(aspMesh.tris.length / 3);
  const cobVertCount = cobMesh.verts.length >> 1;
  const cobTriCount = Math.floor(cobMesh.tris.length / 3);
  const edgeSegCount = edgeSegs.length >> 2;
  if (!aspTriCount && !cobTriCount) continue;

  const headerBytes = 28;
  const byteLen =
    headerBytes +
    aspVertCount * 8 + aspTriCount * 12 +
    cobVertCount * 8 + cobTriCount * 12 +
    edgeSegCount * 16;

  const buf = new ArrayBuffer(byteLen);
  const dv = new DataView(buf);
  dv.setUint32(0, 0x55524452, true); // RDRU
  dv.setUint32(4, 1, true);
  dv.setUint32(8, aspVertCount, true);
  dv.setUint32(12, aspTriCount, true);
  dv.setUint32(16, cobVertCount, true);
  dv.setUint32(20, cobTriCount, true);
  dv.setUint32(24, edgeSegCount, true);

  let off = headerBytes;
  new Float32Array(buf, off, aspVertCount * 2).set(aspMesh.verts); off += aspVertCount * 8;
  new Uint32Array(buf, off, aspTriCount * 3).set(aspMesh.tris); off += aspTriCount * 12;
  new Float32Array(buf, off, cobVertCount * 2).set(cobMesh.verts); off += cobVertCount * 8;
  new Uint32Array(buf, off, cobTriCount * 3).set(cobMesh.tris); off += cobTriCount * 12;
  new Float32Array(buf, off, edgeSegCount * 4).set(edgeSegs);

  fs.writeFileSync(path.join(OUT_DIR, `ru_${key}.bin`), Buffer.from(buf));
  bakedIndex.push(key);
  totalTris += aspTriCount + cobTriCount;
  totalBytes += byteLen;
}

fs.writeFileSync(path.join(OUT_DIR, "index.json"), JSON.stringify({ version: 1, tiles: bakedIndex }));
console.log(
  `[Phase 2] Baked ${bakedIndex.length} road union tiles, ${totalTris} triangles, ` +
  `${(totalBytes / (1024 * 1024)).toFixed(2)} MB in ${((Date.now() - t0) / 1000).toFixed(1)} s`
);
