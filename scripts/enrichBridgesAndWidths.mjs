import fs from "fs";
import path from "path";
import { BRIDGE_EXCLUSIONS } from "../src/geo/bridgeExclusions.ts";
import { WORLD_DIR, isOpenWaterChannel, listTileFiles, loadStrings, readTileFile } from "./lib/worldData.mjs";

const EGM_PATH = path.join(WORLD_DIR, "egm_features.json");
const EGM_BAK = path.join(WORLD_DIR, "egm_features.raw.bak.json");
const OV_PATH = path.join(WORLD_DIR, "verified_overlays.json");
const OV_BAK = path.join(WORLD_DIR, "verified_overlays.raw.bak.json");

if (!fs.existsSync(EGM_BAK)) fs.copyFileSync(EGM_PATH, EGM_BAK);
if (!fs.existsSync(OV_BAK)) fs.copyFileSync(OV_PATH, OV_BAK);

const egm = JSON.parse(fs.readFileSync(EGM_BAK, "utf8"));
const overlays = JSON.parse(fs.readFileSync(OV_BAK, "utf8"));

const baseOverpasses = (egm.overpasses || []).map((o) => ({
  ...o,
  pts: Array.isArray(o.pts) && o.pts.length >= 2 ? o.pts : [[o.ax, o.az], [o.bx, o.bz]],
}));

const strings = loadStrings();
const strFn = (i) => (i > 0 ? strings[i] || "" : "");
const tileFiles = listTileFiles();

const coreBridgeWayMap = new Map();
const coreArterialIds = new Map();

for (const f of tileFiles) {
  const tile = readTileFile(f);
  const ox = tile.tx * tile.ts, oz = tile.tz * tile.ts;
  for (let ri = 0; ri < tile.roads.length; ri++) {
    const rd = tile.roads[ri];
    const n = rd.pts.length >> 1;
    if (n < 2) continue;
    const mx = rd.pts[(n >> 1) * 2] + ox, mz = rd.pts[(n >> 1) * 2 + 1] + oz;
    const inCore = mx >= -5000 && mx <= 5000 && mz >= -5000 && mz <= 1500;
    if (!inCore) continue;
    const idStr = String(rd.id);
    if (rd.cls <= 2 && !coreArterialIds.has(idStr)) {
      coreArterialIds.set(idStr, { cls: rd.cls, name: strFn(rd.nameIdx) });
    }
    if ((rd.flags & 2) && rd.cls <= 4 && !coreBridgeWayMap.has(idStr)) {
      const pts = [];
      for (let i = 0; i < n; i++) pts.push([+(rd.pts[i * 2] + ox).toFixed(2), +(rd.pts[i * 2 + 1] + oz).toFixed(2)]);
      coreBridgeWayMap.set(idStr, { id: rd.id, cls: rd.cls, lanes: rd.lanes || 2, name: strFn(rd.nameIdx), pts });
    }
  }
}

function isNearCustomOzamaBridge(x, z, pad = 28) {
  for (const b of BRIDGE_EXCLUSIONS) {
    if (x >= b.minX - pad && x <= b.maxX + pad && z >= b.minZ - pad && z <= b.maxZ + pad) return true;
  }
  return false;
}

function pointToPolyMinDist(px, pz, pts) {
  let minDist = Infinity;
  for (let i = 0; i + 1 < pts.length; i++) {
    const ax = pts[i][0], az = pts[i][1], bx = pts[i + 1][0], bz = pts[i + 1][1];
    const dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz || 1;
    const t = Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / l2));
    const d = Math.hypot(px - (ax + dx * t), pz - (az + dz * t));
    if (d < minDist) minDist = d;
  }
  return minDist;
}

function isNearExistingOverpass(pts, existingList) {
  const mid = pts[pts.length >> 1];
  for (const o of existingList) {
    const oPts = o.pts || [[o.ax, o.az], [o.bx, o.bz]];
    if (pointToPolyMinDist(mid[0], mid[1], oPts) <= 22) return true;
  }
  return false;
}

function isSubsumedByLongerCurve(baseO, longCurves) {
  const bPts = baseO.pts || [[baseO.ax, baseO.az], [baseO.bx, baseO.bz]];
  const bLen = polyLen(bPts);
  const mid = [(bPts[0][0] + bPts[bPts.length - 1][0]) * 0.5, (bPts[0][1] + bPts[bPts.length - 1][1]) * 0.5];
  for (const lc of longCurves) {
    if (lc.len <= bLen * 1.4) continue;
    if (pointToPolyMinDist(mid[0], mid[1], lc.pts) <= 10 && pointToPolyMinDist(bPts[0][0], bPts[0][1], lc.pts) <= 24) {
      lc.halfWid = Math.max(lc.halfWid, baseO.halfWid || 7.4);
      return true;
    }
  }
  return false;
}

