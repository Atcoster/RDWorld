import * as GeoSD from "../geo/index.ts";
import { isWaterSurfaceAt } from "../terrain/index.ts";
import { getLang } from "../ui/i18n.ts";
import { WorldContextMenu } from "../ui/worldContextMenu.ts";
import type { AppRuntime } from "./types.ts";

export const SAVED_PLAYER_POS_KEY = "rdw_saved_player_pos_v1";

export interface SavedPlayerPos {
  x: number;
  z: number;
  facing: number;
  savedAt: number;
}

export function savePlayerPosition(x: number, z: number, facing: number): boolean {
  if (!Number.isFinite(x) || !Number.isFinite(z)) return false;
  if (Math.abs(x) > 16000 || Math.abs(z) > 16000) return false;
  if (isWaterSurfaceAt(x, z, 0.25)) return false;
  if (typeof window === "undefined" || !window.localStorage) return false;
  try {
    const payload: SavedPlayerPos = {
      x: Math.round(x * 100) / 100,
      z: Math.round(z * 100) / 100,
      facing: Number.isFinite(facing) ? facing : Math.PI,
      savedAt: Date.now(),
    };
    window.localStorage.setItem(SAVED_PLAYER_POS_KEY, JSON.stringify(payload));
    return true;
  } catch {
    return false;
  }
}

export function loadSavedPlayerPosition(): SavedPlayerPos | null {
  if (typeof window === "undefined" || !window.localStorage) return null;
  try {
    const raw = window.localStorage.getItem(SAVED_PLAYER_POS_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<SavedPlayerPos> | null;
    if (!parsed || typeof parsed.x !== "number" || typeof parsed.z !== "number") return null;
    if (!Number.isFinite(parsed.x) || !Number.isFinite(parsed.z)) return null;
    if (Math.abs(parsed.x) > 16000 || Math.abs(parsed.z) > 16000) return null;
    const facing = typeof parsed.facing === "number" && Number.isFinite(parsed.facing) ? parsed.facing : Math.PI;
    const savedAt = typeof parsed.savedAt === "number" && Number.isFinite(parsed.savedAt) ? parsed.savedAt : 0;
    return { x: parsed.x, z: parsed.z, facing, savedAt };
  } catch {
    return null;
  }
}

export function attachAutoSaveLifecycle(
  getPlayer: () => { pos: { x: number; z: number }; facing: number } | null,
  isStarted: () => boolean
): void {
  if (typeof window === "undefined") return;
  const saveNow = () => {
    if (!isStarted()) return;
    const p = getPlayer();
    if (!p) return;
    savePlayerPosition(p.pos.x, p.pos.z, p.facing);
  };
  window.addEventListener("beforeunload", saveNow);
  if (typeof document !== "undefined") {
    document.addEventListener("visibilitychange", () => {
      if (document.hidden) saveNow();
    });
  }
}

export function createAppContextMenu(
  rt: AppRuntime,
  placePlayer: (x: number, z: number) => void,
  enterExplore: () => void
): WorldContextMenu {
  return new WorldContextMenu({
    world: rt.world,
    getNeighborhoodAt: GeoSD.getNeighborhoodAt,
    worldToLatLon: (x, z) => rt.hud?.worldToLatLon?.(x, z) ?? GeoSD.worldToLatLon(x, z),
    onPlacePlayer: (x, z, fromMap) => {
      if (fromMap) rt.hud?.closeMap?.();
      rt.hud?.clearWaypoint?.();
      placePlayer(x, z);
    },
    onSetWaypoint: (x, z, label) => {
      rt.hud?.setWaypoint?.({ x, z, name: label });
      rt.hud?.showToast?.(getLang() === "en" ? `GPS route: ${label}` : `Ruta GPS: ${label}`);
    },
    onFlyExplore: (x, z, fromMap) => {
      if (fromMap) rt.hud?.closeMap?.();
      enterExplore();
      rt.satellite.flyTo(x, z, { alt: Math.min(rt.satellite.satTargetAlt, 165) });
    },
    showToast: (msg) => rt.hud?.showToast?.(msg),
  });
}
