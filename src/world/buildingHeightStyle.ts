import { WATER_Y, getLandSurfaceY } from "../terrain/index.ts";
import { WATERFRONT_PROMENADE_SPEC } from "../geo/index.ts";
import type { TileBuilding } from "./tileBinaryParser.ts";
import { hash01, type GeomBuf, type Ring2D } from "./worldTypes.ts";

export interface BuildingHeightOverride {
  height?: number;
  levels?: number;
}

export function resolveBuildingStyleAndHeight(
  b: TileBuilding,
  ring: Ring2D,
  nb: any,
  bType: string,
  heightOverride: BuildingHeightOverride | null = null
): { style: string; h: number } {
  const hRand = hash01(b.id);
  const hRand2 = hash01(b.id + 5381);

  let style = nb ? nb.style : "urban_dr";
  if (/industrial|warehouse|manufacture|hangar/.test(bType)) {
    style = "industrial";
  } else if (/commercial|retail|supermarket|hotel|office/.test(bType)) {
    if (style !== "modern" && style !== "colonial") style = "commercial";
  }

  let h: number;
  if (b.h > 0) {
    h = Math.max(3.2, Math.min(115, b.h));
  } else if (b.lv > 0) {
    h = Math.max(3.2, Math.min(115, b.lv * 3.2));
  } else if (heightOverride && heightOverride.height > 0) {
    h = Math.max(3.2, Math.min(115, heightOverride.height));
  } else if (heightOverride && heightOverride.levels > 0) {
    h = Math.max(3.2, Math.min(115, heightOverride.levels * 3.2));
  } else {
    let minF = nb && nb.minFloors ? nb.minFloors : 1;
    let maxF = nb && nb.maxFloors ? nb.maxFloors : 4;

    if (/shed|kiosk|garage|carport|roof/.test(bType) || ring.area < 48) {
      minF = 1;
      maxF = 1.5;
    } else if (/house|bungalow|detached|semidetached_house|terrace/.test(bType)) {
      minF = 1;
      maxF = style === "colonial" ? 2.5 : 2.2;
    } else if (/church|chapel/.test(bType)) {
      minF = 3;
      maxF = 4.5;
    } else if (/school|college|hospital|public|civic|university/.test(bType)) {
      minF = 2.5;
      maxF = 5;
    } else if (style === "modern") {
      if (ring.area > 340) {
        minF = Math.max(6, minF);
        maxF = Math.min(24, maxF);
      } else if (ring.area > 160) {
        minF = 4;
        maxF = Math.min(14, maxF);
      } else {
        minF = 2;
        maxF = 6;
      }
    }

    const t = style === "modern" && maxF >= 12 ? Math.pow(hRand, 1.35) : hRand;
    const floors = minF + t * Math.max(0.5, maxF - minF);
    const floorH = style === "colonial" ? 3.55 : style === "modern" ? 3.25 : 3.05;
    h = floors * floorH * (0.94 + 0.12 * hRand2);
  }

  return { style, h };
}

export function pushQuad(
  buf: GeomBuf,
  ax: number, ay: number, az: number,
  bx: number, by: number, bz: number,
  cx: number, cy: number, cz: number,
  dx: number, dy: number, dz: number,
  u0: number, v0: number, u1: number, v1: number,
  r: number, g: number, b: number
): void {
  buf.pos.push(
    ax, ay, az, bx, by, bz, cx, cy, cz,
    ax, ay, az, cx, cy, cz, dx, dy, dz
  );
  if (buf.col) {
    for (let k = 0; k < 6; k++) buf.col.push(r, g, b);
  }
  if (buf.uv) {
    buf.uv.push(u0, v0, u1, v0, u1, v1, u0, v0, u1, v1, u0, v1);
  }
}

export function pushQuadAO(
  buf: GeomBuf,
  ax: number, ay: number, az: number,
  bx: number, by: number, bz: number,
  cx: number, cy: number, cz: number,
  dx: number, dy: number, dz: number,
  u0: number, v0: number, u1: number, v1: number,
  r: number, g: number, b: number,
  botShade = 0.76,
  topShade = 1.0
): void {
  buf.pos.push(
    ax, ay, az, bx, by, bz, cx, cy, cz,
    ax, ay, az, cx, cy, cz, dx, dy, dz
  );
  if (buf.col) {
    const rb = r * botShade, gb = g * botShade, bb = b * botShade;
    const rt = r * topShade, gt = g * topShade, bt = b * topShade;
    buf.col.push(
      rb, gb, bb, rb, gb, bb, rt, gt, bt,
      rb, gb, bb, rt, gt, bt, rt, gt, bt
    );
  }
  if (buf.uv) {
    buf.uv.push(u0, v0, u1, v0, u1, v1, u0, v0, u1, v1, u0, v1);
  }
}

