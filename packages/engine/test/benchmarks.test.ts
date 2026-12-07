import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import {
  BENCHMARKS_V1,
  ageBand,
  benchmarkReference,
  classifySalary,
  resolveCity,
  salaryAnchors,
} from '../src/benchmarks';
import { rupees, type Paise } from '../src/money';

// The workbook lives in the private paisaroll-business repo (owner decision, 2026-12-07). Point
// PAISAROLL_BUSINESS_REPO at a checkout of it; by default a sibling folder is tried. Without it,
// the workbook check is reported as skipped; the JSON's recorded sha256 still pins the version.
const BUSINESS_REPO =
  process.env['PAISAROLL_BUSINESS_REPO'] ??
  fileURLToPath(new URL('../../../../paisaroll-business', import.meta.url));
const WORKBOOK = join(BUSINESS_REPO, 'docs/business/source/PaisaRoll_V1_Master_and_Tests.xlsx');
const HAS_WORKBOOK = existsSync(WORKBOOK);

describe('benchmark data v1 (exported from the workbook)', () => {
  const d = BENCHMARKS_V1;

  it('records its benchmark version', () => {
    expect(d.version).toBe('v1');
  });

  it.skipIf(!HAS_WORKBOOK)(
    'records the workbook it came from, and that workbook is unchanged (needs the private business repo)',
    () => {
      const sha = createHash('sha256').update(readFileSync(WORKBOOK)).digest('hex');
      expect(d.sourceSha256).toBe(sha);
    },
  );

  it('has the agreed rules (PR-XLSX Rules)', () => {
    expect(d.rules).toEqual({
      emergencyTargetMultiple: 6,
      emergencyRateBps: 1_500,
      lifestyleRateBps: 1_000,
      rollRateBeforeEmergencyCompleteBps: 500,
      rollRateAfterEmergencyCompleteBps: 1_000,
      rollCapMultiple: 1,
      salaryRoundingInr: 1_000,
    });
  });

  it('has 15 cities, 9 age bands × 3 brackets and 405 salary anchors', () => {
    expect(d.cities).toHaveLength(15);
    expect(d.ageBands).toHaveLength(9);
    expect(d.salaryMaster).toHaveLength(405);
  });

  // PR-BRD §02: ROUND(Mumbai × factor / 1000, 0) × 1000. Owner decision 2026-12-05: exact formula wins.
  it('every anchor equals ROUND(Mumbai × factor / 1000) × 1000, computed exactly', () => {
    for (const row of d.salaryMaster) {
      const city = d.cities.find((c) => c.name === row.city)!;
      const band = d.ageBands.find((b) => b.ageMin === row.ageMin)!;
      const mumbai = band.anchors[row.bracket].salaryInr;
      const exact = Math.round((mumbai * city.factorBps) / 10_000 / 1_000) * 1_000;
      expect(row.mumbaiInr).toBe(mumbai);
      expect(row.benchmarkInr, `${row.city} ${row.ageMin} ${row.bracket}`).toBe(exact);
    }
  });

  it('keeps the 20 float-rounded workbook values for the record', () => {
    const differing = d.salaryMaster.filter((r) => r.workbookCachedInr !== undefined);
    expect(differing).toHaveLength(20);
    for (const r of differing) expect(r.benchmarkInr - r.workbookCachedInr!).toBe(1_000);
  });
});

describe('resolveCity', () => {
  it('matches case-insensitively, trims and knows the site aliases', () => {
    expect(resolveCity('Mumbai')).toBe('Mumbai');
    expect(resolveCity('  pune ')).toBe('Pune');
    expect(resolveCity('Bangalore')).toBe('Bengaluru');
    expect(resolveCity('bombay')).toBe('Mumbai');
    expect(resolveCity('New Delhi')).toBe('Delhi');
  });

  it('returns null for cities outside the workbook', () => {
    expect(resolveCity('Goa')).toBeNull();
    expect(resolveCity('')).toBeNull();
  });
});

describe('ageBand', () => {
  it('uses whole years and the workbook bands 18–60', () => {
    expect(ageBand(18)?.ageMin).toBe(18);
    expect(ageBand(21.9)?.ageMin).toBe(18);
    expect(ageBand(25)?.ageMin).toBe(25);
    expect(ageBand(60)?.ageMin).toBe(51);
  });

  it('returns null outside 18–60 (unsupported reference, PR-BRD §02)', () => {
    expect(ageBand(17)).toBeNull();
    expect(ageBand(61)).toBeNull();
    expect(ageBand(Number.NaN)).toBeNull();
  });
});

