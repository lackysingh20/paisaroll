import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { allocate } from '../src/allocation';
import { attributeCycle, closeRoll } from '../src/roll';
import { paise, rupees, type Paise } from '../src/money';

const amount = (max = 5_00_00_000) => fc.integer({ min: 0, max }).map((n) => n as Paise);

describe('allocate (PR-BRD §03)', () => {
  it('master plan §11: ₹50,000 salary, ₹23,500 essentials → 7,500 / 5,000 / 2,500 / 11,500', () => {
    const p = allocate({
      salary: rupees(50_000),
      mandatory: rupees(23_500),
      emergencyOpening: rupees(0),
      rollOpening: rupees(0),
    });
    expect(p).toEqual({
      emergencyTarget: rupees(3_00_000),
      emergencyComplete: false,
      rollCap: rupees(50_000),
      emergency: rupees(7_500),
      lifestyle: rupees(5_000),
      roll: rupees(2_500),
      investment: rupees(11_500),
      deficit: rupees(0),
    });
  });

  it('zero salary is never "emergency complete"', () => {
    const p = allocate({
      salary: paise(0),
      mandatory: paise(0),
      emergencyOpening: paise(0),
      rollOpening: paise(0),
    });
    expect(p.emergencyComplete).toBe(false);
  });

  it('rejects negative inputs', () => {
    expect(() =>
      allocate({
        salary: paise(-1),
        mandatory: paise(0),
        emergencyOpening: paise(0),
        rollOpening: paise(0),
      }),
    ).toThrow(RangeError);
  });

  describe('properties', () => {
    const input = fc.record({
      salary: amount(),
      mandatory: amount(),
      emergencyOpening: amount(50_00_00_000),
      rollOpening: amount(),
    });

    it('amounts are never negative', () => {
      fc.assert(
        fc.property(input, (x) => {
          const p = allocate(x);
          for (const v of [p.emergency, p.lifestyle, p.roll, p.investment, p.deficit]) {
            expect(v).toBeGreaterThanOrEqual(0);
          }
        }),
      );
    });

    it('allocations sum to salary, or a deficit is reported', () => {
      fc.assert(
        fc.property(input, (x) => {
          const p = allocate(x);
          const used = x.mandatory + p.emergency + p.lifestyle + p.roll + p.investment;
          if (x.mandatory <= x.salary) {
            expect(used).toBe(x.salary);
            expect(p.deficit).toBe(0);
          } else {
            expect(p.deficit).toBe(x.mandatory - x.salary);
            expect(p.emergency + p.lifestyle + p.roll + p.investment).toBe(0);
          }
        }),
      );
    });

    it('caps are never exceeded: 15% / 10% / 5–10% of salary, emergency gap, Roll cap', () => {
      fc.assert(
        fc.property(input, (x) => {
          const p = allocate(x);
          const S = x.salary;
          expect(p.emergency * 10_000).toBeLessThanOrEqual(S * 1_500 + 5_000);
          expect(p.emergency).toBeLessThanOrEqual(Math.max(0, 6 * S - x.emergencyOpening));
          expect(p.lifestyle * 10_000).toBeLessThanOrEqual(S * 1_000 + 5_000);
          expect(p.roll * 10_000).toBeLessThanOrEqual(
            S * (p.emergencyComplete ? 1_000 : 500) + 5_000,
          );
          expect(x.rollOpening + p.roll).toBeLessThanOrEqual(Math.max(x.rollOpening, p.rollCap));
          if (p.emergencyComplete) expect(p.emergency).toBe(0);
        }),
      );
    });
  });
});

// PR-BRD §08 acceptance tests (allocation and Roll rows).
describe('golden: PR-BRD §08 acceptance (allocation and Roll)', () => {
  const S = rupees(60_000);
  const M = rupees(30_000);
  const base = { salary: S, mandatory: M, rollOpening: rupees(0) };

  it('Emergency complete: 15% contribution stops; Roll goes from 5% to 10%', () => {
    const before = allocate({ ...base, emergencyOpening: rupees(3_59_999) });
    const after = allocate({ ...base, emergencyOpening: rupees(3_60_000) });
    expect(before.roll).toBe(rupees(3_000));
    expect(after.emergency).toBe(0);
    expect(after.roll).toBe(rupees(6_000));
  });

  it('Roll near / full cap: partial or zero contribution; residual investment rises', () => {
    const ef = rupees(3_60_000);
    const near = allocate({ ...base, emergencyOpening: ef, rollOpening: rupees(58_000) });
    const full = allocate({ ...base, emergencyOpening: ef, rollOpening: rupees(60_000) });
    expect(near.roll).toBe(rupees(2_000));
    expect(full.roll).toBe(0);
    expect(full.investment).toBeGreaterThan(near.investment);
  });

  it('Roll spent / salary falls: resume next cycle; keep an over-cap balance', () => {
    const spent = closeRoll({
      opening: rupees(60_000),
      contribution: rupees(0),
      spend: rupees(15_000),
    });
    expect(spent.closing).toBe(rupees(45_000));
    const next = allocate({
      ...base,
      emergencyOpening: rupees(3_60_000),
      rollOpening: spent.closing,
    });
    expect(next.roll).toBe(rupees(6_000));
    const fell = allocate({
      salary: rupees(50_000),
      mandatory: rupees(20_000),
      emergencyOpening: rupees(3_60_000),
      rollOpening: rupees(60_000),
    });
    expect(fell.roll).toBe(0);
    expect(
      closeRoll({ opening: rupees(60_000), contribution: fell.roll, spend: rupees(0) }).closing,
    ).toBe(rupees(60_000));
  });

  it('Salary rises: emergency target recomputed and contribution restarts', () => {
    const p = allocate({
      salary: rupees(80_000),
      mandatory: rupees(15_000),
      emergencyOpening: rupees(3_60_000),
      rollOpening: rupees(45_000),
    });
    expect(p.emergencyTarget).toBe(rupees(4_80_000));
    expect(p.emergencyComplete).toBe(false);
    expect(p.emergency).toBe(rupees(12_000));
  });

  it('Mandatory deficit: no negative contribution; deficit flagged', () => {
    const p = allocate({
      salary: rupees(30_000),
      mandatory: rupees(35_000),
      emergencyOpening: rupees(0),
      rollOpening: rupees(0),
    });
    expect(p.deficit).toBe(rupees(5_000));
    expect([p.emergency, p.lifestyle, p.roll, p.investment]).toEqual([0, 0, 0, 0]);
  });
});

