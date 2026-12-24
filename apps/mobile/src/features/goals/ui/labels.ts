/** Goal lines in words and amounts (PRD §7.2–§7.3; copy-style §8). */
import { amountToWords, formatInr, paise, type LocalDate } from '@paisaroll/engine';
import { useTranslation } from 'react-i18next';

import { SPENDS } from '@/features/spends/strings';

import type { QueuedDeposit } from '@/core/outbox';

import type { Goal } from '../model/goals';
import { GOALS } from '../strings';

type MonthKey = `m${1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12}`;

/** A line on screen and the same line for screen readers, with amounts in words. */
export interface Spoken {
  text: string;
  a11y: string;
}

export function useGoalLabels() {
  const { t } = useTranslation(GOALS);
  const { t: ts } = useTranslation(SPENDS);
  const both = (fn: (fmt: (p: number) => string) => string): Spoken => ({
    text: fn((p) => formatInr(paise(p))),
    a11y: fn((p) => amountToWords(paise(p))),
  });

  const monthIn = (months: 'months' | 'monthsFull') => (d: string, today: LocalDate) => {
    const name = ts(`date.${months}.${`m${+d.slice(5, 7)}` as MonthKey}`);
    return d.slice(0, 4) === today.slice(0, 4) ? name : `${name} ${d.slice(0, 4)}`;
  };
  /** "Mar", or "Mar 2028" when it isn't this year (copy-style §8). */
  const month = monthIn('months');
  /** The month in full, for screen readers (accessibility.md §4). */
  const fullMonth = monthIn('monthsFull');

  return {
    month,
    fullMonth,
    /** "₹6,000 of ₹15,000 · by Mar". */
    savedOf(goal: Goal, today: LocalDate): Spoken {
      const { targetDate } = goal;
      const line = both((f) =>
        t('progress.savedOf', { saved: f(goal.savedPaise), target: f(goal.targetPaise) }),
      );
      if (!targetDate) return line;
      const by = (date: string) => t('progress.by', { date });
      return {
        text: `${line.text} · ${by(month(targetDate, today))}`,
        a11y: `${line.a11y}, ${by(fullMonth(targetDate, today))}`,
      };
    },
    /** Custom: "₹1,500 a month". Emergency fund: "₹7,500 a month · about 7 months". */
    pace(goal: Goal): Spoken {
      const monthly = both((f) => t('progress.perMonth', { amount: f(goal.monthlyTargetPaise) }));
      if (goal.kind !== 'emergency' || goal.etaMonths === null) return monthly;
      const about = t('progress.aboutMonths', { count: goal.etaMonths });
      return { text: `${monthly.text} · ${about}`, a11y: `${monthly.a11y}, ${about}` };
    },
    /** The goal's deposits not on the server yet, one line for each state (components.md §21). */
    queued(goal: Goal, deposits: readonly QueuedDeposit[]): Spoken[] {
      const total = (state: QueuedDeposit['syncState']) =>
        deposits
          .filter((d) => d.goalId === goal.id && d.syncState === state)
          .reduce((sum, d) => sum + d.amountPaise, 0);
      const waiting = total('pending');
      const refused = total('rejected');
      return [
        ...(waiting > 0
          ? [
              {
                text: t('queued.line', { amount: formatInr(paise(waiting)) }),
                a11y: t('queued.lineA11y', { amount: amountToWords(paise(waiting)) }),
              },
            ]
          : []),
        ...(refused > 0
          ? [
              {
                text: t('queued.refusedLine', { amount: formatInr(paise(refused)) }),
                a11y: t('queued.refusedLineA11y', { amount: amountToWords(paise(refused)) }),
              },
            ]
          : []),
      ];
    },
    both,
  };
}
