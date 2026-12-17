import fs from "fs";
import path from "path";
import { getCoastlineZAtX } from "../../src/geo/coastline.ts";
import { OZAMA_CHANNEL_POLYGON, OZAMA_POLYGON_BOUNDS } from "../../src/geo/ozamaChannel.ts";
import { isPointInPolygon } from "../../src/geo/waterfrontQueries.ts";
import { parseTileBinary } from "../../src/world/tileBinaryParser.ts";

export const WORLD_DIR = path.resolve("world/santo_domingo");

export function loadStrings(worldDir = WORLD_DIR) {
  const buf = fs.readFileSync(path.join(worldDir, "strings.bin"));
  const dv = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  const n = dv.getUint32(0, true);
  const out = new Array(n);
  const td = new TextDecoder();
  let off = 4;
  for (let i = 0; i < n; i++) {
    const len = dv.getUint32(off, true);
    off += 4;
    out[i] = td.decode(buf.subarray(off, off + len));
    off += len;
  }
  return out;
}

export function loadJsonIfExists(filePath) {
  if (!fs.existsSync(filePath)) return null;
  return JSON.parse(fs.readFileSync(filePath, "utf8"));
}

export function listTileFiles(worldDir = WORLD_DIR) {
  return fs
    .readdirSync(worldDir)
    .filter((f) => f.startsWith("tile_") && f.endsWith(".bin"))
    .sort();
}

export function readTileFile(fileName, worldDir = WORLD_DIR) {
  const u8 = fs.readFileSync(path.join(worldDir, fileName));
  return parseTileBinary(u8);
}

export function isOpenWaterChannel(x, z, bankMargin = 0.0) {
  if (z > getCoastlineZAtX(x) - bankMargin) return true;
  if (
    x >= OZAMA_POLYGON_BOUNDS.minX - bankMargin &&
    x <= OZAMA_POLYGON_BOUNDS.maxX + bankMargin &&
    z >= OZAMA_POLYGON_BOUNDS.minZ - bankMargin &&
    z <= OZAMA_POLYGON_BOUNDS.maxZ + bankMargin
  ) {
    if (isPointInPolygon(x, z, OZAMA_CHANNEL_POLYGON)) return true;
    if (bankMargin > 0) {
      return (
        isPointInPolygon(x + bankMargin, z, OZAMA_CHANNEL_POLYGON) ||
        isPointInPolygon(x - bankMargin, z, OZAMA_CHANNEL_POLYGON) ||
        isPointInPolygon(x, z + bankMargin, OZAMA_CHANNEL_POLYGON) ||
        isPointInPolygon(x, z - bankMargin, OZAMA_CHANNEL_POLYGON)
      );
    }
  }
  return false;
}

export function readElevationBin(filePath) {
  const u8 = fs.readFileSync(filePath);
  const buf = u8.buffer.slice(u8.byteOffset, u8.byteOffset + u8.byteLength);
  const dv = new DataView(buf);
  const magic = dv.getUint32(0, true);
  const ver = dv.getUint32(4, true);
  if (magic !== 0x4d454452 || (ver !== 1 && ver !== 2)) {
    throw new Error(`Invalid elevation header: ${magic.toString(16)} ver=${ver}`);
  }
  const cols = dv.getUint32(8, true);
  const rows = dv.getUint32(12, true);
  const minX = dv.getFloat32(16, true);
  const maxX = dv.getFloat32(20, true);
  const minZ = dv.getFloat32(24, true);
  const maxZ = dv.getFloat32(28, true);
  const baseCount = cols * rows;
  if (ver === 1) {
    return {
      version: 1, cols, rows, minX, maxX, minZ, maxZ,
      data: new Float32Array(buf, 32, baseCount).slice(),
      hasHi: false, hiCols: 0, hiRows: 0, hiMinX: 0, hiMaxX: 0, hiMinZ: 0, hiMaxZ: 0, hiData: null,
    };
  }
  const hiCols = dv.getUint32(32, true);
  const hiRows = dv.getUint32(36, true);
  const hiMinX = dv.getFloat32(40, true);
  const hiMaxX = dv.getFloat32(44, true);
  const hiMinZ = dv.getFloat32(48, true);
  const hiMaxZ = dv.getFloat32(52, true);
  const data = new Float32Array(buf, 64, baseCount).slice();
  const hiData = new Float32Array(buf, 64 + baseCount * 4, hiCols * hiRows).slice();
  return {
    version: 2, cols, rows, minX, maxX, minZ, maxZ, data,
    hasHi: hiData.length > 0, hiCols, hiRows, hiMinX, hiMaxX, hiMinZ, hiMaxZ, hiData,
  };
}

