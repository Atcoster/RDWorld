import fs from "fs";
import path from "path";
import { parseRoadUnionBinary } from "../src/world/roadUnionLoader.ts";
import { WORLD_DIR, readElevationBin, sampleDemLandY } from "./lib/worldData.mjs";

let failed = false;
const assertCheck = (ok, msg) => {
  if (!ok) {
    console.error("[AUDIT FAIL]", msg);
    failed = true;
  } else {
    console.log("[AUDIT OK]", msg);
  }
};

// 1. Verify elevation.bin v2 & NaN check
const elevPath = path.join(WORLD_DIR, "elevation.bin");
const rawPath = path.join(WORLD_DIR, "elevation.raw.bak.bin");
const dem = readElevationBin(elevPath);
const rawDem = readElevationBin(rawPath);
let badElev = 0;
for (let i = 0; i < dem.data.length; i++) if (!Number.isFinite(dem.data[i])) badElev++;
for (let i = 0; i < dem.hiData.length; i++) if (!Number.isFinite(dem.hiData[i])) badElev++;
assertCheck(dem.version === 2 && dem.hasHi && badElev === 0, `elevation.bin v2 valid (${dem.hiCols}x${dem.hiRows} hi-res, ${badElev} NaNs)`);

// Check sample land elevation points in Zona Colonial & along 27 de Febrero
const yZc = sampleDemLandY(dem, 1677, -387);
const y27 = sampleDemLandY(dem, -350, -820);
const rawZc = sampleDemLandY(rawDem, 1677, -387);
assertCheck(Number.isFinite(yZc) && Number.isFinite(y27) && Math.abs(yZc - rawZc) < 2.0, `elevation samples sane (ZC=${yZc.toFixed(2)}m vs raw ${rawZc.toFixed(2)}m, 27Feb=${y27.toFixed(2)}m)`);

// 2. Verify all road_unions binaries
const ruDir = path.join(WORLD_DIR, "road_unions");
const ruIndex = JSON.parse(fs.readFileSync(path.join(ruDir, "index.json"), "utf8"));
let ruCount = 0, ruBad = 0, ruTotalTris = 0, ruTotalBytes = 0;
for (const key of ruIndex.tiles || []) {
  const fp = path.join(ruDir, `ru_${key}.bin`);
  if (!fs.existsSync(fp)) { ruBad++; continue; }
  const b = fs.readFileSync(fp);
  ruTotalBytes += b.length;
  const parsed = parseRoadUnionBinary(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength));
  if (!parsed) { ruBad++; continue; }
  for (let i = 0; i < parsed.aspVerts.length; i++) if (!Number.isFinite(parsed.aspVerts[i])) ruBad++;
  for (let i = 0; i < parsed.cobVerts.length; i++) if (!Number.isFinite(parsed.cobVerts[i])) ruBad++;
  ruTotalTris += Math.floor((parsed.aspTris.length + parsed.cobTris.length) / 3);
  ruCount++;
}
assertCheck(
  ruCount === (ruIndex.tiles?.length || 0) && ruBad === 0 && ruTotalBytes < 120 * 1024 * 1024,
  `road_unions: ${ruCount} tiles, ${ruTotalTris} tris, ${(ruTotalBytes / (1024 * 1024)).toFixed(2)} MB, ${ruBad} errors`
);

// 3. Verify egm_features.json overpasses + verifiedBridgeWayIds
const egm = JSON.parse(fs.readFileSync(path.join(WORLD_DIR, "egm_features.json"), "utf8"));
let badOp = 0;
let shortOp = 0;
for (const o of egm.overpasses || []) {
  const pts = o.pts || [[o.ax, o.az], [o.bx, o.bz]];
  if (!Array.isArray(pts) || pts.length < 2 || !Number.isFinite(o.halfWid)) badOp++;
  let len = 0;
  for (let i = 0; i < pts.length; i++) {
    if (!Number.isFinite(pts[i]?.[0]) || !Number.isFinite(pts[i]?.[1])) badOp++;
    if (i > 0) len += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
  }
  if (len < 120) shortOp++;
}
const bridgeWayCount = Array.isArray(egm.verifiedBridgeWayIds) ? egm.verifiedBridgeWayIds.length : 0;
assertCheck(
  (egm.overpasses?.length || 0) >= 5 && badOp === 0 && shortOp === 0 && bridgeWayCount > 0,
  `egm_features.json: ${egm.overpasses?.length} overpasses (${shortOp} <120m, ${badOp} invalid), ${bridgeWayCount} verifiedBridgeWayIds`
);

// 4. Verify cleaned_buildings.json
const clPath = path.join(WORLD_DIR, "cleaned_buildings.json");
const clExists = fs.existsSync(clPath);
const clData = clExists ? JSON.parse(fs.readFileSync(clPath, "utf8")) : null;
const clSizeMb = clExists ? fs.statSync(clPath).size / (1024 * 1024) : 0;
let clippedTotal = 0;
for (const k of Object.keys(clData?.clippedByTile || {})) clippedTotal += Object.keys(clData.clippedByTile[k]).length;
assertCheck(
  clExists && clSizeMb < 40 && Array.isArray(clData?.suppressedIds),
  `cleaned_buildings.json: ${clData?.suppressedIds?.length || 0} suppressed, ${clippedTotal} clipped (${clSizeMb.toFixed(2)} MB)`
);

// 4. Verify CC0 PBR textures
const cc0Dir = path.resolve("assets/textures/cc0");
const requiredTex = [
  "asphalt_03_diff_1k.jpg", "asphalt_03_nor_gl_1k.jpg", "asphalt_03_rough_1k.jpg",
  "sidewalk_cc0_diff_1k.jpg", "sidewalk_cc0_nor_gl_1k.jpg", "sidewalk_cc0_rough_1k.jpg",
  "cobble_cc0_diff_1k.jpg", "cobble_cc0_nor_gl_1k.jpg", "cobble_cc0_rough_1k.jpg",
];
let badTex = 0;
for (const f of requiredTex) {
  const p = path.join(cc0Dir, f);
  if (!fs.existsSync(p) || fs.statSync(p).size < 20 * 1024) {
    console.error("Missing/small CC0 texture:", f);
    badTex++;
  }
}
assertCheck(badTex === 0, `CC0 textures: ${requiredTex.length - badTex}/${requiredTex.length} verified (>20 KB each)`);

if (failed) process.exit(1);
console.log("[AUDIT PASSED] All world data checks green!");
