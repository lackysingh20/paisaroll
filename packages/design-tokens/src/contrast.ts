/** WCAG 2.x contrast ratio (https://www.w3.org/TR/WCAG22/#dfn-contrast-ratio). */

function channel(c8: number): number {
  const c = c8 / 255;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}

/** Relative luminance of an opaque #RRGGBB colour. */
export function relativeLuminance(hex: string): number {
  const m = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex);
  if (!m) throw new Error(`expected #RRGGBB, got ${hex}`);
  const [r, g, b] = [m[1], m[2], m[3]].map((h) => channel(parseInt(h as string, 16))) as [
    number,
    number,
    number,
  ];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrastRatio(a: string, b: string): number {
  const la = relativeLuminance(a);
  const lb = relativeLuminance(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

/** normal = body text (4.5:1); large = large text (3:1); nonText = UI parts and graphics (3:1). */
export type SizeClass = 'normal' | 'large' | 'nonText';

export const minimumRatio: Readonly<Record<SizeClass, number>> = {
  normal: 4.5,
  large: 3,
  nonText: 3,
};

export function meetsContrast(fg: string, bg: string, size: SizeClass): boolean {
  return contrastRatio(fg, bg) >= minimumRatio[size];
}
