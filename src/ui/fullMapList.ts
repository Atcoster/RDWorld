import { filterDestinations } from "./destinationCatalog.ts";
import { categoryBadgeLabel, fmtLatLon } from "./hudFormatting.ts";
import type { HudDestination, HudWaypoint } from "./hudTypes.ts";

export interface DestinationListState {
  destinations: HudDestination[];
  mapCategory: string;
  mapQuery: string;
  mapListLoading: boolean;
  mapListError: string | null;
  waypoint: HudWaypoint | null;
}

export interface DestinationListRefs {
  mapList: HTMLElement | null;
  mapResultsCount: HTMLElement | null;
  mapSearch: HTMLInputElement | null;
  mapFilters: HTMLElement | null;
}

export interface DestinationListHooks {
  rebuildCatalog: () => void;
  closeMap: () => void;
  onFastTravel: ((dest: HudDestination) => void) | null;
  setHoveredDest: (dest: HudDestination | null) => void;
  drawCityMap: () => void;
}

export function renderDestinationList(
  state: DestinationListState,
  refs: DestinationListRefs,
  hooks: DestinationListHooks
): void {
  if (!refs.mapList) return;
  refs.mapList.textContent = "";

  if (state.mapListLoading) {
    if (refs.mapResultsCount) refs.mapResultsCount.textContent = "Cargando destinos...";
    for (let i = 0; i < 4; i++) {
      const sk = document.createElement("div");
      sk.className = "skeleton-card";
      sk.setAttribute("aria-hidden", "true");
      sk.innerHTML = `<div class="skeleton-line" style="width:55%"></div><div class="skeleton-line" style="width:88%"></div><div class="skeleton-line" style="width:42%"></div>`;
      refs.mapList.appendChild(sk);
    }
    return;
  }

  if (state.mapListError) {
    if (refs.mapResultsCount) refs.mapResultsCount.textContent = "Error al cargar destinos";
    const errEl = document.createElement("div");
    errEl.className = "map-list-error";
    errEl.setAttribute("role", "alert");
    const msg = document.createElement("div");
    msg.textContent = state.mapListError;
    const retryBtn = document.createElement("button");
    retryBtn.type = "button";
    retryBtn.className = "err-retry-btn";
    retryBtn.textContent = "Reintentar";
    retryBtn.addEventListener("click", () => {
      state.mapListError = null;
      try {
        hooks.rebuildCatalog();
      } catch (e: any) {
        state.mapListError = e && e.message ? e.message : "Error inesperado";
      }
      renderDestinationList(state, refs, hooks);
    });
    errEl.append(msg, retryBtn);
    refs.mapList.appendChild(errEl);
    return;
  }

  const items = filterDestinations(state.destinations, state.mapQuery, state.mapCategory);
  if (refs.mapResultsCount) {
    refs.mapResultsCount.textContent = `${items.length} ${items.length === 1 ? "destino" : "destinos"}`;
  }

  if (!items.length) {
    const empty = document.createElement("div");
    empty.className = "empty-state";
    empty.innerHTML = `
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true">
        <circle cx="11" cy="11" r="7"/><line x1="20" y1="20" x2="16.65" y2="16.65"/>
      </svg>
    `;
    const msgEl = document.createElement("div");
    msgEl.textContent = `No se encontraron destinos para "${state.mapQuery}".`;
    empty.appendChild(msgEl);
    const resetBtn = document.createElement("button");
    resetBtn.type = "button";
    resetBtn.className = "secondary-btn";
    resetBtn.textContent = "Mostrar todos los sitios";
    resetBtn.addEventListener("click", () => {
      state.mapQuery = "";
      state.mapCategory = "all";
      if (refs.mapSearch) refs.mapSearch.value = "";
      if (refs.mapFilters) {
        for (const el of refs.mapFilters.querySelectorAll("button[data-cat]")) {
          el.setAttribute("aria-pressed", (el as HTMLElement).dataset.cat === "all" ? "true" : "false");
        }
      }
      renderDestinationList(state, refs, hooks);
      hooks.drawCityMap();
    });
    empty.appendChild(resetBtn);
    refs.mapList.appendChild(empty);
    return;
  }

  const frag = document.createDocumentFragment();
  for (const dest of items) {
    const card = document.createElement("div");
    const isActiveWp = Boolean(state.waypoint && Math.hypot(state.waypoint.x - dest.x, state.waypoint.z - dest.z) < 4);
    card.className = isActiveWp ? "dest-card is-active" : "dest-card";
    card.setAttribute("role", "listitem");

    const badgeClass = dest.kind === "neighborhood" ? "dest-badge dest-badge--neighborhood" : "dest-badge";
    const badgeLabel = dest.kind === "neighborhood" ? "Sector" : categoryBadgeLabel(dest.category);

    card.innerHTML = `
      <div class="dest-card__info">
        <div class="dest-card__top">
          <span class="dest-card__name"></span>
          <span class="${badgeClass}"></span>
        </div>
        <div class="dest-card__desc"></div>
        <div class="dest-card__coords tabular"></div>
      </div>
      <button type="button" class="dest-go-btn">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <polygon points="3 11 22 2 13 21 11 13 3 11"/>
        </svg>
        Viajar
      </button>
    `;
    const nameEl = card.querySelector(".dest-card__name");
    const badgeEl = card.querySelector(".dest-badge");
    const descEl = card.querySelector(".dest-card__desc");
    const coordsEl = card.querySelector(".dest-card__coords");
    const goBtn = card.querySelector(".dest-go-btn");
    if (nameEl) nameEl.textContent = dest.name;
    if (badgeEl) badgeEl.textContent = badgeLabel;
    if (descEl) descEl.textContent = dest.description;
    if (coordsEl) coordsEl.textContent = fmtLatLon(dest.lat, dest.lon);
    if (goBtn) {
      goBtn.setAttribute("aria-label", `Viajar a ${dest.name}`);
      goBtn.addEventListener("click", () => {
        hooks.closeMap();
        if (hooks.onFastTravel) hooks.onFastTravel(dest);
      });
    }
    card.addEventListener("mouseenter", () => hooks.setHoveredDest(dest));
    card.addEventListener("mouseleave", () => hooks.setHoveredDest(null));
    frag.appendChild(card);
  }
  refs.mapList.appendChild(frag);
}
