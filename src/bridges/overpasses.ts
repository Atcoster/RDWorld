import * as THREE from "three";
import { getLandSurfaceY } from "../terrain/index.ts";
import {
  appendBridgeLaneDashes,
  makeMeshFromBuf,
  pushOrientedBox,
  pushQuad,
  type GeometryBuffer,
  type Vec3,
} from "./geometryHelpers.ts";

export interface UrbanOverpassInput {
  ax?: number;
  az?: number;
  bx?: number;
  bz?: number;
  pts?: ReadonlyArray<readonly [number, number]>;
  halfWid?: number;
  rampMeters?: number;
  deckHeightAboveGround?: number;
}

interface OverpassStation {
  wx: number;
  wz: number;
  ux: number;
  uz: number;
  rx: number;
  rz: number;
  yTop: number;
  yBot: number;
  gY: number;
  smooth: number;
  bh: number;
}

function pushStationPrism(
  buf: GeometryBuffer,
  d0: OverpassStation,
  d1: OverpassStation,
  lat0: number,
  lat1: number,
  yBot0: number,
  yTop0: number,
  yBot1: number,
  yTop1: number,
  r: number,
  g: number,
  b: number
): void {
  const aLb: Vec3 = [d0.wx + d0.rx * lat0, yBot0, d0.wz + d0.rz * lat0];
  const aRb: Vec3 = [d0.wx + d0.rx * lat1, yBot0, d0.wz + d0.rz * lat1];
  const bLb: Vec3 = [d1.wx + d1.rx * lat0, yBot1, d1.wz + d1.rz * lat0];
  const bRb: Vec3 = [d1.wx + d1.rx * lat1, yBot1, d1.wz + d1.rz * lat1];
  const aLt: Vec3 = [d0.wx + d0.rx * lat0, yTop0, d0.wz + d0.rz * lat0];
  const aRt: Vec3 = [d0.wx + d0.rx * lat1, yTop0, d0.wz + d0.rz * lat1];
  const bLt: Vec3 = [d1.wx + d1.rx * lat0, yTop1, d1.wz + d1.rz * lat0];
  const bRt: Vec3 = [d1.wx + d1.rx * lat1, yTop1, d1.wz + d1.rz * lat1];
  const nLx = -(d0.rx + d1.rx) * 0.5;
  const nLz = -(d0.rz + d1.rz) * 0.5;
  pushQuad(buf, aLt, bLt, bRt, aRt, [0, 1, 0], r, g, b);
  pushQuad(buf, aRb, aLb, bLb, bRb, [0, -1, 0], r * 0.75, g * 0.75, b * 0.75);
  pushQuad(buf, aLb, bLb, bLt, aLt, [nLx, 0, nLz], r * 0.90, g * 0.90, b * 0.90);
  pushQuad(buf, aRb, aRt, bRt, bRb, [-nLx, 0, -nLz], r * 0.90, g * 0.90, b * 0.90);
}

function buildStations(o: UrbanOverpassInput): { stations: OverpassStation[]; len: number; rampM: number } | null {
  const rawPts =
    Array.isArray(o.pts) && o.pts.length >= 2
      ? o.pts.filter((p) => Number.isFinite(p?.[0]) && Number.isFinite(p?.[1]))
      : Number.isFinite(o.ax) && Number.isFinite(o.az) && Number.isFinite(o.bx) && Number.isFinite(o.bz)
        ? ([[o.ax!, o.az!], [o.bx!, o.bz!]] as const)
        : [];
  if (rawPts.length < 2) return null;

  const dense: Array<[number, number]> = [[rawPts[0][0], rawPts[0][1]]];
  for (let i = 0; i + 1 < rawPts.length; i++) {
    const ax = rawPts[i][0], az = rawPts[i][1], bx = rawPts[i + 1][0], bz = rawPts[i + 1][1];
    const segLen = Math.hypot(bx - ax, bz - az);
    if (segLen < 0.5) continue;
    const steps = Math.max(1, Math.ceil(segLen / 12.0));
    for (let s = 1; s <= steps; s++) {
      const t = s / steps;
      dense.push([ax + (bx - ax) * t, az + (bz - az) * t]);
    }
  }
  if (dense.length < 2) return null;

  const cumS: number[] = [0];
  for (let i = 0; i + 1 < dense.length; i++) {
    cumS.push(cumS[i] + Math.hypot(dense[i + 1][0] - dense[i][0], dense[i + 1][1] - dense[i][1]));
  }
  const len = cumS[cumS.length - 1];
  if (len < 20) return null;

  const rampM = Math.min(o.rampMeters || 62.0, len * 0.42);
  const deckH = o.deckHeightAboveGround || 5.6;
  const stations: OverpassStation[] = [];

  for (let i = 0; i < dense.length; i++) {
    const pPrev = dense[Math.max(0, i - 1)];
    const pNext = dense[Math.min(dense.length - 1, i + 1)];
    const dx = pNext[0] - pPrev[0], dz = pNext[1] - pPrev[1];
    const tl = Math.hypot(dx, dz) || 1;
    const ux = dx / tl, uz = dz / tl;
    const s = cumS[i];
    const dEdge = Math.min(s, len - s);
    const u = dEdge >= rampM ? 1 : Math.max(0, Math.min(1, dEdge / Math.max(1, rampM)));
    const smooth = u * u * (3 - 2 * u);
    const gY = getLandSurfaceY(dense[i][0], dense[i][1]);
    const yTop = gY + 0.135 + deckH * smooth;
    const thick = smooth <= 0.2 ? 0.16 + smooth * 1.2 : 0.40 + 1.0 * smooth;
    const bh = dEdge < 14.0 ? 0.84 * Math.max(0, (dEdge - 3.0) / 11.0) : 0.84;
    stations.push({ wx: dense[i][0], wz: dense[i][1], ux, uz, rx: -uz, rz: ux, yTop, yBot: yTop - thick, gY, smooth, bh });
  }
  return { stations, len, rampM };
}

