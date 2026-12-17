import fs from "fs";
import path from "path";
import { isPointInZonaColonial, resolveRoadOverride } from "../src/geo/zonaColonialOverrides.ts";
import {
  WORLD_DIR,
  isOpenWaterChannel,
  listTileFiles,
  loadJsonIfExists,
  loadStrings,
  readElevationBin,
  readTileFile,
  sampleDemLandY,
  writeElevationBinV2,
} from "./lib/worldData.mjs";

const ELEV_PATH = path.join(WORLD_DIR, "elevation.bin");
const BACKUP_PATH = path.join(WORLD_DIR, "elevation.raw.bak.bin");
if (!fs.existsSync(BACKUP_PATH)) {
  fs.copyFileSync(ELEV_PATH, BACKUP_PATH);
  console.log("[Phase 1] Created immutable backup:", BACKUP_PATH);
}

const rawDem = readElevationBin(BACKUP_PATH);
const strings = loadStrings();
const strFn = (i) => (i > 0 ? strings[i] || "" : "");
const overlays = loadJsonIfExists(path.join(WORLD_DIR, "verified_overlays.json"));
const egm = loadJsonIfExists(path.join(WORLD_DIR, "egm_features.json"));
const verifiedBridgeSet = new Set((egm?.verifiedBridgeWayIds || []).map(Number));
const verifiedRoadOv = overlays?.roadOverrides || null;
const tileFiles = listTileFiles();

const HI_MIN_X = -2400;
const HI_MAX_X = 3200;
const HI_MIN_Z = -2600;
const HI_MAX_Z = 800;
const HI_STEP = 2.5;
const HI_COLS = Math.round((HI_MAX_X - HI_MIN_X) / HI_STEP);
const HI_ROWS = Math.round((HI_MAX_Z - HI_MIN_Z) / HI_STEP);

const hiData = new Float32Array(HI_COLS * HI_ROWS);
const hiCellX = new Float32Array(HI_COLS);
const hiCellZ = new Float32Array(HI_ROWS);
for (let c = 0; c < HI_COLS; c++) hiCellX[c] = HI_MIN_X + (c / (HI_COLS - 1)) * (HI_MAX_X - HI_MIN_X);
for (let r = 0; r < HI_ROWS; r++) hiCellZ[r] = HI_MIN_Z + (r / (HI_ROWS - 1)) * (HI_MAX_Z - HI_MIN_Z);

for (let r = 0; r < HI_ROWS; r++) {
  const wz = hiCellZ[r];
  for (let c = 0; c < HI_COLS; c++) {
    hiData[r * HI_COLS + c] = sampleDemLandY(rawDem, hiCellX[c], wz);
  }
}

const baseData = rawDem.data.slice();
const hiSumW = new Float64Array(HI_COLS * HI_ROWS);
const hiSumWY = new Float64Array(HI_COLS * HI_ROWS);
const baseSumW = new Float64Array(rawDem.cols * rawDem.rows);
const baseSumWY = new Float64Array(rawDem.cols * rawDem.rows);

const hiWater = new Uint8Array(HI_COLS * HI_ROWS);
for (let r = 0; r < HI_ROWS; r++) {
  const wz = hiCellZ[r];
  for (let c = 0; c < HI_COLS; c++) {
    if (isOpenWaterChannel(hiCellX[c], wz, 0.5)) hiWater[r * HI_COLS + c] = 1;
  }
}

const baseCellX = new Float32Array(rawDem.cols);
const baseCellZ = new Float32Array(rawDem.rows);
for (let c = 0; c < rawDem.cols; c++) {
  baseCellX[c] = rawDem.minX + (c / (rawDem.cols - 1)) * (rawDem.maxX - rawDem.minX);
}
for (let r = 0; r < rawDem.rows; r++) {
  baseCellZ[r] = rawDem.minZ + (r / (rawDem.rows - 1)) * (rawDem.maxZ - rawDem.minZ);
}
const baseWater = new Uint8Array(rawDem.cols * rawDem.rows);
for (let r = 0; r < rawDem.rows; r++) {
  const wz = baseCellZ[r];
  for (let c = 0; c < rawDem.cols; c++) {
    if (isOpenWaterChannel(baseCellX[c], wz, 0.5)) baseWater[r * rawDem.cols + c] = 1;
  }
}

function subdividePts(pts, ox, oz, maxSeg = 3.0) {
  const rawN = pts.length >> 1;
  const out = [pts[0] + ox, pts[1] + oz];
  for (let i = 0; i + 1 < rawN; i++) {
    const ax = pts[i * 2] + ox, az = pts[i * 2 + 1] + oz;
    const bx = pts[(i + 1) * 2] + ox, bz = pts[(i + 1) * 2 + 1] + oz;
    const len = Math.hypot(bx - ax, bz - az);
    const steps = Math.max(1, Math.ceil(len / maxSeg));
    for (let s = 1; s <= steps; s++) {
      const t = s / steps;
      out.push(ax + (bx - ax) * t, az + (bz - az) * t);
    }
  }
  return out;
}

