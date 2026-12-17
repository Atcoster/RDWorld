import { LANDMARKS } from "../geo/index.ts";
import { buildUrbanOverpasses } from "../bridges/index.ts";
import { registerUrbanOverpasses } from "../terrain/index.ts";
import { ensureGroupBoundsTree } from "./bvhSetup.ts";

export const PARQUE_COLON_LM =
  LANDMARKS.find((lm: any) => lm.id === "parque_colon") || { x: 1677.2, z: -387.4 };

export const EXCLUDING_LANDMARKS = LANDMARKS.filter((lm: any) => lm.exclusionRadius > 0);

export function hash01(n: number): number {
  let x = Math.imul((Math.floor(n) % 4294967296) | 0, 2654435761) >>> 0;
  x ^= x >>> 13;
  x = Math.imul(x, 1274126177) >>> 0;
  x ^= x >>> 16;
  return (x >>> 0) / 4294967296;
}

export function mulberry(seed: number): () => number {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export async function fetchVerifiedOverlays(suppressedIds: Set<number>): Promise<any> {
  try {
    const [ovResp, clResp] = await Promise.all([
      fetch("./world/santo_domingo/verified_overlays.json"),
      fetch("./world/santo_domingo/cleaned_buildings.json").catch(() => null),
    ]);
    const data = ovResp.ok ? await ovResp.json() : {};
    if (Array.isArray(data.suppressedBuildingIds)) {
      for (const id of data.suppressedBuildingIds) suppressedIds.add(Number(id));
    }
    if (clResp && clResp.ok) {
      const cleaned = await clResp.json();
      if (Array.isArray(cleaned?.suppressedIds)) {
        for (const id of cleaned.suppressedIds) suppressedIds.add(Number(id));
      }
      data.cleanedByTile = cleaned?.clippedByTile || null;
    }
    return data;
  } catch {
    return null;
  }
}

export async function fetchEgmFeatures(
  scene: any,
  builtFlagRef: { value: boolean },
  onOverpassesBuilt?: (group: any) => void
): Promise<any> {
  try {
    const resp = await fetch("./world/santo_domingo/egm_features.json");
    if (!resp.ok) return null;
    const data = await resp.json();
    if (Array.isArray(data.overpasses) && data.overpasses.length) {
      registerUrbanOverpasses(data.overpasses);
      if (!builtFlagRef.value) {
        builtFlagRef.value = true;
        const grp = buildUrbanOverpasses(scene, data.overpasses);
        if (grp) {
          ensureGroupBoundsTree(grp);
          onOverpassesBuilt?.(grp);
        }
      }
    }
    return data;
  } catch {
    return null;
  }
}
