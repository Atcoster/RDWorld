import * as THREE from "three";
import { getCoastlineZAtX } from "../geo/index.ts";
import { getPBRMaterials } from "../textures/index.ts";
import { getLandSurfaceY, isWaterSurfaceAt } from "../terrain/index.ts";
import { isPointInZonaColonial } from "../geo/index.ts";
import { extractCleanRing, triangulateRingXZ } from "./polygonUtils.ts";
import type { ParsedTile } from "./tileBinaryParser.ts";
import { hash01, type GeomBuf, type Ring2D, type StrLookupFn } from "./worldTypes.ts";

export const LU_COLOR: Record<string, number> = {
  park: 0x3b7a3f,
  garden: 0x458648,
  grass: 0x4d8442,
  grassland: 0x528244,
  meadow: 0x578c47,
  forest: 0x26582c,
  wood: 0x2b6231,
  scrub: 0x4d733e,
  water: 0x1c6988,
  swimming_pool: 0x2a95b8,
  wetland: 0x2f5f56,
  basin: 0x245676,
  reservoir: 0x1e5c7c,
  beach: 0xc2b083,
  sand: 0xc9b88c,
  pitch: 0x3d8241,
  sports_centre: 0x4b7f4d,
  playground: 0x59854c,
  recreation_ground: 0x467e46,
  cemetery: 0x456343,
  allotments: 0x56783e,
  village_green: 0x457945,
  residential: 0x787970,
  commercial: 0x7f7d76,
  industrial: 0x6f7074,
  retail: 0x827e76,
  construction: 0x8c816d,
  cliff: 0x7d7564,
};

function pushSubdividedTri(
  buf: GeomBuf,
  ax: number, az: number, bx: number, bz: number, cx: number, cz: number,
  yOff: number, uvScale: number, cr: number, cg: number, cb: number,
  maxEdge = 8.5, depth = 0
): void {
  const ab = Math.hypot(bx - ax, bz - az);
  const bc = Math.hypot(cx - bx, cz - bz);
  const ca = Math.hypot(ax - cx, az - cz);
  if (depth < 5 && (ab > maxEdge || bc > maxEdge || ca > maxEdge)) {
    if (ab >= bc && ab >= ca) {
      const mx = (ax + bx) * 0.5, mz = (az + bz) * 0.5;
      pushSubdividedTri(buf, ax, az, mx, mz, cx, cz, yOff, uvScale, cr, cg, cb, maxEdge, depth + 1);
      pushSubdividedTri(buf, mx, mz, bx, bz, cx, cz, yOff, uvScale, cr, cg, cb, maxEdge, depth + 1);
    } else if (bc >= ab && bc >= ca) {
      const mx = (bx + cx) * 0.5, mz = (bz + cz) * 0.5;
      pushSubdividedTri(buf, ax, az, bx, bz, mx, mz, yOff, uvScale, cr, cg, cb, maxEdge, depth + 1);
      pushSubdividedTri(buf, ax, az, mx, mz, cx, cz, yOff, uvScale, cr, cg, cb, maxEdge, depth + 1);
    } else {
      const mx = (cx + ax) * 0.5, mz = (cz + az) * 0.5;
      pushSubdividedTri(buf, ax, az, bx, bz, mx, mz, yOff, uvScale, cr, cg, cb, maxEdge, depth + 1);
      pushSubdividedTri(buf, mx, mz, bx, bz, cx, cz, yOff, uvScale, cr, cg, cb, maxEdge, depth + 1);
    }
    return;
  }
  const ay = getLandSurfaceY(ax, az) + yOff;
  const by = getLandSurfaceY(bx, bz) + yOff;
  const cy = getLandSurfaceY(cx, cz) + yOff;
  buf.pos.push(ax, ay, az, bx, by, bz, cx, cy, cz);
  buf.col?.push(cr, cg, cb, cr, cg, cb, cr, cg, cb);
  buf.uv?.push(ax / uvScale, az / uvScale, bx / uvScale, bz / uvScale, cx / uvScale, cz / uvScale);
}

function addLanduseMesh(parent: THREE.Group, buf: GeomBuf, mat: THREE.Material): void {
  if (!buf.pos.length) return;
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(buf.pos, 3));
  if (buf.col) g.setAttribute("color", new THREE.Float32BufferAttribute(buf.col, 3));
  if (buf.uv) g.setAttribute("uv", new THREE.Float32BufferAttribute(buf.uv, 2));
  g.computeVertexNormals();
  const mesh = new THREE.Mesh(g, mat);
  mesh.receiveShadow = true;
  parent.add(mesh);
}

function emitWaterRing(ring: Ring2D, waterBuf: GeomBuf): void {
  const { pts, n } = ring;
  const tris = triangulateRingXZ(pts);
  const offW = 0.028;
  if (tris && tris.length >= 3) {
    for (let k = 0; k + 2 < tris.length; k += 3) {
      const ia = tris[k], ib = tris[k + 1], ic = tris[k + 2];
      const px = pts[ia * 2], pz = pts[ia * 2 + 1];
      const qx = pts[ib * 2], qz = pts[ib * 2 + 1];
      const rx = pts[ic * 2], rz = pts[ic * 2 + 1];
      waterBuf.pos.push(px, getLandSurfaceY(px, pz) + offW, pz, qx, getLandSurfaceY(qx, qz) + offW, qz, rx, getLandSurfaceY(rx, rz) + offW, rz);
      waterBuf.uv?.push(px / 18, pz / 18, qx / 18, qz / 18, rx / 18, rz / 18);
    }
  } else {
    const cy = getLandSurfaceY(ring.cx, ring.cz) + offW;
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      const px = pts[i * 2], pz = pts[i * 2 + 1];
      const qx = pts[j * 2], qz = pts[j * 2 + 1];
      waterBuf.pos.push(ring.cx, cy, ring.cz, px, getLandSurfaceY(px, pz) + offW, pz, qx, getLandSurfaceY(qx, qz) + offW, qz);
      waterBuf.uv?.push(ring.cx / 18, ring.cz / 18, px / 18, pz / 18, qx / 18, qz / 18);
    }
  }
}

