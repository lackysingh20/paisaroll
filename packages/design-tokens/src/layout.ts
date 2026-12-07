/** Spacing, radii, targets and elevation v0 (brand-and-tokens.md §5–6). */

/** 4-pt grid, in dp. */
export const spacing = [0, 2, 4, 8, 12, 16, 20, 24, 32, 40, 48, 64] as const;
export type Spacing = (typeof spacing)[number];

export const radii = { xs: 6, sm: 8, md: 12, lg: 16, xl: 24, pill: 999 } as const;
export type RadiusName = keyof typeof radii;

/** Minimum touch target on both platforms (dp/pt). */
export const touchTarget = 48;

/** Whole-control opacity for disabled state. */
export const disabledOpacity = 0.38;

export interface Shadow {
  offsetX: number;
  offsetY: number;
  blur: number;
  /** Shadow colour: ink (27, 22, 64) at an alpha. */
  color: { r: number; g: number; b: number; a: number };
}

const inkShadow = (offsetY: number, blur: number, a: number): Shadow => ({
  offsetX: 0,
  offsetY,
  blur,
  color: { r: 27, g: 22, b: 64, a },
});

/** Light theme only. Dark mode shows elevation with lighter surfaces, never shadows. */
export const elevation = {
  level1: inkShadow(1, 2, 0.06),
  level2: inkShadow(4, 12, 0.08),
  level3: inkShadow(8, 24, 0.12),
} as const;
export type ElevationName = keyof typeof elevation;

/** CSS box-shadow string for React Native's `boxShadow` style, e.g. "0px 1px 2px rgba(27, 22, 64, 0.06)". */
export function boxShadow(name: ElevationName): string {
  const { offsetX, offsetY, blur, color } = elevation[name];
  return `${offsetX}px ${offsetY}px ${blur}px rgba(${color.r}, ${color.g}, ${color.b}, ${color.a})`;
}
