import * as THREE from "three";
import { worldToLatLon } from "../geo/index.ts";

export type SatelliteProvider = "esri" | "eox_sentinel2";

const ESRI_URL = "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile";
const EOX_URL = "https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless-2024_3857/default/g";
const MAX_CONCURRENT = 6;
const MAX_LRU_TEXTURES = 48;
const MAX_SLIPPY_CACHE = 48;
const FETCH_TIMEOUT_MS = 12000;

export interface TileSatelliteResult {
  texture: THREE.CanvasTexture;
  isLoaded: () => boolean;
}

interface CacheEntry {
  texture: THREE.CanvasTexture;
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  loaded: boolean;
}

let activeProvider: SatelliteProvider = "esri";
const textureCache = new Map<string, CacheEntry>();
const slippyCache = new Map<string, HTMLImageElement>();
const inFlightSlippy = new Map<string, Promise<HTMLImageElement | null>>();
const fetchQueue: Array<() => void> = [];
let activeFetches = 0;

export function getSatelliteProvider(): SatelliteProvider {
  return activeProvider;
}

export function setSatelliteProvider(provider: SatelliteProvider): SatelliteProvider {
  if (provider !== activeProvider) {
    activeProvider = provider;
    for (const entry of textureCache.values()) entry.texture.dispose();
    textureCache.clear();
    slippyCache.clear();
  }
  return activeProvider;
}

const lonToTileX = (lon: number, z: number): number => ((lon + 180) / 360) * Math.pow(2, z);
const latToTileY = (lat: number, z: number): number => {
  const rad = (lat * Math.PI) / 180;
  return ((1 - Math.log(Math.tan(rad) + 1 / Math.cos(rad)) / Math.PI) / 2) * Math.pow(2, z);
};

function isHiResCoreTile(ox: number, oz: number, ts: number): boolean {
  const cx = ox + ts * 0.5, cz = oz + ts * 0.5;
  return cx >= -1600 && cx <= 3000 && cz >= -2200 && cz <= 800;
}

function isCityCoreTile(ox: number, oz: number, ts: number): boolean {
  const cx = ox + ts * 0.5, cz = oz + ts * 0.5;
  return cx >= -3600 && cx <= 3600 && cz >= -3600 && cz <= 1200;
}

function evictTextureIfFull(): void {
  while (textureCache.size >= MAX_LRU_TEXTURES) {
    const oldest = textureCache.keys().next().value;
    if (oldest === undefined) break;
    const oldEntry = textureCache.get(oldest);
    textureCache.delete(oldest);
    oldEntry?.texture.dispose();
  }
}

function storeSlippyImage(key: string, img: HTMLImageElement): void {
  if (slippyCache.has(key)) slippyCache.delete(key);
  while (slippyCache.size >= MAX_SLIPPY_CACHE) {
    const oldest = slippyCache.keys().next().value;
    if (oldest === undefined) break;
    slippyCache.delete(oldest);
  }
  slippyCache.set(key, img);
}

function pumpQueue(): void {
  while (activeFetches < MAX_CONCURRENT && fetchQueue.length > 0) {
    const next = fetchQueue.shift();
    if (next) next();
  }
}

function fetchSlippyTile(provider: SatelliteProvider, z: number, x: number, y: number): Promise<HTMLImageElement | null> {
  const key = `${provider}/${z}/${y}/${x}`;
  const cached = slippyCache.get(key);
  if (cached) {
    storeSlippyImage(key, cached);
    return Promise.resolve(cached);
  }
  const existing = inFlightSlippy.get(key);
  if (existing) return existing;

  const promise = new Promise<HTMLImageElement | null>((resolve) => {
    const run = () => {
      activeFetches++;
      let settled = false;
      const img = new Image();
      img.crossOrigin = "anonymous";
      img.decoding = "async";
      const finish = (ok: boolean) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        activeFetches = Math.max(0, activeFetches - 1);
        inFlightSlippy.delete(key);
        if (ok) { storeSlippyImage(key, img); resolve(img); } else resolve(null);
        pumpQueue();
      };
      const timer = setTimeout(() => finish(false), FETCH_TIMEOUT_MS);
      img.onload = () => finish(img.naturalWidth > 0);
      img.onerror = () => finish(false);
      img.src = provider === "eox_sentinel2" ? `${EOX_URL}/${z}/${y}/${x}.jpg` : `${ESRI_URL}/${z}/${y}/${x}`;
    };
    fetchQueue.push(run);
    pumpQueue();
  });

  inFlightSlippy.set(key, promise);
  return promise;
}