describe('salaryAnchors and classifySalary (PR-BRD §02)', () => {
  it('Mumbai, age 25: 45k / 60k / 80k', () => {
    expect(salaryAnchors(25, 'Mumbai')).toEqual([rupees(45_000), rupees(60_000), rupees(80_000)]);
  });

  it('Kolkata, age 26: 32k / 42k / 56k (exact rounding)', () => {
    expect(salaryAnchors(26, 'Kolkata')).toEqual([rupees(32_000), rupees(42_000), rupees(56_000)]);
  });

  it('returns null for an unsupported age or city', () => {
    expect(salaryAnchors(17, 'Mumbai')).toBeNull();
    expect(salaryAnchors(25, 'Goa')).toBeNull();
  });

  it.each([
    [44_999.99, 'below_affordable'],
    [45_000, 'affordable'],
    [59_999.99, 'affordable'],
    [60_000, 'comfortable'],
    [79_999, 'comfortable'],
    [80_000, 'premium'],
    [5_00_000, 'premium'],
  ] as const)('₹%d → %s', (salary, band) => {
    const anchors = salaryAnchors(25, 'Mumbai')!;
    expect(classifySalary(rupees(salary), anchors)).toBe(band);
  });
});

describe('benchmarkReference: reference essentials (PR-BRD §02)', () => {
  const ref = (age: number, city: string, salary: number | null) =>
    benchmarkReference({ age, city, salary: salary === null ? null : rupees(salary) });

  it('master plan §11 example: Mumbai, 25, ₹50,000 → ₹29,900, affordable', () => {
    expect(ref(25, 'Mumbai', 50_000)).toEqual({
      band: 'affordable',
      anchors: [rupees(45_000), rupees(60_000), rupees(80_000)],
      essentials: rupees(29_900),
      extrapolated: false,
      flags: [],
    });
  });

  it('equals the profile share at each anchor', () => {
    expect(ref(25, 'Mumbai', 45_000).essentials).toBe(rupees(28_350)); // 63%
    expect(ref(25, 'Mumbai', 60_000).essentials).toBe(rupees(33_000)); // 55%
    expect(ref(25, 'Mumbai', 80_000).essentials).toBe(rupees(37_600)); // 47%
  });

  it('uses the nearest anchor outside the range and flags extrapolation', () => {
    const lo = ref(25, 'Mumbai', 30_000);
    expect(lo.essentials).toBe(rupees(28_350));
    expect(lo.extrapolated).toBe(true);
    expect(lo.flags).toEqual(['reference_extrapolated']);
    const hi = ref(25, 'Mumbai', 1_00_000);
    expect(hi.essentials).toBe(rupees(37_600));
    expect(hi.extrapolated).toBe(true);
  });

  it('other cities get a salary band but no expense reference (no copied Mumbai ratios)', () => {
    expect(ref(26, 'Kolkata', 40_000)).toEqual({
      band: 'affordable',
      anchors: [rupees(32_000), rupees(42_000), rupees(56_000)],
      essentials: null,
      extrapolated: false,
      flags: ['expense_benchmark_unavailable'],
    });
  });

  it.each([
    [17, 'Mumbai', 50_000, ['age_unsupported']],
    [61, 'Mumbai', 50_000, ['age_unsupported']],
    [25, 'Goa', 50_000, ['city_unsupported']],
    [25, 'Mumbai', null, ['salary_unknown']],
    [25, 'Mumbai', 0, ['insufficient_income']],
    [70, 'Goa', 0, ['age_unsupported', 'city_unsupported', 'insufficient_income']],
  ] as const)('age %d, %s, ₹%s → %j, no invented benchmark', (age, city, salary, flags) => {
    const r = ref(age, city, salary);
    expect(r.flags).toEqual(flags);
    expect(r.band).toBeNull();
    expect(r.anchors).toBeNull();
    expect(r.essentials).toBeNull();
  });

  // PR-BRD §08: "Income band boundary: no discontinuity in interpolated reference expense amounts".
  it('has no jump anywhere: a ₹1 salary step moves the reference by at most ₹1', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 18, max: 60 }),
        fc.integer({ min: 0, max: 4_00_000_00 }),
        (age, s) => {
          const a = benchmarkReference({ age, city: 'Mumbai', salary: (s + 1) as Paise });
          const b = benchmarkReference({ age, city: 'Mumbai', salary: (s + 101) as Paise });
          expect(Math.abs(b.essentials! - a.essentials!)).toBeLessThanOrEqual(101);
        },
      ),
    );
  });
});
