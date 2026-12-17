import { MARITIME_ROUTES_A } from "./maritimeRoutesA.ts";
import { MARITIME_ROUTES_B } from "./maritimeRoutesB.ts";
import type { MaritimeRoute } from "./types.ts";

export const MARITIME_ROUTES: readonly MaritimeRoute[] = Object.freeze([
  ...MARITIME_ROUTES_A,
  ...MARITIME_ROUTES_B,
]);
