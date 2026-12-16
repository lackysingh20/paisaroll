/**
 * Today's micro-insight as one line (PRD §8.11). The API sends a key and values (paise, tenths,
 * dates, names); the words live here. Keys with no line yet (merchant group, subscriptions, goal tip)
 * and values of the wrong kind give null, and Home shows no insight rather than a broken one.
 */
import type { components } from '@/core/api/schema';

export type Insight = components['schemas']['Insight'];

export interface InsightWords {
  t: (key: string, values?: Record<string, unknown>) => string;
  category: (id: string) => string;
  /** "Sat 28 Nov", "Today". */
  day: (iso: string) => string;
  /** "₹1,200". */
  inr: (paise: number) => string;
}

/** Whole percent from basis points, half-up. */
export const bpsToPct = (bps: number) => Math.round(Math.abs(bps) / 100);

export function insightText(insight: Insight, w: InsightWords): string | null {
  const v = insight.values;
  const num = (k: string) => (typeof v[k] === 'number' ? (v[k] as number) : null);
  const str = (k: string) => (typeof v[k] === 'string' ? (v[k] as string) : null);
  const t = (key: string, values?: Record<string, unknown>) => w.t(`insight.${key}`, values);

  switch (insight.key) {
    case 'days_to_salary':
    case 'streak_progress':
    case 'no_spend_days': {
      const n = num('n');
      return n === null ? null : t(insight.key, { count: n });
    }
    case 'roll_left': {
      const p = num('leftPaise');
      return p === null ? null : t('roll_left', { amount: w.inr(p) });
    }
    case 'next_bill': {
      const name = str('name');
      const p = num('amountPaise');
      const date = str('date');
      return name && p !== null && date
        ? t('next_bill', { name, amount: w.inr(p), date: w.day(date) })
        : null;
    }
    case 'goal_progress': {
      const name = str('name');
      const pct = num('pct');
      return name && pct !== null ? t('goal_progress', { name, pct }) : null;
    }
    case 'emergency_progress': {
      const pct = num('pct');
      return pct === null ? null : t('emergency_progress', { pct });
    }
    case 'days_of_work': {
      const c = str('category');
      const tenths = num('tenths');
      return c && tenths !== null
        ? t('days_of_work', { category: w.category(c), days: (tenths / 10).toFixed(1) })
        : null;
    }
    case 'goal_share': {
      const c = str('category');
      const goal = str('goal');
      const pct = num('pct');
      return c && goal && pct !== null
        ? t('goal_share', { category: w.category(c), goal, pct })
        : null;
    }
    case 'vs_usual': {
      const bps = num('changeBps');
      if (bps === null || bps === 0) return null;
      return t(bps < 0 ? 'vs_usual_less' : 'vs_usual_more', { pct: bpsToPct(bps) });
    }
    case 'biggest_day': {
      const date = str('date');
      const p = num('spentPaise');
      return date && p !== null ? t('biggest_day', { date: w.day(date), amount: w.inr(p) }) : null;
    }
    case 'category_jump': {
      const c = str('category');
      const bps = num('changeBps');
      return c && bps !== null
        ? t('category_jump', { category: w.category(c), pct: bpsToPct(bps) })
        : null;
    }
    default:
      return null;
  }
}
