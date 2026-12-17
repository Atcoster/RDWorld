import * as GeoSD from "../geo/index.ts";
import { isWaterSurfaceAt } from "../terrain/index.ts";
import { getLang } from "../ui/i18n.ts";
import { setAppCameraMode } from "./modeController.ts";
import { loadSavedPlayerPosition, savePlayerPosition } from "./playerPersistence.ts";
import type { AppRuntime, SpawnTarget } from "./types.ts";

function landmarkToSpawn(lm: any): SpawnTarget {
  return {
    id: lm.id,
    name: lm.name,
    x: lm.spawnWorld ? lm.spawnWorld.x : lm.x,
    z: lm.spawnWorld ? lm.spawnWorld.z : lm.z,
    facing: typeof lm.spawnFacing === "number" ? lm.spawnFacing : Math.PI,
    snapToRoad: false,
    isCuratedLandmark: true,
  };
}

function neighborhoodToSpawn(nb: any): SpawnTarget {
  return {
    id: nb.id,
    name: nb.name,
    x: nb.worldCenter.x,
    z: nb.worldCenter.z,
    facing: Math.PI,
    snapToRoad: true,
    isCuratedLandmark: false,
  };
}

export function resolveSpawnTarget(landmarkParam: string | null): SpawnTarget {
  const defaultLm = GeoSD.getLandmarkById("catedral_primada") || GeoSD.LANDMARKS[0];
  if (!landmarkParam) {
    const saved = loadSavedPlayerPosition();
    if (saved) {
      return {
        id: "saved_position",
        name: "Última posición",
        x: saved.x,
        z: saved.z,
        facing: saved.facing,
        snapToRoad: false,
        isCuratedLandmark: false,
      };
    }
    return {
      id: defaultLm.id,
      name: defaultLm.name,
      x: defaultLm.spawnWorld.x,
      z: defaultLm.spawnWorld.z,
      facing: defaultLm.spawnFacing ?? Math.PI,
      snapToRoad: false,
      isCuratedLandmark: true,
    };
  }

  const key = landmarkParam.trim().toLowerCase();
  const lm =
    GeoSD.getLandmarkById(key) ||
    GeoSD.LANDMARKS.find((l: any) => l.name.toLowerCase().includes(key));
  if (lm) return landmarkToSpawn(lm);

  const nb =
    GeoSD.getNeighborhoodById(key) ||
    GeoSD.NEIGHBORHOODS.find((n: any) => n.name.toLowerCase().includes(key));
  if (nb) return neighborhoodToSpawn(nb);

  return {
    id: defaultLm.id,
    name: defaultLm.name,
    x: defaultLm.spawnWorld.x,
    z: defaultLm.spawnWorld.z,
    facing: defaultLm.spawnFacing ?? Math.PI,
    snapToRoad: false,
    isCuratedLandmark: true,
  };
}

export function placePlayerAtWorldPoint(
  rt: AppRuntime,
  x: number,
  z: number,
  opts?: { switchToWalk?: boolean; toast?: string }
): boolean {
  if (!rt.player || !rt.world || !Number.isFinite(x) || !Number.isFinite(z)) return false;
  if (Math.abs(x) > 16000 || Math.abs(z) > 16000) return false;
  const en = getLang() === "en";
  if (isWaterSurfaceAt(x, z, 0.35)) {
    rt.hud?.showToast(en ? "Cannot place on water" : "No puedes colocarte sobre el agua");
    return false;
  }
  if (rt.vehicles?.isDriving?.()) rt.vehicles.tryToggleEnterExit();
  rt.vehicles?.abortCarjack?.();
  if (opts?.switchToWalk && (rt.satellite.satelliteMode || rt.flight.active)) {
    setAppCameraMode(rt, "walk", true);
  }
  const facing = Number.isFinite(rt.player.facing) ? rt.player.facing : Math.PI;
  rt.player.clearMoveTarget?.();
  rt.satellite.resetPan();
  rt.player.teleport(x, z, facing);
  rt.world.update(rt.player.pos.x, rt.player.pos.z);
  rt.world.pump();
  rt.pendingSnap = { x: rt.player.pos.x, z: rt.player.pos.z, facing, snapToRoad: false, tries: 0 };
  savePlayerPosition(rt.player.pos.x, rt.player.pos.z, facing);
  rt.hud?.showToast(opts?.toast || (en ? "Position saved here" : "Posición guardada aquí"));
  return true;
}