export function buildLanduse(
  tile: ParsedTile, ox: number, oz: number, strFn: StrLookupFn, overlays: any = null
): { group: THREE.Group; zcPlazaRings: Ring2D[] } {
  const pbr = getPBRMaterials();
  const grassBuf: GeomBuf = { pos: [], col: [], uv: [] };
  const plazaBuf: GeomBuf = { pos: [], col: [], uv: [] };
  const padBuf: GeomBuf = { pos: [], col: [], uv: [] };
  const sandBuf: GeomBuf = { pos: [], col: [], uv: [] };
  const waterBuf: GeomBuf = { pos: [], col: null, uv: [] };
  const zcPlazaRings: Ring2D[] = [];
  const c = new THREE.Color();

  const tileWaterOv = overlays?.waterClassifications?.byTile?.[`${tile.tx}_${tile.tz}`] || null;
  const waterByIdx = new Map<number, any>();
  if (Array.isArray(tileWaterOv)) {
    for (let i = 0; i < tileWaterOv.length; i++) waterByIdx.set(tileWaterOv[i].luIndex, tileWaterOv[i]);
  }

  for (let li = 0; li < tile.landuse.length; li++) {
    const lu = tile.landuse[li];
    const ring = extractCleanRing(lu.pts, ox, oz);
    if (!ring) continue;
    const t = strFn(lu.typeIdx);
    const wOv = waterByIdx.get(li) || null;
    const isWaterLu = /^(water|reservoir|wetland|basin|swimming_pool)$/.test(t) || Boolean(wOv);

    if (isWaterLu) {
      if (wOv && wOv.action === "omit_river_channel") continue;
      if (!wOv && /^(water|wetland)$/.test(t)) {
        const inOzamaBand = ring.cx >= 1780 && ring.cx <= 2650 && ring.cz >= -4800 && ring.cz <= 650;
        if (inOzamaBand || ring.cz > getCoastlineZAtX(ring.cx) + 4) continue;
      }
      emitWaterRing(ring, waterBuf);
      continue;
    }

    if (isWaterSurfaceAt(ring.cx, ring.cz, -1.0)) continue;
    const isZcPlaza = /^(park|garden|plaza|recreation_ground)$/.test(t) && isPointInZonaColonial(ring.cx, ring.cz);
    let targetBuf: GeomBuf, uvScale: number, yOff: number;
    if (isZcPlaza) {
      targetBuf = plazaBuf; uvScale = 4; yOff = 0.060;
      const shade = 0.94 + 0.06 * hash01(li * 131 + tile.tx * 17 + tile.tz * 31);
      c.setRGB(shade, shade * 0.96, shade * 0.92);
      zcPlazaRings.push(ring);
    } else if (/^(park|garden|grass|meadow|forest|wood|recreation_ground|village_green|scrub|heath|wetland_grass)$/.test(t)) {
      targetBuf = grassBuf; uvScale = 8; yOff = 0.035;
      c.setHex(LU_COLOR[t] !== undefined ? LU_COLOR[t] : 0x5d8d4a);
    } else if (/^(beach|sand)$/.test(t)) {
      targetBuf = sandBuf; uvScale = 8; yOff = 0.035;
      c.setHex(0xe8dcc2);
    } else {
      targetBuf = padBuf; uvScale = 10; yOff = 0.035;
      c.setHex(LU_COLOR[t] !== undefined ? LU_COLOR[t] : 0xb2aa9a);
    }

    const { pts, n } = ring;
    const tris = triangulateRingXZ(pts);
    if (tris && tris.length >= 3) {
      for (let k = 0; k + 2 < tris.length; k += 3) {
        const ia = tris[k], ib = tris[k + 1], ic = tris[k + 2];
        pushSubdividedTri(targetBuf, pts[ia * 2], pts[ia * 2 + 1], pts[ib * 2], pts[ib * 2 + 1], pts[ic * 2], pts[ic * 2 + 1], yOff, uvScale, c.r, c.g, c.b);
      }
    } else {
      for (let i = 0; i < n; i++) {
        const j = (i + 1) % n;
        pushSubdividedTri(targetBuf, ring.cx, ring.cz, pts[i * 2], pts[i * 2 + 1], pts[j * 2], pts[j * 2 + 1], yOff, uvScale, c.r, c.g, c.b);
      }
    }
  }

  const grp = new THREE.Group();
  addLanduseMesh(grp, grassBuf, pbr.grass);
  addLanduseMesh(grp, padBuf, pbr.urbanPad || pbr.sidewalk);
  addLanduseMesh(grp, sandBuf, pbr.sand || pbr.sidewalk);
  addLanduseMesh(grp, plazaBuf, pbr.plazaBrick || pbr.sidewalk);
  addLanduseMesh(grp, waterBuf, pbr.inlandWater || pbr.water);
  return { group: grp, zcPlazaRings };
}
