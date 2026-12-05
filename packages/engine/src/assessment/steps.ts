/**
 * Top-3 next steps (PR-BRD §07). Gaps ranked: cash-flow deficit, excessive essentials, missing health,
 * missing applicable term, emergency shortfall, investment shortfall, lifestyle excess, exhausted Roll,
 * then wealth building. Amounts and reasons only; never a named security, fund, insurer or policy.
 */
import { paise, percentOf, roundDivHalfUp, type Paise } from '../money';
import type { AssessmentConfig } from './config';
import type { Facts } from './facts';

export type StepKey =
  | 'deficit'
  | 'essentials'
  | 'health'
  | 'term'
  | 'emergency'
  | 'investments'
  | 'lifestyle'
  | 'roll'
  | 'grow';

export interface Step {
  key: StepKey;
  /** True when the step is "confirm your …" because the answer was unknown. */
  confirm: boolean;
  /** The gap or monthly amount the step is about; null when there is no amount. */
  amount: Paise | null;
  /** deficit: how far fixed costs alone exceed salary, when they do. */
  fixedCostsGap?: Paise;
  /** health: whose cover is missing. */
  missing?: 'self' | 'family' | 'both';
  /** emergency: the 6-month target, the monthly set-aside, months of salary covered ×10. */
  target?: Paise;
  monthly?: Paise;
  monthsCoveredTenths?: number;
  /** investments: plan capacity and current monthly investing. */
  capacity?: Paise;
  current?: Paise;
  /** lifestyle: the monthly lifestyle budget. */
  budget?: Paise;
  /** grow: whether the emergency fund is already complete. */
  emergencyComplete?: boolean;
}

export const MAX_STEPS = 3;

export function nextSteps(f: Facts, cfg: AssessmentConfig): Step[] {
  const { S, s, M, spend, E, I, plan } = f;
  const steps: Step[] = [];
  const step = (key: StepKey, amount: Paise | null, extra: Partial<Step> = {}) =>
    steps.push({ key, confirm: false, amount, ...extra });
  const confirm = (key: StepKey) => steps.push({ key, confirm: true, amount: null });
  const over = f.lifestyle === null ? 0 : Math.max(0, f.lifestyle - plan.lifestyle);

  if (S !== null && spend > S) {
    step('deficit', paise(spend - S), M > S ? { fixedCostsGap: paise(M - S) } : {});
  }
  if (f.refEssentials !== null && S !== null && M > f.refEssentials && M <= S) {
    step('essentials', paise(M - f.refEssentials));
  }
  if (f.self === 'no' || f.fam === 'no') {
    step('health', null, {
      missing: f.self !== 'no' ? 'family' : f.fam === 'no' ? 'both' : 'self',
    });
  } else if (f.self === 'unknown' || f.fam === 'unknown') confirm('health');
  if (f.term === 'no') step('term', null);
  else if (f.term === 'unknown') confirm('term');
  if (s && E === null) confirm('emergency');
  else if (s && E! < plan.emergencyTarget) {
    step('emergency', paise(plan.emergencyTarget - E!), {
      target: plan.emergencyTarget,
      monthly: plan.emergency,
      monthsCoveredTenths: roundDivHalfUp(E! * 10, s),
    });
  }
  if (s && I === null) confirm('investments');
  else if (s && I! < plan.investment) {
    step('investments', paise(plan.investment - I!), { capacity: plan.investment, current: I! });
  }
  if (s && over && spend <= s) step('lifestyle', paise(over), { budget: plan.lifestyle });
  if (s && f.Ro === 0 && !plan.roll && spend <= s) {
    step('roll', percentOf(s, cfg.rules.rollRateBeforeEmergencyCompleteBps));
  }
  if (s && !steps.length) step('grow', null, { emergencyComplete: plan.emergencyComplete });
  return steps.slice(0, MAX_STEPS);
}