export function fastTravelTo(rt: AppRuntime, target: any): void {
  if (!rt.player || !rt.world) return;
  if (target && target.placeAndWalk && Number.isFinite(target.x) && Number.isFinite(target.z)) {
    placePlayerAtWorldPoint(rt, target.x, target.z, { switchToWalk: true });
    return;
  }
  let dest = target;
  if (typeof target === "string") {
    dest = resolveSpawnTarget(target);
  } else if (target && target.raw && target.kind === "landmark") {
    dest = landmarkToSpawn(target.raw);
  } else if (target && target.raw && target.kind === "neighborhood") {
    dest = neighborhoodToSpawn(target.raw);
  } else if (target && target.spawnWorld) {
    dest = landmarkToSpawn(target);
  }

  if (!dest || !Number.isFinite(dest.x) || !Number.isFinite(dest.z)) return;

  const facing = typeof dest.facing === "number" ? dest.facing : Math.PI;
  if (rt.vehicles && typeof rt.vehicles.abortCarjack === "function") rt.vehicles.abortCarjack();
  if (typeof rt.player.clearMoveTarget === "function") rt.player.clearMoveTarget();
  rt.satellite.resetPan();
  rt.player.teleport(dest.x, dest.z, facing);
  rt.world.update(dest.x, dest.z);
  rt.world.pump();
  savePlayerPosition(dest.x, dest.z, facing);

  rt.pendingSnap = {
    x: dest.x,
    z: dest.z,
    facing,
    snapToRoad: Boolean(dest.snapToRoad),
    tries: 0,
  };

  if (rt.hud) {
    rt.hud.showToast(`Viajando a ${dest.name || "Santo Domingo"}`);
  }
}

export function trySettlePendingSnap(rt: AppRuntime): void {
  const snap = rt.pendingSnap;
  if (!snap || !rt.world || !rt.player) return;
  const tx = Math.floor(snap.x / rt.world.ts);
  const tz = Math.floor(snap.z / rt.world.ts);
  const key = rt.world.key(tx, tz);
  if (!rt.world.tiles.has(key)) {
    snap.tries++;
    if (snap.tries > 180) rt.pendingSnap = null;
    return;
  }

  let fx = snap.x;
  let fz = snap.z;
  let facing = snap.facing;

  if (snap.snapToRoad && typeof rt.world.getNearestRoadPoint === "function") {
    const rp = rt.world.getNearestRoadPoint(fx, fz, 160);
    if (rp) {
      fx = rp.x;
      fz = rp.z;
      if (typeof rp.dirX === "number" && typeof rp.dirZ === "number") {
        facing = Math.atan2(rp.dirX, rp.dirZ);
      }
    }
  }

  const [cx, cz] = rt.world.collide(fx, fz, rt.player.radius + 0.35);
  if (Math.hypot(cx - fx, cz - fz) > 0.05) {
    fx = cx;
    fz = cz;
    if (typeof rt.world.getNearestRoadPoint === "function") {
      const rp = rt.world.getNearestRoadPoint(fx, fz, 90);
      if (rp) {
        const [rx, rz] = rt.world.collide(rp.x, rp.z, rt.player.radius + 0.35);
        fx = rx;
        fz = rz;
      }
    }
  }

  if (Math.hypot(fx - rt.player.pos.x, fz - rt.player.pos.z) > 0.25 && rt.player.moving === 0) {
    rt.player.teleport(fx, fz, facing);
    savePlayerPosition(rt.player.pos.x, rt.player.pos.z, facing);
  }
  rt.pendingSnap = null;
}
