import * as THREE from "three";
import { getPBRMaterials } from "../textures/index.ts";
import { getBridgeDeckY, getBridgeSpecAt, getSurfaceY, isOpenWaterChannel, isWaterSurfaceAt } from "../terrain/index.ts";
import { sampleOverpassesAt } from "../terrain/overpassQuery.ts";
import { OZAMA_CHANNEL_POLYGON, isPointInPolygon, isPointInZonaColonial, resolveRoadOverride } from "../geo/index.ts";
import { isPointInOzamaOrBridgeWorld } from "./polygonUtils.ts";
import { getPropGeo } from "./propFallbackGeo.ts";
import { finalizeInstancedMesh } from "./propInstancing.ts";
import { buildRoadSpatialGrid, isPointInOtherRoad, isSegmentInsideBuilding } from "./roadClearance.ts";
import type { RoadCrossHeights } from "./roadElevation.ts";
import { emitOsmCrossingsAndSignals, emitSegmentLaneMarkings, type SpeedBumpItem } from "./roadMarkings.ts";
import { computeMiteredRoadProfile, subdivideRoadPts, type MiteredRoadProfile } from "./roadMiter.ts";
import { emitRoadJunctionCaps, pushAsphaltShoulderSkirt, pushRoadRibbonQuad, trackRoadEndpoints, type CapBucket } from "./roadRibbon.ts";
import { emitRoadSidewalksAndCurbs } from "./roadSidewalks.ts";
import type { RoadUnionData } from "./roadUnionLoader.ts";
import { addRoadUnionMeshes } from "./roadUnionMesh.ts";
import type { ParsedTile, TileRoad } from "./tileBinaryParser.ts";
import { hash01, type ActiveRoadSeg, type GeomBuf, type IntersectionEntry, type OsmCoordNode, type Ring2D, type RoadSeg, type StrLookupFn } from "./worldTypes.ts";

export const ROAD_STYLE: ReadonlyArray<[number, number, number]> = [
  [0xe0e4ec, 0xffd24a, 3.0], [0xe8ebf2, 0xffc23a, 2.4], [0xedf0f5, 0xe8b83a, 2.0],
  [0xf2f4f8, 0xc8c8c8, 1.4], [0xf7f8fa, 0xa8a8a8, 1.0], [0xf0f2f5, 0x8f8f8f, 0.8],
  [0xc9c0b0, 0x7a6b4f, 0.7], [0xf2f4f7, 0x9a9a9a, 1.0], [0xeef0f4, 0x909090, 0.9],
];

interface Pass2SegMark {
  i: number; ax: number; az: number; bx: number; bz: number; dx: number; dz: number;
  len: number; ux: number; uz: number; w: number; ch: RoadCrossHeights; dist: number; segOnBridgeOrWater: boolean;
}
interface Pass2Road {
  rd: TileRoad; wPts: number[]; prof: MiteredRoadProfile; n: number; baseW: number; sidewalkW: number;
  rawTotalLen: number; totalLen: number; isBridgeFlag: boolean; isOneWay: boolean; roadOff: number; marks: Pass2SegMark[];
}
interface Pass2FootpathSeg {
  roadId: number; isZcSeg: boolean; ax: number; az: number; bx: number; bz: number;
  axL: number; azL: number; axR: number; azR: number; bxL: number; bzL: number; bxR: number; bzR: number;
  wLeft: number; wRight: number; yA: number; yB: number; yAL: number; yAR: number; yBL: number; yBR: number;
  uB: number; v0: number; v1: number; cr: number; cg: number; cb: number;
}
interface Pass2SkirtSeg {
  roadId: number; axL: number; azL: number; axR: number; azR: number;
  bxL: number; bzL: number; bxR: number; bzR: number;
  yAL: number; yAR: number; yBL: number; yBR: number; v0: number; v1: number; cr: number; cg: number; cb: number;
}

function addRoadMesh(parent: THREE.Group, buf: GeomBuf, mat: THREE.Material, receiveShadow: boolean): void {
  if (!buf.pos.length) return;
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(buf.pos, 3));
  if (buf.col) g.setAttribute("color", new THREE.Float32BufferAttribute(buf.col, 3));
  if (buf.uv) g.setAttribute("uv", new THREE.Float32BufferAttribute(buf.uv, 2));
  g.computeVertexNormals();
  const mesh = new THREE.Mesh(g, mat);
  mesh.receiveShadow = receiveShadow;
  parent.add(mesh);
}

