import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { BENCHMARKS_V1, benchmarkReference, type SalaryBand } from '../../src/benchmarks';
import { rupees, toRupeesRounded } from '../../src/money';
import { site } from './site';

const BAND: Record<SalaryBand, string> = {
  below_affordable: 'Below Affordable',
  affordable: 'Affordable',
  comfortable: 'Comfortable',
  premium: 'Premium',
};

const cities = [...BENCHMARKS_V1.cities.map((c) => c.name), 'Bangalore', 'Goa', ''];

describe('parity with paisaroll.com: salary references (PR-BRD §02)', () => {
  it('matches the site on band, anchors, reference essentials and flags', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 15, max: 65 }),
        fc.constantFrom(...cities),
        fc.oneof(fc.constant(null), fc.constant(0), fc.integer({ min: 1, max: 6_00_000 })),
        (age, city, salary) => {
          const ours = benchmarkReference({
            age,
            city,
            salary: salary === null ? null : rupees(salary),
          });
          const theirs = site.reference(age, city, salary);
          expect(ours.band ? BAND[ours.band] : null).toBe(theirs.band);
          expect(ours.anchors?.map(toRupeesRounded) ?? null).toEqual(theirs.anchors);
          expect(ours.essentials === null ? null : toRupeesRounded(ours.essentials)).toBe(
            theirs.essentials,
          );
          expect(ours.extrapolated).toBe(theirs.extrapolated);
          expect(ours.flags).toEqual(theirs.flags);
        },
      ),
      { numRuns: 5_000 },
    );
  });
});
