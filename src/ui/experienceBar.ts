import type { FlightPlaybackState } from "../app/guidedFlight.ts";
import { applyStaticDomTranslations, getLang, t, toggleLang } from "./i18n.ts";

export type AppCameraMode = "walk" | "explore" | "flight";

export interface ExperienceBarDeps {
  onSelectMode: (mode: AppCameraMode) => void;
  onOrientNorth: () => void;
  onZoomIn: () => void;
  onZoomOut: () => void;
  onResetExplore: () => void;
  onFlightPrev: () => void;
  onFlightTogglePause: () => void;
  onFlightNext: () => void;
  onFlightSeek: (sec: number) => void;
  onFlightEnd: () => void;
  onLanguageChanged: () => void;
}

const ICON_PLAY = `<polygon points="6 4 20 12 6 20 6 4"/>`;
const ICON_PAUSE = `<rect x="6" y="4" width="4" height="16" rx="1"/><rect x="14" y="4" width="4" height="16" rx="1"/>`;

function fmtTime(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m}:${String(r).padStart(2, "0")}`;
}

export class ExperienceBarController {
  private _deps: ExperienceBarDeps;
  private _btnWalk: HTMLButtonElement | null;
  private _btnExplore: HTMLButtonElement | null;
  private _btnFlight: HTMLButtonElement | null;
  private _btnLang: HTMLButtonElement | null;
  private _langCodeEl: HTMLElement | null;
  private _btnFullscreen: HTMLButtonElement | null;
  private _exploreRail: HTMLElement | null;
  private _compassIcon: HTMLElement | null;
  private _flightBar: HTMLElement | null;
  private _flightTitle: HTMLElement | null;
  private _flightSub: HTMLElement | null;
  private _flightCounter: HTMLElement | null;
  private _btnFlightPlay: HTMLButtonElement | null;
  private _flightPlayIcon: HTMLElement | null;
  private _flightScrubber: HTMLInputElement | null;
  private _flightTime: HTMLElement | null;
  private _lastPaused: boolean | null = null;
  private _lastStopId = "";

  constructor(deps: ExperienceBarDeps) {
    this._deps = deps;
    this._btnWalk = document.getElementById("btn-mode-walk") as HTMLButtonElement | null;
    this._btnExplore = document.getElementById("btn-satellite") as HTMLButtonElement | null;
    this._btnFlight = document.getElementById("btn-mode-flight") as HTMLButtonElement | null;
    this._btnLang = document.getElementById("btn-lang") as HTMLButtonElement | null;
    this._langCodeEl = document.getElementById("btn-lang-code");
    this._btnFullscreen = document.getElementById("btn-fullscreen") as HTMLButtonElement | null;
    this._exploreRail = document.getElementById("explore-rail");
    this._compassIcon = document.getElementById("exp-compass-icon");
    this._flightBar = document.getElementById("flight-bar");
    this._flightTitle = document.getElementById("flight-stop-title");
    this._flightSub = document.getElementById("flight-stop-sub");
    this._flightCounter = document.getElementById("flight-stop-counter");
    this._btnFlightPlay = document.getElementById("btn-flight-play") as HTMLButtonElement | null;
    this._flightPlayIcon = document.getElementById("flight-play-icon");
    this._flightScrubber = document.getElementById("flight-scrubber") as HTMLInputElement | null;
    this._flightTime = document.getElementById("flight-time");

    this._bindEvents();
    this.refreshLanguage();
  }

  private _bindEvents(): void {
    this._btnWalk?.addEventListener("click", () => this._deps.onSelectMode("walk"));
    this._btnExplore?.addEventListener("click", () => this._deps.onSelectMode("explore"));
    this._btnFlight?.addEventListener("click", () => this._deps.onSelectMode("flight"));

    document.getElementById("btn-exp-north")?.addEventListener("click", () => this._deps.onOrientNorth());
    document.getElementById("btn-exp-zoom-in")?.addEventListener("click", () => this._deps.onZoomIn());
    document.getElementById("btn-exp-zoom-out")?.addEventListener("click", () => this._deps.onZoomOut());
    document.getElementById("btn-exp-reset")?.addEventListener("click", () => this._deps.onResetExplore());

    document.getElementById("btn-flight-prev")?.addEventListener("click", () => this._deps.onFlightPrev());
    this._btnFlightPlay?.addEventListener("click", () => this._deps.onFlightTogglePause());
    document.getElementById("btn-flight-next")?.addEventListener("click", () => this._deps.onFlightNext());
    document.getElementById("btn-flight-end")?.addEventListener("click", () => this._deps.onFlightEnd());

    this._flightScrubber?.addEventListener("input", () => {
      if (!this._flightScrubber) return;
      this._deps.onFlightSeek(parseFloat(this._flightScrubber.value));
    });

    this._btnLang?.addEventListener("click", () => {
      toggleLang();
      this.refreshLanguage();
      this._deps.onLanguageChanged();
    });

    this._btnFullscreen?.addEventListener("click", () => {
      if (!document.fullscreenElement) {
        document.documentElement.requestFullscreen?.().catch(() => {});
      } else {
        document.exitFullscreen?.().catch(() => {});
      }
    });
  }

  syncMode(mode: AppCameraMode): void {
    this._btnWalk?.setAttribute("aria-selected", mode === "walk" ? "true" : "false");
    this._btnExplore?.setAttribute("aria-selected", mode === "explore" ? "true" : "false");
    this._btnExplore?.setAttribute("aria-pressed", mode === "explore" ? "true" : "false");
    this._btnFlight?.setAttribute("aria-selected", mode === "flight" ? "true" : "false");

    if (this._exploreRail) {
      this._exploreRail.classList.toggle("hidden", mode !== "explore");
    }
    if (this._flightBar) {
      this._flightBar.classList.toggle("hidden", mode !== "flight");
    }
  }

  updateCompass(orbitYaw: number): void {
    if (!this._compassIcon) return;
    const deg = (orbitYaw * 180) / Math.PI;
    this._compassIcon.style.transform = `rotate(${deg.toFixed(1)}deg)`;
  }

  updateFlightUi(state: FlightPlaybackState): void {
    if (!state.active) return;
    const lang = getLang();
    const stopKey = `${state.stop.id}:${lang}`;
    if (stopKey !== this._lastStopId) {
      this._lastStopId = stopKey;
      if (this._flightTitle) {
        this._flightTitle.textContent = lang === "en" ? state.stop.titleEn : state.stop.titleEs;
      }
      if (this._flightSub) {
        this._flightSub.textContent = lang === "en" ? state.stop.subtitleEn : state.stop.subtitleEs;
      }
      if (this._flightCounter) {
        const cur = String(state.stopIndex + 1).padStart(2, "0");
        const tot = String(state.totalStops).padStart(2, "0");
        this._flightCounter.textContent = `${cur} / ${tot}`;
      }
    }
    if (this._flightScrubber) {
      this._flightScrubber.max = String(state.duration);
      this._flightScrubber.value = state.elapsed.toFixed(1);
    }
    if (this._flightTime) {
      this._flightTime.textContent = `${fmtTime(state.elapsed)} / ${fmtTime(state.duration)}`;
    }
    if (this._lastPaused !== state.paused) {
      this._lastPaused = state.paused;
      if (this._flightPlayIcon) {
        this._flightPlayIcon.innerHTML = state.paused ? ICON_PLAY : ICON_PAUSE;
      }
      if (this._btnFlightPlay) {
        this._btnFlightPlay.title = state.paused ? t("flight.play") : t("flight.pause");
      }
    }
  }

  refreshLanguage(): void {
    const lang = getLang();
    if (this._langCodeEl) this._langCodeEl.textContent = lang.toUpperCase();
    applyStaticDomTranslations(lang);
    this._lastStopId = "";
    this._lastPaused = null;
  }
}
