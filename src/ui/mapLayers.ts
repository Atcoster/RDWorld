import { LU_COLOR, ROAD_STYLE } from "../world/index.ts";
import type { HudWorldPoint } from "./hudTypes.ts";

export interface MapCullBounds {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export function drawRioOzamaLayer(
  ctx: CanvasRenderingContext2D,
  rioOzama: any[],
  toX: (wx: number) => number,
  toY: (wz: number) => number,
  strokeStyle: string,
  lineWidth: number
): void {
  if (!rioOzama || rioOzama.length < 2) return;
  ctx.save();
  ctx.strokeStyle = strokeStyle;
  ctx.lineWidth = lineWidth;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.beginPath();
  rioOzama.forEach((pt, idx) => {
    const sx = toX(pt.x);
    const sy = toY(pt.z);
    if (idx === 0) ctx.moveTo(sx, sy);
    else ctx.lineTo(sx, sy);
  });
  ctx.stroke();
  ctx.restore();
}

export function drawLanduseLayer(
  ctx: CanvasRenderingContext2D,
  world: any,
  toX: (wx: number) => number,
  toY: (wz: number) => number,
  bounds: MapCullBounds,
  alphaHex: string
): void {
  const ts = world.ts || 400;
  for (const [, rec] of world.tiles) {
    if (rec.ox + ts < bounds.minX || rec.ox > bounds.maxX || rec.oz + ts < bounds.minZ || rec.oz > bounds.maxZ) {
      continue;
    }
    for (const lu of rec.tile.landuse) {
      const n = lu.pts.length / 2;
      if (n < 3) continue;
      const t = world.geo.str(lu.typeIdx);
      const hex = LU_COLOR[t] !== undefined ? LU_COLOR[t] : 0x2f5434;
      ctx.fillStyle = "#" + hex.toString(16).padStart(6, "0") + alphaHex;
      ctx.beginPath();
      ctx.moveTo(toX(lu.pts[0] + rec.ox), toY(lu.pts[1] + rec.oz));
      for (let i = 1; i < n; i++) {
        ctx.lineTo(toX(lu.pts[i * 2] + rec.ox), toY(lu.pts[i * 2 + 1] + rec.oz));
      }
      ctx.closePath();
      ctx.fill();
    }
  }
}

export function drawBuildingsLayer(
  ctx: CanvasRenderingContext2D,
  world: any,
  toX: (wx: number) => number,
  toY: (wz: number) => number,
  bounds: MapCullBounds,
  fillStyle: string,
  cullPerBuilding: boolean
): void {
  const ts = world.ts || 400;
  ctx.fillStyle = fillStyle;
  ctx.beginPath();
  for (const [, rec] of world.tiles) {
    if (rec.ox + ts < bounds.minX || rec.ox > bounds.maxX || rec.oz + ts < bounds.minZ || rec.oz > bounds.maxZ) {
      continue;
    }
    for (const b of rec.tile.bldgs) {
      const n = b.pts.length / 2;
      if (n < 3) continue;
      if (cullPerBuilding) {
        let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
        for (let i = 0; i < n; i++) {
          const ax = b.pts[i * 2] + rec.ox;
          const az = b.pts[i * 2 + 1] + rec.oz;
          if (ax < x0) x0 = ax;
          if (ax > x1) x1 = ax;
          if (az < z0) z0 = az;
          if (az > z1) z1 = az;
        }
        if (x1 < bounds.minX || x0 > bounds.maxX || z1 < bounds.minZ || z0 > bounds.maxZ) continue;
      }
      ctx.moveTo(toX(b.pts[0] + rec.ox), toY(b.pts[1] + rec.oz));
      for (let i = 1; i < n; i++) {
        ctx.lineTo(toX(b.pts[i * 2] + rec.ox), toY(b.pts[i * 2 + 1] + rec.oz));
      }
      ctx.closePath();
    }
  }
  ctx.fill();
}

export function drawRoadsLayer(
  ctx: CanvasRenderingContext2D,
  world: any,
  toX: (wx: number) => number,
  toY: (wz: number) => number,
  bounds: MapCullBounds,
  scale: number,
  opts: { maxCls: number; casing: boolean; widthFactor: number; minWidth: number }
): void {
  const ts = world.ts || 400;
  const paths = ROAD_STYLE.map(() => new Path2D());
  for (const [, rec] of world.tiles) {
    if (rec.ox + ts < bounds.minX || rec.ox > bounds.maxX || rec.oz + ts < bounds.minZ || rec.oz > bounds.maxZ) {
      continue;
    }
    for (const rd of rec.tile.roads) {
      if (rd.cls > opts.maxCls) continue;
      const n = rd.pts.length / 2;
      if (n < 2) continue;
      const pth = paths[Math.min(rd.cls, paths.length - 1)];
      pth.moveTo(toX(rd.pts[0] + rec.ox), toY(rd.pts[1] + rec.oz));
      for (let i = 1; i < n; i++) {
        pth.lineTo(toX(rd.pts[i * 2] + rec.ox), toY(rd.pts[i * 2 + 1] + rec.oz));
      }
    }
  }
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  for (let i = opts.maxCls; i >= 0; i--) {
    const st = ROAD_STYLE[i];
    const wRoad = Math.max(opts.minWidth, st[2] * scale * opts.widthFactor);
    if (opts.casing) {
      ctx.strokeStyle = "rgba(8, 11, 14, 0.72)";
      ctx.lineWidth = wRoad + 2.2;
      ctx.stroke(paths[i]);
    }
    ctx.strokeStyle = "#" + st[1].toString(16).padStart(6, "0");
    ctx.lineWidth = wRoad;
    ctx.stroke(paths[i]);
  }
}

export function drawCoastStroke(
  ctx: CanvasRenderingContext2D,
  coastPts: HudWorldPoint[],
  toX: (wx: number) => number,
  toY: (wz: number) => number,
  strokeStyle: string,
  lineWidth: number
): void {
  ctx.strokeStyle = strokeStyle;
  ctx.lineWidth = lineWidth;
  ctx.beginPath();
  coastPts.forEach((pt, idx) => {
    const sx = toX(pt.x);
    const sy = toY(pt.z);
    if (idx === 0) ctx.moveTo(sx, sy);
    else ctx.lineTo(sx, sy);
  });
  ctx.stroke();
}