export function requestTileSatelliteTexture(
  ox: number, oz: number, ts = 400, onReady?: () => void
): TileSatelliteResult {
  const provider = activeProvider;
  const hiCore = isHiResCoreTile(ox, oz, ts);
  const texSize = hiCore ? 1024 : 512;
  const key = `${provider}_${texSize}_${Math.round(ox)}_${Math.round(oz)}_${Math.round(ts)}`;
  const hit = textureCache.get(key);
  if (hit) {
    textureCache.delete(key);
    textureCache.set(key, hit);
    if (hit.loaded && onReady) onReady();
    return { texture: hit.texture, isLoaded: () => hit.loaded };
  }

  evictTextureIfFull();
  const canvas = document.createElement("canvas");
  canvas.width = texSize;
  canvas.height = texSize;
  const ctx = canvas.getContext("2d");
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.ClampToEdgeWrapping;
  texture.wrapT = THREE.ClampToEdgeWrapping;
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;

  const entry: CacheEntry = { texture, canvas, ctx: ctx!, loaded: false };
  textureCache.set(key, entry);
  if (!ctx || (typeof navigator !== "undefined" && navigator.onLine === false)) {
    return { texture, isLoaded: () => false };
  }

  const rawZoom = hiCore ? 17 : isCityCoreTile(ox, oz, ts) ? 16 : 15;
  const zoom = provider === "eox_sentinel2" ? Math.min(14, rawZoom) : rawZoom;
  const nw = worldToLatLon(ox, oz), se = worldToLatLon(ox + ts, oz + ts);
  const tx0 = lonToTileX(nw.lon, zoom), tx1 = lonToTileX(se.lon, zoom);
  const ty0 = latToTileY(nw.lat, zoom), ty1 = latToTileY(se.lat, zoom);
  const spanX = Math.max(1e-6, tx1 - tx0), spanY = Math.max(1e-6, ty1 - ty0);
  const minIx = Math.floor(tx0), maxIx = Math.floor(tx1), minIy = Math.floor(ty0), maxIy = Math.floor(ty1);
  const nTiles = Math.pow(2, zoom);

  const jobs: Array<Promise<{ ix: number; iy: number; img: HTMLImageElement | null }>> = [];
  for (let iy = minIy; iy <= maxIy; iy++) {
    if (iy < 0 || iy >= nTiles) continue;
    for (let ix = minIx; ix <= maxIx; ix++) {
      const wx = ((ix % nTiles) + nTiles) % nTiles;
      jobs.push(fetchSlippyTile(provider, zoom, wx, iy).then((img) => ({ ix, iy, img })));
    }
  }

  void Promise.all(jobs).then((results) => {
    if (!textureCache.has(key)) return;
    let drawn = 0;
    for (let i = 0; i < results.length; i++) {
      const { ix, iy, img } = results[i];
      if (!img) continue;
      const dx = ((ix - tx0) / spanX) * texSize;
      const dy = ((iy - ty0) / spanY) * texSize;
      const dw = (1 / spanX) * texSize;
      const dh = (1 / spanY) * texSize;
      ctx.drawImage(img, dx, dy, dw + 0.75, dh + 0.75);
      drawn++;
    }
    if (drawn > 0) {
      entry.loaded = true;
      texture.needsUpdate = true;
      if (onReady) onReady();
    }
  });

  return { texture, isLoaded: () => entry.loaded };
}

export function getSatelliteCacheCount(): number {
  return textureCache.size;
}