function stampGridSegment(
  cols, rows, minX, maxX, minZ, maxZ, cellX, cellZ, waterMask, sumW, sumWY,
  ax, az, bx, bz, yA, yB, coreR, outerR, prio
) {
  const sMinX = Math.min(ax, bx) - outerR;
  const sMaxX = Math.max(ax, bx) + outerR;
  const sMinZ = Math.min(az, bz) - outerR;
  const sMaxZ = Math.max(az, bz) + outerR;
  if (sMaxX < minX || sMinX > maxX || sMaxZ < minZ || sMinZ > maxZ) return;

  const c0 = Math.max(0, Math.floor(((sMinX - minX) / (maxX - minX)) * (cols - 1)));
  const c1 = Math.min(cols - 1, Math.ceil(((sMaxX - minX) / (maxX - minX)) * (cols - 1)));
  const r0 = Math.max(0, Math.floor(((sMinZ - minZ) / (maxZ - minZ)) * (rows - 1)));
  const r1 = Math.min(rows - 1, Math.ceil(((sMaxZ - minZ) / (maxZ - minZ)) * (rows - 1)));
  const dx = bx - ax, dz = bz - az;
  const lenSq = dx * dx + dz * dz;
  const shoulderSpan = Math.max(0.5, outerR - coreR);

  for (let r = r0; r <= r1; r++) {
    const pz = cellZ[r];
    for (let c = c0; c <= c1; c++) {
      const idx = r * cols + c;
      if (waterMask[idx]) continue;
      const px = cellX[c];
      const t = lenSq > 1e-6 ? Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / lenSq)) : 0;
      const qx = ax + dx * t, qz = az + dz * t;
      const dist = Math.hypot(px - qx, pz - qz);
      if (dist > outerR) continue;
      const w = dist <= coreR ? 1.0 : 0.5 * (1 + Math.cos(Math.PI * ((dist - coreR) / shoulderSpan)));
      const effW = w * prio;
      const yTarget = yA + (yB - yA) * t;
      sumW[idx] += effW;
      sumWY[idx] += effW * yTarget;
    }
  }
}

const sampleProbes = [];
let stampedRoads = 0;

for (const file of tileFiles) {
  const tile = readTileFile(file);
  const ox = tile.tx * tile.ts, oz = tile.tz * tile.ts;
  for (let ri = 0; ri < tile.roads.length; ri++) {
    const rd = tile.roads[ri];
    if (rd.cls > 5 || verifiedBridgeSet.has(Number(rd.id))) continue;
    const rawN = rd.pts.length >> 1;
    if (rawN < 2) continue;

    const roadName = rd.nameIdx ? strFn(rd.nameIdx) : "";
    const midIdx = (rawN >> 1) * 2;
    const mx0 = rd.pts[midIdx] + ox, mz0 = rd.pts[midIdx + 1] + oz;
    if (isOpenWaterChannel(mx0, mz0, 0.5)) continue;

    const isBridgeOrArterial = rd.cls <= 1 || /puente|avenida|\bav\.|autopista|elevado|t[uú]nel|tunel|malec[oó]n|malecon|caama[nñ]o|puerto/i.test(roadName);
    const isZc = !isBridgeOrArterial && (isPointInZonaColonial(mx0, mz0) || isPointInZonaColonial(rd.pts[0] + ox, rd.pts[1] + oz));
    const ov = resolveRoadOverride(rd.id, roadName, rd.cls, rd.width, isZc, verifiedRoadOv, Boolean(rd.flags & 1), rd.lanes || 0);
    const hw = Math.max(1.6, ov.width) * 0.5;
    const prio = rd.cls <= 1 ? 4.0 : rd.cls === 2 ? 2.5 : rd.cls === 3 ? 1.5 : 1.0;

    const sPts = subdividePts(rd.pts, ox, oz, 3.0);
    const n = sPts.length >> 1;
    const yRaw = new Float32Array(n);
    for (let i = 0; i < n; i++) yRaw[i] = sampleDemLandY(rawDem, sPts[i * 2], sPts[i * 2 + 1]);

    const ySmooth = new Float32Array(n);
    const halfWin = 3; // +-9m longitudinal smoothing
    for (let i = 0; i < n; i++) {
      let sw = 0, sy = 0;
      for (let k = Math.max(0, i - halfWin); k <= Math.min(n - 1, i + halfWin); k++) {
        const kw = halfWin + 1 - Math.abs(k - i);
        sw += kw; sy += kw * yRaw[k];
      }
      const avg = sy / sw;
      const clamped = Math.max(yRaw[i] - 1.25, Math.min(yRaw[i] + 1.25, avg));
      ySmooth[i] = Math.max(0.55, clamped);
    }

    const coreR = hw + 1.5;
    const outerR = hw + 8.5;
    for (let i = 0; i + 1 < n; i++) {
      const ax = sPts[i * 2], az = sPts[i * 2 + 1];
      const bx = sPts[(i + 1) * 2], bz = sPts[(i + 1) * 2 + 1];
      if (isOpenWaterChannel((ax + bx) * 0.5, (az + bz) * 0.5, 0.0)) continue;
      stampGridSegment(
        HI_COLS, HI_ROWS, HI_MIN_X, HI_MAX_X, HI_MIN_Z, HI_MAX_Z,
        hiCellX, hiCellZ, hiWater, hiSumW, hiSumWY,
        ax, az, bx, bz, ySmooth[i], ySmooth[i + 1], coreR, outerR, prio
      );
      stampGridSegment(
        rawDem.cols, rawDem.rows, rawDem.minX, rawDem.maxX, rawDem.minZ, rawDem.maxZ,
        baseCellX, baseCellZ, baseWater, baseSumW, baseSumWY,
        ax, az, bx, bz, ySmooth[i], ySmooth[i + 1], coreR, outerR, prio
      );
      if (i === Math.floor(n / 2) && sampleProbes.length < 4000 && ax > HI_MIN_X + 20 && ax < HI_MAX_X - 20 && az > HI_MIN_Z + 20 && az < HI_MAX_Z - 20) {
        const dx = bx - ax, dz = bz - az, len = Math.hypot(dx, dz);
        if (len > 0.5) sampleProbes.push({ x: (ax + bx) * 0.5, z: (az + bz) * 0.5, rx: -dz / len, rz: dx / len, hw });
      }
    }
    stampedRoads++;
  }
}

