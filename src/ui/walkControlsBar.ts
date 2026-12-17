import { WALK_SPEED_TIERS } from "../player/index.ts";
import { onLangChange, t } from "./i18n.ts";

export interface WalkControlsBarDeps {
  onToggleFirstPerson: () => void;
  onSelectSpeed: (level: 1 | 2 | 3 | 4) => void;
  onTogglePathAssist: () => void;
}

export interface WalkControlsSyncState {
  visible: boolean;
  firstPerson: boolean;
  speedLevel: 1 | 2 | 3 | 4;
  effectiveTier: 1 | 2 | 3 | 4;
  pathAssist: boolean;
}

const EYE_SVG = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6-10-6-10-6z"/><circle cx="12" cy="12" r="2.8"/></svg>`;
const PATH_SVG = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="6" cy="19" r="2.5"/><circle cx="18" cy="5" r="2.5"/><path d="M8.5 19H15a3 3 0 0 0 0-6H9a3 3 0 0 1 0-6h6.5"/></svg>`;

export class WalkControlsBar {
  private _root: HTMLElement;
  private _btnFp: HTMLButtonElement;
  private _fpLabel: HTMLElement;
  private _btnAssist: HTMLButtonElement;
  private _assistLabel: HTMLElement;
  private _speedBtns: HTMLButtonElement[] = [];
  private _speedReadout: HTMLElement;
  private _assistReadout: HTMLElement;
  private _lastKey = "";

  constructor(deps: WalkControlsBarDeps) {
    const hud = document.getElementById("hud") || document.body;
    const root = document.createElement("section");
    root.id = "walk-controls-bar";
    root.className = "hud-plate";
    root.setAttribute("aria-label", t("walk.barLabel"));

    const speedHtml = WALK_SPEED_TIERS.map(
      (tier) =>
        `<button type="button" class="walk-speed-btn" data-walk-speed="${tier.level}" aria-pressed="${tier.level === 2 ? "true" : "false"}" title="${t(tier.i18nKey)} · ${tier.speed.toFixed(1)} m/s">` +
        `<span class="walk-speed-btn__key tabular">${tier.key}</span>` +
        `<span class="walk-speed-btn__name">${t(tier.i18nKey)}</span>` +
        `</button>`
    ).join("");

    root.innerHTML =
      `<div class="walk-bar-toggles">` +
      `<button id="btn-walk-fp" type="button" class="walk-toggle-btn" aria-pressed="false" title="${t("walk.viewTitle")}">` +
      `${EYE_SVG}<span id="walk-fp-label">${t("walk.view3p")}</span><span class="walk-toggle-btn__key">P</span>` +
      `</button>` +
      `<button id="btn-walk-assist" type="button" class="walk-toggle-btn" aria-pressed="false" title="${t("walk.assistTitle")}">` +
      `${PATH_SVG}<span id="walk-assist-label">${t("walk.assistOff")}</span>` +
      `</button>` +
      `</div>` +
      `<div class="walk-speed-grid" role="group" aria-label="Velocidad de caminata">${speedHtml}</div>` +
      `<div class="walk-bar-meta">` +
      `<span id="walk-speed-readout" class="tabular">4.6 m/s</span>` +
      `<span id="walk-assist-readout">${t("walk.modeFree")}</span>` +
      `</div>`;

    hud.appendChild(root);
    this._root = root;
    this._btnFp = root.querySelector("#btn-walk-fp") as HTMLButtonElement;
    this._fpLabel = root.querySelector("#walk-fp-label") as HTMLElement;
    this._btnAssist = root.querySelector("#btn-walk-assist") as HTMLButtonElement;
    this._assistLabel = root.querySelector("#walk-assist-label") as HTMLElement;
    this._speedReadout = root.querySelector("#walk-speed-readout") as HTMLElement;
    this._assistReadout = root.querySelector("#walk-assist-readout") as HTMLElement;
    this._speedBtns = Array.from(root.querySelectorAll<HTMLButtonElement>(".walk-speed-btn"));

    this._btnFp.addEventListener("click", () => deps.onToggleFirstPerson());
    this._btnAssist.addEventListener("click", () => deps.onTogglePathAssist());
    for (const btn of this._speedBtns) {
      btn.addEventListener("click", () => {
        const lvl = Number(btn.dataset.walkSpeed) as 1 | 2 | 3 | 4;
        deps.onSelectSpeed(lvl);
      });
    }
    onLangChange(() => this.refreshLanguage());
  }

  refreshLanguage(): void {
    this._lastKey = "";
    this._root.setAttribute("aria-label", t("walk.barLabel"));
    this._btnFp.title = t("walk.viewTitle");
    this._btnAssist.title = t("walk.assistTitle");
    for (let i = 0; i < this._speedBtns.length; i++) {
      const btn = this._speedBtns[i];
      const tier = WALK_SPEED_TIERS[i];
      if (!tier) continue;
      const nameEl = btn.querySelector(".walk-speed-btn__name");
      if (nameEl) nameEl.textContent = t(tier.i18nKey);
      btn.title = `${t(tier.i18nKey)} · ${tier.speed.toFixed(1)} m/s`;
    }
  }

  sync(state: WalkControlsSyncState): void {
    const key = `${state.visible ? 1 : 0}:${state.firstPerson ? 1 : 0}:${state.speedLevel}:${state.effectiveTier}:${state.pathAssist ? 1 : 0}`;
    if (key === this._lastKey) return;
    this._lastKey = key;

    this._root.classList.toggle("hidden", !state.visible);
    if (!state.visible) return;

    this._btnFp.setAttribute("aria-pressed", state.firstPerson ? "true" : "false");
    this._fpLabel.textContent = state.firstPerson ? t("walk.view1p") : t("walk.view3p");

    this._btnAssist.setAttribute("aria-pressed", state.pathAssist ? "true" : "false");
    this._assistLabel.textContent = state.pathAssist ? t("walk.assistOn") : t("walk.assistOff");
    this._assistReadout.textContent = state.pathAssist ? t("walk.modeAssist") : t("walk.modeFree");

    const boosted = state.effectiveTier > state.speedLevel;
    for (const btn of this._speedBtns) {
      const lvl = Number(btn.dataset.walkSpeed);
      btn.setAttribute("aria-pressed", lvl === state.speedLevel ? "true" : "false");
      btn.dataset.boosted = boosted && lvl === state.effectiveTier ? "true" : "false";
    }
    const effTierObj = WALK_SPEED_TIERS[state.effectiveTier - 1];
    this._speedReadout.dataset.boosted = boosted ? "true" : "false";
    this._speedReadout.textContent = `${effTierObj.speed.toFixed(1)} m/s${boosted ? " ↑" : ""}`;
  }
}
