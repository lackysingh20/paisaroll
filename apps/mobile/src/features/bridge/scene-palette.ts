/**
 * The bridge's colours (art-direction.md §2.2). Every one is a design token or a mix of tokens, so the
 * art follows the palette and no colour is written here. PROPOSED: the mixes. Dark is the same scene
 * at dusk, with nothing pure white; outlines are deep indigo from `ink`, never black; skin is the same
 * in both themes (§2.2).
 */
import { darkPalette, lightPalette, type ColorScheme } from '@paisaroll/design-tokens';

const L = lightPalette;
const D = darkPalette;

const channels = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));

/** `amount` of `b` in `a`, 0 to 1. */
function mix(a: string, b: string, amount: number): string {
  const to = channels(b);
  const mixed = channels(a).map((v, i) => Math.round(v + ((to[i] ?? 0) - v) * amount));
  return `#${mixed.map((v) => v.toString(16).padStart(2, '0')).join('')}`;
}

const wood = L.warning;
const skin = mix(mix(wood, L.error, 0.35), L.bg, 0.38);
const dusk = mix(D.bg, L.primary, 0.3);
/** A daylight colour as it looks at dusk. */
const atDusk = (colour: string, amount = 0.42) => mix(colour, dusk, amount);

const light = {
  outline: L.ink,
  skyTop: L['surface.blue'],
  skyBottom: L['surface.cool'],
  cloud: L.bg,
  hill: mix(L['surface.lavender'], L['surface.cool'], 0.45),
  water: mix(L['surface.blue'], L['primary.light'], 0.24),
  ripple: L['surface.cool'],
  grass: mix(L.success, L.bg, 0.5),
  earth: mix(wood, L.bg, 0.42),
  leaf: mix(L.success, L.bg, 0.28),
  trunk: mix(wood, L.ink, 0.25),
  wall: mix(L.bg, D.warning, 0.22),
  roof: L['primary.light'],
  door: mix(wood, L.bg, 0.15),
  window: L['surface.cool'],
  woodTop: mix(D.warning, L.bg, 0.2),
  woodSide: mix(wood, D.warning, 0.35),
  beam: mix(wood, L.ink, 0.15),
  slot: L.muted,
  next: L.primary,
  shirt: L['surface.lavender'],
  shirtShade: mix(L['surface.lavender'], L.primary, 0.28),
  trousers: mix(L.ink, L.primary, 0.3),
  shoe: L.ink,
  hair: mix(L.ink, wood, 0.18),
  skin,
  skinShade: mix(skin, wood, 0.35),
  cloth: mix(D.warning, L.bg, 0.45),
  clothShade: mix(D.warning, wood, 0.3),
  accent: L['primary.light'],
  pale: L.bg,
  pot: mix(L.error, L.bg, 0.35),
};

export type ScenePalette = Record<keyof typeof light, string>;

const dark: ScenePalette = {
  outline: mix(L.ink, D.bg, 0.45),
  skyTop: mix(D.bg, L.primary, 0.26),
  skyBottom: mix(mix(D.bg, L.primary, 0.42), D.error, 0.2),
  cloud: mix(dusk, D.primary, 0.22),
  hill: mix(dusk, L.primary, 0.22),
  water: mix(D.bg, L.primary, 0.4),
  ripple: mix(dusk, D.primary, 0.4),
  grass: atDusk(light.grass, 0.55),
  earth: atDusk(light.earth, 0.55),
  leaf: atDusk(light.leaf, 0.5),
  trunk: atDusk(light.trunk),
  wall: atDusk(light.wall),
  roof: atDusk(light.roof, 0.3),
  door: atDusk(light.door),
  window: D.warning,
  woodTop: atDusk(light.woodTop, 0.28),
  woodSide: atDusk(light.woodSide, 0.3),
  beam: atDusk(light.beam),
  slot: D['text.3'],
  next: D.primary,
  shirt: atDusk(light.shirt, 0.14),
  shirtShade: atDusk(light.shirtShade, 0.2),
  trousers: mix(L.primary, D.bg, 0.45),
  shoe: mix(L.ink, D.primary, 0.12),
  hair: light.hair,
  skin,
  skinShade: light.skinShade,
  cloth: atDusk(light.cloth, 0.28),
  clothShade: atDusk(light.clothShade, 0.3),
  accent: atDusk(light.accent, 0.2),
  pale: D.ink,
  pot: atDusk(light.pot, 0.3),
};

export const scenePalette: Record<ColorScheme, ScenePalette> = { light, dark };