function addRawLineMesh(parent: THREE.Group, pos: number[], mat: THREE.Material): void {
  if (!pos.length) return;
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  parent.add(new THREE.Mesh(g, mat));
}

export function buildRoads(
  tile: ParsedTile, ox: number, oz: number, strFn: StrLookupFn,
  osmSignals: OsmCoordNode[], osmCrossings: OsmCoordNode[], overlays: any = null,
  bldgFootprints: Ring2D[] = [], isOnOtherTileRoad: ((wx: number, wz: number, margin: number) => boolean) | null = null,
  roadUnion: RoadUnionData | null = null
): { baseGroup: THREE.Group; detailGroup: THREE.Group; intersections: IntersectionEntry[]; allRoadSegs: RoadSeg[] } {
  const pbr = getPBRMaterials(), hasUnion = Boolean(roadUnion);
  const asp: GeomBuf = { pos: [], col: [], uv: [] }, cobble: GeomBuf = { pos: [], col: [], uv: [] };
  const plazaWalk: GeomBuf = { pos: [], col: [], uv: [] }, whiteMarks: GeomBuf = { pos: [], col: [], uv: null };
  const walk: GeomBuf = { pos: [], col: [], uv: [] }, curb: GeomBuf = { pos: [], col: [], uv: [] };
  const yellowMarks: number[] = [], crosswalks: number[] = [], bumps: SpeedBumpItem[] = [];
  const endpointBuckets = new Map<string, IntersectionEntry>(), capBuckets = new Map<string, CapBucket>();
  const intersections: IntersectionEntry[] = [], c = new THREE.Color();
  const roadSegs: ActiveRoadSeg[] = [], allRoadSegs: RoadSeg[] = [], pass2Roads: Pass2Road[] = [];
  const footpathSegs: Pass2FootpathSeg[] = [], skirtSegs: Pass2SkirtSeg[] = [];
  const verifiedRoadOv = overlays?.roadOverrides || null;

  for (let ri = 0; ri < tile.roads.length; ri++) {
    const rd = tile.roads[ri], rawN = rd.pts.length >> 1;
    if (rawN < 2) continue;
    const st = ROAD_STYLE[rd.cls] || ROAD_STYLE[8];
    c.setHex(st[0]);
    const roadName = rd.nameIdx ? strFn(rd.nameIdx) : "", midPtIdx = (rawN >> 1) * 2;
    const isBridgeFlag = Boolean(rd.flags & 2) || Boolean((rd as any).isBridge);
    const isBridgeOrArterial = rd.cls <= 1 || isBridgeFlag || /puente|avenida|\bav\.|autopista|elevado|t[uú]nel|tunel|malec[oó]n|malecon|caama[nñ]o|puerto|m[eé]xico|george washington/i.test(roadName);
    const isZcRoad = !isBridgeOrArterial && (isPointInZonaColonial(rd.pts[midPtIdx] + ox, rd.pts[midPtIdx + 1] + oz) || isPointInZonaColonial(rd.pts[0] + ox, rd.pts[1] + oz));
    const isOneWay = Boolean(rd.flags & 1);
    const roadOv = resolveRoadOverride(rd.id, roadName, rd.cls, rd.width, isZcRoad, verifiedRoadOv, isOneWay, rd.lanes || 0);
    const isFootpath = rd.cls === 6, w = Math.max(isFootpath ? 1.0 : 1.6, roadOv.width) * 0.5;
    const roadOff = isFootpath ? 0.178 : rd.cls === 0 ? 0.172 : rd.cls === 1 ? 0.168 : rd.cls === 2 ? 0.165 : rd.cls <= 4 ? 0.160 : 0.155;
    const wPts = subdivideRoadPts(rd.pts, ox, oz, 4.0), n = wPts.length >> 1;
    const prof = computeMiteredRoadProfile(wPts, w, roadOff, isBridgeFlag, rd.cls, bldgFootprints);
    trackRoadEndpoints(rd, wPts, n, w, roadOff, isFootpath, isBridgeOrArterial, Boolean(roadOv.isCobble), c, endpointBuckets, capBuckets);

    let rawTotalLen = 0;
    for (let i = 0; i + 1 < rawN; i++) rawTotalLen += Math.hypot(rd.pts[(i + 1) * 2] - rd.pts[i * 2], rd.pts[(i + 1) * 2 + 1] - rd.pts[i * 2 + 1]);
    const marks: Pass2SegMark[] = [];
    let dist = 0, totalLen = 0;

    for (let i = 0; i + 1 < n; i++) {
      const len = prof.segLen[i];
      if (len < 0.05) continue;
      totalLen += len;
      const ax = wPts[i * 2], az = wPts[i * 2 + 1], bx = wPts[(i + 1) * 2], bz = wPts[(i + 1) * 2 + 1];
      if (rd.cls >= 5 && isSegmentInsideBuilding(ax, az, bx, bz, bldgFootprints)) { dist += len; continue; }
      const ux = prof.segUx[i], uz = prof.segUz[i], mx = (ax + bx) * 0.5, mz = (az + bz) * 0.5;
      const segElevated = Boolean(prof.elev[i] || prof.elev[i + 1]);
      if (isFootpath && (isOpenWaterChannel(mx, mz, 0.0) || isOpenWaterChannel(ax, az, 0.0) || isOpenWaterChannel(bx, bz, 0.0) || isPointInOzamaOrBridgeWorld(mx, mz, 2.0))) { dist += len; continue; }
      if (!isFootpath && !segElevated && !isBridgeFlag && (isPointInPolygon(mx, mz, OZAMA_CHANNEL_POLYGON) || (mx >= 1700 && mx <= 2650 && mz <= 600 && isOpenWaterChannel(mx, mz, 0.0)))) { dist += len; continue; }

      const wAL = prof.wL[i], wAR = prof.wR[i], wBL = prof.wL[i + 1], wBR = prof.wR[i + 1];
      const axL = ax + prof.mx[i] * wAL, azL = az + prof.mz[i] * wAL, axR = ax - prof.mx[i] * wAR, azR = az - prof.mz[i] * wAR;
      const bxL = bx + prof.mx[i + 1] * wBL, bzL = bz + prof.mz[i + 1] * wBL, bxR = bx - prof.mx[i + 1] * wBR, bzR = bz - prof.mz[i + 1] * wBR;
      const wLeft = (wAL + wBL) * 0.5, wRight = (wAR + wBR) * 0.5, wEff = (wLeft + wRight) * 0.5, maxW = Math.max(wLeft, wRight);
      const ch: RoadCrossHeights = { yA: prof.yC[i], yB: prof.yC[i + 1], yAL: prof.yL[i], yAR: prof.yR[i], yBL: prof.yL[i + 1], yBR: prof.yR[i + 1], elevated: segElevated };

      allRoadSegs.push({
        ax, az, bx, bz, ux, uz, hw: wEff, effectiveWidth: wEff * 2, isCobble: false, sidewalkW: roadOv.sidewalkW, cls: rd.cls, name: roadName, roadId: rd.id,
        minX: Math.min(ax, bx) - maxW, maxX: Math.max(ax, bx) + maxW, minZ: Math.min(az, bz) - maxW, maxZ: Math.max(az, bz) + maxW,
      });
      const bHit = getBridgeSpecAt(mx, mz, 2.5);
      const onMajorBridgeDeck = Boolean(bHit && (segElevated || bHit.bridge.style === "floating_pontoon") && bHit.along >= 2.0 && bHit.along <= bHit.bridge.len - 2.0);
      const opHit = segElevated ? sampleOverpassesAt(mx, mz, 2.0) : null;
      const onOverpassDeck = Boolean(opHit && opHit.deckY - opHit.groundY > 0.8 && Math.abs(ux * opHit.ux + uz * opHit.uz) >= 0.72);
      const segOnBridgeOrWater = isBridgeFlag || segElevated || isPointInOzamaOrBridgeWorld(mx, mz, 5.0) || isWaterSurfaceAt(mx, mz, 0.5);
      if (rd.cls <= 4) {
        roadSegs.push({ ax, az, bx, bz, ux, uz, w: wEff, cls: rd.cls, isOneWay, roadOff, len });
        if (!onMajorBridgeDeck && !onOverpassDeck) marks.push({ i, ax, az, bx, bz, dx: bx - ax, dz: bz - az, len, ux, uz, w: wEff, ch, dist, segOnBridgeOrWater });
      }
      if (onMajorBridgeDeck || onOverpassDeck) { dist += len; continue; }

      const isZcSeg = !segOnBridgeOrWater && isPointInZonaColonial(mx, mz);
      const isCobble = !isFootpath && !isBridgeOrArterial && !segOnBridgeOrWater && (roadOv.isCobble || (rd.cls >= 2 && rd.cls <= 5 && w <= 3.4 && isZcSeg));
      allRoadSegs[allRoadSegs.length - 1].isCobble = isCobble;
      const isRealBridge = isBridgeFlag || getBridgeDeckY(mx, mz, 0.0) !== null;
      const shade = 0.94 + 0.12 * hash01((rd.id || 0) + i);

      const skipUnionSurf = hasUnion && !segElevated && !isWaterSurfaceAt(mx, mz, 0.5);
      if (isFootpath) {
        const uvDiv = isZcSeg ? 4 : 2.5;
        footpathSegs.push({
          roadId: rd.id, isZcSeg, ax, az, bx, bz, axL, azL, axR, azR, bxL, bzL, bxR, bzR, wLeft, wRight,
          yA: ch.yA, yB: ch.yB, yAL: ch.yAL, yAR: ch.yAR, yBL: ch.yBL, yBR: ch.yBR, uB: (wEff * 2) / uvDiv, v0: dist / uvDiv, v1: (dist + len) / uvDiv,
          cr: isZcSeg ? Math.min(1, 0.98 * shade) : Math.min(1, c.r * 1.18 * shade),
          cg: isZcSeg ? Math.min(1, 0.95 * shade) : Math.min(1, c.g * 1.18 * shade),
          cb: isZcSeg ? Math.min(1, 0.91 * shade) : Math.min(1, c.b * 1.18 * shade),
        });
      } else if (skipUnionSurf) {
        /* rendered by pre-unioned ground mesh */
      } else if (isCobble) {
        pushRoadRibbonQuad(cobble, ax, az, bx, bz, axL, azL, axR, azR, bxL, bzL, bxR, bzR, wLeft, wRight, ch.yA, ch.yB, ch.yAL, ch.yAR, ch.yBL, ch.yBR, (wEff * 2) / 4, dist / 4, (dist + len) / 4, Math.min(1, 0.96 * shade), Math.min(1, 0.93 * shade), Math.min(1, 0.88 * shade));
      } else {
        const v0 = dist / 8, v1 = (dist + len) / 8, cr = Math.min(1, c.r * shade), cg = Math.min(1, c.g * shade), cb = Math.min(1, c.b * shade);
        pushRoadRibbonQuad(asp, ax, az, bx, bz, axL, azL, axR, azR, bxL, bzL, bxR, bzR, wLeft, wRight, ch.yA, ch.yB, ch.yAL, ch.yAR, ch.yBL, ch.yBR, (wEff * 2) / 8, v0, v1, cr, cg, cb);
        if (!isRealBridge && !segElevated && !segOnBridgeOrWater && rd.cls <= 5) skirtSegs.push({ roadId: rd.id, axL, azL, axR, azR, bxL, bzL, bxR, bzR, yAL: ch.yAL, yAR: ch.yAR, yBL: ch.yBL, yBR: ch.yBR, v0, v1, cr, cg, cb });
      }
      dist += len;
    }
    if (rd.cls <= 4) pass2Roads.push({ rd, wPts, prof, n, baseW: w, sidewalkW: roadOv.sidewalkW, rawTotalLen, totalLen, isBridgeFlag, isOneWay, roadOff, marks });
  }

  const roadGrid = buildRoadSpatialGrid(allRoadSegs, 24);
  for (const s of skirtSegs) {
    const lx = (s.axL + s.bxL) * 0.5, lz = (s.azL + s.bzL) * 0.5, rx = (s.axR + s.bxR) * 0.5, rz = (s.azR + s.bzR) * 0.5;
    const emitL = !isPointInOtherRoad(roadGrid, lx, lz, s.roadId, 0.35) && !(isOnOtherTileRoad && isOnOtherTileRoad(lx, lz, 0.25));
    const emitR = !isPointInOtherRoad(roadGrid, rx, rz, s.roadId, 0.35) && !(isOnOtherTileRoad && isOnOtherTileRoad(rx, rz, 0.25));
    if (emitL || emitR) pushAsphaltShoulderSkirt(asp, s.axL, s.azL, s.axR, s.azR, s.bxL, s.bzL, s.bxR, s.bzR, s.yAL, s.yAR, s.yBL, s.yBR, s.v0, s.v1, s.cr, s.cg, s.cb, emitL, emitR);
  }
  for (const f of footpathSegs) {
    const fmx = (f.ax + f.bx) * 0.5, fmz = (f.az + f.bz) * 0.5;
    if (isPointInOtherRoad(roadGrid, fmx, fmz, f.roadId, 0.35) || (isOnOtherTileRoad && isOnOtherTileRoad(fmx, fmz, 0.25))) continue;
    pushRoadRibbonQuad(f.isZcSeg ? plazaWalk : walk, f.ax, f.az, f.bx, f.bz, f.axL, f.azL, f.axR, f.azR, f.bxL, f.bzL, f.bxR, f.bzR, f.wLeft, f.wRight, f.yA, f.yB, f.yAL, f.yAR, f.yBL, f.yBR, f.uB, f.v0, f.v1, f.cr, f.cg, f.cb);
  }
  for (const p of pass2Roads) {
    for (const m of p.marks) emitSegmentLaneMarkings(p.rd, m.i, p.n, m.ax, m.az, m.bx, m.bz, m.dx, m.dz, m.len, m.ux, m.uz, m.w, m.ch, p.roadOff, m.dist, p.rawTotalLen, p.isOneWay, m.segOnBridgeOrWater, whiteMarks, yellowMarks, crosswalks, bumps, roadGrid, isOnOtherTileRoad);
    emitRoadSidewalksAndCurbs(p.rd, p.wPts, p.prof, p.baseW, p.sidewalkW, p.totalLen, p.isBridgeFlag, walk, curb, roadGrid, bldgFootprints, isOnOtherTileRoad);
  }
  emitOsmCrossingsAndSignals(osmCrossings, osmSignals, roadSegs, crosswalks, whiteMarks);
  if (!hasUnion) emitRoadJunctionCaps(capBuckets, cobble, asp);
  for (const b of endpointBuckets.values()) if ((b.count >= 2 && b.minCls <= 2) || (b.count >= 3 && b.minCls <= 3)) intersections.push(b);

  const baseGroup = new THREE.Group(), detailGroup = new THREE.Group();
  if (roadUnion) addRoadUnionMeshes(baseGroup, roadUnion, pbr.asphalt, pbr.cobblestone || pbr.asphalt, ox, oz, tile.ts || 400);
  addRoadMesh(baseGroup, asp, pbr.asphalt, true);
  addRoadMesh(baseGroup, cobble, pbr.cobblestone || pbr.asphalt, true);
  addRoadMesh(baseGroup, whiteMarks, pbr.markings, false);
  addRawLineMesh(baseGroup, yellowMarks, pbr.yellowMarking);
  addRawLineMesh(baseGroup, crosswalks, pbr.crosswalk);
  addRoadMesh(baseGroup, walk, pbr.sidewalk, true);
  addRoadMesh(baseGroup, plazaWalk, pbr.plazaBrick || pbr.sidewalk, true);
  addRoadMesh(baseGroup, curb, pbr.curb, true);
  if (bumps.length) {
    const G = getPropGeo(), im = new THREE.InstancedMesh(G.bump, G.bumpMat, bumps.length), dummy = new THREE.Object3D();
    im.receiveShadow = true;
    for (let i = 0; i < bumps.length; i++) {
      const b = bumps[i]; dummy.position.set(b.x, getSurfaceY(b.x, b.z) + 0.056, b.z);
      dummy.rotation.set(0, b.yaw, 0); dummy.scale.set(b.width, 1, 1); dummy.updateMatrix(); im.setMatrixAt(i, dummy.matrix);
    }
    finalizeInstancedMesh(im); detailGroup.add(im);
  }
  return { baseGroup, detailGroup, intersections, allRoadSegs };
}
