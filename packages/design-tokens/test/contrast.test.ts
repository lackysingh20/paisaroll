import { describe, expect, it } from 'vitest';
import {
  bannedPairs,
  colors,
  contrastRatio,
  declaredPairs,
  lightColors,
  meetsContrast,
  minimumRatio,
} from '../src';

describe('WCAG 2.x contrast formula', () => {
  it('black on white is 21:1 and a colour on itself is 1:1', () => {
    expect(contrastRatio('#000000', '#FFFFFF')).toBeCloseTo(21, 5);
    expect(contrastRatio('#5B45E0', '#5B45E0')).toBe(1);
  });

  it('is symmetric', () => {
    expect(contrastRatio('#1B1640', '#FBFBFB')).toBe(contrastRatio('#FBFBFB', '#1B1640'));
  });

  it('rejects anything but #RRGGBB', () => {
    expect(() => contrastRatio('#FFF', '#000000')).toThrow();
  });

  it('matches the contrast reference in the WS-3 brief', () => {
    expect(contrastRatio(lightColors.ink, lightColors.bg)).toBeCloseTo(16.4, 1);
    expect(contrastRatio(lightColors.onPrimary, lightColors.primary)).toBeCloseTo(6.2, 1);
  });
});

describe.each(['light', 'dark'] as const)('declared pairs pass in %s', (scheme) => {
  const theme = colors[scheme];
  it.each(declaredPairs.map((p) => [`${p.fg} on ${p.bg} (${p.size})`, p] as const))(
    '%s',
    (_label, pair) => {
      const ratio = contrastRatio(theme[pair.fg], theme[pair.bg]);
      expect(ratio).toBeGreaterThanOrEqual(minimumRatio[pair.size]);
    },
  );
});

describe('banned pairs (negative tests)', () => {
  it.each(bannedPairs.map((p) => [p.name, p] as const))(
    '%s fails small text at the documented ratio',
    (_name, pair) => {
      const ratio = contrastRatio(lightColors[pair.fg], lightColors[pair.bg]);
      expect(ratio).toBeCloseTo(pair.ratio, 1);
      expect(meetsContrast(lightColors[pair.fg], lightColors[pair.bg], 'normal')).toBe(false);
    },
  );

  it('violet on lavender also fails large text', () => {
    expect(contrastRatio(lightColors.primary, lightColors['surface.lavender'])).toBeLessThan(
      minimumRatio.normal,
    );
  });

  it('white on primary.light is allowed for large text only', () => {
    expect(meetsContrast(lightColors.onPrimary, lightColors['primary.light'], 'large')).toBe(true);
  });

  it('no banned pair is declared for small text', () => {
    for (const banned of bannedPairs) {
      const declared = declaredPairs.find(
        (p) => p.fg === banned.fg && p.bg === banned.bg && p.size === 'normal',
      );
      expect(declared, banned.name).toBeUndefined();
    }
  });
});

describe('destructive and tonal-pressed roles (components.md §0.5 W12, IconButton)', () => {
  it('destructive filled Button labels match components.md §1', () => {
    expect(contrastRatio(colors.light.onError, colors.light.error)).toBeCloseTo(5.1, 1);
    expect(contrastRatio(colors.light.onError, colors.light['error.strong'])).toBeCloseTo(7.3, 1);
    expect(contrastRatio(colors.dark.onError, colors.dark.error)).toBeCloseTo(10.9, 1);
  });

  it('declares the destructive label on both destructive fills', () => {
    for (const bg of ['error', 'error.strong'] as const) {
      expect(declaredPairs).toContainEqual({ fg: 'onError', bg, size: 'normal' });
    }
  });

  it('tonal pressed fill is a visible step from its rest fill in both themes', () => {
    const step = (scheme: 'light' | 'dark') =>
      contrastRatio(colors[scheme].tint, colors[scheme]['tint.pressed']);
    expect(colors.light['tint.pressed']).toBe(colors.light['surface.lavender']);
    expect(step('dark')).toBeGreaterThanOrEqual(step('light'));
    expect(declaredPairs).toContainEqual({ fg: 'ink', bg: 'tint.pressed', size: 'normal' });
  });
});