function polyLen(pts) {
  let l = 0;
  for (let i = 0; i + 1 < pts.length; i++) l += Math.hypot(pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1]);
  return l;
}

function simplifyPts(pts, minStep = 8.0) {
  if (pts.length <= 2) return pts;
  const out = [pts[0]];
  for (let i = 1; i < pts.length - 1; i++) {
    const last = out[out.length - 1];
    if (Math.hypot(pts[i][0] - last[0], pts[i][1] - last[1]) >= minStep) out.push(pts[i]);
  }
  out.push(pts[pts.length - 1]);
  return out;
}

async function fetchOsmWaysBatch(ids) {
  const out = new Map();
  const batchSize = 150;
  for (let i = 0; i < ids.length; i += batchSize) {
    const chunk = ids.slice(i, i + batchSize);
    const url = `https://api.openstreetmap.org/api/0.6/ways?ways=${chunk.join(",")}`;
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 15000);
    try {
      const resp = await fetch(url, {
        headers: { "Accept": "application/json", "User-Agent": "RepDomWorld/2.0 (+https://openstreetmap.org)" },
        signal: ctrl.signal,
      });
      if (resp.ok) {
        const data = await resp.json();
        for (const el of data.elements || []) {
          if (el.type === "way" && el.tags) out.set(String(el.id), { tags: el.tags, nodes: el.nodes || [] });
        }
      }
    } catch { /* partial batch failure handled gracefully */ } finally {
      clearTimeout(timer);
    }
  }
  return out;
}

const queryIds = Array.from(new Set([...coreBridgeWayMap.keys(), ...coreArterialIds.keys()]));
console.log(`[Phase 3] Querying live OSM v0.6 API for ${queryIds.length} core roads/bridges...`);
const osmWays = await fetchOsmWaysBatch(queryIds);
console.log(`[Phase 3] Received OSM tags for ${osmWays.size} ways.`);

const trueBridgeSegs = [];
const adj = new Map();
const verifiedBridgeWaySet = new Set();
for (const [idStr, cand] of coreBridgeWayMap) {
  const mid = cand.pts[cand.pts.length >> 1];
  if (isNearCustomOzamaBridge(mid[0], mid[1], 12)) {
    verifiedBridgeWaySet.add(Number(cand.id));
    continue;
  }
  const osm = osmWays.get(idStr);
  const tags = osm?.tags;
  const isTrueBridge = tags && (tags.bridge === "yes" || tags.bridge === "viaduct") && tags.tunnel !== "yes" && (!tags.layer || Number(tags.layer) >= 0);
  if (!isTrueBridge) continue;
  const hwType = tags.highway || "";
  if (!/^(motorway|trunk|primary|secondary)$/.test(hwType)) continue;
  if (isOpenWaterChannel(mid[0], mid[1], 4.0)) continue;

  const nodeIds = osm.nodes;
  const sNode = nodeIds.length >= 2 ? nodeIds[0] : `${cand.pts[0][0]}_${cand.pts[0][1]}`;
  const eNode = nodeIds.length >= 2 ? nodeIds[nodeIds.length - 1] : `${cand.pts[cand.pts.length - 1][0]}_${cand.pts[cand.pts.length - 1][1]}`;
  const lanes = Math.max(1, parseInt(tags.lanes || String(cand.lanes || 2), 10) || 2);
  const rawW = parseFloat(tags.width || "0") || 0;
  const halfWid = rawW > 3 ? Math.max(4.5, Math.min(11.5, rawW * 0.5)) : Math.max(5.2, Math.min(10.5, (lanes * 3.3 + 1.4) * 0.5));
  const idx = trueBridgeSegs.length;
  trueBridgeSegs.push({ id: cand.id, wayIds: [Number(cand.id)], startId: sNode, endId: eNode, name: tags.name || cand.name || "Elevado", halfWid, pts: cand.pts, used: false });
  if (!adj.has(sNode)) adj.set(sNode, []);
  if (!adj.has(eNode)) adj.set(eNode, []);
  adj.get(sNode).push(idx);
  adj.get(eNode).push(idx);
}

