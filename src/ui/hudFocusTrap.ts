export function getFocusableElements(container: HTMLElement | null): HTMLElement[] {
  if (!container) return [];
  const selector =
    'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';
  const list = container.querySelectorAll<HTMLElement>(selector);
  const visible: HTMLElement[] = [];
  for (let i = 0; i < list.length; i++) {
    const el = list[i];
    if (el.offsetParent === null && el !== document.activeElement) continue;
    if (el.closest(".hidden")) continue;
    visible.push(el);
  }
  return visible;
}

export interface FocusTrapHooks {
  isMapOpen: () => boolean;
  isStudioOpen: () => boolean;
  getMapModal: () => HTMLElement | null;
  getStudioDrawer: () => HTMLElement | null;
  closeMap: () => void;
  closeStudio: () => void;
}

export function bindHudFocusTrap(hooks: FocusTrapHooks): void {
  document.addEventListener(
    "keydown",
    (e) => {
      const container = hooks.isMapOpen()
        ? hooks.getMapModal()
        : hooks.isStudioOpen()
          ? hooks.getStudioDrawer()
          : null;
      if (!container) return;

      if (e.code === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        if (hooks.isMapOpen()) hooks.closeMap();
        else if (hooks.isStudioOpen()) hooks.closeStudio();
        return;
      }

      if (e.code === "Tab") {
        const focusables = getFocusableElements(container);
        if (!focusables.length) return;
        e.preventDefault();
        e.stopPropagation();
        const idx = focusables.indexOf(document.activeElement as HTMLElement);
        const nextIdx = e.shiftKey
          ? (idx <= 0 ? focusables.length - 1 : idx - 1)
          : (idx < 0 || idx >= focusables.length - 1 ? 0 : idx + 1);
        focusables[nextIdx].focus();
      }
    },
    true
  );
}
