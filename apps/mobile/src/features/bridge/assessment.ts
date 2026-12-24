/**
 * The latest assessment for Home, P-Level and P-Plan; null on the skip path (`quiz_not_taken`). The
 * API sends the contract's shape (`amountPaise`, `emergencyPaise`, …: apps/api
 * `modules/assessment/mapping.ts`); the copy helpers take the engine's `AssessmentResult`, so
 * `fromApi` is the exact inverse of that mapping.
 */
import { paise, type AssessmentResult, type Paise } from '@paisaroll/engine';

import { ApiError, unwrap, type ApiClient, type components } from '@/core/api';
import { setCommonProperties } from '@/core/telemetry';

export type ApiAssessment = components['schemas']['Assessment'];

export async function loadAssessment(api: ApiClient): Promise<ApiAssessment | null> {
  try {
    const assessment = await unwrap(api.GET('/assessment'));
    setCommonProperties({
      has_quiz: true,
      identity: assessment.identity,
      provisional: assessment.provisional,
    });
    return assessment;
  } catch (e) {
    if (e instanceof ApiError && e.code === 'quiz_not_taken') {
      setCommonProperties({ has_quiz: false, identity: 'none', provisional: false });
      return null;
    }
    throw e;
  }
}

const p = (n: number | null | undefined): Paise | null => (n == null ? null : paise(n));
const opt = <K extends string, V>(key: K, v: V | undefined | null) =>
  (v == null ? {} : { [key]: v }) as Partial<Record<K, V>>;

/** The contract's PlanLines → the engine's plan lines (also used by P-Plan for `/plan/current`). */
export function planFromApi(plan: components['schemas']['PlanLines']): AssessmentResult['plan'] {
  return {
    essentials: paise(plan.essentialsPaise),
    emergency: paise(plan.emergencyPaise),
    lifestyle: paise(plan.lifestylePaise),
    roll: paise(plan.rollPaise),
    investment: paise(plan.investmentPaise),
    deficit: paise(plan.deficitPaise),
    emergencyTarget: paise(plan.emergencyTargetPaise),
    rollCap: paise(plan.rollCapPaise),
    emergencyComplete: plan.emergencyComplete,
    extraIncome: paise(plan.extraIncomePaise),
  };
}

/** The contract's Assessment → the engine's public result, for the shared copy helpers. */
export function fromApi(a: ApiAssessment): AssessmentResult {
  return {
    identity: a.identity,
    provisional: a.provisional,
    reasons: a.reasons.map(({ cap, confirm }) => ({ cap, confirm })),
    plan: planFromApi(a.plan),
    next: {
      next: a.next.next,
      kind: a.next.kind,
      actions: a.next.actions.map((x) => ({
        cap: x.cap,
        confirm: x.confirm,
        amount: p(x.amountPaise),
        monthly: p(x.monthlyPaise),
        etaMonths: x.etaMonths,
      })),
      step: a.next.step,
      keepInvesting: p(a.next.keepInvestingPaise),
    },
    steps: a.steps.map((s) => ({
      key: s.key,
      confirm: s.confirm,
      amount: p(s.amountPaise),
      ...opt('fixedCostsGap', p(s.fixedCostsGapPaise)),
      ...opt('missing', s.missing),
      ...opt('target', p(s.targetPaise)),
      ...opt('monthly', p(s.monthlyPaise)),
      ...opt('monthsCoveredTenths', s.monthsCoveredTenths),
      ...opt('capacity', p(s.capacityPaise)),
      ...opt('current', p(s.currentPaise)),
      ...opt('budget', p(s.budgetPaise)),
      ...opt('emergencyComplete', s.emergencyComplete),
    })),
    bridge: { stage: a.bridge.stage, obstacle: a.bridge.obstacle },
    flags: [...a.flags],
    benchmarkVersion: a.benchmarkVersion,
  } as AssessmentResult;
}
