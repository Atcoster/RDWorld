import {
  formatNavDistance,
  iconForCategory,
  MAX_LABELS,
  type NavCandidate,
  type NavPoolSlot,
} from "./navHelpers.ts";

export function createNavPool(
  container: HTMLElement | null,
  onSelectLandmark: ((lm: any) => void) | null,
  onSelectPOI: ((poi: any, dist: number) => void) | null
): NavPoolSlot[] {
  const pool: NavPoolSlot[] = [];
  if (!container) return pool;
  container.textContent = "";
  for (let i = 0; i < MAX_LABELS; i++) {
    const btn = document.createElement("button") as NavPoolSlot["el"];
    btn.type = "button";
    btn.className = "nav-label hidden";
    btn.setAttribute("tabindex", "-1");
    btn.innerHTML = `<span class="nav-label__dot" aria-hidden="true"></span><span class="nav-label__icon-wrap"></span><span class="nav-label__name"></span><span class="nav-label__dist"></span>`;
    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      const item = btn._item;
      if (!item) return;
      if (item.kind === "landmark" && onSelectLandmark) {
        onSelectLandmark(item.raw);
      } else if (item.kind === "poi" && onSelectPOI) {
        onSelectPOI(item.raw, item.dist);
      }
    });
    container.appendChild(btn);
    pool.push({
      el: btn,
      iconWrap: btn.querySelector(".nav-label__icon-wrap"),
      nameEl: btn.querySelector(".nav-label__name"),
      distEl: btn.querySelector(".nav-label__dist"),
      lastIconKey: "",
      lastName: "",
      lastDist: "",
      lastKind: "",
    });
  }
  return pool;
}

export function applyNavSlot(
  slot: NavPoolSlot,
  item: NavCandidate,
  sx: number,
  sy: number,
  alpha: number,
  scale: number
): void {
  slot.el._item = item;
  if (slot.lastKind !== item.kind) {
    slot.lastKind = item.kind;
    slot.el.className = item.kind === "landmark" ? "nav-label nav-label--landmark" : "nav-label nav-label--poi";
  } else {
    slot.el.classList.remove("hidden");
  }

  const iconKey = item.kind + ":" + item.category;
  if (slot.lastIconKey !== iconKey && slot.iconWrap) {
    slot.lastIconKey = iconKey;
    slot.iconWrap.innerHTML = iconForCategory(item.kind, item.category);
  }
  if (slot.lastName !== item.name && slot.nameEl) {
    slot.lastName = item.name;
    slot.nameEl.textContent = item.name;
  }
  const distStr = formatNavDistance(item.dist);
  if (slot.lastDist !== distStr && slot.distEl) {
    slot.lastDist = distStr;
    slot.distEl.textContent = distStr;
  }

  slot.el.style.opacity = alpha.toFixed(2);
  slot.el.style.transform = `translate3d(${Math.round(sx)}px, ${Math.round(sy)}px, 0) translate(-50%, -100%) scale(${scale.toFixed(3)})`;
}
