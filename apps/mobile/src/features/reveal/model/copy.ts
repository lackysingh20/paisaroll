/**
 * Turns the engine's public result into the reveal's words (PRD §4.4). Pure: no engine facts are
 * re-derived here (engine-spec §8.4), and nothing numeric about the score ever reaches a string.
 * Every line comes twice: `text` for the screen (₹50,000) and `label` for screen readers (fifty
 * thousand rupees; copy-style.md §10.6).
 */
import {
  amountToWords,
  formatInr,
  IDENTITIES,
  type AssessmentResult,
  type MilestoneAction,
  type Paise,
  type Step,
} from '@paisaroll/engine';
import type { TFunction } from 'i18next';

type T = TFunction<'reveal'>;
type Fmt = (p: Paise) => string;

export interface Line {
  text: string;
  label: string;
}

function both(build: (fmt: Fmt) => string): Line {
  return { text: build(formatInr), label: build(amountToWords) };
}

const plain = (text: string): Line => ({ text, label: text });

type Cap = AssessmentResult['reasons'][number]['cap'];

/** Words for "confirm your …", per cap or step (site WHAT map). */
const CAP_WHAT: Partial<
  Record<Cap, 'self_health' | 'term' | 'family_health' | 'emergency' | 'unconfirmed'>
> = {
  self_health: 'self_health',
  term: 'term',
  family_health: 'family_health',
  ef1: 'emergency',
  ef3: 'emergency',
  ef6: 'emergency',
  unconfirmed: 'unconfirmed',
};
const STEP_WHAT = {
  health: 'health',
  term: 'term',
  emergency: 'emergency',
  investments: 'investments',
} as const;

function capReason(t: T, cap: Cap, confirm: boolean, result: AssessmentResult): string {
  const what = CAP_WHAT[cap];
  if (confirm && what) return t('reason.confirm', { what: t(`what.${what}`) });
  if (cap === 'no_income') {
    return result.flags.includes('salary_unknown') ? t('reason.noSalary') : t('reason.noIncome');
  }
  return t(`reason.${cap}`);
}

/** The personal reason: the caps that set the identity, else the top step (site `why`). */
export function reasonLine(t: T, result: AssessmentResult): Line {
  if (result.identity === 'high_roller') return plain(t('reason.highRoller'));
  if (result.reasons.length) {
    const seen = new Set<string>();
    const sentences = result.reasons
      .map((r) => capReason(t, r.cap, r.confirm, result))
      .filter((s) => (seen.has(s) ? false : (seen.add(s), true)));
    return plain(sentences.join(' '));
  }
  const first = result.steps[0];
  return first ? stepLines(t, first).reason : plain(t('reason.fallback'));
}

export type PlanKey = 'essentials' | 'emergency' | 'lifestyle' | 'roll' | 'investment';
export const PLAN_KEYS: readonly PlanKey[] = [
  'essentials',
  'emergency',
  'lifestyle',
  'roll',
  'investment',
];

export interface PlanRow {
  key: PlanKey;
  label: string;
  paise: Paise;
  a11y: string;
}

/** Five bars, or null when the salary is unknown: an unknown plan is never shown as ₹0. */
export function planRows(t: T, result: AssessmentResult): PlanRow[] | null {
  if (result.flags.includes('salary_unknown')) return null;
  return PLAN_KEYS.map((key) => {
    const label = t(`plan.${key}`);
    const paise = result.plan[key];
    return { key, label, paise, a11y: t('plan.rowA11y', { label, amount: amountToWords(paise) }) };
  });
}

export function planNotes(t: T, result: AssessmentResult): Line[] {
  const notes: Line[] = [];
  const { deficit, extraIncome } = result.plan;
  if (deficit > 0) notes.push(both((f) => t('plan.deficit', { amount: f(deficit) })));
  if (extraIncome > 0) notes.push(both((f) => t('plan.extra', { amount: f(extraIncome) })));
  return notes;
}

export function missingLine(t: T, result: AssessmentResult): string {
  return t(`missing.${result.bridge.obstacle ?? 'crossed'}`);
}

export interface StepLines {
  title: string;
  amount: Paise | null;
  reason: Line;
  action: Line;
}

function months(tenths: number): string {
  return tenths % 10 ? `${Math.floor(tenths / 10)}.${tenths % 10}` : String(tenths / 10);
}

