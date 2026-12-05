/**
 * Salary and expense references (PR-BRD §02), from the workbook export in data/benchmarks/v1.
 * Pure lookups: callers pass the data set, defaulting to v1.
 */
import rulesJson from '../../../data/benchmarks/v1/rules.json';
import citiesJson from '../../../data/benchmarks/v1/city-factors.json';
import profilesJson from '../../../data/benchmarks/v1/mumbai-profiles.json';
import masterJson from '../../../data/benchmarks/v1/city-salary-master.json';
import { fractionToBps, paise, roundDivHalfUp, type Bps, type Paise } from './money';

export const BRACKETS = ['Affordable', 'Comfortable', 'Premium'] as const;
export type Bracket = (typeof BRACKETS)[number];

/** Salary band against the city anchors (PR-BRD §02 classification table). */
export type SalaryBand = 'below_affordable' | 'affordable' | 'comfortable' | 'premium';

export interface Rules {
  emergencyTargetMultiple: number;
  emergencyRateBps: Bps;
  lifestyleRateBps: Bps;
  rollRateBeforeEmergencyCompleteBps: Bps;
  rollRateAfterEmergencyCompleteBps: Bps;
  rollCapMultiple: number;
  salaryRoundingInr: number;
}

/** Mumbai reference shares at one anchor (PR-XLSX "Mumbai profiles"). */
export interface ProfileAnchor {
  salaryInr: number;
  sharesBps: {
    homeBills: Bps;
    dailyNeeds: Bps;
    family: Bps;
    emis: Bps;
    health: Bps;
    term: Bps;
  };
}

export interface AgeBand {
  ageMin: number;
  ageMax: number;
  anchors: Record<Bracket, ProfileAnchor>;
}

export interface SalaryMasterRow {
  city: string;
  ageMin: number;
  ageMax: number;
  bracket: Bracket;
  mumbaiInr: number;
  benchmarkInr: number;
  /** Present on the 20 rows where the workbook's float-rounded cached value differs. */
  workbookCachedInr?: number;
}

export interface BenchmarkData {
  version: string;
  sourceSha256: string;
  rules: Rules;
  cities: { name: string; factorBps: Bps }[];
  ageBands: AgeBand[];
  salaryMaster: SalaryMasterRow[];
}

function bracket(b: string): Bracket {
  if (!(BRACKETS as readonly string[]).includes(b)) throw new Error(`unknown bracket ${b}`);
  return b as Bracket;
}

function load(): BenchmarkData {
  const r = rulesJson.rules;
  const bands = new Map<number, AgeBand>();
  for (const p of profilesJson.profiles) {
    const s = p.shares;
    const band = bands.get(p.age_min) ?? {
      ageMin: p.age_min,
      ageMax: p.age_max,
      anchors: {} as AgeBand['anchors'],
    };
    band.anchors[bracket(p.bracket)] = {
      salaryInr: p.salary_inr,
      sharesBps: {
        homeBills: fractionToBps(s.home_bills),
        dailyNeeds: fractionToBps(s.daily_needs),
        family: fractionToBps(s.family),
        emis: fractionToBps(s.emis),
        health: fractionToBps(s.health),
        term: fractionToBps(s.term),
      },
    };
    bands.set(p.age_min, band);
  }
  return {
    version: rulesJson.benchmark_version,
    sourceSha256: rulesJson.source.sha256,
    rules: {
      emergencyTargetMultiple: r.emergency_target_multiple.value,
      emergencyRateBps: fractionToBps(r.emergency_rate.value),
      lifestyleRateBps: fractionToBps(r.lifestyle_rate.value),
      rollRateBeforeEmergencyCompleteBps: fractionToBps(
        r.roll_rate_before_emergency_complete.value,
      ),
      rollRateAfterEmergencyCompleteBps: fractionToBps(r.roll_rate_after_emergency_complete.value),
      rollCapMultiple: r.roll_cap_multiple.value,
      salaryRoundingInr: r.salary_rounding_inr.value,
    },
    cities: citiesJson.cities.map((c) => ({
      name: c.city,
      factorBps: fractionToBps(c.salary_factor),
    })),
    ageBands: [...bands.values()].sort((a, b) => a.ageMin - b.ageMin),
    salaryMaster: masterJson.rows.map((m) => ({
      city: m.city,
      ageMin: m.age_min,
      ageMax: m.age_max,
      bracket: bracket(m.bracket),
      mumbaiInr: m.mumbai_inr,
      benchmarkInr: m.city_benchmark_inr,
      ...('workbook_cached_inr' in m ? { workbookCachedInr: m.workbook_cached_inr } : {}),
    })),
  };
}

export const BENCHMARKS_V1: BenchmarkData = load();

/** Spellings the live site accepts (paisaroll.com identity-engine.js ALIAS). */
const CITY_ALIASES: Record<string, string> = {
  bangalore: 'Bengaluru',
  bombay: 'Mumbai',
  'new delhi': 'Delhi',
};

