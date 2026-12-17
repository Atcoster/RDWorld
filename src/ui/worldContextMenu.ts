import { isWaterSurfaceAt } from "../terrain/index.ts";
import { fmtLatLon } from "./hudFormatting.ts";
import { getLang } from "./i18n.ts";

export interface WorldContextTarget {
  clientX: number;
  clientY: number;
  x: number;
  z: number;
  fromMapModal?: boolean;
}

export interface WorldContextMenuDeps {
  world: any;
  getNeighborhoodAt: (x: number, z: number) => any;
  worldToLatLon: (x: number, z: number) => { lat: number; lon: number };
  onPlacePlayer: (x: number, z: number, fromMapModal?: boolean) => void;
  onSetWaypoint: (x: number, z: number, label: string) => void;
  onFlyExplore: (x: number, z: number, fromMapModal?: boolean) => void;
  showToast: (msg: string) => void;
}

const SVG_PIN = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 21s-6-5.33-6-10a6 6 0 1 1 12 0c0 4.67-6 10-6 10z"/><circle cx="12" cy="11" r="2.2"/></svg>`;
const SVG_ROUTE = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="6" cy="19" r="2.5"/><circle cx="18" cy="5" r="2.5"/><path d="M8.5 19H15a3 3 0 0 0 0-6H9a3 3 0 0 1 0-6h6.5"/></svg>`;
const SVG_EYE = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M3.6 9h16.8M3.6 15h16.8"/><path d="M12 3a13 13 0 0 1 0 18M12 3a13 13 0 0 0 0 18"/></svg>`;
const SVG_COPY = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>`;

export class WorldContextMenu {
  private _el: HTMLDivElement;
  private _kickerEl: HTMLElement;
  private _titleEl: HTMLElement;
  private _coordsEl: HTMLElement;
  private _listEl: HTMLElement;
  private _deps: WorldContextMenuDeps;
  private _isOpen = false;
  private _prevFocus: HTMLElement | null = null;

  constructor(deps: WorldContextMenuDeps) {
    this._deps = deps;
    const el = document.createElement("div");
    el.id = "world-context-menu";
    el.className = "world-ctx-menu hidden";
    el.setAttribute("role", "menu");
    el.setAttribute("aria-label", "Acciones en esta ubicación");
    el.innerHTML =
      `<div class="wctx-header">` +
      `<span class="wctx-kicker"></span>` +
      `<span class="wctx-title"></span>` +
      `<span class="wctx-coords"></span>` +
      `</div><div class="wctx-sep" role="separator"></div><div class="wctx-list"></div>`;
    el.addEventListener("contextmenu", (e) => e.preventDefault());
    document.body.appendChild(el);
    this._el = el;
    this._kickerEl = el.querySelector(".wctx-kicker") as HTMLElement;
    this._titleEl = el.querySelector(".wctx-title") as HTMLElement;
    this._coordsEl = el.querySelector(".wctx-coords") as HTMLElement;
    this._listEl = el.querySelector(".wctx-list") as HTMLElement;

    window.addEventListener("pointerdown", (e) => {
      if (this._isOpen && !this._el.contains(e.target as Node)) this.close(false);
    }, { capture: true });
    window.addEventListener("wheel", () => { if (this._isOpen) this.close(false); }, { passive: true });
    window.addEventListener("blur", () => { if (this._isOpen) this.close(false); });
    window.addEventListener("resize", () => { if (this._isOpen) this.close(false); });
    window.addEventListener("keydown", (e) => this._onKeyDown(e), { capture: true });
  }

  open(target: WorldContextTarget): void {
    const { world, getNeighborhoodAt, worldToLatLon, onPlacePlayer, onSetWaypoint, onFlyExplore, showToast } = this._deps;
    const en = getLang() === "en";
    const nb = getNeighborhoodAt(target.x, target.z);
    const street = typeof world?.nearestStreetName === "function" ? world.nearestStreetName(target.x, target.z, 90) : "";
    const ll = worldToLatLon(target.x, target.z);
    const inWater = isWaterSurfaceAt(target.x, target.z, 0.35);
    const label = street || nb?.name || "Santo Domingo";

    this._kickerEl.textContent = nb?.name || "Santo Domingo";
    this._titleEl.textContent = street || (en ? "Selected point" : "Punto seleccionado");
    this._coordsEl.textContent = fmtLatLon(ll.lat, ll.lon);

    const actions: Array<{ label: string; sub?: string; svg: string; primary?: boolean; disabled?: boolean; run: () => void }> = [
      {
        label: en ? "Place character here" : "Colocar personaje aquí",
        sub: inWater ? (en ? "Water · Unavailable" : "Agua · No disponible") : (en ? "Start walking from here & save" : "Empezar aquí y guardar"),
        svg: SVG_PIN,
        primary: true,
        disabled: inWater,
        run: () => onPlacePlayer(target.x, target.z, target.fromMapModal),
      },
      {
        label: en ? "Set GPS waypoint" : "Fijar ruta GPS aquí",
        svg: SVG_ROUTE,
        run: () => onSetWaypoint(target.x, target.z, label),
      },
      {
        label: en ? "Inspect in Explore 3D" : "Ver en Explorar 3D",
        svg: SVG_EYE,
        run: () => onFlyExplore(target.x, target.z, target.fromMapModal),
      },
      {
        label: en ? "Copy coordinates" : "Copiar coordenadas",
        svg: SVG_COPY,
        run: () => {
          const text = `${ll.lat.toFixed(5)}, ${ll.lon.toFixed(5)}`;
          if (navigator.clipboard?.writeText) navigator.clipboard.writeText(text).catch(() => {});
          showToast(en ? `Copied: ${text}` : `Copiado: ${text}`);
        },
      },
    ];

    this._listEl.innerHTML = "";
    for (const act of actions) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = act.primary ? "wctx-item wctx-item--primary" : "wctx-item";
      btn.setAttribute("role", "menuitem");
      btn.disabled = Boolean(act.disabled);
      btn.innerHTML = `${act.svg}<span class="wctx-item-text"><span>${act.label}</span>${act.sub ? `<span class="wctx-item-sub">${act.sub}</span>` : ""}</span>`;
      btn.addEventListener("click", () => {
        this.close(false);
        act.run();
      });
      this._listEl.appendChild(btn);
    }

    this._prevFocus = document.activeElement as HTMLElement | null;
    this._el.classList.remove("hidden");
    this._isOpen = true;
    const w = this._el.offsetWidth || 260;
    const h = this._el.offsetHeight || 200;
    const left = Math.max(12, Math.min(target.clientX, window.innerWidth - w - 12));
    const top = Math.max(12, Math.min(target.clientY, window.innerHeight - h - 12));
    this._el.style.left = `${left}px`;
    this._el.style.top = `${top}px`;

    const first = this._listEl.querySelector<HTMLButtonElement>("button:not(:disabled)");
    first?.focus();
  }

  close(restoreFocus = true): void {
    if (!this._isOpen) return;
    this._isOpen = false;
    this._el.classList.add("hidden");
    if (restoreFocus && this._prevFocus && typeof this._prevFocus.focus === "function") {
      this._prevFocus.focus();
    }
    this._prevFocus = null;
  }

  private _onKeyDown(e: KeyboardEvent): void {
    if (!this._isOpen) return;
    if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      this.close(true);
      return;
    }
    if (e.key === "ArrowDown" || e.key === "ArrowUp" || e.key === "Home" || e.key === "End") {
      e.preventDefault();
      const items = Array.from(this._listEl.querySelectorAll<HTMLButtonElement>("button:not(:disabled)"));
      if (!items.length) return;
      const cur = items.indexOf(document.activeElement as HTMLButtonElement);
      const next = e.key === "Home" ? 0
        : e.key === "End" ? items.length - 1
        : e.key === "ArrowDown" ? (cur + 1) % items.length
        : (cur - 1 + items.length) % items.length;
      items[next]?.focus();
    }
  }
}
