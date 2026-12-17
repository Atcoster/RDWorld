import * as THREE from "three";
import { getLandSurfaceY } from "../terrain/index.ts";
import {
  getPBRMaterials,
  getStyleFacadeMaterials,
  makeStorefrontSignAtlas,
} from "../textures/index.ts";
import { pushQuad } from "./buildingHeightStyle.ts";
import { hash01, type GeomBuf, type ParsedPoiItem, type Ring2D } from "./worldTypes.ts";

export interface CandidateBusiness {
  x: number;
  z: number;
  name: string;
  category: string;
  housenumber: string;
  used: boolean;
}

export interface SignEntry {
  label: string;
  sublabel: string;
  palette: string;
}

export interface FacadeBatch {
  style: string;
  variant: number;
  pos: number[];
  col: number[];
  uv: number[];
}

export function classifySignPalette(category: string, isZonaColonial: boolean): string {
  const cat = String(category || "").toLowerCase();
  if (/cafe|coffee|bakery/.test(cat)) return "cafe";
  if (/restaurant|fast_food|bar|pub/.test(cat)) return "restaurant";
  if (/hotel|hostel|guest_house/.test(cat)) return "hotel";
  if (/pharmacy|clinic|hospital|doctors/.test(cat)) return "pharmacy";
  if (/bank|atm/.test(cat)) return "bank";
  return isZonaColonial ? "colonial" : "shop";
}

export function collectCandidateBusinesses(
  verifiedBizList: any[],
  pois: ParsedPoiItem[]
): CandidateBusiness[] {
  const candidateBiz: CandidateBusiness[] = [];
  const seenBizNames = new Set<string>();
  for (let i = 0; i < verifiedBizList.length; i++) {
    const vb = verifiedBizList[i];
    if (!vb || !vb.name) continue;
    candidateBiz.push({
      x: vb.x, z: vb.z, name: vb.name,
      category: vb.category || "", housenumber: vb.housenumber || "", used: false,
    });
    seenBizNames.add(vb.name);
  }
  for (let i = 0; i < pois.length; i++) {
    const p = pois[i];
    if (!p || !p.name || seenBizNames.has(p.name)) continue;
    if (/restaurant|cafe|bar|shop|supermarket|pharmacy|bank|hotel|mall|bakery|clinic|fast_food/i.test(p.category || p.type || "")) {
      candidateBiz.push({
        x: p.x, z: p.z, name: p.name,
        category: p.category || p.type || "", housenumber: "", used: false,
      });
      seenBizNames.add(p.name);
    }
  }
  return candidateBiz;
}

const AWNING_PALETTE: ReadonlyArray<[number, number, number]> = [
  [0.72, 0.19, 0.15],
  [0.14, 0.40, 0.25],
  [0.78, 0.54, 0.20],
  [0.16, 0.28, 0.48],
  [0.82, 0.76, 0.64],
];

