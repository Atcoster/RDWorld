import { bootApp } from "./bootApp.ts";

export * from "./types.ts";
export * from "./domRefs.ts";
export * from "./spawnTravel.ts";
export * from "./satelliteController.ts";
export * from "./hotkeys.ts";
export * from "./debugApi.ts";
export * from "./frameLoop.ts";
export { bootApp };

if (typeof document !== "undefined" && document.getElementById("c")) {
  void bootApp();
}
