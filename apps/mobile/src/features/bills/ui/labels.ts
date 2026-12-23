/** Due and paid words for bills (PRD §6.16; copy-style §8 dates: "5 Dec", "5 Dec 2027"). */
import type { LocalDate } from '@paisaroll/engine';
import { useTranslation } from 'react-i18next';

import { SPENDS } from '@/features/spends/strings';

import type { DueStatus } from '../model/bills';
import { BILLS } from '../strings';

type MonthKey = `m${1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12}`;

export function useBillLabels() {
  const { t } = useTranslation(BILLS);
  const { t: ts } = useTranslation(SPENDS);
  const dayMonth = (d: string, today: LocalDate, months: 'months' | 'monthsFull') => {
    const parts = {
      day: +d.slice(8, 10),
      month: ts(`date.${months}.${`m${+d.slice(5, 7)}` as MonthKey}`),
    };
    return d.slice(0, 4) === today.slice(0, 4)
      ? ts('date.dayMonth', parts)
      : ts('date.dayMonthYear', { ...parts, year: d.slice(0, 4) });
  };
  const due =
    (months: 'months' | 'monthsFull') =>
    (s: DueStatus, today: LocalDate): string => {
      switch (s.kind) {
        case 'today':
          return t('due.today');
        case 'inDays':
          return t('due.inDays', { count: s.count });
        case 'on':
          return t('due.on', { date: dayMonth(s.date, today, months) });
        case 'notMarkedPaid':
          return t('due.notMarkedPaid');
        case 'paid':
          return s.on
            ? t('due.paid', { date: dayMonth(s.on, today, months) })
            : t('due.paidNoDate');
        case 'skipped':
          return t('due.skipped');
      }
    };
  /** `spokenDue` has the month in full, for labels (accessibility.md §4). */
  return { due: due('months'), spokenDue: due('monthsFull') };
}
