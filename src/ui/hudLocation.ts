import {
  ENV_ICONS,
  INTERACT_ICONS,
  VEHICLE_LABELS,
  WEATHER_LABELS,
  fmtClock,
  fmtLatLon,
} from "./hudFormatting.ts";
import type { HudLatLon, HudModeState } from "./hudTypes.ts";
import { getLang, t } from "./i18n.ts";

export interface LocationPlateRefs {
  elNeighborhood: HTMLElement | null;
  elStreet: HTMLElement | null;
  elCoords: HTMLElement | null;
  elClock: HTMLElement | null;
  elWeatherText: HTMLElement | null;
  elEnvIcon: HTMLElement | null;
  elModeBadge: HTMLElement | null;
  elHints: HTMLElement | null;
  elInteractPrompt: HTMLElement | null;
  elInteractIcon: HTMLElement | null;
  elInteractText: HTMLElement | null;
}

type HintEntry = [string | string[], string];

export function renderHudHints(
  elHints: HTMLElement | null,
  isDriving: boolean,
  satelliteOn: boolean,
  state: HudModeState,
  flightOn = false
): void {
  const modeKey = `${isDriving ? 1 : 0}:${satelliteOn ? 1 : 0}:${flightOn ? 1 : 0}:${getLang()}`;
  if (!elHints || state.lastMode === modeKey) return;
  state.lastMode = modeKey;

  if (flightOn) {
    elHints.classList.add("hidden");
    return;
  }
  elHints.classList.remove("hidden");

  const items: HintEntry[] = satelliteOn
    ? [
        [t("key.drag"), t("hint.dragOrbit")],
        [t("key.rightClick"), t("hint.rightPan")],
        [t("key.dblClick"), t("hint.dblZoom")],
        [t("key.wheel"), t("hint.wheel")],
        ["R", t("hint.north")],
        ["T / Esc", t("hint.walkExit")],
      ]
    : isDriving
      ? [
          ["W/S", t("hint.drive")],
          ["A/D", t("hint.steer")],
          ["Shift", t("hint.turbo")],
          [t("key.space"), t("hint.drift")],
          ["C", t("hint.cam")],
          ["H", t("hint.horn")],
          ["K", t("hint.lights")],
          ["F", t("hint.exitVeh")],
        ]
      : [
          ["WASD", t("hint.walk")],
          ["Shift", t("hint.run")],
          [t("key.space"), t("hint.jump")],
          ["C", t("hint.cam")],
          [t("key.drag"), t("hint.look")],
          ["F", t("nav.vehicle")],
          ["T", t("hint.explore")],
          ["M", t("hint.map")],
        ];

  elHints.innerHTML = items
    .map(([k, label]) => {
      const keysHtml = Array.isArray(k)
        ? k.map((key) => `<span class="kbd">${key}</span>`).join(" o ")
        : `<span class="kbd">${k}</span>`;
      return `<span class="hint-item">${keysHtml}${label}</span>`;
    })
    .join("");
}

