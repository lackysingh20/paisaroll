/**
 * Identity eligibility caps (PR-ID §3, PR-BRD §06). The most restrictive cap wins; income alone never
 * decides identity; classification uses the unrounded score. Unknown or unverified information is
 * never confirmed protection.
 */
import type { AssessmentConfig, IdentityKey } from './config';
import { identityAt, levelOf } from './config';
import type { Facts } from './facts';

export type CapKey =
  | 'no_income'
  | 'basic_living'
  | 'overspend'
  | 'self_health'
  | 'ef1'
  | 'term'
  | 'ef3'
  | 'ef6'
  | 'family_health'
  | 'unconfirmed';

export interface Cap {
  cap: CapKey;
  /** Highest identity allowed while this cap applies. */
  max: IdentityKey;
  /** The cap applies only because an answer is unknown ("confirm your …"). */
  confirm: boolean;
}

export interface IdentityOutcome {
  identity: IdentityKey;
  caps: Cap[];
  /** The caps that set the final identity (empty when the score, not a cap, decides). */
  binding: Cap[];
}

export function applyCaps(base: IdentityKey, f: Facts, cfg: AssessmentConfig): IdentityOutcome {
  const caps: Cap[] = [];
  const add = (max: IdentityKey, cap: CapKey, confirm = false) => caps.push({ cap, max, confirm });
  const { s, E } = f;
  const m = cfg.caps.emergencyMonths;
  const efBelow = (months: number) => s > 0 && (E === null || E < months * s);

  if (!s) add('rookie', 'no_income', f.S === null);
  else if (f.basic > s) add('rookie', 'basic_living');
  if (s && f.spend > s) add('grinder', 'overspend');
  if (f.self !== 'yes') add('grinder', 'self_health', f.self === 'unknown');
  if (efBelow(m.ef1)) add('grinder', 'ef1', E === null);
  if (f.term !== 'yes' && f.term !== 'na') add('strategist', 'term', f.term === 'unknown');
  if (efBelow(m.ef3)) add('strategist', 'ef3', E === null);
  if (efBelow(m.ef6)) add('money_master', 'ef6', E === null);
  if (f.fam !== 'yes' && f.fam !== 'na') add('money_master', 'family_health', f.fam === 'unknown');
  // Unknown critical inputs prevent a confirmed High Roller (PR-BRD §06).
  if (f.I === null || f.expensesIncomplete) add('money_master', 'unconfirmed', true);

  const level = Math.min(levelOf(base), ...caps.map((c) => levelOf(c.max)));
  const identity = identityAt(level);
  return { identity, caps, binding: caps.filter((c) => c.max === identity) };
}
