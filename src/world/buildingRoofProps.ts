import { pointInRing, triangulateRingXZ } from "./polygonUtils.ts";
import { hash01, type GeomBuf, type Ring2D, type RoofProps } from "./worldTypes.ts";

export function emitBuildingRoofAndProps(
  bId: number,
  ring: Ring2D,
  style: string,
  h: number,
  wallTop: number,
  roofBuf: GeomBuf,
  roofProps: RoofProps
): void {
  const { pts, n } = ring;
  const tone = 0.70 + 0.20 * hash01(bId + 31);
  const warmRoof = style === "colonial" || style === "gazcue";
  const rr = warmRoof ? tone * 1.04 : tone * 0.96;
  const rg = warmRoof ? tone * 0.99 : tone * 0.98;
  const rb = warmRoof ? tone * 0.92 : tone * 1.01;
  const tris = triangulateRingXZ(pts);
  if (tris && tris.length >= 3) {
    for (let k = 0; k + 2 < tris.length; k += 3) {
      const ia = tris[k], ib = tris[k + 1], ic = tris[k + 2];
      const px = pts[ia * 2], pz = pts[ia * 2 + 1];
      const qx = pts[ib * 2], qz = pts[ib * 2 + 1];
      const rx = pts[ic * 2], rz = pts[ic * 2 + 1];
      roofBuf.pos.push(px, wallTop, pz, qx, wallTop, qz, rx, wallTop, rz);
      if (roofBuf.col) roofBuf.col.push(rr, rg, rb, rr, rg, rb, rr, rg, rb);
      if (roofBuf.uv) roofBuf.uv.push(px / 6, pz / 6, qx / 6, qz / 6, rx / 6, rz / 6);
    }
  } else {
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      const px = pts[i * 2], pz = pts[i * 2 + 1];
      const qx = pts[j * 2], qz = pts[j * 2 + 1];
      roofBuf.pos.push(ring.cx, wallTop, ring.cz, px, wallTop, pz, qx, wallTop, qz);
      if (roofBuf.col) roofBuf.col.push(rr, rg, rb, rr, rg, rb, rr, rg, rb);
      if (roofBuf.uv) roofBuf.uv.push(ring.cx / 6, ring.cz / 6, px / 6, pz / 6, qx / 6, qz / 6);
    }
  }

  if (ring.area < 30 || !pointInRing(ring.cx, ring.cz, pts, n)) return;
  const rSpanX = Math.min(4.0, (ring.x1 - ring.x0) * 0.22);
  const rSpanZ = Math.min(4.0, (ring.z1 - ring.z0) * 0.22);
  const yaw = hash01(bId + 613) * Math.PI * 2;
  const tinacoChance = style === "urban_dr" ? 0.52 : style === "gazcue" ? 0.36 : style === "colonial" ? 0.26 : 0.08;
  if (h < 28 && hash01(bId + 907) < tinacoChance && roofProps.tinacos.length < 180) {
    const tx = ring.cx + (hash01(bId + 911) - 0.5) * rSpanX, tz = ring.cz + (hash01(bId + 919) - 0.5) * rSpanZ;
    if (pointInRing(tx, tz, pts, n)) roofProps.tinacos.push({ x: tx, y: wallTop, z: tz, yaw, isBlue: hash01(bId + 929) < 0.62 });
  }
  if (hash01(bId + 1013) < 0.55 && roofProps.acs.length < 220) {
    const ax = ring.cx + (hash01(bId + 1019) - 0.5) * rSpanX, az = ring.cz + (hash01(bId + 1021) - 0.5) * rSpanZ;
    if (pointInRing(ax, az, pts, n)) roofProps.acs.push({ x: ax, y: wallTop, z: az, yaw });
  }
  if (ring.area >= 95 && h >= 7.5 && hash01(bId + 1103) < 0.48 && roofProps.bulkheads.length < 90) {
    roofProps.bulkheads.push({ x: ring.cx, y: wallTop, z: ring.cz, yaw: yaw * 0.25, scale: Math.min(1.5, 0.85 + Math.sqrt(ring.area) * 0.03) });
  }
  if (hash01(bId + 1201) < (style === "modern" && h >= 24 ? 0.45 : 0.22) && roofProps.antennas.length < 100) {
    const antX = ring.cx + (hash01(bId + 1213) - 0.5) * rSpanX, antZ = ring.cz + (hash01(bId + 1217) - 0.5) * rSpanZ;
    if (pointInRing(antX, antZ, pts, n)) {
      roofProps.antennas.push({ x: antX, y: wallTop, z: antZ, yaw, scale: style === "modern" && h >= 24 ? 2.1 : 0.9 + hash01(bId + 1223) * 0.5 });
    }
  }
}