export function pushBox(
  buf: GeomBuf,
  cx: number, cy: number, cz: number,
  sx: number, sy: number, sz: number,
  ux: number, uz: number, nx: number, nz: number,
  r: number, g: number, b: number,
  withUV = true
): void {
  const hu = sx * 0.5;
  const hy = sy * 0.5;
  const hn = sz * 0.5;
  const y0 = cy - hy;
  const y1 = cy + hy;

  const p00x = cx - ux * hu - nx * hn, p00z = cz - uz * hu - nz * hn;
  const p10x = cx + ux * hu - nx * hn, p10z = cz + uz * hu - nz * hn;
  const p11x = cx + ux * hu + nx * hn, p11z = cz + uz * hu + nz * hn;
  const p01x = cx - ux * hu + nx * hn, p01z = cz - uz * hu + nz * hn;

  const tmp: GeomBuf = { pos: buf.pos, col: buf.col, uv: withUV ? buf.uv : null };
  pushQuad(tmp, p01x, y0, p01z, p11x, y0, p11z, p11x, y1, p11z, p01x, y1, p01z, 0, 0, sx / 2, sy / 2, r, g, b);
  pushQuad(tmp, p10x, y0, p10z, p00x, y0, p00z, p00x, y1, p00z, p10x, y1, p10z, 0, 0, sx / 2, sy / 2, r, g, b);
  pushQuad(tmp, p11x, y0, p11z, p10x, y0, p10z, p10x, y1, p10z, p11x, y1, p11z, 0, 0, sz / 2, sy / 2, r, g, b);
  pushQuad(tmp, p00x, y0, p00z, p01x, y0, p01z, p01x, y1, p01z, p00x, y1, p00z, 0, 0, sz / 2, sy / 2, r, g, b);
  pushQuad(tmp, p00x, y1, p00z, p01x, y1, p01z, p11x, y1, p11z, p10x, y1, p10z, 0, 0, sx / 2, sz / 2, r, g, b);
  pushQuad(tmp, p00x, y0, p00z, p10x, y0, p10z, p11x, y0, p11z, p01x, y0, p01z, 0, 0, sx / 2, sz / 2, r, g, b);
}

export function emitWaterfrontPromenade(trimBuf: GeomBuf): void {
  const spine = WATERFRONT_PROMENADE_SPEC.spine;
  const lo = WATERFRONT_PROMENADE_SPEC.lowerTier;
  const hi = WATERFRONT_PROMENADE_SPEC.upperCurb;
  for (let i = 0; i + 1 < spine.length; i++) {
    const [ax, az] = spine[i];
    const [bx, bz] = spine[i + 1];
    const dx = bx - ax;
    const dz = bz - az;
    const len = Math.hypot(dx, dz);
    if (len < 0.2) continue;
    const ux = dx / len;
    const uz = dz / len;
    const nx = -uz;
    const nz = ux;
    const cx = (ax + bx) * 0.5;
    const cz = (az + bz) * 0.5;
    const baseY = getLandSurfaceY(cx, cz);
    const loBot = WATER_Y - 2.0;
    const loTop = baseY + lo.maxY;
    const hiBot = baseY + hi.minY;
    const hiTop = baseY + hi.maxY;
    pushBox(
      trimBuf, cx, (loBot + loTop) * 0.5, cz,
      len + 0.4, loTop - loBot, lo.width, ux, uz, nx, nz,
      0.86, 0.82, 0.74, true
    );
    pushBox(
      trimBuf, cx - nx * (lo.width * 0.34), (hiBot + hiTop) * 0.5, cz - nz * (lo.width * 0.34),
      len + 0.3, hiTop - hiBot, hi.width, ux, uz, nx, nz,
      0.90, 0.86, 0.78, true
    );
  }
}
