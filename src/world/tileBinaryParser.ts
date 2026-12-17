export interface TileRoad {
  id: number;
  cls: number;
  flags: number;
  lanes: number;
  ms: number;
  width: number;
  nameIdx: number;
  pts: Float32Array;
}

export interface TileBuilding {
  id: number;
  h: number;
  lv: number;
  typeIdx: number;
  nameIdx: number;
  pts: Float32Array;
}

export interface TilePoi {
  id: number;
  x: number;
  z: number;
  tags: number[];
}

export interface TileLanduse {
  typeIdx: number;
  pts: Float32Array;
}

export interface ParsedTile {
  tx: number;
  tz: number;
  ts: number;
  lat0: number;
  lon0: number;
  roads: TileRoad[];
  bldgs: TileBuilding[];
  pois: TilePoi[];
  landuse: TileLanduse[];
}

export function parseTileBinary(u8: Uint8Array): ParsedTile {
  const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
  let o = 0;
  const u32 = () => { const v = dv.getUint32(o, true); o += 4; return v; };
  const i32 = () => { const v = dv.getInt32(o, true); o += 4; return v; };
  const u64 = () => { const v = Number(dv.getBigUint64(o, true)); o += 8; return v; };
  const u8v = () => dv.getUint8(o++);
  const u16 = () => { const v = dv.getUint16(o, true); o += 2; return v; };
  const f32 = () => { const v = dv.getFloat32(o, true); o += 4; return v; };
  const f64 = () => { const v = dv.getFloat64(o, true); o += 8; return v; };

  const magic = u32();
  const version = u32();
  const tx = i32();
  const tz = i32();
  if (magic !== 0x4c545743 || version !== 1) throw new Error("bad tile header");

  const ts = f64();
  const lat0 = f64();
  const lon0 = f64();
  const nRoads = u32();
  const nBld = u32();
  const nPoi = u32();
  const nLu = u32();

  const roads: TileRoad[] = new Array(nRoads);
  for (let i = 0; i < nRoads; i++) {
    const id = u64();
    const cls = u8v();
    const flags = u8v();
    const lanes = u8v();
    const ms = u16();
    const width = f32();
    const nameIdx = u32();
    const npts = u32();
    const pts = new Float32Array(npts * 2);
    for (let p = 0; p < npts * 2; p++) pts[p] = f32();
    roads[i] = { id, cls, flags, lanes, ms, width, nameIdx, pts };
  }

  const bldgs: TileBuilding[] = new Array(nBld);
  for (let i = 0; i < nBld; i++) {
    const id = u64();
    const h = f32();
    const lv = f32();
    const typeIdx = u32();
    const nameIdx = u32();
    const npts = u32();
    const pts = new Float32Array(npts * 2);
    for (let p = 0; p < npts * 2; p++) pts[p] = f32();
    bldgs[i] = { id, h, lv, typeIdx, nameIdx, pts };
  }

  const pois: TilePoi[] = new Array(nPoi);
  for (let i = 0; i < nPoi; i++) {
    const id = u64();
    const x = f32();
    const z = f32();
    const nt = u16();
    const tags: number[] = new Array(nt * 2);
    for (let t = 0; t < nt * 2; t++) tags[t] = u32();
    pois[i] = { id, x, z, tags };
  }

  const landuse: TileLanduse[] = new Array(nLu);
  for (let i = 0; i < nLu; i++) {
    const typeIdx = u32();
    const npts = u32();
    const pts = new Float32Array(npts * 2);
    for (let p = 0; p < npts * 2; p++) pts[p] = f32();
    landuse[i] = { typeIdx, pts };
  }

  return { tx, tz, ts, lat0, lon0, roads, bldgs, pois, landuse };
}
