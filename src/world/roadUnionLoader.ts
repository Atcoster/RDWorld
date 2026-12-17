export interface RoadUnionData {
  aspVerts: Float32Array;
  aspTris: Uint32Array;
  cobVerts: Float32Array;
  cobTris: Uint32Array;
  edgeSegs: Float32Array;
}

let indexSetPromise: Promise<Set<string> | null> | null = null;

function ensureIndexSet(baseUrl: string): Promise<Set<string> | null> {
  if (!indexSetPromise) {
    indexSetPromise = fetch(`${baseUrl}road_unions/index.json`)
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => (Array.isArray(data?.tiles) ? new Set<string>(data.tiles) : null))
      .catch(() => null);
  }
  return indexSetPromise;
}

export function parseRoadUnionBinary(buf: ArrayBuffer): RoadUnionData | null {
  if (buf.byteLength < 28) return null;
  const dv = new DataView(buf);
  const magic = dv.getUint32(0, true);
  const ver = dv.getUint32(4, true);
  if (magic !== 0x55524452 || ver !== 1) return null;

  const aspV = dv.getUint32(8, true);
  const aspT = dv.getUint32(12, true);
  const cobV = dv.getUint32(16, true);
  const cobT = dv.getUint32(20, true);
  const edgeC = dv.getUint32(24, true);

  let off = 28;
  const aspVerts = new Float32Array(buf, off, aspV * 2); off += aspV * 8;
  const aspTris = new Uint32Array(buf, off, aspT * 3); off += aspT * 12;
  const cobVerts = new Float32Array(buf, off, cobV * 2); off += cobV * 8;
  const cobTris = new Uint32Array(buf, off, cobT * 3); off += cobT * 12;
  const edgeSegs = new Float32Array(buf, off, edgeC * 4);
  return { aspVerts, aspTris, cobVerts, cobTris, edgeSegs };
}

export async function loadRoadUnion(baseUrl: string, tx: number, tz: number): Promise<RoadUnionData | null> {
  const key = `${tx}_${tz}`;
  const indexSet = await ensureIndexSet(baseUrl);
  if (indexSet && !indexSet.has(key)) return null;
  try {
    const r = await fetch(`${baseUrl}road_unions/ru_${key}.bin`);
    if (!r.ok) return null;
    return parseRoadUnionBinary(await r.arrayBuffer());
  } catch {
    return null;
  }
}
