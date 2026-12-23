import { describe, expect, it } from 'vitest';
import {
  boxShadow,
  darkPalette,
  durations,
  easings,
  elevation,
  fontWeights,
  lightPalette,
  radii,
  spacing,
  typeScale,
  disabledOpacity,
  touchTarget,
} from '../src';

// Copied by hand from docs/plans/workstreams/WS-3.md "Design tokens v0". A change here is a
// contract change (CLAUDE.md §8).
describe('token values match the v0 contract', () => {
  it('light colours', () => {
    expect(lightPalette).toEqual({
      bg: '#FBFBFB',
      'surface.cool': '#E8F9FF',
      'surface.blue': '#C4D9FF',
      'surface.lavender': '#C5BAFF',
      // Owner approval, 2026-12-23 (owner question 2): locked badge tiles.
      'surface.neutral': '#ECECEE',
      tint: '#EEEAFF',
      primary: '#5B45E0',
      'primary.pressed': '#4B36C8',
      'primary.light': '#7B66FF',
      onPrimary: '#FFFFFF',
      ink: '#1B1640',
      'text.2': '#45416B',
      'text.3': '#5A5785',
      muted: '#7D79AD',
      'onDark.muted': '#C9C6E8',
      'border.subtle': '#E4E1F2',
      success: '#0B7559',
      warning: '#8A5601',
      error: '#C93A30',
      'error.strong': '#A3291F',
    });
  });

  it('dark colours', () => {
    expect(darkPalette).toEqual({
      bg: '#141218',
      surface: '#1D1B22',
      'surface.raised': '#2B2930',
      'surface.neutral': '#36343A',
      ink: '#E6E0E9',
      'text.2': '#CAC4D0',
      'text.3': '#ABA5B5',
      primary: '#C5BAFF',
      onPrimary: '#381E72',
      'primary.pressed': '#B3A6FF',
      'border.subtle': '#49454F',
      success: '#7CD591',
      warning: '#EEB154',
      error: '#F2B8B5',
    });
  });

  it('dark mode never uses pure white', () => {
    expect(Object.values(darkPalette)).not.toContain('#FFFFFF');
  });

  it('type scale', () => {
    const sizes = Object.fromEntries(
      Object.entries(typeScale).map(([k, s]) => [
        k,
        `${s.fontSize}/${s.lineHeight} ${s.fontWeight}`,
      ]),
    );
    expect(sizes).toEqual({
      display: '34/41 800',
      title1: '28/34 700',
      title2: '22/28 700',
      title3: '20/25 600',
      headline: '17/22 600',
      body: '16/24 400',
      callout: '15/20 500',
      subhead: '14/20 500',
      footnote: '13/18 400',
      caption: '12/16 500',
      amountXL: '40/48 800',
      amountL: '28/34 700',
      amountM: '20/26 700',
    });
  });

  it('every amount style uses tabular figures; no other style does', () => {
    for (const [name, style] of Object.entries(typeScale)) {
      expect(style.tabularNums, name).toBe(name.startsWith('amount'));
    }
  });

  it('no Light or Thin weights', () => {
    expect(Math.min(...fontWeights)).toBe(400);
    for (const style of Object.values(typeScale)) expect(fontWeights).toContain(style.fontWeight);
  });

  it('layout, elevation and motion', () => {
    expect(spacing).toEqual([0, 2, 4, 8, 12, 16, 20, 24, 32, 40, 48, 64]);
    expect(radii).toEqual({ xs: 6, sm: 8, md: 12, lg: 16, xl: 24, pill: 999 });
    expect(touchTarget).toBe(48);
    expect(disabledOpacity).toBe(0.38);
    expect(elevation.level1).toMatchObject({
      offsetY: 1,
      blur: 2,
      color: { r: 27, g: 22, b: 64, a: 0.06 },
    });
    expect(elevation.level2).toMatchObject({ offsetY: 4, blur: 12, color: { a: 0.08 } });
    expect(elevation.level3).toMatchObject({ offsetY: 8, blur: 24, color: { a: 0.12 } });
    expect(durations).toEqual({
      micro: 100,
      short: 200,
      medium: 300,
      long: 450,
      xlong: 700,
      hero: 1000,
    });
    expect(easings).toEqual({
      standard: [0.2, 0, 0, 1],
      emphasizedDecelerate: [0.05, 0.7, 0.1, 1],
      emphasizedAccelerate: [0.3, 0, 0.8, 0.15],
    });
  });

  it('no easing is linear', () => {
    for (const [name, curve] of Object.entries(easings)) {
      const [x1, y1, x2, y2]: readonly number[] = curve;
      expect(x1 === y1 && x2 === y2, name).toBe(false);
    }
  });
});

describe('boxShadow', () => {
  it('renders an elevation level as a CSS box-shadow', () => {
    expect(boxShadow('level2')).toBe('0px 4px 12px rgba(27, 22, 64, 0.08)');
  });
});
