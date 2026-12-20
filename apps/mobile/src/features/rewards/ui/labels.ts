/** Dates and badge lines for the rewards screens (copy-style §8). */
import { useTranslation } from 'react-i18next';

import { SPENDS } from '@/features/spends/strings';

import { dayMonth, type BadgeItem } from '../model/rewards';
import { REWARDS } from '../strings';

type MonthKey = `m${1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12}`;

export function useRewardsLabels(today: string) {
  const { t } = useTranslation(REWARDS);
  const { t: ts } = useTranslation(SPENDS);

  /** "31 Dec", or "1 Oct 2025" when it isn't this year. */
  const date = (value: string) => {
    const d = dayMonth(value, today);
    const month = ts(`date.months.${`m${d.month}` as MonthKey}`);
    return d.year === null
      ? ts('date.dayMonth', { day: d.day, month })
      : ts('date.dayMonthYear', { day: d.day, month, year: d.year });
  };

  return {
    date,
    /** The badge's name, its line ("Earned 12 Nov" or "Locked") and its spoken label. */
    badge(b: BadgeItem) {
      const name = t(`badges.names.${b.badge}`);
      const how = t(`badges.how.${b.badge}`);
      if (b.earnedAt) {
        const on = date(b.earnedAt);
        return {
          name,
          how,
          line: t('badges.earned', { date: on }),
          a11y: t('badges.a11yEarned', { name, date: on }),
        };
      }
      return { name, how, line: t('badges.locked'), a11y: t('badges.a11yLocked', { name, how }) };
    },
  };
}
