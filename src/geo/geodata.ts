import { decodeTileInWorker } from "../world/tileWorkerClient.ts";
import type { ParsedTile } from "../world/tileBinaryParser.ts";
import type { GeoManifest } from "./types.ts";

function decodeStrings(buf: ArrayBuffer): string[] {
  const dv = new DataView(buf);
  const n = dv.getUint32(0, true);
  const out: string[] = new Array(n);
  const td = new TextDecoder();
  let off = 4;
  for (let i = 0; i < n; i++) {
    const len = dv.getUint32(off, true);
    off += 4;
    out[i] = td.decode(new Uint8Array(buf, off, len));
    off += len;
  }
  return out;
}

export class GeoData {
  baseUrl: string;
  strings: string[];
  manifest: GeoManifest | null;
  _tileSet: Set<string> | null;

  constructor(baseUrl: string) {
    this.baseUrl = baseUrl;
    this.strings = [];
    this.manifest = null;
    this._tileSet = null;
  }

  async init(): Promise<GeoManifest> {
    this.manifest = (await (await fetch(this.baseUrl + "manifest.json")).json()) as GeoManifest;
    this._tileSet = Array.isArray(this.manifest?.existingTiles)
      ? new Set(this.manifest.existingTiles)
      : null;
    const sb = await (await fetch(this.baseUrl + "strings.bin")).arrayBuffer();
    this.strings = decodeStrings(sb);
    return this.manifest;
  }

  str(i: number): string {
    return i > 0 ? this.strings[i] || "" : "";
  }

  async loadTile(tx: number, tz: number): Promise<ParsedTile | null> {
    if (this._tileSet && !this._tileSet.has(`${tx}_${tz}`)) return null;
    try {
      const r = await fetch(this.baseUrl + "tile_" + tx + "_" + tz + ".bin");
      if (!r.ok) return null;
      return await decodeTileInWorker(await r.arrayBuffer());
    } catch {
      return null;
    }
  }
}
