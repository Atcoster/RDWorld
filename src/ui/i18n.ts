export type AppLang = "es" | "en";

const STORAGE_KEY = "rdw_lang";

const DICT: Record<string, { es: string; en: string }> = {
  "mode.walk": { es: "Caminar", en: "Walk" },
  "mode.explore": { es: "Explorar 3D", en: "Explore 3D" },
  "mode.flight": { es: "Vuelo", en: "Guided Flight" },
  "mode.walkTitle": { es: "Explorar a pie a nivel de calle", en: "Explore on foot at street level" },
  "mode.exploreTitle": { es: "Vista aérea 3D orbital (T)", en: "3D aerial orbit view (T)" },
  "mode.flightTitle": { es: "Vuelo guiado por Santo Domingo (G)", en: "Guided flight over Santo Domingo (G)" },
  "nav.map": { es: "Mapa", en: "Map" },
  "nav.studio": { es: "Estudio", en: "Studio" },
  "nav.vehicle": { es: "Vehículo", en: "Vehicle" },
  "nav.labels": { es: "Etiquetas", en: "Labels" },
  "nav.sound": { es: "Sonido", en: "Sound" },
  "nav.soundTitle": { es: "Sonido ambiental de Santo Domingo", en: "Santo Domingo ambient sound" },
  "nav.fullscreen": { es: "Pantalla completa", en: "Fullscreen" },
  "nav.langTitle": { es: "Cambiar idioma ES / EN", en: "Switch language ES / EN" },
  "exp.north": { es: "Orientar al norte (R)", en: "Orient north (R)" },
  "exp.zoomIn": { es: "Acercar vista", en: "Zoom in" },
  "exp.zoomOut": { es: "Alejar vista", en: "Zoom out" },
  "exp.reset": { es: "Restablecer vista", en: "Reset view" },
  "flight.prev": { es: "Parada anterior", en: "Previous stop" },
  "flight.play": { es: "Reanudar vuelo", en: "Resume flight" },
  "flight.pause": { es: "Pausar vuelo", en: "Pause flight" },
  "flight.next": { es: "Siguiente parada", en: "Next stop" },
  "flight.end": { es: "Finalizar", en: "End flight" },
  "flight.endTitle": { es: "Finalizar vuelo y volver a caminar (Esc)", en: "End flight and return to Walk (Esc)" },
  "card.kicker": { es: "Detalles del monumento", en: "Landmark details" },
  "card.walkHere": { es: "Caminar aquí", en: "Walk here" },
  "card.explore3d": { es: "Ver desde arriba", en: "Explore 3D" },
  "card.streetView": { es: "Street View", en: "Street View" },
  "card.prev": { es: "Anterior", en: "Previous" },
  "card.next": { es: "Siguiente", en: "Next" },
  "card.close": { es: "Cerrar ficha", en: "Close card" },
  "badge.walk": { es: "A pie", en: "Walking" },
  "badge.explore": { es: "Explorar 3D", en: "Explore 3D" },
  "badge.flight": { es: "Vuelo guiado", en: "Guided Flight" },
  "badge.driving": { es: "Conduciendo", en: "Driving" },
  "toast.walk": { es: "Modo caminar activado", en: "Walk mode active" },
  "toast.explore": { es: "Modo Explorar 3D activado", en: "Explore 3D mode active" },
  "toast.flight": { es: "Iniciando vuelo guiado por Santo Domingo", en: "Starting guided flight over Santo Domingo" },
  "toast.north": { es: "Vista orientada al norte", en: "Oriented north" },
  "toast.reset": { es: "Vista aérea restablecida", en: "Aerial view reset" },
  "hint.dragOrbit": { es: "Orbitar", en: "Orbit" },
  "hint.rightPan": { es: "Mover / Menú", en: "Pan / Menu" },
  "hint.dblZoom": { es: "Acercar", en: "Fly closer" },
  "hint.wheel": { es: "Zoom", en: "Zoom" },
  "hint.north": { es: "Norte", en: "North" },
  "hint.walkExit": { es: "Caminar", en: "Walk" },
  "hint.pause": { es: "Pausar", en: "Pause" },
  "hint.stops": { es: "Paradas", en: "Stops" },
  "hint.exit": { es: "Salir", en: "Exit" },
  "hint.walk": { es: "Caminar", en: "Walk" },
  "hint.run": { es: "Correr", en: "Run" },
  "hint.jump": { es: "Saltar", en: "Jump" },
  "hint.cam": { es: "Cámara", en: "Camera" },
  "hint.look": { es: "Girar vista", en: "Look" },
  "hint.drive": { es: "Conducir", en: "Drive" },
  "hint.steer": { es: "Girar", en: "Steer" },
  "hint.turbo": { es: "Turbo", en: "Boost" },
  "hint.drift": { es: "Drift", en: "Drift" },
  "hint.horn": { es: "Bocina", en: "Horn" },
  "hint.lights": { es: "Luces", en: "Lights" },
  "hint.exitVeh": { es: "Bajar", en: "Exit" },
  "hint.map": { es: "Mapa", en: "Map" },
  "hint.explore": { es: "Explorar 3D", en: "Explore 3D" },
  "key.drag": { es: "Arrastrar", en: "Drag" },
  "key.rightClick": { es: "Clic der", en: "Right-drag" },
  "key.dblClick": { es: "Doble clic", en: "Double-click" },
  "key.wheel": { es: "Rueda", en: "Wheel" },
  "key.space": { es: "Espacio", en: "Space" },
  "key.leftClick": { es: "Clic izq", en: "Left-click" },
  "prompt.enterVehicle": { es: "Entrar al vehículo", en: "Enter vehicle" },
  "toast.soundOn": { es: "Sonido ambiental activado", en: "Ambient sound active" },
  "toast.soundOff": { es: "Sonido ambiental silenciado", en: "Ambient sound muted" },
  "toast.fpOn": { es: "Vista en primera persona (P)", en: "First-person view (P)" },
  "toast.fpOff": { es: "Vista en tercera persona (P)", en: "Third-person view (P)" },
  "toast.assistOn": { es: "Asistente de rutas activado", en: "Path-Assist enabled" },
  "toast.assistOff": { es: "Movimiento libre activado", en: "Free Roam enabled" },
  "walk.barLabel": { es: "Controles de caminata", en: "Walk controls" },
  "walk.view1p": { es: "1P · Ojos", en: "1P · Eye" },
  "walk.view3p": { es: "3P · Vista", en: "3P · 3rd" },
  "walk.viewTitle": { es: "Alternar 1ra / 3ra persona (P)", en: "Toggle 1st / 3rd person (P)" },
  "walk.assistOn": { es: "Rutas", en: "Path" },
  "walk.assistOff": { es: "Libre", en: "Free" },
  "walk.assistTitle": { es: "Asistente de aceras y plazas / Movimiento libre", en: "Path-Assist / Free Roam" },
  "walk.speed1": { es: "Paseo", en: "Stroll" },
  "walk.speed2": { es: "Caminar", en: "Walk" },
  "walk.speed3": { es: "Trotar", en: "Jog" },
  "walk.speed4": { es: "Rápido", en: "Sprint" },
  "walk.modeFree": { es: "Movimiento libre", en: "Free Roam" },
  "walk.modeAssist": { es: "Guía por rutas", en: "Path-Assist" },
};