/** The workbook's city name, or null if the city has no salary reference. */
export function resolveCity(name: string, data: BenchmarkData = BENCHMARKS_V1): string | null {
  const k = name.trim().toLowerCase();
  const alias = CITY_ALIASES[k];
  if (alias) return alias;
  return data.cities.find((c) => c.name.toLowerCase() === k)?.name ?? null;
}

/** The workbook age band for a whole-year age, or null outside 18–60. */
export function ageBand(age: number, data: BenchmarkData = BENCHMARKS_V1): AgeBand | null {
  const a = Math.floor(age);
  return data.ageBands.find((b) => a >= b.ageMin && a <= b.ageMax) ?? null;
}

/** The three city salary anchors [Affordable, Comfortable, Premium], or null when unsupported. */
export function salaryAnchors(
  age: number,
  city: string,
  data: BenchmarkData = BENCHMARKS_V1,
): [Paise, Paise, Paise] | null {
  const band = ageBand(age, data);
  const name = resolveCity(city, data);
  if (!band || !name) return null;
  const pick = (b: Bracket) =>
    paise(
      data.salaryMaster.find((r) => r.city === name && r.ageMin === band.ageMin && r.bracket === b)!
        .benchmarkInr * 100,
    );
  return [pick('Affordable'), pick('Comfortable'), pick('Premium')];
}

/** PR-BRD §02: below the first anchor, then at-or-above each anchor. */
export function classifySalary(salary: Paise, anchors: readonly [Paise, Paise, Paise]): SalaryBand {
  if (salary < anchors[0]) return 'below_affordable';
  if (salary < anchors[1]) return 'affordable';
  if (salary < anchors[2]) return 'comfortable';
  return 'premium';
}

/** Reference essentials at an anchor: salary × (home + daily + family + EMIs + health + term). */
function anchorEssentials(a: ProfileAnchor): Paise {
  const s = a.sharesBps;
  const bps = s.homeBills + s.dailyNeeds + s.family + s.emis + s.health + s.term;
  return paise(roundDivHalfUp(a.salaryInr * 100 * bps, 10_000));
}

/**
 * Mumbai reference essentials for a salary (PR-BRD §02): linear between adjacent anchors; outside
 * the anchor range the nearest anchor, flagged as extrapolated (a proposed boundary rule).
 */
function referenceEssentials(
  band: AgeBand,
  salary: Paise,
): { essentials: Paise; extrapolated: boolean } {
  const pts = BRACKETS.map((b) => ({
    s: band.anchors[b].salaryInr * 100,
    e: anchorEssentials(band.anchors[b]),
  }));
  const first = pts[0]!;
  const last = pts[pts.length - 1]!;
  if (salary <= first.s) return { essentials: first.e, extrapolated: salary < first.s };
  if (salary >= last.s) return { essentials: last.e, extrapolated: salary > last.s };
  const i = pts.findIndex((p) => salary < p.s);
  const a = pts[i - 1]!;
  const b = pts[i]!;
  return {
    essentials: paise(a.e + roundDivHalfUp((b.e - a.e) * (salary - a.s), b.s - a.s)),
    extrapolated: false,
  };
}

export type ReferenceFlag =
  | 'age_unsupported'
  | 'city_unsupported'
  | 'salary_unknown'
  | 'insufficient_income'
  | 'expense_benchmark_unavailable'
  | 'reference_extrapolated';

export interface BenchmarkReference {
  band: SalaryBand | null;
  anchors: [Paise, Paise, Paise] | null;
  /** Mumbai reference essentials; null when unavailable (other cities, unsupported inputs). */
  essentials: Paise | null;
  extrapolated: boolean;
  flags: ReferenceFlag[];
}

/**
 * Salary band and reference essentials for a profile (PR-BRD §02). Unsupported age or city, and
 * unknown or zero salary, are flagged instead of assigned an invented benchmark. Mumbai ratios are
 * never applied to other cities.
 */
export function benchmarkReference(
  input: { age: number; city: string; salary: Paise | null },
  data: BenchmarkData = BENCHMARKS_V1,
): BenchmarkReference {
  const flags: ReferenceFlag[] = [];
  const band = ageBand(input.age, data);
  const city = resolveCity(input.city, data);
  const S = input.salary;
  if (!band) flags.push('age_unsupported');
  if (!city) flags.push('city_unsupported');
  if (S === null) flags.push('salary_unknown');
  else if (S <= 0) flags.push('insufficient_income');
  const none: BenchmarkReference = {
    band: null,
    anchors: null,
    essentials: null,
    extrapolated: false,
    flags,
  };
  if (!band || !city || S === null || S <= 0) return none;
  const anchors = salaryAnchors(input.age, city, data)!;
  const out: BenchmarkReference = { ...none, band: classifySalary(S, anchors), anchors };
  if (city !== 'Mumbai') {
    flags.push('expense_benchmark_unavailable');
    return out;
  }
  const ref = referenceEssentials(band, S);
  if (ref.extrapolated) flags.push('reference_extrapolated');
  return { ...out, essentials: ref.essentials, extrapolated: ref.extrapolated };
}
