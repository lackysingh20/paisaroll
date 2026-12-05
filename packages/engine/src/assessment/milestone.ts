/** Next milestone and ETA (PR-ID §4: "the next achievable milestone"). */
import { paise, type Paise } from '../money';
import type { AssessmentConfig, IdentityKey } from './config';
import { IDENTITY_KEYS, levelOf } from './config';
import type { Facts } from './facts';
import type { Cap, CapKey } from './identity';
import type { StepKey } from './steps';

export interface MilestoneAction {
  cap: CapKey;
  /** "Confirm your …": the cap applies only because an answer is unknown. */
  confirm: boolean;
  /** Gap to close (basic_living, overspend) or the emergency fund to reach (ef1/ef3/ef6). */
  amount: Paise | null;
  /** ef caps: the plan's monthly emergency set-aside. */
  monthly: Paise | null;
  /** ef caps: whole months to reach `amount` at `monthly`, rounded up; null if not reachable. */
  etaMonths: number | null;
}

export interface NextMilestone {
  /** The next identity; null at The High Roller. */
  next: IdentityKey | null;
  /**
   * clear_caps: `actions` hold the identity back. improve: the score decides, so the top step is the
   * way forward. stay: already The High Roller.
   */
  kind: 'clear_caps' | 'improve' | 'stay';
  actions: MilestoneAction[];
  /** improve: the first step's key, if any. */
  step: StepKey | null;
  /** stay: keep investing this much a month (null if nothing to invest). */
  keepInvesting: Paise | null;
}

const EF_MONTHS = { ef1: 'ef1', ef3: 'ef3', ef6: 'ef6' } as const;

function action(c: Cap, f: Facts, cfg: AssessmentConfig): MilestoneAction {
  const a: MilestoneAction = {
    cap: c.cap,
    confirm: c.confirm,
    amount: null,
    monthly: null,
    etaMonths: null,
  };
  if (c.confirm) return a;
  if (c.cap === 'basic_living') return { ...a, amount: paise(f.basic - f.s) };
  if (c.cap === 'overspend') return { ...a, amount: paise(f.spend - f.s) };
  if (c.cap in EF_MONTHS) {
    const months = cfg.caps.emergencyMonths[c.cap as keyof typeof EF_MONTHS];
    const target = paise(months * f.s);
    const monthly = f.plan.emergency;
    return {
      ...a,
      amount: target,
      monthly,
      etaMonths: monthly ? Math.ceil((target - f.E!) / monthly) : null,
    };
  }
  return a;
}

export function nextMilestone(
  identity: IdentityKey,
  binding: Cap[],
  firstStep: StepKey | null,
  f: Facts,
  cfg: AssessmentConfig,
): NextMilestone {
  const level = levelOf(identity);
  const next = level < IDENTITY_KEYS.length ? IDENTITY_KEYS[level]! : null;
  const base = { next, actions: [], step: null, keepInvesting: null };
  if (!next) {
    // The High Roller always has known investments: an unknown one caps at The Money Master.
    const g = Math.max(f.I!, f.plan.investment);
    return { ...base, kind: 'stay', keepInvesting: g ? paise(g) : null };
  }
  if (binding.length)
    return { ...base, kind: 'clear_caps', actions: binding.map((c) => action(c, f, cfg)) };
  return { ...base, kind: 'improve', step: firstStep };
}
