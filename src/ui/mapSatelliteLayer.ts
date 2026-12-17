import { latLonToWorld, worldToLatLon } from "../geo/index.ts";
import type { CityMapTransform } from "./hudTypes.ts";
import { getLang } from "./i18n.ts";

const ESRI_URL = "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile";
const EARTH_CIRC_M = 40075016.686;
const COS_ORIGIN = Math.cos((18.47 * Math.PI) / 180);
const MAX_CACHE = 192;
const MAX_CONCURRENT = 8;
const TIMEOUT_MS = 12000;

interface SatEntry {
  status: "loading" | "ready" | "error";
  img: HTMLImageElement | null;
}

export interface SatLayerDrawResult {
  drawn: number;
  total: number;
  offline: boolean;
}

const tileCache = new Map<string, SatEntry>();
const fetchQueue: Array<() => void> = [];
let activeFetches = 0;

const lonToTileX = (lon: number, z: number) => ((lon + 180) / 360) * Math.pow(2, z);
const latToTileY = (lat: number, z: number) => {
  const rad = (lat * Math.PI) / 180;
  return ((1 - Math.log(Math.tan(rad) + 1 / Math.cos(rad)) / Math.PI) / 2) * Math.pow(2, z);
};
const tileXToLon = (x: number, z: number) => (x / Math.pow(2, z)) * 360 - 180;
const tileYToLat = (y: number, z: number) => {
  const n = Math.PI - (2 * Math.PI * y) / Math.pow(2, z);
  return (180 / Math.PI) * Math.atan(0.5 * (Math.exp(n) - Math.exp(-n)));
};

function pumpQueue(): void {
  while (activeFetches < MAX_CONCURRENT && fetchQueue.length > 0) {
    fetchQueue.shift()?.();
  }
}

function requestSlippyTile(z: number, x: number, y: number, onReady: () => void): SatEntry {
  const key = `${z}/${y}/${x}`;
  const existing = tileCache.get(key);
  if (existing) {
    tileCache.delete(key);
    tileCache.set(key, existing);
    return existing;
  }
  while (tileCache.size >= MAX_CACHE) {
    const oldest = tileCache.keys().next().value;
    if (oldest === undefined) break;
    tileCache.delete(oldest);
  }
  const entry: SatEntry = { status: "loading", img: null };
  tileCache.set(key, entry);
  if (typeof navigator !== "undefined" && navigator.onLine === false) {
    entry.status = "error";
    return entry;
  }

  fetchQueue.push(() => {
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
      if (ok) {
        entry.status = "ready";
        entry.img = img;
        onReady();
      } else {
        entry.status = "error";
      }
      pumpQueue();
    };
    const timer = setTimeout(() => finish(false), TIMEOUT_MS);
    img.onload = () => finish(img.naturalWidth > 0);
    img.onerror = () => finish(false);
    img.src = `${ESRI_URL}/${z}/${y}/${x}`;
  });
  pumpQueue();
  return entry;
}

function drawParentFallback(
  ctx: CanvasRenderingContext2D, z: number, ix: number, iy: number,
  sx0: number, sy0: number, sw: number, sh: number
): boolean {
  for (let dz = 1; dz <= 2; dz++) {
    const pz = z - dz;
    if (pz < 10) break;
    const factor = Math.pow(2, dz);
    const pEntry = tileCache.get(`${pz}/${Math.floor(iy / factor)}/${Math.floor(ix / factor)}`);
    if (pEntry?.status === "ready" && pEntry.img) {
      const iw = pEntry.img.naturalWidth || 256;
      const ih = pEntry.img.naturalHeight || 256;
      ctx.drawImage(
        pEntry.img, ((ix % factor) / factor) * iw, ((iy % factor) / factor) * ih,
        iw / factor, ih / factor, sx0, sy0, sw, sh
      );
      return true;
    }
  }
  return false;
}

export function drawSatelliteOfflineBadge(ctx: CanvasRenderingContext2D, W: number): void {
  const msg = getLang() === "en" ? "Offline · Vector fallback" : "Sin conexión · Vista vectorial";
  ctx.save();
  ctx.font = "600 11px var(--font-sans), sans-serif";
  const pw = ctx.measureText(msg).width + 20;
  const px = Math.round((W - pw) * 0.5);
  const py = 54;
  ctx.fillStyle = "rgba(14, 18, 24, 0.92)";
  ctx.strokeStyle = "rgba(226, 182, 89, 0.55)";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect(px, py, pw, 24, 12);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = "#f8fafc";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(msg, W * 0.5, py + 12);
  ctx.restore();
}

export function drawCityMapSatelliteLayer(
  ctx: CanvasRenderingContext2D, tf: CityMapTransform, W: number, H: number, onTileReady: () => void
): SatLayerDrawResult {
  const nwWorld = tf.fromScreen(0, 0);
  const seWorld = tf.fromScreen(W, H);
  const nw = worldToLatLon(nwWorld.x, nwWorld.z);
  const se = worldToLatLon(seWorld.x, seWorld.z);
  const idealZ = Math.round(Math.log2((tf.scale * EARTH_CIRC_M * COS_ORIGIN) / 256));
  const z = Math.max(12, Math.min(18, idealZ));
  const nTiles = Math.pow(2, z);
  const minIx = Math.floor(lonToTileX(nw.lon, z));
  const maxIx = Math.floor(lonToTileX(se.lon, z));
  const minIy = Math.max(0, Math.floor(latToTileY(nw.lat, z)));
  const maxIy = Math.min(nTiles - 1, Math.floor(latToTileY(se.lat, z)));

  let drawn = 0;
  let total = 0;
  let errors = 0;
  for (let iy = minIy; iy <= maxIy; iy++) {
    const latTop = tileYToLat(iy, z);
    const latBot = tileYToLat(iy + 1, z);
    for (let ix = minIx; ix <= maxIx; ix++) {
      const wx = ((ix % nTiles) + nTiles) % nTiles;
      total++;
      const w0 = latLonToWorld(latTop, tileXToLon(ix, z));
      const w1 = latLonToWorld(latBot, tileXToLon(ix + 1, z));
      const sx0 = tf.toX(w0.x);
      const sy0 = tf.toY(w0.z);
      const sw = tf.toX(w1.x) - sx0 + 0.6;
      const sh = tf.toY(w1.z) - sy0 + 0.6;
      const entry = requestSlippyTile(z, wx, iy, onTileReady);
      if (entry.status === "ready" && entry.img) {
        ctx.drawImage(entry.img, sx0, sy0, sw, sh);
        drawn++;
      } else {
        if (entry.status === "error") errors++;
        if (drawParentFallback(ctx, z, wx, iy, sx0, sy0, sw, sh)) drawn++;
      }
    }
  }
  const navOffline = typeof navigator !== "undefined" && navigator.onLine === false;
  return { drawn, total, offline: navOffline || (total > 0 && errors === total && drawn === 0) };
}
