import * as THREE from "three";
import { getLandSurfaceY } from "../terrain/index.ts";
import { getPBRMaterials } from "../textures/index.ts";
import { PARQUE_COLON_SPEC } from "../geo/index.ts";
import { distSqPointToSeg, pointInRing } from "./polygonUtils.ts";
import { makeRectCollPoly } from "./spatialIndex.ts";
import type { ParsedTile } from "./tileBinaryParser.ts";
import { PARQUE_COLON_LM, type PropItem, type Ring2D, type RoadSeg } from "./worldTypes.ts";

export function buildParqueColonMonumentAndPlanters(
  tile: ParsedTile,
  ox: number,
  oz: number,
  zcPlazaRings: Ring2D[],
  footprints: Ring2D[],
  allRoadSegs: RoadSeg[] = []
): { group: THREE.Group | null; collPolys: Ring2D[]; historicRailings: PropItem[] } {
  const px = PARQUE_COLON_LM.x;
  const pz = PARQUE_COLON_LM.z;
  if (px < ox || px >= ox + tile.ts || pz < oz || pz >= oz + tile.ts) {
    return { group: null, collPolys: [], historicRailings: [] };
  }

  const group = new THREE.Group();
  group.name = "parque_colon_monument_and_planters";
  const collPolys: Ring2D[] = [];
  const historicRailings: PropItem[] = [];

  const stoneMat = new THREE.MeshStandardMaterial({ color: 0xd9ccb0, roughness: 0.84, metalness: 0.03 });
  const trimStoneMat = new THREE.MeshStandardMaterial({ color: 0xe6dcc4, roughness: 0.78, metalness: 0.04 });
  const bronzeMat = new THREE.MeshStandardMaterial({ color: 0x3b483d, roughness: 0.38, metalness: 0.74 });
  const soilMat = new THREE.MeshStandardMaterial({ color: 0x3b2c20, roughness: 0.94, metalness: 0.0 });
  const shrubMat = new THREE.MeshStandardMaterial({ color: 0x2f6a32, roughness: 0.80, metalness: 0.0 });

  const pcY = getLandSurfaceY(px, pz);

  const addPart = (geo: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y + pcY, z);
    if (rx || ry || rz) m.rotation.set(rx, ry, rz);
    m.castShadow = true;
    m.receiveShadow = true;
    group.add(m);
    return m;
  };

  addPart(new THREE.BoxGeometry(5.2, 0.36, 5.2), stoneMat, px, 0.18, pz);
  addPart(new THREE.BoxGeometry(4.0, 0.42, 4.0), trimStoneMat, px, 0.57, pz);
  addPart(new THREE.BoxGeometry(2.7, 0.44, 2.7), stoneMat, px, 1.00, pz);
  addPart(new THREE.CylinderGeometry(1.05, 1.24, 2.95, 8), trimStoneMat, px, 2.70, pz, 0, Math.PI / 8, 0);
  addPart(new THREE.CylinderGeometry(1.36, 1.12, 0.36, 8), stoneMat, px, 4.35, pz, 0, Math.PI / 8, 0);
  addPart(new THREE.BoxGeometry(0.96, 0.68, 0.10), bronzeMat, px, 2.65, pz + 1.14);
  addPart(new THREE.BoxGeometry(0.96, 0.68, 0.10), bronzeMat, px, 2.65, pz - 1.14);

  addPart(new THREE.CylinderGeometry(0.84, 0.96, 0.36, 10), bronzeMat, px, 4.71, pz);
  addPart(new THREE.CylinderGeometry(0.36, 0.52, 1.48, 10), bronzeMat, px, 5.63, pz);
  addPart(new THREE.CylinderGeometry(0.30, 0.35, 0.58, 10), bronzeMat, px, 6.45, pz);
  addPart(new THREE.SphereGeometry(0.22, 10, 8), bronzeMat, px, 6.95, pz);
  addPart(new THREE.CylinderGeometry(0.08, 0.11, 0.92, 6), bronzeMat, px + 0.32, 6.48, pz + 0.24, 0.55, 0, -0.95);
  addPart(new THREE.CylinderGeometry(0.08, 0.10, 0.72, 6), bronzeMat, px - 0.30, 6.22, pz - 0.05, 0.15, 0, 0.35);
  addPart(new THREE.CylinderGeometry(0.18, 0.28, 0.68, 8), bronzeMat, px - 0.38, 5.05, pz + 0.42);
  addPart(new THREE.SphereGeometry(0.14, 8, 6), bronzeMat, px - 0.38, 5.48, pz + 0.42);

  const pedPoly = makeRectCollPoly(px, pz, 2.75, 2.75);
  if (pedPoly) collPolys.push(pedPoly);

  const isClearOfRoadsAndBuildings = (cx: number, cz: number, clearR: number): boolean => {
    for (let i = 0; i < footprints.length; i++) {
      const fp = footprints[i];
      if (cx >= fp.x0 - clearR && cx <= fp.x1 + clearR && cz >= fp.z0 - clearR && cz <= fp.z1 + clearR) return false;
    }
    for (let s = 0; s < allRoadSegs.length; s++) {
      const seg = allRoadSegs[s];
      const hw = seg.hw + clearR;
      if (distSqPointToSeg(cx, cz, seg.ax, seg.az, seg.bx, seg.bz).d2 < hw * hw) return false;
    }
    if (zcPlazaRings && zcPlazaRings.length) {
      let insidePlaza = false;
      for (let i = 0; i < zcPlazaRings.length; i++) {
        if (pointInRing(cx, cz, zcPlazaRings[i].pts, zcPlazaRings[i].n)) { insidePlaza = true; break; }
      }
      if (!insidePlaza) return false;
    }
    return true;
  };

  const planterOffsets = [[-11.5, -10.5], [11.5, -10.5], [-11.5, 10.5], [11.5, 10.5]];
  const pw = 3.4, pd = 2.4, ph = 0.50, rimT = 0.28;
  for (let i = 0; i < planterOffsets.length; i++) {
    const cx = px + planterOffsets[i][0], cz = pz + planterOffsets[i][1];
    if (!isClearOfRoadsAndBuildings(cx, cz, 2.2)) continue;
    addPart(new THREE.BoxGeometry(pw, ph, rimT), stoneMat, cx, ph * 0.5, cz + pd * 0.5 - rimT * 0.5);
    addPart(new THREE.BoxGeometry(pw, ph, rimT), stoneMat, cx, ph * 0.5, cz - pd * 0.5 + rimT * 0.5);
    addPart(new THREE.BoxGeometry(rimT, ph, pd - rimT * 2), stoneMat, cx - pw * 0.5 + rimT * 0.5, ph * 0.5, cz);
    addPart(new THREE.BoxGeometry(rimT, ph, pd - rimT * 2), stoneMat, cx + pw * 0.5 - rimT * 0.5, ph * 0.5, cz);
    addPart(new THREE.BoxGeometry(pw - rimT * 2, 0.36, pd - rimT * 2), soilMat, cx, 0.18, cz);
    addPart(new THREE.DodecahedronGeometry(0.62, 0), shrubMat, cx - 0.75, 0.72, cz);
    addPart(new THREE.DodecahedronGeometry(0.74, 0), shrubMat, cx + 0.05, 0.82, cz + 0.1);
    addPart(new THREE.DodecahedronGeometry(0.58, 0), shrubMat, cx + 0.78, 0.70, cz - 0.08);
    const pPoly = makeRectCollPoly(cx, cz, pw * 0.5, pd * 0.5);
    if (pPoly) collPolys.push(pPoly);
  }

  const perim = PARQUE_COLON_SPEC.perimeterPolygon;
  const pbr = getPBRMaterials();
  const [p0, p1, p2, p3] = [
    [1622.0, -399.0],
    perim[1],
    perim[2],
    [1624.0, -343.0],
  ];
  const aPos: number[] = [], aCol: number[] = [], aUv: number[] = [];
  const pushApronTri = (ax: number, az: number, bx: number, bz: number, cx: number, cz: number, d = 0): void => {
    if (d < 4 && (Math.hypot(bx - ax, bz - az) > 8 || Math.hypot(cx - bx, cz - bz) > 8 || Math.hypot(ax - cx, az - cz) > 8)) {
      const mx = (ax + bx) * 0.5, mz = (az + bz) * 0.5;
      pushApronTri(ax, az, mx, mz, cx, cz, d + 1);
      pushApronTri(mx, mz, bx, bz, cx, cz, d + 1);
      return;
    }
    aPos.push(ax, getLandSurfaceY(ax, az) + 0.145, az, bx, getLandSurfaceY(bx, bz) + 0.145, bz, cx, getLandSurfaceY(cx, cz) + 0.145, cz);
    for (let k = 0; k < 3; k++) aCol.push(0.95, 0.91, 0.87);
    aUv.push(ax / 4, az / 4, bx / 4, bz / 4, cx / 4, cz / 4);
  };
  pushApronTri(p0[0], p0[1], p1[0], p1[1], p2[0], p2[1]);
  pushApronTri(p0[0], p0[1], p2[0], p2[1], p3[0], p3[1]);
  const aGeo = new THREE.BufferGeometry();
  aGeo.setAttribute("position", new THREE.Float32BufferAttribute(aPos, 3));
  aGeo.setAttribute("color", new THREE.Float32BufferAttribute(aCol, 3));
  aGeo.setAttribute("uv", new THREE.Float32BufferAttribute(aUv, 2));
  aGeo.computeVertexNormals();
  const aMesh = new THREE.Mesh(aGeo, pbr.plazaBrick || pbr.sidewalk);
  aMesh.receiveShadow = true;
  group.add(aMesh);

  const [gap0, gap1] = PARQUE_COLON_SPEC.gateGapFraction;
  const modLen = PARQUE_COLON_SPEC.railingModuleLength || 2.0;
  for (let i = 0; i < perim.length; i++) {
    const [ax, az] = perim[i], [bx, bz] = perim[(i + 1) % perim.length];
    const dx = bx - ax, dz = bz - az, edgeLen = Math.hypot(dx, dz);
    if (edgeLen < modLen * 2) continue;
    const ux = dx / edgeLen, uz = dz / edgeLen;
    const yaw = Math.atan2(ux, uz) + Math.PI * 0.5;
    for (let s = 2.0; s <= edgeLen - 2.0; s += modLen) {
      const frac = s / edgeLen;
      if (frac >= gap0 && frac <= gap1) continue;
      const rx = ax + ux * s, rz = az + uz * s;
      let blocked = false;
      for (let f = 0; f < footprints.length && !blocked; f++) {
        const fp = footprints[f];
        if (rx >= fp.x0 - 0.8 && rx <= fp.x1 + 0.8 && rz >= fp.z0 - 0.8 && rz <= fp.z1 + 0.8) blocked = true;
      }
      for (let rs = 0; rs < allRoadSegs.length && !blocked; rs++) {
        const seg = allRoadSegs[rs];
        if (seg.cls === 6) continue;
        const minD = seg.hw + 0.45;
        if (distSqPointToSeg(rx, rz, seg.ax, seg.az, seg.bx, seg.bz).d2 < minD * minD) blocked = true;
      }
      if (!blocked) historicRailings.push({ x: rx, y: getLandSurfaceY(rx, rz), z: rz, yaw, scale: 1 });
    }
  }
  return { group, collPolys, historicRailings };
}