export function stepLines(t: T, step: Step): StepLines {
  const amount = step.amount;
  const a = amount ?? (0 as Paise);
  const out = (title: string, reason: Line, action: Line): StepLines => ({
    title,
    amount,
    reason,
    action,
  });
  if (step.confirm) {
    const key = step.key as keyof typeof STEP_WHAT;
    const what = t(`what.${STEP_WHAT[key] ?? 'unconfirmed'}`);
    return out(
      t('steps.confirm.title', { what }),
      plain(t('steps.confirm.reason', { what })),
      plain(t('steps.confirm.action')),
    );
  }
  switch (step.key) {
    case 'deficit':
      return out(
        t('steps.deficit.title'),
        step.fixedCostsGap !== undefined
          ? both((f) => t('steps.deficit.reasonFixed', { gap: f(step.fixedCostsGap!) }))
          : both((f) => t('steps.deficit.reason', { amount: f(a) })),
        both((f) => t('steps.deficit.action', { amount: f(a) })),
      );
    case 'essentials':
      return out(
        t('steps.essentials.title'),
        both((f) => t('steps.essentials.reason', { amount: f(a) })),
        both((f) => t('steps.essentials.action', { amount: f(a) })),
      );
    case 'health': {
      const reason =
        step.missing === 'family'
          ? t('steps.health.reasonFamily')
          : step.missing === 'both'
            ? t('steps.health.reasonBoth')
            : t('steps.health.reasonSelf');
      return out(t('steps.health.title'), plain(reason), plain(t('steps.health.action')));
    }
    case 'term':
      return out(
        t('steps.term.title'),
        plain(t('steps.term.reason')),
        plain(t('steps.term.action')),
      );
    case 'emergency': {
      const monthly = step.monthly ?? (0 as Paise);
      return out(
        t('steps.emergency.title'),
        both((f) =>
          t('steps.emergency.reason', {
            months: months(step.monthsCoveredTenths ?? 0),
            target: f(step.target ?? (0 as Paise)),
          }),
        ),
        monthly > 0
          ? both((f) => t('steps.emergency.action', { monthly: f(monthly) }))
          : plain(t('steps.emergency.actionNone')),
      );
    }
    case 'investments': {
      const capacity = step.capacity ?? (0 as Paise);
      const current = step.current ?? (0 as Paise);
      return out(
        t('steps.investments.title'),
        current > 0
          ? both((f) =>
              t('steps.investments.reasonCurrent', { capacity: f(capacity), current: f(current) }),
            )
          : both((f) => t('steps.investments.reason', { capacity: f(capacity) })),
        current > 0
          ? both((f) => t('steps.investments.actionRaise', { amount: f(a) }))
          : both((f) => t('steps.investments.action', { amount: f(a) })),
      );
    }
    case 'lifestyle':
      return out(
        t('steps.lifestyle.title'),
        both((f) =>
          t('steps.lifestyle.reason', { amount: f(a), budget: f(step.budget ?? (0 as Paise)) }),
        ),
        both((f) => t('steps.lifestyle.action', { amount: f(a) })),
      );
    case 'roll':
      return out(
        t('steps.roll.title'),
        plain(t('steps.roll.reason')),
        both((f) => t('steps.roll.action', { amount: f(a) })),
      );
    case 'grow':
      return out(
        t('steps.grow.title'),
        plain(step.emergencyComplete ? t('steps.grow.reasonComplete') : t('steps.grow.reason')),
        plain(t('steps.grow.action')),
      );
  }
}

const EF_CAPS = new Set<Cap>(['ef1', 'ef3', 'ef6']);

function target(t: T, a: MilestoneAction, fmt: Fmt): string {
  if (a.confirm) {
    const what = CAP_WHAT[a.cap] ?? 'unconfirmed';
    return t('milestone.target.confirm', { what: t(`what.${what}`) });
  }
  const amount = a.amount ?? (0 as Paise);
  if (EF_CAPS.has(a.cap)) return t('milestone.target.ef', { amount: fmt(amount) });
  if (a.cap === 'basic_living' || a.cap === 'overspend') {
    return t(`milestone.target.${a.cap}`, { amount: fmt(amount) });
  }
  return t(
    `milestone.target.${a.cap as Exclude<Cap, 'ef1' | 'ef3' | 'ef6' | 'basic_living' | 'overspend'>}`,
  );
}

export interface MilestoneLines {
  line: Line;
  /** "Free up some money each month to start." when no monthly contribution is possible. */
  note: string | null;
}

/** PRD §4.4 row 7: "Next: emergency fund ₹50,000 → The Strategist · about 7 months". */
export function milestoneLines(t: T, result: AssessmentResult): MilestoneLines {
  const m = result.next;
  if (m.kind === 'stay' || !m.next) return { line: plain(t('milestone.stay')), note: null };
  const identity = IDENTITIES[m.next].name;
  if (m.kind === 'improve') {
    const first = result.steps[0];
    const goal = first ? lowerFirst(stepLines(t, first).title) : t('milestone.target.keepGoing');
    return {
      line: {
        text: t('milestone.text', { target: goal, identity }),
        label: t('milestone.a11y', { target: goal, identity }),
      },
      note: null,
    };
  }
  const only = m.actions.length === 1 ? m.actions[0] : undefined;
  const ef = only && !only.confirm && EF_CAPS.has(only.cap) ? only : undefined;
  const eta = ef?.etaMonths ?? null;
  const build = (fmt: Fmt, a11y: boolean) => {
    const goal = m.actions.map((a) => target(t, a, fmt)).join(t('milestone.and'));
    const head = t(a11y ? 'milestone.a11y' : 'milestone.text', { target: goal, identity });
    if (eta === null) return head;
    if (eta === 1) return head + t(a11y ? 'milestone.etaOneA11y' : 'milestone.etaOne');
    return head + t(a11y ? 'milestone.etaA11y' : 'milestone.eta', { count: eta });
  };
  return {
    line: { text: build(formatInr, false), label: build(amountToWords, true) },
    note: ef && eta === null ? t('milestone.freeUp') : null,
  };
}

function lowerFirst(s: string): string {
  return s.charAt(0).toLowerCase() + s.slice(1);
}
