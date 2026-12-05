/**
 * Hidden financial health score (PR-BRD §06). Internal only: the API never returns it.
 * The arithmetic mirrors paisaroll.com's engine operation for operation (same order of summation),
 * so the unrounded score is identical and classification at a band edge cannot drift.
 */
import type { AssessmentConfig, IdentityKey } from './config';
import { identityAt } from './config';
import type { Facts } from './facts';

export type ComponentKey =
  'cashflow' | 'health' | 'term' | 'emergency' | 'investments' | 'lifestyle';
/** ok · unknown (provisional: keeps its weight at 0 points) · not_applicable · unassessable · deficit. */
export type ComponentStatus = 'ok' | 'unknown' | 'not_applicable' | 'unassessable' | 'deficit';

export interface ScoreComponent {
  points: number;
  weight: number;
  status: ComponentStatus;
}

export interface Score {
  /** 0–100, unrounded. */
  score: number;
  base: IdentityKey;
  components: Record<ComponentKey, ScoreComponent>;
}

export function computeScore(f: Facts, cfg: AssessmentConfig): Score {
  const c = cfg.score;
  const components = {} as Record<ComponentKey, ScoreComponent>;
  let earned = 0;
  let weight = 0;
  const put = (k: ComponentKey, points: number, w: number, status: ComponentStatus) => {
    components[k] = { points, weight: w, status };
    earned += points;
    weight += w;
  };

  // Cash flow / essentials: 0 if deficit; unassessable without salary or an expense benchmark.
  if (!f.s) put('cashflow', 0, 0, 'unassessable');
  else if (f.M > f.s) put('cashflow', 0, c.cashflowWeight, 'deficit');
  else if (f.refEssentials === null) put('cashflow', 0, 0, 'unassessable');
  // An unknown mandatory amount: provisional, 0 points, weight kept (unknown is never zero).
  else if (f.mandatoryIncomplete) put('cashflow', 0, c.cashflowWeight, 'unknown');
  else {
    const band = c.cashflowBands.find((b) => f.M * 10_000 <= f.refEssentials! * b.maxRatioBps);
    put('cashflow', band ? band.points : c.cashflowAbovePoints, c.cashflowWeight, 'ok');
  }

  // Health: 10 self + 10 applicable family. A self-reported Yes counts as covered (PROPOSED, Q1).
  put(
    'health',
    (f.self === 'yes' ? c.healthSelfWeight : 0) + (f.fam === 'yes' ? c.healthFamilyWeight : 0),
    f.fam === 'na' ? c.healthSelfWeight : c.healthSelfWeight + c.healthFamilyWeight,
    f.self === 'unknown' || f.fam === 'unknown' ? 'unknown' : 'ok',
  );

  // Term: 10 if applicable and in place; N/A drops the weight.
  put(
    'term',
    f.term === 'yes' ? c.termWeight : 0,
    f.term === 'na' ? 0 : c.termWeight,
    f.term === 'na' ? 'not_applicable' : f.term === 'unknown' ? 'unknown' : 'ok',
  );

  // Emergency: 25 × min(1, balance / target).
  if (f.s) {
    put(
      'emergency',
      c.emergencyWeight * Math.min(1, (f.E ?? 0) / f.plan.emergencyTarget),
      c.emergencyWeight,
      f.E === null ? 'unknown' : 'ok',
    );
  } else put('emergency', 0, 0, 'unassessable');

  // Investments: 15 × min(1, actual / plan capacity). Only salary-funded investing counts
  // (never reward borrowing-funded investing). Zero capacity: unassessable.
  if (f.s && f.plan.investment > 0) {
    const funded = Math.min(f.I ?? 0, Math.max(0, f.s - f.spend));
    put(
      'investments',
      c.investmentsWeight * Math.min(1, funded / f.plan.investment),
      c.investmentsWeight,
      f.I === null ? 'unknown' : 'ok',
    );
  } else put('investments', 0, 0, 'unassessable');

  // Lifestyle / Roll: 5 within budget; 3 affordable through the Roll; 1 excess; 0 when spend
  // exceeds salary (debt or emergency money used for discretionary spend).
  const L = c.lifestyle;
  if (!f.s) put('lifestyle', 0, 0, 'unassessable');
  else if (f.lifestyle === null) put('lifestyle', 0, L.weight, 'unknown');
  else {
    const over = Math.max(0, f.lifestyle - f.plan.lifestyle);
    const points = !over
      ? L.withinBudget
      : f.spend > f.s
        ? L.deficit
        : over <= (f.Ro ?? 0) + f.plan.roll
          ? L.viaRoll
          : L.excess;
    put('lifestyle', points, L.weight, 'ok');
  }

  const score = weight ? (100 * earned) / weight : 0;
  return { score, base: identityForScore(score, cfg), components };
}

/** PR-ID §3 bands on the unrounded score: 0–20, >20–40, >40–60, >60–80, >80–100. */
export function identityForScore(score: number, cfg: AssessmentConfig): IdentityKey {
  let level = 1;
  for (const floor of cfg.score.identityFloors) if (score > floor) level += 1;
  return identityAt(level);
}
