import { getLang, t } from "./i18n.ts";
import { LANDMARK_STORIES } from "./landmarkStories.ts";

export interface LandmarkCardDeps {
  landmarks: readonly any[];
  getNeighborhoodAt: (x: number, z: number) => any;
  worldToLatLon: (x: number, z: number) => { lat: number; lon: number };
  onWalkHere: (lm: any) => void;
  onExploreHere: (lm: any) => void;
  onCycleFly?: (lm: any) => void;
}

const ARCH_SVG: Record<string, string> = {
  gold: `<svg viewBox="0 0 120 48" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><path d="M10 42h100M22 42V22h16v20M44 42V14l16-8 16 8v28M82 42V22h16v20"/><path d="M52 42V28a8 8 0 0 1 16 0v14"/></svg>`,
  teal: `<svg viewBox="0 0 120 48" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><path d="M6 38c14-4 28 4 42 0s28-4 42 0 16 2 24 0"/><path d="M54 36V10l6-5 6 5v26"/><path d="M22 36c0-7 5-12 10-12m56 12c0-7-5-12-10-12"/></svg>`,
  coral: `<svg viewBox="0 0 120 48" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><path d="M14 42h92M20 42V24h80v18"/><path d="M44 24a16 16 0 0 1 32 0"/><path d="M60 8V4M32 42V28m14 14V28m28 14V28m14 14V28"/></svg>`,
  slate: `<svg viewBox="0 0 120 48" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><path d="M14 42h92M26 42V18h20v24M50 42V8h22v34M76 42V22h18v20"/><path d="M56 14h10M56 20h10M56 26h10"/></svg>`,
};

export class LandmarkCardController {
  private _deps: LandmarkCardDeps;
  private _root: HTMLElement | null;
  private _currentIndex = -1;
  private _elCount: HTMLElement | null;
  private _elYear: HTMLElement | null;
  private _elHero: HTMLElement | null;
  private _elIllust: HTMLElement | null;
  private _elTitle: HTMLElement | null;
  private _elMeta: HTMLElement | null;
  private _elStory: HTMLElement | null;
  private _elHighlight: HTMLElement | null;
  private _elStreetView: HTMLAnchorElement | null;
  private _btnWalk: HTMLButtonElement | null;
  private _btnExplore: HTMLButtonElement | null;
  private _btnPrev: HTMLButtonElement | null;
  private _btnNext: HTMLButtonElement | null;
  private _btnClose: HTMLButtonElement | null;

  constructor(deps: LandmarkCardDeps) {
    this._deps = deps;
    this._root = document.getElementById("landmark-card");
    this._elCount = document.getElementById("lm-card-count");
    this._elYear = document.getElementById("lm-card-year");
    this._elHero = document.getElementById("lm-card-hero");
    this._elIllust = document.getElementById("lm-card-illust");
    this._elTitle = document.getElementById("lm-card-title");
    this._elMeta = document.getElementById("lm-card-meta");
    this._elStory = document.getElementById("lm-card-story");
    this._elHighlight = document.getElementById("lm-card-highlight");
    this._elStreetView = document.getElementById("lm-card-streetview") as HTMLAnchorElement | null;
    this._btnWalk = document.getElementById("lm-card-walk") as HTMLButtonElement | null;
    this._btnExplore = document.getElementById("lm-card-explore") as HTMLButtonElement | null;
    this._btnPrev = document.getElementById("lm-card-prev") as HTMLButtonElement | null;
    this._btnNext = document.getElementById("lm-card-next") as HTMLButtonElement | null;
    this._btnClose = document.getElementById("lm-card-close") as HTMLButtonElement | null;
    this._bindEvents();
  }

  private _bindEvents(): void {
    this._btnClose?.addEventListener("click", () => this.close());
    this._btnPrev?.addEventListener("click", () => this.prev());
    this._btnNext?.addEventListener("click", () => this.next());
    this._btnWalk?.addEventListener("click", () => {
      const lm = this.getCurrent();
      if (!lm) return;
      this.close();
      this._deps.onWalkHere(lm);
    });
    this._btnExplore?.addEventListener("click", () => {
      const lm = this.getCurrent();
      if (!lm) return;
      this._deps.onExploreHere(lm);
    });
  }

  isOpen(): boolean {
    return this._currentIndex >= 0 && Boolean(this._root && !this._root.classList.contains("hidden"));
  }

  getCurrent(): any | null {
    if (this._currentIndex < 0 || this._currentIndex >= this._deps.landmarks.length) return null;
    return this._deps.landmarks[this._currentIndex];
  }

  open(landmarkOrId: any): boolean {
    const id = typeof landmarkOrId === "string" ? landmarkOrId : landmarkOrId?.id;
    const idx = this._deps.landmarks.findIndex((l) => l.id === id);
    if (idx < 0) return false;
    this._currentIndex = idx;
    this._render();
    this._root?.classList.remove("hidden");
    return true;
  }

  close(): void {
    this._currentIndex = -1;
    this._root?.classList.add("hidden");
  }

  next(): void {
    const len = this._deps.landmarks.length;
    if (!len) return;
    this._currentIndex = (this._currentIndex + 1 + len) % len;
    this._render();
    const lm = this.getCurrent();
    if (lm) this._deps.onCycleFly?.(lm);
  }

  prev(): void {
    const len = this._deps.landmarks.length;
    if (!len) return;
    this._currentIndex = (this._currentIndex - 1 + len) % len;
    this._render();
    const lm = this.getCurrent();
    if (lm) this._deps.onCycleFly?.(lm);
  }

  refreshLanguage(): void {
    if (this.isOpen()) this._render();
  }

  private _render(): void {
    const lm = this.getCurrent();
    if (!lm) return;
    const lang = getLang();
    const meta = LANDMARK_STORIES[lm.id];
    const total = this._deps.landmarks.length;
    const numStr = String(this._currentIndex + 1).padStart(2, "0");
    const totStr = String(total).padStart(2, "0");
    const wx = lm.world?.x ?? 0;
    const wz = lm.world?.z ?? 0;
    const nb = this._deps.getNeighborhoodAt(wx, wz);
    const ll = this._deps.worldToLatLon(wx, wz);
    const accent = meta?.accent || "gold";

    if (this._elCount) this._elCount.textContent = `${numStr} / ${totStr}`;
    if (this._elYear) this._elYear.textContent = meta?.year || "Santo Domingo";
    if (this._elHero) this._elHero.dataset.accent = accent;
    if (this._elIllust) this._elIllust.innerHTML = ARCH_SVG[accent] || ARCH_SVG.gold;
    if (this._elTitle) {
      this._elTitle.textContent = lang === "en" && meta?.titleEn ? meta.titleEn : lm.name;
    }
    if (this._elMeta) {
      this._elMeta.textContent = `${nb?.name || "Santo Domingo"} · ${ll.lat.toFixed(4)}° N, ${Math.abs(ll.lon).toFixed(4)}° W`;
    }
    if (this._elHighlight) {
      this._elHighlight.textContent = lang === "en"
        ? (meta?.highlightEn || lm.category || "Landmark")
        : (meta?.highlightEs || lm.category || "Monumento");
    }
    if (this._elStory) {
      this._elStory.textContent = lang === "en"
        ? (meta?.storyEn || lm.description || "")
        : (meta?.storyEs || lm.description || "");
    }
    if (this._elStreetView) {
      this._elStreetView.href = `https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=${ll.lat.toFixed(6)},${ll.lon.toFixed(6)}`;
    }
    if (this._btnClose) this._btnClose.setAttribute("aria-label", t("card.close"));
  }
}
