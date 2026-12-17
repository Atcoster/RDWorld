import { WEATHER_LABELS, fmtClock, fmtCompactNum } from "./hudFormatting.ts";

export interface StudioRefs {
  studioDrawer: HTMLElement | null;
  btnCloseStudio: HTMLButtonElement | null;
  timeSlider: HTMLInputElement | null;
  timeReadout: HTMLElement | null;
  weatherReadout: HTMLElement | null;
  toggleAutoCycle: HTMLButtonElement | null;
  trafficSlider: HTMLInputElement | null;
  trafficVal: HTMLElement | null;
  pedsSlider: HTMLInputElement | null;
  pedsVal: HTMLElement | null;
  toggleLabelsBtn: HTMLButtonElement | null;
  studioBtnSummon: HTMLButtonElement | null;
  studioBtnEnter: HTMLButtonElement | null;
  teleFps: HTMLElement | null;
  teleTiles: HTMLElement | null;
  teleCars: HTMLElement | null;
  telePeds: HTMLElement | null;
  teleCalls: HTMLElement | null;
  teleTris: HTMLElement | null;
}

export interface StudioHooks {
  env: any;
  traffic: any;
  pedestrians: any;
  world: any;
  renderer: any;
  getSelectedVehicleType: () => string;
  setSelectedVehicleType: (type: string) => void;
  closeStudio: () => void;
  onToggleLabels: (() => void) | null;
  onSummonVehicle: ((type?: string) => void) | null;
  onToggleVehicle: (() => void) | null;
  showToast: (msg: string) => void;
}

export function syncEnvironmentControlsUI(refs: StudioRefs, env: any): void {
  if (!env || typeof env.getState !== "function") return;
  const st = env.getState();
  const hrs = typeof st.timeHours === "number" ? st.timeHours : 14.5;
  const weather = st.weather || "clear";

  if (refs.timeSlider && document.activeElement !== refs.timeSlider) {
    refs.timeSlider.value = String(hrs.toFixed(2));
  }
  if (refs.timeReadout) refs.timeReadout.textContent = fmtClock(hrs);
  if (refs.weatherReadout) refs.weatherReadout.textContent = WEATHER_LABELS[weather] || weather;

  if (refs.studioDrawer) {
    for (const btn of refs.studioDrawer.querySelectorAll<HTMLButtonElement>("button[data-weather]")) {
      btn.setAttribute("aria-pressed", btn.dataset.weather === weather ? "true" : "false");
    }
    for (const btn of refs.studioDrawer.querySelectorAll<HTMLButtonElement>("button[data-time]")) {
      const t = parseFloat(btn.dataset.time || "0");
      btn.setAttribute("aria-pressed", Math.abs(hrs - t) < 0.75 ? "true" : "false");
    }
  }
}

export function updateStudioTelemetry(refs: StudioRefs, hooks: StudioHooks, fps: number): void {
  if (refs.teleFps) refs.teleFps.textContent = `${fps} FPS`;
  if (refs.teleTiles) refs.teleTiles.textContent = String(hooks.world ? hooks.world.tiles.size : 0);
  if (refs.teleCars) {
    const n = hooks.traffic
      ? (typeof hooks.traffic.getCount === "function" ? hooks.traffic.getCount() : (hooks.traffic.cars ? hooks.traffic.cars.length : 0))
      : 0;
    refs.teleCars.textContent = String(n);
  }
  if (refs.telePeds) {
    const n = hooks.pedestrians && typeof hooks.pedestrians.getCount === "function" ? hooks.pedestrians.getCount() : 0;
    refs.telePeds.textContent = String(n);
  }
  if (hooks.renderer && hooks.renderer.info && hooks.renderer.info.render) {
    const info = hooks.renderer.info.render;
    if (refs.teleCalls) refs.teleCalls.textContent = String(info.calls || 0);
    if (refs.teleTris) refs.teleTris.textContent = fmtCompactNum(info.triangles || 0);
  }
}

