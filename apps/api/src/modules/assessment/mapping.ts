import type {
  Assessment as AssessmentSchema,
  PlanLines as PlanLinesSchema,
} from '@paisaroll/contracts';
import type { AssessmentResult, PublicPlan } from '@paisaroll/engine';
import type { z } from 'zod';

export type AssessmentBody = z.infer<typeof AssessmentSchema>;
export type PlanLinesBody = z.infer<typeof PlanLinesSchema>;

/** The engine's public plan → the contract's PlanLines. Roll closing/excess live on the monthly plan. */
export function toPlanLines(p: PublicPlan): PlanLinesBody {
  return {
    essentialsPaise: p.essentials,
    emergencyPaise: p.emergency,
    lifestylePaise: p.lifestyle,
    rollPaise: p.roll,
    investmentPaise: p.investment,
    deficitPaise: p.deficit,
    emergencyTargetPaise: p.emergencyTarget,
    rollCapPaise: p.rollCap,
    emergencyComplete: p.emergencyComplete,
    extraIncomePaise: p.extraIncome,
  };
}

const opt = <K extends string, V>(key: K, v: V | undefined) =>
  (v === undefined ? {} : { [key]: v }) as Partial<Record<K, V>>;

/**
 * The stored public result → the contract's Assessment. Only fields the contract names are copied,
 * so nothing from the internal part can leak (product rule 1).
 */
export function toAssessmentBody(row: {
  id: string;
  result: AssessmentResult;
  previousIdentity: AssessmentBody['identity'] | null;
  trigger: AssessmentBody['trigger'];
  engineVersion: string;
  benchmarkVersion: string;
  createdAt: Date;
}): AssessmentBody {
  const r = row.result;
  return {
    id: row.id,
    identity: r.identity,
    previousIdentity: row.previousIdentity,
    provisional: r.provisional,
    reasons: r.reasons.map(({ cap, confirm }) => ({ cap, confirm })),
    plan: toPlanLines(r.plan),
    next: {
      next: r.next.next,
      kind: r.next.kind,
      actions: r.next.actions.map((a) => ({
        cap: a.cap,
        confirm: a.confirm,
        amountPaise: a.amount,
        monthlyPaise: a.monthly,
        etaMonths: a.etaMonths,
      })),
      step: r.next.step,
      keepInvestingPaise: r.next.keepInvesting,
    },
    steps: r.steps.map((s) => ({
      key: s.key,
      confirm: s.confirm,
      amountPaise: s.amount,
      ...opt('fixedCostsGapPaise', s.fixedCostsGap),
      ...opt('missing', s.missing),
      ...opt('targetPaise', s.target),
      ...opt('monthlyPaise', s.monthly),
      ...opt('monthsCoveredTenths', s.monthsCoveredTenths),
      ...opt('capacityPaise', s.capacity),
      ...opt('currentPaise', s.current),
      ...opt('budgetPaise', s.budget),
      ...opt('emergencyComplete', s.emergencyComplete),
    })),
    bridge: { stage: r.bridge.stage, obstacle: r.bridge.obstacle },
    flags: [...r.flags],
    trigger: row.trigger,
    engineVersion: row.engineVersion,
    benchmarkVersion: row.benchmarkVersion,
    assessedAt: row.createdAt.toISOString(),
  };
}