export function writeElevationBinV2(filePath, dem) {
  const baseBytes = dem.cols * dem.rows * 4;
  const hiBytes = dem.hiCols * dem.hiRows * 4;
  const buf = new ArrayBuffer(64 + baseBytes + hiBytes);
  const dv = new DataView(buf);
  dv.setUint32(0, 0x4d454452, true);
  dv.setUint32(4, 2, true);
  dv.setUint32(8, dem.cols, true);
  dv.setUint32(12, dem.rows, true);
  dv.setFloat32(16, dem.minX, true);
  dv.setFloat32(20, dem.maxX, true);
  dv.setFloat32(24, dem.minZ, true);
  dv.setFloat32(28, dem.maxZ, true);
  dv.setUint32(32, dem.hiCols, true);
  dv.setUint32(36, dem.hiRows, true);
  dv.setFloat32(40, dem.hiMinX, true);
  dv.setFloat32(44, dem.hiMaxX, true);
  dv.setFloat32(48, dem.hiMinZ, true);
  dv.setFloat32(52, dem.hiMaxZ, true);
  new Float32Array(buf, 64, dem.cols * dem.rows).set(dem.data);
  new Float32Array(buf, 64 + baseBytes, dem.hiCols * dem.hiRows).set(dem.hiData);
  fs.writeFileSync(filePath, Buffer.from(buf));
}

function sampleBilinear(cols, rows, minX, maxX, minZ, maxZ, data, x, z) {
  const u = Math.max(0, Math.min(1, (x - minX) / (maxX - minX))) * (cols - 1);
  const v = Math.max(0, Math.min(1, (z - minZ) / (maxZ - minZ))) * (rows - 1);
  const c0 = Math.floor(u), r0 = Math.floor(v);
  const c1 = Math.min(cols - 1, c0 + 1), r1 = Math.min(rows - 1, r0 + 1);
  const fx = u - c0, fy = v - r0;
  const h00 = data[r0 * cols + c0], h10 = data[r0 * cols + c1];
  const h01 = data[r1 * cols + c0], h11 = data[r1 * cols + c1];
  return (h00 * (1 - fx) + h10 * fx) * (1 - fy) + (h01 * (1 - fx) + h11 * fx) * fy;
}

export function sampleDemLandY(dem, x, z) {
  let y = sampleBilinear(dem.cols, dem.rows, dem.minX, dem.maxX, dem.minZ, dem.maxZ, dem.data, x, z);
  if (dem.hasHi && dem.hiData && x >= dem.hiMinX && x <= dem.hiMaxX && z >= dem.hiMinZ && z <= dem.hiMaxZ) {
    const hiY = sampleBilinear(dem.hiCols, dem.hiRows, dem.hiMinX, dem.hiMaxX, dem.hiMinZ, dem.hiMaxZ, dem.hiData, x, z);
    const edgeD = Math.min(x - dem.hiMinX, dem.hiMaxX - x, z - dem.hiMinZ, dem.hiMaxZ - z);
    const t = Math.max(0, Math.min(1, edgeD / 40.0));
    const smooth = t * t * (3 - 2 * t);
    y = y + (hiY - y) * smooth;
  }
  return Math.max(0.5, y);
}
