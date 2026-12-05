/** Quiz answers → identity, plan, next steps, milestone and bridge (PR-BRD §01–§07, PR-ID, PR-Bridge). */
import { allocate } from '../allocation';
import { BENCHMARKS_V1, benchmarkReference, type BenchmarkData } from '../benchmarks';
import { paise, type Paise } from '../money';
import { closeRoll } from '../roll';
import { amount, tri, type QuizAnswers } from './answers';
import { bridgeState } from './bridge';
import { ASSESSMENT_CONFIG_V1, type AssessmentConfig } from './config';
import type { Facts } from './facts';
import { applyCaps } from './identity';
import { nextMilestone } from './milestone';
import { computeScore } from './score';
import { nextSteps } from './steps';
import type { Assessment, AssessmentFlag } from './types';

export interface AssessOptions {
  /** The tracker's actual opening Roll. Omitted at quiz time. */
  rollOpening?: Paise;
  /** This cycle's Roll spend, to report closing Roll and excess (PR-BRD §04). */
  rollSpend?: Paise;
  config?: AssessmentConfig;
  benchmarks?: BenchmarkData;
}

export function assess(answers: QuizAnswers, opts: AssessOptions = {}): Assessment {
  const cfg = opts.config ?? ASSESSMENT_CONFIG_V1;
  const data = opts.benchmarks ?? BENCHMARKS_V1;
  const ex = answers.expenses;
  const home = amount(ex.homeBills);
  const daily = amount(ex.dailyNeeds);
  const family = amount(ex.family);
  const emi = amount(ex.emis);
  const lifestyle = amount(ex.lifestyle);
  const premium = amount(answers.insurance.premium);
  const v = (x: Paise | null) => x ?? 0;

  const mandatoryIncomplete = [home, daily, family, emi, premium].includes(null);
  const expensesIncomplete = mandatoryIncomplete || lifestyle === null;
  const S = amount(answers.salary);
  const s = paise(v(S));
  const M = paise(v(home) + v(daily) + v(family) + v(emi) + v(premium));
  const E = amount(answers.emergencyFund);
  const I = amount(answers.monthlyInvestments);
  const Ro = opts.rollOpening ?? null;
  const self = tri(answers.insurance.selfHealth);
  const fam = tri(answers.insurance.familyHealth);
  const term = tri(answers.insurance.term);
  const extra = v(amount(answers.extraIncome));

  const reference = benchmarkReference(
    {
      age: answers.age.status === 'known' ? answers.age.value : Number.NaN,
      city: answers.city.status === 'known' ? answers.city.value : '',
      salary: S,
    },
    data,
  );
  const plan = allocate(
    S === null
      ? { salary: paise(0), mandatory: paise(0), emergencyOpening: paise(0), rollOpening: paise(0) }
      : { salary: S, mandatory: M, emergencyOpening: paise(v(E)), rollOpening: paise(v(Ro)) },
    cfg.rules,
  );

  const facts: Facts = {
    S,
    s,
    M,
    basic: paise(v(home) + v(daily) + v(family)),
    spend: paise(M + v(lifestyle)),
    emi,
    lifestyle,
    mandatoryIncomplete,
    expensesIncomplete,
    // Own health cover always applies: N/A is read as unknown (paisaroll.com engine).
    self: self === 'na' ? 'unknown' : self,
    fam,
    term,
    E,
    I,
    Ro,
    refEssentials: reference.essentials,
    plan,
  };

  const flags: AssessmentFlag[] = [...reference.flags];
  if ([home, daily, family, emi, lifestyle].includes(null)) flags.push('expenses_incomplete');
  if (premium === null) flags.push('premium_unknown');
  if (E === null) flags.push('emergency_unknown');
  if (I === null) flags.push('investments_unknown');
  if (extra > 0) flags.push('extra_income_not_in_targets');
  if ((term === 'na' || fam === 'na') && v(family) > 0) flags.push('check_dependents');

  const score = computeScore(facts, cfg);
  const id = applyCaps(score.base, facts, cfg);
  const steps = nextSteps(facts, cfg);
  const unresolved =
    S === null ||
    expensesIncomplete ||
    E === null ||
    I === null ||
    facts.self === 'unknown' ||
    fam === 'unknown' ||
    term === 'unknown';
  const unsupported = reference.flags.some(
    (x) => x === 'age_unsupported' || x === 'city_unsupported',
  );

  const rollOut =
    opts.rollSpend === undefined
      ? {}
      : (({ closing, excess }) => ({ rollClosing: closing, rollExcess: excess }))(
          closeRoll({ opening: paise(v(Ro)), contribution: plan.roll, spend: opts.rollSpend }),
        );

  return {
    result: {
      identity: id.identity,
      provisional: unresolved || unsupported || !s,
      reasons: id.binding.map(({ cap, confirm }) => ({ cap, confirm })),
      plan: {
        essentials: M,
        emergency: plan.emergency,
        lifestyle: plan.lifestyle,
        roll: plan.roll,
        investment: plan.investment,
        deficit: plan.deficit,
        emergencyTarget: plan.emergencyTarget,
        rollCap: plan.rollCap,
        emergencyComplete: plan.emergencyComplete,
        extraIncome: paise(extra),
        ...rollOut,
      },
      next: nextMilestone(id.identity, id.binding, steps[0]?.key ?? null, facts, cfg),
      steps,
      bridge: bridgeState(id.identity, steps, facts, cfg),
      flags,
      benchmarkVersion: data.version,
    },
    internal: {
      score: score.score,
      baseIdentity: score.base,
      caps: id.caps,
      components: score.components,
      reference,
    },
  };
}