export function updateLocationPlate(
  refs: LocationPlateRefs,
  state: HudModeState,
  opts: {
    neighborhood: string;
    street: string;
    ll: HudLatLon;
    env: any;
    vehicles: any;
    satelliteOn: boolean;
    flightOn?: boolean;
  }
): void {
  if (refs.elNeighborhood && refs.elNeighborhood.textContent !== opts.neighborhood) {
    refs.elNeighborhood.textContent = opts.neighborhood;
  }
  if (refs.elStreet) {
    const label = opts.street || "Zona peatonal / Plaza";
    if (refs.elStreet.textContent !== label) refs.elStreet.textContent = label;
  }
  if (refs.elCoords) {
    refs.elCoords.textContent = fmtLatLon(opts.ll.lat, opts.ll.lon);
  }

  if (opts.env && typeof opts.env.getState === "function") {
    const st = opts.env.getState();
    if (refs.elClock) refs.elClock.textContent = fmtClock(st.timeHours ?? 14.5);
    const weatherKey = st.weather || "clear";
    if (refs.elWeatherText) {
      refs.elWeatherText.textContent = WEATHER_LABELS[weatherKey] || weatherKey;
    }
    const iconKey = weatherKey === "storm" ? "storm"
      : weatherKey === "rain" ? "rain"
      : weatherKey === "partly_cloudy" ? "cloud"
      : st.isNight ? "moon" : "sun";
    if (refs.elEnvIcon && iconKey !== state.lastEnvIconKey) {
      state.lastEnvIconKey = iconKey;
      refs.elEnvIcon.innerHTML = ENV_ICONS[iconKey] || ENV_ICONS.sun;
    }
  }

  const driving = Boolean(opts.vehicles && typeof opts.vehicles.isDriving === "function" && opts.vehicles.isDriving());
  const flightOn = Boolean(opts.flightOn);
  renderHudHints(refs.elHints, driving, opts.satelliteOn, state, flightOn);
  if (refs.elModeBadge) {
    if (flightOn) {
      refs.elModeBadge.dataset.mode = "driving";
      refs.elModeBadge.textContent = t("badge.flight");
    } else if (opts.satelliteOn) {
      refs.elModeBadge.dataset.mode = "walking";
      refs.elModeBadge.textContent = t("badge.explore");
    } else if (driving) {
      const av = opts.vehicles.getActiveVehicle ? opts.vehicles.getActiveVehicle() : null;
      const vLabel = av ? (VEHICLE_LABELS[av.type] || av.type) : t("nav.vehicle");
      refs.elModeBadge.dataset.mode = "driving";
      refs.elModeBadge.textContent = `${t("badge.driving")} · ${vLabel}`;
    } else {
      refs.elModeBadge.dataset.mode = "walking";
      refs.elModeBadge.textContent = t("badge.walk");
    }
  }
}

export function updateInteractPrompt(
  refs: LocationPlateRefs,
  state: HudModeState,
  opts: { vehicles: any; mapOpen: boolean; studioOpen: boolean; satelliteOn?: boolean; flightOn?: boolean }
): void {
  if (!refs.elInteractPrompt) return;
  const driving = Boolean(opts.vehicles && typeof opts.vehicles.isDriving === "function" && opts.vehicles.isDriving());
  const jacking = Boolean(opts.vehicles && typeof opts.vehicles.isCarjacking === "function" && opts.vehicles.isCarjacking());
  if (
    driving ||
    jacking ||
    opts.mapOpen ||
    opts.studioOpen ||
    opts.satelliteOn ||
    opts.flightOn ||
    !opts.vehicles ||
    typeof opts.vehicles.getNearestInteractable !== "function"
  ) {
    if (state.interactCache.visible) {
      state.interactCache.visible = false;
      state.interactCache.key = "";
      refs.elInteractPrompt.classList.add("hidden");
    }
    return;
  }

  const item = opts.vehicles.getNearestInteractable();
  if (!item) {
    if (state.interactCache.visible) {
      state.interactCache.visible = false;
      state.interactCache.key = "";
      refs.elInteractPrompt.classList.add("hidden");
    }
    return;
  }

  const isMoto = item.type === "motoconcho";
  const label = VEHICLE_LABELS[item.type] || item.label || "Vehículo";
  const action = item.hasDriver ? "jack" : "enter";
  const text = `${t("prompt.enterVehicle")} (${label})`;
  const cacheKey = `${action}:${isMoto ? "moto" : "car"}:${text}`;

  if (!state.interactCache.visible) {
    state.interactCache.visible = true;
    refs.elInteractPrompt.classList.remove("hidden");
  }
  if (state.interactCache.key !== cacheKey) {
    state.interactCache.key = cacheKey;
    refs.elInteractPrompt.dataset.action = action;
    if (refs.elInteractText) refs.elInteractText.textContent = text;
    if (refs.elInteractIcon) {
      refs.elInteractIcon.innerHTML = isMoto ? INTERACT_ICONS.moto : INTERACT_ICONS.car;
    }
  }
}