let currentLang: AppLang = loadInitialLang();
const listeners = new Set<(lang: AppLang) => void>();

function loadInitialLang(): AppLang {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved === "en" || saved === "es") return saved;
  } catch {}
  return "es";
}

export function getLang(): AppLang {
  return currentLang;
}

export function t(key: string): string {
  const entry = DICT[key];
  if (!entry) return key;
  return entry[currentLang] || entry.es;
}

export function setLang(lang: AppLang): AppLang {
  const next: AppLang = lang === "en" ? "en" : "es";
  if (next === currentLang) return currentLang;
  currentLang = next;
  try {
    localStorage.setItem(STORAGE_KEY, next);
  } catch {}
  if (typeof document !== "undefined") {
    document.documentElement.lang = next;
    applyStaticDomTranslations(next);
  }
  for (const cb of listeners) cb(next);
  return currentLang;
}

export function toggleLang(): AppLang {
  return setLang(currentLang === "es" ? "en" : "es");
}

export function onLangChange(cb: (lang: AppLang) => void): () => void {
  listeners.add(cb);
  return () => listeners.delete(cb);
}

export function applyStaticDomTranslations(lang: AppLang = currentLang): void {
  if (typeof document === "undefined") return;
  for (const el of document.querySelectorAll<HTMLElement>("[data-i18n]")) {
    const key = el.dataset.i18n;
    if (!key) continue;
    const entry = DICT[key];
    if (entry) el.textContent = entry[lang];
  }
  for (const el of document.querySelectorAll<HTMLElement>("[data-i18n-title]")) {
    const key = el.dataset.i18nTitle;
    if (!key) continue;
    const entry = DICT[key];
    if (entry) el.title = entry[lang];
  }
  for (const el of document.querySelectorAll<HTMLElement>("[data-i18n-aria]")) {
    const key = el.dataset.i18nAria;
    if (!key) continue;
    const entry = DICT[key];
    if (entry) el.setAttribute("aria-label", entry[lang]);
  }
}
