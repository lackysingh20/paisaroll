/** Date, time and "ago" words for the Spends screens (copy-style §8). */
import type { LocalDate } from '@paisaroll/engine';
import { useTranslation } from 'react-i18next';

import { cycleRange, dayHeading, istClock } from '../model/dates';
import { SPENDS } from '../strings';

type MonthKey = `m${1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12}`;
type WeekdayKey = `d${0 | 1 | 2 | 3 | 4 | 5 | 6}`;

export function useDateLabels() {
  const { t } = useTranslation(SPENDS);
  const month = (m: number) => t(`date.months.${`m${m}` as MonthKey}`);
  const dayMonth = (day: number, m: number, year: number | null) =>
    year === null
      ? t('date.dayMonth', { day, month: month(m) })
      : t('date.dayMonthYear', { day, month: month(m), year });

  return {
    /** "Today", "Yesterday" or "Sat 28 Nov". */
    day(d: LocalDate, today: LocalDate): string {
      const h = dayHeading(d, today);
      if (h.kind === 'today') return t('date.today');
      if (h.kind === 'yesterday') return t('date.yesterday');
      const weekday = t(`date.weekdays.${`d${h.weekday}` as WeekdayKey}`);
      return (
        t('date.weekdayDayMonth', { weekday, day: h.day, month: month(h.month) }) +
        (h.year === null ? '' : ` ${h.year}`)
      );
    },
    /** "1:15 pm", "9 pm" in IST. */
    time(ms: number): string {
      const c = istClock(ms);
      const period = t(c.pm ? 'date.pm' : 'date.am');
      return c.minute === 0
        ? t('date.timeOnHour', { hour: c.hour, period })
        : t('date.time', { hour: c.hour, minute: String(c.minute).padStart(2, '0'), period });
    },
    /** "1–30 Nov" or "28 Nov – 27 Dec". */
    cycle(start: LocalDate, end: LocalDate, today: LocalDate): string {
      const r = cycleRange(start, end, today);
      if (r.kind === 'sameMonth') {
        const label = t('date.rangeSameMonth', {
          startDay: r.startDay,
          endDay: r.endDay,
          month: month(r.month),
        });
        return r.year === null ? label : `${label} ${r.year}`;
      }
      return t('date.rangeTwoMonths', {
        start: dayMonth(r.startDay, r.startMonth, r.startYear),
        end: dayMonth(r.endDay, r.endMonth, r.endYear),
      });
    },
    /** "just now", "5 min ago", "2 hours ago", "3 days ago". */
    ago(ms: number, now: number): string {
      const minutes = Math.floor((now - ms) / 60_000);
      if (minutes < 1) return t('date.ago.justNow');
      if (minutes < 60) return t('date.ago.minutes', { count: minutes });
      const hours = Math.floor(minutes / 60);
      if (hours < 24) return t('date.ago.hours', { count: hours });
      return t('date.ago.days', { count: Math.floor(hours / 24) });
    },
  };
}
