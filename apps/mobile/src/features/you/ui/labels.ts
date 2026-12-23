/** Dates on the You screens: "5 Dec 2026" (copy-style §8), from the spends month names. */
import { useTranslation } from 'react-i18next';

import { SPENDS } from '@/features/spends/strings';

import { istDate } from '../model/rules';

type MonthKey = `m${1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12}`;

export function useDateLabel() {
  const { t } = useTranslation(SPENDS);
  /** A calendar date (YYYY-MM-DD) or an ISO timestamp, read as its IST date; `full` for labels: "5 December 2026". */
  return (value: string, full = false): string => {
    const d = value.length > 10 ? istDate(value) : value;
    return t('date.dayMonthYear', {
      day: +d.slice(8, 10),
      month: t(`date.${full ? 'monthsFull' : 'months'}.${`m${+d.slice(5, 7)}` as MonthKey}`),
      year: d.slice(0, 4),
    });
  };
}