export function buildUrbanOverpasses(
  scene?: THREE.Scene | null,
  overpasses: readonly UrbanOverpassInput[] = []
): THREE.Group | null {
  if (!Array.isArray(overpasses) || !overpasses.length) return null;
  const group = new THREE.Group();
  group.name = "UrbanOverpassesGroup";
  group.userData = { keep: true };

  const deckBuf: GeometryBuffer = { pos: [], col: [] };
  const concBuf: GeometryBuffer = { pos: [], col: [] };
  const markBuf: GeometryBuffer = { pos: [], col: [] };

  for (let oi = 0; oi < overpasses.length; oi++) {
    const o = overpasses[oi];
    const built = buildStations(o);
    if (!built) continue;
    const { stations } = built;
    const halfW = o.halfWid || 7.5;

    for (let i = 0; i + 1 < stations.length; i++) {
      const d0 = stations[i], d1 = stations[i + 1];
      pushStationPrism(deckBuf, d0, d1, -halfW, halfW, d0.yTop - 0.14, d0.yTop, d1.yTop - 0.14, d1.yTop, 0.27, 0.28, 0.31);
      pushStationPrism(concBuf, d0, d1, -halfW + 0.35, halfW - 0.35, d0.yBot, d0.yTop - 0.14, d1.yBot, d1.yTop - 0.14, 0.78, 0.77, 0.73);
      if (d0.bh > 0.02 || d1.bh > 0.02) {
        pushStationPrism(concBuf, d0, d1, -halfW - 0.26, -halfW + 0.12, d0.yTop - 0.14, d0.yTop + d0.bh, d1.yTop - 0.14, d1.yTop + d1.bh, 0.84, 0.83, 0.79);
        pushStationPrism(concBuf, d0, d1, halfW - 0.12, halfW + 0.26, d0.yTop - 0.14, d0.yTop + d0.bh, d1.yTop - 0.14, d1.yTop + d1.bh, 0.84, 0.83, 0.79);
      }
      if (Math.hypot(d1.wx - d0.wx, d1.wz - d0.wz) >= 4.0) {
        appendBridgeLaneDashes(markBuf, [d0.wx, d0.wz], [d1.wx, d1.wz], (d0.rx + d1.rx) * 0.5, (d0.rz + d1.rz) * 0.5, d0.yTop, d1.yTop, Math.max(3.5, halfW - 0.9));
      }
    }

    let accDist = 0;
    let nextPier = 26.0;
    for (let i = 1; i + 1 < stations.length; i++) {
      accDist += Math.hypot(stations[i].wx - stations[i - 1].wx, stations[i].wz - stations[i - 1].wz);
      const d = stations[i];
      if (accDist < nextPier || d.yTop - d.gY < 2.8) continue;
      nextPier = accDist + 26.0;
      const capBot = d.yBot - 0.95;
      pushOrientedBox(concBuf, d.wx, d.gY - 2.0, d.wz, d.ux, d.uz, d.rx, d.rz, 1.85, Math.min(6.4, halfW * 0.82), capBot, 0.75, 0.74, 0.70);
      pushOrientedBox(concBuf, d.wx, capBot, d.wz, d.ux, d.uz, d.rx, d.rz, 2.2, halfW * 1.64, d.yBot + 0.04, 0.80, 0.79, 0.75);
    }
  }

  const dMesh = makeMeshFromBuf(deckBuf, 0.88, 0.02, "UrbanOverpassesDeck");
  if (dMesh) group.add(dMesh);
  const cMesh = makeMeshFromBuf(concBuf, 0.84, 0.04, "UrbanOverpassesConcrete");
  if (cMesh) group.add(cMesh);
  const mMesh = makeMeshFromBuf(markBuf, 0.72, 0.02, "UrbanOverpassesMarkings");
  if (mMesh) group.add(mMesh);

  if (scene) scene.add(group);
  return group;
}
