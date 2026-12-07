/** Motion tokens v0 (Plan §5.5; brand-and-tokens.md §11). Never linear. */

export const durations = {
  micro: 100,
  short: 200,
  medium: 300,
  long: 450,
  xlong: 700,
  hero: 1000,
} as const;
export type DurationName = keyof typeof durations;

/** cubic-bezier(x1, y1, x2, y2) control points. */
export type CubicBezier = readonly [number, number, number, number];

export const easings = {
  standard: [0.2, 0, 0, 1],
  emphasizedDecelerate: [0.05, 0.7, 0.1, 1],
  emphasizedAccelerate: [0.3, 0, 0.8, 0.15],
} as const satisfies Record<string, CubicBezier>;
export type EasingName = keyof typeof easings;
