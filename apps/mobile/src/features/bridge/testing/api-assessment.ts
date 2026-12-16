/**
 * Test-only: what `GET /assessment` sends for an engine result. Mirrors apps/api
 * `modules/assessment/mapping.ts` (`toAssessmentBody`) field for field; keep the two in step.
 */
import { assess, type AssessmentResult } from '@paisaroll/engine';

import type { ApiAssessment } from '../assessment';
import { toEngineAnswers, type QuizDraftAnswers } from '@/features/quiz/model/answers';

const opt = <K extends string, V>(key: K, v: V | undefined) =>
  (v === undefined ? {} : { [key]: v }) as Partial<Record<K, V>>;

export function toApiAssessment(
  r: AssessmentResult,
  extra: Partial<Pick<ApiAssessment, 'id' | 'previousIdentity' | 'trigger' | 'assessedAt'>> = {},
): ApiAssessment {
  const p = r.plan;
  return {
    id: extra.id ?? '0193a1b2-7c1a-7b3e-9f00-2a5b6c7d8e90',
    identity: r.identity,
    previousIdentity: extra.previousIdentity ?? null,
    provisional: r.provisional,
    reasons: r.reasons.map(({ cap, confirm }) => ({ cap, confirm })),
    plan: {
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
    },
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
    trigger: extra.trigger ?? 'quiz_completed',
    engineVersion: 'test',
    benchmarkVersion: r.benchmarkVersion,
    assessedAt: extra.assessedAt ?? '2026-12-10T06:00:00.000Z',
    // The generated types read nullable refs (`previousIdentity`, `next.next`) as non-null
    // (`Identity & (string | null)`), though the API sends null: a codegen quirk, raised with the
    // contracts owner. The cast is only for those two fields.
  } as ApiAssessment;
}

/** The API's Assessment for a finished quiz draft. */
export function apiAssessmentFor(
  answers: QuizDraftAnswers,
  extra?: Parameters<typeof toApiAssessment>[1],
): ApiAssessment {
  const engine = toEngineAnswers(answers);
  if (!engine) throw new Error('apiAssessmentFor needs a finished quiz');
  return toApiAssessment(assess(engine).result, extra);
}