const discoveredOverpasses = [];
for (let i = 0; i < trueBridgeSegs.length; i++) {
  if (trueBridgeSegs[i].used) continue;
  trueBridgeSegs[i].used = true;
  let chain = [...trueBridgeSegs[i].pts];
  const chainWayIds = [...trueBridgeSegs[i].wayIds];
  let headNode = trueBridgeSegs[i].startId, tailNode = trueBridgeSegs[i].endId;
  let maxHalfW = trueBridgeSegs[i].halfWid;
  let name = trueBridgeSegs[i].name;

  let grew = true;
  while (grew) {
    grew = false;
    for (const ni of adj.get(tailNode) || []) {
      const s = trueBridgeSegs[ni];
      if (s.used) continue;
      if (s.startId === tailNode) { chain.push(...s.pts.slice(1)); tailNode = s.endId; }
      else if (s.endId === tailNode) { chain.push(...[...s.pts].reverse().slice(1)); tailNode = s.startId; }
      else continue;
      s.used = true; chainWayIds.push(...s.wayIds); maxHalfW = Math.max(maxHalfW, s.halfWid); if (name === "Elevado" && s.name !== "Elevado") name = s.name;
      grew = true; break;
    }
    for (const ni of adj.get(headNode) || []) {
      const s = trueBridgeSegs[ni];
      if (s.used) continue;
      if (s.endId === headNode) { chain = [...s.pts.slice(0, -1), ...chain]; headNode = s.startId; }
      else if (s.startId === headNode) { chain = [...[...s.pts].reverse().slice(0, -1), ...chain]; headNode = s.endId; }
      else continue;
      s.used = true; chainWayIds.push(...s.wayIds); maxHalfW = Math.max(maxHalfW, s.halfWid); if (name === "Elevado" && s.name !== "Elevado") name = s.name;
      grew = true; break;
    }
  }

  const len = polyLen(chain);
  if (len < 180) continue;
  if (isNearExistingOverpass(chain, baseOverpasses)) continue;
  const simp = simplifyPts(chain, 8.0);
  // Deduplicate parallel twin carriageways within 16m -> widen existing overpass up to 9.5m
  let mergedTwin = false;
  const mid = simp[simp.length >> 1];
  for (const prev of discoveredOverpasses) {
    if (pointToPolyMinDist(mid[0], mid[1], prev.pts) <= 16.0) {
      prev.halfWid = +Math.min(9.5, Math.max(prev.halfWid, maxHalfW + 2.2)).toFixed(2);
      for (const wid of chainWayIds) verifiedBridgeWaySet.add(wid);
      mergedTwin = true;
      break;
    }
  }
  if (mergedTwin) continue;

  for (const wid of chainWayIds) verifiedBridgeWaySet.add(wid);
  discoveredOverpasses.push({
    id: `osm_elevado_${trueBridgeSegs[i].id}`,
    name,
    ax: simp[0][0], az: simp[0][1],
    bx: simp[simp.length - 1][0], bz: simp[simp.length - 1][1],
    pts: simp,
    len,
    halfWid: +maxHalfW.toFixed(2),
    deckHeightAboveGround: 5.5,
    rampMeters: +Math.min(68, Math.max(36, len * 0.36)).toFixed(1),
  });
}

const keptBase = baseOverpasses.filter((b) => !isSubsumedByLongerCurve(b, discoveredOverpasses));
egm.overpasses = [
  ...keptBase,
  ...discoveredOverpasses.map(({ len: _len, ...rest }) => rest),
];
egm.verifiedBridgeWayIds = Array.from(verifiedBridgeWaySet).sort((a, b) => a - b);
fs.writeFileSync(EGM_PATH, JSON.stringify(egm, null, 2));

let enrichedWidthCount = 0;
const byId = overlays.roadOverrides?.byId || {};
for (const [idStr, meta] of coreArterialIds) {
  if (byId[idStr]) continue;
  const tags = osmWays.get(idStr)?.tags;
  if (!tags) continue;
  const lanes = parseInt(tags.lanes || "0", 10);
  const rawW = parseFloat(tags.width || "0");
  if ((!Number.isFinite(lanes) || lanes <= 0) && (!Number.isFinite(rawW) || rawW <= 0)) continue;
  const w = rawW > 2.5 ? Math.min(20, Math.max(3.6, rawW)) : Math.min(18, Math.max(3.8, lanes * 3.25 + 0.6));
  byId[idStr] = {
    ...(tags.name || meta.name ? { name: tags.name || meta.name } : {}),
    width: +w.toFixed(2),
    sidewalkW: meta.cls <= 2 ? 2.6 : 2.15,
    source: "osm_lanes_verified",
  };
  enrichedWidthCount++;
}
overlays.roadOverrides = overlays.roadOverrides || { byId: {}, byName: {} };
overlays.roadOverrides.byId = byId;
fs.writeFileSync(OV_PATH, JSON.stringify(overlays));

console.log(
  `[Phase 3] True OSM bridges found: ${trueBridgeSegs.length} segments -> ${discoveredOverpasses.length} curved overpasses (+ ${baseOverpasses.length} base = ${egm.overpasses.length}). ` +
  `Added ${enrichedWidthCount} verified OSM road width overrides.`
);
