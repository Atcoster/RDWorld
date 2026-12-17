import * as THREE from "three";
import { getLandSurfaceY } from "../terrain/index.ts";
import { getPBRMaterials, sharedMaterials } from "../textures/index.ts";
import { propLib } from "./propAssets.ts";
import { getPropGeo } from "./propFallbackGeo.ts";
import { buildGLBInstancedGroup } from "./propInstancing.ts";
import { buildProceduralPalms, buildProceduralShadeTrees } from "./vegetation.ts";
import type { PropItem } from "./worldTypes.ts";

export const CAAMANO_MEDIAN_PTS: readonly [number, number][] = [
  [1858.0, -740.0],
  [1829.0, -680.0],
  [1830.0, -640.0],
  [1845.0, -600.0],
  [1866.0, -560.0],
  [1881.2, -522.0],
  [1895.5, -480.0],
  [1926.6, -407.4],
  [1956.3, -326.8],
  [1966.0, -240.0],
];

export const CAAMANO_WEST_CURB_X: readonly [number, number][] = [
  [-740, 1838], [-680, 1814], [-640, 1816], [-600, 1833],
  [-560, 1848], [-522, 1865], [-480, 1882], [-407, 1916], [-327, 1945], [-240, 1955],
];

export const CLIFF_WALL_PTS: readonly [number, number][] = [
  [-740, 1796.5], [-680, 1796.5], [-650, 1801.5], [-620, 1817.0],
  [-590, 1835.0], [-560, 1844.5], [-490, 1874.5], [-410, 1908.5], [-320, 1940.5], [-240, 1948.5],
];

export function interpZTable(table: readonly [number, number][], wz: number): number {
  if (wz <= table[0][0]) return table[0][1];
  for (let i = 0; i + 1 < table.length; i++) {
    const [z0, x0] = table[i];
    const [z1, x1] = table[i + 1];
    if (wz <= z1) {
      const t = (wz - z0) / Math.max(0.01, z1 - z0);
      return x0 + (x1 - x0) * t;
    }
  }
  return table[table.length - 1][1];
}

export function addMedianUtilityPolesAndCones(grp: THREE.Group, tz0: number, tz1: number): void {
  const poleGeo = new THREE.CylinderGeometry(0.14, 0.19, 8.2, 8);
  poleGeo.translate(0, 4.1, 0);
  const poleMat = new THREE.MeshStandardMaterial({ color: 0x9b9a92, roughness: 0.82 });
  const bandGeo = new THREE.CylinderGeometry(0.175, 0.175, 0.42, 8);
  const bandMat = new THREE.MeshStandardMaterial({ color: 0xd98fa3, roughness: 0.6 });
  const darkBandMat = new THREE.MeshStandardMaterial({ color: 0x1b1e22, roughness: 0.6 });

  const polesZ = [-690, -640, -590, -536, -478, -420, -355, -290].filter((z) => z >= tz0 && z < tz1);
  if (polesZ.length) {
    const im = new THREE.InstancedMesh(poleGeo, poleMat, polesZ.length);
    const bandIm = new THREE.InstancedMesh(bandGeo, bandMat, polesZ.length);
    const darkIm = new THREE.InstancedMesh(bandGeo, darkBandMat, polesZ.length);
    const d = new THREE.Object3D();
    polesZ.forEach((wz, idx) => {
      const wx = interpZTable(CAAMANO_MEDIAN_PTS.map(([x, z]) => [z, x]), wz);
      const wy = getLandSurfaceY(wx, wz) + 0.16;
      d.position.set(wx, wy, wz);
      d.rotation.set(0, 0, 0);
      d.scale.setScalar(1);
      d.updateMatrix();
      im.setMatrixAt(idx, d.matrix);
      d.position.set(wx, wy + 2.0, wz);
      d.updateMatrix();
      bandIm.setMatrixAt(idx, d.matrix);
      d.position.set(wx, wy + 1.56, wz);
      d.updateMatrix();
      darkIm.setMatrixAt(idx, d.matrix);
    });
    grp.add(im, bandIm, darkIm);
  }

  if (-645 >= tz0 && -645 < tz1) {
    const bx = 1877.5, bz = -645.0, by = getLandSurfaceY(bx, bz);
    const booth = new THREE.Mesh(
      new THREE.BoxGeometry(3.8, 2.5, 3.8),
      new THREE.MeshStandardMaterial({ color: 0xf1f3f2, roughness: 0.55 })
    );
    booth.position.set(bx, by + 1.25, bz);
    const roof = new THREE.Mesh(
      new THREE.BoxGeometry(4.8, 0.28, 4.8),
      new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.4 })
    );
    roof.position.set(bx, by + 2.75, bz);
    grp.add(booth, roof);
  }
}

