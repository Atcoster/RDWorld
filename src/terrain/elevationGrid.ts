import { getCoastlineZAtX, OZAMA_CHANNEL_POLYGON, OZAMA_POLYGON_BOUNDS, isPointInPolygon } from "../geo/index.ts";

export const WATER_Y = 0.0;

interface ElevState {
  ready: boolean;
  version: number;
  cols: number;
  rows: number;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  data: Float32Array | null;
  hasHi: boolean;
  hiCols: number;
  hiRows: number;
  hiMinX: number;
  hiMaxX: number;
  hiMinZ: number;
  hiMaxZ: number;
  hiData: Float32Array | null;
}

const elevState: ElevState = {
  ready: false,
  version: 1,
  cols: 0, rows: 0,
  minX: -16800, maxX: 14800, minZ: -14400, maxZ: 8000,
  data: null,
  hasHi: false,
  hiCols: 0, hiRows: 0,
  hiMinX: 200, hiMaxX: 2800, hiMinZ: -1600, hiMaxZ: 600,
  hiData: null,
};

function sampleBilinearGrid(
  cols: number, rows: number, minX: number, maxX: number, minZ: number, maxZ: number,
  data: Float32Array, x: number, z: number
): number {
  const u = Math.max(0, Math.min(1, (x - minX) / (maxX - minX))) * (cols - 1);
  const v = Math.max(0, Math.min(1, (z - minZ) / (maxZ - minZ))) * (rows - 1);
  const c0 = Math.floor(u);
  const r0 = Math.floor(v);
  const c1 = Math.min(cols - 1, c0 + 1);
  const r1 = Math.min(rows - 1, r0 + 1);
  const fx = u - c0;
  const fy = v - r0;
  const h00 = data[r0 * cols + c0];
  const h10 = data[r0 * cols + c1];
  const h01 = data[r1 * cols + c0];
  const h11 = data[r1 * cols + c1];
  return (h00 * (1 - fx) + h10 * fx) * (1 - fy) + (h01 * (1 - fx) + h11 * fx) * fy;
}

export async function initElevation(url = "./world/santo_domingo/elevation.bin"): Promise<boolean> {
  try {
    const resp = await fetch(url);
    if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
    const buf = await resp.arrayBuffer();
    const dv = new DataView(buf);
    const magic = dv.getUint32(0, true);
    const ver = dv.getUint32(4, true);
    if (magic !== 0x4d454452 || (ver !== 1 && ver !== 2)) throw new Error("Bad elevation header");

    elevState.version = ver;
    elevState.cols = dv.getUint32(8, true);
    elevState.rows = dv.getUint32(12, true);
    elevState.minX = dv.getFloat32(16, true);
    elevState.maxX = dv.getFloat32(20, true);
    elevState.minZ = dv.getFloat32(24, true);
    elevState.maxZ = dv.getFloat32(28, true);
    const baseCount = elevState.cols * elevState.rows;

    if (ver === 1) {
      elevState.data = new Float32Array(buf, 32, baseCount);
      elevState.hasHi = false;
      elevState.hiData = null;
    } else {
      elevState.hiCols = dv.getUint32(32, true);
      elevState.hiRows = dv.getUint32(36, true);
      elevState.hiMinX = dv.getFloat32(40, true);
      elevState.hiMaxX = dv.getFloat32(44, true);
      elevState.hiMinZ = dv.getFloat32(48, true);
      elevState.hiMaxZ = dv.getFloat32(52, true);
      elevState.data = new Float32Array(buf, 64, baseCount);
      elevState.hiData = new Float32Array(buf, 64 + baseCount * 4, elevState.hiCols * elevState.hiRows);
      elevState.hasHi = elevState.hiData.length > 0;
    }
    elevState.ready = true;
    return true;
  } catch (err) {
    console.warn("[elevation] Using flat fallback:", err);
    elevState.ready = false;
    elevState.data = null;
    elevState.hasHi = false;
    elevState.hiData = null;
    return false;
  }
}

export function isElevationReady(): boolean {
  return elevState.ready;
}

export function getHiResElevationBounds(): {
  ready: boolean;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
} {
  return {
    ready: elevState.ready && elevState.hasHi,
    minX: elevState.hiMinX,
    maxX: elevState.hiMaxX,
    minZ: elevState.hiMinZ,
    maxZ: elevState.hiMaxZ,
  };
}

export function isOpenWaterChannel(x: number, z: number, bankMargin = 0.0): boolean {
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

export function getLandSurfaceY(x: number, z: number): number {
  if (!elevState.ready || !elevState.data) return 2.8;
  let y = sampleBilinearGrid(
    elevState.cols, elevState.rows, elevState.minX, elevState.maxX, elevState.minZ, elevState.maxZ,
    elevState.data, x, z
  );
  if (
    elevState.hasHi && elevState.hiData &&
    x >= elevState.hiMinX && x <= elevState.hiMaxX &&
    z >= elevState.hiMinZ && z <= elevState.hiMaxZ
  ) {
    const hiY = sampleBilinearGrid(
      elevState.hiCols, elevState.hiRows, elevState.hiMinX, elevState.hiMaxX, elevState.hiMinZ, elevState.hiMaxZ,
      elevState.hiData, x, z
    );
    const edgeD = Math.min(x - elevState.hiMinX, elevState.hiMaxX - x, z - elevState.hiMinZ, elevState.hiMaxZ - z);
    const t = Math.max(0, Math.min(1, edgeD / 40.0));
    const smooth = t * t * (3 - 2 * t);
    y = y + (hiY - y) * smooth;
  }
  return Math.max(WATER_Y + 0.5, y);
}

export function getTerrainY(x: number, z: number): number {
  if (isOpenWaterChannel(x, z, 0.0)) return -3.4;
  return getLandSurfaceY(x, z);
}