export function bindStudioEvents(refs: StudioRefs, hooks: StudioHooks): void {
  if (refs.btnCloseStudio) refs.btnCloseStudio.addEventListener("click", () => hooks.closeStudio());

  if (refs.timeSlider) {
    refs.timeSlider.addEventListener("input", () => {
      const hrs = parseFloat(refs.timeSlider?.value || "14.5");
      if (hooks.env && typeof hooks.env.setTimeOfDay === "function") {
        hooks.env.setTimeOfDay(hrs);
      }
      syncEnvironmentControlsUI(refs, hooks.env);
    });
  }

  if (refs.studioDrawer) {
    for (const btn of refs.studioDrawer.querySelectorAll<HTMLButtonElement>("button[data-time]")) {
      btn.addEventListener("click", () => {
        const hrs = parseFloat(btn.dataset.time || "14.5");
        if (hooks.env && typeof hooks.env.setTimeOfDay === "function") {
          hooks.env.setTimeOfDay(hrs);
        }
        syncEnvironmentControlsUI(refs, hooks.env);
        hooks.showToast(`Hora ajustada a ${fmtClock(hrs)}`);
      });
    }
    for (const btn of refs.studioDrawer.querySelectorAll<HTMLButtonElement>("button[data-weather]")) {
      btn.addEventListener("click", () => {
        const mode = btn.dataset.weather || "clear";
        if (hooks.env && typeof hooks.env.setWeather === "function") {
          hooks.env.setWeather(mode);
        }
        syncEnvironmentControlsUI(refs, hooks.env);
        hooks.showToast(`Clima: ${WEATHER_LABELS[mode] || mode}`);
      });
    }
    for (const btn of refs.studioDrawer.querySelectorAll<HTMLButtonElement>("button[data-vtype]")) {
      btn.addEventListener("click", () => {
        hooks.setSelectedVehicleType(btn.dataset.vtype || "taxi");
        if (refs.studioDrawer) {
          for (const el of refs.studioDrawer.querySelectorAll("button[data-vtype]")) {
            el.setAttribute("aria-pressed", el === btn ? "true" : "false");
          }
        }
      });
    }
  }

  if (refs.toggleAutoCycle) {
    refs.toggleAutoCycle.addEventListener("click", () => {
      const next = refs.toggleAutoCycle?.getAttribute("aria-checked") !== "true";
      refs.toggleAutoCycle?.setAttribute("aria-checked", next ? "true" : "false");
      if (hooks.env && typeof hooks.env.setTimeSpeed === "function") {
        hooks.env.setTimeSpeed(next ? 1.0 : 0);
      }
      hooks.showToast(next ? "Ciclo automático día/noche activado" : "Ciclo automático pausado");
    });
  }

  if (refs.trafficSlider) {
    refs.trafficSlider.addEventListener("input", () => {
      const f = parseFloat(refs.trafficSlider?.value || "1");
      if (refs.trafficVal) refs.trafficVal.textContent = Math.round(f * 100) + "%";
      if (hooks.traffic && typeof hooks.traffic.setDensity === "function") {
        hooks.traffic.setDensity(f);
      }
    });
  }

  if (refs.pedsSlider) {
    refs.pedsSlider.addEventListener("input", () => {
      const f = parseFloat(refs.pedsSlider?.value || "1");
      if (refs.pedsVal) refs.pedsVal.textContent = Math.round(f * 100) + "%";
      if (hooks.pedestrians && typeof hooks.pedestrians.setDensity === "function") {
        hooks.pedestrians.setDensity(f);
      }
    });
  }

  if (refs.toggleLabelsBtn) {
    refs.toggleLabelsBtn.addEventListener("click", () => {
      if (hooks.onToggleLabels) hooks.onToggleLabels();
    });
  }
  if (refs.studioBtnSummon) {
    refs.studioBtnSummon.addEventListener("click", () => {
      if (hooks.onSummonVehicle) hooks.onSummonVehicle(hooks.getSelectedVehicleType());
    });
  }
  if (refs.studioBtnEnter) {
    refs.studioBtnEnter.addEventListener("click", () => {
      if (hooks.onToggleVehicle) hooks.onToggleVehicle();
    });
  }
}
