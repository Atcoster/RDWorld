import type { AppDomRefs, BootQueryParams } from "./types.ts";

export function queryAppDomRefs(): AppDomRefs {
  return {
    canvas: document.getElementById("c") as HTMLCanvasElement,
    loadingEl: document.getElementById("loading"),
    loadStatusMsg: document.getElementById("load-status-msg"),
    loadProgressBar: document.getElementById("load-progress-bar"),
    loadStage: document.getElementById("load-stage"),
    loadPct: document.getElementById("load-pct"),
    loadstats: document.getElementById("loadstats"),
    loadErrorActions: document.getElementById("load-error-actions"),
    btnRetryBoot: document.getElementById("btn-retry-boot"),
    errbox: document.getElementById("errbox"),
    errMsgEl: document.getElementById("err-msg"),
    btnDismissErr: document.getElementById("btn-dismiss-err"),
    btnRetryErr: document.getElementById("btn-retry-err"),
    navLabelsEl: document.getElementById("nav-labels"),
  };
}

export function setLoadProgress(
  refs: AppDomRefs,
  pct: number,
  stage?: string,
  subMsg?: string
): void {
  const clamped = Math.max(0, Math.min(100, Math.round(pct)));
  if (refs.loadProgressBar) {
    refs.loadProgressBar.style.transform = `scaleX(${(clamped / 100).toFixed(3)})`;
  }
  if (refs.loadPct) refs.loadPct.textContent = clamped + "%";
  if (stage && refs.loadStage) refs.loadStage.textContent = stage;
  if (subMsg && refs.loadStatusMsg) refs.loadStatusMsg.textContent = subMsg;
}

export function failApp(refs: AppDomRefs, msg: unknown): void {
  const errObj = msg as { message?: unknown } | null | undefined;
  const text = String((errObj && errObj.message) || msg || "Error desconocido");
  console.error("[RepDomWorld]", msg);
  if (refs.loadingEl && !refs.loadingEl.classList.contains("hidden")) {
    if (refs.loadStatusMsg) {
      refs.loadStatusMsg.textContent = "No se pudo iniciar Santo Domingo";
      refs.loadStatusMsg.style.color = "#f6c2bd";
    }
    if (refs.loadStage) refs.loadStage.textContent = text;
    if (refs.loadErrorActions) refs.loadErrorActions.classList.remove("hidden");
  } else if (refs.errbox && refs.errMsgEl) {
    refs.errMsgEl.textContent = refs.errMsgEl.textContent
      ? refs.errMsgEl.textContent + "\n" + text
      : text;
    refs.errbox.classList.remove("hidden");
  }
}

export function bindAppErrorHandlers(refs: AppDomRefs): void {
  if (refs.btnRetryBoot) refs.btnRetryBoot.addEventListener("click", () => location.reload());
  if (refs.btnRetryErr) refs.btnRetryErr.addEventListener("click", () => location.reload());
  if (refs.btnDismissErr) {
    refs.btnDismissErr.addEventListener("click", () => {
      if (refs.errbox) refs.errbox.classList.add("hidden");
      if (refs.errMsgEl) refs.errMsgEl.textContent = "";
    });
  }

  window.addEventListener("error", (e) => failApp(refs, e.message || e.error));
  window.addEventListener("unhandledrejection", (e) => {
    const r = e.reason as { message?: unknown } | null | undefined;
    failApp(refs, (r && (r.message || r)) || r);
  });
}

export function parseBootQueryParams(search: string): BootQueryParams {
  const params = new URLSearchParams(search);
  return {
    landmark: params.get("landmark"),
    time: params.get("time"),
    weather: params.get("weather"),
    drive: params.get("drive") === "1" || params.get("drive") === "true",
    satellite:
      params.get("view") === "top" ||
      params.get("satellite") === "1" ||
      params.get("satellite") === "true",
    autotest: params.has("autotest") && params.get("autotest") !== "0",
  };
}

export function fmtCount(n: number | undefined | null): string {
  return (n || 0).toLocaleString("es");
}
