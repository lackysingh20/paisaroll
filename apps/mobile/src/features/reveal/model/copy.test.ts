import type { AssessmentResult } from '@paisaroll/engine';

import { i18n } from '@/core/i18n';
import type { QuizDraftAnswers } from '@/features/quiz/model/answers';
import { PARITY } from '@/features/quiz/model/fixtures';

import { REVEAL } from '../strings';
import { milestoneLines, missingLine, planNotes, planRows, reasonLine, stepLines } from './copy';
import { disclaimersFor, runAssessment } from './result';

const t = i18n.getFixedT('en', REVEAL);
const amount = (inr: number) => ({ kind: 'amount' as const, paise: inr * 100 });
const NOT_SURE = { kind: 'unknown' as const };

function resultOf(answers: QuizDraftAnswers): AssessmentResult {
  const out = runAssessment(answers);
  if (out.kind !== 'ok') throw new Error(`expected a result, got ${out.kind}`);
  return out.result;
}

describe('reveal copy: plan §11 parity', () => {
  const r = resultOf(PARITY);

  it('is The Grinder with the parity plan', () => {
    expect(r.identity).toBe('grinder');
    expect(planRows(t, r)?.map((row) => [row.label, row.paise / 100])).toEqual([
      ['Essentials', 23_500],
      ['Emergency', 7_500],
      ['Lifestyle', 5_000],
      ['Monthly Roll', 2_500],
      ['Investing', 11_500],
    ]);
    expect(planRows(t, r)?.[1]?.a11y).toBe('Emergency, seven thousand five hundred rupees a month');
    expect(planNotes(t, r)).toEqual([]);
  });

  it('names the milestone, the next identity and about 7 months', () => {
    const m = milestoneLines(t, r);
    expect(m.line.text).toBe('Next: emergency fund ₹50,000 → The Strategist · about 7 months');
    expect(m.line.label).toBe(
      'Next: emergency fund fifty thousand rupees, to reach The Strategist, in about 7 months',
    );
    expect(m.note).toBeNull();
  });

  it('gives the reason from the cap and the obstacle in words', () => {
    expect(reasonLine(t, r).text).toBe("Your emergency fund is below one month's salary.");
    expect(missingLine(t, r)).toBe('Unexpected expenses could undo your progress.');
  });

  it('lists the ranked steps with amounts, reasons and actions', () => {
    const [first, second] = r.steps.map((s) => stepLines(t, s));
    expect(first).toMatchObject({
      title: 'Build your emergency fund',
      amount: 3_00_000_00,
      reason: { text: 'Your emergency fund covers 0 months of salary; the goal is 6 (₹3,00,000).' },
      action: { text: 'Set aside ₹7,500 a month in a separate savings account.' },
    });
    expect(first?.action.label).toBe(
      'Set aside seven thousand five hundred rupees a month in a separate savings account.',
    );
    expect(second).toMatchObject({
      title: 'Grow your monthly investing',
      action: { text: 'Set up an automatic monthly investment of ₹11,500 on salary day.' },
    });
  });

  it('shows no reference disclaimers for Mumbai at 25', () => {
    expect(disclaimersFor(r, PARITY)).toEqual({
      provisional: false,
      city: null,
      outsideRange: false,
    });
  });
});

describe('reveal copy: other cases', () => {
  it('"Not sure" for the emergency fund is provisional with a confirm step (PRD §4.13 AC3)', () => {
    const answers = { ...PARITY, emergencyFund: NOT_SURE };
    const r = resultOf(answers);
    expect(['rookie', 'grinder', 'strategist', 'money_master']).toContain(r.identity);
    expect(disclaimersFor(r, answers).provisional).toBe(true);
    expect(r.steps.map((s) => stepLines(t, s).title)).toContain('Confirm your emergency fund');
  });

  it('fixed costs above salary: deficit note, contribution bars at ₹0', () => {
    const r = resultOf({
      ...PARITY,
      salary: amount(30_000),
      homeBills: amount(25_000),
      dailyNeeds: amount(10_000),
    });
    expect(planNotes(t, r).map((n) => n.text)).toEqual([
      'Your fixed costs are ₹7,500 more than your salary.',
    ]);
    const rows = planRows(t, r)!;
    expect(rows.slice(1).map((row) => row.paise)).toEqual([0, 0, 0, 0]);
    expect(stepLines(t, r.steps[0]!).title).toBe('Close your monthly gap');
    expect(missingLine(t, r)).toBe("Your salary can't cover your monthly expenses yet.");
  });

  it('unknown salary shows no plan bars (unknown is never ₹0)', () => {
    const r = resultOf({ ...PARITY, salary: NOT_SURE });
    expect(planRows(t, r)).toBeNull();
    expect(reasonLine(t, r).text).toBe(
      'We need your monthly in-hand salary to work out your identity.',
    );
    expect(r.provisional).toBe(true);
  });

  it('other income is a note, not part of the plan', () => {
    const r = resultOf({ ...PARITY, extraIncome: amount(8_000) });
    expect(planNotes(t, r).map((n) => n.text)).toEqual([
      "Your other income of ₹8,000 a month isn't part of this plan yet.",
    ]);
  });

  it('a city still being checked shows DIS-6; "Other city" shows DIS-7', () => {
    const pune = { ...PARITY, city: { kind: 'city' as const, name: 'Pune' as const } };
    expect(disclaimersFor(resultOf(pune), pune).city).toBe('Pune');
    const other = { ...PARITY, city: { kind: 'other' as const } };
    expect(disclaimersFor(resultOf(other), other)).toMatchObject({
      city: null,
      outsideRange: true,
    });
  });

  it('The High Roller keeps the plan steady and has crossed the bridge', () => {
    const r = resultOf({
      ...PARITY,
      age: { kind: 'years', years: 30 },
      salary: amount(1_00_000),
      homeBills: amount(20_000),
      dailyNeeds: amount(8_000),
      family: { kind: 'none' },
      familyHealth: 'yes',
      term: 'yes',
      premium: amount(2_000),
      emergencyFund: amount(7_00_000),
      monthlyInvestments: amount(40_000),
    });
    expect(r.identity).toBe('high_roller');
    expect(milestoneLines(t, r).line.text).toBe('Keep your plan steady.');
    expect(missingLine(t, r)).toBe("You've crossed the bridge. Keep it this way.");
  });

  it('an unfinished draft gives no result', () => {
    expect(runAssessment({ ...PARITY, salary: undefined }).kind).toBe('incomplete');
    expect(runAssessment(undefined).kind).toBe('incomplete');
  });
});
