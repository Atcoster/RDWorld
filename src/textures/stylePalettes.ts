import type { FacadeStyleName, StyleConfigEntry, StylePalettesMap } from "./types.ts";

export const STYLE_PALETTES: StylePalettesMap = {
  colonial: [
    { wall: 0xdfc088, trim: 0xf4ebd8, shutter: 0x355444, glass: 0x1e303a, accent: 0xb2925e, name: "pale_ochre" },
    { wall: 0xcb866e, trim: 0xf2dfd1, shutter: 0x56382b, glass: 0x1e2c34, accent: 0x9b6854, name: "rose_terracotta" },
    { wall: 0xe5dcc5, trim: 0xf6f0e3, shutter: 0x38493c, glass: 0x22323c, accent: 0xb9aa90, name: "limestone" },
    { wall: 0x9db8c4, trim: 0xeef2f3, shutter: 0x2f4452, glass: 0x1c2b36, accent: 0x7b93a0, name: "pastel_blue" },
    { wall: 0xefe5d2, trim: 0xf8f3e8, shutter: 0x4b3c30, glass: 0x21303a, accent: 0xc2b49c, name: "warm_cream" },
  ],
  gazcue: [
    { wall: 0xe7dec9, trim: 0xf7f3e8, accent: 0xb8ac94, glass: 0x243e4d, metal: 0x8f9697, name: "cream" },
    { wall: 0xbcd8c8, trim: 0xeff6f0, accent: 0x88a896, glass: 0x213a46, metal: 0x84938c, name: "mint" },
    { wall: 0xe6bfa4, trim: 0xf8ebe1, accent: 0xc09478, glass: 0x283a45, metal: 0x948982, name: "peach" },
    { wall: 0xd9c9a8, trim: 0xf1e9d6, accent: 0xa89878, glass: 0x233844, metal: 0x8c877c, name: "sand" },
    { wall: 0xdce5e9, trim: 0xf5f9fa, accent: 0xa4b4be, glass: 0x1f394a, metal: 0x7e8e98, name: "sea_breeze" },
  ],
  modern: [
    { spandrel: 0xe6e2d7, glassTop: 0x5696c2, glassBot: 0x164164, mullion: 0xc0c8ce, name: "piantini_sky" },
    { spandrel: 0xdad5c8, glassTop: 0x3c848f, glassBot: 0x103642, mullion: 0x9faaa8, name: "emerald_tower" },
    { spandrel: 0xd0d4d8, glassTop: 0x66849d, glassBot: 0x1f3142, mullion: 0x505a63, name: "silver_steel" },
    { spandrel: 0xede8dc, glassTop: 0x3c71aa, glassBot: 0x11284d, mullion: 0xd6dadf, name: "sapphire_travertine" },
    { spandrel: 0x54585f, glassTop: 0x766c5c, glassBot: 0x22252a, mullion: 0x3a3f46, name: "bronze_exec" },
  ],
  urban_dr: [
    { wall: 0xd6af5a, trim: 0xecd9af, reja: 0x22262b, glass: 0x23323c, shop: false, name: "mustard" },
    { wall: 0x6caaa6, trim: 0xdeeeeb, reja: 0x20252a, glass: 0x1d2f38, shop: true, name: "turquoise_shop" },
    { wall: 0xd18e75, trim: 0xefd4c8, reja: 0x25262a, glass: 0x223038, shop: false, name: "salmon" },
    { wall: 0x89a8c1, trim: 0xdfe8f0, reja: 0x1f252b, glass: 0x1c2c3a, shop: true, name: "sky_shop" },
    { wall: 0xccc6b8, trim: 0xe8e4da, reja: 0x26292d, glass: 0x24313a, shop: false, name: "concrete_lime" },
  ],
  commercial: [
    { wall: 0xdad9d4, band: 0x1a5f5b, trim: 0xf0f0ec, glassTop: 0x3e7488, glassBot: 0x142e3b, name: "teal_plaza" },
    { wall: 0xe4dac6, band: 0x8f3a29, trim: 0xf5efe3, glassTop: 0x425b6a, glassBot: 0x19252e, name: "warm_retail" },
    { wall: 0xd4d8de, band: 0x1c4172, trim: 0xeff2f6, glassTop: 0x476d8f, glassBot: 0x162a40, name: "bank_blue" },
    { wall: 0xcdc4b4, band: 0x4a4e55, trim: 0xebe6dc, glassTop: 0x49616b, glassBot: 0x1c282e, name: "sandstone_corp" },
    { wall: 0x464a50, band: 0xa0703a, trim: 0x8b9097, glassTop: 0x516b7a, glassBot: 0x1a262e, name: "charcoal_boutique" },
  ],
  industrial: [
    { wall: 0x9aa1a6, ribDark: 0x70777c, ribLight: 0xbcc3c8, concrete: 0x8d8b84, name: "galvanized" },
    { wall: 0x6f858b, ribDark: 0x4c6066, ribLight: 0x8ea4aa, concrete: 0x85847e, name: "teal_sheet" },
    { wall: 0xa6a39a, ribDark: 0x7d7a72, ribLight: 0xc2bfb6, concrete: 0x949188, name: "tilt_concrete" },
    { wall: 0x9e8c72, ribDark: 0x756650, ribLight: 0xb8a68b, concrete: 0x8a847a, name: "weathered_ochre" },
    { wall: 0xb8b9b6, ribDark: 0x8c8e8b, ribLight: 0xd4d5d2, concrete: 0x96958f, name: "warehouse_white" },
  ],
};

export const STYLE_CONFIG: Record<FacadeStyleName, StyleConfigEntry> = {
  colonial:   { normalScale: 1.22, metalness: 0.04, nightBoost: 1.15, emissiveHex: 0xffd28a, envMapIntensity: 1.15 },
  gazcue:     { normalScale: 1.08, metalness: 0.05, nightBoost: 1.10, emissiveHex: 0xffd999, envMapIntensity: 1.18 },
  modern:     { normalScale: 0.85, metalness: 1.00, nightBoost: 1.32, emissiveHex: 0xffe4b5, envMapIntensity: 1.85 },
  urban_dr:   { normalScale: 1.18, metalness: 0.04, nightBoost: 1.15, emissiveHex: 0xffcf82, envMapIntensity: 1.15 },
  commercial: { normalScale: 0.92, metalness: 1.00, nightBoost: 1.40, emissiveHex: 0xffe9c2, envMapIntensity: 1.80 },
  industrial: { normalScale: 1.18, metalness: 1.00, nightBoost: 0.90, emissiveHex: 0xffe0a8, envMapIntensity: 1.10 },
};
