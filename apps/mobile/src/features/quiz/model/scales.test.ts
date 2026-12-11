import { nearestIndex } from '../ui/nearestIndex';
import { buildScale, SCALES } from './scales';

describe('slider scales', () => {
  it('expands segments and ends on the last value', () => {
    expect(buildScale([[0, 1_000, 500]])).toEqual([0, 500, 1_000]);
    expect(
      buildScale([
        [0, 1_000, 500],
        [1_000, 2_000, 1_000],
      ]),
    ).toEqual([0, 500, 1_000, 2_000]);
  });

  it('every scale rises strictly', () => {
    for (const scale of Object.values(SCALES)) {
      for (let i = 1; i < scale.length; i++) expect(scale[i]!).toBeGreaterThan(scale[i - 1]!);
    }
  });

  it('salary runs ₹5,000 to ₹10,00,000 in coarser steps higher up', () => {
    const s = SCALES.salary;
    expect(s[0]).toBe(5_000);
    expect(s[s.length - 1]).toBe(10_00_000);
    expect(s).toContain(50_000);
    expect(s).toContain(1_02_500);
    expect(s).not.toContain(1_01_000);
  });

  it('finds the nearest step for a typed value (PRD §4.13 AC2: ₹1,25,000)', () => {
    const s = SCALES.salary;
    expect(s[nearestIndex(s, 1_25_000)]).toBe(1_25_000);
    expect(s[nearestIndex(s, 1_26_000)]).toBe(1_25_000);
    expect(s[nearestIndex(s, 1_26_500)]).toBe(1_27_500);
    expect(nearestIndex(s, 1_000)).toBe(0);
    expect(nearestIndex(s, 50_00_000)).toBe(s.length - 1);
  });
});