export function emitStorefrontSignAndAwning(
  bId: number, bName: string, bType: string, ring: Ring2D,
  longestEdgeIdx: number, longestEdgeLen: number,
  isZonaColonial: boolean, wantsShopfront: boolean,
  candidateBiz: CandidateBusiness[], signEntries: SignEntry[],
  signBuf: GeomBuf, awningBuf: GeomBuf, awningCountRef: { count: number }
): void {
  const { pts, n } = ring;
  const j = (longestEdgeIdx + 1) % n;
  const ax = pts[longestEdgeIdx * 2], az = pts[longestEdgeIdx * 2 + 1];
  const bx = pts[j * 2], bz = pts[j * 2 + 1];
  const ux = (bx - ax) / longestEdgeLen, uz = (bz - az) / longestEdgeLen;
  const nx = -uz, nz = ux;
  const midX = (ax + bx) * 0.5, midZ = (az + bz) * 0.5;
  const primarySignBaseY = getLandSurfaceY(midX, midZ);

  let matchedBiz: CandidateBusiness | null = null;
  let bestD2 = 15 * 15;
  for (let k = 0; k < candidateBiz.length; k++) {
    const cb = candidateBiz[k];
    if (cb.used) continue;
    const dx = cb.x - midX, dz = cb.z - midZ;
    const d2 = dx * dx + dz * dz;
    if (d2 < bestD2) { bestD2 = d2; matchedBiz = cb; }
  }

  const signLabel = matchedBiz
    ? matchedBiz.name
    : (bName && /commercial|retail|shop|supermarket|hotel|bank|pharmacy|cafe|restaurant/i.test(bType) ? bName : "");

  if (signLabel && signEntries.length < 16) {
    if (matchedBiz) matchedBiz.used = true;
    const slotIdx = signEntries.length;
    signEntries.push({
      label: signLabel,
      sublabel: matchedBiz && matchedBiz.housenumber ? `#${matchedBiz.housenumber}` : "",
      palette: classifySignPalette(matchedBiz ? matchedBiz.category : bType, isZonaColonial),
    });
    const col = slotIdx % 2, row = Math.floor(slotIdx / 2);
    const u0 = col * 0.5 + 0.004, u1 = (col + 1) * 0.5 - 0.004;
    const vTop = 1.0 - row / 8 - 0.004, vBot = 1.0 - (row + 1) / 8 + 0.004;
    const signW = Math.min(3.4, longestEdgeLen * 0.54);
    const sy0 = primarySignBaseY + 3.12, sy1 = sy0 + 0.62;
    const sxA = midX - ux * (signW * 0.5) + nx * 0.14, szA = midZ - uz * (signW * 0.5) + nz * 0.14;
    const sxB = midX + ux * (signW * 0.5) + nx * 0.14, szB = midZ + uz * (signW * 0.5) + nz * 0.14;
    pushQuad(signBuf, sxA, sy0, szA, sxB, sy0, szB, sxB, sy1, szB, sxA, sy1, szA, u0, vBot, u1, vTop, 1, 1, 1);
  }

  if (awningCountRef.count < 22 && ring.area >= 26 && (matchedBiz || wantsShopfront || (isZonaColonial && hash01(bId + 881) < 0.35))) {
    awningCountRef.count++;
    const awW = Math.min(4.2, longestEdgeLen * 0.58), awOut = 1.15;
    const yTop = primarySignBaseY + 2.96, yFront = primarySignBaseY + 2.48;
    const aX0 = midX - ux * (awW * 0.5) + nx * 0.05, aZ0 = midZ - uz * (awW * 0.5) + nz * 0.05;
    const aX1 = midX + ux * (awW * 0.5) + nx * 0.05, aZ1 = midZ + uz * (awW * 0.5) + nz * 0.05;
    const fX0 = aX0 + nx * awOut, fZ0 = aZ0 + nz * awOut;
    const fX1 = aX1 + nx * awOut, fZ1 = aZ1 + nz * awOut;
    const colAw = AWNING_PALETTE[Math.floor(hash01(bId + 997) * AWNING_PALETTE.length)];
    pushQuad(awningBuf, fX0, yFront, fZ0, fX1, yFront, fZ1, aX1, yTop, aZ1, aX0, yTop, aZ0, 0, 0, 1, 1, colAw[0], colAw[1], colAw[2]);
    pushQuad(awningBuf, fX0, yFront - 0.18, fZ0, fX1, yFront - 0.18, fZ1, fX1, yFront, fZ1, fX0, yFront, fZ0, 0, 0, 1, 0.2, colAw[0] * 0.85, colAw[1] * 0.85, colAw[2] * 0.85);
  }
}

function addGeomMesh(
  parent: THREE.Group, buf: GeomBuf, mat: THREE.Material | undefined, castShadow: boolean, receiveShadow: boolean
): void {
  if (!buf.pos.length || !mat) return;
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(buf.pos, 3));
  if (buf.col) g.setAttribute("color", new THREE.Float32BufferAttribute(buf.col, 3));
  if (buf.uv) g.setAttribute("uv", new THREE.Float32BufferAttribute(buf.uv, 2));
  g.computeVertexNormals();
  const mesh = new THREE.Mesh(g, mat);
  mesh.castShadow = castShadow;
  mesh.receiveShadow = receiveShadow;
  parent.add(mesh);
}

export function finalizeBuildingGroups(
  facadeBatches: Map<string, FacadeBatch>, roofBuf: GeomBuf, colonialGroundBuf: GeomBuf,
  flagBuf: GeomBuf, shopBuf: GeomBuf, trimBuf: GeomBuf, railBuf: GeomBuf,
  awningBuf: GeomBuf, signBuf: GeomBuf, signEntries: SignEntry[]
): { baseGroup: THREE.Group; detailGroup: THREE.Group; microGroup: THREE.Group } {
  const pbr = getPBRMaterials();
  const baseGroup = new THREE.Group();
  const detailGroup = new THREE.Group();
  const microGroup = new THREE.Group();

  for (const batch of facadeBatches.values()) {
    const mats = getStyleFacadeMaterials(batch.style);
    addGeomMesh(baseGroup, batch, mats[batch.variant % mats.length], true, true);
  }
  addGeomMesh(baseGroup, roofBuf, pbr.roof, true, true);
  addGeomMesh(baseGroup, colonialGroundBuf, pbr.colonialArcade, true, true);
  addGeomMesh(baseGroup, flagBuf, pbr.dominicanFlag, true, false);
  addGeomMesh(baseGroup, shopBuf, pbr.shopfront, true, true);
  addGeomMesh(baseGroup, trimBuf, pbr.curb, true, true);
  addGeomMesh(detailGroup, railBuf, pbr.balconyRail, false, false);
  addGeomMesh(microGroup, awningBuf, pbr.awningFabric, true, false);

  if (signBuf.pos.length && signEntries.length && typeof document !== "undefined") {
    const atlasTex = makeStorefrontSignAtlas(signEntries);
    const signMat = new THREE.MeshStandardMaterial({ map: atlasTex, roughness: 0.42, metalness: 0.12 });
    addGeomMesh(microGroup, signBuf, signMat, false, false);
  }
  return { baseGroup, detailGroup, microGroup };
}