describe('closeRoll (PR-BRD §04)', () => {
  it('records spend beyond the Roll as excess and never goes negative', () => {
    expect(
      closeRoll({ opening: rupees(0), contribution: rupees(6_000), spend: rupees(8_000) }),
    ).toEqual({
      closing: rupees(0),
      excess: rupees(2_000),
    });
  });

  it('the Roll never goes negative (property)', () => {
    fc.assert(
      fc.property(amount(), amount(), amount(), (opening, contribution, spend) => {
        const r = closeRoll({ opening, contribution, spend });
        expect(r.closing).toBeGreaterThanOrEqual(0);
        expect(r.excess).toBeGreaterThanOrEqual(0);
        expect(r.closing - r.excess).toBe(opening + contribution - spend);
      }),
    );
  });
});

// D5: lifestyle overspend draws down the Roll; essentials overspend is reported separately;
// anything beyond the Roll balance is excess; the Roll never goes negative; emergency and
// investment money are never touched.
describe('golden: D5 Monthly Roll attribution', () => {
  const plan = { essentialsPlanned: rupees(23_500), lifestylePlanned: rupees(5_000) };
  const roll = { rollOpening: rupees(1_000), rollContribution: rupees(2_500) };

  it('lifestyle within plan: Roll untouched', () => {
    expect(
      attributeCycle({
        ...plan,
        ...roll,
        essentialsActual: rupees(23_000),
        lifestyleActual: rupees(5_000),
      }),
    ).toEqual({
      essentialsOverspend: rupees(0),
      lifestyleOverspend: rupees(0),
      rollDrawdown: rupees(0),
      excess: rupees(0),
      rollClosing: rupees(3_500),
      usedRoll: false,
    });
  });

  it('lifestyle overspend draws down the Roll', () => {
    const r = attributeCycle({
      ...plan,
      ...roll,
      essentialsActual: rupees(23_500),
      lifestyleActual: rupees(7_000),
    });
    expect(r.lifestyleOverspend).toBe(rupees(2_000));
    expect(r.rollDrawdown).toBe(rupees(2_000));
    expect(r.rollClosing).toBe(rupees(1_500));
    expect(r.excess).toBe(0);
    expect(r.usedRoll).toBe(true);
  });

  it('essentials overspend is reported separately and does not touch the Roll', () => {
    const r = attributeCycle({
      ...plan,
      ...roll,
      essentialsActual: rupees(26_000),
      lifestyleActual: rupees(5_000),
    });
    expect(r.essentialsOverspend).toBe(rupees(2_500));
    expect(r.rollDrawdown).toBe(0);
    expect(r.rollClosing).toBe(rupees(3_500));
  });

  it('spend beyond the Roll balance is excess; the Roll stops at zero', () => {
    const r = attributeCycle({
      ...plan,
      ...roll,
      essentialsActual: rupees(23_500),
      lifestyleActual: rupees(10_000),
    });
    expect(r.rollDrawdown).toBe(rupees(3_500));
    expect(r.excess).toBe(rupees(1_500));
    expect(r.rollClosing).toBe(0);
  });

  it('properties: Roll ≥ 0; drawdown + excess = lifestyle overspend; essentials never draw', () => {
    fc.assert(
      fc.property(
        amount(),
        amount(),
        amount(),
        amount(),
        amount(),
        amount(),
        (ep, ea, lp, la, ro, rc) => {
          const r = attributeCycle({
            essentialsPlanned: ep,
            essentialsActual: ea,
            lifestylePlanned: lp,
            lifestyleActual: la,
            rollOpening: ro,
            rollContribution: rc,
          });
          expect(r.rollClosing).toBeGreaterThanOrEqual(0);
          expect(r.rollDrawdown + r.excess).toBe(r.lifestyleOverspend);
          expect(r.rollDrawdown).toBeLessThanOrEqual(ro + rc);
          expect(r.essentialsOverspend).toBe(Math.max(0, ea - ep));
          // The result has no emergency or investment fields: D5 never touches them.
          expect(Object.keys(r).some((k) => /emergency|invest/i.test(k))).toBe(false);
        },
      ),
    );
  });
});