function applyFlattenedGrid(cols, rows, data, sumW, sumWY, waterMask) {
  const blendArr = new Float32Array(cols * rows);
  for (let i = 0; i < cols * rows; i++) {
    if (waterMask[i] || sumW[i] <= 1e-6) continue;
    const blend = Math.min(1.0, sumW[i]);
    const targetY = Math.max(0.55, sumWY[i] / sumW[i]);
    data[i] = Math.max(0.55, data[i] + (targetY - data[i]) * blend);
    blendArr[i] = blend;
  }
  const copy = data.slice();
  for (let r = 1; r < rows - 1; r++) {
    for (let c = 1; c < cols - 1; c++) {
      const i = r * cols + c;
      if (waterMask[i] || blendArr[i] <= 0.0 || blendArr[i] >= 0.95) continue;
      if (waterMask[i - 1] || waterMask[i + 1] || waterMask[i - cols] || waterMask[i + cols]) continue;
      data[i] = 0.6 * copy[i] + 0.1 * (copy[i - 1] + copy[i + 1] + copy[i - cols] + copy[i + cols]);
    }
  }
}

applyFlattenedGrid(HI_COLS, HI_ROWS, hiData, hiSumW, hiSumWY, hiWater);
applyFlattenedGrid(rawDem.cols, rawDem.rows, baseData, baseSumW, baseSumWY, baseWater);

const newDem = {
  version: 2,
  cols: rawDem.cols, rows: rawDem.rows,
  minX: rawDem.minX, maxX: rawDem.maxX, minZ: rawDem.minZ, maxZ: rawDem.maxZ,
  data: baseData,
  hasHi: true,
  hiCols: HI_COLS, hiRows: HI_ROWS,
  hiMinX: HI_MIN_X, hiMaxX: HI_MAX_X, hiMinZ: HI_MIN_Z, hiMaxZ: HI_MAX_Z,
  hiData,
};

let beforeSq = 0, afterSq = 0;
for (const p of sampleProbes) {
  const bL = sampleDemLandY(rawDem, p.x + p.rx * p.hw, p.z + p.rz * p.hw);
  const bR = sampleDemLandY(rawDem, p.x - p.rx * p.hw, p.z - p.rz * p.hw);
  const aL = sampleDemLandY(newDem, p.x + p.rx * p.hw, p.z + p.rz * p.hw);
  const aR = sampleDemLandY(newDem, p.x - p.rx * p.hw, p.z - p.rz * p.hw);
  beforeSq += (bL - bR) * (bL - bR);
  afterSq += (aL - aR) * (aL - aR);
}
const rmsBefore = Math.sqrt(beforeSq / Math.max(1, sampleProbes.length));
const rmsAfter = Math.sqrt(afterSq / Math.max(1, sampleProbes.length));

writeElevationBinV2(ELEV_PATH, newDem);
console.log(
  `[Phase 1] Flattened ${stampedRoads} road segments across ${tileFiles.length} tiles. ` +
  `Hi-res DEM expanded to ${HI_COLS}x${HI_ROWS} (${HI_MIN_X}..${HI_MAX_X}, ${HI_MIN_Z}..${HI_MAX_Z}). ` +
  `Cross-slope RMS (${sampleProbes.length} probes): ${rmsBefore.toFixed(3)} m -> ${rmsAfter.toFixed(3)} m`
);
