import { describe, expect, it } from 'vitest';
import { rupees } from '../src/money';
import { daysOfWork, vsUsual } from '../src/insights';

describe('insight formulas (SH §12.6)', () => {
  it('days of work = spend ÷ (salary ÷ 30), to one decimal', () => {
    // "4 days of work went on food orders": ₹4,300 on a ₹32,000 salary.
    expect(daysOfWork(rupees(4_300), rupees(32_000))).toEqual({ tenths: 40 });
    expect(daysOfWork(rupees(3_100), rupees(32_000))).toEqual({ tenths: 29 });
    expect(daysOfWork(rupees(1_000), rupees(60_000))).toEqual({ tenths: 5 });
  });

  it('days of work is unavailable without a salary (unknown is not zero)', () => {
    expect(daysOfWork(rupees(500), null)).toBeNull();
    expect(daysOfWork(rupees(500), rupees(0))).toBeNull();
  });

  it('vs usual = (this cycle − 3-cycle average) ÷ 3-cycle average, in basis points', () => {
    // "18% more than usual"
    expect(vsUsual(rupees(5_900), [rupees(5_000), rupees(5_000), rupees(5_000)])).toEqual({
      changeBps: 1_800,
      cycles: 3,
    });
    expect(vsUsual(rupees(4_100), [rupees(5_000), rupees(4_500), rupees(5_500)])).toEqual({
      changeBps: -1_800,
      cycles: 3,
    });
  });

  it('uses the last 3 cycles only', () => {
    expect(vsUsual(rupees(100), [rupees(1), rupees(100), rupees(100), rupees(100)])).toEqual({
      changeBps: 0,
      cycles: 3,
    });
  });

  it('with no usual spend there is no comparison', () => {
    expect(vsUsual(rupees(500), [])).toBeNull();
    expect(vsUsual(rupees(500), [rupees(0), rupees(0)])).toBeNull();
  });
});
