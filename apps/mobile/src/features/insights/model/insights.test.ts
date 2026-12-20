import {
  breakdown,
  bucketStatus,
  daysBetweenIso,
  pctFromBps,
  remapsFrom,
  vsUsual,
} from './insights';

const ROLL = {
  availablePaise: 250_000,
  usedPaise: 100_000,
  leftPaise: 150_000,
  beyondRollPaise: 0,
};

describe('bucketStatus (categories.md §6.3, §7)', () => {
  it('within plan when actual ≤ planned', () => {
    expect(bucketStatus({ bucket: 'family', plannedPaise: 100, actualPaise: 100 }, ROLL)).toEqual({
      kind: 'within',
    });
  });
  it('no plan amount: unknown is not zero', () => {
    expect(bucketStatus({ bucket: 'family', plannedPaise: null, actualPaise: 0 }, ROLL)).toEqual({
      kind: 'noPlan',
    });
  });
  it('essentials over plan: the amount over, never the Roll', () => {
    expect(
      bucketStatus({ bucket: 'daily_needs', plannedPaise: 600_000, actualPaise: 720_000 }, ROLL),
    ).toEqual({ kind: 'over', paise: 120_000, essentials: true });
  });
  it('Lifestyle over plan: the Roll covered it (PRD §8.12 AC2)', () => {
    expect(
      bucketStatus({ bucket: 'lifestyle', plannedPaise: 500_000, actualPaise: 600_000 }, ROLL),
    ).toEqual({ kind: 'rollCovered', paise: 100_000 });
  });
  it('Lifestyle beyond the Roll', () => {
    expect(
      bucketStatus(
        { bucket: 'lifestyle', plannedPaise: 500_000, actualPaise: 810_000 },
        { ...ROLL, usedPaise: 250_000, leftPaise: 0, beyondRollPaise: 60_000 },
      ),
    ).toEqual({ kind: 'beyondRoll', paise: 60_000 });
  });
  it('Lifestyle over plan with no Roll is over plan', () => {
    expect(
      bucketStatus({ bucket: 'lifestyle', plannedPaise: 500_000, actualPaise: 600_000 }, null),
    ).toEqual({ kind: 'over', paise: 100_000, essentials: false });
  });
});

describe('helpers', () => {
  it('percent from basis points, half-up, unsigned', () => {
    expect(pctFromBps(-800)).toBe(8);
    expect(pctFromBps(1_250)).toBe(13);
  });
  it('days between ISO dates', () => {
    expect(daysBetweenIso('2026-12-01', '2026-12-22')).toBe(21);
  });
  it('remaps: only categories off their default bucket', () => {
    expect(
      remapsFrom({ food: 'lifestyle', fun: 'lifestyle', rent: 'home_bills' } as const),
    ).toEqual([{ category: 'food', bucket: 'lifestyle' }]);
  });
  it('breakdown: expenses only, in the bucket and dates, biggest first', () => {
    const e = (category: string, amountPaise: number, entryDate: string, type = 'expense') =>
      ({ category, amountPaise, entryDate, type }) as never;
    expect(
      breakdown(
        [
          e('fun', 100, '2026-12-02'),
          e('shopping', 500, '2026-12-03'),
          e('fun', 300, '2026-12-09'),
          e('food', 900, '2026-12-09'),
          e('fun', 900, '2026-11-30'),
          e('other', 50, '2026-12-05', 'income'),
        ],
        { fun: 'lifestyle', shopping: 'lifestyle', food: 'daily_needs' },
        'lifestyle',
        { from: '2026-12-01', to: '2026-12-10' },
      ),
    ).toEqual([
      { category: 'shopping', paise: 500, count: 1 },
      { category: 'fun', paise: 400, count: 2 },
    ]);
  });
});

describe('investments (categories §8.4)', () => {
  it('breakdown leaves investments out, even one carrying a category', () => {
    const e = (category: string | null, amountPaise: number, type: string) =>
      ({ category, amountPaise, entryDate: '2026-12-05', type }) as never;
    expect(
      breakdown(
        [e('fun', 100, 'expense'), e(null, 5_000, 'investment'), e('fun', 7_000, 'investment')],
        { fun: 'lifestyle' },
        'lifestyle',
        { from: '2026-12-01', to: '2026-12-10' },
      ),
    ).toEqual([{ category: 'fun', paise: 100, count: 1 }]);
  });
});

describe('vsUsual (PRD §8.3 "18% more than usual")', () => {
  it('more and less, as a whole percent of the usual, half up', () => {
    expect(vsUsual(118_000, 100_000)).toEqual({ kind: 'more', pct: 18 });
    expect(vsUsual(50_000, 100_000)).toEqual({ kind: 'less', pct: 50 });
    expect(vsUsual(100_500, 100_000)).toEqual({ kind: 'more', pct: 1 });
  });
  it('under half a percent either way is about usual', () => {
    expect(vsUsual(100_400, 100_000)).toEqual({ kind: 'same' });
    expect(vsUsual(99_600, 100_000)).toEqual({ kind: 'same' });
  });
  it('no usual: nothing to say', () => {
    expect(vsUsual(10_000, undefined)).toBeNull();
    expect(vsUsual(10_000, 0)).toBeNull();
  });
});
