import { fmtDist, fmtLatLon } from "./hudFormatting.ts";
import type { HudWaypoint } from "./hudTypes.ts";

export interface MinimapControlRefs {
  mm: HTMLCanvasElement | null;
  btnMmRotate: HTMLButtonElement | null;
  btnMmZoomIn: HTMLButtonElement | null;
  btnMmZoomOut: HTMLButtonElement | null;
  btnMmExpand: HTMLButtonElement | null;
  mmWpChip: HTMLButtonElement | null;
  mmWpDist: HTMLElement | null;
  mapWaypointBar: HTMLElement | null;
  mapWpTitle: HTMLElement | null;
  mapWpMeta: HTMLElement | null;
  btnMapWpTravel: HTMLButtonElement | null;
  btnMapWpClear: HTMLButtonElement | null;
}

export interface MinimapInteractionHooks {
  getZoomMul: () => number;
  setMinimapZoom: (mul: number) => void;
  toggleRotate: () => boolean;
  openMap: () => void;
  clearWaypoint: () => void;
  redrawMinimap: () => void;
  showToast: (msg: string) => void;
}

export function bindMinimapControls(refs: MinimapControlRefs, hooks: MinimapInteractionHooks): void {
  if (refs.mm) {
    refs.mm.addEventListener("click", () => hooks.openMap());
    refs.mm.addEventListener(
      "wheel",
      (e) => {
        e.preventDefault();
        e.stopPropagation();
        const step = e.deltaY > 0 ? 1.16 : 1 / 1.16;
        hooks.setMinimapZoom(hooks.getZoomMul() * step);
      },
      { passive: false }
    );
  }
  if (refs.btnMmRotate) {
    refs.btnMmRotate.addEventListener("click", (e) => {
      e.stopPropagation();
      const rotate = hooks.toggleRotate();
      refs.btnMmRotate?.setAttribute("aria-pressed", rotate ? "true" : "false");
      hooks.redrawMinimap();
      hooks.showToast(rotate ? "Minimapa giratorio (rumbo arriba)" : "Minimapa fijo (Norte arriba)");
    });
  }
  if (refs.btnMmZoomIn) {
    refs.btnMmZoomIn.addEventListener("click", (e) => {
      e.stopPropagation();
      hooks.setMinimapZoom(hooks.getZoomMul() / 1.25);
    });
  }
  if (refs.btnMmZoomOut) {
    refs.btnMmZoomOut.addEventListener("click", (e) => {
      e.stopPropagation();
      hooks.setMinimapZoom(hooks.getZoomMul() * 1.25);
    });
  }
  if (refs.btnMmExpand) {
    refs.btnMmExpand.addEventListener("click", (e) => {
      e.stopPropagation();
      hooks.openMap();
    });
  }
  if (refs.mmWpChip) {
    refs.mmWpChip.addEventListener("click", (e) => {
      e.stopPropagation();
      hooks.clearWaypoint();
      hooks.showToast("Ruta GPS cancelada");
    });
  }
}

export function syncWaypointDisplays(
  refs: MinimapControlRefs,
  waypoint: HudWaypoint | null,
  playerPos: { x: number; z: number }
): void {
  if (!waypoint) {
    if (refs.mmWpChip) refs.mmWpChip.classList.add("hidden");
    if (refs.mapWaypointBar) refs.mapWaypointBar.classList.add("hidden");
    if (refs.btnMapWpTravel) refs.btnMapWpTravel.disabled = true;
    if (refs.btnMapWpClear) refs.btnMapWpClear.disabled = true;
    return;
  }
  if (refs.btnMapWpTravel) refs.btnMapWpTravel.disabled = false;
  if (refs.btnMapWpClear) refs.btnMapWpClear.disabled = false;
  const dist = Math.hypot(waypoint.x - playerPos.x, waypoint.z - playerPos.z);
  if (refs.mmWpChip && refs.mmWpDist) {
    refs.mmWpDist.textContent = fmtDist(dist);
    refs.mmWpChip.classList.remove("hidden");
  }
  if (refs.mapWaypointBar) {
    if (refs.mapWpTitle) refs.mapWpTitle.textContent = waypoint.name;
    if (refs.mapWpMeta) {
      refs.mapWpMeta.textContent = `${waypoint.sector} · ${fmtDist(dist)} · ${fmtLatLon(waypoint.lat, waypoint.lon)}`;
    }
    refs.mapWaypointBar.classList.remove("hidden");
  }
}
