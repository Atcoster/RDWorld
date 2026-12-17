import * as THREE from "three";
import type { WorldManager } from "../world/index.ts";

interface LightCandidate {
  x: number;
  y: number;
  z: number;
  d2: number;
}

const POOL_COUNT = 6;
const RESCAN_DIST_SQ = 2.5 * 2.5;

export class NightLightPool {
  private _lights: THREE.PointLight[] = [];
  private _lastScanX = NaN;
  private _lastScanZ = NaN;
  private _lastTileCount = -1;

  constructor(scene: THREE.Scene) {
    for (let i = 0; i < POOL_COUNT; i++) {
      const pl = new THREE.PointLight(0xffc675, 0, 34, 1.45);
      pl.castShadow = false;
      pl.visible = false;
      pl.userData = { keep: true };
      scene.add(pl);
      this._lights.push(pl);
    }
  }

  update(nightFactor: number, px: number, pz: number, world: WorldManager | null | undefined): void {
    const f = Math.max(0, Math.min(1, Number(nightFactor) || 0));
    if (f <= 0.03 || !world) {
      for (let i = 0; i < this._lights.length; i++) {
        this._lights[i].intensity = 0;
        this._lights[i].visible = false;
      }
      return;
    }

    const tileCount = world.tiles.size;
    const dxS = px - this._lastScanX, dzS = pz - this._lastScanZ;
    if (Number.isFinite(dxS) && dxS * dxS + dzS * dzS < RESCAN_DIST_SQ && tileCount === this._lastTileCount) {
      const inten = 28 * f;
      for (let i = 0; i < this._lights.length; i++) {
        if (this._lights[i].visible) this._lights[i].intensity = inten;
      }
      return;
    }

    this._lastScanX = px;
    this._lastScanZ = pz;
    this._lastTileCount = tileCount;

    const best: LightCandidate[] = [];
    const maxR2 = 65 * 65;

    for (const rec of world.tiles.values()) {
      if (px < rec.ox - 65 || px > rec.ox + world.ts + 65 || pz < rec.oz - 65 || pz > rec.oz + world.ts + 65) continue;
      const pd = rec.propData;
      if (!pd) continue;
      const scanArr = (arr: any[] | undefined, hOff: number, armOff: number) => {
        if (!arr) return;
        for (let i = 0; i < arr.length; i++) {
          const it = arr[i];
          if (it._pruned) continue;
          const d2 = (it.x - px) * (it.x - px) + (it.z - pz) * (it.z - pz);
          if (d2 > maxR2) continue;
          const yaw = it.yaw || 0;
          const lx = it.x + Math.sin(yaw) * armOff;
          const lz = it.z + Math.cos(yaw) * armOff;
          const ly = (it.y || 0) + hOff;
          best.push({ x: lx, y: ly, z: lz, d2 });
        }
      };
      scanArr(pd.poles, 6.8, 0.7);
      scanArr(pd.colonialLamps, 3.6, 0.0);
    }

    best.sort((a, b) => a.d2 - b.d2);
    const inten = 28 * f;
    for (let i = 0; i < this._lights.length; i++) {
      const pl = this._lights[i];
      if (i < best.length) {
        pl.position.set(best[i].x, best[i].y, best[i].z);
        pl.intensity = inten;
        pl.visible = true;
      } else {
        pl.intensity = 0;
        pl.visible = false;
      }
    }
  }
}