export function addCorridorFoliageAndFlag(grp: THREE.Group, tz0: number, tz1: number, tileTx: number): void {
  const pbr = getPBRMaterials();
  const palmItems: PropItem[] = [];
  const oakItems: PropItem[] = [];

  // Slender royal palm clusters along western grassy strip clear of staircase 990002 (z=-552)
  const palmClustersZ = [-665, -630, -598, -524, -492].filter((z) => z >= tz0 && z < tz1);
  for (const wz of palmClustersZ) {
    const curbX = interpZTable(CAAMANO_WEST_CURB_X, wz);
    const wallX = interpZTable(CLIFF_WALL_PTS, wz);
    const span = curbX - wallX;
    if (span < 4.5) continue;
    const cx = wallX + Math.min(8.0, Math.max(3.4, span * 0.42));
    for (let k = 0; k < 3; k++) {
      const rawX = cx + (k - 1) * 1.45;
      const px = Math.min(curbX - 1.5, Math.max(wallX + 2.2, rawX));
      const pz = wz + ((k % 2) * 2 - 1) * 1.25;
      palmItems.push({ x: px, y: getLandSurfaceY(px, pz), z: pz, yaw: k * 1.9, scale: 0.78 + (k % 3) * 0.14 });
    }
  }

  // Real CC0 shade trees crowning the upper cliff park strip (set back >= 6m west of retaining wall)
  const bluffZ = [-515, -490, -462, -434, -405, -376, -345, -312, -280].filter((z) => z >= tz0 && z < tz1);
  for (let i = 0; i < bluffZ.length; i++) {
    const wz = bluffZ[i];
    const wallX = interpZTable(CLIFF_WALL_PTS, wz);
    const tx = wallX - 8.5 - (i % 2) * 4.5, tz = wz;
    oakItems.push({ x: tx, y: getLandSurfaceY(tx, tz), z: tz, yaw: (i * 1.37) % (Math.PI * 2), scale: 1.05 + (i % 3) * 0.12 });
  }

  const useGLB = Boolean(propLib.loaded);
  const G = getPropGeo();
  const shared = sharedMaterials();
  if (palmItems.length) {
    const palms = useGLB
      ? buildGLBInstancedGroup("palm_royal", palmItems, true) || buildProceduralPalms(palmItems, G, shared, 1.0)
      : buildProceduralPalms(palmItems, G, shared, 1.0);
    grp.add(palms);
  }
  if (oakItems.length) {
    const oaks = useGLB
      ? buildGLBInstancedGroup("colonial_tree_oak", oakItems, true) || buildProceduralShadeTrees(oakItems, G, shared, tileTx)
      : buildProceduralShadeTrees(oakItems, G, shared, tileTx);
    grp.add(oaks);
  }

  if (-540 >= tz0 && -540 < tz1) {
    const fx = 1855.0, fz = -540.0, fy = getLandSurfaceY(fx, fz);
    const fp = new THREE.Mesh(
      new THREE.CylinderGeometry(0.05, 0.07, 6.2, 6),
      new THREE.MeshStandardMaterial({ color: 0xd9dde0, metalness: 0.7, roughness: 0.35 })
    );
    fp.position.set(fx, fy + 3.1, fz);
    const flag = new THREE.Mesh(new THREE.PlaneGeometry(1.9, 1.2), pbr.dominicanFlag);
    flag.position.set(fx + 0.95, fy + 5.5, fz);
    grp.add(fp, flag);
  }
}
