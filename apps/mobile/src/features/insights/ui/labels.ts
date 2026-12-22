/** Lines for the Insights screens, each on screen and for screen readers (amounts in words). */
import { amountToWords, formatInr, paise } from '@paisaroll/engine';
import { useTranslation } from 'react-i18next';

import type { components } from '@/core/api';
import { SPENDS } from '@/features/spends/strings';

import type { Bucket, BucketStatus, Category } from '../model/insights';
import { pctFromBps } from '../model/insights';
import { INSIGHTS } from '../strings';

export type MoneyTypeKey = components['schemas']['MoneyTypeKey'];
type MonthKey = `m${1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12}`;
type WeekdayKey = `d${0 | 1 | 2 | 3 | 4 | 5 | 6}`;

export interface Spoken {
  text: string;
  a11y: string;
}

export function useInsightLabels() {
  const { t } = useTranslation(INSIGHTS);
  const { t: ts } = useTranslation(SPENDS);
  const both = (fn: (fmt: (p: number) => string) => string): Spoken => ({
    text: fn((p) => formatInr(paise(p))),
    a11y: fn((p) => amountToWords(paise(p))),
  });
  const weekday = (d: number) => t(`dayMap.weekdayNames.${`d${d}` as WeekdayKey}`);
  const dayOf = (iso: string) => new Date(`${iso}T00:00:00Z`).getUTCDay();

  return {
    both,
    inr: (p: number) => formatInr(paise(p)),
    words: (p: number) => amountToWords(paise(p)),
    bucket: (b: Bucket) => t(`buckets.${b}`),
    category: (c: Category | string) => ts(`categories.${c as Category}`),
    type: (k: MoneyTypeKey) => t(`types.${k}`),
    describe: (k: MoneyTypeKey) => t(`describe.${k}`),
    /** "Oct", from an ISO date. */
    month: (iso: string) => ts(`date.months.${`m${+iso.slice(5, 7)}` as MonthKey}`),
    /** "October", from an ISO date. */
    fullMonth: (iso: string) => t(`dayMap.monthNames.${`m${+iso.slice(5, 7)}` as MonthKey}`),
    /** "Sat 5 Dec". */
    shortDay: (iso: string) =>
      ts('date.weekdayDayMonth', {
        weekday: ts(`date.weekdays.${`d${dayOf(iso)}` as WeekdayKey}`),
        day: +iso.slice(8, 10),
        month: ts(`date.months.${`m${+iso.slice(5, 7)}` as MonthKey}`),
      }),
    /** "Saturday 5 December", for screen readers. */
    longDay: (iso: string) =>
      t('dayMap.longDay', {
        weekday: weekday(dayOf(iso)),
        day: +iso.slice(8, 10),
        month: t(`dayMap.monthNames.${`m${+iso.slice(5, 7)}` as MonthKey}`),
      }),
    weekday,
    status(s: BucketStatus): Spoken {
      switch (s.kind) {
        case 'within':
          return { text: t('plan.within'), a11y: t('plan.within') };
        case 'noPlan':
          return { text: t('plan.noPlan'), a11y: t('plan.noPlan') };
        case 'over':
          return both((f) => t('plan.over', { amount: f(s.paise) }));
        case 'rollCovered':
          return both((f) => t('plan.rollCovered', { amount: f(s.paise) }));
        case 'beyondRoll':
          return both((f) => t('plan.beyondRoll', { amount: f(s.paise) }));
      }
    },
    /** The proof line for a money type, from the facts the API sends (SH §12.7). */
    proof(k: MoneyTypeKey, p: Record<string, number>): Spoken {
      const pct = (key: string) => pctFromBps(p[key] ?? 0);
      switch (k) {
        case 'super_saver':
          return both((f) => t('proof.super_saver', { amount: f(p.deposited ?? 0) }));
        case 'on_track_saver':
          return both(() => t('proof.on_track_saver', { count: p.weeks ?? 0 }));
        case 'comeback_kid':
          return both(() => t('proof.comeback_kid', { pct: pct('changeBps') }));
        case 'weekend_spender':
          return both(() =>
            t('proof.weekend_spender', { ratio: ((p.ratioTenths ?? 0) / 10).toFixed(1) }),
          );
        case 'payday_splurger':
        case 'night_owl':
        case 'foodie':
        case 'traveller':
          return both(() => t(`proof.${k}`, { pct: pct('shareBps') }));
        case 'shopaholic':
        case 'big_ticket':
          return both((f) => t(`proof.${k}`, { amount: f(p.amount ?? 0) }));
        case 'auto_pay_fan':
        case 'little_by_little':
          return both((f) => t(`proof.${k}`, { count: p.count ?? 0, amount: f(p.amount ?? 0) }));
        default:
          return both(() => t(`proof.${k}`));
      }
    },
  };
}
