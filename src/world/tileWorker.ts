import { parseTileBinary, type ParsedTile } from "./tileBinaryParser.ts";

interface TileDecodeRequest {
  id: number;
  buf: ArrayBuffer;
}

self.onmessage = (ev: MessageEvent<TileDecodeRequest>) => {
  const { id, buf } = ev.data;
  try {
    const tile: ParsedTile = parseTileBinary(new Uint8Array(buf));
    const transfers: Transferable[] = [];
    for (let i = 0; i < tile.roads.length; i++) transfers.push(tile.roads[i].pts.buffer);
    for (let i = 0; i < tile.bldgs.length; i++) transfers.push(tile.bldgs[i].pts.buffer);
    for (let i = 0; i < tile.landuse.length; i++) transfers.push(tile.landuse[i].pts.buffer);
    (self as unknown as DedicatedWorkerGlobalScope).postMessage({ id, tile }, transfers);
  } catch (err) {
    (self as unknown as DedicatedWorkerGlobalScope).postMessage({
      id,
      error: err instanceof Error ? err.message : String(err),
    });
  }
};
